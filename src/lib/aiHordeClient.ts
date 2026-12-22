import { apiRequest } from './apiClient';

export interface AiHordeModelInfo {
  name: string;
  count: number;
  queued: number;
  eta: number;
  performance: number;
}

export interface AiHordeQuotaInfo {
  uid: string;
  dateUtc: string;
  used: number;
  limit: number;
  remaining: number;
  usingByok: boolean;
}

export type AiHordeJobPhase =
  | 'idle'
  | 'submitting'
  | 'queued'
  | 'generating'
  | 'fetching'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AiHordeProgressUpdate {
  jobId?: string;
  phase: AiHordeJobPhase;
  queuePosition: number | null;
  waitTimeSec: number | null;
  isPossible: boolean;
  message?: string;
  quota?: AiHordeQuotaInfo;
}

export interface AiHordeRequestOptions {
  prompt: string;
  negativePrompt?: string;
  style?: string;
  aspectRatio?: '16:9' | '9:16' | '4:3' | '3:4' | '1:1';
  model?: string;
  steps?: number;
  cfgScale?: number;
  samplerName?: string;
  seed?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress?: (update: AiHordeProgressUpdate) => void;
  onJobCreated?: (jobId: string) => void;
}

export interface AiHordeCompletedResult {
  jobId: string;
  dataUrl: string;
  mimeType: string;
  seed: string;
  model: string;
  workerName?: string;
  usesAnonymous: boolean;
  quota: AiHordeQuotaInfo;
}

interface CheckResponse {
  id: string;
  done: boolean;
  faulted: boolean;
  waiting: number;
  processing: number;
  finished: number;
  queuePosition: number | null;
  waitTimeSec: number | null;
  isPossible: boolean;
  usesAnonymous: boolean;
  quota: AiHordeQuotaInfo;
}

interface StatusResponse extends CheckResponse {
  generations: Array<{
    img: string;
    seed: string;
    model: string;
    workerName?: string;
    censored: boolean;
    isDataUrl: boolean;
  }>;
  message?: string;
}

export async function fetchAiHordeModels(forceRefresh = false): Promise<{
  models: AiHordeModelInfo[];
  live: boolean;
  fetchedAt: string;
}> {
  return apiRequest(`/api/ai/horde/models${forceRefresh ? '?refresh=1' : ''}`, {
    requireAuthToken: false,
  });
}

export async function fetchAiHordeQuota(): Promise<AiHordeQuotaInfo> {
  const res = await apiRequest<{ quota: AiHordeQuotaInfo }>('/api/ai/horde/quota');
  return res.quota;
}

export async function cancelAiHordeJobClient(jobId: string): Promise<AiHordeQuotaInfo | undefined> {
  try {
    const res = await apiRequest<{ ok: boolean; quota?: AiHordeQuotaInfo }>(
      `/api/ai/horde/cancel/${encodeURIComponent(jobId)}`,
      { method: 'DELETE' },
    );
    return res.quota;
  } catch {
    return undefined;
  }
}

export function isSafeUserImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const normalized = h.startsWith('::ffff:') ? h.slice(7) : h;
    if (
      !h ||
      h === 'localhost' ||
      h === '::1' ||
      h === '::' ||
      h === '0.0.0.0' ||
      h.endsWith('.local') ||
      /^127\./.test(normalized) ||
      /^10\./.test(normalized) ||
      /^192\.168\./.test(normalized) ||
      /^169\.254\./.test(normalized) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized) ||
      /^f[cd][0-9a-f]{2}:/i.test(h) ||
      /^fe80:/i.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Cancelled', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function generateImageWithAiHorde(
  options: AiHordeRequestOptions,
): Promise<AiHordeCompletedResult> {
  const {
    signal,
    onProgress,
    onJobCreated,
    timeoutMs = 180_000,
    ...submitFields
  } = options;

  onProgress?.({
    phase: 'submitting',
    queuePosition: null,
    waitTimeSec: null,
    isPossible: true,
    message: 'Sending request to AI Horde...',
  });

  const submitted = await apiRequest<{
    id: string;
    usesAnonymous: boolean;
    model: string;
    message?: string;
    quota: AiHordeQuotaInfo;
  }>('/api/ai/horde/submit', {
    method: 'POST',
    body: submitFields,
    signal,
  });

  const jobId = submitted.id;
  onJobCreated?.(jobId);

  const startedAt = Date.now();
  let attempt = 0;

  try {
    while (Date.now() - startedAt < timeoutMs) {
      if (signal?.aborted) {
        await cancelAiHordeJobClient(jobId);
        throw new DOMException('Cancelled', 'AbortError');
      }

      // Progressive backoff: 2.5s -> 3.5s -> 5s -> 6s cap
      const delayMs = attempt === 0 ? 2000 : attempt < 3 ? 3000 : attempt < 6 ? 4500 : 6000;
      await waitWithAbort(delayMs, signal);
      attempt += 1;

      const check = await apiRequest<CheckResponse>(
        `/api/ai/horde/check/${encodeURIComponent(jobId)}`,
        { signal },
      );

      if (!check.isPossible && !check.done) {
        await cancelAiHordeJobClient(jobId);
        throw new Error(
          'No active AI Horde workers currently match this model or size. Try Auto mode or another aspect ratio.',
        );
      }

      if (check.faulted) {
        throw new Error('The AI Horde worker reported a generation error. Please retry.');
      }

      if (check.done) {
        break;
      }

      const phase: AiHordeJobPhase = check.processing > 0 ? 'generating' : 'queued';
      onProgress?.({
        jobId,
        phase,
        queuePosition: check.queuePosition,
        waitTimeSec: check.waitTimeSec,
        isPossible: check.isPossible,
        quota: check.quota,
        message:
          phase === 'generating'
            ? 'Worker is rendering your image...'
            : check.queuePosition !== null
              ? `Queued at position #${check.queuePosition}`
              : 'Waiting in free community queue...',
      });
    }

    if (Date.now() - startedAt >= timeoutMs) {
      await cancelAiHordeJobClient(jobId);
      throw new Error(
        'AI Horde timed out waiting for a free worker. Please retry or try Auto model mode.',
      );
    }

    onProgress?.({
      jobId,
      phase: 'fetching',
      queuePosition: 0,
      waitTimeSec: 0,
      isPossible: true,
      message: 'Retrieving finished image...',
    });

    const status = await apiRequest<StatusResponse>(
      `/api/ai/horde/status/${encodeURIComponent(jobId)}`,
      { signal },
    );

    if (status.faulted) {
      throw new Error(status.message || 'AI Horde generation faulted. Please try again.');
    }

    const usable = status.generations.find((g) => !g.censored);
    if (!usable) {
      if (status.generations.some((g) => g.censored)) {
        throw new Error('Generated image was filtered by safety rules. Try adjusting your prompt.');
      }
      throw new Error('No image was returned by the worker. Please retry.');
    }

    let dataUrl = usable.img;
    let mimeType = 'image/webp';

    if (!usable.isDataUrl) {
      const fetched = await apiRequest<{ dataUrl: string; mimeType: string }>(
        '/api/ai/horde/fetch',
        {
          method: 'POST',
          body: { url: usable.img },
          signal,
        },
      );
      dataUrl = fetched.dataUrl;
      mimeType = fetched.mimeType;
    } else if (dataUrl.startsWith('data:')) {
      const match = dataUrl.match(/^data:([^;]+);/);
      if (match) mimeType = match[1];
    }

    onProgress?.({
      jobId,
      phase: 'completed',
      queuePosition: 0,
      waitTimeSec: 0,
      isPossible: true,
      quota: status.quota,
      message: 'Image ready.',
    });

    return {
      jobId,
      dataUrl,
      mimeType,
      seed: usable.seed,
      model: usable.model,
      workerName: usable.workerName,
      usesAnonymous: status.usesAnonymous,
      quota: status.quota,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      await cancelAiHordeJobClient(jobId);
      onProgress?.({
        jobId,
        phase: 'cancelled',
        queuePosition: null,
        waitTimeSec: null,
        isPossible: true,
        message: 'Generation cancelled.',
      });
    }
    throw err;
  }
}

export function buildConsistentScenePrompt(
  scenePrompt: string,
  style?: string,
  characters?: Array<{ name: string; visualDescription?: string }>,
): string {
  const parts: string[] = [];
  const base = scenePrompt.trim();
  if (base) parts.push(base);
  if (characters && characters.length > 0) {
    const desc = characters
      .filter((c) => c.name.trim() && c.visualDescription?.trim())
      .slice(0, 3)
      .map((c) => `${c.name.trim()}: ${c.visualDescription!.trim()}`)
      .join('; ');
    if (desc && !base.toLowerCase().includes(characters[0].name.trim().toLowerCase())) {
      parts.push(`Characters (${desc})`);
    }
  }
  if (style && style.trim() && !base.toLowerCase().includes(style.trim().toLowerCase())) {
    parts.push(`${style.trim()} style`);
  }
  return parts.join(', ');
}
