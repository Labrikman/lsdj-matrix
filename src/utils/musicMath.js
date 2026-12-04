// ============================================================================
// UTILITAIRES MATHÉMATIQUES, HEXADÉCIMAUX & ACCORDS LSDJ
// ============================================================================

export const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const OCTAVES = [3, 4, 5];

export const CHORD_TYPES = {
  major: { name: 'Majeur (0-4-7)', intervals: [0, 4, 7] },
  minor: { name: 'Mineur (0-3-7)', intervals: [0, 3, 7] },
  maj7: { name: 'Majeur 7e (0-4-7-11)', intervals: [0, 4, 7, 11] },
  min7: { name: 'Mineur 7e (0-3-7-10)', intervals: [0, 3, 7, 10] },
  dom7: { name: 'Dominante 7e (0-4-7-10)', intervals: [0, 4, 7, 10] },
  sus2: { name: 'Sus2 (0-2-7)', intervals: [0, 2, 7] },
  sus4: { name: 'Sus4 (0-5-7)', intervals: [0, 5, 7] },
  dim: { name: 'Diminué (0-3-6)', intervals: [0, 3, 6] },
  aug: { name: 'Augmenté (0-4-8)', intervals: [0, 4, 8] },
  power: { name: 'Powerchord + Oct (0-7-12)', intervals: [0, 7, 12] },
  octaves: { name: 'Octaves Bass (0-12)', intervals: [0, 12] },
  chip9: { name: 'Chiptune Add9 (0-4-7-14)', intervals: [0, 4, 7, 14] },
  pentaMin: { name: 'Pentatonique Min (0-3-5-7-10)', intervals: [0, 3, 5, 7, 10] }
};

export const TABLE_PATTERNS = {
  arpUp: { name: 'Arpège Ascendant (Loop)', length: 3, mode: 'up' },
  arpUpOct: { name: 'Arpège + Octave (4 steps)', length: 4, mode: 'upOct' },
  arpUpDown: { name: 'Arpège Ping-Pong (Up/Down)', length: 4, mode: 'upDown' },
  echoDecay: { name: 'Écho / Decay Volume', length: 8, mode: 'echo' },
  snareRoll: { name: 'Chip Stutter / Gate', length: 4, mode: 'gate' }
};

export const WAVE_PRESETS = {
  saw: {
    name: 'Sawtooth (Dent de scie)',
    samples: Array.from({ length: 32 }, (_, i) => Math.floor((i / 31) * 15))
  },
  square: {
    name: 'Square 50% (Carrée)',
    samples: Array.from({ length: 32 }, (_, i) => (i < 16 ? 15 : 0))
  },
  pulse25: {
    name: 'Pulse 25% (Nasal)',
    samples: Array.from({ length: 32 }, (_, i) => (i < 8 ? 15 : 0))
  },
  triangle: {
    name: 'Triangle (Basse douce)',
    samples: Array.from({ length: 32 }, (_, i) => (i < 16 ? i : 31 - i))
  },
  organ: {
    name: 'Chiptune Organ (Harmoniques)',
    samples: [8, 12, 15, 14, 11, 13, 15, 12, 8, 5, 3, 5, 6, 4, 2, 1, 2, 5, 9, 12, 11, 8, 7, 9, 10, 7, 4, 2, 1, 3, 5, 7]
  },
  acidBass: {
    name: 'Acid / PWM Bass',
    samples: [15, 15, 14, 13, 11, 8, 5, 2, 0, 0, 1, 3, 6, 9, 12, 14, 15, 14, 12, 9, 5, 2, 0, 0, 2, 5, 9, 13, 15, 15, 14, 12]
  }
};

/**
 * Convertit un entier en chaîne hexadécimale majuscule complétée par des zéros.
 */
export const toHex = (num, digits = 2) => {
  const clamped = Math.max(0, Math.min(Math.pow(16, digits) - 1, Math.round(num)));
  return clamped.toString(16).toUpperCase().padStart(digits, '0');
};

/**
 * Convertit une note (0-11), une octave et un décalage en demi-tons vers une fréquence en Hz.
 */
export const noteToFreq = (noteIndex, octave, semitoneOffset = 0) => {
  const midi = (octave + 1) * 12 + noteIndex + semitoneOffset;
  return 440 * Math.pow(2, (midi - 69) / 12);
};

/**
 * Génère les 16 lignes d'une table LSDJ à partir d'un accord et d'un motif.
 */
export const buildLsdjTableRows = (chordType, patternType) => {
  const intervals = CHORD_TYPES[chordType]?.intervals || [0, 4, 7];
  const rows = Array.from({ length: 16 }, (_, idx) => ({
    step: toHex(idx, 2),
    vol: '00',
    tsp: '00',
    cmd1: '---',
    cmd2: '---',
    active: false,
    semitone: 0
  }));

  if (patternType === 'arpUp') {
    const len = intervals.length;
    for (let i = 0; i < len; i++) {
      rows[i] = {
        step: toHex(i, 2),
        vol: i === 0 ? '0C' : '00',
        tsp: toHex(intervals[i], 2),
        cmd1: i === len - 1 ? 'H00' : '---',
        cmd2: '---',
        active: true,
        semitone: intervals[i]
      };
    }
  } else if (patternType === 'arpUpOct') {
    const seq = [...intervals, intervals[0] + 12];
    const len = Math.min(16, seq.length);
    for (let i = 0; i < len; i++) {
      rows[i] = {
        step: toHex(i, 2),
        vol: i === 0 ? '0D' : '00',
        tsp: toHex(seq[i], 2),
        cmd1: i === len - 1 ? 'H00' : '---',
        cmd2: '---',
        active: true,
        semitone: seq[i]
      };
    }
  } else if (patternType === 'arpUpDown') {
    const up = [...intervals];
    const down = intervals.length > 2 ? [...intervals].slice(1, -1).reverse() : [];
    const seq = [...up, ...down];
    const len = Math.min(16, seq.length);
    for (let i = 0; i < len; i++) {
      rows[i] = {
        step: toHex(i, 2),
        vol: i === 0 ? '0C' : '00',
        tsp: toHex(seq[i], 2),
        cmd1: i === len - 1 ? 'H00' : '---',
        cmd2: '---',
        active: true,
        semitone: seq[i]
      };
    }
  } else if (patternType === 'echoDecay') {
    const vols = ['0F', '0B', '08', '06', '04', '03', '02', '01'];
    for (let i = 0; i < 8; i++) {
      const semi = intervals[i % intervals.length];
      rows[i] = {
        step: toHex(i, 2),
        vol: vols[i],
        tsp: toHex(semi, 2),
        cmd1: i === 7 ? 'K00' : '---',
        cmd2: i === 2 ? 'V42' : '---',
        active: true,
        semitone: semi
      };
    }
  } else if (patternType === 'snareRoll') {
    const vols = ['0E', '00', '0A', '00'];
    for (let i = 0; i < 4; i++) {
      const semi = i % 2 === 0 ? 0 : intervals[intervals.length - 1];
      rows[i] = {
        step: toHex(i, 2),
        vol: vols[i],
        tsp: toHex(semi, 2),
        cmd1: i === 3 ? 'H00' : '---',
        cmd2: i === 0 ? 'W01' : i === 2 ? 'W02' : '---',
        active: true,
        semitone: semi
      };
    }
  }

  return rows;
};