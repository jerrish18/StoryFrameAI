import { Link, useLocation } from 'react-router-dom';

interface SubTab {
  label: string;
  to: string;
  matches: string[];
}

const GROUPS: Record<'story' | 'scenes' | 'audio', SubTab[]> = {
  story: [
    { label: 'Create from Idea', to: '/app/video/story', matches: ['/app/video/story', '/app/create'] },
    { label: 'Upload Document', to: '/app/document-to-story', matches: ['/app/document-to-story'] },
  ],
  scenes: [
    { label: 'Scene Board', to: '/app/video/scenes', matches: ['/app/video/scenes', '/app/storyboard'] },
    { label: 'Image Creator', to: '/app/images', matches: ['/app/images'] },
  ],
  audio: [
    { label: 'Project Narration', to: '/app/video/audio', matches: ['/app/video/audio', '/app/audio'] },
    { label: 'Text / Doc to Audio', to: '/app/free-audio', matches: ['/app/free-audio'] },
  ],
};

export function VideoStepSwitcher({ group }: { group: 'story' | 'scenes' | 'audio' }) {
  const { pathname } = useLocation();
  const tabs = GROUPS[group];

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#10141F] border border-slate-200 dark:border-[#242B3D]"
      role="tablist"
      aria-label={`${group} mode`}
    >
      {tabs.map((tab) => {
        const active = tab.matches.includes(pathname);
        return (
          <Link
            key={tab.to}
            to={tab.to}
            role="tab"
            aria-selected={active}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
              active
                ? 'bg-white dark:bg-[#141925] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
