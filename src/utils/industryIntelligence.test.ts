import test from 'node:test';
import assert from 'node:assert/strict';
import type { CountryIndustrialSnapshot, CountryMetadata } from '../types/atlas.ts';
import { INDUSTRY_SECTOR_CATALOG } from '../data/africaConstants.ts';
import { getIndustryDeepCatalog } from '../data/industryIntelligence.ts';
import {
  buildCountryStructuralTruthReport,
  classifyIndustrializationStage,
  computeCountryIndustryStanding,
  rankCountriesForIndustry,
  snapshotFromIndicators,
} from './industryIntelligence.ts';
import {
  buildDeepLinkSearchParams,
  parseDeepLinkSearchParams,
  parseUniversalSearchQuery,
} from './intelligenceUtils.ts';

function makeCountry(
  cca3: string,
  name: string,
  isAfrica: boolean,
  region = isAfrica ? 'Africa' : 'Asia'
): CountryMetadata {
  return {
    cca2: cca3.slice(0, 2),
    cca3,
    ccn3: '000',
    name,
    officialName: name,
    flagSvg: '',
    flagPng: '',
    flagAlt: name,
    capital: 'Capital',
    region,
    subregion: isAfrica ? 'North Africa' : 'Eastern Asia',
    africaSubregion: isAfrica ? 'North Africa' : null,
    isSovereignAfrica: isAfrica,
    currencies: [],
    languages: ['English'],
    areaKm2: 500_000,
    latlng: [0, 0],
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: '+1',
    demonym: name,
  };
}

function makeSnap(overrides: Partial<CountryIndustrialSnapshot>): CountryIndustrialSnapshot {
  const base = snapshotFromIndicators(null, null, null);
  return { ...base, ...overrides };
}

const MAR = makeCountry('MAR', 'Morocco', true);
const AGO = makeCountry('AGO', 'Angola', true);
const KOR = makeCountry('KOR', 'South Korea', false);

const SNAPSHOTS: Record<string, CountryIndustrialSnapshot> = {
  MAR: makeSnap({
    gdpUsd: { year: 2024, value: 152e9 },
    mfgValueAddedUsd: { year: 2024, value: 24e9 },
    mfgShareGdpPct: { year: 2024, value: 15.8 },
    mfgGrowthPct: { year: 2024, value: 4.2 },
    indShareGdpPct: { year: 2024, value: 26.5 },
    merchExportsUsd: { year: 2024, value: 43e9 },
    mfgExportsPctMerch: { year: 2024, value: 72.0 },
    highTechExportsPctMfg: { year: 2024, value: 6.5 },
    fuelExportsPctMerch: { year: 2024, value: 2.1 },
    oresMetalsExportsPctMerch: { year: 2024, value: 8.4 },
    capitalFormationPctGdp: { year: 2024, value: 27.2 },
    electricityAccessPct: { year: 2023, value: 100 },
    totalLaborForce: { year: 2024, value: 12.5e6 },
    indEmploymentPct: { year: 2024, value: 22.0 },
  }),
  AGO: makeSnap({
    gdpUsd: { year: 2024, value: 92e9 },
    mfgValueAddedUsd: { year: 2024, value: 5.5e9 },
    mfgShareGdpPct: { year: 2024, value: 6.0 },
    mfgGrowthPct: { year: 2024, value: 1.4 },
    indShareGdpPct: { year: 2024, value: 44.0 },
    merchExportsUsd: { year: 2024, value: 38e9 },
    mfgExportsPctMerch: { year: 2024, value: 3.0 },
    fuelExportsPctMerch: { year: 2024, value: 92.0 },
    oresMetalsExportsPctMerch: { year: 2024, value: 3.5 },
    capitalFormationPctGdp: { year: 2024, value: 15.2 },
    electricityAccessPct: { year: 2023, value: 51.1 },
    totalLaborForce: { year: 2024, value: 15.0e6 },
    indEmploymentPct: { year: 2024, value: 8.0 },
  }),
  KOR: makeSnap({
    gdpUsd: { year: 2024, value: 1_760e9 },
    mfgValueAddedUsd: { year: 2024, value: 440e9 },
    mfgShareGdpPct: { year: 2024, value: 25.0 },
    mfgGrowthPct: { year: 2024, value: 3.8 },
    indShareGdpPct: { year: 2024, value: 32.0 },
    merchExportsUsd: { year: 2024, value: 683e9 },
    mfgExportsPctMerch: { year: 2024, value: 87.0 },
    highTechExportsPctMfg: { year: 2024, value: 31.5 },
    fuelExportsPctMerch: { year: 2024, value: 7.5 },
    oresMetalsExportsPctMerch: { year: 2024, value: 2.0 },
    capitalFormationPctGdp: { year: 2024, value: 31.4 },
    electricityAccessPct: { year: 2023, value: 100 },
    totalLaborForce: { year: 2024, value: 29.5e6 },
    indEmploymentPct: { year: 2024, value: 24.5 },
  }),
};

test('every industry in INDUSTRY_SECTOR_CATALOG has a deep value-chain and sub-industry catalog', () => {
  for (const sector of INDUSTRY_SECTOR_CATALOG) {
    const deep = getIndustryDeepCatalog(sector.id);
    assert.equal(deep.id, sector.id);
    assert.ok(deep.subIndustries.length >= 3, `Expected >=3 sub-industries for ${sector.id}`);
    assert.equal(deep.valueChain.length, 3);
    const vcSum = deep.valueChain.reduce((acc, s) => acc + s.typicalValueSharePct, 0);
    assert.equal(vcSum, 100, `Expected value-chain percentages to sum to 100 for ${sector.id}`);
    assert.ok(deep.champions.length >= 2, `Expected >=2 verified champions for ${sector.id}`);
  }
});

test('classifyIndustrializationStage distinguishes advanced, manufacturing hub, and raw extractive profiles', () => {
  const korStage = classifyIndustrializationStage(SNAPSHOTS.KOR);
  assert.equal(korStage.id, 'advanced-industrial');
  assert.ok((korStage.industrializationScore ?? 0) > 85);

  const marStage = classifyIndustrializationStage(SNAPSHOTS.MAR);
  assert.equal(marStage.id, 'diversified-manufacturer');
  assert.ok((marStage.industrializationScore ?? 0) > 60);

  const agoStage = classifyIndustrializationStage(SNAPSHOTS.AGO);
  assert.equal(agoStage.id, 'extractive-exporter');

  // Regression: countries missing both manufacturing GDP share and manufactured export share
  // must NOT receive a 99/100 score from electricity access alone
  const electricityOnly = makeSnap({
    indShareGdpPct: { year: 2024, value: 30 },
    srvShareGdpPct: { year: 2024, value: 60 },
    electricityAccessPct: { year: 2023, value: 100 },
  });
  const elecStage = classifyIndustrializationStage(electricityOnly);
  assert.equal(elecStage.industrializationScore, null);

  // Regression: petrostate missing UN Comtrade fuel share is caught by natural resource rents
  const petroNoComtrade = makeSnap({
    indShareGdpPct: { year: 2024, value: 48 },
    mfgShareGdpPct: { year: 2024, value: 4.2 },
    capitalFormationPctGdp: { year: 2024, value: 26 },
    naturalResourceRentsPctGdp: { year: 2024, value: 27 },
  });
  assert.equal(classifyIndustrializationStage(petroNoComtrade).id, 'extractive-exporter');
});

test('rankCountriesForIndustry and computeCountryIndustryStanding rank sales and output accurately', () => {
  const countries = [MAR, AGO, KOR];
  const africaMfgSales = rankCountriesForIndustry({
    countries,
    snapshotsByIso3: SNAPSHOTS,
    sectorId: 'manufacturing',
    regionFocus: 'africa',
    sortBy: 'sales',
  });
  assert.equal(africaMfgSales.length, 2);
  assert.equal(africaMfgSales[0].iso3, 'MAR');
  assert.ok(Math.abs((africaMfgSales[0].sales.value ?? 0) - 0.72 * 43e9) < 1e6);

  const africaFuelSales = rankCountriesForIndustry({
    countries,
    snapshotsByIso3: SNAPSHOTS,
    sectorId: 'energy',
    regionFocus: 'africa',
    sortBy: 'sales',
  });
  assert.equal(africaFuelSales[0].iso3, 'AGO');

  const marStanding = computeCountryIndustryStanding({
    iso3: 'MAR',
    countries,
    snapshotsByIso3: SNAPSHOTS,
    sectorId: 'manufacturing',
    regionFocus: 'africa',
    sortBy: 'sales',
  });
  assert.equal(marStanding.regionalRank, 1);
  assert.equal(marStanding.regionalTotal, 2);
  assert.equal(marStanding.globalRank, 2);
  assert.equal(marStanding.globalLeader?.iso3, 'KOR');

  // Regression: when only African countries are loaded, globalRank stays null instead of false #1
  const africaOnlyStanding = computeCountryIndustryStanding({
    iso3: 'MAR',
    countries: [MAR, AGO],
    snapshotsByIso3: SNAPSHOTS,
    sectorId: 'manufacturing',
    regionFocus: 'africa',
    sortBy: 'sales',
  });
  assert.equal(africaOnlyStanding.regionalRank, 1);
  assert.equal(africaOnlyStanding.globalRank, null);
});

test('buildCountryStructuralTruthReport flags raw export concentration and power/capital bottlenecks honestly', () => {
  const agoTruth = buildCountryStructuralTruthReport(AGO, SNAPSHOTS.AGO, 'mining');
  assert.equal(agoTruth.stage.id, 'extractive-exporter');
  assert.ok(agoTruth.findings.some((f) => f.id === 'raw-export-concentration'));
  assert.ok(agoTruth.findings.some((f) => f.id === 'power-bottleneck'));
  assert.ok(agoTruth.findings.some((f) => f.id === 'capital-reinvestment-low'));

  const marTruth = buildCountryStructuralTruthReport(MAR, SNAPSHOTS.MAR, 'manufacturing');
  assert.ok(marTruth.findings.some((f) => f.id === 'processed-export-engine'));
  assert.ok(marTruth.findings.some((f) => f.id === 'capital-reinvestment-strong'));
});

test('deep-link and universal search support panel=industries and subsector drill-down', () => {
  const qs = buildDeepLinkSearchParams({
    panel: 'industries',
    sector: 'mining',
    subSector: 'battery-transition-metals',
    region: 'africa',
  });
  const parsed = parseDeepLinkSearchParams(qs);
  assert.equal(parsed.panel, 'industries');
  assert.equal(parsed.sector, 'mining');
  assert.equal(parsed.subSector, 'battery-transition-metals');

  const suggestions = parseUniversalSearchQuery(
    'mining best performers',
    [MAR, AGO],
    'africa',
    'All'
  );
  assert.ok(suggestions.length >= 1);
  assert.equal(suggestions[0].openIndustryExplorer, true);
  assert.equal(suggestions[0].targetSector, 'mining');
});
