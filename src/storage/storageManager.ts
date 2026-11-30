import type { PadPreset, StorageMode } from '../types/drum';
import {
  idbDelete,
  idbDeleteSample,
  idbGet,
  idbGetAllSamples,
  idbSaveSample,
  idbSet,
  type StoredSampleRecord,
} from './indexedDb';

const KEY_DIR_HANDLE = 'fs_root_directory_handle';
const KEY_CUSTOM_PRESETS = 'custom_presets_v1';

interface PermissionCapableHandle extends FileSystemDirectoryHandle {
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
  pads: Record<string, string>; // padIndex -> filename inside kits/custom/
}

export interface StorageStatus {
  supported: boolean;
  mode: StorageMode;
  folderName: string | null;
}

/**
 * Unified storage manager using File System Access API with seamless IndexedDB fallback.
 * Local folder schema (blueprint section 5):
 *   <root>/
 *     ├── songs/
 *     ├── kits/
 *     │   └── custom/ (kit.json + pad WAV/MP3 files)
 *     ├── presets.json
 *     └── history.json
 */
class StorageManager {
  private dirHandle: PermissionCapableHandle | null = null;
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

  /**
   * Checks IndexedDB for a previously remembered directory handle on startup.
   */
  public async init(): Promise<StorageStatus> {
    if (!this.isFileSystemSupported()) {
      this.mode = 'indexeddb-fallback';
      return this.getStatus();
    }

    try {
      const savedHandle = await idbGet<PermissionCapableHandle>(KEY_DIR_HANDLE);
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

  /**
   * Opens the native macOS folder picker and initializes the workspace folder.
   */
  public async pickLocalFolder(): Promise<StorageStatus> {
    const picker = (window as WindowWithFsApi).showDirectoryPicker;
    if (!picker) {
      throw new Error('File System Access API はこのブラウザでは利用できません。');
    }

    const handle = (await picker({
      id: 'finger-drum-workspace',
      mode: 'readwrite',
      startIn: 'documents',
    })) as PermissionCapableHandle;

    await this.ensureDirectoryStructure(handle);
    this.dirHandle = handle;
    this.mode = 'fs-connected';
    await idbSet(KEY_DIR_HANDLE, handle);

    return this.getStatus();
  }

  /**
   * Re-requests permission on the remembered directory handle (must be called from a user gesture).
   */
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

  /**
   * Disconnects the local folder and reverts to IndexedDB fallback mode.
   */
  public async disconnectFolder(): Promise<StorageStatus> {
    this.dirHandle = null;
    this.mode = 'indexeddb-fallback';
    await idbDelete(KEY_DIR_HANDLE);
    return this.getStatus();
  }

  private async ensureDirectoryStructure(root: FileSystemDirectoryHandle): Promise<void> {
    await root.getDirectoryHandle('songs', { create: true });
    await root.getDirectoryHandle('kits', { create: true });

    // Create presets.json if absent
    try {
      await root.getFileHandle('presets.json', { create: false });
    } catch {
      await this.writeJsonFile(root, 'presets.json', { version: 1, presets: [] });
    }

    // Create history.json if absent
    try {
      await root.getFileHandle('history.json', { create: false });
    } catch {
      await this.writeJsonFile(root, 'history.json', { version: 1, records: [] });
    }
  }

  // ---------------------------------------------------------------------------
  // PRESETS PERSISTENCE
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
    // Always keep IndexedDB backup in sync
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
  // CUSTOM DRUM SAMPLES (WAV / MP3) PERSISTENCE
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

        const fileHandle = await customDir.getFileHandle(storedName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(safeCopy);
        await writable.close();

        const manifest = await this.readKitManifest(customDir);
        manifest.pads[String(padIndex)] = storedName;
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
        const manifest = await this.readKitManifest(customDir);
        const storedName = manifest.pads[String(padIndex)];
        if (storedName) {
          try {
            await customDir.removeEntry(storedName);
          } catch {
            // File already removed
          }
          delete manifest.pads[String(padIndex)];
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
        const kitsDir = await this.dirHandle.getDirectoryHandle('kits', { create: false });
        const customDir = await kitsDir.getDirectoryHandle('custom', { create: false });
        const manifest = await this.readKitManifest(customDir);
        const records: StoredSampleRecord[] = [];

        for (const [padKey, storedName] of Object.entries(manifest.pads)) {
          const padIndex = Number(padKey);
          if (Number.isNaN(padIndex)) continue;
          try {
            const fh = await customDir.getFileHandle(storedName, { create: false });
            const file = await fh.getFile();
            const buffer = await file.arrayBuffer();
            records.push({
              padIndex,
              fileName: file.name,
              mimeType: file.type || 'audio/wav',
              data: buffer,
            });
          } catch {
            // Skip missing file
          }
        }

        if (records.length > 0) {
          return records;
        }
      } catch {
        // Fallback to IndexedDB
      }
    }

    return idbGetAllSamples();
  }

  private async readKitManifest(customDir: FileSystemDirectoryHandle): Promise<KitManifest> {
    try {
      const data = await this.readJsonFile<KitManifest>(customDir, 'kit.json');
      if (data && data.pads) {
        return data;
      }
    } catch {
      // Create fresh manifest
    }
    return { version: 1, pads: {} };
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
}

export const storageManager = new StorageManager();
