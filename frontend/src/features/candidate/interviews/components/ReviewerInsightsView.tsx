import { Link } from 'react-router-dom';
import { ArrowLeft, Download, Eye, History, Mic, Printer, Video } from 'lucide-react';
import { StatusBadge } from '../../../../components/ui/StatusBadge';
import { formatClockTime } from '../../../../lib/utils';
import type { InterviewQuestion, InterviewSession } from '../../../../types';

interface ReviewerInsightsViewProps {
  session: InterviewSession;
  userRole?: string;
  recordedVideoUrl?: string | null;
  isLoadingRecording?: boolean;
  recordingError?: string | null;
  onDownloadRecording: () => void;
}

export default function ReviewerInsightsView({
  session,
  userRole,
  recordedVideoUrl,
  isLoadingRecording = false,
  recordingError = null,
  onDownloadRecording,
}: ReviewerInsightsViewProps) {
  const questions: InterviewQuestion[] = session.questions || [];
  const responses = session.responses || [];
  const perQuestionMetrics: any[] = session.detailed_metrics?.per_question || [];
  const voiceSum: any = session.detailed_metrics?.voice_communication_summary || {};
  const visSum: any = session.detailed_metrics?.visual_attention_summary || {};
  const procTimeline: any[] = session.detailed_metrics?.proctoring_timeline || [];
  const dimLabels = session.detailed_metrics?.dimension_labels || {
    technical: 'Technical',
    communication: 'Communication',
    confidence: 'Confidence',
    professionalism: 'Professionalism',
  };
  const weights = session.detailed_metrics?.rubric_weights || {
    technical: 0.3,
    communication: 0.3,
    confidence: 0.25,
    professionalism: 0.15,
  };
  const typeMetrics = session.detailed_metrics?.type_metrics;
  const modeLabel = session.detailed_metrics?.interview_mode_label;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to={userRole === 'admin' ? '/admin/dashboard' : '/recruiter/candidates'}
              className="text-xs text-gray-500 hover:text-brand-600 flex items-center gap-1 font-medium"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Recruiter Portal
            </Link>
            <span className="text-gray-300">•</span>
            <span className="badge-blue text-xs uppercase">{session.interview_type} Round</span>
            <span className="badge-gray text-xs uppercase">{session.difficulty} Level</span>
            {modeLabel && (
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-violet-100 text-violet-800">
                {modeLabel}
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold text-gray-900">{session.title} — Evaluation Insights</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <Link to={`/candidate/interviews/${session.id}/report`} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
            <Printer className="h-3.5 w-3.5" /> View &amp; Save PDF
          </Link>
          {session.has_recording && (
            <button type="button" onClick={onDownloadRecording} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5" /> Video
            </button>
          )}
          <StatusBadge status={session.status} className="text-xs ml-2" />
        </div>
      </div>

      {(session.has_recording || recordedVideoUrl) && (
        <div className="card space-y-2.5 no-print">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Video className="h-4 w-4 text-brand-600" />
              Session Camera Recording
              {(session.recording_duration_seconds ?? 0) > 0 && (
                <span className="text-xs font-normal text-slate-500">
                  ({formatClockTime(session.recording_duration_seconds || 0)})
                </span>
              )}
            </h2>
            <button type="button" onClick={onDownloadRecording} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> Download Video
            </button>
          </div>
          {isLoadingRecording ? (
            <div className="w-full h-48 rounded-xl bg-slate-900 text-slate-300 flex items-center justify-center text-xs">
              Loading video player...
            </div>
          ) : recordingError ? (
            <div className="w-full rounded-xl bg-amber-50 border border-amber-200 text-amber-800 p-4 text-xs">
              {recordingError} Use Download Video to save the file locally.
            </div>
          ) : recordedVideoUrl ? (
            <video src={recordedVideoUrl} controls playsInline preload="metadata" className="w-full max-h-[420px] rounded-xl bg-black" />
          ) : null}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="card text-center">
          <span className="text-xs text-gray-500 block">Overall Score</span>
          <span className="text-2xl font-extrabold text-primary-700">{session.overall_score}%</span>
        </div>
        <div className="card text-center">
          <span className="text-xs text-gray-500 block">
            {dimLabels.technical} ({Math.round((weights.technical ?? 0.3) * 100)}%)
          </span>
          <span className="text-xl font-bold text-gray-900">{session.technical_score}%</span>
        </div>
        <div className="card text-center">
          <span className="text-xs text-gray-500 block">
            {dimLabels.communication} ({Math.round((weights.communication ?? 0.3) * 100)}%)
          </span>
          <span className="text-xl font-bold text-gray-900">{session.communication_score}%</span>
        </div>
        <div className="card text-center">
          <span className="text-xs text-gray-500 block">
            {dimLabels.confidence} ({Math.round((weights.confidence ?? 0.25) * 100)}%)
          </span>
          <span className="text-xl font-bold text-gray-900">{session.confidence_score}%</span>
        </div>
        <div className="card text-center">
          <span className="text-xs text-gray-500 block">
            {dimLabels.professionalism} ({Math.round((weights.professionalism ?? 0.15) * 100)}%)
          </span>
          <span className="text-xl font-bold text-gray-900">{session.professionalism_score}%</span>
        </div>
      </div>

      {session.detailed_metrics?.scoring_breakdown?.formula && (
        <p className="text-xs text-slate-600 bg-slate-50 px-4 py-2 rounded-xl border border-slate-200">
          <strong>Scoring Formula:</strong> {session.detailed_metrics.scoring_breakdown.formula} • Substantive answers:{' '}
          {session.detailed_metrics.scoring_breakdown.substantive_answers_count ?? 0} • Non-substantive:{' '}
          {session.detailed_metrics.scoring_breakdown.non_substantive_answers_count ?? 0}
        </p>
      )}

      {(session.detailed_metrics?.guardrail_summary?.total_flags ?? 0) > 0 && (
        <p className="text-xs text-rose-800 bg-rose-50 px-4 py-2.5 rounded-xl border border-rose-200 font-medium">
          <strong>Guardrail Notices ({session.detailed_metrics?.guardrail_summary?.total_flags}):</strong>{' '}
          {Object.entries(session.detailed_metrics?.guardrail_summary?.counts_by_type || {})
            .map(([k, v]) => `${k.replace(/_/g, ' ')} (${v})`)
            .join(' • ')}
        </p>
      )}

      {typeMetrics?.metrics && typeMetrics.metrics.length > 0 && (
        <div className="card space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Round-Specific Evaluation Metrics ({typeMetrics.mode_label})</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {typeMetrics.metrics.map((m: any, idx: number) => (
              <div key={idx} className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <span className="text-slate-400 block">{m.label}</span>
                <strong className="text-slate-900">{m.value}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {session.detailed_metrics?.personality_ethics && (
        <div className="card space-y-2.5 border-violet-200 bg-violet-50/30">
          <h3 className="text-sm font-bold text-violet-950">Personality &amp; Ethics Profile</h3>
          <p className="text-xs text-slate-700">{session.detailed_metrics.personality_ethics.ethical_observation}</p>
          <div className="flex flex-wrap gap-2">
            {(session.detailed_metrics.personality_ethics.personality_traits || []).map((trait: string, ti: number) => (
              <span
                key={ti}
                className="bg-white text-violet-800 border border-violet-200 px-3 py-1 rounded-full font-semibold text-xs"
              >
                {trait}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="card space-y-2">
          <h3 className="text-sm font-bold text-emerald-800">Key Strengths</h3>
          <ul className="list-disc list-inside text-xs text-gray-700 space-y-1">
            {(session.strengths || []).length > 0
              ? session.strengths.map((s, i) => <li key={i}>{s}</li>)
              : <li className="text-gray-400">No strengths recorded yet.</li>}
          </ul>
        </div>
        <div className="card space-y-2">
          <h3 className="text-sm font-bold text-amber-800">Areas for Improvement</h3>
          <ul className="list-disc list-inside text-xs text-gray-700 space-y-1">
            {(session.weaknesses || []).length > 0
              ? session.weaknesses.map((w, i) => <li key={i}>{w}</li>)
              : <li className="text-gray-400">No weaknesses recorded yet.</li>}
          </ul>
        </div>
        <div className="card space-y-2">
          <h3 className="text-sm font-bold text-[#ea580c]">Actionable Suggestions</h3>
          <ul className="list-disc list-inside text-xs text-gray-700 space-y-1">
            {(session.improvement_suggestions || []).length > 0
              ? session.improvement_suggestions.map((s, i) => <li key={i}>{s}</li>)
              : <li className="text-gray-400">No suggestions recorded yet.</li>}
          </ul>
        </div>
      </div>

      {session.status === 'completed' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="card space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Mic className="h-4 w-4 text-[#ff6b00]" /> Voice &amp; Delivery Summary
            </h3>
            {voiceSum.status === 'available' ? (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <span className="text-slate-400 block">Delivery Profile</span>
                  <strong className="text-slate-900">{voiceSum.delivery_indicator}</strong>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <span className="text-slate-400 block">Average Pace</span>
                  <strong className="text-slate-900">{voiceSum.avg_wpm ? `${voiceSum.avg_wpm} WPM` : 'N/A'}</strong>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <span className="text-slate-400 block">Volume Consistency</span>
                  <strong className="text-slate-900">
                    {voiceSum.avg_volume_consistency_pct != null ? `${voiceSum.avg_volume_consistency_pct}%` : 'N/A'}
                  </strong>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <span className="text-slate-400 block">Long Pauses / Fillers</span>
                  <strong className="text-slate-900">
                    {voiceSum.total_long_pauses ?? 0} pauses • {voiceSum.total_filler_words ?? 0} fillers
                  </strong>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200">
                {voiceSum.message || 'Voice delivery metrics are Not Available — responses were submitted as typed text.'}
              </p>
            )}
          </div>

          <div className="card space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Eye className="h-4 w-4 text-emerald-600" /> Body Language &amp; Integrity Signals
            </h3>
            {Object.keys(visSum).length > 0 ? (
              <div className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Observation</span>
                    <strong className="text-slate-900">{visSum.observation || 'Insufficient visual data'}</strong>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Body Language Confidence</span>
                    <strong className="text-slate-900">
                      {visSum.body_language_indicator || 'Calm / Neutral'}
                      {visSum.posture_stability_pct != null ? ` (${visSum.posture_stability_pct}%)` : ''}
                    </strong>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Screen-Facing Gaze</span>
                    <strong className="text-slate-900">
                      {visSum.screen_facing_pct != null ? `${visSum.screen_facing_pct}%` : 'N/A'}
                    </strong>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Face Visibility</span>
                    <strong className="text-slate-900">
                      {visSum.face_visible_pct != null ? `${visSum.face_visible_pct}%` : 'N/A'} ({visSum.tracking_confidence || 'Low'})
                    </strong>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 col-span-2">
                    <span className="text-slate-400 block">Integrity &amp; Gaze Events</span>
                    <strong className="text-slate-900">
                      {visSum.downward_gaze_events ?? 0} downward gaze • {visSum.phone_detected_events ?? 0} phone • {visSum.tab_switch_count ?? 0} tab switches • {visSum.multiple_faces_events ?? 0} multi-face
                    </strong>
                  </div>
                </div>
                {procTimeline.length > 0 && (
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 max-h-28 overflow-y-auto space-y-1">
                    <span className="font-semibold text-slate-600 block">Timestamped Timeline ({procTimeline.length})</span>
                    {procTimeline.map((ev, i) => (
                      <div key={i} className="text-[11px] text-slate-600">
                        <span className="font-mono text-slate-800">[{ev.elapsed}]</span> <strong>{ev.label}</strong> — {ev.detail}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                No visual attention telemetry recorded for this session.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="card space-y-4">
        <h2 className="text-lg font-bold text-gray-900">Question-by-Question Insights ({questions.length})</h2>
        <div className="space-y-3">
          {questions.map((q, idx) => {
            const resp = responses.find((r) => r.question_id === q.id);
            const qMetric = perQuestionMetrics.find((m) => m.question_id === q.id);
            return (
              <div key={q.id} className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="badge-purple text-[11px] font-semibold mr-2">{q.category || `Q${idx + 1}`}</span>
                    {qMetric?.input_mode && (
                      <span className="badge-gray text-[11px] font-semibold uppercase mr-2">{qMetric.input_mode}</span>
                    )}
                    <p className="text-sm font-bold text-gray-900 mt-1">Q{idx + 1}: {q.question}</p>
                  </div>
                  {qMetric && (
                    <span className={`${qMetric.answered === false || qMetric.rating === 'Skipped' ? 'badge-gray' : 'badge-blue'} text-xs font-bold flex-shrink-0`}>
                      {qMetric.answered === false || qMetric.rating === 'Skipped'
                        ? 'Skipped'
                        : `${qMetric.overall}% (${qMetric.rating})`}
                    </span>
                  )}
                </div>
                <div className="bg-white p-3 rounded-lg border border-gray-100 text-xs text-gray-700">
                  <span className="font-semibold text-gray-500 block mb-1">Candidate Response:</span>
                  {resp?.answer_text || <span className="italic text-gray-400">No response submitted.</span>}
                </div>
                {qMetric && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex flex-wrap gap-4 text-[11px] text-gray-600">
                      <span>Technical: <strong>{qMetric.technical_score}%</strong></span>
                      <span>Communication: <strong>{qMetric.communication_score}%</strong></span>
                      <span>Confidence: <strong>{qMetric.confidence_score}%</strong></span>
                      <span>Professionalism: <strong>{qMetric.professionalism_score}%</strong></span>
                      <span>Duration: <strong>{qMetric.duration_seconds}s</strong></span>
                    </div>
                    {qMetric.evaluation_summary && (
                      <p className="text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-100">
                        <strong>AI Evaluation:</strong> {qMetric.evaluation_summary}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {session.attempt_history && session.attempt_history.length > 0 && (
        <div className="card space-y-3">
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <History className="h-4 w-4 text-brand-600" />
            Reattempt History ({session.attempt_history.length} previous{' '}
            {session.attempt_history.length === 1 ? 'attempt' : 'attempts'})
          </h2>
          <div className="space-y-2">
            {session.attempt_history.map((att) => (
              <div key={att.attempt_number} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 px-4 py-2.5 rounded-xl border border-gray-200 text-xs">
                <div>
                  <span className="font-bold text-gray-900">Attempt #{att.attempt_number}</span>
                  <span className="text-gray-500 ml-2">{new Date(att.completed_at).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-4 text-gray-700">
                  <span>Overall: <strong>{att.overall_score}%</strong></span>
                  <span>Tech: {att.technical_score}%</span>
                  <span>Comm: {att.communication_score}%</span>
                  <span>Conf: {att.confidence_score}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
