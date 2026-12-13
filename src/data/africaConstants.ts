import type {
  AfricaSubregion,
  ChoroplethMetricKey,
  IndustrySectorId,
  SmallNationPin,
  WorldBankIndicatorCode,
} from '../types/atlas.ts';

/**
 * All 54 UN-recognized sovereign African states mapped to their canonical
 * 5-region African subregion classification (North, West, East, Central, Southern).
 */
export const SOVEREIGN_AFRICA_SUBREGIONS: Record<
  string,
  Exclude<AfricaSubregion, 'All'>
> = {
  // North Africa (6)
  DZA: 'North Africa',
  EGY: 'North Africa',
  LBY: 'North Africa',
  MAR: 'North Africa',
  SDN: 'North Africa',
  TUN: 'North Africa',

  // West Africa (16)
  BEN: 'West Africa',
  BFA: 'West Africa',
  CPV: 'West Africa',
  CIV: 'West Africa',
  GMB: 'West Africa',
  GHA: 'West Africa',
  GIN: 'West Africa',
  GNB: 'West Africa',
  LBR: 'West Africa',
  MLI: 'West Africa',
  MRT: 'West Africa',
  NER: 'West Africa',
  NGA: 'West Africa',
  SEN: 'West Africa',
  SLE: 'West Africa',
  TGO: 'West Africa',

  // Central Africa (9)
  AGO: 'Central Africa',
  CMR: 'Central Africa',
  CAF: 'Central Africa',
  TCD: 'Central Africa',
  COG: 'Central Africa',
  COD: 'Central Africa',
  GNQ: 'Central Africa',
  GAB: 'Central Africa',
  STP: 'Central Africa',

  // East Africa (18)
  BDI: 'East Africa',
  COM: 'East Africa',
  DJI: 'East Africa',
  ERI: 'East Africa',
  ETH: 'East Africa',
  KEN: 'East Africa',
  MDG: 'East Africa',
  MWI: 'East Africa',
  MUS: 'East Africa',
  MOZ: 'East Africa',
  RWA: 'East Africa',
  SYC: 'East Africa',
  SOM: 'East Africa',
  SSD: 'East Africa',
  TZA: 'East Africa',
  UGA: 'East Africa',
  ZMB: 'East Africa',
  ZWE: 'East Africa',

  // Southern Africa (5)
  BWA: 'Southern Africa',
  SWZ: 'Southern Africa',
  LSO: 'Southern Africa',
  NAM: 'Southern Africa',
  ZAF: 'Southern Africa',
};

export const AFRICA_SUBREGION_LIST: AfricaSubregion[] = [
  'All',
  'North Africa',
  'West Africa',
  'East Africa',
  'Central Africa',
  'Southern Africa',
];

/**
 * 12 small and island African nations given clickable glassmorphic pin/halo
 * indicators so they are effortless to hover and click at continental zoom.
 */
export const SMALL_AFRICAN_NATION_PINS: SmallNationPin[] = [
  { iso3: 'CPV', name: 'Cabo Verde', coordinates: [-23.605, 15.111], region: 'africa', isIsland: true },
  { iso3: 'STP', name: 'São Tomé & Príncipe', coordinates: [6.613, 0.186], region: 'africa', isIsland: true },
  { iso3: 'SYC', name: 'Seychelles', coordinates: [55.492, -4.679], region: 'africa', isIsland: true },
  { iso3: 'COM', name: 'Comoros', coordinates: [43.333, -11.645], region: 'africa', isIsland: true },
  { iso3: 'MUS', name: 'Mauritius', coordinates: [57.552, -20.348], region: 'africa', isIsland: true },
  { iso3: 'GMB', name: 'The Gambia', coordinates: [-15.31, 13.443], region: 'africa', isIsland: false },
  { iso3: 'DJI', name: 'Djibouti', coordinates: [42.59, 11.825], region: 'africa', isIsland: false },
  { iso3: 'SWZ', name: 'Eswatini', coordinates: [31.466, -26.522], region: 'africa', isIsland: false },
  { iso3: 'LSO', name: 'Lesotho', coordinates: [28.233, -29.61], region: 'africa', isIsland: false },
  { iso3: 'RWA', name: 'Rwanda', coordinates: [29.874, -1.94], region: 'africa', isIsland: false },
  { iso3: 'BDI', name: 'Burundi', coordinates: [29.919, -3.373], region: 'africa', isIsland: false },
  { iso3: 'GNQ', name: 'Equatorial Guinea', coordinates: [10.268, 1.651], region: 'africa', isIsland: false },
];

/**
 * Additional global island & micro-state nations rendered with smooth interactive
 * ocean beacons so small archipelagos are effortless to inspect in Global and regional views.
 */
export const EXTRA_GLOBAL_ISLAND_PINS: SmallNationPin[] = [
  // Indian Ocean & Asia-Pacific
  { iso3: 'MDV', name: 'Maldives', coordinates: [73.220, 3.203], region: 'asia', isIsland: true },
  { iso3: 'SGP', name: 'Singapore', coordinates: [103.820, 1.352], region: 'asia', isIsland: true },
  { iso3: 'BHR', name: 'Bahrain', coordinates: [50.558, 26.067], region: 'asia', isIsland: true },
  { iso3: 'BRN', name: 'Brunei', coordinates: [114.728, 4.535], region: 'asia', isIsland: true },
  // Mediterranean & Europe
  { iso3: 'MLT', name: 'Malta', coordinates: [14.375, 35.938], region: 'europe', isIsland: true },
  { iso3: 'CYP', name: 'Cyprus', coordinates: [33.429, 35.126], region: 'europe', isIsland: true },
  // Caribbean & North America
  { iso3: 'BHS', name: 'Bahamas', coordinates: [-77.396, 25.034], region: 'north-america', isIsland: true },
  { iso3: 'JAM', name: 'Jamaica', coordinates: [-77.298, 18.110], region: 'north-america', isIsland: true },
  { iso3: 'BRB', name: 'Barbados', coordinates: [-59.543, 13.194], region: 'north-america', isIsland: true },
  { iso3: 'TTO', name: 'Trinidad & Tobago', coordinates: [-61.223, 10.692], region: 'north-america', isIsland: true },
  { iso3: 'LCA', name: 'Saint Lucia', coordinates: [-60.979, 13.909], region: 'north-america', isIsland: true },
  { iso3: 'GRD', name: 'Grenada', coordinates: [-61.679, 12.117], region: 'north-america', isIsland: true },
  { iso3: 'ATG', name: 'Antigua & Barbuda', coordinates: [-61.796, 17.061], region: 'north-america', isIsland: true },
  // Pacific / Oceania
  { iso3: 'FJI', name: 'Fiji', coordinates: [178.065, -17.713], region: 'oceania', isIsland: true },
  { iso3: 'WSM', name: 'Samoa', coordinates: [-172.105, -13.759], region: 'oceania', isIsland: true },
  { iso3: 'TON', name: 'Tonga', coordinates: [-175.198, -21.179], region: 'oceania', isIsland: true },
  { iso3: 'VUT', name: 'Vanuatu', coordinates: [166.959, -15.377], region: 'oceania', isIsland: true },
  { iso3: 'PLW', name: 'Palau', coordinates: [134.583, 7.515], region: 'oceania', isIsland: true },
  { iso3: 'FSM', name: 'Micronesia', coordinates: [158.161, 6.887], region: 'oceania', isIsland: true },
  { iso3: 'KIR', name: 'Kiribati', coordinates: [-157.363, 1.872], region: 'oceania', isIsland: true },
];

export const GLOBAL_ISLAND_NATION_PINS: SmallNationPin[] = [
  ...SMALL_AFRICAN_NATION_PINS,
  ...EXTRA_GLOBAL_ISLAND_PINS,
];

/**
 * Returns the small & island nation markers matching the active continent focus.
 */
export function getSmallNationPinsForRegion(regionFocus: string): SmallNationPin[] {
  if (regionFocus === 'global') return GLOBAL_ISLAND_NATION_PINS;
  if (regionFocus === 'africa') return SMALL_AFRICAN_NATION_PINS;
  return GLOBAL_ISLAND_NATION_PINS.filter((pin) => pin.region === regionFocus);
}

/**
 * Computes C²-smooth 3D globe horizon attenuation (opacity + scale) for island markers
 * so pins glide and softly dissolve near the Earth's limb instead of abruptly popping on/off.
 */
export function computeIslandHorizonAttenuation(angularDistRad: number): {
  visible: boolean;
  opacity: number;
  scale: number;
} {
  const LIMB_MAX = Math.PI * 0.5 - 0.03; // ~88.3°
  const FADE_START = 1.12; // ~64.2°
  if (!Number.isFinite(angularDistRad) || angularDistRad >= LIMB_MAX) {
    return { visible: false, opacity: 0, scale: 0.62 };
  }
  if (angularDistRad <= FADE_START) {
    return { visible: true, opacity: 1, scale: 1 };
  }
  const u = Math.min(1, Math.max(0, (angularDistRad - FADE_START) / (LIMB_MAX - FADE_START)));
  // Quintic smootherstep for silky limb fade
  const s = u * u * u * (u * (u * 6 - 15) + 10);
  return {
    visible: true,
    opacity: Number((1 - s).toFixed(4)),
    scale: Number((1 - s * 0.34).toFixed(4)),
  };
}

export type ChoroplethCategory = 'Economy' | 'Demographics' | 'Digital & Energy' | 'Labor';

export interface ChoroplethMetricMeta {
  key: ChoroplethMetricKey;
  label: string;
  shortLabel: string;
  category: ChoroplethCategory;
  code: WorldBankIndicatorCode | 'AI.READINESS.IDX';
  unit: 'currency' | 'number' | 'percent' | 'index' | 'years';
  scaleType: 'log' | 'linear';
  sourceCredit: string;
  description: string;
}

export const CHOROPLETH_METRICS: ChoroplethMetricMeta[] = [
  {
    key: 'gdp',
    label: 'Nominal GDP (USD)',
    shortLabel: 'Nominal GDP',
    category: 'Economy',
    code: 'NY.GDP.MKTP.CD',
    unit: 'currency',
    scaleType: 'log',
    sourceCredit: 'World Bank / OECD',
    description: 'Total gross domestic product in current US dollars',
  },
  {
    key: 'gdpPerCapita',
    label: 'GDP per Capita',
    shortLabel: 'GDP / Capita',
    category: 'Economy',
    code: 'NY.GDP.PCAP.CD',
    unit: 'currency',
    scaleType: 'log',
    sourceCredit: 'World Bank / OECD',
    description: 'Gross domestic product divided by midyear population (current USD)',
  },
  {
    key: 'gdpGrowth',
    label: 'Annual GDP Growth (%)',
    shortLabel: 'GDP Growth',
    category: 'Economy',
    code: 'NY.GDP.MKTP.KD.ZG',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'World Bank / IMF',
    description: 'Annual percentage growth rate of real GDP at constant local prices',
  },
  {
    key: 'inflation',
    label: 'Inflation (CPI %)',
    shortLabel: 'Inflation',
    category: 'Economy',
    code: 'FP.CPI.TOTL.ZG',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'IMF / World Bank',
    description: 'Annual percentage change in consumer price index for household goods & services',
  },
  {
    key: 'population',
    label: 'Total Population',
    shortLabel: 'Population',
    category: 'Demographics',
    code: 'SP.POP.TOTL',
    unit: 'number',
    scaleType: 'log',
    sourceCredit: 'UN Pop. Div. / WB',
    description: 'Total midyear resident population count',
  },
  {
    key: 'lifeExpectancy',
    label: 'Life Expectancy (Years)',
    shortLabel: 'Life Exp.',
    category: 'Demographics',
    code: 'SP.DYN.LE00.IN',
    unit: 'years',
    scaleType: 'linear',
    sourceCredit: 'WHO / UN Pop. Div.',
    description: 'Average number of years a newborn is expected to live at current mortality rates',
  },
  {
    key: 'urbanPopulation',
    label: 'Urbanization Rate (%)',
    shortLabel: 'Urban %',
    category: 'Demographics',
    code: 'SP.URB.TOTL.IN.ZS',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'UN Urbanization / WB',
    description: 'Share of total national population residing in urban areas',
  },
  {
    key: 'youthShare',
    label: 'Youth Share (Ages 0–14 %)',
    shortLabel: 'Youth (0–14)',
    category: 'Demographics',
    code: 'SP.POP.0014.TO.ZS',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'UN Pop. Div. / WB',
    description: 'Percentage of total population between ages 0 and 14',
  },
  {
    key: 'aiReadiness',
    label: 'AI Adoption & Readiness',
    shortLabel: 'AI Readiness',
    category: 'Digital & Energy',
    code: 'AI.READINESS.IDX',
    unit: 'index',
    scaleType: 'linear',
    sourceCredit: 'Oxford Insights / ITU',
    description: 'National AI Readiness & Adoption Index (0–100, Oxford Insights / ITU benchmark)',
  },
  {
    key: 'internetUsers',
    label: 'Internet Adoption (%)',
    shortLabel: 'Internet %',
    category: 'Digital & Energy',
    code: 'IT.NET.USER.ZS',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'ITU / World Bank',
    description: 'Percentage of individuals using the internet across fixed and mobile networks',
  },
  {
    key: 'renewableEnergy',
    label: 'Renewable Energy (%)',
    shortLabel: 'Renewables',
    category: 'Digital & Energy',
    code: 'EG.FEC.RNEW.ZS',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'IEA / IRENA / WB',
    description: 'Share of renewable energy in total final energy consumption',
  },
  {
    key: 'unemployment',
    label: 'Unemployment Rate (%)',
    shortLabel: 'Unemployment',
    category: 'Labor',
    code: 'SL.UEM.TOTL.ZS',
    unit: 'percent',
    scaleType: 'linear',
    sourceCredit: 'ILO (ILOSTAT) / WB',
    description: 'Share of the labor force without work but available for employment (ILO estimate)',
  },
];

export interface IndicatorDefinition {
  code: WorldBankIndicatorCode;
  label: string;
  category:
    | 'Economy'
    | 'Fiscal & Trade'
    | 'Industry'
    | 'Trade & Infra'
    | 'Health & Education'
    | 'Climate'
    | 'Demographics'
    | 'Employment';
  unit: 'currency' | 'number' | 'percent' | 'years' | 'index' | 'tonnes';
}

export const ALL_WORLD_BANK_INDICATORS: IndicatorDefinition[] = [
  // Economy
  { code: 'NY.GDP.MKTP.CD', label: 'Nominal GDP (Current USD)', category: 'Economy', unit: 'currency' },
  { code: 'NY.GDP.PCAP.CD', label: 'GDP per Capita (Current USD)', category: 'Economy', unit: 'currency' },
  { code: 'NY.GDP.MKTP.KD.ZG', label: 'Annual GDP Growth (%)', category: 'Economy', unit: 'percent' },

  // Macro Fiscal, Trade & Investment
  { code: 'FP.CPI.TOTL.ZG', label: 'Consumer Price Inflation (Annual %)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'NE.EXP.GNFS.ZS', label: 'Exports of Goods & Services (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'NE.IMP.GNFS.ZS', label: 'Imports of Goods & Services (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'BX.KLT.DINV.WD.GD.ZS', label: 'Foreign Direct Investment Net Inflows (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'NE.GDI.FTOT.ZS', label: 'Gross Fixed Capital Formation (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'GC.TAX.TOTL.GD.ZS', label: 'Tax Revenue (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'GC.DOD.TOTL.GD.ZS', label: 'Central Government Debt (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'MS.MIL.XPND.GD.ZS', label: 'Military Expenditure (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'NY.GDP.TOTL.RT.ZS', label: 'Total Natural Resources Rents (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },
  { code: 'NY.GDP.MINR.RT.ZS', label: 'Mineral Rents (% of GDP)', category: 'Fiscal & Trade', unit: 'percent' },

  // Industry & Sector Performance (% of GDP & YoY Real Growth)
  { code: 'NV.AGR.TOTL.ZS', label: 'Agriculture, Forestry & Fishing (% of GDP)', category: 'Industry', unit: 'percent' },
  { code: 'NV.IND.TOTL.ZS', label: 'Industry & Construction (% of GDP)', category: 'Industry', unit: 'percent' },
  { code: 'NV.SRV.TOTL.ZS', label: 'Services (% of GDP)', category: 'Industry', unit: 'percent' },
  { code: 'NV.IND.MANF.ZS', label: 'Manufacturing Value Added (% of GDP)', category: 'Industry', unit: 'percent' },
  { code: 'NV.IND.MANF.CD', label: 'Manufacturing Value Added (Current USD)', category: 'Industry', unit: 'currency' },
  { code: 'NV.IND.MANF.KD.ZG', label: 'Manufacturing Annual Growth (%)', category: 'Industry', unit: 'percent' },
  { code: 'NV.AGR.TOTL.KD.ZG', label: 'Agriculture Annual Growth (%)', category: 'Industry', unit: 'percent' },
  { code: 'NV.IND.TOTL.KD.ZG', label: 'Industry & Construction Annual Growth (%)', category: 'Industry', unit: 'percent' },
  { code: 'NV.SRV.TOTL.KD.ZG', label: 'Services Annual Growth (%)', category: 'Industry', unit: 'percent' },

  // Trade Composition, Energy & Industrial Readiness
  { code: 'TX.VAL.MRCH.CD.WT', label: 'Merchandise Exports (Current USD)', category: 'Trade & Infra', unit: 'currency' },
  { code: 'BX.GSR.NFSV.CD', label: 'Commercial Service Exports (Current USD)', category: 'Trade & Infra', unit: 'currency' },
  { code: 'TX.VAL.TECH.CD', label: 'High-Technology Exports (Current USD)', category: 'Trade & Infra', unit: 'currency' },
  { code: 'BX.GSR.CCIS.CD', label: 'ICT Service Exports (Current USD)', category: 'Trade & Infra', unit: 'currency' },
  { code: 'ST.INT.RCPT.CD', label: 'International Tourism Receipts (Current USD)', category: 'Trade & Infra', unit: 'currency' },
  { code: 'TX.VAL.MANF.ZS.UN', label: 'Manufactures Exports (% of Merchandise)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'TX.VAL.TECH.MF.ZS', label: 'High-Technology Exports (% of Mfg Exports)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'TX.VAL.FUEL.ZS.UN', label: 'Fuel Exports (% of Merchandise)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'TX.VAL.MMTL.ZS.UN', label: 'Ores & Metals Exports (% of Merchandise)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'TX.VAL.FOOD.ZS.UN', label: 'Food Exports (% of Merchandise)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'EG.ELC.ACCS.ZS', label: 'Access to Electricity (% of Population)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'EG.FEC.RNEW.ZS', label: 'Renewable Energy Share (% of Final Energy)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'IT.NET.USER.ZS', label: 'Internet Adoption (% of Population)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'IT.CEL.SETS.P2', label: 'Mobile Cellular Subscriptions (per 100 People)', category: 'Trade & Infra', unit: 'number' },
  { code: 'BX.GSR.CCIS.ZS', label: 'ICT Service Exports (% of Service Exports)', category: 'Trade & Infra', unit: 'percent' },
  { code: 'BX.GSR.TRAN.ZS', label: 'Transport Services (% of Service Exports)', category: 'Trade & Infra', unit: 'percent' },

  // Health, Education, Equality & Human Well-Being
  { code: 'SH.XPD.CHEX.GD.ZS', label: 'Current Health Expenditure (% of GDP)', category: 'Health & Education', unit: 'percent' },
  { code: 'SE.XPD.TOTL.GD.ZS', label: 'Government Education Expenditure (% of GDP)', category: 'Health & Education', unit: 'percent' },
  { code: 'SE.ADT.LITR.ZS', label: 'Adult Literacy Rate (% Ages 15+)', category: 'Health & Education', unit: 'percent' },
  { code: 'SP.DYN.TFRT.IN', label: 'Fertility Rate (Births per Woman)', category: 'Health & Education', unit: 'number' },
  { code: 'SI.POV.GINI', label: 'Gini Income Inequality Index (0–100)', category: 'Health & Education', unit: 'index' },
  { code: 'SH.H2O.BASW.ZS', label: 'Basic Drinking Water Access (% of Population)', category: 'Health & Education', unit: 'percent' },
  { code: 'SH.STA.BASS.ZS', label: 'Basic Sanitation Services (% of Population)', category: 'Health & Education', unit: 'percent' },
  { code: 'SP.DYN.IMRT.IN', label: 'Infant Mortality Rate (per 1,000 Live Births)', category: 'Health & Education', unit: 'number' },
  { code: 'SG.GEN.PARL.ZS', label: 'Women in National Parliament (%)', category: 'Health & Education', unit: 'percent' },
  { code: 'SM.POP.NETM', label: 'Net Migration (Annual Population Flow)', category: 'Health & Education', unit: 'number' },
  { code: 'SN.ITK.DEFC.ZS', label: 'Prevalence of Undernourishment (% of Population)', category: 'Health & Education', unit: 'percent' },

  // Climate & Land Use
  { code: 'EN.GHG.CO2.PC.CE.AR5', label: 'CO₂ Emissions per Capita (t CO₂e)', category: 'Climate', unit: 'tonnes' },
  { code: 'AG.LND.FRST.ZS', label: 'Forest Area (% of Land Area)', category: 'Climate', unit: 'percent' },
  { code: 'AG.LND.ARBL.ZS', label: 'Arable Land (% of Land Area)', category: 'Climate', unit: 'percent' },

  // Demographics
  { code: 'SP.POP.TOTL', label: 'Total Population', category: 'Demographics', unit: 'number' },
  { code: 'SP.POP.GROW', label: 'Annual Population Growth (%)', category: 'Demographics', unit: 'percent' },
  { code: 'SP.POP.0014.TO.ZS', label: 'Population Ages 0–14 (%)', category: 'Demographics', unit: 'percent' },
  { code: 'SP.POP.1564.TO.ZS', label: 'Population Ages 15–64 (%)', category: 'Demographics', unit: 'percent' },
  { code: 'SP.POP.65UP.TO.ZS', label: 'Population Ages 65+ (%)', category: 'Demographics', unit: 'percent' },
  { code: 'SP.POP.TOTL.FE.ZS', label: 'Female Population (%)', category: 'Demographics', unit: 'percent' },
  { code: 'SP.URB.TOTL.IN.ZS', label: 'Urban Population (%)', category: 'Demographics', unit: 'percent' },
  { code: 'SP.DYN.LE00.IN', label: 'Life Expectancy at Birth (Years)', category: 'Demographics', unit: 'years' },

  // Employment & Labor
  { code: 'SL.UEM.TOTL.ZS', label: 'Total Unemployment Rate (%)', category: 'Employment', unit: 'percent' },
  { code: 'SL.UEM.1524.ZS', label: 'Youth Unemployment Ages 15–24 (%)', category: 'Employment', unit: 'percent' },
  { code: 'SL.TLF.CACT.ZS', label: 'Labor Force Participation Rate (%)', category: 'Employment', unit: 'percent' },
  { code: 'SL.TLF.TOTL.IN', label: 'Total Labor Force (Workers)', category: 'Employment', unit: 'number' },
  { code: 'SL.AGR.EMPL.ZS', label: 'Employment in Agriculture (% of Total)', category: 'Employment', unit: 'percent' },
  { code: 'SL.IND.EMPL.ZS', label: 'Employment in Industry (% of Total)', category: 'Employment', unit: 'percent' },
  { code: 'SL.SRV.EMPL.ZS', label: 'Employment in Services (% of Total)', category: 'Employment', unit: 'percent' },
];

export interface IndustrySectorMeta {
  id: IndustrySectorId;
  label: string;
  shortLabel: string;
  scopeSummary: string;
}

export const INDUSTRY_SECTOR_CATALOG: IndustrySectorMeta[] = [
  {
    id: 'all',
    label: 'All Major Sectors',
    shortLabel: 'All Sectors',
    scopeSummary:
      'Cross-sector performance across technology, healthcare, manufacturing, finance, EVs, automotive/ICE, energy, agriculture, and services.',
  },
  {
    id: 'tech',
    label: 'Technology, AI & Telecoms',
    shortLabel: 'Technology',
    scopeSummary:
      'Software, AI adoption, mobile money, 4G/5G connectivity, cloud/data centers, and digital developer ecosystems.',
  },
  {
    id: 'healthcare',
    label: 'Healthcare & Life Sciences',
    shortLabel: 'Healthcare',
    scopeSummary:
      'Public/private hospital networks, clinicians & nurses, pharmaceuticals, health tech, and national medical expenditure.',
  },
  {
    id: 'manufacturing',
    label: 'Manufacturing & Industrialization',
    shortLabel: 'Manufacturing',
    scopeSummary:
      'Factory output growth, industrial parks/SEZs, heavy industry, textiles, pharmaceuticals, and export competitiveness.',
  },
  {
    id: 'finance',
    label: 'Finance, Banking & Insurance',
    shortLabel: 'Finance',
    scopeSummary:
      'Commercial banks, capital markets, central bank policy, microfinance, insurance penetration, and fintech rails.',
  },
  {
    id: 'agriculture',
    label: 'Agriculture & Agribusiness',
    shortLabel: 'Agriculture',
    scopeSummary:
      'Crop & livestock output, export commodities, climate resilience, and domestic agro-processing value chains.',
  },
  {
    id: 'energy',
    label: 'Energy & Renewables',
    shortLabel: 'Energy',
    scopeSummary:
      'Power grids, utility-scale solar/wind/hydro/geothermal, LNG & hydrocarbons, and energy access buildout.',
  },
  {
    id: 'mining',
    label: 'Mining & Critical Minerals',
    shortLabel: 'Mining',
    scopeSummary:
      'Lithium, cobalt, copper, platinum, gold, bauxite, iron ore, rare earths, smelting, and domestic beneficiation.',
  },
  {
    id: 'ev',
    label: 'Electric Vehicles & Clean Mobility',
    shortLabel: 'Electric Vehicles',
    scopeSummary:
      'EV adoption, e-bus/e-moto assembly, battery & charging buildout, tariff incentives, and grid readiness.',
  },
  {
    id: 'ice',
    label: 'Internal Combustion & Automotive',
    shortLabel: 'Automotive / ICE',
    scopeSummary:
      'ICE vehicle sales & imports, CKD/SKD assembly plants, OEM footprint, fuel standards, and transition pressures.',
  },
  {
    id: 'tourism',
    label: 'Tourism, Hospitality & Aviation',
    shortLabel: 'Tourism',
    scopeSummary:
      'International arrivals, national carriers & air hubs, eco-tourism, UNESCO heritage sites, and hospitality revenue.',
  },
  {
    id: 'education',
    label: 'Education, Research & EdTech',
    shortLabel: 'Education',
    scopeSummary:
      'Higher education & STEM pipelines, vocational TVET systems, public education spend, R&D labs, and digital learning.',
  },
  {
    id: 'construction',
    label: 'Real Estate & Infrastructure',
    shortLabel: 'Infrastructure',
    scopeSummary:
      'Urban housing, highways, deepwater ports, rail networks, cement & steel output, and smart-city mega-projects.',
  },
  {
    id: 'creative',
    label: 'Creative Economy, Media & Sports',
    shortLabel: 'Creative & Media',
    scopeSummary:
      'Film, music & streaming exports, gaming & creator ecosystems, publishing, fashion, and commercial sports.',
  },
  {
    id: 'aerospace',
    label: 'Aerospace, SpaceTech & Defense',
    shortLabel: 'Aerospace',
    scopeSummary:
      'Earth-observation satellites, space agencies, autonomous drone cargo logistics, aviation MRO, and defense industry.',
  },
  {
    id: 'services',
    label: 'Services, Trade & Logistics',
    shortLabel: 'Trade & Logistics',
    scopeSummary:
      'Ports, maritime & rail corridors, wholesale/retail trade, and BPO/ICT service exports.',
  },
];

export const OVERVIEW_BATCH_CODES: WorldBankIndicatorCode[] = [
  'NY.GDP.MKTP.CD',
  'SP.POP.TOTL',
  'NY.GDP.PCAP.CD',
  'NY.GDP.MKTP.KD.ZG',
  'FP.CPI.TOTL.ZG',
  'SL.UEM.TOTL.ZS',
  'SL.UEM.1524.ZS',
  'SL.TLF.CACT.ZS',
  'SP.POP.0014.TO.ZS',
  'IT.NET.USER.ZS',
  'EG.FEC.RNEW.ZS',
  'SP.DYN.LE00.IN',
  'SP.URB.TOTL.IN.ZS',
];

/**
 * World Bank global batch codes powering cross-country Industry Sales, Export Value,
 * Value-Added Output, Industrialization Depth, Capital Formation, and Labor Productivity.
 */
export const INDUSTRY_BATCH_CODES: WorldBankIndicatorCode[] = [
  'NY.GDP.MKTP.CD',
  'NY.GDP.PCAP.CD',
  'NY.GDP.MKTP.KD.ZG',
  'NV.IND.MANF.CD',
  'NV.IND.MANF.ZS',
  'NV.IND.MANF.KD.ZG',
  'NV.IND.TOTL.ZS',
  'NV.IND.TOTL.KD.ZG',
  'NV.AGR.TOTL.ZS',
  'NV.AGR.TOTL.KD.ZG',
  'NV.SRV.TOTL.ZS',
  'NV.SRV.TOTL.KD.ZG',
  'TX.VAL.MRCH.CD.WT',
  'BX.GSR.NFSV.CD',
  'TX.VAL.MANF.ZS.UN',
  'TX.VAL.TECH.CD',
  'TX.VAL.TECH.MF.ZS',
  'TX.VAL.FUEL.ZS.UN',
  'TX.VAL.MMTL.ZS.UN',
  'TX.VAL.FOOD.ZS.UN',
  'BX.GSR.CCIS.CD',
  'BX.GSR.CCIS.ZS',
  'BX.GSR.TRAN.ZS',
  'ST.INT.RCPT.CD',
  'NE.EXP.GNFS.ZS',
  'NE.IMP.GNFS.ZS',
  'BX.KLT.DINV.WD.GD.ZS',
  'NE.GDI.FTOT.ZS',
  'NY.GDP.TOTL.RT.ZS',
  'NY.GDP.MINR.RT.ZS',
  'SH.XPD.CHEX.GD.ZS',
  'SE.XPD.TOTL.GD.ZS',
  'MS.MIL.XPND.GD.ZS',
  'EG.ELC.ACCS.ZS',
  'EG.FEC.RNEW.ZS',
  'IT.NET.USER.ZS',
  'SL.TLF.TOTL.IN',
  'SL.UEM.TOTL.ZS',
  'SL.IND.EMPL.ZS',
  'SL.AGR.EMPL.ZS',
  'SL.SRV.EMPL.ZS',
];

/**
 * Refined emerald -> cyan -> amber choropleth ramp for dark editorial ocean canvas.
 */
export const CHOROPLETH_PALETTE = [
  '#064E3B', // Deep emerald
  '#0F766E', // Rich teal
  '#0891B2', // Oceanic cyan
  '#38BDF8', // Crisp sky cyan
  '#F59E0B', // Editorial amber
  '#FBBF24', // Luminous gold
];

export const NO_DATA_FILL = '#1A2333';
export const MUTED_WORLD_FILL = '#101724';
export const MUTED_WORLD_STROKE = '#1E293B';
export const AFRICA_STROKE = '#0B111E';
