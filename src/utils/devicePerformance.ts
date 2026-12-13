/**
 * Adaptive mobile & thermal performance profiler for WebGL / 2D canvas engines.
 *
 * Calibrates DPR, frame pacing, procedural texture resolution, geometry density,
 * shader complexity, and WebGL powerPreference so desktop hardware gets crisp
 * 60fps fidelity while phones, tablets, and low-power devices stay cool, quiet,
 * and battery-friendly.
 */

export type ThermalTier = 'high' | 'balanced' | 'eco';

export interface DeviceThermalSignals {
  viewportWidth: number;
  isCoarsePointer: boolean;
  devicePixelRatio: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  saveData?: boolean;
  prefersReducedMotion?: boolean;
  isSoftwareGl?: boolean;
}

export interface ThermalPerformanceProfile {
  tier: ThermalTier;
  isMobileOrCompact: boolean;
  isTouchPrimary: boolean;
  /** Maximum devicePixelRatio to allocate for WebGL/2D drawing buffers. */
  maxDpr: number;
  /** Effective pixel ratio clamped to [1, maxDpr]. */
  effectiveDpr: number;
  /** Target frame cadence (60 on desktop, 30 on mobile, 24 on eco/software). */
  targetFps: number;
  /** Minimum ms between rendered frames (0 = uncapped vsync on high tier). */
  minFrameIntervalMs: number;
  /** Multiplier for procedural canvas texture dimensions (0.5 on mobile/eco, 1 on desktop). */
  textureScale: number;
  /** Multiplier for sphere/curve subdivision segment counts. */
  geometryScale: number;
  /** Multiplier for particle / star / asteroid instance counts. */
  particleScale: number;
  /** WebGL context powerPreference hint. */
  powerPreference: WebGLPowerPreference;
  /** Whether MSAA antialiasing should be requested on context creation. */
  antialias: boolean;
  /** Whether continuous pointer-hover raycasting should run (disabled on touch). */
  enableHoverRaycast: boolean;
  /** Whether multi-octave procedural fragment shaders should run at full detail. */
  enableComplexShaders: boolean;
  /** Minimum ms between dynamic canvas-to-GPU heatmap texture uploads. */
  heatmapUploadIntervalMs: number;
  /** Maximum anisotropic filtering level. */
  maxAnisotropy: number;
  prefersReducedMotion: boolean;
}

export function computeThermalPerformanceProfile(
  signals: DeviceThermalSignals
): ThermalPerformanceProfile {
  const viewportWidth = Number.isFinite(signals.viewportWidth)
    ? Math.max(320, signals.viewportWidth)
    : 1280;
  const dpr = Number.isFinite(signals.devicePixelRatio)
    ? Math.max(1, signals.devicePixelRatio)
    : 1;
  const isCoarsePointer = Boolean(signals.isCoarsePointer);
  const isCompactViewport = viewportWidth < 900;
  const isMobileOrCompact = isCoarsePointer || isCompactViewport;
  const isSoftwareGl = Boolean(signals.isSoftwareGl);
  const prefersReducedMotion = Boolean(signals.prefersReducedMotion);
  const saveData = Boolean(signals.saveData);
  const cores =
    typeof signals.hardwareConcurrency === 'number' && signals.hardwareConcurrency > 0
      ? signals.hardwareConcurrency
      : 6;
  const memoryGb =
    typeof signals.deviceMemoryGb === 'number' && signals.deviceMemoryGb > 0
      ? signals.deviceMemoryGb
      : 8;

  const isLowSpecDevice = cores <= 4 || memoryGb <= 4 || saveData;

  let tier: ThermalTier;
  if (isSoftwareGl || prefersReducedMotion || (isMobileOrCompact && isLowSpecDevice)) {
    tier = 'eco';
  } else if (isMobileOrCompact || isLowSpecDevice) {
    tier = 'balanced';
  } else {
    tier = 'high';
  }

  if (tier === 'eco') {
    const maxDpr = 1;
    return {
      tier,
      isMobileOrCompact,
      isTouchPrimary: isCoarsePointer,
      maxDpr,
      effectiveDpr: Math.min(dpr, maxDpr),
      targetFps: isSoftwareGl ? 24 : 28,
      minFrameIntervalMs: isSoftwareGl ? 40 : 34,
      textureScale: 0.5,
      geometryScale: 0.58,
      particleScale: 0.42,
      powerPreference: 'low-power',
      antialias: false,
      enableHoverRaycast: !isCoarsePointer,
      enableComplexShaders: false,
      heatmapUploadIntervalMs: 170,
      maxAnisotropy: 1,
      prefersReducedMotion,
    };
  }

  if (tier === 'balanced') {
    const maxDpr = isCoarsePointer ? 1.25 : 1.5;
    return {
      tier,
      isMobileOrCompact,
      isTouchPrimary: isCoarsePointer,
      maxDpr,
      effectiveDpr: Math.min(dpr, maxDpr),
      targetFps: isCoarsePointer ? 32 : 45,
      minFrameIntervalMs: isCoarsePointer ? 30 : 21,
      textureScale: 0.5,
      geometryScale: 0.72,
      particleScale: 0.55,
      powerPreference: 'low-power',
      antialias: !isCoarsePointer,
      enableHoverRaycast: !isCoarsePointer,
      enableComplexShaders: false,
      heatmapUploadIntervalMs: 120,
      maxAnisotropy: 2,
      prefersReducedMotion,
    };
  }

  const maxDpr = 2;
  return {
    tier: 'high',
    isMobileOrCompact: false,
    isTouchPrimary: false,
    maxDpr,
    effectiveDpr: Math.min(dpr, maxDpr),
    targetFps: 60,
    minFrameIntervalMs: 0,
    textureScale: 1,
    geometryScale: 1,
    particleScale: 1,
    powerPreference: 'high-performance',
    antialias: true,
    enableHoverRaycast: true,
    enableComplexShaders: true,
    heatmapUploadIntervalMs: 52,
    maxAnisotropy: 8,
    prefersReducedMotion: false,
  };
}

/**
 * Inspects current browser hardware & viewport hints and returns a thermal-safe
 * rendering budget. Safe to call in SSR / Node test environments.
 */
export function detectThermalPerformanceProfile(
  isSoftwareGl: boolean = false
): ThermalPerformanceProfile {
  if (typeof window === 'undefined') {
    return computeThermalPerformanceProfile({
      viewportWidth: 1280,
      isCoarsePointer: false,
      devicePixelRatio: 1,
      isSoftwareGl,
    });
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };

  const isCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return computeThermalPerformanceProfile({
    viewportWidth: window.innerWidth || 1280,
    isCoarsePointer,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemoryGb: nav.deviceMemory,
    saveData: nav.connection?.saveData,
    prefersReducedMotion,
    isSoftwareGl,
  });
}

/**
 * Scales a sphere/geometry segment count safely with a minimum floor.
 */
/** Phones and weak devices start on the flat map instead of the WebGL globe. */
export function prefersLiteMap(signals: DeviceThermalSignals): boolean {
  const small = signals.viewportWidth < 768;
  const cores =
    typeof signals.hardwareConcurrency === 'number' && signals.hardwareConcurrency > 0
      ? signals.hardwareConcurrency
      : 8;
  const memory =
    typeof signals.deviceMemoryGb === 'number' && signals.deviceMemoryGb > 0
      ? signals.deviceMemoryGb
      : 8;
  return Boolean(signals.prefersReducedMotion || small || cores <= 4 || memory <= 4);
}

export function shouldPreferLiteMap(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return prefersLiteMap({
    viewportWidth: window.innerWidth || 1280,
    isCoarsePointer: false,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemoryGb: nav.deviceMemory,
    prefersReducedMotion:
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
}

export function scaleSegments(base: number, scale: number, min: number = 8): number {
  return Math.max(min, Math.round(base * scale));
}
