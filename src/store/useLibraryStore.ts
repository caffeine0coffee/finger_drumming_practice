import { create } from 'zustand';
import { drumEngine } from '../audio/drumEngine';
import { storageManager } from '../storage/storageManager';
import { useAppStore } from './useAppStore';
import type {
  LibraryKitEntry,
  LibrarySongEntry,
  PracticeHistoryRecord,
  SongMetaJson,
} from '../types/library';

interface LibraryState {
  history: PracticeHistoryRecord[];
  songs: LibrarySongEntry[];
  kits: LibraryKitEntry[];
  isLoading: boolean;
  notice: string | null;

  refreshAll: () => Promise<void>;
  recordSession: (record: PracticeHistoryRecord) => Promise<void>;
  deleteHistory: (id: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;
  exportHistoryJson: () => void;

  addSongToLibrary: (params: {
    title: string;
    midiFile: File;
    backingFile?: File;
    meta?: Partial<SongMetaJson>;
  }) => Promise<LibrarySongEntry>;
  updateSongMeta: (slug: string, patch: Partial<SongMetaJson>) => Promise<void>;
  deleteSongFromLibrary: (entry: LibrarySongEntry) => Promise<void>;

  saveCurrentKitAs: (name: string) => Promise<void>;
  applyNamedKit: (kitId: string) => Promise<void>;
  deleteNamedKit: (kitId: string) => Promise<void>;

  clearNotice: () => void;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  history: [],
  songs: [],
  kits: [],
  isLoading: false,
  notice: null,

  refreshAll: async () => {
    set({ isLoading: true });
    try {
      const [history, songs, kits] = await Promise.all([
        storageManager.loadHistory(),
        storageManager.listLibrarySongs(),
        storageManager.listLibraryKits(),
      ]);
      set({ history, songs, kits, isLoading: false });
    } catch (err) {
      console.warn('Failed to refresh library:', err);
      set({ isLoading: false });
    }
  },

  recordSession: async (record) => {
    try {
      const updated = await storageManager.appendHistoryRecord(record);
      set({ history: updated });
    } catch (err) {
      console.warn('Failed to save practice history:', err);
    }
  },

  deleteHistory: async (id) => {
    const updated = await storageManager.deleteHistoryRecord(id);
    set({ history: updated, notice: '履歴を削除しました' });
  },

  clearAllHistory: async () => {
    await storageManager.clearHistory();
    set({ history: [], notice: 'すべての練習履歴をクリアしました' });
  },

  exportHistoryJson: () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      records: get().history,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finger-drum-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  addSongToLibrary: async (params) => {
    const entry = await storageManager.saveLibrarySong(params);
    const songs = await storageManager.listLibrarySongs();
    set({
      songs,
      notice: `「${entry.title}」をライブラリに保存しました`,
    });
    return entry;
  },

  updateSongMeta: async (slug, patch) => {
    const updated = await storageManager.updateLibrarySongMeta(slug, patch);
    if (updated) {
      const songs = await storageManager.listLibrarySongs();
      set({
        songs,
        notice: `「${updated.title}」の練習設定 (meta.json) を保存しました`,
      });
    }
  },

  deleteSongFromLibrary: async (entry) => {
    await storageManager.deleteLibrarySong(entry);
    const songs = await storageManager.listLibrarySongs();
    set({
      songs,
      notice: `「${entry.title}」をライブラリから削除しました`,
    });
  },

  saveCurrentKitAs: async (name) => {
    try {
      const entry = await storageManager.saveNamedKit(name);
      const kits = await storageManager.listLibraryKits();
      set({
        kits,
        notice: `カスタムキット「${entry.name}」(${entry.padCount}パッド) を保存しました`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'キットの保存に失敗しました';
      set({ notice: msg });
    }
  },

  applyNamedKit: async (kitId) => {
    const samples = await storageManager.loadNamedKitSamples(kitId);
    drumEngine.clearAllCustomSamples();
    const sampleNames: Record<number, string> = {};
    for (const rec of samples) {
      sampleNames[rec.padIndex] = rec.fileName;
      try {
        await drumEngine.loadCustomSample(rec.padIndex, rec.data);
      } catch {
        // Ignore decode failure if context not unlocked
      }
    }
    useAppStore.setState({ customSampleNames: sampleNames });
    set({ notice: `カスタムキットを適用しました (${samples.length}パッド)` });
  },

  deleteNamedKit: async (kitId) => {
    await storageManager.deleteNamedKit(kitId);
    const kits = await storageManager.listLibraryKits();
    set({ kits, notice: 'カスタムキットを削除しました' });
  },

  clearNotice: () => set({ notice: null }),
}));
