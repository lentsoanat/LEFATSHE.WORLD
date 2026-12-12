import type { CountryMetadata, CountryOverviewMetrics, RegionFocus } from '../types/atlas';
import { getEligibleSprintCountries } from './sprintGame';
import { evaluateClimateZoneByLatitude } from './kidPlanetLab';

export type HigherLowerMetric = 'population' | 'area' | 'gdp' | 'mixed';

export interface HigherLowerMatchup {
  metric: Exclude<HigherLowerMetric, 'mixed'>;
  metricLabel: string;
  champion: CountryMetadata;
  challenger: CountryMetadata;
  championValue: number;
  challengerValue: number;
  championFormatted: string;
  challengerFormatted: string;
  winner: 'champion' | 'challenger' | 'tie';
  fact: string;
}

export type DetectiveMode = 'border' | 'mystery';

export interface BorderDetectiveQuestion {
  target: CountryMetadata;
  options: CountryMetadata[];
  correctIso3: string;
  explanation: string;
}

export interface MysteryDetectiveQuestion {
  target: CountryMetadata;
  clues: [string, string, string];
  options: CountryMetadata[];
  correctIso3: string;
  explanation: string;
}

export interface MemoryCard {
  id: string;
  pairIso3: string;
  kind: 'flag' | 'label';
  country: CountryMetadata;
}

export interface PlanetScienceQuestion {
  id: string;
  topic: string;
  difficulty: 'kid' | 'explorer';
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export const ARCADE_EXTRA_SCORES_KEY = 'lefatshe:arcade-extra-scores:v1';

export interface ArcadeExtraHighScores {
  higherLowerBestStreak: number;
  detectiveBestScore: number;
  memoryBestMoves6: number | null;
  memoryBestMoves8: number | null;
  scienceBestScore: number;
}

const DEFAULT_EXTRA_SCORES: ArcadeExtraHighScores = {
  higherLowerBestStreak: 0,
  detectiveBestScore: 0,
  memoryBestMoves6: null,
  memoryBestMoves8: null,
  scienceBestScore: 0,
};

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function formatHigherLowerValue(
  metric: Exclude<HigherLowerMetric, 'mixed'>,
  value: number
): string {
  if (metric === 'area') {
    return `${Math.round(value).toLocaleString()} km²`;
  }
  if (metric === 'population') {
    if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B people`;
    if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M people`;
    if (value >= 1e3) return `${Math.round(value / 1e3).toLocaleString()}K people`;
    return `${Math.round(value).toLocaleString()} people`;
  }
  // gdp
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${Math.round(value).toLocaleString()}`;
}

function getCountryMetricValue(
  country: CountryMetadata,
  overviewByIso3: Record<string, CountryOverviewMetrics>,
  metric: Exclude<HigherLowerMetric, 'mixed'>
): number | null {
  if (metric === 'area') {
    return typeof country.areaKm2 === 'number' && Number.isFinite(country.areaKm2) && country.areaKm2 > 0
      ? country.areaKm2
      : null;
  }
  const overview = overviewByIso3[country.cca3];
  if (metric === 'population') {
    const val = overview?.population?.value ?? null;
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
  }
  const val = overview?.gdp?.value ?? null;
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
}

/**
 * Generates a Higher-or-Lower stat showdown pairing two distinct countries on real live metrics.
 */
export function buildHigherLowerMatchup(
  countries: CountryMetadata[],
  overviewByIso3: Record<string, CountryOverviewMetrics>,
  metricChoice: HigherLowerMetric,
  scope: RegionFocus = 'global',
  previousChampion?: CountryMetadata | null,
  excludeIso3: readonly string[] = [],
  rng: () => number = Math.random
): HigherLowerMatchup | null {
  const pool = getEligibleSprintCountries(countries, scope);
  const candidateMetrics: Array<Exclude<HigherLowerMetric, 'mixed'>> =
    metricChoice === 'mixed' ? ['area', 'population', 'gdp'] : [metricChoice];

  const orderedMetrics = shuffleWithRng(candidateMetrics, rng);

  for (const metric of orderedMetrics) {
    const valid = pool
      .map((country) => ({
        country,
        value: getCountryMetricValue(country, overviewByIso3, metric),
      }))
      .filter((entry): entry is { country: CountryMetadata; value: number } => entry.value !== null);

    if (valid.length < 2) continue;

    const champCandidate =
      previousChampion && valid.find((v) => v.country.cca3 === previousChampion.cca3);
    const shuffled = shuffleWithRng(valid, rng);
    const champ = champCandidate ?? shuffled[0];

    const excluded = new Set([...excludeIso3, champ.country.cca3]);
    const challengerPool = shuffled.filter(
      (entry) =>
        !excluded.has(entry.country.cca3) &&
        Math.abs(entry.value - champ.value) / Math.max(entry.value, champ.value) > 0.02
    );
    const fallbackPool = shuffled.filter((entry) => entry.country.cca3 !== champ.country.cca3);
    const challenger = challengerPool[0] ?? fallbackPool[0];
    if (!challenger) continue;

    const metricLabel =
      metric === 'area'
        ? 'Land Area'
        : metric === 'population'
          ? 'Population'
          : 'Economy (Nominal GDP)';

    const ratio = Math.max(champ.value, challenger.value) / Math.max(1, Math.min(champ.value, challenger.value));
    const ratioLabel = ratio >= 10 ? `${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
    const winner: 'champion' | 'challenger' | 'tie' =
      challenger.value > champ.value
        ? 'challenger'
        : challenger.value < champ.value
          ? 'champion'
          : 'tie';

    const larger = winner === 'challenger' ? challenger.country.name : champ.country.name;
    const smaller = winner === 'challenger' ? champ.country.name : challenger.country.name;

    return {
      metric,
      metricLabel,
      champion: champ.country,
      challenger: challenger.country,
      championValue: champ.value,
      challengerValue: challenger.value,
      championFormatted: formatHigherLowerValue(metric, champ.value),
      challengerFormatted: formatHigherLowerValue(metric, challenger.value),
      winner,
      fact:
        winner === 'tie'
          ? `${champ.country.name} and ${challenger.country.name} are virtually tied in ${metricLabel.toLowerCase()}!`
          : `${larger} is roughly ${ratioLabel} larger than ${smaller} in ${metricLabel.toLowerCase()}.`,
    };
  }

  return null;
}

/**
 * Generates a Border Detective round: identify which of 4 options shares a land border with the target country.
 */
export function buildBorderDetectiveQuestion(
  countries: CountryMetadata[],
  countriesByIso3: Record<string, CountryMetadata>,
  scope: RegionFocus = 'global',
  recentIso3: readonly string[] = [],
  rng: () => number = Math.random
): BorderDetectiveQuestion | null {
  const scoped = getEligibleSprintCountries(countries, scope);
  const withNeighbors = scoped.filter((c) =>
    c.borders.some((b) => Boolean(countriesByIso3[b]))
  );
  const pool = withNeighbors.length >= 1 ? withNeighbors : countries.filter((c) =>
    c.borders.some((b) => Boolean(countriesByIso3[b]))
  );
  if (pool.length === 0) return null;

  const recentSet = new Set(recentIso3.slice(-8));
  const fresh = pool.filter((c) => !recentSet.has(c.cca3));
  const targetPool = fresh.length > 0 ? fresh : pool;
  const target = targetPool[Math.floor(rng() * targetPool.length)];

  const validNeighbors = target.borders
    .map((iso) => countriesByIso3[iso])
    .filter((c): c is CountryMetadata => Boolean(c));
  const correctNeighbor = validNeighbors[Math.floor(rng() * validNeighbors.length)];
  if (!correctNeighbor) return null;

  const borderSet = new Set([target.cca3, ...target.borders]);
  const sameRegionDistractors = shuffleWithRng(
    countries.filter((c) => !borderSet.has(c.cca3) && c.region === target.region),
    rng
  );
  const otherDistractors = shuffleWithRng(
    countries.filter((c) => !borderSet.has(c.cca3) && c.region !== target.region),
    rng
  );

  const distractors = [...sameRegionDistractors, ...otherDistractors].slice(0, 3);
  if (distractors.length < 3) return null;

  const options = shuffleWithRng([correctNeighbor, ...distractors], rng);
  return {
    target,
    options,
    correctIso3: correctNeighbor.cca3,
    explanation: `${target.name} and ${correctNeighbor.name} share a direct land border in ${
      target.africaSubregion ?? target.subregion ?? target.region
    }.`,
  };
}

/**
 * Generates a 3-Clue Mystery Nation challenge with progressive geographical clues.
 */
export function buildMysteryDetectiveQuestion(
  countries: CountryMetadata[],
  scope: RegionFocus = 'global',
  recentIso3: readonly string[] = [],
  rng: () => number = Math.random
): MysteryDetectiveQuestion | null {
  const pool = getEligibleSprintCountries(countries, scope);
  if (pool.length < 4) return null;

  const recentSet = new Set(recentIso3.slice(-10));
  const fresh = pool.filter((c) => !recentSet.has(c.cca3));
  const targetPool = fresh.length > 0 ? fresh : pool;
  const target = targetPool[Math.floor(rng() * targetPool.length)];

  const lat = target.latlng?.[0] ?? 0;
  const climate = evaluateClimateZoneByLatitude(lat);
  const isIsland = !target.landlocked && target.borders.length === 0;
  const terrainText = isIsland
    ? 'an island nation with zero land borders'
    : target.landlocked
      ? `a landlocked country bordering ${target.borders.length} neighbors`
      : `a coastal nation with ${target.borders.length} land ${target.borders.length === 1 ? 'border' : 'borders'}`;

  const primaryLang = (target.languages ?? []).slice(0, 2).join(' & ') || 'its local language';
  const currencyName = target.currencies?.[0]?.name || 'its national currency';

  const clue1 = `Located in ${target.africaSubregion ?? target.subregion ?? target.region} (${climate.hemisphere}) inside the ${climate.shortLabel} climate zone.`;
  const clue2 = `It is ${terrainText}, where people speak ${primaryLang} and use the ${currencyName}.`;
  const clue3 = `Its capital city is ${target.capital || 'its central heartland'}, and its international code starts with ${target.callingCode || target.cca2}.`;

  const sameRegion = shuffleWithRng(
    pool.filter((c) => c.cca3 !== target.cca3 && c.region === target.region),
    rng
  );
  const fallback = shuffleWithRng(
    pool.filter((c) => c.cca3 !== target.cca3 && c.region !== target.region),
    rng
  );
  const distractors = [...sameRegion, ...fallback].slice(0, 3);
  if (distractors.length < 3) return null;

  const options = shuffleWithRng([target, ...distractors], rng);
  return {
    target,
    clues: [clue1, clue2, clue3],
    options,
    correctIso3: target.cca3,
    explanation: `Mystery solved! ${target.name} (${target.capital}) is in ${
      target.africaSubregion ?? target.subregion ?? target.region
    }.`,
  };
}

/**
 * Builds a shuffled Flag-to-Country Memory Match deck of `pairCount` pairs (2 * pairCount cards).
 */
export function buildFlagMemoryDeck(
  countries: CountryMetadata[],
  scope: RegionFocus = 'global',
  pairCount: 6 | 8 = 6,
  rng: () => number = Math.random
): MemoryCard[] {
  const pool = getEligibleSprintCountries(countries, scope);
  const source = pool.length >= pairCount ? pool : countries;
  const chosen = shuffleWithRng(source, rng).slice(0, pairCount);

  const cards: MemoryCard[] = [];
  for (const country of chosen) {
    cards.push({
      id: `${country.cca3}-flag`,
      pairIso3: country.cca3,
      kind: 'flag',
      country,
    });
    cards.push({
      id: `${country.cca3}-label`,
      pairIso3: country.cca3,
      kind: 'label',
      country,
    });
  }
  return shuffleWithRng(cards, rng);
}

/**
 * Curated Planet & Earth Science quiz deck tightly aligned with Planet Lab topics.
 */
export const PLANET_SCIENCE_QUESTIONS: PlanetScienceQuestion[] = [
  {
    id: 'sci-tilt',
    topic: 'Seasons & Orbit',
    difficulty: 'kid',
    question: 'What is the main reason Earth has Spring, Summer, Autumn, and Winter?',
    options: [
      'Earth tilts at 23.5° as it orbits the Sun',
      'Earth moves twice as close to the Sun in July',
      'The Moon blocks sunlight every six months',
      'Ocean tides push warm water to the poles',
    ],
    correctIndex: 0,
    explanation:
      'Earth’s 23.5° axial tilt changes which hemisphere leans toward the Sun, shifting sunlight angle and daylight length.',
  },
  {
    id: 'sci-core',
    topic: 'Inside Earth',
    difficulty: 'kid',
    question: 'Which layer of Earth generates our planet’s protective magnetic field?',
    options: [
      'The rocky crust under our feet',
      'The swirling liquid iron-nickel outer core',
      'The icy glaciers at the North Pole',
      'The ozone layer in the sky',
    ],
    correctIndex: 1,
    explanation:
      'Convection currents in Earth’s liquid iron-nickel outer core create a geodynamo magnetic shield against solar wind.',
  },
  {
    id: 'sci-ocean-pct',
    topic: 'Oceans & Land',
    difficulty: 'kid',
    question: 'About how much of Earth’s surface is covered by oceans?',
    options: ['About 35%', 'About 50%', 'About 71%', 'About 92%'],
    correctIndex: 2,
    explanation:
      'Roughly 71% of Earth’s surface is ocean water, while 29% is land across our seven continents.',
  },
  {
    id: 'sci-weather-layer',
    topic: 'Atmosphere',
    difficulty: 'kid',
    question: 'In which layer of Earth’s atmosphere do clouds, rain, and everyday weather happen?',
    options: ['Troposphere', 'Mesosphere', 'Thermosphere', 'Exosphere'],
    correctIndex: 0,
    explanation:
      'The troposphere (0–12 km altitude) holds ~75% of Earth’s air mass and nearly all clouds and weather systems.',
  },
  {
    id: 'sci-ozone',
    topic: 'Atmosphere',
    difficulty: 'explorer',
    question: 'Which atmospheric layer houses the protective ozone layer that absorbs harmful UV radiation?',
    options: ['Troposphere', 'Stratosphere', 'Mesosphere', 'Inner Core'],
    correctIndex: 1,
    explanation:
      'The stratosphere (12–50 km) contains the ozone layer, which absorbs high-energy ultraviolet rays from the Sun.',
  },
  {
    id: 'sci-timezone-math',
    topic: 'Math & Time Zones',
    difficulty: 'explorer',
    question: 'Earth rotates 360° in 24 hours. How many degrees of longitude equal 1 hour of solar time?',
    options: ['10°', '15°', '24°', '30°'],
    correctIndex: 1,
    explanation:
      '360° ÷ 24 hours = 15° of longitude per hour—the mathematical foundation of global time zones!',
  },
  {
    id: 'sci-tectonics-himalayas',
    topic: 'Plate Tectonics',
    difficulty: 'explorer',
    question: 'What type of tectonic plate boundary pushed up Mount Everest and the Himalayan Mountains?',
    options: [
      'Divergent rift pulling apart',
      'Continental-continental collision',
      'Horizontal transform sliding',
      'Deep ocean coral growth',
    ],
    correctIndex: 1,
    explanation:
      'The Indian Plate colliding with the Eurasian Plate crumples continental crust upward, still lifting the Himalayas today.',
  },
  {
    id: 'sci-ring-of-fire',
    topic: 'Plate Tectonics',
    difficulty: 'kid',
    question: 'Where are most of Earth’s active volcanoes and strongest earthquakes located?',
    options: [
      'Around the Pacific Ring of Fire',
      'In the middle of the Sahara Desert',
      'Only at the North Pole',
      'Inside the Amazon Rainforest',
    ],
    correctIndex: 0,
    explanation:
      'The Pacific Ring of Fire is a horseshoe of subduction zones encircling the Pacific Ocean where tectonic plates dive and melt.',
  },
  {
    id: 'sci-water-cycle',
    topic: 'Water Cycle',
    difficulty: 'kid',
    question: 'When warm sunshine turns liquid ocean water into invisible water vapor rising into the sky, what is it called?',
    options: ['Condensation', 'Evaporation', 'Precipitation', 'Erosion'],
    correctIndex: 1,
    explanation:
      'Solar energy powers evaporation, lifting water vapor upward until it cools and condenses into clouds.',
  },
  {
    id: 'sci-equator-daylight',
    topic: 'Climate & Latitude',
    difficulty: 'explorer',
    question: 'Roughly how many hours of daylight do countries right on the Equator receive year-round?',
    options: ['About 6 hours', 'About 12 hours', 'About 18 hours', '24 hours in June, 0 in December'],
    correctIndex: 1,
    explanation:
      'At 0° latitude on the Equator, day and night stay close to 12 hours each throughout the entire year.',
  },
  {
    id: 'sci-southern-winter',
    topic: 'Seasons & Orbit',
    difficulty: 'kid',
    question: 'When children in Japan or Canada celebrate warm June summer, what season is it in South Africa or Australia?',
    options: ['Summer', 'Winter', 'Spring', 'Monsoon only'],
    correctIndex: 1,
    explanation:
      'Northern and Southern Hemispheres experience opposite seasons because Earth’s tilt leans one half toward the Sun at a time.',
  },
  {
    id: 'sci-lat-km',
    topic: 'Geography Math',
    difficulty: 'explorer',
    question: 'Moving 1 degree of latitude north or south on Earth covers approximately what distance?',
    options: ['15 km', '111 km', '500 km', '1,000 km'],
    correctIndex: 1,
    explanation:
      'Earth’s meridional circumference (~40,008 km) divided by 360° equals ~111.1 km per degree of latitude.',
  },
];

export function buildPlanetScienceDeck(
  kidFriendly: boolean,
  count = 8,
  rng: () => number = Math.random
): PlanetScienceQuestion[] {
  const preferred = kidFriendly
    ? PLANET_SCIENCE_QUESTIONS.filter((q) => q.difficulty === 'kid')
    : PLANET_SCIENCE_QUESTIONS;
  const remainder = PLANET_SCIENCE_QUESTIONS.filter((q) => !preferred.includes(q));
  return [...shuffleWithRng(preferred, rng), ...shuffleWithRng(remainder, rng)].slice(
    0,
    Math.min(count, PLANET_SCIENCE_QUESTIONS.length)
  );
}

export function loadArcadeExtraScores(): ArcadeExtraHighScores {
  if (typeof window === 'undefined') return { ...DEFAULT_EXTRA_SCORES };
  try {
    const raw = window.localStorage.getItem(ARCADE_EXTRA_SCORES_KEY);
    if (!raw) return { ...DEFAULT_EXTRA_SCORES };
    const parsed = JSON.parse(raw) as Partial<ArcadeExtraHighScores>;
    return {
      higherLowerBestStreak: Number(parsed.higherLowerBestStreak) || 0,
      detectiveBestScore: Number(parsed.detectiveBestScore) || 0,
      memoryBestMoves6:
        typeof parsed.memoryBestMoves6 === 'number' ? parsed.memoryBestMoves6 : null,
      memoryBestMoves8:
        typeof parsed.memoryBestMoves8 === 'number' ? parsed.memoryBestMoves8 : null,
      scienceBestScore: Number(parsed.scienceBestScore) || 0,
    };
  } catch {
    return { ...DEFAULT_EXTRA_SCORES };
  }
}

export function saveArcadeExtraScores(next: ArcadeExtraHighScores): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ARCADE_EXTRA_SCORES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
