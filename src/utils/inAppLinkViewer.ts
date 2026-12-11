/**
 * Pure URL normalization, embed adaptation, and history-stack state helpers
 * for the universal maximizable/minimizable In-App Link Window.
 */

export interface InAppLinkEntry {
  url: string;
  title: string;
}

export interface InAppLinkHistoryState {
  entries: InAppLinkEntry[];
  index: number;
}

export interface EmbeddableLinkResolution {
  embedUrl: string;
  hint: 'youtube' | 'wikipedia' | 'generic';
}

/**
 * Validates and normalizes an external link URL for safe in-app viewing.
 * Rejects non-HTTP(S) schemes such as javascript:, data:, or file:.
 */
export function normalizeInAppUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Extracts a clean display hostname (without leading www.) from an HTTP(S) URL.
 */
export function extractDomainLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

/**
 * Determines whether a link href on the page is an external HTTP(S) URL
 * that should be intercepted and opened inside the in-app window.
 */
export function shouldInterceptExternalLink(
  rawHref: string | null | undefined,
  currentOrigin?: string
): boolean {
  if (!rawHref) return false;
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('/')) return false;
  const normalized = normalizeInAppUrl(trimmed);
  if (!normalized) return false;
  if (currentOrigin) {
    try {
      const targetOrigin = new URL(normalized).origin;
      if (targetOrigin === currentOrigin) return false;
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Adapts well-known media/reference URLs into clean embed-friendly equivalents
 * so they load reliably inside an in-app iframe window.
 */
export function resolveEmbeddableLinkUrl(url: string): EmbeddableLinkResolution {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    // YouTube watch / shorts / youtu.be -> embed player
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (id) {
        return {
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(id)}?rel=0`,
          hint: 'youtube',
        };
      }
    }
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        const vid = parsed.searchParams.get('v');
        if (vid) {
          return {
            embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?rel=0`,
            hint: 'youtube',
          };
        }
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        const vid = parsed.pathname.split('/')[2];
        if (vid) {
          return {
            embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?rel=0`,
            hint: 'youtube',
          };
        }
      }
      if (parsed.pathname === '/results') {
        const searchQuery = parsed.searchParams.get('search_query');
        if (searchQuery) {
          return {
            embedUrl: `https://www.youtube.com/embed?listType=search&list=${encodeURIComponent(searchQuery)}`,
            hint: 'youtube',
          };
        }
      }
    }

    if (host.endsWith('.wikipedia.org')) {
      return { embedUrl: parsed.toString(), hint: 'wikipedia' };
    }

    return { embedUrl: parsed.toString(), hint: 'generic' };
  } catch {
    return { embedUrl: url, hint: 'generic' };
  }
}

const FRAME_BLOCKED_HOST_SUFFIXES = [
  // Social & developer platforms
  'x.com',
  'twitter.com',
  'github.com',
  'linkedin.com',
  'facebook.com',
  'instagram.com',
  'reddit.com',
  // Official statistical agencies & multilateral series
  'worldbank.org',
  'imf.org',
  'who.int',
  'un.org',
  'unesco.org',
  'unicef.org',
  'fao.org',
  'ilo.org',
  'itu.int',
  'wto.org',
  'oecd.org',
  'ecb.europa.eu',
  'afdb.org',
  'opendataforafrica.org',
  'cia.gov',
  'nasa.gov',
  'nih.gov',
  'protectedplanet.net',
  'climatewatchdata.org',
  'reliefweb.int',
  // Knowledge Base portals, academic indexes & open datasets
  'google.com',
  'kaggle.com',
  'huggingface.co',
  'ourworldindata.org',
  'oec.world',
  'tradingeconomics.com',
  'openalex.org',
  'arxiv.org',
  'semanticscholar.org',
  'si.edu',
  'metmuseum.org',
  'archive.org',
  'atlasobscura.com',
  'inaturalist.org',
  'gbif.org',
  'openstreetmap.org',
  'lonelyplanet.com',
  'transparency.org',
  'freedomhouse.org',
  'rsf.org',
  'grokipedia.com',
  // News & financial press
  'reuters.com',
  'bloomberg.com',
  'nytimes.com',
  'wsj.com',
  'bbc.com',
  'bbc.co.uk',
  'cnn.com',
  'economist.com',
  'ft.com',
  'apnews.com',
  'aljazeera.com',
  'theguardian.com',
  'allafrica.com',
  // Global & African sector corporate champions
  'ocpgroup.ma',
  'dangote.com',
  'sasol.com',
  'tsmc.com',
  'bydglobal.com',
  'siemens.com',
  'foxconn.com',
  'bhp.com',
  'aramco.com',
  'tesla.com',
  'microsoft.com',
  'samsung.com',
  'jpmorganchase.com',
  'novonordisk.com',
  'maersk.com',
  'airbus.com',
  'safaricom.co.ke',
  'mtn.com',
  'standardbank.com',
  'ecobank.com',
  'naspers.com',
  'angloamerican.com',
  'debeersgroup.com',
  'sonatrach.com',
  'ethiopianairlines.com',
  'dpworld.com',
  'tangermed.ma',
  'cargill.com',
  'olamgroup.com',
  'nvidia.com',
  'asml.com',
  'catl.com',
  'vestas.com',
  'shell.com',
  'totalenergies.com',
  'vale.com',
  'riotinto.com',
  'glencore.com',
  'apple.com',
  'alphabet.com',
  'amazon.com',
  'pfizer.com',
  'roche.com',
  'lvmh.com',
  'toyota-global.com',
  'volkswagen-group.com',
  'boeing.com',
  'msc.com',
  'cma-cgm.com',
  'elsewedyelectric.com',
  'dangotecement.com',
  'tigerbrands.com',
  'ivanhoemines.com',
  'goldfields.com',
  'debswana.com',
  'managemgroup.com',
  'cmoc.com',
  'kengen.co.ke',
  'masen.ma',
  'iberdrola.com',
  'stellantis.com',
  'roam-electric.com',
  'ampersand.solar',
  'renaultgroup.com',
  'naamsa.net',
  'coficab.com',
  'global.toyota',
  'teraco.co.za',
  'icco.org',
  'gdiz-benin.com',
  'agbiz.co.za',
  'ktdateas.com',
  'adm.com',
  'attijariwafabank.com',
  'afreximbank.com',
  'aspenpharma.com',
  'evapharma.com',
  'akdital.ma',
  'orascom.com',
  'wbho.co.za',
  'vinci.com',
  'shopriteholdings.co.za',
  'mtaess.gov.ma',
  'cbe.org.eg',
  'accor.com',
  'um6p.ma',
  'uct.ac.za',
  'mit.edu',
  'multichoice.com',
  'ifpi.org',
  'byspotify.com',
  'gimas.org',
  'sansa.org.za',
  'oxfordinsights.com',
];

/**
 * Returns true when a URL belongs to a domain known to forbid cross-origin iframe embedding
 * (X-Frame-Options: DENY / CSP frame-ancestors), so the In-App Link Window opens directly
 * into clean Reader View without emitting browser CSP framing errors.
 */
export function prefersReaderView(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return FRAME_BLOCKED_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

export function createLinkHistory(initial?: InAppLinkEntry): InAppLinkHistoryState {
  if (!initial) return { entries: [], index: -1 };
  return { entries: [initial], index: 0 };
}

export function pushLinkHistory(
  state: InAppLinkHistoryState,
  next: InAppLinkEntry
): InAppLinkHistoryState {
  const current = state.index >= 0 ? state.entries[state.index] : null;
  if (current && current.url === next.url) {
    return state;
  }
  const truncated = state.entries.slice(0, state.index + 1);
  const updated = [...truncated, next].slice(-25);
  return {
    entries: updated,
    index: updated.length - 1,
  };
}

export function canGoBackHistory(state: InAppLinkHistoryState): boolean {
  return state.index > 0;
}

export function canGoForwardHistory(state: InAppLinkHistoryState): boolean {
  return state.index >= 0 && state.index < state.entries.length - 1;
}

export function goBackHistory(state: InAppLinkHistoryState): InAppLinkHistoryState {
  if (!canGoBackHistory(state)) return state;
  return { ...state, index: state.index - 1 };
}

export function goForwardHistory(state: InAppLinkHistoryState): InAppLinkHistoryState {
  if (!canGoForwardHistory(state)) return state;
  return { ...state, index: state.index + 1 };
}
