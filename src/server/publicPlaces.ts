import type { CountryPublicPlacesPayload, PublicPlaceItem } from '../types/atlas';

export interface PublicPlacesRequest {
  countryName: string;
  capital?: string;
  iso2?: string;
  topic?: string;
  customQuery?: string;
  latitude?: number | null;
  longitude?: number | null;
}

const PUBLIC_USER_AGENT =
  'LEFATSHE.WORLD/2.0 (https://lefatshe.world; free-public-open-data-atlas)';

const TOPIC_KEYWORDS: Record<
  string,
  { osmPhrase: string; wikiPhrase: string; defaultCategory: string }
> = {
  landmarks: {
    osmPhrase: 'monument landmark museum attraction',
    wikiPhrase: 'famous landmark monument tourist attraction',
    defaultCategory: 'Landmark',
  },
  airports: {
    osmPhrase: 'international airport',
    wikiPhrase: 'international airport',
    defaultCategory: 'Airport & Transit',
  },
  nature: {
    osmPhrase: 'national park nature reserve botanical garden',
    wikiPhrase: 'national park nature reserve',
    defaultCategory: 'Nature & Park',
  },
  culture: {
    osmPhrase: 'museum cultural center historic market theatre',
    wikiPhrase: 'museum art gallery heritage cultural center',
    defaultCategory: 'Culture & Heritage',
  },
  universities: {
    osmPhrase: 'university institute college',
    wikiPhrase: 'university',
    defaultCategory: 'University & Education',
  },
};

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildOsmPinUrl(lat: number, lng: number, zoom = 15): string {
  const latStr = lat.toFixed(5);
  const lngStr = lng.toFixed(5);
  return `https://www.openstreetmap.org/?mlat=${latStr}&mlon=${lngStr}#map=${zoom}/${latStr}/${lngStr}`;
}

export function normalizeWikiUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
    return null;
  }
  // Nominatim extratags.wikipedia comes as "en:Table Mountain"
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 6) {
    const lang = trimmed.slice(0, colonIdx).replace(/[^a-z-]/gi, '').toLowerCase() || 'en';
    const title = trimmed.slice(colonIdx + 1).trim();
    if (!title) return null;
    return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
  }
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(trimmed.replace(/\s+/g, '_'))}`;
}

export function buildPublicPlacesQuery(req: PublicPlacesRequest): {
  osmQuery: string;
  wikiQuery: string;
  displayQuery: string;
  defaultCategory: string;
} {
  const country = cleanText(req.countryName, 80);
  const rawCapital = cleanText(req.capital, 80);
  const capital = rawCapital && rawCapital.toUpperCase() !== 'N/A' ? rawCapital : '';
  const custom = cleanText(req.customQuery, 120);
  const topicKey = cleanText(req.topic, 32).toLowerCase() || 'landmarks';
  const topicSpec = TOPIC_KEYWORDS[topicKey] ?? TOPIC_KEYWORDS.landmarks;

  if (custom) {
    const anchor = capital ? `${custom}, ${capital}, ${country}` : `${custom}, ${country}`;
    return {
      osmQuery: anchor,
      wikiQuery: `${custom} ${country}`,
      displayQuery: custom,
      defaultCategory: 'Place of Interest',
    };
  }

  const placeAnchor = capital && topicKey !== 'nature' ? `${capital} ${country}` : country;
  return {
    osmQuery: `${topicSpec.osmPhrase} ${placeAnchor}`,
    wikiQuery: `${topicSpec.wikiPhrase} ${placeAnchor}`,
    displayQuery: `${topicSpec.defaultCategory} in ${capital || country}`,
    defaultCategory: topicSpec.defaultCategory,
  };
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatOsmCategory(rawType: unknown, rawClass: unknown, fallback: string): string {
  const candidate = cleanText(rawType, 40) || cleanText(rawClass, 40);
  if (!candidate || candidate === 'yes' || candidate === 'administrative') {
    return fallback;
  }
  return candidate
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Merges and deduplicates OpenStreetMap Nominatim and Wikipedia place results,
 * combining descriptions and links when both datasets refer to the same site.
 */
export function mergePublicPlaces(
  osmPlaces: PublicPlaceItem[],
  wikiPlaces: PublicPlaceItem[],
  anchorCenter: { lat: number; lng: number } | null,
  maxDistanceKm = 3600
): PublicPlaceItem[] {
  const merged: PublicPlaceItem[] = [];

  const withinRange = (item: PublicPlaceItem): boolean => {
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return false;
    if (Math.abs(item.lat) > 90 || Math.abs(item.lng) > 180) return false;
    if (!anchorCenter) return true;
    return haversineKm(anchorCenter.lat, anchorCenter.lng, item.lat, item.lng) <= maxDistanceKm;
  };

  const upsert = (incoming: PublicPlaceItem) => {
    if (!withinRange(incoming)) return;
    const normName = incoming.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!normName) return;

    const existing = merged.find((item) => {
      const existingNorm = item.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (existingNorm === normName) return true;
      const distKm = haversineKm(item.lat, item.lng, incoming.lat, incoming.lng);
      return distKm < 0.25 && (existingNorm.includes(normName) || normName.includes(existingNorm));
    });

    if (existing) {
      if (!existing.summary && incoming.summary) {
        existing.summary = incoming.summary;
      }
      if (!existing.wikipediaUrl && incoming.wikipediaUrl) {
        existing.wikipediaUrl = incoming.wikipediaUrl;
      }
      if (existing.address.length < incoming.address.length && incoming.address) {
        existing.address = incoming.address;
      }
      if (existing.source !== incoming.source) {
        existing.source = 'combined';
      }
      return;
    }

    merged.push({ ...incoming });
  };

  // Prefer Wikipedia items with rich descriptions first, then enrich/expand with OpenStreetMap
  for (const w of wikiPlaces) upsert(w);
  for (const o of osmPlaces) upsert(o);

  return merged.slice(0, 12);
}

interface NominatimRawItem {
  place_id?: number;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  class?: string;
  extratags?: {
    wikipedia?: string;
  };
}

async function fetchNominatimPlaces(params: {
  query: string;
  iso2: string;
  defaultCategory: string;
  anchorCenter: { lat: number; lng: number } | null;
}): Promise<PublicPlaceItem[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('q', params.query);
  url.searchParams.set('limit', '10');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('extratags', '1');
  if (params.iso2 && /^[a-z]{2}$/i.test(params.iso2)) {
    url.searchParams.set('countrycodes', params.iso2.toLowerCase());
  }
  if (params.anchorCenter) {
    const { lat, lng } = params.anchorCenter;
    const delta = 3.5;
    url.searchParams.set(
      'viewbox',
      `${(lng - delta).toFixed(2)},${(lat + delta).toFixed(2)},${(lng + delta).toFixed(2)},${(lat - delta).toFixed(2)}`
    );
  }

  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': PUBLIC_USER_AGENT,
      Accept: 'application/json',
      'Accept-Language': 'en',
    },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];
  const raw = (await res.json()) as unknown;
  if (!Array.isArray(raw)) return [];

  const results: PublicPlaceItem[] = [];
  for (const entry of raw as NominatimRawItem[]) {
    const lat = Number(entry.lat);
    const lng = Number(entry.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const displayName = cleanText(entry.display_name, 180);
    const name =
      cleanText(entry.name, 100) ||
      cleanText(displayName.split(',')[0], 100) ||
      'OpenStreetMap Place';
    results.push({
      id: `osm-${entry.place_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
      name,
      category: formatOsmCategory(entry.type, entry.class, params.defaultCategory),
      address: displayName || `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      summary: null,
      lat,
      lng,
      source: 'openstreetmap',
      osmUrl: buildOsmPinUrl(lat, lng),
      wikipediaUrl: normalizeWikiUrl(entry.extratags?.wikipedia),
    });
  }
  return results;
}

interface WikiPageRaw {
  pageid?: number;
  title?: string;
  extract?: string;
  fullurl?: string;
  coordinates?: Array<{ lat?: number; lon?: number }>;
}

async function fetchWikipediaSearchPlaces(params: {
  query: string;
  countryName: string;
  defaultCategory: string;
  anchorCenter: { lat: number; lng: number } | null;
}): Promise<PublicPlaceItem[]> {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('format', 'json');
  url.searchParams.set('generator', 'search');
  url.searchParams.set('gsrsearch', params.query);
  url.searchParams.set('gsrlimit', '14');
  url.searchParams.set('prop', 'coordinates|extracts|info');
  url.searchParams.set('inprop', 'url');
  url.searchParams.set('exintro', '1');
  url.searchParams.set('explaintext', '1');
  url.searchParams.set('exsentences', '2');
  url.searchParams.set('origin', '*');

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': PUBLIC_USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: { pages?: Record<string, WikiPageRaw> };
  };
  const pages = Object.values(data.query?.pages ?? {});
  const out: PublicPlaceItem[] = [];

  for (const page of pages) {
    const coord = page.coordinates?.[0];
    if (!coord || typeof coord.lat !== 'number' || typeof coord.lon !== 'number') continue;
    const title = cleanText(page.title, 110);
    if (!title) continue;
    // Skip generic list articles
    if (/^list of\b/i.test(title)) continue;
    const summary = cleanText(page.extract, 260) || null;
    const wikiUrl =
      normalizeWikiUrl(page.fullurl) ??
      `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;

    out.push({
      id: `wiki-${page.pageid ?? title}`,
      name: title,
      category: params.defaultCategory,
      address: params.countryName,
      summary,
      lat: coord.lat,
      lng: coord.lon,
      source: 'wikipedia',
      osmUrl: buildOsmPinUrl(coord.lat, coord.lon),
      wikipediaUrl: wikiUrl,
    });
  }

  // Fallback to Wikipedia GeoSearch near the capital/country center if few geotagged search hits
  if (out.length < 4 && params.anchorCenter) {
    try {
      const geoUrl = new URL('https://en.wikipedia.org/w/api.php');
      geoUrl.searchParams.set('action', 'query');
      geoUrl.searchParams.set('format', 'json');
      geoUrl.searchParams.set('generator', 'geosearch');
      geoUrl.searchParams.set(
        'ggscoord',
        `${params.anchorCenter.lat.toFixed(4)}|${params.anchorCenter.lng.toFixed(4)}`
      );
      geoUrl.searchParams.set('ggsradius', '10000');
      geoUrl.searchParams.set('ggslimit', '8');
      geoUrl.searchParams.set('prop', 'coordinates|extracts|info');
      geoUrl.searchParams.set('inprop', 'url');
      geoUrl.searchParams.set('exintro', '1');
      geoUrl.searchParams.set('explaintext', '1');
      geoUrl.searchParams.set('exsentences', '2');
      geoUrl.searchParams.set('origin', '*');

      const geoRes = await fetch(geoUrl.toString(), {
        headers: { 'User-Agent': PUBLIC_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (geoRes.ok) {
        const geoData = (await geoRes.json()) as {
          query?: { pages?: Record<string, WikiPageRaw> };
        };
        for (const page of Object.values(geoData.query?.pages ?? {})) {
          const coord = page.coordinates?.[0];
          if (!coord || typeof coord.lat !== 'number' || typeof coord.lon !== 'number') continue;
          const title = cleanText(page.title, 110);
          if (!title || /^list of\b/i.test(title)) continue;
          out.push({
            id: `wiki-geo-${page.pageid ?? title}`,
            name: title,
            category: 'Nearby Notable Place',
            address: params.countryName,
            summary: cleanText(page.extract, 260) || null,
            lat: coord.lat,
            lng: coord.lon,
            source: 'wikipedia',
            osmUrl: buildOsmPinUrl(coord.lat, coord.lon),
            wikipediaUrl:
              normalizeWikiUrl(page.fullurl) ??
              `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`,
          });
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  return out;
}

/**
 * Fetches live geotagged landmarks, transit hubs, parks, cultural sites, and universities
 * using 100% free, keyless public open data (OpenStreetMap Nominatim + Wikipedia).
 */
export async function fetchPublicPlacesForCountry(
  req: PublicPlacesRequest
): Promise<CountryPublicPlacesPayload> {
  const countryName = cleanText(req.countryName, 80);
  const capital = cleanText(req.capital, 80);
  const iso2 = cleanText(req.iso2, 4).toUpperCase();
  const topic = cleanText(req.topic, 32) || 'landmarks';
  const anchorCenter =
    typeof req.latitude === 'number' &&
    typeof req.longitude === 'number' &&
    Number.isFinite(req.latitude) &&
    Number.isFinite(req.longitude)
      ? { lat: req.latitude, lng: req.longitude }
      : null;

  const { osmQuery, wikiQuery, displayQuery, defaultCategory } = buildPublicPlacesQuery(req);

  const [osmSettled, wikiSettled] = await Promise.allSettled([
    fetchNominatimPlaces({
      query: osmQuery,
      iso2,
      defaultCategory,
      anchorCenter,
    }),
    fetchWikipediaSearchPlaces({
      query: wikiQuery,
      countryName,
      defaultCategory,
      anchorCenter,
    }),
  ]);

  const osmPlaces = osmSettled.status === 'fulfilled' ? osmSettled.value : [];
  const wikiPlaces = wikiSettled.status === 'fulfilled' ? wikiSettled.value : [];

  const places = mergePublicPlaces(osmPlaces, wikiPlaces, anchorCenter);
  const sourcesUsed: string[] = [];
  if (osmPlaces.length > 0) sourcesUsed.push('OpenStreetMap Nominatim');
  if (wikiPlaces.length > 0) sourcesUsed.push('Wikipedia GeoSearch');
  if (sourcesUsed.length === 0) {
    sourcesUsed.push('OpenStreetMap', 'Wikipedia');
  }

  const center =
    places.length > 0
      ? { lat: places[0].lat, lng: places[0].lng }
      : anchorCenter;

  return {
    countryName,
    capital,
    iso2,
    topic,
    query: displayQuery,
    center,
    places,
    sourcesUsed,
    generatedAt: new Date().toISOString(),
  };
}
