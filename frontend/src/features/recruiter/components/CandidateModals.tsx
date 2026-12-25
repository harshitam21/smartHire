import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Eye, History } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import type { DifficultyLevel, InterviewSession, InterviewTemplate, InterviewType, Resume, User } from '../../../types';

interface CandidateDetailsModalProps {
  candidate: User | null;
  resumes: Resume[];
  sessions: InterviewSession[];
  onClose: () => void;
  onDownloadReport: (sessionId: number) => void;
}

export function CandidateDetailsModal({
  candidate,
  resumes,
  sessions,
  onClose,
  onDownloadReport,
}: CandidateDetailsModalProps) {
  const navigate = useNavigate();
  if (!candidate) return null;

  return (
    <Modal open={Boolean(candidate)} onClose={onClose} title={candidate.full_name} maxWidthClass="max-w-2xl">
      <p className="text-xs text-slate-500 -mt-3">{candidate.email}</p>

      {resumes[0]?.summary && (
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs text-slate-700">
          <span className="font-bold text-slate-900 block mb-1">Resume Summary</span>
          {resumes[0].summary}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Interview Sessions &amp; Savable Reports</h3>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No interview sessions yet for this candidate.</p>
        ) : (
          sessions.map((s) => (
            <div key={s.id} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">{s.title}</p>
                  <p className="text-xs text-slate-500">
                    {s.interview_type.toUpperCase()} • {s.difficulty.toUpperCase()} • {new Date(s.created_at).toLocaleDateString()}
                  </p>
                </div>
                <StatusBadge status={s.status} />
              </div>

              {s.status === 'completed' && (
                <div className="grid grid-cols-5 gap-2 text-[11px] bg-white p-2 rounded-lg border border-slate-100 text-center">
                  <div><span className="text-slate-400 block">Overall</span><strong>{s.overall_score}%</strong></div>
                  <div><span className="text-slate-400 block">Tech</span><strong>{s.technical_score}%</strong></div>
                  <div><span className="text-slate-400 block">Comm</span><strong>{s.communication_score}%</strong></div>
                  <div><span className="text-slate-400 block">Conf</span><strong>{s.confidence_score}%</strong></div>
                  <div><span className="text-slate-400 block">Prof</span><strong>{s.professionalism_score}%</strong></div>
                </div>
              )}

              {s.attempt_history && s.attempt_history.length > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] text-[#ea580c]">
                  <History className="h-3.5 w-3.5" />
                  Prior attempts: {s.attempt_history.map((a) => `#${a.attempt_number}: ${a.overall_score}%`).join(', ')}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => navigate(`/candidate/interviews/${s.id}`)}
                  className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                >
                  <Eye className="h-3.5 w-3.5" /> View Session
                </button>
                {(s.status === 'completed' || (s.attempt_history && s.attempt_history.length > 0)) && (
                  <button
                    onClick={() => onDownloadReport(s.id)}
                    className="btn-primary text-xs py-1 px-2.5 flex items-center gap-1"
                  >
                    <Download className="h-3.5 w-3.5" /> Save Report
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}

interface CandidateCompareModalProps {
  open: boolean;
  candidates: User[];
  getMetrics: (id: number) => {
    count: number;
    overall: number;
    technical: number;
    communication: number;
    confidence: number;
    professionalism: number;
  };
  getSkills: (id: number) => string[];
  onClose: () => void;
}

export function CandidateCompareModal({
  open,
  candidates,
  getMetrics,
  getSkills,
  onClose,
}: CandidateCompareModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Candidate Performance Comparison" maxWidthClass="max-w-4xl">
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b">
              <th className="p-3 font-bold text-slate-600">Candidate</th>
              <th className="p-3 font-bold text-slate-600">Completed</th>
              <th className="p-3 font-bold text-slate-600">Overall</th>
              <th className="p-3 font-bold text-slate-600">Technical</th>
              <th className="p-3 font-bold text-slate-600">Communication</th>
              <th className="p-3 font-bold text-slate-600">Confidence</th>
              <th className="p-3 font-bold text-slate-600">Professionalism</th>
              <th className="p-3 font-bold text-slate-600">Top Skills</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {candidates.map((c) => {
              const m = getMetrics(c.id);
              const skills = getSkills(c.id);
              return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-900">{c.full_name}</td>
                  <td className="p-3">{m.count}</td>
                  <td className="p-3 font-bold text-primary-700">{m.count > 0 ? `${m.overall}%` : 'N/A'}</td>
                  <td className="p-3">{m.count > 0 ? `${m.technical}%` : 'N/A'}</td>
                  <td className="p-3">{m.count > 0 ? `${m.communication}%` : 'N/A'}</td>
                  <td className="p-3">{m.count > 0 ? `${m.confidence}%` : 'N/A'}</td>
                  <td className="p-3">{m.count > 0 ? `${m.professionalism}%` : 'N/A'}</td>
                  <td className="p-3">{skills.slice(0, 4).join(', ') || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

interface AssignSessionModalProps {
  candidate: User | null;
  templates: InterviewTemplate[];
  isAssigning: boolean;
  onClose: () => void;
  onAssign: (payload: {
    title: string;
    candidate_id: number;
    template_id: number | null;
    interview_type: InterviewType;
    difficulty: DifficultyLevel;
  }) => Promise<void>;
}

export function AssignSessionModal({
  candidate,
  templates,
  isAssigning,
  onClose,
  onAssign,
}: AssignSessionModalProps) {
  const [title, setTitle] = useState(candidate ? `${candidate.full_name} Technical Assessment` : '');
  const [interviewType, setInterviewType] = useState<InterviewType>('technical');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('mid');
  const [templateId, setTemplateId] = useState<number | undefined>();

  React.useEffect(() => {
    if (candidate) setTitle(`${candidate.full_name} Technical Assessment`);
  }, [candidate]);

  if (!candidate) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isAssigning) return;
    await onAssign({
      title,
      candidate_id: candidate.id,
      template_id: templateId || null,
      interview_type: interviewType,
      difficulty,
    });
  };

  return (
    <Modal open={Boolean(candidate)} onClose={onClose} title={`Assign Interview to ${candidate.full_name}`} maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Session Title *</label>
          <input type="text" required className="input-field" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
            <select className="input-field" value={interviewType} onChange={(e) => setInterviewType(e.target.value as InterviewType)}>
              <option value="technical">Technical</option>
              <option value="behavioral">Behavioral</option>
              <option value="hr">HR</option>
              <option value="aptitude">Aptitude</option>
              <option value="comprehensive">Comprehensive</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Difficulty</label>
            <select className="input-field" value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}>
              <option value="entry">Entry</option>
              <option value="mid">Mid</option>
              <option value="senior">Senior</option>
              <option value="lead">Lead</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Template (Optional)</label>
          <select
            className="input-field"
            value={templateId || ''}
            onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">Auto-generate AI questions from resume</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.difficulty})
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" disabled={isAssigning} className="btn-primary text-xs">
            {isAssigning ? 'Assigning...' : 'Assign Session'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
