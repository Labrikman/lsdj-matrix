import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Play, Square, Volume2, Copy, Check, Disc, Grid } from 'lucide-react';
import { NOTES, WAVE_PRESETS, toHex } from '../utils/musicMath';
import { playSynthDrum, createCustomWaveFromSamples } from '../utils/audioEngine';

const makeDefaultWave = () =>
  Array.from({ length: 32 }, (_, i) => Math.round(7.5 + 7.5 * Math.sin((i / 32) * Math.PI * 2)));

function normalizeWave(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return makeDefaultWave();
  return Array.from({ length: 32 }, (_, i) => {
    const val = Number(raw[i]);
    return Number.isFinite(val) ? Math.max(0, Math.min(15, Math.round(val))) : 8;
  });
}

export default function DrumWaveLab({ ensureAudio, waveSamples, setWaveSamples }) {
  const [drumType, setDrumType] = useState('kick');
  const [drumPitch, setDrumPitch] = useState(48);
  const [pitchDrop, setPitchDrop] = useState(24);
  const [drumDecay, setDrumDecay] = useState(4);
  const [noiseMode, setNoiseMode] = useState('15bit');

  const [localWave, setLocalWave] = useState(() => makeDefaultWave());
  const [isDrawingWave, setIsDrawingWave] = useState(false);
  const [isPlayingWave, setIsPlayingWave] = useState(false);
  const [waveNote, setWaveNote] = useState(36);
  const [copiedWave, setCopiedWave] = useState(false);
  const fallbackAudioRef = useRef(null);

  const safeEnsureAudio = useCallback(() => {
    if (typeof ensureAudio === 'function') return ensureAudio();
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!fallbackAudioRef.current || fallbackAudioRef.current.state === 'closed') {
      fallbackAudioRef.current = new AudioCtx();
    }
    if (fallbackAudioRef.current.state === 'suspended') {
      fallbackAudioRef.current.resume().catch(() => {});
    }
    return fallbackAudioRef.current;
  }, [ensureAudio]);

  const safeWaveSamples = useMemo(
    () => normalizeWave(waveSamples ?? localWave),
    [waveSamples, localWave]
  );

  const updateWaveSamples = useCallback(
    (updater) => {
      if (typeof setWaveSamples === 'function') {
        setWaveSamples((prev) => {
          const current = normalizeWave(prev ?? waveSamples ?? localWave);
          const next = typeof updater === 'function' ? updater(current) : updater;
          return normalizeWave(next);
        });
      } else {
        setLocalWave((prev) => {
          const current = normalizeWave(prev);
          const next = typeof updater === 'function' ? updater(current) : updater;
          return normalizeWave(next);
        });
      }
    },
    [setWaveSamples, waveSamples, localWave]
  );

  const selectDrumPreset = (type) => {
    setDrumType(type);
    if (type === 'kick') {
      setDrumPitch(52);
      setPitchDrop(28);
      setDrumDecay(4);
      setNoiseMode('15bit');
    } else if (type === 'snare') {
      setDrumPitch(55);
      setPitchDrop(14);
      setDrumDecay(3);
      setNoiseMode('15bit');
    } else if (type === 'hihat') {
      setDrumPitch(76);
      setPitchDrop(0);
      setDrumDecay(6);
      setNoiseMode('7bit');
    }
  };

  const triggerDrumSound = () => {
    const ctx = safeEnsureAudio();
    if (!ctx) return;
    playSynthDrum(ctx, { drumType, drumPitch, pitchDrop, drumDecay, noiseMode });
  };

  const drumLsdjHex = useMemo(() => {
    const noteName = NOTES[((drumPitch % 12) + 12) % 12];
    const octave = Math.floor(drumPitch / 12) - 1;
    const pVal = pitchDrop === 0 ? '00' : toHex(256 - Math.min(120, pitchDrop * 2), 2);
    return {
      note: `${noteName}-${octave}`,
      envHex: `F${drumDecay}`,
      pVal,
      shapeHex: noiseMode === '7bit' ? 'FF' : '00',
    };
  }, [drumPitch, pitchDrop, drumDecay, noiseMode]);

  const waveHexBytes = useMemo(() => {
    const bytes = [];
    for (let i = 0; i < 32; i += 2) {
      const high = (safeWaveSamples[i] ?? 0) & 0xf;
      const low = (safeWaveSamples[i + 1] ?? 0) & 0xf;
      bytes.push(`${high.toString(16).toUpperCase()}${low.toString(16).toUpperCase()}`);
    }
    return bytes;
  }, [safeWaveSamples]);

  useEffect(() => {
    if (!isPlayingWave) return;
    const ctx = safeEnsureAudio();
    if (!ctx) return;

    const periodicWave = createCustomWaveFromSamples(ctx, safeWaveSamples);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.setPeriodicWave(periodicWave);
    const freq = 440 * Math.pow(2, (waveNote - 69) / 12);
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.22, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    return () => {
      try {
        osc.stop();
        osc.disconnect();
        gain.disconnect();
      } catch (e) {}
    };
  }, [isPlayingWave, safeWaveSamples, waveNote, safeEnsureAudio]);

  const handleWaveCellPaint = (colIndex, rowValue) => {
    updateWaveSamples((prev) => {
      const next = [...prev];
      next[colIndex] = rowValue;
      return next;
    });
  };

  const copyWaveBytes = () => {
    navigator.clipboard?.writeText(waveHexBytes.join(' '));
    setCopiedWave(true);
    setTimeout(() => setCopiedWave(false), 2000);
  };

  return (
    <div className="space-y-8">
      <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#00FF41]/30 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#00FF41] flex items-center gap-2">
              <Disc className="w-5 h-5" />
              1. SYNTH DRUM DESIGNER (CANAUX WAV & NOISE)
            </h2>
            <p className="text-xs text-[#00FF41]/70">
              Façonnez vos percussions chiptune et obtenez les paramètres exacts à saisir dans LSDJ.
            </p>
          </div>

          <button
            onClick={triggerDrumSound}
            className="px-4 py-2 rounded font-bold text-sm bg-[#00FF41] text-black hover:bg-[#66FF8C] flex items-center gap-2 shadow-[0_0_15px_rgba(0,255,65,0.4)] cursor-pointer self-start"
          >
            <Volume2 className="w-4 h-4" />
            TESTER DRUM
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'kick', label: 'KICK (WAV / PU1)' },
            { id: 'snare', label: 'SNARE (NOISE + WAV)' },
            { id: 'hihat', label: 'HI-HAT (NOISE 7-BIT)' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => selectDrumPreset(item.id)}
              className={`px-4 py-1.5 rounded text-xs font-bold border transition-all cursor-pointer ${
                drumType === item.id
                  ? 'bg-[#00FF41]/25 border-[#00FF41] text-[#00FF41]'
                  : 'bg-black border-[#00FF41]/30 text-[#00FF41]/60 hover:text-[#00FF41]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-black/60 p-3 rounded border border-[#00FF41]/25">
              <div className="flex justify-between text-xs mb-1">
                <span>Pitch Initial (Note) :</span>
                <span className="font-bold">{drumLsdjHex.note}</span>
              </div>
              <input
                type="range"
                min="36"
                max="84"
                value={drumPitch}
                onChange={(e) => setDrumPitch(Number(e.target.value))}
                className="w-full accent-[#00FF41] cursor-pointer"
              />
            </div>

            <div className="bg-black/60 p-3 rounded border border-[#00FF41]/25">
              <div className="flex justify-between text-xs mb-1">
                <span>Pitch Sweep Drop (Pxx) :</span>
                <span className="font-bold">-{pitchDrop} st (P{drumLsdjHex.pVal})</span>
              </div>
              <input
                type="range"
                min="0"
                max="48"
                value={pitchDrop}
                onChange={(e) => setPitchDrop(Number(e.target.value))}
                className="w-full accent-[#00FF41] cursor-pointer"
              />
            </div>

            <div className="bg-black/60 p-3 rounded border border-[#00FF41]/25">
              <div className="flex justify-between text-xs mb-1">
                <span>Enveloppe Decay (Exy) :</span>
                <span className="font-bold">{drumLsdjHex.envHex}</span>
              </div>
              <input
                type="range"
                min="1"
                max="7"
                value={drumDecay}
                onChange={(e) => setDrumDecay(Number(e.target.value))}
                className="w-full accent-[#00FF41] cursor-pointer"
              />
            </div>

            <div className="bg-black/60 p-3 rounded border border-[#00FF41]/25">
              <div className="flex justify-between text-xs mb-1.5">
                <span>Mode LFSR Noise :</span>
                <span className="font-bold">{noiseMode.toUpperCase()}</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setNoiseMode('15bit')}
                  className={`flex-1 py-1 text-xs rounded border cursor-pointer ${
                    noiseMode === '15bit'
                      ? 'bg-[#00FF41] text-black font-bold'
                      : 'border-[#00FF41]/40 text-[#00FF41]'
                  }`}
                >
                  15-BIT (Souffle)
                </button>
                <button
                  onClick={() => setNoiseMode('7bit')}
                  className={`flex-1 py-1 text-xs rounded border cursor-pointer ${
                    noiseMode === '7bit'
                      ? 'bg-[#00FF41] text-black font-bold'
                      : 'border-[#00FF41]/40 text-[#00FF41]'
                  }`}
                >
                  7-BIT (Métal)
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-black border border-[#00FF41]/50 rounded p-4 font-mono text-xs space-y-2">
            <div className="text-[#00FF41] font-bold border-b border-[#00FF41]/30 pb-1">
              VALEURS ÉCRAN INSTRUMENT / TABLE LSDJ
            </div>
            <div className="flex justify-between">
              <span className="text-[#00FF41]/70">CANAL RECOMMANDÉ :</span>
              <span className="font-bold">{drumType === 'kick' ? 'WAV ou PU1' : 'NOISE'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#00FF41]/70">NOTE PHRASE :</span>
              <span className="font-bold">{drumLsdjHex.note}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#00FF41]/70">ENVELOPPE (ENV) :</span>
              <span className="font-bold">{drumLsdjHex.envHex}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#00FF41]/70">TABLE CMD1 (PITCH) :</span>
              <span className="font-bold">P{drumLsdjHex.pVal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#00FF41]/70">NOISE SHAPE (S) :</span>
              <span className="font-bold">{drumLsdjHex.shapeHex}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#00FF41]/30 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#00FF41] flex items-center gap-2">
              <Grid className="w-5 h-5" />
              2. WAVE FRAME EDITOR (32 SAMPLES 4-BIT / SYNCHRONISÉ EXPORT)
            </h2>
            <p className="text-xs text-[#00FF41]/70">
              Dessinez votre onde 32×16 : ces 16 octets seront directement écrits dans <code className="text-[#00FF41]">WAVE 00</code> lors de l’export binaire.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={waveNote}
              onChange={(e) => setWaveNote(Number(e.target.value))}
              className="bg-black border border-[#00FF41]/50 rounded px-2 py-1.5 text-xs text-[#00FF41]"
            >
              <option value={36}>C-3 (Basse)</option>
              <option value={48}>C-4 (Médium)</option>
              <option value={60}>C-5 (Lead)</option>
            </select>

            <button
              onClick={() => setIsPlayingWave(!isPlayingWave)}
              className={`px-3 py-1.5 rounded font-bold text-xs flex items-center gap-1.5 border cursor-pointer ${
                isPlayingWave
                  ? 'bg-red-950 border-red-500 text-red-400'
                  : 'bg-[#00FF41] text-black border-[#00FF41]'
              }`}
            >
              {isPlayingWave ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {isPlayingWave ? 'STOP' : 'ÉCOUTER ONDE'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(WAVE_PRESETS || {}).map(([key, preset]) => (
            <button
              key={key}
              onClick={() => updateWaveSamples(normalizeWave(preset?.samples))}
              className="px-2.5 py-1 rounded text-xs bg-black border border-[#00FF41]/40 text-[#00FF41] hover:bg-[#00FF41]/20 cursor-pointer"
            >
              {preset?.name || key}
            </button>
          ))}
        </div>

        <div
          className="bg-black border border-[#00FF41]/60 p-2 rounded overflow-x-auto select-none"
          onMouseLeave={() => setIsDrawingWave(false)}
          onMouseUp={() => setIsDrawingWave(false)}
        >
          <div className="min-w-[540px] grid grid-cols-32 gap-[2px]">
            {safeWaveSamples.map((val, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-[2px]">
                {Array.from({ length: 16 }, (_, r) => {
                  const rowVal = 15 - r;
                  const isFilled = rowVal <= val;
                  const isExact = rowVal === val;
                  return (
                    <div
                      key={rowVal}
                      onMouseDown={() => {
                        setIsDrawingWave(true);
                        handleWaveCellPaint(colIdx, rowVal);
                      }}
                      onMouseEnter={() => {
                        if (isDrawingWave) handleWaveCellPaint(colIdx, rowVal);
                      }}
                      className={`h-2.5 w-full rounded-[1px] cursor-crosshair transition-colors ${
                        isExact
                          ? 'bg-[#B8FFCA] shadow-[0_0_6px_#00FF41]'
                          : isFilled
                          ? 'bg-[#00FF41]/60'
                          : 'bg-[#00FF41]/10 hover:bg-[#00FF41]/25'
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-black/80 border border-[#00FF41]/40 rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-[#00FF41]/70 uppercase mb-1">
              16 Octets Hexadécimaux (Écran Wave Frame LSDJ) :
            </div>
            <div className="font-mono text-sm sm:text-base font-bold tracking-widest text-[#00FF41] break-all">
              {waveHexBytes.join(' ')}
            </div>
          </div>

          <button
            onClick={copyWaveBytes}
            className="px-3 py-2 rounded text-xs border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            {copiedWave ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedWave ? 'BYTES COPIÉS' : 'COPIER 16 BYTES'}
          </button>
        </div>
      </div>
    </div>
  );
}