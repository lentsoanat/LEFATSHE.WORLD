import type {
  CountryFullIndicators,
  CountryIndustrialSnapshot,
  CountryMetadata,
  CountryOverviewMetrics,
  IndicatorPoint,
  IndustrySectorId,
  RegionFocus,
  SubregionFilter,
} from '../types/atlas';
import { formatCompactCurrency, matchesRegionFocus } from './atlasMath';

export type IndustryRankingSortKey =
  | 'sales'
  | 'output'
  | 'industrialization'
  | 'growth'
  | 'productivity';

export type IndustrializationStageId =
  | 'advanced-industrial'
  | 'diversified-manufacturer'
  | 'emerging-industrializer'
  | 'service-led'
  | 'extractive-exporter'
  | 'agrarian-base'
  | 'insufficient-data';

export interface ProvenancedMetric {
  value: number | null;
  year: number | null;
  label: string;
  provenance: string;
  isDerived: boolean;
}

export interface IndustrializationStageInfo {
  id: IndustrializationStageId;
  badge: string;
  shortBadge: string;
  tone: 'emerald' | 'cyan' | 'sky' | 'indigo' | 'amber' | 'slate';
  industrializationScore: number | null;
  rationale: string;
}

export interface CountryIndustryMetrics {
  iso3: string;
  country: CountryMetadata;
  sectorId: IndustrySectorId;
  sales: ProvenancedMetric;
  output: ProvenancedMetric;
  share: ProvenancedMetric;
  growth: ProvenancedMetric;
  productivity: ProvenancedMetric;
  stage: IndustrializationStageInfo;
  processedExportPct: number | null;
  rawCommodityExportPct: number | null;
  capitalFormationPct: number | null;
  electricityAccessPct: number | null;
}

export interface RankedCountryIndustryRow extends CountryIndustryMetrics {
  rank: number;
  sortValue: number;
}

export interface CountryIndustryStanding {
  regionalRank: number | null;
  regionalTotal: number;
  regionalLeader: RankedCountryIndustryRow | null;
  globalRank: number | null;
  globalTotal: number;
  globalLeader: RankedCountryIndustryRow | null;
  sortBy: IndustryRankingSortKey;
}

export interface StructuralTruthFinding {
  id: string;
  kind: 'strength' | 'bottleneck' | 'neutral';
  title: string;
  detail: string;
  metricBadge: string;
}

export interface CountryStructuralTruthReport {
  iso3: string;
  countryName: string;
  sectorId: IndustrySectorId;
  stage: IndustrializationStageInfo;
  verdictHeadline: string;
  verdictSummary: string;
  beneficiation: {
    processedManufacturesPct: number | null;
    highTechOfMfgPct: number | null;
    rawExtractivePct: number | null;
    rawFoodPct: number | null;
    merchExportsUsd: number | null;
    merchYear: number | null;
    gapPctPoints: number | null;
    summary: string;
  };
  macroEnablers: {
    capitalFormationPctGdp: IndicatorPoint | null;
    fdiInflowsPctGdp: IndicatorPoint | null;
    tradeBalancePctGdp: { value: number; year: number } | null;
    resourceRentsPctGdp: IndicatorPoint | null;
    electricityAccessPct: IndicatorPoint | null;
    renewableEnergyPct: IndicatorPoint | null;
    internetUsersPct: IndicatorPoint | null;
  };
  findings: StructuralTruthFinding[];
}

export interface IndustrialTrajectoryPoint {
  year: string;
  mfgShareGdp: number | null;
  industryShareGdp: number | null;
  exportsShareGdp: number | null;
  agricultureShareGdp: number | null;
}

function validPt(pt: IndicatorPoint | null | undefined): IndicatorPoint | null {
  if (!pt || typeof pt.value !== 'number' || !Number.isFinite(pt.value)) return null;
  return pt;
}

function directMetric(
  pt: IndicatorPoint | null | undefined,
  label: string,
  code: string
): ProvenancedMetric {
  const clean = validPt(pt);
  if (!clean) {
    return {
      value: null,
      year: null,
      label,
      provenance: `${code} (not reported)`,
      isDerived: false,
    };
  }
  return {
    value: clean.value,
    year: clean.year,
    label,
    provenance: `${code} (${clean.year})`,
    isDerived: false,
  };
}

function shareTimesTotalMetric(
  sharePt: IndicatorPoint | null | undefined,
  totalPt: IndicatorPoint | null | undefined,
  label: string,
  shareCode: string,
  totalCode: string
): ProvenancedMetric {
  const s = validPt(sharePt);
  const t = validPt(totalPt);
  if (!s || !t || Math.abs(s.year - t.year) > 3) {
    return {
      value: null,
      year: null,
      label,
      provenance: `${shareCode} × ${totalCode} (not reported)`,
      isDerived: true,
    };
  }
  const year = Math.min(s.year, t.year);
  return {
    value: (s.value / 100) * t.value,
    year,
    label,
    provenance: `Derived: ${shareCode} (${s.value.toFixed(1)}%) × ${totalCode} (${year})`,
    isDerived: true,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Builds or enriches a CountryIndustrialSnapshot from per-country CountryFullIndicators + Overview.
 */
export function snapshotFromIndicators(
  indicators?: CountryFullIndicators | null,
  overview?: CountryOverviewMetrics | null,
  existing?: CountryIndustrialSnapshot | null
): CountryIndustrialSnapshot {
  const pick = (
    code: keyof CountryFullIndicators,
    fallback?: IndicatorPoint | null
  ): IndicatorPoint | null => {
    const fromInd = validPt(indicators?.[code]?.latest);
    if (fromInd) return fromInd;
    return validPt(fallback);
  };

  return {
    gdpUsd: pick('NY.GDP.MKTP.CD', existing?.gdpUsd ?? overview?.gdp),
    gdpPerCapitaUsd: pick('NY.GDP.PCAP.CD', existing?.gdpPerCapitaUsd ?? overview?.gdpPerCapita),
    gdpGrowthPct: pick('NY.GDP.MKTP.KD.ZG', existing?.gdpGrowthPct ?? overview?.gdpGrowth),
    mfgValueAddedUsd: pick('NV.IND.MANF.CD', existing?.mfgValueAddedUsd),
    mfgShareGdpPct: pick('NV.IND.MANF.ZS', existing?.mfgShareGdpPct),
    mfgGrowthPct: pick('NV.IND.MANF.KD.ZG', existing?.mfgGrowthPct),
    indShareGdpPct: pick('NV.IND.TOTL.ZS', existing?.indShareGdpPct),
    indGrowthPct: pick('NV.IND.TOTL.KD.ZG', existing?.indGrowthPct),
    agrShareGdpPct: pick('NV.AGR.TOTL.ZS', existing?.agrShareGdpPct),
    agrGrowthPct: pick('NV.AGR.TOTL.KD.ZG', existing?.agrGrowthPct),
    srvShareGdpPct: pick('NV.SRV.TOTL.ZS', existing?.srvShareGdpPct),
    srvGrowthPct: pick('NV.SRV.TOTL.KD.ZG', existing?.srvGrowthPct),
    merchExportsUsd: pick('TX.VAL.MRCH.CD.WT', existing?.merchExportsUsd),
    serviceExportsUsd: pick('BX.GSR.NFSV.CD', existing?.serviceExportsUsd),
    mfgExportsPctMerch: pick('TX.VAL.MANF.ZS.UN', existing?.mfgExportsPctMerch),
    highTechExportsUsd: pick('TX.VAL.TECH.CD', existing?.highTechExportsUsd),
    highTechExportsPctMfg: pick('TX.VAL.TECH.MF.ZS', existing?.highTechExportsPctMfg),
    fuelExportsPctMerch: pick('TX.VAL.FUEL.ZS.UN', existing?.fuelExportsPctMerch),
    oresMetalsExportsPctMerch: pick('TX.VAL.MMTL.ZS.UN', existing?.oresMetalsExportsPctMerch),
    foodExportsPctMerch: pick('TX.VAL.FOOD.ZS.UN', existing?.foodExportsPctMerch),
    ictServiceExportsUsd: pick('BX.GSR.CCIS.CD', existing?.ictServiceExportsUsd),
    ictServiceExportsPct: pick('BX.GSR.CCIS.ZS', existing?.ictServiceExportsPct),
    transportServiceExportsPct: pick('BX.GSR.TRAN.ZS', existing?.transportServiceExportsPct),
    tourismReceiptsUsd: pick('ST.INT.RCPT.CD', existing?.tourismReceiptsUsd),
    exportsPctGdp: pick('NE.EXP.GNFS.ZS', existing?.exportsPctGdp),
    importsPctGdp: pick('NE.IMP.GNFS.ZS', existing?.importsPctGdp),
    fdiNetInflowsPctGdp: pick('BX.KLT.DINV.WD.GD.ZS', existing?.fdiNetInflowsPctGdp),
    capitalFormationPctGdp: pick('NE.GDI.FTOT.ZS', existing?.capitalFormationPctGdp),
    naturalResourceRentsPctGdp: pick('NY.GDP.TOTL.RT.ZS', existing?.naturalResourceRentsPctGdp),
    mineralRentsPctGdp: pick('NY.GDP.MINR.RT.ZS', existing?.mineralRentsPctGdp),
    healthSpendPctGdp: pick('SH.XPD.CHEX.GD.ZS', existing?.healthSpendPctGdp),
    educationSpendPctGdp: pick('SE.XPD.TOTL.GD.ZS', existing?.educationSpendPctGdp),
    militarySpendPctGdp: pick('MS.MIL.XPND.GD.ZS', existing?.militarySpendPctGdp),
    electricityAccessPct: pick('EG.ELC.ACCS.ZS', existing?.electricityAccessPct),
    renewableEnergyPct: pick(
      'EG.FEC.RNEW.ZS',
      existing?.renewableEnergyPct ?? overview?.renewableEnergy
    ),
    internetUsersPct: pick(
      'IT.NET.USER.ZS',
      existing?.internetUsersPct ?? overview?.internetUsers
    ),
    totalLaborForce: pick('SL.TLF.TOTL.IN', existing?.totalLaborForce),
    unemploymentPct: pick(
      'SL.UEM.TOTL.ZS',
      existing?.unemploymentPct ?? overview?.unemployment
    ),
    indEmploymentPct: pick('SL.IND.EMPL.ZS', existing?.indEmploymentPct),
    agrEmploymentPct: pick('SL.AGR.EMPL.ZS', existing?.agrEmploymentPct),
    srvEmploymentPct: pick('SL.SRV.EMPL.ZS', existing?.srvEmploymentPct),
  };
}

/**
 * Classifies a country's structural industrialization depth on a transparent 0-100 scale
 * grounded exclusively in published World Bank national-accounts and trade-composition series.
 */
export function classifyIndustrializationStage(
  snap: CountryIndustrialSnapshot | null | undefined
): IndustrializationStageInfo {
  if (!snap) {
    return {
      id: 'insufficient-data',
      badge: 'Awaiting Official Series',
      shortBadge: 'Unclassified',
      tone: 'slate',
      industrializationScore: null,
      rationale: 'Insufficient World Bank national-accounts or merchandise-trade series to classify.',
    };
  }

  const mfgGdp = snap.mfgShareGdpPct?.value ?? null;
  const indGdp = snap.indShareGdpPct?.value ?? null;
  const srvGdp = snap.srvShareGdpPct?.value ?? null;
  const agrEmpl = snap.agrEmploymentPct?.value ?? null;
  const mfgExp = snap.mfgExportsPctMerch?.value ?? null;
  const highTech = snap.highTechExportsPctMfg?.value ?? null;
  const fuelExp = snap.fuelExportsPctMerch?.value ?? 0;
  const oresExp = snap.oresMetalsExportsPctMerch?.value ?? 0;
  const rawExtractive =
    snap.fuelExportsPctMerch !== null || snap.oresMetalsExportsPctMerch !== null
      ? fuelExp + oresExp
      : null;
  const resourceRents = snap.naturalResourceRentsPctGdp?.value ?? null;
  const capForm = snap.capitalFormationPctGdp?.value ?? null;
  const elec = snap.electricityAccessPct?.value ?? null;

  const availableSignals = [
    mfgGdp,
    indGdp,
    mfgExp,
    rawExtractive,
    srvGdp,
    resourceRents,
  ].filter((v) => v !== null).length;
  if (availableSignals < 2) {
    return {
      id: 'insufficient-data',
      badge: 'Partial Series',
      shortBadge: 'Partial Data',
      tone: 'slate',
      industrializationScore: null,
      rationale: 'Fewer than two structural GDP or trade-share indicators are published.',
    };
  }

  // Only emit a 0–100 Industrialization Depth Score when at least one core manufacturing/export
  // pillar (NV.IND.MANF.ZS or TX.VAL.MANF.ZS.UN) is published.
  // Missing highTech is scored conservatively as 0 rather than dropped from the denominator,
  // so countries without reported high-tech exports never leapfrog actual high-tech exporters.
  const hasCoreMfgSignal = mfgGdp !== null || mfgExp !== null;
  let weightedSum = 0;
  let weightTotal = 0;

  if (mfgGdp !== null) {
    weightedSum += clamp((mfgGdp / 24) * 100, 0, 100) * 0.30;
    weightTotal += 0.30;
  }
  if (mfgExp !== null) {
    weightedSum += clamp((mfgExp / 75) * 100, 0, 100) * 0.26;
    weightTotal += 0.26;
  }
  // Always keep high-tech weight (0.14) in the denominator when core signals exist
  weightedSum += clamp(((highTech ?? 0) / 25) * 100, 0, 100) * 0.14;
  weightTotal += 0.14;

  if (capForm !== null) {
    weightedSum += clamp((capForm / 28) * 100, 0, 100) * 0.12;
    weightTotal += 0.12;
  }
  if (elec !== null) {
    weightedSum += clamp(elec, 0, 100) * 0.18;
    weightTotal += 0.18;
  }

  const score: number | null = (() => {
    if (!hasCoreMfgSignal || weightTotal < 0.56) return null;
    const rawScore = weightedSum / weightTotal;
    const extractivePenalty =
      rawExtractive !== null && rawExtractive > 65 && (mfgGdp ?? 0) < 12
        ? Math.min(16, (rawExtractive - 65) * 0.4)
        : (resourceRents ?? 0) >= 18 && (mfgGdp ?? 0) < 10
          ? Math.min(16, ((resourceRents ?? 18) - 12) * 0.5)
          : 0;
    return Number(clamp(rawScore - extractivePenalty, 2, 99).toFixed(1));
  })();

  if ((mfgExp ?? 0) >= 62 && (highTech ?? 0) >= 14 && (mfgGdp ?? 0) >= 13 && (elec ?? 100) >= 80) {
    return {
      id: 'advanced-industrial',
      badge: 'Advanced Industrial & High-Tech Leader',
      shortBadge: 'Advanced Industrial',
      tone: 'emerald',
      industrializationScore: score,
      rationale: `Manufactures represent ${mfgExp?.toFixed(1)}% of merchandise exports with ${highTech?.toFixed(1)}% high-tech intensity and ${mfgGdp?.toFixed(1)}% manufacturing GDP share.`,
    };
  }

  if (
    ((mfgExp ?? 0) >= 45 || ((mfgGdp ?? 0) >= 15 && (mfgExp ?? 0) >= 32)) &&
    (elec === null || elec >= 55) &&
    (mfgGdp === null || mfgGdp >= 10)
  ) {
    return {
      id: 'diversified-manufacturer',
      badge: 'Diversified Manufacturing & Export Hub',
      shortBadge: 'Manufacturing Hub',
      tone: 'cyan',
      industrializationScore: score,
      rationale: `Strong factory export base (${mfgExp !== null ? `${mfgExp.toFixed(1)}% manufactures in exports` : 'diversified output'}${mfgGdp !== null ? `, ${mfgGdp.toFixed(1)}% mfg share of GDP` : ''}).`,
    };
  }

  const isResourceExtractive =
    (rawExtractive !== null && rawExtractive >= 52 && (mfgExp ?? 0) < 30) ||
    ((resourceRents ?? 0) >= 18 && (mfgGdp ?? 0) < 10 && (mfgExp ?? 0) < 25);

  if (isResourceExtractive) {
    const basisNote =
      rawExtractive !== null
        ? `Unprocessed fuels & ores/metals account for ${rawExtractive.toFixed(1)}% of merchandise exports`
        : `Natural resource rents account for ${resourceRents?.toFixed(1)}% of GDP`;
    return {
      id: 'extractive-exporter',
      badge: 'Raw Commodity & Extractive Exporter',
      shortBadge: 'Extractive Exporter',
      tone: 'amber',
      industrializationScore: score,
      rationale: `${basisNote}${mfgGdp !== null ? ` vs ${mfgGdp.toFixed(1)}% domestic manufacturing GDP share` : ''}, signaling major midstream beneficiation upside.`,
    };
  }

  if ((mfgGdp ?? 0) >= 11 || ((capForm ?? 0) >= 23 && (indGdp ?? 0) >= 22 && (mfgGdp === null || mfgGdp >= 9))) {
    return {
      id: 'emerging-industrializer',
      badge: 'Emerging Processing & Industrializing Hub',
      shortBadge: 'Emerging Industrial',
      tone: 'sky',
      industrializationScore: score,
      rationale: `Expanding industrial base (${mfgGdp !== null ? `${mfgGdp.toFixed(1)}% manufacturing GDP` : `${indGdp?.toFixed(1)}% total industry GDP`}${capForm !== null ? `, ${capForm.toFixed(1)}% fixed capital investment` : ''}).`,
    };
  }

  if ((srvGdp ?? 0) >= 54 && (agrEmpl === null || agrEmpl < 35)) {
    return {
      id: 'service-led',
      badge: 'Service, Trade & Financial Hub',
      shortBadge: 'Service-Led Economy',
      tone: 'indigo',
      industrializationScore: score,
      rationale: `Services generate ${srvGdp?.toFixed(1)}% of GDP, anchored by trade, tourism, telecoms, or financial intermediation.`,
    };
  }

  return {
    id: 'agrarian-base',
    badge: 'Agrarian & Early Industrializing Base',
    shortBadge: 'Early Industrializing',
    tone: 'slate',
    industrializationScore: score,
    rationale: `Primary agriculture & informal services remain the main employment base${agrEmpl !== null ? ` (${agrEmpl.toFixed(1)}% agricultural employment)` : ''}, with high headroom for agro-processing and grid buildout.`,
  };
}

function computeSectorProductivity(
  outputUsd: ProvenancedMetric,
  laborForceRaw: IndicatorPoint | null,
  unemploymentRaw: IndicatorPoint | null,
  sectorEmplPctRaw: IndicatorPoint | null,
  emplCode: string,
  sectorWorkersName: string
): ProvenancedMetric {
  const laborForcePt = validPt(laborForceRaw);
  const unempPt = validPt(unemploymentRaw);
  const sectorEmplPctPt = validPt(sectorEmplPctRaw);

  if (outputUsd.value === null || !laborForcePt || laborForcePt.value <= 0) {
    return {
      value: null,
      year: null,
      label: `Output per ${sectorWorkersName}`,
      provenance: 'Value-added / ILO workforce (not reported)',
      isDerived: true,
    };
  }
  const employedPool =
    unempPt && unempPt.value >= 0 && unempPt.value < 80
      ? laborForcePt.value * (1 - unempPt.value / 100)
      : laborForcePt.value;

  if (!sectorEmplPctPt) {
    if (emplCode === 'SL.TLF.TOTL.IN') {
      const yr = Math.min(outputUsd.year ?? laborForcePt.year, laborForcePt.year);
      return {
        value: outputUsd.value / employedPool,
        year: yr,
        label: 'Output per Employed Worker',
        provenance: unempPt
          ? `Derived: NY.GDP.MKTP.CD ÷ Employed Labor Force (${yr})`
          : `Derived: NY.GDP.MKTP.CD ÷ SL.TLF.TOTL.IN (${yr})`,
        isDerived: true,
      };
    }
    return {
      value: null,
      year: null,
      label: `Output per ${sectorWorkersName}`,
      provenance: `${emplCode} (not reported)`,
      isDerived: true,
    };
  }
  const workers = (sectorEmplPctPt.value / 100) * employedPool;
  if (workers < 500) {
    return {
      value: null,
      year: null,
      label: `Output per ${sectorWorkersName}`,
      provenance: `${emplCode} sample too small`,
      isDerived: true,
    };
  }
  const yr = Math.min(
    outputUsd.year ?? sectorEmplPctPt.year,
    sectorEmplPctPt.year,
    laborForcePt.year
  );
  return {
    value: outputUsd.value / workers,
    year: yr,
    label: `Output per ${sectorWorkersName}`,
    provenance: `Derived: Value Added ÷ (${emplCode} × Employed Workforce) (${yr})`,
    isDerived: true,
  };
}

/**
 * Computes verifiable Sales/Export USD, Domestic Output USD, Share %, Growth %,
 * Output per Worker, and Industrialization Stage for a single country and industry.
 */
export function computeCountryIndustryMetrics(
  country: CountryMetadata,
  snapshot: CountryIndustrialSnapshot | null | undefined,
  sectorId: IndustrySectorId
): CountryIndustryMetrics {
  const s: CountryIndustrialSnapshot = snapshot ?? snapshotFromIndicators(null, null, null);
  const stage = classifyIndustrializationStage(s);

  // Shared building blocks
  const mfgVaUsd: ProvenancedMetric = validPt(s.mfgValueAddedUsd)
    ? directMetric(s.mfgValueAddedUsd, 'Manufacturing Value Added', 'NV.IND.MANF.CD')
    : shareTimesTotalMetric(
        s.mfgShareGdpPct,
        s.gdpUsd,
        'Manufacturing Value Added',
        'NV.IND.MANF.ZS',
        'NY.GDP.MKTP.CD'
      );

  const indVaUsd = shareTimesTotalMetric(
    s.indShareGdpPct,
    s.gdpUsd,
    'Industry & Construction Value Added',
    'NV.IND.TOTL.ZS',
    'NY.GDP.MKTP.CD'
  );

  const nonMfgIndUsd: ProvenancedMetric = (() => {
    const indS = validPt(s.indShareGdpPct);
    const mfgS = validPt(s.mfgShareGdpPct);
    const gdp = validPt(s.gdpUsd);
    if (indS && mfgS && gdp && Math.abs(indS.year - mfgS.year) <= 2 && Math.abs(indS.year - gdp.year) <= 3) {
      const yr = Math.min(indS.year, mfgS.year, gdp.year);
      const nonMfgPct = Math.max(0, indS.value - mfgS.value);
      return {
        value: (nonMfgPct / 100) * gdp.value,
        year: yr,
        label: 'Mining, Energy & Construction Output',
        provenance: `Derived: (NV.IND.TOTL.ZS − NV.IND.MANF.ZS) × NY.GDP.MKTP.CD (${yr})`,
        isDerived: true,
      };
    }
    if (
      indVaUsd.value !== null &&
      mfgVaUsd.value !== null &&
      Math.abs((indVaUsd.year ?? 0) - (mfgVaUsd.year ?? 0)) <= 2
    ) {
      const yr = Math.min(indVaUsd.year ?? 9999, mfgVaUsd.year ?? 9999);
      return {
        value: Math.max(0, indVaUsd.value - mfgVaUsd.value),
        year: Number.isFinite(yr) && yr < 9999 ? yr : null,
        label: 'Mining, Energy & Construction Output',
        provenance: `Derived: Industry VA − Manufacturing VA (${yr})`,
        isDerived: true,
      };
    }
    return indVaUsd;
  })();

  const agrVaUsd = shareTimesTotalMetric(
    s.agrShareGdpPct,
    s.gdpUsd,
    'Agriculture Value Added',
    'NV.AGR.TOTL.ZS',
    'NY.GDP.MKTP.CD'
  );

  const srvVaUsd = shareTimesTotalMetric(
    s.srvShareGdpPct,
    s.gdpUsd,
    'Services Value Added',
    'NV.SRV.TOTL.ZS',
    'NY.GDP.MKTP.CD'
  );

  const mfgExportsUsd = shareTimesTotalMetric(
    s.mfgExportsPctMerch,
    s.merchExportsUsd,
    'Manufactured Export Sales',
    'TX.VAL.MANF.ZS.UN',
    'TX.VAL.MRCH.CD.WT'
  );

  const highTechUsd: ProvenancedMetric = validPt(s.highTechExportsUsd)
    ? directMetric(s.highTechExportsUsd, 'High-Tech Manufactured Exports', 'TX.VAL.TECH.CD')
    : s.highTechExportsPctMfg && mfgExportsUsd.value !== null
      ? {
          value: (s.highTechExportsPctMfg.value / 100) * mfgExportsUsd.value,
          year: Math.min(s.highTechExportsPctMfg.year, mfgExportsUsd.year ?? 9999),
          label: 'High-Tech Manufactured Exports',
          provenance: `Derived: TX.VAL.TECH.MF.ZS × Manufactured Exports`,
          isDerived: true,
        }
      : directMetric(null, 'High-Tech Manufactured Exports', 'TX.VAL.TECH.CD');

  const oresExportsUsd = shareTimesTotalMetric(
    s.oresMetalsExportsPctMerch,
    s.merchExportsUsd,
    'Ores & Metals Export Sales',
    'TX.VAL.MMTL.ZS.UN',
    'TX.VAL.MRCH.CD.WT'
  );

  const mineralRentsUsd = shareTimesTotalMetric(
    s.mineralRentsPctGdp,
    s.gdpUsd,
    'Mineral Resource Rents',
    'NY.GDP.MINR.RT.ZS',
    'NY.GDP.MKTP.CD'
  );

  const fuelExportsUsd = shareTimesTotalMetric(
    s.fuelExportsPctMerch,
    s.merchExportsUsd,
    'Fuel & Hydrocarbon Export Sales',
    'TX.VAL.FUEL.ZS.UN',
    'TX.VAL.MRCH.CD.WT'
  );

  const foodExportsUsd = shareTimesTotalMetric(
    s.foodExportsPctMerch,
    s.merchExportsUsd,
    'Food & Agri Export Sales',
    'TX.VAL.FOOD.ZS.UN',
    'TX.VAL.MRCH.CD.WT'
  );

  const ictExportsUsd: ProvenancedMetric = validPt(s.ictServiceExportsUsd)
    ? directMetric(s.ictServiceExportsUsd, 'ICT Service Exports', 'BX.GSR.CCIS.CD')
    : shareTimesTotalMetric(
        s.ictServiceExportsPct,
        s.serviceExportsUsd,
        'ICT Service Exports',
        'BX.GSR.CCIS.ZS',
        'BX.GSR.NFSV.CD'
      );

  const serviceExportsUsd = directMetric(
    s.serviceExportsUsd,
    'Commercial Service Exports',
    'BX.GSR.NFSV.CD'
  );

  const tourismUsd = directMetric(
    s.tourismReceiptsUsd,
    'International Tourism Receipts',
    'ST.INT.RCPT.CD'
  );

  const transportExportsUsd = shareTimesTotalMetric(
    s.transportServiceExportsPct,
    s.serviceExportsUsd,
    'Transport & Logistics Service Exports',
    'BX.GSR.TRAN.ZS',
    'BX.GSR.NFSV.CD'
  );

  const totalExportsUsd: ProvenancedMetric = (() => {
    const merch = validPt(s.merchExportsUsd);
    const srv = validPt(s.serviceExportsUsd);
    if (merch && srv) {
      const yr = Math.min(merch.year, srv.year);
      return {
        value: merch.value + srv.value,
        year: yr,
        label: 'Goods & Service Export Sales',
        provenance: `TX.VAL.MRCH.CD.WT + BX.GSR.NFSV.CD (${yr})`,
        isDerived: true,
      };
    }
    if (merch) {
      return directMetric(merch, 'Merchandise Export Sales', 'TX.VAL.MRCH.CD.WT');
    }
    return shareTimesTotalMetric(
      s.exportsPctGdp,
      s.gdpUsd,
      'Goods & Service Exports',
      'NE.EXP.GNFS.ZS',
      'NY.GDP.MKTP.CD'
    );
  })();

  const indProductivity = computeSectorProductivity(
    indVaUsd,
    s.totalLaborForce,
    s.unemploymentPct,
    s.indEmploymentPct,
    'SL.IND.EMPL.ZS',
    'Industrial Worker'
  );
  const agrProductivity = computeSectorProductivity(
    agrVaUsd,
    s.totalLaborForce,
    s.unemploymentPct,
    s.agrEmploymentPct,
    'SL.AGR.EMPL.ZS',
    'Farm Worker'
  );
  const srvProductivity = computeSectorProductivity(
    srvVaUsd,
    s.totalLaborForce,
    s.unemploymentPct,
    s.srvEmploymentPct,
    'SL.SRV.EMPL.ZS',
    'Services Worker'
  );
  const allProductivity = computeSectorProductivity(
    directMetric(s.gdpUsd, 'Nominal GDP', 'NY.GDP.MKTP.CD'),
    s.totalLaborForce,
    s.unemploymentPct,
    null,
    'SL.TLF.TOTL.IN',
    'Worker'
  );

  let sales: ProvenancedMetric;
  let output: ProvenancedMetric;
  let share: ProvenancedMetric;
  let growth: ProvenancedMetric;
  let productivity: ProvenancedMetric;

  switch (sectorId) {
    case 'manufacturing':
      sales = mfgExportsUsd;
      output = mfgVaUsd;
      share = directMetric(s.mfgShareGdpPct, 'Manufacturing % of GDP', 'NV.IND.MANF.ZS');
      growth = directMetric(s.mfgGrowthPct, 'Manufacturing Real Growth', 'NV.IND.MANF.KD.ZG');
      productivity = indProductivity;
      break;

    case 'mining':
      sales = oresExportsUsd;
      output = nonMfgIndUsd.value !== null ? nonMfgIndUsd : mineralRentsUsd;
      share = directMetric(
        s.oresMetalsExportsPctMerch,
        'Ores & Metals % of Exports',
        'TX.VAL.MMTL.ZS.UN'
      );
      growth = directMetric(s.indGrowthPct, 'Industry Real Growth', 'NV.IND.TOTL.KD.ZG');
      productivity = indProductivity;
      break;

    case 'energy':
      sales = fuelExportsUsd;
      output = nonMfgIndUsd;
      share = directMetric(
        s.renewableEnergyPct,
        'Renewable Share of Final Energy',
        'EG.FEC.RNEW.ZS'
      );
      growth = directMetric(s.indGrowthPct, 'Industry Real Growth', 'NV.IND.TOTL.KD.ZG');
      productivity = indProductivity;
      break;

    case 'ev':
      sales = mfgExportsUsd;
      output = mfgVaUsd;
      share = directMetric(
        s.mfgExportsPctMerch,
        'Manufactures % of Exports',
        'TX.VAL.MANF.ZS.UN'
      );
      growth = directMetric(s.mfgGrowthPct, 'Manufacturing Real Growth', 'NV.IND.MANF.KD.ZG');
      productivity = indProductivity;
      break;

    case 'ice':
      sales = mfgExportsUsd;
      output = mfgVaUsd;
      share = directMetric(
        s.mfgExportsPctMerch,
        'Manufactures % of Exports',
        'TX.VAL.MANF.ZS.UN'
      );
      growth = directMetric(s.mfgGrowthPct, 'Manufacturing Real Growth', 'NV.IND.MANF.KD.ZG');
      productivity = indProductivity;
      break;

    case 'tech': {
      if (ictExportsUsd.value !== null && highTechUsd.value !== null) {
        const yr = Math.min(ictExportsUsd.year ?? 9999, highTechUsd.year ?? 9999);
        sales = {
          value: ictExportsUsd.value + highTechUsd.value,
          year: yr < 9999 ? yr : null,
          label: 'ICT Services + High-Tech Exports',
          provenance: `BX.GSR.CCIS.CD + TX.VAL.TECH.CD (${yr})`,
          isDerived: true,
        };
      } else {
        sales = ictExportsUsd.value !== null ? ictExportsUsd : highTechUsd;
      }
      output = srvVaUsd;
      share = directMetric(
        s.ictServiceExportsPct,
        'ICT % of Service Exports',
        'BX.GSR.CCIS.ZS'
      );
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;
    }

    case 'agriculture':
      sales = foodExportsUsd;
      output = agrVaUsd;
      share = directMetric(s.agrShareGdpPct, 'Agriculture % of GDP', 'NV.AGR.TOTL.ZS');
      growth = directMetric(s.agrGrowthPct, 'Agriculture Real Growth', 'NV.AGR.TOTL.KD.ZG');
      productivity = agrProductivity;
      break;

    case 'finance':
      sales = serviceExportsUsd;
      output = srvVaUsd;
      share = directMetric(s.srvShareGdpPct, 'Services % of GDP', 'NV.SRV.TOTL.ZS');
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;

    case 'healthcare':
      sales = shareTimesTotalMetric(
        s.healthSpendPctGdp,
        s.gdpUsd,
        'National Health Expenditure',
        'SH.XPD.CHEX.GD.ZS',
        'NY.GDP.MKTP.CD'
      );
      output = mfgVaUsd;
      share = directMetric(s.healthSpendPctGdp, 'Health Spend % of GDP', 'SH.XPD.CHEX.GD.ZS');
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;

    case 'construction':
      sales = shareTimesTotalMetric(
        s.capitalFormationPctGdp,
        s.gdpUsd,
        'Gross Fixed Capital Investment',
        'NE.GDI.FTOT.ZS',
        'NY.GDP.MKTP.CD'
      );
      output = indVaUsd;
      share = directMetric(
        s.capitalFormationPctGdp,
        'Capital Formation % of GDP',
        'NE.GDI.FTOT.ZS'
      );
      growth = directMetric(s.indGrowthPct, 'Industry & Const. Growth', 'NV.IND.TOTL.KD.ZG');
      productivity = indProductivity;
      break;

    case 'services':
      sales = serviceExportsUsd;
      output = srvVaUsd;
      share = directMetric(s.srvShareGdpPct, 'Services % of GDP', 'NV.SRV.TOTL.ZS');
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;

    case 'tourism':
      sales = tourismUsd.value !== null ? tourismUsd : transportExportsUsd;
      output = srvVaUsd;
      share = directMetric(
        s.transportServiceExportsPct,
        'Transport & Travel % of Service Exports',
        'BX.GSR.TRAN.ZS'
      );
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;

    case 'education':
      sales = shareTimesTotalMetric(
        s.educationSpendPctGdp,
        s.gdpUsd,
        'Public Education Expenditure',
        'SE.XPD.TOTL.GD.ZS',
        'NY.GDP.MKTP.CD'
      );
      output = srvVaUsd;
      share = directMetric(
        s.educationSpendPctGdp,
        'Education Spend % of GDP',
        'SE.XPD.TOTL.GD.ZS'
      );
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;

    case 'creative':
      sales = ictExportsUsd;
      output = srvVaUsd;
      share = directMetric(s.internetUsersPct, 'Internet Adoption %', 'IT.NET.USER.ZS');
      growth = directMetric(s.srvGrowthPct, 'Services Real Growth', 'NV.SRV.TOTL.KD.ZG');
      productivity = srvProductivity;
      break;

    case 'aerospace':
      sales = highTechUsd;
      output = shareTimesTotalMetric(
        s.militarySpendPctGdp,
        s.gdpUsd,
        'Sovereign Aerospace & Defense Spend',
        'MS.MIL.XPND.GD.ZS',
        'NY.GDP.MKTP.CD'
      );
      share = directMetric(
        s.highTechExportsPctMfg,
        'High-Tech % of Mfg Exports',
        'TX.VAL.TECH.MF.ZS'
      );
      growth = directMetric(s.mfgGrowthPct, 'Manufacturing Real Growth', 'NV.IND.MANF.KD.ZG');
      productivity = indProductivity;
      break;

    case 'all':
    default:
      sales = totalExportsUsd;
      output = directMetric(s.gdpUsd, 'Nominal GDP Output', 'NY.GDP.MKTP.CD');
      share = directMetric(s.indShareGdpPct, 'Industry & Const. % of GDP', 'NV.IND.TOTL.ZS');
      growth = directMetric(s.gdpGrowthPct, 'Real GDP Growth', 'NY.GDP.MKTP.KD.ZG');
      productivity = allProductivity;
      break;
  }

  const rawCommodityExportPct =
    s.fuelExportsPctMerch !== null || s.oresMetalsExportsPctMerch !== null
      ? (s.fuelExportsPctMerch?.value ?? 0) + (s.oresMetalsExportsPctMerch?.value ?? 0)
      : null;

  return {
    iso3: country.cca3,
    country,
    sectorId,
    sales,
    output,
    share,
    growth,
    productivity,
    stage,
    processedExportPct: s.mfgExportsPctMerch?.value ?? null,
    rawCommodityExportPct,
    capitalFormationPct: s.capitalFormationPctGdp?.value ?? null,
    electricityAccessPct: s.electricityAccessPct?.value ?? null,
  };
}

export function extractSortValue(
  row: CountryIndustryMetrics,
  sortBy: IndustryRankingSortKey
): number | null {
  switch (sortBy) {
    case 'sales':
      return row.sales.value;
    case 'output':
      return row.output.value;
    case 'industrialization':
      return row.sectorId === 'all' || row.sectorId === 'manufacturing' || row.sectorId === 'ev' || row.sectorId === 'ice'
        ? row.stage.industrializationScore ?? row.share.value
        : row.share.value ?? row.stage.industrializationScore;
    case 'growth':
      return row.growth.value;
    case 'productivity':
      return row.productivity.value;
    default:
      return row.sales.value;
  }
}

/**
 * Ranks all countries in the requested regional scope for a given industry & sort dimension.
 */
export function rankCountriesForIndustry(params: {
  countries: CountryMetadata[];
  snapshotsByIso3: Record<string, CountryIndustrialSnapshot>;
  sectorId: IndustrySectorId;
  regionFocus: RegionFocus;
  subregion?: SubregionFilter;
  sortBy: IndustryRankingSortKey;
}): RankedCountryIndustryRow[] {
  const {
    countries,
    snapshotsByIso3,
    sectorId,
    regionFocus,
    subregion = 'All',
    sortBy,
  } = params;

  const scoped = countries.filter((c) => matchesRegionFocus(c, regionFocus, subregion));
  const withValues: Array<CountryIndustryMetrics & { sortValue: number }> = [];

  for (const c of scoped) {
    const metrics = computeCountryIndustryMetrics(c, snapshotsByIso3[c.cca3], sectorId);
    const val = extractSortValue(metrics, sortBy);
    if (val !== null && Number.isFinite(val)) {
      withValues.push({ ...metrics, sortValue: val });
    }
  }

  withValues.sort((a, b) => {
    if (b.sortValue !== a.sortValue) return b.sortValue - a.sortValue;
    return (b.output.value ?? 0) - (a.output.value ?? 0);
  });

  return withValues.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

/**
 * Computes a country's exact Regional Rank (e.g. Africa or Europe) and Global Rank for an industry.
 */
export function computeCountryIndustryStanding(params: {
  iso3: string;
  countries: CountryMetadata[];
  snapshotsByIso3: Record<string, CountryIndustrialSnapshot>;
  sectorId: IndustrySectorId;
  regionFocus: RegionFocus;
  sortBy?: IndustryRankingSortKey;
}): CountryIndustryStanding {
  const sortBy = params.sortBy ?? 'sales';
  const effectiveRegion: RegionFocus =
    params.regionFocus === 'global'
      ? params.countries.find((c) => c.cca3 === params.iso3)?.isSovereignAfrica
        ? 'africa'
        : 'global'
      : params.regionFocus;

  const hasGlobalPool = params.countries.some((c) => !c.isSovereignAfrica);

  const regionalRows = rankCountriesForIndustry({
    countries: params.countries,
    snapshotsByIso3: params.snapshotsByIso3,
    sectorId: params.sectorId,
    regionFocus: effectiveRegion,
    subregion: 'All',
    sortBy,
  });

  const globalRows = !hasGlobalPool
    ? []
    : effectiveRegion === 'global'
      ? regionalRows
      : rankCountriesForIndustry({
          countries: params.countries,
          snapshotsByIso3: params.snapshotsByIso3,
          sectorId: params.sectorId,
          regionFocus: 'global',
          subregion: 'All',
          sortBy,
        });

  const regMatch = regionalRows.find((r) => r.iso3 === params.iso3) ?? null;
  const globMatch = hasGlobalPool
    ? globalRows.find((r) => r.iso3 === params.iso3) ?? null
    : null;

  return {
    regionalRank: regMatch?.rank ?? null,
    regionalTotal: regionalRows.length,
    regionalLeader: regionalRows[0] ?? null,
    globalRank: globMatch?.rank ?? null,
    globalTotal: globalRows.length,
    globalLeader: globalRows[0] ?? null,
    sortBy,
  };
}

/**
 * Generates an unvarnished, strictly evidence-backed Country Structural Truth diagnostic
 * explaining value-chain capture, raw-commodity vs factory balance, investment, and bottlenecks.
 */
export function buildCountryStructuralTruthReport(
  country: CountryMetadata,
  snapshot: CountryIndustrialSnapshot | null | undefined,
  sectorId: IndustrySectorId
): CountryStructuralTruthReport {
  const s = snapshot ?? snapshotFromIndicators(null, null, null);
  const stage = classifyIndustrializationStage(s);
  const metrics = computeCountryIndustryMetrics(country, s, sectorId);

  const mfgExp = s.mfgExportsPctMerch?.value ?? null;
  const highTechPct = s.highTechExportsPctMfg?.value ?? null;
  const rawExtractivePct =
    s.fuelExportsPctMerch !== null || s.oresMetalsExportsPctMerch !== null
      ? (s.fuelExportsPctMerch?.value ?? 0) + (s.oresMetalsExportsPctMerch?.value ?? 0)
      : null;
  const rawFoodPct = s.foodExportsPctMerch?.value ?? null;
  const gapPctPoints =
    mfgExp !== null && rawExtractivePct !== null ? mfgExp - rawExtractivePct : null;

  const expGdp = s.exportsPctGdp;
  const impGdp = s.importsPctGdp;
  const tradeBalancePctGdp =
    expGdp && impGdp
      ? { value: expGdp.value - impGdp.value, year: Math.min(expGdp.year, impGdp.year) }
      : null;

  const findings: StructuralTruthFinding[] = [];

  // 1. Value-Add vs Raw Export Truth
  if (mfgExp !== null && rawExtractivePct !== null) {
    if (rawExtractivePct >= 50 && mfgExp < 28) {
      findings.push({
        id: 'raw-export-concentration',
        kind: 'bottleneck',
        title: 'Raw Extractive Export Concentration',
        detail: `${rawExtractivePct.toFixed(1)}% of ${country.name}’s merchandise exports leave as unprocessed fuels or ores/metals, while manufactured goods make up ${mfgExp.toFixed(1)}%. Domestic refining, smelting, and precursor plants represent the biggest value-capture unlock.`,
        metricBadge: `${rawExtractivePct.toFixed(0)}% Raw vs ${mfgExp.toFixed(0)}% Mfg`,
      });
    } else if (mfgExp >= 50) {
      findings.push({
        id: 'processed-export-engine',
        kind: 'strength',
        title: 'Strong Downstream Manufactured Export Base',
        detail: `Manufactured products generate ${mfgExp.toFixed(1)}% of ${country.name}’s merchandise exports${highTechPct !== null ? ` (${highTechPct.toFixed(1)}% high-tech intensity)` : ''}, insulating foreign-exchange earnings from raw commodity swings.`,
        metricBadge: `${mfgExp.toFixed(1)}% Mfg Exports`,
      });
    }
  }

  // 2. Electricity & Grid Industrial Readiness
  if (s.electricityAccessPct) {
    const elec = s.electricityAccessPct.value;
    if (elec < 72) {
      findings.push({
        id: 'power-bottleneck',
        kind: 'bottleneck',
        title: 'Grid & Baseload Power Bottleneck',
        detail: `National electricity access stands at ${elec.toFixed(1)}% (${s.electricityAccessPct.year}). Limited grid reach forces factories and mines onto costly captive diesel/gas generation, eroding midstream processing margins.`,
        metricBadge: `${elec.toFixed(1)}% Grid Access`,
      });
    } else if (elec >= 92) {
      findings.push({
        id: 'power-enabler',
        kind: 'strength',
        title: 'High Electrification Coverage',
        detail: `With ${elec.toFixed(1)}% population electricity access (${s.electricityAccessPct.year})${s.renewableEnergyPct ? ` and ${s.renewableEnergyPct.value.toFixed(1)}% renewable final energy` : ''}, industrial zones benefit from broad grid connectivity.`,
        metricBadge: `${elec.toFixed(1)}% Electrified`,
      });
    }
  }

  // 3. Physical Capital Formation (GFCF)
  if (s.capitalFormationPctGdp) {
    const gfcf = s.capitalFormationPctGdp.value;
    if (gfcf >= 25) {
      findings.push({
        id: 'capital-reinvestment-strong',
        kind: 'strength',
        title: 'High Physical Capital Reinvestment',
        detail: `Gross fixed capital formation reaches ${gfcf.toFixed(1)}% of GDP (${s.capitalFormationPctGdp.year}), meeting the >25% threshold historically associated with sustained Asian and North African industrialization.`,
        metricBadge: `${gfcf.toFixed(1)}% GDP Invested`,
      });
    } else if (gfcf < 17) {
      findings.push({
        id: 'capital-reinvestment-low',
        kind: 'bottleneck',
        title: 'Under-Investment in Plant & Infrastructure',
        detail: `Gross fixed capital formation is ${gfcf.toFixed(1)}% of GDP (${s.capitalFormationPctGdp.year})—well below the 25%+ benchmark needed to expand factories, ports, and power grids faster than population growth.`,
        metricBadge: `${gfcf.toFixed(1)}% GFCF / GDP`,
      });
    }
  }

  // 4. Trade Balance & Import Pressure
  if (tradeBalancePctGdp) {
    const tb = tradeBalancePctGdp.value;
    if (tb < -8) {
      findings.push({
        id: 'structural-trade-deficit',
        kind: 'bottleneck',
        title: 'Structural Import Deficit Pressure',
        detail: `Imports exceed exports by ${Math.abs(tb).toFixed(1)}% of GDP (${tradeBalancePctGdp.year}), creating foreign-exchange pressure that rewards import-substituting food, fuel, pharma, and light manufacturing.`,
        metricBadge: `${tb.toFixed(1)}% Net Trade`,
      });
    } else if (tb >= 3) {
      findings.push({
        id: 'external-trade-surplus',
        kind: 'strength',
        title: 'Net External Trade Surplus',
        detail: `Exports exceed imports by +${tb.toFixed(1)}% of GDP (${tradeBalancePctGdp.year}), strengthening sovereign foreign-currency liquidity for industrial equipment imports.`,
        metricBadge: `+${tb.toFixed(1)}% Trade Surplus`,
      });
    }
  }

  // 5. Workforce Productivity Signal
  if (metrics.productivity.value !== null) {
    const prod = metrics.productivity.value;
    findings.push({
      id: 'worker-productivity-truth',
      kind: prod >= 18_000 ? 'strength' : prod < 4_500 ? 'bottleneck' : 'neutral',
      title: `${metrics.productivity.label} Benchmark`,
      detail: `Each worker in this macro group generates approximately ${formatCompactCurrency(prod)}/year in value-added (${metrics.productivity.provenance})—reflecting capital equipment per worker, mechanization, and value-chain pricing power.`,
      metricBadge: `${formatCompactCurrency(prod)} / worker`,
    });
  }

  const beneficiationSummary =
    mfgExp !== null && rawExtractivePct !== null
      ? mfgExp >= rawExtractivePct
        ? `Processed manufactures (${mfgExp.toFixed(1)}%) exceed raw fuel & mineral ore exports (${rawExtractivePct.toFixed(1)}%) by +${(mfgExp - rawExtractivePct).toFixed(1)} percentage points.`
        : `Raw fuel & mineral ore exports (${rawExtractivePct.toFixed(1)}%) exceed processed manufactures (${mfgExp.toFixed(1)}%) by ${(rawExtractivePct - mfgExp).toFixed(1)} percentage points—highlighting untapped onshore refining & manufacturing value.`
      : 'Full merchandise export split (TX.VAL.MANF / MMTL / FUEL) is not completely reported for the latest year.';

  const salesStr =
    metrics.sales.value !== null
      ? `${formatCompactCurrency(metrics.sales.value)} in ${metrics.sales.label.toLowerCase()}`
      : 'unreported sector export sales';
  const outputStr =
    metrics.output.value !== null
      ? `${formatCompactCurrency(metrics.output.value)} in ${metrics.output.label.toLowerCase()}`
      : null;

  const verdictHeadline = `${country.name}: ${stage.badge}`;
  const verdictSummary = `${country.name} records ${salesStr}${outputStr ? ` and ${outputStr}` : ''}. ${stage.rationale}`;

  return {
    iso3: country.cca3,
    countryName: country.name,
    sectorId,
    stage,
    verdictHeadline,
    verdictSummary,
    beneficiation: {
      processedManufacturesPct: mfgExp,
      highTechOfMfgPct: highTechPct,
      rawExtractivePct,
      rawFoodPct,
      merchExportsUsd: s.merchExportsUsd?.value ?? null,
      merchYear: s.merchExportsUsd?.year ?? null,
      gapPctPoints,
      summary: beneficiationSummary,
    },
    macroEnablers: {
      capitalFormationPctGdp: s.capitalFormationPctGdp,
      fdiInflowsPctGdp: s.fdiNetInflowsPctGdp,
      tradeBalancePctGdp,
      resourceRentsPctGdp: s.naturalResourceRentsPctGdp,
      electricityAccessPct: s.electricityAccessPct,
      renewableEnergyPct: s.renewableEnergyPct,
      internetUsersPct: s.internetUsersPct,
    },
    findings: findings.slice(0, 5),
  };
}

/**
 * Extracts a 10–15 year structural transformation time-series from CountryFullIndicators
 * so users can inspect whether a country is industrializing or prematurely deindustrializing.
 */
export function buildIndustrialTrajectorySeries(
  indicators: CountryFullIndicators | null | undefined
): IndustrialTrajectoryPoint[] {
  if (!indicators) return [];

  const toMap = (code: keyof CountryFullIndicators) => {
    const m = new Map<number, number>();
    const hist = indicators[code]?.history ?? [];
    for (const pt of hist) {
      if (Number.isFinite(pt.year) && Number.isFinite(pt.value)) {
        m.set(pt.year, Number(pt.value.toFixed(2)));
      }
    }
    return m;
  };

  const mfg = toMap('NV.IND.MANF.ZS');
  const ind = toMap('NV.IND.TOTL.ZS');
  const exp = toMap('NE.EXP.GNFS.ZS');
  const agr = toMap('NV.AGR.TOTL.ZS');

  const years = Array.from(
    new Set([...mfg.keys(), ...ind.keys(), ...exp.keys(), ...agr.keys()])
  )
    .sort((a, b) => a - b)
    .slice(-14);

  return years.map((yr) => ({
    year: String(yr),
    mfgShareGdp: mfg.get(yr) ?? null,
    industryShareGdp: ind.get(yr) ?? null,
    exportsShareGdp: exp.get(yr) ?? null,
    agricultureShareGdp: agr.get(yr) ?? null,
  }));
}
