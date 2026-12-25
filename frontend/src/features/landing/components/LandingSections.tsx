import { CheckCircle2 } from 'lucide-react';
import { BOARD_COLUMNS, RUBRIC_PILLARS } from '../data/landingContent';

export function ModularBoardSection() {
  return (
    <section id="board" className="py-20 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#ff6b00]">
            Modular Architecture Board
          </span>
          <h2 className="text-3xl font-bold text-slate-900">
            Built for Candidates, Evaluators &amp; Hiring Teams
          </h2>
          <p className="text-sm text-slate-600">
            Every stage of the mock interview lifecycle is organized into dedicated, auditable workflows.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {BOARD_COLUMNS.map((col, colIdx) => (
            <div
              key={colIdx}
              className={`bg-[#f7f8fa] rounded-2xl border border-slate-200 border-t-4 ${col.accent} p-5 space-y-4`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">{col.column}</h3>
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${col.badge}`}>
                  {col.cards.length} modules
                </span>
              </div>

              <div className="space-y-3">
                {col.cards.map((card, cardIdx) => (
                  <div
                    key={cardIdx}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{card.title}</h4>
                      <span className="text-[10px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                        {card.tag}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                    <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#ea580c]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {card.stat}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RubricSection() {
  return (
    <section id="rubric" className="py-20 bg-[#f7f8fa] border-t border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6">
          <div className="bg-white rounded-3xl border border-slate-200 p-3 shadow-xl">
            <img
              src="/images/analytics-board.jpg"
              alt="SmartHire AI Candidate Analytics Board"
              className="w-full h-auto rounded-2xl object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <span className="text-xs font-bold uppercase tracking-wider text-[#ff6b00]">
            Transparent Evaluation Formula
          </span>
          <h2 className="text-3xl font-bold text-slate-900">
            4-Pillar Rubric Scoring &amp; Actionable Feedback
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every completed interview generates a weighted score (0–100) along with strengths, weaknesses,
            practice recommendations, and downloadable HTML/JSON assessment reports.
          </p>

          <div className="space-y-4">
            {RUBRIC_PILLARS.map((pillar, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
                <div className="flex items-center justify-between text-sm font-bold text-slate-900">
                  <span>{pillar.name}</span>
                  <span className="text-[#ff6b00]">{pillar.weight}% Weight</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className={`${pillar.color} h-full rounded-full`} style={{ width: `${pillar.weight * 2.5}%` }} />
                </div>
                <p className="text-xs text-slate-500">{pillar.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
