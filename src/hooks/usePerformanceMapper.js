import { useState, useEffect, useRef, useCallback } from 'react';

const STORAGE_KEY = 'lsdj_matrix_perf_mapping_v1';

export const DEFAULT_MAPPING_SLOTS = Array.from({ length: 20 }, (_, i) => {
  // Pré-remplissage intelligent des 12 premiers slots (octave C-4 + percussions)
  if (i < 8) {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72]; // C4 -> C5
    const keys = ['A', 'Z', 'E', 'R', 'T', 'Y', 'U', 'I'];
    return {
      id: i,
      type: 'note',
      channel: 'PU1',
      note: scale[i],
      inst: 0,
      songRow: 0,
      binding: { source: 'keyboard', code: `Key${keys[i]}`, label: `KEY: ${keys[i]}` },
    };
  }
  if (i < 12) {
    const drumNotes = [36, 48, 60, 67]; // Kick, Snare, Hat1, Hat2
    const keys = ['W', 'X', 'C', 'V'];
    return {
      id: i,
      type: 'note',
      channel: 'NOI',
      note: drumNotes[i - 8],
      inst: 3,
      songRow: 0,
      binding: { source: 'keyboard', code: `Key${keys[i - 8]}`, label: `KEY: ${keys[i - 8]}` },
    };
  }
  return {
    id: i,
    type: 'note',
    channel: 'WAV',
    note: 36 + (i - 12) * 2,
    inst: 2,
    songRow: 0,
    binding: null,
  };
});

export function usePerformanceMapper({ onTriggerSlot }) {
  const [slots, setSlots] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === 20) return parsed;
      }
    } catch (_) {}
    return DEFAULT_MAPPING_SLOTS;
  });

  const [learningSlotId, setLearningSlotId] = useState(null);
  const [activeSlotId, setActiveSlotId] = useState(null);
  const [midiStatus, setMidiStatus] = useState('OFF');
  const [gamepadConnected, setGamepadConnected] = useState(false);

  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  const learningRef = useRef(learningSlotId);
  learningRef.current = learningSlotId;

  const triggerCallbackRef = useRef(onTriggerSlot);
  triggerCallbackRef.current = onTriggerSlot;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
    } catch (_) {}
  }, [slots]);

  const updateSlot = useCallback((slotId, patch) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s))
    );
  }, []);

  const assignBinding = useCallback((slotId, bindingObj) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, binding: bindingObj } : s))
    );
    setLearningSlotId(null);
  }, []);

  const clearBinding = useCallback((slotId) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, binding: null } : s))
    );
  }, []);

  const resetAllMappings = useCallback(() => {
    setSlots(DEFAULT_MAPPING_SLOTS);
    setLearningSlotId(null);
  }, []);

  const fireMatchingBindings = useCallback((source, code) => {
    const matches = slotsRef.current.filter(
      (s) => s.binding && s.binding.source === source && s.binding.code === code
    );
    if (matches.length === 0) return false;

    matches.forEach((slot) => {
      setActiveSlotId(slot.id);
      setTimeout(() => {
        setActiveSlotId((curr) => (curr === slot.id ? null : curr));
      }, 140);
      triggerCallbackRef.current?.(slot);
    });
    return true;
  }, []);

  // --- 1. ÉCOUTE CLAVIER ---
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.repeat) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      const code = e.code || e.key;
      const displayKey = (e.key || code).toUpperCase();

      if (learningRef.current !== null) {
        e.preventDefault();
        if (e.key === 'Escape') {
          setLearningSlotId(null);
          return;
        }
        assignBinding(learningRef.current, {
          source: 'keyboard',
          code,
          label: `KEY: ${displayKey === ' ' ? 'SPACE' : displayKey}`,
        });
        return;
      }

      const handled = fireMatchingBindings('keyboard', code);
      if (handled) e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [assignBinding, fireMatchingBindings]);

  // --- 2. ÉCOUTE WEB MIDI (ex: Akai LPD8, contrôleurs USB) ---
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.requestMIDIAccess) {
      setMidiStatus('N/A');
      return;
    }

    let midiAccess = null;

    const handleMidiMessage = (msg) => {
      const [status, data1, data2] = msg.data || [];
      const cmd = status & 0xf0;
      const isNoteOn = cmd === 0x90 && data2 > 0;
      const isCC = cmd === 0xb0 && data2 >= 64;

      if (!isNoteOn && !isCC) return;

      const code = isNoteOn ? `N_${data1}` : `CC_${data1}`;
      const label = isNoteOn ? `MIDI: N${data1}` : `MIDI: CC${data1}`;

      if (learningRef.current !== null) {
        assignBinding(learningRef.current, { source: 'midi', code, label });
      } else {
        fireMatchingBindings('midi', code);
      }
    };

    const bindInputs = (access) => {
      let count = 0;
      access.inputs.forEach((input) => {
        input.onmidimessage = handleMidiMessage;
        count += 1;
      });
      setMidiStatus(count > 0 ? `ON (${count})` : 'AUCUN');
    };

    navigator
      .requestMIDIAccess()
      .then((access) => {
        midiAccess = access;
        bindInputs(access);
        access.onstatechange = () => bindInputs(access);
      })
      .catch(() => setMidiStatus('BLOQUÉ'));

    return () => {
      if (midiAccess) {
        midiAccess.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
      }
    };
  }, [assignBinding, fireMatchingBindings]);

  // --- 3. ÉCOUTE MANETTE GAMEPAD ---
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;

    let rafId = null;
    const prevButtons = new Map();

    const pollGamepads = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let hasPad = false;

      for (let p = 0; p < pads.length; p++) {
        const pad = pads[p];
        if (!pad) continue;
        hasPad = true;

        pad.buttons.forEach((btn, bIdx) => {
          const key = `${p}_${bIdx}`;
          const wasPressed = prevButtons.get(key) || false;
          const isPressed = Boolean(btn && btn.pressed);

          if (isPressed && !wasPressed) {
            const code = `B_${bIdx}`;
            const label = `PAD: B${bIdx}`;
            if (learningRef.current !== null) {
              assignBinding(learningRef.current, { source: 'gamepad', code, label });
            } else {
              fireMatchingBindings('gamepad', code);
            }
          }
          prevButtons.set(key, isPressed);
        });
      }

      setGamepadConnected((prev) => (prev === hasPad ? prev : hasPad));
      rafId = requestAnimationFrame(pollGamepads);
    };

    rafId = requestAnimationFrame(pollGamepads);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [assignBinding, fireMatchingBindings]);

  return {
    slots,
    updateSlot,
    clearBinding,
    resetAllMappings,
    learningSlotId,
    setLearningSlotId,
    activeSlotId,
    midiStatus,
    gamepadConnected,
  };
}