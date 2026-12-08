import { geoCentroid, geoDistance } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Total duration (ms) for the organic planetary genesis & evolution into the live 3D Earth.
 */
export const PLANET_ASSEMBLY_DURATION_MS = 3200;

export interface AssemblyFeatureSpec<P = unknown> {
  index: number;
  feature: Feature<Geometry, P>;
  centroid: [number, number];
  /** Normalized start time in [0.05, 0.54] when this country begins gliding toward Earth. */
  startT: number;
  /** Normalized end time in [0.33, 0.84] when this country softly settles onto Earth. */
  endT: number;
  /** Deterministic launch azimuth twist (radians) for a smooth curved orbital arc. */
  swirlAngle: number;
  /** Deterministic orbital launch distance multiplier (fraction of globe radius). */
  launchDistFactor: number;
  /** True when the country lies on the initially facing hemisphere. */
  frontFacing: boolean;
}

export interface CountryAssemblyFrame {
  /** Whether the country should be drawn at this global progress. */
  visible: boolean;
  /** True once fully settled into its rightful place on Earth. */
  locked: boolean;
  /** Normalized individual arrival progress u in [0, 1]. */
  localProgress: number;
  /** Screen-space offset [dx, dy] from its final rightful position on the globe. */
  offsetX: number;
  offsetY: number;
  /** Smooth C² scale multiplier around its centroid (rises organically from ~0.78 -> 1.0). */
  scale: number;
  /** Gentle rotation angle in radians as the landmass aligns smoothly into place. */
  tiltRad: number;
  /** Smooth fade-in opacity multiplier in [0, 1]. */
  alpha: number;
  /** Soft luminous crust-integration rim glow intensity in [0, 1] around touchdown. */
  lockFlash: number;
  /** Expanding touchdown ripple progress in [0, 1] right after landing (0 when inactive). */
  touchdownRipple: number;
}

export interface PlanetEvolutionStage {
  /** Primordial ocean sphere breathing scale in [0.95, 1.0]. */
  sphereScale: number;
  /** Opacity of the bare primordial blue ocean sphere as it dissolves into the living 3D Earth. */
  oceanSphereAlpha: number;
  /** Opacity of the WebGL 3D Earth underlay as it evolves into full planetary detail. */
  threeRevealAlpha: number;
  /** Opacity of the final interactive SVG choropleth & border overlay during final handoff. */
  svgHandoffAlpha: number;
  /** Overall assembly canvas fade during the seamless end handoff [1 -> 0]. */
  canvasAlpha: number;
  /** Atmospheric evolution bloom pulse peaking gently as the living planet awakens. */
  atmosphereBloom: number;
  /** Radial evolution wave radius factor in [0, 1.35] sweeping from sunlit center to limb. */
  evolutionWaveRadius: number;
}

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * C² continuous quintic smootherstep (zero velocity and zero acceleration at both endpoints).
 */
export function smootherStep(u: number): number {
  const t = clamp01(u);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function deterministicHash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Silky C² orbital glide easing: gentle zero-jerk launch from orbit, fluid gravitational
 * acceleration, and a cushioned asymptotic settle onto the planet's surface with zero snap.
 */
export function easeMagneticSnap(u: number): number {
  const t = clamp01(u);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const s = smootherStep(t);
  // Subtle gravitational curve while preserving C² zero-velocity endpoints
  return clamp01(1 - Math.pow(1 - s, 1.45));
}

/**
 * Builds a deterministic overlapping arrival schedule for every country feature.
 * Front-hemisphere countries sweep smoothly across the ocean sphere in a continuous organic wave,
 * leaving generous time at the end for the planet to evolve seamlessly into the full 3D Earth.
 */
export function buildPlanetAssemblyPlan<P>(
  features: Array<Feature<Geometry, P>>,
  focalLonLat: [number, number] = [19, 1.5]
): AssemblyFeatureSpec<P>[] {
  if (features.length === 0) return [];

  const focalRad: [number, number] = [focalLonLat[0], focalLonLat[1]];

  const items = features.map((feature, index) => {
    const rawCentroid = geoCentroid(feature.geometry);
    const centroid: [number, number] =
      rawCentroid && Number.isFinite(rawCentroid[0]) && Number.isFinite(rawCentroid[1])
        ? [rawCentroid[0], rawCentroid[1]]
        : [0, 0];

    const angDist = geoDistance(centroid, focalRad); // [0, π]
    const dLon = ((centroid[0] - focalLonLat[0] + 540) % 360) - 180;
    const dLat = centroid[1] - focalLonLat[1];
    const azimuth = Math.atan2(dLat, dLon); // [-π, π]
    const frontFacing = angDist <= Math.PI * 0.56;

    // Smooth spiral outward from focal center so neighboring landmasses coalesce together organically
    const spiralScore = frontFacing
      ? angDist * 1.18 + ((azimuth + Math.PI) / (Math.PI * 2)) * 0.34
      : 2.25 + angDist * 0.55;

    return {
      index,
      feature,
      centroid,
      frontFacing,
      spiralScore,
    };
  });

  items.sort((a, b) => a.spiralScore - b.spiralScore || a.index - b.index);

  const count = items.length;
  const minStart = 0.05;
  const maxStart = 0.52;
  const pieceFlightSpan = 0.28;

  return items.map((item, rank) => {
    const frac = count <= 1 ? 0 : rank / (count - 1);
    const startT = minStart + Math.pow(frac, 0.94) * (maxStart - minStart);
    const endT = Math.min(0.84, startT + pieceFlightSpan);
    const h1 = deterministicHash01(item.index + 17);
    const h2 = deterministicHash01(item.index * 3 + 53);

    return {
      index: item.index,
      feature: item.feature,
      centroid: item.centroid,
      startT,
      endT,
      swirlAngle: (h1 - 0.5) * 0.44, // +/- ~12.6 deg graceful curved orbital glide
      launchDistFactor: 0.28 + h2 * 0.26, // compact, smooth approach without jarring edge jumps
      frontFacing: item.frontFacing,
    };
  });
}

/**
 * Evaluates the smooth orbital-glide transform for a single country at normalized
 * planetary evolution progress globalProgress in [0, 1].
 */
export function evaluateCountryAssemblyFrame(params: {
  spec: Pick<AssemblyFeatureSpec, 'startT' | 'endT' | 'swirlAngle' | 'launchDistFactor'>;
  globalProgress: number;
  centroidScreen: [number, number];
  globeCenter: [number, number];
  globeRadius: number;
}): CountryAssemblyFrame {
  const { spec, globalProgress, centroidScreen, globeCenter, globeRadius } = params;
  const g = clamp01(globalProgress);

  if (g < spec.startT) {
    return {
      visible: false,
      locked: false,
      localProgress: 0,
      offsetX: 0,
      offsetY: 0,
      scale: 0.78,
      tiltRad: 0,
      alpha: 0,
      lockFlash: 0,
      touchdownRipple: 0,
    };
  }

  const span = Math.max(0.02, spec.endT - spec.startT);
  const u = clamp01((g - spec.startT) / span);

  if (u >= 1) {
    // Smooth cosine decay after touchdown so crust illumination and ocean ripple dissolve naturally
    const sinceLock = g - spec.endT;
    const glowSpan = 0.13;
    const glowNorm = clamp01(sinceLock / glowSpan);
    const lockFlash = sinceLock >= 0 && sinceLock < glowSpan
      ? 0.5 * (1 + Math.cos(glowNorm * Math.PI))
      : 0;
    const rippleSpan = 0.16;
    const touchdownRipple =
      sinceLock >= 0 && sinceLock < rippleSpan ? smootherStep(sinceLock / rippleSpan) : 0;

    return {
      visible: true,
      locked: true,
      localProgress: 1,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      tiltRad: 0,
      alpha: 1,
      lockFlash,
      touchdownRipple,
    };
  }

  const eased = easeMagneticSnap(u);
  const remain = 1 - eased;

  // Radial outward vector from planet center through the country's rightful spot
  let vx = centroidScreen[0] - globeCenter[0];
  let vy = centroidScreen[1] - globeCenter[1];
  const len = Math.hypot(vx, vy);
  if (len < 1) {
    vx = Math.cos(spec.swirlAngle * 6);
    vy = Math.sin(spec.swirlAngle * 6);
  } else {
    vx /= len;
    vy /= len;
  }

  // Smooth curved orbital glide: tangent arc bows gently mid-flight and settles tangent-free at u=1
  const twist = spec.swirlAngle * remain * remain;
  const cosT = Math.cos(twist);
  const sinT = Math.sin(twist);
  const rx = vx * cosT - vy * sinT;
  const ry = vx * sinT + vy * cosT;

  const baseDist = Math.max(48, globeRadius) * spec.launchDistFactor;
  const radialDist = baseDist * remain;
  // Gentle tangential arc adds organic orbital drift
  const arcSwing = Math.sin(Math.PI * eased) * baseDist * 0.14 * Math.sign(spec.swirlAngle || 1);
  const tx = -ry;
  const ty = rx;

  const offsetX = rx * radialDist + tx * arcSwing;
  const offsetY = ry * radialDist + ty * arcSwing;

  // C² continuous scale progression (zero discontinuity): rises organically 0.78 -> 1.0 with a tiny soft settle
  const settlePhase = clamp01((u - 0.58) / 0.42);
  const settleBell = Math.sin(settlePhase * Math.PI);
  const settleLift = settleBell * settleBell * 0.016;
  const scale = 0.78 + 0.22 * eased + settleLift;

  const tiltRad = spec.swirlAngle * 0.28 * remain * remain;
  const alpha = smootherStep(clamp01(u / 0.34));
  const lockFlash = u > 0.72 ? smootherStep((u - 0.72) / 0.28) : 0;

  return {
    visible: true,
    locked: false,
    localProgress: u,
    offsetX,
    offsetY,
    scale,
    tiltRad,
    alpha,
    lockFlash,
    touchdownRipple: 0,
  };
}

/**
 * Computes WebGL 3D Earth underlay reveal alpha across a long, organic evolution phase
 * (0.44 -> 0.92) so the primordial blue ocean ball gradually transforms into the sculpted,
 * living 3D planet with topographical relief, wave contours, and orbital clouds.
 */
export function computeAssemblyThreeRevealAlpha(globalProgress: number): number {
  const g = clamp01(globalProgress);
  if (g <= 0.44) return 0;
  if (g >= 0.92) return 1;
  return smootherStep((g - 0.44) / 0.48);
}

/**
 * Evaluates all synchronized planetary evolution channels (primordial sphere breathing,
 * ocean-ball-to-3D-Earth cross-evolution, atmosphere bloom, and invisible SVG handoff)
 * at normalized globalProgress in [0, 1].
 */
export function evaluatePlanetEvolutionStage(
  globalProgress: number,
  useThreeUnderlay: boolean
): PlanetEvolutionStage {
  const g = clamp01(globalProgress);

  // 1. Primordial ocean sphere breathes smoothly into full radius at the start
  const sphereScale = 0.955 + 0.045 * smootherStep(clamp01(g / 0.22));

  // 2. Living 3D Earth blooms smoothly underneath while the final continents coalesce
  const threeRevealAlpha = useThreeUnderlay ? computeAssemblyThreeRevealAlpha(g) : 0;

  // 3. Bare blue ocean sphere dissolves organically as the 3D WebGL ocean & bathymetry awaken
  const oceanDissolve = useThreeUnderlay
    ? smootherStep(clamp01((g - 0.42) / 0.46))
    : 0;
  const oceanSphereAlpha = 1 - oceanDissolve;

  // 4. Interactive SVG choropleth & borders cross-fade smoothly in during the tail (0.80 -> 1.00)
  //    while the assembly canvas dissolves out simultaneously -> zero 1-frame snap!
  const svgHandoffAlpha = smootherStep(clamp01((g - 0.80) / 0.19));
  const canvasAlpha = 1 - smootherStep(clamp01((g - 0.84) / 0.16));

  // 5. Gentle atmospheric awakening pulse peaking mid-evolution as the planet comes alive
  const bloomT = clamp01((g - 0.42) / 0.50);
  const bloomSin = Math.sin(bloomT * Math.PI);
  const atmosphereBloom = bloomSin * bloomSin;

  // 6. Radial evolution wavefront sweeping smoothly across the planet as 3D relief awakens
  const evolutionWaveRadius = smootherStep(clamp01((g - 0.44) / 0.46)) * 1.32;

  return {
    sphereScale,
    oceanSphereAlpha,
    threeRevealAlpha,
    svgHandoffAlpha,
    canvasAlpha,
    atmosphereBloom,
    evolutionWaveRadius,
  };
}

/**
 * Helper to convert [lon, lat] to angular distance from a D3 orthographic view center.
 */
export function isCoordOnVisibleHemisphere(
  coord: [number, number],
  rotation3d: [number, number, number]
): boolean {
  const viewCenter: [number, number] = [-rotation3d[0], -rotation3d[1]];
  return geoDistance(coord, viewCenter) <= 92 * DEG_TO_RAD;
}
