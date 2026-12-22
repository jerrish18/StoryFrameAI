import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clapperboard,
  BookOpen,
  Copy,
  Edit3,
  FileText,
  Film,
  Image as ImageIcon,
  PenTool,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { StudioLayout } from '../../components/StudioLayout';
import { QuotaMeterBar } from '../../components/QuotaMeterBar';
import { useAuth } from '../../context/AuthContext';
import { useProjects } from '../../context/ProjectContext';
import { useToast } from '../../context/ToastContext';
import { useProviderData } from '../../hooks/useProviderData';
import type { ProjectType, StoryProject } from '../../types/storyframe';

export function DashboardPage() {
  const { profile, user } = useAuth();
  const {
    projects,
    loadingProjects,
    setActiveProject,
    duplicateProject,
    renameProject,
    removeProject,
  } = useProjects();
  const { confirm } = useToast();
  const navigate = useNavigate();
  const { providers, vaultStatuses, usageSnapshots } = useProviderData();

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'words'>('recent');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const filtered = projects
    .filter((p) => {
      const matchesType = filterType === 'all' || p.type === filterType;
      const matchesSearch =
        !search.trim() ||
        p.title.toLowerCase().includes(search.toLowerCase()) ||
        p.summary.toLowerCase().includes(search.toLowerCase());
      return matchesType && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'words') return (b.wordCount || 0) - (a.wordCount || 0);
      return 0; // already sorted by updatedAt desc from Firestore
    });

  const handleOpenProject = (proj: StoryProject) => {
    setActiveProject(proj);
    if (proj.type === 'comic') navigate('/app/comic');
    else if (proj.type === 'storyboard') navigate('/app/storyboard');
    else if (proj.type === 'video') navigate('/app/video');
    else if (proj.type === 'audio') navigate('/app/audio');
    else if (proj.type === 'image') navigate('/app/images');
    else navigate('/app/editor');
  };

  const handleDelete = async (proj: StoryProject) => {
    const ok = await confirm({
      title: 'Delete project?',
      message: `"${proj.title}" will be permanently removed from your workspace.`,
      confirmLabel: 'Delete Project',
      destructive: true,
    });
    if (ok) {
      await removeProject(proj.id);
    }
  };

  const startRename = (proj: StoryProject) => {
    setRenamingId(proj.id);
    setRenameValue(proj.title);
  };

  const submitRename = async (projId: string) => {
    if (renameValue.trim()) {
      await renameProject(projId, renameValue);
    }
    setRenamingId(null);
  };

  const quickActions = [
    { label: 'Upload Document', to: '/app/document-to-story', icon: FileText, desc: 'PDF, DOCX, TXT, or Image OCR' },
    { label: 'Write a Story', to: '/app/create', icon: Sparkles, desc: 'Generate structured prose & scenes' },
    { label: 'Edit Story', to: '/app/editor', icon: PenTool, desc: 'Polish text and dialogue' },
    { label: 'Storyboard', to: '/app/storyboard', icon: Clapperboard, desc: 'Arrange scenes and timing' },
    { label: 'Create Comic', to: '/app/comic', icon: BookOpen, desc: 'Multi-panel comic book pages' },
    { label: 'Generate Images', to: '/app/images', icon: ImageIcon, desc: 'AI art & built-in canvas editor' },
    { label: 'Create Audio', to: '/app/audio', icon: Volume2, desc: 'Turn text into narration' },
    { label: 'Create Video', to: '/app/video', icon: Film, desc: 'Mix scenes, captions and sound' },
  ];

  const totalWords = projects.reduce((acc, p) => acc + (p.wordCount || 0), 0);
  const totalScenes = projects.reduce((acc, p) => acc + (p.sceneCount || 0), 0);
  const verifiedByokCount = vaultStatuses.filter((v) => v.verified).length;

  return (
    <StudioLayout title="Dashboard">
      <div className="space-y-8">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Welcome back, {user?.displayName || profile?.displayName || user?.email?.split('@')[0] || 'Creator'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {user?.emailVerified ? 'Open a studio or continue a project below.' : 'Drafts stay on this device. Verify your email to create cloud projects.'}
            </p>
          </div>

        </div>

        {/* Quick Actions */}
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
            What would you like to create?
          </h2>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <Link
                  key={qa.to}
                  to={qa.to}
                  className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4 hover:border-violet-500 focus-visible:ring-2 focus-visible:ring-violet-500 transition-colors flex flex-col items-start gap-3 min-w-0"
                >
                  <Icon className="w-10 h-10 rounded-xl bg-violet-100 dark:bg-violet-950 p-2 text-violet-700 dark:text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{qa.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{qa.desc}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Saved Projects</div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {projects.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Total Words Drafted</div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {totalWords.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Storyboard Scenes</div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {totalScenes}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Connected BYOK Vaults</div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {verifiedByokCount} / {providers.length || 11}
            </div>
          </div>
        </div>

        {/* Recent Projects Grid with Search, Sort & Filter */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Projects
            </h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects..."
                  className="pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                aria-label="Filter by project type"
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-900 dark:text-white"
              >
                <option value="all">All types</option>
                {(['story', 'document', 'storyboard', 'comic', 'image', 'audio', 'video'] as ProjectType[]).map(
                  (t) => (
                    <option key={t} value={t}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </option>
                  ),
                )}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'title' | 'words')}
                aria-label="Sort projects"
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] text-slate-900 dark:text-white"
              >
                <option value="recent">Sort: Last modified</option>
                <option value="title">Sort: Title A–Z</option>
                <option value="words">Sort: Word count</option>
              </select>
            </div>
          </div>

          {loadingProjects ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-40 rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] animate-pulse p-5" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-10 text-center">
              <PenTool className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                {projects.length === 0 ? 'No projects yet' : 'No matching projects'}
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {projects.length === 0
                  ? 'Generate your first story, convert a PDF/DOCX document, or start from a template.'
                  : 'Try clearing your search or switching project type filter.'}
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <Link
                  to="/app/create"
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500"
                >
                  Create Story
                </Link>
                <Link
                  to="/app/templates"
                  className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-700 dark:text-slate-200"
                >
                  Browse Templates
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                      {proj.type} · {proj.wordCount} words · {proj.sceneCount} scenes · v{proj.version}
                    </div>
                    {renamingId === proj.id ? (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && void submitRename(proj.id)}
                          autoFocus
                          className="flex-1 px-2.5 py-1 text-sm rounded border border-violet-500 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => void submitRename(proj.id)}
                          className="px-2.5 py-1 text-xs font-medium rounded bg-violet-600 text-white"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {proj.title}
                      </h3>
                    )}
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {proj.summary || 'No summary added yet.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#1F2A44]">
                    <button
                      type="button"
                      onClick={() => handleOpenProject(proj)}
                      className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
                    >
                      Open in Studio
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startRename(proj)}
                        title="Rename project"
                        aria-label="Rename project"
                        className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-[#151E33]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void duplicateProject(proj)}
                        title="Duplicate project"
                        aria-label="Duplicate project"
                        className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-[#151E33]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(proj)}
                        title="Delete project"
                        aria-label="Delete project"
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Available AI Providers Overview */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Available AI Providers
            </h2>
            <Link to="/app/vault" className="text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline">
              Manage API Key Vault
            </Link>
          </div>
          <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {providers.map((prov) => {
              const vs = vaultStatuses.find((v) => v.provider === prov.id);
              const snap = usageSnapshots.find((q) => q.provider === prov.id);
              const statusLabel =
                prov.id === 'gemini'
                  ? vs?.verified
                    ? 'BYOK Verified + Server Default'
                    : 'Server Default Active (Text & TTS)'
                  : vs?.verified
                    ? `BYOK Verified (••${vs.last4})`
                    : prov.optionalKey
                      ? 'Ready (Free Key Optional)'
                      : 'Not Connected (Add Key in Vault)';
              return (
                <Link
                  key={prov.id}
                  to="/app/vault"
                  className="rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] p-4 hover:border-violet-500/50 transition-colors flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{prov.name}</div>
                      <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 shrink-0 text-right">
                        {prov.limitSpec.summary}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-cyan-700 dark:text-cyan-400">{statusLabel}</div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {prov.freeTierSummary}
                    </p>
                  </div>
                  {snap && <QuotaMeterBar snapshot={snap} compact />}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </StudioLayout>
  );
}
