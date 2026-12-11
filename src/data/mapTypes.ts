import type { MapTypeCategoryId, MapTypeId, MapTypeSubOptions } from '../types/atlas';

export interface MapLegendSwatchItem {
  label: string;
  color: string;
  secondary?: string;
  shape?: 'swatch' | 'line' | 'dashed' | 'circle' | 'triangle' | 'dot';
}

export interface MapTypeCategoryMeta {
  id: MapTypeCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface MapTypeDefinition {
  id: MapTypeId;
  name: string;
  shortName: string;
  /** Optional specialist cartographic term kept searchable and subtly referenced */
  technicalTerm?: string;
  /** Extra keywords so searching either plain or specialist terms matches */
  searchTerms?: string[];
  category: MapTypeCategoryId;
  tagline: string;
  description: string;
  keyFeatures: string[];
  accentHex: string;
  oceanTintDark: string;
  oceanTintLight: string;
  previewPalette: [string, string, string, string];
  legendKind:
    | 'choropleth-dynamic'
    | 'swatch-list'
    | 'gradient'
    | 'bivariate-3x3'
    | 'symbols';
  legendUnit?: string;
  legendGradient?: {
    lowLabel: string;
    midLabel?: string;
    highLabel: string;
    stops: string[];
  };
  legendItems?: MapLegendSwatchItem[];
  supportsMetricPicker?: boolean;
  hasSubControls?: 'bivariate' | 'isoline' | 'historical';
}

export const DEFAULT_MAP_TYPE_SUB_OPTIONS: MapTypeSubOptions = {
  bivariateX: 'gdpPerCapita',
  bivariateY: 'lifeExpectancy',
  isolineVariable: 'temperature',
  historicalEra: 'ancient',
};

export const MAP_TYPE_CATEGORIES: MapTypeCategoryMeta[] = [
  {
    id: 'reference',
    label: 'World & Navigation Maps',
    shortLabel: 'World & Travel',
    description: 'Borders, mountains, rivers, roads, ocean charts, flight paths, and city plans.',
  },
  {
    id: 'thematic',
    label: 'Data & Statistics Maps',
    shortLabel: 'Data & Stats',
    description: 'Compare countries using color shading, dots, bubbles, heat maps, and trade flows.',
  },
  {
    id: 'scientific',
    label: 'Nature, Weather & Earth',
    shortLabel: 'Nature & Earth',
    description: 'Climate zones, live weather fronts, geology, soil types, forests, and hazard zones.',
  },
  {
    id: 'historical',
    label: 'History, Time & Transit',
    shortLabel: 'History & Time',
    description: 'Past empires and trade routes, live world time zones, and subway-style maps.',
  },
];

export const MAP_TYPES: MapTypeDefinition[] = [
  // ── 1. World & Navigation Maps (9) ──────────────────────────────────────────
  {
    id: 'political',
    name: 'Political World Map',
    shortName: 'Political',
    searchTerms: ['countries', 'borders', 'capitals', 'nations', 'atlas'],
    category: 'reference',
    tagline: 'Country borders, distinct nation colors & world capitals',
    description:
      'Classic atlas view with clear country colors, crisp national borders, ocean names, and major capital cities.',
    keyFeatures: ['Distinct country colors', 'Crisp national borders', 'Capital & major city stars'],
    accentHex: '#3B82F6',
    oceanTintDark: '#0A1E36',
    oceanTintLight: '#C5DFF2',
    previewPalette: ['#6E9FD4', '#72B38E', '#DFB668', '#C987A8'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Countries (Distinct Atlas Colors)', color: '#6E9FD4', shape: 'swatch' },
      { label: 'Country Borders', color: '#E2E8F0', shape: 'line' },
      { label: 'National Capital City', color: '#F59E0B', shape: 'circle' },
      { label: 'Major Global City', color: '#38BDF8', shape: 'dot' },
    ],
  },
  {
    id: 'physical',
    name: 'Physical Terrain Map',
    shortName: 'Physical',
    technicalTerm: 'Hypsometric Relief',
    searchTerms: ['hypsometric', 'relief', 'mountains', 'rivers', 'deserts', 'nature', 'landforms'],
    category: 'reference',
    tagline: 'Mountains, river valleys, forests & deserts in natural colors',
    description:
      'Shows Earth’s natural landscape using realistic land colors for lush lowlands, dry deserts, mountain ranges, and major river systems.',
    keyFeatures: ['Natural terrain shading', 'Major world rivers', 'Mountain & desert labels'],
    accentHex: '#2E8B57',
    oceanTintDark: '#07223B',
    oceanTintLight: '#A9D3EC',
    previewPalette: ['#3F7F52', '#D8BC82', '#A86D48', '#2E77AE'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Rainforests & Lush Lowlands', color: '#2F7449', shape: 'swatch' },
      { label: 'Grasslands & Open Plains', color: '#7AA35B', shape: 'swatch' },
      { label: 'Dry Deserts & Sand Basins', color: '#D7B97E', shape: 'swatch' },
      { label: 'Mountains & High Plateaus', color: '#9E6843', shape: 'swatch' },
      { label: 'Major World Rivers', color: '#38BDF8', shape: 'line' },
    ],
  },
  {
    id: 'topographic',
    name: 'Topographic Elevation Map',
    shortName: 'Topographic',
    technicalTerm: 'Contour Relief',
    searchTerms: ['elevation', 'contours', 'altitude', 'peaks', 'mountains', 'terrain', 'swiss'],
    category: 'reference',
    tagline: 'Elevation contour lines, mountain slopes & highest peaks',
    description:
      'Draws realistic elevation contour rings and peak heights in meters so you can read mountain ridges, high plateaus, and steep slopes.',
    keyFeatures: ['Elevation contour rings', 'Highest mountain peaks (m)', 'Shaded highland terrain'],
    accentHex: '#C26D27',
    oceanTintDark: '#0A1C2B',
    oceanTintLight: '#C0D9E6',
    previewPalette: ['#4A7C50', '#C6AA6B', '#9D623C', '#ECEFF4'],
    legendKind: 'gradient',
    legendUnit: 'Elevation (meters)',
    legendGradient: {
      lowLabel: '0m Sea Level',
      midLabel: '2,500m',
      highLabel: '8,849m Peaks',
      stops: ['#356B45', '#769B56', '#CDB06D', '#A76A42', '#7E4F3A', '#F1F5F9'],
    },
    legendItems: [
      { label: 'Main Elevation Contour Lines', color: '#C26D27', shape: 'line' },
      { label: 'Mountain Peak Height (meters)', color: '#F8FAFC', shape: 'triangle' },
    ],
  },
  {
    id: 'road',
    name: 'World Highways & Roads',
    shortName: 'Highways',
    searchTerms: ['road', 'street', 'motorway', 'expressway', 'driving', 'transport', 'routes'],
    category: 'reference',
    tagline: 'Major cross-continental highways, express routes & city hubs',
    description:
      'Highlights the world’s longest highway networks — including the Trans-African, Pan-American, European, and Asian highways — with route shields and city junctions.',
    keyFeatures: ['Cross-continental highways', 'Highway route shields', 'Major city road hubs'],
    accentHex: '#F59E0B',
    oceanTintDark: '#0B1424',
    oceanTintLight: '#C5DCF0',
    previewPalette: ['#F59E0B', '#FACC15', '#10B981', '#1E293B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Major Cross-Continent Highway', color: '#F59E0B', shape: 'line' },
      { label: 'Regional Express Highway', color: '#FACC15', shape: 'line' },
      { label: 'Highway Route Shield', color: '#10B981', shape: 'swatch' },
      { label: 'Major City Junction', color: '#38BDF8', shape: 'circle' },
    ],
  },
  {
    id: 'cadastral',
    name: 'Land & Property Map',
    shortName: 'Land & Zoning',
    technicalTerm: 'Cadastral Survey',
    searchTerms: ['cadastral', 'parcels', 'property', 'zoning', 'survey', 'real estate', 'land'],
    category: 'reference',
    tagline: 'Survey grids, land use zones & property parcel layouts',
    description:
      'Drafting-style land survey map showing survey grid lines, property block subdivisions, and color-coded residential, business, farming, and protected zones.',
    keyFeatures: ['Survey grid & lot blocks', 'Color-coded land zones', 'Parcel reference numbers'],
    accentHex: '#8B5CF6',
    oceanTintDark: '#0B1324',
    oceanTintLight: '#D4E2EE',
    previewPalette: ['#A78BFA', '#F59E0B', '#34D399', '#60A5FA'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Residential & Housing Zone', color: '#F59E0B', shape: 'swatch' },
      { label: 'Business & Industry Zone', color: '#A855F7', shape: 'swatch' },
      { label: 'Farming & Grazing Land', color: '#34D399', shape: 'swatch' },
      { label: 'Parks & Protected Land', color: '#38BDF8', shape: 'swatch' },
      { label: 'Survey Grid Line', color: '#CBD5E1', shape: 'line' },
    ],
  },
  {
    id: 'nautical',
    name: 'Nautical Sea Chart',
    shortName: 'Sea Chart',
    technicalTerm: 'Marine Navigation',
    searchTerms: ['nautical', 'marine', 'ocean', 'ships', 'sailing', 'buoys', 'lighthouses', 'navigation'],
    category: 'reference',
    tagline: 'Shipping lanes, water depths, lighthouses & coastal hazards',
    description:
      'Authentic marine chart modeled on real sea charts, showing warm buff coastlines, shallow water contours, shipping lanes, lighthouses, and reef warnings.',
    keyFeatures: ['Compass rose & sea lanes', 'Water depth markings', 'Lighthouses & reef alerts'],
    accentHex: '#0284C7',
    oceanTintDark: '#062034',
    oceanTintLight: '#BFE2F5',
    previewPalette: ['#0284C7', '#7DD3FC', '#E6DAB8', '#C026D3'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Official Shipping Lane', color: '#C026D3', shape: 'dashed' },
      { label: 'Coastal Shallow Water Shelf', color: '#38BDF8', shape: 'line' },
      { label: 'Lighthouse / Navigation Buoy', color: '#F59E0B', shape: 'circle' },
      { label: 'Reef / Shallow Water Hazard', color: '#F43F5E', shape: 'triangle' },
    ],
  },
  {
    id: 'aeronautical',
    name: 'Aviation Flight Chart',
    shortName: 'Aviation',
    technicalTerm: 'Aeronautical / IFR',
    searchTerms: ['aeronautical', 'aviation', 'flights', 'airspace', 'airways', 'vor', 'fir', 'planes'],
    category: 'reference',
    tagline: 'Flight corridors, air traffic zones & radio beacons',
    description:
      'Pilot-style high-altitude flight chart displaying major jet routes, air traffic control zones, radio navigation compass roses, and international airport hubs.',
    keyFeatures: ['High-altitude jet routes', 'Air traffic control zones', 'Radio beacon compass rings'],
    accentHex: '#0EA5E9',
    oceanTintDark: '#061224',
    oceanTintLight: '#D8E7F5',
    previewPalette: ['#38BDF8', '#06B6D4', '#818CF8', '#0F172A'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'High-Altitude Jet Route (38,000 ft)', color: '#22D3EE', shape: 'line' },
      { label: 'Air Traffic Control Zone', color: '#818CF8', shape: 'dashed' },
      { label: 'Radio Navigation Beacon (VOR)', color: '#38BDF8', shape: 'triangle' },
      { label: 'International Airport Hub', color: '#F59E0B', shape: 'circle' },
    ],
  },
  {
    id: 'bathymetric',
    name: 'Ocean Floor Map',
    shortName: 'Ocean Floor',
    technicalTerm: 'Bathymetric Depth',
    searchTerms: ['bathymetric', 'seabed', 'ocean floor', 'trenches', 'mariana', 'depth', 'underwater'],
    category: 'reference',
    tagline: 'Underwater mountain ridges, deep sea basins & ocean trenches',
    description:
      'Reveals the hidden terrain beneath the oceans — from bright shallow coastal shelves to underwater mountain chains and the deepest trenches on Earth.',
    keyFeatures: ['Shallow shelves to deep trenches', 'Underwater mountain ridges', 'Depth measurements in meters'],
    accentHex: '#0284C7',
    oceanTintDark: '#05152E',
    oceanTintLight: '#103B66',
    previewPalette: ['#67E8F9', '#0EA5E9', '#1D4ED8', '#081534'],
    legendKind: 'gradient',
    legendUnit: 'Ocean Depth (meters)',
    legendGradient: {
      lowLabel: '0m Shallow Shelf',
      midLabel: '-4,000m Deep Floor',
      highLabel: '-10,984m Trench',
      stops: ['#67E8F9', '#22D3EE', '#0284C7', '#1D4ED8', '#1E3A8A', '#081230'],
    },
    legendItems: [
      { label: 'Underwater Mountain Ridge', color: '#38BDF8', shape: 'dashed' },
      { label: 'Deep Ocean Trench', color: '#020617', shape: 'line' },
    ],
  },
  {
    id: 'planar',
    name: 'City Layout Map',
    shortName: 'City Layout',
    technicalTerm: 'Planar Figure-Ground',
    searchTerms: ['planar', 'city', 'urban', 'buildings', 'streets', 'architecture', 'metro'],
    category: 'reference',
    tagline: 'Urban city blocks, green parks, main avenues & ring roads',
    description:
      'Architectural top-down city style highlighting major metropolitan street grids, downtown building clusters, civic parks, and orbital ring roads.',
    keyFeatures: ['City block footprints', 'Main avenues & green parks', 'Metro ring roads'],
    accentHex: '#64748B',
    oceanTintDark: '#0C121D',
    oceanTintLight: '#D8E1EA',
    previewPalette: ['#E2E8F0', '#94A3B8', '#475569', '#F59E0B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Downtown Business Core', color: '#F59E0B', shape: 'swatch' },
      { label: 'City Blocks & Main Streets', color: '#94A3B8', shape: 'line' },
      { label: 'City Park & Green Belt', color: '#22C55E', shape: 'swatch' },
      { label: 'Outer Ring Road', color: '#38BDF8', shape: 'dashed' },
    ],
  },

  // ── 2. Data & Statistics Maps (9) ───────────────────────────────────────────
  {
    id: 'choropleth',
    name: 'Data Shading Map',
    shortName: 'Data Shading',
    technicalTerm: 'Choropleth',
    searchTerms: ['choropleth', 'heatmap', 'statistics', 'gdp', 'population', 'data', 'shading'],
    category: 'thematic',
    tagline: 'Countries shaded from low to high using live global data',
    description:
      'Colors each country from light to dark based on the live statistic you choose — like GDP, population, life expectancy, or internet access.',
    keyFeatures: ['12 live country statistics', 'Smooth color scale', 'Click any country for details'],
    accentHex: '#10B981',
    oceanTintDark: '#07172A',
    oceanTintLight: '#CCE0F0',
    previewPalette: ['#064E3B', '#059669', '#34D399', '#A7F3D0'],
    legendKind: 'choropleth-dynamic',
    supportsMetricPicker: true,
  },
  {
    id: 'dot-density',
    name: 'Dot Density Map',
    shortName: 'Dot Density',
    searchTerms: ['dots', 'scatter', 'distribution', 'concentration', 'population'],
    category: 'thematic',
    tagline: 'Scattered dots showing where numbers are concentrated',
    description:
      'Places glowing dots inside each country so densely packed areas stand out naturally — making it easy to spot real clusters without large countries dominating.',
    keyFeatures: ['Each dot equals a data share', 'Shows real clustering', 'Updates with any metric'],
    accentHex: '#F97316',
    oceanTintDark: '#091424',
    oceanTintLight: '#D3E2EE',
    previewPalette: ['#F97316', '#FB923C', '#FDBA74', '#1E293B'],
    legendKind: 'symbols',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'Each Dot = Equal Share of Active Metric', color: '#FB923C', shape: 'dot' },
      { label: 'Dense High-Value Cluster', color: '#F97316', shape: 'circle' },
      { label: 'Lower-Density Area', color: '#64748B', shape: 'swatch' },
    ],
  },
  {
    id: 'proportional-symbol',
    name: 'Scaled Bubble Map',
    shortName: 'Bubbles',
    technicalTerm: 'Proportional Symbol',
    searchTerms: ['proportional', 'symbol', 'bubbles', 'circles', 'graduated', 'size'],
    category: 'thematic',
    tagline: 'Sized circles showing how large each country’s number is',
    description:
      'Draws translucent bubbles over each country where bigger bubbles mean higher values — great for quickly comparing economy size or population.',
    keyFeatures: ['Size matches real value', 'See-through overlapping rings', 'Instant leader callouts'],
    accentHex: '#EC4899',
    oceanTintDark: '#0A1326',
    oceanTintLight: '#D4E2F0',
    previewPalette: ['#EC4899', '#F472B6', '#FBCFE8', '#1E293B'],
    legendKind: 'symbols',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'Largest Values (Top 10%)', color: '#EC4899', shape: 'circle' },
      { label: 'Mid-Range Values', color: '#F472B6', shape: 'circle' },
      { label: 'Smaller Values', color: '#FBCFE8', shape: 'dot' },
    ],
  },
  {
    id: 'heat-map',
    name: 'Hotspot Heat Map',
    shortName: 'Heat Map',
    technicalTerm: 'Kernel Density',
    searchTerms: ['heat map', 'heatmap', 'kernel', 'density', 'isopleth', 'thermal', 'hotspots'],
    category: 'thematic',
    tagline: 'Glowing intensity clouds showing global hotspots',
    description:
      'Blends country data into smooth glowing heat clouds across the globe so major economic and population hubs light up effortlessly.',
    keyFeatures: ['Smooth glowing hotspots', 'No hard border cutoffs', 'Updates with any metric'],
    accentHex: '#EF4444',
    oceanTintDark: '#070C19',
    oceanTintLight: '#D3DFE9',
    previewPalette: ['#2563EB', '#22C55E', '#FACC15', '#EF4444'],
    legendKind: 'gradient',
    legendUnit: 'Hotspot Strength',
    supportsMetricPicker: true,
    legendGradient: {
      lowLabel: 'Cool / Low',
      midLabel: 'Warm / Moderate',
      highLabel: 'Hot / Peak',
      stops: ['#1D4ED8', '#06B6D4', '#22C55E', '#FACC15', '#F97316', '#EF4444'],
    },
  },
  {
    id: 'cartogram',
    name: 'Size-by-Data Map',
    shortName: 'Size-by-Data',
    technicalTerm: 'Cartogram',
    searchTerms: ['cartogram', 'dorling', 'demers', 'resized', 'weighted', 'tiles'],
    category: 'thematic',
    tagline: 'Countries resized to match their share of the data',
    description:
      'Replaces each country with a tile whose size grows or shrinks according to its GDP, population, or active metric — over a faint outline of the real world.',
    keyFeatures: ['Size matches data weight', 'Faint real-world map behind', 'Instant metric resizing'],
    accentHex: '#8B5CF6',
    oceanTintDark: '#0A1224',
    oceanTintLight: '#D8E3F0',
    previewPalette: ['#8B5CF6', '#A78BFA', '#38BDF8', '#64748B'],
    legendKind: 'swatch-list',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'Larger Than Average Share', color: '#8B5CF6', shape: 'swatch' },
      { label: 'Around Average Share', color: '#38BDF8', shape: 'swatch' },
      { label: 'Smaller Share', color: '#64748B', shape: 'swatch' },
      { label: 'True Country Outline (Background)', color: '#94A3B8', shape: 'dashed' },
    ],
  },
  {
    id: 'flow-map',
    name: 'Global Flow Map',
    shortName: 'Flow Map',
    searchTerms: ['flow', 'trade', 'shipping', 'migration', 'arrows', 'corridors', 'connections'],
    category: 'thematic',
    tagline: 'Curved arrow routes showing world trade, flights & cables',
    description:
      'Draws curved, thickness-weighted routes with arrows linking major hubs to show how goods, flights, people, and internet data move around the planet.',
    keyFeatures: ['Thicker lines = bigger volume', 'Directional route arrows', 'Sea, air, rail & internet links'],
    accentHex: '#06B6D4',
    oceanTintDark: '#071426',
    oceanTintLight: '#CCE0F0',
    previewPalette: ['#06B6D4', '#F59E0B', '#FB7185', '#34D399'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Ocean Shipping & Trade', color: '#F59E0B', shape: 'line' },
      { label: 'Air Cargo & Flights', color: '#FB7185', shape: 'line' },
      { label: 'Overland Rail & Mobility', color: '#34D399', shape: 'line' },
      { label: 'Undersea Internet Cables', color: '#22D3EE', shape: 'line' },
    ],
  },
  {
    id: 'isoline',
    name: 'Weather & Climate Lines',
    shortName: 'Climate Lines',
    technicalTerm: 'Isoline / Contour',
    searchTerms: ['isoline', 'isotherm', 'isobar', 'isohyet', 'temperature', 'pressure', 'rainfall', 'contour'],
    category: 'thematic',
    tagline: 'Lines of equal temperature, air pressure or annual rainfall',
    description:
      'Draws smooth global bands connecting places with the same Temperature (°C), Air Pressure (hPa), or Annual Rainfall (mm) — switch modes right in this panel.',
    keyFeatures: ['Temperature, pressure & rain', 'Clearly labeled value bands', 'Smooth global curves'],
    accentHex: '#14B8A6',
    oceanTintDark: '#071B2A',
    oceanTintLight: '#C8E0EC',
    previewPalette: ['#0EA5E9', '#14B8A6', '#F59E0B', '#EF4444'],
    legendKind: 'gradient',
    legendUnit: 'Band Scale',
    hasSubControls: 'isoline',
    legendGradient: {
      lowLabel: 'Cool / Low',
      midLabel: 'Mid Range',
      highLabel: 'Warm / High',
      stops: ['#1D4ED8', '#06B6D4', '#10B981', '#FACC15', '#F97316', '#DC2626'],
    },
  },
  {
    id: 'dasymetric',
    name: 'Inhabited Areas Map',
    shortName: 'Inhabited Areas',
    technicalTerm: 'Dasymetric',
    searchTerms: ['dasymetric', 'inhabited', 'populated', 'masked', 'deserts', 'empty land'],
    category: 'thematic',
    tagline: 'Data shading focused only on where people actually live',
    description:
      'Masks out empty deserts, polar ice sheets, and remote mountain plateaus so country statistics are shown only over populated regions.',
    keyFeatures: ['Hides uninhabited land', 'Cross-hatched empty zones', 'Fairer population view'],
    accentHex: '#059669',
    oceanTintDark: '#081827',
    oceanTintLight: '#CEE0ED',
    previewPalette: ['#10B981', '#059669', '#64748B', '#1E293B'],
    legendKind: 'swatch-list',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'Densely Populated Data Zone', color: '#10B981', shape: 'swatch' },
      { label: 'Moderately Populated Zone', color: '#34D399', shape: 'swatch' },
      { label: 'Uninhabited Land (Desert / Ice / Tundra)', color: '#64748B', shape: 'dashed' },
    ],
  },
  {
    id: 'bivariate',
    name: 'Two-Metric Compare Map',
    shortName: 'Two-Metric',
    technicalTerm: 'Bivariate 3×3',
    searchTerms: ['bivariate', 'two', 'compare', 'correlation', 'matrix', '3x3', 'choropleth'],
    category: 'thematic',
    tagline: 'Compare two statistics at once using a 3×3 color grid',
    description:
      'Blends any two live indicators — such as Income and Life Expectancy — into a 9-color grid so you can immediately spot where both are high or where they differ.',
    keyFeatures: ['Easy 3×3 color grid', 'Pick any two statistics', 'Spot relationships instantly'],
    accentHex: '#6366F1',
    oceanTintDark: '#091529',
    oceanTintLight: '#D2E1EE',
    previewPalette: ['#E8E8E8', '#5AC8C8', '#BE64AC', '#3B4994'],
    legendKind: 'bivariate-3x3',
    hasSubControls: 'bivariate',
  },

  // ── 3. Nature, Weather & Earth (6) ──────────────────────────────────────────
  {
    id: 'climate',
    name: 'World Climate Zones',
    shortName: 'Climate Zones',
    technicalTerm: 'Köppen-Geiger',
    searchTerms: ['climate', 'koppen', 'rainforest', 'desert', 'tundra', 'tropical', 'temperate'],
    category: 'scientific',
    tagline: 'Rainforests, deserts, mild coasts, cold forests & polar ice',
    description:
      'Divides Earth into its major long-term climate belts — from steamy equatorial rainforests and hot deserts to mild coastal regions and frozen polar lands.',
    keyFeatures: ['Major global climate belts', 'Equator & Tropic lines', 'Clear regional labels'],
    accentHex: '#D99B16',
    oceanTintDark: '#081C30',
    oceanTintLight: '#C2DDF0',
    previewPalette: ['#15805A', '#DFB03A', '#7FB342', '#5B9BD5'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Tropical Rainforest & Savanna', color: '#15805A', shape: 'swatch' },
      { label: 'Hot Desert & Dry Steppe', color: '#DFB03A', shape: 'swatch' },
      { label: 'Mild Coastal & Warm Temperate', color: '#7FB342', shape: 'swatch' },
      { label: 'Cool Forest & Cold Winter', color: '#4B8EC9', shape: 'swatch' },
      { label: 'Polar Tundra & Permanent Ice', color: '#CBD5E1', shape: 'swatch' },
    ],
  },
  {
    id: 'weather-synoptic',
    name: 'Weather & Fronts Map',
    shortName: 'Weather Fronts',
    technicalTerm: 'Synoptic Chart',
    searchTerms: ['weather', 'synoptic', 'fronts', 'storms', 'pressure', 'rain', 'wind', 'meteorology'],
    category: 'scientific',
    tagline: 'Cold & warm fronts, High/Low pressure systems & rain radar',
    description:
      'Broadcast-style weather map with classic cold-front triangles, warm-front arcs, concentric High/Low pressure rings, jet-stream winds, and rainfall radar.',
    keyFeatures: ['Cold & warm front symbols', 'High & Low pressure rings', 'Rain radar & jet streams'],
    accentHex: '#38BDF8',
    oceanTintDark: '#07172C',
    oceanTintLight: '#BAD6EB',
    previewPalette: ['#2563EB', '#EF4444', '#22C55E', '#38BDF8'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Cold Front (Blue Triangles)', color: '#38BDF8', shape: 'triangle' },
      { label: 'Warm Front (Red Semicircles)', color: '#EF4444', shape: 'line' },
      { label: 'High (H) & Low (L) Air Pressure', color: '#F8FAFC', shape: 'circle' },
      { label: 'Active Rainfall Radar Area', color: '#22C55E', shape: 'swatch' },
    ],
  },
  {
    id: 'geological',
    name: 'Geology & Tectonic Plates',
    shortName: 'Geology',
    technicalTerm: 'Crustal & Mineral',
    searchTerms: ['geological', 'geology', 'tectonic', 'plates', 'faults', 'volcanoes', 'minerals', 'rocks'],
    category: 'scientific',
    tagline: 'Earth’s rock foundations, tectonic plate edges & mineral belts',
    description:
      'Maps ancient continental rock shields, mountain fold belts, volcanic arcs, tectonic fault boundaries with subduction teeth, and rich mineral zones.',
    keyFeatures: ['Tectonic plate boundaries', 'Ancient rock & fold belts', 'Key world mineral regions'],
    accentHex: '#C026D3',
    oceanTintDark: '#091323',
    oceanTintLight: '#C8D7E6',
    previewPalette: ['#A855C7', '#D9822B', '#209E93', '#DC3C52'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Ancient Rock Shield (Craton)', color: '#A855C7', shape: 'swatch' },
      { label: 'Folded Mountain Belt', color: '#D9822B', shape: 'swatch' },
      { label: 'Sedimentary Rock Basin', color: '#209E93', shape: 'swatch' },
      { label: 'Volcanic & Rift Zone', color: '#DC3C52', shape: 'swatch' },
      { label: 'Tectonic Plate Fault Line', color: '#F43F5E', shape: 'line' },
    ],
  },
  {
    id: 'soil',
    name: 'World Soil Map',
    shortName: 'World Soils',
    technicalTerm: 'Pedological / FAO',
    searchTerms: ['soil', 'pedological', 'farming', 'agriculture', 'chernozem', 'fertility', 'earth'],
    category: 'scientific',
    tagline: 'Fertile farmland soils, tropical red clay, desert sand & tundra',
    description:
      'Shows the major soil types around the world — from rich black farming earth and temperate loam to tropical red soils, desert sand, and frozen ground.',
    keyFeatures: ['Natural earth-tone palette', 'Global farming breadbaskets', 'Desert & frozen soil belts'],
    accentHex: '#A65B26',
    oceanTintDark: '#0B1828',
    oceanTintLight: '#C9DDEC',
    previewPalette: ['#52321C', '#A46A3C', '#C45B38', '#D8B77C'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Rich Black Farmland Soil (Chernozem)', color: '#52321C', shape: 'swatch' },
      { label: 'Fertile Woodland & Farm Soil', color: '#A46A3C', shape: 'swatch' },
      { label: 'Tropical Red Iron-Rich Soil', color: '#C45B38', shape: 'swatch' },
      { label: 'Dry Desert & Sandy Soil', color: '#D8B77C', shape: 'swatch' },
      { label: 'Cold Forest & Frozen Tundra Soil', color: '#6E7F8D', shape: 'swatch' },
    ],
  },
  {
    id: 'lulc',
    name: 'Land Cover & Forests',
    shortName: 'Land Cover',
    technicalTerm: 'LULC Surface',
    searchTerms: ['lulc', 'land use', 'land cover', 'forests', 'farms', 'cropland', 'wetlands', 'cities'],
    category: 'scientific',
    tagline: 'Forests, farmlands, grasslands, wetlands, deserts & big cities',
    description:
      'Shows what covers Earth’s surface — lush forests, productive farmlands, grassy savannas, major river wetlands, dry deserts, ice, and urban megacities.',
    keyFeatures: ['Forest & farmland zones', 'Major river wetlands', 'Global megacity markers'],
    accentHex: '#16A34A',
    oceanTintDark: '#071B2B',
    oceanTintLight: '#C2DCED',
    previewPalette: ['#1E7A40', '#8EC640', '#D4B87E', '#E11D48'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Dense Tropical & Northern Forests', color: '#1E7A40', shape: 'swatch' },
      { label: 'Farmland & Cropland', color: '#8EC640', shape: 'swatch' },
      { label: 'Grassland & Open Savanna', color: '#C59A34', shape: 'swatch' },
      { label: 'Major Wetlands & River Deltas', color: '#06B6D4', shape: 'circle' },
      { label: 'Barren Desert & Permanent Ice', color: '#D4B87E', shape: 'swatch' },
      { label: 'Major Urban City Center', color: '#F43F5E', shape: 'dot' },
    ],
  },
  {
    id: 'hazard',
    name: 'Natural Hazard Risk Map',
    shortName: 'Hazard Risk',
    searchTerms: ['hazard', 'risk', 'earthquakes', 'hurricanes', 'cyclones', 'wildfires', 'floods', 'disasters'],
    category: 'scientific',
    tagline: 'Earthquake belts, hurricane zones, flood deltas & live alerts',
    description:
      'Pinpoints regions most exposed to earthquakes, volcanoes, hurricanes, cyclones, and floods — paired with real-time global hazard tracking.',
    keyFeatures: ['Pacific Ring of Fire belt', 'Hurricane & cyclone basins', 'Color-coded risk levels'],
    accentHex: '#DC2626',
    oceanTintDark: '#120D1B',
    oceanTintLight: '#D8DDE8',
    previewPalette: ['#DC2626', '#F97316', '#EAB308', '#38BDF8'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Major Earthquake & Volcano Belt', color: '#DC2626', shape: 'line' },
      { label: 'High Wildfire & Storm Exposure', color: '#F97316', shape: 'swatch' },
      { label: 'Hurricane & Cyclone Storm Zone', color: '#A855F7', shape: 'dashed' },
      { label: 'Moderate to Lower Exposure', color: '#EAB308', shape: 'swatch' },
    ],
  },

  // ── 4. History, Time & Transit (3) ──────────────────────────────────────────
  {
    id: 'historical',
    name: 'Historical World Atlas',
    shortName: 'Historical',
    searchTerms: ['historical', 'history', 'empires', 'ancient', 'silk road', 'voyages', 'parchment', 'vintage'],
    category: 'historical',
    tagline: 'Vintage parchment atlas of ancient empires & historic voyages',
    description:
      'Antique parchment-style atlas with compass rose and sailing lines showing historic empires, Silk Road caravans, exploration voyages, and landmark cities.',
    keyFeatures: ['3 eras: Ancient, 1550 & 1900', 'Antique parchment & compass rose', 'Caravan & sea voyage routes'],
    accentHex: '#B45309',
    oceanTintDark: '#1D1711',
    oceanTintLight: '#E6DAC0',
    previewPalette: ['#DFC99F', '#A44234', '#BA7B32', '#4D7868'],
    legendKind: 'swatch-list',
    hasSubControls: 'historical',
    legendItems: [
      { label: 'Historic Empire Territory', color: '#BA7B32', shape: 'swatch' },
      { label: 'Overland Trade & Caravan Route', color: '#B91C1C', shape: 'line' },
      { label: 'Historic Sea Voyage Route', color: '#0369A1', shape: 'dashed' },
      { label: 'Historic Capital or Trade City', color: '#D97706', shape: 'circle' },
    ],
  },
  {
    id: 'time-zone',
    name: 'World Time Zones',
    shortName: 'Time Zones',
    searchTerms: ['time', 'timezone', 'utc', 'clocks', 'greenwich', 'hours', 'date line'],
    category: 'historical',
    tagline: '24 global hour bands with live local time around the world',
    description:
      'Slices the world into 24 vertical UTC time bands with live clocks, highlighting the Greenwich Prime Meridian (UTC 0) and the International Date Line.',
    keyFeatures: ['24 shaded hour bands', 'Live updating world clocks', 'Prime Meridian & Date Line'],
    accentHex: '#6366F1',
    oceanTintDark: '#0A1428',
    oceanTintLight: '#CEDEF0',
    previewPalette: ['#6366F1', '#38BDF8', '#14B8A6', '#F59E0B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Americas & West (UTC-12 to UTC-1)', color: '#38BDF8', shape: 'swatch' },
      { label: 'Greenwich Reference Line (UTC 0)', color: '#F59E0B', shape: 'line' },
      { label: 'Europe, Africa & Asia (UTC+1 to UTC+12)', color: '#818CF8', shape: 'swatch' },
      { label: 'International Date Line (±180°)', color: '#F43F5E', shape: 'dashed' },
    ],
  },
  {
    id: 'transit-schematic',
    name: 'Subway-Style World Map',
    shortName: 'Subway Style',
    technicalTerm: 'Transit Schematic',
    searchTerms: ['transit', 'schematic', 'subway', 'metro', 'octilinear', 'diagram', 'harry beck', 'lines'],
    category: 'historical',
    tagline: 'Clean subway-map style diagram of global travel hubs',
    description:
      'Turns global travel links into a crisp, color-coded metro diagram with straight diagonal routes, numbered lines, and bold interchange hubs.',
    keyFeatures: ['Color-coded trunk lines (L1–L5)', 'Bold interchange hub circles', 'Clean metro-map style'],
    accentHex: '#EC4899',
    oceanTintDark: '#0B101C',
    oceanTintLight: '#F3F6FA',
    previewPalette: ['#EF4444', '#3B82F6', '#10B981', '#F59E0B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'L1 · Europe–Asia Line', color: '#EF4444', shape: 'line' },
      { label: 'L2 · Americas–Atlantic Line', color: '#3B82F6', shape: 'line' },
      { label: 'L3 · Africa North–South Line', color: '#10B981', shape: 'line' },
      { label: 'L4 · West–East Express Line', color: '#A855F7', shape: 'line' },
      { label: 'L5 · Indo-Pacific Line', color: '#F59E0B', shape: 'line' },
      { label: 'Major Transfer Hub', color: '#FFFFFF', shape: 'circle' },
    ],
  },
];

export const MAP_TYPE_BY_ID: Record<MapTypeId, MapTypeDefinition> = MAP_TYPES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MapTypeId, MapTypeDefinition>
);

export const VALID_MAP_TYPE_IDS = new Set<MapTypeId>(MAP_TYPES.map((m) => m.id));

export function isMapTypeId(value: string | null | undefined): value is MapTypeId {
  return Boolean(value && VALID_MAP_TYPE_IDS.has(value as MapTypeId));
}
