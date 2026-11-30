export type DrumSoundId =
  | 'kick'
  | 'snare'
  | 'rimshot'
  | 'clap'
  | 'hihat_closed'
  | 'hihat_pedal'
  | 'hihat_open'
  | 'tom_high'
  | 'tom_mid'
  | 'tom_low'
  | 'crash'
  | 'ride'
  | 'cowbell'
  | 'tambourine'
  | 'perc_high'
  | 'perc_low';

export type DrumCategory = 'kick' | 'snare' | 'hihat' | 'tom' | 'cymbal' | 'perc';

export interface DrumSoundDefinition {
  id: DrumSoundId;
  name: string;
  shortName: string;
  gmNote: number;
  category: DrumCategory;
  /** Accent hex color for hardware LED feedback */
  color: string;
}

/**
 * 3-layer separation per blueprint 3.2:
 * Physical Pad (0..15) -> Incoming MIDI Note (0..127) -> Assigned Drum Sound / GM Chart Note
 */
export interface PadMapping {
  /** Physical pad index: 0 = bottom-left (Pad 1), 15 = top-right (Pad 16) */
  padIndex: number;
  /** Incoming MIDI note number from MPD218 (0..127) */
  midiNote: number;
  /** Assigned drum sound ID */
  soundId: DrumSoundId;
  /** Optional custom label override */
  customLabel?: string;
}

export interface PadPreset {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  pads: PadMapping[];
}

export type KitId = 'acoustic' | 'electro';

export type InputSource = 'midi' | 'keyboard' | 'pointer';

export interface PadHitEvent {
  padIndex: number;
  midiNote: number;
  soundId: DrumSoundId;
  /** 1..127 */
  velocity: number;
  /** High-resolution timestamp (performance.now() or MIDIMessageEvent.timeStamp) */
  timestamp: number;
  source: InputSource;
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: 'connected' | 'disconnected';
}

export type StorageMode = 'fs-connected' | 'fs-reconnectable' | 'indexeddb-fallback';

export interface CustomSampleMeta {
  padIndex: number;
  fileName: string;
}
