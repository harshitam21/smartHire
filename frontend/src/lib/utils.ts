import type { InterviewSession } from '../types';

export function isEvaluatedSession(s: InterviewSession): boolean {
  return (
    s.status === 'completed' &&
    ((s.detailed_metrics?.total_answered ?? s.responses?.length ?? 0) > 0 || s.overall_score > 0)
  );
}

export function formatClockTime(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
