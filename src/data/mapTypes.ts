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
    label: 'Reference & General Purpose',
    shortLabel: 'Reference',
    description: 'Borders, landforms, elevation, navigation, parcels, and urban footprints.',
  },
  {
    id: 'thematic',
    label: 'Thematic & Statistical',
    shortLabel: 'Thematic',
    description: 'Spatial data encoding via shading, density dots, scaled symbols, flows, and cartograms.',
  },
  {
    id: 'scientific',
    label: 'Scientific & Environmental',
    shortLabel: 'Scientific',
    description: 'Climate zones, synoptic meteorology, geology, soils, land cover, and natural hazards.',
  },
  {
    id: 'historical',
    label: 'Historical & Conceptual',
    shortLabel: 'Historical',
    description: 'Past empires and trade routes, global UTC time zones, and schematic transit diagrams.',
  },
];

export const MAP_TYPES: MapTypeDefinition[] = [
  // ── 1. Reference & General Purpose (9) ──────────────────────────────────────
  {
    id: 'political',
    name: 'Political Map',
    shortName: 'Political',
    category: 'reference',
    tagline: 'Sovereign borders, administrative regions & capitals',
    description:
      'Distinguishes nations with high-contrast political tints, bold international frontiers, administrative divisions, and major capitals.',
    keyFeatures: ['Distinct country tints', 'Crisp national borders', 'Capital & megacity markers'],
    accentHex: '#3B82F6',
    oceanTintDark: '#0A1C34',
    oceanTintLight: '#CBE3F6',
    previewPalette: ['#60A5FA', '#34D399', '#FBBF24', '#F472B6'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Sovereign Nations (Distinct Palette)', color: '#60A5FA', shape: 'swatch' },
      { label: 'International Borders', color: '#E2E8F0', shape: 'line' },
      { label: 'Sub-national Administrative Grid', color: '#94A3B8', shape: 'dashed' },
      { label: 'National Capital / Megacity', color: '#F59E0B', shape: 'circle' },
    ],
  },
  {
    id: 'physical',
    name: 'Physical Map',
    shortName: 'Physical',
    category: 'reference',
    tagline: 'Natural landforms, mountains, rivers & deserts',
    description:
      'Highlights Earth’s natural relief using hypsometric tinting for lowlands, plateaus, mountain ranges, arid deserts, and major river basins.',
    keyFeatures: ['Hypsometric relief shading', 'Major river systems', 'Mountain & desert labels'],
    accentHex: '#22C55E',
    oceanTintDark: '#07223B',
    oceanTintLight: '#A8D5EE',
    previewPalette: ['#4D8B55', '#C2B280', '#9A6B4C', '#2E77AE'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Lowlands & Humid Basins', color: '#3F8351', shape: 'swatch' },
      { label: 'Grassland & Temperate Plains', color: '#7FA65E', shape: 'swatch' },
      { label: 'Arid Deserts & Steppe', color: '#D4B47B', shape: 'swatch' },
      { label: 'Highlands & Alpine Ranges', color: '#9C6644', shape: 'swatch' },
      { label: 'Major River Basins', color: '#38BDF8', shape: 'line' },
    ],
  },
  {
    id: 'topographic',
    name: 'Topographic Map',
    shortName: 'Topographic',
    category: 'reference',
    tagline: 'Elevation contour lines, slope & terrain relief',
    description:
      'Uses nested hypsometric contour rings, index elevations, and summit benchmarks to convey exact elevation, slope steepness, and terrain shape.',
    keyFeatures: ['Index elevation contours', 'Summit spot heights (m)', 'Slope steepness bands'],
    accentHex: '#D97706',
    oceanTintDark: '#0B1D2E',
    oceanTintLight: '#C5DDE8',
    previewPalette: ['#4F7A4D', '#B69A61', '#8F5B3C', '#E2E8F0'],
    legendKind: 'gradient',
    legendUnit: 'Elevation (m)',
    legendGradient: {
      lowLabel: '0m Sea Level',
      midLabel: '2,500m',
      highLabel: '8,849m Peaks',
      stops: ['#356844', '#6E9354', '#C3A869', '#A16944', '#7C4D3A', '#ECEFF4'],
    },
    legendItems: [
      { label: 'Index Contour Lines (500m / 1000m)', color: '#D97706', shape: 'line' },
      { label: 'Peak Benchmark (Spot Elevation)', color: '#F8FAFC', shape: 'triangle' },
    ],
  },
  {
    id: 'road',
    name: 'Road / Street Map',
    shortName: 'Road & Transit',
    category: 'reference',
    tagline: 'Transcontinental highways, arteries & transport POIs',
    description:
      'Emphasizes major highway networks (Pan-American, Trans-African, E-Roads, Asian Highways), arterial connectors, and regional transport interchanges.',
    keyFeatures: ['Primary expressways', 'Arterial road network', 'Interchange & city POIs'],
    accentHex: '#F59E0B',
    oceanTintDark: '#0F172A',
    oceanTintLight: '#CBDCEB',
    previewPalette: ['#F59E0B', '#FDE047', '#94A3B8', '#1E293B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Transcontinental Express Highway', color: '#F59E0B', shape: 'line' },
      { label: 'Regional Arterial Corridor', color: '#FDE047', shape: 'line' },
      { label: 'Secondary Feeder Network', color: '#94A3B8', shape: 'dashed' },
      { label: 'Major Interchange / Transport POI', color: '#38BDF8', shape: 'circle' },
    ],
  },
  {
    id: 'cadastral',
    name: 'Cadastral Map',
    shortName: 'Cadastral',
    category: 'reference',
    tagline: 'Property parcels, land zoning & survey grids',
    description:
      'Renders precision land-survey grids, parcel subdivisions, block identifiers, and zoning classifications for land tenure, planning, and taxation.',
    keyFeatures: ['Survey parcel subdivisions', 'Zoning classification fills', 'Parcel reference codes'],
    accentHex: '#A855F7',
    oceanTintDark: '#0D1322',
    oceanTintLight: '#DCE6F0',
    previewPalette: ['#A78BFA', '#F59E0B', '#34D399', '#60A5FA'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Z-R · Residential / Urban Tenure', color: '#F59E0B', shape: 'swatch' },
      { label: 'Z-C · Commercial & Industrial', color: '#A855F7', shape: 'swatch' },
      { label: 'Z-A · Agricultural & Pastoral', color: '#34D399', shape: 'swatch' },
      { label: 'Z-P · Public / Conservation Reserve', color: '#38BDF8', shape: 'swatch' },
      { label: 'Survey Parcel Boundary Line', color: '#CBD5E1', shape: 'line' },
    ],
  },
  {
    id: 'nautical',
    name: 'Nautical Chart',
    shortName: 'Nautical',
    category: 'reference',
    tagline: 'Depth soundings, shipping lanes, buoys & hazards',
    description:
      'Marine navigation chart displaying coastal depth soundings, tidal currents, traffic separation lanes, cardinal buoys, lighthouses, and shoal hazards.',
    keyFeatures: ['Coastal depth soundings', 'Navigation buoys & beacons', 'Tidal arrows & lanes'],
    accentHex: '#0EA5E9',
    oceanTintDark: '#072238',
    oceanTintLight: '#BAE0F5',
    previewPalette: ['#0284C7', '#38BDF8', '#E5D3A3', '#F43F5E'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Traffic Separation Shipping Lane', color: '#A855F7', shape: 'dashed' },
      { label: 'Shelf Sounding Contour (20m / 200m)', color: '#38BDF8', shape: 'line' },
      { label: 'Lighthouse / Cardinal Buoy', color: '#F59E0B', shape: 'circle' },
      { label: 'Reef / Shoal Underwater Hazard', color: '#F43F5E', shape: 'triangle' },
    ],
  },
  {
    id: 'aeronautical',
    name: 'Aeronautical Chart',
    shortName: 'Aeronautical',
    category: 'reference',
    tagline: 'FIR airspace sectors, jet airways & VOR beacons',
    description:
      'IFR/VFR en-route aviation chart featuring Flight Information Regions (FIR), high-altitude jet airways, flight levels (FL), and VOR/NDB navigation beacons.',
    keyFeatures: ['FIR airspace boundaries', 'Jet airways & FL altitudes', 'VOR beacons & hub rings'],
    accentHex: '#38BDF8',
    oceanTintDark: '#071124',
    oceanTintLight: '#DCE9F5',
    previewPalette: ['#38BDF8', '#22D3EE', '#818CF8', '#0F172A'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'High-Altitude Jet Airway (FL350–410)', color: '#22D3EE', shape: 'line' },
      { label: 'FIR / Controlled Airspace Sector', color: '#818CF8', shape: 'dashed' },
      { label: 'VOR / DME Navigation Beacon', color: '#38BDF8', shape: 'triangle' },
      { label: 'International Hub Terminal Area', color: '#F59E0B', shape: 'circle' },
    ],
  },
  {
    id: 'bathymetric',
    name: 'Bathymetric Map',
    shortName: 'Bathymetric',
    category: 'reference',
    tagline: 'Ocean floor topography, ridges & deep trenches',
    description:
      'Maps submarine terrain from shallow continental shelves to mid-ocean ridges, abyssal plains, and hadal trenches using bathymetric depth contours.',
    keyFeatures: ['Continental shelf to hadal depth', 'Mid-ocean ridges & trenches', 'Bathymetric isobaths'],
    accentHex: '#0284C7',
    oceanTintDark: '#041229',
    oceanTintLight: '#0B2F52',
    previewPalette: ['#67E8F9', '#0EA5E9', '#1D4ED8', '#091533'],
    legendKind: 'gradient',
    legendUnit: 'Ocean Depth (m)',
    legendGradient: {
      lowLabel: '0m Shelf',
      midLabel: '-4,000m Abyssal',
      highLabel: '-10,984m Trench',
      stops: ['#67E8F9', '#22D3EE', '#0284C7', '#1D4ED8', '#1E3A8A', '#091333'],
    },
    legendItems: [
      { label: 'Submarine Ridge / Seamount Chain', color: '#38BDF8', shape: 'dashed' },
      { label: 'Deep Ocean Trench Axis', color: '#020617', shape: 'line' },
    ],
  },
  {
    id: 'planar',
    name: 'Planar / City Map',
    shortName: 'Planar / City',
    category: 'reference',
    tagline: 'Urban building footprints, street grids & civic axes',
    description:
      'Architectural figure-ground city plan highlighting metropolitan street matrices, building footprint clusters, transit rings, and urban civic corridors.',
    keyFeatures: ['Figure-ground building blocks', 'Orthogonal & radial street grids', 'Metropolitan anchor hubs'],
    accentHex: '#64748B',
    oceanTintDark: '#0C121D',
    oceanTintLight: '#DCE4EC',
    previewPalette: ['#E2E8F0', '#94A3B8', '#475569', '#F59E0B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'High-Density Urban Footprint Core', color: '#F59E0B', shape: 'swatch' },
      { label: 'Metropolitan Street Grid & Blocks', color: '#94A3B8', shape: 'line' },
      { label: 'Civic & Infrastructure Ring Road', color: '#38BDF8', shape: 'dashed' },
      { label: 'Selected / Focus Metro Area', color: '#22C55E', shape: 'circle' },
    ],
  },

  // ── 2. Thematic Maps — Data & Special Purpose (9) ───────────────────────────
  {
    id: 'choropleth',
    name: 'Choropleth Map',
    shortName: 'Choropleth',
    category: 'thematic',
    tagline: 'Administrative regions shaded by live World Bank metrics',
    description:
      'Shades countries on a calibrated sequential or diverging scale to reveal regional disparities in GDP, population, AI readiness, and human development.',
    keyFeatures: ['12 live statistical indicators', 'Calibrated quantile ramp', 'Instant country drill-down'],
    accentHex: '#10B981',
    oceanTintDark: '#07172A',
    oceanTintLight: '#CFE3F2',
    previewPalette: ['#064E3B', '#059669', '#34D399', '#A7F3D0'],
    legendKind: 'choropleth-dynamic',
    supportsMetricPicker: true,
  },
  {
    id: 'dot-density',
    name: 'Dot Density Map',
    shortName: 'Dot Density',
    category: 'thematic',
    tagline: 'Spatial dot distribution showing concentration',
    description:
      'Places calibrated dots inside country boundaries to visualize real spatial density and demographic or economic clustering without choropleth area bias.',
    keyFeatures: ['Calibrated unit per dot', 'Area-independent density view', 'Live metric responsive'],
    accentHex: '#F97316',
    oceanTintDark: '#091424',
    oceanTintLight: '#D5E4F0',
    previewPalette: ['#F97316', '#FB923C', '#FDBA74', '#1E293B'],
    legendKind: 'symbols',
    supportsMetricPicker: true,
    legendItems: [
      { label: '1 Dot ≈ Spatial Unit Share of Active Metric', color: '#FB923C', shape: 'dot' },
      { label: 'High-Concentration Cluster', color: '#F97316', shape: 'circle' },
      { label: 'Low-Density / Sparse Zone', color: '#64748B', shape: 'swatch' },
    ],
  },
  {
    id: 'proportional-symbol',
    name: 'Proportional Symbol Map',
    shortName: 'Proportional',
    category: 'thematic',
    tagline: 'Area-scaled circles encoding magnitude at locations',
    description:
      'Centers translucent graduated circles on each nation with disk area strictly proportional to the selected statistical indicator.',
    keyFeatures: ['True area-proportional radii', 'Overlapping translucent rings', 'Clear magnitude ranking'],
    accentHex: '#EC4899',
    oceanTintDark: '#0A1326',
    oceanTintLight: '#D6E4F2',
    previewPalette: ['#EC4899', '#F472B6', '#FBCFE8', '#1E293B'],
    legendKind: 'symbols',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'Top Tier Magnitude (90th+ Percentile)', color: '#EC4899', shape: 'circle' },
      { label: 'Mid Tier Magnitude (50th Percentile)', color: '#F472B6', shape: 'circle' },
      { label: 'Baseline Magnitude (<20th Percentile)', color: '#FBCFE8', shape: 'dot' },
    ],
  },
  {
    id: 'heat-map',
    name: 'Heat Map (Kernel Density)',
    shortName: 'Heat Map',
    category: 'thematic',
    tagline: 'Smooth continuous intensity gradients without hard borders',
    description:
      'Projects a continuous radial kernel-density thermal field across economic and demographic hotspots, fading smoothly beyond administrative boundaries.',
    keyFeatures: ['Gaussian thermal kernels', 'Borderless intensity surface', 'Live metric weighted'],
    accentHex: '#EF4444',
    oceanTintDark: '#080D1B',
    oceanTintLight: '#D5E1EC',
    previewPalette: ['#3B82F6', '#22C55E', '#FACC15', '#EF4444'],
    legendKind: 'gradient',
    legendUnit: 'Kernel Intensity',
    supportsMetricPicker: true,
    legendGradient: {
      lowLabel: 'Low Density',
      midLabel: 'Moderate',
      highLabel: 'Peak Hotspot',
      stops: ['#1D4ED8', '#06B6D4', '#22C55E', '#FACC15', '#F97316', '#EF4444'],
    },
  },
  {
    id: 'cartogram',
    name: 'Cartogram',
    shortName: 'Cartogram',
    category: 'thematic',
    tagline: 'Regions resized proportionally to statistical weight',
    description:
      'Distorts each nation’s visual area around its geographic anchor proportionally to population, GDP, or the active metric, overlaid on faint true geography.',
    keyFeatures: ['Area-weighted distortion', 'Ghost true-border reference', 'Instant metric re-scaling'],
    accentHex: '#8B5CF6',
    oceanTintDark: '#0B1224',
    oceanTintLight: '#DAE5F2',
    previewPalette: ['#8B5CF6', '#A78BFA', '#C4B5FD', '#38BDF8'],
    legendKind: 'swatch-list',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'Expanded Region (Above-Average Share)', color: '#8B5CF6', shape: 'swatch' },
      { label: 'Balanced Region (Near Mean Share)', color: '#38BDF8', shape: 'swatch' },
      { label: 'Compressed Region (Small Share)', color: '#64748B', shape: 'swatch' },
      { label: 'True Geographic Ghost Outline', color: '#94A3B8', shape: 'dashed' },
    ],
  },
  {
    id: 'flow-map',
    name: 'Flow Map',
    shortName: 'Flow Map',
    category: 'thematic',
    tagline: 'Weighted directional arcs for trade, migration & transit',
    description:
      'Connects global origins and destinations with curved directional flow lines whose width scales with trade, aviation, migration, and data throughput.',
    keyFeatures: ['Volume-weighted line widths', 'Directional flow arrowheads', 'Trade, migration & air hubs'],
    accentHex: '#06B6D4',
    oceanTintDark: '#071426',
    oceanTintLight: '#CEE2F2',
    previewPalette: ['#06B6D4', '#F59E0B', '#FB7185', '#34D399'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Maritime & Commodity Trade Flow', color: '#F59E0B', shape: 'line' },
      { label: 'Aviation & High-Value Freight', color: '#FB7185', shape: 'line' },
      { label: 'Migration & Regional Mobility Corridor', color: '#34D399', shape: 'line' },
      { label: 'Subsea Digital & Capital Flow', color: '#22D3EE', shape: 'line' },
    ],
  },
  {
    id: 'isoline',
    name: 'Isoline / Contour Map',
    shortName: 'Isoline',
    category: 'thematic',
    tagline: 'Equal-value isotherms, isobars & rainfall isohyets',
    description:
      'Connects points of equal continuous value across the globe — switch interactively between Temperature Isotherms (°C), Pressure Isobars (hPa), and Rainfall Isohyets (mm).',
    keyFeatures: ['Isotherms / Isobars / Isohyets', 'Labeled equal-value lines', 'Continuous banded shading'],
    accentHex: '#14B8A6',
    oceanTintDark: '#071B2A',
    oceanTintLight: '#CBE2EE',
    previewPalette: ['#0EA5E9', '#14B8A6', '#F59E0B', '#EF4444'],
    legendKind: 'gradient',
    legendUnit: 'Continuous Isoline',
    hasSubControls: 'isoline',
    legendGradient: {
      lowLabel: 'Low Value',
      midLabel: 'Median Band',
      highLabel: 'High Value',
      stops: ['#1D4ED8', '#06B6D4', '#10B981', '#FACC15', '#F97316', '#DC2626'],
    },
  },
  {
    id: 'dasymetric',
    name: 'Dasymetric Map',
    shortName: 'Dasymetric',
    category: 'thematic',
    tagline: 'Refined choropleth confined strictly to inhabited areas',
    description:
      'Masks out uninhabited deserts, polar ice, dense rainforest interiors, and alpine plateaus so statistical shading applies strictly to habitable populated corridors.',
    keyFeatures: ['Habitable-zone data masking', 'Uninhabited terrain stippling', 'Eliminates empty-land bias'],
    accentHex: '#059669',
    oceanTintDark: '#081827',
    oceanTintLight: '#D0E2EF',
    previewPalette: ['#10B981', '#059669', '#475569', '#1E293B'],
    legendKind: 'swatch-list',
    supportsMetricPicker: true,
    legendItems: [
      { label: 'High-Density Habitable Data Corridor', color: '#10B981', shape: 'swatch' },
      { label: 'Moderate Inhabited Statistical Zone', color: '#34D399', shape: 'swatch' },
      { label: 'Masked Uninhabited Terrain (Desert / Ice / Basin)', color: '#475569', shape: 'dashed' },
    ],
  },
  {
    id: 'bivariate',
    name: 'Bivariate Choropleth',
    shortName: 'Bivariate',
    category: 'thematic',
    tagline: 'Two variables encoded simultaneously on a 3×3 color grid',
    description:
      'Combines any two live World Bank indicators into a single 3×3 perceptual bivariate color matrix to uncover correlations and trade-offs at a glance.',
    keyFeatures: ['Interactive 3×3 color matrix', 'Customizable X & Y metrics', 'Simultaneous correlation read'],
    accentHex: '#6366F1',
    oceanTintDark: '#091529',
    oceanTintLight: '#D5E3F0',
    previewPalette: ['#E8E8E8', '#64ACBE', '#C85A5A', '#574249'],
    legendKind: 'bivariate-3x3',
    hasSubControls: 'bivariate',
  },

  // ── 3. Scientific & Environmental Maps (6) ──────────────────────────────────
  {
    id: 'climate',
    name: 'Climate Map',
    shortName: 'Climate',
    category: 'scientific',
    tagline: 'Köppen-Geiger climate zones & seasonal patterns',
    description:
      'Classifies Earth into long-term Köppen-Geiger climate zones from equatorial rainforests and hot deserts to Mediterranean, continental, and polar regimes.',
    keyFeatures: ['Köppen-Geiger classifications', 'Latitudinal climate belts', 'Equatorial to polar regimes'],
    accentHex: '#EAB308',
    oceanTintDark: '#081C30',
    oceanTintLight: '#C5DFF2',
    previewPalette: ['#059669', '#EAB308', '#EA580C', '#60A5FA'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Af / Aw · Tropical Rainforest & Savanna', color: '#059669', shape: 'swatch' },
      { label: 'BWh / BSk · Hot Desert & Semi-Arid Steppe', color: '#EAB308', shape: 'swatch' },
      { label: 'Csa / Cfa · Mediterranean & Humid Temperate', color: '#84CC16', shape: 'swatch' },
      { label: 'Dfb / Dfc · Continental & Subarctic Boreal', color: '#38BDF8', shape: 'swatch' },
      { label: 'ET / EF · Polar Tundra & Ice Cap', color: '#CBD5E1', shape: 'swatch' },
    ],
  },
  {
    id: 'weather-synoptic',
    name: 'Weather / Synoptic Map',
    shortName: 'Weather',
    category: 'scientific',
    tagline: 'Atmospheric fronts, H/L pressure, wind & precipitation',
    description:
      'Synoptic meteorology chart displaying high and low pressure centers, warm and cold frontal boundaries, jet-stream wind vectors, precipitation cells, and active storms.',
    keyFeatures: ['Warm & cold front lines', 'H / L pressure centers', 'Jet-stream wind & radar cells'],
    accentHex: '#38BDF8',
    oceanTintDark: '#07172D',
    oceanTintLight: '#BFD9EE',
    previewPalette: ['#3B82F6', '#EF4444', '#22D3EE', '#A855F7'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Cold Front (Advancing Cold Air Mass)', color: '#38BDF8', shape: 'triangle' },
      { label: 'Warm Front (Advancing Warm Air Mass)', color: '#EF4444', shape: 'line' },
      { label: 'H / L Synoptic Pressure Centers (hPa)', color: '#F8FAFC', shape: 'circle' },
      { label: 'Precipitation & Convective Radar Cell', color: '#22C55E', shape: 'swatch' },
    ],
  },
  {
    id: 'geological',
    name: 'Geological Map',
    shortName: 'Geological',
    category: 'scientific',
    tagline: 'Rock provinces, tectonic plates, faults & minerals',
    description:
      'Exposes Earth’s crustal architecture: Precambrian cratons, orogenic mountain belts, sedimentary basins, tectonic plate boundaries, fault lines, and mineral deposits.',
    keyFeatures: ['Tectonic plate boundaries', 'Crustal rock age provinces', 'Fault lines & mineral belts'],
    accentHex: '#D946EF',
    oceanTintDark: '#0A1324',
    oceanTintLight: '#CBD9E8',
    previewPalette: ['#C026D3', '#D97706', '#0D9488', '#6366F1'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Precambrian Craton / Ancient Shield', color: '#C026D3', shape: 'swatch' },
      { label: 'Orogenic Fold & Mountain Belt', color: '#D97706', shape: 'swatch' },
      { label: 'Mesozoic–Cenozoic Sedimentary Basin', color: '#0D9488', shape: 'swatch' },
      { label: 'Volcanic Arc / Rift Province', color: '#EF4444', shape: 'swatch' },
      { label: 'Tectonic Plate Boundary / Major Fault', color: '#F43F5E', shape: 'line' },
    ],
  },
  {
    id: 'soil',
    name: 'Soil / Pedological Map',
    shortName: 'Soil Map',
    category: 'scientific',
    tagline: 'FAO soil classifications, fertility & composition',
    description:
      'Maps major world soil orders from fertile black Chernozems and Mollisols to tropical Oxisols, desert Aridisols, and Arctic Gelisols for agriculture and engineering.',
    keyFeatures: ['FAO/WRB major soil orders', 'Agricultural fertility index', 'Permafrost & laterite belts'],
    accentHex: '#B45309',
    oceanTintDark: '#0B1829',
    oceanTintLight: '#CBE0EE',
    previewPalette: ['#451A03', '#B45309', '#D97706', '#A16207'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Chernozem / Mollisol (High Fertility)', color: '#5C3A21', shape: 'swatch' },
      { label: 'Alfisol / Luvisol (Temperate Arable)', color: '#9A6B3F', shape: 'swatch' },
      { label: 'Oxisol / Ferralsol (Tropical Laterite)', color: '#C25934', shape: 'swatch' },
      { label: 'Aridisol (Dry Sandy / Desert Soil)', color: '#D9B375', shape: 'swatch' },
      { label: 'Gelisol / Podzol (Boreal & Permafrost)', color: '#64748B', shape: 'swatch' },
    ],
  },
  {
    id: 'lulc',
    name: 'Land Use / Land Cover',
    shortName: 'Land Cover',
    category: 'scientific',
    tagline: 'Forests, cropland, wetlands, shrubland & urban areas',
    description:
      'Categorizes Earth’s surface cover into dense forest canopies, cultivated farmland, grassland savannas, coastal wetlands, barren deserts, snow/ice, and urban cores.',
    keyFeatures: ['7 LULC surface classes', 'Forest & cropland belts', 'Urban megaregion footprints'],
    accentHex: '#16A34A',
    oceanTintDark: '#071B2C',
    oceanTintLight: '#C5DFEE',
    previewPalette: ['#15803D', '#A3E635', '#D6B87A', '#F43F5E'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Dense Tropical & Boreal Forest', color: '#15803D', shape: 'swatch' },
      { label: 'Cropland & Intensive Agriculture', color: '#84CC16', shape: 'swatch' },
      { label: 'Savanna, Shrubland & Rangeland', color: '#CA8A04', shape: 'swatch' },
      { label: 'Wetlands, Deltas & Floodplains', color: '#06B6D4', shape: 'swatch' },
      { label: 'Barren Desert / Permanent Ice', color: '#D6C4A1', shape: 'swatch' },
      { label: 'Urban & Built-Up Megaregions', color: '#F43F5E', shape: 'circle' },
    ],
  },
  {
    id: 'hazard',
    name: 'Hazard / Risk Map',
    shortName: 'Hazard Risk',
    category: 'scientific',
    tagline: 'Earthquakes, floods, wildfires, cyclones & landslides',
    description:
      'Highlights multi-hazard exposure zones — the Pacific Ring of Fire seismic belt, tropical cyclone tracks, flood deltas, and wildfire corridors — layered with live alerts.',
    keyFeatures: ['Ring of Fire seismic belts', 'Cyclone & flood risk corridors', 'Live EONET / USGS alerts'],
    accentHex: '#DC2626',
    oceanTintDark: '#120C1C',
    oceanTintLight: '#DCE0EB',
    previewPalette: ['#DC2626', '#F97316', '#EAB308', '#38BDF8'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Seismic & Volcanic Belt (Ring of Fire)', color: '#DC2626', shape: 'line' },
      { label: 'Wildfire & Drought Exposure Zone', color: '#F97316', shape: 'swatch' },
      { label: 'Tropical Cyclone & Storm-Surge Basin', color: '#A855F7', shape: 'dashed' },
      { label: 'River Delta Flood & Landslide Risk', color: '#38BDF8', shape: 'circle' },
    ],
  },

  // ── 4. Historical & Conceptual Maps (3) ─────────────────────────────────────
  {
    id: 'historical',
    name: 'Historical Map',
    shortName: 'Historical',
    category: 'historical',
    tagline: 'Ancient empires, trade routes, voyages & battle sites',
    description:
      'Cartographic parchment atlas tracing historic spheres of influence, Silk Road & Trans-Saharan caravans, maritime exploration voyages, and pivotal historical sites.',
    keyFeatures: ['3 selectable historical eras', 'Ancient trade & voyage routes', 'Empire spheres & battle sites'],
    accentHex: '#B45309',
    oceanTintDark: '#1E1A14',
    oceanTintLight: '#DFD2B8',
    previewPalette: ['#D4B98C', '#9A3412', '#B45309', '#57534E'],
    legendKind: 'swatch-list',
    hasSubControls: 'historical',
    legendItems: [
      { label: 'Empire Sphere of Influence', color: '#B45309', shape: 'swatch' },
      { label: 'Overland Caravan / Silk Road', color: '#DC2626', shape: 'line' },
      { label: 'Historic Maritime Voyage / Spice Route', color: '#0284C7', shape: 'dashed' },
      { label: 'Historic City / Pivotal Site', color: '#F59E0B', shape: 'circle' },
    ],
  },
  {
    id: 'time-zone',
    name: 'Time Zone Map',
    shortName: 'Time Zones',
    category: 'historical',
    tagline: 'Standard UTC offset bands & live global local clocks',
    description:
      'Divides the world into 24 standard UTC offset meridian bands from UTC-12 to UTC+12 with the International Date Line and live local time readouts.',
    keyFeatures: ['24 UTC meridian bands', 'Live synchronized UTC clocks', 'Prime Meridian & Date Line'],
    accentHex: '#6366F1',
    oceanTintDark: '#0A1428',
    oceanTintLight: '#CFDFF0',
    previewPalette: ['#6366F1', '#38BDF8', '#14B8A6', '#F59E0B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Western Hemisphere (UTC-12 to UTC-1)', color: '#38BDF8', shape: 'swatch' },
      { label: 'Prime Meridian (UTC 0 · Greenwich)', color: '#F59E0B', shape: 'line' },
      { label: 'Eastern Hemisphere (UTC+1 to UTC+14)', color: '#818CF8', shape: 'swatch' },
      { label: 'International Date Line (±180°)', color: '#F43F5E', shape: 'dashed' },
    ],
  },
  {
    id: 'transit-schematic',
    name: 'Transit / Schematic Map',
    shortName: 'Schematic',
    category: 'historical',
    tagline: 'Clean octilinear hub-and-line network diagram',
    description:
      'Simplifies global geography into a Harry Beck-style octilinear schematic diagram of color-coded trunk lines and white-ringed interchange hubs.',
    keyFeatures: ['45°/90° octilinear trunk lines', 'Interchange hub stations', 'Clean topological abstraction'],
    accentHex: '#EC4899',
    oceanTintDark: '#0B0F1A',
    oceanTintLight: '#F1F5F9',
    previewPalette: ['#EF4444', '#3B82F6', '#10B981', '#F59E0B'],
    legendKind: 'swatch-list',
    legendItems: [
      { label: 'Trans-Eurasian Trunk Line', color: '#EF4444', shape: 'line' },
      { label: 'Transatlantic / Americas Line', color: '#3B82F6', shape: 'line' },
      { label: 'Pan-African North–South Line', color: '#10B981', shape: 'line' },
      { label: 'Indo-Pacific Ring Line', color: '#F59E0B', shape: 'line' },
      { label: 'Major Global Interchange Hub', color: '#FFFFFF', shape: 'circle' },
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
