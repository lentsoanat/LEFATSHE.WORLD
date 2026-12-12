/**
 * Pure planetary-science & Earth-literacy engine for LEFATSHE.WORLD.
 *
 * Powers the interactive "Planet Lab: Earth Science & Exploration Studio" (accessible to
 * Young Explorers, Students, and Adult Researchers) as well as real-time planetary context
 * on every Kid Country Card (hemisphere, Equator distance, climate zone, live solar clock).
 */

export type LearningDepth = 'young' | 'student' | 'researcher';

export type PlanetLabTab =
  | 'inside'
  | 'day-climate'
  | 'tectonics'
  | 'atmosphere'
  | 'oceans'
  | 'distance-time'
  | 'protect';

export const LEARNING_DEPTH_STORAGE_KEY = 'lefatshe:learning-depth:v1';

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
  composition: string;
  pressureLabel: string;
  studentNote: string;
  researchNote: string;
}

export interface EarthFeatureDestination {
  id: string;
  kind: 'ocean' | 'continent' | 'tectonic';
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
  koppenHint: string;
  circulationCell: string;
}

export interface LocalSolarClockInfo {
  hour24: number;
  formattedTime: string;
  phaseLabel: 'Dawn' | 'Morning' | 'Afternoon' | 'Evening' | 'Nighttime';
  isDaytime: boolean;
  utcOffsetLabel: string;
  offsetHours: number;
}

export interface DayNightHourLesson {
  hour24: number;
  formattedHour: string;
  phase: 'Nighttime' | 'Sunrise' | 'Morning' | 'Midday' | 'Afternoon' | 'Sunset';
  isDaytime: boolean;
  sunAngleDeg: number;
  headline: string;
  explanation: string;
  studentNote: string;
  researchNote: string;
}

export interface EarthSeasonEvaluation {
  monthIndex: number; // 0 = Jan .. 11 = Dec
  monthName: string;
  solarDeclinationDeg: number;
  orbitAngleDeg: number;
  northSeason: 'Winter' | 'Spring' | 'Summer' | 'Autumn';
  southSeason: 'Winter' | 'Spring' | 'Summer' | 'Autumn';
  astronomicalEvent: string;
  daylightHoursAtLat: number;
  youngSummary: string;
  studentSummary: string;
  researchSummary: string;
}

export type TectonicBoundaryId = 'divergent' | 'subduction' | 'collision' | 'transform';

export interface TectonicBoundarySpec {
  id: TectonicBoundaryId;
  name: string;
  motionLabel: string;
  typicalSpeedCmYr: number;
  youngAnalogy: string;
  landforms: string;
  hazardProfile: string;
  studentExplanation: string;
  researchExplanation: string;
  featuredLandmarkId: string;
}

export type AtmosphereLayerId =
  | 'troposphere'
  | 'stratosphere'
  | 'mesosphere'
  | 'thermosphere'
  | 'exosphere';

export interface AtmosphereAltitudeInfo {
  altitudeKm: number;
  layerId: AtmosphereLayerId;
  layerName: string;
  altitudeBandLabel: string;
  approxTempC: number;
  pressurePctOfSeaLevel: number;
  whatYouSee: string;
  youngNote: string;
  studentNote: string;
  researchNote: string;
}

export interface WaterCycleStage {
  id: 'evaporation' | 'condensation' | 'precipitation' | 'collection';
  name: string;
  shortLabel: string;
  energyDriver: string;
  youngNote: string;
  studentNote: string;
  researchNote: string;
}

export interface GreatCirclePoint {
  name: string;
  lat: number;
  lon: number;
}

export interface GreatCircleJourney {
  distanceKm: number;
  distanceMiles: number;
  earthCircumferencePct: number;
  estimatedFlightHours: number;
  timeZoneDiffHours: number;
  crossesEquator: boolean;
  bearingLabel: string;
}

export interface EarthProtectorAction {
  id: string;
  title: string;
  description: string;
  impactNote: string;
  researchMetric: string;
}

export interface PlanetaryBoundaryMetric {
  id: string;
  label: string;
  value: string;
  context: string;
  subjectTag: string;
}

export const KID_EARTH_PLEDGES_STORAGE_KEY = 'lefatshe:kid-earth-pledges:v1';

/** Earth's real surface ratio: ~71% liquid oceans & seas, ~29% continental land. */
export const EARTH_OCEAN_PERCENT = 71;
export const EARTH_LAND_PERCENT = 29;
export const EARTH_AXIAL_TILT_DEG = 23.44;
export const EARTH_MEAN_RADIUS_KM = 6371;
export const EARTH_EQUATORIAL_CIRCUMFERENCE_KM = 40075;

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
    composition: 'Silicate rocks: basalt (oceanic) & granite (continental)',
    pressureLabel: '0.0001 – 1.5 GPa',
    studentNote:
      'Oceanic crust is denser (~3.0 g/cm³) and thinner (5–10 km) than buoyant continental crust (~2.7 g/cm³, 30–70 km), separated from the mantle by the Mohorovičić discontinuity.',
    researchNote:
      'Lithospheric plates combine the crust and rigid uppermost mantle (~100 km). Geothermal gradient averages ~25–30 °C/km in continental shields; P-wave velocities jump from ~6.5 to ~8.1 km/s across the Moho.',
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
    composition: 'Iron- and magnesium-rich silicate minerals (peridotite, bridgmanite)',
    pressureLabel: '1.5 – 136 GPa',
    studentNote:
      'Heat rising from the core drives slow mantle convection currents in the ductile asthenosphere, powering seafloor spreading, subduction, and continental drift.',
    researchNote:
      'Accounts for ~84% of planetary volume and ~67% of mass. Major seismic phase transitions occur at 410 km (olivine → wadsleyite) and 660 km (ringwoodite → bridgmanite + ferropericlase), terminating at the D″ core-mantle boundary.',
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
    composition: 'Molten iron (~85%), nickel (~5–10%), and light elements (S, O, Si)',
    pressureLabel: '136 – 330 GPa',
    studentNote:
      'Seismic S-waves (shear waves) cannot travel through liquids, creating a global S-wave shadow zone beyond 104° that proved the outer core is molten.',
    researchNote:
      'Convective fluid motion combined with Earth’s Coriolis rotation sustains the geodynamo (~25–65 µT surface dipole), shielding the atmosphere from solar-wind sputtering. Gutenberg discontinuity sits at ~2,891 km depth.',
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
    composition: 'Crystalline solid iron-nickel alloy (hcp phase)',
    pressureLabel: '330 – 364 GPa (~3.6 million atm)',
    studentNote:
      'Despite temperatures rivaling the Sun’s photosphere, extreme overburden pressure raises iron’s melting point above the ambient temperature, crystallizing the inner core by ~0.5 mm/yr.',
    researchNote:
      'Bounded by the Lehmann discontinuity at ~5,150 km depth. Latent heat and light-element expulsion during inner-core solidification supply the primary buoyancy driving outer-core geodynamo convection.',
  },
];

export const EARTH_OCEANS: readonly EarthFeatureDestination[] = [
  {
    id: 'pacific',
    kind: 'ocean',
    name: 'Pacific Ocean',
    subtitle: 'Biggest & deepest ocean on Earth',
    sizeNote: 'Covers about 1/3 of the entire planet (~165M km²)',
    fact: 'The Pacific is larger than all of Earth’s land combined and holds the Mariana Trench (10,984 m)—the deepest underwater canyon on our planet!',
    lonLat: [-155, 2],
  },
  {
    id: 'atlantic',
    kind: 'ocean',
    name: 'Atlantic Ocean',
    subtitle: 'Connects Americas, Europe & Africa',
    sizeNote: '2nd largest ocean (~106M km²)',
    fact: 'Hidden beneath the Atlantic waves runs the Mid-Atlantic Ridge—one of the longest underwater mountain chains on Earth, widening by ~2.5 cm per year.',
    lonLat: [-34, 14],
  },
  {
    id: 'indian',
    kind: 'ocean',
    name: 'Indian Ocean',
    subtitle: 'Warmest major ocean',
    sizeNote: '3rd largest ocean (~70.6M km²)',
    fact: 'Bordered by Africa, Asia, and Australia, its warm waters fuel seasonal monsoon rains that help crops and rainforests grow for over two billion people.',
    lonLat: [78, -14],
  },
  {
    id: 'southern',
    kind: 'ocean',
    name: 'Southern Ocean',
    subtitle: 'Circles icy Antarctica',
    sizeNote: '4th largest ocean (~21.9M km²)',
    fact: 'The Antarctic Circumpolar Current swirls unimpeded around Antarctica, absorbing vast amounts of heat and CO₂ while nourishing krill, blue whales, and penguins.',
    lonLat: [20, -64],
  },
  {
    id: 'arctic',
    kind: 'ocean',
    name: 'Arctic Ocean',
    subtitle: 'Smallest & shallowest ocean at the North Pole',
    sizeNote: '5th largest ocean (~15.5M km²)',
    fact: 'Floating sea ice reflects bright sunlight back to space (albedo effect) and creates a chilly habitat for polar bears, narwhals, and ringed seals.',
    lonLat: [0, 82],
  },
];

export const EARTH_CONTINENTS: readonly EarthFeatureDestination[] = [
  {
    id: 'africa',
    kind: 'continent',
    name: 'Africa',
    subtitle: '54 countries · Equator & Prime Meridian cross it',
    sizeNote: '2nd largest continent (~30.3M km²)',
    fact: 'Africa holds the Sahara Desert, the Nile River, lush Congo rainforests, the East African Rift, and Earth’s richest savanna biodiversity.',
    lonLat: [20, 4],
    regionKey: 'Africa',
  },
  {
    id: 'asia',
    kind: 'continent',
    name: 'Asia',
    subtitle: 'Biggest continent & ~60% of humanity',
    sizeNote: 'Largest continent (~44.6M km²)',
    fact: 'More than half of all people on Earth live in Asia, home to towering Mount Everest (8,849 m), monsoon river basins, and ancient Silk Road hubs.',
    lonLat: [94, 34],
    regionKey: 'Asia',
  },
  {
    id: 'europe',
    kind: 'continent',
    name: 'Europe',
    subtitle: 'Peninsulas, alpine ranges & maritime basins',
    sizeNote: '6th largest continent (~10.2M km²)',
    fact: 'Europe spans Mediterranean coasts, the Alps, navigable river corridors like the Danube and Rhine, and Arctic fjords warmed by the Gulf Stream.',
    lonLat: [14, 50],
    regionKey: 'Europe',
  },
  {
    id: 'north-america',
    kind: 'continent',
    name: 'North America',
    subtitle: 'From Arctic tundra to tropical coral reefs',
    sizeNote: '3rd largest continent (~24.7M km²)',
    fact: 'Spans towering Rocky Mountains, the freshwater Great Lakes (~21% of Earth’s surface fresh water), arid deserts, and lush Mesoamerican rainforests.',
    lonLat: [-98, 42],
    regionKey: 'Americas',
  },
  {
    id: 'south-america',
    kind: 'continent',
    name: 'South America',
    subtitle: 'Amazon Rainforest & Andes Mountains',
    sizeNote: '4th largest continent (~17.8M km²)',
    fact: 'Features the mighty Amazon River—Earth’s largest river by water discharge—and the longest continental mountain range on land, the Andes (~7,000 km).',
    lonLat: [-60, -15],
    regionKey: 'Americas',
  },
  {
    id: 'oceania',
    kind: 'continent',
    name: 'Oceania',
    subtitle: 'Australia & thousands of Pacific islands',
    sizeNote: 'Smallest continent region (~8.5M km²)',
    fact: 'Packed with sparkling coral reefs like the Great Barrier Reef, volcanic archipelagos, unique marsupial ecosystems, and ancient Polynesian star navigation.',
    lonLat: [135, -24],
    regionKey: 'Oceania',
  },
  {
    id: 'antarctica',
    kind: 'continent',
    name: 'Antarctica',
    subtitle: 'Earth’s icy science sanctuary at the South Pole',
    sizeNote: '5th largest continent (~14.2M km²)',
    fact: 'Protected by the 1959 Antarctic Treaty for peaceful science! Its ice sheet holds ~61% of all fresh water on Earth, studied by multinational teams.',
    lonLat: [0, -82],
  },
];

export const TECTONIC_LANDMARKS: readonly EarthFeatureDestination[] = [
  {
    id: 'east-african-rift',
    kind: 'tectonic',
    name: 'East African Rift Valley',
    subtitle: 'Active continental divergent rift (~0.7 cm/yr)',
    sizeNote: 'Spans ~6,400 km from Afar to Mozambique',
    fact: 'The Somali Plate is slowly pulling away from the Nubian Plate, carving dramatic volcanic highlands, Kilimanjaro, and deep Rift Valley lakes like Tanganyika.',
    lonLat: [36.5, -2.5],
  },
  {
    id: 'ring-of-fire-japan',
    kind: 'tectonic',
    name: 'Pacific Ring of Fire (Japan Trench)',
    subtitle: 'Oceanic subduction zone (~8.3 cm/yr)',
    sizeNote: '75% of Earth’s active volcanoes sit on this ring',
    fact: 'Where the dense Pacific Plate dives beneath the Eurasian & Okhotsk plates, melting mantle rock builds volcanic arcs like Mount Fuji and triggers deep megathrust quakes.',
    lonLat: [140.5, 36.2],
  },
  {
    id: 'himalayas-collision',
    kind: 'tectonic',
    name: 'Himalayan Collision Belt',
    subtitle: 'Continental-continental uplift (~4.5 cm/yr)',
    sizeNote: 'Still rising ~5 mm every single year',
    fact: 'Around 50 million years ago, the Indian Plate collided with Eurasia—crumpling ancient seabed rock into Mount Everest, where marine fossils are found high in the snow!',
    lonLat: [86.9, 28.0],
  },
  {
    id: 'san-andreas-fault',
    kind: 'tectonic',
    name: 'San Andreas Transform Fault',
    subtitle: 'Horizontal sliding boundary (~3.5 cm/yr)',
    sizeNote: 'Stretches ~1,200 km through California',
    fact: 'The Pacific and North American plates grind sideways past each other; locked friction builds elastic strain that releases in sudden strike-slip earthquakes.',
    lonLat: [-120.4, 35.8],
  },
];

export const TECTONIC_BOUNDARIES: readonly TectonicBoundarySpec[] = [
  {
    id: 'divergent',
    name: 'Divergent (Pulling Apart)',
    motionLabel: 'Plates move away from each other',
    typicalSpeedCmYr: 2.5,
    youngAnalogy: 'Like pulling two warm cookies apart while glowing melted rock rises up to fill the gap!',
    landforms: 'Rift valleys, mid-ocean ridges, shield volcanoes & new ocean crust',
    hazardProfile: 'Frequent shallow earthquakes & gentle lava fissures',
    studentExplanation:
      'Tensional forces stretch the lithosphere thin. As hot mantle rock rises, lower pressure causes decompression melting, forging brand-new basaltic crust along ridges and rifts.',
    researchExplanation:
      'Spreading rates range from ultraslow (<2 cm/yr, Southwest Indian Ridge) to fast (>15 cm/yr, East Pacific Rise). Hydrothermal black smokers along ridge axes support chemosynthetic deep-sea ecosystems.',
    featuredLandmarkId: 'east-african-rift',
  },
  {
    id: 'subduction',
    name: 'Subduction (Diving Under)',
    motionLabel: 'Dense oceanic plate dives under lighter plate',
    typicalSpeedCmYr: 7.5,
    youngAnalogy: 'Like a heavy conveyor belt sliding underneath a thicker table, pushing up smoky volcanoes!',
    landforms: 'Deep ocean trenches, volcanic island arcs & coastal mountain chains',
    hazardProfile: 'Explosive volcanoes, megathrust earthquakes & tsunamis',
    studentExplanation:
      'Water trapped in the sinking oceanic slab lowers the melting point of the overlying mantle wedge (flux melting), feeding magma chambers that build volcanic arcs like the Andes and Japan.',
    researchExplanation:
      'Slab pull is the dominant driving force of plate tectonics. Wadati–Benioff zones trace seismic hypocenters down to ~670 km depth as the subducting slab dehydrates and undergoes metamorphic phase changes.',
    featuredLandmarkId: 'ring-of-fire-japan',
  },
  {
    id: 'collision',
    name: 'Continental Collision',
    motionLabel: 'Two buoyant continents crash head-on',
    typicalSpeedCmYr: 4.5,
    youngAnalogy: 'Like pushing two rugs together on the floor—neither sinks, so they fold sky-high into mountains!',
    landforms: 'Towering fold mountain ranges & high tectonic plateaus',
    hazardProfile: 'Powerful shallow-to-intermediate crustal earthquakes',
    studentExplanation:
      'Because continental crust is too buoyant to sink into the mantle, colliding continents buckle, thrust-fault, and thicken the crust to over 70 km—creating the Himalayas and Tibetan Plateau.',
    researchExplanation:
      'Orogenic crustal shortening balances lithospheric convergence via thrust-nappe stacking and isostatic thickening. Rapid erosion of fresh silicate mountain rock draws down atmospheric CO₂ over geologic timescales.',
    featuredLandmarkId: 'himalayas-collision',
  },
  {
    id: 'transform',
    name: 'Transform (Sliding Sideways)',
    motionLabel: 'Plates grind horizontally past each other',
    typicalSpeedCmYr: 3.5,
    youngAnalogy: 'Like rubbing two rough bricks sideways past each other—they snag, then jump suddenly!',
    landforms: 'Linear fault valleys, offset river beds & fracture zones',
    hazardProfile: 'Strong shallow strike-slip earthquakes (little volcanism)',
    studentExplanation:
      'No crust is created or destroyed at transform margins. Instead, rock edges lock under friction until accumulated elastic stress snaps forward along a strike-slip fault.',
    researchExplanation:
      'Conservative plate boundaries accommodate differential spreading rates along mid-ocean ridges and link plate segments on land (e.g., San Andreas, Alpine Fault, North Anatolian Fault) with high near-surface shear stress.',
    featuredLandmarkId: 'san-andreas-fault',
  },
];

export const WATER_CYCLE_STAGES: readonly WaterCycleStage[] = [
  {
    id: 'evaporation',
    name: 'Evaporation & Transpiration',
    shortLabel: '1. Rise',
    energyDriver: 'Solar thermal energy (~86% from oceans)',
    youngNote:
      'Warm sunshine heats ocean, lake, and river water into invisible water vapor that floats up into the sky—and plants breathe out tiny water droplets too!',
    studentNote:
      'Solar radiation supplies latent heat of vaporization (~2,260 kJ/kg), converting liquid surface water into vapor while forests contribute evapotranspiration.',
    researchNote:
      'Global evaporation averages ~505,000 km³/yr (~430,000 km³ oceanic, ~75,000 km³ terrestrial). Clausius–Clapeyron scaling increases saturation vapor pressure by ~7% per +1 °C of atmospheric warming.',
  },
  {
    id: 'condensation',
    name: 'Condensation & Cloud Formation',
    shortLabel: '2. Clouds',
    energyDriver: 'Adiabatic cooling as moist air ascends',
    youngNote:
      'High up where the air is chilly, water vapor cools down and hugs tiny specks of dust or sea salt to form fluffy clouds.',
    studentNote:
      'Rising air expands and cools below its dew point; vapor condenses onto cloud condensation nuclei (aerosols, sea salt, pollen), releasing latent heat that fuels storms.',
    researchNote:
      'Cloud radiative forcing governs Earth’s albedo (~0.30). Low marine stratocumulus reflects shortwave solar radiation (net cooling), whereas high thin cirrus traps outgoing longwave infrared radiation.',
  },
  {
    id: 'precipitation',
    name: 'Precipitation',
    shortLabel: '3. Rain & Snow',
    energyDriver: 'Gravity overcoming updraft buoyancy',
    youngNote:
      'When millions of cloud droplets bump together and grow heavy, gravity pulls them back to Earth as rain, snow, sleet, or hail!',
    studentNote:
      'Collision-coalescence in warm clouds and the Bergeron ice-crystal process in cold clouds grow hydrometeors until terminal velocity exceeds upward air currents.',
    researchNote:
      'Roughly ~110,000 km³/yr falls over land surfaces (~38,000 km³/yr net oceanic moisture transport via atmospheric rivers and monsoons), replenishing continental watersheds and glaciers.',
  },
  {
    id: 'collection',
    name: 'Collection, Rivers & Aquifers',
    shortLabel: '4. Flow',
    energyDriver: 'Gravity & watershed topography',
    youngNote:
      'Rainwater flows down mountains into streams, rivers, underground rock sponges (aquifers), and back to the ocean—ready to begin the adventure all over again!',
    studentNote:
      'Surface runoff carves valleys and feeds lakes, while infiltration recharges groundwater aquifers; residence times range from ~9 days in the atmosphere to millennia in deep aquifers and ice sheets.',
    researchNote:
      'Freshwater represents ~2.5% of Earth’s hydrosphere (~68.7% locked in glaciers/ice caps, ~30.1% groundwater, <1.2% surface/atmospheric). Watershed storage modulates drought resilience and sea-level budgets.',
  },
];

export const EARTH_PROTECTOR_ACTIONS: readonly EarthProtectorAction[] = [
  {
    id: 'save-water',
    title: 'Turn off the tap while brushing',
    description: 'Only ~1% of Earth’s water is easy-to-reach liquid freshwater for drinking.',
    impactNote: 'Saves up to 30 liters of clean water every day!',
    researchMetric: 'Freshwater scarcity affects ~2.4B people in water-stressed basins',
  },
  {
    id: 'care-for-trees',
    title: 'Protect trees, flowers & pollinators',
    description: 'Trees absorb carbon dioxide and release fresh oxygen for animals and people.',
    impactNote: 'Every tree gives shade, clean air, and wildlife homes.',
    researchMetric: 'Terrestrial forests absorb ~25–30% of annual anthropogenic CO₂ emissions',
  },
  {
    id: 'keep-oceans-clean',
    title: 'Keep trash out of rivers & oceans',
    description: 'Streams carry litter all the way to the sea where turtles and seabirds live.',
    impactNote: 'Reusing bottles & bags keeps marine wildlife safe.',
    researchMetric: 'Oceans absorb >90% of excess planetary heat & ~25% of human CO₂',
  },
  {
    id: 'save-energy',
    title: 'Switch off lights when leaving a room',
    description: 'Using less electricity keeps Earth’s atmosphere cooler and cleaner.',
    impactNote: 'Helps power our planet with sunshine and wind!',
    researchMetric: 'Solar & wind now drive >80% of new global power capacity additions',
  },
  {
    id: 'repair-reuse',
    title: 'Share, repair & recycle gear',
    description: 'Making new electronics and clothes uses mined minerals, water, and energy.',
    impactNote: 'Circular habits protect forests and reduce landfill waste.',
    researchMetric: 'Circular material recovery cuts raw-extraction emissions up to 60–90%',
  },
  {
    id: 'protect-habitats',
    title: 'Learn & respect local wildlife habitats',
    description: 'Healthy wetlands, grasslands, and reefs protect towns from floods and storms.',
    impactNote: 'Curious explorers grow into tomorrow’s conservation leaders.',
    researchMetric: 'Global 30×30 biodiversity target aims to safeguard 30% of land & sea by 2030',
  },
];

export const PLANETARY_BOUNDARY_METRICS: readonly PlanetaryBoundaryMetric[] = [
  {
    id: 'water-balance',
    label: 'Surface Water vs Land',
    value: '71% / 29%',
    context: 'Of all water, 97.5% is salty ocean and ~1% is accessible liquid freshwater.',
    subjectTag: 'Hydrology',
  },
  {
    id: 'axial-tilt',
    label: 'Earth Axial Tilt',
    value: '23.44°',
    context: 'Drives opposite seasonal cycles in the Northern & Southern Hemispheres.',
    subjectTag: 'Astronomy',
  },
  {
    id: 'equator-spin',
    label: 'Equatorial Rotation Speed',
    value: '1,670 km/h',
    context: 'One sidereal rotation takes 23h 56m 4s; solar day averages 24h 00m.',
    subjectTag: 'Geophysics',
  },
  {
    id: 'orbit-speed',
    label: 'Orbital Speed Around Sun',
    value: '107,000 km/h',
    context: 'Earth travels ~940 million km every 365.25 days (~149.6M km mean radius).',
    subjectTag: 'Orbital Mechanics',
  },
];

export const WORLD_TIME_HUBS: ReadonlyArray<{
  id: string;
  city: string;
  country: string;
  lon: number;
  lat: number;
}> = [
  { id: 'nyc', city: 'New York', country: 'USA', lon: -74.0, lat: 40.7 },
  { id: 'lon', city: 'London', country: 'UK', lon: 0.0, lat: 51.5 },
  { id: 'jnb', city: 'Johannesburg', country: 'South Africa', lon: 28.0, lat: -26.2 },
  { id: 'nbo', city: 'Nairobi', country: 'Kenya', lon: 36.8, lat: -1.3 },
  { id: 'tyo', city: 'Tokyo', country: 'Japan', lon: 139.7, lat: 35.7 },
  { id: 'syd', city: 'Sydney', country: 'Australia', lon: 151.2, lat: -33.9 },
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_MID_DOY = [15, 45, 79, 105, 135, 172, 196, 227, 265, 288, 319, 355] as const;

/**
 * Classifies any latitude into Tropical, Temperate, or Polar climate zones with
 * tailored explanations across Young Explorer, Student, and Researcher depth levels.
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
      koppenHint: 'Köppen Group A (Equatorial / Savanna / Monsoon)',
      circulationCell: 'Hadley Cell & Intertropical Convergence Zone (ITCZ)',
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
      koppenHint: absLat < 35 ? 'Köppen Groups B/C (Subtropical & Dry Belts)' : 'Köppen Groups C/D (Temperate & Continental)',
      circulationCell: 'Ferrel Cell & Mid-Latitude Westerlies / Jet Stream',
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
    koppenHint: 'Köppen Group E (Tundra & Ice Cap)',
    circulationCell: 'Polar Cell & Polar Vortex Boundary',
  };
}

/**
 * Estimates live local solar clock from longitude (15° = 1 hour offset from UTC).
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
    offsetHours,
  };
}

/**
 * Powers the interactive 24-Hour Earth Spin slider inside Planet Lab.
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
      studentNote:
        'Earth rotates 15° eastward every hour (360° ÷ 24 hours). Crossing the dawn terminator shifts a meridian from Earth’s shadow cone into direct solar illumination.',
      researchNote:
        'Atmospheric refraction (~34 arcminutes) makes the solar disc appear above the horizon slightly before geometric sunrise, while long optical air mass enhances Rayleigh scattering.',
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
      studentNote:
        'Rising solar elevation angle concentrates incoming watts per square meter onto the surface, heating land faster than oceans due to lower specific heat capacity.',
      researchNote:
        'Incoming shortwave insolation scales with cos(zenith angle). Surface warming lags solar elevation due to boundary-layer thermal inertia, peaking after local solar noon.',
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
      studentNote:
        'At local solar noon, the Sun crosses your local meridian at its highest altitude for the day—minimizing atmospheric path length and shadow length.',
      researchNote:
        'Top-of-atmosphere solar irradiance averages ~1,361 W/m² (solar constant). True solar noon can differ from clock noon by ±16 minutes via the Equation of Time plus longitude offset within a time zone.',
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
      studentNote:
        'Even though sunlight is strongest at noon, afternoon air temperatures are often warmest around 2–4 PM because the ground keeps radiating absorbed heat into the lower air.',
      researchNote:
        'Diurnal temperature maximum occurs when outgoing longwave cooling plus turbulent sensible heat flux finally balances declining incoming shortwave solar irradiance.',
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
      studentNote:
        'Short blue wavelengths scatter away along the longer atmospheric path at sunset, allowing longer red and amber wavelengths to reach your eyes.',
      researchNote:
        'Rayleigh scattering intensity scales inversely with λ⁴. Civil twilight spans 0° to −6° solar depression, nautical to −12°, and astronomical twilight to −18°.',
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
    studentNote:
      'Without incoming sunlight, Earth’s surface radiates infrared heat outward to space. Clouds act like a thermal blanket, slowing nighttime cooling.',
    researchNote:
      'Nocturnal radiative cooling builds stable surface temperature inversions under clear skies, while the opposite hemisphere (~180° away in longitude) experiences solar noon.',
  };
}

/**
 * Computes Earth's seasonal state, solar declination, orbital position, and astronomical
 * daylight duration for any month (0–11) and latitude (-90° to +90°).
 */
export function evaluateEarthSeason(monthIndex: number, latDeg: number = 30): EarthSeasonEvaluation {
  const safeMonth = ((Math.round(monthIndex) % 12) + 12) % 12;
  const safeLat = Number.isFinite(latDeg) ? Math.max(-89.5, Math.min(89.5, latDeg)) : 0;
  const doy = MONTH_MID_DOY[safeMonth];

  // Accurate solar declination approximation in degrees
  const declRad =
    ((-EARTH_AXIAL_TILT_DEG * Math.PI) / 180) * Math.cos(((2 * Math.PI) / 365) * (doy + 10));
  const solarDeclinationDeg = Number(((declRad * 180) / Math.PI).toFixed(1));
  const orbitAngleDeg = Math.round((safeMonth / 12) * 360);

  // Astronomical daylight duration at given latitude
  const latRad = (safeLat * Math.PI) / 180;
  const cosH0 = -Math.tan(latRad) * Math.tan(declRad);
  let daylightHoursAtLat: number;
  if (cosH0 <= -1) {
    daylightHoursAtLat = 24;
  } else if (cosH0 >= 1) {
    daylightHoursAtLat = 0;
  } else {
    daylightHoursAtLat = Number((((2 * Math.acos(cosH0)) * 180) / Math.PI / 15).toFixed(1));
  }

  let northSeason: EarthSeasonEvaluation['northSeason'];
  let southSeason: EarthSeasonEvaluation['southSeason'];
  if (safeMonth === 11 || safeMonth <= 1) {
    northSeason = 'Winter';
    southSeason = 'Summer';
  } else if (safeMonth >= 2 && safeMonth <= 4) {
    northSeason = 'Spring';
    southSeason = 'Autumn';
  } else if (safeMonth >= 5 && safeMonth <= 7) {
    northSeason = 'Summer';
    southSeason = 'Winter';
  } else {
    northSeason = 'Autumn';
    southSeason = 'Spring';
  }

  let astronomicalEvent = 'Orbital transition between solstice & equinox';
  if (safeMonth === 2) astronomicalEvent = 'March Equinox (~Mar 20) — Equal day & night globally';
  else if (safeMonth === 5) astronomicalEvent = 'June Solstice (~Jun 21) — Sun overhead at Tropic of Cancer (23.4°N)';
  else if (safeMonth === 8) astronomicalEvent = 'September Equinox (~Sep 22) — Equal day & night globally';
  else if (safeMonth === 11) astronomicalEvent = 'December Solstice (~Dec 21) — Sun overhead at Tropic of Capricorn (23.4°S)';

  const monthName = MONTH_NAMES[safeMonth];
  const tiltDirection =
    solarDeclinationDeg > 4
      ? 'Northern Hemisphere tilts toward the Sun'
      : solarDeclinationDeg < -4
        ? 'Southern Hemisphere tilts toward the Sun'
        : 'Neither pole tilts toward the Sun—sunlight balances across both hemispheres';

  return {
    monthIndex: safeMonth,
    monthName,
    solarDeclinationDeg,
    orbitAngleDeg,
    northSeason,
    southSeason,
    astronomicalEvent,
    daylightHoursAtLat,
    youngSummary: `In ${monthName}, ${tiltDirection.toLowerCase()}. That makes it ${northSeason} in the North and ${southSeason} in the South—Earth’s 23.4° tilt causes seasons, not distance from the Sun!`,
    studentSummary: `${monthName}: solar declination is ${solarDeclinationDeg > 0 ? '+' : ''}${solarDeclinationDeg}°. At ${Math.abs(Math.round(safeLat))}°${safeLat >= 0 ? 'N' : 'S'}, daylight lasts ~${daylightHoursAtLat} hours because Earth’s axial obliquity (${EARTH_AXIAL_TILT_DEG}°) stays fixed toward Polaris as it orbits.`,
    researchSummary: `Subsolar latitude δ ≈ ${solarDeclinationDeg > 0 ? '+' : ''}${solarDeclinationDeg}° (obliquity ε = ${EARTH_AXIAL_TILT_DEG}°). Photoperiod at φ = ${safeLat.toFixed(1)}° is ${daylightHoursAtLat}h via cos(H₀) = −tan(φ)tan(δ). Note: Earth reaches perihelion (~147.1M km) in early January during boreal winter.`,
  };
}

/**
 * Classifies altitude from sea level (0 km) to outer space (600 km) into Earth's 5 atmospheric layers.
 */
export function evaluateAtmosphereAltitude(rawAltitudeKm: number): AtmosphereAltitudeInfo {
  const altitudeKm = Math.max(0, Math.min(600, Math.round(rawAltitudeKm)));

  if (altitudeKm <= 12) {
    const approxTempC = Math.round(15 - altitudeKm * 6.5);
    const pressurePctOfSeaLevel = Number((Math.exp(-altitudeKm / 8.5) * 100).toFixed(1));
    return {
      altitudeKm,
      layerId: 'troposphere',
      layerName: 'Troposphere',
      altitudeBandLabel: '0 – 12 km',
      approxTempC,
      pressurePctOfSeaLevel,
      whatYouSee:
        altitudeKm < 2
          ? 'Towns, trees, birds & sea breezes'
          : altitudeKm < 9
            ? 'Rain clouds, Mount Everest (8.8 km) & mountain eagles'
            : 'Commercial airliners (~10–12 km) & towering thunderhead tops',
      youngNote:
        'Almost all clouds, rain, snow, and breathable air live right here in our lowest sky blanket!',
      studentNote:
        'Contains ~75–80% of atmospheric mass and nearly all water vapor. Temperature drops ~6.5 °C per km (environmental lapse rate) up to the tropopause.',
      researchNote:
        'Convectively mixed boundary where synoptic weather systems operate. Tropopause height varies from ~8 km at poles to ~17 km at the Equator.',
    };
  }

  if (altitudeKm <= 50) {
    const approxTempC = Math.round(-56 + ((altitudeKm - 12) / 38) * 53);
    const pressurePctOfSeaLevel = Number(Math.max(0.1, Math.exp(-altitudeKm / 7.2) * 100).toFixed(2));
    return {
      altitudeKm,
      layerId: 'stratosphere',
      layerName: 'Stratosphere',
      altitudeBandLabel: '12 – 50 km',
      approxTempC,
      pressurePctOfSeaLevel,
      whatYouSee:
        altitudeKm < 32
          ? 'Protective Ozone Layer (15–35 km) & weather balloons'
          : 'High-altitude science balloons & quiet, cloudless deep-blue sky',
      youngNote:
        'Home to the superhero Ozone Layer! It absorbs strong UV rays from the Sun like invisible sunscreen for Earth.',
      studentNote:
        'Temperature actually warms with altitude here because stratospheric ozone (O₃) absorbs ultraviolet solar radiation, creating very stable layered air.',
      researchNote:
        'Thermal inversion suppresses vertical convection, giving volcanic sulfate aerosols and ozone-depleting substances multi-year residence times; stratopause reaches ~0 °C at ~50 km.',
    };
  }

  if (altitudeKm <= 85) {
    const approxTempC = Math.round(-3 - ((altitudeKm - 50) / 35) * 87);
    const pressurePctOfSeaLevel = 0.01;
    return {
      altitudeKm,
      layerId: 'mesosphere',
      layerName: 'Mesosphere',
      altitudeBandLabel: '50 – 85 km',
      approxTempC,
      pressurePctOfSeaLevel,
      whatYouSee: 'Shooting stars (meteors burning up) & icy noctilucent clouds',
      youngNote:
        'Earth’s meteor shield! Tiny space rocks zoom in at huge speeds and glow into shooting stars as they rub against the air here.',
      studentNote:
        'The coldest zone of Earth’s atmosphere—temperatures plunge to −90 °C near the mesopause (~85 km), yet air is still dense enough to vaporize millions of micrometeoroids daily.',
      researchNote:
        'Too high for balloons and too low for orbital spacecraft (often called the "ignorosphere"). Gravity waves from the troposphere break here, driving pole-to-pole mesospheric circulation.',
    };
  }

  if (altitudeKm <= 500) {
    const approxTempC = Math.round(-80 + ((altitudeKm - 85) / 415) * 1200);
    const pressurePctOfSeaLevel = 0.0001;
    return {
      altitudeKm,
      layerId: 'thermosphere',
      layerName: 'Thermosphere',
      altitudeBandLabel: '85 – 500 km',
      approxTempC,
      pressurePctOfSeaLevel,
      whatYouSee:
        altitudeKm < 130
          ? 'Kármán Line (100 km edge of space) & shimmering Auroras'
          : 'Northern & Southern Lights + International Space Station (~408 km)',
      youngNote:
        'Welcome to space! Glowing green and purple Auroras dance here, and astronauts aboard the International Space Station orbit Earth every 90 minutes!',
      studentNote:
        'Absorbs high-energy solar X-rays and extreme UV, ionizing gases into the ionosphere (which reflects radio waves) and energizing oxygen/nitrogen atoms to glow as auroras.',
      researchNote:
        'Kinetic temperatures exceed 1,000 °C during high solar activity, yet mean free paths are kilometers long so thermal transfer is negligible. Low Earth Orbit (LEO) drag still decays unboosted satellites.',
    };
  }

  return {
    altitudeKm,
    layerId: 'exosphere',
    layerName: 'Exosphere',
    altitudeBandLabel: '500 – 10,000 km',
    approxTempC: 1100,
    pressurePctOfSeaLevel: 0,
    whatYouSee: 'Earth-observation satellites, GPS constellations & deep space',
    youngNote:
      'The outermost whisper of Earth’s sky where air fades smoothly into outer space and satellites watch weather and maps below!',
    studentNote:
      'Ultra-thin hydrogen and helium atoms travel along ballistic trajectories and can escape Earth’s gravity into interplanetary space.',
    researchNote:
      'Collisionless regime above the exobase (~500–600 km depending on F10.7 solar flux). Hosts sun-synchronous Earth observation platforms (500–800 km) imaging climate, oceans, and land cover.',
  };
}

/**
 * Computes spherical Earth Great-Circle (Haversine) distance, flight duration, and solar time difference
 * between any two geographic coordinates on Earth.
 */
export function computeGreatCircleJourney(
  from: GreatCirclePoint,
  to: GreatCirclePoint
): GreatCircleJourney {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLon = toRad(to.lon - from.lon);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const distanceKm = Math.round(EARTH_MEAN_RADIUS_KM * c);
  const distanceMiles = Math.round(distanceKm * 0.621371);
  const earthCircumferencePct = Number(
    ((distanceKm / EARTH_EQUATORIAL_CIRCUMFERENCE_KM) * 100).toFixed(1)
  );
  // Typical commercial jet cruise (~860 km/h) plus 0.4h climb/descent overhead when distance > 0
  const estimatedFlightHours =
    distanceKm === 0 ? 0 : Number((distanceKm / 860 + 0.4).toFixed(1));

  const offsetFrom = Math.round(from.lon / 15);
  const offsetTo = Math.round(to.lon / 15);
  const timeZoneDiffHours = offsetTo - offsetFrom;
  const crossesEquator = (from.lat > 0 && to.lat < 0) || (from.lat < 0 && to.lat > 0);

  // Initial compass bearing
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const compassDirs = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];
  const bearingLabel = distanceKm === 0 ? 'Same location' : compassDirs[Math.round(brng / 45) % 8];

  return {
    distanceKm,
    distanceMiles,
    earthCircumferencePct,
    estimatedFlightHours,
    timeZoneDiffHours,
    crossesEquator,
    bearingLabel,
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

export function loadLearningDepth(defaultDepth: LearningDepth = 'young'): LearningDepth {
  if (typeof window === 'undefined') return defaultDepth;
  try {
    const raw = window.localStorage.getItem(LEARNING_DEPTH_STORAGE_KEY);
    if (raw === 'young' || raw === 'student' || raw === 'researcher') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return defaultDepth;
}

export function saveLearningDepth(depth: LearningDepth): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LEARNING_DEPTH_STORAGE_KEY, depth);
  } catch {
    // Ignore storage errors
  }
}
