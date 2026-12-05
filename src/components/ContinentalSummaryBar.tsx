import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp, Shuffle, TrendingUp } from 'lucide-react';
import type {
  AfricaSubregion,
  ChoroplethMetricKey,
  CountryMetadata,
  RegionFocus,
  RegionalSummary,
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
import {
  CARD_HOVER,
  TACTILE_TAP,
  dockSlideUpVariants,
} from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';

interface ContinentalSummaryBarProps {
  summary: RegionalSummary;
  regionFocus: RegionFocus;
  subregion: AfricaSubregion;
  activeMetric: ChoroplethMetricKey;
  activeMetricLabel: string;
  topRanked: RankedCountryEntry[];
  isLoading: boolean;
  liveFeedVisible?: boolean;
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
  onSelectCountry,
  onSelectFastestGrowing,
  onExploreRandom,
}: ContinentalSummaryBarProps) {
  const [leadersOpen, setLeadersOpen] = useState(false);

  const scopeLabel =
    regionFocus === 'africa' && subregion !== 'All'
      ? `${subregion} (${summary.countryCount})`
      : `${getRegionLabel(regionFocus)} (${summary.countryCount})`;

  const topFive = topRanked.slice(0, 5);

  return (
    <motion.section
      aria-label="Continental economic summary and discovery dock"
      variants={dockSlideUpVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={`pointer-events-none fixed inset-x-0 z-20 px-3 sm:px-5 transition-[bottom] duration-200 ${
        liveFeedVisible ? 'bottom-12 sm:bottom-12' : 'bottom-3 sm:bottom-4'
      }`}
    >
      <div className="pointer-events-auto mx-auto flex max-w-5xl flex-col gap-2">
        {/* Expandable Quick-Jump Top-5 Leaders Strip */}
        <AnimatePresence>
          {leadersOpen && topFive.length > 0 && (
            <motion.div
              key="dock-leaders-strip"
              data-testid="dock-leaders-strip"
              variants={dockSlideUpVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="rounded-xl glass-panel modal-luminous-shell px-3.5 py-2.5"
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  Top 5 by {activeMetricLabel} · {scopeLabel}
                </span>
                <span className="hidden sm:inline">Click any nation to fly there</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                {topFive.map((entry) => (
                  <motion.button
                    key={entry.country.cca3}
                    type="button"
                    whileHover={CARD_HOVER}
                    whileTap={TACTILE_TAP}
                    onClick={() => {
                      onSelectCountry(entry.country);
                      setLeadersOpen(false);
                    }}
                    className="glass-interactive flex items-center gap-2 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] px-2.5 py-1.5 text-left hover:border-cyan-600/45 dark:hover:border-cyan-400/45 hover:bg-cyan-50/75 dark:hover:bg-cyan-500/12 min-w-0"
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
                        {formatMetricValue(activeMetric, entry.value)}
                      </div>
                    </div>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Floating Bottom Bar */}
        <div className="flex flex-col gap-2 rounded-xl glass-panel modal-luminous-shell px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
          {/* Scope Label */}
          <div className="hidden lg:block shrink-0 border-r border-slate-900/10 dark:border-white/10 pr-4">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Active Scope
            </div>
            <div className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {scopeLabel}
            </div>
          </div>

          {/* Live Metrics Row */}
          <div className="grid flex-1 grid-cols-3 gap-3 sm:gap-4">
            <div className="min-w-0">
              <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                Combined GDP
              </div>
              {isLoading && summary.totalGdp === null ? (
                <div className="mt-1 h-5 w-20 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
              ) : summary.totalGdp !== null ? (
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-sm font-semibold text-slate-950 dark:text-white sm:text-base tabular-nums whitespace-nowrap">
                    {formatCompactCurrency(summary.totalGdp)}
                  </span>
                  {summary.gdpLatestYear && (
                    <span className="hidden md:inline font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      WB/OECD · {summary.gdpLatestYear}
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
              <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                Total Population
              </div>
              {isLoading && summary.totalPopulation === null ? (
                <div className="mt-1 h-5 w-20 animate-pulse rounded bg-slate-900/10 dark:bg-white/10" />
              ) : summary.totalPopulation !== null ? (
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-sm font-semibold text-slate-950 dark:text-white sm:text-base tabular-nums whitespace-nowrap">
                    {formatCompactNumber(summary.totalPopulation)}
                  </span>
                  {summary.popLatestYear && (
                    <span className="hidden md:inline font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      UN Pop. · {summary.popLatestYear}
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
              <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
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
                    +{formatPercent(summary.fastestGrowing.value, 1)}
                  </span>
                </button>
              ) : (
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {DATA_NA_LABEL}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Discovery Controls */}
          <div className="hidden sm:flex items-center gap-1.5 border-l border-slate-900/10 dark:border-white/10 pl-4 shrink-0">
            {topFive.length > 0 && (
              <motion.button
                type="button"
                whileTap={TACTILE_TAP}
                onClick={() => setLeadersOpen((v) => !v)}
                aria-expanded={leadersOpen}
                data-testid="toggle-top5-btn"
                className={`glass-interactive flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  leadersOpen
                    ? 'border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100 glow-cyan'
                    : 'border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10'
                }`}
              >
                <span>Top 5</span>
                {leadersOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </motion.button>
            )}
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={onExploreRandom}
              title="Fly to a random country in scope (Press R)"
              data-testid="explore-random-btn"
              className="glass-interactive glow-cyan flex items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/16 px-2.5 py-1.5 text-xs font-medium text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 whitespace-nowrap"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Discover</span>
            </motion.button>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
