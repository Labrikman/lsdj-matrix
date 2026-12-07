// ============================================================================
// SÉQUENCEUR AUDIO 4 CANAUX GAME BOY (LOOKAHEAD SCHEDULER @ 59.7275 HZ)
// ============================================================================

import { CHANNELS } from './songModel';
import {
  playSynthDrum,
  createPulseWave,
  createCustomWaveFromSamples
} from './audioEngine';

const DMG_TICK_HZ = 59.7275; // Fréquence V-Blank matérielle Game Boy DMG-01

const pulseWaveCache = new WeakMap();
const customWaveCache = new WeakMap();

function getCachedPulseWave(ctx, duty) {
  let map = pulseWaveCache.get(ctx);
  if (!map) {
    map = new Map();
    pulseWaveCache.set(ctx, map);
  }
  const key = Number(duty).toFixed(4);
  if (!map.has(key)) {
    map.set(key, createPulseWave(ctx, duty));
  }
  return map.get(key);
}

function getCachedCustomWave(ctx, samples) {
  const safe = Array.isArray(samples) ? samples.slice(0, 32) : [];
  const sig = safe.join(',');
  let map = customWaveCache.get(ctx);
  if (!map) {
    map = new Map();
    customWaveCache.set(ctx, map);
  }
  if (!map.has(sig)) {
    map.set(sig, createCustomWaveFromSamples(ctx, safe));
  }
  return map.get(sig);
}

/**
 * Déclenche une note sur un canal Game Boy précis à l'instant exact `time` (Web Audio Clock).
 */
export const scheduleChannelStep = ({
  ctx,
  channel,
  stepData,
  time,
  stepDurationSec,
  tableRows,
  waveSamples,
  destination
}) => {
  if (!ctx || !stepData || stepData.note === null || stepData.note === undefined) return;

  const outNode = destination || ctx.destination;
  const baseFreq = 440 * Math.pow(2, (stepData.note - 69) / 12);
  const inst = stepData.inst ?? (channel === 'WAV' ? 2 : channel === 'NOI' ? 3 : 1);

  let effectiveDuration = stepDurationSec * 0.92;
  if (stepData.cmd === 'K') {
    const killTicks = parseInt(stepData.val, 16) || 1;
    effectiveDuration = Math.max(0.02, Math.min(effectiveDuration, killTicks / DMG_TICK_HZ));
  }

  if (channel === 'NOI' || inst === 3) {
    let drumType = 'hihat';
    let pitchDrop = 0;
    let drumDecay = 6;
    let noiseMode = '7bit';

    if (stepData.note <= 49) {
      drumType = 'kick';
      pitchDrop = 28;
      drumDecay = 4;
      noiseMode = '15bit';
    } else if (stepData.note <= 58) {
      drumType = 'snare';
      pitchDrop = 14;
      drumDecay = 3;
      noiseMode = '15bit';
    }

    playSynthDrum(ctx, {
      drumType,
      drumPitch: stepData.note,
      pitchDrop,
      drumDecay,
      noiseMode,
      time,
      destination: outNode
    });
    return;
  }

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  if (channel === 'WAV' || inst === 2) {
    osc.setPeriodicWave(getCachedCustomWave(ctx, waveSamples));
    gain.gain.setValueAtTime(0.24, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + effectiveDuration);
  } else {
    const duty = inst === 0 ? 0.5 : 0.25;
    osc.setPeriodicWave(getCachedPulseWave(ctx, duty));
    gain.gain.setValueAtTime(0.14, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + effectiveDuration);
  }

  osc.frequency.setValueAtTime(baseFreq, time);

  if ((inst === 0 || stepData.cmd === 'A') && Array.isArray(tableRows) && tableRows.length > 0) {
    const activeRows = tableRows.filter((r) => r.active);
    if (activeRows.length > 0) {
      const tickSec = 1 / DMG_TICK_HZ;
      const totalTicks = Math.max(1, Math.floor(effectiveDuration / tickSec));
      for (let t = 0; t < totalTicks; t++) {
        const tblRow = activeRows[t % activeRows.length];
        const semi = tblRow.semitone || 0;
        const arpFreq = 440 * Math.pow(2, (stepData.note + semi - 69) / 12);
        osc.frequency.setValueAtTime(arpFreq, time + t * tickSec);
      }
    }
  }

  if (stepData.cmd === 'P') {
    const pByte = parseInt(stepData.val, 16) || 0;
    if (pByte > 0) {
      const signed = pByte <= 0x7f ? pByte : pByte - 256;
      const targetFreq = Math.max(27.5, baseFreq * Math.pow(2, signed / 24));
      osc.frequency.exponentialRampToValueAtTime(targetFreq, time + effectiveDuration);
    }
  }

  osc.connect(gain);
  gain.connect(outNode);
  osc.start(time);
  osc.stop(time + effectiveDuration + 0.01);
};

/**
 * Contrôleur de lecture Lookahead haute précision pour le Song Tracker LSDJ.
 */
export class LsdjTrackerPlayer {
  constructor({ ensureAudio, getState, onPositionChange, onStop }) {
    this.ensureAudio = ensureAudio;
    this.getState = getState;
    this.onPositionChange = onPositionChange;
    this.onStop = onStop;

    this.isRunning = false;
    this.mode = 'song'; // 'song' ou 'chain'
    this.timerId = null;

    this.songRow = 0;
    this.chainRow = 0;
    this.phraseStep = 0;
    this.nextNoteTime = 0;
  }

  start({ mode = 'song', startSongRow = 0, startChainRow = 0 } = {}) {
    const ctx = this.ensureAudio();
    if (!ctx) return;

    this.stop(false);
    this.isRunning = true;
    this.mode = mode;
    this.songRow = startSongRow;
    this.chainRow = startChainRow;
    this.phraseStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.03;

    const lookaheadMs = 20;
    const scheduleAheadSec = 0.08;

    const scheduler = () => {
      if (!this.isRunning) return;
      const state = this.getState();

      while (this.nextNoteTime < ctx.currentTime + scheduleAheadSec) {
        this.scheduleCurrentTick(ctx, state, this.nextNoteTime);
        this.advanceCursor(state);
      }
    };

    scheduler();
    this.timerId = setInterval(scheduler, lookaheadMs);
  }

  stop(notify = true) {
    this.isRunning = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (notify && this.onStop) {
      this.onStop();
    }
  }

  updateLiveParams({ song, tableSteps, groove, bpm, waveSamples, mutedChannels, selectedChain }) {
    if (song) this.song = song;
    if (tableSteps) this.tableSteps = tableSteps;
    if (groove && groove.length > 0) this.groove = groove;
    if (bpm) this.bpm = bpm;
    if (waveSamples) this.waveSamples = waveSamples;
    if (mutedChannels) this.mutedChannels = mutedChannels;
    if (typeof selectedChain === 'number') this.selectedChain = selectedChain;
  }

  getStepDurationSec(bpm, grooveEven, grooveOdd, stepIdx) {
    const ticksForStep = stepIdx % 2 === 0 ? grooveEven : grooveOdd;
    // Standard LSDJ : 24 ticks par beat (4 steps de 6 ticks)
    const ticksPerSecond = (bpm * 24) / 60;
    return ticksForStep / ticksPerSecond;
  }

  scheduleCurrentTick(ctx, state, time) {
    const {
      songData,
      bpm,
      grooveEven,
      grooveOdd,
      tableRows,
      waveSamples,
      mutedChannels,
      soloChannel
    } = state;

    const currentSongRowObj = songData?.songRows?.[this.songRow] || songData?.songRows?.[0];
    if (!currentSongRowObj) return;

    const stepDurationSec = this.getStepDurationSec(bpm, grooveEven, grooveOdd, this.phraseStep);

    // Notification UI synchronisée
    const snapPos = {
      songRow: this.songRow,
      chainRow: this.chainRow,
      phraseStep: this.phraseStep
    };
    setTimeout(() => {
      if (this.isRunning && this.onPositionChange) {
        this.onPositionChange(snapPos);
      }
    }, Math.max(0, (time - ctx.currentTime) * 1000));

    CHANNELS.forEach((ch) => {
      if (soloChannel && soloChannel !== ch) return;
      if (!soloChannel && mutedChannels?.[ch]) return;

      const chainId = currentSongRowObj[ch];
      if (chainId === null || chainId === undefined) return;

      const chainArr = songData?.chains?.[chainId];
      if (!chainArr) return;

      const phraseId = chainArr[this.chainRow];
      if (phraseId === null || phraseId === undefined) return;

      const phraseArr = songData?.phrases?.[phraseId];
      if (!phraseArr) return;

      const stepData = phraseArr[this.phraseStep];
      if (stepData && stepData.note !== null && stepData.note !== undefined) {
        scheduleChannelStep({
          ctx,
          channel: ch,
          stepData,
          time,
          stepDurationSec,
          tableRows,
          waveSamples,
          destination: state.getMasterBus ? state.getMasterBus(ctx) : undefined
        });
      }
    });

    this.nextNoteTime += stepDurationSec;
  }

  advanceCursor(state) {
    const { songData } = state;
    const rowsLen = Math.max(1, songData?.songRows?.length || 1);
    this.phraseStep += 1;

    if (this.phraseStep >= 16) {
      this.phraseStep = 0;
      this.chainRow += 1;

      const currentRowObj = songData?.songRows?.[this.songRow] || songData?.songRows?.[0];
      let maxChainLen = 1;
      if (currentRowObj && songData?.chains) {
        CHANNELS.forEach((ch) => {
          const cid = currentRowObj[ch];
          if (cid !== null && cid !== undefined && songData.chains[cid]) {
            const arr = songData.chains[cid];
            for (let i = 15; i >= 0; i--) {
              if (arr[i] !== null && arr[i] !== undefined) {
                maxChainLen = Math.max(maxChainLen, i + 1);
                break;
              }
            }
          }
        });
      }

      if (this.chainRow >= maxChainLen) {
        this.chainRow = 0;
        if (this.mode === 'song') {
          this.songRow = (this.songRow + 1) % rowsLen;
        }
      }
    }
  }
}

/**
 * Compatibilité avec le séquenceur global utilisé par App.jsx.
 */
export class TrackerEngine extends LsdjTrackerPlayer {
  constructor({ onStep, onStop } = {}) {
    let ctx = null;

    const ensureAudio = () => {
      if (!ctx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;
        ctx = new AudioContextClass();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    };

    super({
      ensureAudio,
      getState: () => this.compatState,
      onPositionChange: onStep,
      onStop
    });

    this.compatState = {
      songData: null,
      bpm: 120,
      grooveEven: 6,
      grooveOdd: 6,
      tableRows: [],
      waveSamples: [],
      mutedChannels: { PU1: false, PU2: false, WAV: false, NOI: false },
      soloChannel: null,
      selectedChain: 0
    };
  }

  updateLiveParams(params = {}) {
    const groove = Array.isArray(params.groove) ? params.groove : [6, 6];
    this.compatState = {
      songData: params.song || this.compatState.songData,
      bpm: params.bpm || this.compatState.bpm,
      grooveEven: groove[0] || 6,
      grooveOdd: groove[1] || groove[0] || 6,
      tableRows: params.tableSteps || this.compatState.tableRows,
      waveSamples: params.waveSamples || this.compatState.waveSamples,
      mutedChannels: params.mutedChannels || this.compatState.mutedChannels,
      soloChannel: null,
      selectedChain: params.selectedChain ?? this.compatState.selectedChain
    };
  }

  start(params = {}) {
    this.updateLiveParams(params);
    super.start({
      mode: params.mode || 'song',
      startSongRow: 0,
      startChainRow: 0
    });
  }
}