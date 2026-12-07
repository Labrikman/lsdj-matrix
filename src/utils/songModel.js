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

  // ==========================================================================
  // 1. WAV : ROLLING SYNTHWAVE BASSLINE EN DOUBLES CROCHES (Inst 02)
  // Progression sombre : Dm (D2=38/D3=50) -> Bb (Bb1=34/Bb2=46) -> Gm (G1=31/G2=43) -> A (A1=33/A2=45)
  // ==========================================================================
  const bassDm = [
    makeStep(38, 2), makeStep(38, 2), makeStep(50, 2), makeStep(38, 2),
    makeStep(38, 2), makeStep(50, 2), makeStep(38, 2), makeStep(45, 2),
    makeStep(38, 2), makeStep(38, 2), makeStep(50, 2), makeStep(38, 2),
    makeStep(41, 2), makeStep(38, 2), makeStep(45, 2), makeStep(38, 2),
  ];

  const bassBb = [
    makeStep(34, 2), makeStep(34, 2), makeStep(46, 2), makeStep(34, 2),
    makeStep(34, 2), makeStep(46, 2), makeStep(34, 2), makeStep(41, 2),
    makeStep(34, 2), makeStep(34, 2), makeStep(46, 2), makeStep(34, 2),
    makeStep(38, 2), makeStep(34, 2), makeStep(41, 2), makeStep(34, 2),
  ];

  const bassGm = [
    makeStep(31, 2), makeStep(31, 2), makeStep(43, 2), makeStep(31, 2),
    makeStep(31, 2), makeStep(43, 2), makeStep(31, 2), makeStep(38, 2),
    makeStep(31, 2), makeStep(31, 2), makeStep(43, 2), makeStep(31, 2),
    makeStep(34, 2), makeStep(31, 2), makeStep(38, 2), makeStep(34, 2),
  ];

  const bassA = [
    makeStep(33, 2), makeStep(33, 2), makeStep(45, 2), makeStep(33, 2),
    makeStep(33, 2), makeStep(45, 2), makeStep(33, 2), makeStep(40, 2),
    makeStep(33, 2), makeStep(33, 2), makeStep(45, 2), makeStep(33, 2),
    makeStep(37, 2), makeStep(33, 2), makeStep(40, 2), makeStep(37, 2), // C# (tierce majeure tendue vers Dm)
  ];

  // ==========================================================================
  // 2. PU1 : ARPÈGE / LEAD DARKSYNTH EN RÉ MINEUR HARMONIQUE (Inst 00)
  // Notes : D4=62, E4=64, F4=65, G4=67, A4=69, Bb4=70, C#5=73, D5=74
  // ==========================================================================
  const arpDm = [
    makeStep(62, 0), makeStep(65, 0), makeStep(69, 0), makeStep(74, 0),
    makeStep(69, 0), makeStep(65, 0), makeStep(70, 0), makeStep(69, 0),
    makeStep(62, 0), makeStep(65, 0), makeStep(69, 0), makeStep(74, 0),
    makeStep(73, 0), makeStep(69, 0), makeStep(65, 0), makeStep(64, 0),
  ];

  const arpBb = [
    makeStep(58, 0), makeStep(62, 0), makeStep(65, 0), makeStep(70, 0),
    makeStep(65, 0), makeStep(62, 0), makeStep(69, 0), makeStep(65, 0),
    makeStep(58, 0), makeStep(62, 0), makeStep(65, 0), makeStep(70, 0),
    makeStep(69, 0), makeStep(65, 0), makeStep(62, 0), makeStep(60, 0),
  ];

  const arpGm = [
    makeStep(55, 0), makeStep(58, 0), makeStep(62, 0), makeStep(67, 0),
    makeStep(62, 0), makeStep(58, 0), makeStep(65, 0), makeStep(62, 0),
    makeStep(55, 0), makeStep(58, 0), makeStep(62, 0), makeStep(67, 0),
    makeStep(65, 0), makeStep(62, 0), makeStep(58, 0), makeStep(57, 0),
  ];

  const arpA = [
    makeStep(57, 0), makeStep(61, 0), makeStep(64, 0), makeStep(69, 0),
    makeStep(70, 0), makeStep(69, 0), makeStep(64, 0), makeStep(61, 0),
    makeStep(57, 0), makeStep(61, 0), makeStep(64, 0), makeStep(73, 0),
    makeStep(74, 0), makeStep(73, 0), makeStep(69, 0), makeStep(64, 0, 'P', 'F8'),
  ];

  // ==========================================================================
  // 3. PU2 : LEAD CINÉMATIQUE LENT & DRAMATIQUE (Inst 01 = Pulse 25%)
  // ==========================================================================
  const leadDm = [
    makeStep(74, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(null), makeStep(null), makeStep(73, 1), makeStep(null),
    makeStep(74, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(77, 1), makeStep(null), makeStep(76, 1), makeStep(null),
  ];

  const leadBb = [
    makeStep(70, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(null), makeStep(null), makeStep(69, 1), makeStep(null),
    makeStep(70, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(74, 1), makeStep(null), makeStep(72, 1), makeStep(null),
  ];

  const leadGm = [
    makeStep(67, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(null), makeStep(null), makeStep(69, 1), makeStep(null),
    makeStep(70, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(74, 1), makeStep(null), makeStep(70, 1), makeStep(null),
  ];

  const leadA = [
    makeStep(69, 1), makeStep(null), makeStep(null), makeStep(null),
    makeStep(null), makeStep(null), makeStep(70, 1), makeStep(null),
    makeStep(69, 1), makeStep(null), makeStep(64, 1), makeStep(null),
    makeStep(61, 1), makeStep(null), makeStep(64, 1, 'P', '06'), makeStep(null),
  ];

  // ==========================================================================
  // 4. NOI : BATTERIE SYNTHWAVE 80s LOURDE & GATED (Inst 03)
  // Kick = 36, Snare = 52, Closed Hat = 72, Open Hat = 66, Tom = 45
  // ==========================================================================
  const drumMain = [
    makeStep(36, 3), makeStep(72, 3), makeStep(72, 3), makeStep(72, 3),
    makeStep(52, 3), makeStep(72, 3), makeStep(66, 3, 'K', '04'), makeStep(72, 3),
    makeStep(36, 3), makeStep(72, 3), makeStep(36, 3), makeStep(72, 3),
    makeStep(52, 3), makeStep(72, 3), makeStep(66, 3, 'K', '04'), makeStep(72, 3),
  ];

  // Fill de toms 80s sur la 4e mesure (A7) pour relancer la boucle
  const drumFill = [
    makeStep(36, 3), makeStep(72, 3), makeStep(72, 3), makeStep(72, 3),
    makeStep(52, 3), makeStep(72, 3), makeStep(66, 3, 'K', '04'), makeStep(72, 3),
    makeStep(36, 3), makeStep(72, 3), makeStep(45, 3, 'P', 'EA'), makeStep(45, 3, 'P', 'EA'),
    makeStep(52, 3), makeStep(52, 3), makeStep(45, 3, 'P', 'E4'), makeStep(52, 3),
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
    8: [8, null, null, null, null, null, null, null],
    9: [9, null, null, null, null, null, null, null],
    10: [10, null, null, null, null, null, null, null],
    11: [11, null, null, null, null, null, null, null],
    12: [12, null, null, null, null, null, null, null],
    13: [13, null, null, null, null, null, null, null],
  };

  const phrases = {
    0: arpDm,
    1: arpBb,
    2: arpGm,
    3: arpA,
    4: leadDm,
    5: leadBb,
    6: leadGm,
    7: leadA,
    8: bassDm,
    9: bassBb,
    10: bassGm,
    11: bassA,
    12: drumMain,
    13: drumFill,
  };

  const songRows = [
    { PU1: 0, PU2: 4, WAV: 8, NOI: 12 },   // Mesure 1 : Dm
    { PU1: 1, PU2: 5, WAV: 9, NOI: 12 },   // Mesure 2 : Bb
    { PU1: 2, PU2: 6, WAV: 10, NOI: 12 },  // Mesure 3 : Gm
    { PU1: 3, PU2: 7, WAV: 11, NOI: 13 },  // Mesure 4 : A7 + Fill 80s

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