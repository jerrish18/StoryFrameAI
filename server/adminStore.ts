import { loadState, saveState } from './storage.ts';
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
const contactSubmissions = loadState<ContactSubmission[]>('contacts', []);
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
  // Redact any accidental credential substrings
  const sanitized = raw
    .replace(/AIza[A-Za-z0-9_-]{10,}|hf_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9]{10,}/g, '[REDACTED]')
    .slice(0, 260);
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
  saveState('contacts', contactSubmissions);
  return entry;
}

export function getAdminRuntimeOverview() {
  return {
    uptimeSeconds: Math.floor(process.uptime()),
    totalRequestsHandled,
    rateLimitHits,
    geminiServerConfigured: Boolean(process.env.GEMINI_API_KEY),
    recentErrorLogs: errorLogs,
    contactSubmissions,
  };
}
