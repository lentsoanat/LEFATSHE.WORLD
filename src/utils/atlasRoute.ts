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
 * Warm the lazy Atlas, AtlasMap, and SolarSystemIntro chunks while the user is on
 * the landing page so clicking "Open the Atlas" launches straight into the intro
 * without any Suspense spinner flash.
 */
export function prefetchAtlasBundle(): void {
  if (atlasBundlePrefetched || typeof window === 'undefined') return;
  atlasBundlePrefetched = true;
  void import('../App.tsx').catch(() => {
    atlasBundlePrefetched = false;
  });
  void import('../components/AtlasMap').catch(() => {});
  void import('../components/SolarSystemIntroCanvas').catch(() => {});
  void import('../components/GlobeAssemblyCanvas').catch(() => {});
  void import('../components/ThreeEarthCanvas').catch(() => {});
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
