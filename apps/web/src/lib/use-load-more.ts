import { useEffect, useRef, type RefObject } from 'react';

export interface LoadMoreOptions {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  enabled?: boolean;
  /** Changes whenever the query changes (filters, tab) so the observer re-arms. */
  resetKey?: string | undefined;
}

/**
 * Returns a ref for a sentinel element. When the sentinel scrolls near the
 * viewport (or sits inside the page after a short page load) the next page is
 * requested automatically. Pair it with a visible "Yana yuklash" button for
 * users who prefer tapping.
 */
export function useLoadMoreTrigger({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  enabled = true,
  resetKey,
}: LoadMoreOptions): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);
  const latest = useRef({ hasNextPage, isFetchingNextPage, fetchNextPage, enabled });
  latest.current = { hasNextPage, isFetchingNextPage, fetchNextPage, enabled };

  useEffect(() => {
    const node = ref.current;
    if (node === null || !hasNextPage || !enabled || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const state = latest.current;
        if (
          entry !== undefined &&
          entry.isIntersecting &&
          state.enabled &&
          state.hasNextPage &&
          !state.isFetchingNextPage
        ) {
          void state.fetchNextPage();
        }
      },
      { rootMargin: '320px 0px' },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hasNextPage, isFetchingNextPage, enabled, resetKey]);

  return ref;
}
