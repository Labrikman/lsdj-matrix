import React, { useState, useRef, useCallback } from 'react';
import { Terminal } from 'lucide-react';
import MatrixRain from './components/MatrixRain';
import SongTracker from './components/SongTracker';
import TableArchitect from './components/TableArchitect';
import GrooveSync from './components/GrooveSync';
import DrumWaveLab from './components/DrumWaveLab';
import CommandGrimoire from './components/CommandGrimoire';
import ExportStudio from './components/ExportStudio';
import { createInitialSong } from './utils/songModel';

const TABS = [
  { id: 'tracker', label: '01 // SONG TRACKER' },
  { id: 'tables', label: '02 // TABLES & ARPS' },
  { id: 'groove', label: '03 // GROOVE & SYNC' },
  { id: 'synth', label: '04 // DRUMS & WAVE' },
  { id: 'grimoire', label: '05 // HEX GRIMOIRE' },
  { id: 'export', label: '06 // EXPORT .SAV / .GB' },
];

const createDefaultTableRows = () =>
  Array.from({ length: 16 }, (_, i) => ({
    step: i.toString(16).toUpperCase().padStart(2, '0'),
    vol: '0F',
    tsp: i === 0 ? '00' : i === 1 ? '03' : i === 2 ? '07' : '00',
    semitone: i === 0 ? 0 : i === 1 ? 3 : i === 2 ? 7 : 0,
    cmd1: i === 2 ? 'H00' : '---',
    cmd2: '---',
    active: i <= 2,
  }));

const normalizeTableRows = (raw) => {
  const base = createDefaultTableRows();
  if (!Array.isArray(raw) || raw.length === 0) return base;
  return Array.from({ length: 16 }, (_, i) => {
    const r = raw[i] && typeof raw[i] === 'object' ? raw[i] : {};
    const step =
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
      step,
      vol,
      tsp,
      semitone,
      cmd1: typeof r.cmd1 === 'string' && r.cmd1.trim() ? r.cmd1 : '---',
      cmd2: typeof r.cmd2 === 'string' && r.cmd2.trim() ? r.cmd2 : '---',
      active: typeof r.active === 'boolean' ? r.active : i <= 2,
    };
  });
};

const createDefaultWaveSamples = () =>
  Array.from({ length: 32 }, (_, i) => Math.round(7.5 + 7.5 * Math.sin((i / 32) * Math.PI * 2)));

export default function App() {
  const [activeTab, setActiveTab] = useState('tracker');

  const [song, setSong] = useState(() => createInitialSong());
  const [rawTableSteps, setRawTableSteps] = useState(() => createDefaultTableRows());
  const [groove, setGroove] = useState([6, 6]);
  const [bpm, setBpm] = useState(120);
  const [rootNote, setRootNote] = useState(0);
  const [octave, setOctave] = useState(4);
  const [waveSamples, setWaveSamples] = useState(() => createDefaultWaveSamples());

  const audioCtxRef = useRef(null);

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const tableSteps = normalizeTableRows(rawTableSteps);

  const setTableSteps = useCallback((valOrFn) => {
    setRawTableSteps((prev) => {
      const current = normalizeTableRows(prev);
      const next = typeof valOrFn === 'function' ? valOrFn(current) : valOrFn;
      return normalizeTableRows(next);
    });
  }, []);

  const safeGroove = Array.isArray(groove)
    ? [
        typeof groove[0] === 'number' && !Number.isNaN(groove[0]) ? groove[0] : 6,
        typeof groove[1] === 'number' && !Number.isNaN(groove[1]) ? groove[1] : 6,
      ]
    : [6, 6];

  const safeWaveSamples =
    Array.isArray(waveSamples) && waveSamples.length === 32
      ? waveSamples
      : createDefaultWaveSamples();

  return (
    <div className="min-h-screen bg-black text-emerald-400 font-mono relative selection:bg-emerald-500 selection:text-black">
      <MatrixRain />

      <header className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-emerald-500/40 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-6 h-6 text-emerald-400 animate-pulse" />
            <div>
              <h1 className="text-base md:text-lg font-bold tracking-widest text-emerald-300">
                LSDJ // MATRIX HEX ARCHITECT
              </h1>
              <p className="text-[11px] text-emerald-500/80">
                DMG-01 AUDIO WORKSTATION
              </p>
            </div>
          </div>
        </div>

        <nav className="max-w-7xl mx-auto mt-3 flex flex-wrap gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold tracking-wider rounded border transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-500 text-black border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.5)]'
                  : 'bg-black/70 text-emerald-400 border-emerald-500/30 hover:border-emerald-400/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto p-4 md:p-6">
        {activeTab === 'tracker' && (
          <SongTracker
            ensureAudio={ensureAudio}
            song={song}
            setSong={setSong}
            songData={song}
            setSongData={setSong}
            bpm={bpm}
            setBpm={setBpm}
            groove={safeGroove}
            setGroove={setGroove}
            grooveEven={safeGroove[0]}
            setGrooveEven={(even) => setGroove((prev) => [even, prev?.[1] ?? 6])}
            grooveOdd={safeGroove[1]}
            setGrooveOdd={(odd) => setGroove((prev) => [prev?.[0] ?? 6, odd])}
            tableSteps={tableSteps}
            setTableSteps={setTableSteps}
            tableRows={tableSteps}
            waveSamples={safeWaveSamples}
            setWaveSamples={setWaveSamples}
          />
        )}

        {activeTab === 'tables' && (
          <TableArchitect
            ensureAudio={ensureAudio}
            rootNote={rootNote}
            setRootNote={setRootNote}
            octave={octave}
            setOctave={setOctave}
            bpm={bpm}
            setBpm={setBpm}
            tableSteps={tableSteps}
            setTableSteps={setTableSteps}
            tableRows={tableSteps}
            setTableRows={setTableSteps}
          />
        )}

        {activeTab === 'groove' && (
          <GrooveSync
            groove={safeGroove}
            setGroove={setGroove}
            grooveEven={safeGroove[0]}
            setGrooveEven={(even) => setGroove((prev) => [even, prev?.[1] ?? 6])}
            grooveOdd={safeGroove[1]}
            setGrooveOdd={(odd) => setGroove((prev) => [prev?.[0] ?? 6, odd])}
            bpm={bpm}
            setBpm={setBpm}
          />
        )}

        {activeTab === 'synth' && (
          <DrumWaveLab
            ensureAudio={ensureAudio}
            waveSamples={safeWaveSamples}
            setWaveSamples={setWaveSamples}
          />
        )}

        {activeTab === 'grimoire' && <CommandGrimoire />}

        {activeTab === 'export' && (
          <ExportStudio
            song={song}
            songData={song}
            tableSteps={tableSteps}
            tableRows={tableSteps}
            groove={safeGroove}
            grooveEven={safeGroove[0]}
            grooveOdd={safeGroove[1]}
            bpm={bpm}
            waveSamples={safeWaveSamples}
            rootNote={rootNote}
            octave={octave}
            songState={{
              songData: song,
              tableRows: tableSteps,
              grooveEven: safeGroove[0],
              grooveOdd: safeGroove[1],
              bpm,
              waveSamples: safeWaveSamples,
              rootNote,
              octave,
            }}
          />
        )}
      </main>
    </div>
  );
}