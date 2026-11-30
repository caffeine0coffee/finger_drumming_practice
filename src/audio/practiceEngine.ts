import { drumEngine } from './drumEngine';
import { getDrillById } from '../constants/drills';
import { practiceBus } from '../events/practiceBus';
import type { DrumSoundId, PadMapping } from '../types/drum';
import type {
  DrillStepNote,
  PracticeDrill,
  PracticeJudgementEvent,
  PracticeSessionStats,
  TimingJudgement,
  VelocityJudgement,
} from '../types/practice';

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const MAX_MATCH_WINDOW_MS = 180;
const PERFECT_WINDOW_MS = 20;
const GOOD_WINDOW_MS = 45;

interface ScheduledTarget {
  audioTime: number;
  stepIndex: number;
  note: DrillStepNote;
  matched: boolean;
}

export interface TransportSnapshot {
  isRunning: boolean;
  isCountIn: boolean;
  countInBeat: number; // 1..4 during count-in, 0 otherwise
  bpm: number;
  totalSteps: number;
  /** Continuous step progress within current loop: 0 .. totalSteps */
  stepProgress: number;
  /** Current integer 16th step: 0 .. totalSteps-1 */
  currentStep: number;
  /** Current quarter-note beat: 0..3 */
  currentBeat: number;
}

/**
 * AudioContext-clocked Lookahead Metronome & Basic Practice Timing Engine.
 * - Single source of truth: AudioContext.currentTime from `drumEngine`.
 * - Schedules metronome clicks and optional guide hits 120ms ahead every 25ms.
 * - Evaluates MIDI/keyboard hits against scheduled targets using AudioContext.getOutputTimestamp().
 */
class PracticeEngine {
  private timerId: number | null = null;
  private isRunning = false;

  // Settings
  private drill: PracticeDrill = getDrillById('timing-quarter');
  private bpm = 90;
  private metronomeEnabled = true;
  private metronomeVolume = 0.65;
  private guideSoundEnabled = false;
  private countInEnabled = true;
  private offsetMs = 0;

  // Scheduler state (AudioContext.currentTime space)
  private nextStepAudioTime = 0;
  private nextStepIndex = 0; // Negative during count-in (-16..-1), then 0..totalSteps-1
  private lastBarStartAudioTime = 0;
  private countInStartAudioTime = 0;
  private scheduledTargets: ScheduledTarget[] = [];

  // Visual guide tracking
  private lastEmittedGuideStep = -999;
  private currentPresetPads: PadMapping[] = [];

  // Live session statistics
  private deltas: number[] = [];
  private stats: PracticeSessionStats = this.createEmptyStats();

  private createEmptyStats(): PracticeSessionStats {
    return {
      totalHits: 0,
      perfectCount: 0,
      goodCount: 0,
      offCount: 0,
      velTargetCount: 0,
      velEvaluatedCount: 0,
      meanDeltaMs: 0,
      stdDevMs: 0,
    };
  }

  public setPresetPads(pads: PadMapping[]): void {
    this.currentPresetPads = pads;
  }

  public setDrill(drillId: string): void {
    this.drill = getDrillById(drillId);
    this.scheduledTargets = [];
    this.lastEmittedGuideStep = -999;
    this.resetStats();
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(220, Math.round(bpm)));
  }

  public setMetronomeEnabled(enabled: boolean): void {
    this.metronomeEnabled = enabled;
  }

  public setMetronomeVolume(vol: number): void {
    this.metronomeVolume = Math.max(0, Math.min(1, vol));
  }

  public setGuideSoundEnabled(enabled: boolean): void {
    this.guideSoundEnabled = enabled;
  }

  public setCountInEnabled(enabled: boolean): void {
    this.countInEnabled = enabled;
  }

  public setOffsetMs(offsetMs: number): void {
    this.offsetMs = Math.max(-100, Math.min(100, offsetMs));
  }

  public getIsRunning(): boolean {
    return this.isRunning;
  }

  public getStats(): PracticeSessionStats {
    return { ...this.stats };
  }

  public resetStats(): void {
    this.deltas = [];
    this.stats = this.createEmptyStats();
  }

  public start(): void {
    if (this.isRunning) return;

    const ctx = drumEngine.ensureContext();
    this.isRunning = true;
    this.scheduledTargets = [];
    this.lastEmittedGuideStep = -999;
    this.resetStats();

    const startLead = 0.08;
    const now = ctx.currentTime + startLead;
    const stepDur = this.getStepDurationSec();

    if (this.countInEnabled) {
      // 1 bar (16 sixteenth steps) count-in before step 0
      this.nextStepIndex = -16;
      this.countInStartAudioTime = now;
      this.lastBarStartAudioTime = now + 16 * stepDur;
    } else {
      this.nextStepIndex = 0;
      this.countInStartAudioTime = now;
      this.lastBarStartAudioTime = now;
    }

    this.nextStepAudioTime = now;
    this.schedulerTick();
    this.timerId = window.setInterval(() => this.schedulerTick(), LOOKAHEAD_INTERVAL_MS);
  }

  public stop(): void {
    if (!this.isRunning) return;
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.scheduledTargets = [];
    this.lastEmittedGuideStep = -999;
    practiceBus.emitGuide({ padIndices: [] });
  }

  private getStepDurationSec(): number {
    return 60 / this.bpm / 4;
  }

  private schedulerTick(): void {
    const ctx = drumEngine.getContext();
    if (!ctx || !this.isRunning) return;

    const stepDur = this.getStepDurationSec();
    const horizon = ctx.currentTime + SCHEDULE_AHEAD_SEC;

    while (this.nextStepAudioTime < horizon) {
      this.scheduleStep(ctx, this.nextStepIndex, this.nextStepAudioTime);
      this.nextStepAudioTime += stepDur;
      this.nextStepIndex += 1;

      if (this.nextStepIndex === 0) {
        this.lastBarStartAudioTime = this.nextStepAudioTime;
      } else if (this.nextStepIndex >= this.drill.totalSteps) {
        this.nextStepIndex = 0;
        this.lastBarStartAudioTime = this.nextStepAudioTime;
      }
    }

    // Prune stale targets older than 400ms
    const cutoff = ctx.currentTime - 0.4;
    if (this.scheduledTargets.length > 0 && this.scheduledTargets[0].audioTime < cutoff) {
      this.scheduledTargets = this.scheduledTargets.filter((t) => t.audioTime >= cutoff);
    }

    // Update upcoming pad guide highlight
    this.updatePadGuide(ctx.currentTime);
  }

  private scheduleStep(ctx: AudioContext, stepIdx: number, time: number): void {
    // 1. Metronome click on quarter-note boundaries
    if (stepIdx < 0) {
      // Count-in bar: always click on beats 1, 2, 3, 4
      const rel = stepIdx + 16;
      if (rel % 4 === 0) {
        this.scheduleClick(ctx, time, rel === 0, true);
      }
      return;
    }

    if (this.metronomeEnabled && stepIdx % 4 === 0) {
      this.scheduleClick(ctx, time, stepIdx === 0, false);
    }

    // 2. Schedule drill targets for this step
    const stepNotes = this.drill.notes.filter((n) => n.step === stepIdx);
    for (const note of stepNotes) {
      this.scheduledTargets.push({
        audioTime: time,
        stepIndex: stepIdx,
        note,
        matched: false,
      });

      // Optional guide audition sound
      if (this.guideSoundEnabled) {
        const resolved = this.resolveNoteToPadAndSound(note);
        const guideVel = note.targetVelMin !== undefined && note.targetVelMax !== undefined
          ? Math.round((note.targetVelMin + note.targetVelMax) / 2)
          : note.accent
            ? 102
            : 74;
        // Play guide slightly softer so user hits stand out
        drumEngine.triggerPad(resolved.padIndex, resolved.soundId, Math.round(guideVel * 0.7), time);
      }
    }
  }

  private scheduleClick(ctx: AudioContext, time: number, isDownbeat: boolean, isCountIn: boolean): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = isCountIn ? 'triangle' : 'sine';
    const freq = isCountIn
      ? isDownbeat
        ? 1560
        : 1040
      : isDownbeat
        ? 1320
        : 880;
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.78, time + 0.032);

    const peak = this.metronomeVolume * (isDownbeat ? 0.42 : 0.28);
    gain.gain.setValueAtTime(Math.max(0.001, peak), time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.038);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.042);
  }

  private resolveNoteToPadAndSound(note: DrillStepNote): { padIndex: number; soundId: DrumSoundId } {
    if (note.padIndex !== undefined) {
      const mapping = this.currentPresetPads.find((p) => p.padIndex === note.padIndex);
      return {
        padIndex: note.padIndex,
        soundId: note.soundId ?? mapping?.soundId ?? 'snare',
      };
    }
    const targetSound: DrumSoundId = note.soundId ?? 'snare';
    const mapping = this.currentPresetPads.find((p) => p.soundId === targetSound);
    return {
      padIndex: mapping?.padIndex ?? 0,
      soundId: targetSound,
    };
  }

  private updatePadGuide(nowAudioTime: number): void {
    if (this.drill.anyPadAllowed) {
      if (this.lastEmittedGuideStep !== -1) {
        this.lastEmittedGuideStep = -1;
        practiceBus.emitGuide({ padIndices: [] });
      }
      return;
    }

    // Find the earliest upcoming (or just-occurring within 35ms) unmatched target
    const upcoming = this.scheduledTargets.find(
      (t) => !t.matched && t.audioTime >= nowAudioTime - 0.035
    );

    if (!upcoming) return;
    if (upcoming.stepIndex === this.lastEmittedGuideStep) return;

    this.lastEmittedGuideStep = upcoming.stepIndex;

    const sameStepTargets = this.scheduledTargets.filter(
      (t) => !t.matched && Math.abs(t.audioTime - upcoming.audioTime) < 0.005
    );

    const padSet = new Set<number>();
    const handHints: Record<number, string> = {};
    let hasAccent = false;

    for (const item of sameStepTargets) {
      if (item.note.accent) hasAccent = true;
      if (item.note.padIndex !== undefined) {
        padSet.add(item.note.padIndex);
        if (item.note.handHint) handHints[item.note.padIndex] = item.note.handHint;
      } else if (item.note.soundId) {
        // Highlight all pads mapped to this sound (supports dual-thumb Kick!)
        const matchingPads = this.currentPresetPads.filter((p) => p.soundId === item.note.soundId);
        for (const mp of matchingPads) {
          padSet.add(mp.padIndex);
          if (item.note.handHint) handHints[mp.padIndex] = item.note.handHint;
        }
      }
    }

    practiceBus.emitGuide({
      padIndices: Array.from(padSet),
      accent: hasAccent,
      handHints,
    });
  }

  /**
   * Evaluates a user pad hit against the nearest scheduled drill target.
   */
  public evaluateHit(
    padIndex: number,
    soundId: DrumSoundId,
    velocity: number,
    eventTimestampMs: number
  ): PracticeJudgementEvent | null {
    if (!this.isRunning) return null;

    const ctx = drumEngine.getContext();
    if (!ctx) return null;

    // Convert high-resolution DOM/MIDI timestamp to AudioContext.currentTime
    let hitAudioTime = ctx.currentTime;
    if (typeof ctx.getOutputTimestamp === 'function') {
      const ts = ctx.getOutputTimestamp();
      if (ts.performanceTime && ts.contextTime) {
        hitAudioTime = ts.contextTime + (eventTimestampMs - ts.performanceTime) / 1000;
      }
    }

    // Apply user latency calibration offset
    const adjustedHitTime = hitAudioTime - this.offsetMs / 1000;

    // Find closest unmatched target within MAX_MATCH_WINDOW_MS
    let bestTarget: ScheduledTarget | null = null;
    let bestAbsMs = Infinity;
    let bestCorrectSoundMatch = false;

    for (const target of this.scheduledTargets) {
      if (target.matched) continue;
      const deltaMs = (adjustedHitTime - target.audioTime) * 1000;
      const absMs = Math.abs(deltaMs);
      if (absMs > MAX_MATCH_WINDOW_MS) continue;

      const soundMatches = this.doesHitMatchNote(padIndex, soundId, target.note);

      // Prefer a matching pad/sound when multiple simultaneous notes exist on the same step
      if (
        !bestTarget ||
        (soundMatches && !bestCorrectSoundMatch && absMs <= bestAbsMs + 35) ||
        (soundMatches === bestCorrectSoundMatch && absMs < bestAbsMs)
      ) {
        bestTarget = target;
        bestAbsMs = absMs;
        bestCorrectSoundMatch = soundMatches;
      }
    }

    if (!bestTarget) return null;

    const deltaMs = Math.round((adjustedHitTime - bestTarget.audioTime) * 1000 * 10) / 10;
    const absMs = Math.abs(deltaMs);

    let judgement: TimingJudgement;
    if (!bestCorrectSoundMatch) {
      judgement = 'wrong';
    } else if (absMs <= PERFECT_WINDOW_MS) {
      judgement = 'perfect';
    } else if (absMs <= GOOD_WINDOW_MS) {
      judgement = 'good';
    } else {
      judgement = deltaMs < 0 ? 'early' : 'late';
    }

    if (bestCorrectSoundMatch) {
      bestTarget.matched = true;
    }

    // Velocity target evaluation (for Velocity Control drills)
    let velocityJudgement: VelocityJudgement | undefined;
    const { targetVelMin, targetVelMax } = bestTarget.note;
    if (targetVelMin !== undefined && targetVelMax !== undefined) {
      if (velocity < targetVelMin) {
        velocityJudgement = 'soft';
      } else if (velocity > targetVelMax) {
        velocityJudgement = 'hard';
      } else {
        velocityJudgement = 'target';
      }
    }

    // Update running statistics
    this.stats.totalHits += 1;
    if (judgement === 'perfect') {
      this.stats.perfectCount += 1;
    } else if (judgement === 'good') {
      this.stats.goodCount += 1;
    } else {
      this.stats.offCount += 1;
    }

    if (velocityJudgement !== undefined) {
      this.stats.velEvaluatedCount += 1;
      if (velocityJudgement === 'target') {
        this.stats.velTargetCount += 1;
      }
    }

    if (judgement !== 'wrong') {
      this.deltas.push(deltaMs);
      if (this.deltas.length > 200) this.deltas.shift();
      const mean = this.deltas.reduce((acc, v) => acc + v, 0) / this.deltas.length;
      const variance =
        this.deltas.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / this.deltas.length;
      this.stats.meanDeltaMs = Math.round(mean * 10) / 10;
      this.stats.stdDevMs = Math.round(Math.sqrt(variance) * 10) / 10;
    }

    const event: PracticeJudgementEvent = {
      timestamp: performance.now(),
      deltaMs,
      judgement,
      velocity,
      velocityJudgement,
      targetVelMin,
      targetVelMax,
      padIndex,
      soundId,
      stepIndex: bestTarget.stepIndex,
    };

    practiceBus.emitJudgement(event, this.getStats());
    return event;
  }

  private doesHitMatchNote(padIndex: number, soundId: DrumSoundId, note: DrillStepNote): boolean {
    if (this.drill.anyPadAllowed) return true;
    if (note.padIndex !== undefined) {
      return padIndex === note.padIndex;
    }
    if (note.soundId !== undefined) {
      return soundId === note.soundId;
    }
    return true;
  }

  /**
   * Returns continuous AudioContext-synchronized transport state for 60fps Canvas HUD rendering.
   */
  public getTransportSnapshot(): TransportSnapshot {
    const ctx = drumEngine.getContext();
    if (!this.isRunning || !ctx) {
      return {
        isRunning: false,
        isCountIn: false,
        countInBeat: 0,
        bpm: this.bpm,
        totalSteps: this.drill.totalSteps,
        stepProgress: 0,
        currentStep: 0,
        currentBeat: 0,
      };
    }

    const now = ctx.currentTime;
    const stepDur = this.getStepDurationSec();

    if (this.countInEnabled && now < this.lastBarStartAudioTime && this.nextStepIndex <= 0) {
      const elapsedCountSteps = Math.max(0, (now - this.countInStartAudioTime) / stepDur);
      const countBeat = Math.min(4, Math.floor(elapsedCountSteps / 4) + 1);
      return {
        isRunning: true,
        isCountIn: true,
        countInBeat: countBeat,
        bpm: this.bpm,
        totalSteps: this.drill.totalSteps,
        stepProgress: 0,
        currentStep: 0,
        currentBeat: countBeat - 1,
      };
    }

    const elapsedSteps = (now - this.lastBarStartAudioTime) / stepDur;
    const wrappedProgress =
      ((elapsedSteps % this.drill.totalSteps) + this.drill.totalSteps) % this.drill.totalSteps;
    const currentStep = Math.floor(wrappedProgress);
    const currentBeat = Math.floor((currentStep % 16) / 4);

    return {
      isRunning: true,
      isCountIn: false,
      countInBeat: 0,
      bpm: this.bpm,
      totalSteps: this.drill.totalSteps,
      stepProgress: wrappedProgress,
      currentStep,
      currentBeat,
    };
  }
}

export const practiceEngine = new PracticeEngine();
