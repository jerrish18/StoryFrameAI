import { redactApiSecrets } from './keyVault.ts';
import { getAiHordeDailyLimit, setAiHordeDailyLimit } from './aiHorde.ts';

export interface ServerErrorLog {
  id: string;
  timestamp: string;
  route: string;
  message: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  topic: string;
  message: string;
  createdAt: string;
}

const errorLogs: ServerErrorLog[] = [];
const contactSubmissions: ContactSubmission[] = [];
let totalRequestsHandled = 0;
let rateLimitHits = 0;

export function incrementRequestCounter(): void {
  totalRequestsHandled += 1;
}

export function incrementRateLimitCounter(): void {
  rateLimitHits += 1;
}

export function recordSafeError(route: string, err: unknown): void {
  const raw = err instanceof Error ? err.message : String(err);
  const sanitized = redactApiSecrets(raw).slice(0, 260);
  errorLogs.unshift({
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    route,
    message: sanitized,
  });
  if (errorLogs.length > 50) {
    errorLogs.length = 50;
  }
}

export function addContactSubmission(sub: Omit<ContactSubmission, 'id' | 'createdAt'>): ContactSubmission {
  const entry: ContactSubmission = {
    ...sub,
    id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  contactSubmissions.unshift(entry);
  if (contactSubmissions.length > 100) {
    contactSubmissions.length = 100;
  }
  return entry;
}

export function updateAdminRuntimeSettings(input: { aiHordeDailyLimit?: number }) {
  if (typeof input.aiHordeDailyLimit === 'number' && Number.isFinite(input.aiHordeDailyLimit)) {
    setAiHordeDailyLimit(input.aiHordeDailyLimit);
  }
  return {
    aiHordeDailyLimit: getAiHordeDailyLimit(),
  };
}

export function getAdminRuntimeOverview() {
  return {
    uptimeSeconds: Math.floor(process.uptime()),
    totalRequestsHandled,
    rateLimitHits,
    geminiServerConfigured: Boolean(process.env.GEMINI_API_KEY),
    aiHordeDailyLimit: getAiHordeDailyLimit(),
    recentErrorLogs: errorLogs,
    contactSubmissions,
  };
}
