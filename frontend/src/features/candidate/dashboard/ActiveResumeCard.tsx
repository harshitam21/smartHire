import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight } from 'lucide-react';
import type { Resume } from '../../../types';

interface ActiveResumeCardProps {
  latestResume: Resume | null;
}

export default function ActiveResumeCard({ latestResume }: ActiveResumeCardProps) {
  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <h2 className="text-lg font-bold text-slate-900">Active Resume Profile</h2>
        <Link to="/candidate/resume" className="text-xs font-semibold text-[#ff6b00] hover:underline flex items-center gap-1">
          Edit <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {latestResume ? (
        <div className="space-y-3.5">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
            <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Active File</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">{latestResume.filename}</p>
          </div>

          {latestResume.summary && (
            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
              {latestResume.summary}
            </p>
          )}

          <div>
            <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-2">Extracted Skills</p>
            <div className="flex flex-wrap gap-1.5">
              {latestResume.skills.slice(0, 10).map((skill, idx) => (
                <span key={idx} className="badge-blue text-xs px-2.5 py-1">
                  {skill}
                </span>
              ))}
              {latestResume.skills.length > 10 && (
                <span className="badge-gray text-xs px-2.5 py-1">+{latestResume.skills.length - 10} more</span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-8">
          <AlertCircle className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm text-slate-500">No resume uploaded yet.</p>
          <Link to="/candidate/resume" className="btn-primary mt-3 inline-block text-xs">
            Upload Resume Now
          </Link>
        </div>
      )}
    </div>
  );
}
