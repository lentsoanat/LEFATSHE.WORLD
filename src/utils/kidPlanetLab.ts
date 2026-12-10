/**
 * Pure planetary-science & Earth-literacy engine for Kid Mode.
 *
 * Powers both the interactive "Planet Lab: How Earth Works" studio and the
 * real-time planetary context on every Kid Country Card (hemisphere, distance
 * from the Equator, climate zone, and live local day/night clock).
 */

export interface EarthLayerSpec {
  id: 'crust' | 'mantle' | 'outer-core' | 'inner-core';
  name: string;
  tagline: string;
  thicknessLabel: string;
  tempLabel: string;
  analogy: string;
  fact: string;
  /** Hex swatch used for the interactive SVG cross-section rings. */
  fillHex: string;
  accentHex: string;
}

export interface EarthFeatureDestination {
  id: string;
  kind: 'ocean' | 'continent';
  name: string;
  subtitle: string;
  fact: string;
  sizeNote: string;
  /** Target [longitude, latitude] so the live 3D globe can fly straight there. */
  lonLat: [number, number];
  /** Optional region identifier matching CountryMetadata.region for continent quick-jump. */
  regionKey?: string;
}

export type ClimateZoneId = 'tropical' | 'temperate' | 'polar';

export interface ClimateZoneInfo {
  id: ClimateZoneId;
  label: string;
  shortLabel: string;
  hemisphere: 'Northern Hemisphere' | 'Southern Hemisphere' | 'Right on the Equator';
  distanceFromEquatorKm: number;
  equatorRelationText: string;
  sunlightNote: string;
  wildlifeNote: string;
  weatherSummary: string;
}

export interface LocalSolarClockInfo {
  hour24: number;
  formattedTime: string;
  phaseLabel: 'Dawn' | 'Morning' | 'Afternoon' | 'Evening' | 'Nighttime';
  isDaytime: boolean;
  utcOffsetLabel: string;
}

export interface DayNightHourLesson {
  hour24: number;
  formattedHour: string;
  phase: 'Nighttime' | 'Sunrise' | 'Morning' | 'Midday' | 'Afternoon' | 'Sunset';
  isDaytime: boolean;
  sunAngleDeg: number;
  headline: string;
  explanation: string;
}

export interface EarthProtectorAction {
  id: string;
  title: string;
  description: string;
  impactNote: string;
}

export const KID_EARTH_PLEDGES_STORAGE_KEY = 'lefatshe:kid-earth-pledges:v1';

/** Earth's real surface ratio: ~71% liquid oceans & seas, ~29% continental land. */
export const EARTH_OCEAN_PERCENT = 71;
export const EARTH_LAND_PERCENT = 29;

export const EARTH_LAYERS: readonly EarthLayerSpec[] = [
  {
    id: 'crust',
    name: 'The Crust',
    tagline: 'Earth’s rocky outer shell where we live',
    thicknessLabel: '5 to 70 km thick',
    tempLabel: 'Cool at the surface (~15°C)',
    analogy: 'As thin as the skin of an apple compared to the whole planet!',
    fact: 'All our oceans, mountains, forests, schools, and cities sit right on top of Earth’s crust—broken into giant puzzle pieces called tectonic plates.',
    fillHex: '#0EA5E9',
    accentHex: '#0284C7',
  },
  {
    id: 'mantle',
    name: 'The Mantle',
    tagline: 'Warm, super-thick rocky middle layer',
    thicknessLabel: 'About 2,900 km thick',
    tempLabel: '1,000°C to 3,700°C',
    analogy: 'Thick, hot rock that creeps as slowly as warm caramel or taffy!',
    fact: 'The mantle makes up more than 80% of Earth’s volume. Its slow movement gently pushes continents across the globe over millions of years.',
    fillHex: '#EA580C',
    accentHex: '#C2410C',
  },
  {
    id: 'outer-core',
    name: 'The Outer Core',
    tagline: 'Swirling ocean of liquid iron and nickel',
    thicknessLabel: 'About 2,200 km thick',
    tempLabel: '4,500°C to 5,500°C',
    analogy: 'A glowing underground river of melted metal spinning around the center!',
    fact: 'As this liquid metal swirls inside Earth, it creates an invisible magnetic shield that protects us from solar storms and makes compass needles point North.',
    fillHex: '#F59E0B',
    accentHex: '#D97706',
  },
  {
    id: 'inner-core',
    name: 'The Inner Core',
    tagline: 'Solid metal heart at the very center',
    thicknessLabel: '1,220 km radius',
    tempLabel: 'About 5,500°C (as hot as the Sun’s surface!)',
    analogy: 'A glowing solid metal ball squeezed so tightly it cannot melt!',
    fact: 'Even though the inner core is blazing hot, the crushing weight of the whole planet presses its iron and nickel atoms into a solid sphere.',
    fillHex: '#FDE047',
    accentHex: '#CA8A04',
  },
];

export const EARTH_OCEANS: readonly EarthFeatureDestination[] = [
  {
    id: 'pacific',
    kind: 'ocean',
    name: 'Pacific Ocean',
    subtitle: 'Biggest & deepest ocean on Earth',
    sizeNote: 'Covers about 1/3 of the entire planet',
    fact: 'The Pacific is larger than all of Earth’s land combined and holds the Mariana Trench—the deepest underwater canyon on our planet!',
    lonLat: [-155, 2],
  },
  {
    id: 'atlantic',
    kind: 'ocean',
    name: 'Atlantic Ocean',
    subtitle: 'Connects Americas, Europe & Africa',
    sizeNote: '2nd largest ocean',
    fact: 'Hidden beneath the Atlantic waves runs the Mid-Atlantic Ridge—one of the longest underwater mountain chains on Earth.',
    lonLat: [-34, 14],
  },
  {
    id: 'indian',
    kind: 'ocean',
    name: 'Indian Ocean',
    subtitle: 'Warmest major ocean',
    sizeNote: '3rd largest ocean',
    fact: 'Bordered by Africa, Asia, and Australia, its warm waters fuel seasonal monsoon rains that help crops and rainforests grow.',
    lonLat: [78, -14],
  },
  {
    id: 'southern',
    kind: 'ocean',
    name: 'Southern Ocean',
    subtitle: 'Circles icy Antarctica',
    sizeNote: '4th largest ocean',
    fact: 'Freezing currents swirl all the way around Antarctica, nourishing millions of tiny krill that feed giant blue whales and emperor penguins.',
    lonLat: [20, -64],
  },
  {
    id: 'arctic',
    kind: 'ocean',
    name: 'Arctic Ocean',
    subtitle: 'Smallest & shallowest ocean at the North Pole',
    sizeNote: '5th largest ocean',
    fact: 'Floating sea ice blankets much of the Arctic Ocean, creating a chilly playground for polar bears, narwhals, and snowy owls.',
    lonLat: [0, 82],
  },
];

export const EARTH_CONTINENTS: readonly EarthFeatureDestination[] = [
  {
    id: 'africa',
    kind: 'continent',
    name: 'Africa',
    subtitle: '54 countries · Equator runs right across it',
    sizeNote: '2nd largest continent',
    fact: 'Africa holds the Sahara Desert, the Nile River, lush Congo rainforests, and Earth’s richest savanna wildlife.',
    lonLat: [20, 4],
    regionKey: 'Africa',
  },
  {
    id: 'asia',
    kind: 'continent',
    name: 'Asia',
    subtitle: 'Biggest continent & most people on Earth',
    sizeNote: 'Largest continent',
    fact: 'More than half of all people on Earth live in Asia, home to towering Mount Everest, bamboo panda forests, and ancient Silk Road cities.',
    lonLat: [94, 34],
    regionKey: 'Asia',
  },
  {
    id: 'europe',
    kind: 'continent',
    name: 'Europe',
    subtitle: 'Rich history, peninsulas & mountain ranges',
    sizeNote: '6th largest continent',
    fact: 'Europe has dozens of languages, snowy Alpine peaks, winding rivers, and starry northern fjords.',
    lonLat: [14, 50],
    regionKey: 'Europe',
  },
  {
    id: 'north-america',
    kind: 'continent',
    name: 'North America',
    subtitle: 'From Arctic tundra to tropical coral reefs',
    sizeNote: '3rd largest continent',
    fact: 'Spans towering Rocky Mountains, giant Great Lakes, glowing deserts, and lush Central American rainforests.',
    lonLat: [-98, 42],
    regionKey: 'Americas',
  },
  {
    id: 'south-america',
    kind: 'continent',
    name: 'South America',
    subtitle: 'Amazon Rainforest & Andes Mountains',
    sizeNote: '4th largest continent',
    fact: 'Features the mighty Amazon River—Earth’s largest river by water flow—and the longest mountain range on land, the Andes.',
    lonLat: [-60, -15],
    regionKey: 'Americas',
  },
  {
    id: 'oceania',
    kind: 'continent',
    name: 'Oceania',
    subtitle: 'Australia & thousands of Pacific islands',
    sizeNote: 'Smallest continent region',
    fact: 'Packed with sparkling coral reefs, volcanic islands, kangaroos, kiwis, and ancient ocean navigation traditions.',
    lonLat: [135, -24],
    regionKey: 'Oceania',
  },
  {
    id: 'antarctica',
    kind: 'continent',
    name: 'Antarctica',
    subtitle: 'Earth’s icy science sanctuary at the South Pole',
    sizeNote: '5th largest continent',
    fact: 'No countries own Antarctica! Scientists from all over the world share research stations here alongside penguins and seals.',
    lonLat: [0, -82],
  },
];

export const EARTH_PROTECTOR_ACTIONS: readonly EarthProtectorAction[] = [
  {
    id: 'save-water',
    title: 'Turn off the tap while brushing',
    description: 'Only 1% of Earth’s water is easy-to-reach freshwater for drinking.',
    impactNote: 'Saves up to 30 liters of clean water every day!',
  },
  {
    id: 'care-for-trees',
    title: 'Protect trees, flowers & pollinators',
    description: 'Trees breathe in carbon dioxide and release fresh oxygen for animals and people.',
    impactNote: 'Every tree gives shade, clean air, and bird homes.',
  },
  {
    id: 'keep-oceans-clean',
    title: 'Keep trash out of rivers & oceans',
    description: 'Streams carry litter all the way to the sea where turtles and seabirds live.',
    impactNote: 'Reusing bottles & bags keeps marine wildlife safe.',
  },
  {
    id: 'save-energy',
    title: 'Switch off lights when leaving a room',
    description: 'Using less energy keeps Earth’s atmosphere cooler and cleaner.',
    impactNote: 'Helps power our planet with sunshine and wind!',
  },
];

/**
 * Classifies any latitude into Tropical, Temperate, or Polar climate zones with
 * kid-friendly explanations of sunlight angle, hemisphere, and distance from the Equator.
 */
export function evaluateClimateZoneByLatitude(latDeg: number): ClimateZoneInfo {
  const safeLat = Number.isFinite(latDeg) ? Math.max(-90, Math.min(90, latDeg)) : 0;
  const absLat = Math.abs(safeLat);
  const distanceFromEquatorKm = Math.round(absLat * 111.2);

  let hemisphere: ClimateZoneInfo['hemisphere'];
  let equatorRelationText: string;
  if (absLat < 1.2) {
    hemisphere = 'Right on the Equator';
    equatorRelationText = 'Right along Earth’s sunny middle belt (the Equator)!';
  } else if (safeLat > 0) {
    hemisphere = 'Northern Hemisphere';
    equatorRelationText = `${distanceFromEquatorKm.toLocaleString()} km north of the Equator`;
  } else {
    hemisphere = 'Southern Hemisphere';
    equatorRelationText = `${distanceFromEquatorKm.toLocaleString()} km south of the Equator`;
  }

  if (absLat <= 23.5) {
    return {
      id: 'tropical',
      label: 'Tropical Zone (Near Equator)',
      shortLabel: 'Tropical',
      hemisphere,
      distanceFromEquatorKm,
      equatorRelationText,
      sunlightNote: 'Sunlight shines straight down almost all year, keeping days warm and bright.',
      wildlifeNote: 'Rainforests, coral reefs, toucans, monkeys, elephants, and vibrant sea turtles.',
      weatherSummary: 'Warm all year with sunny skies and refreshing tropical rain seasons.',
    };
  }

  if (absLat <= 66.5) {
    return {
      id: 'temperate',
      label: 'Temperate Zone (4 Seasons)',
      shortLabel: 'Temperate',
      hemisphere,
      distanceFromEquatorKm,
      equatorRelationText,
      sunlightNote:
        'Because Earth tilts as it orbits the Sun, this zone enjoys changing spring, summer, autumn, and winter!',
      wildlifeNote: 'Forests, golden grasslands, foxes, deer, eagles, and migrating songbirds.',
      weatherSummary: 'Four distinct seasons—warm summers, colorful autumns, cool winters, and blooming springs.',
    };
  }

  return {
    id: 'polar',
    label: 'Polar Zone (Near the Poles)',
    shortLabel: 'Polar',
    hemisphere,
    distanceFromEquatorKm,
    equatorRelationText,
    sunlightNote:
      'Sunlight arrives at a low slant across the curved Earth, so ice and snow stay cold much of the year.',
    wildlifeNote: 'Polar bears (North), penguins (South), seals, snowy owls, and arctic foxes.',
    weatherSummary: 'Crisp, freezing air with sparkling snow, long summer days, and starry winter skies.',
  };
}

/**
 * Estimates a country's live local solar clock from its longitude (15° = 1 hour offset from UTC)
 * so kids immediately grasp Earth's 24-hour rotation and time zones when tapping countries!
 */
export function computeLocalSolarClock(
  lonDeg: number,
  utcNowMs: number = Date.now()
): LocalSolarClockInfo {
  const safeLon = Number.isFinite(lonDeg) ? Math.max(-180, Math.min(180, lonDeg)) : 0;
  const offsetHours = Math.round(safeLon / 15);
  const utcDate = new Date(utcNowMs);
  const utcTotalMinutes = utcDate.getUTCHours() * 60 + utcDate.getUTCMinutes();
  const localTotalMinutes = ((utcTotalMinutes + offsetHours * 60) % 1440 + 1440) % 1440;
  const hour24 = Math.floor(localTotalMinutes / 60);
  const minute = localTotalMinutes % 60;

  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const formattedTime = `${hour12}:${String(minute).padStart(2, '0')} ${period}`;

  let phaseLabel: LocalSolarClockInfo['phaseLabel'];
  if (hour24 >= 5 && hour24 < 7) {
    phaseLabel = 'Dawn';
  } else if (hour24 >= 7 && hour24 < 12) {
    phaseLabel = 'Morning';
  } else if (hour24 >= 12 && hour24 < 17) {
    phaseLabel = 'Afternoon';
  } else if (hour24 >= 17 && hour24 < 20) {
    phaseLabel = 'Evening';
  } else {
    phaseLabel = 'Nighttime';
  }

  const isDaytime = hour24 >= 6 && hour24 < 18;
  const utcOffsetLabel = offsetHours === 0 ? 'UTC' : `UTC${offsetHours > 0 ? '+' : ''}${offsetHours}`;

  return {
    hour24,
    formattedTime,
    phaseLabel,
    isDaytime,
    utcOffsetLabel,
  };
}

/**
 * Powers the interactive 24-Hour Earth Spin slider inside Planet Lab so kids can
 * spin through a full day and see why Earth's rotation creates sunrise, noon, sunset, and night.
 */
export function evaluateDayNightHour(rawHour: number): DayNightHourLesson {
  const hour24 = ((Math.round(rawHour) % 24) + 24) % 24;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const formattedHour = `${hour12}:00 ${period}`;
  // 0h -> -180deg (midnight opposite sun), 12h -> 0deg (facing sun directly)
  const sunAngleDeg = ((hour24 - 12) / 24) * 360;
  const isDaytime = hour24 >= 6 && hour24 < 18;

  if (hour24 >= 5 && hour24 <= 7) {
    return {
      hour24,
      formattedHour,
      phase: 'Sunrise',
      isDaytime: true,
      sunAngleDeg,
      headline: 'Your side of Earth is spinning into the sunlight!',
      explanation:
        'As Earth turns eastward, your town rolls across the bright edge into morning sunbeams—that is why the Sun appears to rise in the East.',
    };
  }
  if (hour24 >= 8 && hour24 <= 10) {
    return {
      hour24,
      formattedHour,
      phase: 'Morning',
      isDaytime: true,
      sunAngleDeg,
      headline: 'Bright morning sunshine warms the land!',
      explanation:
        'Your side of the globe is turning toward the Sun while kids on the opposite side of Earth are getting ready for bedtime.',
    };
  }
  if (hour24 >= 11 && hour24 <= 13) {
    return {
      hour24,
      formattedHour,
      phase: 'Midday',
      isDaytime: true,
      sunAngleDeg,
      headline: 'Facing straight toward the Sun—high noon!',
      explanation:
        'Right now your side of Earth looks directly toward the Sun, making shadows short and the sky brightest, while the far side of Earth sees midnight stars.',
    };
  }
  if (hour24 >= 14 && hour24 <= 16) {
    return {
      hour24,
      formattedHour,
      phase: 'Afternoon',
      isDaytime: true,
      sunAngleDeg,
      headline: 'Golden afternoon as Earth keeps spinning!',
      explanation:
        'Earth spins at over 1,600 km/h at the Equator, gently carrying your town past midday toward evening without us even feeling a bump.',
    };
  }
  if (hour24 >= 17 && hour24 <= 19) {
    return {
      hour24,
      formattedHour,
      phase: 'Sunset',
      isDaytime: hour24 < 18,
      sunAngleDeg,
      headline: 'Turning into Earth’s shadow—sunset sky!',
      explanation:
        'Sunlight travels through extra air at the horizon, painting the clouds orange and pink as your side turns into night.',
    };
  }
  return {
    hour24,
    formattedHour,
    phase: 'Nighttime',
    isDaytime: false,
    sunAngleDeg,
    headline: 'Resting in Earth’s shadow under the stars!',
    explanation:
      'Your side of Earth is facing away from the Sun into deep space, letting us see the Moon and stars while the other half of our planet enjoys daytime.',
  };
}

export function loadKidEarthPledges(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KID_EARTH_PLEDGES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveKidEarthPledges(pledgeIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KID_EARTH_PLEDGES_STORAGE_KEY, JSON.stringify(pledgeIds));
  } catch {
    // Ignore storage errors
  }
}
