import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

let landmarkerInstance: FaceLandmarker | null = null;
let initPromise: Promise<FaceLandmarker | null> | null = null;

export async function getFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (landmarkerInstance) return landmarkerInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );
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
      return landmarkerInstance;
    } catch (err) {
      console.warn('MediaPipe FaceLandmarker failed to initialize:', err);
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

  const result = landmarker.detectForVideo(video, performance.now());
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

  const lookLeft = Math.max(scoreMap['eyeLookOutLeft'] || 0, scoreMap['eyeLookInRight'] || 0);
  const lookRight = Math.max(scoreMap['eyeLookOutRight'] || 0, scoreMap['eyeLookInLeft'] || 0);
  const lookUp = (scoreMap['eyeLookUpLeft'] || 0) + (scoreMap['eyeLookUpRight'] || 0);
  const lookDown = (scoreMap['eyeLookDownLeft'] || 0) + (scoreMap['eyeLookDownRight'] || 0);
  const horizontalAway = lookLeft + lookRight;

  // 3D landmark posture & head pitch analysis
  const nose = landmarks[1];
  const forehead = landmarks[10];
  const chin = landmarks[152];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];

  const eyeDx = rightEye && leftEye ? rightEye.x - leftEye.x : 1;
  const eyeDy = rightEye && leftEye ? rightEye.y - leftEye.y : 0;
  const headTiltDeg = Math.round(Math.abs((Math.atan2(eyeDy, eyeDx) * 180) / Math.PI) * 10) / 10;

  const faceHeight = chin && forehead ? Math.max(0.05, Math.abs(chin.y - forehead.y)) : 0.35;
  const eyeMidY = leftEye && rightEye ? (leftEye.y + rightEye.y) / 2 : 0.45;
  const noseDropRatio = nose ? (nose.y - eyeMidY) / faceHeight : 0.22;

  const headCentered = nose ? nose.x > 0.24 && nose.x < 0.76 && nose.y > 0.16 && nose.y < 0.80 : true;
  const lookingDown = lookDown >= 0.68 || noseDropRatio > 0.32 || (nose ? nose.y >= 0.72 : false);
  const offscreenHorizontal = horizontalAway >= 0.90 || lookUp >= 0.90;
  const lookingAtCamera = headCentered && !offscreenHorizontal && !lookingDown;

  let gazeDirection: FaceAnalysisSample['gazeDirection'] = 'center';
  if (!lookingAtCamera) {
    if (lookingDown) gazeDirection = 'down';
    else if (nose && nose.x <= 0.24) gazeDirection = 'left';
    else if (nose && nose.x >= 0.76) gazeDirection = 'right';
    else if (lookLeft > lookRight && lookLeft > 0.42) gazeDirection = 'left';
    else if (lookRight > 0.42) gazeDirection = 'right';
    else if (lookUp >= 0.90) gazeDirection = 'up';
    else gazeDirection = 'right';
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
