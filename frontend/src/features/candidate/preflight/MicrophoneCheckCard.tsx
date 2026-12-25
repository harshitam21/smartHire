import { Mic } from 'lucide-react';

interface MicrophoneCheckCardProps {
  micLabel: string;
  micPassed: boolean;
  micLevel: number;
  micHeardSpeech: boolean;
  isRequestingPermission: boolean;
  onRequestMedia: () => void;
}

export default function MicrophoneCheckCard({
  micLabel,
  micPassed,
  micLevel,
  micHeardSpeech,
  isRequestingPermission,
  onRequestMedia,
}: MicrophoneCheckCardProps) {
  return (
    <div className="card space-y-4 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#f0ecff] text-violet-600">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">2. Microphone Check</h2>
              <p className="text-xs text-slate-500 truncate max-w-[160px]">{micLabel}</p>
            </div>
          </div>
          <span className={`badge text-xs ${micPassed ? 'badge-green' : 'badge-yellow'}`}>
            {micPassed ? 'Ready' : 'Blocked'}
          </span>
        </div>

        <div className="p-3 bg-[#f7f8fa] rounded-xl border border-slate-200/80 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
            <span>Live Input Level</span>
            <span className="text-emerald-600">
              {micPassed ? (micHeardSpeech ? 'Speech Detected' : 'Speak to test') : 'Waiting for mic'}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#ff6b00] transition-all duration-100 rounded-full"
              style={{ width: `${micLevel}%` }}
            />
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          Web Audio DSP noise suppression (95 Hz high-pass + compressor) is enabled automatically.
        </p>
      </div>

      <button
        type="button"
        disabled={isRequestingPermission}
        onClick={onRequestMedia}
        className="btn-secondary w-full text-xs py-2"
      >
        {micPassed ? 'Re-test Microphone' : 'Enable Microphone'}
      </button>
    </div>
  );
}
