import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Play,
  Square,
  Copy,
  Check,
  Terminal,
  Cpu,
  Sliders,
  BookOpen,
  Volume2,
  VolumeX,
  RefreshCw,
  Zap,
  Disc,
  Clock,
  Search,
  Activity,
  Sparkles,
  Grid
} from 'lucide-react';

// ============================================================================
// CONSTANTES & DONNÉES LSDJ (LITTLE SOUND DJ)
// ============================================================================

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const OCTAVES = [3, 4, 5];

// Accords et gammes avec intervalles en demi-tons (0 à 24)
const CHORD_TYPES = {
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

// Modèles de tables LSDJ préconfigurés
const TABLE_PATTERNS = {
  arpUp: { name: 'Arpège Ascendant (Loop)', length: 3, mode: 'up' },
  arpUpOct: { name: 'Arpège + Octave (4 steps)', length: 4, mode: 'upOct' },
  arpUpDown: { name: 'Arpège Ping-Pong (Up/Down)', length: 4, mode: 'upDown' },
  echoDecay: { name: 'Écho / Decay Volume', length: 8, mode: 'echo' },
  snareRoll: { name: 'Chip Stutter / Gate', length: 4, mode: 'gate' }
};

// Presets de Waveforms Game Boy (32 échantillons 4-bit : 0 à 15)
const WAVE_PRESETS = {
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

// Référence complète des commandes hexadécimales LSDJ
const LSDJ_COMMANDS = [
  {
    cmd: 'A',
    name: 'Table / Arpège Run',
    syntax: 'Axx',
    shortDesc: 'Démarre l’exécution de la Table xx sur la note courante.',
    details: 'Lance immédiatement la table hexadécimale spécifiée (00 à 1F). Utilisé pour les arpèges rapides, enveloppes complexes ou macros de batterie.',
    xLabel: 'Nibble Haut (0-1)',
    yLabel: 'Nibble Bas (0-F)',
    decode: (val) => `Exécute la Table $${val.toString(16).toUpperCase().padStart(2, '0')} (Décimal: ${val > 31 ? 'Hors limite >1F' : val})`
  },
  {
    cmd: 'C',
    name: 'Chord (Arpège Rapide)',
    syntax: 'Cxy',
    shortDesc: 'Alterne rapidement entre 0, +X et +Y demi-tons à chaque tick.',
    details: 'Génère un accord chiptune instantané sans utiliser de table. Cycle à 60Hz (1 tick/note) : Note de base → +X demi-tons → +Y demi-tons.',
    xLabel: '2e note (+X demi-tons)',
    yLabel: '3e note (+Y demi-tons)',
    decode: (val) => {
      const x = (val >> 4) & 0xf;
      const y = val & 0xf;
      return `Cycle à 60Hz : Fondamentale (0) → +${x} demi-tons → +${y} demi-tons`;
    }
  },
  {
    cmd: 'D',
    name: 'Delay (Retard de Note)',
    syntax: 'Dxx',
    shortDesc: 'Retarde le déclenchement de la note de XX ticks.',
    details: 'Essentiel pour le swing manuel, les contretemps (off-beats), les flams de batterie ou les échos stéréo entre PU1 et PU2.',
    xLabel: 'Dizaines hex de ticks',
    yLabel: 'Unités hex de ticks',
    decode: (val) => `Retarde l'attaque de ${val} tick(s) (~${(val * 16.67).toFixed(1)} ms à 60Hz)`
  },
  {
    cmd: 'E',
    name: 'Envelope (Volume / Decay)',
    syntax: 'Exy',
    shortDesc: 'Modifie l’enveloppe matérielle Game Boy (Volume initial & pente).',
    details: 'Sur PU1, PU2 et NOISE : X définit le volume initial (0-F). Y définit la direction et la vitesse : 1-7 = descente (fade out), 8 = maintien constant, 9-F = montée (fade in).',
    xLabel: 'Volume Initial (0-F)',
    yLabel: 'Pente (1-7: Down, 8: Hold, 9-F: Up)',
    decode: (val) => {
      const x = (val >> 4) & 0xf;
      const y = val & 0xf;
      let slope = 'Mute / Stop';
      if (y >= 1 && y <= 7) slope = `Fade Out (vitesse ${8 - y}/7)`;
      else if (y === 8) slope = 'Maintien infini (Sustain)';
      else if (y >= 9) slope = `Fade In (vitesse ${16 - y}/7)`;
      return `Volume initial: ${x}/15 (${Math.round((x / 15) * 100)}%) | Enveloppe: ${slope}`;
    }
  },
  {
    cmd: 'F',
    name: 'Fine Tune / Wave Frame',
    syntax: 'Fxx',
    shortDesc: 'Désaccordage fin (PU1/PU2) ou sélection de frame Wave (WAV).',
    details: 'Sur PU1/PU2 : ajuste la fréquence par micro-pas pour créer un effet Chorus/Detune épais. Sur WAV : sélectionne directement une des 16 sous-ondes d’un synthé.',
    xLabel: 'Nibble Haut',
    yLabel: 'Nibble Bas',
    decode: (val) => `PU1/PU2: Désaccordage fin +${val} unités | WAV: Sélectionne la Frame $${val.toString(16).toUpperCase().padStart(2, '0')}`
  },
  {
    cmd: 'G',
    name: 'Groove Select',
    syntax: 'Gxx',
    shortDesc: 'Active le Groove XX (00 à 1F) pour tout le morceau.',
    details: 'Change dynamiquement la table de ticks par step, permettant des changements de signature rythmique ou de swing en plein morceau.',
    xLabel: 'Nibble Haut (0-1)',
    yLabel: 'Nibble Bas (0-F)',
    decode: (val) => `Active l'écran Groove $${val.toString(16).toUpperCase().padStart(2, '0')} (Index ${val})`
  },
  {
    cmd: 'H',
    name: 'Hop (Saut / Boucle)',
    syntax: 'Hxy',
    shortDesc: 'Saute à une autre position dans la Phrase ou la Table.',
    details: 'Dans une Table : H00 reboucle au step 00. Dans une Phrase : saute au step Y de la phrase suivante (ou permet des mesures asymétriques comme 7/8).',
    xLabel: 'Compteur de boucles (0 = infini)',
    yLabel: 'Step cible (0-F)',
    decode: (val) => {
      const x = (val >> 4) & 0xf;
      const y = val & 0xf;
      return `${x === 0 ? 'Boucle infinie' : `Répète ${x} fois`} → Saute au Step $${y.toString(16).toUpperCase()}`;
    }
  },
  {
    cmd: 'K',
    name: 'Kill Note (Coupure)',
    syntax: 'Kxx',
    shortDesc: 'Coupe net le son après XX ticks.',
    details: 'Indispensable pour les lignes de basse staccato, les hi-hats courts ou les arpèges secs.',
    xLabel: 'Dizaines hex',
    yLabel: 'Unités hex',
    decode: (val) => (val === 0 ? 'Coupe la note immédiatement (0 tick)' : `Coupe la note après ${val} tick(s) (~${(val * 16.67).toFixed(1)} ms)`)
  },
  {
    cmd: 'L',
    name: 'Slide (Portamento)',
    syntax: 'Lxx',
    shortDesc: 'Glisse progressivement vers la note cible à la vitesse XX.',
    details: 'Contrairement à Pxx (qui glisse à l’infini), Lxx s’arrête exactement sur la hauteur de la note écrite sur la ligne.',
    xLabel: 'Vitesse (Haut)',
    yLabel: 'Vitesse (Bas)',
    decode: (val) => (val === 0 ? 'Portamento désactivé' : `Glissando vers la note cible à la vitesse $${val.toString(16).toUpperCase().padStart(2, '0')} (${val}/255)`)
  },
  {
    cmd: 'M',
    name: 'Master Volume / Pan',
    syntax: 'Mxy',
    shortDesc: 'Contrôle le volume général gauche/droite (Mixeur).',
    details: 'X contrôle le canal Gauche (0-7), Y contrôle le canal Droit (0-7). Permet des effets de tremolo master ou de panoramique dynamique.',
    xLabel: 'Volume Gauche (0-7)',
    yLabel: 'Volume Droit (0-7)',
    decode: (val) => {
      const l = Math.min(7, (val >> 4) & 0xf);
      const r = Math.min(7, val & 0xf);
      return `Master Out : Gauche ${l}/7 (${Math.round((l / 7) * 100)}%) | Droite ${r}/7 (${Math.round((r / 7) * 100)}%)`;
    }
  },
  {
    cmd: 'O',
    name: 'Output Panning (L/R)',
    syntax: 'Oxy',
    shortDesc: 'Assigne le canal courant aux sorties Gauche (X) et Droite (Y).',
    details: 'Sur Game Boy, le panoramique est binaire par canal (ON/OFF). X > 0 active la gauche, Y > 0 active la droite.',
    xLabel: 'Gauche (0=Off, >0=On)',
    yLabel: 'Droite (0=Off, >0=On)',
    decode: (val) => {
      const l = ((val >> 4) & 0xf) > 0;
      const r = (val & 0xf) > 0;
      if (l && r) return 'Sortie : CENTRE (Gauche + Droite)';
      if (l) return 'Sortie : GAUCHE uniquement (Hard Left)';
      if (r) return 'Sortie : DROITE uniquement (Hard Right)';
      return 'Sortie : MUTE (Aucune sortie)';
    }
  },
  {
    cmd: 'P',
    name: 'Pitch Bend / Sweep',
    syntax: 'Pxx',
    shortDesc: 'Fait monter ou descendre le pitch en continu.',
    details: 'Valeurs 01-7F : monte le pitch. Valeurs 80-FF (complément à 2) : descend le pitch (ex: FE = -2, F0 = -16, idéal pour les Kicks et Laser FX).',
    xLabel: 'Direction & Amplitude',
    yLabel: 'Vitesse fine',
    decode: (val) => {
      if (val === 0) return 'Aucun mouvement de pitch (00)';
      if (val <= 0x7f) return `Pitch UP (Montée) : +${val} unités/tick`;
      const signed = val - 256;
      return `Pitch DOWN (Descente / Kick drop) : ${signed} unités/tick`;
    }
  },
  {
    cmd: 'R',
    name: 'Retrigger (Roulement)',
    syntax: 'Rxy',
    shortDesc: 'Redéclenche la note tous les Y ticks avec variation de volume X.',
    details: 'Parfait pour les roulements de caisse claire (snare rolls), effets de délai rythmé ou glissandos saccadés.',
    xLabel: 'Delta Volume (0-7: +, 8-F: -)',
    yLabel: 'Intervalle en ticks (1-F)',
    decode: (val) => {
      const x = (val >> 4) & 0xf;
      const y = val & 0xf;
      const volStr = x === 0 ? 'Volume constant' : x <= 7 ? `Volume +${x}` : `Volume -${16 - x}`;
      return `Redéclenche tous les ${y === 0 ? 16 : y} tick(s) | ${volStr}`;
    }
  },
  {
    cmd: 'S',
    name: 'Sweep (PU1 Hardware Sweep)',
    syntax: 'Sxy',
    shortDesc: 'Active le balayage de fréquence matériel exclusif au canal PU1.',
    details: 'X contrôle le temps de balayage (0-7), Y contrôle le décalage et la direction (0-7 = montée, 8-F = descente). Classique pour les kicks Game Boy et lasers.',
    xLabel: 'Temps de Sweep (0-7)',
    yLabel: 'Shift & Direction (0-F)',
    decode: (val) => {
      const x = (val >> 4) & 0xf;
      const y = val & 0xf;
      const dir = y >= 8 ? 'Descente (Kick/Drop)' : 'Montée (Laser/Riser)';
      const shift = y & 0x7;
      return `Hardware Sweep PU1 : Temps ${x & 0x7}/7 | ${dir} (Shift ${shift})`;
    }
  },
  {
    cmd: 'T',
    name: 'Tempo (BPM)',
    syntax: 'Txx',
    shortDesc: 'Change le tempo global du morceau en hexadécimal.',
    details: 'Définit le BPM directement en hexadécimal (ex: T78 = 120 BPM, T8C = 140 BPM, TA0 = 160 BPM).',
    xLabel: 'BPM Hex (Haut)',
    yLabel: 'BPM Hex (Bas)',
    decode: (val) => `Nouveau Tempo : ${val} BPM ($${val.toString(16).toUpperCase().padStart(2, '0')} en hexadécimal)`
  },
  {
    cmd: 'V',
    name: 'Vibrato',
    syntax: 'Vxy',
    shortDesc: 'Applique une modulation cyclique de hauteur (Vibrato).',
    details: 'X règle la vitesse (fréquence du LFO), Y règle la profondeur (amplitude du vibrato). Très utilisé sur les leads mélodiques.',
    xLabel: 'Vitesse LFO (0-F)',
    yLabel: 'Profondeur (0-F)',
    decode: (val) => {
      const x = (val >> 4) & 0xf;
      const y = val & 0xf;
      if (x === 0 || y === 0) return 'Vibrato désactivé';
      return `Vibrato actif : Vitesse ${x}/15 | Profondeur ${y}/15`;
    }
  },
  {
    cmd: 'W',
    name: 'Wave / Duty Cycle',
    syntax: 'Wxx',
    shortDesc: 'Change le rapport cyclique (PU1/PU2) ou la forme d’onde (WAV).',
    details: 'Sur PU1/PU2 : 00 = 12.5% (fin), 01 = 25% (creux), 02 = 50% (carré plein), 03 = 75%. Permet le PWM (Pulse Width Modulation) dans une table !',
    xLabel: 'Nibble Haut',
    yLabel: 'Type d’onde (0-3 sur Pulse)',
    decode: (val) => {
      const duties = ['12.5% (Ultra fin / Nasal)', '25% (Creux / Clarinette)', '50% (Carré pur / Riche)', '75% (Inversé 25%)'];
      return `Pulse Duty: ${duties[val % 4]} | Channel WAV: Waveform $${val.toString(16).toUpperCase().padStart(2, '0')}`;
    }
  },
  {
    cmd: 'Z',
    name: 'Transpose (Décalage Note)',
    syntax: 'Zxx',
    shortDesc: 'Transpose la note courante de XX demi-tons.',
    details: '00-7F monte la note en demi-tons (0C = +1 octave). 80-FF descend la note (F4 = -1 octave).',
    xLabel: 'Signe & Octaves',
    yLabel: 'Demi-tons',
    decode: (val) => {
      if (val === 0) return 'Transposition nulle (0 demi-ton)';
      if (val <= 0x7f) return `Transpose +${val} demi-ton(s) (${(val / 12).toFixed(2)} octave)`;
      const signed = val - 256;
      return `Transpose ${signed} demi-ton(s) (${(signed / 12).toFixed(2)} octave)`;
    }
  }
];

// ============================================================================
// UTILITAIRES AUDIO & HEXADÉCIMAL
// ============================================================================

const toHex = (num, digits = 2) => {
  const clamped = Math.max(0, Math.min(Math.pow(16, digits) - 1, Math.round(num)));
  return clamped.toString(16).toUpperCase().padStart(digits, '0');
};

const noteToFreq = (noteIndex, octave, semitoneOffset = 0) => {
  // C-4 = MIDI 60, A-4 = MIDI 69 (440 Hz)
  const midi = (octave + 1) * 12 + noteIndex + semitoneOffset;
  return 440 * Math.pow(2, (midi - 69) / 12);
};

// Génération d'une PeriodicWave Web Audio pour Pulse (12.5%, 25%, 50%)
const createPulseWave = (audioCtx, dutyCycle = 0.5) => {
  const harmonics = 64;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  real[0] = 0;
  imag[0] = 0;
  for (let n = 1; n < harmonics; n++) {
    // Série de Fourier d'une onde rectangulaire de rapport cyclique d
    imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * dutyCycle);
  }
  return audioCtx.createPeriodicWave(real, imag, { disableNormalization: false });
};

// ============================================================================
// COMPOSANT ARRIÈRE-PLAN MATRIX CANVAS (PLUIE HEXADÉCIMALE & KATAKANA)
// ============================================================================

const MatrixRainCanvas = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const chars = '0123456789ABCDEFﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ$#';
    const fontSize = 14;
    let columns = 0;
    let drops = [];

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      columns = Math.floor(canvas.width / fontSize);
      drops = Array.from({ length: columns }, () => Math.random() * -100);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let animationFrameId;
    let lastTime = 0;
    const fps = 24;
    const interval = 1000 / fps;

    const draw = (timestamp) => {
      animationFrameId = requestAnimationFrame(draw);
      if (timestamp - lastTime < interval) return;
      lastTime = timestamp;

      ctx.fillStyle = 'rgba(2, 6, 3, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const text = chars[Math.floor(Math.random() * chars.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;

        // Tête de colonne plus lumineuse
        if (Math.random() > 0.92) {
          ctx.fillStyle = '#B8FFCA';
        } else {
          ctx.fillStyle = '#00FF41';
        }

        ctx.fillText(text, x, y);

        if (y > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }
    };

    animationFrameId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0 opacity-25"
    />
  );
};

// ============================================================================
// MODULE 1 : GÉNÉRATEUR DE TABLES & ARPÈGES (TABLE & CHORD HEX ARCHITECT)
// ============================================================================

const TableArpArchitect = ({ audioCtxRef, ensureAudio }) => {
  const [rootNote, setRootNote] = useState(0); // C
  const [octave, setOctave] = useState(4);
  const [chordType, setChordType] = useState('minor');
  const [patternType, setPatternType] = useState('arpUp');
  const [waveform, setWaveform] = useState('pulse25'); // pulse12, pulse25, pulse50, triangle
  const [bpm, setBpm] = useState(135);
  const [ticksPerStep, setTicksPerStep] = useState(1); // vitesse de table (1 tick = 60Hz)
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [copied, setCopied] = useState(false);

  // Table de 16 steps (00 à 0F)
  const [tableRows, setTableRows] = useState([]);

  // Génération automatique de la table selon les paramètres
  const generateTable = useCallback(() => {
    const intervals = CHORD_TYPES[chordType].intervals;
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

    setTableRows(rows);
  }, [chordType, patternType]);

  useEffect(() => {
    generateTable();
  }, [generateTable]);

  // Lecture audio Web Audio API de la table LSDJ
  useEffect(() => {
    if (!isPlaying) {
      setCurrentStep(-1);
      return;
    }

    const ctx = ensureAudio();
    if (!ctx) return;

    // En LSDJ, 1 tick = 1/60s (~16.67ms). Si ticksPerStep > 1, on multiplie.
    // On permet aussi une légère influence du BPM pour l'aperçu musical.
    const tickMs = (1000 / 60) * ticksPerStep * (135 / bpm);
    let stepIndex = 0;
    let osc = null;
    let gainNode = null;

    osc = ctx.createOscillator();
    gainNode = ctx.createGain();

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
      if (!tableRows.length) return;
      const row = tableRows[stepIndex];
      setCurrentStep(stepIndex);

      const freq = noteToFreq(rootNote, octave, row.semitone || 0);
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      // Gestion volume hexadécimal
      const volVal = parseInt(row.vol, 16);
      if (row.cmd1 === 'K00' || (!row.active && row.vol === '00')) {
        gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      } else if (volVal > 0) {
        gainNode.gain.setValueAtTime((volVal / 15) * 0.2, ctx.currentTime);
      }

      // Gestion du Hop (H00)
      if (row.cmd1.startsWith('H')) {
        const target = parseInt(row.cmd1.slice(1), 16) & 0x0f;
        stepIndex = target;
      } else {
        stepIndex = (stepIndex + 1) % 16;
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
      } catch (e) {
        // Ignorer arrêt déjà effectué
      }
    };
  }, [isPlaying, tableRows, rootNote, octave, waveform, ticksPerStep, bpm, ensureAudio]);

  // Modification manuelle d'une ligne de table
  const handleCellChange = (index, field, value) => {
    const clean = value.toUpperCase().slice(0, 3);
    setTableRows((prev) =>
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

  // Copier le texte formaté LSDJ
  const copyTableToClipboard = () => {
    const header = `// LSDJ TABLE - ${NOTES[rootNote]}-${octave} ${CHORD_TYPES[chordType].name}\nSTEP | VOL | TSP | CMD1 | CMD2\n-----+-----+-----+------+-----`;
    const body = tableRows
      .map((r) => ` ${r.step}  | ${r.vol.padEnd(3)} | ${r.tsp.padEnd(3)} | ${r.cmd1.padEnd(4)} | ${r.cmd2.padEnd(4)}`)
      .join('\n');
    navigator.clipboard.writeText(`${header}\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* En-tête du module */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#00FF41]/30 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
            <Cpu className="w-5 h-5" />
            TABLE & CHORD HEX ARCHITECT
          </h2>
          <p className="text-xs text-[#00FF41]/70 mt-1">
            Générez des tables d’arpèges 16-steps (00–0F) prêtes à recopier dans l’écran Table de LSDJ.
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

      {/* Panneau de contrôle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-black/70 p-4 rounded-lg border border-[#00FF41]/30">
        {/* Note & Octave */}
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

        {/* Accord / Gamme */}
        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
            Accord / Structure
          </label>
          <select
            value={chordType}
            onChange={(e) => setChordType(e.target.value)}
            className="w-full bg-[#020804] border border-[#00FF41]/50 rounded px-2.5 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
          >
            {Object.entries(CHORD_TYPES).map(([key, item]) => (
              <option key={key} value={key}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {/* Modèle de Table */}
        <div>
          <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
            Pattern de Table
          </label>
          <select
            value={patternType}
            onChange={(e) => setPatternType(e.target.value)}
            className="w-full bg-[#020804] border border-[#00FF41]/50 rounded px-2.5 py-2 text-sm text-[#00FF41] focus:outline-none focus:border-[#00FF41]"
          >
            {Object.entries(TABLE_PATTERNS).map(([key, item]) => (
              <option key={key} value={key}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {/* Canal / Onde */}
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

      {/* Réglages de vitesse de lecture */}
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
            <span className="text-[#00FF41]/80">Tempo Référence (BPM) :</span>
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

      {/* Grille LSDJ Table 00 -> 0F */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#020703] border border-[#00FF41]/50 rounded-lg overflow-hidden shadow-[0_0_20px_rgba(0,255,65,0.1)]">
          <div className="bg-[#00FF41]/15 px-4 py-2 border-b border-[#00FF41]/40 flex justify-between items-center text-xs font-bold">
            <span>TABLE 00 // ÉCRAN LSDJ (ÉDITABLE)</span>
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
                {tableRows.map((row, idx) => {
                  const isCurrent = currentStep === idx;
                  const totalSemis = rootNote + octave * 12 + (row.semitone || 0);
                  const resNote = NOTES[((totalSemis % 12) + 12) % 12];
                  const resOct = Math.floor(totalSemis / 12);

                  return (
                    <tr
                      key={row.step}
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

        {/* Aide & Astuces LSDJ */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-black/75 border border-[#00FF41]/40 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#00FF41] flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              INTÉGRATION DANS LSDJ
            </h3>
            <ul className="text-xs text-[#00FF41]/80 space-y-2.5 leading-relaxed">
              <li>
                <strong className="text-[#00FF41]">1. Écran Instrument :</strong> Activez l’option{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">TABLE 00</code> dans votre instrument PU1, PU2 ou WAV.
              </li>
              <li>
                <strong className="text-[#00FF41]">2. Colonne TSP :</strong> Déplace la hauteur en demi-tons hexadécimaux. Ex :{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">04</code> = Tierce Maj,{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">07</code> = Quinte,{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">0C</code> = +1 Octave.
              </li>
              <li>
                <strong className="text-[#00FF41]">3. Bouclage H00 :</strong> Placez{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">H00</code> sur la dernière ligne active de l’arpège pour qu’il tourne en boucle à 60Hz !
              </li>
              <li>
                <strong className="text-[#00FF41]">4. Bonus PWM :</strong> Ajoutez{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">W01</code> puis{' '}
                <code className="bg-[#00FF41]/20 px-1 rounded">W02</code> dans CMD2 pour animer le timbre pendant l’arpège.
              </li>
            </ul>
          </div>

          <div className="bg-[#00FF41]/10 border border-[#00FF41]/40 rounded-lg p-4">
            <div className="text-xs font-bold mb-1">COMMANDE RAPIDE ALTERNATIVE :</div>
            <p className="text-xs text-[#00FF41]/80">
              Pour un accord de 3 notes sans table, tapez directement{' '}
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
};

// ============================================================================
// MODULE 2 : CALCULATEUR DE TEMPO, TICKS & GROOVE (GROOVE & SYNC MATRIX)
// ============================================================================

const GrooveSyncMatrix = () => {
  const [bpm, setBpm] = useState(128);
  const [grooveEven, setGrooveEven] = useState(6); // Step pair (00, 02, 04...)
  const [grooveOdd, setGrooveOdd] = useState(6);   // Step impair (01, 03, 05...)
  const [phraseCount, setPhraseCount] = useState(4); // Nombre de phrases (1 phrase = 16 steps)

  // Presets de grooves LSDJ populaires
  const applyGroovePreset = (even, odd) => {
    setGrooveEven(even);
    setGrooveOdd(odd);
  };

  // Calculs mathématiques LSDJ
  // Sur Game Boy (DMG), V-Blank = 59.7275 Hz (souvent arrondi à 60 Hz)
  // En LSDJ standard (6/6), 1 beat (noire) = 4 steps = 24 ticks.
  const stats = useMemo(() => {
    const avgTicksPerStep = (grooveEven + grooveOdd) / 2;
    const ticksPerBeat = avgTicksPerStep * 4; // 4 steps par temps (double croches)
    // BPM effectif réel par rapport au standard 6/6 (24 ticks/beat)
    const effectiveBpm = bpm * (24 / ticksPerBeat);
    // Durée d'un tick en ms selon le BPM affiché dans LSDJ
    // En LSDJ: Ticks/sec = (BPM * 24) / 60 = BPM * 0.4
    const ticksPerSecond = (bpm * 24) / 60;
    const msPerTick = 1000 / ticksPerSecond;

    const evenStepMs = grooveEven * msPerTick;
    const oddStepMs = grooveOdd * msPerTick;
    const pairMs = evenStepMs + oddStepMs;

    // Pourcentage de swing (50% = droit, 66.7% = triolet shuffle)
    const swingRatio = ((grooveEven / (grooveEven + grooveOdd)) * 100).toFixed(1);

    // Délai Dxx pour un contretemps exact (50% entre deux steps consécutifs)
    const offbeatDelayEven = Math.round(grooveEven / 2);
    const offbeatDelayOdd = Math.round(grooveOdd / 2);

    // Durée d'une phrase (16 steps = 8 paires) et de la boucle complète
    const phraseDurationSec = (pairMs * 8) / 1000;
    const totalLoopSec = phraseDurationSec * phraseCount;

    return {
      avgTicksPerStep,
      ticksPerBeat,
      effectiveBpm: effectiveBpm.toFixed(2),
      msPerTick: msPerTick.toFixed(2),
      evenStepMs: evenStepMs.toFixed(1),
      oddStepMs: oddStepMs.toFixed(1),
      swingRatio,
      offbeatDelayEven,
      offbeatDelayOdd,
      phraseDurationSec: phraseDurationSec.toFixed(3),
      totalLoopSec: totalLoopSec.toFixed(3)
    };
  }, [bpm, grooveEven, grooveOdd, phraseCount]);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#00FF41]/30 pb-4">
        <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
          <Clock className="w-5 h-5" />
          GROOVE & SYNC MATRIX
        </h2>
        <p className="text-xs text-[#00FF41]/70 mt-1">
          Calculez vos grooves Swing (7/5, 8/4), délais hexadécimaux <code className="text-[#00FF41]">Dxx</code> et durées exactes de boucles.
        </p>
      </div>

      {/* Presets de Grooves */}
      <div className="flex flex-wrap gap-2">
        {[
          { label: 'Standard 6/6 (Droit)', e: 6, o: 6 },
          { label: 'Double Speed 3/3 (DnB / Break)', e: 3, o: 3 },
          { label: 'Light Swing 7/5 (House / Funk)', e: 7, o: 5 },
          { label: 'Hard Swing 8/4 (Triplet / Hip-Hop)', e: 8, o: 4 },
          { label: 'Heavy Shuffle 9/3', e: 9, o: 3 },
          { label: 'Half-Time 12/12', e: 12, o: 12 }
        ].map((p) => (
          <button
            key={p.label}
            onClick={() => applyGroovePreset(p.e, p.o)}
            className={`px-3 py-1.5 rounded text-xs border transition-all cursor-pointer ${
              grooveEven === p.e && grooveOdd === p.o
                ? 'bg-[#00FF41] text-black font-bold border-[#00FF41]'
                : 'bg-black/70 text-[#00FF41] border-[#00FF41]/40 hover:border-[#00FF41]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Contrôles principaux */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Tempo BPM */}
        <div className="bg-black/75 border border-[#00FF41]/40 rounded-lg p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs uppercase text-[#00FF41]/70">Tempo LSDJ (BPM)</span>
            <span className="text-sm font-bold bg-[#00FF41]/20 px-2 py-0.5 rounded">
              T{toHex(bpm, 2)}
            </span>
          </div>
          <input
            type="number"
            min="40"
            max="255"
            value={bpm}
            onChange={(e) => setBpm(Math.max(40, Math.min(255, Number(e.target.value) || 120)))}
            className="w-full bg-[#020804] border border-[#00FF41]/60 rounded px-3 py-2 text-2xl font-bold text-[#00FF41] mb-2 focus:outline-none"
          />
          <input
            type="range"
            min="60"
            max="220"
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            className="w-full accent-[#00FF41] cursor-pointer"
          />
        </div>

        {/* Groove Ticks (Pair / Impair) */}
        <div className="bg-black/75 border border-[#00FF41]/40 rounded-lg p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs uppercase text-[#00FF41]/70">Écran Groove (Ticks/Step)</span>
            <span className="text-xs font-bold text-[#00FF41]">Swing: {stats.swingRatio}%</span>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-2">
            <div>
              <label className="block text-[11px] text-[#00FF41]/70 mb-1">Step Pair (00, 02)</label>
              <input
                type="number"
                min="1"
                max="15"
                value={grooveEven}
                onChange={(e) => setGrooveEven(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                className="w-full bg-[#020804] border border-[#00FF41]/60 rounded px-3 py-1.5 text-lg font-bold text-[#00FF41]"
              />
              <span className="text-[11px] text-[#00FF41]/60">Hex: {toHex(grooveEven, 2)}</span>
            </div>
            <div>
              <label className="block text-[11px] text-[#00FF41]/70 mb-1">Step Impair (01, 03)</label>
              <input
                type="number"
                min="1"
                max="15"
                value={grooveOdd}
                onChange={(e) => setGrooveOdd(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                className="w-full bg-[#020804] border border-[#00FF41]/60 rounded px-3 py-1.5 text-lg font-bold text-[#00FF41]"
              />
              <span className="text-[11px] text-[#00FF41]/60">Hex: {toHex(grooveOdd, 2)}</span>
            </div>
          </div>
        </div>

        {/* Longueur de Chaîne / Phrases */}
        <div className="bg-black/75 border border-[#00FF41]/40 rounded-lg p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs uppercase text-[#00FF41]/70">Longueur Boucle (Phrases)</span>
            <span className="text-xs font-bold text-[#00FF41]">{phraseCount * 16} Steps</span>
          </div>
          <input
            type="number"
            min="1"
            max="64"
            value={phraseCount}
            onChange={(e) => setPhraseCount(Math.max(1, Math.min(64, Number(e.target.value) || 1)))}
            className="w-full bg-[#020804] border border-[#00FF41]/60 rounded px-3 py-2 text-2xl font-bold text-[#00FF41] mb-2 focus:outline-none"
          />
          <div className="flex gap-1.5">
            {[1, 2, 4, 8, 16].map((n) => (
              <button
                key={n}
                onClick={() => setPhraseCount(n)}
                className={`flex-1 py-1 text-xs rounded border cursor-pointer ${
                  phraseCount === n
                    ? 'bg-[#00FF41] text-black font-bold border-[#00FF41]'
                    : 'border-[#00FF41]/40 text-[#00FF41]'
                }`}
              >
                {n}P
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Résultats & Visualiseur de Grille Groove */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Métriques calculées */}
        <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#00FF41] border-b border-[#00FF41]/30 pb-2">
            TÉLÉMÉTRIE TEMPORELLE & COMMANDES Dxx
          </h3>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="bg-black/70 p-3 rounded border border-[#00FF41]/25">
              <div className="text-[11px] text-[#00FF41]/70">BPM EFFECTIF RÉEL</div>
              <div className="text-xl font-bold text-[#00FF41]">{stats.effectiveBpm} BPM</div>
              <div className="text-[10px] text-[#00FF41]/60">{stats.ticksPerBeat} ticks / temps</div>
            </div>

            <div className="bg-black/70 p-3 rounded border border-[#00FF41]/25">
              <div className="text-[11px] text-[#00FF41]/70">DURÉE D’UN TICK</div>
              <div className="text-xl font-bold text-[#00FF41]">{stats.msPerTick} ms</div>
              <div className="text-[10px] text-[#00FF41]/60">Pair: {stats.evenStepMs}ms | Imp: {stats.oddStepMs}ms</div>
            </div>

            <div className="bg-black/70 p-3 rounded border border-[#00FF41]/25">
              <div className="text-[11px] text-[#00FF41]/70">CONTRETEMPS STEP PAIR</div>
              <div className="text-xl font-bold text-[#00FF41]">
                D{toHex(stats.offbeatDelayEven, 2)}
              </div>
              <div className="text-[10px] text-[#00FF41]/60">Retard de {stats.offbeatDelayEven} ticks</div>
            </div>

            <div className="bg-black/70 p-3 rounded border border-[#00FF41]/25">
              <div className="text-[11px] text-[#00FF41]/70">CONTRETEMPS STEP IMPAIR</div>
              <div className="text-xl font-bold text-[#00FF41]">
                D{toHex(stats.offbeatDelayOdd, 2)}
              </div>
              <div className="text-[10px] text-[#00FF41]/60">Retard de {stats.offbeatDelayOdd} ticks</div>
            </div>
          </div>

          <div className="bg-[#00FF41]/10 border border-[#00FF41]/40 rounded p-3 flex justify-between items-center">
            <div>
              <div className="text-xs text-[#00FF41]/80">Durée d’1 Phrase (16 steps) :</div>
              <div className="text-lg font-bold">{stats.phraseDurationSec} sec</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#00FF41]/80">Durée Totale ({phraseCount} Phrases) :</div>
              <div className="text-2xl font-bold text-[#00FF41]">{stats.totalLoopSec} sec</div>
            </div>
          </div>
        </div>

        {/* Visualiseur visuel des ticks par step */}
        <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#00FF41] border-b border-[#00FF41]/30 pb-2">
            REPRÉSENTATION ÉCRAN GROOVE LSDJ (STEPS 00–07)
          </h3>

          <div className="space-y-2.5">
            {Array.from({ length: 8 }, (_, step) => {
              const isEven = step % 2 === 0;
              const ticks = isEven ? grooveEven : grooveOdd;
              return (
                <div key={step} className="flex items-center gap-3 text-xs">
                  <span className="w-8 font-bold text-[#00FF41]/80">{toHex(step, 2)}</span>
                  <span className="w-8 bg-[#00FF41]/15 border border-[#00FF41]/40 text-center py-0.5 rounded font-bold">
                    {toHex(ticks, 2)}
                  </span>
                  <div className="flex-1 flex gap-1">
                    {Array.from({ length: 15 }, (_, t) => (
                      <div
                        key={t}
                        className={`h-4 flex-1 rounded-xs transition-all ${
                          t < ticks
                            ? isEven
                              ? 'bg-[#00FF41] shadow-[0_0_6px_#00FF41]'
                              : 'bg-[#00FF41]/65'
                            : 'bg-[#00FF41]/10'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="w-14 text-right text-[11px] text-[#00FF41]/70">
                    {ticks} ticks
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MODULE 3 : GÉNÉRATEUR DE KITS DRUM & WAVEFORMS (SYNTH & DRUM HEX LAB)
// ============================================================================

const SynthDrumHexLab = ({ ensureAudio }) => {
  // --- État Synth Drum Designer ---
  const [drumType, setDrumType] = useState('kick'); // kick, snare, hihat
  const [drumPitch, setDrumPitch] = useState(48); // Note de départ MIDI
  const [pitchDrop, setPitchDrop] = useState(24); // Amplitude de chute Pxx
  const [drumDecay, setDrumDecay] = useState(4); // Vitesse enveloppe (1-7)
  const [noiseMode, setNoiseMode] = useState('15bit'); // 15bit (souffle) ou 7bit (métallique)

  // --- État Wave Frame Editor (32 samples 4-bit : 0 à 15) ---
  const [waveSamples, setWaveSamples] = useState(WAVE_PRESETS.saw.samples);
  const [isDrawingWave, setIsDrawingWave] = useState(false);
  const [isPlayingWave, setIsPlayingWave] = useState(false);
  const [waveNote, setWaveNote] = useState(36); // C-3 par défaut
  const [copiedWave, setCopiedWave] = useState(false);

  // Presets Drum automatiques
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

  // Synthèse audio du Drum via Web Audio API
  const triggerDrumSound = () => {
    const ctx = ensureAudio();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = Math.max(0.05, (8 - drumDecay) * 0.08);

    if (drumType === 'kick' || drumType === 'snare') {
      // Oscillateur tonal (Triangle/Pulse avec Pitch Drop)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';

      const startFreq = 440 * Math.pow(2, (drumPitch - 69) / 12);
      const endFreq = Math.max(28, 440 * Math.pow(2, (drumPitch - pitchDrop - 69) / 12));

      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration * 0.7);

      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    if (drumType === 'snare' || drumType === 'hihat') {
      // Générateur de bruit LFSR simulé (7-bit métallique ou 15-bit blanc)
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      const stepHold = noiseMode === '7bit' ? 12 : 2;
      let holdVal = 0;
      for (let i = 0; i < bufferSize; i++) {
        if (i % stepHold === 0) {
          holdVal = Math.random() * 2 - 1;
        }
        data[i] = holdVal;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = drumType === 'hihat' ? 'highpass' : 'bandpass';
      filter.frequency.setValueAtTime(drumType === 'hihat' ? 5500 : 1800, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(drumType === 'snare' ? 0.3 : 0.25, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
    }
  };

  // Calcul des valeurs hexadécimales LSDJ à afficher pour le Drum
  const drumLsdjHex = useMemo(() => {
    const noteName = NOTES[drumPitch % 12];
    const octave = Math.floor(drumPitch / 12) - 1;
    // Pxx descendant en complément à 2 (ex: -28 -> E4)
    const pVal = pitchDrop === 0 ? '00' : toHex(256 - Math.min(120, pitchDrop * 2), 2);
    const envHex = `F${drumDecay}`;
    const shapeHex = noiseMode === '7bit' ? 'FF' : '00';
    return {
      note: `${noteName}-${octave}`,
      envHex,
      pVal,
      shapeHex
    };
  }, [drumPitch, pitchDrop, drumDecay, noiseMode]);

  // Conversion des 32 samples 4-bit en 16 octets hexadécimaux LSDJ
  const waveHexBytes = useMemo(() => {
    const bytes = [];
    for (let i = 0; i < 32; i += 2) {
      const high = waveSamples[i] & 0xf;
      const low = waveSamples[i + 1] & 0xf;
      bytes.push(`${high.toString(16).toUpperCase()}${low.toString(16).toUpperCase()}`);
    }
    return bytes;
  }, [waveSamples]);

  // Écoute continue de la Waveform personnalisée via PeriodicWave
  useEffect(() => {
    if (!isPlayingWave) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    // Calcul de la transformée de Fourier discrète (DFT) des 32 échantillons
    const N = 32;
    const real = new Float32Array(17);
    const imag = new Float32Array(17);

    for (let k = 1; k <= 16; k++) {
      let sumRe = 0;
      let sumIm = 0;
      for (let n = 0; n < N; n++) {
        const normalized = (waveSamples[n] - 7.5) / 7.5;
        const angle = (2 * Math.PI * k * n) / N;
        sumRe += normalized * Math.cos(angle);
        sumIm -= normalized * Math.sin(angle);
      }
      real[k] = (2 / N) * sumRe;
      imag[k] = (2 / N) * sumIm;
    }

    const periodicWave = ctx.createPeriodicWave(real, imag);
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
  }, [isPlayingWave, waveSamples, waveNote, ensureAudio]);

  const handleWaveCellPaint = (colIndex, rowValue) => {
    setWaveSamples((prev) => {
      const next = [...prev];
      next[colIndex] = rowValue;
      return next;
    });
  };

  const copyWaveBytes = () => {
    const formatted = waveHexBytes.join(' ');
    navigator.clipboard.writeText(formatted);
    setCopiedWave(true);
    setTimeout(() => setCopiedWave(false), 2000);
  };

  return (
    <div className="space-y-8">
      {/* SECTION 1 : SYNTH DRUM DESIGNER */}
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

        {/* Sélecteur Kick / Snare / Hi-Hat */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'kick', label: 'KICK (WAV / PU1)' },
            { id: 'snare', label: 'SNARE (NOISE + WAV)' },
            { id: 'hihat', label: 'HI-HAT (NOISE 7-BIT)' }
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
          {/* Sliders */}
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

          {/* Fiche Instrument LSDJ générée */}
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

      {/* SECTION 2 : WAVE FRAME EDITOR (32x16 PIXELS / 16 OCTETS HEX) */}
      <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#00FF41]/30 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#00FF41] flex items-center gap-2">
              <Grid className="w-5 h-5" />
              2. WAVE FRAME EDITOR (32 SAMPLES 4-BIT / 16 BYTES)
            </h2>
            <p className="text-xs text-[#00FF41]/70">
              Cliquez et glissez sur la matrice 32×16 pour dessiner votre forme d’onde personnalisée pour le canal WAV.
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

        {/* Presets de Waveforms */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(WAVE_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              onClick={() => setWaveSamples([...preset.samples])}
              className="px-2.5 py-1 rounded text-xs bg-black border border-[#00FF41]/40 text-[#00FF41] hover:bg-[#00FF41]/20 cursor-pointer"
            >
              {preset.name}
            </button>
          ))}
        </div>

        {/* Grille Interactive 32 x 16 */}
        <div
          className="bg-black border border-[#00FF41]/60 p-2 rounded overflow-x-auto select-none"
          onMouseLeave={() => setIsDrawingWave(false)}
          onMouseUp={() => setIsDrawingWave(false)}
        >
          <div className="min-w-[540px] grid grid-cols-32 gap-[2px]">
            {waveSamples.map((val, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-[2px]">
                {Array.from({ length: 16 }, (_, r) => {
                  const rowVal = 15 - r; // 15 en haut, 0 en bas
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

        {/* Sortie Hexadécimale 16 Octets */}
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
};

// ============================================================================
// MODULE 4 : GRIMOIRE DES COMMANDES LSDJ (HEX COMMAND DECODER)
// ============================================================================

const HexCommandDecoder = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCmd, setSelectedCmd] = useState('V');
  const [hexInput, setHexInput] = useState('42');

  const filteredCommands = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return LSDJ_COMMANDS;
    return LSDJ_COMMANDS.filter(
      (c) =>
        c.cmd.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.shortDesc.toLowerCase().includes(q) ||
        c.details.toLowerCase().includes(q)
    );
  }, [searchTerm]);

  const activeCommandObj = useMemo(
    () => LSDJ_COMMANDS.find((c) => c.cmd === selectedCmd) || LSDJ_COMMANDS[0],
    [selectedCmd]
  );

  // Analyse de l'octet XY saisi dans le simulateur
  const decodedSim = useMemo(() => {
    const clean = hexInput.replace(/[^0-9A-Fa-f]/g, '').slice(0, 2).padEnd(2, '0');
    const numeric = parseInt(clean, 16) || 0;
    const x = (numeric >> 4) & 0xf;
    const y = numeric & 0xf;
    return {
      hexStr: clean.toUpperCase(),
      numeric,
      x,
      y,
      binary: numeric.toString(2).padStart(8, '0'),
      interpretation: activeCommandObj.decode(numeric)
    };
  }, [hexInput, activeCommandObj]);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#00FF41]/30 pb-4">
        <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
          <BookOpen className="w-5 h-5" />
          HEX COMMAND DECODER // GRIMOIRE LSDJ
        </h2>
        <p className="text-xs text-[#00FF41]/70 mt-1">
          Explorez toutes les commandes hexadécimales de LSDJ et testez n’importe quel octet <code className="text-[#00FF41]">XY</code> en temps réel.
        </p>
      </div>

      {/* Simulateur Interactif d'Octet XY */}
      <div className="bg-[#020804] border-2 border-[#00FF41]/60 rounded-lg p-5 shadow-[0_0_25px_rgba(0,255,65,0.12)]">
        <div className="text-xs font-bold uppercase tracking-wider text-[#00FF41]/80 mb-3 flex items-center gap-2">
          <Terminal className="w-4 h-4" />
          SIMULATEUR D’OCTET HEXADÉCIMAL ({activeCommandObj.cmd}
          {decodedSim.hexStr})
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Sélecteur de commande + Entrée Hex */}
          <div className="md:col-span-5 flex items-center gap-2">
            <select
              value={selectedCmd}
              onChange={(e) => setSelectedCmd(e.target.value)}
              className="bg-black border border-[#00FF41] rounded px-3 py-2.5 text-lg font-bold text-[#00FF41] focus:outline-none"
            >
              {LSDJ_COMMANDS.map((c) => (
                <option key={c.cmd} value={c.cmd}>
                  {c.cmd} - {c.name.split(' ')[0]}
                </option>
              ))}
            </select>

            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#00FF41]/60 font-bold text-lg">
                {selectedCmd}
              </span>
              <input
                type="text"
                maxLength={2}
                value={hexInput}
                onChange={(e) => setHexInput(e.target.value.toUpperCase())}
                placeholder="00"
                className="w-full bg-black border border-[#00FF41] rounded pl-8 pr-3 py-2.5 text-lg font-bold text-[#00FF41] uppercase tracking-widest focus:outline-none"
              />
            </div>
          </div>

          {/* Décomposition Nibbles X / Y & Binaire */}
          <div className="md:col-span-7 grid grid-cols-3 gap-2 text-xs">
            <div className="bg-black/80 border border-[#00FF41]/30 p-2.5 rounded">
              <div className="text-[#00FF41]/60">NIBBLE X ({activeCommandObj.xLabel})</div>
              <div className="text-base font-bold mt-0.5">
                ${decodedSim.x.toString(16).toUpperCase()} <span className="text-xs font-normal">(Déc: {decodedSim.x})</span>
              </div>
            </div>

            <div className="bg-black/80 border border-[#00FF41]/30 p-2.5 rounded">
              <div className="text-[#00FF41]/60">NIBBLE Y ({activeCommandObj.yLabel})</div>
              <div className="text-base font-bold mt-0.5">
                ${decodedSim.y.toString(16).toUpperCase()} <span className="text-xs font-normal">(Déc: {decodedSim.y})</span>
              </div>
            </div>

            <div className="bg-black/80 border border-[#00FF41]/30 p-2.5 rounded">
              <div className="text-[#00FF41]/60">DÉCIMAL / BINAIRE</div>
              <div className="text-base font-bold mt-0.5">
                {decodedSim.numeric} <span className="text-[11px] font-normal text-[#00FF41]/70">({decodedSim.binary})</span>
              </div>
            </div>
          </div>
        </div>

        {/* Traduction musicale directe */}
        <div className="mt-4 bg-[#00FF41]/15 border border-[#00FF41]/50 rounded p-3">
          <div className="text-[11px] uppercase text-[#00FF41]/80 font-bold">
            INTERPRÉTATION MUSICALE LSDJ :
          </div>
          <div className="text-sm sm:text-base font-bold text-[#B8FFCA] mt-0.5">
            {decodedSim.interpretation}
          </div>
        </div>
      </div>

      {/* Barre de recherche */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#00FF41]/60" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Rechercher une commande (ex: Vibrato, Kick, Sweep, Delay, Arpège, P, V, E)..."
          className="w-full bg-black/80 border border-[#00FF41]/40 rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#00FF41] placeholder-[#00FF41]/40 focus:outline-none focus:border-[#00FF41]"
        />
      </div>

      {/* Liste des cartes de commandes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCommands.map((item) => {
          const isSelected = selectedCmd === item.cmd;
          return (
            <div
              key={item.cmd}
              onClick={() => setSelectedCmd(item.cmd)}
              className={`p-4 rounded-lg border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#00FF41]/15 border-[#00FF41] shadow-[0_0_15px_rgba(0,255,65,0.2)]'
                  : 'bg-black/75 border-[#00FF41]/30 hover:border-[#00FF41]/70'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded bg-[#00FF41] text-black font-bold text-lg flex items-center justify-center">
                    {item.cmd}
                  </span>
                  <div>
                    <h3 className="font-bold text-sm text-[#00FF41]">{item.name}</h3>
                    <span className="text-[11px] text-[#00FF41]/60 font-mono">Syntaxe : {item.syntax}</span>
                  </div>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded border border-[#00FF41]/40 text-[#00FF41]/80">
                  TESTER →
                </span>
              </div>

              <p className="text-xs font-semibold text-[#B8FFCA] mb-1.5">{item.shortDesc}</p>
              <p className="text-xs text-[#00FF41]/75 leading-relaxed">{item.details}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// APPLICATION PRINCIPALE (APP)
// ============================================================================

export default function App() {
  const [activeTab, setActiveTab] = useState('tables');
  const [audioReady, setAudioReady] = useState(false);
  const audioCtxRef = useRef(null);

  // Initialisation sécurisée de la Web Audio API au premier clic utilisateur
  const ensureAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtxRef.current = new AudioContextClass();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
    if (audioCtxRef.current && !audioReady) {
      setAudioReady(true);
    }
    return audioCtxRef.current;
  }, [audioReady]);

  const navItems = [
    { id: 'tables', label: '1. TABLES & ARPÈGES', icon: Cpu },
    { id: 'groove', label: '2. GROOVE & TEMPO', icon: Clock },
    { id: 'drums', label: '3. DRUMS & WAVEFORMS', icon: Disc },
    { id: 'commands', label: '4. GRIMOIRE HEX', icon: BookOpen }
  ];

  return (
    <div
      onClick={ensureAudio}
      className="min-h-screen bg-[#020503] text-[#00FF41] font-mono relative overflow-x-hidden selection:bg-[#00FF41] selection:text-black"
    >
      {/* Pluie Matrix en arrière-plan */}
      <MatrixRainCanvas />

      {/* Effet CRT Scanlines subtil sur tout l'écran */}
      <div
        className="fixed inset-0 pointer-events-none z-50 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.65) 0px, rgba(0, 0, 0, 0.65) 1px, transparent 1px, transparent 3px)'
        }}
      />

      {/* Conteneur principal */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        {/* Header Terminal */}
        <header className="bg-black/85 border border-[#00FF41]/60 rounded-xl p-5 mb-6 shadow-[0_0_30px_rgba(0,255,65,0.15)] backdrop-blur-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <Terminal className="w-7 h-7 text-[#00FF41] animate-pulse" />
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-widest text-[#00FF41] drop-shadow-[0_0_8px_rgba(0,255,65,0.7)]">
                  LSDJ // MATRIX HEX ARCHITECT
                </h1>
              </div>
              <p className="text-xs text-[#00FF41]/75 mt-1">
                POSTE DE TRAVAIL CHIPTUNE POUR LITTLE SOUND DJ (GAME BOY DMG-01) — V9.4.X COMPATIBLE
              </p>
            </div>

            <div className="flex items-center gap-3 self-start md:self-center">
              <div
                className={`px-3 py-1.5 rounded-full text-xs border flex items-center gap-2 ${
                  audioReady
                    ? 'border-[#00FF41] bg-[#00FF41]/15 text-[#00FF41]'
                    : 'border-amber-400/60 bg-amber-950/40 text-amber-300'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                {audioReady ? 'AUDIO DMG : ACTIF' : 'CLIQUEZ POUR ACTIVER AUDIO'}
              </div>
            </div>
          </div>

          {/* Navigation par Onglets */}
          <nav className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-5 pt-4 border-t border-[#00FF41]/30">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#00FF41] text-black border-[#00FF41] shadow-[0_0_20px_rgba(0,255,65,0.5)]'
                      : 'bg-black/80 text-[#00FF41] border-[#00FF41]/40 hover:border-[#00FF41] hover:bg-[#00FF41]/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Zone de contenu du module actif */}
        <main className="bg-black/85 border border-[#00FF41]/50 rounded-xl p-5 sm:p-6 shadow-[0_0_25px_rgba(0,255,65,0.1)] backdrop-blur-xs">
          {activeTab === 'tables' && (
            <TableArpArchitect audioCtxRef={audioCtxRef} ensureAudio={ensureAudio} />
          )}
          {activeTab === 'groove' && <GrooveSyncMatrix />}
          {activeTab === 'drums' && <SynthDrumHexLab ensureAudio={ensureAudio} />}
          {activeTab === 'commands' && <HexCommandDecoder />}
        </main>

        {/* Footer */}
        <footer className="mt-6 text-center text-[11px] text-[#00FF41]/50">
          SYSTEM READY // 4 CANAUX : PU1 • PU2 • WAV (4-BIT 32-SAMPLES) • NOISE (LFSR 7/15-BIT) // 59.7275 HZ V-BLANK
        </footer>
      </div>
    </div>
  );
}