import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FeatureCollection, Geometry } from 'geojson';
import { Eye } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { CHOROPLETH_METRICS } from './data/africaConstants';
import { lookupLandingCountryByIso3 } from './utils/landingCountrySearch';
import {
  clearLiveDataCache,
  fetchCountriesMetadata,
  fetchCountryAiIntelligence,
  fetchCountryBriefing,
  fetchCountryDossier,
  fetchCountryFullIndicators,
  fetchCountryHumanInterest,
  fetchCountryLiveFeed,
  fetchCountryOfficialStats,
  fetchCountrySectorReport,
  fetchCountryTrendsSentiment,
  fetchGlobalWeatherDisruptions,
  fetchIndustrySnapshotsBatch,
  fetchOceanTurmoil,
  fetchOverviewMetricsBatch,
  fetchSectorWorkforceProfile,
  fetchWorldAtlasFeatures,
  type WorldFeatureProperties,
} from './services/dataService';
import type {
  AtlasBookmark,
  ChoroplethMetricKey,
  CountryAiIntelligence,
  CountryBriefing,
  CountryDossierData,
  CountryFullIndicators,
  CountryHumanInterestData,
  CountryIndustrialSnapshot,
  CountryLiveFeedItem,
  CountryLiveFeedPayload,
  CountryMetadata,
  CountryOfficialStatsPayload,
  CountryOverviewMetrics,
  CountrySectorReport,
  CountryTrendsSentiment,
  AtlasCameraState,
  DrawerTab,
  EncyclopediaSourceId,
  FlowCorridor,
  GlobalWeatherDisruptionsPayload,
  IndustrySectorId,
  MapParticleLayers,
  MapTypeId,
  MapTypeSubOptions,
  OceanTurmoilEvent,
  OceanTurmoilPayload,
  ProjectionMode,
  RegionFocus,
  SectorWorkforceProfile,
  SubregionFilter,
  TimeHorizon,
  UniversalSearchSuggestion,
  ViewVisibilityConfig,
  VisualTheme,
  WeatherDisruptionEvent,
  YouTubeNewsContext,
} from './types/atlas';
import { DEFAULT_MAP_TYPE_SUB_OPTIONS } from './data/mapTypes';
import {
  computeChoroplethScale,
  computeContinentalAverages,
  computeRegionRank,
  computeRegionalSummary,
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  getOverviewMetricPoint,
  getTopRankedCountries,
  matchesRegionFocus,
  pickNextDiscoveryCountry,
} from './utils/atlasMath';
import {
  buildDeepLinkSearchParams,
  parseDeepLinkSearchParams,
} from './utils/intelligenceUtils';
import {
  MAX_SAVED_BOOKMARKS,
  buildDefaultBookmarkName,
  loadBookmarksFromStorage,
  saveBookmarksToStorage,
} from './utils/bookmarks';
import type { AtlasMapHandle } from './components/AtlasMap';
import { lazyWithRetry } from './utils/lazyWithRetry';

const AtlasMap = lazyWithRetry(() =>
  import('./components/AtlasMap').then((module) => ({ default: module.AtlasMap }))
);
import { SolarIntroPending } from './components/SolarIntroPending';
import { TopBar } from './components/TopBar';
import { MapControlsHud } from './components/MapControlsHud';
import { MapTypeGallery } from './components/MapTypeGallery';
import { MapLegend } from './components/MapLegend';
import { MobileCommandDock } from './components/MobileCommandDock';
import { TradeChannelInspector } from './components/TradeChannelInspector';
import { ContinentalSummaryBar } from './components/ContinentalSummaryBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { GlobalRadioTuner } from './components/GlobalRadioTuner';
import { DailyDeskModal } from './components/DailyDeskModal';
import { NoviceQuickGuide, QuickHelpDialog } from './components/NoviceQuickGuide';
import {
  loadPinnedCountries,
  loadRecentCountries,
  recordRecentCountry,
  savePinnedCountries,
  togglePinnedCountry,
} from './utils/dailyDesk';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useRadioPlayer } from './hooks/useRadioPlayer';
import {
  inspectOfflineAtlasStatus,
  warmOfflineAtlasCache,
  type OfflineAtlasCacheStatus,
} from './utils/offlineAtlasCache';
import { describeMetricFreshness, summarizeMetricYears } from './utils/dataVintage';
import { shouldPreferLiteMap } from './utils/devicePerformance';
import {
  INITIAL_ATLAS_OVERLAY_STATE,
  computeDesktopHudClearance,
  computeMobileFloatingOffsets,
  dismissTransientOverlays,
  openTopPopover,
  shouldDimOrYieldSpatialHud,
  toggleLegendPanel,
  toggleMapGalleryPanel,
  toggleMobileSheet,
  toggleRadioExpanded,
  toggleStudioPanel,
  toggleSummaryLeaders,
  toggleWeatherPanel,
  type AtlasOverlayState,
  type MobileSheetId,
  type TopBarPopoverId,
} from './utils/atlasPanels';

const CountryDrawer = lazyWithRetry(() =>
  import('./components/CountryDrawer').then((module) => ({ default: module.CountryDrawer }))
);
const CompareModal = lazyWithRetry(() =>
  import('./components/CompareModal').then((module) => ({ default: module.CompareModal }))
);
const IndustryExplorerModal = lazyWithRetry(() =>
  import('./components/IndustryExplorerModal').then((module) => ({
    default: module.IndustryExplorerModal,
  }))
);
const SourcesModal = lazyWithRetry(() =>
  import('./components/SourcesModal').then((module) => ({ default: module.SourcesModal }))
);
const WeatherDisruptionsPanel = lazyWithRetry(() =>
  import('./components/WeatherDisruptionsPanel').then((module) => ({
    default: module.WeatherDisruptionsPanel,
  }))
);
const InAppResearchWindow = lazyWithRetry(() =>
  import('./components/InAppResearchWindow').then((module) => ({
    default: module.InAppResearchWindow,
  }))
);
const MetricFlowPopup = lazyWithRetry(() =>
  import('./components/MetricFlowPopup').then((module) => ({ default: module.MetricFlowPopup }))
);
const CountryLiveFeedBar = lazyWithRetry(() =>
  import('./components/CountryLiveFeedBar').then((module) => ({
    default: module.CountryLiveFeedBar,
  }))
);
const YouTubeMiniPlayer = lazyWithRetry(() =>
  import('./components/YouTubeMiniPlayer').then((module) => ({
    default: module.YouTubeMiniPlayer,
  }))
);
const AtlasGamesModal = lazyWithRetry(() =>
  import('./components/AtlasGamesModal').then((module) => ({
    default: module.AtlasGamesModal,
  }))
);
const KidExplorerBar = lazyWithRetry(() =>
  import('./components/KidExplorerBar').then((module) => ({
    default: module.KidExplorerBar,
  }))
);
const KidCountryCard = lazyWithRetry(() =>
  import('./components/KidCountryCard').then((module) => ({
    default: module.KidCountryCard,
  }))
);
const KidPlanetLabModal = lazyWithRetry(() =>
  import('./components/KidPlanetLabModal').then((module) => ({
    default: module.KidPlanetLabModal,
  }))
);
import {
  loadKidEarthPledges,
  loadLearningDepth,
  saveKidEarthPledges,
  saveLearningDepth,
  type EarthFeatureDestination,
  type LearningDepth,
  type PlanetLabTab,
} from './utils/kidPlanetLab';
import type { AtlasGameTab } from './components/AtlasGamesModal';
import type { YouTubePlayerDisplayMode } from './components/YouTubeMiniPlayer';
import type { SubIndustryDefinition } from './data/industryIntelligence';
import { getRegionLabel } from './data/continents';
import { getActiveCorridors } from './utils/corridorAnalytics';
import { buildMergedCountryLiveFeed } from './utils/officialSources';
import { findNearbyDisruptions } from './utils/weatherDisruptions';
import { popoverZoomVariants } from './utils/motionPresets';
import { resolveCountrySelectionPresentation } from './utils/drawerMetricLayout';
import {
  loadKidModePreference,
  loadKidPassportStamps,
  loadKidQuizStars,
  saveKidModePreference,
  saveKidPassportStamps,
  saveKidQuizStars,
} from './utils/kidMode';
import { playStampChime } from './utils/arcadeAudio';

const THEME_STORAGE_KEY = 'terrapulse_visual_theme_v1';
const REDUCED_TRANSPARENCY_KEY = 'terrapulse_reduced_transparency_v1';
const VIEW_VISIBILITY_KEY = 'lefatshe_view_visibility_v2';
const NOVICE_GUIDE_DISMISSED_KEY = 'lefatshe_novice_guide_dismissed_v1';
const THEME_CYCLE: VisualTheme[] = ['dark', 'light', 'photoreal'];

const DEFAULT_VIEW_VISIBILITY: ViewVisibilityConfig = {
  oceanContours: true,
  hazards: true,
  heatmap: true,
  countryBorders: true,
  graticule: true,
  smallNationPins: true,
  atmosphereClouds: true,
  layersPanel: true,
  rightControls: true,
  bottomDock: true,
  countryLiveFeed: false,
  tradeInspector: true,
  mapHints: false,
};

function readInitialTheme(): VisualTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'photoreal') {
      return saved;
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return 'dark';
}

function readInitialReducedTransparency(): boolean {
  try {
    return localStorage.getItem(REDUCED_TRANSPARENCY_KEY) === 'true';
  } catch {
    return false;
  }
}

function readInitialViewVisibility(): ViewVisibilityConfig {
  try {
    const raw = localStorage.getItem(VIEW_VISIBILITY_KEY);
    if (!raw) return DEFAULT_VIEW_VISIBILITY;
    const parsed = JSON.parse(raw) as Partial<ViewVisibilityConfig>;
    return {
      ...DEFAULT_VIEW_VISIBILITY,
      ...(typeof parsed === 'object' && parsed !== null ? parsed : {}),
    };
  } catch {
    return DEFAULT_VIEW_VISIBILITY;
  }
}

export default function App() {
  const initialDeepLink = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseDeepLinkSearchParams(window.location.search)
        : {},
    []
  );

  const pendingDeepLinkCountryRef = useRef<string | null>(initialDeepLink.country ?? null);
  const atlasMapRef = useRef<AtlasMapHandle>(null);
  const bookmarkNoticeTimerRef = useRef<number | null>(null);
  const attemptedAiRef = useRef<Set<string>>(new Set());
  const attemptedTrendsRef = useRef<Set<string>>(new Set());
  const attemptedWorkforceRef = useRef<Set<string>>(new Set());
  const attemptedHumanInterestRef = useRef<Set<string>>(new Set());

  const [worldFeatures, setWorldFeatures] = useState<
    FeatureCollection<Geometry, WorldFeatureProperties> | null
  >(null);
  const [countries, setCountries] = useState<CountryMetadata[]>([]);
  const [hasLoadedGlobalMeta, setHasLoadedGlobalMeta] = useState(false);

  const [overviewByIso3, setOverviewByIso3] = useState<Record<string, CountryOverviewMetrics>>({});
  const [indicatorsByIso3, setIndicatorsByIso3] = useState<Record<string, CountryFullIndicators>>(
    {}
  );
  const [loadingIndicatorsIso3, setLoadingIndicatorsIso3] = useState<Record<string, boolean>>({});

  const [dossiersByIso3, setDossiersByIso3] = useState<Record<string, CountryDossierData>>({});
  const [loadingDossierIso3, setLoadingDossierIso3] = useState<Record<string, boolean>>({});

  // Multi-agency official statistics (WHO GHO, UNSD SDG, IMF WEO) & live bottom Country Feed
  const [officialStatsByIso3, setOfficialStatsByIso3] = useState<
    Record<string, CountryOfficialStatsPayload>
  >({});
  const [loadingOfficialStatsIso3, setLoadingOfficialStatsIso3] = useState<Record<string, boolean>>(
    {}
  );
  const [liveFeedByIso3, setLiveFeedByIso3] = useState<Record<string, CountryLiveFeedPayload>>({});
  const [loadingLiveFeedIso3, setLoadingLiveFeedIso3] = useState<Record<string, boolean>>({});

  const [briefingsByIso3, setBriefingsByIso3] = useState<Record<string, CountryBriefing>>({});
  const [loadingBriefingIso3, setLoadingBriefingIso3] = useState<Record<string, boolean>>({});
  const [briefingErrorByIso3, setBriefingErrorByIso3] = useState<Record<string, string | null>>({});

  const [sectorReportsByKey, setSectorReportsByKey] = useState<Record<string, CountrySectorReport>>(
    {}
  );
  const [loadingSectorKeys, setLoadingSectorKeys] = useState<Record<string, boolean>>({});
  const [sectorErrorsByKey, setSectorErrorsByKey] = useState<Record<string, string | null>>({});

  // AI Penetration, Tech/Business Trends & Sentiment, Human Interest, and Sector Workforce state
  const [aiIntelByIso3, setAiIntelByIso3] = useState<Record<string, CountryAiIntelligence>>({});
  const [loadingAiIso3, setLoadingAiIso3] = useState<Record<string, boolean>>({});
  const [aiErrorByIso3, setAiErrorByIso3] = useState<Record<string, string | null>>({});

  const [trendsByKey, setTrendsByKey] = useState<Record<string, CountryTrendsSentiment>>({});
  const [loadingTrendsKeys, setLoadingTrendsKeys] = useState<Record<string, boolean>>({});
  const [trendsErrorByKey, setTrendsErrorByKey] = useState<Record<string, string | null>>({});

  const [humanInterestByIso3, setHumanInterestByIso3] = useState<
    Record<string, CountryHumanInterestData>
  >({});
  const [loadingHumanInterestIso3, setLoadingHumanInterestIso3] = useState<
    Record<string, boolean>
  >({});
  const [humanInterestErrorByIso3, setHumanInterestErrorByIso3] = useState<
    Record<string, string | null>
  >({});

  const [workforceByKey, setWorkforceByKey] = useState<Record<string, SectorWorkforceProfile>>({});
  const [loadingWorkforceKeys, setLoadingWorkforceKeys] = useState<Record<string, boolean>>({});
  const [workforceErrorByKey, setWorkforceErrorByKey] = useState<Record<string, string | null>>(
    {}
  );

  const [visualTheme, setVisualTheme] = useState<VisualTheme>(() => {
    if (initialDeepLink.theme) return initialDeepLink.theme;
    if (initialDeepLink.kid === true) return 'light';
    return readInitialTheme();
  });
  const [reducedTransparency, setReducedTransparency] = useState<boolean>(
    readInitialReducedTransparency
  );
  const [photorealOverlayOpacity, setPhotorealOverlayOpacity] = useState(0.28);
  const [globeAutoSpin, setGlobeAutoSpin] = useState(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('spin') === '0') return false;
    if (params.get('spin') === '1') return true;
    if (initialDeepLink.country || initialDeepLink.panel) return false;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !prefersReduced;
  });
  const [cinematicFlyover, setCinematicFlyover] = useState(false);

  const [regionFocus, setRegionFocus] = useState<RegionFocus>(
    initialDeepLink.region ?? 'global'
  );
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );
  const [isTablet, setIsTablet] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches
      : false
  );
  const [subregion, setSubregion] = useState<SubregionFilter>(
    (initialDeepLink.subregion as SubregionFilter) || 'All'
  );
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>(
    initialDeepLink.projection ?? (shouldPreferLiteMap() ? '2d' : '3d')
  );
  const [activeMetric, setActiveMetric] = useState<ChoroplethMetricKey>(
    initialDeepLink.metric ?? 'gdp'
  );
  const [activeMapType, setActiveMapType] = useState<MapTypeId>(
    initialDeepLink.mapType ?? 'choropleth'
  );
  const [mapSubOptions, setMapSubOptions] = useState<MapTypeSubOptions>(
    DEFAULT_MAP_TYPE_SUB_OPTIONS
  );
  const [particleLayers, setParticleLayers] = useState<MapParticleLayers>({
    shippingLanes: Boolean(initialDeepLink.shipping),
    airRoutes: initialDeepLink.corridor
      ? true
      : initialDeepLink.air !== undefined
        ? initialDeepLink.air
        : true,
    railCorridors: Boolean(initialDeepLink.rail),
    internetCables: Boolean(initialDeepLink.cables),
  });
  const [selectedCorridorId, setSelectedCorridorId] = useState<string | null>(
    initialDeepLink.corridor ?? null
  );

  // Unified View Visibility, Focus Mode, Map Legend, Topo Waves & Weather Disruptions state
  const [viewVisibility, setViewVisibility] = useState<ViewVisibilityConfig>(
    readInitialViewVisibility
  );
  const [focusMode, setFocusMode] = useState(false);
  const [dailyDeskOpen, setDailyDeskOpen] = useState(initialDeepLink.panel === 'desk');
  const [pinnedIso3s, setPinnedIso3s] = useState<string[]>(() =>
    typeof window !== 'undefined' ? loadPinnedCountries() : ['ZAF', 'GBR', 'USA', 'JPN']
  );
  const [recentIso3s, setRecentIso3s] = useState<string[]>(() =>
    typeof window !== 'undefined' ? loadRecentCountries() : []
  );
  const handleTogglePinCountry = useCallback((iso3: string) => {
    setPinnedIso3s((prev) => {
      const next = togglePinnedCountry(prev, iso3);
      savePinnedCountries(next);
      return next;
    });
  }, []);
  const initialAutostartSkipRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1'
  );
  const [solarIntroActive, setSolarIntroActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const initProj = initialDeepLink.projection ?? '3d';
    if (initProj !== '3d') return false;
    if (initialDeepLink.panel) return false;
    if (initialDeepLink.country && !initialDeepLink.intro) return false;
    if (initialAutostartSkipRef.current) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
  });
  const [introArrivalPending, setIntroArrivalPending] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const initProj = initialDeepLink.projection ?? '3d';
    if (initProj !== '3d') return false;
    if (!initialDeepLink.country || !initialDeepLink.intro || initialDeepLink.panel) return false;
    if (initialAutostartSkipRef.current) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
  });
  const [hudRevealReady, setHudRevealReady] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const initProj = initialDeepLink.projection ?? '3d';
    if (initProj !== '3d') return true;
    if (initialDeepLink.panel) return true;
    if (initialDeepLink.country && !initialDeepLink.intro) return true;
    if (new URLSearchParams(window.location.search).get('autostart') === '1') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
    return false;
  });
  const hudSuppressed = focusMode || !hudRevealReady;

  // Safety guard: ensure a landing-page targeted country intro always reveals the searched country
  useEffect(() => {
    if (!introArrivalPending) return;
    const timer = window.setTimeout(() => {
      setIntroArrivalPending(false);
      setSolarIntroActive(false);
      setHudRevealReady(true);
    }, 12_500);
    return () => window.clearTimeout(timer);
  }, [introArrivalPending]);
  const [legendVisible, setLegendVisible] = useState(true);
  const showOceanWaves = viewVisibility.oceanContours;
  const showWeatherDisruptions = viewVisibility.hazards;

  const isOnline = useOnlineStatus();
  const radio = useRadioPlayer(isOnline);
  const [offlineCacheStatus, setOfflineCacheStatus] = useState<OfflineAtlasCacheStatus>({
    supported: typeof window !== 'undefined' && 'serviceWorker' in navigator && typeof caches !== 'undefined',
    swActive: false,
    geometryCached: false,
    metadataCached: false,
    overviewCached: false,
    countryEntriesCount: 0,
    isReady: false,
  });
  const [isWarmingOfflineCache, setIsWarmingOfflineCache] = useState(false);

  const handleWarmOfflineCache = useCallback(async () => {
    setIsWarmingOfflineCache(true);
    try {
      const next = await warmOfflineAtlasCache(true);
      setOfflineCacheStatus(next);
    } finally {
      setIsWarmingOfflineCache(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void inspectOfflineAtlasStatus().then((status) => {
      if (active) setOfflineCacheStatus(status);
    });
    const timer = window.setTimeout(() => {
      void inspectOfflineAtlasStatus().then((status) => {
        if (active) setOfflineCacheStatus(status);
      });
    }, 3200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOnline]);

  // Saved 2D/3D camera viewpoint & layer bookmarks persisted in localStorage
  const [bookmarks, setBookmarks] = useState<AtlasBookmark[]>(() => loadBookmarksFromStorage());
  const [activeBookmarkId, setActiveBookmarkId] = useState<string | null>(null);
  const [isCapturingBookmark, setIsCapturingBookmark] = useState(false);
  const [bookmarkNotice, setBookmarkNotice] = useState<string | null>(null);

  const [weatherDisruptionsPayload, setWeatherDisruptionsPayload] =
    useState<GlobalWeatherDisruptionsPayload | null>(null);
  const [loadingWeatherDisruptions, setLoadingWeatherDisruptions] = useState(false);
  const [oceanTurmoilPayload, setOceanTurmoilPayload] = useState<OceanTurmoilPayload | null>(null);
  const [loadingOceanTurmoil, setLoadingOceanTurmoil] = useState(false);
  const [overlayState, setOverlayState] = useState<AtlasOverlayState>(() => {
    const wantsWeather = initialDeepLink.panel === 'weather';
    const mobileInit =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 767px)').matches
        : false;
    return {
      ...INITIAL_ATLAS_OVERLAY_STATE,
      weatherOpen: wantsWeather,
      mobileSheet: wantsWeather && mobileInit ? 'weather' : 'none',
    };
  });
  const [weatherPanelEverOpened, setWeatherPanelEverOpened] = useState(
    initialDeepLink.panel === 'weather'
  );
  useEffect(() => {
    if (overlayState.weatherOpen || overlayState.mobileSheet === 'weather') {
      setWeatherPanelEverOpened(true);
    }
  }, [overlayState.weatherOpen, overlayState.mobileSheet]);
  const [selectedDisruptionId, setSelectedDisruptionId] = useState<string | null>(null);
  const [selectedTurmoilId, setSelectedTurmoilId] = useState<string | null>(null);
  const [focusCoords, setFocusCoords] = useState<{
    lon: number;
    lat: number;
    seq: number;
    label?: string;
  } | null>(null);
  const [researchWindow, setResearchWindow] = useState<{
    open: boolean;
    country: CountryMetadata | null;
    source: EncyclopediaSourceId;
  }>({ open: false, country: null, source: 'wikipedia' });
  const [lastCountrySyncByIso3, setLastCountrySyncByIso3] = useState<Record<string, number>>({});

  const [selectedIso3, setSelectedIso3] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(
    Boolean(initialDeepLink.country) && !initialDeepLink.drawerClosed
  );
  const [flowPopup, setFlowPopup] = useState<{
    open: boolean;
    metric: ChoroplethMetricKey;
  }>({ open: false, metric: initialDeepLink.metric ?? 'gdp' });
  const [activeDrawerTab, setActiveDrawerTab] = useState<DrawerTab>(
    initialDeepLink.tab ?? 'overview'
  );
  const [activeSectorId, setActiveSectorId] = useState<IndustrySectorId>(
    initialDeepLink.sector ?? 'all'
  );
  const [activeSubSectorId, setActiveSubSectorId] = useState<string | null>(
    initialDeepLink.subSector ?? null
  );
  const [trendsHorizon, setTrendsHorizon] = useState<TimeHorizon>(
    initialDeepLink.horizon ?? '30d'
  );

  const [compareSlots, setCompareSlots] = useState<
    [string | null, string | null, string | null]
  >([
    initialDeepLink.compare?.[0] ?? null,
    initialDeepLink.compare?.[1] ?? null,
    initialDeepLink.compare?.[2] ?? null,
  ]);
  const [compareOpen, setCompareOpen] = useState(initialDeepLink.panel === 'compare');
  const [industriesOpen, setIndustriesOpen] = useState(initialDeepLink.panel === 'industries');
  const [industrySnapshotsByIso3, setIndustrySnapshotsByIso3] = useState<
    Record<string, CountryIndustrialSnapshot>
  >({});
  const [loadingIndustrySnapshots, setLoadingIndustrySnapshots] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(initialDeepLink.panel === 'sources');
  const [kidMode, setKidMode] = useState<boolean>(() =>
    initialDeepLink.kid !== undefined ? initialDeepLink.kid : loadKidModePreference()
  );
  const [kidStamps, setKidStamps] = useState<string[]>(() => loadKidPassportStamps());
  const kidStampsRef = useRef<string[]>(kidStamps);
  kidStampsRef.current = kidStamps;
  const [kidQuizStars, setKidQuizStars] = useState<string[]>(() => loadKidQuizStars());
  const [kidEarthPledges, setKidEarthPledges] = useState<string[]>(() => loadKidEarthPledges());
  const [kidPlanetLabOpen, setKidPlanetLabOpen] = useState<boolean>(
    initialDeepLink.panel === 'planet-lab'
  );
  const [planetLabTab, setPlanetLabTab] = useState<PlanetLabTab>('inside');
  const [learningDepth, setLearningDepth] = useState<LearningDepth>(() =>
    loadLearningDepth(kidMode ? 'young' : 'researcher')
  );
  const [latestNewStampIso3, setLatestNewStampIso3] = useState<string | null>(null);
  const preKidThemeRef = useRef<VisualTheme | null>(null);
  const [gamesModal, setGamesModal] = useState<{ open: boolean; initialGame: AtlasGameTab }>({
    open: false,
    initialGame: 'sprint',
  });
  const [quickHelpOpen, setQuickHelpOpen] = useState(false);
  const [noviceGuideDismissed, setNoviceGuideDismissed] = useState<boolean>(() => {
    if (initialDeepLink.country || initialDeepLink.panel) return true;
    try {
      return localStorage.getItem(NOVICE_GUIDE_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const handleDismissNoviceGuide = useCallback(() => {
    setNoviceGuideDismissed(true);
    try {
      localStorage.setItem(NOVICE_GUIDE_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage write errors
    }
  }, []);

  // Draggable, minimizable, fullscreenable YouTube area news & local channels mini player
  const [youtubeOpen, setYoutubeOpen] = useState(initialDeepLink.panel === 'tv');
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [youtubeMode, setYoutubeMode] = useState<YouTubePlayerDisplayMode>('floating');
  const [youtubeContext, setYoutubeContext] = useState<YouTubeNewsContext | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdatedTs, setLastUpdatedTs] = useState<number | null>(null);
  const [wbCatalogUpdated, setWbCatalogUpdated] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deepLinkNotice, setDeepLinkNotice] = useState<string | null>(null);

  const [zoomCommand, setZoomCommand] = useState<{ seq: number; type: 'in' | 'out' | 'reset' }>({
    seq: 0,
    type: 'reset',
  });

  // Synchronize Tailwind v4 `.dark`, `data-theme`, and `data-reduced-transparency` on <html>
  useEffect(() => {
    const root = document.documentElement;
    const isDarkSurface = visualTheme === 'dark' || visualTheme === 'photoreal';
    root.classList.toggle('dark', isDarkSurface);
    root.setAttribute('data-theme', visualTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, visualTheme);
    } catch {
      // Ignore storage write errors
    }
  }, [visualTheme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-reduced-transparency', reducedTransparency ? 'true' : 'false');
    try {
      localStorage.setItem(REDUCED_TRANSPARENCY_KEY, reducedTransparency ? 'true' : 'false');
    } catch {
      // Ignore storage write errors
    }
  }, [reducedTransparency]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_VISIBILITY_KEY, JSON.stringify(viewVisibility));
    } catch {
      // Ignore storage write errors
    }
  }, [viewVisibility]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-kid-mode', kidMode ? 'true' : 'false');
    }
    saveKidModePreference(kidMode);
  }, [kidMode]);

  useEffect(() => {
    saveKidPassportStamps(kidStamps);
  }, [kidStamps]);

  useEffect(() => {
    saveKidQuizStars(kidQuizStars);
  }, [kidQuizStars]);

  useEffect(() => {
    saveKidEarthPledges(kidEarthPledges);
  }, [kidEarthPledges]);

  useEffect(() => {
    saveLearningDepth(learningDepth);
  }, [learningDepth]);

  const handleEarnKidQuizStar = useCallback((iso3: string) => {
    setKidQuizStars((prev) => {
      if (prev.includes(iso3)) return prev;
      playStampChime(true);
      return [iso3, ...prev];
    });
  }, []);

  const handleToggleKidEarthPledge = useCallback((pledgeId: string) => {
    setKidEarthPledges((prev) =>
      prev.includes(pledgeId) ? prev.filter((id) => id !== pledgeId) : [...prev, pledgeId]
    );
  }, []);

  const handleFlyToPlanetDestination = useCallback((dest: EarthFeatureDestination) => {
    setDrawerOpen(false);
    setSelectedIso3(null);
    setGlobeAutoSpin(false);
    setProjectionMode('3d');
    window.setTimeout(() => {
      atlasMapRef.current?.applyCameraState(
        {
          projectionMode: '3d',
          regionFocus: 'global',
          subregion: 'All',
          globeAutoSpin: false,
          rotation3d: [-dest.lonLat[0], -dest.lonLat[1], 0],
          zoom3d: dest.kind === 'ocean' ? 1.12 : dest.kind === 'tectonic' ? 1.52 : 1.38,
          zoom2d: 1.5,
          pan2dNorm: { x: 0, y: 0 },
        },
        dest.name
      );
    }, 60);
  }, []);

  // Automatically collect a World Explorer Passport stamp whenever a country is visited in Kid Mode
  useEffect(() => {
    if (!kidMode || !drawerOpen || !selectedIso3) return;
    if (kidStampsRef.current.includes(selectedIso3)) {
      setLatestNewStampIso3(null);
      return;
    }
    const nextStamps = [selectedIso3, ...kidStampsRef.current];
    kidStampsRef.current = nextStamps;
    setKidStamps(nextStamps);
    setLatestNewStampIso3(selectedIso3);
    playStampChime(true);
  }, [kidMode, drawerOpen, selectedIso3]);

  const closeAllModals = useCallback(() => {
    setDailyDeskOpen(false);
    setCompareOpen(false);
    setIndustriesOpen(false);
    setSourcesOpen(false);
    setKidPlanetLabOpen(false);
    setQuickHelpOpen(false);
    setGamesModal((prev) => (prev.open ? { ...prev, open: false } : prev));
    setFlowPopup((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const handleOpenQuickHelp = useCallback(() => {
    setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
    closeAllModals();
    setQuickHelpOpen(true);
  }, [isMobile, closeAllModals]);

  const handleOpenDailyDesk = useCallback(() => {
    setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
    closeAllModals();
    setDailyDeskOpen(true);
  }, [isMobile, closeAllModals]);

  const handleOpenCompare = useCallback(() => {
    setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
    closeAllModals();
    setCompareOpen(true);
  }, [isMobile, closeAllModals]);

  const handleOpenIndustries = useCallback(
    (sectorId?: IndustrySectorId, subSectorId?: string | null) => {
      setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
      closeAllModals();
      if (sectorId) {
        setActiveSectorId(sectorId);
        if (subSectorId !== undefined) setActiveSubSectorId(subSectorId);
      } else {
        setActiveSectorId((prev) => (prev === 'all' ? 'manufacturing' : prev));
      }
      setIndustriesOpen(true);
    },
    [isMobile, closeAllModals]
  );

  const handleOpenSources = useCallback(() => {
    setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
    closeAllModals();
    setSourcesOpen(true);
  }, [isMobile, closeAllModals]);

  // Keep <html> synced with active projection so document.body portals (TopBar menus, modals)
  // inherit 3D GPU-safe surface rules and never run backdrop-filter blur over live WebGL.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.projection = projectionMode;
    return () => {
      delete document.documentElement.dataset.projection;
    };
  }, [projectionMode]);

  const handleToggleKidMode = useCallback(() => {
    const next = !kidMode;
    setKidMode(next);
    if (next) {
      if (visualTheme !== 'light') {
        preKidThemeRef.current = visualTheme;
        setVisualTheme('light');
      }
      setOverlayState((o) => dismissTransientOverlays(o, isMobile));
      closeAllModals();
      setYoutubeOpen(false);
    } else if (preKidThemeRef.current) {
      setVisualTheme(preKidThemeRef.current);
      preKidThemeRef.current = null;
    }
  }, [kidMode, visualTheme, isMobile, closeAllModals]);

  const handleOpenGames = useCallback(
    (game: AtlasGameTab) => {
      setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
      closeAllModals();
      setGamesModal({ open: true, initialGame: game });
    },
    [isMobile, closeAllModals]
  );

  const handleOpenPlanetLab = useCallback(
    (tab?: PlanetLabTab) => {
      setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
      closeAllModals();
      if (tab) {
        setPlanetLabTab(tab);
      }
      setKidPlanetLabOpen(true);
    },
    [isMobile, closeAllModals]
  );

  const handleOpenFullDossierFromKidMode = useCallback(() => {
    setKidMode(false);
    if (preKidThemeRef.current) {
      setVisualTheme(preKidThemeRef.current);
      preKidThemeRef.current = null;
    }
    setDrawerOpen(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqTablet = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const onMobileChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    const onTabletChange = (event: MediaQueryListEvent) => setIsTablet(event.matches);
    setIsMobile(mqMobile.matches);
    setIsTablet(mqTablet.matches);
    mqMobile.addEventListener('change', onMobileChange);
    mqTablet.addEventListener('change', onTabletChange);
    return () => {
      mqMobile.removeEventListener('change', onMobileChange);
      mqTablet.removeEventListener('change', onTabletChange);
    };
  }, []);

  const weatherPanelOpen = isMobile
    ? overlayState.mobileSheet === 'weather'
    : overlayState.weatherOpen;
  const studioOpen = isMobile
    ? overlayState.mobileSheet === 'layers'
    : overlayState.studioOpen;
  const mapGalleryOpen = isMobile
    ? overlayState.mobileSheet === 'maps'
    : overlayState.mapGalleryOpen;
  const legendExpanded = isMobile
    ? overlayState.mobileSheet === 'legend'
    : overlayState.legendExpanded;
  const summaryLeadersOpen = !isMobile && overlayState.summaryLeadersOpen;
  const radioExpanded = !isMobile && overlayState.radioExpanded;
  const spatialHudHidden = shouldDimOrYieldSpatialHud({
    isMobile,
    isTablet,
    mobileSheet: overlayState.mobileSheet,
    drawerOpen,
    topPopover: overlayState.topPopover,
    mapGalleryOpen,
    weatherOpen: weatherPanelOpen,
  });

  const hasActiveTradeFlows =
    particleLayers.shippingLanes ||
    particleLayers.airRoutes ||
    particleLayers.railCorridors ||
    particleLayers.internetCables;

  const desktopHudClearance = useMemo(
    () =>
      computeDesktopHudClearance({
        bottomDockVisible: viewVisibility.bottomDock && !(drawerOpen && isTablet),
        liveFeedVisible: viewVisibility.countryLiveFeed,
        summaryLeadersOpen,
        radioTunerVisible: radio.tunerVisible && !(isTablet && drawerOpen),
      }),
    [
      viewVisibility.bottomDock,
      viewVisibility.countryLiveFeed,
      summaryLeadersOpen,
      radio.tunerVisible,
      isTablet,
      drawerOpen,
    ]
  );

  const mobileFloatingOffsets = useMemo(
    () =>
      computeMobileFloatingOffsets({
        liveFeedVisible: viewVisibility.countryLiveFeed,
        radioVisible: radio.tunerVisible,
        tradeVisible: viewVisibility.tradeInspector && hasActiveTradeFlows,
      }),
    [
      viewVisibility.countryLiveFeed,
      viewVisibility.tradeInspector,
      radio.tunerVisible,
      hasActiveTradeFlows,
    ]
  );

  const handleToggleTopPopover = useCallback(
    (popover: Exclude<TopBarPopoverId, 'none'>) => {
      setOverlayState((prev) => openTopPopover(prev, popover, isMobile));
    },
    [isMobile]
  );

  const handleCloseTopPopovers = useCallback(() => {
    setOverlayState((prev) =>
      prev.topPopover === 'none' ? prev : { ...prev, topPopover: 'none' }
    );
  }, []);

  const handleToggleMapGallery = useCallback(() => {
    if (drawerOpen && (isTablet || (typeof window !== 'undefined' && window.innerWidth < 1180))) {
      setDrawerOpen(false);
    }
    setOverlayState((prev) => toggleMapGalleryPanel(prev, isMobile, isTablet));
  }, [isMobile, isTablet, drawerOpen]);

  const handleCloseMapGallery = useCallback(() => {
    setOverlayState((prev) => ({
      ...prev,
      mapGalleryOpen: false,
      mobileSheet: prev.mobileSheet === 'maps' ? 'none' : prev.mobileSheet,
    }));
  }, []);

  const handleSelectMapType = useCallback(
    (id: MapTypeId) => {
      setActiveMapType(id);
      if (isMobile) {
        setOverlayState((prev) => ({
          ...prev,
          mapGalleryOpen: false,
          mobileSheet: prev.mobileSheet === 'maps' ? 'none' : prev.mobileSheet,
        }));
      }
    },
    [isMobile]
  );

  const handleChangeMapSubOptions = useCallback((next: Partial<MapTypeSubOptions>) => {
    setMapSubOptions((prev) => ({ ...prev, ...next }));
  }, []);

  const handleToggleStudio = useCallback(() => {
    if (isTablet && drawerOpen) setDrawerOpen(false);
    setOverlayState((prev) => toggleStudioPanel(prev, isMobile, isTablet));
  }, [isMobile, isTablet, drawerOpen]);

  const handleCloseStudio = useCallback(() => {
    setOverlayState((prev) => ({
      ...prev,
      studioOpen: false,
      mobileSheet: prev.mobileSheet === 'layers' ? 'none' : prev.mobileSheet,
    }));
  }, []);

  const handleToggleLegend = useCallback(() => {
    if (isTablet && drawerOpen) setDrawerOpen(false);
    setOverlayState((prev) => toggleLegendPanel(prev, isMobile, isTablet));
  }, [isMobile, isTablet, drawerOpen]);

  const handleCloseLegend = useCallback(() => {
    setOverlayState((prev) => ({
      ...prev,
      legendExpanded: false,
      mobileSheet: prev.mobileSheet === 'legend' ? 'none' : prev.mobileSheet,
    }));
  }, []);

  const handleToggleWeatherPanel = useCallback(() => {
    if (isTablet && drawerOpen) setDrawerOpen(false);
    setOverlayState((prev) => toggleWeatherPanel(prev, isMobile, isTablet));
  }, [isMobile, isTablet, drawerOpen]);

  const handleOpenWeatherPanel = useCallback(() => {
    if (isTablet && drawerOpen) setDrawerOpen(false);
    setOverlayState((prev) =>
      isMobile
        ? {
            ...INITIAL_ATLAS_OVERLAY_STATE,
            weatherOpen: true,
            mobileSheet: 'weather',
          }
        : {
            ...prev,
            topPopover: 'none',
            weatherOpen: true,
            summaryLeadersOpen: false,
            studioOpen: isTablet ? false : prev.studioOpen,
            mapGalleryOpen: isTablet ? false : prev.mapGalleryOpen,
            legendExpanded: isTablet ? false : prev.legendExpanded,
            radioExpanded: isTablet ? false : prev.radioExpanded,
          }
    );
  }, [isMobile, isTablet, drawerOpen]);

  const handleCloseWeatherPanel = useCallback(() => {
    setOverlayState((prev) => ({
      ...prev,
      weatherOpen: false,
      mobileSheet: prev.mobileSheet === 'weather' ? 'none' : prev.mobileSheet,
    }));
  }, []);

  const handleToggleSummaryLeaders = useCallback(() => {
    setOverlayState((prev) => toggleSummaryLeaders(prev, isTablet));
  }, [isTablet]);

  const handleCloseSummaryLeaders = useCallback(() => {
    setOverlayState((prev) =>
      prev.summaryLeadersOpen ? { ...prev, summaryLeadersOpen: false } : prev
    );
  }, []);

  const handleToggleRadioExpanded = useCallback(() => {
    if (isTablet && drawerOpen) setDrawerOpen(false);
    setOverlayState((prev) => toggleRadioExpanded(prev, isTablet));
  }, [isTablet, drawerOpen]);

  const handleSelectMobileSheet = useCallback((sheet: Exclude<MobileSheetId, 'none'>) => {
    setOverlayState((prev) => toggleMobileSheet(prev, sheet));
  }, []);

  const handleCloseMobileSheet = useCallback(() => {
    setOverlayState({ ...INITIAL_ATLAS_OVERLAY_STATE });
  }, []);

  // Load 50m World Atlas geometry, country metadata, and batch World Bank + AI overview independently
  const loadBaseData = useCallback(
    async (scope: 'africa' | 'all', forceRefresh = false) => {
      setLoadError(null);
      const errors: string[] = [];
      let newestTs = 0;

      const [featuresRes, metaRes, overviewRes] = await Promise.allSettled([
        fetchWorldAtlasFeatures(),
        fetchCountriesMetadata(scope, forceRefresh),
        fetchOverviewMetricsBatch(forceRefresh),
      ]);

      if (featuresRes.status === 'fulfilled') {
        setWorldFeatures(featuresRes.value);
      } else {
        errors.push('World Atlas 50m geometry failed to load.');
      }

      if (metaRes.status === 'fulfilled') {
        setCountries(metaRes.value.countries);
        if (scope === 'all') setHasLoadedGlobalMeta(true);
        newestTs = Math.max(newestTs, metaRes.value.timestamp);
      } else {
        errors.push('Country metadata failed to load.');
      }

      if (overviewRes.status === 'fulfilled') {
        setOverviewByIso3(overviewRes.value.metricsByIso3);
        setWbCatalogUpdated(overviewRes.value.catalogUpdated);
        if (overviewRes.value.failedCodes.length > 0) {
          errors.push(
            `Some World Bank series did not load (${overviewRes.value.failedCodes.join(', ')}). Refresh to try them again.`
          );
        }
        newestTs = Math.max(newestTs, overviewRes.value.timestamp);
      } else {
        errors.push('World Bank indicators failed to load.');
      }

      if (newestTs > 0) {
        setLastUpdatedTs(newestTs);
      }
      if (errors.length > 0) {
        setLoadError(errors.join(' '));
      }
      setIsInitialLoading(false);
      setIsRefreshing(false);
    },
    []
  );

  const loadWeatherDisruptions = useCallback(async (forceRefresh = false) => {
    setLoadingWeatherDisruptions(true);
    try {
      const payload = await fetchGlobalWeatherDisruptions(forceRefresh);
      setWeatherDisruptionsPayload(payload);
    } catch {
      // Non-fatal: keep previous events if transient upstream timeout occurs
    } finally {
      setLoadingWeatherDisruptions(false);
    }
  }, []);

  const loadOceanTurmoil = useCallback(async (forceRefresh = false) => {
    setLoadingOceanTurmoil(true);
    try {
      const payload = await fetchOceanTurmoil(forceRefresh);
      setOceanTurmoilPayload(payload);
    } catch {
      // Non-fatal: calm coastal waves continue rendering smoothly
    } finally {
      setLoadingOceanTurmoil(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      void loadBaseData('all', false);
    };
    const frame = window.requestAnimationFrame(start);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [loadBaseData]);

  useEffect(() => {
    if (!showWeatherDisruptions && !weatherPanelOpen) return;
    if (solarIntroActive && !hudRevealReady) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      void loadWeatherDisruptions(false);
      void loadOceanTurmoil(false);
    };
    const idleId =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(run, { timeout: 1600 })
        : 0;
    const timer = idleId ? 0 : window.setTimeout(run, 500);
    return () => {
      cancelled = true;
      if (idleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timer) window.clearTimeout(timer);
    };
  }, [
    showWeatherDisruptions,
    weatherPanelOpen,
    solarIntroActive,
    hudRevealReady,
    loadWeatherDisruptions,
    loadOceanTurmoil,
  ]);

  // Gently pre-warm CountryDrawer during idle time so first country selection opens immediately
  // and the module is cached for offline sessions without racing initial map paint.
  useEffect(() => {
    let cancelled = false;
    const warmDrawer = () => {
      if (cancelled) return;
      void import('./components/CountryDrawer').catch(() => {});
    };
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleApi.requestIdleCallback === 'function') {
      const idleId = idleApi.requestIdleCallback(warmDrawer, { timeout: 2500 });
      return () => {
        cancelled = true;
        idleApi.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(warmDrawer, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Global keyboard shortcuts: G (2D/3D projection), T (Cycle Dark / Light / Photorealism), C (Cinematic Fly-Over), I (Industries)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (gamesModal.open || kidPlanetLabOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        setProjectionMode((prev) => (prev === '2d' ? '3d' : '2d'));
      } else if (e.key === 't' || e.key === 'T') {
        setVisualTheme((prev) => {
          const idx = THEME_CYCLE.indexOf(prev);
          return THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
        });
      } else if (e.key === 'c' || e.key === 'C') {
        setCinematicFlyover((prev) => !prev);
      } else if (e.key === 'i' || e.key === 'I') {
        if (industriesOpen) {
          setIndustriesOpen(false);
        } else {
          handleOpenIndustries();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gamesModal.open, kidPlanetLabOpen, industriesOpen, handleOpenIndustries]);

  useEffect(() => {
    if (cinematicFlyover) {
      setGlobeAutoSpin(false);
    }
  }, [cinematicFlyover]);

  // Switch between any of the 6 continents or Global View, resetting subregion and ensuring global metadata is loaded
  const handleChangeRegion = useCallback(
    async (nextRegion: RegionFocus) => {
      setRegionFocus(nextRegion);
      setSubregion('All');
      setFlowPopup((prev) => (prev.open ? { ...prev, open: false } : prev));
      if (nextRegion !== 'africa' && !hasLoadedGlobalMeta) {
        setIsRefreshing(true);
        try {
          const res = await fetchCountriesMetadata('all', false);
          setCountries(res.countries);
          setHasLoadedGlobalMeta(true);
        } catch (err) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to load global country metadata.'
          );
        } finally {
          setIsRefreshing(false);
        }
      }
    },
    [hasLoadedGlobalMeta]
  );

  const handleToggleParticleLayer = useCallback((layer: keyof MapParticleLayers) => {
    setParticleLayers((prev) => ({ ...prev, [layer]: !prev[layer] }));
  }, []);

  const handleToggleViewVisibility = useCallback((key: keyof ViewVisibilityConfig) => {
    setViewVisibility((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleResetDefaultLayout = useCallback(() => {
    setViewVisibility({ ...DEFAULT_VIEW_VISIBILITY });
    setLegendVisible(true);
    setFocusMode(false);
    setOverlayState({ ...INITIAL_ATLAS_OVERLAY_STATE });
  }, []);

  const handleDisableAllFlows = useCallback(() => {
    setParticleLayers({
      shippingLanes: false,
      airRoutes: false,
      railCorridors: false,
      internetCables: false,
    });
    setSelectedCorridorId(null);
  }, []);

  // Lookup maps
  const countriesByIso3 = useMemo(() => {
    const map: Record<string, CountryMetadata> = {};
    for (const c of countries) {
      map[c.cca3] = c;
    }
    return map;
  }, [countries]);

  const countriesByCcn3 = useMemo(() => {
    const map: Record<string, CountryMetadata> = {};
    for (const c of countries) {
      if (c.ccn3) map[c.ccn3] = c;
    }
    return map;
  }, [countries]);

  const ensureGlobalCountries = useCallback(async () => {
    if (hasLoadedGlobalMeta) return;
    try {
      const res = await fetchCountriesMetadata('all', false);
      if (res.countries.length > 0) {
        setCountries(res.countries);
        setHasLoadedGlobalMeta(true);
      }
    } catch {
      // Non-fatal
    }
  }, [hasLoadedGlobalMeta]);

  const ensureIndustrySnapshots = useCallback(
    async (forceRefresh = false) => {
      if (
        !forceRefresh &&
        Object.keys(industrySnapshotsByIso3).length > 40
      ) {
        return;
      }
      if (loadingIndustrySnapshots) return;
      setLoadingIndustrySnapshots(true);
      try {
        const payload = await fetchIndustrySnapshotsBatch(forceRefresh);
        setIndustrySnapshotsByIso3(payload.snapshotsByIso3);
      } catch {
        // Non-fatal: per-country indicators still populate truth metrics
      } finally {
        setLoadingIndustrySnapshots(false);
      }
    },
    [industrySnapshotsByIso3, loadingIndustrySnapshots]
  );

  useEffect(() => {
    if (industriesOpen || (drawerOpen && activeDrawerTab === 'sectors')) {
      void ensureIndustrySnapshots(false);
    }
  }, [industriesOpen, drawerOpen, activeDrawerTab, ensureIndustrySnapshots]);

  // Lazy-fetch full World Bank + ILO indicators (10-year series)
  const ensureCountryIndicators = useCallback(
    async (iso3: string, forceRefresh = false) => {
      const upper = iso3.toUpperCase();
      if (!forceRefresh && indicatorsByIso3[upper]) return;
      if (loadingIndicatorsIso3[upper]) return;

      setLoadingIndicatorsIso3((prev) => ({ ...prev, [upper]: true }));
      try {
        const { indicators } = await fetchCountryFullIndicators(upper, forceRefresh);
        setIndicatorsByIso3((prev) => ({ ...prev, [upper]: indicators }));
        setLastCountrySyncByIso3((prev) => ({ ...prev, [upper]: Date.now() }));
      } catch {
        // Non-fatal: UI gracefully displays available overview metrics if indicator fetch fails
      } finally {
        setLoadingIndicatorsIso3((prev) => ({ ...prev, [upper]: false }));
      }
    },
    [indicatorsByIso3, loadingIndicatorsIso3]
  );

  // Lazy-fetch Wikipedia summary/photo + Open-Meteo real-time weather dossier
  const ensureCountryDossier = useCallback(
    async (country: CountryMetadata, forceRefresh = false) => {
      const upper = country.cca3.toUpperCase();
      if (!forceRefresh && dossiersByIso3[upper]) return;
      if (loadingDossierIso3[upper]) return;

      setLoadingDossierIso3((prev) => ({ ...prev, [upper]: true }));
      try {
        const dossier = await fetchCountryDossier(country, forceRefresh);
        setDossiersByIso3((prev) => ({ ...prev, [upper]: dossier }));
        setLastCountrySyncByIso3((prev) => ({ ...prev, [upper]: Date.now() }));
      } catch {
        // Non-fatal
      } finally {
        setLoadingDossierIso3((prev) => ({ ...prev, [upper]: false }));
      }
    },
    [dossiersByIso3, loadingDossierIso3]
  );

  // Lazy-fetch Country AI Readiness & Connectivity Intelligence (guarded against retry loops)
  const ensureCountryAiIntel = useCallback(
    async (country: CountryMetadata, forceRefresh = false) => {
      const upper = country.cca3.toUpperCase();
      if (!forceRefresh && (aiIntelByIso3[upper] || attemptedAiRef.current.has(upper))) return;
      if (loadingAiIso3[upper]) return;

      attemptedAiRef.current.add(upper);
      setLoadingAiIso3((prev) => ({ ...prev, [upper]: true }));
      setAiErrorByIso3((prev) => ({ ...prev, [upper]: null }));
      const internetPct =
        indicatorsByIso3[upper]?.['IT.NET.USER.ZS']?.latest?.value ??
        overviewByIso3[upper]?.internetUsers?.value ??
        null;
      try {
        const data = await fetchCountryAiIntelligence({
          iso3: upper,
          countryName: country.name,
          subregion: country.africaSubregion ?? country.subregion,
          internetPct,
          forceRefresh,
        });
        setAiIntelByIso3((prev) => ({ ...prev, [upper]: data }));
      } catch (err) {
        setAiErrorByIso3((prev) => ({
          ...prev,
          [upper]: err instanceof Error ? err.message : 'Unable to load AI intelligence.',
        }));
      } finally {
        setLoadingAiIso3((prev) => ({ ...prev, [upper]: false }));
      }
    },
    [aiIntelByIso3, loadingAiIso3, overviewByIso3, indicatorsByIso3]
  );

  // Lazy-fetch Live Google Trends + Sentiment Over Time (guarded against retry loops)
  const ensureCountryTrends = useCallback(
    async (country: CountryMetadata, horizon: TimeHorizon, forceRefresh = false) => {
      const key = `${country.cca3.toUpperCase()}:${horizon}`;
      if (!forceRefresh && (trendsByKey[key] || attemptedTrendsRef.current.has(key))) return;
      if (loadingTrendsKeys[key]) return;

      attemptedTrendsRef.current.add(key);
      setLoadingTrendsKeys((prev) => ({ ...prev, [key]: true }));
      setTrendsErrorByKey((prev) => ({ ...prev, [key]: null }));
      try {
        const data = await fetchCountryTrendsSentiment({
          iso3: country.cca3.toUpperCase(),
          iso2: country.cca2.toUpperCase(),
          countryName: country.name,
          subregion: country.africaSubregion ?? country.subregion,
          horizon,
          forceRefresh,
        });
        setTrendsByKey((prev) => ({ ...prev, [key]: data }));
      } catch (err) {
        setTrendsErrorByKey((prev) => ({
          ...prev,
          [key]: err instanceof Error ? err.message : 'Unable to load live trends & sentiment.',
        }));
      } finally {
        setLoadingTrendsKeys((prev) => ({ ...prev, [key]: false }));
      }
    },
    [trendsByKey, loadingTrendsKeys]
  );

  // Lazy-fetch Deep Sector Workforce & Demographic Profile (guarded against retry loops)
  const ensureSectorWorkforce = useCallback(
    async (country: CountryMetadata, sectorId: IndustrySectorId, forceRefresh = false) => {
      const iso3 = country.cca3.toUpperCase();
      const key = `${iso3}:${sectorId}`;
      if (!forceRefresh && (workforceByKey[key] || attemptedWorkforceRef.current.has(key))) return;
      if (loadingWorkforceKeys[key]) return;

      attemptedWorkforceRef.current.add(key);
      setLoadingWorkforceKeys((prev) => ({ ...prev, [key]: true }));
      setWorkforceErrorByKey((prev) => ({ ...prev, [key]: null }));

      const ind = indicatorsByIso3[iso3];
      const ov = overviewByIso3[iso3];

      try {
        const profile = await fetchSectorWorkforceProfile({
          iso3,
          countryName: country.name,
          subregion: country.africaSubregion ?? country.subregion,
          sectorId,
          laborContext: {
            totalLaborForce: ind?.['SL.TLF.TOTL.IN']?.latest?.value ?? null,
            population: ind?.['SP.POP.TOTL']?.latest?.value ?? ov?.population?.value ?? null,
            gdpUsd: ind?.['NY.GDP.MKTP.CD']?.latest?.value ?? ov?.gdp?.value ?? null,
            agrEmplPct: ind?.['SL.AGR.EMPL.ZS']?.latest?.value ?? null,
            indEmplPct: ind?.['SL.IND.EMPL.ZS']?.latest?.value ?? null,
            srvEmplPct: ind?.['SL.SRV.EMPL.ZS']?.latest?.value ?? null,
            urbanPct: ind?.['SP.URB.TOTL.IN.ZS']?.latest?.value ?? null,
            femalePopPct: ind?.['SP.POP.TOTL.FE.ZS']?.latest?.value ?? null,
            literacyPct: ind?.['SE.ADT.LITR.ZS']?.latest?.value ?? null,
            aiReadinessIndex: ov?.aiReadiness?.value ?? null,
          },
          forceRefresh,
        });
        setWorkforceByKey((prev) => ({ ...prev, [key]: profile }));
      } catch (err) {
        setWorkforceErrorByKey((prev) => ({
          ...prev,
          [key]: err instanceof Error ? err.message : 'Unable to load sector workforce profile.',
        }));
      } finally {
        setLoadingWorkforceKeys((prev) => ({ ...prev, [key]: false }));
      }
    },
    [workforceByKey, loadingWorkforceKeys, indicatorsByIso3, overviewByIso3]
  );

  // Lazy-fetch Live Human Interest Stories (UN OCHA ReliefWeb + Google News)
  const ensureCountryHumanInterest = useCallback(
    async (country: CountryMetadata, forceRefresh = false) => {
      const upper = country.cca3.toUpperCase();
      if (
        !forceRefresh &&
        (humanInterestByIso3[upper] || attemptedHumanInterestRef.current.has(upper))
      ) {
        return;
      }
      if (loadingHumanInterestIso3[upper]) return;

      attemptedHumanInterestRef.current.add(upper);
      setLoadingHumanInterestIso3((prev) => ({ ...prev, [upper]: true }));
      setHumanInterestErrorByIso3((prev) => ({ ...prev, [upper]: null }));
      try {
        const data = await fetchCountryHumanInterest(country, forceRefresh);
        setHumanInterestByIso3((prev) => ({ ...prev, [upper]: data }));
      } catch (err) {
        setHumanInterestErrorByIso3((prev) => ({
          ...prev,
          [upper]: err instanceof Error ? err.message : 'Unable to load human interest dispatches.',
        }));
      } finally {
        setLoadingHumanInterestIso3((prev) => ({ ...prev, [upper]: false }));
      }
    },
    [humanInterestByIso3, loadingHumanInterestIso3]
  );

  // Lazy-fetch Multi-Agency Official Stats (WHO GHO, UNSD SDG, IMF WEO)
  const ensureCountryOfficialStats = useCallback(
    async (country: CountryMetadata, forceRefresh = false) => {
      const upper = country.cca3.toUpperCase();
      if (!forceRefresh && officialStatsByIso3[upper]) return;
      if (loadingOfficialStatsIso3[upper]) return;
      setLoadingOfficialStatsIso3((prev) => ({ ...prev, [upper]: true }));
      try {
        const data = await fetchCountryOfficialStats(country, forceRefresh);
        setOfficialStatsByIso3((prev) => ({ ...prev, [upper]: data }));
      } catch {
        // Non-blocking: drawer displays explicit "Data not available" states if an agency is offline
      } finally {
        setLoadingOfficialStatsIso3((prev) => ({ ...prev, [upper]: false }));
      }
    },
    [officialStatsByIso3, loadingOfficialStatsIso3]
  );

  // Lazy-fetch Bottom Country Live Feed (UN OCHA ReliefWeb + live headlines)
  const ensureCountryLiveFeed = useCallback(
    async (country: CountryMetadata, forceRefresh = false) => {
      const upper = country.cca3.toUpperCase();
      if (!forceRefresh && liveFeedByIso3[upper]) return;
      if (loadingLiveFeedIso3[upper]) return;
      setLoadingLiveFeedIso3((prev) => ({ ...prev, [upper]: true }));
      try {
        const data = await fetchCountryLiveFeed(country, forceRefresh);
        setLiveFeedByIso3((prev) => ({ ...prev, [upper]: data }));
      } catch {
        // Official institutional metrics still populate the merged live feed
      } finally {
        setLoadingLiveFeedIso3((prev) => ({ ...prev, [upper]: false }));
      }
    },
    [liveFeedByIso3, loadingLiveFeedIso3]
  );

  const buildCountryYouTubeContext = useCallback((country: CountryMetadata): YouTubeNewsContext => {
    const upper = country.cca3.toUpperCase();
    const sub = country.africaSubregion ?? country.subregion;
    return {
      id: `country:${upper}`,
      areaName: country.name,
      subtitle: `${country.capital} · ${sub}`,
      kind: 'country',
      iso3: upper,
      region: sub,
    };
  }, []);

  const openYouTubeForContext = useCallback(
    (ctx: YouTubeNewsContext, preferredMode: YouTubePlayerDisplayMode = 'floating') => {
      setYoutubeContext(ctx);
      setYoutubeMode(preferredMode);
      setYoutubeOpen(true);
    },
    []
  );

  const openYouTubeForCorridor = useCallback(
    (corridor: FlowCorridor, preferredMode: YouTubePlayerDisplayMode = 'floating') => {
      const hubsPreview = corridor.keyHubs.slice(0, 3).join(' ');
      openYouTubeForContext(
        {
          id: `corridor:${corridor.id}`,
          areaName: corridor.name,
          subtitle: corridor.subtitle,
          kind: 'corridor',
          region: corridor.keyHubs[0],
          queryOverride: `${corridor.name} ${hubsPreview} trade news`,
        },
        preferredMode
      );
    },
    [openYouTubeForContext]
  );

  const openYouTubeForDisruption = useCallback(
    (event: WeatherDisruptionEvent, preferredMode: YouTubePlayerDisplayMode = 'floating') => {
      const areaLabel = event.countryHint?.trim() || event.title;
      openYouTubeForContext(
        {
          id: `disruption:${event.id}`,
          areaName: areaLabel,
          subtitle: event.title,
          kind: 'disruption',
          region: event.countryHint ?? undefined,
          queryOverride: `${event.title} ${event.category} news update`,
        },
        preferredMode
      );
    },
    [openYouTubeForContext]
  );

  const openYouTubeForTurmoil = useCallback(
    (event: OceanTurmoilEvent, preferredMode: YouTubePlayerDisplayMode = 'floating') => {
      openYouTubeForContext(
        {
          id: `turmoil:${event.id}`,
          areaName: event.region || event.title,
          subtitle: event.headline,
          kind: 'turmoil',
          region: event.region,
          queryOverride: `${event.region} ${event.title} ocean storm news`,
        },
        preferredMode
      );
    },
    [openYouTubeForContext]
  );

  const allCorridorsById = useMemo(() => {
    const all = getActiveCorridors({
      shippingLanes: true,
      airRoutes: true,
      railCorridors: true,
      internetCables: true,
    });
    const map: Record<string, FlowCorridor> = {};
    for (const c of all) map[c.id] = c;
    return map;
  }, []);

  const handleSelectCorridor = useCallback(
    (corridorId: string | null) => {
      setSelectedCorridorId(corridorId);
      if (corridorId && allCorridorsById[corridorId]) {
        const corridor = allCorridorsById[corridorId];
        setYoutubeContext({
          id: `corridor:${corridor.id}`,
          areaName: corridor.name,
          subtitle: corridor.subtitle,
          kind: 'corridor',
          region: corridor.keyHubs[0],
          queryOverride: `${corridor.name} ${corridor.keyHubs.slice(0, 2).join(' ')} trade news`,
        });
      }
    },
    [allCorridorsById]
  );

  const openCountryWithTarget = useCallback(
    (
      country: CountryMetadata,
      targetTab: DrawerTab,
      targetSector?: IndustrySectorId
    ) => {
      const upper = country.cca3.toUpperCase();
      const presentation = resolveCountrySelectionPresentation();
      setSelectedIso3(country.cca3);
      handleDismissNoviceGuide();
      setRecentIso3s((prev) => recordRecentCountry(prev, upper));
      setActiveDrawerTab(targetTab);
      if (targetSector) {
        setActiveSectorId(targetSector);
      }
      const nextYtCtx = buildCountryYouTubeContext(country);
      setYoutubeContext(nextYtCtx);
      // Keep the map calm and unobstructed: do not auto-pop the floating YouTube video window
      // on every country click. If the user explicitly opened News TV, keep it synced to this country.
      if (presentation === 'drawer') {
        closeAllModals();
        setOverlayState((prev) => dismissTransientOverlays(prev, isMobile || isTablet));
        setDrawerOpen(true);
      }
      if (!matchesRegionFocus(country, regionFocus, 'All')) {
        void handleChangeRegion('global');
      }

      // Reset per-country tab attempt guards so opening AI/Trends/Human Interest/Sectors
      // after a fresh country click also pulls fresh live data from reputable sources
      attemptedAiRef.current.delete(upper);
      attemptedHumanInterestRef.current.delete(upper);
      for (const k of Array.from(attemptedTrendsRef.current)) {
        if (k.startsWith(`${upper}:`)) attemptedTrendsRef.current.delete(k);
      }
      for (const k of Array.from(attemptedWorkforceRef.current)) {
        if (k.startsWith(`${upper}:`)) attemptedWorkforceRef.current.delete(k);
      }

      // Reuse warm session/edge caches on country click for instant switching;
      // explicit Refresh actions pass forceRefresh = true when the user asks to resync.
      void ensureCountryIndicators(country.cca3, false);
      void ensureCountryDossier(country, false);
      void ensureCountryOfficialStats(country, false);
      void radio.loadStationsForCountry(country, false);
      if (viewVisibility.countryLiveFeed) {
        void ensureCountryLiveFeed(country, false);
      }
      if (targetTab === 'ai-trends') {
        void ensureCountryAiIntel(country, false);
        void ensureCountryTrends(country, trendsHorizon, false);
      } else if (targetTab === 'human-interest') {
        void ensureCountryHumanInterest(country, false);
      }
    },
    [
      regionFocus,
      trendsHorizon,
      viewVisibility.countryLiveFeed,
      isMobile,
      isTablet,
      closeAllModals,
      buildCountryYouTubeContext,
      handleChangeRegion,
      ensureCountryIndicators,
      ensureCountryDossier,
      ensureCountryOfficialStats,
      ensureCountryLiveFeed,
      ensureCountryAiIntel,
      ensureCountryTrends,
      ensureCountryHumanInterest,
      radio.loadStationsForCountry,
      handleDismissNoviceGuide,
    ]
  );

  const handleOpenResearchWindow = useCallback(
    (country: CountryMetadata, source: EncyclopediaSourceId) => {
      setResearchWindow({ open: true, country, source });
    },
    []
  );

  const handleOpenMetricFlow = useCallback((metric: ChoroplethMetricKey) => {
    setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
    setFlowPopup({ open: true, metric });
    setYoutubeMode((prev) => (prev === 'floating' ? 'minimized' : prev));
  }, [isMobile]);

  const handleLocateDisruption = useCallback(
    (event: WeatherDisruptionEvent) => {
      const [lon, lat] = event.coordinates;
      setSelectedDisruptionId(event.id);
      setSelectedTurmoilId(null);
      setViewVisibility((prev) => (prev.hazards ? prev : { ...prev, hazards: true }));
      setFocusCoords((prev) => ({
        lon,
        lat,
        label: event.title,
        seq: (prev?.seq ?? 0) + 1,
      }));
      openYouTubeForDisruption(event, 'floating');
    },
    [openYouTubeForDisruption]
  );

  const handleLocateTurmoil = useCallback(
    (event: OceanTurmoilEvent) => {
      const [lon, lat] = event.coordinates;
      setSelectedTurmoilId(event.id);
      setSelectedDisruptionId(null);
      setViewVisibility((prev) => (prev.oceanContours ? prev : { ...prev, oceanContours: true }));
      setFocusCoords((prev) => ({
        lon,
        lat,
        label: event.title,
        seq: (prev?.seq ?? 0) + 1,
      }));
      openYouTubeForTurmoil(event, 'floating');
    },
    [openYouTubeForTurmoil]
  );

  const handleSelectCountry = useCallback(
    (country: CountryMetadata) => {
      openCountryWithTarget(country, 'overview', 'all');
    },
    [openCountryWithTarget]
  );

  const handleSelectCountryInDrawer = useCallback(
    (country: CountryMetadata) => {
      openCountryWithTarget(country, 'overview', 'all');
    },
    [openCountryWithTarget]
  );

  const handleSelectUniversalSuggestion = useCallback(
    (suggestion: UniversalSearchSuggestion) => {
      if (suggestion.openIndustryExplorer) {
        handleOpenIndustries(suggestion.targetSector ?? 'manufacturing', null);
        return;
      }
      openCountryWithTarget(
        suggestion.country,
        suggestion.targetTab ?? 'overview',
        suggestion.targetSector ?? 'all'
      );
    },
    [openCountryWithTarget, handleOpenIndustries]
  );

  const featuredStarterCountries = useMemo<CountryMetadata[]>(() => {
    const preferredIso3 = ['ZAF', 'KEN', 'JPN', 'BRA'];
    const picked: CountryMetadata[] = [];
    for (const iso of preferredIso3) {
      const match = countriesByIso3[iso];
      if (match) picked.push(match);
    }
    if (picked.length >= 4) return picked;
    for (const c of countries) {
      if (!picked.some((p) => p.cca3 === c.cca3)) {
        picked.push(c);
        if (picked.length >= 4) break;
      }
    }
    return picked;
  }, [countriesByIso3, countries]);

  const handlePickStarterCountry = useCallback(
    (country: CountryMetadata, openStreetMap = false) => {
      handleDismissNoviceGuide();
      openCountryWithTarget(country, openStreetMap ? 'places' : 'overview', 'all');
    },
    [handleDismissNoviceGuide, openCountryWithTarget]
  );

  const introTargetCountry = useMemo(() => {
    if (!introArrivalPending || !initialDeepLink.country) return null;
    const pendingIso = initialDeepLink.country.toUpperCase();
    const alias = pendingIso === 'UNK' ? 'XKX' : pendingIso;
    const meta = countriesByIso3[alias] ?? countriesByIso3[pendingIso];
    if (meta) {
      const latlng = meta.latlng;
      const hasValidCoords =
        Array.isArray(latlng) &&
        latlng.length === 2 &&
        Number.isFinite(latlng[0]) &&
        Number.isFinite(latlng[1]) &&
        !(latlng[0] === 0 && latlng[1] === 0);
      return {
        iso3: meta.cca3,
        ccn3: meta.ccn3 || null,
        name: meta.name,
        lonLat: hasValidCoords ? ([latlng[1], latlng[0]] as [number, number]) : null,
      };
    }
    const curated = lookupLandingCountryByIso3(pendingIso);
    if (curated) {
      return {
        iso3: curated.iso3,
        ccn3: null,
        name: curated.name,
        lonLat: curated.lonLat,
      };
    }
    return {
      iso3: pendingIso,
      ccn3: null,
      name: pendingIso,
      lonLat: null,
    };
  }, [introArrivalPending, initialDeepLink.country, countriesByIso3]);

  // Hydrate deep-linked country once country metadata arrives (waiting for intro arrival when intro=1)
  useEffect(() => {
    const pendingIso = pendingDeepLinkCountryRef.current;
    if (!pendingIso || countries.length === 0) return;
    const alias = pendingIso === 'UNK' ? 'XKX' : pendingIso;
    const match = countriesByIso3[alias] ?? countriesByIso3[pendingIso];
    if (!match && !hasLoadedGlobalMeta && regionFocus === 'africa') {
      void handleChangeRegion('global');
      return;
    }
    // Let the Solar System -> Globe Assembly intro finish landing directly on the searched country first
    if (introArrivalPending) return;
    if (match) {
      pendingDeepLinkCountryRef.current = null;
      setDeepLinkNotice(null);
      openCountryWithTarget(
        match,
        initialDeepLink.tab ?? 'overview',
        initialDeepLink.sector ?? 'all'
      );
      return;
    }
    if (hasLoadedGlobalMeta || regionFocus !== 'africa') {
      pendingDeepLinkCountryRef.current = null;
      setDeepLinkNotice(
        `No country matches “${pendingIso}”. Search by name, and the map stays usable.`
      );
    }
  }, [
    countries,
    countriesByIso3,
    hasLoadedGlobalMeta,
    regionFocus,
    introArrivalPending,
    handleChangeRegion,
    openCountryWithTarget,
    initialDeepLink.tab,
    initialDeepLink.sector,
  ]);

  // Progressive disclosure: only hydrate AI & Trends when user enters the AI & Trends tab (or changes horizon there)
  const selectedCountry = selectedIso3 ? countriesByIso3[selectedIso3] ?? null : null;

  useEffect(() => {
    if (!selectedCountry || activeDrawerTab !== 'ai-trends') return;
    void ensureCountryAiIntel(selectedCountry);
    void ensureCountryTrends(selectedCountry, trendsHorizon);
  }, [
    selectedCountry,
    activeDrawerTab,
    trendsHorizon,
    ensureCountryAiIntel,
    ensureCountryTrends,
  ]);

  useEffect(() => {
    if (!selectedCountry || activeDrawerTab !== 'human-interest') return;
    void ensureCountryHumanInterest(selectedCountry);
  }, [selectedCountry, activeDrawerTab, ensureCountryHumanInterest]);

  // Hydrate multi-agency stats & live feed if a selected country is restored via bookmark or feed re-enabled
  useEffect(() => {
    if (!selectedCountry) return;
    void ensureCountryOfficialStats(selectedCountry);
    if (viewVisibility.countryLiveFeed) {
      void ensureCountryLiveFeed(selectedCountry);
    }
  }, [
    selectedCountry,
    viewVisibility.countryLiveFeed,
    ensureCountryOfficialStats,
    ensureCountryLiveFeed,
  ]);

  // Build unified clickable bottom Live Feed items for whichever country is currently selected
  const mergedCountryLiveFeed = useMemo<CountryLiveFeedItem[]>(() => {
    if (!selectedCountry) return [];
    const upper = selectedCountry.cca3.toUpperCase();
    const nearbyDisruptions = findNearbyDisruptions(
      weatherDisruptionsPayload?.events ?? [],
      selectedCountry.name,
      selectedCountry.latlng,
      1250
    ).map((entry) => entry.event);
    return buildMergedCountryLiveFeed({
      country: selectedCountry,
      serverItems: liveFeedByIso3[upper]?.items ?? [],
      officialStats: officialStatsByIso3[upper] ?? null,
      indicators: indicatorsByIso3[upper] ?? null,
      overview: overviewByIso3[upper],
      dossier: dossiersByIso3[upper] ?? null,
      nearbyDisruptions,
    });
  }, [
    selectedCountry,
    weatherDisruptionsPayload,
    liveFeedByIso3,
    officialStatsByIso3,
    indicatorsByIso3,
    overviewByIso3,
    dossiersByIso3,
  ]);

  const handleSelectLiveFeedItem = useCallback(
    (item: CountryLiveFeedItem) => {
      if (!selectedCountry) return;
      openCountryWithTarget(
        selectedCountry,
        item.targetTab,
        item.targetSectorId ?? 'all'
      );
      if (
        youtubeOpen &&
        (item.subject === 'tourism' ||
          item.subject === 'leisure' ||
          item.subject === 'social' ||
          item.subject === 'sports')
      ) {
        const matchedPerspective = item.subject;
        setYoutubeContext((prev) =>
          prev ? { ...prev, perspective: matchedPerspective } : prev
        );
      }
    },
    [selectedCountry, openCountryWithTarget, youtubeOpen]
  );

  const handleSelectByIso3 = useCallback(
    (iso3: string) => {
      const country = countriesByIso3[iso3];
      if (country) {
        handleSelectCountry(country);
      }
    },
    [countriesByIso3, handleSelectCountry]
  );

  const recentDiscoveriesRef = useRef<string[]>([]);

  const handleExploreRandom = useCallback(() => {
    if (kidMode) {
      const unvisited = countries.filter(
        (c) => c.cca3 !== selectedIso3 && !kidStampsRef.current.includes(c.cca3)
      );
      if (unvisited.length > 0) {
        const pick = unvisited[Math.floor(Math.random() * unvisited.length)];
        if (pick) {
          handleSelectCountry(pick);
          return;
        }
      }
    }
    // Prefer data-rich nations with valid GDP + population coverage and avoid immediate repeats
    const richPool = countries.filter((c) => {
      const ov = overviewByIso3[c.cca3];
      return Boolean(ov?.gdp?.value && ov?.population?.value && ov.population.value >= 250_000);
    });
    const sourcePool = richPool.length >= 6 ? richPool : countries;
    const recentSet = new Set(recentDiscoveriesRef.current.slice(-12));
    const freshPool = sourcePool.filter((c) => !recentSet.has(c.cca3));
    const candidatePool = freshPool.length >= 4 ? freshPool : sourcePool;
    const next = pickNextDiscoveryCountry(candidatePool, regionFocus, subregion, selectedIso3);
    if (next) {
      recentDiscoveriesRef.current = [...recentDiscoveriesRef.current.slice(-15), next.cca3];
      handleSelectCountry(next);
    }
  }, [kidMode, countries, overviewByIso3, regionFocus, subregion, selectedIso3, handleSelectCountry]);

  const handleExploreKidContinent = useCallback(
    (region: string) => {
      const inRegion = countries.filter((c) => c.region === region);
      if (inRegion.length === 0) {
        handleExploreRandom();
        return;
      }
      const unvisited = inRegion.filter(
        (c) => c.cca3 !== selectedIso3 && !kidStampsRef.current.includes(c.cca3)
      );
      const pool = unvisited.length > 0 ? unvisited : inRegion;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) {
        handleSelectCountry(pick);
      }
    },
    [countries, selectedIso3, handleSelectCountry, handleExploreRandom]
  );

  const buildShareSearch = useCallback(() => {
    const camera = atlasMapRef.current?.getCameraState();
    const compare = compareSlots.filter((iso): iso is string => Boolean(iso));
    const panel = dailyDeskOpen
      ? 'desk'
      : industriesOpen
        ? 'industries'
        : compareOpen
          ? 'compare'
          : sourcesOpen
            ? 'sources'
            : weatherPanelOpen
              ? 'weather'
              : youtubeOpen
                ? 'tv'
                : undefined;
    return buildDeepLinkSearchParams({
      country: selectedIso3 ?? undefined,
      tab: drawerOpen ? activeDrawerTab : undefined,
      sector: activeSectorId,
      subSector: activeSubSectorId ?? undefined,
      horizon: trendsHorizon,
      metric: activeMetric,
      mapType: activeMapType,
      region: regionFocus,
      projection: projectionMode,
      shipping: particleLayers.shippingLanes,
      air: particleLayers.airRoutes,
      rail: particleLayers.railCorridors,
      cables: particleLayers.internetCables,
      subregion,
      zoom2d: camera?.zoom2d,
      panX: camera?.pan2dNorm.x,
      panY: camera?.pan2dNorm.y,
      rotLambda: projectionMode === '3d' ? camera?.rotation3d[0] : undefined,
      rotPhi: projectionMode === '3d' ? camera?.rotation3d[1] : undefined,
      zoom3d: projectionMode === '3d' ? camera?.zoom3d : undefined,
      compare,
      panel,
      drawerClosed: Boolean(selectedIso3) && !drawerOpen,
      theme: visualTheme,
      kid: kidMode || undefined,
    });
  }, [
    selectedIso3,
    drawerOpen,
    activeDrawerTab,
    activeSectorId,
    activeSubSectorId,
    trendsHorizon,
    activeMetric,
    activeMapType,
    regionFocus,
    projectionMode,
    particleLayers,
    subregion,
    compareSlots,
    dailyDeskOpen,
    industriesOpen,
    compareOpen,
    sourcesOpen,
    weatherPanelOpen,
    youtubeOpen,
    visualTheme,
    kidMode,
  ]);

  // Keep the address bar aligned with discrete state changes and settled camera poses
  // (never polling on an interval, avoiding mobile Safari replaceState rate-limit errors).
  const urlSyncTimerRef = useRef<number | null>(null);
  const buildShareSearchRef = useRef(buildShareSearch);
  buildShareSearchRef.current = buildShareSearch;
  const isContinuousOrbitRef = useRef(false);
  isContinuousOrbitRef.current =
    (projectionMode === '3d' && globeAutoSpin && !selectedIso3) || cinematicFlyover;

  const scheduleShareUrlSync = useCallback((delayMs = 200) => {
    if (typeof window === 'undefined') return;
    if (urlSyncTimerRef.current !== null) {
      window.clearTimeout(urlSyncTimerRef.current);
    }
    urlSyncTimerRef.current = window.setTimeout(() => {
      urlSyncTimerRef.current = null;
      const search = buildShareSearchRef.current();
      const next = `${window.location.pathname}${search}`;
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== next) {
        try {
          window.history.replaceState(null, '', next);
        } catch {
          // Ignore browser history rate-limit errors
        }
      }
    }, delayMs);
  }, []);

  useEffect(() => {
    scheduleShareUrlSync(120);
  }, [buildShareSearch, scheduleShareUrlSync]);

  useEffect(() => {
    return () => {
      if (urlSyncTimerRef.current !== null) {
        window.clearTimeout(urlSyncTimerRef.current);
      }
    };
  }, []);

  const shareCameraAppliedRef = useRef(false);
  useEffect(() => {
    if (shareCameraAppliedRef.current) return;
    if (pendingDeepLinkCountryRef.current) return;
    const link = initialDeepLink;
    const hasCamera =
      link.zoom2d !== undefined ||
      link.panX !== undefined ||
      link.panY !== undefined ||
      link.rotLambda !== undefined ||
      link.rotPhi !== undefined ||
      link.zoom3d !== undefined;
    setDailyDeskOpen(link.panel === 'desk');
    setIndustriesOpen(link.panel === 'industries');
    setCompareOpen(link.panel === 'compare');
    setSourcesOpen(link.panel === 'sources');
    if (link.panel === 'weather') {
      handleOpenWeatherPanel();
    } else {
      handleCloseWeatherPanel();
    }
    setYoutubeOpen(link.panel === 'tv');
    if (link.drawerClosed) setDrawerOpen(false);
    else if (link.country) setDrawerOpen(true);
    if (!hasCamera) {
      shareCameraAppliedRef.current = true;
      return;
    }
    const map = atlasMapRef.current;
    if (!map) return;
    const current = map.getCameraState();
    const camera: AtlasCameraState = {
      ...current,
      projectionMode: link.projection ?? current.projectionMode,
      regionFocus: link.region ?? current.regionFocus,
      subregion: (link.subregion as SubregionFilter) || current.subregion,
      zoom2d: link.zoom2d ?? current.zoom2d,
      pan2dNorm: {
        x: link.panX ?? current.pan2dNorm.x,
        y: link.panY ?? current.pan2dNorm.y,
      },
      rotation3d: [
        link.rotLambda ?? current.rotation3d[0],
        link.rotPhi ?? current.rotation3d[1],
        0,
      ],
      zoom3d: link.zoom3d ?? current.zoom3d,
      globeAutoSpin: false,
    };
    map.applyCameraState(camera, 'Shared view');
    shareCameraAppliedRef.current = true;
  }, [countries, worldFeatures, selectedIso3, initialDeepLink]);

  // Shareable Deep Link builder. Phones use the system share sheet; desktop copies the URL.
  const handleCopyShareLink = useCallback(async (): Promise<boolean> => {
    const search = buildShareSearch();
    const url = `${window.location.origin}/atlas${search}`;
    const countryName = selectedIso3 ? countriesByIso3[selectedIso3]?.name : null;
    const title = countryName ? `${countryName} on LEFATSHE.WORLD` : 'LEFATSHE.WORLD';
    const text = countryName
      ? `Open this view of ${countryName}.`
      : 'Open this atlas view.';
    window.history.replaceState(null, '', `/atlas${search}`);
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (coarse && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        setShareToast('Shared');
        window.setTimeout(() => setShareToast(null), 2200);
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return false;
      }
    }
    try {
      await navigator.clipboard?.writeText(url);
    } catch {
      // The address bar still holds the link.
    }
    setShareToast('Link copied');
    window.setTimeout(() => setShareToast(null), 2200);
    return true;
  }, [buildShareSearch, selectedIso3, countriesByIso3]);

  // Manual Refresh Live Data
  const handleRefreshLive = useCallback(async () => {
    setIsRefreshing(true);
    clearLiveDataCache();
    attemptedAiRef.current.clear();
    attemptedTrendsRef.current.clear();
    attemptedWorkforceRef.current.clear();
    attemptedHumanInterestRef.current.clear();
    setIndicatorsByIso3({});
    setDossiersByIso3({});
    setOfficialStatsByIso3({});
    setLiveFeedByIso3({});
    setAiIntelByIso3({});
    setTrendsByKey({});
    setHumanInterestByIso3({});
    setWorkforceByKey({});
    setAiErrorByIso3({});
    setTrendsErrorByKey({});
    setHumanInterestErrorByIso3({});
    setWorkforceErrorByKey({});
    setIndustrySnapshotsByIso3({});
    await Promise.all([
      loadBaseData('all', true),
      loadWeatherDisruptions(true),
      loadOceanTurmoil(true),
    ]);
    if (industriesOpen) {
      void ensureIndustrySnapshots(true);
    }
    if (selectedIso3) {
      void ensureCountryIndicators(selectedIso3, true);
      const selected = countriesByIso3[selectedIso3];
      if (selected) {
        void ensureCountryDossier(selected, true);
        void ensureCountryOfficialStats(selected, true);
        void ensureCountryLiveFeed(selected, true);
        void ensureCountryAiIntel(selected, true);
        void ensureCountryTrends(selected, trendsHorizon, true);
        void ensureCountryHumanInterest(selected, true);
      }
    }
  }, [
    loadBaseData,
    loadWeatherDisruptions,
    loadOceanTurmoil,
    industriesOpen,
    ensureIndustrySnapshots,
    selectedIso3,
    countriesByIso3,
    trendsHorizon,
    ensureCountryIndicators,
    ensureCountryDossier,
    ensureCountryOfficialStats,
    ensureCountryLiveFeed,
    ensureCountryAiIntel,
    ensureCountryTrends,
    ensureCountryHumanInterest,
  ]);

  // Pin / Unpin country for up to 3-country Compare
  const handleToggleCompare = useCallback(
    (iso3: string) => {
      setCompareSlots((prev) => {
        if (prev.includes(iso3)) {
          const remaining = prev.filter((x) => x !== iso3);
          return [remaining[0] ?? null, remaining[1] ?? null, remaining[2] ?? null];
        }
        if (!prev[0]) return [iso3, prev[1], prev[2]];
        if (!prev[1]) return [prev[0], iso3, prev[2]];
        if (!prev[2]) return [prev[0], prev[1], iso3];
        return [prev[0], prev[1], iso3];
      });
      void ensureCountryIndicators(iso3);
    },
    [ensureCountryIndicators]
  );

  const handleChangeCompareSlot = useCallback(
    (slotIndex: 0 | 1 | 2, iso3: string | null) => {
      setCompareSlots((prev) => {
        const next: [string | null, string | null, string | null] = [prev[0], prev[1], prev[2]];
        next[slotIndex] = iso3;
        return next;
      });
      if (iso3) {
        void ensureCountryIndicators(iso3);
      }
    },
    [ensureCountryIndicators]
  );

  const handleSelectComparePreset = useCallback(
    (isos: [string, string, string | null]) => {
      setCompareSlots(isos);
      void ensureCountryIndicators(isos[0]);
      void ensureCountryIndicators(isos[1]);
      if (isos[2]) void ensureCountryIndicators(isos[2]);
    },
    [ensureCountryIndicators]
  );

  const handleSwapCompareSlots = useCallback(() => {
    setCompareSlots((prev) => [prev[1], prev[0], prev[2]]);
  }, []);

  const handleResetCompare = useCallback(() => {
    setCompareSlots([null, null, null]);
  }, []);

  // On-demand Live Public Country Briefing
  const handleRequestBriefing = useCallback(
    async (country: CountryMetadata) => {
      const iso3 = country.cca3;
      setLoadingBriefingIso3((prev) => ({ ...prev, [iso3]: true }));
      setBriefingErrorByIso3((prev) => ({ ...prev, [iso3]: null }));

      const ov = overviewByIso3[iso3];
      const ind = indicatorsByIso3[iso3];
      const gdpVal = ind?.['NY.GDP.MKTP.CD']?.latest?.value ?? ov?.gdp?.value ?? null;
      const popVal = ind?.['SP.POP.TOTL']?.latest?.value ?? ov?.population?.value ?? null;
      const growthVal = ind?.['NY.GDP.MKTP.KD.ZG']?.latest?.value ?? ov?.gdpGrowth?.value ?? null;

      try {
        const brief = await fetchCountryBriefing({
          iso3,
          countryName: country.name,
          subregion: country.africaSubregion ?? country.subregion,
          capital: country.capital,
          gdpDisplay: formatCompactCurrency(gdpVal),
          populationDisplay: formatCompactNumber(popVal),
          gdpGrowthDisplay: formatPercent(growthVal, 1),
        });
        setBriefingsByIso3((prev) => ({ ...prev, [iso3]: brief }));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to load Live 2026 Intelligence Brief.';
        setBriefingErrorByIso3((prev) => ({ ...prev, [iso3]: message }));
      } finally {
        setLoadingBriefingIso3((prev) => ({ ...prev, [iso3]: false }));
      }
    },
    [overviewByIso3, indicatorsByIso3]
  );

  // On-demand Grounded Industry Sector Deep-Dive
  const handleRequestSectorReport = useCallback(
    async (
      country: CountryMetadata,
      sectorId: IndustrySectorId,
      worldBankContext: string,
      forceRefresh = false,
      subSector?: SubIndustryDefinition | null
    ) => {
      const key = `${country.cca3}:${sectorId}:${subSector?.id || 'all'}`;
      setLoadingSectorKeys((prev) => ({ ...prev, [key]: true }));
      setSectorErrorsByKey((prev) => ({ ...prev, [key]: null }));

      try {
        const report = await fetchCountrySectorReport({
          iso3: country.cca3,
          countryName: country.name,
          subregion: country.africaSubregion ?? country.subregion,
          sectorId,
          subSectorId: subSector?.id,
          subSectorLabel: subSector?.shortLabel,
          searchKeywords: subSector?.searchKeywords,
          worldBankContext,
          forceRefresh,
        });
        setSectorReportsByKey((prev) => ({
          ...prev,
          [key]: report,
          ...(!subSector ? { [`${country.cca3}:${sectorId}`]: report } : {}),
        }));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to load live industry sector report.';
        setSectorErrorsByKey((prev) => ({ ...prev, [key]: message }));
      } finally {
        setLoadingSectorKeys((prev) => ({ ...prev, [key]: false }));
      }
    },
    []
  );

  // Compute Choropleth Scale scoped to current focus
  const choroplethScale = useMemo(() => {
    const metricMeta =
      CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0];
    const scopedCountries = countries.filter((c) => matchesRegionFocus(c, regionFocus, 'All'));
    const values: number[] = [];
    for (const c of scopedCountries) {
      const pt = getOverviewMetricPoint(overviewByIso3[c.cca3], activeMetric);
      if (pt && Number.isFinite(pt.value)) {
        values.push(pt.value);
      }
    }
    return computeChoroplethScale(values, metricMeta.scaleType);
  }, [countries, overviewByIso3, activeMetric, regionFocus]);

  const regionalSummary = useMemo(
    () => computeRegionalSummary(countries, overviewByIso3, regionFocus, subregion),
    [countries, overviewByIso3, regionFocus, subregion]
  );

  const africaLaborBenchmarks = useMemo(
    () => computeContinentalAverages(countries, overviewByIso3),
    [countries, overviewByIso3]
  );

  const rankedCountries = useMemo(
    () =>
      getTopRankedCountries(
        countries,
        overviewByIso3,
        activeMetric,
        regionFocus,
        subregion
      ),
    [countries, overviewByIso3, activeMetric, regionFocus, subregion]
  );

  const handleOpenLiveRadio = useCallback(() => {
    const targetCountry =
      selectedCountry ?? radio.activeCountry ?? rankedCountries[0]?.country ?? countries[0] ?? null;
    if (!targetCountry) return;
    openCountryWithTarget(targetCountry, 'radio', 'all');
  }, [selectedCountry, radio.activeCountry, rankedCountries, countries, openCountryWithTarget]);

  // Global shortcuts: R for random nation, B for Live Radio, M for Mute/Maps, H to toggle Focus Mode, Esc to dismiss open overlays
  useEffect(() => {
    const onShortcutKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const hasBlockingModal =
        gamesModal.open ||
        kidPlanetLabOpen ||
        compareOpen ||
        sourcesOpen ||
        industriesOpen ||
        researchWindow.open ||
        quickHelpOpen;

      if (!hasBlockingModal && (e.key === 'r' || e.key === 'R')) {
        handleExploreRandom();
      } else if (!hasBlockingModal && (e.key === 'd' || e.key === 'D')) {
        if (dailyDeskOpen) {
          setDailyDeskOpen(false);
        } else {
          handleOpenDailyDesk();
        }
      } else if (!hasBlockingModal && (e.key === 'w' || e.key === 'W')) {
        handleToggleWeatherPanel();
      } else if (!hasBlockingModal && (e.key === 'b' || e.key === 'B')) {
        handleOpenLiveRadio();
      } else if (!hasBlockingModal && (e.key === 'm' || e.key === 'M')) {
        if (radio.tunerVisible) {
          radio.toggleMute();
        } else {
          handleToggleMapGallery();
        }
      } else if (!hasBlockingModal && (e.key === 'h' || e.key === 'H')) {
        setFocusMode((v) => !v);
      } else if (
        (e.key === '+' || e.key === '=') &&
        !hasBlockingModal &&
        !drawerOpen &&
        !flowPopup.open &&
        !dailyDeskOpen
      ) {
        e.preventDefault();
        setZoomCommand((c) => ({ seq: c.seq + 1, type: 'in' }));
      } else if (
        e.key === '-' &&
        !hasBlockingModal &&
        !drawerOpen &&
        !flowPopup.open &&
        !dailyDeskOpen
      ) {
        e.preventDefault();
        setZoomCommand((c) => ({ seq: c.seq + 1, type: 'out' }));
      } else if (
        e.key === '0' &&
        !hasBlockingModal &&
        !drawerOpen &&
        !flowPopup.open &&
        !dailyDeskOpen
      ) {
        e.preventDefault();
        setZoomCommand((c) => ({ seq: c.seq + 1, type: 'reset' }));
      } else if (e.key === '?' && !hasBlockingModal) {
        e.preventDefault();
        handleOpenQuickHelp();
      } else if (e.key === 'Escape' && quickHelpOpen) {
        setQuickHelpOpen(false);
      } else if (e.key === 'Escape' && !hasBlockingModal && !dailyDeskOpen && !flowPopup.open) {
        if (mapGalleryOpen) {
          handleCloseMapGallery();
        } else if (weatherPanelOpen) {
          handleCloseWeatherPanel();
        } else if (studioOpen) {
          handleCloseStudio();
        } else if (focusMode && !drawerOpen) {
          setFocusMode(false);
        }
      }
    };
    window.addEventListener('keydown', onShortcutKey);
    return () => window.removeEventListener('keydown', onShortcutKey);
  }, [
    handleExploreRandom,
    handleOpenDailyDesk,
    handleOpenQuickHelp,
    handleToggleWeatherPanel,
    handleOpenLiveRadio,
    handleToggleMapGallery,
    handleCloseMapGallery,
    handleCloseWeatherPanel,
    handleCloseStudio,
    mapGalleryOpen,
    weatherPanelOpen,
    studioOpen,
    radio.tunerVisible,
    radio.toggleMute,
    focusMode,
    drawerOpen,
    flowPopup.open,
    compareOpen,
    sourcesOpen,
    industriesOpen,
    gamesModal.open,
    kidPlanetLabOpen,
    dailyDeskOpen,
    researchWindow.open,
    quickHelpOpen,
  ]);

  const handleStepRankedCountry = useCallback(
    (direction: -1 | 1) => {
      if (!selectedIso3 || rankedCountries.length < 2) return;
      const idx = rankedCountries.findIndex((r) => r.country.cca3 === selectedIso3);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + direction + rankedCountries.length) % rankedCountries.length;
      openCountryWithTarget(
        rankedCountries[nextIdx].country,
        activeDrawerTab,
        activeSectorId
      );
    },
    [
      selectedIso3,
      rankedCountries,
      openCountryWithTarget,
      activeDrawerTab,
      activeSectorId,
    ]
  );

  const activeMetricMeta = useMemo(
    () => CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0],
    [activeMetric]
  );

  const metricYearSpan = useMemo(
    () => summarizeMetricYears(overviewByIso3, activeMetric),
    [overviewByIso3, activeMetric]
  );
  const metricFreshnessLabel = useMemo(
    () =>
      describeMetricFreshness({
        metric: activeMetric,
        yearSpan: metricYearSpan,
        catalogUpdated: wbCatalogUpdated,
        aiBenchmarkYear: metricYearSpan?.maxYear ?? 2025,
      }),
    [activeMetric, metricYearSpan, wbCatalogUpdated]
  );

  const selectedRegionRankInfo = useMemo(() => {
    if (!selectedIso3) return null;
    const rank = computeRegionRank(
      selectedIso3,
      activeMetric,
      countriesByIso3,
      overviewByIso3,
      regionFocus
    );
    if (!rank) return null;
    return {
      ...rank,
      metricShortLabel: activeMetricMeta.shortLabel,
    };
  }, [
    selectedIso3,
    activeMetric,
    countriesByIso3,
    overviewByIso3,
    regionFocus,
    activeMetricMeta.shortLabel,
  ]);

  const activeCompareIso3s = compareSlots.filter((s): s is string => Boolean(s));
  const activeTrendsKey = selectedIso3 ? `${selectedIso3}:${trendsHorizon}` : '';

  useEffect(() => {
    return () => {
      if (bookmarkNoticeTimerRef.current !== null) {
        window.clearTimeout(bookmarkNoticeTimerRef.current);
      }
    };
  }, []);

  const flashBookmarkNotice = useCallback((message: string) => {
    setBookmarkNotice(message);
    if (bookmarkNoticeTimerRef.current !== null) {
      window.clearTimeout(bookmarkNoticeTimerRef.current);
    }
    bookmarkNoticeTimerRef.current = window.setTimeout(() => {
      setBookmarkNotice(null);
      bookmarkNoticeTimerRef.current = null;
    }, 3000);
  }, []);

  const persistBookmarksList = useCallback(
    (nextList: AtlasBookmark[], successMessage: string) => {
      const result = saveBookmarksToStorage(nextList);
      if (result.trimmedThumbnails) {
        setBookmarks(loadBookmarksFromStorage());
        flashBookmarkNotice(
          result.ok
            ? `${successMessage} (trimmed oldest preview for storage space)`
            : 'Browser storage full — unable to save bookmark.'
        );
      } else {
        setBookmarks(nextList.slice(0, MAX_SAVED_BOOKMARKS));
        flashBookmarkNotice(
          result.ok ? successMessage : 'Browser storage unavailable — kept for this session.'
        );
      }
    },
    [flashBookmarkNotice]
  );

  const captureCurrentBookmarkPayload = useCallback(async () => {
    const camera = atlasMapRef.current?.getCameraState() ?? {
      projectionMode,
      regionFocus,
      subregion,
      pan2dNorm: { x: 0, y: 0 },
      zoom2d: 1,
      rotation3d: [-19, -2, 0] as [number, number, number],
      zoom3d: 1,
      globeAutoSpin,
    };
    const screenshotDataUrl = (await atlasMapRef.current?.captureViewportScreenshot()) ?? null;
    return {
      camera,
      screenshotDataUrl,
      layers: {
        visualTheme,
        photorealOverlayOpacity,
        activeMetric,
        activeMapType,
        particleLayers: { ...particleLayers },
        viewVisibility: { ...viewVisibility },
      },
      selectedIso3,
    };
  }, [
    projectionMode,
    regionFocus,
    subregion,
    globeAutoSpin,
    visualTheme,
    photorealOverlayOpacity,
    activeMetric,
    activeMapType,
    particleLayers,
    viewVisibility,
    selectedIso3,
  ]);

  const handleSaveBookmark = useCallback(
    async (customName?: string) => {
      if (isCapturingBookmark) return;
      setIsCapturingBookmark(true);
      try {
        const snapshot = await captureCurrentBookmarkPayload();
        const selectedCountryName = selectedIso3 ? countriesByIso3[selectedIso3]?.name ?? null : null;
        const resolvedName =
          customName?.trim().slice(0, 80) ||
          buildDefaultBookmarkName({
            projectionMode: snapshot.camera.projectionMode,
            regionFocus: snapshot.camera.regionFocus,
            subregion: snapshot.camera.subregion,
            activeMetric: snapshot.layers.activeMetric,
            selectedCountryName,
          });
        const id =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        const nextBookmark: AtlasBookmark = {
          id,
          name: resolvedName,
          createdAt: new Date().toISOString(),
          screenshotDataUrl: snapshot.screenshotDataUrl,
          camera: snapshot.camera,
          layers: snapshot.layers,
          selectedIso3: snapshot.selectedIso3,
        };

        const nextList = [nextBookmark, ...bookmarks].slice(0, MAX_SAVED_BOOKMARKS);
        setActiveBookmarkId(nextBookmark.id);
        persistBookmarksList(nextList, `Saved "${resolvedName}"`);
      } finally {
        setIsCapturingBookmark(false);
      }
    },
    [
      isCapturingBookmark,
      captureCurrentBookmarkPayload,
      selectedIso3,
      countriesByIso3,
      bookmarks,
      persistBookmarksList,
    ]
  );

  const handleRestoreBookmark = useCallback(
    (bookmark: AtlasBookmark) => {
      // Arm camera restore BEFORE committing region/projection/country state changes
      atlasMapRef.current?.applyCameraState(bookmark.camera, bookmark.name);

      setVisualTheme(bookmark.layers.visualTheme);
      setPhotorealOverlayOpacity(bookmark.layers.photorealOverlayOpacity);
      setActiveMetric(bookmark.layers.activeMetric);
      if (bookmark.layers.activeMapType) {
        setActiveMapType(bookmark.layers.activeMapType);
      }
      setParticleLayers({ ...bookmark.layers.particleLayers });
      setViewVisibility({ ...bookmark.layers.viewVisibility });

      setGlobeAutoSpin(bookmark.camera.globeAutoSpin);
      setCinematicFlyover(false);
      void handleChangeRegion(bookmark.camera.regionFocus);
      setSubregion(bookmark.camera.subregion);
      setProjectionMode(bookmark.camera.projectionMode);
      setSelectedIso3(bookmark.selectedIso3);
      setDrawerOpen(false);
      setFlowPopup((prev) => ({ ...prev, open: false }));

      setActiveBookmarkId(bookmark.id);
      flashBookmarkNotice(`Restored "${bookmark.name}"`);
    },
    [handleChangeRegion, flashBookmarkNotice]
  );

  const handleRenameBookmark = useCallback(
    (id: string, nextName: string) => {
      const cleaned = nextName.trim().slice(0, 80);
      if (!cleaned) return;
      const nextList = bookmarks.map((b) => (b.id === id ? { ...b, name: cleaned } : b));
      persistBookmarksList(nextList, `Renamed to "${cleaned}"`);
    },
    [bookmarks, persistBookmarksList]
  );

  const handleUpdateBookmarkSnapshot = useCallback(
    async (id: string) => {
      if (isCapturingBookmark) return;
      setIsCapturingBookmark(true);
      try {
        const snapshot = await captureCurrentBookmarkPayload();
        let targetName = 'bookmark';
        const nextList = bookmarks.map((b) => {
          if (b.id !== id) return b;
          targetName = b.name;
          return {
            ...b,
            createdAt: new Date().toISOString(),
            screenshotDataUrl: snapshot.screenshotDataUrl,
            camera: snapshot.camera,
            layers: snapshot.layers,
            selectedIso3: snapshot.selectedIso3,
          };
        });
        setActiveBookmarkId(id);
        persistBookmarksList(nextList, `Updated "${targetName}" snapshot`);
      } finally {
        setIsCapturingBookmark(false);
      }
    },
    [isCapturingBookmark, captureCurrentBookmarkPayload, bookmarks, persistBookmarksList]
  );

  const handleDeleteBookmark = useCallback(
    (id: string) => {
      const nextList = bookmarks.filter((b) => b.id !== id);
      if (activeBookmarkId === id) setActiveBookmarkId(null);
      persistBookmarksList(nextList, 'Deleted bookmark');
    },
    [bookmarks, activeBookmarkId, persistBookmarksList]
  );

  const handleClearAllBookmarks = useCallback(() => {
    setActiveBookmarkId(null);
    persistBookmarksList([], 'Cleared all bookmarks');
  }, [persistBookmarksList]);

  const handleReplayIntro = useCallback(() => {
    setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
    setDrawerOpen(false);
    setSelectedIso3(null);
    setDailyDeskOpen(false);
    setCompareOpen(false);
    setIndustriesOpen(false);
    setSourcesOpen(false);
    setQuickHelpOpen(false);
    setFocusMode(false);
    setRegionFocus('global');
    setSubregion('All');
    setProjectionMode('3d');
    setHudRevealReady(false);
    setSolarIntroActive(true);
  }, [isMobile]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-projection={projectionMode}
        className="relative h-[100dvh] w-full overflow-hidden bg-[#DBE7F4] dark:bg-[#070B14] text-slate-900 dark:text-slate-100"
      >
        <a
          href="#atlas-map"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-xl focus:bg-cyan-400 focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
        >
          Skip to map
        </a>
        {shareToast && (
          <div
            role="status"
            data-testid="share-toast"
            className="pointer-events-none fixed bottom-20 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-slate-950/90 px-4 py-2 text-sm font-medium text-white shadow-lg md:bottom-6"
          >
            {shareToast}
          </div>
        )}
        {/* Top Floating Liquid Glass Navigation, Unified Region Switcher, Focus Mode & Display Settings */}
        <AnimatePresence>
          {!hudSuppressed && (
            <TopBar
              key="atlas-topbar"
              regionFocus={regionFocus}
              subregion={subregion}
              visualTheme={visualTheme}
              reducedTransparency={reducedTransparency}
              viewVisibility={viewVisibility}
              weatherPanelOpen={weatherPanelOpen}
              focusMode={focusMode}
              legendVisible={legendVisible}
              activePopover={overlayState.topPopover}
              countries={countries}
              overviewByIso3={overviewByIso3}
              compareCount={activeCompareIso3s.length}
              lastUpdatedTs={lastUpdatedTs}
              isRefreshing={isRefreshing}
              onTogglePopover={handleToggleTopPopover}
              onClosePopovers={handleCloseTopPopovers}
              onChangeRegion={(r) => void handleChangeRegion(r)}
              onChangeVisualTheme={setVisualTheme}
              onToggleReducedTransparency={() => setReducedTransparency((v) => !v)}
              onToggleViewVisibility={handleToggleViewVisibility}
              onToggleWeatherPanel={handleToggleWeatherPanel}
              onToggleFocusMode={() => {
                setOverlayState((prev) => dismissTransientOverlays(prev, isMobile));
                setFocusMode((v) => !v);
              }}
              onToggleLegendVisible={() => setLegendVisible((v) => !v)}
              onResetDefaultLayout={handleResetDefaultLayout}
              onSelectCountry={handleSelectCountry}
              onSelectSuggestion={handleSelectUniversalSuggestion}
              industriesOpen={industriesOpen}
              onOpenIndustries={() => handleOpenIndustries()}
              onOpenCompare={handleOpenCompare}
              kidMode={kidMode}
              gamesOpen={gamesModal.open}
              onToggleKidMode={handleToggleKidMode}
              onOpenGames={handleOpenGames}
              onOpenPlanetLab={handleOpenPlanetLab}
              onRefreshLive={() => void handleRefreshLive()}
              onOpenSources={handleOpenSources}
              onCopyShareLink={handleCopyShareLink}
              freshnessLabel={metricFreshnessLabel}
              isOnline={isOnline}
              offlineCacheStatus={offlineCacheStatus}
              isWarmingOfflineCache={isWarmingOfflineCache}
              onWarmOfflineCache={() => void handleWarmOfflineCache()}
              pinnedIso3s={pinnedIso3s}
              recentIso3s={recentIso3s}
              dailyDeskOpen={dailyDeskOpen}
              onOpenDailyDesk={handleOpenDailyDesk}
              onOpenQuickHelp={handleOpenQuickHelp}
              onReplayIntro={handleReplayIntro}
            />
          )}
        </AnimatePresence>

        {/* Unobtrusive first-visit quick starter strip (auto-dismisses once user clicks a country) */}
        <NoviceQuickGuide
          visible={
            !hudSuppressed &&
            !kidMode &&
            !drawerOpen &&
            !noviceGuideDismissed &&
            !quickHelpOpen &&
            !dailyDeskOpen &&
            !compareOpen &&
            !industriesOpen &&
            !sourcesOpen &&
            !gamesModal.open &&
            !kidPlanetLabOpen &&
            !weatherPanelOpen &&
            !studioOpen &&
            !mapGalleryOpen &&
            !deepLinkNotice &&
            !loadError &&
            overlayState.topPopover === 'none'
          }
          featuredCountries={featuredStarterCountries}
          onPickCountry={handlePickStarterCountry}
          onOpenHelp={handleOpenQuickHelp}
          onDismiss={handleDismissNoviceGuide}
        />

        {/* Non-Intrusive Offline Status Banner (visible only when offline) */}
        <OfflineIndicator isOnline={isOnline} cacheStatus={offlineCacheStatus} />

        {/* Whisper-quiet Show Controls Pill in Focus Mode */}
        <AnimatePresence>
          {focusMode && (
            <motion.button
              key="exit-focus-mode-pill"
              variants={popoverZoomVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              type="button"
              data-testid="exit-focus-mode"
              onClick={() => setFocusMode(false)}
              title="Restore map controls (Press H or Esc)"
              className="fixed right-4 top-4 z-40 glass-interactive flex items-center gap-2 rounded-full liquid-glass modal-luminous-shell px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:border-cyan-500/45"
            >
              <Eye className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Show Controls</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Non-blocking Live API Notices & Error Stack */}
        {(deepLinkNotice || loadError) && (
          <div className="pointer-events-none fixed left-1/2 top-[var(--atlas-hud-top)] z-30 flex w-full max-w-[min(92vw,30rem)] -translate-x-1/2 flex-col items-center gap-2">
            {deepLinkNotice && (
              <div
                role="status"
                className="atlas-toast-bar pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-400/40 bg-slate-50/95 px-4 py-2 text-xs text-slate-900 shadow-lg dark:border-white/15 dark:bg-slate-950/90 dark:text-slate-100"
              >
                <span>{deepLinkNotice}</span>
                <button
                  type="button"
                  onClick={() => setDeepLinkNotice(null)}
                  className="shrink-0 font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {loadError && (
              <div
                role="alert"
                className="atlas-toast-bar pointer-events-auto flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-50/95 px-4 py-2 text-xs text-amber-900 shadow-lg dark:bg-amber-950/90 dark:text-amber-100"
              >
                <span>{loadError}</span>
                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleRefreshLive()}
                    className="font-semibold underline hover:text-amber-950 dark:hover:text-white"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoadError(null)}
                    className="font-medium opacity-80 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Full-Viewport Interactive Cartographic Canvas with Smooth Damped Zoom/Inertia */}
        <main id="atlas-map" className="h-full w-full">
          <Suspense
            fallback={
              solarIntroActive ? (
                <SolarIntroPending
                  isLight={visualTheme === 'light'}
                  destinationLabel={introTargetCountry?.name ?? null}
                  onSkip={() => {
                    setIntroArrivalPending(false);
                    setSolarIntroActive(false);
                    setHudRevealReady(true);
                  }}
                />
              ) : (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${
                    visualTheme === 'light' ? 'bg-[#D4E6F8]' : 'bg-[#07111f]'
                  }`}
                />
              )
            }
          >
          <AtlasMap
            ref={atlasMapRef}
            features={worldFeatures}
            countriesByCcn3={countriesByCcn3}
            countriesByIso3={countriesByIso3}
            overviewByIso3={overviewByIso3}
            regionFocus={regionFocus}
            subregion={subregion}
            projectionMode={projectionMode}
            visualTheme={visualTheme}
            photorealOverlayOpacity={photorealOverlayOpacity}
            globeAutoSpin={
              globeAutoSpin &&
              overlayState.topPopover === 'none' &&
              !kidPlanetLabOpen &&
              !gamesModal.open &&
              !compareOpen &&
              !industriesOpen &&
              !sourcesOpen &&
              !dailyDeskOpen
            }
            cinematicFlyover={cinematicFlyover}
            drawerOpen={drawerOpen && Boolean(selectedCountry)}
            youtubeFloatingOpen={youtubeOpen && youtubeMode === 'floating'}
            particleLayers={particleLayers}
            showOceanWaves={showOceanWaves}
            showWeatherDisruptions={showWeatherDisruptions}
            weatherDisruptions={weatherDisruptionsPayload?.events ?? []}
            oceanTurmoil={oceanTurmoilPayload?.events ?? []}
            viewVisibility={viewVisibility}
            selectedDisruptionId={selectedDisruptionId}
            focusCoords={focusCoords}
            selectedCorridorId={selectedCorridorId}
            activeMetric={activeMetric}
            activeMapType={activeMapType}
            mapSubOptions={mapSubOptions}
            choroplethScale={choroplethScale}
            selectedIso3={selectedIso3}
            compareIso3s={activeCompareIso3s}
            zoomCommand={zoomCommand}
            onStopAutoSpin={() => setGlobeAutoSpin(false)}
            onStopCinematicFlyover={() => setCinematicFlyover(false)}
            onCameraSettled={() => {
              if (!isContinuousOrbitRef.current) {
                scheduleShareUrlSync(180);
              }
            }}
            onSelectCountry={handleSelectCountry}
            onSelectCorridor={handleSelectCorridor}
            onSelectDisruption={(ev) => {
              handleLocateDisruption(ev);
              handleOpenWeatherPanel();
            }}
            solarIntroActive={solarIntroActive}
            skipInitialAssembly={initialAutostartSkipRef.current}
            introTargetCountry={introTargetCountry}
            pauseAmbientMotion={
              dailyDeskOpen ||
              compareOpen ||
              industriesOpen ||
              sourcesOpen ||
              gamesModal.open ||
              kidPlanetLabOpen ||
              quickHelpOpen ||
              (isMobile && drawerOpen)
            }
            onSolarIntroHandoff={() => setHudRevealReady(true)}
            onSolarIntroComplete={() => {
              setSolarIntroActive(false);
              setHudRevealReady(true);
            }}
            onSolarIntroSkip={() => {
              setIntroArrivalPending(false);
              setSolarIntroActive(false);
              setHudRevealReady(true);
            }}
            onIntroArrivalComplete={() => {
              setIntroArrivalPending(false);
              setSolarIntroActive(false);
              setHudRevealReady(true);
            }}
          />
          </Suspense>
        </main>

        {/* Left Tuckable 3-Tab Map Studio (Desktop) / Layers Bottom Sheet (Mobile) & Right Spatial Navigation Stack */}
        <AnimatePresence>
          {!hudSuppressed && !kidMode && (
            <motion.div
              key="atlas-controls-hud-wrap"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <MapControlsHud
                key="atlas-controls-hud"
              regionFocus={regionFocus}
              subregion={subregion}
              visualTheme={visualTheme}
              photorealOverlayOpacity={photorealOverlayOpacity}
              globeAutoSpin={globeAutoSpin}
              cinematicFlyover={cinematicFlyover}
              particleLayers={particleLayers}
              viewVisibility={viewVisibility}
              showOceanWaves={showOceanWaves}
              showWeatherDisruptions={showWeatherDisruptions}
              oceanTurmoilCount={oceanTurmoilPayload?.events.length ?? 0}
              weatherDisruptionsCount={weatherDisruptionsPayload?.events.length ?? 0}
              weatherPanelOpen={weatherPanelOpen}
              activeMetric={activeMetric}
              activeMapType={activeMapType}
              mapGalleryOpen={mapGalleryOpen}
              projectionMode={projectionMode}
              studioOpen={studioOpen}
              isMobile={isMobile}
              spatialHudHidden={spatialHudHidden}
              leftHudHidden={isTablet && drawerOpen}
              drawerOpen={drawerOpen}
              topLeftMaxHeightCss={desktopHudClearance.topLeftMaxHeightCss}
              selectedCountryName={selectedIso3 ? countriesByIso3[selectedIso3]?.name ?? null : null}
              bookmarks={bookmarks}
              activeBookmarkId={activeBookmarkId}
              isCapturingBookmark={isCapturingBookmark}
              bookmarkNotice={bookmarkNotice}
              onToggleMapGallery={handleToggleMapGallery}
              onToggleStudio={handleToggleStudio}
              onCloseStudio={handleCloseStudio}
              onSaveBookmark={handleSaveBookmark}
              onRestoreBookmark={handleRestoreBookmark}
              onRenameBookmark={handleRenameBookmark}
              onUpdateBookmarkSnapshot={handleUpdateBookmarkSnapshot}
              onDeleteBookmark={handleDeleteBookmark}
              onClearAllBookmarks={handleClearAllBookmarks}
              onChangeMetric={setActiveMetric}
              onChangeSubregion={setSubregion}
              onChangeProjection={setProjectionMode}
              onChangePhotorealOverlayOpacity={setPhotorealOverlayOpacity}
              onToggleGlobeAutoSpin={() =>
                setGlobeAutoSpin((v) => {
                  const next = !v;
                  if (next) setCinematicFlyover(false);
                  return next;
                })
              }
              onToggleCinematicFlyover={() =>
                setCinematicFlyover((v) => {
                  const next = !v;
                  if (next) setGlobeAutoSpin(false);
                  return next;
                })
              }
              onToggleParticleLayer={handleToggleParticleLayer}
              onToggleViewVisibility={handleToggleViewVisibility}
              onToggleOceanWaves={() => handleToggleViewVisibility('oceanContours')}
              onToggleWeatherDisruptions={() => handleToggleViewVisibility('hazards')}
              onToggleWeatherPanel={handleToggleWeatherPanel}
              onZoomIn={() => setZoomCommand((c) => ({ seq: c.seq + 1, type: 'in' }))}
              onZoomOut={() => setZoomCommand((c) => ({ seq: c.seq + 1, type: 'out' }))}
              onResetView={() => setZoomCommand((c) => ({ seq: c.seq + 1, type: 'reset' }))}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Searchable 27-Map-Type Cartographic Gallery Popover / Mobile Sheet */}
        {!hudSuppressed && !kidMode && (
          <MapTypeGallery
            isOpen={mapGalleryOpen}
            onClose={handleCloseMapGallery}
            activeMapType={activeMapType}
            onSelectMapType={handleSelectMapType}
            subOptions={mapSubOptions}
            onChangeSubOptions={handleChangeMapSubOptions}
            visualTheme={visualTheme}
            isMobile={isMobile}
            desktopMaxHeightCss={desktopHudClearance.mapGalleryMaxHeightCss}
          />
        )}

        {/* Collapsible Liquid-Glass Map Legend (Desktop) / Legend Bottom Sheet (Mobile) */}
        <AnimatePresence>
          {!hudSuppressed && !kidMode && legendVisible && !(isTablet && drawerOpen) && (
            <motion.div
              key="atlas-map-legend-wrap"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            >
              <MapLegend
                key="atlas-map-legend"
            activeMetric={activeMetric}
            activeMapType={activeMapType}
            mapSubOptions={mapSubOptions}
            choroplethScale={choroplethScale}
            visualTheme={visualTheme}
            photorealOverlayOpacity={photorealOverlayOpacity}
            particleLayers={particleLayers}
            viewVisibility={viewVisibility}
            oceanTurmoilCount={oceanTurmoilPayload?.events.length ?? 0}
            weatherDisruptionsCount={weatherDisruptionsPayload?.events.length ?? 0}
            bottomDockVisible={viewVisibility.bottomDock}
            liveFeedVisible={viewVisibility.countryLiveFeed}
            radioTunerVisible={radio.tunerVisible}
            bottomOffsetPx={desktopHudClearance.legendBottomPx}
            maxHeightCss={desktopHudClearance.bottomPanelMaxHeightCss}
            hiddenByRadioExpanded={radioExpanded}
            expanded={legendExpanded}
            isMobile={isMobile}
            freshnessLabel={metricFreshnessLabel}
            onToggleExpanded={handleToggleLegend}
            onClose={handleCloseLegend}
            onToggleParticleLayer={handleToggleParticleLayer}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Live 24-48h Ocean Turmoil & Global Weather Hazards Watch */}
        {(weatherPanelOpen || weatherPanelEverOpened) && !kidMode && (
          <Suspense fallback={null}>
            <WeatherDisruptionsPanel
              open={!hudSuppressed && weatherPanelOpen && !drawerOpen && !flowPopup.open}
              isMobile={isMobile}
              desktopBottomPx={desktopHudClearance.railBottomPx}
              desktopMaxHeightCss={desktopHudClearance.bottomPanelMaxHeightCss}
              payload={weatherDisruptionsPayload}
              oceanTurmoil={oceanTurmoilPayload}
              loading={loadingWeatherDisruptions}
              loadingTurmoil={loadingOceanTurmoil}
              selectedDisruptionId={selectedDisruptionId}
              selectedTurmoilId={selectedTurmoilId}
              showHazardsOnMap={showWeatherDisruptions}
              showOceanContoursOnMap={showOceanWaves}
              onSelectEvent={(ev) => {
                handleLocateDisruption(ev);
                if (isMobile) handleCloseWeatherPanel();
              }}
              onSelectTurmoil={(ev) => {
                handleLocateTurmoil(ev);
                if (isMobile) handleCloseWeatherPanel();
              }}
              onWatchDisruptionNews={(ev) => openYouTubeForDisruption(ev, 'floating')}
              onWatchTurmoilNews={(ev) => openYouTubeForTurmoil(ev, 'floating')}
              onToggleHazardsOnMap={() => handleToggleViewVisibility('hazards')}
              onToggleOceanContoursOnMap={() => handleToggleViewVisibility('oceanContours')}
              onRefresh={() => {
                void loadWeatherDisruptions(true);
                void loadOceanTurmoil(true);
              }}
              onClose={handleCloseWeatherPanel}
            />
          </Suspense>
        )}

        {/* Interactive Trade Channel Commodity & Annual Value Inspector */}
        {!kidMode && viewVisibility.tradeInspector && (
          <TradeChannelInspector
            particleLayers={particleLayers}
            selectedCorridorId={selectedCorridorId}
            defaultCollapsed={
              !initialDeepLink.corridor &&
              !initialDeepLink.shipping &&
              !initialDeepLink.rail &&
              !initialDeepLink.cables
            }
            isMobile={isMobile}
            mobileSheetOpen={overlayState.mobileSheet === 'trade'}
            liveFeedVisible={viewVisibility.countryLiveFeed}
            desktopBottomPx={desktopHudClearance.railBottomPx}
            desktopMaxHeightCss={desktopHudClearance.bottomPanelMaxHeightCss}
            mobileBottomPx={mobileFloatingOffsets.tradePillBottomPx}
            hiddenByDrawer={
              hudSuppressed ||
              drawerOpen ||
              flowPopup.open ||
              weatherPanelOpen ||
              (isMobile &&
                overlayState.mobileSheet !== 'none' &&
                overlayState.mobileSheet !== 'trade')
            }
            onOpenMobileSheet={() => handleSelectMobileSheet('trade')}
            onCloseMobileSheet={handleCloseMobileSheet}
            onSelectCorridor={handleSelectCorridor}
            onWatchCorridorNews={(corridor) => openYouTubeForCorridor(corridor, 'floating')}
            onDisableAllFlows={handleDisableAllFlows}
          />
        )}

        {/* Thumb-Zone Mobile Command Dock & Stats/Tools Bottom Sheets (< 768px) */}
        {!kidMode && isMobile && !hudSuppressed && !drawerOpen && !flowPopup.open && (
          <MobileCommandDock
            activeSheet={overlayState.mobileSheet}
            activeMetricShortLabel={activeMetricMeta.shortLabel}
            activeFlowsCount={
              (particleLayers.shippingLanes ? 1 : 0) +
              (particleLayers.airRoutes ? 1 : 0) +
              (particleLayers.railCorridors ? 1 : 0) +
              (particleLayers.internetCables ? 1 : 0)
            }
            compareCount={activeCompareIso3s.length}
            weatherCount={
              (weatherDisruptionsPayload?.events.length ?? 0) +
              (oceanTurmoilPayload?.events.length ?? 0)
            }
            liveFeedVisible={viewVisibility.countryLiveFeed}
            summary={regionalSummary}
            regionFocus={regionFocus}
            subregion={subregion}
            activeMetric={activeMetric}
            topRanked={rankedCountries}
            isLoading={isInitialLoading}
            isRefreshing={isRefreshing}
            youtubePlayerOpen={youtubeOpen}
            radioActive={radio.status === 'playing' || radio.tunerVisible}
            mapGalleryOpen={mapGalleryOpen}
            freshnessLabel={metricFreshnessLabel}
            onToggleMapGallery={handleToggleMapGallery}
            onSelectSheet={handleSelectMobileSheet}
            onCloseSheet={handleCloseMobileSheet}
            onSelectCountry={handleSelectCountry}
            onSelectFastestGrowing={handleSelectByIso3}
            onExploreRandom={handleExploreRandom}
            onOpenRadio={handleOpenLiveRadio}
            onToggleYouTubePlayer={() => {
              if (youtubeOpen) {
                setYoutubeOpen(false);
                return;
              }
              if (selectedCountry) {
                openYouTubeForContext(buildCountryYouTubeContext(selectedCountry), 'floating');
                return;
              }
              const scopeName =
                regionFocus !== 'global' && subregion !== 'All'
                  ? subregion
                  : getRegionLabel(regionFocus);
              openYouTubeForContext(
                {
                  id: `region:${regionFocus}:${subregion}`,
                  areaName: scopeName,
                  subtitle: 'Regional Live Broadcast & News Feed',
                  kind: 'region',
                  region: scopeName,
                },
                'floating'
              );
            }}
            onToggleLiveFeed={() => handleToggleViewVisibility('countryLiveFeed')}
            onOpenIndustries={() => handleOpenIndustries()}
            onOpenCompare={handleOpenCompare}
            onOpenWeather={handleOpenWeatherPanel}
            onOpenDisplay={() => handleToggleTopPopover('display')}
            onCopyShareLink={handleCopyShareLink}
            onToggleFocusMode={() => setFocusMode((v) => !v)}
            onOpenSources={handleOpenSources}
            onRefreshLive={() => void handleRefreshLive()}
            kidMode={kidMode}
            onToggleKidMode={handleToggleKidMode}
            onOpenGames={handleOpenGames}
            onOpenPlanetLab={handleOpenPlanetLab}
            pinnedCount={pinnedIso3s.length}
            onOpenDailyDesk={handleOpenDailyDesk}
            onReplayIntro={handleReplayIntro}
          />
        )}

        {/* Persistent Live World Radio Tuner (Desktop bottom-left / Mobile mini-bar + sheet) */}
        <AnimatePresence>
          {!hudSuppressed &&
            !kidMode &&
            !industriesOpen &&
            !compareOpen &&
            !gamesModal.open &&
            !(isTablet && drawerOpen) && (
            <GlobalRadioTuner
              radio={radio}
              selectedCountry={selectedCountry}
              isOnline={isOnline}
              isMobile={isMobile}
              liveFeedVisible={viewVisibility.countryLiveFeed}
              desktopBottomPx={desktopHudClearance.railBottomPx}
              mobileBottomPx={mobileFloatingOffsets.radioBarBottomPx}
              hideMobileBar={
                drawerOpen ||
                flowPopup.open ||
                (isMobile && overlayState.mobileSheet !== 'none' && overlayState.mobileSheet !== 'radio')
              }
              desktopExpanded={radioExpanded}
              onToggleDesktopExpanded={handleToggleRadioExpanded}
              mobileSheetOpen={overlayState.mobileSheet === 'radio'}
              onOpenMobileSheet={() => handleSelectMobileSheet('radio')}
              onCloseMobileSheet={handleCloseMobileSheet}
              onFocusActiveCountry={(c) => openCountryWithTarget(c, 'radio', 'all')}
            />
          )}
        </AnimatePresence>

        {/* Colourful Kid Explorer Floating Bar (replaces dense bottom chrome when Kid Mode is ON) */}
        {kidMode && !hudSuppressed && !gamesModal.open && !kidPlanetLabOpen && (!isMobile || !drawerOpen) && (
          <Suspense fallback={null}>
            <KidExplorerBar
              stamps={kidStamps}
              quizStars={kidQuizStars}
              pledgeCount={kidEarthPledges.length}
              countriesByIso3={countriesByIso3}
              drawerOpen={drawerOpen}
              onSpinGlobe={handleExploreRandom}
              onOpenPlanetLab={handleOpenPlanetLab}
              onExploreContinent={handleExploreKidContinent}
              onOpenSprint={() => handleOpenGames('sprint')}
              onOpenTrivia={() => handleOpenGames('trivia')}
              onOpenGame={handleOpenGames}
              onSelectStampedCountry={handleSelectCountry}
              onClearStamps={() => {
                setKidStamps([]);
                setKidQuizStars([]);
                setLatestNewStampIso3(null);
              }}
            />
          </Suspense>
        )}

        {/* Tuckable Bottom Floating Regional Summary & Discovery Dock (Desktop >= 768px) */}
        <AnimatePresence>
          {!hudSuppressed && !kidMode && viewVisibility.bottomDock && (
            <ContinentalSummaryBar
              key="atlas-summary-dock"
              summary={regionalSummary}
              regionFocus={regionFocus}
              subregion={subregion}
              activeMetric={activeMetric}
              activeMetricLabel={activeMetricMeta.shortLabel}
              topRanked={rankedCountries}
              isLoading={isInitialLoading}
              liveFeedVisible={viewVisibility.countryLiveFeed}
              drawerOpen={drawerOpen}
              leadersOpen={summaryLeadersOpen}
              onToggleLeaders={handleToggleSummaryLeaders}
              onCloseLeaders={handleCloseSummaryLeaders}
              onToggleLiveFeed={() => handleToggleViewVisibility('countryLiveFeed')}
              radioActive={radio.status === 'playing' || (drawerOpen && activeDrawerTab === 'radio')}
              onToggleRadio={handleOpenLiveRadio}
              youtubePlayerOpen={youtubeOpen}
              onToggleYouTubePlayer={() => {
                if (youtubeOpen) {
                  setYoutubeOpen(false);
                  return;
                }
                if (selectedCountry) {
                  openYouTubeForContext(buildCountryYouTubeContext(selectedCountry), 'floating');
                  return;
                }
                const scopeName =
                  regionFocus !== 'global' && subregion !== 'All'
                    ? subregion
                    : getRegionLabel(regionFocus);
                openYouTubeForContext(
                  {
                    id: `region:${regionFocus}:${subregion}`,
                    areaName: scopeName,
                    subtitle: 'Regional Live Broadcast & News Feed',
                    kind: 'region',
                    region: scopeName,
                  },
                  'floating'
                );
              }}
              onSelectCountry={handleSelectCountry}
              onSelectFastestGrowing={handleSelectByIso3}
              onExploreRandom={handleExploreRandom}
            />
          )}
        </AnimatePresence>

        {/* Toggleable Bottom Country Live Feed Ticker */}
        <AnimatePresence>
          {!focusMode && !kidMode && viewVisibility.countryLiveFeed && (
            <Suspense fallback={null}>
              <CountryLiveFeedBar
                key="atlas-live-feed"
                country={selectedCountry}
                items={mergedCountryLiveFeed}
                loading={Boolean(
                  selectedIso3 &&
                    (loadingLiveFeedIso3[selectedIso3] || loadingOfficialStatsIso3[selectedIso3])
                )}
                onSelectFeedItem={handleSelectLiveFeedItem}
                onOpenCountryOverview={() => {
                  if (selectedCountry) {
                    openCountryWithTarget(selectedCountry, 'overview', 'all');
                  }
                }}
                onRefresh={() => {
                  if (selectedCountry) {
                    void ensureCountryLiveFeed(selectedCountry, true);
                    void ensureCountryOfficialStats(selectedCountry, true);
                  }
                }}
                onHideFeed={() => handleToggleViewVisibility('countryLiveFeed')}
              />
            </Suspense>
          )}
        </AnimatePresence>

      {/* Colourful Storybook Country Card in Kid Mode */}
      <AnimatePresence>
        {kidMode && drawerOpen && selectedCountry && (
          <Suspense fallback={null}>
            <KidCountryCard
              key={selectedCountry.cca3}
              country={selectedCountry}
              overview={selectedIso3 ? overviewByIso3[selectedIso3] : undefined}
              dossier={selectedIso3 ? dossiersByIso3[selectedIso3] ?? null : null}
              countriesByIso3={countriesByIso3}
              isNewStamp={latestNewStampIso3 === selectedCountry.cca3}
              totalStamps={kidStamps.length}
              hasQuizStar={kidQuizStars.includes(selectedCountry.cca3)}
              learningDepth={learningDepth}
              onChangeLearningDepth={setLearningDepth}
              onEarnQuizStar={handleEarnKidQuizStar}
              onOpenPlanetLab={handleOpenPlanetLab}
              onOpenFullDossier={handleOpenFullDossierFromKidMode}
              onSelectNeighbor={handleSelectCountryInDrawer}
              onSpinAnother={handleExploreRandom}
              onOpenSprint={() => handleOpenGames('sprint')}
              onOpenTrivia={() => handleOpenGames('trivia')}
              onOpenArcade={() => handleOpenGames('higher-lower')}
              onClose={() => {
                setDrawerOpen(false);
                setSelectedIso3(null);
              }}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {/* Interactive Planet Lab ("How Earth Works" — accessible in both Kid Mode and Research Mode) */}
      {kidPlanetLabOpen && (
        <Suspense fallback={null}>
          <KidPlanetLabModal
            open={kidPlanetLabOpen}
            initialTab={planetLabTab}
            learningDepth={learningDepth}
            onChangeLearningDepth={setLearningDepth}
            countries={countries}
            pledges={kidEarthPledges}
            onTogglePledge={handleToggleKidEarthPledge}
            onFlyToDestination={handleFlyToPlanetDestination}
            onClose={() => setKidPlanetLabOpen(false)}
          />
        </Suspense>
      )}

      {/* Responsive Slide-Over Country Deep-Dive Drawer (charts load with the drawer) */}
      {!kidMode && drawerOpen && (
      <Suspense
        fallback={
          <div
            role="status"
            className="fixed inset-y-0 right-0 z-40 flex w-[min(100vw,440px)] items-center justify-center border-l border-white/10 bg-[#0c1220]/90 p-6"
          >
            <div className="w-full space-y-3" aria-busy="true">
              <div className="h-8 w-40 animate-pulse rounded-lg bg-white/10" />
              <div className="h-24 animate-pulse rounded-2xl bg-white/10" />
              <div className="h-24 animate-pulse rounded-2xl bg-white/10" />
              <p className="text-xs text-slate-300">Opening country profile…</p>
            </div>
          </div>
        }
      >
      <CountryDrawer
        country={drawerOpen ? selectedCountry : null}
        allCountries={countries}
        countriesByIso3={countriesByIso3}
        overviewByIso3={overviewByIso3}
        industrySnapshotsByIso3={industrySnapshotsByIso3}
        regionFocus={regionFocus}
        visualTheme={visualTheme}
        activeMetric={activeMetric}
        activeTab={activeDrawerTab}
        onChangeTab={setActiveDrawerTab}
        selectedSector={activeSectorId}
        onSelectSector={(secId) => {
          setActiveSectorId(secId);
          setActiveSubSectorId(null);
        }}
        selectedSubSectorId={activeSubSectorId}
        onSelectSubSector={setActiveSubSectorId}
        trendsHorizon={trendsHorizon}
        onChangeTrendsHorizon={setTrendsHorizon}
        overview={selectedIso3 ? overviewByIso3[selectedIso3] : undefined}
        indicators={selectedIso3 ? indicatorsByIso3[selectedIso3] ?? null : null}
        isLoadingIndicators={Boolean(selectedIso3 && loadingIndicatorsIso3[selectedIso3])}
        officialStats={selectedIso3 ? officialStatsByIso3[selectedIso3] ?? null : null}
        isLoadingOfficialStats={Boolean(selectedIso3 && loadingOfficialStatsIso3[selectedIso3])}
        liveFeedVisible={viewVisibility.countryLiveFeed}
        dossier={selectedIso3 ? dossiersByIso3[selectedIso3] ?? null : null}
        isLoadingDossier={Boolean(selectedIso3 && loadingDossierIso3[selectedIso3])}
        aiIntel={selectedIso3 ? aiIntelByIso3[selectedIso3] ?? null : null}
        aiLoading={Boolean(selectedIso3 && loadingAiIso3[selectedIso3])}
        aiError={selectedIso3 ? aiErrorByIso3[selectedIso3] ?? null : null}
        trendsData={activeTrendsKey ? trendsByKey[activeTrendsKey] ?? null : null}
        trendsLoading={Boolean(activeTrendsKey && loadingTrendsKeys[activeTrendsKey])}
        trendsError={activeTrendsKey ? trendsErrorByKey[activeTrendsKey] ?? null : null}
        humanInterest={selectedIso3 ? humanInterestByIso3[selectedIso3] ?? null : null}
        humanInterestLoading={Boolean(selectedIso3 && loadingHumanInterestIso3[selectedIso3])}
        humanInterestError={selectedIso3 ? humanInterestErrorByIso3[selectedIso3] ?? null : null}
        africaLaborBenchmarks={africaLaborBenchmarks}
        africaRankInfo={selectedRegionRankInfo}
        isPinnedForCompare={Boolean(selectedIso3 && activeCompareIso3s.includes(selectedIso3))}
        compareCount={activeCompareIso3s.length}
        hasPrevNext={rankedCountries.length > 1}
        briefing={selectedIso3 ? briefingsByIso3[selectedIso3] ?? null : null}
        isLoadingBriefing={Boolean(selectedIso3 && loadingBriefingIso3[selectedIso3])}
        briefingError={selectedIso3 ? briefingErrorByIso3[selectedIso3] ?? null : null}
        sectorReports={sectorReportsByKey}
        loadingSectorKeys={loadingSectorKeys}
        sectorErrors={sectorErrorsByKey}
        workforceProfiles={workforceByKey}
        loadingWorkforceKeys={loadingWorkforceKeys}
        workforceErrors={workforceErrorByKey}
        weatherDisruptions={weatherDisruptionsPayload?.events ?? []}
        lastSyncedAt={selectedIso3 ? lastCountrySyncByIso3[selectedIso3] ?? null : null}
        hasTopModalOpen={
          industriesOpen ||
          compareOpen ||
          gamesModal.open ||
          sourcesOpen ||
          flowPopup.open ||
          researchWindow.open ||
          quickHelpOpen ||
          (youtubeOpen && youtubeMode === 'fullscreen')
        }
        onClose={() => {
          setDrawerOpen(false);
          setSelectedIso3(null);
        }}
        onCopyShareLink={handleCopyShareLink}
        onOpenResearchWindow={handleOpenResearchWindow}
        onOpenMetricFlow={handleOpenMetricFlow}
        youtubePlayerOpen={youtubeOpen && youtubeMode !== 'minimized'}
        onOpenYouTubeNews={(c) => {
          openYouTubeForContext(buildCountryYouTubeContext(c), 'floating');
        }}
        onLocateDisruption={(ev) => {
          setDrawerOpen(false);
          setFlowPopup((prev) => ({ ...prev, open: false }));
          setSelectedIso3(null);
          handleLocateDisruption(ev);
          handleOpenWeatherPanel();
        }}
        onSelectNeighborCountry={handleSelectCountryInDrawer}
        onToggleCompare={handleToggleCompare}
        onOpenCompare={handleOpenCompare}
        isPinnedToDesk={Boolean(selectedIso3 && pinnedIso3s.includes(selectedIso3.toUpperCase()))}
        onTogglePinToDesk={handleTogglePinCountry}
        onOpenIndustryExplorer={(secId, subSecId) => handleOpenIndustries(secId, subSecId ?? null)}
        onStepCountry={handleStepRankedCountry}
        onRefreshAi={() => {
          if (selectedCountry) void ensureCountryAiIntel(selectedCountry, true);
        }}
        onRefreshTrends={() => {
          if (selectedCountry) void ensureCountryTrends(selectedCountry, trendsHorizon, true);
        }}
        onRefreshHumanInterest={() => {
          if (selectedCountry) void ensureCountryHumanInterest(selectedCountry, true);
        }}
        onRequestBriefing={(c) => void handleRequestBriefing(c)}
        onRequestSectorReport={(c, sectorId, wbCtx, force, subSec) =>
          void handleRequestSectorReport(c, sectorId, wbCtx, force, subSec)
        }
        onRequestWorkforce={(c, sectorId, force) =>
          void ensureSectorWorkforce(c, sectorId, force)
        }
        radioPayload={selectedIso3 ? radio.directoryByIso3[selectedIso3.toUpperCase()] ?? null : null}
        isLoadingRadio={Boolean(selectedIso3 && radio.loadingIso3[selectedIso3.toUpperCase()])}
        radioError={selectedIso3 ? radio.errorByIso3[selectedIso3.toUpperCase()] ?? null : null}
        isOnline={isOnline}
        radioActiveCountryIso3={radio.activeCountry?.cca3 ?? null}
        radioCurrentStationId={radio.currentStation?.id ?? null}
        radioPlaybackStatus={radio.status}
        radioPlaybackError={radio.error}
        onPlayRadioStation={radio.playStation}
        onPlayNextRadioStation={radio.playNextStation}
        onRefreshRadio={() => {
          if (selectedCountry) void radio.loadStationsForCountry(selectedCountry, true);
        }}
      />
      </Suspense>
      )}

      {/* Interactive Visual Metric Breakdown Flow Pop-up (GDP, Population, AI, Labor Flows) */}
      {flowPopup.open && Boolean(selectedCountry) && (
        <Suspense fallback={null}>
          <MetricFlowPopup
            open={flowPopup.open && Boolean(selectedCountry)}
            country={selectedCountry}
            metric={flowPopup.metric}
            visualTheme={visualTheme}
            indicators={selectedIso3 ? indicatorsByIso3[selectedIso3] ?? null : null}
            overview={selectedIso3 ? overviewByIso3[selectedIso3] : undefined}
            isLoadingIndicators={Boolean(selectedIso3 && loadingIndicatorsIso3[selectedIso3])}
            aiIntel={selectedIso3 ? aiIntelByIso3[selectedIso3] ?? null : null}
            workforceProfiles={workforceByKey}
            onChangeMetric={(m) => setFlowPopup((prev) => ({ ...prev, metric: m }))}
            onOpenDrawerTab={(tab) => {
              setFlowPopup((prev) => ({ ...prev, open: false }));
              setActiveDrawerTab(tab);
              setDrawerOpen(true);
              if (youtubeOpen && youtubeMode === 'minimized') {
                setYoutubeMode('floating');
              }
            }}
            onOpenResearchWindow={(c, src) => {
              setFlowPopup((prev) => ({ ...prev, open: false }));
              handleOpenResearchWindow(c, src);
            }}
            onOpenYouTubeNews={(c) => {
              setFlowPopup((prev) => ({ ...prev, open: false }));
              openYouTubeForContext(buildCountryYouTubeContext(c), 'floating');
            }}
            onClose={() => setFlowPopup((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {/* Draggable, Minimizable, Fullscreenable YouTube Area News & Local Channels Mini Player */}
      {(youtubeOpen || youtubeContext !== null) && (
        <Suspense fallback={null}>
          <YouTubeMiniPlayer
            open={!focusMode && youtubeOpen && !industriesOpen && !compareOpen}
            mode={youtubeMode}
            context={youtubeContext}
            onChangeMode={setYoutubeMode}
            onClose={() => setYoutubeOpen(false)}
          />
        </Suspense>
      )}

      {/* In-App Floating Grokipedia & Wikipedia Historical Deep-Dive Window */}
      {researchWindow.open && (
        <Suspense fallback={null}>
          <InAppResearchWindow
            open={researchWindow.open}
            country={researchWindow.country}
            initialSource={researchWindow.source}
            isMobile={isMobile}
            minimizedBottomPx={mobileFloatingOffsets.researchPillBottomPx}
            onClose={() => setResearchWindow((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {/* Industry & Industrialization Deep-Dive Studio (Best Performers, Value Chains & Truth) */}
      {industriesOpen && (
        <Suspense fallback={null}>
          <IndustryExplorerModal
            isOpen={industriesOpen}
            visualTheme={visualTheme}
            initialSector={activeSectorId}
            initialSubSector={activeSubSectorId}
            initialCountryIso3={selectedIso3}
            initialRegionFocus={regionFocus}
            countries={countries}
            countriesByIso3={countriesByIso3}
            overviewByIso3={overviewByIso3}
            indicatorsByIso3={indicatorsByIso3}
            industrySnapshotsByIso3={industrySnapshotsByIso3}
            loadingSnapshots={loadingIndustrySnapshots}
            sectorReports={sectorReportsByKey}
            loadingSectorKeys={loadingSectorKeys}
            sectorErrors={sectorErrorsByKey}
            onSelectSector={setActiveSectorId}
            onSelectSubSector={setActiveSubSectorId}
            onEnsureGlobalCountries={() => void ensureGlobalCountries()}
            onEnsureCountryIndicators={(iso3) => void ensureCountryIndicators(iso3)}
            onRefreshSnapshots={() => void ensureIndustrySnapshots(true)}
            onRequestSectorReport={(c, secId, wbCtx, force, subSec) =>
              void handleRequestSectorReport(c, secId, wbCtx, force, subSec)
            }
            onOpenCountryOnMap={(c, secId, subSecId) => {
              setIndustriesOpen(false);
              setActiveSubSectorId(subSecId ?? null);
              openCountryWithTarget(c, 'sectors', secId);
            }}
            onClose={() => setIndustriesOpen(false)}
          />
        </Suspense>
      )}

      {/* Side-by-Side Country (up to 3) & 2-Sector Comparison Modal */}
      {compareOpen && (
      <Suspense fallback={null}>
      <CompareModal
        isOpen={compareOpen}
        visualTheme={visualTheme}
        countries={countries}
        countriesByIso3={countriesByIso3}
        overviewByIso3={overviewByIso3}
        indicatorsByIso3={indicatorsByIso3}
        workforceProfiles={workforceByKey}
        loadingWorkforceKeys={loadingWorkforceKeys}
        workforceErrors={workforceErrorByKey}
        compareIso3s={compareSlots}
        pinnedIso3s={pinnedIso3s}
        defaultSectorCountryIso3={selectedIso3}
        onChangeSlot={handleChangeCompareSlot}
        onSelectPreset={handleSelectComparePreset}
        onSwapSlots={handleSwapCompareSlots}
        onResetCompare={handleResetCompare}
        onEnsureIndicators={(iso3) => void ensureCountryIndicators(iso3)}
        onEnsureSectorWorkforce={(c, sectorId, force) =>
          void ensureSectorWorkforce(c, sectorId, force)
        }
        onClose={() => setCompareOpen(false)}
      />
      </Suspense>
      )}

        {/* Flag & Capital Sprint + World Trivia Arcade Modal */}
        {gamesModal.open && (
          <Suspense fallback={null}>
            <AtlasGamesModal
              isOpen={gamesModal.open}
              initialGame={gamesModal.initialGame}
              kidMode={kidMode}
              defaultRegion={regionFocus}
              countries={countries}
              countriesByIso3={countriesByIso3}
              overviewByIso3={overviewByIso3}
              onExploreCountry={handleSelectCountry}
              onClose={() => setGamesModal((prev) => ({ ...prev, open: false }))}
            />
          </Suspense>
        )}

        {/* Data Sources & Methodology Modal */}
        {sourcesOpen && (
          <Suspense fallback={null}>
            <SourcesModal isOpen={sourcesOpen} onClose={() => setSourcesOpen(false)} />
          </Suspense>
        )}

        {/* Everyday World Desk Modal (Live World Clocks · Overlap · Currency · Flights · Country of the Day) */}
        <DailyDeskModal
          open={dailyDeskOpen}
          onClose={() => setDailyDeskOpen(false)}
          countries={countries}
          countriesByIso3={countriesByIso3}
          overviewByIso3={overviewByIso3}
          pinnedIso3s={pinnedIso3s}
          onTogglePinCountry={handleTogglePinCountry}
          selectedIso3={selectedIso3}
          onSelectCountry={(iso3) => {
            const target = countriesByIso3[iso3];
            if (target) openCountryWithTarget(target, 'overview', 'all');
          }}
          onPlayCountryRadio={(iso3) => {
            const target = countriesByIso3[iso3];
            if (target) openCountryWithTarget(target, 'radio', 'all');
          }}
        />

        {/* On-demand novice-friendly "How to Use the Atlas" guide */}
        <QuickHelpDialog
          open={quickHelpOpen}
          featuredCountries={featuredStarterCountries}
          onPickCountry={handlePickStarterCountry}
          onClose={() => setQuickHelpOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
