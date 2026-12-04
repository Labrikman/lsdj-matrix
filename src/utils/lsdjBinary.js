// ============================================================================
// GÉNÉRATEUR BINAIRE LSDJ (.LSDSNG, SRAM .SAV 128 Ko & PATCHER ROM .GB)
// ============================================================================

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
  waveSamples = []
}) => {
  const songMem = new Uint8Array(0x8000); // 32 Ko (taille exacte d'un slot chanson décompressé LSDJ)

  // 1. Initialisation des tables vides & Grooves par défaut (6/6)
  // Offset Grooves dans la structure mémoire LSDJ (~0x01C0)
  for (let g = 0; g < 32; g++) {
    const gBase = 0x01c0 + g * 16;
    for (let s = 0; s < 16; s++) {
      songMem[gBase + s] = g === 0 ? (s % 2 === 0 ? grooveEven : grooveOdd) : 0x06;
    }
  }

  // 2. Écriture du Tempo global (Offset ~0x3FA0) et horloge
  songMem[0x3fa0] = Math.max(40, Math.min(255, bpm));
  songMem[0x3fa1] = 0x01; // Sync mode off

  // 3. Injection de la Table 00 (16 steps) générée dans l'onglet Tables & Arpèges
  // Offsets mémoire LSDJ v8/v9 :
  // - Table Envelopes (0x0400 + tableId * 16)
  // - Table Transposes (0x0600 + tableId * 16)
  // - Table Cmd1 / Val1 (0x0800 / 0x0A00)
  // - Table Cmd2 / Val2 (0x0C00 / 0x0E00)
  for (let i = 0; i < 16; i++) {
    const row = tableRows[i] || { vol: '00', tsp: '00', cmd1: '---', cmd2: '---' };
    const volByte = parseInt(row.vol, 16) || 0x00;
    const tspByte = parseInt(row.tsp, 16) || 0x00;
    const [c1, v1] = parseLsdjCommand(row.cmd1);
    const [c2, v2] = parseLsdjCommand(row.cmd2);

    songMem[0x0400 + i] = volByte & 0xff;
    songMem[0x0600 + i] = tspByte & 0xff;
    songMem[0x0800 + i] = c1;
    songMem[0x0a00 + i] = v1;
    songMem[0x0c00 + i] = c2;
    songMem[0x0e00 + i] = v2;
  }

  // 4. Injection de la Waveform 32x16 (16 octets condensés 4-bit) dans Synth 00 / Wave 00
  // Offset Waveframes LSDJ (~0x6000)
  for (let i = 0; i < 16; i++) {
    const hi = (waveSamples[i * 2] ?? 8) & 0x0f;
    const lo = (waveSamples[i * 2 + 1] ?? 8) & 0x0f;
    songMem[0x6000 + i] = (hi << 4) | lo;
  }

  // 5. Création d'un Instrument 00 (PU1) pointant vers la Table 00 & Instrument 01 (WAV) pointant vers Wave 00
  // Offset Instruments LSDJ (~0x3080, 16 octets par instrument)
  const inst0Base = 0x3080;
  songMem[inst0Base + 0] = 0x00; // Type: Pulse
  songMem[inst0Base + 1] = 0xa8; // Enveloppe A8
  songMem[inst0Base + 2] = 0x00; // Length unlimited
  songMem[inst0Base + 6] = 0x20; // Table ON + Table 00
  songMem[inst0Base + 7] = 0x02; // Duty 50%

  const inst1Base = 0x3080 + 16;
  songMem[inst1Base + 0] = 0x01; // Type: Wave
  songMem[inst1Base + 1] = 0x03; // Volume max
  songMem[inst1Base + 14] = 0x00; // Synth 00

  // 6. Écriture de la Phrase 00 (16 steps) jouant la note fondamentale avec l'Instrument 00
  // Offset Phrase Notes (~0x1000), Phrase Instruments (~0x2000)
  const midiNote = (octave + 1) * 12 + rootNote;
  songMem[0x1000] = midiNote & 0xff; // Step 00 : Note fondamentale
  songMem[0x2000] = 0x00; // Step 00 : Instrument 00 (avec Table 00)

  // Chaîne 00 -> Phrase 00 sur PU1 et Song Row 00 -> Chain 00
  songMem[0x0000] = 0x00; // Song PU1 row 00 = Chain 00
  songMem[0x0001] = 0xff; // PU2 empty
  songMem[0x0002] = 0xff; // WAV empty
  songMem[0x0003] = 0xff; // NOISE empty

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