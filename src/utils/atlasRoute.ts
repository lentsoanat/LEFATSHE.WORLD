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
