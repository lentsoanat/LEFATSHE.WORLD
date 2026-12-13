/**
 * Pure mathematical choreography for the deep-space Solar System -> Smooth Banked Elastic
 * Fly-In -> Naturally Rotating Primordial Blue Earth opening sequence.
 *
 * Completely decoupled from Three.js/DOM so all planetary orbital mechanics,
 * continuous C² banked flight curves, natural Earth spin handoff, smooth elastic
 * arrival settle, lunar orbit, theme palettes, and pixel-exact camera-to-Atlas
 * globe handoff math are verified with unit tests.
 */

import type { VisualTheme } from '../types/atlas';

export type SolarIntroPhase = 'orbiting' | 'warp' | 'earth-spin';

/**
 * Natural continuous Earth rotation speed shared across the entire Atlas experience
 * (matches the Play / Auto-Spin button in AtlasMap: 0.0085 deg/ms = 8.5 deg/sec eastward).
 */
export const ATLAS_NATURAL_SPIN_DEG_PER_SEC = 8.5;
export const ATLAS_NATURAL_SPIN_RAD_PER_SEC = (ATLAS_NATURAL_SPIN_DEG_PER_SEC * Math.PI) / 180;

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
  trailColor: string;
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

export interface SolarIntroThemePalette {
  theme: VisualTheme;
  isLight: boolean;
  containerBg: string;
  bgStartHex: string;
  bgEndHex: string;
  skyZenithHex: string;
  skyHorizonHex: string;
  skyNebulaPrimaryHex: string;
  skyNebulaSecondaryHex: string;
  skyMilkyWayStrength: number;
  starPrimaryHex: string;
  starSecondaryHex: string;
  starTertiaryHex: string;
  starOpacity: number;
  starUseAdditive: boolean;
  orbitColorHex: string;
  orbitOpacity: number;
  earthOrbitColorHex: string;
  earthOrbitOpacity: number;
  asteroidColorHex: string;
  asteroidAccentHex: string;
  earthOceanStops: readonly [string, string, string, string, string, string, string];
  earthCurrentBrightRgb: string;
  earthCurrentDarkRgb: string;
  earthGraticuleRgba: string;
  earthMistRgba: string;
  earthEmissiveStartHex: string;
  earthEmissiveEndHex: string;
  earthTintStartHex: string;
  earthTintEndHex: string;
  earthAtmoHex: string;
  earthTwilightHex: string;
  earthAtmoIntensity: number;
  earthHaloIntensity: number;
  earthBeaconHex: string;
  warpStreakColors: readonly [string, string, string];
  warpUseAdditive: boolean;
  warpOpacityMax: number;
  ambientSkyHex: number;
  ambientGroundHex: number;
  ambientIntensity: number;
  keyLightIntensity: number;
  sunPointIntensity: number;
  sunCoronaOpacity: number;
  sunRaysOpacity: number;
  sunFlareOpacity: number;
  sunUseAdditive: boolean;
}

export interface SolarSystemFrameState {
  progress: number;
  phase: SolarIntroPhase;
  /** Camera world position. */
  cameraPos: Vec3Tuple;
  /** Camera look-at target in world space. */
  cameraTarget: Vec3Tuple;
  /** Subtle C² camera bank roll angle in radians during sweeping flight (returns to 0 before lock). */
  cameraRollRad: number;
  /** Camera vertical FOV in degrees (breathes gently during flight toward Earth). */
  fovDeg: number;
  /** Normalized flight speed intensity in [0, 1] driving star streaks & speed lines. */
  warpIntensity: number;
  /** Smooth elastic arrival multiplier around lockDist (breathes gently below 1 then settles to 1). */
  elasticFactor: number;
  /** Opacity of the orbital paths & non-Earth solar guides [1 -> 0 during approach]. */
  orbitLinesOpacity: number;
  /** Opacity of distant non-Earth planets & rings [1 -> 0 smoothly during approach]. */
  distantPlanetsOpacity: number;
  /** Opacity of the Asteroid Belt [1 -> 0 smoothly as camera passes inward]. */
  asteroidBeltOpacity: number;
  /** Opacity of the Sun & solar corona/rays/flare [1 -> 0 smoothly as gaze locks on Earth]. */
  sunOpacity: number;
  /** Opacity of Earth's orbiting Moon [1 -> 0 with velvet C² dissolve before continent plug-in]. */
  moonOpacity: number;
  /** Opacity of the Earth subtle locator halo during establishing view [1 -> 0]. */
  earthBeaconOpacity: number;
  /** Earth's live 3D world position at this frame. */
  earthPos: Vec3Tuple;
  /** Moon's live 3D world position orbiting Earth at this frame. */
  moonPos: Vec3Tuple;
  /** Earth's accumulated eastward self-spin angle in radians (strictly increasing, never stalls). */
  earthSpinRad: number;
  /** Instantaneous angular velocity of Earth's spin in rad/sec (eases smoothly into natural rotation). */
  earthSpinVelRadPerSec: number;
  /** Normalized spin angular velocity factor [0..1] (brisk during approach, natural planetary rate at lock). */
  earthSpinSpeedFactor: number;
  /** Opacity of the SolarSystemIntroCanvas during final handoff crossfade [1 -> 0]. */
  canvasOpacity: number;
  /** Whether the handoff into GlobeAssemblyCanvas should begin (true once progress >= HANDOFF_START_T). */
  handoffStarted: boolean;
  /** Theme backdrop transition progress in [0, 1] toward exact Atlas canvas match near handoff. */
  themeBackdropBlend: number;
}

/** Total duration of the Solar System -> Smooth Banked Fly-In -> Naturally Rotating Earth sequence (ms). */
export const SOLAR_INTRO_DURATION_MS = 4600;

/** Normalized phase boundary constants. */
export const PHASE_ORBIT_END = 0.24;
export const PHASE_WARP_END = 0.68;
/** Handoff triggers the exact moment the zoom & elastic bounce settle so countries are already flying in seamlessly. */
export const HANDOFF_START_T = 0.80;
/** SolarSystemIntroCanvas holds opaque while GlobeAssemblyCanvas's matching glossy sphere blends in on top, then fades cleanly. */
export const HANDOFF_FADE_START_T = 0.87;

/** Base camera vertical FOV in degrees when at rest/locked. */
export const BASE_CAMERA_FOV_DEG = 42;
/** Peak camera vertical FOV in degrees during smooth flight acceleration toward Earth. */
export const PEAK_WARP_FOV_DEG = 63;

/** Moon orbital constants around Earth in scene units. */
export const MOON_ORBIT_RADIUS = 3.05;
export const MOON_RADIUS = 0.34;
export const MOON_ORBIT_INCLINATION_RAD = 0.24;

/**
 * Returns theme-calibrated colors & rendering parameters so the intro respects
 * Light, Dark, and Satellite/Photoreal selections from frame 0 with zero flash.
 */
export function getSolarIntroThemePalette(visualTheme: VisualTheme): SolarIntroThemePalette {
  if (visualTheme === 'light') {
    return {
      theme: 'light',
      isLight: true,
      containerBg: '#D4E6F8',
      bgStartHex: '#C6DEF6',
      bgEndHex: '#DBE7F4',
      skyZenithHex: '#B6D5F4',
      skyHorizonHex: '#E8F3FC',
      skyNebulaPrimaryHex: '#7DD3FC',
      skyNebulaSecondaryHex: '#FDE68A',
      skyMilkyWayStrength: 0.26,
      starPrimaryHex: '#475569',
      starSecondaryHex: '#0284C7',
      starTertiaryHex: '#D97706',
      starOpacity: 0.36,
      starUseAdditive: false,
      orbitColorHex: '#64748B',
      orbitOpacity: 0.28,
      earthOrbitColorHex: '#0284C7',
      earthOrbitOpacity: 0.62,
      asteroidColorHex: '#8E99A8',
      asteroidAccentHex: '#B0BAC7',
      earthOceanStops: [
        '#2A79CA',
        '#3D92E2',
        '#57AAF2',
        '#75C1F9',
        '#57AAF2',
        '#3D92E2',
        '#246BB8',
      ],
      earthCurrentBrightRgb: '224, 242, 254',
      earthCurrentDarkRgb: '21, 94, 168',
      earthGraticuleRgba: 'rgba(224, 242, 254, 0.22)',
      earthMistRgba: 'rgba(255, 255, 255, 0.56)',
      earthEmissiveStartHex: '#236FC0',
      earthEmissiveEndHex: '#3585D4',
      earthTintStartHex: '#FFFFFF',
      earthTintEndHex: '#F4FAFF',
      earthAtmoHex: '#38BDF8',
      earthTwilightHex: '#F59E0B',
      earthAtmoIntensity: 0.44,
      earthHaloIntensity: 0.32,
      earthBeaconHex: '#0284C7',
      warpStreakColors: ['#0284C7', '#38BDF8', '#0EA5E9'],
      warpUseAdditive: false,
      warpOpacityMax: 0.46,
      ambientSkyHex: 0xffffff,
      ambientGroundHex: 0x9ec5e8,
      ambientIntensity: 1.08,
      keyLightIntensity: 1.38,
      sunPointIntensity: 2.8,
      sunCoronaOpacity: 0.78,
      sunRaysOpacity: 0.44,
      sunFlareOpacity: 0.32,
      sunUseAdditive: false,
    };
  }

  return {
    theme: visualTheme,
    isLight: false,
    containerBg: '#02050D',
    bgStartHex: '#02050D',
    bgEndHex: '#070B14',
    skyZenithHex: '#020510',
    skyHorizonHex: '#09152E',
    skyNebulaPrimaryHex: '#1D4ED8',
    skyNebulaSecondaryHex: '#4338CA',
    skyMilkyWayStrength: 0.72,
    starPrimaryHex: '#F8FAFC',
    starSecondaryHex: '#BAE6FD',
    starTertiaryHex: '#FDE68A',
    starOpacity: 0.94,
    starUseAdditive: true,
    orbitColorHex: '#94A3B8',
    orbitOpacity: 0.16,
    earthOrbitColorHex: '#38BDF8',
    earthOrbitOpacity: 0.46,
    asteroidColorHex: '#7A7269',
    asteroidAccentHex: '#A89F94',
    earthOceanStops: [
      '#071A3C',
      '#0C3166',
      '#134A8E',
      '#1A60B0',
      '#134A8E',
      '#0C3166',
      '#061634',
    ],
    earthCurrentBrightRgb: '56, 189, 248',
    earthCurrentDarkRgb: '5, 22, 52',
    earthGraticuleRgba: 'rgba(125, 211, 252, 0.14)',
    earthMistRgba: 'rgba(224, 242, 254, 0.48)',
    earthEmissiveStartHex: '#081E42',
    earthEmissiveEndHex: '#0A254E',
    earthTintStartHex: '#FFFFFF',
    earthTintEndHex: '#E8F4FF',
    earthAtmoHex: '#38BDF8',
    earthTwilightHex: '#FB923C',
    earthAtmoIntensity: 0.56,
    earthHaloIntensity: 0.48,
    earthBeaconHex: '#7DD3FC',
    warpStreakColors: ['#BAE6FD', '#FFFFFF', '#38BDF8'],
    warpUseAdditive: true,
    warpOpacityMax: 0.82,
    ambientSkyHex: 0x7cc4ff,
    ambientGroundHex: 0x061024,
    ambientIntensity: 0.48,
    keyLightIntensity: 1.1,
    sunPointIntensity: 3.9,
    sunCoronaOpacity: 0.98,
    sunRaysOpacity: 0.78,
    sunFlareOpacity: 0.56,
    sunUseAdditive: true,
  };
}

/**
 * The Sun sits at (0, 0, 0) with radius 6.4 in scene units.
 * All 9 classic planets orbit around it on ordered log-compressed radii so every
 * planet from Mercury to Pluto plus the Asteroid Belt is legible in the distant vista.
 */
export const SOLAR_SYSTEM_PLANETS: readonly SolarPlanetSpec[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    order: 1,
    orbitRadius: 12.5,
    radius: 0.62,
    angularSpeed: 2.35,
    initialAngle: 2.18,
    inclinationRad: 0.08,
    axialTiltRad: 0.03,
    spinSpeed: 0.35,
    baseColor: '#A1A6AE',
    secondaryColor: '#69707B',
    accentColor: '#D6DBE2',
    trailColor: '#CBD5E1',
  },
  {
    id: 'venus',
    name: 'Venus',
    order: 2,
    orbitRadius: 18.0,
    radius: 0.98,
    angularSpeed: 1.75,
    initialAngle: 4.18,
    inclinationRad: 0.05,
    axialTiltRad: 0.06,
    spinSpeed: -0.25,
    baseColor: '#E9C689',
    secondaryColor: '#C48A45',
    accentColor: '#FDE8BE',
    trailColor: '#FCD34D',
  },
  {
    id: 'earth',
    name: 'Earth',
    order: 3,
    orbitRadius: 25.0,
    radius: 1.32,
    angularSpeed: 0.92,
    initialAngle: -0.54,
    inclinationRad: 0.0,
    axialTiltRad: 0.22,
    spinSpeed: 1.65,
    baseColor: '#0E4C8A',
    secondaryColor: '#092B5A',
    accentColor: '#38BDF8',
    trailColor: '#38BDF8',
    isEarth: true,
  },
  {
    id: 'mars',
    name: 'Mars',
    order: 4,
    orbitRadius: 33.0,
    radius: 0.88,
    angularSpeed: 0.76,
    initialAngle: 1.05,
    inclinationRad: 0.04,
    axialTiltRad: 0.44,
    spinSpeed: 0.95,
    baseColor: '#CC5B33',
    secondaryColor: '#8B3116',
    accentColor: '#F4A378',
    trailColor: '#FB923C',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    order: 5,
    orbitRadius: 46.0,
    radius: 3.15,
    angularSpeed: 0.48,
    initialAngle: 2.68,
    inclinationRad: 0.03,
    axialTiltRad: 0.05,
    spinSpeed: 1.45,
    baseColor: '#D8AA7B',
    secondaryColor: '#9E623D',
    accentColor: '#F6E2C8',
    trailColor: '#FDBA74',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    order: 6,
    orbitRadius: 60.5,
    radius: 2.58,
    angularSpeed: 0.36,
    initialAngle: -1.72,
    inclinationRad: 0.045,
    axialTiltRad: 0.466,
    spinSpeed: 1.25,
    baseColor: '#E6D0A1',
    secondaryColor: '#B59663',
    accentColor: '#F7EBC9',
    trailColor: '#FDE68A',
    hasRings: true,
    ringInnerFactor: 1.38,
    ringOuterFactor: 2.52,
    ringColor: '#DEC79A',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    order: 7,
    orbitRadius: 74.0,
    radius: 1.72,
    angularSpeed: 0.25,
    initialAngle: 0.66,
    inclinationRad: 0.025,
    axialTiltRad: 1.48,
    spinSpeed: -0.9,
    baseColor: '#7BD8E6',
    secondaryColor: '#4BA4B8',
    accentColor: '#C7F6FC',
    trailColor: '#67E8F9',
    hasRings: true,
    ringInnerFactor: 1.42,
    ringOuterFactor: 1.74,
    ringColor: '#9AE6F2',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    order: 8,
    orbitRadius: 86.0,
    radius: 1.66,
    angularSpeed: 0.19,
    initialAngle: 3.62,
    inclinationRad: 0.035,
    axialTiltRad: 0.49,
    spinSpeed: 1.0,
    baseColor: '#2E62D4',
    secondaryColor: '#19378F',
    accentColor: '#74A9FF',
    trailColor: '#60A5FA',
  },
  {
    id: 'pluto',
    name: 'Pluto',
    order: 9,
    orbitRadius: 96.5,
    radius: 0.84,
    angularSpeed: 0.14,
    initialAngle: -2.42,
    inclinationRad: 0.2,
    axialTiltRad: 0.35,
    spinSpeed: 0.42,
    baseColor: '#D6C8B8',
    secondaryColor: '#8A7A6C',
    accentColor: '#F5EDE4',
    trailColor: '#CBD5E1',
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
 * Smooth, C²-windowed damped elastic arrival factor around 1.0.
 * As the camera finishes flying in toward Earth (g ∈ [0.56, HANDOFF_START_T]), inertial
 * momentum glides gently ~4.6% closer (Earth smoothly swells with a cushioned elastic feel),
 * then rebounds softly ~1.6% and settles to exact 1.000 right at HANDOFF_START_T so
 * countries immediately stream in with zero pause or separate step.
 */
export function computeElasticArrivalFactor(progress: number): number {
  const g = clamp01(progress);
  const start = 0.54;
  const end = HANDOFF_START_T;
  if (g <= start || g >= end) return 1;
  const u = (g - start) / (end - start);
  const fadeIn = smootherStep(clamp01(u / 0.22));
  const fadeOut = smootherStep(clamp01((1 - u) / 0.34));
  const window = fadeIn * fadeOut;
  const wave = -Math.sin(u * Math.PI * 2.15) * Math.exp(-u * 1.75) * 0.084;
  return Math.exp(wave * window);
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
 * Computes the Moon's 3D world position orbiting Earth.
 * Positioned so as the camera flies in toward Earth, the Moon glides cleanly into
 * frame at the upper-right / mid-distance, amplifying depth perception without occluding Earth.
 */
export function computeMoonWorldPosition(
  earthPos: Vec3Tuple,
  progress: number,
  extraSec = 0
): Vec3Tuple {
  const t = Math.max(0, Number.isFinite(progress) ? progress : 0);
  const elapsedSec = t * (SOLAR_INTRO_DURATION_MS / 1000) + Math.max(0, extraSec);
  const angle = -0.35 + elapsedSec * 0.26;
  const lx = Math.cos(angle) * MOON_ORBIT_RADIUS;
  const lzFlat = Math.sin(angle) * MOON_ORBIT_RADIUS;
  const ly = Math.sin(angle) * MOON_ORBIT_RADIUS * Math.sin(MOON_ORBIT_INCLINATION_RAD) + 0.32;
  const lz = lzFlat * Math.cos(MOON_ORBIT_INCLINATION_RAD);
  return {
    x: earthPos.x + lx,
    y: earthPos.y + ly,
    z: earthPos.z + lz,
  };
}

/**
 * Computes Earth's monotonically increasing eastward rotation angle (radians) and
 * instantaneous angular velocity (rad/sec).
 *
 * Earth spins energetically from afar (~1.55 rad/sec) so planetary motion is unmistakably alive,
 * then eases smoothly (via analytic integration of a smooth ramp) into a steady natural planetary
 * cruise speed (`EARTH_LOCK_SPIN_RAD_PER_SEC`) that flows seamlessly into continent assembly and
 * the Atlas Play auto-spin without ever slowing to zero or reversing!
 */
export const EARTH_LOCK_SPIN_RAD_PER_SEC = ATLAS_NATURAL_SPIN_RAD_PER_SEC * 2.2; // ~0.326 rad/sec visually smooth on pure ocean sphere
const EARTH_APPROACH_EXTRA_RAD_PER_SEC = 1.45;

export function computeEarthContinuousSpin(progress: number, extraSec = 0): {
  angleRad: number;
  velocityRadPerSec: number;
  speedFactor: number;
} {
  const g = clamp01(progress);
  const durSec = SOLAR_INTRO_DURATION_MS / 1000;
  const extra = Math.max(0, extraSec);

  // Smooth C¹ ramp-down of the extra approach spin across g ∈ [0.56, 0.80]
  // ω(g) = EARTH_LOCK_SPIN_RAD_PER_SEC + EARTH_APPROACH_EXTRA_RAD_PER_SEC * (1 - smoothStep((g - 0.56) / 0.24))
  // Analytic antiderivative of (1 - smoothStep(u)) = 1 - u^3 + 0.5*u^4 over [0, u]
  const rampStart = 0.56;
  const rampSpan = 0.24;

  let extraIntegralNorm = 0;
  if (g <= rampStart) {
    extraIntegralNorm = g;
  } else if (g < rampStart + rampSpan) {
    const u = (g - rampStart) / rampSpan;
    const smoothIntegral = u - u * u * u + 0.5 * u * u * u * u;
    extraIntegralNorm = rampStart + rampSpan * smoothIntegral;
  } else {
    // At u = 1: 1 - 1 + 0.5 = 0.5
    extraIntegralNorm = rampStart + rampSpan * 0.5;
  }

  const rampU = clamp01((g - rampStart) / rampSpan);
  const extraFactor = 1 - smoothStep(rampU);

  const baseAngle = (g * durSec + extra) * EARTH_LOCK_SPIN_RAD_PER_SEC;
  const approachBonusAngle = extraIntegralNorm * durSec * EARTH_APPROACH_EXTRA_RAD_PER_SEC;
  const angleRad = baseAngle + approachBonusAngle;
  const velocityRadPerSec =
    EARTH_LOCK_SPIN_RAD_PER_SEC +
    (extra > 0 ? 0 : EARTH_APPROACH_EXTRA_RAD_PER_SEC * extraFactor);

  return {
    angleRad,
    velocityRadPerSec,
    speedFactor: clamp01(
      (velocityRadPerSec - EARTH_LOCK_SPIN_RAD_PER_SEC) /
        Math.max(0.01, EARTH_APPROACH_EXTRA_RAD_PER_SEC)
    ),
  };
}

/**
 * Computes the exact perspective camera distance `d` from a sphere of radius `sphereRadius`
 * so its projected silhouette on screen matches `targetRadiusPx` in a viewport of `viewportHeight`.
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
 * matches GlobeAssemblyCanvas's exact center `(cx, cy)`.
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
    viewportHeight,
    centerOffsetPx = { x: 0, y: 0 },
  } = params;
  const safeH = Math.max(1, viewportHeight);
  const halfFovRad = (fovDeg * Math.PI) / 360;
  const worldPerPixel = (2 * cameraDistance * Math.tan(halfFovRad)) / safeH;

  const dxPx = centerOffsetPx.x;
  const dyPx = safeH * 0.005 + centerOffsetPx.y;

  return {
    rightShift: -dxPx * worldPerPixel,
    upShift: dyPx * worldPerPixel,
  };
}

/**
 * Evaluates the full synchronized Solar System -> Smooth Banked Elastic Fly-In -> Naturally Rotating Earth frame.
 *
 * Uses a SINGLE unbroken C²-continuous flight curve from t = 0 to t = 1 (zero piecewise jumps):
 *   - t = 0.00: Camera begins far out (~216+ units away) framing the radiant Sun, asteroid belt,
 *               ringed Saturn, glowing orbital trails, and Earth as a tiny blue marble in the distance.
 *   - t = 0.00 -> 0.76: Sweeping C² banked flight curve glides smoothly through the solar system
 *               toward Earth, growing the tiny blue marble into the full-size Atlas globe while
 *               passing Earth's orbiting Moon.
 *   - t = 0.60 -> 0.91: Silky damped elastic arrival cushions momentum into exact lockDist.
 *   - t = 0.91 -> 1.00: Seamless crossfade handoff into GlobeAssemblyCanvas as Earth keeps spinning naturally.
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

  // Phase classification (for external telemetry & UI state)
  let phase: SolarIntroPhase;
  if (g < PHASE_ORBIT_END) {
    phase = 'orbiting';
  } else if (g < PHASE_WARP_END) {
    phase = 'warp';
  } else {
    phase = 'earth-spin';
  }

  // Earth's & Moon's live orbital positions
  const earthPos = computePlanetPosition(EARTH_PLANET_SPEC, g, extraSec);
  const moonPos = computeMoonWorldPosition(earthPos, g, extraSec);

  // Exact locked camera distance at arrival so Earth matches AtlasMap's 3D globe pixel-for-pixel
  const lockDist = computeExactSphereCameraDistance({
    sphereRadius: EARTH_PLANET_SPEC.radius,
    fovDeg: BASE_CAMERA_FOV_DEG,
    viewportWidth: params.viewportWidth,
    viewportHeight: params.viewportHeight,
    zoom3d,
  });

  // Far-away starting distance: Earth starts as a very small glowing blue ball in the distance
  const startDist = Math.max(216, lockDist * 39);

  // Elevated three-quarter sweeping cosmic vista framing Sun + asteroid belt + all 9 orbits + tiny Earth
  const startDirLen = Math.hypot(0.18, 0.36, 0.915);
  const startDx = 0.18 / startDirLen;
  const startDy = 0.36 / startDirLen;
  const startDz = 0.915 / startDirLen;

  // Final locked camera offset relative to Earth so Sun illuminates Earth dramatically from upper-left
  const approachDirLen = Math.hypot(0.32, 0.16, 0.934);
  const approachDx = 0.32 / approachDirLen;
  const approachDy = 0.16 / approachDirLen;
  const approachDz = 0.934 / approachDirLen;

  // Single C²-continuous logarithmic flight zoom progression from far distance to exact lockDist (g: 0 -> 0.74)
  const flightU = clamp01(g / 0.74);
  const zoomCurve = 0.20 * smoothStep(flightU) + 0.80 * smootherStep(flightU);
  const baseLogDist = Math.exp(
    Math.log(Math.max(0.1, startDist)) * (1 - zoomCurve) +
      Math.log(Math.max(0.1, lockDist)) * zoomCurve
  );

  // Smooth elastic arrival multiplier (breathes slightly closer then cushions to exact 1.000 at HANDOFF_START_T)
  const elasticFactor = computeElasticArrivalFactor(g);
  const cameraDist = baseLogDist * elasticFactor;

  // Sweeping S-banked flight trajectory curving gracefully across the inner solar system
  const dirBlend = smootherStep(clamp01(g / 0.73));
  const arcSwing = Math.sin(dirBlend * Math.PI) * 0.145;
  const diveDip = Math.sin(dirBlend * Math.PI) * 0.055;
  let dx = startDx + (approachDx - startDx) * dirBlend - arcSwing;
  let dy = startDy + (approachDy - startDy) * dirBlend + diveDip;
  let dz = startDz + (approachDz - startDz) * dirBlend;
  const dLen = Math.hypot(dx, dy, dz) || 1;
  dx /= dLen;
  dy /= dLen;
  dz /= dLen;

  const cameraPos: Vec3Tuple = {
    x: earthPos.x + dx * cameraDist,
    y: earthPos.y + dy * cameraDist,
    z: earthPos.z + dz * cameraDist,
  };

  // Start framing both the radiant Sun and distant tiny Earth, then smoothly lock gaze onto Earth's center
  const establishTarget: Vec3Tuple = {
    x: earthPos.x * 0.56,
    y: -1.1,
    z: earthPos.z * 0.56,
  };
  const targetBlend = smootherStep(clamp01(g / 0.42));
  const cameraTarget: Vec3Tuple = {
    x: establishTarget.x + (earthPos.x - establishTarget.x) * targetBlend,
    y: establishTarget.y + (earthPos.y - establishTarget.y) * targetBlend,
    z: establishTarget.z + (earthPos.z - establishTarget.z) * targetBlend,
  };

  // Silky forward-flight FOV breath, banked camera roll, & starlight streaming during approach (0.14 -> PHASE_WARP_END)
  const speedWindow = clamp01((g - 0.14) / (PHASE_WARP_END - 0.14));
  const speedBell = g > 0.14 && g < PHASE_WARP_END ? Math.sin(Math.pow(speedWindow, 0.92) * Math.PI) : 0;
  const warpIntensity = clamp01(speedBell * speedBell);
  const fovDeg = BASE_CAMERA_FOV_DEG + (PEAK_WARP_FOV_DEG - BASE_CAMERA_FOV_DEG) * warpIntensity;

  // Subtle C² banked flight roll (leans ~5.4° into the sweeping turn, returns strictly to 0 before lock)
  const cameraRollRad = warpIntensity > 0 ? -0.095 * warpIntensity : 0;

  // Orbit lines & comet trails stay crisp during far-distance vista, then dissolve gently as we approach Earth
  const orbitLinesOpacity = 1 - smootherStep(clamp01((g - 0.18) / 0.34));

  // Staggered C² velvet fade-out for surrounding solar bodies so nothing ever snaps off:
  // Asteroid Belt & outer/inner planets dissolve softly as we sweep past them toward Earth,
  // the Sun dims gracefully as Earth fills our view, and Earth's Moon lingers gently then melts away before handoff.
  const asteroidBeltOpacity = 1 - smootherStep(clamp01((g - 0.24) / 0.34));
  const distantPlanetsOpacity = 1 - smootherStep(clamp01((g - 0.30) / 0.36));
  const sunOpacity = 1 - smootherStep(clamp01((g - 0.36) / 0.36));
  const moonFadeU = clamp01((g - 0.46) / 0.32);
  const moonOpacity = 1 - smootherStep(moonFadeU);

  // Subtle locator halo around tiny distant Earth so the eye immediately spots our destination
  const earthBeaconOpacity =
    (1 - smootherStep(clamp01((g - 0.24) / 0.20))) * smootherStep(clamp01(g / 0.09));

  // Continuous, strictly monotonic eastward Earth spin (never stalls or reverses)
  const spin = computeEarthContinuousSpin(g, extraSec);

  // Seamless handoff window: countries begin streaming in right at HANDOFF_START_T (exact bounce settle),
  // while SolarSystemIntroCanvas holds opaque until HANDOFF_FADE_START_T so GlobeAssemblyCanvas's matching
  // glossy sphere reaches 100% alpha on top with zero opacity dip before SolarSystemIntroCanvas fades out.
  const handoffStarted = g >= HANDOFF_START_T;
  const handoffFadeU = clamp01((g - HANDOFF_FADE_START_T) / (1 - HANDOFF_FADE_START_T));
  const canvasOpacity = extraSec > 0 ? 1 : 1 - smootherStep(handoffFadeU);
  const themeBackdropBlend = smootherStep(clamp01((g - 0.54) / 0.26));

  return {
    progress: g,
    phase,
    cameraPos,
    cameraTarget,
    cameraRollRad,
    fovDeg,
    warpIntensity,
    elasticFactor,
    orbitLinesOpacity,
    distantPlanetsOpacity,
    asteroidBeltOpacity,
    sunOpacity,
    moonOpacity,
    earthBeaconOpacity,
    earthPos,
    moonPos,
    earthSpinRad: spin.angleRad,
    earthSpinVelRadPerSec: spin.velocityRadPerSec,
    earthSpinSpeedFactor: spin.speedFactor,
    canvasOpacity,
    handoffStarted,
    themeBackdropBlend,
  };
}
