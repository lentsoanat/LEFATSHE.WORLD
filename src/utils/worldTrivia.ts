import type { CountryMetadata, CountryOverviewMetrics } from '../types/atlas';

export type TriviaCategoryId =
  | 'all'
  | 'landmarks-wonders'
  | 'nature-wildlife'
  | 'people-culture'
  | 'atlas-data';

export type TriviaDifficulty = 'kid' | 'explorer';

export interface TriviaQuestion {
  id: string;
  category: Exclude<TriviaCategoryId, 'all'>;
  difficulty: TriviaDifficulty;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  relatedIso3?: string;
}

export interface TriviaScoreState {
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  wrongCount: number;
  hintsRemaining: number;
}

export interface TriviaHighScoreRecord {
  bestScore: number;
  bestAccuracy: number;
  gamesPlayed: number;
  lastPlayedIso: string;
}

export const INITIAL_TRIVIA_SCORE_STATE: TriviaScoreState = {
  score: 0,
  streak: 0,
  bestStreak: 0,
  correctCount: 0,
  wrongCount: 0,
  hintsRemaining: 2,
};

export const TRIVIA_CATEGORIES: Array<{
  id: TriviaCategoryId;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: 'All Topics', shortLabel: 'All' },
  { id: 'landmarks-wonders', label: 'Landmarks & Wonders', shortLabel: 'Wonders' },
  { id: 'nature-wildlife', label: 'Nature & Wildlife', shortLabel: 'Nature' },
  { id: 'people-culture', label: 'People & Culture', shortLabel: 'Culture' },
  { id: 'atlas-data', label: 'Live Atlas Facts', shortLabel: 'Atlas' },
];

const TRIVIA_STORAGE_KEY = 'lefatshe:world-trivia-best:v1';

export const CURATED_TRIVIA_BANK: TriviaQuestion[] = [
  // Landmarks & Wonders
  {
    id: 'lw-giza',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'In which country do the Great Pyramids of Giza stand beside the Sphinx?',
    options: ['Egypt', 'Morocco', 'Jordan', 'Peru'],
    correctIndex: 0,
    explanation: 'The Great Pyramid of Giza in Egypt is the oldest of the Seven Wonders of the Ancient World—over 4,500 years old!',
    relatedIso3: 'EGY',
  },
  {
    id: 'lw-kilimanjaro',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'Mount Kilimanjaro, the tallest free-standing mountain in the world, rises in which country?',
    options: ['Kenya', 'Tanzania', 'Ethiopia', 'Uganda'],
    correctIndex: 1,
    explanation: 'Mount Kilimanjaro climbs 5,895 meters in northeastern Tanzania, with snowy glaciers near the equator.',
    relatedIso3: 'TZA',
  },
  {
    id: 'lw-eiffel',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'Which famous iron tower grows up to 15 cm taller during hot summer days?',
    options: ['Tokyo Tower', 'Eiffel Tower', 'CN Tower', 'Pisa Tower'],
    correctIndex: 1,
    explanation: 'Paris’s Eiffel Tower is made of puddle iron, which expands slightly in warm summer sunshine!',
    relatedIso3: 'FRA',
  },
  {
    id: 'lw-machu',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'High in the Andes Mountains, the ancient Inca city of Machu Picchu is located in which nation?',
    options: ['Chile', 'Colombia', 'Peru', 'Mexico'],
    correctIndex: 2,
    explanation: 'Machu Picchu sits above the Sacred Valley in Peru and was built by Inca engineers without mortar.',
    relatedIso3: 'PER',
  },
  {
    id: 'lw-taj',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'The gleaming white marble Taj Mahal stands in which Asian country?',
    options: ['India', 'Thailand', 'Indonesia', 'Nepal'],
    correctIndex: 0,
    explanation: 'Built in Agra, India, the Taj Mahal reflects soft pink at sunrise and golden light at sunset.',
    relatedIso3: 'IND',
  },
  {
    id: 'lw-victoria-falls',
    category: 'landmarks-wonders',
    difficulty: 'explorer',
    prompt: 'Victoria Falls—locally named Mosi-oa-Tunya ("The Smoke That Thunders")—lies on the border of Zambia and which country?',
    options: ['Namibia', 'Zimbabwe', 'Malawi', 'Mozambique'],
    correctIndex: 1,
    explanation: 'Victoria Falls spans the Zambezi River between Zambia and Zimbabwe, forming the world’s largest sheet of falling water.',
    relatedIso3: 'ZWE',
  },
  {
    id: 'lw-petra',
    category: 'landmarks-wonders',
    difficulty: 'explorer',
    prompt: 'Which country is home to Petra, the "Rose City" carved directly into pink sandstone cliffs?',
    options: ['Oman', 'Tunisia', 'Jordan', 'Lebanon'],
    correctIndex: 2,
    explanation: 'Petra in southern Jordan was the thriving capital of the Nabataean Kingdom over 2,000 years ago.',
    relatedIso3: 'JOR',
  },
  {
    id: 'lw-great-wall',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'Which country built the Great Wall stretching thousands of kilometers across mountain ridges?',
    options: ['China', 'Mongolia', 'Japan', 'South Korea'],
    correctIndex: 0,
    explanation: 'Connected across multiple dynasties, China’s Great Wall winds over deserts, grasslands, and steep mountain peaks.',
    relatedIso3: 'CHN',
  },
  {
    id: 'lw-lalibela',
    category: 'landmarks-wonders',
    difficulty: 'explorer',
    prompt: 'The 11 medieval rock-hewn churches of Lalibela were carved downward from solid volcanic rock in which country?',
    options: ['Sudan', 'Ethiopia', 'Eritrea', 'Ghana'],
    correctIndex: 1,
    explanation: 'Lalibela in northern Ethiopia is a UNESCO World Heritage treasure carved straight out of living stone in the 12th–13th centuries.',
    relatedIso3: 'ETH',
  },
  {
    id: 'lw-table-mountain',
    category: 'landmarks-wonders',
    difficulty: 'kid',
    prompt: 'Which flat-topped mountain overlooks Cape Town and is often draped in a cloud called the "tablecloth"?',
    options: ['Table Mountain', 'Mount Meru', 'Atlas Peak', 'Drakensberg Dome'],
    correctIndex: 0,
    explanation: 'Table Mountain in South Africa is one of the oldest mountains on Earth—older than the Himalayas!',
    relatedIso3: 'ZAF',
  },

  // Nature & Wildlife
  {
    id: 'nw-okavango',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'Botswana’s Okavango Delta is famous for being one of the world’s largest inland deltas and home to huge herds of which animal?',
    options: ['Polar bears', 'African elephants', 'Kangaroos', 'Giant pandas'],
    correctIndex: 1,
    explanation: 'Botswana shelters the largest population of African elephants on Earth, thriving along the seasonal waters of the Okavango.',
    relatedIso3: 'BWA',
  },
  {
    id: 'nw-madagascar',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'Wild ring-tailed lemurs live naturally on only one giant island nation. Which one is it?',
    options: ['Iceland', 'Madagascar', 'Sri Lanka', 'New Zealand'],
    correctIndex: 1,
    explanation: 'Over 80% of Madagascar’s plants and wildlife—including every wild lemur species—are found nowhere else on Earth!',
    relatedIso3: 'MDG',
  },
  {
    id: 'nw-amazon',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'Most of the Amazon Rainforest—home to macaws, jaguars, and pink river dolphins—grows in which country?',
    options: ['Brazil', 'Argentina', 'Spain', 'Australia'],
    correctIndex: 0,
    explanation: 'Roughly 60% of the Amazon Rainforest lies in Brazil, producing vast moisture clouds called "flying rivers."',
    relatedIso3: 'BRA',
  },
  {
    id: 'nw-reef',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'The Great Barrier Reef, the world’s largest coral reef system, stretches along the coast of which country?',
    options: ['Fiji', 'Philippines', 'Australia', 'Indonesia'],
    correctIndex: 2,
    explanation: 'Australia’s Great Barrier Reef stretches over 2,300 kilometers and is visible from astronauts’ space station windows!',
    relatedIso3: 'AUS',
  },
  {
    id: 'nw-penguins-sa',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'At Boulders Beach near Cape Town, which tuxedo-feathered seabirds waddle on warm sandy beaches?',
    options: ['Puffins', 'African penguins', 'Flamingos', 'Albatrosses'],
    correctIndex: 1,
    explanation: 'African penguins thrive in sunny South Africa and Namibia—proving penguins don’t only live in icy Antarctica!',
    relatedIso3: 'ZAF',
  },
  {
    id: 'nw-gorillas',
    category: 'nature-wildlife',
    difficulty: 'explorer',
    prompt: 'Misty Virunga volcanic forests in Rwanda, Uganda, and DR Congo protect which rare great ape?',
    options: ['Orangutan', 'Mountain gorilla', 'Gibbon', 'Bonobo'],
    correctIndex: 1,
    explanation: 'Dedicated conservation across Rwanda, Uganda, and DR Congo has helped mountain gorilla numbers steadily rebound.',
    relatedIso3: 'RWA',
  },
  {
    id: 'nw-canada-lakes',
    category: 'nature-wildlife',
    difficulty: 'explorer',
    prompt: 'Which country contains more natural freshwater lakes than all other countries in the world combined?',
    options: ['Finland', 'Russia', 'Canada', 'Norway'],
    correctIndex: 2,
    explanation: 'Canada holds over 60% of all natural lakes on Earth—more than 870,000 lakes over 10 hectares in size!',
    relatedIso3: 'CAN',
  },
  {
    id: 'nw-monarch',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'Every autumn, millions of bright orange monarch butterflies fly south to winter in the pine forests of which country?',
    options: ['Mexico', 'Brazil', 'Portugal', 'Japan'],
    correctIndex: 0,
    explanation: 'Monarch butterflies migrate up to 4,800 kilometers from Canada and the US to the mountain sanctuaries of central Mexico!',
    relatedIso3: 'MEX',
  },
  {
    id: 'nw-namib',
    category: 'nature-wildlife',
    difficulty: 'explorer',
    prompt: 'Where do the towering crimson sand dunes of the Namib Desert—the world’s oldest desert—meet the Atlantic Ocean?',
    options: ['Senegal', 'Namibia', 'Algeria', 'Oman'],
    correctIndex: 1,
    explanation: 'Namibia’s coastal dunes at Sossusvlei and Sandwich Harbour rise over 300 meters right beside cool Atlantic fog.',
    relatedIso3: 'NAM',
  },
  {
    id: 'nw-nile',
    category: 'nature-wildlife',
    difficulty: 'kid',
    prompt: 'Which mighty river flows northward through 11 African countries before emptying into the Mediterranean Sea?',
    options: ['Congo River', 'Nile River', 'Zambezi River', 'Niger River'],
    correctIndex: 1,
    explanation: 'The Nile River winds roughly 6,650 kilometers through Northeastern Africa, nourished by the White Nile and Blue Nile.',
    relatedIso3: 'EGY',
  },

  // People & Culture
  {
    id: 'pc-nollywood',
    category: 'people-culture',
    difficulty: 'kid',
    prompt: 'Which West African country has the booming movie industry nicknamed "Nollywood" and speaks over 500 languages?',
    options: ['Ghana', 'Nigeria', 'Senegal', 'Cameroon'],
    correctIndex: 1,
    explanation: 'Nigeria’s Nollywood is one of the largest film producers on Earth by volume, alongside vibrant Afrobeats music!',
    relatedIso3: 'NGA',
  },
  {
    id: 'pc-ethiopia-calendar',
    category: 'people-culture',
    difficulty: 'explorer',
    prompt: 'Which country follows a traditional solar calendar with 13 months in every year?',
    options: ['Thailand', 'Ethiopia', 'Morocco', 'Greece'],
    correctIndex: 1,
    explanation: 'Ethiopia’s calendar has twelve 30-day months plus a short 13th month called Pagume, putting it about 7–8 years behind the Gregorian calendar.',
    relatedIso3: 'ETH',
  },
  {
    id: 'pc-italy-shape',
    category: 'people-culture',
    difficulty: 'kid',
    prompt: 'Which Mediterranean country is famous for pizza, pasta, and being shaped like a giant boot on the map?',
    options: ['Spain', 'Greece', 'Italy', 'Croatia'],
    correctIndex: 2,
    explanation: 'Italy’s peninsula forms a distinctive boot shape kicking the sunny island of Sicily in the Mediterranean Sea!',
    relatedIso3: 'ITA',
  },
  {
    id: 'pc-kente',
    category: 'people-culture',
    difficulty: 'kid',
    prompt: 'Brightly patterned, hand-woven Kente cloth is a celebrated cultural treasure from which West African country?',
    options: ['Ghana', 'Kenya', 'Tunisia', 'Angola'],
    correctIndex: 0,
    explanation: 'Woven by Akan and Ewe master weavers in Ghana, every color and geometric motif in Kente cloth tells a meaningful proverb.',
    relatedIso3: 'GHA',
  },
  {
    id: 'pc-shinkansen',
    category: 'people-culture',
    difficulty: 'kid',
    prompt: 'The sleek Shinkansen "bullet trains" zoom past snow-capped Mount Fuji in which island nation?',
    options: ['Taiwan', 'Japan', 'United Kingdom', 'New Zealand'],
    correctIndex: 1,
    explanation: 'Japan’s Shinkansen network carries millions of passengers at over 300 km/h with legendary on-time precision.',
    relatedIso3: 'JPN',
  },
  {
    id: 'pc-chess',
    category: 'people-culture',
    difficulty: 'explorer',
    prompt: 'The ancient strategy board game Chaturanga—the ancestor of modern chess—was invented in which country?',
    options: ['India', 'Egypt', 'Persia', 'Greece'],
    correctIndex: 0,
    explanation: 'Chess originated in northern India around the 6th century CE before traveling along Silk Road trade routes worldwide.',
    relatedIso3: 'IND',
  },
  {
    id: 'pc-three-capitals',
    category: 'people-culture',
    difficulty: 'explorer',
    prompt: 'Which country uniquely splits its government across three official capitals: Pretoria, Cape Town, and Bloemfontein?',
    options: ['Nigeria', 'South Africa', 'Bolivia', 'Switzerland'],
    correctIndex: 1,
    explanation: 'South Africa divides executive (Pretoria), legislative (Cape Town), and judicial (Bloemfontein) branches across three cities!',
    relatedIso3: 'ZAF',
  },
  {
    id: 'pc-chefchaouen',
    category: 'people-culture',
    difficulty: 'kid',
    prompt: 'Where can explorers stroll through Chefchaouen, the dreamy mountain town painted almost entirely in shades of sky blue?',
    options: ['Morocco', 'Portugal', 'Turkey', 'Chile'],
    correctIndex: 0,
    explanation: 'Nestled in Morocco’s Rif Mountains, Chefchaouen is nicknamed the "Blue Pearl" for its vibrant cobalt and powder-blue lanes.',
    relatedIso3: 'MAR',
  },
  {
    id: 'pc-swahili',
    category: 'people-culture',
    difficulty: 'kid',
    prompt: 'If a friendly explorer greets you with "Jambo!" or "Habari!", which widely spoken East African language are they speaking?',
    options: ['Amharic', 'Swahili', 'Setswana', 'Yoruba'],
    correctIndex: 1,
    explanation: 'Kiswahili (Swahili) connects over 200 million speakers across Kenya, Tanzania, Uganda, Rwanda, DR Congo, and beyond!',
    relatedIso3: 'KEN',
  },
  {
    id: 'pc-timbuktu',
    category: 'people-culture',
    difficulty: 'explorer',
    prompt: 'The legendary medieval university city of Timbuktu, famed for hundreds of thousands of astronomy and math manuscripts, is in which country?',
    options: ['Niger', 'Mali', 'Chad', 'Senegal'],
    correctIndex: 1,
    explanation: 'Located near the Niger River in Mali, Timbuktu’s Sankore University drew scholars from across Africa and the Mediterranean.',
    relatedIso3: 'MLI',
  },
];

function shuffleItems<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates dynamic, real-data trivia questions directly from the loaded World Atlas countries & World Bank metrics.
 */
export function buildLiveAtlasTriviaQuestions(
  countries: CountryMetadata[],
  overviewByIso3: Record<string, CountryOverviewMetrics>,
  rng: () => number = Math.random
): TriviaQuestion[] {
  const validBase = countries.filter((c) => Boolean(c.cca3 && c.name));
  if (validBase.length < 4) return [];

  const questions: TriviaQuestion[] = [];

  // 1. Population comparison questions (up to 4) using live World Bank population metrics
  const withPop = validBase.filter((c) => {
    const pop = overviewByIso3[c.cca3]?.population?.value;
    return typeof pop === 'number' && Number.isFinite(pop) && pop > 0;
  });
  const popShuffled = shuffleItems(withPop, rng);
  for (let i = 0; i < 4 && i * 4 + 4 <= popShuffled.length; i += 1) {
    const group = popShuffled.slice(i * 4, i * 4 + 4);
    const ranked = [...group].sort((a, b) => {
      const popA = overviewByIso3[a.cca3]?.population?.value ?? 0;
      const popB = overviewByIso3[b.cca3]?.population?.value ?? 0;
      return popB - popA;
    });
    const winner = ranked[0];
    const runnerUp = ranked[1];
    const winPop = overviewByIso3[winner.cca3]?.population?.value ?? 0;
    const runPop = overviewByIso3[runnerUp.cca3]?.population?.value ?? 0;
    // Skip overly close ties
    if (winPop <= 0 || winPop < runPop * 1.2) continue;

    const optionsList = shuffleItems(group, rng);
    const correctIndex = optionsList.findIndex((c) => c.cca3 === winner.cca3) as 0 | 1 | 2 | 3;
    const popMillions =
      winPop >= 1_000_000_000
        ? `${(winPop / 1_000_000_000).toFixed(2)} billion`
        : winPop >= 1_000_000
          ? `${(winPop / 1_000_000).toFixed(1)} million`
          : winPop.toLocaleString();

    questions.push({
      id: `live-pop-${i}-${winner.cca3}`,
      category: 'atlas-data',
      difficulty: 'kid',
      prompt: 'Which of these four countries has the largest population?',
      options: [
        optionsList[0].name,
        optionsList[1].name,
        optionsList[2].name,
        optionsList[3].name,
      ],
      correctIndex,
      explanation: `${winner.name} leads this group with about ${popMillions} people!`,
      relatedIso3: winner.cca3,
    });
  }

  // 2. Land area comparison questions (up to 3)
  const withArea = validBase.filter(
    (c): c is CountryMetadata & { areaKm2: number } =>
      typeof c.areaKm2 === 'number' && Number.isFinite(c.areaKm2) && c.areaKm2 > 0
  );
  const areaShuffled = shuffleItems(withArea, rng);
  for (let i = 0; i < 3 && i * 4 + 4 <= areaShuffled.length; i += 1) {
    const group = areaShuffled.slice(i * 4, i * 4 + 4);
    const ranked = [...group].sort((a, b) => b.areaKm2 - a.areaKm2);
    const winner = ranked[0];
    const runnerUp = ranked[1];
    if (winner.areaKm2 < runnerUp.areaKm2 * 1.25) continue;

    const optionsList = shuffleItems(group, rng);
    const correctIndex = optionsList.findIndex((c) => c.cca3 === winner.cca3) as 0 | 1 | 2 | 3;
    questions.push({
      id: `live-area-${i}-${winner.cca3}`,
      category: 'atlas-data',
      difficulty: 'kid',
      prompt: 'Which of these countries covers the largest land area on the globe?',
      options: [
        optionsList[0].name,
        optionsList[1].name,
        optionsList[2].name,
        optionsList[3].name,
      ],
      correctIndex,
      explanation: `${winner.name} spans ${Math.round(winner.areaKm2).toLocaleString()} km²—the biggest footprint in this lineup!`,
      relatedIso3: winner.cca3,
    });
  }

  // 3. Continent / subregion explorer question (up to 3)
  const valid = validBase;
  const distinctRegions = Array.from(new Set(valid.map((c) => c.region).filter(Boolean)));
  if (distinctRegions.length >= 4) {
    const regionPool = shuffleItems(valid, rng).slice(0, 3);
    for (const target of regionPool) {
      const otherRegions = shuffleItems(
        distinctRegions.filter((r) => r !== target.region),
        rng
      ).slice(0, 3);
      if (otherRegions.length < 3) continue;
      const choices = shuffleItems([target.region, ...otherRegions], rng);
      const correctIndex = choices.indexOf(target.region) as 0 | 1 | 2 | 3;
      questions.push({
        id: `live-region-${target.cca3}`,
        category: 'atlas-data',
        difficulty: 'kid',
        prompt: `On which continent or world region would you find ${target.name}?`,
        options: [choices[0], choices[1], choices[2], choices[3]],
        correctIndex,
        explanation: `${target.name} is located in ${target.africaSubregion ?? target.subregion ?? target.region} (${target.region}), with ${target.capital || 'its capital'} as a major hub.`,
        relatedIso3: target.cca3,
      });
    }
  }

  return questions;
}

/**
 * Builds a complete shuffled World Trivia deck filtered by category and audience difficulty.
 */
export function buildWorldTriviaDeck(params: {
  category: TriviaCategoryId;
  kidFriendly: boolean;
  count: number;
  countries: CountryMetadata[];
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  rng?: () => number;
}): TriviaQuestion[] {
  const { category, kidFriendly, count, countries, overviewByIso3, rng = Math.random } = params;

  const dynamicAtlas = buildLiveAtlasTriviaQuestions(countries, overviewByIso3, rng);
  const combined = [...CURATED_TRIVIA_BANK, ...dynamicAtlas];

  const byCategory =
    category === 'all' ? combined : combined.filter((q) => q.category === category);

  const preferred = kidFriendly
    ? byCategory.filter((q) => q.difficulty === 'kid')
    : byCategory;

  const primaryShuffled = shuffleItems(preferred, rng);
  if (primaryShuffled.length >= count) {
    return primaryShuffled.slice(0, count);
  }

  // Top up gracefully if a narrow category + kid filter has fewer than `count` items
  const usedIds = new Set(primaryShuffled.map((q) => q.id));
  const fallbackPool = shuffleItems(
    byCategory.filter((q) => !usedIds.has(q.id)),
    rng
  );
  return [...primaryShuffled, ...fallbackPool].slice(0, count);
}

/**
 * Computes two wrong option indices to hide when the player uses a 50/50 Hint lifeline.
 */
export function pickFiftyFiftyEliminations(
  correctIndex: 0 | 1 | 2 | 3,
  rng: () => number = Math.random
): number[] {
  const wrongIndices = [0, 1, 2, 3].filter((idx) => idx !== correctIndex);
  return shuffleItems(wrongIndices, rng).slice(0, 2);
}

export function evaluateTriviaAnswer(
  state: TriviaScoreState,
  isCorrect: boolean
): { nextState: TriviaScoreState; pointsAwarded: number } {
  if (isCorrect) {
    const nextStreak = state.streak + 1;
    const pointsAwarded = 100 + (nextStreak >= 3 ? 50 : nextStreak === 2 ? 25 : 0);
    return {
      pointsAwarded,
      nextState: {
        ...state,
        score: state.score + pointsAwarded,
        streak: nextStreak,
        bestStreak: Math.max(state.bestStreak, nextStreak),
        correctCount: state.correctCount + 1,
      },
    };
  }

  return {
    pointsAwarded: 0,
    nextState: {
      ...state,
      streak: 0,
      wrongCount: state.wrongCount + 1,
    },
  };
}

export function loadTriviaHighScores(): Record<string, TriviaHighScoreRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TRIVIA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TriviaHighScoreRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTriviaHighScore(
  bucketKey: string,
  score: number,
  accuracyPct: number
): { record: TriviaHighScoreRecord; isNewBest: boolean } {
  const all = loadTriviaHighScores();
  const prev = all[bucketKey];
  const isNewBest = !prev || score > prev.bestScore;
  const record: TriviaHighScoreRecord = {
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracyPct),
    gamesPlayed: (prev?.gamesPlayed ?? 0) + 1,
    lastPlayedIso: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        TRIVIA_STORAGE_KEY,
        JSON.stringify({
          ...all,
          [bucketKey]: record,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  return { record, isNewBest };
}
