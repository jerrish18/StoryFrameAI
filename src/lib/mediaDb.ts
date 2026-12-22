export interface StoredMediaAsset {
  id: string;
  projectId: string;
  ownerId?: string;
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

// Track current authenticated UID so every local media read/write is isolated per user
let activeOwnerUid: string | null = null;

export function setMediaOwnerUid(uid: string | null): void {
  activeOwnerUid = uid || null;
}

export function getMediaOwnerUid(): string | null {
  return activeOwnerUid;
}

export function canUserAccessMediaAsset(
  asset: StoredMediaAsset | null | undefined,
  uid: string | null,
): boolean {
  if (!asset) return false;
  // Untagged legacy assets remain readable only when no specific different owner is recorded
  if (!asset.ownerId) return true;
  if (!uid) return false;
  return asset.ownerId === uid;
}

export async function saveMediaAsset(asset: StoredMediaAsset): Promise<void> {
  const stamped: StoredMediaAsset = {
    ...asset,
    ownerId: asset.ownerId ?? activeOwnerUid ?? undefined,
  };
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put(stamped);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaAsset(id: string, ownerOverride?: string | null): Promise<StoredMediaAsset | null> {
  const owner = ownerOverride !== undefined ? ownerOverride : activeOwnerUid;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).get(id);
    req.onsuccess = () => {
      const found = (req.result as StoredMediaAsset) || null;
      resolve(canUserAccessMediaAsset(found, owner) ? found : null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listMediaForProject(
  projectId: string,
  ownerOverride?: string | null,
): Promise<StoredMediaAsset[]> {
  const owner = ownerOverride !== undefined ? ownerOverride : activeOwnerUid;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const idx = tx.objectStore(STORE_MEDIA).index('by_project');
    const req = idx.getAll(projectId);
    req.onsuccess = () => {
      const all = (req.result as StoredMediaAsset[]) || [];
      resolve(all.filter((item) => canUserAccessMediaAsset(item, owner)));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listAllMediaAssets(ownerOverride?: string | null): Promise<StoredMediaAsset[]> {
  const owner = ownerOverride !== undefined ? ownerOverride : activeOwnerUid;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const req = tx.objectStore(STORE_MEDIA).getAll();
    req.onsuccess = () => {
      const all = (req.result as StoredMediaAsset[]) || [];
      resolve(
        all
          .filter((item) => canUserAccessMediaAsset(item, owner))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      );
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const existing = await getMediaAsset(id);
  if (!existing) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveLocalDraft(id: string, data: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).put({ id, data, updatedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listLocalDrafts<T>(): Promise<Array<{ id: string; data: T; updatedAt: number }>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readonly');
    const req = tx.objectStore(STORE_DRAFTS).getAll();
    req.onsuccess = () => resolve((req.result as Array<{ id: string; data: T; updatedAt: number }>) || []);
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

// Shared Free Audio Library (isolated per authenticated user on shared devices)
export const FREE_AUDIO_LIBRARY_PROJECT_ID = '__free_audio_library__';

export async function listFreeAudioLibrary(ownerOverride?: string | null): Promise<StoredMediaAsset[]> {
  const items = await listMediaForProject(FREE_AUDIO_LIBRARY_PROJECT_ID, ownerOverride);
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
    ownerId: src.ownerId ?? activeOwnerUid ?? undefined,
    createdAt: new Date().toISOString(),
  };
  await saveMediaAsset(copy);
  return copy;
}

export async function copyMediaAssetToProject(
  assetId: string,
  targetProjectId: string,
): Promise<StoredMediaAsset | null> {
  const src = await getMediaAsset(assetId);
  if (!src) return null;
  const prefix = src.kind === 'image' ? 'img_lib' : src.kind === 'music' ? 'music_lib' : src.kind === 'video' ? 'vid_lib' : 'aud_lib';
  const copy: StoredMediaAsset = {
    ...src,
    id: `${prefix}_${targetProjectId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    projectId: targetProjectId,
    ownerId: src.ownerId ?? activeOwnerUid ?? undefined,
    createdAt: new Date().toISOString(),
  };
  await saveMediaAsset(copy);
  return copy;
}
