import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { PublicLayout } from '../../components/PublicLayout';

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-[#242B3D] flex items-center justify-center mx-auto">
          <Compass className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
        </div>
        <div>
          <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">Error 404</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Page not found
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            The link you followed may have moved or no longer exists. Jump back to your workspace or the homepage.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/app"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            Open Studio
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-[#242B3D] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2232]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
