import { useState, useEffect } from 'react';
import { ChevronRight, Mic, Pause, Play, Sparkles, Video } from 'lucide-react';
import { DEMO_CHAPTERS } from '../data/landingContent';

export default function InteractiveDemoSection() {
  const [activeChapter, setActiveChapter] = useState(0);
  const [isPlayingDemo, setIsPlayingDemo] = useState(true);
  const [demoProgress, setDemoProgress] = useState(0);

  useEffect(() => {
    if (!isPlayingDemo) return;
    const timer = setInterval(() => {
      setDemoProgress((prev) => {
        if (prev >= 100) {
          setActiveChapter((ch) => (ch + 1) % DEMO_CHAPTERS.length);
          return 0;
        }
        return prev + 2.5;
      });
    }, 120);
    return () => clearInterval(timer);
  }, [isPlayingDemo]);

  const currentDemo = DEMO_CHAPTERS[activeChapter];

  const handleSelectChapter = (idx: number) => {
    setActiveChapter(idx);
    setDemoProgress(0);
  };

  return (
    <section id="demo" className="py-20 bg-[#f7f8fa] border-y border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#ff6b00]">
              Interactive Product Demo
            </span>
            <h2 className="text-3xl font-bold text-slate-900">
              See the End-to-End Interview Flow in Action
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Step through how SmartHire AI moves from resume skill parsing to a live voice interview,
              real-time telemetry monitoring, and exportable rubric reports.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-4 space-y-3">
            {DEMO_CHAPTERS.map((ch, idx) => {
              const isActive = idx === activeChapter;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChapter(idx)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all duration-200 ${
                    isActive
                      ? 'bg-white border-[#ff6b00] shadow-md ring-1 ring-[#ff6b00]/20'
                      : 'bg-white/80 border-slate-200 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span
                      className={`font-semibold px-2 py-0.5 rounded-full ${
                        isActive ? 'bg-[#fff3e8] text-[#ea580c]' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ch.duration}
                    </span>
                    <ChevronRight
                      className={`h-4 w-4 transition-transform ${
                        isActive ? 'text-[#ff6b00] translate-x-0.5' : 'text-slate-400'
                      }`}
                    />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{ch.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{ch.subtitle}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden flex flex-col justify-between">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="text-xs font-semibold text-slate-600 ml-2">
                  SmartHire Studio Demo — {currentDemo.title}
                </span>
              </div>
              <span className="text-[11px] font-semibold bg-[#fff3e8] text-[#ea580c] px-2.5 py-1 rounded-full">
                {currentDemo.badge}
              </span>
            </div>

            <div className="p-6 sm:p-8 space-y-6 flex-1">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-5 bg-slate-900 rounded-2xl p-5 text-white space-y-4 relative overflow-hidden">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-full">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      LIVE SIMULATION
                    </span>
                    <span className="font-mono text-slate-300">{currentDemo.duration}</span>
                  </div>

                  <div className="h-24 flex items-center justify-center gap-1.5 px-4">
                    {[0.4, 0.85, 0.6, 1, 0.5, 0.9, 0.7, 0.45, 0.95, 0.65, 0.8, 0.5].map((h, i) => (
                      <div
                        key={i}
                        className={`w-2 rounded-full bg-[#ff8533] ${isPlayingDemo ? 'animate-wave-bar' : ''}`}
                        style={{ height: `${Math.round(h * 64)}px`, animationDelay: `${i * 90}ms` }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-300 border-t border-white/10 pt-3">
                    <span className="flex items-center gap-1">
                      <Video className="h-3.5 w-3.5 text-emerald-400" /> MediaPipe Active
                    </span>
                    <span className="flex items-center gap-1">
                      <Mic className="h-3.5 w-3.5 text-[#ff8533]" /> Silero VAD
                    </span>
                  </div>
                </div>

                <div className="md:col-span-7 space-y-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Live Capture / Output
                    </span>
                    <p className="text-sm font-medium text-slate-800 leading-relaxed">
                      {currentDemo.transcript}
                    </p>
                  </div>

                  <div className="bg-[#fff3e8]/70 border border-orange-100 rounded-2xl p-4 space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#ea580c] flex items-center gap-1">
                      <Sparkles className="h-3 w-3" /> SmartHire AI Engine
                    </span>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{currentDemo.aiNote}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {currentDemo.metrics.map((m, i) => (
                  <div key={i} className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-medium">{m.label}</span>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${m.tone}`}>{m.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsPlayingDemo((p) => !p)}
                className="p-2 rounded-xl bg-[#ff6b00] hover:bg-[#ea580c] text-white transition"
                title={isPlayingDemo ? 'Pause Demo' : 'Play Demo'}
              >
                {isPlayingDemo ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <div className="flex-1 bg-slate-200 h-2 rounded-full overflow-hidden">
                <div className="bg-[#ff6b00] h-full transition-all duration-150" style={{ width: `${demoProgress}%` }} />
              </div>
              <span className="text-xs font-mono text-slate-500">
                Step {activeChapter + 1} / {DEMO_CHAPTERS.length}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
