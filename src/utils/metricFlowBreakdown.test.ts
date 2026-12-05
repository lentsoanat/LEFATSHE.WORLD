import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMetricFlowBreakdown } from './metricFlowBreakdown';
import type { CountryFullIndicators, CountryMetadata, CountryOverviewMetrics } from '../types/atlas';

const SAMPLE_COUNTRY: CountryMetadata = {
  cca2: 'ZA',
  cca3: 'ZAF',
  ccn3: '710',
  name: 'South Africa',
  officialName: 'Republic of South Africa',
  flagSvg: '',
  flagPng: '',
  flagAlt: 'Flag of South Africa',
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
};

const SAMPLE_INDICATORS = {
  'NY.GDP.MKTP.CD': { code: 'NY.GDP.MKTP.CD', latest: { year: 2024, value: 400e9 }, history: [] },
  'NY.GDP.PCAP.CD': { code: 'NY.GDP.PCAP.CD', latest: { year: 2024, value: 6250 }, history: [] },
  'NY.GDP.MKTP.KD.ZG': { code: 'NY.GDP.MKTP.KD.ZG', latest: { year: 2024, value: 1.1 }, history: [] },
  'NV.SRV.TOTL.ZS': { code: 'NV.SRV.TOTL.ZS', latest: { year: 2024, value: 62.5 }, history: [] },
  'NV.IND.TOTL.ZS': { code: 'NV.IND.TOTL.ZS', latest: { year: 2024, value: 24.5 }, history: [] },
  'NV.IND.MANF.ZS': { code: 'NV.IND.MANF.ZS', latest: { year: 2024, value: 12.0 }, history: [] },
  'NV.AGR.TOTL.ZS': { code: 'NV.AGR.TOTL.ZS', latest: { year: 2024, value: 3.0 }, history: [] },
  'NE.EXP.GNFS.ZS': { code: 'NE.EXP.GNFS.ZS', latest: { year: 2024, value: 32.0 }, history: [] },
  'NE.IMP.GNFS.ZS': { code: 'NE.IMP.GNFS.ZS', latest: { year: 2024, value: 30.0 }, history: [] },
  'GC.TAX.TOTL.GD.ZS': { code: 'GC.TAX.TOTL.GD.ZS', latest: { year: 2024, value: 24.5 }, history: [] },
  'SP.POP.TOTL': { code: 'SP.POP.TOTL', latest: { year: 2024, value: 64e6 }, history: [] },
  'SP.POP.0014.TO.ZS': { code: 'SP.POP.0014.TO.ZS', latest: { year: 2024, value: 28.0 }, history: [] },
  'SP.POP.1564.TO.ZS': { code: 'SP.POP.1564.TO.ZS', latest: { year: 2024, value: 66.0 }, history: [] },
  'SP.POP.65UP.TO.ZS': { code: 'SP.POP.65UP.TO.ZS', latest: { year: 2024, value: 6.0 }, history: [] },
  'SP.URB.TOTL.IN.ZS': { code: 'SP.URB.TOTL.IN.ZS', latest: { year: 2024, value: 69.0 }, history: [] },
  'SP.POP.TOTL.FE.ZS': { code: 'SP.POP.TOTL.FE.ZS', latest: { year: 2024, value: 51.2 }, history: [] },
  'SL.UEM.TOTL.ZS': { code: 'SL.UEM.TOTL.ZS', latest: { year: 2024, value: 32.4 }, history: [] },
  'SL.UEM.1524.ZS': { code: 'SL.UEM.1524.ZS', latest: { year: 2024, value: 60.1 }, history: [] },
  'SL.TLF.TOTL.IN': { code: 'SL.TLF.TOTL.IN', latest: { year: 2024, value: 26e6 }, history: [] },
  'SL.SRV.EMPL.ZS': { code: 'SL.SRV.EMPL.ZS', latest: { year: 2024, value: 72.0 }, history: [] },
  'SL.IND.EMPL.ZS': { code: 'SL.IND.EMPL.ZS', latest: { year: 2024, value: 22.0 }, history: [] },
  'SL.AGR.EMPL.ZS': { code: 'SL.AGR.EMPL.ZS', latest: { year: 2024, value: 6.0 }, history: [] },
  'IT.NET.USER.ZS': { code: 'IT.NET.USER.ZS', latest: { year: 2024, value: 75.0 }, history: [] },
  'EG.ELC.ACCS.ZS': { code: 'EG.ELC.ACCS.ZS', latest: { year: 2024, value: 89.0 }, history: [] },
} as unknown as CountryFullIndicators;

const SAMPLE_OVERVIEW: CountryOverviewMetrics = {
  gdp: { year: 2024, value: 400e9 },
  population: { year: 2024, value: 64e6 },
  gdpPerCapita: { year: 2024, value: 6250 },
  gdpGrowth: { year: 2024, value: 1.1 },
  unemployment: { year: 2024, value: 32.4 },
  youthUnemployment: { year: 2024, value: 60.1 },
  laborParticipation: { year: 2024, value: 59.8 },
  youthShare: { year: 2024, value: 28.0 },
  aiReadiness: { year: 2025, value: 58.4 },
};

test('buildMetricFlowBreakdown computes exact GDP sector dollar contributors and residual net taxes', () => {
  const flow = buildMetricFlowBreakdown({
    country: SAMPLE_COUNTRY,
    metric: 'gdp',
    indicators: SAMPLE_INDICATORS,
    overview: SAMPLE_OVERVIEW,
  });

  assert.equal(flow.hasFlowData, true);
  assert.equal(flow.centerValue, '$400.0B');
  const services = flow.incomingStreams.find((s) => s.id === 'gdp-services');
  const manf = flow.incomingStreams.find((s) => s.id === 'gdp-manufacturing');
  const mining = flow.incomingStreams.find((s) => s.id === 'gdp-industry-core');
  const netTaxes = flow.incomingStreams.find((s) => s.id === 'gdp-net-taxes');

  assert.ok(services && services.formattedValue === '$250.0B');
  assert.ok(manf && manf.formattedValue === '$48.00B');
  assert.ok(mining && mining.formattedValue === '$50.00B');
  assert.ok(netTaxes && netTaxes.formattedValue === '$40.00B');
  assert.ok(flow.outgoingStreams.length >= 3);
});

test('buildMetricFlowBreakdown computes bilateral Population age cohorts and settlement/gender splits', () => {
  const flow = buildMetricFlowBreakdown({
    country: SAMPLE_COUNTRY,
    metric: 'population',
    indicators: SAMPLE_INDICATORS,
    overview: SAMPLE_OVERVIEW,
  });

  assert.equal(flow.hasFlowData, true);
  assert.equal(flow.centerValue, '64.00M');
  assert.equal(flow.incomingStreams.length, 3);
  assert.equal(flow.outgoingStreams.length, 4);
  const working = flow.incomingStreams.find((s) => s.id === 'pop-working');
  assert.ok(working && working.sublabel.includes('66.0%'));
});

test('buildMetricFlowBreakdown supports all 6 choropleth metrics cleanly', () => {
  const metrics = ['gdp', 'population', 'gdpPerCapita', 'aiReadiness', 'unemployment', 'youthShare'] as const;
  for (const metric of metrics) {
    const flow = buildMetricFlowBreakdown({
      country: SAMPLE_COUNTRY,
      metric,
      indicators: SAMPLE_INDICATORS,
      overview: SAMPLE_OVERVIEW,
    });
    assert.equal(flow.metric, metric);
    assert.equal(flow.hasFlowData, true, `Expected flow data for ${metric}`);
    assert.ok(flow.drivers.length === 4);
  }
});
