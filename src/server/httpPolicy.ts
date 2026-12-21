export interface RateLimitDecision {
  ok: boolean;
  retryAfterSec: number;
  remaining: number;
}

export function createAiRateLimiter(options?: {
  windowMs?: number;
  maxPerWindow?: number;
  now?: () => number;
}) {
  const windowMs = options?.windowMs ?? 10 * 60 * 1000;
  const maxPerWindow = options?.maxPerWindow ?? 16;
  const now = options?.now ?? (() => Date.now());
  const buckets = new Map<string, number[]>();

  return {
    consume(key: string): RateLimitDecision {
      const t = now();
      const recent = (buckets.get(key) ?? []).filter((ts) => t - ts < windowMs);
      if (recent.length >= maxPerWindow) {
        const oldest = recent[0] ?? t;
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (t - oldest)) / 1000));
        buckets.set(key, recent);
        return { ok: false, retryAfterSec, remaining: 0 };
      }
      recent.push(t);
      buckets.set(key, recent);
      return { ok: true, retryAfterSec: 0, remaining: maxPerWindow - recent.length };
    },
  };
}

/** Shared limiter for routes that still call a paid model. Keyless public composers are not in this set. */
export const aiPostRateLimiter = createAiRateLimiter();

export const AI_POST_PATHS = new Set<string>([]);

export function clientIpFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  fallback = 'unknown'
): string {
  const forwarded = headers['x-forwarded-for'] ?? headers['X-Forwarded-For'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const ip = raw?.split(',')[0]?.trim();
  return ip && ip.length > 0 ? ip.slice(0, 80) : fallback;
}

/** Browser max-age plus the headers Vercel's edge actually caches. */
export function publicCacheHeaders(seconds: number): Record<string, string> {
  const shared = `public, s-maxage=${seconds}, stale-while-revalidate=120`;
  return {
    'Cache-Control': `public, max-age=30, s-maxage=${seconds}, stale-while-revalidate=120`,
    'CDN-Cache-Control': shared,
    'Vercel-CDN-Cache-Control': shared,
  };
}

/** CDN cache windows for public GET feeds. AI routes stay uncached. */
export function publicCacheSeconds(pathname: string): number {
  if (pathname.startsWith('/api/weather-disruptions')) return 120;
  if (pathname.startsWith('/api/ocean-turmoil')) return 300;
  if (pathname.startsWith('/api/country-live-feed')) return 120;
  if (pathname.startsWith('/api/youtube/')) return 300;
  if (pathname.startsWith('/api/public-pulse')) return 10 * 60;
  if (pathname.startsWith('/api/overview-metrics')) return 15 * 60;
  if (pathname.startsWith('/api/industry-leaderboard')) return 15 * 60;
  if (pathname.startsWith('/api/country-indicators/')) return 6 * 60 * 60;
  if (pathname.startsWith('/api/countries/')) return 6 * 60 * 60;
  if (pathname.startsWith('/api/country-dossier/')) return 3 * 60 * 60;
  if (pathname.startsWith('/api/official-stats/')) return 6 * 60 * 60;
  if (pathname.startsWith('/api/world-atlas')) return 24 * 60 * 60;
  if (pathname.startsWith('/api/radio/stations')) return 15 * 60;
  if (pathname.startsWith('/api/public-places')) return 30 * 60;
  if (pathname.startsWith('/api/encyclopedia-reader')) return 6 * 60 * 60;
  if (pathname.startsWith('/api/fx-rates')) return 30 * 60;
  return 0;
}
