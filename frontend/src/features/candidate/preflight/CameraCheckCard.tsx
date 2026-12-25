import type { RefObject } from 'react';
import { RefreshCw, Video } from 'lucide-react';

interface CameraCheckCardProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  cameraLabel: string;
  cameraPassed: boolean;
  isRequestingPermission: boolean;
  onRequestMedia: () => void;
}

export default function CameraCheckCard({
  videoRef,
  cameraLabel,
  cameraPassed,
  isRequestingPermission,
  onRequestMedia,
}: CameraCheckCardProps) {
  return (
    <div className="lg:col-span-5 card space-y-4 flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#fff3e8] text-[#ff6b00]">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Camera Check</h2>
              <p className="text-xs text-slate-500 truncate max-w-[200px]">{cameraLabel}</p>
            </div>
          </div>
          <span className={`badge text-xs ${cameraPassed ? 'badge-green' : 'badge-yellow'}`}>
            {cameraPassed ? 'Ready' : 'Action Needed'}
          </span>
        </div>

        <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 flex items-center justify-center">
          {cameraPassed ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover transform scale-x-[-1]"
            />
          ) : (
            <div className="text-center p-6 space-y-2">
              <Video className="h-10 w-10 text-slate-500 mx-auto" />
              <p className="text-xs text-slate-300 font-medium">
                Click below to enable webcam &amp; microphone preview
              </p>
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={isRequestingPermission}
        onClick={onRequestMedia}
        className={`${cameraPassed ? 'btn-secondary' : 'btn-primary'} w-full text-xs py-2.5 gap-2`}
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isRequestingPermission ? 'animate-spin' : ''}`} />
        {isRequestingPermission
          ? 'Requesting Access...'
          : cameraPassed
          ? 'Re-check Camera & Mic'
          : 'Allow Camera & Microphone'}
      </button>
    </div>
  );
}
