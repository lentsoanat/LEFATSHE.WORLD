import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DATA_NA_LABEL,
  buildAuthoritativeCountryLinks,
  buildCountryExportCsv,
  computeAfricanRank,
  computeChoroplethScale,
  computeContinentalAverages,
  computeDemographicDerived,
  computeMerchandiseExportMix,
  computeRegionalSummary,
  d3RotationToGlobeEuler,
  describeWmoWeatherCode,
  filterCountries,
  formatCompactCurrency,
  formatCompactNumber,
  formatMetricValue,
  formatSignedPercent,
  geoToSphereCartesian,
  getChoroplethColor,
  getTopRankedCountries,
  normalizeNumericId,
  pickNextDiscoveryCountry,
  slugifyCountryName,
} from './atlasMath';
import { ALL_WORLD_BANK_INDICATORS, CHOROPLETH_PALETTE, NO_DATA_FILL } from '../data/africaConstants';
import type { CountryMetadata, CountryOverviewMetrics } from '../types/atlas';

const SAMPLE_COUNTRIES: CountryMetadata[] = [
  {
    cca2: 'KE',
    cca3: 'KEN',
    ccn3: '404',
    name: 'Kenya',
    officialName: 'Republic of Kenya',
    flagSvg: '',
    flagPng: '',
    flagAlt: 'Kenya flag',
    capital: 'Nairobi',
    region: 'Africa',
    subregion: 'Eastern Africa',
    africaSubregion: 'East Africa',
    isSovereignAfrica: true,
    currencies: [{ code: 'KES', name: 'Kenyan shilling', symbol: 'Sh' }],
    languages: ['English', 'Swahili'],
    areaKm2: 580367,
    latlng: [1, 38],
    borders: ['ETH', 'SOM', 'SSD', 'TZA', 'UGA'],
    landlocked: false,
    unMember: true,
    callingCode: '+254',
    demonym: 'Kenyan',
  },
  {
    cca2: 'ZA',
    cca3: 'ZAF',
    ccn3: '710',
    name: 'South Africa',
    officialName: 'Republic of South Africa',
    flagSvg: '',
    flagPng: '',
    flagAlt: 'South Africa flag',
    capital: 'Pretoria',
    region: 'Africa',
    subregion: 'Southern Africa',
    africaSubregion: 'Southern Africa',
    isSovereignAfrica: true,
    currencies: [{ code: 'ZAR', name: 'South African rand', symbol: 'R' }],
    languages: ['English', 'Zulu'],
    areaKm2: 1221037,
    latlng: [-29, 24],
    borders: ['BWA', 'LSO', 'MOZ', 'NAM', 'SWZ', 'ZWE'],
    landlocked: false,
    unMember: true,
    callingCode: '+27',
    demonym: 'South African',
  },
  {
    cca2: 'ER',
    cca3: 'ERI',
    ccn3: '232',
    name: 'Eritrea',
    officialName: 'State of Eritrea',
    flagSvg: '',
    flagPng: '',
    flagAlt: 'Eritrea flag',
    capital: 'Asmara',
    region: 'Africa',
    subregion: 'Eastern Africa',
    africaSubregion: 'East Africa',
    isSovereignAfrica: true,
    currencies: [{ code: 'ERN', name: 'Eritrean nakfa', symbol: 'Nfk' }],
    languages: ['Tigrinya', 'Arabic'],
    areaKm2: 117600,
    latlng: [15, 39],
    borders: ['DJI', 'ETH', 'SDN'],
    landlocked: false,
    unMember: true,
    callingCode: '+291',
    demonym: 'Eritrean',
  },
  {
    cca2: 'JP',
    cca3: 'JPN',
    ccn3: '392',
    name: 'Japan',
    officialName: 'Japan',
    flagSvg: '',
    flagPng: '',
    flagAlt: 'Japan flag',
    capital: 'Tokyo',
    region: 'Asia',
    subregion: 'Eastern Asia',
    africaSubregion: null,
    isSovereignAfrica: false,
    currencies: [{ code: 'JPY', name: 'Japanese yen', symbol: '¥' }],
    languages: ['Japanese'],
    areaKm2: 377930,
    latlng: [36, 138],
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: '+81',
    demonym: 'Japanese',
  },
];

const SAMPLE_OVERVIEW: Record<string, CountryOverviewMetrics> = {
  KEN: {
    gdp: { year: 2024, value: 116_000_000_000 },
    population: { year: 2024, value: 56_000_000 },
    gdpPerCapita: { year: 2024, value: 2071 },
    gdpGrowth: { year: 2024, value: 5.1 },
    unemployment: { year: 2024, value: 5.6 },
    youthUnemployment: { year: 2024, value: 12.2 },
    laborParticipation: { year: 2024, value: 72.1 },
    youthShare: { year: 2024, value: 37.4 },
  },
  ZAF: {
    gdp: { year: 2024, value: 400_000_000_000 },
    population: { year: 2024, value: 64_000_000 },
    gdpPerCapita: { year: 2024, value: 6250 },
    gdpGrowth: { year: 2024, value: 1.1 },
    unemployment: { year: 2024, value: 32.8 },
    youthUnemployment: { year: 2024, value: 60.2 },
    laborParticipation: { year: 2024, value: 58.9 },
    youthShare: { year: 2024, value: 26.8 },
  },
  ERI: {
    gdp: null,
    population: { year: 2024, value: 3_500_000 },
    gdpPerCapita: null,
    gdpGrowth: null,
    unemployment: null,
    youthUnemployment: null,
    laborParticipation: null,
    youthShare: { year: 2024, value: 39.2 },
  },
  JPN: {
    gdp: { year: 2024, value: 4_200_000_000_000 },
    population: { year: 2024, value: 124_000_000 },
    gdpPerCapita: { year: 2024, value: 33870 },
    gdpGrowth: { year: 2024, value: 0.8 },
    unemployment: { year: 2024, value: 2.5 },
    youthUnemployment: { year: 2024, value: 4.1 },
    laborParticipation: { year: 2024, value: 63.0 },
    youthShare: { year: 2024, value: 11.4 },
  },
};

test('normalizeNumericId pads short numeric codes to 3 digits', () => {
  assert.equal(normalizeNumericId(12), '012');
  assert.equal(normalizeNumericId('4'), '004');
  assert.equal(normalizeNumericId('710'), '710');
  assert.equal(normalizeNumericId(null), '');
});

test('formatting functions gracefully render Data N/A (World Bank) on missing values', () => {
  assert.equal(formatCompactCurrency(null), DATA_NA_LABEL);
  assert.equal(formatCompactNumber(undefined), DATA_NA_LABEL);
  assert.equal(formatMetricValue('gdp', null), DATA_NA_LABEL);
  assert.equal(formatCompactCurrency(1_550_000_000_000), '$1.55T');
  assert.equal(formatCompactCurrency(116_000_000_000), '$116.0B');
  assert.equal(formatCompactNumber(56_400_000), '56.40M');
});

test('choropleth scale maps missing values to NO_DATA_FILL and valid values into palette', () => {
  const scale = computeChoroplethScale([10, 100, 1000, 10000], 'log');
  assert.equal(getChoroplethColor(null, scale), NO_DATA_FILL);
  assert.equal(getChoroplethColor(0, scale), NO_DATA_FILL);
  assert.equal(getChoroplethColor(10, scale), CHOROPLETH_PALETTE[0]);
  assert.equal(getChoroplethColor(10000, scale), CHOROPLETH_PALETTE[CHOROPLETH_PALETTE.length - 1]);
});

test('computeAfricanRank ranks sovereign African nations and skips missing metrics', () => {
  const byIso = Object.fromEntries(SAMPLE_COUNTRIES.map((c) => [c.cca3, c]));
  assert.deepEqual(computeAfricanRank('ZAF', 'gdp', byIso, SAMPLE_OVERVIEW), { rank: 1, total: 2 });
  assert.deepEqual(computeAfricanRank('KEN', 'gdp', byIso, SAMPLE_OVERVIEW), { rank: 2, total: 2 });
  assert.equal(computeAfricanRank('ERI', 'gdp', byIso, SAMPLE_OVERVIEW), null);
  assert.equal(computeAfricanRank('JPN', 'gdp', byIso, SAMPLE_OVERVIEW), null);
});

test('computeRegionalSummary aggregates Africa totals and filters by subregion accurately', () => {
  const allAfrica = computeRegionalSummary(SAMPLE_COUNTRIES, SAMPLE_OVERVIEW, 'africa', 'All');
  assert.equal(allAfrica.countryCount, 3);
  assert.equal(allAfrica.totalGdp, 516_000_000_000);
  assert.equal(allAfrica.gdpReportingCount, 2);
  assert.equal(allAfrica.totalPopulation, 123_500_000);
  assert.equal(allAfrica.fastestGrowing?.iso3, 'KEN');

  const eastAfrica = computeRegionalSummary(SAMPLE_COUNTRIES, SAMPLE_OVERVIEW, 'africa', 'East Africa');
  assert.equal(eastAfrica.countryCount, 2);
  assert.equal(eastAfrica.totalGdp, 116_000_000_000);
  assert.equal(eastAfrica.totalPopulation, 59_500_000);
});

test('computeDemographicDerived computes Male %, Rural %, and Dependency Ratios', () => {
  const derived = computeDemographicDerived({
    femalePct: 50.6,
    urbanPct: 29.5,
    age0to14: 38.0,
    age15to64: 59.0,
    age65Plus: 3.0,
  });
  assert.ok(Math.abs((derived.malePct ?? 0) - 49.4) < 0.001);
  assert.ok(Math.abs((derived.ruralPct ?? 0) - 70.5) < 0.001);
  assert.ok(Math.abs((derived.youthDependencyRatio ?? 0) - (38 / 59) * 100) < 0.01);
  assert.ok(Math.abs((derived.totalDependencyRatio ?? 0) - (41 / 59) * 100) < 0.01);

  const missing = computeDemographicDerived({
    femalePct: null,
    urbanPct: null,
    age0to14: null,
    age15to64: null,
    age65Plus: null,
  });
  assert.equal(missing.malePct, null);
  assert.equal(missing.totalDependencyRatio, null);
});

test('computeContinentalAverages computes Africa means ignoring null entries and non-Africa states', () => {
  const avg = computeContinentalAverages(SAMPLE_COUNTRIES, SAMPLE_OVERVIEW);
  assert.equal(avg.unemploymentCount, 2);
  assert.ok(Math.abs((avg.unemploymentAvg ?? 0) - 19.2) < 0.01);
  assert.equal(avg.youthUnemploymentCount, 2);
  assert.ok(Math.abs((avg.youthUnemploymentAvg ?? 0) - 36.2) < 0.01);
});

test('filterCountries searches by name, capital, and subregion', () => {
  assert.equal(filterCountries(SAMPLE_COUNTRIES, 'nairobi', 'africa', 'All')[0]?.cca3, 'KEN');
  assert.equal(filterCountries(SAMPLE_COUNTRIES, 'tokyo', 'africa', 'All').length, 0);
  assert.equal(filterCountries(SAMPLE_COUNTRIES, 'tokyo', 'global', 'All')[0]?.cca3, 'JPN');
  assert.equal(filterCountries(SAMPLE_COUNTRIES, '', 'africa', 'East Africa').length, 2);
});

test('getTopRankedCountries ranks nations descending by active metric and respects scope and limit', () => {
  const topAfricaGdp = getTopRankedCountries(
    SAMPLE_COUNTRIES,
    SAMPLE_OVERVIEW,
    'gdp',
    'africa',
    'All',
    5
  );
  assert.equal(topAfricaGdp.length, 2); // ERI has null GDP, JPN excluded from Africa
  assert.equal(topAfricaGdp[0].country.cca3, 'ZAF');
  assert.equal(topAfricaGdp[0].rank, 1);
  assert.equal(topAfricaGdp[1].country.cca3, 'KEN');
  assert.equal(topAfricaGdp[1].rank, 2);

  const topGlobalGdp = getTopRankedCountries(
    SAMPLE_COUNTRIES,
    SAMPLE_OVERVIEW,
    'gdp',
    'global',
    'All',
    2
  );
  assert.equal(topGlobalGdp.length, 2);
  assert.equal(topGlobalGdp[0].country.cca3, 'JPN');
});

test('formatSignedPercent renders positive, negative, zero, and missing values cleanly', () => {
  assert.equal(formatSignedPercent(4.26, 1), '+4.3%');
  assert.equal(formatSignedPercent(-1.18, 1), '-1.2%');
  assert.equal(formatSignedPercent(0, 1), '0.0%');
  assert.equal(formatSignedPercent(null), DATA_NA_LABEL);
});

test('computeMerchandiseExportMix builds accurate export composition with residual only when valid', () => {
  const mix = computeMerchandiseExportMix({
    manufactures: { year: 2025, value: 38.3 },
    oresMetals: { year: 2025, value: 30.4 },
    food: { year: 2025, value: 12.8 },
    fuel: { year: 2025, value: 8.2 },
  });
  assert.equal(mix.length, 5);
  assert.equal(mix[0].key, 'manufactures');
  assert.equal(mix[4].key, 'other');
  assert.ok(Math.abs(mix[4].value - 10.3) < 0.05);

  const empty = computeMerchandiseExportMix({
    manufactures: null,
    oresMetals: null,
    food: null,
    fuel: null,
  });
  assert.equal(empty.length, 0);
});

test('slugifyCountryName normalizes diacritics and punctuation cleanly', () => {
  assert.equal(slugifyCountryName("Côte d'Ivoire"), 'cote-d-ivoire');
  assert.equal(slugifyCountryName('South Africa'), 'south-africa');
  assert.equal(slugifyCountryName('São Tomé and Príncipe'), 'sao-tome-and-principe');
});

test('buildAuthoritativeCountryLinks produces 40+ interest-categorized HTTPS platform links including Kaggle', () => {
  const zafLinks = buildAuthoritativeCountryLinks(SAMPLE_COUNTRIES[1]);
  assert.ok(zafLinks.length >= 40, `Expected at least 40 portal links, got ${zafLinks.length}`);
  for (const link of zafLinks) {
    assert.ok(link.url.startsWith('https://'), `Expected https URL for ${link.id}`);
  }
  const wb = zafLinks.find((l) => l.id === 'world-bank');
  assert.ok(wb?.url.includes('/country/za'));
  const kaggle = zafLinks.find((l) => l.id === 'kaggle');
  assert.ok(kaggle?.url.includes('kaggle.com/search?q=South%20Africa'));
  const afdb = zafLinks.find((l) => l.id === 'afdb');
  assert.ok(afdb, 'Expected AfDB link for African nation');

  const jpnLinks = buildAuthoritativeCountryLinks(SAMPLE_COUNTRIES[3]);
  assert.ok(jpnLinks.length >= 40);
  const oecd = jpnLinks.find((l) => l.id === 'oecd');
  assert.ok(oecd, 'Expected OECD link for non-African nation');
});

test('describeWmoWeatherCode maps WMO weather codes to human-readable conditions', () => {
  assert.equal(describeWmoWeatherCode(0), 'Clear sky');
  assert.equal(describeWmoWeatherCode(2), 'Partly cloudy');
  assert.equal(describeWmoWeatherCode(63), 'Rain');
  assert.equal(describeWmoWeatherCode(95), 'Thunderstorm');
  assert.equal(describeWmoWeatherCode(null), 'Mixed conditions');
});

test('buildCountryExportCsv formats header and World Bank indicator rows cleanly', () => {
  const csv = buildCountryExportCsv(
    SAMPLE_COUNTRIES[1],
    {
      'NY.GDP.MKTP.CD': {
        code: 'NY.GDP.MKTP.CD',
        latest: { year: 2024, value: 400_000_000_000 },
        history: [{ year: 2024, value: 400_000_000_000 }],
      },
    } as never,
    ALL_WORLD_BANK_INDICATORS
  );
  const lines = csv.split('\n');
  assert.ok(
    lines[0].startsWith('Country,ISO3,Category,IndicatorCode,IndicatorName,LatestYear,LatestValue,Source')
  );
  assert.ok(lines.some((l) => l.includes('ZAF,Economy,NY.GDP.MKTP.CD') && l.includes('400000000000')));
});

test('geoToSphereCartesian maps geographic coordinates onto unit sphere accurately', () => {
  const eqPrime = geoToSphereCartesian(0, 0, 1);
  assert.ok(Math.abs(eqPrime.x - 1) < 1e-6);
  assert.ok(Math.abs(eqPrime.y) < 1e-6);
  assert.ok(Math.abs(eqPrime.z) < 1e-6);

  const northPole = geoToSphereCartesian(0, 90, 2);
  assert.ok(Math.abs(northPole.x) < 1e-6);
  assert.ok(Math.abs(northPole.y - 2) < 1e-6);
  assert.ok(Math.abs(northPole.z) < 1e-6);

  const east90 = geoToSphereCartesian(90, 0, 1);
  assert.ok(Math.abs(east90.x) < 1e-6);
  assert.ok(Math.abs(east90.y) < 1e-6);
  assert.ok(Math.abs(east90.z + 1) < 1e-6);
});

test('d3RotationToGlobeEuler locks Three.js globe rotation 1:1 with d3.geoOrthographic', () => {
  const zero = d3RotationToGlobeEuler([0, 0, 0]);
  assert.ok(Math.abs(zero.x) < 1e-6);
  assert.ok(Math.abs(zero.y + Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(zero.z) < 1e-6);

  const africa = d3RotationToGlobeEuler([-24, 29, 0]);
  assert.ok(Math.abs(africa.x + (29 * Math.PI) / 180) < 1e-6);
  assert.ok(Math.abs(africa.y - ((-24 * Math.PI) / 180 - Math.PI / 2)) < 1e-6);
});

test('pickNextDiscoveryCountry respects scope and excludes current nation when alternatives exist', () => {
  const picked = pickNextDiscoveryCountry(SAMPLE_COUNTRIES, 'africa', 'All', 'ZAF', 0);
  assert.ok(picked && picked.isSovereignAfrica && picked.cca3 !== 'ZAF');

  const globalPick = pickNextDiscoveryCountry(SAMPLE_COUNTRIES, 'global', 'All', null, 0.99);
  assert.equal(globalPick?.cca3, 'JPN');
});

