import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, BarChart3, TrendingUp, Target } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import { isEvaluatedSession } from '../../../lib/utils';
import type { InterviewSession } from '../../../types';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import MetricCard from '../../../components/ui/MetricCard';
import EmptyState from '../../../components/ui/EmptyState';
import {
  AttemptTrendChart,
  PillarRadarChart,
  getScoreGrade,
} from '../interviews/components/ReportCharts';

export default function CandidateAnalyticsPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get<InterviewSession[]>('/interviews/sessions');
        setSessions(data);
      } catch {
        toast.error('Failed to load analytics');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingSpinner label="Loading performance analytics..." />;

  const evaluated = sessions
    .filter(isEvaluatedSession)
    .sort((a, b) => new Date(a.completed_at || a.created_at).getTime() - new Date(b.completed_at || b.created_at).getTime());

  if (evaluated.length === 0) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm">
          <h1 className="text-3xl font-extrabold text-slate-900">Analytics</h1>
        </div>
        <EmptyState
          icon={BarChart3}
          title="No Analytics Data Yet"
          description="Complete at least one mock interview to unlock your score trends, pillar breakdown, and progress insights."
          action={
            <button type="button" onClick={() => navigate('/candidate/interviews')} className="btn-primary text-sm">
              Start Mock Interview
            </button>
          }
        />
      </div>
    );
  }

  const avg = (key: keyof Pick<InterviewSession, 'overall_score' | 'technical_score' | 'communication_score' | 'confidence_score' | 'professionalism_score'>) =>
    evaluated.reduce((sum, s) => sum + (Number(s[key]) || 0), 0) / evaluated.length;

  const avgOverall = avg('overall_score');
  const bestScore = Math.max(...evaluated.map((s) => s.overall_score));
  const delta = evaluated.length >= 2 ? evaluated[evaluated.length - 1].overall_score - evaluated[0].overall_score : 0;

  const trendPoints = evaluated.slice(-8).map((s, idx) => ({
    label: `#${idx + 1}`,
    score: s.overall_score,
  }));

  const pillars = [
    { label: 'Technical', value: avg('technical_score') },
    { label: 'Communication', value: avg('communication_score') },
    { label: 'Confidence', value: avg('confidence_score') },
    { label: 'Professionalism', value: avg('professionalism_score') },
  ];

  const byTypeMap: Record<string, { total: number; count: number }> = {};
  for (const s of evaluated) {
    const t = s.interview_type || 'technical';
    if (!byTypeMap[t]) byTypeMap[t] = { total: 0, count: 0 };
    byTypeMap[t].total += s.overall_score;
    byTypeMap[t].count += 1;
  }
  const byType = Object.entries(byTypeMap)
    .map(([type, info]) => ({ type, avg: info.total / info.count, count: info.count }))
    .sort((a, b) => b.avg - a.avg);

  const countTop = (lists: string[][]) => {
    const counts: Record<string, number> = {};
    for (const list of lists) {
      for (const item of list || []) {
        const cleaned = item.trim();
        if (cleaned) counts[cleaned] = (counts[cleaned] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  };

  const topStrengths = countTop(evaluated.map((s) => s.strengths || []));
  const topWeaknesses = countTop(evaluated.map((s) => s.weaknesses || []));

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm">
        <h1 className="text-3xl font-extrabold text-slate-900">Analytics</h1>
        <p className="text-sm text-slate-500 mt-1">
          Performance across {evaluated.length} evaluated {evaluated.length === 1 ? 'session' : 'sessions'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard icon={BarChart3} iconBgClass="bg-[#fff3e8] text-[#ff6b00]" label="Evaluated Rounds" value={evaluated.length} />
        <MetricCard icon={Target} iconBgClass="bg-sky-50 text-sky-600" label="Average Score" value={`${avgOverall.toFixed(1)}%`} />
        <MetricCard icon={Award} iconBgClass="bg-emerald-50 text-emerald-600" label="Best Score" value={`${bestScore.toFixed(1)}%`} />
        <MetricCard
          icon={TrendingUp}
          iconBgClass={delta >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}
          label="Score Change"
          value={evaluated.length >= 2 ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%` : '—'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">Score Trend</h2>
          {trendPoints.length >= 2 ? (
            <AttemptTrendChart points={trendPoints} />
          ) : (
            <p className="text-sm text-slate-400 py-12 text-center">Complete one more interview to plot your score trend.</p>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">Average Pillar Scores</h2>
          <PillarRadarChart pillars={pillars} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">By Interview Type</h2>
          <div className="space-y-3">
            {byType.map(({ type, avg: typeAvg, count }) => {
              const grade = getScoreGrade(typeAvg);
              return (
                <div key={type} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="capitalize text-slate-700">{type} ({count})</span>
                    <span className={grade.color}>{typeAvg.toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, Math.max(2, typeAvg))}%`, backgroundColor: grade.stroke }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">Recurring Strengths</h2>
          {topStrengths.length === 0 ? (
            <p className="text-xs text-slate-400">No strengths recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs text-slate-700">
              {topStrengths.map(([text, count]) => (
                <li key={text} className="flex items-start justify-between gap-2 bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5">
                  <span>{text}</span>
                  <span className="text-[11px] font-bold text-emerald-700 shrink-0">{count}×</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">Focus Areas</h2>
          {topWeaknesses.length === 0 ? (
            <p className="text-xs text-slate-400">No focus areas recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs text-slate-700">
              {topWeaknesses.map(([text, count]) => (
                <li key={text} className="flex items-start justify-between gap-2 bg-amber-50/70 border border-amber-100 rounded-xl p-2.5">
                  <span>{text}</span>
                  <span className="text-[11px] font-bold text-amber-700 shrink-0">{count}×</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
