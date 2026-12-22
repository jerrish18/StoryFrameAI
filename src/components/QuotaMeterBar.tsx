import type { QuotaSnapshot } from '../types/storyframe';

function formatCount(value: number, unit: string): string {
  if (unit === 'tok' && value >= 1000) {
    return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}K`;
  }
  return value.toLocaleString();
}

export function formatResetLabel(iso: string | null): string | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return null;
  const diffSec = Math.max(0, Math.round((target - Date.now()) / 1000));
  if (diffSec < 60) return `resets in ${diffSec}s`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `resets in ${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `resets in ${diffHr}h`;
  return `resets ${new Date(target).toLocaleDateString()}`;
}

export function QuotaMeterBar({
  snapshot,
  compact = false,
}: {
  snapshot?: QuotaSnapshot;
  compact?: boolean;
}) {
  if (!snapshot) {
    return (
      <div className="text-[11px] text-slate-500 dark:text-slate-400">
        Quota meter initializes after your first call.
      </div>
    );
  }

  const pct = snapshot.percentUsed;
  const isCoolingDown = Boolean(snapshot.cooldownUntil && Date.parse(snapshot.cooldownUntil) > Date.now());
  const isExhausted = isCoolingDown || (pct !== null && pct >= 100);
  const isApproaching = !isExhausted && pct !== null && pct >= 75;

  const barColor = isExhausted
    ? 'bg-rose-500'
    : isApproaching
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const statusText = isCoolingDown
    ? 'Cooldown active'
    : isExhausted
      ? 'Limit reached'
      : isApproaching
        ? 'Approaching limit'
        : 'Nominal';

  const statusTextColor = isExhausted
    ? 'text-rose-600 dark:text-rose-400'
    : isApproaching
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

  const sourceLabel = snapshot.source === 'live_header' ? 'Live header' : 'Tracked in app';
  const resetText = isCoolingDown
    ? `retry ${formatResetLabel(snapshot.cooldownUntil)?.replace('resets ', '') || 'shortly'}`
    : formatResetLabel(snapshot.resetAt);

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
        <div className="font-mono-num text-slate-700 dark:text-slate-200">
          {snapshot.limit !== null ? (
            <>
              <span className="font-semibold">{formatCount(snapshot.used, snapshot.unit)}</span>
              {' / '}
              <span>{formatCount(snapshot.limit, snapshot.unit)}</span>
              {' '}
              <span className="text-slate-500 dark:text-slate-400">{snapshot.unit}</span>
              {' · '}
              <span className="font-semibold">{pct?.toFixed(pct !== null && pct < 10 ? 1 : 0)}%</span>
              {' used'}
            </>
          ) : (
            <>
              <span className="font-semibold">{snapshot.used.toLocaleString()}</span>
              {' '}
              <span className="text-slate-500 dark:text-slate-400">
                {snapshot.unit} used ({snapshot.limitSummary})
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <span className={`font-medium ${statusTextColor}`}>{statusText}</span>
          <span className="text-slate-400">·</span>
          <span className="text-slate-500 dark:text-slate-400">{sourceLabel}</span>
          {resetText && (
            <>
              <span className="text-slate-400">·</span>
              <span className="font-mono-num text-slate-500 dark:text-slate-400">{resetText}</span>
            </>
          )}
        </div>
      </div>

      <div
        className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#242B3D] overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? 0}
        aria-label={`${snapshot.providerName} quota usage`}
      >
        {pct !== null ? (
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.max(pct > 0 ? 2 : 0, Math.min(100, pct))}%` }}
          />
        ) : (
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isCoolingDown ? 'bg-rose-500 w-full' : snapshot.used > 0 ? 'bg-cyan-500 w-1/4' : 'w-0'
            }`}
          />
        )}
      </div>
    </div>
  );
}
