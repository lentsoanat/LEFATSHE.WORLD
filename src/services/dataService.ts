import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import {
  ALL_WORLD_BANK_INDICATORS,
  INDUSTRY_BATCH_CODES,
  OVERVIEW_BATCH_CODES,
  SOVEREIGN_AFRICA_SUBREGIONS,
} from '../data/africaConstants.ts';
import { AI_READINESS_BASELINES } from '../data/globalFlows.ts';
import type {
  CountryAiIntelligence,
  CountryBriefing,
  CountryCurrency,
  CountryDossierData,
  CountryFullIndicators,
  CountryHumanInterestData,
  CountryIndustrialSnapshot,
  CountryLiveFeedPayload,
  CountryMetadata,
  CountryOfficialStatsPayload,
  CountryOverviewMetrics,
  CountryRadioPayload,
  CountryTrendsSentiment,
  EncyclopediaArticle,
  EncyclopediaSourceId,
  GlobalWeatherDisruptionsPayload,
  IndicatorPoint,
  IndicatorSeries,
  IndustrySectorId,
  IndustrySnapshotsPayload,
  OceanTurmoilPayload,
  SectorWorkforceProfile,
  TimeHorizon,
  WorldBankIndicatorCode,
} from '../types/atlas.ts';
import { resolveAtlasFeatureIdentity } from '../utils/atlasFeatureIds.ts';
import { newestCatalogDate } from '../utils/dataVintage.ts';
import { normalizeNumericId } from '../utils/atlasMath.ts';
import { normalizeWorkforceProfile } from '../utils/workforceProfile.ts';

const WORLD_ATLAS_URLS = [
  '/api/world-atlas',
  'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json',
  'https://unpkg.com/world-atlas@2/countries-50m.json',
];
const WORLD_BANK_BASE = 'https://api.worldbank.org/v2';

const CACHE_PREFIX = 'terrapulse_v1_';
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface CacheEnvelope<T> {
  timestamp: number;
  data: T;
}

const memoryCache = new Map<string, CacheEnvelope<unknown>>();

function readCache<T>(key: string, ttlMs = CACHE_TTL_MS): { data: T; timestamp: number } | null {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const mem = memoryCache.get(fullKey) as CacheEnvelope<T> | undefined;
  if (mem && Date.now() - mem.timestamp < ttlMs) {
    return { data: mem.data, timestamp: mem.timestamp };
  }
  try {
    const raw = localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (Date.now() - parsed.timestamp < ttlMs) {
      memoryCache.set(fullKey, parsed);
      return { data: parsed.data, timestamp: parsed.timestamp };
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return null;
}

function readCacheStale<T>(key: string): { data: T; timestamp: number } | null {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const mem = memoryCache.get(fullKey) as CacheEnvelope<T> | undefined;
  if (mem) {
    return { data: mem.data, timestamp: mem.timestamp };
  }
  try {
    const raw = localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (parsed && parsed.data !== undefined) {
      memoryCache.set(fullKey, parsed);
      return { data: parsed.data, timestamp: parsed.timestamp };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeCache<T>(key: string, data: T): number {
  const timestamp = Date.now();
  const fullKey = `${CACHE_PREFIX}${key}`;
  const envelope: CacheEnvelope<T> = { timestamp, data };
  memoryCache.set(fullKey, envelope);
  try {
    localStorage.setItem(fullKey, JSON.stringify(envelope));
  } catch {
    // Quota exceeded or disabled localStorage — memory cache still works
  }
  return timestamp;
}

export function clearLiveDataCache(): void {
  memoryCache.clear();
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX) && k !== `${CACHE_PREFIX}world_atlas_50m`) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage clear errors
  }
}

export interface WorldFeatureProperties {
  name?: string;
  /** Dependent territory: style and click as this ISO numeric code, but do not steal its centroid. */
  selectCcn3?: string;
}

let worldFeaturesPromise: Promise<FeatureCollection<Geometry, WorldFeatureProperties>> | null = null;

export async function fetchWorldAtlasFeatures(): Promise<
  FeatureCollection<Geometry, WorldFeatureProperties>
> {
  if (worldFeaturesPromise) return worldFeaturesPromise;

  worldFeaturesPromise = (async () => {
    const cachedTopo = readCache<Topology<{ countries: GeometryCollection<WorldFeatureProperties> }>>(
      'world_atlas_50m',
      1000 * 60 * 60 * 24 * 14
    );
    let topo = cachedTopo?.data ?? null;

    if (!topo) {
      let lastStatus = 0;
      for (const url of WORLD_ATLAS_URLS) {
        try {
          const res = await fetch(url);
          lastStatus = res.status;
          if (res.ok) {
            topo = (await res.json()) as Topology<{
              countries: GeometryCollection<WorldFeatureProperties>;
            }>;
            writeCache('world_atlas_50m', topo);
            break;
          }
        } catch {
          // Try secondary CDN mirror
        }
      }
      if (!topo) {
        const staleTopo = readCacheStale<
          Topology<{ countries: GeometryCollection<WorldFeatureProperties> }>
        >('world_atlas_50m');
        if (staleTopo?.data) {
          topo = staleTopo.data;
        }
      }
      if (!topo) {
        throw new Error(`Failed to load World Atlas 50m geometry (${lastStatus || 'network'})`);
      }
    }

    const fc = feature(topo, topo.objects.countries) as FeatureCollection<
      Geometry,
      WorldFeatureProperties
    >;
    return {
      ...fc,
      features: fc.features.map((f) => {
        const identity = resolveAtlasFeatureIdentity(
          f.properties?.name,
          f.id as string | number | undefined
        );
        return {
          ...f,
          id: identity.id,
          properties: {
            ...f.properties,
            ...(identity.selectCcn3 ? { selectCcn3: identity.selectCcn3 } : {}),
          },
        };
      }),
    };
  })().catch((err) => {
    worldFeaturesPromise = null;
    throw err;
  });

  return worldFeaturesPromise;
}

interface RawRestCountry {
  name?: { common?: string; official?: string };
  cca2?: string;
  cca3?: string;
  ccn3?: string;
  flags?: { svg?: string; png?: string; alt?: string };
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

function mapRestCountry(raw: RawRestCountry): CountryMetadata | null {
  let cca3 = raw.cca3?.toUpperCase();
  if (!cca3) return null;
  // world-countries publishes Kosovo as UNK with no numeric code. World Bank and the
  // atlas geometry both use XKX / 383, so search, choropleth, and the polygon agree.
  let ccn3 = normalizeNumericId(raw.ccn3);
  if (cca3 === 'UNK' || raw.name?.common === 'Kosovo') {
    cca3 = 'XKX';
    ccn3 = '383';
  }
  const africaSubregion = SOVEREIGN_AFRICA_SUBREGIONS[cca3] ?? null;
  const isSovereignAfrica = africaSubregion !== null;

  const currencies: CountryCurrency[] = raw.currencies
    ? Object.entries(raw.currencies).map(([code, val]) => ({
        code,
        name: val.name || code,
        symbol: val.symbol || '',
      }))
    : [];

  const languages = raw.languages ? Object.values(raw.languages) : [];
  const latlng =
    Array.isArray(raw.latlng) &&
    raw.latlng.length === 2 &&
    Number.isFinite(raw.latlng[0]) &&
    Number.isFinite(raw.latlng[1])
      ? ([raw.latlng[0], raw.latlng[1]] as [number, number])
      : null;

  const borders = Array.isArray(raw.borders)
    ? raw.borders
        .filter((b): b is string => typeof b === 'string' && b.trim().length === 3)
        .map((b) => b.toUpperCase())
    : [];

  const callingCode = raw.idd?.root
    ? `${raw.idd.root}${raw.idd.suffixes && raw.idd.suffixes.length === 1 ? raw.idd.suffixes[0] : ''}`
    : null;

  const demonym = raw.demonyms?.eng?.m || raw.demonyms?.eng?.f || null;

  return {
    cca2: raw.cca2?.toUpperCase() ?? '',
    cca3,
    ccn3,
    name: raw.name?.common ?? cca3,
    officialName: raw.name?.official ?? raw.name?.common ?? cca3,
    flagSvg: raw.flags?.svg ?? '',
    flagPng: raw.flags?.png ?? '',
    flagAlt: raw.flags?.alt ?? `Flag of ${raw.name?.common ?? cca3}`,
    capital: raw.capital?.[0] ?? 'N/A',
    region: raw.region ?? '',
    subregion: africaSubregion ?? raw.subregion ?? raw.region ?? 'Other',
    africaSubregion,
    isSovereignAfrica,
    currencies,
    languages,
    areaKm2: typeof raw.area === 'number' && Number.isFinite(raw.area) ? raw.area : null,
    latlng,
    borders,
    landlocked: Boolean(raw.landlocked),
    unMember: Boolean(raw.unMember),
    callingCode,
    demonym,
  };
}

export async function fetchCountriesMetadata(
  scope: 'africa' | 'all',
  forceRefresh = false
): Promise<{ countries: CountryMetadata[]; timestamp: number }> {
  const cacheKey = `rest_countries_v2_${scope}`;
  if (!forceRefresh) {
    const cached = readCache<CountryMetadata[]>(cacheKey);
    if (cached) {
      return { countries: cached.data, timestamp: cached.timestamp };
    }
  }

  const url = `/api/countries/${scope}${forceRefresh ? '?refresh=1' : ''}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Country metadata API error (${res.status})`);
    }
    const rawList = (await res.json()) as RawRestCountry[];
    const countries = rawList
      .map(mapRestCountry)
      .filter((c): c is CountryMetadata => c !== null);

    const timestamp = writeCache(cacheKey, countries);
    return { countries, timestamp };
  } catch (err) {
    const stale = readCacheStale<CountryMetadata[]>(cacheKey);
    if (stale?.data?.length) {
      return { countries: stale.data, timestamp: stale.timestamp };
    }
    throw err;
  }
}

interface WorldBankRecord {
  countryiso3code?: string;
  date?: string;
  value?: number | null;
}

interface WorldBankPageMeta {
  page?: number;
  pages?: number;
  lastupdated?: string;
}

const WB_INDICATOR_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const wbIndicatorSeriesCache = new Map<
  string,
  { points: Record<string, IndicatorPoint>; lastupdated: string | null; ts: number }
>();

const OVERVIEW_CODE_TO_FIELD: Partial<Record<WorldBankIndicatorCode, keyof CountryOverviewMetrics>> = {
  'NY.GDP.MKTP.CD': 'gdp',
  'SP.POP.TOTL': 'population',
  'NY.GDP.PCAP.CD': 'gdpPerCapita',
  'NY.GDP.MKTP.KD.ZG': 'gdpGrowth',
  'FP.CPI.TOTL.ZG': 'inflation',
  'SL.UEM.TOTL.ZS': 'unemployment',
  'SL.UEM.1524.ZS': 'youthUnemployment',
  'SL.TLF.CACT.ZS': 'laborParticipation',
  'SP.POP.0014.TO.ZS': 'youthShare',
  'IT.NET.USER.ZS': 'internetUsers',
  'EG.FEC.RNEW.ZS': 'renewableEnergy',
  'SP.DYN.LE00.IN': 'lifeExpectancy',
  'SP.URB.TOTL.IN.ZS': 'urbanPopulation',
};

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await worker(items[idx], idx);
      }
    })
  );
  return results;
}

async function fetchWorldBankBatchIndicatorOnce(
  code: WorldBankIndicatorCode,
  mrv: number,
  perPage: number,
  timeoutMs: number
): Promise<{ points: Record<string, IndicatorPoint>; lastupdated: string | null }> {
  const result: Record<string, IndicatorPoint> = {};
  let lastupdated: string | null = null;
  let page = 1;
  let pages = 1;

  while (page <= pages && page <= 6) {
    const url = `${WORLD_BANK_BASE}/country/all/indicator/${code}?format=json&mrv=${mrv}&per_page=${perPage}&page=${page}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      throw new Error(`World Bank API error for ${code} (${res.status})`);
    }
    const payload = (await res.json()) as [WorldBankPageMeta?, WorldBankRecord[]?];
    if (!Array.isArray(payload)) {
      throw new Error(`World Bank API returned unexpected payload for ${code}`);
    }
    const meta = payload[0];
    if (meta?.lastupdated) lastupdated = meta.lastupdated;
    const reportedPages = typeof meta?.pages === 'number' && meta.pages > 0 ? meta.pages : 1;
    pages = reportedPages;
    const rows = Array.isArray(payload[1]) ? payload[1] : [];

    for (const row of rows) {
      const iso3 = row.countryiso3code?.toUpperCase();
      const year = row.date ? Number(row.date) : NaN;
      const value = row.value;
      if (
        !iso3 ||
        iso3.length !== 3 ||
        !Number.isFinite(year) ||
        value === null ||
        value === undefined ||
        !Number.isFinite(value)
      ) {
        continue;
      }
      const existing = result[iso3];
      if (!existing || year > existing.year) {
        result[iso3] = { year, value };
      }
    }

    if (rows.length === 0) break;
    page += 1;
  }

  if (Object.keys(result).length === 0) {
    throw new Error(`World Bank API returned zero valid rows for ${code}`);
  }

  return { points: result, lastupdated };
}

async function fetchWorldBankBatchIndicator(
  code: WorldBankIndicatorCode,
  mrv = 2,
  perPage = 1600,
  options?: { bypassCache?: boolean }
): Promise<{ points: Record<string, IndicatorPoint>; lastupdated: string | null }> {
  const cacheKey = `${code}:${mrv}`;
  const cached = wbIndicatorSeriesCache.get(cacheKey);
  if (!options?.bypassCache && cached && Date.now() - cached.ts < WB_INDICATOR_CACHE_TTL_MS) {
    return { points: cached.points, lastupdated: cached.lastupdated };
  }

  const attempts: Array<{ mrv: number; perPage: number; timeoutMs: number; backoffMs: number }> = [
    { mrv, perPage, timeoutMs: 11_000, backoffMs: 0 },
    { mrv, perPage, timeoutMs: 12_000, backoffMs: 350 },
    { mrv: Math.min(mrv, 1), perPage: 500, timeoutMs: 12_000, backoffMs: 750 },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    if (attempt.backoffMs > 0) {
      await delayMs(attempt.backoffMs + Math.floor(Math.random() * 160));
    }
    try {
      const fresh = await fetchWorldBankBatchIndicatorOnce(
        code,
        attempt.mrv,
        attempt.perPage,
        attempt.timeoutMs
      );
      wbIndicatorSeriesCache.set(cacheKey, {
        points: fresh.points,
        lastupdated: fresh.lastupdated,
        ts: Date.now(),
      });
      return fresh;
    } catch (err) {
      lastError = err;
    }
  }

  if (cached) {
    return { points: cached.points, lastupdated: cached.lastupdated };
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`World Bank API failed for ${code}`);
}

const OVERVIEW_CLIENT_TTL_MS = 1000 * 60 * 60;

function buildOverviewMetricsFromCodeMap(
  byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>>,
  includeAiBaselines = true
): Record<string, CountryOverviewMetrics> {
  const allIso3 = new Set<string>(includeAiBaselines ? Object.keys(AI_READINESS_BASELINES) : []);
  Object.values(byCode).forEach((map) => {
    if (!map) return;
    Object.keys(map).forEach((iso3) => allIso3.add(iso3));
  });

  const metricsByIso3: Record<string, CountryOverviewMetrics> = {};
  for (const iso3 of allIso3) {
    const aiBase = AI_READINESS_BASELINES[iso3];
    metricsByIso3[iso3] = {
      gdp: byCode['NY.GDP.MKTP.CD']?.[iso3] ?? null,
      population: byCode['SP.POP.TOTL']?.[iso3] ?? null,
      gdpPerCapita: byCode['NY.GDP.PCAP.CD']?.[iso3] ?? null,
      gdpGrowth: byCode['NY.GDP.MKTP.KD.ZG']?.[iso3] ?? null,
      inflation: byCode['FP.CPI.TOTL.ZG']?.[iso3] ?? null,
      unemployment: byCode['SL.UEM.TOTL.ZS']?.[iso3] ?? null,
      youthUnemployment: byCode['SL.UEM.1524.ZS']?.[iso3] ?? null,
      laborParticipation: byCode['SL.TLF.CACT.ZS']?.[iso3] ?? null,
      youthShare: byCode['SP.POP.0014.TO.ZS']?.[iso3] ?? null,
      aiReadiness: aiBase ? { year: aiBase.year, value: aiBase.readinessIndex } : null,
      internetUsers: byCode['IT.NET.USER.ZS']?.[iso3] ?? null,
      renewableEnergy: byCode['EG.FEC.RNEW.ZS']?.[iso3] ?? null,
      lifeExpectancy: byCode['SP.DYN.LE00.IN']?.[iso3] ?? null,
      urbanPopulation: byCode['SP.URB.TOTL.IN.ZS']?.[iso3] ?? null,
    };
  }
  return metricsByIso3;
}

function emptyOverviewMetrics(iso3: string): CountryOverviewMetrics {
  const aiBase = AI_READINESS_BASELINES[iso3];
  return {
    gdp: null,
    population: null,
    gdpPerCapita: null,
    gdpGrowth: null,
    inflation: null,
    unemployment: null,
    youthUnemployment: null,
    laborParticipation: null,
    youthShare: null,
    aiReadiness: aiBase ? { year: aiBase.year, value: aiBase.readinessIndex } : null,
    internetUsers: null,
    renewableEnergy: null,
    lifeExpectancy: null,
    urbanPopulation: null,
  };
}

function mergeOverviewMetricFields(
  target: Record<string, CountryOverviewMetrics>,
  source: Record<string, CountryOverviewMetrics>,
  codes: readonly WorldBankIndicatorCode[]
): Set<WorldBankIndicatorCode> {
  const filledCodes = new Set<WorldBankIndicatorCode>();
  for (const code of codes) {
    const field = OVERVIEW_CODE_TO_FIELD[code];
    if (!field) continue;
    let filledCount = 0;
    for (const [iso3, srcEntry] of Object.entries(source)) {
      const point = srcEntry?.[field];
      if (!point) continue;
      if (!target[iso3]) {
        target[iso3] = emptyOverviewMetrics(iso3);
      }
      if (!target[iso3][field]) {
        target[iso3][field] = point;
        filledCount += 1;
      }
    }
    if (filledCount > 0) {
      filledCodes.add(code);
    }
  }
  return filledCodes;
}

interface WorldBankIndicatorRow extends WorldBankRecord {
  indicator?: { id?: string };
}

function readIndicatorPoints(
  rows: WorldBankIndicatorRow[],
  allowed?: ReadonlySet<string>
): {
  byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>>;
  lastupdated: string | null;
} {
  const byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>> = {};
  for (const row of rows) {
    const code = (row.indicator?.id || '') as WorldBankIndicatorCode;
    if (!code || (allowed && !allowed.has(code))) continue;
    const iso3 = row.countryiso3code?.toUpperCase();
    const year = row.date ? Number(row.date) : NaN;
    const value = row.value;
    if (
      !iso3 ||
      iso3.length !== 3 ||
      !Number.isFinite(year) ||
      value === null ||
      value === undefined ||
      !Number.isFinite(value)
    ) {
      continue;
    }
    const bucket = (byCode[code] ??= {});
    const existing = bucket[iso3];
    if (!existing || year > existing.year) bucket[iso3] = { year, value };
  }
  return { byCode, lastupdated: null };
}

/** Look back far enough to skip a trailing null year (e.g. IT.NET.USER.ZS 2025). */
const OVERVIEW_MRV = 8;
const OVERVIEW_BUNDLE_PER_PAGE = 10000;

/**
 * One World Development Indicators call for every overview series.
 * Thirteen separate country/all requests, each allowed to retry for ~11s,
 * were the cold-load path that ran past a minute.
 * mrv>1 lets us keep the latest non-null year when the newest observation is empty.
 */
async function fetchOverviewIndicatorBundle(): Promise<{
  byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>>;
  lastupdated: string | null;
} | null> {
  const codes = OVERVIEW_BATCH_CODES;
  const allowed = new Set<string>(codes);
  const rows: WorldBankIndicatorRow[] = [];
  let lastupdated: string | null = null;
  let page = 1;
  let pages = 1;

  while (page <= pages && page <= 6) {
    const url = `${WORLD_BANK_BASE}/country/all/indicator/${codes.join(';')}?source=2&format=json&mrv=${OVERVIEW_MRV}&per_page=${OVERVIEW_BUNDLE_PER_PAGE}&page=${page}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const payload = (await res.json()) as [
      (WorldBankPageMeta & { message?: unknown }) | undefined,
      WorldBankIndicatorRow[] | undefined,
    ];
    if (!Array.isArray(payload) || !Array.isArray(payload[1])) return null;
    if (payload[0] && 'message' in (payload[0] as object) && (payload[0] as { message?: unknown }).message) {
      return null;
    }
    if (payload[0]?.lastupdated) lastupdated = payload[0].lastupdated;
    const reportedPages = typeof payload[0]?.pages === 'number' && payload[0].pages > 0 ? payload[0].pages : 1;
    pages = reportedPages;
    rows.push(...payload[1]);
    if (payload[1].length === 0) break;
    page += 1;
  }

  const parsed = readIndicatorPoints(rows, allowed);
  const populated = codes.filter((code) => Object.keys(parsed.byCode[code] ?? {}).length > 0);
  if (populated.length < codes.length - 2) return null;
  return { byCode: parsed.byCode, lastupdated };
}

async function fetchLatestIndicatorPoints(
  codes: readonly WorldBankIndicatorCode[],
  bypassCache = false
): Promise<Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>>> {
  const byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>> = {};
  await runWithConcurrency(codes, codes.length, async (code) => {
    const cacheKey = `${code}:${OVERVIEW_MRV}`;
    const cached = wbIndicatorSeriesCache.get(cacheKey);
    if (!bypassCache && cached && Date.now() - cached.ts < WB_INDICATOR_CACHE_TTL_MS) {
      byCode[code] = cached.points;
      return;
    }
    try {
      const rows: WorldBankIndicatorRow[] = [];
      let lastupdated: string | null = null;
      let page = 1;
      let pages = 1;
      while (page <= pages && page <= 8) {
        const url = `${WORLD_BANK_BASE}/country/all/indicator/${code}?format=json&mrv=${OVERVIEW_MRV}&per_page=1000&page=${page}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
        if (!res.ok) return;
        const payload = (await res.json()) as [WorldBankPageMeta?, WorldBankIndicatorRow[]?];
        const pageRows = Array.isArray(payload?.[1]) ? payload[1] : [];
        if (payload?.[0]?.lastupdated) lastupdated = payload[0].lastupdated;
        const reportedPages =
          typeof payload?.[0]?.pages === 'number' && payload[0].pages > 0 ? payload[0].pages : 1;
        pages = reportedPages;
        rows.push(...pageRows);
        if (pageRows.length === 0) break;
        page += 1;
      }
      const parsed = readIndicatorPoints(
        rows.map((row) => ({ ...row, indicator: row.indicator ?? { id: code } })),
        new Set([code])
      );
      const points = parsed.byCode[code];
      if (!points || Object.keys(points).length === 0) return;
      byCode[code] = points;
      wbIndicatorSeriesCache.set(cacheKey, {
        points,
        lastupdated,
        ts: Date.now(),
      });
    } catch {
      // Leave the code missing so the caller can report it.
    }
  });
  return byCode;
}

export async function loadWorldBankOverviewFromUpstream(options?: {
  codes?: readonly WorldBankIndicatorCode[];
  forceRefresh?: boolean;
}): Promise<{
  metricsByIso3: Record<string, CountryOverviewMetrics>;
  catalogUpdated: string | null;
  failedCodes: WorldBankIndicatorCode[];
}> {
  const targetCodes = options?.codes?.length ? [...options.codes] : [...OVERVIEW_BATCH_CODES];
  const byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>> = {};
  let catalogUpdated: string | null = null;

  if (!options?.codes?.length) {
    try {
      const bundled = await fetchOverviewIndicatorBundle();
      if (bundled) {
        Object.assign(byCode, bundled.byCode);
        catalogUpdated = bundled.lastupdated;
      }
    } catch {
      // Fall through to one short parallel pass.
    }
  }

  const missing = targetCodes.filter((code) => Object.keys(byCode[code] ?? {}).length === 0);
  if (missing.length > 0) {
    const filled = await fetchLatestIndicatorPoints(missing, Boolean(options?.forceRefresh));
    for (const code of missing) {
      if (filled[code] && Object.keys(filled[code] ?? {}).length > 0) {
        byCode[code] = filled[code];
      }
    }
  }

  const failedCodes = targetCodes.filter((code) => Object.keys(byCode[code] ?? {}).length === 0);
  for (const code of targetCodes) {
    byCode[code] ??= {};
  }
  const metricsByIso3 = buildOverviewMetricsFromCodeMap(byCode, !options?.codes?.length);
  return { metricsByIso3, catalogUpdated, failedCodes };
}

export async function fetchOverviewMetricsBatch(
  forceRefresh = false
): Promise<{
  metricsByIso3: Record<string, CountryOverviewMetrics>;
  timestamp: number;
  catalogUpdated: string | null;
  failedCodes: WorldBankIndicatorCode[];
}> {
  const cacheKey = 'wb_overview_batch_v7';
  if (!forceRefresh) {
    const cached = readCache<{
      metricsByIso3: Record<string, CountryOverviewMetrics>;
      catalogUpdated: string | null;
      failedCodes?: WorldBankIndicatorCode[];
    }>(cacheKey, OVERVIEW_CLIENT_TTL_MS);
    if (cached?.data?.metricsByIso3 && (cached.data.failedCodes?.length ?? 0) === 0) {
      return {
        metricsByIso3: cached.data.metricsByIso3,
        timestamp: cached.timestamp,
        catalogUpdated: cached.data.catalogUpdated ?? null,
        failedCodes: [],
      };
    }
  }

  const finalizeWithStaleBackfill = (
    metricsByIso3: Record<string, CountryOverviewMetrics>,
    catalogUpdated: string | null,
    failedCodes: WorldBankIndicatorCode[]
  ) => {
    let remainingFailed = failedCodes;
    if (remainingFailed.length > 0) {
      const stale = readCacheStale<{
        metricsByIso3: Record<string, CountryOverviewMetrics>;
        catalogUpdated: string | null;
      }>(cacheKey);
      if (stale?.data?.metricsByIso3) {
        const filled = mergeOverviewMetricFields(
          metricsByIso3,
          stale.data.metricsByIso3,
          remainingFailed
        );
        remainingFailed = remainingFailed.filter((code) => !filled.has(code));
        if (!catalogUpdated && stale.data.catalogUpdated) {
          catalogUpdated = stale.data.catalogUpdated;
        }
      }
    }
    const payload = {
      metricsByIso3,
      catalogUpdated,
      failedCodes: remainingFailed,
    };
    const timestamp =
      remainingFailed.length === 0 ? writeCache(cacheKey, payload) : Date.now();
    return { ...payload, timestamp };
  };

  try {
    const res = await fetch(
      `/api/overview-metrics${forceRefresh ? '?refresh=1' : ''}`,
      forceRefresh ? { cache: 'no-store' } : undefined
    );
    if (res.ok) {
      const data = (await res.json()) as {
        metricsByIso3?: Record<string, CountryOverviewMetrics>;
        catalogUpdated?: string | null;
        failedCodes?: WorldBankIndicatorCode[];
      };
      if (data.metricsByIso3) {
        const mergedMetrics: Record<string, CountryOverviewMetrics> = { ...data.metricsByIso3 };
        let catalogUpdated = data.catalogUpdated ?? null;
        let failedCodes = Array.isArray(data.failedCodes) ? [...data.failedCodes] : [];

        // If the server proxy missed any series (e.g. datacenter IP throttling), recover
        // ONLY the missing series directly from api.worldbank.org (CORS *) in the browser.
        if (failedCodes.length > 0) {
          try {
            const recovered = await loadWorldBankOverviewFromUpstream({
              codes: failedCodes,
              forceRefresh,
            });
            const recoveredCodes = failedCodes.filter(
              (code) => !recovered.failedCodes.includes(code)
            );
            if (recoveredCodes.length > 0) {
              mergeOverviewMetricFields(mergedMetrics, recovered.metricsByIso3, recoveredCodes);
              failedCodes = recovered.failedCodes;
              catalogUpdated = newestCatalogDate([catalogUpdated, recovered.catalogUpdated]);
            }
          } catch {
            // Keep proxy data and fall through to stale backfill below
          }
        }

        return finalizeWithStaleBackfill(mergedMetrics, catalogUpdated, failedCodes);
      }
    }
  } catch {
    // Fall through to a direct World Bank fetch if the proxy is unavailable.
  }

  try {
    const upstream = await loadWorldBankOverviewFromUpstream({ forceRefresh });
    return finalizeWithStaleBackfill(
      upstream.metricsByIso3,
      upstream.catalogUpdated,
      upstream.failedCodes
    );
  } catch (err) {
    const stale = readCacheStale<{
      metricsByIso3: Record<string, CountryOverviewMetrics>;
      catalogUpdated: string | null;
      failedCodes?: WorldBankIndicatorCode[];
    }>(cacheKey);
    if (stale?.data?.metricsByIso3) {
      return {
        metricsByIso3: stale.data.metricsByIso3,
        timestamp: stale.timestamp,
        catalogUpdated: stale.data.catalogUpdated ?? null,
        failedCodes: stale.data.failedCodes ?? [],
      };
    }
    throw err;
  }
}

let industryBatchInflight: Promise<IndustrySnapshotsPayload> | null = null;

export async function loadWorldBankIndustrySnapshotsFromUpstream(options?: {
  forceRefresh?: boolean;
}): Promise<IndustrySnapshotsPayload> {
  const bypassCache = Boolean(options?.forceRefresh);
  const byCode: Partial<Record<WorldBankIndicatorCode, Record<string, IndicatorPoint>>> = {};
  const catalogDates: Array<string | null> = [];
  const failedCodes: WorldBankIndicatorCode[] = [];

  // Controlled concurrency avoids tripping World Bank's edge rate limiter / 502 bursts.
  const firstPass = await runWithConcurrency(INDUSTRY_BATCH_CODES, 5, async (code) => {
    try {
      const value = await fetchWorldBankBatchIndicator(code, 5, 2500, { bypassCache });
      return { status: 'fulfilled' as const, value };
    } catch (reason) {
      return { status: 'rejected' as const, reason };
    }
  });

  const retryIndices: number[] = [];
  firstPass.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      byCode[INDUSTRY_BATCH_CODES[idx]] = res.value.points;
      catalogDates.push(res.value.lastupdated);
    } else {
      retryIndices.push(idx);
    }
  });

  if (retryIndices.length > 0) {
    await delayMs(500);
    const retried = await runWithConcurrency(retryIndices, 2, async (idx) => {
      try {
        const value = await fetchWorldBankBatchIndicator(INDUSTRY_BATCH_CODES[idx], 5, 2500, {
          bypassCache,
        });
        return { status: 'fulfilled' as const, value };
      } catch (reason) {
        return { status: 'rejected' as const, reason };
      }
    });
    retryIndices.forEach((codeIdx, pos) => {
      const code = INDUSTRY_BATCH_CODES[codeIdx];
      const outcome = retried[pos];
      if (outcome.status === 'fulfilled') {
        byCode[code] = outcome.value.points;
        catalogDates.push(outcome.value.lastupdated);
      } else {
        byCode[code] = {};
        failedCodes.push(code);
      }
    });
  }

  const allIso3 = new Set<string>();
  Object.values(byCode).forEach((map) => {
    if (!map) return;
    Object.keys(map).forEach((iso3) => allIso3.add(iso3));
  });

  const snapshotsByIso3: Record<string, CountryIndustrialSnapshot> = {};
  for (const iso3 of allIso3) {
    snapshotsByIso3[iso3] = {
      gdpUsd: byCode['NY.GDP.MKTP.CD']?.[iso3] ?? null,
      gdpPerCapitaUsd: byCode['NY.GDP.PCAP.CD']?.[iso3] ?? null,
      gdpGrowthPct: byCode['NY.GDP.MKTP.KD.ZG']?.[iso3] ?? null,
      mfgValueAddedUsd: byCode['NV.IND.MANF.CD']?.[iso3] ?? null,
      mfgShareGdpPct: byCode['NV.IND.MANF.ZS']?.[iso3] ?? null,
      mfgGrowthPct: byCode['NV.IND.MANF.KD.ZG']?.[iso3] ?? null,
      indShareGdpPct: byCode['NV.IND.TOTL.ZS']?.[iso3] ?? null,
      indGrowthPct: byCode['NV.IND.TOTL.KD.ZG']?.[iso3] ?? null,
      agrShareGdpPct: byCode['NV.AGR.TOTL.ZS']?.[iso3] ?? null,
      agrGrowthPct: byCode['NV.AGR.TOTL.KD.ZG']?.[iso3] ?? null,
      srvShareGdpPct: byCode['NV.SRV.TOTL.ZS']?.[iso3] ?? null,
      srvGrowthPct: byCode['NV.SRV.TOTL.KD.ZG']?.[iso3] ?? null,
      merchExportsUsd: byCode['TX.VAL.MRCH.CD.WT']?.[iso3] ?? null,
      serviceExportsUsd: byCode['BX.GSR.NFSV.CD']?.[iso3] ?? null,
      mfgExportsPctMerch: byCode['TX.VAL.MANF.ZS.UN']?.[iso3] ?? null,
      highTechExportsUsd: byCode['TX.VAL.TECH.CD']?.[iso3] ?? null,
      highTechExportsPctMfg: byCode['TX.VAL.TECH.MF.ZS']?.[iso3] ?? null,
      fuelExportsPctMerch: byCode['TX.VAL.FUEL.ZS.UN']?.[iso3] ?? null,
      oresMetalsExportsPctMerch: byCode['TX.VAL.MMTL.ZS.UN']?.[iso3] ?? null,
      foodExportsPctMerch: byCode['TX.VAL.FOOD.ZS.UN']?.[iso3] ?? null,
      ictServiceExportsUsd: byCode['BX.GSR.CCIS.CD']?.[iso3] ?? null,
      ictServiceExportsPct: byCode['BX.GSR.CCIS.ZS']?.[iso3] ?? null,
      transportServiceExportsPct: byCode['BX.GSR.TRAN.ZS']?.[iso3] ?? null,
      tourismReceiptsUsd: byCode['ST.INT.RCPT.CD']?.[iso3] ?? null,
      exportsPctGdp: byCode['NE.EXP.GNFS.ZS']?.[iso3] ?? null,
      importsPctGdp: byCode['NE.IMP.GNFS.ZS']?.[iso3] ?? null,
      fdiNetInflowsPctGdp: byCode['BX.KLT.DINV.WD.GD.ZS']?.[iso3] ?? null,
      capitalFormationPctGdp: byCode['NE.GDI.FTOT.ZS']?.[iso3] ?? null,
      naturalResourceRentsPctGdp: byCode['NY.GDP.TOTL.RT.ZS']?.[iso3] ?? null,
      mineralRentsPctGdp: byCode['NY.GDP.MINR.RT.ZS']?.[iso3] ?? null,
      healthSpendPctGdp: byCode['SH.XPD.CHEX.GD.ZS']?.[iso3] ?? null,
      educationSpendPctGdp: byCode['SE.XPD.TOTL.GD.ZS']?.[iso3] ?? null,
      militarySpendPctGdp: byCode['MS.MIL.XPND.GD.ZS']?.[iso3] ?? null,
      electricityAccessPct: byCode['EG.ELC.ACCS.ZS']?.[iso3] ?? null,
      renewableEnergyPct: byCode['EG.FEC.RNEW.ZS']?.[iso3] ?? null,
      internetUsersPct: byCode['IT.NET.USER.ZS']?.[iso3] ?? null,
      totalLaborForce: byCode['SL.TLF.TOTL.IN']?.[iso3] ?? null,
      unemploymentPct: byCode['SL.UEM.TOTL.ZS']?.[iso3] ?? null,
      indEmploymentPct: byCode['SL.IND.EMPL.ZS']?.[iso3] ?? null,
      agrEmploymentPct: byCode['SL.AGR.EMPL.ZS']?.[iso3] ?? null,
      srvEmploymentPct: byCode['SL.SRV.EMPL.ZS']?.[iso3] ?? null,
    };
  }

  return {
    snapshotsByIso3,
    catalogUpdated: newestCatalogDate(catalogDates),
    failedCodes,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchIndustrySnapshotsBatch(
  forceRefresh = false
): Promise<IndustrySnapshotsPayload> {
  const cacheKey = 'wb_industry_batch_v2';
  if (!forceRefresh) {
    const cached = readCache<IndustrySnapshotsPayload>(cacheKey, OVERVIEW_CLIENT_TTL_MS);
    if (cached?.data?.snapshotsByIso3 && Object.keys(cached.data.snapshotsByIso3).length > 50) {
      return cached.data;
    }
    if (industryBatchInflight) {
      return industryBatchInflight;
    }
  }

  const run = (async (): Promise<IndustrySnapshotsPayload> => {
    try {
      const res = await fetch(
        `/api/industry-leaderboard${forceRefresh ? '?refresh=1' : ''}`,
        forceRefresh ? { cache: 'no-store' } : undefined
      );
      if (res.ok) {
        const data = (await res.json()) as IndustrySnapshotsPayload;
        if (data?.snapshotsByIso3 && Object.keys(data.snapshotsByIso3).length > 0) {
          if ((data.failedCodes?.length ?? 0) <= 4) {
            writeCache(cacheKey, data);
          }
          return data;
        }
      }
    } catch {
      // Fall back to direct upstream World Bank batching
    }
    const upstream = await loadWorldBankIndustrySnapshotsFromUpstream({ forceRefresh });
    if (upstream.failedCodes.length <= 4) {
      writeCache(cacheKey, upstream);
    }
    return upstream;
  })();

  if (!forceRefresh) {
    industryBatchInflight = run.finally(() => {
      if (industryBatchInflight === run) {
        industryBatchInflight = null;
      }
    });
    return industryBatchInflight;
  }
  return run;
}

interface WorldBankMultiRecord extends WorldBankRecord {
  indicator?: { id?: string };
}

async function fetchCountryIndicatorChunk(
  iso3: string,
  codes: WorldBankIndicatorCode[]
): Promise<Partial<CountryFullIndicators>> {
  const joined = codes.join(';');
  const url = `${WORLD_BANK_BASE}/country/${encodeURIComponent(iso3)}/indicator/${joined}?source=2&format=json&mrv=15&per_page=800`;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 1; attempt++) {
    if (attempt > 0) await delayMs(350);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      if (!res.ok) {
        throw new Error(`World Bank chunk error (${res.status})`);
      }
      const payload = (await res.json()) as [unknown, WorldBankMultiRecord[]?];
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
        throw new Error('World Bank chunk returned non-data envelope');
      }
      const rows = payload[1];

      const buckets = new Map<WorldBankIndicatorCode, IndicatorPoint[]>();
      codes.forEach((c) => buckets.set(c, []));

      for (const row of rows) {
        const code = row.indicator?.id as WorldBankIndicatorCode | undefined;
        const year = row.date ? Number(row.date) : NaN;
        const value = row.value;
        if (
          !code ||
          !buckets.has(code) ||
          !Number.isFinite(year) ||
          value === null ||
          value === undefined ||
          !Number.isFinite(value)
        ) {
          continue;
        }
        buckets.get(code)!.push({ year, value });
      }

      const out: Partial<CountryFullIndicators> = {};
      for (const code of codes) {
        const pts = (buckets.get(code) ?? []).sort((a, b) => a.year - b.year);
        out[code] = {
          code,
          latest: pts.length > 0 ? pts[pts.length - 1] : null,
          history: pts,
        };
      }
      return out;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('World Bank chunk failed');
}

export async function loadCountryFullIndicatorsFromUpstream(
  iso3: string
): Promise<CountryFullIndicators> {
  const upper = iso3.toUpperCase();
  const allCodes = ALL_WORLD_BANK_INDICATORS.map((d) => d.code);
  // Three parallel WDI calls instead of nine chunks plus a per-code retry fan-out.
  const chunkSize = 22;
  const chunks: WorldBankIndicatorCode[][] = [];
  for (let i = 0; i < allCodes.length; i += chunkSize) {
    chunks.push(allCodes.slice(i, i + chunkSize));
  }

  const indicators = {} as CountryFullIndicators;
  const chunkResults = await runWithConcurrency(chunks, chunks.length, async (chunk) => {
    try {
      const value = await fetchCountryIndicatorChunk(upper, chunk);
      return { status: 'fulfilled' as const, value };
    } catch (reason) {
      return { status: 'rejected' as const, reason };
    }
  });

  const missingChunks: WorldBankIndicatorCode[][] = [];
  chunks.forEach((chunk, idx) => {
    const res = chunkResults[idx];
    if (res.status === 'fulfilled') {
      chunk.forEach((code) => {
        indicators[code] = res.value[code] ?? { code, latest: null, history: [] };
      });
    } else {
      missingChunks.push(chunk);
    }
  });

  if (missingChunks.length > 0) {
    const retried = await runWithConcurrency(missingChunks, missingChunks.length, async (chunk) => {
      try {
        const value = await fetchCountryIndicatorChunk(upper, chunk);
        return { status: 'fulfilled' as const, value, chunk };
      } catch {
        return { status: 'rejected' as const, value: null, chunk };
      }
    });
    for (const outcome of retried) {
      for (const code of outcome.chunk) {
        indicators[code] =
          outcome.status === 'fulfilled'
            ? (outcome.value?.[code] ?? { code, latest: null, history: [] })
            : { code, latest: null, history: [] };
      }
    }
  }

  return indicators;
}

export async function fetchCountryFullIndicators(
  iso3: string,
  forceRefresh = false
): Promise<{ indicators: CountryFullIndicators; timestamp: number }> {
  const upper = iso3.toUpperCase();
  const cacheKey = `wb_country_v8_${upper}`;
  if (!forceRefresh) {
    const cached = readCache<CountryFullIndicators>(cacheKey);
    if (cached) {
      return { indicators: cached.data, timestamp: cached.timestamp };
    }
  }

  try {
    const res = await fetch(
      `/api/country-indicators/${encodeURIComponent(upper)}${forceRefresh ? '?refresh=1' : ''}`
    );
    if (res.ok) {
      const data = (await res.json()) as { indicators?: CountryFullIndicators };
      if (data?.indicators) {
        const timestamp = writeCache(cacheKey, data.indicators);
        return { indicators: data.indicators, timestamp };
      }
    }
  } catch {
    // Fall back to direct World Bank upstream if server proxy is unreachable
  }

  try {
    const indicators = await loadCountryFullIndicatorsFromUpstream(upper);
    const timestamp = writeCache(cacheKey, indicators);
    return { indicators, timestamp };
  } catch (err) {
    const stale = readCacheStale<CountryFullIndicators>(cacheKey);
    if (stale?.data) {
      return { indicators: stale.data, timestamp: stale.timestamp };
    }
    throw err;
  }
}

export async function fetchCountryBriefing(payload: {
  iso3: string;
  countryName: string;
  subregion: string;
  capital: string;
  gdpDisplay: string;
  populationDisplay: string;
  gdpGrowthDisplay: string;
}): Promise<CountryBriefing> {
  const res = await fetch('/api/briefing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<CountryBriefing> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Briefing request failed (${res.status})`);
  }

  return {
    iso3: payload.iso3,
    countryName: payload.countryName,
    content: data.content || '',
    sources: Array.isArray(data.sources) ? data.sources : [],
    generatedAt: data.generatedAt || new Date().toISOString(),
  };
}

export async function fetchCountrySectorReport(payload: {
  iso3: string;
  countryName: string;
  subregion: string;
  sectorId: import('../types/atlas').IndustrySectorId;
  subSectorId?: string;
  subSectorLabel?: string;
  searchKeywords?: string;
  worldBankContext: string;
  forceRefresh?: boolean;
}): Promise<import('../types/atlas').CountrySectorReport> {
  const res = await fetch('/api/sector-deep-dive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<
    import('../types/atlas').CountrySectorReport
  > & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Sector deep-dive request failed (${res.status})`);
  }

  return {
    iso3: payload.iso3,
    countryName: payload.countryName,
    sectorId: data.sectorId ?? payload.sectorId,
    sectorLabel: data.sectorLabel ?? payload.sectorId,
    content: data.content || '',
    sources: Array.isArray(data.sources) ? data.sources : [],
    generatedAt: data.generatedAt || new Date().toISOString(),
  };
}

export async function fetchCountryDossier(
  country: CountryMetadata,
  forceRefresh = false
): Promise<CountryDossierData> {
  const upper = country.cca3.toUpperCase();
  const cacheKey = `country_dossier_v1_${upper}`;
  if (!forceRefresh) {
    const cached = readCache<CountryDossierData>(cacheKey);
    if (cached) {
      return cached.data;
    }
  }

  const params = new URLSearchParams({
    name: country.name,
    officialName: country.officialName,
  });
  if (country.latlng) {
    params.set('lat', String(country.latlng[0]));
    params.set('lon', String(country.latlng[1]));
  }
  if (forceRefresh) {
    params.set('refresh', '1');
  }

  try {
    const res = await fetch(
      `/api/country-dossier/${encodeURIComponent(upper)}?${params.toString()}`
    );
    if (!res.ok) {
      throw new Error(`Country dossier API error (${res.status})`);
    }
    const data = (await res.json()) as CountryDossierData;
    writeCache(cacheKey, data);
    return data;
  } catch (err) {
    const stale = readCacheStale<CountryDossierData>(cacheKey);
    if (stale?.data) return stale.data;
    throw err;
  }
}

export async function fetchCountryAiIntelligence(payload: {
  iso3: string;
  countryName: string;
  subregion: string;
  internetPct?: number | null;
  gdpPerCapita?: number | null;
  forceRefresh?: boolean;
}): Promise<CountryAiIntelligence> {
  const upper = payload.iso3.toUpperCase();
  const cacheKey = `ai_intel_v2_${upper}`;
  if (!payload.forceRefresh) {
    const cached = readCache<CountryAiIntelligence>(cacheKey);
    if (cached) return cached.data;
  }

  const baseline = AI_READINESS_BASELINES[upper] ?? null;
  const res = await fetch('/api/ai-intelligence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      iso3: upper,
      baseline,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<CountryAiIntelligence> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `AI intelligence request failed (${res.status})`);
  }
  const result = data as CountryAiIntelligence;
  writeCache(cacheKey, result);
  return result;
}

export async function fetchCountryTrendsSentiment(payload: {
  iso2: string;
  iso3: string;
  countryName: string;
  subregion: string;
  horizon: TimeHorizon;
  forceRefresh?: boolean;
}): Promise<CountryTrendsSentiment> {
  const upper3 = payload.iso3.toUpperCase();
  const upper2 = payload.iso2.toUpperCase();
  const cacheKey = `trends_sent_v3_${upper3}_${payload.horizon}`;
  if (!payload.forceRefresh) {
    const cached = readCache<CountryTrendsSentiment>(cacheKey);
    if (cached && Date.now() - cached.timestamp < 1000 * 60 * 30) {
      return cached.data;
    }
  }

  const res = await fetch('/api/trends-sentiment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      iso2: upper2,
      iso3: upper3,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<CountryTrendsSentiment> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Trends & sentiment request failed (${res.status})`);
  }
  const result = data as CountryTrendsSentiment;
  writeCache(cacheKey, result);
  return result;
}

export async function fetchSectorWorkforceProfile(payload: {
  iso3: string;
  countryName: string;
  subregion: string;
  sectorId: IndustrySectorId;
  laborContext: {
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
  forceRefresh?: boolean;
}): Promise<SectorWorkforceProfile> {
  const upper = payload.iso3.toUpperCase();
  const cacheKey = `sector_wf_v1_${upper}_${payload.sectorId}`;
  if (!payload.forceRefresh) {
    const cached = readCache<SectorWorkforceProfile>(cacheKey);
    if (cached) return cached.data;
  }

  const res = await fetch('/api/sector-workforce', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      iso3: upper,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(
      data.error ||
        (res.status === 503
          ? 'Sector employment figures are unavailable right now.'
          : `Sector workforce request failed (${res.status})`)
    );
  }
  const result = normalizeWorkforceProfile(data);
  if (!result) {
    throw new Error('Sector workforce response was incomplete.');
  }
  writeCache(cacheKey, result);
  return result;
}

export async function fetchCountryHumanInterest(
  country: CountryMetadata,
  forceRefresh = false
): Promise<CountryHumanInterestData> {
  const upper = country.cca3.toUpperCase();
  const cacheKey = `human_interest_v1_${upper}`;
  if (!forceRefresh) {
    const cached = readCache<CountryHumanInterestData>(cacheKey);
    if (cached && Date.now() - cached.timestamp < 1000 * 60 * 60) {
      return cached.data;
    }
  }

  const res = await fetch('/api/human-interest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      iso3: upper,
      countryName: country.name,
      forceRefresh,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<CountryHumanInterestData> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Human-interest request failed (${res.status})`);
  }
  const result = data as CountryHumanInterestData;
  writeCache(cacheKey, result);
  return result;
}

export async function fetchGlobalWeatherDisruptions(
  forceRefresh = false
): Promise<GlobalWeatherDisruptionsPayload> {
  const url = `/api/weather-disruptions${forceRefresh ? '?refresh=1' : ''}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Weather disruptions API error (${res.status})`);
  }
  return (await res.json()) as GlobalWeatherDisruptionsPayload;
}

export async function fetchOceanTurmoil(
  forceRefresh = false
): Promise<OceanTurmoilPayload> {
  const url = `/api/ocean-turmoil${forceRefresh ? '?refresh=1' : ''}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Ocean turmoil API error (${res.status})`);
  }
  return (await res.json()) as OceanTurmoilPayload;
}

export async function fetchEncyclopediaArticle(
  country: CountryMetadata,
  source: EncyclopediaSourceId
): Promise<EncyclopediaArticle> {
  const params = new URLSearchParams({
    name: country.name,
    officialName: country.officialName,
    iso3: country.cca3,
    iso2: country.cca2,
    source,
  });
  const res = await fetch(`/api/encyclopedia-reader?${params.toString()}`);
  const data = (await res.json().catch(() => ({}))) as Partial<EncyclopediaArticle> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Encyclopedia reader error (${res.status})`);
  }
  return data as EncyclopediaArticle;
}

export async function fetchCountryOfficialStats(
  country: CountryMetadata,
  forceRefresh = false
): Promise<CountryOfficialStatsPayload> {
  const upper = country.cca3.toUpperCase();
  const cacheKey = `official_stats_v1_${upper}`;
  if (!forceRefresh) {
    const cached = readCache<CountryOfficialStatsPayload>(cacheKey);
    if (cached) return cached.data;
  }

  const params = new URLSearchParams();
  if (country.ccn3) params.set('ccn3', country.ccn3);
  if (forceRefresh) params.set('refresh', '1');
  const qs = params.toString();
  const res = await fetch(`/api/official-stats/${encodeURIComponent(upper)}${qs ? `?${qs}` : ''}`);
  const data = (await res.json().catch(() => ({}))) as Partial<CountryOfficialStatsPayload> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Official statistics error (${res.status})`);
  }
  const result = data as CountryOfficialStatsPayload;
  writeCache(cacheKey, result);
  return result;
}

export async function fetchCountryLiveFeed(
  country: CountryMetadata,
  forceRefresh = false
): Promise<CountryLiveFeedPayload> {
  const upper = country.cca3.toUpperCase();
  const params = new URLSearchParams({
    iso3: upper,
    name: country.name,
  });
  if (forceRefresh) params.set('refresh', '1');

  const res = await fetch(`/api/country-live-feed?${params.toString()}`);
  const data = (await res.json().catch(() => ({}))) as Partial<CountryLiveFeedPayload> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Country live feed error (${res.status})`);
  }
  return data as CountryLiveFeedPayload;
}

export async function fetchYouTubeAreaNews(
  ctx: import('../types/atlas').YouTubeNewsContext,
  options?: { channelId?: string; forceRefresh?: boolean; signal?: AbortSignal }
): Promise<import('../types/atlas').YouTubeNewsPayload> {
  const params = new URLSearchParams({
    area: ctx.areaName,
    kind: ctx.kind,
  });
  if (ctx.iso3) params.set('iso3', ctx.iso3.toUpperCase());
  if (ctx.region) params.set('region', ctx.region);
  if (ctx.perspective) params.set('perspective', ctx.perspective);
  if (ctx.queryOverride) params.set('q', ctx.queryOverride);
  if (options?.channelId) params.set('channelId', options.channelId);
  if (options?.forceRefresh) params.set('refresh', '1');

  const res = await fetch(`/api/youtube/news?${params.toString()}`, {
    signal: options?.signal,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<
    import('../types/atlas').YouTubeNewsPayload
  > & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `YouTube area news error (${res.status})`);
  }
  return data as import('../types/atlas').YouTubeNewsPayload;
}

const RADIO_STATIONS_CLIENT_TTL_MS = 1000 * 60 * 30; // 30 minutes

export async function fetchCountryRadioStations(
  country: Pick<CountryMetadata, 'cca2' | 'cca3' | 'name'>,
  forceRefresh = false
): Promise<CountryRadioPayload> {
  const iso2 = country.cca2.toUpperCase();
  const iso3 = country.cca3.toUpperCase();
  const cacheKey = `radio_stations_v5_${iso3 || iso2}`;

  if (!forceRefresh) {
    const cached = readCache<CountryRadioPayload>(cacheKey, RADIO_STATIONS_CLIENT_TTL_MS);
    if (cached?.data && Array.isArray(cached.data.stations)) {
      return cached.data;
    }
  }

  const params = new URLSearchParams({
    iso2,
    iso3,
    name: country.name,
  });
  if (forceRefresh) params.set('refresh', '1');

  try {
    const res = await fetch(`/api/radio/stations?${params.toString()}`);
    const data = (await res.json().catch(() => ({}))) as Partial<CountryRadioPayload> & {
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || `Live radio stations request failed (${res.status})`);
    }
    const payload: CountryRadioPayload = {
      iso2: data.iso2 || iso2,
      iso3: data.iso3 || iso3,
      countryName: data.countryName || country.name,
      stations: Array.isArray(data.stations) ? data.stations.slice(0, 24) : [],
      source: data.source || 'radio-browser',
      fetchedAt: data.fetchedAt || new Date().toISOString(),
    };
    writeCache(cacheKey, payload);
    return payload;
  } catch (err) {
    const stale = readCacheStale<CountryRadioPayload>(cacheKey);
    if (stale?.data) {
      return stale.data;
    }
    throw err;
  }
}

const FX_RATES_CLIENT_TTL_MS = 1000 * 60 * 30;

export async function fetchFxRates(
  forceRefresh = false
): Promise<import('../utils/dailyDesk').FxRatesSnapshot> {
  const cacheKey = 'fx_rates_usd_v1';
  if (!forceRefresh) {
    const cached = readCache<import('../utils/dailyDesk').FxRatesSnapshot>(
      cacheKey,
      FX_RATES_CLIENT_TTL_MS
    );
    if (cached?.data?.rates) {
      return cached.data;
    }
  }

  const res = await fetch(`/api/fx-rates${forceRefresh ? '?refresh=1' : ''}`);
  if (!res.ok) {
    const stale = readCacheStale<import('../utils/dailyDesk').FxRatesSnapshot>(cacheKey);
    if (stale?.data?.rates) return stale.data;
    throw new Error(`FX rates request failed (${res.status})`);
  }
  const payload = (await res.json()) as import('../utils/dailyDesk').FxRatesSnapshot;
  writeCache(cacheKey, payload);
  return payload;
}

export async function fetchCountryPublicPlaces(params: {
  countryName: string;
  capital?: string;
  iso2?: string;
  topic?: string;
  customQuery?: string;
  latitude?: number | null;
  longitude?: number | null;
  signal?: AbortSignal;
}): Promise<import('../types/atlas').CountryPublicPlacesPayload> {
  const qs = new URLSearchParams();
  qs.set('country', params.countryName);
  if (params.capital) qs.set('capital', params.capital);
  if (params.iso2) qs.set('iso2', params.iso2);
  qs.set('topic', params.topic ?? 'landmarks');
  if (params.customQuery) qs.set('q', params.customQuery);
  if (typeof params.latitude === 'number' && Number.isFinite(params.latitude)) {
    qs.set('lat', String(params.latitude));
  }
  if (typeof params.longitude === 'number' && Number.isFinite(params.longitude)) {
    qs.set('lng', String(params.longitude));
  }
  const cacheKey = `public_places_v1:${qs.toString()}`;
  const cached = readCache<import('../types/atlas').CountryPublicPlacesPayload>(
    cacheKey,
    1000 * 60 * 30
  );
  if (cached) return cached.data;

  const res = await fetch(`/api/public-places?${qs.toString()}`, {
    signal: params.signal,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<
    import('../types/atlas').CountryPublicPlacesPayload
  > & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Public places request failed (${res.status})`);
  }
  const payload = data as import('../types/atlas').CountryPublicPlacesPayload;
  writeCache(cacheKey, payload);
  return payload;
}
