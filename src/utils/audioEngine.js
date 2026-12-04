// ============================================================================
// MOTEUR AUDIO GAME BOY DMG (WEB AUDIO API)
// ============================================================================

/**
 * Synthétise une onde rectangulaire (Pulse 12.5%, 25%, 50%) par série de Fourier.
 */
export const createPulseWave = (audioCtx, dutyCycle = 0.5) => {
  const harmonics = 64;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  real[0] = 0;
  imag[0] = 0;
  for (let n = 1; n < harmonics; n++) {
    imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * dutyCycle);
  }
  return audioCtx.createPeriodicWave(real, imag, { disableNormalization: false });
};

/**
 * Convertit un tableau de 32 échantillons 4-bit (0..15) en PeriodicWave via DFT.
 */
export const createCustomWaveFromSamples = (audioCtx, samples32) => {
  const N = 32;
  const real = new Float32Array(17);
  const imag = new Float32Array(17);

  for (let k = 1; k <= 16; k++) {
    let sumRe = 0;
    let sumIm = 0;
    for (let n = 0; n < N; n++) {
      const normalized = ((samples32[n] ?? 8) - 7.5) / 7.5;
      const angle = (2 * Math.PI * k * n) / N;
      sumRe += normalized * Math.cos(angle);
      sumIm -= normalized * Math.sin(angle);
    }
    real[k] = (2 / N) * sumRe;
    imag[k] = (2 / N) * sumIm;
  }

  return audioCtx.createPeriodicWave(real, imag);
};

/**
 * Joue une percussion synthétisée style Game Boy (Kick, Snare, Hi-Hat LFSR).
 */
export const playSynthDrum = (ctx, { drumType, drumPitch, pitchDrop, drumDecay, noiseMode }) => {
  if (!ctx) return;

  const now = ctx.currentTime;
  const duration = Math.max(0.05, (8 - drumDecay) * 0.08);

  if (drumType === 'kick' || drumType === 'snare') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';

    const startFreq = 440 * Math.pow(2, (drumPitch - 69) / 12);
    const endFreq = Math.max(28, 440 * Math.pow(2, (drumPitch - pitchDrop - 69) / 12));

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration * 0.7);

    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  if (drumType === 'snare' || drumType === 'hihat') {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    const stepHold = noiseMode === '7bit' ? 12 : 2;
    let holdVal = 0;
    for (let i = 0; i < bufferSize; i++) {
      if (i % stepHold === 0) {
        holdVal = Math.random() * 2 - 1;
      }
      data[i] = holdVal;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = drumType === 'hihat' ? 'highpass' : 'bandpass';
    filter.frequency.setValueAtTime(drumType === 'hihat' ? 5500 : 1800, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(drumType === 'snare' ? 0.3 : 0.25, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  }
};