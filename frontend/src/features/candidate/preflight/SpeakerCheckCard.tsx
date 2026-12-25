import { CheckCircle2, Volume2 } from 'lucide-react';

interface SpeakerCheckCardProps {
  speakerTested: boolean;
  speakerConfirmed: boolean;
  isPlayingTone: boolean;
  onTestSpeaker: () => void;
  onConfirmSpeaker: () => void;
}

export default function SpeakerCheckCard({
  speakerTested,
  speakerConfirmed,
  isPlayingTone,
  onTestSpeaker,
  onConfirmSpeaker,
}: SpeakerCheckCardProps) {
  return (
    <div className="card space-y-4 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <Volume2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">3. Speaker Check</h2>
              <p className="text-xs text-slate-500">AI interviewer voice playback</p>
            </div>
          </div>
          <span
            className={`badge text-xs ${
              speakerConfirmed ? 'badge-green' : speakerTested ? 'badge-blue' : 'badge-yellow'
            }`}
          >
            {speakerConfirmed ? 'Verified' : speakerTested ? 'Confirm Audio' : 'Not Tested'}
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed bg-[#f7f8fa] p-3 rounded-xl border border-slate-200/80">
          Play the test chime to ensure your speakers or headphones can hear the AI interviewer clearly.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <button type="button" onClick={onTestSpeaker} className="btn-secondary w-full text-xs py-2 gap-1.5">
          <Volume2 className="h-3.5 w-3.5 text-[#ff6b00]" />
          {isPlayingTone ? 'Playing Chime...' : 'Play Test Sound'}
        </button>
        <button
          type="button"
          disabled={!speakerTested}
          onClick={onConfirmSpeaker}
          className={`${
            speakerConfirmed ? 'btn-secondary text-emerald-700 border-emerald-200 bg-emerald-50' : 'btn-primary'
          } w-full text-xs py-2 gap-1.5`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {speakerConfirmed ? 'Speaker Verified' : 'I Heard the Sound'}
        </button>
      </div>
    </div>
  );
}
