import api from './api';
import toast from 'react-hot-toast';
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

export async function downloadSessionReport(
  sessionId: number | string,
  format: 'html' | 'json' = 'html',
  successMessage?: string
): Promise<void> {
  try {
    const resp = await api.get(`/interviews/sessions/${sessionId}/report?format=${format}`, {
      responseType: 'blob',
    });
    const url = URL.createObjectURL(resp.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smarthire-report-session-${sessionId}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(successMessage || `Report saved as ${format.toUpperCase()}!`);
  } catch {
    toast.error('Failed to download report');
  }
}
