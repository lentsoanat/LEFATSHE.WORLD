import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CountryMetadata, CountryOverviewMetrics } from '../types/atlas';
import {
  PLANET_SCIENCE_QUESTIONS,
  buildBorderDetectiveQuestion,
  buildFlagMemoryDeck,
  buildHigherLowerMatchup,
  buildMysteryDetectiveQuestion,
  buildPlanetScienceDeck,
  formatHigherLowerValue,
} from './atlasGames';

function makeCountry(
  cca3: string,
  name: string,
  capital: string,
  region: string,
  areaKm2: number,
  borders: string[],
  latlng: [number, number]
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
    currencies: [{ code: 'USD', name: 'Dollar', symbol: '$' }],
    borders,
    latlng,
    landlocked: borders.length > 0 && cca3 === 'BWA',
    unMember: true,
    callingCode: '+1',
    demonym: `${name}n`,
  };
}

const COUNTRIES: CountryMetadata[] = [
  makeCountry('ZAF', 'South Africa', 'Pretoria', 'Africa', 1_221_037, ['BWA', 'NAM'], [-29, 24]),
  makeCountry('BWA', 'Botswana', 'Gaborone', 'Africa', 581_730, ['ZAF', 'NAM'], [-22, 24]),
  makeCountry('NAM', 'Namibia', 'Windhoek', 'Africa', 825_615, ['ZAF', 'BWA'], [-22, 17]),
  makeCountry('KEN', 'Kenya', 'Nairobi', 'Africa', 580_367, ['TZA'], [1, 38]),
  makeCountry('TZA', 'Tanzania', 'Dodoma', 'Africa', 945_087, ['KEN'], [-6, 35]),
  makeCountry('JPN', 'Japan', 'Tokyo', 'Asia', 377_930, [], [36, 138]),
  makeCountry('BRA', 'Brazil', 'Brasília', 'Americas', 8_515_767, [], [-10, -55]),
  makeCountry('FRA', 'France', 'Paris', 'Europe', 551_695, [], [46, 2]),
];

const BY_ISO3 = Object.fromEntries(COUNTRIES.map((c) => [c.cca3, c]));

const OVERVIEW: Record<string, CountryOverviewMetrics> = {
  ZAF: { population: { year: 2024, value: 60_000_000 }, gdp: { year: 2024, value: 380_000_000_000 } } as CountryOverviewMetrics,
  BWA: { population: { year: 2024, value: 2_675_000 }, gdp: { year: 2024, value: 20_000_000_000 } } as CountryOverviewMetrics,
  NAM: { population: { year: 2024, value: 2_600_000 }, gdp: { year: 2024, value: 12_500_000_000 } } as CountryOverviewMetrics,
  KEN: { population: { year: 2024, value: 55_000_000 }, gdp: { year: 2024, value: 110_000_000_000 } } as CountryOverviewMetrics,
  TZA: { population: { year: 2024, value: 67_000_000 }, gdp: { year: 2024, value: 79_000_000_000 } } as CountryOverviewMetrics,
  JPN: { population: { year: 2024, value: 124_000_000 }, gdp: { year: 2024, value: 4_200_000_000_000 } } as CountryOverviewMetrics,
  BRA: { population: { year: 2024, value: 216_000_000 }, gdp: { year: 2024, value: 2_170_000_000_000 } } as CountryOverviewMetrics,
  FRA: { population: { year: 2024, value: 68_000_000 }, gdp: { year: 2024, value: 3_030_000_000_000 } } as CountryOverviewMetrics,
};

describe('Atlas Arcade Extra Games (Higher/Lower, Detective, Memory, Planet Science)', () => {
  it('builds valid Higher-or-Lower stat matchups with formatted values and accurate winners', () => {
    const matchup = buildHigherLowerMatchup(COUNTRIES, OVERVIEW, 'population', 'global', null, [], () => 0.25);
    assert.ok(matchup);
    assert.notEqual(matchup.champion.cca3, matchup.challenger.cca3);
    assert.equal(matchup.metric, 'population');
    assert.ok(matchup.championFormatted.includes('people'));
    if (matchup.challengerValue > matchup.championValue) {
      assert.equal(matchup.winner, 'challenger');
    } else if (matchup.challengerValue < matchup.championValue) {
      assert.equal(matchup.winner, 'champion');
    }
    assert.equal(formatHigherLowerValue('gdp', 4_200_000_000_000), '$4.20T');
  });

  it('builds valid Border Detective questions where exactly one option is a real land neighbor', () => {
    const q = buildBorderDetectiveQuestion(COUNTRIES, BY_ISO3, 'global', [], () => 0.1);
    assert.ok(q);
    assert.equal(q.options.length, 4);
    assert.ok(q.target.borders.includes(q.correctIso3));
    const neighborCountInOptions = q.options.filter((opt) => q.target.borders.includes(opt.cca3)).length;
    assert.equal(neighborCountInOptions, 1);
  });

  it('builds valid 3-Clue Mystery Nation questions with 4 unique country choices', () => {
    const q = buildMysteryDetectiveQuestion(COUNTRIES, 'global', [], () => 0.35);
    assert.ok(q);
    assert.equal(q.clues.length, 3);
    assert.equal(q.options.length, 4);
    assert.ok(q.options.some((opt) => opt.cca3 === q.correctIso3));
  });

  it('builds balanced Flag Memory Match decks with paired flag and label cards', () => {
    const deck = buildFlagMemoryDeck(COUNTRIES, 'global', 6, () => 0.42);
    assert.equal(deck.length, 12);
    const counts = new Map<string, number>();
    for (const card of deck) {
      counts.set(card.pairIso3, (counts.get(card.pairIso3) ?? 0) + 1);
    }
    assert.equal(counts.size, 6);
    for (const count of counts.values()) {
      assert.equal(count, 2);
    }
  });

  it('validates all Planet Science questions and builds a deck of requested size', () => {
    assert.ok(PLANET_SCIENCE_QUESTIONS.length >= 10);
    for (const q of PLANET_SCIENCE_QUESTIONS) {
      assert.equal(q.options.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
    }
    const kidDeck = buildPlanetScienceDeck(true, 6, () => 0.2);
    assert.equal(kidDeck.length, 6);
  });
});
