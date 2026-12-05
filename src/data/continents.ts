import type { ContinentId, RegionFocus } from '../types/atlas';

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
  },
];

export const CONTINENT_BY_ID: Record<ContinentId, ContinentMeta> = CONTINENT_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ContinentId, ContinentMeta>
);

export function isContinentId(value: string | null | undefined): value is ContinentId {
  if (!value) return false;
  return value in CONTINENT_BY_ID;
}

export function getRegionLabel(regionFocus: RegionFocus): string {
  if (regionFocus === 'global') return 'Global';
  return CONTINENT_BY_ID[regionFocus]?.label ?? 'Africa';
}
