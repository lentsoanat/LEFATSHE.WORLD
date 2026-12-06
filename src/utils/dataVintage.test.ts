import test from 'node:test';
import assert from 'node:assert/strict';
import type { CountryOverviewMetrics } from '../types/atlas.ts';
import {
  describeMetricFreshness,
  formatCatalogDate,
  newestCatalogDate,
  summarizeMetricYears,
} from './dataVintage.ts';

function metrics(year: number, value: number): CountryOverviewMetrics {
  return {
    gdp: null,
    population: { year, value },
    gdpPerCapita: null,
    gdpGrowth: null,
    inflation: null,
    unemployment: null,
    youthUnemployment: null,
    laborParticipation: null,
    youthShare: null,
    aiReadiness: { year: 2025, value: 40 },
    internetUsers: null,
    renewableEnergy: null,
    lifeExpectancy: null,
    urbanPopulation: null,
  };
}

test('catalog dates format and pick the newest World Bank stamp', () => {
  assert.equal(formatCatalogDate('2026-11-11'), '11 Nov 2026');
  assert.equal(newestCatalogDate(['2024-01-02', '2026-11-11', null]), '2026-11-11');
});

test('metric year span and freshness copy stay honest about annual data', () => {
  const overview = {
    COD: metrics(2024, 100),
    ZAF: metrics(2025, 200),
  };
  const span = summarizeMetricYears(overview, 'population');
  assert.deepEqual(span, { minYear: 2024, maxYear: 2025, countries: 2 });
  const copy = describeMetricFreshness({
    metric: 'population',
    yearSpan: span,
    catalogUpdated: '2026-11-11',
  });
  assert.match(copy, /Observations 2024–2025/);
  assert.match(copy, /11 Nov 2026/);
  assert.match(copy, /annual/);
  const ai = describeMetricFreshness({
    metric: 'aiReadiness',
    yearSpan: summarizeMetricYears(overview, 'aiReadiness'),
    catalogUpdated: null,
    aiBenchmarkYear: 2025,
  });
  assert.match(ai, /not a live feed/);
  assert.match(ai, /2025/);
});
