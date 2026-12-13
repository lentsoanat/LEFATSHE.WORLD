import { useState } from 'react';
import { ChevronDown, ChevronUp, Newspaper, Radio, Shuffle, TrendingUp, Tv } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ChoroplethMetricKey,
  CountryMetadata,
  RegionFocus,
  RegionalSummary,
  SubregionFilter,
} from '../types/atlas';
import { getRegionLabel } from '../data/continents';
import {
  DATA_NA_LABEL,
  formatCompactCurrency,
  formatCompactNumber,
  formatMetricValue,
  formatPercent,
  type RankedCountryEntry,
} from '../utils/atlasMath';
import { dockSlideUpVariants, menuSlideUpVariants } from '../utils/motionPresets';
import { AnimatedMetricValue } from './AnimatedMetricValue';
import { CountryFlag } from './CountryFlag';

interface ContinentalSummaryBarProps {
  summary: RegionalSummary;
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  activeMetric: ChoroplethMetricKey;
  activeMetricLabel: string;
  topRanked: RankedCountryEntry[];
  isLoading: boolean;
  liveFeedVisible?: boolean;
  drawerOpen?: boolean;
  leadersOpen?: boolean;
  onToggleLeaders?: () => void;
  onCloseLeaders?: () => void;
  onToggleLiveFeed?: () => void;
  youtubePlayerOpen?: boolean;
  onToggleYouTubePlayer?: () => void;
  radioActive?: boolean;
  onToggleRadio?: () => void;
  onSelectCountry: (country: CountryMetadata) => void;
  onSelectFastestGrowing: (iso3: string) => void;
  onExploreRandom: () => void;
}

export function ContinentalSummaryBar({
  summary,
  regionFocus,
  subregion,
  activeMetric,
  activeMetricLabel,
  topRanked,
  isLoading,
  liveFeedVisible = false,
  drawerOpen = false,
  leadersOpen: controlledLeadersOpen,
  onToggleLeaders,
  onCloseLeaders,
  onToggleLiveFeed,
  youtubePlayerOpen = false,
  onToggleYouTubePlayer,
  radioActive = false,
  onToggleRadio,
  onSelectCountry,
  onSelectFastestGrowing,
  onExploreRandom,
}: ContinentalSummaryBarProps) {
  const [internalLeadersOpen, setInternalLeadersOpen] = useState(false);
  const [tucked, setTucked] = useState(false);

  const leadersOpen =
    controlledLeadersOpen !== undefined ? controlledLeadersOpen : internalLeadersOpen;

  const handleToggleLeaders = () => {
    if (onToggleLeaders) {
      onToggleLeaders();
    } else {
      setInternalLeadersOpen((v) => !v);
    }
  };

  const handleCloseLeaders = () => {
    if (onCloseLeaders) {
      onCloseLeaders();
    } else {
      setInternalLeadersOpen(false);
    }
  };

  const scopeKey = `${regionFocus}:${subregion}`;

  const scopeLabel =
    regionFocus !== 'global' && subregion !== 'All'
      ? `${subregion} (${summary.countryCount})`
      : `${getRegionLabel(regionFocus)} (${summary.countryCount})`;

  const compactScope =
    regionFocus !== 'global' && subregion !== 'All'
      ? subregion
      : getRegionLabel(regionFocus);

  const topFive = topRanked.slice(0, 5);

  return (
    <motion.section
      variants={dockSlideUpVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      aria-label="Regional economic summary and discovery dock"
      className={`pointer-events-none fixed z-20 hidden ${
        drawerOpen
          ? 'left-4 right-[620px] xl:block'
          : 'inset-x-0 px-4 md:block'
      } ${
        liveFeedVisible
          ? 'bottom-[calc(3rem+env(safe-area-inset-bottom,0px))]'
          : 'bottom-4'
      }`}
    >
      <div
        className={`pointer-events-none mx-auto flex flex-col items-center gap-2 ${
          drawerOpen ? 'max-w-full' : 'max-w-6xl'
        }`}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {tucked ? (
            <motion.button
              key="dock-tucked"
              variants={dockSlideUpVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              type="button"
              data-testid="summary-dock-tucked"
              onClick={() => setTucked(false)}
              aria-expanded={false}
              title="Expand regional summary bar"
              className="pointer-events-auto glass-interactive flex items-center gap-2.5 rounded-full liquid-glass px-4 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/40"
            >
              <span className="font-display font-semibold">{compactScope}</span>
              {summary.totalGdp !== null && (
                <>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <AnimatedMetricValue
                    value={summary.totalGdp}
                    scopeKey={scopeKey}
                    format={formatCompactCurrency}
                    testId="summary-tucked-gdp"
                    className="font-mono font-semibold text-cyan-800 dark:text-cyan-300 tabular-nums"
                  />
                </>
              )}
              {summary.totalPopulation !== null && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline text-slate-400">·</span>
                  <AnimatedMetricValue
                    value={summary.totalPopulation}
                    scopeKey={scopeKey}
                    format={formatCompactNumber}
                    testId="summary-tucked-population"
                    className="hidden sm:inline font-mono text-slate-600 dark:text-slate-300 tabular-nums"
                  />
                </>
              )}
              <ChevronUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            </motion.button>
          ) : (
            <motion.div
              key="dock-expanded"
              variants={dockSlideUpVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              data-testid="summary-dock-expanded"
              className="pointer-events-auto flex w-full flex-col gap-2"
            >
              {/* Expandable Quick-Jump Top-5 Leaders Strip */}
              <AnimatePresence>
                {leadersOpen && topFive.length > 0 && (
                  <motion.div
                    variants={menuSlideUpVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    data-testid="dock-leaders-strip"
                    className="rounded-2xl liquid-glass modal-luminous-shell px-3.5 py-2.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Top 5 by {activeMetricLabel} · {scopeLabel}
                      </span>
                      <span className="hidden sm:inline">Click any nation to fly there</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                      {topFive.map((entry) => (
                        <button
                          key={entry.country.cca3}
                          type="button"
                          onClick={() => {
                            onSelectCountry(entry.country);
                            handleCloseLeaders();
                          }}
                          className="glass-interactive flex items-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] px-2.5 py-1.5 text-left hover:border-cyan-600/45 dark:hover:border-cyan-400/45 hover:bg-cyan-50/75 dark:hover:bg-cyan-500/12 min-w-0"
                        >
                          <span className="font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0 tabular-nums">
                            #{entry.rank}
                          </span>
                          <CountryFlag
                            svgUrl={entry.country.flagSvg}
                            pngUrl={entry.country.flagPng}
                            alt={entry.country.flagAlt}
                            iso2={entry.country.cca2}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11.5px] font-semibold text-slate-900 dark:text-slate-100">
                              {entry.country.name}
                            </div>
                            <div className="truncate font-mono text-[10px] text-slate-600 dark:text-slate-400 tabular-nums">
                              <AnimatedMetricValue
                                value={entry.value}
                                scopeKey={`${scopeKey}:${activeMetric}:${entry.country.cca3}`}
                                format={(v) => formatMetricValue(activeMetric, v)}
                                durationMs={560}
                                animateOnMount
                                testId={`summary-top5-metric-${entry.rank}`}
                              />
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Primary Floating Bottom Bar */}
              <div className="flex flex-col gap-2 rounded-2xl liquid-glass px-3.5 py-2 sm:px-4 sm:py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                {/* Mobile Scope + Quick Actions Header (gives phones full Top 5, Discover, TV & Tuck controls) */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-900/8 dark:border-white/8 pb-1.5 sm:hidden">
                  <span className="truncate font-display text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    {scopeLabel}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {topFive.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleLeaders}
                        aria-expanded={leadersOpen}
                        className={`glass-interactive flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${
                          leadersOpen
                            ? 'border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                            : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span>Top 5</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onExploreRandom}
                      aria-label="Discover random country"
                      className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/16 text-cyan-950 dark:text-cyan-100"
                    >
                      <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {onToggleYouTubePlayer && (
                      <button
                        type="button"
                        onClick={onToggleYouTubePlayer}
                        aria-pressed={youtubePlayerOpen}
                        aria-label={youtubePlayerOpen ? 'Hide YouTube news player' : 'Open YouTube news player'}
                        className={`glass-interactive flex h-7 w-7 items-center justify-center rounded-lg border ${
                          youtubePlayerOpen
                            ? 'border-rose-500/45 bg-rose-500/18 text-rose-800 dark:text-rose-200'
                            : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseLeaders();
                        setTucked(true);
                      }}
                      aria-label="Tuck regional summary bar"
                      className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Scope Label */}
                <div className={`hidden shrink-0 border-r border-slate-900/10 dark:border-white/10 pr-3.5 ${drawerOpen ? '2xl:block' : 'xl:block'}`}>
                  <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                    Active Scope
                  </div>
                  <div className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {scopeLabel}
                  </div>
                </div>

                {/* Live Metrics Row */}
                <div className={`grid flex-1 min-w-0 gap-3 ${drawerOpen ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-3 lg:gap-4'}`}>
                  <div className="min-w-0">
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                      Combined GDP
                    </div>
                    {isLoading && summary.totalGdp === null ? (
                      <div className="mt-1 h-5 w-20 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
                    ) : summary.totalGdp !== null ? (
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <AnimatedMetricValue
                          value={summary.totalGdp}
                          scopeKey={scopeKey}
                          format={formatCompactCurrency}
                          testId="summary-metric-gdp"
                          className="font-mono text-sm font-semibold text-slate-950 dark:text-white sm:text-base tabular-nums whitespace-nowrap"
                        />
                        {summary.gdpLatestYear && (
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                            {summary.gdpLatestYear}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {DATA_NA_LABEL}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 border-l border-slate-900/10 dark:border-white/10 pl-3 sm:pl-4">
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                      Total Population
                    </div>
                    {isLoading && summary.totalPopulation === null ? (
                      <div className="mt-1 h-5 w-20 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
                    ) : summary.totalPopulation !== null ? (
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <AnimatedMetricValue
                          value={summary.totalPopulation}
                          scopeKey={scopeKey}
                          format={formatCompactNumber}
                          testId="summary-metric-population"
                          className="font-mono text-sm font-semibold text-slate-950 dark:text-white sm:text-base tabular-nums whitespace-nowrap"
                        />
                        {summary.popLatestYear && (
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                            {summary.popLatestYear}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {DATA_NA_LABEL}
                      </div>
                    )}
                  </div>

                  <div className={`min-w-0 border-l border-slate-900/10 dark:border-white/10 pl-3 sm:pl-4 ${drawerOpen ? 'hidden' : 'hidden lg:block'}`}>
                    <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                      Fastest-Growing
                    </div>
                    {isLoading && !summary.fastestGrowing ? (
                      <div className="mt-1 h-5 w-24 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
                    ) : summary.fastestGrowing ? (
                      <button
                        type="button"
                        onClick={() => onSelectFastestGrowing(summary.fastestGrowing!.iso3)}
                        className="group mt-0.5 flex w-full items-baseline gap-1.5 text-left"
                      >
                        <span className="truncate font-display text-xs font-semibold text-emerald-700 dark:text-emerald-300 group-hover:text-emerald-900 dark:group-hover:text-emerald-200 sm:text-sm">
                          {summary.fastestGrowing.name}
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                          <TrendingUp className="hidden sm:inline h-3 w-3" aria-hidden="true" />
                          <AnimatedMetricValue
                            value={summary.fastestGrowing.value}
                            scopeKey={`${scopeKey}:${summary.fastestGrowing.iso3}`}
                            format={(v) => `${v >= 0 ? '+' : ''}${formatPercent(v, 1)}`}
                            testId="summary-metric-growth"
                            className="tabular-nums"
                          />
                        </span>
                      </button>
                    ) : (
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {DATA_NA_LABEL}
                      </div>
                    )}
                  </div>
                </div>

                {/* Discovery, Live Feed Toggle & Tuck Action */}
                <div className="hidden sm:flex items-center gap-1.5 border-l border-slate-900/10 dark:border-white/10 pl-3 shrink-0">
                  {topFive.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleLeaders}
                      aria-expanded={leadersOpen}
                      data-testid="toggle-top5-btn"
                      className={`glass-interactive flex h-8 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap ${
                        leadersOpen
                          ? 'border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                          : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>Top 5</span>
                      {leadersOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onExploreRandom}
                    title="Fly to a random country and open its profile (Press R)"
                    aria-label="Surprise me with a random country"
                    data-testid="explore-random-btn"
                    className="glass-interactive flex h-8 items-center gap-1.5 rounded-xl border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/16 px-2.5 text-xs font-medium text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 whitespace-nowrap"
                  >
                    <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className={drawerOpen ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Surprise Me</span>
                  </button>

                  {onToggleRadio && (
                    <button
                      type="button"
                      onClick={onToggleRadio}
                      aria-pressed={radioActive}
                      aria-label={
                        radioActive
                          ? 'Open live country radio stations'
                          : 'Listen to Top 10 live radio stations'
                      }
                      data-testid="dock-radio-btn"
                      title="Listen to Top 10 live radio broadcasts per country (Press B)"
                      className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        radioActive
                          ? 'border-cyan-500/45 bg-cyan-500/18 text-cyan-950 dark:text-cyan-100 glow-cyan'
                          : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 hover:bg-cyan-500/10'
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span className={drawerOpen ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Radio</span>
                    </button>
                  )}

                  {onToggleYouTubePlayer && (
                    <button
                      type="button"
                      onClick={onToggleYouTubePlayer}
                      aria-pressed={youtubePlayerOpen}
                      aria-label={
                        youtubePlayerOpen
                          ? 'Hide Explore TV player'
                          : 'Open Explore TV for tourism, culture, social and news videos'
                      }
                      data-testid="dock-youtube-btn"
                      title={
                        youtubePlayerOpen
                          ? 'Hide Explore TV mini player'
                          : 'Watch tourism, culture, leisure, social & news videos for this area'
                      }
                      className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        youtubePlayerOpen
                          ? 'border-rose-500/45 bg-rose-500/18 text-rose-800 dark:text-rose-200'
                          : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-rose-500/40 hover:bg-rose-500/10'
                      }`}
                    >
                      <Tv className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <span className={drawerOpen ? 'hidden 2xl:inline' : 'hidden xl:inline'}>Explore TV</span>
                    </button>
                  )}

                  {onToggleLiveFeed && (
                    <button
                      type="button"
                      onClick={onToggleLiveFeed}
                      aria-pressed={liveFeedVisible}
                      data-testid="toggle-live-feed-pill"
                      title={
                        liveFeedVisible
                          ? 'Hide country pulse feed'
                          : 'Show tourism, culture, social & news country pulse feed'
                      }
                      className={`glass-interactive flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                        liveFeedVisible
                          ? 'border-cyan-500/45 bg-cyan-500/18 text-cyan-700 dark:text-cyan-300 glow-cyan'
                          : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="tuck-summary-dock"
                    onClick={() => {
                      handleCloseLeaders();
                      setTucked(true);
                    }}
                    aria-label="Tuck regional summary bar"
                    title="Tuck bar away"
                    className="glass-interactive flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
