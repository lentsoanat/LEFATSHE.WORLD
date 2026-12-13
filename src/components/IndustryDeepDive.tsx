import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Factory,
  Film,
  Fuel,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Pickaxe,
  Plane,
  RefreshCw,
  Rocket,
  Ship,
  Sun,
  Users,
  Wheat,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { INDUSTRY_SECTOR_CATALOG } from '../data/africaConstants';
import {
  getIndustryDeepCatalog,
  type SubIndustryDefinition,
} from '../data/industryIntelligence';
import {
  METRIC_CARD_LAYOUT_TRANSITION,
  getTabMetricSlotIds,
} from '../utils/drawerMetricLayout';
import type {
  CountryFullIndicators,
  CountryIndustrialSnapshot,
  CountryMetadata,
  CountryOverviewMetrics,
  CountrySectorReport,
  IndicatorPoint,
  IndustrySectorId,
  RegionFocus,
  SectorWorkforceProfile,
  VisualTheme,
} from '../types/atlas';
import {
  DATA_NA_LABEL,
  computeMerchandiseExportMix,
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatSignedPercent,
  formatYears,
} from '../utils/atlasMath';
import {
  buildCountryStructuralTruthReport,
  computeCountryIndustryMetrics,
  computeCountryIndustryStanding,
  snapshotFromIndicators,
} from '../utils/industryIntelligence';
import { BriefingMarkdown } from './BriefingMarkdown';
import { WhenVisible } from './WhenVisible';

const LaborDynamicsChart = lazy(() =>
  import('./LaborDynamicsChart').then((module) => ({ default: module.LaborDynamicsChart }))
);
import { SectorWorkforceExplorer } from './SectorWorkforceExplorer';

interface IndustryDeepDiveProps {
  country: CountryMetadata;
  allCountries?: CountryMetadata[];
  regionFocus?: RegionFocus;
  industrySnapshotsByIso3?: Record<string, CountryIndustrialSnapshot>;
  overview: CountryOverviewMetrics | undefined;
  indicators: CountryFullIndicators | null;
  expanded: boolean;
  visualTheme: VisualTheme;
  selectedSector: IndustrySectorId;
  onSelectSector: (sectorId: IndustrySectorId) => void;
  selectedSubSectorId?: string | null;
  onSelectSubSector?: (subSectorId: string | null) => void;
  sectorReports: Record<string, CountrySectorReport>;
  loadingSectorKeys: Record<string, boolean>;
  sectorErrors: Record<string, string | null>;
  workforceProfiles: Record<string, SectorWorkforceProfile>;
  loadingWorkforceKeys: Record<string, boolean>;
  workforceErrors: Record<string, string | null>;
  onOpenIndustryExplorer?: (sectorId: IndustrySectorId, subSectorId?: string | null) => void;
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
}

const SECTOR_ICONS: Record<IndustrySectorId, React.ComponentType<{ className?: string }>> = {
  all: Layers,
  tech: Cpu,
  healthcare: HeartPulse,
  manufacturing: Factory,
  finance: Landmark,
  agriculture: Wheat,
  energy: Sun,
  mining: Pickaxe,
  ev: Zap,
  ice: Fuel,
  tourism: Plane,
  education: GraduationCap,
  construction: Building2,
  creative: Film,
  aerospace: Rocket,
  services: Ship,
};

const MACRO_SECTOR_COLORS = {
  manufacturing: '#8B5CF6',
  industry: '#0284C7',
  agriculture: '#10B981',
  services: '#F59E0B',
};

interface BaselineMetricItem {
  label: string;
  value: string;
  year: number | null;
  code: string;
}

function formatPtPercent(pt: IndicatorPoint | null, signed = false): string {
  if (!pt) return DATA_NA_LABEL;
  return signed ? formatSignedPercent(pt.value, 1) : formatPercent(pt.value, 1);
}

export function IndustryDeepDive({
  country,
  allCountries = [],
  regionFocus = 'africa',
  industrySnapshotsByIso3 = {},
  overview,
  indicators,
  expanded,
  visualTheme,
  selectedSector,
  onSelectSector,
  selectedSubSectorId: controlledSubSectorId,
  onSelectSubSector,
  sectorReports,
  loadingSectorKeys,
  sectorErrors,
  workforceProfiles,
  loadingWorkforceKeys,
  workforceErrors,
  onOpenIndustryExplorer,
  onRequestSectorReport,
  onRequestWorkforce,
}: IndustryDeepDiveProps) {
  const [localSubSectorId, setLocalSubSectorId] = useState<string | null>(
    controlledSubSectorId ?? null
  );
  const selectedSubSectorId =
    onSelectSubSector !== undefined ? controlledSubSectorId ?? null : localSubSectorId;
  const setSelectedSubSectorId = (next: string | null) => {
    setLocalSubSectorId(next);
    onSelectSubSector?.(next);
  };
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

  useEffect(() => {
    if (controlledSubSectorId !== undefined) {
      setLocalSubSectorId(controlledSubSectorId);
    }
  }, [controlledSubSectorId]);

  useEffect(() => {
    if (onSelectSubSector === undefined) {
      setLocalSubSectorId(null);
    }
  }, [selectedSector, country.cca3, onSelectSubSector]);

  const activeSectorMeta = useMemo(
    () =>
      INDUSTRY_SECTOR_CATALOG.find((s) => s.id === selectedSector) ?? INDUSTRY_SECTOR_CATALOG[0],
    [selectedSector]
  );

  const deepCatalog = useMemo(() => getIndustryDeepCatalog(selectedSector), [selectedSector]);
  const activeSubSector = useMemo(
    () => deepCatalog.subIndustries.find((s) => s.id === selectedSubSectorId) ?? null,
    [deepCatalog, selectedSubSectorId]
  );

  const countrySnapshot = useMemo(
    () =>
      snapshotFromIndicators(
        indicators,
        overview,
        industrySnapshotsByIso3[country.cca3] ?? null
      ),
    [indicators, overview, industrySnapshotsByIso3, country.cca3]
  );

  const countryIndustryMetrics = useMemo(
    () => computeCountryIndustryMetrics(country, countrySnapshot, selectedSector),
    [country, countrySnapshot, selectedSector]
  );

  const structuralTruth = useMemo(
    () => buildCountryStructuralTruthReport(country, countrySnapshot, selectedSector),
    [country, countrySnapshot, selectedSector]
  );

  const peerStanding = useMemo(() => {
    if (allCountries.length === 0 || Object.keys(industrySnapshotsByIso3).length === 0) {
      return null;
    }
    const mergedMap: Record<string, CountryIndustrialSnapshot> = {
      ...industrySnapshotsByIso3,
      [country.cca3]: countrySnapshot,
    };
    return computeCountryIndustryStanding({
      iso3: country.cca3,
      countries: allCountries,
      snapshotsByIso3: mergedMap,
      sectorId: selectedSector,
      regionFocus: country.isSovereignAfrica ? 'africa' : regionFocus,
      sortBy: 'sales',
    });
  }, [allCountries, industrySnapshotsByIso3, country, countrySnapshot, selectedSector, regionFocus]);

  const domesticChampions = useMemo(() => {
    const countryMatches = deepCatalog.champions.filter((c) => c.iso3 === country.cca3);
    if (!selectedSubSectorId) return countryMatches;
    const subMatches = countryMatches.filter((c) => c.subSectorId === selectedSubSectorId);
    return subMatches.length > 0 ? subMatches : countryMatches;
  }, [deepCatalog, country.cca3, selectedSubSectorId]);

  const domesticHubs = useMemo(() => {
    const countryMatches = deepCatalog.hubs.filter((h) => h.iso3 === country.cca3);
    if (!selectedSubSectorId) return countryMatches;
    const subMatches = countryMatches.filter((h) => h.subSectorId === selectedSubSectorId);
    return subMatches.length > 0 ? subMatches : countryMatches;
  }, [deepCatalog, country.cca3, selectedSubSectorId]);

  const benchmarkChampions = useMemo(() => {
    const pool = deepCatalog.champions.filter((c) => c.iso3 !== country.cca3);
    const subPool = selectedSubSectorId
      ? pool.filter((c) => c.subSectorId === selectedSubSectorId)
      : pool;
    const list = subPool.length > 0 ? subPool : pool;
    const preferredScope = country.isSovereignAfrica ? 'africa' : 'global';
    const sorted = [...list].sort((a, b) =>
      a.scope === preferredScope && b.scope !== preferredScope
        ? -1
        : b.scope === preferredScope && a.scope !== preferredScope
          ? 1
          : 0
    );
    return sorted.slice(0, 3);
  }, [deepCatalog, country.cca3, country.isSovereignAfrica, selectedSubSectorId]);

  const reportKey = `${country.cca3}:${selectedSector}`;
  const subReportKey = `${country.cca3}:${selectedSector}:${activeSubSector?.id || 'all'}`;
  const activeReport = activeSubSector
    ? sectorReports[subReportKey] ?? null
    : sectorReports[subReportKey] ?? sectorReports[reportKey] ?? null;
  const isLoadingReport = activeSubSector
    ? Boolean(loadingSectorKeys[subReportKey])
    : Boolean(loadingSectorKeys[subReportKey] || loadingSectorKeys[reportKey]);
  const activeError = activeSubSector
    ? sectorErrors[subReportKey] ?? null
    : sectorErrors[subReportKey] ?? sectorErrors[reportKey] ?? null;

  const activeWorkforce = workforceProfiles[reportKey] ?? null;
  const isLoadingWorkforce = Boolean(loadingWorkforceKeys[reportKey]);
  const activeWorkforceError = workforceErrors[reportKey] ?? null;

  // Automatically fetch granular workforce & demographic profile when entering any sector
  useEffect(() => {
    if (!activeWorkforce && !isLoadingWorkforce && !activeWorkforceError) {
      onRequestWorkforce(country, selectedSector, false);
    }
  }, [
    country,
    selectedSector,
    activeWorkforce,
    isLoadingWorkforce,
    activeWorkforceError,
    onRequestWorkforce,
  ]);

  const latestGdpGrowth =
    indicators?.['NY.GDP.MKTP.KD.ZG']?.latest ?? overview?.gdpGrowth ?? null;
  const latestGdpPerCapita =
    indicators?.['NY.GDP.PCAP.CD']?.latest ?? overview?.gdpPerCapita ?? null;

  const agrShare = indicators?.['NV.AGR.TOTL.ZS']?.latest ?? null;
  const indShare = indicators?.['NV.IND.TOTL.ZS']?.latest ?? null;
  const srvShare = indicators?.['NV.SRV.TOTL.ZS']?.latest ?? null;
  const mfgShare = indicators?.['NV.IND.MANF.ZS']?.latest ?? null;
  const mfgUsd = indicators?.['NV.IND.MANF.CD']?.latest ?? null;

  const mfgGrowth = indicators?.['NV.IND.MANF.KD.ZG']?.latest ?? null;
  const agrGrowth = indicators?.['NV.AGR.TOTL.KD.ZG']?.latest ?? null;
  const indGrowth = indicators?.['NV.IND.TOTL.KD.ZG']?.latest ?? null;
  const srvGrowth = indicators?.['NV.SRV.TOTL.KD.ZG']?.latest ?? null;

  const mfgExports = indicators?.['TX.VAL.MANF.ZS.UN']?.latest ?? null;
  const highTechExports = indicators?.['TX.VAL.TECH.MF.ZS']?.latest ?? null;
  const fuelExports = indicators?.['TX.VAL.FUEL.ZS.UN']?.latest ?? null;
  const oresExports = indicators?.['TX.VAL.MMTL.ZS.UN']?.latest ?? null;
  const foodExports = indicators?.['TX.VAL.FOOD.ZS.UN']?.latest ?? null;

  const elecAccess = indicators?.['EG.ELC.ACCS.ZS']?.latest ?? null;
  const renewableEnergy = indicators?.['EG.FEC.RNEW.ZS']?.latest ?? null;
  const internetUsers = indicators?.['IT.NET.USER.ZS']?.latest ?? null;
  const ictExports = indicators?.['BX.GSR.CCIS.ZS']?.latest ?? null;
  const transportExports = indicators?.['BX.GSR.TRAN.ZS']?.latest ?? null;

  const healthExp = indicators?.['SH.XPD.CHEX.GD.ZS']?.latest ?? null;
  const lifeExp = indicators?.['SP.DYN.LE00.IN']?.latest ?? null;
  const literacy = indicators?.['SE.ADT.LITR.ZS']?.latest ?? null;
  const totalLaborForce = indicators?.['SL.TLF.TOTL.IN']?.latest ?? null;
  const inflationCpi = indicators?.['FP.CPI.TOTL.ZG']?.latest ?? null;
  const taxRevenue = indicators?.['GC.TAX.TOTL.GD.ZS']?.latest ?? null;
  const eduSpend = indicators?.['SE.XPD.TOTL.GD.ZS']?.latest ?? null;
  const forestArea = indicators?.['AG.LND.FRST.ZS']?.latest ?? null;
  const urbanPop = indicators?.['SP.URB.TOTL.IN.ZS']?.latest ?? null;

  const sectorBaselineMetrics = useMemo<BaselineMetricItem[]>(() => {
    switch (selectedSector) {
      case 'healthcare':
        return [
          {
            label: 'Health Spend (% GDP)',
            value: formatPtPercent(healthExp),
            year: healthExp?.year ?? null,
            code: 'SH.XPD.CHEX.GD.ZS',
          },
          {
            label: 'Life Expectancy',
            value: formatYears(lifeExp?.value),
            year: lifeExp?.year ?? null,
            code: 'SP.DYN.LE00.IN',
          },
          {
            label: 'Adult Literacy',
            value: formatPtPercent(literacy),
            year: literacy?.year ?? null,
            code: 'SE.ADT.LITR.ZS',
          },
          {
            label: 'Total Labor Force',
            value: formatCompactNumber(totalLaborForce?.value),
            year: totalLaborForce?.year ?? null,
            code: 'SL.TLF.TOTL.IN',
          },
        ];
      case 'finance':
        return [
          {
            label: 'Services (% GDP)',
            value: formatPtPercent(srvShare),
            year: srvShare?.year ?? null,
            code: 'NV.SRV.TOTL.ZS',
          },
          {
            label: 'Inflation (CPI %)',
            value: formatPtPercent(inflationCpi),
            year: inflationCpi?.year ?? null,
            code: 'FP.CPI.TOTL.ZG',
          },
          {
            label: 'Tax Revenue (% GDP)',
            value: formatPtPercent(taxRevenue),
            year: taxRevenue?.year ?? null,
            code: 'GC.TAX.TOTL.GD.ZS',
          },
          {
            label: 'Internet Adoption',
            value: formatPtPercent(internetUsers),
            year: internetUsers?.year ?? null,
            code: 'IT.NET.USER.ZS',
          },
        ];
      case 'ev':
        return [
          {
            label: 'Electricity Access',
            value: formatPtPercent(elecAccess),
            year: elecAccess?.year ?? null,
            code: 'EG.ELC.ACCS.ZS',
          },
          {
            label: 'Renewable Energy Share',
            value: formatPtPercent(renewableEnergy),
            year: renewableEnergy?.year ?? null,
            code: 'EG.FEC.RNEW.ZS',
          },
          {
            label: 'Manufacturing (% GDP)',
            value: formatPtPercent(mfgShare),
            year: mfgShare?.year ?? null,
            code: 'NV.IND.MANF.ZS',
          },
          {
            label: 'Ores & Metals Exports',
            value: formatPtPercent(oresExports),
            year: oresExports?.year ?? null,
            code: 'TX.VAL.MMTL.ZS.UN',
          },
        ];
      case 'ice':
        return [
          {
            label: 'Manufacturing (% GDP)',
            value: formatPtPercent(mfgShare),
            year: mfgShare?.year ?? null,
            code: 'NV.IND.MANF.ZS',
          },
          {
            label: 'Manufactures Exports',
            value: formatPtPercent(mfgExports),
            year: mfgExports?.year ?? null,
            code: 'TX.VAL.MANF.ZS.UN',
          },
          {
            label: 'Fuel Exports (% Merch.)',
            value: formatPtPercent(fuelExports),
            year: fuelExports?.year ?? null,
            code: 'TX.VAL.FUEL.ZS.UN',
          },
          {
            label: 'Transport Service Exports',
            value: formatPtPercent(transportExports),
            year: transportExports?.year ?? null,
            code: 'BX.GSR.TRAN.ZS',
          },
        ];
      case 'manufacturing':
        return [
          {
            label: 'Manufacturing Output',
            value: formatCompactCurrency(mfgUsd?.value),
            year: mfgUsd?.year ?? null,
            code: 'NV.IND.MANF.CD',
          },
          {
            label: 'Manufacturing (% GDP)',
            value: formatPtPercent(mfgShare),
            year: mfgShare?.year ?? null,
            code: 'NV.IND.MANF.ZS',
          },
          {
            label: 'Manufacturing YoY Growth',
            value: formatPtPercent(mfgGrowth, true),
            year: mfgGrowth?.year ?? null,
            code: 'NV.IND.MANF.KD.ZG',
          },
          {
            label: 'High-Tech Mfg Exports',
            value: formatPtPercent(highTechExports),
            year: highTechExports?.year ?? null,
            code: 'TX.VAL.TECH.MF.ZS',
          },
        ];
      case 'energy':
        return [
          {
            label: 'Electricity Access',
            value: formatPtPercent(elecAccess),
            year: elecAccess?.year ?? null,
            code: 'EG.ELC.ACCS.ZS',
          },
          {
            label: 'Renewable Energy Share',
            value: formatPtPercent(renewableEnergy),
            year: renewableEnergy?.year ?? null,
            code: 'EG.FEC.RNEW.ZS',
          },
          {
            label: 'Fuel Exports (% Merch.)',
            value: formatPtPercent(fuelExports),
            year: fuelExports?.year ?? null,
            code: 'TX.VAL.FUEL.ZS.UN',
          },
          {
            label: 'Ores & Metals Exports',
            value: formatPtPercent(oresExports),
            year: oresExports?.year ?? null,
            code: 'TX.VAL.MMTL.ZS.UN',
          },
        ];
      case 'agriculture':
        return [
          {
            label: 'Agriculture (% GDP)',
            value: formatPtPercent(agrShare),
            year: agrShare?.year ?? null,
            code: 'NV.AGR.TOTL.ZS',
          },
          {
            label: 'Agriculture YoY Growth',
            value: formatPtPercent(agrGrowth, true),
            year: agrGrowth?.year ?? null,
            code: 'NV.AGR.TOTL.KD.ZG',
          },
          {
            label: 'Food Exports (% Merch.)',
            value: formatPtPercent(foodExports),
            year: foodExports?.year ?? null,
            code: 'TX.VAL.FOOD.ZS.UN',
          },
          {
            label: 'Overall GDP Growth',
            value: formatPtPercent(latestGdpGrowth, true),
            year: latestGdpGrowth?.year ?? null,
            code: 'NY.GDP.MKTP.KD.ZG',
          },
        ];
      case 'tech':
        return [
          {
            label: 'Internet Adoption',
            value: formatPtPercent(internetUsers),
            year: internetUsers?.year ?? null,
            code: 'IT.NET.USER.ZS',
          },
          {
            label: 'ICT Service Exports',
            value: formatPtPercent(ictExports),
            year: ictExports?.year ?? null,
            code: 'BX.GSR.CCIS.ZS',
          },
          {
            label: 'High-Tech Mfg Exports',
            value: formatPtPercent(highTechExports),
            year: highTechExports?.year ?? null,
            code: 'TX.VAL.TECH.MF.ZS',
          },
          {
            label: 'Electricity Access',
            value: formatPtPercent(elecAccess),
            year: elecAccess?.year ?? null,
            code: 'EG.ELC.ACCS.ZS',
          },
        ];
      case 'services':
        return [
          {
            label: 'Services (% GDP)',
            value: formatPtPercent(srvShare),
            year: srvShare?.year ?? null,
            code: 'NV.SRV.TOTL.ZS',
          },
          {
            label: 'Services YoY Growth',
            value: formatPtPercent(srvGrowth, true),
            year: srvGrowth?.year ?? null,
            code: 'NV.SRV.TOTL.KD.ZG',
          },
          {
            label: 'Transport Service Exports',
            value: formatPtPercent(transportExports),
            year: transportExports?.year ?? null,
            code: 'BX.GSR.TRAN.ZS',
          },
          {
            label: 'ICT Service Exports',
            value: formatPtPercent(ictExports),
            year: ictExports?.year ?? null,
            code: 'BX.GSR.CCIS.ZS',
          },
        ];
      case 'mining':
        return [
          {
            label: 'Ores & Metals Exports',
            value: formatPtPercent(oresExports),
            year: oresExports?.year ?? null,
            code: 'TX.VAL.MMTL.ZS.UN',
          },
          {
            label: 'Fuel Exports (% Merch.)',
            value: formatPtPercent(fuelExports),
            year: fuelExports?.year ?? null,
            code: 'TX.VAL.FUEL.ZS.UN',
          },
          {
            label: 'Industry (% GDP)',
            value: formatPtPercent(indShare),
            year: indShare?.year ?? null,
            code: 'NV.IND.TOTL.ZS',
          },
          {
            label: 'Industry YoY Growth',
            value: formatPtPercent(indGrowth, true),
            year: indGrowth?.year ?? null,
            code: 'NV.IND.TOTL.KD.ZG',
          },
        ];
      case 'tourism':
        return [
          {
            label: 'Services (% GDP)',
            value: formatPtPercent(srvShare),
            year: srvShare?.year ?? null,
            code: 'NV.SRV.TOTL.ZS',
          },
          {
            label: 'Services YoY Growth',
            value: formatPtPercent(srvGrowth, true),
            year: srvGrowth?.year ?? null,
            code: 'NV.SRV.TOTL.KD.ZG',
          },
          {
            label: 'Transport Service Exports',
            value: formatPtPercent(transportExports),
            year: transportExports?.year ?? null,
            code: 'BX.GSR.TRAN.ZS',
          },
          {
            label: 'Forest & Natural Area',
            value: formatPtPercent(forestArea),
            year: forestArea?.year ?? null,
            code: 'AG.LND.FRST.ZS',
          },
        ];
      case 'education':
        return [
          {
            label: 'Education Spend (% GDP)',
            value: formatPtPercent(eduSpend),
            year: eduSpend?.year ?? null,
            code: 'SE.XPD.TOTL.GD.ZS',
          },
          {
            label: 'Adult Literacy Rate',
            value: formatPtPercent(literacy),
            year: literacy?.year ?? null,
            code: 'SE.ADT.LITR.ZS',
          },
          {
            label: 'Internet Adoption',
            value: formatPtPercent(internetUsers),
            year: internetUsers?.year ?? null,
            code: 'IT.NET.USER.ZS',
          },
          {
            label: 'Total Labor Force',
            value: formatCompactNumber(totalLaborForce?.value),
            year: totalLaborForce?.year ?? null,
            code: 'SL.TLF.TOTL.IN',
          },
        ];
      case 'construction':
        return [
          {
            label: 'Industry & Const. (% GDP)',
            value: formatPtPercent(indShare),
            year: indShare?.year ?? null,
            code: 'NV.IND.TOTL.ZS',
          },
          {
            label: 'Urban Population Share',
            value: formatPtPercent(urbanPop),
            year: urbanPop?.year ?? null,
            code: 'SP.URB.TOTL.IN.ZS',
          },
          {
            label: 'Electricity Access',
            value: formatPtPercent(elecAccess),
            year: elecAccess?.year ?? null,
            code: 'EG.ELC.ACCS.ZS',
          },
          {
            label: 'Industry YoY Growth',
            value: formatPtPercent(indGrowth, true),
            year: indGrowth?.year ?? null,
            code: 'NV.IND.TOTL.KD.ZG',
          },
        ];
      case 'creative':
        return [
          {
            label: 'ICT & Digital Exports',
            value: formatPtPercent(ictExports),
            year: ictExports?.year ?? null,
            code: 'BX.GSR.CCIS.ZS',
          },
          {
            label: 'Internet Adoption',
            value: formatPtPercent(internetUsers),
            year: internetUsers?.year ?? null,
            code: 'IT.NET.USER.ZS',
          },
          {
            label: 'Services (% GDP)',
            value: formatPtPercent(srvShare),
            year: srvShare?.year ?? null,
            code: 'NV.SRV.TOTL.ZS',
          },
          {
            label: 'Urban Population Share',
            value: formatPtPercent(urbanPop),
            year: urbanPop?.year ?? null,
            code: 'SP.URB.TOTL.IN.ZS',
          },
        ];
      case 'aerospace':
        return [
          {
            label: 'High-Tech Mfg Exports',
            value: formatPtPercent(highTechExports),
            year: highTechExports?.year ?? null,
            code: 'TX.VAL.TECH.MF.ZS',
          },
          {
            label: 'Manufacturing Output',
            value: formatCompactCurrency(mfgUsd?.value),
            year: mfgUsd?.year ?? null,
            code: 'NV.IND.MANF.CD',
          },
          {
            label: 'Manufacturing (% GDP)',
            value: formatPtPercent(mfgShare),
            year: mfgShare?.year ?? null,
            code: 'NV.IND.MANF.ZS',
          },
          {
            label: 'Transport Service Exports',
            value: formatPtPercent(transportExports),
            year: transportExports?.year ?? null,
            code: 'BX.GSR.TRAN.ZS',
          },
        ];
      case 'all':
      default:
        return [
          {
            label: 'Manufacturing YoY',
            value: formatPtPercent(mfgGrowth, true),
            year: mfgGrowth?.year ?? null,
            code: 'NV.IND.MANF.KD.ZG',
          },
          {
            label: 'Industry YoY',
            value: formatPtPercent(indGrowth, true),
            year: indGrowth?.year ?? null,
            code: 'NV.IND.TOTL.KD.ZG',
          },
          {
            label: 'Services YoY',
            value: formatPtPercent(srvGrowth, true),
            year: srvGrowth?.year ?? null,
            code: 'NV.SRV.TOTL.KD.ZG',
          },
          {
            label: 'Agriculture YoY',
            value: formatPtPercent(agrGrowth, true),
            year: agrGrowth?.year ?? null,
            code: 'NV.AGR.TOTL.KD.ZG',
          },
        ];
    }
  }, [
    selectedSector,
    elecAccess,
    renewableEnergy,
    mfgShare,
    indShare,
    oresExports,
    mfgExports,
    fuelExports,
    transportExports,
    mfgUsd,
    mfgGrowth,
    highTechExports,
    agrShare,
    agrGrowth,
    foodExports,
    latestGdpGrowth,
    internetUsers,
    ictExports,
    srvShare,
    srvGrowth,
    indGrowth,
    healthExp,
    lifeExp,
    literacy,
    totalLaborForce,
    inflationCpi,
    taxRevenue,
    eduSpend,
    forestArea,
    urbanPop,
  ]);

  const worldBankContextSummary = useMemo(() => {
    return sectorBaselineMetrics
      .map((m) => `${m.label}: ${m.value}${m.year ? ` (${m.year})` : ''}`)
      .join('; ');
  }, [sectorBaselineMetrics]);

  const macroSectorRows = useMemo(
    () => [
      {
        key: 'manufacturing',
        name: 'Manufacturing',
        note: 'Sub-sector of Industry',
        share: mfgShare,
        growth: mfgGrowth,
        color: MACRO_SECTOR_COLORS.manufacturing,
      },
      {
        key: 'industry',
        name: 'Industry & Construction',
        note: 'Includes mining, utilities, mfg',
        share: indShare,
        growth: indGrowth,
        color: MACRO_SECTOR_COLORS.industry,
      },
      {
        key: 'services',
        name: 'Services',
        note: 'Finance, trade, ICT, logistics',
        share: srvShare,
        growth: srvGrowth,
        color: MACRO_SECTOR_COLORS.services,
      },
      {
        key: 'agriculture',
        name: 'Agriculture, Forestry & Fishing',
        note: 'Crops, livestock, fisheries',
        share: agrShare,
        growth: agrGrowth,
        color: MACRO_SECTOR_COLORS.agriculture,
      },
    ],
    [mfgShare, mfgGrowth, indShare, indGrowth, srvShare, srvGrowth, agrShare, agrGrowth]
  );

  const sectorGrowthTrendData = useMemo(() => {
    const mfgMap = new Map<number, number>();
    const indMap = new Map<number, number>();
    const agrMap = new Map<number, number>();
    const srvMap = new Map<number, number>();

    const series = (code: string) => {
      const history = indicators?.[code as keyof typeof indicators]?.history;
      return Array.isArray(history) ? history : [];
    };
    series('NV.IND.MANF.KD.ZG').forEach((p) => {
      if (Number.isFinite(p?.year) && Number.isFinite(p?.value)) mfgMap.set(p.year, p.value);
    });
    series('NV.IND.TOTL.KD.ZG').forEach((p) => {
      if (Number.isFinite(p?.year) && Number.isFinite(p?.value)) indMap.set(p.year, p.value);
    });
    series('NV.AGR.TOTL.KD.ZG').forEach((p) => {
      if (Number.isFinite(p?.year) && Number.isFinite(p?.value)) agrMap.set(p.year, p.value);
    });
    series('NV.SRV.TOTL.KD.ZG').forEach((p) => {
      if (Number.isFinite(p?.year) && Number.isFinite(p?.value)) srvMap.set(p.year, p.value);
    });

    const years = Array.from(
      new Set([...mfgMap.keys(), ...indMap.keys(), ...agrMap.keys(), ...srvMap.keys()])
    ).sort((a, b) => a - b);

    return years.map((yr) => ({
      year: String(yr),
      manufacturing: mfgMap.has(yr) ? Number((mfgMap.get(yr) ?? 0).toFixed(1)) : null,
      industry: indMap.has(yr) ? Number((indMap.get(yr) ?? 0).toFixed(1)) : null,
      agriculture: agrMap.has(yr) ? Number((agrMap.get(yr) ?? 0).toFixed(1)) : null,
      services: srvMap.has(yr) ? Number((srvMap.get(yr) ?? 0).toFixed(1)) : null,
    }));
  }, [indicators]);

  const exportMix = useMemo(
    () =>
      computeMerchandiseExportMix({
        manufactures: mfgExports,
        oresMetals: oresExports,
        food: foodExports,
        fuel: fuelExports,
      }),
    [mfgExports, oresExports, foodExports, fuelExports]
  );

  const gdpDonutSectors = useMemo(
    () => [
      {
        key: 'agriculture',
        name: 'Agriculture',
        value: agrShare?.value ?? null,
        year: agrShare?.year ?? null,
        color: MACRO_SECTOR_COLORS.agriculture,
      },
      {
        key: 'industry',
        name: 'Industry & Construction',
        value: indShare?.value ?? null,
        year: indShare?.year ?? null,
        color: MACRO_SECTOR_COLORS.industry,
      },
      {
        key: 'services',
        name: 'Services',
        value: srvShare?.value ?? null,
        year: srvShare?.year ?? null,
        color: MACRO_SECTOR_COLORS.services,
      },
    ],
    [agrShare, indShare, srvShare]
  );

  const validDonutSectors = gdpDonutSectors.filter(
    (s): s is typeof s & { value: number } => typeof s.value === 'number' && Number.isFinite(s.value)
  );

  const economyComboData = useMemo(() => {
    const gdpMap = new Map<number, number>();
    const growthMap = new Map<number, number>();
    const points = (code: string) => {
      const history = indicators?.[code as keyof typeof indicators]?.history;
      return Array.isArray(history) ? history : [];
    };
    points('NY.GDP.MKTP.CD').forEach((p) => {
      if (Number.isFinite(p?.year) && Number.isFinite(p?.value)) gdpMap.set(p.year, p.value);
    });
    points('NY.GDP.MKTP.KD.ZG').forEach((p) => {
      if (Number.isFinite(p?.year) && Number.isFinite(p?.value)) growthMap.set(p.year, p.value);
    });
    const years = Array.from(new Set([...gdpMap.keys(), ...growthMap.keys()])).sort(
      (a, b) => a - b
    );
    return years.map((yr) => ({
      year: String(yr),
      gdpBillions: gdpMap.has(yr) ? Number(((gdpMap.get(yr) ?? 0) / 1e9).toFixed(2)) : null,
      growthPct: growthMap.has(yr) ? Number((growthMap.get(yr) ?? 0).toFixed(2)) : null,
    }));
  }, [indicators]);

  return (
    <div className="space-y-5" data-testid="industry-deep-dive">
      {/* 0. INDUSTRY STANDING & CROSS-COUNTRY BEST PERFORMERS LAUNCHER */}
      <section
        aria-label="Country industry standing and global leaderboard launcher"
        className="rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/12 via-transparent to-emerald-500/10 p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-900 dark:text-cyan-100">
                <Award className="h-3 w-3 text-amber-500" aria-hidden="true" />
                <span>{structuralTruth.stage.shortBadge}</span>
                {structuralTruth.stage.industrializationScore !== null && (
                  <span className="font-mono">
                    · {structuralTruth.stage.industrializationScore.toFixed(0)}/100
                  </span>
                )}
              </span>
              {peerStanding?.regionalRank && (
                <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                  #{peerStanding.regionalRank} in {country.isSovereignAfrica ? 'Africa' : 'Region'}
                </span>
              )}
              {peerStanding?.globalRank && (
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                  · #{peerStanding.globalRank} Globally ({deepCatalog.salesMetricTitle})
                </span>
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {structuralTruth.verdictSummary}
            </p>
          </div>

          {onOpenIndustryExplorer && (
            <button
              type="button"
              data-testid="open-industry-explorer-from-drawer"
              onClick={() => onOpenIndustryExplorer(selectedSector, selectedSubSectorId)}
              className="glass-interactive flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 transition-colors"
            >
              <span>Compare Best Performers</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* 1. INTERACTIVE INDUSTRY DEEP-DIVE EXPLORER */}
      <section className="rounded-xl glass-panel-subtle p-4" aria-label="Industry deep-dive explorer">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Industry Deep-Dive Explorer
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Explore 16 sectors — Tech, Mining, Tourism, Education, Aerospace, EVs, Manufacturing &amp; more for {country.name}
            </p>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            World Bank + Live Search Grounding
          </span>
        </div>

        {/* 16-Sector Interactive Grid */}
        <div
          role="group"
          aria-label="Select industry sector to inspect"
          className={`mt-3 grid gap-1.5 ${expanded ? 'grid-cols-4 lg:grid-cols-8' : 'grid-cols-2 sm:grid-cols-4'}`}
        >
          {INDUSTRY_SECTOR_CATALOG.map((sector) => {
            const Icon = SECTOR_ICONS[sector.id];
            const active = selectedSector === sector.id;
            const hasCached =
              Boolean(workforceProfiles[`${country.cca3}:${sector.id}`]) ||
              Boolean(sectorReports[`${country.cca3}:${sector.id}`]);
            return (
              <button
                key={sector.id}
                type="button"
                aria-pressed={active}
                data-testid={`sector-btn-${sector.id}`}
                onClick={() => onSelectSector(sector.id)}
                className={`glass-interactive flex items-center gap-1.5 rounded-lg border px-2 py-2 text-left text-[11px] font-medium ${
                  active
                    ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                    : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:border-slate-900/20 dark:hover:border-white/20 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-cyan-700 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{sector.shortLabel}</span>
                {hasCached && (
                  <span
                    className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
                    title="Sector intelligence loaded"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Sector Detail Card */}
        <div className="mt-3.5 rounded-xl content-surface p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-display text-xs font-semibold text-slate-950 dark:text-white">
                {activeSectorMeta.label}
              </div>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                {activeSectorMeta.scopeSummary}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequestSectorReport(
                  country,
                  selectedSector,
                  worldBankContextSummary,
                  Boolean(activeReport),
                  activeSubSector
                )
              }
              disabled={isLoadingReport}
              className="glass-interactive flex items-center gap-1.5 rounded-lg border border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/15 dark:bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/25 dark:hover:bg-cyan-500/30 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingReport ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isLoadingReport
                  ? 'Researching…'
                  : activeReport
                    ? 'Refresh Live Report'
                    : `Fetch Live ${activeSubSector ? activeSubSector.shortLabel : activeSectorMeta.shortLabel} Report`}
              </span>
            </button>
          </div>

          {/* Granular Sub-Industry Drill-Down Chips */}
          {deepCatalog.subIndustries.length > 0 && (
            <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-2.5">
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>Drill Into Sub-Industries</span>
                <span>{deepCatalog.subIndustries.length} Value-Chain Segments</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSubSectorId(null)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                    !selectedSubSectorId
                      ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-100 font-semibold'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  All {activeSectorMeta.shortLabel}
                </button>
                {deepCatalog.subIndustries.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    data-testid={`drawer-subsector-${sub.id}`}
                    onClick={() =>
                      setSelectedSubSectorId(selectedSubSectorId === sub.id ? null : sub.id)
                    }
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                      selectedSubSectorId === sub.id
                        ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-100 font-semibold'
                        : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {sub.shortLabel}
                  </button>
                ))}
              </div>

              {activeSubSector && (
                <div className="mt-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.07] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-slate-950 dark:text-white">
                      {activeSubSector.label}
                    </span>
                    <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-900 dark:text-cyan-200">
                      {activeSubSector.stage}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeSubSector.summary}
                  </p>
                  <p className="mt-1.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                    <strong>Unlock: </strong>
                    {activeSubSector.keyUnlock}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Verified Domestic Champions & Zones, or Sector Benchmark Champions */}
          {(domesticChampions.length > 0 || domesticHubs.length > 0) ? (
            <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Verified {country.name} Flagship Champions &amp; Industrial Zones
              </div>
              <div className="mt-1.5 space-y-1.5">
                {domesticChampions.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1 text-slate-800 dark:text-slate-200">
                      <strong className="text-slate-950 dark:text-white">{ch.name}: </strong>
                      <span>{ch.scaleHeadline}</span>
                    </div>
                    <a
                      href={ch.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span>{ch.sourceLabel || 'Source'}</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                ))}
                {domesticHubs.map((hub) => (
                  <div key={hub.id} className="text-[11.5px] text-slate-700 dark:text-slate-300">
                    <strong className="text-slate-900 dark:text-white">{hub.name}: </strong>
                    {hub.specialization} — {hub.whyItMatters}
                  </div>
                ))}
              </div>
            </div>
          ) : benchmarkChampions.length > 0 ? (
            <div className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.025] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {country.isSovereignAfrica ? 'Africa & Global' : 'Global'} {activeSectorMeta.shortLabel} Benchmark Champions
                </div>
                {onOpenIndustryExplorer && (
                  <button
                    type="button"
                    onClick={() => onOpenIndustryExplorer(selectedSector, selectedSubSectorId)}
                    className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                  >
                    Full Value Chain →
                  </button>
                )}
              </div>
              <div className="mt-1.5 space-y-1.5">
                {benchmarkChampions.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1 text-slate-700 dark:text-slate-300">
                      <strong className="text-slate-950 dark:text-white">
                        {ch.name} ({ch.countryName}):{' '}
                      </strong>
                      <span>{ch.scaleHeadline}</span>
                    </div>
                    <a
                      href={ch.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span>{ch.sourceLabel || 'Source'}</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Instant Official World Bank Baseline Context (Layout-animated) */}
          {(() => {
            const sectorSlots = getTabMetricSlotIds('sectors');
            return (
          <motion.div
            layout
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            data-testid="sectors-metric-grid"
            className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {sectorBaselineMetrics.map((m, idx) => {
              const isNA = m.value === DATA_NA_LABEL;
              const isPos = m.value.startsWith('+');
              const isNeg = m.value.startsWith('-');
              const slotId = sectorSlots[idx];
              const wdiSeriesUrl = `https://data.worldbank.org/indicator/${encodeURIComponent(
                m.code
              )}${country.cca2 ? `?locations=${encodeURIComponent(country.cca2.toUpperCase())}` : ''}`;
              return (
                <motion.div
                  key={`${selectedSector}-${m.code}-${m.label}`}
                  layout
                  layoutId={slotId}
                  transition={METRIC_CARD_LAYOUT_TRANSITION}
                  initial={slotId ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  style={{ borderRadius: 8 }}
                  data-metric-layout-card="true"
                  className="rounded-lg border border-slate-900/10 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.025] px-2.5 py-2"
                >
                  <motion.div
                    layout="position"
                    className="truncate text-[10.5px] text-slate-600 dark:text-slate-400"
                    title={m.label}
                  >
                    {m.label}
                  </motion.div>
                  <motion.div
                    layout="position"
                    className={`mt-1 font-mono font-semibold tabular-nums ${
                      isNA
                        ? 'text-[10.5px] text-slate-500'
                        : isPos
                          ? 'text-sm text-emerald-700 dark:text-emerald-300'
                          : isNeg
                            ? 'text-sm text-amber-700 dark:text-amber-300'
                            : 'text-sm text-slate-950 dark:text-white'
                    }`}
                  >
                    {m.value}
                  </motion.div>
                  <motion.div
                    layout="position"
                    className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-slate-500"
                  >
                    <a
                      href={wdiSeriesUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open World Bank series ${m.code} for ${country.name}`}
                      className="inline-flex items-center gap-1 truncate font-mono text-cyan-700 dark:text-cyan-400 hover:underline"
                    >
                      <span className="truncate">{m.code}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" aria-hidden="true" />
                    </a>
                    {m.year && !isNA && <span className="font-mono tabular-nums shrink-0">{m.year}</span>}
                  </motion.div>
                </motion.div>
              );
            })}
          </motion.div>
            );
          })()}

          {isLoadingReport && (
            <div className="mt-3.5 space-y-2.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.02] p-3.5 animate-pulse">
              <div className="flex items-center gap-2 text-xs text-cyan-700 dark:text-cyan-300">
                <Globe className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>
                  Searching latest 2025–2026 {activeSectorMeta.label.toLowerCase()} performance for{' '}
                  {country.name}…
                </span>
              </div>
              <div className="h-3 w-2/5 rounded bg-slate-900/10 dark:bg-white/10" />
              <div className="h-2.5 w-full rounded bg-slate-900/10 dark:bg-white/[0.07]" />
              <div className="h-2.5 w-5/6 rounded bg-slate-900/10 dark:bg-white/[0.07]" />
            </div>
          )}

          {!isLoadingReport && activeError && (
            <div className="mt-3.5 rounded-lg border border-amber-500/35 bg-amber-50 dark:bg-amber-950/25 p-3.5">
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Live Search-Grounded Report Unavailable
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeError}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onRequestSectorReport(
                        country,
                        selectedSector,
                        worldBankContextSummary,
                        true,
                        activeSubSector
                      )
                    }
                    className="mt-2.5 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                  >
                    Retry Query
                  </button>
                </div>
              </div>
            </div>
          )}

          {!isLoadingReport && activeReport && (
            <div className="mt-3.5 space-y-3 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
              <BriefingMarkdown markdown={activeReport.content} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                <span>
                  Updated {new Date(activeReport.generatedAt).toLocaleString()} · public sources
                </span>
                <span className="font-mono text-slate-500">
                  {activeReport.sources.length} source{activeReport.sources.length === 1 ? '' : 's'}
                </span>
              </div>
              {activeReport.sources.length > 0 && (
                <ul className="space-y-1.5">
                  {activeReport.sources.map((src, idx) => (
                    <li key={src.uri}>
                      <a
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-2 rounded-lg border border-slate-900/10 dark:border-white/5 bg-white/70 dark:bg-white/[0.02] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:border-cyan-600/35 dark:hover:border-cyan-400/30 hover:bg-cyan-50/70 dark:hover:bg-cyan-500/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                      >
                        <span className="truncate">
                          <span className="mr-1.5 font-mono text-[10px] text-slate-500">
                            [{idx + 1}]
                          </span>
                          {src.title}
                        </span>
                        <ExternalLink
                          className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-cyan-700 dark:group-hover:text-cyan-300"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!isLoadingReport && !activeReport && !activeError && (
            <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-[11.5px] text-slate-600 dark:text-slate-400">
              Official World Bank baseline metrics are shown above. Click{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                Fetch Live {activeSectorMeta.shortLabel} Report
              </strong>{' '}
              for narrative 2025–2026 sub-sector performance, active OEM/plant activity, policy
              catalysts, and verified citations.
            </div>
          )}
        </div>
      </section>

      {/* 1AA. STRUCTURAL TRUTH DIAGNOSTIC (SALES, PRODUCTIVITY & BOTTLENECKS) */}
      <section
        aria-label="Structural truth diagnostic"
        className="rounded-xl glass-panel-subtle p-4 space-y-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Structural Truth: Sales, Value-Add &amp; Bottlenecks
            </h3>
            <p className="text-[11.5px] text-slate-600 dark:text-slate-400">
              {structuralTruth.beneficiation.summary}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.025] p-2.5">
            <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
              {countryIndustryMetrics.sales.label}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
              {formatCompactCurrency(countryIndustryMetrics.sales.value)}
            </div>
            <div
              className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400"
              title={countryIndustryMetrics.sales.provenance}
            >
              {countryIndustryMetrics.sales.provenance}
            </div>
          </div>

          <div className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.025] p-2.5">
            <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
              {countryIndustryMetrics.output.label}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
              {formatCompactCurrency(countryIndustryMetrics.output.value)}
            </div>
            <div
              className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400"
              title={countryIndustryMetrics.output.provenance}
            >
              {countryIndustryMetrics.output.provenance}
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.025] p-2.5">
            <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
              {countryIndustryMetrics.productivity.label}
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-cyan-800 dark:text-cyan-300 tabular-nums">
              {formatCompactCurrency(countryIndustryMetrics.productivity.value)}
            </div>
            <div
              className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400"
              title={countryIndustryMetrics.productivity.provenance}
            >
              {countryIndustryMetrics.productivity.provenance}
            </div>
          </div>
        </div>

        {structuralTruth.findings.length > 0 && (
          <div className="space-y-2">
            {structuralTruth.findings.slice(0, 3).map((f) => (
              <div
                key={f.id}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  f.kind === 'strength'
                    ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                    : f.kind === 'bottleneck'
                      ? 'border-amber-500/30 bg-amber-500/[0.06]'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-950 dark:text-white">
                    {f.kind === 'strength' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : f.kind === 'bottleneck' ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Users className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                    )}
                    <span>{f.title}</span>
                  </span>
                  <span className="rounded bg-slate-900/10 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                    {f.metricBadge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                  {f.detail}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 1A. INTERACTIVE D3 LABOR DYNAMICS STACKED BAR CHART (FORMAL / INFORMAL / AI-EXPOSED) */}
      <WhenVisible minHeight={280}>
        <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl bg-slate-900/[0.05] dark:bg-white/[0.04]" />}>
          <LaborDynamicsChart
            country={country}
            overview={overview}
            indicators={indicators}
            workforceProfiles={workforceProfiles}
            visualTheme={visualTheme}
            selectedSector={selectedSector}
            onSelectSector={onSelectSector}
          />
        </Suspense>
      </WhenVisible>

      {/* 1B. DEEP SECTOR WORKFORCE, AGE PYRAMID, DEMOGRAPHICS & PUBLIC INTELLIGENCE */}
      <SectorWorkforceExplorer
        country={country}
        sectorId={selectedSector}
        sectorLabel={activeSectorMeta.label}
        visualTheme={visualTheme}
        profile={activeWorkforce}
        loading={isLoadingWorkforce}
        error={activeWorkforceError}
        onRefresh={() => onRequestWorkforce(country, selectedSector, true)}
      />

      {/* 2. MACRO SECTOR PERFORMANCE SCORECARD */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Sector Performance Scorecard (Official World Bank)
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Share of GDP &amp; Annual Real Growth %
          </span>
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border border-slate-900/10 dark:border-white/10">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-[11px] text-slate-600 dark:text-slate-400">
                <th className="px-3 py-2 font-medium">Sector</th>
                <th className="px-3 py-2 text-right font-medium">% of GDP</th>
                <th className="px-3 py-2 text-right font-medium">Latest YoY Growth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06]">
              {macroSectorRows.map((row) => {
                const growthVal = row.growth?.value ?? null;
                return (
                  <tr
                    key={row.key}
                    className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.02]"
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: row.color }}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {row.name}
                          </div>
                          <div className="text-[10.5px] text-slate-500">{row.note}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {row.share && Number.isFinite(row.share.value) ? (
                        <div>
                          <div className="font-semibold text-slate-950 dark:text-white">
                            {row.share.value.toFixed(1)}%
                          </div>
                          <div className="text-[10px] text-slate-500">{row.share.year}</div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500">{DATA_NA_LABEL}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {growthVal !== null && row.growth ? (
                        <div>
                          <div
                            className={`font-semibold ${
                              growthVal > 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : growthVal < 0
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {formatSignedPercent(growthVal, 1)}
                          </div>
                          <div className="text-[10px] text-slate-500">{row.growth.year}</div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500">{DATA_NA_LABEL}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 10-Year Sector Growth Trajectory */}
        <div className="mt-4 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200">
              10-Year Sector Annual Growth Trajectory (%)
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Real Value-Added Growth · World Bank
            </span>
          </div>

          {sectorGrowthTrendData.length >= 2 ? (
            <>
              <div className="mt-2.5 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={sectorGrowthTrendData}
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
                        `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(1)}%`,
                        String(name),
                      ]}
                    />
                    <ReferenceLine y={0} stroke="rgba(148,163,184,0.28)" />
                    <Line
                      type="monotone"
                      dataKey="manufacturing"
                      name="Manufacturing"
                      stroke={MACRO_SECTOR_COLORS.manufacturing}
                      strokeWidth={2.2}
                      dot={{ r: 2.5 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="industry"
                      name="Industry & Const."
                      stroke={MACRO_SECTOR_COLORS.industry}
                      strokeWidth={1.8}
                      dot={{ r: 2 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="services"
                      name="Services"
                      stroke={MACRO_SECTOR_COLORS.services}
                      strokeWidth={1.8}
                      dot={{ r: 2 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="agriculture"
                      name="Agriculture"
                      stroke={MACRO_SECTOR_COLORS.agriculture}
                      strokeWidth={1.8}
                      dot={{ r: 2 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: MACRO_SECTOR_COLORS.manufacturing }}
                  />
                  Manufacturing
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: MACRO_SECTOR_COLORS.industry }}
                  />
                  Industry
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: MACRO_SECTOR_COLORS.services }}
                  />
                  Services
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: MACRO_SECTOR_COLORS.agriculture }}
                  />
                  Agriculture
                </span>
              </div>
            </>
          ) : (
            <div className="mt-3 py-6 text-center text-xs text-slate-500">
              {DATA_NA_LABEL} — Multi-year sector growth series unavailable.
            </div>
          )}
        </div>
      </section>

      {/* 3. MERCHANDISE EXPORT COMPOSITION & INDUSTRIAL / EV READINESS */}
      <section className="rounded-xl glass-panel-subtle p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Export Structure &amp; Industrial Readiness
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            World Bank Trade, Power &amp; ICT
          </span>
        </div>

        <div className="mt-3">
          <div className="flex items-baseline justify-between text-xs text-slate-700 dark:text-slate-300">
            <span>Merchandise Export Composition</span>
            <span className="font-mono text-[10.5px] text-slate-500">
              % of Merchandise Exports
            </span>
          </div>
          {exportMix.length > 0 ? (
            <>
              <div className="mt-2 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                {exportMix.map((slice) => (
                  <div
                    key={slice.key}
                    style={{ width: `${slice.value}%`, backgroundColor: slice.color }}
                    title={`${slice.label}: ${slice.value.toFixed(1)}%`}
                  />
                ))}
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {exportMix
                  .filter((s) => s.key !== 'other')
                  .map((slice) => (
                    <div
                      key={slice.key}
                      className="rounded-lg border border-slate-900/10 dark:border-white/[0.07] bg-white/75 dark:bg-white/[0.02] px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-1.5 text-[10.5px] text-slate-600 dark:text-slate-400">
                        <span
                          className="h-2 w-2 shrink-0 rounded-sm"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.label}</span>
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                        <span className="text-xs font-semibold text-slate-950 dark:text-white">
                          {slice.value.toFixed(1)}%
                        </span>
                        {slice.year && (
                          <span className="text-[10px] text-slate-500">{slice.year}</span>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <div className="mt-2 rounded-lg border border-slate-900/10 dark:border-white/[0.07] bg-white/50 dark:bg-white/[0.02] py-4 text-center text-xs text-slate-500">
              {DATA_NA_LABEL} — Merchandise export breakdown unavailable.
            </div>
          )}
        </div>

        {/* 6 Industrial, Energy & Digital Readiness Tiles */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-900/10 dark:border-white/10 pt-3.5 sm:grid-cols-3">
          {[
            {
              label: 'Manufacturing Output',
              value: formatCompactCurrency(mfgUsd?.value),
              year: mfgUsd?.year ?? null,
              sub: 'NV.IND.MANF.CD',
            },
            {
              label: 'High-Tech Mfg Share',
              value: formatPtPercent(highTechExports),
              year: highTechExports?.year ?? null,
              sub: 'TX.VAL.TECH.MF.ZS',
            },
            {
              label: 'Electricity Access',
              value: formatPtPercent(elecAccess),
              year: elecAccess?.year ?? null,
              sub: 'EG.ELC.ACCS.ZS',
            },
            {
              label: 'Renewable Energy',
              value: formatPtPercent(renewableEnergy),
              year: renewableEnergy?.year ?? null,
              sub: 'EG.FEC.RNEW.ZS',
            },
            {
              label: 'Internet Adoption',
              value: formatPtPercent(internetUsers),
              year: internetUsers?.year ?? null,
              sub: 'IT.NET.USER.ZS',
            },
            {
              label: 'ICT / Transport Svcs',
              value:
                ictExports || transportExports
                  ? `${ictExports ? `${ictExports.value.toFixed(1)}%` : 'N/A'} · ${transportExports ? `${transportExports.value.toFixed(1)}%` : 'N/A'}`
                  : DATA_NA_LABEL,
              year: ictExports?.year ?? transportExports?.year ?? null,
              sub: 'ICT · Transport %',
            },
          ].map((tile) => {
            const isNA = tile.value === DATA_NA_LABEL;
            return (
              <div
                key={tile.label}
                className="rounded-lg border border-slate-900/10 dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.025] px-3 py-2.5"
              >
                <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                  {tile.label}
                </div>
                <div
                  className={`mt-1 font-mono font-semibold tabular-nums ${
                    isNA ? 'text-[11px] text-slate-500' : 'text-sm text-slate-950 dark:text-white'
                  }`}
                >
                  {tile.value}
                </div>
                <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-500">
                  <span className="truncate font-mono">{tile.sub}</span>
                  {tile.year && !isNA && <span className="font-mono tabular-nums">{tile.year}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. ECONOMIC SECTOR MIX DONUT & 10-YEAR GDP / GROWTH COMBO */}
      <div className={`grid gap-4 ${expanded ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <div className="rounded-xl glass-panel-subtle p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              GDP Pillar Composition (% of GDP)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              NV.AGR / IND / SRV
            </span>
          </div>

          {validDonutSectors.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={validDonutSectors}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {validDonutSectors.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown) => [`${Number(v).toFixed(1)}% of GDP`, 'Share']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-3">
                {gdpDonutSectors.map((sector) => (
                  <div key={sector.key}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: sector.color }}
                        />
                        {sector.name}
                      </span>
                      <span className="font-mono font-semibold text-slate-950 dark:text-white tabular-nums">
                        {sector.value !== null ? `${sector.value.toFixed(1)}%` : DATA_NA_LABEL}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        style={{
                          width: `${Math.max(0, Math.min(100, sector.value ?? 0))}%`,
                          backgroundColor: sector.color,
                        }}
                        className="h-full rounded-full"
                      />
                    </div>
                    {sector.year && (
                      <div className="mt-0.5 text-right font-mono text-[10px] text-slate-500 tabular-nums">
                        {sector.year}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4 py-8 text-center text-xs text-slate-500">
              {DATA_NA_LABEL} — Sector value-added breakdown unavailable.
            </div>
          )}
        </div>

        <div className="rounded-xl glass-panel-subtle p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              10-Year Nominal GDP &amp; Annual Growth
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Bars: USD B · Line: Growth %
            </span>
          </div>

          {economyComboData.length >= 2 ? (
            <div className="mt-3 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={economyComboData}
                  margin={{ top: 8, right: 6, left: -10, bottom: 0 }}
                >
                  <CartesianGrid stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={{ fill: axisTick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: axisTick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${v}B`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: isLight ? '#B45309' : '#FBBF24', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <ReferenceLine yAxisId="right" y={0} stroke="rgba(148,163,184,0.25)" />
                  <Bar
                    yAxisId="left"
                    dataKey="gdpBillions"
                    name="Nominal GDP ($B)"
                    fill="#0EA5E9"
                    fillOpacity={0.72}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="growthPct"
                    name="GDP Growth (%)"
                    stroke="#F59E0B"
                    strokeWidth={2.2}
                    dot={{ r: 3, fill: '#F59E0B' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 py-8 text-center text-xs text-slate-500">
              {DATA_NA_LABEL} — Multi-year GDP &amp; growth history unavailable.
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                Latest Annual GDP Growth
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                {latestGdpGrowth
                  ? `${formatSignedPercent(latestGdpGrowth.value, 1)} (${latestGdpGrowth.year})`
                  : DATA_NA_LABEL}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                Latest GDP per Capita
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums">
                {latestGdpPerCapita
                  ? `$${Math.round(latestGdpPerCapita.value).toLocaleString('en-US')} (${latestGdpPerCapita.year})`
                  : DATA_NA_LABEL}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
