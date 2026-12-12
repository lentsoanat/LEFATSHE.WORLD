import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CountryMetadata } from '../types/atlas';
import {
  buildCountrySubjectLessons,
  buildKidCountryMiniQuiz,
  buildKidCountryProfile,
  buildKidPackingItems,
  computeKidContinentProgress,
  computeKidPopulationScalePercent,
  computeKidSizeScalePercent,
  evaluateKidExplorerMissions,
  evaluateKidSubjectBadges,
  formatKidPopulationAnalogy,
  formatKidSizeAnalogy,
  formatKidWeatherTip,
  getKidExplorerRank,
} from './kidMode';

const BOTSWANA: CountryMetadata = {
  cca3: 'BWA',
  cca2: 'BW',
  ccn3: '072',
  name: 'Botswana',
  officialName: 'Republic of Botswana',
  capital: 'Gaborone',
  region: 'Africa',
  subregion: 'Southern Africa',
  africaSubregion: 'Southern Africa',
  isSovereignAfrica: true,
  areaKm2: 581_730,
  flagSvg: 'https://flagcdn.com/bw.svg',
  flagPng: 'https://flagcdn.com/w320/bw.png',
  flagAlt: 'Flag of Botswana',
  languages: ['English', 'Tswana'],
  currencies: [{ code: 'BWP', name: 'Botswana pula', symbol: 'P' }],
  borders: ['NAM', 'ZAF', 'ZMB', 'ZWE'],
  latlng: [-22, 24],
  landlocked: true,
  unMember: true,
  callingCode: '+267',
  demonym: 'Motswana',
};

const ICELAND: CountryMetadata = {
  cca3: 'ISL',
  cca2: 'IS',
  ccn3: '352',
  name: 'Iceland',
  officialName: 'Iceland',
  capital: 'Reykjavik',
  region: 'Europe',
  subregion: 'Northern Europe',
  africaSubregion: null,
  isSovereignAfrica: false,
  areaKm2: 103_000,
  flagSvg: 'https://flagcdn.com/is.svg',
  flagPng: 'https://flagcdn.com/w320/is.png',
  flagAlt: 'Flag of Iceland',
  languages: ['Icelandic'],
  currencies: [{ code: 'ISK', name: 'Icelandic króna', symbol: 'kr' }],
  borders: [],
  latlng: [65, -18],
  landlocked: false,
  unMember: true,
  callingCode: '+354',
  demonym: 'Icelander',
};

const KENYA: CountryMetadata = {
  ...BOTSWANA,
  cca3: 'KEN',
  cca2: 'KE',
  ccn3: '404',
  name: 'Kenya',
  officialName: 'Republic of Kenya',
  capital: 'Nairobi',
  region: 'Africa',
  subregion: 'Eastern Africa',
  africaSubregion: 'East Africa',
  landlocked: false,
  borders: ['ETH', 'SOM', 'SSD', 'TZA', 'UGA'],
};

const JAPAN: CountryMetadata = {
  ...ICELAND,
  cca3: 'JPN',
  cca2: 'JP',
  ccn3: '392',
  name: 'Japan',
  officialName: 'Japan',
  capital: 'Tokyo',
  region: 'Asia',
  subregion: 'Eastern Asia',
  borders: [],
  latlng: [36, 138],
};

const WORLD_MAP: Record<string, CountryMetadata> = {
  BWA: BOTSWANA,
  ISL: ICELAND,
  KEN: KENYA,
  JPN: JAPAN,
};

describe('Kid Mode profile, quiz, missions & rank helpers', () => {
  it('returns curated greeting, fun fact, wildlife, culture, packing gear, and kid-safe links for featured nations', () => {
    const profile = buildKidCountryProfile(BOTSWANA, undefined, 31, 0);
    assert.equal(profile.greeting, 'Dumela!');
    assert.ok(profile.funFact.includes('Okavango') || profile.funFact.includes('elephants'));
    assert.ok(profile.wildlifeOrNature.length > 10);
    assert.ok(profile.cultureNote.length > 10);
    assert.ok(profile.weatherTip.includes('sunglasses'));
    assert.ok(profile.packingItems.length >= 2);
    assert.ok(profile.sizeAnalogy.includes('soccer fields'));
    assert.ok(profile.sizeScalePercent >= 12 && profile.sizeScalePercent <= 100);
    assert.ok(profile.kidSafeLinks.length > 0);
    assert.ok(
      profile.kidSafeLinks.every((l) =>
        ['Arts & Culture', 'Sites & Heritage', 'Travel & Geography'].includes(l.category)
      )
    );
  });

  it('builds engaging fallback profiles for any non-curated country', () => {
    const profile = buildKidCountryProfile(ICELAND, undefined, 2, 73);
    assert.ok(profile.greeting.length > 0);
    assert.ok(profile.funFact.includes('Reykjavik'));
    assert.ok(profile.wildlifeOrNature.toLowerCase().includes('island'));
    assert.ok(profile.weatherTip.includes('Snowy'));
    assert.ok(profile.readAloudScript.includes('Iceland'));
  });

  it('formats size, population, visual scales, and weather analogies across ranges', () => {
    assert.ok(formatKidSizeAnalogy(10_000_000).includes('billion'));
    assert.ok(formatKidSizeAnalogy(500).includes('thousand'));
    assert.ok(formatKidPopulationAnalogy(1_400_000_000).includes('billion'));
    assert.ok(formatKidPopulationAnalogy(55_000_000).includes('million'));
    assert.ok(formatKidWeatherTip(15, 61).includes('rain'));
    assert.ok(formatKidWeatherTip(4, 0).includes('Chilly'));
    assert.ok(computeKidSizeScalePercent(17_000_000) > computeKidSizeScalePercent(1_000));
    assert.ok(computeKidPopulationScalePercent(1_400_000_000) > computeKidPopulationScalePercent(50_000));
    assert.ok(buildKidPackingItems(30, 0).some((item) => item.icon === 'sun'));
    assert.ok(buildKidPackingItems(15, 61).some((item) => item.icon === 'rain'));
  });

  it('generates deterministic 3-option Country Mini-Quizzes with valid unique choices', () => {
    const q1 = buildKidCountryMiniQuiz(BOTSWANA, WORLD_MAP);
    const q2 = buildKidCountryMiniQuiz(BOTSWANA, WORLD_MAP);
    assert.deepEqual(q1, q2);
    assert.equal(q1.options.length, 3);
    assert.equal(new Set(q1.options).size, 3);
    assert.ok(q1.correctIndex >= 0 && q1.correctIndex < 3);
    assert.ok(q1.explanation.includes(q1.options[q1.correctIndex]));

    const qJapan = buildKidCountryMiniQuiz(JAPAN, WORLD_MAP);
    assert.equal(qJapan.options.length, 3);
    assert.equal(new Set(qJapan.options).size, 3);
  });

  it('evaluates live Explorer Missions and Continent Progress from stamps and quiz stars', () => {
    const missionsStart = evaluateKidExplorerMissions([], WORLD_MAP, []);
    assert.equal(missionsStart.length, 5);
    assert.ok(missionsStart.every((m) => !m.completed));

    const missionsActive = evaluateKidExplorerMissions(['BWA', 'KEN', 'ISL', 'JPN'], WORLD_MAP, ['BWA', 'JPN']);
    const starter = missionsActive.find((m) => m.id === 'first-stamps')!;
    const hopper = missionsActive.find((m) => m.id === 'continent-hopper')!;
    const island = missionsActive.find((m) => m.id === 'island-seeker')!;
    const quizWhiz = missionsActive.find((m) => m.id === 'quiz-whiz')!;
    assert.equal(starter.completed, true);
    assert.equal(hopper.completed, true);
    assert.equal(island.completed, true);
    assert.equal(quizWhiz.completed, true);

    const contProgress = computeKidContinentProgress(['BWA', 'JPN'], WORLD_MAP);
    assert.equal(contProgress.find((c) => c.region === 'Africa')?.visited, 1);
    assert.equal(contProgress.find((c) => c.region === 'Asia')?.visited, 1);
    assert.equal(contProgress.find((c) => c.region === 'Europe')?.visited, 0);
  });

  it('progresses Kid Explorer ranks cleanly by collected stamp count', () => {
    assert.equal(getKidExplorerRank(0).title, 'Curious Cub');
    assert.equal(getKidExplorerRank(5).title, 'Globe Hopper');
    assert.equal(getKidExplorerRank(12).title, 'Continent Ranger');
    assert.equal(getKidExplorerRank(20).title, 'World Captain');
    assert.equal(getKidExplorerRank(35).title, 'Planet Hero');
  });

  it('builds 6 depth-tailored subject lessons for any country across young, student, and researcher modes', () => {
    const youngLessons = buildCountrySubjectLessons(BOTSWANA, undefined, 29, 0, 'young');
    const researcherLessons = buildCountrySubjectLessons(
      BOTSWANA,
      {
        population: { year: 2024, value: 2_675_000 },
        gdp: { year: 2024, value: 20_350_000_000 },
        gdpPerCapita: { year: 2024, value: 7_600 },
        gdpGrowth: { year: 2024, value: 3.2 },
      } as never,
      29,
      0,
      'researcher'
    );
    assert.equal(youngLessons.length, 6);
    assert.equal(researcherLessons.length, 6);
    assert.notEqual(youngLessons[0].summary, researcherLessons[0].summary);
    assert.ok(researcherLessons.some((l) => l.id === 'economy' && l.summary.includes('$20.4B')));
    assert.ok(researcherLessons.some((l) => l.id === 'math-scale' && l.metrics.some((m) => m.label === 'Density')));
  });

  it('evaluates cross-subject mastery badges from stamps, quiz stars, and pledges', () => {
    const badges = evaluateKidSubjectBadges(['BWA', 'KEN', 'ISL'], WORLD_MAP, ['BWA'], 1);
    assert.equal(badges.length, 4);
    assert.equal(badges.find((b) => b.id === 'subject-geography')?.completed, true);
    assert.equal(badges.find((b) => b.id === 'subject-climate')?.completed, true);
    assert.equal(badges.find((b) => b.id === 'subject-stewardship')?.completed, true);
  });
});


