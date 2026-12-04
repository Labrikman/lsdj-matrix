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
export const createInitialSongData = () => {
  const phrases = {};
  const chains = {};

  // --- PHRASE 00 : Arpège Lead PU1 (utilise I00 + Table 00) ---
  const p0 = createEmptyPhrase();
  p0[0] = { note: 60, inst: 0, cmd: 'A', val: '00' }; // C-4
  p0[4] = { note: 63, inst: 0, cmd: 'V', val: '42' }; // D#4
  p0[8] = { note: 67, inst: 0, cmd: 'A', val: '00' }; // G-4
  p0[12] = { note: 65, inst: 0, cmd: 'V', val: '53' }; // F-4
  phrases[0] = p0;

  // --- PHRASE 01 : Variation Lead PU1 ---
  const p1 = createEmptyPhrase();
  p1[0] = { note: 68, inst: 0, cmd: 'A', val: '00' }; // G#4
  p1[4] = { note: 67, inst: 0, cmd: 'V', val: '42' }; // G-4
  p1[8] = { note: 63, inst: 0, cmd: 'A', val: '00' }; // D#4
  p1[12] = { note: 62, inst: 0, cmd: 'P', val: 'FE' }; // D-4
  phrases[1] = p1;

  // --- PHRASE 02 : Contre-mélodie PU2 (I01 Pulse 25%) ---
  const p2 = createEmptyPhrase();
  p2[0] = { note: 72, inst: 1, cmd: 'E', val: 'A4' }; // C-5
  p2[3] = { note: 70, inst: 1, cmd: 'E', val: '83' }; // A#4
  p2[6] = { note: 67, inst: 1, cmd: 'E', val: 'A4' }; // G-4
  p2[8] = { note: 63, inst: 1, cmd: 'E', val: 'A5' }; // D#4
  p2[12] = { note: 67, inst: 1, cmd: 'V', val: '62' }; // G-4
  p2[14] = { note: 70, inst: 1, cmd: 'E', val: '93' }; // A#4
  phrases[2] = p2;

  // --- PHRASE 03 : Ligne de Basse Custom Wave (I02 Wave 00) ---
  const p3 = createEmptyPhrase();
  const bassNotes = [36, 36, 48, 36, 39, 39, 51, 39, 43, 43, 55, 43, 41, 41, 43, 46];
  bassNotes.forEach((n, idx) => {
    p3[idx] = {
      note: n,
      inst: 2,
      cmd: idx % 4 === 2 ? 'K' : '',
      val: idx % 4 === 2 ? '04' : '00'
    };
  });
  phrases[3] = p3;

  // --- PHRASE 04 : Rythmique Chiptune (I03 Noise/Drum : C-3=Kick, D-3=Snare, F#4=Hat) ---
  const p4 = createEmptyPhrase();
  for (let s = 0; s < 16; s++) {
    if (s === 0 || s === 6 || s === 8 || s === 14) {
      p4[s] = { note: 48, inst: 3, cmd: 'P', val: 'E4' }; // Kick
    } else if (s === 4 || s === 12) {
      p4[s] = { note: 50, inst: 3, cmd: 'E', val: 'F3' }; // Snare
    } else if (s % 2 === 0) {
      p4[s] = { note: 78, inst: 3, cmd: 'K', val: '02' }; // Hi-Hat fermé
    }
  }
  phrases[4] = p4;

  // --- CHAINS (00..03) ---
  const c0 = createEmptyChain();
  c0[0] = 0;
  c0[1] = 1;
  chains[0] = c0;

  const c1 = createEmptyChain();
  c1[0] = 2;
  c1[1] = 2;
  chains[1] = c1;

  const c2 = createEmptyChain();
  c2[0] = 3;
  c2[1] = 3;
  chains[2] = c2;

  const c3 = createEmptyChain();
  c3[0] = 4;
  c3[1] = 4;
  chains[3] = c3;

  // --- SONG GRID (4 colonnes : PU1, PU2, WAV, NOI) ---
  const songRows = [
    { PU1: 0, PU2: null, WAV: 2, NOI: 3 },
    { PU1: 0, PU2: 1, WAV: 2, NOI: 3 }
  ];

  return {
    songRows,
    chains,
    phrases
  };
};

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