import type { SessionStatus } from '../../types';

interface StatusBadgeProps {
  status: SessionStatus | string;
  className?: string;
}

export function StatusBadge({ status, className = 'text-xs' }: StatusBadgeProps) {
  const tone =
    status === 'completed'
      ? 'badge-green'
      : status === 'in_progress'
      ? 'badge-blue'
      : 'badge-yellow';
  return <span className={`badge ${tone} capitalize ${className}`}>{status.replace('_', ' ')}</span>;
}
