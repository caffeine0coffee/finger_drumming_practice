import type { DrumSoundDefinition, DrumSoundId } from '../types/drum';

export const DRUM_SOUNDS: Record<DrumSoundId, DrumSoundDefinition> = {
  kick: {
    id: 'kick',
    name: 'Bass Drum (Kick)',
    shortName: 'KICK',
    gmNote: 36,
    category: 'kick',
    color: '#ef4444', // Hardware red
  },
  rimshot: {
    id: 'rimshot',
    name: 'Side Stick / Rim',
    shortName: 'RIM',
    gmNote: 37,
    category: 'snare',
    color: '#fb923c',
  },
  snare: {
    id: 'snare',
    name: 'Acoustic Snare',
    shortName: 'SNARE',
    gmNote: 38,
    category: 'snare',
    color: '#f59e0b', // Warm amber
  },
  clap: {
    id: 'clap',
    name: 'Hand Clap',
    shortName: 'CLAP',
    gmNote: 39,
    category: 'perc',
    color: '#f97316',
  },
  hihat_closed: {
    id: 'hihat_closed',
    name: 'Closed Hi-Hat',
    shortName: 'CHH',
    gmNote: 42,
    category: 'hihat',
    color: '#06b6d4', // Crisp cyan
  },
  hihat_pedal: {
    id: 'hihat_pedal',
    name: 'Pedal Hi-Hat',
    shortName: 'PHH',
    gmNote: 44,
    category: 'hihat',
    color: '#0ea5e9',
  },
  hihat_open: {
    id: 'hihat_open',
    name: 'Open Hi-Hat',
    shortName: 'OHH',
    gmNote: 46,
    category: 'hihat',
    color: '#22d3ee',
  },
  tom_low: {
    id: 'tom_low',
    name: 'Low Floor Tom',
    shortName: 'L-TOM',
    gmNote: 43,
    category: 'tom',
    color: '#10b981', // Studio emerald
  },
  tom_mid: {
    id: 'tom_mid',
    name: 'Mid Tom',
    shortName: 'M-TOM',
    gmNote: 47,
    category: 'tom',
    color: '#34d399',
  },
  tom_high: {
    id: 'tom_high',
    name: 'High Tom',
    shortName: 'H-TOM',
    gmNote: 50,
    category: 'tom',
    color: '#6ee7b7',
  },
  crash: {
    id: 'crash',
    name: 'Crash Cymbal',
    shortName: 'CRASH',
    gmNote: 49,
    category: 'cymbal',
    color: '#eab308', // Cymbal gold
  },
  ride: {
    id: 'ride',
    name: 'Ride Cymbal',
    shortName: 'RIDE',
    gmNote: 51,
    category: 'cymbal',
    color: '#facc15',
  },
  cowbell: {
    id: 'cowbell',
    name: 'Cowbell',
    shortName: 'COWBL',
    gmNote: 56,
    category: 'perc',
    color: '#94a3b8',
  },
  tambourine: {
    id: 'tambourine',
    name: 'Tambourine',
    shortName: 'TAMB',
    gmNote: 54,
    category: 'perc',
    color: '#cbd5e1',
  },
  perc_high: {
    id: 'perc_high',
    name: 'High Percussion',
    shortName: 'PERC H',
    gmNote: 60,
    category: 'perc',
    color: '#64748b',
  },
  perc_low: {
    id: 'perc_low',
    name: 'Low Percussion',
    shortName: 'PERC L',
    gmNote: 61,
    category: 'perc',
    color: '#475569',
  },
};

export const DRUM_SOUND_LIST: DrumSoundDefinition[] = Object.values(DRUM_SOUNDS);

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiNoteToName(note: number): string {
  const clamped = Math.max(0, Math.min(127, Math.round(note)));
  const octave = Math.floor(clamped / 12) - 1;
  return `${NOTE_NAMES[clamped % 12]}${octave}`;
}
