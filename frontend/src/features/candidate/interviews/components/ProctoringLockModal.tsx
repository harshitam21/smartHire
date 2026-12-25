import { AlertTriangle, Maximize2 } from 'lucide-react';

interface ProctoringLockModalProps {
  open: boolean;
  violationCount: number;
  maxWarnings?: number;
  reason: string;
  onResumeFullscreen: () => void;
}

export default function ProctoringLockModal({
  open,
  violationCount,
  maxWarnings = 3,
  reason,
  onResumeFullscreen,
}: ProctoringLockModalProps) {
  if (!open) return null;

  const isFinalWarning = violationCount >= maxWarnings - 1;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-rose-200 text-center space-y-5">
        <div className="h-14 w-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <span className="badge-red text-xs font-bold">
            {violationCount > 0
              ? `Proctoring Warning ${Math.min(violationCount, maxWarnings)} of ${maxWarnings}`
              : 'Fullscreen Mode Required'}
          </span>
          <h2 className="text-xl font-extrabold text-slate-900">
            {isFinalWarning && violationCount > 0
              ? 'Final Warning — Interview Paused'
              : 'Interview Paused — Return to Fullscreen'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {reason || 'Tab switching, sliding workspaces, minimizing, or exiting fullscreen is not allowed during the interview.'}
          </p>
          {violationCount > 0 && violationCount < maxWarnings && (
            <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
              {maxWarnings - violationCount === 1
                ? 'Next violation (3/3) will automatically terminate and submit your interview.'
                : `${maxWarnings - violationCount} warnings remaining before automatic session termination.`}
            </p>
          )}
        </div>
        <button type="button" onClick={onResumeFullscreen} className="btn-primary w-full py-3 text-sm gap-2">
          <Maximize2 className="h-4 w-4" />
          Re-enter Fullscreen &amp; Resume Interview
        </button>
      </div>
    </div>
  );
}
