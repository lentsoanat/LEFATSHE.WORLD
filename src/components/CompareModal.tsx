import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeftRight, GitCompareArrows, Layers, RefreshCw, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { INDUSTRY_SECTOR_CATALOG } from '../data/africaConstants';
import { tradePartnersFor } from '../data/tradePartners';
import { AI_READINESS_BASELINES } from '../data/globalFlows';
import type {
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  IndustrySectorId,
  SectorWorkforceProfile,
  VisualTheme,
} from '../types/atlas';
import {
  DATA_NA_LABEL,
  formatArea,
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
} from '../utils/atlasMath';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';
import { AnimatedFormattedMetric } from './AnimatedMetricValue';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import { CountryFlag } from './CountryFlag';

interface CompareModalProps {
  isOpen: boolean;
  visualTheme: VisualTheme;
  countries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  indicatorsByIso3: Record<string, CountryFullIndicators>;
  workforceProfiles: Record<string, SectorWorkforceProfile>;
  loadingWorkforceKeys: Record<string, boolean>;
  workforceErrors: Record<string, string | null>;
  compareIso3s: [string | null, string | null, string | null];
  pinnedIso3s?: string[];
  defaultSectorCountryIso3: string | null;
  onChangeSlot: (slotIndex: 0 | 1 | 2, iso3: string | null) => void;
  onSelectPreset: (isos: [string, string, string | null]) => void;
  onSwapSlots: () => void;
  onResetCompare: () => void;
  onEnsureIndicators: (iso3: string) => void;
  onEnsureSectorWorkforce: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    forceRefresh?: boolean
  ) => void;
  onClose: () => void;
}

const QUICK_COMPARE_PRESETS: Array<{
  label: string;
  isos: [string, string, string | null];
}> = [
  { label: 'United States · China · Germany', isos: ['USA', 'CHN', 'DEU'] },
  { label: 'Nigeria · South Africa · Kenya', isos: ['NGA', 'ZAF', 'KEN'] },
  { label: 'Japan · South Korea · Singapore', isos: ['JPN', 'KOR', 'SGP'] },
  { label: 'Brazil · India · Indonesia', isos: ['BRA', 'IND', 'IDN'] },
];

const SECTOR_COMPARE_OPTIONS = INDUSTRY_SECTOR_CATALOG.filter((s) => s.id !== 'all');

export function CompareModal({
  isOpen,
  visualTheme,
  countries,
  countriesByIso3,
  overviewByIso3,
  indicatorsByIso3,
  workforceProfiles,
  loadingWorkforceKeys,
  workforceErrors,
  compareIso3s,
  pinnedIso3s = [],
  defaultSectorCountryIso3,
  onChangeSlot,
  onSelectPreset,
  onSwapSlots,
  onResetCompare,
  onEnsureIndicators,
  onEnsureSectorWorkforce,
  onClose,
}: CompareModalProps) {
  const [mode, setMode] = useState<'countries' | 'sectors'>('countries');
  const defaultSectorIso = defaultSectorCountryIso3 || 'ZAF';
  const [sectorCountryIso3, setSectorCountryIso3] = useState<string>(defaultSectorIso);
  const [sectorA, setSectorA] = useState<IndustrySectorId>('healthcare');
  const [sectorB, setSectorB] = useState<IndustrySectorId>('tech');

  const [isoA, isoB, isoC] = compareIso3s;
  const hasSelectedCountries = Boolean(isoA || isoB || isoC);
  const hasCustomSectorSelection =
    sectorCountryIso3 !== defaultSectorIso || sectorA !== 'healthcare' || sectorB !== 'tech';
  const isLight = visualTheme === 'light';

  useEffect(() => {
    if (defaultSectorCountryIso3) {
      setSectorCountryIso3(defaultSectorCountryIso3);
    }
  }, [defaultSectorCountryIso3]);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'countries') {
      if (isoA) onEnsureIndicators(isoA);
      if (isoB) onEnsureIndicators(isoB);
      if (isoC) onEnsureIndicators(isoC);
    } else {
      const targetCountry = countriesByIso3[sectorCountryIso3];
      if (targetCountry) {
        onEnsureSectorWorkforce(targetCountry, sectorA);
        onEnsureSectorWorkforce(targetCountry, sectorB);
      }
    }
  }, [
    isOpen,
    mode,
    isoA,
    isoB,
    isoC,
    sectorCountryIso3,
    sectorA,
    sectorB,
    countriesByIso3,
    onEnsureIndicators,
    onEnsureSectorWorkforce,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const countryA = isoA ? countriesByIso3[isoA] : null;
  const countryB = isoB ? countriesByIso3[isoB] : null;
  const countryC = isoC ? countriesByIso3[isoC] : null;
  const indA = isoA ? indicatorsByIso3[isoA] : null;
  const indB = isoB ? indicatorsByIso3[isoB] : null;
  const indC = isoC ? indicatorsByIso3[isoC] : null;
  const ovA = isoA ? overviewByIso3[isoA] : undefined;
  const ovB = isoB ? overviewByIso3[isoB] : undefined;
  const ovC = isoC ? overviewByIso3[isoC] : undefined;
  const aiA = isoA ? AI_READINESS_BASELINES[isoA] : undefined;
  const aiB = isoB ? AI_READINESS_BASELINES[isoB] : undefined;
  const aiC = isoC ? AI_READINESS_BASELINES[isoC] : undefined;

  const sortedOptions = [...countries].sort((a, b) => {
    if (a.isSovereignAfrica !== b.isSovereignAfrica) {
      return a.isSovereignAfrica ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const pickLead = (
    vals: Array<number | null>,
    lowerIsBetter = false
  ): 0 | 1 | 2 | null => {
    const valid = vals
      .map((v, idx) => ({ v, idx: idx as 0 | 1 | 2 }))
      .filter((x): x is { v: number; idx: 0 | 1 | 2 } => x.v !== null && Number.isFinite(x.v));
    if (valid.length < 2) return null;
    valid.sort((a, b) => (lowerIsBetter ? a.v - b.v : b.v - a.v));
    if (valid[0].v === valid[1].v) return null;
    return valid[0].idx;
  };

  const getMetric = (
    ind: CountryFullIndicators | null,
    ov: CountryOverviewMetrics | undefined,
    code: keyof CountryFullIndicators,
    ovKey?: keyof CountryOverviewMetrics
  ) => {
    const fromInd = ind?.[code]?.latest;
    if (fromInd) return fromInd;
    if (ovKey && ov?.[ovKey]) return ov[ovKey]!;
    return null;
  };

  const rawGdp = [
    getMetric(indA, ovA, 'NY.GDP.MKTP.CD', 'gdp'),
    getMetric(indB, ovB, 'NY.GDP.MKTP.CD', 'gdp'),
    getMetric(indC, ovC, 'NY.GDP.MKTP.CD', 'gdp'),
  ];
  const rawPop = [
    getMetric(indA, ovA, 'SP.POP.TOTL', 'population'),
    getMetric(indB, ovB, 'SP.POP.TOTL', 'population'),
    getMetric(indC, ovC, 'SP.POP.TOTL', 'population'),
  ];
  const rawPc = [
    getMetric(indA, ovA, 'NY.GDP.PCAP.CD', 'gdpPerCapita'),
    getMetric(indB, ovB, 'NY.GDP.PCAP.CD', 'gdpPerCapita'),
    getMetric(indC, ovC, 'NY.GDP.PCAP.CD', 'gdpPerCapita'),
  ];
  const rawGr = [
    getMetric(indA, ovA, 'NY.GDP.MKTP.KD.ZG', 'gdpGrowth'),
    getMetric(indB, ovB, 'NY.GDP.MKTP.KD.ZG', 'gdpGrowth'),
    getMetric(indC, ovC, 'NY.GDP.MKTP.KD.ZG', 'gdpGrowth'),
  ];
  const rawInf = [
    getMetric(indA, ovA, 'FP.CPI.TOTL.ZG'),
    getMetric(indB, ovB, 'FP.CPI.TOTL.ZG'),
    getMetric(indC, ovC, 'FP.CPI.TOTL.ZG'),
  ];
  const rawUem = [
    getMetric(indA, ovA, 'SL.UEM.TOTL.ZS', 'unemployment'),
    getMetric(indB, ovB, 'SL.UEM.TOTL.ZS', 'unemployment'),
    getMetric(indC, ovC, 'SL.UEM.TOTL.ZS', 'unemployment'),
  ];
  const rawLfp = [
    getMetric(indA, ovA, 'SL.TLF.CACT.ZS', 'laborParticipation'),
    getMetric(indB, ovB, 'SL.TLF.CACT.ZS', 'laborParticipation'),
    getMetric(indC, ovC, 'SL.TLF.CACT.ZS', 'laborParticipation'),
  ];

  const rawInternet = [
    getMetric(indA, ovA, 'IT.NET.USER.ZS', 'internetUsers'),
    getMetric(indB, ovB, 'IT.NET.USER.ZS', 'internetUsers'),
    getMetric(indC, ovC, 'IT.NET.USER.ZS', 'internetUsers'),
  ];

  const metricRows: Array<{
    label: string;
    vals: Array<{ text: string; year?: number | null }>;
    lead: 0 | 1 | 2 | null;
  }> = [
    {
      label: 'Gov. AI Readiness (/100)',
      vals: [aiA, aiB, aiC].map((a) => ({
        text: a ? `${a.readinessIndex.toFixed(1)}` : DATA_NA_LABEL,
        year: a ? a.year : null,
      })),
      lead: pickLead([
        aiA?.readinessIndex ?? null,
        aiB?.readinessIndex ?? null,
        aiC?.readinessIndex ?? null,
      ]),
    },
    {
      label: 'Internet Users (% of pop)',
      vals: rawInternet.map((p) => ({ text: formatPercent(p?.value, 1), year: p?.year })),
      lead: pickLead(rawInternet.map((p) => p?.value ?? null)),
    },
    {
      label: 'Nominal GDP (USD)',
      vals: rawGdp.map((p) => ({ text: formatCompactCurrency(p?.value), year: p?.year })),
      lead: pickLead(rawGdp.map((p) => p?.value ?? null)),
    },
    {
      label: 'Total Population',
      vals: rawPop.map((p) => ({ text: formatCompactNumber(p?.value), year: p?.year })),
      lead: pickLead(rawPop.map((p) => p?.value ?? null)),
    },
    {
      label: 'GDP per Capita',
      vals: rawPc.map((p) => ({
        text: p ? `$${Math.round(p.value).toLocaleString('en-US')}` : DATA_NA_LABEL,
        year: p?.year,
      })),
      lead: pickLead(rawPc.map((p) => p?.value ?? null)),
    },
    {
      label: 'Annual GDP Growth',
      vals: rawGr.map((p) => ({ text: formatPercent(p?.value, 1), year: p?.year })),
      lead: pickLead(rawGr.map((p) => p?.value ?? null)),
    },
    {
      label: 'Inflation (CPI %)',
      vals: rawInf.map((p) => ({ text: formatPercent(p?.value, 1), year: p?.year })),
      lead: pickLead(
        rawInf.map((p) => p?.value ?? null),
        true
      ),
    },
    {
      label: 'Gov. debt (% of GDP)',
      vals: [indA, indB, indC].map((ind) => {
        const point = ind?.['GC.DOD.TOTL.GD.ZS']?.latest;
        return { text: formatPercent(point?.value, 1), year: point?.year };
      }),
      lead: pickLead(
        [indA, indB, indC].map((ind) => ind?.['GC.DOD.TOTL.GD.ZS']?.latest?.value ?? null),
        true
      ),
    },
    {
      label: 'Top export partners',
      vals: [countryA, countryB, countryC].map((country) => {
        const rows = country ? tradePartnersFor(country.cca3) : [];
        return {
          text: rows.length
            ? rows.map((row) => `${row.iso3} ${row.sharePct}%`).join(', ')
            : DATA_NA_LABEL,
        };
      }),
      lead: null,
    },
    {
      label: 'Total Unemployment',
      vals: rawUem.map((p) => ({ text: formatPercent(p?.value, 1), year: p?.year })),
      lead: pickLead(
        rawUem.map((p) => p?.value ?? null),
        true
      ),
    },
    {
      label: 'Labor Force Participation',
      vals: rawLfp.map((p) => ({ text: formatPercent(p?.value, 1), year: p?.year })),
      lead: pickLead(rawLfp.map((p) => p?.value ?? null)),
    },
    {
      label: 'Land Area',
      vals: [countryA, countryB, countryC].map((c) => ({ text: formatArea(c?.areaKm2) })),
      lead: null,
    },
  ];

  const sectorCompareData = [
    {
      sector: 'Agriculture',
      a: Number((indA?.['NV.AGR.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
      b: Number((indB?.['NV.AGR.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
      c: Number((indC?.['NV.AGR.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
    },
    {
      sector: 'Industry',
      a: Number((indA?.['NV.IND.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
      b: Number((indB?.['NV.IND.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
      c: Number((indC?.['NV.IND.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
    },
    {
      sector: 'Services',
      a: Number((indA?.['NV.SRV.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
      b: Number((indB?.['NV.SRV.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
      c: Number((indC?.['NV.SRV.TOTL.ZS']?.latest?.value ?? 0).toFixed(1)),
    },
  ];

  // 2-Sector Workforce comparison state
  const targetSectorCountry = countriesByIso3[sectorCountryIso3] ?? null;
  const wfKeyA = `${sectorCountryIso3}:${sectorA}`;
  const wfKeyB = `${sectorCountryIso3}:${sectorB}`;
  const wfA = workforceProfiles[wfKeyA] ?? null;
  const wfB = workforceProfiles[wfKeyB] ?? null;
  const loadingWfA = Boolean(loadingWorkforceKeys[wfKeyA]);
  const loadingWfB = Boolean(loadingWorkforceKeys[wfKeyB]);
  const errorWfA = workforceErrors[wfKeyA] ?? null;
  const errorWfB = workforceErrors[wfKeyB] ?? null;
  const labelSectorA =
    INDUSTRY_SECTOR_CATALOG.find((s) => s.id === sectorA)?.shortLabel ?? sectorA;
  const labelSectorB =
    INDUSTRY_SECTOR_CATALOG.find((s) => s.id === sectorB)?.shortLabel ?? sectorB;

  const sectorAgeChartData =
    wfA && wfB
      ? wfA.ageDistribution.brackets.map((b, idx) => ({
          bracket: b.bracket,
          a: Number(b.sharePct.toFixed(1)),
          b: Number((wfB.ageDistribution.brackets[idx]?.sharePct ?? 0).toFixed(1)),
        }))
      : [];

  const renderAgeBar = (c: CountryMetadata | null, ind: CountryFullIndicators | null) => {
    if (!c) return null;
    const a0 = ind?.['SP.POP.0014.TO.ZS']?.latest?.value ?? null;
    const a15 = ind?.['SP.POP.1564.TO.ZS']?.latest?.value ?? null;
    const a65 = ind?.['SP.POP.65UP.TO.ZS']?.latest?.value ?? null;

    return (
      <div key={c.cca3} className="rounded-xl content-surface p-3.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
          <span>{c.name}</span>
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            {ind?.['SP.POP.0014.TO.ZS']?.latest?.year ?? ''}
          </span>
        </div>
        {a0 !== null && a15 !== null && a65 !== null ? (
          <>
            <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div style={{ width: `${a0}%` }} className="bg-emerald-500" />
              <div style={{ width: `${a15}%` }} className="bg-cyan-500 dark:bg-cyan-400" />
              <div style={{ width: `${a65}%` }} className="bg-amber-500 dark:bg-amber-400" />
            </div>
            <div className="mt-2 flex items-center justify-between font-mono text-[10.5px] text-slate-700 dark:text-slate-300 tabular-nums">
              <span>0–14: {a0.toFixed(1)}%</span>
              <span>15–64: {a15.toFixed(1)}%</span>
              <span>65+: {a65.toFixed(1)}%</span>
            </div>
          </>
        ) : (
          <div className="mt-2.5 text-xs text-slate-500">{DATA_NA_LABEL}</div>
        )}
      </div>
    );
  };

  const activeSlots = [
    { idx: 0 as const, country: countryA, accent: 'text-cyan-800 dark:text-cyan-200' },
    { idx: 1 as const, country: countryB, accent: 'text-amber-800 dark:text-amber-200' },
    ...(countryC
      ? [{ idx: 2 as const, country: countryC, accent: 'text-emerald-800 dark:text-emerald-200' }]
      : []),
  ];

  return (
    <PanelErrorBoundary title="Compare" resetKey={String(isOpen)}>
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="compare-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="true"
          aria-label="Side-by-side intelligence comparison"
          data-testid="compare-modal"
          className="atlas-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell"
          >
        {/* Header with Countries (up to 3) vs 2 Sectors mode toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows
              className="h-4 w-4 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Intelligence Comparison Studio
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Comparison mode"
              className="flex items-center rounded-lg bg-slate-900/[0.06] dark:bg-slate-950/65 p-0.5 border border-slate-900/10 dark:border-white/10"
            >
              <button
                type="button"
                data-testid="compare-mode-countries"
                aria-pressed={mode === 'countries'}
                onClick={() => setMode('countries')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === 'countries'
                    ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100 border border-cyan-600/35 dark:border-cyan-400/35'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-transparent'
                }`}
              >
                Countries (up to 3)
              </button>
              <button
                type="button"
                data-testid="compare-mode-sectors"
                aria-pressed={mode === 'sectors'}
                onClick={() => setMode('sectors')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === 'sectors'
                    ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100 border border-cyan-600/35 dark:border-cyan-400/35'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-transparent'
                }`}
              >
                <Layers className="h-3 w-3" aria-hidden="true" />
                <span>2 Sectors</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison modal"
              className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* MODE A: UP TO 3 COUNTRIES COMPARISON */}
        {mode === 'countries' && (
          <>
            <div className="grid grid-cols-1 gap-2.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.02] px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
              {/* Slot 1 */}
              <div className="flex items-center gap-2 min-w-0">
                {countryA && (
                  <CountryFlag
                    svgUrl={countryA.flagSvg}
                    pngUrl={countryA.flagPng}
                    alt={countryA.flagAlt}
                    iso2={countryA.cca2}
                    size="sm"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <label htmlFor="compare-slot-0" className="sr-only">
                    Select Country 1
                  </label>
                  <select
                    id="compare-slot-0"
                    value={isoA ?? ''}
                    onChange={(e) => onChangeSlot(0, e.target.value || null)}
                    className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-600 dark:focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="">Select Country 1…</option>
                    {sortedOptions.map((c) => (
                      <option key={c.cca3} value={c.cca3}>
                        {c.name} ({c.africaSubregion ?? c.subregion})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dedicated Swap Column */}
              <button
                type="button"
                onClick={onSwapSlots}
                disabled={!isoA && !isoB}
                aria-label="Swap Country 1 and Country 2"
                title="Swap Country 1 & 2"
                className="glass-interactive hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-40 shrink-0"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>

              {/* Slot 2 */}
              <div className="flex items-center gap-2 min-w-0">
                {countryB && (
                  <CountryFlag
                    svgUrl={countryB.flagSvg}
                    pngUrl={countryB.flagPng}
                    alt={countryB.flagAlt}
                    iso2={countryB.cca2}
                    size="sm"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <label htmlFor="compare-slot-1" className="sr-only">
                    Select Country 2
                  </label>
                  <select
                    id="compare-slot-1"
                    value={isoB ?? ''}
                    onChange={(e) => onChangeSlot(1, e.target.value || null)}
                    className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-600 dark:focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="">Select Country 2…</option>
                    {sortedOptions.map((c) => (
                      <option key={c.cca3} value={c.cca3}>
                        {c.name} ({c.africaSubregion ?? c.subregion})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Slot 3 */}
              <div className="flex items-center gap-2 min-w-0">
                {countryC && (
                  <CountryFlag
                    svgUrl={countryC.flagSvg}
                    pngUrl={countryC.flagPng}
                    alt={countryC.flagAlt}
                    iso2={countryC.cca2}
                    size="sm"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <label htmlFor="compare-slot-2" className="sr-only">
                    Optional Country 3
                  </label>
                  <select
                    id="compare-slot-2"
                    value={isoC ?? ''}
                    onChange={(e) => onChangeSlot(2, e.target.value || null)}
                    className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-600 dark:focus:border-cyan-400 focus:outline-none"
                  >
                    <option value="">+ Optional Country 3…</option>
                    {sortedOptions.map((c) => (
                      <option key={c.cca3} value={c.cca3}>
                        {c.name} ({c.africaSubregion ?? c.subregion})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Action Controls: Mobile Swap + Reset Selection */}
              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onSwapSlots}
                  disabled={!isoA && !isoB}
                  aria-label="Swap Country 1 and Country 2"
                  title="Swap Country 1 & 2"
                  className="glass-interactive flex sm:hidden h-8 items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Swap</span>
                </button>
                <button
                  type="button"
                  data-testid="compare-reset-btn"
                  onClick={onResetCompare}
                  disabled={!hasSelectedCountries}
                  aria-label="Reset comparison selection"
                  title="Clear selected countries"
                  className="glass-interactive flex h-8 items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-700 dark:hover:text-rose-200 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 atlas-scroll">
              {!countryA || !countryB ? (
                <div className="rounded-xl content-surface px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Select 2 or 3 nations above to compare live AI readiness, GDP, demographics, and sector structure side by side.
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                    Or launch an instant 3-nation global or regional benchmark:
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {(() => {
                      const validPinned = pinnedIso3s
                        .filter((iso) => Boolean(countriesByIso3[iso]))
                        .slice(0, 3);
                      if (validPinned.length < 2) return null;
                      const label = validPinned
                        .map((iso) => countriesByIso3[iso]?.name ?? iso)
                        .join(' · ');
                      return (
                        <button
                          key="pinned-preset"
                          type="button"
                          onClick={() =>
                            onSelectPreset([
                              validPinned[0]!,
                              validPinned[1]!,
                              validPinned[2] ?? null,
                            ])
                          }
                          className="glass-interactive rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-100 hover:bg-amber-500/22 whitespace-nowrap"
                        >
                          Pinned Desk: {label}
                        </button>
                      );
                    })()}
                    {QUICK_COMPARE_PRESETS.filter((preset) =>
                      preset.isos.every((iso) => !iso || Boolean(countriesByIso3[iso]))
                    ).map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onSelectPreset(preset.isos)}
                        className="glass-interactive rounded-lg border border-cyan-600/35 dark:border-cyan-400/30 bg-cyan-600/12 dark:bg-cyan-500/12 px-3.5 py-2 text-xs font-medium text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/22 whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {/* Key Indicators Table */}
                  <div className="overflow-x-auto rounded-xl content-surface">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-400">
                          <th className="px-4 py-2.5 font-medium">Indicator (World Bank / AI Index)</th>
                          {activeSlots.map((s) => (
                            <th
                              key={s.idx}
                              className={`px-4 py-2.5 font-display font-semibold text-right ${s.accent}`}
                            >
                              {s.country?.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
                        {metricRows.map((row) => (
                          <tr
                            key={row.label}
                            className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025] transition-colors"
                          >
                            <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                              {row.label}
                            </td>
                            {activeSlots.map((s) => {
                              const cell = row.vals[s.idx];
                              const isLeader = row.lead === s.idx;
                              return (
                                <td
                                  key={s.idx}
                                  className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                                    isLeader
                                      ? 'font-semibold text-slate-950 dark:text-white'
                                      : 'text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {cell.text === DATA_NA_LABEL ? (
                                    <span>{cell.text}</span>
                                  ) : (
                                    <AnimatedFormattedMetric
                                      value={cell.text}
                                      scopeKey={`${row.label}:${s.country?.cca3 ?? s.idx}`}
                                      durationMs={500}
                                      animateOnMount
                                    />
                                  )}
                                  {cell.year && cell.text !== DATA_NA_LABEL && (
                                    <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                                      ({cell.year})
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Age Structure Side-by-Side */}
                  <div>
                    <h3 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
                      Age Structure Comparison (0–14 / 15–64 / 65+)
                    </h3>
                    <div
                      className={`grid grid-cols-1 gap-3 ${countryC ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}
                    >
                      {renderAgeBar(countryA, indA)}
                      {renderAgeBar(countryB, indB)}
                      {countryC && renderAgeBar(countryC, indC)}
                    </div>
                  </div>

                  {/* Economic Sector Mix Comparison Chart */}
                  <div className="rounded-xl content-surface p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Economic Sector Mix Comparison (% of GDP)
                      </h3>
                      <div className="flex flex-wrap items-center gap-4 text-[11px]">
                        <span className="flex items-center gap-1.5 text-cyan-800 dark:text-cyan-200">
                          <span className="h-2.5 w-2.5 rounded-sm bg-cyan-500 dark:bg-cyan-400" />
                          {countryA.name}
                        </span>
                        <span className="flex items-center gap-1.5 text-amber-800 dark:text-amber-200">
                          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500 dark:bg-amber-400" />
                          {countryB.name}
                        </span>
                        {countryC && (
                          <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-200">
                            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                            {countryC.name}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={sectorCompareData}
                          margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
                        >
                          <CartesianGrid
                            stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.08)'}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="sector"
                            tick={{ fill: isLight ? '#334155' : '#CBD5E1', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => `${v}%`}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
                              border: isLight
                                ? '1px solid rgba(15,23,42,0.12)'
                                : '1px solid rgba(255,255,255,0.12)',
                              borderRadius: '10px',
                              fontSize: '12px',
                              color: isLight ? '#0F172A' : '#F1F5F9',
                            }}
                            formatter={(v: unknown) => [`${Number(v).toFixed(1)}% of GDP`, '']}
                          />
                          <Bar
                            dataKey="a"
                            name={countryA.name}
                            fill="#0284C7"
                            radius={[4, 4, 0, 0]}
                            isAnimationActive={false}
                          />
                          <Bar
                            dataKey="b"
                            name={countryB.name}
                            fill="#F59E0B"
                            radius={[4, 4, 0, 0]}
                            isAnimationActive={false}
                          />
                          {countryC && (
                            <Bar
                              dataKey="c"
                              name={countryC.name}
                              fill="#10B981"
                              radius={[4, 4, 0, 0]}
                              isAnimationActive={false}
                            />
                          )}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* MODE B: 2-SECTOR WORKFORCE & INTELLIGENCE COMPARISON */}
        {mode === 'sectors' && (
          <>
            <div className="grid grid-cols-1 gap-2.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.02] px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <div>
                <label
                  htmlFor="compare-sector-country"
                  className="mb-1 block text-[10.5px] font-medium text-slate-600 dark:text-slate-400"
                >
                  Country
                </label>
                <select
                  id="compare-sector-country"
                  value={sectorCountryIso3}
                  onChange={(e) => setSectorCountryIso3(e.target.value)}
                  className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-600 dark:focus:border-cyan-400 focus:outline-none"
                >
                  {sortedOptions.map((c) => (
                    <option key={c.cca3} value={c.cca3}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="compare-sector-a"
                  className="mb-1 block text-[10.5px] font-medium text-cyan-700 dark:text-cyan-300"
                >
                  Sector A
                </label>
                <select
                  id="compare-sector-a"
                  value={sectorA}
                  onChange={(e) => setSectorA(e.target.value as IndustrySectorId)}
                  className="w-full rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-white dark:bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
                >
                  {SECTOR_COMPARE_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="compare-sector-b"
                  className="mb-1 block text-[10.5px] font-medium text-amber-700 dark:text-amber-300"
                >
                  Sector B
                </label>
                <select
                  id="compare-sector-b"
                  value={sectorB}
                  onChange={(e) => setSectorB(e.target.value as IndustrySectorId)}
                  className="w-full rounded-lg border border-amber-500/40 bg-white dark:bg-slate-900/90 px-2.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
                >
                  {SECTOR_COMPARE_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end shrink-0">
                <button
                  type="button"
                  data-testid="compare-sectors-reset-btn"
                  onClick={() => {
                    setSectorCountryIso3(defaultSectorIso);
                    setSectorA('healthcare');
                    setSectorB('tech');
                  }}
                  disabled={!hasCustomSectorSelection}
                  aria-label="Reset sector comparison selection"
                  title="Restore default sector comparison"
                  className="glass-interactive flex h-[34px] items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-700 dark:hover:text-rose-200 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 atlas-scroll">
              {(errorWfA || errorWfB) && !loadingWfA && !loadingWfB && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <span>{errorWfA || errorWfB}</span>
                  {targetSectorCountry && (
                    <button
                      type="button"
                      onClick={() => {
                        onEnsureSectorWorkforce(targetSectorCountry, sectorA, true);
                        onEnsureSectorWorkforce(targetSectorCountry, sectorB, true);
                      }}
                      className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-500/25"
                    >
                      Retry Both Sectors
                    </button>
                  )}
                </div>
              )}

              {(loadingWfA || loadingWfB) && (!wfA || !wfB) ? (
                <div className="rounded-xl content-surface px-6 py-10 text-center">
                  <RefreshCw className="mx-auto h-5 w-5 animate-spin text-cyan-600 dark:text-cyan-400" />
                  <p className="mt-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Fetching live workforce, age bracket, wage, and AI exposure datasets for{' '}
                    {targetSectorCountry?.name ?? sectorCountryIso3} ({labelSectorA} vs. {labelSectorB})…
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl content-surface">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-400">
                          <th className="px-4 py-2.5 font-medium">
                            Workforce &amp; Sector Metric ({targetSectorCountry?.name ?? sectorCountryIso3})
                          </th>
                          <th className="px-4 py-2.5 font-display font-semibold text-cyan-800 dark:text-cyan-200 text-right">
                            {labelSectorA}
                          </th>
                          <th className="px-4 py-2.5 font-display font-semibold text-amber-800 dark:text-amber-200 text-right">
                            {labelSectorB}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
                        {[
                          {
                            label: 'Total Sector Workforce',
                            a:
                              wfA?.workforceScale.totalWorkersDisplay ||
                              (wfA?.workforceScale.totalWorkers !== null &&
                              wfA?.workforceScale.totalWorkers !== undefined
                                ? formatCompactNumber(wfA.workforceScale.totalWorkers)
                                : DATA_NA_LABEL),
                            b:
                              wfB?.workforceScale.totalWorkersDisplay ||
                              (wfB?.workforceScale.totalWorkers !== null &&
                              wfB?.workforceScale.totalWorkers !== undefined
                                ? formatCompactNumber(wfB.workforceScale.totalWorkers)
                                : DATA_NA_LABEL),
                          },
                          {
                            label: '% of National Labor Force',
                            a:
                              wfA?.workforceScale.pctOfLaborForce !== null &&
                              wfA?.workforceScale.pctOfLaborForce !== undefined
                                ? `${wfA.workforceScale.pctOfLaborForce.toFixed(1)}%`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.workforceScale.pctOfLaborForce !== null &&
                              wfB?.workforceScale.pctOfLaborForce !== undefined
                                ? `${wfB.workforceScale.pctOfLaborForce.toFixed(1)}%`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'YoY Employment Growth',
                            a:
                              wfA?.workforceScale.yoyEmploymentGrowthPct !== null &&
                              wfA?.workforceScale.yoyEmploymentGrowthPct !== undefined
                                ? `${wfA.workforceScale.yoyEmploymentGrowthPct >= 0 ? '+' : ''}${wfA.workforceScale.yoyEmploymentGrowthPct.toFixed(1)}%`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.workforceScale.yoyEmploymentGrowthPct !== null &&
                              wfB?.workforceScale.yoyEmploymentGrowthPct !== undefined
                                ? `${wfB.workforceScale.yoyEmploymentGrowthPct >= 0 ? '+' : ''}${wfB.workforceScale.yoyEmploymentGrowthPct.toFixed(1)}%`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'Median Worker Age',
                            a:
                              wfA?.ageDistribution.medianAge !== null &&
                              wfA?.ageDistribution.medianAge !== undefined
                                ? `${wfA.ageDistribution.medianAge.toFixed(1)} yrs`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.ageDistribution.medianAge !== null &&
                              wfB?.ageDistribution.medianAge !== undefined
                                ? `${wfB.ageDistribution.medianAge.toFixed(1)} yrs`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'Female / Male Split',
                            a:
                              wfA?.demographics.femalePct !== null &&
                              wfA?.demographics.femalePct !== undefined &&
                              wfA?.demographics.malePct !== null &&
                              wfA?.demographics.malePct !== undefined
                                ? `${wfA.demographics.femalePct.toFixed(0)}% F / ${wfA.demographics.malePct.toFixed(0)}% M`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.demographics.femalePct !== null &&
                              wfB?.demographics.femalePct !== undefined &&
                              wfB?.demographics.malePct !== null &&
                              wfB?.demographics.malePct !== undefined
                                ? `${wfB.demographics.femalePct.toFixed(0)}% F / ${wfB.demographics.malePct.toFixed(0)}% M`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'Median Annual Wage (USD)',
                            a: wfA?.demographics.medianAnnualWageUsd || DATA_NA_LABEL,
                            b: wfB?.demographics.medianAnnualWageUsd || DATA_NA_LABEL,
                          },
                          {
                            label: 'GDP Contribution (%)',
                            a:
                              wfA?.publicSectorIntelligence.gdpContributionPct !== null &&
                              wfA?.publicSectorIntelligence.gdpContributionPct !== undefined
                                ? `${wfA.publicSectorIntelligence.gdpContributionPct.toFixed(1)}%`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.publicSectorIntelligence.gdpContributionPct !== null &&
                              wfB?.publicSectorIntelligence.gdpContributionPct !== undefined
                                ? `${wfB.publicSectorIntelligence.gdpContributionPct.toFixed(1)}%`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'AI Adoption Score (/100)',
                            a:
                              wfA?.publicSectorIntelligence.aiAdoptionScore !== null &&
                              wfA?.publicSectorIntelligence.aiAdoptionScore !== undefined
                                ? `${wfA.publicSectorIntelligence.aiAdoptionScore.toFixed(0)} / 100`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.publicSectorIntelligence.aiAdoptionScore !== null &&
                              wfB?.publicSectorIntelligence.aiAdoptionScore !== undefined
                                ? `${wfB.publicSectorIntelligence.aiAdoptionScore.toFixed(0)} / 100`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'Automation Exposure (/100)',
                            a:
                              wfA?.publicSectorIntelligence.automationExposureScore !== null &&
                              wfA?.publicSectorIntelligence.automationExposureScore !== undefined
                                ? `${wfA.publicSectorIntelligence.automationExposureScore.toFixed(0)} / 100`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.publicSectorIntelligence.automationExposureScore !== null &&
                              wfB?.publicSectorIntelligence.automationExposureScore !== undefined
                                ? `${wfB.publicSectorIntelligence.automationExposureScore.toFixed(0)} / 100`
                                : DATA_NA_LABEL,
                          },
                          {
                            label: 'Remote Work Rate (%)',
                            a:
                              wfA?.publicSectorIntelligence.remoteWorkRatePct !== null &&
                              wfA?.publicSectorIntelligence.remoteWorkRatePct !== undefined
                                ? `${wfA.publicSectorIntelligence.remoteWorkRatePct.toFixed(0)}%`
                                : DATA_NA_LABEL,
                            b:
                              wfB?.publicSectorIntelligence.remoteWorkRatePct !== null &&
                              wfB?.publicSectorIntelligence.remoteWorkRatePct !== undefined
                                ? `${wfB.publicSectorIntelligence.remoteWorkRatePct.toFixed(0)}%`
                                : DATA_NA_LABEL,
                          },
                        ].map((row) => (
                          <tr
                            key={row.label}
                            className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025]"
                          >
                            <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                              {row.label}
                            </td>
                            <td
                              className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                                row.a === DATA_NA_LABEL
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : 'font-semibold text-slate-950 dark:text-white'
                              }`}
                            >
                              {row.a}
                            </td>
                            <td
                              className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                                row.b === DATA_NA_LABEL
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : 'font-semibold text-slate-950 dark:text-white'
                              }`}
                            >
                              {row.b}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {sectorAgeChartData.length > 0 && (
                    <div className="rounded-xl content-surface p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Workforce Age Distribution Overlay ({labelSectorA} vs. {labelSectorB})
                        </h3>
                        <span className="text-[11px] text-slate-500">% of Sector Workforce</span>
                      </div>
                      <div className="mt-3 h-48 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={sectorAgeChartData}
                            margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
                          >
                            <CartesianGrid
                              stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.08)'}
                              vertical={false}
                            />
                            <XAxis
                              dataKey="bracket"
                              tick={{ fill: isLight ? '#334155' : '#CBD5E1', fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `${v}%`}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
                                border: isLight
                                  ? '1px solid rgba(15,23,42,0.12)'
                                  : '1px solid rgba(255,255,255,0.12)',
                                borderRadius: '10px',
                                fontSize: '12px',
                                color: isLight ? '#0F172A' : '#F1F5F9',
                              }}
                              formatter={(v: unknown) => [`${Number(v).toFixed(1)}%`, '']}
                            />
                            <Bar
                              dataKey="a"
                              name={labelSectorA}
                              fill="#0284C7"
                              radius={[4, 4, 0, 0]}
                              isAnimationActive={false}
                            />
                            <Bar
                              dataKey="b"
                              name={labelSectorB}
                              fill="#F59E0B"
                              radius={[4, 4, 0, 0]}
                              isAnimationActive={false}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </PanelErrorBoundary>
  );
}
