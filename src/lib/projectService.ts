import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import type {
  AdminConfig,
  ProjectVersion,
  StoryProject,
  UserProfile,
} from '../types/storyframe';

function safeId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clampStr(val: string | undefined, max: number): string | undefined {
  if (val === undefined) return undefined;
  return val.slice(0, max);
}

export function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const userPath = `users/${params.uid}`;
  const privatePath = `users/${params.uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', params.uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const fallbackProfile: UserProfile = {
      uid: params.uid,
      displayName: (params.displayName || 'Creator').slice(0, 100),
      photoURL: (params.photoURL || '').slice(0, 500),
      theme: 'dark',
      defaultLanguage: 'English',
      defaultAudience: 'General',
      role: 'user',
    };
    if (!params.emailVerified) {
      return fallbackProfile;
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      displayName: fallbackProfile.displayName,
      photoURL: fallbackProfile.photoURL,
      theme: 'dark',
      defaultLanguage: 'English',
      defaultAudience: 'General',
      role: 'user',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', params.uid, 'private', 'info'), {
      uid: params.uid,
      email: (params.email || 'user@example.com').slice(0, 254),
      adFreeOptOut: false,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return fallbackProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} / ${privatePath}`);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'photoURL' | 'theme' | 'defaultLanguage' | 'defaultAudience'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = updates.displayName.trim().slice(0, 100) || 'Creator';
    if (updates.photoURL !== undefined) payload.photoURL = updates.photoURL.slice(0, 500);
    if (updates.theme === 'dark' || updates.theme === 'light') payload.theme = updates.theme;
    if (updates.defaultLanguage !== undefined) payload.defaultLanguage = updates.defaultLanguage.slice(0, 32);
    if (updates.defaultAudience !== undefined) payload.defaultAudience = updates.defaultAudience.slice(0, 48);
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function buildProjectWriteFields(project: StoryProject) {
  const scenes = (project.scenes || []).slice(0, 40).map((s) => ({
    id: s.id,
    sceneNumber: s.sceneNumber,
    title: s.title.slice(0, 160),
    description: s.description.slice(0, 1000),
    characters: (s.characters || []).slice(0, 12),
    location: s.location.slice(0, 160),
    cameraAngle: s.cameraAngle.slice(0, 120),
    visualComposition: s.visualComposition.slice(0, 400),
    dialogue: s.dialogue.slice(0, 1200),
    narration: s.narration.slice(0, 1200),
    imagePrompt: s.imagePrompt.slice(0, 1000),
    durationSec: Math.max(2, Math.min(60, Math.round(s.durationSec || 6))),
    ...(s.mediaAssetId ? { mediaAssetId: s.mediaAssetId } : {}),
    ...(s.audioAssetId ? { audioAssetId: s.audioAssetId } : {}),
  }));

  const payload: Record<string, unknown> = {
    ownerId: project.ownerId,
    title: (project.title.trim() || 'Untitled Project').slice(0, 160),
    type: project.type,
    summary: clampStr(project.summary, 1200) || '',
    wordCount: Math.max(0, Math.min(500000, Math.round(project.wordCount || countWords(project.storyBody || '')))),
    sceneCount: scenes.length,
    version: Math.max(1, Math.min(10000, Math.round(project.version || 1))),
    characters: (project.characters || []).slice(0, 20),
    scenes,
    comicPages: (project.comicPages || []).slice(0, 12),
  };

  if (project.sourceText !== undefined) payload.sourceText = clampStr(project.sourceText, 40000);
  if (project.sourceFidelity) payload.sourceFidelity = project.sourceFidelity;
  if (project.style !== undefined) payload.style = clampStr(project.style, 64);
  if (project.tone !== undefined) payload.tone = clampStr(project.tone, 64);
  if (project.audience !== undefined) payload.audience = clampStr(project.audience, 64);
  if (project.language !== undefined) payload.language = clampStr(project.language, 32);
  if (project.narrationStyle !== undefined) payload.narrationStyle = clampStr(project.narrationStyle, 64);
  if (project.storyBody !== undefined) payload.storyBody = clampStr(project.storyBody, 60000);
  if (project.beginning !== undefined) payload.beginning = clampStr(project.beginning, 8000);
  if (project.mainEvents !== undefined) payload.mainEvents = clampStr(project.mainEvents, 16000);
  if (project.climax !== undefined) payload.climax = clampStr(project.climax, 8000);
  if (project.ending !== undefined) payload.ending = clampStr(project.ending, 8000);
  if (project.videoSettings) payload.videoSettings = project.videoSettings;
  if (project.providerMeta) payload.providerMeta = project.providerMeta;

  return payload;
}

export async function listUserProjects(uid: string): Promise<StoryProject[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as StoryProject), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getProjectById(projectId: string): Promise<StoryProject | null> {
  const path = `projects/${projectId}`;
  try {
    const snap = await getDoc(doc(db, 'projects', projectId));
    if (!snap.exists()) return null;
    return { ...(snap.data() as StoryProject), id: snap.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createProjectDoc(project: Omit<StoryProject, 'id'>): Promise<StoryProject> {
  const id = `prj_${safeId()}`;
  const path = `projects/${id}`;
  try {
    const full: StoryProject = { ...project, id };
    const fields = buildProjectWriteFields(full);
    await setDoc(doc(db, 'projects', id), {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return full;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProjectDoc(project: StoryProject): Promise<void> {
  const path = `projects/${project.id}`;
  try {
    const fields = buildProjectWriteFields(project);
    delete fields.ownerId; // immutable ownerId excluded from affectedKeys
    await updateDoc(doc(db, 'projects', project.id), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProjectDoc(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveProjectVersionSnapshot(
  project: StoryProject,
  note: string,
): Promise<ProjectVersion> {
  const versionId = `ver_${safeId()}`;
  const path = `projects/${project.id}/versions/${versionId}`;
  try {
    const payload = {
      projectId: project.id,
      ownerId: project.ownerId,
      versionNumber: project.version || 1,
      title: project.title.slice(0, 160),
      summary: (project.summary || '').slice(0, 1200),
      storyBody: (project.storyBody || '').slice(0, 60000),
      scenes: (project.scenes || []).slice(0, 40),
      note: note.slice(0, 200),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'projects', project.id, 'versions', versionId), payload);
    return { ...payload, id: versionId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listProjectVersions(projectId: string, uid: string): Promise<ProjectVersion[]> {
  const path = `projects/${projectId}/versions`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'versions'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as ProjectVersion), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitUserFeedback(params: {
  authorId: string;
  category: 'bug' | 'feature' | 'general' | 'licensing';
  subject: string;
  message: string;
}): Promise<void> {
  const id = `fb_${safeId()}`;
  const path = `feedback/${id}`;
  try {
    await setDoc(doc(db, 'feedback', id), {
      authorId: params.authorId,
      category: params.category,
      subject: params.subject.trim().slice(0, 160),
      message: params.message.trim().slice(0, 3000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitModerationReport(params: {
  reporterId: string;
  targetType: 'prompt' | 'output' | 'template' | 'other';
  reason: string;
  details?: string;
}): Promise<void> {
  const id = `rep_${safeId()}`;
  const path = `reports/${id}`;
  try {
    await setDoc(doc(db, 'reports', id), {
      reporterId: params.reporterId,
      targetType: params.targetType,
      reason: params.reason.trim().slice(0, 500),
      details: (params.details || '').trim().slice(0, 2000),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadGlobalAdminConfig(): Promise<AdminConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'global'));
    if (!snap.exists()) return null;
    return snap.data() as AdminConfig;
  } catch {
    return null;
  }
}

export async function saveGlobalAdminConfig(uid: string, cfg: Omit<AdminConfig, 'updatedBy' | 'updatedAt'>): Promise<void> {
  const path = 'adminConfig/global';
  try {
    await setDoc(doc(db, 'adminConfig', 'global'), {
      announcement: (cfg.announcement || '').slice(0, 400),
      announcementEnabled: Boolean(cfg.announcementEnabled),
      adsEnabled: Boolean(cfg.adsEnabled),
      sponsorMessage: (cfg.sponsorMessage || '').slice(0, 240),
      sponsorUrl: (cfg.sponsorUrl || '').slice(0, 300),
      featureFlags: cfg.featureFlags || {
        videoStudio: true,
        comicCreator: true,
        byokVault: true,
        documentOcr: true,
      },
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAdminFirestoreStats() {
  try {
    const [usersCount, projectsCount, feedbackSnap, reportsSnap] = await Promise.all([
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(collection(db, 'projects')),
      getDocs(query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(25))),
      getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(25))),
    ]);
    return {
      userCount: usersCount.data().count,
      projectCount: projectsCount.data().count,
      feedbackList: feedbackSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })),
      reportList: reportsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin-stats');
  }
}

export async function updateFeedbackStatus(id: string, status: 'open' | 'reviewed' | 'resolved'): Promise<void> {
  const path = `feedback/${id}`;
  try {
    await updateDoc(doc(db, 'feedback', id), { status, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateReportStatus(id: string, status: 'pending' | 'reviewed' | 'dismissed'): Promise<void> {
  const path = `reports/${id}`;
  try {
    await updateDoc(doc(db, 'reports', id), { status, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAllUserFirestoreData(uid: string): Promise<void> {
  try {
    const projectsSnap = await getDocs(
      query(collection(db, 'projects'), where('ownerId', '==', uid), limit(100)),
    );
    const batch = writeBatch(db);
    for (const p of projectsSnap.docs) {
      batch.delete(p.ref);
    }
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
