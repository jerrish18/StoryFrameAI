import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'storyframe_theme';

export function readStoredTheme(): ThemeMode | null {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

export function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
}

export function resolveInitialTheme(stored: ThemeMode | null): ThemeMode {
  return stored === 'light' ? 'light' : 'dark';
}

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode, options?: { persistRemote?: boolean }) => void;
  toggleTheme: () => void;
  registerRemotePersist: (fn: ((mode: ThemeMode) => void) | null) => void;
  hydrateFromProfile: (profileTheme: ThemeMode | undefined) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => resolveInitialTheme(readStoredTheme()));
  const remotePersistRef = useRef<((mode: ThemeMode) => void) | null>(null);
  const explicitLocalChangeRef = useRef<boolean>(readStoredTheme() !== null);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Keep multiple tabs in sync when theme changes in another tab
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        explicitLocalChangeRef.current = true;
        setThemeState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persistLocal = useCallback((mode: ThemeMode) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode, options?: { persistRemote?: boolean }) => {
      explicitLocalChangeRef.current = true;
      setThemeState(mode);
      applyThemeToDocument(mode);
      persistLocal(mode);
      if (options?.persistRemote !== false && remotePersistRef.current) {
        remotePersistRef.current(mode);
      }
    },
    [persistLocal],
  );

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      explicitLocalChangeRef.current = true;
      applyThemeToDocument(next);
      persistLocal(next);
      if (remotePersistRef.current) {
        remotePersistRef.current(next);
      }
      return next;
    });
  }, [persistLocal]);

  const registerRemotePersist = useCallback((fn: ((mode: ThemeMode) => void) | null) => {
    remotePersistRef.current = fn;
  }, []);

  const hydrateFromProfile = useCallback(
    (profileTheme: ThemeMode | undefined) => {
      if (explicitLocalChangeRef.current) return;
      if (profileTheme === 'light' || profileTheme === 'dark') {
        setThemeState(profileTheme);
        applyThemeToDocument(profileTheme);
        persistLocal(profileTheme);
      }
    },
    [persistLocal],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      registerRemotePersist,
      hydrateFromProfile,
    }),
    [theme, setTheme, toggleTheme, registerRemotePersist, hydrateFromProfile],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
