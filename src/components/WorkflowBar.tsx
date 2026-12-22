import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { StoryProject } from '../types/storyframe';

export interface VideoWorkflowStage {
  id: 'story' | 'edit' | 'scenes' | 'audio' | 'export';
  label: string;
  to: string;
  matches: string[];
  isDone: (project: StoryProject | null) => boolean;
}

const VIDEO_STAGES: VideoWorkflowStage[] = [
  {
    id: 'story',
    label: '1. Story',
    to: '/app/video/story',
    matches: ['/app/video/story', '/app/create', '/app/document-to-story'],
    isDone: (p) => Boolean(p && (p.storyBody?.trim() || p.sourceText?.trim())),
  },
  {
    id: 'edit',
    label: '2. Edit',
    to: '/app/video/edit',
    matches: ['/app/video/edit', '/app/editor'],
    isDone: (p) => Boolean(p && (p.wordCount || 0) >= 15),
  },
  {
    id: 'scenes',
    label: '3. Scenes',
    to: '/app/video/scenes',
    matches: ['/app/video/scenes', '/app/storyboard', '/app/images'],
    isDone: (p) => Boolean(p?.scenes && p.scenes.length > 0),
  },
  {
    id: 'audio',
    label: '4. Audio',
    to: '/app/video/audio',
    matches: ['/app/video/audio', '/app/audio', '/app/free-audio'],
    isDone: (p) =>
      Boolean(
        p?.videoSettings?.fullStoryAudioAssetId ||
          p?.videoSettings?.bgMusicAssetId ||
          p?.scenes?.some((s) => Boolean(s.audioAssetId)),
      ),
  },
  {
    id: 'export',
    label: '5. Preview & Export',
    to: '/app/video',
    matches: ['/app/video', '/app/video/export'],
    isDone: () => false,
  },
];

export const VIDEO_WORKFLOW_ROUTE_SET = new Set(VIDEO_STAGES.flatMap((s) => s.matches));

export function WorkflowBar({ activeProject }: { activeProject: StoryProject | null }) {
  const { pathname } = useLocation();
  const currentIdx = VIDEO_STAGES.findIndex((s) => s.matches.includes(pathname));
  if (currentIdx === -1) return null;

  const prevStage = currentIdx > 0 ? VIDEO_STAGES[currentIdx - 1] : null;
  const nextStage = currentIdx < VIDEO_STAGES.length - 1 ? VIDEO_STAGES[currentIdx + 1] : null;

  return (
    <div
      aria-label="Video workflow progress"
      className="border-b border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] px-4 sm:px-6"
    >
      <div className="max-w-7xl mx-auto min-h-[48px] py-1.5 flex items-center justify-between gap-3">
        <ol className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar min-w-0">
          {VIDEO_STAGES.map((stage, idx) => {
            const active = idx === currentIdx;
            const done = !active && stage.isDone(activeProject);
            return (
              <li key={stage.id} className="flex items-center shrink-0">
                <Link
                  to={stage.to}
                  aria-current={active ? 'step' : undefined}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : done
                        ? 'text-indigo-700 dark:text-indigo-300 hover:bg-slate-100 dark:hover:bg-[#1C2232]'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2232]'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  <span>{stage.label}</span>
                </Link>
                {idx < VIDEO_STAGES.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="mx-0.5 sm:mx-1 w-2 sm:w-4 h-px bg-slate-200 dark:bg-[#242B3D] shrink-0"
                  />
                )}
              </li>
            );
          })}
        </ol>

        <div className="flex items-center gap-1.5 shrink-0">
          {prevStage && (
            <Link
              to={prevStage.to}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-[#242B3D] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2232] whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Back</span>
            </Link>
          )}
          {nextStage && (
            <Link
              to={nextStage.to}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-indigo-600 hover:bg-indigo-500 text-white whitespace-nowrap"
            >
              <span className="hidden md:inline">Next: {nextStage.label.replace(/^\d+\.\s*/, '')}</span>
              <span className="md:hidden">Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
