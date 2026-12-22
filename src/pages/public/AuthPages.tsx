import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicLayout } from '../../components/PublicLayout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

function formatAuthError(err: unknown, fallback: string): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : fallback;
  const combined = `${code} ${msg}`.toLowerCase();

  if (combined.includes('operation-not-allowed') || combined.includes('password_login_disabled')) {
    return 'Email/Password sign-in is currently disabled in Firebase Console (Authentication → Sign-in method → Email/Password). Please use "Continue with Google" to sign in right now.';
  }
  if (combined.includes('popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (combined.includes('popup-closed-by-user')) {
    return 'The Google sign-in window was closed before finishing. Please try again.';
  }
  if (combined.includes('cancelled-popup-request')) {
    return 'Another sign-in popup was already open. Close it and click "Continue with Google" again.';
  }
  if (combined.includes('unauthorized-domain')) {
    return 'This website domain is not authorized for sign-in yet. Add this domain under Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (combined.includes('invalid-credential') || combined.includes('wrong-password') || combined.includes('user-not-found')) {
    return 'Invalid email or password. Double-check your credentials or sign in with Google.';
  }
  if (combined.includes('email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (combined.includes('too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute and try again.';
  }
  if (combined.includes('network-request-failed')) {
    return 'Network error while contacting authentication service. Check your connection and try again.';
  }
  if (combined.includes('requests-from-referer') && combined.includes('blocked')) {
    return 'Authentication requests from this referrer were blocked by the Firebase API key restriction.';
  }
  return msg || fallback;
}

export function SignInPage() {
  const { signInWithGoogle, signInWithEmail, resetPassword } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await signInWithGoogle();
      notify('Signed in to StoryFrame AI.', 'success');
      navigate('/app');
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Google Sign-In failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      if (forgotMode) {
        await resetPassword(email);
        notify('Password reset email sent. Check your inbox.', 'success');
        setForgotMode(false);
      } else {
        await signInWithEmail(email, password);
        notify('Welcome back.', 'success');
        navigate('/app');
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Authentication failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {forgotMode ? 'Reset your password' : 'Sign in to StoryFrame AI'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {forgotMode
              ? 'Enter your account email and we will send a password reset link.'
              : 'Access your stories, storyboards, comics, and encrypted BYOK vault.'}
          </p>

          {errorMsg && (
            <div className="mt-4 p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {!forgotMode && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="mt-6 w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {busy ? 'Opening Google Sign-In...' : 'Continue with Google (Recommended)'}
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#242B3D]" />
                <span>or with email</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#242B3D]" />
              </div>
            </>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4 mt-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>

            {!forgotMode && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotMode(true)}
                    className="text-xs text-blue-600 dark:text-cyan-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {busy ? 'Please wait...' : forgotMode ? 'Send Reset Link' : 'Sign In'}
            </button>

            {forgotMode && (
              <button
                type="button"
                onClick={() => setForgotMode(false)}
                className="w-full text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Back to Sign In
              </button>
            )}
          </form>

          <p className="mt-6 text-xs text-center text-slate-600 dark:text-slate-400">
            New to StoryFrame AI?{' '}
            <Link to="/signup" className="font-semibold text-blue-600 dark:text-cyan-400 hover:underline">
              Create a free account
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function SignUpPage() {
  const { signInWithGoogle, signUpWithEmail } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await signInWithGoogle();
      notify('Account ready.', 'success');
      navigate('/app');
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Google Sign-In failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      await signUpWithEmail(name, email, password);
      notify('Account created. Verification email sent.', 'success');
      navigate('/app');
    } catch (err) {
      setErrorMsg(formatAuthError(err, 'Registration failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-[#242B3D] bg-white dark:bg-[#141925] p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Start Creating Free
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Save stories, storyboards, and comics in the cloud with no credit card required.
          </p>

          {errorMsg && (
            <div className="mt-4 p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="mt-6 w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy ? 'Opening Google Sign-In...' : 'Sign up with Google (Recommended)'}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200 dark:bg-[#242B3D]" />
            <span>or register with email</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-[#242B3D]" />
          </div>

          <form onSubmit={handleSignUp} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Display Name
              </label>
              <input
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#242B3D] bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {busy ? 'Creating Account...' : 'Create Free Account'}
            </button>
          </form>

          <p className="mt-6 text-xs text-center text-slate-600 dark:text-slate-400">
            Already have an account?{' '}
            <Link to="/signin" className="font-semibold text-blue-600 dark:text-cyan-400 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
