/**
 * Pure, frame-rate-independent touch gesture & momentum scrolling physics
 * tuned specifically for mobile interaction inside the 3D orthographic globe container.
 */

export type PointerInputKind = 'touch' | 'mouse' | 'pen';

export interface TouchSample {
  x: number;
  y: number;
  t: number;
}

export interface ReleaseVelocity {
  vx: number;
  vy: number;
}

export interface GlobeMomentumStepInput {
  rotation: [number, number, number];
  velocityPxPerMs: { x: number; y: number };
  dtMs: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom3d: number;
  pointerType: PointerInputKind;
}

export interface GlobeMomentumStepResult {
  rotation: [number, number, number];
  velocityPxPerMs: { x: number; y: number };
  active: boolean;
}

export const GLOBE_ZOOM_MIN = 0.65;
export const GLOBE_ZOOM_MAX = 4.5;
export const GLOBE_ZOOM_RUBBER_MIN = 0.54;
export const GLOBE_ZOOM_RUBBER_MAX = 5.05;

export const GLOBE_LAT_SOFT_LIMIT = 68;
export const GLOBE_LAT_HARD_LIMIT = 76;

export const TOUCH_SLOP_PX = 9;
export const MOUSE_SLOP_PX = 4;

export const DOUBLE_TAP_MAX_INTERVAL_MS = 290;
export const DOUBLE_TAP_MAX_DISTANCE_PX = 30;

const VELOCITY_WINDOW_MS = 105;
const STALE_PAUSE_MS = 115;
const LIFTOFF_STALL_MS = 28;
const MAX_TOUCH_SPEED_PX_MS = 2.85;
const MAX_MOUSE_SPEED_PX_MS = 2.1;

/**
 * Returns the Euclidean movement threshold (px) before a pointer press transitions
 * from a tap into a globe drag. Touch uses a slightly larger slop so natural
 * fingertip pad wobble never swallows country selection taps.
 */
export function getDragSlopPx(pointerType: string | undefined): number {
  return pointerType === 'touch' ? TOUCH_SLOP_PX : MOUSE_SLOP_PX;
}

export function isWithinTapSlop(dx: number, dy: number, pointerType: string | undefined): boolean {
  const slop = getDragSlopPx(pointerType);
  return dx * dx + dy * dy <= slop * slop;
}

/**
 * Computes degrees-per-pixel rotation sensitivity calibrated to the rendered
 * orthographic globe radius so the surface under the user's finger tracks ~1:1
 * across compact phones, tablets, and large desktop monitors.
 */
export function computeGlobeDragSensitivity(
  viewportWidth: number,
  viewportHeight: number,
  zoom3d: number,
  pointerType: PointerInputKind = 'touch'
): number {
  const minDim = Math.max(180, Math.min(viewportWidth, viewportHeight));
  const renderedRadiusPx = Math.max(84, minDim * 0.4 * Math.max(0.55, zoom3d));
  const trueArcDegPerPx = 180 / (Math.PI * renderedRadiusPx);
  // Subtle ergonomic boost so a single comfortable thumb sweep spans ~120–140° on phones
  const boost = pointerType === 'touch' ? 1.18 : 1.08;
  return trueArcDegPerPx * boost;
}

/**
 * Applies smooth progressive polar resistance beyond +/-68° latitude so dragging
 * toward the North/South pole cushions organically up to +/-76° instead of
 * colliding with a harsh flat stop.
 */
export function applyPolarResistance(rawPhi: number): number {
  const abs = Math.abs(rawPhi);
  if (abs <= GLOBE_LAT_SOFT_LIMIT) return rawPhi;
  const excess = abs - GLOBE_LAT_SOFT_LIMIT;
  const maxExtra = GLOBE_LAT_HARD_LIMIT - GLOBE_LAT_SOFT_LIMIT;
  // Hyperbolic rubber-band curve: slope = 1 at soft limit, asymptotically approaching hard limit
  const dampedExtra = (maxExtra * excess) / (excess + maxExtra * 1.45);
  return Math.sign(rawPhi) * (GLOBE_LAT_SOFT_LIMIT + dampedExtra);
}

/**
 * Applies subtle elastic rubber-band resistance when 2-finger pinching past
 * [GLOBE_ZOOM_MIN, GLOBE_ZOOM_MAX], allowing natural tactile feedback before
 * smoothly springing back inside bounds upon finger lift.
 */
export function applyZoomRubberBand(rawZoom: number): number {
  if (rawZoom < GLOBE_ZOOM_MIN) {
    const deficit = GLOBE_ZOOM_MIN - rawZoom;
    const maxUnder = GLOBE_ZOOM_MIN - GLOBE_ZOOM_RUBBER_MIN;
    const damped = (maxUnder * deficit) / (deficit + maxUnder * 1.6);
    return GLOBE_ZOOM_MIN - damped;
  }
  if (rawZoom > GLOBE_ZOOM_MAX) {
    const excess = rawZoom - GLOBE_ZOOM_MAX;
    const maxOver = GLOBE_ZOOM_RUBBER_MAX - GLOBE_ZOOM_MAX;
    const damped = (maxOver * excess) / (excess + maxOver * 1.6);
    return GLOBE_ZOOM_MAX + damped;
  }
  return rawZoom;
}

export function clampGlobeZoom(zoom: number): number {
  return Math.max(GLOBE_ZOOM_MIN, Math.min(GLOBE_ZOOM_MAX, zoom));
}

/**
 * Computes a frame-rate-independent, lift-off-resilient release velocity (px/ms)
 * from recent timestamped pointer samples (~105ms sliding window).
 */
export function computeTouchReleaseVelocity(
  samples: readonly TouchSample[],
  releaseTimeMs: number,
  pointerType: PointerInputKind = 'touch'
): ReleaseVelocity {
  if (samples.length < 2) return { vx: 0, vy: 0 };

  const latest = samples[samples.length - 1];
  // User held finger still before lifting — zero momentum
  if (releaseTimeMs - latest.t > STALE_PAUSE_MS) {
    return { vx: 0, vy: 0 };
  }

  const cutoff = releaseTimeMs - VELOCITY_WINDOW_MS;
  const recent: TouchSample[] = [];
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    if (s.t >= cutoff || recent.length < 2) {
      recent.push(s);
    } else {
      break;
    }
  }
  recent.reverse();

  // Discard a final near-zero fingertip lift-off stall sample if meaningful motion just preceded it
  let endIdx = recent.length - 1;
  if (endIdx >= 2) {
    const last = recent[endIdx];
    const prev = recent[endIdx - 1];
    const dtLast = last.t - prev.t;
    const distLast = Math.hypot(last.x - prev.x, last.y - prev.y);
    if (dtLast <= LIFTOFF_STALL_MS && distLast < 1.25 && releaseTimeMs - prev.t <= 75) {
      endIdx -= 1;
    }
  }

  let weightedVx = 0;
  let weightedVy = 0;
  let weightSum = 0;
  const endTime = recent[endIdx].t;

  for (let i = 1; i <= endIdx; i++) {
    const a = recent[i - 1];
    const b = recent[i];
    const dt = b.t - a.t;
    if (dt < 1.5) continue;
    const segVx = (b.x - a.x) / dt;
    const segVy = (b.y - a.y) / dt;
    // Exponentially favor the most recent segments while smoothing sensor jitter
    const ageMs = Math.max(0, endTime - b.t);
    const w = Math.exp(-ageMs / 42) * Math.min(20, dt);
    weightedVx += segVx * w;
    weightedVy += segVy * w;
    weightSum += w;
  }

  if (weightSum <= 0) return { vx: 0, vy: 0 };

  let vx = weightedVx / weightSum;
  let vy = weightedVy / weightSum;

  // Natural subtle flick amplification for touch gestures (feels responsive like native iOS/Android maps)
  const speed = Math.hypot(vx, vy);
  if (pointerType === 'touch' && speed > 0.22) {
    const flickGain = 1 + Math.min(0.28, (speed - 0.22) * 0.22);
    vx *= flickGain;
    vy *= flickGain;
  }

  const maxSpeed = pointerType === 'touch' ? MAX_TOUCH_SPEED_PX_MS : MAX_MOUSE_SPEED_PX_MS;
  const finalSpeed = Math.hypot(vx, vy);
  if (finalSpeed > maxSpeed && finalSpeed > 0) {
    const scale = maxSpeed / finalSpeed;
    vx *= scale;
    vy *= scale;
  }

  const stopThreshold = pointerType === 'touch' ? 0.032 : 0.04;
  if (Math.hypot(vx, vy) < stopThreshold) {
    return { vx: 0, vy: 0 };
  }

  return { vx, vy };
}

/**
 * Advances one frame of physical 3D globe momentum scrolling + gentle polar
 * elastic rebound back inside [-68°, +68°].
 */
export function stepGlobeMomentum({
  rotation,
  velocityPxPerMs,
  dtMs,
  viewportWidth,
  viewportHeight,
  zoom3d,
  pointerType,
}: GlobeMomentumStepInput): GlobeMomentumStepResult {
  const dt = Math.min(48, Math.max(4, dtMs));
  const sensitivity = computeGlobeDragSensitivity(
    viewportWidth,
    viewportHeight,
    zoom3d,
    pointerType
  );

  // Frame-rate-independent exponential decay (iOS/Android-grade ~360ms time constant for touch)
  const decayTauMs = pointerType === 'touch' ? 360 : 250;
  const decay = Math.exp(-dt / decayTauMs);
  // Exact integral of v0 * exp(-t / tau) over [0, dt] for identical travel distance at 60Hz & 120Hz
  const effectiveDt = decayTauMs * (1 - decay);

  let vx = velocityPxPerMs.x;
  let vy = velocityPxPerMs.y;

  const nextLambda = rotation[0] + vx * effectiveDt * sensitivity;
  let nextPhi = rotation[1] - vy * effectiveDt * sensitivity;

  // Softly damp vertical momentum near poles and smoothly spring back if over-pulled past ±68°
  if (Math.abs(nextPhi) > GLOBE_LAT_SOFT_LIMIT) {
    const clampedTarget = Math.sign(nextPhi) * GLOBE_LAT_SOFT_LIMIT;
    const springAlpha = 1 - Math.exp(-dt / 95);
    nextPhi = nextPhi + (clampedTarget - nextPhi) * springAlpha;
    nextPhi = Math.max(-GLOBE_LAT_HARD_LIMIT, Math.min(GLOBE_LAT_HARD_LIMIT, nextPhi));
    // Bleed off outward vertical momentum rapidly when entering polar cushion
    if (Math.sign(-vy) === Math.sign(nextPhi)) {
      vy *= Math.exp(-dt / 55);
    }
  }

  vx *= decay;
  vy *= decay;

  const stopSpeed = 0.011;
  const stillGliding = Math.hypot(vx, vy) > stopSpeed;
  const stillRebounding = Math.abs(nextPhi) > GLOBE_LAT_SOFT_LIMIT + 0.08;

  if (!stillGliding) {
    vx = 0;
    vy = 0;
  }
  if (!stillRebounding && Math.abs(nextPhi) > GLOBE_LAT_SOFT_LIMIT) {
    nextPhi = Math.sign(nextPhi) * GLOBE_LAT_SOFT_LIMIT;
  }

  return {
    rotation: [nextLambda, nextPhi, 0],
    velocityPxPerMs: { x: vx, y: vy },
    active: stillGliding || stillRebounding,
  };
}

/**
 * Checks whether a touch tap qualifies as a clean mobile double-tap-to-zoom gesture.
 */
export function isDoubleTapGesture(
  prevTap: { x: number; y: number; t: number } | null,
  nextTap: { x: number; y: number; t: number }
): boolean {
  if (!prevTap) return false;
  const dt = nextTap.t - prevTap.t;
  if (dt <= 10 || dt > DOUBLE_TAP_MAX_INTERVAL_MS) return false;
  const dist = Math.hypot(nextTap.x - prevTap.x, nextTap.y - prevTap.y);
  return dist <= DOUBLE_TAP_MAX_DISTANCE_PX;
}
