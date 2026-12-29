import React, { useState } from 'react';
import Modal from '../../../../components/ui/Modal';
import type { DifficultyLevel, InterviewTemplate, InterviewType } from '../../../../types';

interface ScheduleSessionModalProps {
  open: boolean;
  isCreating: boolean;
  templates: InterviewTemplate[];
  onClose: () => void;
  onCreate: (payload: {
    title: string;
    template_id: number | null;
    interview_type: InterviewType;
    difficulty: DifficultyLevel;
  }) => Promise<void>;
}

export default function ScheduleSessionModal({
  open,
  isCreating,
  templates,
  onClose,
  onCreate,
}: ScheduleSessionModalProps) {
  const [newTitle, setNewTitle] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | undefined>();
  const [interviewType, setInterviewType] = useState<InterviewType>('technical');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('mid');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || isCreating) return;
    await onCreate({
      title: newTitle,
      template_id: selectedTemplateId || null,
      interview_type: interviewType,
      difficulty,
    });
    setNewTitle('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Schedule Mock Interview">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Session Title *</label>
          <input
            type="text"
            required
            placeholder="e.g. Senior Backend Engineer Mock Round"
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
              <option value="technical">Technical (Question-Based)</option>
              <option value="aptitude">Aptitude &amp; Logic (Question-Based)</option>
              <option value="behavioral">Behavioral STAR (Conversational)</option>
              <option value="hr">HR Round (Conversational)</option>
              <option value="comprehensive">Comprehensive (Mixed)</option>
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

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Interview Template (Optional)</label>
          <select
            className="input-field"
            value={selectedTemplateId || ''}
            onChange={(e) => setSelectedTemplateId(e.target.value ? Number(e.target.value) : undefined)}
          >
            <option value="">Default General Technical Template</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.domain} - {t.difficulty})
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-3 pt-3">
          <button type="button" disabled={isCreating} onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={isCreating} className="btn-primary">
            {isCreating ? 'Creating...' : 'Confirm & Schedule'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
