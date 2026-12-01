import { create } from 'zustand';
import { songEngine } from '../audio/songEngine';
import { DEMO_SONGS } from '../constants/demoSongs';
import { songBus } from '../events/songBus';
import { parseMidiArrayBuffer } from '../midi/songParser';
import { storageManager } from '../storage/storageManager';
import { useLibraryStore } from './useLibraryStore';
import { usePracticeStore } from './usePracticeStore';
import type { DrumCategory } from '../types/drum';
import type { LibrarySongEntry } from '../types/library';
import type { ParsedSong } from '../types/song';

const ALL_CATEGORIES: DrumCategory[] = ['kick', 'snare', 'hihat', 'tom', 'cymbal', 'perc'];

interface SongState {
  song: ParsedSong;
  selectedTrackIndex: number;
  activeLibrarySongSlug: string | null;
  loadedMidiFile: File | null;
  loadedBackingFile: File | null;

  isPlaying: boolean;
  isWaiting: boolean;
  loadError: string | null;
  songNotice: string | null;

  // Backing audio metadata
  backingFileName: string | null;
  backingDurationSec: number;
  backingVolume: number;
  backingMuted: boolean;
  backingOffsetMs: number;

  // Playback & practice settings
  tempoRate: number; // 0.5 .. 1.5
  metronomeEnabled: boolean;
  metronomeVolume: number;
  guideSoundEnabled: boolean;
  countInEnabled: boolean;
  latencyOffsetMs: number;

  // A-B Loop
  loopEnabled: boolean;
  loopStartBar: number;
  loopEndBar: number;

  // Part filter
  enabledCategories: DrumCategory[];

  // Wait Mode
  waitMode: boolean;

  // Trigger counter for HUD reset
  statsResetCounter: number;

  // Actions
  selectDemoSong: (demoId: string) => void;
  loadMidiFile: (file: File) => Promise<void>;
  selectTrack: (trackIndex: number) => void;
  loadBackingFile: (file: File) => Promise<void>;
  clearBackingFile: () => void;

  // Phase 4 Library & History integration
  openLibrarySong: (entry: LibrarySongEntry) => Promise<void>;
  saveCurrentSongToLibrary: (customTitle?: string) => Promise<void>;
  saveCurrentMetaToLibrary: () => Promise<void>;
  saveCurrentScoreToHistory: () => Promise<void>;

  togglePlayPause: () => void;
  stopSong: () => void;
  seekToSec: (sec: number) => void;
  seekToBar: (barNumber: number) => void;

  setTempoRate: (rate: number) => void;
  toggleMetronome: () => void;
  setMetronomeVolume: (vol: number) => void;
  toggleGuideSound: () => void;
  toggleCountIn: () => void;
  setLatencyOffsetMs: (ms: number) => void;
  setBackingVolume: (vol: number) => void;
  toggleBackingMuted: () => void;
  setBackingOffsetMs: (ms: number) => void;

  toggleLoopEnabled: () => void;
  setLoopStartBar: (bar: number) => void;
  setLoopEndBar: (bar: number) => void;
  setLoopFromCurrentBar: (which: 'start' | 'end') => void;

  toggleCategory: (category: DrumCategory) => void;
  enableAllCategories: () => void;
  toggleWaitMode: () => void;
  resetSongStats: () => void;
  clearLoadError: () => void;
  clearSongNotice: () => void;
}

const initialSong = DEMO_SONGS[0];

function recordSongScoreIfMeaningful(
  state: Pick<SongState, 'song' | 'activeLibrarySongSlug' | 'tempoRate' | 'waitMode'>,
  minNotes = 5
): boolean {
  const stats = songEngine.getStats();
  if (stats.totalNotesEvaluated < minNotes) return false;

  const effectiveBpm = Math.round(state.song.initialBpm * state.tempoRate);
  void useLibraryStore.getState().recordSession({
    id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    recordedAt: new Date().toISOString(),
    mode: 'song',
    targetId: state.activeLibrarySongSlug ?? state.song.id,
    title: state.song.name,
    category: 'song',
    bpm: effectiveBpm,
    tempoRate: state.tempoRate,
    totalHits: stats.totalNotesEvaluated,
    perfectCount: stats.perfectCount,
    goodCount: stats.goodCount,
    offCount: stats.earlyLateCount,
    missCount: stats.missCount,
    accuracyPct: stats.accuracyPct,
    meanDeltaMs: stats.meanDeltaMs,
    maxCombo: stats.maxCombo,
    waitModeUsed: state.waitMode,
  });
  return true;
}

export const useSongStore = create<SongState>((set, get) => {
  // Sync low-frequency transport status changes from songEngine (e.g., song ended, wait pause/resume)
  songBus.onStatus((status) => {
    if (status.ended) {
      const saved = recordSongScoreIfMeaningful(get(), 5);
      if (saved) {
        set({ songNotice: '演奏スコアを履歴 (history.json) に自動記録しました' });
      }
    }
    set((prev) => {
      if (prev.isPlaying === status.isPlaying && prev.isWaiting === status.isWaiting) {
        return prev;
      }
      return {
        isPlaying: status.isPlaying,
        isWaiting: status.isWaiting,
      };
    });
  });

  return {
    song: initialSong,
    selectedTrackIndex: initialSong.defaultTrackIndex,
    activeLibrarySongSlug: null,
    loadedMidiFile: null,
    loadedBackingFile: null,

    isPlaying: false,
    isWaiting: false,
    loadError: null,
    songNotice: null,

    backingFileName: null,
    backingDurationSec: 0,
    backingVolume: 0.75,
    backingMuted: false,
    backingOffsetMs: 0,

    tempoRate: 1.0,
    metronomeEnabled: true,
    metronomeVolume: 0.55,
    guideSoundEnabled: false,
    countInEnabled: true,
    latencyOffsetMs: 0,

    loopEnabled: false,
    loopStartBar: 1,
    loopEndBar: Math.min(4, initialSong.bars.length),

    enabledCategories: [...ALL_CATEGORIES],
    waitMode: false,
    statsResetCounter: 0,

    selectDemoSong: (demoId) => {
      const target = DEMO_SONGS.find((s) => s.id === demoId);
      if (!target) return;
      songEngine.clearBackingAudio();
      songEngine.loadSong(target, target.defaultTrackIndex);
      const endBar = Math.min(4, Math.max(1, target.bars.length));
      songEngine.setLoopConfig(false, 1, endBar);
      set((s) => ({
        song: target,
        selectedTrackIndex: target.defaultTrackIndex,
        activeLibrarySongSlug: null,
        loadedMidiFile: null,
        loadedBackingFile: null,
        isPlaying: false,
        isWaiting: false,
        loadError: null,
        backingFileName: null,
        backingDurationSec: 0,
        loopEnabled: false,
        loopStartBar: 1,
        loopEndBar: endBar,
        statsResetCounter: s.statsResetCounter + 1,
      }));
    },

    loadMidiFile: async (file) => {
      try {
        const buffer = await file.arrayBuffer();
        const parsed = parseMidiArrayBuffer(buffer, file.name);
        songEngine.loadSong(parsed, parsed.defaultTrackIndex);
        const endBar = Math.min(4, Math.max(1, parsed.bars.length));
        songEngine.setLoopConfig(false, 1, endBar);

        set((s) => ({
          song: parsed,
          selectedTrackIndex: parsed.defaultTrackIndex,
          activeLibrarySongSlug: null,
          loadedMidiFile: file,
          isPlaying: false,
          isWaiting: false,
          loadError: null,
          loopEnabled: false,
          loopStartBar: 1,
          loopEndBar: endBar,
          statsResetCounter: s.statsResetCounter + 1,
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'MIDIファイルの解析に失敗しました';
        set({ loadError: msg });
      }
    },

    selectTrack: (trackIndex) => {
      songEngine.setTrackIndex(trackIndex);
      set((s) => ({
        selectedTrackIndex: trackIndex,
        isPlaying: false,
        isWaiting: false,
        statsResetCounter: s.statsResetCounter + 1,
      }));
    },

    loadBackingFile: async (file) => {
      try {
        const { durationSec } = await songEngine.loadBackingAudio(file);
        set({
          loadedBackingFile: file,
          backingFileName: file.name,
          backingDurationSec: durationSec,
          loadError: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'バッキング音源の読み込みに失敗しました';
        set({ loadError: msg });
      }
    },

    clearBackingFile: () => {
      songEngine.clearBackingAudio();
      set({
        loadedBackingFile: null,
        backingFileName: null,
        backingDurationSec: 0,
      });
    },

    openLibrarySong: async (entry) => {
      try {
        const loaded = await storageManager.loadLibrarySongFiles(entry);
        const parsed = parseMidiArrayBuffer(loaded.midiBuffer, loaded.midiFileName);
        parsed.name = entry.title;

        const meta = loaded.meta;
        const trackIdx =
          meta?.defaultTrackIndex !== undefined &&
          meta.defaultTrackIndex >= 0 &&
          meta.defaultTrackIndex < parsed.tracks.length
            ? meta.defaultTrackIndex
            : parsed.defaultTrackIndex;

        songEngine.clearBackingAudio();
        songEngine.loadSong(parsed, trackIdx);

        let backingDurationSec = 0;
        let backingFileName: string | null = null;
        if (loaded.backingFile) {
          const res = await songEngine.loadBackingAudio(loaded.backingFile);
          backingDurationSec = res.durationSec;
          backingFileName = loaded.backingFile.name;
        }

        const maxBar = Math.max(1, parsed.bars.length);
        const tempoRate = meta?.tempoRate ?? 1.0;
        const latencyOffsetMs = meta?.latencyOffsetMs ?? 0;
        const backingOffsetMs = meta?.backingOffsetMs ?? 0;
        const backingVolume = meta?.backingVolume ?? 0.75;
        const loopEnabled = meta?.loopEnabled ?? false;
        const loopStartBar = Math.max(1, Math.min(maxBar, meta?.loopStartBar ?? 1));
        const loopEndBar = Math.max(
          loopStartBar,
          Math.min(maxBar, meta?.loopEndBar ?? Math.min(4, maxBar))
        );
        const enabledCategories =
          meta?.enabledCategories && meta.enabledCategories.length > 0
            ? meta.enabledCategories
            : [...ALL_CATEGORIES];

        songEngine.setTempoRate(tempoRate);
        songEngine.setLatencyOffsetMs(latencyOffsetMs);
        songEngine.setBackingOffsetMs(backingOffsetMs);
        songEngine.setBackingVolume(backingVolume);
        songEngine.setLoopConfig(loopEnabled, loopStartBar, loopEndBar);
        songEngine.setEnabledCategories(enabledCategories);

        set((s) => ({
          song: parsed,
          selectedTrackIndex: trackIdx,
          activeLibrarySongSlug: entry.isStandaloneMidi ? null : entry.slug,
          loadedMidiFile: new File([loaded.midiBuffer], loaded.midiFileName, {
            type: 'audio/midi',
          }),
          loadedBackingFile: loaded.backingFile ?? null,
          backingFileName,
          backingDurationSec,
          backingVolume,
          backingOffsetMs,
          tempoRate,
          latencyOffsetMs,
          loopEnabled,
          loopStartBar,
          loopEndBar,
          enabledCategories,
          isPlaying: false,
          isWaiting: false,
          loadError: null,
          songNotice: `ライブラリから「${entry.title}」を読み込みました`,
          statsResetCounter: s.statsResetCounter + 1,
        }));

        // Switch immediately to Song Practice view
        usePracticeStore.getState().setViewMode('song');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'ライブラリ曲の読み込みに失敗しました';
        set({ loadError: msg });
      }
    },

    saveCurrentSongToLibrary: async (customTitle) => {
      const state = get();
      if (!state.loadedMidiFile) {
        set({ loadError: 'ライブラリ保存するには先に .mid ファイルを読み込んでください。' });
        return;
      }

      try {
        const entry = await useLibraryStore.getState().addSongToLibrary({
          title: customTitle?.trim() || state.song.name,
          midiFile: state.loadedMidiFile,
          backingFile: state.loadedBackingFile ?? undefined,
          meta: {
            defaultTrackIndex: state.selectedTrackIndex,
            tempoRate: state.tempoRate,
            latencyOffsetMs: state.latencyOffsetMs,
            backingOffsetMs: state.backingOffsetMs,
            backingVolume: state.backingVolume,
            loopEnabled: state.loopEnabled,
            loopStartBar: state.loopStartBar,
            loopEndBar: state.loopEndBar,
            enabledCategories: state.enabledCategories,
          },
        });
        set({
          activeLibrarySongSlug: entry.slug,
          songNotice: `「${entry.title}」を songs/${entry.slug}/ に保存しました`,
          loadError: null,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '曲の保存に失敗しました';
        set({ loadError: msg });
      }
    },

    saveCurrentMetaToLibrary: async () => {
      const state = get();
      if (!state.activeLibrarySongSlug) return;
      await useLibraryStore.getState().updateSongMeta(state.activeLibrarySongSlug, {
        title: state.song.name,
        defaultTrackIndex: state.selectedTrackIndex,
        tempoRate: state.tempoRate,
        latencyOffsetMs: state.latencyOffsetMs,
        backingOffsetMs: state.backingOffsetMs,
        backingVolume: state.backingVolume,
        loopEnabled: state.loopEnabled,
        loopStartBar: state.loopStartBar,
        loopEndBar: state.loopEndBar,
        enabledCategories: state.enabledCategories,
      });
      set({ songNotice: '曲の設定 (meta.json) を更新しました' });
    },

    saveCurrentScoreToHistory: async () => {
      const saved = recordSongScoreIfMeaningful(get(), 1);
      if (saved) {
        set({ songNotice: '現在のスコアを履歴 (history.json) に保存しました' });
      } else {
        set({ songNotice: '記録するヒットデータがまだありません' });
      }
    },

    togglePlayPause: () => {
      const {
        isPlaying,
        tempoRate,
        metronomeEnabled,
        metronomeVolume,
        guideSoundEnabled,
        countInEnabled,
        latencyOffsetMs,
        backingVolume,
        backingMuted,
        backingOffsetMs,
        loopEnabled,
        loopStartBar,
        loopEndBar,
        enabledCategories,
        waitMode,
      } = get();

      if (isPlaying) {
        songEngine.pause();
        set({ isPlaying: false, isWaiting: false });
      } else {
        songEngine.setTempoRate(tempoRate);
        songEngine.setMetronomeEnabled(metronomeEnabled);
        songEngine.setMetronomeVolume(metronomeVolume);
        songEngine.setGuideSoundEnabled(guideSoundEnabled);
        songEngine.setCountInEnabled(countInEnabled);
        songEngine.setLatencyOffsetMs(latencyOffsetMs);
        songEngine.setBackingVolume(backingVolume);
        songEngine.setBackingMuted(backingMuted);
        songEngine.setBackingOffsetMs(backingOffsetMs);
        songEngine.setLoopConfig(loopEnabled, loopStartBar, loopEndBar);
        songEngine.setEnabledCategories(enabledCategories);
        songEngine.setWaitMode(waitMode);
        songEngine.play();
        set({ isPlaying: true });
      }
    },

    stopSong: () => {
      recordSongScoreIfMeaningful(get(), 5);
      songEngine.stop(true);
      set((s) => ({
        isPlaying: false,
        isWaiting: false,
        statsResetCounter: s.statsResetCounter + 1,
      }));
    },

    seekToSec: (sec) => {
      songEngine.seekToSec(sec);
    },

    seekToBar: (barNumber) => {
      const { song } = get();
      const target = song.bars[Math.max(0, Math.min(song.bars.length - 1, barNumber - 1))];
      if (target) {
        songEngine.seekToSec(target.startSec);
      }
    },

    setTempoRate: (rate) => {
      const clamped = Math.max(0.5, Math.min(1.5, Math.round(rate * 100) / 100));
      songEngine.setTempoRate(clamped);
      set({ tempoRate: clamped });
    },

    toggleMetronome: () => {
      const next = !get().metronomeEnabled;
      songEngine.setMetronomeEnabled(next);
      set({ metronomeEnabled: next });
    },

    setMetronomeVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      songEngine.setMetronomeVolume(clamped);
      set({ metronomeVolume: clamped });
    },

    toggleGuideSound: () => {
      const next = !get().guideSoundEnabled;
      songEngine.setGuideSoundEnabled(next);
      set({ guideSoundEnabled: next });
    },

    toggleCountIn: () => {
      const next = !get().countInEnabled;
      songEngine.setCountInEnabled(next);
      set({ countInEnabled: next });
    },

    setLatencyOffsetMs: (ms) => {
      const clamped = Math.max(-100, Math.min(100, Math.round(ms)));
      songEngine.setLatencyOffsetMs(clamped);
      set({ latencyOffsetMs: clamped });
    },

    setBackingVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      songEngine.setBackingVolume(clamped);
      set({ backingVolume: clamped });
    },

    toggleBackingMuted: () => {
      const next = !get().backingMuted;
      songEngine.setBackingMuted(next);
      set({ backingMuted: next });
    },

    setBackingOffsetMs: (ms) => {
      const clamped = Math.max(-500, Math.min(500, Math.round(ms)));
      songEngine.setBackingOffsetMs(clamped);
      set({ backingOffsetMs: clamped });
    },

    toggleLoopEnabled: () => {
      const { loopEnabled, loopStartBar, loopEndBar } = get();
      const next = !loopEnabled;
      songEngine.setLoopConfig(next, loopStartBar, loopEndBar);
      set({ loopEnabled: next });
    },

    setLoopStartBar: (bar) => {
      const { song, loopEnabled, loopEndBar } = get();
      const maxBar = Math.max(1, song.bars.length);
      const start = Math.max(1, Math.min(maxBar, Math.round(bar)));
      const end = Math.max(start, loopEndBar);
      songEngine.setLoopConfig(loopEnabled, start, end);
      set({ loopStartBar: start, loopEndBar: end });
    },

    setLoopEndBar: (bar) => {
      const { song, loopEnabled, loopStartBar } = get();
      const maxBar = Math.max(1, song.bars.length);
      const end = Math.max(1, Math.min(maxBar, Math.round(bar)));
      const start = Math.min(loopStartBar, end);
      songEngine.setLoopConfig(loopEnabled, start, end);
      set({ loopStartBar: start, loopEndBar: end });
    },

    setLoopFromCurrentBar: (which) => {
      const snap = songEngine.getTransportSnapshot();
      if (which === 'start') {
        get().setLoopStartBar(snap.currentBar);
      } else {
        get().setLoopEndBar(snap.currentBar);
      }
    },

    toggleCategory: (category) => {
      const current = get().enabledCategories;
      const exists = current.includes(category);
      if (exists && current.length <= 1) return;
      const next = exists ? current.filter((c) => c !== category) : [...current, category];
      songEngine.setEnabledCategories(next);
      set({ enabledCategories: next });
    },

    enableAllCategories: () => {
      const next = [...ALL_CATEGORIES];
      songEngine.setEnabledCategories(next);
      set({ enabledCategories: next });
    },

    toggleWaitMode: () => {
      const next = !get().waitMode;
      songEngine.setWaitMode(next);
      set({ waitMode: next });
    },

    resetSongStats: () => {
      songEngine.resetStats();
      set((s) => ({ statsResetCounter: s.statsResetCounter + 1 }));
    },

    clearLoadError: () => set({ loadError: null }),
    clearSongNotice: () => set({ songNotice: null }),
  };
});
