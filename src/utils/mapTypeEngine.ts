import type {
  ChoroplethMetricKey,
  CountryMetadata,
  CountryOverviewMetrics,
  HistoricalEraId,
  IsolineVariable,
  MapTypeId,
  MapTypeSubOptions,
  VisualTheme,
} from '../types/atlas';
import { getOverviewMetricPoint } from './atlasMath';

export function getMetricNumericValue(
  overview: CountryOverviewMetrics | undefined,
  metric: ChoroplethMetricKey
): number | null {
  const pt = getOverviewMetricPoint(overview, metric);
  return pt && typeof pt.value === 'number' && Number.isFinite(pt.value) ? pt.value : null;
}

export interface GeoPointLabel {
  id: string;
  label: string;
  sublabel?: string;
  lon: number;
  lat: number;
  kind?: string;
  color?: string;
  size?: number;
}

export interface GeoPolyline {
  id: string;
  label: string;
  shortShield?: string;
  coords: Array<[number, number]>;
  color: string;
  width: number;
  dashed?: boolean;
  arrow?: boolean;
  kind?: string;
}

export interface GeoZoneBlob {
  id: string;
  label: string;
  lon: number;
  lat: number;
  rxDeg: number;
  ryDeg: number;
  color: string;
  opacity: number;
  rotationDeg?: number;
}

export type MapSurfaceTextureKind =
  | 'none'
  | 'hillshade'
  | 'parchment'
  | 'blueprint'
  | 'geology'
  | 'ocean-shelf';

export interface MapTypeStyleProfile {
  oceanBg: string;
  oceanGradStops: [string, string, string];
  borderColor: string;
  borderWidth: number;
  mutedLandFill: string;
  mutedBorderColor: string;
  graticuleColor: string;
  surfaceTexture: MapSurfaceTextureKind;
  vignetteOpacity: number;
}

/**
 * Returns authentic cartographic canvas, ocean, border, and subtle surface texture parameters
 * tailored for every one of the 27 map types in both Light and Dark display modes.
 */
export function getMapTypeStyleProfile(
  mapType: MapTypeId,
  isLight: boolean
): MapTypeStyleProfile {
  switch (mapType) {
    case 'political':
      return isLight
        ? {
            oceanBg: '#C4DEF2',
            oceanGradStops: ['#DCF0FC', '#B2D5F0', '#86B9E0'],
            borderColor: '#FFFFFF',
            borderWidth: 1.05,
            mutedLandFill: '#E2E9F0',
            mutedBorderColor: '#94A3B8',
            graticuleColor: 'rgba(30, 64, 110, 0.11)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.06,
          }
        : {
            oceanBg: '#0A1E36',
            oceanGradStops: ['#1A4573', '#0D294C', '#051224'],
            borderColor: 'rgba(241, 245, 249, 0.62)',
            borderWidth: 0.95,
            mutedLandFill: '#1B2A3E',
            mutedBorderColor: 'rgba(148, 163, 184, 0.35)',
            graticuleColor: 'rgba(148, 197, 245, 0.09)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.14,
          };

    case 'physical':
      return isLight
        ? {
            oceanBg: '#A9D3EC',
            oceanGradStops: ['#CDE8F8', '#98CBE8', '#68A9D4'],
            borderColor: 'rgba(51, 84, 66, 0.34)',
            borderWidth: 0.55,
            mutedLandFill: '#CBD8C4',
            mutedBorderColor: 'rgba(71, 85, 105, 0.25)',
            graticuleColor: 'rgba(15, 65, 102, 0.10)',
            surfaceTexture: 'hillshade',
            vignetteOpacity: 0.08,
          }
        : {
            oceanBg: '#07223B',
            oceanGradStops: ['#144A73', '#0A2D4F', '#041426'],
            borderColor: 'rgba(203, 224, 212, 0.24)',
            borderWidth: 0.5,
            mutedLandFill: '#1A2D28',
            mutedBorderColor: 'rgba(148, 163, 184, 0.2)',
            graticuleColor: 'rgba(125, 211, 252, 0.08)',
            surfaceTexture: 'hillshade',
            vignetteOpacity: 0.16,
          };

    case 'topographic':
      return isLight
        ? {
            oceanBg: '#C0DAE6',
            oceanGradStops: ['#DCEEF5', '#B0D2E2', '#82B1C9'],
            borderColor: 'rgba(120, 72, 32, 0.42)',
            borderWidth: 0.6,
            mutedLandFill: '#D4DCCB',
            mutedBorderColor: 'rgba(120, 72, 32, 0.24)',
            graticuleColor: 'rgba(92, 64, 34, 0.12)',
            surfaceTexture: 'hillshade',
            vignetteOpacity: 0.08,
          }
        : {
            oceanBg: '#0A1C2B',
            oceanGradStops: ['#163952', '#0D263B', '#05111D'],
            borderColor: 'rgba(245, 184, 102, 0.3)',
            borderWidth: 0.55,
            mutedLandFill: '#1C2824',
            mutedBorderColor: 'rgba(217, 155, 82, 0.2)',
            graticuleColor: 'rgba(245, 184, 102, 0.09)',
            surfaceTexture: 'hillshade',
            vignetteOpacity: 0.16,
          };

    case 'road':
      return isLight
        ? {
            oceanBg: '#C5DCF0',
            oceanGradStops: ['#DCEBF8', '#B7D4EE', '#92BBE0'],
            borderColor: 'rgba(100, 116, 139, 0.45)',
            borderWidth: 0.65,
            mutedLandFill: '#ECEFF2',
            mutedBorderColor: 'rgba(148, 163, 184, 0.35)',
            graticuleColor: 'rgba(51, 65, 85, 0.07)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.05,
          }
        : {
            oceanBg: '#0B1424',
            oceanGradStops: ['#152540', '#0D192E', '#060C18'],
            borderColor: 'rgba(148, 163, 184, 0.28)',
            borderWidth: 0.6,
            mutedLandFill: '#182334',
            mutedBorderColor: 'rgba(100, 116, 139, 0.24)',
            graticuleColor: 'rgba(148, 163, 184, 0.06)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.12,
          };

    case 'cadastral':
      return isLight
        ? {
            oceanBg: '#D4E3EF',
            oceanGradStops: ['#E5EFF7', '#C8DCED', '#A7C3DC'],
            borderColor: 'rgba(71, 85, 105, 0.58)',
            borderWidth: 0.85,
            mutedLandFill: '#E8EDF2',
            mutedBorderColor: 'rgba(100, 116, 139, 0.4)',
            graticuleColor: 'rgba(91, 33, 182, 0.13)',
            surfaceTexture: 'blueprint',
            vignetteOpacity: 0.05,
          }
        : {
            oceanBg: '#0B1324',
            oceanGradStops: ['#152340', '#0D182F', '#060C1A'],
            borderColor: 'rgba(203, 213, 225, 0.46)',
            borderWidth: 0.8,
            mutedLandFill: '#162033',
            mutedBorderColor: 'rgba(148, 163, 184, 0.32)',
            graticuleColor: 'rgba(167, 139, 250, 0.12)',
            surfaceTexture: 'blueprint',
            vignetteOpacity: 0.14,
          };

    case 'nautical':
      return isLight
        ? {
            oceanBg: '#C0E2F4',
            oceanGradStops: ['#DFF3FC', '#B2DCF2', '#81BEDE'],
            borderColor: '#7A6848',
            borderWidth: 0.9,
            mutedLandFill: '#E7DCC0',
            mutedBorderColor: '#8B7957',
            graticuleColor: 'rgba(3, 105, 161, 0.14)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.07,
          }
        : {
            oceanBg: '#062034',
            oceanGradStops: ['#0E3A5C', '#07253D', '#031220'],
            borderColor: '#B8A67A',
            borderWidth: 0.85,
            mutedLandFill: '#292B24',
            mutedBorderColor: 'rgba(184, 166, 122, 0.45)',
            graticuleColor: 'rgba(56, 189, 248, 0.13)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.16,
          };

    case 'aeronautical':
      return isLight
        ? {
            oceanBg: '#D8E8F6',
            oceanGradStops: ['#EAF3FB', '#CBE0F2', '#A6C7E5'],
            borderColor: 'rgba(3, 105, 161, 0.34)',
            borderWidth: 0.65,
            mutedLandFill: '#E6EEF5',
            mutedBorderColor: 'rgba(3, 105, 161, 0.25)',
            graticuleColor: 'rgba(67, 56, 202, 0.12)',
            surfaceTexture: 'blueprint',
            vignetteOpacity: 0.05,
          }
        : {
            oceanBg: '#061224',
            oceanGradStops: ['#0E2444', '#081730', '#030B18'],
            borderColor: 'rgba(56, 189, 248, 0.28)',
            borderWidth: 0.6,
            mutedLandFill: '#111D30',
            mutedBorderColor: 'rgba(56, 189, 248, 0.2)',
            graticuleColor: 'rgba(129, 140, 248, 0.12)',
            surfaceTexture: 'blueprint',
            vignetteOpacity: 0.15,
          };

    case 'bathymetric':
      return isLight
        ? {
            oceanBg: '#1C5B8E',
            oceanGradStops: ['#47A0CE', '#1C5B8E', '#0B2D52'],
            borderColor: 'rgba(186, 230, 253, 0.55)',
            borderWidth: 0.75,
            mutedLandFill: '#9AA8B6',
            mutedBorderColor: 'rgba(186, 230, 253, 0.42)',
            graticuleColor: 'rgba(186, 230, 253, 0.14)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.16,
          }
        : {
            oceanBg: '#051630',
            oceanGradStops: ['#0F3D6E', '#072246', '#020B1C'],
            borderColor: 'rgba(103, 232, 249, 0.42)',
            borderWidth: 0.75,
            mutedLandFill: '#1E2736',
            mutedBorderColor: 'rgba(103, 232, 249, 0.28)',
            graticuleColor: 'rgba(103, 232, 249, 0.11)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.22,
          };

    case 'planar':
      return isLight
        ? {
            oceanBg: '#D6DFE8',
            oceanGradStops: ['#E5ECF2', '#CBD6E2', '#B2C2D2'],
            borderColor: 'rgba(71, 85, 105, 0.42)',
            borderWidth: 0.7,
            mutedLandFill: '#EEF1F4',
            mutedBorderColor: 'rgba(100, 116, 139, 0.35)',
            graticuleColor: 'rgba(30, 41, 59, 0.08)',
            surfaceTexture: 'blueprint',
            vignetteOpacity: 0.05,
          }
        : {
            oceanBg: '#0B111C',
            oceanGradStops: ['#162032', '#0E1523', '#060910'],
            borderColor: 'rgba(148, 163, 184, 0.32)',
            borderWidth: 0.65,
            mutedLandFill: '#171E2C',
            mutedBorderColor: 'rgba(100, 116, 139, 0.24)',
            graticuleColor: 'rgba(148, 163, 184, 0.07)',
            surfaceTexture: 'blueprint',
            vignetteOpacity: 0.14,
          };

    case 'historical':
      return isLight
        ? {
            oceanBg: '#E6DAC0',
            oceanGradStops: ['#F2E9D4', '#DFD0B0', '#C7B48E'],
            borderColor: 'rgba(92, 58, 30, 0.56)',
            borderWidth: 0.85,
            mutedLandFill: '#DCCEB0',
            mutedBorderColor: 'rgba(92, 58, 30, 0.38)',
            graticuleColor: 'rgba(120, 74, 32, 0.16)',
            surfaceTexture: 'parchment',
            vignetteOpacity: 0.2,
          }
        : {
            oceanBg: '#1B150F',
            oceanGradStops: ['#30251A', '#1E1710', '#0F0B07'],
            borderColor: 'rgba(217, 179, 118, 0.46)',
            borderWidth: 0.8,
            mutedLandFill: '#2E251B',
            mutedBorderColor: 'rgba(217, 179, 118, 0.28)',
            graticuleColor: 'rgba(217, 179, 118, 0.12)',
            surfaceTexture: 'parchment',
            vignetteOpacity: 0.26,
          };

    case 'geological':
      return isLight
        ? {
            oceanBg: '#C8D7E6',
            oceanGradStops: ['#DCE7F2', '#B9CDE0', '#96B2CC'],
            borderColor: 'rgba(30, 41, 59, 0.45)',
            borderWidth: 0.65,
            mutedLandFill: '#D4DCE4',
            mutedBorderColor: 'rgba(71, 85, 105, 0.32)',
            graticuleColor: 'rgba(51, 65, 85, 0.1)',
            surfaceTexture: 'geology',
            vignetteOpacity: 0.08,
          }
        : {
            oceanBg: '#091323',
            oceanGradStops: ['#152742', '#0C182D', '#050B16'],
            borderColor: 'rgba(226, 232, 240, 0.3)',
            borderWidth: 0.6,
            mutedLandFill: '#1B2433',
            mutedBorderColor: 'rgba(148, 163, 184, 0.25)',
            graticuleColor: 'rgba(148, 163, 184, 0.08)',
            surfaceTexture: 'geology',
            vignetteOpacity: 0.16,
          };

    case 'soil':
    case 'lulc':
    case 'climate':
      return isLight
        ? {
            oceanBg: '#C3DDF0',
            oceanGradStops: ['#DCEDF9', '#B5D5EC', '#8CB8DA'],
            borderColor: 'rgba(51, 65, 85, 0.38)',
            borderWidth: 0.6,
            mutedLandFill: '#D5DEC9',
            mutedBorderColor: 'rgba(71, 85, 105, 0.26)',
            graticuleColor: 'rgba(30, 64, 110, 0.09)',
            surfaceTexture: 'hillshade',
            vignetteOpacity: 0.07,
          }
        : {
            oceanBg: '#081B2C',
            oceanGradStops: ['#123859', '#0A2238', '#04101C'],
            borderColor: 'rgba(226, 232, 240, 0.25)',
            borderWidth: 0.55,
            mutedLandFill: '#1B2A2E',
            mutedBorderColor: 'rgba(148, 163, 184, 0.2)',
            graticuleColor: 'rgba(148, 197, 245, 0.08)',
            surfaceTexture: 'hillshade',
            vignetteOpacity: 0.15,
          };

    case 'weather-synoptic':
      return isLight
        ? {
            oceanBg: '#B8D6EC',
            oceanGradStops: ['#D4E8F6', '#A8CCE6', '#7EB0D6'],
            borderColor: 'rgba(30, 58, 95, 0.42)',
            borderWidth: 0.65,
            mutedLandFill: '#D3E0E8',
            mutedBorderColor: 'rgba(51, 65, 85, 0.3)',
            graticuleColor: 'rgba(14, 116, 144, 0.12)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.08,
          }
        : {
            oceanBg: '#07172C',
            oceanGradStops: ['#123154', '#091E38', '#030D1B'],
            borderColor: 'rgba(125, 211, 252, 0.28)',
            borderWidth: 0.6,
            mutedLandFill: '#14263B',
            mutedBorderColor: 'rgba(125, 211, 252, 0.2)',
            graticuleColor: 'rgba(56, 189, 248, 0.1)',
            surfaceTexture: 'ocean-shelf',
            vignetteOpacity: 0.18,
          };

    case 'hazard':
      return isLight
        ? {
            oceanBg: '#D8DDE8',
            oceanGradStops: ['#E7EBF2', '#CBD3E2', '#B1BCD0'],
            borderColor: 'rgba(71, 85, 105, 0.45)',
            borderWidth: 0.65,
            mutedLandFill: '#DFE3EA',
            mutedBorderColor: 'rgba(100, 116, 139, 0.32)',
            graticuleColor: 'rgba(127, 29, 29, 0.08)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.09,
          }
        : {
            oceanBg: '#120D1B',
            oceanGradStops: ['#241736', '#150F21', '#09060F'],
            borderColor: 'rgba(248, 113, 113, 0.28)',
            borderWidth: 0.6,
            mutedLandFill: '#1F1B2B',
            mutedBorderColor: 'rgba(148, 163, 184, 0.2)',
            graticuleColor: 'rgba(248, 113, 113, 0.08)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.2,
          };

    case 'heat-map':
    case 'flow-map':
    case 'dot-density':
    case 'proportional-symbol':
      return isLight
        ? {
            oceanBg: '#D3E1EE',
            oceanGradStops: ['#E4EEF7', '#C7D9EA', '#A8C2DB'],
            borderColor: 'rgba(100, 116, 139, 0.45)',
            borderWidth: 0.55,
            mutedLandFill: '#E5EBF1',
            mutedBorderColor: 'rgba(148, 163, 184, 0.35)',
            graticuleColor: 'rgba(51, 65, 85, 0.07)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.06,
          }
        : {
            oceanBg: '#070E1C',
            oceanGradStops: ['#12223D', '#091326', '#040812'],
            borderColor: 'rgba(148, 163, 184, 0.24)',
            borderWidth: 0.5,
            mutedLandFill: '#131D2E',
            mutedBorderColor: 'rgba(100, 116, 139, 0.2)',
            graticuleColor: 'rgba(148, 163, 184, 0.06)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.16,
          };

    case 'transit-schematic':
      return isLight
        ? {
            oceanBg: '#F1F5F9',
            oceanGradStops: ['#F8FAFC', '#EBF0F5', '#DCE4ED'],
            borderColor: 'rgba(148, 163, 184, 0.48)',
            borderWidth: 0.5,
            mutedLandFill: '#E4E9F0',
            mutedBorderColor: 'rgba(148, 163, 184, 0.35)',
            graticuleColor: 'rgba(100, 116, 139, 0.08)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.04,
          }
        : {
            oceanBg: '#0B101C',
            oceanGradStops: ['#151E33', '#0D1322', '#060911'],
            borderColor: 'rgba(148, 163, 184, 0.2)',
            borderWidth: 0.45,
            mutedLandFill: '#151D2E',
            mutedBorderColor: 'rgba(100, 116, 139, 0.18)',
            graticuleColor: 'rgba(148, 163, 184, 0.06)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.14,
          };

    case 'time-zone':
      return isLight
        ? {
            oceanBg: '#CEDEF0',
            oceanGradStops: ['#E2ECF8', '#C2D7EE', '#9FBCE0'],
            borderColor: 'rgba(30, 58, 138, 0.35)',
            borderWidth: 0.65,
            mutedLandFill: '#DCE6F2',
            mutedBorderColor: 'rgba(71, 85, 105, 0.3)',
            graticuleColor: 'rgba(67, 56, 202, 0.09)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.06,
          }
        : {
            oceanBg: '#0A1428',
            oceanGradStops: ['#16284D', '#0C1830', '#050B18'],
            borderColor: 'rgba(165, 180, 252, 0.3)',
            borderWidth: 0.6,
            mutedLandFill: '#192340',
            mutedBorderColor: 'rgba(129, 140, 248, 0.22)',
            graticuleColor: 'rgba(129, 140, 248, 0.08)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.15,
          };

    default:
      return isLight
        ? {
            oceanBg: '#D4E4F3',
            oceanGradStops: ['#A0DBFC', '#5BB0F0', '#2673C0'],
            borderColor: 'rgba(255, 255, 255, 0.84)',
            borderWidth: 0.72,
            mutedLandFill: '#DCE5F0',
            mutedBorderColor: '#94A3B8',
            graticuleColor: 'rgba(15, 23, 42, 0.08)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.06,
          }
        : {
            oceanBg: '#070F1E',
            oceanGradStops: ['#205C9E', '#113870', '#040C1E'],
            borderColor: 'rgba(226, 232, 240, 0.32)',
            borderWidth: 0.65,
            mutedLandFill: '#182538',
            mutedBorderColor: 'rgba(148, 163, 184, 0.24)',
            graticuleColor: 'rgba(148, 163, 184, 0.065)',
            surfaceTexture: 'none',
            vignetteOpacity: 0.14,
          };
  }
}

/**
 * Generates an organic, natural-looking irregular closed geographic ring (clockwise in lon/lat
 * for d3-geo spherical polygon convention) using deterministic multi-harmonic radial waves.
 */
export function makeOrganicGeoRing(
  centerLon: number,
  centerLat: number,
  rxDeg: number,
  ryDeg: number,
  seed: string,
  segments = 36,
  roughness = 0.22
): Array<[number, number]> {
  const p1 = seededUnit(seed, 11) * Math.PI * 2;
  const p2 = seededUnit(seed, 23) * Math.PI * 2;
  const p3 = seededUnit(seed, 37) * Math.PI * 2;
  const tilt = (seededUnit(seed, 53) - 0.5) * 0.45;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const a = ((segments - i) / segments) * Math.PI * 2;
    const harmonic =
      1 +
      roughness * 0.55 * Math.sin(a * 2 + p1) +
      roughness * 0.3 * Math.cos(a * 3 + p2) +
      roughness * 0.15 * Math.sin(a * 5 + p3);
    const localX = Math.cos(a) * rxDeg * harmonic;
    const localY = Math.sin(a) * ryDeg * harmonic;
    const rotX = localX * cosT - localY * sinT;
    const rotY = localX * sinT + localY * cosT;
    const lon = Math.max(-179, Math.min(179, centerLon + rotX));
    const lat = Math.max(-82, Math.min(82, centerLat + rotY));
    ring.push([Number(lon.toFixed(2)), Number(lat.toFixed(2))]);
  }
  return ring;
}

/** Classic Joshua Stevens / ColorBrewer 3x3 bivariate choropleth palette (row=Y low->high, col=X low->high) */
export const BIVARIATE_3X3_PALETTE: readonly [
  readonly [string, string, string],
  readonly [string, string, string],
  readonly [string, string, string],
] = [
  ['#E8E8E8', '#ACE4E4', '#5AC8C8'], // Y low,  X low->high
  ['#DFB0D6', '#A5ADD3', '#5698B9'], // Y mid,  X low->high
  ['#BE64AC', '#8C62AA', '#3B4994'], // Y high, X low->high
];

export const BIVARIATE_3X3_PALETTE_DARK: readonly [
  readonly [string, string, string],
  readonly [string, string, string],
  readonly [string, string, string],
] = [
  ['#2A3548', '#2E7D8B', '#18C4C4'], // Y low,  X low->high
  ['#8A4F7D', '#5F669E', '#3A90C8'], // Y mid,  X low->high
  ['#D9468F', '#9B4DCA', '#6366F1'], // Y high, X low->high
];

/** Deterministic fast string hash for stable visual assignment */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededUnit(seed: string, salt = 0): number {
  const h = hashString(`${seed}:${salt}`);
  return (h % 100000) / 100000;
}

/** Refined National Geographic / Times Atlas political map palettes (dark & light variants) */
const POLITICAL_PALETTE_DARK = [
  '#3A6B99',
  '#39836A',
  '#9E7843',
  '#7D5687',
  '#A35660',
  '#3F7E91',
  '#677E48',
  '#6E5C9E',
];

const POLITICAL_PALETTE_LIGHT = [
  '#BDD7EE',
  '#BCE2C8',
  '#F5DFAA',
  '#DBCDEF',
  '#F4C2C2',
  '#B6E3DF',
  '#D8E8B0',
  '#F2CAE0',
];

/** Compute Köppen-like climate zone based on geographic centroid (lat/lon) */
export function classifyClimateZone(lat: number, lon: number): {
  code: string;
  label: string;
  colorDark: string;
  colorLight: string;
} {
  const absLat = Math.abs(lat);
  const isSaharaArabia = lat >= 14 && lat <= 33 && lon >= -17 && lon <= 62;
  const isOutback = lat <= -18 && lat >= -32 && lon >= 114 && lon <= 142;
  const isGobiCentralAsia = lat >= 36 && lat <= 47 && lon >= 55 && lon <= 108;
  const isNamibKalahari = lat <= -18 && lat >= -30 && lon >= 12 && lon <= 25;
  const isSouthwestUs = lat >= 24 && lat <= 36 && lon >= -118 && lon <= -102;

  if (absLat >= 64) {
    return { code: 'ET', label: 'Polar Tundra & Ice', colorDark: '#6A7B8E', colorLight: '#D4DEE8' };
  }
  if (isSaharaArabia || isOutback || isGobiCentralAsia || isNamibKalahari || isSouthwestUs) {
    return { code: 'BWh', label: 'Hot Desert & Dry Steppe', colorDark: '#AA7E36', colorLight: '#E7C873' };
  }
  if (absLat < 11) {
    return { code: 'Af', label: 'Tropical Rainforest', colorDark: '#166E4C', colorLight: '#3B9E6D' };
  }
  if (absLat < 22) {
    return { code: 'Aw', label: 'Tropical Savanna', colorDark: '#358052', colorLight: '#6FBB77' };
  }
  if (absLat < 37) {
    return { code: 'Cfa', label: 'Warm Temperate & Coastal', colorDark: '#63883A', colorLight: '#9AC663' };
  }
  if (absLat < 54) {
    return { code: 'Dfb', label: 'Cool Temperate & Forest', colorDark: '#356E99', colorLight: '#7EB1DC' };
  }
  return { code: 'Dfc', label: 'Subarctic Cold Forest', colorDark: '#415D7D', colorLight: '#9CC0DF' };
}

/** Classify FAO/WRB major world soil order from centroid + biome proxy */
export function classifySoilOrder(lat: number, lon: number): {
  order: string;
  colorDark: string;
  colorLight: string;
} {
  const absLat = Math.abs(lat);
  const climate = classifyClimateZone(lat, lon);
  if (absLat >= 60) {
    return { order: 'Frozen Tundra Soil (Gelisol)', colorDark: '#4F5E6E', colorLight: '#9AAAB8' };
  }
  if (climate.code === 'BWh') {
    return { order: 'Dry Desert Sand (Aridisol)', colorDark: '#AE8B52', colorLight: '#DFC58E' };
  }
  if (climate.code === 'Af' || climate.code === 'Aw') {
    return { order: 'Tropical Red Soil (Oxisol)', colorDark: '#9A472B', colorLight: '#D47A57' };
  }
  const isChernozemBelt =
    (lat >= 43 && lat <= 54 && lon >= 24 && lon <= 82) ||
    (lat >= 36 && lat <= 50 && lon >= -104 && lon <= -88) ||
    (lat <= -28 && lat >= -40 && lon >= -66 && lon <= -54);
  if (isChernozemBelt) {
    return { order: 'Fertile Black Earth (Chernozem)', colorDark: '#4D321F', colorLight: '#7B5437' };
  }
  if (absLat < 48) {
    return { order: 'Fertile Woodland Soil (Alfisol)', colorDark: '#7C5A37', colorLight: '#BC9161' };
  }
  return { order: 'Northern Forest Soil (Podzol)', colorDark: '#5A6758', colorLight: '#92A28D' };
}

/** Classify LULC dominant land cover class */
export function classifyLandCover(lat: number, lon: number, urbanPct?: number | null): {
  category: string;
  colorDark: string;
  colorLight: string;
} {
  const absLat = Math.abs(lat);
  if (absLat >= 66) {
    return { category: 'Permanent Snow & Ice', colorDark: '#738596', colorLight: '#D8E2EC' };
  }
  const climate = classifyClimateZone(lat, lon);
  if (climate.code === 'BWh') {
    return { category: 'Barren Desert & Sand', colorDark: '#9A845B', colorLight: '#DBC79C' };
  }
  if (climate.code === 'Af' || (absLat >= 53 && absLat < 66)) {
    return { category: 'Dense Forest Canopy', colorDark: '#1E663A', colorLight: '#429B5C' };
  }
  if ((urbanPct ?? 0) >= 82 && absLat >= 22 && absLat <= 56) {
    return { category: 'Cities & Farmland Mix', colorDark: '#4E7A39', colorLight: '#96C957' };
  }
  if (
    absLat >= 24 &&
    absLat <= 52 &&
    ((lon >= -10 && lon <= 45) || (lon >= 70 && lon <= 125) || (lon >= -100 && lon <= -75))
  ) {
    return { category: 'Productive Farmland', colorDark: '#638932', colorLight: '#A8D466' };
  }
  return { category: 'Grassland & Open Savanna', colorDark: '#87702D', colorLight: '#CEAB52' };
}

/** Classify geological province (USGS-inspired mineral tones) */
export function classifyGeologicalProvince(lat: number, lon: number, iso3: string): {
  province: string;
  colorDark: string;
  colorLight: string;
} {
  const isOrogenic =
    (lat >= 25 && lat <= 42 && lon >= 66 && lon <= 105) ||
    (lat <= 10 && lat >= -52 && lon >= -80 && lon <= -65) ||
    (lat >= 34 && lat <= 56 && lon >= -125 && lon <= -104) ||
    (lat >= 38 && lat <= 48 && lon >= 4 && lon <= 32);
  if (isOrogenic) {
    return { province: 'Folded Mountain Belt', colorDark: '#945622', colorLight: '#E5A655' };
  }
  if (['JPN', 'IDN', 'PHL', 'NZL', 'ISL', 'MEX', 'CHL', 'PER', 'PNG', 'ETH', 'KEN'].includes(iso3)) {
    return { province: 'Volcanic & Rift Zone', colorDark: '#983141', colorLight: '#E66E7C' };
  }
  const isCraton =
    (lat >= -32 && lat <= 18 && lon >= -15 && lon <= 38) ||
    (lat >= 46 && lat <= 68 && lon >= -98 && lon <= -56) ||
    (lat <= -15 && lat >= -34 && lon >= 115 && lon <= 145) ||
    (lat >= 56 && lat <= 70 && lon >= 8 && lon <= 40);
  if (isCraton) {
    return { province: 'Ancient Rock Shield', colorDark: '#753880', colorLight: '#C796DA' };
  }
  return { province: 'Sedimentary Rock Basin', colorDark: '#23686C', colorLight: '#6BC2BE' };
}

/** Classify multi-hazard composite risk tier */
export function classifyHazardRisk(lat: number, lon: number, iso3: string): {
  tier: 'extreme' | 'high' | 'moderate' | 'low';
  colorDark: string;
  colorLight: string;
} {
  const highSeismicOrCyclone = new Set([
    'JPN', 'IDN', 'PHL', 'CHL', 'PER', 'MEX', 'TUR', 'IRN', 'PAK', 'BGD', 'IND', 'CHN',
    'USA', 'HTI', 'NPL', 'MMR', 'VNM', 'TWN', 'NZL', 'PNG', 'MOZ', 'MDG', 'SOM', 'SDN', 'AUS', 'ITA', 'GRC',
  ]);
  if (highSeismicOrCyclone.has(iso3)) {
    return { tier: 'extreme', colorDark: '#8F292F', colorLight: '#E05A5A' };
  }
  if (Math.abs(lat) < 28 && lon > -95 && lon < 150) {
    return { tier: 'high', colorDark: '#945326', colorLight: '#EB924E' };
  }
  if (Math.abs(lat) < 50) {
    return { tier: 'moderate', colorDark: '#7C6B2C', colorLight: '#E5CB6C' };
  }
  return { tier: 'low', colorDark: '#29465D', colorLight: '#A8CBE8' };
}

/** Physical / natural terrain relief fill color per country */
export function classifyPhysicalBiome(lat: number, lon: number, iso3: string): {
  colorDark: string;
  colorLight: string;
} {
  const alpineCountries = new Set([
    'NPL', 'BTN', 'CHE', 'AUT', 'PER', 'BOL', 'CHL', 'AFG', 'TJK', 'KGZ', 'ETH', 'LSO', 'ARM', 'GEO', 'AND',
  ]);
  if (alpineCountries.has(iso3)) {
    return { colorDark: '#7D573B', colorLight: '#B6845E' };
  }
  const climate = classifyClimateZone(lat, lon);
  if (climate.code === 'BWh') return { colorDark: '#9A8254', colorLight: '#DCC592' };
  if (climate.code === 'Af') return { colorDark: '#236341', colorLight: '#4E9864' };
  if (climate.code === 'Aw') return { colorDark: '#3E7549', colorLight: '#7CAF6D' };
  if (climate.code === 'ET') return { colorDark: '#6C7D8D', colorLight: '#D8E2EA' };
  if (climate.code === 'Dfc') return { colorDark: '#325B4E', colorLight: '#6E9A84' };
  return { colorDark: '#44724D', colorLight: '#8CB478' };
}

/** Historical era empire color assignment (antique printed atlas washes) */
export function classifyHistoricalSphere(
  iso3: string,
  era: HistoricalEraId
): { empire: string; colorDark: string; colorLight: string } | null {
  if (era === 'ancient') {
    const roman = new Set(['ITA', 'FRA', 'ESP', 'PRT', 'GBR', 'GRC', 'TUR', 'EGY', 'TUN', 'DZA', 'MAR', 'LBY', 'SYR', 'JOR', 'ISR', 'LBN', 'HRV', 'ROU', 'BGR', 'BEL', 'CHE', 'AUT']);
    const han = new Set(['CHN', 'VNM', 'PRK', 'KOR', 'MNG']);
    const persian = new Set(['IRN', 'IRQ', 'AFG', 'TKM', 'UZB', 'ARM', 'AZE']);
    const mauryaKushan = new Set(['IND', 'PAK', 'BGD', 'NPL', 'LKA']);
    const aksumKush = new Set(['ETH', 'ERI', 'SDN', 'YEM', 'SOM']);
    const mesoamerica = new Set(['MEX', 'GTM', 'BLZ', 'HND', 'PER', 'BOL', 'ECU']);
    if (roman.has(iso3)) return { empire: 'Roman Empire', colorDark: '#87373B', colorLight: '#C97B6C' };
    if (han.has(iso3)) return { empire: 'Han Dynasty', colorDark: '#966A2C', colorLight: '#D9AE62' };
    if (persian.has(iso3)) return { empire: 'Persian Empire', colorDark: '#6A4676', colorLight: '#B089BC' };
    if (mauryaKushan.has(iso3)) return { empire: 'Kushan & Indian Kingdoms', colorDark: '#40715A', colorLight: '#7FB096' };
    if (aksumKush.has(iso3)) return { empire: 'Kingdom of Aksum & Kush', colorDark: '#8C5C34', colorLight: '#CD996B' };
    if (mesoamerica.has(iso3)) return { empire: 'Maya & Andean Civilizations', colorDark: '#406B7D', colorLight: '#7AA8BA' };
    return null;
  }
  if (era === 'exploration') {
    const ottoman = new Set(['TUR', 'GRC', 'BGR', 'ROU', 'HUN', 'SRB', 'EGY', 'SYR', 'IRQ', 'LBY', 'TUN', 'DZA', 'JOR', 'ISR', 'LBN', 'SAU']);
    const ming = new Set(['CHN', 'KOR', 'VNM']);
    const mughal = new Set(['IND', 'PAK', 'BGD', 'AFG']);
    const songhai = new Set(['MLI', 'NER', 'NGA', 'SEN', 'BFA', 'GHA', 'GIN', 'MRT']);
    const spanishPortuguese = new Set(['ESP', 'PRT', 'MEX', 'PER', 'COL', 'BOL', 'CHL', 'ARG', 'BRA', 'VEN', 'ECU', 'CUB', 'PHL', 'AGO', 'MOZ']);
    const inca = new Set(['PER', 'BOL', 'ECU', 'CHL']);
    if (ottoman.has(iso3)) return { empire: 'Ottoman Empire', colorDark: '#336E5E', colorLight: '#6FA996' };
    if (ming.has(iso3)) return { empire: 'Ming Dynasty', colorDark: '#9A6D2A', colorLight: '#DAB061' };
    if (mughal.has(iso3)) return { empire: 'Mughal Empire', colorDark: '#6B477D', colorLight: '#AD86BE' };
    if (songhai.has(iso3)) return { empire: 'Songhai & Sahel Kingdoms', colorDark: '#96572B', colorLight: '#D49263' };
    if (spanishPortuguese.has(iso3)) return { empire: 'Spanish & Portuguese Voyages', colorDark: '#8A3E40', colorLight: '#CC7D76' };
    if (inca.has(iso3)) return { empire: 'Inca Empire', colorDark: '#4D6B8A', colorLight: '#89A9C7' };
    return null;
  }
  const groupA = new Set(['GBR', 'CAN', 'AUS', 'NZL', 'IND', 'PAK', 'BGD', 'ZAF', 'EGY', 'KEN', 'NGA', 'GHA', 'SDN', 'MYS', 'MMR', 'ZWE', 'ZMB', 'UGA', 'BWA']);
  const groupB = new Set(['FRA', 'DZA', 'MAR', 'TUN', 'SEN', 'MLI', 'NER', 'CIV', 'MDG', 'VNM', 'KHM', 'LAO', 'CMR', 'GAB', 'COG', 'TCD', 'CAF']);
  const groupC = new Set(['RUS', 'KAZ', 'UKR', 'BLR', 'UZB', 'TKM', 'KGZ', 'TJK', 'GEO', 'ARM', 'AZE', 'FIN', 'POL']);
  const groupD = new Set(['USA', 'MEX', 'BRA', 'ARG', 'CHL', 'COL', 'PER', 'VEN', 'JPN', 'CHN', 'ETH', 'THA', 'IRN', 'TUR']);
  if (groupA.has(iso3)) return { empire: 'British & Commonwealth Era', colorDark: '#8C404A', colorLight: '#CE828B' };
  if (groupB.has(iso3)) return { empire: 'French Union Era', colorDark: '#3D6091', colorLight: '#7FA3D4' };
  if (groupC.has(iso3)) return { empire: 'Eurasian Empire Era', colorDark: '#3A7456', colorLight: '#7AB395' };
  if (groupD.has(iso3)) return { empire: 'Independent Republics & Nations', colorDark: '#8B6A37', colorLight: '#CCA972' };
  return null;
}

/** Computes 0, 1, or 2 quantile tertile bin for bivariate choropleth */
export function computeTertileThresholds(values: number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  const sorted = [...values].sort((a, b) => a - b);
  const t1 = sorted[Math.floor(sorted.length / 3)] ?? sorted[0];
  const t2 = sorted[Math.floor((sorted.length * 2) / 3)] ?? sorted[sorted.length - 1];
  return [t1, t2];
}

export function getBivariateCell(
  valX: number | null,
  valY: number | null,
  thresholdsX: [number, number],
  thresholdsY: [number, number],
  isLight: boolean
): { col: 0 | 1 | 2; row: 0 | 1 | 2; color: string } | null {
  if (valX === null || valY === null || !Number.isFinite(valX) || !Number.isFinite(valY)) {
    return null;
  }
  const col: 0 | 1 | 2 = valX <= thresholdsX[0] ? 0 : valX <= thresholdsX[1] ? 1 : 2;
  const row: 0 | 1 | 2 = valY <= thresholdsY[0] ? 0 : valY <= thresholdsY[1] ? 1 : 2;
  const palette = isLight ? BIVARIATE_3X3_PALETTE : BIVARIATE_3X3_PALETTE_DARK;
  return { col, row, color: palette[row][col] };
}

/** Computes UTC offset hour (-12 to +12) from longitude */
export function lonToUtcOffset(lon: number): number {
  const raw = Math.round(lon / 15);
  return Math.max(-12, Math.min(12, raw));
}

export function formatUtcOffsetLabel(offsetHours: number): string {
  if (offsetHours === 0) return 'UTC 0';
  return offsetHours > 0 ? `UTC+${offsetHours}` : `UTC${offsetHours}`;
}

export function formatLiveUtcClock(offsetHours: number, nowDate: Date = new Date()): string {
  const utcMs = nowDate.getTime() + nowDate.getTimezoneOffset() * 60000;
  const local = new Date(utcMs + offsetHours * 3600000);
  const hh = String(local.getHours()).padStart(2, '0');
  const mm = String(local.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Resolves the exact base fill color for a country polygon under any of the 27 Map Types.
 */
export function resolveMapTypeCountryFill(params: {
  mapType: MapTypeId;
  iso3: string;
  country?: CountryMetadata;
  overview?: CountryOverviewMetrics;
  isLight: boolean;
  visualTheme: VisualTheme;
  defaultChoroplethFill: string;
  bivariateThresholds?: {
    x: [number, number];
    y: [number, number];
  };
  subOptions: MapTypeSubOptions;
}): string {
  const {
    mapType,
    iso3,
    country,
    overview,
    isLight,
    defaultChoroplethFill,
    bivariateThresholds,
    subOptions,
  } = params;

  const lat = country?.latlng?.[0] ?? 15;
  const lon = country?.latlng?.[1] ?? 15;

  switch (mapType) {
    case 'choropleth':
    case 'dasymetric':
      return defaultChoroplethFill;

    case 'political': {
      const palette = isLight ? POLITICAL_PALETTE_LIGHT : POLITICAL_PALETTE_DARK;
      const idx = hashString(iso3 || country?.name || 'UNK') % palette.length;
      return palette[idx];
    }

    case 'physical': {
      const b = classifyPhysicalBiome(lat, lon, iso3);
      return isLight ? b.colorLight : b.colorDark;
    }

    case 'topographic': {
      const b = classifyPhysicalBiome(lat, lon, iso3);
      return isLight ? b.colorLight : b.colorDark;
    }

    case 'road':
      return isLight ? '#EFEFE9' : '#182233';

    case 'cadastral': {
      const h = hashString(iso3) % 4;
      if (isLight) {
        return ['#F9E4A6', '#DDD2F5', '#C2ECD2', '#C2E4F7'][h];
      }
      return ['#44351F', '#35264A', '#1B3D32', '#1C354C'][h];
    }

    case 'nautical':
      return isLight ? '#E7DCC0' : '#292B24';

    case 'aeronautical':
      return isLight ? '#E6EEF5' : '#111D30';

    case 'bathymetric':
      return isLight ? '#98A7B5' : '#1E2736';

    case 'planar':
      return isLight ? '#EDEFF2' : '#161D2B';

    case 'dot-density':
    case 'proportional-symbol':
    case 'heat-map':
    case 'flow-map':
    case 'transit-schematic':
      return isLight ? '#E5EBF1' : '#131D2E';

    case 'cartogram':
      return isLight ? '#CFD9E4' : '#131C2E';

    case 'isoline':
      return isLight ? '#DCE6EE' : '#142336';

    case 'bivariate': {
      if (!bivariateThresholds) return defaultChoroplethFill;
      const vx = getMetricNumericValue(overview, subOptions.bivariateX);
      const vy = getMetricNumericValue(overview, subOptions.bivariateY);
      const cell = getBivariateCell(vx, vy, bivariateThresholds.x, bivariateThresholds.y, isLight);
      return cell ? cell.color : isLight ? '#CBD5E1' : '#1E293B';
    }

    case 'climate': {
      const c = classifyClimateZone(lat, lon);
      return isLight ? c.colorLight : c.colorDark;
    }

    case 'weather-synoptic':
      return isLight ? '#D3E1E9' : '#14253B';

    case 'geological': {
      const g = classifyGeologicalProvince(lat, lon, iso3);
      return isLight ? g.colorLight : g.colorDark;
    }

    case 'soil': {
      const s = classifySoilOrder(lat, lon);
      return isLight ? s.colorLight : s.colorDark;
    }

    case 'lulc': {
      const l = classifyLandCover(lat, lon, overview?.urbanPopulation?.value ?? null);
      return isLight ? l.colorLight : l.colorDark;
    }

    case 'hazard': {
      const h = classifyHazardRisk(lat, lon, iso3);
      return isLight ? h.colorLight : h.colorDark;
    }

    case 'historical': {
      const emp = classifyHistoricalSphere(iso3, subOptions.historicalEra);
      if (emp) return isLight ? emp.colorLight : emp.colorDark;
      return isLight ? '#DCD0B4' : '#2D251C';
    }

    case 'time-zone': {
      const offset = lonToUtcOffset(lon);
      const even = Math.abs(offset) % 2 === 0;
      if (offset === 0) return isLight ? '#F8E3A3' : '#4A3C1E';
      if (offset < 0) {
        return isLight ? (even ? '#C1E3F8' : '#E0F1FC') : even ? '#1B3452' : '#152840';
      }
      return isLight ? (even ? '#CBD5FA' : '#E2E8FD') : even ? '#262C56' : '#1D2245';
    }

    default:
      return defaultChoroplethFill;
  }
}

// ── Curated Real-World Cartographic Datasets for All 27 Map Types ────────────

export const WORLD_OCEAN_LABELS: GeoPointLabel[] = [
  { id: 'oc-natl', label: 'NORTH ATLANTIC OCEAN', lon: -40, lat: 31 },
  { id: 'oc-satl', label: 'SOUTH ATLANTIC OCEAN', lon: -16, lat: -24 },
  { id: 'oc-npac', label: 'NORTH PACIFIC OCEAN', lon: -152, lat: 27 },
  { id: 'oc-spac', label: 'SOUTH PACIFIC OCEAN', lon: -125, lat: -28 },
  { id: 'oc-ind', label: 'INDIAN OCEAN', lon: 78, lat: -19 },
  { id: 'oc-arc', label: 'ARCTIC OCEAN', lon: 15, lat: 76 },
  { id: 'oc-sou', label: 'SOUTHERN OCEAN', lon: 25, lat: -58 },
];

export const PHYSICAL_MOUNTAIN_RIDGES: GeoPolyline[] = [
  { id: 'mtn-himalaya', label: 'Himalayas', color: '#7C4F32', width: 2.6, coords: [[71.5, 35.5], [77.5, 32.5], [84.0, 28.8], [91.5, 28.0], [97.5, 29.5]] },
  { id: 'mtn-andes', label: 'Andes', color: '#7C4F32', width: 2.5, coords: [[-76.0, 5.0], [-78.5, -2.5], [-74.0, -13.5], [-68.5, -22.5], [-70.2, -33.5], [-72.5, -48.0]] },
  { id: 'mtn-rockies', label: 'Rocky Mountains', color: '#7C4F32', width: 2.3, coords: [[-128.0, 58.0], [-118.0, 51.0], [-112.0, 44.5], [-106.5, 38.5], [-105.0, 32.0]] },
  { id: 'mtn-alps', label: 'Alps', color: '#7C4F32', width: 2.0, coords: [[6.2, 44.5], [8.5, 46.5], [12.0, 47.0], [15.5, 47.2]] },
  { id: 'mtn-atlas', label: 'Atlas Mountains', color: '#8A5A3A', width: 2.0, coords: [[-9.2, 30.8], [-5.0, 32.8], [1.5, 35.2], [8.0, 36.4]] },
  { id: 'mtn-ural', label: 'Ural Mountains', color: '#8A5A3A', width: 1.9, coords: [[60.5, 66.0], [59.8, 60.0], [59.2, 55.0], [58.5, 51.0]] },
  { id: 'mtn-ethiopia', label: 'Ethiopian Highlands', color: '#7C4F32', width: 2.1, coords: [[37.2, 13.8], [39.0, 10.5], [38.2, 7.2]] },
  { id: 'mtn-drakensberg', label: 'Drakensberg', color: '#8A5A3A', width: 1.8, coords: [[30.2, -25.0], [29.1, -28.8], [27.5, -31.5]] },
];

export const MAJOR_WORLD_CAPITALS: GeoPointLabel[] = [
  { id: 'cap-nyc', label: 'New York', lon: -74.0, lat: 40.7, kind: 'megacity' },
  { id: 'cap-lon', label: 'London', lon: -0.1, lat: 51.5, kind: 'capital' },
  { id: 'cap-par', label: 'Paris', lon: 2.35, lat: 48.86, kind: 'capital' },
  { id: 'cap-cai', label: 'Cairo', lon: 31.23, lat: 30.04, kind: 'capital' },
  { id: 'cap-lag', label: 'Lagos', lon: 3.38, lat: 6.52, kind: 'megacity' },
  { id: 'cap-nbo', label: 'Nairobi', lon: 36.82, lat: -1.29, kind: 'capital' },
  { id: 'cap-jnb', label: 'Johannesburg', lon: 28.04, lat: -26.2, kind: 'megacity' },
  { id: 'cap-dxb', label: 'Dubai', lon: 55.27, lat: 25.2, kind: 'megacity' },
  { id: 'cap-del', label: 'New Delhi', lon: 77.21, lat: 28.61, kind: 'capital' },
  { id: 'cap-pek', label: 'Beijing', lon: 116.4, lat: 39.9, kind: 'capital' },
  { id: 'cap-tyo', label: 'Tokyo', lon: 139.69, lat: 35.69, kind: 'capital' },
  { id: 'cap-sin', label: 'Singapore', lon: 103.82, lat: 1.35, kind: 'capital' },
  { id: 'cap-syd', label: 'Sydney', lon: 151.21, lat: -33.87, kind: 'megacity' },
  { id: 'cap-gru', label: 'São Paulo', lon: -46.63, lat: -23.55, kind: 'megacity' },
  { id: 'cap-mex', label: 'Mexico City', lon: -99.13, lat: 19.43, kind: 'capital' },
  { id: 'cap-bue', label: 'Buenos Aires', lon: -58.38, lat: -34.6, kind: 'capital' },
  { id: 'cap-ist', label: 'Istanbul', lon: 28.98, lat: 41.01, kind: 'megacity' },
  { id: 'cap-add', label: 'Addis Ababa', lon: 38.75, lat: 9.03, kind: 'capital' },
];

export const MAJOR_RIVERS: GeoPolyline[] = [
  { id: 'riv-nile', label: 'Nile River', color: '#38BDF8', width: 2.0, coords: [[32.6, 0.4], [31.6, 4.8], [32.5, 15.6], [32.9, 24.1], [31.2, 30.1], [31.0, 31.4]] },
  { id: 'riv-congo', label: 'Congo River', color: '#38BDF8', width: 1.9, coords: [[27.0, -9.5], [25.2, 0.5], [18.5, 1.8], [15.3, -4.3], [12.3, -6.0]] },
  { id: 'riv-amazon', label: 'Amazon River', color: '#38BDF8', width: 2.3, coords: [[-76.5, -10.2], [-73.2, -3.7], [-65.0, -3.2], [-60.0, -3.1], [-54.5, -2.4], [-49.5, -0.5]] },
  { id: 'riv-miss', label: 'Mississippi', color: '#38BDF8', width: 1.8, coords: [[-95.2, 47.2], [-93.2, 44.9], [-90.2, 38.6], [-90.1, 35.1], [-90.9, 32.3], [-89.3, 29.1]] },
  { id: 'riv-yangtze', label: 'Yangtze', color: '#38BDF8', width: 1.9, coords: [[92.0, 33.5], [99.5, 28.0], [106.5, 29.5], [114.3, 30.6], [121.6, 31.3]] },
  { id: 'riv-ganges', label: 'Ganges', color: '#38BDF8', width: 1.7, coords: [[78.9, 30.9], [81.8, 25.4], [85.1, 25.6], [88.4, 22.6], [90.4, 22.0]] },
  { id: 'riv-danube', label: 'Danube', color: '#38BDF8', width: 1.5, coords: [[8.2, 48.0], [16.4, 48.2], [19.0, 47.5], [20.5, 44.8], [29.6, 45.2]] },
  { id: 'riv-niger', label: 'Niger River', color: '#38BDF8', width: 1.7, coords: [[-10.6, 9.1], [-8.0, 12.6], [-3.0, 16.7], [2.1, 13.5], [6.7, 7.8], [6.2, 4.4]] },
];

export const MOUNTAIN_PEAKS: GeoPointLabel[] = [
  { id: 'pk-everest', label: 'Mt. Everest', sublabel: '8,849 m', lon: 86.92, lat: 27.99, size: 5 },
  { id: 'pk-aconcagua', label: 'Aconcagua', sublabel: '6,961 m', lon: -70.01, lat: -32.65, size: 4.5 },
  { id: 'pk-denali', label: 'Denali', sublabel: '6,190 m', lon: -151.0, lat: 63.07, size: 4.2 },
  { id: 'pk-kili', label: 'Kilimanjaro', sublabel: '5,895 m', lon: 37.35, lat: -3.07, size: 4.5 },
  { id: 'pk-elbrus', label: 'Mt. Elbrus', sublabel: '5,642 m', lon: 42.44, lat: 43.35, size: 4 },
  { id: 'pk-blanc', label: 'Mont Blanc', sublabel: '4,808 m', lon: 6.86, lat: 45.83, size: 3.8 },
  { id: 'pk-toubkal', label: 'Toubkal', sublabel: '4,167 m', lon: -7.91, lat: 31.06, size: 3.6 },
  { id: 'pk-rasdashen', label: 'Ras Dashen', sublabel: '4,550 m', lon: 38.37, lat: 13.24, size: 3.8 },
  { id: 'pk-kosciuszko', label: 'Kosciuszko', sublabel: '2,228 m', lon: 148.26, lat: -36.45, size: 3.4 },
];

export const TOPOGRAPHIC_HIGHLANDS: Array<{
  id: string;
  lon: number;
  lat: number;
  maxRx: number;
  maxRy: number;
  rings: number;
  peakM: number;
}> = [
  { id: 'hl-himalaya', lon: 86, lat: 31, maxRx: 18, maxRy: 8, rings: 5, peakM: 8849 },
  { id: 'hl-andes', lon: -70, lat: -22, maxRx: 6, maxRy: 22, rings: 4, peakM: 6961 },
  { id: 'hl-rockies', lon: -112, lat: 45, maxRx: 9, maxRy: 16, rings: 4, peakM: 4401 },
  { id: 'hl-ethiopia', lon: 38.5, lat: 9.5, maxRx: 7, maxRy: 6.5, rings: 4, peakM: 4550 },
  { id: 'hl-eastafrica', lon: 35.5, lat: -3.5, maxRx: 6.5, maxRy: 8, rings: 3, peakM: 5895 },
  { id: 'hl-alps', lon: 10.5, lat: 46.5, maxRx: 8, maxRy: 4, rings: 4, peakM: 4808 },
  { id: 'hl-atlas', lon: -4.0, lat: 32.5, maxRx: 8, maxRy: 3.5, rings: 3, peakM: 4167 },
  { id: 'hl-drakensberg', lon: 28.5, lat: -29.2, maxRx: 5.5, maxRy: 4.5, rings: 3, peakM: 3482 },
  { id: 'hl-iran', lon: 51, lat: 34, maxRx: 10, maxRy: 6, rings: 3, peakM: 5610 },
];

export const TRANSCONTINENTAL_HIGHWAYS: GeoPolyline[] = [
  { id: 'hwy-panam', label: 'Pan-American Highway', shortShield: 'PAN-AM', color: '#F59E0B', width: 2.3, coords: [[-149.9, 61.2], [-123.1, 49.3], [-118.2, 34.0], [-99.1, 19.4], [-79.5, 9.0], [-77.0, -12.0], [-70.6, -33.4], [-58.4, -34.6]] },
  { id: 'hwy-tah1', label: 'Trans-African Highway 1', shortShield: 'TAH 1', color: '#F59E0B', width: 2.2, coords: [[31.2, 30.0], [13.2, 32.9], [10.2, 36.8], [3.0, 36.7], [-6.8, 34.0], [-15.9, 18.1], [-17.4, 14.7]] },
  { id: 'hwy-tah4', label: 'Cairo–Cape Town Highway', shortShield: 'TAH 4', color: '#F59E0B', width: 2.3, coords: [[31.2, 30.0], [32.5, 15.6], [38.7, 9.0], [36.8, -1.3], [35.7, -6.2], [28.3, -15.4], [25.9, -24.6], [28.0, -26.2], [18.4, -33.9]] },
  { id: 'hwy-tah8', label: 'Lagos–Mombasa Highway', shortShield: 'TAH 8', color: '#FACC15', width: 1.9, coords: [[3.4, 6.5], [9.7, 4.0], [18.6, 4.4], [25.2, 0.5], [32.6, 0.3], [36.8, -1.3], [39.7, -4.0]] },
  { id: 'hwy-eroad', label: 'European Route E40', shortShield: 'E40', color: '#F59E0B', width: 2.1, coords: [[-3.7, 40.4], [2.3, 48.9], [13.4, 52.5], [21.0, 52.2], [30.5, 50.4], [49.8, 40.4], [69.2, 41.3]] },
  { id: 'hwy-ah1', label: 'Asian Highway 1', shortShield: 'AH1', color: '#F59E0B', width: 2.2, coords: [[139.7, 35.7], [127.0, 37.6], [116.4, 39.9], [105.8, 21.0], [100.5, 13.7], [90.4, 23.8], [77.2, 28.6], [67.0, 24.9], [51.4, 35.7], [29.0, 41.0]] },
  { id: 'hwy-us80', label: 'Interstate 80', shortShield: 'I-80', color: '#FACC15', width: 1.9, coords: [[-122.4, 37.8], [-111.9, 40.8], [-105.0, 39.7], [-87.6, 41.9], [-74.0, 40.7]] },
  { id: 'hwy-aus1', label: 'Australian Highway 1', shortShield: 'Hwy 1', color: '#FACC15', width: 1.8, coords: [[115.9, -31.9], [138.6, -34.9], [145.0, -37.8], [151.2, -33.9], [153.0, -27.5], [130.8, -12.4]] },
];

export const NAUTICAL_BUOYS_AND_HAZARDS: GeoPointLabel[] = [
  { id: 'naut-suez', label: 'Suez Canal', sublabel: '16m depth', lon: 32.55, lat: 29.97, kind: 'buoy' },
  { id: 'naut-gibraltar', label: 'Gibraltar Strait', sublabel: '300m', lon: -5.6, lat: 35.95, kind: 'buoy' },
  { id: 'naut-malacca', label: 'Malacca Strait', sublabel: '25m shallow', lon: 101.2, lat: 2.6, kind: 'hazard' },
  { id: 'naut-hormuz', label: 'Strait of Hormuz', sublabel: 'Ship Lane', lon: 56.4, lat: 26.5, kind: 'buoy' },
  { id: 'naut-panama', label: 'Panama Canal', sublabel: '15m depth', lon: -79.9, lat: 9.3, kind: 'buoy' },
  { id: 'naut-agulhas', label: 'Cape Agulhas', sublabel: 'Rough Swell', lon: 20.0, lat: -35.2, kind: 'hazard' },
  { id: 'naut-horn', label: 'Cape Horn', sublabel: 'Storm Seas', lon: -67.3, lat: -56.0, kind: 'hazard' },
  { id: 'naut-dover', label: 'Dover Strait', sublabel: '40m', lon: 1.5, lat: 51.0, kind: 'buoy' },
  { id: 'naut-bab', label: 'Bab el-Mandeb', sublabel: 'Reef Alert', lon: 43.3, lat: 12.6, kind: 'hazard' },
  { id: 'naut-gbr', label: 'Great Barrier Reef', sublabel: 'Coral Shallows', lon: 146.5, lat: -17.5, kind: 'hazard' },
];

export const AERONAUTICAL_WAYPOINTS: GeoPointLabel[] = [
  { id: 'vor-lhr', label: 'London (LHR)', sublabel: '38,000 ft', lon: -0.45, lat: 51.47, kind: 'vor' },
  { id: 'vor-jfk', label: 'New York (JFK)', sublabel: '38,000 ft', lon: -73.78, lat: 40.64, kind: 'vor' },
  { id: 'vor-dxb', label: 'Dubai (DXB)', sublabel: '40,000 ft', lon: 55.36, lat: 25.25, kind: 'vor' },
  { id: 'vor-sin', label: 'Singapore (SIN)', sublabel: '39,000 ft', lon: 103.99, lat: 1.36, kind: 'vor' },
  { id: 'vor-jnb', label: 'Johannesburg (JNB)', sublabel: '37,000 ft', lon: 28.24, lat: -26.13, kind: 'vor' },
  { id: 'vor-nbo', label: 'Nairobi (NBO)', sublabel: '36,000 ft', lon: 36.92, lat: -1.32, kind: 'vor' },
  { id: 'vor-los', label: 'Lagos (LOS)', sublabel: '36,000 ft', lon: 3.32, lat: 6.58, kind: 'vor' },
  { id: 'vor-gru', label: 'São Paulo (GRU)', sublabel: '38,000 ft', lon: -46.47, lat: -23.43, kind: 'vor' },
  { id: 'vor-nrt', label: 'Tokyo (NRT)', sublabel: '39,000 ft', lon: 140.39, lat: 35.77, kind: 'vor' },
  { id: 'vor-syd', label: 'Sydney (SYD)', sublabel: '38,000 ft', lon: 151.18, lat: -33.95, kind: 'vor' },
  { id: 'vor-lax', label: 'Los Angeles (LAX)', sublabel: '38,000 ft', lon: -118.4, lat: 33.94, kind: 'vor' },
  { id: 'vor-fra', label: 'Frankfurt (FRA)', sublabel: '38,000 ft', lon: 8.57, lat: 50.03, kind: 'vor' },
];

export const BATHYMETRIC_FEATURES: {
  trenches: GeoPolyline[];
  ridges: GeoPolyline[];
  soundings: GeoPointLabel[];
} = {
  trenches: [
    { id: 'tr-mariana', label: 'Mariana Trench (-10,984m)', color: '#020617', width: 3.4, coords: [[145.5, 21.0], [146.0, 17.0], [144.8, 13.5], [142.2, 11.3]] },
    { id: 'tr-tonga', label: 'Tonga Trench (-10,882m)', color: '#020617', width: 3.0, coords: [[-173.0, -16.0], [-174.5, -23.0], [-176.5, -31.0], [-178.5, -37.0]] },
    { id: 'tr-peru', label: 'Peru–Chile Trench (-8,065m)', color: '#020617', width: 2.8, coords: [[-81.8, -5.0], [-78.5, -13.0], [-73.5, -21.0], [-72.5, -32.0], [-75.5, -42.0]] },
    { id: 'tr-java', label: 'Java Trench (-7,290m)', color: '#020617', width: 2.8, coords: [[94.5, 2.0], [100.5, -5.0], [109.0, -10.5], [119.5, -11.5]] },
    { id: 'tr-pr', label: 'Puerto Rico Trench (-8,376m)', color: '#020617', width: 2.6, coords: [[-70.0, 19.9], [-66.5, 19.8], [-62.5, 18.8]] },
    { id: 'tr-aleutian', label: 'Aleutian Trench (-7,822m)', color: '#020617', width: 2.6, coords: [[168.0, 53.5], [178.0, 50.8], [-172.0, 51.2], [-158.0, 54.5]] },
  ],
  ridges: [
    { id: 'rd-midatl', label: 'Mid-Atlantic Ridge', color: '#38BDF8', width: 2.2, dashed: true, coords: [[-20.0, 64.0], [-28.0, 50.0], [-36.0, 35.0], [-43.0, 20.0], [-30.0, 2.0], [-14.0, -14.0], [-13.5, -32.0], [-8.0, -48.0]] },
    { id: 'rd-epr', label: 'East Pacific Rise', color: '#38BDF8', width: 2.1, dashed: true, coords: [[-105.0, 16.0], [-104.0, 2.0], [-113.0, -15.0], [-112.0, -34.0], [-128.0, -52.0]] },
    { id: 'rd-cir', label: 'Central Indian Ridge', color: '#38BDF8', width: 2.0, dashed: true, coords: [[58.0, 14.0], [66.0, 2.0], [68.0, -12.0], [70.0, -25.0], [50.0, -36.0], [95.0, -42.0]] },
  ],
  soundings: [
    { id: 'snd-1', label: 'Mariana Trench', sublabel: '-10,984m', lon: 142.2, lat: 11.3 },
    { id: 'snd-2', label: 'Puerto Rico Trench', sublabel: '-8,376m', lon: -66.5, lat: 19.8 },
    { id: 'snd-3', label: 'Atacama Trench', sublabel: '-8,065m', lon: -72.8, lat: -23.5 },
    { id: 'snd-4', label: 'Java Trench', sublabel: '-7,290m', lon: 110.0, lat: -10.5 },
    { id: 'snd-5', label: 'Mid-Atlantic Ridge', sublabel: '-2,500m', lon: -32.0, lat: 24.0 },
    { id: 'snd-6', label: 'Angola Basin', sublabel: '-5,400m', lon: 2.0, lat: -14.0 },
    { id: 'snd-7', label: 'Somali Basin', sublabel: '-4,900m', lon: 52.0, lat: 2.0 },
  ],
};

export const TECTONIC_FAULT_LINES: GeoPolyline[] = [
  { id: 'flt-pacific-e', label: 'Americas Plate Edge', color: '#F43F5E', width: 2.2, kind: 'subduction', coords: [[-162, 54], [-134, 52], [-124, 42], [-117, 32], [-105, 19], [-86, 10], [-80, -3], [-74, -18], [-73, -38]] },
  { id: 'flt-pacific-w', label: 'Pacific Ring of Fire', color: '#F43F5E', width: 2.2, kind: 'subduction', coords: [[160, 53], [144, 41], [139, 34], [126, 22], [126, 9], [128, -5], [148, -8], [176, -37]] },
  { id: 'flt-alpine', label: 'Alpine–Himalayan Fault', color: '#FB7185', width: 2.1, kind: 'subduction', coords: [[-8, 36], [10, 45], [24, 38], [38, 38], [52, 33], [72, 34], [86, 28], [97, 23], [105, -6]] },
  { id: 'flt-ear', label: 'East African Rift Valley', color: '#F59E0B', width: 2.2, dashed: true, kind: 'rift', coords: [[41.5, 11.8], [38.5, 7.5], [36.2, -1.2], [35.0, -7.8], [34.6, -14.5], [34.8, -19.5]] },
  { id: 'flt-midatl', label: 'Mid-Atlantic Ridge', color: '#38BDF8', width: 1.8, dashed: true, kind: 'rift', coords: [[-19, 64], [-29, 46], [-41, 25], [-30, 0], [-14, -22], [-10, -46]] },
];

export const SYNOPTIC_WEATHER_DATA: {
  pressureCenters: GeoPointLabel[];
  fronts: GeoPolyline[];
  radarCells: GeoZoneBlob[];
} = {
  pressureCenters: [
    { id: 'p-h1', label: 'H', sublabel: '1028 hPa', lon: -32, lat: 34, kind: 'high', color: '#2563EB' },
    { id: 'p-l1', label: 'L', sublabel: '986 hPa', lon: -24, lat: 60, kind: 'low', color: '#EF4444' },
    { id: 'p-h2', label: 'H', sublabel: '1032 hPa', lon: 92, lat: 48, kind: 'high', color: '#2563EB' },
    { id: 'p-l2', label: 'L', sublabel: '992 hPa', lon: 146, lat: 42, kind: 'low', color: '#EF4444' },
    { id: 'p-h3', label: 'H', sublabel: '1024 hPa', lon: 8, lat: -28, kind: 'high', color: '#2563EB' },
    { id: 'p-l3', label: 'L', sublabel: '994 hPa', lon: 64, lat: -15, kind: 'low', color: '#EF4444' },
    { id: 'p-h4', label: 'H', sublabel: '1026 hPa', lon: -135, lat: 32, kind: 'high', color: '#2563EB' },
    { id: 'p-l4', label: 'L', sublabel: '998 hPa', lon: -78, lat: 42, kind: 'low', color: '#EF4444' },
  ],
  fronts: [
    { id: 'fr-cold-atl', label: 'North Atlantic Cold Front', color: '#2563EB', width: 2.4, kind: 'cold', coords: [[-24, 60], [-28, 52], [-34, 44], [-44, 38]] },
    { id: 'fr-warm-eur', label: 'European Warm Front', color: '#EF4444', width: 2.4, kind: 'warm', coords: [[-24, 60], [-10, 56], [4, 51], [16, 47]] },
    { id: 'fr-cold-pac', label: 'Pacific Cold Front', color: '#2563EB', width: 2.3, kind: 'cold', coords: [[146, 42], [139, 34], [129, 26], [118, 21]] },
    { id: 'fr-warm-pac', label: 'North Pacific Warm Front', color: '#EF4444', width: 2.2, kind: 'warm', coords: [[146, 42], [158, 45], [170, 44]] },
    { id: 'fr-cold-sa', label: 'Southern Ocean Cold Front', color: '#2563EB', width: 2.2, kind: 'cold', coords: [[20, -45], [26, -37], [34, -31], [44, -27]] },
    { id: 'fr-itcz', label: 'Tropical Rain Belt', color: '#F59E0B', width: 1.9, dashed: true, kind: 'trough', coords: [[-65, 6], [-30, 5], [5, 8], [38, 6], [78, 9], [112, 5]] },
  ],
  radarCells: [
    { id: 'rad-1', label: 'Equatorial Rain', lon: 18, lat: 2, rxDeg: 14, ryDeg: 7, color: '#22C55E', opacity: 0.3 },
    { id: 'rad-2', label: 'Amazon Rain', lon: -62, lat: -4, rxDeg: 13, ryDeg: 8, color: '#22C55E', opacity: 0.3 },
    { id: 'rad-3', label: 'SE Asia Showers', lon: 112, lat: 1, rxDeg: 16, ryDeg: 7, color: '#10B981', opacity: 0.3 },
    { id: 'rad-4', label: 'Atlantic Storm', lon: -20, lat: 57, rxDeg: 12, ryDeg: 6, color: '#38BDF8', opacity: 0.28 },
    { id: 'rad-5', label: 'Pacific Storm', lon: 142, lat: 39, rxDeg: 11, ryDeg: 6, color: '#38BDF8', opacity: 0.28 },
  ],
};

export function getHistoricalRoutesAndSites(era: HistoricalEraId): {
  routes: GeoPolyline[];
  sites: GeoPointLabel[];
} {
  if (era === 'ancient') {
    return {
      routes: [
        { id: 'hist-silk', label: 'Silk Road', color: '#B91C1C', width: 2.3, coords: [[108.9, 34.3], [94.7, 40.1], [75.9, 39.5], [66.9, 39.6], [51.4, 35.7], [36.2, 36.2], [29.0, 41.0], [12.5, 41.9]] },
        { id: 'hist-sahara', label: 'Trans-Saharan Caravan', color: '#B45309', width: 2.1, coords: [[-3.0, 16.8], [1.0, 22.8], [10.2, 36.8], [13.2, 32.9], [31.2, 30.0]] },
        { id: 'hist-incense', label: 'Indian Ocean Spice Route', color: '#0369A1', width: 2.1, dashed: true, coords: [[32.5, 29.9], [43.3, 12.6], [58.5, 23.6], [72.8, 19.0], [79.8, 6.9], [103.8, 1.3]] },
      ],
      sites: [
        { id: 'hs-rome', label: 'Rome', sublabel: 'Imperial Capital', lon: 12.5, lat: 41.9 },
        { id: 'hs-changan', label: "Chang'an", sublabel: 'Silk Road East', lon: 108.9, lat: 34.3 },
        { id: 'hs-alex', label: 'Alexandria', sublabel: 'Great Library', lon: 29.9, lat: 31.2 },
        { id: 'hs-aksum', label: 'Aksum', sublabel: 'Red Sea Hub', lon: 38.7, lat: 14.1 },
        { id: 'hs-samarkand', label: 'Samarkand', sublabel: 'Silk Road Oasis', lon: 66.9, lat: 39.6 },
        { id: 'hs-teot', label: 'Teotihuacan', sublabel: 'Mesoamerica', lon: -98.8, lat: 19.7 },
      ],
    };
  }
  if (era === 'exploration') {
    return {
      routes: [
        { id: 'hist-columbus', label: 'Atlantic Trade Winds', color: '#0369A1', width: 2.2, dashed: true, coords: [[-6.3, 36.5], [-16.5, 28.0], [-45.0, 22.0], [-74.0, 22.5], [-96.1, 19.2]] },
        { id: 'hist-gama', label: 'Cape Route to India (1498)', color: '#B91C1C', width: 2.3, dashed: true, coords: [[-9.1, 38.7], [-23.5, 14.9], [-28.0, -18.0], [18.4, -34.4], [40.7, -15.0], [40.0, -4.0], [75.8, 11.2]] },
        { id: 'hist-galleon', label: 'Pacific Galleon Route', color: '#B45309', width: 2.0, dashed: true, coords: [[-99.9, 16.8], [-135.0, 14.0], [160.0, 14.0], [121.0, 14.6]] },
      ],
      sites: [
        { id: 'hs-timb', label: 'Timbuktu', sublabel: 'Center of Learning', lon: -3.0, lat: 16.8 },
        { id: 'hs-lisbon', label: 'Lisbon', sublabel: 'Atlantic Port', lon: -9.1, lat: 38.7 },
        { id: 'hs-const', label: 'Constantinople', sublabel: 'Ottoman Capital', lon: 29.0, lat: 41.0 },
        { id: 'hs-cusco', label: 'Cusco', sublabel: 'Inca Capital', lon: -72.0, lat: -13.5 },
        { id: 'hs-agra', label: 'Agra', sublabel: 'Mughal Capital', lon: 78.0, lat: 27.2 },
        { id: 'hs-malacca', label: 'Malacca', sublabel: 'Spice Trading Port', lon: 102.2, lat: 2.2 },
      ],
    };
  }
  return {
    routes: [
      { id: 'hist-transsib', label: 'Trans-Siberian Railway', color: '#B91C1C', width: 2.2, coords: [[37.6, 55.8], [60.6, 56.8], [82.9, 55.0], [104.3, 52.3], [131.9, 43.1]] },
      { id: 'hist-suez1869', label: 'Suez Steamship Route (1869)', color: '#0369A1', width: 2.3, dashed: true, coords: [[-0.1, 51.5], [-5.5, 36.0], [32.5, 30.0], [43.3, 12.6], [72.8, 19.0], [103.8, 1.3], [151.2, -33.9]] },
      { id: 'hist-transcont', label: 'Transcontinental Railroad', color: '#B45309', width: 2.1, coords: [[-74.0, 40.7], [-87.6, 41.9], [-104.8, 41.1], [-122.4, 37.8]] },
    ],
    sites: [
      { id: 'hs-lon19', label: 'London', sublabel: 'Industrial Hub', lon: -0.1, lat: 51.5 },
      { id: 'hs-suez19', label: 'Port Said', sublabel: 'Suez Opened 1869', lon: 32.3, lat: 31.3 },
      { id: 'hs-jnb19', label: 'Johannesburg', sublabel: 'Gold Rush 1886', lon: 28.0, lat: -26.2 },
      { id: 'hs-nyc19', label: 'New York', sublabel: 'Atlantic Port', lon: -74.0, lat: 40.7 },
      { id: 'hs-tok19', label: 'Tokyo', sublabel: 'Meiji Era', lon: 139.7, lat: 35.7 },
    ],
  };
}

/** Generate global continuous isoline curves for temperature (°C), pressure (hPa), or rainfall (mm/yr) */
export function generateIsolineContours(variable: IsolineVariable): Array<{
  id: string;
  label: string;
  value: number;
  color: string;
  coords: Array<[number, number]>;
}> {
  const levels =
    variable === 'temperature'
      ? [
          { val: 28, label: '28°C', baseLat: 4, amp: 5, color: '#EF4444' },
          { val: 20, label: '20°C', baseLat: 24, amp: 6, color: '#F97316' },
          { val: 20, label: '20°C', baseLat: -22, amp: 5, color: '#F97316' },
          { val: 10, label: '10°C', baseLat: 44, amp: 7, color: '#F59E0B' },
          { val: 10, label: '10°C', baseLat: -40, amp: 4, color: '#F59E0B' },
          { val: 0, label: '0°C', baseLat: 60, amp: 6, color: '#38BDF8' },
          { val: 0, label: '0°C', baseLat: -56, amp: 3, color: '#38BDF8' },
        ]
      : variable === 'pressure'
        ? [
            { val: 1024, label: '1024 hPa', baseLat: 30, amp: 6, color: '#38BDF8' },
            { val: 1020, label: '1020 hPa', baseLat: -30, amp: 5, color: '#06B6D4' },
            { val: 1012, label: '1012 hPa', baseLat: 5, amp: 4, color: '#10B981' },
            { val: 1004, label: '1004 hPa', baseLat: 54, amp: 7, color: '#F59E0B' },
            { val: 996, label: '996 hPa', baseLat: -54, amp: 4, color: '#EF4444' },
          ]
        : [
            { val: 2500, label: '2,500 mm', baseLat: 2, amp: 6, color: '#1D4ED8' },
            { val: 1200, label: '1,200 mm', baseLat: 18, amp: 7, color: '#0EA5E9' },
            { val: 1200, label: '1,200 mm', baseLat: -16, amp: 6, color: '#0EA5E9' },
            { val: 500, label: '500 mm', baseLat: 36, amp: 8, color: '#14B8A6' },
            { val: 500, label: '500 mm', baseLat: -36, amp: 5, color: '#14B8A6' },
            { val: 250, label: '250 mm', baseLat: 56, amp: 5, color: '#F59E0B' },
          ];

  return levels.map((lvl, idx) => {
    const coords: Array<[number, number]> = [];
    for (let lon = -175; lon <= 175; lon += 10) {
      const rad = (lon * Math.PI) / 180;
      const wave =
        Math.sin(rad * 2 + idx * 0.7) * lvl.amp * 0.65 +
        Math.cos(rad * 3 - idx * 0.4) * lvl.amp * 0.35;
      const lat = Math.max(-72, Math.min(72, lvl.baseLat + wave));
      coords.push([lon, Number(lat.toFixed(2))]);
    }
    return {
      id: `iso-${variable}-${idx}`,
      label: lvl.label,
      value: lvl.val,
      color: lvl.color,
      coords,
    };
  });
}

/** Beck-inspired octilinear global schematic transit network */
export const TRANSIT_SCHEMATIC_NETWORK: {
  lines: GeoPolyline[];
  stations: GeoPointLabel[];
} = {
  lines: [
    { id: 'sch-eurasia', label: 'L1 · Europe–Asia Line', shortShield: 'L1', color: '#EF4444', width: 3.4, coords: [[-0.1, 51.5], [10, 51.5], [20, 51.5], [37.6, 55.8], [60, 55.8], [85, 45], [116.4, 39.9], [139.7, 35.7]] },
    { id: 'sch-atlantic', label: 'L2 · Americas–Atlantic', shortShield: 'L2', color: '#3B82F6', width: 3.4, coords: [[-118.2, 34.0], [-99.1, 34.0], [-74.0, 40.7], [-35, 40.7], [-0.1, 51.5], [-0.1, 36], [-46.6, -23.5], [-58.4, -34.6]] },
    { id: 'sch-africa', label: 'L3 · Africa North–South', shortShield: 'L3', color: '#10B981', width: 3.4, coords: [[-0.1, 51.5], [10, 36], [31.2, 30.0], [36.8, 10], [36.8, -1.3], [28.0, -15], [28.0, -26.2], [18.4, -33.9]] },
    { id: 'sch-westaf', label: 'L4 · West–East Express', shortShield: 'L4', color: '#A855F7', width: 3.0, coords: [[-17.4, 14.7], [3.4, 6.5], [20, 6.5], [36.8, -1.3], [55.3, 25.2], [77.2, 28.6], [103.8, 1.3]] },
    { id: 'sch-indopac', label: 'L5 · Indo-Pacific Ring', shortShield: 'L5', color: '#F59E0B', width: 3.4, coords: [[55.3, 25.2], [77.2, 28.6], [103.8, 1.3], [121, 18], [139.7, 35.7], [151.2, -10], [151.2, -33.9]] },
  ],
  stations: [
    { id: 'st-lax', label: 'LAX', lon: -118.2, lat: 34.0, kind: 'terminal' },
    { id: 'st-nyc', label: 'NYC', lon: -74.0, lat: 40.7, kind: 'interchange' },
    { id: 'st-lon', label: 'LON', lon: -0.1, lat: 51.5, kind: 'interchange' },
    { id: 'st-cai', label: 'CAI', lon: 31.2, lat: 30.0, kind: 'interchange' },
    { id: 'st-los', label: 'LOS', lon: 3.4, lat: 6.5, kind: 'station' },
    { id: 'st-nbo', label: 'NBO', lon: 36.8, lat: -1.3, kind: 'interchange' },
    { id: 'st-jnb', label: 'JNB', lon: 28.0, lat: -26.2, kind: 'interchange' },
    { id: 'st-dxb', label: 'DXB', lon: 55.3, lat: 25.2, kind: 'interchange' },
    { id: 'st-del', label: 'DEL', lon: 77.2, lat: 28.6, kind: 'interchange' },
    { id: 'st-pek', label: 'PEK', lon: 116.4, lat: 39.9, kind: 'station' },
    { id: 'st-tyo', label: 'TYO', lon: 139.7, lat: 35.7, kind: 'interchange' },
    { id: 'st-sin', label: 'SIN', lon: 103.8, lat: 1.3, kind: 'interchange' },
    { id: 'st-syd', label: 'SYD', lon: 151.2, lat: -33.9, kind: 'terminal' },
    { id: 'st-gru', label: 'GRU', lon: -46.6, lat: -23.5, kind: 'station' },
  ],
};

/** Uninhabited masking zones for Inhabited Areas (Dasymetric) Map */
export const DASYMETRIC_UNINHABITED_MASKS: GeoZoneBlob[] = [
  { id: 'mask-sahara', label: 'Sahara Desert', lon: 11, lat: 23.5, rxDeg: 21, ryDeg: 7.5, color: '#334155', opacity: 0.72 },
  { id: 'mask-arabia', label: 'Arabian Desert', lon: 49, lat: 21.5, rxDeg: 8, ryDeg: 4.5, color: '#334155', opacity: 0.68 },
  { id: 'mask-amazon', label: 'Deep Amazon Forest', lon: -63.5, lat: -4.5, rxDeg: 9.5, ryDeg: 6.0, color: '#334155', opacity: 0.62 },
  { id: 'mask-siberia', label: 'Northern Siberia', lon: 105, lat: 65.5, rxDeg: 32, ryDeg: 6.5, color: '#334155', opacity: 0.68 },
  { id: 'mask-greenland', label: 'Greenland Ice Sheet', lon: -42, lat: 73, rxDeg: 14, ryDeg: 8, color: '#334155', opacity: 0.76 },
  { id: 'mask-outback', label: 'Australian Outback', lon: 130, lat: -24.5, rxDeg: 12, ryDeg: 6.5, color: '#334155', opacity: 0.68 },
  { id: 'mask-tibet', label: 'Tibetan Plateau', lon: 88, lat: 33.5, rxDeg: 10, ryDeg: 4.5, color: '#334155', opacity: 0.62 },
  { id: 'mask-canada', label: 'Northern Tundra', lon: -96, lat: 64, rxDeg: 20, ryDeg: 6, color: '#334155', opacity: 0.66 },
];

/** Compute area-proportional symbol radius in px (strictly area-proportional: r ~ sqrt(val / max)) */
export function computeProportionalRadius(
  value: number | null,
  maxValue: number,
  minR = 3.5,
  maxR = 26
): number {
  if (value === null || !Number.isFinite(value) || value <= 0 || maxValue <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, value / maxValue));
  return minR + Math.sqrt(ratio) * (maxR - minR);
}

/** Compute deterministic dot count for Dot Density map (capped for 60fps clarity) */
export function computeDotDensityCount(
  value: number | null,
  maxValue: number,
  maxDotsPerCountry = 28
): number {
  if (value === null || !Number.isFinite(value) || value <= 0 || maxValue <= 0) return 0;
  const scaled = Math.round((value / maxValue) * maxDotsPerCountry);
  return Math.max(1, Math.min(maxDotsPerCountry, scaled));
}

/** Generate deterministic [lon, lat] scatter dots around a country centroid */
export function generateCountryDensityDots(
  iso3: string,
  centroidLon: number,
  centroidLat: number,
  areaKm2: number | null,
  dotCount: number
): Array<[number, number]> {
  if (dotCount <= 0) return [];
  const spreadDeg = Math.max(1.2, Math.min(12.5, Math.sqrt((areaKm2 ?? 250000) / 10000) * 0.45));
  const out: Array<[number, number]> = [];
  for (let i = 0; i < dotCount; i++) {
    const angle = seededUnit(iso3, i * 2 + 1) * Math.PI * 2;
    const dist = Math.sqrt(seededUnit(iso3, i * 2 + 2)) * spreadDeg;
    const lon = Math.max(-178, Math.min(178, centroidLon + Math.cos(angle) * dist * 1.15));
    const lat = Math.max(-75, Math.min(78, centroidLat + Math.sin(angle) * dist * 0.72));
    out.push([lon, lat]);
  }
  return out;
}

/** Compute cartogram scale factor relative to median value */
export function computeCartogramScaleFactor(
  value: number | null,
  medianValue: number
): number {
  if (value === null || !Number.isFinite(value) || value <= 0 || medianValue <= 0) {
    return 0.55;
  }
  const ratio = value / medianValue;
  return Math.max(0.45, Math.min(2.15, Math.pow(ratio, 0.34)));
}
