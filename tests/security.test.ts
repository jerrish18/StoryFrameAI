import { describe, expect, it } from 'vitest';
import { redactApiSecrets } from '../server/keyVault';
import {
  getAdminRuntimeOverview,
  recordSafeError,
  updateAdminRuntimeSettings,
} from '../server/adminStore';
import { canUserAccessMediaAsset } from '../src/lib/mediaDb';

describe('Secret redaction & admin runtime store', () => {
  it('redacts common API key formats and bearer tokens', () => {
    const sample = [
      'Google AIzaSyAbcDef1234567890_xyz123456',
      'Groq gsk_1234567890abcdefghijklmnop',
      'OpenRouter sk-or-v1-1234567890abcdefghijklmnop',
      'NVIDIA nvapi-1234567890abcdefghijklmnop',
      'HuggingFace hf_1234567890abcdefghijklmnop',
      'GitHub github_pat_1234567890abcdefghijklmnop',
      'Classic ghp_1234567890abcdefghijklmnop',
      'Header Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def',
    ].join(' | ');

    const redacted = redactApiSecrets(sample);
    expect(redacted).not.toContain('AIzaSyAbcDef');
    expect(redacted).not.toContain('gsk_123456');
    expect(redacted).not.toContain('sk-or-v1-123456');
    expect(redacted).not.toContain('nvapi-123456');
    expect(redacted).not.toContain('hf_123456');
    expect(redacted).not.toContain('github_pat_123456');
    expect(redacted).not.toContain('ghp_123456');
    expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiI');
    expect(redacted).toContain('[REDACTED]');
  });

  it('records redacted errors and exposes consistent overview fields', () => {
    recordSafeError('/api/test', new Error('Failed with key gsk_secretvalue1234567890'));
    updateAdminRuntimeSettings({ aiHordeDailyLimit: 25 });
    const overview = getAdminRuntimeOverview();

    expect(typeof overview.totalRequestsHandled).toBe('number');
    expect(Array.isArray(overview.recentErrorLogs)).toBe(true);
    expect(overview.aiHordeDailyLimit).toBe(25);
    const latest = overview.recentErrorLogs[0];
    expect(latest.message).not.toContain('gsk_secretvalue');
    expect(latest.message).toContain('[REDACTED]');

    // Restore default 20/day allowance
    updateAdminRuntimeSettings({ aiHordeDailyLimit: 20 });
  });
});

import type { StoredMediaAsset } from '../src/lib/mediaDb';

function makeAsset(ownerId?: string): StoredMediaAsset {
  return {
    id: 'asset-1',
    projectId: 'proj-1',
    kind: 'image',
    mimeType: 'image/png',
    dataUrl: 'data:image/png;base64,AAAA',
    name: 'Scene 1',
    createdAt: new Date().toISOString(),
    ...(ownerId !== undefined ? { ownerId } : {}),
  };
}

describe('Per-user IndexedDB media isolation helper', () => {
  it('blocks User B from accessing assets owned by User A', () => {
    expect(canUserAccessMediaAsset(makeAsset('user-a'), 'user-a')).toBe(true);
    expect(canUserAccessMediaAsset(makeAsset('user-a'), 'user-b')).toBe(false);
    expect(canUserAccessMediaAsset(makeAsset('user-a'), null)).toBe(false);
  });

  it('preserves backward compatibility for legacy untagged local assets', () => {
    expect(canUserAccessMediaAsset(makeAsset(), 'user-a')).toBe(true);
    expect(canUserAccessMediaAsset(makeAsset(undefined), null)).toBe(true);
  });
});
