import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  icon: LucideIcon;
  iconBgClass?: string;
  label: string;
  value: string | number;
  subtitle?: string;
  subtitleClass?: string;
  onClick?: () => void;
}

export default function MetricCard({
  icon: Icon,
  iconBgClass = 'bg-[#fff3e8] text-[#ff6b00]',
  label,
  value,
  subtitle,
  subtitleClass = 'text-slate-400',
  onClick,
}: MetricCardProps) {
  const content = (
    <>
      <div className={`p-4 rounded-2xl ${iconBgClass}`}>
        <Icon className="h-7 w-7" />
      </div>
      <div>
        <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">{label}</p>
        <h3 className="text-3xl font-extrabold text-slate-900 mt-0.5">{value}</h3>
        {subtitle && <p className={`text-xs font-medium mt-1 ${subtitleClass}`}>{subtitle}</p>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="card-interactive text-left flex items-center gap-5">
        {content}
      </button>
    );
  }

  return <div className="card-interactive flex items-center gap-5">{content}</div>;
}
