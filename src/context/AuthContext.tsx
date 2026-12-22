import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  deleteAllUserFirestoreData,
  ensureUserProfile,
  loadGlobalAdminConfig,
  updateUserProfileFields,
} from '../lib/projectService';
import { apiRequest } from '../lib/apiClient';
import { useTheme } from './ThemeContext';
import type { AdminConfig, UserProfile } from '../types/storyframe';


interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  adminConfig: AdminConfig | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserSession: () => Promise<void>;
  logout: () => Promise<void>;
  updateAccountProfile: (updates: Partial<UserProfile>) => Promise<void>;
  deleteAccount: () => Promise<void>;
  reloadAdminConfig: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [adminUid, setAdminUid] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [, setAuthRevision] = useState(0);
  const [adminConfig, setAdminConfig] = useState<AdminConfig | null>(null);
  const { setTheme } = useTheme();

  const reloadAdminConfig = async () => {
    const cfg = await loadGlobalAdminConfig();
    if (cfg) setAdminConfig(cfg);
  };

  useEffect(() => {
    void reloadAdminConfig();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAdminUid(null);
      if (firebaseUser?.emailVerified) {
        void firebaseUser.getIdTokenResult().then(({claims}) => {
          if (auth.currentUser === firebaseUser && claims.admin === true) setAdminUid(firebaseUser.uid);
        }).catch(() => {});
      }
      if (firebaseUser) {
        try {
          const prof = await ensureUserProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Creator',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || '',
            emailVerified: firebaseUser.emailVerified,
          });
          setProfile({ ...prof, displayName: firebaseUser.displayName || prof.displayName });
          if (prof.theme === 'dark' || prof.theme === 'light') {
            setTheme(prof.theme);
          }
        } catch {
          setProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || 'Creator',
            theme: 'dark',
            role: 'user',
          });
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [setTheme]);

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    setUser(cred.user);
    setAuthReady(true);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    setUser(cred.user);
    setAuthReady(true);
  };

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim().slice(0, 100) });
    }
    setUser(cred.user);
    setProfile(prev => prev && prev.uid === cred.user.uid ? { ...prev, displayName: cred.user.displayName || prev.displayName } : prev);
    setAuthReady(true);
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Allow account creation even if verification email dispatch is rate-limited
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshUserSession = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      const reloaded = auth.currentUser;
      // Preserve the Firebase User class instance so prototype methods like getIdToken() remain intact
      setUser(reloaded);
      setAuthRevision((v) => v + 1);
      if (reloaded.emailVerified) {
        const prof = await ensureUserProfile({
          uid: reloaded.uid,
          displayName: reloaded.displayName || reloaded.email?.split('@')[0] || 'Creator',
          email: reloaded.email || '',
          photoURL: reloaded.photoURL || '',
          emailVerified: true,
        });
        setProfile(prof);
      }
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const updateAccountProfile = async (updates: Partial<UserProfile>) => {
    if (!auth.currentUser) return;
    if (updates.displayName || updates.photoURL) {
      await updateProfile(auth.currentUser, {
        displayName: updates.displayName ?? auth.currentUser.displayName ?? undefined,
        photoURL: updates.photoURL ?? auth.currentUser.photoURL ?? undefined,
      });
    }
    if (auth.currentUser.emailVerified) {
      await updateUserProfileFields(auth.currentUser.uid, updates);
    }
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  const deleteAccount = async () => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    try {
      await apiRequest('/api/account/vault-wipe', { method: 'DELETE' });
    } catch {
      // Proceed with data cleanup
    }
    if (auth.currentUser.emailVerified) {
      await deleteAllUserFirestoreData(uid);
    }
    await deleteUser(auth.currentUser);
  };

  const isAdmin = Boolean(user && user.emailVerified && user.uid === adminUid);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        adminConfig,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        resendVerificationEmail,
        refreshUserSession,
        logout,
        updateAccountProfile,
        deleteAccount,
        reloadAdminConfig,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
