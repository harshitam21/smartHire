export interface FilteredMediaResult {
  stream: MediaStream;
  cleanup: () => void;
}

/**
 * Applies a lightweight real-time Web Audio DSP noise-suppression chain
 * (95 Hz high-pass rumble cut, 7.6 kHz hiss low-pass, and gentle voice compression)
 * on top of the browser's hardware AEC/NS/AGC constraints.
 */
export function createNoiseSuppressedStream(rawStream: MediaStream): FilteredMediaResult {
  const audioTracks = rawStream.getAudioTracks();
  if (audioTracks.length === 0 || typeof AudioContext === 'undefined') {
    return {
      stream: rawStream,
      cleanup: () => {
        rawStream.getTracks().forEach((t) => t.stop());
      },
    };
  }

  let audioCtx: AudioContext | null = null;
  try {
    audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const source = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));

    // Cut low-frequency fan, AC, and desk rumble (< 95 Hz)
    const highpass = audioCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 95;
    highpass.Q.value = 0.707;

    // Attenuate high-frequency static/hiss above speech intelligibility band (> 7.6 kHz)
    const lowpass = audioCtx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 7600;
    lowpass.Q.value = 0.707;

    // Gentle voice leveling & peak protection
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -28;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.0;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;

    const destination = audioCtx.createMediaStreamDestination();

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(compressor);
    compressor.connect(destination);

    const processedAudioTracks = destination.stream.getAudioTracks();
    const combinedTracks = [...rawStream.getVideoTracks(), ...processedAudioTracks];
    const filteredStream = new MediaStream(combinedTracks);

    return {
      stream: filteredStream,
      cleanup: () => {
        filteredStream.getTracks().forEach((t) => t.stop());
        rawStream.getTracks().forEach((t) => t.stop());
        if (audioCtx && audioCtx.state !== 'closed') {
          audioCtx.close().catch(() => {});
        }
      },
    };
  } catch {
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
    return {
      stream: rawStream,
      cleanup: () => {
        rawStream.getTracks().forEach((t) => t.stop());
      },
    };
  }
}
