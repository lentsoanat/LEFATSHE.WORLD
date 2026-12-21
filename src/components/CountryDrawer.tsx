import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudLightning,
  CloudSun,
  Compass,
  Database,
  Droplets,
  Flame,
  GitBranch,
  GitCompareArrows,
  GraduationCap,
  History,
  Landmark,
  Link2,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  Sparkles,
  Star,
  Tv,
  Wind,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { AI_READINESS_BASELINES } from '../data/globalFlows';
import type {
  ChoroplethMetricKey,
  ContinentalLaborBenchmarks,
  CountryAiIntelligence,
  CountryBriefing,
  CountryDossierData,
  CountryFullIndicators,
  CountryHumanInterestData,
  CountryIndustrialSnapshot,
  CountryMetadata,
  CountryOfficialStatsPayload,
  CountryOverviewMetrics,
  CountryRadioPayload,
  CountrySectorReport,
  CountryTrendsSentiment,
  DrawerTab,
  EncyclopediaSourceId,
  IndustrySectorId,
  RadioPlaybackStatus,
  RadioStation,
  RegionFocus,
  SectorWorkforceProfile,
  TimeHorizon,
  VisualTheme,
  WeatherDisruptionEvent,
} from '../types/atlas';
import type { SubIndustryDefinition } from '../data/industryIntelligence';
import {
  DATA_NA_LABEL,
  computeDemographicDerived,
  describeWmoWeatherCode,
  formatArea,
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatYears,
} from '../utils/atlasMath';
import { CountryFlag } from './CountryFlag';
import { CountryRadioTab } from './CountryRadioTab';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import { LABOR_SEGMENT_META, computeLaborDynamics } from '../utils/laborDynamics';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const AiTrendsTab = lazyWithRetry(() =>
  import('./AiTrendsTab').then((m) => ({ default: m.AiTrendsTab }))
);
const HumanInterestTab = lazyWithRetry(() =>
  import('./HumanInterestTab').then((m) => ({ default: m.HumanInterestTab }))
);
const IndustryDeepDive = lazyWithRetry(() =>
  import('./IndustryDeepDive').then((m) => ({ default: m.IndustryDeepDive }))
);
const MacroSocietyTab = lazyWithRetry(() =>
  import('./MacroSocietyTab').then((m) => ({ default: m.MacroSocietyTab }))
);
const CountryDossierTab = lazyWithRetry(() =>
  import('./CountryDossierTab').then((m) => ({ default: m.CountryDossierTab }))
);
const TrendSimulatorTab = lazyWithRetry(() =>
  import('./TrendSimulatorTab').then((m) => ({ default: m.TrendSimulatorTab }))
);
const CountryOpenMapTab = lazyWithRetry(() =>
  import('./CountryOpenMapTab').then((m) => ({ default: m.CountryOpenMapTab }))
);
import {
  findOfficialMetric,
  formatSourceCredit,
} from '../utils/officialSources';
import { deriveOpenMeteoAlert, findNearbyDisruptions } from '../utils/weatherDisruptions';
import { IOS_SNAPPY_SPRING, drawerSlideVariants } from '../utils/motionPresets';
import {
  METRIC_CARD_LAYOUT_TRANSITION,
  getTabMetricSlotIds,
} from '../utils/drawerMetricLayout';
import { DrawerMetricCard } from './DrawerMetricCard';
import { ZoomableMetricChart } from './ZoomableMetricChart';

interface CountryDrawerProps {
  country: CountryMetadata | null;
  allCountries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  industrySnapshotsByIso3?: Record<string, CountryIndustrialSnapshot>;
  regionFocus: RegionFocus;
  visualTheme: VisualTheme;
  activeMetric: ChoroplethMetricKey;
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  selectedSector: IndustrySectorId;
  onSelectSector: (sectorId: IndustrySectorId) => void;
  selectedSubSectorId?: string | null;
  onSelectSubSector?: (subSectorId: string | null) => void;
  trendsHorizon: TimeHorizon;
  onChangeTrendsHorizon: (horizon: TimeHorizon) => void;
  overview: CountryOverviewMetrics | undefined;
  indicators: CountryFullIndicators | null;
  isLoadingIndicators: boolean;
  officialStats?: CountryOfficialStatsPayload | null;
  isLoadingOfficialStats?: boolean;
  liveFeedVisible?: boolean;
  dossier: CountryDossierData | null;
  isLoadingDossier: boolean;
  aiIntel: CountryAiIntelligence | null;
  aiLoading: boolean;
  aiError: string | null;
  trendsData: CountryTrendsSentiment | null;
  trendsLoading: boolean;
  trendsError: string | null;
  humanInterest: CountryHumanInterestData | null;
  humanInterestLoading: boolean;
  humanInterestError: string | null;
  africaLaborBenchmarks: ContinentalLaborBenchmarks;
  africaRankInfo: { rank: number; total: number; metricShortLabel: string } | null;
  isPinnedForCompare: boolean;
  compareCount: number;
  hasPrevNext: boolean;
  briefing: CountryBriefing | null;
  isLoadingBriefing: boolean;
  briefingError: string | null;
  sectorReports: Record<string, CountrySectorReport>;
  loadingSectorKeys: Record<string, boolean>;
  sectorErrors: Record<string, string | null>;
  workforceProfiles: Record<string, SectorWorkforceProfile>;
  loadingWorkforceKeys: Record<string, boolean>;
  workforceErrors: Record<string, string | null>;
  weatherDisruptions: WeatherDisruptionEvent[];
  lastSyncedAt: number | null;
  hasTopModalOpen?: boolean;
  onClose: () => void;
  onCopyShareLink: () => Promise<boolean>;
  onOpenResearchWindow: (country: CountryMetadata, source: EncyclopediaSourceId) => void;
  onOpenMetricFlow: (metric: ChoroplethMetricKey) => void;
  youtubePlayerOpen?: boolean;
  onOpenYouTubeNews?: (country: CountryMetadata) => void;
  onLocateDisruption: (event: WeatherDisruptionEvent) => void;
  onSelectNeighborCountry: (country: CountryMetadata) => void;
  onToggleCompare: (iso3: string) => void;
  onOpenCompare: () => void;
  isPinnedToDesk?: boolean;
  onTogglePinToDesk?: (iso3: string) => void;
  onOpenIndustryExplorer?: (sectorId: IndustrySectorId, subSectorId?: string | null) => void;
  onStepCountry: (direction: -1 | 1) => void;
  onRefreshAi: () => void;
  onRefreshTrends: () => void;
  onRefreshHumanInterest: () => void;
  onRequestBriefing: (country: CountryMetadata) => void;
  onRequestSectorReport: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    worldBankContext: string,
    forceRefresh?: boolean,
    subSector?: SubIndustryDefinition | null
  ) => void;
  onRequestWorkforce: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    forceRefresh?: boolean
  ) => void;
  radioPayload?: CountryRadioPayload | null;
  isLoadingRadio?: boolean;
  radioError?: string | null;
  isOnline?: boolean;
  radioActiveCountryIso3?: string | null;
  radioCurrentStationId?: string | null;
  radioPlaybackStatus?: RadioPlaybackStatus;
  radioPlaybackError?: string | null;
  onPlayRadioStation?: (
    station: RadioStation,
    country: CountryMetadata,
    list: RadioStation[]
  ) => void;
  onPlayNextRadioStation?: () => void;
  onRefreshRadio?: () => void;
}

const TABS: Array<{ id: DrawerTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'places', label: 'Map & Places' },
  { id: 'radio', label: 'Live Radio' },
  { id: 'macro', label: 'Economy' },
  { id: 'demographics', label: 'People' },
  { id: 'labor', label: 'Jobs & Work' },
  { id: 'sectors', label: 'Industries' },
  { id: 'human-interest', label: 'Life & Culture' },
  { id: 'ai-trends', label: 'Tech & News' },
  { id: 'simulator', label: 'Future Forecast' },
  { id: 'dossier', label: 'Encyclopedia' },
];

type OverviewEconChartMode = 'nominal' | 'perCapita' | 'growth' | 'inflation';

const OVERVIEW_ECON_CHART_MODES: ReadonlyArray<{
  id: OverviewEconChartMode;
  shortLabel: string;
}> = [
  { id: 'nominal', shortLabel: 'GDP' },
  { id: 'perCapita', shortLabel: 'Per Capita' },
  { id: 'growth', shortLabel: 'Growth' },
  { id: 'inflation', shortLabel: 'Inflation' },
];

function DrawerSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading country indicators">
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-3.5"
          >
            <div className="h-3 w-20 rounded bg-slate-900/10 dark:bg-white/10" />
            <div className="mt-3 h-6 w-28 rounded bg-slate-900/15 dark:bg-white/15" />
            <div className="mt-2 h-2.5 w-24 rounded bg-slate-900/10 dark:bg-white/10" />
          </div>
        ))}
      </div>
      <div className="h-52 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-4">
        <div className="h-3.5 w-36 rounded bg-slate-900/10 dark:bg-white/10" />
        <div className="mt-4 h-36 w-full rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
      </div>
    </div>
  );
}

export function CountryDrawer({
  country,
  allCountries,
  countriesByIso3,
  overviewByIso3,
  industrySnapshotsByIso3 = {},
  regionFocus,
  visualTheme,
  activeMetric,
  activeTab,
  onChangeTab,
  selectedSector,
  onSelectSector,
  selectedSubSectorId = null,
  onSelectSubSector,
  trendsHorizon,
  onChangeTrendsHorizon,
  overview,
  indicators,
  isLoadingIndicators,
  officialStats = null,
  isLoadingOfficialStats = false,
  liveFeedVisible = false,
  dossier,
  isLoadingDossier,
  aiIntel,
  aiLoading,
  aiError,
  trendsData,
  trendsLoading,
  trendsError,
  humanInterest,
  humanInterestLoading,
  humanInterestError,
  africaLaborBenchmarks,
  africaRankInfo,
  isPinnedForCompare,
  compareCount,
  hasPrevNext,
  briefing,
  isLoadingBriefing,
  briefingError,
  sectorReports,
  loadingSectorKeys,
  sectorErrors,
  workforceProfiles,
  loadingWorkforceKeys,
  workforceErrors,
  weatherDisruptions,
  lastSyncedAt,
  hasTopModalOpen = false,
  onClose,
  onCopyShareLink,
  onOpenResearchWindow,
  onOpenMetricFlow,
  youtubePlayerOpen = false,
  onOpenYouTubeNews,
  onLocateDisruption,
  onSelectNeighborCountry,
  onToggleCompare,
  onOpenCompare,
  isPinnedToDesk = false,
  onTogglePinToDesk,
  onOpenIndustryExplorer,
  onStepCountry,
  onRefreshAi,
  onRefreshTrends,
  onRefreshHumanInterest,
  onRequestBriefing,
  onRequestSectorReport,
  onRequestWorkforce,
  radioPayload = null,
  isLoadingRadio = false,
  radioError = null,
  isOnline = true,
  radioActiveCountryIso3 = null,
  radioCurrentStationId = null,
  radioPlaybackStatus = 'idle',
  radioPlaybackError = null,
  onPlayRadioStation,
  onPlayNextRadioStation,
  onRefreshRadio,
}: CountryDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [gdpChartMode, setGdpChartMode] = useState<OverviewEconChartMode>('nominal');
  const [econChartDirection, setEconChartDirection] = useState<-1 | 0 | 1>(0);
  const [tabScrollEdges, setTabScrollEdges] = useState({ left: false, right: true });
  const tabPanelRef = useRef<HTMLDivElement>(null);
  const tabNavRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  const handleSelectEconChartMode = (nextMode: OverviewEconChartMode) => {
    const prevIdx = OVERVIEW_ECON_CHART_MODES.findIndex((m) => m.id === gdpChartMode);
    const nextIdx = OVERVIEW_ECON_CHART_MODES.findIndex((m) => m.id === nextMode);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setEconChartDirection(nextIdx > prevIdx ? 1 : -1);
    } else {
      setEconChartDirection(0);
    }
    setGdpChartMode(nextMode);
  };

  const isLight = visualTheme === 'light';

  // Reset hero fallback state when switching countries
  useEffect(() => {
    setHeroImgFailed(false);
    setLinkCopied(false);
  }, [country?.cca3]);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [dossier?.wikipedia?.thumbnailUrl]);

  const handleShareClick = async () => {
    const ok = await onCopyShareLink();
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2200);
    }
  };

  // Reset scroll position cleanly when switching countries or tabs so Framer Motion layout projections stay crisp
  useEffect(() => {
    if (!country || !tabPanelRef.current) return;
    tabPanelRef.current.scrollTop = 0;
  }, [country?.cca3, activeTab]);

  // Keep active tab pill visible in the horizontal strip even when switched programmatically (e.g., Live Radio CTA or deep link)
  useEffect(() => {
    if (!country || !tabNavRef.current) return;
    const nav = tabNavRef.current;
    const activeBtn = nav.querySelector<HTMLButtonElement>(`[data-testid="drawer-tab-${activeTab}"]`);
    activeBtn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    const syncEdges = () => {
      const canLeft = nav.scrollLeft > 6;
      const canRight = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 6;
      setTabScrollEdges((prev) =>
        prev.left === canLeft && prev.right === canRight ? prev : { left: canLeft, right: canRight }
      );
    };
    syncEdges();
    nav.addEventListener('scroll', syncEdges, { passive: true });
    window.addEventListener('resize', syncEdges);
    return () => {
      nav.removeEventListener('scroll', syncEdges);
      window.removeEventListener('resize', syncEdges);
    };
  }, [country?.cca3, activeTab, expanded]);

  const overviewSlots = getTabMetricSlotIds('overview');
  const demographicsSlots = getTabMetricSlotIds('demographics');
  const laborSlots = getTabMetricSlotIds('labor');

  // Keyboard navigation: Escape to close (unless a higher-z modal is open), [ / ] to step ranked nations
  useEffect(() => {
    if (!country) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (hasTopModalOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inInput =
        tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
      if (e.key === 'Escape') {
        onClose();
      } else if (!inInput && hasPrevNext && e.key === '[') {
        e.preventDefault();
        onStepCountry(-1);
      } else if (!inInput && hasPrevNext && e.key === ']') {
        e.preventDefault();
        onStepCountry(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [country, hasTopModalOpen, hasPrevNext, onClose, onStepCountry]);

  // Derived time-series data for interactive zoomable charts
  const gdpHistory = useMemo(
    () =>
      (indicators?.['NY.GDP.MKTP.CD']?.history ?? []).map((p) => ({
        year: p.year,
        label: String(p.year),
        gdpBillions: Number((p.value / 1e9).toFixed(2)),
        rawGdp: p.value,
      })),
    [indicators]
  );

  const gdpPerCapitaHistory = useMemo(
    () =>
      (indicators?.['NY.GDP.PCAP.CD']?.history ?? []).map((p) => ({
        year: p.year,
        label: String(p.year),
        gdpPerCapita: Math.round(p.value),
      })),
    [indicators]
  );

  const gdpGrowthHistory = useMemo(
    () =>
      (indicators?.['NY.GDP.MKTP.KD.ZG']?.history ?? []).map((p) => ({
        year: p.year,
        label: String(p.year),
        gdpGrowth: Number(p.value.toFixed(2)),
      })),
    [indicators]
  );

  const inflationHistory = useMemo(
    () =>
      (indicators?.['FP.CPI.TOTL.ZG']?.history ?? []).map((p) => ({
        year: p.year,
        label: String(p.year),
        inflation: Number(p.value.toFixed(2)),
      })),
    [indicators]
  );

  const popHistory = useMemo(
    () =>
      (indicators?.['SP.POP.TOTL']?.history ?? []).map((p) => ({
        year: p.year,
        label: String(p.year),
        popMillions: Number((p.value / 1e6).toFixed(2)),
        rawPop: p.value,
      })),
    [indicators]
  );

  const laborHistoryData = useMemo(() => {
    const uem = new Map<number, number>();
    const youth = new Map<number, number>();
    const lfp = new Map<number, number>();
    (indicators?.['SL.UEM.TOTL.ZS']?.history ?? []).forEach((p) => uem.set(p.year, p.value));
    (indicators?.['SL.UEM.1524.ZS']?.history ?? []).forEach((p) => youth.set(p.year, p.value));
    (indicators?.['SL.TLF.CACT.ZS']?.history ?? []).forEach((p) => lfp.set(p.year, p.value));
    const years = Array.from(new Set([...uem.keys(), ...youth.keys(), ...lfp.keys()])).sort(
      (a, b) => a - b
    );
    return years.map((yr) => ({
      year: yr,
      label: String(yr),
      unemployment: uem.has(yr) ? Number((uem.get(yr) ?? 0).toFixed(1)) : null,
      youthUnemployment: youth.has(yr) ? Number((youth.get(yr) ?? 0).toFixed(1)) : null,
      laborParticipation: lfp.has(yr) ? Number((lfp.get(yr) ?? 0).toFixed(1)) : null,
    }));
  }, [indicators]);

  // Resolve bordering countries present in metadata
  const neighborCountries = useMemo(() => {
    if (!country || !country.borders?.length) return [];
    return country.borders
      .map((code) => countriesByIso3[code])
      .filter((c): c is CountryMetadata => Boolean(c));
  }, [country, countriesByIso3]);

  const latestGdp = indicators?.['NY.GDP.MKTP.CD']?.latest ?? overview?.gdp ?? null;
  const latestPop = indicators?.['SP.POP.TOTL']?.latest ?? overview?.population ?? null;
  const latestGdpPerCapita =
    indicators?.['NY.GDP.PCAP.CD']?.latest ?? overview?.gdpPerCapita ?? null;
  const wbUnemp = indicators?.['SL.UEM.TOTL.ZS']?.latest ?? overview?.unemployment ?? null;
  const imfUnemp = findOfficialMetric(officialStats, 'imf_unemployment');
  const latestUnemp = wbUnemp
    ? { value: wbUnemp.value, year: wbUnemp.year, source: 'ILO (ILOSTAT) / World Bank' }
    : imfUnemp && imfUnemp.value !== null
      ? { value: imfUnemp.value, year: imfUnemp.collectedYear, source: 'IMF World Economic Outlook' }
      : null;

  const latestYouthUnemp =
    indicators?.['SL.UEM.1524.ZS']?.latest ?? overview?.youthUnemployment ?? null;
  const latestLfp =
    indicators?.['SL.TLF.CACT.ZS']?.latest ?? overview?.laborParticipation ?? null;

  const age0to14 = indicators?.['SP.POP.0014.TO.ZS']?.latest ?? overview?.youthShare ?? null;
  const age15to64 = indicators?.['SP.POP.1564.TO.ZS']?.latest ?? null;
  const age65Plus = indicators?.['SP.POP.65UP.TO.ZS']?.latest ?? null;
  const femaleSeries = indicators?.['SP.POP.TOTL.FE.ZS']?.latest ?? null;
  const urbanSeries = indicators?.['SP.URB.TOTL.IN.ZS']?.latest ?? null;
  const popGrowth = indicators?.['SP.POP.GROW']?.latest ?? null;
  const wbLifeExp = indicators?.['SP.DYN.LE00.IN']?.latest ?? null;
  const whoLifeExp = findOfficialMetric(officialStats, 'who_life_expectancy');
  const lifeExp =
    whoLifeExp && whoLifeExp.value !== null && (!wbLifeExp || (whoLifeExp.collectedYear ?? 0) >= wbLifeExp.year)
      ? { value: whoLifeExp.value, year: whoLifeExp.collectedYear, source: 'WHO Global Health Observatory' }
      : wbLifeExp
        ? { value: wbLifeExp.value, year: wbLifeExp.year, source: 'UN Pop. Div. / WHO / World Bank' }
        : null;
  const fertility = indicators?.['SP.DYN.TFRT.IN']?.latest ?? null;
  const literacy = indicators?.['SE.ADT.LITR.ZS']?.latest ?? null;

  const derivedDemo = computeDemographicDerived({
    femalePct: femaleSeries?.value ?? null,
    urbanPct: urbanSeries?.value ?? null,
    age0to14: age0to14?.value ?? null,
    age15to64: age15to64?.value ?? null,
    age65Plus: age65Plus?.value ?? null,
  });

  const renderDelta = (val: number | null, avg: number | null, lowerIsBetter = false) => {
    if (val === null || avg === null) return null;
    const diff = val - avg;
    const sign = diff > 0 ? '+' : '';
    const favorable = lowerIsBetter ? diff < 0 : diff > 0;
    return (
      <span
        className={`font-mono text-[11px] tabular-nums ${
          favorable
            ? 'text-emerald-700 dark:text-emerald-300'
            : 'text-amber-700 dark:text-amber-300'
        }`}
      >
        {sign}
        {diff.toFixed(1)} pp vs Africa avg ({avg.toFixed(1)}%)
      </span>
    );
  };

  const heroPhotoUrl = !heroImgFailed ? dossier?.wikipedia?.thumbnailUrl ?? null : null;
  const liveWeather = dossier?.weather ?? null;
  const weatherWatch = deriveOpenMeteoAlert(liveWeather);
  const nearbyDisruptions = country
    ? findNearbyDisruptions(
        weatherDisruptions,
        country.name,
        country.latlng,
        1250
      )
    : [];
  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <AnimatePresence>
      {country && (
        <motion.aside
          key={country.cca3}
          variants={drawerSlideVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-label={`${country.name} country intelligence drawer`}
          ref={drawerRef}
          data-testid="country-drawer"
          className={`fixed flex flex-col overflow-hidden liquid-glass modal-luminous-shell border-slate-900/12 dark:border-white/15 ${
            expanded
              ? `inset-0 z-50 border-l ${liveFeedVisible ? 'bottom-10' : 'bottom-0'}`
              : `right-0 top-0 z-40 w-full border-l sm:right-3 sm:top-[var(--atlas-hud-top)] sm:w-[520px] sm:rounded-2xl sm:border lg:w-[600px] ${
                  liveFeedVisible ? 'bottom-10 sm:bottom-12' : 'bottom-0 sm:bottom-3'
                }`
          }`}
        >
      {/* Drawer Header — Row 1: Identity + Window Controls, Row 2: Quick Actions */}
      <div className="shrink-0 flex flex-col gap-2.5 border-b border-slate-900/10 dark:border-white/10 px-3.5 pt-[calc(var(--safe-top)+0.75rem)] pb-3 sm:px-5 sm:py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <CountryFlag
              svgUrl={country.flagSvg}
              pngUrl={country.flagPng}
              alt={country.flagAlt}
              iso2={country.cca2}
              size="lg"
              waving
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white">
                {country.name}
              </h2>
              <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                {africaRankInfo && (
                  <>
                    <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                      #{africaRankInfo.rank}
                    </span>{' '}
                    {africaRankInfo.metricShortLabel}
                    <span aria-hidden="true"> · </span>
                  </>
                )}
                {country.capital}
                <span aria-hidden="true"> · </span>
                {country.africaSubregion ?? country.subregion}
                <span aria-hidden="true"> · </span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{country.cca3}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasPrevNext && (
              <div
                role="group"
                aria-label="Browse ranked countries"
                className="hidden sm:flex items-center overflow-hidden rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.04]"
              >
                <button
                  type="button"
                  onClick={() => onStepCountry(-1)}
                  aria-label="Previous ranked country"
                  title="Previous ranked nation (Press [)"
                  className="flex h-8 w-7 items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors border-r border-slate-900/10 dark:border-white/10"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStepCountry(1)}
                  aria-label="Next ranked country"
                  title="Next ranked nation (Press ])"
                  className="flex h-8 w-7 items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {onTogglePinToDesk && (
              <button
                type="button"
                onClick={() => onTogglePinToDesk(country.cca3)}
                data-testid="drawer-pin-desk-btn"
                aria-pressed={isPinnedToDesk}
                aria-label={isPinnedToDesk ? `Unpin ${country.name} from World Desk` : `Pin ${country.name} to World Desk`}
                title={isPinnedToDesk ? 'Pinned to World Desk (click to unpin)' : 'Pin to World Desk (World Clock & Quick Search)'}
                className={`glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  isPinnedToDesk
                    ? 'border-amber-500/45 bg-amber-500/18 text-amber-600 dark:text-amber-300'
                    : 'border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-amber-600 dark:hover:text-amber-300'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isPinnedToDesk ? 'fill-current' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? 'Exit full screen' : 'Expand full screen'}
              className="glass-interactive hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              data-testid="close-country-drawer"
              aria-label="Close country drawer"
              className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Row 2: Contextual Action Bar — clean single-row strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 atlas-scroll">
          <button
            type="button"
            data-testid="drawer-open-places-btn"
            onClick={() => onChangeTab('places')}
            aria-pressed={activeTab === 'places'}
            aria-label={`Explore ${country.name} on interactive street map`}
            title={`Explore real streets, landmarks & places in ${country.name} on OpenStreetMap`}
            className={`glass-interactive flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap ${
              activeTab === 'places'
                ? 'border-cyan-500/60 bg-cyan-600 text-white shadow-sm'
                : 'border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/16 text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/22 dark:hover:bg-cyan-500/25'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Street Map</span>
          </button>

          <button
            type="button"
            data-testid="drawer-open-flow-btn"
            onClick={() => onOpenMetricFlow(activeMetric)}
            aria-label="Open visual stats breakdown"
            title="See a simple visual breakdown of GDP, Population, Internet & Jobs"
            className="glass-interactive flex h-8 items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
          >
            <GitBranch className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <span>Visual Stats</span>
          </button>

          <button
            type="button"
            data-testid="drawer-open-radio-btn"
            onClick={() => onChangeTab('radio')}
            aria-pressed={activeTab === 'radio'}
            aria-label={`Open Top 10 Live Radio stations for ${country.name}`}
            title={`Listen to Top 10 Live Radio broadcasts from ${country.name}`}
            className={`glass-interactive flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
              activeTab === 'radio' ||
              (radioActiveCountryIso3?.toUpperCase() === country.cca3.toUpperCase() &&
                radioPlaybackStatus === 'playing')
                ? 'border-cyan-500/50 bg-cyan-500/18 text-cyan-950 dark:text-cyan-100'
                : 'border-cyan-500/25 bg-cyan-50/75 dark:bg-cyan-500/10 text-cyan-950 dark:text-cyan-100 hover:bg-cyan-500/18'
            }`}
          >
            <Radio className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <span>Live Radio</span>
          </button>

          {onOpenYouTubeNews && (
            <button
              type="button"
              data-testid="drawer-youtube-btn"
              data-overlay-anchor="youtube"
              onClick={() => onOpenYouTubeNews(country)}
              aria-pressed={youtubePlayerOpen}
              aria-label={`Watch tourism, culture, social and news TV for ${country.name}`}
              title={`Watch tourism, culture, leisure, social & news videos for ${country.name}`}
              className={`glass-interactive flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                youtubePlayerOpen
                  ? 'border-rose-500/45 bg-rose-500/18 text-rose-900 dark:text-rose-100'
                  : 'border-rose-500/30 bg-rose-50/75 dark:bg-rose-500/10 text-rose-900 dark:text-rose-100 hover:bg-rose-500/18'
              }`}
            >
              <Tv className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>Explore TV</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleCompare(country.cca3)}
            aria-pressed={isPinnedForCompare}
            aria-label={isPinnedForCompare ? 'Unpin from comparison' : 'Pin country for comparison'}
            title={isPinnedForCompare ? 'Pinned for comparison' : 'Pin country for comparison'}
            className={`glass-interactive flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
              isPinnedForCompare
                ? 'border-amber-500/45 bg-amber-500/18 text-amber-900 dark:text-amber-100'
                : 'border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPinnedForCompare ? 'Pinned' : 'Compare'}</span>
          </button>

          {isPinnedForCompare && compareCount >= 2 && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="glass-interactive inline-flex h-8 items-center rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/15 dark:bg-cyan-500/20 px-2.5 text-xs font-medium text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/25 dark:hover:bg-cyan-500/30 whitespace-nowrap"
            >
              View Diff ({compareCount})
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleShareClick()}
            aria-label="Share this country view"
            title={linkCopied ? 'Link copied' : 'Share this country, tab, and map view'}
            data-testid="share-deep-link-btn"
            className={`glass-interactive ml-auto flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
              linkCopied
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                : 'border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            {linkCopied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Share</span>
              </>
            )}
          </button>
        </div>
      </div>

      <LayoutGroup id={`country-drawer-${country.cca3}`}>
      {/* Tab Navigation Bar with Shared-Layout Active Indicator & Dynamic Edge Fades */}
      <div className="relative shrink-0 border-b border-slate-900/10 dark:border-white/10">
        <nav
          ref={tabNavRef}
          role="tablist"
          aria-label="Country intelligence sections"
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          onKeyDown={(e) => {
            if (
              e.key !== 'ArrowRight' &&
              e.key !== 'ArrowLeft' &&
              e.key !== 'Home' &&
              e.key !== 'End'
            ) {
              return;
            }
            const currentIdx = TABS.findIndex((t) => t.id === activeTab);
            if (currentIdx === -1) return;
            e.preventDefault();
            const nextIdx =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? TABS.length - 1
                  : (currentIdx + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
            const nextTab = TABS[nextIdx];
            onChangeTab(nextTab.id);
            const nextBtn = tabNavRef.current?.querySelector<HTMLButtonElement>(
              `[data-testid="drawer-tab-${nextTab.id}"]`
            );
            nextBtn?.focus();
          }}
          className="flex items-center gap-0.5 overflow-x-auto px-3.5 pr-8 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                data-testid={`drawer-tab-${tab.id}`}
                onClick={(e) => {
                  e.currentTarget.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                    inline: 'center',
                  });
                  if (tabPanelRef.current) {
                    tabPanelRef.current.scrollTop = 0;
                  }
                  onChangeTab(tab.id);
                }}
                className={`relative rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-cyan-950 dark:text-cyan-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="drawer-active-tab-pill"
                    transition={IOS_SNAPPY_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-cyan-600/15 dark:bg-cyan-500/20 border border-cyan-600/35 dark:border-cyan-400/35"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </nav>
        {tabScrollEdges.left && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-white/95 via-white/60 to-transparent dark:from-[#0a1222]/95 dark:via-[#0a1222]/60"
          />
        )}
        {tabScrollEdges.right && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-9 bg-gradient-to-l from-white/95 via-white/60 to-transparent dark:from-[#0a1222]/95 dark:via-[#0a1222]/60"
          />
        )}
      </div>

      {/* Scrollable Tab Content */}
      <motion.div
        ref={tabPanelRef}
        layoutScroll
        role="tabpanel"
        className={`flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] atlas-scroll ${
          expanded ? 'mx-auto w-full max-w-5xl' : ''
        }`}
      >
        <PanelErrorBoundary
          title="Country profile"
          resetKey={`${country.cca3}:${activeTab}:${selectedSector ?? ''}`}
        >
        <Suspense fallback={<DrawerSkeleton />}>
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* Photorealistic Wikimedia Country Hero Banner / Wind-Rippled Banner Flag + Live Weather */}
            {(() => {
              const isHeroFlagImage =
                !heroPhotoUrl ||
                /flag[_-]?of/i.test(heroPhotoUrl) ||
                /flagcdn\.com/i.test(heroPhotoUrl);
              const bannerFlagSrc = country.flagSvg || country.flagPng || heroPhotoUrl;

              return (
                <div
                  data-testid="country-hero-banner"
                  data-banner-flag-mode={isHeroFlagImage ? 'full-waving' : 'photo-with-flag'}
                  className="relative overflow-hidden rounded-2xl border border-slate-900/14 dark:border-white/16 bg-gradient-to-br from-slate-900 via-sky-950 to-slate-950 min-h-[164px] shadow-[0_18px_36px_-18px_rgba(2,6,23,0.75)]"
                >
                  {isHeroFlagImage && bannerFlagSrc ? (
                    <div
                      data-testid="country-banner-flag"
                      data-waving-flag="true"
                      className="flag-wind-stage absolute inset-0 overflow-hidden"
                    >
                      <div className="flag-wind-banner-fabric relative h-full w-full">
                        <img
                          src={bannerFlagSrc}
                          alt={country.flagAlt || country.name}
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          className="h-full w-full scale-[1.08] object-cover opacity-72"
                        />
                        <span aria-hidden="true" className="flag-wind-sheen" />
                        <span aria-hidden="true" className="flag-wind-hoist" />
                      </div>
                    </div>
                  ) : heroPhotoUrl ? (
                    <img
                      src={heroPhotoUrl}
                      alt={dossier?.wikipedia?.title || country.name}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="absolute inset-0 h-full w-full object-cover opacity-55"
                    />
                  ) : null}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/52 to-slate-950/24"
                  />
                  <div className="relative z-10 flex h-full min-h-[164px] flex-col justify-between gap-3 p-4">
                    <div className="flex items-start justify-between gap-3.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="block text-xs font-semibold text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] leading-snug">
                          {country.officialName}
                        </span>
                        {country.latlng && (
                          <span className="block font-mono text-[10.5px] text-sky-200/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] tabular-nums">
                            {Math.abs(country.latlng[0]).toFixed(2)}°
                            {country.latlng[0] >= 0 ? 'N' : 'S'},{' '}
                            {Math.abs(country.latlng[1]).toFixed(2)}°
                            {country.latlng[1] >= 0 ? 'E' : 'W'}
                          </span>
                        )}
                      </div>

                      {!isHeroFlagImage && (
                        <div data-testid="country-banner-flag" className="shrink-0">
                          <CountryFlag
                            svgUrl={country.flagSvg}
                            pngUrl={country.flagPng}
                            alt={country.flagAlt}
                            iso2={country.cca2}
                            size="banner"
                            waving
                          />
                        </div>
                      )}
                    </div>

                    {/* Live Weather Strip from Open-Meteo */}
                    <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {dossier?.wikipedia?.description ? (
                          <p className="line-clamp-2 text-xs text-slate-100/95">
                            {dossier.wikipedia.description}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-200/85">
                            {country.africaSubregion ?? country.subregion} · Capital: {country.capital}
                          </p>
                        )}
                      </div>

                      {liveWeather ? (
                        <div
                          data-testid="live-weather-strip"
                          className="flex flex-wrap items-center gap-2.5 rounded-xl bg-slate-950/68 px-3 py-1.5 text-[11px] text-slate-100 border border-white/18 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] shrink-0"
                        >
                          <span className="flex items-center gap-1.5 font-mono font-semibold text-amber-200 tabular-nums">
                            <CloudSun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                            {liveWeather.temperatureC.toFixed(1)}°C
                          </span>
                          <span className="text-slate-200">
                            {describeWmoWeatherCode(liveWeather.weatherCode)}
                          </span>
                          {liveWeather.humidityPct !== null && (
                            <span className="hidden sm:inline-flex items-center gap-1 text-sky-200 font-mono tabular-nums">
                              <Droplets className="h-3 w-3" aria-hidden="true" />
                              {Math.round(liveWeather.humidityPct)}%
                            </span>
                          )}
                          {liveWeather.windKmh !== null && (
                            <span className="hidden sm:inline-flex items-center gap-1 text-slate-300 font-mono tabular-nums">
                              <Wind className="h-3 w-3" aria-hidden="true" />
                              {Math.round(liveWeather.windKmh)} km/h
                            </span>
                          )}
                          {weatherWatch.level !== 'normal' && (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {weatherWatch.level === 'warning' ? 'Alert' : 'Advisory'}
                            </span>
                          )}
                        </div>
                      ) : isLoadingDossier ? (
                        <span className="text-[11px] text-slate-300/80">Syncing live weather…</span>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Direct 1-Click Launch into Free OpenStreetMap & Public Places */}
            <section
              aria-label={`Explore ${country.name} on OpenStreetMap`}
              className="liquid-glass-card flex items-center justify-between gap-3 rounded-xl border border-cyan-600/28 dark:border-cyan-400/28 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                    Explore {country.capital !== 'N/A' ? country.capital : country.name} Street Map
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    Zoom into real streets, landmarks, parks &amp; airports via OpenStreetMap
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="overview-open-street-map-btn"
                onClick={() => onChangeTab('places')}
                className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-cyan-500 whitespace-nowrap shrink-0 transition-colors"
              >
                <span>Open Map</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </section>

            {/* Instant Top 10 Live Radio Quick-Tune Strip */}
            {onPlayRadioStation && (
              <section
                aria-label={`${country.name} live radio quick tune`}
                data-testid="overview-radio-quick-strip"
                className="liquid-glass-card flex items-center justify-between gap-3 rounded-xl border border-cyan-600/25 dark:border-cyan-400/28 px-3.5 py-2.5"
              >
                {(() => {
                  const list = radioPayload?.stations ?? [];
                  const isCountryTuned =
                    radioActiveCountryIso3?.toUpperCase() === country.cca3.toUpperCase();
                  const featured =
                    (isCountryTuned && list.find((s) => s.id === radioCurrentStationId)) ||
                    list[0] ||
                    null;
                  const isFeaturedPlaying =
                    isCountryTuned &&
                    featured !== null &&
                    radioCurrentStationId === featured.id &&
                    radioPlaybackStatus === 'playing';
                  const isFeaturedBusy =
                    isCountryTuned &&
                    featured !== null &&
                    radioCurrentStationId === featured.id &&
                    (radioPlaybackStatus === 'connecting' || radioPlaybackStatus === 'buffering');

                  return (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          disabled={!isOnline || (!featured && isLoadingRadio)}
                          data-testid="overview-radio-play-btn"
                          onClick={() => {
                            if (featured) {
                              onPlayRadioStation(featured, country, list);
                            } else {
                              onChangeTab('radio');
                            }
                          }}
                          aria-label={
                            isFeaturedPlaying
                              ? `Pause ${featured?.name ?? 'radio'}`
                              : `Play top live radio station in ${country.name}`
                          }
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-white shadow-sm hover:bg-cyan-500 disabled:opacity-45 transition-colors"
                        >
                          {isFeaturedBusy || (isLoadingRadio && !featured) ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : isFeaturedPlaying ? (
                            <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" aria-hidden="true" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-cyan-800 dark:text-cyan-300">
                            <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Live Radio</span>
                            {list.length > 0 && (
                              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                · Top {list.length}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                            {featured
                              ? `#${featured.rank} ${featured.name}`
                              : !isOnline
                                ? 'Offline · Reconnect for live broadcasts'
                                : isLoadingRadio
                                  ? `Finding top stations in ${country.name}…`
                                  : `Explore ${country.name} live radio`}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="overview-radio-see-all-btn"
                        onClick={() => onChangeTab('radio')}
                        className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-cyan-600/30 dark:border-cyan-400/30 bg-white/80 dark:bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-cyan-900 dark:text-cyan-100 hover:bg-white dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0"
                      >
                        <span>All {list.length > 0 ? list.length : 10}</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </>
                  );
                })()}
              </section>
            )}

            {/* Multi-Perspective In-App Country Research Sources */}
            <section
              aria-label="In-app multi-source research library"
              data-testid="inapp-encyclopedia-bar"
              className="rounded-xl content-surface p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <BookOpen
                    className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-xs font-semibold text-slate-950 dark:text-white">
                    Multi-Source Research (In-App)
                  </h3>
                </div>
                <button
                  type="button"
                  data-testid="overview-open-knowledge-base-btn"
                  onClick={() => onChangeTab('dossier')}
                  className="glass-interactive inline-flex items-center gap-1 rounded-md border border-cyan-600/30 dark:border-cyan-400/30 bg-cyan-50/75 dark:bg-cyan-500/12 px-2 py-1 text-[11px] font-semibold text-cyan-900 dark:text-cyan-200 hover:bg-cyan-100/80 dark:hover:bg-cyan-500/20 whitespace-nowrap"
                >
                  <span>42+ Platforms · Kaggle, Arts &amp; Sites</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="open-openalex-btn"
                  onClick={() => onOpenResearchWindow(country, 'openalex-research')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-emerald-600/30 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-500/10 px-2.5 py-2 text-left text-xs font-semibold text-emerald-950 dark:text-emerald-100 hover:border-emerald-600/60 dark:hover:border-emerald-400/60"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <GraduationCap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">OpenAlex Papers</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-worldbank-profile-btn"
                  onClick={() => onOpenResearchWindow(country, 'worldbank-profile')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-sky-600/30 dark:border-sky-400/30 bg-sky-50/75 dark:bg-sky-500/10 px-2.5 py-2 text-left text-xs font-semibold text-sky-950 dark:text-sky-100 hover:border-sky-600/60 dark:hover:border-sky-400/60"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Landmark className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">World Bank Profile</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-wikivoyage-btn"
                  onClick={() => onOpenResearchWindow(country, 'wikivoyage')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-amber-500/35 bg-amber-50/75 dark:bg-amber-500/10 px-2.5 py-2 text-left text-xs font-semibold text-amber-950 dark:text-amber-100 hover:border-amber-500/65"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Compass className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Wikivoyage Guide</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-wikidata-civic-btn"
                  onClick={() => onOpenResearchWindow(country, 'wikidata-civic')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-violet-500/35 bg-violet-50/75 dark:bg-violet-500/10 px-2.5 py-2 text-left text-xs font-semibold text-violet-950 dark:text-violet-100 hover:border-violet-500/65"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Database className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Wikidata Civic</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-wikipedia-btn"
                  onClick={() => onOpenResearchWindow(country, 'wikipedia')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-50/85 dark:bg-white/[0.04] px-2.5 py-2 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:border-cyan-500/45"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <BookOpen className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300 shrink-0" aria-hidden="true" />
                    <span className="truncate">Wikipedia</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-wikipedia-history-btn"
                  onClick={() => onOpenResearchWindow(country, 'wikipedia-history')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-50/80 dark:bg-indigo-500/10 px-2.5 py-2 text-left text-xs font-semibold text-indigo-950 dark:text-indigo-100 hover:border-indigo-500/65"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Wikipedia · History</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-grokipedia-btn"
                  onClick={() => onOpenResearchWindow(country, 'grokipedia')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-cyan-600/30 dark:border-cyan-400/30 bg-cyan-50/75 dark:bg-cyan-500/10 px-2.5 py-2 text-left text-xs font-semibold text-cyan-950 dark:text-cyan-100 hover:border-cyan-600/60 dark:hover:border-cyan-400/60"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Grokipedia</span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-grokipedia-history-btn"
                  onClick={() => onOpenResearchWindow(country, 'grokipedia-history')}
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.03] px-2.5 py-2 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:border-amber-500/55"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <History className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Grokipedia · History</span>
                  </span>
                </button>
              </div>

              {nearbyDisruptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onLocateDisruption(nearbyDisruptions[0].event)}
                  className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-left text-[11px] font-medium text-rose-950 dark:text-rose-100 hover:bg-rose-500/15"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <CloudLightning className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    <span className="truncate">
                      {nearbyDisruptions.length} active regional hazard
                      {nearbyDisruptions.length === 1 ? '' : 's'}: {nearbyDisruptions[0].event.title}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-rose-700 dark:text-rose-300">
                    Locate
                  </span>
                </button>
              )}
            </section>

            {/* Enriched Country Metadata Grid */}
            <div className="grid grid-cols-2 gap-x-5 gap-y-3 rounded-xl glass-panel-subtle p-4 sm:grid-cols-3">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Capital</div>
                <div className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-200">
                  {country.capital}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Subregion</div>
                <div className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-200">
                  {country.africaSubregion ?? country.subregion}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Land Area</div>
                <div className="mt-0.5 font-mono text-xs font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                  {formatArea(country.areaKm2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Currency</div>
                <div className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-200">
                  {country.currencies.length > 0
                    ? country.currencies
                        .map((c) => `${c.name} (${c.code}${c.symbol ? ` · ${c.symbol}` : ''})`)
                        .join(', ')
                    : 'N/A'}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Official Languages
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-900 dark:text-slate-200">
                  {country.languages.length > 0 ? country.languages.join(', ') : 'N/A'}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-3 border-t border-slate-900/10 dark:border-white/10 pt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                {country.unMember !== null && (
                  <span>{country.unMember ? 'UN Member State' : 'Non-UN Territory'}</span>
                )}
                {country.landlocked !== null && (
                  <span>
                    <span aria-hidden="true">· </span>
                    {country.landlocked ? 'Landlocked' : 'Coastal Access'}
                  </span>
                )}
                {country.callingCode && (
                  <span className="font-mono">
                    <span aria-hidden="true">· </span>
                    Dial {country.callingCode}
                  </span>
                )}
                {country.demonym && (
                  <span>
                    <span aria-hidden="true">· </span>
                    Demonym: {country.demonym}
                  </span>
                )}
              </div>
            </div>

            {/* Clickable Bordering Nations Jump Bar */}
            {neighborCountries.length > 0 && (
              <div
                data-testid="bordering-nations-strip"
                className="rounded-xl glass-panel-subtle p-3.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <Compass
                      className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                      aria-hidden="true"
                    />
                    <span>Bordering Nations ({neighborCountries.length})</span>
                  </span>
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    Click to jump across border
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {neighborCountries.map((nb) => (
                    <button
                      key={nb.cca3}
                      type="button"
                      onClick={() => onSelectNeighborCountry(nb)}
                      data-testid={`border-jump-${nb.cca3}`}
                      className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-cyan-600/45 dark:hover:border-cyan-400/40 hover:bg-cyan-50 dark:hover:bg-cyan-500/15 hover:text-cyan-950 dark:hover:text-white"
                    >
                      <CountryFlag
                        svgUrl={nb.flagSvg}
                        pngUrl={nb.flagPng}
                        alt={nb.flagAlt}
                        iso2={nb.cca2}
                        size="xs"
                      />
                      <span>{nb.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Level 1 Executive Snapshot: AI Readiness, Connectivity & Live News Pulse */}
            {(() => {
              const aiBaseline = AI_READINESS_BASELINES[country.cca3] ?? null;
              const readinessScore = aiIntel?.readinessIndex ?? aiBaseline?.readinessIndex ?? null;
              const internetPoint =
                indicators?.['IT.NET.USER.ZS']?.latest ?? overview?.internetUsers ?? null;
              const internetUsersPct = internetPoint?.value ?? null;
              const internetUsersYear = internetPoint?.year ?? null;
              const sentimentLabel = trendsData?.overallSentiment ?? null;
              const topTopics = (trendsData?.topics ?? []).slice(0, 3);
              return (
                <section
                  data-testid="executive-intelligence-snapshot"
                  className="rounded-xl content-surface p-3.5"
                  aria-label="Executive AI and live sentiment snapshot"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <BrainCircuit
                        className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-xs font-semibold text-slate-950 dark:text-white">
                        AI Readiness &amp; Live News Pulse
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeTab('ai-trends')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span>Open AI &amp; Trends</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>

                  <motion.div
                    layout
                    transition={METRIC_CARD_LAYOUT_TRANSITION}
                    className="mt-2.5 grid grid-cols-3 gap-2"
                  >
                    <motion.button
                      layout
                      transition={METRIC_CARD_LAYOUT_TRANSITION}
                      style={{ borderRadius: 8 }}
                      type="button"
                      onClick={() => onOpenMetricFlow('aiReadiness')}
                      title="Open AI Readiness breakdown flow"
                      className="text-left rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 hover:border-cyan-500/45 transition-colors"
                    >
                      <motion.div layout="position" className="text-[10px] text-slate-500 dark:text-slate-400">
                        AI Readiness
                      </motion.div>
                      <motion.div layout="position" className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                        {readinessScore !== null ? `${readinessScore.toFixed(1)}` : DATA_NA_LABEL}
                        {readinessScore !== null && (
                          <span className="text-[10px] font-normal text-slate-500"> / 100</span>
                        )}
                      </motion.div>
                    </motion.button>
                    <motion.div
                      layout
                      transition={METRIC_CARD_LAYOUT_TRANSITION}
                      style={{ borderRadius: 8 }}
                      className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2"
                    >
                      <motion.div layout="position" className="text-[10px] text-slate-500 dark:text-slate-400">
                        Internet Users
                      </motion.div>
                      <motion.div layout="position" className="mt-0.5 font-mono text-sm font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                        {internetUsersPct !== null ? `${internetUsersPct.toFixed(1)}%` : DATA_NA_LABEL}
                      </motion.div>
                      {internetUsersYear !== null && (
                        <motion.div layout="position" className="text-[10px] text-slate-500 dark:text-slate-400">
                          {internetUsersYear}
                        </motion.div>
                      )}
                    </motion.div>
                    <motion.div
                      layout
                      transition={METRIC_CARD_LAYOUT_TRANSITION}
                      style={{ borderRadius: 8 }}
                      className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2"
                    >
                      <motion.div layout="position" className="text-[10px] text-slate-500 dark:text-slate-400">
                        Public Mood ({trendsHorizon})
                      </motion.div>
                      <motion.div
                        layout="position"
                        className={`mt-0.5 font-mono text-xs font-bold capitalize ${
                          sentimentLabel === 'positive'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : sentimentLabel === 'negative'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {sentimentLabel ?? (trendsLoading ? 'Syncing…' : 'Open tab')}
                      </motion.div>
                    </motion.div>
                  </motion.div>

                  {topTopics.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-900/10 dark:border-white/10 pt-2">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                        <Flame className="h-3 w-3 text-amber-500" aria-hidden="true" />
                        Trending:
                      </span>
                      {topTopics.map((topic) => (
                        <button
                          key={topic.title}
                          type="button"
                          onClick={() => onChangeTab('ai-trends')}
                          className="rounded-md border border-slate-900/10 dark:border-white/10 bg-slate-100 dark:bg-white/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-slate-800 dark:text-slate-200 hover:border-cyan-500/40 truncate max-w-[165px]"
                        >
                          {topic.title}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })()}

            {/* At-a-Glance Visual Labor Dynamics Preview */}
            {(() => {
              const laborPreview = computeLaborDynamics({
                iso3: country.cca3,
                countryName: country.name,
                indicators,
                overview,
                workforceProfiles,
              });
              if (!laborPreview.hasData) return null;
              return (
                <section
                  data-testid="overview-labor-dynamics-preview"
                  className="rounded-xl content-surface p-3.5"
                  aria-label="At-a-glance labor dynamics summary"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-xs font-semibold text-slate-950 dark:text-white">
                      Workforce Formal / Informal / AI Split
                    </h3>
                    <button
                      type="button"
                      onClick={() => onChangeTab('sectors')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span>Open Labor Dynamics</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  <div
                    className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                    aria-hidden="true"
                  >
                    <div
                      style={{
                        width: `${laborPreview.totals.formalPct}%`,
                        backgroundColor: isLight
                          ? LABOR_SEGMENT_META.formal.lightColor
                          : LABOR_SEGMENT_META.formal.darkColor,
                      }}
                    />
                    <div
                      style={{
                        width: `${laborPreview.totals.informalPct}%`,
                        backgroundColor: isLight
                          ? LABOR_SEGMENT_META.informal.lightColor
                          : LABOR_SEGMENT_META.informal.darkColor,
                      }}
                    />
                    <div
                      style={{
                        width: `${laborPreview.totals.aiVulnerablePct}%`,
                        backgroundColor: isLight
                          ? LABOR_SEGMENT_META.aiVulnerable.lightColor
                          : LABOR_SEGMENT_META.aiVulnerable.darkColor,
                      }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span>
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {laborPreview.totals.formalPct.toFixed(0)}%
                      </strong>{' '}
                      Formal
                    </span>
                    <span>
                      <strong className="text-amber-700 dark:text-amber-400">
                        {laborPreview.totals.informalPct.toFixed(0)}%
                      </strong>{' '}
                      Informal
                    </span>
                    <span>
                      <strong className="text-violet-700 dark:text-violet-400">
                        {laborPreview.totals.aiVulnerablePct.toFixed(0)}%
                      </strong>{' '}
                      AI-Exposed
                    </span>
                  </div>
                </section>
              );
            })()}

            {/* 4 Headline KPI Cards (Layout-animated; click any KPI to inspect its visual breakdown flow) */}
            <div
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
              data-testid="economy-snapshot"
            >
              {[
                ['GDP', formatCompactCurrency(latestGdp?.value)],
                ['Growth', overview?.gdpGrowth ? formatPercent(overview.gdpGrowth.value, 1) : DATA_NA_LABEL],
                ['Inflation', overview?.inflation ? formatPercent(overview.inflation.value, 1) : DATA_NA_LABEL],
                ['Unemployment', latestUnemp ? formatPercent(latestUnemp.value, 1) : DATA_NA_LABEL],
                ['Population', formatCompactNumber(latestPop?.value)],
                [
                  'Gov. debt',
                  indicators?.['GC.DOD.TOTL.GD.ZS']?.latest
                    ? formatPercent(indicators['GC.DOD.TOTL.GD.ZS'].latest.value, 1)
                    : DATA_NA_LABEL,
                ],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-900/10 bg-white/70 px-2.5 py-2 dark:border-white/10 dark:bg-slate-950/40">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {label}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-slate-950 dark:text-white">
                    {value}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              World Bank and IMF-reported series. Debt is central government debt as a share of GDP.
            </p>
            <motion.div
              layout
              transition={METRIC_CARD_LAYOUT_TRANSITION}
              className="grid grid-cols-2 gap-3"
              data-testid="overview-metric-grid"
            >
              <DrawerMetricCard
                layoutId={overviewSlots[0]}
                label="Nominal GDP (USD)"
                value={formatCompactCurrency(latestGdp?.value)}
                year={latestGdp?.year}
                source="World Bank / OECD"
                testId="kpi-flow-gdp"
                onClick={() => onOpenMetricFlow('gdp')}
              />
              <DrawerMetricCard
                layoutId={overviewSlots[1]}
                label="Total Population"
                value={formatCompactNumber(latestPop?.value)}
                year={latestPop?.year}
                source="UN Pop. Div. / World Bank"
                testId="kpi-flow-population"
                onClick={() => onOpenMetricFlow('population')}
              />
              <DrawerMetricCard
                layoutId={overviewSlots[2]}
                label="GDP per Capita"
                value={
                  latestGdpPerCapita
                    ? `$${Math.round(latestGdpPerCapita.value).toLocaleString('en-US')}`
                    : DATA_NA_LABEL
                }
                year={latestGdpPerCapita?.year}
                source="World Bank / OECD"
                testId="kpi-flow-gdpPerCapita"
                onClick={() => onOpenMetricFlow('gdpPerCapita')}
              />
              <DrawerMetricCard
                layoutId={overviewSlots[3]}
                label="Unemployment Rate"
                value={formatPercent(latestUnemp?.value, 1)}
                year={latestUnemp?.year}
                source={latestUnemp?.source ?? 'ILO (ILOSTAT) / IMF'}
                testId="kpi-flow-unemployment"
                onClick={() => onOpenMetricFlow('unemployment')}
              />
            </motion.div>

            {isLoadingIndicators && !indicators ? (
              <div
                className="h-48 animate-pulse rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-4"
                aria-busy="true"
                aria-label="Loading 10-year historical charts"
              >
                <div className="h-3.5 w-44 rounded bg-slate-900/10 dark:bg-white/10" />
                <div className="mt-4 h-32 w-full rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
              </div>
            ) : (
              <>
                {/* Interactive Zoomable GDP & Population Trajectory Charts */}
                <div className={`grid gap-4 ${expanded ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <ZoomableMetricChart
                    title={
                      gdpChartMode === 'nominal'
                        ? 'Nominal GDP Trajectory'
                        : gdpChartMode === 'perCapita'
                          ? 'GDP per Capita Trajectory'
                          : gdpChartMode === 'growth'
                            ? 'Real GDP Growth (% YoY)'
                            : 'Consumer Inflation (CPI %)'
                    }
                    sourceLabel={
                      gdpChartMode === 'inflation'
                        ? 'IMF (IFS) / World Bank'
                        : 'World Bank / OECD'
                    }
                    chartType="area"
                    annualRows={
                      gdpChartMode === 'nominal'
                        ? gdpHistory
                        : gdpChartMode === 'perCapita'
                          ? gdpPerCapitaHistory
                          : gdpChartMode === 'growth'
                            ? gdpGrowthHistory
                            : inflationHistory
                    }
                    series={
                      gdpChartMode === 'nominal'
                        ? [
                            {
                              dataKey: 'gdpBillions',
                              name: 'Nominal GDP',
                              color: '#0284C7',
                              gradientId: 'gdpSparkFill',
                            },
                          ]
                        : gdpChartMode === 'perCapita'
                          ? [
                              {
                                dataKey: 'gdpPerCapita',
                                name: 'GDP per Capita',
                                color: '#0EA5E9',
                                gradientId: 'gdpPcSparkFill',
                              },
                            ]
                          : gdpChartMode === 'growth'
                            ? [
                                {
                                  dataKey: 'gdpGrowth',
                                  name: 'Real GDP Growth',
                                  color: '#10B981',
                                  gradientId: 'gdpGrowthSparkFill',
                                },
                              ]
                            : [
                                {
                                  dataKey: 'inflation',
                                  name: 'Inflation (CPI)',
                                  color: '#F59E0B',
                                  gradientId: 'inflationSparkFill',
                                },
                              ]
                    }
                    primaryDeltaKey={
                      gdpChartMode === 'nominal'
                        ? 'gdpBillions'
                        : gdpChartMode === 'perCapita'
                          ? 'gdpPerCapita'
                          : gdpChartMode === 'growth'
                            ? 'gdpGrowth'
                            : 'inflation'
                    }
                    deltaMode={
                      gdpChartMode === 'growth' || gdpChartMode === 'inflation' ? 'pp' : 'percent'
                    }
                    defaultPreset="10y"
                    heightClass="h-52"
                    isLight={isLight}
                    showZeroLine={gdpChartMode === 'growth' || gdpChartMode === 'inflation'}
                    transitionDirection={econChartDirection}
                    yAxisTickFormatter={(v) =>
                      gdpChartMode === 'nominal'
                        ? `$${v}B`
                        : gdpChartMode === 'perCapita'
                          ? `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`
                          : `${v}%`
                    }
                    tooltipFormatter={(v) =>
                      gdpChartMode === 'nominal'
                        ? [`$${v.toLocaleString()}B`, 'Nominal GDP']
                        : gdpChartMode === 'perCapita'
                          ? [`$${Math.round(v).toLocaleString()}`, 'GDP per Capita']
                          : gdpChartMode === 'growth'
                            ? [`${v > 0 ? '+' : ''}${v.toFixed(1)}%`, 'Real GDP Growth']
                            : [`${v.toFixed(1)}%`, 'Inflation (CPI)']
                    }
                    emptyMessage={
                      gdpChartMode === 'inflation'
                        ? `${DATA_NA_LABEL} — Multi-year consumer inflation records were not reported by IMF / World Bank.`
                        : gdpChartMode === 'growth'
                          ? `${DATA_NA_LABEL} — Multi-year real GDP growth records were not reported by World Bank / OECD.`
                          : `${DATA_NA_LABEL} — Multi-year GDP records were not reported by World Bank / OECD.`
                    }
                    testIdPrefix="gdp-chart"
                    resetKey={`${country.cca3}-${gdpChartMode}`}
                    headerRightSlot={
                      <div
                        role="group"
                        aria-label="Economic indicator chart switcher"
                        className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-0.5 text-[10px]"
                      >
                        {OVERVIEW_ECON_CHART_MODES.map((opt) => {
                          const active = gdpChartMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              data-testid={`gdp-chart-mode-${opt.id}`}
                              onClick={() => handleSelectEconChartMode(opt.id)}
                              aria-pressed={active}
                              className={`relative rounded-md px-2 py-0.5 font-semibold transition-colors whitespace-nowrap ${
                                active
                                  ? 'text-cyan-950 dark:text-cyan-50'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId={`econ-chart-mode-pill-${country.cca3}`}
                                  transition={IOS_SNAPPY_SPRING}
                                  aria-hidden="true"
                                  className="absolute inset-0 rounded-md bg-cyan-600/20 dark:bg-cyan-500/25 ring-1 ring-cyan-500/35"
                                />
                              )}
                              <span className="relative z-10">{opt.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    }
                  />

                  <ZoomableMetricChart
                    title="Population Trajectory"
                    sourceLabel="UN Pop. Div. / WB"
                    chartType="area"
                    annualRows={popHistory}
                    series={[
                      {
                        dataKey: 'popMillions',
                        name: 'Population',
                        color: '#10B981',
                        gradientId: 'popSparkFill',
                      },
                    ]}
                    primaryDeltaKey="popMillions"
                    deltaMode="percent"
                    defaultPreset="10y"
                    heightClass="h-52"
                    isLight={isLight}
                    yAxisTickFormatter={(v) => `${v}M`}
                    tooltipFormatter={(v) => [`${v.toLocaleString()}M`, 'Population']}
                    emptyMessage={`${DATA_NA_LABEL} — Insufficient multi-year population records.`}
                    testIdPrefix="pop-chart"
                    resetKey={country.cca3}
                  />
                </div>

                {/* Quick Jump Cards to 10–20Y Simulator, Sectors, AI & Trends & Human Interest */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onChangeTab('simulator')}
                    className="glass-interactive flex items-center justify-between gap-2.5 rounded-xl border border-violet-600/30 dark:border-violet-400/25 bg-violet-600/[0.08] dark:bg-violet-500/[0.08] px-3.5 py-3 text-left hover:border-violet-600/50 dark:hover:border-violet-400/45 hover:bg-violet-600/[0.14] dark:hover:bg-violet-500/[0.14]"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-xs font-semibold text-violet-950 dark:text-violet-100">
                        10–20Y Trajectory Simulator
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                        GDP · Pop · AI · % / × Sliders
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeTab('sectors')}
                    data-testid="open-sector-explorer"
                    className="glass-interactive flex items-center justify-between gap-2.5 rounded-xl border border-cyan-600/30 dark:border-cyan-400/25 bg-cyan-600/[0.08] dark:bg-cyan-500/[0.08] px-3.5 py-3 text-left hover:border-cyan-600/50 dark:hover:border-cyan-400/45 hover:bg-cyan-600/[0.14] dark:hover:bg-cyan-500/[0.14]"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-xs font-semibold text-cyan-950 dark:text-cyan-100">
                        16-Sector Explorer
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                        Workforce · Wages · AI
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeTab('ai-trends')}
                    className="glass-interactive flex items-center justify-between gap-2.5 rounded-xl border border-emerald-600/30 dark:border-emerald-400/25 bg-emerald-600/[0.08] dark:bg-emerald-500/[0.08] px-3.5 py-3 text-left hover:border-emerald-600/50 dark:hover:border-emerald-400/45 hover:bg-emerald-600/[0.14] dark:hover:bg-emerald-500/[0.14]"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                        AI &amp; Biz Trends
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                        Tech · Startups · Mood
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeTab('human-interest')}
                    className="glass-interactive flex items-center justify-between gap-2.5 rounded-xl border border-rose-600/30 dark:border-rose-400/25 bg-rose-600/[0.08] dark:bg-rose-500/[0.08] px-3.5 py-3 text-left hover:border-rose-600/50 dark:hover:border-rose-400/45 hover:bg-rose-600/[0.14] dark:hover:bg-rose-500/[0.14]"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-xs font-semibold text-rose-950 dark:text-rose-100">
                        Human Interest
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                        Well-Being · ReliefWeb
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-rose-700 dark:text-rose-300"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 1A: TOP 5 LIVE RADIO STATIONS */}
        {activeTab === 'radio' && onPlayRadioStation && onPlayNextRadioStation && onRefreshRadio && (
          <CountryRadioTab
            country={country}
            payload={radioPayload}
            isLoading={isLoadingRadio}
            loadError={radioError}
            isOnline={isOnline}
            activeCountryIso3={radioActiveCountryIso3}
            currentStationId={radioCurrentStationId}
            playbackStatus={radioPlaybackStatus}
            playbackError={radioPlaybackError}
            onPlayStation={onPlayRadioStation}
            onPlayNextStation={onPlayNextRadioStation}
            onRefresh={onRefreshRadio}
          />
        )}

        {/* TAB 1B: 10–20 YEAR TRAJECTORY & SCENARIO SIMULATOR */}
        {activeTab === 'simulator' && (
          <TrendSimulatorTab
            country={country}
            allCountries={allCountries}
            overview={overview}
            overviewByIso3={overviewByIso3}
            indicators={indicators}
            indicatorsLoading={isLoadingIndicators}
            regionFocus={regionFocus}
            expanded={expanded}
            visualTheme={visualTheme}
          />
        )}

        {/* TAB 2: AI PENETRATION, LIVE SEARCH TRENDS & SENTIMENT OVER TIME */}
        {activeTab === 'ai-trends' && (
          <AiTrendsTab
            country={country}
            allCountries={allCountries}
            visualTheme={visualTheme}
            horizon={trendsHorizon}
            aiIntel={aiIntel}
            aiLoading={aiLoading}
            aiError={aiError}
            trendsData={trendsData}
            trendsLoading={trendsLoading}
            trendsError={trendsError}
            onChangeHorizon={onChangeTrendsHorizon}
            onRefreshAi={onRefreshAi}
            onRefreshTrends={onRefreshTrends}
          />
        )}

        {/* TAB 2: DEMOGRAPHICS */}
        {activeTab === 'demographics' && (
          <div className="space-y-5">
            {isLoadingIndicators && !indicators ? (
              <DrawerSkeleton />
            ) : (
              <>
                <div className="rounded-xl glass-panel-subtle p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Age Structure Distribution
                    </h3>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {age0to14?.year || age15to64?.year
                        ? formatSourceCredit('UN Pop. Div. / WB', age0to14?.year ?? age15to64?.year)
                        : DATA_NA_LABEL}
                    </span>
                  </div>

                  {age0to14 &&
                  age15to64 &&
                  age65Plus &&
                  [age0to14.value, age15to64.value, age65Plus.value].every((n) => Number.isFinite(n)) ? (
                    <>
                      <div className="mt-3.5 flex h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          style={{ width: `${age0to14.value}%` }}
                          className="bg-emerald-500 transition-all"
                          title={`Ages 0–14: ${age0to14.value.toFixed(1)}%`}
                        />
                        <div
                          style={{ width: `${age15to64.value}%` }}
                          className="bg-cyan-500 dark:bg-cyan-400 transition-all"
                          title={`Ages 15–64: ${age15to64.value.toFixed(1)}%`}
                        />
                        <div
                          style={{ width: `${age65Plus.value}%` }}
                          className="bg-amber-500 dark:bg-amber-400 transition-all"
                          title={`Ages 65+: ${age65Plus.value.toFixed(1)}%`}
                        />
                      </div>

                      <motion.div
                        layout
                        transition={METRIC_CARD_LAYOUT_TRANSITION}
                        className="mt-4 grid grid-cols-3 gap-3"
                      >
                        <motion.div
                          layout
                          transition={METRIC_CARD_LAYOUT_TRANSITION}
                          style={{ borderRadius: 8 }}
                          className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.03] p-3"
                        >
                          <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                            <span>Youth (0–14)</span>
                          </motion.div>
                          <motion.div layout="position" className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums">
                            {formatPercent(age0to14.value, 1)}
                          </motion.div>
                        </motion.div>
                        <motion.div
                          layout
                          transition={METRIC_CARD_LAYOUT_TRANSITION}
                          style={{ borderRadius: 8 }}
                          className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.03] p-3"
                        >
                          <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="h-2 w-2 rounded-sm bg-cyan-500 dark:bg-cyan-400" />
                            <span>Working (15–64)</span>
                          </motion.div>
                          <motion.div layout="position" className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums">
                            {formatPercent(age15to64.value, 1)}
                          </motion.div>
                        </motion.div>
                        <motion.div
                          layout
                          transition={METRIC_CARD_LAYOUT_TRANSITION}
                          style={{ borderRadius: 8 }}
                          className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.03] p-3"
                        >
                          <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="h-2 w-2 rounded-sm bg-amber-500 dark:bg-amber-400" />
                            <span>Senior (65+)</span>
                          </motion.div>
                          <motion.div layout="position" className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums">
                            {formatPercent(age65Plus.value, 1)}
                          </motion.div>
                        </motion.div>
                      </motion.div>

                      {derivedDemo.totalDependencyRatio !== null && (
                        <div className="mt-3.5 border-t border-slate-900/10 dark:border-white/10 pt-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          <span className="font-medium text-slate-950 dark:text-slate-100">
                            Dependency Insight:{' '}
                          </span>
                          Total dependency ratio is{' '}
                          <span className="font-mono font-semibold text-cyan-800 dark:text-cyan-200 tabular-nums">
                            {derivedDemo.totalDependencyRatio.toFixed(1)}
                          </span>{' '}
                          dependents per 100 working-age residents (Youth:{' '}
                          <span className="font-mono tabular-nums">
                            {derivedDemo.youthDependencyRatio?.toFixed(1)}
                          </span>
                          , Senior:{' '}
                          <span className="font-mono tabular-nums">
                            {derivedDemo.oldAgeDependencyRatio?.toFixed(1)}
                          </span>
                          ).
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="mt-4 py-6 text-center text-xs text-slate-500">
                      {DATA_NA_LABEL} — Age bracket breakdown not reported by UN Population Division / World Bank.
                    </div>
                  )}
                </div>

                {/* Gender Split & Urban/Rural Ratio Bars */}
                <div className={`grid gap-4 ${expanded ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <div className="rounded-xl glass-panel-subtle p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Gender Split
                      </h3>
                      <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {femaleSeries
                          ? formatSourceCredit('UN Pop. Div.', femaleSeries.year)
                          : DATA_NA_LABEL}
                      </span>
                    </div>

                    {derivedDemo.femalePct !== null && derivedDemo.malePct !== null ? (
                      <>
                        <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            style={{ width: `${derivedDemo.femalePct}%` }}
                            className="bg-amber-500 dark:bg-amber-400"
                          />
                          <div
                            style={{ width: `${derivedDemo.malePct}%` }}
                            className="bg-cyan-600 dark:bg-cyan-500"
                          />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-300">
                            Female{' '}
                            <strong className="font-mono text-amber-700 dark:text-amber-300 tabular-nums">
                              {derivedDemo.femalePct.toFixed(1)}%
                            </strong>
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">
                            Male{' '}
                            <strong className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                              {derivedDemo.malePct.toFixed(1)}%
                            </strong>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-3 text-xs text-slate-500">
                        {DATA_NA_LABEL} (Checked: UN Population Division)
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl glass-panel-subtle p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Urban vs. Rural Split
                      </h3>
                      <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {urbanSeries
                          ? formatSourceCredit('UN Urbanization', urbanSeries.year)
                          : DATA_NA_LABEL}
                      </span>
                    </div>

                    {derivedDemo.urbanPct !== null && derivedDemo.ruralPct !== null ? (
                      <>
                        <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            style={{ width: `${derivedDemo.urbanPct}%` }}
                            className="bg-cyan-500 dark:bg-cyan-400"
                          />
                          <div
                            style={{ width: `${derivedDemo.ruralPct}%` }}
                            className="bg-emerald-600"
                          />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-300">
                            Urban{' '}
                            <strong className="font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                              {derivedDemo.urbanPct.toFixed(1)}%
                            </strong>
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">
                            Rural{' '}
                            <strong className="font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {derivedDemo.ruralPct.toFixed(1)}%
                            </strong>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-3 text-xs text-slate-500">
                        {DATA_NA_LABEL} (Checked: UN World Urbanization Prospects)
                      </div>
                    )}
                  </div>
                </div>

                {/* Growth, Life Expectancy, Fertility & Literacy KPIs (Layout-animated) */}
                <motion.div
                  layout
                  transition={METRIC_CARD_LAYOUT_TRANSITION}
                  className="grid grid-cols-2 gap-3"
                  data-testid="demographics-metric-grid"
                >
                  <DrawerMetricCard
                    layoutId={demographicsSlots[0]}
                    label="Annual Population Growth"
                    value={formatPercent(popGrowth?.value, 2)}
                    year={popGrowth?.year}
                    source="UN Pop. Div. / World Bank"
                  />
                  <DrawerMetricCard
                    layoutId={demographicsSlots[1]}
                    label="Life Expectancy at Birth"
                    value={formatYears(lifeExp?.value)}
                    year={lifeExp?.year}
                    source={lifeExp?.source ?? 'WHO GHO / UN Pop. Div.'}
                  />
                  <DrawerMetricCard
                    layoutId={demographicsSlots[2]}
                    label="Total Fertility Rate"
                    value={
                      fertility && Number.isFinite(fertility.value)
                        ? `${fertility.value.toFixed(2)} births/woman`
                        : DATA_NA_LABEL
                    }
                    year={fertility?.year}
                    source="UN Population Division"
                  />
                  <DrawerMetricCard
                    layoutId={demographicsSlots[3]}
                    label="Adult Literacy Rate"
                    value={formatPercent(literacy?.value, 1)}
                    year={literacy?.year}
                    source="UNESCO (UIS)"
                  />
                </motion.div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: SECTORS (16-SECTOR EXPLORER + D3 LABOR DYNAMICS + WORKFORCE DRILL-DOWN) */}
        {activeTab === 'sectors' && (
          <IndustryDeepDive
            country={country}
            allCountries={allCountries}
            regionFocus={regionFocus}
            industrySnapshotsByIso3={industrySnapshotsByIso3}
            overview={overview}
            indicators={indicators}
            expanded={expanded}
            visualTheme={visualTheme}
            selectedSector={selectedSector}
            onSelectSector={onSelectSector}
            selectedSubSectorId={selectedSubSectorId}
            onSelectSubSector={onSelectSubSector}
            sectorReports={sectorReports}
            loadingSectorKeys={loadingSectorKeys}
            sectorErrors={sectorErrors}
            workforceProfiles={workforceProfiles}
            loadingWorkforceKeys={loadingWorkforceKeys}
            workforceErrors={workforceErrors}
            onOpenIndustryExplorer={onOpenIndustryExplorer}
            onRequestSectorReport={onRequestSectorReport}
            onRequestWorkforce={onRequestWorkforce}
          />
        )}

        {/* TAB 3B: HUMAN INTEREST, LIVING STANDARDS & LIVE HUMANITARIAN / CULTURE DISPATCHES */}
        {activeTab === 'human-interest' && (
          <HumanInterestTab
            country={country}
            indicators={indicators}
            indicatorsLoading={isLoadingIndicators}
            humanInterest={humanInterest}
            loading={humanInterestLoading}
            error={humanInterestError}
            onRefresh={onRefreshHumanInterest}
          />
        )}

        {/* TAB 4: MACRO & SOCIETY */}
        {activeTab === 'macro' && (
          <div>
            {isLoadingIndicators && !indicators ? (
              <DrawerSkeleton />
            ) : (
              <MacroSocietyTab
                country={country}
                indicators={indicators}
                officialStats={officialStats}
                isLoadingOfficialStats={isLoadingOfficialStats}
                expanded={expanded}
                visualTheme={visualTheme}
              />
            )}
          </div>
        )}

        {/* TAB 5: LABOR */}
        {activeTab === 'labor' && (
          <div className="space-y-5">
            {isLoadingIndicators && !indicators ? (
              <DrawerSkeleton />
            ) : (
              <>
                <motion.div
                  layout
                  transition={METRIC_CARD_LAYOUT_TRANSITION}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                  data-testid="labor-metric-grid"
                >
                  <DrawerMetricCard
                    layoutId={laborSlots[0]}
                    label="Total Unemployment"
                    value={formatPercent(latestUnemp?.value, 1)}
                    year={latestUnemp?.year}
                    source={latestUnemp?.source ?? 'ILO (ILOSTAT) / IMF'}
                    onClick={() => onOpenMetricFlow('unemployment')}
                    extra={renderDelta(
                      latestUnemp?.value ?? null,
                      africaLaborBenchmarks.unemploymentAvg,
                      true
                    )}
                  />
                  <DrawerMetricCard
                    layoutId={laborSlots[1]}
                    label="Youth Unemployment (15–24)"
                    value={formatPercent(latestYouthUnemp?.value, 1)}
                    year={latestYouthUnemp?.year}
                    source="ILO (ILOSTAT)"
                    extra={renderDelta(
                      latestYouthUnemp?.value ?? null,
                      africaLaborBenchmarks.youthUnemploymentAvg,
                      true
                    )}
                  />
                  <DrawerMetricCard
                    layoutId={laborSlots[2]}
                    label="Labor Force Participation"
                    value={formatPercent(latestLfp?.value, 1)}
                    year={latestLfp?.year}
                    source="ILO (ILOSTAT)"
                    extra={renderDelta(
                      latestLfp?.value ?? null,
                      africaLaborBenchmarks.laborParticipationAvg,
                      false
                    )}
                  />
                </motion.div>

                {/* Interactive Zoomable Labor Market Trendlines */}
                <ZoomableMetricChart
                  title="Labor Force & Unemployment Trends"
                  sourceLabel="% of Labor Force · ILO / World Bank"
                  chartType="line"
                  annualRows={laborHistoryData}
                  series={[
                    {
                      dataKey: 'laborParticipation',
                      name: 'Labor Participation',
                      color: '#10B981',
                    },
                    {
                      dataKey: 'youthUnemployment',
                      name: 'Youth Unemployment (15–24)',
                      color: '#F59E0B',
                    },
                    {
                      dataKey: 'unemployment',
                      name: 'Total Unemployment',
                      color: '#0284C7',
                    },
                  ]}
                  primaryDeltaKey="unemployment"
                  deltaMode="pp"
                  defaultPreset="10y"
                  heightClass="h-64"
                  isLight={isLight}
                  yAxisTickFormatter={(v) => `${v}%`}
                  tooltipFormatter={(v, name) => [`${v.toFixed(1)}%`, name]}
                  emptyMessage={`${DATA_NA_LABEL} — Multi-year employment trend data unavailable.`}
                  testIdPrefix="labor-chart"
                  resetKey={country.cca3}
                />

                {/* Continental Benchmark Reference */}
                <div className="rounded-xl glass-panel-subtle p-4 text-xs text-slate-700 dark:text-slate-300">
                  <div className="font-display font-semibold text-slate-900 dark:text-slate-100">
                    African Continental Benchmark (Live World Bank Mean)
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    <span>
                      Total Unemployment:{' '}
                      <strong className="text-slate-900 dark:text-slate-200">
                        {formatPercent(africaLaborBenchmarks.unemploymentAvg, 1)}
                      </strong>
                    </span>
                    <span>
                      Youth Unemployment:{' '}
                      <strong className="text-slate-900 dark:text-slate-200">
                        {formatPercent(africaLaborBenchmarks.youthUnemploymentAvg, 1)}
                      </strong>
                    </span>
                    <span>
                      Labor Participation:{' '}
                      <strong className="text-slate-900 dark:text-slate-200">
                        {formatPercent(africaLaborBenchmarks.laborParticipationAvg, 1)}
                      </strong>
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB: INTERACTIVE PUBLIC STREET MAP & PLACES (OpenStreetMap + Wikipedia) */}
        {activeTab === 'places' && (
          <CountryOpenMapTab country={country} visualTheme={visualTheme} />
        )}

        {/* TAB 6: DOSSIER & 14 LINKED GLOBAL PORTALS + LIVE 2026 BRIEF */}
        {activeTab === 'dossier' && (
          <CountryDossierTab
            country={country}
            indicators={indicators}
            dossier={dossier}
            isLoadingDossier={isLoadingDossier}
            weatherDisruptions={weatherDisruptions}
            briefing={briefing}
            isLoadingBriefing={isLoadingBriefing}
            briefingError={briefingError}
            onOpenResearchWindow={onOpenResearchWindow}
            onLocateDisruption={onLocateDisruption}
            onRequestBriefing={onRequestBriefing}
          />
        )}
        </Suspense>
        </PanelErrorBoundary>
      </motion.div>
      </LayoutGroup>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
