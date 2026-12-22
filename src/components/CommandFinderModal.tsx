import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Film,
  FolderKanban,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Library,
  Music,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useProjects } from '../context/ProjectContext';
import { classifyProjectDomain, getWorkspaceRouteForProject } from '../lib/workspaceDomains';

interface FinderItem {
  label: string;
  desc: string;
  to: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
}

export function CommandFinderModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { isAdmin } = useAuth();
  const { projects, setActiveProjectForDomain } = useProjects();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const routes = useMemo<FinderItem[]>(() => {
    const base: FinderItem[] = [
      { label: 'Video Workspace', desc: 'Story, edit, scenes, narration & MP4 export', to: '/app/video/story', group: 'Create', icon: Film, keywords: 'video story script scene storyboard image narration audio mp4 render' },
      { label: 'Book Workspace', desc: 'Story, illustrated pages, preview & PDF/DOCX export', to: '/app/book', group: 'Create', icon: BookOpen, keywords: 'book pages comic pdf docx illustrated story' },
      { label: 'Music Workspace', desc: 'Browser synth composer, waveform editor & WAV export', to: '/app/music', group: 'Create', icon: Music, keywords: 'music synth audio beat loop trim fade wav' },
      { label: 'Dashboard', desc: 'Workspace overview & recent projects', to: '/app', group: 'Workspace', icon: LayoutDashboard, keywords: 'home overview' },
      { label: 'My Projects', desc: 'Manage saved Video, Book, and Music projects', to: '/app/projects', group: 'Workspace', icon: FolderKanban, keywords: 'saved list drafts' },
      { label: 'Templates', desc: 'Start quickly from proven templates', to: '/app/templates', group: 'Workspace', icon: LayoutGrid, keywords: 'starter presets' },
      { label: 'Media Library', desc: 'Browse saved images, audio, music & videos', to: '/app/media', group: 'Workspace', icon: Library, keywords: 'assets gallery files library' },
      { label: 'Settings', desc: 'Theme, language, and preferences', to: '/app/settings', group: 'Account', icon: Settings, keywords: 'dark light mode theme' },
      { label: 'Provider Settings', desc: 'AI Horde default & optional BYOK keys', to: '/app/vault', group: 'Account', icon: KeyRound, keywords: 'api keys vault byok providers' },
      { label: 'Account Profile', desc: 'Manage profile and sign-in', to: '/app/profile', group: 'Account', icon: User, keywords: 'profile email account' },
      { label: 'Help & Feedback', desc: 'Guides and support', to: '/app/help', group: 'Account', icon: HelpCircle, keywords: 'support bug feature' },
    ];
    if (isAdmin) {
      base.push({
        label: 'Admin Panel',
        desc: 'Daily AI Horde limit, announcements & logs',
        to: '/app/admin',
        group: 'Admin',
        icon: ShieldCheck,
        keywords: 'admin quota limit logs',
      });
    }
    return base;
  }, [isAdmin]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedRoutes = routes.filter(
    (item) =>
      !q ||
      item.label.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q) ||
      (item.keywords || '').toLowerCase().includes(q),
  );
  const matchedProjects = projects
    .filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q),
    )
    .slice(0, 5);

  const openRoute = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Search workspaces and projects"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full max-w-xl rounded-xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#242B3D]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to Video, Book, Music, or a saved project..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {matchedRoutes.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Workspaces & Pages
              </div>
              <div className="space-y-0.5">
                {matchedRoutes.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.to}
                      type="button"
                      onClick={() => openRoute(item.to)}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#1C2232] transition-colors"
                    >
                      <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.desc}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">{item.group}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedProjects.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Your Projects
              </div>
              <div className="space-y-0.5">
                {matchedProjects.map((proj) => {
                  const domain = classifyProjectDomain(proj);
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => {
                        setActiveProjectForDomain(domain, proj);
                        openRoute(getWorkspaceRouteForProject(proj));
                      }}
                      className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#1C2232] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {proj.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          {domain} · {proj.wordCount} words
                        </div>
                      </div>
                      <span className="text-xs text-indigo-600 dark:text-indigo-400 shrink-0">Open</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedRoutes.length === 0 && matchedProjects.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching workspaces or projects found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
