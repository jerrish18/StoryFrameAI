import { getVaultCredentials, redactApiSecrets } from './keyVault.ts';

export const AI_HORDE_BASE_URL = 'https://aihorde.net/api/v2';
export const AI_HORDE_ANONYMOUS_KEY = '0000000000';
export const AI_HORDE_CLIENT_AGENT =
  process.env.AI_HORDE_CLIENT_AGENT?.trim() ||
  'StoryFrameAI:1.0.0:https://storyframe-ai.ai.studio';

const DEFAULT_DAILY_FREE_LIMIT = 20;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
const JOB_TTL_MS = 30 * 60 * 1000;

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

export interface AiHordeSubmitInput {
  prompt: string;
  negativePrompt?: string;
  style?: string;
  aspectRatio?: string;
  model?: string;
  steps?: number;
  cfgScale?: number;
  samplerName?: string;
  seed?: string;
  width?: number;
  height?: number;
}

export interface AiHordeCheckResult {
  id: string;
  done: boolean;
  faulted: boolean;
  waiting: number;
  processing: number;
  restarted: number;
  finished: number;
  queuePosition: number | null;
  waitTimeSec: number | null;
  isPossible: boolean;
  usesAnonymous: boolean;
  quota: AiHordeQuotaInfo;
}

export interface AiHordeGenerationItem {
  img: string;
  seed: string;
  model: string;
  workerName?: string;
  censored: boolean;
  isDataUrl: boolean;
}

export interface AiHordeStatusResult extends AiHordeCheckResult {
  generations: AiHordeGenerationItem[];
  message?: string;
}

interface TrackedJob {
  id: string;
  uid: string;
  usesAnonymous: boolean;
  apiKeyUsed: string;
  counted: boolean;
  model: string;
  prompt: string;
  createdAt: number;
}

let dailyFreeLimit = Math.max(
  1,
  Math.min(500, Number(process.env.AI_HORDE_DAILY_LIMIT) || DEFAULT_DAILY_FREE_LIMIT),
);

const dailyUsage = new Map<string, number>(); // key: `${uid}::${dateUtc}`
const trackedJobs = new Map<string, TrackedJob>();
let cachedModels: { items: AiHordeModelInfo[]; fetchedAt: number; live: boolean } | null = null;

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function usageKey(uid: string, dateUtc = todayUtcKey()): string {
  return `${uid}::${dateUtc}`;
}

function pruneOldJobs(): void {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, job] of trackedJobs.entries()) {
    if (job.createdAt < cutoff) {
      trackedJobs.delete(id);
    }
  }
}

export function getAiHordeDailyLimit(): number {
  return dailyFreeLimit;
}

export function setAiHordeDailyLimit(nextLimit: number): number {
  const clamped = Math.max(1, Math.min(500, Math.round(nextLimit)));
  dailyFreeLimit = clamped;
  return dailyFreeLimit;
}

export function resolveAiHordeApiKey(uid: string): { apiKey: string; usesAnonymous: boolean } {
  const vault = getVaultCredentials(uid, 'aihorde');
  if (vault?.verified && vault.apiKey.trim().length >= 6) {
    return { apiKey: vault.apiKey.trim(), usesAnonymous: false };
  }
  return { apiKey: AI_HORDE_ANONYMOUS_KEY, usesAnonymous: true };
}

export function getAiHordeQuota(uid: string): AiHordeQuotaInfo {
  const dateUtc = todayUtcKey();
  const used = dailyUsage.get(usageKey(uid, dateUtc)) || 0;
  const { usesAnonymous } = resolveAiHordeApiKey(uid);
  return {
    uid,
    dateUtc,
    used,
    limit: dailyFreeLimit,
    remaining: Math.max(0, dailyFreeLimit - used),
    usingByok: !usesAnonymous,
  };
}

function incrementAnonymousUsage(uid: string): AiHordeQuotaInfo {
  const dateUtc = todayUtcKey();
  const key = usageKey(uid, dateUtc);
  const next = (dailyUsage.get(key) || 0) + 1;
  dailyUsage.set(key, next);
  return getAiHordeQuota(uid);
}

export function mapAspectRatioToHordeSize(aspectRatio?: string): { width: number; height: number } {
  // Multiples of 64 kept safely within anonymous free-worker sweet spot (<= 1024px)
  switch (aspectRatio) {
    case '16:9':
      return { width: 768, height: 448 };
    case '9:16':
      return { width: 448, height: 768 };
    case '4:3':
      return { width: 640, height: 512 };
    case '3:4':
      return { width: 512, height: 640 };
    case '1:1':
    default:
      return { width: 512, height: 512 };
  }
}

export function sanitizeHordeDimension(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(256, Math.min(1024, Math.round(n / 64) * 64));
  return clamped;
}

export function sanitizeHordeJobId(rawId: string): string {
  const clean = rawId.trim();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(clean)) {
    throw new Error('Invalid AI Horde job identifier.');
  }
  return clean;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h === '::1' || h === '::' || h === '0.0.0.0' || h.endsWith('.local')) {
    return true;
  }
  const normalized = h.startsWith('::ffff:') ? h.slice(7) : h;
  if (/^127\./.test(normalized)) return true;
  if (/^10\./.test(normalized)) return true;
  if (/^192\.168\./.test(normalized)) return true;
  if (/^169\.254\./.test(normalized)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized)) return true;
  if (/^f[cd][0-9a-f]{2}:/i.test(h) || /^fe80:/i.test(h)) return true;
  return false;
}

const ALLOWED_HORDE_IMAGE_HOST_SUFFIXES = [
  '.r2.cloudflarestorage.com',
  '.aihorde.net',
  '.stablehorde.net',
  '.dbzer0.com',
  'aihorde.net',
  'stablehorde.net',
];

export function isAllowedHordeImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLoopbackHost(host)) return false;
    return ALLOWED_HORDE_IMAGE_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix,
    );
  } catch {
    return false;
  }
}

export function isAllowedExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

const FALLBACK_MODELS: AiHordeModelInfo[] = [
  { name: 'ICBINP - I Cant Believe Its Not Photography', count: 1, queued: 0, eta: 30, performance: 0 },
  { name: 'Dreamshaper', count: 1, queued: 0, eta: 30, performance: 0 },
  { name: 'AlbedoBase XL (SDXL)', count: 1, queued: 0, eta: 45, performance: 0 },
  { name: 'Deliberate', count: 1, queued: 0, eta: 30, performance: 0 },
  { name: 'Anything Diffusion', count: 1, queued: 0, eta: 30, performance: 0 },
];

const ALLOWED_SAMPLERS = new Set([
  'k_euler',
  'k_euler_a',
  'k_dpm_2_a',
  'k_dpm_2',
  'k_heun',
  'k_lms',
  'k_dpm_fast',
  'k_dpm_adaptive',
  'k_dpmpp_2s_a',
  'k_dpmpp_2m',
  'k_dpmpp_sde',
  'dpmsolver',
  'DDIM',
]);

function hordeHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    apikey: apiKey,
    'Client-Agent': AI_HORDE_CLIENT_AGENT,
  };
}

function buildFinalPrompt(prompt: string, style?: string, negativePrompt?: string): string {
  const cleanPrompt = prompt.trim();
  const cleanStyle = style?.trim();
  const styled =
    cleanStyle && cleanStyle.toLowerCase() !== 'none' && !cleanPrompt.toLowerCase().includes(cleanStyle.toLowerCase())
      ? `${cleanPrompt}, ${cleanStyle}`
      : cleanPrompt;
  const cleanNeg = negativePrompt?.trim() || 'blurry, low quality, watermark, signature, distorted anatomy';
  return `${styled} ### ${cleanNeg}`;
}

function parseErrorMessage(rawText: string, status: number): string {
  try {
    const parsed = JSON.parse(rawText) as { message?: string; rc?: string };
    if (parsed.message) return redactApiSecrets(parsed.message);
    if (parsed.rc) return `AI Horde rejected the request (${parsed.rc}).`;
  } catch {
    // plain text
  }
  if (status === 429) {
    return 'AI Horde is busy right now (rate limit reached). Wait a few seconds and try again.';
  }
  if (status === 401 || status === 403) {
    return 'AI Horde rejected the API key. Switch to free anonymous access or re-verify your key in Provider Settings.';
  }
  if (status === 503 || status === 502 || status === 504) {
    return 'AI Horde is temporarily unavailable. Please retry shortly or pick another provider.';
  }
  return `AI Horde returned HTTP ${status}.`;
}

export async function getAiHordeModels(forceRefresh = false): Promise<{
  models: AiHordeModelInfo[];
  live: boolean;
  fetchedAt: string;
}> {
  if (!forceRefresh && cachedModels && Date.now() - cachedModels.fetchedAt < MODEL_CACHE_TTL_MS) {
    return {
      models: cachedModels.items,
      live: cachedModels.live,
      fetchedAt: new Date(cachedModels.fetchedAt).toISOString(),
    };
  }

  try {
    const resp = await fetch(`${AI_HORDE_BASE_URL}/status/models?type=image`, {
      method: 'GET',
      headers: {
        'Client-Agent': AI_HORDE_CLIENT_AGENT,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const raw = (await resp.json()) as Array<{
      name?: string;
      count?: number;
      queued?: number;
      eta?: number;
      performance?: number;
      type?: string;
    }>;
    const filtered = (Array.isArray(raw) ? raw : [])
      .filter((m) => typeof m.name === 'string' && m.name.trim().length > 0 && Number(m.count) > 0)
      .map((m) => ({
        name: String(m.name),
        count: Math.max(0, Number(m.count) || 0),
        queued: Math.max(0, Number(m.queued) || 0),
        eta: Math.max(0, Math.round(Number(m.eta) || 0)),
        performance: Number(m.performance) || 0,
      }))
      .sort((a, b) => b.count - a.count || a.eta - b.eta)
      .slice(0, 40);

    const items = filtered.length > 0 ? filtered : FALLBACK_MODELS;
    cachedModels = { items, fetchedAt: Date.now(), live: filtered.length > 0 };
    return {
      models: items,
      live: filtered.length > 0,
      fetchedAt: new Date(cachedModels.fetchedAt).toISOString(),
    };
  } catch {
    return {
      models: cachedModels?.items || FALLBACK_MODELS,
      live: false,
      fetchedAt: new Date(cachedModels?.fetchedAt || Date.now()).toISOString(),
    };
  }
}

export async function submitAiHordeJob(
  uid: string,
  input: AiHordeSubmitInput,
): Promise<{
  id: string;
  usesAnonymous: boolean;
  model: string;
  message?: string;
  quota: AiHordeQuotaInfo;
}> {
  pruneOldJobs();
  const { apiKey, usesAnonymous } = resolveAiHordeApiKey(uid);
  const quotaBefore = getAiHordeQuota(uid);

  if (usesAnonymous && quotaBefore.remaining <= 0) {
    throw new Error(
      `Daily free image allowance reached (${quotaBefore.used}/${quotaBefore.limit}). Try again tomorrow (UTC) or add an optional key in Provider Settings.`,
    );
  }

  const defaults = mapAspectRatioToHordeSize(input.aspectRatio);
  const width = input.width ? sanitizeHordeDimension(input.width, defaults.width) : defaults.width;
  const height = input.height ? sanitizeHordeDimension(input.height, defaults.height) : defaults.height;
  // Anonymous requests stay within common fast worker limits (<= 30 steps) unless BYOK
  const maxSteps = usesAnonymous ? 30 : 50;
  const steps = Math.max(10, Math.min(maxSteps, Math.round(Number(input.steps) || 24)));
  const cfgScale = Math.max(1, Math.min(20, Number(input.cfgScale) || 7));
  const samplerName =
    input.samplerName && ALLOWED_SAMPLERS.has(input.samplerName) ? input.samplerName : 'k_euler';
  const requestedModel = input.model?.trim();
  const models =
    requestedModel && requestedModel !== 'auto' && requestedModel !== 'aihorde-auto'
      ? [requestedModel]
      : undefined;

  const params: Record<string, unknown> = {
    sampler_name: samplerName,
    cfg_scale: cfgScale,
    width,
    height,
    steps,
    n: 1,
  };
  if (input.seed && input.seed.trim()) {
    params.seed = input.seed.trim().slice(0, 32);
  }

  const payload: Record<string, unknown> = {
    prompt: buildFinalPrompt(input.prompt, input.style, input.negativePrompt),
    params,
    nsfw: false,
    censor_nsfw: true,
    trusted_workers: false,
    slow_workers: true,
    r2: true,
    shared: false,
    ...(models ? { models } : {}),
  };

  const resp = await fetch(`${AI_HORDE_BASE_URL}/generate/async`, {
    method: 'POST',
    headers: hordeHeaders(apiKey),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  });

  const rawText = await resp.text();
  if (!resp.ok) {
    throw new Error(parseErrorMessage(rawText, resp.status));
  }

  const parsed = JSON.parse(rawText) as { id?: string; message?: string };
  if (!parsed.id) {
    throw new Error('AI Horde did not return a job ID.');
  }

  const jobId = sanitizeHordeJobId(parsed.id);
  const chosenModel = models?.[0] || 'auto';
  trackedJobs.set(jobId, {
    id: jobId,
    uid,
    usesAnonymous,
    apiKeyUsed: apiKey,
    counted: false,
    model: chosenModel,
    prompt: input.prompt.trim().slice(0, 400),
    createdAt: Date.now(),
  });

  return {
    id: jobId,
    usesAnonymous,
    model: chosenModel,
    message: parsed.message,
    quota: getAiHordeQuota(uid),
  };
}

function getOwnedJob(uid: string, rawJobId: string): TrackedJob {
  const id = sanitizeHordeJobId(rawJobId);
  const job = trackedJobs.get(id);
  if (!job || job.uid !== uid) {
    throw new Error('Generation job not found or belongs to another user session.');
  }
  return job;
}

export async function checkAiHordeJob(uid: string, rawJobId: string): Promise<AiHordeCheckResult> {
  const job = getOwnedJob(uid, rawJobId);
  const resp = await fetch(`${AI_HORDE_BASE_URL}/generate/check/${encodeURIComponent(job.id)}`, {
    method: 'GET',
    headers: {
      'Client-Agent': AI_HORDE_CLIENT_AGENT,
      apikey: job.apiKeyUsed,
    },
    signal: AbortSignal.timeout(15_000),
  });

  const rawText = await resp.text();
  if (!resp.ok) {
    throw new Error(parseErrorMessage(rawText, resp.status));
  }
  const data = JSON.parse(rawText) as {
    done?: boolean;
    faulted?: boolean;
    waiting?: number;
    processing?: number;
    restarted?: number;
    finished?: number;
    queue_position?: number;
    wait_time?: number;
    is_possible?: boolean;
  };

  return {
    id: job.id,
    done: Boolean(data.done),
    faulted: Boolean(data.faulted),
    waiting: Math.max(0, Number(data.waiting) || 0),
    processing: Math.max(0, Number(data.processing) || 0),
    restarted: Math.max(0, Number(data.restarted) || 0),
    finished: Math.max(0, Number(data.finished) || 0),
    queuePosition: typeof data.queue_position === 'number' ? data.queue_position : null,
    waitTimeSec: typeof data.wait_time === 'number' ? Math.max(0, data.wait_time) : null,
    isPossible: data.is_possible !== false,
    usesAnonymous: job.usesAnonymous,
    quota: getAiHordeQuota(uid),
  };
}

export async function getAiHordeJobStatus(uid: string, rawJobId: string): Promise<AiHordeStatusResult> {
  const job = getOwnedJob(uid, rawJobId);
  const resp = await fetch(`${AI_HORDE_BASE_URL}/generate/status/${encodeURIComponent(job.id)}`, {
    method: 'GET',
    headers: {
      'Client-Agent': AI_HORDE_CLIENT_AGENT,
      apikey: job.apiKeyUsed,
    },
    signal: AbortSignal.timeout(20_000),
  });

  const rawText = await resp.text();
  if (!resp.ok) {
    throw new Error(parseErrorMessage(rawText, resp.status));
  }
  const data = JSON.parse(rawText) as {
    done?: boolean;
    faulted?: boolean;
    waiting?: number;
    processing?: number;
    restarted?: number;
    finished?: number;
    queue_position?: number;
    wait_time?: number;
    is_possible?: boolean;
    message?: string;
    generations?: Array<{
      img?: string;
      seed?: string | number;
      model?: string;
      worker_name?: string;
      censored?: boolean;
    }>;
  };

  const generations: AiHordeGenerationItem[] = (Array.isArray(data.generations) ? data.generations : [])
    .filter((g) => typeof g.img === 'string' && g.img.length > 0)
    .map((g) => {
      const rawImg = String(g.img);
      const isHttps = rawImg.startsWith('https://');
      const img = isHttps
        ? rawImg
        : rawImg.startsWith('data:image/')
          ? rawImg
          : `data:image/webp;base64,${rawImg}`;
      return {
        img,
        seed: String(g.seed ?? ''),
        model: String(g.model ?? job.model),
        workerName: g.worker_name ? String(g.worker_name) : undefined,
        censored: Boolean(g.censored),
        isDataUrl: !isHttps,
      };
    });

  // Charge anonymous daily quota ONLY once on a completed, uncensored, non-faulted output
  let quota = getAiHordeQuota(uid);
  const hasUsableImage = generations.some((g) => !g.censored);
  if (job.usesAnonymous && !job.counted && data.done && !data.faulted && hasUsableImage) {
    job.counted = true;
    quota = incrementAnonymousUsage(uid);
  }

  return {
    id: job.id,
    done: Boolean(data.done),
    faulted: Boolean(data.faulted),
    waiting: Math.max(0, Number(data.waiting) || 0),
    processing: Math.max(0, Number(data.processing) || 0),
    restarted: Math.max(0, Number(data.restarted) || 0),
    finished: Math.max(0, Number(data.finished) || 0),
    queuePosition: typeof data.queue_position === 'number' ? data.queue_position : null,
    waitTimeSec: typeof data.wait_time === 'number' ? Math.max(0, data.wait_time) : null,
    isPossible: data.is_possible !== false,
    usesAnonymous: job.usesAnonymous,
    quota,
    generations,
    message: data.message ? redactApiSecrets(data.message) : undefined,
  };
}

export async function cancelAiHordeJob(uid: string, rawJobId: string): Promise<{ ok: boolean; quota: AiHordeQuotaInfo }> {
  const job = getOwnedJob(uid, rawJobId);
  try {
    await fetch(`${AI_HORDE_BASE_URL}/generate/status/${encodeURIComponent(job.id)}`, {
      method: 'DELETE',
      headers: {
        'Client-Agent': AI_HORDE_CLIENT_AGENT,
        apikey: job.apiKeyUsed,
      },
      signal: AbortSignal.timeout(12_000),
    });
  } finally {
    trackedJobs.delete(job.id);
  }
  return { ok: true, quota: getAiHordeQuota(uid) };
}

export async function fetchAiHordeImageAsDataUrl(
  uid: string,
  imageUrl: string,
): Promise<{ dataUrl: string; mimeType: string }> {
  // Require authenticated user
  if (!uid) {
    throw new Error('Authentication required.');
  }
  if (!isAllowedHordeImageUrl(imageUrl)) {
    throw new Error('Image URL host is not an allowlisted AI Horde storage domain.');
  }

  const resp = await fetch(imageUrl, {
    method: 'GET',
    headers: { 'Client-Agent': AI_HORDE_CLIENT_AGENT },
    signal: AbortSignal.timeout(20_000),
  });
  if (!resp.ok) {
    throw new Error(`Could not download generated image (HTTP ${resp.status}).`);
  }
  const contentType = (resp.headers.get('content-type') || 'image/webp').split(';')[0].trim().toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType)) {
    throw new Error('Generated asset did not return a supported image format.');
  }
  const arr = await resp.arrayBuffer();
  if (arr.byteLength === 0 || arr.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Generated image exceeded the maximum allowed size (10 MB).');
  }
  const base64 = Buffer.from(arr).toString('base64');
  return {
    dataUrl: `data:${contentType};base64,${base64}`,
    mimeType: contentType,
  };
}

export function resetAiHordeStateForTests(): void {
  dailyUsage.clear();
  trackedJobs.clear();
  cachedModels = null;
  dailyFreeLimit = DEFAULT_DAILY_FREE_LIMIT;
}
