import { drumEngine } from './drumEngine';
import { DEMO_SONGS } from '../constants/demoSongs';
import { practiceBus } from '../events/practiceBus';
import { songBus } from '../events/songBus';
import { locateBarAndBeat } from '../midi/songParser';
import type { DrumCategory, DrumSoundId, PadMapping } from '../types/drum';
import type {
  NoteRuntimeStatus,
  ParsedSong,
  SongJudgement,
  SongJudgementEvent,
  SongNote,
  SongSessionStats,
  SongTransportSnapshot,
} from '../types/song';

const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const PERFECT_WINDOW_MS = 20;
const GOOD_WINDOW_MS = 45;
const MAX_MATCH_WINDOW_MS = 160;
const CHORD_CLUSTER_SEC = 0.028;

const ALL_CATEGORIES: DrumCategory[] = ['kick', 'snare', 'hihat', 'tom', 'cymbal', 'perc'];

/**
 * AudioContext-clocked Song Practice Engine (Phase 3).
 * - Single master clock: AudioContext.currentTime from `drumEngine`.
 * - Pitch-preserving backing audio via HTMLAudioElement -> MediaElementAudioSourceNode.
 * - Supports tempo scaling (50%..150%), A-B bar looping, part filtering, and Wait Mode.
 */
class SongEngine {
  private timerId: number | null = null;
  private isPlaying = false;
  private isWaiting = false;

  // Song & Track data
  private song: ParsedSong = DEMO_SONGS[0];
  private trackIndex = DEMO_SONGS[0].defaultTrackIndex;
  private activeNotes: SongNote[] = DEMO_SONGS[0].tracks[0]?.notes ?? [];

  // Transport clock state
  private anchorAudioTime = 0;
  private anchorSongTimeSec = 0;
  private pausedSongTimeSec = 0;

  // Count-in state (in real seconds before playStartSongSec)
  private isCountIn = false;
  private countInStartAudioTime = 0;
  private countInBeatDurRealSec = 0.5;
  private countInBeatsTotal = 4;
  private playStartSongSec = 0;

  // Settings
  private tempoRate = 1.0; // 0.5 .. 1.5
  private metronomeEnabled = true;
  private metronomeVolume = 0.55;
  private guideSoundEnabled = false;
  private countInEnabled = true;
  private latencyOffsetMs = 0;
  private backingOffsetMs = 0;
  private backingVolume = 0.75;
  private backingMuted = false;

  // A-B Loop
  private loopEnabled = false;
  private loopStartBar = 1;
  private loopEndBar = 4;

  // Part filtering
  private enabledCategories = new Set<DrumCategory>(ALL_CATEGORIES);

  // Wait mode
  private waitMode = false;
  private waitingNoteIds = new Set<number>();

  // Backing audio routing (HTMLAudioElement -> MediaElementAudioSourceNode -> GainNode -> destination)
  private backingAudioEl: HTMLAudioElement | null = null;
  private backingSourceNode: MediaElementAudioSourceNode | null = null;
  private backingGainNode: GainNode | null = null;
  private backingObjectUrl: string | null = null;
  private hasBackingAudio = false;
  private lastBackingSyncCheckTime = 0;

  // Per-run note statuses & scheduling guards
  private noteStatuses = new Map<number, NoteRuntimeStatus>();
  private scheduledGuideIds = new Set<number>();
  private scheduledBeatKeys = new Set<string>();
  private lastGuideKey = '';
  private currentPresetPads: PadMapping[] = [];

  // Live session statistics
  private deltas: number[] = [];
  private stats: SongSessionStats = this.createEmptyStats();

  private createEmptyStats(): SongSessionStats {
    return {
      totalNotesEvaluated: 0,
      perfectCount: 0,
      goodCount: 0,
      earlyLateCount: 0,
      missCount: 0,
      combo: 0,
      maxCombo: 0,
      accuracyPct: 0,
      meanDeltaMs: 0,
    };
  }

  public setPresetPads(pads: PadMapping[]): void {
    this.currentPresetPads = pads;
  }

  public loadSong(song: ParsedSong, trackIndex?: number): void {
    this.stop(true);
    this.song = song;
    const idx = trackIndex ?? song.defaultTrackIndex;
    this.trackIndex = Math.max(0, Math.min(song.tracks.length - 1, idx));
    this.activeNotes = this.song.tracks[this.trackIndex]?.notes ?? [];
    this.loopStartBar = 1;
    this.loopEndBar = Math.min(4, Math.max(1, song.bars.length));
    this.pausedSongTimeSec = 0;
    this.resetRunState();
  }

  public setTrackIndex(trackIndex: number): void {
    if (trackIndex < 0 || trackIndex >= this.song.tracks.length) return;
    const wasPlaying = this.isPlaying;
    if (wasPlaying) this.pause();
    this.trackIndex = trackIndex;
    this.activeNotes = this.song.tracks[this.trackIndex]?.notes ?? [];
    this.resetRunState();
  }

  public getSong(): ParsedSong {
    return this.song;
  }

  public getActiveNotes(): SongNote[] {
    return this.activeNotes;
  }

  public getNoteStatus(noteId: number): NoteRuntimeStatus {
    return this.noteStatuses.get(noteId) ?? 'pending';
  }

  public isCategoryEnabled(category: DrumCategory): boolean {
    return this.enabledCategories.has(category);
  }

  public getEnabledCategories(): DrumCategory[] {
    return Array.from(this.enabledCategories);
  }

  public setEnabledCategories(categories: DrumCategory[]): void {
    this.enabledCategories = new Set(categories);
    // If waiting on notes whose category was just disabled, release wait state
    if (this.isWaiting) {
      for (const noteId of Array.from(this.waitingNoteIds)) {
        const note = this.activeNotes.find((n) => n.id === noteId);
        if (!note || !this.enabledCategories.has(note.category)) {
          this.waitingNoteIds.delete(noteId);
        }
      }
      if (this.waitingNoteIds.size === 0) {
        this.resumeFromWait();
      }
    }
  }

  public setTempoRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(1.5, Math.round(rate * 100) / 100));
    const ctx = drumEngine.getContext();
    if (this.isPlaying && !this.isCountIn && !this.isWaiting && ctx) {
      // Re-anchor smoothly at current songTimeSec
      const currentSongSec = this.computeCurrentSongTimeSec(ctx.currentTime);
      this.anchorAudioTime = ctx.currentTime;
      this.anchorSongTimeSec = currentSongSec;
    }
    this.tempoRate = clamped;
    if (this.backingAudioEl) {
      this.applyPitchPreservingRate(this.backingAudioEl, clamped);
    }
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

  public setLatencyOffsetMs(ms: number): void {
    this.latencyOffsetMs = Math.max(-100, Math.min(100, Math.round(ms)));
  }

  public setBackingOffsetMs(ms: number): void {
    this.backingOffsetMs = Math.max(-500, Math.min(500, Math.round(ms)));
  }

  public setBackingVolume(vol: number): void {
    this.backingVolume = Math.max(0, Math.min(1, vol));
    this.updateBackingGain();
  }

  public setBackingMuted(muted: boolean): void {
    this.backingMuted = muted;
    this.updateBackingGain();
  }

  public setLoopConfig(enabled: boolean, startBar: number, endBar: number): void {
    const maxBar = Math.max(1, this.song.bars.length);
    const sBar = Math.max(1, Math.min(maxBar, Math.round(startBar)));
    const eBar = Math.max(sBar, Math.min(maxBar, Math.round(endBar)));
    this.loopEnabled = enabled;
    this.loopStartBar = sBar;
    this.loopEndBar = eBar;
  }

  public setWaitMode(enabled: boolean): void {
    this.waitMode = enabled;
    if (!enabled && this.isWaiting) {
      this.waitingNoteIds.clear();
      this.resumeFromWait();
    }
  }

  public async loadBackingAudio(file: File): Promise<{ durationSec: number }> {
    const ctx = drumEngine.ensureContext();
    this.clearBackingAudio();

    const url = URL.createObjectURL(file);
    this.backingObjectUrl = url;

    const audioEl = new Audio();
    audioEl.src = url;
    audioEl.preload = 'auto';
    audioEl.crossOrigin = 'anonymous';
    this.applyPitchPreservingRate(audioEl, this.tempoRate);

    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('バッキング音源の読み込みに失敗しました。'));
      };
      const cleanup = () => {
        audioEl.removeEventListener('loadedmetadata', onLoaded);
        audioEl.removeEventListener('error', onError);
      };
      audioEl.addEventListener('loadedmetadata', onLoaded);
      audioEl.addEventListener('error', onError);
      audioEl.load();
    });

    const source = ctx.createMediaElementSource(audioEl);
    const gain = ctx.createGain();
    gain.gain.value = this.backingMuted ? 0 : this.backingVolume;
    source.connect(gain);
    gain.connect(ctx.destination);

    this.backingAudioEl = audioEl;
    this.backingSourceNode = source;
    this.backingGainNode = gain;
    this.hasBackingAudio = true;

    return { durationSec: Number.isFinite(audioEl.duration) ? audioEl.duration : 0 };
  }

  public clearBackingAudio(): void {
    if (this.backingAudioEl) {
      this.backingAudioEl.pause();
      this.backingAudioEl.src = '';
      this.backingAudioEl = null;
    }
    if (this.backingSourceNode) {
      try {
        this.backingSourceNode.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.backingSourceNode = null;
    }
    if (this.backingGainNode) {
      try {
        this.backingGainNode.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.backingGainNode = null;
    }
    if (this.backingObjectUrl) {
      URL.revokeObjectURL(this.backingObjectUrl);
      this.backingObjectUrl = null;
    }
    this.hasBackingAudio = false;
  }

  private applyPitchPreservingRate(el: HTMLAudioElement, rate: number): void {
    const extended = el as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    if ('preservesPitch' in extended) extended.preservesPitch = true;
    if ('webkitPreservesPitch' in extended) extended.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in extended) extended.mozPreservesPitch = true;
    el.playbackRate = rate;
  }

  private updateBackingGain(): void {
    const ctx = drumEngine.getContext();
    if (this.backingGainNode && ctx) {
      this.backingGainNode.gain.setTargetAtTime(
        this.backingMuted ? 0 : this.backingVolume,
        ctx.currentTime,
        0.015
      );
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getStats(): SongSessionStats {
    return { ...this.stats };
  }

  public resetStats(): void {
    this.deltas = [];
    this.stats = this.createEmptyStats();
  }

  private resetRunState(fromSongTimeSec = 0): void {
    this.noteStatuses.clear();
    this.scheduledGuideIds.clear();
    this.scheduledBeatKeys.clear();
    this.waitingNoteIds.clear();
    this.isWaiting = false;
    this.lastGuideKey = '';
    if (fromSongTimeSec <= 0.01) {
      this.resetStats();
    }
  }

  public getLoopBoundsSec(): { startSec: number; endSec: number } {
    const bars = this.song.bars;
    if (bars.length === 0) return { startSec: 0, endSec: this.song.durationSec };
    const startBarInfo = bars[Math.max(0, Math.min(bars.length - 1, this.loopStartBar - 1))];
    const endBarInfo = bars[Math.max(0, Math.min(bars.length - 1, this.loopEndBar - 1))];
    return {
      startSec: startBarInfo.startSec,
      endSec: endBarInfo.endSec,
    };
  }

  public seekToSec(targetSec: number): void {
    const clamped = Math.max(0, Math.min(this.song.durationSec, targetSec));
    const ctx = drumEngine.getContext();

    this.pausedSongTimeSec = clamped;
    this.isWaiting = false;
    this.waitingNoteIds.clear();
    this.scheduledGuideIds.clear();
    this.scheduledBeatKeys.clear();

    // Reset note statuses at or after the seek point so re-playing them works cleanly
    for (const note of this.activeNotes) {
      if (note.timeSec >= clamped - 0.05) {
        this.noteStatuses.delete(note.id);
      }
    }

    if (this.isPlaying && ctx) {
      this.isCountIn = false;
      this.anchorAudioTime = ctx.currentTime;
      this.anchorSongTimeSec = clamped;
      this.syncBackingToSongTime(clamped, true);
    } else if (this.backingAudioEl) {
      const targetBacking = Math.max(0, clamped + this.backingOffsetMs / 1000);
      if (Number.isFinite(this.backingAudioEl.duration)) {
        this.backingAudioEl.currentTime = Math.min(this.backingAudioEl.duration, targetBacking);
      }
    }

    songBus.emitStatus({ isPlaying: this.isPlaying, isWaiting: false });
  }

  public play(): void {
    if (this.isPlaying) return;

    const ctx = drumEngine.ensureContext();
    let startSec = this.pausedSongTimeSec;

    // If at the end of the song, rewind to start (or loop start)
    if (startSec >= this.song.durationSec - 0.05) {
      startSec = this.loopEnabled ? this.getLoopBoundsSec().startSec : 0;
      this.resetRunState(0);
    } else if (this.loopEnabled) {
      const bounds = this.getLoopBoundsSec();
      if (startSec < bounds.startSec || startSec >= bounds.endSec - 0.05) {
        startSec = bounds.startSec;
      }
    }

    // Clear statuses for notes at or after startSec
    for (const note of this.activeNotes) {
      if (note.timeSec >= startSec - 0.05) {
        this.noteStatuses.delete(note.id);
      }
    }

    this.scheduledGuideIds.clear();
    this.scheduledBeatKeys.clear();
    this.waitingNoteIds.clear();
    this.isWaiting = false;
    this.isPlaying = true;
    this.playStartSongSec = startSec;

    const leadSec = 0.06;
    const now = ctx.currentTime + leadSec;

    if (this.countInEnabled) {
      const barInfo = this.getBarInfoAtSec(startSec);
      const effectiveBpm = (barInfo?.bpm ?? this.song.initialBpm) * this.tempoRate;
      const beatDurReal = 60 / Math.max(20, effectiveBpm);
      const beats = barInfo?.numerator ?? 4;

      this.isCountIn = true;
      this.countInStartAudioTime = now;
      this.countInBeatDurRealSec = beatDurReal;
      this.countInBeatsTotal = beats;
      this.anchorAudioTime = now + beatDurReal * beats;
      this.anchorSongTimeSec = startSec;

      // Schedule count-in clicks immediately
      for (let i = 0; i < beats; i++) {
        this.scheduleClick(ctx, now + i * beatDurReal, i === 0, true);
      }
    } else {
      this.isCountIn = false;
      this.anchorAudioTime = now;
      this.anchorSongTimeSec = startSec;
      this.syncBackingToSongTime(startSec, true);
    }

    this.schedulerTick();
    this.timerId = window.setInterval(() => this.schedulerTick(), LOOKAHEAD_INTERVAL_MS);
    songBus.emitStatus({ isPlaying: true, isWaiting: false });
  }

  public pause(): void {
    if (!this.isPlaying) return;
    const ctx = drumEngine.getContext();
    if (ctx && !this.isCountIn && !this.isWaiting) {
      this.pausedSongTimeSec = this.computeCurrentSongTimeSec(ctx.currentTime);
    } else if (this.isCountIn) {
      this.pausedSongTimeSec = this.playStartSongSec;
    }

    this.isPlaying = false;
    this.isCountIn = false;
    this.isWaiting = false;
    this.waitingNoteIds.clear();

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.backingAudioEl) {
      this.backingAudioEl.pause();
    }
    practiceBus.emitGuide({ padIndices: [] });
    songBus.emitStatus({ isPlaying: false, isWaiting: false });
  }

  public stop(rewind = true): void {
    this.isPlaying = false;
    this.isCountIn = false;
    this.isWaiting = false;
    this.waitingNoteIds.clear();

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.backingAudioEl) {
      this.backingAudioEl.pause();
    }

    if (rewind) {
      const target = this.loopEnabled ? this.getLoopBoundsSec().startSec : 0;
      this.pausedSongTimeSec = target;
      this.resetRunState(0);
      if (this.backingAudioEl) {
        this.backingAudioEl.currentTime = Math.max(0, target + this.backingOffsetMs / 1000);
      }
    }

    practiceBus.emitGuide({ padIndices: [] });
    songBus.emitStatus({ isPlaying: false, isWaiting: false });
  }

  private computeCurrentSongTimeSec(audioTime: number): number {
    if (!this.isPlaying) return this.pausedSongTimeSec;
    if (this.isCountIn) return this.playStartSongSec;
    if (this.isWaiting) return this.anchorSongTimeSec;
    return this.anchorSongTimeSec + (audioTime - this.anchorAudioTime) * this.tempoRate;
  }

  private getBarInfoAtSec(songSec: number) {
    const { bar } = locateBarAndBeat(this.song.bars, songSec);
    return this.song.bars[bar - 1] ?? this.song.bars[0];
  }

  private syncBackingToSongTime(songSec: number, forceSeek: boolean): void {
    if (!this.hasBackingAudio || !this.backingAudioEl) return;
    const el = this.backingAudioEl;
    const targetBackingSec = songSec + this.backingOffsetMs / 1000;

    if (targetBackingSec < 0) {
      if (!el.paused) el.pause();
      return;
    }
    if (Number.isFinite(el.duration) && targetBackingSec >= el.duration) {
      if (!el.paused) el.pause();
      return;
    }

    const drift = Math.abs(el.currentTime - targetBackingSec);
    if (forceSeek || drift > 0.065) {
      el.currentTime = targetBackingSec;
    }
    this.applyPitchPreservingRate(el, this.tempoRate);
    if (el.paused && this.isPlaying && !this.isWaiting && !this.isCountIn) {
      void el.play().catch(() => {
        // Ignore autoplay restriction if triggered outside gesture
      });
    }
  }

  private resumeFromWait(): void {
    const ctx = drumEngine.getContext();
    if (!ctx || !this.isPlaying) return;
    this.isWaiting = false;
    this.anchorAudioTime = ctx.currentTime;
    // Nudge slightly forward past the waited note timestamp to avoid re-triggering
    this.anchorSongTimeSec = this.anchorSongTimeSec + 0.002;
    this.syncBackingToSongTime(this.anchorSongTimeSec, true);
    songBus.emitStatus({ isPlaying: true, isWaiting: false });
  }

  private schedulerTick(): void {
    const ctx = drumEngine.getContext();
    if (!ctx || !this.isPlaying) return;

    const nowAudio = ctx.currentTime;

    // 1. Handle count-in transition
    if (this.isCountIn) {
      if (nowAudio >= this.anchorAudioTime) {
        this.isCountIn = false;
        this.syncBackingToSongTime(this.anchorSongTimeSec, true);
      } else {
        this.updatePadGuide(this.playStartSongSec);
        return;
      }
    }

    // 2. If paused in Wait Mode, keep highlighting waiting pads
    if (this.isWaiting) {
      this.updatePadGuide(this.anchorSongTimeSec);
      return;
    }

    const songSec = this.computeCurrentSongTimeSec(nowAudio);

    // 3. Check A-B Loop boundary
    if (this.loopEnabled) {
      const { startSec, endSec } = this.getLoopBoundsSec();
      if (songSec >= endSec) {
        this.anchorAudioTime = nowAudio;
        this.anchorSongTimeSec = startSec;
        this.scheduledGuideIds.clear();
        this.scheduledBeatKeys.clear();
        // Reset note statuses inside loop range for fresh evaluation
        for (const note of this.activeNotes) {
          if (note.timeSec >= startSec - 0.02 && note.timeSec <= endSec + 0.02) {
            this.noteStatuses.delete(note.id);
          }
        }
        this.syncBackingToSongTime(startSec, true);
        return;
      }
    }

    // 4. Check end of song
    if (songSec >= this.song.durationSec + 0.25) {
      this.stop(false);
      this.pausedSongTimeSec = this.song.durationSec;
      songBus.emitStatus({ isPlaying: false, isWaiting: false, ended: true });
      return;
    }

    // 5. Periodic backing audio drift sync
    if (this.hasBackingAudio && nowAudio - this.lastBackingSyncCheckTime > 0.25) {
      this.lastBackingSyncCheckTime = nowAudio;
      this.syncBackingToSongTime(songSec, false);
    }

    // 6. Wait Mode check: pause if an active pending note has reached the judgement line
    if (this.waitMode) {
      const pendingHit = this.findNextPendingActiveNote(songSec - 0.08);
      if (pendingHit && songSec >= pendingHit.timeSec) {
        // Gather simultaneous chord cluster within CHORD_CLUSTER_SEC
        const cluster = this.activeNotes.filter(
          (n) =>
            this.enabledCategories.has(n.category) &&
            !this.noteStatuses.has(n.id) &&
            n.timeSec >= pendingHit.timeSec - 0.005 &&
            n.timeSec <= pendingHit.timeSec + CHORD_CLUSTER_SEC
        );
        if (cluster.length > 0) {
          this.isWaiting = true;
          this.anchorSongTimeSec = pendingHit.timeSec;
          this.anchorAudioTime = nowAudio;
          this.waitingNoteIds = new Set(cluster.map((n) => n.id));
          if (this.backingAudioEl) {
            this.backingAudioEl.pause();
          }
          this.updatePadGuide(pendingHit.timeSec);
          songBus.emitStatus({ isPlaying: true, isWaiting: true });
          return;
        }
      }
    }

    // 7. Schedule Metronome clicks within lookahead window
    const horizonSongSec = songSec + SCHEDULE_AHEAD_SEC * this.tempoRate;
    if (this.metronomeEnabled) {
      this.scheduleMetronomeInWindow(ctx, nowAudio, songSec, horizonSongSec);
    }

    // 8. Schedule Guide Drum Audition (skipped in Wait Mode so it doesn't spoil stopped notes)
    if (this.guideSoundEnabled && !this.waitMode) {
      for (const note of this.activeNotes) {
        if (note.timeSec < songSec - 0.01) continue;
        if (note.timeSec > horizonSongSec) break;
        if (!this.enabledCategories.has(note.category)) continue;
        if (this.scheduledGuideIds.has(note.id)) continue;

        this.scheduledGuideIds.add(note.id);
        const audioTime = nowAudio + (note.timeSec - songSec) / this.tempoRate;
        const padIdx = this.findPadIndexForSound(note.soundId);
        drumEngine.triggerPad(
          padIdx,
          note.soundId,
          Math.max(20, Math.round(note.velocity * 0.65)),
          Math.max(nowAudio, audioTime)
        );
      }
    }

    // 9. Mark missed notes (when Wait Mode is OFF)
    if (!this.waitMode) {
      const missThresholdSongSec = (MAX_MATCH_WINDOW_MS / 1000) * this.tempoRate;
      for (const note of this.activeNotes) {
        if (note.timeSec > songSec - missThresholdSongSec) break;
        if (this.noteStatuses.has(note.id)) continue;
        if (!this.enabledCategories.has(note.category)) continue;
        // Skip notes before where playback started
        if (note.timeSec < this.playStartSongSec - 0.05 && !this.loopEnabled) continue;

        this.noteStatuses.set(note.id, 'miss');
        this.recordJudgement(note, 'miss', MAX_MATCH_WINDOW_MS, -1, 0, performance.now());
      }
    }

    // 10. Update 4x4 PadGrid upcoming target highlight
    this.updatePadGuide(songSec);
  }

  private scheduleMetronomeInWindow(
    ctx: AudioContext,
    nowAudio: number,
    songSec: number,
    horizonSongSec: number
  ): void {
    for (const bar of this.song.bars) {
      if (bar.endSec < songSec) continue;
      if (bar.startSec > horizonSongSec) break;

      const beatDurSong = (bar.endSec - bar.startSec) / Math.max(1, bar.numerator);
      for (let beat = 0; beat < bar.numerator; beat++) {
        const beatSongSec = bar.startSec + beat * beatDurSong;
        if (beatSongSec < songSec - 0.005 || beatSongSec > horizonSongSec) continue;

        const key = `${bar.barNumber}:${beat}`;
        if (this.scheduledBeatKeys.has(key)) continue;
        this.scheduledBeatKeys.add(key);

        const audioTime = nowAudio + (beatSongSec - songSec) / this.tempoRate;
        this.scheduleClick(ctx, Math.max(nowAudio, audioTime), beat === 0, false);
      }
    }
  }

  private scheduleClick(
    ctx: AudioContext,
    time: number,
    isDownbeat: boolean,
    isCountIn: boolean
  ): void {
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

    const peak = this.metronomeVolume * (isDownbeat ? 0.38 : 0.24);
    gain.gain.setValueAtTime(Math.max(0.001, peak), time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.036);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.04);
  }

  private findNextPendingActiveNote(fromSongSec: number): SongNote | null {
    for (const note of this.activeNotes) {
      if (note.timeSec < fromSongSec) continue;
      if (!this.enabledCategories.has(note.category)) continue;
      if (this.noteStatuses.has(note.id)) continue;
      return note;
    }
    return null;
  }

  private findPadIndexForSound(soundId: DrumSoundId): number {
    const pad = this.currentPresetPads.find((p) => p.soundId === soundId);
    return pad?.padIndex ?? 0;
  }

  private updatePadGuide(songSec: number): void {
    let targetNotes: SongNote[] = [];

    if (this.isWaiting && this.waitingNoteIds.size > 0) {
      targetNotes = this.activeNotes.filter((n) => this.waitingNoteIds.has(n.id));
    } else {
      const next = this.findNextPendingActiveNote(songSec - 0.035);
      if (next && next.timeSec - songSec <= 0.65 * this.tempoRate) {
        targetNotes = this.activeNotes.filter(
          (n) =>
            this.enabledCategories.has(n.category) &&
            !this.noteStatuses.has(n.id) &&
            Math.abs(n.timeSec - next.timeSec) <= CHORD_CLUSTER_SEC
        );
      }
    }

    const padSet = new Set<number>();
    for (const note of targetNotes) {
      for (const p of this.currentPresetPads) {
        if (p.soundId === note.soundId) {
          padSet.add(p.padIndex);
        }
      }
    }

    const sortedPads = Array.from(padSet).sort((a, b) => a - b);
    const key = `${this.isWaiting ? 'W' : 'P'}:${sortedPads.join(',')}`;
    if (key === this.lastGuideKey) return;
    this.lastGuideKey = key;

    practiceBus.emitGuide({
      padIndices: sortedPads,
      accent: this.isWaiting,
    });
  }

  /**
   * Evaluates a user pad hit against active song notes (called from usePerformanceInput).
   */
  public evaluateHit(
    padIndex: number,
    soundId: DrumSoundId,
    velocity: number,
    eventTimestampMs: number
  ): SongJudgementEvent | null {
    if (!this.isPlaying || this.isCountIn) return null;

    // 1. Wait Mode hit resolution
    if (this.isWaiting && this.waitingNoteIds.size > 0) {
      let matchedNote: SongNote | null = null;
      for (const id of this.waitingNoteIds) {
        const candidate = this.activeNotes.find((n) => n.id === id);
        if (candidate && candidate.soundId === soundId) {
          matchedNote = candidate;
          break;
        }
      }

      if (!matchedNote) return null;

      this.noteStatuses.set(matchedNote.id, 'perfect');
      this.waitingNoteIds.delete(matchedNote.id);
      const ev = this.recordJudgement(
        matchedNote,
        'perfect',
        0,
        padIndex,
        velocity,
        eventTimestampMs
      );

      if (this.waitingNoteIds.size === 0) {
        this.resumeFromWait();
      } else {
        this.updatePadGuide(this.anchorSongTimeSec);
      }
      return ev;
    }

    // 2. Normal real-time evaluation
    const ctx = drumEngine.getContext();
    if (!ctx) return null;

    let hitAudioTime = ctx.currentTime;
    if (typeof ctx.getOutputTimestamp === 'function') {
      const ts = ctx.getOutputTimestamp();
      if (ts.performanceTime && ts.contextTime) {
        hitAudioTime = ts.contextTime + (eventTimestampMs - ts.performanceTime) / 1000;
      }
    }

    const adjustedHitAudioTime = hitAudioTime - this.latencyOffsetMs / 1000;
    const hitSongSec = this.computeCurrentSongTimeSec(adjustedHitAudioTime);

    let bestNote: SongNote | null = null;
    let bestAbsRealMs = Infinity;
    let bestSignedRealMs = 0;

    for (const note of this.activeNotes) {
      if (!this.enabledCategories.has(note.category)) continue;
      if (this.noteStatuses.has(note.id)) continue;
      if (note.soundId !== soundId) continue;

      // Convert song-time difference into real elapsed ms at current tempoRate
      const deltaRealMs = ((hitSongSec - note.timeSec) / this.tempoRate) * 1000;
      const absMs = Math.abs(deltaRealMs);
      if (absMs > MAX_MATCH_WINDOW_MS) {
        // Since notes are time-sorted, we can break once far ahead
        if (note.timeSec > hitSongSec + (MAX_MATCH_WINDOW_MS / 1000) * this.tempoRate) {
          break;
        }
        continue;
      }

      if (absMs < bestAbsRealMs) {
        bestAbsRealMs = absMs;
        bestSignedRealMs = deltaRealMs;
        bestNote = note;
      }
    }

    if (!bestNote) return null;

    const deltaMs = Math.round(bestSignedRealMs * 10) / 10;
    let judgement: SongJudgement;
    if (bestAbsRealMs <= PERFECT_WINDOW_MS) {
      judgement = 'perfect';
    } else if (bestAbsRealMs <= GOOD_WINDOW_MS) {
      judgement = 'good';
    } else {
      judgement = deltaMs < 0 ? 'early' : 'late';
    }

    this.noteStatuses.set(bestNote.id, judgement);
    return this.recordJudgement(bestNote, judgement, deltaMs, padIndex, velocity, eventTimestampMs);
  }

  private recordJudgement(
    note: SongNote,
    judgement: SongJudgement,
    deltaMs: number,
    padIndex: number,
    velocity: number,
    timestamp: number
  ): SongJudgementEvent {
    this.stats.totalNotesEvaluated += 1;

    if (judgement === 'perfect') {
      this.stats.perfectCount += 1;
      this.stats.combo += 1;
      this.deltas.push(deltaMs);
    } else if (judgement === 'good') {
      this.stats.goodCount += 1;
      this.stats.combo += 1;
      this.deltas.push(deltaMs);
    } else if (judgement === 'early' || judgement === 'late') {
      this.stats.earlyLateCount += 1;
      this.stats.combo = 0;
      this.deltas.push(deltaMs);
    } else {
      this.stats.missCount += 1;
      this.stats.combo = 0;
    }

    if (this.stats.combo > this.stats.maxCombo) {
      this.stats.maxCombo = this.stats.combo;
    }

    const weightedHits =
      this.stats.perfectCount * 1.0 +
      this.stats.goodCount * 0.75 +
      this.stats.earlyLateCount * 0.3;
    this.stats.accuracyPct =
      this.stats.totalNotesEvaluated > 0
        ? Math.round((weightedHits / this.stats.totalNotesEvaluated) * 1000) / 10
        : 0;

    if (this.deltas.length > 0) {
      const mean = this.deltas.reduce((acc, d) => acc + d, 0) / this.deltas.length;
      this.stats.meanDeltaMs = Math.round(mean * 10) / 10;
    }

    const event: SongJudgementEvent = {
      noteId: note.id,
      timestamp,
      deltaMs,
      judgement,
      soundId: note.soundId,
      padIndex,
      velocity,
      songTimeSec: note.timeSec,
    };

    songBus.emitJudgement(event, { ...this.stats });
    return event;
  }

  /**
   * 60fps Canvas polling snapshot (zero React re-renders).
   */
  public getTransportSnapshot(): SongTransportSnapshot {
    const ctx = drumEngine.getContext();
    const nowAudio = ctx?.currentTime ?? 0;

    let countInBeat = 0;
    if (this.isPlaying && this.isCountIn) {
      const elapsed = nowAudio - this.countInStartAudioTime;
      if (elapsed >= 0) {
        countInBeat = Math.min(
          this.countInBeatsTotal,
          Math.floor(elapsed / Math.max(0.05, this.countInBeatDurRealSec)) + 1
        );
      } else {
        countInBeat = 1;
      }
    }

    const songTimeSec = this.computeCurrentSongTimeSec(nowAudio);
    const pos = locateBarAndBeat(this.song.bars, songTimeSec);
    const barInfo = this.song.bars[pos.bar - 1] ?? this.song.bars[0];
    const effectiveBpm = Math.round((barInfo?.bpm ?? this.song.initialBpm) * this.tempoRate * 10) / 10;
    const loopBounds = this.getLoopBoundsSec();

    return {
      isPlaying: this.isPlaying,
      isCountIn: this.isCountIn,
      countInBeat,
      isWaiting: this.isWaiting,
      waitingNoteIds: Array.from(this.waitingNoteIds),
      songTimeSec,
      durationSec: this.song.durationSec,
      currentBar: pos.bar,
      currentBeat: Math.floor(pos.beatInBar) + 1,
      tempoRate: this.tempoRate,
      effectiveBpm,
      loopEnabled: this.loopEnabled,
      loopStartSec: loopBounds.startSec,
      loopEndSec: loopBounds.endSec,
    };
  }
}

export const songEngine = new SongEngine();
