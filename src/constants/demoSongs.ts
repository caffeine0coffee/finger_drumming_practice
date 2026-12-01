import { DRUM_SOUNDS } from './drumSounds';
import type { DrumSoundId } from '../types/drum';
import type { BarInfo, ParsedSong, SongNote } from '../types/song';

interface PatternStepEvent {
  /** 0-indexed 16th step within the entire song */
  step: number;
  soundId: DrumSoundId;
  velocity: number;
}

function buildDemoSong(
  id: string,
  name: string,
  bpm: number,
  barCount: number,
  events: PatternStepEvent[]
): ParsedSong {
  const stepSec = 60 / bpm / 4;
  const barSec = stepSec * 16;
  const durationSec = barSec * barCount;

  const bars: BarInfo[] = [];
  for (let b = 1; b <= barCount; b++) {
    bars.push({
      barNumber: b,
      startSec: (b - 1) * barSec,
      endSec: b * barSec,
      numerator: 4,
      denominator: 4,
      bpm,
    });
  }

  const sorted = [...events].sort((a, b) => a.step - b.step);
  const notes: SongNote[] = sorted.map((ev, idx) => {
    const def = DRUM_SOUNDS[ev.soundId];
    const bar = Math.floor(ev.step / 16) + 1;
    const beatInBar = (ev.step % 16) / 4;
    return {
      id: idx + 1,
      midiNote: def.gmNote,
      soundId: ev.soundId,
      category: def.category,
      timeSec: ev.step * stepSec,
      durationSec: stepSec * 0.8,
      velocity: ev.velocity,
      bar,
      beatInBar,
    };
  });

  return {
    id,
    name,
    isDemo: true,
    durationSec,
    initialBpm: bpm,
    ppq: 480,
    tempos: [{ ticks: 0, timeSec: 0, bpm }],
    timeSignatures: [{ ticks: 0, timeSec: 0, numerator: 4, denominator: 4 }],
    bars,
    tracks: [
      {
        index: 0,
        name: 'Drum Kit (GM Ch.10)',
        channel: 9,
        instrumentName: 'Standard Drum Kit',
        isPercussion: true,
        noteCount: notes.length,
        notes,
      },
    ],
    defaultTrackIndex: 0,
  };
}

/** Demo 1: 8-Beat Rock Groove (8 bars, 108 BPM) with bar 4 & bar 8 fills */
function createRockDemo(): ParsedSong {
  const events: PatternStepEvent[] = [];

  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;

    // Crash on bar 1 and bar 5 downbeat
    if (bar === 0 || bar === 4) {
      events.push({ step: base, soundId: 'crash', velocity: 112 });
    }

    if (bar === 3) {
      // Bar 4: simple snare + tom fill on beats 3-4
      events.push({ step: base + 0, soundId: 'kick', velocity: 110 });
      events.push({ step: base + 0, soundId: 'hihat_closed', velocity: 88 });
      events.push({ step: base + 2, soundId: 'hihat_closed', velocity: 74 });
      events.push({ step: base + 4, soundId: 'snare', velocity: 108 });
      events.push({ step: base + 4, soundId: 'hihat_closed', velocity: 84 });
      events.push({ step: base + 6, soundId: 'hihat_closed', velocity: 72 });
      events.push({ step: base + 8, soundId: 'snare', velocity: 102 });
      events.push({ step: base + 10, soundId: 'tom_high', velocity: 98 });
      events.push({ step: base + 12, soundId: 'tom_mid', velocity: 104 });
      events.push({ step: base + 14, soundId: 'tom_low', velocity: 110 });
      continue;
    }

    if (bar === 7) {
      // Bar 8: 16th-note rock fill turnaround
      events.push({ step: base + 0, soundId: 'kick', velocity: 112 });
      events.push({ step: base + 0, soundId: 'hihat_closed', velocity: 88 });
      events.push({ step: base + 2, soundId: 'hihat_closed', velocity: 76 });
      events.push({ step: base + 4, soundId: 'snare', velocity: 112 });
      events.push({ step: base + 4, soundId: 'hihat_closed', velocity: 84 });
      events.push({ step: base + 6, soundId: 'kick', velocity: 96 });
      events.push({ step: base + 8, soundId: 'snare', velocity: 106 });
      events.push({ step: base + 9, soundId: 'snare', velocity: 84 });
      events.push({ step: base + 10, soundId: 'tom_high', velocity: 98 });
      events.push({ step: base + 11, soundId: 'tom_high', velocity: 86 });
      events.push({ step: base + 12, soundId: 'tom_mid', velocity: 102 });
      events.push({ step: base + 13, soundId: 'tom_mid', velocity: 90 });
      events.push({ step: base + 14, soundId: 'tom_low', velocity: 112 });
      events.push({ step: base + 15, soundId: 'kick', velocity: 104 });
      continue;
    }

    // Standard 8-beat groove
    for (let s = 0; s < 16; s += 2) {
      if (bar === 0 && s === 0) continue; // Crash instead of HH
      if (bar === 4 && s === 0) continue;
      const isOpen = bar % 2 === 1 && s === 14;
      events.push({
        step: base + s,
        soundId: isOpen ? 'hihat_open' : 'hihat_closed',
        velocity: s % 4 === 0 ? 90 : 72,
      });
    }

    // Kicks
    events.push({ step: base + 0, soundId: 'kick', velocity: 112 });
    events.push({ step: base + 8, soundId: 'kick', velocity: 108 });
    events.push({ step: base + 10, soundId: 'kick', velocity: 96 });

    // Backbeat Snare
    events.push({ step: base + 4, soundId: 'snare', velocity: 112 });
    events.push({ step: base + 12, soundId: 'snare', velocity: 114 });
  }

  return buildDemoSong('demo-rock-8beat', 'Demo 1: 8-Beat Rock Groove', 108, 8, events);
}

/** Demo 2: 16-Beat Funk Pocket (8 bars, 94 BPM) with ghost notes & syncopation */
function createFunkDemo(): ParsedSong {
  const events: PatternStepEvent[] = [];

  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;

    if (bar === 0 || bar === 4) {
      events.push({ step: base, soundId: 'crash', velocity: 104 });
    }

    // Hi-hat 8ths + occasional 16th lift
    for (let s = 0; s < 16; s += 2) {
      if ((bar === 0 || bar === 4) && s === 0) continue;
      const isOpen = s === 14 && bar % 2 === 1;
      events.push({
        step: base + s,
        soundId: isOpen ? 'hihat_open' : 'hihat_closed',
        velocity: s % 4 === 0 ? 86 : 68,
      });
    }

    // Syncopated Kick
    events.push({ step: base + 0, soundId: 'kick', velocity: 112 });
    events.push({ step: base + 6, soundId: 'kick', velocity: 98 });
    events.push({ step: base + 10, soundId: 'kick', velocity: 108 });
    if (bar % 2 === 1) {
      events.push({ step: base + 15, soundId: 'kick', velocity: 94 });
    }

    // Backbeat Snare + Ghost notes
    events.push({ step: base + 4, soundId: 'snare', velocity: 114 });
    events.push({ step: base + 7, soundId: 'snare', velocity: 42 }); // Ghost
    events.push({ step: base + 9, soundId: 'snare', velocity: 46 }); // Ghost
    events.push({ step: base + 12, soundId: 'snare', velocity: 116 });
    if (bar === 7) {
      events.push({ step: base + 14, soundId: 'snare', velocity: 96 });
      events.push({ step: base + 15, soundId: 'snare', velocity: 108 });
    }
  }

  return buildDemoSong('demo-funk-16beat', 'Demo 2: 16-Beat Funk Pocket', 94, 8, events);
}

/** Demo 3: Ride & Tom Workout (8 bars, 116 BPM) */
function createRideWorkoutDemo(): ParsedSong {
  const events: PatternStepEvent[] = [];

  for (let bar = 0; bar < 8; bar++) {
    const base = bar * 16;
    const useRide = bar >= 4;

    if (bar === 0 || bar === 4) {
      events.push({ step: base, soundId: 'crash', velocity: 110 });
    }

    for (let s = 0; s < 16; s += 2) {
      if ((bar === 0 || bar === 4) && s === 0) continue;
      if (bar === 7 && s >= 8) continue;
      events.push({
        step: base + s,
        soundId: useRide ? 'ride' : 'hihat_closed',
        velocity: s % 4 === 0 ? 92 : 74,
      });
    }

    events.push({ step: base + 0, soundId: 'kick', velocity: 110 });
    events.push({ step: base + 4, soundId: 'snare', velocity: 110 });
    events.push({ step: base + 6, soundId: 'kick', velocity: 98 });

    if (bar === 7) {
      events.push({ step: base + 8, soundId: 'tom_high', velocity: 102 });
      events.push({ step: base + 10, soundId: 'tom_mid', velocity: 104 });
      events.push({ step: base + 12, soundId: 'tom_low', velocity: 108 });
      events.push({ step: base + 14, soundId: 'snare', velocity: 114 });
      events.push({ step: base + 14, soundId: 'kick', velocity: 106 });
    } else {
      events.push({ step: base + 8, soundId: 'kick', velocity: 106 });
      events.push({ step: base + 12, soundId: 'snare', velocity: 112 });
    }
  }

  return buildDemoSong('demo-ride-workout', 'Demo 3: Ride & Tom Workout', 116, 8, events);
}

export const DEMO_SONGS: ParsedSong[] = [
  createRockDemo(),
  createFunkDemo(),
  createRideWorkoutDemo(),
];
