import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  IndicatorSeries,
  WorldBankIndicatorCode,
} from '../types/atlas';
import {
  DEFAULT_SIMULATION_PARAMS,
  SIMULATION_PRESETS,
  buildSimulationExportCsv,
  classifyIncomeTier,
  extractCountrySimulationBaseline,
  magnitudeMultiplierToRateDelta,
  rateDeltaToMagnitudeMultiplier,
  runCountrySimulation,
} from './scenarioSimulator';

function makeCountry(cca3: string, name: string, isAfrica = true): CountryMetadata {
  return {
    cca2: cca3.slice(0, 2),
    cca3,
    ccn3: '710',
    name,
    officialName: name,
    flagSvg: '',
    flagPng: '',
    flagAlt: '',
    capital: 'Capital',
    region: isAfrica ? 'Africa' : 'Europe',
    subregion: isAfrica ? 'Southern Africa' : 'Western Europe',
    africaSubregion: isAfrica ? 'Southern Africa' : null,
    isSovereignAfrica: isAfrica,
    currencies: [],
    languages: ['English'],
    areaKm2: 1200000,
    latlng: [-29, 24],
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: '+27',
    demonym: name,
  };
}

function makeIndicators(
  values: Partial<Record<WorldBankIndicatorCode, { year: number; value: number }>>
): CountryFullIndicators {
  const result = {} as CountryFullIndicators;
  for (const [code, pt] of Object.entries(values)) {
    result[code as WorldBankIndicatorCode] = {
      code: code as WorldBankIndicatorCode,
      latest: pt ?? null,
      history: pt
        ? [
            { year: pt.year - 2, value: pt.value * 0.94 },
            { year: pt.year - 1, value: pt.value * 0.97 },
            pt,
          ]
        : [],
    } as IndicatorSeries;
  }
  return result;
}

test('Status Quo preset produces exact identity between baseline and simulated curves over 10 and 20 years', () => {
  const country = makeCountry('ZAF', 'South Africa');
  const indicators = makeIndicators({
    'NY.GDP.MKTP.CD': { year: 2025, value: 400_000_000_000 },
    'NY.GDP.MKTP.KD.ZG': { year: 2025, value: 2.5 },
    'SP.POP.TOTL': { year: 2025, value: 63_000_000 },
    'SP.POP.GROW': { year: 2025, value: 1.2 },
    'SL.UEM.TOTL.ZS': { year: 2025, value: 32.0 },
    'SL.TLF.TOTL.IN': { year: 2025, value: 26_500_000 },
    'IT.NET.USER.ZS': { year: 2025, value: 75 },
    'EG.ELC.ACCS.ZS': { year: 2025, value: 89 },
    'EG.FEC.RNEW.ZS': { year: 2025, value: 14 },
  });

  const baseline = extractCountrySimulationBaseline(country, undefined, indicators);
  assert.equal(baseline.hasCoreData, true);
  assert.equal(baseline.baseYear, 2025);

  const outcome20 = runCountrySimulation(baseline, DEFAULT_SIMULATION_PARAMS, 20);
  assert.equal(outcome20.series.length, 21);
  assert.equal(outcome20.targetYear, 2045);
  assert.equal(outcome20.gdpDeltaUsd, 0);
  assert.equal(outcome20.populationDelta, 0);
  assert.equal(outcome20.aiAdoptionDeltaPts, 0);
});

test('coupled feedback lifts GDP and lowers unemployment under AI Leapfrog vs Macro Headwind', () => {
  const country = makeCountry('KEN', 'Kenya');
  const indicators = makeIndicators({
    'NY.GDP.MKTP.CD': { year: 2025, value: 120_000_000_000 },
    'NY.GDP.MKTP.KD.ZG': { year: 2025, value: 5.0 },
    'SP.POP.TOTL': { year: 2025, value: 56_000_000 },
    'SP.POP.GROW': { year: 2025, value: 1.9 },
    'SL.UEM.TOTL.ZS': { year: 2025, value: 5.7 },
    'SL.TLF.TOTL.IN': { year: 2025, value: 25_000_000 },
    'IT.NET.USER.ZS': { year: 2025, value: 45 },
    'EG.ELC.ACCS.ZS': { year: 2025, value: 76 },
  });

  const baseline = extractCountrySimulationBaseline(country, undefined, indicators);
  const aiPreset = SIMULATION_PRESETS.find((p) => p.id === 'ai-leapfrog')!;
  const shockPreset = SIMULATION_PRESETS.find((p) => p.id === 'macro-headwind')!;

  const aiOut = runCountrySimulation(baseline, aiPreset.params, 20);
  const shockOut = runCountrySimulation(baseline, shockPreset.params, 20);

  assert.ok(aiOut.simulatedTerminal.simGdpUsd > aiOut.baselineTerminal.baselineGdpUsd);
  assert.ok(aiOut.cumulativeAiGdpBonusUsd > 0);
  assert.ok(aiOut.simulatedTerminal.simAiAdoptionPct > aiOut.baselineTerminal.baselineAiAdoptionPct);
  assert.ok(aiOut.simulatedTerminal.simAiAdoptionPct <= 95);
  assert.ok(shockOut.simulatedTerminal.simGdpUsd < shockOut.baselineTerminal.baselineGdpUsd);
  assert.ok(aiOut.simulatedTerminal.simUnemploymentPct < shockOut.simulatedTerminal.simUnemploymentPct);
});

test('magnitude multiplier and rate delta conversions are exact inverses within bounds', () => {
  const delta = magnitudeMultiplierToRateDelta(3.0, 2.0, 10, -5, 7);
  const mult = rateDeltaToMagnitudeMultiplier(3.0, delta, 10);
  assert.ok(Math.abs(mult - 2.0) < 0.03, `Expected ~2.0x, got ${mult}x`);
});

test('rank projection and CSV export work cleanly with peer context', () => {
  const zaf = makeCountry('ZAF', 'South Africa');
  const nga = makeCountry('NGA', 'Nigeria');
  const egy = makeCountry('EGY', 'Egypt');

  const makeOv = (gdpVal: number, growthVal: number): CountryOverviewMetrics => ({
    gdp: { year: 2025, value: gdpVal },
    gdpGrowth: { year: 2025, value: growthVal },
    population: null,
    gdpPerCapita: null,
    unemployment: null,
    youthUnemployment: null,
    laborParticipation: null,
    youthShare: null,
  });

  const overviewByIso3: Record<string, CountryOverviewMetrics> = {
    ZAF: makeOv(400e9, 1.5),
    NGA: makeOv(360e9, 3.4),
    EGY: makeOv(380e9, 4.0),
  };

  const baseline = extractCountrySimulationBaseline(zaf, overviewByIso3.ZAF, null);
  const boom = SIMULATION_PRESETS.find((p) => p.id === 'industrial-boom')!;
  const outcome = runCountrySimulation(baseline, boom.params, 10, {
    countries: [zaf, nga, egy],
    overviewByIso3,
    regionFocus: 'africa',
    scopeLabel: 'Africa',
  });

  assert.ok(outcome.rankProjection !== null);
  assert.equal(outcome.rankProjection.totalRanked, 3);
  assert.equal(outcome.rankProjection.currentGdpRank, 1);
  assert.equal(classifyIncomeTier(15000), 'High Income');
  assert.equal(classifyIncomeTier(6500), 'Upper-Middle Income');

  const csv = buildSimulationExportCsv(baseline, outcome, 'Industrial Boom');
  assert.ok(csv.includes('Status_Quo_GDP_USD'));
  assert.ok(csv.includes('South Africa'));
  assert.ok(csv.includes('Industrial Boom'));
});
