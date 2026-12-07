import React, { useState, useMemo } from 'react';
import {
  Download,
  HardDrive,
  FileCode,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Terminal
} from 'lucide-react';
import { toHex } from '../utils/musicMath';
import { createInitialSong } from '../utils/songModel';
import {
  createLsdsngBinary,
  createLsdjSavBinary,
  inspectAndPatchGbRom,
  downloadBinaryFile
} from '../utils/lsdjBinary';

export default function ExportStudio({
  songState,
  song,
  songData,
  tableRows,
  tableSteps,
  groove,
  grooveEven,
  grooveOdd,
  bpm,
  waveSamples,
  rootNote,
  octave,
}) {
  const [songName, setSongName] = useState('MATRIX01');
  const [romInfo, setRomInfo] = useState(null);
  const [romBaseFilename, setRomBaseFilename] = useState('lsdj');
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const normalizedState = useMemo(() => {
    const src = songState && typeof songState === 'object' ? songState : {};
    const resolvedSong = src.songData ?? src.song ?? songData ?? song ?? createInitialSong();
    const resolvedTable = Array.isArray(src.tableRows)
      ? src.tableRows
      : Array.isArray(src.tableSteps)
        ? src.tableSteps
        : Array.isArray(tableRows)
          ? tableRows
          : Array.isArray(tableSteps)
            ? tableSteps
            : [];
    const resolvedWave = Array.isArray(src.waveSamples)
      ? src.waveSamples
      : Array.isArray(waveSamples)
        ? waveSamples
        : Array.from({ length: 32 }, (_, i) => Math.round(7.5 + 7.5 * Math.sin((i / 32) * Math.PI * 2)));
    const resolvedGrooveEven =
      typeof src.grooveEven === 'number'
        ? src.grooveEven
        : typeof grooveEven === 'number'
          ? grooveEven
          : Array.isArray(groove)
            ? (groove[0] ?? 6)
            : 6;
    const resolvedGrooveOdd =
      typeof src.grooveOdd === 'number'
        ? src.grooveOdd
        : typeof grooveOdd === 'number'
          ? grooveOdd
          : Array.isArray(groove)
            ? (groove[1] ?? 6)
            : 6;
    const resolvedBpm =
      typeof src.bpm === 'number' ? src.bpm : typeof bpm === 'number' ? bpm : 140;

    return {
      songData: {
        songRows: Array.isArray(resolvedSong?.songRows) ? resolvedSong.songRows : [],
        chains: resolvedSong?.chains && typeof resolvedSong.chains === 'object' ? resolvedSong.chains : {},
        phrases: resolvedSong?.phrases && typeof resolvedSong.phrases === 'object' ? resolvedSong.phrases : {},
      },
      tableRows: resolvedTable,
      waveSamples: resolvedWave,
      grooveEven: resolvedGrooveEven,
      grooveOdd: resolvedGrooveOdd,
      bpm: resolvedBpm,
      rootNote: typeof src.rootNote === 'number' ? src.rootNote : (rootNote ?? 0),
      octave: typeof src.octave === 'number' ? src.octave : (octave ?? 4),
    };
  }, [songState, song, songData, tableRows, tableSteps, groove, grooveEven, grooveOdd, bpm, waveSamples, rootNote, octave]);

  const lsdsngPackage = useMemo(
    () => createLsdsngBinary(songName, normalizedState),
    [songName, normalizedState]
  );

  const savPackage = useMemo(
    () => createLsdjSavBinary(songName, normalizedState),
    [songName, normalizedState]
  );

  const notify = (msg) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 4000);
  };

  const handleDownloadLsdsng = () => {
    const cleanName = (songName.trim() || 'MATRIX01').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    downloadBinaryFile(lsdsngPackage.bytes, `${cleanName}.lsdsng`);
    notify(`Fichier ${cleanName}.lsdsng généré (${lsdsngPackage.bytes.length} octets compressés RLE).`);
  };

  const handleDownloadSav = (customFilename = null) => {
    const targetName = customFilename || `${romBaseFilename}.sav`;
    downloadBinaryFile(savPackage.bytes, targetName);
    notify(`Sauvegarde SRAM ${targetName} (131 072 octets / 128 Ko) téléchargée !`);
  };

  const processRomFile = async (file) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = inspectAndPatchGbRom(buffer, normalizedState.waveSamples);
      const baseName = file.name.replace(/\.(gb|gbc|rom)$/i, '') || 'lsdj';
      setRomBaseFilename(baseName);
      setRomInfo(parsed);
      if (parsed.valid) {
        notify(`ROM "${parsed.title}" analysée (${parsed.sizeKb} Ko). Prête pour export .sav ou patch !`);
      }
    } catch (err) {
      setRomInfo({ valid: false, error: 'Impossible de lire le fichier binaire ROM.' });
    }
  };

  const handleDownloadPatchedRom = () => {
    if (!romInfo?.valid || !romInfo.patchedRom) return;
    const outName = `${romBaseFilename}_matrix_patched.gb`;
    downloadBinaryFile(romInfo.patchedRom, outName);
    notify(`ROM patchée téléchargée : ${outName} (Header Checksum 0x014D recalculé).`);
  };

  const hexDumpLines = useMemo(() => {
    const bytes = lsdsngPackage?.bytes || new Uint8Array(0);
    const preview = bytes.slice(0, 64);
    const lines = [];
    for (let offset = 0; offset < preview.length; offset += 16) {
      const slice = preview.slice(offset, offset + 16);
      const hexCols = Array.from(slice)
        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join(' ');
      const asciiCols = Array.from(slice)
        .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
        .join('');
      lines.push({
        addr: offset.toString(16).toUpperCase().padStart(4, '0'),
        hex: hexCols.padEnd(47, ' '),
        ascii: asciiCols,
      });
    }
    return lines;
  }, [lsdsngPackage]);

  const activeTableCount = normalizedState.tableRows.filter((r) => Boolean(r?.active)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#00FF41]/30 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
            <HardDrive className="w-5 h-5" />
            EXPORT BINAIRES LSDJ (.LSDSNG / .SAV / .GB ROM)
          </h2>
          <p className="text-xs text-[#00FF41]/70 mt-1">
            Compilez votre Table 00, votre Waveform 32×16 et votre Groove en fichiers Game Boy authentiques prêts pour émulateur (BGB, SameBoy, mGBA) ou linker.
          </p>
        </div>

        {statusMessage && (
          <div className="px-3 py-2 rounded bg-[#00FF41]/20 border border-[#00FF41] text-xs font-bold text-[#B8FFCA] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-black/75 border border-[#00FF41]/35 rounded-lg p-4 text-xs">
        <div>
          <span className="text-[#00FF41]/60 block">SONG TRACKER</span>
          <span className="text-sm font-bold text-[#00FF41]">
            {normalizedState.songData.songRows.length || 1} lignes • {Object.keys(normalizedState.songData.phrases).length} phrases
          </span>
        </div>
        <div>
          <span className="text-[#00FF41]/60 block">TEMPO & GROOVE 00</span>
          <span className="text-sm font-bold text-[#00FF41]">
            {normalizedState.bpm} BPM (T{toHex(normalizedState.bpm, 2)}) • {toHex(normalizedState.grooveEven, 2)}/{toHex(normalizedState.grooveOdd, 2)}
          </span>
        </div>
        <div>
          <span className="text-[#00FF41]/60 block">TABLE 00</span>
          <span className="text-sm font-bold text-[#00FF41]">
            {activeTableCount} steps actifs
          </span>
        </div>
        <div>
          <span className="text-[#00FF41]/60 block">COMPRESSION RLE</span>
          <span className="text-sm font-bold text-[#00FF41]">
            {lsdsngPackage.bytes.length} octets (-{lsdsngPackage.ratio}%)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#00FF41] flex items-center gap-2 border-b border-[#00FF41]/30 pb-2">
            <FileCode className="w-4 h-4" />
            1. COMPILATION .LSDSNG & SAUVEGARDE SRAM .SAV
          </h3>

          <div>
            <label className="block text-[11px] uppercase tracking-wider text-[#00FF41]/70 mb-1.5">
              Nom du Slot Chanson LSDJ (8 caractères max)
            </label>
            <input
              type="text"
              maxLength={8}
              value={songName}
              onChange={(e) => setSongName(e.target.value.toUpperCase())}
              placeholder="MATRIX01"
              className="w-full bg-black border border-[#00FF41] rounded px-3 py-2 text-lg font-bold tracking-widest text-[#00FF41] uppercase focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              onClick={handleDownloadLsdsng}
              className="p-3.5 rounded-lg bg-[#00FF41]/15 border border-[#00FF41] text-[#00FF41] hover:bg-[#00FF41] hover:text-black font-bold text-xs flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer shadow-[0_0_15px_rgba(0,255,65,0.2)]"
            >
              <Download className="w-5 h-5" />
              <span>EXPORTER .LSDSNG</span>
              <span className="text-[10px] opacity-80 font-normal">
                Format chanson ({lsdsngPackage.bytes.length} B)
              </span>
            </button>

            <button
              onClick={() => handleDownloadSav()}
              className="p-3.5 rounded-lg bg-[#00FF41] text-black border border-[#00FF41] hover:bg-[#66FF8C] font-bold text-xs flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer shadow-[0_0_20px_rgba(0,255,65,0.35)]"
            >
              <HardDrive className="w-5 h-5" />
              <span>EXPORTER .SAV (128 Ko)</span>
              <span className="text-[10px] opacity-80 font-normal">
                SRAM complète ({savPackage.blocksUsed}/192 blocs)
              </span>
            </button>
          </div>

          <p className="text-[11px] text-[#00FF41]/70 leading-relaxed bg-black/60 p-3 rounded border border-[#00FF41]/25">
            <strong>Mode d’emploi émulateur :</strong> Placez le fichier <code className="text-[#00FF41]">{romBaseFilename}.sav</code> dans le même dossier que votre ROM <code className="text-[#00FF41]">{romBaseFilename}.gb</code>. Au démarrage de LSDJ, votre morceau <strong>{songName || 'MATRIX01'}</strong> est déjà chargé en mémoire !
          </p>
        </div>

        <div className="lg:col-span-6 bg-[#020703] border border-[#00FF41]/50 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#00FF41] flex items-center gap-2 border-b border-[#00FF41]/30 pb-2">
            <Cpu className="w-4 h-4" />
            2. INJECTEUR & PATCHER ROM GAME BOY (.GB)
          </h3>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) processRomFile(file);
            }}
            className={`border-2 border-dashed rounded-lg p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-[#00FF41] bg-[#00FF41]/20'
                : 'border-[#00FF41]/40 bg-black/70 hover:border-[#00FF41]'
            }`}
          >
            <Upload className="w-7 h-7 text-[#00FF41] mb-2" />
            <span className="text-xs font-bold text-[#00FF41]">
              GLISSEZ VOTRE ROM LSDJ (.GB) ICI OU CLIQUEZ POUR PARCOURIR
            </span>
            <span className="text-[11px] text-[#00FF41]/60 mt-1">
              Traitement 100% local dans votre navigateur (vérification Header Nintendo 0x104–0x14F)
            </span>
            <input
              type="file"
              accept=".gb,.gbc,.rom"
              onChange={(e) => processRomFile(e.target.files?.[0])}
              className="hidden"
            />
          </label>

          {romInfo && !romInfo.valid && (
            <div className="p-3 rounded bg-red-950/70 border border-red-500 text-xs text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{romInfo.error}</span>
            </div>
          )}

          {romInfo && romInfo.valid && (
            <div className="bg-black/85 border border-[#00FF41]/60 rounded-lg p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-[#00FF41]/30 pb-2">
                <span className="font-bold text-[#B8FFCA]">
                  ROM : {romInfo.title} ({romInfo.sizeKb} Ko)
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    romInfo.isLsdj
                      ? 'bg-[#00FF41] text-black'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                  }`}
                >
                  {romInfo.isLsdj ? 'LSDJ DÉTECTÉ' : 'ROM GB STANDARD'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#00FF41]/80">
                <div>Logo Nintendo 0x104 : {romInfo.hasNintendoLogo ? 'VALIDE ✓' : 'NON STANDARD'}</div>
                <div>Cartridge MBC : 0x{romInfo.cartTypeHex}</div>
                <div className="col-span-2">
                  Injection Wave 16B :{' '}
                  {romInfo.patchOffset >= 0
                    ? `Injectée à 0x${romInfo.patchOffset.toString(16).toUpperCase().padStart(4, '0')} (Checksum 0x014D OK)`
                    : 'Aucun bloc libre détecté'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => handleDownloadSav(`${romBaseFilename}.sav`)}
                  className="px-3 py-2 rounded bg-[#00FF41] text-black font-bold text-xs hover:bg-[#66FF8C] cursor-pointer"
                >
                  TÉLÉCHARGER {romBaseFilename}.sav
                </button>
                <button
                  onClick={handleDownloadPatchedRom}
                  className="px-3 py-2 rounded border border-[#00FF41] text-[#00FF41] hover:bg-[#00FF41]/20 font-bold text-xs cursor-pointer"
                >
                  TÉLÉCHARGER ROM PATCHÉE (.GB)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-black/90 border border-[#00FF41]/40 rounded-lg p-4">
        <div className="flex items-center justify-between text-xs font-bold text-[#00FF41]/80 mb-2 border-b border-[#00FF41]/25 pb-1.5">
          <span className="flex items-center gap-2">
            <Terminal className="w-4 h-4" />
            HEX DUMP LIVE // EN-TÊTE & FLUX RLE DU FICHIER .LSDSNG
          </span>
          <span>64 PREMIERS OCTETS</span>
        </div>
        <div className="font-mono text-xs space-y-1 overflow-x-auto">
          {hexDumpLines.map((line) => (
            <div key={line.addr} className="flex gap-4 whitespace-pre">
              <span className="text-[#00FF41]/50">0x{line.addr}:</span>
              <span className="text-[#00FF41]">{line.hex}</span>
              <span className="text-[#B8FFCA]/80 border-l border-[#00FF41]/30 pl-3">{line.ascii}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}