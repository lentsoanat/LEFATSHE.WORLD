import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_TYPES, MAP_TYPE_BY_ID, MAP_TYPE_CATEGORIES, DEFAULT_MAP_TYPE_SUB_OPTIONS, isMapTypeId } from '../data/mapTypes.ts';
import {
  classifyClimateZone,
  classifyGeologicalProvince,
  classifyHazardRisk,
  classifyHistoricalSphere,
  classifyLandCover,
  classifySoilOrder,
  computeCartogramScaleFactor,
  computeDotDensityCount,
  computeProportionalRadius,
  computeTertileThresholds,
  formatLiveUtcClock,
  formatUtcOffsetLabel,
  generateCountryDensityDots,
  generateIsolineContours,
  getBivariateCell,
  getHistoricalRoutesAndSites,
  lonToUtcOffset,
  resolveMapTypeCountryFill,
} from './mapTypeEngine.ts';
import type { CountryMetadata, CountryOverviewMetrics } from '../types/atlas.ts';

test('catalog contains all 27 required cartographic map types across 4 categories', () => {
  assert.equal(MAP_TYPES.length, 27);
  assert.equal(MAP_TYPE_CATEGORIES.length, 4);

  const counts = MAP_TYPES.reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + 1;
    return acc;
  }, {});

  assert.equal(counts.reference, 9);
  assert.equal(counts.thematic, 9);
  assert.equal(counts.scientific, 6);
  assert.equal(counts.historical, 3);

  for (const m of MAP_TYPES) {
    assert.ok(isMapTypeId(m.id));
    assert.equal(MAP_TYPE_BY_ID[m.id].name, m.name);
    assert.ok(m.keyFeatures.length >= 3);
    assert.equal(m.previewPalette.length, 4);
  }
  assert.equal(isMapTypeId('nonexistent'), false);
});

test('resolveMapTypeCountryFill returns valid non-empty hex colors for every map type', () => {
  const sampleCountry: CountryMetadata = {
    cca2: 'ZA',
    cca3: 'ZAF',
    ccn3: '710',
    name: 'South Africa',
    officialName: 'Republic of South Africa',
    flagSvg: '',
    flagPng: '',
    flagAlt: '',
    capital: 'Pretoria',
    region: 'Africa',
    subregion: 'Southern Africa',
    africaSubregion: 'Southern Africa',
    isSovereignAfrica: true,
    currencies: [],
    languages: ['English'],
    areaKm2: 1221037,
    latlng: [-29, 24],
    borders: ['NAM', 'BWA', 'ZWE'],
    landlocked: false,
    unMember: true,
    callingCode: '+27',
    demonym: 'South African',
  };

  const sampleOverview: CountryOverviewMetrics = {
    gdp: { year: 2024, value: 380e9 },
    population: { year: 2024, value: 60e6 },
    gdpPerCapita: { year: 2024, value: 6300 },
    gdpGrowth: { year: 2024, value: 1.4 },
    unemployment: { year: 2024, value: 32 },
    youthUnemployment: { year: 2024, value: 58 },
    laborParticipation: { year: 2024, value: 59 },
    youthShare: { year: 2024, value: 28 },
    lifeExpectancy: { year: 2024, value: 65 },
    urbanPopulation: { year: 2024, value: 68 },
  };

  for (const m of MAP_TYPES) {
    for (const isLight of [false, true]) {
      const fill = resolveMapTypeCountryFill({
        mapType: m.id,
        iso3: 'ZAF',
        country: sampleCountry,
        overview: sampleOverview,
        isLight,
        visualTheme: isLight ? 'light' : 'dark',
        defaultChoroplethFill: '#10B981',
        bivariateThresholds: { x: [3000, 15000], y: [62, 74] },
        subOptions: DEFAULT_MAP_TYPE_SUB_OPTIONS,
      });
      assert.match(fill, /^#[0-9A-Fa-f]{6}$/, `Invalid hex fill for ${m.id} (light=${isLight}): ${fill}`);
    }
  }
});

test('bivariate 3x3 tertile classification maps values into valid cells', () => {
  const tx = computeTertileThresholds([1000, 5000, 10000, 20000, 40000, 80000]);
  const ty = computeTertileThresholds([55, 62, 68, 72, 78, 83]);

  const lowLow = getBivariateCell(1500, 58, tx, ty, false);
  const highHigh = getBivariateCell(65000, 82, tx, ty, false);
  assert.ok(lowLow && lowLow.col === 0 && lowLow.row === 0);
  assert.ok(highHigh && highHigh.col === 2 && highHigh.row === 2);
  assert.notEqual(lowLow.color, highHigh.color);
  assert.equal(getBivariateCell(null, 70, tx, ty, false), null);
});

test('proportional symbols, dot density scatter, and cartogram scale factors are finite and bounded', () => {
  const rSmall = computeProportionalRadius(10, 1000);
  const rLarge = computeProportionalRadius(1000, 1000);
  assert.ok(rSmall > 0 && rLarge > rSmall);
  assert.equal(computeProportionalRadius(null, 1000), 0);

  const count = computeDotDensityCount(500, 1000, 24);
  assert.equal(count, 12);
  const dots = generateCountryDensityDots('KEN', 37.9, 0.02, 580367, count);
  assert.equal(dots.length, 12);
  for (const [lon, lat] of dots) {
    assert.ok(Number.isFinite(lon) && lon >= -180 && lon <= 180);
    assert.ok(Number.isFinite(lat) && lat >= -90 && lat <= 90);
  }

  const sLow = computeCartogramScaleFactor(10, 100);
  const sHigh = computeCartogramScaleFactor(1000, 100);
  assert.ok(sLow >= 0.45 && sLow < 1);
  assert.ok(sHigh > 1 && sHigh <= 2.15);
});

test('isolines, time zones, climate, geology, soil, LULC, hazard, and historical generators produce clean output', () => {
  for (const variable of ['temperature', 'pressure', 'rainfall'] as const) {
    const contours = generateIsolineContours(variable);
    assert.ok(contours.length >= 5);
    for (const c of contours) {
      assert.ok(c.coords.length > 20);
    }
  }

  assert.equal(lonToUtcOffset(0), 0);
  assert.equal(lonToUtcOffset(30), 2);
  assert.equal(lonToUtcOffset(-75), -5);
  assert.equal(formatUtcOffsetLabel(0), 'UTC 0');
  assert.equal(formatUtcOffsetLabel(3), 'UTC+3');
  assert.equal(formatUtcOffsetLabel(-5), 'UTC-5');
  assert.match(formatLiveUtcClock(2, new Date('2026-01-01T12:00:00Z')), /^\d{2}:\d{2}$/);

  assert.equal(classifyClimateZone(23, 12).code, 'BWh');
  assert.equal(classifyClimateZone(0, 20).code, 'Af');
  assert.ok(classifySoilOrder(48, 34).order.includes('Chernozem'));
  assert.ok(classifyLandCover(72, -40).category.includes('Ice'));
  assert.ok(classifyGeologicalProvince(35, 139, 'JPN').province.includes('Volcanic'));
  assert.equal(classifyHazardRisk(35, 139, 'JPN').tier, 'extreme');
  assert.ok(classifyHistoricalSphere('ITA', 'ancient')?.empire.includes('Roman'));
  assert.ok(getHistoricalRoutesAndSites('exploration').routes.length >= 3);
});
