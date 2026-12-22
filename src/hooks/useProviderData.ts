import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/apiClient';
import type {
  ModelCapability,
  ProviderId,
  ProviderMetadata,
  QuotaSnapshot,
  VaultPublicStatus,
} from '../types/storyframe';

export function useProviderData() {
  const { user } = useAuth();
  const [providers, setProviders] = useState<ProviderMetadata[]>([]);
  const [models, setModels] = useState<ModelCapability[]>([]);
  const [vaultStatuses, setVaultStatuses] = useState<VaultPublicStatus[]>([]);
  const [usageSnapshots, setUsageSnapshots] = useState<QuotaSnapshot[]>([]);
  const [platformDefaultReady, setPlatformDefaultReady] = useState(true);
  const [loading, setLoading] = useState(true);

  const refreshAll = useCallback(async () => {
    try {
      const [reg, vaultRes, usageRes] = await Promise.all([
        apiRequest<{
          providers: ProviderMetadata[];
          models: ModelCapability[];
          platformDefaultReady?: boolean;
        }>('/api/providers/registry', { requireAuthToken: false }),
        user
          ? apiRequest<{ statuses: VaultPublicStatus[] }>('/api/vault/status').catch(() => ({
              statuses: [] as VaultPublicStatus[],
            }))
          : Promise.resolve({ statuses: [] as VaultPublicStatus[] }),
        user
          ? apiRequest<{ snapshots: QuotaSnapshot[] }>('/api/providers/usage').catch(() => ({
              snapshots: [] as QuotaSnapshot[],
            }))
          : Promise.resolve({ snapshots: [] as QuotaSnapshot[] }),
      ]);
      setProviders(reg.providers || []);
      setModels(reg.models || []);
      if (typeof reg.platformDefaultReady === 'boolean') {
        setPlatformDefaultReady(reg.platformDefaultReady);
      }
      setVaultStatuses(vaultRes.statuses || []);
      setUsageSnapshots(usageRes.snapshots || []);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const updateVaultStatus = useCallback((status: VaultPublicStatus) => {
    setVaultStatuses((prev) => {
      const exists = prev.some((s) => s.provider === status.provider);
      if (exists) return prev.map((s) => (s.provider === status.provider ? status : s));
      return [...prev, status];
    });
  }, []);

  const updateQuotaSnapshot = useCallback((snapshot?: QuotaSnapshot) => {
    if (!snapshot) return;
    setUsageSnapshots((prev) => {
      const exists = prev.some((s) => s.provider === snapshot.provider);
      if (exists) return prev.map((s) => (s.provider === snapshot.provider ? snapshot : s));
      return [...prev, snapshot];
    });
  }, []);

  const getVaultStatus = useCallback(
    (provider: ProviderId) => vaultStatuses.find((s) => s.provider === provider),
    [vaultStatuses],
  );

  const getQuotaSnapshot = useCallback(
    (provider: ProviderId) => usageSnapshots.find((s) => s.provider === provider),
    [usageSnapshots],
  );

  const getProviderMeta = useCallback(
    (provider: ProviderId) => providers.find((p) => p.id === provider),
    [providers],
  );

  return {
    providers,
    models,
    vaultStatuses,
    usageSnapshots,
    platformDefaultReady,
    loading,
    refreshAll,
    updateVaultStatus,
    updateQuotaSnapshot,
    getVaultStatus,
    getQuotaSnapshot,
    getProviderMeta,
  };
}

export function makeModelKey(provider: ProviderId, modelId: string): string {
  return `${provider}::${modelId}`;
}

export function parseModelKey(key: string): { provider: ProviderId; modelId: string } {
  const idx = key.indexOf('::');
  if (idx === -1) {
    return { provider: 'gemini', modelId: key };
  }
  return {
    provider: key.slice(0, idx) as ProviderId,
    modelId: key.slice(idx + 2),
  };
}
