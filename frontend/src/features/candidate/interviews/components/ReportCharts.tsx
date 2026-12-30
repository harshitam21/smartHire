interface ScoreDonutGaugeProps {
  score: number;
  size?: number;
}

export function getScoreGrade(score: number): { label: string; color: string; bg: string; stroke: string } {
  if (score >= 80) return { label: 'Strong', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200', stroke: '#10b981' };
  if (score >= 65) return { label: 'Proficient', color: 'text-sky-700', bg: 'bg-sky-50 border-sky-200', stroke: '#0284c7' };
  if (score >= 45) return { label: 'Developing', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', stroke: '#f59e0b' };
  return { label: 'Needs Work', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200', stroke: '#e11d48' };
}

export function ScoreDonutGauge({ score, size = 148 }: ScoreDonutGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const grade = getScoreGrade(clamped);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={grade.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold text-slate-900 leading-none">{clamped.toFixed(1)}%</span>
          <span className="text-[11px] font-semibold text-slate-500 mt-1">Overall</span>
        </div>
      </div>
      <span className={`text-xs font-bold px-3 py-0.5 rounded-full border ${grade.bg} ${grade.color}`}>
        {grade.label}
      </span>
    </div>
  );
}

interface QuestionBarDatum {
  label: string;
  score: number;
  answered: boolean;
}

export function PerQuestionBarChart({ items, average }: { items: QuestionBarDatum[]; average: number }) {
  if (items.length === 0) {
    return <p className="text-xs text-slate-400 py-8 text-center">No question scores available.</p>;
  }

  const width = 460;
  const height = 210;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / items.length;
  const barW = Math.min(44, Math.max(18, slotW * 0.56));
  const avgY = padT + plotH - (Math.max(0, Math.min(100, average)) / 100) * plotH;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Per-question score chart">
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = padT + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
            <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
              {tick}
            </text>
          </g>
        );
      })}

      {items.map((item, i) => {
        const val = Math.max(0, Math.min(100, Number(item.score) || 0));
        const barH = item.answered ? Math.max(3, (val / 100) * plotH) : 4;
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = padT + plotH - barH;
        const fill = !item.answered ? '#cbd5e1' : getScoreGrade(val).stroke;
        return (
          <g key={item.label}>
            <rect x={x} y={y} width={barW} height={barH} rx={5} fill={fill} />
            <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={item.answered ? '#0f172a' : '#94a3b8'}>
              {item.answered ? `${Math.round(val)}%` : 'Skip'}
            </text>
            <text x={x + barW / 2} y={height - 12} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#334155">
              {item.label}
            </text>
          </g>
        );
      })}

      <line
        x1={padL}
        y1={avgY}
        x2={width - padR}
        y2={avgY}
        stroke="#ff6b00"
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
      <text x={width - padR} y={Math.max(12, avgY - 4)} textAnchor="end" fontSize="9" fontWeight="700" fill="#ea580c">
        Avg {Math.round(average)}%
      </text>
    </svg>
  );
}

interface PillarPoint {
  label: string;
  value: number;
}

export function PillarRadarChart({ pillars }: { pillars: PillarPoint[] }) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 74;
  const benchmark = 75;

  const angleFor = (idx: number) => (-Math.PI / 2) + (idx * 2 * Math.PI) / pillars.length;
  const pt = (val: number, idx: number) => {
    const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
    const a = angleFor(idx);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };
  const poly = (vals: number[]) =>
    vals.map((v, i) => pt(v, i).map((n) => n.toFixed(1)).join(',')).join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] mx-auto h-auto" role="img" aria-label="Pillar radar chart">
      {[25, 50, 75, 100].map((ring) => (
        <polygon
          key={ring}
          points={poly(pillars.map(() => ring))}
          fill="none"
          stroke={ring === 75 ? '#cbd5e1' : '#e2e8f0'}
          strokeWidth={ring === 75 ? 1.2 : 0.9}
          strokeDasharray={ring === 75 ? '3 3' : undefined}
        />
      ))}
      {pillars.map((_, i) => {
        const [x, y] = pt(100, i);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#e2e8f0" strokeWidth={1} />;
      })}
      <polygon
        points={poly(pillars.map(() => benchmark))}
        fill="none"
        stroke="#94a3b8"
        strokeWidth={1}
        strokeDasharray="4 3"
      />
      <polygon
        points={poly(pillars.map((p) => p.value))}
        fill="rgba(255, 107, 0, 0.22)"
        stroke="#ff6b00"
        strokeWidth={2.2}
      />
      {pillars.map((p, i) => {
        const [x, y] = pt(p.value, i);
        const [lx, ly] = pt(124, i);
        const shortLabel = p.label.length > 15 ? `${p.label.slice(0, 14)}…` : p.label;
        return (
          <g key={p.label}>
            <circle cx={x} cy={y} r={4} fill="#ff6b00" stroke="#fff" strokeWidth={1.5} />
            <text x={lx} y={ly - 2} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
              {shortLabel}
            </text>
            <text x={lx} y={ly + 10} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#ea580c">
              {Math.round(p.value)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function SpeakingPaceBar({ wpm }: { wpm: number | null | undefined }) {
  if (!wpm || wpm <= 0) return <span className="text-xs text-slate-400">N/A</span>;
  const clamped = Math.max(40, Math.min(240, wpm));
  const pct = ((clamped - 40) / 200) * 100;
  const idealStart = ((110 - 40) / 200) * 100;
  const idealWidth = ((160 - 110) / 200) * 100;
  const inRange = wpm >= 110 && wpm <= 160;

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[11px] font-semibold">
        <span className="text-slate-600">Pace ({wpm} WPM)</span>
        <span className={inRange ? 'text-emerald-700' : 'text-amber-700'}>
          {inRange ? 'Ideal (110–160)' : wpm < 110 ? 'Slow' : 'Fast'}
        </span>
      </div>
      <div className="relative h-2.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="absolute top-0 bottom-0 bg-emerald-100 border-x border-emerald-300"
          style={{ left: `${idealStart}%`, width: `${idealWidth}%` }}
        />
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full border-2 border-white shadow ${inRange ? 'bg-emerald-600' : 'bg-amber-500'}`}
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-[9.5px] text-slate-400">
        <span>40</span>
        <span>110–160 ideal</span>
        <span>240</span>
      </div>
    </div>
  );
}

interface TrendPoint {
  label: string;
  score: number;
}

export function AttemptTrendChart({ points }: { points: TrendPoint[] }) {
  if (points.length < 2) return null;
  const width = 520;
  const height = 160;
  const padL = 38;
  const padR = 24;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const stepX = plotW / Math.max(1, points.length - 1);

  const coords = points.map((p, i) => ({
    ...p,
    x: padL + i * stepX,
    y: padT + plotH - (Math.max(0, Math.min(100, p.score)) / 100) * plotH,
  }));
  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Score trend across attempts">
      {[0, 50, 100].map((tick) => {
        const y = padT + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
            <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">{tick}%</text>
          </g>
        );
      })}
      <path d={pathD} fill="none" stroke="#ff6b00" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      {coords.map((c) => (
        <g key={c.label}>
          <circle cx={c.x} cy={c.y} r={4.5} fill="#ff6b00" stroke="#fff" strokeWidth={1.8} />
          <text x={c.x} y={c.y - 9} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">
            {c.score.toFixed(1)}%
          </text>
          <text x={c.x} y={height - 8} textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
            {c.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
