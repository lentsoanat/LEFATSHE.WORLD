import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CountryMetadata, CountryOverviewMetrics } from '../types/atlas';
import {
  CURATED_TRIVIA_BANK,
  INITIAL_TRIVIA_SCORE_STATE,
  buildLiveAtlasTriviaQuestions,
  buildWorldTriviaDeck,
  evaluateTriviaAnswer,
  pickFiftyFiftyEliminations,
} from './worldTrivia';

function makeCountry(
  cca3: string,
  name: string,
  capital: string,
  region: string,
  areaKm2: number
): CountryMetadata {
  return {
    cca3,
    cca2: cca3.slice(0, 2),
    ccn3: '001',
    name,
    officialName: name,
    capital,
    region,
    subregion: region,
    africaSubregion: region === 'Africa' ? 'Southern Africa' : null,
    isSovereignAfrica: region === 'Africa',
    areaKm2,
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

const COUNTRIES: CountryMetadata[] = [
  makeCountry('IND', 'India', 'New Delhi', 'Asia', 3_287_263),
  makeCountry('NGA', 'Nigeria', 'Abuja', 'Africa', 923_768),
  makeCountry('BRA', 'Brazil', 'Brasília', 'Americas', 8_515_767),
  makeCountry('FRA', 'France', 'Paris', 'Europe', 551_695),
  makeCountry('AUS', 'Australia', 'Canberra', 'Oceania', 7_692_024),
  makeCountry('BWA', 'Botswana', 'Gaborone', 'Africa', 581_730),
  makeCountry('ISL', 'Iceland', 'Reykjavik', 'Europe', 103_000),
  makeCountry('FJI', 'Fiji', 'Suva', 'Oceania', 18_274),
];

const OVERVIEW_BY_ISO3: Record<string, CountryOverviewMetrics> = {
  IND: { population: { year: 2024, value: 1_430_000_000 } } as CountryOverviewMetrics,
  NGA: { population: { year: 2024, value: 223_000_000 } } as CountryOverviewMetrics,
  BRA: { population: { year: 2024, value: 216_000_000 } } as CountryOverviewMetrics,
  FRA: { population: { year: 2024, value: 68_000_000 } } as CountryOverviewMetrics,
  AUS: { population: { year: 2024, value: 26_000_000 } } as CountryOverviewMetrics,
  BWA: { population: { year: 2024, value: 2_675_000 } } as CountryOverviewMetrics,
  ISL: { population: { year: 2024, value: 382_000 } } as CountryOverviewMetrics,
  FJI: { population: { year: 2024, value: 936_000 } } as CountryOverviewMetrics,
};

describe('World Trivia game engine', () => {
  it('validates all curated trivia questions have 4 options and valid correctIndex', () => {
    assert.ok(CURATED_TRIVIA_BANK.length >= 25);
    for (const q of CURATED_TRIVIA_BANK) {
      assert.equal(q.options.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
      assert.ok(q.explanation.length > 15);
    }
  });

  it('generates dynamic live-atlas trivia questions from country metadata', () => {
    const dynamic = buildLiveAtlasTriviaQuestions(COUNTRIES, OVERVIEW_BY_ISO3, () => 0.3);
    assert.ok(dynamic.length >= 3);
    for (const q of dynamic) {
      assert.equal(q.category, 'atlas-data');
      assert.equal(q.options.length, 4);
      assert.ok(q.options[q.correctIndex].length > 0);
    }
  });

  it('builds a category-filtered, kid-friendly trivia deck of requested size', () => {
    const deck = buildWorldTriviaDeck({
      category: 'nature-wildlife',
      kidFriendly: true,
      count: 5,
      countries: COUNTRIES,
      overviewByIso3: {},
      rng: () => 0.25,
    });
    assert.equal(deck.length, 5);
    assert.ok(deck.every((q) => q.category === 'nature-wildlife'));
    assert.ok(deck.every((q) => q.difficulty === 'kid'));
  });

  it('50/50 lifeline eliminates exactly two distinct wrong options and never the correct answer', () => {
    for (const correct of [0, 1, 2, 3] as const) {
      const eliminated = pickFiftyFiftyEliminations(correct, () => 0.4);
      assert.equal(eliminated.length, 2);
      assert.notEqual(eliminated[0], eliminated[1]);
      assert.ok(!eliminated.includes(correct));
    }
  });

  it('scores streaks accurately and resets streak on wrong answer', () => {
    let state = INITIAL_TRIVIA_SCORE_STATE;
    const h1 = evaluateTriviaAnswer(state, true);
    assert.equal(h1.pointsAwarded, 100);
    state = h1.nextState;

    const h2 = evaluateTriviaAnswer(state, true);
    assert.equal(h2.pointsAwarded, 125);
    state = h2.nextState;

    const h3 = evaluateTriviaAnswer(state, true);
    assert.equal(h3.pointsAwarded, 150);
    state = h3.nextState;
    assert.equal(state.score, 375);
    assert.equal(state.bestStreak, 3);

    const miss = evaluateTriviaAnswer(state, false);
    assert.equal(miss.pointsAwarded, 0);
    assert.equal(miss.nextState.streak, 0);
    assert.equal(miss.nextState.wrongCount, 1);
  });
});
