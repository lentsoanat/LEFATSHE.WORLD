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

export interface ParsedMetricString {
  prefix: string;
  value: number;
  decimals: number;
  useGrouping: boolean;
  suffix: string;
  showPlus: boolean;
}

const STANDALONE_YEAR_RE = /^(19|20)\d{2}$/;
const FORMATTED_METRIC_RE =
  /^([+-]?)([$€£¥]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(.*)$/;
const ALLOWED_NUMERIC_DENOMINATOR_RE =
  /^\s*\/\s*(?:10|100|1,000|1000|100k|100,000|1M)(?:\s+[^\d]*)?$/;

/**
 * Parses a single formatted statistical string (e.g. "$27.36T", "+4.3%", "$81,695",
 * "78.6 yrs", "62.4 / 100", "9,833,520 km²") into numeric + formatting components
 * so it can animate smoothly and format identically to the target string.
 * Returns null for non-numeric text, calendar years, or multi-number strings.
 */
export function parseFormattedMetricValue(raw: string): ParsedMetricString | null {
  const trimmed = raw.trim();
  if (!trimmed || STANDALONE_YEAR_RE.test(trimmed)) return null;

  const match = FORMATTED_METRIC_RE.exec(trimmed);
  if (!match) return null;

  const [, signToken, currencyPrefix, intPart, fracPart = '', suffix = ''] = match;

  // Reject strings whose suffix contains extra ASCII digits (e.g. ranges "15–24", dates,
  // or "(2024)"), except explicit score denominators like " / 100".
  if (/\d/.test(suffix) && !ALLOWED_NUMERIC_DENOMINATOR_RE.test(suffix)) {
    return null;
  }

  const numericStr = `${intPart.replace(/,/g, '')}${fracPart ? `.${fracPart}` : ''}`;
  const magnitude = Number(numericStr);
  if (!Number.isFinite(magnitude)) return null;

  const value = signToken === '-' ? -magnitude : magnitude;
  return {
    prefix: currencyPrefix,
    value,
    decimals: fracPart.length,
    useGrouping: intPart.includes(','),
    suffix,
    showPlus: signToken === '+',
  };
}

/**
 * Formats an interpolated numeric value back into the exact style of a parsed metric string.
 * Eliminates "-0" artifacts during zero crossings.
 */
export function formatParsedMetricValue(
  parsed: ParsedMetricString,
  currentValue: number
): string {
  if (!Number.isFinite(currentValue)) return '';

  const factor = Math.pow(10, parsed.decimals);
  const rounded = Math.round(currentValue * factor) / factor;
  const normalized = Object.is(rounded, -0) || Math.abs(rounded) < 1e-12 ? 0 : rounded;

  const sign =
    normalized < 0 ? '-' : normalized > 0 && parsed.showPlus ? '+' : '';
  const absVal = Math.abs(normalized);

  const formattedNum = parsed.useGrouping
    ? absVal.toLocaleString('en-US', {
        minimumFractionDigits: parsed.decimals,
        maximumFractionDigits: parsed.decimals,
      })
    : absVal.toFixed(parsed.decimals);

  return `${sign}${parsed.prefix}${formattedNum}${parsed.suffix}`;
}

