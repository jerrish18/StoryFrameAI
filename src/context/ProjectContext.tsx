import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
import { deleteLocalDraft, markSynced, listLocalDrafts, saveLocalDraft } from '../lib/mediaDb';
import type { ProjectType, StoryProject } from '../types/storyframe';

interface ProjectContextValue {
  projects: StoryProject[];
  activeProject: StoryProject | null;
  loadingProjects: boolean;
  savingState: 'idle' | 'saving' | 'local' | 'saved' | 'error';
  setActiveProject: (project: StoryProject | null) => void;
  updateActiveProject: (updater: (prev: StoryProject) => StoryProject, immediate?: boolean) => void;
  createAndSelectProject: (draft: Omit<StoryProject, 'id' | 'ownerId' | 'wordCount' | 'sceneCount' | 'version'>) => Promise<StoryProject>;
  saveNow: (note?: string) => Promise<void>;
  duplicateProject: (project: StoryProject) => Promise<StoryProject>;
  renameProject: (projectId: string, newTitle: string) => Promise<void>;
  removeProject: (projectId: string) => Promise<void>;
  refreshProjects: () => Promise<void>;
  createEmptyProject: (type: ProjectType, title?: string) => Promise<StoryProject>;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const { notify } = useToast();
  const [projects, setProjects] = useState<StoryProject[]>([]);
  const [activeProject, setActiveProjectState] = useState<StoryProject | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'local' | 'saved' | 'error'>('idle');
  const saveTimerRef = useRef<number | null>(null);
  const pendingRef = useRef<StoryProject | null>(null);

  const refreshId = useRef(0);
  const refreshProjects = useCallback(async () => {
    if (!authReady || !user) {
      setProjects([]);
      setActiveProjectState(null);
      return;
    }
    const run = ++refreshId.current;
    setLoadingProjects(true);
    const publish = (items: StoryProject[]) => {
      if (run !== refreshId.current) return;
      setProjects(items);
      setActiveProjectState(curr => items.find(p => p.id === curr?.id) || items[0] || null);
    };
    const drafts = await listLocalDrafts<StoryProject>().catch(() => {
      notify('Local drafts unavailable in this browser.', 'error');
      return [];
    });
    if (run !== refreshId.current) return;
    const own = drafts.filter(d => d.data?.ownerId === user.uid);
    publish(own.map(d => d.data));
    try {
      if (user.emailVerified) {
        const remote = await listUserProjects(user.uid);
        const merged = new Map(remote.map(p => [p.id, p]));
        for (const {data, pending} of own) {
          const cloud = merged.get(data.id);
          if (!cloud || pending || data.version > cloud.version) merged.set(data.id, data);
        }
        publish([...merged.values()]);
      }
    } catch {
      if (run === refreshId.current) notify('Cloud unavailable. Showing local drafts.', 'error');
    } finally {
      if (run === refreshId.current) setLoadingProjects(false);
    }
  }, [authReady, user, notify]);

  useEffect(() => {
    void refreshProjects();
    return () => { refreshId.current++; };
  }, [refreshProjects]);

  const persistProject = useCallback(
    async (proj: StoryProject) => {
      if (!user || user.uid !== proj.ownerId) return false;
      setSavingState('saving');
      try {
        const sync = user.emailVerified && !proj.id.startsWith('local_');
        const revision = await saveLocalDraft(proj.id, proj, sync);
        if (sync) {
          try {
            await updateProjectDoc(proj);
            await markSynced(proj.id, revision);
          } catch {
            setSavingState('local');
            notify('Saved on this device. Retry cloud sync with Save.', 'error');
            return false;
          }
        }
        setSavingState(sync ? 'saved' : 'local');
        return true;
      } catch {
        setSavingState('error');
        notify('Save failed. Keep this page open and retry.', 'error');
        return false;
      }
    },
    [user, notify],
  );

  const setActiveProject = (project: StoryProject | null) => {
    setActiveProjectState(project);
    setSavingState('idle');
  };

  const updateActiveProject = (
    updater: (prev: StoryProject) => StoryProject,
    immediate = false,
  ) => {
    setActiveProjectState((prev) => {
      if (!prev) return prev;
      refreshId.current++;
      setLoadingProjects(false);
      const updated = updater(prev);
      const normalized: StoryProject = {
        ...updated,
        wordCount: countWords(updated.storyBody || updated.summary || ''),
        sceneCount: (updated.scenes || []).length,
      };
      setProjects((list) => list.map((p) => (p.id === normalized.id ? normalized : p)));
      const previous = pendingRef.current;
      if (previous && previous.id !== normalized.id) void persistProject(previous);
      pendingRef.current = normalized;

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (immediate) {
        pendingRef.current = null;
        void persistProject(normalized);
      } else {
        setSavingState('saving');
        saveTimerRef.current = window.setTimeout(() => {
          if (pendingRef.current) {
            void persistProject(pendingRef.current);
            pendingRef.current = null;
          }
        }, 1500);
      }
      return normalized;
    });
  };

  const createAndSelectProject = async (
    draft: Omit<StoryProject, 'id' | 'ownerId' | 'wordCount' | 'sceneCount' | 'version'>,
  ): Promise<StoryProject> => {
    if (!user) throw new Error('Sign in required to save projects.');
    const basePayload = {
      ...draft,
      ownerId: user.uid,
      wordCount: countWords(draft.storyBody || draft.summary || ''),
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
    setActiveProjectState(created);
    setSavingState(user.emailVerified ? 'saved' : 'local');
    return created;
  };

  const createEmptyProject = async (type: ProjectType, title = 'Untitled Project') => {
    return createAndSelectProject({
      title,
      type,
      summary: 'New StoryFrame AI project draft.',
      style: 'Editorial',
      tone: 'Balanced',
      audience: 'General',
      language: 'English',
      narrationStyle: 'Clear Storyteller',
      storyBody: '',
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
  };

  const clearPending = (id: string) => {
    if (pendingRef.current?.id !== id) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    pendingRef.current = null;
  };

  const saveNow = async (note?: string) => {
    if (!activeProject || !user) return;
    clearPending(activeProject.id);
    const nextVersion: StoryProject = {
      ...activeProject,
      version: (activeProject.version || 1) + (note ? 1 : 0),
    };
    setActiveProjectState(nextVersion);
    setProjects((prev) => prev.map((p) => (p.id === nextVersion.id ? nextVersion : p)));
    if (!await persistProject(nextVersion)) return;
    if (note && user.emailVerified && !nextVersion.id.startsWith('local_')) {
      await saveProjectVersionSnapshot(nextVersion, note);
    }
    notify('Project saved.', 'success');
  };

  const duplicateProject = async (project: StoryProject) => {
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
  };

  const renameProject = async (projectId: string, newTitle: string) => {
    const clean = newTitle.trim().slice(0, 160);
    if (!clean) return;
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    clearPending(projectId);
    const updated = { ...target, title: clean };
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
    if (activeProject?.id === projectId) setActiveProjectState(updated);
    if (!await persistProject(updated)) return;
    notify('Project renamed.', 'success');
  };

  const removeProject = async (projectId: string) => {
    clearPending(projectId);
    if (user?.emailVerified && !projectId.startsWith('local_')) {
      await deleteProjectDoc(projectId);
    }
    await deleteLocalDraft(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (activeProject?.id === projectId) {
      setActiveProjectState(null);
    }
    notify('Project deleted.', 'info');
  };

  return (
    <ProjectContext.Provider
      value={{
        projects,
        activeProject,
        loadingProjects,
        savingState,
        setActiveProject,
        updateActiveProject,
        createAndSelectProject,
        saveNow,
        duplicateProject,
        renameProject,
        removeProject,
        refreshProjects,
        createEmptyProject,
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
