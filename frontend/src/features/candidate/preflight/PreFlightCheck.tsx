import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Play } from 'lucide-react';
import api from '../../../lib/api';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../../store/authStore';
import { createNoiseSuppressedStream } from '../../../lib/audioNoiseFilter';
import type { InterviewSession } from '../../../types';
import LoadingSpinner from '../../../components/ui/LoadingSpinner';
import CameraCheckCard from './CameraCheckCard';
import MicrophoneCheckCard from './MicrophoneCheckCard';
import SpeakerCheckCard from './SpeakerCheckCard';
import { FullscreenCheckCard, NetworkCheckCard } from './NetworkAndFullscreenCards';

export default function PreFlightCheck() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isReviewer = user?.role === 'recruiter' || user?.role === 'admin';

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);

  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [cameraLabel, setCameraLabel] = useState<string>('Default Camera');
  const [micLabel, setMicLabel] = useState<string>('Default Microphone');
  const [micLevel, setMicLevel] = useState<number>(0);
  const [micHeardSpeech, setMicHeardSpeech] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaCleanupRef = useRef<(() => void) | null>(null);

  const [speakerTested, setSpeakerTested] = useState(false);
  const [speakerConfirmed, setSpeakerConfirmed] = useState(false);
  const [isPlayingTone, setIsPlayingTone] = useState(false);

  const [networkStatus, setNetworkStatus] = useState<'checking' | 'ok' | 'error'>('checking');
  const [networkLatencyMs, setNetworkLatencyMs] = useState<number | null>(null);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const stopMedia = () => {
    mediaCleanupRef.current?.();
    mediaCleanupRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setMediaStream(null);
    setPermissionGranted(false);
  };

  const runNetworkCheck = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setNetworkStatus('error');
      setNetworkLatencyMs(null);
      return;
    }
    setNetworkStatus('checking');
    const t0 = performance.now();
    try {
      await api.get('/interviews/templates');
      setNetworkLatencyMs(Math.round(performance.now() - t0));
      setNetworkStatus('ok');
    } catch {
      setNetworkStatus('error');
      setNetworkLatencyMs(null);
    }
  };

  useEffect(() => {
    if (isReviewer) {
      navigate(`/candidate/interviews/${sessionId}`, { replace: true });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get<InterviewSession>(`/interviews/sessions/${sessionId}`);
        if (cancelled) return;
        setSession(data);
        if (data.status === 'in_progress' || data.status === 'completed') {
          navigate(`/candidate/interviews/${sessionId}`, { replace: true });
          return;
        }
      } catch (err: any) {
        toast.error(err.response?.data?.detail || 'Failed to load interview session');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    runNetworkCheck();
    return () => {
      cancelled = true;
      stopMedia();
    };
  }, [sessionId, isReviewer, navigate]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (videoRef.current && mediaStream) {
      if (videoRef.current.srcObject !== mediaStream) videoRef.current.srcObject = mediaStream;
      videoRef.current.play().catch(() => {});
    }
  }, [mediaStream]);

  useEffect(() => {
    if (!permissionGranted || !mediaStream) {
      setMicLevel(0);
      return;
    }
    const audioTracks = mediaStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    let stopped = false;
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);

    const id = setInterval(() => {
      if (stopped) return;
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sumSq += v * v;
      }
      const pct = Math.min(100, Math.round(Math.sqrt(sumSq / buf.length) * 420));
      setMicLevel(pct);
      if (pct >= 8) setMicHeardSpeech(true);
    }, 100);

    return () => {
      stopped = true;
      clearInterval(id);
      ctx.close().catch(() => {});
    };
  }, [permissionGranted, mediaStream]);

  const handleRequestCameraAndMic = async () => {
    setMediaError(null);
    setIsRequestingPermission(true);
    try {
      stopMedia();
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Browser media devices API is unavailable in this environment.');
        return;
      }
      const rawStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (rawStream.getVideoTracks()[0]?.label) setCameraLabel(rawStream.getVideoTracks()[0].label);
      if (rawStream.getAudioTracks()[0]?.label) setMicLabel(rawStream.getAudioTracks()[0].label);

      const { stream, cleanup } = createNoiseSuppressedStream(rawStream);
      mediaCleanupRef.current = cleanup;
      mediaStreamRef.current = stream;
      setMediaStream(stream);
      setPermissionGranted(true);
      toast.success('Camera & microphone connected!');
    } catch {
      setPermissionGranted(false);
      setMediaError('Camera/Microphone access denied or unavailable. Approve permissions in your browser and try again.');
    } finally {
      setIsRequestingPermission(false);
    }
  };

  const handleTestSpeaker = () => {
    try {
      setIsPlayingTone(true);
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.18);
        gain.gain.setValueAtTime(0.001, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.18 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.24);
      });
      setSpeakerTested(true);
      setTimeout(() => {
        setIsPlayingTone(false);
        ctx.close().catch(() => {});
      }, 800);
    } catch {
      setIsPlayingTone(false);
      toast.error('Could not play audio test tone in this browser.');
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      toast.error('Browser blocked fullscreen request. Click the button again to allow.');
    }
  };

  const cameraPassed = Boolean(
    permissionGranted && mediaStream?.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const micPassed = Boolean(
    permissionGranted && mediaStream?.getAudioTracks().some((t) => t.readyState === 'live')
  );
  const passedCount = [
    cameraPassed,
    micPassed,
    speakerConfirmed,
    networkStatus === 'ok',
    isFullscreen,
  ].filter(Boolean).length;
  const allChecksPassed = passedCount === 5;

  const handleStartInterview = async () => {
    if (!allChecksPassed) {
      toast.error('Please complete all 5 checks (Camera, Microphone, Speaker, Network, and Fullscreen) first.');
      return;
    }
    setIsStarting(true);
    try {
      await api.post(`/interviews/sessions/${sessionId}/start`);
      stopMedia();
      sessionStorage.setItem(`preflight_passed_${sessionId}`, '1');
      toast.success('All checks passed! Entering interview room...');
      navigate(`/candidate/interviews/${sessionId}`, { state: { preflightPassed: true } });
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to start interview session');
    } finally {
      setIsStarting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading pre-flight system checks..." minHeight="min-h-[60vh]" />;

  if (!session) {
    return (
      <div className="card text-center py-16">
        <AlertCircle className="h-14 w-14 text-rose-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-900">Interview Session Not Found</h2>
        <Link to="/candidate/interviews" className="btn-primary inline-flex items-center gap-2 mt-5 text-xs">
          <ArrowLeft className="h-4 w-4" /> Back to Interviews
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-[#eef0f4] p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Link
              to="/candidate/interviews"
              className="text-xs text-slate-500 hover:text-[#ff6b00] inline-flex items-center gap-1 font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Interviews
            </Link>
            <span className="text-slate-300">•</span>
            <span className="badge-blue text-xs uppercase">{session.interview_type} Round</span>
            <span className="badge-gray text-xs uppercase">{session.difficulty} Level</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Pre-Flight System Check — {session.title}</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Verify Camera, Microphone, Speaker, Network, and Fullscreen mode before starting your interview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-2xl bg-[#f7f8fa] border border-slate-200 text-xs font-bold text-slate-700">
            Readiness:{' '}
            <span className={allChecksPassed ? 'text-emerald-600' : 'text-[#ff6b00]'}>{passedCount} / 5 Passed</span>
          </div>
          <button
            type="button"
            disabled={!allChecksPassed || isStarting}
            onClick={handleStartInterview}
            className="btn-primary py-2.5 px-5 text-sm inline-flex items-center gap-2"
          >
            <Play className="h-4 w-4 fill-white" />
            {isStarting ? 'Starting Interview...' : 'Start Interview'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {mediaError && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
          <span>{mediaError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <CameraCheckCard
          videoRef={videoRef}
          cameraLabel={cameraLabel}
          cameraPassed={cameraPassed}
          isRequestingPermission={isRequestingPermission}
          onRequestMedia={handleRequestCameraAndMic}
        />

        <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-5">
          <MicrophoneCheckCard
            micLabel={micLabel}
            micPassed={micPassed}
            micLevel={micLevel}
            micHeardSpeech={micHeardSpeech}
            isRequestingPermission={isRequestingPermission}
            onRequestMedia={handleRequestCameraAndMic}
          />
          <SpeakerCheckCard
            speakerTested={speakerTested}
            speakerConfirmed={speakerConfirmed}
            isPlayingTone={isPlayingTone}
            onTestSpeaker={handleTestSpeaker}
            onConfirmSpeaker={() => {
              setSpeakerConfirmed(true);
              toast.success('Speaker output confirmed!');
            }}
          />
          <NetworkCheckCard
            networkStatus={networkStatus}
            networkLatencyMs={networkLatencyMs}
            onRetest={runNetworkCheck}
          />
          <FullscreenCheckCard isFullscreen={isFullscreen} onToggleFullscreen={handleToggleFullscreen} />
        </div>
      </div>
    </div>
  );
}
