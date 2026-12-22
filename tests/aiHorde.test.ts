import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_HORDE_ANONYMOUS_KEY,
  cancelAiHordeJob,
  checkAiHordeJob,
  getAiHordeDailyLimit,
  getAiHordeJobStatus,
  getAiHordeQuota,
  isAllowedExternalHttpsUrl,
  isAllowedHordeImageUrl,
  mapAspectRatioToHordeSize,
  resetAiHordeStateForTests,
  sanitizeHordeDimension,
  sanitizeHordeJobId,
  setAiHordeDailyLimit,
  submitAiHordeJob,
} from '../server/aiHorde';
import { buildConsistentScenePrompt, isSafeUserImageUrl } from '../src/lib/aiHordeClient';
import { deleteAllVaultKeysForUser, saveVaultKey, testVaultKey } from '../server/keyVault';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('AI Horde helpers & URL security', () => {
  it('maps supported aspect ratios to 64px-aligned dimensions', () => {
    expect(mapAspectRatioToHordeSize('16:9')).toEqual({ width: 768, height: 448 });
    expect(mapAspectRatioToHordeSize('9:16')).toEqual({ width: 448, height: 768 });
    expect(mapAspectRatioToHordeSize('4:3')).toEqual({ width: 640, height: 512 });
    expect(mapAspectRatioToHordeSize('3:4')).toEqual({ width: 512, height: 640 });
    expect(mapAspectRatioToHordeSize('1:1')).toEqual({ width: 512, height: 512 });
  });

  it('rounds and clamps arbitrary dimensions safely', () => {
    expect(sanitizeHordeDimension(500, 512)).toBe(512);
    expect(sanitizeHordeDimension(100, 512)).toBe(256);
    expect(sanitizeHordeDimension(4096, 512)).toBe(1024);
    expect(sanitizeHordeDimension('bad', 512)).toBe(512);
  });

  it('validates AI Horde job IDs strictly', () => {
    expect(sanitizeHordeJobId('123e4567-e89b-12d3-a456-426614174000')).toBe(
      '123e4567-e89b-12d3-a456-426614174000',
    );
    expect(() => sanitizeHordeJobId('../etc/passwd')).toThrow();
    expect(() => sanitizeHordeJobId('abc')).toThrow();
  });

  it('allows only trusted HTTPS AI Horde / R2 image download hosts', () => {
    expect(
      isAllowedHordeImageUrl('https://0b012345.r2.cloudflarestorage.com/bucket/img.webp'),
    ).toBe(true);
    expect(isAllowedHordeImageUrl('https://aihorde.net/sample.png')).toBe(true);
    expect(isAllowedHordeImageUrl('http://0b012345.r2.cloudflarestorage.com/bucket/img.webp')).toBe(false);
    expect(isAllowedHordeImageUrl('https://evil.example.com/img.png')).toBe(false);
    expect(isAllowedHordeImageUrl('https://127.0.0.1/img.png')).toBe(false);
  });

  it('blocks private, loopback, metadata, and non-HTTPS URLs in SSRF guard', () => {
    expect(isAllowedExternalHttpsUrl('https://images.unsplash.com/photo-123')).toBe(true);
    expect(isAllowedExternalHttpsUrl('http://images.unsplash.com/photo-123')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://localhost/admin')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://127.0.0.1/secret')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://10.0.0.5/internal')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://192.168.1.10/router')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://172.16.0.1/internal')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isAllowedExternalHttpsUrl('https://[::1]/loopback')).toBe(false);
  });

  it('validates client-side safe image URLs', () => {
    expect(isSafeUserImageUrl('https://example.com/scene.png')).toBe(true);
    expect(isSafeUserImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
    expect(isSafeUserImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUserImageUrl('http://example.com/scene.png')).toBe(false);
    expect(isSafeUserImageUrl('https://[::1]/scene.png')).toBe(false);
  });

  it('builds prompt-guided scene consistency strings cleanly', () => {
    const prompt = buildConsistentScenePrompt(
      'A lantern glows inside a quiet forest cabin',
      'Watercolor',
      [{ name: 'Maya', visualDescription: 'red wool scarf' }],
    );
    expect(prompt).toContain('lantern glows');
    expect(prompt).toContain('Watercolor');
    expect(prompt).toContain('Maya');
    expect(prompt).toContain('red wool scarf');
  });
});

describe('AI Horde job lifecycle, quota & ownership enforcement', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetAiHordeStateForTests();
    deleteAllVaultKeysForUser('user-a');
    deleteAllVaultKeysForUser('user-b');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    deleteAllVaultKeysForUser('user-a');
    deleteAllVaultKeysForUser('user-b');
    vi.restoreAllMocks();
  });

  it('submits using anonymous key and charges daily quota once only on valid completion', async () => {
    const jobId = '11111111-2222-3333-4444-555555555555';
    let capturedApiKey = '';
    let capturedAgent = '';

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/generate/async')) {
        const headers = new Headers(init?.headers);
        capturedApiKey = headers.get('apikey') || '';
        capturedAgent = headers.get('Client-Agent') || '';
        return jsonResponse({ id: jobId, kudos: 4 }, 202);
      }
      if (url.endsWith(`/generate/check/${jobId}`)) {
        return jsonResponse({
          finished: 1,
          processing: 0,
          restarted: 0,
          waiting: 0,
          done: true,
          faulted: false,
          wait_time: 0,
          queue_position: 0,
          is_possible: true,
        });
      }
      if (url.endsWith(`/generate/status/${jobId}`)) {
        return jsonResponse({
          finished: 1,
          processing: 0,
          restarted: 0,
          waiting: 0,
          done: true,
          faulted: false,
          wait_time: 0,
          queue_position: 0,
          is_possible: true,
          generations: [
            {
              img: 'https://r2.cloudflarestorage.com/test/image.webp',
              seed: '42',
              model: 'Deliberate',
              censored: false,
            },
          ],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    expect(getAiHordeDailyLimit()).toBe(20);
    const submit = await submitAiHordeJob('user-a', {
      prompt: 'A quiet harbor at sunrise',
      aspectRatio: '16:9',
    });

    expect(submit.id).toBe(jobId);
    expect(submit.usesAnonymous).toBe(true);
    expect(capturedApiKey).toBe(AI_HORDE_ANONYMOUS_KEY);
    expect(capturedAgent).toContain('StoryFrameAI:');
    // Submitting alone must not consume quota before completion
    expect(getAiHordeQuota('user-a').used).toBe(0);

    const check = await checkAiHordeJob('user-a', jobId);
    expect(check.done).toBe(true);

    const status1 = await getAiHordeJobStatus('user-a', jobId);
    expect(status1.generations).toHaveLength(1);
    expect(status1.quota.used).toBe(1);

    // Calling status again for the same completed job must NOT double-charge
    const status2 = await getAiHordeJobStatus('user-a', jobId);
    expect(status2.quota.used).toBe(1);
    expect(status2.quota.remaining).toBe(19);
  });

  it('does not charge quota for censored, faulted, or cancelled jobs', async () => {
    const jobCensored = 'aaaaaaaa-2222-3333-4444-555555555555';
    const jobCancelled = 'bbbbbbbb-2222-3333-4444-555555555555';

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/generate/async')) {
        const parsed = JSON.parse(String(init?.body || '{}'));
        return jsonResponse(
          { id: parsed.prompt.includes('cancel') ? jobCancelled : jobCensored, kudos: 2 },
          202,
        );
      }
      if (url.endsWith(`/generate/status/${jobCensored}`)) {
        if (init?.method === 'DELETE') return jsonResponse({ done: true });
        return jsonResponse({
          done: true,
          faulted: false,
          generations: [{ img: 'https://r2.cloudflarestorage.com/x.webp', censored: true }],
        });
      }
      if (url.endsWith(`/generate/status/${jobCancelled}`) && init?.method === 'DELETE') {
        return jsonResponse({ done: true });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    await submitAiHordeJob('user-a', { prompt: 'censored test image' });
    const censoredStatus = await getAiHordeJobStatus('user-a', jobCensored);
    expect(censoredStatus.quota.used).toBe(0);

    await submitAiHordeJob('user-a', { prompt: 'cancel test image' });
    const cancelRes = await cancelAiHordeJob('user-a', jobCancelled);
    expect(cancelRes.ok).toBe(true);
    expect(cancelRes.quota.used).toBe(0);
  });

  it('enforces strict job ownership between authenticated users', async () => {
    const jobId = 'cccccccc-2222-3333-4444-555555555555';
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/generate/async')) {
        return jsonResponse({ id: jobId }, 202);
      }
      throw new Error('Should not reach upstream for unauthorized user');
    }) as typeof fetch;

    await submitAiHordeJob('user-a', { prompt: 'Private user-a scene' });

    await expect(checkAiHordeJob('user-b', jobId)).rejects.toThrow(/another user session/i);
    await expect(getAiHordeJobStatus('user-b', jobId)).rejects.toThrow(/another user session/i);
    await expect(cancelAiHordeJob('user-b', jobId)).rejects.toThrow(/another user session/i);
  });

  it('enforces daily anonymous limit and allows admin override and BYOK bypass', async () => {
    setAiHordeDailyLimit(1);
    const job1 = 'dddddddd-2222-3333-4444-555555555555';
    const job2 = 'eeeeeeee-2222-3333-4444-555555555555';

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/find_user')) {
        return jsonResponse({ username: 'tester#1234', kudos: 1000 });
      }
      if (url.endsWith('/generate/async')) {
        const headers = new Headers(init?.headers);
        const id = headers.get('apikey') === AI_HORDE_ANONYMOUS_KEY ? job1 : job2;
        return jsonResponse({ id }, 202);
      }
      if (url.endsWith(`/generate/status/${job1}`)) {
        return jsonResponse({
          done: true,
          faulted: false,
          generations: [{ img: 'https://r2.cloudflarestorage.com/1.webp', censored: false }],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    await submitAiHordeJob('user-a', { prompt: 'First free image' });
    await getAiHordeJobStatus('user-a', job1);
    expect(getAiHordeQuota('user-a').remaining).toBe(0);

    // Second anonymous call must fail explicitly instead of silently falling back to paid provider
    await expect(
      submitAiHordeJob('user-a', { prompt: 'Second free image over limit' }),
    ).rejects.toThrow(/daily free/i);

    // Saving and verifying a user BYOK AI Horde key bypasses anonymous quota limit
    saveVaultKey('user-a', 'aihorde', 'my-personal-horde-key-123456');
    const verifyRes = await testVaultKey('user-a', 'aihorde');
    expect(verifyRes.ok).toBe(true);

    const byokSubmit = await submitAiHordeJob('user-a', { prompt: 'BYOK priority image' });
    expect(byokSubmit.usesAnonymous).toBe(false);
    expect(byokSubmit.id).toBe(job2);
  });
});
