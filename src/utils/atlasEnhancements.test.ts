import test from 'node:test';
import assert from 'node:assert/strict';
import type { Feature, Geometry } from 'geojson';
import { CHOROPLETH_METRICS } from '../data/africaConstants.ts';
import {
  CONTINENT_CATALOG,
  getCountryCanonicalSubregion,
  getSubregionOptionsForRegion,
} from '../data/continents.ts';
import {
  computeChoroplethScale,
  formatMetricValue,
  getOverviewMetricPoint,
  matchesRegionFocus,
} from './atlasMath.ts';
import {
  buildPresetChartSeries,
  clampZoomIndices,
  computeZoomRangeDelta,
  stepZoomWindow,
} from './chartZoom.ts';
import {
  buildExtrudedCountryGeometryData,
  triangulateRing2D,
} from './countryExtrusion3D.ts';
import type { CountryOverviewMetrics } from '../types/atlas.ts';

test('all 6 continents expose canonical subregion catalogs with All as first option', () => {
  assert.equal(CONTINENT_CATALOG.length, 6);
  for (const continent of CONTINENT_CATALOG) {
    const options = getSubregionOptionsForRegion(continent.id);
    assert.ok(options.length >= 4, `${continent.id} should have at least 4 subregion options`);
    assert.equal(options[0].id, 'All');
  }
  assert.deepEqual(getSubregionOptionsForRegion('global'), []);
});

test('matchesRegionFocus and getCountryCanonicalSubregion resolve subregions across all continents', () => {
  const france = {
    cca3: 'FRA',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Europe',
    subregion: 'Western Europe',
  };
  const poland = {
    cca3: 'POL',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Europe',
    subregion: 'Central Europe',
  };
  const brazil = {
    cca3: 'BRA',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Americas',
    subregion: 'South America',
  };
  const chile = {
    cca3: 'CHL',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Americas',
    subregion: 'South America',
  };
  const japan = {
    cca3: 'JPN',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Asia',
    subregion: 'Eastern Asia',
  };
  const mexico = {
    cca3: 'MEX',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Americas',
    subregion: 'Central America',
  };
  const australia = {
    cca3: 'AUS',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Oceania',
    subregion: 'Australia and New Zealand',
  };

  const croatia = {
    cca3: 'HRV',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Europe',
    subregion: 'Southeast Europe',
  };
  const mexicoLabeledNorth = {
    cca3: 'MEX',
    isSovereignAfrica: false,
    africaSubregion: null,
    region: 'Americas',
    subregion: 'North America',
  };

  assert.equal(getCountryCanonicalSubregion(france, 'europe'), 'Western Europe');
  assert.equal(getCountryCanonicalSubregion(poland, 'europe'), 'Eastern Europe');
  assert.equal(getCountryCanonicalSubregion(croatia, 'europe'), 'Southern Europe');
  assert.equal(matchesRegionFocus(croatia, 'europe', 'Southern Europe'), true);
  assert.equal(matchesRegionFocus(croatia, 'europe', 'Eastern Europe'), false);
  assert.equal(getCountryCanonicalSubregion(mexicoLabeledNorth, 'north-america'), 'Central America');
  assert.equal(matchesRegionFocus(mexicoLabeledNorth, 'north-america', 'Central America'), true);
  assert.equal(matchesRegionFocus(mexicoLabeledNorth, 'north-america', 'Northern America'), false);
  assert.equal(getCountryCanonicalSubregion(brazil, 'south-america'), 'Brazil & Guianas');
  assert.equal(getCountryCanonicalSubregion(chile, 'south-america'), 'Southern Cone');
  assert.equal(getCountryCanonicalSubregion(japan, 'asia'), 'Eastern Asia');
  assert.equal(getCountryCanonicalSubregion(mexico, 'north-america'), 'Central America');
  assert.equal(getCountryCanonicalSubregion(australia, 'oceania'), 'Australia & New Zealand');

  assert.equal(matchesRegionFocus(france, 'europe', 'Western Europe'), true);
  assert.equal(matchesRegionFocus(france, 'europe', 'Northern Europe'), false);
  assert.equal(matchesRegionFocus(brazil, 'south-america', 'Brazil & Guianas'), true);
  assert.equal(matchesRegionFocus(chile, 'south-america', 'Southern Cone'), true);
  assert.equal(matchesRegionFocus(chile, 'south-america', 'Andean States'), false);
  assert.equal(matchesRegionFocus(mexico, 'north-america', 'Central America'), true);
  assert.equal(matchesRegionFocus(australia, 'oceania', 'Australia & New Zealand'), true);
});

test('expanded 12 heatmap metrics format values and handle signed linear scales', () => {
  assert.equal(CHOROPLETH_METRICS.length, 12);
  assert.equal(formatMetricValue('gdpGrowth', 4.26), '+4.3%');
  assert.equal(formatMetricValue('gdpGrowth', -1.8), '-1.8%');
  assert.equal(formatMetricValue('inflation', 6.45), '6.5%');
  assert.equal(formatMetricValue('internetUsers', 82.4), '82.4%');
  assert.equal(formatMetricValue('renewableEnergy', 41.2), '41.2%');
  assert.equal(formatMetricValue('lifeExpectancy', 78.64), '78.6 yrs');
  assert.equal(formatMetricValue('urbanPopulation', 67.3), '67.3%');

  const sampleOverview: CountryOverviewMetrics = {
    gdp: { year: 2024, value: 5e11 },
    population: { year: 2024, value: 4e7 },
    gdpPerCapita: { year: 2024, value: 12500 },
    gdpGrowth: { year: 2024, value: 3.6 },
    inflation: { year: 2024, value: 5.1 },
    unemployment: { year: 2024, value: 7.4 },
    youthUnemployment: { year: 2024, value: 16.2 },
    laborParticipation: { year: 2024, value: 64.5 },
    youthShare: { year: 2024, value: 27.8 },
    aiReadiness: { year: 2025, value: 62.5 },
    internetUsers: { year: 2023, value: 78.2 },
    renewableEnergy: { year: 2022, value: 34.0 },
    lifeExpectancy: { year: 2023, value: 74.2 },
    urbanPopulation: { year: 2024, value: 68.1 },
  };

  for (const meta of CHOROPLETH_METRICS) {
    const pt = getOverviewMetricPoint(sampleOverview, meta.key);
    assert.ok(pt !== null, `Expected point for metric ${meta.key}`);
  }

  const growthScale = computeChoroplethScale([-4.2, -0.5, 1.8, 3.5, 7.1], 'linear');
  assert.ok(growthScale.min < 0 && growthScale.max > 0);
});

test('chartZoom supports 12M monthly interpolation, 3Y/5Y/10Y/All slicing, zoom stepping, and delta math', () => {
  const annual = Array.from({ length: 12 }, (_, idx) => ({
    year: 2013 + idx,
    label: String(2013 + idx),
    gdpBillions: Number((100 + idx * 12).toFixed(2)),
  }));

  const m12 = buildPresetChartSeries(annual, '12m', ['gdpBillions']);
  assert.equal(m12.isInterpolated12m, true);
  assert.equal(m12.rows.length, 12);
  assert.equal(m12.anchorSpanLabel, '2023–2024');
  assert.equal(m12.rows[11].gdpBillions, annual[11].gdpBillions);

  const y3 = buildPresetChartSeries(annual, '3y', ['gdpBillions']);
  assert.equal(y3.isInterpolated12m, false);
  assert.equal(y3.rows.length, 3);
  assert.equal(y3.rows[0].year, 2022);

  const y5 = buildPresetChartSeries(annual, '5y', ['gdpBillions']);
  assert.equal(y5.rows.length, 5);
  assert.equal(y5.rows[0].year, 2020);

  const y10 = buildPresetChartSeries(annual, '10y', ['gdpBillions']);
  assert.equal(y10.rows.length, 10);
  assert.equal(y10.rows[0].year, 2015);

  const all = buildPresetChartSeries(annual, 'all', ['gdpBillions']);
  assert.equal(all.rows.length, 12);

  const clamped = clampZoomIndices(12, 9, 4);
  assert.deepEqual(clamped, { startIndex: 4, endIndex: 9 });

  const zoomedIn = stepZoomWindow(12, 0, 11, 'in');
  assert.ok(zoomedIn.startIndex > 0 && zoomedIn.endIndex < 11);

  const zoomedOut = stepZoomWindow(12, zoomedIn.startIndex, zoomedIn.endIndex, 'out');
  assert.ok(zoomedOut.startIndex <= zoomedIn.startIndex && zoomedOut.endIndex >= zoomedIn.endIndex);

  const delta = computeZoomRangeDelta(y5.rows, 'gdpBillions');
  assert.ok(delta !== null);
  assert.equal(delta.startLabel, '2020');
  assert.equal(delta.endLabel, '2024');
  assert.ok(Math.abs(delta.absChange - 48) < 1e-6);
});

test('countryExtrusion3D triangulates concave polygons and extrudes curved spherical 3D relief cleanly', () => {
  // Concave L-shape polygon in 2D
  const lShape: Array<[number, number]> = [
    [0, 0],
    [2, 0],
    [2, 1],
    [1, 1],
    [1, 2],
    [0, 2],
  ];
  const tris = triangulateRing2D(lShape);
  assert.equal(tris.length, (lShape.length - 2) * 3);

  const squareCountry: Feature<Geometry> = {
    type: 'Feature',
    properties: { name: 'Testland' },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [10, 0],
            [20, 0],
            [20, 10],
            [10, 10],
            [10, 0],
          ],
        ],
        [
          [
            [24, 2],
            [27, 2],
            [27, 5],
            [24, 5],
            [24, 2],
          ],
        ],
      ],
    },
  };

  const data = buildExtrudedCountryGeometryData(squareCountry, {
    baseRadius: 1.001,
    topRadius: 1.055,
    borderRadiusOffset: 0.002,
  });

  assert.ok(data !== null);
  assert.equal(data.polygonCount, 2);
  assert.ok(data.capPositions.length > 0 && data.capIndices.length > 0);
  assert.ok(data.wallPositions.length > 0 && data.wallIndices.length > 0);
  assert.equal(data.borderRings.length, 2);

  // Verify every cap vertex sits on topRadius (1.055) with no NaNs
  for (let i = 0; i < data.capPositions.length; i += 3) {
    const r = Math.hypot(data.capPositions[i], data.capPositions[i + 1], data.capPositions[i + 2]);
    assert.ok(Number.isFinite(r) && Math.abs(r - 1.055) < 1e-3, `Expected top radius 1.055, got ${r}`);
  }

  // Verify every border ring is closed and elevated slightly above topRadius
  for (const ring of data.borderRings) {
    assert.ok(ring.length >= 12);
    assert.ok(Math.abs(ring[0] - ring[ring.length - 3]) < 1e-5);
    assert.ok(Math.abs(ring[1] - ring[ring.length - 2]) < 1e-5);
    assert.ok(Math.abs(ring[2] - ring[ring.length - 1]) < 1e-5);
    const r0 = Math.hypot(ring[0], ring[1], ring[2]);
    assert.ok(Math.abs(r0 - 1.057) < 1e-3);
  }
});
