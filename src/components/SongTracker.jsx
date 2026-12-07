import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Square,
  Plus,
  Trash2,
  Copy,
  ClipboardPaste,
  ArrowUp,
  ArrowDown,
  Music,
  Volume2,
  VolumeX,
  Layers,
  ListMusic,
  Sliders,
  Download,
  Upload,
  HardDrive,
  Clock,
  Sparkles,
  RotateCcw,
  Shuffle,
  Wand2
} from 'lucide-react';
import { toHex } from '../utils/musicMath';
import { usePerformanceMapper } from '../hooks/usePerformanceMapper';
import PerformanceMappingGrid from './PerformanceMappingGrid';
import {
  CHANNELS,
  INSTRUMENTS,
  formatMidiNote,
  createEmptyPhrase,
  createEmptyChain,
  clonePhrase,
  transposePhraseData,
  findNextAvailableId,
  createInitialSong
} from '../utils/songModel';
import { LsdjTrackerPlayer, scheduleChannelStep } from '../utils/trackerEngine';
import {
  createLsdsngBinary,
  createLsdjSavBinary,
  downloadBinaryFile
} from '../utils/lsdjBinary';

const KEYBOARD_NOTE_MAP = {
  w: 0, z: 0, s: 1, x: 2, d: 3, c: 4, v: 5, g: 6, b: 7, h: 8, n: 9, j: 10, m: 11, ',': 12,
  a: 12, q: 12, '2': 13, é: 13, e: 14, '3': 15, '"': 15, r: 16, t: 17, '5': 18, '(': 18, y: 19, '6': 20, '-': 20, u: 21, '7': 22, è: 22, i: 23, o: 24
};

const GROOVE_PRESETS = [
  { label: '6/6 Droit', even: 6, odd: 6 },
  { label: '7/5 Swing', even: 7, odd: 5 },
  { label: '8/4 Shuffle', even: 8, odd: 4 },
  { label: '3/3 DnB', even: 3, odd: 3 }
];


function normalizeSong(raw) {
  const base = createInitialSong();
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...base,
    ...src,
    songRows: Array.isArray(src.songRows) && src.songRows.length > 0 ? src.songRows : base.songRows,
    chains: src.chains && typeof src.chains === 'object' ? src.chains : base.chains,
    phrases: src.phrases && typeof src.phrases === 'object' ? src.phrases : base.phrases
  };
}

export default function SongTracker({
  ensureAudio,
  songData,
  setSongData,
  song,
  setSong,
  bpm: bpmProp,
  setBpm: setBpmProp,
  groove,
  setGroove,
  grooveEven: grooveEvenProp,
  setGrooveEven: setGrooveEvenProp,
  grooveOdd: grooveOddProp,
  setGrooveOdd: setGrooveOddProp,
  tableRows,
  tableSteps,
  setTableSteps,
  waveSamples,
  setWaveSamples
}) {
  // --- Fallbacks locaux si certaines props ne sont pas fournies par App.jsx ---
  const [localSong, setLocalSong] = useState(() => createInitialSong());
  const [localBpm, setLocalBpm] = useState(120);
  const [localGroove, setLocalGroove] = useState([6, 6]);
  const fallbackAudioCtxRef = useRef(null);
  const fileInputRef = useRef(null);
  const vuBarRefs = useRef({
    PU1: null,
    PU2: null,
    WAV: null,
    NOI: null,
  });
  const safeEnsureAudio = useCallback(() => {
    if (typeof ensureAudio === 'function') return ensureAudio();
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!fallbackAudioCtxRef.current || fallbackAudioCtxRef.current.state === 'closed') {
      fallbackAudioCtxRef.current = new AudioCtx();
    }
    if (fallbackAudioCtxRef.current.state === 'suspended') {
      fallbackAudioCtxRef.current.resume().catch(() => {});
    }
    return fallbackAudioCtxRef.current;
  }, [ensureAudio]);

  const effectiveSong = useMemo(
    () => normalizeSong(songData ?? song ?? localSong),
    [songData, song, localSong]
  );

  const updateSong = useCallback(
    (updater) => {
      const targetSetter =
        typeof setSongData === 'function'
          ? setSongData
          : typeof setSong === 'function'
            ? setSong
            : setLocalSong;

      targetSetter((prev) => {
        const current = normalizeSong(prev ?? songData ?? song ?? localSong);
        const next = typeof updater === 'function' ? updater(current) : updater;
        return normalizeSong(next);
      });
    },
    [setSongData, setSong, songData, song, localSong]
  );

  const bpm = typeof bpmProp === 'number' ? bpmProp : localBpm;
  const updateBpm = useCallback(
    (nextVal) => {
      const clamped = Math.max(40, Math.min(255, Number(nextVal) || 120));
      if (typeof setBpmProp === 'function') setBpmProp(clamped);
      else setLocalBpm(clamped);
    },
    [setBpmProp]
  );

  const grooveEven =
    typeof grooveEvenProp === 'number'
      ? grooveEvenProp
      : Array.isArray(groove)
        ? (groove[0] ?? 6)
        : localGroove[0];

  const grooveOdd =
    typeof grooveOddProp === 'number'
      ? grooveOddProp
      : Array.isArray(groove)
        ? (groove[1] ?? 6)
        : localGroove[1];

  const updateGroovePair = useCallback(
    (nextEven, nextOdd) => {
      const e = Math.max(1, Math.min(15, Number(nextEven) || 6));
      const o = Math.max(1, Math.min(15, Number(nextOdd) || 6));
      if (typeof setGrooveEvenProp === 'function') setGrooveEvenProp(e);
      if (typeof setGrooveOddProp === 'function') setGrooveOddProp(o);
      if (typeof setGroove === 'function') setGroove([e, o]);
      setLocalGroove([e, o]);
    },
    [setGrooveEvenProp, setGrooveOddProp, setGroove]
  );

  const effectiveTableRows = Array.isArray(tableRows)
    ? tableRows
    : Array.isArray(tableSteps)
      ? tableSteps
      : [];

  const effectiveWaveSamples = Array.isArray(waveSamples)
    ? waveSamples
    : Array.from({ length: 32 }, (_, i) => Math.round(7.5 + 7.5 * Math.sin((i / 32) * Math.PI * 2)));

  // --- États de l'éditeur ---
  const [selectedSongRow, setSelectedSongRow] = useState(0);
  const [selectedChannel, setSelectedChannel] = useState('PU1');
  const [selectedChainRow, setSelectedChainRow] = useState(0);
  const [selectedStep, setSelectedStep] = useState(0);

  const [inputOctave, setInputOctave] = useState(4);
  const [activeInstrument, setActiveInstrument] = useState(0);
  const [clipboardPhrase, setClipboardPhrase] = useState(null);
  const [projectName, setProjectName] = useState('MATRIX01');
  const [statusBanner, setStatusBanner] = useState('');

  const [masterVol, setMasterVol] = useState(0.85);   // 0.0 -> 1.5
  const [masterGain, setMasterGain] = useState(1.0); // 0.5 -> 2.5
  const [delayMix, setDelayMix] = useState(0.15);   // 0.0 -> 0.8
  const [reverbMix, setReverbMix] = useState(0.15); // 0.0 -> 0.8
  const [lfoRate, setLfoRate] = useState(2.0);      // 0.0 -> 12.0 Hz (0 = off)

  const fxParamsRef = useRef({
    vol: 0.85,
    gain: 1.0,
    delay: 0.15,
    reverb: 0.15,
    lfo: 2.0,
  });

  fxParamsRef.current = {
    vol: masterVol,
    gain: masterGain,
    delay: delayMix,
    reverb: reverbMix,
    lfo: lfoRate,
  };
  const [mutedChannels, setMutedChannels] = useState({ PU1: false, PU2: false, WAV: false, NOI: false });
  const [soloChannel, setSoloChannel] = useState(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playMode, setPlayMode] = useState('song');
  const [playPos, setPlayPos] = useState({ songRow: -1, chainRow: -1, phraseStep: -1 });
  const [vuLevels, setVuLevels] = useState({ PU1: 0, PU2: 0, WAV: 0, NOI: 0 });

  const notify = (msg) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 3500);
  };

    // --- Bus Audio Master (VOL, GAIN, DLY, REV, LFO) ---
  const masterBusMapRef = useRef(new WeakMap());

  const getMasterBus = useCallback((ctx) => {
    if (!ctx) return null;
    let bus = masterBusMapRef.current.get(ctx);
    if (!bus) {
      const inputNode = ctx.createGain();
      const driveNode = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i * 2) / 256 - 1;
        curve[i] = Math.tanh(x * 1.4);
      }
      driveNode.curve = curve;

      // Delay
      const delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.22;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.35;
      const delayWet = ctx.createGain();
      delayNode.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayNode.connect(delayWet);

      // Reverb
      const convolver = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 0.9);
      const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
        }
      }
      convolver.buffer = impulse;
      const reverbWet = ctx.createGain();
      convolver.connect(reverbWet);

      // LFO
      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.value = 2.0;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0;
      const masterGainNode = ctx.createGain();

      lfoOsc.connect(lfoDepth);
      lfoDepth.connect(masterGainNode.gain);
      lfoOsc.start();

      inputNode.connect(driveNode);
      driveNode.connect(masterGainNode);
      driveNode.connect(delayNode);
      driveNode.connect(convolver);

      delayWet.connect(masterGainNode);
      reverbWet.connect(masterGainNode);
      masterGainNode.connect(ctx.destination);

      bus = {
        inputNode,
        delayWet,
        reverbWet,
        lfoOsc,
        lfoDepth,
        masterGainNode,
      };
      masterBusMapRef.current.set(ctx, bus);
    }

    const p = fxParamsRef.current;
    const now = ctx.currentTime;
    const targetVol = Math.max(0, Math.min(1.5, p.vol * p.gain));
    bus.masterGainNode.gain.setTargetAtTime(targetVol, now, 0.015);
    bus.delayWet.gain.setTargetAtTime(p.delay, now, 0.02);
    bus.reverbWet.gain.setTargetAtTime(p.reverb, now, 0.02);

    if (p.lfo > 0.05) {
      bus.lfoOsc.frequency.setTargetAtTime(p.lfo, now, 0.02);
      bus.lfoDepth.gain.setTargetAtTime(Math.min(0.25, targetVol * 0.35), now, 0.02);
    } else {
      bus.lfoDepth.gain.setTargetAtTime(0, now, 0.02);
    }

    return bus.inputNode;
  }, []);

// --- Référence fraîche pour le scheduler audio ---
  const latestStateRef = useRef({});
  latestStateRef.current = {
    songData: effectiveSong,
    bpm,
    grooveEven,
    grooveOdd,
    tableRows: effectiveTableRows,
    waveSamples: effectiveWaveSamples,
    mutedChannels,
    soloChannel,
    getMasterBus
  };

  const playerRef = useRef(null);

  useEffect(() => {
    playerRef.current = new LsdjTrackerPlayer({
      ensureAudio: safeEnsureAudio,
      getState: () => latestStateRef.current,
      onPositionChange: (pos) => {
        setPlayPos((prev) =>
          prev.songRow === pos.songRow &&
          prev.chainRow === pos.chainRow &&
          prev.phraseStep === pos.phraseStep
            ? prev
            : pos
        );

        const currentSong = latestStateRef.current.songData;
        const rowObj = currentSong?.songRows?.[pos.songRow];
        CHANNELS.forEach((ch) => {
          const el = vuBarRefs.current[ch];
          if (!el) return;
          const isMuted = latestStateRef.current.soloChannel
            ? latestStateRef.current.soloChannel !== ch
            : latestStateRef.current.mutedChannels?.[ch];
          const cid = rowObj?.[ch];
          const pid = cid !== null && cid !== undefined ? currentSong?.chains?.[cid]?.[pos.chainRow] : null;
          const step = pid !== null && pid !== undefined ? currentSong?.phrases?.[pid]?.[pos.phraseStep] : null;
          const active = !isMuted && step && step.note !== null && step.note !== undefined;
          el.style.width = active ? '100%' : '0%';
        });
      },
      onStop: () => {
        setIsPlaying(false);
        setPlayPos({ songRow: -1, chainRow: -1, phraseStep: -1 });
        setVuLevels({ PU1: 0, PU2: 0, WAV: 0, NOI: 0 });
      }
    });

    return () => {
      if (playerRef.current) playerRef.current.stop(false);
    };
  }, [safeEnsureAudio]);

  const selectChannelAndAutoInst = (ch) => {
    setSelectedChannel(ch);
    if (ch === 'PU1') setActiveInstrument(0);
    else if (ch === 'PU2') setActiveInstrument(1);
    else if (ch === 'WAV') setActiveInstrument(2);
    else if (ch === 'NOI') setActiveInstrument(3);
  };

  // --- Sélections actives ---
  const safeSelectedSongRow = Math.min(selectedSongRow, Math.max(0, effectiveSong.songRows.length - 1));

  const activeChainId = useMemo(() => {
    const row = effectiveSong.songRows[safeSelectedSongRow];
    return row ? row[selectedChannel] : null;
  }, [effectiveSong.songRows, safeSelectedSongRow, selectedChannel]);

  const activeChain = useMemo(() => {
    if (activeChainId === null || activeChainId === undefined) return null;
    return effectiveSong.chains[activeChainId] || null;
  }, [effectiveSong.chains, activeChainId]);

  const activePhraseId = useMemo(() => {
    if (!activeChain) return null;
    return activeChain[selectedChainRow];
  }, [activeChain, selectedChainRow]);

  const activePhrase = useMemo(() => {
    if (activePhraseId === null || activePhraseId === undefined) return null;
    return effectiveSong.phrases[activePhraseId] || null;
  }, [effectiveSong.phrases, activePhraseId]);

  // --- Transport ---
  const handlePlay = (mode) => {
    setPlayMode(mode);
    setIsPlaying(true);
    playerRef.current?.start({
      mode,
      startSongRow: safeSelectedSongRow,
      startChainRow: mode === 'chain' ? selectedChainRow : 0
    });
  };

  const handleStop = () => {
    playerRef.current?.stop(true);
  };

  useEffect(() => {
    const ctx = safeEnsureAudio();
    if (ctx && ctx.state !== 'closed') {
      getMasterBus(ctx);
    }
  }, [masterVol, masterGain, delayMix, reverbMix, lfoRate, safeEnsureAudio, getMasterBus]);

  const previewStepAudio = useCallback(
    (stepObj) => {
      const ctx = safeEnsureAudio();
      if (!ctx || !stepObj || stepObj.note === null || stepObj.note === undefined) return;
      scheduleChannelStep({
        ctx,
        channel: selectedChannel,
        stepData: stepObj,
        time: ctx.currentTime,
        stepDurationSec: 0.18,
        tableRows: effectiveTableRows,
        waveSamples: effectiveWaveSamples,
        destination: getMasterBus(ctx)
      });
    },
    [safeEnsureAudio, selectedChannel, effectiveTableRows, effectiveWaveSamples, getMasterBus]
  );

  // --- IMPORT / EXPORT DIRECT DANS LE SÉQUENCEUR ---
  const handleExportJson = () => {
    const payload = {
      format: 'lsdj-matrix-project',
      version: 1,
      exportedAt: new Date().toISOString(),
      name: projectName,
      bpm,
      groove: [grooveEven, grooveOdd],
      song: effectiveSong,
      tableSteps: effectiveTableRows,
      waveSamples: effectiveWaveSamples
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectName || 'MATRIX01').toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Projet "${projectName}.json" exporté !`);
  };

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const importedSong = normalizeSong(parsed.song ?? parsed.songData ?? parsed);
      updateSong(importedSong);

      if (typeof parsed.bpm === 'number') updateBpm(parsed.bpm);
      if (Array.isArray(parsed.groove) && parsed.groove.length >= 2) {
        updateGroovePair(parsed.groove[0], parsed.groove[1]);
      } else if (typeof parsed.grooveEven === 'number' || typeof parsed.grooveOdd === 'number') {
        updateGroovePair(parsed.grooveEven ?? 6, parsed.grooveOdd ?? 6);
      }
      if (Array.isArray(parsed.tableSteps) && typeof setTableSteps === 'function') {
        setTableSteps(parsed.tableSteps);
      }
      if (Array.isArray(parsed.waveSamples) && typeof setWaveSamples === 'function') {
        setWaveSamples(parsed.waveSamples);
      }
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        setProjectName(parsed.name.trim().toUpperCase().slice(0, 8));
      }

      setSelectedSongRow(0);
      setSelectedChainRow(0);
      setSelectedStep(0);
      notify(`Projet "${file.name}" importé avec succès !`);
    } catch (err) {
      notify('Erreur : fichier JSON invalide ou corrompu.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportLsdsng = () => {
    const clean = (projectName || 'MATRIX01').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 8) || 'MATRIX01';
    const pkg = createLsdsngBinary(clean, {
      bpm,
      grooveEven,
      grooveOdd,
      tableRows: effectiveTableRows,
      waveSamples: effectiveWaveSamples,
      songData: effectiveSong
    });
    downloadBinaryFile(pkg.bytes, `${clean}.lsdsng`);
    notify(`Export ${clean}.lsdsng (${pkg.bytes.length} octets) téléchargé !`);
  };

  const handleExportSav = () => {
    const clean = (projectName || 'MATRIX01').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 8) || 'MATRIX01';
    const pkg = createLsdjSavBinary(clean, {
      bpm,
      grooveEven,
      grooveOdd,
      tableRows: effectiveTableRows,
      waveSamples: effectiveWaveSamples,
      songData: effectiveSong
    });
    downloadBinaryFile(pkg.bytes, `${clean}.sav`);
    notify(`Sauvegarde SRAM ${clean}.sav (128 Ko) téléchargée !`);
  };

  const handleResetProject = () => {
    updateSong(createInitialSong());
    updateGroovePair(6, 6);
    updateBpm(140);
    setSelectedSongRow(0);
    setSelectedChainRow(0);
    setSelectedStep(0);
    notify('Morceau de démonstration réinitialisé.');
  };

  // --- Actions Song Grid ---
  const setSongCellChain = (rowIdx, ch, newChainId) => {
    updateSong((prev) => {
      const nextRows = prev.songRows.map((r, idx) =>
        idx === rowIdx ? { ...r, [ch]: newChainId } : r
      );
      const nextChains = { ...prev.chains };
      const nextPhrases = { ...prev.phrases };

      if (newChainId !== null && !nextChains[newChainId]) {
        const c = createEmptyChain();
        const newPId = findNextAvailableId(nextPhrases, 64);
        c[0] = newPId;
        nextChains[newChainId] = c;
        nextPhrases[newPId] = createEmptyPhrase();
      }

      return { ...prev, songRows: nextRows, chains: nextChains, phrases: nextPhrases };
    });
  };

  const createNewChainInCell = (rowIdx, ch) => {
    const nextCId = findNextAvailableId(effectiveSong.chains, 32);
    setSongCellChain(rowIdx, ch, nextCId);
    setSelectedSongRow(rowIdx);
    selectChannelAndAutoInst(ch);
    setSelectedChainRow(0);
  };

  const addSongRow = () => {
    updateSong((prev) => ({
      ...prev,
      songRows: [...prev.songRows, { PU1: null, PU2: null, WAV: null, NOI: null }]
    }));
    setSelectedSongRow(effectiveSong.songRows.length);
  };

  const duplicateSongRow = () => {
    const current = effectiveSong.songRows[safeSelectedSongRow];
    if (!current) return;
    updateSong((prev) => {
      const copy = [...prev.songRows];
      copy.splice(safeSelectedSongRow + 1, 0, { ...current });
      return { ...prev, songRows: copy };
    });
    setSelectedSongRow(safeSelectedSongRow + 1);
  };

  const moveSongRow = (dir) => {
    const targetIdx = safeSelectedSongRow + dir;
    if (targetIdx < 0 || targetIdx >= effectiveSong.songRows.length) return;
    updateSong((prev) => {
      const copy = [...prev.songRows];
      const [moved] = copy.splice(safeSelectedSongRow, 1);
      copy.splice(targetIdx, 0, moved);
      return { ...prev, songRows: copy };
    });
    setSelectedSongRow(targetIdx);
  };

  const removeSongRow = (idx) => {
    if (effectiveSong.songRows.length <= 1) return;
    updateSong((prev) => ({
      ...prev,
      songRows: prev.songRows.filter((_, i) => i !== idx)
    }));
    setSelectedSongRow(Math.max(0, idx - 1));
  };

  // --- Actions Chain Editor ---
  const setChainSlotPhrase = (slotIdx, newPhraseId) => {
    if (activeChainId === null || activeChainId === undefined) return;
    updateSong((prev) => {
      const currChain = prev.chains[activeChainId] || createEmptyChain();
      const updatedChain = currChain.map((p, i) => (i === slotIdx ? newPhraseId : p));
      const nextPhrases = { ...prev.phrases };
      if (newPhraseId !== null && !nextPhrases[newPhraseId]) {
        nextPhrases[newPhraseId] = createEmptyPhrase();
      }
      return {
        ...prev,
        chains: { ...prev.chains, [activeChainId]: updatedChain },
        phrases: nextPhrases
      };
    });
  };

  const createNewPhraseInChainSlot = (slotIdx) => {
    if (activeChainId === null || activeChainId === undefined) return;
    const nextPId = findNextAvailableId(effectiveSong.phrases, 64);
    setChainSlotPhrase(slotIdx, nextPId);
    setSelectedChainRow(slotIdx);
  };

  // --- Actions Phrase Editor ---
  const updatePhraseStep = useCallback(
    (stepIdx, patch, shouldPreview = false) => {
      if (activePhraseId === null || activePhraseId === undefined) return;
      updateSong((prev) => {
        const basePhrase = prev.phrases[activePhraseId] || createEmptyPhrase();
        const updatedPhrase = basePhrase.map((row, idx) =>
          idx === stepIdx ? { ...row, ...patch } : row
        );
        if (shouldPreview) {
          previewStepAudio(updatedPhrase[stepIdx]);
        }
        return {
          ...prev,
          phrases: { ...prev.phrases, [activePhraseId]: updatedPhrase }
        };
      });
    },
    [activePhraseId, updateSong, previewStepAudio]
  );

  const handleQuickFillPhrase = (stepInterval) => {
    if (activePhraseId === null || activePhraseId === undefined) return;
    const defaultNote = selectedChannel === 'WAV' ? 36 : selectedChannel === 'NOI' ? 48 : 60;
    updateSong((prev) => {
      const basePhrase = prev.phrases[activePhraseId] || createEmptyPhrase();
      const filled = basePhrase.map((row, idx) =>
        idx % stepInterval === 0
          ? { ...row, note: row.note ?? defaultNote, inst: row.inst ?? activeInstrument }
          : row
      );
      return {
        ...prev,
        phrases: { ...prev.phrases, [activePhraseId]: filled }
      };
    });
  };

  const handleRandomizePhrase = (density = 0.65) => {
    if (activePhraseId === null || activePhraseId === undefined) return;

    const melodicOffsets = [0, 2, 3, 5, 7, 10, 12, 14, 15];
    const drumMidiPool = [36, 48, 55, 68, 76]; // Kick, Snare, Hat mid, Hat high
    const baseMidi = Math.max(24, Math.min(84, (inputOctave + 1) * 12));

    updateSong((prev) => {
      const basePhrase = prev.phrases[activePhraseId] || createEmptyPhrase();
      const randomized = basePhrase.map((row, idx) => {
        // Garde le step 00 actif en priorité pour une accroche claire
        const keepNote = idx === 0 || Math.random() < density;
        if (!keepNote) {
          return { ...row, note: null, inst: null, cmd: '', val: '00' };
        }

        if (selectedChannel === 'NOI') {
          const midi = drumMidiPool[Math.floor(Math.random() * drumMidiPool.length)];
          return {
            ...row,
            note: midi,
            inst: 3,
          };
        }

        const offset = melodicOffsets[Math.floor(Math.random() * melodicOffsets.length)];
        const midi = Math.max(24, Math.min(95, baseMidi + offset));
        const inst = selectedChannel === 'WAV' ? 2 : activeInstrument;

        return {
          ...row,
          note: midi,
          inst,
        };
      });

      // Pré-écoute la première note générée si l'audio est prêt
      const firstActive = randomized.find((s) => s.note !== null && s.note !== undefined);
      if (firstActive) {
        previewStepAudio(firstActive);
      }

      return {
        ...prev,
        phrases: { ...prev.phrases, [activePhraseId]: randomized },
      };
    });
  };

  const handleStructuredRandomPhrase = () => {
  if (activePhraseId === null || activePhraseId === undefined) return;

  const baseMidi = Math.max(24, Math.min(84, (inputOctave + 1) * 12));

  updateSong((prev) => {
    const basePhrase = prev.phrases[activePhraseId] || createEmptyPhrase();
    let structured = [];
    if (selectedChannel === 'NOI') {
      // Valeurs MIDI : 36 = Kick, 52 = Snare, 72 = Closed Hat, 66 = Open Hat, 45 = Tom/Perc
      const K = 36;
      const S = 52;
      const H = 72;
      const O = 66;
      const T = 45;
      const _ = null;

      // 1. Six cellules rythmiques de base pour les temps 1 et 2 (steps 00..07)
      const firstHalfTemplates = [
        [K, H, H, H, S, H, O, H],       // 1. Four-on-the-floor + offbeat open hat
        [K, _, H, K, S, _, H, _],       // 2. Breakbeat classique
        [K, _, H, _, S, _, H, K],       // 3. DnB / Two-step
        [K, H, O, H, S, H, K, H],       // 4. Electro / Chiptune punchy
        [K, K, H, _, S, _, O, H],       // 5. Double kick attaque
        [K, _, O, _, S, H, _, T],       // 6. Syncopé tribal / tom
      ];

      // 2. Six cellules pour la seconde moitié (steps 08..0F) avec résolution
      const secondHalfTemplates = [
        [K, H, K, H, S, H, O, S],       // 1. Relance double kick + snare finale
        [_, K, K, H, S, _, O, H],       // 2. Syncope breakbeat
        [_, K, H, _, S, _, H, O],       // 3. DnB roulant
        [K, H, H, T, S, T, O, H],       // 4. Fill de toms
        [K, _, H, K, S, K, S, O],       // 5. Roulement caisse claire fin de mesure
        [K, O, K, O, S, H, S, S],       // 6. Climax énergique
      ];

      // 3. Quatre motifs de Hi-Hat superposables sur les silences
      const hatOverlays = [
        [_, _, _, _, _, _, _, _],       // Aucun ajout (aéré)
        [_, H, _, H, _, H, _, H],       // Croches régulières
        [_, H, H, H, _, H, H, H],       // Doubles croches serrées
        [_, _, O, _, _, _, O, _],       // Contretemps ouverts
      ];

      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

      const part1 = [...pick(firstHalfTemplates)];
      const part2 = [...pick(secondHalfTemplates)];
      const overlay1 = pick(hatOverlays);
      const overlay2 = pick(hatOverlays);

      // Fusion des overlays sur les cases vides (_)
      const merged = [...part1, ...part2].map((note, idx) => {
        if (note !== null) return note;
        const ov = idx < 8 ? overlay1[idx] : overlay2[idx - 8];
        return ov ?? null;
      });

      // 4. Micro-variations aléatoires (ghost notes & fills de fin de phrase)
      if (Math.random() < 0.45 && merged[14] === null) merged[14] = S; // Ghost snare avant le dernier temps
      if (Math.random() < 0.4 && merged[15] === H) merged[15] = O;   // Ouverture hi-hat sur le dernier step
      if (Math.random() < 0.3 && merged[10] === H) merged[10] = K;   // Kick syncopé supplémentaire

      structured = basePhrase.map((row, idx) => {
        const note = merged[idx] ?? null;
        if (note === null) {
          return { ...row, note: null, inst: null, cmd: '', val: '00' };
        }

        // Commande Kxx automatique sur les Open Hats (66) pour un effet choke réaliste
        const isOpenHat = note === O;
        // Pitch drop Pxx sur les Toms (45) pour un son de tom rétro Game Boy
        const isTom = note === T;

        return {
          ...row,
          note,
          inst: 3,
          cmd: isOpenHat ? 'K' : isTom ? 'P' : '',
          val: isOpenHat ? '03' : isTom ? 'E8' : '00',
        };
      });
    } else if (selectedChannel === 'WAV') {
      // Basse structurée en motif ABAC (4 blocs de 4 steps)
      const bassIntervals = [0, 0, 12, 7, 10, 5, 3];
      const pickBass = () => bassIntervals[Math.floor(Math.random() * bassIntervals.length)];
      const barA = [0, null, 12, pickBass()];
      const barB = [pickBass(), null, 7, pickBass()];
      const barC = [10, 7, 5, 3];
      const pattern = [...barA, ...barB, ...barA, ...barC];

      structured = basePhrase.map((row, idx) => {
        const semi = pattern[idx];
        if (semi === null || semi === undefined) {
          return { ...row, note: null, inst: null, cmd: '', val: '00' };
        }
        return {
          ...row,
          note: Math.max(24, Math.min(72, baseMidi - 12 + semi)),
          inst: 2,
          cmd: '',
          val: '00',
        };
      });
    } else {
      // Mélodie structurée Appel (A) / Réponse (B) en mineure pentatonique
      const penta = [0, 3, 5, 7, 10, 12, 15];
      const pickNote = () => penta[Math.floor(Math.random() * penta.length)];

      // Motif A (steps 0..3) répété en 8..11 avec légère variation
      const motifA = [0, pickNote(), pickNote(), null];
      const motifB = [pickNote(), pickNote(), 7, 5];
      const motifC = [pickNote(), 3, 0, null];
      const pattern = [
        ...motifA,
        ...motifB,
        motifA[0],
        motifA[1],
        pickNote(),
        motifA[3],
        ...motifC,
      ];

      structured = basePhrase.map((row, idx) => {
        const semi = pattern[idx];
        if (semi === null || semi === undefined) {
          return { ...row, note: null, inst: null, cmd: '', val: '00' };
        }
        return {
          ...row,
          note: Math.max(24, Math.min(95, baseMidi + semi)),
          inst: activeInstrument,
          cmd: '',
          val: '00',
        };
      });
    }

    const firstActive = structured.find((s) => s.note !== null && s.note !== undefined);
    if (firstActive) {
      previewStepAudio(firstActive);
    }

    return {
      ...prev,
      phrases: { ...prev.phrases, [activePhraseId]: structured },
    };
  });
};

  const handleTransposeActivePhrase = (delta) => {
    if (activePhraseId === null || activePhraseId === undefined || !activePhrase) return;
    updateSong((prev) => ({
      ...prev,
      phrases: {
        ...prev.phrases,
        [activePhraseId]: transposePhraseData(activePhrase, delta)
      }
    }));
  };

  const handleClearActivePhrase = () => {
    if (activePhraseId === null || activePhraseId === undefined) return;
    updateSong((prev) => ({
      ...prev,
      phrases: {
        ...prev.phrases,
        [activePhraseId]: createEmptyPhrase()
      }
    }));
  };

  const handlePastePhrase = () => {
    if (activePhraseId === null || activePhraseId === undefined || !clipboardPhrase) return;
    updateSong((prev) => ({
      ...prev,
      phrases: {
        ...prev.phrases,
        [activePhraseId]: clonePhrase(clipboardPhrase)
      }
    }));
  };

  const handlePhraseKeyDown = (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (activePhraseId === null || activePhraseId === undefined) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedStep((s) => (s + 1) % 16);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedStep((s) => (s + 15) % 16);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      updatePhraseStep(selectedStep, { note: null, inst: null, cmd: '', val: '00' });
      setSelectedStep((s) => (s + 1) % 16);
      return;
    }

    const lower = e.key.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(KEYBOARD_NOTE_MAP, lower)) {
      e.preventDefault();
      const semi = KEYBOARD_NOTE_MAP[lower];
      const midi = Math.max(24, Math.min(95, (inputOctave + 1) * 12 + semi));
      updatePhraseStep(selectedStep, { note: midi, inst: activeInstrument }, true);
      setSelectedStep((s) => (s + 1) % 16);
    }
  };

  const toggleMute = (ch) => {
    setMutedChannels((prev) => ({ ...prev, [ch]: !prev[ch] }));
  };

  const toggleSolo = (ch) => {
    setSoloChannel((prev) => (prev === ch ? null : ch));
  };

  const handleTriggerMappedSlot = useCallback(
    (slot) => {
      if (slot.type === 'note') {
        const ctx = safeEnsureAudio();
        if (!ctx) return;
        scheduleChannelStep({
          ctx,
          channel: slot.channel,
          stepData: { note: slot.note, inst: slot.inst, cmd: '', val: '00' },
          time: ctx.currentTime,
          stepDurationSec: 0.22,
          tableRows: effectiveTableRows,
          waveSamples: effectiveWaveSamples,
          destination: getMasterBus(ctx)
        });
      } else if (slot.type === 'mute') {
        setMutedChannels((prev) => ({ ...prev, [slot.channel]: !prev[slot.channel] }));
      } else if (slot.type === 'songRow') {
        const targetRow = Math.min(slot.songRow || 0, effectiveSong.songRows.length - 1);
        setSelectedSongRow(targetRow);
        if (playerRef.current?.isRunning) {
          playerRef.current.songRow = targetRow;
          playerRef.current.chainRow = 0;
          playerRef.current.phraseStep = 0;
        }
      } else if (slot.type === 'togglePlay') {
        if (isPlaying) {
          playerRef.current?.stop(true);
        } else {
          setPlayMode('song');
          setIsPlaying(true);
          playerRef.current?.start({
            mode: 'song',
            startSongRow: safeSelectedSongRow,
            startChainRow: 0,
          });
        }
      }
    },
    [
      safeEnsureAudio,
      effectiveTableRows,
      effectiveWaveSamples,
      effectiveSong.songRows.length,
      isPlaying,
      safeSelectedSongRow,
    ]
  );

  const mapper = usePerformanceMapper({ onTriggerSlot: handleTriggerMappedSlot });
  const swingRatio = ((grooveEven / (grooveEven + grooveOdd)) * 100).toFixed(0);

  return (
    <div className="space-y-5">
      {/* EN-TÊTE & BARRE DE TRANSPORT + IMPORT / EXPORT */}
      <div className="bg-[#020703] border border-[#00FF41]/40 rounded-lg p-4 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#00FF41]/25 pb-4">
          <div>
            <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
              <Music className="w-5 h-5" />
              SONG TRACKER 4-CH // SÉQUENCEUR LSDJ
            </h2>
            <p className="text-xs text-[#00FF41]/70 mt-1">
              Séquenceur temps réel <code className="text-[#00FF41]">PU1 • PU2 • WAV • NOI</code> avec Groove dynamique et import/export direct.
            </p>
          </div>

          {/* Barre Import / Export rapide */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={8}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value.toUpperCase())}
              title="Nom du slot chanson (8 caractères max)"
              className="w-24 bg-black border border-[#00FF41]/60 rounded px-2 py-1.5 text-xs font-bold text-[#00FF41] uppercase tracking-wider focus:outline-none focus:border-[#00FF41]"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded text-xs font-bold bg-black border border-[#00FF41]/60 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-1.5 cursor-pointer"
              title="Importer un projet JSON"
            >
              <Upload className="w-3.5 h-3.5" />
              IMPORT JSON
            </button>

            <button
              onClick={handleExportJson}
              className="px-2.5 py-1.5 rounded text-xs font-bold bg-black border border-[#00FF41]/60 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-1.5 cursor-pointer"
              title="Sauvegarder le projet complet en JSON"
            >
              <Download className="w-3.5 h-3.5" />
              EXPORT JSON
            </button>

            <button
              onClick={handleExportLsdsng}
              className="px-2.5 py-1.5 rounded text-xs font-bold bg-[#00FF41]/15 border border-[#00FF41] text-[#00FF41] hover:bg-[#00FF41] hover:text-black flex items-center gap-1.5 cursor-pointer"
              title="Exporter au format natif LSDJ .lsdsng"
            >
              <Download className="w-3.5 h-3.5" />
              .LSDSNG
            </button>

            <button
              onClick={handleExportSav}
              className="px-2.5 py-1.5 rounded text-xs font-bold bg-[#00FF41] text-black hover:bg-[#66FF8C] flex items-center gap-1.5 cursor-pointer"
              title="Exporter une sauvegarde SRAM 128 Ko (.sav)"
            >
              <HardDrive className="w-3.5 h-3.5" />
              .SAV
            </button>

            <button
              onClick={handleResetProject}
              className="p-1.5 rounded text-xs border border-[#00FF41]/30 text-[#00FF41]/70 hover:text-[#00FF41] hover:border-[#00FF41] cursor-pointer"
              title="Réinitialiser le morceau"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {statusBanner && (
          <div className="px-3 py-1.5 rounded bg-[#00FF41]/20 border border-[#00FF41] text-xs font-bold text-[#B8FFCA]">
            {statusBanner}
          </div>
        )}
        {/* Transport + BPM + Groove intégré + Octave */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handlePlay('song')}
              className={`px-3.5 py-2 rounded font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                isPlaying && playMode === 'song'
                  ? 'bg-[#00FF41] text-black border-[#00FF41] shadow-[0_0_15px_rgba(0,255,65,0.5)]'
                  : 'bg-[#00FF41]/15 border-[#00FF41] text-[#00FF41] hover:bg-[#00FF41] hover:text-black'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              PLAY SONG
            </button>

            <button
              onClick={() => handlePlay('chain')}
              className={`px-3 py-2 rounded font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                isPlaying && playMode === 'chain'
                  ? 'bg-[#00FF41] text-black border-[#00FF41] shadow-[0_0_15px_rgba(0,255,65,0.5)]'
                  : 'bg-black/80 border-[#00FF41]/60 text-[#00FF41] hover:border-[#00FF41]'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              LOOP CHAIN
            </button>

            <button
              onClick={handleStop}
              className="px-3 py-2 rounded font-bold text-xs bg-red-950/80 border border-red-500 text-red-400 hover:bg-red-900/60 flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              STOP
            </button>

            <div className="flex items-center gap-1.5 bg-black/80 border border-[#00FF41]/40 rounded px-2.5 py-1.5 text-xs">
              <span className="text-[#00FF41]/70">BPM:</span>
              <input
                type="number"
                min="40"
                max="255"
                value={bpm}
                onChange={(e) => updateBpm(e.target.value)}
                className="w-12 bg-transparent font-bold text-[#00FF41] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 bg-black/80 border border-[#00FF41]/40 rounded px-2.5 py-1.5 text-xs">
              <span className="text-[#00FF41]/70">OCT:</span>
              {[2, 3, 4, 5, 6].map((oct) => (
                <button
                  key={oct}
                  onClick={() => setInputOctave(oct)}
                  className={`w-5 h-5 rounded text-[11px] font-bold cursor-pointer ${
                    inputOctave === oct
                      ? 'bg-[#00FF41] text-black'
                      : 'text-[#00FF41]/70 hover:text-[#00FF41]'
                  }`}
                >
                  {oct}
                </button>
              ))}
            </div>
            {/* 5 CONTRÔLEURS : VOLUME, GAIN, DELAY, REVERB, LFO */}
            <div className="flex flex-wrap items-center gap-2 bg-black/80 border border-[#00FF41]/40 rounded px-2.5 py-1.5 text-xs">
              <label className="flex items-center gap-1" title="Volume général">
                <span className="text-[#00FF41]/70">VOL:</span>
                <input
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={masterVol}
                  onChange={(e) => setMasterVol(Number(e.target.value))}
                  className="w-14 accent-[#00FF41] cursor-pointer"
                />
                <span className="font-bold text-[#00FF41] w-8 text-right">
                  {Math.round(masterVol * 100)}%
                </span>
              </label>

              <label className="flex items-center gap-1 border-l border-[#00FF41]/25 pl-2" title="Drive / Gain">
                <span className="text-[#00FF41]/70">GAIN:</span>
                <input
                  type="range"
                  min="0.5"
                  max="2.5"
                  step="0.1"
                  value={masterGain}
                  onChange={(e) => setMasterGain(Number(e.target.value))}
                  className="w-14 accent-[#00FF41] cursor-pointer"
                />
                <span className="font-bold text-[#00FF41] w-8 text-right">
                  {masterGain.toFixed(1)}x
                </span>
              </label>

              <label className="flex items-center gap-1 border-l border-[#00FF41]/25 pl-2" title="Niveau Delay">
                <span className="text-[#00FF41]/70">DLY:</span>
                <input
                  type="range"
                  min="0"
                  max="0.8"
                  step="0.05"
                  value={delayMix}
                  onChange={(e) => setDelayMix(Number(e.target.value))}
                  className="w-14 accent-[#00FF41] cursor-pointer"
                />
                <span className="font-bold text-[#00FF41] w-8 text-right">
                  {Math.round(delayMix * 100)}%
                </span>
              </label>

              <label className="flex items-center gap-1 border-l border-[#00FF41]/25 pl-2" title="Niveau Reverb">
                <span className="text-[#00FF41]/70">REV:</span>
                <input
                  type="range"
                  min="0"
                  max="0.8"
                  step="0.05"
                  value={reverbMix}
                  onChange={(e) => setReverbMix(Number(e.target.value))}
                  className="w-14 accent-[#00FF41] cursor-pointer"
                />
                <span className="font-bold text-[#00FF41] w-8 text-right">
                  {Math.round(reverbMix * 100)}%
                </span>
              </label>

              <label className="flex items-center gap-1 border-l border-[#00FF41]/25 pl-2" title="Fréquence LFO (Hz, 0 = désactivé)">
                <span className="text-[#00FF41]/70">LFO:</span>
                <input
                  type="range"
                  min="0"
                  max="12"
                  step="0.5"
                  value={lfoRate}
                  onChange={(e) => setLfoRate(Number(e.target.value))}
                  className="w-14 accent-[#00FF41] cursor-pointer"
                />
                <span className="font-bold text-[#00FF41] w-9 text-right">
                  {lfoRate > 0 ? `${lfoRate}Hz` : 'OFF'}
                </span>
              </label>
            </div>
          </div>

          {/* Contrôle Groove Live */}
          <div className="flex flex-wrap items-center gap-2 bg-black/80 border border-[#00FF41]/40 rounded px-3 py-1.5 text-xs">
            <span className="flex items-center gap-1 font-bold text-[#00FF41]">
              <Clock className="w-3.5 h-3.5" />
              GROOVE:
            </span>
            <input
              type="number"
              min="1"
              max="15"
              value={grooveEven}
              onChange={(e) => updateGroovePair(e.target.value, grooveOdd)}
              title="Ticks sur steps pairs (00, 02...)"
              className="w-9 bg-[#020804] border border-[#00FF41]/50 rounded px-1 py-0.5 text-center font-bold text-[#00FF41]"
            />
            <span className="text-[#00FF41]/60">/</span>
            <input
              type="number"
              min="1"
              max="15"
              value={grooveOdd}
              onChange={(e) => updateGroovePair(grooveEven, e.target.value)}
              title="Ticks sur steps impairs (01, 03...)"
              className="w-9 bg-[#020804] border border-[#00FF41]/50 rounded px-1 py-0.5 text-center font-bold text-[#00FF41]"
            />
            <span className="text-[11px] text-[#00FF41]/70">({swingRatio}%)</span>

            <div className="flex items-center gap-1 pl-1 border-l border-[#00FF41]/30">
              {GROOVE_PRESETS.map((gp) => (
                <button
                  key={gp.label}
                  onClick={() => updateGroovePair(gp.even, gp.odd)}
                  className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                    grooveEven === gp.even && grooveOdd === gp.odd
                      ? 'bg-[#00FF41] text-black font-bold border-[#00FF41]'
                      : 'border-[#00FF41]/35 text-[#00FF41]/80 hover:border-[#00FF41]'
                  }`}
                >
                  {gp.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* BARRE MIXEUR 4 CANAUX + VU-MÈTRES */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CHANNELS.map((ch) => {
          const isSelected = selectedChannel === ch;
          const isMuted = soloChannel ? soloChannel !== ch : mutedChannels[ch];
          const vu = vuLevels[ch] || 0;
          return (
            <div
              key={ch}
              onClick={() => selectChannelAndAutoInst(ch)}
              className={`p-3 rounded-lg border transition-all cursor-pointer flex flex-col gap-2 ${
                isSelected
                  ? 'bg-[#00FF41]/15 border-[#00FF41] shadow-[0_0_12px_rgba(0,255,65,0.2)]'
                  : 'bg-black/75 border-[#00FF41]/30 hover:border-[#00FF41]/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold tracking-wider text-[#00FF41]">{ch}</div>
                  <div className="text-[10px] text-[#00FF41]/60">
                    {ch === 'PU1' && 'Pulse + Sweep'}
                    {ch === 'PU2' && 'Pulse Lead/Pad'}
                    {ch === 'WAV' && '4-Bit Custom'}
                    {ch === 'NOI' && 'LFSR Drums'}
                  </div>
                </div>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => toggleMute(ch)}
                    title="Mute Canal"
                    className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                      isMuted
                        ? 'bg-red-950 border-red-500 text-red-400'
                        : 'bg-black border-[#00FF41]/40 text-[#00FF41]'
                    }`}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => toggleSolo(ch)}
                    title="Solo Canal"
                    className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                      soloChannel === ch
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-black border-[#00FF41]/40 text-[#00FF41]/70 hover:text-[#00FF41]'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>

              {/* Barre VU-mètre */}
              <div className="h-1.5 w-full bg-[#00FF41]/10 rounded-full overflow-hidden">
                <div
                  ref={(el) => {
                    vuBarRefs.current[ch] = el;
                  }}
                  className="h-full bg-[#00FF41] transition-[width] duration-75"
                  style={{ width: '0%' }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* GRILLE PRINCIPALE : 1. SONG GRID | 2. CHAIN | 3. PHRASE EDITOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* COLONNE GAUCHE (5 cols) : SONG GRID + CHAIN EDITOR */}
        <div className="lg:col-span-5 space-y-5">
          {/* SONG GRID */}
          <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden">
            <div className="bg-[#00FF41]/15 px-3 py-2 border-b border-[#00FF41]/40 flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                SONG GRID (CHAINS)
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => moveSongRow(-1)}
                  disabled={safeSelectedSongRow === 0}
                  title="Monter la ligne"
                  className="px-1.5 py-0.5 rounded border border-[#00FF41]/40 text-[#00FF41] disabled:opacity-30 hover:bg-[#00FF41]/20 cursor-pointer"
                >
                  ↑
                </button>
                <button
                  onClick={() => moveSongRow(1)}
                  disabled={safeSelectedSongRow >= effectiveSong.songRows.length - 1}
                  title="Descendre la ligne"
                  className="px-1.5 py-0.5 rounded border border-[#00FF41]/40 text-[#00FF41] disabled:opacity-30 hover:bg-[#00FF41]/20 cursor-pointer"
                >
                  ↓
                </button>
                <button
                  onClick={addSongRow}
                  className="px-2 py-0.5 rounded bg-[#00FF41] text-black text-[10px] font-bold hover:bg-[#66FF8C] flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> LIGNE
                </button>
                <button
                  onClick={duplicateSongRow}
                  title="Dupliquer la ligne sélectionnée"
                  className="px-2 py-0.5 rounded border border-[#00FF41]/50 text-[#00FF41] text-[10px] hover:bg-[#00FF41]/20 cursor-pointer"
                >
                  DUP
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-center font-mono text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#00FF41]/30 text-[#00FF41]/70 bg-black/70">
                    <th className="py-1.5 px-2">ROW</th>
                    {CHANNELS.map((ch) => (
                      <th key={ch} className="py-1.5 px-2">
                        {ch}
                      </th>
                    ))}
                    <th className="py-1.5 px-1"></th>
                  </tr>
                </thead>
                <tbody>
                  {effectiveSong.songRows.map((rowObj, rIdx) => {
                    const isPlayingRow = playPos.songRow === rIdx;
                    return (
                      <tr
                        key={rIdx}
                        className={`border-b border-[#00FF41]/15 ${
                          isPlayingRow ? 'bg-[#00FF41]/20' : ''
                        }`}
                      >
                        <td className="py-1.5 px-2 font-bold text-[#00FF41]/70">
                          {toHex(rIdx, 2)}
                        </td>
                        {CHANNELS.map((ch) => {
                          const cid = rowObj?.[ch];
                          const isCellSelected =
                            safeSelectedSongRow === rIdx && selectedChannel === ch;
                          return (
                            <td
                              key={ch}
                              onClick={() => {
                                setSelectedSongRow(rIdx);
                                selectChannelAndAutoInst(ch);
                                setSelectedChainRow(0);
                              }}
                              onDoubleClick={() => {
                                if (cid === null || cid === undefined) {
                                  createNewChainInCell(rIdx, ch);
                                }
                              }}
                              className={`py-1.5 px-2 font-bold cursor-pointer transition-colors ${
                                isCellSelected
                                  ? 'bg-[#00FF41] text-black'
                                  : cid !== null && cid !== undefined
                                  ? 'text-[#00FF41] hover:bg-[#00FF41]/20'
                                  : 'text-[#00FF41]/35 hover:bg-[#00FF41]/10'
                              }`}
                            >
                              {cid !== null && cid !== undefined ? toHex(cid, 2) : '--'}
                            </td>
                          );
                        })}
                        <td className="py-1 px-1">
                          {effectiveSong.songRows.length > 1 && (
                            <button
                              onClick={() => removeSongRow(rIdx)}
                              className="text-red-400/70 hover:text-red-400 p-0.5 cursor-pointer"
                              title="Supprimer ligne"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-black/80 px-3 py-2 border-t border-[#00FF41]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#00FF41]/75">
                [{toHex(safeSelectedSongRow, 2)}:{selectedChannel}]
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  value={activeChainId ?? ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Number(e.target.value);
                    setSongCellChain(safeSelectedSongRow, selectedChannel, val);
                  }}
                  className="bg-black border border-[#00FF41]/50 rounded px-1.5 py-1 text-[11px] text-[#00FF41]"
                >
                  <option value="">-- (Vide)</option>
                  {Object.keys(effectiveSong.chains).map((cid) => (
                    <option key={cid} value={cid}>
                      Chain {toHex(Number(cid), 2)}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => createNewChainInCell(safeSelectedSongRow, selectedChannel)}
                  className="px-2 py-1 rounded bg-[#00FF41]/20 border border-[#00FF41] text-[#00FF41] text-[11px] font-bold hover:bg-[#00FF41] hover:text-black cursor-pointer"
                >
                  + CHAIN
                </button>
              </div>
            </div>
          </div>

          {/* CHAIN EDITOR */}
          <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden">
            <div className="bg-[#00FF41]/15 px-3 py-2 border-b border-[#00FF41]/40 flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <ListMusic className="w-3.5 h-3.5" />
                CHAIN {activeChainId !== null && activeChainId !== undefined ? toHex(activeChainId, 2) : '--'} ({selectedChannel})
              </span>
              {activeChainId !== null && activeChainId !== undefined && (
                <button
                  onClick={() => createNewPhraseInChainSlot(selectedChainRow)}
                  className="px-2 py-0.5 rounded bg-[#00FF41] text-black text-[10px] font-bold hover:bg-[#66FF8C] cursor-pointer"
                >
                  + NEW PHRASE
                </button>
              )}
            </div>

            {activeChain ? (
              <div className="grid grid-cols-4 gap-1.5 p-3 font-mono text-xs">
                {activeChain.slice(0, 8).map((pId, slotIdx) => {
                  const isSlotSelected = selectedChainRow === slotIdx;
                  const isSlotPlaying =
                    playPos.songRow === safeSelectedSongRow && playPos.chainRow === slotIdx;
                  return (
                    <div
                      key={slotIdx}
                      onClick={() => setSelectedChainRow(slotIdx)}
                      onDoubleClick={() => {
                        if (pId === null || pId === undefined) {
                          createNewPhraseInChainSlot(slotIdx);
                        }
                      }}
                      className={`p-2 rounded border flex items-center justify-between cursor-pointer ${
                        isSlotSelected
                          ? 'bg-[#00FF41] text-black border-[#00FF41] font-bold'
                          : isSlotPlaying
                          ? 'bg-[#00FF41]/30 border-[#00FF41] text-[#B8FFCA]'
                          : 'bg-black/70 border-[#00FF41]/30 text-[#00FF41] hover:border-[#00FF41]'
                      }`}
                    >
                      <span className="opacity-65">{toHex(slotIdx, 2)}:</span>
                      <span>{pId !== null && pId !== undefined ? toHex(pId, 2) : '--'}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-[#00FF41]/60">
                Aucune Chain assignée sur cette cellule. Cliquez sur <strong>+ CHAIN</strong> ci-dessus.
              </div>
            )}

            {activeChain && (
              <div className="bg-black/80 px-3 py-2 border-t border-[#00FF41]/30 flex items-center justify-between text-xs">
                <span className="text-[#00FF41]/70">Slot {toHex(selectedChainRow, 2)} Phrase :</span>
                <select
                  value={activePhraseId ?? ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Number(e.target.value);
                    setChainSlotPhrase(selectedChainRow, val);
                  }}
                  className="bg-black border border-[#00FF41]/50 rounded px-2 py-0.5 text-xs text-[#00FF41]"
                >
                  <option value="">-- (Vide)</option>
                  {Object.keys(effectiveSong.phrases).map((pid) => (
                    <option key={pid} value={pid}>
                      Phrase {toHex(Number(pid), 2)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* COLONNE DROITE (7 cols) : PHRASE EDITOR 16 STEPS */}
        <div className="lg:col-span-7 bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden flex flex-col">
          <div className="bg-[#00FF41]/15 px-4 py-2.5 border-b border-[#00FF41]/40 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="flex items-center gap-2">
              <Sliders className="w-4 h-4" />
              PHRASE {activePhraseId !== null && activePhraseId !== undefined ? toHex(activePhraseId, 2) : '--'} // 16 STEPS
              <button
                type="button"
                onClick={() => handleRandomizePhrase(0.65)}
                className="px-2 py-1 rounded bg-[#00FF41]/15 border border-[#00FF41] text-[#00FF41] hover:bg-[#00FF41] hover:text-black flex items-center gap-1 cursor-pointer"
                title="Générer des notes aléatoires sur la Phrase active"
              >
                <Shuffle className="w-3 h-3" /> RANDOM
              </button>
              <button
                type="button"
                onClick={handleStructuredRandomPhrase}
                className="px-2 py-1 rounded bg-[#00FF41]/25 border border-[#00FF41] text-[#B8FFCA] hover:bg-[#00FF41] hover:text-black flex items-center gap-1 cursor-pointer font-bold"
                title="Générer un motif musical structuré (ABAC / groove batterie / appel-réponse)"
              >
                <Wand2 className="w-3 h-3" /> RND STRUCT
              </button>
            </span>

            {activePhrase && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleQuickFillPhrase(4)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-1 cursor-pointer"
                  title="Remplir tous les 4 steps (temps)"
                >
                  <Sparkles className="w-3 h-3" /> 1/4
                </button>
                <button
                  onClick={() => handleTransposeActivePhrase(1)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-0.5 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" /> +1
                </button>
                <button
                  onClick={() => handleTransposeActivePhrase(-1)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-0.5 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" /> -1
                </button>
                <button
                  onClick={() => handleTransposeActivePhrase(12)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 cursor-pointer"
                >
                  +8va
                </button>
                <button
                  onClick={() => handleTransposeActivePhrase(-12)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 cursor-pointer"
                >
                  -8va
                </button>
                <button
                  onClick={() => setClipboardPhrase(clonePhrase(activePhrase))}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> COPIER
                </button>
                {clipboardPhrase && (
                  <button
                    onClick={handlePastePhrase}
                    className="px-2 py-1 rounded bg-[#00FF41] text-black font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3 h-3" /> COLLER
                  </button>
                )}
                <button
                  onClick={handleClearActivePhrase}
                  className="px-2 py-1 rounded border border-red-500/60 text-red-400 hover:bg-red-950 cursor-pointer"
                >
                  RAZ
                </button>
              </div>
            )}
          </div>

          {activePhrase && (
            <div className="bg-black/75 px-4 py-2 border-b border-[#00FF41]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#00FF41]/70">Instrument actif :</span>
                <select
                  value={activeInstrument}
                  onChange={(e) => setActiveInstrument(Number(e.target.value))}
                  className="bg-black border border-[#00FF41]/50 rounded px-2 py-1 text-xs text-[#00FF41]"
                >
                  {INSTRUMENTS.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[11px] text-[#00FF41]/60">
                Clavier Piano : <strong>A-Z-E-R-T-Y-U</strong> / <strong>W-X-C-V-B-N</strong> • Suppr = Effacer
              </span>
            </div>
          )}

          {activePhrase ? (
            <div
              tabIndex={0}
              onKeyDown={handlePhraseKeyDown}
              className="overflow-x-auto focus:outline-none focus:ring-1 focus:ring-[#00FF41]"
            >
              <table className="w-full text-left font-mono text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#00FF41]/30 text-[#00FF41]/70 text-xs bg-black/70">
                    <th className="py-1.5 px-3">STEP</th>
                    <th className="py-1.5 px-3">NOTE</th>
                    <th className="py-1.5 px-3">INST</th>
                    <th className="py-1.5 px-3">CMD</th>
                    <th className="py-1.5 px-3">VAL</th>
                    <th className="py-1.5 px-3 text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {activePhrase.map((row, sIdx) => {
                    const isCursor = selectedStep === sIdx;
                    const isPlayingStep =
                      playPos.phraseStep === sIdx &&
                      playPos.songRow === safeSelectedSongRow &&
                      playPos.chainRow === selectedChainRow;
                    const isBeatMarker = sIdx % 4 === 0;

                    return (
                      <tr
                        key={sIdx}
                        onClick={() => setSelectedStep(sIdx)}
                        className={`border-b border-[#00FF41]/15 transition-colors cursor-pointer ${
                          isPlayingStep
                            ? 'bg-[#00FF41] text-black font-bold'
                            : isCursor
                            ? 'bg-[#00FF41]/25 text-[#B8FFCA] font-bold'
                            : isBeatMarker
                            ? 'bg-[#00FF41]/5 text-[#00FF41]'
                            : 'text-[#00FF41]/85 hover:bg-[#00FF41]/10'
                        }`}
                      >
                        <td className="py-1 px-3 font-bold">{toHex(sIdx, 2)}</td>

                        <td className="py-1 px-3">
                          <select
                            value={row.note ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : Number(e.target.value);
                              updatePhraseStep(
                                sIdx,
                                {
                                  note: val,
                                  inst: val === null ? null : row.inst ?? activeInstrument
                                },
                                val !== null
                              );
                            }}
                            className={`bg-transparent font-bold focus:outline-none cursor-pointer ${
                              isPlayingStep ? 'text-black' : 'text-[#00FF41]'
                            }`}
                          >
                            <option value="" className="bg-black text-[#00FF41]">
                              ---
                            </option>
                            {Array.from({ length: 60 }, (_, i) => 36 + i).map((midi) => (
                              <option key={midi} value={midi} className="bg-black text-[#00FF41]">
                                {formatMidiNote(midi)}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-1 px-3">
                          <select
                            value={row.inst ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : Number(e.target.value);
                              updatePhraseStep(sIdx, { inst: val });
                            }}
                            className={`bg-transparent focus:outline-none cursor-pointer ${
                              isPlayingStep ? 'text-black' : 'text-[#00FF41]'
                            }`}
                          >
                            <option value="" className="bg-black text-[#00FF41]">
                              --
                            </option>
                            {INSTRUMENTS.map((inst) => (
                              <option key={inst.id} value={inst.id} className="bg-black text-[#00FF41]">
                                I{inst.hex}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-1 px-3">
                          <input
                            type="text"
                            maxLength={1}
                            placeholder="-"
                            value={row.cmd}
                            onChange={(e) => {
                              const ch = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
                              updatePhraseStep(sIdx, { cmd: ch });
                            }}
                            className={`w-6 bg-transparent border-b border-dashed text-center uppercase focus:outline-none ${
                              isPlayingStep ? 'border-black text-black' : 'border-[#00FF41]/40'
                            }`}
                          />
                        </td>

                        <td className="py-1 px-3">
                          <input
                            type="text"
                            maxLength={2}
                            value={row.val}
                            onChange={(e) => {
                              const hex = e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '');
                              updatePhraseStep(sIdx, { val: hex });
                            }}
                            className={`w-8 bg-transparent border-b border-dashed text-center uppercase focus:outline-none ${
                              isPlayingStep ? 'border-black text-black' : 'border-[#00FF41]/40'
                            }`}
                          />
                        </td>

                        <td className="py-1 px-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              updatePhraseStep(sIdx, { note: null, inst: null, cmd: '', val: '00' });
                            }}
                            className={`text-xs px-1.5 py-0.5 rounded cursor-pointer ${
                              isPlayingStep
                                ? 'text-black hover:bg-black/15'
                                : 'text-[#00FF41]/50 hover:text-red-400'
                            }`}
                            title="Effacer ce step"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[#00FF41]/60 my-auto">
              Sélectionnez ou créez une Phrase dans la Chain à gauche pour éditer les 16 steps.
            </div>
          )}
        </div>
      </div>
              <PerformanceMappingGrid
          slots={mapper.slots}
          updateSlot={mapper.updateSlot}
          clearBinding={mapper.clearBinding}
          resetAllMappings={mapper.resetAllMappings}
          learningSlotId={mapper.learningSlotId}
          setLearningSlotId={mapper.setLearningSlotId}
          activeSlotId={mapper.activeSlotId}
          midiStatus={mapper.midiStatus}
          gamepadConnected={mapper.gamepadConnected}
          songRowsCount={effectiveSong.songRows.length}
          onManualTrigger={handleTriggerMappedSlot}
        />
    </div>
  );
}