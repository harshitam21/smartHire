import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, Download, Eye, FileText, Plus, Search, TrendingUp, Users, Video } from 'lucide-react';
import api from '../../../lib/api';
import { downloadSessionReport, isEvaluatedSession } from '../../../lib/utils';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../../store/authStore';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import MetricCard from '../../../components/ui/MetricCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import CandidateLeaderboard from '../components/CandidateLeaderboard';
import type { InterviewSession, InterviewTemplate, Resume, User } from '../../../types';

export default function RecruiterDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<User[]>([]);
  const [templates, setTemplates] = useState<InterviewTemplate[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionFilter, setSessionFilter] = useState<'all' | 'completed' | 'in_progress' | 'pending'>('all');
  const [sessionSearch, setSessionSearch] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [candRes, tempRes, resRes, sessRes] = await Promise.all([
          api.get('/users/?role=candidate'),
          api.get('/interviews/templates'),
          api.get('/resumes/'),
          api.get('/interviews/sessions'),
        ]);
        setCandidates(candRes.data);
        setTemplates(tempRes.data);
        setResumes(resRes.data);
        setSessions(sessRes.data);
      } catch {
        toast.error('Failed to load recruiter analytics');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const evaluatedSessions = completedSessions.filter(isEvaluatedSession);
  const activeSessions = sessions.filter((s) => s.status === 'in_progress');
  const avgOverallScore =
    evaluatedSessions.length > 0
      ? Math.round((evaluatedSessions.reduce((acc, s) => acc + s.overall_score, 0) / evaluatedSessions.length) * 10) / 10
      : 0;

  const avgField = (list: InterviewSession[], fn: (s: InterviewSession) => number) =>
    list.length > 0 ? Math.round((list.reduce((a, b) => a + fn(b), 0) / list.length) * 10) / 10 : 0;

  const candidateRankings = candidates
    .map((c) => {
      const candSessions = evaluatedSessions.filter((s) => s.candidate_id === c.id);
      return {
        candidate: c,
        completedCount: candSessions.length,
        avgOverall: avgField(candSessions, (s) => s.overall_score),
        avgTech: avgField(candSessions, (s) => s.technical_score),
        avgComm: avgField(candSessions, (s) => s.communication_score),
        avgConf: avgField(candSessions, (s) => s.confidence_score),
        latestSessionId: candSessions[0]?.id,
      };
    })
    .sort((a, b) => b.avgOverall - a.avgOverall);

  const getCandidateName = (candidateId: number) =>
    candidates.find((c) => c.id === candidateId)?.full_name || `Candidate #${candidateId}`;

  const filteredSessions = sessions.filter((s) => {
    const matchesStatus = sessionFilter === 'all' || s.status === sessionFilter;
    const candName = getCandidateName(s.candidate_id).toLowerCase();
    const matchesSearch =
      !sessionSearch.trim() ||
      s.title.toLowerCase().includes(sessionSearch.toLowerCase()) ||
      candName.includes(sessionSearch.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  if (loading) return <LoadingSpinner label="Loading recruiter analytics..." />;

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-[#ff6b00] via-[#f25c05] to-[#ea580c] rounded-3xl p-8 text-white shadow-xl shadow-orange-500/15 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {user?.organization || 'Talent Acquisition Portal'}
          </h1>
          <p className="text-sm sm:text-base text-orange-50 leading-relaxed">
            Inspect rubric evaluations, rank candidates across rounds, assign interviews, and export comprehensive HTML reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/recruiter/candidates"
            className="bg-white/15 hover:bg-white/25 text-white text-sm font-semibold px-5 py-2.5 rounded-xl border border-white/25 transition inline-flex items-center gap-2"
          >
            <Users className="h-4 w-4" /> Compare Candidates
          </Link>
          <Link
            to="/recruiter/templates"
            className="bg-white text-[#ea580c] hover:bg-orange-50 text-sm font-bold px-5 py-2.5 rounded-xl shadow transition inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> New Template
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        <MetricCard
          icon={Users}
          iconBgClass="bg-[#f0ecff] text-violet-600"
          label="Candidates"
          value={candidates.length}
          subtitle={`${resumes.length} resumes uploaded →`}
          subtitleClass="text-violet-600"
          onClick={() => navigate('/recruiter/candidates')}
        />
        <MetricCard
          icon={Video}
          iconBgClass="bg-[#fff3e8] text-[#ff6b00]"
          label="Total Sessions"
          value={sessions.length}
          subtitle={`${completedSessions.length} completed • ${activeSessions.length} live`}
        />
        <MetricCard
          icon={TrendingUp}
          iconBgClass="bg-emerald-50 text-emerald-600"
          label="Avg Score"
          value={`${avgOverallScore}%`}
          subtitle="Across evaluated rounds"
        />
        <MetricCard
          icon={FileText}
          iconBgClass="bg-amber-50 text-amber-600"
          label="Templates"
          value={templates.length}
          subtitle="Manage interview tracks →"
          subtitleClass="text-amber-700"
          onClick={() => navigate('/recruiter/templates')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <CandidateLeaderboard rankings={candidateRankings} />

        <div className="lg:col-span-7 card space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">Evaluation Sessions ({filteredSessions.length})</h2>
            </div>
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
              {(['all', 'completed', 'in_progress', 'pending'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSessionFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition ${
                    sessionFilter === st ? 'bg-white text-[#ff6b00] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search sessions by candidate name or round title..."
              value={sessionSearch}
              onChange={(e) => setSessionSearch(e.target.value)}
              className="input-field pl-10"
            />
          </div>

          {filteredSessions.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No matching interview sessions.</p>
          ) : (
            <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
              {filteredSessions.slice(0, 12).map((s) => (
                <div
                  key={s.id}
                  className="p-4 bg-slate-50/80 hover:bg-slate-100/70 transition rounded-2xl border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 truncate">{s.title}</p>
                      <StatusBadge status={s.status} className="text-[11px]" />
                    </div>
                    <p className="text-xs text-slate-500">
                      {getCandidateName(s.candidate_id)} • {s.interview_type.toUpperCase()} ({s.difficulty})
                      {s.status === 'completed' && ` • Overall: ${s.overall_score}%`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => navigate(`/candidate/interviews/${s.id}`)}
                      className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                    >
                      <Eye className="h-3.5 w-3.5" /> Inspect Insights
                    </button>
                    {s.status === 'completed' && (
                      <button
                        onClick={() => downloadSessionReport(s.id, 'html', 'Candidate report downloaded!')}
                        className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
                      >
                        <Download className="h-3.5 w-3.5" /> Report
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">Active Interview Templates</h2>
          <Link to="/recruiter/templates" className="text-xs font-bold text-[#ff6b00] hover:underline flex items-center gap-1">
            Manage Templates <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {templates.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-sm text-slate-400 mb-3">No templates created yet.</p>
            <Link to="/recruiter/templates" className="btn-primary text-xs inline-block">
              Create First Template
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {templates.slice(0, 6).map((t) => (
              <div key={t.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200/70 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{t.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{t.domain} • {t.duration_minutes} mins</p>
                </div>
                <span className="badge-purple text-xs uppercase flex-shrink-0">{t.difficulty}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
