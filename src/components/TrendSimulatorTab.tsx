import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookmarkPlus,
  Download,
  GitBranch,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getRegionLabel } from '../data/continents';
import {
  METRIC_CARD_LAYOUT_TRANSITION,
  getTabMetricSlotIds,
} from '../utils/drawerMetricLayout';
import {
  IOS_SNAPPY_SPRING,
  chartCrossfadeReducedVariants,
  chartCrossfadeVariants,
  chartHeaderTextVariants,
} from '../utils/motionPresets';
import type {
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  RegionFocus,
  VisualTheme,
} from '../types/atlas';
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatSignedPercent,
} from '../utils/atlasMath';
import { AnimatedMetricValue } from './AnimatedMetricValue';
import {
  DEFAULT_SIMULATION_PARAMS,
  SIMULATION_PRESETS,
  buildSimulationExportCsv,
  extractCountrySimulationBaseline,
  magnitudeMultiplierToRateDelta,
  rateDeltaToMagnitudeMultiplier,
  runCountrySimulation,
  type SimulationHorizonYears,
  type SimulationInputMode,
  type SimulationOutcomeSummary,
  type SimulationParameters,
  type SimulationPresetId,
} from '../utils/scenarioSimulator';

interface TrendSimulatorTabProps {
  country: CountryMetadata;
  allCountries: CountryMetadata[];
  overview: CountryOverviewMetrics | undefined;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  indicators: CountryFullIndicators | null;
  indicatorsLoading: boolean;
  regionFocus: RegionFocus;
  expanded: boolean;
  visualTheme: VisualTheme;
}

type ChartMetricId =
  | 'gdp'
  | 'gdpPerCapita'
  | 'population'
  | 'aiAdoption'
  | 'unemployment'
  | 'digitalEnergy';

interface PinnedScenarioSnapshot {
  id: string;
  label: string;
  params: SimulationParameters;
}

const HORIZON_OPTIONS: SimulationHorizonYears[] = [5, 10, 15, 20];

const CHART_METRIC_TABS: Array<{
  id: ChartMetricId;
  label: string;
  unitLabel: string;
}> = [
  { id: 'gdp', label: 'GDP', unitLabel: 'Nominal USD ($B)' },
  { id: 'gdpPerCapita', label: 'GDP / Capita', unitLabel: 'USD per resident' },
  { id: 'population', label: 'Population', unitLabel: 'Millions' },
  { id: 'aiAdoption', label: 'AI Adoption', unitLabel: '% of population' },
  { id: 'unemployment', label: 'Unemployment', unitLabel: '% of labor force' },
  { id: 'digitalEnergy', label: 'Digital & Renewables', unitLabel: '% access / share' },
];

function formatDeltaSign(v: number, digits = 1, suffix = ''): string {
  const sign = v > 0 ? '+' : v < 0 ? '' : '';
  return `${sign}${v.toFixed(digits)}${suffix}`;
}

function formatCompactSignedCurrency(deltaUsd: number): string {
  if (!Number.isFinite(deltaUsd) || Math.abs(deltaUsd) < 1) return '$0';
  const sign = deltaUsd > 0 ? '+' : '-';
  return `${sign}${formatCompactCurrency(Math.abs(deltaUsd))}`;
}

function formatCompactSignedNumber(delta: number): string {
  if (!Number.isFinite(delta) || Math.abs(delta) < 1) return '0';
  const sign = delta > 0 ? '+' : '-';
  return `${sign}${formatCompactNumber(Math.abs(delta))}`;
}

export function TrendSimulatorTab({
  country,
  allCountries,
  overview,
  overviewByIso3,
  indicators,
  indicatorsLoading,
  regionFocus,
  expanded,
  visualTheme,
}: TrendSimulatorTabProps) {
  const prefersReducedMotion = useReducedMotion();
  const [horizonYears, setHorizonYears] = useState<SimulationHorizonYears>(10);
  const [inputMode, setInputMode] = useState<SimulationInputMode>('rate');
  const [activePreset, setActivePreset] = useState<SimulationPresetId>('ai-leapfrog');
  const [params, setParams] = useState<SimulationParameters>(
    () => SIMULATION_PRESETS.find((p) => p.id === 'ai-leapfrog')?.params ?? DEFAULT_SIMULATION_PARAMS
  );
  const [activeChartMetric, setActiveChartMetric] = useState<ChartMetricId>('gdp');
  const [chartSwitchDirection, setChartSwitchDirection] = useState<-1 | 0 | 1>(0);
  const [pinnedScenario, setPinnedScenario] = useState<PinnedScenarioSnapshot | null>(null);
  const [inspectedYearOffset, setInspectedYearOffset] = useState<number>(10);

  const handleSelectChartMetric = (nextMetric: ChartMetricId) => {
    const prevIdx = CHART_METRIC_TABS.findIndex((t) => t.id === activeChartMetric);
    const nextIdx = CHART_METRIC_TABS.findIndex((t) => t.id === nextMetric);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setChartSwitchDirection(nextIdx > prevIdx ? 1 : -1);
    } else {
      setChartSwitchDirection(0);
    }
    setActiveChartMetric(nextMetric);
  };

  const handleSelectHorizon = (nextYr: SimulationHorizonYears) => {
    if (nextYr !== horizonYears) {
      setChartSwitchDirection(nextYr > horizonYears ? 1 : -1);
    }
    setHorizonYears(nextYr);
  };

  // Keep inspected year offset synced when horizon shrinks/changes
  useEffect(() => {
    setInspectedYearOffset(horizonYears);
  }, [horizonYears]);

  // Clear pinned scenario when switching countries so comparisons stay apples-to-apples
  useEffect(() => {
    setPinnedScenario(null);
  }, [country.cca3]);

  const isLight = visualTheme === 'light';
  const gridStroke = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.1)';
  const axisTick = isLight ? '#475569' : '#94A3B8';
  const tooltipStyle = {
    backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
    border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(255,255,255,0.14)',
    borderRadius: '10px',
    fontSize: '12px',
    color: isLight ? '#0F172A' : '#F1F5F9',
  };

  const baseline = useMemo(
    () => extractCountrySimulationBaseline(country, overview, indicators),
    [country, overview, indicators]
  );

  const peerContext = useMemo(
    () => ({
      countries: allCountries,
      overviewByIso3,
      regionFocus,
      scopeLabel: getRegionLabel(regionFocus),
    }),
    [allCountries, overviewByIso3, regionFocus]
  );

  const outcome = useMemo<SimulationOutcomeSummary>(
    () => runCountrySimulation(baseline, params, horizonYears, peerContext),
    [baseline, params, horizonYears, peerContext]
  );

  const pinnedOutcome = useMemo<SimulationOutcomeSummary | null>(() => {
    if (!pinnedScenario) return null;
    return runCountrySimulation(baseline, pinnedScenario.params, horizonYears, peerContext);
  }, [baseline, pinnedScenario, horizonYears, peerContext]);

  const currentScenarioName = useMemo(() => {
    if (activePreset === 'custom') return 'Custom Scenario';
    return SIMULATION_PRESETS.find((p) => p.id === activePreset)?.shortLabel ?? 'Scenario';
  }, [activePreset]);

  const applyPreset = (presetId: Exclude<SimulationPresetId, 'custom'>) => {
    const found = SIMULATION_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePreset(presetId);
    setParams({ ...found.params });
  };

  const updateParam = <K extends keyof SimulationParameters>(
    key: K,
    value: SimulationParameters[K]
  ) => {
    setActivePreset('custom');
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const handlePinScenario = () => {
    setPinnedScenario({
      id: `${Date.now()}`,
      label: currentScenarioName === 'Status Quo' ? 'Saved Baseline' : `Saved: ${currentScenarioName}`,
      params: { ...params },
    });
  };

  const handleExportCsv = () => {
    const csv = buildSimulationExportCsv(baseline, outcome, currentScenarioName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lefatshe_world_${country.cca3.toLowerCase()}_${horizonYears}y_simulation.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Build unified chart dataset stitching World Bank Historical Actuals -> Status Quo vs Simulated (+ Pinned)
  const chartData = useMemo(() => {
    const rows: Array<{
      year: number;
      historical: number | null;
      statusQuo: number | null;
      simulated: number | null;
      pinned: number | null;
      secondarySim?: number | null;
      secondaryBase?: number | null;
    }> = [];

    // 1. Historical actuals (World Bank)
    for (const h of baseline.historicalSeries) {
      let val: number | null = null;
      if (activeChartMetric === 'gdp' && h.gdpUsd !== null) {
        val = Number((h.gdpUsd / 1e9).toFixed(2));
      } else if (activeChartMetric === 'gdpPerCapita' && h.gdpPerCapitaUsd !== null) {
        val = Math.round(h.gdpPerCapitaUsd);
      } else if (activeChartMetric === 'population' && h.population !== null) {
        val = Number((h.population / 1e6).toFixed(2));
      } else if (activeChartMetric === 'unemployment' && h.unemploymentPct !== null) {
        val = Number(h.unemploymentPct.toFixed(1));
      } else if (activeChartMetric === 'digitalEnergy' && h.internetPct !== null) {
        val = Number(h.internetPct.toFixed(1));
      }
      if (val !== null) {
        rows.push({
          year: h.year,
          historical: val,
          statusQuo: null,
          simulated: null,
          pinned: null,
          secondaryBase:
            activeChartMetric === 'digitalEnergy' && h.renewablePct !== null
              ? Number(h.renewablePct.toFixed(1))
              : null,
          secondarySim: null,
        });
      }
    }

    // 2. Projection horizon (Year 0 anchors directly to historical end point)
    for (let i = 0; i < outcome.series.length; i++) {
      const pt = outcome.series[i];
      const pinPt = pinnedOutcome?.series[i] ?? null;

      const pickVal = (
        src: typeof pt,
        isBaseline: boolean
      ): { primary: number; secondary?: number } => {
        switch (activeChartMetric) {
          case 'gdp':
            return {
              primary: Number(((isBaseline ? src.baselineGdpUsd : src.simGdpUsd) / 1e9).toFixed(2)),
            };
          case 'gdpPerCapita':
            return {
              primary: isBaseline ? src.baselineGdpPerCapitaUsd : src.simGdpPerCapitaUsd,
            };
          case 'population':
            return {
              primary: Number(
                ((isBaseline ? src.baselinePopulation : src.simPopulation) / 1e6).toFixed(2)
              ),
            };
          case 'aiAdoption':
            return {
              primary: isBaseline ? src.baselineAiAdoptionPct : src.simAiAdoptionPct,
              secondary: isBaseline ? undefined : src.simAiEnterprisePct,
            };
          case 'unemployment':
            return {
              primary: isBaseline ? src.baselineUnemploymentPct : src.simUnemploymentPct,
            };
          case 'digitalEnergy':
            return {
              primary: isBaseline ? src.baselineInternetPct : src.simInternetPct,
              secondary: isBaseline ? src.baselineRenewablePct : src.simRenewablePct,
            };
        }
      };

      const baseVal = pickVal(pt, true);
      const simVal = pickVal(pt, false);
      const pinVal = pinPt ? pickVal(pinPt, false).primary : null;

      rows.push({
        year: pt.year,
        historical: i === 0 ? baseVal.primary : null,
        statusQuo: baseVal.primary,
        simulated: simVal.primary,
        pinned: pinVal,
        secondaryBase: baseVal.secondary ?? null,
        secondarySim: simVal.secondary ?? null,
      });
    }

    return rows;
  }, [baseline.historicalSeries, outcome.series, pinnedOutcome, activeChartMetric]);

  const activeMetricDef =
    CHART_METRIC_TABS.find((t) => t.id === activeChartMetric) ?? CHART_METRIC_TABS[0];

  const formatChartVal = (v: number): string => {
    if (!Number.isFinite(v)) return '—';
    switch (activeChartMetric) {
      case 'gdp':
        return v >= 1000 ? `$${(v / 1000).toFixed(2)}T` : `$${v.toFixed(1)}B`;
      case 'gdpPerCapita':
        return `$${Math.round(v).toLocaleString('en-US')}`;
      case 'population':
        return `${v.toFixed(1)}M`;
      case 'aiAdoption':
      case 'unemployment':
      case 'digitalEnergy':
        return `${v.toFixed(1)}%`;
    }
  };

  // Magnitude mode computed values for live sliders
  const gdpMagVal = rateDeltaToMagnitudeMultiplier(
    baseline.gdpGrowthRatePct,
    params.gdpGrowthDeltaPct,
    horizonYears
  );
  const popMagVal = rateDeltaToMagnitudeMultiplier(
    baseline.populationGrowthRatePct,
    params.popGrowthDeltaPct,
    horizonYears
  );
  const aiMagVal = Number(
    (outcome.simulatedTerminal.simAiAdoptionPct / Math.max(1, baseline.aiAdoptionPct)).toFixed(2)
  );
  const mfgTerminalDelta = Number((params.manufacturingDeltaPtsPerYr * horizonYears * 0.55).toFixed(1));
  const infraTerminalDelta = Number((params.cleanInfraDeltaPtsPerYr * horizonYears * 0.65).toFixed(1));

  // Milestone table checkpoints (Base Year, +5Y, +10Y, +15Y, +20Y within horizon)
  const milestoneRows = useMemo(() => {
    const offsets = [0, 5, 10, 15, 20].filter((o) => o <= horizonYears);
    if (!offsets.includes(horizonYears)) offsets.push(horizonYears);
    return offsets
      .map((o) => outcome.series[o])
      .filter((pt): pt is NonNullable<typeof pt> => Boolean(pt));
  }, [outcome.series, horizonYears]);

  const inspectedPoint =
    outcome.series[Math.min(inspectedYearOffset, outcome.series.length - 1)] ??
    outcome.simulatedTerminal;

  // Multi-dimensional Status Quo vs Simulated structural bars at Target Year
  const structuralDimensions = useMemo(() => {
    const end = outcome.simulatedTerminal;
    return [
      {
        label: 'AI Population Adoption',
        basePct: end.baselineAiAdoptionPct,
        simPct: end.simAiAdoptionPct,
        barColor: 'bg-violet-500',
      },
      {
        label: 'Internet & Broadband Access',
        basePct: end.baselineInternetPct,
        simPct: end.simInternetPct,
        barColor: 'bg-cyan-500',
      },
      {
        label: 'Renewable Energy Share',
        basePct: end.baselineRenewablePct,
        simPct: end.simRenewablePct,
        barColor: 'bg-emerald-500',
      },
      {
        label: 'Urbanization Rate',
        basePct: end.baselineUrbanPct,
        simPct: end.simUrbanPct,
        barColor: 'bg-sky-500',
      },
      {
        label: 'Employment Rate (100 - Unemp.)',
        basePct: Number((100 - end.baselineUnemploymentPct).toFixed(1)),
        simPct: Number((100 - end.simUnemploymentPct).toFixed(1)),
        barColor: 'bg-amber-500',
      },
    ];
  }, [outcome.simulatedTerminal]);

  if (indicatorsLoading && !indicators && !overview?.gdp) {
    return (
      <div className="space-y-4 animate-pulse" aria-busy="true" data-testid="trend-simulator-tab">
        <div className="h-20 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.04]" />
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.04]" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.04]" />
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="trend-simulator-tab">
      {/* 1. HEADER & HORIZON / INPUT-MODE TOOLBAR */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              {horizonYears}-Year Trajectory &amp; Scenario Simulator
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Anchored to World Bank {baseline.baseYear} · Oxford Insights AI Readiness · {baseline.incomeTier}
              {indicatorsLoading && !indicators ? ' · Syncing 10Y history…' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handlePinScenario}
              data-testid="sim-pin-btn"
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] whitespace-nowrap shrink-0"
              title="Pin current scenario to compare against another"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Pin Scenario</span>
            </button>
            <button
              type="button"
              onClick={() => applyPreset('status-quo')}
              data-testid="sim-reset-btn"
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] whitespace-nowrap shrink-0"
              title="Reset all sliders to Status Quo baseline"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              data-testid="sim-export-csv-btn"
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Horizon + Mode Segmented Controls */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 pt-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Horizon
            </span>
            <div
              role="group"
              aria-label="Select projection horizon"
              className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-slate-950/60 p-0.5"
            >
              {HORIZON_OPTIONS.map((yr) => {
                const active = horizonYears === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    aria-pressed={active}
                    data-testid={`sim-horizon-${yr}`}
                    onClick={() => handleSelectHorizon(yr)}
                    className={`relative rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`sim-horizon-pill-${country.cca3}`}
                        transition={IOS_SNAPPY_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md bg-cyan-600 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{yr}Y</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Slider Mode
            </span>
            <div
              role="group"
              aria-label="Select percentage or magnitude adjustment mode"
              className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-100/80 dark:bg-slate-950/60 p-0.5"
            >
              <button
                type="button"
                aria-pressed={inputMode === 'rate'}
                data-testid="sim-mode-rate"
                onClick={() => setInputMode('rate')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'rate'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                % Rate / Yr
              </button>
              <button
                type="button"
                aria-pressed={inputMode === 'magnitude'}
                data-testid="sim-mode-magnitude"
                onClick={() => setInputMode('magnitude')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'magnitude'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Magnitude (× / Δ)
              </button>
            </div>
          </div>
        </div>

        {/* One-Click Scenario Presets */}
        <div className="mt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300 shrink-0">
              Scenario Presets
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {activePreset === 'custom'
                ? 'Custom parameters active'
                : SIMULATION_PRESETS.find((p) => p.id === activePreset)?.description}
            </span>
          </div>
          <div
            role="group"
            aria-label="Select scenario preset"
            className="mt-2 flex flex-wrap gap-1.5"
          >
            {SIMULATION_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`sim-preset-${preset.id}`}
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-cyan-600/50 dark:border-cyan-400/50 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-50'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:border-slate-900/20 dark:hover:border-white/20 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {pinnedScenario && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-1.5 truncate">
              <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Comparing against pinned snapshot: <strong>{pinnedScenario.label}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPinnedScenario(null)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white shrink-0"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Clear
            </button>
          </div>
        )}
      </section>

      {/* 2. TARGET-YEAR OUTCOME SUMMARY STRIP (4 HIGH-SIGNAL KPIs + MILESTONES) */}
      <section aria-label="Projected target year outcomes" className="space-y-3">
        {(() => {
          const simSlots = getTabMetricSlotIds('simulator');
          return (
        <motion.div
          layout
          transition={METRIC_CARD_LAYOUT_TRANSITION}
          data-testid="simulator-metric-grid"
          className={`grid gap-2.5 ${expanded ? 'grid-cols-4' : 'grid-cols-2'}`}
        >
          <motion.div
            layout
            layoutId={simSlots[0]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl glass-panel-subtle p-3.5"
          >
            <motion.div layout="position" className="text-[11px] text-slate-600 dark:text-slate-400">
              Projected GDP ({outcome.targetYear})
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              <AnimatedMetricValue
                value={outcome.simulatedTerminal.simGdpUsd}
                scopeKey={`${country.cca3}:${horizonYears}:gdp`}
                format={formatCompactCurrency}
                durationMs={540}
                animateOnMount
                testId="sim-outcome-gdp"
              />
            </motion.div>
            <motion.div layout="position" className="mt-1 text-[11px] font-mono tabular-nums">
              <span
                className={
                  outcome.gdpDeltaUsd > 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : outcome.gdpDeltaUsd < 0
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-500 dark:text-slate-400'
                }
              >
                {outcome.gdpDeltaUsd === 0
                  ? 'Matches Status Quo'
                  : `${formatCompactSignedCurrency(outcome.gdpDeltaUsd)} (${formatSignedPercent(outcome.gdpDeltaPct, 1)})`}
              </span>
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {outcome.gdpMagnitudeVsToday.toFixed(2)}× today · SQ {formatCompactCurrency(outcome.baselineTerminal.baselineGdpUsd)}
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={simSlots[2]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl glass-panel-subtle p-3.5"
          >
            <motion.div layout="position" className="text-[11px] text-slate-600 dark:text-slate-400">
              GDP per Capita ({outcome.targetYear})
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              <AnimatedMetricValue
                value={outcome.simulatedTerminal.simGdpPerCapitaUsd}
                scopeKey={`${country.cca3}:${horizonYears}:gdpPerCapita`}
                format={(v) => `$${Math.round(v).toLocaleString('en-US')}`}
                durationMs={540}
                animateOnMount
                testId="sim-outcome-gdp-pc"
              />
            </motion.div>
            <motion.div layout="position" className="mt-1 text-[11px] font-mono tabular-nums">
              <span
                className={
                  outcome.gdpPerCapitaDeltaUsd > 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : outcome.gdpPerCapitaDeltaUsd < 0
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-500 dark:text-slate-400'
                }
              >
                {outcome.gdpPerCapitaDeltaUsd === 0
                  ? 'Matches Status Quo'
                  : `${outcome.gdpPerCapitaDeltaUsd > 0 ? '+' : '-'}$${Math.abs(outcome.gdpPerCapitaDeltaUsd).toLocaleString('en-US')} (${formatSignedPercent(outcome.gdpPerCapitaDeltaPct, 1)})`}
              </span>
            </motion.div>
            <motion.div layout="position" className="mt-0.5 truncate text-[10.5px] text-slate-500 dark:text-slate-400">
              {outcome.incomeTierEnd}
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={simSlots[1]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl glass-panel-subtle p-3.5"
          >
            <motion.div layout="position" className="text-[11px] text-slate-600 dark:text-slate-400">
              Population ({outcome.targetYear})
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              <AnimatedMetricValue
                value={outcome.simulatedTerminal.simPopulation}
                scopeKey={`${country.cca3}:${horizonYears}:pop`}
                format={formatCompactNumber}
                durationMs={540}
                animateOnMount
                testId="sim-outcome-population"
              />
            </motion.div>
            <motion.div layout="position" className="mt-1 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {outcome.populationDelta === 0
                ? 'Matches Status Quo'
                : `${formatCompactSignedNumber(outcome.populationDelta)} (${formatSignedPercent(outcome.populationDeltaPct, 1)})`}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {outcome.populationMagnitudeVsToday.toFixed(2)}× today · Labor {formatCompactNumber(outcome.simulatedTerminal.simLaborForce)}
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={simSlots[3]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl glass-panel-subtle p-3.5"
          >
            <motion.div layout="position" className="text-[11px] text-slate-600 dark:text-slate-400">
              AI Adoption ({outcome.targetYear})
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              <AnimatedMetricValue
                value={outcome.simulatedTerminal.simAiAdoptionPct}
                scopeKey={`${country.cca3}:${horizonYears}:ai`}
                format={(v) => formatPercent(v, 1)}
                durationMs={540}
                animateOnMount
                testId="sim-outcome-ai"
              />
            </motion.div>
            <motion.div layout="position" className="mt-1 text-[11px] font-mono tabular-nums">
              <span
                className={
                  outcome.aiAdoptionDeltaPts > 0
                    ? 'text-violet-700 dark:text-violet-300'
                    : outcome.aiAdoptionDeltaPts < 0
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-500 dark:text-slate-400'
                }
              >
                {outcome.aiAdoptionDeltaPts === 0
                  ? 'Matches Status Quo'
                  : `${formatDeltaSign(outcome.aiAdoptionDeltaPts, 1, ' pts vs SQ')}`}
              </span>
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {outcome.aiMagnitudeVsToday.toFixed(2)}× today · Enterprise {outcome.simulatedTerminal.simAiEnterprisePct.toFixed(0)}%
            </motion.div>
          </motion.div>
        </motion.div>
          );
        })()}

        {/* Quiet Milestone & Rank-Shift Callout Line */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.025] px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
          {outcome.rankProjection && outcome.rankProjection.simulatedTerminalGdpRank !== null && (
            <span className="font-mono tabular-nums">
              {outcome.rankProjection.scopeLabel} GDP Rank:{' '}
              <strong className="text-slate-950 dark:text-white">
                #{outcome.rankProjection.currentGdpRank} → #{outcome.rankProjection.simulatedTerminalGdpRank}
              </strong>
              {outcome.rankProjection.rankDeltaVsBaseline !== null &&
                outcome.rankProjection.rankDeltaVsBaseline !== 0 && (
                  <span
                    className={`ml-1 ${
                      outcome.rankProjection.rankDeltaVsBaseline > 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    ({outcome.rankProjection.rankDeltaVsBaseline > 0 ? '+' : ''}
                    {outcome.rankProjection.rankDeltaVsBaseline} vs SQ)
                  </span>
                )}
            </span>
          )}
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-mono tabular-nums">
            GDP 2× Milestone:{' '}
            <strong className="text-slate-950 dark:text-white">
              {outcome.gdpDoublingYear ?? `Beyond ${outcome.targetYear}`}
            </strong>
          </span>
          {outcome.incomeTierUpgradeYear && (
            <>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                Reaches {outcome.incomeTierEnd} in {outcome.incomeTierUpgradeYear}
              </span>
            </>
          )}
          {params.coupledFeedback && outcome.cumulativeAiGdpBonusUsd > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="font-mono tabular-nums text-violet-700 dark:text-violet-300">
                AI Productivity Dividend: +{formatCompactCurrency(outcome.cumulativeAiGdpBonusUsd)}
              </span>
            </>
          )}
        </div>
      </section>

      {/* 3. MULTI-TRACK HISTORICAL + STATUS QUO VS SIMULATED CHART */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <h4 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Historical Trend vs. {horizonYears}-Year Projection
            </h4>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={activeMetricDef.id}
              variants={prefersReducedMotion ? chartCrossfadeReducedVariants : chartHeaderTextVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="text-[11px] text-slate-500 dark:text-slate-400"
            >
              {activeMetricDef.unitLabel}
            </motion.span>
          </AnimatePresence>
        </div>

        {/* Chart Metric Selector Tabs with Spring-Gliding Active Pill */}
        <div
          role="tablist"
          aria-label="Select projected variable to chart"
          className="mt-3 flex items-center gap-1 overflow-x-auto pb-1 atlas-scroll"
        >
          {CHART_METRIC_TABS.map((tab) => {
            const active = activeChartMetric === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`sim-chart-metric-${tab.id}`}
                onClick={() => handleSelectChartMetric(tab.id)}
                className={`relative rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-cyan-950 dark:text-cyan-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.05] hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`sim-chart-metric-pill-${country.cca3}`}
                    transition={IOS_SNAPPY_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-cyan-600/15 dark:bg-cyan-500/20 border border-cyan-600/35 dark:border-cyan-400/35"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div
          className="relative mt-3 h-64 w-full overflow-hidden"
          data-testid="sim-main-chart"
        >
          <AnimatePresence initial={false} mode="sync" custom={chartSwitchDirection}>
            <motion.div
              key={`${country.cca3}-${activeChartMetric}-${horizonYears}`}
              custom={chartSwitchDirection}
              variants={
                prefersReducedMotion ? chartCrossfadeReducedVariants : chartCrossfadeVariants
              }
              initial="initial"
              animate="animate"
              exit="exit"
              data-testid="sim-chart-crossfade-layer"
              className="absolute inset-0 h-full w-full will-change-[opacity,transform,filter]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient
                      id={`simScenarioFill-${country.cca3}-${activeChartMetric}-${horizonYears}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.02} />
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
                    tickFormatter={(v) => formatChartVal(Number(v))}
                    width={60}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: unknown, name: unknown) => [
                      formatChartVal(Number(value)),
                      String(name),
                    ]}
                  />
                  <ReferenceLine
                    x={baseline.baseYear}
                    stroke={isLight ? 'rgba(15,23,42,0.28)' : 'rgba(226,232,240,0.28)'}
                    strokeDasharray="3 3"
                    label={{
                      value: `${baseline.baseYear} Actual`,
                      position: 'insideTopRight',
                      fill: axisTick,
                      fontSize: 10,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="historical"
                    name="Historical (World Bank)"
                    stroke={isLight ? '#475569' : '#94A3B8'}
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="statusQuo"
                    name="Status Quo (Unchanged)"
                    stroke={isLight ? '#64748B' : '#CBD5E1'}
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="simulated"
                    name={
                      activeChartMetric === 'digitalEnergy'
                        ? `${currentScenarioName} (Internet %)`
                        : `${currentScenarioName}`
                    }
                    stroke="#06B6D4"
                    strokeWidth={2.5}
                    fill={`url(#simScenarioFill-${country.cca3}-${activeChartMetric}-${horizonYears})`}
                    connectNulls
                    isAnimationActive={false}
                  />
                  {activeChartMetric === 'digitalEnergy' && (
                    <Line
                      type="monotone"
                      dataKey="secondarySim"
                      name={`${currentScenarioName} (Renewables %)`}
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                  {activeChartMetric === 'aiAdoption' && (
                    <Line
                      type="monotone"
                      dataKey="secondarySim"
                      name={`${currentScenarioName} (Enterprise AI %)`}
                      stroke="#8B5CF6"
                      strokeWidth={1.8}
                      strokeDasharray="3 2"
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                  {pinnedOutcome && (
                    <Line
                      type="monotone"
                      dataKey="pinned"
                      name={pinnedScenario?.label ?? 'Pinned Scenario'}
                      stroke="#F59E0B"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Clean Legend */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-slate-500" />
            Historical Actuals
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 border-t-2 border-dashed border-slate-400" />
            Status Quo Baseline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-cyan-500" />
            {currentScenarioName}
          </span>
          {pinnedOutcome && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3.5 border-t-2 border-dashed border-amber-500" />
              {pinnedScenario?.label}
            </span>
          )}
        </div>

        {/* Interactive Year Scrubber */}
        <div className="mt-3.5 border-t border-slate-900/10 dark:border-white/10 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label
              htmlFor="sim-year-scrubber"
              className="font-medium text-slate-700 dark:text-slate-300"
            >
              Inspect Year:{' '}
              <span className="font-mono font-semibold text-cyan-800 dark:text-cyan-200 tabular-nums">
                {inspectedPoint.year} (+{inspectedPoint.yearOffset}y)
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
              <span>GDP {formatCompactCurrency(inspectedPoint.simGdpUsd)}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Pop {formatCompactNumber(inspectedPoint.simPopulation)}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>AI {inspectedPoint.simAiAdoptionPct.toFixed(1)}%</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Unemp {inspectedPoint.simUnemploymentPct.toFixed(1)}%</span>
            </div>
          </div>
          <input
            id="sim-year-scrubber"
            type="range"
            min={0}
            max={horizonYears}
            step={1}
            value={Math.min(inspectedYearOffset, horizonYears)}
            onChange={(e) => setInspectedYearOffset(Number(e.target.value))}
            className="mt-2 h-1.5 w-full cursor-pointer accent-cyan-500"
          />
        </div>
      </section>

      {/* 4. INTERACTIVE SLIDER CONTROLS (% RATE OR MAGNITUDE MODE) */}
      <section className="rounded-xl glass-panel-subtle p-4" aria-label="Simulation parameter sliders">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <h4 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Scenario Levers ({inputMode === 'rate' ? 'Annual % Rate Delta' : `${horizonYears}-Year Magnitude Scale`})
            </h4>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={params.coupledFeedback}
              onChange={(e) => updateParam('coupledFeedback', e.target.checked)}
              data-testid="sim-coupled-toggle"
              className="h-3.5 w-3.5 rounded accent-cyan-600"
            />
            <span>Coupled Feedback (AI → GDP → Jobs)</span>
          </label>
        </div>

        <div className={`mt-4 grid gap-4 ${expanded ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {/* Lever 1: GDP Growth / Magnitude */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="slider-gdp" className="font-medium text-slate-800 dark:text-slate-200">
                GDP Performance
              </label>
              <span className="font-mono font-semibold text-cyan-800 dark:text-cyan-200 tabular-nums">
                {inputMode === 'rate'
                  ? `${(baseline.gdpGrowthRatePct + params.gdpGrowthDeltaPct).toFixed(1)}%/yr (${formatDeltaSign(params.gdpGrowthDeltaPct, 1, ' pts')})`
                  : `${gdpMagVal.toFixed(2)}× (${formatCompactCurrency(outcome.simulatedTerminal.simGdpUsd)})`}
              </span>
            </div>
            {inputMode === 'rate' ? (
              <input
                id="slider-gdp"
                data-testid="sim-slider-gdp"
                type="range"
                min={-4.5}
                max={6.5}
                step={0.1}
                value={params.gdpGrowthDeltaPct}
                onChange={(e) => updateParam('gdpGrowthDeltaPct', Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-cyan-500"
              />
            ) : (
              <input
                id="slider-gdp"
                data-testid="sim-slider-gdp"
                type="range"
                min={0.6}
                max={horizonYears >= 15 ? 4.5 : 3.0}
                step={0.05}
                value={Math.min(horizonYears >= 15 ? 4.5 : 3.0, Math.max(0.6, gdpMagVal))}
                onChange={(e) =>
                  updateParam(
                    'gdpGrowthDeltaPct',
                    magnitudeMultiplierToRateDelta(
                      baseline.gdpGrowthRatePct,
                      Number(e.target.value),
                      horizonYears,
                      -4.5,
                      6.5
                    )
                  )
                }
                className="h-1.5 w-full cursor-pointer accent-cyan-500"
              />
            )}
            <div className="flex justify-between text-[10.5px] font-mono text-slate-500 tabular-nums">
              <span>Status Quo: {baseline.gdpGrowthRatePct.toFixed(1)}%/yr</span>
              <span>Eff. Growth: {outcome.simulatedTerminal.effectiveGdpGrowthPct.toFixed(1)}%/yr</span>
            </div>
          </div>

          {/* Lever 2: Population Growth / Scale */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="slider-pop" className="font-medium text-slate-800 dark:text-slate-200">
                Population Trajectory
              </label>
              <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-200 tabular-nums">
                {inputMode === 'rate'
                  ? `${(baseline.populationGrowthRatePct + params.popGrowthDeltaPct).toFixed(2)}%/yr (${formatDeltaSign(params.popGrowthDeltaPct, 2)})`
                  : `${popMagVal.toFixed(2)}× (${formatCompactNumber(outcome.simulatedTerminal.simPopulation)})`}
              </span>
            </div>
            {inputMode === 'rate' ? (
              <input
                id="slider-pop"
                data-testid="sim-slider-pop"
                type="range"
                min={-1.5}
                max={2.0}
                step={0.05}
                value={params.popGrowthDeltaPct}
                onChange={(e) => updateParam('popGrowthDeltaPct', Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-emerald-500"
              />
            ) : (
              <input
                id="slider-pop"
                data-testid="sim-slider-pop"
                type="range"
                min={0.8}
                max={horizonYears >= 15 ? 2.1 : 1.6}
                step={0.02}
                value={Math.min(horizonYears >= 15 ? 2.1 : 1.6, Math.max(0.8, popMagVal))}
                onChange={(e) =>
                  updateParam(
                    'popGrowthDeltaPct',
                    magnitudeMultiplierToRateDelta(
                      baseline.populationGrowthRatePct,
                      Number(e.target.value),
                      horizonYears,
                      -1.5,
                      2.0
                    )
                  )
                }
                className="h-1.5 w-full cursor-pointer accent-emerald-500"
              />
            )}
            <div className="flex justify-between text-[10.5px] font-mono text-slate-500 tabular-nums">
              <span>Status Quo: {baseline.populationGrowthRatePct.toFixed(2)}%/yr</span>
              <span>Today: {formatCompactNumber(baseline.population)}</span>
            </div>
          </div>

          {/* Lever 3: AI Adoption & Tech Acceleration */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="slider-ai" className="font-medium text-slate-800 dark:text-slate-200">
                AI Adoption Acceleration
              </label>
              <span className="font-mono font-semibold text-violet-800 dark:text-violet-200 tabular-nums">
                {inputMode === 'rate'
                  ? `${formatDeltaSign(params.aiAccelDeltaPtsPerYr, 1, ' pts/yr')}`
                  : `${aiMagVal.toFixed(2)}× (${outcome.simulatedTerminal.simAiAdoptionPct.toFixed(1)}%)`}
              </span>
            </div>
            {inputMode === 'rate' ? (
              <input
                id="slider-ai"
                data-testid="sim-slider-ai"
                type="range"
                min={-2.5}
                max={8.0}
                step={0.2}
                value={params.aiAccelDeltaPtsPerYr}
                onChange={(e) => updateParam('aiAccelDeltaPtsPerYr', Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-violet-500"
              />
            ) : (
              <input
                id="slider-ai"
                data-testid="sim-slider-ai"
                type="range"
                min={0.6}
                max={5.0}
                step={0.1}
                value={Math.min(5.0, Math.max(0.6, aiMagVal))}
                onChange={(e) => {
                  const targetMult = Number(e.target.value);
                  const targetPct = Math.min(92, baseline.aiAdoptionPct * targetMult);
                  const requiredGainPerYr = (targetPct - baseline.aiAdoptionPct) / horizonYears;
                  const delta = Math.max(
                    -2.5,
                    Math.min(8.0, Number((requiredGainPerYr - baseline.aiAnnualGrowthPts).toFixed(1)))
                  );
                  updateParam('aiAccelDeltaPtsPerYr', delta);
                }}
                className="h-1.5 w-full cursor-pointer accent-violet-500"
              />
            )}
            <div className="flex justify-between text-[10.5px] font-mono text-slate-500 tabular-nums">
              <span>Today: {baseline.aiAdoptionPct.toFixed(1)}% pop</span>
              <span>AI GDP Lift: {formatDeltaSign(outcome.simulatedTerminal.aiProductivityLiftPct, 2, '%/yr')}</span>
            </div>
          </div>

          {/* Lever 4: Manufacturing & Industrial Expansion */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="slider-mfg" className="font-medium text-slate-800 dark:text-slate-200">
                Manufacturing &amp; Industry
              </label>
              <span className="font-mono font-semibold text-sky-800 dark:text-sky-200 tabular-nums">
                {inputMode === 'rate'
                  ? `${formatDeltaSign(params.manufacturingDeltaPtsPerYr, 2, ' pts/yr')}`
                  : `${formatDeltaSign(mfgTerminalDelta, 1, ' pts GDP share')}`}
              </span>
            </div>
            <input
              id="slider-mfg"
              data-testid="sim-slider-mfg"
              type="range"
              min={-0.8}
              max={1.6}
              step={0.05}
              value={params.manufacturingDeltaPtsPerYr}
              onChange={(e) => updateParam('manufacturingDeltaPtsPerYr', Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-sky-500"
            />
            <div className="flex justify-between text-[10.5px] font-mono text-slate-500 tabular-nums">
              <span>Today: {baseline.manufacturingGdpPct.toFixed(1)}% GDP</span>
              <span>{outcome.targetYear}: {outcome.simulatedTerminal.simManufacturingPct.toFixed(1)}% GDP</span>
            </div>
          </div>

          {/* Lever 5: Clean Energy & Digital Infrastructure */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="slider-infra" className="font-medium text-slate-800 dark:text-slate-200">
                Clean Energy &amp; Broadband
              </label>
              <span className="font-mono font-semibold text-teal-800 dark:text-teal-200 tabular-nums">
                {inputMode === 'rate'
                  ? `${formatDeltaSign(params.cleanInfraDeltaPtsPerYr, 1, ' pts/yr')}`
                  : `${formatDeltaSign(infraTerminalDelta, 1, ' pts rollout')}`}
              </span>
            </div>
            <input
              id="slider-infra"
              data-testid="sim-slider-infra"
              type="range"
              min={-1.8}
              max={4.2}
              step={0.1}
              value={params.cleanInfraDeltaPtsPerYr}
              onChange={(e) => updateParam('cleanInfraDeltaPtsPerYr', Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-teal-500"
            />
            <div className="flex justify-between text-[10.5px] font-mono text-slate-500 tabular-nums">
              <span>Internet: {outcome.simulatedTerminal.simInternetPct.toFixed(0)}%</span>
              <span>Renewables: {outcome.simulatedTerminal.simRenewablePct.toFixed(0)}%</span>
            </div>
          </div>

          {/* Lever 6: Inflation & Macro Pressure */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="slider-infl" className="font-medium text-slate-800 dark:text-slate-200">
                Inflation / Macro Shock
              </label>
              <span className="font-mono font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                {outcome.simulatedTerminal.simInflationPct.toFixed(1)}% CPI ({formatDeltaSign(params.inflationDeltaPct, 1)})
              </span>
            </div>
            <input
              id="slider-infl"
              data-testid="sim-slider-inflation"
              type="range"
              min={-3.5}
              max={7.5}
              step={0.2}
              value={params.inflationDeltaPct}
              onChange={(e) => updateParam('inflationDeltaPct', Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[10.5px] font-mono text-slate-500 tabular-nums">
              <span>Baseline CPI: {baseline.inflationPct.toFixed(1)}%</span>
              <span>Net Jobs vs SQ: {formatCompactSignedNumber(outcome.netJobsCreatedVsBaseline)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. MULTI-DIMENSIONAL STRUCTURAL COMPARISON AT TARGET YEAR */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Structural Transformation by {outcome.targetYear}
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Marker = Status Quo · Fill = {currentScenarioName}
          </span>
        </div>

        <div className="mt-3.5 space-y-3">
          {structuralDimensions.map((dim) => {
            const delta = Number((dim.simPct - dim.basePct).toFixed(1));
            return (
              <div key={dim.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{dim.label}</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300">
                    <strong className="text-slate-950 dark:text-white">{dim.simPct.toFixed(1)}%</strong>
                    <span className="ml-1.5 text-slate-500">
                      (SQ {dim.basePct.toFixed(1)}%
                      {delta !== 0 ? `, ${delta > 0 ? '+' : ''}${delta.toFixed(1)} pts` : ''})
                    </span>
                  </span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${dim.barColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, dim.simPct))}%` }}
                  />
                  {/* Status Quo vertical benchmark tick */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-950 dark:bg-white"
                    style={{ left: `${Math.min(99, Math.max(1, dim.basePct))}%` }}
                    title={`Status Quo: ${dim.basePct.toFixed(1)}%`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. YEAR-BY-YEAR MILESTONE PROJECTION TABLE */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Milestone Trajectory Table ({baseline.baseYear}–{outcome.targetYear})
          </h4>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Simulated vs. Status Quo (SQ)
          </span>
        </div>

        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-900/10 dark:border-white/10">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-[11px] text-slate-600 dark:text-slate-400">
                <th className="px-3 py-2 font-medium">Year</th>
                <th className="px-3 py-2 text-right font-medium">GDP (Sim / SQ)</th>
                <th className="px-3 py-2 text-right font-medium">GDP / Cap</th>
                <th className="px-3 py-2 text-right font-medium">Population</th>
                <th className="px-3 py-2 text-right font-medium">AI Pop %</th>
                <th className="px-3 py-2 text-right font-medium">Unemp %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06] font-mono tabular-nums">
              {milestoneRows.map((row) => (
                <tr
                  key={row.year}
                  className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.02]"
                >
                  <td className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.year}
                    {row.yearOffset === 0 ? ' (Base)' : ` (+${row.yearOffset}y)`}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <div className="font-semibold text-slate-950 dark:text-white">
                      {formatCompactCurrency(row.simGdpUsd)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      SQ {formatCompactCurrency(row.baselineGdpUsd)}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <div className="font-semibold text-slate-950 dark:text-white">
                      ${row.simGdpPerCapitaUsd.toLocaleString('en-US')}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      SQ ${row.baselineGdpPerCapitaUsd.toLocaleString('en-US')}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-slate-800 dark:text-slate-200">
                    {formatCompactNumber(row.simPopulation)}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-violet-700 dark:text-violet-300 font-semibold">
                    {row.simAiAdoptionPct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-slate-800 dark:text-slate-200">
                    {row.simUnemploymentPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          Methodology: Projections compound forward from latest official World Bank indicators and
          Oxford Insights AI Readiness baselines using logistic saturation bounds for digital/AI
          adoption and optional Okun&apos;s Law + AI Total Factor Productivity feedback loops.
          Intended for interactive scenario exploration rather than official econometric forecasts.
        </p>
      </section>
    </div>
  );
}
