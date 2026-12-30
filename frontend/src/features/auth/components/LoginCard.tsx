import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Shield, UserCheck, Users } from 'lucide-react';
import api from '../../../lib/api';
import { useAuthStore } from '../../../store/authStore';
import toast from 'react-hot-toast';
import GoogleAuthButton from './GoogleAuthButton';

export const DEMO_ACCOUNTS = [
  { label: 'Candidate', email: 'candidate@smarthire.ai', password: 'Candidate@12345', role: 'candidate' as const },
  { label: 'Recruiter', email: 'recruiter@smarthire.ai', password: 'Recruiter@12345', role: 'recruiter' as const },
];

type PortalRole = 'candidate' | 'recruiter' | 'admin';

interface LoginCardProps {
  prefillRole?: 'candidate' | 'recruiter' | null;
  portalMode?: PortalRole;
  className?: string;
}

export default function LoginCard({
  prefillRole = null,
  portalMode,
  className = '',
}: LoginCardProps) {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<PortalRole>(portalMode || prefillRole || 'candidate');

  const activeRole: PortalRole = portalMode || selectedRole;

  useEffect(() => {
    if (portalMode) {
      setSelectedRole(portalMode);
      return;
    }
    if (!prefillRole) return;
    setSelectedRole(prefillRole);
    const match = DEMO_ACCOUNTS.find((a) => a.role === prefillRole);
    if (match) {
      setEmail(match.email);
      setPassword(match.password);
    }
  }, [prefillRole, portalMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        email,
        password,
        expected_role: activeRole,
      });
      setAuth(data.user, data.access_token);
      toast.success(`Welcome back, ${data.user.full_name}!`);
      const role = data.user.role;
      navigate(
        role === 'candidate'
          ? '/candidate/dashboard'
          : role === 'recruiter'
          ? '/recruiter/dashboard'
          : '/admin/dashboard'
      );
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role: 'candidate' | 'recruiter') => {
    const match = DEMO_ACCOUNTS.find((a) => a.role === role);
    if (!match) return;
    setSelectedRole(role);
    setEmail(match.email);
    setPassword(match.password);
  };

  const switchTab = (role: 'candidate' | 'recruiter') => {
    setSelectedRole(role);
    setEmail('');
    setPassword('');
  };

  const heading =
    activeRole === 'admin'
      ? 'Admin Sign In'
      : activeRole === 'recruiter'
      ? 'Recruiter Sign In'
      : 'Candidate Sign In';

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xl shadow-slate-200/60 ${className}`}>
      {!portalMode && (
        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => switchTab('candidate')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
              activeRole === 'candidate'
                ? 'bg-white text-[#ff6b00] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Candidate
          </button>
          <button
            type="button"
            onClick={() => switchTab('recruiter')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
              activeRole === 'recruiter'
                ? 'bg-white text-violet-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Recruiter
          </button>
        </div>
      )}

      <div className="mb-5 flex items-center gap-2">
        {activeRole === 'admin' && <Shield className="h-5 w-5 text-emerald-600" />}
        <h3 className="text-xl font-bold text-slate-900">{heading}</h3>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
          <input
            type="email"
            required
            className="input-field"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              required
              className="input-field pr-10"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full flex items-center justify-center gap-2 py-2.5"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Signing in...
            </>
          ) : (
            'Sign In'
          )}
        </button>
      </form>

      {activeRole === 'candidate' && (
        <div className="mt-4 space-y-4">
          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="flex-shrink mx-3 text-xs text-slate-400 font-medium">or</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>
          <GoogleAuthButton mode="signin" />
        </div>
      )}

      {activeRole !== 'admin' && (
        <>
          <button
            type="button"
            onClick={() => fillDemo(activeRole)}
            className="mt-4 w-full text-xs py-2 px-3 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-600 font-semibold transition-colors"
          >
            Fill Demo {activeRole === 'candidate' ? 'Candidate' : 'Recruiter'} Credentials
          </button>

          <p className="text-center text-sm text-slate-500 mt-5">
            New here?{' '}
            <Link
              to={activeRole === 'recruiter' ? '/register?role=recruiter' : '/register'}
              className="text-[#ff6b00] font-semibold hover:underline"
            >
              Create {activeRole === 'recruiter' ? 'recruiter' : 'candidate'} account
            </Link>
          </p>
        </>
      )}

      {activeRole === 'admin' && (
        <p className="mt-4 text-xs text-center text-slate-400">
          Restricted administrator access.
        </p>
      )}
    </div>
  );
}
