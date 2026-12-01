import type { DrumSoundId } from './drum';

export type AppViewMode = 'freeplay' | 'practice' | 'song' | 'library';

export type DrillCategory = 'timing' | 'rudiments' | 'velocity' | 'independence';

export type Subdivision = 4 | 8 | 16;

export type TimingJudgement = 'perfect' | 'good' | 'early' | 'late' | 'wrong';

export type VelocityJudgement = 'target' | 'soft' | 'hard';

export interface DrillStepNote {
  /** 16th-note step index within a 1-bar (16 steps) or 2-bar (32 steps) loop: 0..totalSteps-1 */
  step: number;
  /** Target drum sound (for sound-based drills) */
  soundId?: DrumSoundId;
  /** Optional explicit physical pad index (for finger-independence pad-movement drills) */
  padIndex?: number;
  /** Optional hand/finger hint: 'L' | 'R' | 'LT' | 'RT' etc. */
  handHint?: string;
  /** Expected velocity range (used in velocity control drills) */
  targetVelMin?: number;
  targetVelMax?: number;
  /** Whether this step is an accent for guide sound & visual emphasis */
  accent?: boolean;
}

export interface PracticeDrill {
  id: string;
  category: DrillCategory;
  name: string;
  description: string;
  defaultBpm: number;
  /** Total 16th-note steps in one loop (16 = 1 bar, 32 = 2 bars) */
  totalSteps: number;
  /** For timing mode: subdivision grid (4 = quarter, 8 = eighth, 16 = sixteenth) */
  subdivision?: Subdivision;
  /** If true, any pad hit is evaluated against the timing grid (timing check mode) */
  anyPadAllowed?: boolean;
  /** Notes scheduled in the loop */
  notes: DrillStepNote[];
}

export interface PracticeJudgementEvent {
  timestamp: number;
  /** Signed timing error in ms: negative = early, positive = late */
  deltaMs: number;
  judgement: TimingJudgement;
  velocity: number;
  velocityJudgement?: VelocityJudgement;
  targetVelMin?: number;
  targetVelMax?: number;
  padIndex: number;
  soundId: DrumSoundId;
  stepIndex: number;
}

export interface PracticeSessionStats {
  totalHits: number;
  perfectCount: number;
  goodCount: number;
  offCount: number;
  velTargetCount: number;
  velEvaluatedCount: number;
  meanDeltaMs: number;
  stdDevMs: number;
}

export interface PadGuideEvent {
  /** Physical pad indices to highlight as upcoming targets */
  padIndices: number[];
  /** Accent highlight for stronger visual cue */
  accent?: boolean;
  /** Hand hints keyed by padIndex */
  handHints?: Record<number, string>;
}
