import { create } from 'zustand';
import { BUILT_IN_PRESETS } from '../constants/presets';
import { drumEngine } from '../audio/drumEngine';
import { midiManager } from '../midi/midiManager';
import { storageManager } from '../storage/storageManager';
import type {
  KitId,
  MidiDeviceInfo,
  PadMapping,
  PadPreset,
  StorageMode,
} from '../types/drum';

interface AppState {
  // Presets & Pad Mapping
  presets: PadPreset[];
  activePresetId: string;
  selectedPadIndex: number;
  midiLearnPadIndex: number | null;
  showKeyHints: boolean;
  showMidiNotes: boolean;

  // Audio Engine
  kit: KitId;
  volume: number;
  dawMute: boolean;
  customSampleNames: Record<number, string>;

  // MIDI State
  midiSupported: boolean;
  midiError: string | null;
  midiDevices: MidiDeviceInfo[];
  activeMidiDeviceId: string | null;

  // Storage State
  storageSupported: boolean;
  storageMode: StorageMode;
  storageFolderName: string | null;
  storageNotice: string | null;

  // Actions
  initializeApp: () => Promise<void>;
  selectPreset: (presetId: string) => void;
  selectPad: (padIndex: number) => void;
  setMidiLearnPad: (padIndex: number | null) => void;
  updatePadMapping: (padIndex: number, patch: Partial<Pick<PadMapping, 'midiNote' | 'soundId' | 'customLabel'>>) => void;
  saveCurrentAsNewPreset: (name: string) => Promise<void>;
  deleteCustomPreset: (presetId: string) => Promise<void>;
  toggleShowKeyHints: () => void;
  toggleShowMidiNotes: () => void;

  // Audio Actions
  setKit: (kit: KitId) => void;
  setVolume: (volume: number) => void;
  toggleDawMute: () => void;
  assignCustomSample: (padIndex: number, file: File) => Promise<void>;
  removeCustomSample: (padIndex: number) => Promise<void>;

  // MIDI Actions
  setMidiDevices: (devices: MidiDeviceInfo[], activeDeviceId: string | null) => void;
  selectMidiDevice: (deviceId: string | null) => void;

  // Storage Actions
  pickLocalFolder: () => Promise<void>;
  reconnectLocalFolder: () => Promise<void>;
  disconnectLocalFolder: () => Promise<void>;
  clearStorageNotice: () => void;
}

function getCustomPresets(presets: PadPreset[]): PadPreset[] {
  return presets.filter((p) => !p.builtIn);
}

export const useAppStore = create<AppState>((set, get) => ({
  presets: BUILT_IN_PRESETS,
  activePresetId: BUILT_IN_PRESETS[0].id,
  selectedPadIndex: 0,
  midiLearnPadIndex: null,
  showKeyHints: true,
  showMidiNotes: true,

  kit: 'acoustic',
  volume: 0.85,
  dawMute: false,
  customSampleNames: {},

  midiSupported: true,
  midiError: null,
  midiDevices: [],
  activeMidiDeviceId: null,

  storageSupported: false,
  storageMode: 'indexeddb-fallback',
  storageFolderName: null,
  storageNotice: null,

  initializeApp: async () => {
    // 1. Initialize Storage (File System Access API / IndexedDB)
    const status = await storageManager.init();
    const customPresets = await storageManager.loadCustomPresets();
    const mergedPresets = [...BUILT_IN_PRESETS, ...customPresets];

    // Load saved custom samples into memory (AudioBuffers will decode on load or first gesture)
    const savedSamples = await storageManager.loadAllCustomSamples();
    const sampleNames: Record<number, string> = {};
    for (const rec of savedSamples) {
      sampleNames[rec.padIndex] = rec.fileName;
      try {
        await drumEngine.loadCustomSample(rec.padIndex, rec.data);
      } catch {
        // Ignore decode failure before user interaction if browser blocks it
      }
    }

    set({
      storageSupported: status.supported,
      storageMode: status.mode,
      storageFolderName: status.folderName,
      presets: mergedPresets,
      customSampleNames: sampleNames,
    });

    // Load songs, kits, and practice history from active storage
    const { useLibraryStore } = await import('./useLibraryStore');
    void useLibraryStore.getState().refreshAll();

    // 2. Initialize Web MIDI
    midiManager.onDevicesChange((devices, activeDeviceId) => {
      get().setMidiDevices(devices, activeDeviceId);
    });
    const midiRes = await midiManager.init();
    set({
      midiSupported: midiRes.supported,
      midiError: midiRes.error ?? null,
    });
  },

  selectPreset: (presetId) => {
    set({ activePresetId: presetId, midiLearnPadIndex: null });
  },

  selectPad: (padIndex) => {
    set({ selectedPadIndex: padIndex });
  },

  setMidiLearnPad: (padIndex) => {
    set({ midiLearnPadIndex: padIndex });
  },

  updatePadMapping: (padIndex, patch) => {
    const { presets, activePresetId } = get();
    const active = presets.find((p) => p.id === activePresetId);
    if (!active) return;

    // If editing a built-in preset, automatically clone into an editable custom copy
    if (active.builtIn) {
      const customId = `custom-${Date.now()}`;
      const cloned: PadPreset = {
        id: customId,
        name: `${active.name} (Custom)`,
        description: 'カスタマイズ済みパッド配列',
        builtIn: false,
        pads: active.pads.map((pad) =>
          pad.padIndex === padIndex ? { ...pad, ...patch } : { ...pad }
        ),
      };
      const nextPresets = [...presets, cloned];
      set({ presets: nextPresets, activePresetId: customId });
      void storageManager.saveCustomPresets(getCustomPresets(nextPresets));
      return;
    }

    const nextPresets = presets.map((preset) => {
      if (preset.id !== activePresetId) return preset;
      return {
        ...preset,
        pads: preset.pads.map((pad) =>
          pad.padIndex === padIndex ? { ...pad, ...patch } : pad
        ),
      };
    });

    set({ presets: nextPresets });
    void storageManager.saveCustomPresets(getCustomPresets(nextPresets));
  },

  saveCurrentAsNewPreset: async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const { presets, activePresetId } = get();
    const current = presets.find((p) => p.id === activePresetId) ?? presets[0];

    const newPreset: PadPreset = {
      id: `custom-${Date.now()}`,
      name: trimmed,
      description: 'ユーザー作成プリセット',
      builtIn: false,
      pads: current.pads.map((p) => ({ ...p })),
    };

    const nextPresets = [...presets, newPreset];
    set({ presets: nextPresets, activePresetId: newPreset.id });
    await storageManager.saveCustomPresets(getCustomPresets(nextPresets));
  },

  deleteCustomPreset: async (presetId) => {
    const { presets, activePresetId } = get();
    const target = presets.find((p) => p.id === presetId);
    if (!target || target.builtIn) return;

    const nextPresets = presets.filter((p) => p.id !== presetId);
    const nextActiveId = activePresetId === presetId ? BUILT_IN_PRESETS[0].id : activePresetId;

    set({ presets: nextPresets, activePresetId: nextActiveId });
    await storageManager.saveCustomPresets(getCustomPresets(nextPresets));
  },

  toggleShowKeyHints: () => set((s) => ({ showKeyHints: !s.showKeyHints })),
  toggleShowMidiNotes: () => set((s) => ({ showMidiNotes: !s.showMidiNotes })),

  setKit: (kit) => {
    drumEngine.setKit(kit);
    set({ kit });
  },

  setVolume: (volume) => {
    drumEngine.setVolume(volume);
    set({ volume });
  },

  toggleDawMute: () => {
    const next = !get().dawMute;
    drumEngine.setMuted(next);
    set({ dawMute: next });
  },

  assignCustomSample: async (padIndex, file) => {
    const arrayBuffer = await file.arrayBuffer();
    await drumEngine.loadCustomSample(padIndex, arrayBuffer);
    await storageManager.saveCustomSample(padIndex, file.name, file.type || 'audio/wav', arrayBuffer);
    set((s) => ({
      customSampleNames: {
        ...s.customSampleNames,
        [padIndex]: file.name,
      },
    }));
  },

  removeCustomSample: async (padIndex) => {
    drumEngine.clearCustomSample(padIndex);
    await storageManager.deleteCustomSample(padIndex);
    set((s) => {
      const next = { ...s.customSampleNames };
      delete next[padIndex];
      return { customSampleNames: next };
    });
  },

  setMidiDevices: (devices, activeDeviceId) => {
    set({ midiDevices: devices, activeMidiDeviceId: activeDeviceId });
  },

  selectMidiDevice: (deviceId) => {
    midiManager.selectDevice(deviceId);
    set({ activeMidiDeviceId: deviceId });
  },

  pickLocalFolder: async () => {
    try {
      const status = await storageManager.pickLocalFolder();
      const customPresets = await storageManager.loadCustomPresets();
      const savedSamples = await storageManager.loadAllCustomSamples();

      drumEngine.clearAllCustomSamples();
      const sampleNames: Record<number, string> = {};
      for (const rec of savedSamples) {
        sampleNames[rec.padIndex] = rec.fileName;
        try {
          await drumEngine.loadCustomSample(rec.padIndex, rec.data);
        } catch {
          // Ignore decode errors
        }
      }

      set({
        storageMode: status.mode,
        storageFolderName: status.folderName,
        presets: [...BUILT_IN_PRESETS, ...customPresets],
        customSampleNames: sampleNames,
        storageNotice: `ローカルフォルダ「${status.folderName}」を接続しました`,
      });
      const { useLibraryStore } = await import('./useLibraryStore');
      void useLibraryStore.getState().refreshAll();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'フォルダ選択に失敗しました';
      set({ storageNotice: msg });
    }
  },

  reconnectLocalFolder: async () => {
    try {
      const status = await storageManager.reconnectRememberedFolder();
      if (status.mode === 'fs-connected') {
        const customPresets = await storageManager.loadCustomPresets();
        const savedSamples = await storageManager.loadAllCustomSamples();

        drumEngine.clearAllCustomSamples();
        const sampleNames: Record<number, string> = {};
        for (const rec of savedSamples) {
          sampleNames[rec.padIndex] = rec.fileName;
          try {
            await drumEngine.loadCustomSample(rec.padIndex, rec.data);
          } catch {
            // Ignore decode errors
          }
        }

        set({
          storageMode: status.mode,
          storageFolderName: status.folderName,
          presets: [...BUILT_IN_PRESETS, ...customPresets],
          customSampleNames: sampleNames,
          storageNotice: `「${status.folderName}」に再接続しました`,
        });
        const { useLibraryStore } = await import('./useLibraryStore');
        void useLibraryStore.getState().refreshAll();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '再接続に失敗しました';
      set({ storageNotice: msg });
    }
  },

  disconnectLocalFolder: async () => {
    const status = await storageManager.disconnectFolder();
    set({
      storageMode: status.mode,
      storageFolderName: status.folderName,
      storageNotice: 'ローカルフォルダ連携を解除し、ブラウザ保存モードに切り替えました',
    });
    const { useLibraryStore } = await import('./useLibraryStore');
    void useLibraryStore.getState().refreshAll();
  },

  clearStorageNotice: () => set({ storageNotice: null }),
}));

export function getActivePreset(state: Pick<AppState, 'presets' | 'activePresetId'>): PadPreset {
  return state.presets.find((p) => p.id === state.activePresetId) ?? state.presets[0];
}
