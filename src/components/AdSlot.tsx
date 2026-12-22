import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AdSlot({ compact = false }: { compact?: boolean }) {
  const { adminConfig } = useAuth();
  if (adminConfig && adminConfig.adsEnabled === false) {
    return null;
  }

  const sponsorMessage =
    adminConfig?.sponsorMessage ||
    'Keep StoryFrame AI free: bring your own Gemini, Hugging Face, or Cloudflare API key anytime.';
  const sponsorUrl = adminConfig?.sponsorUrl || '/app/vault';
  const isExternal = sponsorUrl.startsWith('http');

  return (
    <aside
      aria-label="Partner notice"
      className={`rounded-xl border border-slate-200 dark:border-[#242B3D] bg-slate-100/70 dark:bg-[#10141F] ${
        compact ? 'p-3 text-xs' : 'p-4 text-sm'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Sponsored Guide · Affiliate Disclosure</span>
        <Link to="/about" className="hover:underline whitespace-nowrap">
          Why it's free
        </Link>
      </div>
      <p className="mt-1.5 text-slate-700 dark:text-slate-300 leading-snug">{sponsorMessage}</p>
      {isExternal ? (
        <a
          href={sponsorUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline"
        >
          Explore partner resource
          <ExternalLink className="w-3 h-3" />
        </a>
      ) : (
        <Link
          to={sponsorUrl}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-cyan-400 hover:underline"
        >
          Configure BYOK Vault
        </Link>
      )}
    </aside>
  );
}
