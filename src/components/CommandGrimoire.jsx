import React, { useState, useMemo } from 'react';
import { BookOpen, Terminal, Search } from 'lucide-react';
import { LSDJ_COMMANDS } from '../data/lsdjCommands';

const safeCommands = Array.isArray(LSDJ_COMMANDS) && LSDJ_COMMANDS.length > 0 ? LSDJ_COMMANDS : [];

export default function CommandGrimoire() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCmd, setSelectedCmd] = useState(safeCommands[0]?.cmd || 'V');
  const [hexInput, setHexInput] = useState('42');

  const filteredCommands = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return safeCommands;
    return safeCommands.filter(
      (c) =>
        (c.cmd || '').toLowerCase().includes(q) ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.shortDesc || '').toLowerCase().includes(q) ||
        (c.details || '').toLowerCase().includes(q)
    );
  }, [searchTerm]);

  const activeCommandObj = useMemo(
    () =>
      safeCommands.find((c) => c.cmd === selectedCmd) ||
      safeCommands[0] || {
        cmd: 'V',
        name: 'VIBRATO',
        syntax: 'Vxy',
        xLabel: 'SPEED',
        yLabel: 'DEPTH',
        shortDesc: 'Modulation de hauteur',
        details: 'Applique un vibrato périodique sur la note.',
        decode: (val) => `Vitesse $${((val >> 4) & 0xf).toString(16).toUpperCase()}, Profondeur $${(val & 0xf).toString(16).toUpperCase()}`,
      },
    [selectedCmd]
  );

  const decodedSim = useMemo(() => {
    const clean = (hexInput || '').replace(/[^0-9A-Fa-f]/g, '').slice(0, 2).padEnd(2, '0');
    const numeric = parseInt(clean, 16) || 0;
    const x = (numeric >> 4) & 0xf;
    const y = numeric & 0xf;
    const interpretation =
      typeof activeCommandObj.decode === 'function'
        ? activeCommandObj.decode(numeric)
        : `Octet $${clean.toUpperCase()} (X=${x}, Y=${y})`;

    return {
      hexStr: clean.toUpperCase(),
      numeric,
      x,
      y,
      binary: numeric.toString(2).padStart(8, '0'),
      interpretation,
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

      <div className="bg-[#020804] border-2 border-[#00FF41]/60 rounded-lg p-5 shadow-[0_0_25px_rgba(0,255,65,0.12)]">
        <div className="text-xs font-bold uppercase tracking-wider text-[#00FF41]/80 mb-3 flex items-center gap-2">
          <Terminal className="w-4 h-4" />
          SIMULATEUR D’OCTET HEXADÉCIMAL ({activeCommandObj.cmd}
          {decodedSim.hexStr})
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 flex items-center gap-2">
            <select
              value={selectedCmd}
              onChange={(e) => setSelectedCmd(e.target.value)}
              className="bg-black border border-[#00FF41] rounded px-3 py-2.5 text-lg font-bold text-[#00FF41] focus:outline-none"
            >
              {safeCommands.map((c, idx) => (
                <option key={c.cmd ?? idx} value={c.cmd}>
                  {c.cmd} - {(c.name || '').split(' ')[0]}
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

          <div className="md:col-span-7 grid grid-cols-3 gap-2 text-xs">
            <div className="bg-black/80 border border-[#00FF41]/30 p-2.5 rounded">
              <div className="text-[#00FF41]/60">NIBBLE X ({activeCommandObj.xLabel || 'X'})</div>
              <div className="text-base font-bold mt-0.5">
                ${decodedSim.x.toString(16).toUpperCase()} <span className="text-xs font-normal">(Déc: {decodedSim.x})</span>
              </div>
            </div>

            <div className="bg-black/80 border border-[#00FF41]/30 p-2.5 rounded">
              <div className="text-[#00FF41]/60">NIBBLE Y ({activeCommandObj.yLabel || 'Y'})</div>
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

        <div className="mt-4 bg-[#00FF41]/15 border border-[#00FF41]/50 rounded p-3">
          <div className="text-[11px] uppercase text-[#00FF41]/80 font-bold">
            INTERPRÉTATION MUSICALE LSDJ :
          </div>
          <div className="text-sm sm:text-base font-bold text-[#B8FFCA] mt-0.5">
            {decodedSim.interpretation}
          </div>
        </div>
      </div>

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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCommands.map((item, idx) => {
          const isSelected = selectedCmd === item.cmd;
          return (
            <div
              key={item.cmd ?? idx}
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
}