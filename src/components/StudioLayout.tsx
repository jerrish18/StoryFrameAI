import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Clapperboard,
  FileText,
  Film,
  FolderKanban,
  Headphones,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  PenTool,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { AdSlot } from './AdSlot';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useProjects } from '../context/ProjectContext';
import { useToast } from '../context/ToastContext';

interface NavGroup {
  label: string;
  items: Array<{ label: string; to: string; icon: React.ComponentType<{ className?: string }> }>;
}

export function StudioLayout({
  title,
  children,
  rightPanel,
}: {
  title: string;
  children: React.ReactNode;
  rightPanel?: React.ReactNode;
}) {
  const { user, profile, isAdmin, adminConfig, logout, resendVerificationEmail, refreshUserSession } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { activeProject, savingState, saveNow } = useProjects();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navGroups: NavGroup[] = [
    {
      label: 'Workspace',
      items: [
        { label: 'Dashboard', to: '/app', icon: LayoutDashboard },
        { label: 'My Projects', to: '/app/projects', icon: FolderKanban },
        { label: 'Templates', to: '/app/templates', icon: LayoutGrid },
      ],
    },
    {
      label: 'Create & Write',
      items: [
        { label: 'Create Story', to: '/app/create', icon: Sparkles },
        { label: 'Document to Story', to: '/app/document-to-story', icon: FileText },
        { label: 'Story Editor', to: '/app/editor', icon: PenTool },
      ],
    },
    {
      label: 'Visual & Media Studios',
      items: [
        { label: 'Storyboard Studio', to: '/app/storyboard', icon: Clapperboard },
        { label: 'Comic Creator', to: '/app/comic', icon: BookOpen },
        { label: 'Story Image Studio', to: '/app/images', icon: ImageIcon },
        { label: 'Text-to-Audio Studio', to: '/app/audio', icon: Volume2 },
        { label: 'Video Studio', to: '/app/video', icon: Film },
      ],
    },
    {
      label: 'Free Audio',
      items: [
        { label: 'Free Audio Generator', to: '/app/free-audio', icon: Headphones },
      ],
    },
    {
      label: 'Account & Providers',
      items: [
        { label: 'API Key Vault', to: '/app/vault', icon: KeyRound },
        { label: 'Settings', to: '/app/settings', icon: Settings },
        { label: 'Account Profile', to: '/app/profile', icon: User },
        { label: 'Help & Feedback', to: '/app/help', icon: HelpCircle },
      ],
    },
  ];

  if (isAdmin) {
    navGroups.push({
      label: 'Administration',
      items: [{ label: 'Admin Panel', to: '/app/admin', icon: ShieldCheck }],
    });
  }

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  const handleResendVerification = async () => {
    try {
      await resendVerificationEmail();
      notify('Verification email sent. Check your inbox.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send email.', 'error');
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B1120] border-r border-slate-200 dark:border-[#1F2A44]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-[#1F2A44]">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap font-display"
        >
          <BrandLogo className="w-6 h-6 shrink-0" />
          <span>StoryFrame AI</span>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-[#1F2A44] space-y-3">
        <AdSlot compact />
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-62 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-68 max-w-[85vw] h-full">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close overlay"
            onClick={() => setDrawerOpen(false)}
            className="flex-1 bg-slate-950/60"
          />
        </div>
      )}

      {/* Main Studio Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {adminConfig?.announcementEnabled && adminConfig.announcement && (
          <div className="bg-violet-600 text-white text-xs text-center px-4 py-1.5 font-medium">
            {adminConfig.announcement}
          </div>
        )}

        {user && !user.emailVerified && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              Verify your email ({user.email}) to activate Firestore cloud sync. Drafts are saved locally in the meantime.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResendVerification}
                className="underline font-medium whitespace-nowrap"
              >
                Resend verification
              </button>
              <button
                type="button"
                onClick={() => void refreshUserSession()}
                className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 font-medium whitespace-nowrap"
              >
                I verified
              </button>
            </div>
          </div>
        )}

        {/* Top Studio Bar */}
        <header className="h-16 sticky top-0 z-30 border-b border-slate-200 dark:border-[#1F2A44] bg-white/90 dark:bg-[#070B14]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open studio navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-[#1F2A44]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Studio / {title}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {activeProject ? activeProject.title : title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeProject && (
              <>
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                  {savingState === 'saving'
                    ? 'Saving...'
                    : savingState === 'saved'
                      ? 'Saved'
                      : savingState === 'local' ? 'On device' : savingState === 'error'
                        ? 'Save issue'
                        : `v${activeProject.version || 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => void saveNow('Manual snapshot')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] hover:bg-slate-100 dark:hover:bg-[#151E33] whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Save Snapshot</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/app/profile"
              className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#1F2A44] hover:bg-slate-100 dark:hover:bg-[#151E33] text-xs font-medium max-w-[160px]"
            >
              <span className="w-6 h-6 rounded-md bg-violet-600 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                {(profile?.displayName || user?.email || 'C').charAt(0).toUpperCase()}
              </span>
              <span className="truncate hidden sm:inline">
                {profile?.displayName || user?.email?.split('@')[0] || 'Creator'}
              </span>
            </Link>
          </div>
        </header>

        {/* Central Workspace + Optional Right Properties Panel */}
        <div className="flex-1 flex min-w-0">
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
            {children}
          </main>
          {rightPanel && (
            <aside className="hidden xl:block w-80 shrink-0 border-l border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0B1120] p-5">
              {rightPanel}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
