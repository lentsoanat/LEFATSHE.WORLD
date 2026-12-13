import type {
  CountryWeatherLive,
  CountryWeatherWatch,
  WeatherDisruptionCategory,
  WeatherDisruptionEvent,
  WeatherDisruptionSeverity,
} from '../types/atlas.ts';

export const WEATHER_CATEGORY_META: Record<
  WeatherDisruptionCategory,
  {
    label: string;
    shortLabel: string;
    colorHex: string;
    ringHex: string;
  }
> = {
  storm: {
    label: 'Severe Storms & Cyclones',
    shortLabel: 'Storms',
    colorHex: '#38BDF8',
    ringHex: '#0EA5E9',
  },
  flood: {
    label: 'Floods & Heavy Rain',
    shortLabel: 'Floods',
    colorHex: '#2563EB',
    ringHex: '#60A5FA',
  },
  wildfire: {
    label: 'Wildfires & Heat',
    shortLabel: 'Wildfires',
    colorHex: '#F97316',
    ringHex: '#FB923C',
  },
  volcano: {
    label: 'Volcanic Activity',
    shortLabel: 'Volcanoes',
    colorHex: '#EF4444',
    ringHex: '#F87171',
  },
  drought: {
    label: 'Drought & Water Stress',
    shortLabel: 'Droughts',
    colorHex: '#EAB308',
    ringHex: '#FACC15',
  },
  earthquake: {
    label: 'Seismic Activity (M5.0+)',
    shortLabel: 'Quakes',
    colorHex: '#A855F7',
    ringHex: '#C084FC',
  },
  ice: {
    label: 'Sea & Glacial Ice Hazards',
    shortLabel: 'Sea Ice',
    colorHex: '#67E8F9',
    ringHex: '#A5F3FC',
  },
};

export function createEmptyCategoryCounts(): Record<WeatherDisruptionCategory, number> {
  return {
    storm: 0,
    flood: 0,
    wildfire: 0,
    volcano: 0,
    drought: 0,
    earthquake: 0,
    ice: 0,
  };
}

export function isValidHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function mapEonetCategory(catId: string): WeatherDisruptionCategory {
  const lower = catId.toLowerCase();
  if (lower.includes('storm') || lower.includes('dust') || lower.includes('temp')) return 'storm';
  if (lower.includes('flood') || lower.includes('landslide')) return 'flood';
  if (lower.includes('wildfire') || lower.includes('fire')) return 'wildfire';
  if (lower.includes('volcan')) return 'volcano';
  if (lower.includes('drought')) return 'drought';
  if (lower.includes('quake')) return 'earthquake';
  if (lower.includes('ice') || lower.includes('snow')) return 'ice';
  return 'storm';
}

export interface RawEonetPayload {
  events?: Array<{
    id?: string;
    title?: string;
    description?: string | null;
    link?: string;
    categories?: Array<{ id?: string; title?: string }>;
    sources?: Array<{ id?: string; url?: string }>;
    geometry?: Array<{
      magnitudeValue?: number | null;
      magnitudeUnit?: string | null;
      date?: string;
      type?: string;
      coordinates?: unknown;
    }>;
  }>;
}

export function normalizeEonetEvents(payload: RawEonetPayload): WeatherDisruptionEvent[] {
  const rawEvents = Array.isArray(payload?.events) ? payload.events : [];
  const out: WeatherDisruptionEvent[] = [];

  for (const ev of rawEvents) {
    if (!ev?.id || !ev?.title || !Array.isArray(ev.geometry) || ev.geometry.length === 0) {
      continue;
    }

    const track: Array<[number, number]> = [];
    let latestPoint: [number, number] | null = null;
    let latestDate = '';
    let latestMagVal: number | null = null;
    let latestMagUnit: string | null = null;

    for (const g of ev.geometry) {
      let coords: [number, number] | null = null;
      if (
        g.type === 'Point' &&
        Array.isArray(g.coordinates) &&
        g.coordinates.length >= 2 &&
        typeof g.coordinates[0] === 'number' &&
        typeof g.coordinates[1] === 'number'
      ) {
        coords = [g.coordinates[0], g.coordinates[1]];
      } else if (
        g.type === 'Polygon' &&
        Array.isArray(g.coordinates) &&
        Array.isArray(g.coordinates[0]) &&
        Array.isArray(g.coordinates[0][0])
      ) {
        const ring = g.coordinates[0] as unknown[];
        let sumLon = 0;
        let sumLat = 0;
        let count = 0;
        for (const p of ring) {
          if (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') {
            sumLon += p[0];
            sumLat += p[1];
            count++;
          }
        }
        if (count > 0) coords = [sumLon / count, sumLat / count];
      }

      if (!coords) continue;
      if (coords[0] < -180 || coords[0] > 180 || coords[1] < -90 || coords[1] > 90) continue;

      track.push(coords);
      latestPoint = coords;
      if (typeof g.date === 'string' && g.date) latestDate = g.date;
      if (typeof g.magnitudeValue === 'number' && Number.isFinite(g.magnitudeValue)) {
        latestMagVal = g.magnitudeValue;
        latestMagUnit = typeof g.magnitudeUnit === 'string' ? g.magnitudeUnit : null;
      }
    }

    if (!latestPoint || !latestDate || !Number.isFinite(Date.parse(latestDate))) continue;

    const primaryCat = ev.categories?.[0];
    const category = mapEonetCategory(primaryCat?.id || primaryCat?.title || 'storm');

    let severity: WeatherDisruptionSeverity = 'advisory';
    if (category === 'storm' && latestMagVal !== null) {
      if (latestMagVal >= 64) severity = 'red';
      else if (latestMagVal >= 40) severity = 'orange';
    } else if (category === 'volcano') {
      severity = 'orange';
    } else if (category === 'wildfire' && latestMagVal !== null && latestMagVal >= 10000) {
      severity = 'orange';
    }

    const firstSourceUrl = ev.sources?.find((s) => isValidHttpUrl(s.url))?.url;
    const sourceUrl =
      firstSourceUrl ||
      (isValidHttpUrl(ev.link) ? ev.link : 'https://eonet.gsfc.nasa.gov/');

    const magnitudeLabel =
      latestMagVal !== null
        ? `${Number.isInteger(latestMagVal) ? latestMagVal : latestMagVal.toFixed(1)}${latestMagUnit ? ` ${latestMagUnit}` : ''}`
        : null;

    const cleanTitle = stripHtmlTags(ev.title);
    const cleanDesc =
      typeof ev.description === 'string' && ev.description.trim()
        ? stripHtmlTags(ev.description)
        : `Active ${WEATHER_CATEGORY_META[category].label.toLowerCase()} tracked via NASA Earth Observatory Natural Event Tracker.`;

    out.push({
      id: `eonet_${ev.id}`,
      title: cleanTitle,
      category,
      categoryLabel: WEATHER_CATEGORY_META[category].shortLabel,
      severity,
      coordinates: latestPoint,
      track: track.length >= 2 ? track.slice(-16) : undefined,
      magnitudeLabel,
      countryHint: null,
      summary: cleanDesc,
      sourceName: 'NASA EONET',
      sourceUrl,
      updatedAt: latestDate,
    });
  }

  return out;
}

export interface RawGdacsPayload {
  features?: Array<{
    geometry?: {
      type?: string;
      coordinates?: unknown;
    };
    properties?: {
      eventtype?: string;
      eventid?: number | string;
      name?: string;
      description?: string;
      htmldescription?: string;
      alertlevel?: string;
      country?: string;
      todate?: string;
      fromdate?: string;
      severitydata?: {
        severitytext?: string;
      };
      url?: {
        report?: string;
      };
    };
  }>;
}

export function normalizeGdacsEvents(payload: RawGdacsPayload): WeatherDisruptionEvent[] {
  const features = Array.isArray(payload?.features) ? payload.features : [];
  const out: WeatherDisruptionEvent[] = [];

  for (const feat of features) {
    const props = feat?.properties;
    const geom = feat?.geometry;
    if (!props || !geom || !Array.isArray(geom.coordinates) || geom.coordinates.length < 2) {
      continue;
    }
    const lon = Number(geom.coordinates[0]);
    const lat = Number(geom.coordinates[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      continue;
    }

    const typeCode = String(props.eventtype || '').toUpperCase();
    let category: WeatherDisruptionCategory = 'storm';
    if (typeCode === 'TC') category = 'storm';
    else if (typeCode === 'TS') category = 'storm';
    else if (typeCode === 'FL') category = 'flood';
    else if (typeCode === 'WF') category = 'wildfire';
    else if (typeCode === 'VO') category = 'volcano';
    else if (typeCode === 'DR') category = 'drought';
    else if (typeCode === 'EQ') category = 'earthquake';

    const rawAlert = String(props.alertlevel || '').toLowerCase();
    const severity: WeatherDisruptionSeverity =
      rawAlert === 'red' ? 'red' : rawAlert === 'orange' ? 'orange' : 'advisory';

    const rawTitle = stripHtmlTags(String(props.name || props.description || `GDACS ${typeCode} Event`));
    const title =
      typeCode === 'TS' && !rawTitle.toLowerCase().includes('tsunami')
        ? `Tsunami Alert · ${rawTitle}`
        : rawTitle;
    const summary = stripHtmlTags(
      String(props.htmldescription || props.description || 'Active alert issued by UN/EC GDACS.')
    );
    const updatedAt = props.todate || props.fromdate || '';
    if (!Number.isFinite(Date.parse(updatedAt))) continue;

    const reportUrl = isValidHttpUrl(props.url?.report)
      ? props.url!.report!
      : 'https://www.gdacs.org/';

    const magText =
      typeof props.severitydata?.severitytext === 'string' && props.severitydata.severitytext.trim()
        ? stripHtmlTags(props.severitydata.severitytext).slice(0, 64)
        : typeCode === 'TS'
          ? 'Tsunami Advisory'
          : null;

    out.push({
      id: `gdacs_${typeCode}_${props.eventid ?? `${lon.toFixed(2)}_${lat.toFixed(2)}`}`,
      title,
      category,
      categoryLabel: WEATHER_CATEGORY_META[category].shortLabel,
      severity,
      coordinates: [lon, lat],
      magnitudeLabel: magText,
      countryHint: typeof props.country === 'string' && props.country.trim() ? props.country.trim() : null,
      summary,
      sourceName: 'GDACS (UN/EC)',
      sourceUrl: reportUrl,
      updatedAt,
    });
  }

  return out;
}

export interface RawUsgsPayload {
  features?: Array<{
    id?: string;
    geometry?: {
      coordinates?: unknown;
    };
    properties?: {
      mag?: number | null;
      place?: string | null;
      time?: number | null;
      url?: string | null;
      alert?: string | null;
      tsunami?: number | null;
    };
  }>;
}

export function normalizeUsgsEvents(payload: RawUsgsPayload, minMagnitude = 5.2): WeatherDisruptionEvent[] {
  const features = Array.isArray(payload?.features) ? payload.features : [];
  const out: WeatherDisruptionEvent[] = [];

  for (const feat of features) {
    const props = feat?.properties;
    const coords = feat?.geometry?.coordinates;
    if (!props || !Array.isArray(coords) || coords.length < 2) continue;
    const mag = typeof props.mag === 'number' && Number.isFinite(props.mag) ? props.mag : null;
    if (mag === null || mag < minMagnitude) continue;

    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      continue;
    }

    const severity: WeatherDisruptionSeverity =
      mag >= 6.5 || props.alert === 'red'
        ? 'red'
        : mag >= 5.8 || props.alert === 'orange' || props.tsunami === 1
          ? 'orange'
          : 'advisory';

    const place = stripHtmlTags(String(props.place || 'Seismic Event'));
    const sourceUrl = isValidHttpUrl(props.url)
      ? props.url
      : 'https://earthquake.usgs.gov/earthquakes/map/';
    const updatedAt =
      typeof props.time === 'number' && Number.isFinite(props.time)
        ? new Date(props.time).toISOString()
        : new Date().toISOString();

    out.push({
      id: `usgs_${feat.id ?? `${lon.toFixed(2)}_${lat.toFixed(2)}`}`,
      title: `M${mag.toFixed(1)} Earthquake · ${place}`,
      category: 'earthquake',
      categoryLabel: 'Quakes',
      severity,
      coordinates: [lon, lat],
      magnitudeLabel: `M ${mag.toFixed(1)}${props.tsunami === 1 ? ' · Tsunami Watch' : ''}`,
      countryHint: place.includes(',') ? place.split(',').slice(-1)[0].trim() : null,
      summary: `Magnitude ${mag.toFixed(1)} seismic event recorded by USGS near ${place}.`,
      sourceName: 'USGS',
      sourceUrl,
      updatedAt,
    });
  }

  return out;
}

/**
 * Great-circle Haversine distance in kilometers between two [lon, lat] points.
 */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const SEVERITY_RANK: Record<WeatherDisruptionSeverity, number> = {
  red: 3,
  orange: 2,
  advisory: 1,
};

/**
 * Deduplicates overlapping events across NASA EONET, GDACS, and USGS while keeping the highest-severity record
 * and preserving NASA EONET storm tracks when present.
 */
export function deduplicateDisruptions(
  events: WeatherDisruptionEvent[],
  maxCount = 55
): WeatherDisruptionEvent[] {
  const sorted = [...events].sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });

  const kept: WeatherDisruptionEvent[] = [];
  for (const ev of sorted) {
    const duplicate = kept.find(
      (existing) =>
        existing.category === ev.category && haversineKm(existing.coordinates, ev.coordinates) < 180
    );
    if (duplicate) {
      // Preserve storm track if the secondary report has one
      if (!duplicate.track && ev.track) {
        duplicate.track = ev.track;
      }
      continue;
    }
    kept.push(ev);
    if (kept.length >= maxCount) break;
  }

  return kept;
}

/** Hide hazards with no timestamp or an update older than this window. */
export const HAZARD_FRESH_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export function filterFreshDisruptions(
  events: WeatherDisruptionEvent[],
  nowMs = Date.now(),
  maxAgeMs = HAZARD_FRESH_WINDOW_MS
): WeatherDisruptionEvent[] {
  return events.filter((event) => {
    const ts = Date.parse(event.updatedAt);
    if (!Number.isFinite(ts)) return false;
    const age = nowMs - ts;
    return age >= -60 * 60 * 1000 && age <= maxAgeMs;
  });
}

function decodeXmlText(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function readXmlTag(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  if (!match) return null;
  const text = decodeXmlText(match[1]);
  return text || null;
}

/**
 * GDACS' JSON search URL currently returns an empty 204. The public RSS feed
 * is the keyless source that still lists current alerts with coordinates.
 */
export function normalizeGdacsRss(xml: string): WeatherDisruptionEvent[] {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const out: WeatherDisruptionEvent[] = [];

  for (const block of blocks) {
    const lat = Number(readXmlTag(block, 'geo:lat'));
    const lon = Number(readXmlTag(block, 'geo:long'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      continue;
    }
    const updatedRaw =
      readXmlTag(block, 'gdacs:datemodified') ||
      readXmlTag(block, 'pubDate') ||
      readXmlTag(block, 'gdacs:todate');
    const updatedMs = updatedRaw ? Date.parse(updatedRaw) : NaN;
    if (!Number.isFinite(updatedMs)) continue;

    const typeCode = String(readXmlTag(block, 'gdacs:eventtype') || '').toUpperCase();
    let category: WeatherDisruptionCategory = 'storm';
    if (typeCode === 'FL') category = 'flood';
    else if (typeCode === 'WF') category = 'wildfire';
    else if (typeCode === 'VO') category = 'volcano';
    else if (typeCode === 'DR') category = 'drought';
    else if (typeCode === 'EQ') category = 'earthquake';

    const rawAlert = String(readXmlTag(block, 'gdacs:alertlevel') || '').toLowerCase();
    const severity: WeatherDisruptionSeverity =
      rawAlert === 'red' ? 'red' : rawAlert === 'orange' ? 'orange' : 'advisory';
    const title = stripHtmlTags(readXmlTag(block, 'title') || `GDACS ${typeCode || 'alert'}`);
    const summary = stripHtmlTags(
      readXmlTag(block, 'description') || 'Active alert issued by UN/EC GDACS.'
    );
    const link = readXmlTag(block, 'link');
    const guid = readXmlTag(block, 'guid') || `${typeCode}-${lat.toFixed(2)}-${lon.toFixed(2)}`;

    out.push({
      id: `gdacs_${guid.replace(/[^a-zA-Z0-9_-]/g, '')}`,
      title: typeCode === 'TS' && !title.toLowerCase().includes('tsunami') ? `Tsunami Alert · ${title}` : title,
      category,
      categoryLabel: WEATHER_CATEGORY_META[category].shortLabel,
      severity,
      coordinates: [lon, lat],
      magnitudeLabel: typeCode === 'TS' ? 'Tsunami Advisory' : null,
      countryHint: null,
      summary,
      sourceName: 'GDACS (UN/EC)',
      sourceUrl: link && isValidHttpUrl(link) ? link : 'https://www.gdacs.org/',
      updatedAt: new Date(updatedMs).toISOString(),
    });
  }

  return out;
}

export function countDisruptionsByCategory(
  events: WeatherDisruptionEvent[]
): Record<WeatherDisruptionCategory, number> {
  const counts = createEmptyCategoryCounts();
  for (const ev of events) {
    counts[ev.category] = (counts[ev.category] ?? 0) + 1;
  }
  return counts;
}

/**
 * Finds active global weather/natural disruptions near a country by name match or Haversine proximity.
 */
export function findNearbyDisruptions(
  events: WeatherDisruptionEvent[],
  countryName: string,
  countryLatLng: [number, number] | null, // REST Countries format: [lat, lon]
  maxRadiusKm = 1350,
  limit = 5
): Array<{ event: WeatherDisruptionEvent; distanceKm: number | null }> {
  const lowerName = countryName.trim().toLowerCase();
  const centerLonLat: [number, number] | null = countryLatLng
    ? [countryLatLng[1], countryLatLng[0]]
    : null;

  const matches: Array<{ event: WeatherDisruptionEvent; distanceKm: number | null; score: number }> =
    [];

  for (const ev of events) {
    const dist = centerLonLat ? Math.round(haversineKm(centerLonLat, ev.coordinates)) : null;
    const nameMatch =
      Boolean(lowerName) &&
      (ev.title.toLowerCase().includes(lowerName) ||
        (ev.countryHint?.toLowerCase().includes(lowerName) ?? false) ||
        ev.summary.toLowerCase().includes(lowerName));

    if (nameMatch || (dist !== null && dist <= maxRadiusKm)) {
      const score =
        (nameMatch ? 1000 : 0) +
        SEVERITY_RANK[ev.severity] * 250 -
        (dist !== null ? dist * 0.25 : 400);
      matches.push({ event: ev, distanceKm: dist, score });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, limit).map(({ event, distanceKm }) => ({ event, distanceKm }));
}

/**
 * Classifies live Open-Meteo current + 3-day forecast metrics into an actionable weather watch.
 */
export function deriveOpenMeteoAlert(weather: CountryWeatherLive | null): CountryWeatherWatch {
  if (!weather) {
    return {
      level: 'normal',
      headline: 'Live Meteorological Watch Unavailable',
      details: ['Open-Meteo live telemetry did not return coordinates for this location.'],
    };
  }

  const details: string[] = [];
  let level: 'normal' | 'advisory' | 'warning' = 'normal';

  const code = weather.weatherCode ?? -1;
  const gusts = weather.windGustsKmh ?? weather.windKmh ?? 0;
  const precip = weather.precipitationMm ?? 0;
  const temp = weather.temperatureC;

  if (code >= 95) {
    level = 'warning';
    details.push('Active thunderstorm or hail conditions detected by live WMO feed.');
  } else if (code === 65 || code === 75 || code === 82 || code === 86) {
    level = 'warning';
    details.push('Heavy rainfall or intense convective precipitation currently observed.');
  } else if (code >= 51 && code <= 81) {
    level = 'advisory';
    details.push('Active rain or wet-weather fronts moving across the capital region.');
  }

  if (gusts >= 65) {
    level = 'warning';
    details.push(`Severe wind gusts reaching ${Math.round(gusts)} km/h.`);
  } else if (gusts >= 42) {
    if (level === 'normal') level = 'advisory';
    details.push(`Elevated wind gusts at ${Math.round(gusts)} km/h.`);
  }

  if (temp >= 40) {
    level = 'warning';
    details.push(`Extreme heat stress observed at ${temp.toFixed(1)}°C.`);
  } else if (temp >= 36) {
    if (level === 'normal') level = 'advisory';
    details.push(`High heat advisory at ${temp.toFixed(1)}°C.`);
  } else if (temp <= -12) {
    if (level === 'normal') level = 'advisory';
    details.push(`Sub-zero cold conditions at ${temp.toFixed(1)}°C.`);
  }

  if (precip >= 12) {
    level = 'warning';
    details.push(`Heavy hourly precipitation (${precip.toFixed(1)} mm) with localized flood potential.`);
  }

  // Scan 3-day outlook for upcoming severe precipitation or wind disruption
  if (Array.isArray(weather.forecastDays) && weather.forecastDays.length > 0) {
    const maxRain = Math.max(...weather.forecastDays.map((d) => d.precipitationMm ?? 0));
    const maxGust = Math.max(...weather.forecastDays.map((d) => d.windGustsMaxKmh ?? 0));
    const maxTemp = Math.max(...weather.forecastDays.map((d) => d.tempMaxC ?? -99));

    if (maxRain >= 45) {
      level = 'warning';
      details.push(`72-hour heavy rainfall forecast up to ${Math.round(maxRain)} mm/day.`);
    } else if (maxRain >= 20) {
      if (level === 'normal') level = 'advisory';
      details.push(`Significant rainfall expected over next 72 hours (${Math.round(maxRain)} mm/day).`);
    }

    if (maxGust >= 65) {
      level = 'warning';
      details.push(`72-hour wind gusts projected up to ${Math.round(maxGust)} km/h.`);
    }

    if (maxTemp >= 41) {
      level = 'warning';
      details.push(`Extreme heat peak forecast at ${maxTemp.toFixed(1)}°C within 72 hours.`);
    }
  }

  if (details.length === 0) {
    details.push('No extreme wind, heavy rainfall, or thermal disruptions detected in current 72-hour telemetry.');
  }

  const headline =
    level === 'warning'
      ? 'Severe Weather Disruption Alert'
      : level === 'advisory'
        ? 'Active Weather Advisory'
        : 'Stable Atmospheric Conditions';

  return { level, headline, details };
}

export function formatDisruptionAge(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return 'Live';
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 60) return `${diffMin || 1}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 48) return `${diffHrs}h ago`;
  const diffDays = Math.round(diffHrs / 24);
  return `${diffDays}d ago`;
}
