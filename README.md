# LSDJ // MATRIX HEX ARCHITECT

[![GitHub](https://img.shields.io/badge/repo-Labrikman%2Flsdj--matrix-00ff41?style=flat-square&logo=github)](https://github.com/Labrikman/lsdj-matrix)
[![Built With](https://img.shields.io/badge/React%20%2B%20Web%20Audio-DMG--01%20Tracker-00ff41?style=flat-square)](https://github.com/Labrikman/lsdj-matrix)

**LSDJ // MATRIX HEX ARCHITECT** is a Matrix-themed, browser-based chiptune composition and binary export companion built for **LSDJ (Little Sound Dj)** workflows on Game Boy (`DMG-01`) and emulators. It pairs a 4-channel Web Audio synthesizer and tracker with hex-oriented tables, groove/swing calculators, waveform/drum labs, and binary `.sav` / `.lsdsng` / `.gb` export tools.

---

## Features

- **01 // Song Tracker (`PU1`, `PU2`, `WAV`, `NOI`)**: Multi-channel tracker grid (`Song` rows, `Chains`, and 16-step `Phrases`) with note entry, instrument slots (`I00`–`I03`), `A`–`Z` hex command/value columns, channel mute/solo, and keyboard piano input.
- **Global Persistent Sequencer & Live VU Meters**: Playback stays active across tab changes with `Space` play/stop control, live parameter updates (`BPM`, `Groove`, `Table 00`, `Waveform 00`), and real-time `PU1` / `PU2` / `WAV` / `NOI` segment meters in the top transport bar.
- **02 // Tables & Arps**: 16-step (`00`–`0F`) table builder with hexadecimal transpose (`TSP`), hop loops (`H00`), per-cell editing, and instant Web Audio auditioning across Pulse (`12.5%`, `25%`, `50%`) and Triangle-style tones.
- **03 // Groove & Sync**: Converts between `BPM` and ticks-per-step, computes swing percentages, calculates exact hex note-delay values (`Dxx`) for off-beat placement, and estimates loop durations.
- **04 // Drums & Wave**: LFSR-inspired percussion synthesis (`Kick`, `Snare`, `Hi-Hat`) alongside a `32×16` 4-bit waveform editor that exports 16 hex bytes for LSDJ wave frames.
- **05 // Hex Grimoire**: Searchable reference for LSDJ `A`–`Z` commands plus an interactive `XY` hex byte decoder that translates values into musical parameters.
- **06 // Export `.SAV` / `.LSDSNG` / `.GB`**: Compiles tracker data, `Table 00`, `Waveform 00`, `Groove 00`, and `BPM` into LSDJ song memory structures with RLE compression for `.lsdsng`, 128 KB (`0x20000`-byte) `.sav` SRAM images, and `.gb` ROM inspection/header checksum patching.

---

## Atomic Project Structure

The codebase is organized into small, single-purpose modules:

```text
src/
├── App.jsx                        # Global state, Space transport shortcut, persistent header & VU meters
├── data/
│   └── lsdjCommands.js            # LSDJ A–Z command definitions and hex byte decoders
├── utils/
│   ├── musicMath.js               # Note/frequency math, chords, and table helpers
│   ├── audioEngine.js             # Web Audio synthesis (Pulse duty cycles, waveforms, LFSR drums)
│   ├── songModel.js               # Song / Chain / Phrase data model and initial chiptune pattern
│   ├── trackerEngine.js           # Lookahead 4-channel sequencer synced to Game Boy tick timing
│   └── lsdjBinary.js              # LSDJ memory layout, RLE encoder, .sav / .lsdsng / .gb helpers
└── components/
    ├── MatrixRain.jsx             # Canvas Matrix rain backdrop
    ├── SongTracker.jsx            # 4-channel tracker editor
    ├── TableArchitect.jsx         # 16-step hex table & arpeggio editor
    ├── GrooveSync.jsx             # BPM, groove, swing, and Dxx delay calculator
    ├── DrumWaveLab.jsx            # Drum synth and 32x16 4-bit waveform editor
    ├── CommandGrimoire.jsx        # Command reference and hex decoder
    └── ExportStudio.jsx           # Binary export controls and live hex dump preview