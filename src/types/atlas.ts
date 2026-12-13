export type ContinentId =
  | 'africa'
  | 'europe'
  | 'asia'
  | 'north-america'
  | 'south-america'
  | 'oceania';

export type RegionFocus = ContinentId | 'global';

export type VisualTheme = 'dark' | 'light' | 'photoreal';

export type AfricaSubregion =
  | 'All'
  | 'North Africa'
  | 'West Africa'
  | 'East Africa'
  | 'Central Africa'
  | 'Southern Africa';

/** Subregion filter supporting All + canonical subregions across every continent */
export type SubregionFilter = AfricaSubregion | (string & {});

export type ProjectionMode = '2d' | '3d';

export type ChoroplethMetricKey =
  | 'gdp'
  | 'population'
  | 'gdpPerCapita'
  | 'gdpGrowth'
  | 'inflation'
  | 'unemployment'
  | 'youthShare'
  | 'aiReadiness'
  | 'internetUsers'
  | 'renewableEnergy'
  | 'lifeExpectancy'
  | 'urbanPopulation';

export type MapTypeCategoryId = 'reference' | 'thematic' | 'scientific' | 'historical';

export type MapTypeId =
  // Reference & General Purpose (9)
  | 'political'
  | 'physical'
  | 'topographic'
  | 'road'
  | 'cadastral'
  | 'nautical'
  | 'aeronautical'
  | 'bathymetric'
  | 'planar'
  // Thematic Maps (9)
  | 'choropleth'
  | 'dot-density'
  | 'proportional-symbol'
  | 'heat-map'
  | 'cartogram'
  | 'flow-map'
  | 'isoline'
  | 'dasymetric'
  | 'bivariate'
  // Scientific & Environmental (6)
  | 'climate'
  | 'weather-synoptic'
  | 'geological'
  | 'soil'
  | 'lulc'
  | 'hazard'
  // Historical & Conceptual (3)
  | 'historical'
  | 'time-zone'
  | 'transit-schematic';

export type IsolineVariable = 'temperature' | 'pressure' | 'rainfall';
export type HistoricalEraId = 'ancient' | 'exploration' | 'modern-1900';

export interface MapTypeSubOptions {
  bivariateX: ChoroplethMetricKey;
  bivariateY: ChoroplethMetricKey;
  isolineVariable: IsolineVariable;
  historicalEra: HistoricalEraId;
}

export type TimeHorizon = '24h' | '7d' | '30d' | '1y' | '5y';

export type DrawerTab =
  | 'overview'
  | 'places'
  | 'radio'
  | 'ai-trends'
  | 'sectors'
  | 'simulator'
  | 'human-interest'
  | 'demographics'
  | 'macro'
  | 'labor'
  | 'dossier';

export type FlowModalityKind = 'shipping' | 'air' | 'rail' | 'cable';

export interface MapParticleLayers {
  shippingLanes: boolean;
  airRoutes: boolean;
  railCorridors: boolean;
  internetCables: boolean;
}

export type WorldBankIndicatorCode =
  | 'NY.GDP.MKTP.CD'
  | 'NY.GDP.PCAP.CD'
  | 'NY.GDP.MKTP.KD.ZG'
  | 'FP.CPI.TOTL.ZG'
  | 'NE.EXP.GNFS.ZS'
  | 'NE.IMP.GNFS.ZS'
  | 'BX.KLT.DINV.WD.GD.ZS'
  | 'GC.TAX.TOTL.GD.ZS'
  | 'GC.DOD.TOTL.GD.ZS'
  | 'MS.MIL.XPND.GD.ZS'
  | 'NV.AGR.TOTL.ZS'
  | 'NV.IND.TOTL.ZS'
  | 'NV.SRV.TOTL.ZS'
  | 'NV.IND.MANF.ZS'
  | 'NV.IND.MANF.CD'
  | 'NV.IND.MANF.KD.ZG'
  | 'NV.AGR.TOTL.KD.ZG'
  | 'NV.IND.TOTL.KD.ZG'
  | 'NV.SRV.TOTL.KD.ZG'
  | 'TX.VAL.MANF.ZS.UN'
  | 'TX.VAL.TECH.MF.ZS'
  | 'TX.VAL.FUEL.ZS.UN'
  | 'TX.VAL.MMTL.ZS.UN'
  | 'TX.VAL.FOOD.ZS.UN'
  | 'EG.ELC.ACCS.ZS'
  | 'EG.FEC.RNEW.ZS'
  | 'IT.NET.USER.ZS'
  | 'IT.CEL.SETS.P2'
  | 'BX.GSR.CCIS.ZS'
  | 'BX.GSR.TRAN.ZS'
  | 'TX.VAL.MRCH.CD.WT'
  | 'BX.GSR.NFSV.CD'
  | 'TX.VAL.TECH.CD'
  | 'BX.GSR.CCIS.CD'
  | 'ST.INT.RCPT.CD'
  | 'NE.GDI.FTOT.ZS'
  | 'NY.GDP.TOTL.RT.ZS'
  | 'NY.GDP.MINR.RT.ZS'
  | 'EN.GHG.CO2.PC.CE.AR5'
  | 'AG.LND.FRST.ZS'
  | 'AG.LND.ARBL.ZS'
  | 'SH.XPD.CHEX.GD.ZS'
  | 'SE.XPD.TOTL.GD.ZS'
  | 'SE.ADT.LITR.ZS'
  | 'SP.DYN.TFRT.IN'
  | 'SI.POV.GINI'
  | 'SH.H2O.BASW.ZS'
  | 'SH.STA.BASS.ZS'
  | 'SP.DYN.IMRT.IN'
  | 'SG.GEN.PARL.ZS'
  | 'SM.POP.NETM'
  | 'SN.ITK.DEFC.ZS'
  | 'SP.POP.TOTL'
  | 'SP.POP.GROW'
  | 'SP.POP.0014.TO.ZS'
  | 'SP.POP.1564.TO.ZS'
  | 'SP.POP.65UP.TO.ZS'
  | 'SP.POP.TOTL.FE.ZS'
  | 'SP.URB.TOTL.IN.ZS'
  | 'SP.DYN.LE00.IN'
  | 'SL.UEM.TOTL.ZS'
  | 'SL.UEM.1524.ZS'
  | 'SL.TLF.CACT.ZS'
  | 'SL.TLF.TOTL.IN'
  | 'SL.AGR.EMPL.ZS'
  | 'SL.IND.EMPL.ZS'
  | 'SL.SRV.EMPL.ZS';

export type IndustrySectorId =
  | 'all'
  | 'tech'
  | 'healthcare'
  | 'manufacturing'
  | 'finance'
  | 'agriculture'
  | 'energy'
  | 'mining'
  | 'ev'
  | 'ice'
  | 'tourism'
  | 'education'
  | 'construction'
  | 'creative'
  | 'aerospace'
  | 'services';

export interface IndicatorPoint {
  year: number;
  value: number;
}

export interface IndicatorSeries {
  code: WorldBankIndicatorCode;
  latest: IndicatorPoint | null;
  history: IndicatorPoint[]; // Sorted ascending by year (up to 10 most recent non-null)
}

export interface CountryCurrency {
  code: string;
  name: string;
  symbol: string;
}

export interface CountryMetadata {
  cca2: string;
  cca3: string;
  ccn3: string; // Zero-padded 3-digit ISO numeric code matching world-atlas feature.id
  name: string;
  officialName: string;
  flagSvg: string;
  flagPng: string;
  flagAlt: string;
  capital: string;
  region: string;
  subregion: string;
  africaSubregion: Exclude<AfricaSubregion, 'All'> | null;
  isSovereignAfrica: boolean;
  currencies: CountryCurrency[];
  languages: string[];
  areaKm2: number | null;
  latlng: [number, number] | null; // [lat, lon]
  borders: string[]; // Neighboring ISO3 codes
  landlocked: boolean;
  unMember: boolean;
  callingCode: string | null;
  demonym: string | null;
}

export interface CountryOverviewMetrics {
  gdp: IndicatorPoint | null; // NY.GDP.MKTP.CD
  population: IndicatorPoint | null; // SP.POP.TOTL
  gdpPerCapita: IndicatorPoint | null; // NY.GDP.PCAP.CD
  gdpGrowth: IndicatorPoint | null; // NY.GDP.MKTP.KD.ZG
  inflation?: IndicatorPoint | null; // FP.CPI.TOTL.ZG
  unemployment: IndicatorPoint | null; // SL.UEM.TOTL.ZS
  youthUnemployment: IndicatorPoint | null; // SL.UEM.1524.ZS
  laborParticipation: IndicatorPoint | null; // SL.TLF.CACT.ZS
  youthShare: IndicatorPoint | null; // SP.POP.0014.TO.ZS
  aiReadiness?: IndicatorPoint | null; // Oxford Insights / Digital AI Readiness Index (0–100)
  internetUsers?: IndicatorPoint | null; // IT.NET.USER.ZS
  renewableEnergy?: IndicatorPoint | null; // EG.FEC.RNEW.ZS
  lifeExpectancy?: IndicatorPoint | null; // SP.DYN.LE00.IN
  urbanPopulation?: IndicatorPoint | null; // SP.URB.TOTL.IN.ZS
}

export type CountryFullIndicators = Record<WorldBankIndicatorCode, IndicatorSeries>;

export interface CountryBriefingSource {
  title: string;
  uri: string;
}

export interface CountryBriefing {
  iso3: string;
  countryName: string;
  content: string;
  sources: CountryBriefingSource[];
  generatedAt: string;
}

export interface CountrySectorReport {
  iso3: string;
  countryName: string;
  sectorId: IndustrySectorId;
  sectorLabel: string;
  content: string;
  sources: CountryBriefingSource[];
  generatedAt: string;
}

export interface CountryWeatherDayForecast {
  date: string;
  weatherCode: number | null;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipitationMm: number | null;
  windGustsMaxKmh: number | null;
}

export interface CountryWeatherLive {
  temperatureC: number;
  humidityPct: number | null;
  windKmh: number | null;
  windGustsKmh?: number | null;
  precipitationMm?: number | null;
  surfacePressureHpa?: number | null;
  weatherCode: number | null;
  observedAt: string;
  forecastDays?: CountryWeatherDayForecast[];
}

export interface CountryDossierData {
  iso3: string;
  wikipedia: {
    title: string;
    description: string | null;
    extract: string;
    thumbnailUrl: string | null;
    pageUrl: string;
  } | null;
  weather: CountryWeatherLive | null;
  fetchedAt: string;
}

export type KnowledgeInterestCategory =
  | 'Data Science & Open Data'
  | 'Arts & Culture'
  | 'Sites & Heritage'
  | 'Travel & Geography'
  | 'Economy & Trade'
  | 'Science & Research'
  | 'Society & Governance'
  | 'Health & Climate';

export interface ExternalPortalLink {
  id: string;
  name: string;
  category: KnowledgeInterestCategory;
  domain: string;
  interestFocus: string;
  description: string;
  url: string;
  featured?: boolean;
  inAppSourceId?: EncyclopediaSourceId;
  keywords?: string[];
}

export interface SmallNationPin {
  iso3: string;
  name: string;
  coordinates: [number, number]; // [lon, lat]
  labelOffset?: [number, number];
  region?: ContinentId;
  isIsland?: boolean;
}

export interface RegionalSummary {
  totalGdp: number | null;
  gdpReportingCount: number;
  gdpLatestYear: number | null;
  totalPopulation: number | null;
  popReportingCount: number;
  popLatestYear: number | null;
  fastestGrowing: {
    iso3: string;
    name: string;
    value: number;
    year: number;
  } | null;
  countryCount: number;
}

export interface ContinentalLaborBenchmarks {
  unemploymentAvg: number | null;
  unemploymentCount: number;
  youthUnemploymentAvg: number | null;
  youthUnemploymentCount: number;
  laborParticipationAvg: number | null;
  laborParticipationCount: number;
}

export interface DemographicDerived {
  femalePct: number | null;
  malePct: number | null;
  urbanPct: number | null;
  ruralPct: number | null;
  youthDependencyRatio: number | null;
  oldAgeDependencyRatio: number | null;
  totalDependencyRatio: number | null;
}

export interface AiReadinessBaseline {
  iso3: string;
  readinessIndex: number; // 0–100 (Oxford Insights Government AI Readiness Index 2024/2025)
  populationAdoptionPct: number; // Estimated active consumer/working-age AI tool usage (%)
  enterpriseAdoptionPct: number; // Enterprise / SME AI integration (%)
  yoyGrowthPct: number; // YoY active AI usage growth (%)
  year: number;
  source: string;
}

export interface CountryAiIntelligence {
  iso3: string;
  countryName: string;
  populationPenetrationPct: number | null;
  enterprisePenetrationPct: number | null;
  activeUsageMomPct: number | null;
  activeUsageYoyPct: number | null;
  readinessIndex: number | null;
  infrastructureScore: number | null;
  /** When set, the UI shows this instead of calling the score an AI index. */
  infrastructureNote?: string | null;
  /** False when the consumer/enterprise/developer bar is not a published split. */
  mixPublished?: boolean;
  categoryMix: {
    consumerPct: number;
    enterprisePct: number;
    developerPct: number;
  };
  regionalHubs: string[];
  topUseCases: string[];
  policyHighlights: string;
  takeaway: string;
  dataYear: string;
  sources: CountryBriefingSource[];
  generatedAt: string;
}

export interface TrendingTopicItem {
  title: string;
  trafficLabel: string; // e.g., "50K+ searches" or "High interest"
  category: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  sentimentScore: number; // -100 to +100
  summary: string;
  relatedQueries: string[];
  sourceUrl: string | null;
  publishedAt: string | null;
}

export interface SentimentPoint {
  period: string;
  positive: number; // % summing with neutral + negative to 100
  neutral: number;
  negative: number;
  searchVolumeIndex: number; // 0–100 consistently scaled search volume
  driverNote?: string;
}

export interface CountryTrendsSentiment {
  iso2: string;
  iso3: string;
  countryName: string;
  horizon: TimeHorizon;
  overallSentiment: 'positive' | 'neutral' | 'negative';
  netSentimentScore: number; // -100 to +100
  takeaway: string;
  topics: TrendingTopicItem[];
  sentimentSeries: SentimentPoint[];
  subregionHotspots: Array<{ region: string; interestIndex: number; topTopic: string }>;
  feedSource: string;
  sources: CountryBriefingSource[];
  generatedAt: string;
}

export interface SectorAgeBracket {
  bracket: '18–24' | '25–34' | '35–44' | '45–54' | '55–64' | '65+';
  sharePct: number;
  estimatedWorkers: number | null;
}

export interface SectorEducationLevel {
  level: string;
  sharePct: number;
}

export interface SectorWageBracket {
  tier: string;
  annualUsdRange: string;
  sharePct: number;
}

export interface SectorWorkforceProfile {
  iso3: string;
  countryName: string;
  sectorId: IndustrySectorId;
  sectorLabel: string;
  workforceScale: {
    totalWorkers: number | null;
    totalWorkersDisplay: string;
    pctOfLaborForce: number | null;
    yoyEmploymentGrowthPct: number | null;
    takeaway: string;
  };
  ageDistribution: {
    medianAge: number | null;
    brackets: SectorAgeBracket[];
    takeaway: string;
  };
  demographics: {
    femalePct: number | null;
    malePct: number | null;
    urbanPct: number | null;
    ruralPct: number | null;
    regionalHubs: string[];
    education: SectorEducationLevel[];
    wageBrackets: SectorWageBracket[];
    medianAnnualWageUsd: string;
    takeaway: string;
  };
  publicSectorIntelligence: {
    gdpContributionPct: number | null;
    productivityMetric: string;
    aiAdoptionScore: number | null; // 0–100
    automationExposureScore: number | null; // 0–100
    unionizationRatePct: number | null;
    remoteWorkRatePct: number | null;
    majorEmployers: string[];
    openLaborDemand: string;
    takeaway: string;
  };
  provenance: Array<{
    agency: string;
    dataset: string;
    year: string;
  }>;
  sources: CountryBriefingSource[];
  generatedAt: string;
}

export interface CorridorCommoditySlice {
  name: string;
  sharePct: number;
  category: 'Energy' | 'Minerals' | 'Agriculture' | 'Manufactured' | 'High-Tech' | 'Digital';
}

export interface FlowCorridor {
  id: string;
  name: string;
  kind: FlowModalityKind;
  subtitle: string;
  capacityLabel: string;
  annualTradeValueUsdBillions: number;
  annualTradeValueLabel: string;
  annualVolumeLabel: string;
  commodities: CorridorCommoditySlice[];
  keyHubs: string[];
  chokepointNote: string;
  source: string;
  waypoints: Array<[number, number]>; // [lon, lat]
  colorHex: string;
  /** Optional IATA city/airport pair code (e.g. "JNB ↔ LHR") for commercial aviation corridors. */
  iataPair?: string;
  /** Great-circle flight distance in kilometers (public ICAO/IATA data). */
  distanceKm?: number;
  /** Typical nonstop commercial flight duration (e.g. "11h 15m"). */
  typicalFlightTime?: string;
  /** Major scheduled airlines operating this public corridor. */
  airlines?: string[];
  /** Whether this corridor is featured in the homepage live globe showcase. */
  featuredOnLanding?: boolean;
}

export type HumanInterestCategory =
  | 'Humanitarian & Relief'
  | 'Climate & Nature'
  | 'Culture & Heritage'
  | 'Health & Youth'
  | 'Civic & Society';

export interface HumanInterestStory {
  id: string;
  title: string;
  category: HumanInterestCategory;
  sourceName: string;
  publishedAt: string | null;
  summary: string;
  url: string;
}

export interface CountryHumanInterestData {
  iso3: string;
  countryName: string;
  stories: HumanInterestStory[];
  reliefWebCount: number;
  newsCount: number;
  culturalHighlights: string[];
  sources: CountryBriefingSource[];
  fetchedAt: string;
}

export interface UniversalSearchSuggestion {
  id: string;
  kind: 'country' | 'places' | 'sector' | 'ai' | 'trends' | 'human-interest' | 'simulator' | 'industry-explorer' | 'radio';
  title: string;
  subtitle: string;
  country: CountryMetadata;
  targetTab?: DrawerTab;
  targetSector?: IndustrySectorId;
  openIndustryExplorer?: boolean;
  badgeText?: string;
}

export type SharePanel =
  | 'compare'
  | 'sources'
  | 'weather'
  | 'tv'
  | 'industries'
  | 'radio'
  | 'desk'
  | 'planet-lab';

export interface DeepLinkState {
  country?: string | null;
  tab?: DrawerTab;
  sector?: IndustrySectorId;
  subSector?: string;
  horizon?: TimeHorizon;
  metric?: ChoroplethMetricKey;
  mapType?: MapTypeId;
  region?: RegionFocus;
  projection?: ProjectionMode;
  /** Display appearance. `photoreal` is the Satellite mode. */
  theme?: VisualTheme;
  shipping?: boolean;
  air?: boolean;
  rail?: boolean;
  cables?: boolean;
  /** Subregion filter. Omitted when it is All. */
  subregion?: string;
  zoom2d?: number;
  panX?: number;
  panY?: number;
  rotLambda?: number;
  rotPhi?: number;
  zoom3d?: number;
  /** Up to three ISO3 codes pinned for compare. */
  compare?: string[];
  panel?: SharePanel;
  /** Country is selected but the drawer is closed. */
  drawerClosed?: boolean;
  /** Simulator year, when it is not the default. */
  simYear?: number;
  /** Kid Explorer Mode toggle from direct entry or shared link. */
  kid?: boolean;
  /** Play the full Solar System -> Globe Assembly intro ending on the deep-linked country. */
  intro?: boolean;
  /** Optional trade/aviation corridor ID to focus and inspect on load. */
  corridor?: string;
}

export type WeatherDisruptionCategory =
  | 'storm'
  | 'flood'
  | 'wildfire'
  | 'volcano'
  | 'drought'
  | 'earthquake'
  | 'ice';

export type WeatherDisruptionSeverity = 'red' | 'orange' | 'advisory';

export interface WeatherDisruptionEvent {
  id: string;
  title: string;
  category: WeatherDisruptionCategory;
  categoryLabel: string;
  severity: WeatherDisruptionSeverity;
  coordinates: [number, number]; // [lon, lat]
  track?: Array<[number, number]>; // Optional chronological track [lon, lat][]
  magnitudeLabel: string | null;
  countryHint: string | null;
  summary: string;
  sourceName: 'NASA EONET' | 'GDACS (UN/EC)' | 'USGS';
  sourceUrl: string;
  updatedAt: string;
}

export interface GlobalWeatherDisruptionsPayload {
  events: WeatherDisruptionEvent[];
  countsByCategory: Record<WeatherDisruptionCategory, number>;
  sourcesUsed: string[];
  fetchedAt: string;
}

export interface CountryWeatherWatch {
  level: 'normal' | 'advisory' | 'warning';
  headline: string;
  details: string[];
}

export type EncyclopediaSourceId =
  | 'grokipedia'
  | 'grokipedia-history'
  | 'wikipedia'
  | 'wikipedia-history'
  | 'wikivoyage'
  | 'worldbank-profile'
  | 'openalex-research'
  | 'wikidata-civic';

export interface EncyclopediaSection {
  id: string;
  level: 2 | 3;
  heading: string;
  paragraphs: string[];
}

export interface EncyclopediaArticle {
  source: EncyclopediaSourceId;
  providerName:
    | 'Grokipedia'
    | 'Wikipedia'
    | 'Wikivoyage'
    | 'World Bank Open Data'
    | 'OpenAlex Academic Index'
    | 'Wikidata Knowledge Graph';
  perspectiveLabel?: string;
  title: string;
  canonicalUrl: string;
  embeddableUrl: string | null;
  leadParagraphs: string[];
  sections: EncyclopediaSection[];
  historySectionId: string | null;
  wordCount: number;
  fetchedAt: string;
}

export type OceanTurmoilKind =
  | 'tsunami'
  | 'cyclone'
  | 'storm_surge'
  | 'marine_gale'
  | 'seismic_sea';

export interface OceanTurmoilEvent {
  id: string;
  title: string;
  kind: OceanTurmoilKind;
  coordinates: [number, number]; // [lon, lat]
  radiusDeg: number; // Angular influence radius in degrees (5–20)
  intensity: number; // 0.25–1.0
  hemisphere: 1 | -1; // +1 Northern (CCW cyclone), -1 Southern (CW cyclone)
  headline: string;
  summary: string;
  region: string;
  occurredAt: string; // ISO timestamp within last 24–48h
  /** Same instant as occurredAt, exposed so ocean rows can be aged like hazard alerts. */
  updatedAt: string;
  hoursAgo: number;
  sourceName: string;
  sourceUrl: string | null;
  isNewsInformed: boolean;
}

export interface OceanTurmoilPayload {
  events: OceanTurmoilEvent[];
  briefSummary: string;
  windowHours: number;
  sources: CountryBriefingSource[];
  sourcesUsed: string[];
  fetchedAt: string;
}

export interface ViewVisibilityConfig {
  // Map & 3D Globe visual layers
  oceanContours: boolean;
  hazards: boolean;
  heatmap: boolean;
  countryBorders: boolean;
  graticule: boolean;
  smallNationPins: boolean;
  atmosphereClouds: boolean;
  // On-screen view panels & chrome
  layersPanel: boolean;
  rightControls: boolean;
  bottomDock: boolean;
  countryLiveFeed: boolean;
  tradeInspector: boolean;
  mapHints: boolean;
}

export type OfficialAgencyId =
  | 'WHO'
  | 'IMF'
  | 'UNSD'
  | 'WORLD_BANK'
  | 'ILO'
  | 'UNESCO'
  | 'FAO'
  | 'ITU'
  | 'UN_OCHA'
  | 'OPEN_METEO';

export interface OfficialStatMetric {
  id: string;
  label: string;
  domain: 'health' | 'fiscal' | 'un_sdg' | 'demographics' | 'labor' | 'climate';
  value: number | null;
  unit: string;
  displayValue: string | null;
  collectedYear: number | null;
  collectedDateLabel: string | null;
  agency: string;
  agencyShort: string;
  dataset: string;
  indicatorCode: string;
  sourceUrl: string;
}

export interface OfficialAgencyStatus {
  id: OfficialAgencyId;
  name: string;
  shortName: string;
  status: 'ok' | 'partial' | 'unavailable';
  metricsFound: number;
  sourceUrl: string;
}

export interface CountryOfficialStatsPayload {
  iso3: string;
  m49Code: string | null;
  fetchedAt: string;
  agencies: OfficialAgencyStatus[];
  metrics: OfficialStatMetric[];
}

export type LiveFeedSubject =
  | 'overview'
  | 'economy'
  | 'health-un'
  | 'ai-trends'
  | 'sectors'
  | 'human-interest'
  | 'labor'
  | 'demographics'
  | 'weather'
  | 'tourism'
  | 'leisure'
  | 'social'
  | 'sports';

export interface CountryLiveFeedItem {
  id: string;
  subject: LiveFeedSubject;
  subjectLabel: string;
  headline: string;
  detail?: string | null;
  sourceName: string;
  collectedAtLabel: string;
  targetTab: DrawerTab;
  targetSectorId?: IndustrySectorId;
  url?: string | null;
  kind:
    | 'news'
    | 'official'
    | 'humanitarian'
    | 'weather'
    | 'tourism'
    | 'leisure'
    | 'social'
    | 'sports';
}

export interface CountryLiveFeedPayload {
  iso3: string;
  countryName: string;
  fetchedAt: string;
  sourcesUsed: string[];
  items: CountryLiveFeedItem[];
}

export interface AtlasCameraState {
  projectionMode: ProjectionMode;
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  /** Pan offset normalized by viewport width/height so viewpoints restore accurately across window sizes */
  pan2dNorm: { x: number; y: number };
  zoom2d: number;
  rotation3d: [number, number, number];
  zoom3d: number;
  globeAutoSpin: boolean;
}

export interface AtlasBookmarkLayers {
  visualTheme: VisualTheme;
  photorealOverlayOpacity: number;
  activeMetric: ChoroplethMetricKey;
  activeMapType?: MapTypeId;
  particleLayers: MapParticleLayers;
  viewVisibility: ViewVisibilityConfig;
}

export interface AtlasBookmark {
  id: string;
  name: string;
  createdAt: string;
  screenshotDataUrl: string | null;
  camera: AtlasCameraState;
  layers: AtlasBookmarkLayers;
  selectedIso3: string | null;
}

export type YouTubeNewsContextKind =
  | 'country'
  | 'corridor'
  | 'disruption'
  | 'turmoil'
  | 'region';

export type YouTubeContentPerspective =
  | 'all'
  | 'news'
  | 'tourism'
  | 'leisure'
  | 'social'
  | 'economy'
  | 'sports';

export interface YouTubeNewsContext {
  id: string;
  areaName: string;
  subtitle?: string;
  kind: YouTubeNewsContextKind;
  iso3?: string;
  region?: string;
  queryOverride?: string;
  perspective?: YouTubeContentPerspective;
}

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channelName: string;
  channelId: string | null;
  publishedText: string;
  durationText: string | null;
  viewCountText: string | null;
  thumbnailUrl: string;
  isLive: boolean;
  sourceKind: 'search' | 'channel';
  perspective?: Exclude<YouTubeContentPerspective, 'all'>;
}

export interface YouTubeNewsChannel {
  channelId: string;
  name: string;
  scopeLabel: string;
  regionTag: string;
  iso3Matches?: string[];
  regionMatches?: string[];
}

export interface YouTubeNewsPayload {
  contextKey: string;
  areaName: string;
  kind: YouTubeNewsContextKind;
  perspective?: YouTubeContentPerspective;
  query: string;
  videos: YouTubeVideoItem[];
  channelVideos: YouTubeVideoItem[];
  channels: YouTubeNewsChannel[];
  fetchedAt: string;
}

export interface CountryIndustrialSnapshot {
  gdpUsd: IndicatorPoint | null;
  gdpPerCapitaUsd: IndicatorPoint | null;
  gdpGrowthPct: IndicatorPoint | null;
  mfgValueAddedUsd: IndicatorPoint | null;
  mfgShareGdpPct: IndicatorPoint | null;
  mfgGrowthPct: IndicatorPoint | null;
  indShareGdpPct: IndicatorPoint | null;
  indGrowthPct: IndicatorPoint | null;
  agrShareGdpPct: IndicatorPoint | null;
  agrGrowthPct: IndicatorPoint | null;
  srvShareGdpPct: IndicatorPoint | null;
  srvGrowthPct: IndicatorPoint | null;
  merchExportsUsd: IndicatorPoint | null;
  serviceExportsUsd: IndicatorPoint | null;
  mfgExportsPctMerch: IndicatorPoint | null;
  highTechExportsUsd: IndicatorPoint | null;
  highTechExportsPctMfg: IndicatorPoint | null;
  fuelExportsPctMerch: IndicatorPoint | null;
  oresMetalsExportsPctMerch: IndicatorPoint | null;
  foodExportsPctMerch: IndicatorPoint | null;
  ictServiceExportsUsd: IndicatorPoint | null;
  ictServiceExportsPct: IndicatorPoint | null;
  transportServiceExportsPct: IndicatorPoint | null;
  tourismReceiptsUsd: IndicatorPoint | null;
  exportsPctGdp: IndicatorPoint | null;
  importsPctGdp: IndicatorPoint | null;
  fdiNetInflowsPctGdp: IndicatorPoint | null;
  capitalFormationPctGdp: IndicatorPoint | null;
  naturalResourceRentsPctGdp: IndicatorPoint | null;
  mineralRentsPctGdp: IndicatorPoint | null;
  healthSpendPctGdp: IndicatorPoint | null;
  educationSpendPctGdp: IndicatorPoint | null;
  militarySpendPctGdp: IndicatorPoint | null;
  electricityAccessPct: IndicatorPoint | null;
  renewableEnergyPct: IndicatorPoint | null;
  internetUsersPct: IndicatorPoint | null;
  totalLaborForce: IndicatorPoint | null;
  unemploymentPct: IndicatorPoint | null;
  indEmploymentPct: IndicatorPoint | null;
  agrEmploymentPct: IndicatorPoint | null;
  srvEmploymentPct: IndicatorPoint | null;
}

export interface IndustrySnapshotsPayload {
  snapshotsByIso3: Record<string, CountryIndustrialSnapshot>;
  catalogUpdated: string | null;
  failedCodes: WorldBankIndicatorCode[];
  fetchedAt: string;
}

export interface RadioStation {
  id: string;
  rank: number;
  name: string;
  streamUrl: string;
  homepageUrl: string | null;
  faviconUrl: string | null;
  countryCode: string;
  countryName: string;
  state: string | null;
  language: string | null;
  codec: string;
  bitrateKbps: number | null;
  tags: string[];
  votes: number;
  clickCount: number;
  isHttps: boolean;
  needsProxy: boolean;
}

export interface CountryRadioPayload {
  iso2: string;
  iso3: string;
  countryName: string;
  stations: RadioStation[];
  source: 'radio-browser' | 'curated-fallback';
  fetchedAt: string;
}

export type RadioPlaybackStatus =
  | 'idle'
  | 'loading'
  | 'connecting'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'error';

export interface PublicPlaceItem {
  id: string;
  name: string;
  category: string;
  address: string;
  summary: string | null;
  lat: number;
  lng: number;
  source: 'openstreetmap' | 'wikipedia' | 'combined';
  osmUrl: string;
  wikipediaUrl: string | null;
}

export interface CountryPublicPlacesPayload {
  countryName: string;
  capital: string;
  iso2: string;
  topic: string;
  query: string;
  center: { lat: number; lng: number } | null;
  places: PublicPlaceItem[];
  sourcesUsed: string[];
  generatedAt: string;
}







