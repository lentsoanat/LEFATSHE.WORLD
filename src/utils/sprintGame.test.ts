import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CountryMetadata } from '../types/atlas';
import {
  INITIAL_SPRINT_SCORE_STATE,
  applySprintSkip,
  computeSprintAccuracy,
  evaluateSprintAnswer,
  generateSprintQuestion,
  getEligibleSprintCountries,
  getSprintRankBadge,
  getStreakMultiplier,
} from './sprintGame';

function makeCountry(
  cca3: string,
  name: string,
  capital: string,
  region: string,
  africaSubregion: CountryMetadata['africaSubregion'] = null
): CountryMetadata {
  return {
    cca3,
    cca2: cca3.slice(0, 2),
    ccn3: '001',
    name,
    officialName: name,
    capital,
    region,
    subregion: africaSubregion ?? region,
    africaSubregion,
    isSovereignAfrica: region === 'Africa',
    areaKm2: 450_000,
    flagSvg: `https://flagcdn.com/${cca3.slice(0, 2).toLowerCase()}.svg`,
    flagPng: `https://flagcdn.com/w320/${cca3.slice(0, 2).toLowerCase()}.png`,
    flagAlt: `Flag of ${name}`,
    languages: ['English'],
    currencies: [{ code: 'USD', name: 'US Dollar', symbol: '$' }],
    borders: [],
    latlng: [0, 0],
    landlocked: false,
    unMember: true,
    callingCode: '+1',
    demonym: `${name}n`,
  };
}

const SAMPLE_COUNTRIES: CountryMetadata[] = [
  makeCountry('KEN', 'Kenya', 'Nairobi', 'Africa', 'East Africa'),
  makeCountry('ZAF', 'South Africa', 'Pretoria', 'Africa', 'Southern Africa'),
  makeCountry('NGA', 'Nigeria', 'Abuja', 'Africa', 'West Africa'),
  makeCountry('EGY', 'Egypt', 'Cairo', 'Africa', 'North Africa'),
  makeCountry('BWA', 'Botswana', 'Gaborone', 'Africa', 'Southern Africa'),
  makeCountry('JPN', 'Japan', 'Tokyo', 'Asia'),
  makeCountry('FRA', 'France', 'Paris', 'Europe'),
  makeCountry('BRA', 'Brazil', 'Brasília', 'Americas'),
  makeCountry('XXX', 'No Capital Land', 'N/A', 'Africa', 'East Africa'),
];

describe('Flag & Capital Sprint game engine', () => {
  it('filters eligible countries by valid capital, flag, and region scope', () => {
    const globalList = getEligibleSprintCountries(SAMPLE_COUNTRIES, 'global');
    assert.equal(globalList.length, 8);
    assert.ok(!globalList.some((c) => c.cca3 === 'XXX'));

    const africaList = getEligibleSprintCountries(SAMPLE_COUNTRIES, 'africa');
    assert.equal(africaList.length, 5);
    assert.ok(africaList.every((c) => c.isSovereignAfrica));

    // Falls back to global pool if scope has fewer than 4 countries
    const europeFallback = getEligibleSprintCountries(SAMPLE_COUNTRIES, 'europe');
    assert.equal(europeFallback.length, 8);
  });

  it('generates 4 unique options containing the target and avoids recent picks', () => {
    const pool = getEligibleSprintCountries(SAMPLE_COUNTRIES, 'africa');
    let seed = 0.23;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    const q = generateSprintQuestion(pool, 'flags', ['KEN', 'ZAF', 'NGA', 'EGY'], 0, rng);
    assert.ok(q);
    assert.equal(q.promptType, 'flag-to-country');
    assert.equal(q.target.cca3, 'BWA');
    assert.equal(q.options.length, 4);
    assert.ok(q.options.some((opt) => opt.cca3 === q.correctIso3));

    const uniqueIso3s = new Set(q.options.map((o) => o.cca3));
    assert.equal(uniqueIso3s.size, 4);
  });

  it('alternates prompt types in capitals and mixed modes', () => {
    const pool = getEligibleSprintCountries(SAMPLE_COUNTRIES, 'global');
    const qCap0 = generateSprintQuestion(pool, 'capitals', [], 0, () => 0.1);
    const qCap1 = generateSprintQuestion(pool, 'capitals', [], 1, () => 0.1);
    assert.equal(qCap0?.promptType, 'capital-to-country');
    assert.equal(qCap1?.promptType, 'country-to-capital');

    const qMix0 = generateSprintQuestion(pool, 'mixed', [], 0, () => 0.1);
    const qMix1 = generateSprintQuestion(pool, 'mixed', [], 1, () => 0.1);
    const qMix2 = generateSprintQuestion(pool, 'mixed', [], 2, () => 0.1);
    assert.equal(qMix0?.promptType, 'flag-to-country');
    assert.equal(qMix1?.promptType, 'capital-to-country');
    assert.equal(qMix2?.promptType, 'country-to-capital');
  });

  it('awards streak multipliers, time bonuses on every 3rd hit, and resets streak on miss or skip', () => {
    assert.equal(getStreakMultiplier(1), 1);
    assert.equal(getStreakMultiplier(3), 2);
    assert.equal(getStreakMultiplier(5), 3);

    let state = INITIAL_SPRINT_SCORE_STATE;
    const r1 = evaluateSprintAnswer(state, true);
    assert.equal(r1.pointsAwarded, 100);
    assert.equal(r1.timeBonusSeconds, 0);
    state = r1.nextState;

    const r2 = evaluateSprintAnswer(state, true);
    assert.equal(r2.pointsAwarded, 100);
    assert.equal(r2.timeBonusSeconds, 0);
    state = r2.nextState;

    // 3rd consecutive hit triggers 2x multiplier + 25 streak bonus + 2s bonus
    const r3 = evaluateSprintAnswer(state, true);
    assert.equal(r3.pointsAwarded, 225);
    assert.equal(r3.timeBonusSeconds, 2);
    state = r3.nextState;
    assert.equal(state.bestStreak, 3);
    assert.equal(state.score, 425);

    // Wrong answer resets streak without subtracting points
    const miss = evaluateSprintAnswer(state, false);
    assert.equal(miss.pointsAwarded, 0);
    assert.equal(miss.nextState.streak, 0);
    assert.equal(miss.nextState.score, 425);
    assert.equal(miss.nextState.bestStreak, 3);
    assert.equal(computeSprintAccuracy(miss.nextState), 75);

    const skipped = applySprintSkip(miss.nextState);
    assert.equal(skipped.skippedCount, 1);
    assert.equal(skipped.streak, 0);
  });

  it('assigns motivating explorer rank badges based on score and accuracy', () => {
    assert.equal(getSprintRankBadge(1800, 90).title, 'World Legend');
    assert.equal(getSprintRankBadge(1000, 75).title, 'Capital Champion');
    assert.equal(getSprintRankBadge(500, 60).title, 'Flag Captain');
    assert.equal(getSprintRankBadge(100, 50).title, 'Atlas Scout');
  });
});
