import { create } from 'zustand';
import { getDrillById, PRACTICE_DRILLS } from '../constants/drills';
import { practiceEngine } from '../audio/practiceEngine';
import { songEngine } from '../audio/songEngine';
import type { AppViewMode, DrillCategory } from '../types/practice';

interface PracticeState {
  viewMode: AppViewMode;
  category: DrillCategory;
  drillId: string;
  isRunning: boolean;

  bpm: number;
  metronomeEnabled: boolean;
  metronomeVolume: number;
  guideSoundEnabled: boolean;
  countInEnabled: boolean;
  offsetMs: number;
  statsResetCounter: number;

  // Actions
  setViewMode: (mode: AppViewMode) => void;
  setCategory: (category: DrillCategory) => void;
  selectDrill: (drillId: string) => void;
  toggleRunning: () => void;
  stopPractice: () => void;
  setBpm: (bpm: number) => void;
  nudgeBpm: (delta: number) => void;
  toggleMetronome: () => void;
  setMetronomeVolume: (vol: number) => void;
  toggleGuideSound: () => void;
  toggleCountIn: () => void;
  setOffsetMs: (ms: number) => void;
  resetSessionStats: () => void;
}

export const usePracticeStore = create<PracticeState>((set, get) => ({
  viewMode: 'freeplay',
  category: 'timing',
  drillId: PRACTICE_DRILLS[0].id,
  isRunning: false,

  bpm: PRACTICE_DRILLS[0].defaultBpm,
  metronomeEnabled: true,
  metronomeVolume: 0.65,
  guideSoundEnabled: false,
  countInEnabled: true,
  offsetMs: 0,
  statsResetCounter: 0,

  setViewMode: (mode) => {
    if (mode !== 'practice' && get().isRunning) {
      practiceEngine.stop();
      set({ isRunning: false });
    }
    if (mode !== 'song' && songEngine.getIsPlaying()) {
      songEngine.pause();
    }
    set({ viewMode: mode });
  },

  setCategory: (category) => {
    const firstInCat = PRACTICE_DRILLS.find((d) => d.category === category);
    if (!firstInCat) return;

    const wasRunning = get().isRunning;
    if (wasRunning) practiceEngine.stop();

    practiceEngine.setDrill(firstInCat.id);
    practiceEngine.setBpm(firstInCat.defaultBpm);

    set((s) => ({
      category,
      drillId: firstInCat.id,
      bpm: firstInCat.defaultBpm,
      isRunning: false,
      statsResetCounter: s.statsResetCounter + 1,
    }));
  },

  selectDrill: (drillId) => {
    const drill = getDrillById(drillId);
    const wasRunning = get().isRunning;
    if (wasRunning) practiceEngine.stop();

    practiceEngine.setDrill(drill.id);
    practiceEngine.setBpm(drill.defaultBpm);

    set((s) => ({
      category: drill.category,
      drillId: drill.id,
      bpm: drill.defaultBpm,
      isRunning: false,
      statsResetCounter: s.statsResetCounter + 1,
    }));
  },

  toggleRunning: () => {
    const { isRunning, drillId, bpm, metronomeEnabled, metronomeVolume, guideSoundEnabled, countInEnabled, offsetMs } =
      get();

    if (isRunning) {
      practiceEngine.stop();
      set({ isRunning: false });
    } else {
      practiceEngine.setDrill(drillId);
      practiceEngine.setBpm(bpm);
      practiceEngine.setMetronomeEnabled(metronomeEnabled);
      practiceEngine.setMetronomeVolume(metronomeVolume);
      practiceEngine.setGuideSoundEnabled(guideSoundEnabled);
      practiceEngine.setCountInEnabled(countInEnabled);
      practiceEngine.setOffsetMs(offsetMs);
      practiceEngine.start();
      set((s) => ({ isRunning: true, statsResetCounter: s.statsResetCounter + 1 }));
    }
  },

  stopPractice: () => {
    practiceEngine.stop();
    set({ isRunning: false });
  },

  setBpm: (bpm) => {
    const clamped = Math.max(40, Math.min(220, Math.round(bpm)));
    practiceEngine.setBpm(clamped);
    set({ bpm: clamped });
  },

  nudgeBpm: (delta) => {
    get().setBpm(get().bpm + delta);
  },

  toggleMetronome: () => {
    const next = !get().metronomeEnabled;
    practiceEngine.setMetronomeEnabled(next);
    set({ metronomeEnabled: next });
  },

  setMetronomeVolume: (vol) => {
    const clamped = Math.max(0, Math.min(1, vol));
    practiceEngine.setMetronomeVolume(clamped);
    set({ metronomeVolume: clamped });
  },

  toggleGuideSound: () => {
    const next = !get().guideSoundEnabled;
    practiceEngine.setGuideSoundEnabled(next);
    set({ guideSoundEnabled: next });
  },

  toggleCountIn: () => {
    const next = !get().countInEnabled;
    practiceEngine.setCountInEnabled(next);
    set({ countInEnabled: next });
  },

  setOffsetMs: (ms) => {
    const clamped = Math.max(-100, Math.min(100, Math.round(ms)));
    practiceEngine.setOffsetMs(clamped);
    set({ offsetMs: clamped });
  },

  resetSessionStats: () => {
    practiceEngine.resetStats();
    set((s) => ({ statsResetCounter: s.statsResetCounter + 1 }));
  },
}));
