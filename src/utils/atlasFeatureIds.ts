import { normalizeNumericId } from './atlasMath.ts';

export interface AtlasFeatureIdentity {
  /** Feature id stored on the GeoJSON feature. Primary countries keep their ISO numeric code. */
  id: string;
  /**
   * When set, the polygon is a dependent territory. It should be colored and clicked as this
   * country, but it must not replace that country's centroid or extruded shape.
   */
  selectCcn3?: string;
}

/**
 * world-atlas 50m leaves a few polygons without ISO ids, and it reuses Australia's numeric id
 * (036) for Ashmore and Cartier Islands. Later polygons were overwriting Australia's centroid,
 * so selecting Australia flew the camera to a speck in the Timor Sea.
 */
const DEPENDENT_TERRITORIES: Record<string, { id: string; selectCcn3: string }> = {
  'Ashmore and Cartier Is.': { id: '901', selectCcn3: '036' },
  Somaliland: { id: '902', selectCcn3: '706' },
  'N. Cyprus': { id: '903', selectCcn3: '196' },
  'Indian Ocean Ter.': { id: '904', selectCcn3: '086' },
};

export function resolveAtlasFeatureIdentity(
  name: string | undefined,
  rawId: string | number | null | undefined
): AtlasFeatureIdentity {
  if (name === 'Kosovo') {
    return { id: '383' };
  }
  const dependent = name ? DEPENDENT_TERRITORIES[name] : undefined;
  if (dependent) return dependent;
  return { id: normalizeNumericId(rawId) };
}

export function featureCountryCcn3(feature: {
  id?: string | number | null;
  properties?: { selectCcn3?: string } | null;
}): string {
  const alias = feature.properties?.selectCcn3;
  if (alias && /^\d{3}$/.test(alias)) return alias;
  return normalizeNumericId(feature.id);
}

export function isPrimaryAtlasFeature(feature: {
  properties?: { selectCcn3?: string } | null;
}): boolean {
  return !feature.properties?.selectCcn3;
}
