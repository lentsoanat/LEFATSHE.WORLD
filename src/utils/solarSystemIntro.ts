/**
 * Pure mathematical choreography for the deep-space Solar System -> Warp Fly-In ->
 * Spinning Primordial Blue Earth opening sequence.
 *
 * Completely decoupled from Three.js/DOM so all planetary orbital mechanics,
 * warp FOV/speed curves, and pixel-exact camera-to-Atlas globe handoff math
 * are verified with deterministic unit tests.
 */

export type SolarIntroPhase = 'orbiting' | 'warp' | 'earth-spin';

export interface SolarPlanetSpec {
  id: string;
  name: string;
  order: number; // 1 = Mercury ... 9 = Pluto
  orbitRadius: number;
  radius: number;
  angularSpeed: number; // radians per normalized timeline unit
  initialAngle: number; // radians at t = 0
  inclinationRad: number; // orbital plane tilt in radians
  axialTiltRad: number; // planet spin axis tilt in radians
  spinSpeed: number; // self-rotation speed (rad/sec)
  baseColor: string;
  secondaryColor: string;
  accentColor: string;
  hasRings?: boolean;
  ringInnerFactor?: number;
  ringOuterFactor?: number;
  ringColor?: string;
  isEarth?: boolean;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface SolarSystemFrameState {
  progress: number;
  phase: SolarIntroPhase;
  /** Camera world position. */
  cameraPos: Vec3Tuple;
  /** Camera look-at target in world space. */
  cameraTarget: Vec3Tuple;
  /** Camera vertical FOV in degrees (stretches during warp speed). */
  fovDeg: number;
  /** Normalized warp intensity in [0, 1] driving star streaks & speed lines. */
  warpIntensity: number;
  /** Opacity of the orbital paths & non-Earth solar guides [1 -> 0 during warp]. */
  orbitLinesOpacity: number;
  /** Opacity of the Earth subtle locator halo during establishing view [1 -> 0]. */
  earthBeaconOpacity: number;
  /** Earth's live 3D world position at this frame. */
  earthPos: Vec3Tuple;
  /** Earth's accumulated self-spin angle in radians (visibly spinning on arrival). */
  earthSpinRad: number;
  /** Normalized spin angular velocity factor [0..1] (brisk on arrival, eases near handoff). */
  earthSpinSpeedFactor: number;
  /** Opacity of the SolarSystemIntroCanvas during final handoff crossfade [1 -> 0]. */
  canvasOpacity: number;
  /** Whether the handoff into GlobeAssemblyCanvas should begin (true once progress >= HANDOFF_START_T). */
  handoffStarted: boolean;
  /** Light-theme backdrop transition progress in [0, 1] near handoff. */
  themeBackdropBlend: number;
}

/** Total duration of the Solar System -> Warp -> Spinning Blue Earth sequence (ms). */
export const SOLAR_INTRO_DURATION_MS = 5800;

/** Normalized phase boundary constants. */
export const PHASE_ORBIT_END = 0.32;
export const PHASE_WARP_END = 0.69;
export const HANDOFF_START_T = 0.94;

/** Base camera vertical FOV in degrees when not at warp speed. */
export const BASE_CAMERA_FOV_DEG = 42;
/** Peak camera vertical FOV in degrees at maximum warp velocity. */
export const PEAK_WARP_FOV_DEG = 84;

/**
 * The Sun sits at (0, 0, 0) with radius 6.2 in scene units.
 * All 9 classic planets orbit around it on realistic ordered radii (visually compressed
 * log-like scale so every planet from Mercury to Pluto is legible in the distant vista).
 *
 * Earth's initialAngle & angularSpeed are calibrated so that during the warp arrival
 * (t ≈ 0.72..1.0), Earth sits near angle ~0.18 rad (+X/+Z quadrant) while the camera
 * approaches from (+X, +Y, +Z) -> placing the distant Sun naturally to Earth's upper-left,
 * matching the exact directional sunlight angle of GlobeAssemblyCanvas and ThreeEarthCanvas.
 */
export const SOLAR_SYSTEM_PLANETS: readonly SolarPlanetSpec[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    order: 1,
    orbitRadius: 12.5,
    radius: 0.62,
    angularSpeed: 2.35,
    initialAngle: 2.15,
    inclinationRad: 0.08,
    axialTiltRad: 0.03,
    spinSpeed: 0.35,
    baseColor: '#9CA3AF',
    secondaryColor: '#6B7280',
    accentColor: '#D1D5DB',
  },
  {
    id: 'venus',
    name: 'Venus',
    order: 2,
    orbitRadius: 18.0,
    radius: 0.96,
    angularSpeed: 1.75,
    initialAngle: 4.15,
    inclinationRad: 0.05,
    axialTiltRad: 0.06,
    spinSpeed: -0.25,
    baseColor: '#E8C589',
    secondaryColor: '#C58F4B',
    accentColor: '#FDE6B6',
  },
  {
    id: 'earth',
    name: 'Earth',
    order: 3,
    orbitRadius: 25.0,
    radius: 1.32,
    angularSpeed: 0.95,
    initialAngle: -0.52,
    inclinationRad: 0.0,
    axialTiltRad: 0.22,
    spinSpeed: 2.15,
    baseColor: '#0E4C8A',
    secondaryColor: '#092B5A',
    accentColor: '#38BDF8',
    isEarth: true,
  },
  {
    id: 'mars',
    name: 'Mars',
    order: 4,
    orbitRadius: 33.0,
    radius: 0.86,
    angularSpeed: 0.76,
    initialAngle: 1.12,
    inclinationRad: 0.04,
    axialTiltRad: 0.44,
    spinSpeed: 0.95,
    baseColor: '#C85A32',
    secondaryColor: '#8B3318',
    accentColor: '#F29E74',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    order: 5,
    orbitRadius: 45.5,
    radius: 3.1,
    angularSpeed: 0.48,
    initialAngle: 2.72,
    inclinationRad: 0.03,
    axialTiltRad: 0.05,
    spinSpeed: 1.45,
    baseColor: '#D6A97A',
    secondaryColor: '#9E623D',
    accentColor: '#F4DFC4',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    order: 6,
    orbitRadius: 60.0,
    radius: 2.55,
    angularSpeed: 0.36,
    initialAngle: -1.78,
    inclinationRad: 0.045,
    axialTiltRad: 0.466,
    spinSpeed: 1.25,
    baseColor: '#E5CFA0',
    secondaryColor: '#B59663',
    accentColor: '#F6E9C8',
    hasRings: true,
    ringInnerFactor: 1.38,
    ringOuterFactor: 2.48,
    ringColor: '#DEC79A',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    order: 7,
    orbitRadius: 73.5,
    radius: 1.72,
    angularSpeed: 0.25,
    initialAngle: 0.68,
    inclinationRad: 0.025,
    axialTiltRad: 1.48,
    spinSpeed: -0.9,
    baseColor: '#7AD7E5',
    secondaryColor: '#4BA4B8',
    accentColor: '#C5F4FA',
    hasRings: true,
    ringInnerFactor: 1.42,
    ringOuterFactor: 1.72,
    ringColor: '#9AE6F2',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    order: 8,
    orbitRadius: 85.5,
    radius: 1.66,
    angularSpeed: 0.19,
    initialAngle: 3.65,
    inclinationRad: 0.035,
    axialTiltRad: 0.49,
    spinSpeed: 1.0,
    baseColor: '#2E62D4',
    secondaryColor: '#19378F',
    accentColor: '#74A9FF',
  },
  {
    id: 'pluto',
    name: 'Pluto',
    order: 9,
    orbitRadius: 96.0,
    radius: 0.84,
    angularSpeed: 0.14,
    initialAngle: -2.42,
    inclinationRad: 0.20,
    axialTiltRad: 0.35,
    spinSpeed: 0.42,
    baseColor: '#D6C8B8',
    secondaryColor: '#8A7A6C',
    accentColor: '#F5EDE4',
  },
] as const;

export const EARTH_PLANET_SPEC: SolarPlanetSpec = SOLAR_SYSTEM_PLANETS.find(
  (p) => p.isEarth
)!;

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/** Quintic C² smootherstep (zero velocity and zero acceleration at endpoints). */
export function smootherStep(u: number): number {
  const t = clamp01(u);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth cubic ease-in-out. */
export function smoothStep(u: number): number {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a planet's 3D heliocentric position at normalized intro progress t >= 0.
 * Supports extra spin time `extraSec` if Earth stays spinning while world data finishes loading.
 */
export function computePlanetPosition(
  planet: SolarPlanetSpec,
  progress: number,
  extraSec = 0
): Vec3Tuple {
  const t = Math.max(0, Number.isFinite(progress) ? progress : 0);
  const effectiveT = t + Math.max(0, extraSec) / (SOLAR_INTRO_DURATION_MS / 1000);
  const angle = planet.initialAngle + planet.angularSpeed * effectiveT;
  const x = Math.cos(angle) * planet.orbitRadius;
  const zFlat = Math.sin(angle) * planet.orbitRadius;
  const y = Math.sin(angle) * planet.orbitRadius * Math.sin(planet.inclinationRad);
  const z = zFlat * Math.cos(planet.inclinationRad);
  return { x, y, z };
}

/**
 * Computes the exact perspective camera distance `d` from a sphere of radius `sphereRadius`
 * so its projected silhouette on screen matches `targetRadiusPx` in a viewport of `viewportHeight`.
 *
 * Derivation:
 *   The tangent silhouette of a sphere of radius R at distance d has angular half-radius
 *   sin(alpha) = R / d  =>  tan(alpha) = R / sqrt(d^2 - R^2).
 *   For projected radius to occupy fraction `f = targetRadiusPx / (viewportHeight * 0.5)` of half-height:
 *     tan(alpha) = f * tan(fovRad / 2) = k
 *     d = R * sqrt(1 + 1 / k^2).
 */
export function computeExactSphereCameraDistance(params: {
  sphereRadius: number;
  fovDeg: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom3d?: number;
}): number {
  const { sphereRadius, fovDeg, viewportWidth, viewportHeight, zoom3d = 1 } = params;
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const targetRadiusPx = Math.min(safeW, safeH) * 0.4 * Math.max(0.4, zoom3d);
  const halfHeightPx = safeH * 0.5;
  const heightFraction = Math.min(0.95, Math.max(0.05, targetRadiusPx / halfHeightPx));
  const halfFovRad = (Math.max(10, Math.min(120, fovDeg)) * Math.PI) / 360;
  const k = heightFraction * Math.tan(halfFovRad);
  return sphereRadius * Math.sqrt(1 + 1 / (k * k));
}

/**
 * Computes the world-space camera target shift so the sphere's projected screen center
 * matches GlobeAssemblyCanvas's exact center `(cx, cy)`:
 *   cx = width * 0.5 + centerOffset.x
 *   cy = height * 0.5 * 1.01 + centerOffset.y
 */
export function computeExactCenterOffsetWorld(params: {
  cameraDistance: number;
  fovDeg: number;
  viewportWidth: number;
  viewportHeight: number;
  centerOffsetPx?: { x: number; y: number };
}): { rightShift: number; upShift: number } {
  const {
    cameraDistance,
    fovDeg,
    viewportWidth,
    viewportHeight,
    centerOffsetPx = { x: 0, y: 0 },
  } = params;
  const safeH = Math.max(1, viewportHeight);
  const halfFovRad = (fovDeg * Math.PI) / 360;
  const worldPerPixel = (2 * cameraDistance * Math.tan(halfFovRad)) / safeH;

  // GlobeAssemblyCanvas centers 3D globe at (width*0.5 + ox, height*0.5*1.01 + oy)
  const dxPx = centerOffsetPx.x;
  const dyPx = safeH * 0.005 + centerOffsetPx.y; // downward in screen coords

  // Shifting lookAt target left moves sphere right; shifting target up moves sphere down.
  return {
    rightShift: -dxPx * worldPerPixel,
    upShift: dyPx * worldPerPixel,
  };
}

/**
 * Evaluates the full synchronized Solar System -> Warp Fly-In -> Spinning Blue Earth frame.
 *
 * @param progress Normalized timeline progress in [0, 1].
 * @param viewportWidth Viewport width in CSS pixels.
 * @param viewportHeight Viewport height in CSS pixels.
 * @param zoom3d Target Atlas 3D globe zoom multiplier (default 1).
 * @param extraSpinSec Optional extra seconds Earth keeps spinning while waiting for GeoJSON features.
 */
export function evaluateSolarSystemIntroFrame(params: {
  progress: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom3d?: number;
  extraSpinSec?: number;
}): SolarSystemFrameState {
  const g = clamp01(params.progress);
  const extraSec = Math.max(0, params.extraSpinSec ?? 0);
  const zoom3d = params.zoom3d ?? 1;

  // Phase classification
  let phase: SolarIntroPhase;
  if (g < PHASE_ORBIT_END) {
    phase = 'orbiting';
  } else if (g < PHASE_WARP_END) {
    phase = 'warp';
  } else {
    phase = 'earth-spin';
  }

  // Earth's current live orbital position
  const earthPos = computePlanetPosition(EARTH_PLANET_SPEC, g, extraSec);

  // Exact locked camera distance at arrival so Earth matches AtlasMap's 3D globe pixel-for-pixel
  const lockDist = computeExactSphereCameraDistance({
    sphereRadius: EARTH_PLANET_SPEC.radius,
    fovDeg: BASE_CAMERA_FOV_DEG,
    viewportWidth: params.viewportWidth,
    viewportHeight: params.viewportHeight,
    zoom3d,
  });

  // Final locked camera offset relative to Earth:
  // Approach from (+0.38, +0.26, +0.89) normalized so the Sun at (0,0,0) shines from
  // Earth's upper-left, matching GlobeAssemblyCanvas & ThreeEarthCanvas lighting!
  const approachDirLen = Math.hypot(0.32, 0.16, 0.934);
  const approachDx = 0.32 / approachDirLen;
  const approachDy = 0.16 / approachDirLen;
  const approachDz = 0.934 / approachDirLen;

  const lockedCamPos: Vec3Tuple = {
    x: earthPos.x + approachDx * lockDist,
    y: earthPos.y + approachDy * lockDist,
    z: earthPos.z + approachDz * lockDist,
  };

  // Establishing distant solar system vista (camera very far out, elevated above ecliptic)
  // Slowly drifts inward & rotates gently around the system during Phase 1 ('orbiting')
  const orbitU = clamp01(g / PHASE_ORBIT_END);
  const orbitDrift = smoothStep(orbitU);
  const startAzimuth = 0.18 - orbitDrift * 0.24; // gentle panoramic sweep
  const startRadius = 178 - orbitDrift * 16; // 178 -> 162 units so all 9 orbits sit cleanly in frame
  const startElev = 72 - orbitDrift * 9; // sweeping elevated perspective showing all 9 orbiting planets

  const establishCamPos: Vec3Tuple = {
    x: Math.sin(startAzimuth) * startRadius,
    y: startElev,
    z: Math.cos(startAzimuth) * startRadius,
  };

  // Look slightly toward the Sun / inner solar system during Phase 1, then smoothly aim at Earth
  const aimAtEarthBlend = smootherStep(clamp01((g - PHASE_ORBIT_END * 0.65) / (PHASE_WARP_END - PHASE_ORBIT_END * 0.65)));
  const establishTarget: Vec3Tuple = { x: 0, y: -3.5, z: 0 };

  let cameraPos: Vec3Tuple;
  let cameraTarget: Vec3Tuple;
  let fovDeg = BASE_CAMERA_FOV_DEG;
  let warpIntensity = 0;

  if (g < PHASE_ORBIT_END) {
    cameraPos = establishCamPos;
    cameraTarget = {
      x: establishTarget.x + (earthPos.x - establishTarget.x) * aimAtEarthBlend,
      y: establishTarget.y + (earthPos.y - establishTarget.y) * aimAtEarthBlend,
      z: establishTarget.z + (earthPos.z - establishTarget.z) * aimAtEarthBlend,
    };
  } else if (g < PHASE_WARP_END) {
    const warpU = clamp01((g - PHASE_ORBIT_END) / (PHASE_WARP_END - PHASE_ORBIT_END));

    // Exponentially weighted C² trajectory: rapid warp plunge through outer planets,
    // then authoritative hyperdrive brake right into Earth's exact orbit
    const s = smootherStep(warpU);
    // Log-distance interpolation feels like constant Mach/warp speed across orders of magnitude!
    const distStart = Math.hypot(
      establishCamPos.x - earthPos.x,
      establishCamPos.y - earthPos.y,
      establishCamPos.z - earthPos.z
    );
    const logDist = Math.exp(
      Math.log(Math.max(0.1, distStart)) * (1 - s) + Math.log(Math.max(0.1, lockDist)) * s
    );

    // Smoothly align camera direction vector from establish direction to locked approach direction
    const startDirX = (establishCamPos.x - earthPos.x) / Math.max(0.001, distStart);
    const startDirY = (establishCamPos.y - earthPos.y) / Math.max(0.001, distStart);
    const startDirZ = (establishCamPos.z - earthPos.z) / Math.max(0.001, distStart);

    const dirBlend = smootherStep(clamp01(warpU * 1.15));
    let dx = startDirX + (approachDx - startDirX) * dirBlend;
    let dy = startDirY + (approachDy - startDirY) * dirBlend;
    let dz = startDirZ + (approachDz - startDirZ) * dirBlend;
    const dLen = Math.hypot(dx, dy, dz) || 1;
    dx /= dLen;
    dy /= dLen;
    dz /= dLen;

    cameraPos = {
      x: earthPos.x + dx * logDist,
      y: earthPos.y + dy * logDist,
      z: earthPos.z + dz * logDist,
    };

    const targetBlend = smootherStep(clamp01(warpU / 0.42));
    const preWarpTarget: Vec3Tuple = {
      x: establishTarget.x + (earthPos.x - establishTarget.x) * aimAtEarthBlend,
      y: establishTarget.y + (earthPos.y - establishTarget.y) * aimAtEarthBlend,
      z: establishTarget.z + (earthPos.z - establishTarget.z) * aimAtEarthBlend,
    };
    cameraTarget = {
      x: preWarpTarget.x + (earthPos.x - preWarpTarget.x) * targetBlend,
      y: preWarpTarget.y + (earthPos.y - preWarpTarget.y) * targetBlend,
      z: preWarpTarget.z + (earthPos.z - preWarpTarget.z) * targetBlend,
    };

    // Warp intensity peaks cleanly in the middle of the hyperdrive jump (bell curve)
    const warpBell = Math.sin(Math.pow(warpU, 0.85) * Math.PI);
    warpIntensity = clamp01(warpBell * warpBell * 1.15);
    fovDeg = BASE_CAMERA_FOV_DEG + (PEAK_WARP_FOV_DEG - BASE_CAMERA_FOV_DEG) * warpIntensity;
  } else {
    // Phase 3 ('earth-spin'): Locked onto spinning bare blue Earth!
    // Tiny subtle deceleration settle on arrival (0.72 -> 0.80) so arrival feels silky
    const spinU = clamp01((g - PHASE_WARP_END) / (1 - PHASE_WARP_END));
    const settleFactor = 1 + (1 - smootherStep(clamp01(spinU / 0.25))) * 0.035;
    cameraPos = {
      x: earthPos.x + approachDx * lockDist * settleFactor,
      y: earthPos.y + approachDy * lockDist * settleFactor,
      z: earthPos.z + approachDz * lockDist * settleFactor,
    };
    cameraTarget = { ...earthPos };
    fovDeg = BASE_CAMERA_FOV_DEG;
    warpIntensity = 0;
  }

  // Orbit lines stay crisp during establishing vista, fade cleanly during warp
  const orbitLinesOpacity = 1 - smootherStep(clamp01((g - PHASE_ORBIT_END * 0.95) / 0.28));
  // Subtle Earth highlight ring visible during solar system vista so viewer tracks destination
  const earthBeaconOpacity =
    (1 - smootherStep(clamp01((g - PHASE_ORBIT_END * 1.05) / 0.16))) *
    smootherStep(clamp01(g / 0.12));

  // Earth spins briskly when we find it, then eases smoothly as continents prepare to plug on
  const elapsedTotalSec = g * (SOLAR_INTRO_DURATION_MS / 1000) + extraSec;
  const spinSlowdown =
    extraSec > 0
      ? 1
      : 1 - 0.68 * smootherStep(clamp01((g - 0.88) / 0.12));
  const earthSpinRad = elapsedTotalSec * EARTH_PLANET_SPEC.spinSpeed * (0.85 + 0.15 * spinSlowdown);

  // Seamless handoff window (0.94 -> 1.00) when GlobeAssemblyCanvas starts right underneath
  const handoffStarted = g >= HANDOFF_START_T;
  const handoffU = clamp01((g - HANDOFF_START_T) / (1 - HANDOFF_START_T));
  const canvasOpacity = extraSec > 0 ? 1 : 1 - smootherStep(handoffU);
  const themeBackdropBlend = smootherStep(clamp01((g - 0.84) / 0.14));

  return {
    progress: g,
    phase,
    cameraPos,
    cameraTarget,
    fovDeg,
    warpIntensity,
    orbitLinesOpacity,
    earthBeaconOpacity,
    earthPos,
    earthSpinRad,
    earthSpinSpeedFactor: spinSlowdown,
    canvasOpacity,
    handoffStarted,
    themeBackdropBlend,
  };
}
