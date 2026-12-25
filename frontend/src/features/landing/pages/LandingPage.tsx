import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Brain } from 'lucide-react';
import LoginCard from '../../auth/components/LoginCard';
import HeroSection from '../components/HeroSection';
import InteractiveDemoSection from '../components/InteractiveDemoSection';
import { ModularBoardSection, RubricSection } from '../components/LandingSections';
import RolePortalsSection from '../components/RolePortalsSection';

export default function LandingPage() {
  const [prefillRole, setPrefillRole] = useState<'candidate' | 'recruiter' | 'admin' | null>(null);

  const scrollToLogin = (role: 'candidate' | 'recruiter' | 'admin' | null = null) => {
    if (role) setPrefillRole(role);
    const el = document.getElementById('login');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-slate-900 selection:bg-orange-100 selection:text-orange-900">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="p-2 bg-[#ff6b00] rounded-xl shadow-sm group-hover:bg-[#ea580c] transition-colors">
              <Brain className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              SmartHire <span className="text-[#ff6b00]">AI</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#demo" className="hover:text-[#ff6b00] transition-colors">Interactive Demo</a>
            <a href="#board" className="hover:text-[#ff6b00] transition-colors">Platform Board</a>
            <a href="#rubric" className="hover:text-[#ff6b00] transition-colors">Scoring Rubric</a>
            <a href="#roles" className="hover:text-[#ff6b00] transition-colors">Portals</a>
          </nav>

          <button
            type="button"
            onClick={() => scrollToLogin()}
            className="inline-flex items-center gap-1.5 bg-[#ff6b00] hover:bg-[#ea580c] text-white text-sm font-semibold px-4 py-2 rounded-xl shadow-sm transition-all hover:shadow"
          >
            Start Free <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <HeroSection onStartFree={() => scrollToLogin()} />

      <section id="login" className="py-16 bg-white border-t border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#ff6b00] block">
              Instant Workspace Access
            </span>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              Launch your Candidate Mock Interview Studio, Recruiter Comparison Portal, or Admin Console
              immediately—use your account credentials or choose a one-click demo role.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <button
                type="button"
                onClick={() => scrollToLogin('candidate')}
                className="text-left p-4 rounded-2xl border border-slate-200 bg-[#f7f8fa] hover:bg-[#fff3e8]/60 hover:border-orange-200 transition space-y-1"
              >
                <div className="text-xs font-bold text-[#ff6b00]">Candidate</div>
                <div className="text-sm font-semibold text-slate-900">Voice &amp; Video Prep</div>
                <div className="text-[11px] text-slate-500">Click to prefill credentials</div>
              </button>
              <button
                type="button"
                onClick={() => scrollToLogin('recruiter')}
                className="text-left p-4 rounded-2xl border border-slate-200 bg-[#f7f8fa] hover:bg-violet-50/70 hover:border-violet-200 transition space-y-1"
              >
                <div className="text-xs font-bold text-violet-600">Recruiter</div>
                <div className="text-sm font-semibold text-slate-900">Insights &amp; Leaderboard</div>
                <div className="text-[11px] text-slate-500">Click to prefill credentials</div>
              </button>
              <button
                type="button"
                onClick={() => scrollToLogin('admin')}
                className="text-left p-4 rounded-2xl border border-slate-200 bg-[#f7f8fa] hover:bg-emerald-50/60 hover:border-emerald-200 transition space-y-1"
              >
                <div className="text-xs font-bold text-emerald-600">Admin</div>
                <div className="text-sm font-semibold text-slate-900">Rubrics &amp; Audit Logs</div>
                <div className="text-[11px] text-slate-500">Click to prefill credentials</div>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <LoginCard prefillRole={prefillRole} />
          </div>
        </div>
      </section>

      <InteractiveDemoSection />
      <ModularBoardSection />
      <RubricSection />
      <RolePortalsSection onSelectRole={(r) => scrollToLogin(r ?? null)} />

      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2 font-semibold text-slate-700">
            <Brain className="h-4 w-4 text-[#ff6b00]" />
            SmartHire AI Platform
          </div>
          <p>AI-Powered Mock Interview, Speech Analysis &amp; Candidate Assessment</p>
        </div>
      </footer>
    </div>
  );
}
