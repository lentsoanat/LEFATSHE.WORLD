import type { RadioStation } from '../types/atlas';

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

const UNSUPPORTED_CODECS = new Set(['WMA', 'WMV', 'ASF', 'REALAUDIO', 'RA', 'UNKNOWN-HLS']);
const NATIVE_BROWSER_CODECS = new Set(['MP3', 'AAC', 'AAC+', 'OGG', 'OPUS', 'WEBM', 'FLAC']);

/**
 * Returns true if an HTML5 <audio> element can natively play this stream across Chromium, Safari, and Firefox.
 */
export function isBrowserPlayableCodec(
  codec: string | undefined,
  url: string,
  hls?: number
): boolean {
  if (hls === 1) return false;
  const lowerUrl = url.toLowerCase();
  if (
    lowerUrl.includes('.m3u8') ||
    lowerUrl.endsWith('.pls') ||
    lowerUrl.endsWith('.m3u') ||
    lowerUrl.endsWith('.asx') ||
    lowerUrl.endsWith('.ram')
  ) {
    return false;
  }
  const normalized = (codec || '').trim().toUpperCase();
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

/**
 * Filters, deduplicates, scores, and ranks raw Radio Browser records into strictly the Top 10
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
  const limit = Math.max(1, Math.min(10, options.limit ?? 10));
  const iso2 = options.iso2.trim().toUpperCase();

  const scored: Array<{ score: number; station: Omit<RadioStation, 'rank'>; nameKey: string }> = [];
  const seenUrls = new Set<string>();

  for (const raw of rawList) {
    const resolvedUrl = (raw.url_resolved || raw.url || '').trim();
    if (!isSafeRadioStreamUrl(resolvedUrl)) continue;
    if (!isBrowserPlayableCodec(raw.codec, resolvedUrl, raw.hls)) continue;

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
        tags: cleanTags(raw.tags),
        votes: typeof raw.votes === 'number' && Number.isFinite(raw.votes) ? raw.votes : 0,
        clickCount:
          typeof raw.clickcount === 'number' && Number.isFinite(raw.clickcount) ? raw.clickcount : 0,
        isHttps,
        needsProxy: !isHttps,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Deduplicate broadcasters with identical normalized station names, keeping the highest-scored stream
  const chosen: RadioStation[] = [];
  const seenNames = new Set<string>();
  for (const item of scored) {
    if (seenNames.has(item.nameKey)) continue;
    seenNames.add(item.nameKey);
    chosen.push({
      ...item.station,
      rank: chosen.length + 1,
    });
    if (chosen.length >= limit) break;
  }

  return chosen;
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
  if (station.tags.length > 0) {
    parts.push(station.tags.slice(0, 2).join(' / '));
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
  US: [
    { id: 'cur-us-1', name: 'KEXP 90.3 FM Seattle', streamUrl: 'https://kexp.streamguys1.com/kexp160.aac', homepageUrl: 'https://www.kexp.org', state: 'Washington', language: 'English', codec: 'AAC', bitrateKbps: 160, tags: ['Indie', 'Alternative'] },
    { id: 'cur-us-2', name: 'SomaFM Groove Salad', streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3', homepageUrl: 'https://somafm.com', state: 'California', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Ambient', 'Downtempo'] },
    { id: 'cur-us-3', name: 'Radio Paradise Main Mix', streamUrl: 'https://stream.radioparadise.com/aac-128', homepageUrl: 'https://radioparadise.com', state: 'California', language: 'English', codec: 'AAC', bitrateKbps: 128, tags: ['Eclectic', 'Rock'] },
    { id: 'cur-us-4', name: 'WNYC 93.9 FM New York', streamUrl: 'https://fm939.wnyc.org/wnycfm', homepageUrl: 'https://www.wnyc.org', state: 'New York', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Public Radio'] },
    { id: 'cur-us-5', name: 'SomaFM Drone Zone', streamUrl: 'https://ice1.somafm.com/dronezone-128-mp3', homepageUrl: 'https://somafm.com', state: 'California', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Ambient', 'Atmospheric'] },
  ],
  GB: [
    { id: 'cur-gb-1', name: 'BBC World Service', streamUrl: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service', homepageUrl: 'https://www.bbc.co.uk/worldserviceradio', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['World News', 'Talk'] },
    { id: 'cur-gb-2', name: 'NTS Radio 1', streamUrl: 'https://stream-relay-geo.ntslive.net/stream', homepageUrl: 'https://www.nts.live', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Electronic', 'Culture'] },
    { id: 'cur-gb-3', name: 'Classic FM UK', streamUrl: 'https://media-ice.musicradio.com/ClassicFMMP3', homepageUrl: 'https://www.classicfm.com', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Classical'] },
    { id: 'cur-gb-4', name: 'LBC UK News', streamUrl: 'https://media-ice.musicradio.com/LBCUKMP3Low', homepageUrl: 'https://www.lbc.co.uk', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 64, tags: ['News', 'Talk'] },
    { id: 'cur-gb-5', name: 'Worldwide FM', streamUrl: 'https://worldwidefm.out.airtime.pro/worldwidefm_a', homepageUrl: 'https://worldwidefm.net', state: 'London', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Jazz', 'Global Beats'] },
  ],
  FR: [
    { id: 'cur-fr-1', name: 'FIP Radio France', streamUrl: 'https://icecast.radiofrance.fr/fip-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/fip', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Eclectic', 'Jazz'] },
    { id: 'cur-fr-2', name: 'France Inter', streamUrl: 'https://icecast.radiofrance.fr/franceinter-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/franceinter', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Culture'] },
    { id: 'cur-fr-3', name: 'Franceinfo', streamUrl: 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3', homepageUrl: 'https://www.francetvinfo.fr', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Breaking News', 'Talk'] },
    { id: 'cur-fr-4', name: 'RFI Monde', streamUrl: 'https://rfimonde64k.ice.infomaniak.ch/rfimonde-64.mp3', homepageUrl: 'https://www.rfi.fr', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 64, tags: ['International News'] },
    { id: 'cur-fr-5', name: 'France Musique', streamUrl: 'https://icecast.radiofrance.fr/francemusique-midfi.mp3', homepageUrl: 'https://www.radiofrance.fr/francemusique', state: 'Paris', language: 'French', codec: 'MP3', bitrateKbps: 128, tags: ['Classical', 'Jazz'] },
  ],
  ZA: [
    { id: 'cur-za-1', name: 'Jacaranda FM', streamUrl: 'https://edge.iono.fm/xice/jacarandafm_live_medium.aac', homepageUrl: 'https://www.jacarandafm.com', state: 'Gauteng', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Pop', 'News'] },
    { id: 'cur-za-2', name: 'East Coast Radio', streamUrl: 'https://edge.iono.fm/xice/ecr_live_medium.aac', homepageUrl: 'https://www.ecr.co.za', state: 'KwaZulu-Natal', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Contemporary', 'Hits'] },
    { id: 'cur-za-3', name: 'Kaya 959', streamUrl: 'https://edge.iono.fm/xice/82_medium.aac', homepageUrl: 'https://www.kaya959.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC', bitrateKbps: 96, tags: ['Afrosoul', 'Talk'] },
    { id: 'cur-za-4', name: 'CapeTalk 567 AM', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CAPETALKAAC.aac', homepageUrl: 'https://www.capetalk.co.za', state: 'Western Cape', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['News', 'Talk'] },
    { id: 'cur-za-5', name: '702 Talk Radio', streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM702AAC.aac', homepageUrl: 'https://www.702.co.za', state: 'Johannesburg', language: 'English', codec: 'AAC', bitrateKbps: 64, tags: ['News', 'Current Affairs'] },
  ],
  KE: [
    { id: 'cur-ke-1', name: 'Capital FM Kenya', streamUrl: 'https://atunwadigital.streamguys1.com/capitalfm', homepageUrl: 'https://www.capitalfm.co.ke', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Urban Hits'] },
    { id: 'cur-ke-2', name: 'Classic 105 Kenya', streamUrl: 'https://atunwadigital.streamguys1.com/classic105', homepageUrl: 'https://classic105.com', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 96, tags: ['Classic Hits', 'Talk'] },
    { id: 'cur-ke-3', name: 'Kiss 100 Kenya', streamUrl: 'https://atunwadigital.streamguys1.com/kiss100', homepageUrl: 'https://kiss100.co.ke', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 96, tags: ['Pop', 'Afrobeats'] },
    { id: 'cur-ke-4', name: 'Radio Jambo', streamUrl: 'https://atunwadigital.streamguys1.com/radiojambo', homepageUrl: 'https://radiojambo.co.ke', state: 'Nairobi', language: 'Swahili', codec: 'MP3', bitrateKbps: 96, tags: ['Swahili', 'News'] },
    { id: 'cur-ke-5', name: 'NRG Radio Kenya', streamUrl: 'https://uksoutha.streaming.broadcast.radio/nrgke', homepageUrl: 'https://nrg.radio', state: 'Nairobi', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Youth'] },
  ],
  NG: [
    { id: 'cur-ng-1', name: 'Cool FM 96.9 Lagos', streamUrl: 'https://stream.coolfm.ng/coolfmlagos', homepageUrl: 'https://www.coolfm.ng', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afrobeats', 'Top 40'] },
    { id: 'cur-ng-2', name: 'Nigeria Info 99.3 FM', streamUrl: 'https://stream.nigeriainfo.fm/nigeriainfolagos', homepageUrl: 'https://www.nigeriainfo.fm', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['News', 'Talk'] },
    { id: 'cur-ng-3', name: 'Wazobia FM 95.1', streamUrl: 'https://stream.wazobiafm.com/wazobiafmlagos', homepageUrl: 'https://www.wazobiafm.com', state: 'Lagos', language: 'Pidgin', codec: 'MP3', bitrateKbps: 128, tags: ['Culture', 'Afrobeats'] },
    { id: 'cur-ng-4', name: 'Classic FM 97.3 Lagos', streamUrl: 'https://media.classic97.net/classic97', homepageUrl: 'https://www.classic97.net', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Soul', 'Classic Hits'] },
    { id: 'cur-ng-5', name: 'The Beat 99.9 FM', streamUrl: 'https://media.thebeat99.com/beat99', homepageUrl: 'https://www.thebeat99.com', state: 'Lagos', language: 'English', codec: 'MP3', bitrateKbps: 128, tags: ['Afropop', 'Hip-Hop'] },
  ],
  JP: [
    { id: 'cur-jp-1', name: 'NHK World Radio Japan', streamUrl: 'https://radio-stream.nhk.jp/hls/live/2023229/nhkradiruakr1/master.m3u8', homepageUrl: 'https://www3.nhk.or.jp/nhkworld/', state: 'Tokyo', language: 'Japanese', codec: 'AAC', bitrateKbps: 96, tags: ['News', 'Public Radio'] },
    { id: 'cur-jp-2', name: 'J-Pop Sakura Nostalgic', streamUrl: 'https://cast1.torontocast.com:2170/stream', homepageUrl: 'https://asia-dream-radio.com', state: 'Tokyo', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['J-Pop', 'City Pop'] },
    { id: 'cur-jp-3', name: 'Asia Dream Radio Japan', streamUrl: 'https://cast1.torontocast.com:2120/stream', homepageUrl: 'https://asia-dream-radio.com', state: 'Tokyo', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['J-Pop', 'Hits'] },
    { id: 'cur-jp-4', name: 'Jazz Sakura Tokyo', streamUrl: 'https://kathy.torontocast.com:3330/stream', homepageUrl: 'https://asia-dream-radio.com', state: 'Tokyo', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['Jazz', 'Instrumental'] },
    { id: 'cur-jp-5', name: 'FM Karuizawa', streamUrl: 'https://musicbird.leanstream.co/JCB044-MP3', homepageUrl: 'https://fm-karuizawa.co.jp', state: 'Nagano', language: 'Japanese', codec: 'MP3', bitrateKbps: 128, tags: ['Community', 'Easy Listening'] },
  ],
};

/**
 * Returns curated HTTPS fallback stations when Radio Browser mirrors are temporarily unreachable.
 * Filters through the same browser-playability check so every entry is natively playable.
 */
export function getCuratedFallbackStations(iso2: string, countryName: string): RadioStation[] {
  const upper = iso2.trim().toUpperCase();
  const seeds = CURATED_BY_ISO2[upper];
  if (!seeds || seeds.length === 0) return [];
  const playable = seeds.filter(
    (s) => isSafeRadioStreamUrl(s.streamUrl) && isBrowserPlayableCodec(s.codec, s.streamUrl, 0)
  );
  return playable.slice(0, 10).map((s, idx) => ({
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
    votes: 100 - idx * 10,
    clickCount: 1000 - idx * 100,
    isHttps: s.streamUrl.startsWith('https://'),
    needsProxy: !s.streamUrl.startsWith('https://'),
  }));
}
