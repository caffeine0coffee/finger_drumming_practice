import type { DrumCategory, DrumSoundId } from './drum';

export type SongJudgement = 'perfect' | 'good' | 'early' | 'late' | 'miss';

export interface SongNote {
  /** Unique sequential ID within the track */
  id: number;
  /** Original MIDI note number (0..127) */
  midiNote: number;
  /** Mapped app drum sound */
  soundId: DrumSoundId;
  /** Category for part-filtering (kick / snare / hihat / tom / cymbal / perc) */
  category: DrumCategory;
  /** Note onset time in original (100% tempo) song seconds */
  timeSec: number;
  /** Duration in original song seconds */
  durationSec: number;
  /** MIDI velocity 1..127 */
  velocity: number;
  /** 1-indexed bar number */
  bar: number;
  /** 0-indexed beat within bar (e.g. 0..3.999) */
  beatInBar: number;
}

export interface SongTrackInfo {
  index: number;
  name: string;
  channel: number;
  instrumentName: string;
  isPercussion: boolean;
  noteCount: number;
  notes: SongNote[];
}

export interface TempoEvent {
  timeSec: number;
  bpm: number;
  ticks: number;
}

export interface TimeSignatureEvent {
  timeSec: number;
  numerator: number;
  denominator: number;
  ticks: number;
}

export interface BarInfo {
  /** 1-indexed bar number */
  barNumber: number;
  /** Bar start in original song seconds */
  startSec: number;
  /** Bar end in original song seconds */
  endSec: number;
  /** Beats per bar (e.g. 4 for 4/4) */
  numerator: number;
  /** Beat unit (e.g. 4 for quarter note) */
  denominator: number;
  /** Tempo at bar start */
  bpm: number;
}

export interface ParsedSong {
  id: string;
  name: string;
  fileName?: string;
  isDemo?: boolean;
  durationSec: number;
  initialBpm: number;
  ppq: number;
  tempos: TempoEvent[];
  timeSignatures: TimeSignatureEvent[];
  bars: BarInfo[];
  tracks: SongTrackInfo[];
  defaultTrackIndex: number;
}

export type NoteRuntimeStatus = 'pending' | 'perfect' | 'good' | 'early' | 'late' | 'miss';

export interface SongJudgementEvent {
  noteId: number;
  timestamp: number;
  deltaMs: number;
  judgement: SongJudgement;
  soundId: DrumSoundId;
  padIndex: number;
  velocity: number;
  songTimeSec: number;
}

export interface SongSessionStats {
  totalNotesEvaluated: number;
  perfectCount: number;
  goodCount: number;
  earlyLateCount: number;
  missCount: number;
  combo: number;
  maxCombo: number;
  accuracyPct: number;
  meanDeltaMs: number;
}

export interface SongTransportSnapshot {
  isPlaying: boolean;
  isCountIn: boolean;
  countInBeat: number; // 1..4 during count-in, 0 otherwise
  isWaiting: boolean;
  waitingNoteIds: number[];
  /** Current position in original song seconds (at 100% tempo) */
  songTimeSec: number;
  durationSec: number;
  currentBar: number;
  currentBeat: number;
  tempoRate: number;
  effectiveBpm: number;
  loopEnabled: boolean;
  loopStartSec: number;
  loopEndSec: number;
}

export interface SongTransportStatusEvent {
  isPlaying: boolean;
  isWaiting: boolean;
  ended?: boolean;
}
