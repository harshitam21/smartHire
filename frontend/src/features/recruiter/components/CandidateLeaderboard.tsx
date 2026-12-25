import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3 } from 'lucide-react';
import type { User } from '../../../types';

export interface RankedCandidate {
  candidate: User;
  completedCount: number;
  avgOverall: number;
  avgTech: number;
  avgComm: number;
  avgConf: number;
  latestSessionId?: number;
}

export default function CandidateLeaderboard({ rankings }: { rankings: RankedCandidate[] }) {
  const navigate = useNavigate();

  return (
    <div className="lg:col-span-5 card space-y-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#ff6b00]" />
          <h2 className="text-lg font-bold text-slate-900">Candidate Leaderboard</h2>
        </div>
        <Link to="/recruiter/candidates" className="text-xs font-bold text-[#ff6b00] hover:underline flex items-center gap-1">
          Directory &amp; Compare <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {rankings.length === 0 ? (
        <p className="text-sm text-slate-400 py-8 text-center">No candidates registered yet.</p>
      ) : (
        <div className="space-y-3.5">
          {rankings.slice(0, 6).map((item, idx) => (
            <div key={item.candidate.id} className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/70 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-7 w-7 rounded-xl text-xs font-extrabold flex items-center justify-center flex-shrink-0 ${
                      idx === 0 ? 'bg-[#fff3e8] text-[#ea580c]' : 'bg-violet-50 text-violet-700'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{item.candidate.full_name}</p>
                    <p className="text-xs text-slate-500">
                      {item.completedCount} completed {item.completedCount === 1 ? 'session' : 'sessions'}
                    </p>
                  </div>
                </div>
                <span
                  className={`badge ${
                    item.avgOverall >= 75 ? 'badge-green' : item.avgOverall >= 50 ? 'badge-blue' : 'badge-gray'
                  } text-xs font-bold flex-shrink-0`}
                >
                  {item.completedCount > 0 ? `${item.avgOverall}%` : 'Pending'}
                </span>
              </div>

              {item.completedCount > 0 && (
                <>
                  <div className="w-full h-2 bg-slate-200/70 rounded-full overflow-hidden">
                    <div className="h-full bg-[#ff6b00] rounded-full transition-all" style={{ width: `${item.avgOverall}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <div className="flex gap-3">
                      <span>Tech: <strong>{item.avgTech}%</strong></span>
                      <span>Comm: <strong>{item.avgComm}%</strong></span>
                      <span>Conf: <strong>{item.avgConf}%</strong></span>
                    </div>
                    {item.latestSessionId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/candidate/interviews/${item.latestSessionId}`)}
                        className="text-[#ff6b00] font-semibold hover:underline"
                      >
                        Insights →
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
