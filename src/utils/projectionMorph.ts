import {
  geoArea,
  geoNaturalEarth1Raw,
  geoOrthographicRaw,
  geoProjection,
  type GeoProjection,
  type GeoRawProjection,
} from 'd3-geo';
import type { Feature, Geometry, Position } from 'geojson';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;

/**
 * Duration in milliseconds for the 2D <-> 3D folding/flattening animation.
 */
export const PROJECTION_MORPH_DURATION_MS = 860;

export interface MorphEndpoint2D {
  centerLonLat: [number, number];
  baseScale: number;
  baseTranslate: [number, number];
  pan2d: { x: number; y: number };
  zoom2d: number;
  viewportWidth: number;
  viewportHeight: number;
}

export interface MorphEndpoint3D {
  rotation3d: [number, number, number];
  zoom3d: number;
  baseRadius: number;
  translate: [number, number];
}

export interface MorphFrameParams {
  /** Normalized raw progress t in [0, 1] (0 = flat 2D, 1 = 3D ball). */
  rawT: number;
  /** Eased geometric morph progress w in [0, 1]. */
  morphWeight: number;
  /** Projection scale in pixels. */
  scale: number;
  /** Projection translate [x, y] in pixels. */
  translate: [number, number];
  /** Projection Euler rotation [lambda, phi, gamma] in degrees. */
  rotate: [number, number, number];
  /** Horizon clip angle in degrees (null when fully flat at t = 0). */
  clipAngleDeg: number | null;
  /** 0..1 spherical shading/curvature intensity. */
  sphereShading: number;
  /** 0..1 atmospheric Fresnel rim glow intensity. */
  atmosphereAlpha: number;
  /** 0..1 WebGL 3D globe cross-fade reveal near end of fold. */
  threeRevealAlpha: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * C2-continuous quintic S-curve (Ken Perlin smootherstep) tuned for physical folding/flattening:
 * zero velocity AND zero acceleration jerk at both 2D and 3D endpoints for one continuous motion.
 */
export function easeFoldProgress(t: number): number {
  const c = clamp01(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/**
 * Shortest signed angular delta in degrees within [-180, 180].
 */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  const raw = ((toDeg - fromDeg + 540) % 360) - 180;
  return raw === -180 ? 180 : raw;
}

/**
 * Analytical horizon clip angle (in degrees) for the blended
 * (1 - w) * NaturalEarth1 + w * Orthographic raw projection.
 *
 * Ensures back-facing polygons tuck cleanly behind the curling limb as the map
 * folds into a sphere (never folding back over the front face) and equals 90 deg at w = 1.
 */
export function computeFoldClipAngleDeg(morphWeight: number): number | null {
  const w = clamp01(morphWeight);
  if (w <= 0.001) return null;
  if (w >= 0.999) return 90;

  // NaturalEarth1 equatorial dX/dLambda ≈ 0.8707; Orthographic dX/dLambda = cos(lambda).
  // The limb forms where (1 - w) * 0.8707 + w * cos(lambda) = 0.
  const cosLimb = (-0.8707 * (1 - w)) / w;
  if (cosLimb <= -0.999) {
    return null;
  }
  const exactDeg = Math.acos(Math.max(-0.999, Math.min(0, cosLimb))) * RAD_TO_DEG;
  return Math.max(90, Math.min(177.5, exactDeg));
}

function ringAngularSpan(ring: Position[]): number {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const lon = ring[i][0];
    const lat = ring[i][1];
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return Math.max(maxLon - minLon, maxLat - minLat);
}

function simplifyLinearRing(ring: Position[], minDegStep: number): Position[] {
  const n = ring.length;
  if (n <= 12 || minDegStep <= 0) return ring;

  const out: Position[] = [ring[0]];
  let lastLon = ring[0][0];
  let lastLat = ring[0][1];

  for (let i = 1; i < n - 1; i++) {
    const pt = ring[i];
    const dLon = Math.abs(pt[0] - lastLon);
    const dLat = Math.abs(pt[1] - lastLat);
    // Always preserve antimeridian crossings or vertices separated by at least minDegStep
    if (dLon > 180 || dLon >= minDegStep || dLat >= minDegStep) {
      out.push(pt);
      lastLon = pt[0];
      lastLat = pt[1];
    }
  }

  const first = ring[0];
  const lastOut = out[out.length - 1];
  if (lastOut[0] !== first[0] || lastOut[1] !== first[1]) {
    out.push(first);
  }

  if (out.length < 4) {
    return ring;
  }

  // Spherical winding & area guard:
  // If decimation inverted ring orientation (exterior <-> hole flip, which makes d3-geo
  // fill the entire Earth sphere!), or distorted area drastically, keep the original ring.
  const origArea = geoArea({ type: 'Polygon', coordinates: [ring] });
  const newArea = geoArea({ type: 'Polygon', coordinates: [out] });
  if (!Number.isFinite(origArea) || !Number.isFinite(newArea)) {
    return ring;
  }
  const origIsExterior = origArea < TWO_PI;
  const newIsExterior = newArea < TWO_PI;
  if (origIsExterior !== newIsExterior) {
    return ring;
  }
  const effOrig = origIsExterior ? origArea : Math.max(0, 4 * Math.PI - origArea);
  const effNew = newIsExterior ? newArea : Math.max(0, 4 * Math.PI - newArea);
  if (Math.abs(effNew - effOrig) > Math.max(0.05, effOrig * 0.55)) {
    return ring;
  }

  return out;
}

/**
 * Lightweight, winding-safe GeoJSON ring decimation tailored for the 2D <-> 3D morph.
 * Verifies spherical area on every decimated ring so zero polygons can ever invert
 * and flood the canvas, while reducing 50m world polygons (~100k vertices) for locked 60fps.
 */
export function simplifyFeatureForMorph<P>(
  feature: Feature<Geometry, P>,
  minDegStep = 0.85
): Feature<Geometry, P> {
  const geom = feature.geometry;
  if (!geom || minDegStep <= 0) return feature;

  if (geom.type === 'Polygon') {
    const coords = geom.coordinates.map((ring) => simplifyLinearRing(ring, minDegStep));
    const candidate: Feature<Geometry, P> = {
      ...feature,
      geometry: {
        ...geom,
        coordinates: coords,
      },
    };
    return geoArea(candidate.geometry) < TWO_PI ? candidate : feature;
  }

  if (geom.type === 'MultiPolygon') {
    // Inside large multi-island countries, drop sub-0.45 deg micro-islets during the 960ms morph
    // while keeping every standalone small island nation completely intact.
    const spans = geom.coordinates.map((poly) =>
      poly[0] ? ringAngularSpan(poly[0]) : 0
    );
    const hasMajorBody = spans.some((s) => s >= 1.2);
    const keptPolys =
      hasMajorBody && geom.coordinates.length > 3
        ? geom.coordinates.filter((_, idx) => spans[idx] >= 0.45)
        : geom.coordinates;
    const sourcePolys = keptPolys.length > 0 ? keptPolys : geom.coordinates;

    const coords = sourcePolys.map((poly) =>
      poly.map((ring) => simplifyLinearRing(ring, minDegStep))
    );
    const candidate: Feature<Geometry, P> = {
      ...feature,
      geometry: {
        ...geom,
        coordinates: coords,
      },
    };
    return geoArea(candidate.geometry) < TWO_PI ? candidate : feature;
  }

  return feature;
}

/**
 * Computes the exact effective scale and translate for the 2D NaturalEarth1 endpoint
 * with pan2d, zoom2d, and centerLonLat baked in (at rotate = [0, 0, 0]).
 *
 * This guarantees sub-pixel continuity with AtlasMap's 2D SVG transform at t = 0.
 */
export function computeEffective2DEndpoint(ep: MorphEndpoint2D): {
  scale: number;
  translate: [number, number];
} {
  const cx = ep.viewportWidth * 0.5;
  const cy = ep.viewportHeight * 0.5;
  const zoom = Math.max(0.1, ep.zoom2d);
  const scale = ep.baseScale * zoom;

  const [cLon, cLat] = ep.centerLonLat;
  const rawCenter = geoNaturalEarth1Raw(cLon * DEG_TO_RAD, cLat * DEG_TO_RAD);
  const x0 = rawCenter && Number.isFinite(rawCenter[0]) ? rawCenter[0] : 0;
  const y0 = rawCenter && Number.isFinite(rawCenter[1]) ? rawCenter[1] : 0;

  const tx = cx + ep.pan2d.x + (ep.baseTranslate[0] - cx) * zoom - scale * x0;
  const ty = cy + ep.pan2d.y + (ep.baseTranslate[1] - cy) * zoom + scale * y0;

  return { scale, translate: [tx, ty] };
}

/**
 * Computes all interpolated geometric & lighting parameters for a single morph frame.
 * t = 0 -> exact 2D flat atlas; t = 1 -> exact 3D orthographic globe.
 */
export function computeMorphFrameParams(
  rawT: number,
  endpoint2d: MorphEndpoint2D,
  endpoint3d: MorphEndpoint3D
): MorphFrameParams {
  const t = clamp01(rawT);
  const w = easeFoldProgress(t);

  const eff2d = computeEffective2DEndpoint(endpoint2d);
  const scale2d = Math.max(1, eff2d.scale);
  const scale3d = Math.max(1, endpoint3d.baseRadius * Math.max(0.1, endpoint3d.zoom3d));

  // Geometric (log-linear) scale interpolation feels optically smooth across large zoom deltas
  const scale = scale2d * Math.pow(scale3d / scale2d, w);

  const translate: [number, number] = [
    eff2d.translate[0] + (endpoint3d.translate[0] - eff2d.translate[0]) * w,
    eff2d.translate[1] + (endpoint3d.translate[1] - eff2d.translate[1]) * w,
  ];

  // Shortest-arc rotation from flat map prime meridian [0, 0, 0] to 3D globe Euler rotation
  const targetLam = endpoint3d.rotation3d[0];
  const targetPhi = endpoint3d.rotation3d[1];
  const targetGamma = endpoint3d.rotation3d[2] ?? 0;

  const dLam = shortestAngleDeltaDeg(0, targetLam);
  const rotate: [number, number, number] = [
    dLam * w,
    targetPhi * w,
    targetGamma * w,
  ];

  const clipAngleDeg = computeFoldClipAngleDeg(w);
  const sphereShading = smoothstep(0.08, 0.92, w);
  const atmosphereAlpha = smoothstep(0.18, 0.95, w);
  // Keep static 3D WebGL globe hidden until the morphing surface has converged (>91%)
  // so there is zero double-image ghosting in either direction.
  const threeRevealAlpha = smoothstep(0.91, 0.995, w);

  return {
    rawT: t,
    morphWeight: w,
    scale,
    translate,
    rotate,
    clipAngleDeg,
    sphereShading,
    atmosphereAlpha,
    threeRevealAlpha,
  };
}

/**
 * Evaluates a geographic vertex (lonDeg, latDeg) along the continuous 3D folding path
 * matching the WebGL GPU morph vertex shader.
 * At rawT = 0 -> exact 2D NaturalEarth1 screen position (z = 0).
 * At rawT = 1 -> exact 3D Orthographic sphere position (z = depth toward viewer).
 */
export function evaluateContinuousSurfacePoint3D(
  lonDeg: number,
  latDeg: number,
  rawT: number,
  endpoint2d: MorphEndpoint2D,
  endpoint3d: MorphEndpoint3D
): [number, number, number] {
  const w = easeFoldProgress(rawT);
  const eff2d = computeEffective2DEndpoint(endpoint2d);
  const lam = lonDeg * DEG_TO_RAD;
  const phi = latDeg * DEG_TO_RAD;

  // 1. Exact NaturalEarth1 2D position
  const p2 = geoNaturalEarth1Raw(lam, phi);
  const x2d = eff2d.translate[0] + p2[0] * eff2d.scale;
  const y2d = eff2d.translate[1] - p2[1] * eff2d.scale;

  // 2. Exact rotated 3D Orthographic sphere position matching d3-geo Euler [lambda, phi, gamma]
  const rLam = (endpoint3d.rotation3d[0] ?? 0) * DEG_TO_RAD;
  const rPhi = (endpoint3d.rotation3d[1] ?? 0) * DEG_TO_RAD;
  const rGam = (endpoint3d.rotation3d[2] ?? 0) * DEG_TO_RAD;

  const lamRot = lam + rLam;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const x0 = cosPhi * Math.sin(lamRot);
  const y0 = sinPhi;
  const z0 = cosPhi * Math.cos(lamRot);

  // Rotate around X axis by -rPhi (tilts latitude rPhi toward camera)
  const cosP = Math.cos(rPhi);
  const sinP = Math.sin(rPhi);
  const y1 = y0 * cosP + z0 * sinP;
  const z1 = -y0 * sinP + z0 * cosP;
  const x1 = x0;

  // Rotate around Z axis by rGam
  const cosG = Math.cos(rGam);
  const sinG = Math.sin(rGam);
  const sx = x1 * cosG - y1 * sinG;
  const sy = x1 * sinG + y1 * cosG;
  const sz = z1;

  const r3d = Math.max(1, endpoint3d.baseRadius * Math.max(0.1, endpoint3d.zoom3d));
  const x3d = endpoint3d.translate[0] + sx * r3d;
  const y3d = endpoint3d.translate[1] - sy * r3d;
  const z3d = sz * r3d;

  // 3. Continuous 3D physical fold with gentle front-dome bow so front hemisphere stays cleanly in front
  const domeLift = Math.sin(Math.PI * w) * r3d * 0.22 * sz;
  const x = x2d + (x3d - x2d) * w;
  const y = y2d + (y3d - y2d) * w;
  const z = z3d * w + domeLift;

  return [x, y, z];
}

/**
 * Creates a raw D3 projection that smoothly blends Natural Earth 1 (w = 0)
 * into Orthographic 3D sphere (w = 1).
 */
export function createBlendedRawProjection(morphWeight: number): GeoRawProjection {
  const w = clamp01(morphWeight);
  if (w <= 0.0005) return geoNaturalEarth1Raw;
  if (w >= 0.9995) return geoOrthographicRaw;

  const invW = 1 - w;
  return (lambda: number, phi: number): [number, number] => {
    const p0 = geoNaturalEarth1Raw(lambda, phi);
    const p1 = geoOrthographicRaw(lambda, phi);
    return [
      invW * p0[0] + w * p1[0],
      invW * p0[1] + w * p1[1],
    ];
  };
}

/**
 * Builds the exact smooth, convex, monotonic screen-space outer silhouette of the
 * folding/flattening planet from the Natural Earth 1 oval (w = 0) to the circular
 * Orthographic ball (w = 1).
 *
 * Unlike `geoPath(proj)({ type: 'Sphere' })`, this analytical boundary never suffers
 * from antipode clip-ring pinching at intermediate clip angles.
 */
export function buildMorphSilhouettePoints(
  params: MorphFrameParams,
  sideSegments = 36,
  capSegments = 16
): Array<[number, number]> {
  const w = clamp01(params.morphWeight);
  const raw = createBlendedRawProjection(w);
  const limbRad =
    params.clipAngleDeg !== null
      ? Math.min(Math.PI, Math.max(Math.PI * 0.5, params.clipAngleDeg * DEG_TO_RAD))
      : Math.PI;

  const [tx, ty] = params.translate;
  const s = params.scale;
  const pts: Array<[number, number]> = [];

  const pushRaw = (lam: number, phi: number) => {
    const p = raw(lam, phi);
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
    pts.push([tx + p[0] * s, ty - p[1] * s]);
  };

  // 1. Right curling limb: phi from -pi/2 -> +pi/2 at lambda = +limbRad
  for (let i = 0; i <= sideSegments; i++) {
    const phi = -Math.PI * 0.5 + (i / sideSegments) * Math.PI;
    pushRaw(limbRad, phi);
  }

  // 2. North polar cap: lambda from +limbRad -> -limbRad at phi = +pi/2
  // Smoothly collapses to a single point as w -> 1
  if (w < 0.995) {
    for (let i = 1; i < capSegments; i++) {
      const lam = limbRad - (i / capSegments) * (limbRad * 2);
      pushRaw(lam, Math.PI * 0.5);
    }
  }

  // 3. Left curling limb: phi from +pi/2 -> -pi/2 at lambda = -limbRad
  for (let i = 0; i <= sideSegments; i++) {
    const phi = Math.PI * 0.5 - (i / sideSegments) * Math.PI;
    pushRaw(-limbRad, phi);
  }

  // 4. South polar cap: lambda from -limbRad -> +limbRad at phi = -pi/2
  if (w < 0.995) {
    for (let i = 1; i < capSegments; i++) {
      const lam = -limbRad + (i / capSegments) * (limbRad * 2);
      pushRaw(lam, -Math.PI * 0.5);
    }
  }

  return pts;
}

/**
 * Computes the screen-space polygon area (shoelace formula) of a silhouette ring.
 */
export function computePolygonScreenArea(points: Array<[number, number]>): number {
  const n = points.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Builds a complete, ready-to-render D3 GeoProjection for any morph frame.
 */
export function buildMorphProjection(params: MorphFrameParams): GeoProjection {
  const raw = createBlendedRawProjection(params.morphWeight);
  const proj = geoProjection(raw)
    .scale(params.scale)
    .translate(params.translate)
    .rotate(params.rotate)
    .precision(4);

  if (params.clipAngleDeg !== null) {
    proj.clipAngle(params.clipAngleDeg);
  } else {
    proj.clipAngle(null);
  }
  return proj;
}
