/**
 * Pure easing and interpolation helpers for smooth regional KPI count-up animations.
 */

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Smooth ease-out cubic curve: starts briskly and decelerates cleanly into the target value.
 */
export function easeOutCubic(progress: number): number {
  const t = clampProgress(progress);
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Interpolates between startValue and targetValue using easeOutCubic.
 * Guarantees exact startValue at progress <= 0 and exact targetValue at progress >= 1.
 */
export function interpolateMetricValue(
  startValue: number,
  targetValue: number,
  rawProgress: number
): number {
  if (!Number.isFinite(targetValue)) return 0;
  if (!Number.isFinite(startValue)) return targetValue;

  const t = clampProgress(rawProgress);
  if (t <= 0) return startValue;
  if (t >= 1) return targetValue;

  const eased = easeOutCubic(t);
  return startValue + (targetValue - startValue) * eased;
}

/**
 * Resolves the starting numeric value for a KPI transition:
 * - When switching geographic scope (region or subregion), counts up cleanly from 0
 *   so every region change has an unmistakable upward numerical motion regardless of
 *   whether the new region's metric is larger or smaller than the previous one.
 * - Within the same geographic scope (e.g., live refresh), interpolates smoothly from
 *   the previous displayed value.
 */
export function resolveCountUpStartValue(
  previousValue: number | null,
  _targetValue: number,
  scopeChanged: boolean
): number {
  if (scopeChanged) return 0;
  if (previousValue === null || !Number.isFinite(previousValue)) return 0;
  return previousValue;
}

/**
 * Determines whether a count-up animation should run or snap immediately to target.
 */
export function shouldAnimateCountUp(
  startValue: number,
  targetValue: number,
  prefersReducedMotion: boolean
): boolean {
  if (prefersReducedMotion) return false;
  if (!Number.isFinite(startValue) || !Number.isFinite(targetValue)) return false;
  return Math.abs(targetValue - startValue) > 1e-9;
}
