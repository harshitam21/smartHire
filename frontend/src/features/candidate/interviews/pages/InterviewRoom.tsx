import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle, HelpCircle, ShieldCheck, Sparkles } from 'lucide-react';
import api from '../../../../lib/api';
import { formatClockTime } from '../../../../lib/utils';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../../../store/authStore';
import type { InterviewSession, InterviewQuestion } from '../../../../types';
import {
  getFaceLandmarker,
  analyzeVideoFrame,
  getPhoneDetector,
  detectPhoneInFrame,
} from '../../../../lib/faceMonitor';
import { createNoiseSuppressedStream } from '../../../../lib/audioNoiseFilter';
import { Room, RoomEvent, Track } from 'livekit-client';
import LoadingSpinner from '../../../../components/ui/LoadingSpinner';
import { StatusBadge } from '../../../../components/ui/StatusBadge';
import ProctoringLockModal from '../components/ProctoringLockModal';
import ReviewerInsightsView from '../components/ReviewerInsightsView';
import CompletedSummaryCard from '../components/CompletedSummaryCard';
import CameraTelemetryPanel from '../components/CameraTelemetryPanel';
import QuestionAnswerPanel from '../components/QuestionAnswerPanel';

export default function InterviewRoom() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();
  const isReviewer = user?.role === 'recruiter' || user?.role === 'admin';

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isReattempting, setIsReattempting] = useState(false);

  const [cameraActive] = useState(true);
  const [micActive] = useState(true);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaCleanupRef = useRef<(() => void) | null>(null);
  const mediaQueueRef = useRef<Promise<any>>(Promise.resolve());

  const [secondsLeft, setSecondsLeft] = useState<number>(120);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const [interimTranscript, setInterimTranscript] = useState('');
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [aiReply, setAiReply] = useState<string>('');
  const [isAiReplying, setIsAiReplying] = useState(false);
  const [livekitConnected, setLivekitConnected] = useState(false);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [eyeContactPct, setEyeContactPct] = useState<number>(92);
  const [dominantEmotion, setDominantEmotion] = useState<string>('Confident / Attentive');
  const [liveBodyLanguage, setLiveBodyLanguage] = useState<string>('Calm / Neutral');
  const [livePostureScore, setLivePostureScore] = useState<number>(85);
  const [liveFaceCount, setLiveFaceCount] = useState<number>(0);
  const [liveGazeDirection, setLiveGazeDirection] = useState<string>('center');
  const [livePhoneDetected, setLivePhoneDetected] = useState<boolean>(false);
  const [currentInputMode, setCurrentInputMode] = useState<'spoken' | 'typed' | 'mixed'>('typed');
  const [isVoicePaused, setIsVoicePaused] = useState(false);
  const [lastSpokenSegment, setLastSpokenSegment] = useState('');
  const [liveSpeakingSeconds, setLiveSpeakingSeconds] = useState(0);
  const [spokenWordsState, setSpokenWordsState] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [proctoringLocked, setProctoringLocked] = useState(false);
  const [proctoringLockReason, setProctoringLockReason] = useState('');
  const [violationCount, setViolationCount] = useState(0);
  const [proctoringEvents, setProctoringEvents] = useState<
    { timestamp: string; elapsed: string; type: string; label: string; detail: string }[]
  >([]);

  const livekitRoomRef = useRef<Room | null>(null);
  const lastFinalTranscriptRef = useRef<string>('');
  const lastSpokenSegmentRef = useRef<string>('');
  const isVoicePausedRef = useRef<boolean>(false);
  const spokenCharsRef = useRef<number>(0);
  const spokenWordsRef = useRef<number>(0);
  const typedCharsRef = useRef<number>(0);
  const sessionStartMsRef = useRef<number>(Date.now());
  const proctoringEventsRef = useRef<
    { timestamp: string; elapsed: string; type: string; label: string; detail: string }[]
  >([]);
  const lastViolationAtRef = useRef<number>(0);
  const violationCountRef = useRef<number>(0);
  const proctoringLockedRef = useRef<boolean>(false);
  const isCompletingRef = useRef<boolean>(false);
  const maxWarnings = 3;

  const acousticStatsRef = useRef({
    totalSamples: 0,
    speechSamples: 0,
    activeSpeechSamples: 0,
    hangoverSamples: 0,
    rmsDbValues: [] as number[],
    pitchProxies: [] as number[],
    longPauseCount: 0,
    currentSilenceMs: 0,
    pauseRecordedForGap: false,
  });
  const visualStatsRef = useRef({
    sessionSamples: 0,
    sessionFaceVisible: 0,
    sessionScreenFacing: 0,
    sessionFaceMissingSec: 0,
    sessionProlongedGaze: 0,
    sessionDownwardGazeEvents: 0,
    sessionPhoneDetectedEvents: 0,
    sessionPostureSum: 0,
    sessionPostureSamples: 0,
    bodyLanguageCounts: {} as Record<string, number>,
    sessionMultipleFaces: 0,
    tabSwitchCount: 0,
    pasteCount: 0,
    fullscreenExitCount: 0,
    qSamples: 0,
    qFaceVisible: 0,
    qScreenFacing: 0,
    qMultipleFaces: false,
    qProlongedOffscreen: 0,
    qDownwardGazeEvents: 0,
    qPhoneDetectedEvents: 0,
    qPostureSum: 0,
    qPostureSamples: 0,
  });
  const lastTypedMsRef = useRef<number>(0);
  const isUserTypingRef = useRef<boolean>(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentQuestionIndexRef = useRef<number>(0);

  useEffect(() => {
    currentQuestionIndexRef.current = currentQuestionIndex;
  }, [currentQuestionIndex]);

  const sendTypingState = (typing: boolean) => {
    const room = livekitRoomRef.current;
    if (!room) return;
    try {
      const payload = new TextEncoder().encode(JSON.stringify({ typing }));
      room.localParticipant.publishData(payload, { reliable: true, topic: 'typing_state' }).catch(() => { });
    } catch { }
  };

  const [isVideoRecording, setIsVideoRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isUploadingRecording, setIsUploadingRecording] = useState(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [isLoadingRecording, setIsLoadingRecording] = useState(false);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const recordingSecondsRef = useRef<number>(0);
  const recordedVideoUrlRef = useRef<string | null>(null);
  const fetchedRecordingForRef = useRef<string | null>(null);

  const getSavedAnswerForQuestion = (
    q: InterviewQuestion | undefined,
    responsesList: { question_id: number; answer_text?: string }[]
  ) => {
    if (!q) return '';
    return responsesList.find((r) => r.question_id === q.id)?.answer_text || '';
  };

  const fetchSession = async (preserveIndex = false): Promise<InterviewSession | null> => {
    try {
      const { data } = await api.get<InterviewSession>(`/interviews/sessions/${sessionId}`);
      if (!isReviewer && data.status === 'pending') {
        navigate(`/candidate/interviews/${sessionId}/check`, { replace: true });
        return null;
      }
      setSession(data);
      if (data.status === 'in_progress') setIsTimerRunning(true);
      const responses = data.responses || [];
      const questions = data.questions || [];
      if (!preserveIndex && questions.length > 0) {
        const nextIdx = questions.findIndex((q) => !responses.some((r) => r.question_id === q.id));
        const targetIdx = nextIdx !== -1 ? nextIdx : 0;
        setCurrentQuestionIndex(targetIdx);
        setAnswerText(getSavedAnswerForQuestion(questions[targetIdx], responses));
      }
      return data;
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to load interview session');
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, [sessionId]);

  const attachVideoRef = (el: HTMLVideoElement | null) => {
    videoRef.current = el;
    const active = mediaStreamRef.current || mediaStream;
    if (el && active && cameraActive && el.srcObject !== active) {
      el.srcObject = active;
      el.play().catch(() => { });
    }
  };

  const stopMediaDevices = () => {
    mediaCleanupRef.current?.();
    mediaCleanupRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setMediaStream(null);
    setPermissionGranted(false);
  };

  const initMediaDevices = async (forceRefresh = false): Promise<MediaStream | null> => {
    if (isReviewer) return null;
    const run = async (): Promise<MediaStream | null> => {
      setMediaError(null);
      setIsRequestingPermission(true);
      try {
        if (!forceRefresh && mediaStreamRef.current) {
          const hasVid = mediaStreamRef.current.getVideoTracks().some((t) => t.readyState === 'live');
          const hasAud = mediaStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live');
          if (hasVid && hasAud) {
            setPermissionGranted(true);
            return mediaStreamRef.current;
          }
        }
        await stopAndUploadVideoRecording();
      stopMediaDevices();
        if (navigator.mediaDevices?.getUserMedia) {
          const rawStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 } },
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
          });
          const { stream, cleanup } = createNoiseSuppressedStream(rawStream);
          mediaCleanupRef.current = cleanup;
          mediaStreamRef.current = stream;
          setMediaStream(stream);
          setPermissionGranted(true);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => { });
          }
          return stream;
        }
      } catch {
        setPermissionGranted(false);
        setMediaError('Camera/Microphone access denied or unavailable. Click "Allow Camera & Microphone" to grant access.');
      } finally {
        setIsRequestingPermission(false);
      }
      return null;
    };
    const next = mediaQueueRef.current.then(run, run);
    mediaQueueRef.current = next;
    return next;
  };

  useEffect(() => {
    if (isReviewer) return;
    stopMediaDevices();
    return () => stopMediaDevices();
  }, [isReviewer, sessionId]);

  useEffect(() => {
    if (isReviewer || session?.status !== 'in_progress') return;
    const preflightOk =
      Boolean((location.state as any)?.preflightPassed) ||
      sessionStorage.getItem(`preflight_passed_${sessionId}`) === '1';
    if (preflightOk && !permissionGranted && !isRequestingPermission) {
      initMediaDevices();
    }
  }, [isReviewer, session?.status, sessionId]);

  useEffect(() => {
    const active = mediaStream || mediaStreamRef.current;
    if (videoRef.current && active && cameraActive) {
      if (videoRef.current.srcObject !== active) videoRef.current.srcObject = active;
      videoRef.current.play().catch(() => { });
    }
  }, [mediaStream, cameraActive, loading, session?.status]);

  useEffect(() => {
    if (!isTimerRunning || secondsLeft <= 0) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, secondsLeft]);

  const stopAndUploadVideoRecording = async (): Promise<void> => {
    const recorder = videoRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsVideoRecording(false);
      return;
    }
    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(videoChunksRef.current, { type: recorder.mimeType || 'video/webm' }));
      try {
        recorder.stop();
      } catch {
        resolve(new Blob(videoChunksRef.current, { type: 'video/webm' }));
      }
    });
    videoRecorderRef.current = null;
    setIsVideoRecording(false);
    if (!blob || blob.size === 0) return;

    if (recordedVideoUrlRef.current) URL.revokeObjectURL(recordedVideoUrlRef.current);
    const localUrl = URL.createObjectURL(blob);
    recordedVideoUrlRef.current = localUrl;
    setRecordedVideoUrl(localUrl);

    setIsUploadingRecording(true);
    try {
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const formData = new FormData();
      formData.append('file', blob, `session-${sessionId}.${ext}`);
      formData.append('duration_seconds', String(recordingSecondsRef.current));
      await api.post(`/interviews/sessions/${sessionId}/recording`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    } catch {
      toast.error('Recording saved locally, but server upload failed.');
    } finally {
      setIsUploadingRecording(false);
    }
  };

  useEffect(() => {
    if (!isVideoRecording) return;
    const id = setInterval(() => {
      recordingSecondsRef.current += 1;
      setRecordingSeconds(recordingSecondsRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [isVideoRecording]);

  useEffect(() => {
    if (isReviewer || session?.status !== 'in_progress' || !mediaStream || typeof MediaRecorder === 'undefined') return;
    if (videoRecorderRef.current?.state === 'recording') return;
    if (mediaStream.getVideoTracks().filter((t) => t.readyState === 'live').length === 0) return;

    try {
      setRecordingError(null);
      videoChunksRef.current = [];
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      const mimeType =
        ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) =>
          MediaRecorder.isTypeSupported(t)
        ) || '';
      const recorder = new MediaRecorder(mediaStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 600_000,
        audioBitsPerSecond: 64_000,
      });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) videoChunksRef.current.push(e.data);
      };
      recorder.onerror = () => {
        setRecordingError('Camera recording encountered an error during capture.');
        setIsVideoRecording(false);
      };
      recorder.start(1000);
      videoRecorderRef.current = recorder;
      setIsVideoRecording(true);
    } catch {
      setRecordingError('Camera recording is not supported in this browser.');
    }
  }, [isReviewer, session?.status, mediaStream]);

  useEffect(() => {
    if (session?.status !== 'completed' || !session?.has_recording || recordedVideoUrl) return;
    if (fetchedRecordingForRef.current === String(sessionId)) return;
    fetchedRecordingForRef.current = String(sessionId);
    let cancelled = false;
    setIsLoadingRecording(true);
    setRecordingError(null);
    (async () => {
      try {
        const { data } = await api.post<{ ticket: string }>(`/interviews/sessions/${sessionId}/recording-ticket`);
        if (cancelled || !data?.ticket) return;
        const baseUrl = String(api.defaults.baseURL || '/api/v1').replace(/\/$/, '');
        const streamUrl = `${baseUrl}/interviews/sessions/${sessionId}/recording?ticket=${encodeURIComponent(data.ticket)}`;
        setRecordedVideoUrl(streamUrl);
      } catch (err: any) {
        if (!cancelled) {
          fetchedRecordingForRef.current = null;
          setRecordingError(err?.response?.data?.detail || 'Could not load video recording.');
        }
      } finally {
        if (!cancelled) setIsLoadingRecording(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session?.status, session?.has_recording, sessionId, recordedVideoUrl]);

  useEffect(() => {
    return () => {
      if (videoRecorderRef.current?.state === 'recording') {
        try {
          videoRecorderRef.current.stop();
        } catch {}
      }
      if (recordedVideoUrlRef.current) {
        URL.revokeObjectURL(recordedVideoUrlRef.current);
        recordedVideoUrlRef.current = null;
      }
    };
  }, []);

  const logProctoringEvent = (type: string, label: string, detail: string) => {
    const ev = {
      timestamp: new Date().toISOString(),
      elapsed: formatClockTime((Date.now() - sessionStartMsRef.current) / 1000),
      type,
      label,
      detail,
    };
    proctoringEventsRef.current = [...proctoringEventsRef.current, ev];
    setProctoringEvents(proctoringEventsRef.current);
  };

  const updateInputModeBadge = () => {
    const s = spokenCharsRef.current;
    const t = typedCharsRef.current;
    if (s > 0 && t > 15) setCurrentInputMode('mixed');
    else if (s > 0) setCurrentInputMode('spoken');
    else setCurrentInputMode('typed');
  };

  const sanitizeAiReply = (raw: string): string => {
    let txt = (raw || '').trim();
    if ((txt.startsWith("['") && txt.endsWith("']")) || (txt.startsWith('["') && txt.endsWith('"]'))) {
      txt = txt.slice(2, -2).trim();
    }
    const low = txt.toLowerCase().replace(/[.,!?'"\[\]\s]+/g, ' ').trim();
    return !low || low === 'you' || low === 'terms' || low === 'thank you for watching' ? '' : txt;
  };

  const resetQuestionTelemetry = () => {
    spokenCharsRef.current = 0;
    spokenWordsRef.current = 0;
    typedCharsRef.current = 0;
    lastFinalTranscriptRef.current = '';
    lastSpokenSegmentRef.current = '';
    setLastSpokenSegment('');
    setLiveSpeakingSeconds(0);
    setSpokenWordsState(0);
    setCurrentInputMode('typed');
    acousticStatsRef.current = {
      totalSamples: 0,
      speechSamples: 0,
      activeSpeechSamples: 0,
      hangoverSamples: 0,
      rmsDbValues: [],
      pitchProxies: [],
      longPauseCount: 0,
      currentSilenceMs: 0,
      pauseRecordedForGap: false,
    };
    visualStatsRef.current.qSamples = 0;
    visualStatsRef.current.qFaceVisible = 0;
    visualStatsRef.current.qScreenFacing = 0;
    visualStatsRef.current.qMultipleFaces = false;
    visualStatsRef.current.qProlongedOffscreen = 0;
    visualStatsRef.current.qDownwardGazeEvents = 0;
    visualStatsRef.current.qPhoneDetectedEvents = 0;
    visualStatsRef.current.qPostureSum = 0;
    visualStatsRef.current.qPostureSamples = 0;
  };

  // Real-time MediaPipe FaceLandmarker (dedicated fast loop so eye tracking never stalls)
  useEffect(() => {
    if (isReviewer || !cameraActive || !permissionGranted || !mediaStream) {
      setEyeContactPct(0);
      setLiveFaceCount(0);
      setLiveGazeDirection('no_face');
      setLiveBodyLanguage(permissionGranted ? 'Camera Off' : 'Waiting for Permission');
      setLivePostureScore(0);
      setDominantEmotion(permissionGranted ? 'Camera Off' : 'Waiting for Permission');
      return;
    }
    let cancelled = false;
    let intervalId: any = null;
    const eyeHistory: boolean[] = [];
    const gazeHistory: string[] = [];
    let consecutiveNoFace = 0;
    let noFaceLogged = false;
    let consecutiveOffscreen = 0;
    let offscreenLogged = false;
    let consecutiveDownGaze = 0;
    let downGazeLogged = false;
    let downwardGlanceCount = 0;
    let inDownGlance = false;
    let consecutiveMultiFace = 0;
    let multiFaceLogged = false;

    (async () => {
      const landmarker = await getFaceLandmarker();
      if (cancelled || !landmarker) return;

      intervalId = setInterval(() => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        let sample;
        try {
          sample = analyzeVideoFrame(landmarker, videoRef.current);
        } catch {
          return;
        }
        // Smooth single-frame gaze flicker using a short majority window
        gazeHistory.push(sample.gazeDirection);
        if (gazeHistory.length > 3) gazeHistory.shift();
        const gazeCounts: Record<string, number> = {};
        for (const g of gazeHistory) gazeCounts[g] = (gazeCounts[g] || 0) + 1;
        const smoothedGaze = Object.entries(gazeCounts).sort((a, b) => b[1] - a[1])[0][0];

        setLiveFaceCount(sample.faceCount);
        setLiveGazeDirection(smoothedGaze);
        setLiveBodyLanguage(sample.faceCount > 1 ? 'Multiple Faces' : sample.bodyLanguage);
        setLivePostureScore(sample.postureScore);

        if (session?.status === 'in_progress') {
          const vs = visualStatsRef.current;
          vs.sessionSamples += 1;
          vs.qSamples += 1;
          if (sample.faceDetected) {
            vs.sessionFaceVisible += 1;
            vs.qFaceVisible += 1;
            vs.sessionPostureSum += sample.postureScore;
            vs.sessionPostureSamples += 1;
            vs.qPostureSum += sample.postureScore;
            vs.qPostureSamples += 1;
            vs.bodyLanguageCounts[sample.bodyLanguage] = (vs.bodyLanguageCounts[sample.bodyLanguage] || 0) + 1;
            consecutiveNoFace = 0;
            noFaceLogged = false;
          } else {
            vs.sessionFaceMissingSec += 0.5;
            consecutiveNoFace += 1;
            if (consecutiveNoFace >= 6 && !noFaceLogged) {
              noFaceLogged = true;
              logProctoringEvent('face_not_visible', 'Face temporarily not visible', 'Candidate face not detected in frame for 3+ seconds.');
            }
          }
          if (sample.faceCount > 1) {
            vs.qMultipleFaces = true;
            consecutiveMultiFace += 1;
            if (consecutiveMultiFace >= 3 && !multiFaceLogged) {
              multiFaceLogged = true;
              vs.sessionMultipleFaces += 1;
              logProctoringEvent('multiple_faces', 'Multiple faces detected', `${sample.faceCount} faces detected in camera frame.`);
            }
          } else {
            consecutiveMultiFace = 0;
            multiFaceLogged = false;
          }
          if (sample.faceDetected && sample.gazeDirection === 'down') {
            consecutiveDownGaze += 1;
            consecutiveOffscreen += 1;
            const msSinceTyping = Date.now() - lastTypedMsRef.current;
            if (consecutiveDownGaze >= 3 && msSinceTyping > 1800) {
              inDownGlance = true;
            }
            const shouldLogDown =
              (consecutiveDownGaze >= 6 && msSinceTyping > 1800) ||
              consecutiveDownGaze >= 10 ||
              (downwardGlanceCount >= 1 && consecutiveDownGaze >= 3 && msSinceTyping > 1800);
            if (shouldLogDown && !downGazeLogged) {
              downGazeLogged = true;
              downwardGlanceCount += 1;
              inDownGlance = false;
              vs.sessionDownwardGazeEvents += 1;
              vs.qDownwardGazeEvents += 1;
              logProctoringEvent(
                'repeated_downward_gaze',
                'Repeated downward gaze detected',
                downwardGlanceCount >= 2
                  ? `Candidate repeatedly looked downward away from screen (${downwardGlanceCount} episodes — possible phone/notes reference).`
                  : 'Candidate sustained downward gaze away from screen (possible phone/notes reference).'
              );
            }
            if (consecutiveOffscreen >= 12 && !offscreenLogged) {
              offscreenLogged = true;
              vs.sessionProlongedGaze += 1;
              vs.qProlongedOffscreen += 1;
              logProctoringEvent(
                'prolonged_offscreen_gaze',
                'Prolonged off-screen gaze',
                'Gaze directed downward away from screen for 6+ seconds.'
              );
            }
          } else if (sample.faceDetected && sample.lookingAtCamera) {
            if (inDownGlance && !downGazeLogged) {
              downwardGlanceCount += 1;
            }
            inDownGlance = false;
            consecutiveDownGaze = 0;
            downGazeLogged = false;
            vs.sessionScreenFacing += 1;
            vs.qScreenFacing += 1;
            consecutiveOffscreen = Math.max(0, consecutiveOffscreen - 1);
            if (consecutiveOffscreen === 0) offscreenLogged = false;
          } else if (sample.faceDetected) {
            if (inDownGlance && !downGazeLogged) {
              downwardGlanceCount += 1;
            }
            inDownGlance = false;
            consecutiveDownGaze = 0;
            downGazeLogged = false;
            consecutiveOffscreen += 1;
            if (consecutiveOffscreen >= 12 && !offscreenLogged) {
              offscreenLogged = true;
              vs.sessionProlongedGaze += 1;
              vs.qProlongedOffscreen += 1;
              logProctoringEvent(
                'prolonged_offscreen_gaze',
                'Prolonged off-screen gaze',
                `Gaze directed ${sample.gazeDirection} away from screen for 6+ seconds.`
              );
            }
          }
        }

        eyeHistory.push(sample.lookingAtCamera);
        if (eyeHistory.length > 20) eyeHistory.shift();
        setEyeContactPct(Math.round((eyeHistory.filter(Boolean).length / eyeHistory.length) * 100));

        const labelMap: Record<string, string> = {
          confident: 'Engaged / Smiling',
          focused: 'Focused / Attentive',
          neutral: 'Calm / Neutral',
          nervous: 'Concentrating',
          no_face: 'No Face Detected',
        };
        setDominantEmotion(sample.faceCount > 1 ? `Multiple Faces (${sample.faceCount})` : labelMap[sample.emotion] || 'Focused / Attentive');
      }, 500);
    })();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, [isReviewer, cameraActive, permissionGranted, mediaStream, session?.status]);

  // Decoupled MediaPipe ObjectDetector (phone detection on slower independent cadence so eye tracking stays responsive)
  useEffect(() => {
    if (isReviewer || !cameraActive || !permissionGranted || !mediaStream) {
      setLivePhoneDetected(false);
      return;
    }
    let cancelled = false;
    let intervalId: any = null;
    let startTimeout: any = null;
    let consecutivePhone = 0;
    let clearPhoneFrames = 0;
    let phoneLogged = false;

    startTimeout = setTimeout(async () => {
      const phoneDetector = await getPhoneDetector();
      if (cancelled || !phoneDetector) return;

      intervalId = setInterval(() => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        const phoneSample = detectPhoneInFrame(phoneDetector, videoRef.current);
        if (!phoneSample) return;

        setLivePhoneDetected(phoneSample.phoneDetected);
        if (session?.status === 'in_progress') {
          const vs = visualStatsRef.current;
          if (phoneSample.phoneDetected) {
            clearPhoneFrames = 0;
            consecutivePhone += 1;
            if ((consecutivePhone >= 2 || phoneSample.confidence >= 0.58) && !phoneLogged) {
              phoneLogged = true;
              vs.sessionPhoneDetectedEvents += 1;
              vs.qPhoneDetectedEvents += 1;
              logProctoringEvent(
                'phone_detected',
                'Mobile phone detected',
                `Mobile phone detected in camera frame (confidence ${Math.round(phoneSample.confidence * 100)}%).`
              );
              toast.error('Warning: Mobile phone detected in frame.');
            }
          } else {
            consecutivePhone = 0;
            clearPhoneFrames += 1;
            if (clearPhoneFrames >= 3) {
              phoneLogged = false;
            }
          }
        }
      }, 1500);
    }, 1500);

    return () => {
      cancelled = true;
      if (startTimeout) clearTimeout(startTimeout);
      if (intervalId) clearInterval(intervalId);
    };
  }, [isReviewer, cameraActive, permissionGranted, mediaStream, session?.status]);

  // Acoustic Telemetry Sampler
  useEffect(() => {
    if (isReviewer || session?.status !== 'in_progress' || !permissionGranted || !mediaStream) return;
    const audioTracks = mediaStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    let stopped = false;
    const audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { });
    const source = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    const timeData = new Uint8Array(analyser.fftSize);
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const sampleInterval = setInterval(() => {
      if (stopped) return;
      analyser.getByteTimeDomainData(timeData);
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const norm = (timeData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      const db = Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(rms, 1e-5))));

      const stats = acousticStatsRef.current;
      stats.totalSamples += 1;

      if (rms > 0.011) {
        stats.speechSamples += 1;
        stats.activeSpeechSamples += 1;
        stats.hangoverSamples = 4;
        stats.rmsDbValues.push(db);
        stats.currentSilenceMs = 0;
        stats.pauseRecordedForGap = false;

        analyser.getByteFrequencyData(freqData);
        const hzPerBin = audioCtx.sampleRate / analyser.fftSize;
        const minBin = Math.max(1, Math.floor(85 / hzPerBin));
        const maxBin = Math.min(freqData.length - 1, Math.ceil(400 / hzPerBin));
        let peakBin = minBin;
        let peakVal = 0;
        for (let b = minBin; b <= maxBin; b++) {
          if (freqData[b] > peakVal) {
            peakVal = freqData[b];
            peakBin = b;
          }
        }
        if (peakVal > 25) stats.pitchProxies.push(Math.round(peakBin * hzPerBin));
      } else {
        if (stats.hangoverSamples > 0) {
          stats.hangoverSamples -= 1;
          stats.activeSpeechSamples += 1;
        }
        if (stats.speechSamples > 3) {
          stats.currentSilenceMs += 150;
          if (stats.currentSilenceMs >= 1800 && !stats.pauseRecordedForGap) {
            stats.pauseRecordedForGap = true;
            stats.longPauseCount += 1;
          }
        }
      }
      if (stats.totalSamples % 4 === 0) {
        setLiveSpeakingSeconds(Math.round(stats.activeSpeechSamples * 0.15 * 10) / 10);
      }
    }, 150);

    return () => {
      stopped = true;
      clearInterval(sampleInterval);
      audioCtx.close().catch(() => { });
    };
  }, [isReviewer, session?.status, permissionGranted, mediaStream]);

  // Strict Proctoring Enforcement: 3-Warning Escalation, Fullscreen Lock, Linux Swipe/Workspace & Shortcut Prevention
  useEffect(() => {
    if (isReviewer || session?.status !== 'in_progress') {
      proctoringLockedRef.current = false;
      setProctoringLocked(false);
      document.documentElement.style.overscrollBehaviorX = '';
      return;
    }

    document.documentElement.style.overscrollBehaviorX = 'none';
    window.history.pushState({ proctorGuard: true }, '', window.location.href);

    if (!document.fullscreenElement) {
      setIsFullscreen(false);
      proctoringLockedRef.current = true;
      setProctoringLocked(true);
      setProctoringLockReason('Fullscreen mode is required throughout the interview.');
      setIsTimerRunning(false);
    }

    const playWarningTone = () => {
      try {
        const ctx = new AudioContext();
        const now = ctx.currentTime;
        [660, 440].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.14);
          gain.gain.setValueAtTime(0.15, now + i * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.14);
          osc.stop(now + i * 0.14 + 0.14);
        });
        setTimeout(() => ctx.close().catch(() => { }), 450);
      } catch { }
    };

    const triggerLock = (type: string, label: string, detail: string, reason: string) => {
      if (isCompletingRef.current) return;
      const wasAlreadyLocked = proctoringLockedRef.current;
      proctoringLockedRef.current = true;
      setProctoringLockReason(reason);
      setProctoringLocked(true);
      setIsTimerRunning(false);

      const now = Date.now();
      if (wasAlreadyLocked || now - lastViolationAtRef.current < 700) return;
      lastViolationAtRef.current = now;

      const nextCount = violationCountRef.current + 1;
      violationCountRef.current = nextCount;
      setViolationCount(nextCount);
      logProctoringEvent(type, `${label} (Warning ${nextCount}/${maxWarnings})`, detail);
      playWarningTone();

      if (nextCount >= maxWarnings) {
        logProctoringEvent(
          'max_proctoring_violations',
          'Interview terminated after 3 proctoring warnings',
          'Session automatically completed after repeated tab switches, workspace slides, or fullscreen exits.'
        );
        toast.error(`Warning ${nextCount}/${maxWarnings}: Maximum violations reached. Terminating and submitting interview.`, {
          duration: 6000,
        });
        handleCompleteInterview(true);
      } else {
        toast.error(
          `Proctoring Warning ${nextCount}/${maxWarnings}: ${reason}`,
          { duration: 5000 }
        );
      }
    };

    const handleVisibility = () => {
      if (isCompletingRef.current) return;
      if (document.hidden) {
        visualStatsRef.current.tabSwitchCount += 1;
        triggerLock(
          'tab_switch',
          'Tab switched / window hidden',
          'Candidate switched browser tabs, slid workspaces, or minimized the window.',
          'Tab switching, sliding workspaces, or minimizing is prohibited during the interview.'
        );
      }
    };

    const handleBlur = () => {
      if (isCompletingRef.current) return;
      if (!document.hasFocus()) {
        visualStatsRef.current.tabSwitchCount += 1;
        triggerLock(
          'window_blur',
          'Focus lost / workspace slide',
          'Window lost focus (e.g., workspace swipe, Alt+Tab, or external click).',
          'Sliding workspaces, switching apps, or clicking outside the interview window is prohibited.'
        );
      }
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (isCompletingRef.current) return;
      if (!active) {
        visualStatsRef.current.fullscreenExitCount += 1;
        triggerLock(
          'fullscreen_exit',
          'Exited fullscreen mode',
          'Candidate exited fullscreen view during the assessment.',
          'Fullscreen mode cannot be exited while the interview is in progress.'
        );
      }
    };

    const handlePopState = () => {
      if (isCompletingRef.current) return;
      window.history.pushState({ proctorGuard: true }, '', window.location.href);
      triggerLock(
        'swipe_navigation',
        'Swipe / browser navigation attempt',
        'Blocked horizontal trackpad swipe or back/forward navigation attempt.',
        'Trackpad swipe navigation and leaving the interview page are disabled.'
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const blocked = ['t', 'n', 'w', 'm', 'h', 'tab', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      if ((ctrlOrMeta && blocked.includes(key)) || e.key === 'F11' || (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
        e.preventDefault();
        e.stopPropagation();
        toast.error('Warning: Tab switching, workspace, and minimization shortcuts are disabled.');
      }
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.documentElement.style.overscrollBehaviorX = '';
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isReviewer, session?.status]);

  // LiveKit Room connection (active for all rounds: HR/Behavioral converse with follow-ups; Technical/Aptitude evaluate spoken answers)
  useEffect(() => {
    if (isReviewer || session?.status !== 'in_progress' || !micActive) return;

    let room: Room | null = null;
    let cancelled = false;
    const attachedAudioEls: HTMLMediaElement[] = [];

    (async () => {
      try {
        const { data } = await api.post(`/interviews/sessions/${sessionId}/livekit-token`);
        if (cancelled || !data?.token || !data?.url) return;

        room = new Room();
        const markAgentConnected = (identity?: string) => {
          if (!cancelled && identity?.startsWith('agent-')) setLivekitConnected(true);
        };

        room.on(RoomEvent.ParticipantConnected, (p) => markAgentConnected(p.identity));
        room.on(RoomEvent.ParticipantDisconnected, (p) => {
          if (!cancelled && p.identity?.startsWith('agent-')) {
            setLivekitConnected(false);
          }
        });
        room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
          if (room) setAudioPlaybackBlocked(!room.canPlaybackAudio);
        });
        room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
          markAgentConnected(participant?.identity);
          if (track.kind === 'audio') {
            const el = track.attach() as HTMLAudioElement;
            el.autoplay = true;
            el.muted = false;
            document.body.appendChild(el);
            attachedAudioEls.push(el);
            el.play().catch(() => setAudioPlaybackBlocked(true));
          }
        });
        room.on(RoomEvent.DataReceived, (payload: Uint8Array, _participant, _kind, topic?: string) => {
          if (topic === 'ai_reply') {
            try {
              const msg = JSON.parse(new TextDecoder().decode(payload));
              const cleanReply = sanitizeAiReply(msg.reply || '');
              if (cleanReply) {
                setAiReply(cleanReply);
                if (room && !room.canPlaybackAudio) setAudioPlaybackBlocked(true);
              }
            } catch { }
            return;
          }
          if (topic !== 'transcript' || isVoicePausedRef.current || isUserTypingRef.current) return;
          try {
            const msg = JSON.parse(new TextDecoder().decode(payload));
            const t = (msg.transcript || '').trim();
            if (!t) return;
            if (msg.is_final) {
              setInterimTranscript('');
              if (t !== lastFinalTranscriptRef.current) {
                lastFinalTranscriptRef.current = t;
                lastSpokenSegmentRef.current = t;
                setLastSpokenSegment(t);
                spokenCharsRef.current += t.length;
                spokenWordsRef.current += t.split(/\s+/).filter(Boolean).length;
                setSpokenWordsState(spokenWordsRef.current);
                updateInputModeBadge();
                setAnswerText((prev) => (prev ? `${prev.trimEnd()} ${t}` : t));
              }
            } else {
              setInterimTranscript(t);
            }
          } catch { }
        });

        room.registerTextStreamHandler('lk.transcription', async (reader, participantInfo) => {
          const text = sanitizeAiReply(await reader.readAll());
          if (text && !participantInfo?.identity?.startsWith('candidate-')) setAiReply(text);
        });

        await room.connect(data.url, data.token);
        livekitRoomRef.current = room;
        try {
          await room.startAudio();
          setAudioPlaybackBlocked(!room.canPlaybackAudio);
        } catch {
          setAudioPlaybackBlocked(true);
        }
        room.remoteParticipants.forEach((p) => markAgentConnected(p.identity));
        const cleanedAudioTrack = mediaStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live');
        if (cleanedAudioTrack) {
          await room.localParticipant.publishTrack(cleanedAudioTrack, { source: Track.Source.Microphone, dtx: false, red: true });
        } else {
          await room.localParticipant.setMicrophoneEnabled(
            true,
            { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            { dtx: false, red: true }
          );
        }
      } catch (err) {
        console.warn('LiveKit connection unavailable, using local VAD/STT fallback:', err);
      }
    })();

    return () => {
      cancelled = true;
      setLivekitConnected(false);
      setAudioPlaybackBlocked(false);
      livekitRoomRef.current = null;
      attachedAudioEls.forEach((el) => {
        try {
          el.pause();
          el.remove();
        } catch { }
      });
      room?.disconnect().catch(() => { });
    };
  }, [session?.status, session?.interview_type, micActive, sessionId]);

  useEffect(() => {
    const room = livekitRoomRef.current;
    if (!livekitConnected || !room) return;
    try {
      const payload = new TextEncoder().encode(JSON.stringify({ active_question_index: currentQuestionIndex }));
      room.localParticipant.publishData(payload, { reliable: true, topic: 'question_context' }).catch(() => { });
    } catch { }
  }, [livekitConnected, currentQuestionIndex]);

  const requestAiReply = async (userMsg: string, questionIdx = currentQuestionIndexRef.current) => {
    const q = session?.questions?.[questionIdx];
    const trimmed = userMsg.trim();
    if (!q || trimmed.split(/\s+/).filter(Boolean).length < 2) return;
    setIsAiReplying(true);
    try {
      const { data } = await api.post(`/interviews/sessions/${sessionId}/ai-reply`, {
        question: q.question,
        user_message: trimmed,
        expected_keywords: q.expected_keywords || [],
      });
      if (data.reply && questionIdx === currentQuestionIndexRef.current) {
        setAiReply(data.reply);
      }
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'AI interviewer is unavailable right now.';
      toast.error(detail, { id: 'ai-reply-err' });
    } finally {
      setIsAiReplying(false);
    }
  };

  // Web Audio VAD STT fallback when LiveKit is unavailable
  useEffect(() => {
    if (isReviewer || livekitConnected || session?.status !== 'in_progress' || !micActive || !mediaStream) {
      setIsRecordingAudio(false);
      return;
    }
    const audioTracks = mediaStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    let stopped = false;
    const audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { });
    const source = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    let activeRecorder: MediaRecorder | null = null;
    let speaking = false;
    let voicedPolls = 0;
    let silenceStart: number | null = null;

    const startSegmentRecorder = () => {
      const rec = new MediaRecorder(new MediaStream(audioTracks));
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        const capturedIdx = currentQuestionIndexRef.current;
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        setIsRecordingAudio(false);
        if (stopped || isVoicePausedRef.current || isUserTypingRef.current || blob.size < 1200) return;
        setIsTranscribing(true);
        try {
          const formData = new FormData();
          formData.append('file', blob, 'speech.webm');
          const { data } = await api.post('/interviews/transcribe', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
          if (
            data.transcript?.trim() &&
            !isVoicePausedRef.current &&
            !isUserTypingRef.current &&
            capturedIdx === currentQuestionIndexRef.current
          ) {
            const text = data.transcript.trim();
            lastSpokenSegmentRef.current = text;
            setLastSpokenSegment(text);
            spokenCharsRef.current += text.length;
            spokenWordsRef.current += text.split(/\s+/).filter(Boolean).length;
            setSpokenWordsState(spokenWordsRef.current);
            updateInputModeBadge();
            setAnswerText((prev) => (prev ? `${prev.trimEnd()} ${text}` : text));
            await requestAiReply(text, capturedIdx);
          }
        } catch (err: any) {
          const detail = err?.response?.data?.detail || 'Speech transcription failed.';
          toast.error(detail, { id: 'transcribe-err' });
        } finally {
          setIsTranscribing(false);
        }
      };
      rec.start();
      activeRecorder = rec;
      setIsRecordingAudio(true);
    };

    const vadInterval = setInterval(() => {
      if (stopped || isVoicePausedRef.current || isUserTypingRef.current) {
        voicedPolls = 0;
        if (speaking) {
          speaking = false;
          silenceStart = null;
          if (activeRecorder?.state === 'recording') activeRecorder.stop();
        }
        return;
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => { });
      analyser.getByteFrequencyData(dataArray);
      const speechBins = dataArray.slice(2, 48);
      const avgVolume = speechBins.reduce((sum, v) => sum + v, 0) / speechBins.length;
      if (avgVolume > 18) {
        silenceStart = null;
        voicedPolls += 1;
        if (!speaking && voicedPolls >= 2) {
          speaking = true;
          startSegmentRecorder();
        }
      } else {
        voicedPolls = 0;
        if (speaking) {
          if (!silenceStart) silenceStart = Date.now();
          else if (Date.now() - silenceStart > 1400) {
            speaking = false;
            silenceStart = null;
            if (activeRecorder?.state === 'recording') activeRecorder.stop();
          }
        }
      }
    }, 150);

    return () => {
      stopped = true;
      clearInterval(vadInterval);
      if (activeRecorder?.state === 'recording') {
        try {
          activeRecorder.stop();
        } catch { }
      }
      audioCtx.close().catch(() => { });
      setIsRecordingAudio(false);
    };
  }, [livekitConnected, session?.status, micActive, mediaStream]);

  const liveWordCount = answerText.trim() ? answerText.trim().split(/\s+/).length : 0;
  const wpmWordCount = spokenWordsState > 0 ? spokenWordsState : liveWordCount;
  const liveWpm = liveSpeakingSeconds >= 2.0 && wpmWordCount >= 4 ? Math.round((wpmWordCount / liveSpeakingSeconds) * 60) : 0;
  const liveFillerCount = (answerText.match(/\b(um|uh|er|ah|like|basically|actually|you know|i mean|sort of|kind of|literally)\b/gi) || []).length;

  const hasLiveVideo = Boolean(permissionGranted && mediaStream?.getVideoTracks().some((t) => t.readyState === 'live'));
  const hasLiveAudio = Boolean(permissionGranted && mediaStream?.getAudioTracks().some((t) => t.readyState === 'live'));

  const handleReattemptSession = async () => {
    if (isReattempting) return;
    setIsReattempting(true);
    try {
      await api.post(`/interviews/sessions/${sessionId}/reattempt`);
      if (videoRecorderRef.current?.state === 'recording') {
        try {
          videoRecorderRef.current.stop();
        } catch { }
      }
      setIsVideoRecording(false);
      setRecordingSeconds(0);
      recordingSecondsRef.current = 0;
      if (recordedVideoUrlRef.current) {
        URL.revokeObjectURL(recordedVideoUrlRef.current);
        recordedVideoUrlRef.current = null;
      }
      setRecordedVideoUrl(null);
      setRecordingError(null);
      proctoringEventsRef.current = [];
      setProctoringEvents([]);
      violationCountRef.current = 0;
      setViolationCount(0);
      resetQuestionTelemetry();
      stopMediaDevices();
      sessionStorage.removeItem(`preflight_passed_${sessionId}`);
      toast.success('Session reset! Redirecting to pre-flight system checks...');
      navigate(`/candidate/interviews/${sessionId}/check`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to reset interview');
    } finally {
      setIsReattempting(false);
    }
  };

  const submitCurrentAnswer = async (question: InterviewQuestion) => {
    const aStats = acousticStatsRef.current;
    const vStats = visualStatsRef.current;
    const speakingSec = Math.round(aStats.activeSpeechSamples * 0.15 * 10) / 10;
    const spokenAudioDetected = speakingSec >= 0.6 || spokenCharsRef.current > 0;
    const resolvedInputMode: 'spoken' | 'typed' | 'mixed' =
      spokenCharsRef.current > 0 && typedCharsRef.current > 15 ? 'mixed' : spokenAudioDetected ? 'spoken' : 'typed';

    let acousticMetricsPayload: Record<string, any> | null = null;
    if (spokenAudioDetected && aStats.rmsDbValues.length > 0) {
      const meanDb = aStats.rmsDbValues.reduce((s, v) => s + v, 0) / aStats.rmsDbValues.length;
      const stdDb = Math.sqrt(aStats.rmsDbValues.reduce((s, v) => s + (v - meanDb) ** 2, 0) / aStats.rmsDbValues.length);
      const consistencyPct = Math.round(Math.max(0, Math.min(100, 100 - stdDb * 2.5)) * 10) / 10;
      let pitchVarHz: number | null = null;
      if (aStats.pitchProxies.length >= 2) {
        const meanP = aStats.pitchProxies.reduce((s, v) => s + v, 0) / aStats.pitchProxies.length;
        pitchVarHz = Math.round(Math.sqrt(aStats.pitchProxies.reduce((s, v) => s + (v - meanP) ** 2, 0) / aStats.pitchProxies.length) * 10) / 10;
      }
      acousticMetricsPayload = {
        speaking_duration_seconds: speakingSec,
        spoken_word_count: spokenWordsRef.current > 0 ? spokenWordsRef.current : undefined,
        avg_volume_db: Math.round(meanDb * 10) / 10,
        volume_consistency_pct: consistencyPct,
        pitch_variation_hz: pitchVarHz,
        long_pause_count: aStats.longPauseCount,
        silence_ratio_pct: aStats.totalSamples > 0 ? Math.round(((aStats.totalSamples - aStats.speechSamples) / aStats.totalSamples) * 1000) / 10 : null,
      };
    }

    const visualMetricsPayload = hasLiveVideo
      ? {
          sample_count: vStats.qSamples,
          face_visible_pct: vStats.qSamples > 0 ? Math.round((vStats.qFaceVisible / vStats.qSamples) * 1000) / 10 : null,
          posture_stability_pct: vStats.qPostureSamples > 0 ? Math.round((vStats.qPostureSum / vStats.qPostureSamples) * 10) / 10 : null,
          multiple_faces_detected: vStats.qMultipleFaces,
          prolonged_offscreen_count: vStats.qProlongedOffscreen,
          downward_gaze_events: vStats.qDownwardGazeEvents,
          phone_detected_events: vStats.qPhoneDetectedEvents,
        }
      : null;

    await api.post(`/interviews/sessions/${sessionId}/answer`, {
      question_id: question.id,
      answer_text: answerText,
      duration_seconds: 120 - secondsLeft,
      audio_present: spokenAudioDetected,
      video_present: hasLiveVideo,
      eye_contact_pct: hasLiveVideo ? eyeContactPct : null,
      dominant_emotion: hasLiveVideo ? liveBodyLanguage : 'unavailable',
      hesitation_count: spokenAudioDetected ? liveFillerCount : 0,
      input_mode: resolvedInputMode,
      acoustic_metrics: acousticMetricsPayload,
      visual_metrics: visualMetricsPayload,
    });
  };

  const goToQuestion = (
    idx: number,
    questionsList = session?.questions || [],
    responsesList = session?.responses || []
  ) => {
    const clampedIdx = Math.max(0, Math.min(idx, Math.max(0, questionsList.length - 1)));
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    isUserTypingRef.current = false;
    sendTypingState(isVoicePausedRef.current);
    currentQuestionIndexRef.current = clampedIdx;
    setCurrentQuestionIndex(clampedIdx);
    setAnswerText(getSavedAnswerForQuestion(questionsList[clampedIdx], responsesList));
    setInterimTranscript('');
    setAiReply('');
    setSecondsLeft(120);
    resetQuestionTelemetry();
  };

  const handleSubmitAnswer = async () => {
    if (!session?.questions?.length) return;
    const currentQuestion = session.questions[currentQuestionIndex];
    if (!answerText.trim()) {
      toast.error('Please enter your response before proceeding.');
      return;
    }
    setIsSubmitting(true);
    try {
      await submitCurrentAnswer(currentQuestion);
      toast.success('Answer recorded!');
      const updated = await fetchSession(true);
      const questionsList = updated?.questions || session.questions;
      const responsesList = updated?.responses || session.responses || [];
      if (currentQuestionIndex < questionsList.length - 1) {
        goToQuestion(currentQuestionIndex + 1, questionsList, responsesList);
      } else {
        setAnswerText(getSavedAnswerForQuestion(questionsList[currentQuestionIndex], responsesList));
        setInterimTranscript('');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to submit response');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadRecording = async () => {
    try {
      if (recordedVideoUrl && recordedVideoUrl.startsWith('blob:') && !isReviewer) {
        const a = document.createElement('a');
        a.href = recordedVideoUrl;
        a.download = `smarthire-recording-session-${sessionId}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast.success('Camera recording downloaded!');
        return;
      }
      const { data } = await api.post<{ ticket: string }>(`/interviews/sessions/${sessionId}/recording-ticket`);
      const baseUrl = String(api.defaults.baseURL || '/api/v1').replace(/\/$/, '');
      const dlUrl = `${baseUrl}/interviews/sessions/${sessionId}/recording?ticket=${encodeURIComponent(data.ticket)}&download=1`;
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `smarthire-recording-session-${sessionId}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success('Camera recording download started!');
    } catch {
      toast.error('No camera recording available to download');
    }
  };

  const handleResumeFromLock = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      setIsFullscreen(Boolean(document.fullscreenElement));
      proctoringLockedRef.current = false;
      setProctoringLocked(false);
      setIsTimerRunning(true);
    } catch {
      toast.error('Please allow fullscreen mode in your browser to resume.');
    }
  };

  const handleCompleteInterview = async (forcedByProctoring = false) => {
    const activeQuestion = session?.questions?.[currentQuestionIndex];
    const activeQuestionAnswered = Boolean(
      activeQuestion && (session?.responses || []).some((r) => r.question_id === activeQuestion.id)
    );
    const hasUnsavedDraft = Boolean(activeQuestion && answerText.trim() && !activeQuestionAnswered);

    if (!forcedByProctoring && !session?.responses?.length && !hasUnsavedDraft) {
      toast.error('Please submit at least one answer before finishing the interview.');
      return;
    }
    isCompletingRef.current = true;
    setIsCompleting(true);
    try {
      if (hasUnsavedDraft && activeQuestion) {
        await submitCurrentAnswer(activeQuestion);
        setAnswerText('');
        resetQuestionTelemetry();
      }

      const vs = visualStatsRef.current;
      const screenFacingPct = vs.sessionSamples > 0 ? Math.round((vs.sessionScreenFacing / vs.sessionSamples) * 1000) / 10 : null;
      const faceVisiblePct = vs.sessionSamples > 0 ? Math.round((vs.sessionFaceVisible / vs.sessionSamples) * 1000) / 10 : null;
      const postureStabilityPct =
        vs.sessionPostureSamples > 0 ? Math.round((vs.sessionPostureSum / vs.sessionPostureSamples) * 10) / 10 : null;
      let bodyLanguageIndicator = liveBodyLanguage;
      const countEntries = Object.entries(vs.bodyLanguageCounts);
      if (countEntries.length > 0) {
        bodyLanguageIndicator = countEntries.sort((a, b) => b[1] - a[1])[0][0];
      }
      let observation = 'Insufficient visual data';
      if (vs.sessionSamples >= 4 && screenFacingPct !== null && faceVisiblePct !== null) {
        if (vs.sessionMultipleFaces > 0) observation = 'Multiple faces detected';
        else if (vs.sessionPhoneDetectedEvents > 0) observation = 'Mobile phone detected in frame';
        else if (faceVisiblePct < 60) observation = 'Face temporarily not visible';
        else if (vs.sessionDownwardGazeEvents >= 2) observation = 'Repeated downward gaze (possible phone/notes check)';
        else if (vs.sessionProlongedGaze >= 2) observation = 'Prolonged off-screen gaze';
        else if (screenFacingPct < 60) observation = 'Frequent gaze shifts';
        else observation = 'Poised and facing the screen';
      }

      await stopAndUploadVideoRecording();
      stopMediaDevices();
      const { data } = await api.post(`/interviews/sessions/${sessionId}/complete`, {
        proctoring_events: proctoringEventsRef.current,
        visual_attention_summary: {
          observation,
          screen_facing_pct: screenFacingPct,
          face_visible_pct: faceVisiblePct,
          posture_stability_pct: postureStabilityPct,
          body_language_indicator: bodyLanguageIndicator,
          downward_gaze_events: vs.sessionDownwardGazeEvents,
          phone_detected_events: vs.sessionPhoneDetectedEvents,
          face_missing_seconds: Math.round(vs.sessionFaceMissingSec * 10) / 10,
          prolonged_gaze_deviations: vs.sessionProlongedGaze,
          multiple_faces_events: vs.sessionMultipleFaces,
          tab_switch_count: vs.tabSwitchCount,
          paste_event_count: vs.pasteCount,
          fullscreen_exit_count: vs.fullscreenExitCount,
          tracking_confidence: vs.sessionSamples >= 20 ? 'High' : vs.sessionSamples >= 6 ? 'Moderate' : 'Insufficient data',
        },
      });
      setSession(data);
      setIsTimerRunning(false);
      proctoringLockedRef.current = false;
      setProctoringLocked(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
      toast.success(
        forcedByProctoring
          ? 'Interview ended due to proctoring policy violations.'
          : 'Interview assessment completed!'
      );
    } catch (err: any) {
      isCompletingRef.current = false;
      toast.error(err.response?.data?.detail || 'Failed to complete interview');
    } finally {
      setIsCompleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading interview session..." minHeight="min-h-[60vh]" />;

  if (!session) {
    return (
      <div className="card text-center py-16">
        <AlertCircle className="h-16 w-16 text-rose-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900">Session Not Found</h2>
        <p className="text-gray-500 mt-2">The interview session could not be located or you lack permissions.</p>
        <Link to="/candidate/interviews" className="btn-primary inline-flex items-center gap-2 mt-6">
          <ArrowLeft className="h-4 w-4" /> Back to Interviews
        </Link>
      </div>
    );
  }

  if (isReviewer) {
    return (
      <ReviewerInsightsView
        session={session}
        userRole={user?.role}
        recordedVideoUrl={recordedVideoUrl}
        isLoadingRecording={isLoadingRecording}
        recordingError={recordingError}
        onDownloadRecording={handleDownloadRecording}
      />
    );
  }

  const questions: InterviewQuestion[] = session.questions || [];
  const responses = session.responses || [];
  const currentQuestion = questions[currentQuestionIndex];
  const isQuestionAnswered = responses.some((r) => r.question_id === currentQuestion?.id);
  const answeredCount = responses.length;
  const progressPercent = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;
  const isConversationalMode =
    session.interview_type === 'hr' ||
    session.interview_type === 'behavioral' ||
    session.interview_type === 'comprehensive';

  return (
    <div className="space-y-6">
      <ProctoringLockModal
        open={!isReviewer && session.status === 'in_progress' && proctoringLocked}
        violationCount={violationCount}
        maxWarnings={maxWarnings}
        reason={proctoringLockReason}
        onResumeFullscreen={handleResumeFromLock}
      />

      {!isReviewer && session.status === 'in_progress' && violationCount > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
            <span>
              Proctoring Warning {violationCount} of {maxWarnings}: Do not slide workspaces, switch tabs, or exit fullscreen.
            </span>
          </div>
          <span className="badge-red text-[11px] flex-shrink-0">
            {Math.max(0, maxWarnings - violationCount)} remaining
          </span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            {session.status !== 'in_progress' && (
              <>
                <Link to="/candidate/interviews" className="text-xs text-gray-500 hover:text-brand-600 flex items-center gap-1 font-medium">
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to Interviews
                </Link>
                <span className="text-gray-300">•</span>
              </>
            )}
            <span className="badge-blue text-xs uppercase">{session.interview_type} Round</span>
            <span className="badge-gray text-xs uppercase">{session.difficulty} Level</span>
          </div>
          <h1 className="text-xl font-bold text-gray-900">{session.title}</h1>
        </div>

        <div className="flex items-center gap-3">
          {session.status === 'pending' && (
            <Link to={`/candidate/interviews/${sessionId}/check`} className="btn-primary flex items-center gap-2 shadow-sm">
              <ShieldCheck className="h-4 w-4" /> Go to System Check
            </Link>
          )}
          {session.status === 'in_progress' && (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isFullscreen ? 'Fullscreen Locked' : 'Fullscreen Required'}
              </span>
              <button
                onClick={() => handleCompleteInterview(false)}
                disabled={isCompleting}
                className="btn-secondary text-brand-700 bg-brand-50 border-brand-200 hover:bg-brand-100 flex items-center gap-2"
              >
                <CheckCircle className="h-4 w-4 text-brand-600" />
                {isCompleting ? 'Finalizing...' : 'Finish & View Rubrics'}
              </button>
            </>
          )}
          <div className="text-right pl-4 border-l border-gray-200">
            <StatusBadge status={session.status} className="text-xs inline-block" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <CameraTelemetryPanel
          sessionStatus={session.status}
          cameraActive={cameraActive}
          hasLiveVideo={hasLiveVideo}
          hasLiveAudio={hasLiveAudio}
          attachVideoRef={attachVideoRef}
          isRequestingPermission={isRequestingPermission}
          onRequestPermission={async () => {
            const s = await initMediaDevices(true);
            if (s) toast.success('Camera & microphone permission granted!');
          }}
          isVideoRecording={isVideoRecording}
          recordingSeconds={recordingSeconds}
          isUploadingRecording={isUploadingRecording}
          secondsLeft={secondsLeft}
          recordingError={recordingError}
          mediaError={mediaError}
          livekitConnected={livekitConnected}
          isRecordingAudio={isRecordingAudio}
          eyeContactPct={eyeContactPct}
          liveGazeDirection={liveGazeDirection}
          liveBodyLanguage={liveBodyLanguage}
          livePostureScore={livePostureScore}
          liveWpm={liveWpm}
          liveSpeakingSeconds={liveSpeakingSeconds}
          liveFaceCount={liveFaceCount}
          dominantEmotion={dominantEmotion}
          liveFillerCount={liveFillerCount}
          proctoringEventsCount={proctoringEvents.length}
          livePhoneDetected={livePhoneDetected}
        />

        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex justify-between items-center text-xs text-gray-600 mb-1.5 font-medium">
                <span>Question {currentQuestionIndex + 1} of {questions.length}</span>
                <span>{progressPercent}%</span>
              </div>
              <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-brand-600 h-full rounded-full transition-all duration-300" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-1">
              {questions.map((q, idx) => {
                const isAns = responses.some((r) => r.question_id === q.id);
                return (
                  <button
                    key={q.id}
                    onClick={() => goToQuestion(idx)}
                    className={`h-7 w-7 rounded-lg text-xs font-semibold flex items-center justify-center transition ${
                      currentQuestionIndex === idx
                        ? 'bg-brand-600 text-white'
                        : isAns
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {currentQuestion ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-5">
              <h2 className="text-lg font-bold text-gray-900 leading-snug">{currentQuestion.question}</h2>

              {currentQuestion.expected_keywords && currentQuestion.expected_keywords.length > 0 && (
                <div className="bg-brand-50 border border-brand-100 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
                    <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                    Key Concepts
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentQuestion.expected_keywords.map((kw, i) => (
                      <span key={i} className="bg-white/80 text-brand-800 text-xs px-2.5 py-0.5 rounded-md font-medium border border-brand-200">
                        {kw}
                      </span>
                    ))}
                  </div>
                  {currentQuestion.tips && <p className="text-xs text-brand-700 italic pt-1">Tip: {currentQuestion.tips}</p>}
                </div>
              )}

              {session.status === 'completed' ? (
                <CompletedSummaryCard
                  session={session}
                  recordedVideoUrl={recordedVideoUrl}
                  isLoadingRecording={isLoadingRecording}
                  recordingError={recordingError}
                  recordingSeconds={recordingSeconds}
                  isReattempting={isReattempting}
                  onDownloadRecording={handleDownloadRecording}
                  onReattempt={handleReattemptSession}
                />
              ) : (
                <QuestionAnswerPanel
                  sessionStatus={session.status}
                  interviewType={session.interview_type}
                  isConversational={isConversationalMode}
                  currentQuestion={currentQuestion}
                  isQuestionAnswered={isQuestionAnswered}
                  currentQuestionIndex={currentQuestionIndex}
                  totalQuestions={questions.length}
                  answerText={answerText}
                  interimTranscript={interimTranscript}
                  isSubmitting={isSubmitting}
                  isVoicePaused={isVoicePaused}
                  lastSpokenSegment={lastSpokenSegment}
                  currentInputMode={currentInputMode}
                  isRecordingAudio={isRecordingAudio}
                  isTranscribing={isTranscribing}
                  isAiReplying={isAiReplying}
                  audioPlaybackBlocked={audioPlaybackBlocked}
                  aiReply={aiReply}
                  onToggleVoicePause={() => {
                    const next = !isVoicePausedRef.current;
                    isVoicePausedRef.current = next;
                    setIsVoicePaused(next);
                    setInterimTranscript('');
                    sendTypingState(next || isUserTypingRef.current);
                  }}
                  onUndoLastPhrase={() => {
                    const seg = lastSpokenSegmentRef.current;
                    if (!seg) return;
                    setAnswerText((prev) => {
                      const idx = prev.lastIndexOf(seg);
                      if (idx === -1) return prev;
                      return (prev.slice(0, idx) + prev.slice(idx + seg.length)).replace(/\s{2,}/g, ' ').trim();
                    });
                    spokenCharsRef.current = Math.max(0, spokenCharsRef.current - seg.length);
                    spokenWordsRef.current = Math.max(0, spokenWordsRef.current - seg.split(/\s+/).filter(Boolean).length);
                    setSpokenWordsState(spokenWordsRef.current);
                    lastSpokenSegmentRef.current = '';
                    setLastSpokenSegment('');
                    updateInputModeBadge();
                  }}
                  onClearAnswer={() => {
                    setAnswerText('');
                    resetQuestionTelemetry();
                  }}
                  onAnswerChange={(nextVal) => {
                    lastTypedMsRef.current = Date.now();
                    if (!isUserTypingRef.current) {
                      isUserTypingRef.current = true;
                      setInterimTranscript('');
                      sendTypingState(true);
                    }
                    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                    typingTimeoutRef.current = setTimeout(() => {
                      isUserTypingRef.current = false;
                      sendTypingState(isVoicePausedRef.current);
                    }, 2500);

                    const added = nextVal.length - answerText.length;
                    if (!nextVal.trim()) {
                      spokenCharsRef.current = 0;
                      spokenWordsRef.current = 0;
                      setSpokenWordsState(0);
                      typedCharsRef.current = 0;
                      lastSpokenSegmentRef.current = '';
                      setLastSpokenSegment('');
                      updateInputModeBadge();
                    } else if (added > 0) {
                      typedCharsRef.current += added;
                      updateInputModeBadge();
                    }
                    setAnswerText(nextVal);
                  }}
                  onPasteCapture={() => {
                    if (session.status === 'in_progress') {
                      visualStatsRef.current.pasteCount += 1;
                      logProctoringEvent('clipboard_paste', 'Clipboard paste detected', 'Candidate pasted text into the response editor.');
                    }
                  }}
                  onEnableInterviewerAudio={async () => {
                    if (livekitRoomRef.current) {
                      await livekitRoomRef.current.startAudio().catch(() => { });
                      setAudioPlaybackBlocked(!livekitRoomRef.current.canPlaybackAudio);
                    }
                  }}
                  onPreviousQuestion={() => goToQuestion(currentQuestionIndex - 1)}
                  onSubmitAnswer={handleSubmitAnswer}
                  onSkipQuestion={() => goToQuestion(currentQuestionIndex + 1)}
                />
              )}
            </div>
          ) : (
            <div className="card text-center py-12">
              <HelpCircle className="h-12 w-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">No questions available for this session.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
