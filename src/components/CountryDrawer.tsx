import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { animate, stagger } from 'animejs';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  Droplets,
  Flame,
  GitBranch,
  GitCompareArrows,
  History,
  Link2,
  Maximize2,
  Minimize2,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { AI_READINESS_BASELINES } from '../data/globalFlows';
import type {
  ChoroplethMetricKey,
  ContinentalLaborBenchmarks,
  CountryAiIntelligence,
  CountryBriefing,
  CountryDossierData,
  CountryFullIndicators,
  CountryHumanInterestData,
  CountryMetadata,
  CountryOfficialStatsPayload,
  CountryOverviewMetrics,
  CountrySectorReport,
  CountryTrendsSentiment,
  DrawerTab,
  EncyclopediaSourceId,
  IndustrySectorId,
  RegionFocus,
  SectorWorkforceProfile,
  TimeHorizon,
  VisualTheme,
  WeatherDisruptionEvent,
} from '../types/atlas';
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
import { AiTrendsTab } from './AiTrendsTab';
import { HumanInterestTab } from './HumanInterestTab';
import { IndustryDeepDive } from './IndustryDeepDive';
import { MacroSocietyTab } from './MacroSocietyTab';
import { CountryDossierTab } from './CountryDossierTab';
import { TrendSimulatorTab } from './TrendSimulatorTab';
import { LABOR_SEGMENT_META, computeLaborDynamics } from '../utils/laborDynamics';
import {
  findOfficialMetric,
  formatSourceCredit,
} from '../utils/officialSources';
import { deriveOpenMeteoAlert, findNearbyDisruptions } from '../utils/weatherDisruptions';
import {
  IOS_SNAPPY_SPRING,
  TACTILE_TAP,
  drawerSlideVariants,
} from '../utils/motionPresets';

interface CountryDrawerProps {
  country: CountryMetadata | null;
  allCountries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  regionFocus: RegionFocus;
  visualTheme: VisualTheme;
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  selectedSector: IndustrySectorId;
  onSelectSector: (sectorId: IndustrySectorId) => void;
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
  onClose: () => void;
  onCopyShareLink: () => Promise<boolean>;
  onOpenResearchWindow: (country: CountryMetadata, source: EncyclopediaSourceId) => void;
  onOpenMetricFlow: (metric: ChoroplethMetricKey) => void;
  onLocateDisruption: (event: WeatherDisruptionEvent) => void;
  onSelectNeighborCountry: (country: CountryMetadata) => void;
  onToggleCompare: (iso3: string) => void;
  onOpenCompare: () => void;
  onStepCountry: (direction: -1 | 1) => void;
  onRefreshAi: () => void;
  onRefreshTrends: () => void;
  onRefreshHumanInterest: () => void;
  onRequestBriefing: (country: CountryMetadata) => void;
  onRequestSectorReport: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    worldBankContext: string,
    forceRefresh?: boolean
  ) => void;
  onRequestWorkforce: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    forceRefresh?: boolean
  ) => void;
}

const TABS: Array<{ id: DrawerTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'simulator', label: '10–20Y Simulator' },
  { id: 'ai-trends', label: 'AI & Trends' },
  { id: 'sectors', label: 'Sectors' },
  { id: 'human-interest', label: 'Human Interest' },
  { id: 'demographics', label: 'Demographics' },
  { id: 'macro', label: 'Macro & Society' },
  { id: 'labor', label: 'Labor' },
  { id: 'dossier', label: 'Dossier & Links' },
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

function MetricCard({
  label,
  value,
  year,
  source = 'World Bank / OECD',
  subtext,
  onClick,
  testId,
}: {
  label: string;
  value: string;
  year?: number | null;
  source?: string;
  subtext?: string;
  onClick?: () => void;
  testId?: string;
}) {
  const isNA = value === DATA_NA_LABEL;
  const sourceLabel = subtext || source;
  const attribution = isNA
    ? `Checked: ${sourceLabel}`
    : formatSourceCredit(sourceLabel, year ?? null);
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-600 dark:text-slate-400">{label}</span>
        {onClick && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
            <GitBranch className="h-3 w-3" aria-hidden="true" />
            <span>Flow</span>
          </span>
        )}
      </div>
      <div
        className={`mt-1.5 font-mono font-semibold tabular-nums ${
          isNA
            ? 'text-xs font-medium text-slate-500 dark:text-slate-400'
            : 'text-lg text-slate-950 dark:text-white'
        }`}
      >
        {value}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
        <span className="truncate" title={attribution}>
          {attribution}
        </span>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        title={`Open interactive visual breakdown flow for ${label}`}
        className="w-full text-left rounded-xl glass-panel-subtle p-3.5 transition-colors hover:border-cyan-500/50 hover:bg-cyan-50/40 dark:hover:bg-cyan-500/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-xl glass-panel-subtle p-3.5 transition-colors hover:border-slate-900/20 dark:hover:border-white/15">
      {content}
    </div>
  );
}

export function CountryDrawer({
  country,
  allCountries,
  countriesByIso3,
  overviewByIso3,
  regionFocus,
  visualTheme,
  activeTab,
  onChangeTab,
  selectedSector,
  onSelectSector,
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
  onClose,
  onCopyShareLink,
  onOpenResearchWindow,
  onOpenMetricFlow,
  onLocateDisruption,
  onSelectNeighborCountry,
  onToggleCompare,
  onOpenCompare,
  onStepCountry,
  onRefreshAi,
  onRefreshTrends,
  onRefreshHumanInterest,
  onRequestBriefing,
  onRequestSectorReport,
  onRequestWorkforce,
}: CountryDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const tabPanelRef = useRef<HTMLDivElement>(null);

  const isLight = visualTheme === 'light';
  const gridStroke = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.08)';
  const axisTick = isLight ? '#475569' : '#94A3B8';
  const tooltipStyle = {
    backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
    border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(255,255,255,0.12)',
    borderRadius: '10px',
    fontSize: '12px',
    color: isLight ? '#0F172A' : '#F1F5F9',
  };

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

  // Reset scroll to top & run Anime.js compositor-only staggered entrance when switching country or drawer tab
  useEffect(() => {
    if (!country || !tabPanelRef.current) return;
    tabPanelRef.current.scrollTop = 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const container = tabPanelRef.current.firstElementChild;
    if (!container) return;
    const items = Array.from(container.children).slice(0, 8) as HTMLElement[];
    if (items.length === 0) return;

    const anim = animate(items, {
      translateY: [10, 0],
      opacity: [0, 1],
      delay: stagger(34),
      duration: 340,
      ease: 'outExpo',
    });

    return () => {
      anim.pause();
      items.forEach((el) => {
        el.style.opacity = '';
        el.style.transform = '';
      });
    };
  }, [country?.cca3, activeTab]);

  // Keyboard navigation: Escape to close, [ / ] to step ranked nations
  useEffect(() => {
    if (!country) return;
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [country, hasPrevNext, onClose, onStepCountry]);

  // Derived time-series data for charts
  const gdpHistory = useMemo(
    () =>
      (indicators?.['NY.GDP.MKTP.CD']?.history ?? []).map((p) => ({
        year: String(p.year),
        gdpBillions: Number((p.value / 1e9).toFixed(2)),
        rawGdp: p.value,
      })),
    [indicators]
  );

  const popHistory = useMemo(
    () =>
      (indicators?.['SP.POP.TOTL']?.history ?? []).map((p) => ({
        year: String(p.year),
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
      year: String(yr),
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
    ? findNearbyDisruptions(weatherDisruptions, country.name, country.latlng, 1250)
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
          key="country-drawer-panel"
          role="dialog"
          aria-label={`${country.name} country intelligence drawer`}
          data-testid="country-drawer"
          variants={drawerSlideVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className={`fixed right-0 top-0 z-40 flex flex-col glass-panel modal-luminous-shell border-l border-slate-900/12 dark:border-white/15 ${
            liveFeedVisible ? 'bottom-10' : 'bottom-0'
          } ${expanded ? 'left-0 w-full' : 'w-full sm:w-[540px] lg:w-[620px]'}`}
        >
      {/* Drawer Header */}
      <div className="shrink-0 flex items-start justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-5 py-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <CountryFlag
            svgUrl={country.flagSvg}
            pngUrl={country.flagPng}
            alt={country.flagAlt}
            iso2={country.cca2}
            size="lg"
          />
          <div className="min-w-0">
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

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            data-testid="drawer-open-flow-btn"
            onClick={() => onOpenMetricFlow('gdp')}
            title="Open visual metric breakdown flow pop-up (GDP, Population, AI & Labor)"
            className="glass-interactive glow-cyan flex items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 whitespace-nowrap"
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Visual Flow</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={() => onToggleCompare(country.cca3)}
            aria-pressed={isPinnedForCompare}
            className={`glass-interactive flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              isPinnedForCompare
                ? 'border-amber-500/45 bg-amber-500/18 text-amber-900 dark:text-amber-100 glow-amber'
                : 'border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPinnedForCompare ? 'Pinned' : 'Compare'}</span>
          </motion.button>

          {isPinnedForCompare && compareCount >= 2 && (
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={onOpenCompare}
              className="glass-interactive glow-cyan hidden sm:inline-flex items-center rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/15 dark:bg-cyan-500/20 px-2.5 py-1.5 text-xs font-medium text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/25 dark:hover:bg-cyan-500/30 whitespace-nowrap"
            >
              View Diff ({compareCount})
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={() => void handleShareClick()}
            aria-label="Copy shareable deep link to this country view"
            title={linkCopied ? 'Deep link copied!' : 'Copy shareable deep link'}
            data-testid="share-deep-link-btn"
            className={`glass-interactive hidden sm:flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap ${
              linkCopied
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 glow-emerald'
                : 'border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            {linkCopied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'Exit full screen' : 'Expand full screen'}
            className="glass-interactive hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </motion.button>

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={onClose}
            aria-label="Close country drawer"
            className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </motion.button>
        </div>
      </div>

      {/* 7-Tab Navigation Bar */}
      <nav
        role="tablist"
        aria-label="Country intelligence sections"
        className="shrink-0 flex items-center gap-0.5 overflow-x-auto border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2 atlas-scroll"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`drawer-tab-${tab.id}`}
              onClick={() => onChangeTab(tab.id)}
              className={`relative rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'text-cyan-950 dark:text-cyan-100'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/5 hover:text-slate-950 dark:hover:text-slate-200'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="drawer-active-tab"
                  transition={IOS_SNAPPY_SPRING}
                  className="absolute inset-0 rounded-lg bg-cyan-600/16 dark:bg-cyan-500/22 border border-cyan-600/35 dark:border-cyan-400/40 glow-cyan"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Scrollable Tab Content */}
      <div
        ref={tabPanelRef}
        role="tabpanel"
        className={`flex-1 min-h-0 overflow-y-auto px-5 py-5 atlas-scroll ${
          expanded ? 'mx-auto w-full max-w-5xl' : ''
        }`}
      >
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* Photorealistic Wikimedia Country Hero Banner + Live Open-Meteo Weather */}
            <div
              data-testid="country-hero-banner"
              className="relative overflow-hidden rounded-xl border border-slate-900/12 dark:border-white/12 bg-gradient-to-br from-slate-900 via-sky-950 to-slate-950 min-h-[148px]"
            >
              {heroPhotoUrl && (
                <img
                  src={heroPhotoUrl}
                  alt={dossier?.wikipedia?.title || country.name}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover opacity-55"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/20"
              />
              <div className="relative z-10 flex h-full min-h-[148px] flex-col justify-between p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-200/90">
                  <span className="font-medium">
                    {country.officialName}
                  </span>
                  {country.latlng && (
                    <span className="font-mono text-[10.5px] text-sky-200/90 tabular-nums">
                      {Math.abs(country.latlng[0]).toFixed(2)}°
                      {country.latlng[0] >= 0 ? 'N' : 'S'},{' '}
                      {Math.abs(country.latlng[1]).toFixed(2)}°
                      {country.latlng[1] >= 0 ? 'E' : 'W'}
                    </span>
                  )}
                </div>

                {/* Live Weather Strip from Open-Meteo */}
                <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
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
                      className="flex flex-wrap items-center gap-2.5 rounded-lg bg-slate-950/72 px-3 py-1.5 text-[11px] text-slate-100 backdrop-blur-sm border border-white/15 shrink-0"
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

            {/* In-App Grokipedia & Wikipedia Historical Deep Dive Launchers */}
            <section
              aria-label="In-app encyclopedia and history research"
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
                    History &amp; Encyclopedia (In-App)
                  </h3>
                </div>
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  {isLoadingIndicators || isLoadingDossier
                    ? 'Pulling fresh live sources…'
                    : syncedTimeLabel
                      ? `Live sync ${syncedTimeLabel}`
                      : 'World Bank · Wikipedia · Open-Meteo'}
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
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
                  className="glass-interactive flex items-center justify-between gap-1.5 rounded-lg border border-amber-500/35 bg-amber-50/80 dark:bg-amber-500/10 px-2.5 py-2 text-left text-xs font-semibold text-amber-950 dark:text-amber-100 hover:border-amber-500/65"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <History className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Grokipedia · History</span>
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

            {/* Level 1 Executive Snapshot: AI Adoption, Sentiment & Live Search Pulse */}
            {(() => {
              const aiBaseline = AI_READINESS_BASELINES[country.cca3] ?? null;
              const readinessScore = aiIntel?.readinessIndex ?? aiBaseline?.readinessIndex ?? null;
              const popAiPct =
                aiIntel?.populationPenetrationPct ?? aiBaseline?.populationAdoptionPct ?? null;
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
                        AI &amp; Live Search Pulse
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

                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenMetricFlow('aiReadiness')}
                      title="Open AI Readiness breakdown flow"
                      className="text-left rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2 hover:border-cyan-500/45 transition-colors"
                    >
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        AI Readiness
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                        {readinessScore !== null ? `${readinessScore.toFixed(1)}` : DATA_NA_LABEL}
                        {readinessScore !== null && (
                          <span className="text-[10px] font-normal text-slate-500"> / 100</span>
                        )}
                      </div>
                    </button>
                    <div className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        AI Population Use
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                        {popAiPct !== null ? `${popAiPct.toFixed(1)}%` : DATA_NA_LABEL}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Public Mood ({trendsHorizon})
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-xs font-bold capitalize ${
                          sentimentLabel === 'positive'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : sentimentLabel === 'negative'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {sentimentLabel ?? (trendsLoading ? 'Syncing…' : 'Open tab')}
                      </div>
                    </div>
                  </div>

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

            {/* 4 Headline KPI Cards (Click any KPI to inspect its visual breakdown flow) */}
            <div className="grid grid-cols-2 gap-3">
              <MetricCard
                label="Nominal GDP (USD)"
                value={formatCompactCurrency(latestGdp?.value)}
                year={latestGdp?.year}
                source="World Bank / OECD"
                testId="kpi-flow-gdp"
                onClick={() => onOpenMetricFlow('gdp')}
              />
              <MetricCard
                label="Total Population"
                value={formatCompactNumber(latestPop?.value)}
                year={latestPop?.year}
                source="UN Pop. Div. / World Bank"
                testId="kpi-flow-population"
                onClick={() => onOpenMetricFlow('population')}
              />
              <MetricCard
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
              <MetricCard
                label="Unemployment Rate"
                value={formatPercent(latestUnemp?.value, 1)}
                year={latestUnemp?.year}
                source={latestUnemp?.source ?? 'ILO (ILOSTAT) / IMF'}
                testId="kpi-flow-unemployment"
                onClick={() => onOpenMetricFlow('unemployment')}
              />
            </div>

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
                {/* 10-Year GDP & Population Sparkline Charts */}
                <div className={`grid gap-4 ${expanded ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <div className="rounded-xl glass-panel-subtle p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
                        10-Year Nominal GDP Trajectory
                      </h3>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        World Bank / OECD
                        {gdpHistory.length >= 2
                          ? ` · ${gdpHistory[0].year}–${gdpHistory[gdpHistory.length - 1].year}`
                          : ''}
                      </span>
                    </div>
                    {gdpHistory.length >= 2 ? (
                      <div className="mt-3 h-40 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={gdpHistory}
                            margin={{ top: 6, right: 8, left: -12, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient id="gdpSparkFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.38} />
                                <stop offset="100%" stopColor="#0EA5E9" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid stroke={gridStroke} vertical={false} />
                            <XAxis
                              dataKey="year"
                              tick={{ fill: axisTick, fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: axisTick, fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `$${v}B`}
                            />
                            <Tooltip
                              contentStyle={tooltipStyle}
                              formatter={(v: unknown) => [
                                `$${Number(v).toLocaleString()}B`,
                                'Nominal GDP',
                              ]}
                            />
                            <Area
                              type="monotone"
                              dataKey="gdpBillions"
                              stroke="#0284C7"
                              strokeWidth={2}
                              fill="url(#gdpSparkFill)"
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="mt-4 py-8 text-center text-xs text-slate-500">
                        {DATA_NA_LABEL} — Multi-year GDP records were not reported by World Bank / OECD.
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl glass-panel-subtle p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
                        10-Year Population Trajectory
                      </h3>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        UN Pop. Div. / WB
                        {popHistory.length >= 2
                          ? ` · ${popHistory[0].year}–${popHistory[popHistory.length - 1].year}`
                          : ''}
                      </span>
                    </div>
                    {popHistory.length >= 2 ? (
                      <div className="mt-3 h-40 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={popHistory}
                            margin={{ top: 6, right: 8, left: -12, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient id="popSparkFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10B981" stopOpacity={0.38} />
                                <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid stroke={gridStroke} vertical={false} />
                            <XAxis
                              dataKey="year"
                              tick={{ fill: axisTick, fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: axisTick, fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `${v}M`}
                            />
                            <Tooltip
                              contentStyle={tooltipStyle}
                              formatter={(v: unknown) => [
                                `${Number(v).toLocaleString()}M`,
                                'Population',
                              ]}
                            />
                            <Area
                              type="monotone"
                              dataKey="popMillions"
                              stroke="#10B981"
                              strokeWidth={2}
                              fill="url(#popSparkFill)"
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="mt-4 py-8 text-center text-xs text-slate-500">
                        {DATA_NA_LABEL} — Insufficient multi-year population records.
                      </div>
                    )}
                  </div>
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

                  {age0to14 && age15to64 && age65Plus ? (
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

                      <div className="mt-4 grid grid-cols-3 gap-3">
                        <div className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.03] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                            <span>Youth (0–14)</span>
                          </div>
                          <div className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums">
                            {formatPercent(age0to14.value, 1)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.03] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="h-2 w-2 rounded-sm bg-cyan-500 dark:bg-cyan-400" />
                            <span>Working (15–64)</span>
                          </div>
                          <div className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums">
                            {formatPercent(age15to64.value, 1)}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.03] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="h-2 w-2 rounded-sm bg-amber-500 dark:bg-amber-400" />
                            <span>Senior (65+)</span>
                          </div>
                          <div className="mt-1 font-mono text-base font-semibold text-slate-950 dark:text-white tabular-nums">
                            {formatPercent(age65Plus.value, 1)}
                          </div>
                        </div>
                      </div>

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

                {/* Growth, Life Expectancy, Fertility & Literacy KPIs */}
                <div className="grid grid-cols-2 gap-3">
                  <MetricCard
                    label="Annual Population Growth"
                    value={formatPercent(popGrowth?.value, 2)}
                    year={popGrowth?.year}
                    source="UN Pop. Div. / World Bank"
                  />
                  <MetricCard
                    label="Life Expectancy at Birth"
                    value={formatYears(lifeExp?.value)}
                    year={lifeExp?.year}
                    source={lifeExp?.source ?? 'WHO GHO / UN Pop. Div.'}
                  />
                  <MetricCard
                    label="Total Fertility Rate"
                    value={fertility ? `${fertility.value.toFixed(2)} births/woman` : DATA_NA_LABEL}
                    year={fertility?.year}
                    source="UN Population Division"
                  />
                  <MetricCard
                    label="Adult Literacy Rate"
                    value={formatPercent(literacy?.value, 1)}
                    year={literacy?.year}
                    source="UNESCO (UIS)"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: SECTORS (16-SECTOR EXPLORER + D3 LABOR DYNAMICS + WORKFORCE DRILL-DOWN) */}
        {activeTab === 'sectors' && (
          <IndustryDeepDive
            country={country}
            overview={overview}
            indicators={indicators}
            expanded={expanded}
            visualTheme={visualTheme}
            selectedSector={selectedSector}
            onSelectSector={onSelectSector}
            sectorReports={sectorReports}
            loadingSectorKeys={loadingSectorKeys}
            sectorErrors={sectorErrors}
            workforceProfiles={workforceProfiles}
            loadingWorkforceKeys={loadingWorkforceKeys}
            workforceErrors={workforceErrors}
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl glass-panel-subtle p-3.5">
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Total Unemployment
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
                      {formatPercent(latestUnemp?.value, 1)}
                    </div>
                    <div className="mt-1">
                      {renderDelta(
                        latestUnemp?.value ?? null,
                        africaLaborBenchmarks.unemploymentAvg,
                        true
                      )}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {latestUnemp
                        ? formatSourceCredit(latestUnemp.source, latestUnemp.year)
                        : 'Checked: ILO (ILOSTAT) / IMF'}
                    </div>
                  </div>

                  <div className="rounded-xl glass-panel-subtle p-3.5">
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Youth Unemployment (15–24)
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
                      {formatPercent(latestYouthUnemp?.value, 1)}
                    </div>
                    <div className="mt-1">
                      {renderDelta(
                        latestYouthUnemp?.value ?? null,
                        africaLaborBenchmarks.youthUnemploymentAvg,
                        true
                      )}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {latestYouthUnemp
                        ? formatSourceCredit('ILO (ILOSTAT)', latestYouthUnemp.year)
                        : 'Checked: ILO (ILOSTAT)'}
                    </div>
                  </div>

                  <div className="rounded-xl glass-panel-subtle p-3.5">
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Labor Force Participation
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
                      {formatPercent(latestLfp?.value, 1)}
                    </div>
                    <div className="mt-1">
                      {renderDelta(
                        latestLfp?.value ?? null,
                        africaLaborBenchmarks.laborParticipationAvg,
                        false
                      )}
                    </div>
                    <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {latestLfp
                        ? formatSourceCredit('ILO (ILOSTAT)', latestLfp.year)
                        : 'Checked: ILO (ILOSTAT)'}
                    </div>
                  </div>
                </div>

                {/* 10-Year Labor Market Trendlines */}
                <div className="rounded-xl glass-panel-subtle p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      10-Year Labor Force &amp; Unemployment Trends
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      % of Labor Force · ILO / World Bank
                    </span>
                  </div>

                  {laborHistoryData.length >= 2 ? (
                    <>
                      <div className="mt-3 h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={laborHistoryData}
                            margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                          >
                            <CartesianGrid stroke={gridStroke} vertical={false} />
                            <XAxis
                              dataKey="year"
                              tick={{ fill: axisTick, fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: axisTick, fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `${v}%`}
                            />
                            <Tooltip
                              contentStyle={tooltipStyle}
                              formatter={(v: unknown, name: unknown) => [
                                `${Number(v).toFixed(1)}%`,
                                String(name),
                              ]}
                            />
                            <Line
                              type="monotone"
                              dataKey="laborParticipation"
                              name="Labor Participation"
                              stroke="#10B981"
                              strokeWidth={2}
                              dot={{ r: 2.5 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                            <Line
                              type="monotone"
                              dataKey="youthUnemployment"
                              name="Youth Unemployment (15–24)"
                              stroke="#F59E0B"
                              strokeWidth={2}
                              dot={{ r: 2.5 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                            <Line
                              type="monotone"
                              dataKey="unemployment"
                              name="Total Unemployment"
                              stroke="#0284C7"
                              strokeWidth={2}
                              dot={{ r: 2.5 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          Labor Participation
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          Youth Unemployment (15–24)
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-sky-600" />
                          Total Unemployment
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="mt-4 py-8 text-center text-xs text-slate-500">
                      {DATA_NA_LABEL} — Multi-year employment trend data unavailable.
                    </div>
                  )}
                </div>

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
      </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
