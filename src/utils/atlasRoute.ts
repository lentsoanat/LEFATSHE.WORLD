const ATLAS_QUERY_KEYS = [
  'country',
  'tab',
  'metric',
  'region',
  'projection',
  'sector',
  'horizon',
  'shipping',
  'air',
  'rail',
  'cables',
  'mapType',
  'kid',
] as const;

/** Old `/?country=COD` links open the atlas. A bare `/` is the landing page. */
export function shouldOpenAtlas(pathname: string, search: string): boolean {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  if (path === '/atlas' || path.startsWith('/atlas/')) return true;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return ATLAS_QUERY_KEYS.some((key) => {
    const value = params.get(key);
    return value !== null && value.trim() !== '';
  });
}

export const ATLAS_NAVIGATE_EVENT = 'lefatshe:navigate';

let atlasBundlePrefetched = false;

/**
 * Warm the core Atlas chunk on explicit launch intent (hover/focus/touch on CTA)
 * while respecting Save-Data and metered/slow mobile connections.
 */
export function prefetchAtlasBundle(): void {
  if (atlasBundlePrefetched || typeof window === 'undefined') return;
  const conn = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') {
    return;
  }
  atlasBundlePrefetched = true;
  void import('../App.tsx').catch(() => {
    atlasBundlePrefetched = false;
  });
}

/** Perform instant client-side navigation between `/` and `/atlas` without a full document reload. */
export function navigateClientRoute(href: string): void {
  if (typeof window === 'undefined') return;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === href) return;
  const parsed = new URL(href, window.location.origin);
  if (shouldOpenAtlas(parsed.pathname, parsed.search)) {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, 0);
    }
  }
  window.history.pushState(null, '', href);
  window.dispatchEvent(new Event(ATLAS_NAVIGATE_EVENT));
}
