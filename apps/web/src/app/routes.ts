export type AppRoute =
  | { name: 'feed' }
  | { name: 'detail'; id: string }
  | { name: 'create' }
  | { name: 'mine' }
  | { name: 'moderation' }
  | { name: 'not-found' };

/** Maps a pathname to a Mini App screen. Trailing slashes are ignored. */
export function matchRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';

  if (normalized === '/') {
    return { name: 'feed' };
  }
  if (normalized === '/create') {
    return { name: 'create' };
  }
  if (normalized === '/mine') {
    return { name: 'mine' };
  }
  if (normalized === '/moderation') {
    return { name: 'moderation' };
  }

  const detailMatch = /^\/listings\/([^/]+)$/.exec(normalized);
  if (detailMatch?.[1] !== undefined) {
    try {
      return { name: 'detail', id: decodeURIComponent(detailMatch[1]) };
    } catch {
      return { name: 'not-found' };
    }
  }

  return { name: 'not-found' };
}
