import { auth } from './firebase';

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: unknown;
    requireAuthToken?: boolean;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.requireAuthToken !== false && auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const payload = (await resp.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!resp.ok) {
    throw new Error(payload.error || payload.message || `Request failed (${resp.status})`);
  }
  return payload as T;
}
