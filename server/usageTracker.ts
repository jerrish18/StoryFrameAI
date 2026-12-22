import { loadState, saveState } from './storage.ts';
import { PROVIDERS, type ProviderId, type QuotaWindowType } from './modelRegistry.ts';

export interface LiveHeaderSnapshot {
  limitRequests?: number;
  remainingRequests?: number;
  limitTokens?: number;
  remainingTokens?: number;
  resetAt?: string;
  capturedAt: string;
}

export interface QuotaSnapshot {
  provider: ProviderId;
  providerName: string;
  windowLabel: string;
  windowType: QuotaWindowType;
  limitSummary: string;
  used: number;
  limit: number | null;
  remaining: number | null;
  percentUsed: number | null;
  unit: string;
  source: 'live_header' | 'app_tracked';
  resetAt: string | null;
  cooldownUntil: string | null;
  requestsThisMinute: number;
  requestsToday: number;
  requestsThisMonth: number;
  tokensThisMinute: number;
  estimatedNeuronsToday: number;
  lastModel: string | null;
  lastUpdatedAt: string | null;
  liveHeaders?: LiveHeaderSnapshot;
}

interface ProviderBucket {
  minuteKey: number;
  dayKey: string;
  monthKey: string;
  requestsThisMinute: number;
  tokensThisMinute: number;
  requestsToday: number;
  estimatedNeuronsToday: number;
  requestsThisMonth: number;
  cooldownUntilMs: number | null;
  lastModel: string | null;
  lastUpdatedAt: string | null;
  liveHeaders?: LiveHeaderSnapshot;
}

// Scoped strictly per authenticated UID and provider
const usageStore = new Map<string, ProviderBucket>();

function bucketKey(uid: string, provider: ProviderId): string {
  return `${uid}::${provider}`;
}

function currentMinuteKey(now = Date.now()): number {
  return Math.floor(now / 60_000);
}

function currentDayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function currentMonthKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 7);
}

function getNextUtcMidnightIso(now = Date.now()): string {
  const d = new Date(now);
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

function getNextUtcMonthIso(now = Date.now()): string {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() + 1, 1);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

function getNextMinuteIso(now = Date.now()): string {
  return new Date((Math.floor(now / 60_000) + 1) * 60_000).toISOString();
}

function ensureBucket(uid: string, provider: ProviderId, now = Date.now()): ProviderBucket {
  const key = bucketKey(uid, provider);
  const mk = currentMinuteKey(now);
  const dk = currentDayKey(now);
  const mok = currentMonthKey(now);
  let bucket = usageStore.get(key) ?? loadState<ProviderBucket | undefined>('usage:' + key, undefined);
  if (!bucket) {
    bucket = {
      minuteKey: mk,
      dayKey: dk,
      monthKey: mok,
      requestsThisMinute: 0,
      tokensThisMinute: 0,
      requestsToday: 0,
      estimatedNeuronsToday: 0,
      requestsThisMonth: 0,
      cooldownUntilMs: null,
      lastModel: null,
      lastUpdatedAt: null,
    };
    usageStore.set(key, bucket);
  } else {
    if (bucket.minuteKey !== mk) {
      bucket.minuteKey = mk;
      bucket.requestsThisMinute = 0;
      bucket.tokensThisMinute = 0;
    }
    if (bucket.dayKey !== dk) {
      bucket.dayKey = dk;
      bucket.requestsToday = 0;
      bucket.estimatedNeuronsToday = 0;
      // Clear stale daily live headers if captured on a prior UTC day
      if (bucket.liveHeaders && bucket.liveHeaders.capturedAt.slice(0, 10) !== dk) {
        bucket.liveHeaders = undefined;
      }
    }
    if (bucket.monthKey !== mok) {
      bucket.monthKey = mok;
      bucket.requestsThisMonth = 0;
    }
    if (bucket.cooldownUntilMs && bucket.cooldownUntilMs <= now) {
      bucket.cooldownUntilMs = null;
    }
  }
  return bucket;
}

function parseFiniteInt(val: string | null): number | undefined {
  if (!val) return undefined;
  const num = Number(val.trim());
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.floor(num);
}

export function parseDurationToMs(val: string | null): number | null {
  if (!val) return null;
  const clean = val.trim();
  if (/^\d+(\.\d+)?$/.test(clean)) {
    const num = Number(clean);
    // Distinguish Unix epoch timestamp vs duration seconds
    if (num > 1_000_000_000_000) return Math.max(0, num - Date.now());
    if (num > 1_000_000_000) return Math.max(0, num * 1000 - Date.now());
    return Math.round(num * 1000);
  }
  let totalMs = 0;
  const h = clean.match(/(\d+(?:\.\d+)?)h/);
  const m = clean.match(/(\d+(?:\.\d+)?)m(?!s)/);
  const s = clean.match(/(\d+(?:\.\d+)?)s/);
  const ms = clean.match(/(\d+(?:\.\d+)?)ms/);
  if (h) totalMs += Number(h[1]) * 3_600_000;
  if (m) totalMs += Number(m[1]) * 60_000;
  if (s) totalMs += Number(s[1]) * 1_000;
  if (ms) totalMs += Number(ms[1]);
  return totalMs > 0 ? Math.round(totalMs) : null;
}

function parseResetIso(rawReset: string | null, now = Date.now()): string | undefined {
  if (!rawReset) return undefined;
  const ms = parseDurationToMs(rawReset);
  if (ms !== null && ms > 0) {
    return new Date(now + ms).toISOString();
  }
  const asDate = Date.parse(rawReset);
  if (Number.isFinite(asDate) && asDate > now) {
    return new Date(asDate).toISOString();
  }
  return undefined;
}

export function parseRateLimitHeaders(
  provider: ProviderId,
  headers: Headers,
  now = Date.now(),
): { live?: LiveHeaderSnapshot; retryAfterMs?: number } {
  const get = (name: string) => headers.get(name);
  const retryMs = parseDurationToMs(get('retry-after'));

  let limitRequests: number | undefined;
  let remainingRequests: number | undefined;
  let limitTokens: number | undefined;
  let remainingTokens: number | undefined;
  let resetAt: string | undefined;

  if (provider === 'groq') {
    limitRequests = parseFiniteInt(get('x-ratelimit-limit-requests'));
    remainingRequests = parseFiniteInt(get('x-ratelimit-remaining-requests'));
    limitTokens = parseFiniteInt(get('x-ratelimit-limit-tokens'));
    remainingTokens = parseFiniteInt(get('x-ratelimit-remaining-tokens'));
    resetAt = parseResetIso(get('x-ratelimit-reset-requests') || get('x-ratelimit-reset-tokens'), now);
  } else if (provider === 'openrouter' || provider === 'github') {
    limitRequests = parseFiniteInt(get('x-ratelimit-limit'));
    remainingRequests = parseFiniteInt(get('x-ratelimit-remaining'));
    limitTokens = parseFiniteInt(get('x-ratelimit-limit-tokens'));
    remainingTokens = parseFiniteInt(get('x-ratelimit-remaining-tokens'));
    resetAt = parseResetIso(get('x-ratelimit-reset'), now);
  } else if (provider === 'mistral') {
    limitTokens = parseFiniteInt(
      get('x-ratelimit-limit-tokens-minute') || get('x-ratelimit-limit-tokens-month'),
    );
    remainingTokens = parseFiniteInt(
      get('x-ratelimit-remaining-tokens-minute') || get('x-ratelimit-remaining-tokens-month'),
    );
    limitRequests = parseFiniteInt(get('x-ratelimit-limit-requests'));
    remainingRequests = parseFiniteInt(get('x-ratelimit-remaining-requests'));
    resetAt = parseResetIso(get('x-ratelimit-reset') || get('retry-after'), now);
  } else {
    limitRequests = parseFiniteInt(get('x-ratelimit-limit-requests') || get('x-ratelimit-limit'));
    remainingRequests = parseFiniteInt(
      get('x-ratelimit-remaining-requests') || get('x-ratelimit-remaining'),
    );
    limitTokens = parseFiniteInt(get('x-ratelimit-limit-tokens'));
    remainingTokens = parseFiniteInt(get('x-ratelimit-remaining-tokens'));
    resetAt = parseResetIso(get('x-ratelimit-reset'), now);
  }

  const hasAny =
    limitRequests !== undefined ||
    remainingRequests !== undefined ||
    limitTokens !== undefined ||
    remainingTokens !== undefined;

  return {
    live: hasAny
      ? {
          limitRequests,
          remainingRequests,
          limitTokens,
          remainingTokens,
          resetAt,
          capturedAt: new Date(now).toISOString(),
        }
      : undefined,
    retryAfterMs: retryMs ?? undefined,
  };
}

export function recordProviderUsage(
  uid: string,
  provider: ProviderId,
  model: string,
  opts: {
    headers?: Headers;
    status?: number;
    tokensUsed?: number;
    estimatedNeurons?: number;
    countAsRequest?: boolean;
    errorCode?: string;
    now?: number;
  } = {},
): QuotaSnapshot {
  const now = opts.now ?? Date.now();
  const bucket = ensureBucket(uid, provider, now);

  if (opts.countAsRequest !== false) {
    bucket.requestsThisMinute += 1;
    bucket.requestsToday += 1;
    bucket.requestsThisMonth += 1;
  }
  if (opts.tokensUsed && opts.tokensUsed > 0) {
    bucket.tokensThisMinute += Math.round(opts.tokensUsed);
  }
  if (opts.estimatedNeurons && opts.estimatedNeurons > 0) {
    bucket.estimatedNeuronsToday += Math.round(opts.estimatedNeurons);
  }

  if (opts.headers) {
    const { live, retryAfterMs } = parseRateLimitHeaders(provider, opts.headers, now);
    if (live) {
      bucket.liveHeaders = live;
    }
    if (opts.status === 429 || opts.errorCode === '1302' || opts.errorCode === '1308') {
      const waitMs = retryAfterMs && retryAfterMs > 0 ? retryAfterMs : 60_000;
      bucket.cooldownUntilMs = now + waitMs;
    }
  } else if (opts.status === 429 || opts.errorCode === '1302' || opts.errorCode === '1308') {
    bucket.cooldownUntilMs = now + 60_000;
  }

  bucket.lastModel = model;
  bucket.lastUpdatedAt = new Date(now).toISOString();
  saveState('usage:' + bucketKey(uid, provider), bucket);

  return buildSnapshot(provider, bucket, now);
}

function buildSnapshot(provider: ProviderId, bucket: ProviderBucket, now = Date.now()): QuotaSnapshot {
  const meta = PROVIDERS.find((p) => p.id === provider)!;
  const spec = meta.limitSpec;

  let used = bucket.requestsToday;
  let limit: number | null = spec.defaultLimit;
  let unit = spec.unit;
  let source: 'live_header' | 'app_tracked' = 'app_tracked';
  let resetAt: string | null = null;

  if (spec.windowType === 'rpm') {
    used = bucket.requestsThisMinute;
    resetAt = getNextMinuteIso(now);
  } else if (spec.windowType === 'monthly') {
    used = bucket.requestsThisMonth;
    resetAt = getNextUtcMonthIso(now);
  } else if (spec.windowType === 'neurons_daily') {
    used = bucket.estimatedNeuronsToday;
    resetAt = getNextUtcMidnightIso(now);
  } else if (spec.windowType === 'tpm') {
    used = bucket.tokensThisMinute;
    resetAt = getNextMinuteIso(now);
  } else {
    used = bucket.requestsToday;
    resetAt = spec.windowType === 'rpd' ? getNextUtcMidnightIso(now) : null;
  }

  // Merge live provider headers where returned (takes precedence for accuracy!)
  const live = bucket.liveHeaders;
  if (live) {
    if (spec.windowType === 'tpm' && live.limitTokens !== undefined && live.remainingTokens !== undefined) {
      limit = live.limitTokens;
      used = Math.max(0, live.limitTokens - live.remainingTokens);
      unit = 'tok';
      source = 'live_header';
      if (live.resetAt) resetAt = live.resetAt;
    } else if (live.limitRequests !== undefined && live.remainingRequests !== undefined) {
      limit = live.limitRequests;
      used = Math.max(0, live.limitRequests - live.remainingRequests);
      unit = 'req';
      source = 'live_header';
      if (live.resetAt) resetAt = live.resetAt;
    } else if (live.limitTokens !== undefined && live.remainingTokens !== undefined) {
      limit = live.limitTokens;
      used = Math.max(0, live.limitTokens - live.remainingTokens);
      unit = 'tok';
      source = 'live_header';
      if (live.resetAt) resetAt = live.resetAt;
    }
  }

  const remaining = limit !== null ? Math.max(0, limit - used) : null;
  const percentUsed =
    limit !== null && limit > 0 ? Math.min(100, Math.round((used / limit) * 1000) / 10) : null;

  return {
    provider,
    providerName: meta.name,
    windowLabel: spec.windowLabel,
    windowType: spec.windowType,
    limitSummary: spec.summary,
    used,
    limit,
    remaining,
    percentUsed,
    unit,
    source,
    resetAt,
    cooldownUntil:
      bucket.cooldownUntilMs && bucket.cooldownUntilMs > now
        ? new Date(bucket.cooldownUntilMs).toISOString()
        : null,
    requestsThisMinute: bucket.requestsThisMinute,
    requestsToday: bucket.requestsToday,
    requestsThisMonth: bucket.requestsThisMonth,
    tokensThisMinute: bucket.tokensThisMinute,
    estimatedNeuronsToday: bucket.estimatedNeuronsToday,
    lastModel: bucket.lastModel,
    lastUpdatedAt: bucket.lastUpdatedAt,
    liveHeaders: bucket.liveHeaders,
  };
}

export function getProviderQuotaSnapshot(uid: string, provider: ProviderId): QuotaSnapshot {
  const now = Date.now();
  const bucket = ensureBucket(uid, provider, now);
  return buildSnapshot(provider, bucket, now);
}

export function getUsageSnapshotsForUser(uid: string): QuotaSnapshot[] {
  const now = Date.now();
  return PROVIDERS.map((p) => buildSnapshot(p.id, ensureBucket(uid, p.id, now), now));
}

export function estimateCloudflareNeurons(task: 'text' | 'image', model: string, tokenCount = 1200): number {
  if (task === 'image') return 220; // FLUX.1 Schnell rough neuron estimate
  if (model.includes('8b')) return Math.max(40, Math.round(tokenCount * 0.08));
  if (model.includes('26b') || model.includes('27b')) return Math.max(80, Math.round(tokenCount * 0.16));
  if (model.includes('70b') || model.includes('120b')) return Math.max(150, Math.round(tokenCount * 0.35));
  return Math.max(60, Math.round(tokenCount * 0.12));
}
