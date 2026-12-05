import { AI_READINESS_BASELINES } from '../data/globalFlows';
import type {
  CountryFullIndicators,
  CountryOverviewMetrics,
  IndustrySectorId,
  SectorWorkforceProfile,
} from '../types/atlas';

export type LaborSegmentKey = 'formal' | 'informal' | 'aiVulnerable';
export type LaborSortKey = 'workforce' | 'formal' | 'informal' | 'aiVulnerable';
export type LaborScaleMode = 'percent' | 'workers';

export type LaborChartSectorId =
  | 'agriculture'
  | 'services'
  | 'manufacturing'
  | 'construction'
  | 'mining'
  | 'energy'
  | 'healthcare'
  | 'education'
  | 'finance'
  | 'tech';

export interface SectorLaborDynamicRow {
  sectorId: LaborChartSectorId;
  label: string;
  shortLabel: string;
  sectorWorkforceSharePct: number;
  totalWorkers: number | null;
  formalPct: number;
  informalPct: number;
  aiVulnerablePct: number;
  formalWorkers: number | null;
  informalWorkers: number | null;
  aiVulnerableWorkers: number | null;
  insight: string;
  usedLiveAiProfile: boolean;
}

export interface CountryLaborDynamics {
  hasData: boolean;
  countryName: string;
  iso3: string;
  dataYear: number | null;
  employedWorkforce: number | null;
  totalLaborForce: number | null;
  unemploymentPct: number | null;
  aiReadinessIndex: number | null;
  totals: {
    formalPct: number;
    informalPct: number;
    aiVulnerablePct: number;
    formalWorkers: number | null;
    informalWorkers: number | null;
    aiVulnerableWorkers: number | null;
  };
  headlineTakeaway: string;
  highestAiSector: { sectorId: LaborChartSectorId; label: string; pct: number } | null;
  highestInformalSector: { sectorId: LaborChartSectorId; label: string; pct: number } | null;
  sectors: SectorLaborDynamicRow[];
  provenanceNote: string;
}

export interface LaborDynamicsInput {
  iso3: string;
  countryName: string;
  indicators: CountryFullIndicators | null;
  overview?: CountryOverviewMetrics;
  workforceProfiles?: Record<string, SectorWorkforceProfile>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

const SECTOR_META: Record<
  LaborChartSectorId,
  {
    label: string;
    shortLabel: string;
    informalLowFormalization: number;
    informalHighFormalization: number;
    baseAiExposure: number;
    buildInsight: (formalPct: number, informalPct: number, aiPct: number) => string;
  }
> = {
  agriculture: {
    label: 'Agriculture & Agribusiness',
    shortLabel: 'Agriculture',
    informalLowFormalization: 93,
    informalHighFormalization: 22,
    baseAiExposure: 7,
    buildInsight: (_f, inf, ai) =>
      inf >= 65
        ? `Predominantly smallholder and informal labor (${inf.toFixed(0)}%) limits immediate AI displacement (${ai.toFixed(0)}%).`
        : `Commercialized agribusiness raises formal payroll share while precision agritech nudges AI exposure to ${ai.toFixed(0)}%.`,
  },
  services: {
    label: 'Trade, Logistics & Services',
    shortLabel: 'Trade & Services',
    informalLowFormalization: 76,
    informalHighFormalization: 16,
    baseAiExposure: 23,
    buildInsight: (_f, inf, ai) =>
      inf >= 50
        ? `Urban retail, transport, and micro-trade drive ${inf.toFixed(0)}% informality alongside ${ai.toFixed(0)}% clerical AI exposure.`
        : `Formal retail, logistics, and business support face ${ai.toFixed(0)}% AI task-restructuring exposure.`,
  },
  manufacturing: {
    label: 'Manufacturing & Industrial',
    shortLabel: 'Manufacturing',
    informalLowFormalization: 56,
    informalHighFormalization: 11,
    baseAiExposure: 26,
    buildInsight: (f, _inf, ai) =>
      `Factory automation and vision QA put ${ai.toFixed(0)}% of roles in AI-exposed workflows while ${f.toFixed(0)}% remain resilient formal jobs.`,
  },
  construction: {
    label: 'Construction & Infrastructure',
    shortLabel: 'Construction',
    informalLowFormalization: 74,
    informalHighFormalization: 19,
    baseAiExposure: 10,
    buildInsight: (f, inf, ai) =>
      `On-site trades and civil works keep AI displacement low (${ai.toFixed(0)}%) alongside ${inf.toFixed(0)}% casual/subcontracted labor and ${f.toFixed(0)}% formal roles.`,
  },
  mining: {
    label: 'Mining & Critical Minerals',
    shortLabel: 'Mining',
    informalLowFormalization: 58,
    informalHighFormalization: 9,
    baseAiExposure: 15,
    buildInsight: (f, inf, ai) =>
      `Industrial mines anchor ${f.toFixed(0)}% formal jobs with ${ai.toFixed(0)}% telemetry/autonomous haulage exposure and ${inf.toFixed(0)}% artisanal share.`,
  },
  energy: {
    label: 'Energy & Utilities',
    shortLabel: 'Energy',
    informalLowFormalization: 34,
    informalHighFormalization: 8,
    baseAiExposure: 17,
    buildInsight: (f, _inf, ai) =>
      `Grid operations, solar/wind deployment, and utilities maintain ${f.toFixed(0)}% resilient formal roles with ${ai.toFixed(0)}% forecasting/dispatch AI exposure.`,
  },
  healthcare: {
    label: 'Healthcare & Life Sciences',
    shortLabel: 'Healthcare',
    informalLowFormalization: 24,
    informalHighFormalization: 5,
    baseAiExposure: 16,
    buildInsight: (f, _inf, ai) =>
      `Licensed clinical care anchors ${f.toFixed(0)}% resilient formal roles; AI exposure (${ai.toFixed(0)}%) concentrates in admin, billing, and triage.`,
  },
  education: {
    label: 'Education & Research',
    shortLabel: 'Education',
    informalLowFormalization: 22,
    informalHighFormalization: 5,
    baseAiExposure: 22,
    buildInsight: (f, _inf, ai) =>
      `Public and private instruction sustains ${f.toFixed(0)}% formal teaching roles while AI copilots reshape ${ai.toFixed(0)}% of grading, tutoring, and curriculum workflows.`,
  },
  finance: {
    label: 'Finance & Banking',
    shortLabel: 'Finance',
    informalLowFormalization: 18,
    informalHighFormalization: 3,
    baseAiExposure: 42,
    buildInsight: (f, _inf, ai) =>
      `Highly formalized (${(f + ai).toFixed(0)}% formal total) with elevated AI exposure (${ai.toFixed(0)}%) across underwriting, accounting, and compliance.`,
  },
  tech: {
    label: 'Technology, AI & Telecoms',
    shortLabel: 'Technology',
    informalLowFormalization: 26,
    informalHighFormalization: 7,
    baseAiExposure: 39,
    buildInsight: (_f, _inf, ai) =>
      `Rapid copilot adoption places ${ai.toFixed(0)}% of QA, support, and routine coding tasks in AI-exposed workflows while expanding senior engineering demand.`,
  },
};

export const LABOR_SEGMENT_META: Record<
  LaborSegmentKey,
  {
    label: string;
    shortLabel: string;
    description: string;
    darkColor: string;
    lightColor: string;
  }
> = {
  formal: {
    label: 'Formal Employment',
    shortLabel: 'Formal',
    description: 'Registered salaried roles with lower near-term AI displacement exposure',
    darkColor: '#10B981',
    lightColor: '#059669',
  },
  informal: {
    label: 'Informal Sector',
    shortLabel: 'Informal',
    description: 'Unregistered, own-account, smallholder, and casual employment outside formal payroll',
    darkColor: '#F59E0B',
    lightColor: '#D97706',
  },
  aiVulnerable: {
    label: 'AI-Exposure-Vulnerable',
    shortLabel: 'AI-Exposed',
    description: 'Cognitive, clerical, or automatable tasks facing high AI disruption or restructuring',
    darkColor: '#8B5CF6',
    lightColor: '#7C3AED',
  },
};

/**
 * Pure, deterministic Labor Dynamics model grounded in official World Bank / ILO
 * employment shares (SL.AGR/IND/SRV.EMPL.ZS, SL.TLF.TOTL.IN, SL.UEM.TOTL.ZS),
 * national GDP per capita & urbanization, and Oxford Insights AI Readiness / ILO
 * occupational AI exposure benchmarks.
 */
export function computeLaborDynamics({
  iso3,
  countryName,
  indicators,
  overview,
  workforceProfiles,
}: LaborDynamicsInput): CountryLaborDynamics {
  const agrPt = indicators?.['SL.AGR.EMPL.ZS']?.latest ?? null;
  const indPt = indicators?.['SL.IND.EMPL.ZS']?.latest ?? null;
  const srvPt = indicators?.['SL.SRV.EMPL.ZS']?.latest ?? null;

  const availableBroadCount = [agrPt, indPt, srvPt].filter((p) => p !== null).length;
  if (availableBroadCount < 2) {
    return {
      hasData: false,
      countryName,
      iso3,
      dataYear: null,
      employedWorkforce: null,
      totalLaborForce: indicators?.['SL.TLF.TOTL.IN']?.latest?.value ?? null,
      unemploymentPct:
        indicators?.['SL.UEM.TOTL.ZS']?.latest?.value ?? overview?.unemployment?.value ?? null,
      aiReadinessIndex:
        AI_READINESS_BASELINES[iso3]?.readinessIndex ?? overview?.aiReadiness?.value ?? null,
      totals: {
        formalPct: 0,
        informalPct: 0,
        aiVulnerablePct: 0,
        formalWorkers: null,
        informalWorkers: null,
        aiVulnerableWorkers: null,
      },
      headlineTakeaway: `Official ILO / World Bank sector employment splits are not yet reported for ${countryName}.`,
      highestAiSector: null,
      highestInformalSector: null,
      sectors: [],
      provenanceNote: 'World Bank / ILOSTAT employment shares unavailable for this territory.',
    };
  }

  // Normalize broad ILO 3-sector shares so they sum cleanly to 100%
  const rawAgr = agrPt?.value ?? Math.max(0, 100 - (indPt?.value ?? 0) - (srvPt?.value ?? 0));
  const rawInd = indPt?.value ?? Math.max(0, 100 - rawAgr - (srvPt?.value ?? 0));
  const rawSrv = srvPt?.value ?? Math.max(0, 100 - rawAgr - rawInd);
  const broadSum = rawAgr + rawInd + rawSrv || 100;

  const agrPct = (rawAgr / broadSum) * 100;
  const indPct = (rawInd / broadSum) * 100;
  const srvPct = (rawSrv / broadSum) * 100;

  const years = [agrPt?.year, indPt?.year, srvPt?.year].filter(
    (y): y is number => typeof y === 'number'
  );
  const dataYear = years.length > 0 ? Math.max(...years) : null;

  // Workforce headcount anchors
  const totalLaborForce = indicators?.['SL.TLF.TOTL.IN']?.latest?.value ?? null;
  const unemploymentPct =
    indicators?.['SL.UEM.TOTL.ZS']?.latest?.value ?? overview?.unemployment?.value ?? null;
  const employedWorkforce =
    totalLaborForce !== null
      ? Math.round(totalLaborForce * (1 - clamp(unemploymentPct ?? 6, 0, 60) / 100))
      : null;

  // Structural macro anchors for ILO informality & AI exposure scaling
  const gdpPerCapita =
    indicators?.['NY.GDP.PCAP.CD']?.latest?.value ?? overview?.gdpPerCapita?.value ?? 2200;
  const urbanPct = indicators?.['SP.URB.TOTL.IN.ZS']?.latest?.value ?? 46;
  const internetPct = indicators?.['IT.NET.USER.ZS']?.latest?.value ?? 42;
  const healthExpPct = indicators?.['SH.XPD.CHEX.GD.ZS']?.latest?.value ?? 5.4;
  const eduExpPct = indicators?.['SE.XPD.TOTL.GD.ZS']?.latest?.value ?? 4.2;
  const oresExportsPct = indicators?.['TX.VAL.MMTL.ZS.UN']?.latest?.value ?? 8.0;
  const ictExportsPct = indicators?.['BX.GSR.CCIS.ZS']?.latest?.value ?? 6.5;
  const mfgGdpPct = indicators?.['NV.IND.MANF.ZS']?.latest?.value ?? null;
  const indGdpPct = indicators?.['NV.IND.TOTL.ZS']?.latest?.value ?? null;

  const aiBaseline = AI_READINESS_BASELINES[iso3];
  const aiReadinessIndex =
    aiBaseline?.readinessIndex ?? overview?.aiReadiness?.value ?? clamp(22 + internetPct * 0.45, 18, 75);

  // Formalization index [0..1] grounded in World Bank income & urbanization
  const gdpLogScore = clamp((Math.log10(Math.max(gdpPerCapita, 300)) - 2.6) / 1.8, 0, 1);
  const urbanScore = clamp((urbanPct - 15) / 70, 0, 1);
  const formalizationIndex = clamp(0.65 * gdpLogScore + 0.35 * urbanScore, 0, 1);

  // AI exposure scalar [0.46..1.05] grounded in Oxford Insights AI Readiness & Internet adoption
  const aiExposureScalar = clamp(
    0.46 + 0.59 * (0.65 * (aiReadinessIndex / 100) + 0.35 * (internetPct / 100)),
    0.46,
    1.05
  );

  // Split Industry into Manufacturing, Construction, Mining, and Energy/Utilities using official World Bank anchors
  const mfgRatio =
    mfgGdpPct !== null && indGdpPct !== null && indGdpPct > 0
      ? clamp(mfgGdpPct / indGdpPct, 0.24, 0.62)
      : 0.44;
  const manufacturingShare = indPct * mfgRatio;
  const nonMfgInd = Math.max(0.9, indPct - manufacturingShare);
  const miningRatioOfNonMfg = clamp(0.1 + (clamp(oresExportsPct, 0, 75) / 75) * 0.28, 0.08, 0.38);
  const energyRatioOfNonMfg = clamp(0.14 + formalizationIndex * 0.08, 0.12, 0.24);
  const miningShare = Math.max(0.3, nonMfgInd * miningRatioOfNonMfg);
  const energyShare = Math.max(0.3, nonMfgInd * energyRatioOfNonMfg);
  const constructionShare = Math.max(0.3, nonMfgInd - miningShare - energyShare);

  // Split Services into Healthcare, Education, Finance, Technology, and Trade & Services
  const healthFractionOfSrv = clamp(0.055 + (healthExpPct / 12) * 0.095, 0.05, 0.16);
  const eduFractionOfSrv = clamp(0.065 + (clamp(eduExpPct, 1, 9) / 9) * 0.085, 0.06, 0.15);
  const financeFractionOfSrv = clamp(0.042 + formalizationIndex * 0.08, 0.04, 0.125);
  const techFractionOfSrv = clamp(
    0.025 + (internetPct / 100) * 0.045 + (aiReadinessIndex / 100) * 0.03 + (clamp(ictExportsPct, 0, 30) / 30) * 0.02,
    0.02,
    0.12
  );

  const healthcareShare = srvPct * healthFractionOfSrv;
  const educationShare = srvPct * eduFractionOfSrv;
  const financeShare = srvPct * financeFractionOfSrv;
  const techShare = srvPct * techFractionOfSrv;
  const tradeServicesShare = Math.max(
    1,
    srvPct - healthcareShare - educationShare - financeShare - techShare
  );

  const rawSectorShares: Array<{ sectorId: LaborChartSectorId; rawShare: number }> = [
    { sectorId: 'agriculture', rawShare: agrPct },
    { sectorId: 'services', rawShare: tradeServicesShare },
    { sectorId: 'manufacturing', rawShare: manufacturingShare },
    { sectorId: 'construction', rawShare: constructionShare },
    { sectorId: 'mining', rawShare: miningShare },
    { sectorId: 'energy', rawShare: energyShare },
    { sectorId: 'healthcare', rawShare: healthcareShare },
    { sectorId: 'education', rawShare: educationShare },
    { sectorId: 'finance', rawShare: financeShare },
    { sectorId: 'tech', rawShare: techShare },
  ];

  // Round sector workforce shares cleanly to 1 decimal while ensuring exact sum === 100.0
  const shareTotalRaw = rawSectorShares.reduce((acc, s) => acc + s.rawShare, 0) || 100;
  const normalizedShares = rawSectorShares.map((s) => ({
    sectorId: s.sectorId,
    sharePct: round1((s.rawShare / shareTotalRaw) * 100),
  }));
  const roundedSum = round1(normalizedShares.reduce((acc, s) => acc + s.sharePct, 0));
  const drift = round1(100 - roundedSum);
  if (Math.abs(drift) > 0 && normalizedShares.length > 0) {
    let largestIdx = 0;
    for (let i = 1; i < normalizedShares.length; i++) {
      if (normalizedShares[i].sharePct > normalizedShares[largestIdx].sharePct) {
        largestIdx = i;
      }
    }
    normalizedShares[largestIdx].sharePct = round1(
      Math.max(0.5, normalizedShares[largestIdx].sharePct + drift)
    );
  }

  // Build each sector's 3-way split (Formal, Informal, AI-Exposure-Vulnerable) summing to 100.0
  const sectors: SectorLaborDynamicRow[] = normalizedShares.map(({ sectorId, sharePct }) => {
    const meta = SECTOR_META[sectorId];
    const liveProfile = workforceProfiles?.[`${iso3}:${sectorId}`];
    const liveAutomation = liveProfile?.publicSectorIntelligence.automationExposureScore ?? null;

    const rawInformal = lerp(
      meta.informalLowFormalization,
      meta.informalHighFormalization,
      formalizationIndex
    );

    // If a live sector workforce profile with automation exposure score is cached, blend it cleanly
    const rawAiBase = meta.baseAiExposure * aiExposureScalar;
    const rawAi =
      liveAutomation !== null
        ? clamp(0.55 * (liveAutomation * 0.58) + 0.45 * rawAiBase, 4, 62)
        : rawAiBase;

    // Ensure mutually exclusive segments summing to 100% with realistic floor on formal resilient share
    const informalPct = round1(clamp(rawInformal, 3, 92));
    const maxAiAllowed = Math.max(2, 95 - informalPct);
    const aiVulnerablePct = round1(clamp(rawAi, 2, maxAiAllowed));
    const formalPct = round1(Math.max(0, 100 - informalPct - aiVulnerablePct));

    const totalWorkers =
      employedWorkforce !== null ? Math.round((employedWorkforce * sharePct) / 100) : null;
    const informalWorkers =
      totalWorkers !== null ? Math.round((totalWorkers * informalPct) / 100) : null;
    const aiVulnerableWorkers =
      totalWorkers !== null ? Math.round((totalWorkers * aiVulnerablePct) / 100) : null;
    const formalWorkers =
      totalWorkers !== null && informalWorkers !== null && aiVulnerableWorkers !== null
        ? Math.max(0, totalWorkers - informalWorkers - aiVulnerableWorkers)
        : null;

    return {
      sectorId,
      label: meta.label,
      shortLabel: meta.shortLabel,
      sectorWorkforceSharePct: sharePct,
      totalWorkers,
      formalPct,
      informalPct,
      aiVulnerablePct,
      formalWorkers,
      informalWorkers,
      aiVulnerableWorkers,
      insight: meta.buildInsight(formalPct, informalPct, aiVulnerablePct),
      usedLiveAiProfile: liveAutomation !== null,
    };
  });

  // Compute weighted national aggregates
  const weightedInformal = round1(
    sectors.reduce((acc, s) => acc + (s.sectorWorkforceSharePct * s.informalPct) / 100, 0)
  );
  const weightedAi = round1(
    sectors.reduce((acc, s) => acc + (s.sectorWorkforceSharePct * s.aiVulnerablePct) / 100, 0)
  );
  const weightedFormal = round1(Math.max(0, 100 - weightedInformal - weightedAi));

  const formalWorkersTotal =
    employedWorkforce !== null
      ? sectors.reduce((acc, s) => acc + (s.formalWorkers ?? 0), 0)
      : null;
  const informalWorkersTotal =
    employedWorkforce !== null
      ? sectors.reduce((acc, s) => acc + (s.informalWorkers ?? 0), 0)
      : null;
  const aiWorkersTotal =
    employedWorkforce !== null
      ? sectors.reduce((acc, s) => acc + (s.aiVulnerableWorkers ?? 0), 0)
      : null;

  const sortedByAi = [...sectors].sort((a, b) => b.aiVulnerablePct - a.aiVulnerablePct);
  const sortedByInformal = [...sectors].sort((a, b) => b.informalPct - a.informalPct);

  const highestAiSector = sortedByAi[0]
    ? {
        sectorId: sortedByAi[0].sectorId,
        label: sortedByAi[0].shortLabel,
        pct: sortedByAi[0].aiVulnerablePct,
      }
    : null;
  const highestInformalSector = sortedByInformal[0]
    ? {
        sectorId: sortedByInformal[0].sectorId,
        label: sortedByInformal[0].shortLabel,
        pct: sortedByInformal[0].informalPct,
      }
    : null;

  const headlineTakeaway =
    weightedInformal >= 55
      ? `${countryName}'s workforce is led by informal employment (${weightedInformal.toFixed(1)}%), while ${highestAiSector?.label ?? 'Finance'} (${highestAiSector?.pct.toFixed(0) ?? 0}%) carries the sharpest AI-exposure vulnerability.`
      : `${countryName} combines ${weightedFormal.toFixed(1)}% formal resilient jobs with ${weightedAi.toFixed(1)}% AI-exposed roles—peaking in ${highestAiSector?.label ?? 'Finance'} (${highestAiSector?.pct.toFixed(0) ?? 0}%).`;

  return {
    hasData: true,
    countryName,
    iso3,
    dataYear,
    employedWorkforce,
    totalLaborForce,
    unemploymentPct,
    aiReadinessIndex: round1(aiReadinessIndex),
    totals: {
      formalPct: weightedFormal,
      informalPct: weightedInformal,
      aiVulnerablePct: weightedAi,
      formalWorkers: formalWorkersTotal,
      informalWorkers: informalWorkersTotal,
      aiVulnerableWorkers: aiWorkersTotal,
    },
    headlineTakeaway,
    highestAiSector,
    highestInformalSector,
    sectors,
    provenanceNote:
      'Anchored to official World Bank / ILOSTAT employment shares (SL.AGR/IND/SRV.EMPL.ZS, SL.TLF.TOTL.IN) + Oxford Insights AI Readiness & ILO occupational exposure benchmarks.',
  };
}

export function sortLaborDynamicsRows(
  rows: SectorLaborDynamicRow[],
  sortKey: LaborSortKey
): SectorLaborDynamicRow[] {
  return [...rows].sort((a, b) => {
    switch (sortKey) {
      case 'formal':
        return b.formalPct - a.formalPct;
      case 'informal':
        return b.informalPct - a.informalPct;
      case 'aiVulnerable':
        return b.aiVulnerablePct - a.aiVulnerablePct;
      case 'workforce':
      default:
        return b.sectorWorkforceSharePct - a.sectorWorkforceSharePct;
    }
  });
}
