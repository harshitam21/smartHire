import { AlertCircle, Clock, Mic, ShieldCheck, Video } from 'lucide-react';
import { formatClockTime } from '../../../../lib/utils';

interface CameraTelemetryPanelProps {
  sessionStatus: string;
  cameraActive: boolean;
  hasLiveVideo: boolean;
  hasLiveAudio: boolean;
  attachVideoRef: (el: HTMLVideoElement | null) => void;
  isRequestingPermission: boolean;
  onRequestPermission: () => void;
  isVideoRecording: boolean;
  recordingSeconds: number;
  isUploadingRecording: boolean;
  secondsLeft: number;
  recordingError: string | null;
  mediaError: string | null;
  livekitConnected: boolean;
  isRecordingAudio: boolean;
  eyeContactPct: number;
  liveGazeDirection: string;
  liveBodyLanguage: string;
  livePostureScore: number;
  liveWpm: number;
  liveSpeakingSeconds: number;
  liveFaceCount: number;
  dominantEmotion: string;
  liveFillerCount: number;
  proctoringEventsCount: number;
  livePhoneDetected: boolean;
}

export default function CameraTelemetryPanel(props: CameraTelemetryPanelProps) {
  return (
    <div className="lg:col-span-5 space-y-4 no-print">
      <div className="bg-slate-900 rounded-2xl overflow-hidden shadow-lg border border-slate-800 relative">
        <div className="relative aspect-video bg-slate-950 flex items-center justify-center">
          {props.cameraActive && props.hasLiveVideo ? (
            <video
              ref={props.attachVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform scale-x-[-1]"
            />
          ) : props.sessionStatus !== 'completed' ? (
            <div className="text-center p-6 space-y-3 max-w-xs">
              <div className="h-14 w-14 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center mx-auto text-[#ff8533]">
                <Video className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">Camera &amp; Mic Permission Required</p>
                <p className="text-xs text-slate-400">
                  Grant camera and microphone access before starting your mock interview.
                </p>
              </div>
              <button
                type="button"
                disabled={props.isRequestingPermission}
                onClick={props.onRequestPermission}
                className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5"
              >
                <Video className="h-3.5 w-3.5" />
                {props.isRequestingPermission ? 'Requesting Permission...' : 'Allow Camera & Microphone'}
              </button>
            </div>
          ) : (
            <div className="text-center p-6 text-slate-400">
              <Video className="h-12 w-12 mx-auto mb-2 opacity-60" />
              <p className="text-sm font-medium">Session Completed</p>
            </div>
          )}

          <div className="absolute top-3 left-3 flex items-center gap-2">
            <span className="flex items-center gap-1.5 bg-black/60 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-full font-medium border border-white/10">
              <span
                className={`h-2 w-2 rounded-full ${
                  props.isVideoRecording || props.sessionStatus === 'in_progress'
                    ? 'bg-red-500 animate-pulse'
                    : 'bg-emerald-400'
                }`}
              />
              {props.isVideoRecording
                ? `REC ${formatClockTime(props.recordingSeconds)}`
                : props.sessionStatus === 'in_progress'
                ? 'LIVE MONITORING'
                : 'READY'}
            </span>
            <span className="bg-black/60 backdrop-blur-md text-slate-300 text-xs px-2 py-1 rounded-full border border-white/10">
              AI Vision 1080p
            </span>
            {props.livePhoneDetected && (
              <span className="flex items-center gap-1.5 bg-red-600/95 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-full font-semibold border border-red-300/40 shadow-lg animate-pulse">
                <span className="h-2 w-2 rounded-full bg-white" />
                Phone Detected
              </span>
            )}
          </div>

          <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 flex items-center gap-2 text-white font-mono text-sm">
            <Clock className="h-4 w-4 text-amber-400" />
            <span className={props.secondsLeft < 30 ? 'text-rose-400 font-bold animate-pulse' : 'text-slate-200'}>
              {formatClockTime(props.secondsLeft)}
            </span>
          </div>

          <div className="absolute bottom-3 left-0 right-0 px-4 flex justify-between items-center">
            <div className="flex items-center gap-2 text-xs text-white bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
              <Video className="h-3.5 w-3.5 text-emerald-400" />
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
              <span>{props.hasLiveVideo && props.hasLiveAudio ? 'Camera & Mic Active' : 'Checking Devices'}</span>
            </div>
            <div className="text-xs text-slate-300 bg-black/50 px-2.5 py-1 rounded-full">Proctored Mode</div>
          </div>
        </div>

        <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              {props.isUploadingRecording
                ? 'Saving camera recording...'
                : props.isVideoRecording
                ? `Recording Camera & Audio (${formatClockTime(props.recordingSeconds)})`
                : 'Webcam & Microphone Synchronized'}
            </span>
          </div>
          <span className="text-slate-400 font-mono">{props.isVideoRecording ? 'WEBM • REC' : '30 FPS'}</span>
        </div>
      </div>

      {props.recordingError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <span>{props.recordingError}</span>
        </div>
      )}

      {props.mediaError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <span>{props.mediaError}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">Live Sensor Telemetry</h3>
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
              props.livekitConnected || props.isRecordingAudio ? 'text-emerald-700 bg-emerald-50' : 'text-gray-600 bg-gray-100'
            }`}
          >
            {props.livekitConnected
              ? 'LiveKit Voice Active'
              : props.isRecordingAudio
              ? 'Listening (VAD Active)'
              : 'VAD Voice Ready'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100">
            <span className="text-gray-400 block mb-1">Gaze / Eye Contact</span>
            <span className="font-semibold text-gray-800">
              {props.hasLiveVideo ? `${props.eyeContactPct}% (${props.liveGazeDirection})` : 'Waiting for Permission'}
            </span>
          </div>
          <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100">
            <span className="text-gray-400 block mb-1">Speech Clarity &amp; Pace</span>
            <span className="font-semibold text-gray-800">
              {props.liveWpm > 0 ? `${props.liveWpm} wpm` : props.liveSpeakingSeconds > 0 ? 'Measuring...' : 'Ready'}
            </span>
          </div>
          <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100">
            <span className="text-gray-400 block mb-1">Body Language &amp; Posture</span>
            <span className={`font-semibold ${props.liveFaceCount > 1 || props.liveGazeDirection === 'down' ? 'text-amber-600' : 'text-gray-800'}`}>
              {props.hasLiveVideo
                ? `${props.liveBodyLanguage} (${props.livePostureScore}%)`
                : props.dominantEmotion}
            </span>
          </div>
          <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100">
            <span className="text-gray-400 block mb-1">Integrity Events / Fillers</span>
            <span
              className={`font-semibold ${
                props.livePhoneDetected
                  ? 'text-red-600'
                  : props.liveFillerCount > 2 || props.proctoringEventsCount > 0
                  ? 'text-amber-600'
                  : 'text-gray-800'
              }`}
            >
              {props.proctoringEventsCount} events • {props.liveFillerCount} fillers
              {props.livePhoneDetected ? ' • Phone!' : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
