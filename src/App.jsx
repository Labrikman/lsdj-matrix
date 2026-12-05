import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Square, Repeat, Volume2, Terminal } from 'lucide-react';
import MatrixRain from './components/MatrixRain';
import SongTracker from './components/SongTracker';
import TableArchitect from './components/TableArchitect';
import GrooveSync from './components/GrooveSync';
import DrumWaveLab from './components/DrumWaveLab';
import CommandGrimoire from './components/CommandGrimoire';
import ExportStudio from './components/ExportStudio';
import { createInitialSong } from './utils/songModel';
import { TrackerEngine } from './utils/trackerEngine';

const TABS = [
  { id: 'tracker', label: '01 // SONG TRACKER' },
  { id: 'tables', label: '02 // TABLES & ARPS' },
  { id: 'groove', label: '03 // GROOVE & SYNC' },
  { id: 'synth', label: '04 // DRUMS & WAVE' },
  { id: 'grimoire', label: '05 // HEX GRIMOIRE' },
  { id: 'export', label: '06 // EXPORT .SAV / .GB' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('tracker');

  // État musical partagé entre tous les modules
  const [song, setSong] = useState(() => createInitialSong());
  const [tableSteps, setTableSteps] = useState(() =>
    Array.from({ length: 16 }, (_, i) => ({
      tsp: i === 0 ? '00' : i === 1 ? '03' : i === 2 ? '07' : '00',
      cmd1: i === 2 ? 'H' : '-',
      val1: i === 2 ? '00' : '00',
      cmd2: '-',
      val2: '00',
    }))
  );
  const [groove, setGroove] = useState([6, 6]);
  const [bpm, setBpm] = useState(140);
  const [waveSamples, setWaveSamples] = useState(() =>
    Array.from({ length: 32 }, (_, i) => Math.round(7.5 + 7.5 * Math.sin((i / 32) * Math.PI * 2)))
  );

  // État global persistant du séquenceur
  const [isPlaying, setIsPlaying] = useState(false);
  const [playMode, setPlayMode] = useState('song'); // 'song' | 'chain'
  const [selectedChain, setSelectedChain] = useState(0);
  const [mutedChannels, setMutedChannels] = useState({ PU1: false, PU2: false, WAV: false, NOI: false });
  const [playbackPos, setPlaybackPos] = useState({ songRow: 0, chainSlot: 0, step: 0 });

  const engineRef = useRef(null);
  const latestStateRef = useRef({ song, tableSteps, groove, bpm, waveSamples, mutedChannels, selectedChain });

  const toHex2 = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return '00';
    return Math.floor(num).toString(16).toUpperCase().padStart(2, '0');
  };

  useEffect(() => {
    latestStateRef.current = { song, tableSteps, groove, bpm, waveSamples, mutedChannels, selectedChain };
    if (engineRef.current && engineRef.current.updateLiveParams) {
      engineRef.current.updateLiveParams(latestStateRef.current);
    }
  }, [song, tableSteps, groove, bpm, waveSamples, mutedChannels, selectedChain]);

  // Nettoyage uniquement au démontage complet de l'application
  useEffect(() => {
    return () => {
      if (engineRef.current) {
        engineRef.current.stop();
      }
    };
  }, []);

  const stopPlayback = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.stop();
    }
    setIsPlaying(false);
  }, []);

  const startPlayback = useCallback((mode = playMode, startSongRow = 0, startChainRow = 0) => {
    if (!engineRef.current) {
      engineRef.current = new TrackerEngine({
        onStep: (pos) =>
          setPlaybackPos((prev) => ({
            ...prev,
            ...(pos && typeof pos === 'object' ? pos : {}),
          })),
        onStop: () => setIsPlaying(false),
      });
    }
    setPlayMode(mode);
    engineRef.current.start({
      ...latestStateRef.current,
      mode,
      startSongRow,
      startChainRow,
    });
    setIsPlaying(true);
  }, [playMode]);

  const previewStep = useCallback((args) => {
    engineRef.current?.previewStep(args);
  }, []);

  const togglePlayback = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback(playMode);
    }
  }, [isPlaying, playMode, startPlayback, stopPlayback]);

  // Raccourci clavier global : Barre Espace (ignorer si saisie dans un champ texte/select)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === 'Space') {
        const tag = e.target?.tagName?.toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          e.target?.isContentEditable;

        if (!isEditable) {
          e.preventDefault();
          togglePlayback();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlayback]);

  const toggleMute = (ch) => {
    setMutedChannels((prev) => ({ ...prev, [ch]: !prev[ch] }));
  };

  return (
    <div className="min-h-screen bg-black text-emerald-400 font-mono relative selection:bg-emerald-500 selection:text-black">
      <MatrixRain />

      {/* Barre de navigation + Transport global persistant */}
      <header className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-emerald-500/40 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-6 h-6 text-emerald-400 animate-pulse" />
            <div>
              <h1 className="text-base md:text-lg font-bold tracking-widest text-emerald-300">
                LSDJ // MATRIX HEX ARCHITECT
              </h1>
              <p className="text-[11px] text-emerald-500/80">
                DMG-01 AUDIO WORKSTATION • [ESPACE] PLAY/STOP
              </p>
            </div>
          </div>

          {/* Contrôles de transport persistants */}
          <div className="flex items-center gap-2 bg-emerald-950/50 border border-emerald-500/40 rounded px-3 py-1.5">
            <button
              onClick={() => (isPlaying && playMode === 'song' ? stopPlayback() : startPlayback('song'))}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition ${
                isPlaying && playMode === 'song'
                  ? 'bg-emerald-400 text-black shadow-[0_0_12px_rgba(52,211,153,0.7)]'
                  : 'bg-emerald-900/60 text-emerald-300 hover:bg-emerald-800'
              }`}
              title="Lire le morceau complet (ou touche Espace)"
            >
              {isPlaying && playMode === 'song' ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              SONG
            </button>

            <button
              onClick={() => (isPlaying && playMode === 'chain' ? stopPlayback() : startPlayback('chain'))}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition ${
                isPlaying && playMode === 'chain'
                  ? 'bg-emerald-400 text-black shadow-[0_0_12px_rgba(52,211,153,0.7)]'
                  : 'bg-emerald-900/60 text-emerald-300 hover:bg-emerald-800'
              }`}
              title="Boucler la Chain sélectionnée"
            >
              <Repeat className="w-3.5 h-3.5" />
              CHAIN
            </button>

            {isPlaying && (
              <button
                onClick={stopPlayback}
                className="px-2 py-1 rounded text-xs font-bold bg-red-950/80 text-red-400 border border-red-500/40 hover:bg-red-900/60"
              >
                STOP
              </button>
            )}

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-emerald-500/30 text-xs">
              <Volume2 className={`w-3.5 h-3.5 ${isPlaying ? 'text-emerald-400 animate-bounce' : 'text-emerald-700'}`} />
              <span className="text-emerald-300">
                ROW:{toHex2(playbackPos?.songRow)} | STP:{toHex2(playbackPos?.step)}
              </span>
              <span className="text-emerald-500">{bpm} BPM</span>
            </div>
          </div>
        </div>

        {/* Onglets de navigation */}
        <nav className="max-w-7xl mx-auto mt-3 flex flex-wrap gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold tracking-wider rounded border transition ${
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

      {/* Contenu principal (les onglets sont montés/démontés sans couper le séquenceur de App.jsx) */}
      <main className="relative z-10 max-w-7xl mx-auto p-4 md:p-6">
        {activeTab === 'tracker' && (
          <SongTracker
            song={song}
            setSong={setSong}
            isPlaying={isPlaying}
            playMode={playMode}
            onStart={startPlayback}
            onStop={stopPlayback}
            playbackPos={playbackPos}
            mutedChannels={mutedChannels}
            onToggleMute={toggleMute}
            onPreviewStep={previewStep}
            bpm={bpm}
            setBpm={setBpm}
            grooveEven={groove[0]}
            grooveOdd={groove[1]}
            tableRows={tableSteps}
            waveSamples={waveSamples}
          />
        )}

      {activeTab === 'tables' && (
        <TableArchitect
          tableSteps={tableSteps}
          setTableSteps={setTableSteps}
          tableRows={tableSteps}
          setTableRows={setTableSteps}
        />
      )}

        {activeTab === 'groove' && (
          <GrooveSync
            groove={groove}
            setGroove={setGroove}
            grooveEven={groove[0]}
            setGrooveEven={(even) => setGroove(([, odd]) => [even, odd])}
            grooveOdd={groove[1]}
            setGrooveOdd={(odd) => setGroove(([even]) => [even, odd])}
            bpm={bpm}
            setBpm={setBpm}
          />
        )}

        {activeTab === 'synth' && (
          <DrumWaveLab waveSamples={waveSamples} setWaveSamples={setWaveSamples} />
        )}

        {activeTab === 'grimoire' && <CommandGrimoire />}

        {activeTab === 'export' && (
          <ExportStudio
            song={song}
            tableSteps={tableSteps}
            groove={groove}
            bpm={bpm}
            waveSamples={waveSamples}
          />
        )}
      </main>
    </div>
  );
}