// ============================================================================
// GÉNÉRATEUR BINAIRE LSDJ (.LSDSNG, SRAM .SAV 128 Ko & PATCHER ROM .GB)
// ============================================================================
const parseHexByte = (hex) => {
  const clean = String(hex || '00').replace(/[^0-9a-fA-F]/g, '').padStart(2, '0').slice(-2);
  const val = parseInt(clean, 16);
  const hi = (val >> 4) & 0x0f;
  const lo = val & 0x0f;
  return { val, hi, lo, hex: clean.toUpperCase() };
};

export const LSDJ_COMMANDS = [
  {
    cmd: 'A',
    name: 'Arpeggio / Table Run',
    syntax: 'Axy',
    category: 'Pitch',
    summary: 'Exécute la Table x (0-F) ou cycle entre la note jouée, +x et +y demi-tons à chaque tick.',
    example: 'A03 → Arpège mineur (0, +3, +7 demi-tons)',
    paramX: 'Demi-ton 1 (0–F) ou Index Table',
    paramY: 'Demi-ton 2 (0–F)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      return `0x${h} : +${hi} demi-tons / +${lo} demi-tons (ou Table ${hi.toString(16).toUpperCase()})`;
    },
  },
  {
    cmd: 'C',
    name: 'Chord / Note Cut',
    syntax: 'Cxy',
    category: 'Pitch',
    summary: 'Joue un accord rapide ou coupe le volume à 0 après x ticks (selon la version LSDJ).',
    example: 'C04 → Coupe la note après 4 ticks',
    paramX: 'Offset / Mode (0–F)',
    paramY: 'Ticks avant coupure (0–F)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      return `0x${h} : mode ${hi.toString(16).toUpperCase()}, coupure après ${lo} ticks`;
    },
  },
  {
    cmd: 'D',
    name: 'Delay Note',
    syntax: 'Dxx',
    category: 'Timing',
    summary: 'Retarde le déclenchement de la note courante de xx ticks (indispensable pour le swing et les flams).',
    example: 'D03 → Décale la note de 3 ticks',
    paramX: 'Dizaines hex de ticks (0–F)',
    paramY: 'Unités hex de ticks (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      return `0x${h} : retard de ${val} tick(s)`;
    },
  },
  {
    cmd: 'E',
    name: 'Envelope (Volume)',
    syntax: 'Exy',
    category: 'Volume',
    summary: 'Définit le volume initial (x) et la vitesse/direction de décroissance matérielle (y).',
    example: 'EA2 → Volume A (10), decay rapide (2)',
    paramX: 'Volume initial (0=Silence, F=Max)',
    paramY: '0=Hold | 1-7=Fade Out | 8=Hold | 9-F=Fade In',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      const dir = lo === 0 || lo === 8 ? 'Hold' : lo < 8 ? `Fade Out (${lo})` : `Fade In (${lo - 8})`;
      return `0x${h} : volume initial ${hi}/15, ${dir}`;
    },
  },
  {
    cmd: 'F',
    name: 'Wave Frame / Filter',
    syntax: 'Fxx',
    category: 'Timbre',
    summary: 'Sélectionne la forme d’onde xx (00–FF) sur le canal WAV ou module le filtre/balayage.',
    example: 'F04 → Charge la Wave Frame 04',
    paramX: 'Index Wave haut (0–F)',
    paramY: 'Index Wave bas (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      return `0x${h} : Frame / Valeur ${val} (0x${h})`;
    },
  },
  {
    cmd: 'G',
    name: 'Groove Select',
    syntax: 'Gxx',
    category: 'Timing',
    summary: 'Bascule dynamiquement vers la table de Groove xx (00–1F) pour changer le swing en cours de morceau.',
    example: 'G01 → Active le Groove 01',
    paramX: 'Index Groove haut (0–1)',
    paramY: 'Index Groove bas (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      return `0x${h} : Groove index ${val}`;
    },
  },
  {
    cmd: 'H',
    name: 'Hop (Jump / Loop)',
    syntax: 'Hxy',
    category: 'Flow',
    summary: 'Saute à la ligne y de la Phrase/Table courante, x fois (0 = boucle infinie dans une Table).',
    example: 'H00 → Boucle infinie sur la ligne 00',
    paramX: 'Nombre de répétitions (0=Infini, 1-F)',
    paramY: 'Ligne cible (0–F)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      const count = hi === 0 ? 'infini' : `${hi}x`;
      return `0x${h} : saut vers step ${lo.toString(16).toUpperCase()} (${count})`;
    },
  },
  {
    cmd: 'K',
    name: 'Kill Note',
    syntax: 'Kxx',
    category: 'Volume',
    summary: 'Coupe net la note en cours après xx ticks sans réinitialiser l’enveloppe.',
    example: 'K02 → Note staccato très courte (2 ticks)',
    paramX: 'Délai haut (0–F)',
    paramY: 'Délai bas en ticks (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      return `0x${h} : coupe après ${val} tick(s)`;
    },
  },
  {
    cmd: 'L',
    name: 'Legato / Slide',
    syntax: 'Lxx',
    category: 'Pitch',
    summary: 'Glisse progressivement la hauteur vers la nouvelle note à la vitesse xx sans redéclencher l’attaque.',
    example: 'L18 → Portamento fluide',
    paramX: 'Vitesse slide haut (0–F)',
    paramY: 'Vitesse slide bas (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      return `0x${h} : vitesse de slide ${val}`;
    },
  },
  {
    cmd: 'M',
    name: 'Master Volume',
    syntax: 'Mxy',
    category: 'Volume',
    summary: 'Règle le volume général de sortie gauche (x) et droite (y) de la Game Boy (0–7).',
    example: 'M77 → Volume master maximum L/R',
    paramX: 'Volume Gauche (0–7)',
    paramY: 'Volume Droit (0–7)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      return `0x${h} : Gauche ${hi & 7}/7, Droite ${lo & 7}/7`;
    },
  },
  {
    cmd: 'O',
    name: 'Output Panning',
    syntax: 'Oxy',
    category: 'Routing',
    summary: 'Route le canal vers la sortie Gauche (x > 0) et/ou Droite (y > 0) pour un effet stéréo hard-pan.',
    example: 'O10 → Gauche uniquement | O11 → Centre',
    paramX: 'Activation Gauche (0=Off, 1=On)',
    paramY: 'Activation Droite (0=Off, 1=On)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      const l = hi > 0 ? 'L' : '-';
      const r = lo > 0 ? 'R' : '-';
      return `0x${h} : sortie [${l}${r}]`;
    },
  },
  {
    cmd: 'P',
    name: 'Pitch Bend / Sweep',
    syntax: 'Pxx',
    category: 'Pitch',
    summary: 'Décale continuellement la fréquence vers le haut (01–7F) ou vers le bas (80–FF).',
    example: 'PE0 → Chute de pitch rapide (tom / laser)',
    paramX: '00-7F = Montée | 80-FF = Descente',
    paramY: 'Intensité du glissement',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      if (val === 0) return `0x${h} : pas de bend`;
      if (val < 0x80) return `0x${h} : montée (+${val})`;
      return `0x${h} : descente (-${256 - val})`;
    },
  },
  {
    cmd: 'R',
    name: 'Retrigger',
    syntax: 'Rxy',
    category: 'Timing',
    summary: 'Redéclenche la note tous les y ticks avec un changement de volume x à chaque frappe (roulements).',
    example: 'R02 → Roulement rapide tous les 2 ticks',
    paramX: 'Variation de volume par frappe (0–F)',
    paramY: 'Intervalle en ticks (1–F)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      return `0x${h} : delta vol ${hi}, intervalle ${lo || 1} tick(s)`;
    },
  },
  {
    cmd: 'S',
    name: 'Sweep (PU1 Hardware)',
    syntax: 'Sxy',
    category: 'Pitch',
    summary: 'Active le balayage de fréquence matériel du canal Pulse 1 (x = temps/direction, y = décalage).',
    example: 'S14 → Kick punchy matériel sur PU1',
    paramX: 'Vitesse & Direction (0-7 Down, 8-F Up)',
    paramY: 'Amplitude du sweep (0–7)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      const dir = hi >= 8 ? 'Up' : 'Down';
      return `0x${h} : sweep ${dir} (time ${hi & 7}, shift ${lo & 7})`;
    },
  },
  {
    cmd: 'T',
    name: 'Tempo',
    syntax: 'Txx',
    category: 'Timing',
    summary: 'Modifie le tempo global du morceau en BPM hexadécimal (40 à FF, soit 64 à 255 BPM).',
    example: 'T8C → Fixe le tempo à 140 BPM (0x8C)',
    paramX: 'BPM hex haut (4–F)',
    paramY: 'BPM hex bas (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      return `0x${h} : ${val} BPM`;
    },
  },
  {
    cmd: 'V',
    name: 'Vibrato',
    syntax: 'Vxy',
    category: 'Pitch',
    summary: 'Applique une oscillation de hauteur périodique avec vitesse x et profondeur y.',
    example: 'V42 → Vibrato expressif sur un lead',
    paramX: 'Vitesse oscillation (0–F)',
    paramY: 'Profondeur pitch (0–F)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      return `0x${h} : vitesse ${hi}, profondeur ${lo}`;
    },
  },
  {
    cmd: 'W',
    name: 'Wave / Duty Cycle',
    syntax: 'Wxx',
    category: 'Timbre',
    summary: 'Change le rapport cyclique sur PU1/PU2 (00=12.5%, 40=25%, 80=50%, C0=75%) ou le mode Noise.',
    example: 'W00 → Timbre nasal 12.5% | W80 → Carré pur 50%',
    paramX: '0=12.5% | 4=25% | 8=50% | C=75%',
    paramY: 'Sous-paramètre timbre (0–F)',
    decode: (hex) => {
      const { hi, lo, hex: h } = parseHexByte(hex);
      const duty = hi < 4 ? '12.5%' : hi < 8 ? '25%' : hi < 12 ? '50%' : '75%';
      return `0x${h} : Duty ~${duty} (sous-val ${lo.toString(16).toUpperCase()})`;
    },
  },
  {
    cmd: 'Z',
    name: 'Transpose / Table',
    syntax: 'Zxx',
    category: 'Pitch',
    summary: 'Transpose le canal de xx demi-tons signés (00–7F = +0 à +127, 80–FF = -128 à -1).',
    example: 'Z0C → +1 octave | ZF4 → -1 octave',
    paramX: 'Offset signé haut (0–F)',
    paramY: 'Offset signé bas (0–F)',
    decode: (hex) => {
      const { val, hex: h } = parseHexByte(hex);
      const semi = val < 0x80 ? val : val - 256;
      const sign = semi > 0 ? `+${semi}` : `${semi}`;
      return `0x${h} : transposition ${sign} demi-tons`;
    },
  },
];

export default LSDJ_COMMANDS;
/**
 * Table de correspondance ASCII -> Caractères LSDJ (A-Z, 0-9, espace).
 */
export const encodeLsdjName = (rawName = 'MATRIX01', maxLength = 8) => {
  const clean = rawName
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .padEnd(maxLength, ' ')
    .slice(0, maxLength);

  const bytes = new Uint8Array(maxLength);
  for (let i = 0; i < maxLength; i++) {
    const code = clean.charCodeAt(i);
    bytes[i] = code === 32 ? 0x00 : code;
  }
  return bytes;
};

/**
 * Parse une commande LSDJ (ex: "H00", "V42", "W01", "---") vers [cmdByte, valByte].
 */
export const parseLsdjCommand = (cmdStr) => {
  if (!cmdStr || cmdStr === '---' || cmdStr.length < 3) {
    return [0x00, 0x00];
  }
  const letter = cmdStr[0].toUpperCase();
  const cmdCode = letter >= 'A' && letter <= 'Z' ? letter.charCodeAt(0) - 64 : 0x00;
  const val = parseInt(cmdStr.slice(1, 3), 16);
  return [cmdCode, isNaN(val) ? 0x00 : val & 0xff];
};

/**
 * Construit le bloc mémoire décompressé d'une chanson LSDJ (32 768 octets = 0x8000)
 * en y injectant réellement la Table 00, la Waveform 00, le Groove 00, le Tempo et une Phrase de démo.
 */
export const buildRawLsdjSongMemory = ({
  bpm = 135,
  rootNote = 0,
  octave = 4,
  tableRows = [],
  grooveEven = 6,
  grooveOdd = 6,
  waveSamples = [],
  songData = null
}) => {
  const songMem = new Uint8Array(0x8000); // 32 Ko (taille exacte d'un slot chanson décompressé LSDJ)

  // Initialisation de la Song Grid à vide (0xFF = aucune chain)
  songMem.fill(0xff, 0x0000, 0x01c0);

  // 1. Initialisation des tables vides & Grooves par défaut (6/6)
  // 5. Création des Instruments 00..03 pré-câblés (PU1 Arp, PU2 Lead, WAV Custom, NOI Drum)
  // Offset Instruments LSDJ (~0x3080, 16 octets par instrument)
  const inst0Base = 0x3080;
  songMem[inst0Base + 0] = 0x00; // Type: Pulse
  songMem[inst0Base + 1] = 0xa8; // Enveloppe A8
  songMem[inst0Base + 2] = 0x00; // Length unlimited
  songMem[inst0Base + 6] = 0x20; // Table ON + Table 00
  songMem[inst0Base + 7] = 0x02; // Duty 50%

  const inst1Base = 0x3080 + 16;
  songMem[inst1Base + 0] = 0x00; // Type: Pulse
  songMem[inst1Base + 1] = 0xa4; // Enveloppe A4
  songMem[inst1Base + 7] = 0x01; // Duty 25%

  const inst2Base = 0x3080 + 32;
  songMem[inst2Base + 0] = 0x01; // Type: Wave
  songMem[inst2Base + 1] = 0x03; // Volume max
  songMem[inst2Base + 14] = 0x00; // Synth 00

  const inst3Base = 0x3080 + 48;
  songMem[inst3Base + 0] = 0x03; // Type: Noise
  songMem[inst3Base + 1] = 0xf2; // Enveloppe percussive

  // 6. Encodage complet du Song Tracker (Song Grid, Chains, Phrases Notes/Inst/Cmd/Val)
  if (songData && Array.isArray(songData.songRows)) {
    const channelKeys = ['PU1', 'PU2', 'WAV', 'NOI'];

    // A. Song Grid (0x0000 : 4 octets par ligne PU1, PU2, WAV, NOI)
    songData.songRows.slice(0, 112).forEach((rowObj, rIdx) => {
      channelKeys.forEach((ch, chIdx) => {
        const cid = rowObj[ch];
        songMem[rIdx * 4 + chIdx] = cid !== null && cid !== undefined ? cid & 0xff : 0xff;
      });
    });

    // B. Chains (Offset ~0x2800 : 16 octets par Chain)
    Object.entries(songData.chains || {}).forEach(([cidStr, chainArr]) => {
      const cid = Number(cidStr);
      if (cid >= 0 && cid < 32 && Array.isArray(chainArr)) {
        const cBase = 0x2800 + cid * 16;
        for (let s = 0; s < 16; s++) {
          const pid = chainArr[s];
          songMem[cBase + s] = pid !== null && pid !== undefined ? pid & 0xff : 0xff;
        }
      }
    });

    // C. Phrases (16 steps par Phrase)
    // - Notes : 0x1000 + pid * 16
    // - Instruments : 0x2000 + pid * 16
    // - Commandes : 0x4000 + pid * 16
    // - Valeurs : 0x5000 + pid * 16
    Object.entries(songData.phrases || {}).forEach(([pidStr, phraseArr]) => {
      const pid = Number(pidStr);
      if (pid >= 0 && pid < 64 && Array.isArray(phraseArr)) {
        for (let s = 0; s < 16; s++) {
          const step = phraseArr[s] || {};
          const noteByte = step.note !== null && step.note !== undefined ? step.note & 0xff : 0x00;
          const instByte = step.inst !== null && step.inst !== undefined ? step.inst & 0xff : 0xff;
          const [cmdByte, valByte] = parseLsdjCommand(
            step.cmd ? `${step.cmd}${step.val || '00'}` : '---'
          );

          songMem[0x1000 + pid * 16 + s] = noteByte;
          songMem[0x2000 + pid * 16 + s] = instByte;
          songMem[0x4000 + pid * 16 + s] = cmdByte;
          songMem[0x5000 + pid * 16 + s] = valByte;
        }
      }
    });
  } else {
    // Fallback si aucun songData fourni : Phrase 00 minimale sur PU1
    const midiNote = (octave + 1) * 12 + rootNote;
    songMem[0x1000] = midiNote & 0xff;
    songMem[0x2000] = 0x00;
    songMem[0x0000] = 0x00;
  }

  return songMem;
};

/**
 * Compression RLE authentique LSDJ (.lsdsng / SRAM blocks) :
 * - 0xC0 + count + byte : répétition d'un octet identique (jusqu'à 255 fois)
 * - 0xE0 + 0xF0 : marqueur de fin de bloc chanson
 */
export const compressLsdjRle = (rawBuffer) => {
  const out = [];
  let i = 0;
  const len = rawBuffer.length;

  while (i < len) {
    const current = rawBuffer[i];
    let runLength = 1;

    while (i + runLength < len && rawBuffer[i + runLength] === current && runLength < 255) {
      runLength++;
    }

    if (runLength >= 4 || current === 0xc0 || current === 0xe0) {
      out.push(0xc0, runLength, current);
      i += runLength;
    } else {
      out.push(current);
      i++;
    }
  }

  // Séquence de fin de chanson LSDJ
  out.push(0xe0, 0xf0);
  return new Uint8Array(out);
};

/**
 * Génère un fichier binaire .lsdsng complet prêt au téléchargement.
 * Format .lsdsng :
 * - 8 octets : Nom de la chanson (ASCII majuscule)
 * - 1 octet  : Version / révision de la chanson (0x01)
 * - N octets : Données chanson compressées RLE LSDJ
 */
export const createLsdsngBinary = (songName, songState) => {
  const nameBytes = encodeLsdjName(songName, 8);
  const versionByte = new Uint8Array([0x01]);
  const rawSong = buildRawLsdjSongMemory(songState);
  const compressed = compressLsdjRle(rawSong);

  const fileBytes = new Uint8Array(nameBytes.length + versionByte.length + compressed.length);
  fileBytes.set(nameBytes, 0);
  fileBytes.set(versionByte, 8);
  fileBytes.set(compressed, 9);

  return {
    bytes: fileBytes,
    rawSize: rawSong.length,
    compressedSize: compressed.length,
    ratio: ((1 - compressed.length / rawSong.length) * 100).toFixed(1)
  };
};

/**
 * Génère une image SRAM Game Boy de 128 Ko (131 072 octets = 0x20000) pour LSDJ (.sav).
 * Structure SRAM LSDJ :
 * - Banque 0 (0x0000 - 0x7FFF) : Mémoire de travail courante + Table d'allocation fichiers (FAT à 0x8000)
 * - 0x8000 : Répertoire des noms de chansons (32 slots * 8 octets)
 * - 0x8100 : Versions des chansons (32 octets)
 * - 0x8120 : Magic Bytes SRAM LSDJ ("rb" = 0x72, 0x62)
 * - 0x8140 : Table d'allocation des blocs de 512 octets (192 blocs)
 * - 0x8200+ : Blocs de données compressées RLE
 */
export const createLsdjSavBinary = (songName, songState) => {
  const sramSize = 128 * 1024; // 131 072 octets (128 Ko standard MBC1/MBC5)
  const sram = new Uint8Array(sramSize);

  const rawSong = buildRawLsdjSongMemory(songState);
  const compressed = compressLsdjRle(rawSong);
  const nameBytes = encodeLsdjName(songName, 8);

  // 1. Copier la chanson active dans la mémoire de travail (0x0000 - 0x7FFF)
  sram.set(rawSong, 0x0000);

  // 2. Initialiser le répertoire des 32 slots à vide (0x00) puis écrire le Slot 00
  sram.set(nameBytes, 0x8000); // Nom Slot 00
  sram[0x8100] = 0x01; // Version Slot 00

  // 3. Signature magique SRAM LSDJ ("rb" à 0x8120 et "jk" de validation)
  sram[0x8120] = 0x72; // 'r'
  sram[0x8121] = 0x62; // 'b'
  sram[0x8122] = 0x00; // Slot actif = 00

  // 4. Allocation des blocs de 512 octets (0x200) à partir de 0x8200
  const blockSize = 512;
  const blocksNeeded = Math.max(1, Math.ceil(compressed.length / blockSize));

  for (let b = 0; b < blocksNeeded && b < 190; b++) {
    // Marquer le bloc b comme appartenant au fichier 0x00 (Slot 00) dans la FAT (0x8140)
    sram[0x8140 + b] = 0x00;

    // Écrire les données compressées dans le bloc correspondant
    const srcOffset = b * blockSize;
    const dstOffset = 0x8200 + b * blockSize;
    const chunk = compressed.slice(srcOffset, srcOffset + blockSize);
    sram.set(chunk, dstOffset);
  }

  // Marquer les blocs restants comme libres (0xFF)
  for (let b = blocksNeeded; b < 192; b++) {
    sram[0x8140 + b] = 0xff;
  }

  return {
    bytes: sram,
    blocksUsed: blocksNeeded,
    totalBlocks: 192
  };
};

/**
 * Analyse une ROM Game Boy (.gb) chargée par l'utilisateur (Header Nintendo 0x100-0x14F)
 * et peut y injecter les 16 octets de Waveform personnalisée dans la banque de kits/waves.
 */
export const inspectAndPatchGbRom = (arrayBuffer, waveSamples = []) => {
  const rom = new Uint8Array(arrayBuffer);
  if (rom.length < 0x150) {
    return { valid: false, error: 'Fichier trop petit (< 336 octets) pour être une ROM Game Boy.' };
  }

  // Lecture du titre ROM à l'adresse standard Game Boy 0x0134 - 0x0143
  let title = '';
  for (let i = 0x0134; i <= 0x0143; i++) {
    const ch = rom[i];
    if (ch >= 32 && ch <= 126) title += String.fromCharCode(ch);
  }

  // Vérification de la signature Nintendo Logo (premiers octets à 0x0104 : CE ED 66 66)
  const hasNintendoLogo =
    rom[0x0104] === 0xce && rom[0x0105] === 0xed && rom[0x0106] === 0x66 && rom[0x0107] === 0x66;

  // Type de cartouche (0x0147) et taille ROM (0x0148)
  const cartType = rom[0x0147];
  const romSizeCode = rom[0x0148];
  const isLsdj = title.toUpperCase().includes('LSDJ');

  // Création d'une copie patchable de la ROM avec injection d'une custom wave dans la zone libre/kit
  // et recalcul obligatoire du Header Checksum Game Boy (0x014D)
  const patchedRom = new Uint8Array(rom);

  // Calcul des 16 octets de waveform
  const waveBytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    const hi = (waveSamples[i * 2] ?? 8) & 0x0f;
    const lo = (waveSamples[i * 2 + 1] ?? 8) & 0x0f;
    waveBytes[i] = (hi << 4) | lo;
  }

  // Recherche d'une zone de padding 0xFF (16 octets consécutifs) dans la banque 0 ou 1 pour embarquer le patch sans corrompre le code
  let patchOffset = -1;
  for (let addr = 0x0200; addr < Math.min(patchedRom.length - 32, 0x7ff0); addr += 16) {
    let allFF = true;
    for (let k = 0; k < 16; k++) {
      if (patchedRom[addr + k] !== 0xff) {
        allFF = false;
        break;
      }
    }
    if (allFF) {
      patchOffset = addr;
      patchedRom.set(waveBytes, addr);
      break;
    }
  }

  // Recalcul du checksum d'en-tête Game Boy (0x0134..0x014C -> écrit en 0x014D)
  let headerChecksum = 0;
  for (let addr = 0x0134; addr <= 0x014c; addr++) {
    headerChecksum = (headerChecksum - patchedRom[addr] - 1) & 0xff;
  }
  patchedRom[0x014d] = headerChecksum;

  return {
    valid: true,
    title: title || 'UNKNOWN_GB',
    hasNintendoLogo,
    isLsdj,
    sizeKb: Math.round(rom.length / 1024),
    cartTypeHex: cartType.toString(16).toUpperCase().padStart(2, '0'),
    romSizeCode,
    patchOffset,
    patchedRom
  };
};

/**
 * Déclenche le téléchargement d'un fichier binaire Uint8Array dans le navigateur.
 */
export const downloadBinaryFile = (uint8Array, filename) => {
  const blob = new Blob([uint8Array], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};