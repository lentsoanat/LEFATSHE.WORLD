import type { RadioStation } from '../types/atlas.ts';
import { selectedCountryAliases, stationIndicatesForeignCountry } from './radioCountryFilter.ts';

export interface RawRadioBrowserStation {
  stationuuid?: string;
  name?: string;
  url?: string;
  url_resolved?: string;
  homepage?: string;
  favicon?: string;
  tags?: string;
  country?: string;
  countrycode?: string;
  state?: string;
  language?: string;
  votes?: number;
  codec?: string;
  bitrate?: number;
  hls?: number;
  lastcheckok?: number;
  clickcount?: number;
  clicktrend?: number;
}

const PRIVATE_HOST_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./,
  /^\[?::1\]?$/i,
  /^\[?fe80:/i,
  /^\[?fc/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
];

/**
 * Validates that a radio stream or homepage URL is a safe public HTTP(S) URL.
 * Rejects private, loopback, link-local, or non-HTTP(S) hosts to protect the audio proxy from SSRF.
 */
export function isSafeRadioStreamUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.')) {
      return false;
    }
    if (PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const UNSUPPORTED_CODECS = new Set(['WMA', 'WMV', 'ASF', 'REALAUDIO', 'RA', 'UNKNOWN-HLS', 'FLV']);
const NATIVE_BROWSER_CODECS = new Set(['MP3', 'AAC', 'AAC+', 'OGG', 'OPUS', 'WEBM', 'FLAC']);

export function isHlsStreamUrl(url: string): boolean {
  return url.trim().toLowerCase().includes('.m3u8');
}

/**
 * Returns true if the player can play this stream across Chromium, Safari, and Firefox.
 * Curated HTTPS HLS streams (codec === 'HLS') are supported via hls.js / native Safari HLS,
 * while unverified third-party Radio Browser HLS feeds remain excluded to prevent CORS failures.
 */
export function isBrowserPlayableCodec(
  codec: string | undefined,
  url: string,
  hls?: number
): boolean {
  if (hls === 1) return false;
  const lowerUrl = url.trim().toLowerCase();
  const normalized = (codec || '').trim().toUpperCase();
  if (
    lowerUrl.endsWith('.pls') ||
    lowerUrl.endsWith('.m3u') ||
    lowerUrl.endsWith('.asx') ||
    lowerUrl.endsWith('.ram')
  ) {
    return false;
  }
  if (lowerUrl.includes('.m3u8')) {
    return normalized === 'HLS' && lowerUrl.startsWith('https://');
  }
  if (!normalized) return true;
  if (UNSUPPORTED_CODECS.has(normalized)) return false;
  if (normalized.includes('HLS')) return false;
  return NATIVE_BROWSER_CODECS.has(normalized) || normalized.startsWith('MP3') || normalized.startsWith('AAC');
}

/**
 * Normalizes a station name so multiple bitrates or regional mirror entries of the same broadcaster collapse cleanly.
 */
export function normalizeStationNameKey(rawName: string): string {
  return rawName
    .toLowerCase()
    .replace(/\b(\d{2,3}\s?k(bps)?|mp3|aac\+?|ogg|hd|hq|lq|stream|live|radio\s*stream|low|high)\b/gi, ' ')
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function cleanTags(rawTags: string | undefined): string[] {
  if (!rawTags) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of rawTags.split(',')) {
    const cleaned = part.trim().replace(/\s+/g, ' ');
    if (!cleaned || cleaned.length < 2 || cleaned.length > 26) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned.charAt(0).toUpperCase() + cleaned.slice(1));
    if (out.length >= 3) break;
  }
  return out;
}

const GEO_OR_GENERIC_TAGS = new Set([
  'music',
  'radio',
  'fm',
  'am',
  'online',
  'live',
  'various',
  'misc',
  'general',
  'africa',
  'african',
]);

function classicalSupportedByStation(name: string, tags: string[]): boolean {
  const supportHay = `${name} ${tags.filter((tag) => !/^classical$/i.test(tag)).join(' ')}`.toLowerCase();
  return /\b(classical|orchestra|symphony|opera|baroque|philharmonic|chamber music|concerto|classic fm)\b/.test(
    supportHay
  );
}

/**
 * Keep genre tags only when the station name or remaining tags actually support them.
 * Radio Browser often stamps unrelated streams as "Classical".
 */
export function sanitizeRadioGenreTags(
  name: string,
  tags: string[],
  iso2 = '',
  countryName = ''
): string[] {
  const aliases = new Set(selectedCountryAliases(iso2, countryName));
  const kept: string[] = [];
  for (const tag of tags) {
    const key = tag.trim().toLowerCase();
    if (!key || GEO_OR_GENERIC_TAGS.has(key) || aliases.has(key)) continue;
    if (key === 'classical' && !classicalSupportedByStation(name, tags)) continue;
    kept.push(tag);
  }
  return kept;
}

export function compactStationNameKey(rawName: string, countryName = ''): string {
  let key = normalizeStationNameKey(rawName);
  const country = countryName.trim().toLowerCase();
  if (country) {
    key = key.replace(new RegExp(`\\b${country.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), ' ');
  }
  return key
    .replace(/\b(fm|am|radio|station)\b/g, ' ')
    .replace(/\s+/g, '')
    .trim();
}

export function streamHostKey(streamUrl: string): string {
  try {
    return new URL(streamUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = i - 1;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = a[i - 1] === b[j - 1] ? last : Math.min(last, prev[j], prev[j - 1]) + 1;
      last = prev[j];
      prev[j] = next;
    }
  }
  return prev[b.length];
}

export function stationsAreNearDuplicates(
  a: Pick<RadioStation, 'name' | 'streamUrl'>,
  b: Pick<RadioStation, 'name' | 'streamUrl'>,
  countryName = ''
): boolean {
  const nameA = normalizeStationNameKey(a.name);
  const nameB = normalizeStationNameKey(b.name);
  if (nameA && nameA === nameB) return true;

  const compactA = compactStationNameKey(a.name, countryName);
  const compactB = compactStationNameKey(b.name, countryName);
  if (compactA && compactA === compactB) return true;

  const minLen = Math.min(compactA.length, compactB.length);
  const distance = compactA && compactB ? levenshteinDistance(compactA, compactB) : 99;
  if (minLen >= 6 && distance <= 2) return true;

  const hostA = streamHostKey(a.streamUrl);
  const hostB = streamHostKey(b.streamUrl);
  if (hostA && hostA === hostB && minLen >= 5) {
    if (compactA.includes(compactB) || compactB.includes(compactA)) return true;
    if (distance <= 3) return true;
  }
  return false;
}

export function stationBelongsToSelectedCountry(
  raw: RawRadioBrowserStation,
  iso2: string,
  countryName: string
): boolean {
  const selected = iso2.trim().toUpperCase();
  const code = (raw.countrycode || '').trim().toUpperCase();
  if (selected && code && code !== selected) return false;
  if (stationIndicatesForeignCountry(raw, selected, countryName)) return false;
  return true;
}

function cleanDisplayName(rawName: string): string {
  return rawName
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
}

function scoreStationCandidate(raw: RawRadioBrowserStation, resolvedUrl: string): number {
  let score = 0;
  const clicks = typeof raw.clickcount === 'number' && Number.isFinite(raw.clickcount) ? raw.clickcount : 0;
  const votes = typeof raw.votes === 'number' && Number.isFinite(raw.votes) ? raw.votes : 0;
  const bitrate = typeof raw.bitrate === 'number' && Number.isFinite(raw.bitrate) ? raw.bitrate : 0;
  const codec = (raw.codec || '').trim().toUpperCase();

  // Popularity forms the core signal (logarithmic dampening prevents one runaway counter from hiding quality)
  score += Math.log10(Math.max(1, clicks + 1)) * 34;
  score += Math.log10(Math.max(1, votes + 1)) * 22;

  if (raw.lastcheckok === 1) score += 28;
  if (resolvedUrl.startsWith('https://')) score += 18;
  if (codec === 'MP3' || codec === 'AAC' || codec === 'AAC+') score += 14;
  else if (codec === 'OGG' || codec === 'OPUS') score += 10;

  if (bitrate >= 64 && bitrate <= 320) score += 10;
  else if (bitrate >= 32 && bitrate < 64) score += 4;

  if (raw.favicon && isSafeRadioStreamUrl(raw.favicon)) score += 3;
  if (raw.tags && raw.tags.trim().length > 0) score += 2;
  return score;
}

export const DEFAULT_RADIO_STATION_LIMIT = 20;
export const MAX_RADIO_STATION_LIMIT = 24;

export type RadioGenreFilter = 'all' | 'news' | 'music' | 'culture';

/**
 * Classifies a radio station into a clean user-facing listening lane for media filtering.
 */
export function classifyRadioGenre(station: Pick<RadioStation, 'name' | 'tags'>): Exclude<RadioGenreFilter, 'all'> {
  const haystack = `${station.name} ${station.tags.join(' ')}`.toLowerCase();
  if (/\b(news|talk|info|world service|public radio|current affairs|politics|business|finance|sport|bbc|rfi|npr|wnyc|lbc|702|capetalk)\b/.test(haystack)) {
    return 'news';
  }
  if (/\b(culture|community|classical|jazz|traditional|folk|heritage|swahili|pidgin|arabic|world|documentary|arts|education)\b/.test(haystack)) {
    return 'culture';
  }
  return 'music';
}

/**
 * Filters a country's radio station list by genre lane and free-text query (name, city, language, tags).
 */
export function filterRadioStations(
  stations: RadioStation[],
  genre: RadioGenreFilter,
  query: string
): RadioStation[] {
  const q = query.trim().toLowerCase();
  return stations.filter((st) => {
    if (genre !== 'all' && classifyRadioGenre(st) !== genre) return false;
    if (!q) return true;
    const hay = `${st.name} ${st.state ?? ''} ${st.language ?? ''} ${st.tags.join(' ')} ${st.codec}`.toLowerCase();
    return hay.includes(q);
  });
}

/**
 * Filters, deduplicates, scores, and ranks raw Radio Browser records into up to 20
 * playable stations for a country.
 */
export function rankAndSelectTopStations(
  rawList: RawRadioBrowserStation[],
  options: {
    iso2: string;
    countryName: string;
    limit?: number;
  }
): RadioStation[] {
  const limit = Math.max(1, Math.min(MAX_RADIO_STATION_LIMIT, options.limit ?? DEFAULT_RADIO_STATION_LIMIT));
  const iso2 = options.iso2.trim().toUpperCase();

  const scored: Array<{ score: number; station: Omit<RadioStation, 'rank'>; nameKey: string }> = [];
  const seenUrls = new Set<string>();

  for (const raw of rawList) {
    const resolvedUrl = (raw.url_resolved || raw.url || '').trim();
    if (!isSafeRadioStreamUrl(resolvedUrl)) continue;
    if (!isBrowserPlayableCodec(raw.codec, resolvedUrl, raw.hls)) continue;
    if (!stationBelongsToSelectedCountry(raw, iso2, options.countryName)) continue;

    const urlKey = resolvedUrl.toLowerCase();
    if (seenUrls.has(urlKey)) continue;
    seenUrls.add(urlKey);

    const name = cleanDisplayName(raw.name || '');
    if (!name || name.length < 2) continue;

    const nameKey = normalizeStationNameKey(name) || urlKey;
    const isHttps = resolvedUrl.startsWith('https://');
    const codec = (raw.codec || 'MP3').trim().toUpperCase() || 'MP3';
    const bitrate =
      typeof raw.bitrate === 'number' && Number.isFinite(raw.bitrate) && raw.bitrate > 0
        ? Math.round(raw.bitrate)
        : null;
    const faviconUrl =
      raw.favicon && isSafeRadioStreamUrl(raw.favicon) && raw.favicon.startsWith('https://')
        ? raw.favicon.trim()
        : null;
    const homepageUrl = raw.homepage && isSafeRadioStreamUrl(raw.homepage) ? raw.homepage.trim() : null;
    const state = raw.state?.trim() ? raw.state.trim().slice(0, 48) : null;
    const language = raw.language?.trim()
      ? raw.language
          .split(',')[0]
          .trim()
          .replace(/^./, (c) => c.toUpperCase())
          .slice(0, 32)
      : null;

    scored.push({
      score: scoreStationCandidate(raw, resolvedUrl),
      nameKey,
      station: {
        id: (raw.stationuuid || `${iso2}-${scored.length + 1}`).trim(),
        name,
        streamUrl: resolvedUrl,
        homepageUrl,
        faviconUrl,
        countryCode: iso2 || (raw.countrycode || '').toUpperCase(),
        countryName: options.countryName || raw.country || iso2,
        state,
        language,
        codec,
        bitrateKbps: bitrate,
        tags: sanitizeRadioGenreTags(name, cleanTags(raw.tags), iso2, options.countryName),
        votes: typeof raw.votes === 'number' && Number.isFinite(raw.votes) ? raw.votes : 0,
        clickCount:
          typeof raw.clickcount === 'number' && Number.isFinite(raw.clickcount) ? raw.clickcount : 0,
        isHttps,
        needsProxy: !isHttps,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Deduplicate identical names and near-duplicates (similar names, or same stream host).
  const chosen: RadioStation[] = [];
  for (const item of scored) {
    if (chosen.some((kept) => stationsAreNearDuplicates(kept, item.station, options.countryName))) {
      continue;
    }
    chosen.push({
      ...item.station,
      rank: chosen.length + 1,
    });
    if (chosen.length >= limit) break;
  }

  return chosen;
}

/**
 * Merges live directory stations with curated fallback stations (deduplicated by name/URL)
 * so countries with sparse Radio Browser results still deliver a rich listening lineup.
 */
export function mergeWithCuratedStations(
  primary: RadioStation[],
  curated: RadioStation[],
  limit = DEFAULT_RADIO_STATION_LIMIT
): RadioStation[] {
  const cap = Math.max(1, Math.min(MAX_RADIO_STATION_LIMIT, limit));
  const out: RadioStation[] = [];
  const seenUrls = new Set<string>();
  const seenNames = new Set<string>();

  for (const st of [...primary, ...curated]) {
    const uKey = st.streamUrl.trim().toLowerCase();
    const nKey = normalizeStationNameKey(st.name) || uKey;
    if (seenUrls.has(uKey) || seenNames.has(nKey)) continue;
    if (out.some((kept) => stationsAreNearDuplicates(kept, st, st.countryName))) continue;
    seenUrls.add(uKey);
    seenNames.add(nKey);
    out.push({
      ...st,
      tags: sanitizeRadioGenreTags(st.name, st.tags, st.countryCode, st.countryName),
      rank: out.length + 1,
    });
    if (out.length >= cap) break;
  }

  return out;
}

/**
 * Computes the playback URL for an HTML5 <audio> element.
 * Routes HTTP streams (or forceProxy failovers) through the same-origin proxy to prevent HTTPS mixed-content blocks.
 */
export function resolvePlaybackUrl(station: Pick<RadioStation, 'streamUrl' | 'needsProxy'>, forceProxy = false): string {
  if (forceProxy || station.needsProxy || station.streamUrl.startsWith('http://')) {
    return `/api/radio/stream?url=${encodeURIComponent(station.streamUrl)}`;
  }
  return station.streamUrl;
}

export function formatRadioStationMeta(station: RadioStation): string {
  const parts: string[] = [];
  const genreTags = sanitizeRadioGenreTags(
    station.name,
    station.tags,
    station.countryCode,
    station.countryName
  );
  if (genreTags.length > 0) {
    parts.push(genreTags.slice(0, 2).join(' / '));
  }
  if (station.state) {
    parts.push(station.state);
  }
  if (station.bitrateKbps) {
    parts.push(`${station.bitrateKbps} kbps ${station.codec}`);
  } else if (station.codec) {
    parts.push(station.codec);
  }
  return parts.join(' · ') || 'Live Broadcast';
}

interface CuratedStationSeed {
  id: string;
  name: string;
  streamUrl: string;
  homepageUrl?: string;
  state?: string;
  language?: string;
  codec: string;
  bitrateKbps: number;
  tags: string[];
}

const CURATED_BY_ISO2: Record<string, CuratedStationSeed[]> = {
  ZA: [
    { id: 'cur-za-metro', name: 'Metro FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/METROFMAAC.aac', homepageUrl: 'https://www.metrofm.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Urban', 'Afropop', 'Hip-Hop'] },
    { id: 'cur-za-yfm', name: 'YFM 99.2', streamUrl: 'https://streaming.fabrik.fm/yfm/echocast/audio/index.m3u8', homepageUrl: 'https://www.yfm.co.za', state: 'Johannesburg', language: 'English', codec: 'HLS', bitrateKbps: 128, tags: ['Youth', 'Amapiano', 'Hip-Hop'] },
    { id: 'cur-za-1', name: 'Jacaranda FM', streamUrl: 'https://edge.iono.fm/xice/jacarandafm_live_medium.aac', homepageUrl: 'https://www.jacarandafm.com', state: 'Gauteng', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Pop', 'News'] },
    { id: 'cur-za-2', name: '702 Talk Radio', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM702AAC.aac', homepageUrl: 'https://www.702.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['News', 'Current Affairs'] },
    { id: 'cur-za-5fm', name: '5FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/5FMAAC.aac', homepageUrl: 'https://www.5fm.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Top 40', 'Youth', 'Pop'] },
    { id: 'cur-za-safm', name: 'SAfm', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/SAFMAAC.aac', homepageUrl: 'https://www.safm.co.za', state: 'National', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['News', 'Current Affairs', 'Talk'] },
    { id: 'cur-za-ukhozi', name: 'Ukhozi FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/UKHOZIFMAAC.aac', homepageUrl: 'https://www.ukhozifm.co.za', state: 'KwaZulu-Natal', language: 'Zulu', codec: 'AAC+', bitrateKbps: 48, tags: ['Culture', 'Afropop', 'News'] },
    { id: 'cur-za-4', name: 'Kaya 959', streamUrl: 'https://edge.iono.fm/xice/82_medium.aac', homepageUrl: 'https://www.kaya959.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Afrosoul', 'Talk'] },
    { id: 'cur-za-7', name: 'KFM 94.5 Cape Town', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KFMAAC.aac', homepageUrl: 'https://www.kfm.co.za', state: 'Western Cape', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Hits', 'Pop'] },
    { id: 'cur-za-goodhope', name: 'Good Hope FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/GOODHOPEFMAAC.aac', homepageUrl: 'https://www.goodhopefm.co.za', state: 'Cape Town', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Urban', 'Hits', 'Talk'] },
    { id: 'cur-za-5', name: 'East Coast Radio', streamUrl: 'https://edge.iono.fm/xice/ecr_live_medium.aac', homepageUrl: 'https://www.ecr.co.za', state: 'KwaZulu-Natal', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Contemporary', 'Hits'] },
    { id: 'cur-za-6', name: '947 Johannesburg', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM947AAC.aac', homepageUrl: 'https://www.947.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Top 40', 'Pop'] },
    { id: 'cur-za-9', name: 'Smile 90.4 FM Cape Town', streamUrl: 'https://edge.iono.fm/xice/212_medium.aac', homepageUrl: 'https://smile904.fm', state: 'Cape Town', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Adult Contemporary', 'Cape Town'] },
    { id: 'cur-za-power', name: 'Power 98.7', streamUrl: 'https://edge.iono.fm/xice/65_medium.aac', homepageUrl: 'https://www.power987.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['News', 'Talk', 'Business'] },
    { id: 'cur-za-hot1027', name: 'Hot 102.7 FM', streamUrl: 'https://edge.iono.fm/xice/57_high.aac', homepageUrl: 'https://hot1027.co.za', state: 'Gauteng', language: 'English', codec: 'AAC', bitrateKbps: 128, tags: ['Old Skool', 'R&B', 'Classic Hits'] },
    { id: 'cur-za-rsg', name: 'RSG - Radio Sonder Grense', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/RSG.mp3', homepageUrl: 'https://www.rsg.co.za', state: 'National', language: 'Afrikaans', codec: 'MP3', bitrateKbps: 96, tags: ['News', 'Culture', 'Talk'] },
    { id: 'cur-za-umhlobo', name: 'Umhlobo Wenene FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/UMHLOBOWENENEAAC.aac', homepageUrl: 'https://www.umhlobowenenefm.co.za', state: 'Eastern Cape', language: 'Xhosa', codec: 'AAC+', bitrateKbps: 48, tags: ['Culture', 'Music', 'News'] },
    { id: 'cur-za-lesedi', name: 'Lesedi FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LESEDIAAC_SC', homepageUrl: 'https://www.lesedifm.co.za', state: 'Free State', language: 'Sesotho', codec: 'AAC+', bitrateKbps: 48, tags: ['Culture', 'Afropop', 'Talk'] },
    { id: 'cur-za-thobela', name: 'Thobela FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/THOBELAAAC.aac', homepageUrl: 'https://www.thobelafm.co.za', state: 'Limpopo', language: 'Sepedi', codec: 'AAC+', bitrateKbps: 48, tags: ['Culture', 'Music', 'News'] },
    { id: 'cur-za-motsweding', name: 'Motsweding FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/MOTSWEDINGAAC.aac', homepageUrl: 'https://www.motswedingfm.co.za', state: 'North West', language: 'Setswana', codec: 'AAC+', bitrateKbps: 48, tags: ['Culture', 'Music', 'Talk'] },
    { id: 'cur-za-10', name: 'OFM Central SA', streamUrl: 'https://edge.iono.fm/xice/ofm_live_medium.aac', homepageUrl: 'https://www.ofm.co.za', state: 'Free State', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Pop', 'Community'] },
  ],
  US: [
    { id: 'cur-us-1', name: 'KEXP 90.3 FM Seattle', streamUrl: 'https://kexp.streamguys1.com/kexp160.aac', homepageUrl: 'https://www.kexp.org', state: 'Washington', language: 'English', codec: 'AAC', bitrateKbps: 160, tags: ['Indie', 'Alternative'] },
    { id: 'cur-us-npr', name: 'NPR Program Stream', streamUrl: 'https://npr-ice.streamguys1.com/live.mp3', homepageUrl: 'https://www.npr.org', state: 'Washington DC', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-us-2', name: 'WNYC 93.9 FM New York', streamUrl: 'https://fm939.wnyc.org/wnycfm', homepageUrl: 'https://www.wnyc.org', state: 'New York', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-us-4', name: 'Radio Paradise Main Mix', streamUrl: 'https://stream.radioparadise.com/aac-128', homepageUrl: 'https://radioparadise.com', state: 'California', language: 'English', codec: 'AAC', bitrateKbps: 128, tags: ['Eclectic', 'Rock'] },
    { id: 'cur-us-6', name: 'KQED 88.5 FM San Francisco', streamUrl: 'https://streams.kqed.org/kqedradio', homepageUrl: 'https://www.kqed.org', state: 'California', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-us-wbez', name: 'WBEZ 91.5 FM Chicago', streamUrl: 'https://stream.wbez.org/wbez64-web.aac', homepageUrl: 'https://www.wbez.org', state: 'Illinois', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['News', 'Public Radio'] },
    { id: 'cur-us-walm2', name: 'WALM 2 HD New York', streamUrl: 'https://icecast.walmradio.com:8443/walm2', homepageUrl: 'https://walmradio.com', state: 'New York', language: 'English', codec: 'MP3', bitrateKbps: 320, tags: ['Jazz', 'Standards'] },
    { id: 'cur-us-9', name: 'WQXR 105.9 Classical NY', streamUrl: 'https://stream.wqxr.org/wqxr', homepageUrl: 'https://www.wqxr.org', state: 'New York', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Classical', 'Culture'] },
    { id: 'cur-us-vinyl', name: 'Classic Vinyl HD New York', streamUrl: 'https://icecast.walmradio.com:8443/classic', homepageUrl: 'https://walmradio.com', state: 'New York', language: 'English', codec: 'MP3', bitrateKbps: 320, tags: ['Classic Hits', 'Oldies'] },
  ],
  GB: [
    { id: 'cur-gb-1', name: 'BBC World Service', streamUrl: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service', homepageUrl: 'https://www.bbc.co.uk/worldserviceradio', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['World News', 'Talk'] },
    { id: 'cur-gb-2', name: 'NTS Radio 1', streamUrl: 'https://stream-relay-geo.ntslive.net/stream', homepageUrl: 'https://www.nts.live', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Electronic', 'Culture'] },
    { id: 'cur-gb-3', name: 'NTS Radio 2', streamUrl: 'https://stream-relay-geo.ntslive.net/stream2', homepageUrl: 'https://www.nts.live', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Underground', 'Global'] },
    { id: 'cur-gb-4', name: 'Classic FM UK', streamUrl: 'https://media-ice.musicradio.com/ClassicFMMP3', homepageUrl: 'https://www.classicfm.com', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Classical', 'Culture'] },
    { id: 'cur-gb-5', name: 'LBC UK News', streamUrl: 'https://media-ice.musicradio.com/LBCUKMP3Low', homepageUrl: 'https://www.lbc.co.uk', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 64, tags: ['News', 'Talk'] },
    { id: 'cur-gb-cap', name: 'Capital FM UK', streamUrl: 'https://media-ssl.musicradio.com/CapitalUK', homepageUrl: 'https://www.capitalfm.com', state: 'London', language: 'English', codec: 'AAC', bitrateKbps: 48, tags: ['Top 40', 'Pop'] },
    { id: 'cur-gb-7', name: 'Heart UK', streamUrl: 'https://media-ice.musicradio.com/HeartUKMP3', homepageUrl: 'https://www.heart.co.uk', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Pop', 'Hits'] },
    { id: 'cur-gb-8', name: 'Capital XTRA London', streamUrl: 'https://media-ice.musicradio.com/CapitalXTRANationalMP3', homepageUrl: 'https://www.capitalxtra.com', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Hip-Hop'] },
    { id: 'cur-gb-chill', name: 'Smooth Chill UK', streamUrl: 'https://media-ssl.musicradio.com/ChillMP3', homepageUrl: 'https://www.smoothradio.com', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Chillout', 'Ambient'] },
  ],
  FR: [
    { id: 'cur-fr-1', name: 'FIP Radio France', streamUrl: 'https://icecast.radiofrance.fr/fip-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/fip', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Eclectic', 'Jazz'] },
    { id: 'cur-fr-2', name: 'France Inter', streamUrl: 'https://icecast.radiofrance.fr/franceinter-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/franceinter', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Culture'] },
    { id: 'cur-fr-3', name: 'Franceinfo', streamUrl: 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3', homepageUrl: 'https://www.francetvinfo.fr', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Breaking News', 'Talk'] },
    { id: 'cur-fr-4', name: 'RFI Monde', streamUrl: 'https://rfimonde64k.ice.infomaniak.ch/rfimonde-64.mp3', homepageUrl: 'https://www.rfi.fr', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 64, tags: ['International News'] },
    { id: 'cur-fr-5', name: 'RFI Afrique', streamUrl: 'https://rfiafrique64k.ice.infomaniak.ch/rfiafrique-64.mp3', homepageUrl: 'https://www.rfi.fr/fr/afrique/', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 64, tags: ['Africa News', 'Talk'] },
    { id: 'cur-fr-6', name: 'France Musique', streamUrl: 'https://icecast.radiofrance.fr/francemusique-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/francemusique', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Classical', 'Jazz'] },
    { id: 'cur-fr-7', name: 'France Culture', streamUrl: 'https://icecast.radiofrance.fr/franceculture-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/franceculture', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Documentary'] },
    { id: 'cur-fr-8', name: 'FIP Groove', streamUrl: 'https://icecast.radiofrance.fr/fipgroove-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/fip', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Soul', 'Funk'] },
  ],
  DE: [
    { id: 'cur-de-1', name: 'Deutschlandfunk', streamUrl: 'https://st01.sslstream.dlf.de/dlf/01/128/mp3/stream.mp3', homepageUrl: 'https://www.deutschlandfunk.de', state: 'Cologne', language: 'German', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-de-2', name: 'Deutschlandfunk Kultur', streamUrl: 'https://st02.sslstream.dlf.de/dlf/02/128/mp3/stream.mp3', homepageUrl: 'https://www.deutschlandfunkkultur.de', state: 'Berlin', language: 'German', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Arts'] },
    { id: 'cur-de-3', name: 'Deutschlandfunk Nova', streamUrl: 'https://st03.sslstream.dlf.de/dlf/03/128/mp3/stream.mp3', homepageUrl: 'https://www.deutschlandfunknova.de', state: 'Cologne', language: 'German', codec: 'MP3', bitrateKbps: 128, tags: ['Indie', 'Talk'] },
    { id: 'cur-de-4', name: 'FluxFM Berlin', streamUrl: 'https://streams.fluxfm.de/live/mp3-320/streams.fluxfm.de/', homepageUrl: 'https://www.fluxfm.de', state: 'Berlin', language: 'German', codec: 'MP3', bitrateKbps: 320, tags: ['Alternative', 'Indie'] },
    { id: 'cur-de-6', name: 'COSMO WDR', streamUrl: 'https://wdr-cosmo-live.icecastssl.wdr.de/wdr/cosmo/live/mp3/128/stream.mp3', homepageUrl: 'https://www1.wdr.de/radio/cosmo/', state: 'Cologne', language: 'German', codec: 'MP3', bitrateKbps: 128, tags: ['Global Beats', 'Culture'] },
  ],
  KE: [
    { id: 'cur-ke-1', name: 'Capital FM Kenya', streamUrl: 'https://atunwadigital.streamguys1.com/capitalfm', homepageUrl: 'https://www.capitalfm.co.ke', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Urban Hits'] },
    { id: 'cur-ke-2', name: 'Classic 105 Kenya', streamUrl: 'https://classic105-atunwadigital.streamguys1.com/classic105', homepageUrl: 'https://classic105.com', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 192, tags: ['Classic Hits', 'Talk'] },
    { id: 'cur-ke-3', name: 'Kiss 100 Kenya', streamUrl: 'https://kiss100fm-atunwadigital.streamguys1.com/kiss100fm', homepageUrl: 'https://kiss100.co.ke', state: 'Nairobi', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Pop', 'Afrobeats'] },
    { id: 'cur-ke-4', name: 'Radio Jambo', streamUrl: 'https://radiojambo-atunwadigital.streamguys1.com/radiojambo', homepageUrl: 'https://radiojambo.co.ke', state: 'Nairobi', language: 'Swahili', codec: 'AAC', bitrateKbps: 64, tags: ['Swahili', 'News'] },
    { id: 'cur-ke-5', name: 'Kameme FM', streamUrl: 'https://kamemefm-atunwadigital.streamguys1.com/kamemefm', homepageUrl: 'https://www.kamemefm.co.ke', state: 'Nairobi', language: 'Kikuyu', codec: 'AAC', bitrateKbps: 128, tags: ['Culture', 'Talk'] },
    { id: 'cur-ke-7', name: 'East FM Kenya', streamUrl: 'https://atunwadigital.streamguys1.com/eastfm', homepageUrl: 'https://eastfm.com', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 96, tags: ['Culture', 'Bollywood'] },
    { id: 'cur-ke-8', name: 'Radio 47 Kenya', streamUrl: 'https://streaming.shoutcast.com/radio-47?ver=690109', homepageUrl: 'https://www.radio47.fm', state: 'Nairobi', language: 'Swahili', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Swahili', 'Music'] },
    { id: 'cur-ke-10', name: 'Homeboyz Radio 103.5', streamUrl: 'https://atunwadigital.streamguys1.com/homeboyzradio', homepageUrl: 'https://hbr.co.ke', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 96, tags: ['Hip-Hop', 'Afrobeats'] },
  ],
  NG: [
    { id: 'cur-ng-1', name: 'Cool FM 96.9 Lagos', streamUrl: 'https://coolfmlagos969-atunwadigital.streamguys1.com/coolfmlagos969', homepageUrl: 'https://www.coolfm.ng', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Top 40'] },
    { id: 'cur-ng-2', name: 'Nigeria Info 99.3 FM', streamUrl: 'https://nigeriainfofmlagos993-atunwadigital.streamguys1.com/nigeriainfofmlagos993', homepageUrl: 'https://www.nigeriainfo.fm', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-ng-3', name: 'Wazobia FM 95.1 Lagos', streamUrl: 'https://wazobiafmlagos951-atunwadigital.streamguys1.com/wazobiafmlagos951', homepageUrl: 'https://www.wazobiafm.com', state: 'Lagos', language: 'Pidgin', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Afrobeats'] },
    { id: 'cur-ng-4', name: 'Rhythm 93.7 FM Lagos', streamUrl: 'https://rhythmfmlagos-atunwadigital.streamguys1.com/rhythmfmlagos', homepageUrl: 'https://rhythm937.com', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Urban', 'Hip-Hop'] },
    { id: 'cur-ng-5', name: 'Afrobeats Gospel Radio', streamUrl: 'https://a6.asurahosting.com:8880/radio.mp3', homepageUrl: 'https://www.afrobeatsgospel.com', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Gospel'] },
    { id: 'cur-ng-6', name: 'Afrofusion Gospel Radio', streamUrl: 'https://a10.asurahosting.com:7120/radio.mp3', homepageUrl: 'https://afrofusionradio.com', state: 'Akwa Ibom', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrofusion', 'Culture'] },
  ],
  GH: [
    { id: 'cur-gh-1', name: 'Citi 97.3 FM Accra', streamUrl: 'https://citi973fm.radioca.st/stream', homepageUrl: 'https://citinewsroom.com', state: 'Accra', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Current Affairs'] },
    { id: 'cur-gh-2', name: 'Joy 99.7 FM Accra', streamUrl: 'https://mmg.streamguys1.com/JoyFM-mp3', homepageUrl: 'https://www.myjoyonline.com', state: 'Accra', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-gh-4', name: 'Hitz 103.9 FM Ghana', streamUrl: 'https://mmg.streamguys1.com/HitzFM-mp3', homepageUrl: 'https://www.myjoyonline.com', state: 'Accra', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Highlife'] },
    { id: 'cur-gh-5', name: 'Ahenfie FM 106.1 Kumasi', streamUrl: 'https://radio.localstreamgh.com/listen/ahenfie_radio_/radio.mp3', homepageUrl: 'https://ahenfiefm.com', state: 'Ashanti Region', language: 'Twi', codec: 'MP3', bitrateKbps: 192, tags: ['Culture', 'Highlife'] },
  ],
  EG: [
    { id: 'cur-eg-1', name: 'Radio 9090 Cairo', streamUrl: 'https://9090streaming.mobtada.com/9090FMEGYPT', homepageUrl: 'https://www.9090.fm', state: 'Cairo', language: 'Arabic', codec: 'MP3', bitrateKbps: 64, tags: ['Arabic Pop', 'Talk'] },
    { id: 'cur-eg-2', name: 'Radio Hits 88.2 Cairo', streamUrl: 'https://radiohits882.radioca.st/;', homepageUrl: 'https://www.radiohits.com.eg', state: 'Cairo', language: 'Arabic', codec: 'MP3', bitrateKbps: 128, tags: ['Hits', 'Arabic Pop'] },
    { id: 'cur-eg-3', name: 'On Sport FM Egypt', streamUrl: 'https://carina.streamerr.co:2020/stream/OnSportFM', homepageUrl: 'https://www.onsportfm.com', state: 'Cairo', language: 'Arabic', codec: 'MP3', bitrateKbps: 96, tags: ['Sports', 'News', 'Talk'] },
    { id: 'cur-eg-4', name: 'Radio Quran Cairo', streamUrl: 'https://stream.radiojar.com/8s5u5tpdtwzuv', homepageUrl: 'https://www.maspero.eg', state: 'Cairo', language: 'Arabic', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Heritage'] },
  ],
  MA: [
    { id: 'cur-ma-1', name: 'Hit Radio Morocco', streamUrl: 'https://hitradio-maroc.ice.infomaniak.ch/hitradio-maroc-128.mp3', homepageUrl: 'https://www.hitradio.ma', state: 'Rabat', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Hits', 'Pop'] },
    { id: 'cur-ma-2', name: 'Medi 1 Radio', streamUrl: 'https://live.medi1.com/medi1', homepageUrl: 'https://www.medi1.com', state: 'Tangier', language: 'Arabic', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Maghreb'] },
    { id: 'cur-ma-3', name: 'Radio Mars Casablanca', streamUrl: 'https://radiomars.ice.infomaniak.ch/radiomars-128.mp3', homepageUrl: 'https://www.radiomars.ma', state: 'Casablanca', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Sports', 'Talk', 'Music'] },
    { id: 'cur-ma-4', name: 'Aswat Radio Morocco', streamUrl: 'https://broadcast.ice.infomaniak.ch/aswat-high.mp3', homepageUrl: 'https://www.radioaswat.ma', state: 'Casablanca', language: 'Arabic', codec: 'MP3', bitrateKbps: 128, tags: ['Talk', 'Culture'] },
    { id: 'cur-ma-5', name: 'Skyrock Casablanca', streamUrl: 'https://icecast.skyrock.net/s/casa_aac_64k', homepageUrl: 'https://skyrock.fm', state: 'Casablanca', language: 'French', codec: 'AAC', bitrateKbps: 64, tags: ['Hip-Hop', 'Urban'] },
  ],
  TZ: [
    { id: 'cur-tz-1', name: 'Clouds FM Tanzania', streamUrl: 'https://eu6.fastcast4u.com/proxy/cloudsfm?mp=/1', homepageUrl: 'https://cloudsmedia.co.tz', state: 'Dar es Salaam', language: 'Swahili', codec: 'MP3', bitrateKbps: 128, tags: ['Bongo Flava', 'Urban'] },
    { id: 'cur-tz-2', name: 'East Africa Radio', streamUrl: 'https://eatv.radioca.st/stream', homepageUrl: 'https://www.eastafricaradio.com', state: 'Dar es Salaam', language: 'Swahili', codec: 'MP3', bitrateKbps: 128, tags: ['Swahili', 'News'] },
    { id: 'cur-tz-3', name: 'Radio One Stereo TZ', streamUrl: 'https://radioonetanzania.radioca.st/stream', homepageUrl: 'https://www.radioone.co.tz', state: 'Dar es Salaam', language: 'Swahili', codec: 'MP3', bitrateKbps: 96, tags: ['News', 'Culture'] },
  ],
  UG: [
    { id: 'cur-ug-1', name: 'Capital FM 91.3 Uganda', streamUrl: 'https://capitalfm.cloudrad.io/stream', homepageUrl: 'https://capitalradio.co.ug', state: 'Kampala', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Hits', 'Afrobeats'] },
    { id: 'cur-ug-2', name: 'Radio Simba 97.3 Kampala', streamUrl: 'https://radiosimba-atunwadigital.streamguys1.com/radiosimba', homepageUrl: 'https://www.radiosimba.ug', state: 'Kampala', language: 'Luganda', codec: 'MP3', bitrateKbps: 96, tags: ['Culture', 'Afropop', 'Talk'] },
    { id: 'cur-ug-3', name: 'Bukedde FM 100.5', streamUrl: 'https://stream.hydeinnovations.com:2020/stream/bukeddefm/stream', homepageUrl: 'https://www.bukedde.co.ug', state: 'Kampala', language: 'Luganda', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Culture'] },
    { id: 'cur-ug-4', name: 'XFM 94.8 Kampala', streamUrl: 'https://stream.hydeinnovations.com:2020/stream/xfm/stream', homepageUrl: 'https://www.xfm.co.ug', state: 'Kampala', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Urban', 'Pop'] },
  ],
  SN: [
    { id: 'cur-sn-1', name: 'RTS 92.5 RSI Dakar', streamUrl: 'https://10gb1.acangroup.org:8000/rsi', homepageUrl: 'https://www.rts.sn', state: 'Dakar', language: 'French', codec: 'AAC', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-sn-2', name: 'RFI Afrique (Dakar)', streamUrl: 'https://rfiafrique64k.ice.infomaniak.ch/rfiafrique-64.mp3', homepageUrl: 'https://www.rfi.fr', state: 'Dakar', language: 'French', codec: 'MP3', bitrateKbps: 64, tags: ['Africa News', 'Talk'] },
    { id: 'cur-sn-4', name: 'Radio Thiossane Dakar', streamUrl: 'https://listen.senemultimedia.net:8112/stream', homepageUrl: 'https://senemultimedia.net', state: 'Dakar', language: 'Wolof', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Mbalax'] },
  ],
  ET: [
    { id: 'cur-et-2', name: 'Bisrat FM 101.1 Addis', streamUrl: 'https://bisratfm-atunwadigital.streamguys1.com/bisratfm', homepageUrl: 'https://bisratfm.com', state: 'Addis Ababa', language: 'Amharic', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Sport', 'Talk'] },
    { id: 'cur-et-3', name: 'EthiOldies Addis Ababa', streamUrl: 'https://www.ethioldies.com/listen/ethioldies/radio.mp3', homepageUrl: 'https://www.ethioldies.com', state: 'Addis Ababa', language: 'Amharic', codec: 'MP3', bitrateKbps: 128, tags: ['Ethio-Jazz', 'Culture'] },
    { id: 'cur-et-4', name: 'GN Radio Ethiopia', streamUrl: 'https://a11.asurahosting.com:7360/ethiopia.mp3', homepageUrl: 'https://gnradio.org', state: 'Addis Ababa', language: 'Amharic', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Music'] },
  ],
  RW: [
    { id: 'cur-rw-1', name: 'Radio Rwanda (RBA)', streamUrl: 'https://listen.rba.co.rw:8008/rwanda/', homepageUrl: 'https://rba.co.rw', state: 'Kigali', language: 'Kinyarwanda', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-rw-2', name: 'Radio 10 Rwanda', streamUrl: 'https://radio10rwanda-atunwadigital.streamguys1.com/Radio10Rwanda', homepageUrl: 'https://radio10.rw', state: 'Kigali', language: 'Kinyarwanda', codec: 'MP3', bitrateKbps: 128, tags: ['Hits', 'Afrobeats'] },
    { id: 'cur-rw-3', name: 'KC Radio Kigali', streamUrl: 'https://a1.asurahosting.com/listen/kc_radio/radio.mp3', homepageUrl: 'https://kcradio.rw', state: 'Kigali', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Music', 'News'] },
  ],
  BW: [
    { id: 'cur-bw-1', name: 'Moagi Sharp FM Gaborone', streamUrl: 'https://play.radioking.io/moagi-sharp-fm/917321', homepageUrl: 'https://moagi-sharp-fm.page.radio', state: 'Gaborone', language: 'English', codec: 'MP3', bitrateKbps: 192, tags: ['House', 'Jazz', 'News'] },
    { id: 'cur-bw-2', name: 'JazzySoul Radio Nata', streamUrl: 'https://az13.yesstreaming.net:8360/radio.mp3', homepageUrl: 'https://botswanaradio.com', state: 'Central', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Jazz', 'Soul'] },
    { id: 'cur-bw-3', name: 'The Cross FM Botswana', streamUrl: 'https://stream.radiojar.com/pwd30v5rv98uv', homepageUrl: 'https://thecrossfm.com', state: 'Gaborone', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Gospel', 'Community'] },
  ],
  NA: [
    { id: 'cur-na-1', name: 'Hitradio Namibia', streamUrl: 'https://s37.derstream.net/hitradio-namibia.mp3', homepageUrl: 'https://hitradio.com.na', state: 'Windhoek', language: 'German', codec: 'MP3', bitrateKbps: 192, tags: ['Pop', 'Adult Contemporary'] },
    { id: 'cur-na-2', name: 'Kosmos 94.1 Windhoek', streamUrl: 'https://edge.iono.fm/xice/88_high.mp3', homepageUrl: 'https://kosmos.com.na', state: 'Khomas', language: 'Afrikaans', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk', 'Community'] },
    { id: 'cur-na-3', name: 'Omulunga Radio', streamUrl: 'https://edge.iono.fm/xice/193_high.aac', homepageUrl: 'https://omulunga.com.na', state: 'Windhoek', language: 'Oshiwambo', codec: 'AAC', bitrateKbps: 128, tags: ['Culture', 'Afropop'] },
    { id: 'cur-na-4', name: 'Nova 103.5 Namibia', streamUrl: 'https://edge.iono.fm/xice/185_medium.aac', homepageUrl: 'https://nova.com.na', state: 'Khomas', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Pop', 'Hits'] },
    { id: 'cur-na-5', name: 'Fresh FM Namibia', streamUrl: 'https://edge.iono.fm/xice/192_medium.aac', homepageUrl: 'https://freshfm.com.na', state: 'Khomas', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Hip-Hop', 'House', 'Kwaito'] },
  ],
  ZW: [
    { id: 'cur-zw-1', name: 'Star FM 89.7 Harare', streamUrl: 'https://edge.iono.fm/xice/159_medium.aac', homepageUrl: 'https://www.starfm.co.zw', state: 'Harare', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Hits', 'Afropop', 'Talk'] },
    { id: 'cur-zw-2', name: 'Power FM Zimbabwe', streamUrl: 'https://backupradiostreaming.zbc.co.zw:8000/radio.mp3', homepageUrl: 'https://www.powerfm.co.zw', state: 'Harare', language: 'English', codec: 'MP3', bitrateKbps: 192, tags: ['Dancehall', 'Afropop'] },
    { id: 'cur-zw-3', name: 'Capitalk 100.4 FM Harare', streamUrl: 'https://edge.iono.fm/xice/162_medium.aac', homepageUrl: 'https://capitalkfm.co.zw', state: 'Harare', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['News', 'Talk', 'African Music'] },
    { id: 'cur-zw-4', name: 'Radio Zimbabwe (ZBC)', streamUrl: 'https://mainradiostreaming.zbc.co.zw:8040/nhepfenuro.mp3', homepageUrl: 'https://www.radiozim.co.zw', state: 'Harare', language: 'Shona', codec: 'MP3', bitrateKbps: 192, tags: ['Culture', 'News', 'Talk'] },
    { id: 'cur-zw-5', name: 'National FM Zimbabwe', streamUrl: 'https://mainradiostreaming.zbc.co.zw:8020/national.mp3', homepageUrl: 'https://www.nationalfm.co.zw', state: 'Harare', language: 'English', codec: 'MP3', bitrateKbps: 192, tags: ['News', 'Public Radio'] },
    { id: 'cur-zw-6', name: 'Khulumani FM 95.0 Bulawayo', streamUrl: 'https://khulumanistream.zbc.co.zw:8000/radio.mp3', homepageUrl: 'https://www.khulumanifm.co.zw', state: 'Bulawayo', language: 'Ndebele', codec: 'MP3', bitrateKbps: 192, tags: ['Culture', 'News', 'Talk'] },
  ],
  ZM: [
    { id: 'cur-zm-1', name: 'Radio Phoenix FM Lusaka', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_PHOENIXAAC_SC', homepageUrl: 'https://phoenixfm.co.zm', state: 'Lusaka', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['News', 'Sports', 'Talk'] },
    { id: 'cur-zm-2', name: 'Q FM 89.1 Zambia', streamUrl: 'https://s3.myradiostream.com:7620/listen.mp3', homepageUrl: 'https://qfmzambia.com', state: 'Lusaka', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Pop', 'News', 'Talk'] },
  ],
  MZ: [
    { id: 'cur-mz-1', name: 'LM Radio Mozambique', streamUrl: 'https://edge.iono.fm/xice/392_medium.mp3', homepageUrl: 'https://lmradio.co.mz', state: 'Maputo', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Classic Hits', 'Oldies'] },
    { id: 'cur-mz-2', name: 'Rádio Miramar Maputo', streamUrl: 'https://nl.digitalrm.pt:8150/stream', homepageUrl: 'https://miramar.co.mz/radio', state: 'Maputo', language: 'Portuguese', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Pop', 'Talk'] },
    { id: 'cur-mz-3', name: 'Rádio 99FM Maputo', streamUrl: 'https://streaming2.99fm.co.mz/stream', homepageUrl: 'https://www.99fm.co.mz', state: 'Maputo', language: 'Portuguese', codec: 'AAC', bitrateKbps: 128, tags: ['News', 'Talk', 'Hits'] },
  ],
  JP: [
    { id: 'cur-jp-3', name: 'Jazz Sakura Tokyo', streamUrl: 'https://kathy.torontocast.com:3330/stream', homepageUrl: 'https://asia-dream-radio.com', state: 'Tokyo', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['Jazz', 'Culture'] },
    { id: 'cur-jp-5', name: 'Shonan Beach FM 78.9', streamUrl: 'https://shonanbeachfm.out.airtime.pro/shonanbeachfm_a', homepageUrl: 'https://www.beachfm.co.jp', state: 'Kanagawa', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['Jazz', 'Lounge'] },
    { id: 'cur-jp-6', name: 'J-Club Powerplay HipHop', streamUrl: 'https://cast1.torontocast.com:2060/stream', homepageUrl: 'https://asia-dream-radio.com', state: 'Tokyo', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['Urban', 'Electronic'] },
    { id: 'cur-jp-7', name: 'Japan City Pop Radio', streamUrl: 'https://play.streamafrica.net/japancitypop', homepageUrl: 'https://boxradio.net', state: 'Tokyo', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['City Pop', 'Retro'] },
    { id: 'cur-jp-8', name: 'Retro-Ko Radio Kanagawa', streamUrl: 'https://radio.retroko.com/listen/retroko/radio.mp3', homepageUrl: 'https://retroko.com', state: 'Kanagawa', language: 'Japanese', codec: 'MP3', bitrateKbps: 192, tags: ['Retro', 'J-Pop'] },
  ],
  KR: [
    { id: 'cur-kr-1', name: 'Listen.moe K-Pop', streamUrl: 'https://listen.moe/kpop/fallback', homepageUrl: 'https://listen.moe', state: 'Seoul', language: 'Korean', codec: 'MP3', bitrateKbps: 192, tags: ['K-Pop', 'Pop'] },
    { id: 'cur-kr-2', name: 'VERTHI Indie & City-Pop', streamUrl: 'https://radio.verthi.me/stream/kr-music.aac', homepageUrl: 'https://verthi.me', state: 'Seoul', language: 'Korean', codec: 'AAC', bitrateKbps: 160, tags: ['Indie', 'City Pop'] },
    { id: 'cur-kr-3', name: 'Big B Radio K-Pop', streamUrl: 'https://antares.dribbcast.com/proxy/kpop?mp=/s', homepageUrl: 'https://bigbradio.net', state: 'Seoul', language: 'Korean', codec: 'AAC+', bitrateKbps: 64, tags: ['K-Pop', 'Hits'] },
  ],
  BR: [
    { id: 'cur-br-1', name: 'Radio Novabrasil 89.7 FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/NOVABRASIL_SP_SC', homepageUrl: 'https://novabrasilfm.com.br', state: 'Sao Paulo', language: 'Portuguese', codec: 'MP3', bitrateKbps: 128, tags: ['MPB', 'Culture'] },
    { id: 'cur-br-2', name: 'Bossa Jazz Brasil', streamUrl: 'https://centova5.transmissaodigital.com:20104/stream', homepageUrl: 'https://bossajazzbrasil.com', state: 'Rio de Janeiro', language: 'Portuguese', codec: 'MP3', bitrateKbps: 128, tags: ['Bossa Nova', 'Jazz'] },
    { id: 'cur-br-3', name: 'Radio Bandeirantes SP', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIOBANDEIRANTES.mp3', homepageUrl: 'https://www.band.uol.com.br', state: 'Sao Paulo', language: 'Portuguese', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-br-4', name: 'Rádio Mix 106.3 FM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/MIXFM_SAOPAULOAAC.aac', homepageUrl: 'https://mixfm.com.br', state: 'Sao Paulo', language: 'Portuguese', codec: 'AAC+', bitrateKbps: 64, tags: ['Pop', 'Hits'] },
  ],
  IN: [
    { id: 'cur-in-1', name: 'Mirchi Top 20 Bollywood', streamUrl: 'https://drive.uber.radio/uber/bollywoodnow/icecast.audio', homepageUrl: 'https://www.radiomirchi.com', state: 'Mumbai', language: 'Hindi', codec: 'MP3', bitrateKbps: 128, tags: ['Bollywood', 'Hits'] },
    { id: 'cur-in-2', name: 'Hindi Gold Radio', streamUrl: 'https://azuracast.vibesounds.in:8010/radio.mp3', homepageUrl: 'https://vibesounds.in', state: 'Mumbai', language: 'Hindi', codec: 'MP3', bitrateKbps: 128, tags: ['Classic Bollywood', 'Culture'] },
    { id: 'cur-in-3', name: 'Bollywood 2010s Hits', streamUrl: 'https://drive.uber.radio/uber/bollywood2010s/icecast.audio', homepageUrl: 'https://bollywoodradio.in', state: 'Delhi', language: 'Hindi', codec: 'MP3', bitrateKbps: 128, tags: ['Bollywood', 'Pop'] },
    { id: 'cur-in-4', name: 'Radio Hotstar India', streamUrl: 'https://leo.streamerr.co/8004/stream', homepageUrl: 'https://radiohotstar.com', state: 'Mumbai', language: 'Hindi', codec: 'MP3', bitrateKbps: 128, tags: ['Hindi', 'Pop'] },
  ],
  AU: [
    { id: 'cur-au-1', name: 'Nova 96.9 Sydney', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/NOVA_969_AAC48.aac', homepageUrl: 'https://www.novafm.com.au', state: 'New South Wales', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Pop', 'Hits'] },
    { id: 'cur-au-2', name: 'Sky News Australia Radio', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/NOVA_SKYNEWSAAC.aac', homepageUrl: 'https://www.skynews.com.au', state: 'Sydney', language: 'English', codec: 'AAC+', bitrateKbps: 64, tags: ['News', 'Talk'] },
    { id: 'cur-au-3', name: 'KIIS 106.5 Sydney', streamUrl: 'https://ais-arn.streamguys1.com/au_007_icy', homepageUrl: 'https://www.kiis1065.com.au', state: 'New South Wales', language: 'English', codec: 'AAC+', bitrateKbps: 48, tags: ['Top 40', 'Pop'] },
  ],
  NZ: [
    { id: 'cur-nz-1', name: 'The Breeze 93.4 Auckland', streamUrl: 'https://mediaworks.streamguys1.com/breeze-akl-high_icy', homepageUrl: 'https://www.thebreeze.co.nz', state: 'Auckland', language: 'English', codec: 'AAC', bitrateKbps: 128, tags: ['Easy Listening', 'Pop'] },
    { id: 'cur-nz-2', name: 'The Rock NZ', streamUrl: 'https://digitalstreams.mediaworks.nz/rock_net_icy', homepageUrl: 'https://www.therock.net.nz', state: 'Auckland', language: 'English', codec: 'AAC', bitrateKbps: 128, tags: ['Rock', 'Alternative'] },
    { id: 'cur-nz-3', name: 'Magic FM New Zealand', streamUrl: 'https://mediaworks.streamguys1.com/magic_net_icy', homepageUrl: 'https://www.magic.co.nz', state: 'Auckland', language: 'English', codec: 'AAC', bitrateKbps: 128, tags: ['Classic Hits', 'Oldies'] },
  ],
  CA: [
    { id: 'cur-ca-1', name: 'CBC Radio One Toronto', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CBLFM_CBC.mp3', homepageUrl: 'https://www.cbc.ca/radio', state: 'Ontario', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-ca-2', name: 'CBC Radio One Ottawa', streamUrl: 'https://17813.live.streamtheworld.com/CBOFM_CBC_SC', homepageUrl: 'https://www.cbc.ca/radio', state: 'Ontario', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-ca-3', name: 'Jazz.FM 91.1 Toronto', streamUrl: 'https://jazzfm91.streamb.live/SB00009', homepageUrl: 'https://jazz.fm', state: 'Ontario', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Jazz', 'Culture'] },
    { id: 'cur-ca-4', name: 'CKUA Radio Alberta', streamUrl: 'https://ais-sa1.streamon.fm/7000_48k.aac', homepageUrl: 'https://ckua.com', state: 'Alberta', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['Eclectic', 'Public Radio'] },
    { id: 'cur-ca-5', name: 'TSN 690 Montreal', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CKGMAMAAC_SC', homepageUrl: 'https://www.tsn.ca/radio/montreal-690', state: 'Quebec', language: 'English', codec: 'AAC+', bitrateKbps: 128, tags: ['Sports', 'Talk'] },
  ],
  ES: [
    { id: 'cur-es-2', name: 'Cadena SER Madrid', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CADENASER.mp3', homepageUrl: 'https://cadenaser.com', state: 'Madrid', language: 'Spanish', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-es-3', name: 'LOS40 Classic Spain', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_CLASSIC.mp3', homepageUrl: 'https://los40.com', state: 'Madrid', language: 'Spanish', codec: 'MP3', bitrateKbps: 128, tags: ['Classic Hits', 'Pop'] },
    { id: 'cur-es-4', name: 'COPE Madrid FM', streamUrl: 'https://net1-cope-rrcast.flumotion.com/cope/net1-low.mp3', homepageUrl: 'https://www.cope.es', state: 'Madrid', language: 'Spanish', codec: 'MP3', bitrateKbps: 64, tags: ['News', 'Current Affairs'] },
    { id: 'cur-es-5', name: 'Kiss FM España', streamUrl: 'https://bbkissfm.kissfmradio.cires21.com/bbkissfm.mp3', homepageUrl: 'https://www.kissfm.es', state: 'Madrid', language: 'Spanish', codec: 'MP3', bitrateKbps: 128, tags: ['Pop', 'Classic Hits'] },
  ],
  IT: [
    { id: 'cur-it-1', name: 'Virgin Radio Italy', streamUrl: 'https://icy.unitedradio.it/Virgin.mp3', homepageUrl: 'https://www.virginradio.it', state: 'Milan', language: 'Italian', codec: 'MP3', bitrateKbps: 128, tags: ['Rock', 'Hits'] },
    { id: 'cur-it-2', name: 'Radio Sportiva Italy', streamUrl: 'https://sportiva.inmystream.it/stream/sportiva', homepageUrl: 'https://www.radiosportiva.com', state: 'Florence', language: 'Italian', codec: 'AAC+', bitrateKbps: 48, tags: ['Sports', 'News', 'Talk'] },
    { id: 'cur-it-3', name: 'Radio Armisa Lombardia', streamUrl: 'https://onair.armisa.it/listen/armisa/radio.mp3', homepageUrl: 'https://armisa.it', state: 'Lombardy', language: 'Italian', codec: 'MP3', bitrateKbps: 128, tags: ['Pop', 'Culture'] },
  ],
  PT: [
    { id: 'cur-pt-1', name: 'TSF Rádio Notícias', streamUrl: 'https://directo.tsf.pt/tsfdirecto.mp3', homepageUrl: 'https://www.tsf.pt', state: 'Lisbon', language: 'Portuguese', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-pt-2', name: 'RFM Portugal', streamUrl: 'https://23603.live.streamtheworld.com/RFMAAC.aac', homepageUrl: 'https://rfm.pt', state: 'Lisbon', language: 'Portuguese', codec: 'AAC+', bitrateKbps: 64, tags: ['Pop', 'Hits'] },
    { id: 'cur-pt-3', name: 'Cidade FM Lisbon', streamUrl: 'https://stream-icy.bauermedia.pt/cidade.mp3', homepageUrl: 'https://cidade.fm', state: 'Lisbon', language: 'Portuguese', codec: 'MP3', bitrateKbps: 128, tags: ['Top 40', 'Urban'] },
    { id: 'cur-pt-4', name: 'M80 Rádio Portugal', streamUrl: 'https://stream-icy.bauermedia.pt/m80nacional.aac', homepageUrl: 'https://m80.pt', state: 'Lisbon', language: 'Portuguese', codec: 'AAC', bitrateKbps: 128, tags: ['Classic Hits', '80s'] },
  ],
  NL: [
    { id: 'cur-nl-1', name: 'Sky Radio Netherlands', streamUrl: 'https://www.mp3streams.nl/zender/skyradio/stream/8-mp3-128', homepageUrl: 'https://www.skyradio.nl', state: 'North Holland', language: 'Dutch', codec: 'MP3', bitrateKbps: 128, tags: ['Pop', 'Hits'] },
    { id: 'cur-nl-2', name: 'Radio 10 Netherlands', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO10.mp3', homepageUrl: 'https://www.radio10.nl', state: 'Amsterdam', language: 'Dutch', codec: 'MP3', bitrateKbps: 128, tags: ['Classic Hits', 'Pop'] },
    { id: 'cur-nl-3', name: 'Intense Radio Dance', streamUrl: 'https://secure.live-streams.nl/main', homepageUrl: 'https://www.intenseradio.net', state: 'Netherlands', language: 'Dutch', codec: 'MP3', bitrateKbps: 256, tags: ['Dance', 'Electronic'] },
  ],
  IE: [
    { id: 'cur-ie-1', name: 'Newstalk Ireland', streamUrl: 'https://edge.audioxi.com/NT', homepageUrl: 'https://www.newstalk.com', state: 'Dublin', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-ie-2', name: 'Today FM Dublin', streamUrl: 'https://stream.audioxi.com/TD', homepageUrl: 'https://www.todayfm.com', state: 'Dublin', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Pop', 'Talk'] },
  ],
  MX: [
    { id: 'cur-mx-1', name: 'Universal 88.1 FM Mexico City', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/XERED_AMAAC.aac', homepageUrl: 'https://universal881.com', state: 'Mexico City', language: 'Spanish', codec: 'AAC+', bitrateKbps: 128, tags: ['Classic Hits', 'Rock'] },
    { id: 'cur-mx-2', name: 'Rock en Español Mexico', streamUrl: 'https://18193.live.streamtheworld.com:443/ACIR20_S01AAC.aac', homepageUrl: 'https://grupoacir.com.mx', state: 'Mexico City', language: 'Spanish', codec: 'AAC+', bitrateKbps: 48, tags: ['Rock', 'Latin'] },
    { id: 'cur-mx-3', name: 'Soft Jazz Mexico', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/ACIR22_s01AAC.aac', homepageUrl: 'https://grupoacir.com.mx', state: 'Mexico City', language: 'Spanish', codec: 'AAC+', bitrateKbps: 48, tags: ['Jazz', 'Chill'] },
  ],
  AR: [
    { id: 'cur-ar-1', name: 'La 100 - 99.9 FM Buenos Aires', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM999_56.mp3', homepageUrl: 'https://la100.cienradios.com', state: 'Buenos Aires', language: 'Spanish', codec: 'MP3', bitrateKbps: 96, tags: ['Pop', 'Latin'] },
    { id: 'cur-ar-2', name: 'Radio Mitre AM 790', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/AM790_56AAC.aac', homepageUrl: 'https://radiomitre.cienradios.com', state: 'Buenos Aires', language: 'Spanish', codec: 'AAC+', bitrateKbps: 64, tags: ['News', 'Talk'] },
  ],
  JM: [
    { id: 'cur-jm-1', name: 'Irie FM Kingston', streamUrl: 'https://stream.iriefm.net:8008/stream', homepageUrl: 'https://iriefm.net', state: 'Kingston', language: 'English', codec: 'MP3', bitrateKbps: 64, tags: ['Reggae', 'Dancehall'] },
    { id: 'cur-jm-2', name: 'Fyah 105 Jamaica', streamUrl: 'https://listen.radioking.com/radio/459389/stream/514595', homepageUrl: 'https://fyah105.com', state: 'Kingston', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Dancehall', 'Reggae'] },
    { id: 'cur-jm-3', name: 'IRIE Storm Radio', streamUrl: 'https://auds1.intacs.com/iriestormradio', homepageUrl: 'https://iriestormradio.com', state: 'Kingston', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Reggae', 'Culture'] },
  ],
};

export const CURATED_COUNTRY_CODES: readonly string[] = Object.keys(CURATED_BY_ISO2);

/**
 * Returns curated HTTPS fallback stations when Radio Browser mirrors are temporarily unreachable
 * or have sparse listings for a country. Every entry passes browser-playability validation.
 */
export function getCuratedFallbackStations(iso2: string, countryName: string): RadioStation[] {
  const upper = iso2.trim().toUpperCase();
  const seeds = CURATED_BY_ISO2[upper];
  if (!seeds || seeds.length === 0) return [];
  const playable = seeds.filter(
    (s) => isSafeRadioStreamUrl(s.streamUrl) && isBrowserPlayableCodec(s.codec, s.streamUrl, 0)
  );
  return playable.slice(0, MAX_RADIO_STATION_LIMIT).map((s, idx) => ({
    id: s.id,
    rank: idx + 1,
    name: s.name,
    streamUrl: s.streamUrl,
    homepageUrl: s.homepageUrl ?? null,
    faviconUrl: null,
    countryCode: upper,
    countryName,
    state: s.state ?? null,
    language: s.language ?? null,
    codec: s.codec,
    bitrateKbps: s.bitrateKbps,
    tags: s.tags,
    votes: 120 - idx * 8,
    clickCount: 1400 - idx * 90,
    isHttps: s.streamUrl.startsWith('https://'),
    needsProxy: !s.streamUrl.startsWith('https://'),
  }));
}
