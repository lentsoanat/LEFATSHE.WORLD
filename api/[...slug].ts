import type { IncomingMessage, ServerResponse } from 'node:http';
import { atlasPathToPreviewUrl } from '../src/server/linkPreview.ts';
import { createExpressApp } from '../server.ts';

/**
 * One Fluid Compute function serves every `/api/*` route.
 * The Vite build stays a static SPA; this file is the only server entry Vercel should bundle.
 */
let appPromise: ReturnType<typeof createExpressApp> | null = null;

function getApp() {
  if (!appPromise) {
    appPromise = createExpressApp({ withFrontend: false });
  }
  return appPromise;
}

function restoreApiUrl(req: IncomingMessage): void {
  const url = req.url || '/';
  if (url.startsWith('/api/')) return;
  // The crawler rewrite invokes this function with the public `/atlas?...`
  // URL still in req.url and without a slug, which Express answers as
  // "Cannot GET /atlas".
  const previewUrl = atlasPathToPreviewUrl(url);
  if (previewUrl) {
    req.url = previewUrl;
    return;
  }
  const query = req as IncomingMessage & { query?: { slug?: string | string[] } };
  const slug = query.query?.slug;
  if (!slug) return;
  const joined = Array.isArray(slug) ? slug.join('/') : slug;
  const search = url.includes('?') ? url.slice(url.indexOf('?')) : '';
  req.url = `/api/${joined}${search}`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  restoreApiUrl(req);
  const app = await getApp();
  app(req, res);
}

export const maxDuration = 120;
