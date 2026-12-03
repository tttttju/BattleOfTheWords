import type { AudioSlot, AudioSourceKind } from './types';

export interface StoredAudioClip {
  slot: AudioSlot;
  data: ArrayBuffer;
  label: string;
  updatedAt: number;
}

const DB_NAME = 'wordarena.audio.v1';
const STORE_NAME = 'clips';

const memClips: Record<string, StoredAudioClip> = {};

/** 判定槽位最终生效的音源层级：用户自定义 > 项目打包采样 > 内置合成。 */
export function resolveAudioSource(
  hasCustom: boolean,
  hasBundled: boolean,
): AudioSourceKind {
  if (hasCustom) return 'custom';
  if (hasBundled) return 'bundled';
  return 'synth';
}

/** 将 data:audio/...;base64,... 离线解码为 ArrayBuffer（file:// 下不依赖 fetch）。 */
export function dataUrlToArrayBuffer(url: string): ArrayBuffer | null {
  const comma = url.indexOf(',');
  if (comma < 0) return null;
  const meta = url.slice(0, comma);
  const body = url.slice(comma + 1);
  if (meta.indexOf(';base64') < 0) return null;
  try {
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

function getIdb(): IDBFactory | null {
  try {
    const g = globalThis as any;
    if (g && g.indexedDB && typeof g.indexedDB.open === 'function') {
      return g.indexedDB as IDBFactory;
    }
  } catch {
    return null;
  }
  return null;
}

function openDb(): Promise<IDBDatabase | null> {
  const idb = getIdb();
  if (!idb) return Promise.resolve(null);
  return new Promise(function (resolve) {
    try {
      const req = idb.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

export async function loadAllCustomClips(): Promise<StoredAudioClip[]> {
  const db = await openDb();
  if (!db) {
    const out: StoredAudioClip[] = [];
    for (const k in memClips) {
      if (Object.prototype.hasOwnProperty.call(memClips, k)) {
        out.push(memClips[k]);
      }
    }
    return out;
  }
  return new Promise(function (resolve) {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = function () {
        const rows = Array.isArray(req.result) ? req.result : [];
        const out: StoredAudioClip[] = [];
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          if (r && typeof r.slot === 'string' && r.data instanceof ArrayBuffer) {
            const clip: StoredAudioClip = {
              slot: r.slot as AudioSlot,
              data: r.data,
              label: typeof r.label === 'string' ? r.label : '自定义音效',
              updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
            };
            memClips[clip.slot] = clip;
            out.push(clip);
          }
        }
        resolve(out);
      };
      req.onerror = function () {
        resolve([]);
      };
    } catch {
      resolve([]);
    }
  });
}

export async function saveCustomClip(
  slot: AudioSlot,
  data: ArrayBuffer,
  label: string,
): Promise<void> {
  const copy = data.slice(0);
  const clip: StoredAudioClip = {
    slot,
    data: copy,
    label: label || '自定义音效',
    updatedAt: Date.now(),
  };
  memClips[slot] = clip;
  const db = await openDb();
  if (!db) return;
  return new Promise(function (resolve) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(clip);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    } catch {
      resolve();
    }
  });
}

export async function deleteCustomClip(slot: AudioSlot): Promise<void> {
  delete memClips[slot];
  const db = await openDb();
  if (!db) return;
  return new Promise(function (resolve) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    } catch {
      resolve();
    }
  });
}

export async function clearCustomClips(): Promise<void> {
  for (const k in memClips) {
    if (Object.prototype.hasOwnProperty.call(memClips, k)) {
      delete memClips[k];
    }
  }
  const db = await openDb();
  if (!db) return;
  return new Promise(function (resolve) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { resolve(); };
    } catch {
      resolve();
    }
  });
}
