import { createContext, useContext } from 'react';

export interface NavigateOptions {
  replace?: boolean;
}

export interface RouterContextValue {
  pathname: string;
  search: string;
  hash: string;
  searchParams: URLSearchParams;
  canGoBack: boolean;
  navigate: (to: string, options?: NavigateOptions) => void;
  back: () => void;
}

export const RouterContext = createContext<RouterContextValue | null>(null);

export function useRouter(): RouterContextValue {
  const context = useContext(RouterContext);
  if (context === null) {
    throw new Error('useRouter must be used inside RouterProvider');
  }
  return context;
}
