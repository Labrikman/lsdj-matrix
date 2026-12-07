import React, { useState, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { toHex } from '../utils/musicMath';

export default function GrooveSync({
  bpm: bpmProp = 140,
  setBpm: setBpmProp,
  groove,
  setGroove,
  grooveEven: grooveEvenProp,
  setGrooveEven: setGrooveEvenProp,
  grooveOdd: grooveOddProp,
  setGrooveOdd: setGrooveOddProp,
}) {
  const [localBpm, setLocalBpm] = useState(140);
  const [localGroove, setLocalGroove] = useState([6, 6]);
  const [phraseCount, setPhraseCount] = useState(4);

  const bpm = typeof bpmProp === 'number' && !Number.isNaN(bpmProp) ? bpmProp : localBpm;
  const setBpm = (val) => {
    const next = typeof val === 'function' ? val(bpm) : val;
    const clamped = Math.max(40, Math.min(255, Number(next) || 120));
    if (typeof setBpmProp === 'function') setBpmProp(clamped);
    else setLocalBpm(clamped);
  };

  const grooveEven =
    typeof grooveEvenProp === 'number' && !Number.isNaN(grooveEvenProp)
      ? grooveEvenProp
      : Array.isArray(groove) && typeof groove[0] === 'number'
        ? groove[0]
        : localGroove[0];

  const grooveOdd =
    typeof grooveOddProp === 'number' && !Number.isNaN(grooveOddProp)
      ? grooveOddProp
      : Array.isArray(groove) && typeof groove[1] === 'number'
        ? groove[1]
        : localGroove[1];

  const setGroovePair = (nextEven, nextOdd) => {
    const e = Math.max(1, Math.min(15, Number(nextEven) || 1));
    const o = Math.max(1, Math.min(15, Number(nextOdd) || 1));
    if (typeof setGrooveEvenProp === 'function') setGrooveEvenProp(e);
    if (typeof setGrooveOddProp === 'function') setGrooveOddProp(o);
    if (typeof setGroove === 'function') setGroove([e, o]);
    setLocalGroove([e, o]);
  };

  const setGrooveEven = (val) => {
    const next = typeof val === 'function' ? val(grooveEven) : val;
    setGroovePair(next, grooveOdd);
  };

  const setGrooveOdd = (val) => {
    const next = typeof val === 'function' ? val(grooveOdd) : val;
    setGroovePair(grooveEven, next);
  };

  const applyGroovePreset = (even, odd) => {
    setGroovePair(even, odd);
  };

  const stats = useMemo(() => {
    const totalPerPair = Math.max(1, grooveEven + grooveOdd);
    const avgTicksPerStep = totalPerPair / 2;
    const ticksPerBeat = Math.max(1, avgTicksPerStep * 4);
    const effectiveBpm = bpm * (24 / ticksPerBeat);
    const ticksPerSecond = Math.max(0.1, (bpm * 24) / 60);
    const msPerTick = 1000 / ticksPerSecond;

    const evenStepMs = grooveEven * msPerTick;
    const oddStepMs = grooveOdd * msPerTick;
    const pairMs = evenStepMs + oddStepMs;

    const swingRatio = ((grooveEven / totalPerPair) * 100).toFixed(1);
    const offbeatDelayEven = Math.round(grooveEven / 2);
    const offbeatDelayOdd = Math.round(grooveOdd / 2);

    const phraseDurationSec = (pairMs * 8) / 1000;
    const totalLoopSec = phraseDurationSec * phraseCount;

    return {
      ticksPerBeat: ticksPerBeat.toFixed(1),
      effectiveBpm: effectiveBpm.toFixed(2),
      msPerTick: msPerTick.toFixed(2),
      evenStepMs: evenStepMs.toFixed(1),
      oddStepMs: oddStepMs.toFixed(1),
      swingRatio,
      offbeatDelayEven,
      offbeatDelayOdd,
      phraseDurationSec: phraseDurationSec.toFixed(3),
      totalLoopSec: totalLoopSec.toFixed(3),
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
          Configurez le <code className="text-[#00FF41]">GROOVE 00</code> et le tempo <code className="text-[#00FF41]">T{toHex(bpm, 2)}</code> exportés directement dans votre sauvegarde LSDJ.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { label: 'Standard 6/6 (Droit)', e: 6, o: 6 },
          { label: 'Double Speed 3/3 (DnB / Break)', e: 3, o: 3 },
          { label: 'Light Swing 7/5 (House / Funk)', e: 7, o: 5 },
          { label: 'Hard Swing 8/4 (Triplet / Hip-Hop)', e: 8, o: 4 },
          { label: 'Heavy Shuffle 9/3', e: 9, o: 3 },
          { label: 'Half-Time 12/12', e: 12, o: 12 },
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
}