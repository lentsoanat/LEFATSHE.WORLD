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

/** Shared limiter for Gemini-backed routes. Per warm instance; paired with response caches. */
export const aiPostRateLimiter = createAiRateLimiter();

export const AI_POST_PATHS = new Set([
  '/api/briefing',
  '/api/sector-deep-dive',
  '/api/ai-intelligence',
  '/api/trends-sentiment',
  '/api/human-interest',
  '/api/sector-workforce',
]);

export function clientIpFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  fallback = 'unknown'
): string {
  const forwarded = headers['x-forwarded-for'] ?? headers['X-Forwarded-For'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const ip = raw?.split(',')[0]?.trim();
  return ip && ip.length > 0 ? ip.slice(0, 80) : fallback;
}

/** CDN cache windows for public GET feeds. AI routes stay uncached. */
export function publicCacheSeconds(pathname: string): number {
  if (pathname.startsWith('/api/weather-disruptions')) return 120;
  if (pathname.startsWith('/api/ocean-turmoil')) return 300;
  if (pathname.startsWith('/api/country-live-feed')) return 120;
  if (pathname.startsWith('/api/youtube/')) return 300;
  if (pathname.startsWith('/api/overview-metrics')) return 15 * 60;
  if (pathname.startsWith('/api/countries/')) return 6 * 60 * 60;
  if (pathname.startsWith('/api/country-dossier/')) return 3 * 60 * 60;
  if (pathname.startsWith('/api/official-stats/')) return 6 * 60 * 60;
  if (pathname.startsWith('/api/encyclopedia-reader')) return 6 * 60 * 60;
  return 0;
}
