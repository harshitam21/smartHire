import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Brain, CheckCircle2, Eye, History, Mic, Printer, ShieldAlert, TrendingUp } from 'lucide-react';
import api from '../../../../lib/api';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../../../store/authStore';
import LoadingSpinner from '../../../../components/ui/LoadingSpinner';
import {
  AttemptTrendChart,
  getScoreGrade,
  PerQuestionBarChart,
  PillarRadarChart,
  ScoreDonutGauge,
  SpeakingPaceBar,
} from '../components/ReportCharts';
import type { InterviewQuestion, InterviewSession, User } from '../../../../types';

export default function InterviewReportPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user } = useAuthStore();
  const isReviewer = user?.role === 'recruiter' || user?.role === 'admin';

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [candidate, setCandidate] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get<InterviewSession>(`/interviews/sessions/${sessionId}`);
        if (cancelled) return;
        setSession(data);
        if (isReviewer) {
          try {
            const usersRes = await api.get<User[]>('/users/?role=candidate');
            const match = usersRes.data.find((u) => u.id === data.candidate_id) || null;
            if (!cancelled) setCandidate(match);
          } catch { }
        } else {
          setCandidate(user || null);
        }
      } catch (err: any) {
        toast.error(err.response?.data?.detail || 'Failed to load assessment report');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, isReviewer, user]);

  if (loading) return <LoadingSpinner label="Preparing report..." minHeight="min-h-[60vh]" />;

  if (!session) {
    return (
      <div className="card text-center py-16">
        <AlertCircle className="h-14 w-14 text-rose-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-900">Report Not Found</h2>
        <Link to={isReviewer ? '/recruiter/dashboard' : '/candidate/interviews'} className="btn-primary inline-flex items-center gap-2 mt-5 text-xs">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </div>
    );
  }

  const dm = session.detailed_metrics || {};
  const questions: InterviewQuestion[] = session.questions || [];
  const responses = session.responses || [];
  const perQuestion: any[] = dm.per_question || [];
  const breakdown = dm.scoring_breakdown || {};
  const voiceSum: any = dm.voice_communication_summary || {};
  const visSum: any = dm.visual_attention_summary || {};
  const procTimeline: any[] = dm.proctoring_timeline || [];
  const typeMetrics = dm.type_metrics;
  const pe = dm.personality_ethics;
  const guardrails = dm.guardrail_summary;

  const dimLabels = dm.dimension_labels || {
    technical: 'Technical',
    communication: 'Communication',
    confidence: 'Confidence',
    professionalism: 'Professionalism',
  };
  const weights = dm.rubric_weights || {
    technical: 0.3,
    communication: 0.3,
    confidence: 0.25,
    professionalism: 0.15,
  };

  const pillars = [
    { label: dimLabels.technical, value: session.technical_score, weight: Math.round((weights.technical ?? 0.3) * 100), color: 'bg-[#ff6b00]' },
    { label: dimLabels.communication, value: session.communication_score, weight: Math.round((weights.communication ?? 0.3) * 100), color: 'bg-violet-600' },
    { label: dimLabels.confidence, value: session.confidence_score, weight: Math.round((weights.confidence ?? 0.25) * 100), color: 'bg-sky-600' },
    { label: dimLabels.professionalism, value: session.professionalism_score, weight: Math.round((weights.professionalism ?? 0.15) * 100), color: 'bg-emerald-600' },
  ];

  const answeredCount = perQuestion.length > 0
    ? perQuestion.filter((m) => m.answered !== false && m.rating !== 'Skipped').length
    : responses.filter((r) => (r.answer_text || '').trim()).length;
  const totalQuestions = questions.length || perQuestion.length || 0;
  const totalDurationSec = responses.reduce((sum, r) => sum + (Number(r.duration_seconds) || 0), 0);
  const completionPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const barItems = questions.map((q, idx) => {
    const qm = perQuestion.find((m) => m.question_id === q.id);
    const answered = Boolean(qm ? qm.answered !== false && qm.rating !== 'Skipped' : responses.some((r) => r.question_id === q.id && (r.answer_text || '').trim()));
    return {
      label: `Q${idx + 1}`,
      score: qm ? Number(qm.overall || 0) : 0,
      answered,
    };
  });

  const history = session.attempt_history || [];
  const trendPoints = [
    ...history.map((att) => ({ label: `#${att.attempt_number}`, score: Number(att.overall_score || 0) })),
    ...(session.status === 'completed'
      ? [{ label: 'Current', score: Number(session.overall_score || 0) }]
      : []),
  ];

  const backHref = `/candidate/interviews/${session.id}`;
  const reportDate = session.completed_at
    ? new Date(session.completed_at).toLocaleString()
    : new Date(session.created_at).toLocaleString();

  return (
    <div className="space-y-5 pb-10">
      {/* Screen-only action bar */}
      <div className="no-print max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-5 py-3 shadow-sm">
        <Link to={backHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#ff6b00] transition">
          <ArrowLeft className="h-4 w-4" /> Back to Session
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 hidden sm:inline">Video recordings are excluded from PDF</span>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
          >
            <Printer className="h-4 w-4" /> Save PDF
          </button>
        </div>
      </div>

      {/* Standalone Printable Report Document */}
      <article className="report-sheet max-w-[960px] mx-auto bg-white border border-slate-200 rounded-3xl shadow-lg overflow-hidden print:border-0 print:shadow-none print:rounded-none print:max-w-none">
        {/* Accent Band + Executive Header */}
        <div className="h-2 bg-gradient-to-r from-[#ff6b00] via-[#f25c05] to-[#0f172a]" />
        <div className="px-8 py-7 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#ff6b00]">
              <Brain className="h-4 w-4" /> SmartHire AI Assessment Report
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">{session.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="badge-blue uppercase font-semibold">{session.interview_type}</span>
              <span className="badge-gray uppercase font-semibold">{session.difficulty}</span>
              <span className="badge-green capitalize">{session.status}</span>
            </div>
          </div>

          <div className="text-xs text-slate-600 sm:text-right space-y-1 bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 min-w-[210px]">
            <p className="font-bold text-slate-900 text-sm">{candidate?.full_name || `Candidate #${session.candidate_id}`}</p>
            {candidate?.email && <p className="text-slate-500">{candidate.email}</p>}
            {candidate?.organization && <p className="text-slate-500">{candidate.organization}</p>}
            <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-200/70">{reportDate}</p>
          </div>
        </div>

        <div className="px-8 py-7 space-y-8">
          {/* Executive Summary KPIs + Donut */}
          <section className="report-page-break-avoid grid grid-cols-1 md:grid-cols-12 gap-6 items-center bg-[#f8fafc] border border-slate-200/80 rounded-2xl p-6">
            <div className="md:col-span-3 flex justify-center">
              <ScoreDonutGauge score={session.overall_score} />
            </div>

            <div className="md:col-span-6 space-y-3">
              {pillars.map((p) => (
                <div key={p.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-700">
                      {p.label} <span className="text-slate-400 font-normal">({p.weight}%)</span>
                    </span>
                    <span className="text-slate-900 font-bold">{p.value.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
                    <div className={`${p.color} h-full rounded-full`} style={{ width: `${Math.max(0, Math.min(100, p.value))}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="md:col-span-3 grid grid-cols-2 md:grid-cols-1 gap-2.5 text-xs">
              <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
                <span className="text-slate-400 block">Questions Answered</span>
                <strong className="text-base text-slate-900">{answeredCount} / {totalQuestions}</strong>
                <span className="text-[10.5px] text-slate-500 ml-1">({completionPct}%)</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
                <span className="text-slate-400 block">Response Time</span>
                <strong className="text-base text-slate-900">
                  {Math.floor(totalDurationSec / 60)}m {totalDurationSec % 60}s
                </strong>
              </div>
              {breakdown.completion_factor != null && (
                <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 col-span-2 md:col-span-1">
                  <span className="text-slate-400 block">Quality (Pre-Scale)</span>
                  <strong className="text-sm text-slate-900">
                    {breakdown.answered_quality_score ?? session.overall_score}% × {breakdown.completion_factor}
                  </strong>
                </div>
              )}
            </div>
          </section>

          {/* Guardrail Banner if flagged */}
          {(guardrails?.total_flags ?? 0) > 0 && (
            <section className="report-page-break-avoid flex items-start gap-3 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 text-xs text-rose-900">
              <ShieldAlert className="h-4 w-4 text-rose-600 mt-0.5 flex-shrink-0" />
              <div>
                <strong>Integrity Guardrail Notices ({guardrails.total_flags}): </strong>
                {Object.entries(guardrails.counts_by_type || {})
                  .map(([k, v]) => `${k.replace(/_/g, ' ')} (${v})`)
                  .join(' • ')}
              </div>
            </section>
          )}

          {/* Visual Analytics Charts */}
          <section className="report-page-break-avoid space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <TrendingUp className="h-4 w-4 text-[#ff6b00]" />
              <h2 className="text-base font-extrabold text-slate-900">Performance Analytics</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 border border-slate-200 rounded-2xl p-4 bg-white">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Score by Question</h3>
                <PerQuestionBarChart items={barItems} average={session.overall_score} />
              </div>
              <div className="md:col-span-5 border border-slate-200 rounded-2xl p-4 bg-white flex flex-col justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Pillar Profile (vs 75% target)</h3>
                <PillarRadarChart pillars={pillars.map((p) => ({ label: p.label, value: p.value }))} />
              </div>
            </div>
          </section>

          {/* Round-Specific Metrics + Personality & Ethics */}
          {(typeMetrics?.metrics?.length > 0 || pe) && (
            <section className="report-page-break-avoid grid grid-cols-1 md:grid-cols-2 gap-5">
              {typeMetrics?.metrics?.length > 0 && (
                <div className="border border-slate-200 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Round Metrics</h3>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {typeMetrics.metrics.map((m: any, i: number) => (
                      <div key={i} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                        <span className="text-slate-400 block text-[11px]">{m.label}</span>
                        <strong className="text-slate-900">{m.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pe && (
                <div className="border border-violet-200 bg-violet-50/40 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-violet-950">Personality &amp; Ethics</h3>
                  <div className="space-y-2 text-xs">
                    {[
                      { label: 'Ethics & Integrity', value: pe.ethics_integrity_score ?? 0 },
                      { label: 'Empathy & EQ', value: pe.empathy_eq_score ?? 0 },
                      { label: 'Accountability', value: pe.accountability_ownership_score ?? 0 },
                    ].map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between font-semibold text-violet-950">
                          <span>{row.label}</span>
                          <span>{row.value}%</span>
                        </div>
                        <div className="h-2 bg-white rounded-full overflow-hidden border border-violet-100">
                          <div className="h-full bg-violet-600 rounded-full" style={{ width: `${Math.max(0, Math.min(100, row.value))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  {pe.ethical_observation && <p className="text-xs text-slate-700 leading-relaxed">{pe.ethical_observation}</p>}
                  {Array.isArray(pe.personality_traits) && pe.personality_traits.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pe.personality_traits.map((t: string, i: number) => (
                        <span key={i} className="text-[11px] font-semibold bg-white text-violet-800 border border-violet-200 px-2.5 py-0.5 rounded-full">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Voice Delivery & Visual Attention / Proctoring */}
          <section className="report-page-break-avoid grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Mic className="h-4 w-4 text-[#ff6b00]" /> Voice &amp; Delivery
              </div>
              {voiceSum.status === 'available' ? (
                <div className="space-y-3 text-xs">
                  <SpeakingPaceBar wpm={voiceSum.avg_wpm} />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Profile</span>
                      <strong className="text-slate-900">{voiceSum.delivery_indicator}</strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Volume Stability</span>
                      <strong className="text-slate-900">
                        {voiceSum.avg_volume_consistency_pct != null ? `${voiceSum.avg_volume_consistency_pct}%` : 'N/A'}
                      </strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Filler Words</span>
                      <strong className="text-slate-900">{voiceSum.total_filler_words ?? 0}</strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Long Pauses</span>
                      <strong className="text-slate-900">{voiceSum.total_long_pauses ?? 0}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {voiceSum.message || 'Voice metrics unavailable (typed responses).'}
                </p>
              )}
            </div>

            <div className="border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Eye className="h-4 w-4 text-emerald-600" /> Visual Attention &amp; Integrity
              </div>
              {Object.keys(visSum).length > 0 ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Screen Attention</span>
                      <strong className="text-slate-900">{visSum.screen_facing_pct != null ? `${visSum.screen_facing_pct}%` : 'N/A'}</strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Posture Stability</span>
                      <strong className="text-slate-900">{visSum.posture_stability_pct != null ? `${visSum.posture_stability_pct}%` : 'N/A'}</strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Face Visible</span>
                      <strong className="text-slate-900">{visSum.face_visible_pct != null ? `${visSum.face_visible_pct}%` : 'N/A'}</strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-slate-400 block">Body Language</span>
                      <strong className="text-slate-900">{visSum.body_language_indicator || 'Calm / Neutral'}</strong>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 col-span-2 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Downward Gaze: <strong>{visSum.downward_gaze_events ?? 0}</strong></span>
                      <span>Phone: <strong className={(visSum.phone_detected_events ?? 0) > 0 ? 'text-rose-600' : undefined}>{visSum.phone_detected_events ?? 0}</strong></span>
                      <span>Tab Switches: <strong>{visSum.tab_switch_count ?? 0}</strong></span>
                      <span>FS Exits: <strong>{visSum.fullscreen_exit_count ?? 0}</strong></span>
                    </div>
                  </div>
                  {procTimeline.length > 0 && (
                    <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50 space-y-1 text-[11px]">
                      <span className="font-bold text-slate-600 block">Proctoring Timeline ({procTimeline.length})</span>
                      {procTimeline.slice(0, 8).map((ev, i) => (
                        <div key={i} className="text-slate-600">
                          <span className="font-mono text-slate-900">[{ev.elapsed}]</span> {ev.label}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  No visual attention telemetry recorded.
                </p>
              )}
            </div>
          </section>

          {/* Qualitative Feedback */}
          <section className="report-page-break-avoid grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="border border-emerald-200 bg-emerald-50/50 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Key Strengths
              </h3>
              <ul className="space-y-1.5 text-emerald-950 list-disc list-inside">
                {(session.strengths || []).length > 0
                  ? session.strengths.map((s, i) => <li key={i}>{s}</li>)
                  : <li className="text-slate-400">None recorded</li>}
              </ul>
            </div>

            <div className="border border-amber-200 bg-amber-50/50 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-amber-900">Areas to Improve</h3>
              <ul className="space-y-1.5 text-amber-950 list-disc list-inside">
                {(session.weaknesses || []).length > 0
                  ? session.weaknesses.map((w, i) => <li key={i}>{w}</li>)
                  : <li className="text-slate-400">None recorded</li>}
              </ul>
            </div>

            <div className="border border-orange-200 bg-orange-50/50 rounded-2xl p-4 space-y-2">
              <h3 className="font-bold text-[#c2410c]">Recommended Next Steps</h3>
              <ul className="space-y-1.5 text-[#7c2d12] list-disc list-inside">
                {(session.improvement_suggestions || []).length > 0
                  ? session.improvement_suggestions.map((s, i) => <li key={i}>{s}</li>)
                  : <li className="text-slate-400">None recorded</li>}
              </ul>
            </div>
          </section>

          {/* Detailed Question Breakdown */}
          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 border-b border-slate-200 pb-2">
              Question-by-Question Evaluation ({questions.length})
            </h2>
            <div className="space-y-3">
              {questions.map((q, idx) => {
                const resp = responses.find((r) => r.question_id === q.id);
                const qm = perQuestion.find((m) => m.question_id === q.id);
                const isSkipped = qm ? qm.answered === false || qm.rating === 'Skipped' : !(resp?.answer_text || '').trim();
                const grade = getScoreGrade(qm ? Number(qm.overall || 0) : 0);

                return (
                  <div key={q.id} className="report-page-break-avoid border border-slate-200 rounded-2xl p-4 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-bold text-slate-900 leading-snug">
                        <span className="text-[#ff6b00] mr-1.5">Q{idx + 1}.</span>
                        {q.question}
                      </p>
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border flex-shrink-0 ${isSkipped ? 'bg-slate-100 text-slate-500 border-slate-200' : `${grade.bg} ${grade.color}`}`}>
                        {isSkipped ? 'Skipped' : `${qm?.overall ?? 0}% • ${qm?.rating || grade.label}`}
                      </span>
                    </div>

                    {!isSkipped && qm && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        <div><span className="text-slate-400">{dimLabels.technical}: </span><strong>{qm.technical_score}%</strong></div>
                        <div><span className="text-slate-400">{dimLabels.communication}: </span><strong>{qm.communication_score}%</strong></div>
                        <div><span className="text-slate-400">{dimLabels.confidence}: </span><strong>{qm.confidence_score}%</strong></div>
                        <div><span className="text-slate-400">{dimLabels.professionalism}: </span><strong>{qm.professionalism_score}%</strong></div>
                      </div>
                    )}

                    <div className="text-xs text-slate-700 bg-slate-50/70 rounded-xl px-3 py-2 border border-slate-100">
                      <span className="font-bold text-slate-500 block mb-0.5">Candidate Transcript</span>
                      {resp?.answer_text || <span className="italic text-slate-400">No response submitted.</span>}
                    </div>

                    {qm?.evaluation_summary && (
                      <p className="text-xs text-slate-700 leading-relaxed">
                        <strong className="text-slate-900">Evaluator Notes: </strong>
                        {qm.evaluation_summary}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Attempt History Trend & Table */}
          {history.length > 0 && (
            <section className="report-page-break-avoid space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <History className="h-4 w-4 text-[#ff6b00]" />
                <h2 className="text-base font-extrabold text-slate-900">Reattempt Progress ({history.length} prior)</h2>
              </div>

              {trendPoints.length >= 2 && (
                <div className="border border-slate-200 rounded-2xl p-4">
                  <AttemptTrendChart points={trendPoints} />
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Attempt</th>
                      <th className="py-2.5 px-4">Completed</th>
                      <th className="py-2.5 px-4">Overall</th>
                      <th className="py-2.5 px-4">Tech</th>
                      <th className="py-2.5 px-4">Comm</th>
                      <th className="py-2.5 px-4">Conf</th>
                      <th className="py-2.5 px-4">Prof</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((att) => (
                      <tr key={att.attempt_number}>
                        <td className="py-2 px-4 font-bold text-slate-900">#{att.attempt_number}</td>
                        <td className="py-2 px-4 text-slate-500">{new Date(att.completed_at).toLocaleDateString()}</td>
                        <td className="py-2 px-4 font-bold text-[#ea580c]">{att.overall_score}%</td>
                        <td className="py-2 px-4">{att.technical_score}%</td>
                        <td className="py-2 px-4">{att.communication_score}%</td>
                        <td className="py-2 px-4">{att.confidence_score}%</td>
                        <td className="py-2 px-4">{att.professionalism_score}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <footer className="px-8 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-[11px] text-slate-400">
          <span>Generated by SmartHire AI</span>
          <span>Confidential Assessment Report</span>
        </footer>
      </article>
    </div>
  );
}
