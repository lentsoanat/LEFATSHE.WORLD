export interface Point2D {
  x: number;
  y: number;
}

export interface FlightArcSample {
  /** Elevated aircraft position in SVG map coordinates */
  aircraft: Point2D;
  /** Unlifted surface shadow position directly beneath the aircraft */
  shadow: Point2D;
  /** Heading angle in degrees (0 = pointing east/+X, 90 = south/+Y) */
  headingDeg: number;
  /** Normalized altitude curve 0..1 (peaks at 1 at mid-flight progress = 0.5) */
  altitudeFactor: number;
  /** Flight phase label for telemetry HUD */
  phase: 'Climbing' | 'Cruising' | 'Approaching' | 'Arrived';
  /** SVG path string for full elevated trajectory arc */
  fullArcPath: string;
  /** SVG path string for subtle unlifted ground shadow path */
  groundShadowPath: string;
  /** SVG path string for luminous contrail behind the aircraft */
  contrailPath: string;
  /** SVG path string for completed portion of the arc */
  completedPath: string;
  /** Start and end screen points for departure/arrival beacons */
  origin: Point2D;
  destination: Point2D;
}

/**
 * Smoothly samples a continuous point along a polyline at normalized t in [0, 1],
 * eliminating discrete vertex jumping during 60fps camera/aircraft flights.
 */
export function interpolatePolylineContinuous(
  pts: ReadonlyArray<[number, number]>,
  t: number
): { point: Point2D; tangent: Point2D } | null {
  if (pts.length === 0) return null;
  if (pts.length === 1) {
    return {
      point: { x: pts[0][0], y: pts[0][1] },
      tangent: { x: 1, y: 0 },
    };
  }

  const clamped = Math.max(0, Math.min(1, t));
  const maxIdx = pts.length - 1;
  const scaled = clamped * maxIdx;
  const i0 = Math.min(maxIdx - 1, Math.floor(scaled));
  const i1 = i0 + 1;
  const frac = scaled - i0;

  const p0 = pts[i0];
  const p1 = pts[i1];
  const x = p0[0] + (p1[0] - p0[0]) * frac;
  const y = p0[1] + (p1[1] - p0[1]) * frac;

  // Compute smoothed tangent across neighboring vertices so heading never jitters
  const prevIdx = Math.max(0, i0 - 1);
  const nextIdx = Math.min(maxIdx, i1 + 1);
  let tx = pts[nextIdx][0] - pts[prevIdx][0];
  let ty = pts[nextIdx][1] - pts[prevIdx][1];
  const len = Math.hypot(tx, ty);
  if (len < 1e-4) {
    tx = p1[0] - p0[0];
    ty = p1[1] - p0[1];
  }

  return {
    point: { x, y },
    tangent: { x: tx, y: ty },
  };
}

/**
 * Converts a 2D tangent vector into SVG rotation degrees (0 = pointing right/+X).
 */
export function computeHeadingDegrees(dx: number, dy: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) {
    return 0;
  }
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/**
 * Computes the complete elevated flyover geometry, ground shadow, continuous aircraft pose,
 * and fading contrail for a given sequence of projected great-circle points and progress 0..1.
 */
export function buildFlightArcFrame(
  projectedPts: ReadonlyArray<[number, number]>,
  progress: number,
  options: {
    /** Maximum perpendicular/vertical lift in map SVG units at mid-flight (0 in 3D spherical mode) */
    maxLiftPx?: number;
    /** Trail fraction behind aircraft (default 0.28) */
    trailSpan?: number;
  } = {}
): FlightArcSample | null {
  if (projectedPts.length < 2) return null;

  const clamped = Math.max(0, Math.min(1, progress));
  const trailSpan = options.trailSpan ?? 0.28;
  const n = projectedPts.length;
  const originPt = projectedPts[0];
  const destPt = projectedPts[n - 1];
  const chordLen = Math.hypot(destPt[0] - originPt[0], destPt[1] - originPt[1]);

  // Lift scales gracefully with chord length and caps cleanly so short hops stay grounded
  const lift = options.maxLiftPx !== undefined
    ? options.maxLiftPx
    : Math.min(72, Math.max(14, chordLen * 0.16));

  const liftedPts: Array<[number, number]> = projectedPts.map(([px, py], idx) => {
    const u = idx / (n - 1);
    const arch = Math.sin(u * Math.PI);
    return [px, py - arch * lift];
  });

  const toPath = (list: ReadonlyArray<[number, number]>): string => {
    if (list.length < 2) return '';
    return list
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
      .join(' ');
  };

  const aircraftSample = interpolatePolylineContinuous(liftedPts, clamped);
  const shadowSample = interpolatePolylineContinuous(projectedPts, clamped);
  if (!aircraftSample || !shadowSample) return null;

  // Build continuous contrail samples from max(0, clamped - trailSpan) to clamped
  const trailStart = Math.max(0, clamped - trailSpan);
  const trailSteps = 14;
  const contrailPts: Array<[number, number]> = [];
  for (let i = 0; i <= trailSteps; i++) {
    const u = trailStart + ((clamped - trailStart) * i) / trailSteps;
    const s = interpolatePolylineContinuous(liftedPts, u);
    if (s) contrailPts.push([s.point.x, s.point.y]);
  }

  // Build completed portion from 0 to clamped
  const completedSteps = Math.max(2, Math.round(clamped * 28));
  const completedPts: Array<[number, number]> = [];
  for (let i = 0; i <= completedSteps; i++) {
    const u = (clamped * i) / completedSteps;
    const s = interpolatePolylineContinuous(liftedPts, u);
    if (s) completedPts.push([s.point.x, s.point.y]);
  }

  const altitudeFactor = Math.sin(clamped * Math.PI);
  const phase: FlightArcSample['phase'] =
    clamped >= 0.96
      ? 'Arrived'
      : clamped < 0.24
        ? 'Climbing'
        : clamped < 0.76
          ? 'Cruising'
          : 'Approaching';

  return {
    aircraft: aircraftSample.point,
    shadow: shadowSample.point,
    headingDeg: computeHeadingDegrees(aircraftSample.tangent.x, aircraftSample.tangent.y),
    altitudeFactor,
    phase,
    fullArcPath: toPath(liftedPts),
    groundShadowPath: toPath(projectedPts),
    contrailPath: toPath(contrailPts),
    completedPath: toPath(completedPts),
    origin: { x: originPt[0], y: originPt[1] },
    destination: { x: destPt[0], y: destPt[1] },
  };
}

/**
 * Computes the new 2D pan offset needed to keep the geographic point under `cursor`
 * anchored in place when zooming from `currentZoom` to `nextZoom`.
 *
 * Matches the AtlasMap SVG transform:
 *   screen = center + pan + (mapPt - center) * zoom
 */
export function computeCursorAnchoredPan(params: {
  cursorX: number;
  cursorY: number;
  viewportWidth: number;
  viewportHeight: number;
  currentPanX: number;
  currentPanY: number;
  currentZoom: number;
  nextZoom: number;
}): Point2D {
  const {
    cursorX,
    cursorY,
    viewportWidth,
    viewportHeight,
    currentPanX,
    currentPanY,
    currentZoom,
    nextZoom,
  } = params;

  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const safeCurZoom = Math.max(0.01, currentZoom);
  const ratio = nextZoom / safeCurZoom;

  // Keep screen point S fixed:
  // S - cx - pan_new = (S - cx - pan_old) * (nextZoom / currentZoom)
  const nextPanX = cursorX - cx - (cursorX - cx - currentPanX) * ratio;
  const nextPanY = cursorY - cy - (cursorY - cy - currentPanY) * ratio;

  return { x: nextPanX, y: nextPanY };
}

/**
 * Shortest distance in pixels from point (px, py) to a polyline, used for
 * responsive interactive hover & click hit-testing of active trade/aviation corridors.
 */
export function distanceToPolylinePx(
  px: number,
  py: number,
  pts: ReadonlyArray<[number, number]>,
  maxSegmentJumpPx = 360
): number {
  if (pts.length < 2) return Infinity;
  let minSq = Infinity;

  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0];
    const ay = pts[i - 1][1];
    const bx = pts[i][0];
    const by = pts[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const segLenSq = dx * dx + dy * dy;
    if (segLenSq > maxSegmentJumpPx * maxSegmentJumpPx) continue; // skip antimeridian wrap

    let t = 0;
    if (segLenSq > 1e-6) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / segLenSq));
    }
    const projX = ax + t * dx;
    const projY = ay + t * dy;
    const dSq = (px - projX) * (px - projX) + (py - projY) * (py - projY);
    if (dSq < minSq) minSq = dSq;
  }

  return Math.sqrt(minSq);
}
