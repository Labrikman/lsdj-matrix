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
  Sliders
} from 'lucide-react';
import { toHex } from '../utils/musicMath';
import {
  CHANNELS,
  INSTRUMENTS,
  formatMidiNote,
  createEmptyPhrase,
  createEmptyChain,
  clonePhrase,
  transposePhraseData,
  findNextAvailableId
} from '../utils/songModel';
import { LsdjTrackerPlayer, scheduleChannelStep } from '../utils/trackerEngine';

// Mappage clavier AZERTY & QWERTY -> demi-tons chromatiques (mode piano tracker)
const KEYBOARD_NOTE_MAP = {
  // Rangée inférieure (Do -> Mi supérieur)
  w: 0, z: 0, s: 1, x: 2, d: 3, c: 4, v: 5, g: 6, b: 7, h: 8, n: 9, j: 10, m: 11, ',': 12,
  // Rangée supérieure (Do +1 octave -> Sol +1 octave)
  a: 12, q: 12, '2': 13, é: 13, e: 14, '3': 15, '"': 15, r: 16, t: 17, '5': 18, '(': 18, y: 19, '6': 20, '-': 20, u: 21, '7': 22, è: 22, i: 23, o: 24
};

export default function SongTracker({
  ensureAudio,
  songData,
  setSongData,
  bpm,
  setBpm,
  grooveEven,
  grooveOdd,
  tableRows,
  waveSamples
}) {
  // Sélection courante dans l'éditeur
  const [selectedSongRow, setSelectedSongRow] = useState(0);
  const [selectedChannel, setSelectedChannel] = useState('PU1');
  const [selectedChainRow, setSelectedChainRow] = useState(0);
  const [selectedStep, setSelectedStep] = useState(0);

  // Paramètres de saisie rapide
  const [inputOctave, setInputOctave] = useState(4);
  const [activeInstrument, setActiveInstrument] = useState(0);
  const [clipboardPhrase, setClipboardPhrase] = useState(null);

  // Mixeur Mute / Solo
  const [mutedChannels, setMutedChannels] = useState({ PU1: false, PU2: false, WAV: false, NOI: false });
  const [soloChannel, setSoloChannel] = useState(null);

  // État de lecture temps réel
  const [isPlaying, setIsPlaying] = useState(false);
  const [playMode, setPlayMode] = useState('song');
  const [playPos, setPlayPos] = useState({ songRow: -1, chainRow: -1, phraseStep: -1 });

  // Référence vers l'état frais pour le scheduler audio
  const latestStateRef = useRef({});
  latestStateRef.current = {
    songData,
    bpm,
    grooveEven,
    grooveOdd,
    tableRows,
    waveSamples,
    mutedChannels,
    soloChannel
  };

  const playerRef = useRef(null);

  useEffect(() => {
    playerRef.current = new LsdjTrackerPlayer({
      ensureAudio,
      getState: () => latestStateRef.current,
      onPositionChange: (pos) => setPlayPos(pos),
      onStop: () => {
        setIsPlaying(false);
        setPlayPos({ songRow: -1, chainRow: -1, phraseStep: -1 });
      }
    });

    return () => {
      if (playerRef.current) playerRef.current.stop(false);
    };
  }, [ensureAudio]);

  // Synchronisation automatique de l'instrument par défaut lors du changement de canal
  const selectChannelAndAutoInst = (ch) => {
    setSelectedChannel(ch);
    if (ch === 'PU1') setActiveInstrument(0);
    else if (ch === 'PU2') setActiveInstrument(1);
    else if (ch === 'WAV') setActiveInstrument(2);
    else if (ch === 'NOI') setActiveInstrument(3);
  };

  // IDs actifs (Chain & Phrase en cours d'édition)
  const activeChainId = useMemo(() => {
    const row = songData.songRows[selectedSongRow];
    return row ? row[selectedChannel] : null;
  }, [songData.songRows, selectedSongRow, selectedChannel]);

  const activeChain = useMemo(() => {
    if (activeChainId === null || activeChainId === undefined) return null;
    return songData.chains[activeChainId] || null;
  }, [songData.chains, activeChainId]);

  const activePhraseId = useMemo(() => {
    if (!activeChain) return null;
    return activeChain[selectedChainRow];
  }, [activeChain, selectedChainRow]);

  const activePhrase = useMemo(() => {
    if (activePhraseId === null || activePhraseId === undefined) return null;
    return songData.phrases[activePhraseId] || null;
  }, [songData.phrases, activePhraseId]);

  // Contrôles Transport
  const handlePlay = (mode) => {
    setPlayMode(mode);
    setIsPlaying(true);
    playerRef.current?.start({
      mode,
      startSongRow: selectedSongRow,
      startChainRow: mode === 'chain' ? selectedChainRow : 0
    });
  };

  const handleStop = () => {
    playerRef.current?.stop(true);
  };

  // Pré-écoute instantanée d'une note saisie
  const previewStepAudio = useCallback(
    (stepObj) => {
      const ctx = ensureAudio();
      if (!ctx || !stepObj || stepObj.note === null) return;
      scheduleChannelStep({
        ctx,
        channel: selectedChannel,
        stepData: stepObj,
        time: ctx.currentTime,
        stepDurationSec: 0.18,
        tableRows,
        waveSamples
      });
    },
    [ensureAudio, selectedChannel, tableRows, waveSamples]
  );

  // --- ACTIONS SONG GRID ---
  const setSongCellChain = (rowIdx, ch, newChainId) => {
    setSongData((prev) => {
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
    const nextCId = findNextAvailableId(songData.chains, 32);
    setSongCellChain(rowIdx, ch, nextCId);
    setSelectedSongRow(rowIdx);
    selectChannelAndAutoInst(ch);
    setSelectedChainRow(0);
  };

  const addSongRow = () => {
    setSongData((prev) => ({
      ...prev,
      songRows: [...prev.songRows, { PU1: null, PU2: null, WAV: null, NOI: null }]
    }));
    setSelectedSongRow(songData.songRows.length);
  };

  const duplicateSongRow = () => {
    const current = songData.songRows[selectedSongRow];
    if (!current) return;
    setSongData((prev) => {
      const copy = [...prev.songRows];
      copy.splice(selectedSongRow + 1, 0, { ...current });
      return { ...prev, songRows: copy };
    });
    setSelectedSongRow(selectedSongRow + 1);
  };

  const removeSongRow = (idx) => {
    if (songData.songRows.length <= 1) return;
    setSongData((prev) => ({
      ...prev,
      songRows: prev.songRows.filter((_, i) => i !== idx)
    }));
    setSelectedSongRow(Math.max(0, idx - 1));
  };

  // --- ACTIONS CHAIN EDITOR ---
  const setChainSlotPhrase = (slotIdx, newPhraseId) => {
    if (activeChainId === null || activeChainId === undefined) return;
    setSongData((prev) => {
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
    const nextPId = findNextAvailableId(songData.phrases, 64);
    setChainSlotPhrase(slotIdx, nextPId);
    setSelectedChainRow(slotIdx);
  };

  // --- ACTIONS PHRASE EDITOR ---
  const updatePhraseStep = useCallback(
    (stepIdx, patch, shouldPreview = false) => {
      if (activePhraseId === null || activePhraseId === undefined) return;
      setSongData((prev) => {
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
    [activePhraseId, setSongData, previewStepAudio]
  );

  const handleTransposeActivePhrase = (delta) => {
    if (activePhraseId === null || activePhraseId === undefined || !activePhrase) return;
    setSongData((prev) => ({
      ...prev,
      phrases: {
        ...prev.phrases,
        [activePhraseId]: transposePhraseData(activePhrase, delta)
      }
    }));
  };

  const handleClearActivePhrase = () => {
    if (activePhraseId === null || activePhraseId === undefined) return;
    setSongData((prev) => ({
      ...prev,
      phrases: {
        ...prev.phrases,
        [activePhraseId]: createEmptyPhrase()
      }
    }));
  };

  const handlePastePhrase = () => {
    if (activePhraseId === null || activePhraseId === undefined || !clipboardPhrase) return;
    setSongData((prev) => ({
      ...prev,
      phrases: {
        ...prev.phrases,
        [activePhraseId]: clonePhrase(clipboardPhrase)
      }
    }));
  };

  // Saisie rapide au clavier piano sur la grille Phrase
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
      updatePhraseStep(
        selectedStep,
        { note: midi, inst: activeInstrument },
        true
      );
      setSelectedStep((s) => (s + 1) % 16);
    }
  };

  const toggleMute = (ch) => {
    setMutedChannels((prev) => ({ ...prev, [ch]: !prev[ch] }));
  };

  const toggleSolo = (ch) => {
    setSoloChannel((prev) => (prev === ch ? null : ch));
  };

  return (
    <div className="space-y-6">
      {/* EN-TÊTE & BARRE DE TRANSPORT */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#00FF41]/30 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
            <Music className="w-5 h-5" />
            SONG TRACKER 4-CH // SÉQUENCEUR LSDJ
          </h2>
          <p className="text-xs text-[#00FF41]/70 mt-1">
            Composez votre morceau sur les 4 canaux Game Boy (<code className="text-[#00FF41]">PU1 • PU2 • WAV • NOI</code>), écoutez-le en direct puis exportez-le en <code className="text-[#00FF41]">.sav / .lsdsng</code>.
          </p>
        </div>

        {/* Boutons Transport + BPM + Octave */}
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

          <div className="flex items-center gap-2 bg-black/80 border border-[#00FF41]/40 rounded px-2.5 py-1.5 text-xs">
            <span className="text-[#00FF41]/70">BPM:</span>
            <input
              type="number"
              min="60"
              max="240"
              value={bpm}
              onChange={(e) => setBpm(Math.max(60, Math.min(240, Number(e.target.value) || 120)))}
              className="w-12 bg-transparent font-bold text-[#00FF41] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-black/80 border border-[#00FF41]/40 rounded px-2.5 py-1.5 text-xs">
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
        </div>
      </div>

      {/* BARRE MIXEUR 4 CANAUX (MUTE / SOLO) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {CHANNELS.map((ch) => {
          const isSelected = selectedChannel === ch;
          const isMuted = soloChannel ? soloChannel !== ch : mutedChannels[ch];
          return (
            <div
              key={ch}
              onClick={() => selectChannelAndAutoInst(ch)}
              className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between ${
                isSelected
                  ? 'bg-[#00FF41]/15 border-[#00FF41] shadow-[0_0_12px_rgba(0,255,65,0.2)]'
                  : 'bg-black/75 border-[#00FF41]/30 hover:border-[#00FF41]/60'
              }`}
            >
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
          );
        })}
      </div>

      {/* GRILLE PRINCIPALE : 1. SONG GRID | 2. CHAIN | 3. PHRASE EDITOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* COLONNE GAUCHE (5 cols) : SONG GRID + CHAIN EDITOR */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. SONG SCREEN (ARRANGEMENT GLOBAL) */}
          <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden">
            <div className="bg-[#00FF41]/15 px-3 py-2 border-b border-[#00FF41]/40 flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                SONG GRID (CHAINS)
              </span>
              <div className="flex items-center gap-1">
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
                  {songData.songRows.map((rowObj, rIdx) => {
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
                          const cid = rowObj[ch];
                          const isCellSelected =
                            selectedSongRow === rIdx && selectedChannel === ch;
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
                          {songData.songRows.length > 1 && (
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

            {/* Barre d'assignation rapide de la cellule Song sélectionnée */}
            <div className="bg-black/80 px-3 py-2 border-t border-[#00FF41]/30 flex items-center justify-between text-xs">
              <span className="text-[#00FF41]/75">
                Cellule [{toHex(selectedSongRow, 2)}:{selectedChannel}] :
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => createNewChainInCell(selectedSongRow, selectedChannel)}
                  className="px-2 py-1 rounded bg-[#00FF41]/20 border border-[#00FF41] text-[#00FF41] text-[11px] font-bold hover:bg-[#00FF41] hover:text-black cursor-pointer"
                >
                  + NEW CHAIN
                </button>
                {activeChainId !== null && activeChainId !== undefined && (
                  <button
                    onClick={() => setSongCellChain(selectedSongRow, selectedChannel, null)}
                    className="px-2 py-1 rounded border border-red-500/60 text-red-400 text-[11px] hover:bg-red-950 cursor-pointer"
                  >
                    VIDER (--)
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. CHAIN SCREEN (ENCHAÎNEMENT DE PHRASES) */}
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
                    playPos.songRow === selectedSongRow && playPos.chainRow === slotIdx;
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
                Aucune Chain assignée sur cette cellule. Cliquez sur <strong>+ NEW CHAIN</strong> ci-dessus.
              </div>
            )}

            {activeChain && (
              <div className="bg-black/80 px-3 py-2 border-t border-[#00FF41]/30 flex items-center justify-between text-xs">
                <span className="text-[#00FF41]/70">Slot {toHex(selectedChainRow, 2)} Phrase :</span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={activePhraseId ?? ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      setChainSlotPhrase(selectedChainRow, val);
                    }}
                    className="bg-black border border-[#00FF41]/50 rounded px-2 py-0.5 text-xs text-[#00FF41]"
                  >
                    <option value="">-- (Vide)</option>
                    {Object.keys(songData.phrases).map((pid) => (
                      <option key={pid} value={pid}>
                        Phrase {toHex(Number(pid), 2)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* COLONNE DROITE (7 cols) : PHRASE EDITOR 16 STEPS */}
        <div className="lg:col-span-7 bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden flex flex-col">
          <div className="bg-[#00FF41]/15 px-4 py-2.5 border-b border-[#00FF41]/40 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="flex items-center gap-2">
              <Sliders className="w-4 h-4" />
              PHRASE {activePhraseId !== null && activePhraseId !== undefined ? toHex(activePhraseId, 2) : '--'} // ÉDITEUR 16 STEPS
            </span>

            {activePhrase && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleTransposeActivePhrase(1)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-0.5 cursor-pointer"
                  title="Monter d'1 demi-ton"
                >
                  <ArrowUp className="w-3 h-3" /> +1
                </button>
                <button
                  onClick={() => handleTransposeActivePhrase(-1)}
                  className="px-2 py-1 rounded bg-black border border-[#00FF41]/50 text-[#00FF41] hover:bg-[#00FF41]/20 flex items-center gap-0.5 cursor-pointer"
                  title="Descendre d'1 demi-ton"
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
                  title="Copier la phrase"
                >
                  <Copy className="w-3 h-3" /> COPIER
                </button>
                {clipboardPhrase && (
                  <button
                    onClick={handlePastePhrase}
                    className="px-2 py-1 rounded bg-[#00FF41] text-black font-bold flex items-center gap-1 cursor-pointer"
                    title="Coller la phrase"
                  >
                    <ClipboardPaste className="w-3 h-3" /> COLLER
                  </button>
                )}
                <button
                  onClick={handleClearActivePhrase}
                  className="px-2 py-1 rounded border border-red-500/60 text-red-400 hover:bg-red-950 cursor-pointer"
                  title="Effacer toute la phrase"
                >
                  RAZ
                </button>
              </div>
            )}
          </div>

          {/* Barre d'instrument actif & aide clavier */}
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

          {/* Grille 16 Steps focusable au clavier */}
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
                      playPos.songRow === selectedSongRow &&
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
                        <td className="py-1 px-3 font-bold">
                          {toHex(sIdx, 2)}
                        </td>

                        {/* Colonne NOTE */}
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

                        {/* Colonne INSTRUMENT */}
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

                        {/* Colonne COMMANDE A-Z */}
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

                        {/* Colonne VALEUR HEX 00-FF */}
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

                        {/* Actions rapides */}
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
    </div>
  );
}