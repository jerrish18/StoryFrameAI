import { useMemo, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { QuotaMeterBar } from './QuotaMeterBar';
import { QuickVaultModal } from './QuickVaultModal';
import { makeModelKey } from '../hooks/useProviderData';
import type {
  ModelCapability,
  ProviderId,
  ProviderMetadata,
  QuotaSnapshot,
  VaultPublicStatus,
} from '../types/storyframe';

export function ModelSelectWithQuota({
  label = 'AI Model',
  task,
  models,
  providers,
  vaultStatuses,
  usageSnapshots,
  value,
  onChange,
  onConnected,
  compact = false,
}: {
  label?: string;
  task: 'text' | 'image' | 'tts';
  models: ModelCapability[];
  providers: ProviderMetadata[];
  vaultStatuses: VaultPublicStatus[];
  usageSnapshots: QuotaSnapshot[];
  value: string;
  onChange: (compositeKey: string) => void;
  onConnected: (status: VaultPublicStatus, quota?: QuotaSnapshot) => void;
  compact?: boolean;
}) {
  const [modalProviderId, setModalProviderId] = useState<ProviderId | null>(null);

  const taskModels = useMemo(() => models.filter((m) => m.task === task), [models, task]);

  const grouped = useMemo(() => {
    const map = new Map<ProviderId, ModelCapability[]>();
    for (const m of taskModels) {
      const list = map.get(m.provider) || [];
      list.push(m);
      map.set(m.provider, list);
    }
    return providers
      .filter((p) => map.has(p.id))
      .map((p) => ({ provider: p, items: map.get(p.id)! }));
  }, [providers, taskModels]);

  const activeModel =
    taskModels.find((m) => makeModelKey(m.provider, m.id) === value) || taskModels[0];
  const activeProviderMeta = activeModel
    ? providers.find((p) => p.id === activeModel.provider)
    : undefined;
  const activeVault = activeModel
    ? vaultStatuses.find((s) => s.provider === activeModel.provider)
    : undefined;
  const activeQuota = activeModel
    ? usageSnapshots.find((s) => s.provider === activeModel.provider)
    : undefined;

  const needsKey = Boolean(activeModel?.requiresUserKey && !activeVault?.verified);
  const canConnectOptional = Boolean(activeModel?.optionalKey && !activeVault?.verified);
  const modalProvider = modalProviderId
    ? providers.find((p) => p.id === modalProviderId)
    : undefined;

  const optionAccessTag = (m: ModelCapability) => {
    const st = vaultStatuses.find((s) => s.provider === m.provider);
    if (st?.verified) return 'Ready (Key verified)';
    if (!m.requiresUserKey && m.optionalKey) return 'Optional key';
    if (!m.requiresUserKey) return 'Server default';
    return 'Needs key';
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</label>
        {activeProviderMeta && (needsKey || canConnectOptional) && (
          <button
            type="button"
            onClick={() => setModalProviderId(activeProviderMeta.id)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {needsKey ? `Connect ${activeProviderMeta.shortName} Key` : `Add ${activeProviderMeta.shortName} Key`}
            </span>
          </button>
        )}
      </div>

      <select
        value={activeModel ? makeModelKey(activeModel.provider, activeModel.id) : value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`w-full px-3 ${compact ? 'py-1.5 text-xs' : 'py-2 text-sm'} rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white`}
      >
        {grouped.map(({ provider, items }) => (
          <optgroup key={provider.id} label={`${provider.name} — ${provider.limitSpec.summary}`}>
            {items.map((m) => (
              <option key={makeModelKey(m.provider, m.id)} value={makeModelKey(m.provider, m.id)}>
                {m.label} · {optionAccessTag(m)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>

      {activeModel && (
        <div className="rounded-xl border border-slate-200/80 dark:border-[#242B3D] bg-slate-50/70 dark:bg-[#10141F] px-3.5 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              <strong className="text-slate-800 dark:text-slate-100">{activeModel.providerName}</strong>
              {' · '}
              {activeVault?.verified
                ? `Key verified (••${activeVault.last4})`
                : needsKey
                  ? 'API key required before generating'
                  : activeModel.provider === 'aihorde'
                    ? 'Free default (no key needed) · optional key for faster queue'
                    : activeModel.optionalKey
                      ? 'Works without a key (optional key supported)'
                      : 'Server default active'}
            </span>
            {activeModel.contextLimit && (
              <span className="font-mono-num text-slate-500 dark:text-slate-400">
                {activeModel.contextLimit}
              </span>
            )}
          </div>

          <QuotaMeterBar snapshot={activeQuota} compact />

          {needsKey && activeProviderMeta && (
            <div className="flex items-center justify-between gap-3 pt-1 text-[11px] text-amber-700 dark:text-amber-300">
              <span>Free tier: {activeProviderMeta.limitSpec.summary}. Connect your key to unlock this model.</span>
              <button
                type="button"
                onClick={() => setModalProviderId(activeProviderMeta.id)}
                className="px-2.5 py-1 rounded-md bg-indigo-600 text-white font-semibold hover:bg-indigo-500 whitespace-nowrap shrink-0"
              >
                Connect Key
              </button>
            </div>
          )}
        </div>
      )}

      {modalProvider && (
        <QuickVaultModal
          provider={modalProvider}
          existingStatus={vaultStatuses.find((s) => s.provider === modalProvider.id)}
          onClose={() => setModalProviderId(null)}
          onConnected={onConnected}
        />
      )}
    </div>
  );
}
