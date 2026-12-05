import test from 'node:test';
import assert from 'node:assert/strict';
import type { CountryFullIndicators, IndicatorSeries, WorldBankIndicatorCode } from '../types/atlas';
import { computeLaborDynamics, sortLaborDynamicsRows } from './laborDynamics';

function makeIndicators(
  values: Partial<Record<WorldBankIndicatorCode, { year: number; value: number }>>
): CountryFullIndicators {
  const result = {} as CountryFullIndicators;
  for (const [code, pt] of Object.entries(values)) {
    result[code as WorldBankIndicatorCode] = {
      code: code as WorldBankIndicatorCode,
      latest: pt ?? null,
      history: pt ? [pt] : [],
    } as IndicatorSeries;
  }
  return result;
}

test('computeLaborDynamics produces exact 100% sector shares and 100% segment splits per sector', () => {
  const indicators = makeIndicators({
    'SL.AGR.EMPL.ZS': { year: 2024, value: 19.2 },
    'SL.IND.EMPL.ZS': { year: 2024, value: 18.8 },
    'SL.SRV.EMPL.ZS': { year: 2024, value: 62.0 },
    'SL.TLF.TOTL.IN': { year: 2025, value: 26_730_000 },
    'SL.UEM.TOTL.ZS': { year: 2025, value: 32.4 },
    'NY.GDP.PCAP.CD': { year: 2025, value: 6598 },
    'SP.URB.TOTL.IN.ZS': { year: 2024, value: 69.3 },
    'IT.NET.USER.ZS': { year: 2024, value: 75.7 },
    'NV.IND.MANF.ZS': { year: 2024, value: 12.8 },
    'NV.IND.TOTL.ZS': { year: 2024, value: 24.5 },
    'SH.XPD.CHEX.GD.ZS': { year: 2023, value: 8.9 },
  });

  const dynamics = computeLaborDynamics({
    iso3: 'ZAF',
    countryName: 'South Africa',
    indicators,
  });

  assert.equal(dynamics.hasData, true);
  assert.equal(dynamics.sectors.length, 10);
  assert.equal(dynamics.dataYear, 2024);
  const ids = new Set(dynamics.sectors.map((s) => s.sectorId));
  assert.ok(ids.has('construction') && ids.has('mining') && ids.has('education'));

  const sectorShareSum = dynamics.sectors.reduce((s, row) => s + row.sectorWorkforceSharePct, 0);
  assert.ok(Math.abs(sectorShareSum - 100) <= 0.15, `Expected sector sum ~100, got ${sectorShareSum}`);

  for (const row of dynamics.sectors) {
    const segSum = row.formalPct + row.informalPct + row.aiVulnerablePct;
    assert.ok(Math.abs(segSum - 100) <= 0.15, `Expected segment sum ~100 for ${row.sectorId}, got ${segSum}`);
    assert.ok(row.totalWorkers !== null && row.totalWorkers > 0);
    assert.equal(
      (row.formalWorkers ?? 0) + (row.informalWorkers ?? 0) + (row.aiVulnerableWorkers ?? 0),
      row.totalWorkers
    );
  }

  const totalPctSum =
    dynamics.totals.formalPct + dynamics.totals.informalPct + dynamics.totals.aiVulnerablePct;
  assert.ok(Math.abs(totalPctSum - 100) <= 0.2, `Expected aggregate sum ~100, got ${totalPctSum}`);
});

test('computeLaborDynamics differentiates higher-formalization economies from agrarian economies', () => {
  const southAfrica = computeLaborDynamics({
    iso3: 'ZAF',
    countryName: 'South Africa',
    indicators: makeIndicators({
      'SL.AGR.EMPL.ZS': { year: 2024, value: 19 },
      'SL.IND.EMPL.ZS': { year: 2024, value: 19 },
      'SL.SRV.EMPL.ZS': { year: 2024, value: 62 },
      'NY.GDP.PCAP.CD': { year: 2025, value: 6600 },
      'SP.URB.TOTL.IN.ZS': { year: 2024, value: 69 },
      'IT.NET.USER.ZS': { year: 2024, value: 76 },
    }),
  });

  const ethiopia = computeLaborDynamics({
    iso3: 'ETH',
    countryName: 'Ethiopia',
    indicators: makeIndicators({
      'SL.AGR.EMPL.ZS': { year: 2024, value: 64 },
      'SL.IND.EMPL.ZS': { year: 2024, value: 10 },
      'SL.SRV.EMPL.ZS': { year: 2024, value: 26 },
      'NY.GDP.PCAP.CD': { year: 2025, value: 1120 },
      'SP.URB.TOTL.IN.ZS': { year: 2024, value: 23 },
      'IT.NET.USER.ZS': { year: 2024, value: 19 },
    }),
  });

  assert.ok(southAfrica.totals.formalPct > ethiopia.totals.formalPct);
  assert.ok(ethiopia.totals.informalPct > southAfrica.totals.informalPct);
  assert.ok(southAfrica.totals.aiVulnerablePct > ethiopia.totals.aiVulnerablePct);
});

test('sortLaborDynamicsRows orders sectors correctly by workforce, formal, informal, and aiVulnerable', () => {
  const dynamics = computeLaborDynamics({
    iso3: 'KEN',
    countryName: 'Kenya',
    indicators: makeIndicators({
      'SL.AGR.EMPL.ZS': { year: 2024, value: 33 },
      'SL.IND.EMPL.ZS': { year: 2024, value: 16 },
      'SL.SRV.EMPL.ZS': { year: 2024, value: 51 },
      'NY.GDP.PCAP.CD': { year: 2025, value: 2363 },
      'SP.URB.TOTL.IN.ZS': { year: 2024, value: 30 },
      'IT.NET.USER.ZS': { year: 2024, value: 41 },
    }),
  });

  const byAi = sortLaborDynamicsRows(dynamics.sectors, 'aiVulnerable');
  assert.ok(byAi[0].aiVulnerablePct >= byAi[byAi.length - 1].aiVulnerablePct);
  assert.ok(['finance', 'tech'].includes(byAi[0].sectorId));

  const byInformal = sortLaborDynamicsRows(dynamics.sectors, 'informal');
  assert.equal(byInformal[0].sectorId, 'agriculture');
  assert.ok(byInformal[0].informalPct >= byInformal[byInformal.length - 1].informalPct);

  const byWorkforce = sortLaborDynamicsRows(dynamics.sectors, 'workforce');
  assert.ok(byWorkforce[0].sectorWorkforceSharePct >= byWorkforce[1].sectorWorkforceSharePct);
});

test('computeLaborDynamics returns hasData: false when World Bank employment shares are missing', () => {
  const empty = computeLaborDynamics({
    iso3: 'SYC',
    countryName: 'Seychelles',
    indicators: makeIndicators({
      'NY.GDP.PCAP.CD': { year: 2025, value: 18500 },
    }),
  });

  assert.equal(empty.hasData, false);
  assert.equal(empty.sectors.length, 0);
});
