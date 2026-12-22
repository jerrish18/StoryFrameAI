import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  countWords,
  createProjectDoc,
  deleteProjectDoc,
  listUserProjects,
  saveProjectVersionSnapshot,
  updateProjectDoc,
} from '../lib/projectService';
import { deleteLocalDraft, listLocalDrafts, saveLocalDraft } from '../lib/mediaDb';
import {
  BOOK_WORKSPACE_TAG,
  classifyProjectDomain,
  DEFAULT_MUSIC_CONFIG,
  MUSIC_WORKSPACE_TAG,
  serializeMusicConfig,
  type WorkspaceDomain,
} from '../lib/workspaceDomains';
import type { ProjectType, StoryProject } from '../types/storyframe';

interface DomainActiveIds {
  video: string | null;
  book: string | null;
  music: string | null;
}

function activeIdKey(uid: string, domain: WorkspaceDomain): string {
  return `storyframe_active_${domain}_${uid}`;
}

function readStoredActiveId(uid: string, domain: WorkspaceDomain): string | null {
  try {
    return localStorage.getItem(activeIdKey(uid, domain)) || null;
  } catch {
    return null;
  }
}

function writeStoredActiveId(uid: string, domain: WorkspaceDomain, id: string | null): void {
  try {
    if (id) localStorage.setItem(activeIdKey(uid, domain), id);
    else localStorage.removeItem(activeIdKey(uid, domain));
  } catch {
    // Ignore storage error
  }
}

interface ProjectContextValue {
  projects: StoryProject[];
  videoProjects: StoryProject[];
  bookProjects: StoryProject[];
  musicProjects: StoryProject[];
  activeProject: StoryProject | null;
  activeVideoProject: StoryProject | null;
  activeBookProject: StoryProject | null;
  activeMusicProject: StoryProject | null;
  loadingProjects: boolean;
  savingState: 'idle' | 'saving' | 'saved' | 'error';
  setActiveProject: (project: StoryProject | null) => void;
  setActiveProjectForDomain: (domain: WorkspaceDomain, project: StoryProject | null) => void;
  getActiveProjectForDomain: (domain: WorkspaceDomain) => StoryProject | null;
  updateActiveProject: (updater: (prev: StoryProject) => StoryProject, immediate?: boolean) => void;
  updateProjectById: (projectId: string, updater: (prev: StoryProject) => StoryProject, immediate?: boolean) => void;
  createAndSelectProject: (draft: Omit<StoryProject, 'id' | 'ownerId' | 'wordCount' | 'sceneCount' | 'version'>) => Promise<StoryProject>;
  createEmptyProject: (type: ProjectType, title?: string) => Promise<StoryProject>;
  createEmptyWorkspaceProject: (domain: WorkspaceDomain, title?: string) => Promise<StoryProject>;
  saveNow: (note?: string, targetProjectId?: string) => Promise<void>;
  duplicateProject: (project: StoryProject) => Promise<StoryProject>;
  renameProject: (projectId: string, newTitle: string) => Promise<void>;
  removeProject: (projectId: string) => Promise<void>;
  refreshProjects: () => Promise<void>;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const { notify } = useToast();
  const [projects, setProjects] = useState<StoryProject[]>([]);
  const [activeIds, setActiveIds] = useState<DomainActiveIds>({
    video: null,
    book: null,
    music: null,
  });
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingRef = useRef<Map<string, StoryProject>>(new Map());

  const videoProjects = useMemo(
    () => projects.filter((p) => classifyProjectDomain(p) === 'video'),
    [projects],
  );
  const bookProjects = useMemo(
    () => projects.filter((p) => classifyProjectDomain(p) === 'book'),
    [projects],
  );
  const musicProjects = useMemo(
    () => projects.filter((p) => classifyProjectDomain(p) === 'music'),
    [projects],
  );

  const activeVideoProject = useMemo(
    () => videoProjects.find((p) => p.id === activeIds.video) || videoProjects[0] || null,
    [videoProjects, activeIds.video],
  );
  const activeBookProject = useMemo(
    () => bookProjects.find((p) => p.id === activeIds.book) || bookProjects[0] || null,
    [bookProjects, activeIds.book],
  );
  const activeMusicProject = useMemo(
    () => musicProjects.find((p) => p.id === activeIds.music) || musicProjects[0] || null,
    [musicProjects, activeIds.music],
  );

  // Backward-compatible default activeProject points strictly to the Video workspace slot
  const activeProject = activeVideoProject;

  const refreshProjects = useCallback(async () => {
    if (!authReady || !user) {
      setProjects([]);
      setActiveIds({ video: null, book: null, music: null });
      return;
    }
    setLoadingProjects(true);
    try {
      const localDrafts = await listLocalDrafts<StoryProject>();
      const localOnly = localDrafts
        .map((d) => d.data)
        .filter((p) => p && p.ownerId === user.uid);

      let cloudProjects: StoryProject[] = [];
      if (user.emailVerified) {
        cloudProjects = await listUserProjects(user.uid);
      }

      const mergedMap = new Map<string, StoryProject>();
      for (const p of localOnly) mergedMap.set(p.id, p);
      for (const p of cloudProjects) mergedMap.set(p.id, p);
      const merged = Array.from(mergedMap.values());
      setProjects(merged);

      const pickId = (domain: WorkspaceDomain): string | null => {
        const stored = readStoredActiveId(user.uid, domain);
        if (stored && mergedMap.has(stored) && classifyProjectDomain(mergedMap.get(stored)!) === domain) {
          return stored;
        }
        return merged.find((p) => classifyProjectDomain(p) === domain)?.id || null;
      };

      setActiveIds({
        video: pickId('video'),
        book: pickId('book'),
        music: pickId('music'),
      });
    } catch (err) {
      console.error(err);
      notify('Could not load cloud projects. Showing local drafts.', 'error');
    } finally {
      setLoadingProjects(false);
    }
  }, [authReady, user, notify]);

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  const persistProject = useCallback(
    async (proj: StoryProject) => {
      if (!user) return;
      setSavingState('saving');
      try {
        await saveLocalDraft(proj.id, proj);
        if (user.emailVerified && !proj.id.startsWith('local_')) {
          await updateProjectDoc(proj);
        }
        setSavingState('saved');
      } catch (err) {
        console.error(err);
        setSavingState('error');
      }
    },
    [user],
  );

  const setActiveProjectForDomain = useCallback(
    (domain: WorkspaceDomain, project: StoryProject | null) => {
      setActiveIds((prev) => ({ ...prev, [domain]: project?.id ?? null }));
      if (user) {
        writeStoredActiveId(user.uid, domain, project?.id ?? null);
      }
      setSavingState('idle');
    },
    [user],
  );

  const setActiveProject = useCallback(
    (project: StoryProject | null) => {
      if (!project) {
        setActiveProjectForDomain('video', null);
        return;
      }
      setActiveProjectForDomain(classifyProjectDomain(project), project);
    },
    [setActiveProjectForDomain],
  );

  const getActiveProjectForDomain = useCallback(
    (domain: WorkspaceDomain): StoryProject | null => {
      if (domain === 'book') return activeBookProject;
      if (domain === 'music') return activeMusicProject;
      return activeVideoProject;
    },
    [activeBookProject, activeMusicProject, activeVideoProject],
  );

  const updateProjectById = useCallback(
    (projectId: string, updater: (prev: StoryProject) => StoryProject, immediate = false) => {
      setProjects((list) => {
        const target = list.find((p) => p.id === projectId);
        if (!target) return list;
        const updated = updater(target);
        const normalized: StoryProject = {
          ...updated,
          wordCount: countWords(
            classifyProjectDomain(updated) === 'music'
              ? updated.summary || ''
              : updated.storyBody || updated.summary || '',
          ),
          sceneCount: (updated.scenes || []).length,
        };
        pendingRef.current.set(projectId, normalized);
        const existingTimer = saveTimersRef.current.get(projectId);
        if (existingTimer) window.clearTimeout(existingTimer);

        if (immediate) {
          void persistProject(normalized);
        } else {
          setSavingState('saving');
          const timerId = window.setTimeout(() => {
            const latest = pendingRef.current.get(projectId);
            if (latest) {
              void persistProject(latest);
            }
          }, 1200);
          saveTimersRef.current.set(projectId, timerId);
        }
        return list.map((p) => (p.id === projectId ? normalized : p));
      });
    },
    [persistProject],
  );

  const updateActiveProject = useCallback(
    (updater: (prev: StoryProject) => StoryProject, immediate = false) => {
      if (!activeVideoProject) return;
      updateProjectById(activeVideoProject.id, updater, immediate);
    },
    [activeVideoProject, updateProjectById],
  );

  const createAndSelectProject = useCallback(
    async (
      draft: Omit<StoryProject, 'id' | 'ownerId' | 'wordCount' | 'sceneCount' | 'version'>,
    ): Promise<StoryProject> => {
      if (!user) throw new Error('Sign in required to save projects.');
      const domain = classifyProjectDomain(draft);
      const basePayload = {
        ...draft,
        ownerId: user.uid,
        wordCount: countWords(domain === 'music' ? draft.summary || '' : draft.storyBody || draft.summary || ''),
        sceneCount: (draft.scenes || []).length,
        version: 1,
      };

      let created: StoryProject;
      if (user.emailVerified) {
        created = await createProjectDoc(basePayload);
      } else {
        created = {
          ...basePayload,
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        };
      }
      await saveLocalDraft(created.id, created);
      setProjects((prev) => [created, ...prev]);
      setActiveIds((prev) => ({ ...prev, [domain]: created.id }));
      writeStoredActiveId(user.uid, domain, created.id);
      setSavingState('saved');
      return created;
    },
    [user],
  );

  const createEmptyProject = useCallback(
    async (type: ProjectType, title = 'Untitled Project') => {
      const isBook = type === 'comic';
      const isMusic = type === 'audio';
      return createAndSelectProject({
        title,
        type,
        summary: isMusic
          ? 'Custom synthesized or edited audio track.'
          : isBook
            ? 'New illustrated book project.'
            : 'New StoryFrame AI video project draft.',
        style: isMusic ? 'Music' : isBook ? 'Illustrated Book' : 'Editorial',
        tone: 'Balanced',
        audience: 'General',
        language: 'English',
        narrationStyle: isMusic ? MUSIC_WORKSPACE_TAG : isBook ? BOOK_WORKSPACE_TAG : 'Clear Storyteller',
        storyBody: isMusic ? serializeMusicConfig(DEFAULT_MUSIC_CONFIG) : '',
        characters: [],
        scenes: [],
        comicPages: [],
        videoSettings: {
          aspectRatio: '16:9',
          transition: 'fade',
          showCaptions: true,
          showTextOverlay: true,
          bgMusicVolume: 0.25,
        },
      });
    },
    [createAndSelectProject],
  );

  const createEmptyWorkspaceProject = useCallback(
    async (domain: WorkspaceDomain, title?: string) => {
      if (domain === 'book') {
        return createEmptyProject('comic', title || 'Untitled Book');
      }
      if (domain === 'music') {
        return createEmptyProject('audio', title || 'Untitled Track');
      }
      return createEmptyProject('video', title || 'Untitled Video');
    },
    [createEmptyProject],
  );

  const saveNow = useCallback(
    async (note?: string, targetProjectId?: string) => {
      const id = targetProjectId || activeVideoProject?.id;
      if (!id || !user) return;
      const target = pendingRef.current.get(id) || projects.find((p) => p.id === id);
      if (!target) return;
      const timer = saveTimersRef.current.get(id);
      if (timer) window.clearTimeout(timer);

      const nextVersion: StoryProject = {
        ...target,
        version: (target.version || 1) + (note ? 1 : 0),
      };
      setProjects((prev) => prev.map((p) => (p.id === nextVersion.id ? nextVersion : p)));
      pendingRef.current.set(nextVersion.id, nextVersion);
      await persistProject(nextVersion);
      if (note && user.emailVerified && !nextVersion.id.startsWith('local_')) {
        await saveProjectVersionSnapshot(nextVersion, note);
      }
      notify('Project saved.', 'success');
    },
    [activeVideoProject?.id, notify, persistProject, projects, user],
  );

  const duplicateProject = useCallback(
    async (project: StoryProject) => {
      const copy = await createAndSelectProject({
        title: `${project.title} (Copy)`.slice(0, 160),
        type: project.type,
        summary: project.summary,
        sourceText: project.sourceText,
        sourceFidelity: project.sourceFidelity,
        style: project.style,
        tone: project.tone,
        audience: project.audience,
        language: project.language,
        narrationStyle: project.narrationStyle,
        storyBody: project.storyBody,
        beginning: project.beginning,
        mainEvents: project.mainEvents,
        climax: project.climax,
        ending: project.ending,
        characters: project.characters || [],
        scenes: project.scenes || [],
        comicPages: project.comicPages || [],
        videoSettings: project.videoSettings,
        providerMeta: project.providerMeta,
      });
      notify('Project duplicated.', 'success');
      return copy;
    },
    [createAndSelectProject, notify],
  );

  const renameProject = useCallback(
    async (projectId: string, newTitle: string) => {
      const clean = newTitle.trim().slice(0, 160);
      if (!clean) return;
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const updated = { ...target, title: clean };
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
      pendingRef.current.set(projectId, updated);
      await persistProject(updated);
      notify('Project renamed.', 'success');
    },
    [notify, persistProject, projects],
  );

  const removeProject = useCallback(
    async (projectId: string) => {
      const timer = saveTimersRef.current.get(projectId);
      if (timer) window.clearTimeout(timer);
      pendingRef.current.delete(projectId);
      await deleteLocalDraft(projectId);
      if (user?.emailVerified && !projectId.startsWith('local_')) {
        await deleteProjectDoc(projectId);
      }
      setProjects((prev) => {
        const nextList = prev.filter((p) => p.id !== projectId);
        setActiveIds((curr) => {
          const updatedIds = { ...curr };
          (['video', 'book', 'music'] as WorkspaceDomain[]).forEach((domain) => {
            if (updatedIds[domain] === projectId) {
              const replacement = nextList.find((p) => classifyProjectDomain(p) === domain)?.id || null;
              updatedIds[domain] = replacement;
              if (user) writeStoredActiveId(user.uid, domain, replacement);
            }
          });
          return updatedIds;
        });
        return nextList;
      });
      notify('Project deleted.', 'info');
    },
    [notify, user],
  );

  return (
    <ProjectContext.Provider
      value={{
        projects,
        videoProjects,
        bookProjects,
        musicProjects,
        activeProject,
        activeVideoProject,
        activeBookProject,
        activeMusicProject,
        loadingProjects,
        savingState,
        setActiveProject,
        setActiveProjectForDomain,
        getActiveProjectForDomain,
        updateActiveProject,
        updateProjectById,
        createAndSelectProject,
        createEmptyProject,
        createEmptyWorkspaceProject,
        saveNow,
        duplicateProject,
        renameProject,
        removeProject,
        refreshProjects,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProjects() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProjects must be used inside ProjectProvider');
  return ctx;
}
