import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, FileText, Play, TrendingUp, Video } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import api from '../../../lib/api';
import { isEvaluatedSession } from '../../../lib/utils';
import type { InterviewSession, Resume } from '../../../types';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import MetricCard from '../../../components/ui/MetricCard';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import RubricBreakdownCard from './RubricBreakdownCard';
import ActiveResumeCard from './ActiveResumeCard';

export default function CandidateDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionFilter, setSessionFilter] = useState<'all' | 'completed' | 'pending'>('all');

  useEffect(() => {
    (async () => {
      try {
        const [resumesRes, sessionsRes] = await Promise.all([
          api.get('/resumes/'),
          api.get('/interviews/sessions'),
        ]);
        setResumes(resumesRes.data);
        setSessions(sessionsRes.data);
      } catch (err) {
        console.error('Failed to load dashboard data', err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const latestResume = resumes.length > 0 ? resumes[0] : null;
  const completedSessions = sessions.filter(isEvaluatedSession);
  const avg = (fn: (s: InterviewSession) => number, decimals = 0) => {
    if (completedSessions.length === 0) return 0;
    const raw = completedSessions.reduce((a, b) => a + fn(b), 0) / completedSessions.length;
    return decimals ? Math.round(raw * 10 ** decimals) / 10 ** decimals : Math.round(raw);
  };

  const avgOverall = avg((s) => s.overall_score, 1);
  const filteredSessions = sessions.filter((s) => {
    if (sessionFilter === 'completed') return s.status === 'completed';
    if (sessionFilter === 'pending') return s.status !== 'completed';
    return true;
  });

  if (loading) return <LoadingSpinner label="Loading your dashboard..." />;

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-[#ff6b00] via-[#f25c05] to-[#ea580c] rounded-3xl p-8 text-white shadow-xl shadow-orange-500/15 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight">Welcome back, {user?.full_name}!</h1>
          <p className="text-sm sm:text-base text-orange-50 leading-relaxed">
            Practice realistic voice &amp; video interviews tailored to your resume, track improvement across attempts, and export evaluation reports.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              to="/candidate/interviews"
              className="px-5 py-2.5 bg-white text-[#ea580c] font-bold text-sm rounded-xl shadow hover:bg-orange-50 transition inline-flex items-center gap-2"
            >
              <Play className="h-4 w-4 fill-[#ea580c]" /> Start Mock Interview
            </Link>
            <Link
              to="/candidate/resume"
              className="px-5 py-2.5 bg-white/15 hover:bg-white/25 text-white font-semibold text-sm rounded-xl border border-white/25 transition inline-flex items-center gap-2"
            >
              <FileText className="h-4 w-4" />
              {latestResume ? 'Manage Resume & Skills' : 'Upload Resume'}
            </Link>
          </div>
        </div>

        <div className="bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl p-5 min-w-[220px] text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-orange-50">Readiness Score</p>
          <p className="text-4xl font-extrabold mt-1">{avgOverall}%</p>
          <p className="text-xs text-orange-50 mt-1">
            {completedSessions.length} completed {completedSessions.length === 1 ? 'round' : 'rounds'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        <MetricCard
          icon={FileText}
          iconBgClass="bg-[#fff3e8] text-[#ff6b00]"
          label="Uploaded Resumes"
          value={resumes.length}
          subtitle="Manage resumes →"
          subtitleClass="text-[#ea580c]"
          onClick={() => navigate('/candidate/resume')}
        />
        <MetricCard
          icon={Video}
          iconBgClass="bg-[#f0ecff] text-violet-600"
          label="Mock Interviews"
          value={sessions.length}
          subtitle={`${completedSessions.length} evaluated →`}
          subtitleClass="text-violet-600"
          onClick={() => navigate('/candidate/interviews')}
        />
        <MetricCard
          icon={TrendingUp}
          iconBgClass="bg-emerald-50 text-emerald-600"
          label="Average Score"
          value={`${avgOverall}%`}
          subtitle="Across completed rounds"
        />
        <MetricCard
          icon={Award}
          iconBgClass="bg-amber-50 text-amber-600"
          label="Extracted Skills"
          value={latestResume ? latestResume.skills.length : 0}
          subtitle="Synced to question AI"
          onClick={() => navigate('/candidate/resume')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <RubricBreakdownCard
            evaluatedCount={completedSessions.length}
            avgTech={avg((s) => s.technical_score)}
            avgComm={avg((s) => s.communication_score)}
            avgConf={avg((s) => s.confidence_score)}
            avgProf={avg((s) => s.professionalism_score)}
          />
          <ActiveResumeCard latestResume={latestResume} />
        </div>

        <div className="lg:col-span-7 card space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Your Interview Sessions</h2>
              <p className="text-xs text-slate-500">Filter by status or launch straight into a room</p>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              {(['all', 'pending', 'completed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSessionFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                    sessionFilter === tab ? 'bg-white text-[#ff6b00] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'pending' ? 'Active / Pending' : tab}
                </button>
              ))}
            </div>
          </div>

          {filteredSessions.length === 0 ? (
            <div className="text-center py-12">
              <Video className="h-12 w-12 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-500">No sessions match this filter.</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredSessions.slice(0, 6).map((s) => (
                <Link
                  key={s.id}
                  to={s.status === 'pending' ? `/candidate/interviews/${s.id}/check` : `/candidate/interviews/${s.id}`}
                  className="p-4 bg-[#f7f8fa] hover:bg-[#fff3e8]/60 transition rounded-2xl border border-slate-200/80 hover:border-orange-200 flex items-center justify-between gap-4 group"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-bold text-slate-900 group-hover:text-[#ea580c] transition truncate">
                        {s.title}
                      </p>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="text-xs text-slate-500 capitalize">
                      {s.interview_type} • {s.difficulty} level
                      {s.status === 'completed' ? ` • Overall Score: ${s.overall_score}%` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs font-semibold text-[#ff6b00] hidden sm:inline">
                      {s.status === 'completed' ? 'Review' : s.status === 'pending' ? 'System Check' : 'Enter Room'}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#ff6b00] group-hover:translate-x-0.5 transition" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
