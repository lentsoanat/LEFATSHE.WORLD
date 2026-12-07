export const ATLAS_GEOMETRY_CACHE_NAME = 'lefatshe-atlas-geometry-v1';
export const ATLAS_METADATA_CACHE_NAME = 'lefatshe-atlas-metadata-v1';
export const ATLAS_COUNTRY_DATA_CACHE_NAME = 'lefatshe-atlas-country-data-v1';

export const CRITICAL_GEOMETRY_URLS = ['/api/world-atlas'] as const;
export const CRITICAL_METADATA_URLS = ['/api/countries/all', '/api/overview-metrics'] as const;

export interface OfflineAtlasCacheStatus {
  supported: boolean;
  swActive: boolean;
  geometryCached: boolean;
  metadataCached: boolean;
  overviewCached: boolean;
  countryEntriesCount: number;
  isReady: boolean;
}

export interface OfflineReadinessSummary {
  label: string;
  detail: string;
  tone: 'ready' | 'warming' | 'offline' | 'unsupported';
}

export function summarizeOfflineReadiness(
  status: OfflineAtlasCacheStatus,
  isOnline: boolean
): OfflineReadinessSummary {
  if (!isOnline) {
    return status.isReady
      ? {
          label: 'Offline Mode · Map Ready',
          detail: 'Serving cached 50m World Atlas geometry and country metadata locally.',
          tone: 'offline',
        }
      : {
          label: 'Offline Mode',
          detail: 'Reconnect once to finish caching full World Atlas geometry and metadata.',
          tone: 'offline',
        };
  }
  if (!status.supported) {
    return {
      label: 'Browser Storage Only',
      detail: 'Service worker caching is not available in this browser context.',
      tone: 'unsupported',
    };
  }
  if (status.isReady) {
    const extra =
      status.countryEntriesCount > 0
        ? ` + ${status.countryEntriesCount} cached country dossier${status.countryEntriesCount === 1 ? '' : 's'}`
        : '';
    return {
      label: 'Offline Atlas Ready',
      detail: `50m World Atlas geometry & global metadata cached${extra}.`,
      tone: 'ready',
    };
  }
  return {
    label: 'Caching Atlas Assets',
    detail: 'Storing base World Atlas geometry and country metadata for offline loading.',
    tone: 'warming',
  };
}

async function cacheHasAnyMatchingUrl(cacheName: string, matcher: (url: string) => boolean): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    return keys.some((req) => matcher(req.url));
  } catch {
    return false;
  }
}

export async function inspectOfflineAtlasStatus(): Promise<OfflineAtlasCacheStatus> {
  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof caches !== 'undefined';

  if (!supported) {
    return {
      supported: false,
      swActive: false,
      geometryCached: false,
      metadataCached: false,
      overviewCached: false,
      countryEntriesCount: 0,
      isReady: false,
    };
  }

  let swActive = false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    swActive = Boolean(navigator.serviceWorker.controller || reg?.active);
  } catch {
    swActive = false;
  }

  const [geometryCached, metadataCached, overviewCached, countryEntriesCount] = await Promise.all([
    cacheHasAnyMatchingUrl(
      ATLAS_GEOMETRY_CACHE_NAME,
      (url) => url.includes('/api/world-atlas') || url.includes('world-atlas@2/countries-50m.json')
    ),
    cacheHasAnyMatchingUrl(ATLAS_METADATA_CACHE_NAME, (url) => url.includes('/api/countries/')),
    cacheHasAnyMatchingUrl(ATLAS_METADATA_CACHE_NAME, (url) => url.includes('/api/overview-metrics')),
    (async () => {
      try {
        const cache = await caches.open(ATLAS_COUNTRY_DATA_CACHE_NAME);
        const keys = await cache.keys();
        return keys.length;
      } catch {
        return 0;
      }
    })(),
  ]);

  return {
    supported,
    swActive,
    geometryCached,
    metadataCached,
    overviewCached,
    countryEntriesCount,
    isReady: geometryCached && metadataCached,
  };
}

/**
 * Proactively caches base 50m World Atlas geometry and critical country metadata into Cache Storage
 * so the map interface loads reliably even if the user goes offline immediately after first load.
 */
export async function warmOfflineAtlasCache(forceRefresh = false): Promise<OfflineAtlasCacheStatus> {
  if (typeof window === 'undefined' || typeof caches === 'undefined') {
    return inspectOfflineAtlasStatus();
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return inspectOfflineAtlasStatus();
  }

  try {
    const [geomCache, metaCache, shellCache] = await Promise.all([
      caches.open(ATLAS_GEOMETRY_CACHE_NAME),
      caches.open(ATLAS_METADATA_CACHE_NAME),
      caches.open('lefatshe-app-shell-v1'),
    ]);

    const cacheUrl = async (cache: Cache, url: string) => {
      try {
        if (!forceRefresh) {
          const existing = await cache.match(url, { ignoreSearch: true });
          if (existing) return;
        }
        const res = await fetch(url, { cache: forceRefresh ? 'no-cache' : 'default' });
        if (res.ok) {
          await cache.put(url, res.clone());
        }
      } catch {
        // Non-fatal: individual warm-up retries on next online load
      }
    };

    await Promise.allSettled([
      ...CRITICAL_GEOMETRY_URLS.map((u) => cacheUrl(geomCache, u)),
      ...CRITICAL_METADATA_URLS.map((u) => cacheUrl(metaCache, u)),
      cacheUrl(shellCache, '/atlas'),
    ]);
  } catch {
    // Restricted storage context
  }

  return inspectOfflineAtlasStatus();
}
