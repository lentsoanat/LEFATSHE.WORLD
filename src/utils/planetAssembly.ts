import { geoCentroid, geoDistance } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import { ATLAS_NATURAL_SPIN_DEG_PER_SEC } from './solarSystemIntro.ts';

const DEG_TO_RAD = Math.PI / 180;

/**
 * Total duration (ms) for the organic planetary genesis & tactile continent plug-in
 * onto the continuously rotating Earth.
 */
export const PLANET_ASSEMBLY_DURATION_MS = 3000;
/**
 * Initial progress pre-roll when launched directly from SolarSystemIntroCanvas so the
 * leading continental wave is already visible inside the viewport edges flying smoothly
 * inward the exact moment the zoom & elastic bounce finish settling.
 */
export const SOLAR_HANDOFF_ASSEMBLY_PREROLL = 0.125;

/**
 * Earliest normalized progress at which aviation paths may begin revealing —
 * strictly after every continent piece has finished plugging into place (endT <= 0.85).
 */
export const AVIATION_REVEAL_START_T = 0.86;

/**
 * Computes Earth's live D3 orthographic longitude rotation (`rotation3d[0]`) during
 * continent assembly so the planet rotates continuously eastward at the exact same
 * natural speed as the Atlas Play / Auto-Spin button.
 */
export function computeRotatingAssemblyLambda(
  startLambda: number,
  elapsedSec: number,
  degPerSec = ATLAS_NATURAL_SPIN_DEG_PER_SEC
): number {
  const safeStart = Number.isFinite(startLambda) ? startLambda : 0;
  const safeElapsed = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const safeRate = Number.isFinite(degPerSec) ? degPerSec : ATLAS_NATURAL_SPIN_DEG_PER_SEC;
  return safeStart + safeElapsed * safeRate;
}

export interface AssemblyFeatureSpec<P = unknown> {
  index: number;
  feature: Feature<Geometry, P>;
  centroid: [number, number];
  /** Normalized start time in [0.05, 0.54] when this country begins descending toward Earth. */
  startT: number;
  /** Normalized end time in [0.34, 0.85] when this country plugs cleanly onto Earth. */
  endT: number;
  /** Deterministic launch azimuth twist (radians) for a smooth curved orbital arc. */
  swirlAngle: number;
  /** Deterministic orbital launch altitude distance multiplier (fraction of globe radius). */
  launchDistFactor: number;
  /** True when the country lies on the initially facing hemisphere. */
  frontFacing: boolean;
}

export interface CountryAssemblyFrame {
  /** Whether the country should be drawn at this global progress. */
  visible: boolean;
  /** True once fully plugged into its rightful socket on Earth. */
  locked: boolean;
  /** Normalized individual arrival progress u in [0, 1]. */
  localProgress: number;
  /** Screen-space offset [dx, dy] from its live rightful position on the rotating globe. */
  offsetX: number;
  offsetY: number;
  /** Normalized remaining orbital altitude in [0, 1] (1 high above ocean, 0 plugged onto crust). */
  altitudeFactor: number;
  /** Ocean surface drop-shadow opacity in [0, 0.42] cast beneath the descending landmass. */
  shadowAlpha: number;
  /** Tactile elastic plug-in scale multiplier (0.78 -> ~1.042 -> 0.992 -> 1.000). */
  scale: number;
  /** Gentle rotation angle in radians as the landmass aligns cleanly into its coastal socket. */
  tiltRad: number;
  /** Smooth fade-in opacity multiplier in [0, 1]. */
  alpha: number;
  /** Luminous coastline socket-lock rim glow intensity in [0, 1] around plug-in contact. */
  lockFlash: number;
  /** Expanding ocean surface ripple progress in [0, 1] right after plug-in (0 when inactive). */
  touchdownRipple: number;
}

export interface PlanetEvolutionStage {
  /** Primordial ocean sphere breathing scale in [0.955, 1.0]. */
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
  /** Post-assembly aviation & corridor reveal factor in [0, 1] (strictly 0 until all continents are seated). */
  aviationRevealAlpha: number;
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
 * Silky C² magnetic drop easing: gentle zero-jerk departure from orbital hover, confident
 * gravitational pull inward, and a crisp cushioned settle right into Earth's crust socket.
 */
export function easeMagneticSnap(u: number): number {
  const t = clamp01(u);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Blend brisk inbound orbital momentum with C² cushioned magnetic landing into Earth's crust
  const s = smootherStep(t);
  const gravityDecel = 1 - Math.pow(1 - t, 2.45);
  return clamp01(0.20 * s + 0.80 * gravityDecel);
}

/**
 * Builds a deterministic continental-wave arrival schedule for every country feature.
 * Neighboring landmasses coalesce in sweeping geographic waves radiating from the focal
 * hemisphere (Africa -> Europe/Middle East -> Asia/Oceania -> Americas as Earth turns),
 * leaving generous time at the tail for the living 3D Earth & SVG handoff.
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
    const frontFacing = angDist <= Math.PI * 0.58;

    // Geographic wave grouping: cluster neighboring countries along sweeping continental arcs
    // while keeping front-facing landmasses firmly ahead of back-hemisphere ones.
    const continentalWaveBias = Math.sin(azimuth * 1.5) * 0.14;
    const spiralScore = frontFacing
      ? angDist * 1.15 + ((azimuth + Math.PI) / (Math.PI * 2)) * 0.28 + continentalWaveBias
      : 2.30 + angDist * 0.55;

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
  const minStart = 0.008;
  const maxStart = 0.50;
  const pieceFlightSpan = 0.34;

  return items.map((item, rank) => {
    const frac = count <= 1 ? 0 : rank / (count - 1);
    const startT = minStart + Math.pow(frac, 0.93) * (maxStart - minStart);
    const endT = Math.min(0.85, startT + pieceFlightSpan);
    const h1 = deterministicHash01(item.index + 17);
    const h2 = deterministicHash01(item.index * 3 + 53);

    return {
      index: item.index,
      feature: item.feature,
      centroid: item.centroid,
      startT,
      endT,
      swirlAngle: (h1 - 0.5) * 0.36,
      launchDistFactor: 0.28 + h2 * 0.24,
      frontFacing: item.frontFacing,
    };
  });
}

export interface GlobeThudImpact {
  /** Timestamp (seconds) when the country plugged into Earth's crust. */
  impactTimeSec: number;
  /** Normalized inward arrival direction X (towards Earth center / landing vector). */
  dirX: number;
  /** Normalized inward arrival direction Y. */
  dirY: number;
  /** Relative landmass weight in [0.35, 1.0]. */
  weight: number;
}

export interface GlobeThudState {
  /** Subtle damped micro-recoil shift in pixels (clamped within ±3.2px). */
  offsetX: number;
  /** Subtle damped micro-recoil shift in pixels (clamped within ±3.2px). */
  offsetY: number;
  /** Subtle damped micro-compression scale pulse around 1.0 (within ±0.0075). */
  scalePulse: number;
  /** Combined impact shimmer intensity in [0, 1] for subtle rim resonance. */
  shockIntensity: number;
}

/**
 * Computes the exact ray distance from `origin` along unit vector `(dirX, dirY)`
 * to exit the `[0, viewportWidth] x [0, viewportHeight]` rectangle, plus a generous
 * off-camera margin so even large continents begin strictly outside the viewport.
 */
export function computeOffViewportLaunchDistance(params: {
  origin: [number, number];
  dirX: number;
  dirY: number;
  viewportWidth: number;
  viewportHeight: number;
  marginPx: number;
}): number {
  const { origin, dirX, dirY, viewportWidth, viewportHeight, marginPx } = params;
  const [ox, oy] = origin;
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const safeMargin = Math.max(140, marginPx);

  let tx = Number.POSITIVE_INFINITY;
  if (dirX > 1e-4) {
    tx = (safeW - ox) / dirX;
  } else if (dirX < -1e-4) {
    tx = (0 - ox) / dirX;
  }

  let ty = Number.POSITIVE_INFINITY;
  if (dirY > 1e-4) {
    ty = (safeH - oy) / dirY;
  } else if (dirY < -1e-4) {
    ty = (0 - oy) / dirY;
  }

  const exitDist = Math.min(tx, ty);
  const clampedExit = Number.isFinite(exitDist) ? Math.max(0, exitDist) : Math.hypot(safeW, safeH) * 0.6;
  return clampedExit + safeMargin;
}

/**
 * Evaluates a subtle, physically damped planetary micro-thud recoil when continents
 * strike and lock onto Earth. Uses hyperbolic tangent saturation so rapid waves feel
 * organically weighty and silky rather than jittery.
 */
export function evaluateGlobeThudImpulse(
  impacts: readonly GlobeThudImpact[],
  nowSec: number
): GlobeThudState {
  if (impacts.length === 0 || !Number.isFinite(nowSec)) {
    return { offsetX: 0, offsetY: 0, scalePulse: 1, shockIntensity: 0 };
  }

  let rawX = 0;
  let rawY = 0;
  let rawScaleDelta = 0;
  let rawEnergy = 0;

  for (let i = 0; i < impacts.length; i++) {
    const imp = impacts[i];
    const age = nowSec - imp.impactTimeSec;
    if (age < 0 || age > 0.36) continue;

    const w = Math.max(0.25, Math.min(1.15, imp.weight));
    // Initial soft compressive contact impulse (peaks ~45ms, settles smoothly)
    const compress =
      age < 0.11 ? Math.sin((age / 0.11) * Math.PI) * Math.exp(-age * 11) : 0;
    // Damped harmonic micro-rebound over ~320ms
    const ring = Math.exp(-age * 15.5) * Math.sin(age * Math.PI * 10.5);

    const impulseMag = w * (compress * 1.45 + ring * 0.55);
    rawX += imp.dirX * impulseMag;
    rawY += imp.dirY * impulseMag;
    rawScaleDelta += w * (-compress * 0.0036 + ring * 0.0014);
    rawEnergy += w * Math.exp(-age * 13.5);
  }

  const maxOffsetPx = 3.2;
  const maxScaleDelta = 0.0072;
  const offsetX = maxOffsetPx * Math.tanh(rawX / maxOffsetPx);
  const offsetY = maxOffsetPx * Math.tanh(rawY / maxOffsetPx);
  const scalePulse = 1 + maxScaleDelta * Math.tanh(rawScaleDelta / maxScaleDelta);
  const shockIntensity = Math.min(1, Math.tanh(rawEnergy * 0.55));

  return {
    offsetX: Math.abs(offsetX) < 1e-4 ? 0 : offsetX,
    offsetY: Math.abs(offsetY) < 1e-4 ? 0 : offsetY,
    scalePulse: Math.abs(scalePulse - 1) < 1e-5 ? 1 : scalePulse,
    shockIntensity: shockIntensity < 1e-4 ? 0 : shockIntensity,
  };
}

/**
 * Evaluates the off-camera sweeping 3D surface-normal plug-in transform for a single country
 * at normalized planetary evolution progress globalProgress in [0, 1].
 *
 * Every country launches strictly OUTSIDE the viewport edges and swoops smoothly across the
 * screen onto its live rotating socket on Earth with perspective foreshortening (1.28 -> 1.00)
 * and a subtle cushioned tactile thud right on touchdown.
 */
export function evaluateCountryAssemblyFrame(params: {
  spec: Pick<AssemblyFeatureSpec, 'startT' | 'endT' | 'swirlAngle' | 'launchDistFactor'>;
  globalProgress: number;
  centroidScreen: [number, number];
  globeCenter: [number, number];
  globeRadius: number;
  viewportWidth?: number;
  viewportHeight?: number;
}): CountryAssemblyFrame {
  const {
    spec,
    globalProgress,
    centroidScreen,
    globeCenter,
    globeRadius,
    viewportWidth = Math.max(1280, globeRadius * 4.2),
    viewportHeight = Math.max(800, globeRadius * 2.8),
  } = params;
  const g = clamp01(globalProgress);

  if (g < spec.startT) {
    return {
      visible: false,
      locked: false,
      localProgress: 0,
      offsetX: 0,
      offsetY: 0,
      altitudeFactor: 1,
      shadowAlpha: 0,
      scale: 1.28,
      tiltRad: 0,
      alpha: 0,
      lockFlash: 0,
      touchdownRipple: 0,
    };
  }

  const span = Math.max(0.02, spec.endT - spec.startT);
  const u = clamp01((g - spec.startT) / span);

  if (u >= 1) {
    // Smooth cosine decay after socket-lock contact so seam shimmer, micro-thud cushion, and ocean ripple dissolve naturally
    const sinceLock = g - spec.endT;
    const glowSpan = 0.16;
    const glowNorm = clamp01(sinceLock / glowSpan);
    const lockFlash =
      sinceLock >= 0 && sinceLock < glowSpan ? 0.5 * (1 + Math.cos(glowNorm * Math.PI)) : 0;
    const rippleSpan = 0.21;
    const touchdownRipple =
      sinceLock >= 0 && sinceLock < rippleSpan ? smootherStep(sinceLock / rippleSpan) : 0;

    // Subtle post-contact tactile thud cushion settle on the landed piece (~0.065 progress span)
    const settleSpan = 0.065;
    let settledScale = 1;
    if (sinceLock > 0 && sinceLock < settleSpan) {
      const sU = sinceLock / settleSpan;
      settledScale = 1 - Math.sin(sU * Math.PI * 1.5) * Math.exp(-sU * 3.8) * 0.024;
    }

    return {
      visible: true,
      locked: true,
      localProgress: 1,
      offsetX: 0,
      offsetY: 0,
      altitudeFactor: 0,
      shadowAlpha: 0,
      scale: settledScale,
      tiltRad: 0,
      alpha: 1,
      lockFlash,
      touchdownRipple,
    };
  }

  const eased = easeMagneticSnap(u);
  const remain = 1 - eased;

  // Radial outward vector from planet center through the country's live rotating spot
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

  // Smooth orbital descent along curved surface-normal vector starting strictly outside the viewport
  const twist = spec.swirlAngle * remain * remain;
  const cosT = Math.cos(twist);
  const sinT = Math.sin(twist);
  const rx = vx * cosT - vy * sinT;
  const ry = vx * sinT + vy * cosT;

  const offscreenMargin = Math.max(145, globeRadius * (0.42 + spec.launchDistFactor * 0.28));
  const baseDist = computeOffViewportLaunchDistance({
    origin: centroidScreen,
    dirX: rx,
    dirY: ry,
    viewportWidth,
    viewportHeight,
    marginPx: offscreenMargin,
  });

  const radialDist = baseDist * remain;
  const arcSwing = Math.sin(Math.PI * eased) * Math.min(globeRadius * 0.36, baseDist * 0.10) * Math.sign(spec.swirlAngle || 1);
  const tx = -ry;
  const ty = rx;

  const offsetX = rx * radialDist + tx * arcSwing;
  const offsetY = ry * radialDist + ty * arcSwing;

  // Swooping perspective scale: enters from past the camera slightly larger (1.28),
  // converges cleanly down to 1.00 onto Earth's curvature with a gentle pre-contact cushion!
  const approachScale = 1.0 + 0.28 * Math.pow(remain, 1.25);
  const preContactWindow = clamp01((u - 0.72) / 0.28);
  const preContactCushion = Math.sin(preContactWindow * Math.PI) * 0.016;
  const scale = approachScale + preContactCushion;

  const tiltRad = spec.swirlAngle * 0.20 * remain * remain;
  // Reaches full opacity while still outside the viewport edges — zero mid-air spawning!
  const alpha = smootherStep(clamp01(u / 0.07));

  // Ocean drop-shadow intensifies smoothly once piece crosses over Earth's atmosphere, then seals at lock
  const nearGlobe = smootherStep(clamp01((u - 0.36) / 0.50)) * smootherStep(clamp01((1 - u) / 0.10));
  const shadowAlpha = 0.38 * nearGlobe * alpha;

  // Coastline socket-lock illumination ramps smoothly right before touchdown
  const lockFlash = u > 0.78 ? smootherStep((u - 0.78) / 0.22) : 0;

  return {
    visible: true,
    locked: false,
    localProgress: u,
    offsetX,
    offsetY,
    altitudeFactor: remain,
    shadowAlpha,
    scale,
    tiltRad,
    alpha,
    lockFlash,
    touchdownRipple: 0,
  };
}

/**
 * Computes WebGL 3D Earth underlay reveal alpha across [0.34, 0.58] so ThreeEarthCanvas
 * reaches full opacity (1.0) BEFORE the glossy assembly ocean sphere dissolves away,
 * guaranteeing a mathematically lossless 1.0 combined alpha with zero darkening or matte dip.
 */
export function computeAssemblyThreeRevealAlpha(globalProgress: number): number {
  const g = clamp01(globalProgress);
  if (g <= 0.34) return 0;
  if (g >= 0.58) return 1;
  return smootherStep((g - 0.34) / 0.24);
}

/**
 * Computes post-assembly aviation path reveal alpha in [0, 1].
 * Strictly returns 0 while any continent is still flying in or plugging into place
 * (globalProgress <= AVIATION_REVEAL_START_T), then eases smoothly to 1 once settled.
 */
export function computePostAssemblyAviationReveal(globalProgress: number): number {
  const g = clamp01(globalProgress);
  if (g <= AVIATION_REVEAL_START_T) return 0;
  return smootherStep((g - AVIATION_REVEAL_START_T) / (1 - AVIATION_REVEAL_START_T));
}

/**
 * Evaluates all synchronized planetary evolution channels (primordial sphere breathing,
 * lossless glossy-ball-to-3D-Earth handoff, atmosphere bloom, and invisible SVG handoff)
 * at normalized globalProgress in [0, 1].
 */
export function evaluatePlanetEvolutionStage(
  globalProgress: number,
  useThreeUnderlay: boolean
): PlanetEvolutionStage {
  const g = clamp01(globalProgress);

  const sphereScale = 0.955 + 0.045 * smootherStep(clamp01(g / 0.22));
  const threeRevealAlpha = useThreeUnderlay ? computeAssemblyThreeRevealAlpha(g) : 0;

  // Keep the glossy assembly ocean sphere fully opaque until ThreeEarthCanvas reaches ~1.0 underneath,
  // then dissolve smoothly across [0.54, 0.84] so combined opacity never dips below 1.0.
  const oceanDissolve = useThreeUnderlay
    ? smootherStep(clamp01((g - 0.54) / 0.30))
    : 0;
  const oceanSphereAlpha = 1 - oceanDissolve;

  const svgHandoffAlpha = smootherStep(clamp01((g - 0.78) / 0.19));
  const canvasAlpha = 1 - smootherStep(clamp01((g - 0.84) / 0.16));

  const bloomT = clamp01((g - 0.42) / 0.48);
  const bloomSin = Math.sin(bloomT * Math.PI);
  const atmosphereBloom = bloomSin * bloomSin;

  const evolutionWaveRadius = smootherStep(clamp01((g - 0.48) / 0.40)) * 1.32;
  const aviationRevealAlpha = computePostAssemblyAviationReveal(g);

  return {
    sphereScale,
    oceanSphereAlpha,
    threeRevealAlpha,
    svgHandoffAlpha,
    canvasAlpha,
    atmosphereBloom,
    evolutionWaveRadius,
    aviationRevealAlpha,
  };
}

/**
 * Helper to check if a [lon, lat] coordinate lies on the visible hemisphere of a D3 orthographic globe.
 */
export function isCoordOnVisibleHemisphere(
  coord: [number, number],
  rotation3d: [number, number, number]
): boolean {
  const viewCenter: [number, number] = [-rotation3d[0], -rotation3d[1]];
  return geoDistance(coord, viewCenter) <= 95 * DEG_TO_RAD;
}
