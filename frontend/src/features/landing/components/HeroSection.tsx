import { ArrowRight, Award, Eye } from 'lucide-react';

interface HeroSectionProps {
  onStartFree: () => void;
}

export default function HeroSection({ onStartFree }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#fff9f4] to-[#f7f8fa] pt-14 pb-20 lg:pt-20 lg:pb-28">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6 animate-fade-up">
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
            Practice Real Interviews.{' '}
            <span className="text-[#ff6b00]">Measure Every Signal.</span>
          </h1>
          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
            SmartHire AI combines resume-driven question generation, a live conversational voice interviewer,
            real-time gaze &amp; speech analytics, and recruiter comparison boards—all in one crisp workspace.
          </p>
          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onStartFree}
              className="inline-flex items-center gap-2 bg-[#ff6b00] hover:bg-[#ea580c] text-white font-semibold px-6 py-3.5 rounded-xl shadow-md hover:shadow-lg transition-all duration-200 hover:-translate-y-0.5"
            >
              Start Free <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative animate-fade-up" style={{ animationDelay: '120ms' }}>
          <div className="relative rounded-3xl border border-slate-200 bg-white p-3 shadow-2xl shadow-slate-200/70">
            <img
              src="/images/hero-interview.jpg"
              alt="SmartHire AI Mock Interview Studio"
              className="w-full h-auto rounded-2xl object-cover"
            />
            <div className="hidden sm:flex items-center gap-3 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl px-4 py-3 shadow-lg absolute -bottom-5 -left-5 animate-float-slow">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <Eye className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400">Screen Attention</div>
                <div className="text-sm font-bold text-slate-900">92% Eye Contact</div>
              </div>
            </div>

            <div
              className="hidden sm:flex items-center gap-3 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl px-4 py-3 shadow-lg absolute -top-5 -right-4 animate-float-slow"
              style={{ animationDelay: '1.2s' }}
            >
              <div className="p-2 bg-[#fff3e8] text-[#ff6b00] rounded-xl">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400">Rubric Composite</div>
                <div className="text-sm font-bold text-slate-900">88.5% • Good</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
