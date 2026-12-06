import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeWorkforceProfile } from './workforceProfile.ts';

test('a failed workforce payload is not treated as a profile', () => {
  assert.equal(normalizeWorkforceProfile({ error: 'GEMINI_API_KEY missing' }), null);
  assert.equal(normalizeWorkforceProfile(null), null);
  assert.equal(normalizeWorkforceProfile({ workforceScale: {} }), null);
});

test('a World Bank workforce profile keeps nulls instead of throwing', () => {
  const profile = normalizeWorkforceProfile({
    iso3: 'COD',
    countryName: 'DR Congo',
    sectorId: 'mining',
    sectorLabel: 'Mining',
    workforceScale: {
      totalWorkers: null,
      totalWorkersDisplay: 'Not in the free series',
      pctOfLaborForce: null,
      yoyEmploymentGrowthPct: null,
      takeaway: 'No share published.',
    },
    ageDistribution: { medianAge: null, brackets: [], takeaway: 'No age split.' },
    demographics: {
      femalePct: 50,
      malePct: null,
      urbanPct: null,
      ruralPct: null,
      regionalHubs: null,
      education: [{ level: 'Literacy', sharePct: 'nope' }],
      wageBrackets: null,
      medianAnnualWageUsd: '',
      takeaway: 'National only.',
    },
    publicSectorIntelligence: {
      gdpContributionPct: null,
      productivityMetric: 'Not published',
      aiAdoptionScore: null,
      automationExposureScore: null,
      unionizationRatePct: null,
      remoteWorkRatePct: null,
      majorEmployers: null,
      openLaborDemand: 'Not in the free series',
      takeaway: 'No productivity series.',
    },
    provenance: [],
    sources: [],
    generatedAt: '2026-12-06T00:00:00.000Z',
  });
  assert.ok(profile);
  assert.equal(profile.ageDistribution.brackets.length, 0);
  assert.deepEqual(profile.demographics.wageBrackets, []);
  assert.equal(profile.demographics.education[0]?.sharePct, 0);
  assert.equal(profile.workforceScale.pctOfLaborForce, null);
});
