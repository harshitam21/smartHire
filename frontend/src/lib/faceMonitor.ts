import { FaceLandmarker, FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';

let landmarkerInstance: FaceLandmarker | null = null;
let initPromise: Promise<FaceLandmarker | null> | null = null;
let phoneDetectorInstance: ObjectDetector | null = null;
let phoneInitPromise: Promise<ObjectDetector | null> | null = null;
let lastFaceTimestamp = 0;
let lastPhoneTimestamp = 0;

function nextTimestamp(prev: number): number {
  const now = performance.now();
  return now > prev ? now : prev + 1;
}

const VISION_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const PHONE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';

export interface PhoneDetectionSample {
  phoneDetected: boolean;
  confidence: number;
  count: number;
}

export async function getPhoneDetector(): Promise<ObjectDetector | null> {
  if (phoneDetectorInstance) return phoneDetectorInstance;
  if (phoneInitPromise) return phoneInitPromise;

  phoneInitPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);
      try {
        phoneDetectorInstance = await ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: PHONE_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          scoreThreshold: 0.42,
          maxResults: 3,
          categoryAllowlist: ['cell phone'],
        });
      } catch {
        phoneDetectorInstance = await ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: PHONE_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          scoreThreshold: 0.42,
          maxResults: 3,
          categoryAllowlist: ['cell phone'],
        });
      }
      return phoneDetectorInstance;
    } catch (err) {
      console.warn('MediaPipe ObjectDetector initialization failed:', err);
      phoneInitPromise = null;
      return null;
    }
  })();

  return phoneInitPromise;
}

export function detectPhoneInFrame(
  detector: ObjectDetector,
  video: HTMLVideoElement
): PhoneDetectionSample | null {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  try {
    lastPhoneTimestamp = nextTimestamp(lastPhoneTimestamp);
    const result = detector.detectForVideo(video, lastPhoneTimestamp);
    const matches = (result?.detections ?? []).filter((det) =>
      (det.categories ?? []).some(
        (cat) => (cat.categoryName || '').toLowerCase() === 'cell phone' && (cat.score ?? 0) >= 0.42
      )
    );
    const maxScore = matches.reduce((best, det) => {
      const score = det.categories?.[0]?.score ?? 0;
      return score > best ? score : best;
    }, 0);

    return {
      phoneDetected: matches.length > 0,
      confidence: Math.round(maxScore * 100) / 100,
      count: matches.length,
    };
  } catch {
    return null;
  }
}

export async function getFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (landmarkerInstance) return landmarkerInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);
      try {
        landmarkerInstance = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU',
          },
          outputFaceBlendshapes: true,
          runningMode: 'VIDEO',
          numFaces: 3,
        });
      } catch {
        landmarkerInstance = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'CPU',
          },
          outputFaceBlendshapes: true,
          runningMode: 'VIDEO',
          numFaces: 3,
        });
      }
      return landmarkerInstance;
    } catch (err) {
      console.warn('MediaPipe FaceLandmarker failed to initialize:', err);
      initPromise = null;
      return null;
    }
  })();

  return initPromise;
}

export interface FaceAnalysisSample {
  faceDetected: boolean;
  faceCount: number;
  lookingAtCamera: boolean;
  gazeDirection: 'center' | 'left' | 'right' | 'up' | 'down' | 'no_face';
  emotion: 'confident' | 'focused' | 'neutral' | 'nervous' | 'no_face';
  postureScore: number;
  headTiltDeg: number;
  bodyLanguage:
    | 'Poised & Engaged'
    | 'Focused & Steady'
    | 'Calm / Neutral'
    | 'Tense / Hesitant'
    | 'Looking Down / Distracted'
    | 'Unsteady Posture'
    | 'No Face';
}

export function analyzeVideoFrame(
  landmarker: FaceLandmarker,
  video: HTMLVideoElement
): FaceAnalysisSample {
  if (video.readyState < 2 || video.videoWidth === 0) {
    return {
      faceDetected: false,
      faceCount: 0,
      lookingAtCamera: false,
      gazeDirection: 'no_face',
      emotion: 'no_face',
      postureScore: 0,
      headTiltDeg: 0,
      bodyLanguage: 'No Face',
    };
  }

  lastFaceTimestamp = nextTimestamp(lastFaceTimestamp);
  const result = landmarker.detectForVideo(video, lastFaceTimestamp);
  const faceCount = result.faceLandmarks ? result.faceLandmarks.length : 0;
  if (faceCount === 0) {
    return {
      faceDetected: false,
      faceCount: 0,
      lookingAtCamera: false,
      gazeDirection: 'no_face',
      emotion: 'no_face',
      postureScore: 0,
      headTiltDeg: 0,
      bodyLanguage: 'No Face',
    };
  }

  const landmarks = result.faceLandmarks[0];
  const blendshapes = result.faceBlendshapes?.[0]?.categories || [];
  const scoreMap: Record<string, number> = {};
  for (const c of blendshapes) {
    scoreMap[c.categoryName] = c.score;
  }

  const lookLeft = ((scoreMap['eyeLookOutLeft'] || 0) + (scoreMap['eyeLookInRight'] || 0)) / 2;
  const lookRight = ((scoreMap['eyeLookOutRight'] || 0) + (scoreMap['eyeLookInLeft'] || 0)) / 2;
  const lookUp = ((scoreMap['eyeLookUpLeft'] || 0) + (scoreMap['eyeLookUpRight'] || 0)) / 2;
  const lookDown = ((scoreMap['eyeLookDownLeft'] || 0) + (scoreMap['eyeLookDownRight'] || 0)) / 2;
  const eyeBlink = ((scoreMap['eyeBlinkLeft'] || 0) + (scoreMap['eyeBlinkRight'] || 0)) / 2;

  // 3D landmark posture, head yaw/pitch, and iris-center precision tracking
  const nose = landmarks[1];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  const leftEyeOuter = landmarks[33];
  const leftEyeInner = landmarks[133];
  const rightEyeInner = landmarks[362];
  const rightEyeOuter = landmarks[263];
  const leftIris = landmarks[468];
  const rightIris = landmarks[473];

  const eyeDx = rightEyeOuter && leftEyeOuter ? rightEyeOuter.x - leftEyeOuter.x : 1;
  const eyeDy = rightEyeOuter && leftEyeOuter ? rightEyeOuter.y - leftEyeOuter.y : 0;
  const headTiltDeg = Math.round(Math.abs((Math.atan2(eyeDy, eyeDx) * 180) / Math.PI) * 10) / 10;

  const faceHeight = chin && forehead ? Math.max(0.05, Math.abs(chin.y - forehead.y)) : 0.35;
  const faceWidth = rightEyeOuter && leftEyeOuter ? Math.max(0.05, Math.abs(rightEyeOuter.x - leftEyeOuter.x)) : 0.25;
  const eyeMidX = leftEyeOuter && rightEyeOuter ? (leftEyeOuter.x + rightEyeOuter.x) / 2 : 0.5;
  const eyeMidY = leftEyeOuter && rightEyeOuter ? (leftEyeOuter.y + rightEyeOuter.y) / 2 : 0.45;
  const noseDropRatio = nose ? (nose.y - eyeMidY) / faceHeight : 0.22;
  // Approximate head yaw from nose offset relative to eye midpoint (0 = facing camera)
  const yawOffset = nose ? (nose.x - eyeMidX) / faceWidth : 0;

  // Normalized iris position inside each eye socket (0.50 = dead center)
  let irisHorizOffset = 0;
  if (leftIris && leftEyeOuter && leftEyeInner && rightIris && rightEyeInner && rightEyeOuter) {
    const lSpan = Math.max(0.005, Math.abs(leftEyeInner.x - leftEyeOuter.x));
    const rSpan = Math.max(0.005, Math.abs(rightEyeOuter.x - rightEyeInner.x));
    const lRatio = (leftIris.x - Math.min(leftEyeOuter.x, leftEyeInner.x)) / lSpan;
    const rRatio = (rightIris.x - Math.min(rightEyeInner.x, rightEyeOuter.x)) / rSpan;
    irisHorizOffset = ((lRatio + rRatio) / 2) - 0.5;
  }

  const headCentered = nose ? nose.x > 0.20 && nose.x < 0.80 && nose.y > 0.14 && nose.y < 0.82 : true;
  const isBlinking = eyeBlink > 0.65;
  // Calibrated for typical top-of-laptop webcams: normal screen reading stays centered,
  // while phone/desk glances (deep pitch drop or strong downward eye gaze) trigger 'down'.
  const lookingDown = !isBlinking && (lookDown >= 0.46 || noseDropRatio > 0.35 || (nose ? nose.y >= 0.76 : false));
  const lookingUp = !isBlinking && (lookUp >= 0.50 || noseDropRatio < 0.11);
  const lookingLeft = !isBlinking && (lookLeft >= 0.42 || yawOffset < -0.26 || irisHorizOffset < -0.19);
  const lookingRight = !isBlinking && (lookRight >= 0.42 || yawOffset > 0.26 || irisHorizOffset > 0.19);
  const offscreenHorizontal = lookingLeft || lookingRight;
  const lookingAtCamera = headCentered && !offscreenHorizontal && !lookingDown && !lookingUp;

  let gazeDirection: FaceAnalysisSample['gazeDirection'] = 'center';
  if (!lookingAtCamera) {
    if (lookingDown) gazeDirection = 'down';
    else if (lookingUp) gazeDirection = 'up';
    else if (nose && nose.x <= 0.20) gazeDirection = 'left';
    else if (nose && nose.x >= 0.80) gazeDirection = 'right';
    else if (lookingLeft && !lookingRight) gazeDirection = 'left';
    else if (lookingRight && !lookingLeft) gazeDirection = 'right';
    else gazeDirection = Math.abs(yawOffset) > 0 && yawOffset < 0 ? 'left' : 'right';
  }

  // Expression & composure cues
  const smile = ((scoreMap['mouthSmileLeft'] || 0) + (scoreMap['mouthSmileRight'] || 0)) / 2;
  const browUp = scoreMap['browInnerUp'] || 0;
  const browDown = ((scoreMap['browDownLeft'] || 0) + (scoreMap['browDownRight'] || 0)) / 2;
  const eyeSquint = ((scoreMap['eyeSquintLeft'] || 0) + (scoreMap['eyeSquintRight'] || 0)) / 2;

  let emotion: FaceAnalysisSample['emotion'] = 'neutral';
  if (smile > 0.20) {
    emotion = 'confident';
  } else if (browUp > 0.30) {
    emotion = 'nervous';
  } else if (browDown > 0.18 || lookingAtCamera) {
    emotion = 'focused';
  }

  // Posture & body-language confidence score (0-100)
  let postureScore = 92;
  if (!headCentered) postureScore -= 25;
  if (headTiltDeg > 12) postureScore -= Math.min(25, (headTiltDeg - 12) * 2.0);
  else if (headTiltDeg > 7) postureScore -= 8;
  if (lookingDown) postureScore -= 22;
  else if (offscreenHorizontal) postureScore -= 20;
  if (browUp > 0.32) postureScore -= 12;
  if (smile > 0.20 || eyeSquint > 0.15) postureScore += 6;
  postureScore = Math.max(0, Math.min(100, Math.round(postureScore)));

  let bodyLanguage: FaceAnalysisSample['bodyLanguage'] = 'Calm / Neutral';
  if (lookingDown) bodyLanguage = 'Looking Down / Distracted';
  else if (!headCentered || headTiltDeg > 14) bodyLanguage = 'Unsteady Posture';
  else if (browUp > 0.30) bodyLanguage = 'Tense / Hesitant';
  else if (smile > 0.20 && lookingAtCamera) bodyLanguage = 'Poised & Engaged';
  else if (lookingAtCamera) bodyLanguage = 'Focused & Steady';

  return {
    faceDetected: true,
    faceCount,
    lookingAtCamera,
    gazeDirection,
    emotion,
    postureScore,
    headTiltDeg,
    bodyLanguage,
  };
}
