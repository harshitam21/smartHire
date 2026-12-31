import { Link } from 'react-router-dom';
import { Brain, ArrowLeft } from 'lucide-react';
import LoginCard from '../components/LoginCard';

interface RoleLoginPageProps {
  role: 'candidate' | 'recruiter' | 'admin';
}

export default function RoleLoginPage({ role }: RoleLoginPageProps) {
  const subtitle =
    role === 'admin'
      ? 'Authorized Platform Administrator'
      : role === 'recruiter'
      ? 'Recruiter Portal'
      : 'Candidate Portal';

  return (
    <div className="min-h-screen bg-[#f7f8fa] flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="p-2.5 bg-[#ff6b00] rounded-2xl shadow-md">
              <Brain className="h-7 w-7 text-white" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">
              SmartHire <span className="text-[#ff6b00]">AI</span>
            </span>
          </Link>
          <p className="text-sm font-semibold text-slate-500">{subtitle}</p>
        </div>

        <LoginCard portalMode={role} />

        <div className="flex items-center justify-between text-xs font-medium text-slate-500 px-1">
          <Link to="/" className="inline-flex items-center gap-1 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <div className="flex items-center gap-3">
            {role !== 'candidate' && (
              <Link to="/login/candidate" className="text-[#ff6b00] hover:underline">
                Candidate Login →
              </Link>
            )}
            {role !== 'recruiter' && (
              <Link to="/login/recruiter" className="text-violet-600 hover:underline">
                Recruiter Login →
              </Link>
            )}
            {role !== 'admin' && (
              <Link to="/admin/login" className="text-emerald-600 hover:underline">
                Admin Login →
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
