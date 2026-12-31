import { Link } from 'react-router-dom';
import { Award, Download, History, Play, Printer, Video } from 'lucide-react';
import { formatClockTime } from '../../../../lib/utils';
import type { InterviewSession } from '../../../../types';

interface CompletedSummaryCardProps {
  session: InterviewSession;
  recordedVideoUrl: string | null;
  isLoadingRecording?: boolean;
  recordingError?: string | null;
  recordingSeconds: number;
  isReattempting: boolean;
  onDownloadRecording: () => void;
  onReattempt: () => void;
}

export default function CompletedSummaryCard({
  session,
  recordedVideoUrl,
  isLoadingRecording = false,
  recordingError = null,
  recordingSeconds,
  isReattempting,
  onDownloadRecording,
  onReattempt,
}: CompletedSummaryCardProps) {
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
    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-emerald-800 font-bold">
          <Award className="h-5 w-5 text-emerald-600" /> Interview Completed &amp; Evaluated
        </div>
        {modeLabel && (
          <span className="text-[11px] font-semibold bg-white text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            {modeLabel}
          </span>
        )}
      </div>
      <div className="text-sm text-emerald-900 space-y-1">
        <div>
          Overall Score:{' '}
          <span className="text-xl font-extrabold text-emerald-700">{session.overall_score}%</span>
        </div>
        {session.detailed_metrics?.scoring_breakdown?.formula && (
          <p className="text-[11px] text-emerald-800/80">
            {session.detailed_metrics.scoring_breakdown.formula}
          </p>
        )}
        {(session.detailed_metrics?.guardrail_summary?.total_flags ?? 0) > 0 && (
          <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 font-medium">
            Guardrail Notices ({session.detailed_metrics?.guardrail_summary?.total_flags}):{' '}
            {Object.entries(session.detailed_metrics?.guardrail_summary?.counts_by_type || {})
              .map(([k, v]) => `${k.replace(/_/g, ' ')} (${v})`)
              .join(' • ')}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
          <span className="text-gray-500 block">
            {dimLabels.communication} ({Math.round((weights.communication ?? 0.3) * 100)}%)
          </span>
          <span className="font-bold text-gray-800">{session.communication_score}%</span>
        </div>
        <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
          <span className="text-gray-500 block">
            {dimLabels.confidence} ({Math.round((weights.confidence ?? 0.25) * 100)}%)
          </span>
          <span className="font-bold text-gray-800">{session.confidence_score}%</span>
        </div>
        <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
          <span className="text-gray-500 block">
            {dimLabels.technical} ({Math.round((weights.technical ?? 0.3) * 100)}%)
          </span>
          <span className="font-bold text-gray-800">{session.technical_score}%</span>
        </div>
        <div className="bg-white p-2.5 rounded-lg border border-emerald-100">
          <span className="text-gray-500 block">
            {dimLabels.professionalism} ({Math.round((weights.professionalism ?? 0.15) * 100)}%)
          </span>
          <span className="font-bold text-gray-800">{session.professionalism_score}%</span>
        </div>
      </div>

      {typeMetrics?.metrics && typeMetrics.metrics.length > 0 && (
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-2 text-xs">
          <span className="font-bold text-gray-800 block">Round-Specific Metrics ({typeMetrics.mode_label})</span>
          <div className="grid grid-cols-2 gap-2">
            {typeMetrics.metrics.map((m: any, idx: number) => (
              <div key={idx} className="bg-emerald-50/50 p-2 rounded-lg border border-emerald-100">
                <span className="text-gray-500 block text-[11px]">{m.label}</span>
                <strong className="text-gray-900">{m.value}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {session.detailed_metrics?.personality_ethics && (
        <div className="bg-white border border-violet-200 rounded-xl p-3.5 space-y-2 text-xs">
          <span className="font-bold text-violet-950 block">Personality &amp; Ethics Analysis</span>
          <p className="text-gray-700">{session.detailed_metrics.personality_ethics.ethical_observation}</p>
          {Array.isArray(session.detailed_metrics.personality_ethics.personality_traits) &&
            session.detailed_metrics.personality_ethics.personality_traits.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {session.detailed_metrics.personality_ethics.personality_traits.map((trait: string, ti: number) => (
                  <span
                    key={ti}
                    className="bg-violet-50 text-violet-800 border border-violet-200 px-2.5 py-0.5 rounded-full font-semibold text-[11px]"
                  >
                    {trait}
                  </span>
                ))}
              </div>
            )}
        </div>
      )}

      {session.strengths && session.strengths.length > 0 && (
        <div className="text-xs space-y-1">
          <span className="font-bold text-emerald-900">Key Strengths:</span>
          <ul className="list-disc list-inside text-emerald-800 space-y-0.5">
            {session.strengths.map((str, i) => <li key={i}>{str}</li>)}
          </ul>
        </div>
      )}

      {session.weaknesses && session.weaknesses.length > 0 && (
        <div className="text-xs space-y-1">
          <span className="font-bold text-amber-900">Areas for Improvement:</span>
          <ul className="list-disc list-inside text-amber-800 space-y-0.5">
            {session.weaknesses.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}

      {session.improvement_suggestions && session.improvement_suggestions.length > 0 && (
        <div className="text-xs space-y-1">
          <span className="font-bold text-[#c2410c]">Actionable Suggestions:</span>
          <ul className="list-disc list-inside text-[#9a3412] space-y-0.5">
            {session.improvement_suggestions.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}

      {session.detailed_metrics?.per_question && session.detailed_metrics.per_question.length > 0 && (
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-2 text-xs">
          <span className="font-bold text-gray-800 block">Per-Question Semantic Evaluation</span>
          <div className="space-y-2">
            {session.detailed_metrics.per_question.map((qm: any, idx: number) => (
              <div key={qm.question_id ?? idx} className="bg-gray-50 p-2.5 rounded-lg border border-gray-100 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-800">Q{idx + 1}: {qm.category || 'Question'}</span>
                  <span className={`${qm.answered === false || qm.rating === 'Skipped' ? 'badge-gray' : 'badge-blue'} text-[11px]`}>
                    {qm.answered === false || qm.rating === 'Skipped'
                      ? 'Skipped'
                      : `${qm.overall}% (${qm.rating}) • Tech ${qm.technical_score}%`}
                  </span>
                </div>
                {qm.evaluation_summary && <p className="text-[11px] text-gray-600">{qm.evaluation_summary}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {session.attempt_history && session.attempt_history.length > 0 && (
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-gray-800">
            <History className="h-4 w-4 text-brand-600" />
            Reattempt History ({session.attempt_history.length} previous{' '}
            {session.attempt_history.length === 1 ? 'attempt' : 'attempts'})
          </div>
          <div className="space-y-1.5">
            {session.attempt_history.map((att) => (
              <div key={att.attempt_number} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 px-3 py-2 rounded-lg border border-gray-100">
                <div>
                  <span className="font-semibold text-gray-800">Attempt #{att.attempt_number}</span>
                  <span className="text-gray-400 ml-2">{new Date(att.completed_at).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-3 text-gray-600">
                  <span>Overall: <strong className="text-gray-900">{att.overall_score}%</strong></span>
                  <span>Tech: {att.technical_score}%</span>
                  <span>Comm: {att.communication_score}%</span>
                  <span>Conf: {att.confidence_score}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {session.detailed_metrics?.voice_communication_summary && (
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-1.5 text-xs">
          <span className="font-bold text-gray-800 block">Voice &amp; Delivery Summary</span>
          {session.detailed_metrics.voice_communication_summary.status === 'available' ? (
            <div className="flex flex-wrap gap-3 text-gray-700">
              <span>Profile: <strong>{session.detailed_metrics.voice_communication_summary.delivery_indicator}</strong></span>
              <span>Avg WPM: <strong>{session.detailed_metrics.voice_communication_summary.avg_wpm ?? 'N/A'}</strong></span>
              <span>
                Volume Consistency:{' '}
                <strong>
                  {session.detailed_metrics.voice_communication_summary.avg_volume_consistency_pct != null
                    ? `${session.detailed_metrics.voice_communication_summary.avg_volume_consistency_pct}%`
                    : 'N/A'}
                </strong>
              </span>
              <span>Fillers: <strong>{session.detailed_metrics.voice_communication_summary.total_filler_words ?? 0}</strong></span>
            </div>
          ) : (
            <p className="text-gray-600">{session.detailed_metrics.voice_communication_summary.message}</p>
          )}
        </div>
      )}

      {session.detailed_metrics?.visual_attention_summary &&
        Object.keys(session.detailed_metrics.visual_attention_summary).length > 0 && (
          <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-1.5 text-xs">
            <span className="font-bold text-gray-800 block">Body Language, Visual Attention &amp; Integrity</span>
            <div className="flex flex-wrap gap-3 text-gray-700">
              <span>Observation: <strong>{session.detailed_metrics.visual_attention_summary.observation}</strong></span>
              <span>
                Body Language:{' '}
                <strong>
                  {session.detailed_metrics.visual_attention_summary.body_language_indicator || 'Calm / Neutral'}
                  {session.detailed_metrics.visual_attention_summary.posture_stability_pct != null
                    ? ` (${session.detailed_metrics.visual_attention_summary.posture_stability_pct}% posture)`
                    : ''}
                </strong>
              </span>
              <span>
                Screen-Facing:{' '}
                <strong>
                  {session.detailed_metrics.visual_attention_summary.screen_facing_pct != null
                    ? `${session.detailed_metrics.visual_attention_summary.screen_facing_pct}%`
                    : 'N/A'}
                </strong>
              </span>
              <span>
                Downward Gaze Events:{' '}
                <strong>{session.detailed_metrics.visual_attention_summary.downward_gaze_events ?? 0}</strong>
              </span>
              <span>
                Phone Detections:{' '}
                <strong
                  className={
                    (session.detailed_metrics.visual_attention_summary.phone_detected_events ?? 0) > 0
                      ? 'text-rose-600'
                      : undefined
                  }
                >
                  {session.detailed_metrics.visual_attention_summary.phone_detected_events ?? 0}
                </strong>
              </span>
              <span>Tab Switches: <strong>{session.detailed_metrics.visual_attention_summary.tab_switch_count ?? 0}</strong></span>
            </div>
            {(session.detailed_metrics.proctoring_timeline || []).length > 0 && (
              <div className="pt-1 space-y-0.5 text-[11px] text-gray-600 max-h-24 overflow-y-auto">
                {session.detailed_metrics.proctoring_timeline.map((ev: any, idx: number) => (
                  <div key={idx}>
                    <span className="font-mono text-gray-800">[{ev.elapsed}]</span> {ev.label}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {(session.has_recording || recordedVideoUrl) && (
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 space-y-2.5 text-xs no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-gray-800">
              <Video className="h-4 w-4 text-brand-600" />
              Session Camera Recording
              {(recordingSeconds > 0 || (session.recording_duration_seconds ?? 0) > 0) && (
                <span className="text-gray-500 font-normal ml-1">
                  ({formatClockTime(recordingSeconds || session.recording_duration_seconds || 0)})
                </span>
              )}
            </div>
            <button type="button" onClick={onDownloadRecording} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> Download Video
            </button>
          </div>
          {isLoadingRecording ? (
            <div className="w-full h-40 rounded-lg bg-slate-900 text-slate-300 flex items-center justify-center text-xs">
              Loading video player...
            </div>
          ) : recordingError ? (
            <div className="w-full rounded-lg bg-amber-50 border border-amber-200 text-amber-800 p-3 text-xs">
              {recordingError} Use Download Video to save the file locally.
            </div>
          ) : recordedVideoUrl ? (
            <video src={recordedVideoUrl} controls playsInline preload="metadata" className="w-full aspect-video rounded-lg bg-black" />
          ) : null}
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center gap-2.5 no-print">
        <Link to={`/candidate/interviews/${session.id}/report`} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
          <Printer className="h-3.5 w-3.5" /> View &amp; Save PDF
        </Link>
        <button type="button" onClick={onReattempt} disabled={isReattempting} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
          <Play className="h-3.5 w-3.5" /> {isReattempting ? 'Resetting...' : 'Reattempt'}
        </button>
        <Link to="/candidate/interviews" className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5">
          Back to Interviews
        </Link>
      </div>
    </div>
  );
}
