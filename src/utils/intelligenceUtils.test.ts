import test from 'node:test';
import assert from 'node:assert/strict';
import type { CountryMetadata, SectorWorkforceProfile } from '../types/atlas';
import { AI_READINESS_BASELINES } from '../data/globalFlows';
import {
  buildDeepLinkSearchParams,
  buildSectorWorkforceCsv,
  computeRegionalAiCards,
  interpolateGreatCircleWaypoints,
  parseDeepLinkSearchParams,
  parseUniversalSearchQuery,
  samplePolylineAtT,
} from './intelligenceUtils';

const SAMPLE_COUNTRIES: CountryMetadata[] = [
  {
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
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: '+27',
    demonym: 'South African',
  },
  {
    cca2: 'KE',
    cca3: 'KEN',
    ccn3: '404',
    name: 'Kenya',
    officialName: 'Republic of Kenya',
    flagSvg: '',
    flagPng: '',
    flagAlt: '',
    capital: 'Nairobi',
    region: 'Africa',
    subregion: 'Eastern Africa',
    africaSubregion: 'East Africa',
    isSovereignAfrica: true,
    currencies: [],
    languages: ['English', 'Swahili'],
    areaKm2: 580367,
    latlng: [1, 38],
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: '+254',
    demonym: 'Kenyan',
  },
  {
    cca2: 'NG',
    cca3: 'NGA',
    ccn3: '566',
    name: 'Nigeria',
    officialName: 'Federal Republic of Nigeria',
    flagSvg: '',
    flagPng: '',
    flagAlt: '',
    capital: 'Abuja',
    region: 'Africa',
    subregion: 'Western Africa',
    africaSubregion: 'West Africa',
    isSovereignAfrica: true,
    currencies: [],
    languages: ['English'],
    areaKm2: 923768,
    latlng: [10, 8],
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: '+234',
    demonym: 'Nigerian',
  },
];

test('interpolateGreatCircleWaypoints generates smooth spherical arcs and samplePolylineAtT wraps cleanly', () => {
  const pts = interpolateGreatCircleWaypoints(
    [
      [18.4, -33.9],
      [3.4, 6.4],
    ],
    10
  );
  assert.equal(pts.length, 11);
  assert.ok(Math.abs(pts[0][0] - 18.4) < 0.01);
  assert.ok(Math.abs(pts[10][1] - 6.4) < 0.01);

  const mid = samplePolylineAtT(pts, 0.5);
  assert.ok(mid !== null);
  assert.ok(mid[1] > -33.9 && mid[1] < 6.4);

  const wrapped = samplePolylineAtT(pts, 1.5);
  assert.ok(wrapped !== null);
  assert.ok(Math.abs(wrapped[0] - mid[0]) < 1e-6);
});

test('parseUniversalSearchQuery extracts country + sector + workforce intent', () => {
  const suggestions = parseUniversalSearchQuery(
    'South Africa Healthcare age distribution',
    SAMPLE_COUNTRIES,
    'africa',
    'All'
  );
  assert.ok(suggestions.length >= 1);
  assert.equal(suggestions[0].kind, 'sector');
  assert.equal(suggestions[0].country.cca3, 'ZAF');
  assert.equal(suggestions[0].targetTab, 'sectors');
  assert.equal(suggestions[0].targetSector, 'healthcare');

  const aiSuggestions = parseUniversalSearchQuery(
    'Kenya AI penetration',
    SAMPLE_COUNTRIES,
    'africa',
    'All'
  );
  assert.ok(aiSuggestions.some((s) => s.kind === 'ai' && s.country.cca3 === 'KEN' && s.targetTab === 'ai-trends'));

  const humanSuggestions = parseUniversalSearchQuery(
    'Nigeria humanitarian water',
    SAMPLE_COUNTRIES,
    'africa',
    'All'
  );
  assert.ok(
    humanSuggestions.some(
      (s) => s.country.cca3 === 'NGA' && s.targetTab === 'human-interest'
    )
  );

  const miningSuggestions = parseUniversalSearchQuery(
    'South Africa mining lithium',
    SAMPLE_COUNTRIES,
    'africa',
    'All'
  );
  assert.ok(
    miningSuggestions.some(
      (s) => s.country.cca3 === 'ZAF' && s.targetSector === 'mining'
    )
  );
});

test('deep-link serialization and allowlist parsing preserve valid state and drop invalid params', () => {
  const qs = buildDeepLinkSearchParams({
    country: 'ZAF',
    tab: 'human-interest',
    sector: 'aerospace',
    horizon: '1y',
    metric: 'aiReadiness',
    region: 'europe',
    projection: '3d',
    shipping: true,
    air: true,
    rail: true,
    cables: true,
  });
  const parsed = parseDeepLinkSearchParams(qs);
  assert.equal(parsed.country, 'ZAF');
  assert.equal(parsed.tab, 'human-interest');
  assert.equal(parsed.sector, 'aerospace');
  assert.equal(parsed.horizon, '1y');
  assert.equal(parsed.metric, 'aiReadiness');
  assert.equal(parsed.region, 'europe');
  assert.equal(parsed.projection, '3d');
  assert.equal(parsed.shipping, true);
  assert.equal(parsed.air, true);
  assert.equal(parsed.rail, true);
  assert.equal(parsed.cables, true);

  const view = buildDeepLinkSearchParams({
    country: 'KEN',
    metric: 'population',
    projection: '3d',
    subregion: 'Eastern Africa',
    zoom3d: 1.6,
    rotLambda: -20,
    rotPhi: 5,
    compare: ['KEN', 'ZAF'],
    panel: 'compare',
    drawerClosed: true,
    simYear: 20,
  });
  const restored = parseDeepLinkSearchParams(view);
  assert.equal(restored.country, 'KEN');
  assert.equal(restored.metric, 'population');

  const flat = buildDeepLinkSearchParams({ country: 'COD', projection: '2d', theme: 'dark' });
  assert.match(flat, /projection=2d/);
  assert.equal(parseDeepLinkSearchParams(flat).projection, '2d');
  assert.equal(parseDeepLinkSearchParams(flat).country, 'COD');
  assert.equal(restored.projection, '3d');
  assert.equal(restored.subregion, 'Eastern Africa');
  assert.equal(restored.zoom3d, 1.6);
  assert.equal(restored.rotLambda, -20);
  assert.equal(restored.rotPhi, 5);
  assert.deepEqual(restored.compare, ['KEN', 'ZAF']);
  assert.equal(restored.panel, 'compare');
  assert.equal(restored.drawerClosed, true);
  assert.equal(restored.simYear, 20);
  const themed = parseDeepLinkSearchParams(
    buildDeepLinkSearchParams({ country: 'ZAF', theme: 'photoreal' })
  );
  assert.equal(themed.theme, 'photoreal');
  assert.match(buildDeepLinkSearchParams({ theme: 'photoreal' }), /theme=satellite/);
  assert.equal(parseDeepLinkSearchParams('?theme=light').theme, 'light');
  assert.equal(parseDeepLinkSearchParams('?rx=nope&cmp=NO,KEN').compare?.[0], 'KEN');

  const kidLink = buildDeepLinkSearchParams({ kid: true, theme: 'light' });
  assert.match(kidLink, /kid=1/);
  assert.equal(parseDeepLinkSearchParams(kidLink).kid, true);
  assert.equal(parseDeepLinkSearchParams('?kid=0').kid, false);

  const tampered = parseDeepLinkSearchParams('?country=INVALID_XSS&tab=evil&sector=bogus&horizon=999y&region=mars');
  assert.equal(tampered.country, undefined);
  assert.equal(tampered.tab, undefined);
  assert.equal(tampered.sector, undefined);
  assert.equal(tampered.horizon, undefined);
  assert.equal(tampered.region, undefined);
});

test('buildSectorWorkforceCsv produces valid RFC-4180 CSV with age brackets and provenance', () => {
  const profile: SectorWorkforceProfile = {
    iso3: 'ZAF',
    countryName: 'South Africa',
    sectorId: 'healthcare',
    sectorLabel: 'Healthcare & Life Sciences',
    workforceScale: {
      totalWorkers: 1240000,
      totalWorkersDisplay: '1.24M workers',
      pctOfLaborForce: 7.4,
      yoyEmploymentGrowthPct: 2.1,
      takeaway: 'Healthcare employs 7.4% of South Africa workforce.',
    },
    ageDistribution: {
      medianAge: 38,
      brackets: [
        { bracket: '18–24', sharePct: 9, estimatedWorkers: 111600 },
        { bracket: '25–34', sharePct: 28, estimatedWorkers: 347200 },
        { bracket: '35–44', sharePct: 30, estimatedWorkers: 372000 },
        { bracket: '45–54', sharePct: 21, estimatedWorkers: 260400 },
        { bracket: '55–64', sharePct: 10, estimatedWorkers: 124000 },
        { bracket: '65+', sharePct: 2, estimatedWorkers: 24800 },
      ],
      takeaway: 'Core clinical workforce concentrates in ages 25–44.',
    },
    demographics: {
      femalePct: 68,
      malePct: 32,
      urbanPct: 79,
      ruralPct: 21,
      regionalHubs: ['Gauteng', 'Western Cape', 'KwaZulu-Natal'],
      education: [
        { level: 'Tertiary / Degree', sharePct: 54 },
        { level: 'Diploma / Technical', sharePct: 31 },
        { level: 'Secondary', sharePct: 15 },
      ],
      wageBrackets: [
        { tier: 'Entry', annualUsdRange: '$9K–$16K', sharePct: 32 },
        { tier: 'Mid-Career', annualUsdRange: '$16K–$34K', sharePct: 48 },
        { tier: 'Senior / Specialist', annualUsdRange: '$34K–$78K+', sharePct: 20 },
      ],
      medianAnnualWageUsd: '$21,400',
      takeaway: 'Women represent 68% of healthcare workers.',
    },
    publicSectorIntelligence: {
      gdpContributionPct: 8.5,
      productivityMetric: '$42.8K GVA / worker',
      aiAdoptionScore: 44,
      automationExposureScore: 29,
      unionizationRatePct: 52,
      remoteWorkRatePct: 11,
      majorEmployers: ['National Department of Health', 'Netcare', 'Mediclinic'],
      openLaborDemand: 'High demand for specialist nurses and digital health analysts.',
      takeaway: 'High public employment paired with growing digital diagnostics.',
    },
    provenance: [{ agency: 'Stats SA / ILO', dataset: 'Quarterly Labour Force Survey', year: '2025' }],
    sources: [],
    generatedAt: '2026-12-04T00:00:00.000Z',
  };

  const csv = buildSectorWorkforceCsv(profile);
  assert.ok(csv.includes('South Africa'));
  assert.ok(csv.includes('Healthcare & Life Sciences'));
  assert.ok(csv.includes('25–34'));
  assert.ok(csv.includes('Stats SA / ILO'));
});

test('computeRegionalAiCards aggregates regional readiness scores and identifies regional leaders', () => {
  const cards = computeRegionalAiCards(SAMPLE_COUNTRIES, AI_READINESS_BASELINES, 'africa');
  assert.equal(cards.length, 3);
  assert.equal(cards[0].regionName, 'Southern Africa');
  assert.equal(cards[0].leaderName, 'South Africa');
  assert.ok(cards[0].avgReadiness > 50);
});
