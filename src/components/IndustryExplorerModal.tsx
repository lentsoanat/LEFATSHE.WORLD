import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  BatteryCharging,
  Briefcase,
  Building2,
  Car,
  CheckCircle2,
  Cpu,
  DollarSign,
  ExternalLink,
  Factory,
  Film,
  Flame,
  Globe2,
  GraduationCap,
  Hammer,
  HeartPulse,
  Layers,
  MapPin,
  Pickaxe,
  Plane,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Sprout,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CONTINENT_CATALOG, getRegionLabel } from '../data/continents';
import { INDUSTRY_SECTOR_CATALOG } from '../data/africaConstants';
import {
  INDUSTRY_CLUSTER_ORDER,
  getIndustryDeepCatalog,
  type IndustrialHubZone,
  type IndustryChampion,
  type IndustryClusterGroup,
  type SubIndustryDefinition,
} from '../data/industryIntelligence';
import type {
  CountryFullIndicators,
  CountryIndustrialSnapshot,
  CountryMetadata,
  CountryOverviewMetrics,
  CountrySectorReport,
  IndustrySectorId,
  RegionFocus,
  VisualTheme,
} from '../types/atlas';
import {
  DATA_NA_LABEL,
  formatCompactCurrency,
  formatSignedPercent,
} from '../utils/atlasMath';
import {
  buildCountryStructuralTruthReport,
  buildIndustrialTrajectorySeries,
  computeCountryIndustryMetrics,
  computeCountryIndustryStanding,
  rankCountriesForIndustry,
  snapshotFromIndicators,
  type IndustrializationStageId,
  type IndustryRankingSortKey,
  type RankedCountryIndustryRow,
} from '../utils/industryIntelligence';
import { BriefingMarkdown } from './BriefingMarkdown';
import { CountryFlag } from './CountryFlag';

export const SECTOR_ICON_MAP: Record<
  IndustrySectorId,
  React.ComponentType<{ className?: string }>
> = {
  all: Layers,
  tech: Cpu,
  healthcare: HeartPulse,
  manufacturing: Factory,
  finance: DollarSign,
  agriculture: Sprout,
  energy: Flame,
  mining: Pickaxe,
  ev: BatteryCharging,
  ice: Car,
  tourism: Plane,
  education: GraduationCap,
  construction: Building2,
  creative: Film,
  aerospace: Rocket,
  services: Briefcase,
};

type ExplorerViewTab = 'performers' | 'value-chain' | 'country-truth';

const SORT_OPTIONS: Array<{
  id: IndustryRankingSortKey;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    id: 'sales',
    label: 'Sales & Exports ($)',
    shortLabel: 'Sales / Exports',
    hint: 'Ranked by verified dollar export sales or national market expenditure',
  },
  {
    id: 'output',
    label: 'Domestic Output ($)',
    shortLabel: 'Output ($)',
    hint: 'Ranked by domestic sector value-added in current US dollars',
  },
  {
    id: 'industrialization',
    label: 'Industrialization Depth',
    shortLabel: 'Industrialization',
    hint: 'Ranked by structural industrialization score (0–100) or sector GDP/export intensity',
  },
  {
    id: 'growth',
    label: 'YoY Real Growth (%)',
    shortLabel: 'Real Growth',
    hint: 'Ranked by latest annual real value-added growth rate',
  },
  {
    id: 'productivity',
    label: 'Output / Worker ($)',
    shortLabel: 'Productivity',
    hint: 'Ranked by annual sector value-added generated per ILO worker',
  },
];

const STAGE_BADGE_CLASSES: Record<
  'emerald' | 'cyan' | 'sky' | 'indigo' | 'amber' | 'slate',
  string
> = {
  emerald:
    'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200',
  cyan: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-900 dark:text-cyan-200',
  sky: 'border-sky-500/35 bg-sky-500/12 text-sky-900 dark:text-sky-200',
  indigo:
    'border-indigo-500/35 bg-indigo-500/12 text-indigo-900 dark:text-indigo-200',
  amber: 'border-amber-500/35 bg-amber-500/12 text-amber-900 dark:text-amber-200',
  slate: 'border-slate-500/25 bg-slate-500/10 text-slate-700 dark:text-slate-300',
};

function formatRankedValue(
  row: RankedCountryIndustryRow,
  sortBy: IndustryRankingSortKey
): { main: string; sub: string } {
  switch (sortBy) {
    case 'sales':
      return {
        main: formatCompactCurrency(row.sales.value),
        sub: row.sales.year ? `${row.sales.label} (${row.sales.year})` : row.sales.label,
      };
    case 'output':
      return {
        main: formatCompactCurrency(row.output.value),
        sub: row.output.year ? `${row.output.label} (${row.output.year})` : row.output.label,
      };
    case 'industrialization': {
      const useScore =
        row.sectorId === 'all' ||
        row.sectorId === 'manufacturing' ||
        row.sectorId === 'ev' ||
        row.sectorId === 'ice';
      if (useScore && row.stage.industrializationScore !== null) {
        return {
          main: `${row.stage.industrializationScore.toFixed(1)} / 100`,
          sub: 'Industrialization Depth Score',
        };
      }
      return {
        main: row.share.value !== null ? `${row.share.value.toFixed(1)}%` : DATA_NA_LABEL,
        sub: row.share.label,
      };
    }
    case 'growth':
      return {
        main: formatSignedPercent(row.growth.value, 1),
        sub: row.growth.year ? `${row.growth.label} (${row.growth.year})` : row.growth.label,
      };
    case 'productivity':
      return {
        main: formatCompactCurrency(row.productivity.value),
        sub: row.productivity.label,
      };
  }
}

interface IndustryExplorerModalProps {
  isOpen: boolean;
  visualTheme: VisualTheme;
  initialSector: IndustrySectorId;
  initialSubSector?: string | null;
  initialCountryIso3?: string | null;
  initialRegionFocus: RegionFocus;
  countries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  indicatorsByIso3: Record<string, CountryFullIndicators>;
  industrySnapshotsByIso3: Record<string, CountryIndustrialSnapshot>;
  loadingSnapshots: boolean;
  sectorReports: Record<string, CountrySectorReport>;
  loadingSectorKeys: Record<string, boolean>;
  sectorErrors: Record<string, string | null>;
  onSelectSector: (sectorId: IndustrySectorId) => void;
  onSelectSubSector?: (subSectorId: string | null) => void;
  onEnsureGlobalCountries: () => void;
  onEnsureCountryIndicators: (iso3: string) => void;
  onRefreshSnapshots: () => void;
  onRequestSectorReport: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    worldBankContext: string,
    forceRefresh?: boolean,
    subSector?: SubIndustryDefinition | null
  ) => void;
  onOpenCountryOnMap: (
    country: CountryMetadata,
    sectorId: IndustrySectorId,
    subSectorId?: string | null
  ) => void;
  onClose: () => void;
}

export function IndustryExplorerModal({
  isOpen,
  visualTheme,
  initialSector,
  initialSubSector = null,
  initialCountryIso3 = null,
  initialRegionFocus,
  countries,
  countriesByIso3,
  overviewByIso3,
  indicatorsByIso3,
  industrySnapshotsByIso3,
  loadingSnapshots,
  sectorReports,
  loadingSectorKeys,
  sectorErrors,
  onSelectSector,
  onSelectSubSector,
  onEnsureGlobalCountries,
  onEnsureCountryIndicators,
  onRefreshSnapshots,
  onRequestSectorReport,
  onOpenCountryOnMap,
  onClose,
}: IndustryExplorerModalProps) {
  const [selectedSector, setSelectedSector] = useState<IndustrySectorId>(initialSector || 'manufacturing');
  const [scopeRegion, setScopeRegion] = useState<RegionFocus>(initialRegionFocus);
  const [sortBy, setSortBy] = useState<IndustryRankingSortKey>('sales');
  const [activeView, setActiveView] = useState<ExplorerViewTab>('performers');
  const [activeSubSectorId, setActiveSubSectorId] = useState<string | null>(initialSubSector);
  const [inspectedIso3, setInspectedIso3] = useState<string | null>(initialCountryIso3);
  const [sectorFilterQuery, setSectorFilterQuery] = useState('');
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<IndustrializationStageId | 'all'>('all');
  const [championScopeFilter, setChampionScopeFilter] = useState<'all' | 'africa' | 'global'>('all');

  const isLight = visualTheme === 'light';

  // Sync incoming sector when parent opens with a specific sector
  useEffect(() => {
    if (isOpen && initialSector) {
      setSelectedSector(initialSector);
    }
  }, [isOpen, initialSector]);

  useEffect(() => {
    if (isOpen && initialSubSector !== undefined) {
      setActiveSubSectorId(initialSubSector);
    }
  }, [isOpen, initialSubSector]);

  useEffect(() => {
    if (isOpen && initialCountryIso3) {
      setInspectedIso3(initialCountryIso3);
    }
  }, [isOpen, initialCountryIso3]);

  // Keep geographic ranking scope synchronized when reopening modal or inspecting a non-African nation
  useEffect(() => {
    if (!isOpen) return;
    if (initialCountryIso3) {
      const targetCountry = countriesByIso3[initialCountryIso3];
      if (targetCountry && !targetCountry.isSovereignAfrica && initialRegionFocus === 'africa') {
        setScopeRegion('global');
        return;
      }
    }
    setScopeRegion(initialRegionFocus);
  }, [isOpen, initialRegionFocus, initialCountryIso3, countriesByIso3]);

  // Ensure global countries metadata is hydrated whenever the studio opens so Global standings
  // and Global Benchmark corporate flags/drill-downs work seamlessly even from Africa scope.
  useEffect(() => {
    if (!isOpen) return;
    onEnsureGlobalCountries();
  }, [isOpen, onEnsureGlobalCountries]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleChangeSector = (next: IndustrySectorId) => {
    setSelectedSector(next);
    setActiveSubSectorId(null);
    onSelectSector(next);
    onSelectSubSector?.(null);
  };

  const handleChangeSubSector = (subId: string | null) => {
    setActiveSubSectorId(subId);
    onSelectSubSector?.(subId);
  };

  const deepCatalog = useMemo(() => getIndustryDeepCatalog(selectedSector), [selectedSector]);
  const sectorMeta = useMemo(
    () =>
      INDUSTRY_SECTOR_CATALOG.find((s) => s.id === selectedSector) ??
      INDUSTRY_SECTOR_CATALOG[0],
    [selectedSector]
  );

  const activeSubSector = useMemo(
    () => deepCatalog.subIndustries.find((s) => s.id === activeSubSectorId) ?? null,
    [deepCatalog, activeSubSectorId]
  );

  // Merge batch snapshots with any richer per-country indicators/overview already in memory
  const enrichedSnapshotsByIso3 = useMemo(() => {
    const out: Record<string, CountryIndustrialSnapshot> = { ...industrySnapshotsByIso3 };
    for (const c of countries) {
      const iso = c.cca3;
      const ind = indicatorsByIso3[iso];
      const ov = overviewByIso3[iso];
      if (ind || !out[iso]) {
        out[iso] = snapshotFromIndicators(ind, ov, out[iso]);
      }
    }
    return out;
  }, [countries, industrySnapshotsByIso3, indicatorsByIso3, overviewByIso3]);

  const rankedRows = useMemo(
    () =>
      rankCountriesForIndustry({
        countries,
        snapshotsByIso3: enrichedSnapshotsByIso3,
        sectorId: selectedSector,
        regionFocus: scopeRegion,
        subregion: 'All',
        sortBy,
      }),
    [countries, enrichedSnapshotsByIso3, selectedSector, scopeRegion, sortBy]
  );

  // Auto-select #1 leader for Country Truth tab if none picked yet
  const effectiveInspectedIso3 = useMemo(() => {
    if (inspectedIso3 && countriesByIso3[inspectedIso3]) return inspectedIso3;
    return rankedRows[0]?.iso3 ?? countries[0]?.cca3 ?? null;
  }, [inspectedIso3, countriesByIso3, rankedRows, countries]);

  useEffect(() => {
    if (isOpen && activeView === 'country-truth' && effectiveInspectedIso3) {
      onEnsureCountryIndicators(effectiveInspectedIso3);
    }
  }, [isOpen, activeView, effectiveInspectedIso3, onEnsureCountryIndicators]);

  const filteredTableRows = useMemo(() => {
    const q = countrySearchQuery.trim().toLowerCase();
    return rankedRows.filter((row) => {
      if (stageFilter !== 'all' && row.stage.id !== stageFilter) return false;
      if (!q) return true;
      return (
        row.country.name.toLowerCase().includes(q) ||
        row.iso3.toLowerCase().includes(q) ||
        (row.country.africaSubregion ?? row.country.subregion).toLowerCase().includes(q)
      );
    });
  }, [rankedRows, countrySearchQuery, stageFilter]);

  const groupedCatalogSectors = useMemo(() => {
    const q = sectorFilterQuery.trim().toLowerCase();
    const groups = new Map<IndustryClusterGroup, typeof INDUSTRY_SECTOR_CATALOG>();
    for (const grp of INDUSTRY_CLUSTER_ORDER) groups.set(grp, []);

    for (const item of INDUSTRY_SECTOR_CATALOG) {
      const deep = getIndustryDeepCatalog(item.id);
      if (q) {
        const matchesMain =
          item.label.toLowerCase().includes(q) ||
          item.shortLabel.toLowerCase().includes(q) ||
          item.scopeSummary.toLowerCase().includes(q);
        const matchesSub = deep.subIndustries.some(
          (sub) =>
            sub.label.toLowerCase().includes(q) || sub.summary.toLowerCase().includes(q)
        );
        if (!matchesMain && !matchesSub) continue;
      }
      groups.get(deep.cluster)?.push(item);
    }
    return groups;
  }, [sectorFilterQuery]);

  const filteredChampions = useMemo(() => {
    return deepCatalog.champions.filter((ch: IndustryChampion) => {
      if (championScopeFilter !== 'all' && ch.scope !== championScopeFilter) return false;
      if (activeSubSectorId && ch.subSectorId !== activeSubSectorId) return false;
      return true;
    });
  }, [deepCatalog.champions, championScopeFilter, activeSubSectorId]);

  const filteredHubs = useMemo(() => {
    return deepCatalog.hubs.filter((hub: IndustrialHubZone) => {
      if (championScopeFilter !== 'all' && hub.scope !== championScopeFilter) return false;
      if (activeSubSectorId && hub.subSectorId !== activeSubSectorId) return false;
      return true;
    });
  }, [deepCatalog.hubs, championScopeFilter, activeSubSectorId]);

  const inspectedCountry = effectiveInspectedIso3
    ? countriesByIso3[effectiveInspectedIso3] ?? null
    : null;

  const inspectedSnapshot = effectiveInspectedIso3
    ? enrichedSnapshotsByIso3[effectiveInspectedIso3] ?? null
    : null;

  const inspectedMetrics = useMemo(() => {
    if (!inspectedCountry) return null;
    return computeCountryIndustryMetrics(inspectedCountry, inspectedSnapshot, selectedSector);
  }, [inspectedCountry, inspectedSnapshot, selectedSector]);

  const inspectedTruth = useMemo(() => {
    if (!inspectedCountry) return null;
    return buildCountryStructuralTruthReport(
      inspectedCountry,
      inspectedSnapshot,
      selectedSector
    );
  }, [inspectedCountry, inspectedSnapshot, selectedSector]);

  const inspectedStanding = useMemo(() => {
    if (!effectiveInspectedIso3) return null;
    return computeCountryIndustryStanding({
      iso3: effectiveInspectedIso3,
      countries,
      snapshotsByIso3: enrichedSnapshotsByIso3,
      sectorId: selectedSector,
      regionFocus: inspectedCountry?.isSovereignAfrica ? 'africa' : scopeRegion,
      sortBy,
    });
  }, [
    effectiveInspectedIso3,
    countries,
    enrichedSnapshotsByIso3,
    selectedSector,
    inspectedCountry,
    scopeRegion,
    sortBy,
  ]);

  const inspectedTrajectory = useMemo(() => {
    if (!effectiveInspectedIso3) return [];
    return buildIndustrialTrajectorySeries(indicatorsByIso3[effectiveInspectedIso3]);
  }, [effectiveInspectedIso3, indicatorsByIso3]);

  if (!isOpen) return null;

  const podiumRows = rankedRows.slice(0, 3);
  const maxTopBarVal = Math.max(
    1,
    ...rankedRows.slice(0, 10).map((r) => Math.abs(r.sortValue))
  );

  const reportCacheKey = inspectedCountry
    ? `${inspectedCountry.cca3}:${selectedSector}:${activeSubSector?.id || 'all'}`
    : '';
  const fallbackReportKey = inspectedCountry
    ? `${inspectedCountry.cca3}:${selectedSector}`
    : '';
  const activeReport = activeSubSector
    ? sectorReports[reportCacheKey] ?? null
    : sectorReports[reportCacheKey] ?? sectorReports[fallbackReportKey] ?? null;
  const isLoadingReport = activeSubSector
    ? Boolean(loadingSectorKeys[reportCacheKey])
    : Boolean(loadingSectorKeys[reportCacheKey] || loadingSectorKeys[fallbackReportKey]);
  const activeReportError = activeSubSector
    ? sectorErrors[reportCacheKey] ?? null
    : sectorErrors[reportCacheKey] ?? sectorErrors[fallbackReportKey] ?? null;

  const openCountryTruth = (iso3: string) => {
    setInspectedIso3(iso3);
    setActiveView('country-truth');
    onEnsureCountryIndicators(iso3);
  };

  const ActiveSectorIcon = SECTOR_ICON_MAP[selectedSector] ?? Factory;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Industry and Industrialization Deep-Dive Studio"
      data-testid="industry-explorer-modal"
      className="atlas-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-[min(94dvh,920px)] w-full max-w-[1380px] flex-col overflow-hidden rounded-2xl border border-slate-900/15 dark:border-white/12 bg-white/95 dark:bg-[#0B1220]/95 text-slate-900 dark:text-slate-100 shadow-2xl">
        {/* TOP STUDIO HEADER */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/60 px-3.5 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
              <Factory className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold tracking-tight text-slate-950 dark:text-white sm:text-base">
                  Industry &amp; Industrialization Deep-Dive
                </h2>
                <span className="hidden font-mono text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300 sm:inline">
                  · World Bank WDI · ILO
                </span>
              </div>
              <p className="truncate text-[11.5px] text-slate-600 dark:text-slate-400">
                Compare best performers in sales, exports &amp; industrialization — then drill down into value chains and country truth
              </p>
            </div>
          </div>

          {/* Scope Selector + Refresh + Close */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="Regional ranking scope"
              className="flex items-center gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-1"
            >
              <button
                type="button"
                data-testid="industry-scope-africa"
                onClick={() => setScopeRegion('africa')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  scopeRegion === 'africa'
                    ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                }`}
              >
                Africa
              </button>
              <button
                type="button"
                data-testid="industry-scope-global"
                onClick={() => {
                  onEnsureGlobalCountries();
                  setScopeRegion('global');
                }}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  scopeRegion === 'global'
                    ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                }`}
              >
                <Globe2 className="h-3 w-3" aria-hidden="true" />
                <span>Global</span>
              </button>
              <select
                aria-label="Filter by specific continent"
                value={scopeRegion === 'africa' || scopeRegion === 'global' ? '' : scopeRegion}
                onChange={(e) => {
                  const val = e.target.value as RegionFocus | '';
                  if (!val) return;
                  onEnsureGlobalCountries();
                  setScopeRegion(val);
                }}
                className={`rounded-lg px-1.5 py-1 text-xs font-medium focus:outline-none ${
                  scopeRegion !== 'africa' && scopeRegion !== 'global'
                    ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950 font-semibold'
                    : 'bg-transparent text-slate-700 dark:text-slate-300'
                }`}
              >
                <option value="" disabled className="bg-white dark:bg-slate-900">
                  Continents…
                </option>
                {CONTINENT_CATALOG.filter((c) => c.id !== 'africa').map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {c.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onRefreshSnapshots}
              disabled={loadingSnapshots}
              title="Refresh live World Bank industrial & trade series"
              className="glass-interactive flex h-8 items-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingSnapshots ? 'animate-spin text-cyan-500' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {loadingSnapshots ? 'Loading…' : 'Sync'}
              </span>
            </button>

            <button
              type="button"
              data-testid="close-industry-explorer"
              onClick={onClose}
              aria-label="Close Industry Deep-Dive Studio"
              className="glass-interactive flex h-8 w-8 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* BODY: LEFT INDUSTRY RAIL + RIGHT DRILL-DOWN WORKSPACE */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Desktop Left Industry Rail */}
          <aside
            aria-label="Industry catalog"
            className="hidden w-64 shrink-0 flex-col border-r border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-slate-950/40 lg:flex"
          >
            <div className="p-3 border-b border-slate-900/10 dark:border-white/10">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Filter industries or sub-sectors"
                  value={sectorFilterQuery}
                  onChange={(e) => setSectorFilterQuery(e.target.value)}
                  placeholder="Filter industries…"
                  className="w-full rounded-xl border border-slate-900/10 dark:border-white/10 bg-white dark:bg-slate-900/80 py-1.5 pl-8 pr-7 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
                />
                {sectorFilterQuery && (
                  <button
                    type="button"
                    onClick={() => setSectorFilterQuery('')}
                    aria-label="Clear industry filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-3.5 atlas-scroll">
              {INDUSTRY_CLUSTER_ORDER.map((cluster) => {
                const items = groupedCatalogSectors.get(cluster) ?? [];
                if (items.length === 0) return null;
                return (
                  <div key={cluster}>
                    <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {cluster}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((sec) => {
                        const Icon = SECTOR_ICON_MAP[sec.id] ?? Factory;
                        const active = selectedSector === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            data-testid={`explorer-sector-${sec.id}`}
                            onClick={() => handleChangeSector(sec.id)}
                            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                              active
                                ? 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-950 dark:text-cyan-50 font-semibold'
                                : 'border border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                active
                                  ? 'text-cyan-700 dark:text-cyan-300'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            />
                            <span className="truncate">{sec.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Mobile Horizontal Sector Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2 lg:hidden no-scrollbar">
            {INDUSTRY_SECTOR_CATALOG.map((sec) => {
              const Icon = SECTOR_ICON_MAP[sec.id] ?? Factory;
              const active = selectedSector === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  data-testid={`mobile-explorer-sector-${sec.id}`}
                  onClick={() => handleChangeSector(sec.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                    active
                      ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-50 font-semibold'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span>{sec.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* MAIN RIGHT WORKSPACE */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Industry Context Banner + 3 Drill-Down Layer Tabs */}
            <div className="border-b border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.015] px-3.5 pt-2.5 pb-0 sm:px-6 sm:pt-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ActiveSectorIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white sm:text-lg">
                      {sectorMeta.label}
                    </h3>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      · {getRegionLabel(scopeRegion)} · {rankedRows.length} Ranked Economies
                    </span>
                  </div>
                  <p className="mt-1 max-w-4xl line-clamp-2 sm:line-clamp-none text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    <strong className="font-semibold text-cyan-800 dark:text-cyan-300">
                      Ground Truth:{' '}
                    </strong>
                    {deepCatalog.truthThesis}
                  </p>
                </div>
              </div>

              {/* 3 Progressive Drill-Down Tabs */}
              <div
                role="tablist"
                aria-label="Industry drill-down layers"
                className="mt-2.5 flex gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {[
                  {
                    id: 'performers' as const,
                    label: '1. Best Performers & Sales',
                    badge: `${rankedRows.length}`,
                  },
                  {
                    id: 'value-chain' as const,
                    label: '2. Sub-Industries, Value Chain & Champions',
                    badge: `${deepCatalog.subIndustries.length} Sub-Sectors`,
                  },
                  {
                    id: 'country-truth' as const,
                    label: `3. Country Truth Drill-Down${inspectedCountry ? ` (${inspectedCountry.name})` : ''}`,
                    badge: 'Deep Audit',
                  },
                ].map((tab) => {
                  const active = activeView === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`explorer-tab-${tab.id}`}
                      onClick={() => setActiveView(tab.id)}
                      className={`flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-cyan-500 text-cyan-800 dark:text-cyan-200 bg-cyan-500/[0.07]'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                          active
                            ? 'bg-cyan-500/20 text-cyan-900 dark:text-cyan-100'
                            : 'bg-slate-900/[0.06] dark:bg-white/[0.07] text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SCROLLABLE TAB CONTENT */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 atlas-scroll">
              {/* ========================================================= */}
              {/* TAB 1: BEST PERFORMERS LEADERBOARD (SALES & INDUSTRIAL.)  */}
              {/* ========================================================= */}
              {activeView === 'performers' && (
                <>
                  {/* Sort Metric Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.025] p-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Rank Best Performers By
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {SORT_OPTIONS.find((o) => o.id === sortBy)?.hint}
                      </div>
                    </div>
                    <div
                      role="group"
                      aria-label="Sort industry leaderboard by metric"
                      className="flex flex-wrap gap-1.5"
                    >
                      {SORT_OPTIONS.map((opt) => {
                        const active = sortBy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`sort-by-${opt.id}`}
                            onClick={() => setSortBy(opt.id)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-cyan-500/50 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50'
                                : 'border-slate-900/10 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Loading Skeleton */}
                  {loadingSnapshots && rankedRows.length === 0 ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="h-44 animate-pulse rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04]"
                        />
                      ))}
                    </div>
                  ) : rankedRows.length === 0 ? (
                    <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-8 text-center">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        No countries in {getRegionLabel(scopeRegion)} have published observations for this specific metric yet.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Try switching the ranking dimension above (e.g., Domestic Output $ or Industrialization Depth) or switching to Global view.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* TOP 3 PODIUM CHAMPIONS */}
                      <section aria-label="Top 3 industry performers">
                        <div className="mb-2.5 flex items-center justify-between">
                          <h4 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                            <Award className="h-4 w-4 text-amber-500" aria-hidden="true" />
                            <span>
                              Top Performers in {getRegionLabel(scopeRegion)} ·{' '}
                              {SORT_OPTIONS.find((s) => s.id === sortBy)?.shortLabel}
                            </span>
                          </h4>
                          <button
                            type="button"
                            onClick={() => setActiveView('value-chain')}
                            className="flex items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                          >
                            <span>See Flagship Companies &amp; Sub-Sectors</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          {podiumRows.map((row, idx) => {
                            const formatted = formatRankedValue(row, sortBy);
                            const medalColors = [
                              'border-amber-500/45 bg-gradient-to-br from-amber-500/12 via-transparent to-transparent',
                              'border-slate-400/40 bg-gradient-to-br from-slate-400/10 via-transparent to-transparent',
                              'border-orange-500/35 bg-gradient-to-br from-orange-500/10 via-transparent to-transparent',
                            ];
                            const medalLabels = ['#1 Leader', '#2 Runner-Up', '#3 Performer'];
                            const domesticChamp = deepCatalog.champions.find(
                              (ch) => ch.iso3 === row.iso3
                            );

                            return (
                              <div
                                key={row.iso3}
                                data-testid={`podium-card-${idx + 1}`}
                                className={`flex flex-col justify-between rounded-2xl border p-4 ${medalColors[idx]}`}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="shrink-0 whitespace-nowrap rounded-full border border-slate-900/12 dark:border-white/15 bg-white/80 dark:bg-slate-900/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                                      {medalLabels[idx]}
                                    </span>
                                    <span
                                      className={`truncate rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${STAGE_BADGE_CLASSES[row.stage.tone]}`}
                                    >
                                      {row.stage.shortBadge}
                                    </span>
                                  </div>

                                  <div className="mt-3 flex items-center gap-2.5">
                                    <CountryFlag
                                      svgUrl={row.country.flagSvg}
                                      pngUrl={row.country.flagPng}
                                      alt={row.country.flagAlt}
                                      iso2={row.country.cca2}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <div className="truncate font-display text-base font-bold text-slate-950 dark:text-white">
                                        {row.country.name}
                                      </div>
                                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                        {row.country.africaSubregion ?? row.country.subregion}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-slate-950/45 p-3">
                                    <div className="font-mono text-xl font-bold text-slate-950 dark:text-white tabular-nums">
                                      {formatted.main}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                      {formatted.sub}
                                    </div>
                                    <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-900/10 dark:border-white/10 pt-2 text-[11px]">
                                      <div className="truncate">
                                        <span className="text-slate-500">Output: </span>
                                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                                          {row.output.value !== null ? formatCompactCurrency(row.output.value) : '—'}
                                        </span>
                                      </div>
                                      <div className="truncate">
                                        <span className="text-slate-500">Growth: </span>
                                        <span
                                          className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                                            row.growth.value === null
                                              ? 'text-slate-400 dark:text-slate-500'
                                              : row.growth.value >= 0
                                                ? 'text-emerald-700 dark:text-emerald-300'
                                                : 'text-amber-700 dark:text-amber-300'
                                          }`}
                                        >
                                          {row.growth.value !== null ? formatSignedPercent(row.growth.value, 1) : '—'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {domesticChamp && (
                                    <div className="mt-2.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                                      <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                                        Flagship:{' '}
                                      </span>
                                      {domesticChamp.name}
                                    </div>
                                  )}
                                </div>

                                <div className="mt-3 flex items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    data-testid={`inspect-truth-${row.iso3}`}
                                    onClick={() => openCountryTruth(row.iso3)}
                                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 transition-colors"
                                  >
                                    <span>Drill Into Truth</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenCountryOnMap(row.country, selectedSector)}
                                    title={`Fly to ${row.country.name} on the Atlas`}
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
                                  >
                                    <MapPin className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* TOP 10 VISUAL SCALE COMPARISON BARS */}
                      <section
                        aria-label="Top 10 visual comparison"
                        className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                            Top 10 Scale Distribution ({SORT_OPTIONS.find((s) => s.id === sortBy)?.label})
                          </h4>
                          <span className="text-[11px] text-slate-500">
                            Click any bar to inspect structural truth &amp; bottlenecks
                          </span>
                        </div>
                        <div className="space-y-2">
                          {rankedRows.slice(0, 10).map((row) => {
                            const formatted = formatRankedValue(row, sortBy);
                            const pctWidth = Math.max(
                              3,
                              Math.min(100, (Math.abs(row.sortValue) / maxTopBarVal) * 100)
                            );
                            return (
                              <button
                                key={row.iso3}
                                type="button"
                                onClick={() => openCountryTruth(row.iso3)}
                                className="group flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] transition-colors"
                              >
                                <span className="w-6 shrink-0 font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                  #{row.rank}
                                </span>
                                <div className="flex w-28 shrink-0 items-center gap-2 min-w-0 sm:w-44">
                                  <CountryFlag
                                    svgUrl={row.country.flagSvg}
                                    pngUrl={row.country.flagPng}
                                    alt={row.country.flagAlt}
                                    iso2={row.country.cca2}
                                    size="xs"
                                  />
                                  <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-cyan-700 dark:group-hover:text-cyan-300">
                                    {row.country.name}
                                  </span>
                                </div>
                                <div className="flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800/90 h-2.5">
                                  <div
                                    style={{ width: `${pctWidth}%` }}
                                    className="h-full rounded-full bg-gradient-to-r from-cyan-600 to-emerald-400"
                                  />
                                </div>
                                <span className="w-20 sm:w-24 shrink-0 text-right font-mono text-xs font-bold text-slate-950 dark:text-white tabular-nums">
                                  {formatted.main}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* FULL SEARCHABLE & STAGE-FILTERABLE LEADERBOARD TABLE */}
                      <section aria-label="Full country industry leaderboard">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="relative flex-1 min-w-[210px] max-w-xs">
                            <Search
                              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                              aria-hidden="true"
                            />
                            <input
                              type="text"
                              aria-label="Search country in leaderboard"
                              value={countrySearchQuery}
                              onChange={(e) => setCountrySearchQuery(e.target.value)}
                              placeholder="Search country in leaderboard…"
                              className="w-full rounded-xl border border-slate-900/10 dark:border-white/10 bg-white dark:bg-slate-900/80 py-1.5 pl-8 pr-7 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
                            />
                            {countrySearchQuery && (
                              <button
                                type="button"
                                aria-label="Clear country search"
                                onClick={() => setCountrySearchQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            {(
                              [
                                { id: 'all', label: 'All Stages' },
                                { id: 'advanced-industrial', label: 'Advanced Industrial' },
                                { id: 'diversified-manufacturer', label: 'Mfg Hub' },
                                { id: 'emerging-industrializer', label: 'Emerging' },
                                { id: 'extractive-exporter', label: 'Extractive' },
                                { id: 'service-led', label: 'Service-Led' },
                                { id: 'agrarian-base', label: 'Early Industrial' },
                              ] as const
                            ).map((pill) => (
                              <button
                                key={pill.id}
                                type="button"
                                onClick={() => setStageFilter(pill.id)}
                                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                                  stageFilter === pill.id
                                    ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-100 font-semibold'
                                    : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                                }`}
                              >
                                {pill.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="overflow-x-auto rounded-2xl border border-slate-900/10 dark:border-white/10">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] text-[11px] text-slate-600 dark:text-slate-400">
                                <th className="px-3 py-2.5 font-semibold">#</th>
                                <th className="px-3 py-2.5 font-semibold">Country &amp; Structural Stage</th>
                                <th className="px-3 py-2.5 text-right font-semibold">
                                  {deepCatalog.salesMetricTitle}
                                </th>
                                <th className="px-3 py-2.5 text-right font-semibold">
                                  {deepCatalog.outputMetricTitle}
                                </th>
                                <th className="px-3 py-2.5 text-right font-semibold">
                                  {deepCatalog.shareMetricTitle}
                                </th>
                                <th className="px-3 py-2.5 text-right font-semibold">YoY Growth</th>
                                <th className="px-3 py-2.5 text-right font-semibold">Output / Worker</th>
                                <th className="px-3 py-2.5 text-right font-semibold">Drill-Down</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
                              {filteredTableRows.slice(0, 60).map((row) => (
                                <tr
                                  key={row.iso3}
                                  tabIndex={0}
                                  role="button"
                                  aria-label={`Inspect structural truth for ${row.country.name}`}
                                  className="hover:bg-cyan-500/[0.06] focus-visible:bg-cyan-500/[0.10] focus-visible:outline-none cursor-pointer transition-colors"
                                  onClick={() => openCountryTruth(row.iso3)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openCountryTruth(row.iso3);
                                    }
                                  }}
                                >
                                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-500 tabular-nums">
                                    {row.rank}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex items-center gap-2.5">
                                      <CountryFlag
                                        svgUrl={row.country.flagSvg}
                                        pngUrl={row.country.flagPng}
                                        alt={row.country.flagAlt}
                                        iso2={row.country.cca2}
                                        size="xs"
                                      />
                                      <div className="min-w-0">
                                        <div className="font-semibold text-slate-950 dark:text-white">
                                          {row.country.name}
                                        </div>
                                        <span
                                          className={`mt-0.5 inline-block rounded-full border px-1.5 py-0 text-[10px] font-medium ${STAGE_BADGE_CLASSES[row.stage.tone]}`}
                                        >
                                          {row.stage.shortBadge}
                                          {row.stage.industrializationScore !== null
                                            ? ` · ${row.stage.industrializationScore.toFixed(0)}/100`
                                            : ''}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                  <td
                                    className="px-3 py-2.5 text-right font-mono font-semibold text-slate-950 dark:text-white tabular-nums"
                                    title={row.sales.provenance}
                                  >
                                    <div>{formatCompactCurrency(row.sales.value)}</div>
                                    {row.sales.year && (
                                      <div className="text-[10px] font-normal text-slate-500">
                                        {row.sales.year}
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className="px-3 py-2.5 text-right font-mono text-slate-800 dark:text-slate-200 tabular-nums"
                                    title={row.output.provenance}
                                  >
                                    <div>{formatCompactCurrency(row.output.value)}</div>
                                    {row.output.year && (
                                      <div className="text-[10px] text-slate-500">
                                        {row.output.year}
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className="px-3 py-2.5 text-right font-mono text-slate-800 dark:text-slate-200 tabular-nums"
                                    title={row.share.provenance}
                                  >
                                    {row.share.value !== null
                                      ? `${row.share.value.toFixed(1)}%`
                                      : DATA_NA_LABEL}
                                  </td>
                                  <td
                                    className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                                      row.growth.value === null
                                        ? 'text-slate-500'
                                        : row.growth.value >= 0
                                          ? 'text-emerald-700 dark:text-emerald-300'
                                          : 'text-amber-700 dark:text-amber-300'
                                    }`}
                                    title={row.growth.provenance}
                                  >
                                    {formatSignedPercent(row.growth.value, 1)}
                                  </td>
                                  <td
                                    className="px-3 py-2.5 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums"
                                    title={row.productivity.provenance}
                                  >
                                    {formatCompactCurrency(row.productivity.value)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-2 py-1 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200">
                                      <span>Truth</span>
                                      <ArrowRight className="h-3 w-3" />
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    </>
                  )}
                </>
              )}

              {/* ========================================================= */}
              {/* TAB 2: SUB-INDUSTRIES, VALUE CHAIN & REVENUE CHAMPIONS    */}
              {/* ========================================================= */}
              {activeView === 'value-chain' && (
                <>
                  {/* 3-Stage Value Chain Economics Map */}
                  <section
                    aria-label="Industry value chain economics"
                    className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.025] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Where Value Lives: Upstream vs. Midstream vs. Downstream Capture
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          Typical end-product value-chain distribution — illustrating why raw extraction without midstream processing traps income
                        </p>
                      </div>
                    </div>

                    {/* Proportional Value Capture Bar */}
                    <div className="mt-3.5 flex h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      {deepCatalog.valueChain.map((vc, idx) => {
                        const colors = ['#F59E0B', '#06B6D4', '#10B981'];
                        return (
                          <div
                            key={vc.stage}
                            style={{
                              width: `${vc.typicalValueSharePct}%`,
                              backgroundColor: colors[idx],
                            }}
                            title={`${vc.stage}: ~${vc.typicalValueSharePct}% typical value capture`}
                          />
                        );
                      })}
                    </div>

                    <div className="mt-3.5 grid gap-3 md:grid-cols-3">
                      {deepCatalog.valueChain.map((vc, idx) => {
                        const stageColors = [
                          'border-amber-500/35 bg-amber-500/[0.06]',
                          'border-cyan-500/35 bg-cyan-500/[0.06]',
                          'border-emerald-500/35 bg-emerald-500/[0.06]',
                        ];
                        return (
                          <div
                            key={vc.stage}
                            className={`rounded-xl border p-3.5 ${stageColors[idx]}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                {idx + 1}. {vc.stage}
                              </span>
                              <span className="font-mono text-xs font-bold text-slate-950 dark:text-white">
                                ~{vc.typicalValueSharePct}% Value Share
                              </span>
                            </div>
                            <div className="mt-1.5 font-display text-xs font-semibold text-slate-950 dark:text-white">
                              {vc.title}
                            </div>
                            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                              {vc.activities}
                            </p>
                            <p className="mt-2 border-t border-slate-900/10 dark:border-white/10 pt-2 text-[11px] leading-snug text-slate-700 dark:text-slate-300">
                              <strong className="font-semibold">Reality Check: </strong>
                              {vc.realityNote}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Granular Sub-Industry Drill-Down Cards */}
                  <section aria-label="Granular sub-industries">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Granular Sub-Industries ({deepCatalog.subIndustries.length})
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Click a sub-industry to filter flagship corporate champions and industrial corridors below
                        </p>
                      </div>
                      {activeSubSectorId && (
                        <button
                          type="button"
                          onClick={() => handleChangeSubSector(null)}
                          className="rounded-lg border border-slate-900/12 dark:border-white/12 px-2.5 py-1 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                        >
                          Show All Sub-Industries
                        </button>
                      )}
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {deepCatalog.subIndustries.map((sub) => {
                        const selected = activeSubSectorId === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            data-testid={`subsector-card-${sub.id}`}
                            onClick={() =>
                              handleChangeSubSector(selected ? null : sub.id)
                            }
                            className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                              selected
                                ? 'border-cyan-500/60 bg-cyan-500/12 shadow-md'
                                : 'border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.025] hover:border-cyan-500/35'
                            }`}
                          >
                            <div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-display text-xs font-bold text-slate-950 dark:text-white sm:text-sm">
                                  {sub.label}
                                </span>
                                <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-800 dark:text-cyan-200">
                                  {sub.stage}
                                </span>
                              </div>
                              <div className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                {sub.marginProfile}
                              </div>
                              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                {sub.summary}
                              </p>
                            </div>
                            <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-2 text-[11px] text-slate-700 dark:text-slate-300">
                              <strong className="text-slate-950 dark:text-white">
                                Key Industrial Unlock:{' '}
                              </strong>
                              {sub.keyUnlock}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Verified Public Corporate & State Revenue Champions */}
                  <section aria-label="Flagship revenue and industrial champions">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Verified Revenue &amp; Industrialization Champions
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Audited public companies, sovereign champions, and anchor operators with cited filings
                        </p>
                      </div>
                      <div className="flex items-center gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-1">
                        {(
                          [
                            { id: 'all', label: 'Africa + Global' },
                            { id: 'africa', label: 'Africa Leaders' },
                            { id: 'global', label: 'Global Benchmarks' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setChampionScopeFilter(f.id)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                              championScopeFilter === f.id
                                ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredChampions.length === 0 ? (
                      <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-5 text-center text-xs text-slate-600 dark:text-slate-400">
                        <p>
                          No standalone corporate filings are pinned strictly to this sub-filter yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            handleChangeSubSector(null);
                            setChampionScopeFilter('all');
                          }}
                          className="mt-2 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-3 py-1 font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20"
                        >
                          Show All {sectorMeta.shortLabel} Champions
                        </button>
                      </div>
                    ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {filteredChampions.map((champ) => {
                        const champCountry = countriesByIso3[champ.iso3];
                        return (
                          <div
                            key={champ.id}
                            className="flex flex-col justify-between rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/85 dark:bg-white/[0.03] p-4"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {champCountry && (
                                    <CountryFlag
                                      svgUrl={champCountry.flagSvg}
                                      pngUrl={champCountry.flagPng}
                                      alt={champCountry.flagAlt}
                                      iso2={champCountry.cca2}
                                      size="xs"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-display text-sm font-bold text-slate-950 dark:text-white">
                                      {champ.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {champ.countryName} · {champ.role}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                    champ.scope === 'africa'
                                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                                      : 'border-sky-500/35 bg-sky-500/12 text-sky-800 dark:text-sky-200'
                                  }`}
                                >
                                  {champ.scope === 'africa' ? 'Africa Leader' : 'Global Benchmark'}
                                </span>
                              </div>

                              <div className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/50 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100">
                                {champ.scaleHeadline}
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                              <a
                                href={champ.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                              >
                                <span>{champ.sourceLabel}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              {champCountry && (
                                <button
                                  type="button"
                                  onClick={() => openCountryTruth(champ.iso3)}
                                  className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-600 dark:hover:text-cyan-300"
                                >
                                  <span>Inspect {champ.countryName}</span>
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    )}

                    {/* Industrial Hubs & Special Economic Zones */}
                    {filteredHubs.length > 0 && (
                      <div className="mt-5">
                        <h5 className="mb-2.5 flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          <Hammer className="h-3.5 w-3.5 text-cyan-500" />
                          <span>Anchor Industrial Zones, Ports &amp; Production Corridors</span>
                        </h5>
                        <div className="grid gap-3 md:grid-cols-3">
                          {filteredHubs.map((hub) => {
                            const hasCountry = Boolean(countriesByIso3[hub.iso3]);
                            return (
                              <button
                                key={hub.id}
                                type="button"
                                disabled={!hasCountry}
                                onClick={() => hasCountry && openCountryTruth(hub.iso3)}
                                className={`group rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.02] p-3.5 text-left transition-colors ${
                                  hasCountry
                                    ? 'hover:border-cyan-500/45 hover:bg-cyan-500/[0.05] cursor-pointer'
                                    : 'cursor-default'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-xs font-bold text-slate-950 dark:text-white group-hover:text-cyan-700 dark:group-hover:text-cyan-300 transition-colors">
                                    {hub.name}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0">
                                    <span>{hub.countryName}</span>
                                    {hasCountry && (
                                      <ArrowUpRight className="h-3 w-3 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                                    )}
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                  {hub.specialization}
                                </div>
                                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                                  {hub.whyItMatters}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* ========================================================= */}
              {/* TAB 3: COUNTRY STRUCTURAL TRUTH DRILL-DOWN                */}
              {/* ========================================================= */}
              {activeView === 'country-truth' && (!inspectedCountry || !inspectedTruth || !inspectedMetrics) && (
                <section className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.025] p-6 text-center space-y-3">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {loadingSnapshots
                      ? 'Loading verified country industrial benchmarks…'
                      : 'Select a country to inspect its structural sector truth'}
                  </div>
                  <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-slate-400">
                    Pick any country from the Best Performers table or switch back to the rankings tab to drill into sales, output, and value-chain readiness.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView('performers')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
                  >
                    <span>Browse Best Performers</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </section>
              )}

              {activeView === 'country-truth' && inspectedCountry && inspectedTruth && inspectedMetrics && (
                <>
                  {/* Country Switcher + Peer Rank Standing Header */}
                  <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 via-transparent to-emerald-500/10 p-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <CountryFlag
                        svgUrl={inspectedCountry.flagSvg}
                        pngUrl={inspectedCountry.flagPng}
                        alt={inspectedCountry.flagAlt}
                        iso2={inspectedCountry.cca2}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                            {inspectedCountry.name}
                          </h4>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STAGE_BADGE_CLASSES[inspectedTruth.stage.tone]}`}
                          >
                            {inspectedTruth.stage.badge}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                          {inspectedStanding?.regionalRank && (
                            <span>
                              <strong className="font-mono text-cyan-800 dark:text-cyan-300">
                                #{inspectedStanding.regionalRank}
                              </strong>{' '}
                              of {inspectedStanding.regionalTotal} in{' '}
                              {inspectedCountry.isSovereignAfrica
                                ? 'Africa'
                                : getRegionLabel(scopeRegion)}
                            </span>
                          )}
                          {inspectedStanding?.globalRank && (
                            <span>
                              ·{' '}
                              <strong className="font-mono text-emerald-800 dark:text-emerald-300">
                                #{inspectedStanding.globalRank}
                              </strong>{' '}
                              of {inspectedStanding.globalTotal} Globally (
                              {SORT_OPTIONS.find((s) => s.id === sortBy)?.shortLabel})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Inspect another country"
                        value={inspectedCountry.cca3}
                        onChange={(e) => openCountryTruth(e.target.value)}
                        className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-cyan-500 focus:outline-none"
                      >
                        {(rankedRows.length > 0 ? rankedRows.map((r) => r.country) : countries).map(
                          (c) => (
                            <option key={c.cca3} value={c.cca3}>
                              {c.name} ({c.cca3})
                            </option>
                          )
                        )}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenCountryOnMap(inspectedCountry, selectedSector, activeSubSectorId)
                        }
                        className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>Open in Country Drawer</span>
                      </button>
                    </div>
                  </section>

                  {/* 4 Provenanced Sector Performance Cards */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {[
                      {
                        metric: inspectedMetrics.sales,
                        formatted: formatCompactCurrency(inspectedMetrics.sales.value),
                      },
                      {
                        metric: inspectedMetrics.output,
                        formatted: formatCompactCurrency(inspectedMetrics.output.value),
                      },
                      {
                        metric: inspectedMetrics.share,
                        formatted:
                          inspectedMetrics.share.value !== null
                            ? `${inspectedMetrics.share.value.toFixed(1)}%`
                            : DATA_NA_LABEL,
                      },
                      {
                        metric: inspectedMetrics.productivity,
                        formatted: formatCompactCurrency(inspectedMetrics.productivity.value),
                      },
                    ].map(({ metric, formatted }) => (
                      <div
                        key={metric.label}
                        className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/85 dark:bg-white/[0.03] p-3.5"
                      >
                        <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {metric.label}
                        </div>
                        <div className="mt-1 font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                          {formatted}
                        </div>
                        <div className="mt-1 text-[10px] font-mono text-slate-500">
                          {metric.provenance}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Beneficiation & Value-Capture Truth Card */}
                  <section className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.025] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          The Structural Truth: Processed Manufactures vs. Raw Extractive Exports
                        </h5>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                          {inspectedTruth.verdictSummary}
                        </p>
                      </div>
                      {inspectedTruth.stage.industrializationScore !== null && (
                        <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/12 px-3 py-1.5 text-right">
                          <div className="text-[10px] font-semibold uppercase text-cyan-800 dark:text-cyan-200">
                            Industrialization Score
                          </div>
                          <div className="font-mono text-base font-bold text-slate-950 dark:text-white">
                            {inspectedTruth.stage.industrializationScore.toFixed(1)} / 100
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Visual Beneficiation Split */}
                    {(inspectedTruth.beneficiation.processedManufacturesPct !== null ||
                      inspectedTruth.beneficiation.rawExtractivePct !== null) && (
                      <div className="mt-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-emerald-700 dark:text-emerald-300">
                            Processed Manufactures:{' '}
                            <strong>
                              {inspectedTruth.beneficiation.processedManufacturesPct !== null
                                ? `${inspectedTruth.beneficiation.processedManufacturesPct.toFixed(1)}%`
                                : 'N/A'}
                            </strong>
                            {inspectedTruth.beneficiation.highTechOfMfgPct !== null
                              ? ` (${inspectedTruth.beneficiation.highTechOfMfgPct.toFixed(1)}% High-Tech)`
                              : ''}
                          </span>
                          {inspectedTruth.beneficiation.rawFoodPct !== null && (
                            <span className="font-medium text-sky-700 dark:text-sky-300">
                              Food &amp; Agri:{' '}
                              <strong>
                                {inspectedTruth.beneficiation.rawFoodPct.toFixed(1)}%
                              </strong>
                            </span>
                          )}
                          <span className="font-medium text-amber-700 dark:text-amber-300">
                            Raw Fuel + Ores/Metals:{' '}
                            <strong>
                              {inspectedTruth.beneficiation.rawExtractivePct !== null
                                ? `${inspectedTruth.beneficiation.rawExtractivePct.toFixed(1)}%`
                                : 'N/A'}
                            </strong>
                          </span>
                        </div>
                        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            style={{
                              width: `${Math.min(100, inspectedTruth.beneficiation.processedManufacturesPct ?? 0)}%`,
                            }}
                            className="bg-emerald-500"
                            title="Manufactured exports (% of merchandise)"
                          />
                          <div
                            style={{
                              width: `${Math.min(100, inspectedTruth.beneficiation.rawFoodPct ?? 0)}%`,
                            }}
                            className="bg-sky-500"
                            title="Food & agricultural exports (% of merchandise)"
                          />
                          <div
                            style={{
                              width: `${Math.min(100, inspectedTruth.beneficiation.rawExtractivePct ?? 0)}%`,
                            }}
                            className="bg-amber-500"
                            title="Unprocessed fuel & mineral/metal ore exports (% of merchandise)"
                          />
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {inspectedTruth.beneficiation.summary}
                        </p>
                      </div>
                    )}

                    {/* Evidence-Backed Strengths & Bottlenecks */}
                    {inspectedTruth.findings.length > 0 && (
                      <div className="mt-4 grid gap-2.5 md:grid-cols-2">
                        {inspectedTruth.findings.map((f) => (
                          <div
                            key={f.id}
                            className={`rounded-xl border p-3 ${
                              f.kind === 'strength'
                                ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                                : f.kind === 'bottleneck'
                                  ? 'border-amber-500/30 bg-amber-500/[0.06]'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.02]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-950 dark:text-white">
                                {f.kind === 'strength' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                ) : f.kind === 'bottleneck' ? (
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                ) : (
                                  <Users className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                                )}
                                <span>{f.title}</span>
                              </span>
                              <span className="rounded-md bg-slate-900/10 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                                {f.metricBadge}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                              {f.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 14-Year Structural Industrialization Trajectory Chart */}
                  {inspectedTrajectory.length >= 2 && (
                    <section className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.02] p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <h5 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            <TrendingUp className="h-3.5 w-3.5 text-cyan-500" />
                            <span>
                              Multi-Year Industrialization vs. Export Trajectory ({inspectedCountry.name})
                            </span>
                          </h5>
                          <p className="text-[11px] text-slate-500">
                            Tracks whether manufacturing &amp; exports are gaining GDP share or undergoing premature deindustrialization
                          </p>
                        </div>
                        <span className="font-mono text-[10.5px] text-slate-500">
                          NV.IND.MANF.ZS · NV.IND.TOTL.ZS · NE.EXP.GNFS.ZS
                        </span>
                      </div>

                      <div className="mt-3 h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={inspectedTrajectory}
                            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                          >
                            <CartesianGrid
                              stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.12)'}
                              vertical={false}
                            />
                            <XAxis
                              dataKey="year"
                              tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11 }}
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
                                backgroundColor: isLight
                                  ? 'rgba(255,255,255,0.96)'
                                  : 'rgba(11,18,32,0.95)',
                                border: '1px solid rgba(56,189,248,0.3)',
                                borderRadius: '10px',
                                fontSize: '12px',
                                color: isLight ? '#0F172A' : '#F8FAFC',
                              }}
                              labelStyle={{ color: isLight ? '#0F172A' : '#E2E8F0', fontWeight: 600 }}
                              formatter={(v: unknown, name: unknown) => [
                                `${Number(v).toFixed(1)}% of GDP`,
                                String(name),
                              ]}
                            />
                            <Line
                              type="monotone"
                              dataKey="mfgShareGdp"
                              name="Manufacturing (% GDP)"
                              stroke="#06B6D4"
                              strokeWidth={2.4}
                              dot={{ r: 2.5 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                            <Line
                              type="monotone"
                              dataKey="industryShareGdp"
                              name="Total Industry (% GDP)"
                              stroke="#F59E0B"
                              strokeWidth={1.9}
                              dot={{ r: 2 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                            <Line
                              type="monotone"
                              dataKey="exportsShareGdp"
                              name="Goods & Service Exports (% GDP)"
                              stroke="#10B981"
                              strokeWidth={1.9}
                              dot={{ r: 2 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </section>
                  )}

                  {/* Live Sub-Industry Public Filings & News Dispatches */}
                  <section className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/85 dark:bg-white/[0.025] p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h5 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-950 dark:text-white">
                          <Sparkles className="h-4 w-4 text-cyan-500" />
                          <span>
                            Live {activeSubSector ? activeSubSector.shortLabel : sectorMeta.shortLabel}{' '}
                            Dispatches &amp; Domestic Champions in {inspectedCountry.name}
                          </span>
                        </h5>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          Filter by a granular sub-industry below and pull live verified news &amp; corporate citations
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid="explorer-fetch-live-report"
                        disabled={isLoadingReport}
                        onClick={() => {
                          const wbCtx = `${inspectedMetrics.sales.label}: ${formatCompactCurrency(inspectedMetrics.sales.value)}; ${inspectedMetrics.output.label}: ${formatCompactCurrency(inspectedMetrics.output.value)}; Stage: ${inspectedTruth.stage.badge}.`;
                          onRequestSectorReport(
                            inspectedCountry,
                            selectedSector,
                            wbCtx,
                            Boolean(activeReport),
                            activeSubSector
                          );
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isLoadingReport ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {isLoadingReport
                            ? 'Fetching Dispatches…'
                            : activeReport
                              ? 'Refresh Live Dispatches'
                              : `Fetch Live ${activeSubSector ? activeSubSector.shortLabel : sectorMeta.shortLabel} Report`}
                        </span>
                      </button>
                    </div>

                    {/* Sub-Sector Quick Filter Chips */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleChangeSubSector(null)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          !activeSubSectorId
                            ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-100 font-semibold'
                            : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        All {sectorMeta.shortLabel}
                      </button>
                      {deepCatalog.subIndustries.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleChangeSubSector(sub.id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                            activeSubSectorId === sub.id
                              ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-100 font-semibold'
                              : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {sub.shortLabel}
                        </button>
                      ))}
                    </div>

                    {activeReportError && !isLoadingReport && (
                      <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                        {activeReportError}
                      </div>
                    )}

                    {activeReport && !isLoadingReport && (
                      <div className="mt-4 space-y-3 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
                        <BriefingMarkdown markdown={activeReport.content} />
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <span>
                            Updated {new Date(activeReport.generatedAt).toLocaleString()} · public sources
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {activeReport.sources.length} source
                            {activeReport.sources.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        {activeReport.sources.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {activeReport.sources.slice(0, 8).map((src, idx) => (
                              <a
                                key={`${src.uri}-${idx}`}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-800 dark:hover:text-cyan-200"
                              >
                                <span className="font-mono text-[10px] text-slate-500">
                                  [{idx + 1}]
                                </span>
                                <span className="truncate max-w-[220px]">{src.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
