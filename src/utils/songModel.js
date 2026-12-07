// ============================================================================
// MODÈLE DE DONNÉES SONG LSDJ (SONG GRID, CHAINS, PHRASES 4 CANAUX)
// ============================================================================

import { NOTES } from './musicMath';

export const CHANNELS = ['PU1', 'PU2', 'WAV', 'NOI'];

export const INSTRUMENTS = [
  { id: 0, hex: '00', name: 'I00 PULSE ARP (TABLE 00)', channel: 'PU1/PU2' },
  { id: 1, hex: '01', name: 'I01 PULSE LEAD (25%)', channel: 'PU1/PU2' },
  { id: 2, hex: '02', name: 'I02 CUSTOM WAVE (WAVE 00)', channel: 'WAV' },
  { id: 3, hex: '03', name: 'I03 DRUM KIT (KICK/SNARE/HAT)', channel: 'NOI' }
];

/**
 * Formate une note MIDI (ex: 60) en notation LSDJ ("C-4", "F#3") ou "---".
 */
export const formatMidiNote = (midi) => {
  if (midi === null || midi === undefined || midi < 0) return '---';
  const noteName = NOTES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return noteName.length === 2 ? `${noteName}${octave}` : `${noteName}-${octave}`;
};

/**
 * Crée une Phrase vide de 16 steps (00 -> 0F).
 */
export const createEmptyPhrase = () =>
  Array.from({ length: 16 }, () => ({
    note: null, // null = ---, sinon numéro MIDI (36..95)
    inst: null, // null = --, sinon 0..3
    cmd: '',    // '' = -, sinon lettre 'A'..'Z'
    val: '00'   // octet hexadécimal '00'..'FF'
  }));

/**
 * Crée une Chain vide de 16 emplacements (null = --, sinon index de phrase 0..63).
 */
export const createEmptyChain = () => Array.from({ length: 16 }, () => null);

/**
 * Crée un morceau chiptune Matrix pré-arrangé sur les 4 canaux (PU1, PU2, WAV, NOI)
 * prêt à être écouté, édité et exporté immédiatement.
 */
export function createInitialSongData() {
  const makeStep = (note, inst = null, cmd = '', val = '00') => ({
    note,
    inst,
    cmd,
    val
  });

  // --- PHRASES PU1 : Lead froid & hypnotique (Inst 00 = Pulse 50%) ---
  // Phrase 00 : Motif principal tendu (C4, Eb4, G4, Ab4)
  const phrasePu1A = [
    makeStep(60, 0), makeStep(null), makeStep(63, 0), makeStep(null),
    makeStep(67, 0), makeStep(null), makeStep(68, 0), makeStep(67, 0),
    makeStep(60, 0), makeStep(null), makeStep(63, 0), makeStep(65, 0),
    makeStep(67, 0), makeStep(null), makeStep(63, 0), makeStep(62, 0, 'P', '04'),
  ];

  // Phrase 01 : Variation / montée dark sur la 2e ligne
  const phrasePu1B = [
    makeStep(60, 0), makeStep(null), makeStep(63, 0), makeStep(null),
    makeStep(68, 0), makeStep(null), makeStep(70, 0), makeStep(68, 0),
    makeStep(67, 0), makeStep(null), makeStep(63, 0), makeStep(62, 0),
    makeStep(60, 0), makeStep(62, 0), makeStep(63, 0), makeStep(67, 0),
  ];

  // --- PHRASES PU2 : Réponse / contre-mélodie tranchante (Inst 01 = Pulse 25%) ---
  const phrasePu2A = [
    makeStep(null), makeStep(null), makeStep(null), makeStep(null),
    makeStep(72, 1), makeStep(null), makeStep(75, 1), makeStep(null),
    makeStep(null), makeStep(null), makeStep(74, 1), makeStep(null),
    makeStep(72, 1), makeStep(null), makeStep(68, 1), makeStep(67, 1),
  ];

  const phrasePu2B = [
    makeStep(null), makeStep(null), makeStep(75, 1), makeStep(null),
    makeStep(72, 1), makeStep(null), makeStep(70, 1), makeStep(null),
    makeStep(68, 1), makeStep(null), makeStep(67, 1), makeStep(null),
    makeStep(63, 1), makeStep(65, 1), makeStep(67, 1), makeStep(72, 1),
  ];

  // --- PHRASES WAV : Basse martiale Dark Electro (Inst 02 = Wave) ---
  // Notes graves : C2 = 36, Eb2 = 39, F2 = 41, G2 = 43, Ab2 = 44, C3 = 48
  const phraseWavA = [
    makeStep(36, 2), makeStep(48, 2), makeStep(36, 2), makeStep(48, 2),
    makeStep(36, 2), makeStep(48, 2), makeStep(43, 2), makeStep(36, 2),
    makeStep(36, 2), makeStep(48, 2), makeStep(39, 2), makeStep(48, 2),
    makeStep(41, 2), makeStep(43, 2), makeStep(44, 2), makeStep(43, 2),
  ];

  const phraseWavB = [
    makeStep(44, 2), makeStep(48, 2), makeStep(44, 2), makeStep(43, 2),
    makeStep(41, 2), makeStep(48, 2), makeStep(41, 2), makeStep(39, 2),
    makeStep(36, 2), makeStep(48, 2), makeStep(36, 2), makeStep(43, 2),
    makeStep(36, 2), makeStep(39, 2), makeStep(43, 2), makeStep(48, 2),
  ];

  // --- PHRASES NOI : Percussions industrielles (Inst 03 = Noise) ---
  // Kick = 36, Snare = 52, Closed Hat = 72, Open Hat = 66
  const phraseNoiA = [
    makeStep(36, 3), makeStep(72, 3), makeStep(72, 3), makeStep(72, 3),
    makeStep(52, 3), makeStep(72, 3), makeStep(66, 3, 'K', '03'), makeStep(72, 3),
    makeStep(36, 3), makeStep(72, 3), makeStep(36, 3), makeStep(72, 3),
    makeStep(52, 3), makeStep(72, 3), makeStep(66, 3, 'K', '03'), makeStep(72, 3),
  ];

  const phraseNoiB = [
    makeStep(36, 3), makeStep(72, 3), makeStep(72, 3), makeStep(36, 3),
    makeStep(52, 3), makeStep(72, 3), makeStep(66, 3, 'K', '03'), makeStep(52, 3),
    makeStep(36, 3), makeStep(72, 3), makeStep(36, 3), makeStep(72, 3),
    makeStep(52, 3), makeStep(52, 3), makeStep(66, 3, 'K', '03'), makeStep(52, 3),
  ];

  const chains = {
    0: [0, null, null, null, null, null, null, null],
    1: [1, null, null, null, null, null, null, null],
    2: [2, null, null, null, null, null, null, null],
    3: [3, null, null, null, null, null, null, null],
    4: [4, null, null, null, null, null, null, null],
    5: [5, null, null, null, null, null, null, null],
    6: [6, null, null, null, null, null, null, null],
    7: [7, null, null, null, null, null, null, null],
  };

  const phrases = {
    0: phrasePu1A,
    1: phrasePu1B,
    2: phrasePu2A,
    3: phrasePu2B,
    4: phraseWavA,
    5: phraseWavB,
    6: phraseNoiA,
    7: phraseNoiB,
  };

  const songRows = [
    { PU1: 0, PU2: 2, WAV: 4, NOI: 6 },
    { PU1: 1, PU2: 3, WAV: 5, NOI: 7 },
    { PU1: null, PU2: null, WAV: null, NOI: null },
    { PU1: null, PU2: null, WAV: null, NOI: null },
    { PU1: null, PU2: null, WAV: null, NOI: null },
    { PU1: null, PU2: null, WAV: null, NOI: null },
    { PU1: null, PU2: null, WAV: null, NOI: null },
    { PU1: null, PU2: null, WAV: null, NOI: null },
  ];

  return {
    songRows,
    chains,
    phrases,
  };
}

/**
 * Clone profond d'une phrase (16 steps).
 */
export const clonePhrase = (phrase) =>
  (phrase || createEmptyPhrase()).map((step) => ({ ...step }));

/**
 * Transpose toutes les notes non nulles d'une phrase de `deltaSemitones`.
 */
export const transposePhraseData = (phrase, deltaSemitones) =>
  (phrase || createEmptyPhrase()).map((step) => {
    if (step.note === null || step.note === undefined) return { ...step };
    const nextNote = Math.max(24, Math.min(95, step.note + deltaSemitones));
    return { ...step, note: nextNote };
  });

/**
 * Trouve le premier index disponible (0..max-1) dans un dictionnaire { [id]: val }.
 */
export const findNextAvailableId = (mapObj, max = 64) => {
  for (let i = 0; i < max; i++) {
    if (!mapObj[i]) return i;
  }
  return 0;
};

// Alias de compatibilité utilisé par l’interface principale.
export const createInitialSong = createInitialSongData;