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
        numFaces: 1,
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
  lookingAtCamera: boolean;
  emotion: 'confident' | 'focused' | 'neutral' | 'nervous' | 'no_face';
}

export function analyzeVideoFrame(
  landmarker: FaceLandmarker,
  video: HTMLVideoElement
): FaceAnalysisSample {
  if (video.readyState < 2 || video.videoWidth === 0) {
    return { faceDetected: false, lookingAtCamera: false, emotion: 'no_face' };
  }

  const result = landmarker.detectForVideo(video, performance.now());
  if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
    return { faceDetected: false, lookingAtCamera: false, emotion: 'no_face' };
  }

  const blendshapes = result.faceBlendshapes?.[0]?.categories || [];
  const scoreMap: Record<string, number> = {};
  for (const c of blendshapes) {
    scoreMap[c.categoryName] = c.score;
  }

  // Eye contact: check gaze deviation blendshapes + head centering via nose tip (landmark 1)
  const lookAway =
    (scoreMap['eyeLookOutLeft'] || 0) +
    (scoreMap['eyeLookOutRight'] || 0) +
    (scoreMap['eyeLookUpLeft'] || 0) +
    (scoreMap['eyeLookUpRight'] || 0) +
    (scoreMap['eyeLookDownLeft'] || 0) +
    (scoreMap['eyeLookDownRight'] || 0);

  const nose = result.faceLandmarks[0][1];
  const headCentered = nose ? nose.x > 0.25 && nose.x < 0.75 && nose.y > 0.2 && nose.y < 0.8 : true;
  const lookingAtCamera = headCentered && lookAway < 1.35;

  // Emotion classification from facial blendshapes
  const smile = ((scoreMap['mouthSmileLeft'] || 0) + (scoreMap['mouthSmileRight'] || 0)) / 2;
  const browUp = scoreMap['browInnerUp'] || 0;
  const browDown = ((scoreMap['browDownLeft'] || 0) + (scoreMap['browDownRight'] || 0)) / 2;

  let emotion: FaceAnalysisSample['emotion'] = 'neutral';
  if (smile > 0.25) {
    emotion = 'confident';
  } else if (browUp > 0.35) {
    emotion = 'nervous';
  } else if (browDown > 0.2 || lookingAtCamera) {
    emotion = 'focused';
  }

  return { faceDetected: true, lookingAtCamera, emotion };
}
