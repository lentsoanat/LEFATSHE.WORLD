import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { loadWorldBankOverviewFromUpstream } from './src/services/dataService.ts';
import {
  countDisruptionsByCategory,
  deduplicateDisruptions,
  normalizeEonetEvents,
  normalizeGdacsEvents,
  normalizeUsgsEvents,
  type RawEonetPayload,
  type RawGdacsPayload,
  type RawUsgsPayload,
} from './src/utils/weatherDisruptions.ts';
import {
  parseGrokipediaHtml,
  parseWikipediaExtract,
} from './src/utils/encyclopediaParser.ts';
import {
  deriveOceanTurmoilFromDisruptions,
  extractOceanTurmoilFromRssItems,
  mergeOceanTurmoilEvents,
  normalizeNewsTurmoilEvents,
} from './src/utils/oceanTurmoil.ts';
import {
  classifyFeedHeadlineTarget,
  formatOfficialMetricValue,
} from './src/utils/officialSources.ts';
import {
  buildYouTubeNewsQuery,
  getNewsChannelsForContext,
  isValidYouTubeChannelId,
  parseYouTubeChannelRss,
  parseYouTubeInitialDataVideos,
} from './src/utils/youtubeNews.ts';
import type {
  CountryLiveFeedItem,
  CountryLiveFeedPayload,
  CountryOfficialStatsPayload,
  OfficialAgencyStatus,
  OfficialStatMetric,
  YouTubeNewsChannel,
  YouTubeNewsContextKind,
  YouTubeNewsPayload,
  YouTubeVideoItem,
} from './src/types/atlas.ts';
import {
  AI_POST_PATHS,
  aiPostRateLimiter,
  clientIpFromHeaders,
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

interface GroundingWebChunk {
  web?: {
    uri?: string;
    title?: string;
  };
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

function extractGroundingSources(response: {
  candidates?: Array<{ groundingMetadata?: { groundingChunks?: unknown[] } }>;
}): Array<{ title: string; uri: string }> {
  const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ??
    []) as GroundingWebChunk[];
  const seenUris = new Set<string>();
  const sources: Array<{ title: string; uri: string }> = [];
  for (const chunk of rawChunks) {
    const uri = chunk.web?.uri?.trim();
    if (!uri || !isSafeHttpUrl(uri) || seenUris.has(uri)) continue;
    seenUris.add(uri);
    const fallbackTitle = (() => {
      try {
        return new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        return uri;
      }
    })();
    sources.push({
      title: chunk.web?.title?.trim() || fallbackTitle,
      uri,
    });
  }
  return sources;
}

function extractJsonObject<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
  } catch {
    return null;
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

function buildDeterministicSentimentSeries(
  horizon: string,
  topics: Array<{ title: string; category: string; sentiment: 'positive' | 'neutral' | 'negative' }>
) {
  const labelsByHorizon: Record<string, string[]> = {
    '24h': ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'],
    '7d': ['6d ago', '5d ago', '4d ago', '3d ago', '2d ago', 'Yesterday', 'Today'],
    '30d': ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Recent', 'Now'],
    '1y': ['Q2 2025', 'Q3 2025', 'Q4 2025', 'Q1 2026', 'Apr 2026', 'Now'],
    '5y': ['2022', '2023', '2024', '2025', '2026'],
  };
  const labels = labelsByHorizon[horizon] ?? labelsByHorizon['30d'];
  const total = Math.max(1, topics.length);
  const posCount = topics.filter((t) => t.sentiment === 'positive').length;
  const negCount = topics.filter((t) => t.sentiment === 'negative').length;
  const basePos = Math.round((posCount / total) * 58 + 22);
  const baseNeg = Math.round((negCount / total) * 44 + 10);

  return labels.map((period, idx) => {
    const wave = Math.round(Math.sin((idx + 1) * 1.15) * 6);
    const positive = Math.max(12, Math.min(78, basePos + wave));
    const negative = Math.max(6, Math.min(55, baseNeg - Math.round(wave * 0.5)));
    const neutral = Math.max(8, 100 - positive - negative);
    const normSum = positive + neutral + negative;
    const pNorm = Math.round((positive / normSum) * 100);
    const nNorm = Math.round((neutral / normSum) * 100);
    const negNorm = Math.max(0, 100 - pNorm - nNorm);
    const topicRef = topics[idx % Math.max(1, topics.length)];
    return {
      period,
      positive: pNorm,
      neutral: nNorm,
      negative: negNorm,
      searchVolumeIndex: Math.max(38, Math.min(96, 56 + ((idx * 11 + posCount * 5) % 36))),
      driverNote: topicRef ? `${topicRef.category}: ${topicRef.title.slice(0, 46)}` : 'Tech & industry momentum',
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
  const topics = filteredNews.slice(0, 8).map((item, idx) => {
    const category = classifyTechBusinessCategory(item.title);
    const scored = scoreBusinessHeadlineSentiment(item.title);
    return {
      title: item.title,
      trafficLabel: idx < 2 ? 'High Industry Interest' : idx < 5 ? 'Rising Business Signal' : 'Active Sector Topic',
      category,
      sentiment: scored.sentiment,
      sentimentScore: scored.score,
      summary: `Reported by ${item.sourceName} — tracking ${category.toLowerCase()} and commercial developments in ${countryName}.`,
      relatedQueries: [
        `${countryName} ${category.split(' ')[0]}`,
        `${countryName} investment`,
        `${countryName} tech`,
      ],
      sourceUrl: item.link,
      publishedAt: item.pubDate,
    };
  });

  const avgScore =
    topics.length > 0
      ? Math.round(topics.reduce((acc, t) => acc + t.sentimentScore, 0) / topics.length)
      : 12;
  const overallSentiment: 'positive' | 'neutral' | 'negative' =
    avgScore >= 14 ? 'positive' : avgScore <= -14 ? 'negative' : 'neutral';

  const sentimentSeries = buildDeterministicSentimentSeries(horizon, topics);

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
        ? `Tracking ${topics.length} live tech, AI, industry, and business opportunity signals across ${countryName} (${horizon}), led by ${topics[0].category}.`
        : `Monitoring tech, AI, and commercial developments across ${countryName} (${subregion || 'Global'}).`,
    topics,
    sentimentSeries,
    subregionHotspots:
      topics.length > 0
        ? [
            {
              region: subregion || countryName,
              interestIndex: 86,
              topTopic: topics[0].category,
            },
            {
              region: `${countryName} Innovation Corridors`,
              interestIndex: 74,
              topTopic: topics[1]?.category ?? 'Business & Investment',
            },
          ]
        : [],
    feedSource: `Live Tech, AI & Industry News Feed (${countryName})`,
    sources: uniqueSources,
    generatedAt: new Date().toISOString(),
  };
}

function clampNumber(val: unknown, min: number, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.max(min, Math.min(max, val));
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Lightweight in-memory server cache for briefings (1 hour TTL) and country metadata (12 hour TTL)
const briefingCache = new Map<
  string,
  { content: string; sources: Array<{ title: string; uri: string }>; generatedAt: string; ts: number }
>();
const BRIEFING_CACHE_TTL = 1000 * 60 * 60;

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
  const gdacsUrl =
    'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;TS;FL;DR;WF;VO&alertlevel=Green;Orange;Red&limit=40';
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
    fetch(gdacsUrl, { signal: AbortSignal.timeout(7000), headers }).then((r) =>
      r.ok ? (r.json() as Promise<RawGdacsPayload>) : Promise.reject(new Error(`GDACS ${r.status}`))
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
    const parsed = normalizeGdacsEvents(gdacsRes.value);
    if (parsed.length > 0) sourcesUsed.push('GDACS (UN / European Commission)');
    combined.push(...parsed);
  }
  if (usgsRes.status === 'fulfilled') {
    const parsed = normalizeUsgsEvents(usgsRes.value, 5.2);
    if (parsed.length > 0) sourcesUsed.push('USGS Earthquake Hazards');
    combined.push(...parsed);
  }

  const events = deduplicateDisruptions(combined, 56);
  const countsByCategory = countDisruptionsByCategory(events);

  return {
    events,
    countsByCategory,
    sourcesUsed,
    fetchedAt: new Date().toISOString(),
  };
}

const OCEAN_TURMOIL_TTL = 1000 * 60 * 10; // 10 minutes
const GEMINI_QUOTA_COOLDOWN_MS = 1000 * 60 * 5; // 5-minute global backoff if both models hit 429
let oceanTurmoilCache: { data: unknown; ts: number } | null = null;
let geminiGlobalQuotaCooldownUntil = 0;

class GeminiQuotaExhaustedError extends Error {
  constructor(message = 'Gemini API quota reached (429 RESOURCE_EXHAUSTED).') {
    super(message);
    this.name = 'GeminiQuotaExhaustedError';
  }
}

function isGeminiQuotaError(err: unknown): boolean {
  if (err instanceof GeminiQuotaExhaustedError) return true;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const status =
    (err as { status?: number; code?: number } | null)?.status ??
    (err as { status?: number; code?: number } | null)?.code;
  return (
    status === 429 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('"code":429') ||
    msg.includes('exceeded your current quota')
  );
}

/**
 * Shared Gemini caller across all TerraPulse / LEFATSHE.WORLD endpoints:
 * - Uses ThinkingLevel.LOW on gemini-4-hydrogen to conserve token quota
 * - Automatically falls back to gemini-3.1-flash-lite on 429 RESOURCE_EXHAUSTED
 * - Engages a short global cooldown if both models report quota exhaustion
 */
async function generateGeminiGroundedContent(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    useSearch?: boolean;
  }
) {
  if (Date.now() < geminiGlobalQuotaCooldownUntil) {
    throw new GeminiQuotaExhaustedError();
  }

  const candidateModels: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];

  for (let i = 0; i < candidateModels.length; i++) {
    const { model, thinkingLevel } = candidateModels[i];
    try {
      return await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          ...(params.useSearch !== false ? { tools: [{ googleSearch: {} }] } : {}),
          thinkingConfig: { thinkingLevel },
        },
      });
    } catch (err) {
      if (isGeminiQuotaError(err)) {
        if (i < candidateModels.length - 1) continue;
        geminiGlobalQuotaCooldownUntil = Date.now() + GEMINI_QUOTA_COOLDOWN_MS;
        throw new GeminiQuotaExhaustedError();
      }
      throw err;
    }
  }

  throw new GeminiQuotaExhaustedError();
}

async function fetchLiveOceanTurmoil() {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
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

  // 2. Live 24–48h Global Maritime / Ocean Turmoil News via Gemini Google Search Grounding
  const ai = getGeminiClient();
  const geminiNewsPromise = (async () => {
    if (!ai) return null;

    const prompt = [
      `Today is ${todayIso} (UTC ${now.toISOString()}).`,
      `Search the web for VERIFIED real-world oceanic, marine, and coastal turmoil events that occurred or remained actively reported in the news within the LAST 24 TO 48 HOURS worldwide.`,
      `Specifically look for:`,
      `1. Tsunami warnings, tsunami advisories, or offshore tsunami-generating earthquakes`,
      `2. Active tropical cyclones, hurricanes, typhoons, or severe tropical storms over ocean basins`,
      `3. Major coastal storm surges, severe marine gale/high-surf warnings, or destructive coastal wave flooding`,
      `4. Submarine volcanic eruptions or strong offshore sea earthquakes (M5.5+)`,
      `ONLY report REAL events verified in the last 24–48 hours. If global seas are largely calm with few or zero major marine events, return only the real ones (or an empty array if truly none). NEVER fabricate or recycle old historical storms.`,
      `Return ONLY a valid JSON object matching this exact schema (no prose outside the JSON):`,
      `{`,
      `  "briefSummary": "One crisp factual sentence summarizing real global ocean and coastal turmoil conditions over the last 24–48 hours.",`,
      `  "events": [`,
      `    {`,
      `      "title": "Short event name (e.g., Tropical Cyclone X or Japan Tsunami Advisory)",`,
      `      "kind": "tsunami | cyclone | storm_surge | marine_gale | seismic_sea",`,
      `      "lon": 141.5,`,
      `      "lat": 37.2,`,
      `      "radiusDeg": 12,`,
      `      "intensity": 0.85,`,
      `      "headline": "Concise factual news headline from the last 24–48h",`,
      `      "summary": "1–2 sentence factual summary of sea conditions and coastal impact.",`,
      `      "region": "Ocean basin or affected coastline",`,
      `      "hoursAgo": 6,`,
      `      "sourceName": "News outlet or meteorological agency"`,
      `    }`,
      `  ]`,
      `}`,
    ].join('\n');

    try {
      const response = await generateGeminiGroundedContent(ai, {
        contents: prompt,
        systemInstruction:
          'You are a marine meteorologist and ocean-hazards news desk analyst. Use Google Search to verify strictly factual oceanic and coastal events from the last 24 to 48 hours. Output strict JSON only. Never invent fake tsunamis or cyclones.',
      });

      const parsed = extractJsonObject<{
        briefSummary?: unknown;
        events?: unknown[];
      }>(response.text ?? '');
      const groundingSources = extractGroundingSources(response);
      const normalized = normalizeNewsTurmoilEvents(parsed?.events ?? [], now.getTime(), windowHours);

      if (groundingSources.length > 0) {
        normalized.forEach((ev, idx) => {
          if (!ev.sourceUrl) {
            const matched = groundingSources[idx % groundingSources.length];
            if (matched) ev.sourceUrl = matched.uri;
          }
        });
      }

      return {
        briefSummary:
          typeof parsed?.briefSummary === 'string' && parsed.briefSummary.trim()
            ? stripHtmlTags(parsed.briefSummary).slice(0, 260)
            : '',
        events: normalized,
        sources: groundingSources,
      };
    } catch (err) {
      if (isGeminiQuotaError(err)) {
        console.warn(
          '[LEFATSHE.WORLD /api/ocean-turmoil] Gemini search grounding temporarily paused due to API quota (429); continuing with live NASA EONET, GDACS, USGS, and 48h Maritime News RSS feeds.'
        );
        return null;
      }
      console.warn(
        '[LEFATSHE.WORLD /api/ocean-turmoil] Gemini news grounding unavailable:',
        err instanceof Error ? err.message : String(err)
      );
      return null;
    }
  })();

  // 3. Live 48h Google News RSS maritime headlines for verified news-informed turmoil & citations
  const rssPromise = fetchGoogleNewsRss(
    '(tsunami OR cyclone OR typhoon OR hurricane OR "storm surge" OR "high surf warning") when:2d',
    12
  );

  const [disruptionsRes, newsRes, rssRes] = await Promise.allSettled([
    disruptionsPromise,
    geminiNewsPromise,
    rssPromise,
  ]);

  const telemetryDisruptions =
    disruptionsRes.status === 'fulfilled' ? disruptionsRes.value.events : [];
  const telemetryTurmoil = deriveOceanTurmoilFromDisruptions(
    telemetryDisruptions,
    windowHours,
    now.getTime()
  );

  const newsData = newsRes.status === 'fulfilled' ? newsRes.value : null;
  const geminiNewsEvents = newsData?.events ?? [];
  const rssItems = rssRes.status === 'fulfilled' ? rssRes.value : [];
  const rssNewsEvents = extractOceanTurmoilFromRssItems(rssItems, now.getTime(), windowHours);

  const combinedNewsEvents = [...geminiNewsEvents, ...rssNewsEvents];
  const merged = mergeOceanTurmoilEvents(combinedNewsEvents, telemetryTurmoil, 12);

  const sourcesUsed: string[] = [];
  if (newsData && (newsData.sources.length > 0 || geminiNewsEvents.length > 0)) {
    sourcesUsed.push('24–48h Global Marine News (Search Grounded)');
  }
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
  for (const s of newsData?.sources ?? []) addSource(s.title, s.uri);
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
    briefSummary: newsData?.briefSummary || fallbackBrief,
    windowHours,
    sources: allSources.slice(0, 12),
    sourcesUsed,
    fetchedAt: now.toISOString(),
  };
}

export async function createExpressApp(options?: { withFrontend?: boolean }) {
  const withFrontend = options?.withFrontend !== false;
  const app = express();
  app.use(express.json({ limit: '64kb' }));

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
            'Live AI briefings are temporarily rate-limited so the shared quota stays available. World Bank statistics, search, and compare keep working. Try again shortly.',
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
          if (res.statusCode < 400) {
            res.set(
              'Cache-Control',
              `public, max-age=30, s-maxage=${seconds}, stale-while-revalidate=120`
            );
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
      const data = await loadWorldBankOverviewFromUpstream();
      if (data.failedCodes.length === 0) {
        overviewMetricsCache.data = data;
        overviewMetricsCache.ts = Date.now();
      }
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load World Bank overview.';
      console.error('[LEFATSHE.WORLD /api/overview-metrics error]', err);
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      service: 'LEFATSHE.WORLD',
      timestamp: new Date().toISOString(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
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
    const rawSource = sanitizeShortString(req.query.source, 32);
    const source: 'grokipedia' | 'grokipedia-history' | 'wikipedia' | 'wikipedia-history' =
      rawSource === 'grokipedia' ||
      rawSource === 'grokipedia-history' ||
      rawSource === 'wikipedia' ||
      rawSource === 'wikipedia-history'
        ? rawSource
        : 'wikipedia';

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
          error: `No Grokipedia article found for ${countryName}. Switch to Wikipedia or Wikipedia History inside this window.`,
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
      const message = err instanceof Error ? err.message : 'Unable to fetch encyclopedia article.';
      console.error('[LEFATSHE.WORLD /api/encyclopedia-reader error]', err);
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/country-dossier/:iso3', async (req, res) => {
    const iso3 = sanitizeShortString(req.params.iso3, 8).toUpperCase();
    const countryName = sanitizeShortString(req.query.name, 100);
    const officialName = sanitizeShortString(req.query.officialName, 140);
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const force = req.query.refresh === '1';

    if (!/^[A-Z]{2,3}$/.test(iso3) || !countryName) {
      res.status(400).json({ error: 'Valid iso3 and country name are required.' });
      return;
    }

    const cached = dossierCache.get(iso3);
    if (!force && cached && Date.now() - cached.ts < DOSSIER_CACHE_TTL) {
      res.json(cached.data);
      return;
    }

    const [wikiRes, weatherRes] = await Promise.allSettled([
      fetchWikipediaSummary(countryName, officialName || undefined),
      Number.isFinite(lat) && Number.isFinite(lon)
        ? fetchOpenMeteoWeather(lat, lon)
        : Promise.resolve(null),
    ]);

    const payload = {
      iso3,
      wikipedia: wikiRes.status === 'fulfilled' ? wikiRes.value : null,
      weather: weatherRes.status === 'fulfilled' ? weatherRes.value : null,
      fetchedAt: new Date().toISOString(),
    };

    dossierCache.set(iso3, { data: payload, ts: Date.now() });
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

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Live 2026 Briefing is unavailable because GEMINI_API_KEY is not configured in the server environment.',
        });
        return;
      }

      const prompt = [
        `Prepare a concise, factual 2026 economic and geopolitical intelligence briefing for ${countryName} (${iso3}, subregion: ${subregion || 'N/A'}, capital: ${capital || 'N/A'}).`,
        `Latest World Bank baseline context: Nominal GDP ${gdpDisplay || 'N/A'}, Population ${populationDisplay || 'N/A'}, Annual GDP Growth ${gdpGrowthDisplay || 'N/A'}.`,
        `Use Google Search to retrieve verified 2025–2026 developments and structure the brief cleanly into four short Markdown sections with clear headings:`,
        `### 2026 Economic Outlook`,
        `Summarize IMF, World Bank, AfDB, or central bank 2026 GDP growth forecasts, inflation/currency trajectory, and fiscal priorities.`,
        `### Major Growth Industries`,
        `Highlight 3–4 leading sectors driving expansion right now (e.g., energy, mining, fintech, agriculture, tourism, logistics, manufacturing).`,
        `### Key Exports & Trade Corridors`,
        `Identify top export commodities/services and primary trading partners or regional trade initiatives (such as AfCFTA or major corridors).`,
        `### Demographic & Labor Dynamics`,
        `Note current urbanization, youth employment initiatives, or workforce shifts shaping 2026.`,
        `Keep the tone objective, analytical, and editorial (approx. 260–340 words total). Do not invent figures; state clearly if projections vary.`,
      ].join('\n\n');

      const response = await generateGeminiGroundedContent(ai, {
        contents: prompt,
        systemInstruction:
          'You are a senior macroeconomic and geopolitical research analyst writing concise, factual country intelligence briefs backed by current web sources. Never fabricate statistics.',
      });

      const content = response.text?.trim() ?? '';
      if (!content) {
        res.status(502).json({ error: 'Received an empty briefing response from Gemini.' });
        return;
      }

      const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ??
        []) as GroundingWebChunk[];

      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri?.trim();
        if (!uri || !isSafeHttpUrl(uri) || seenUris.has(uri)) continue;
        seenUris.add(uri);
        const fallbackTitle = (() => {
          try {
            return new URL(uri).hostname.replace(/^www\./, '');
          } catch {
            return uri;
          }
        })();
        sources.push({
          title: chunk.web?.title?.trim() || fallbackTitle,
          uri,
        });
      }

      const generatedAt = new Date().toISOString();
      briefingCache.set(iso3, { content, sources, generatedAt, ts: Date.now() });

      res.json({
        iso3,
        countryName,
        content,
        sources,
        generatedAt,
      });
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to generate live 2026 intelligence brief.';

      if (isGeminiQuotaError(err)) {
        console.warn('[TerraPulse /api/briefing] Gemini API quota reached (429).');
        res.status(429).json({
          error:
            'Gemini API rate limit or quota has been reached. You can check quota limits or select a billing-enabled API key in Settings > Secrets, then retry.',
        });
        return;
      }
      console.error('[TerraPulse /api/briefing error]', err);

      if (
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('API_KEY_INVALID') ||
        rawMessage.includes('"code":403')
      ) {
        res.status(403).json({
          error:
            'Gemini API key is missing or unauthorized. Please verify your API key in Settings > Secrets.',
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to complete the live 2026 web-grounded briefing right now. Please try again.',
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
        worldBankContext?: unknown;
        forceRefresh?: unknown;
      };

      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      const sectorId = sanitizeShortString(body.sectorId, 32).toLowerCase();
      const worldBankContext = sanitizeShortString(body.worldBankContext, 500);
      const forceRefresh = body.forceRefresh === true;

      const sectorDef = SECTOR_DEFINITIONS[sectorId];
      if (!countryName || !/^[A-Z]{2,3}$/.test(iso3) || !sectorDef) {
        res.status(400).json({ error: 'Valid countryName, ISO3 code, and sectorId are required.' });
        return;
      }

      const cacheKey = `${iso3}:${sectorId}`;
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

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Live industry intelligence is unavailable because GEMINI_API_KEY is not configured in the server environment.',
        });
        return;
      }

      const prompt = [
        `Prepare an up-to-date 2025–2026 industry deep-dive for ${countryName} (${iso3}, ${subregion || 'Global'}) covering: ${sectorDef.label}.`,
        worldBankContext ? `Latest official World Bank baseline indicators: ${worldBankContext}.` : '',
        sectorDef.focusInstructions,
        `Use Google Search to retrieve the latest verified 2025–2026 performance data, official statistics, company announcements, and market trends. Structure your analysis into four crisp Markdown sections:`,
        `### Current Performance & Latest Data (2025–2026)`,
        `### Key Players, Projects & Capacity`,
        `### Policy Catalysts & Structural Tailwinds`,
        `### Key Headwinds & Outlook`,
        `Keep the tone analytical, data-driven, and concise (approx. 300–400 words). Never invent or estimate statistics; if official sub-sector numbers are scarce for ${countryName}, explicitly note that and report the closest verified developments.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await generateGeminiGroundedContent(ai, {
        contents: prompt,
        systemInstruction:
          'You are a senior industrial and macroeconomic research analyst producing factual country sector deep-dives grounded in current web sources. Never fabricate figures.',
      });

      const content = response.text?.trim() ?? '';
      if (!content) {
        res.status(502).json({ error: 'Received an empty sector report response from Gemini.' });
        return;
      }

      const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ??
        []) as GroundingWebChunk[];

      const seenUris = new Set<string>();
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri?.trim();
        if (!uri || !isSafeHttpUrl(uri) || seenUris.has(uri)) continue;
        seenUris.add(uri);
        const fallbackTitle = (() => {
          try {
            return new URL(uri).hostname.replace(/^www\./, '');
          } catch {
            return uri;
          }
        })();
        sources.push({
          title: chunk.web?.title?.trim() || fallbackTitle,
          uri,
        });
      }

      const generatedAt = new Date().toISOString();
      sectorCache.set(cacheKey, {
        sectorLabel: sectorDef.label,
        content,
        sources,
        generatedAt,
        ts: Date.now(),
      });

      res.json({
        iso3,
        countryName,
        sectorId,
        sectorLabel: sectorDef.label,
        content,
        sources,
        generatedAt,
      });
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : 'Unable to generate live industry deep-dive.';

      if (isGeminiQuotaError(err)) {
        console.warn('[TerraPulse /api/sector-deep-dive] Gemini API quota reached (429).');
        res.status(429).json({
          error:
            'Gemini API rate limit or quota has been reached. Check quota limits or select a billing-enabled API key in Settings > Secrets, then retry.',
        });
        return;
      }
      console.error('[TerraPulse /api/sector-deep-dive error]', err);

      if (
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('API_KEY_INVALID') ||
        rawMessage.includes('"code":403')
      ) {
        res.status(403).json({
          error:
            'Gemini API key is missing or unauthorized. Please verify your API key in Settings > Secrets.',
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to complete the live search-grounded sector deep-dive right now. Please try again.',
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
      const ai = getGeminiClient();

      if (!ai) {
        // Return grounded baseline cleanly if GEMINI_API_KEY is absent
        const fallback = {
          iso3,
          countryName,
          populationPenetrationPct: base?.populationAdoptionPct ?? null,
          enterprisePenetrationPct: base?.enterpriseAdoptionPct ?? null,
          activeUsageMomPct: base ? Number((base.yoyGrowthPct ? base.yoyGrowthPct / 12 : 3.2).toFixed(1)) : null,
          activeUsageYoyPct: base?.yoyGrowthPct ?? null,
          readinessIndex: base?.readinessIndex ?? null,
          infrastructureScore: base ? Number(Math.max(10, Math.min(98, base.readinessIndex! - 3.5)).toFixed(1)) : null,
          categoryMix: { consumerPct: 54, enterprisePct: 30, developerPct: 16 },
          regionalHubs: [subregion || 'National Capital'],
          topUseCases: ['Consumer productivity & search', 'Fintech & customer support automation', 'Education & language tools'],
          policyHighlights: 'National digital transformation and AI governance frameworks under active implementation.',
          takeaway: `${countryName} tracks at ${base?.readinessIndex?.toFixed(1) ?? 'N/A'}/100 on the Oxford Insights AI Readiness benchmark.`,
          dataYear: String(base?.year ?? 2025),
          sources: [
            { title: 'Oxford Insights Government AI Readiness Index', uri: 'https://oxfordinsights.com/ai-readiness/ai-readiness-index/' },
          ],
          generatedAt: new Date().toISOString(),
        };
        res.json(fallback);
        return;
      }

      const prompt = [
        `Research the latest 2025–2026 AI usage, AI penetration, and AI readiness landscape for ${countryName} (${iso3}, ${subregion || 'Global'}).`,
        base
          ? `Baseline reference (${base.source || 'Oxford Insights / ITU'}, ${base.year || 2025}): AI Readiness Index ${base.readinessIndex}/100, Population Adoption ~${base.populationAdoptionPct}%, Enterprise Adoption ~${base.enterpriseAdoptionPct}%, YoY Growth ~${base.yoyGrowthPct}%.`
          : '',
        typeof body.internetPct === 'number' ? `World Bank internet adoption: ${body.internetPct.toFixed(1)}% of population.` : '',
        `Use Google Search to verify latest 2025–2026 AI adoption surveys, Microsoft/Oxford Insights/UNESCO/Stanford AI Index reports, national AI strategies, data center investments, and developer ecosystem growth in ${countryName}.`,
        `Return ONLY a single valid JSON object (no surrounding prose) matching this exact schema:`,
        `{`,
        `  "populationPenetrationPct": number | null,`,
        `  "enterprisePenetrationPct": number | null,`,
        `  "activeUsageMomPct": number | null,`,
        `  "activeUsageYoyPct": number | null,`,
        `  "readinessIndex": number | null,`,
        `  "infrastructureScore": number | null,`,
        `  "categoryMix": { "consumerPct": number, "enterprisePct": number, "developerPct": number },`,
        `  "regionalHubs": string[],`,
        `  "topUseCases": string[],`,
        `  "policyHighlights": string,`,
        `  "takeaway": string,`,
        `  "dataYear": string`,
        `}`,
        `Ensure categoryMix sums to 100. Keep takeaway to 1 crisp plain-language sentence. Keep regionalHubs (2–4 cities/hubs) and topUseCases (3–4 concise items) factual.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateGeminiGroundedContent(ai, {
        contents: prompt,
        systemInstruction:
          'You are a global AI adoption and digital economy research analyst. Return strictly valid JSON grounded in verified 2025–2026 reports.',
      });

      const parsed = extractJsonObject<Record<string, unknown>>(response.text ?? '') ?? {};
      const mix = (parsed.categoryMix as Record<string, unknown> | undefined) ?? {};
      const cPct = clampNumber(mix.consumerPct, 5, 90) ?? 55;
      const ePct = clampNumber(mix.enterprisePct, 5, 90) ?? 30;
      const dPct = clampNumber(mix.developerPct, 2, 80) ?? Math.max(5, 100 - cPct - ePct);
      const mixSum = cPct + ePct + dPct || 100;

      const payload = {
        iso3,
        countryName,
        populationPenetrationPct:
          clampNumber(parsed.populationPenetrationPct, 0, 100) ?? base?.populationAdoptionPct ?? null,
        enterprisePenetrationPct:
          clampNumber(parsed.enterprisePenetrationPct, 0, 100) ?? base?.enterpriseAdoptionPct ?? null,
        activeUsageMomPct: clampNumber(parsed.activeUsageMomPct, -50, 100) ?? (base?.yoyGrowthPct ? Number((base.yoyGrowthPct / 12).toFixed(1)) : null),
        activeUsageYoyPct: clampNumber(parsed.activeUsageYoyPct, -50, 400) ?? base?.yoyGrowthPct ?? null,
        readinessIndex: clampNumber(parsed.readinessIndex, 0, 100) ?? base?.readinessIndex ?? null,
        infrastructureScore:
          clampNumber(parsed.infrastructureScore, 0, 100) ??
          (base?.readinessIndex ? Number(Math.max(8, base.readinessIndex - 3).toFixed(1)) : null),
        categoryMix: {
          consumerPct: Math.round((cPct / mixSum) * 100),
          enterprisePct: Math.round((ePct / mixSum) * 100),
          developerPct: Math.max(
            0,
            100 - Math.round((cPct / mixSum) * 100) - Math.round((ePct / mixSum) * 100)
          ),
        },
        regionalHubs: Array.isArray(parsed.regionalHubs)
          ? parsed.regionalHubs.filter((s): s is string => typeof s === 'string').slice(0, 5)
          : [],
        topUseCases: Array.isArray(parsed.topUseCases)
          ? parsed.topUseCases.filter((s): s is string => typeof s === 'string').slice(0, 5)
          : [],
        policyHighlights:
          typeof parsed.policyHighlights === 'string' && parsed.policyHighlights.trim()
            ? parsed.policyHighlights.trim()
            : 'Active national digital economy and AI readiness initiatives.',
        takeaway:
          typeof parsed.takeaway === 'string' && parsed.takeaway.trim()
            ? parsed.takeaway.trim()
            : `${countryName} shows expanding consumer and enterprise AI adoption anchored by digital infrastructure investments.`,
        dataYear: typeof parsed.dataYear === 'string' && parsed.dataYear.trim() ? parsed.dataYear.trim() : '2025–2026',
        sources: extractGroundingSources(response),
        generatedAt: new Date().toISOString(),
      };

      aiIntelCache.set(iso3, { data: payload, ts: Date.now() });
      res.json(payload);
    } catch (err) {
      const quotaHit = isGeminiQuotaError(err);
      if (quotaHit) {
        console.warn('[TerraPulse /api/ai-intelligence] Gemini API quota reached (429); serving verified Oxford Insights / ITU baseline.');
      } else {
        console.error('[TerraPulse /api/ai-intelligence error]', err);
      }
      const body = (req.body ?? {}) as {
        iso3?: unknown;
        countryName?: unknown;
        subregion?: unknown;
        baseline?: {
          readinessIndex?: number;
          populationAdoptionPct?: number;
          enterpriseAdoptionPct?: number;
          yoyGrowthPct?: number;
          year?: number;
          source?: string;
        } | null;
      };
      const base = body.baseline ?? null;
      const iso3 = sanitizeShortString(body.iso3, 8).toUpperCase();
      const countryName = sanitizeShortString(body.countryName, 100);
      const subregion = sanitizeShortString(body.subregion, 80);
      if (base && countryName && iso3) {
        const fallbackPayload = {
          iso3,
          countryName,
          populationPenetrationPct: base.populationAdoptionPct ?? null,
          enterprisePenetrationPct: base.enterpriseAdoptionPct ?? null,
          activeUsageMomPct: base.yoyGrowthPct ? Number((base.yoyGrowthPct / 12).toFixed(1)) : null,
          activeUsageYoyPct: base.yoyGrowthPct ?? null,
          readinessIndex: base.readinessIndex ?? null,
          infrastructureScore: base.readinessIndex
            ? Number(Math.max(8, base.readinessIndex - 3).toFixed(1))
            : null,
          categoryMix: { consumerPct: 56, enterprisePct: 29, developerPct: 15 },
          regionalHubs: subregion ? [subregion] : [],
          topUseCases: [
            'Enterprise workflow & productivity copilots',
            'Financial services & telecom customer support',
            'Education, research & software development',
          ],
          policyHighlights: `${countryName} is benchmarked in the ${base.source || 'Oxford Insights Government AI Readiness Index'} (${base.year || 2025}).`,
          takeaway: `${countryName} records an AI Readiness score of ${base.readinessIndex ?? 'N/A'}/100 with ~${base.populationAdoptionPct ?? 'N/A'}% population AI adoption (${base.source || 'Oxford Insights / ITU'}).`,
          dataYear: String(base.year || 2025),
          sources: [
            {
              title: base.source || 'Oxford Insights Government AI Readiness Index',
              uri: 'https://oxfordinsights.com/ai-readiness/ai-readiness-index/',
            },
          ],
          generatedAt: new Date().toISOString(),
        };
        res.json(fallbackPayload);
        return;
      }
      if (quotaHit) {
        res.status(429).json({
          error:
            'Gemini API quota reached temporarily. You can select a billing-enabled API key in Settings > Secrets, then retry.',
        });
        return;
      }
      res.status(502).json({ error: 'Unable to fetch live AI adoption intelligence right now.' });
    }
  });

  const trendsCache = new Map<string, { data: unknown; ts: number }>();
  const TRENDS_TTL = 1000 * 60 * 45; // 45 minutes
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

      const ai = getGeminiClient();
      if (!ai) {
        trendsCache.set(cacheKey, { data: fallbackPayload, ts: Date.now() });
        res.json(fallbackPayload);
        return;
      }

      const horizonSpec: Record<string, string> = {
        '24h': 'last 24 hours with 6 four-hour points ("00:00", "04:00", "08:00", "12:00", "16:00", "20:00")',
        '7d': 'last 7 days with 7 daily points',
        '30d': 'last 30 days with 6 five-day / weekly points',
        '1y': 'last 12 months with 6 bi-monthly points',
        '5y': 'last 5 years with 5 annual points ("2022", "2023", "2024", "2025", "2026")',
      };

      const newsContextBlock =
        filteredNews.length > 0
          ? `LIVE TECH, AI, INDUSTRY & BUSINESS HEADLINES (${countryName}) captured right now:\n${filteredNews
              .slice(0, 10)
              .map(
                (item, i) =>
                  `${i + 1}. "${item.title}" (source: ${item.sourceName}${item.link ? `, url: ${item.link}` : ''})`
              )
              .join('\n')}`
          : `Use Google Search to identify current technology, AI, startup, industrial, energy, and commercial investment opportunities in ${countryName} (${subregion || 'Global'}).`;

      const prompt = [
        `Analyze live TECHNOLOGY, AI, INDUSTRY, STARTUP, and BUSINESS OPPORTUNITY trends and market sentiment for ${countryName} (${iso3}) across the "${horizon}" horizon (${horizonSpec[horizon]}).`,
        `STRICT EDITORIAL RULE: Include ONLY Technology, AI & Automation, Startups & Fintech, Industry & Energy, Digital Infrastructure, and Business/Investment Opportunities. COMPLETELY EXCLUDE celebrity gossip, sports matches, entertainment/movies, crime, or tabloid news.`,
        newsContextBlock,
        `Return ONLY a single valid JSON object matching this exact schema:`,
        `{`,
        `  "overallSentiment": "positive" | "neutral" | "negative",`,
        `  "netSentimentScore": number (-100 to 100),`,
        `  "takeaway": string (1 crisp plain-language sentence summarizing key tech/AI/industry investment momentum and business mood),`,
        `  "topics": [`,
        `    {`,
        `      "title": string (concise tech, AI, industry, or business opportunity headline),`,
        `      "trafficLabel": string (e.g. "High Investor Interest", "Rising +140%", "Major Deal"),`,
        `      "category": "AI & Automation" | "Tech & Startups" | "Industry & Energy" | "Business & Investment" | "Digital Infrastructure",`,
        `      "sentiment": "positive" | "neutral" | "negative",`,
        `      "sentimentScore": number (-100 to 100),`,
        `      "summary": string (1 crisp factual sentence explaining the commercial opportunity, tech shift, or industry impact),`,
        `      "relatedQueries": string[] (2-3 related tech/business queries),`,
        `      "sourceUrl": string | null,`,
        `      "publishedAt": string | null`,
        `    }`,
        `  ] (6 items strictly focused on tech, AI, industry, and business opportunities),`,
        `  "sentimentSeries": [`,
        `    {`,
        `      "period": string,`,
        `      "positive": number (0-100),`,
        `      "neutral": number (0-100),`,
        `      "negative": number (0-100),`,
        `      "searchVolumeIndex": number (0-100),`,
        `      "driverNote": string (brief 4-8 word tech/industry/business catalyst)`,
        `    }`,
        `  ] (5 to 7 chronological points where positive + neutral + negative = 100),`,
        `  "subregionHotspots": [`,
        `    { "region": string (major tech/industrial city or province in ${countryName}), "interestIndex": number (0-100), "topTopic": string }`,
        `  ] (4 sub-regions)`,
        `}`,
      ].join('\n');

      const response = await generateGeminiGroundedContent(ai, {
        contents: prompt,
        systemInstruction:
          'You are a senior technology, AI, industrial strategy, and business-opportunity market analyst. Never include gossip, sports, or entertainment. Return strictly valid JSON grounded in real live news.',
      });

      const parsed = extractJsonObject<Record<string, unknown>>(response.text ?? '') ?? {};
      const ALLOWED_CATS = new Set([
        'AI & Automation',
        'Tech & Startups',
        'Industry & Energy',
        'Business & Investment',
        'Digital Infrastructure',
      ]);

      const rawTopics = Array.isArray(parsed.topics) ? parsed.topics : [];
      const cleanedTopics = rawTopics
        .slice(0, 8)
        .map((t, idx) => {
          const obj = (t ?? {}) as Record<string, unknown>;
          const newsFallback = filteredNews[idx];
          const title =
            typeof obj.title === 'string' && obj.title.trim()
              ? obj.title.trim()
              : newsFallback?.title || '';
          if (!title || NOISE_HEADLINE_REGEX.test(title)) return null;
          const rawUrl = typeof obj.sourceUrl === 'string' ? obj.sourceUrl.trim() : '';
          const safeUrl = rawUrl && isSafeHttpUrl(rawUrl) ? rawUrl : newsFallback?.link ?? null;
          const sent =
            obj.sentiment === 'positive' || obj.sentiment === 'negative' || obj.sentiment === 'neutral'
              ? obj.sentiment
              : 'neutral';
          const rawCat = typeof obj.category === 'string' ? obj.category.trim() : '';
          const category = ALLOWED_CATS.has(rawCat)
            ? rawCat
            : classifyTechBusinessCategory(`${title} ${typeof obj.summary === 'string' ? obj.summary : ''}`);
          return {
            title,
            trafficLabel:
              typeof obj.trafficLabel === 'string' && obj.trafficLabel.trim()
                ? obj.trafficLabel.trim()
                : 'Rising Industry Signal',
            category,
            sentiment: sent,
            sentimentScore: clampNumber(obj.sentimentScore, -100, 100) ?? 12,
            summary:
              typeof obj.summary === 'string' && obj.summary.trim()
                ? obj.summary.trim()
                : `Active ${category.toLowerCase()} momentum in ${countryName}.`,
            relatedQueries: Array.isArray(obj.relatedQueries)
              ? obj.relatedQueries.filter((q): q is string => typeof q === 'string').slice(0, 3)
              : [],
            sourceUrl: safeUrl,
            publishedAt:
              typeof obj.publishedAt === 'string' && obj.publishedAt.trim()
                ? obj.publishedAt.trim()
                : newsFallback?.pubDate ?? null,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const topics = cleanedTopics.length > 0 ? cleanedTopics : fallbackPayload.topics;

      const rawSeries = Array.isArray(parsed.sentimentSeries) ? parsed.sentimentSeries : [];
      const parsedSeries = rawSeries.slice(0, 12).map((pt) => {
        const obj = (pt ?? {}) as Record<string, unknown>;
        const pos = clampNumber(obj.positive, 0, 100) ?? 38;
        const neu = clampNumber(obj.neutral, 0, 100) ?? 40;
        const neg = clampNumber(obj.negative, 0, 100) ?? 22;
        const sum = pos + neu + neg || 100;
        const pNorm = Math.round((pos / sum) * 100);
        const nNorm = Math.round((neu / sum) * 100);
        const negNorm = Math.max(0, 100 - pNorm - nNorm);
        return {
          period: typeof obj.period === 'string' && obj.period.trim() ? obj.period.trim() : 'Period',
          positive: pNorm,
          neutral: nNorm,
          negative: negNorm,
          searchVolumeIndex: clampNumber(obj.searchVolumeIndex, 0, 100) ?? 60,
          driverNote: typeof obj.driverNote === 'string' ? obj.driverNote.trim() : undefined,
        };
      });

      const sentimentSeries =
        parsedSeries.length >= 3 ? parsedSeries : fallbackPayload.sentimentSeries;

      const rawHotspots = Array.isArray(parsed.subregionHotspots) ? parsed.subregionHotspots : [];
      const subregionHotspots =
        rawHotspots.length > 0
          ? rawHotspots.slice(0, 5).map((h) => {
              const obj = (h ?? {}) as Record<string, unknown>;
              return {
                region:
                  typeof obj.region === 'string' && obj.region.trim()
                    ? obj.region.trim()
                    : countryName,
                interestIndex: clampNumber(obj.interestIndex, 0, 100) ?? 78,
                topTopic:
                  typeof obj.topTopic === 'string' && obj.topTopic.trim()
                    ? obj.topTopic.trim()
                    : topics[0]?.category || 'Tech & Startups',
              };
            })
          : fallbackPayload.subregionHotspots;

      const overallSentiment =
        parsed.overallSentiment === 'positive' ||
        parsed.overallSentiment === 'negative' ||
        parsed.overallSentiment === 'neutral'
          ? parsed.overallSentiment
          : fallbackPayload.overallSentiment;

      const groundingSources = extractGroundingSources(response);
      const mergedSources = [...groundingSources, ...fallbackPayload.sources].filter(
        (s, idx, arr) => arr.findIndex((x) => x.uri === s.uri) === idx
      );

      const payload = {
        iso2,
        iso3,
        countryName,
        horizon,
        overallSentiment,
        netSentimentScore:
          clampNumber(parsed.netSentimentScore, -100, 100) ?? fallbackPayload.netSentimentScore,
        takeaway:
          typeof parsed.takeaway === 'string' && parsed.takeaway.trim()
            ? parsed.takeaway.trim()
            : fallbackPayload.takeaway,
        topics,
        sentimentSeries,
        subregionHotspots,
        feedSource:
          filteredNews.length > 0
            ? `Tech, AI & Business News RSS + Google Search (${countryName})`
            : `Tech, AI & Business Search Intelligence (${countryName})`,
        sources: mergedSources.slice(0, 8),
        generatedAt: new Date().toISOString(),
      };

      trendsCache.set(cacheKey, { data: payload, ts: Date.now() });
      res.json(payload);
    } catch (err) {
      if (isGeminiQuotaError(err)) {
        console.warn('[TerraPulse /api/trends-sentiment] Gemini API quota reached (429); serving live Google News RSS feed.');
      } else {
        console.error('[TerraPulse /api/trends-sentiment error]', err);
      }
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
  const HUMAN_INTEREST_TTL = 1000 * 60 * 60; // 1 hour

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
        stories: combined,
        sourcesUsed: [
          ...(rwStories.length > 0 ? ['UN OCHA ReliefWeb'] : []),
          ...(rssStories.length > 0 ? ['Google News Public RSS'] : []),
        ],
        fetchedAt: new Date().toISOString(),
      };

      humanInterestCache.set(iso3, { data: payload, ts: Date.now() });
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

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Deep sector workforce intelligence requires GEMINI_API_KEY in the server environment.',
        });
        return;
      }

      const ctx = body.laborContext ?? {};
      const baselineLines = [
        typeof ctx.totalLaborForce === 'number' ? `Total National Labor Force (World Bank/ILO): ${Math.round(ctx.totalLaborForce).toLocaleString('en-US')} workers` : '',
        typeof ctx.agrEmplPct === 'number' ? `Agriculture Employment Share (ILO): ${ctx.agrEmplPct.toFixed(1)}%` : '',
        typeof ctx.indEmplPct === 'number' ? `Industry Employment Share (ILO): ${ctx.indEmplPct.toFixed(1)}%` : '',
        typeof ctx.srvEmplPct === 'number' ? `Services Employment Share (ILO): ${ctx.srvEmplPct.toFixed(1)}%` : '',
        typeof ctx.urbanPct === 'number' ? `National Urbanization: ${ctx.urbanPct.toFixed(1)}%` : '',
        typeof ctx.literacyPct === 'number' ? `Adult Literacy: ${ctx.literacyPct.toFixed(1)}%` : '',
        typeof ctx.aiReadinessIndex === 'number' ? `National AI Readiness Index: ${ctx.aiReadinessIndex.toFixed(1)}/100` : '',
      ]
        .filter(Boolean)
        .join('; ');

      const prompt = [
        `Build a structured, authoritative public-data Sector Workforce & Industry Intelligence profile for the "${sectorDef.label}" sector in ${countryName} (${iso3}, ${subregion || 'Global'}).`,
        baselineLines ? `Official World Bank / ILO national anchors: ${baselineLines}.` : '',
        `Use Google Search to retrieve real statistics from ILOSTAT, World Bank, OECD, WHO, national statistics offices (e.g., Stats SA, KNBS, NBS Nigeria, CAPMAS, BLS, Eurostat), and sector labor reports for ${countryName}.`,
        `Return ONLY a single valid JSON object matching this exact schema:`,
        `{`,
        `  "workforceScale": {`,
        `    "totalWorkers": number | null,`,
        `    "totalWorkersDisplay": string (e.g. "1.42M workers" or "485,000 workers"),`,
        `    "pctOfLaborForce": number | null,`,
        `    "yoyEmploymentGrowthPct": number | null,`,
        `    "takeaway": string (1 crisp plain-language sentence)`,
        `  },`,
        `  "ageDistribution": {`,
        `    "medianAge": number | null,`,
        `    "brackets": [`,
        `      { "bracket": "18–24", "sharePct": number, "estimatedWorkers": number | null },`,
        `      { "bracket": "25–34", "sharePct": number, "estimatedWorkers": number | null },`,
        `      { "bracket": "35–44", "sharePct": number, "estimatedWorkers": number | null },`,
        `      { "bracket": "45–54", "sharePct": number, "estimatedWorkers": number | null },`,
        `      { "bracket": "55–64", "sharePct": number, "estimatedWorkers": number | null },`,
        `      { "bracket": "65+", "sharePct": number, "estimatedWorkers": number | null }`,
        `    ],`,
        `    "takeaway": string (1 crisp sentence on worker age profile)`,
        `  },`,
        `  "demographics": {`,
        `    "femalePct": number | null,`,
        `    "malePct": number | null,`,
        `    "urbanPct": number | null,`,
        `    "ruralPct": number | null,`,
        `    "regionalHubs": string[] (3-4 top cities/provinces for this sector in ${countryName}),`,
        `    "education": [ { "level": string, "sharePct": number } ] (3-4 levels summing to ~100: e.g., Secondary/Vocational, Bachelor's/Tertiary, Postgraduate, Primary/Informal),`,
        `    "wageBrackets": [ { "tier": string, "annualUsdRange": string, "sharePct": number } ] (3 tiers: Entry, Mid-Level, Senior/Specialist summing to ~100),`,
        `    "medianAnnualWageUsd": string (e.g. "$14,800 / yr"),`,
        `    "takeaway": string (1 crisp sentence)`,
        `  },`,
        `  "publicSectorIntelligence": {`,
        `    "gdpContributionPct": number | null,`,
        `    "productivityMetric": string (e.g. "$28,400 value added / worker"),`,
        `    "aiAdoptionScore": number | null (0-100),`,
        `    "automationExposureScore": number | null (0-100),`,
        `    "unionizationRatePct": number | null,`,
        `    "remoteWorkRatePct": number | null,`,
        `    "majorEmployers": string[] (3-5 real major public/private employers in ${countryName} for this sector),`,
        `    "openLaborDemand": string (concise summary of current hiring demand & skill shortages),`,
        `    "takeaway": string (1 crisp sentence)`,
        `  },`,
        `  "provenance": [`,
        `    { "agency": string (e.g. "ILOSTAT", "World Bank WDI", "National Statistics Office"), "dataset": string, "year": string }`,
        `  ] (2-4 explicit dataset attributions)`,
        `}`,
        `Ensure ageDistribution.brackets shares sum to 100 and are consistent with totalWorkers when totalWorkers is known. Never invent fake company names—use real institutions/employers operating in ${countryName}.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateGeminiGroundedContent(ai, {
        contents: prompt,
        systemInstruction:
          'You are a labor economist and statistical agency analyst compiling structured public workforce datasets from ILO, World Bank, OECD, and national statistical offices. Return strictly valid JSON.',
      });

      const parsed = extractJsonObject<Record<string, unknown>>(response.text ?? '');
      if (!parsed) {
        res.status(502).json({ error: 'Unable to parse structured workforce profile from live data.' });
        return;
      }

      const wf = (parsed.workforceScale as Record<string, unknown> | undefined) ?? {};
      const age = (parsed.ageDistribution as Record<string, unknown> | undefined) ?? {};
      const demo = (parsed.demographics as Record<string, unknown> | undefined) ?? {};
      const pub = (parsed.publicSectorIntelligence as Record<string, unknown> | undefined) ?? {};

      const totalWorkers = clampNumber(wf.totalWorkers, 0, 2_000_000_000);
      const canonicalBrackets = ['18–24', '25–34', '35–44', '45–54', '55–64', '65+'] as const;
      const rawBrackets = Array.isArray(age.brackets) ? age.brackets : [];
      const bracketShares = canonicalBrackets.map((label, idx) => {
        const matched = rawBrackets.find(
          (b) =>
            typeof b === 'object' &&
            b !== null &&
            String((b as Record<string, unknown>).bracket || '')
              .replace(/-/g, '–')
              .trim() === label
        ) as Record<string, unknown> | undefined;
        const fallbackObj = (rawBrackets[idx] as Record<string, unknown> | undefined) ?? {};
        const share = clampNumber(matched?.sharePct ?? fallbackObj.sharePct, 0, 100) ?? 0;
        return { label, share };
      });
      const shareSum = bracketShares.reduce((s, b) => s + b.share, 0);
      const normalizedBrackets = bracketShares.map((b) => {
        const sharePct = shareSum > 0 ? Number(((b.share / shareSum) * 100).toFixed(1)) : 0;
        return {
          bracket: b.label,
          sharePct,
          estimatedWorkers: totalWorkers !== null ? Math.round((totalWorkers * sharePct) / 100) : null,
        };
      });

      const femalePct = clampNumber(demo.femalePct, 0, 100);
      const malePct = clampNumber(demo.malePct, 0, 100) ?? (femalePct !== null ? Number((100 - femalePct).toFixed(1)) : null);
      const urbanPct = clampNumber(demo.urbanPct, 0, 100);
      const ruralPct = clampNumber(demo.ruralPct, 0, 100) ?? (urbanPct !== null ? Number((100 - urbanPct).toFixed(1)) : null);

      const education = Array.isArray(demo.education)
        ? demo.education
            .slice(0, 5)
            .map((e) => {
              const obj = (e ?? {}) as Record<string, unknown>;
              return {
                level: typeof obj.level === 'string' ? obj.level.trim() : 'Other',
                sharePct: clampNumber(obj.sharePct, 0, 100) ?? 0,
              };
            })
            .filter((e) => e.sharePct > 0)
        : [];

      const wageBrackets = Array.isArray(demo.wageBrackets)
        ? demo.wageBrackets.slice(0, 4).map((w) => {
            const obj = (w ?? {}) as Record<string, unknown>;
            return {
              tier: typeof obj.tier === 'string' ? obj.tier.trim() : 'Tier',
              annualUsdRange:
                typeof obj.annualUsdRange === 'string' ? obj.annualUsdRange.trim() : 'N/A',
              sharePct: clampNumber(obj.sharePct, 0, 100) ?? 0,
            };
          })
        : [];

      const provenance = Array.isArray(parsed.provenance)
        ? parsed.provenance.slice(0, 5).map((p) => {
            const obj = (p ?? {}) as Record<string, unknown>;
            return {
              agency: typeof obj.agency === 'string' && obj.agency.trim() ? obj.agency.trim() : 'ILOSTAT / World Bank',
              dataset: typeof obj.dataset === 'string' && obj.dataset.trim() ? obj.dataset.trim() : 'Sector Labor Statistics',
              year: typeof obj.year === 'string' && obj.year.trim() ? obj.year.trim() : '2024–2025',
            };
          })
        : [{ agency: 'ILOSTAT / World Bank', dataset: 'National Labor Force Survey', year: '2024–2025' }];

      const payload = {
        iso3,
        countryName,
        sectorId,
        sectorLabel: sectorDef.label,
        workforceScale: {
          totalWorkers,
          totalWorkersDisplay:
            typeof wf.totalWorkersDisplay === 'string' && wf.totalWorkersDisplay.trim()
              ? wf.totalWorkersDisplay.trim()
              : totalWorkers !== null
                ? `${totalWorkers.toLocaleString('en-US')} workers`
                : 'Data N/A',
          pctOfLaborForce: clampNumber(wf.pctOfLaborForce, 0, 100),
          yoyEmploymentGrowthPct: clampNumber(wf.yoyEmploymentGrowthPct, -50, 100),
          takeaway:
            typeof wf.takeaway === 'string' && wf.takeaway.trim()
              ? wf.takeaway.trim()
              : `Employment scale for ${sectorDef.label} in ${countryName}.`,
        },
        ageDistribution: {
          medianAge: clampNumber(age.medianAge, 16, 75),
          brackets: normalizedBrackets,
          takeaway:
            typeof age.takeaway === 'string' && age.takeaway.trim()
              ? age.takeaway.trim()
              : `Age cohort distribution across active ${sectorDef.label.toLowerCase()} workers.`,
        },
        demographics: {
          femalePct,
          malePct,
          urbanPct,
          ruralPct,
          regionalHubs: Array.isArray(demo.regionalHubs)
            ? demo.regionalHubs.filter((s): s is string => typeof s === 'string').slice(0, 5)
            : [],
          education,
          wageBrackets,
          medianAnnualWageUsd:
            typeof demo.medianAnnualWageUsd === 'string' && demo.medianAnnualWageUsd.trim()
              ? demo.medianAnnualWageUsd.trim()
              : 'Data N/A',
          takeaway:
            typeof demo.takeaway === 'string' && demo.takeaway.trim()
              ? demo.takeaway.trim()
              : `Gender, educational attainment, and regional concentration across ${countryName}.`,
        },
        publicSectorIntelligence: {
          gdpContributionPct: clampNumber(pub.gdpContributionPct, 0, 100),
          productivityMetric:
            typeof pub.productivityMetric === 'string' && pub.productivityMetric.trim()
              ? pub.productivityMetric.trim()
              : 'Data N/A',
          aiAdoptionScore: clampNumber(pub.aiAdoptionScore, 0, 100),
          automationExposureScore: clampNumber(pub.automationExposureScore, 0, 100),
          unionizationRatePct: clampNumber(pub.unionizationRatePct, 0, 100),
          remoteWorkRatePct: clampNumber(pub.remoteWorkRatePct, 0, 100),
          majorEmployers: Array.isArray(pub.majorEmployers)
            ? pub.majorEmployers.filter((s): s is string => typeof s === 'string').slice(0, 6)
            : [],
          openLaborDemand:
            typeof pub.openLaborDemand === 'string' && pub.openLaborDemand.trim()
              ? pub.openLaborDemand.trim()
              : 'Moderate hiring demand across technical and operational roles.',
          takeaway:
            typeof pub.takeaway === 'string' && pub.takeaway.trim()
              ? pub.takeaway.trim()
              : `Productivity, AI adoption, and employer footprint in ${countryName}'s ${sectorDef.label.toLowerCase()} sector.`,
        },
        provenance,
        sources: extractGroundingSources(response),
        generatedAt: new Date().toISOString(),
      };

      workforceCache.set(cacheKey, { data: payload, ts: Date.now() });
      res.json(payload);
    } catch (err) {
      if (isGeminiQuotaError(err)) {
        console.warn('[TerraPulse /api/sector-workforce] Gemini API quota reached (429).');
        res.status(429).json({
          error:
            'Gemini API rate limit or quota has been reached. You can select a billing-enabled API key in Settings > Secrets, then click Refresh.',
        });
        return;
      }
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
    label: string;
    domain: OfficialStatMetric['domain'];
    unit: string;
    agency?: string;
    preferDim1?: string;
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
      agency: params.agency ?? 'World Health Organization (WHO Global Health Observatory)',
      agencyShort: params.agency ? params.agency.split('(')[0].trim() : 'WHO GHO',
      dataset: `WHO GHO (${params.code})`,
      indicatorCode: params.code,
      sourceUrl: `https://www.who.int/data/gho/data/indicators/indicator-details/GHO/${params.code}`,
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
      const url = `https://www.imf.org/external/datamapper/api/v1/${encodeURIComponent(params.code)}/${encodeURIComponent(params.iso3)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/2.0' },
      });
      if (!res.ok) return baseMetric;
      const json = (await res.json()) as {
        values?: Record<string, Record<string, Record<string, number>>>;
      };
      const countrySeries = json.values?.[params.code]?.[params.iso3];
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
      const url = `https://unstats.un.org/sdgapi/v1/sdg/Series/Data?seriesCode=${encodeURIComponent(params.seriesCode)}&areaCode=${encodeURIComponent(params.m49)}&pageSize=30`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5500),
        headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/2.0' },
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
    const rawIso3 = sanitizeShortString(req.params.iso3, 3).toUpperCase();
    if (!/^[A-Z]{3}$/.test(rawIso3)) {
      res.status(400).json({ error: 'Valid 3-letter ISO country code is required.' });
      return;
    }
    const rawCcn3 = sanitizeShortString(req.query.ccn3, 4);
    const m49Code = /^\d{1,3}$/.test(rawCcn3) ? String(Number(rawCcn3)) : null;
    const forceRefresh = req.query.refresh === '1';

    const cached = officialStatsCache.get(rawIso3);
    if (!forceRefresh && cached && Date.now() - cached.ts < OFFICIAL_STATS_TTL_MS) {
      res.json(cached.data);
      return;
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
          id: 'who_life_expectancy',
          code: 'WHOSIS_000001',
          label: 'Life Expectancy at Birth',
          domain: 'health',
          unit: 'years',
          preferDim1: 'SEX_BTSX',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          id: 'who_uhc_index',
          code: 'UHC_INDEX_REPORTED',
          label: 'Universal Health Coverage Index',
          domain: 'health',
          unit: 'index_100',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          id: 'who_doctors_10k',
          code: 'HWF_0001',
          label: 'Medical Doctors (per 10k)',
          domain: 'health',
          unit: 'per_10k',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
          id: 'who_maternal_mortality',
          code: 'MDG_0000000026',
          label: 'Maternal Mortality Ratio',
          domain: 'health',
          unit: 'per_100k',
          agency: 'WHO / UN MMEIG',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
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
          id: 'who_dtp3_immunization',
          code: 'WHS4_100',
          label: 'DTP3 Child Immunization',
          domain: 'health',
          unit: '%',
          agency: 'WHO / UNICEF',
        }),
        fetchWhoGhoMetric({
          iso3: rawIso3,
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

      officialStatsCache.set(rawIso3, { data: payload, ts: Date.now() });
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
    const rawIso3 = sanitizeShortString(req.query.iso3, 3).toUpperCase();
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
      const [reliefwebRes, econNews, societyNews] = await Promise.allSettled([
        fetch(
          `https://api.reliefweb.int/v1/reports?appname=lefatshe-atlas&limit=5&preset=latest&filter[field]=country.iso3&filter[value]=${encodeURIComponent(rawIso3)}&fields[include][]=title&fields[include][]=date.created&fields[include][]=source.shortname&fields[include][]=url`,
          {
            signal: AbortSignal.timeout(5000),
            headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/2.0' },
          }
        ).then((r) => (r.ok ? r.json() : null)),
        fetchGoogleNewsRss(
          `"${countryName}" (economy OR IMF OR "World Bank" OR trade OR energy OR AI OR startup OR labor) when:7d`,
          10
        ),
        fetchGoogleNewsRss(
          `"${countryName}" (WHO OR "United Nations" OR health OR climate OR infrastructure OR agriculture OR education) when:7d`,
          10
        ),
      ]);

      const items: CountryLiveFeedItem[] = [];
      const seenHeadlines = new Set<string>();
      const sourcesUsed = new Set<string>();

      // 1. UN OCHA ReliefWeb official humanitarian & agency reports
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
          for (const entry of rwData.slice(0, 5)) {
            const title = sanitizeShortString(entry.fields?.title, 180);
            if (!title) continue;
            const norm = title.toLowerCase().slice(0, 64);
            if (seenHeadlines.has(norm)) continue;
            seenHeadlines.add(norm);
            const agency = entry.fields?.source?.[0]?.shortname?.trim() || 'UN OCHA ReliefWeb';
            const link = entry.fields?.url && isSafeHttpUrl(entry.fields.url) ? entry.fields.url : null;
            const classified = classifyFeedHeadlineTarget(title);
            sourcesUsed.add('UN OCHA ReliefWeb');
            items.push({
              id: `rw-${entry.id ?? items.length}`,
              subject: classified.subject === 'overview' ? 'human-interest' : classified.subject,
              subjectLabel: classified.subject === 'overview' ? 'UN ReliefWeb' : classified.subjectLabel,
              headline: title,
              sourceName: `${agency} (UN ReliefWeb)`,
              collectedAtLabel: formatRelativePubLabel(entry.fields?.date?.created),
              targetTab: classified.subject === 'overview' ? 'human-interest' : classified.targetTab,
              targetSectorId: classified.targetSectorId,
              url: link,
              kind: 'humanitarian',
            });
          }
        }
      }

      // 2. Live multi-subject news dispatches (filtered cleanly against sports/gossip noise)
      const rssCombined = [
        ...(econNews.status === 'fulfilled' ? econNews.value : []),
        ...(societyNews.status === 'fulfilled' ? societyNews.value : []),
      ];

      for (const newsItem of rssCombined) {
        if (items.length >= 16) break;
        if (NOISE_HEADLINE_REGEX.test(newsItem.title)) continue;
        const norm = newsItem.title.toLowerCase().slice(0, 64);
        if (seenHeadlines.has(norm)) continue;
        seenHeadlines.add(norm);

        const classified = classifyFeedHeadlineTarget(newsItem.title);
        sourcesUsed.add(newsItem.sourceName || 'Live News RSS');
        items.push({
          id: `rss-${rawIso3}-${items.length}`,
          subject: classified.subject,
          subjectLabel: classified.subjectLabel,
          headline: newsItem.title,
          sourceName: newsItem.sourceName || 'Live News',
          collectedAtLabel: formatRelativePubLabel(newsItem.pubDate),
          targetTab: classified.targetTab,
          targetSectorId: classified.targetSectorId,
          url: newsItem.link,
          kind: 'news',
        });
      }

      const payload: CountryLiveFeedPayload = {
        iso3: rawIso3,
        countryName,
        fetchedAt: new Date().toISOString(),
        sourcesUsed: Array.from(sourcesUsed).slice(0, 8),
        items,
      };

      countryLiveFeedCache.set(rawIso3, { data: payload, ts: Date.now() });
      res.json(payload);
    } catch (err) {
      console.error('[LEFATSHE /api/country-live-feed error]', err);
      res.status(502).json({ error: 'Unable to load country live feed right now.' });
    }
  });

  // Live YouTube Area News & Regional News Channels Endpoint (15-minute in-memory cache)
  const youtubeNewsCache = new Map<string, { data: YouTubeNewsPayload; ts: number }>();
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
    const force = req.query.refresh === '1';

    if (!areaName && !customQuery && !rawChannelId) {
      res.status(400).json({ error: 'Area name or query is required.' });
      return;
    }

    const query = buildYouTubeNewsQuery({
      areaName: areaName || customQuery,
      kind,
      queryOverride: customQuery || undefined,
    });
    const contextKey = `${kind}:${iso3 || areaName.toLowerCase()}:${rawChannelId || 'all'}`;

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

    try {
      // 1. Live YouTube Search for latest videos about this exact country / point of interest
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`;
      const searchPromise: Promise<YouTubeVideoItem[]> = fetch(searchUrl, {
        signal: AbortSignal.timeout(7000),
        headers: ytHeaders,
      })
        .then((r) => (r.ok ? r.text() : ''))
        .then((html) => (html ? parseYouTubeInitialDataVideos(html, 10) : []))
        .catch(() => []);

      // 2. Official YouTube Atom RSS feeds for the top local/regional news channels (or specific requested channel)
      const rssTargets: YouTubeNewsChannel[] = [];
      if (rawChannelId && isValidYouTubeChannelId(rawChannelId)) {
        const known = matchedChannels.find((c) => c.channelId === rawChannelId);
        rssTargets.push(
          known ?? {
            channelId: rawChannelId,
            name: areaName || 'News Channel',
            scopeLabel: 'YouTube News Channel',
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
          .then((xml) => (xml ? parseYouTubeChannelRss(xml, channel, 5) : []))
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

      // Discover any additional local/news YouTube channels directly from live search results
      const combinedChannels: YouTubeNewsChannel[] = [...matchedChannels];
      const knownChannelIds = new Set(combinedChannels.map((c) => c.channelId));
      for (const vid of searchVideos) {
        if (combinedChannels.length >= 9) break;
        if (vid.channelId && !knownChannelIds.has(vid.channelId)) {
          knownChannelIds.add(vid.channelId);
          combinedChannels.push({
            channelId: vid.channelId,
            name: vid.channelName,
            scopeLabel: `${areaName || 'Area'} Coverage`,
            regionTag: region || 'Local / Search',
          });
        }
      }

      const videos = searchVideos.length > 0 ? searchVideos : channelVideos.slice(0, 8);

      const payload: YouTubeNewsPayload = {
        contextKey,
        areaName: areaName || query,
        kind,
        query,
        videos,
        channelVideos: channelVideos.slice(0, 10),
        channels: combinedChannels,
        fetchedAt: new Date().toISOString(),
      };

      youtubeNewsCache.set(contextKey, { data: payload, ts: Date.now() });
      res.json(payload);
    } catch (err) {
      console.error('[LEFATSHE /api/youtube/news error]', err);
      res.status(502).json({ error: 'Unable to load YouTube news videos right now.' });
    }
  });

  if (withFrontend) {
    if (!IS_PROD) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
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
  createExpressApp({ withFrontend: true })
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`LEFATSHE.WORLD server running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start LEFATSHE.WORLD server:', err);
      process.exit(1);
    });
}
