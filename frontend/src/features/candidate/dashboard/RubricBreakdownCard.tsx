import { BarChart3 } from 'lucide-react';

interface RubricBreakdownCardProps {
  evaluatedCount: number;
  avgTech: number;
  avgComm: number;
  avgConf: number;
  avgProf: number;
}

export default function RubricBreakdownCard({
  evaluatedCount,
  avgTech,
  avgComm,
  avgConf,
  avgProf,
}: RubricBreakdownCardProps) {
  const items = [
    { label: 'Technical Relevance (30%)', val: avgTech, color: 'bg-[#ff6b00]' },
    { label: 'Communication (30%)', val: avgComm, color: 'bg-violet-600' },
    { label: 'Confidence & Attention (25%)', val: avgConf, color: 'bg-emerald-500' },
    { label: 'Professionalism (15%)', val: avgProf, color: 'bg-slate-700' },
  ];

  return (
    <div className="card space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#ff6b00]" />
          <h2 className="text-lg font-bold text-slate-900">Rubric Breakdown</h2>
        </div>
        <span className="text-xs font-semibold text-slate-500">{evaluatedCount} evaluated</span>
      </div>

      <div className="space-y-4">
        {items.map((item) => (
          <div key={item.label} className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-slate-700">
              <span>{item.label}</span>
              <span>{item.val}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`${item.color} h-full rounded-full transition-all duration-500`}
                style={{ width: `${item.val}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
