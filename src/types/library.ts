import type { DrumCategory } from './drum';

/**
 * Per-song metadata stored as `songs/<slug>/meta.json` (blueprint section 5).
 */
export interface SongMetaJson {
  version: 1;
  title: string;
  midiFileName: string;
  backingFileName?: string;
  defaultTrackIndex?: number;
  tempoRate?: number;
  latencyOffsetMs?: number;
  backingOffsetMs?: number;
  backingVolume?: number;
  loopEnabled?: boolean;
  loopStartBar?: number;
  loopEndBar?: number;
  enabledCategories?: DrumCategory[];
  updatedAt: string;
}

/**
 * Summary entry for a song stored in `songs/` or IndexedDB fallback.
 */
export interface LibrarySongEntry {
  /** Folder slug inside `songs/` (or standalone filename key) */
  slug: string;
  title: string;
  midiFileName: string;
  backingFileName?: string;
  /** True if loaded from a standalone `.mid` directly inside `songs/` */
  isStandaloneMidi?: boolean;
  meta?: SongMetaJson;
  updatedAt: string;
}

/**
 * Summary entry for a custom drum kit stored in `kits/<id>/`.
 */
export interface LibraryKitEntry {
  id: string;
  name: string;
  padCount: number;
  updatedAt: string;
}

/**
 * Practice & Song session record persisted in `history.json` (and IndexedDB backup).
 */
export interface PracticeHistoryRecord {
  id: string;
  recordedAt: string; // ISO 8601
  mode: 'practice' | 'song';
  /** Drill ID or Song ID/slug */
  targetId: string;
  /** Human-readable drill name or song title */
  title: string;
  /** DrillCategory ('timing'|'rudiments'|'velocity'|'independence') or 'song' */
  category: string;
  /** Effective BPM practiced at */
  bpm: number;
  /** Tempo rate for song mode (e.g. 0.85, 1.0) */
  tempoRate?: number;
  totalHits: number;
  perfectCount: number;
  goodCount: number;
  offCount: number;
  missCount: number;
  /** Weighted accuracy percentage 0..100 */
  accuracyPct: number;
  /** Signed mean timing error in ms (- = early, + = late) */
  meanDeltaMs: number;
  /** Standard deviation in ms (if available) */
  stdDevMs?: number;
  maxCombo?: number;
  velTargetPct?: number;
  waitModeUsed?: boolean;
}
