import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Calendar, Check, Play, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import { useAuthStore } from '../../../store/authStore';
import type { InterviewSession, InterviewType } from '../../../types';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import EmptyState from '../../../components/ui/EmptyState';

interface PracticeReminder {
  id: string;
  title: string;
  dueDate: string;
  interviewType: InterviewType;
  note: string;
  done: boolean;
}

export default function RemindersPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const storageKey = `smarthire-reminders-${user?.id ?? 'guest'}`;

  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [reminders, setReminders] = useState<PracticeReminder[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [interviewType, setInterviewType] = useState<InterviewType>('technical');
  const [note, setNote] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(reminders));
    } catch {}
  }, [reminders, storageKey]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get<InterviewSession[]>('/interviews/sessions');
        setSessions(data);
      } catch {
        toast.error('Failed to load upcoming interviews');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const upcomingSessions = sessions.filter((s) => s.status === 'pending' || s.status === 'in_progress');

  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dueDate) {
      toast.error('Enter a reminder title and date');
      return;
    }
    const next: PracticeReminder = {
      id: `${Date.now()}`,
      title: title.trim(),
      dueDate,
      interviewType,
      note: note.trim(),
      done: false,
    };
    setReminders((prev) => [next, ...prev].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
    setTitle('');
    setDueDate('');
    setNote('');
    toast.success('Reminder added');
  };

  const toggleDone = (id: string) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, done: !r.done } : r)));
  };

  const removeReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  if (loading) return <LoadingSpinner label="Loading reminders..." />;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm">
        <h1 className="text-3xl font-extrabold text-slate-900">Reminders</h1>
        <p className="text-sm text-slate-500 mt-1">Upcoming interviews and personal practice goals</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleAddReminder} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#ff6b00]" />
              New Reminder
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Title</label>
              <input
                type="text"
                placeholder="e.g., Practice system design basics"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
                <select
                  value={interviewType}
                  onChange={(e) => setInterviewType(e.target.value as InterviewType)}
                  className="input-field"
                >
                  <option value="technical">Technical</option>
                  <option value="behavioral">Behavioral</option>
                  <option value="hr">HR</option>
                  <option value="aptitude">Aptitude</option>
                  <option value="comprehensive">Comprehensive</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Note (optional)</label>
              <textarea
                rows={2}
                placeholder="Topics to revise..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="input-field"
              />
            </div>
            <button type="submit" className="btn-primary w-full text-sm">
              Add Reminder
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">Upcoming Sessions</h2>
            {upcomingSessions.length === 0 ? (
              <p className="text-xs text-slate-400">No pending interviews right now.</p>
            ) : (
              <div className="space-y-2.5">
                {upcomingSessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{s.title}</p>
                      <p className="text-xs text-slate-500 uppercase">
                        {s.interview_type} · {s.status.replace('_', ' ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(s.status === 'pending' ? `/candidate/interviews/${s.id}/check` : `/candidate/interviews/${s.id}`)}
                      className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1 shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {s.status === 'pending' ? 'Start' : 'Resume'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          {reminders.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No Practice Reminders"
              description="Add a reminder on the left to keep your interview prep on schedule."
            />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
              <h2 className="text-base font-bold text-slate-900">My Reminders</h2>
              <div className="space-y-2.5">
                {reminders.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition ${
                      r.done ? 'bg-slate-50 border-slate-200 opacity-70' : 'bg-white border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDone(r.id)}
                      className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                        r.done ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 hover:border-[#ff6b00]'
                      }`}
                      aria-label="Toggle reminder complete"
                    >
                      {r.done && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-bold ${r.done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                        {r.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(r.dueDate).toLocaleString()}
                        </span>
                        <span className="badge-blue text-[11px] uppercase">{r.interviewType}</span>
                      </div>
                      {r.note && <p className="text-xs text-slate-600 mt-1.5">{r.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeReminder(r.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
