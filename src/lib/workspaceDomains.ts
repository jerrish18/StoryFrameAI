import type { ComicPage, MusicTrackConfig, StoryProject } from '../types/storyframe';

export type WorkspaceDomain = 'video' | 'book' | 'music';

export const BOOK_WORKSPACE_TAG = 'book_workspace';
export const MUSIC_WORKSPACE_TAG = 'music_track';

export const DEFAULT_MUSIC_CONFIG: MusicTrackConfig = {
  source: 'synth',
  preset: 'ambient',
  bpm: 84,
  durationSec: 20,
  keyRoot: 'C',
  scale: 'major',
  density: 0.6,
  padLevel: 0.75,
  melodyLevel: 0.55,
  bassLevel: 0.45,
  rhythmLevel: 0.25,
  trimStartSec: 0,
  trimEndSec: 20,
  fadeInSec: 1.5,
  fadeOutSec: 2.5,
  gain: 1,
  playbackRate: 1,
  filterCutoffHz: 14000,
};

export function classifyProjectDomain(project: Pick<StoryProject, 'type' | 'narrationStyle'>): WorkspaceDomain {
  if (project.type === 'audio' || project.narrationStyle === MUSIC_WORKSPACE_TAG) {
    return 'music';
  }
  if (project.type === 'comic' || project.narrationStyle === BOOK_WORKSPACE_TAG) {
    return 'book';
  }
  return 'video';
}

export function getWorkspaceRouteForDomain(domain: WorkspaceDomain): string {
  if (domain === 'book') return '/app/book';
  if (domain === 'music') return '/app/music';
  return '/app/video';
}

export function getWorkspaceRouteForProject(project: Pick<StoryProject, 'type' | 'narrationStyle'>): string {
  return getWorkspaceRouteForDomain(classifyProjectDomain(project));
}

export function createBlankBookPage(pageNumber: number, overrides?: Partial<ComicPage>): ComicPage {
  return {
    id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    pageNumber,
    layout: '2-panel',
    bookLayout: pageNumber === 1 ? 'cover' : 'image_top',
    title: pageNumber === 1 ? 'Cover Page' : `Page ${pageNumber}`,
    bodyText: '',
    caption: '',
    imagePrompt: '',
    panels: [],
    ...overrides,
  };
}

export function renumberBookPages(pages: ComicPage[]): ComicPage[] {
  return pages.map((page, index) => ({ ...page, pageNumber: index + 1 }));
}

export function serializeMusicConfig(config: MusicTrackConfig): string {
  return JSON.stringify(config);
}

export function parseMusicConfig(storyBody?: string): MusicTrackConfig {
  if (!storyBody) return { ...DEFAULT_MUSIC_CONFIG };
  try {
    const parsed = JSON.parse(storyBody) as Partial<MusicTrackConfig>;
    if (parsed && typeof parsed === 'object') {
      const durationSec = clampNum(parsed.durationSec, 4, 180, DEFAULT_MUSIC_CONFIG.durationSec);
      const rawDurationSec = clampNum(parsed.rawDurationSec ?? durationSec, 1, 600, durationSec);
      const trimStartSec = clampNum(parsed.trimStartSec, 0, Math.max(0, rawDurationSec - 0.5), 0);
      const trimEndSec = clampNum(parsed.trimEndSec ?? rawDurationSec, trimStartSec + 0.5, rawDurationSec, rawDurationSec);
      return {
        ...DEFAULT_MUSIC_CONFIG,
        ...parsed,
        source: parsed.source === 'upload' ? 'upload' : 'synth',
        bpm: clampNum(parsed.bpm, 50, 180, DEFAULT_MUSIC_CONFIG.bpm),
        durationSec,
        rawDurationSec,
        density: clampNum(parsed.density, 0.2, 1, DEFAULT_MUSIC_CONFIG.density),
        padLevel: clampNum(parsed.padLevel, 0, 1, DEFAULT_MUSIC_CONFIG.padLevel),
        melodyLevel: clampNum(parsed.melodyLevel, 0, 1, DEFAULT_MUSIC_CONFIG.melodyLevel),
        bassLevel: clampNum(parsed.bassLevel, 0, 1, DEFAULT_MUSIC_CONFIG.bassLevel),
        rhythmLevel: clampNum(parsed.rhythmLevel, 0, 1, DEFAULT_MUSIC_CONFIG.rhythmLevel),
        trimStartSec,
        trimEndSec,
        fadeInSec: clampNum(parsed.fadeInSec, 0, 10, DEFAULT_MUSIC_CONFIG.fadeInSec),
        fadeOutSec: clampNum(parsed.fadeOutSec, 0, 10, DEFAULT_MUSIC_CONFIG.fadeOutSec),
        gain: clampNum(parsed.gain, 0.1, 2, DEFAULT_MUSIC_CONFIG.gain),
        playbackRate: clampNum(parsed.playbackRate, 0.5, 2, DEFAULT_MUSIC_CONFIG.playbackRate),
        filterCutoffHz: clampNum(parsed.filterCutoffHz, 400, 18000, DEFAULT_MUSIC_CONFIG.filterCutoffHz),
      };
    }
  } catch {
    // Non-JSON legacy audio project body
  }
  return { ...DEFAULT_MUSIC_CONFIG };
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
