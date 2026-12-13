/** Same crawlers as the `/atlas` rewrite in vercel.json. */
const LINK_PREVIEW_BOT =
  /facebookexternalhit|Twitterbot|Slackbot|WhatsApp|LinkedInBot|Discordbot|TelegramBot/i;

export function isLinkPreviewBot(userAgent: string | string[] | undefined): boolean {
  const ua = Array.isArray(userAgent) ? userAgent.join(' ') : userAgent || '';
  return LINK_PREVIEW_BOT.test(ua);
}

function splitUrl(url: string): { path: string; search: string } {
  const hashless = url.split('#')[0] ?? url;
  const queryAt = hashless.indexOf('?');
  const path = queryAt === -1 ? hashless : hashless.slice(0, queryAt);
  const search = queryAt === -1 ? '' : hashless.slice(queryAt);
  const normalized = path.length > 1 ? path.replace(/\/+$/, '') : path || '/';
  return { path: normalized || '/', search };
}

/** Map a public `/atlas` URL onto the preview route, keeping the query string. */
export function atlasPathToPreviewUrl(url: string): string | null {
  const { path, search } = splitUrl(url);
  if (path !== '/atlas' && !path.startsWith('/atlas/')) return null;
  return `/api/preview${search}`;
}

/**
 * Browsers keep the SPA. Link-unfurl bots are rewritten to `/api/preview` so
 * `/atlas?country=…` returns HTML instead of Express's "Cannot GET /atlas".
 */
export function rewriteLinkPreviewUrl(
  url: string,
  userAgent: string | string[] | undefined
): string | null {
  if (!isLinkPreviewBot(userAgent)) return null;
  return atlasPathToPreviewUrl(url);
}
