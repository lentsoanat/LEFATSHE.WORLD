import type {
  OceanTurmoilEvent,
  OceanTurmoilKind,
  WeatherDisruptionEvent,
} from '../types/atlas.ts';
import { haversineKm, isValidHttpUrl, stripHtmlTags } from './weatherDisruptions.ts';

export const OCEAN_TURMOIL_META: Record<
  OceanTurmoilKind,
  {
    label: string;
    shortLabel: string;
    shaderTypeCode: 1 | 2 | 3;
    accentHex: string;
    behaviorNote: string;
  }
> = {
  tsunami: {
    label: 'Tsunami Wave Train',
    shortLabel: 'Tsunami',
    shaderTypeCode: 1,
    accentHex: '#F43F5E',
    behaviorNote: 'Concentric radial shockwave contours radiating outward toward nearby shores',
  },
  cyclone: {
    label: 'Tropical Cyclone / Typhoon',
    shortLabel: 'Cyclone',
    shaderTypeCode: 2,
    accentHex: '#F59E0B',
    behaviorNote: 'Coriolis-aligned rotating spiral contours swirling around the storm core',
  },
  storm_surge: {
    label: 'Coastal Storm Surge',
    shortLabel: 'Storm Surge',
    shaderTypeCode: 3,
    accentHex: '#38BDF8',
    behaviorNote: 'Compressed, fast-moving shoreward contour lines piling onto the coastline',
  },
  marine_gale: {
    label: 'Severe Marine Gale & Swell',
    shortLabel: 'Rough Seas',
    shaderTypeCode: 3,
    accentHex: '#0EA5E9',
    behaviorNote: 'Amplified choppy cross-swell contour ridges across open water',
  },
  seismic_sea: {
    label: 'Offshore Seismic Sea Disturbance',
    shortLabel: 'Offshore Quake',
    shaderTypeCode: 1,
    accentHex: '#A855F7',
    behaviorNote: 'Radial seismic sea-surface ripples propagating from offshore epicenter',
  },
};

export interface RawNewsTurmoilCandidate {
  title?: unknown;
  kind?: unknown;
  lon?: unknown;
  lat?: unknown;
  radiusDeg?: unknown;
  intensity?: unknown;
  headline?: unknown;
  summary?: unknown;
  region?: unknown;
  hoursAgo?: unknown;
  sourceName?: unknown;
  sourceUrl?: unknown;
}

export function classifyTurmoilKind(raw: string): OceanTurmoilKind {
  const lower = raw.toLowerCase();
  if (/\b(tsunami|tidal wave|tsunami watch|tsunami warning|tsunami advisory)\b/.test(lower)) {
    return 'tsunami';
  }
  if (/\b(cyclone|hurricane|typhoon|tropical storm|super typhoon|tropical depression|willy-willy)\b/.test(lower)) {
    return 'cyclone';
  }
  if (/\b(storm surge|coastal flood|coastal inundation|king tide|coastal erosion)\b/.test(lower)) {
    return 'storm_surge';
  }
  if (/\b(earthquake|seismic|undersea|submarine volcano|subsea eruption|trench quake)\b/.test(lower)) {
    return 'seismic_sea';
  }
  return 'marine_gale';
}

export function computeHoursAgo(isoDate: string, nowMs = Date.now()): number {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return 12;
  return Math.max(0, Math.round(((nowMs - ts) / 3600000) * 10) / 10);
}

/**
 * Extracts oceanic / coastal turmoil events from the last 48 hours of live telemetry
 * (NASA EONET, GDACS TC/TS/FL, USGS M5.0+ offshore/tsunami quakes).
 */
export function deriveOceanTurmoilFromDisruptions(
  disruptions: WeatherDisruptionEvent[],
  windowHours = 48,
  nowMs = Date.now()
): OceanTurmoilEvent[] {
  const out: OceanTurmoilEvent[] = [];

  for (const ev of disruptions) {
    const hoursAgo = computeHoursAgo(ev.updatedAt, nowMs);
    // Keep strictly within the 48-hour recency window (allow active named tropical cyclones up to 72h if still open)
    const lowerText = `${ev.title} ${ev.summary} ${ev.magnitudeLabel ?? ''}`.toLowerCase();
    const isActiveCyclone =
      ev.category === 'storm' &&
      /\b(cyclone|hurricane|typhoon|tropical storm|tropical depression)\b/.test(lowerText);
    const isTsunamiTagged = lowerText.includes('tsunami');

    const maxAge = isActiveCyclone ? 72 : windowHours;
    if (hoursAgo > maxAge) continue;

    // Only include events that physically disturb ocean / coastal waters
    const isOceanRelevant =
      isTsunamiTagged ||
      isActiveCyclone ||
      ev.category === 'storm' ||
      (ev.category === 'earthquake' &&
        (isTsunamiTagged ||
          ev.severity === 'red' ||
          /\b(ridge|trench|island|islands|sea|ocean|strait|coast|pacific|atlantic|indian|fiji|tonga|japan|kuril|aleutian|kermadec|indonesia|philippines|chile|alaska|vanuatu|solomon)\b/.test(
            lowerText
          ))) ||
      (ev.category === 'volcano' &&
        /\b(island|sea|submarine|undersea|pacific|atlantic|tonga|iceland|indonesia|japan|aleutian)\b/.test(
          lowerText
        )) ||
      (ev.category === 'flood' &&
        /\b(coastal|surge|typhoon|cyclone|hurricane|tsunami|tide)\b/.test(lowerText));

    if (!isOceanRelevant) continue;

    let kind: OceanTurmoilKind;
    if (isTsunamiTagged) {
      kind = 'tsunami';
    } else if (isActiveCyclone) {
      kind = 'cyclone';
    } else if (ev.category === 'earthquake' || ev.category === 'volcano') {
      kind = 'seismic_sea';
    } else if (ev.category === 'flood') {
      kind = 'storm_surge';
    } else {
      kind = 'marine_gale';
    }

    const [lon, lat] = ev.coordinates;
    const baseIntensity =
      ev.severity === 'red' ? 0.94 : ev.severity === 'orange' ? 0.72 : 0.48;
    const radiusDeg =
      kind === 'tsunami'
        ? 18
        : kind === 'cyclone'
          ? ev.severity === 'red'
            ? 14
            : 11
          : kind === 'seismic_sea'
            ? ev.severity === 'red'
              ? 13
              : 9
            : 10;

    out.push({
      id: `turmoil_tel_${ev.id}`,
      title: ev.title,
      kind,
      coordinates: [lon, lat],
      radiusDeg,
      intensity: baseIntensity,
      hemisphere: lat >= 0 ? 1 : -1,
      headline: ev.title,
      summary: ev.summary,
      region: ev.countryHint || 'Open Ocean / Coastal Basin',
      occurredAt: ev.updatedAt,
      updatedAt: ev.updatedAt,
      hoursAgo: Math.min(windowHours, Math.round(hoursAgo)),
      sourceName: ev.sourceName,
      sourceUrl: ev.sourceUrl,
      isNewsInformed: false,
    });
  }

  return out;
}

/**
 * Normalizes and validates structured 24–48h marine/ocean news candidates returned
 * by Gemini Google Search grounding.
 */
export function normalizeNewsTurmoilEvents(
  rawList: unknown,
  nowMs = Date.now(),
  windowHours = 48
): OceanTurmoilEvent[] {
  if (!Array.isArray(rawList)) return [];
  const out: OceanTurmoilEvent[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as RawNewsTurmoilCandidate | null;
    if (!item || typeof item !== 'object') continue;

    const lon = Number(item.lon);
    const lat = Number(item.lat);
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      lon < -180 ||
      lon > 180 ||
      lat < -85 ||
      lat > 85
    ) {
      continue;
    }

    const rawTitle = typeof item.title === 'string' ? stripHtmlTags(item.title).slice(0, 120) : '';
    const rawHeadline =
      typeof item.headline === 'string' ? stripHtmlTags(item.headline).slice(0, 160) : rawTitle;
    if (!rawTitle && !rawHeadline) continue;

    const rawKind = typeof item.kind === 'string' ? item.kind.toLowerCase().trim() : '';
    const kind: OceanTurmoilKind =
      rawKind === 'tsunami' ||
      rawKind === 'cyclone' ||
      rawKind === 'storm_surge' ||
      rawKind === 'marine_gale' ||
      rawKind === 'seismic_sea'
        ? rawKind
        : classifyTurmoilKind(`${rawTitle} ${rawHeadline} ${String(item.summary ?? '')}`);

    const rawHours = Number(item.hoursAgo);
    const hoursAgo = Number.isFinite(rawHours)
      ? Math.max(0, Math.min(windowHours, Math.round(rawHours)))
      : 12;
    if (Number.isFinite(rawHours) && rawHours > windowHours + 6) continue;

    const rawRadius = Number(item.radiusDeg);
    const defaultRadius = kind === 'tsunami' ? 16 : kind === 'cyclone' ? 13 : 10;
    const radiusDeg = Number.isFinite(rawRadius)
      ? Math.max(5, Math.min(22, rawRadius))
      : defaultRadius;

    const rawIntensity = Number(item.intensity);
    const intensity = Number.isFinite(rawIntensity)
      ? Math.max(0.28, Math.min(1, rawIntensity))
      : kind === 'tsunami' || kind === 'cyclone'
        ? 0.85
        : 0.62;

    const summary =
      typeof item.summary === 'string' && item.summary.trim()
        ? stripHtmlTags(item.summary).slice(0, 260)
        : rawHeadline;

    const region =
      typeof item.region === 'string' && item.region.trim()
        ? stripHtmlTags(item.region).slice(0, 72)
        : 'Coastal & Marine Basin';

    const sourceName =
      typeof item.sourceName === 'string' && item.sourceName.trim()
        ? stripHtmlTags(item.sourceName).slice(0, 48)
        : '24–48h Global Marine News';

    const sourceUrl = isValidHttpUrl(item.sourceUrl) ? item.sourceUrl : null;
    const occurredAt = new Date(nowMs - hoursAgo * 3600000).toISOString();

    out.push({
      id: `turmoil_news_${i}_${Math.round(lon * 10)}_${Math.round(lat * 10)}`,
      title: rawTitle || rawHeadline,
      kind,
      coordinates: [lon, lat],
      radiusDeg,
      intensity,
      hemisphere: lat >= 0 ? 1 : -1,
      headline: rawHeadline || rawTitle,
      summary,
      region,
      occurredAt,
      updatedAt: occurredAt,
      hoursAgo,
      sourceName,
      sourceUrl,
      isNewsInformed: true,
    });
  }

  return out;
}

const KIND_PRIORITY: Record<OceanTurmoilKind, number> = {
  tsunami: 5,
  cyclone: 4,
  storm_surge: 3,
  seismic_sea: 2,
  marine_gale: 1,
};

/**
 * Merges news-grounded 24–48h ocean events with live telemetry events,
 * prioritizing higher-impact news-corroborated hazards and capping at maxCount (12 for GPU shader uniforms).
 */
export function mergeOceanTurmoilEvents(
  newsEvents: OceanTurmoilEvent[],
  telemetryEvents: OceanTurmoilEvent[],
  maxCount = 12
): OceanTurmoilEvent[] {
  const combined = [...newsEvents, ...telemetryEvents].sort((a, b) => {
    const scoreA =
      KIND_PRIORITY[a.kind] * 30 + a.intensity * 40 + (a.isNewsInformed ? 18 : 0) - a.hoursAgo * 0.25;
    const scoreB =
      KIND_PRIORITY[b.kind] * 30 + b.intensity * 40 + (b.isNewsInformed ? 18 : 0) - b.hoursAgo * 0.25;
    return scoreB - scoreA;
  });

  const kept: OceanTurmoilEvent[] = [];
  for (const ev of combined) {
    const overlap = kept.find(
      (existing) => haversineKm(existing.coordinates, ev.coordinates) < 420
    );
    if (overlap) {
      // Enrich telemetry record with news headline/summary if overlapping
      if (!overlap.isNewsInformed && ev.isNewsInformed) {
        overlap.headline = ev.headline;
        overlap.summary = ev.summary;
        overlap.isNewsInformed = true;
        if (!overlap.sourceUrl && ev.sourceUrl) overlap.sourceUrl = ev.sourceUrl;
      }
      continue;
    }
    kept.push(ev);
    if (kept.length >= maxCount) break;
  }

  return kept;
}

export interface MaritimeRssHeadline {
  title: string;
  link: string | null;
  pubDate: string | null;
  sourceName: string;
}

const MARINE_BASIN_GAZETTEER: Array<{
  pattern: RegExp;
  region: string;
  coordinates: [number, number];
}> = [
  { pattern: /\b(honshu|hokkaido|kyushu|okinawa|tokyo bay|japan)\b/i, region: 'Japan / NW Pacific', coordinates: [141.5, 36.2] },
  { pattern: /\b(philippine sea|luzon|mindanao|visayas|philippines)\b/i, region: 'Philippine Sea', coordinates: [125.8, 14.8] },
  { pattern: /\b(taiwan|taiwan strait)\b/i, region: 'Taiwan Strait / W Pacific', coordinates: [122.4, 23.6] },
  { pattern: /\b(south china sea|hong kong|guangdong|hainan|vietnam)\b/i, region: 'South China Sea', coordinates: [113.5, 17.5] },
  { pattern: /\b(indonesia|sumatra|java|sulawesi|maluku|banda sea)\b/i, region: 'Indonesian Archipelago', coordinates: [118.0, -4.5] },
  { pattern: /\b(tonga|fiji|samoa|vanuatu|solomon islands|new caledonia|papua new guinea)\b/i, region: 'Southwest Pacific Islands', coordinates: [173.5, -17.5] },
  { pattern: /\b(new zealand|kermadec|auckland|wellington)\b/i, region: 'Tasman / Kermadec Basin', coordinates: [175.8, -36.5] },
  { pattern: /\b(queensland|western australia|northern territory|sydney|coral sea|australia)\b/i, region: 'Coral Sea / Australia Coast', coordinates: [152.5, -22.0] },
  { pattern: /\b(bay of bengal|odisha|west bengal|bangladesh|myanmar|chennai|tamil nadu|sri lanka)\b/i, region: 'Bay of Bengal', coordinates: [87.5, 15.5] },
  { pattern: /\b(arabian sea|mumbai|gujarat|oman|yemen|karachi)\b/i, region: 'Arabian Sea', coordinates: [65.0, 17.5] },
  { pattern: /\b(madagascar|mozambique|reunion|mauritius|comoros|mayotte|indian ocean)\b/i, region: 'Southwest Indian Ocean', coordinates: [50.5, -18.5] },
  { pattern: /\b(south africa|cape town|durban|kwazulu-natal|eastern cape)\b/i, region: 'Agulhas / South African Coast', coordinates: [26.5, -34.2] },
  { pattern: /\b(alaska|aleutian|kodiak|bering sea)\b/i, region: 'Aleutian / Gulf of Alaska', coordinates: [-156.0, 56.2] },
  { pattern: /\b(kamchatka|kuril|sakhalin)\b/i, region: 'Kamchatka / Kuril Trench', coordinates: [159.5, 51.0] },
  { pattern: /\b(hawaii|oahu|maui|honolulu)\b/i, region: 'Central Pacific / Hawaii', coordinates: [-156.5, 20.5] },
  { pattern: /\b(california|oregon|washington coast|pacific northwest|san francisco|los angeles)\b/i, region: 'Northeast Pacific Coast', coordinates: [-123.5, 38.2] },
  { pattern: /\b(chile|peru|ecuador|galapagos|valparaiso)\b/i, region: 'Southeast Pacific / Peru-Chile Trench', coordinates: [-73.5, -24.0] },
  { pattern: /\b(mexico|acapulco|oaxaca|baja california|yucatan|cancun)\b/i, region: 'Eastern Tropical Pacific / Mexico', coordinates: [-103.5, 17.8] },
  { pattern: /\b(caribbean|jamaica|cuba|haiti|dominican republic|puerto rico|bahamas|barbados|trinidad)\b/i, region: 'Caribbean Sea', coordinates: [-72.5, 18.2] },
  { pattern: /\b(gulf of mexico|florida|louisiana|texas coast|carolina|outer banks|east coast)\b/i, region: 'Western Atlantic / Gulf Basin', coordinates: [-82.5, 26.5] },
  { pattern: /\b(uk|britain|ireland|cornwall|scotland|north sea|english channel|bay of biscay|france|spain|portugal|azores|canary islands|iceland)\b/i, region: 'Northeast Atlantic', coordinates: [-8.5, 48.5] },
  { pattern: /\b(mediterranean|sicily|greece|crete|aegean|adriatic|italy|spain coast|libya|egypt coast)\b/i, region: 'Mediterranean Basin', coordinates: [18.5, 36.2] },
];

const ACTIVE_HAZARD_SIGNAL_REGEX =
  /\b(warning|advisory|watch|alert|evacuat|strikes|hits|lashes|batters|sweeps|pummels|approaches|churns|triggers|landfall|category\s*[1-5]|cat\s*[1-5]|m\s*[5-9]\.\d|magnitude\s*[5-9]|high surf|coastal flood|storm surge|tsunami|cyclone|typhoon|hurricane|tropical storm)\b/i;

const NON_WEATHER_NOISE_REGEX =
  /\b(nhl|nfl|nba|mlb|ncaa|miami hurricanes|carolina hurricanes|football|basketball|hockey|soccer|movie|film|box office|netflix|stock|stocks|wall street|tariff|election|campaign|history|anniversary|years ago|199\d|200\d|201\d|2020|2021|2022|2023|2024)\b/i;

/**
 * Extracts verifiable 24–48h ocean turmoil events directly from timestamped maritime news RSS headlines
 * that match an active marine hazard and a real geographic basin/coastline.
 */
export function extractOceanTurmoilFromRssItems(
  items: MaritimeRssHeadline[],
  nowMs = Date.now(),
  windowHours = 48
): OceanTurmoilEvent[] {
  const out: OceanTurmoilEvent[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const title = stripHtmlTags(item.title || '');
    if (!title || NON_WEATHER_NOISE_REGEX.test(title)) continue;
    if (!ACTIVE_HAZARD_SIGNAL_REGEX.test(title)) continue;

    // Require a valid publication timestamp within the 48h window
    if (!item.pubDate) continue;
    const pubMs = Date.parse(item.pubDate);
    if (!Number.isFinite(pubMs)) continue;
    const hoursAgo = Math.max(0, (nowMs - pubMs) / 3600000);
    if (hoursAgo > windowHours) continue;

    const basin = MARINE_BASIN_GAZETTEER.find((entry) => entry.pattern.test(title));
    if (!basin) continue;

    const kind = classifyTurmoilKind(title);
    const [lon, lat] = basin.coordinates;
    const intensity =
      kind === 'tsunami'
        ? 0.88
        : kind === 'cyclone'
          ? 0.82
          : kind === 'storm_surge'
            ? 0.72
            : 0.6;
    const radiusDeg =
      kind === 'tsunami' ? 15 : kind === 'cyclone' ? 13 : kind === 'storm_surge' ? 10 : 9;

    out.push({
      id: `turmoil_rss_${i}_${Math.round(lon * 10)}_${Math.round(lat * 10)}`,
      title: `${OCEAN_TURMOIL_META[kind].shortLabel} — ${basin.region}`,
      kind,
      coordinates: [lon, lat],
      radiusDeg,
      intensity,
      hemisphere: lat >= 0 ? 1 : -1,
      headline: title.slice(0, 160),
      summary: `Reported by ${item.sourceName || 'Maritime News'} within the last ${Math.max(1, Math.round(hoursAgo))}h across ${basin.region}.`,
      region: basin.region,
      occurredAt: new Date(pubMs).toISOString(),
      updatedAt: new Date(pubMs).toISOString(),
      hoursAgo: Math.round(hoursAgo * 10) / 10,
      sourceName: item.sourceName || 'Maritime News Feed',
      sourceUrl: isValidHttpUrl(item.link) ? item.link : null,
      isNewsInformed: true,
    });
  }

  return out;
}

