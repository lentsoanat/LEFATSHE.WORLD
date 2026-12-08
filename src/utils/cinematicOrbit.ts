import { CONTINENT_BY_ID, getRegionLabel, isContinentId } from '../data/continents';
import type { CountryMetadata, RegionFocus, SubregionFilter } from '../types/atlas';
import { matchesRegionFocus } from './atlasMath';

export type OrbitScope = 'country' | 'subregion' | 'region' | 'global';

export interface OrbitAnchor {
  coordinates: [number, number]; // [lon, lat]
  label: string;
  scope: OrbitScope;
}

export interface Orbit3DFrame {
  rotation: [number, number, number]; // [lambda, phi, gamma] (gamma kept 0 for exact Three.js/D3 lock)
  zoom: number;
}

export interface Orbit2DFrame {
  pan: { x: number; y: number };
  zoom: number;
}

export const DEFAULT_GLOBAL_ORBIT_CENTER: [number, number] = [12, 12];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Normalizes an angle delta to [-180, 180] degrees for shortest-arc rotation.
 */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

/**
 * Exponentially damps a scalar value toward a target cleanly across variable frame times.
 */
export function dampScalar(current: number, target: number, lambda: number, dtSec: number): number {
  const safeDt = clamp(dtSec, 0, 0.1);
  const alpha = 1 - Math.exp(-lambda * safeDt);
  return current + (target - current) * alpha;
}

/**
 * Exponentially damps a longitude/heading angle toward a target along the shortest arc.
 */
export function dampAngleDeg(currentDeg: number, targetDeg: number, lambda: number, dtSec: number): number {
  const safeDt = clamp(dtSec, 0, 0.1);
  const alpha = 1 - Math.exp(-lambda * safeDt);
  return currentDeg + shortestAngleDeltaDeg(currentDeg, targetDeg) * alpha;
}

/**
 * Computes circular mean longitude and arithmetic mean latitude for a list of [lon, lat] coordinates
 * so antimeridian-spanning regions (like Oceania) average cleanly without wrapping to 0°.
 */
export function computeSphericalMeanCoordinates(
  coords: Array<[number, number]>
): [number, number] | null {
  if (coords.length === 0) return null;
  let sinLonSum = 0;
  let cosLonSum = 0;
  let latSum = 0;
  let valid = 0;

  for (const [lon, lat] of coords) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const rad = (lon * Math.PI) / 180;
    sinLonSum += Math.sin(rad);
    cosLonSum += Math.cos(rad);
    latSum += lat;
    valid += 1;
  }

  if (valid === 0) return null;
  const meanLon = (Math.atan2(sinLonSum / valid, cosLonSum / valid) * 180) / Math.PI;
  const meanLat = clamp(latSum / valid, -75, 75);
  return [Number(meanLon.toFixed(3)), Number(meanLat.toFixed(3))];
}

/**
 * Resolves the focal anchor for Cinematic Fly-Over mode with strict priority:
 * 1. Currently selected country (its centroid/pin coordinates)
 * 2. Active continent subregion mean centroid (when subregion !== 'All')
 * 3. Active continent center
 * 4. Global atlas focal center
 */
export function resolveOrbitAnchor(params: {
  selectedIso3: string | null;
  selectedCoords: [number, number] | null;
  countriesByIso3: Record<string, CountryMetadata>;
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  centroidByCcn3?: Record<string, [number, number]>;
}): OrbitAnchor {
  const {
    selectedIso3,
    selectedCoords,
    countriesByIso3,
    regionFocus,
    subregion,
    centroidByCcn3 = {},
  } = params;

  if (selectedIso3) {
    const country = countriesByIso3[selectedIso3];
    const coords =
      selectedCoords ??
      (country?.ccn3 ? centroidByCcn3[country.ccn3] : undefined) ??
      (country?.latlng && country.latlng.length === 2
        ? ([country.latlng[1], country.latlng[0]] as [number, number])
        : null);

    if (country && coords && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
      return {
        coordinates: [coords[0], clamp(coords[1], -75, 75)],
        label: country.name,
        scope: 'country',
      };
    }
  }

  if (isContinentId(regionFocus)) {
    const meta = CONTINENT_BY_ID[regionFocus];
    if (subregion !== 'All') {
      const subCoords: Array<[number, number]> = [];
      for (const country of Object.values(countriesByIso3)) {
        if (!matchesRegionFocus(country, regionFocus, subregion)) continue;
        const c =
          (country.ccn3 ? centroidByCcn3[country.ccn3] : undefined) ??
          (country.latlng && country.latlng.length === 2
            ? ([country.latlng[1], country.latlng[0]] as [number, number])
            : null);
        if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          subCoords.push(c);
        }
      }
      const mean = computeSphericalMeanCoordinates(subCoords);
      return {
        coordinates: mean ?? meta.center2d,
        label: subregion,
        scope: 'subregion',
      };
    }

    return {
      coordinates: meta.center2d,
      label: meta.label,
      scope: 'region',
    };
  }

  return {
    coordinates: DEFAULT_GLOBAL_ORBIT_CENTER,
    label: getRegionLabel('global'),
    scope: 'global',
  };
}

/**
 * Computes the target 3D orthographic camera pose [lambda, phi, 0] and zoom for a cinematic
 * fly-over orbit around the anchor coordinate.
 *
 * The camera sweeps slowly along a smooth elliptical orbital path around the focal point so
 * the selected country's 3D extruded relief (or focused region) remains prominently framed
 * while inspected from changing orbital azimuths and elevations.
 */
export function computeOrbit3DFrame(params: {
  anchor: [number, number];
  elapsedSec: number;
  scope: OrbitScope;
  regionFocus: RegionFocus;
  preferredZoom?: number;
  tightOrbit?: boolean;
}): Orbit3DFrame {
  const { anchor, elapsedSec, scope, regionFocus, preferredZoom, tightOrbit = false } = params;
  const [anchorLon, anchorLat] = anchor;
  const continentZoom = isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus].zoom3d : 0.96;

  const config =
    scope === 'country'
      ? {
          angularSpeed: 0.34, // ~18.5s full elliptical orbit around country
          lonRadiusDeg: tightOrbit ? 4.8 : 11.5,
          latRadiusDeg: tightOrbit ? 3.2 : 7.2,
          defaultZoom: Math.max(1.75, continentZoom + 0.45),
          zoomPulse: tightOrbit ? 0.08 : 0.13,
          zoomFreq: 0.5,
        }
      : scope === 'subregion'
        ? {
            angularSpeed: 0.28,
            lonRadiusDeg: 17.0,
            latRadiusDeg: 10.0,
            defaultZoom: Math.max(1.38, continentZoom + 0.18),
            zoomPulse: 0.1,
            zoomFreq: 0.5,
          }
        : scope === 'region'
          ? {
              angularSpeed: 0.24,
              lonRadiusDeg: 21.0,
              latRadiusDeg: 11.5,
              defaultZoom: Math.max(1.06, continentZoom),
              zoomPulse: 0.08,
              zoomFreq: 0.5,
            }
          : {
              // Global scope: majestic continuous planetary fly-over with gentle latitudinal wave
              angularSpeed: 0.18,
              lonRadiusDeg: 0,
              latRadiusDeg: 16.0,
              defaultZoom: 0.98,
              zoomPulse: 0.06,
              zoomFreq: 0.5,
            };

  const theta = elapsedSec * config.angularSpeed;

  let targetLon: number;
  let targetLat: number;

  if (scope === 'global') {
    targetLon = anchorLon + elapsedSec * 9.5;
    targetLat = clamp(anchorLat + Math.sin(theta) * config.latRadiusDeg, -66, 66);
  } else {
    targetLon = anchorLon + Math.sin(theta) * config.lonRadiusDeg;
    targetLat = clamp(anchorLat + Math.cos(theta) * config.latRadiusDeg, -70, 70);
  }

  const baseZoom =
    preferredZoom !== undefined && Number.isFinite(preferredZoom)
      ? clamp(preferredZoom, 0.85, 3.3)
      : config.defaultZoom;

  const targetZoom = clamp(
    baseZoom + Math.sin(theta * config.zoomFreq) * config.zoomPulse,
    0.75,
    3.6
  );

  // Keep gamma = 0 so Three.js XYZ Euler globe stays locked 1:1 with D3 orthographic borders
  return {
    rotation: [-targetLon, -targetLat, 0],
    zoom: targetZoom,
  };
}

/**
 * Computes the target 2D pan & zoom for a smooth cinematic aerial fly-over around the
 * projected anchor point in 2D map mode.
 */
export function computeOrbit2DFrame(params: {
  anchorScreen: [number, number];
  viewportWidth: number;
  viewportHeight: number;
  elapsedSec: number;
  scope: OrbitScope;
  regionFocus: RegionFocus;
  targetCenterX?: number;
  targetCenterY?: number;
  preferredZoom?: number;
  tightOrbit?: boolean;
}): Orbit2DFrame {
  const {
    anchorScreen,
    viewportWidth,
    viewportHeight,
    elapsedSec,
    scope,
    regionFocus,
    targetCenterX,
    targetCenterY,
    preferredZoom,
    tightOrbit = false,
  } = params;
  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const focusCx =
    targetCenterX !== undefined && Number.isFinite(targetCenterX) ? targetCenterX : cx;
  const focusCy =
    targetCenterY !== undefined && Number.isFinite(targetCenterY) ? targetCenterY : cy;
  const isContinent = isContinentId(regionFocus);
  const minDim = Math.min(viewportWidth, viewportHeight);

  const config =
    scope === 'country'
      ? {
          angularSpeed: 0.36,
          baseZoom: isContinent ? 1.95 : 2.55,
          zoomPulse: tightOrbit ? 0.08 : 0.14,
          radiusX: tightOrbit ? Math.min(22, minDim * 0.026) : Math.min(54, minDim * 0.064),
          radiusY: tightOrbit ? Math.min(16, minDim * 0.02) : Math.min(34, minDim * 0.042),
        }
      : scope === 'subregion'
        ? {
            angularSpeed: 0.3,
            baseZoom: 1.48,
            zoomPulse: 0.1,
            radiusX: Math.min(52, minDim * 0.06),
            radiusY: Math.min(32, minDim * 0.038),
          }
        : scope === 'region'
          ? {
              angularSpeed: 0.25,
              baseZoom: 1.24,
              zoomPulse: 0.08,
              radiusX: Math.min(48, minDim * 0.056),
              radiusY: Math.min(28, minDim * 0.034),
            }
          : {
              angularSpeed: 0.22,
              baseZoom: 1.18,
              zoomPulse: 0.07,
              radiusX: Math.min(68, minDim * 0.08),
              radiusY: Math.min(34, minDim * 0.04),
            };

  const theta = elapsedSec * config.angularSpeed;
  const baseZ =
    preferredZoom !== undefined && Number.isFinite(preferredZoom)
      ? clamp(preferredZoom, 0.9, 4.8)
      : config.baseZoom;
  const zoom = clamp(baseZ + Math.sin(theta * 0.5) * config.zoomPulse, 0.85, 5.5);

  // Orbit the framing center in a gentle ellipse around the safe corridor center
  const desiredScreenX = focusCx + Math.sin(theta) * config.radiusX;
  const desiredScreenY = focusCy + Math.cos(theta) * config.radiusY;

  const panX = desiredScreenX - (cx + (anchorScreen[0] - cx) * zoom);
  const panY = desiredScreenY - (cy + (anchorScreen[1] - cy) * zoom);

  return {
    pan: { x: panX, y: panY },
    zoom,
  };
}
