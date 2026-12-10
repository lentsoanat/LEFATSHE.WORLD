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
  wildlifeOrNature: string;
  cultureNote: string;
}

export interface KidPackingItem {
  id: string;
  label: string;
  icon: 'sun' | 'rain' | 'snow' | 'jacket' | 'water' | 'binoculars';
}

export interface KidCountryProfile {
  greeting: string;
  greetingLanguage: string;
  wonderLabel: string;
  funFact: string;
  wildlifeOrNature: string;
  cultureNote: string;
  sizeAnalogy: string;
  sizeScalePercent: number;
  populationAnalogy: string;
  populationScalePercent: number;
  weatherTip: string;
  packingItems: KidPackingItem[];
  readAloudScript: string;
  kidSafeLinks: ExternalPortalLink[];
}

export interface KidExplorerRank {
  level: number;
  title: string;
  nextMilestone: number;
  accent: 'sky' | 'emerald' | 'amber' | 'violet' | 'rose';
}

export interface KidCountryMiniQuiz {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface KidExplorerMission {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
  suggestedRegion?: string;
}

export interface KidContinentProgress {
  region: string;
  visited: number;
  total: number;
}

export const KID_MODE_STORAGE_KEY = 'lefatshe:kid-mode:v1';
export const KID_PASSPORT_STORAGE_KEY = 'lefatshe:kid-passport:v1';
export const KID_QUIZ_STARS_STORAGE_KEY = 'lefatshe:kid-quiz-stars:v1';

const CURATED_KID_SPOTLIGHTS: Record<string, KidCountrySpotlight> = {
  BWA: {
    greeting: 'Dumela!',
    greetingLanguage: 'Setswana',
    wonderLabel: 'Okavango Delta & Elephants',
    funFact:
      'Botswana is home to one of the world’s largest inland river deltas and the biggest population of African elephants on Earth!',
    wildlifeOrNature: 'African elephants, painted wild dogs, hippos, and shimmering Okavango waterways.',
    cultureNote: 'Storytelling, basket weaving, and warm community greetings are treasured traditions.',
  },
  ZAF: {
    greeting: 'Sawubona!',
    greetingLanguage: 'isiZulu',
    wonderLabel: 'Table Mountain & Beach Penguins',
    funFact:
      'South Africa has three capital cities and a sunny beach near Cape Town where wild African penguins waddle right by the ocean!',
    wildlifeOrNature: 'African penguins, lions, rhinos, whales, and flat-topped Table Mountain.',
    cultureNote: 'Nicknamed the Rainbow Nation, with 11+ official languages and joyful choral music.',
  },
  KEN: {
    greeting: 'Jambo!',
    greetingLanguage: 'Swahili',
    wonderLabel: 'Maasai Mara & Fast Runners',
    funFact:
      'Every year, over a million wildebeest and zebras travel across Kenya’s golden plains during the Great Migration!',
    wildlifeOrNature: 'Giraffes, cheetahs, flamingos, and sweeping savanna grasslands.',
    cultureNote: 'Kenya is famous for colorful Maasai beadwork and some of the fastest marathon runners on Earth.',
  },
  NGA: {
    greeting: 'Sannu!',
    greetingLanguage: 'Hausa',
    wonderLabel: 'Nollywood Movies & Zuma Rock',
    funFact:
      'Nigeria speaks more than 500 languages and makes more movies each year than Hollywood—its film world is called Nollywood!',
    wildlifeOrNature: 'Tropical rainforests, giant Zuma Rock monolith, and lush river deltas.',
    cultureNote: 'Home to Afrobeats rhythms, vibrant Yoruba and Igbo textiles, and delicious jollof rice.',
  },
  EGY: {
    greeting: 'Ahlan!',
    greetingLanguage: 'Arabic',
    wonderLabel: 'Great Pyramids & Nile River',
    funFact:
      'Ancient Egyptian builders stacked over two million giant stone blocks to build the Great Pyramid of Giza over 4,500 years ago!',
    wildlifeOrNature: 'The mighty Nile River, golden Sahara dunes, and colorful Red Sea coral reefs.',
    cultureNote: 'Ancient Egyptians invented hieroglyphic picture writing and early papyrus paper.',
  },
  MAR: {
    greeting: 'Salam!',
    greetingLanguage: 'Arabic & Amazigh',
    wonderLabel: 'Sahara Dunes & Blue City',
    funFact:
      'Morocco has a magical mountain town called Chefchaouen where almost every wall, staircase, and doorway is painted sky blue!',
    wildlifeOrNature: 'Snow-capped Atlas Mountains, Sahara camel dunes, and Atlantic surf coasts.',
    cultureNote: 'Famous for mosaic zellige tile art, lively spice markets, and sweet mint tea.',
  },
  TZA: {
    greeting: 'Habari!',
    greetingLanguage: 'Swahili',
    wonderLabel: 'Mount Kilimanjaro & Serengeti',
    funFact:
      'Tanzania’s Mount Kilimanjaro is Africa’s tallest mountain—it is so high that snow sparkles at the top even near the equator!',
    wildlifeOrNature: 'Snowy volcanic peaks, Serengeti wildlife plains, and turquoise Zanzibar reefs.',
    cultureNote: 'Artists paint bright Tingatinga animal paintings using bold dots and playful shapes.',
  },
  ETH: {
    greeting: 'Selam!',
    greetingLanguage: 'Amharic',
    wonderLabel: 'Simien Mountains & Ancient Calendar',
    funFact:
      'Ethiopia uses its own special calendar with 13 months in a year, and it is the birthplace of the very first coffee beans!',
    wildlifeOrNature: 'Highland cliffs, gelada baboons, and the towering Simien Mountains.',
    cultureNote: 'Famous for rock-hewn churches at Lalibela and shared injera flatbread feasts.',
  },
  GHA: {
    greeting: 'Akwaaba!',
    greetingLanguage: 'Akan (Twi)',
    wonderLabel: 'Kente Cloth & Cocoa Trees',
    funFact:
      'Ghana is famous for bright, hand-woven Kente cloth patterns and grows some of the tastiest cocoa beans used to make chocolate!',
    wildlifeOrNature: 'Rainforest canopy walkways, Lake Volta, and golden Atlantic beaches.',
    cultureNote: 'Every color and geometric pattern in Kente cloth tells a meaningful story or proverb.',
  },
  RWA: {
    greeting: 'Muraho!',
    greetingLanguage: 'Kinyarwanda',
    wonderLabel: 'Land of a Thousand Hills',
    funFact:
      'Rwanda is nicknamed the Land of a Thousand Hills and protects rare mountain gorillas in its misty green rainforests!',
    wildlifeOrNature: 'Misty bamboo volcanoes, mountain gorillas, and emerald terraced hills.',
    cultureNote: 'Communities gather for Umuganda, a monthly day of helping neighbors and caring for nature.',
  },
  MDG: {
    greeting: 'Salama!',
    greetingLanguage: 'Malagasy',
    wonderLabel: 'Ring-Tailed Lemurs & Baobabs',
    funFact:
      'More than 8 out of 10 animals on Madagascar—including playful ring-tailed lemurs—live nowhere else in the entire wild world!',
    wildlifeOrNature: 'Ring-tailed lemurs, chameleons, and giant bottle-shaped baobab trees.',
    cultureNote: 'Island music blends African and Southeast Asian rhythms on the bamboo valiha harp.',
  },
  JPN: {
    greeting: 'Konnichiwa!',
    greetingLanguage: 'Japanese',
    wonderLabel: 'Mount Fuji & Bullet Trains',
    funFact:
      'Japan’s super-fast Shinkansen bullet trains zoom at over 300 km/h and are famous for averaging less than a minute behind schedule across the entire year!',
    wildlifeOrNature: 'Snow-capped Mount Fuji, pink cherry blossoms, and hot-spring snow monkeys.',
    cultureNote: 'Kids learn origami paper folding, calligraphy, and celebrate seasonal festivals.',
  },
  FRA: {
    greeting: 'Bonjour!',
    greetingLanguage: 'French',
    wonderLabel: 'Eiffel Tower & Art Museums',
    funFact:
      'The Eiffel Tower in Paris actually grows up to 15 centimeters taller in warm summer sunshine because metal expands when heated!',
    wildlifeOrNature: 'Snowy French Alps, lavender valleys, and Mediterranean coastlines.',
    cultureNote: 'Home to famous painters, crisp croissants, and the historic Louvre museum.',
  },
  BRA: {
    greeting: 'Olá!',
    greetingLanguage: 'Portuguese',
    wonderLabel: 'Amazon Rainforest & Macaws',
    funFact:
      'Brazil’s Amazon Rainforest is home to colorful macaws, pink river dolphins, and millions of buzzing, glowing jungle creatures!',
    wildlifeOrNature: 'Scarlet macaws, jaguars, pink river dolphins, and the giant Amazon River.',
    cultureNote: 'Celebrates samba drums, joyful carnival parades, and world-famous soccer skills.',
  },
  USA: {
    greeting: 'Hello!',
    greetingLanguage: 'English',
    wonderLabel: 'Grand Canyon & Space Rockets',
    funFact:
      'The Grand Canyon in the United States is so deep and wide that you can see its swirling red rock layers from outer space!',
    wildlifeOrNature: 'Giant redwood trees, bald eagles, erupting geysers, and vast canyons.',
    cultureNote: 'Jazz music, national parks, and space exploration missions all grew here.',
  },
  IND: {
    greeting: 'Namaste!',
    greetingLanguage: 'Hindi',
    wonderLabel: 'Taj Mahal & Bengal Tigers',
    funFact:
      'The board game chess was invented in ancient India, and the country is also home to Bengal tigers, peacocks, and the snowy Himalayas!',
    wildlifeOrNature: 'Bengal tigers, Indian elephants, dancing peacocks, and Himalayan peaks.',
    cultureNote: 'Celebrates Diwali, the Festival of Lights, colorful Holi powders, and rich spices.',
  },
  AUS: {
    greeting: 'G’day!',
    greetingLanguage: 'English',
    wonderLabel: 'Great Barrier Reef & Kangaroos',
    funFact:
      'Australia is both a country and a continent, and there are actually more hopping kangaroos living there than people!',
    wildlifeOrNature: 'Kangaroos, sleepy koalas, platypuses, and the Great Barrier Coral Reef.',
    cultureNote: 'Indigenous Australians have shared Dreamtime stories and dot art for tens of thousands of years.',
  },
  GBR: {
    greeting: 'Hello!',
    greetingLanguage: 'English',
    wonderLabel: 'Big Ben & Royal Castles',
    funFact:
      'London’s famous red double-decker buses drive past ancient stone castles and giant clock towers that chime across the Thames!',
    wildlifeOrNature: 'Rolling green highlands, dramatic sea cliffs, and misty lochs.',
    cultureNote: 'Birthplace of beloved storybook worlds, museums, and historic stone circles like Stonehenge.',
  },
  CHN: {
    greeting: 'Nǐ hǎo!',
    greetingLanguage: 'Mandarin',
    wonderLabel: 'Great Wall & Giant Pandas',
    funFact:
      'China is the wild home of bamboo-munching giant pandas and the winding Great Wall stretching thousands of kilometers across mountains!',
    wildlifeOrNature: 'Giant pandas, golden snub-nosed monkeys, bamboo forests, and towering karst peaks.',
    cultureNote: 'Invented paper, the magnetic compass, kites, and joyful Lunar New Year dragon dances.',
  },
  MEX: {
    greeting: '¡Hola!',
    greetingLanguage: 'Spanish',
    wonderLabel: 'Monarch Butterflies & Pyramids',
    funFact:
      'Millions of orange-and-black monarch butterflies fly thousands of kilometers every year to rest in Mexico’s tall pine forests!',
    wildlifeOrNature: 'Migrating monarch butterflies, turquoise cenote caves, and volcanic mountains.',
    cultureNote: 'Famous for mariachi music, ancient Mayan pyramids, and bright folk art.',
  },
  CAN: {
    greeting: 'Hello / Bonjour!',
    greetingLanguage: 'English & French',
    wonderLabel: 'Northern Lights & Maple Leaves',
    funFact:
      'Canada has more natural lakes than the rest of the world combined, and shimmering green Northern Lights dance across its night skies!',
    wildlifeOrNature: 'Moose, polar bears, beavers, rocky peaks, and sparkling glacial lakes.',
    cultureNote: 'Known for maple syrup harvests, ice hockey, and warm multicultural cities.',
  },
  ITA: {
    greeting: 'Ciao!',
    greetingLanguage: 'Italian',
    wonderLabel: 'Boot-Shaped Map & Pizza',
    funFact:
      'Look closely at Italy on the globe—it is shaped just like a giant high-heeled boot kicking the sunny island of Sicily!',
    wildlifeOrNature: 'Sun-drenched Mediterranean islands, snowy Dolomite peaks, and active Mount Etna.',
    cultureNote: 'Home to ancient Roman amphitheaters, Renaissance inventors, opera, and pasta.',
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

function inferBiomeAndCulture(country: CountryMetadata): {
  wildlifeOrNature: string;
  cultureNote: string;
} {
  const lat = Math.abs(country.latlng?.[0] ?? 20);
  const isIsland = !country.landlocked && country.borders.length === 0;
  let wildlifeOrNature: string;

  if (isIsland) {
    wildlifeOrNature = `Surrounded by sparkling ocean waters, ${country.name} is an island habitat for seabirds, coral reefs, and marine life.`;
  } else if (lat >= 58) {
    wildlifeOrNature = `Far toward the poles, ${country.name} enjoys crisp northern winds, pine forests, and dramatic winter skies.`;
  } else if (lat <= 18) {
    wildlifeOrNature = `Near the warm equator, ${country.name} bursts with tropical sunshine, lush trees, and vibrant birdlife.`;
  } else if (country.landlocked) {
    wildlifeOrNature = `Tucked inland among ${country.borders.length} neighbors, ${country.name} features scenic hills, rivers, and highland trails.`;
  } else {
    wildlifeOrNature = `Blending breezy coastlines with inland valleys, ${country.name} shelters diverse wildlife and seasonal landscapes.`;
  }

  const langList = (country.languages ?? []).slice(0, 2);
  const currencyName = country.currencies?.[0]?.name;
  const cultureNote =
    langList.length > 0 && currencyName
      ? `People here speak ${langList.join(' and ')} and trade using the ${currencyName}.`
      : `Families across ${country.africaSubregion ?? country.subregion ?? country.region} share rich music, local dishes, and proud traditions.`;

  return { wildlifeOrNature, cultureNote };
}

/**
 * Turns raw square kilometers into an intuitive soccer-field comparison for kids.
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
 * Computes a logarithmic visual meter percent [12..100] comparing country area against Earth's nations.
 */
export function computeKidSizeScalePercent(areaKm2: number | null | undefined): number {
  if (!areaKm2 || !Number.isFinite(areaKm2) || areaKm2 <= 0) return 24;
  // log10 range: ~2 (100 km²) -> ~7.23 (Russia 17M km²)
  const logVal = Math.log10(Math.max(50, areaKm2));
  const norm = (logVal - 1.7) / (7.25 - 1.7);
  return Math.round(Math.max(12, Math.min(100, 12 + norm * 88)));
}

/**
 * Computes a logarithmic visual meter percent [12..100] comparing country population against Earth's nations.
 */
export function computeKidPopulationScalePercent(population: number | null | undefined): number {
  if (!population || !Number.isFinite(population) || population <= 0) return 26;
  // log10 range: ~4.5 (30k) -> ~9.15 (1.4B)
  const logVal = Math.log10(Math.max(10_000, population));
  const norm = (logVal - 4.0) / (9.2 - 4.0);
  return Math.round(Math.max(12, Math.min(100, 12 + norm * 88)));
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
    const millions =
      population >= 100_000_000
        ? Math.round(population / 1_000_000)
        : Number((population / 1_000_000).toFixed(1));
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
 * Builds visual explorer backpack gear recommendations matching current live weather.
 */
export function buildKidPackingItems(
  tempC: number | null | undefined,
  weatherCode: number | null | undefined
): KidPackingItem[] {
  const items: KidPackingItem[] = [];
  const hasTemp = typeof tempC === 'number' && Number.isFinite(tempC);
  const rounded = hasTemp ? Math.round(tempC) : null;

  if (weatherCode !== null && weatherCode !== undefined) {
    if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) {
      items.push({ id: 'snow', label: 'Warm mittens & boots', icon: 'snow' });
    } else if (
      weatherCode >= 95 ||
      (weatherCode >= 51 && weatherCode <= 67) ||
      (weatherCode >= 80 && weatherCode <= 82)
    ) {
      items.push({ id: 'rain', label: 'Raincoat & umbrella', icon: 'rain' });
    }
  }

  if (rounded !== null) {
    if (rounded >= 26) {
      items.push({ id: 'sun', label: 'Sun hat & sunglasses', icon: 'sun' });
      items.push({ id: 'water', label: 'Cool water bottle', icon: 'water' });
    } else if (rounded >= 14) {
      items.push({ id: 'jacket', label: 'Light adventure jacket', icon: 'jacket' });
      items.push({ id: 'water', label: 'Explorer water bottle', icon: 'water' });
    } else {
      items.push({ id: 'snow', label: 'Cozy coat & scarf', icon: 'snow' });
    }
  } else if (items.length === 0) {
    items.push({ id: 'sun', label: 'Sun cap & sneakers', icon: 'sun' });
    items.push({ id: 'water', label: 'Explorer water bottle', icon: 'water' });
  }

  items.push({ id: 'binoculars', label: 'Wildlife binoculars', icon: 'binoculars' });
  return items.slice(0, 3);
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
  const inferredNature = inferBiomeAndCulture(country);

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

  const wildlifeOrNature = curated?.wildlifeOrNature ?? inferredNature.wildlifeOrNature;
  const cultureNote = curated?.cultureNote ?? inferredNature.cultureNote;

  const popValue = overview?.population?.value ?? null;
  const sizeAnalogy = formatKidSizeAnalogy(country.areaKm2);
  const sizeScalePercent = computeKidSizeScalePercent(country.areaKm2);
  const populationAnalogy = formatKidPopulationAnalogy(popValue);
  const populationScalePercent = computeKidPopulationScalePercent(popValue);
  const weatherTip = formatKidWeatherTip(tempC, weatherCode);
  const packingItems = buildKidPackingItems(tempC, weatherCode);

  const kidSafeCategories = new Set<KnowledgeInterestCategory>([
    'Arts & Culture',
    'Sites & Heritage',
    'Travel & Geography',
  ]);
  const kidSafeLinks = buildCountryKnowledgeBase(country)
    .filter((item) => kidSafeCategories.has(item.category))
    .slice(0, 6);

  const readAloudScript = `${greeting} Welcome to ${country.name}! Its capital city is ${capitalLabel}. ${funFact} ${wildlifeOrNature}`;

  return {
    greeting,
    greetingLanguage,
    wonderLabel,
    funFact,
    wildlifeOrNature,
    cultureNote,
    sizeAnalogy,
    sizeScalePercent,
    populationAnalogy,
    populationScalePercent,
    weatherTip,
    packingItems,
    readAloudScript,
    kidSafeLinks,
  };
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates a deterministic, age-appropriate 3-choice Quick Discovery Quiz for any selected country
 * so young explorers reinforce what they just discovered with instant celebratory feedback.
 */
export function buildKidCountryMiniQuiz(
  country: CountryMetadata,
  countriesByIso3: Record<string, CountryMetadata>
): KidCountryMiniQuiz {
  const seed = deterministicHash(country.cca3);
  const allCountries = Object.values(countriesByIso3);
  const hasRealCapital = Boolean(country.capital && country.capital !== 'N/A' && country.capital.trim().length > 1);

  // Alternate between Capital City quiz and Continent quiz deterministically per country
  const askCapital = hasRealCapital && seed % 2 === 0;

  if (askCapital) {
    const correct = country.capital.trim();
    const distractorPool = [
      ...allCountries
        .filter((c) => c.cca3 !== country.cca3 && c.capital && c.capital !== 'N/A' && c.capital !== correct)
        .map((c) => c.capital.trim()),
      'Nairobi',
      'Tokyo',
      'Lisbon',
      'Ottawa',
      'Lima',
      'Cairo',
    ];
    const uniqueDistractors: string[] = [];
    for (let i = 0; i < distractorPool.length && uniqueDistractors.length < 2; i++) {
      const pick = distractorPool[(seed + i * 17) % distractorPool.length];
      if (pick && pick !== correct && !uniqueDistractors.includes(pick)) {
        uniqueDistractors.push(pick);
      }
    }
    const rawOptions = [correct, ...uniqueDistractors.slice(0, 2)];
    const correctIndex = seed % rawOptions.length;
    const options = [...rawOptions];
    [options[0], options[correctIndex]] = [options[correctIndex], options[0]];

    return {
      id: `capital:${country.cca3}`,
      question: `Which city is the capital of ${country.name}?`,
      options,
      correctIndex,
      explanation: `Spot on! ${correct} is the capital city of ${country.name}.`,
    };
  }

  const continents = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
  const correctRegion = continents.includes(country.region) ? country.region : country.region || 'Africa';
  const otherRegions = continents.filter((r) => r !== correctRegion);
  const d1 = otherRegions[seed % otherRegions.length] ?? 'Europe';
  const d2 = otherRegions[(seed + 2) % otherRegions.length] ?? 'Asia';
  const rawOptions = [correctRegion, d1, d2];
  const correctIndex = seed % rawOptions.length;
  const options = [...rawOptions];
  [options[0], options[correctIndex]] = [options[correctIndex], options[0]];

  return {
    id: `region:${country.cca3}`,
    question: `Which continent is ${country.name} part of?`,
    options,
    correctIndex,
    explanation: `Awesome explorer! ${country.name} is located in ${correctRegion}.`,
  };
}

/**
 * Evaluates live educational Explorer Missions from collected passport stamps and mini-quiz stars.
 */
export function evaluateKidExplorerMissions(
  stamps: readonly string[],
  countriesByIso3: Record<string, CountryMetadata>,
  quizStars: readonly string[]
): KidExplorerMission[] {
  const visitedCountries = stamps
    .map((iso3) => countriesByIso3[iso3])
    .filter((c): c is CountryMetadata => Boolean(c));

  const africaCount = visitedCountries.filter((c) => c.region === 'Africa').length;
  const uniqueRegions = new Set(visitedCountries.map((c) => c.region).filter(Boolean));
  const islandCount = visitedCountries.filter((c) => !c.landlocked && c.borders.length === 0).length;

  return [
    {
      id: 'first-stamps',
      title: 'Passport Starter',
      description: 'Collect flag stamps from 3 countries around the globe.',
      current: Math.min(3, visitedCountries.length),
      target: 3,
      completed: visitedCountries.length >= 3,
    },
    {
      id: 'africa-explorer',
      title: 'Africa Adventurer',
      description: 'Visit 3 different nations across Africa.',
      current: Math.min(3, africaCount),
      target: 3,
      completed: africaCount >= 3,
      suggestedRegion: 'Africa',
    },
    {
      id: 'continent-hopper',
      title: 'Continent Hopper',
      description: 'Discover countries on 3 different continents.',
      current: Math.min(3, uniqueRegions.size),
      target: 3,
      completed: uniqueRegions.size >= 3,
    },
    {
      id: 'island-seeker',
      title: 'Island Seeker',
      description: 'Find an island country surrounded completely by water.',
      current: Math.min(1, islandCount),
      target: 1,
      completed: islandCount >= 1,
      suggestedRegion: 'Oceania',
    },
    {
      id: 'quiz-whiz',
      title: 'Discovery Quiz Whiz',
      description: 'Answer 2 Country Mini-Quizzes right on any country card.',
      current: Math.min(2, quizStars.length),
      target: 2,
      completed: quizStars.length >= 2,
    },
  ];
}

/**
 * Computes how many countries a young explorer has discovered in each major continent.
 */
export function computeKidContinentProgress(
  stamps: readonly string[],
  countriesByIso3: Record<string, CountryMetadata>
): KidContinentProgress[] {
  const majorRegions = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
  const stampSet = new Set(stamps);
  const totals = new Map<string, number>();
  const visited = new Map<string, number>();

  for (const r of majorRegions) {
    totals.set(r, 0);
    visited.set(r, 0);
  }

  for (const c of Object.values(countriesByIso3)) {
    if (!totals.has(c.region)) continue;
    totals.set(c.region, (totals.get(c.region) ?? 0) + 1);
    if (stampSet.has(c.cca3)) {
      visited.set(c.region, (visited.get(c.region) ?? 0) + 1);
    }
  }

  return majorRegions.map((region) => ({
    region,
    visited: visited.get(region) ?? 0,
    total: totals.get(region) ?? 0,
  }));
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

export function loadKidQuizStars(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KID_QUIZ_STARS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length === 3);
  } catch {
    return [];
  }
}

export function saveKidQuizStars(stars: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KID_QUIZ_STARS_STORAGE_KEY, JSON.stringify(stars));
  } catch {
    // Ignore storage errors
  }
}
