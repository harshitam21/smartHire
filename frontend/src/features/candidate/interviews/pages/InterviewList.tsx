import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, CheckCircle2, Clock, Plus, Search, Video } from 'lucide-react';
import api from '../../../../lib/api';
import { isEvaluatedSession } from '../../../../lib/utils';
import toast from 'react-hot-toast';
import LoadingSpinner from '../../../../components/ui/LoadingSpinner';
import MetricCard from '../../../../components/ui/MetricCard';
import EmptyState from '../../../../components/ui/EmptyState';
import SessionCard from '../components/SessionCard';
import ScheduleSessionModal from '../components/ScheduleSessionModal';
import type {
  DifficultyLevel,
  InterviewSession,
  InterviewSource,
  InterviewTemplate,
  InterviewType,
  Resume,
} from '../../../../types';

export default function InterviewList() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [templates, setTemplates] = useState<InterviewTemplate[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  useEffect(() => {
    (async () => {
      try {
        const [sessRes, tempRes, resumeRes] = await Promise.all([
          api.get('/interviews/sessions'),
          api.get('/interviews/templates'),
          api.get('/resumes/'),
        ]);
        setSessions(sessRes.data);
        setTemplates(tempRes.data);
        setResumes(resumeRes.data || []);
      } catch {
        toast.error('Failed to load interviews');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleCreateSession = async (payload: {
    title: string;
    template_id: number | null;
    interview_type: InterviewType;
    difficulty: DifficultyLevel;
    interview_source: InterviewSource;
    resume_id: number | null;
  }) => {
    setIsCreating(true);
    try {
      const { data } = await api.post('/interviews/sessions', payload);
      toast.success('Mock interview created with AI-generated questions!');
      setSessions((prev) => [data, ...prev]);
      setShowModal(false);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to create session');
    } finally {
      setIsCreating(false);
    }
  };

  const completed = sessions.filter(isEvaluatedSession);
  const pendingCount = sessions.filter((s) => s.status === 'pending').length;
  const bestScore = completed.length > 0 ? Math.max(...completed.map((s) => s.overall_score)) : 0;

  const filteredSessions = sessions.filter((s) => {
    const matchesSearch = !searchQuery.trim() || s.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    const matchesType = typeFilter === 'all' || s.interview_type === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  if (loading) return <LoadingSpinner label="Loading interview sessions..." />;

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Interviews</h1>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="btn-primary px-5 py-3 text-sm font-semibold rounded-xl flex items-center gap-2 shadow-sm"
        >
          <Plus className="h-4 w-4" /> Schedule Mock Interview
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <MetricCard icon={Clock} iconBgClass="bg-[#fff3e8] text-[#ff6b00]" label="Pending Rounds" value={pendingCount} />
        <MetricCard icon={CheckCircle2} iconBgClass="bg-emerald-50 text-emerald-600" label="Completed Rounds" value={completed.length} />
        <MetricCard icon={Award} iconBgClass="bg-amber-50 text-amber-600" label="Best Score" value={`${bestScore}%`} />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search sessions by title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {(['all', 'pending', 'in_progress', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                  statusFilter === st ? 'bg-white text-[#ff6b00] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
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
      </div>

      {filteredSessions.length === 0 ? (
        <EmptyState
          icon={Video}
          title={sessions.length === 0 ? 'No Mock Interviews Scheduled' : 'No Matching Sessions'}
          description={
            sessions.length === 0
              ? 'Get started by scheduling your first AI mock interview session based on your target domain and difficulty.'
              : 'Try adjusting your search or filter tabs.'
          }
          action={
            sessions.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setTypeFilter('all');
                }}
                className="btn-secondary inline-flex items-center gap-2 text-xs"
              >
                Reset Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredSessions.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              onDownloadReport={(id) => navigate(`/candidate/interviews/${id}/report`)}
              onReattempt={async (id) => {
                try {
                  await api.post(`/interviews/sessions/${id}/reattempt`);
                  sessionStorage.removeItem(`preflight_passed_${id}`);
                  toast.success('Previous attempt saved to history!');
                  navigate(`/candidate/interviews/${id}/check`);
                } catch (err: any) {
                  toast.error(err.response?.data?.detail || 'Failed to reattempt');
                }
              }}
              onOpenSession={(sess) =>
                navigate(
                  sess.status === 'pending'
                    ? `/candidate/interviews/${sess.id}/check`
                    : `/candidate/interviews/${sess.id}`
                )
              }
            />
          ))}
        </div>
      )}

      <ScheduleSessionModal
        open={showModal}
        isCreating={isCreating}
        templates={templates}
        resumes={resumes}
        onClose={() => setShowModal(false)}
        onCreate={handleCreateSession}
      />
    </div>
  );
}
