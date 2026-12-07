import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Square, Copy, Check, Cpu, Sparkles } from 'lucide-react';
import {
  NOTES,
  OCTAVES,
  CHORD_TYPES,
  TABLE_PATTERNS,
  toHex,
  noteToFreq,
  buildLsdjTableRows
} from '../utils/musicMath';
import { createPulseWave } from '../utils/audioEngine';

const makeFallbackRows = () =>
  Array.from({ length: 16 }, (_, i) => ({
    step: i.toString(16).toUpperCase().padStart(2, '0'),
    vol: '0F',
    tsp: i === 0 ? '00' : i === 1 ? '03' : i === 2 ? '07' : '00',
    semitone: i === 0 ? 0 : i === 1 ? 3 : i === 2 ? 7 : 0,
    cmd1: i === 2 ? 'H00' : '---',
    cmd2: '---',
    active: i <= 2,
  }));

function normalizeRows(raw) {
  const base = makeFallbackRows();
  if (!Array.isArray(raw) || raw.length === 0) return base;
  return Array.from({ length: 16 }, (_, i) => {
    const r = raw[i] && typeof raw[i] === 'object' ? raw[i] : {};
    const stepHex =
      typeof r.step === 'string' && r.step.trim()
        ? r.step
        : i.toString(16).toUpperCase().padStart(2, '0');
    const vol = typeof r.vol === 'string' && r.vol.trim() ? r.vol : '0F';
    const tsp = typeof r.tsp === 'string' && r.tsp.trim() ? r.tsp : '00';
    const parsedTsp = parseInt(tsp, 16);
    const semitone =
      typeof r.semitone === 'number' && !Number.isNaN(r.semitone)
        ? r.semitone
        : !Number.isNaN(parsedTsp)
          ? parsedTsp > 127
            ? parsedTsp - 256
            : parsedTsp
          : 0;

    return {
      ...base[i],
      ...r,
      step: stepHex,
      vol,
      tsp,
      semitone,
      cmd1: typeof r.cmd1 === 'string' && r.cmd1.trim() ? r.cmd1 : '---',
      cmd2: typeof r.cmd2 === 'string' && r.cmd2.trim() ? r.cmd2 : '---',
      active: typeof r.active === 'boolean' ? r.active : i <= 2,
    };
  });
}

export default function TableArchitect({
  ensureAudio,
  rootNote: rootNoteProp,
  setRootNote: setRootNoteProp,
  octave: octaveProp,
  setOctave: setOctaveProp,
  bpm: bpmProp,
  setBpm: setBpmProp,
  tableRows,
  setTableRows,
  tableSteps,
  setTableSteps
}) {
  const [localRootNote, setLocalRootNote] = useState(0);
  const [localOctave, setLocalOctave] = useState(4);
  const [localBpm, setLocalBpm] = useState(140);
  const [localRows, setLocalRows] = useState(() => makeFallbackRows());

  const [chordType, setChordType] = useState('minor');
  const [patternType, setPatternType] = useState('arpUp');
  const [waveform, setWaveform] = useState('pulse25');
  const [ticksPerStep, setTicksPerStep] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [copied, setCopied] = useState(false);

  const fallbackAudioRef = useRef(null);

  const safeEnsureAudio = useCallback(() => {
    if (typeof ensureAudio === 'function') {
      return ensureAudio();
    }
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

  const rootNote = typeof rootNoteProp === 'number' ? rootNoteProp : localRootNote;
  const setRootNote = (val) => {
    const next = typeof val === 'function' ? val(rootNote) : val;
    if (typeof setRootNoteProp === 'function') setRootNoteProp(next);
    else setLocalRootNote(next);
  };

  const octave = typeof octaveProp === 'number' ? octaveProp : localOctave;
  const setOctave = (val) => {
    const next = typeof val === 'function' ? val(octave) : val;
    if (typeof setOctaveProp === 'function') setOctaveProp(next);
    else setLocalOctave(next);
  };

  const bpm = typeof bpmProp === 'number' ? bpmProp : localBpm;
  const setBpm = (val) => {
    const next = typeof val === 'function' ? val(bpm) : val;
    if (typeof setBpmProp === 'function') setBpmProp(next);
    else setLocalBpm(next);
  };

  const safeRows = normalizeRows(tableRows ?? tableSteps ?? localRows);

  const updateTableRows = useCallback(
    (updater) => {
      const setter =
        typeof setTableRows === 'function'
          ? setTableRows
          : typeof setTableSteps === 'function'
            ? setTableSteps
            : null;

      if (setter) {
        setter((prev) => {
          const current = normalizeRows(prev ?? tableRows ?? tableSteps ?? localRows);
          const next = typeof updater === 'function' ? updater(current) : updater;
          return normalizeRows(next);
        });
      } else {
        setLocalRows((prev) => {
          const current = normalizeRows(prev);
          const next = typeof updater === 'function' ? updater(current) : updater;
          return normalizeRows(next);
        });
      }
    },
    [setTableRows, setTableSteps, tableRows, tableSteps, localRows]
  );

  const regenerateFromPreset = (newChord, newPattern) => {
    updateTableRows(buildLsdjTableRows(newChord, newPattern));
  };

  useEffect(() => {
    if (!isPlaying) {
      setCurrentStep(-1);
      return;
    }

    const ctx = safeEnsureAudio();
    if (!ctx) return;

    const tickMs = (1000 / 60) * ticksPerStep * (135 / Math.max(1, bpm));
    let stepIndex = 0;

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    if (waveform === 'triangle') {
      osc.type = 'triangle';
    } else {
      const duty = waveform === 'pulse12' ? 0.125 : waveform === 'pulse25' ? 0.25 : 0.5;
      osc.setPeriodicWave(createPulseWave(ctx, duty));
    }

    gainNode.gain.setValueAtTime(0.15, ctx.currentTime);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start();

    const triggerStep = () => {
      if (!safeRows.length) return;
      const idx = ((stepIndex % safeRows.length) + safeRows.length) % safeRows.length;
      const row = safeRows[idx];
      setCurrentStep(idx);

      const freq = noteToFreq(rootNote, octave, row.semitone || 0);
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const volVal = parseInt(row.vol, 16);
      if (row.cmd1 === 'K00' || (!row.active && row.vol === '00')) {
        gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      } else if (!Number.isNaN(volVal) && volVal > 0) {
        gainNode.gain.setValueAtTime((Math.min(15, volVal) / 15) * 0.2, ctx.currentTime);
      }

      if (typeof row.cmd1 === 'string' && row.cmd1.startsWith('H')) {
        const target = parseInt(row.cmd1.slice(1), 16) & 0x0f;
        stepIndex = target;
      } else {
        stepIndex = (idx + 1) % safeRows.length;
      }
    };

    triggerStep();
    const intervalId = setInterval(triggerStep, Math.max(16, tickMs));

    return () => {
      clearInterval(intervalId);
      try {
        osc.stop();
        osc.disconnect();
        gainNode.disconnect();
      } catch (e) {}
    };
  }, [isPlaying, safeRows, rootNote, octave, waveform, ticksPerStep, bpm, safeEnsureAudio]);

  const handleCellChange = (index, field, value) => {
    const clean = value.toUpperCase().slice(0, 3);
    updateTableRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: clean, active: true };
        if (field === 'tsp') {
          const parsed = parseInt(clean, 16);
          if (!isNaN(parsed)) {
            updated.semitone = parsed > 127 ? parsed - 256 : parsed;
          }
        }
        return updated;
      })
    );
  };

  const copyTableToClipboard = () => {
    const header = `// LSDJ TABLE 00 - ${NOTES[rootNote]}-${octave} ${CHORD_TYPES[chordType].name}\nSTEP | VOL | TSP | CMD1 | CMD2\n-----+-----+-----+------+-----`;
    const body = safeRows
      .map((r) => ` ${r.step}  | ${r.vol.padEnd(3)} | ${r.tsp.padEnd(3)} | ${r.cmd1.padEnd(4)} | ${r.cmd2.padEnd(4)}`)
      .join('\n');
    navigator.clipboard?.writeText(`${header}\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#00FF41]/30 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
            <Cpu className="w-5 h-5" />
            TABLE & CHORD HEX ARCHITECT
          </h2>
          <p className="text-xs text-[#00FF41]/70 mt-1">
            Générez des tables d’arpèges 16-steps (00–0F) synchronisées directement avec l’export <code className="text-[#00FF41]">.lsdsng / .sav</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className={`px-4 py-2 rounded font-bold text-sm flex items-center gap-2 border transition-all cursor-pointer ${
              isPlaying
                ? 'bg-red-950/80 border-red-500 text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.4)]'
                : 'bg-[#00FF41]/15 border-[#00FF41] text-[#00FF41] hover:bg-[#00FF41] hover:text-black shadow-[0_0_15px_rgba(0,255,65,0.3)]'
            }`}
          >
            {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            {isPlaying ? 'STOP AUDIO' : 'ÉCOUTER TABLE'}
          </button>

          <button
            onClick={copyTableToClipboard}
            className="px-3 py-2 rounded text-sm border border-[#00FF41]/50 bg-black/80 text-[#00FF41] hover:border-[#00FF41] flex items-center gap-2 transition-all cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
            {copied ? 'COPIÉ !' : 'COPIER HEX'}
          </button>
        </div>
      </div>

      {/* Contrôles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-black/70 p-4 rounded-lg border border-[#00FF41]/30">
        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
            Note Fondamentale
          </label>
          <div className="flex gap-2">
            <select
              value={rootNote}
              onChange={(e) => setRootNote(Number(e.target.value))}
              className="w-2/3 bg-[#020804] border border-[#00FF41]/50 rounded px-2.5 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
            >
              {NOTES.map((n, idx) => (
                <option key={n} value={idx}>
                  {n}
                </option>
              ))}
            </select>
            <select
              value={octave}
              onChange={(e) => setOctave(Number(e.target.value))}
              className="w-1/3 bg-[#020804] border border-[#00FF41]/50 rounded px-2 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
            >
              {OCTAVES.map((oct) => (
                <option key={oct} value={oct}>
                  -{oct}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
            Accord / Structure
          </label>
          <select
            value={chordType}
            onChange={(e) => {
              setChordType(e.target.value);
              regenerateFromPreset(e.target.value, patternType);
            }}
            className="w-full bg-[#020804] border border-[#00FF41]/50 rounded px-2.5 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
          >
            {Object.entries(CHORD_TYPES).map(([key, item]) => (
              <option key={key} value={key}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
            Pattern de Table
          </label>
          <select
            value={patternType}
            onChange={(e) => {
              setPatternType(e.target.value);
              regenerateFromPreset(chordType, e.target.value);
            }}
            className="w-full bg-[#020804] border border-[#00FF41]/50 rounded px-2.5 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
          >
            {Object.entries(TABLE_PATTERNS).map(([key, item]) => (
              <option key={key} value={key}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
            Canal Game Boy (Synthé)
          </label>
          <select
            value={waveform}
            onChange={(e) => setWaveform(e.target.value)}
            className="w-full bg-[#020804] border border-[#00FF41]/50 rounded px-2.5 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
          >
            <option value="pulse12">PU1/2 - Pulse 12.5% (Fin)</option>
            <option value="pulse25">PU1/2 - Pulse 25% (Classique)</option>
            <option value="pulse50">PU1/2 - Pulse 50% (Carré)</option>
            <option value="triangle">WAV - Triangle (Basse)</option>
          </select>
        </div>
      </div>

      {/* Sliders Vitesse */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-black/60 p-4 rounded-lg border border-[#00FF41]/25">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-[#00FF41]/80">Vitesse Table (Ticks / Step) :</span>
            <span className="font-bold text-[#00FF41]">{ticksPerStep} tick(s) ({Math.round(60 / ticksPerStep)} Hz)</span>
          </div>
          <input
            type="range"
            min="1"
            max="6"
            value={ticksPerStep}
            onChange={(e) => setTicksPerStep(Number(e.target.value))}
            className="w-full accent-[#00FF41] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-[#00FF41]/80">Tempo Chanson (BPM) :</span>
            <span className="font-bold text-[#00FF41]">{bpm} BPM (T{toHex(bpm, 2)})</span>
          </div>
          <input
            type="range"
            min="80"
            max="200"
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="w-full accent-[#00FF41] cursor-pointer"
          />
        </div>
      </div>

      {/* Tableau LSDJ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden shadow-[0_0_20px_rgba(0,255,65,0.1)]">
          <div className="bg-[#00FF41]/15 px-4 py-2 border-b border-[#00FF41]/40 flex justify-between items-center text-xs font-bold">
            <span>TABLE 00 // ÉCRAN LSDJ (ÉDITABLE & SYNCHRONISÉ)</span>
            <span className="text-[#00FF41]/70">NOTE : {NOTES[rootNote]}-{octave}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono text-sm">
              <thead>
                <tr className="border-b border-[#00FF41]/30 text-[#00FF41]/70 text-xs bg-black/60">
                  <th className="py-2 px-3">STEP</th>
                  <th className="py-2 px-3">VOL</th>
                  <th className="py-2 px-3">TSP</th>
                  <th className="py-2 px-3">CMD1</th>
                  <th className="py-2 px-3">CMD2</th>
                  <th className="py-2 px-3">NOTE RÉSULTANTE</th>
                </tr>
              </thead>
              <tbody>
                {safeRows.map((row, idx) => {
                  const isCurrent = currentStep === idx;
                  const totalSemis = rootNote + octave * 12 + (row.semitone || 0);
                  const resNote = NOTES[((totalSemis % 12) + 12) % 12];
                  const resOct = Math.floor(totalSemis / 12);

                  return (
                    <tr
                      key={row.step ?? idx}
                      className={`border-b border-[#00FF41]/15 transition-colors ${
                        isCurrent
                          ? 'bg-[#00FF41] text-black font-bold'
                          : row.active
                          ? 'bg-[#00FF41]/5 hover:bg-[#00FF41]/15 text-[#00FF41]'
                          : 'text-[#00FF41]/40 hover:bg-[#00FF41]/10'
                      }`}
                    >
                      <td className="py-1.5 px-3 font-bold">{row.step}</td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={row.vol}
                          onChange={(e) => handleCellChange(idx, 'vol', e.target.value)}
                          className={`w-10 bg-transparent border-b border-dashed focus:outline-none uppercase ${
                            isCurrent ? 'border-black text-black' : 'border-[#00FF41]/40'
                          }`}
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={row.tsp}
                          onChange={(e) => handleCellChange(idx, 'tsp', e.target.value)}
                          className={`w-10 bg-transparent border-b border-dashed focus:outline-none uppercase ${
                            isCurrent ? 'border-black text-black' : 'border-[#00FF41]/40'
                          }`}
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={row.cmd1}
                          onChange={(e) => handleCellChange(idx, 'cmd1', e.target.value)}
                          className={`w-12 bg-transparent border-b border-dashed focus:outline-none uppercase ${
                            isCurrent ? 'border-black text-black' : 'border-[#00FF41]/40'
                          }`}
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={row.cmd2}
                          onChange={(e) => handleCellChange(idx, 'cmd2', e.target.value)}
                          className={`w-12 bg-transparent border-b border-dashed focus:outline-none uppercase ${
                            isCurrent ? 'border-black text-black' : 'border-[#00FF41]/40'
                          }`}
                        />
                      </td>
                      <td className="py-1.5 px-3 text-xs">
                        {row.active ? (
                          <span>
                            {resNote}-{resOct}{' '}
                            <span className="opacity-70">
                              ({row.semitone >= 0 ? `+${row.semitone}` : row.semitone} st)
                            </span>
                          </span>
                        ) : (
                          '---'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Guide LSDJ */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-black/75 border border-[#00FF41]/40 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#00FF41] flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              SYNCHRONISATION EXPORT
            </h3>
            <ul className="text-xs text-[#00FF41]/80 space-y-2.5 leading-relaxed">
              <li>
                <strong className="text-[#00FF41]">1. Table 00 prête :</strong> Vos 16 lignes sont automatiquement écrites dans la mémoire <code className="bg-[#00FF41]/20 px-1 rounded">TABLE 00</code> lors de l’export <code className="bg-[#00FF41]/20 px-1 rounded">.lsdsng</code> ou <code className="bg-[#00FF41]/20 px-1 rounded">.sav</code>.
              </li>
              <li>
                <strong className="text-[#00FF41]">2. Instrument 00 pré-câblé :</strong> L’export configure automatiquement l’instrument <code className="bg-[#00FF41]/20 px-1 rounded">I00</code> sur PU1 avec cette Table 00 et la note <code className="bg-[#00FF41]/20 px-1 rounded">{NOTES[rootNote]}-{octave}</code>.
              </li>
              <li>
                <strong className="text-[#00FF41]">3. Bouclage H00 :</strong> Placez <code className="bg-[#00FF41]/20 px-1 rounded">H00</code> sur la dernière ligne active pour que l’arpège tourne à 60Hz.
              </li>
            </ul>
          </div>

          <div className="bg-[#00FF41]/10 border border-[#00FF41]/40 rounded-lg p-4">
            <div className="text-xs font-bold mb-1">COMMANDE RAPIDE ALTERNATIVE :</div>
            <p className="text-xs text-[#00FF41]/80">
              Pour un accord sans table, tapez{' '}
              <code className="bg-black px-1.5 py-0.5 rounded border border-[#00FF41]/40 text-[#00FF41] font-bold">
                C{toHex(CHORD_TYPES[chordType].intervals[1] || 0, 1)}
                {toHex(CHORD_TYPES[chordType].intervals[2] || 7, 1)}
              </code>{' '}
              dans votre Phrase !
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}