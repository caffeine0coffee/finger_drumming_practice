import type { SongMetaJson } from '../types/library';

const DB_NAME = 'finger_drum_studio_db';
const DB_VERSION = 2;
const STORE_KV = 'kv';
const STORE_SAMPLES = 'samples';
const STORE_SONGS = 'songs';
const STORE_KITS = 'kits';

export interface StoredSampleRecord {
  padIndex: number;
  fileName: string;
  mimeType: string;
  data: ArrayBuffer;
}

export interface StoredSongRecord {
  slug: string;
  meta: SongMetaJson;
  midiData: ArrayBuffer;
  backingData?: ArrayBuffer;
  backingMimeType?: string;
}

export interface StoredKitRecord {
  id: string;
  name: string;
  updatedAt: string;
  samples: StoredSampleRecord[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_SAMPLES)) {
        db.createObjectStore(STORE_SAMPLES, { keyPath: 'padIndex' });
      }
      if (!db.objectStoreNames.contains(STORE_SONGS)) {
        db.createObjectStore(STORE_SONGS, { keyPath: 'slug' });
      }
      if (!db.objectStoreNames.contains(STORE_KITS)) {
        db.createObjectStore(STORE_KITS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readonly');
    const req = tx.objectStore(STORE_KV).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbSaveSample(record: StoredSampleRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_SAMPLES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetAllSamples(): Promise<StoredSampleRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SAMPLES, 'readonly');
    const req = tx.objectStore(STORE_SAMPLES).getAll();
    req.onsuccess = () => resolve((req.result as StoredSampleRecord[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteSample(padIndex: number): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_SAMPLES).delete(padIndex);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbClearAllSamples(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_SAMPLES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// -----------------------------------------------------------------------------
// SONGS STORE (IndexedDB fallback for `songs/`)
// -----------------------------------------------------------------------------
export async function idbSaveSong(record: StoredSongRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SONGS, 'readwrite');
    tx.objectStore(STORE_SONGS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetSong(slug: string): Promise<StoredSongRecord | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SONGS, 'readonly');
    const req = tx.objectStore(STORE_SONGS).get(slug);
    req.onsuccess = () => resolve(req.result as StoredSongRecord | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetAllSongs(): Promise<StoredSongRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SONGS, 'readonly');
    const req = tx.objectStore(STORE_SONGS).getAll();
    req.onsuccess = () => resolve((req.result as StoredSongRecord[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteSong(slug: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SONGS, 'readwrite');
    tx.objectStore(STORE_SONGS).delete(slug);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// -----------------------------------------------------------------------------
// NAMED KITS STORE (IndexedDB fallback for `kits/<kit-name>/`)
// -----------------------------------------------------------------------------
export async function idbSaveKit(record: StoredKitRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KITS, 'readwrite');
    tx.objectStore(STORE_KITS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetKit(id: string): Promise<StoredKitRecord | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KITS, 'readonly');
    const req = tx.objectStore(STORE_KITS).get(id);
    req.onsuccess = () => resolve(req.result as StoredKitRecord | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetAllKits(): Promise<StoredKitRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KITS, 'readonly');
    const req = tx.objectStore(STORE_KITS).getAll();
    req.onsuccess = () => resolve((req.result as StoredKitRecord[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteKit(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KITS, 'readwrite');
    tx.objectStore(STORE_KITS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
