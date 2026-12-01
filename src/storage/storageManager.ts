import type { PadPreset, StorageMode } from '../types/drum';
import type {
  LibraryKitEntry,
  LibrarySongEntry,
  PracticeHistoryRecord,
  SongMetaJson,
} from '../types/library';
import {
  idbClearAllSamples,
  idbDelete,
  idbDeleteKit,
  idbDeleteSample,
  idbDeleteSong,
  idbGet,
  idbGetAllKits,
  idbGetAllSamples,
  idbGetAllSongs,
  idbGetKit,
  idbGetSong,
  idbSaveKit,
  idbSaveSample,
  idbSaveSong,
  idbSet,
  type StoredSampleRecord,
} from './indexedDb';

const KEY_DIR_HANDLE = 'fs_root_directory_handle';
const KEY_CUSTOM_PRESETS = 'custom_presets_v1';
const KEY_HISTORY_RECORDS = 'practice_history_v1';

interface IterableDirectoryHandle extends FileSystemDirectoryHandle {
  entries?: () => AsyncIterableIterator<[string, FileSystemHandle]>;
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface WindowWithFsApi extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'documents' | 'desktop' | 'music' | 'downloads';
  }) => Promise<FileSystemDirectoryHandle>;
}

interface KitManifest {
  version: 1;
  name?: string;
  updatedAt?: string;
  pads: Record<string, string>; // padIndex -> filename inside kits/<kitId>/
}

export interface StorageStatus {
  supported: boolean;
  mode: StorageMode;
  folderName: string | null;
}

export interface LoadedLibrarySongData {
  midiBuffer: ArrayBuffer;
  midiFileName: string;
  backingFile?: File;
  meta?: SongMetaJson;
}

function slugifyName(input: string, fallbackPrefix: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf_-]/g, '')
    .slice(0, 48);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function isMidiFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.mid') || lower.endsWith('.midi');
}

function isAudioFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.mp3') ||
    lower.endsWith('.wav') ||
    lower.endsWith('.m4a') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.flac')
  );
}

/**
 * Unified storage manager using File System Access API with seamless IndexedDB fallback.
 * Local folder schema (blueprint section 5):
 *   <root>/
 *     ├── songs/
 *     │   └── <song-slug>/ (chart.mid, backing.mp3/.wav, meta.json)
 *     ├── kits/
 *     │   └── <kit-id>/ (kit.json + pad WAV/MP3 files)
 *     ├── presets.json
 *     └── history.json
 */
class StorageManager {
  private dirHandle: IterableDirectoryHandle | null = null;
  private mode: StorageMode = 'indexeddb-fallback';

  public isFileSystemSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof (window as WindowWithFsApi).showDirectoryPicker === 'function'
    );
  }

  public getStatus(): StorageStatus {
    return {
      supported: this.isFileSystemSupported(),
      mode: this.mode,
      folderName: this.dirHandle?.name ?? null,
    };
  }

  public async init(): Promise<StorageStatus> {
    if (!this.isFileSystemSupported()) {
      this.mode = 'indexeddb-fallback';
      return this.getStatus();
    }

    try {
      const savedHandle = await idbGet<IterableDirectoryHandle>(KEY_DIR_HANDLE);
      if (savedHandle) {
        this.dirHandle = savedHandle;
        const perm = savedHandle.queryPermission
          ? await savedHandle.queryPermission({ mode: 'readwrite' })
          : 'prompt';
        if (perm === 'granted') {
          await this.ensureDirectoryStructure(savedHandle);
          this.mode = 'fs-connected';
        } else {
          this.mode = 'fs-reconnectable';
        }
      } else {
        this.mode = 'indexeddb-fallback';
      }
    } catch {
      this.dirHandle = null;
      this.mode = 'indexeddb-fallback';
    }

    return this.getStatus();
  }

  public async pickLocalFolder(): Promise<StorageStatus> {
    const picker = (window as WindowWithFsApi).showDirectoryPicker;
    if (!picker) {
      throw new Error('File System Access API はこのブラウザでは利用できません。');
    }

    const handle = (await picker({
      id: 'finger-drum-workspace',
      mode: 'readwrite',
      startIn: 'documents',
    })) as IterableDirectoryHandle;

    await this.ensureDirectoryStructure(handle);
    this.dirHandle = handle;
    this.mode = 'fs-connected';
    await idbSet(KEY_DIR_HANDLE, handle);

    return this.getStatus();
  }

  public async reconnectRememberedFolder(): Promise<StorageStatus> {
    if (!this.dirHandle) {
      return this.pickLocalFolder();
    }

    const perm = this.dirHandle.requestPermission
      ? await this.dirHandle.requestPermission({ mode: 'readwrite' })
      : 'granted';

    if (perm === 'granted') {
      await this.ensureDirectoryStructure(this.dirHandle);
      this.mode = 'fs-connected';
    } else {
      this.mode = 'fs-reconnectable';
    }

    return this.getStatus();
  }

  public async disconnectFolder(): Promise<StorageStatus> {
    this.dirHandle = null;
    this.mode = 'indexeddb-fallback';
    await idbDelete(KEY_DIR_HANDLE);
    return this.getStatus();
  }

  private async ensureDirectoryStructure(root: FileSystemDirectoryHandle): Promise<void> {
    await root.getDirectoryHandle('songs', { create: true });
    await root.getDirectoryHandle('kits', { create: true });

    try {
      await root.getFileHandle('presets.json', { create: false });
    } catch {
      await this.writeJsonFile(root, 'presets.json', { version: 1, presets: [] });
    }

    try {
      await root.getFileHandle('history.json', { create: false });
    } catch {
      await this.writeJsonFile(root, 'history.json', { version: 1, records: [] });
    }
  }

  // ---------------------------------------------------------------------------
  // PRESETS PERSISTENCE (presets.json)
  // ---------------------------------------------------------------------------
  public async loadCustomPresets(): Promise<PadPreset[]> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const data = await this.readJsonFile<{ version?: number; presets?: PadPreset[] }>(
          this.dirHandle,
          'presets.json'
        );
        if (Array.isArray(data?.presets)) {
          return data.presets;
        }
      } catch {
        // Fallback to IndexedDB below
      }
    }

    const fallback = await idbGet<PadPreset[]>(KEY_CUSTOM_PRESETS);
    return Array.isArray(fallback) ? fallback : [];
  }

  public async saveCustomPresets(customPresets: PadPreset[]): Promise<void> {
    await idbSet(KEY_CUSTOM_PRESETS, customPresets);

    if (this.mode === 'fs-connected' && this.dirHandle) {
      await this.writeJsonFile(this.dirHandle, 'presets.json', {
        version: 1,
        updatedAt: new Date().toISOString(),
        presets: customPresets,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // PRACTICE & SONG HISTORY PERSISTENCE (history.json)
  // ---------------------------------------------------------------------------
  public async loadHistory(): Promise<PracticeHistoryRecord[]> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const data = await this.readJsonFile<{
          version?: number;
          records?: PracticeHistoryRecord[];
        }>(this.dirHandle, 'history.json');
        if (Array.isArray(data?.records)) {
          const sorted = [...data.records].sort(
            (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
          );
          await idbSet(KEY_HISTORY_RECORDS, sorted);
          return sorted;
        }
      } catch {
        // Fallback to IndexedDB
      }
    }

    const fallback = await idbGet<PracticeHistoryRecord[]>(KEY_HISTORY_RECORDS);
    if (!Array.isArray(fallback)) return [];
    return [...fallback].sort(
      (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    );
  }

  public async saveHistory(records: PracticeHistoryRecord[]): Promise<void> {
    const trimmed = records.slice(0, 1000);
    await idbSet(KEY_HISTORY_RECORDS, trimmed);

    if (this.mode === 'fs-connected' && this.dirHandle) {
      await this.writeJsonFile(this.dirHandle, 'history.json', {
        version: 1,
        updatedAt: new Date().toISOString(),
        records: trimmed,
      });
    }
  }

  public async appendHistoryRecord(
    record: PracticeHistoryRecord
  ): Promise<PracticeHistoryRecord[]> {
    const existing = await this.loadHistory();
    const next = [record, ...existing];
    await this.saveHistory(next);
    return next;
  }

  public async deleteHistoryRecord(id: string): Promise<PracticeHistoryRecord[]> {
    const existing = await this.loadHistory();
    const next = existing.filter((r) => r.id !== id);
    await this.saveHistory(next);
    return next;
  }

  public async clearHistory(): Promise<void> {
    await this.saveHistory([]);
  }

  // ---------------------------------------------------------------------------
  // SONG LIBRARY PERSISTENCE (songs/<slug>/ or IndexedDB)
  // ---------------------------------------------------------------------------
  public async listLibrarySongs(): Promise<LibrarySongEntry[]> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const songsDir = (await this.dirHandle.getDirectoryHandle('songs', {
          create: true,
        })) as IterableDirectoryHandle;
        const entries: LibrarySongEntry[] = [];

        if (songsDir.entries) {
          for await (const [name, handle] of songsDir.entries()) {
            if (handle.kind === 'directory') {
              const subDir = handle as IterableDirectoryHandle;
              const entry = await this.inspectSongFolder(name, subDir);
              if (entry) entries.push(entry);
            } else if (handle.kind === 'file' && isMidiFileName(name)) {
              const file = await (handle as FileSystemFileHandle).getFile();
              entries.push({
                slug: name,
                title: name.replace(/\.(mid|midi)$/i, ''),
                midiFileName: name,
                isStandaloneMidi: true,
                updatedAt: new Date(file.lastModified).toISOString(),
              });
            }
          }
        }

        return entries.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      } catch (err) {
        console.warn('Failed to scan local songs folder:', err);
      }
    }

    const stored = await idbGetAllSongs();
    return stored
      .map((rec) => ({
        slug: rec.slug,
        title: rec.meta.title,
        midiFileName: rec.meta.midiFileName,
        backingFileName: rec.meta.backingFileName,
        meta: rec.meta,
        updatedAt: rec.meta.updatedAt,
      }))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  private async inspectSongFolder(
    slug: string,
    subDir: IterableDirectoryHandle
  ): Promise<LibrarySongEntry | null> {
    let midiFileName: string | undefined;
    let backingFileName: string | undefined;
    let meta: SongMetaJson | undefined;
    let latestMs = 0;

    if (subDir.entries) {
      for await (const [name, handle] of subDir.entries()) {
        if (handle.kind !== 'file') continue;
        const fh = handle as FileSystemFileHandle;
        if (name.toLowerCase() === 'meta.json') {
          try {
            meta = await this.readJsonFile<SongMetaJson>(subDir, name);
          } catch {
            // Ignore malformed meta.json
          }
        } else if (isMidiFileName(name) && !midiFileName) {
          midiFileName = name;
          const file = await fh.getFile();
          latestMs = Math.max(latestMs, file.lastModified);
        } else if (isAudioFileName(name) && !backingFileName) {
          backingFileName = name;
          const file = await fh.getFile();
          latestMs = Math.max(latestMs, file.lastModified);
        }
      }
    }

    if (!midiFileName) return null;

    return {
      slug,
      title: meta?.title?.trim() || slug,
      midiFileName,
      backingFileName: meta?.backingFileName || backingFileName,
      meta,
      updatedAt: meta?.updatedAt || new Date(latestMs || Date.now()).toISOString(),
    };
  }

  public async saveLibrarySong(params: {
    title: string;
    midiFile: File;
    backingFile?: File;
    meta?: Partial<SongMetaJson>;
  }): Promise<LibrarySongEntry> {
    const cleanTitle = params.title.trim() || params.midiFile.name.replace(/\.(mid|midi)$/i, '');
    const slug = slugifyName(cleanTitle, 'song');
    const nowIso = new Date().toISOString();

    const midiBuffer = await params.midiFile.arrayBuffer();
    const backingBuffer = params.backingFile ? await params.backingFile.arrayBuffer() : undefined;

    const backingExt = params.backingFile?.name.match(/\.[a-zA-Z0-9]+$/)?.[0]?.toLowerCase() || '.mp3';
    const storedBackingName = params.backingFile ? `backing${backingExt}` : undefined;

    const meta: SongMetaJson = {
      version: 1,
      title: cleanTitle,
      midiFileName: 'chart.mid',
      backingFileName: storedBackingName,
      ...params.meta,
      updatedAt: nowIso,
    };

    if (this.mode === 'fs-connected' && this.dirHandle) {
      const songsDir = await this.dirHandle.getDirectoryHandle('songs', { create: true });
      const songSubDir = await songsDir.getDirectoryHandle(slug, { create: true });

      await this.writeBinaryFile(songSubDir, 'chart.mid', midiBuffer);
      if (storedBackingName && backingBuffer) {
        await this.writeBinaryFile(songSubDir, storedBackingName, backingBuffer);
      }
      await this.writeJsonFile(songSubDir, 'meta.json', meta);
    } else {
      await idbSaveSong({
        slug,
        meta,
        midiData: midiBuffer.slice(0),
        backingData: backingBuffer?.slice(0),
        backingMimeType: params.backingFile?.type || 'audio/mpeg',
      });
    }

    return {
      slug,
      title: meta.title,
      midiFileName: meta.midiFileName,
      backingFileName: meta.backingFileName,
      meta,
      updatedAt: nowIso,
    };
  }

  public async loadLibrarySongFiles(entry: LibrarySongEntry): Promise<LoadedLibrarySongData> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      const songsDir = await this.dirHandle.getDirectoryHandle('songs', { create: false });
      if (entry.isStandaloneMidi) {
        const fh = await songsDir.getFileHandle(entry.midiFileName, { create: false });
        const file = await fh.getFile();
        return {
          midiBuffer: await file.arrayBuffer(),
          midiFileName: file.name,
        };
      }

      const subDir = await songsDir.getDirectoryHandle(entry.slug, { create: false });
      const midiFh = await subDir.getFileHandle(entry.midiFileName, { create: false });
      const midiFile = await midiFh.getFile();
      const midiBuffer = await midiFile.arrayBuffer();

      let backingFile: File | undefined;
      if (entry.backingFileName) {
        try {
          const backingFh = await subDir.getFileHandle(entry.backingFileName, { create: false });
          backingFile = await backingFh.getFile();
        } catch {
          // Backing file missing; proceed with MIDI only
        }
      }

      let meta = entry.meta;
      if (!meta) {
        try {
          meta = await this.readJsonFile<SongMetaJson>(subDir, 'meta.json');
        } catch {
          // No meta.json
        }
      }

      return {
        midiBuffer,
        midiFileName: midiFile.name,
        backingFile,
        meta,
      };
    }

    const stored = await idbGetSong(entry.slug);
    if (!stored) {
      throw new Error(`ライブラリ曲「${entry.title}」が見つかりませんでした。`);
    }

    let backingFile: File | undefined;
    if (stored.backingData && stored.meta.backingFileName) {
      backingFile = new File([stored.backingData], stored.meta.backingFileName, {
        type: stored.backingMimeType || 'audio/mpeg',
      });
    }

    return {
      midiBuffer: stored.midiData.slice(0),
      midiFileName: stored.meta.midiFileName,
      backingFile,
      meta: stored.meta,
    };
  }

  public async updateLibrarySongMeta(
    slug: string,
    patch: Partial<SongMetaJson>
  ): Promise<SongMetaJson | null> {
    const nowIso = new Date().toISOString();

    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const songsDir = await this.dirHandle.getDirectoryHandle('songs', { create: false });
        const subDir = await songsDir.getDirectoryHandle(slug, { create: false });
        let existing: SongMetaJson;
        try {
          existing = await this.readJsonFile<SongMetaJson>(subDir, 'meta.json');
        } catch {
          existing = {
            version: 1,
            title: slug,
            midiFileName: 'chart.mid',
            updatedAt: nowIso,
          };
        }
        const merged: SongMetaJson = { ...existing, ...patch, version: 1, updatedAt: nowIso };
        await this.writeJsonFile(subDir, 'meta.json', merged);
        return merged;
      } catch {
        return null;
      }
    }

    const stored = await idbGetSong(slug);
    if (!stored) return null;
    const merged: SongMetaJson = { ...stored.meta, ...patch, version: 1, updatedAt: nowIso };
    await idbSaveSong({ ...stored, meta: merged });
    return merged;
  }

  public async deleteLibrarySong(entry: LibrarySongEntry): Promise<void> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      const songsDir = await this.dirHandle.getDirectoryHandle('songs', { create: false });
      await songsDir.removeEntry(entry.slug, { recursive: !entry.isStandaloneMidi });
      return;
    }

    await idbDeleteSong(entry.slug);
  }

  // ---------------------------------------------------------------------------
  // CUSTOM DRUM SAMPLES & NAMED KITS (kits/<kitId>/ + IndexedDB)
  // ---------------------------------------------------------------------------
  public async saveCustomSample(
    padIndex: number,
    fileName: string,
    mimeType: string,
    data: ArrayBuffer
  ): Promise<void> {
    const safeCopy = data.slice(0);
    await idbSaveSample({
      padIndex,
      fileName,
      mimeType,
      data: safeCopy,
    });

    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const kitsDir = await this.dirHandle.getDirectoryHandle('kits', { create: true });
        const customDir = await kitsDir.getDirectoryHandle('custom', { create: true });

        const extMatch = fileName.match(/\.[a-zA-Z0-9]+$/);
        const ext = extMatch ? extMatch[0].toLowerCase() : '.wav';
        const storedName = `pad-${String(padIndex + 1).padStart(2, '0')}${ext}`;

        await this.writeBinaryFile(customDir, storedName, safeCopy);

        const manifest = await this.readKitManifest(customDir, 'Active Custom Kit');
        manifest.pads[String(padIndex)] = storedName;
        manifest.updatedAt = new Date().toISOString();
        await this.writeJsonFile(customDir, 'kit.json', manifest);
      } catch (err) {
        console.warn('Failed to write custom sample to local folder:', err);
      }
    }
  }

  public async deleteCustomSample(padIndex: number): Promise<void> {
    await idbDeleteSample(padIndex);

    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const kitsDir = await this.dirHandle.getDirectoryHandle('kits', { create: false });
        const customDir = await kitsDir.getDirectoryHandle('custom', { create: false });
        const manifest = await this.readKitManifest(customDir, 'Active Custom Kit');
        const storedName = manifest.pads[String(padIndex)];
        if (storedName) {
          try {
            await customDir.removeEntry(storedName);
          } catch {
            // File already removed
          }
          delete manifest.pads[String(padIndex)];
          manifest.updatedAt = new Date().toISOString();
          await this.writeJsonFile(customDir, 'kit.json', manifest);
        }
      } catch {
        // Directory may not exist yet
      }
    }
  }

  public async loadAllCustomSamples(): Promise<StoredSampleRecord[]> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const samples = await this.loadSamplesFromKitDir('custom');
        if (samples.length > 0) return samples;
      } catch {
        // Fallback to IndexedDB
      }
    }

    return idbGetAllSamples();
  }

  public async listLibraryKits(): Promise<LibraryKitEntry[]> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      try {
        const kitsDir = (await this.dirHandle.getDirectoryHandle('kits', {
          create: true,
        })) as IterableDirectoryHandle;
        const kits: LibraryKitEntry[] = [];

        if (kitsDir.entries) {
          for await (const [dirName, handle] of kitsDir.entries()) {
            if (handle.kind !== 'directory') continue;
            const subDir = handle as FileSystemDirectoryHandle;
            const manifest = await this.readKitManifest(subDir, dirName);
            const padCount = Object.keys(manifest.pads).length;
            if (padCount === 0 && dirName === 'custom') continue;
            kits.push({
              id: dirName,
              name: manifest.name || (dirName === 'custom' ? 'Active Custom Kit' : dirName),
              padCount,
              updatedAt: manifest.updatedAt || new Date().toISOString(),
            });
          }
        }

        return kits.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      } catch (err) {
        console.warn('Failed to list local kits:', err);
      }
    }

    const stored = await idbGetAllKits();
    return stored
      .map((k) => ({
        id: k.id,
        name: k.name,
        padCount: k.samples.length,
        updatedAt: k.updatedAt,
      }))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public async saveNamedKit(name: string): Promise<LibraryKitEntry> {
    const cleanName = name.trim() || `Custom Kit ${new Date().toLocaleDateString()}`;
    const kitId = slugifyName(cleanName, 'kit');
    const nowIso = new Date().toISOString();
    const currentSamples = await this.loadAllCustomSamples();

    if (currentSamples.length === 0) {
      throw new Error('保存するカスタム音源（WAV/MP3）がパッドに割り当てられていません。');
    }

    if (this.mode === 'fs-connected' && this.dirHandle) {
      const kitsDir = await this.dirHandle.getDirectoryHandle('kits', { create: true });
      const kitSubDir = await kitsDir.getDirectoryHandle(kitId, { create: true });

      const manifest: KitManifest = {
        version: 1,
        name: cleanName,
        updatedAt: nowIso,
        pads: {},
      };

      for (const sample of currentSamples) {
        const ext = sample.fileName.match(/\.[a-zA-Z0-9]+$/)?.[0]?.toLowerCase() || '.wav';
        const storedName = `pad-${String(sample.padIndex + 1).padStart(2, '0')}${ext}`;
        await this.writeBinaryFile(kitSubDir, storedName, sample.data);
        manifest.pads[String(sample.padIndex)] = storedName;
      }

      await this.writeJsonFile(kitSubDir, 'kit.json', manifest);
    } else {
      await idbSaveKit({
        id: kitId,
        name: cleanName,
        updatedAt: nowIso,
        samples: currentSamples.map((s) => ({ ...s, data: s.data.slice(0) })),
      });
    }

    return {
      id: kitId,
      name: cleanName,
      padCount: currentSamples.length,
      updatedAt: nowIso,
    };
  }

  public async loadNamedKitSamples(kitId: string): Promise<StoredSampleRecord[]> {
    let samples: StoredSampleRecord[] = [];

    if (this.mode === 'fs-connected' && this.dirHandle) {
      samples = await this.loadSamplesFromKitDir(kitId);
    } else {
      const stored = await idbGetKit(kitId);
      if (stored) {
        samples = stored.samples.map((s) => ({ ...s, data: s.data.slice(0) }));
      }
    }

    // Sync loaded kit samples into active IndexedDB sample slot
    await idbClearAllSamples();
    for (const s of samples) {
      await idbSaveSample({ ...s, data: s.data.slice(0) });
    }

    return samples;
  }

  public async deleteNamedKit(kitId: string): Promise<void> {
    if (this.mode === 'fs-connected' && this.dirHandle) {
      const kitsDir = await this.dirHandle.getDirectoryHandle('kits', { create: false });
      await kitsDir.removeEntry(kitId, { recursive: true });
      return;
    }

    await idbDeleteKit(kitId);
  }

  private async loadSamplesFromKitDir(kitId: string): Promise<StoredSampleRecord[]> {
    if (!this.dirHandle) return [];
    const kitsDir = await this.dirHandle.getDirectoryHandle('kits', { create: false });
    const kitSubDir = await kitsDir.getDirectoryHandle(kitId, { create: false });
    const manifest = await this.readKitManifest(kitSubDir, kitId);
    const records: StoredSampleRecord[] = [];

    for (const [padKey, storedName] of Object.entries(manifest.pads)) {
      const padIndex = Number(padKey);
      if (Number.isNaN(padIndex)) continue;
      try {
        const fh = await kitSubDir.getFileHandle(storedName, { create: false });
        const file = await fh.getFile();
        records.push({
          padIndex,
          fileName: file.name,
          mimeType: file.type || 'audio/wav',
          data: await file.arrayBuffer(),
        });
      } catch {
        // Skip missing file
      }
    }

    return records;
  }

  private async readKitManifest(
    dir: FileSystemDirectoryHandle,
    fallbackName: string
  ): Promise<KitManifest> {
    try {
      const data = await this.readJsonFile<KitManifest>(dir, 'kit.json');
      if (data && data.pads) {
        return data;
      }
    } catch {
      // Fresh manifest
    }
    return { version: 1, name: fallbackName, pads: {} };
  }

  private async readJsonFile<T>(dir: FileSystemDirectoryHandle, fileName: string): Promise<T> {
    const fileHandle = await dir.getFileHandle(fileName, { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    return JSON.parse(text) as T;
  }

  private async writeJsonFile(
    dir: FileSystemDirectoryHandle,
    fileName: string,
    content: unknown
  ): Promise<void> {
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(content, null, 2));
    await writable.close();
  }

  private async writeBinaryFile(
    dir: FileSystemDirectoryHandle,
    fileName: string,
    data: ArrayBuffer
  ): Promise<void> {
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(data.slice(0));
    await writable.close();
  }
}

export const storageManager = new StorageManager();
