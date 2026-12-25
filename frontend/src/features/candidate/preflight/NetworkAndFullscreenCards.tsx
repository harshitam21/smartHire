import { Maximize2, Minimize2, RefreshCw, ShieldCheck, Wifi } from 'lucide-react';

interface NetworkCheckCardProps {
  networkStatus: 'checking' | 'ok' | 'error';
  networkLatencyMs: number | null;
  onRetest: () => void;
}

export function NetworkCheckCard({ networkStatus, networkLatencyMs, onRetest }: NetworkCheckCardProps) {
  const passed = networkStatus === 'ok';
  return (
    <div className="card space-y-4 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#fff3e8] text-[#ff6b00]">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">4. Network Check</h2>
              <p className="text-xs text-slate-500">API &amp; WebRTC latency</p>
            </div>
          </div>
          <span
            className={`badge text-xs ${
              passed ? 'badge-green' : networkStatus === 'checking' ? 'badge-yellow' : 'badge-red'
            }`}
          >
            {passed ? `${networkLatencyMs ?? 0} ms` : networkStatus === 'checking' ? 'Checking' : 'Offline'}
          </span>
        </div>

        <div className="p-3 bg-[#f7f8fa] rounded-xl border border-slate-200/80 text-xs text-slate-600 space-y-1">
          <div className="flex justify-between">
            <span>Connection Status:</span>
            <strong className={passed ? 'text-emerald-600' : 'text-rose-600'}>
              {passed ? 'Connected' : networkStatus === 'checking' ? 'Testing...' : 'Disconnected'}
            </strong>
          </div>
          <div className="flex justify-between">
            <span>Round-Trip Latency:</span>
            <strong className="text-slate-900">{networkLatencyMs !== null ? `${networkLatencyMs} ms` : '—'}</strong>
          </div>
        </div>
      </div>

      <button type="button" onClick={onRetest} className="btn-secondary w-full text-xs py-2 gap-1.5">
        <RefreshCw className={`h-3.5 w-3.5 ${networkStatus === 'checking' ? 'animate-spin' : ''}`} />
        Re-test Network
      </button>
    </div>
  );
}

interface FullscreenCheckCardProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function FullscreenCheckCard({ isFullscreen, onToggleFullscreen }: FullscreenCheckCardProps) {
  return (
    <div className="card space-y-4 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#f0ecff] text-violet-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">5. Fullscreen Check</h2>
              <p className="text-xs text-slate-500">Proctored assessment view</p>
            </div>
          </div>
          <span className={`badge text-xs ${isFullscreen ? 'badge-green' : 'badge-yellow'}`}>
            {isFullscreen ? 'Active' : 'Required'}
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed bg-[#f7f8fa] p-3 rounded-xl border border-slate-200/80">
          Enable fullscreen mode so the interview stays distraction-free when you enter the room.
        </p>
      </div>

      <button
        type="button"
        onClick={onToggleFullscreen}
        className={`${
          isFullscreen ? 'btn-secondary text-emerald-700 border-emerald-200 bg-emerald-50' : 'btn-primary'
        } w-full text-xs py-2 gap-1.5`}
      >
        {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        {isFullscreen ? 'Fullscreen Verified (Exit)' : 'Enable Fullscreen Mode'}
      </button>
    </div>
  );
}
