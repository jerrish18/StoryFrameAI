import React, { useState } from 'react';
import { ExternalLink, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/apiClient';
import type { ProviderMetadata, QuotaSnapshot, VaultPublicStatus } from '../types/storyframe';

export function QuickVaultModal({
  provider,
  existingStatus,
  onClose,
  onConnected,
}: {
  provider: ProviderMetadata;
  existingStatus?: VaultPublicStatus;
  onClose: () => void;
  onConnected: (status: VaultPublicStatus, quota?: QuotaSnapshot) => void;
}) {
  const { notify } = useToast();
  const [apiKey, setApiKey] = useState('');
  const [accountId, setAccountId] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSaveAndVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = apiKey.trim();
    if (cleanKey.length < 8) {
      setErrorMsg('Enter a valid API key (minimum 8 characters).');
      return;
    }
    if (provider.requiresAccountId && !accountId.trim() && !existingStatus?.hasAccountId) {
      setErrorMsg('Enter your Cloudflare Account ID along with your API token.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    try {
      await apiRequest<{ status: VaultPublicStatus }>('/api/vault/save', {
        method: 'POST',
        body: {
          provider: provider.id,
          apiKey: cleanKey,
          accountId: accountId.trim() || undefined,
        },
      });
      const testRes = await apiRequest<{
        ok: boolean;
        message: string;
        status: VaultPublicStatus;
        quota?: QuotaSnapshot;
      }>('/api/vault/test', {
        method: 'POST',
        body: { provider: provider.id },
      });

      if (!testRes.ok) {
        setErrorMsg(testRes.message);
        onConnected(testRes.status, testRes.quota);
        return;
      }

      notify(`${provider.name} connected and verified.`, 'success');
      onConnected(testRes.status, testRes.quota);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save or verify key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-vault-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="quick-vault-title" className="text-base font-semibold text-slate-900 dark:text-white">
              Connect {provider.name}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {provider.limitSpec.summary} · Your current studio inputs stay untouched.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#151E33]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-[#1F2A44] text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
          <p>{provider.freeTierSummary}</p>
          <div className="flex items-center gap-3 pt-1">
            <a
              href={provider.keyPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-cyan-400 hover:underline"
            >
              Get Free API Key <ExternalLink className="w-3 h-3" />
            </a>
            <span className="text-slate-400">·</span>
            <a
              href={provider.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-500 hover:underline"
            >
              Rate Limits Docs <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSaveAndVerify} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              API Key
            </label>
            <input
              type="password"
              autoComplete="off"
              autoFocus
              required
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={provider.keyPlaceholder}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
            />
          </div>

          {provider.requiresAccountId && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cloudflare Account ID
              </label>
              <input
                type="text"
                autoComplete="off"
                required={!existingStatus?.hasAccountId}
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                placeholder={
                  existingStatus?.hasAccountId
                    ? 'Account ID stored (leave blank to keep)'
                    : '32-char Cloudflare Account ID'
                }
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-500" />
            <span>Encrypted server-side for your session only. Never saved to the browser or shared with other accounts.</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151E33]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>{busy ? 'Verifying...' : 'Save & Verify'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
