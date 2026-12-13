import {
  BarChart3,
  Brain,
  Clock,
  CloudLightning,
  Compass,
  EyeOff,
  Factory,
  Flag,
  FlaskConical,
  GitCompareArrows,
  Grid2x2,
  Info,
  Layers,
  Link2,
  Map as MapIcon,
  MapPin,
  Orbit,
  Radio,
  RefreshCw,
  Scale,
  Search,
  Shuffle,
  SlidersHorizontal,
  Smile,
  TrendingUp,
  Tv,
  Wrench,
} from 'lucide-react';
import type {
  ChoroplethMetricKey,
  CountryMetadata,
  RegionFocus,
  RegionalSummary,
  SubregionFilter,
} from '../types/atlas';
import type { MobileSheetId } from '../utils/atlasPanels';
import { getRegionLabel } from '../data/continents';
import {
  DATA_NA_LABEL,
  formatCompactCurrency,
  formatCompactNumber,
  formatMetricValue,
  formatPercent,
  type RankedCountryEntry,
} from '../utils/atlasMath';
import { AnimatedMetricValue } from './AnimatedMetricValue';
import { CountryFlag } from './CountryFlag';
import { MobileBottomSheet } from './MobileBottomSheet';
import type { AtlasGameTab } from './AtlasGamesModal';
import type { PlanetLabTab } from '../utils/kidPlanetLab';
import { PWAInstallButton } from './PWAInstallButton';

interface MobileCommandDockProps {
  activeSheet: MobileSheetId;
  activeMetricShortLabel: string;
  activeFlowsCount: number;
  compareCount: number;
  weatherCount: number;
  liveFeedVisible: boolean;
  summary: RegionalSummary;
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  activeMetric: ChoroplethMetricKey;
  topRanked: RankedCountryEntry[];
  isLoading: boolean;
  isRefreshing: boolean;
  youtubePlayerOpen: boolean;
  radioActive?: boolean;
  mapGalleryOpen?: boolean;
  freshnessLabel: string;
  onToggleMapGallery?: () => void;
  onSelectSheet: (sheet: Exclude<MobileSheetId, 'none'>) => void;
  onCloseSheet: () => void;
  onSelectCountry: (country: CountryMetadata) => void;
  onSelectFastestGrowing: (iso3: string) => void;
  onExploreRandom: () => void;
  onToggleYouTubePlayer: () => void;
  onOpenRadio: () => void;
  onToggleLiveFeed: () => void;
  onOpenIndustries: () => void;
  onOpenCompare: () => void;
  onOpenWeather: () => void;
  onOpenDisplay: () => void;
  onCopyShareLink: () => Promise<boolean>;
  onToggleFocusMode: () => void;
  onOpenSources: () => void;
  onRefreshLive: () => void;
  kidMode?: boolean;
  onToggleKidMode?: () => void;
  onOpenGames?: (game: AtlasGameTab) => void;
  onOpenPlanetLab?: (tab?: PlanetLabTab) => void;
  pinnedCount?: number;
  onOpenDailyDesk?: () => void;
  onReplayIntro?: () => void;
}

/**
 * Ergonomic thumb-zone navigation dock + Stats & Tools bottom sheets for phones (< 768px).
 * Keeps total sticky chrome compact while giving one-tap access to every atlas feature.
 */
export function MobileCommandDock({
  activeSheet,
  activeMetricShortLabel,
  activeFlowsCount,
  compareCount,
  weatherCount,
  liveFeedVisible,
  summary,
  regionFocus,
  subregion,
  activeMetric,
  topRanked,
  isLoading,
  isRefreshing,
  youtubePlayerOpen,
  radioActive = false,
  mapGalleryOpen = false,
  freshnessLabel,
  onToggleMapGallery,
  onSelectSheet,
  onCloseSheet,
  onSelectCountry,
  onSelectFastestGrowing,
  onExploreRandom,
  onToggleYouTubePlayer,
  onOpenRadio,
  onToggleLiveFeed,
  onOpenIndustries,
  onOpenCompare,
  onOpenWeather,
  onOpenDisplay,
  onCopyShareLink,
  onToggleFocusMode,
  onOpenSources,
  onRefreshLive,
  kidMode = false,
  onToggleKidMode,
  onOpenGames,
  onOpenPlanetLab,
  pinnedCount = 0,
  onOpenDailyDesk,
  onReplayIntro,
}: MobileCommandDockProps) {
  const scopeLabel =
    regionFocus !== 'global' && subregion !== 'All'
      ? `${subregion} · ${summary.countryCount} nations`
      : `${getRegionLabel(regionFocus)} · ${summary.countryCount} nations`;

  const topFive = topRanked.slice(0, 5);
  const toolsBadge = compareCount > 0 ? compareCount : null;

  return (
    <>
      {/* Fixed Thumb-Zone Bottom Dock (<= 60px height) */}
      <nav
        aria-label="Mobile atlas controls"
        data-testid="mobile-command-dock"
        className={`fixed inset-x-0 z-30 px-3 transition-[bottom] duration-200 md:hidden ${
          liveFeedVisible
            ? 'bottom-[calc(2.85rem+env(safe-area-inset-bottom,0px))]'
            : 'bottom-[max(0.6rem,env(safe-area-inset-bottom,0px))]'
        }`}
      >
        <div className={`mx-auto grid h-[56px] max-w-md ${onToggleMapGallery ? 'grid-cols-5' : 'grid-cols-4'} items-center gap-1 rounded-2xl liquid-glass px-1.5 py-1`}>
          {onToggleMapGallery && (
            <button
              type="button"
              data-testid="mobile-dock-maps"
              aria-expanded={mapGalleryOpen}
              onClick={onToggleMapGallery}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
                mapGalleryOpen
                  ? 'bg-sky-600/20 dark:bg-sky-500/25 text-sky-950 dark:text-sky-100'
                  : 'text-slate-700 dark:text-slate-200 active:bg-slate-900/8 dark:active:bg-white/10'
              }`}
            >
              <Compass className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="text-[10.5px] font-semibold leading-none">Maps</span>
            </button>
          )}
          <button
            type="button"
            data-testid="mobile-dock-layers"
            aria-expanded={activeSheet === 'layers'}
            onClick={() => onSelectSheet('layers')}
            className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
              activeSheet === 'layers'
                ? 'bg-cyan-600/18 dark:bg-cyan-500/25 text-cyan-950 dark:text-cyan-100'
                : 'text-slate-700 dark:text-slate-200 active:bg-slate-900/8 dark:active:bg-white/10'
            }`}
          >
            <Layers className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="text-[10.5px] font-semibold leading-none">Layers</span>
            {activeFlowsCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-slate-950"
              >
                {activeFlowsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="mobile-dock-legend"
            aria-expanded={activeSheet === 'legend'}
            onClick={() => onSelectSheet('legend')}
            className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
              activeSheet === 'legend'
                ? 'bg-cyan-600/18 dark:bg-cyan-500/25 text-cyan-950 dark:text-cyan-100'
                : 'text-slate-700 dark:text-slate-200 active:bg-slate-900/8 dark:active:bg-white/10'
            }`}
          >
            <MapIcon className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="text-[10.5px] font-semibold leading-none">Legend</span>
          </button>

          <button
            type="button"
            data-testid="mobile-dock-stats"
            aria-expanded={activeSheet === 'stats'}
            onClick={() => onSelectSheet('stats')}
            className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
              activeSheet === 'stats'
                ? 'bg-cyan-600/18 dark:bg-cyan-500/25 text-cyan-950 dark:text-cyan-100'
                : 'text-slate-700 dark:text-slate-200 active:bg-slate-900/8 dark:active:bg-white/10'
            }`}
          >
            <BarChart3 className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="text-[10.5px] font-semibold leading-none">Stats</span>
          </button>

          <button
            type="button"
            data-testid="mobile-dock-tools"
            aria-expanded={activeSheet === 'tools'}
            onClick={() => onSelectSheet('tools')}
            className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors ${
              activeSheet === 'tools'
                ? 'bg-cyan-600/18 dark:bg-cyan-500/25 text-cyan-950 dark:text-cyan-100'
                : 'text-slate-700 dark:text-slate-200 active:bg-slate-900/8 dark:active:bg-white/10'
            }`}
          >
            <Wrench className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="text-[10.5px] font-semibold leading-none">Tools</span>
            {toolsBadge !== null && (
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-slate-950"
              >
                {toolsBadge}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Mobile Regional Stats & Top 5 Sheet */}
      <MobileBottomSheet
        open={activeSheet === 'stats'}
        title="Regional Summary & Leaders"
        subtitle={scopeLabel}
        icon={<BarChart3 className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
        testId="mobile-stats-sheet"
        closeLabel="Close regional summary"
        onClose={onCloseSheet}
      >
        <div className="space-y-4">
          {/* 3 Live Scope KPIs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Combined GDP</div>
              {isLoading && summary.totalGdp === null ? (
                <div className="mt-1.5 h-6 w-24 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
              ) : summary.totalGdp !== null ? (
                <div className="mt-1 flex items-baseline gap-1.5">
                  <AnimatedMetricValue
                    value={summary.totalGdp}
                    scopeKey={`${regionFocus}:${subregion}`}
                    format={formatCompactCurrency}
                    animateOnMount
                    testId="mobile-summary-metric-gdp"
                    className="font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums"
                  />
                  {summary.gdpLatestYear && (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {summary.gdpLatestYear}
                    </span>
                  )}
                </div>
              ) : (
                <div className="mt-1 text-sm text-slate-500">{DATA_NA_LABEL}</div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Population</div>
              {isLoading && summary.totalPopulation === null ? (
                <div className="mt-1.5 h-6 w-24 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
              ) : summary.totalPopulation !== null ? (
                <div className="mt-1 flex items-baseline gap-1.5">
                  <AnimatedMetricValue
                    value={summary.totalPopulation}
                    scopeKey={`${regionFocus}:${subregion}`}
                    format={formatCompactNumber}
                    animateOnMount
                    testId="mobile-summary-metric-population"
                    className="font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums"
                  />
                  {summary.popLatestYear && (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {summary.popLatestYear}
                    </span>
                  )}
                </div>
              ) : (
                <div className="mt-1 text-sm text-slate-500">{DATA_NA_LABEL}</div>
              )}
            </div>

            {summary.fastestGrowing && (
              <button
                type="button"
                onClick={() => {
                  onSelectFastestGrowing(summary.fastestGrowing!.iso3);
                  onCloseSheet();
                }}
                className="col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-emerald-600/25 dark:border-emerald-400/25 bg-emerald-500/[0.08] p-3.5 text-left active:scale-[0.99] transition-transform"
              >
                <div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Fastest-Growing Economy
                  </div>
                  <div className="mt-0.5 font-display text-base font-bold text-emerald-800 dark:text-emerald-200">
                    {summary.fastestGrowing.name}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  <AnimatedMetricValue
                    value={summary.fastestGrowing.value}
                    scopeKey={`${regionFocus}:${subregion}:${summary.fastestGrowing.iso3}`}
                    format={(v) => `${v >= 0 ? '+' : ''}${formatPercent(v, 1)}`}
                    animateOnMount
                    testId="mobile-summary-metric-growth"
                    className="tabular-nums"
                  />
                </span>
              </button>
            )}
          </div>

          {/* Top 5 Leaders for Active Metric */}
          {topFive.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Top 5 by {activeMetricShortLabel}
                </span>
                <span className="text-slate-500 dark:text-slate-400">Tap to fly there</span>
              </div>
              <div className="space-y-1.5">
                {topFive.map((entry) => (
                  <button
                    key={entry.country.cca3}
                    type="button"
                    onClick={() => {
                      onSelectCountry(entry.country);
                      onCloseSheet();
                    }}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-2 text-left active:bg-cyan-500/10"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-6 font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                        #{entry.rank}
                      </span>
                      <CountryFlag
                        svgUrl={entry.country.flagSvg}
                        pngUrl={entry.country.flagPng}
                        alt={entry.country.flagAlt}
                        iso2={entry.country.cca2}
                        size="xs"
                      />
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {entry.country.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      <AnimatedMetricValue
                        value={entry.value}
                        scopeKey={`${regionFocus}:${subregion}:${activeMetric}:${entry.country.cca3}`}
                        format={(v) => formatMetricValue(activeMetric, v)}
                        durationMs={560}
                        animateOnMount
                        testId={`mobile-top5-metric-${entry.rank}`}
                      />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Discovery & News Actions */}
          <div className="grid grid-cols-2 gap-2 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <button
              type="button"
              onClick={() => {
                onExploreRandom();
                onCloseSheet();
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/18 px-3 text-xs font-semibold text-cyan-950 dark:text-cyan-100"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              <span>Discover Country</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleYouTubePlayer();
                onCloseSheet();
              }}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                youtubePlayerOpen
                  ? 'border-rose-500/45 bg-rose-500/18 text-rose-800 dark:text-rose-200'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] text-slate-800 dark:text-slate-100'
              }`}
            >
              <Tv className="h-4 w-4 text-rose-500" aria-hidden="true" />
              <span>{youtubePlayerOpen ? 'Hide Explore TV' : 'Explore TV'}</span>
            </button>
          </div>
        </div>
      </MobileBottomSheet>

      {/* Mobile Tools & Workspace Sheet */}
      <MobileBottomSheet
        open={activeSheet === 'tools'}
        title="Atlas Tools & Studio"
        subtitle="Compare, explore industries, alerts & sharing"
        icon={<Wrench className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
        testId="mobile-tools-sheet"
        closeLabel="Close atlas tools"
        onClose={onCloseSheet}
      >
        <div className="space-y-3">
          {/* Primary Analytical, Planet Lab & Arcade Studios */}
          <div className="grid grid-cols-1 gap-2">
            {onOpenPlanetLab && (
              <button
                type="button"
                data-testid="mobile-tool-planet-lab"
                onClick={() => {
                  onCloseSheet();
                  onOpenPlanetLab();
                }}
                className="flex min-h-[54px] items-center gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/12 px-3.5 py-2.5 text-left"
              >
                <FlaskConical className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                    Planet Lab: Earth Science &amp; Math
                  </div>
                  <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-300">
                    Inside Earth, seasons, tectonics, sky, oceans &amp; distance
                  </div>
                </div>
              </button>
            )}

            {onOpenGames && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="mobile-tool-sprint"
                  onClick={() => {
                    onCloseSheet();
                    onOpenGames('sprint');
                  }}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-orange-500/35 bg-orange-500/10 px-3 py-2 text-left"
                >
                  <Flag className="h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                      Flag Sprint
                    </div>
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-300">
                      Flags &amp; capitals
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="mobile-tool-trivia"
                  onClick={() => {
                    onCloseSheet();
                    onOpenGames('trivia');
                  }}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-left"
                >
                  <Brain className="h-4 w-4 shrink-0 text-violet-500" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                      World Trivia
                    </div>
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-300">
                      Wonders &amp; facts
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="mobile-tool-higher-lower"
                  onClick={() => {
                    onCloseSheet();
                    onOpenGames('higher-lower');
                  }}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-left"
                >
                  <Scale className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                      Higher / Lower
                    </div>
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-300">
                      Stat showdown
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="mobile-tool-detective"
                  onClick={() => {
                    onCloseSheet();
                    onOpenGames('detective');
                  }}
                  className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-left"
                >
                  <Search className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                      Geo Detective
                    </div>
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-300">
                      Clues &amp; borders
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="mobile-tool-memory-science"
                  onClick={() => {
                    onCloseSheet();
                    onOpenGames('memory-science');
                  }}
                  className="col-span-2 flex min-h-[50px] items-center gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-left"
                >
                  <Grid2x2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                      Flag Memory Match &amp; Planet Science Quiz
                    </div>
                  </div>
                </button>
              </div>
            )}

            {onToggleKidMode && (
              <button
                type="button"
                data-testid="mobile-tool-kid-mode"
                onClick={() => {
                  onCloseSheet();
                  onToggleKidMode();
                }}
                className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-amber-500/12 via-emerald-500/12 to-sky-500/12 px-4 py-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Smile className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-950 dark:text-white">
                      {kidMode ? 'Exit Kid Explorer Mode' : 'Kid Explorer Mode'}
                    </div>
                    <div className="truncate text-xs text-slate-600 dark:text-slate-300">
                      Colourful storybook cards, stamps &amp; fun facts
                    </div>
                  </div>
                </div>
              </button>
            )}

            {onOpenDailyDesk && (
              <button
                type="button"
                data-testid="mobile-tool-daily-desk"
                onClick={() => {
                  onCloseSheet();
                  onOpenDailyDesk();
                }}
                className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-cyan-500/40 bg-cyan-500/[0.12] px-4 py-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Clock className="h-5 w-5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-950 dark:text-white">
                      World Desk {pinnedCount > 0 ? `(${pinnedCount} pinned)` : ''}
                    </div>
                    <div className="truncate text-xs text-slate-600 dark:text-slate-300">
                      Live clocks, meeting overlap, FX converter &amp; flights
                    </div>
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              data-testid="mobile-tool-radio"
              onClick={() => {
                onCloseSheet();
                onOpenRadio();
              }}
              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left ${
                radioActive
                  ? 'border-cyan-500/45 bg-cyan-500/15'
                  : 'border-cyan-500/30 bg-cyan-500/[0.08]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Radio className="h-5 w-5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    Live World Radio {radioActive ? '· On Air' : ''}
                  </div>
                  <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                    Top 10 live broadcast stations for any country
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="mobile-tool-industries"
              onClick={() => {
                onCloseSheet();
                onOpenIndustries();
              }}
              className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/[0.08] px-4 py-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Factory className="h-5 w-5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    Industries Studio
                  </div>
                  <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                    16 industries, top exporters &amp; value chains
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="mobile-tool-compare"
              onClick={() => {
                onCloseSheet();
                onOpenCompare();
              }}
              className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <GitCompareArrows className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    Compare Countries {compareCount > 0 ? `(${compareCount})` : ''}
                  </div>
                  <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                    Side-by-side economics, people &amp; labor
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="mobile-tool-weather"
              onClick={() => {
                onOpenWeather();
              }}
              className="flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/[0.07] px-4 py-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CloudLightning className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-950 dark:text-white">
                    Weather &amp; Ocean Watch
                  </div>
                  <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                    {weatherCount} live global hazards &amp; ocean alerts
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* Secondary Utility Grid */}
          <div className="grid grid-cols-2 gap-2 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <button
              type="button"
              onClick={() => {
                void onCopyShareLink();
                onCloseSheet();
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <Link2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Copy Share Link</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenDisplay();
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <SlidersHorizontal className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Map Appearance</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleLiveFeed();
                onCloseSheet();
              }}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                liveFeedVisible
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-900 dark:text-cyan-100'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] text-slate-800 dark:text-slate-100'
              }`}
            >
              <Radio className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>{liveFeedVisible ? 'Live Ticker: ON' : 'Live Ticker: OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onCloseSheet();
                onToggleFocusMode();
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <EyeOff className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>Hide Map UI</span>
            </button>

            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => {
                onRefreshLive();
                onCloseSheet();
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-cyan-500' : ''}`} aria-hidden="true" />
              <span>{isRefreshing ? 'Syncing…' : 'Refresh Data'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onCloseSheet();
                onOpenSources();
              }}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.05] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              <Info className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Data Sources</span>
            </button>

            {onReplayIntro && (
              <button
                type="button"
                onClick={() => {
                  onCloseSheet();
                  onReplayIntro();
                }}
                className="col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.08] px-3 text-xs font-semibold text-cyan-900 dark:text-cyan-100"
              >
                <Orbit className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <span>Replay Solar System Intro</span>
              </button>
            )}
          </div>

          <PWAInstallButton variant="card" />

          <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            {freshnessLabel}
          </p>
        </div>
      </MobileBottomSheet>
    </>
  );
}
