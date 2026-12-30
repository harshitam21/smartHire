import { Award, Calendar, History, Play, Printer } from 'lucide-react';
import { StatusBadge } from '../../../../components/ui/StatusBadge';
import type { InterviewSession } from '../../../../types';

interface SessionCardProps {
  session: InterviewSession;
  onDownloadReport: (sessionId: number) => void;
  onReattempt: (sessionId: number) => void;
  onOpenSession: (session: InterviewSession) => void;
}

export default function SessionCard({
  session: s,
  onDownloadReport,
  onReattempt,
  onOpenSession,
}: SessionCardProps) {
  return (
    <div className="card-interactive space-y-5 flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge-blue text-xs uppercase font-semibold">{s.interview_type}</span>
              <span className="badge-gray text-xs uppercase font-semibold">{s.difficulty}</span>
              <span className="badge-gray text-xs uppercase font-semibold">
                {(s.detailed_metrics?.interview_source || s.questions?.[0]?.interview_source) === 'resume_based'
                  ? 'Resume-Based'
                  : 'Role-Based'}
              </span>
            </div>
            <h3 className="text-xl font-bold text-slate-900 mt-2">{s.title}</h3>
          </div>
          <StatusBadge status={s.status} className="text-xs flex-shrink-0" />
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            {new Date(s.created_at).toLocaleDateString()}
          </div>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-slate-400" />
            Score: <strong className="text-slate-900">{s.overall_score}%</strong>
          </div>
        </div>

        {s.status === 'completed' && (
          <div className="space-y-1.5">
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${s.overall_score}%` }} />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 font-medium">
              <span>Tech: {s.technical_score}%</span>
              <span>Comm: {s.communication_score}%</span>
              <span>Conf: {s.confidence_score}%</span>
              <span>Prof: {s.professionalism_score}%</span>
            </div>
          </div>
        )}

        {s.attempt_history && s.attempt_history.length > 0 && (
          <div className="text-xs bg-[#fff9f4] border border-orange-100 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[#c2410c]">
              <History className="h-3.5 w-3.5 text-[#ff6b00]" />
              History ({s.attempt_history.length})
            </div>
            <div className="flex flex-wrap gap-2 text-[#ea580c]">
              {s.attempt_history.map((att) => (
                <span key={att.attempt_number} className="bg-white px-2.5 py-0.5 rounded-lg border border-orange-100 font-medium">
                  #{att.attempt_number}: {att.overall_score}%
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
        {(s.status === 'completed' || (s.attempt_history && s.attempt_history.length > 0)) && (
          <button
            className="btn-secondary text-xs py-2 px-3.5 flex items-center gap-1.5"
            onClick={() => onDownloadReport(s.id)}
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
        )}
        {s.status === 'completed' && (
          <button className="btn-secondary text-xs py-2 px-3.5 flex items-center gap-1.5" onClick={() => onReattempt(s.id)}>
            Reattempt
          </button>
        )}
        <button className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5" onClick={() => onOpenSession(s)}>
          <Play className="h-3.5 w-3.5" />
          {s.status === 'completed'
            ? 'View Report'
            : s.status === 'pending'
            ? 'Start'
            : 'Resume'}
        </button>
      </div>
    </div>
  );
}
