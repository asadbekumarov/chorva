import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { RouterContext, type NavigateOptions, type RouterContextValue } from './router-context';

interface LocationState {
  pathname: string;
  search: string;
  hash: string;
}

function readLocation(): LocationState {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
  };
}

function readHistoryIndex(): number {
  const state: unknown = window.history.state;
  if (typeof state === 'object' && state !== null && 'idx' in state) {
    const idx = (state as { idx?: unknown }).idx;
    if (typeof idx === 'number' && Number.isInteger(idx)) {
      return idx;
    }
  }
  return 0;
}

function readHistoryState(): Record<string, unknown> {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null ? { ...state } : {};
}

/**
 * Minimal History API router tailored to the Mini App's five screens.
 * Supports deep links (Vite serves index.html for unknown paths), browser back
 * and forward, query-string state for filters, and scroll reset on push.
 */
export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<LocationState>(readLocation);
  const [historyIndex, setHistoryIndex] = useState<number>(readHistoryIndex);

  useEffect(() => {
    if (typeof window.history.state?.idx !== 'number') {
      window.history.replaceState(
        { ...readHistoryState(), idx: readHistoryIndex() },
        '',
        window.location.href,
      );
    }

    const handlePopState = () => {
      setLocation(readLocation());
      setHistoryIndex(readHistoryIndex());
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const navigate = useCallback((to: string, options?: NavigateOptions) => {
    const replace = options?.replace ?? false;
    const currentIndex = readHistoryIndex();

    if (replace) {
      window.history.replaceState({ ...readHistoryState(), idx: currentIndex }, '', to);
    } else {
      window.history.pushState({ idx: currentIndex + 1 }, '', to);
      window.scrollTo(0, 0);
    }

    setHistoryIndex(replace ? currentIndex : currentIndex + 1);
    setLocation(readLocation());
  }, []);

  const back = useCallback(() => {
    window.history.back();
  }, []);

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const value = useMemo<RouterContextValue>(
    () => ({
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      searchParams,
      canGoBack: historyIndex > 0,
      navigate,
      back,
    }),
    [location.pathname, location.search, location.hash, searchParams, historyIndex, navigate, back],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
