import { CHOROPLETH_PALETTE, NO_DATA_FILL } from '../data/africaConstants.ts';
import { getCountryCanonicalSubregion } from '../data/continents.ts';
import type {
  ChoroplethMetricKey,
  ContinentalLaborBenchmarks,
  CountryMetadata,
  CountryOverviewMetrics,
  DemographicDerived,
  IndicatorPoint,
  RegionFocus,
  RegionalSummary,
  SubregionFilter,
} from '../types/atlas.ts';

export const DATA_NA_LABEL = 'Data not available';

/**
 * Normalize ISO 3166-1 numeric codes (e.g., 12 or "12" -> "012")
 * so world-atlas feature.id matches REST Countries ccn3 reliably.
 */
export function normalizeNumericId(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw).trim();
  if (!cleaned) return '';
  return cleaned.padStart(3, '0');
}

export function formatCompactCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DATA_NA_LABEL;
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(abs >= 1e11 ? 1 : 2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DATA_NA_LABEL;
  }
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(abs >= 1e8 ? 1 : 2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DATA_NA_LABEL;
  }
  return `${value.toFixed(digits)}%`;
}

export function formatSignedPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DATA_NA_LABEL;
  }
  const rounded = Number(value.toFixed(digits));
  if (Object.is(rounded, -0) || rounded === 0) {
    return `${(0).toFixed(digits)}%`;
  }
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(digits)}%`;
}

export function formatYears(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DATA_NA_LABEL;
  }
  return `${value.toFixed(1)} yrs`;
}

export function formatArea(areaKm2: number | null | undefined): string {
  if (areaKm2 === null || areaKm2 === undefined || !Number.isFinite(areaKm2)) {
    return 'N/A';
  }
  return `${Math.round(areaKm2).toLocaleString('en-US')} km²`;
}

export function formatMetricValue(
  metric: ChoroplethMetricKey,
  value: number | null | undefined
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return DATA_NA_LABEL;
  }
  switch (metric) {
    case 'gdp':
      return formatCompactCurrency(value);
    case 'gdpPerCapita':
      return `$${Math.round(value).toLocaleString('en-US')}`;
    case 'gdpGrowth':
      return formatSignedPercent(value, 1);
    case 'population':
      return formatCompactNumber(value);
    case 'lifeExpectancy':
      return formatYears(value);
    case 'aiReadiness':
      return `${value.toFixed(1)} / 100`;
    case 'inflation':
    case 'unemployment':
    case 'youthShare':
    case 'internetUsers':
    case 'renewableEnergy':
    case 'urbanPopulation':
      return formatPercent(value, 1);
  }
}

export function getOverviewMetricPoint(
  metrics: CountryOverviewMetrics | undefined,
  metric: ChoroplethMetricKey
): IndicatorPoint | null {
  if (!metrics) return null;
  switch (metric) {
    case 'gdp':
      return metrics.gdp;
    case 'population':
      return metrics.population;
    case 'gdpPerCapita':
      return metrics.gdpPerCapita;
    case 'gdpGrowth':
      return metrics.gdpGrowth;
    case 'inflation':
      return metrics.inflation ?? null;
    case 'aiReadiness':
      return metrics.aiReadiness ?? null;
    case 'unemployment':
      return metrics.unemployment;
    case 'youthShare':
      return metrics.youthShare;
    case 'internetUsers':
      return metrics.internetUsers ?? null;
    case 'renewableEnergy':
      return metrics.renewableEnergy ?? null;
    case 'lifeExpectancy':
      return metrics.lifeExpectancy ?? null;
    case 'urbanPopulation':
      return metrics.urbanPopulation ?? null;
  }
}

export interface ChoroplethScale {
  min: number;
  max: number;
  scaleType: 'log' | 'linear';
  stops: number[];
}

export function computeChoroplethScale(
  values: number[],
  scaleType: 'log' | 'linear'
): ChoroplethScale {
  const valid = values.filter((v) => Number.isFinite(v) && (scaleType === 'linear' || v > 0));
  if (valid.length === 0) {
    return { min: 0, max: 1, scaleType, stops: [0, 0.2, 0.4, 0.6, 0.8, 1] };
  }
  const sorted = [...valid].sort((a, b) => a - b);
  // Clamp extreme outliers slightly (2nd to 98th percentile) so mid-range countries stay legible
  const pLowIdx = Math.floor(sorted.length * 0.02);
  const pHighIdx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.98) - 1);
  const min = sorted[pLowIdx];
  const max = Math.max(sorted[pHighIdx], min + 1e-6);

  const stops: number[] = [];
  const count = CHOROPLETH_PALETTE.length;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    if (scaleType === 'log') {
      const logMin = Math.log10(min);
      const logMax = Math.log10(max);
      stops.push(Math.pow(10, logMin + t * (logMax - logMin)));
    } else {
      stops.push(min + t * (max - min));
    }
  }
  return { min, max, scaleType, stops };
}

export function getChoroplethColor(
  value: number | null | undefined,
  scale: ChoroplethScale
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return NO_DATA_FILL;
  }
  if (scale.scaleType === 'log' && value <= 0) {
    return NO_DATA_FILL;
  }

  let t: number;
  if (scale.scaleType === 'log') {
    const logMin = Math.log10(scale.min);
    const logMax = Math.log10(scale.max);
    t = (Math.log10(value) - logMin) / Math.max(1e-6, logMax - logMin);
  } else {
    t = (value - scale.min) / Math.max(1e-6, scale.max - scale.min);
  }

  const clamped = Math.max(0, Math.min(1, t));
  const idx = Math.min(
    CHOROPLETH_PALETTE.length - 1,
    Math.floor(clamped * CHOROPLETH_PALETTE.length)
  );
  return CHOROPLETH_PALETTE[idx];
}

/**
 * Matches a country against the active continent or global scope,
 * including canonical subregion filtering across every continent.
 */
export function matchesRegionFocus(
  country: Pick<CountryMetadata, 'isSovereignAfrica' | 'africaSubregion' | 'region' | 'subregion'> & {
    cca3?: string;
  },
  regionFocus: RegionFocus,
  subregion: SubregionFilter = 'All'
): boolean {
  if (regionFocus === 'global') return true;
  if (regionFocus === 'africa') {
    if (!country.isSovereignAfrica) return false;
    if (subregion !== 'All' && country.africaSubregion !== subregion) return false;
    return true;
  }

  const reg = (country.region || '').toLowerCase();
  const sub = (country.subregion || '').toLowerCase();

  let inContinent = false;
  switch (regionFocus) {
    case 'europe':
      inContinent = reg === 'europe';
      break;
    case 'asia':
      inContinent = reg === 'asia';
      break;
    case 'oceania':
      inContinent = reg === 'oceania';
      break;
    case 'south-america':
      inContinent = reg === 'americas' && sub.includes('south america');
      break;
    case 'north-america':
      inContinent =
        reg === 'americas' &&
        (sub.includes('north america') ||
          sub.includes('northern america') ||
          sub.includes('central america') ||
          sub.includes('caribbean'));
      break;
    default:
      inContinent = true;
  }

  if (!inContinent) return false;
  if (!subregion || subregion === 'All') return true;

  const canonicalSub = getCountryCanonicalSubregion(
    {
      cca3: country.cca3 ?? '',
      isSovereignAfrica: country.isSovereignAfrica,
      africaSubregion: country.africaSubregion,
      region: country.region,
      subregion: country.subregion,
    },
    regionFocus
  );
  return canonicalSub === subregion;
}

export function computeRegionRank(
  iso3: string,
  metric: ChoroplethMetricKey,
  countriesByIso3: Record<string, CountryMetadata>,
  overviewByIso3: Record<string, CountryOverviewMetrics>,
  regionFocus: RegionFocus
): { rank: number; total: number } | null {
  const target = countriesByIso3[iso3];
  if (!target || !matchesRegionFocus(target, regionFocus, 'All')) return null;

  const entries: Array<{ iso3: string; value: number }> = [];
  for (const country of Object.values(countriesByIso3)) {
    if (!matchesRegionFocus(country, regionFocus, 'All')) continue;
    const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], metric);
    if (pt && Number.isFinite(pt.value)) {
      entries.push({ iso3: country.cca3, value: pt.value });
    }
  }

  entries.sort((a, b) => b.value - a.value);
  const idx = entries.findIndex((e) => e.iso3 === iso3);
  if (idx === -1) return null;
  return { rank: idx + 1, total: entries.length };
}

export function computeAfricanRank(
  iso3: string,
  metric: ChoroplethMetricKey,
  countriesByIso3: Record<string, CountryMetadata>,
  overviewByIso3: Record<string, CountryOverviewMetrics>
): { rank: number; total: number } | null {
  return computeRegionRank(iso3, metric, countriesByIso3, overviewByIso3, 'africa');
}

export function computeRegionalSummary(
  countries: CountryMetadata[],
  overviewByIso3: Record<string, CountryOverviewMetrics>,
  regionFocus: RegionFocus,
  subregion: SubregionFilter
): RegionalSummary {
  const scoped = countries.filter((c) => matchesRegionFocus(c, regionFocus, subregion));

  let totalGdp = 0;
  let gdpReportingCount = 0;
  let gdpLatestYear: number | null = null;

  let totalPopulation = 0;
  let popReportingCount = 0;
  let popLatestYear: number | null = null;

  let fastestGrowing: RegionalSummary['fastestGrowing'] = null;

  for (const country of scoped) {
    const m = overviewByIso3[country.cca3];
    if (!m) continue;

    if (m.gdp && Number.isFinite(m.gdp.value)) {
      totalGdp += m.gdp.value;
      gdpReportingCount += 1;
      if (gdpLatestYear === null || m.gdp.year > gdpLatestYear) {
        gdpLatestYear = m.gdp.year;
      }
    }

    if (m.population && Number.isFinite(m.population.value)) {
      totalPopulation += m.population.value;
      popReportingCount += 1;
      if (popLatestYear === null || m.population.year > popLatestYear) {
        popLatestYear = m.population.year;
      }
    }

    if (m.gdpGrowth && Number.isFinite(m.gdpGrowth.value)) {
      if (!fastestGrowing || m.gdpGrowth.value > fastestGrowing.value) {
        fastestGrowing = {
          iso3: country.cca3,
          name: country.name,
          value: m.gdpGrowth.value,
          year: m.gdpGrowth.year,
        };
      }
    }
  }

  return {
    totalGdp: gdpReportingCount > 0 ? totalGdp : null,
    gdpReportingCount,
    gdpLatestYear,
    totalPopulation: popReportingCount > 0 ? totalPopulation : null,
    popReportingCount,
    popLatestYear,
    fastestGrowing,
    countryCount: scoped.length,
  };
}

export function computeContinentalAverages(
  countries: CountryMetadata[],
  overviewByIso3: Record<string, CountryOverviewMetrics>
): ContinentalLaborBenchmarks {
  let uemSum = 0;
  let uemCount = 0;
  let youthSum = 0;
  let youthCount = 0;
  let lfpSum = 0;
  let lfpCount = 0;

  for (const c of countries) {
    if (!c.isSovereignAfrica) continue;
    const m = overviewByIso3[c.cca3];
    if (!m) continue;
    if (m.unemployment && Number.isFinite(m.unemployment.value)) {
      uemSum += m.unemployment.value;
      uemCount += 1;
    }
    if (m.youthUnemployment && Number.isFinite(m.youthUnemployment.value)) {
      youthSum += m.youthUnemployment.value;
      youthCount += 1;
    }
    if (m.laborParticipation && Number.isFinite(m.laborParticipation.value)) {
      lfpSum += m.laborParticipation.value;
      lfpCount += 1;
    }
  }

  return {
    unemploymentAvg: uemCount > 0 ? uemSum / uemCount : null,
    unemploymentCount: uemCount,
    youthUnemploymentAvg: youthCount > 0 ? youthSum / youthCount : null,
    youthUnemploymentCount: youthCount,
    laborParticipationAvg: lfpCount > 0 ? lfpSum / lfpCount : null,
    laborParticipationCount: lfpCount,
  };
}

export function computeDemographicDerived(params: {
  femalePct: number | null;
  urbanPct: number | null;
  age0to14: number | null;
  age15to64: number | null;
  age65Plus: number | null;
}): DemographicDerived {
  const femalePct =
    params.femalePct !== null && Number.isFinite(params.femalePct)
      ? Math.max(0, Math.min(100, params.femalePct))
      : null;
  const malePct = femalePct !== null ? Math.max(0, Math.min(100, 100 - femalePct)) : null;

  const urbanPct =
    params.urbanPct !== null && Number.isFinite(params.urbanPct)
      ? Math.max(0, Math.min(100, params.urbanPct))
      : null;
  const ruralPct = urbanPct !== null ? Math.max(0, Math.min(100, 100 - urbanPct)) : null;

  const working =
    params.age15to64 !== null && Number.isFinite(params.age15to64) && params.age15to64 > 0
      ? params.age15to64
      : null;

  const youthDependencyRatio =
    working !== null && params.age0to14 !== null && Number.isFinite(params.age0to14)
      ? (params.age0to14 / working) * 100
      : null;

  const oldAgeDependencyRatio =
    working !== null && params.age65Plus !== null && Number.isFinite(params.age65Plus)
      ? (params.age65Plus / working) * 100
      : null;

  const totalDependencyRatio =
    youthDependencyRatio !== null && oldAgeDependencyRatio !== null
      ? youthDependencyRatio + oldAgeDependencyRatio
      : null;

  return {
    femalePct,
    malePct,
    urbanPct,
    ruralPct,
    youthDependencyRatio,
    oldAgeDependencyRatio,
    totalDependencyRatio,
  };
}

export function filterCountries(
  countries: CountryMetadata[],
  query: string,
  regionFocus: RegionFocus,
  subregion: SubregionFilter
): CountryMetadata[] {
  const q = query.trim().toLowerCase();
  return countries
    .filter((c) => {
      if (!matchesRegionFocus(c, regionFocus, subregion)) return false;
      if (!q) return true;
      const canonicalSub = getCountryCanonicalSubregion(c, regionFocus) ?? '';
      return (
        c.name.toLowerCase().includes(q) ||
        c.officialName.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q) ||
        (c.africaSubregion?.toLowerCase().includes(q) ?? false) ||
        canonicalSub.toLowerCase().includes(q) ||
        c.subregion.toLowerCase().includes(q) ||
        c.cca3.toLowerCase() === q
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface RankedCountryEntry {
  country: CountryMetadata;
  value: number;
  year: number;
  rank: number;
}

/**
 * Returns countries in the current scope sorted descending by the active choropleth metric,
 * excluding countries without official World Bank data for that metric.
 */
export function getTopRankedCountries(
  countries: CountryMetadata[],
  overviewByIso3: Record<string, CountryOverviewMetrics>,
  metric: ChoroplethMetricKey,
  regionFocus: RegionFocus,
  subregion: SubregionFilter,
  limit?: number
): RankedCountryEntry[] {
  const entries: Array<{ country: CountryMetadata; value: number; year: number }> = [];

  for (const country of countries) {
    if (!matchesRegionFocus(country, regionFocus, subregion)) continue;
    const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], metric);
    if (pt && Number.isFinite(pt.value)) {
      entries.push({ country, value: pt.value, year: pt.year });
    }
  }

  entries.sort((a, b) => b.value - a.value);
  const sliced = typeof limit === 'number' ? entries.slice(0, limit) : entries;
  return sliced.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}

export interface MerchandiseExportSlice {
  key: 'manufactures' | 'oresMetals' | 'food' | 'fuel' | 'other';
  label: string;
  value: number;
  year: number | null;
  color: string;
}

/**
 * Builds a clean merchandise export breakdown from World Bank share indicators
 * (TX.VAL.MANF.ZS.UN, TX.VAL.MMTL.ZS.UN, TX.VAL.FOOD.ZS.UN, TX.VAL.FUEL.ZS.UN).
 * Never invents missing components; only appends "Other" residual when reported
 * shares are present and sum to less than 99.5%.
 */
export function computeMerchandiseExportMix(params: {
  manufactures: IndicatorPoint | null;
  oresMetals: IndicatorPoint | null;
  food: IndicatorPoint | null;
  fuel: IndicatorPoint | null;
}): MerchandiseExportSlice[] {
  const raw: Array<{
    key: MerchandiseExportSlice['key'];
    label: string;
    pt: IndicatorPoint | null;
    color: string;
  }> = [
    { key: 'manufactures', label: 'Manufactures', pt: params.manufactures, color: '#38BDF8' },
    { key: 'oresMetals', label: 'Ores & Metals', pt: params.oresMetals, color: '#F59E0B' },
    { key: 'food', label: 'Food & Agri', pt: params.food, color: '#10B981' },
    { key: 'fuel', label: 'Fuel & Energy', pt: params.fuel, color: '#F97316' },
  ];

  const slices: MerchandiseExportSlice[] = [];
  let sum = 0;

  for (const item of raw) {
    if (item.pt && Number.isFinite(item.pt.value) && item.pt.value > 0) {
      const clamped = Math.max(0, Math.min(100, item.pt.value));
      slices.push({
        key: item.key,
        label: item.label,
        value: clamped,
        year: item.pt.year,
        color: item.color,
      });
      sum += clamped;
    }
  }

  if (slices.length > 0 && sum < 99.5) {
    slices.push({
      key: 'other',
      label: 'Other / Unclassified',
      value: Number((100 - sum).toFixed(1)),
      year: null,
      color: '#475569',
    });
  }

  return slices;
}

export function slugifyCountryName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generates direct, verified links to 14 free authoritative global intelligence
 * and open-data databases targeted specifically to the selected country.
 */
export function buildAuthoritativeCountryLinks(
  country: Pick<CountryMetadata, 'name' | 'cca2' | 'cca3' | 'ccn3' | 'isSovereignAfrica'>
): import('../types/atlas').ExternalPortalLink[] {
  const iso2Lower = country.cca2.toLowerCase();
  const iso3Upper = country.cca3.toUpperCase();
  const iso3Lower = country.cca3.toLowerCase();
  const ccn3 = country.ccn3;
  const slug = slugifyCountryName(country.name);
  const wikiTitle = encodeURIComponent(country.name.replace(/\s+/g, '_'));
  const encodedName = encodeURIComponent(country.name);

  const links: import('../types/atlas').ExternalPortalLink[] = [
    // Macro & Trade
    {
      id: 'world-bank',
      name: 'World Bank Open Data',
      category: 'Macro & Trade',
      description: 'Full 1,400+ WDI macroeconomic, industry, debt, and poverty series',
      url: `https://data.worldbank.org/country/${iso2Lower || iso3Lower}`,
    },
    {
      id: 'imf',
      name: 'IMF Country DataMapper',
      category: 'Macro & Trade',
      description: 'World Economic Outlook forecasts, fiscal balance, and Article IV reports',
      url: `https://www.imf.org/en/Countries/${iso3Upper}`,
    },
    {
      id: 'oec',
      name: 'Observatory of Economic Complexity',
      category: 'Macro & Trade',
      description: 'Granular HS-code bilateral imports, exports, and product complexity',
      url: `https://oec.world/en/profile/country/${iso3Lower}`,
    },
    {
      id: 'wto',
      name: 'World Trade Organization (WTO)',
      category: 'Macro & Trade',
      description: 'Tariff profiles, merchandise & services trade agreements',
      url: `https://stats.wto.org/?idSavedQuery=${iso3Upper}`,
    },

    // Demographics & Governance
    {
      id: 'un-data',
      name: 'United Nations Data Portal',
      category: 'Demographics & Governance',
      description: 'UN Statistics Division demographic, social, and SDG country profile',
      url: `https://data.un.org/en/iso/${iso2Lower}.html`,
    },
    {
      id: 'cia-factbook',
      name: 'CIA World Factbook',
      category: 'Demographics & Governance',
      description: 'Geography, government, infrastructure, energy, military, and communications',
      url: `https://www.cia.gov/the-world-factbook/countries/${slug}/`,
    },
    {
      id: 'owid',
      name: 'Our World in Data',
      category: 'Demographics & Governance',
      description: 'Long-run charts on energy, EVs, living standards, and technology adoption',
      url: `https://ourworldindata.org/country/${slug}`,
    },
    {
      id: country.isSovereignAfrica ? 'afdb' : 'oecd',
      name: country.isSovereignAfrica ? 'African Development Bank Portal' : 'OECD Data Explorer',
      category: 'Demographics & Governance',
      description: country.isSovereignAfrica
        ? 'African Economic Outlook, regional infrastructure, and AfDB statistics'
        : 'Policy benchmarks, taxation, industrial productivity, and economic surveys',
      url: country.isSovereignAfrica
        ? `https://dataportal.opendataforafrica.org/search?query=${encodedName}`
        : `https://www.oecd.org/en/countries/${slug}.html`,
    },

    // Health & Climate
    {
      id: 'who',
      name: 'WHO Global Health Data',
      category: 'Health & Climate',
      description: 'Public health metrics, immunization, life expectancy, and hospital capacity',
      url: `https://data.who.int/countries/${ccn3 || iso3Upper}`,
    },
    {
      id: 'unesco',
      name: 'UNESCO Education & Science',
      category: 'Health & Climate',
      description: 'Literacy, STEM enrollment, R&D intensity, and cultural heritage sites',
      url: `https://uis.unesco.org/en/country/${iso2Lower}`,
    },
    {
      id: 'climate-watch',
      name: 'Climate Watch & Emissions',
      category: 'Health & Climate',
      description: 'Sectoral GHG emissions, net-zero pledges, and NDC climate commitments',
      url: `https://www.climatewatchdata.org/countries/${iso3Upper}`,
    },
    {
      id: 'reliefweb',
      name: 'ReliefWeb (UN OCHA)',
      category: 'Health & Climate',
      description: 'Live humanitarian dispatches, situation reports, and disaster updates',
      url: `https://reliefweb.int/country/${iso3Lower}`,
    },

    // Geography & Reference
    {
      id: 'wikipedia',
      name: 'Wikipedia Encyclopedia',
      category: 'Geography & Reference',
      description: 'Comprehensive history, politics, regions, transport, and economy articles',
      url: `https://en.wikipedia.org/wiki/${wikiTitle}`,
    },
    {
      id: 'osm',
      name: 'OpenStreetMap Geography',
      category: 'Geography & Reference',
      description: 'Street-level open cartography, railways, ports, power grids, and cities',
      url: `https://www.openstreetmap.org/search?query=${encodedName}`,
    },
  ];

  return links;
}

/**
 * Decodes WMO standard weather interpretation codes returned by Open-Meteo.
 */
export function describeWmoWeatherCode(code: number | null | undefined): string {
  if (code === null || code === undefined || !Number.isFinite(code)) return 'Mixed conditions';
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Mixed conditions';
}

/**
 * Builds a clean, RFC-4180 escaped CSV export of all live World Bank indicators
 * currently fetched for a country.
 */
export function buildCountryExportCsv(
  country: CountryMetadata,
  indicators: import('../types/atlas').CountryFullIndicators | null,
  definitions: Array<{ code: import('../types/atlas').WorldBankIndicatorCode; label: string; category: string }>
): string {
  const escapeCsv = (val: string) =>
    /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  const lines: string[] = [
    'Country,ISO3,Category,IndicatorCode,IndicatorName,LatestYear,LatestValue,Source',
  ];

  for (const def of definitions) {
    const latest = indicators?.[def.code]?.latest ?? null;
    lines.push(
      [
        escapeCsv(country.name),
        escapeCsv(country.cca3),
        escapeCsv(def.category),
        escapeCsv(def.code),
        escapeCsv(def.label),
        latest ? String(latest.year) : '',
        latest ? String(latest.value) : '',
        'World Bank WDI',
      ].join(',')
    );
  }

  return lines.join('\n');
}

const DEG_TO_RAD = Math.PI / 180;

/**
 * Maps geographic (lonDeg, latDeg) onto Three.js SphereGeometry local cartesian coordinates
 * so that texture UVs and 3D beacons align 1:1 with d3.geoOrthographic().
 */
export function geoToSphereCartesian(
  lonDeg: number,
  latDeg: number,
  radius = 1
): { x: number; y: number; z: number } {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  const cosLat = Math.cos(lat);
  return {
    x: radius * cosLat * Math.cos(lon),
    y: radius * Math.sin(lat),
    z: -radius * cosLat * Math.sin(lon),
  };
}

/**
 * Converts a d3.geoOrthographic().rotate([lambda, phi, gamma]) tuple (degrees)
 * into the exact Three.js Euler XYZ radians (rotX, rotY, rotZ) that keeps
 * SphereGeometry locked 1:1 with D3's 50m vector borders.
 */
export function d3RotationToGlobeEuler(
  rotation3d: [number, number, number]
): { x: number; y: number; z: number } {
  const [lambdaDeg, phiDeg, gammaDeg] = rotation3d;
  return {
    x: -phiDeg * DEG_TO_RAD,
    y: lambdaDeg * DEG_TO_RAD - Math.PI / 2,
    z: gammaDeg * DEG_TO_RAD,
  };
}

/**
 * Picks a deterministic or random discovery country from the active scope,
 * excluding the currently selected nation whenever alternatives exist.
 */
export function pickNextDiscoveryCountry(
  countries: CountryMetadata[],
  regionFocus: RegionFocus,
  subregion: SubregionFilter,
  excludeIso3: string | null,
  randomUnit = Math.random()
): CountryMetadata | null {
  const pool = countries.filter((c) => matchesRegionFocus(c, regionFocus, subregion));
  if (pool.length === 0) return null;
  const candidates =
    pool.length > 1 && excludeIso3
      ? pool.filter((c) => c.cca3 !== excludeIso3)
      : pool;
  const clamped = Math.max(0, Math.min(0.999999, randomUnit));
  return candidates[Math.floor(clamped * candidates.length)] ?? candidates[0] ?? null;
}

