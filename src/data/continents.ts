import type { ContinentId, CountryMetadata, RegionFocus } from '../types/atlas.ts';

export interface SubregionOption {
  id: string;
  label: string;
  shortLabel: string;
}

export interface ContinentMeta {
  id: ContinentId;
  label: string;
  shortLabel: string;
  tagline: string;
  center2d: [number, number]; // [lon, lat]
  scale2dFactor: number; // Multiplier on Math.min(width, height)
  rotation3d: [number, number, number]; // [lambda, phi, gamma]
  zoom3d: number;
  anchorIso3s: string[];
  subregionHeading: string;
  allSubregionsLabel: string;
  subregions: SubregionOption[];
}

export const CONTINENT_CATALOG: ContinentMeta[] = [
  {
    id: 'africa',
    label: 'Africa',
    shortLabel: 'Africa',
    tagline: '54 sovereign nations · Youth, minerals & fintech growth',
    center2d: [19, 1.5],
    scale2dFactor: 0.62,
    rotation3d: [-19, -2, 0],
    zoom3d: 1.18,
    anchorIso3s: ['ZAF', 'NGA', 'KEN'],
    subregionHeading: 'African Subregion',
    allSubregionsLabel: 'All 54 Nations',
    subregions: [
      { id: 'All', label: 'All', shortLabel: 'All 54 Nations' },
      { id: 'North Africa', label: 'North Africa', shortLabel: 'North' },
      { id: 'West Africa', label: 'West Africa', shortLabel: 'West' },
      { id: 'East Africa', label: 'East Africa', shortLabel: 'East' },
      { id: 'Central Africa', label: 'Central Africa', shortLabel: 'Central' },
      { id: 'Southern Africa', label: 'Southern Africa', shortLabel: 'Southern' },
    ],
  },
  {
    id: 'europe',
    label: 'Europe',
    shortLabel: 'Europe',
    tagline: 'Single market, industrial automation & clean tech',
    center2d: [14, 53],
    scale2dFactor: 1.02,
    rotation3d: [-14, -51, 0],
    zoom3d: 1.72,
    anchorIso3s: ['DEU', 'FRA', 'GBR'],
    subregionHeading: 'European Subregion',
    allSubregionsLabel: 'All Europe',
    subregions: [
      { id: 'All', label: 'All', shortLabel: 'All Europe' },
      { id: 'Western Europe', label: 'Western Europe', shortLabel: 'Western' },
      { id: 'Northern Europe', label: 'Northern Europe', shortLabel: 'Northern' },
      { id: 'Southern Europe', label: 'Southern Europe', shortLabel: 'Southern' },
      { id: 'Eastern Europe', label: 'Eastern Europe', shortLabel: 'Eastern' },
    ],
  },
  {
    id: 'asia',
    label: 'Asia',
    shortLabel: 'Asia',
    tagline: 'Semiconductors, manufacturing scale & AI ecosystems',
    center2d: [96, 29],
    scale2dFactor: 0.56,
    rotation3d: [-96, -28, 0],
    zoom3d: 1.24,
    anchorIso3s: ['JPN', 'IND', 'SGP'],
    subregionHeading: 'Asian Subregion',
    allSubregionsLabel: 'All Asia',
    subregions: [
      { id: 'All', label: 'All', shortLabel: 'All Asia' },
      { id: 'Eastern Asia', label: 'Eastern Asia', shortLabel: 'East Asia' },
      { id: 'South-Eastern Asia', label: 'South-Eastern Asia', shortLabel: 'SE Asia' },
      { id: 'Southern Asia', label: 'Southern Asia', shortLabel: 'South Asia' },
      { id: 'Western Asia', label: 'Western Asia', shortLabel: 'West Asia' },
      { id: 'Central Asia', label: 'Central Asia', shortLabel: 'Central Asia' },
    ],
  },
  {
    id: 'north-america',
    label: 'North America',
    shortLabel: 'N. America',
    tagline: 'AI frontier, capital markets, energy & USMCA logistics',
    center2d: [-97, 41],
    scale2dFactor: 0.66,
    rotation3d: [97, -40, 0],
    zoom3d: 1.32,
    anchorIso3s: ['USA', 'CAN', 'MEX'],
    subregionHeading: 'North American Subregion',
    allSubregionsLabel: 'All N. America',
    subregions: [
      { id: 'All', label: 'All', shortLabel: 'All N. America' },
      { id: 'Northern America', label: 'Northern America', shortLabel: 'Northern' },
      { id: 'Central America', label: 'Central America', shortLabel: 'Central' },
      { id: 'Caribbean', label: 'Caribbean', shortLabel: 'Caribbean' },
    ],
  },
  {
    id: 'south-america',
    label: 'South America',
    shortLabel: 'S. America',
    tagline: 'Lithium triangle, agribusiness, renewables & fintech',
    center2d: [-60, -18],
    scale2dFactor: 0.68,
    rotation3d: [60, 18, 0],
    zoom3d: 1.32,
    anchorIso3s: ['BRA', 'CHL', 'COL'],
    subregionHeading: 'South American Subregion',
    allSubregionsLabel: 'All S. America',
    subregions: [
      { id: 'All', label: 'All', shortLabel: 'All S. America' },
      { id: 'Brazil & Guianas', label: 'Brazil & Guianas', shortLabel: 'Brazil & Guianas' },
      { id: 'Andean States', label: 'Andean States', shortLabel: 'Andean' },
      { id: 'Southern Cone', label: 'Southern Cone', shortLabel: 'Southern Cone' },
      { id: 'Northern South America', label: 'Northern South America', shortLabel: 'Northern' },
    ],
  },
  {
    id: 'oceania',
    label: 'Oceania',
    shortLabel: 'Oceania',
    tagline: 'Indo-Pacific trade, critical minerals & maritime tech',
    center2d: [141, -22],
    scale2dFactor: 0.86,
    rotation3d: [-141, 22, 0],
    zoom3d: 1.54,
    anchorIso3s: ['AUS', 'NZL', 'PNG'],
    subregionHeading: 'Oceania Subregion',
    allSubregionsLabel: 'All Oceania',
    subregions: [
      { id: 'All', label: 'All', shortLabel: 'All Oceania' },
      { id: 'Australia & New Zealand', label: 'Australia & New Zealand', shortLabel: 'ANZ' },
      { id: 'Melanesia', label: 'Melanesia', shortLabel: 'Melanesia' },
      { id: 'Micronesia', label: 'Micronesia', shortLabel: 'Micronesia' },
      { id: 'Polynesia', label: 'Polynesia', shortLabel: 'Polynesia' },
    ],
  },
];

export const CONTINENT_BY_ID: Record<ContinentId, ContinentMeta> = CONTINENT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ContinentId, ContinentMeta>
);

const SOUTH_AMERICA_SUBREGION_BY_ISO3: Record<string, string> = {
  BRA: 'Brazil & Guianas',
  GUY: 'Brazil & Guianas',
  SUR: 'Brazil & Guianas',
  GUF: 'Brazil & Guianas',
  PER: 'Andean States',
  BOL: 'Andean States',
  ECU: 'Andean States',
  COL: 'Northern South America',
  VEN: 'Northern South America',
  ARG: 'Southern Cone',
  CHL: 'Southern Cone',
  URY: 'Southern Cone',
  PRY: 'Southern Cone',
  FLK: 'Southern Cone',
};

const EUROPE_WESTERN_CENTRAL_ISO3 = new Set([
  'AUT',
  'BEL',
  'CHE',
  'DEU',
  'FRA',
  'LIE',
  'LUX',
  'MCO',
  'NLD',
]);

const EUROPE_SOUTHERN_BALKAN_ISO3 = new Set([
  'ALB',
  'AND',
  'BIH',
  'ESP',
  'GIB',
  'GRC',
  'HRV',
  'ITA',
  'MKD',
  'MLT',
  'MNE',
  'PRT',
  'SMR',
  'SRB',
  'SVN',
  'VAT',
  'UNK',
  'XKX',
]);

export function isContinentId(value: string | null | undefined): value is ContinentId {
  if (!value) return false;
  return value in CONTINENT_BY_ID;
}

export function getRegionLabel(regionFocus: RegionFocus): string {
  if (regionFocus === 'global') return 'Global';
  return CONTINENT_BY_ID[regionFocus]?.label ?? 'Africa';
}

export function getSubregionOptionsForRegion(regionFocus: RegionFocus): SubregionOption[] {
  if (!isContinentId(regionFocus)) return [];
  return CONTINENT_BY_ID[regionFocus]?.subregions ?? [];
}

export function getSubregionHeadingForRegion(regionFocus: RegionFocus): string {
  if (!isContinentId(regionFocus)) return 'Subregion';
  return CONTINENT_BY_ID[regionFocus]?.subregionHeading ?? 'Subregion';
}

/**
 * Resolves any country to its canonical subregion within the given continent (or its home continent).
 * Normalizes REST Countries / UN geoscheme naming so every country maps cleanly to a filterable subregion.
 */
export function getCountryCanonicalSubregion(
  country: Pick<CountryMetadata, 'cca3' | 'isSovereignAfrica' | 'africaSubregion' | 'region' | 'subregion'>,
  regionFocus?: RegionFocus
): string | null {
  const iso3 = (country.cca3 || '').toUpperCase();
  const reg = (country.region || '').toLowerCase();
  const sub = (country.subregion || '').toLowerCase();

  // Africa (strict sovereign mapping preserved)
  if (regionFocus === 'africa' || country.isSovereignAfrica || reg === 'africa') {
    if (country.africaSubregion) return country.africaSubregion;
    if (sub.includes('north')) return 'North Africa';
    if (sub.includes('west')) return 'West Africa';
    if (sub.includes('east')) return 'East Africa';
    if (sub.includes('middle') || sub.includes('central')) return 'Central Africa';
    if (sub.includes('south')) return 'Southern Africa';
    return null;
  }

  // Europe
  if (regionFocus === 'europe' || reg === 'europe') {
    if (sub.includes('northern')) return 'Northern Europe';
    if (sub.includes('western')) return 'Western Europe';
    // "Southeast Europe" contains the substring "eastern". Check it first or
    // Croatia, Romania, Bulgaria, Serbia and Kosovo are filed as Eastern Europe.
    if (sub.includes('southeast') || EUROPE_SOUTHERN_BALKAN_ISO3.has(iso3)) {
      return 'Southern Europe';
    }
    if (sub.includes('southern')) return 'Southern Europe';
    if (sub.includes('eastern')) return 'Eastern Europe';
    if (sub.includes('central')) {
      return EUROPE_WESTERN_CENTRAL_ISO3.has(iso3) ? 'Western Europe' : 'Eastern Europe';
    }
    return EUROPE_WESTERN_CENTRAL_ISO3.has(iso3) ? 'Western Europe' : 'Eastern Europe';
  }

  // Asia
  if (regionFocus === 'asia' || reg === 'asia') {
    if (sub.includes('south-eastern') || sub.includes('southeastern') || sub.includes('southeast')) {
      return 'South-Eastern Asia';
    }
    if (sub.includes('eastern')) return 'Eastern Asia';
    if (sub.includes('southern') || sub.includes('south asia')) return 'Southern Asia';
    if (sub.includes('western') || sub.includes('middle east')) return 'Western Asia';
    if (sub.includes('central')) return 'Central Asia';
    return 'Eastern Asia';
  }

  // South America
  if (regionFocus === 'south-america' || (reg === 'americas' && sub.includes('south america'))) {
    return SOUTH_AMERICA_SUBREGION_BY_ISO3[iso3] ?? 'Andean States';
  }

  // North America
  if (
    regionFocus === 'north-america' ||
    (reg === 'americas' &&
      (sub.includes('north') || sub.includes('central america') || sub.includes('caribbean')))
  ) {
    // REST Countries labels Mexico "North America". UN M49 and this atlas's
    // Central America filter both treat Mexico as Central America, with the US and Canada.
    if (iso3 === 'MEX') return 'Central America';
    if (sub.includes('caribbean')) return 'Caribbean';
    if (sub.includes('central america')) return 'Central America';
    return 'Northern America';
  }

  // Oceania
  if (regionFocus === 'oceania' || reg === 'oceania') {
    if (sub.includes('australia') || sub.includes('new zealand')) return 'Australia & New Zealand';
    if (sub.includes('melanesia')) return 'Melanesia';
    if (sub.includes('micronesia')) return 'Micronesia';
    if (sub.includes('polynesia')) return 'Polynesia';
    return 'Polynesia';
  }

  return country.subregion || null;
}
