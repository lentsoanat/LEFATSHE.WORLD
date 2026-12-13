import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Building2,
  CloudSun,
  ExternalLink,
  GraduationCap,
  HeartPulse,
  Landmark,
} from 'lucide-react';
import type {
  CountryFullIndicators,
  CountryMetadata,
  CountryOfficialStatsPayload,
  IndicatorPoint,
  OfficialStatMetric,
  VisualTheme,
  WorldBankIndicatorCode,
} from '../types/atlas';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DATA_NA_LABEL, formatPercent, formatSignedPercent } from '../utils/atlasMath';
import { formatSourceCredit, getIndicatorSourceMeta } from '../utils/officialSources';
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
import { AnimatedFormattedMetric } from './AnimatedMetricValue';

type MacroTradeChartView = 'all' | 'trade' | 'inflation';

const MACRO_TRADE_VIEWS: ReadonlyArray<{
  id: MacroTradeChartView;
  label: string;
  heading: string;
}> = [
  { id: 'all', label: 'All', heading: '10-Year Trade Openness & Consumer Inflation (%)' },
  { id: 'trade', label: 'Trade', heading: '10-Year Exports vs. Imports (% of GDP)' },
  { id: 'inflation', label: 'Inflation', heading: '10-Year Consumer Price Inflation (CPI %)' },
];

interface MacroSocietyTabProps {
  country: CountryMetadata;
  indicators: CountryFullIndicators | null;
  officialStats?: CountryOfficialStatsPayload | null;
  isLoadingOfficialStats?: boolean;
  expanded: boolean;
  visualTheme: VisualTheme;
}

function MacroTile({
  label,
  value,
  year,
  code,
  countryCode,
  sourceOverride,
  sourceUrl,
  tone = 'default',
  layoutId,
}: {
  label: string;
  value: string;
  year?: number | null;
  code: WorldBankIndicatorCode | string;
  countryCode?: string;
  sourceOverride?: string;
  sourceUrl?: string;
  tone?: 'default' | 'positive' | 'caution';
  layoutId?: string;
}) {
  const isNA = value === DATA_NA_LABEL;
  const orgName =
    sourceOverride ??
    getIndicatorSourceMeta(code as WorldBankIndicatorCode).shortOrg;
  const resolvedSourceUrl =
    sourceUrl ??
    `https://data.worldbank.org/indicator/${encodeURIComponent(code)}${
      countryCode ? `?locations=${encodeURIComponent(countryCode.toUpperCase())}` : ''
    }`;
  const valColor = isNA
    ? 'text-[11px] font-medium text-slate-500 dark:text-slate-400'
    : tone === 'positive'
      ? 'text-sm text-emerald-700 dark:text-emerald-300'
      : tone === 'caution'
        ? 'text-sm text-amber-700 dark:text-amber-300'
        : 'text-sm text-slate-950 dark:text-white';

  const creditText = isNA
    ? `Checked: ${orgName}`
    : formatSourceCredit(orgName, year ?? null);

  return (
    <motion.div
      layout
      layoutId={layoutId}
      transition={METRIC_CARD_LAYOUT_TRANSITION}
      initial={layoutId ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      style={{ borderRadius: 8 }}
      data-metric-layout-card="true"
      className="rounded-lg border border-slate-900/10 dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.025] px-3 py-2.5"
    >
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className="truncate text-[11px] text-slate-600 dark:text-slate-400"
        title={label}
      >
        {label}
      </motion.div>
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className={`mt-1 font-mono font-semibold tabular-nums ${valColor}`}
      >
        {isNA ? (
          value
        ) : (
          <AnimatedFormattedMetric
            value={value}
            scopeKey={`${countryCode ?? ''}:${code}`}
            durationMs={540}
            animateOnMount
          />
        )}
      </motion.div>
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400"
      >
        <span className="truncate" title={`${creditText} (${code})`}>
          {creditText}
        </span>
        <a
          href={resolvedSourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open official series for ${label} (${code})`}
          title={`View ${code} series`}
          className="shrink-0 text-cyan-700 dark:text-cyan-400 hover:text-cyan-900 dark:hover:text-cyan-200"
        >
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </motion.div>
    </motion.div>
  );
}

function OfficialMetricTile({ metric }: { metric: OfficialStatMetric }) {
  const hasVal = metric.displayValue !== null;
  const credit = hasVal
    ? formatSourceCredit(metric.agencyShort, metric.collectedYear)
    : `Checked: ${metric.agencyShort}`;

  return (
    <motion.div
      layout
      transition={METRIC_CARD_LAYOUT_TRANSITION}
      style={{ borderRadius: 8 }}
      data-metric-layout-card="true"
      className="rounded-lg border border-slate-900/10 dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.03] px-3 py-2.5"
    >
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className="truncate text-[11px] text-slate-600 dark:text-slate-400"
        title={metric.label}
      >
        {metric.label}
      </motion.div>
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className={`mt-1 font-mono font-semibold tabular-nums ${
          hasVal
            ? 'text-sm text-slate-950 dark:text-white'
            : 'text-[11px] font-medium text-slate-500 dark:text-slate-400'
        }`}
      >
        {metric.displayValue ? (
          <AnimatedFormattedMetric
            value={metric.displayValue}
            scopeKey={`${metric.id}:${metric.agencyShort}`}
            durationMs={540}
            animateOnMount
          />
        ) : (
          DATA_NA_LABEL
        )}
      </motion.div>
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400"
      >
        <span className="truncate" title={`${metric.agency} · ${metric.dataset}`}>
          {credit}
        </span>
        <a
          href={metric.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Verify ${metric.label} at ${metric.agencyShort}`}
          className="shrink-0 text-cyan-700 dark:text-cyan-400 hover:text-cyan-900 dark:hover:text-cyan-200"
        >
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </motion.div>
    </motion.div>
  );
}

function fmtPct(pt: IndicatorPoint | null, signed = false): string {
  if (!pt) return DATA_NA_LABEL;
  return signed ? formatSignedPercent(pt.value, 1) : formatPercent(pt.value, 1);
}

export function MacroSocietyTab({
  country,
  indicators,
  officialStats = null,
  isLoadingOfficialStats = false,
  expanded,
  visualTheme,
}: MacroSocietyTabProps) {
  const isLight = visualTheme === 'light';
  const prefersReducedMotion = useReducedMotion();
  const [tradeChartView, setTradeChartView] = useState<MacroTradeChartView>('all');
  const [tradeChartDir, setTradeChartDir] = useState<-1 | 0 | 1>(0);
  const macroSlots = getTabMetricSlotIds('macro');
  const gridStroke = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.08)';
  const axisColor = isLight ? '#475569' : '#94A3B8';

  const handleSelectTradeChartView = (nextView: MacroTradeChartView) => {
    const prevIdx = MACRO_TRADE_VIEWS.findIndex((v) => v.id === tradeChartView);
    const nextIdx = MACRO_TRADE_VIEWS.findIndex((v) => v.id === nextView);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setTradeChartDir(nextIdx > prevIdx ? 1 : -1);
    } else {
      setTradeChartDir(0);
    }
    setTradeChartView(nextView);
  };

  const activeTradeViewMeta =
    MACRO_TRADE_VIEWS.find((v) => v.id === tradeChartView) ?? MACRO_TRADE_VIEWS[0];
  const chartSlideVariants = prefersReducedMotion
    ? chartCrossfadeReducedVariants
    : chartCrossfadeVariants;
  const tooltipStyle = {
    backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
    border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(255,255,255,0.12)',
    borderRadius: '10px',
    fontSize: '12px',
    color: isLight ? '#0F172A' : '#F1F5F9',
  };

  // Official Multi-Agency metrics grouped by organization domain
  const whoHealthMetrics = useMemo(
    () =>
      (officialStats?.metrics ?? []).filter(
        (m) => m.id.startsWith('who_') && m.domain === 'health'
      ),
    [officialStats]
  );
  const imfFiscalMetrics = useMemo(
    () =>
      (officialStats?.metrics ?? []).filter(
        (m) => m.id.startsWith('imf_') && m.domain === 'fiscal'
      ),
    [officialStats]
  );
  const unSdgMetrics = useMemo(
    () => (officialStats?.metrics ?? []).filter((m) => m.id.startsWith('unsd_')),
    [officialStats]
  );
  const whoPm25 = useMemo(
    () => (officialStats?.metrics ?? []).find((m) => m.id === 'who_pm25') ?? null,
    [officialStats]
  );

  // Fiscal, Trade & Macro indicators
  const inflation = indicators?.['FP.CPI.TOTL.ZG']?.latest ?? null;
  const exportsGdp = indicators?.['NE.EXP.GNFS.ZS']?.latest ?? null;
  const importsGdp = indicators?.['NE.IMP.GNFS.ZS']?.latest ?? null;
  const fdiGdp = indicators?.['BX.KLT.DINV.WD.GD.ZS']?.latest ?? null;
  const taxRev = indicators?.['GC.TAX.TOTL.GD.ZS']?.latest ?? null;
  const military = indicators?.['MS.MIL.XPND.GD.ZS']?.latest ?? null;

  // Health, Education & Social indicators
  const healthExp = indicators?.['SH.XPD.CHEX.GD.ZS']?.latest ?? null;
  const eduExp = indicators?.['SE.XPD.TOTL.GD.ZS']?.latest ?? null;
  const literacy = indicators?.['SE.ADT.LITR.ZS']?.latest ?? null;
  const fertility = indicators?.['SP.DYN.TFRT.IN']?.latest ?? null;
  const gini = indicators?.['SI.POV.GINI']?.latest ?? null;
  const mobileSubs = indicators?.['IT.CEL.SETS.P2']?.latest ?? null;
  const internet = indicators?.['IT.NET.USER.ZS']?.latest ?? null;

  // Climate & Land indicators
  const co2PerCap = indicators?.['EN.GHG.CO2.PC.CE.AR5']?.latest ?? null;
  const forestArea = indicators?.['AG.LND.FRST.ZS']?.latest ?? null;
  const arableLand = indicators?.['AG.LND.ARBL.ZS']?.latest ?? null;
  const renewables = indicators?.['EG.FEC.RNEW.ZS']?.latest ?? null;

  // 10-Year Trade & Inflation Trend
  const tradeInflationTrend = useMemo(() => {
    const expMap = new Map<number, number>();
    const impMap = new Map<number, number>();
    const cpiMap = new Map<number, number>();

    (indicators?.['NE.EXP.GNFS.ZS']?.history ?? []).forEach((p) => expMap.set(p.year, p.value));
    (indicators?.['NE.IMP.GNFS.ZS']?.history ?? []).forEach((p) => impMap.set(p.year, p.value));
    (indicators?.['FP.CPI.TOTL.ZG']?.history ?? []).forEach((p) => cpiMap.set(p.year, p.value));

    const years = Array.from(
      new Set([...expMap.keys(), ...impMap.keys(), ...cpiMap.keys()])
    ).sort((a, b) => a - b);

    return years.map((yr) => ({
      year: String(yr),
      exports: expMap.has(yr) ? Number((expMap.get(yr) ?? 0).toFixed(1)) : null,
      imports: impMap.has(yr) ? Number((impMap.get(yr) ?? 0).toFixed(1)) : null,
      inflation: cpiMap.has(yr) ? Number((cpiMap.get(yr) ?? 0).toFixed(1)) : null,
    }));
  }, [indicators]);

  // 10-Year CO2 Emissions per Capita Trend
  const co2Trend = useMemo(
    () =>
      (indicators?.['EN.GHG.CO2.PC.CE.AR5']?.history ?? []).map((p) => ({
        year: String(p.year),
        co2: Number(p.value.toFixed(2)),
      })),
    [indicators]
  );

  return (
    <div className="space-y-5" data-testid="macro-society-tab">
      {/* 0. LIVE OFFICIAL MULTI-AGENCY REGISTRY: WHO · UN (UNSD SDG) · IMF */}
      <section
        data-testid="official-multi-agency-section"
        className="rounded-xl glass-panel-subtle p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartPulse
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              WHO, UN SDG &amp; IMF Official Public Data
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isLoadingOfficialStats && !officialStats
              ? 'Querying WHO, UN & IMF APIs…'
              : `Direct official releases · ${country.cca3}`}
          </span>
        </div>

        {/* Agency Coverage Strip (Unboxed quiet metadata) */}
        {officialStats?.agencies && officialStats.agencies.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
            {officialStats.agencies.map((ag, idx) => (
              <span key={ag.id} className="inline-flex items-center gap-1">
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {ag.shortName}:
                </span>
                <span className="font-mono text-[10.5px] tabular-nums">
                  {ag.metricsFound > 0 ? `${ag.metricsFound} series` : 'Data not available'}
                </span>
              </span>
            ))}
          </div>
        )}

        {isLoadingOfficialStats && !officialStats ? (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 animate-pulse">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-16 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04]"
              />
            ))}
          </div>
        ) : (
          <div className="mt-3.5 space-y-4">
            {/* WHO Public Health Observatory */}
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <span>World Health Organization (WHO Global Health Observatory)</span>
                <span className="font-mono text-[10px] font-normal text-slate-500">
                  WHO / UN IGME / UNICEF
                </span>
              </div>
              {whoHealthMetrics.length > 0 ? (
                <div
                  className={`mt-2 grid gap-2.5 ${expanded ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}
                >
                  {whoHealthMetrics.map((m) => (
                    <OfficialMetricTile key={m.id} metric={m} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {DATA_NA_LABEL} — WHO Global Health Observatory returned no indicators for{' '}
                  {country.name}.
                </p>
              )}
            </div>

            {/* UN Statistics Division SDG Indicators */}
            <div className="border-t border-slate-900/10 dark:border-white/10 pt-3">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  United Nations Statistics Division (UN SDG Database)
                </span>
                <span className="font-mono text-[10px] font-normal text-slate-500">
                  UNSD / JMP / IPU
                </span>
              </div>
              {unSdgMetrics.length > 0 ? (
                <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {unSdgMetrics.map((m) => (
                    <OfficialMetricTile key={m.id} metric={m} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {DATA_NA_LABEL} — United Nations SDG database returned no indicators for{' '}
                  {country.name}.
                </p>
              )}
            </div>

            {/* IMF World Economic Outlook Fiscal & Macro */}
            <div className="border-t border-slate-900/10 dark:border-white/10 pt-3">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <span>International Monetary Fund (IMF World Economic Outlook)</span>
                <span className="font-mono text-[10px] font-normal text-slate-500">
                  IMF DataMapper
                </span>
              </div>
              {imfFiscalMetrics.length > 0 ? (
                <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {imfFiscalMetrics.map((m) => (
                    <OfficialMetricTile key={m.id} metric={m} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {DATA_NA_LABEL} — IMF World Economic Outlook returned no fiscal series for{' '}
                  {country.name}.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 1. FISCAL, TRADE & INVESTMENT */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Fiscal, Trade &amp; Investment
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            IMF · UNCTAD · World Bank / OECD · SIPRI
          </span>
        </div>

        <motion.div
          layout
          transition={METRIC_CARD_LAYOUT_TRANSITION}
          className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3"
          data-testid="macro-metric-grid"
        >
          <MacroTile
            layoutId={macroSlots[0]}
            label="Inflation (CPI %)"
            value={fmtPct(inflation)}
            year={inflation?.year}
            code="FP.CPI.TOTL.ZG"
            countryCode={country.cca2}
            tone={inflation && inflation.value > 12 ? 'caution' : 'default'}
          />
          <MacroTile
            layoutId={macroSlots[1]}
            label="Exports (% of GDP)"
            value={fmtPct(exportsGdp)}
            year={exportsGdp?.year}
            code="NE.EXP.GNFS.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            layoutId={macroSlots[2]}
            label="Imports (% of GDP)"
            value={fmtPct(importsGdp)}
            year={importsGdp?.year}
            code="NE.IMP.GNFS.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            layoutId={macroSlots[3]}
            label="FDI Net Inflows (% GDP)"
            value={fmtPct(fdiGdp, true)}
            year={fdiGdp?.year}
            code="BX.KLT.DINV.WD.GD.ZS"
            countryCode={country.cca2}
            tone={fdiGdp && fdiGdp.value > 0 ? 'positive' : 'default'}
          />
          <MacroTile
            label="Tax Revenue (% GDP)"
            value={fmtPct(taxRev)}
            year={taxRev?.year}
            code="GC.TAX.TOTL.GD.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Military Spend (% GDP)"
            value={fmtPct(military)}
            year={military?.year}
            code="MS.MIL.XPND.GD.ZS"
            countryCode={country.cca2}
          />
        </motion.div>

        {/* 10-Year Trade & Inflation Chart with Smooth Economic Indicator Switcher */}
        <div className="mt-4 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <AnimatePresence mode="wait" initial={false}>
                <motion.h4
                  key={activeTradeViewMeta.id}
                  variants={
                    prefersReducedMotion ? chartCrossfadeReducedVariants : chartHeaderTextVariants
                  }
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {activeTradeViewMeta.heading}
                </motion.h4>
              </AnimatePresence>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                World Bank / OECD &amp; IMF (IFS)
                {tradeInflationTrend.length >= 2
                  ? ` · ${tradeInflationTrend[0].year}–${tradeInflationTrend[tradeInflationTrend.length - 1].year}`
                  : ''}
              </span>
            </div>

            {tradeInflationTrend.length >= 2 && (
              <div
                role="group"
                aria-label="Macroeconomic chart focus"
                className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-0.5 text-[10px]"
              >
                {MACRO_TRADE_VIEWS.map((view) => {
                  const active = tradeChartView === view.id;
                  return (
                    <button
                      key={view.id}
                      type="button"
                      data-testid={`macro-trade-view-${view.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectTradeChartView(view.id)}
                      className={`relative rounded-md px-2 py-0.5 font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'text-cyan-950 dark:text-cyan-50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`macro-trade-view-pill-${country.cca3}`}
                          transition={IOS_SNAPPY_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-md bg-cyan-600/20 dark:bg-cyan-500/25 ring-1 ring-cyan-500/35"
                        />
                      )}
                      <span className="relative z-10">{view.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {tradeInflationTrend.length >= 2 ? (
            <>
              <div
                className="relative mt-2.5 h-48 w-full overflow-hidden"
                data-testid="macro-trade-inflation-chart"
              >
                <AnimatePresence initial={false} mode="sync" custom={tradeChartDir}>
                  <motion.div
                    key={`${country.cca3}-${tradeChartView}`}
                    custom={tradeChartDir}
                    variants={chartSlideVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="absolute inset-0 h-full w-full will-change-[opacity,transform,filter]"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      {tradeChartView === 'inflation' ? (
                        <AreaChart
                          data={tradeInflationTrend}
                          margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id={`macroCpiFill-${country.cca3}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.34} />
                              <stop offset="100%" stopColor="#F59E0B" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke={gridStroke} vertical={false} />
                          <XAxis
                            dataKey="year"
                            tick={{ fill: axisColor, fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: axisColor, fontSize: 11 }}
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
                          <ReferenceLine y={0} stroke="rgba(148,163,184,0.28)" />
                          <Area
                            type="monotone"
                            dataKey="inflation"
                            name="Inflation CPI (%)"
                            stroke="#F59E0B"
                            strokeWidth={2}
                            fill={`url(#macroCpiFill-${country.cca3})`}
                            connectNulls
                            isAnimationActive={!prefersReducedMotion}
                            animationDuration={320}
                            animationEasing="ease-out"
                          />
                        </AreaChart>
                      ) : (
                        <LineChart
                          data={tradeInflationTrend}
                          margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                        >
                          <CartesianGrid stroke={gridStroke} vertical={false} />
                          <XAxis
                            dataKey="year"
                            tick={{ fill: axisColor, fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: axisColor, fontSize: 11 }}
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
                          <ReferenceLine y={0} stroke="rgba(148,163,184,0.28)" />
                          <Line
                            type="monotone"
                            dataKey="exports"
                            name="Exports (% GDP)"
                            stroke="#0284C7"
                            strokeWidth={2}
                            dot={{ r: 2 }}
                            connectNulls
                            isAnimationActive={!prefersReducedMotion}
                            animationDuration={320}
                            animationEasing="ease-out"
                          />
                          <Line
                            type="monotone"
                            dataKey="imports"
                            name="Imports (% GDP)"
                            stroke="#8B5CF6"
                            strokeWidth={2}
                            dot={{ r: 2 }}
                            connectNulls
                            isAnimationActive={!prefersReducedMotion}
                            animationDuration={320}
                            animationEasing="ease-out"
                          />
                          {tradeChartView === 'all' && (
                            <Line
                              type="monotone"
                              dataKey="inflation"
                              name="Inflation CPI (%)"
                              stroke="#F59E0B"
                              strokeWidth={2}
                              dot={{ r: 2 }}
                              connectNulls
                              isAnimationActive={!prefersReducedMotion}
                              animationDuration={320}
                              animationEasing="ease-out"
                            />
                          )}
                        </LineChart>
                      )}
                    </ResponsiveContainer>
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                {tradeChartView !== 'inflation' && (
                  <>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-sky-600" />
                      Exports (% GDP)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-violet-500" />
                      Imports (% GDP)
                    </span>
                  </>
                )}
                {tradeChartView !== 'trade' && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    Inflation (CPI %)
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="mt-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {DATA_NA_LABEL} — Multi-year trade and inflation records were not reported by IMF or World Bank for {country.name}.
            </div>
          )}
        </div>
      </section>

      {/* 2. HEALTH, EDUCATION & DIGITAL SOCIETY */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Health Spending, Education &amp; Digital Connectivity
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            WHO · UNESCO (UIS) · UN Pop. Div. · UN ITU
          </span>
        </div>

        <motion.div
          layout
          transition={METRIC_CARD_LAYOUT_TRANSITION}
          className={`mt-3 grid gap-2.5 ${expanded ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'}`}
        >
          <MacroTile
            label="Health Expenditure (% GDP)"
            value={fmtPct(healthExp)}
            year={healthExp?.year}
            code="SH.XPD.CHEX.GD.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Education Spend (% GDP)"
            value={fmtPct(eduExp)}
            year={eduExp?.year}
            code="SE.XPD.TOTL.GD.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Adult Literacy Rate"
            value={fmtPct(literacy)}
            year={literacy?.year}
            code="SE.ADT.LITR.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Fertility Rate"
            value={
              fertility && Number.isFinite(fertility.value)
                ? `${fertility.value.toFixed(2)} births/w`
                : DATA_NA_LABEL
            }
            year={fertility?.year}
            code="SP.DYN.TFRT.IN"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Gini Inequality Index"
            value={gini && Number.isFinite(gini.value) ? gini.value.toFixed(1) : DATA_NA_LABEL}
            year={gini?.year}
            code="SI.POV.GINI"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Mobile Subs / 100 People"
            value={
              mobileSubs && Number.isFinite(mobileSubs.value) ? mobileSubs.value.toFixed(1) : DATA_NA_LABEL
            }
            year={mobileSubs?.year}
            code="IT.CEL.SETS.P2"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Internet Adoption"
            value={fmtPct(internet)}
            year={internet?.year}
            code="IT.NET.USER.ZS"
            countryCode={country.cca2}
          />
        </motion.div>
      </section>

      {/* 3. CLIMATE, EMISSIONS & LAND RESOURCES */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudSun className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Climate, Air Quality &amp; Land Resources
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            WHO · EU EDGAR · UN FAO · IEA / IRENA
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <MacroTile
            label="CO₂ per Capita"
            value={
              co2PerCap && Number.isFinite(co2PerCap.value) ? `${co2PerCap.value.toFixed(2)} t` : DATA_NA_LABEL
            }
            year={co2PerCap?.year}
            code="EN.GHG.CO2.PC.CE.AR5"
            countryCode={country.cca2}
          />
          {whoPm25 && <OfficialMetricTile metric={whoPm25} />}
          <MacroTile
            label="Forest Area (% Land)"
            value={fmtPct(forestArea)}
            year={forestArea?.year}
            code="AG.LND.FRST.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Arable Land (% Land)"
            value={fmtPct(arableLand)}
            year={arableLand?.year}
            code="AG.LND.ARBL.ZS"
            countryCode={country.cca2}
          />
          <MacroTile
            label="Renewable Energy"
            value={fmtPct(renewables)}
            year={renewables?.year}
            code="EG.FEC.RNEW.ZS"
            countryCode={country.cca2}
          />
        </div>

        {/* 10-Year CO2 Emissions per Capita Chart */}
        <div className="mt-4 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
              10-Year CO₂ Emissions per Capita (Metric Tons)
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              EU EDGAR / IPCC AR5
              {co2Trend.length >= 2
                ? ` · ${co2Trend[0].year}–${co2Trend[co2Trend.length - 1].year}`
                : ''}
            </span>
          </div>
          {co2Trend.length >= 2 ? (
            <div className="relative mt-2.5 h-40 w-full overflow-hidden">
              <AnimatePresence initial={false} mode="sync">
                <motion.div
                  key={`${country.cca3}-co2`}
                  variants={chartSlideVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="absolute inset-0 h-full w-full will-change-[opacity,transform,filter]"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={co2Trend} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
                      <defs>
                        <linearGradient id={`co2AreaFill-${country.cca3}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10B981" stopOpacity={0.36} />
                          <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="year"
                        tick={{ fill: axisColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: axisColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `${v}t`}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(v: unknown) => [`${Number(v).toFixed(2)} t CO₂e`, 'Per Capita']}
                      />
                      <Area
                        type="monotone"
                        dataKey="co2"
                        stroke="#10B981"
                        strokeWidth={2}
                        fill={`url(#co2AreaFill-${country.cca3})`}
                        isAnimationActive={!prefersReducedMotion}
                        animationDuration={320}
                        animationEasing="ease-out"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </motion.div>
              </AnimatePresence>
            </div>
          ) : (
            <div className="mt-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {DATA_NA_LABEL} — Multi-year CO₂ per capita history was not reported by EDGAR / World Bank for {country.name}.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
