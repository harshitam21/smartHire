import { ArrowRight, Shield, Users, Video } from 'lucide-react';
import { Link } from 'react-router-dom';

interface RolePortalsSectionProps {
  onSelectRole: (role?: 'candidate' | 'recruiter' | 'admin') => void;
}

export default function RolePortalsSection({ onSelectRole }: RolePortalsSectionProps) {
  return (
    <section id="roles" className="py-20 bg-white border-t border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition space-y-3">
            <div className="p-2.5 bg-[#fff3e8] text-[#ff6b00] rounded-xl w-fit">
              <Video className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Candidate Portal</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Upload resumes, practice voice-enabled mock interviews, review attempt history, and export reports.
            </p>
            <Link
              to="/login/candidate"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#ff6b00] hover:underline pt-1"
            >
              Candidate Login <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition space-y-3">
            <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl w-fit">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Recruiter Portal</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Compare candidates side-by-side, inspect rubric scorecards, create templates, and assign rounds.
            </p>
            <Link
              to="/login/recruiter"
              className="inline-flex items-center gap-1 text-xs font-bold text-violet-600 hover:underline pt-1"
            >
              Recruiter Login <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition space-y-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl w-fit">
              <Shield className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Admin Portal</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Manage users, audit platform activity, and configure system settings. Sign-in only for authorized administrators.
            </p>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline pt-1"
            >
              Admin Login <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="bg-[#f7f8fa] border border-slate-200 rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Ready to run your first AI mock interview?</h2>
            <p className="text-sm text-slate-600 mt-1">
              Create a Candidate or Recruiter account in seconds, or sign in through your portal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectRole()}
            className="btn-primary px-6 py-2.5 text-sm inline-flex items-center gap-2"
          >
            Start Free <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
