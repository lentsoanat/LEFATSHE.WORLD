import type {
  CountryMetadata,
  CountryOverviewMetrics,
  ExternalPortalLink,
  KnowledgeInterestCategory,
} from '../types/atlas';
import { buildCountryKnowledgeBase } from './knowledgeBase';

export interface KidCountrySpotlight {
  greeting: string;
  greetingLanguage: string;
  wonderLabel: string;
  funFact: string;
}

export interface KidCountryProfile {
  greeting: string;
  greetingLanguage: string;
  wonderLabel: string;
  funFact: string;
  sizeAnalogy: string;
  populationAnalogy: string;
  weatherTip: string;
  readAloudScript: string;
  kidSafeLinks: ExternalPortalLink[];
}

export interface KidExplorerRank {
  level: number;
  title: string;
  nextMilestone: number;
  accent: 'sky' | 'emerald' | 'amber' | 'violet' | 'rose';
}

export const KID_MODE_STORAGE_KEY = 'lefatshe:kid-mode:v1';
export const KID_PASSPORT_STORAGE_KEY = 'lefatshe:kid-passport:v1';

const CURATED_KID_SPOTLIGHTS: Record<string, KidCountrySpotlight> = {
  BWA: {
    greeting: 'Dumela!',
    greetingLanguage: 'Setswana',
    wonderLabel: 'Okavango Delta & Elephants',
    funFact:
      'Botswana is home to one of the world’s largest inland river deltas and the biggest population of African elephants on Earth!',
  },
  ZAF: {
    greeting: 'Sawubona!',
    greetingLanguage: 'isiZulu',
    wonderLabel: 'Table Mountain & Beach Penguins',
    funFact:
      'South Africa has three capital cities and a sunny beach near Cape Town where wild African penguins waddle right by the ocean!',
  },
  KEN: {
    greeting: 'Jambo!',
    greetingLanguage: 'Swahili',
    wonderLabel: 'Maasai Mara & Fast Runners',
    funFact:
      'Every year, over a million wildebeest and zebras travel across Kenya’s golden plains during the Great Migration!',
  },
  NGA: {
    greeting: 'Sannu!',
    greetingLanguage: 'Hausa',
    wonderLabel: 'Nollywood Movies & Zuma Rock',
    funFact:
      'Nigeria speaks more than 500 languages and makes more movies each year than Hollywood—its film world is called Nollywood!',
  },
  EGY: {
    greeting: 'Ahlan!',
    greetingLanguage: 'Arabic',
    wonderLabel: 'Great Pyramids & Nile River',
    funFact:
      'Ancient Egyptian builders stacked over two million giant stone blocks to build the Great Pyramid of Giza over 4,500 years ago!',
  },
  MAR: {
    greeting: 'Salam!',
    greetingLanguage: 'Arabic & Amazigh',
    wonderLabel: 'Sahara Dunes & Blue City',
    funFact:
      'Morocco has a magical mountain town called Chefchaouen where almost every wall, staircase, and doorway is painted sky blue!',
  },
  TZA: {
    greeting: 'Habari!',
    greetingLanguage: 'Swahili',
    wonderLabel: 'Mount Kilimanjaro & Serengeti',
    funFact:
      'Tanzania’s Mount Kilimanjaro is Africa’s tallest mountain—it is so high that snow sparkles at the top even near the equator!',
  },
  ETH: {
    greeting: 'Selam!',
    greetingLanguage: 'Amharic',
    wonderLabel: 'Simien Mountains & Ancient Calendar',
    funFact:
      'Ethiopia uses its own special calendar with 13 months in a year, and it is the birthplace of the very first coffee beans!',
  },
  GHA: {
    greeting: 'Akwaaba!',
    greetingLanguage: 'Akan (Twi)',
    wonderLabel: 'Kente Cloth & Cocoa Trees',
    funFact:
      'Ghana is famous for bright, hand-woven Kente cloth patterns and grows some of the tastiest cocoa beans used to make chocolate!',
  },
  RWA: {
    greeting: 'Muraho!',
    greetingLanguage: 'Kinyarwanda',
    wonderLabel: 'Land of a Thousand Hills',
    funFact:
      'Rwanda is nicknamed the Land of a Thousand Hills and protects rare mountain gorillas in its misty green rainforests!',
  },
  MDG: {
    greeting: 'Salama!',
    greetingLanguage: 'Malagasy',
    wonderLabel: 'Ring-Tailed Lemurs & Baobabs',
    funFact:
      'More than 8 out of 10 animals on Madagascar—including playful ring-tailed lemurs—live nowhere else in the entire wild world!',
  },
  JPN: {
    greeting: 'Konnichiwa!',
    greetingLanguage: 'Japanese',
    wonderLabel: 'Mount Fuji & Bullet Trains',
    funFact:
      'Japan’s super-fast Shinkansen bullet trains zoom at over 300 km/h and are famous for averaging less than a minute behind schedule across the entire year!',
  },
  FRA: {
    greeting: 'Bonjour!',
    greetingLanguage: 'French',
    wonderLabel: 'Eiffel Tower & Art Museums',
    funFact:
      'The Eiffel Tower in Paris actually grows up to 15 centimeters taller in warm summer sunshine because metal expands when heated!',
  },
  BRA: {
    greeting: 'Olá!',
    greetingLanguage: 'Portuguese',
    wonderLabel: 'Amazon Rainforest & Macaws',
    funFact:
      'Brazil’s Amazon Rainforest is home to colorful macaws, pink river dolphins, and millions of buzzing, glowing jungle creatures!',
  },
  USA: {
    greeting: 'Hello!',
    greetingLanguage: 'English',
    wonderLabel: 'Grand Canyon & Space Rockets',
    funFact:
      'The Grand Canyon in the United States is so deep and wide that you can see its swirling red rock layers from outer space!',
  },
  IND: {
    greeting: 'Namaste!',
    greetingLanguage: 'Hindi',
    wonderLabel: 'Taj Mahal & Bengal Tigers',
    funFact:
      'The board game chess was invented in ancient India, and the country is also home to Bengal tigers, peacocks, and the snowy Himalayas!',
  },
  AUS: {
    greeting: 'G’day!',
    greetingLanguage: 'English',
    wonderLabel: 'Great Barrier Reef & Kangaroos',
    funFact:
      'Australia is both a country and a continent, and there are actually more hopping kangaroos living there than people!',
  },
  GBR: {
    greeting: 'Hello!',
    greetingLanguage: 'English',
    wonderLabel: 'Big Ben & Royal Castles',
    funFact:
      'London’s famous red double-decker buses drive past ancient stone castles and giant clock towers that chime across the Thames!',
  },
  CHN: {
    greeting: 'Nǐ hǎo!',
    greetingLanguage: 'Mandarin',
    wonderLabel: 'Great Wall & Giant Pandas',
    funFact:
      'China is the wild home of bamboo-munching giant pandas and the winding Great Wall stretching thousands of kilometers across mountains!',
  },
  MEX: {
    greeting: '¡Hola!',
    greetingLanguage: 'Spanish',
    wonderLabel: 'Monarch Butterflies & Pyramids',
    funFact:
      'Millions of orange-and-black monarch butterflies fly thousands of kilometers every year to rest in Mexico’s tall pine forests!',
  },
  CAN: {
    greeting: 'Hello / Bonjour!',
    greetingLanguage: 'English & French',
    wonderLabel: 'Northern Lights & Maple Leaves',
    funFact:
      'Canada has more natural lakes than the rest of the world combined, and shimmering green Northern Lights dance across its night skies!',
  },
  ITA: {
    greeting: 'Ciao!',
    greetingLanguage: 'Italian',
    wonderLabel: 'Boot-Shaped Map & Pizza',
    funFact:
      'Look closely at Italy on the globe—it is shaped just like a giant high-heeled boot kicking the sunny island of Sicily!',
  },
};

const LANGUAGE_GREETINGS: Array<{ match: RegExp; greeting: string }> = [
  { match: /spanish/i, greeting: '¡Hola!' },
  { match: /french/i, greeting: 'Bonjour!' },
  { match: /portuguese/i, greeting: 'Olá!' },
  { match: /arabic/i, greeting: 'Ahlan!' },
  { match: /swahili/i, greeting: 'Jambo!' },
  { match: /german/i, greeting: 'Hallo!' },
  { match: /italian/i, greeting: 'Ciao!' },
  { match: /chinese|mandarin/i, greeting: 'Nǐ hǎo!' },
  { match: /japanese/i, greeting: 'Konnichiwa!' },
  { match: /korean/i, greeting: 'Annyeong!' },
  { match: /hindi/i, greeting: 'Namaste!' },
  { match: /russian/i, greeting: 'Privet!' },
  { match: /turkish/i, greeting: 'Merhaba!' },
  { match: /greek/i, greeting: 'Yia sou!' },
  { match: /dutch/i, greeting: 'Hallo!' },
  { match: /english/i, greeting: 'Hello!' },
];

function inferGreetingFromLanguages(languages: string[]): {
  greeting: string;
  greetingLanguage: string;
} {
  const primary = languages[0] || 'Local Language';
  for (const lang of languages) {
    const found = LANGUAGE_GREETINGS.find((entry) => entry.match.test(lang));
    if (found) {
      return { greeting: found.greeting, greetingLanguage: lang };
    }
  }
  return { greeting: 'Hello, Explorer!', greetingLanguage: primary };
}

/**
 * Turns raw square kilometers into an intuitive soccer-field / neighborhood comparison for kids.
 */
export function formatKidSizeAnalogy(areaKm2: number | null | undefined): string {
  if (!areaKm2 || !Number.isFinite(areaKm2) || areaKm2 <= 0) {
    return 'A special corner of our planet ready to explore!';
  }
  // 1 km^2 ≈ 140 standard soccer fields
  const soccerFields = Math.round(areaKm2 * 140);
  if (soccerFields >= 1_000_000_000) {
    return `Giant! Bigger than ${(soccerFields / 1_000_000_000).toFixed(1)} billion soccer fields!`;
  }
  if (soccerFields >= 1_000_000) {
    return `Huge! About ${Math.round(soccerFields / 1_000_000).toLocaleString()} million soccer fields!`;
  }
  if (soccerFields >= 10_000) {
    return `About ${Math.round(soccerFields / 1_000).toLocaleString()} thousand soccer fields wide!`;
  }
  return `Cozy island-size — about ${soccerFields.toLocaleString()} soccer fields!`;
}

/**
 * Turns live population count into a friendly kid-readable sentence.
 */
export function formatKidPopulationAnalogy(population: number | null | undefined): string {
  if (!population || !Number.isFinite(population) || population <= 0) {
    return 'Neighbors and explorers live all across this land!';
  }
  if (population >= 1_000_000_000) {
    return `Over ${(population / 1_000_000_000).toFixed(2)} billion people call this home!`;
  }
  if (population >= 1_000_000) {
    const millions = population >= 100_000_000 ? Math.round(population / 1_000_000) : Number((population / 1_000_000).toFixed(1));
    return `About ${millions} million people live here!`;
  }
  if (population >= 1_000) {
    return `About ${Math.round(population / 1_000).toLocaleString()} thousand people live here!`;
  }
  return `A friendly community of ${population.toLocaleString()} people!`;
}

/**
 * Converts live weather code and Celsius reading into a playful explorer packing tip.
 */
export function formatKidWeatherTip(
  tempC: number | null | undefined,
  weatherCode: number | null | undefined
): string {
  const hasTemp = typeof tempC === 'number' && Number.isFinite(tempC);
  const rounded = hasTemp ? Math.round(tempC) : null;

  if (weatherCode !== null && weatherCode !== undefined) {
    if (weatherCode >= 95) {
      return `${rounded !== null ? `${rounded}°C · ` : ''}Booming thunderclouds! Best to explore indoors with a cozy storybook.`;
    }
    if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) {
      return `${rounded !== null ? `${rounded}°C · ` : ''}Snowy adventure! Pack mittens, boots, and warm cocoa.`;
    }
    if ((weatherCode >= 51 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 82)) {
      return `${rounded !== null ? `${rounded}°C · ` : ''}Splashy rain showers! Grab a bright raincoat and umbrella.`;
    }
  }

  if (rounded !== null) {
    if (rounded >= 28) {
      return `${rounded}°C & Toasty Warm — pack sunglasses, sunscreen, and a cool water bottle!`;
    }
    if (rounded >= 20) {
      return `${rounded}°C & Pleasant — perfect T-shirt weather for outdoor exploring!`;
    }
    if (rounded >= 10) {
      return `${rounded}°C & Breezy — bring a light explorer jacket and comfy sneakers!`;
    }
    return `${rounded}°C & Chilly — bundle up with a warm hat and cozy scarf!`;
  }

  return 'Tap to spin the globe and discover sunny skies, oceans, and mountains!';
}

/**
 * Builds a complete, colourful, kid-safe Storybook Profile for any country on Earth.
 */
export function buildKidCountryProfile(
  country: CountryMetadata,
  overview?: CountryOverviewMetrics,
  tempC?: number | null,
  weatherCode?: number | null
): KidCountryProfile {
  const curated = CURATED_KID_SPOTLIGHTS[country.cca3];
  const inferred = inferGreetingFromLanguages(country.languages ?? []);

  const greeting = curated?.greeting ?? inferred.greeting;
  const greetingLanguage = curated?.greetingLanguage ?? inferred.greetingLanguage;
  const wonderLabel =
    curated?.wonderLabel ??
    `${country.africaSubregion ?? country.subregion ?? country.region} Adventure`;

  const capitalLabel = country.capital && country.capital !== 'N/A' ? country.capital : 'its heartland';
  const funFact =
    curated?.funFact ??
    `${country.name} shines in ${country.africaSubregion ?? country.subregion ?? country.region}, with ${capitalLabel} as its capital city and ${
      country.borders.length > 0
        ? `${country.borders.length} neighboring ${country.borders.length === 1 ? 'country' : 'countries'} right across the border!`
        : 'sparkling ocean waters surrounding its shores!'
    }`;

  const popValue = overview?.population?.value ?? null;
  const sizeAnalogy = formatKidSizeAnalogy(country.areaKm2);
  const populationAnalogy = formatKidPopulationAnalogy(popValue);
  const weatherTip = formatKidWeatherTip(tempC, weatherCode);

  const kidSafeCategories = new Set<KnowledgeInterestCategory>([
    'Arts & Culture',
    'Sites & Heritage',
    'Travel & Geography',
  ]);
  const kidSafeLinks = buildCountryKnowledgeBase(country)
    .filter((item) => kidSafeCategories.has(item.category))
    .slice(0, 6);

  const readAloudScript = `${greeting} Welcome to ${country.name}! Its capital city is ${capitalLabel}. ${funFact}`;

  return {
    greeting,
    greetingLanguage,
    wonderLabel,
    funFact,
    sizeAnalogy,
    populationAnalogy,
    weatherTip,
    readAloudScript,
    kidSafeLinks,
  };
}

export function getKidExplorerRank(stampCount: number): KidExplorerRank {
  if (stampCount >= 30) {
    return { level: 5, title: 'Planet Hero', nextMilestone: 50, accent: 'rose' };
  }
  if (stampCount >= 18) {
    return { level: 4, title: 'World Captain', nextMilestone: 30, accent: 'amber' };
  }
  if (stampCount >= 10) {
    return { level: 3, title: 'Continent Ranger', nextMilestone: 18, accent: 'violet' };
  }
  if (stampCount >= 4) {
    return { level: 2, title: 'Globe Hopper', nextMilestone: 10, accent: 'emerald' };
  }
  return { level: 1, title: 'Curious Cub', nextMilestone: 4, accent: 'sky' };
}

export function loadKidModePreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(KID_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveKidModePreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KID_MODE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function loadKidPassportStamps(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KID_PASSPORT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length === 3);
  } catch {
    return [];
  }
}

export function saveKidPassportStamps(stamps: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KID_PASSPORT_STORAGE_KEY, JSON.stringify(stamps));
  } catch {
    // Ignore storage errors
  }
}
