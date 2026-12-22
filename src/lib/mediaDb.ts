export interface StoredMediaAsset {
  id: string;
  projectId: string;
  kind: 'image' | 'audio' | 'music' | 'video';
  mimeType: string;
  name: string;
  dataUrl: string;
  createdAt: string;
}

const DB_NAME = 'storyframe_media_v1';
const STORE_MEDIA = 'media_assets';
const STORE_DRAFTS = 'local_drafts';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        const mediaStore = db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
        mediaStore.createIndex('by_project', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaAsset(asset: StoredMediaAsset): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put(asset);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaAsset(id: string): Promise<StoredMediaAsset | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).get(id);
    req.onsuccess = () => resolve((req.result as StoredMediaAsset) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function listMediaForProject(projectId: string): Promise<StoredMediaAsset[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const idx = tx.objectStore(STORE_MEDIA).index('by_project');
    const req = idx.getAll(projectId);
    req.onsuccess = () => resolve((req.result as StoredMediaAsset[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function listAllMediaAssets(): Promise<StoredMediaAsset[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).getAll();
    req.onsuccess = () => resolve((req.result as StoredMediaAsset[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveLocalDraft(id: string, data: unknown, pending = false): Promise<string> {
  const db = await openDb();
  const revision = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).put({ id, data, updatedAt: Date.now(), revision, pending });
    tx.oncomplete = () => resolve(revision);
    tx.onabort = () => reject(tx.error);
  });
}

// A slow cloud response must not acknowledge a more recent browser edit.
export async function markSynced(id: string, revision: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    const store = tx.objectStore(STORE_DRAFTS);
    const req = store.get(id);
    req.onsuccess = () => {
      if (req.result?.revision === revision) store.put({ ...req.result, pending: false });
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export async function listLocalDrafts<T>(): Promise<Array<{ id: string; data: T; updatedAt: number; pending?: boolean }>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const req = tx.objectStore(STORE_DRAFTS).getAll();
    req.onsuccess = () => resolve((req.result as Array<{ id: string; data: T; updatedAt: number; pending?: boolean }>) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLocalDraft(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Shared Free Audio Library (completely independent of any Story or Video project)
export const FREE_AUDIO_LIBRARY_PROJECT_ID = '__free_audio_library__';

export async function listFreeAudioLibrary(): Promise<StoredMediaAsset[]> {
  const items = await listMediaForProject(FREE_AUDIO_LIBRARY_PROJECT_ID);
  return items
    .filter((a) => a.kind === 'audio')
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function renameMediaAsset(id: string, newName: string): Promise<StoredMediaAsset | null> {
  const existing = await getMediaAsset(id);
  if (!existing) return null;
  const updated: StoredMediaAsset = { ...existing, name: newName.trim() || existing.name };
  await saveMediaAsset(updated);
  return updated;
}

export async function importLibraryAudioToProject(
  libraryAssetId: string,
  targetProjectId: string,
): Promise<StoredMediaAsset | null> {
  const src = await getMediaAsset(libraryAssetId);
  if (!src) return null;
  const copyId = `audio_imp_${targetProjectId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const copy: StoredMediaAsset = {
    ...src,
    id: copyId,
    projectId: targetProjectId,
    createdAt: new Date().toISOString(),
  };
  await saveMediaAsset(copy);
  return copy;
}

