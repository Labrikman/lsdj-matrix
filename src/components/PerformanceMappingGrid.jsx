import React from 'react';
import { Gamepad2, Keyboard, Radio, RotateCcw, X } from 'lucide-react';
import { CHANNELS, INSTRUMENTS, formatMidiNote } from '../utils/songModel';
import { toHex } from '../utils/musicMath';

export default function PerformanceMappingGrid({
  slots,
  updateSlot,
  clearBinding,
  resetAllMappings,
  learningSlotId,
  setLearningSlotId,
  activeSlotId,
  midiStatus,
  gamepadConnected,
  songRowsCount = 8,
  onManualTrigger,
}) {
  return (
    <div className="bg-[#020703] border border-[#00FF41]/50 rounded-lg p-4 space-y-4">
      {/* En-tête + indicateurs périphériques */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#00FF41]/30 pb-3">
        <div>
          <h3 className="text-sm font-bold tracking-wider text-[#00FF41] flex items-center gap-2">
            <Gamepad2 className="w-4 h-4" />
            PERFORMANCE MATRIX MAPPING // 20 SLOTS (CLAVIER • MIDI • MANETTE)
          </h3>
          <p className="text-[11px] text-[#00FF41]/70 mt-0.5">
            Rangée 1 : action sur le Song • Rangée 2 : cliquez sur <strong>ASSIGNER</strong> puis appuyez sur une touche, un pad MIDI ou un bouton de manette.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2 py-1 rounded bg-black border border-[#00FF41]/40 text-[#00FF41] flex items-center gap-1">
            <Keyboard className="w-3.5 h-3.5" /> CLAVIER: ACTIF
          </span>
          <span className="px-2 py-1 rounded bg-black border border-[#00FF41]/40 text-[#00FF41] flex items-center gap-1">
            <Radio className="w-3.5 h-3.5" /> MIDI: {midiStatus}
          </span>
          <span
            className={`px-2 py-1 rounded bg-black border flex items-center gap-1 ${
              gamepadConnected
                ? 'border-[#00FF41] text-[#00FF41]'
                : 'border-[#00FF41]/30 text-[#00FF41]/50'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" /> MANETTE: {gamepadConnected ? 'CONNECTÉE' : 'EN ATTENTE'}
          </span>

          <button
            onClick={resetAllMappings}
            className="px-2.5 py-1 rounded border border-[#00FF41]/40 text-[#00FF41]/80 hover:text-[#00FF41] hover:border-[#00FF41] flex items-center gap-1 cursor-pointer"
            title="Réinitialiser les 20 slots"
          >
            <RotateCcw className="w-3 h-3" /> RESET 20
          </button>
        </div>
      </div>

      {/* Grille 20 cases (5 colonnes x 4 lignes sur grand écran, 2 colonnes sur mobile) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
        {slots.map((slot) => {
          const isLearning = learningSlotId === slot.id;
          const isActive = activeSlotId === slot.id;

          return (
            <div
              key={slot.id}
              className={`rounded-lg border transition-all overflow-hidden flex flex-col ${
                isActive
                  ? 'border-[#00FF41] bg-[#00FF41]/25 shadow-[0_0_14px_rgba(0,255,65,0.45)]'
                  : isLearning
                  ? 'border-amber-400 bg-amber-950/30 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                  : 'border-[#00FF41]/35 bg-black/80 hover:border-[#00FF41]/70'
              }`}
            >
              {/* RANGÉE 1 : PARAMÉTRAGE SONG */}
              <div className="p-2 border-b border-[#00FF41]/20 space-y-1.5 bg-[#020A04]">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <button
                    onClick={() => onManualTrigger?.(slot)}
                    className="text-[#00FF41] hover:underline cursor-pointer"
                    title="Tester ce slot immédiatement"
                  >
                    SLOT {String(slot.id + 1).padStart(2, '0')} ▶
                  </button>

                  <select
                    value={slot.type}
                    onChange={(e) => updateSlot(slot.id, { type: e.target.value })}
                    className="bg-black border border-[#00FF41]/40 rounded px-1 py-0.5 text-[10px] text-[#00FF41] focus:outline-none"
                  >
                    <option value="note">NOTE</option>
                    <option value="mute">MUTE</option>
                    <option value="songRow">ROW</option>
                    <option value="togglePlay">PLAY/STOP</option>
                  </select>
                </div>

                {/* Paramètres détaillés selon l'action choisie */}
                {slot.type === 'note' && (
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <select
                      value={slot.channel}
                      onChange={(e) => updateSlot(slot.id, { channel: e.target.value })}
                      className="bg-black border border-[#00FF41]/40 rounded px-1 py-0.5 text-[#00FF41]"
                    >
                      {CHANNELS.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>

                    <select
                      value={slot.note}
                      onChange={(e) => updateSlot(slot.id, { note: Number(e.target.value) })}
                      className="bg-black border border-[#00FF41]/40 rounded px-1 py-0.5 text-[#00FF41]"
                    >
                      {Array.from({ length: 60 }, (_, idx) => 36 + idx).map((midi) => (
                        <option key={midi} value={midi}>
                          {formatMidiNote(midi)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={slot.inst}
                      onChange={(e) => updateSlot(slot.id, { inst: Number(e.target.value) })}
                      className="bg-black border border-[#00FF41]/40 rounded px-1 py-0.5 text-[#00FF41]"
                    >
                      {INSTRUMENTS.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          I{inst.hex}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {slot.type === 'mute' && (
                  <select
                    value={slot.channel}
                    onChange={(e) => updateSlot(slot.id, { channel: e.target.value })}
                    className="w-full bg-black border border-[#00FF41]/40 rounded px-1.5 py-0.5 text-[10px] text-[#00FF41]"
                  >
                    {CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        Toggle Mute {ch}
                      </option>
                    ))}
                  </select>
                )}

                {slot.type === 'songRow' && (
                  <select
                    value={slot.songRow}
                    onChange={(e) => updateSlot(slot.id, { songRow: Number(e.target.value) })}
                    className="w-full bg-black border border-[#00FF41]/40 rounded px-1.5 py-0.5 text-[10px] text-[#00FF41]"
                  >
                    {Array.from({ length: Math.max(1, songRowsCount) }, (_, r) => (
                      <option key={r} value={r}>
                        Aller Song Row {toHex(r, 2)}
                      </option>
                    ))}
                  </select>
                )}

                {slot.type === 'togglePlay' && (
                  <div className="text-[10px] text-center py-0.5 text-[#B8FFCA] font-semibold">
                    Démarrer / Arrêter Song
                  </div>
                )}
              </div>

              {/* RANGÉE 2 : TOUCHE ASSOCIÉE (CLAVIER / MIDI / MANETTE) */}
              <div className="p-2 flex items-center justify-between gap-1 bg-black/90">
                <button
                  onClick={() => setLearningSlotId(isLearning ? null : slot.id)}
                  className={`flex-1 py-1 px-2 rounded text-[10px] font-bold truncate border transition-all cursor-pointer ${
                    isLearning
                      ? 'bg-amber-400 text-black border-amber-300 animate-pulse'
                      : slot.binding
                      ? 'bg-[#00FF41]/15 border-[#00FF41]/60 text-[#B8FFCA] hover:bg-[#00FF41] hover:text-black'
                      : 'bg-black border-dashed border-[#00FF41]/40 text-[#00FF41]/60 hover:border-[#00FF41] hover:text-[#00FF41]'
                  }`}
                  title="Cliquez puis appuyez sur une touche clavier, un pad MIDI ou un bouton manette"
                >
                  {isLearning
                    ? 'APPUYEZ...'
                    : slot.binding
                    ? slot.binding.label
                    : '+ ASSIGNER'}
                </button>

                {slot.binding && !isLearning && (
                  <button
                    onClick={() => clearBinding(slot.id)}
                    className="p-1 text-[#00FF41]/50 hover:text-red-400 cursor-pointer"
                    title="Effacer la touche associée"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}