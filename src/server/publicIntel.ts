/**
 * Keyless public-data composers. Figures are copied from the upstream response
 * or omitted. Nothing here is model-written.
 */

import { INDUSTRY_DEEP_CATALOG } from '../data/industryIntelligence.ts';
import type { IndustrySectorId } from '../types/atlas.ts';

export interface PublicNewsItem {
  title: string;
  link: string | null;
  publishedAt: string | null;
  sourceName: string;
}

export interface PublicSource {
  title: string;
  uri: string;
}

export interface IndicatorPointLite {
  year: number;
  value: number;
}

const NEWS_TTL_MS = 10 * 60 * 1000;
const newsCache = new Map<string, { at: number; items: PublicNewsItem[] }>();

export function parseGoogleNewsRss(xml: string, limit = 8): PublicNewsItem[] {
  const items: PublicNewsItem[] = [];
  const seen = new Set<string>();
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const title = decodeXml(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    if (!title) continue;
    let cleanTitle = title;
    let sourceName = decodeXml(block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '') || 'Google News';
    const dash = title.lastIndexOf(' - ');
    if (dash > 24) {
      if (sourceName === 'Google News') sourceName = title.slice(dash + 3).trim() || sourceName;
      cleanTitle = title.slice(0, dash).trim();
    }
    const key = cleanTitle.toLowerCase().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    const link = decodeXml(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '').trim();
    const pub = decodeXml(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '').trim();
    items.push({
      title: cleanTitle,
      link: isHttp(link) ? link : null,
      publishedAt: pub || null,
      sourceName,
    });
  }
  return items;
}

export async function fetchGoogleNews(query: string, limit = 6): Promise<PublicNewsItem[]> {
  const safe = query.trim().slice(0, 280);
  if (!safe) return [];
  const cached = newsCache.get(safe);
  if (cached && Date.now() - cached.at < NEWS_TTL_MS) return cached.items.slice(0, limit);
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(safe)}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: {
        'User-Agent': 'LEFATSHE.WORLD/1.0 (public-atlas)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!res.ok) return [];
    const items = parseGoogleNewsRss(await res.text(), limit);
    newsCache.set(safe, { at: Date.now(), items });
    return items;
  } catch {
    return [];
  }
}

export async function fetchWikipediaLead(title: string): Promise<{
  title: string;
  extract: string;
  url: string;
} | null> {
  const slug = title.trim().replace(/\s+/g, '_');
  if (!slug) return null;
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'LEFATSHE.WORLD/1.0 (public-atlas)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    const extract = json.extract?.trim() ?? '';
    const url = json.content_urls?.desktop?.page;
    if (!extract || !url || !isHttp(url)) return null;
    return { title: json.title || title, extract, url };
  } catch {
    return null;
  }
}

export async function fetchWorldBankPoint(iso3: string, code: string): Promise<IndicatorPointLite | null> {
  try {
    const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(iso3)}/indicator/${encodeURIComponent(code)}?format=json&mrv=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const payload = (await res.json()) as [unknown, Array<{ date?: string; value?: number | null }>?];
    const row = Array.isArray(payload?.[1]) ? payload[1].find((r) => typeof r.value === 'number') : undefined;
    const year = Number(row?.date);
    if (!row || typeof row.value !== 'number' || !Number.isFinite(year)) return null;
    return { year, value: row.value };
  } catch {
    return null;
  }
}

/** IMF DataMapper is often blocked by its CDN. Returns null instead of inventing a forecast. */
export async function fetchImfRealGrowth(iso3: string): Promise<IndicatorPointLite | null> {
  try {
    const url = `https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/${encodeURIComponent(iso3)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/1.0' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      values?: Record<string, Record<string, Record<string, number>>>;
    };
    const series = json.values?.NGDP_RPCH?.[iso3];
    if (!series) return null;
    const current = new Date().getUTCFullYear();
    const points = Object.entries(series)
      .map(([year, value]) => ({ year: Number(year), value: Number(value) }))
      .filter((p) => Number.isFinite(p.year) && Number.isFinite(p.value) && p.year >= current - 1 && p.year <= current + 1)
      .sort((a, b) => b.year - a.year);
    return points[0] ?? null;
  } catch {
    return null;
  }
}

export async function fetchUsdRate(currency: string): Promise<{ date: string; perUsd: number } | null> {
  const code = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code) || code === 'USD') return null;
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?from=USD&to=${code}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { date?: string; rates?: Record<string, number> };
    const rate = json.rates?.[code];
    if (!json.date || typeof rate !== 'number') return null;
    return { date: json.date, perUsd: rate };
  } catch {
    return null;
  }
}

export async function fetchCountryCurrencyCode(iso3: string): Promise<string | null> {
  try {
    const res = await fetch(`https://restcountries.com/v3.1/alpha/${encodeURIComponent(iso3)}?fields=currencies`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json', 'User-Agent': 'LEFATSHE.WORLD/1.0' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { currencies?: Record<string, unknown> };
    const code = json.currencies ? Object.keys(json.currencies)[0] : null;
    return code && /^[A-Z]{3}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

function formatCount(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)} trillion`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)} billion`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)} million`;
  return value.toLocaleString('en-US');
}

export function composeBriefing(input: {
  iso3: string;
  countryName: string;
  subregion: string;
  capital: string;
  headlines: PublicNewsItem[];
  wiki: { title: string; extract: string; url: string } | null;
  population: IndicatorPointLite | null;
  gdp: IndicatorPointLite | null;
  growth: IndicatorPointLite | null;
  inflation: IndicatorPointLite | null;
  imfGrowth: IndicatorPointLite | null;
  fx: { currency: string; date: string; perUsd: number } | null;
  updatedAt: string;
}): { content: string; sources: PublicSource[] } {
  const sources: PublicSource[] = [];
  const add = (title: string, uri: string | null) => {
    if (!uri || sources.some((s) => s.uri === uri)) return;
    sources.push({ title, uri });
  };

  const lines: string[] = [];
  lines.push(`### Latest headlines`);
  lines.push(`English-language items from the Google News RSS search for ${input.countryName}. Updated ${input.updatedAt}.`);
  if (input.headlines.length === 0) {
    lines.push('No headlines came back from the news feed for this query.');
  } else {
    for (const item of input.headlines) {
      const when = item.publishedAt ? ` · ${item.publishedAt}` : '';
      const title = item.link ? `[${item.title}](${item.link})` : item.title;
      lines.push(`- ${title} — ${item.sourceName}${when}`);
      add(item.sourceName || item.title, item.link);
    }
  }

  lines.push('');
  lines.push(`### Indicators on record`);
  const indicatorBits: string[] = [];
  if (input.population) {
    indicatorBits.push(`- Population: ${formatCount(input.population.value)} (World Bank SP.POP.TOTL, ${input.population.year}).`);
  }
  if (input.gdp) {
    indicatorBits.push(`- Nominal GDP: USD ${formatCount(input.gdp.value)} (World Bank NY.GDP.MKTP.CD, ${input.gdp.year}).`);
  }
  if (input.growth) {
    indicatorBits.push(`- Real GDP growth: ${input.growth.value.toFixed(1)}% (World Bank NY.GDP.MKTP.KD.ZG, ${input.growth.year}).`);
  }
  if (input.inflation) {
    indicatorBits.push(`- Inflation, consumer prices: ${input.inflation.value.toFixed(1)}% (World Bank FP.CPI.TOTL.ZG, ${input.inflation.year}).`);
  }
  if (input.imfGrowth) {
    indicatorBits.push(`- IMF real GDP growth: ${input.imfGrowth.value.toFixed(1)}% (WEO NGDP_RPCH, ${input.imfGrowth.year}).`);
    add('IMF DataMapper NGDP_RPCH', `https://www.imf.org/external/datamapper/NGDP_RPCH@WEO/${input.iso3}`);
  } else {
    indicatorBits.push('- IMF DataMapper did not return a growth figure from this server (the host often blocks datacenter requests). No forecast is filled in.');
  }
  if (input.fx) {
    indicatorBits.push(`- Exchange rate: 1 USD = ${input.fx.perUsd.toLocaleString('en-US')} ${input.fx.currency} (Frankfurter, ECB reference rates, ${input.fx.date}).`);
    add('Frankfurter / ECB reference rates', 'https://www.frankfurter.app/');
  }
  if (input.capital || input.subregion) {
    indicatorBits.push(`- Place: ${[input.capital, input.subregion].filter(Boolean).join(' · ')}.`);
  }
  lines.push(indicatorBits.join('\n'));
  add('World Bank Open Data', `https://data.worldbank.org/country/${input.iso3}`);

  lines.push('');
  lines.push(`### Context`);
  if (input.wiki) {
    lines.push(input.wiki.extract);
    lines.push('');
    lines.push(`Source: [${input.wiki.title} on Wikipedia](${input.wiki.url}).`);
    add(input.wiki.title, input.wiki.url);
  } else {
    lines.push('No English Wikipedia summary was available for this name.');
  }
  lines.push('');
  lines.push(`_Composed from public feeds at ${input.updatedAt}. Not model-written text._`);

  return { content: lines.join('\n'), sources };
}

export async function buildCountryBriefing(input: {
  iso3: string;
  countryName: string;
  subregion: string;
  capital: string;
}): Promise<{ iso3: string; countryName: string; content: string; sources: PublicSource[]; generatedAt: string }> {
  const iso3 = input.iso3.toUpperCase();
  const [headlines, wiki, population, gdp, growth, inflation, imfGrowth, currency] = await Promise.all([
    fetchGoogleNews(`"${input.countryName}"`, 6),
    fetchWikipediaLead(input.countryName),
    fetchWorldBankPoint(iso3, 'SP.POP.TOTL'),
    fetchWorldBankPoint(iso3, 'NY.GDP.MKTP.CD'),
    fetchWorldBankPoint(iso3, 'NY.GDP.MKTP.KD.ZG'),
    fetchWorldBankPoint(iso3, 'FP.CPI.TOTL.ZG'),
    fetchImfRealGrowth(iso3),
    fetchCountryCurrencyCode(iso3),
  ]);
  const fxRate = currency ? await fetchUsdRate(currency) : null;
  const generatedAt = new Date().toISOString();
  const composed = composeBriefing({
    iso3,
    countryName: input.countryName,
    subregion: input.subregion,
    capital: input.capital,
    headlines,
    wiki,
    population,
    gdp,
    growth,
    inflation,
    imfGrowth,
    fx: fxRate && currency ? { currency, date: fxRate.date, perUsd: fxRate.perUsd } : null,
    updatedAt: generatedAt,
  });
  return { iso3, countryName: input.countryName, ...composed, generatedAt };
}

const SECTOR_SEARCH_TERMS: Record<string, string> = {
  all: '(industry OR manufacturing OR exports OR investment OR infrastructure)',
  manufacturing: '(manufacturing OR factory OR "industrial zone" OR exports OR cement OR steel)',
  mining: '(mining OR minerals OR copper OR cobalt OR lithium OR gold OR smelter)',
  energy: '(energy OR solar OR wind OR hydro OR geothermal OR power OR LNG OR refinery)',
  ev: '("electric vehicle" OR EV OR "battery swapping" OR gigafactory OR e-mobility)',
  ice: '(automotive OR "vehicle assembly" OR carmakers OR OEM OR vehicle exports)',
  tech: '(technology OR fintech OR telecom OR "data center" OR AI OR startup)',
  agriculture: '(agriculture OR agribusiness OR cocoa OR coffee OR horticulture OR harvest)',
  finance: '(banking OR finance OR "capital markets" OR fintech OR central bank)',
  healthcare: '(healthcare OR pharmaceutical OR vaccine OR hospital OR biotech)',
  construction: '(infrastructure OR port OR railway OR construction OR housing)',
  services: '(logistics OR port OR shipping OR trade OR retail OR BPO)',
  tourism: '(tourism OR aviation OR airline OR hospitality OR arrivals)',
  education: '(university OR STEM OR vocational OR TVET OR edtech OR research)',
  creative: '(film OR music OR streaming OR Nollywood OR Afrobeats OR gaming)',
  aerospace: '(aerospace OR satellite OR aviation OR MRO OR drone OR space)',
};

const SECTOR_NOISE_REGEX =
  /\b(olympic|olympics|gold medal|silver medal|bronze medal|world cup|premier league|champions league|football|soccer|cricket|rugby|basketball|tennis|boxing|celebrity|gossip)\b/i;

export async function buildSectorBriefing(input: {
  iso3: string;
  countryName: string;
  sectorLabel: string;
  sectorId: string;
  subSectorId?: string;
  subSectorLabel?: string;
  searchKeywords?: string;
  worldBankContext: string;
}): Promise<{ content: string; sources: PublicSource[]; generatedAt: string }> {
  const customTerms = input.searchKeywords
    ? `(${input.searchKeywords
        .split(/\s+/)
        .filter((w) => w.length > 2)
        .slice(0, 6)
        .join(' OR ')})`
    : SECTOR_SEARCH_TERMS[input.sectorId] || input.sectorLabel;
  const query = `"${input.countryName}" ${customTerms} -olympic -medal -football -soccer -cricket`;
  const rawHeadlines = await fetchGoogleNews(query, 12);
  const headlines = rawHeadlines
    .filter((h) => !SECTOR_NOISE_REGEX.test(h.title))
    .slice(0, 7);
  const generatedAt = new Date().toISOString();
  const sources: PublicSource[] = [];

  const catalog = INDUSTRY_DEEP_CATALOG[(input.sectorId as IndustrySectorId) || 'all'] ?? INDUSTRY_DEEP_CATALOG.all;
  const countryChampions = catalog.champions.filter(
    (c) => c.iso3 === input.iso3 && (!input.subSectorId || c.subSectorId === input.subSectorId)
  );
  const countryHubs = catalog.hubs.filter(
    (h) => h.iso3 === input.iso3 && (!input.subSectorId || h.subSectorId === input.subSectorId)
  );

  const headingLabel = input.subSectorLabel
    ? `${input.sectorLabel} · ${input.subSectorLabel} in ${input.countryName}`
    : `${input.sectorLabel} in ${input.countryName}`;

  const lines: string[] = [
    `### ${headingLabel}`,
    '',
    input.worldBankContext
      ? `**Official Statistical Baseline:** ${input.worldBankContext}`
      : 'No World Bank context string was attached to this request.',
  ];

  if (countryChampions.length > 0 || countryHubs.length > 0) {
    lines.push('', '### Verified Domestic Champions & Industrial Zones', '');
    for (const ch of countryChampions) {
      sources.push({ title: `${ch.name} (${ch.sourceLabel})`, uri: ch.sourceUrl });
      lines.push(`- **${ch.name}** (${ch.role}) — ${ch.scaleHeadline}`);
    }
    for (const hub of countryHubs) {
      lines.push(`- **${hub.name}** — ${hub.specialization}. ${hub.whyItMatters}`);
    }
  }

  lines.push(
    '',
    '### Live Public Dispatches & Filings',
    '',
    headlines.length === 0
      ? 'The live news feed returned no recent items for this specific sector query.'
      : headlines
          .map((item) => {
            if (item.link) sources.push({ title: item.sourceName || item.title, uri: item.link });
            const when = item.publishedAt ? ` · ${item.publishedAt}` : '';
            const title = item.link ? `[${item.title}](${item.link})` : item.title;
            return `- ${title} — ${item.sourceName}${when}`;
          })
          .join('\n'),
    '',
    `_Updated ${generatedAt}. Headlines are live Google News RSS; corporate benchmarks cite public filings; macro shares cite World Bank / ILO series._`
  );

  sources.push({
    title: 'World Bank Open Data',
    uri: `https://data.worldbank.org/country/${input.iso3}`,
  });
  return { content: lines.join('\n'), sources, generatedAt };
}

export function sectorEmploymentShare(
  sectorId: string,
  ctx: { agrEmplPct?: number | null; indEmplPct?: number | null; srvEmplPct?: number | null }
): { pct: number | null; basis: string } {
  const agr = new Set(['agriculture']);
  const ind = new Set(['manufacturing', 'mining', 'energy', 'construction', 'ev', 'ice']);
  if (sectorId === 'all') return { pct: 100, basis: 'the whole reported labor force' };
  if (agr.has(sectorId)) {
    return {
      pct: typeof ctx.agrEmplPct === 'number' ? ctx.agrEmplPct : null,
      basis: 'World Bank / ILO employment in agriculture (SL.AGR.EMPL.ZS), not a finer crop or firm split',
    };
  }
  if (ind.has(sectorId)) {
    return {
      pct: typeof ctx.indEmplPct === 'number' ? ctx.indEmplPct : null,
      basis: 'World Bank / ILO employment in industry (SL.IND.EMPL.ZS). This is the whole industry group, not this sub-sector alone',
    };
  }
  return {
    pct: typeof ctx.srvEmplPct === 'number' ? ctx.srvEmplPct : null,
    basis: 'World Bank / ILO employment in services (SL.SRV.EMPL.ZS). This is the whole services group, not this sub-sector alone',
  };
}

const EMPLOYMENT_CODES = {
  totalLaborForce: 'SL.TLF.TOTL.IN',
  agrEmplPct: 'SL.AGR.EMPL.ZS',
  indEmplPct: 'SL.IND.EMPL.ZS',
  srvEmplPct: 'SL.SRV.EMPL.ZS',
  urbanPct: 'SP.URB.TOTL.IN.ZS',
  femalePopPct: 'SP.POP.TOTL.FE.ZS',
  literacyPct: 'SE.ADT.LITR.ZS',
} as const;

/** World Bank / ILO employment anchors. Missing series stay null; nothing is invented. */
export async function fetchEmploymentAnchors(iso3: string): Promise<{
  laborContext: {
    totalLaborForce: number | null;
    agrEmplPct: number | null;
    indEmplPct: number | null;
    srvEmplPct: number | null;
    urbanPct: number | null;
    femalePopPct: number | null;
    literacyPct: number | null;
  };
  yearLabel: string;
}> {
  const entries = await Promise.all(
    (Object.keys(EMPLOYMENT_CODES) as Array<keyof typeof EMPLOYMENT_CODES>).map(async (key) => {
      const point = await fetchWorldBankPoint(iso3, EMPLOYMENT_CODES[key]);
      return [key, point] as const;
    })
  );
  const points = Object.fromEntries(entries) as Record<
    keyof typeof EMPLOYMENT_CODES,
    IndicatorPointLite | null
  >;
  const years = Object.values(points)
    .map((point) => point?.year)
    .filter((year): year is number => typeof year === 'number');
  return {
    laborContext: {
      totalLaborForce: points.totalLaborForce?.value ?? null,
      agrEmplPct: points.agrEmplPct?.value ?? null,
      indEmplPct: points.indEmplPct?.value ?? null,
      srvEmplPct: points.srvEmplPct?.value ?? null,
      urbanPct: points.urbanPct?.value ?? null,
      femalePopPct: points.femalePopPct?.value ?? null,
      literacyPct: points.literacyPct?.value ?? null,
    },
    yearLabel: years.length === 0 ? 'not published' : `${Math.min(...years)}–${Math.max(...years)}`,
  };
}

export function buildWorkforceProfile(input: {
  iso3: string;
  countryName: string;
  sectorId: string;
  sectorLabel: string;
  laborContext: {
    totalLaborForce?: number | null;
    agrEmplPct?: number | null;
    indEmplPct?: number | null;
    srvEmplPct?: number | null;
    urbanPct?: number | null;
    femalePopPct?: number | null;
    literacyPct?: number | null;
    aiReadinessIndex?: number | null;
  };
  seriesYear?: string;
  generatedAt: string;
}) {
  const share = sectorEmploymentShare(input.sectorId, input.laborContext);
  const labor = input.laborContext.totalLaborForce;
  const workers =
    share.pct !== null && typeof labor === 'number' && Number.isFinite(labor)
      ? Math.round((labor * share.pct) / 100)
      : null;
  const female = input.laborContext.femalePopPct ?? null;
  const urban = input.laborContext.urbanPct ?? null;
  const catalog =
    INDUSTRY_DEEP_CATALOG[(input.sectorId as IndustrySectorId) || 'all'] ??
    INDUSTRY_DEEP_CATALOG.all;
  const catalogHubs = catalog.hubs
    .filter((h) => h.iso3 === input.iso3)
    .map((h) => h.name);
  const catalogEmployers = catalog.champions
    .filter((c) => c.iso3 === input.iso3)
    .map((c) => `${c.name} (${c.role})`);
  return {
    iso3: input.iso3,
    countryName: input.countryName,
    sectorId: input.sectorId,
    sectorLabel: input.sectorLabel,
    workforceScale: {
      totalWorkers: workers,
      totalWorkersDisplay: workers === null ? 'Not in the free series' : formatCount(workers),
      pctOfLaborForce: share.pct,
      yoyEmploymentGrowthPct: null,
      takeaway: share.pct === null
        ? 'World Bank / ILO did not provide an employment share for this group in the request.'
        : `${share.pct.toFixed(1)}% of the labor force. ${share.basis}. Year-over-year sector employment is not in this payload.`,
    },
    ageDistribution: {
      medianAge: null,
      brackets: [],
      takeaway: 'A sector age split is not published in the free World Bank / ILO series used here.',
    },
    demographics: {
      femalePct: female,
      malePct: female === null ? null : Math.max(0, Math.round((100 - female) * 10) / 10),
      urbanPct: urban,
      ruralPct: urban === null ? null : Math.max(0, Math.round((100 - urban) * 10) / 10),
      regionalHubs: catalogHubs,
      education: input.laborContext.literacyPct
        ? [{ level: 'Adult literacy (national, not sector)', sharePct: input.laborContext.literacyPct }]
        : [],
      wageBrackets: [],
      medianAnnualWageUsd: 'Not published in the free World Bank / ILO series',
      takeaway: 'Female share and urban share are national figures passed from World Bank indicators, not a sector survey.',
    },
    publicSectorIntelligence: {
      gdpContributionPct: null,
      productivityMetric: 'Derived from sector value-added ÷ ILO workforce in Structural Truth card',
      aiAdoptionScore: input.laborContext.aiReadinessIndex ?? null,
      automationExposureScore: null,
      unionizationRatePct: null,
      remoteWorkRatePct: null,
      majorEmployers: catalogEmployers,
      openLaborDemand: 'Not in the free series',
      takeaway: input.laborContext.aiReadinessIndex
        ? `AI readiness ${input.laborContext.aiReadinessIndex.toFixed(1)} is the bundled Oxford Insights benchmark, not a live adoption count.`
        : 'No sector productivity, union, or vacancy series is included from the free sources.',
    },
    provenance: [
      {
        agency: 'World Bank / ILO',
        dataset: share.basis,
        year: input.seriesYear || 'latest observation on the country record',
      },
    ],
    sources: [
      { title: 'World Bank Open Data', uri: `https://data.worldbank.org/country/${input.iso3}` },
      { title: 'ILO via World Bank employment shares', uri: 'https://data.worldbank.org/indicator/SL.AGR.EMPL.ZS' },
    ],
    generatedAt: input.generatedAt,
  };
}

export async function buildPublicAiIntelligence(input: {
  iso3: string;
  countryName: string;
  subregion: string;
  internetPct?: number | null;
  baseline?: {
    readinessIndex?: number;
    populationAdoptionPct?: number;
    enterpriseAdoptionPct?: number;
    yoyGrowthPct?: number;
    year?: number;
    source?: string;
  } | null;
}) {
  const headlines = await fetchGoogleNews(`"${input.countryName}" ("artificial intelligence" OR AI OR startup)`, 4);
  const base = input.baseline;
  const generatedAt = new Date().toISOString();
  const sources: PublicSource[] = [
    {
      title: 'Oxford Insights Government AI Readiness Index (bundled benchmark)',
      uri: 'https://oxfordinsights.com/ai-readiness/ai-readiness-index/',
    },
  ];
  for (const item of headlines) {
    if (item.link) sources.push({ title: item.sourceName || item.title, uri: item.link });
  }
  if (typeof input.internetPct === 'number') {
    sources.push({
      title: 'World Bank individuals using the Internet',
      uri: 'https://data.worldbank.org/indicator/IT.NET.USER.ZS',
    });
  }
  const headlineLine = headlines.length
    ? ` Recent headlines: ${headlines.map((h) => h.title).slice(0, 3).join('; ')}.`
    : ' The news feed returned no AI headlines for this query.';
  const sourceLabel = base?.source || 'Oxford Insights Government AI Readiness Index 2024';
  const yearTag = base?.year ? String(base.year) : '2024';
  const sourceWithYear = sourceLabel.includes(yearTag) ? sourceLabel : `${sourceLabel} (${yearTag})`;
  return {
    iso3: input.iso3,
    countryName: input.countryName,
    populationPenetrationPct: null,
    enterprisePenetrationPct: null,
    activeUsageMomPct: null,
    activeUsageYoyPct: null,
    readinessIndex: typeof base?.readinessIndex === 'number' ? base.readinessIndex : null,
    infrastructureScore: typeof input.internetPct === 'number' ? input.internetPct : null,
    infrastructureNote:
      typeof input.internetPct === 'number'
        ? 'Individuals using the Internet (% of population), World Bank / UN ITU (IT.NET.USER.ZS).'
        : null,
    mixPublished: false,
    categoryMix: { consumerPct: 0, enterprisePct: 0, developerPct: 0 },
    regionalHubs: [],
    topUseCases: headlines.map((h) => h.title),
    policyHighlights: `Government AI Readiness Index scores come from ${sourceWithYear}. Consumer and enterprise AI adoption percentages are not published in open UN/Oxford datasets and are omitted rather than estimated.${headlineLine}`,
    takeaway:
      typeof base?.readinessIndex === 'number'
        ? `${input.countryName} scores ${base.readinessIndex.toFixed(1)}/100 on the Oxford Insights Government AI Readiness Index (${yearTag}).`
        : `${input.countryName} is not listed in the bundled Oxford Insights 2024 index. Live headlines below come directly from news RSS feeds.`,
    dataYear: yearTag,
    sources,
    generatedAt,
  };
}

export async function buildPublicPulse(): Promise<{
  population: IndicatorPointLite | null;
  gdp: IndicatorPointLite | null;
  headlines: PublicNewsItem[];
  fetchedAt: string;
  sources: PublicSource[];
}> {
  const [population, gdp, headlines] = await Promise.all([
    fetchWorldBankPoint('WLD', 'SP.POP.TOTL'),
    fetchWorldBankPoint('WLD', 'NY.GDP.MKTP.CD'),
    fetchGoogleNews('("global economy" OR "world trade" OR "economic growth")', 5),
  ]);
  return {
    population,
    gdp,
    headlines,
    fetchedAt: new Date().toISOString(),
    sources: [
      { title: 'World Bank population, world', uri: 'https://data.worldbank.org/indicator/SP.POP.TOTL' },
      { title: 'World Bank GDP, world', uri: 'https://data.worldbank.org/indicator/NY.GDP.MKTP.CD' },
      { title: 'Google News RSS', uri: 'https://news.google.com/' },
    ],
  };
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}

function isHttp(uri: string): boolean {
  try {
    const protocol = new URL(uri).protocol;
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}
