import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { lookup as dnsLookup } from 'node:dns/promises';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import { rewriteLinkPreviewUrl } from './src/server/linkPreview.ts';
import {
  buildSafePreviewQueryString,
  escapeHtml,
  isPrivateOrReservedIp,
} from './src/utils/serverSafety.ts';
import {
  loadCountryFullIndicatorsFromUpstream,
  loadWorldBankIndustrySnapshotsFromUpstream,
  loadWorldBankOverviewFromUpstream,
} from './src/services/dataService.ts';
import {
  buildCountryBriefing,
  buildPublicAiIntelligence,
  buildPublicPulse,
  buildSectorBriefing,
  buildWorkforceProfile,
  fetchEmploymentAnchors,
} from './src/server/publicIntel.ts';
import { fetchPublicPlacesForCountry } from './src/server/publicPlaces.ts';
import {
  countDisruptionsByCategory,
  deduplicateDisruptions,
  filterFreshDisruptions,
  normalizeEonetEvents,
  normalizeGdacsRss,
  normalizeUsgsEvents,
  type RawEonetPayload,
  type RawUsgsPayload,
} from './src/utils/weatherDisruptions.ts';
import {
  formatOpenAlexResearchArticle,
  formatWikidataCivicArticle,
  formatWorldBankProfileArticle,
  parseGrokipediaHtml,
  parseWikipediaExtract,
  type RawOpenAlexWork,
  type RawWikidataEntity,
  type RawWorldBankCountryEntry,
} from './src/utils/encyclopediaParser.ts';
import {
  deriveOceanTurmoilFromDisruptions,
  extractOceanTurmoilFromRssItems,
  mergeOceanTurmoilEvents,
} from './src/utils/oceanTurmoil.ts';
import {
  classifyFeedHeadlineTarget,
  formatOfficialMetricValue,
} from './src/utils/officialSources.ts';
import {
  buildMultiPerspectiveQueries,
  buildYouTubeNewsQuery,
  classifyVideoPerspective,
  formatPerspectiveLabel,
  getNewsChannelsForContext,
  interleavePerspectiveVideos,
  isValidYouTubeChannelId,
  normalizeYouTubePerspective,
  parseYouTubeChannelRss,
  parseYouTubeInitialDataVideos,
  titleMatchesNewsArea,
} from './src/utils/youtubeNews.ts';
import {
  DEFAULT_RADIO_STATION_LIMIT,
  getCuratedFallbackStations,
  isSafeRadioStreamUrl,
  mergeWithCuratedStations,
  rankAndSelectTopStations,
  type RawRadioBrowserStation,
} from './src/utils/radioStations.ts';
import type {
  CountryLiveFeedItem,
  CountryLiveFeedPayload,
  CountryOfficialStatsPayload,
  CountryRadioPayload,
  OfficialAgencyStatus,
  OfficialStatMetric,
  YouTubeContentPerspective,
  YouTubeNewsChannel,
  YouTubeNewsContextKind,
  YouTubeNewsPayload,
  YouTubeVideoItem,
} from './src/types/atlas.ts';
import {
  AI_POST_PATHS,
  aiPostRateLimiter,
  clientIpFromHeaders,
  publicCacheHeaders,
  publicCacheSeconds,
} from './src/server/httpPolicy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface BriefingRequestBody {
  iso3?: unknown;
  countryName?: unknown;
  subregion?: unknown;
  capital?: unknown;
  gdpDisplay?: unknown;
  populationDisplay?: unknown;
  gdpGrowthDisplay?: unknown;
}

function sanitizeShortString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLength);
}

function isSafeHttpUrl(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

interface GoogleNewsRssItem {
  title: string;
  link: string | null;
  pubDate: string | null;
  sourceName: string;
}

const NOISE_HEADLINE_REGEX =
  /\b(gossip|celebrity|kardashian|football|soccer|premier league|champions league|la liga|serie a|bundesliga|cricket|rugby|boxing|ufc|mma|nba|nfl|mlb|nhl|tennis|golf|olympics|concert|tour dates|actor|actress|singer|rapper|divorce|wedding|scandal|murder|homicide|arrested|lottery|horoscope|zodiac|reality tv|box office|netflix|trailer|album release|red carpet|fashion week)\b/i;

// Narrow safety filter for the multi-perspective Country Pulse Feed so tourism, culture, leisure, social & sports stay visible
const FEED_SPAM_OR_VIOLENCE_REGEX =
  /\b(murder|homicide|mass shooting|serial killer|horoscope|zodiac|lottery numbers|porn|nsfw|onlyfans|gambling promo|casino bonus)\b/i;

const POSITIVE_BUSINESS_REGEX =
  /\b(launch|launches|invest|investment|funding|raises|expansion|expands|growth|breakthrough|partnership|deal|innovation|opens|hub|record|milestone|approval|clean energy|renewable|upgrade|deploy|boost|accelerates|opportunity|unicorns|unicorn|ai center|data center)\b/i;

const NEGATIVE_RISK_REGEX =
  /\b(layoff|layoffs|cuts|shortage|blackout|outage|delay|delays|decline|slump|tariff|sanction|cyberattack|breach|hack|fine|lawsuit|bankruptcy|crisis|shutdown|deficit|inflation|recession|bottleneck)\b/i;

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function classifyTechBusinessCategory(text: string): string {
  const lower = text.toLowerCase();
  if (
    /\b(ai|artificial intelligence|llm|machine learning|generative ai|gpu|robotics|autonomous|copilot|neural|openai|gemini|anthropic)\b/.test(
      lower
    )
  ) {
    return 'AI & Automation';
  }
  if (
    /\b(5g|fiber|subsea|cable|cloud|data center|broadband|telecom|starlink|satellite|cybersecurity|connectivity|digital public infrastructure)\b/.test(
      lower
    )
  ) {
    return 'Digital Infrastructure';
  }
  if (
    /\b(startup|fintech|venture|seed round|series a|series b|saas|developer|software|tech hub|ecommerce|payment|mobile money|semiconductor|chip)\b/.test(
      lower
    )
  ) {
    return 'Tech & Startups';
  }
  if (
    /\b(manufacturing|factory|ev|electric vehicle|battery|solar|wind|hydrogen|mining|lithium|copper|industrial|grid|energy|refinery|rail|port|logistics|agritech)\b/.test(
      lower
    )
  ) {
    return 'Industry & Energy';
  }
  return 'Business & Investment';
}

function scoreBusinessHeadlineSentiment(text: string): {
  sentiment: 'positive' | 'neutral' | 'negative';
  score: number;
} {
  const posMatches = (text.match(new RegExp(POSITIVE_BUSINESS_REGEX.source, 'gi')) ?? []).length;
  const negMatches = (text.match(new RegExp(NEGATIVE_RISK_REGEX.source, 'gi')) ?? []).length;
  if (posMatches > negMatches) {
    return { sentiment: 'positive', score: Math.min(78, 26 + (posMatches - negMatches) * 16) };
  }
  if (negMatches > posMatches) {
    return { sentiment: 'negative', score: Math.max(-72, -24 - (negMatches - posMatches) * 16) };
  }
  return { sentiment: 'neutral', score: 6 };
}

async function fetchGoogleNewsRss(query: string, limit = 14): Promise<GoogleNewsRssItem[]> {
  const safeQuery = query.trim().slice(0, 320);
  if (!safeQuery) return [];
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(safeQuery)}&hl=en-US&gl=US&ceid=US:en`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'TerraPulseAtlas/2.0 (open-intelligence-reader)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items: GoogleNewsRssItem[] = [];
    const seenTitles = new Set<string>();
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
      const block = match[1];
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
      const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
      const rawTitle = titleMatch ? stripHtmlTags(decodeXmlEntities(titleMatch[1])) : '';
      if (!rawTitle) continue;
      // Google News appends " - Publisher" to title; separate publisher cleanly
      let cleanTitle = rawTitle;
      let sourceName = sourceMatch ? stripHtmlTags(decodeXmlEntities(sourceMatch[1])) : 'Google News';
      const dashIdx = rawTitle.lastIndexOf(' - ');
      if (dashIdx > 24 && dashIdx < rawTitle.length - 3) {
        if (!sourceMatch) {
          sourceName = rawTitle.slice(dashIdx + 3).trim() || sourceName;
        }
        cleanTitle = rawTitle.slice(0, dashIdx).trim();
      }
      const normKey = cleanTitle.toLowerCase().slice(0, 72);
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);

      const rawLink = linkMatch ? decodeXmlEntities(linkMatch[1]).trim() : '';
      items.push({
        title: cleanTitle,
        link: rawLink && isSafeHttpUrl(rawLink) ? rawLink : null,
        pubDate: pubMatch ? decodeXmlEntities(pubMatch[1]) : null,
        sourceName,
      });
    }
    return items;
  } catch {
    return [];
  }
}

function formatShortHeadlineDate(pubDate: string | null): string | null {
  if (!pubDate) return null;
  const parsed = new Date(pubDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function buildObservedHeadlineSentimentSeries(
  topics: Array<{
    title: string;
    category: string;
    sentiment: 'positive' | 'neutral' | 'negative';
    publishedAt: string | null;
  }>
) {
  const buckets = new Map<
    string,
    {
      label: string;
      pos: number;
      neu: number;
      neg: number;
      sampleCategory: string;
      sampleTitle: string;
    }
  >();

  for (const topic of topics) {
    if (!topic.publishedAt) continue;
    const parsed = new Date(topic.publishedAt);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = parsed.toISOString().slice(0, 10);
    const label = parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const entry = buckets.get(key) ?? {
      label,
      pos: 0,
      neu: 0,
      neg: 0,
      sampleCategory: topic.category,
      sampleTitle: topic.title,
    };
    if (topic.sentiment === 'positive') entry.pos += 1;
    else if (topic.sentiment === 'negative') entry.neg += 1;
    else entry.neu += 1;
    buckets.set(key, entry);
  }

  // Only emit a time-series chart when there are at least 2 distinct real publication dates.
  if (buckets.size < 2) return [];

  const sorted = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const maxDayCount = Math.max(1, ...sorted.map(([, b]) => b.pos + b.neu + b.neg));

  return sorted.map(([, b]) => {
    const total = Math.max(1, b.pos + b.neu + b.neg);
    const positive = Math.round((b.pos / total) * 100);
    const neutral = Math.round((b.neu / total) * 100);
    const negative = Math.max(0, 100 - positive - neutral);
    return {
      period: b.label,
      positive,
      neutral,
      negative,
      searchVolumeIndex: Math.round((total / maxDayCount) * 100),
      driverNote: `${b.sampleCategory}: ${b.sampleTitle.slice(0, 46)}`,
    };
  });
}

function buildTechTrendsFallback(params: {
  iso2: string;
  iso3: string;
  countryName: string;
  subregion: string;
  horizon: string;
  filteredNews: GoogleNewsRssItem[];
}) {
  const { iso2, iso3, countryName, subregion, horizon, filteredNews } = params;
  const topics = filteredNews.slice(0, 8).map((item) => {
    const category = classifyTechBusinessCategory(item.title);
    const scored = scoreBusinessHeadlineSentiment(item.title);
    const shortDate = formatShortHeadlineDate(item.pubDate);
    return {
      title: item.title,
      trafficLabel: shortDate ? `${item.sourceName} · ${shortDate}` : item.sourceName,
      category,
      sentiment: scored.sentiment,
      sentimentScore: scored.score,
      summary: `Published by ${item.sourceName}${shortDate ? ` on ${shortDate}` : ''} — categorized under ${category}.`,
      relatedQueries: [],
      sourceUrl: item.link,
      publishedAt: item.pubDate,
    };
  });

  const avgScore =
    topics.length > 0
      ? Math.round(topics.reduce((acc, t) => acc + t.sentimentScore, 0) / topics.length)
      : 0;
  const overallSentiment: 'positive' | 'neutral' | 'negative' =
    avgScore >= 14 ? 'positive' : avgScore <= -14 ? 'negative' : 'neutral';

  const sentimentSeries = buildObservedHeadlineSentimentSeries(topics);

  const uniqueSources: Array<{ title: string; uri: string }> = [];
  const seen = new Set<string>();
  for (const item of filteredNews.slice(0, 6)) {
    if (item.link && !seen.has(item.link)) {
      seen.add(item.link);
      uniqueSources.push({ title: item.sourceName, uri: item.link });
    }
  }

  return {
    iso2,
    iso3,
    countryName,
    horizon,
    overallSentiment,
    netSentimentScore: avgScore,
    takeaway:
      topics.length > 0
        ? `Analyzed ${topics.length} live tech, AI, and business headlines for ${countryName} (${horizon}), led by ${topics[0].category}.`
        : `No live tech, AI, or business headlines matched ${countryName} (${subregion || 'Global'}) in this window.`,
    topics,
    sentimentSeries,
    subregionHotspots: [],
    feedSource: `Google News RSS — Tech, AI & Business (${countryName})`,
    sources: uniqueSources,
    generatedAt: new Date().toISOString(),
  };
}

function clampNumber(val: unknown, min: number, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.max(min, Math.min(max, val));
}

// Bounded LRU server cache helper to prevent unbounded memory growth on long-running instances
function setBoundedCache<K, V>(map: Map<K, V>, key: K, value: V, maxEntries = 260): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

// Lightweight in-memory server cache for briefings (10 min TTL) and country metadata (12 hour TTL)
const briefingCache = new Map<
  string,
  { content: string; sources: Array<{ title: string; uri: string }>; generatedAt: string; ts: number }
>();
const BRIEFING_CACHE_TTL = 1000 * 60 * 10;

const countriesCache = new Map<string, { data: unknown[]; ts: number }>();
const COUNTRIES_CACHE_TTL = 1000 * 60 * 60 * 12;

const dossierCache = new Map<
  string,
  {
    data: {
      iso3: string;
      wikipedia: {
        title: string;
        description: string;
        extract: string;
        thumbnailUrl: string | null;
        pageUrl: string;
      } | null;
      weather: {
        temperatureC: number;
        humidityPct: number | null;
        windKmh: number | null;
        weatherCode: number | null;
        observedAt: string;
      } | null;
      fetchedAt: string;
    };
    ts: number;
  }
>();
const DOSSIER_CACHE_TTL = 1000 * 60 * 60 * 3; // 3 hours

interface WorldCountryRow {
  name?: { common?: string; official?: string };
  cca2?: string;
  cca3?: string;
  ccn3?: string;
  capital?: string[];
  region?: string;
  subregion?: string;
  currencies?: Record<string, { name?: string; symbol?: string }>;
  languages?: Record<string, string>;
  area?: number;
  latlng?: [number, number];
  borders?: string[];
  landlocked?: boolean;
  unMember?: boolean;
  idd?: { root?: string; suffixes?: string[] };
  demonyms?: { eng?: { m?: string; f?: string } };
}

async function fetchAuthoritativeCountries(scope: 'africa' | 'all'): Promise<unknown[]> {
  // 1. Authoritative mledoze/world-countries open dataset (upstream source of REST Countries)
  // Provides all 16 metadata fields (including latlng, borders, landlocked, unMember, idd, demonyms) in one request
  try {
    const cdnRes = await fetch('https://cdn.jsdelivr.net/npm/world-countries/countries.json', {
      signal: AbortSignal.timeout(7000),
    });
    if (cdnRes.ok) {
      const allCountries = (await cdnRes.json()) as WorldCountryRow[];
      if (Array.isArray(allCountries) && allCountries.length > 0) {
        const filtered =
          scope === 'africa'
            ? allCountries.filter((c) => c.region?.toLowerCase() === 'africa')
            : allCountries;

        return filtered.map((c) => {
          const lower2 = (c.cca2 || '').toLowerCase();
          return {
            name: c.name,
            cca2: c.cca2,
            cca3: c.cca3,
            ccn3: c.ccn3,
            flags: lower2
              ? {
                  svg: `https://flagcdn.com/${lower2}.svg`,
                  png: `https://flagcdn.com/w80/${lower2}.png`,
                  alt: `Flag of ${c.name?.common || c.cca3 || ''}`,
                }
              : undefined,
            capital: c.capital,
            region: c.region,
            subregion: c.subregion,
            currencies: c.currencies,
            languages: c.languages,
            area: c.area,
            latlng: c.latlng,
            borders: c.borders,
            landlocked: c.landlocked,
            unMember: c.unMember,
            idd: c.idd,
            demonyms: c.demonyms,
          };
        });
      }
    }
  } catch {
    // Fall through to REST Countries API v3.1
  }

  // 2. Fallback: REST Countries v3.1 (10-field cap per request)
  const fields = 'name,cca2,cca3,ccn3,flags,capital,subregion,currencies,languages,area';
  const restUrl =
    scope === 'africa'
      ? `https://restcountries.com/v3.1/region/africa?fields=${fields}`
      : `https://restcountries.com/v3.1/all?fields=${fields}`;

  const restRes = await fetch(restUrl, { signal: AbortSignal.timeout(6000) });
  if (!restRes.ok) {
    throw new Error(`Country metadata upstream error (${restRes.status})`);
  }
  const json = (await restRes.json()) as unknown;
  if (!Array.isArray(json) || json.length === 0) {
    throw new Error('Country metadata returned empty dataset');
  }
  return json;
}

async function fetchWikipediaSummary(
  countryName: string,
  officialName?: string
): Promise<{
  title: string;
  description: string;
  extract: string;
  thumbnailUrl: string | null;
  pageUrl: string;
} | null> {
  const candidates = [countryName, officialName].filter((s): s is string => Boolean(s && s.trim()));
  for (const candidate of candidates) {
    const slug = candidate.trim().replace(/\s+/g, '_');
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: {
          'User-Agent': 'TerraPulseAtlas/1.0 (https://terrapulse.atlas; open-data-client)',
          Accept: 'application/json',
        },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        type?: string;
        title?: string;
        description?: string;
        extract?: string;
        thumbnail?: { source?: string };
        originalimage?: { source?: string };
        content_urls?: { desktop?: { page?: string } };
      };
      if (!data.extract || data.type === 'disambiguation') continue;
      const thumbCandidate = data.thumbnail?.source || data.originalimage?.source || '';
      const thumbnailUrl = thumbCandidate && isSafeHttpUrl(thumbCandidate) ? thumbCandidate : null;
      const pageUrl =
        data.content_urls?.desktop?.page && isSafeHttpUrl(data.content_urls.desktop.page)
          ? data.content_urls.desktop.page
          : `https://en.wikipedia.org/wiki/${encodeURIComponent(slug)}`;
      return {
        title: data.title || candidate,
        description: data.description || '',
        extract: data.extract,
        thumbnailUrl,
        pageUrl,
      };
    } catch {
      // Try next candidate
    }
  }
  return null;
}

async function fetchOpenMeteoWeather(
  lat: number,
  lon: number
): Promise<{
  temperatureC: number;
  humidityPct: number | null;
  windKmh: number | null;
  windGustsKmh: number | null;
  precipitationMm: number | null;
  surfacePressureHpa: number | null;
  weatherCode: number | null;
  observedAt: string;
  forecastDays: Array<{
    date: string;
    weatherCode: number | null;
    tempMaxC: number | null;
    tempMinC: number | null;
    precipitationMm: number | null;
    windGustsMaxKmh: number | null;
  }>;
} | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,precipitation,surface_pressure,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&forecast_days=3&timezone=auto`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        wind_gusts_10m?: number;
        precipitation?: number;
        surface_pressure?: number;
        weather_code?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: Array<number | null>;
        temperature_2m_max?: Array<number | null>;
        temperature_2m_min?: Array<number | null>;
        precipitation_sum?: Array<number | null>;
        wind_gusts_10m_max?: Array<number | null>;
      };
    };
    const cur = data.current;
    if (!cur || typeof cur.temperature_2m !== 'number' || !Number.isFinite(cur.temperature_2m)) {
      return null;
    }

    const numOrNull = (val: unknown): number | null =>
      typeof val === 'number' && Number.isFinite(val) ? val : null;

    const forecastDays: Array<{
      date: string;
      weatherCode: number | null;
      tempMaxC: number | null;
      tempMinC: number | null;
      precipitationMm: number | null;
      windGustsMaxKmh: number | null;
    }> = [];

    if (Array.isArray(data.daily?.time)) {
      for (let i = 0; i < Math.min(3, data.daily.time.length); i++) {
        forecastDays.push({
          date: String(data.daily.time[i] || ''),
          weatherCode: numOrNull(data.daily.weather_code?.[i]),
          tempMaxC: numOrNull(data.daily.temperature_2m_max?.[i]),
          tempMinC: numOrNull(data.daily.temperature_2m_min?.[i]),
          precipitationMm: numOrNull(data.daily.precipitation_sum?.[i]),
          windGustsMaxKmh: numOrNull(data.daily.wind_gusts_10m_max?.[i]),
        });
      }
    }

    return {
      temperatureC: cur.temperature_2m,
      humidityPct: numOrNull(cur.relative_humidity_2m),
      windKmh: numOrNull(cur.wind_speed_10m),
      windGustsKmh: numOrNull(cur.wind_gusts_10m),
      precipitationMm: numOrNull(cur.precipitation),
      surfacePressureHpa: numOrNull(cur.surface_pressure),
      weatherCode: numOrNull(cur.weather_code),
      observedAt: cur.time || new Date().toISOString(),
      forecastDays,
    };
  } catch {
    return null;
  }
}

const WEATHER_DISRUPTIONS_TTL = 1000 * 60 * 3; // 3 minutes
let weatherDisruptionsCache: { data: unknown; ts: number } | null = null;

async function fetchLiveWeatherDisruptions() {
  const eonetUrl = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=65';
  const gdacsRssUrl = 'https://www.gdacs.org/xml/rss.xml';
  const usgsUrl =
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';

  const headers = {
    'User-Agent': 'LEFATSHE.WORLD/2.0 (open-intelligence-atlas)',
    Accept: 'application/json',
  };

  const [eonetRes, gdacsRes, usgsRes] = await Promise.allSettled([
    fetch(eonetUrl, { signal: AbortSignal.timeout(7000), headers }).then((r) =>
      r.ok ? (r.json() as Promise<RawEonetPayload>) : Promise.reject(new Error(`EONET ${r.status}`))
    ),
    fetch(gdacsRssUrl, {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': headers['User-Agent'],
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    }).then((r) =>
      r.ok ? r.text() : Promise.reject(new Error(`GDACS ${r.status}`))
    ),
    fetch(usgsUrl, { signal: AbortSignal.timeout(7000), headers }).then((r) =>
      r.ok ? (r.json() as Promise<RawUsgsPayload>) : Promise.reject(new Error(`USGS ${r.status}`))
    ),
  ]);

  const sourcesUsed: string[] = [];
  const combined = [];

  if (eonetRes.status === 'fulfilled') {
    const parsed = normalizeEonetEvents(eonetRes.value);
    if (parsed.length > 0) sourcesUsed.push('NASA EONET v3');
    combined.push(...parsed);
  }
  if (gdacsRes.status === 'fulfilled') {
    const parsed = normalizeGdacsRss(gdacsRes.value);
    if (parsed.length > 0) sourcesUsed.push('GDACS (UN / European Commission)');
    combined.push(...parsed);
  }
  if (usgsRes.status === 'fulfilled') {
    const parsed = normalizeUsgsEvents(usgsRes.value, 5.2);
    if (parsed.length > 0) sourcesUsed.push('USGS Earthquake Hazards');
    combined.push(...parsed);
  }

  const events = deduplicateDisruptions(filterFreshDisruptions(combined), 56);
  const countsByCategory = countDisruptionsByCategory(events);

  return {
    events,
    countsByCategory,
    sourcesUsed,
    fetchedAt: new Date().toISOString(),
  };
}

const OCEAN_TURMOIL_TTL = 1000 * 60 * 10; // 10 minutes
let oceanTurmoilCache: { data: unknown; ts: number } | null = null;

async function fetchLiveOceanTurmoil() {
  const now = new Date();
  const windowHours = 48;

  // 1. Live telemetry (NASA EONET + GDACS TC/TS/FL + USGS M5.2+ 48h ocean/coastal)
  const disruptionsPromise =
    weatherDisruptionsCache && Date.now() - weatherDisruptionsCache.ts < WEATHER_DISRUPTIONS_TTL
      ? Promise.resolve(
          weatherDisruptionsCache.data as {
            events: import('./src/types/atlas').WeatherDisruptionEvent[];
            sourcesUsed: string[];
          }
        )
      : fetchLiveWeatherDisruptions().then((d) => {
          weatherDisruptionsCache = { data: d, ts: Date.now() };
          return d;
        });

  // 2. Live 48h Google News RSS maritime headlines for verified news-informed turmoil & citations
  const rssPromise = fetchGoogleNewsRss(
    '(tsunami OR cyclone OR typhoon OR hurricane OR "storm surge" OR "high surf warning") when:2d',
    12
  );

  const [disruptionsRes, rssRes] = await Promise.allSettled([
    disruptionsPromise,
    rssPromise,
  ]);

  const telemetryDisruptions =
    disruptionsRes.status === 'fulfilled' ? disruptionsRes.value.events : [];
  const telemetryTurmoil = deriveOceanTurmoilFromDisruptions(
    telemetryDisruptions,
    windowHours,
    now.getTime()
  );

  const rssItems = rssRes.status === 'fulfilled' ? rssRes.value : [];
  const rssNewsEvents = extractOceanTurmoilFromRssItems(rssItems, now.getTime(), windowHours);

  const merged = mergeOceanTurmoilEvents(rssNewsEvents, telemetryTurmoil, 12);

  const sourcesUsed: string[] = [];
  if (rssItems.length > 0) {
    sourcesUsed.push('Google News Maritime Feed (48h)');
  }
  if (disruptionsRes.status === 'fulfilled') {
    for (const s of disruptionsRes.value.sourcesUsed) {
      if (!sourcesUsed.includes(s)) sourcesUsed.push(s);
    }
  }

  const allSources: Array<{ title: string; uri: string }> = [];
  const seenUris = new Set<string>();
  const addSource = (title: string, uri: string | null) => {
    if (!uri || !isSafeHttpUrl(uri) || seenUris.has(uri)) return;
    seenUris.add(uri);
    allSources.push({ title: title || 'Source', uri });
  };
  for (const ev of merged) addSource(ev.sourceName, ev.sourceUrl);
  for (const r of rssItems.slice(0, 5)) addSource(r.sourceName, r.link);

  const tsunamiCount = merged.filter((e) => e.kind === 'tsunami').length;
  const cycloneCount = merged.filter((e) => e.kind === 'cyclone').length;
  const fallbackBrief =
    merged.length === 0
      ? 'Global ocean basins show calm baseline shoreward wave contours with no major tsunami or cyclone alerts reported in the last 48 hours.'
      : `Tracking ${merged.length} active ocean disturbance${merged.length === 1 ? '' : 's'} over the last 48 hours${
          tsunamiCount > 0 ? ` (${tsunamiCount} tsunami watch)` : ''
        }${cycloneCount > 0 ? ` (${cycloneCount} tropical cyclone${cycloneCount === 1 ? '' : 's'})` : ''}.`;

  return {
    events: merged,
    briefSummary: fallbackBrief,
    windowHours,
    sources: allSources.slice(0, 12),
    sourcesUsed,
    fetchedAt: now.toISOString(),
  };
}

export async function createExpressApp(options?: {
  withFrontend?: boolean;
  httpServer?: http.Server;
}) {
  const withFrontend = options?.withFrontend !== false;
  const httpServer = options?.httpServer;
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.use((req, _res, next) => {
    const previewUrl = rewriteLinkPreviewUrl(req.url, req.headers['user-agent']);
    if (previewUrl) req.url = previewUrl;
    next();
  });

  app.use((req, res, next) => {
    if (req.method === 'POST' && AI_POST_PATHS.has(req.path)) {
      const ip = clientIpFromHeaders(req.headers, req.ip || 'unknown');
      const decision = aiPostRateLimiter.consume(ip);
      res.set('Cache-Control', 'private, no-store');
      res.set('X-RateLimit-Remaining', String(decision.remaining));
      if (!decision.ok) {
        res.set('Retry-After', String(decision.retryAfterSec));
        res.status(429).json({
          error:
            'Live briefings are temporarily rate-limited to keep public feeds responsive. World Bank statistics, search, and compare keep working. Try again shortly.',
          retryAfterSec: decision.retryAfterSec,
        });
        return;
      }
    }
    if (req.method === 'GET' && req.path.startsWith('/api/') && req.query.refresh !== '1') {
      const seconds = publicCacheSeconds(req.path);
      if (seconds > 0) {
        const originalJson = res.json.bind(res);
        res.json = (body) => {
          const hasPartialFailures =
            Boolean(body) &&
            typeof body === 'object' &&
            Array.isArray((body as { failedCodes?: unknown[] }).failedCodes) &&
            (body as { failedCodes: unknown[] }).failedCodes.length > 0;
          const explicitCache = String(res.getHeader('Cache-Control') || '');
          if (hasPartialFailures) {
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('CDN-Cache-Control', 'no-store');
            res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
          } else if (res.statusCode < 400 && !explicitCache.includes('no-store')) {
            const headers = publicCacheHeaders(seconds);
            for (const [name, value] of Object.entries(headers)) {
              res.setHeader(name, value);
            }
          }
          return originalJson(body);
        };
      }
    }
    next();
  });

  const overviewMetricsCache = {
    data: null as Awaited<ReturnType<typeof loadWorldBankOverviewFromUpstream>> | null,
    ts: 0,
    inflight: null as ReturnType<typeof loadWorldBankOverviewFromUpstream> | null,
  };
  const OVERVIEW_METRICS_TTL = 1000 * 60 * 30;

  app.get('/api/overview-metrics', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      if (
        !force &&
        overviewMetricsCache.data &&
        Date.now() - overviewMetricsCache.ts < OVERVIEW_METRICS_TTL
      ) {
        res.json(overviewMetricsCache.data);
        return;
      }
      if (!force && overviewMetricsCache.inflight) {
        res.json(await overviewMetricsCache.inflight);
        return;
      }
      const pending = loadWorldBankOverviewFromUpstream({ forceRefresh: force });
      if (!force) overviewMetricsCache.inflight = pending;
      let data: Awaited<ReturnType<typeof loadWorldBankOverviewFromUpstream>>;
      try {
        data = await pending;
      } finally {
        if (overviewMetricsCache.inflight === pending) {
          overviewMetricsCache.inflight = null;
        }
      }
      if (data.failedCodes.length === 0) {
        overviewMetricsCache.data = data;
        overviewMetricsCache.ts = Date.now();
      } else {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('CDN-Cache-Control', 'no-store');
        res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
      }
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load World Bank overview.';
      console.error('[LEFATSHE.WORLD /api/overview-metrics error]', err);
      res.status(502).json({ error: message });
    }
  });

  const industrySnapshotsCache = {
    data: null as Awaited<ReturnType<typeof loadWorldBankIndustrySnapshotsFromUpstream>> | null,
    ts: 0,
    inflight: null as ReturnType<typeof loadWorldBankIndustrySnapshotsFromUpstream> | null,
  };
  const INDUSTRY_SNAPSHOTS_TTL = 1000 * 60 * 30;

  app.get('/api/industry-leaderboard', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      if (
        !force &&
        industrySnapshotsCache.data &&
        Date.now() - industrySnapshotsCache.ts < INDUSTRY_SNAPSHOTS_TTL
      ) {
        res.json(industrySnapshotsCache.data);
        return;
      }
      if (!force && industrySnapshotsCache.inflight) {
        res.json(await industrySnapshotsCache.inflight);
        return;
      }
      const pending = loadWorldBankIndustrySnapshotsFromUpstream({ forceRefresh: force });
      if (!force) industrySnapshotsCache.inflight = pending;
      let data: Awaited<ReturnType<typeof loadWorldBankIndustrySnapshotsFromUpstream>>;
      try {
        data = await pending;
      } finally {
        if (industrySnapshotsCache.inflight === pending) {
          industrySnapshotsCache.inflight = null;
        }
      }
      if (data.failedCodes.length <= 4) {
        industrySnapshotsCache.data = data;
        industrySnapshotsCache.ts = Date.now();
      }
      if (data.failedCodes.length > 0) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('CDN-Cache-Control', 'no-store');
        res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
      }
      res.json(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load World Bank industry leaderboard.';
      console.error('[LEFATSHE.WORLD /api/industry-leaderboard error]', err);
      res.status(502).json({ error: message });
    }
  });

  // Pre-warm industry leaderboard cache quietly on persistent servers (skip Vercel serverless cold starts
  // so 38 industry queries never compete with /api/overview-metrics against World Bank's edge rate limits).
  if (!process.env.NODE_TEST_CONTEXT && !process.env.VERCEL) {
    setTimeout(() => {
      if (!industrySnapshotsCache.data && !industrySnapshotsCache.inflight) {
        const pending = loadWorldBankIndustrySnapshotsFromUpstream();
        industrySnapshotsCache.inflight = pending;
        pending
          .then((data) => {
            if (data.failedCodes.length <= 4) {
              industrySnapshotsCache.data = data;
              industrySnapshotsCache.ts = Date.now();
            }
          })
          .catch(() => {
            // Non-fatal background warm-up
          })
          .finally(() => {
            if (industrySnapshotsCache.inflight === pending) {
              industrySnapshotsCache.inflight = null;
            }
          });
      }
    }, 12_000).unref?.();
  }

  const countryIndicatorsCache = new Map<
    string,
    { data: Awaited<ReturnType<typeof loadCountryFullIndicatorsFromUpstream>>; ts: number }
  >();
  const countryIndicatorsInflight = new Map<
    string,
    ReturnType<typeof loadCountryFullIndicatorsFromUpstream>
  >();
  const COUNTRY_INDICATORS_TTL = 1000 * 60 * 60 * 6; // 6 hours

  app.get('/api/country-indicators/:iso3', async (req, res) => {
    const upper = sanitizeShortString(req.params.iso3, 16).toUpperCase();
    if (!/^[A-Z]{3}$/.test(upper)) {
      res.status(400).json({ error: 'Valid 3-letter ISO3 country code is required.' });
      return;
    }
    const force = req.query.refresh === '1';
    try {
      const cached = countryIndicatorsCache.get(upper);
      if (!force && cached && Date.now() - cached.ts < COUNTRY_INDICATORS_TTL) {
        res.json({ iso3: upper, indicators: cached.data });
        return;
      }
      const existingInflight = !force ? countryIndicatorsInflight.get(upper) : undefined;
      if (existingInflight) {
        const data = await existingInflight;
        res.json({ iso3: upper, indicators: data });
        return;
      }
      const pending = loadCountryFullIndicatorsFromUpstream(upper);
      if (!force) countryIndicatorsInflight.set(upper, pending);
      let indicators: Awaited<ReturnType<typeof loadCountryFullIndicatorsFromUpstream>>;
      try {
        indicators = await pending;
      } finally {
        if (countryIndicatorsInflight.get(upper) === pending) {
          countryIndicatorsInflight.delete(upper);
        }
      }
      setBoundedCache(countryIndicatorsCache, upper, { data: indicators, ts: Date.now() }, 220);
      res.json({ iso3: upper, indicators });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load country World Bank series.';
      console.error('[LEFATSHE.WORLD /api/country-indicators error]', err);
      res.status(502).json({ error: message });
    }
  });

  let publicPulseCache: { data: unknown; ts: number } | null = null;
  app.get('/api/public-pulse', async (_req, res) => {
    try {
      if (publicPulseCache && Date.now() - publicPulseCache.ts < 10 * 60 * 1000) {
        res.json(publicPulseCache.data);
        return;
      }
      const data = await buildPublicPulse();
      publicPulseCache = { data, ts: Date.now() };
      res.json(data);
    } catch (err) {
      console.error('[LEFATSHE.WORLD /api/public-pulse error]', err);
      res.status(502).json({ error: 'Unable to load the public snapshot.' });
    }
  });

  app.get('/api/og', (req, res) => {
    const country = escapeHtml(String(req.query.country || 'Africa').trim().slice(0, 40));
    const metric = escapeHtml(String(req.query.metric || 'GDP').trim().slice(0, 40));
    const region = escapeHtml(String(req.query.region || 'africa').trim().slice(0, 24));
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#070B14"/>
  <circle cx="920" cy="300" r="180" fill="#0891b2"/>
  <circle cx="860" cy="250" r="70" fill="#a5f3fc" opacity="0.85"/>
  <text x="72" y="250" fill="#67e8f9" font-family="sans-serif" font-size="28">LEFATSHE.WORLD</text>
  <text x="72" y="340" fill="#f8fafc" font-family="sans-serif" font-size="64">${country}</text>
  <text x="72" y="410" fill="#cbd5e1" font-family="sans-serif" font-size="32">${metric} · ${region}</text>
</svg>`;
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400');
    res.send(svg);
  });

  app.get('/api/preview', (req, res) => {
    const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = protoHeader === 'http' || protoHeader === 'https' ? protoHeader : IS_PROD ? 'https' : 'http';
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'lefatshe.world')
      .split(',')[0]
      .trim()
      .replace(/[^a-zA-Z0-9.:-]/g, '');
    const origin = `${proto}://${rawHost || 'lefatshe.world'}`;
    const atlasQueryKeys = [
      'country',
      'tab',
      'metric',
      'region',
      'projection',
      'sector',
      'horizon',
      'shipping',
      'air',
      'rail',
      'cables',
      'mapType',
      'theme',
      'kid',
      'panel',
      'cmp',
    ];
    const hasAtlasParams = atlasQueryKeys.some((key) => {
      const value = req.query[key];
      return typeof value === 'string' && value.trim() !== '';
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');

    if (!hasAtlasParams) {
      const landingUrl = escapeHtml(`${origin}/`);
      const title = 'LEFATSHE.WORLD — Interactive World Data Atlas';
      const description =
        'Explore economies, populations, trade routes, weather hazards, and local news on one interactive 2D & 3D world map.';
      const image = escapeHtml(`${origin}/og.png`);
      res.send(`<!doctype html><html><head>
<meta charset="utf-8"/>
<title>${title}</title>
<meta name="description" content="${description}"/>
<link rel="canonical" href="${landingUrl}"/>
<meta property="og:type" content="website"/>
<meta property="og:url" content="${landingUrl}"/>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${description}"/>
<meta property="og:image" content="${image}"/>
<meta property="og:image:type" content="image/png"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${title}"/>
<meta name="twitter:description" content="${description}"/>
<meta name="twitter:image" content="${image}"/>
</head><body><p><a href="/">Open LEFATSHE.WORLD</a></p></body></html>`);
      return;
    }

    const rawCountry = String(req.query.country || 'the atlas').trim().slice(0, 60);
    const rawMetric = String(req.query.metric || 'GDP').trim().slice(0, 40);
    const querySuffix = buildSafePreviewQueryString(
      req.query as Record<string, unknown>,
      atlasQueryKeys
    );
    const atlasPath = `/atlas${querySuffix}`;
    const canonicalUrl = `${origin}${atlasPath}`;
    const title = escapeHtml(`${rawCountry} · ${rawMetric} — LEFATSHE.WORLD`);
    const description = escapeHtml(
      `Open this ${rawMetric} view of ${rawCountry} on the Africa-first public atlas.`
    );
    const image = escapeHtml(`${origin}/og.png`);
    const safeCanonicalUrl = escapeHtml(canonicalUrl);
    const safeAtlasPath = escapeHtml(atlasPath);
    res.send(`<!doctype html><html><head>
<meta charset="utf-8"/>
<title>${title}</title>
<meta name="description" content="${description}"/>
<link rel="canonical" href="${safeCanonicalUrl}"/>
<meta property="og:type" content="website"/>
<meta property="og:url" content="${safeCanonicalUrl}"/>
<meta property="og:title" content="${title}"/>
<meta property="og:description" content="${description}"/>
<meta property="og:image" content="${image}"/>
<meta property="og:image:type" content="image/png"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${title}"/>
<meta name="twitter:description" content="${description}"/>
<meta name="twitter:image" content="${image}"/>
</head><body><p><a href="${safeAtlasPath}">Open the atlas</a></p></body></html>`);
  });

  app.get('/api/health', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      service: 'LEFATSHE.WORLD',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/countries/:scope', async (req, res) => {
    const rawScope = req.params.scope;
    const scope: 'africa' | 'all' = rawScope === 'all' ? 'all' : 'africa';
    const force = req.query.refresh === '1';

    try {
      const cached = countriesCache.get(scope);
      if (!force && cached && Date.now() - cached.ts < COUNTRIES_CACHE_TTL) {
        res.json(cached.data);
        return;
      }
      const data = await fetchAuthoritativeCountries(scope);
      countriesCache.set(scope, { data, ts: Date.now() });
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch country metadata.';
      console.error('[TerraPulse /api/countries error]', err);
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/weather-disruptions', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      if (
        !force &&
        weatherDisruptionsCache &&
        Date.now() - weatherDisruptionsCache.ts < WEATHER_DISRUPTIONS_TTL
      ) {
        res.json(weatherDisruptionsCache.data);
        return;
      }
      const data = await fetchLiveWeatherDisruptions();
      weatherDisruptionsCache = { data, ts: Date.now() };
      res.json(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to fetch global weather disruptions.';
      console.error('[LEFATSHE.WORLD /api/weather-disruptions error]', err);
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/ocean-turmoil', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      if (
        !force &&
        oceanTurmoilCache &&
        Date.now() - oceanTurmoilCache.ts < OCEAN_TURMOIL_TTL
      ) {
        res.json(oceanTurmoilCache.data);
        return;
      }
      const data = await fetchLiveOceanTurmoil();
      oceanTurmoilCache = { data, ts: Date.now() };
      res.json(data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to fetch 24–48h global ocean turmoil feed.';
      console.error('[LEFATSHE.WORLD /api/ocean-turmoil error]', err);
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/encyclopedia-reader', async (req, res) => {
    const countryName = sanitizeShortString(req.query.name, 100);
    const officialName = sanitizeShortString(req.query.officialName, 140);
    const iso3 = sanitizeShortString(req.query.iso3, 8).toUpperCase();
    const rawSource = sanitizeShortString(req.query.source, 32);
    const allowedSources = new Set([
      'grokipedia',
      'grokipedia-history',
      'wikipedia',
      'wikipedia-history',
      'wikivoyage',
      'worldbank-profile',
      'openalex-research',
      'wikidata-civic',
    ]);
    const source = (allowedSources.has(rawSource) ? rawSource : 'wikipedia') as
      | 'grokipedia'
      | 'grokipedia-history'
      | 'wikipedia'
      | 'wikipedia-history'
      | 'wikivoyage'
      | 'worldbank-profile'
      | 'openalex-research'
      | 'wikidata-civic';

    if (!countryName) {
      res.status(400).json({ error: 'Country name is required.' });
      return;
    }

    const wikiHeaders = {
      'User-Agent': 'LEFATSHE.WORLD/2.0 (open-intelligence-atlas)',
      Accept: 'application/json',
    };

    const slugCandidates = Array.from(
      new Set(
        [countryName, officialName]
          .filter(Boolean)
          .map((s) => s.trim().replace(/\s+/g, '_'))
      )
    );

    try {
      // 1. Wikivoyage — Regional, Cultural & Travel Field Guide
      if (source === 'wikivoyage') {
        for (const titleSlug of slugCandidates) {
          const apiUrl = `https://en.wikivoyage.org/w/api.php?action=query&titles=${encodeURIComponent(
            titleSlug
          )}&redirects=1&prop=extracts|info&inprop=url&explaintext=1&exsectionformat=wiki&format=json`;
          try {
            const wRes = await fetch(apiUrl, {
              signal: AbortSignal.timeout(7500),
              headers: wikiHeaders,
            });
            if (!wRes.ok) continue;
            const json = (await wRes.json()) as {
              query?: {
                pages?: Record<
                  string,
                  { missing?: string; title?: string; extract?: string; fullurl?: string }
                >;
              };
            };
            const pages = json.query?.pages ? Object.values(json.query.pages) : [];
            const page = pages.find((p) => !('missing' in p) && p.extract && p.extract.length > 80);
            if (!page || !page.extract) continue;

            const parsed = parseWikipediaExtract(page.extract);
            const canonicalUrl =
              page.fullurl && isSafeHttpUrl(page.fullurl)
                ? page.fullurl
                : `https://en.wikivoyage.org/wiki/${encodeURIComponent(titleSlug)}`;
            const mobileEmbedUrl = canonicalUrl.replace(
              'https://en.wikivoyage.org/wiki/',
              'https://en.m.wikivoyage.org/wiki/'
            );

            res.json({
              source,
              providerName: 'Wikivoyage',
              perspectiveLabel: 'Regional, Cultural & Field Guide',
              title: `${page.title || countryName} — Regional & Cultural Field Guide`,
              canonicalUrl,
              embeddableUrl: isSafeHttpUrl(mobileEmbedUrl) ? mobileEmbedUrl : canonicalUrl,
              leadParagraphs: parsed.leadParagraphs,
              sections: parsed.sections,
              historySectionId: parsed.historySectionId,
              wordCount: parsed.wordCount,
              fetchedAt: new Date().toISOString(),
            });
            return;
          } catch {
            // Try next slug
          }
        }
        res.status(404).json({
          error: `No Wikivoyage regional guide found for ${countryName}. Switch to another source above.`,
        });
        return;
      }

      // 2. World Bank Institutional & Development Profile
      if (source === 'worldbank-profile') {
        const lookupCode = /^[A-Z]{3}$/.test(iso3) ? iso3 : 'WLD';
        const wbUrl = `https://api.worldbank.org/v2/country/${encodeURIComponent(lookupCode)}?format=json`;
        const wbRes = await fetch(wbUrl, {
          signal: AbortSignal.timeout(7500),
          headers: wikiHeaders,
        });
        if (!wbRes.ok) {
          res.status(404).json({
            error: `World Bank institutional record unavailable for ${countryName}.`,
          });
          return;
        }
        const wbJson = (await wbRes.json()) as [unknown, RawWorldBankCountryEntry[]?];
        const entry = Array.isArray(wbJson) && Array.isArray(wbJson[1]) ? wbJson[1][0] : null;
        if (!entry) {
          res.status(404).json({
            error: `No World Bank sovereign profile found for ${countryName} (${lookupCode}).`,
          });
          return;
        }

        // Pull 4 crisp live multilateral headline indicators in parallel (best-effort)
        const indicatorSpecs: Array<{ code: string; label: string; unit: 'usd' | 'pct' | 'years' | 'pop' }> = [
          { code: 'NY.GDP.MKTP.CD', label: 'Gross Domestic Product (Current USD)', unit: 'usd' },
          { code: 'NY.GDP.PCAP.CD', label: 'GDP Per Capita (Current USD)', unit: 'usd' },
          { code: 'SP.DYN.LE00.IN', label: 'Life Expectancy at Birth', unit: 'years' },
          { code: 'IT.NET.USER.ZS', label: 'Internet Users (% of Population)', unit: 'pct' },
        ];
        const summaries = (
          await Promise.all(
            indicatorSpecs.map(async (spec) => {
              try {
                const iRes = await fetch(
                  `https://api.worldbank.org/v2/country/${encodeURIComponent(lookupCode)}/indicator/${spec.code}?format=json&mrnev=1`,
                  { signal: AbortSignal.timeout(5000), headers: wikiHeaders }
                );
                if (!iRes.ok) return null;
                const iJson = (await iRes.json()) as [unknown, Array<{ value?: number | null; date?: string }>];
                const pt = Array.isArray(iJson) && Array.isArray(iJson[1]) ? iJson[1].find((r) => typeof r.value === 'number') : null;
                if (!pt || typeof pt.value !== 'number') return null;
                let valueText = String(pt.value);
                if (spec.unit === 'usd') {
                  if (pt.value >= 1e12) valueText = `$${(pt.value / 1e12).toFixed(2)}T`;
                  else if (pt.value >= 1e9) valueText = `$${(pt.value / 1e9).toFixed(2)}B`;
                  else if (pt.value >= 1e6) valueText = `$${(pt.value / 1e6).toFixed(2)}M`;
                  else valueText = `$${Math.round(pt.value).toLocaleString()}`;
                } else if (spec.unit === 'pct') {
                  valueText = `${pt.value.toFixed(1)}%`;
                } else if (spec.unit === 'years') {
                  valueText = `${pt.value.toFixed(1)} years`;
                }
                return {
                  label: spec.label,
                  valueText,
                  year: pt.date ? Number(pt.date) || null : null,
                };
              } catch {
                return null;
              }
            })
          )
        ).filter((x): x is { label: string; valueText: string; year: number | null } => Boolean(x));

        const formatted = formatWorldBankProfileArticle(countryName, lookupCode, entry, summaries);
        res.json({
          source,
          providerName: 'World Bank Open Data',
          perspectiveLabel: 'Multilateral Institutional Record',
          title: formatted.title,
          canonicalUrl: formatted.canonicalUrl,
          embeddableUrl: null,
          leadParagraphs: formatted.leadParagraphs,
          sections: formatted.sections,
          historySectionId: formatted.historySectionId,
          wordCount: formatted.wordCount,
          fetchedAt: new Date().toISOString(),
        });
        return;
      }

      // 3. OpenAlex — Independent Peer-Reviewed Academic Research (country-titled studies first)
      if (source === 'openalex-research') {
        const cleanTitleFilter = countryName.replace(/[,|]/g, ' ').trim();
        const titleUrl = `https://api.openalex.org/works?filter=title.search:${encodeURIComponent(
          cleanTitleFilter
        )}&sort=cited_by_count:desc&per-page=8&mailto=atlas@lefatshe.world`;
        let works: RawOpenAlexWork[] = [];
        try {
          const oaRes = await fetch(titleUrl, {
            signal: AbortSignal.timeout(7500),
            headers: wikiHeaders,
          });
          if (oaRes.ok) {
            const oaJson = (await oaRes.json()) as { results?: RawOpenAlexWork[] };
            works = Array.isArray(oaJson.results) ? oaJson.results : [];
          }
        } catch {
          // Fall through to broader search
        }

        if (works.length < 3) {
          const fallbackUrl = `https://api.openalex.org/works?filter=title_and_abstract.search:${encodeURIComponent(
            cleanTitleFilter
          )}&sort=cited_by_count:desc&per-page=8&mailto=atlas@lefatshe.world`;
          const fbRes = await fetch(fallbackUrl, {
            signal: AbortSignal.timeout(7500),
            headers: wikiHeaders,
          });
          if (fbRes.ok) {
            const fbJson = (await fbRes.json()) as { results?: RawOpenAlexWork[] };
            const extra = Array.isArray(fbJson.results) ? fbJson.results : [];
            const seen = new Set(works.map((w) => w.id || w.display_name));
            for (const item of extra) {
              const k = item.id || item.display_name;
              if (k && !seen.has(k)) {
                works.push(item);
                seen.add(k);
              }
            }
          }
        }

        if (works.length === 0) {
          res.status(404).json({
            error: `No peer-reviewed academic publications were returned by OpenAlex for ${countryName}.`,
          });
          return;
        }
        const formatted = formatOpenAlexResearchArticle(countryName, works);
        res.json({
          source,
          providerName: 'OpenAlex Academic Index',
          perspectiveLabel: 'Peer-Reviewed Academic Scholarship',
          title: formatted.title,
          canonicalUrl: formatted.canonicalUrl,
          embeddableUrl: null,
          leadParagraphs: formatted.leadParagraphs,
          sections: formatted.sections,
          historySectionId: formatted.historySectionId,
          wordCount: formatted.wordCount,
          fetchedAt: new Date().toISOString(),
        });
        return;
      }

      // 4. Wikidata — Structured Civic Knowledge Graph
      if (source === 'wikidata-civic') {
        const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
          countryName
        )}&language=en&format=json&limit=5`;
        const searchRes = await fetch(searchUrl, {
          signal: AbortSignal.timeout(7000),
          headers: wikiHeaders,
        });
        if (!searchRes.ok) {
          res.status(502).json({ error: `Wikidata lookup failed for ${countryName}.` });
          return;
        }
        const searchJson = (await searchRes.json()) as {
          search?: Array<{ id?: string; description?: string; label?: string }>;
        };
        const candidates = Array.isArray(searchJson.search) ? searchJson.search : [];
        const picked =
          candidates.find((c) => /country|sovereign|state|republic|kingdom|nation/i.test(c.description || '')) ??
          candidates[0];
        if (!picked?.id) {
          res.status(404).json({ error: `No Wikidata entity found for ${countryName}.` });
          return;
        }

        const entityUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          picked.id
        )}&props=labels|descriptions|aliases|sitelinks|claims&format=json`;
        const entityRes = await fetch(entityUrl, {
          signal: AbortSignal.timeout(7500),
          headers: wikiHeaders,
        });
        if (!entityRes.ok) {
          res.status(502).json({ error: `Unable to load Wikidata record ${picked.id}.` });
          return;
        }
        const entityJson = (await entityRes.json()) as {
          entities?: Record<string, RawWikidataEntity>;
        };
        const entity = entityJson.entities?.[picked.id];
        if (!entity) {
          res.status(404).json({ error: `Wikidata entity ${picked.id} returned empty payload.` });
          return;
        }

        const formatted = formatWikidataCivicArticle(countryName, entity);
        res.json({
          source,
          providerName: 'Wikidata Knowledge Graph',
          perspectiveLabel: 'Structured Open Civic Registry',
          title: formatted.title,
          canonicalUrl: formatted.canonicalUrl,
          embeddableUrl: null,
          leadParagraphs: formatted.leadParagraphs,
          sections: formatted.sections,
          historySectionId: formatted.historySectionId,
          wordCount: formatted.wordCount,
          fetchedAt: new Date().toISOString(),
        });
        return;
      }

      if (source === 'grokipedia' || source === 'grokipedia-history') {
        for (const slug of slugCandidates) {
          const url = `https://grokipedia.com/page/${encodeURIComponent(slug)}`;
          try {
            const gRes = await fetch(url, {
              signal: AbortSignal.timeout(8500),
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (compatible; LEFATSHE.WORLD/2.0; +https://lefatshe.world)',
                Accept: 'text/html,application/xhtml+xml',
              },
            });
            if (!gRes.ok) continue;
            const html = await gRes.text();
            const parsed = parseGrokipediaHtml(html);
            if (parsed.leadParagraphs.length > 0 || parsed.sections.length > 0) {
              res.json({
                source,
                providerName: 'Grokipedia',
                perspectiveLabel:
                  source === 'grokipedia-history' ? 'Historical Synthesis' : 'AI-Curated Encyclopedia',
                title: parsed.title || countryName,
                canonicalUrl: url,
                embeddableUrl: null, // Grokipedia enforces frame-ancestors 'none'
                leadParagraphs: parsed.leadParagraphs,
                sections: parsed.sections,
                historySectionId: parsed.historySectionId,
                wordCount: parsed.wordCount,
                fetchedAt: new Date().toISOString(),
              });
              return;
            }
          } catch {
            // Try next slug candidate
          }
        }
        res.status(404).json({
          error: `No Grokipedia article found for ${countryName}. Switch to OpenAlex Research, Wikivoyage, World Bank Profile, or Wikipedia inside this window.`,
        });
        return;
      }

      // Wikipedia Overview or Wikipedia History Deep Dive
      const titleCandidates =
        source === 'wikipedia-history'
          ? [
              `History_of_${countryName.trim().replace(/\s+/g, '_')}`,
              `History_of_the_${countryName.trim().replace(/\s+/g, '_')}`,
              ...slugCandidates,
            ]
          : slugCandidates;

      for (const titleSlug of titleCandidates) {
        const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
          titleSlug
        )}&redirects=1&prop=extracts|info&inprop=url&explaintext=1&exsectionformat=wiki&format=json`;
        try {
          const wRes = await fetch(apiUrl, {
            signal: AbortSignal.timeout(7500),
            headers: wikiHeaders,
          });
          if (!wRes.ok) continue;
          const json = (await wRes.json()) as {
            query?: {
              pages?: Record<
                string,
                {
                  missing?: string;
                  title?: string;
                  extract?: string;
                  fullurl?: string;
                }
              >;
            };
          };
          const pages = json.query?.pages ? Object.values(json.query.pages) : [];
          const page = pages.find((p) => !('missing' in p) && p.extract && p.extract.length > 80);
          if (!page || !page.extract) continue;

          const parsed = parseWikipediaExtract(page.extract);
          const canonicalUrl =
            page.fullurl && isSafeHttpUrl(page.fullurl)
              ? page.fullurl
              : `https://en.wikipedia.org/wiki/${encodeURIComponent(titleSlug)}`;
          const mobileEmbedUrl = canonicalUrl.replace(
            'https://en.wikipedia.org/wiki/',
            'https://en.m.wikipedia.org/wiki/'
          );

          res.json({
            source,
            providerName: 'Wikipedia',
            perspectiveLabel:
              source === 'wikipedia-history' ? 'Collaborative History Archive' : 'Collaborative Encyclopedia',
            title: page.title || countryName,
            canonicalUrl,
            embeddableUrl: isSafeHttpUrl(mobileEmbedUrl) ? mobileEmbedUrl : canonicalUrl,
            leadParagraphs: parsed.leadParagraphs,
            sections: parsed.sections,
            historySectionId: parsed.historySectionId,
            wordCount: parsed.wordCount,
            fetchedAt: new Date().toISOString(),
          });
          return;
        } catch {
          // Try next title candidate
        }
      }

      res.status(404).json({ error: `Unable to load Wikipedia article for ${countryName}.` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch source dossier.';
      console.error('[LEFATSHE.WORLD /api/encyclopedia-reader error]', err);
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/country-dossier/:iso3', async (req, res) => {
    const iso3 = sanitizeShortString(req.params.iso3, 16).toUpperCase();
    const countryName = sanitizeShortString(req.query.name, 100);
    const officialName = sanitizeShortString(req.query.officialName, 140);
    const rawLat = typeof req.query.lat === 'string' ? req.query.lat.trim() : '';
    const rawLon = typeof req.query.lon === 'string' ? req.query.lon.trim() : '';
    const lat = rawLat !== '' ? Number(rawLat) : NaN;
    const lon = rawLon !== '' ? Number(rawLon) : NaN;
    const hasCoords =
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180;
    const force = req.query.refresh === '1';

    if (!/^[A-Z]{2,3}$/.test(iso3) || !countryName) {
      res.status(400).json({ error: 'Valid iso3 and country name are required.' });
      return;
    }

    const cacheKey = hasCoords
      ? `${iso3}:${lat.toFixed(1)},${lon.toFixed(1)}`
      : `${iso3}:no-weather`;
    const cached = dossierCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.ts < DOSSIER_CACHE_TTL) {
      res.json(cached.data);
      return;
    }

    const [wikiRes, weatherRes] = await Promise.allSettled([
      fetchWikipediaSummary(countryName, officialName || undefined),
      hasCoords ? fetchOpenMeteoWeather(lat, lon) : Promise.resolve(null),
    ]);

    const payload = {
      iso3,
      wikipedia: wikiRes.status === 'fulfilled' ? wikiRes.value : null,
      weather: weatherRes.status === 'fulfilled' ? weatherRes.value : null,
      fetchedAt: new Date().toISOString(),
    };

    dossierCache.delete(cacheKey);
    setBoundedCache(dossierCache, cacheKey, { data: payload, ts: Date.now() }, 260);
    res.json(payload);
  });

  app.post('/api/briefing', async (req, res) => {
    try {
      const body = (req.body ?? {}) as BriefingRequestBody;
      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const capital = sanitizeShortString(body.capital, 80);
      const gdpDisplay = sanitizeShortString(body.gdpDisplay, 60);
      const populationDisplay = sanitizeShortString(body.populationDisplay, 60);
      const gdpGrowthDisplay = sanitizeShortString(body.gdpGrowthDisplay, 60);

      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3)) {
        res.status(400).json({ error: 'Valid countryName and ISO3 code are required.' });
        return;
      }

      const cached = briefingCache.get(iso3);
      if (cached && Date.now() - cached.ts < BRIEFING_CACHE_TTL) {
        res.json({
          iso3,
          countryName,
          content: cached.content,
          sources: cached.sources,
          generatedAt: cached.generatedAt,
        });
        return;
      }

      const published = await buildCountryBriefing({ iso3, countryName, subregion, capital });
      setBoundedCache(briefingCache, iso3, {
        content: published.content,
        sources: published.sources,
        generatedAt: published.generatedAt,
        ts: Date.now(),
      }, 220);
      res.json(published);
      return;

    } catch (err) {
      console.error('[TerraPulse /api/briefing error]', err);
      res.status(502).json({
        error: 'Unable to complete the live public briefing right now. Please try again.',
      });
    }
  });

  const SECTOR_DEFINITIONS: Record<
    string,
    { label: string; focusInstructions: string }
  > = {
    all: {
      label: 'All Major Sectors',
      focusInstructions:
        'Provide a comprehensive, up-to-date sector-by-sector performance assessment covering: (1) Manufacturing & Industrial Output, (2) Electric Vehicles & Internal Combustion / Automotive Market, (3) Energy, Renewables & Mining, (4) Agriculture & Agribusiness, and (5) Technology, Fintech & Services/Logistics. Cite latest reported growth rates, output figures, or market momentum where available.',
    },
    ev: {
      label: 'Electric Vehicles & Clean Mobility',
      focusInstructions:
        'Focus specifically on the Electric Vehicle (EV) and clean mobility industry: latest EV sales/registrations or fleet share (passenger EVs, e-buses, electric 2- and 3-wheelers), local EV/battery assembly or mineral-to-battery initiatives, public charging infrastructure buildout, tariff/tax incentives or national e-mobility policies, key domestic and international players, and current barriers (grid reliability, financing, upfront cost).',
    },
    ice: {
      label: 'Internal Combustion & Automotive',
      focusInstructions:
        'Focus specifically on the Internal Combustion Engine (ICE) and broader automotive sector: latest new and used vehicle sales/import volumes, local CKD/SKD assembly plants and major OEM operations (e.g., Toyota, VW, Renault, Stellantis, Ford, Hyundai, Chinese OEMs), automotive component supply chains, fuel quality/emissions regulations, and how the ICE market is currently performing amid FX, interest rates, and early EV transition pressures.',
    },
    manufacturing: {
      label: 'Manufacturing & Industrialization',
      focusInstructions:
        'Focus specifically on the Manufacturing sector: latest manufacturing GDP growth / PMI / industrial production trends, key sub-sectors (food & beverage, textiles/apparel, cement & construction materials, steel/metals, chemicals, pharmaceuticals, automotive/electronics), Special Economic Zones (SEZs) and industrial parks, export competitiveness, and key operational headwinds (power costs, logistics, FX).',
    },
    energy: {
      label: 'Energy, Renewables & Mining',
      focusInstructions:
        'Focus specifically on Energy, Power Generation, Renewables, Oil/Gas, and Mining: latest installed power capacity and grid stability, utility-scale solar/wind/hydro/geothermal additions, oil & gas production/refining developments, critical minerals & mining output (lithium, copper, cobalt, gold, platinum, bauxite, etc.), and major 2025–2026 investment projects.',
    },
    agriculture: {
      label: 'Agriculture & Agribusiness',
      focusInstructions:
        'Focus specifically on Agriculture, Forestry, Fisheries, and Agribusiness: latest harvest and agricultural GDP performance, top staple and export crops, domestic value-added agro-processing initiatives, food inflation & trade balance dynamics, and climate/irrigation resilience.',
    },
    tech: {
      label: 'Technology, AI & Telecoms',
      focusInstructions:
        'Focus specifically on Technology, AI, Fintech, and Telecommunications: AI adoption, mobile money and digital payment transaction growth, 4G/5G broadband expansion, data center and submarine cable investments, startup venture funding climate, and digital public infrastructure.',
    },
    healthcare: {
      label: 'Healthcare & Life Sciences',
      focusInstructions:
        'Focus specifically on Healthcare & Life Sciences: public and private hospital capacity, clinical workforce trends (doctors, nurses, community health workers), pharmaceutical manufacturing & vaccine supply chains, health expenditure as % of GDP, telemedicine/AI diagnostics adoption, and national health insurance initiatives.',
    },
    finance: {
      label: 'Finance, Banking & Insurance',
      focusInstructions:
        'Focus specifically on Finance, Banking, Capital Markets & Insurance: commercial bank asset growth and profitability, central bank policy rates, financial inclusion and mobile banking penetration, insurance coverage, sovereign/corporate bond markets, and AI/fraud-detection modernization.',
    },
    services: {
      label: 'Services, Trade & Logistics',
      focusInstructions:
        'Focus specifically on Services, Trade, Transport, and Logistics: port/rail/aviation freight throughput and major trade corridors, BPO/ICT service exports, wholesale/retail commerce, and supply-chain modernization.',
    },
    mining: {
      label: 'Mining & Critical Minerals',
      focusInstructions:
        'Focus specifically on Mining & Critical Minerals: latest production volumes and export earnings for lithium, copper, cobalt, gold, iron ore, platinum, nickel, rare earths, and bauxite; local beneficiation/refining policies; major mining operators and ESG/royalty frameworks.',
    },
    tourism: {
      label: 'Tourism, Hospitality & Aviation',
      focusInstructions:
        'Focus specifically on Tourism, Hospitality & Aviation: latest international visitor arrivals, tourism receipts (% of GDP), flagship airline and airport capacity expansions, eco-tourism/heritage destinations, and hotel investment pipelines.',
    },
    education: {
      label: 'Education, EdTech & Research',
      focusInstructions:
        'Focus specifically on Education, EdTech & R&D: university and TVET/vocational training capacity, STEM graduate pipelines, digital learning and AI tutoring adoption, public/private R&D expenditure, and workforce upskilling programs.',
    },
    construction: {
      label: 'Construction, Real Estate & Infrastructure',
      focusInstructions:
        'Focus specifically on Construction, Real Estate & Infrastructure: major highway, rail, bridge, port, water, and urban housing pipelines, cement and steel demand, smart-city developments, and PPP/infrastructure financing.',
    },
    creative: {
      label: 'Creative Economy, Media & Gaming',
      focusInstructions:
        'Focus specifically on Creative Industries, Digital Media, Music, Film & Gaming: streaming and digital content exports, local studio and gaming ecosystems, creator-economy monetization, IP licensing, and cultural export momentum.',
    },
    aerospace: {
      label: 'Aerospace, Space Tech & Defense',
      focusInstructions:
        'Focus specifically on Aerospace, Space Tech & Defense: satellite communications and Earth-observation programs, drone logistics/agritech UAVs, MRO aviation engineering hubs, and sovereign aerospace/defense manufacturing.',
    },
  };

  const sectorCache = new Map<
    string,
    {
      sectorLabel: string;
      content: string;
      sources: Array<{ title: string; uri: string }>;
      generatedAt: string;
      ts: number;
    }
  >();

  app.post('/api/sector-deep-dive', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        sectorId?: unknown;
        subSectorId?: unknown;
        subSectorLabel?: unknown;
        searchKeywords?: unknown;
        worldBankContext?: unknown;
        forceRefresh?: unknown;
      };

      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const sectorId = sanitizeShortString(body.sectorId, 32).toLowerCase();
      const subSectorId = sanitizeShortString(body.subSectorId, 48);
      const subSectorLabel = sanitizeShortString(body.subSectorLabel, 80);
      const searchKeywords = sanitizeShortString(body.searchKeywords, 180);
      const worldBankContext = sanitizeShortString(body.worldBankContext, 650);
      const forceRefresh = body.forceRefresh === true;

      const sectorDef = SECTOR_DEFINITIONS[sectorId];
      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3) || !sectorDef) {
        res.status(400).json({ error: 'Valid countryName, ISO3 code, and sectorId are required.' });
        return;
      }

      const cacheKey = `${iso3}:${sectorId}:${subSectorId || 'all'}`;
      const cached = sectorCache.get(cacheKey);
      if (!forceRefresh && cached && Date.now() - cached.ts < BRIEFING_CACHE_TTL) {
        res.json({
          iso3,
          countryName,
          sectorId,
          sectorLabel: cached.sectorLabel,
          content: cached.content,
          sources: cached.sources,
          generatedAt: cached.generatedAt,
        });
        return;
      }

      const publishedSector = await buildSectorBriefing({
        iso3,
        countryName,
        sectorLabel: sectorDef.label,
        sectorId,
        subSectorId: subSectorId || undefined,
        subSectorLabel: subSectorLabel || undefined,
        searchKeywords: searchKeywords || undefined,
        worldBankContext,
      });
      const sectorPayload = {
        iso3,
        countryName,
        sectorId,
        sectorLabel: sectorDef.label,
        content: publishedSector.content,
        sources: publishedSector.sources,
        generatedAt: publishedSector.generatedAt,
      };
      setBoundedCache(sectorCache, cacheKey, { ...sectorPayload, ts: Date.now() }, 300);
      res.json(sectorPayload);
      return;

    } catch (err) {
      console.error('[TerraPulse /api/sector-deep-dive error]', err);
      res.status(502).json({
        error: 'Unable to complete the live sector deep-dive right now. Please try again.',
      });
    }
  });

  const aiIntelCache = new Map<string, { data: unknown; ts: number }>();
  const AI_INTEL_TTL = 1000 * 60 * 60 * 3; // 3 hours

  app.post('/api/ai-intelligence', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        internetPct?: unknown;
        gdpPerCapita?: unknown;
        forceRefresh?: unknown;
        baseline?: {
          readinessIndex?: number;
          populationAdoptionPct?: number;
          enterpriseAdoptionPct?: number;
          yoyGrowthPct?: number;
          year?: number;
          source?: string;
        } | null;
      };

      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const forceRefresh = body.forceRefresh === true;

      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3)) {
        res.status(400).json({ error: 'Valid countryName and ISO3 code are required.' });
        return;
      }

      const cached = aiIntelCache.get(iso3);
      if (!forceRefresh && cached && Date.now() - cached.ts < AI_INTEL_TTL) {
        res.json(cached.data);
        return;
      }

      const base = body.baseline && typeof body.baseline === 'object' ? body.baseline : null;
      const publishedAi = await buildPublicAiIntelligence({
        iso3,
        countryName,
        subregion,
        internetPct: typeof body.internetPct === 'number' ? body.internetPct : null,
        baseline: base,
      });
      setBoundedCache(aiIntelCache, iso3, { data: publishedAi, ts: Date.now() }, 260);
      res.json(publishedAi);
      return;

    } catch (err) {
      console.error('[TerraPulse /api/ai-intelligence error]', err);
      const body = (req.body ?? {}) as {
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        internetPct?: unknown;
        baseline?: {
          readinessIndex?: number;
          year?: number;
          source?: string;
        } | null;
      };
      const base = body.baseline ?? null;
      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const internetPct = typeof body.internetPct === 'number' && Number.isFinite(body.internetPct) ? body.internetPct : null;
      if (base && countryName && iso3) {
        const fallbackPayload = {
          iso3,
          countryName,
          populationPenetrationPct: null,
          enterprisePenetrationPct: null,
          activeUsageMomPct: null,
          activeUsageYoyPct: null,
          readinessIndex: typeof base.readinessIndex === 'number' ? base.readinessIndex : null,
          infrastructureScore: internetPct,
          infrastructureNote:
            internetPct !== null
              ? 'Individuals using the Internet (% of population), World Bank / UN ITU (IT.NET.USER.ZS).'
              : null,
          mixPublished: false,
          categoryMix: { consumerPct: 0, enterprisePct: 0, developerPct: 0 },
          regionalHubs: [],
          topUseCases: [],
          policyHighlights: `${countryName} is benchmarked in the ${
            (base.source || 'Oxford Insights Government AI Readiness Index 2024').includes(
              String(base.year || 2024)
            )
              ? base.source || 'Oxford Insights Government AI Readiness Index 2024'
              : `${base.source || 'Oxford Insights Government AI Readiness Index'} (${base.year || 2024})`
          }.`,
          takeaway:
            typeof base.readinessIndex === 'number'
              ? `${countryName} scores ${base.readinessIndex.toFixed(1)}/100 on the Oxford Insights Government AI Readiness Index (${base.year || 2024}).`
              : `${countryName} benchmark data is currently unavailable.`,
          dataYear: String(base.year || 2024),
          sources: [
            {
              title: base.source || 'Oxford Insights Government AI Readiness Index 2024',
              uri: 'https://oxfordinsights.com/ai-readiness/ai-readiness-index/',
            },
          ],
          generatedAt: new Date().toISOString(),
        };
        res.json(fallbackPayload);
        return;
      }
      res.status(502).json({ error: 'Unable to fetch live AI adoption intelligence right now.' });
    }
  });

  const trendsCache = new Map<string, { data: unknown; ts: number }>();
  const TRENDS_TTL = 1000 * 60 * 15;
  const ALLOWED_HORIZONS = new Set(['24h', '7d', '30d', '1y', '5y']);

  app.post('/api/trends-sentiment', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        iso2?: unknown;
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        horizon?: unknown;
        forceRefresh?: unknown;
      };

      const iso2 = sanitizeShortString(body.iso2, 4).toUpperCase();
      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const rawHorizon = sanitizeShortString(body.horizon, 8).toLowerCase();
      const horizon = ALLOWED_HORIZONS.has(rawHorizon) ? rawHorizon : '30d';
      const forceRefresh = body.forceRefresh === true;

      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3)) {
        res.status(400).json({ error: 'Valid countryName and ISO3 code are required.' });
        return;
      }

      const cacheKey = `tech_v2:${iso3}:${horizon}`;
      const cached = trendsCache.get(cacheKey);
      if (!forceRefresh && cached && Date.now() - cached.ts < TRENDS_TTL) {
        res.json(cached.data);
        return;
      }

      // 1. Live Tech, AI, Industry & Business Opportunities RSS (zero gossip/sports)
      const techQuery = `"${countryName}" (AI OR "artificial intelligence" OR technology OR startup OR fintech OR semiconductor OR manufacturing OR "renewable energy" OR infrastructure OR investment OR "business opportunity") -celebrity -gossip -football -soccer -cricket -wedding -scandal`;
      const rawNews = await fetchGoogleNewsRss(techQuery, 16);
      const filteredNews = rawNews.filter((item) => !NOISE_HEADLINE_REGEX.test(item.title));

      const fallbackPayload = buildTechTrendsFallback({
        iso2,
        iso3,
        countryName,
        subregion,
        horizon,
        filteredNews,
      });

      setBoundedCache(trendsCache, cacheKey, { data: fallbackPayload, ts: Date.now() }, 300);
      res.json(fallbackPayload);
      return;

    } catch (err) {
      console.error('[TerraPulse /api/trends-sentiment error]', err);
      const body = (req.body ?? {}) as {
        iso2?: unknown;
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        horizon?: unknown;
      };
      const iso2 = sanitizeShortString(body.iso2, 4).toUpperCase();
      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const rawHorizon = sanitizeShortString(body.horizon, 8).toLowerCase();
      const horizon = ALLOWED_HORIZONS.has(rawHorizon) ? rawHorizon : '30d';

      if (countryName && /^[A-Z]{2,3}$/.test(iso3)) {
        const techQuery = `"${countryName}" (AI OR "artificial intelligence" OR technology OR startup OR fintech OR manufacturing OR "renewable energy" OR investment OR infrastructure) -celebrity -gossip -football -soccer -cricket`;
        const rawNews = await fetchGoogleNewsRss(techQuery, 14);
        const filteredNews = rawNews.filter((item) => !NOISE_HEADLINE_REGEX.test(item.title));
        const fallbackPayload = buildTechTrendsFallback({
          iso2,
          iso3,
          countryName,
          subregion,
          horizon,
          filteredNews,
        });
        res.json(fallbackPayload);
        return;
      }

      res.status(502).json({ error: 'Unable to fetch live tech & business trends right now.' });
    }
  });

  // Live Human-Interest Dispatches (UN OCHA ReliefWeb v1 + Google News Human-Interest RSS — Zero API key needed)
  const humanInterestCache = new Map<string, { data: unknown; ts: number }>();
  const HUMAN_INTEREST_TTL = 1000 * 60 * 15;

  function classifyHumanInterestCategory(text: string):
    | 'Humanitarian & Relief'
    | 'Climate & Nature'
    | 'Culture & Heritage'
    | 'Health & Youth'
    | 'Civic & Society' {
    const lower = text.toLowerCase();
    if (
      /\b(humanitarian|refugee|relief|flood|drought|famine|emergency|displacement|unhcr|unicef|ocha|food security|aid)\b/.test(
        lower
      )
    ) {
      return 'Humanitarian & Relief';
    }
    if (
      /\b(climate|wildlife|conservation|forest|ocean|coral|biodiversity|national park|glacier|clean water|ecosystem|deforestation)\b/.test(
        lower
      )
    ) {
      return 'Climate & Nature';
    }
    if (
      /\b(heritage|unesco|museum|festival|language|indigenous|cuisine|art|architecture|archaeology|tradition|culture)\b/.test(
        lower
      )
    ) {
      return 'Culture & Heritage';
    }
    if (
      /\b(health|hospital|vaccine|maternal|school|student|literacy|youth|nutrition|sanitation|medicine|who)\b/.test(
        lower
      )
    ) {
      return 'Health & Youth';
    }
    return 'Civic & Society';
  }

  async function fetchReliefWebReports(iso3: string) {
    if (!/^[A-Z]{3}$/.test(iso3)) return [];
    const url = `https://api.reliefweb.int/v1/reports?appname=terrapulse-atlas&limit=6&preset=latest&query[value]=country.iso3:${encodeURIComponent(
      iso3
    )}&fields[include][]=title&fields[include][]=url&fields[include][]=date.created&fields[include][]=source.shortname&fields[include][]=theme.name`;
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        data?: Array<{
          id?: string;
          fields?: {
            title?: string;
            url?: string;
            date?: { created?: string };
            source?: Array<{ shortname?: string }>;
            theme?: Array<{ name?: string }>;
          };
        }>;
      };
      const rows = Array.isArray(json.data) ? json.data : [];
      return rows
        .map((row) => {
          const title = row.fields?.title?.trim() ?? '';
          const link = row.fields?.url?.trim() ?? '';
          if (!title) return null;
          const themeNames = (row.fields?.theme ?? [])
            .map((t) => t.name)
            .filter(Boolean)
            .join(' ');
          return {
            id: `rw-${row.id ?? Math.random().toString(36).slice(2)}`,
            title,
            category: classifyHumanInterestCategory(`${title} ${themeNames}`),
            source: row.fields?.source?.[0]?.shortname || 'UN OCHA ReliefWeb',
            publishedAt: row.fields?.date?.created ?? null,
            url: link && isSafeHttpUrl(link) ? link : null,
            summary: themeNames
              ? `UN OCHA ReliefWeb briefing covering ${themeNames}.`
              : 'Live humanitarian and social resilience report published on UN OCHA ReliefWeb.',
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    } catch {
      return [];
    }
  }

  app.post('/api/human-interest', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        iso3?: unknown;
        countryName?: unknown;
        forceRefresh?: unknown;
      };
      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const forceRefresh = body.forceRefresh === true;

      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3)) {
        res.status(400).json({ error: 'Valid countryName and ISO3 code are required.' });
        return;
      }

      const cached = humanInterestCache.get(iso3);
      if (!forceRefresh && cached && Date.now() - cached.ts < HUMAN_INTEREST_TTL) {
        res.json(cached.data);
        return;
      }

      const humanQuery = `"${countryName}" (culture OR heritage OR UNESCO OR climate OR conservation OR education OR healthcare OR community OR humanitarian OR "clean water") -football -soccer -cricket -gossip -celebrity`;

      const [rwResult, rssResult] = await Promise.allSettled([
        fetchReliefWebReports(iso3),
        fetchGoogleNewsRss(humanQuery, 10),
      ]);

      const rwStories = rwResult.status === 'fulfilled' ? rwResult.value : [];
      const rssItems = rssResult.status === 'fulfilled' ? rssResult.value : [];

      const rssStories = rssItems
        .filter((item) => !NOISE_HEADLINE_REGEX.test(item.title))
        .map((item, idx) => ({
          id: `hi-rss-${idx}`,
          title: item.title,
          category: classifyHumanInterestCategory(item.title),
          source: item.sourceName,
          publishedAt: item.pubDate,
          url: item.link,
          summary: `Community, cultural, and human-wellbeing coverage reported by ${item.sourceName}.`,
        }));

      const seenTitles = new Set<string>();
      const combined = [...rwStories, ...rssStories]
        .filter((s) => {
          const key = s.title.toLowerCase().slice(0, 68);
          if (seenTitles.has(key)) return false;
          seenTitles.add(key);
          return true;
        })
        .slice(0, 10);

      const payload = {
        iso3,
        countryName,
        stories: combined.map((story) => ({
          id: story.id,
          title: story.title,
          category: story.category,
          sourceName: story.source,
          publishedAt: story.publishedAt,
          summary: story.summary,
          url: story.url ?? '',
        })),
        reliefWebCount: rwStories.length,
        newsCount: rssStories.length,
        culturalHighlights: [],
        sources: [
          ...(rwStories.length > 0
            ? [{ title: 'UN OCHA ReliefWeb', uri: 'https://reliefweb.int/' }]
            : []),
          ...(rssStories.length > 0
            ? [{ title: 'Google News RSS', uri: 'https://news.google.com/' }]
            : []),
        ],
        fetchedAt: new Date().toISOString(),
      };

      setBoundedCache(humanInterestCache, iso3, { data: payload, ts: Date.now() }, 260);
      res.json(payload);
    } catch (err) {
      console.error('[TerraPulse /api/human-interest error]', err);
      res.status(502).json({ error: 'Unable to fetch live human-interest stories right now.' });
    }
  });

  const workforceCache = new Map<string, { data: unknown; ts: number }>();
  const WORKFORCE_TTL = 1000 * 60 * 60 * 3; // 3 hours

  app.post('/api/sector-workforce', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        sectorId?: unknown;
        forceRefresh?: unknown;
        laborContext?: {
          totalLaborForce?: number | null;
          population?: number | null;
          gdpUsd?: number | null;
          agrEmplPct?: number | null;
          indEmplPct?: number | null;
          srvEmplPct?: number | null;
          urbanPct?: number | null;
          femalePopPct?: number | null;
          literacyPct?: number | null;
          aiReadinessIndex?: number | null;
        };
      };

      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const sectorId = sanitizeShortString(body.sectorId, 32).toLowerCase();
      const forceRefresh = body.forceRefresh === true;

      const sectorDef = SECTOR_DEFINITIONS[sectorId];
      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3) || !sectorDef) {
        res.status(400).json({ error: 'Valid countryName, ISO3 code, and sectorId are required.' });
        return;
      }

      const cacheKey = `${iso3}:${sectorId}`;
      const cached = workforceCache.get(cacheKey);
      if (!forceRefresh && cached && Date.now() - cached.ts < WORKFORCE_TTL) {
        res.json(cached.data);
        return;
      }

      const clientCtx = body.laborContext ?? {};
      const anchors = await fetchEmploymentAnchors(iso3);
      const pick = (live: number | null, fallback: number | null | undefined) =>
        typeof live === 'number' && Number.isFinite(live)
          ? live
          : typeof fallback === 'number' && Number.isFinite(fallback)
            ? fallback
            : null;
      const publishedWorkforce = buildWorkforceProfile({
        iso3,
        countryName,
        sectorId,
        sectorLabel: sectorDef.label,
        laborContext: {
          totalLaborForce: pick(anchors.laborContext.totalLaborForce, clientCtx.totalLaborForce),
          agrEmplPct: pick(anchors.laborContext.agrEmplPct, clientCtx.agrEmplPct),
          indEmplPct: pick(anchors.laborContext.indEmplPct, clientCtx.indEmplPct),
          srvEmplPct: pick(anchors.laborContext.srvEmplPct, clientCtx.srvEmplPct),
          urbanPct: pick(anchors.laborContext.urbanPct, clientCtx.urbanPct),
          femalePopPct: pick(anchors.laborContext.femalePopPct, clientCtx.femalePopPct),
          literacyPct: pick(anchors.laborContext.literacyPct, clientCtx.literacyPct),
          aiReadinessIndex: clientCtx.aiReadinessIndex ?? null,
        },
        seriesYear: anchors.yearLabel,
        generatedAt: new Date().toISOString(),
      });
      setBoundedCache(workforceCache, cacheKey, { data: publishedWorkforce, ts: Date.now() }, 300);
      res.json(publishedWorkforce);
      return;

    } catch (err) {
      console.error('[TerraPulse /api/sector-workforce error]', err);
      res.status(502).json({ error: 'Unable to fetch live sector workforce intelligence right now.' });
    }
  });

  // =========================================================================
  // MULTI-AGENCY OFFICIAL STATISTICS (WHO GHO, IMF World Economic Outlook, UNSD SDG)
  // =========================================================================
  const officialStatsCache = new Map<string, { data: CountryOfficialStatsPayload; ts: number }>();
  const OFFICIAL_STATS_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

  interface WhoGhoRow {
    SpatialDim?: string;
    TimeDim?: number | string;
    Dim1?: string;
    NumericValue?: number | null;
    Date?: string;
  }

  async function fetchWhoGhoMetric(params: {
    iso3: string;
    id: string;
    code: string;
    m49?: string | null;
    label: string;
    domain: OfficialStatMetric['domain'];
    unit: string;
    agency?: string;
    preferDim1?: string;
  }): Promise<OfficialStatMetric> {
    const paddedM49 =
      params.m49 && /^\d{1,3}$/.test(params.m49) ? params.m49.padStart(3, '0') : null;
    const baseMetric: OfficialStatMetric = {
      id: params.id,
      label: params.label,
      domain: params.domain,
      value: null,
      unit: params.unit,
      displayValue: null,
      collectedYear: null,
      collectedDateLabel: null,
      agency: params.agency ?? 'World Health Organization (WHO Global Health Observatory)',
      agencyShort: params.agency ? params.agency.split('(')[0].trim() : 'WHO GHO',
      dataset: `WHO GHO (${params.code})`,
      indicatorCode: params.code,
      sourceUrl: paddedM49
        ? `https://data.who.int/countries/${paddedM49}`
        : 'https://www.who.int/data/gho/data/indicators',
    };

    try {
      const filter = encodeURIComponent(`SpatialDim eq '${params.iso3}'`);
      const url = `https://ghoapi.azureedge.net/api/${encodeURIComponent(params.code)}?$filter=${filter}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/2.0' },
      });
      if (!res.ok) return baseMetric;
      const json = (await res.json()) as { value?: WhoGhoRow[] };
      const rows = Array.isArray(json.value) ? json.value : [];

      const validRows = rows.filter(
        (r) =>
          typeof r.NumericValue === 'number' &&
          Number.isFinite(r.NumericValue) &&
          Number.isFinite(Number(r.TimeDim))
      );
      if (validRows.length === 0) return baseMetric;

      const preferred = params.preferDim1
        ? validRows.filter((r) => r.Dim1 === params.preferDim1)
        : [];
      const pool = preferred.length > 0 ? preferred : validRows;
      pool.sort((a, b) => Number(b.TimeDim) - Number(a.TimeDim));
      const latest = pool[0];
      const yr = Number(latest.TimeDim);
      const val = Number(latest.NumericValue);

      return {
        ...baseMetric,
        value: val,
        displayValue: formatOfficialMetricValue(val, params.unit),
        collectedYear: Number.isFinite(yr) ? yr : null,
        collectedDateLabel: Number.isFinite(yr) ? `Collected ${yr}` : null,
      };
    } catch {
      return baseMetric;
    }
  }

  const imfSeriesCache = new Map<
    string,
    { ts: number; series: Record<string, Record<string, number>> }
  >();
  const imfSeriesInflight = new Map<
    string,
    Promise<Record<string, Record<string, number>> | null>
  >();

  async function fetchImfMetric(params: {
    iso3: string;
    id: string;
    code: string;
    label: string;
    domain: OfficialStatMetric['domain'];
    unit: string;
  }): Promise<OfficialStatMetric> {
    const baseMetric: OfficialStatMetric = {
      id: params.id,
      label: params.label,
      domain: params.domain,
      value: null,
      unit: params.unit,
      displayValue: null,
      collectedYear: null,
      collectedDateLabel: null,
      agency: 'International Monetary Fund (IMF World Economic Outlook)',
      agencyShort: 'IMF WEO',
      dataset: `IMF DataMapper (${params.code})`,
      indicatorCode: params.code,
      sourceUrl: `https://www.imf.org/external/datamapper/${params.code}@WEO/${params.iso3}`,
    };

    try {
      const cachedSeries = imfSeriesCache.get(params.code);
      let series = cachedSeries && Date.now() - cachedSeries.ts < 1000 * 60 * 60 * 12 ? cachedSeries.series : null;
      if (!series) {
        let pending = imfSeriesInflight.get(params.code);
        if (!pending) {
          pending = (async () => {
            const url = `https://www.imf.org/external/datamapper/api/v1/${encodeURIComponent(params.code)}`;
            const res = await fetch(url, {
              signal: AbortSignal.timeout(12000),
              headers: {
                Accept: 'application/json',
                'User-Agent': 'Mozilla/5.0 (compatible; LEFATSHE.WORLD/1.0; +https://lefatshe.world)',
              },
            });
            if (!res.ok) return null;
            const text = await res.text();
            if (!text.trim().startsWith('{')) return null;
            const json = JSON.parse(text) as {
              values?: Record<string, Record<string, Record<string, number>>>;
            };
            const fetched = json.values?.[params.code] ?? null;
            if (fetched) {
              setBoundedCache(imfSeriesCache, params.code, { ts: Date.now(), series: fetched }, 24);
            }
            return fetched;
          })();
          imfSeriesInflight.set(params.code, pending);
        }
        try {
          series = await pending;
        } finally {
          if (imfSeriesInflight.get(params.code) === pending) {
            imfSeriesInflight.delete(params.code);
          }
        }
      }
      const countrySeries = series?.[params.iso3];
      if (!countrySeries || typeof countrySeries !== 'object') return baseMetric;

      const currentYear = new Date().getUTCFullYear();
      const entries = Object.entries(countrySeries)
        .map(([yrStr, val]) => ({ year: Number(yrStr), value: Number(val) }))
        .filter((e) => Number.isFinite(e.year) && Number.isFinite(e.value) && e.year <= currentYear)
        .sort((a, b) => b.year - a.year);

      if (entries.length === 0) return baseMetric;
      const latest = entries[0];

      return {
        ...baseMetric,
        value: latest.value,
        displayValue: formatOfficialMetricValue(latest.value, params.unit),
        collectedYear: latest.year,
        collectedDateLabel: `Collected ${latest.year}`,
      };
    } catch {
      return baseMetric;
    }
  }

  interface UnSdgRow {
    timePeriodStart?: number;
    value?: string | number | null;
    dimensions?: Record<string, string>;
    source?: string;
  }

  async function fetchUnSdgMetric(params: {
    m49: string | null;
    id: string;
    seriesCode: string;
    label: string;
    domain: OfficialStatMetric['domain'];
    unit: string;
    agency?: string;
  }): Promise<OfficialStatMetric> {
    const baseMetric: OfficialStatMetric = {
      id: params.id,
      label: params.label,
      domain: params.domain,
      value: null,
      unit: params.unit,
      displayValue: null,
      collectedYear: null,
      collectedDateLabel: null,
      agency: params.agency ?? 'United Nations Statistics Division (UN SDG Database)',
      agencyShort: 'UNSD (UN SDG)',
      dataset: `UN SDG Global Database (${params.seriesCode})`,
      indicatorCode: params.seriesCode,
      sourceUrl: 'https://unstats.un.org/sdgs/dataportal',
    };

    if (!params.m49) return baseMetric;
    try {
      const area = params.m49.padStart(3, '0');
      const url = `https://unstats.un.org/sdgapi/v1/sdg/Series/Data?seriesCode=${encodeURIComponent(params.seriesCode)}&areaCode=${encodeURIComponent(area)}&pageSize=200`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(12000),
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; LEFATSHE.WORLD/1.0; +https://lefatshe.world)',
        },
      });
      if (!res.ok) return baseMetric;
      const json = (await res.json()) as { data?: UnSdgRow[] };
      const rows = Array.isArray(json.data) ? json.data : [];
      const valid = rows
        .map((r) => ({
          year: Number(r.timePeriodStart),
          value: r.value !== null && r.value !== undefined ? Number(r.value) : NaN,
          location: r.dimensions?.Location ?? r.dimensions?.LOCATION ?? '',
          sex: r.dimensions?.Sex ?? r.dimensions?.SEX ?? '',
          source: typeof r.source === 'string' ? r.source.trim() : '',
        }))
        .filter((r) => Number.isFinite(r.year) && Number.isFinite(r.value));

      if (valid.length === 0) return baseMetric;
      const preferred = valid.filter(
        (r) =>
          (!r.location || r.location === 'ALLAREA') && (!r.sex || r.sex === 'BOTHSEX')
      );
      const pool = preferred.length > 0 ? preferred : valid;
      pool.sort((a, b) => b.year - a.year);
      const latest = pool[0];

      return {
        ...baseMetric,
        value: latest.value,
        displayValue: formatOfficialMetricValue(latest.value, params.unit),
        collectedYear: latest.year,
        collectedDateLabel: `Collected ${latest.year}`,
      };
    } catch {
      return baseMetric;
    }
  }

  app.get('/api/official-stats/:iso3', async (req, res) => {
    const rawIso3 = sanitizeShortString(req.params.iso3, 16).toUpperCase();
    if (!/^[A-Z]{3}$/.test(rawIso3)) {
      res.status(400).json({ error: 'Valid 3-letter ISO country code is required.' });
      return;
    }
    const forceRefresh = req.query.refresh === '1';

    const cached = officialStatsCache.get(rawIso3);
    if (!forceRefresh && cached && Date.now() - cached.ts < OFFICIAL_STATS_TTL_MS) {
      res.json(cached.data);
      return;
    }

    const rawCcn3 = sanitizeShortString(req.query.ccn3, 8);
    let m49Code = /^\d{1,3}$/.test(rawCcn3) ? String(Number(rawCcn3)) : null;
    if (!m49Code) {
      try {
        const metaRes = await fetch(
          `https://restcountries.com/v3.1/alpha/${rawIso3}?fields=ccn3`,
          { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } }
        );
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as { ccn3?: string };
          if (meta.ccn3 && /^\d+$/.test(meta.ccn3)) m49Code = String(Number(meta.ccn3));
        }
      } catch {
        // UNSD stays empty when no numeric area code can be resolved.
      }
    }

    try {
      const [
        whoLifeExp,
        whoUhc,
        whoDoctors,
        whoMaternal,
        whoInfant,
        whoDtp3,
        whoPm25,
        imfRealGrowth,
        imfInflation,
        imfGovDebt,
        imfCurrentAccount,
        imfUnemployment,
        unPoverty,
        unElectricity,
        unCleanWater,
        unWomenParl,
      ] = await Promise.all([
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_life_expectancy',
          code: 'WHOSIS_000001',
          label: 'Life Expectancy at Birth',
          domain: 'health',
          unit: 'years',
          preferDim1: 'SEX_BTSX',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_uhc_index',
          code: 'UHC_INDEX_REPORTED',
          label: 'Universal Health Coverage Index',
          domain: 'health',
          unit: 'index_100',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_doctors_10k',
          code: 'HWF_0001',
          label: 'Medical Doctors (per 10k)',
          domain: 'health',
          unit: 'per_10k',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_maternal_mortality',
          code: 'MDG_0000000026',
          label: 'Maternal Mortality Ratio',
          domain: 'health',
          unit: 'per_100k',
          agency: 'WHO / UN MMEIG',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_infant_mortality',
          code: 'MDG_0000000001',
          label: 'Infant Mortality Rate',
          domain: 'health',
          unit: 'per_1k',
          agency: 'WHO / UN IGME',
          preferDim1: 'SEX_BTSX',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_dtp3_immunization',
          code: 'WHS4_100',
          label: 'DTP3 Child Immunization',
          domain: 'health',
          unit: '%',
          agency: 'WHO / UNICEF',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          m49: m49Code,
          id: 'who_pm25',
          code: 'SDGPM25',
          label: 'Ambient PM2.5 Air Pollution',
          domain: 'climate',
          unit: 'ug_m3',
          preferDim1: 'RESIDENCEAREATYPE_TOTL',
        }),
        fetchImfMetric({
          iso3: rawIso3,
          id: 'imf_real_gdp_growth',
          code: 'NGDP_RPCH',
          label: 'Real GDP Growth (IMF WEO)',
          domain: 'fiscal',
          unit: 'signed_%',
        }),
        fetchImfMetric({
          iso3: rawIso3,
          id: 'imf_cpi_inflation',
          code: 'PCPIPCH',
          label: 'CPI Inflation (IMF WEO)',
          domain: 'fiscal',
          unit: '%',
        }),
        fetchImfMetric({
          iso3: rawIso3,
          id: 'imf_gov_debt_gdp',
          code: 'GGXWDG_NGDP',
          label: 'Public Gross Debt (% GDP)',
          domain: 'fiscal',
          unit: '%',
        }),
        fetchImfMetric({
          iso3: rawIso3,
          id: 'imf_current_account',
          code: 'BCA_NGDPD',
          label: 'Current Account (% GDP)',
          domain: 'fiscal',
          unit: 'signed_%',
        }),
        fetchImfMetric({
          iso3: rawIso3,
          id: 'imf_unemployment',
          code: 'LUR',
          label: 'Unemployment Rate (IMF)',
          domain: 'labor',
          unit: '%',
        }),
        fetchUnSdgMetric({
          m49: m49Code,
          id: 'unsd_extreme_poverty',
          seriesCode: 'SI_POV_DAY1',
          label: 'Extreme Poverty (<$2.15/day)',
          domain: 'un_sdg',
          unit: '%',
        }),
        fetchUnSdgMetric({
          m49: m49Code,
          id: 'unsd_electricity_access',
          seriesCode: 'EG_ACS_ELEC',
          label: 'Electricity Access (SDG 7)',
          domain: 'un_sdg',
          unit: '%',
          agency: 'UN Statistics Division (UN SDG / IEA)',
        }),
        fetchUnSdgMetric({
          m49: m49Code,
          id: 'unsd_clean_water',
          seriesCode: 'SH_H2O_SAFE',
          label: 'Safely Managed Water (SDG 6)',
          domain: 'un_sdg',
          unit: '%',
          agency: 'UN SDG / WHO-UNICEF JMP',
        }),
        fetchUnSdgMetric({
          m49: m49Code,
          id: 'unsd_women_parliament',
          seriesCode: 'SG_GEN_PARL',
          label: 'Women in Parliament (SDG 5)',
          domain: 'un_sdg',
          unit: '%',
          agency: 'UN Statistics Division / IPU',
        }),
      ]);

      const whoMetrics = [whoLifeExp, whoUhc, whoDoctors, whoMaternal, whoInfant, whoDtp3, whoPm25];
      const imfMetrics = [imfRealGrowth, imfInflation, imfGovDebt, imfCurrentAccount, imfUnemployment];
      const unsdMetrics = [unPoverty, unElectricity, unCleanWater, unWomenParl];

      const whoFound = whoMetrics.filter((m) => m.value !== null).length;
      const imfFound = imfMetrics.filter((m) => m.value !== null).length;
      const unsdFound = unsdMetrics.filter((m) => m.value !== null).length;

      const agencies: OfficialAgencyStatus[] = [
        {
          id: 'WHO',
          name: 'World Health Organization (GHO)',
          shortName: 'WHO',
          status: whoFound === whoMetrics.length ? 'ok' : whoFound > 0 ? 'partial' : 'unavailable',
          metricsFound: whoFound,
          sourceUrl: 'https://www.who.int/data/gho',
        },
        {
          id: 'IMF',
          name: 'International Monetary Fund (WEO)',
          shortName: 'IMF',
          status: imfFound === imfMetrics.length ? 'ok' : imfFound > 0 ? 'partial' : 'unavailable',
          metricsFound: imfFound,
          sourceUrl: 'https://www.imf.org/external/datamapper/',
        },
        {
          id: 'UNSD',
          name: 'United Nations Statistics Division (SDG)',
          shortName: 'UN (UNSD)',
          status: unsdFound === unsdMetrics.length ? 'ok' : unsdFound > 0 ? 'partial' : 'unavailable',
          metricsFound: unsdFound,
          sourceUrl: 'https://unstats.un.org/sdgs/dataportal',
        },
      ];

      const payload: CountryOfficialStatsPayload = {
        iso3: rawIso3,
        m49Code,
        fetchedAt: new Date().toISOString(),
        agencies,
        metrics: [...whoMetrics, ...imfMetrics, ...unsdMetrics],
      };

      setBoundedCache(officialStatsCache, rawIso3, { data: payload, ts: Date.now() }, 260);
      res.json(payload);
    } catch (err) {
      console.error('[LEFATSHE /api/official-stats error]', err);
      res.status(502).json({ error: 'Unable to reach official multi-agency statistical feeds.' });
    }
  });

  // =========================================================================
  // COUNTRY LIVE FEED (UN OCHA ReliefWeb + Multi-Subject Live News Stream)
  // =========================================================================
  const countryLiveFeedCache = new Map<string, { data: CountryLiveFeedPayload; ts: number }>();
  const COUNTRY_LIVE_FEED_TTL_MS = 1000 * 60 * 10; // 10 minutes

  function formatRelativePubLabel(dateStr: string | null | undefined): string {
    if (!dateStr) return 'Recent release';
    const ts = Date.parse(dateStr);
    if (!Number.isFinite(ts)) return 'Recent release';
    const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (diffMin < 60) return `${Math.max(1, diffMin)}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 48) return `${diffHr}h ago`;
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  app.get('/api/country-live-feed', async (req, res) => {
    const rawIso3 = sanitizeShortString(req.query.iso3, 16).toUpperCase();
    const countryName = sanitizeShortString(req.query.name, 70);
    const forceRefresh = req.query.refresh === '1';

    if (!/^[A-Z]{3}$/.test(rawIso3) || !countryName) {
      res.status(400).json({ error: 'Valid iso3 and country name are required.' });
      return;
    }

    const cached = countryLiveFeedCache.get(rawIso3);
    if (!forceRefresh && cached && Date.now() - cached.ts < COUNTRY_LIVE_FEED_TTL_MS) {
      res.json(cached.data);
      return;
    }

    try {
      const [
        reliefwebRes,
        econNews,
        societyNews,
        tourismNews,
        leisureNews,
        socialSportsNews,
        redditRes,
      ] = await Promise.allSettled([
        fetch(
          `https://api.reliefweb.int/v1/reports?appname=lefatshe-atlas&limit=4&preset=latest&filter[field]=country.iso3&filter[value]=${encodeURIComponent(rawIso3)}&fields[include][]=title&fields[include][]=date.created&fields[include][]=source.shortname&fields[include][]=url`,
          {
            signal: AbortSignal.timeout(4500),
            headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/2.0' },
          }
        ).then((r) => (r.ok ? r.json() : null)),
        fetchGoogleNewsRss(
          `"${countryName}" (economy OR IMF OR "World Bank" OR trade OR energy OR AI OR startup OR labor) when:10d`,
          6
        ),
        fetchGoogleNewsRss(
          `"${countryName}" (WHO OR "United Nations" OR health OR climate OR infrastructure OR agriculture OR education) when:10d`,
          6
        ),
        fetchGoogleNewsRss(
          `"${countryName}" (tourism OR travel OR safari OR beach OR "national park" OR UNESCO OR destination OR resort OR airline) when:14d`,
          6
        ),
        fetchGoogleNewsRss(
          `"${countryName}" (culture OR festival OR cuisine OR food OR music OR film OR art OR nightlife OR fashion OR heritage OR museum) when:14d`,
          6
        ),
        fetchGoogleNewsRss(
          `"${countryName}" (viral OR TikTok OR YouTube OR Instagram OR Reddit OR creators OR trending OR football OR rugby OR cricket OR concert) when:14d`,
          6
        ),
        fetch(
          `https://www.reddit.com/search.json?q=${encodeURIComponent(countryName)}&sort=hot&t=month&limit=4&raw_json=1`,
          {
            signal: AbortSignal.timeout(3500),
            headers: {
              Accept: 'application/json',
              'User-Agent': 'LEFATSHE.WORLD/2.0 (atlas-country-pulse)',
            },
          }
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const seenHeadlines = new Set<string>();
      const sourcesUsed = new Set<string>();
      const buckets: CountryLiveFeedItem[][] = [];
      let itemCounter = 0;

      const pushUnique = (
        bucket: CountryLiveFeedItem[],
        item: Omit<CountryLiveFeedItem, 'id'>,
        prefix: string
      ) => {
        if (!item.headline || FEED_SPAM_OR_VIOLENCE_REGEX.test(item.headline)) return;
        const norm = item.headline.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 64);
        if (!norm || seenHeadlines.has(norm)) return;
        seenHeadlines.add(norm);
        sourcesUsed.add(item.sourceName);
        bucket.push({
          ...item,
          id: `${prefix}-${rawIso3}-${itemCounter++}`,
        });
      };

      const buildRssBucket = (
        rssItems: GoogleNewsRssItem[],
        fallback: {
          subject: CountryLiveFeedItem['subject'];
          subjectLabel: string;
          targetTab: CountryLiveFeedItem['targetTab'];
          targetSectorId?: CountryLiveFeedItem['targetSectorId'];
          kind: CountryLiveFeedItem['kind'];
        },
        prefix: string
      ): CountryLiveFeedItem[] => {
        const bucket: CountryLiveFeedItem[] = [];
        for (const newsItem of rssItems) {
          const classified = classifyFeedHeadlineTarget(newsItem.title);
          const useFallback = classified.subject === 'overview';
          const resolvedSubject = useFallback ? fallback.subject : classified.subject;
          const resolvedKind: CountryLiveFeedItem['kind'] =
            resolvedSubject === 'tourism'
              ? 'tourism'
              : resolvedSubject === 'leisure'
                ? 'leisure'
                : resolvedSubject === 'social'
                  ? 'social'
                  : resolvedSubject === 'sports'
                    ? 'sports'
                    : fallback.kind;

          pushUnique(
            bucket,
            {
              subject: resolvedSubject,
              subjectLabel: useFallback ? fallback.subjectLabel : classified.subjectLabel,
              headline: newsItem.title,
              sourceName: newsItem.sourceName || 'Live Feed',
              collectedAtLabel: formatRelativePubLabel(newsItem.pubDate),
              targetTab: useFallback ? fallback.targetTab : classified.targetTab,
              targetSectorId: useFallback ? fallback.targetSectorId : classified.targetSectorId,
              url: newsItem.link,
              kind: resolvedKind,
            },
            prefix
          );
        }
        return bucket;
      };

      // 1. Tourism & Travel perspective
      if (tourismNews.status === 'fulfilled' && tourismNews.value.length > 0) {
        buckets.push(
          buildRssBucket(
            tourismNews.value,
            {
              subject: 'tourism',
              subjectLabel: 'Tourism & Travel',
              targetTab: 'sectors',
              targetSectorId: 'tourism',
              kind: 'tourism',
            },
            'tour'
          )
        );
      }

      // 2. Culture, Food & Leisure perspective
      if (leisureNews.status === 'fulfilled' && leisureNews.value.length > 0) {
        buckets.push(
          buildRssBucket(
            leisureNews.value,
            {
              subject: 'leisure',
              subjectLabel: 'Culture & Leisure',
              targetTab: 'human-interest',
              kind: 'leisure',
            },
            'cult'
          )
        );
      }

      // 3. Social Media, Creators & Sports perspective (+ graceful public Reddit discussions)
      const socialBucket: CountryLiveFeedItem[] = [];
      if (redditRes.status === 'fulfilled' && redditRes.value) {
        const children = (
          redditRes.value as {
            data?: {
              children?: Array<{
                data?: {
                  title?: string;
                  permalink?: string;
                  subreddit_name_prefixed?: string;
                  created_utc?: number;
                  over_18?: boolean;
                  score?: number;
                };
              }>;
            };
          }
        ).data?.children;
        if (Array.isArray(children)) {
          for (const child of children.slice(0, 3)) {
            const post = child?.data;
            if (!post || post.over_18 || !post.title) continue;
            const title = sanitizeShortString(post.title, 170);
            const permalink =
              typeof post.permalink === 'string' && post.permalink.startsWith('/r/')
                ? `https://www.reddit.com${post.permalink}`
                : null;
            const safeUrl = permalink && isSafeHttpUrl(permalink) ? permalink : null;
            const subLabel = sanitizeShortString(post.subreddit_name_prefixed, 36) || 'Reddit';
            const pubIso =
              typeof post.created_utc === 'number' && Number.isFinite(post.created_utc)
                ? new Date(post.created_utc * 1000).toISOString()
                : null;
            pushUnique(
              socialBucket,
              {
                subject: 'social',
                subjectLabel: 'Social & Viral',
                headline: title,
                sourceName: subLabel,
                collectedAtLabel: formatRelativePubLabel(pubIso),
                targetTab: 'ai-trends',
                url: safeUrl,
                kind: 'social',
              },
              'soc'
            );
          }
        }
      }
      if (socialSportsNews.status === 'fulfilled' && socialSportsNews.value.length > 0) {
        socialBucket.push(
          ...buildRssBucket(
            socialSportsNews.value,
            {
              subject: 'social',
              subjectLabel: 'Social & Viral',
              targetTab: 'ai-trends',
              kind: 'social',
            },
            'soc'
          )
        );
      }
      if (socialBucket.length > 0) {
        buckets.push(socialBucket);
      }

      // 4. Economy, Tech & Policy news
      if (econNews.status === 'fulfilled' && econNews.value.length > 0) {
        buckets.push(
          buildRssBucket(
            econNews.value,
            {
              subject: 'economy',
              subjectLabel: 'Economy & News',
              targetTab: 'macro',
              kind: 'news',
            },
            'econ'
          )
        );
      }

      // 5. Society, Health & Climate news
      if (societyNews.status === 'fulfilled' && societyNews.value.length > 0) {
        buckets.push(
          buildRssBucket(
            societyNews.value,
            {
              subject: 'health-un',
              subjectLabel: 'Health & Society',
              targetTab: 'macro',
              kind: 'news',
            },
            'socn'
          )
        );
      }

      // 6. UN OCHA ReliefWeb official humanitarian & agency reports
      const reliefBucket: CountryLiveFeedItem[] = [];
      if (reliefwebRes.status === 'fulfilled' && reliefwebRes.value) {
        const rwData = (reliefwebRes.value as {
          data?: Array<{
            id?: string;
            fields?: {
              title?: string;
              url?: string;
              date?: { created?: string };
              source?: Array<{ shortname?: string }>;
            };
          }>;
        }).data;
        if (Array.isArray(rwData)) {
          for (const entry of rwData.slice(0, 4)) {
            const title = sanitizeShortString(entry.fields?.title, 180);
            if (!title) continue;
            const agency = entry.fields?.source?.[0]?.shortname?.trim() || 'UN OCHA ReliefWeb';
            const link = entry.fields?.url && isSafeHttpUrl(entry.fields.url) ? entry.fields.url : null;
            const classified = classifyFeedHeadlineTarget(title);
            sourcesUsed.add('UN OCHA ReliefWeb');
            pushUnique(
              reliefBucket,
              {
                subject: classified.subject === 'overview' ? 'human-interest' : classified.subject,
                subjectLabel: classified.subject === 'overview' ? 'UN ReliefWeb' : classified.subjectLabel,
                headline: title,
                sourceName: `${agency} (UN ReliefWeb)`,
                collectedAtLabel: formatRelativePubLabel(entry.fields?.date?.created),
                targetTab: classified.subject === 'overview' ? 'human-interest' : classified.targetTab,
                targetSectorId: classified.targetSectorId,
                url: link,
                kind: 'humanitarian',
              },
              'rw'
            );
          }
        }
      }
      if (reliefBucket.length > 0) {
        buckets.push(reliefBucket);
      }

      // Round-robin interleave across perspectives so tourism, culture, social, sports & news appear together
      const items: CountryLiveFeedItem[] = [];
      const MAX_SERVER_FEED_ITEMS = 20;
      let cursor = 0;
      let madeProgress = true;
      while (items.length < MAX_SERVER_FEED_ITEMS && madeProgress) {
        madeProgress = false;
        for (const bucket of buckets) {
          if (cursor < bucket.length && items.length < MAX_SERVER_FEED_ITEMS) {
            items.push(bucket[cursor]);
            madeProgress = true;
          }
        }
        cursor += 1;
      }

      const payload: CountryLiveFeedPayload = {
        iso3: rawIso3,
        countryName,
        fetchedAt: new Date().toISOString(),
        sourcesUsed: Array.from(sourcesUsed).slice(0, 10),
        items,
      };

      setBoundedCache(countryLiveFeedCache, rawIso3, { data: payload, ts: Date.now() }, 260);
      res.json(payload);
    } catch (err) {
      console.error('[LEFATSHE /api/country-live-feed error]', err);
      res.status(502).json({ error: 'Unable to load country live feed right now.' });
    }
  });

  // Live Multi-Perspective Country & Regional YouTube TV Endpoint (15-minute in-memory cache)
  const youtubeNewsCache = new Map<string, { data: YouTubeNewsPayload; ts: number }>();
  const youtubePerspectiveBucketCache = new Map<
    string,
    { videos: YouTubeVideoItem[]; ts: number }
  >();
  const YOUTUBE_NEWS_TTL = 1000 * 60 * 15;

  app.get('/api/youtube/news', async (req, res) => {
    const areaName = sanitizeShortString(req.query.area, 100);
    const rawKind = sanitizeShortString(req.query.kind, 24);
    const kind: YouTubeNewsContextKind =
      rawKind === 'country' ||
      rawKind === 'corridor' ||
      rawKind === 'disruption' ||
      rawKind === 'turmoil' ||
      rawKind === 'region'
        ? rawKind
        : 'country';
    const rawIso3 = sanitizeShortString(req.query.iso3, 8).toUpperCase();
    const iso3 = /^[A-Z]{2,3}$/.test(rawIso3) ? rawIso3 : '';
    const region = sanitizeShortString(req.query.region, 64);
    const customQuery = sanitizeShortString(req.query.q, 140);
    const rawChannelId = sanitizeShortString(req.query.channelId, 40);
    const rawPerspective = sanitizeShortString(req.query.perspective, 24);
    const perspective = normalizeYouTubePerspective(
      rawPerspective || (kind === 'country' || kind === 'region' ? 'all' : 'news')
    );
    const force = req.query.refresh === '1';

    if (!areaName && !customQuery && !rawChannelId) {
      res.status(400).json({ error: 'Area name or query is required.' });
      return;
    }

    const query = buildYouTubeNewsQuery({
      areaName: areaName || customQuery,
      kind,
      perspective,
      queryOverride: customQuery || undefined,
    });
    const contextKey = `${kind}:${iso3 || areaName.toLowerCase()}:${perspective}:${rawChannelId || 'all'}`;

    const cached = youtubeNewsCache.get(contextKey);
    if (!force && cached && Date.now() - cached.ts < YOUTUBE_NEWS_TTL) {
      res.json(cached.data);
      return;
    }

    const matchedChannels = getNewsChannelsForContext({
      iso3: iso3 || undefined,
      region: region || undefined,
      limit: 6,
    });

    const ytHeaders = {
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    const fetchYouTubeSearch = (searchQuery: string, limit: number): Promise<YouTubeVideoItem[]> => {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}&hl=en&gl=US`;
      return fetch(searchUrl, {
        signal: AbortSignal.timeout(7000),
        headers: ytHeaders,
      })
        .then((r) => (r.ok ? r.text() : ''))
        .then((html) => (html ? parseYouTubeInitialDataVideos(html, limit) : []))
        .catch(() => []);
    };

    try {
      const useMultiPerspectiveSearch =
        perspective === 'all' &&
        (kind === 'country' || kind === 'region') &&
        !customQuery &&
        !rawChannelId;

      const bucketAreaKey = (iso3 || areaName || customQuery).toLowerCase();
      const buildFallbackPerspectiveQuery = (
        area: string,
        p: YouTubeContentPerspective
      ): string => {
        switch (p) {
          case 'tourism':
            return `${area} travel tourism`;
          case 'leisure':
            return `${area} culture food music`;
          case 'social':
            return `${area} daily life vlog`;
          case 'economy':
            return `${area} economy business`;
          case 'sports':
            return `${area} sports highlights`;
          default:
            return `${area} news`;
        }
      };

      // 1. Live YouTube Search: either multi-perspective blend (Tourism, Culture/Leisure, Social, News) or focused perspective
      const searchPromise: Promise<YouTubeVideoItem[]> = useMultiPerspectiveSearch
        ? Promise.all(
            buildMultiPerspectiveQueries(areaName || customQuery).map(async (entry) => {
              let found = await fetchYouTubeSearch(entry.query, 5);
              if (found.length === 0 && (areaName || customQuery)) {
                found = await fetchYouTubeSearch(
                  buildFallbackPerspectiveQuery(areaName || customQuery, entry.perspective),
                  5
                );
              }
              const tagged = found.map((v) => ({
                ...v,
                perspective: classifyVideoPerspective(v.title, entry.perspective),
              }));
              if (tagged.length > 0) {
                setBoundedCache(
                  youtubePerspectiveBucketCache,
                  `${bucketAreaKey}:${entry.perspective}`,
                  { videos: tagged, ts: Date.now() },
                  240
                );
              }
              return {
                perspective: entry.perspective,
                videos: tagged,
              };
            })
          ).then((batches) => interleavePerspectiveVideos(batches, 16))
        : (async () => {
            const targetPerspective = perspective === 'all' ? 'news' : perspective;
            let found = await fetchYouTubeSearch(query, 12);
            if (found.length === 0 && (areaName || customQuery) && !customQuery) {
              found = await fetchYouTubeSearch(
                buildFallbackPerspectiveQuery(areaName, targetPerspective),
                12
              );
            }
            if (found.length > 0) {
              const tagged = found.map((v) => ({
                ...v,
                perspective: classifyVideoPerspective(v.title, targetPerspective),
              }));
              setBoundedCache(
                youtubePerspectiveBucketCache,
                `${bucketAreaKey}:${targetPerspective}`,
                { videos: tagged, ts: Date.now() },
                240
              );
              return tagged;
            }
            const cachedBucket = youtubePerspectiveBucketCache.get(
              `${bucketAreaKey}:${targetPerspective}`
            );
            if (cachedBucket && Date.now() - cachedBucket.ts < YOUTUBE_NEWS_TTL) {
              return cachedBucket.videos;
            }
            return [];
          })();

      // 2. Official YouTube Atom RSS feeds for the top local/regional channels (or specific requested channel)
      const rssTargets: YouTubeNewsChannel[] = [];
      if (rawChannelId && isValidYouTubeChannelId(rawChannelId)) {
        const known = matchedChannels.find((c) => c.channelId === rawChannelId);
        rssTargets.push(
          known ?? {
            channelId: rawChannelId,
            name: areaName || 'Channel',
            scopeLabel: 'YouTube Channel',
            regionTag: region || 'Regional',
          }
        );
      } else {
        rssTargets.push(...matchedChannels.slice(0, 2));
      }

      const rssPromises = rssTargets.map((channel) => {
        const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel.channelId)}`;
        return fetch(rssUrl, {
          signal: AbortSignal.timeout(6000),
          headers: {
            'User-Agent': 'LEFATSHE.WORLD/2.0 (open-intelligence-atlas)',
            Accept: 'application/atom+xml, application/xml, text/xml',
          },
        })
          .then((r) => (r.ok ? r.text() : ''))
          .then((xml) =>
            xml
              ? parseYouTubeChannelRss(xml, channel, 5).map((v) => ({
                  ...v,
                  perspective: classifyVideoPerspective(v.title, 'news'),
                }))
              : []
          )
          .catch(() => [] as YouTubeVideoItem[]);
      });

      const [searchVideos, ...rssVideoBatches] = await Promise.all([
        searchPromise,
        ...rssPromises,
      ]);

      const channelVideos: YouTubeVideoItem[] = [];
      const seenChannelVid = new Set<string>();
      for (const batch of rssVideoBatches) {
        for (const v of batch) {
          if (!seenChannelVid.has(v.videoId)) {
            seenChannelVid.add(v.videoId);
            channelVideos.push(v);
          }
        }
      }

      // Discover additional creators, tourism guides, lifestyle & local channels directly from live search results
      const combinedChannels: YouTubeNewsChannel[] = [...matchedChannels];
      const knownChannelIds = new Set(combinedChannels.map((c) => c.channelId));
      for (const vid of searchVideos) {
        if (combinedChannels.length >= 10) break;
        if (vid.channelId && !knownChannelIds.has(vid.channelId)) {
          knownChannelIds.add(vid.channelId);
          const scopeTag = vid.perspective
            ? formatPerspectiveLabel(vid.perspective)
            : `${areaName || 'Area'} Coverage`;
          combinedChannels.push({
            channelId: vid.channelId,
            name: vid.channelName,
            scopeLabel: scopeTag,
            regionTag: region || 'Creator / Local',
          });
        }
      }

      const placeFilter =
        (kind === 'country' || kind === 'region') && !rawChannelId
          ? (item: YouTubeVideoItem) => titleMatchesNewsArea(item.title, areaName || query, iso3)
          : () => true;
      const relevantSearch = searchVideos.filter(placeFilter);
      const relevantChannels = channelVideos.filter(placeFilter);
      const effectiveChannelVideos =
        relevantChannels.length > 0 ? relevantChannels : channelVideos;

      // For news/economy keep strict area match when available; for tourism/culture/social/all preserve creator vlogs
      const isStrictNewsMode = perspective === 'news' || perspective === 'economy';
      let videos: YouTubeVideoItem[];
      if (isStrictNewsMode) {
        videos =
          relevantSearch.length > 0
            ? relevantSearch
            : searchVideos.length > 0
              ? searchVideos.slice(0, 10)
              : effectiveChannelVideos.slice(0, 10);
      } else if (relevantSearch.length >= 6) {
        // Place area-explicit titles first, followed by creator vlogs returned for this country query
        const seen = new Set(relevantSearch.map((v) => v.videoId));
        const extra = searchVideos.filter((v) => !seen.has(v.videoId));
        videos = [...relevantSearch, ...extra].slice(0, 14);
      } else {
        videos =
          searchVideos.length > 0
            ? searchVideos.slice(0, 14)
            : effectiveChannelVideos.slice(0, 10);
      }

      const payload: YouTubeNewsPayload = {
        contextKey,
        areaName: areaName || query,
        kind,
        perspective,
        query,
        videos,
        channelVideos: effectiveChannelVideos.slice(0, 10),
        channels: combinedChannels,
        fetchedAt: new Date().toISOString(),
      };

      // Only persist full 15m cache when search returned genuine results (avoid sticking transient empty-search fallbacks)
      if (searchVideos.length > 0 || rawChannelId) {
        setBoundedCache(youtubeNewsCache, contextKey, { data: payload, ts: Date.now() }, 220);
      }
      res.json(payload);
    } catch (err) {
      console.error('[LEFATSHE /api/youtube/news error]', err);
      res.status(502).json({ error: 'Unable to load country TV videos right now.' });
    }
  });

  // Base 50m World Atlas TopoJSON cached on server so the PWA service worker caches same-origin geometry cleanly
  const WORLD_ATLAS_UPSTREAM_URLS = [
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json',
    'https://unpkg.com/world-atlas@2/countries-50m.json',
  ];
  const WORLD_ATLAS_CACHE_TTL = 1000 * 60 * 60 * 24; // 24 hours
  let worldAtlasCache: { rawJson: string; ts: number } | null = null;
  let worldAtlasInflight: Promise<string> | null = null;

  app.get('/api/world-atlas', async (_req, res) => {
    try {
      let rawJson: string;
      if (worldAtlasCache && Date.now() - worldAtlasCache.ts < WORLD_ATLAS_CACHE_TTL) {
        rawJson = worldAtlasCache.rawJson;
      } else {
        if (!worldAtlasInflight) {
          worldAtlasInflight = (async () => {
            let lastErr: unknown = null;
            for (const url of WORLD_ATLAS_UPSTREAM_URLS) {
              try {
                const upstream = await fetch(url, {
                  signal: AbortSignal.timeout(10000),
                  headers: {
                    'User-Agent': 'LEFATSHE.WORLD/2.0 (world-atlas-geometry)',
                    Accept: 'application/json',
                  },
                });
                if (!upstream.ok) {
                  lastErr = new Error(`World Atlas upstream ${upstream.status}`);
                  continue;
                }
                const text = await upstream.text();
                if (text.length > 50_000 && text.includes('"Topology"')) {
                  worldAtlasCache = { rawJson: text, ts: Date.now() };
                  return text;
                }
              } catch (err) {
                lastErr = err;
              }
            }
            throw lastErr instanceof Error
              ? lastErr
              : new Error('Unable to fetch World Atlas 50m geometry');
          })().finally(() => {
            worldAtlasInflight = null;
          });
        }
        rawJson = await worldAtlasInflight;
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800'
      );
      res.send(rawJson);
    } catch (err) {
      console.error('[LEFATSHE /api/world-atlas error]', err);
      res.status(502).json({ error: 'Unable to load World Atlas base geometry right now.' });
    }
  });

  // Lightweight 110m World Atlas TopoJSON (~105 KB raw / ~28 KB gzipped) for the landing page globe
  const WORLD_ATLAS_LITE_UPSTREAM_URLS = [
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
    'https://unpkg.com/world-atlas@2/countries-110m.json',
  ];
  let worldAtlasLiteCache: { rawJson: string; ts: number } | null = null;
  let worldAtlasLiteInflight: Promise<string> | null = null;

  app.get('/api/world-atlas-lite', async (_req, res) => {
    try {
      let rawJson: string;
      if (worldAtlasLiteCache && Date.now() - worldAtlasLiteCache.ts < WORLD_ATLAS_CACHE_TTL) {
        rawJson = worldAtlasLiteCache.rawJson;
      } else {
        if (!worldAtlasLiteInflight) {
          worldAtlasLiteInflight = (async () => {
            let lastErr: unknown = null;
            for (const url of WORLD_ATLAS_LITE_UPSTREAM_URLS) {
              try {
                const upstream = await fetch(url, {
                  signal: AbortSignal.timeout(8000),
                  headers: {
                    'User-Agent': 'LEFATSHE.WORLD/2.0 (world-atlas-lite)',
                    Accept: 'application/json',
                  },
                });
                if (!upstream.ok) {
                  lastErr = new Error(`World Atlas lite upstream ${upstream.status}`);
                  continue;
                }
                const text = await upstream.text();
                if (text.length > 20_000 && text.includes('"Topology"')) {
                  worldAtlasLiteCache = { rawJson: text, ts: Date.now() };
                  return text;
                }
              } catch (err) {
                lastErr = err;
              }
            }
            throw lastErr instanceof Error
              ? lastErr
              : new Error('Unable to fetch lightweight World Atlas geometry');
          })().finally(() => {
            worldAtlasLiteInflight = null;
          });
        }
        rawJson = await worldAtlasLiteInflight;
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800'
      );
      res.send(rawJson);
    } catch (err) {
      console.error('[LEFATSHE /api/world-atlas-lite error]', err);
      res.status(502).json({ error: 'Unable to load lightweight World Atlas geometry right now.' });
    }
  });

  // Top 5 Live Radio Stations per Country (Radio Browser Directory + curated verified HTTPS fallback)
  const RADIO_BROWSER_MIRRORS = [
    'https://de1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://fi1.api.radio-browser.info',
  ];
  const RADIO_STATIONS_TTL = 1000 * 60 * 30; // 30 minutes
  const radioStationsCache = new Map<string, { data: CountryRadioPayload; ts: number }>();

  async function queryRadioBrowserMirrors(pathAndQuery: string): Promise<RawRadioBrowserStation[]> {
    for (const mirror of RADIO_BROWSER_MIRRORS) {
      try {
        const res = await fetch(`${mirror}${pathAndQuery}`, {
          signal: AbortSignal.timeout(5000),
          headers: {
            'User-Agent': 'LEFATSHE.WORLD/2.0 (world-atlas-live-radio)',
            Accept: 'application/json',
          },
        });
        if (!res.ok) continue;
        const json = (await res.json()) as unknown;
        if (Array.isArray(json)) {
          return json as RawRadioBrowserStation[];
        }
      } catch {
        // Try next mirror
      }
    }
    return [];
  }

  app.get('/api/radio/stations', async (req, res) => {
    const rawIso2 = sanitizeShortString(req.query.iso2, 16).toUpperCase();
    const rawIso3 = sanitizeShortString(req.query.iso3, 16).toUpperCase();
    const iso2 = /^[A-Z]{2}$/.test(rawIso2) ? rawIso2 : '';
    const iso3 = /^[A-Z]{3}$/.test(rawIso3) ? rawIso3 : '';
    const countryName = sanitizeShortString(req.query.name, 80) || iso2 || iso3;
    const force = req.query.refresh === '1';

    if (!iso2 && !countryName) {
      res.status(400).json({ error: 'Valid country ISO2 code or name is required.' });
      return;
    }

    const cacheKey = `v2:${iso2 || 'XX'}:${iso3 || countryName.toLowerCase()}`;
    const cached = radioStationsCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.ts < RADIO_STATIONS_TTL) {
      res.json(cached.data);
      return;
    }

    try {
      let rawStations: RawRadioBrowserStation[] = [];
      if (/^[A-Z]{2}$/.test(iso2)) {
        rawStations = await queryRadioBrowserMirrors(
          `/json/stations/bycountrycodeexact/${encodeURIComponent(iso2)}?hidebroken=true&order=clickcount&reverse=true&limit=120`
        );
      }

      let ranked = rankAndSelectTopStations(rawStations, {
        iso2,
        countryName,
        limit: DEFAULT_RADIO_STATION_LIMIT,
      });

      // Fallback search by country name if exact ISO2 code returned fewer than 16 playable stations
      if (ranked.length < 16 && countryName && countryName.length >= 3) {
        const byName = await queryRadioBrowserMirrors(
          `/json/stations/bycountry/${encodeURIComponent(countryName)}?hidebroken=true&order=clickcount&reverse=true&limit=90`
        );
        if (byName.length > 0) {
          ranked = rankAndSelectTopStations([...rawStations, ...byName], {
            iso2,
            countryName,
            limit: DEFAULT_RADIO_STATION_LIMIT,
          });
        }
      }

      let source: CountryRadioPayload['source'] = 'radio-browser';
      let stationLimit = DEFAULT_RADIO_STATION_LIMIT;
      if (iso2) {
        const curated = getCuratedFallbackStations(iso2, countryName);
        stationLimit = Math.max(DEFAULT_RADIO_STATION_LIMIT, curated.length);
        if (ranked.length === 0 && curated.length > 0) {
          ranked = curated;
          source = 'curated-fallback';
        } else if (curated.length > 0) {
          // Always prioritize live-verified flagship stations (e.g. Metro FM & YFM 99.2 in ZA) and top up with live Radio Browser stations
          ranked = mergeWithCuratedStations(curated, ranked, stationLimit);
        }
      }

      const payload: CountryRadioPayload = {
        iso2,
        iso3,
        countryName,
        stations: ranked.slice(0, stationLimit),
        source,
        fetchedAt: new Date().toISOString(),
      };

      setBoundedCache(radioStationsCache, cacheKey, { data: payload, ts: Date.now() }, 240);
      res.json(payload);
    } catch (err) {
      console.error('[LEFATSHE /api/radio/stations error]', err);
      const curated = iso2 ? getCuratedFallbackStations(iso2, countryName) : [];
      res.json({
        iso2,
        iso3,
        countryName,
        stations: curated,
        source: 'curated-fallback',
        fetchedAt: new Date().toISOString(),
      } satisfies CountryRadioPayload);
    }
  });

  async function validatePublicStreamTarget(targetUrl: string): Promise<URL | null> {
    if (!isSafeRadioStreamUrl(targetUrl)) return null;
    try {
      const parsed = new URL(targetUrl);
      const records = await dnsLookup(parsed.hostname, { all: true });
      if (!records.length) return null;
      if (records.some((r) => isPrivateOrReservedIp(r.address))) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async function readResponseTextWithLimit(response: Response, maxBytes: number): Promise<string> {
    if (!response.body) return '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    let output = '';
    try {
      while (totalBytes < maxBytes) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        const remaining = maxBytes - totalBytes;
        const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
        totalBytes += slice.byteLength;
        output += decoder.decode(slice, { stream: totalBytes < maxBytes });
        if (totalBytes >= maxBytes) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
      output += decoder.decode();
      return output;
    } finally {
      reader.releaseLock();
    }
  }

  // SSRF-hardened live radio audio relay for HTTP (mixed-content) and CORS-restricted streams
  app.get('/api/radio/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const initialTarget = await validatePublicStreamTarget(rawUrl);
    if (!initialTarget) {
      res.status(400).json({ error: 'Invalid or disallowed radio stream URL.' });
      return;
    }

    const controller = new AbortController();
    const connectTimer = setTimeout(() => controller.abort(), 11_000);
    let clientClosed = false;
    let activeNodeStream: Readable | null = null;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        clearTimeout(connectTimer);
        controller.abort();
        activeNodeStream?.destroy();
      }
    });

    try {
      let currentUrl = initialTarget.toString();
      let upstream: Response | null = null;

      for (let hop = 0; hop < 4; hop++) {
        const response = await fetch(currentUrl, {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            'User-Agent': 'LEFATSHE.WORLD/2.0 (live-radio-relay)',
            Accept: 'audio/*, application/ogg, application/octet-stream, */*;q=0.5',
            'Icy-MetaData': '0',
          },
        });

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          response.body?.cancel().catch(() => {});
          if (!location) {
            upstream = response;
            break;
          }
          const nextResolved = new URL(location, currentUrl).toString();
          const validatedNext = await validatePublicStreamTarget(nextResolved);
          if (!validatedNext) {
            clearTimeout(connectTimer);
            res.status(403).json({ error: 'Blocked redirect to disallowed stream host.' });
            return;
          }
          currentUrl = validatedNext.toString();
          continue;
        }

        upstream = response;
        break;
      }

      clearTimeout(connectTimer);

      if (!upstream || !upstream.ok || !upstream.body) {
        res.status(502).json({ error: 'Radio broadcast stream is temporarily unavailable.' });
        return;
      }

      const rawContentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (
        rawContentType.includes('text/html') ||
        rawContentType.includes('application/json') ||
        rawContentType.includes('text/xml') ||
        rawContentType.includes('application/javascript')
      ) {
        upstream.body.cancel().catch(() => {});
        res.status(415).json({ error: 'Upstream URL did not return an audio broadcast stream.' });
        return;
      }

      const safeContentType =
        rawContentType && (rawContentType.startsWith('audio/') || rawContentType.includes('ogg'))
          ? rawContentType.split(';')[0].trim()
          : 'audio/mpeg';

      res.status(200);
      res.setHeader('Content-Type', safeContentType);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.flushHeaders?.();

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      activeNodeStream = nodeStream;
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      clearTimeout(connectTimer);
      if (!clientClosed && !res.headersSent) {
        console.warn(
          '[LEFATSHE /api/radio/stream error]',
          err instanceof Error ? err.message : String(err)
        );
        res.status(502).json({ error: 'Unable to connect to live radio stream.' });
      }
    }
  });

  // SSRF-hardened Reader View extractor for external links opened inside InAppLinkWindow
  app.get('/api/link-reader', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const validated = await validatePublicStreamTarget(rawUrl);
    if (!validated) {
      res.status(400).json({ error: 'Invalid or disallowed URL for reader view.' });
      return;
    }

    const requestedUrl = validated.toString();
    const cleanHost = validated.hostname.replace(/^www\./i, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      let currentUrl = requestedUrl;
      let upstream: Response | null = null;
      for (let hop = 0; hop < 6; hop++) {
        const response = await fetch(currentUrl, {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept:
              'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          response.body?.cancel().catch(() => {});
          if (!location) {
            upstream = response;
            break;
          }
          const nextUrl = new URL(location, currentUrl).toString();
          const nextValidated = await validatePublicStreamTarget(nextUrl);
          if (!nextValidated) {
            clearTimeout(timer);
            res.status(403).json({ error: 'Blocked redirect to disallowed host.' });
            return;
          }
          currentUrl = nextValidated.toString();
          continue;
        }
        upstream = response;
        break;
      }
      clearTimeout(timer);

      const resolvedHost = (() => {
        try {
          return new URL(currentUrl).hostname.replace(/^www\./i, '');
        } catch {
          return cleanHost;
        }
      })();

      if (!upstream || !upstream.ok) {
        res.setHeader('Cache-Control', 'public, max-age=120');
        res.json({
          requestedUrl,
          url: currentUrl,
          title: resolvedHost,
          description: '',
          siteName: resolvedHost,
          headings: [],
          paragraphs: [],
          frameBlockedHint: true,
          partial: true,
          statusCode: upstream?.status ?? 0,
          blockedReason:
            upstream && (upstream.status === 401 || upstream.status === 403 || upstream.status === 429)
              ? `${resolvedHost} requires a direct browser session (HTTP ${upstream.status}). Use "Launch Full Portal in New Tab" below to open the live page directly.`
              : `Live preview for ${resolvedHost} could not be fetched directly. Open it in a new browser tab for full access.`,
        });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml') && !contentType.includes('text/plain')) {
        upstream.body?.cancel().catch(() => {});
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json({
          requestedUrl,
          url: currentUrl,
          title: resolvedHost,
          description: `Direct document or structured feed (${contentType.split(';')[0]}).`,
          siteName: resolvedHost,
          headings: [],
          paragraphs: [],
          frameBlockedHint: false,
          partial: true,
          statusCode: upstream.status,
          blockedReason:
            'This link serves a downloadable file or structured data feed. Open it directly in a new tab to view or download.',
        });
        return;
      }

      const html = (await readResponseTextWithLimit(upstream, 512_000)).slice(0, 400_000);
      const decodeEntities = (input: string) =>
        input
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/&quot;/gi, '"')
          .replace(/&#39;|&apos;/gi, "'")
          .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
          .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
          .replace(/\s+/g, ' ')
          .trim();

      const extractMeta = (attr: 'name' | 'property', key: string): string => {
        const re1 = new RegExp(
          `<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["']`,
          'i'
        );
        const re2 = new RegExp(
          `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["']`,
          'i'
        );
        const m = html.match(re1) || html.match(re2);
        return m ? decodeEntities(m[1]) : '';
      };

      const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title =
        extractMeta('property', 'og:title') ||
        extractMeta('name', 'twitter:title') ||
        (titleTagMatch ? decodeEntities(titleTagMatch[1]) : '') ||
        resolvedHost;

      let description =
        extractMeta('property', 'og:description') ||
        extractMeta('name', 'description') ||
        extractMeta('name', 'twitter:description');

      if (!description) {
        const ldMatch = html.match(/"description"\s*:\s*"([^"]{24,500})"/i);
        if (ldMatch) {
          description = decodeEntities(ldMatch[1].replace(/\\n/g, ' ').replace(/\\"/g, '"'));
        }
      }

      const siteName = extractMeta('property', 'og:site_name') || resolvedHost;

      const cleanedHtml = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

      const headings: string[] = [];
      const hRegex = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi;
      let hm: RegExpExecArray | null;
      while ((hm = hRegex.exec(cleanedHtml)) !== null && headings.length < 10) {
        const text = decodeEntities(hm[1].replace(/<[^>]+>/g, ' '));
        if (text.length >= 6 && text.length <= 160 && text !== title && !headings.includes(text)) {
          headings.push(text);
        }
      }

      const paragraphs: string[] = [];
      const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
      let m: RegExpExecArray | null;
      while ((m = pRegex.exec(cleanedHtml)) !== null && paragraphs.length < 32) {
        const text = decodeEntities(m[1].replace(/<[^>]+>/g, ' '));
        if (text.length >= 35 && !paragraphs.includes(text)) {
          paragraphs.push(text);
        }
      }

      // Supplement with substantive list items if paragraph body is sparse (common on data portals)
      if (paragraphs.length < 3) {
        const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
        let lm: RegExpExecArray | null;
        while ((lm = liRegex.exec(cleanedHtml)) !== null && paragraphs.length < 12) {
          const text = decodeEntities(lm[1].replace(/<[^>]+>/g, ' '));
          if (text.length >= 48 && text.length <= 360 && !paragraphs.includes(text)) {
            paragraphs.push(text);
          }
        }
      }

      const xfo = (upstream.headers.get('x-frame-options') || '').toLowerCase();
      const csp = (upstream.headers.get('content-security-policy') || '').toLowerCase();
      const frameBlockedHint =
        xfo.includes('deny') || xfo.includes('sameorigin') || csp.includes('frame-ancestors');

      const partial = paragraphs.length === 0;
      const blockedReason = partial
        ? `${siteName} loads its interactive tables, charts, or search results dynamically in the browser. Open the official portal in a new tab to explore the full live view.`
        : undefined;

      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({
        requestedUrl,
        url: currentUrl,
        title,
        description,
        siteName,
        headings,
        paragraphs,
        frameBlockedHint,
        partial,
        statusCode: upstream.status,
        blockedReason,
      });
    } catch {
      clearTimeout(timer);
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({
        requestedUrl,
        url: requestedUrl,
        title: cleanHost,
        description: '',
        siteName: cleanHost,
        headings: [],
        paragraphs: [],
        frameBlockedHint: true,
        partial: true,
        statusCode: 0,
        blockedReason: `Timed out while fetching a reader preview from ${cleanHost}. Open the official portal directly in a new tab.`,
      });
    }
  });

  // Live ECB foreign exchange rates (USD base). Revalidate at least daily, and every 30 minutes.
  let cachedFxPayload: {
    base: string;
    date: string;
    rates: Record<string, number>;
    source: 'ecb-live' | 'fallback';
    fetchedAtMs: number;
  } | null = null;

  app.get('/api/fx-rates', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const FX_TTL_MS = 1000 * 60 * 30;
    const FX_MAX_AGE_MS = 1000 * 60 * 60 * 24;
    const cacheAgeMs = cachedFxPayload ? Date.now() - cachedFxPayload.fetchedAtMs : Number.POSITIVE_INFINITY;
    if (
      !forceRefresh &&
      cachedFxPayload &&
      cacheAgeMs < FX_TTL_MS &&
      cacheAgeMs < FX_MAX_AGE_MS
    ) {
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.json({
        base: cachedFxPayload.base,
        date: cachedFxPayload.date,
        rates: cachedFxPayload.rates,
        source: cachedFxPayload.source,
      });
      return;
    }

    try {
      const upstream = await fetch('https://api.frankfurter.dev/v1/latest?from=USD', {
        signal: AbortSignal.timeout(5000),
        headers: { Accept: 'application/json' },
      });
      if (upstream.ok) {
        const json = (await upstream.json()) as {
          base?: string;
          date?: string;
          rates?: Record<string, number>;
        };
        if (json.rates && typeof json.rates === 'object' && Object.keys(json.rates).length > 5) {
          cachedFxPayload = {
            base: json.base || 'USD',
            date: json.date || new Date().toISOString().slice(0, 10),
            rates: { USD: 1, ...json.rates },
            source: 'ecb-live',
            fetchedAtMs: Date.now(),
          };
          res.setHeader('Cache-Control', 'public, max-age=900');
          res.json({
            base: cachedFxPayload.base,
            date: cachedFxPayload.date,
            rates: cachedFxPayload.rates,
            source: cachedFxPayload.source,
          });
          return;
        }
      }
    } catch {
      // Fall through to cached or static fallback
    }

    if (cachedFxPayload) {
      res.json({
        base: cachedFxPayload.base,
        date: cachedFxPayload.date,
        rates: cachedFxPayload.rates,
        source: cachedFxPayload.source,
      });
      return;
    }

    const { FALLBACK_FX_RATES_PER_USD } = await import('./src/utils/dailyDesk.ts');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      base: 'USD',
      date: new Date().toISOString().slice(0, 10),
      rates: { ...FALLBACK_FX_RATES_PER_USD },
      source: 'fallback',
    });
  });

  // 100% Free, Keyless Public Places & Landmarks (OpenStreetMap Nominatim + Wikipedia GeoSearch)
  const publicPlacesCache = new Map<
    string,
    { data: Awaited<ReturnType<typeof fetchPublicPlacesForCountry>>; ts: number }
  >();
  const PUBLIC_PLACES_TTL = 1000 * 60 * 30; // 30 minutes

  app.get('/api/public-places', async (req, res) => {
    const countryName = sanitizeShortString(req.query.country, 80);
    const capital = sanitizeShortString(req.query.capital, 80);
    const iso2 = sanitizeShortString(req.query.iso2, 4);
    const topic = sanitizeShortString(req.query.topic, 32) || 'landmarks';
    const customQuery = sanitizeShortString(req.query.q, 120);
    const latitude = clampNumber(req.query.lat, -90, 90);
    const longitude = clampNumber(req.query.lng ?? req.query.lon, -180, 180);

    if (!countryName) {
      res.status(400).json({ error: 'Country name is required.' });
      return;
    }

    const cacheKey = `${countryName.toLowerCase()}|${capital.toLowerCase()}|${iso2.toLowerCase()}|${topic.toLowerCase()}|${customQuery.toLowerCase()}|${latitude !== null ? latitude.toFixed(2) : 'na'}|${longitude !== null ? longitude.toFixed(2) : 'na'}`;
    const cached = publicPlacesCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < PUBLIC_PLACES_TTL) {
      res.json(cached.data);
      return;
    }

    try {
      const payload = await fetchPublicPlacesForCountry({
        countryName,
        capital,
        iso2,
        topic,
        customQuery,
        latitude,
        longitude,
      });
      setBoundedCache(publicPlacesCache, cacheKey, { data: payload, ts: Date.now() }, 240);
      res.json(payload);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load public OpenStreetMap & Wikipedia places.';
      console.error('[LEFATSHE.WORLD /api/public-places error]', err);
      res.status(502).json({ error: message });
    }
  });

  if (withFrontend) {
    if (!IS_PROD) {
      const { createServer: createViteServer } = await import('vite');
      const disableHmr = process.env.DISABLE_HMR === 'true';
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr
            ? false
            : httpServer
              ? { server: httpServer }
              : false,
          ws: httpServer ? { server: httpServer } : false,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isDirectRun = (() => {
  const entry = process.argv[1];
  if (!entry || process.env.VERCEL) return false;
  try {
    return path.resolve(entry) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  const httpServer = http.createServer();
  createExpressApp({ withFrontend: true, httpServer })
    .then((app) => {
      httpServer.on('request', app);
      httpServer.listen(PORT, '0.0.0.0', () => {
        console.log(`LEFATSHE.WORLD server running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start LEFATSHE.WORLD server:', err);
      process.exit(1);
    });
}
