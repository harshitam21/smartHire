import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, FileText } from 'lucide-react';
import Modal from '../../../../components/ui/Modal';
import type {
  DifficultyLevel,
  InterviewSource,
  InterviewTemplate,
  InterviewType,
  Resume,
} from '../../../../types';

interface ScheduleSessionModalProps {
  open: boolean;
  isCreating: boolean;
  templates: InterviewTemplate[];
  resumes: Resume[];
  onClose: () => void;
  onCreate: (payload: {
    title: string;
    template_id: number | null;
    interview_type: InterviewType;
    difficulty: DifficultyLevel;
    interview_source: InterviewSource;
    resume_id: number | null;
  }) => Promise<void>;
}

export default function ScheduleSessionModal({
  open,
  isCreating,
  templates,
  resumes,
  onClose,
  onCreate,
}: ScheduleSessionModalProps) {
  const [newTitle, setNewTitle] = useState('');
  const [interviewSource, setInterviewSource] = useState<InterviewSource>('role_based');
  const [selectedResumeId, setSelectedResumeId] = useState<number | undefined>();
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | undefined>();
  const [interviewType, setInterviewType] = useState<InterviewType>('technical');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('mid');

  useEffect(() => {
    if (interviewSource === 'resume_based' && !selectedResumeId && resumes.length > 0) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [interviewSource, resumes, selectedResumeId]);

  const missingResume = interviewSource === 'resume_based' && resumes.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || isCreating || missingResume) return;
    await onCreate({
      title: newTitle,
      template_id: interviewSource === 'role_based' ? selectedTemplateId || null : null,
      interview_type: interviewType,
      difficulty,
      interview_source: interviewSource,
      resume_id: interviewSource === 'resume_based' ? selectedResumeId || resumes[0]?.id || null : null,
    });
    setNewTitle('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Schedule Mock Interview">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Interview Basis</label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setInterviewSource('role_based')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition ${
                interviewSource === 'role_based'
                  ? 'bg-[#fff3e8] border-[#ff6b00] text-[#c2410c]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Briefcase className="h-4 w-4" />
              Role-Based
            </button>
            <button
              type="button"
              onClick={() => setInterviewSource('resume_based')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition ${
                interviewSource === 'resume_based'
                  ? 'bg-[#fff3e8] border-[#ff6b00] text-[#c2410c]'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileText className="h-4 w-4" />
              Resume-Based
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            {interviewSource === 'resume_based' ? 'Session Title / Target Role *' : 'Target Role / Session Title *'}
          </label>
          <input
            type="text"
            required
            placeholder={
              interviewSource === 'resume_based'
                ? 'e.g. Resume Deep-Dive Interview'
                : 'e.g. Senior Backend Engineer Mock Round'
            }
            className="input-field"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Interview Type</label>
            <select
              className="input-field"
              value={interviewType}
              onChange={(e) => setInterviewType(e.target.value as InterviewType)}
            >
              <option value="technical">Technical</option>
              <option value="aptitude">Aptitude &amp; Logic</option>
              <option value="behavioral">Behavioral</option>
              <option value="hr">HR</option>
              <option value="comprehensive">Comprehensive</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Target Difficulty</label>
            <select
              className="input-field"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
            >
              <option value="entry">Entry Level</option>
              <option value="mid">Mid Level</option>
              <option value="senior">Senior Level</option>
              <option value="lead">Lead / Staff</option>
            </select>
          </div>
        </div>

        {interviewSource === 'resume_based' ? (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Select Resume</label>
            {resumes.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                No resume uploaded yet.{' '}
                <Link to="/candidate/resume" onClick={onClose} className="font-bold underline">
                  Upload a resume
                </Link>{' '}
                first to start a resume-based interview.
              </div>
            ) : (
              <select
                className="input-field"
                value={selectedResumeId || resumes[0].id}
                onChange={(e) => setSelectedResumeId(Number(e.target.value))}
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.filename} ({r.skills.length} skills)
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Interview Template (Optional)</label>
            <select
              className="input-field"
              value={selectedTemplateId || ''}
              onChange={(e) => setSelectedTemplateId(e.target.value ? Number(e.target.value) : undefined)}
            >
              <option value="">Auto-generate by role</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.domain} - {t.difficulty})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-3">
          <button type="button" disabled={isCreating} onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={isCreating || missingResume} className="btn-primary">
            {isCreating ? 'Creating...' : 'Confirm & Schedule'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
