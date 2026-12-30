import { useState, useCallback, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Brain, LayoutDashboard, FileText, Mic, History, BarChart3, Bell, Users, Settings,
  LogOut, Menu, X, ChevronDown
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import api from '../../lib/api';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const candidateNav = [
  { href: '/candidate/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/candidate/resume', label: 'Resume & Skills', icon: FileText },
  { href: '/candidate/interviews', label: 'Mock Interview', icon: Mic },
  { href: '/candidate/history', label: 'History', icon: History },
  { href: '/candidate/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/candidate/reminders', label: 'Reminders', icon: Bell },
];

const recruiterNav = [
  { href: '/recruiter/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/recruiter/candidates', label: 'Candidates', icon: Users },
  { href: '/recruiter/templates', label: 'Templates', icon: FileText },
];

const adminNav = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, clearAuth } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const navItems =
    user?.role === 'candidate'
      ? candidateNav
      : user?.role === 'recruiter'
      ? recruiterNav
      : adminNav;

  const dashboardHome =
    user?.role === 'candidate'
      ? '/candidate/dashboard'
      : user?.role === 'recruiter'
      ? '/recruiter/dashboard'
      : '/admin/dashboard';

  const portalLabel =
    user?.role === 'candidate'
      ? ''
      : user?.role === 'recruiter'
      ? 'Recruiter Hub'
      : 'Admin Console';

  const roleBadgeClass: Record<string, string> = {
    candidate: 'bg-orange-50 text-orange-700 border-orange-200',
    recruiter: 'bg-violet-50 text-violet-700 border-violet-200',
    admin: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch { }
    clearAuth();
    toast.success('Logged out successfully');
    navigate('/');
  }, [clearAuth, navigate]);

  const initials = (user?.full_name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#f7f8fa] flex flex-col">
      {/* Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/70 shadow-[0_2px_12px_-4px_rgba(17,24,39,0.05)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-[72px] flex items-center justify-between gap-4">
            {/* Brand + Portal Pill */}
            <div className="flex items-center gap-3.5">
              <Link to={dashboardHome} className="flex items-center gap-2.5 group">
                <div className="p-2.5 bg-[#ff6b00] rounded-xl shadow-sm group-hover:bg-[#ea580c] transition-colors">
                  <Brain className="h-5 w-5 text-white" />
                </div>
                <div>
                  <span className="text-lg font-extrabold tracking-tight text-slate-900 block leading-none">
                    SmartHire <span className="text-[#ff6b00]">AI</span>
                  </span>
                  {portalLabel && (
                    <span className="text-[11px] font-semibold text-slate-400 tracking-wide">
                      {portalLabel}
                    </span>
                  )}
                </div>
              </Link>
            </div>

            {/* Center Horizontal Navigation */}
            <nav className="hidden lg:flex items-center gap-1 bg-[#f7f8fa] p-1 rounded-2xl border border-slate-200/70">
              {navItems.map(({ href, label, icon: Icon }) => {
                const isActive =
                  location.pathname === href ||
                  (href !== dashboardHome && location.pathname.startsWith(href));
                return (
                  <Link
                    key={href}
                    to={href}
                    className={clsx(
                      'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs xl:text-sm font-semibold whitespace-nowrap transition-all duration-150',
                      isActive
                        ? 'bg-white text-[#ff6b00] shadow-sm border border-orange-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    )}
                  >
                    <Icon className={clsx('h-4 w-4 shrink-0', isActive ? 'text-[#ff6b00]' : 'text-slate-400')} />
                    {label}
                  </Link>
                );
              })}
            </nav>

            {/* Right Interactive Profile Menu */}
            <div className="flex items-center gap-3">
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-2xl border border-slate-200 bg-white hover:bg-orange-50/40 transition-colors shadow-sm"
                >
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#ff6b00] to-[#ea580c] text-white text-xs font-bold flex items-center justify-center">
                    {initials}
                  </div>
                  <div className="hidden sm:block text-left">
                    <p className="text-xs font-bold text-slate-900 leading-tight max-w-[130px] truncate">
                      {user?.full_name}
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {user?.role}
                    </p>
                  </div>
                  <ChevronDown className={clsx('h-4 w-4 text-slate-400 transition-transform', profileOpen && 'rotate-180')} />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2.5 z-40">
                    <div className="px-2 py-1.5 border-b border-slate-100">
                      <p className="text-sm font-bold text-slate-900 truncate">{user?.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                      <span
                        className={clsx(
                          'inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border',
                          roleBadgeClass[user?.role || 'candidate']
                        )}
                      >
                        {user?.role}
                      </span>
                    </div>
                    {user?.role === 'candidate' && (
                      <Link
                        to="/candidate/profile"
                        onClick={() => setProfileOpen(false)}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        <Settings className="h-4 w-4 text-slate-500" />
                        Profile &amp; Settings
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>

              {/* Mobile Menu Button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="Toggle navigation"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Topbar Drawer */}
          {mobileMenuOpen && (
            <div className="lg:hidden pb-4 pt-2 border-t border-slate-100 space-y-1.5">
              {navItems.map(({ href, label, icon: Icon }) => {
                const isActive = location.pathname === href;
                return (
                  <Link
                    key={href}
                    to={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={clsx(
                      'flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors',
                      isActive
                        ? 'bg-orange-50 text-[#ff6b00]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
              {user?.role === 'candidate' && (
                <Link
                  to="/candidate/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className={clsx(
                    'flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors',
                    location.pathname === '/candidate/profile'
                      ? 'bg-orange-50 text-[#ff6b00]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  )}
                >
                  <Settings className="h-4 w-4" />
                  Profile &amp; Settings
                </Link>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
