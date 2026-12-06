import type { ChoroplethMetricKey, CountryOverviewMetrics } from '../types/atlas.ts';
import { getOverviewMetricPoint } from './atlasMath.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface MetricYearSpan {
  minYear: number;
  maxYear: number;
  countries: number;
}

/** World Bank indicator pages report a catalog date like `2026-11-11`. */
export function formatCatalogDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!match) return raw.trim();
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return raw.trim();
  return `${Number(match[3])} ${month} ${match[1]}`;
}

export function newestCatalogDate(dates: Array<string | null | undefined>): string | null {
  const usable = dates.filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}/.test(d)));
  if (usable.length === 0) return null;
  return usable.reduce((latest, current) => (current > latest ? current : latest));
}

export function summarizeMetricYears(
  overviewByIso3: Record<string, CountryOverviewMetrics | undefined>,
  metric: ChoroplethMetricKey,
  iso3s?: Iterable<string>
): MetricYearSpan | null {
  let minYear = Infinity;
  let maxYear = -Infinity;
  let countries = 0;
  const keys = iso3s ? Array.from(iso3s) : Object.keys(overviewByIso3);
  for (const iso3 of keys) {
    const point = getOverviewMetricPoint(overviewByIso3[iso3], metric);
    if (!point || !Number.isFinite(point.year)) continue;
    countries += 1;
    if (point.year < minYear) minYear = point.year;
    if (point.year > maxYear) maxYear = point.year;
  }
  if (countries === 0 || !Number.isFinite(minYear) || !Number.isFinite(maxYear)) return null;
  return { minYear, maxYear, countries };
}

export function formatYearSpan(span: MetricYearSpan | null): string | null {
  if (!span) return null;
  if (span.minYear === span.maxYear) return String(span.minYear);
  return `${span.minYear}–${span.maxYear}`;
}

/**
 * Honest freshness copy. World Bank macro series are annual. AI readiness is a bundled benchmark.
 */
export function describeMetricFreshness(options: {
  metric: ChoroplethMetricKey;
  yearSpan: MetricYearSpan | null;
  catalogUpdated: string | null;
  aiBenchmarkYear?: number | null;
}): string {
  if (options.metric === 'aiReadiness') {
    const year = options.aiBenchmarkYear ?? options.yearSpan?.maxYear ?? null;
    const yearBit = year ? ` ${year}` : '';
    return `Bundled benchmark${yearBit} · Oxford Insights / ITU · published annually, not a live feed`;
  }
  const years = formatYearSpan(options.yearSpan);
  const catalog = formatCatalogDate(options.catalogUpdated);
  const parts = [
    years ? `Observations ${years}` : 'Latest published year per country',
    catalog ? `World Bank catalog ${catalog}` : 'World Bank',
    'annual series, not a live tick',
  ];
  return parts.join(' · ');
}
