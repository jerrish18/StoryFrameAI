import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { StudioLayout } from '../../components/StudioLayout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiRequest } from '../../lib/apiClient';
import {
  fetchAdminFirestoreStats,
  saveGlobalAdminConfig,
  updateFeedbackStatus,
  updateReportStatus,
} from '../../lib/projectService';

interface RuntimeOverview {
  uptimeSeconds: number;
  requestCount: number;
  rateLimitHits: number;
  recentErrors: Array<{ id: string; timestamp: string; route: string; message: string }>;
  contactSubmissions: Array<{ id: string; name: string; email: string; topic: string; message: string; createdAt: string }>;
}

export function AdminPanelPage() {
  const { user, isAdmin, adminConfig, reloadAdminConfig } = useAuth();
  const { notify } = useToast();

  const [runtime, setRuntime] = useState<RuntimeOverview | null>(null);
  const [userCount, setUserCount] = useState(0);
  const [projectCount, setProjectCount] = useState(0);
  const [feedbackList, setFeedbackList] = useState<Array<Record<string, unknown>>>([]);
  const [reportList, setReportList] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const [announcementEnabled, setAnnouncementEnabled] = useState(Boolean(adminConfig?.announcementEnabled));
  const [announcement, setAnnouncement] = useState(adminConfig?.announcement || '');
  const [adsEnabled, setAdsEnabled] = useState(adminConfig?.adsEnabled ?? true);
  const [sponsorMessage, setSponsorMessage] = useState(adminConfig?.sponsorMessage || '');
  const [sponsorUrl, setSponsorUrl] = useState(adminConfig?.sponsorUrl || '');
  const [flags, setFlags] = useState<Record<string, boolean>>({
    videoStudio: adminConfig?.featureFlags?.videoStudio ?? true,
    comicCreator: adminConfig?.featureFlags?.comicCreator ?? true,
    byokVault: adminConfig?.featureFlags?.byokVault ?? true,
    documentOcr: adminConfig?.featureFlags?.documentOcr ?? true,
  });
  const [savingConfig, setSavingConfig] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [rt, fsStats] = await Promise.all([
        apiRequest<RuntimeOverview>('/api/admin/overview'),
        fetchAdminFirestoreStats(),
      ]);
      setRuntime(rt);
      setUserCount(fsStats.userCount);
      setProjectCount(fsStats.projectCount);
      setFeedbackList(fsStats.feedbackList);
      setReportList(fsStats.reportList);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load admin overview.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin]);

  useEffect(() => {
    if (adminConfig) {
      setAnnouncementEnabled(Boolean(adminConfig.announcementEnabled));
      setAnnouncement(adminConfig.announcement || '');
      setAdsEnabled(adminConfig.adsEnabled ?? true);
      setSponsorMessage(adminConfig.sponsorMessage || '');
      setSponsorUrl(adminConfig.sponsorUrl || '');
      if (adminConfig.featureFlags) {
        setFlags(adminConfig.featureFlags);
      }
    }
  }, [adminConfig]);

  if (!isAdmin) {
    return (
      <StudioLayout title="Access Denied">
        <div className="max-w-lg mx-auto rounded-2xl border border-rose-500/40 bg-rose-500/10 p-8 text-center">
          <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
          <h1 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            This console is restricted to verified platform administrators.
          </p>
        </div>
      </StudioLayout>
    );
  }

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingConfig(true);
    try {
      await saveGlobalAdminConfig(user.uid, {
        announcementEnabled,
        announcement,
        adsEnabled,
        sponsorMessage,
        sponsorUrl,
        featureFlags: flags,
      });
      await reloadAdminConfig();
      notify('Global platform configuration updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save config.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <StudioLayout title="Admin Panel">
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-600 dark:text-cyan-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Verified Admin Session · {user?.email}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">Admin Console</h1>
            <p className="text-xs text-slate-500">
              User BYOK API keys are strictly isolated and never exposed in admin views or logs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1F2A44] hover:bg-slate-100 dark:hover:bg-[#151E33]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Metrics
          </button>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Users', val: userCount },
            { label: 'Projects', val: projectCount },
            { label: 'API Requests', val: runtime?.requestCount ?? 0 },
            { label: 'Rate Limit Hits', val: runtime?.rateLimitHits ?? 0 },
            { label: 'Uptime (sec)', val: runtime?.uptimeSeconds ?? 0 },
          ].map((m) => (
            <div
              key={m.label}
              className="rounded-xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-4"
            >
              <div className="text-xs text-slate-500">{m.label}</div>
              <div className="mt-1 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
                {m.val.toLocaleString()}
              </div>
            </div>
          ))}
        </div>

        {/* Global Config & Feature Flags */}
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-6 space-y-5"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Announcements, Sponsor Slots & Feature Flags
          </h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                className="accent-violet-600"
              />
              Show Global Studio Banner Announcement
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={adsEnabled}
                onChange={(e) => setAdsEnabled(e.target.checked)}
                className="accent-violet-600"
              />
              Enable Non-Intrusive Sponsor Slots
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Announcement Message
              </label>
              <input
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                placeholder="Platform notice..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Sponsor / Affiliate Copy
              </label>
              <input
                value={sponsorMessage}
                onChange={(e) => setSponsorMessage(e.target.value)}
                placeholder="Disclosed sponsor message..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Sponsor Destination URL
              </label>
              <input
                value={sponsorUrl}
                onChange={(e) => setSponsorUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {Object.entries(flags).map(([key, enabled]) => (
              <label
                key={key}
                className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1F2A44]"
              >
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setFlags((prev) => ({ ...prev, [key]: e.target.checked }))}
                  className="accent-violet-600"
                />
                <span>{key}</span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingConfig}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {savingConfig ? 'Saving...' : 'Publish Global Config'}
          </button>
        </form>

        {/* Moderation Reports & Feedback Queue */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              User Feedback ({feedbackList.length})
            </h2>
            {feedbackList.length === 0 ? (
              <p className="text-xs text-slate-500">No feedback submissions yet.</p>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {feedbackList.map((fb) => (
                  <div
                    key={String(fb.id)}
                    className="p-3 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{String(fb.subject || '')}</span>
                      <span className="font-mono-num text-slate-500">
                        {String(fb.category)} · {String(fb.status)}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{String(fb.message || '')}</p>
                    <div className="flex gap-2">
                      {(['open', 'reviewed', 'resolved'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={async () => {
                            await updateFeedbackStatus(String(fb.id), st);
                            await loadAdminData();
                          }}
                          className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#1F2A44] hover:bg-slate-200 dark:hover:bg-[#151E33]"
                        >
                          Mark {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Moderation Reports ({reportList.length})
            </h2>
            {reportList.length === 0 ? (
              <p className="text-xs text-slate-500">No safety reports filed.</p>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {reportList.map((rep) => (
                  <div
                    key={String(rep.id)}
                    className="p-3 rounded-lg border border-slate-200 dark:border-[#1F2A44] bg-slate-50 dark:bg-[#070B14] text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {String(rep.targetType)} · {String(rep.reason)}
                      </span>
                      <span className="font-mono-num text-slate-500">{String(rep.status)}</span>
                    </div>
                    {Boolean(rep.details) && <p className="text-slate-600 dark:text-slate-300">{String(rep.details)}</p>}
                    <div className="flex gap-2">
                      {(['pending', 'reviewed', 'dismissed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={async () => {
                            await updateReportStatus(String(rep.id), st);
                            await loadAdminData();
                          }}
                          className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#1F2A44] hover:bg-slate-200 dark:hover:bg-[#151E33]"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Contact Submissions & Sanitized Server Errors */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Public Contact Inquiries ({runtime?.contactSubmissions.length ?? 0})
            </h2>
            {!runtime?.contactSubmissions.length ? (
              <p className="text-xs text-slate-500">No contact form inquiries since server start.</p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {runtime.contactSubmissions.map((c) => (
                  <div key={c.id} className="p-3 rounded-lg border border-slate-200 dark:border-[#1F2A44] text-xs space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {c.name} ({c.email}) · {c.topic}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{c.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-[#1F2A44] bg-white dark:bg-[#0F1629] p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Sanitized Server Logs ({runtime?.recentErrors.length ?? 0})
            </h2>
            {!runtime?.recentErrors.length ? (
              <p className="text-xs text-slate-500">Zero runtime errors recorded.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto font-mono-num text-[11px]">
                {runtime.recentErrors.map((err) => (
                  <div key={err.id} className="p-2.5 rounded border border-slate-200 dark:border-[#1F2A44]">
                    <div className="text-slate-500">
                      {err.timestamp} · {err.route}
                    </div>
                    <div className="text-rose-500 mt-0.5">{err.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </StudioLayout>
  );
}
