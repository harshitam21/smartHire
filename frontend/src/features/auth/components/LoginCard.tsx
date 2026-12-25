import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import api from '../../../lib/api';
import { useAuthStore } from '../../../store/authStore';
import toast from 'react-hot-toast';
import GoogleAuthButton from './GoogleAuthButton';

export const DEMO_ACCOUNTS = [
  { label: 'Demo Candidate', email: 'candidate@smarthire.ai', password: 'Candidate@12345', role: 'candidate' },
  { label: 'Demo Recruiter', email: 'recruiter@smarthire.ai', password: 'Recruiter@12345', role: 'recruiter' },
  { label: 'Demo Admin', email: 'admin@smarthire.ai', password: 'Admin@12345', role: 'admin' },
] as const;

interface LoginCardProps {
  prefillRole?: 'candidate' | 'recruiter' | 'admin' | null;
  className?: string;
}

export default function LoginCard({
  prefillRole = null,
  className = '',
}: LoginCardProps) {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<'candidate' | 'recruiter' | 'admin'>(prefillRole || 'candidate');

  useEffect(() => {
    if (!prefillRole) return;
    setSelectedRole(prefillRole);
    const match = DEMO_ACCOUNTS.find((a) => a.role === prefillRole);
    if (match) {
      setEmail(match.email);
      setPassword(match.password);
    }
  }, [prefillRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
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

  const fillDemo = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setSelectedRole(acc.role);
    setEmail(acc.email);
    setPassword(acc.password);
  };

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xl shadow-slate-200/60 ${className}`}>
      <div className="mb-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#ff6b00] mb-1">
          <LogIn className="h-3.5 w-3.5" />
          Workspace Sign In
        </div>
        <h3 className="text-xl font-bold text-slate-900">Sign in to SmartHire AI</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Access Candidate, Recruiter, or Admin portals directly.
        </p>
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

      {selectedRole === 'candidate' ? (
        <div className="mt-4 space-y-4">
          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="flex-shrink mx-3 text-xs text-slate-400 font-medium">or</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>
          <GoogleAuthButton mode="signin" />
        </div>
      ) : (
        <p className="mt-4 text-[11px] text-center text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl py-2 px-3">
          Google sign-in is disabled for Recruiter and Admin accounts.
        </p>
      )}

      <div className="mt-5">
        <p className="text-xs text-slate-500 text-center mb-2">Quick Demo Access</p>
        <div className="grid grid-cols-3 gap-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.role}
              type="button"
              onClick={() => fillDemo(acc)}
              className="text-xs py-1.5 px-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-600 font-medium transition-colors"
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-center text-sm text-slate-500 mt-5">
        New here?{' '}
        <Link to="/register" className="text-[#ff6b00] font-semibold hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
