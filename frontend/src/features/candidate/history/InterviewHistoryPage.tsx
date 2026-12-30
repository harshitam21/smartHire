import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, FileText, History, RotateCcw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import { isEvaluatedSession } from '../../../lib/utils';
import type { InterviewSession } from '../../../types';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import EmptyState from '../../../components/ui/EmptyState';
import { getScoreGrade } from '../interviews/components/ReportCharts';

export default function InterviewHistoryPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get<InterviewSession[]>('/interviews/sessions');
        setSessions(data);
      } catch {
        toast.error('Failed to load interview history');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const evaluated = sessions
    .filter(isEvaluatedSession)
    .sort((a, b) => {
      const ta = new Date(a.completed_at || a.created_at).getTime();
      const tb = new Date(b.completed_at || b.created_at).getTime();
      return tb - ta;
    });

  const filtered = evaluated.filter((s) => {
    const matchesSearch = !searchQuery.trim() || s.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || s.interview_type === typeFilter;
    return matchesSearch && matchesType;
  });

  const handleReattempt = async (id: number) => {
    try {
      await api.post(`/interviews/sessions/${id}/reattempt`);
      sessionStorage.removeItem(`preflight_passed_${id}`);
      toast.success('Session reset for a new attempt');
      navigate(`/candidate/interviews/${id}/check`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to start reattempt');
    }
  };

  if (loading) return <LoadingSpinner label="Loading interview history..." />;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Interview History</h1>
          <p className="text-sm text-slate-500 mt-1">
            {evaluated.length} evaluated {evaluated.length === 1 ? 'session' : 'sessions'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/candidate/interviews')}
          className="btn-primary text-sm px-5 py-2.5 rounded-xl"
        >
          Mock Interviews
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search completed sessions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="input-field w-auto text-xs font-semibold"
        >
          <option value="all">All Types</option>
          <option value="technical">Technical</option>
          <option value="behavioral">Behavioral</option>
          <option value="hr">HR</option>
          <option value="aptitude">Aptitude</option>
          <option value="comprehensive">Comprehensive</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title={evaluated.length === 0 ? 'No Completed Interviews Yet' : 'No Matching History'}
          description={
            evaluated.length === 0
              ? 'Finish a mock interview to see your past scores, attempts, and PDF reports here.'
              : 'Try changing your search or interview type filter.'
          }
          action={
            evaluated.length === 0 ? (
              <button
                type="button"
                onClick={() => navigate('/candidate/interviews')}
                className="btn-primary text-sm"
              >
                Start Mock Interview
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Session</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Overall</th>
                  <th className="px-4 py-3.5">Tech / Comm / Conf / Prof</th>
                  <th className="px-4 py-3.5">Attempts</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const grade = getScoreGrade(s.overall_score);
                  const priorAttempts = (s.attempt_history || []).length;
                  const dt = new Date(s.completed_at || s.created_at).toLocaleDateString();
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-900">{s.title}</p>
                        <p className="text-xs text-slate-400 uppercase">{s.difficulty} level</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="badge-blue text-xs uppercase">{s.interview_type}</span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {dt}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${grade.bg} ${grade.color}`}>
                          {s.overall_score.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600 whitespace-nowrap font-medium">
                        {Math.round(s.technical_score)}% / {Math.round(s.communication_score)}% / {Math.round(s.confidence_score)}% / {Math.round(s.professionalism_score)}%
                      </td>
                      <td className="px-4 py-4 text-xs font-semibold text-slate-600">
                        {priorAttempts + 1}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigate(`/candidate/interviews/${s.id}/report`)}
                            className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Report
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReattempt(s.id)}
                            className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Retry
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
