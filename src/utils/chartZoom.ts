/**
 * Pure interactive chart date-range & zoom math for CountryDrawer GDP and Labor charts.
 * Supports quick date presets (12M, 3Y, 5Y, 10Y, All), brush scrubbing, drag-to-zoom,
 * step zoom in/out, and live period-over-period delta / CAGR statistics.
 */

export type ChartDatePreset = '12m' | '3y' | '5y' | '10y' | 'all';

export interface ChartDatePresetOption {
  id: ChartDatePreset;
  label: string;
  description: string;
}

export const CHART_DATE_PRESETS: ChartDatePresetOption[] = [
  { id: '12m', label: '12M', description: 'Latest 12-month trajectory window' },
  { id: '3y', label: '3Y', description: 'Last 3 reporting years' },
  { id: '5y', label: '5Y', description: 'Last 5 reporting years' },
  { id: '10y', label: '10Y', description: 'Last 10 reporting years' },
  { id: 'all', label: 'All', description: 'Full available multi-year history' },
];

export interface AnnualChartRow {
  year: number;
  label: string;
  [key: string]: number | string | null | undefined;
}

export interface ZoomSeriesResult<T extends AnnualChartRow> {
  rows: T[];
  isInterpolated12m: boolean;
  anchorSpanLabel: string | null;
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Slices an ascending annual time series according to the selected date preset.
 * For `12m`, builds a 12-month trajectory across the latest observed year anchored
 * strictly between the prior-year and latest-year official World Bank annual observations.
 */
export function buildPresetChartSeries<T extends AnnualChartRow>(
  annualRows: T[],
  preset: ChartDatePreset,
  numericKeys: string[]
): ZoomSeriesResult<T> {
  if (annualRows.length === 0) {
    return { rows: [], isInterpolated12m: false, anchorSpanLabel: null };
  }

  const sorted = [...annualRows].sort((a, b) => a.year - b.year);
  const latestYear = sorted[sorted.length - 1].year;

  if (preset === 'all') {
    return { rows: sorted, isInterpolated12m: false, anchorSpanLabel: null };
  }

  if (preset === '12m') {
    if (sorted.length < 2) {
      return { rows: sorted, isInterpolated12m: false, anchorSpanLabel: null };
    }
    const prev = sorted[sorted.length - 2];
    const curr = sorted[sorted.length - 1];
    const monthlyRows: T[] = [];

    for (let m = 0; m < 12; m++) {
      // Map 12 monthly ticks smoothly from prev annual anchor -> curr annual anchor
      const rawT = (m + 1) / 12;
      const easedT = smoothstep(rawT);
      const nextRow: Record<string, number | string | null | undefined> = {
        ...curr,
        year: curr.year,
        label: `${MONTH_ABBR[m]} '${String(curr.year).slice(-2)}`,
      };

      for (const key of numericKeys) {
        const v0 = prev[key];
        const v1 = curr[key];
        if (typeof v0 === 'number' && Number.isFinite(v0) && typeof v1 === 'number' && Number.isFinite(v1)) {
          const val = v0 + (v1 - v0) * easedT;
          nextRow[key] = Number(val.toFixed(2));
        } else if (typeof v1 === 'number' && Number.isFinite(v1)) {
          nextRow[key] = Number(v1.toFixed(2));
        } else {
          nextRow[key] = null;
        }
      }
      monthlyRows.push(nextRow as T);
    }

    return {
      rows: monthlyRows,
      isInterpolated12m: true,
      anchorSpanLabel: `${prev.year}–${curr.year}`,
    };
  }

  const lookbackYears = preset === '3y' ? 2 : preset === '5y' ? 4 : 9;
  const minYear = latestYear - lookbackYears;
  const filtered = sorted.filter((r) => r.year >= minYear);
  // Ensure at least 2 points whenever the source series has >= 2 points
  const rows = filtered.length >= 2 ? filtered : sorted.slice(-Math.min(2, sorted.length));
  return { rows, isInterpolated12m: false, anchorSpanLabel: null };
}

/**
 * Clamps brush/zoom indices safely within `[0, totalLength - 1]` with at least 2 points visible.
 */
export function clampZoomIndices(
  totalLength: number,
  startIndex: number,
  endIndex: number
): { startIndex: number; endIndex: number } {
  if (totalLength <= 1) {
    return { startIndex: 0, endIndex: Math.max(0, totalLength - 1) };
  }
  const maxIdx = totalLength - 1;
  let s = Math.max(0, Math.min(maxIdx, Math.round(startIndex)));
  let e = Math.max(0, Math.min(maxIdx, Math.round(endIndex)));
  if (s > e) {
    const tmp = s;
    s = e;
    e = tmp;
  }
  if (e - s < 1) {
    if (e < maxIdx) {
      e = s + 1;
    } else if (s > 0) {
      s = e - 1;
    }
  }
  return { startIndex: s, endIndex: e };
}

/**
 * Steps the active index window inward (zoom in) or outward (zoom out) symmetrically.
 */
export function stepZoomWindow(
  totalLength: number,
  startIndex: number,
  endIndex: number,
  direction: 'in' | 'out'
): { startIndex: number; endIndex: number } {
  const clamped = clampZoomIndices(totalLength, startIndex, endIndex);
  if (totalLength <= 2) return clamped;

  const span = clamped.endIndex - clamped.startIndex;
  const delta = Math.max(1, Math.round(span * 0.25));

  if (direction === 'in') {
    if (span <= 2) return clamped;
    return clampZoomIndices(
      totalLength,
      clamped.startIndex + Math.min(delta, Math.floor((span - 1) / 2)),
      clamped.endIndex - Math.min(delta, Math.floor((span - 1) / 2))
    );
  }

  return clampZoomIndices(
    totalLength,
    Math.max(0, clamped.startIndex - delta),
    Math.min(totalLength - 1, clamped.endIndex + delta)
  );
}

export interface RangeChangeSummary {
  startLabel: string;
  endLabel: string;
  startValue: number;
  endValue: number;
  absChange: number;
  pctChange: number | null;
}

/**
 * Computes change statistics across the visible zoomed window for a specific numeric metric key.
 */
export function computeZoomRangeDelta<T extends AnnualChartRow>(
  visibleRows: T[],
  valueKey: string
): RangeChangeSummary | null {
  const valid = visibleRows.filter((r) => {
    const v = r[valueKey];
    return typeof v === 'number' && Number.isFinite(v);
  });
  if (valid.length < 2) return null;

  const first = valid[0];
  const last = valid[valid.length - 1];
  const startValue = Number(first[valueKey]);
  const endValue = Number(last[valueKey]);
  const absChange = endValue - startValue;
  const pctChange =
    Math.abs(startValue) > 1e-6 ? ((endValue - startValue) / Math.abs(startValue)) * 100 : null;

  return {
    startLabel: first.label,
    endLabel: last.label,
    startValue,
    endValue,
    absChange,
    pctChange,
  };
}
