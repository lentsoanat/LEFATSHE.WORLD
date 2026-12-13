import type { CountryMetadata } from '../types/atlas';

export interface LandingCountryEntry {
  iso3: string;
  iso2?: string;
  name: string;
  officialName?: string;
  capital?: string;
  region: string;
  subregion?: string;
  lonLat: [number, number];
  aliases: string[];
  keywords: string[];
}

export interface LandingCountrySearchResult {
  entry: LandingCountryEntry;
  score: number;
  matchReason: string | null;
  isFuzzy: boolean;
}

export interface KeywordAssistantItem {
  label: string;
  query: string;
  hint: string;
}

export interface KeywordAssistanceState {
  inlineCompletion: string | null;
  suggestedKeywords: KeywordAssistantItem[];
  activeKeywordHint: string | null;
}

interface AliasKeywordAugmentation {
  aliases?: string[];
  keywords?: string[];
  capital?: string;
  lonLat?: [number, number];
}

const COUNTRY_AUGMENTATIONS: Record<string, AliasKeywordAugmentation> = {
  ZAF: {
    aliases: ['SA', 'RSA', 'Mzansi', 'Johannesburg', 'Joburg', 'Cape Town', 'Pretoria', 'Durban'],
    keywords: ['SADC', 'BRICS', 'G20', 'AfCFTA', 'Southern Africa', 'mining', 'safari', 'finance'],
  },
  BWA: {
    aliases: ['Bots', 'Gaborone', 'Okavango', 'Kalahari'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'diamonds', 'safari', 'wildlife'],
  },
  NAM: {
    aliases: ['Windhoek', 'Namib'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'desert', 'safari', 'mining'],
  },
  ZWE: {
    aliases: ['Zim', 'Harare', 'Bulawayo', 'Victoria Falls'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'mining', 'safari'],
  },
  LSO: {
    aliases: ['Maseru'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'highlands', 'landlocked'],
  },
  SWZ: {
    aliases: ['Swaziland', 'Mbabane', 'Manzini'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'kingdom'],
  },
  ZMB: {
    aliases: ['Lusaka', 'Livingstone', 'Victoria Falls'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'copper', 'mining'],
  },
  MWI: {
    aliases: ['Lilongwe', 'Blantyre'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'East Africa', 'lake'],
  },
  MOZ: {
    aliases: ['Maputo'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'coast', 'energy'],
  },
  AGO: {
    aliases: ['Luanda'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'Central Africa', 'oil', 'OPEC'],
  },
  MDG: {
    aliases: ['Antananarivo'],
    keywords: ['SADC', 'AfCFTA', 'Southern Africa', 'island', 'biodiversity'],
  },
  MUS: {
    aliases: ['Port Louis'],
    keywords: ['SADC', 'AfCFTA', 'East Africa', 'island', 'finance'],
  },
  SYC: {
    aliases: ['Victoria'],
    keywords: ['SADC', 'AfCFTA', 'East Africa', 'island'],
  },
  NGA: {
    aliases: ['Naija', 'Lagos', 'Abuja'],
    keywords: ['ECOWAS', 'AfCFTA', 'West Africa', 'oil', 'OPEC', 'fintech', 'tech'],
  },
  GHA: {
    aliases: ['Accra', 'Kumasi'],
    keywords: ['ECOWAS', 'AfCFTA', 'West Africa', 'gold', 'cocoa'],
  },
  SEN: {
    aliases: ['Dakar'],
    keywords: ['ECOWAS', 'AfCFTA', 'West Africa', 'Sahel', 'coast'],
  },
  CIV: {
    aliases: ['Ivory Coast', "Cote d'Ivoire", 'Abidjan', 'Yamoussoukro'],
    keywords: ['ECOWAS', 'AfCFTA', 'West Africa', 'cocoa'],
  },
  CPV: {
    aliases: ['Cape Verde', 'Praia'],
    keywords: ['ECOWAS', 'AfCFTA', 'West Africa', 'island'],
  },
  KEN: {
    aliases: ['Nairobi', 'Mombasa'],
    keywords: ['EAC', 'AfCFTA', 'East Africa', 'safari', 'fintech', 'tech'],
  },
  TZA: {
    aliases: ['Dodoma', 'Dar es Salaam', 'Zanzibar', 'Serengeti'],
    keywords: ['EAC', 'SADC', 'AfCFTA', 'East Africa', 'safari'],
  },
  UGA: {
    aliases: ['Kampala'],
    keywords: ['EAC', 'AfCFTA', 'East Africa', 'lake'],
  },
  RWA: {
    aliases: ['Kigali'],
    keywords: ['EAC', 'AfCFTA', 'East Africa', 'tech', 'innovation'],
  },
  ETH: {
    aliases: ['Addis Ababa', 'Addis'],
    keywords: ['BRICS', 'AfCFTA', 'East Africa', 'Horn of Africa', 'coffee'],
  },
  SOM: {
    aliases: ['Mogadishu'],
    keywords: ['EAC', 'East Africa', 'Horn of Africa'],
  },
  COD: {
    aliases: ['DRC', 'DR Congo', 'Congo-Kinshasa', 'Kinshasa'],
    keywords: ['SADC', 'EAC', 'AfCFTA', 'Central Africa', 'mining', 'cobalt', 'rainforest'],
  },
  COG: {
    aliases: ['Congo-Brazzaville', 'Brazzaville'],
    keywords: ['AfCFTA', 'Central Africa', 'oil', 'OPEC'],
  },
  CMR: {
    aliases: ['Yaounde', 'Douala'],
    keywords: ['AfCFTA', 'Central Africa'],
  },
  GAB: {
    aliases: ['Libreville'],
    keywords: ['AfCFTA', 'Central Africa', 'oil', 'OPEC', 'rainforest'],
  },
  EGY: {
    aliases: ['Cairo', 'Alexandria', 'Suez'],
    keywords: ['BRICS', 'AfCFTA', 'North Africa', 'Middle East', 'MENA'],
  },
  MAR: {
    aliases: ['Rabat', 'Casablanca', 'Marrakech'],
    keywords: ['AfCFTA', 'North Africa', 'Maghreb', 'MENA'],
  },
  DZA: {
    aliases: ['Algiers'],
    keywords: ['AfCFTA', 'North Africa', 'Maghreb', 'oil', 'OPEC', 'MENA'],
  },
  TUN: {
    aliases: ['Tunis'],
    keywords: ['AfCFTA', 'North Africa', 'Maghreb', 'MENA'],
  },
  LBY: {
    aliases: ['Tripoli'],
    keywords: ['AfCFTA', 'North Africa', 'Maghreb', 'oil', 'OPEC'],
  },
  SDN: {
    aliases: ['Khartoum'],
    keywords: ['North Africa', 'East Africa'],
  },
  USA: {
    aliases: ['US', 'U.S.', 'America', 'United States of America', 'Washington', 'New York', 'California', 'Silicon Valley'],
    keywords: ['G7', 'G20', 'NATO', 'North America', 'Americas', 'tech', 'finance'],
  },
  CAN: {
    aliases: ['Ottawa', 'Toronto', 'Vancouver', 'Montreal'],
    keywords: ['G7', 'G20', 'NATO', 'North America', 'Americas', 'energy'],
  },
  MEX: {
    aliases: ['Mexico City', 'CDMX'],
    keywords: ['G20', 'North America', 'Latin America', 'Americas'],
  },
  BRA: {
    aliases: ['Brasilia', 'Rio', 'Rio de Janeiro', 'Sao Paulo', 'Amazon'],
    keywords: ['BRICS', 'G20', 'South America', 'Latin America', 'Americas', 'rainforest'],
  },
  ARG: {
    aliases: ['Buenos Aires', 'Patagonia'],
    keywords: ['G20', 'South America', 'Latin America', 'Americas'],
  },
  COL: {
    aliases: ['Bogota', 'Medellin'],
    keywords: ['South America', 'Latin America', 'Americas', 'coffee'],
  },
  CHL: {
    aliases: ['Santiago'],
    keywords: ['South America', 'Latin America', 'Americas', 'copper', 'mining'],
  },
  PER: {
    aliases: ['Lima', 'Cusco'],
    keywords: ['South America', 'Latin America', 'Americas', 'mining'],
  },
  GBR: {
    aliases: ['UK', 'U.K.', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales', 'London'],
    keywords: ['G7', 'G20', 'NATO', 'Europe', 'island', 'finance'],
  },
  FRA: {
    aliases: ['Paris', 'Lyon'],
    keywords: ['EU', 'G7', 'G20', 'NATO', 'Europe', 'Western Europe'],
  },
  DEU: {
    aliases: ['Deutschland', 'Berlin', 'Munich', 'Frankfurt'],
    keywords: ['EU', 'G7', 'G20', 'NATO', 'Europe', 'Western Europe', 'manufacturing'],
  },
  ITA: {
    aliases: ['Rome', 'Milan', 'Venice'],
    keywords: ['EU', 'G7', 'G20', 'NATO', 'Europe', 'Southern Europe'],
  },
  ESP: {
    aliases: ['Madrid', 'Barcelona'],
    keywords: ['EU', 'NATO', 'Europe', 'Southern Europe'],
  },
  PRT: {
    aliases: ['Lisbon', 'Porto'],
    keywords: ['EU', 'NATO', 'Europe', 'Southern Europe'],
  },
  NLD: {
    aliases: ['Holland', 'Amsterdam', 'Rotterdam'],
    keywords: ['EU', 'NATO', 'Europe', 'Western Europe', 'trade'],
  },
  CHE: {
    aliases: ['Bern', 'Zurich', 'Geneva'],
    keywords: ['Europe', 'Western Europe', 'finance', 'Alps'],
  },
  SWE: {
    aliases: ['Stockholm'],
    keywords: ['EU', 'Nordic', 'Scandinavia', 'Europe', 'Northern Europe', 'tech'],
  },
  NOR: {
    aliases: ['Oslo'],
    keywords: ['Nordic', 'Scandinavia', 'NATO', 'Europe', 'Northern Europe', 'energy'],
  },
  DNK: {
    aliases: ['Copenhagen'],
    keywords: ['EU', 'Nordic', 'Scandinavia', 'NATO', 'Europe', 'Northern Europe'],
  },
  FIN: {
    aliases: ['Helsinki'],
    keywords: ['EU', 'Nordic', 'NATO', 'Europe', 'Northern Europe', 'tech'],
  },
  ISL: {
    aliases: ['Reykjavik'],
    keywords: ['Nordic', 'NATO', 'Europe', 'Northern Europe', 'island', 'geothermal'],
  },
  POL: {
    aliases: ['Warsaw', 'Krakow'],
    keywords: ['EU', 'NATO', 'Europe', 'Eastern Europe'],
  },
  CZE: {
    aliases: ['Czech Republic', 'Czechia', 'Prague'],
    keywords: ['EU', 'NATO', 'Europe', 'Central Europe'],
  },
  GRC: {
    aliases: ['Athens'],
    keywords: ['EU', 'NATO', 'Europe', 'Southern Europe', 'Mediterranean'],
  },
  UKR: {
    aliases: ['Kyiv', 'Kiev'],
    keywords: ['Europe', 'Eastern Europe'],
  },
  RUS: {
    aliases: ['Moscow', 'Saint Petersburg'],
    keywords: ['BRICS', 'G20', 'Europe', 'Asia', 'Eurasia', 'energy'],
  },
  TUR: {
    aliases: ['Turkiye', 'Turkey', 'Ankara', 'Istanbul'],
    keywords: ['G20', 'NATO', 'Middle East', 'Europe', 'Asia', 'Eurasia'],
  },
  SAU: {
    aliases: ['KSA', 'Riyadh', 'Jeddah'],
    keywords: ['G20', 'OPEC', 'Middle East', 'MENA', 'oil', 'energy'],
  },
  ARE: {
    aliases: ['UAE', 'Dubai', 'Abu Dhabi'],
    keywords: ['BRICS', 'OPEC', 'Middle East', 'MENA', 'oil', 'finance', 'trade'],
  },
  QAT: {
    aliases: ['Doha'],
    keywords: ['Middle East', 'MENA', 'energy', 'LNG'],
  },
  ISR: {
    aliases: ['Jerusalem', 'Tel Aviv'],
    keywords: ['Middle East', 'MENA', 'tech'],
  },
  IRN: {
    aliases: ['Persia', 'Tehran'],
    keywords: ['BRICS', 'OPEC', 'Middle East', 'MENA', 'oil'],
  },
  IND: {
    aliases: ['Bharat', 'New Delhi', 'Delhi', 'Mumbai', 'Bengaluru', 'Bangalore'],
    keywords: ['BRICS', 'G20', 'Asia', 'South Asia', 'tech', 'fintech'],
  },
  CHN: {
    aliases: ['PRC', 'Beijing', 'Shanghai', 'Shenzhen', 'Hong Kong'],
    keywords: ['BRICS', 'G20', 'Asia', 'East Asia', 'manufacturing', 'tech', 'trade'],
  },
  JPN: {
    aliases: ['Nippon', 'Tokyo', 'Osaka', 'Kyoto'],
    keywords: ['G7', 'G20', 'Asia', 'East Asia', 'island', 'tech', 'manufacturing'],
  },
  KOR: {
    aliases: ['ROK', 'Korea', 'South Korea', 'Seoul', 'Busan'],
    keywords: ['G20', 'Asia', 'East Asia', 'tech', 'semiconductors'],
  },
  SGP: {
    aliases: ['SG', 'Singapore City'],
    keywords: ['ASEAN', 'Asia', 'Southeast Asia', 'island', 'finance', 'trade', 'tech'],
  },
  IDN: {
    aliases: ['Jakarta', 'Bali'],
    keywords: ['G20', 'ASEAN', 'BRICS', 'Asia', 'Southeast Asia', 'island'],
  },
  THA: {
    aliases: ['Bangkok'],
    keywords: ['ASEAN', 'Asia', 'Southeast Asia', 'tourism'],
  },
  VNM: {
    aliases: ['Hanoi', 'Ho Chi Minh City', 'Saigon'],
    keywords: ['ASEAN', 'Asia', 'Southeast Asia', 'manufacturing'],
  },
  MYS: {
    aliases: ['Kuala Lumpur', 'KL'],
    keywords: ['ASEAN', 'Asia', 'Southeast Asia', 'semiconductors'],
  },
  PHL: {
    aliases: ['Manila'],
    keywords: ['ASEAN', 'Asia', 'Southeast Asia', 'island'],
  },
  PAK: {
    aliases: ['Islamabad', 'Karachi', 'Lahore'],
    keywords: ['Asia', 'South Asia'],
  },
  BGD: {
    aliases: ['Dhaka'],
    keywords: ['Asia', 'South Asia'],
  },
  AUS: {
    aliases: ['Oz', 'Canberra', 'Sydney', 'Melbourne'],
    keywords: ['G20', 'Oceania', 'island', 'mining'],
  },
  NZL: {
    aliases: ['NZ', 'Aotearoa', 'Wellington', 'Auckland'],
    keywords: ['Oceania', 'island'],
  },
};

const RAW_CURATED_COUNTRIES: Array<{
  iso3: string;
  iso2: string;
  name: string;
  capital: string;
  region: string;
  subregion: string;
  lonLat: [number, number];
}> = [
  // Southern Africa
  { iso3: 'ZAF', iso2: 'ZA', name: 'South Africa', capital: 'Pretoria', region: 'Africa', subregion: 'Southern Africa', lonLat: [24.0, -29.0] },
  { iso3: 'BWA', iso2: 'BW', name: 'Botswana', capital: 'Gaborone', region: 'Africa', subregion: 'Southern Africa', lonLat: [24.0, -22.0] },
  { iso3: 'NAM', iso2: 'NA', name: 'Namibia', capital: 'Windhoek', region: 'Africa', subregion: 'Southern Africa', lonLat: [17.0, -22.0] },
  { iso3: 'ZWE', iso2: 'ZW', name: 'Zimbabwe', capital: 'Harare', region: 'Africa', subregion: 'Southern Africa', lonLat: [29.8, -19.0] },
  { iso3: 'LSO', iso2: 'LS', name: 'Lesotho', capital: 'Maseru', region: 'Africa', subregion: 'Southern Africa', lonLat: [28.2, -29.6] },
  { iso3: 'SWZ', iso2: 'SZ', name: 'Eswatini', capital: 'Mbabane', region: 'Africa', subregion: 'Southern Africa', lonLat: [31.5, -26.5] },
  { iso3: 'ZMB', iso2: 'ZM', name: 'Zambia', capital: 'Lusaka', region: 'Africa', subregion: 'Southern Africa', lonLat: [27.8, -13.1] },
  { iso3: 'MWI', iso2: 'MW', name: 'Malawi', capital: 'Lilongwe', region: 'Africa', subregion: 'Southern Africa', lonLat: [34.3, -13.2] },
  { iso3: 'MOZ', iso2: 'MZ', name: 'Mozambique', capital: 'Maputo', region: 'Africa', subregion: 'Southern Africa', lonLat: [35.5, -18.7] },
  { iso3: 'AGO', iso2: 'AO', name: 'Angola', capital: 'Luanda', region: 'Africa', subregion: 'Southern Africa', lonLat: [17.9, -11.2] },
  { iso3: 'MDG', iso2: 'MG', name: 'Madagascar', capital: 'Antananarivo', region: 'Africa', subregion: 'Southern Africa', lonLat: [46.9, -18.8] },
  { iso3: 'MUS', iso2: 'MU', name: 'Mauritius', capital: 'Port Louis', region: 'Africa', subregion: 'East Africa', lonLat: [57.5, -20.3] },
  // West Africa
  { iso3: 'NGA', iso2: 'NG', name: 'Nigeria', capital: 'Abuja', region: 'Africa', subregion: 'West Africa', lonLat: [8.68, 9.08] },
  { iso3: 'GHA', iso2: 'GH', name: 'Ghana', capital: 'Accra', region: 'Africa', subregion: 'West Africa', lonLat: [-1.02, 7.95] },
  { iso3: 'SEN', iso2: 'SN', name: 'Senegal', capital: 'Dakar', region: 'Africa', subregion: 'West Africa', lonLat: [-14.45, 14.5] },
  { iso3: 'CIV', iso2: 'CI', name: "Côte d'Ivoire", capital: 'Yamoussoukro', region: 'Africa', subregion: 'West Africa', lonLat: [-5.55, 7.54] },
  { iso3: 'CPV', iso2: 'CV', name: 'Cape Verde', capital: 'Praia', region: 'Africa', subregion: 'West Africa', lonLat: [-23.6, 15.1] },
  // East Africa
  { iso3: 'KEN', iso2: 'KE', name: 'Kenya', capital: 'Nairobi', region: 'Africa', subregion: 'East Africa', lonLat: [37.9, -0.02] },
  { iso3: 'TZA', iso2: 'TZ', name: 'Tanzania', capital: 'Dodoma', region: 'Africa', subregion: 'East Africa', lonLat: [34.9, -6.37] },
  { iso3: 'UGA', iso2: 'UG', name: 'Uganda', capital: 'Kampala', region: 'Africa', subregion: 'East Africa', lonLat: [32.3, 1.37] },
  { iso3: 'RWA', iso2: 'RW', name: 'Rwanda', capital: 'Kigali', region: 'Africa', subregion: 'East Africa', lonLat: [29.87, -1.94] },
  { iso3: 'ETH', iso2: 'ET', name: 'Ethiopia', capital: 'Addis Ababa', region: 'Africa', subregion: 'East Africa', lonLat: [40.49, 9.15] },
  { iso3: 'SOM', iso2: 'SO', name: 'Somalia', capital: 'Mogadishu', region: 'Africa', subregion: 'East Africa', lonLat: [46.2, 5.15] },
  // Central Africa
  { iso3: 'COD', iso2: 'CD', name: 'DR Congo', capital: 'Kinshasa', region: 'Africa', subregion: 'Central Africa', lonLat: [21.76, -4.04] },
  { iso3: 'CMR', iso2: 'CM', name: 'Cameroon', capital: 'Yaoundé', region: 'Africa', subregion: 'Central Africa', lonLat: [12.35, 7.37] },
  { iso3: 'GAB', iso2: 'GA', name: 'Gabon', capital: 'Libreville', region: 'Africa', subregion: 'Central Africa', lonLat: [11.6, -0.8] },
  // North Africa
  { iso3: 'EGY', iso2: 'EG', name: 'Egypt', capital: 'Cairo', region: 'Africa', subregion: 'North Africa', lonLat: [30.8, 26.82] },
  { iso3: 'MAR', iso2: 'MA', name: 'Morocco', capital: 'Rabat', region: 'Africa', subregion: 'North Africa', lonLat: [-7.09, 31.79] },
  { iso3: 'DZA', iso2: 'DZ', name: 'Algeria', capital: 'Algiers', region: 'Africa', subregion: 'North Africa', lonLat: [1.66, 28.03] },
  { iso3: 'TUN', iso2: 'TN', name: 'Tunisia', capital: 'Tunis', region: 'Africa', subregion: 'North Africa', lonLat: [9.54, 33.89] },
  // Americas
  { iso3: 'USA', iso2: 'US', name: 'United States', capital: 'Washington, D.C.', region: 'Americas', subregion: 'North America', lonLat: [-95.71, 37.09] },
  { iso3: 'CAN', iso2: 'CA', name: 'Canada', capital: 'Ottawa', region: 'Americas', subregion: 'North America', lonLat: [-106.35, 56.13] },
  { iso3: 'MEX', iso2: 'MX', name: 'Mexico', capital: 'Mexico City', region: 'Americas', subregion: 'North America', lonLat: [-102.55, 23.63] },
  { iso3: 'BRA', iso2: 'BR', name: 'Brazil', capital: 'Brasília', region: 'Americas', subregion: 'South America', lonLat: [-51.93, -14.24] },
  { iso3: 'ARG', iso2: 'AR', name: 'Argentina', capital: 'Buenos Aires', region: 'Americas', subregion: 'South America', lonLat: [-63.62, -38.42] },
  { iso3: 'COL', iso2: 'CO', name: 'Colombia', capital: 'Bogotá', region: 'Americas', subregion: 'South America', lonLat: [-74.3, 4.57] },
  { iso3: 'CHL', iso2: 'CL', name: 'Chile', capital: 'Santiago', region: 'Americas', subregion: 'South America', lonLat: [-71.54, -35.68] },
  { iso3: 'PER', iso2: 'PE', name: 'Peru', capital: 'Lima', region: 'Americas', subregion: 'South America', lonLat: [-75.02, -9.19] },
  // Europe
  { iso3: 'GBR', iso2: 'GB', name: 'United Kingdom', capital: 'London', region: 'Europe', subregion: 'Northern Europe', lonLat: [-3.44, 55.38] },
  { iso3: 'FRA', iso2: 'FR', name: 'France', capital: 'Paris', region: 'Europe', subregion: 'Western Europe', lonLat: [2.21, 46.23] },
  { iso3: 'DEU', iso2: 'DE', name: 'Germany', capital: 'Berlin', region: 'Europe', subregion: 'Western Europe', lonLat: [10.45, 51.17] },
  { iso3: 'ITA', iso2: 'IT', name: 'Italy', capital: 'Rome', region: 'Europe', subregion: 'Southern Europe', lonLat: [12.57, 41.87] },
  { iso3: 'ESP', iso2: 'ES', name: 'Spain', capital: 'Madrid', region: 'Europe', subregion: 'Southern Europe', lonLat: [-3.75, 40.46] },
  { iso3: 'PRT', iso2: 'PT', name: 'Portugal', capital: 'Lisbon', region: 'Europe', subregion: 'Southern Europe', lonLat: [-8.22, 39.4] },
  { iso3: 'NLD', iso2: 'NL', name: 'Netherlands', capital: 'Amsterdam', region: 'Europe', subregion: 'Western Europe', lonLat: [5.29, 52.13] },
  { iso3: 'CHE', iso2: 'CH', name: 'Switzerland', capital: 'Bern', region: 'Europe', subregion: 'Western Europe', lonLat: [8.23, 46.82] },
  { iso3: 'SWE', iso2: 'SE', name: 'Sweden', capital: 'Stockholm', region: 'Europe', subregion: 'Northern Europe', lonLat: [18.64, 60.13] },
  { iso3: 'NOR', iso2: 'NO', name: 'Norway', capital: 'Oslo', region: 'Europe', subregion: 'Northern Europe', lonLat: [8.47, 60.47] },
  { iso3: 'DNK', iso2: 'DK', name: 'Denmark', capital: 'Copenhagen', region: 'Europe', subregion: 'Northern Europe', lonLat: [9.5, 56.26] },
  { iso3: 'FIN', iso2: 'FI', name: 'Finland', capital: 'Helsinki', region: 'Europe', subregion: 'Northern Europe', lonLat: [25.75, 61.92] },
  { iso3: 'ISL', iso2: 'IS', name: 'Iceland', capital: 'Reykjavík', region: 'Europe', subregion: 'Northern Europe', lonLat: [-19.02, 64.96] },
  { iso3: 'POL', iso2: 'PL', name: 'Poland', capital: 'Warsaw', region: 'Europe', subregion: 'Eastern Europe', lonLat: [19.15, 51.92] },
  { iso3: 'CZE', iso2: 'CZ', name: 'Czechia', capital: 'Prague', region: 'Europe', subregion: 'Central Europe', lonLat: [15.47, 49.82] },
  { iso3: 'GRC', iso2: 'GR', name: 'Greece', capital: 'Athens', region: 'Europe', subregion: 'Southern Europe', lonLat: [21.82, 39.07] },
  { iso3: 'UKR', iso2: 'UA', name: 'Ukraine', capital: 'Kyiv', region: 'Europe', subregion: 'Eastern Europe', lonLat: [31.17, 48.38] },
  { iso3: 'RUS', iso2: 'RU', name: 'Russia', capital: 'Moscow', region: 'Europe', subregion: 'Eastern Europe', lonLat: [105.32, 61.52] },
  // Middle East
  { iso3: 'TUR', iso2: 'TR', name: 'Turkey', capital: 'Ankara', region: 'Asia', subregion: 'Western Asia', lonLat: [35.24, 38.96] },
  { iso3: 'SAU', iso2: 'SA', name: 'Saudi Arabia', capital: 'Riyadh', region: 'Asia', subregion: 'Middle East', lonLat: [45.08, 23.89] },
  { iso3: 'ARE', iso2: 'AE', name: 'United Arab Emirates', capital: 'Abu Dhabi', region: 'Asia', subregion: 'Middle East', lonLat: [53.85, 23.42] },
  { iso3: 'QAT', iso2: 'QA', name: 'Qatar', capital: 'Doha', region: 'Asia', subregion: 'Middle East', lonLat: [51.18, 25.35] },
  { iso3: 'ISR', iso2: 'IL', name: 'Israel', capital: 'Jerusalem', region: 'Asia', subregion: 'Middle East', lonLat: [34.85, 31.05] },
  // Asia
  { iso3: 'IND', iso2: 'IN', name: 'India', capital: 'New Delhi', region: 'Asia', subregion: 'South Asia', lonLat: [78.96, 20.59] },
  { iso3: 'CHN', iso2: 'CN', name: 'China', capital: 'Beijing', region: 'Asia', subregion: 'East Asia', lonLat: [104.2, 35.86] },
  { iso3: 'JPN', iso2: 'JP', name: 'Japan', capital: 'Tokyo', region: 'Asia', subregion: 'East Asia', lonLat: [138.25, 36.2] },
  { iso3: 'KOR', iso2: 'KR', name: 'South Korea', capital: 'Seoul', region: 'Asia', subregion: 'East Asia', lonLat: [127.77, 35.91] },
  { iso3: 'SGP', iso2: 'SG', name: 'Singapore', capital: 'Singapore', region: 'Asia', subregion: 'Southeast Asia', lonLat: [103.82, 1.35] },
  { iso3: 'IDN', iso2: 'ID', name: 'Indonesia', capital: 'Jakarta', region: 'Asia', subregion: 'Southeast Asia', lonLat: [113.92, -0.79] },
  { iso3: 'THA', iso2: 'TH', name: 'Thailand', capital: 'Bangkok', region: 'Asia', subregion: 'Southeast Asia', lonLat: [100.99, 15.87] },
  { iso3: 'VNM', iso2: 'VN', name: 'Vietnam', capital: 'Hanoi', region: 'Asia', subregion: 'Southeast Asia', lonLat: [108.28, 14.06] },
  { iso3: 'MYS', iso2: 'MY', name: 'Malaysia', capital: 'Kuala Lumpur', region: 'Asia', subregion: 'Southeast Asia', lonLat: [101.98, 4.21] },
  { iso3: 'PHL', iso2: 'PH', name: 'Philippines', capital: 'Manila', region: 'Asia', subregion: 'Southeast Asia', lonLat: [121.77, 12.88] },
  { iso3: 'PAK', iso2: 'PK', name: 'Pakistan', capital: 'Islamabad', region: 'Asia', subregion: 'South Asia', lonLat: [69.35, 30.38] },
  { iso3: 'BGD', iso2: 'BD', name: 'Bangladesh', capital: 'Dhaka', region: 'Asia', subregion: 'South Asia', lonLat: [90.36, 23.68] },
  // Oceania
  { iso3: 'AUS', iso2: 'AU', name: 'Australia', capital: 'Canberra', region: 'Oceania', subregion: 'Australia and New Zealand', lonLat: [133.78, -25.27] },
  { iso3: 'NZL', iso2: 'NZ', name: 'New Zealand', capital: 'Wellington', region: 'Oceania', subregion: 'Australia and New Zealand', lonLat: [174.89, -40.9] },
];

export const BASE_LANDING_COUNTRY_CATALOG: LandingCountryEntry[] = RAW_CURATED_COUNTRIES.map((item) => {
  const aug = COUNTRY_AUGMENTATIONS[item.iso3];
  return {
    iso3: item.iso3,
    iso2: item.iso2,
    name: item.name,
    capital: aug?.capital ?? item.capital,
    region: item.region,
    subregion: item.subregion,
    lonLat: aug?.lonLat ?? item.lonLat,
    aliases: aug?.aliases ?? [],
    keywords: aug?.keywords ?? [],
  };
});

export const POPULAR_LANDING_ISO3S = ['ZAF', 'BWA', 'KEN', 'NGA', 'BRA', 'JPN'] as const;

const DEFAULT_KEYWORD_PROMPTS: KeywordAssistantItem[] = [
  { label: 'Southern Africa', query: 'Southern Africa', hint: 'SADC & southern nations' },
  { label: 'East Africa', query: 'East Africa', hint: 'Kenya, Tanzania, Rwanda, Ethiopia' },
  { label: 'SADC', query: 'SADC', hint: 'Southern African Development Community' },
  { label: 'BRICS', query: 'BRICS', hint: 'Major emerging economies' },
  { label: 'G7', query: 'G7', hint: 'Advanced industrial economies' },
  { label: 'Nordic', query: 'Nordic', hint: 'Northern European nations' },
  { label: 'ASEAN', query: 'ASEAN', hint: 'Southeast Asian economies' },
];

const EXPANDED_KEYWORD_DIRECTORY: KeywordAssistantItem[] = [
  ...DEFAULT_KEYWORD_PROMPTS,
  { label: 'West Africa', query: 'West Africa', hint: 'ECOWAS & Atlantic West Africa' },
  { label: 'North Africa', query: 'North Africa', hint: 'Egypt, Morocco, Algeria, Tunisia' },
  { label: 'Central Africa', query: 'Central Africa', hint: 'DR Congo, Cameroon, Gabon' },
  { label: 'ECOWAS', query: 'ECOWAS', hint: 'West African economic bloc' },
  { label: 'EAC', query: 'EAC', hint: 'East African Community' },
  { label: 'AfCFTA', query: 'AfCFTA', hint: 'African Continental Free Trade Area' },
  { label: 'G20', query: 'G20', hint: 'Largest world economies' },
  { label: 'EU', query: 'EU', hint: 'European Union members' },
  { label: 'OPEC', query: 'OPEC', hint: 'Major oil-exporting nations' },
  { label: 'Middle East', query: 'Middle East', hint: 'Gulf & Levantine states' },
  { label: 'South America', query: 'South America', hint: 'Brazil, Argentina, Chile, Peru' },
  { label: 'North America', query: 'North America', hint: 'United States, Canada, Mexico' },
  { label: 'Europe', query: 'Europe', hint: 'European nations' },
  { label: 'Asia', query: 'Asia', hint: 'Asian nations' },
  { label: 'Oceania', query: 'Oceania', hint: 'Australia, New Zealand & Pacific' },
  { label: 'Islands', query: 'island', hint: 'Island nations worldwide' },
  { label: 'Landlocked', query: 'landlocked', hint: 'Nations without ocean coastlines' },
  { label: 'Safari', query: 'safari', hint: 'Wildlife & safari destinations' },
  { label: 'Fintech', query: 'fintech', hint: 'Leading fintech hubs' },
  { label: 'Mining', query: 'mining', hint: 'Major mineral producers' },
];

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function dedupeStrings(values: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeSearchText(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/**
 * Merges live country metadata from `/api/countries/all` into the curated instant-boot index,
 * preserving hand-crafted aliases/keywords while adding full global ~200+ nation coverage.
 */
export function mergeCountriesIntoSearchCatalog(
  remoteCountries: CountryMetadata[],
  baseCatalog: LandingCountryEntry[] = BASE_LANDING_COUNTRY_CATALOG,
): LandingCountryEntry[] {
  const byIso3 = new Map<string, LandingCountryEntry>();
  for (const entry of baseCatalog) {
    byIso3.set(entry.iso3.toUpperCase(), {
      ...entry,
      aliases: [...entry.aliases],
      keywords: [...entry.keywords],
    });
  }

  for (const country of remoteCountries) {
    const iso3 = (country.cca3 || '').trim().toUpperCase();
    if (!iso3 || iso3.length !== 3 || !country.name) continue;
    const existing = byIso3.get(iso3);
    const aug = COUNTRY_AUGMENTATIONS[iso3];

    const rawLatLng = country.latlng;
    const hasValidLatLng =
      Array.isArray(rawLatLng) &&
      rawLatLng.length === 2 &&
      Number.isFinite(rawLatLng[0]) &&
      Number.isFinite(rawLatLng[1]) &&
      !(rawLatLng[0] === 0 && rawLatLng[1] === 0);

    // REST Countries latlng is [lat, lon] -> convert to [lon, lat]
    const remoteLonLat: [number, number] | null = hasValidLatLng
      ? [rawLatLng[1], rawLatLng[0]]
      : null;

    const lonLat: [number, number] = existing?.lonLat ?? aug?.lonLat ?? remoteLonLat ?? [20, 0];
    const capital = existing?.capital || aug?.capital || country.capital || undefined;
    const region = existing?.region || country.region || 'Global';
    const subregion = existing?.subregion || country.africaSubregion || country.subregion || undefined;

    const currencyNames = (country.currencies || []).flatMap((c) => [c.code, c.name]);
    const languageNames = (country.languages || []).slice(0, 3);

    const aliases = dedupeStrings([
      ...(existing?.aliases || []),
      ...(aug?.aliases || []),
      country.officialName && country.officialName !== country.name ? country.officialName : undefined,
      country.demonym,
      country.callingCode,
    ]);

    const keywords = dedupeStrings([
      ...(existing?.keywords || []),
      ...(aug?.keywords || []),
      country.africaSubregion,
      country.subregion,
      country.region,
      country.landlocked ? 'landlocked' : undefined,
      ...currencyNames,
      ...languageNames,
    ]);

    byIso3.set(iso3, {
      iso3,
      iso2: existing?.iso2 || country.cca2 || undefined,
      name: existing?.name || country.name,
      officialName: country.officialName || existing?.officialName,
      capital,
      region,
      subregion,
      lonLat,
      aliases,
      keywords,
    });
  }

  return Array.from(byIso3.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[lenB];
}

function wordStartsWith(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack.startsWith(needle)) return true;
  return haystack.includes(` ${needle}`) || haystack.includes(`-${needle}`);
}

/**
 * Searches the country catalog by name, ISO code, capital, aliases/cities, regional/economic
 * keywords, multi-word queries, and typo-tolerant fuzzy matching.
 */
export function searchLandingCountries(
  rawQuery: string,
  catalog: LandingCountryEntry[] = BASE_LANDING_COUNTRY_CATALOG,
  limit = 6,
): LandingCountrySearchResult[] {
  const query = normalizeSearchText(rawQuery);
  if (!query) return [];

  const tokens = query.split(' ').filter(Boolean);
  const results: LandingCountrySearchResult[] = [];
  const fuzzyMaxDist = query.length >= 6 ? 2 : query.length >= 4 ? 1 : 0;

  for (const entry of catalog) {
    const nameNorm = normalizeSearchText(entry.name);
    const officialNorm = entry.officialName ? normalizeSearchText(entry.officialName) : '';
    const iso3Norm = entry.iso3.toLowerCase();
    const iso2Norm = (entry.iso2 || '').toLowerCase();
    const capitalNorm = entry.capital ? normalizeSearchText(entry.capital) : '';
    const regionNorm = normalizeSearchText(entry.region);
    const subregionNorm = entry.subregion ? normalizeSearchText(entry.subregion) : '';

    let bestScore = 0;
    let matchReason: string | null = null;
    let isFuzzy = false;

    const consider = (score: number, reason: string | null, fuzzy = false) => {
      if (score > bestScore) {
        bestScore = score;
        matchReason = reason;
        isFuzzy = fuzzy;
      }
    };

    // 1. Exact matches
    if (nameNorm === query) {
      consider(1000, null);
    } else if (iso3Norm === query || (iso2Norm && iso2Norm === query && query.length === 2)) {
      consider(960, `Code: ${entry.iso3}`);
    } else if (capitalNorm && capitalNorm === query) {
      consider(950, `Capital: ${entry.capital}`);
    }

    // 2. Alias exact / prefix / word-start / substring
    for (const alias of entry.aliases) {
      const aliasNorm = normalizeSearchText(alias);
      if (!aliasNorm) continue;
      if (aliasNorm === query) {
        consider(945, `Matches: ${alias}`);
      } else if (aliasNorm.startsWith(query) && query.length >= 2) {
        consider(820, `Matches: ${alias}`);
      } else if (wordStartsWith(aliasNorm, query) && query.length >= 3) {
        consider(710, `Matches: ${alias}`);
      } else if (query.length >= 3 && aliasNorm.includes(query)) {
        consider(560, `Matches: ${alias}`);
      }
    }

    // 3. Name & capital prefix / word-start / substring
    if (nameNorm.startsWith(query)) {
      consider(900, null);
    } else if (wordStartsWith(nameNorm, query)) {
      consider(830, null);
    } else if (query.length >= 2 && nameNorm.includes(query)) {
      consider(680, null);
    }

    if (officialNorm && officialNorm !== nameNorm) {
      if (officialNorm.startsWith(query)) {
        consider(810, `Official: ${entry.officialName}`);
      } else if (query.length >= 3 && officialNorm.includes(query)) {
        consider(610, `Official: ${entry.officialName}`);
      }
    }

    if (capitalNorm) {
      if (capitalNorm.startsWith(query) && query.length >= 2) {
        consider(855, `Capital: ${entry.capital}`);
      } else if (wordStartsWith(capitalNorm, query) && query.length >= 2) {
        consider(770, `Capital: ${entry.capital}`);
      } else if (query.length >= 3 && capitalNorm.includes(query)) {
        consider(620, `Capital: ${entry.capital}`);
      }
    }

    // 4. Region / Subregion / Keyword matches
    if (subregionNorm && (subregionNorm === query || subregionNorm.startsWith(query) || (query.length >= 4 && subregionNorm.includes(query)))) {
      consider(subregionNorm === query ? 760 : 650, `Region: ${entry.subregion}`);
    } else if (regionNorm && (regionNorm === query || regionNorm.startsWith(query))) {
      consider(regionNorm === query ? 700 : 600, `Region: ${entry.region}`);
    }

    for (const kw of entry.keywords) {
      const kwNorm = normalizeSearchText(kw);
      if (!kwNorm) continue;
      if (kwNorm === query) {
        consider(790, `Keyword: ${kw}`);
      } else if (kwNorm.startsWith(query) && query.length >= 2) {
        consider(660, `Keyword: ${kw}`);
      } else if (query.length >= 3 && wordStartsWith(kwNorm, query)) {
        consider(610, `Keyword: ${kw}`);
      }
    }

    // 5. Multi-word token intersection (e.g. "east africa tech", "southern africa mining")
    if (bestScore === 0 && tokens.length >= 2) {
      const searchableBag = normalizeSearchText(
        [
          entry.name,
          entry.officialName || '',
          entry.capital || '',
          entry.region,
          entry.subregion || '',
          ...entry.aliases,
          ...entry.keywords,
        ].join(' '),
      );
      if (tokens.every((t) => searchableBag.includes(t))) {
        consider(640, entry.subregion ? `Region: ${entry.subregion}` : `Region: ${entry.region}`);
      }
    }

    // 6. Typo-tolerant fuzzy match (only when no direct match was found)
    if (bestScore === 0 && fuzzyMaxDist > 0) {
      const candidates: Array<{ norm: string; reason: string }> = [
        { norm: nameNorm, reason: 'Closest match' },
        ...(capitalNorm ? [{ norm: capitalNorm, reason: `Closest capital: ${entry.capital}` }] : []),
        ...entry.aliases.slice(0, 6).map((a) => ({ norm: normalizeSearchText(a), reason: `Closest: ${a}` })),
      ];

      let bestDist = fuzzyMaxDist + 1;
      let bestFuzzyReason = 'Closest match';

      for (const cand of candidates) {
        if (!cand.norm || cand.norm.length < 3) continue;
        // Compare against full candidate and individual words
        const words = cand.norm.includes(' ') ? [cand.norm, ...cand.norm.split(' ')] : [cand.norm];
        for (const w of words) {
          if (w.length < 3) continue;
          const dist = boundedLevenshtein(query, w, fuzzyMaxDist);
          if (dist < bestDist) {
            bestDist = dist;
            bestFuzzyReason = cand.reason;
          }
        }
      }

      if (bestDist <= fuzzyMaxDist) {
        const fuzzyScore = 360 - bestDist * 70 - Math.abs(nameNorm.length - query.length) * 2;
        consider(Math.max(120, fuzzyScore), bestFuzzyReason, true);
      }
    }

    if (bestScore > 0) {
      results.push({
        entry,
        score: bestScore,
        matchReason,
        isFuzzy,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.name.localeCompare(b.entry.name);
  });

  // If we have strong direct matches, filter out weak fuzzy noise
  const hasDirectMatch = results.some((r) => !r.isFuzzy && r.score >= 600);
  const filtered = hasDirectMatch ? results.filter((r) => !r.isFuzzy) : results;

  return filtered.slice(0, limit);
}

/**
 * Provides real-time keyword assistance: inline Tab-autocomplete suggestion + contextual
 * clickable keyword prompts (regions, economic blocs, themes, and recovery hints).
 */
export function getKeywordAssistance(
  rawQuery: string,
  catalog: LandingCountryEntry[] = BASE_LANDING_COUNTRY_CATALOG,
  currentResults?: LandingCountrySearchResult[],
): KeywordAssistanceState {
  const trimmed = rawQuery.trim();
  const norm = normalizeSearchText(trimmed);

  if (!norm) {
    return {
      inlineCompletion: null,
      suggestedKeywords: DEFAULT_KEYWORD_PROMPTS,
      activeKeywordHint: null,
    };
  }

  const exactKeyword = EXPANDED_KEYWORD_DIRECTORY.find(
    (item) => normalizeSearchText(item.query) === norm || normalizeSearchText(item.label) === norm,
  );

  // Matching keyword prompts for partial typing
  const matchingKeywords = EXPANDED_KEYWORD_DIRECTORY.filter((item) => {
    const labelNorm = normalizeSearchText(item.label);
    const queryNorm = normalizeSearchText(item.query);
    if (labelNorm === norm || queryNorm === norm) return false;
    return (
      labelNorm.startsWith(norm) ||
      queryNorm.startsWith(norm) ||
      wordStartsWith(labelNorm, norm) ||
      (norm.length >= 3 && normalizeSearchText(item.hint).includes(norm))
    );
  });

  // Inline Tab completion: prefer exact prefix of top country result, then capital, then keyword
  let inlineCompletion: string | null = null;
  if (trimmed.length >= 2) {
    const results = currentResults ?? searchLandingCountries(trimmed, catalog, 4);
    const topDirect = results.find((r) => !r.isFuzzy);
    if (topDirect) {
      const nameNorm = normalizeSearchText(topDirect.entry.name);
      if (nameNorm.startsWith(norm) && nameNorm.length > norm.length) {
        inlineCompletion = topDirect.entry.name;
      } else if (
        topDirect.entry.capital &&
        normalizeSearchText(topDirect.entry.capital).startsWith(norm) &&
        normalizeSearchText(topDirect.entry.capital).length > norm.length
      ) {
        inlineCompletion = topDirect.entry.capital;
      }
    }

    if (!inlineCompletion && matchingKeywords.length > 0) {
      const firstKw = matchingKeywords.find((k) => normalizeSearchText(k.label).startsWith(norm));
      if (firstKw && normalizeSearchText(firstKw.label).length > norm.length) {
        inlineCompletion = firstKw.label;
      }
    }
  }

  // Pick up to 6 contextual keyword suggestions
  const suggestedKeywords: KeywordAssistantItem[] =
    matchingKeywords.length > 0
      ? matchingKeywords.slice(0, 6)
      : exactKeyword
        ? DEFAULT_KEYWORD_PROMPTS.filter((k) => k.label !== exactKeyword.label).slice(0, 5)
        : DEFAULT_KEYWORD_PROMPTS.slice(0, 6);

  return {
    inlineCompletion,
    suggestedKeywords,
    activeKeywordHint: exactKeyword ? `${exactKeyword.label}: ${exactKeyword.hint}` : null,
  };
}

/**
 * Looks up a country's curated `[lon, lat]` and name synchronously by ISO3 code (useful
 * during intro handoff before full GeoJSON / REST metadata finishes loading).
 */
export function lookupLandingCountryByIso3(
  iso3: string | null | undefined,
  catalog: LandingCountryEntry[] = BASE_LANDING_COUNTRY_CATALOG,
): LandingCountryEntry | null {
  if (!iso3) return null;
  const upper = iso3.trim().toUpperCase();
  return catalog.find((entry) => entry.iso3 === upper) ?? null;
}

/**
 * Splits `text` into plain + highlighted spans for the first case-insensitive occurrence
 * of `query`, allowing crisp visual feedback without innerHTML.
 */
export function splitHighlightSegments(
  text: string,
  query: string,
): Array<{ text: string; match: boolean }> {
  const cleanQuery = query.trim();
  if (!cleanQuery || cleanQuery.length < 2) {
    return [{ text, match: false }];
  }
  const idx = text.toLowerCase().indexOf(cleanQuery.toLowerCase());
  if (idx < 0) {
    return [{ text, match: false }];
  }
  const segments: Array<{ text: string; match: boolean }> = [];
  if (idx > 0) segments.push({ text: text.slice(0, idx), match: false });
  segments.push({ text: text.slice(idx, idx + cleanQuery.length), match: true });
  if (idx + cleanQuery.length < text.length) {
    segments.push({ text: text.slice(idx + cleanQuery.length), match: false });
  }
  return segments;
}
