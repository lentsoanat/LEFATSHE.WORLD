import { AI_READINESS_BASELINES } from '../data/globalFlows';
import type {
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  RegionFocus,
} from '../types/atlas';
import { matchesRegionFocus } from './atlasMath';

export type SimulationHorizonYears = 5 | 10 | 15 | 20;
export type SimulationInputMode = 'rate' | 'magnitude';

export type SimulationPresetId =
  | 'status-quo'
  | 'ai-leapfrog'
  | 'industrial-boom'
  | 'demographic-dividend'
  | 'macro-headwind'
  | 'custom';

export type WorldBankIncomeTier =
  | 'Low Income'
  | 'Lower-Middle Income'
  | 'Upper-Middle Income'
  | 'High Income';

export interface SimulationHistoricalPoint {
  year: number;
  gdpUsd: number | null;
  population: number | null;
  gdpPerCapitaUsd: number | null;
  gdpGrowthPct: number | null;
  unemploymentPct: number | null;
  internetPct: number | null;
  renewablePct: number | null;
}

export interface CountrySimulationBaseline {
  iso3: string;
  countryName: string;
  baseYear: number;
  hasCoreData: boolean;
  gdpUsd: number;
  gdpYear: number | null;
  gdpGrowthRatePct: number;
  population: number;
  populationYear: number | null;
  populationGrowthRatePct: number;
  gdpPerCapitaUsd: number;
  aiAdoptionPct: number;
  aiReadinessIndex: number;
  aiAnnualGrowthPts: number;
  internetPct: number;
  electricityAccessPct: number;
  renewableEnergyPct: number;
  manufacturingGdpPct: number;
  servicesGdpPct: number;
  agricultureGdpPct: number;
  unemploymentPct: number;
  laborForce: number;
  urbanPct: number;
  inflationPct: number;
  lifeExpectancyYears: number;
  incomeTier: WorldBankIncomeTier;
  historicalSeries: SimulationHistoricalPoint[];
}

/**
 * Scenario levers stored in canonical rate/percentage-point delta form relative
 * to each country's historical Status Quo trajectory.
 * Magnitude mode converts cleanly to/from these exact canonical levers.
 */
export interface SimulationParameters {
  /** Annual real GDP growth rate shift in percentage points vs Status Quo (-5.0 to +7.0) */
  gdpGrowthDeltaPct: number;
  /** Annual population growth shift in percentage points vs Status Quo (-1.8 to +2.2) */
  popGrowthDeltaPct: number;
  /** Additional AI adoption acceleration in percentage points per year (-3.0 to +8.5) */
  aiAccelDeltaPtsPerYr: number;
  /** Manufacturing & industrial expansion delta in percentage points of GDP/yr (-1.0 to +1.8) */
  manufacturingDeltaPtsPerYr: number;
  /** Clean energy & digital infrastructure rollout speed boost (-2.0 to +4.5 pts/yr) */
  cleanInfraDeltaPtsPerYr: number;
  /** Inflation / macro shock pressure in percentage points vs baseline (-4.0 to +8.0) */
  inflationDeltaPct: number;
  /** Enable cross-variable feedback loops (AI -> TFP -> GDP -> Jobs -> Life Expectancy) */
  coupledFeedback: boolean;
}

export interface SimulationPresetDefinition {
  id: Exclude<SimulationPresetId, 'custom'>;
  label: string;
  shortLabel: string;
  description: string;
  params: SimulationParameters;
}

export interface SimulationYearPoint {
  year: number;
  yearOffset: number;
  // Status Quo ("If things remain the same")
  baselineGdpUsd: number;
  baselinePopulation: number;
  baselineGdpPerCapitaUsd: number;
  baselineAiAdoptionPct: number;
  baselineUnemploymentPct: number;
  baselineInternetPct: number;
  baselineRenewablePct: number;
  baselineManufacturingPct: number;
  baselineUrbanPct: number;
  baselineLifeExpectancy: number;
  // Simulated Scenario
  simGdpUsd: number;
  simPopulation: number;
  simGdpPerCapitaUsd: number;
  simAiAdoptionPct: number;
  simAiEnterprisePct: number;
  simUnemploymentPct: number;
  simLaborForce: number;
  simEmployedWorkers: number;
  simInternetPct: number;
  simElectricityPct: number;
  simRenewablePct: number;
  simManufacturingPct: number;
  simServicesPct: number;
  simAgriculturePct: number;
  simUrbanPct: number;
  simInflationPct: number;
  simLifeExpectancy: number;
  // Coupled Attribution (annualized GDP lift from AI & clean infrastructure)
  aiProductivityLiftPct: number;
  effectiveGdpGrowthPct: number;
  incomeTier: WorldBankIncomeTier;
}

export interface SimulationRankProjection {
  scopeLabel: string;
  currentGdpRank: number | null;
  baselineTerminalGdpRank: number | null;
  simulatedTerminalGdpRank: number | null;
  totalRanked: number;
  rankDeltaVsBaseline: number | null;
}

export interface SimulationOutcomeSummary {
  horizonYears: SimulationHorizonYears;
  targetYear: number;
  baselineTerminal: SimulationYearPoint;
  simulatedTerminal: SimulationYearPoint;
  gdpDeltaUsd: number;
  gdpDeltaPct: number;
  gdpMagnitudeVsToday: number;
  gdpPerCapitaDeltaUsd: number;
  gdpPerCapitaDeltaPct: number;
  populationDelta: number;
  populationDeltaPct: number;
  populationMagnitudeVsToday: number;
  aiAdoptionDeltaPts: number;
  aiMagnitudeVsToday: number;
  unemploymentDeltaPts: number;
  netJobsCreatedVsBaseline: number;
  gdpDoublingYear: number | null;
  incomeTierStart: WorldBankIncomeTier;
  incomeTierEnd: WorldBankIncomeTier;
  incomeTierUpgradeYear: number | null;
  cumulativeAiGdpBonusUsd: number;
  series: SimulationYearPoint[];
  rankProjection: SimulationRankProjection | null;
}

export const DEFAULT_SIMULATION_PARAMS: SimulationParameters = {
  gdpGrowthDeltaPct: 0,
  popGrowthDeltaPct: 0,
  aiAccelDeltaPtsPerYr: 0,
  manufacturingDeltaPtsPerYr: 0,
  cleanInfraDeltaPtsPerYr: 0,
  inflationDeltaPct: 0,
  coupledFeedback: true,
};

export const SIMULATION_PRESETS: SimulationPresetDefinition[] = [
  {
    id: 'status-quo',
    label: 'Status Quo (Baseline)',
    shortLabel: 'Status Quo',
    description: 'Current historical GDP, demographic, and AI adoption trends continue unchanged.',
    params: { ...DEFAULT_SIMULATION_PARAMS },
  },
  {
    id: 'ai-leapfrog',
    label: 'AI & Digital Leapfrog',
    shortLabel: 'AI Leapfrog',
    description: 'Rapid AI adoption, broadband expansion, and high-skill productivity gains lift real GDP.',
    params: {
      gdpGrowthDeltaPct: 1.8,
      popGrowthDeltaPct: -0.05,
      aiAccelDeltaPtsPerYr: 4.2,
      manufacturingDeltaPtsPerYr: 0.35,
      cleanInfraDeltaPtsPerYr: 2.2,
      inflationDeltaPct: -0.6,
      coupledFeedback: true,
    },
  },
  {
    id: 'industrial-boom',
    label: 'Industrial & Green Boom',
    shortLabel: 'Industrial Boom',
    description: 'Accelerated manufacturing value-add, clean grid expansion, and strong formal job creation.',
    params: {
      gdpGrowthDeltaPct: 2.4,
      popGrowthDeltaPct: 0.05,
      aiAccelDeltaPtsPerYr: 2.0,
      manufacturingDeltaPtsPerYr: 1.1,
      cleanInfraDeltaPtsPerYr: 3.1,
      inflationDeltaPct: -0.4,
      coupledFeedback: true,
    },
  },
  {
    id: 'demographic-dividend',
    label: 'Demographic Dividend',
    shortLabel: 'Demo. Dividend',
    description: 'Moderating population growth paired with surging working-age productivity boosts income per capita.',
    params: {
      gdpGrowthDeltaPct: 1.5,
      popGrowthDeltaPct: -0.55,
      aiAccelDeltaPtsPerYr: 2.6,
      manufacturingDeltaPtsPerYr: 0.55,
      cleanInfraDeltaPtsPerYr: 1.8,
      inflationDeltaPct: -0.8,
      coupledFeedback: true,
    },
  },
  {
    id: 'macro-headwind',
    label: 'Macro Headwind / Shock',
    shortLabel: 'Macro Headwind',
    description: 'Slower GDP expansion, elevated inflation pressure, and stalled tech/infrastructure investment.',
    params: {
      gdpGrowthDeltaPct: -2.1,
      popGrowthDeltaPct: 0.1,
      aiAccelDeltaPtsPerYr: -1.4,
      manufacturingDeltaPtsPerYr: -0.45,
      cleanInfraDeltaPtsPerYr: -1.2,
      inflationDeltaPct: 3.8,
      coupledFeedback: true,
    },
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Official World Bank Atlas-method income thresholds (FY2025/2026 USD per capita). */
export function classifyIncomeTier(gdpPerCapitaUsd: number): WorldBankIncomeTier {
  if (gdpPerCapitaUsd >= 14005) return 'High Income';
  if (gdpPerCapitaUsd >= 4515) return 'Upper-Middle Income';
  if (gdpPerCapitaUsd >= 1145) return 'Lower-Middle Income';
  return 'Low Income';
}

const INCOME_TIER_ORDER: Record<WorldBankIncomeTier, number> = {
  'Low Income': 0,
  'Lower-Middle Income': 1,
  'Upper-Middle Income': 2,
  'High Income': 3,
};

function computeMeanRecent(points: Array<{ year: number; value: number }> | undefined, count = 5): number | null {
  if (!points || points.length === 0) return null;
  const recent = points.slice(-count);
  const sum = recent.reduce((acc, p) => acc + p.value, 0);
  return sum / recent.length;
}

/**
 * Extracts a clean, World Bank-anchored simulation baseline for any nation,
 * including up to 10 years of historical actuals for seamless chart stitching.
 */
export function extractCountrySimulationBaseline(
  country: CountryMetadata,
  overview: CountryOverviewMetrics | undefined,
  indicators: CountryFullIndicators | null
): CountrySimulationBaseline {
  const gdpPt = indicators?.['NY.GDP.MKTP.CD']?.latest ?? overview?.gdp ?? null;
  const popPt = indicators?.['SP.POP.TOTL']?.latest ?? overview?.population ?? null;
  const gdpGrowthPt = indicators?.['NY.GDP.MKTP.KD.ZG']?.latest ?? overview?.gdpGrowth ?? null;
  const popGrowthPt = indicators?.['SP.POP.GROW']?.latest ?? null;
  const gdpPerCapPt = indicators?.['NY.GDP.PCAP.CD']?.latest ?? overview?.gdpPerCapita ?? null;
  const unempPt = indicators?.['SL.UEM.TOTL.ZS']?.latest ?? overview?.unemployment ?? null;
  const internetPt = indicators?.['IT.NET.USER.ZS']?.latest ?? null;
  const elecPt = indicators?.['EG.ELC.ACCS.ZS']?.latest ?? null;
  const renewPt = indicators?.['EG.FEC.RNEW.ZS']?.latest ?? null;
  const mfgPt = indicators?.['NV.IND.MANF.ZS']?.latest ?? null;
  const srvPt = indicators?.['NV.SRV.TOTL.ZS']?.latest ?? null;
  const agrPt = indicators?.['NV.AGR.TOTL.ZS']?.latest ?? null;
  const laborPt = indicators?.['SL.TLF.TOTL.IN']?.latest ?? null;
  const urbanPt = indicators?.['SP.URB.TOTL.IN.ZS']?.latest ?? null;
  const inflPt = indicators?.['FP.CPI.TOTL.ZG']?.latest ?? null;
  const lifePt = indicators?.['SP.DYN.LE00.IN']?.latest ?? null;

  const hasCoreData = Boolean(gdpPt && popPt && gdpPt.value > 0 && popPt.value > 0);

  const gdpUsd = gdpPt?.value && gdpPt.value > 0 ? gdpPt.value : 25_000_000_000;
  const population = popPt?.value && popPt.value > 0 ? popPt.value : 15_000_000;
  const gdpPerCapitaUsd =
    gdpPerCapPt?.value && gdpPerCapPt.value > 0 ? gdpPerCapPt.value : gdpUsd / population;

  const baseYear = Math.max(gdpPt?.year ?? 2024, popPt?.year ?? 2024, 2024);

  // Smooth multi-year historical growth average so single-year shocks don't distort 20-year baseline
  const recentGdpGrowthMean = computeMeanRecent(indicators?.['NY.GDP.MKTP.KD.ZG']?.history, 5);
  const rawGdpGrowth =
    recentGdpGrowthMean !== null
      ? recentGdpGrowthMean
      : gdpGrowthPt?.value ?? 3.2;
  const gdpGrowthRatePct = round2(clamp(rawGdpGrowth, -2.5, 9.5));

  const recentPopGrowthMean = computeMeanRecent(indicators?.['SP.POP.GROW']?.history, 5);
  const rawPopGrowth =
    recentPopGrowthMean !== null
      ? recentPopGrowthMean
      : popGrowthPt?.value ?? (country.isSovereignAfrica ? 2.1 : 0.6);
  const populationGrowthRatePct = round2(clamp(rawPopGrowth, -1.2, 4.2));

  const internetPct = round1(clamp(internetPt?.value ?? 48, 4, 99));
  const electricityAccessPct = round1(clamp(elecPt?.value ?? 78, 8, 100));
  const renewableEnergyPct = round1(clamp(renewPt?.value ?? 26, 1, 98));
  const manufacturingGdpPct = round1(clamp(mfgPt?.value ?? 13.5, 1.5, 45));
  const servicesGdpPct = round1(clamp(srvPt?.value ?? 54, 18, 85));
  const agricultureGdpPct = round1(
    clamp(agrPt?.value ?? Math.max(1, 100 - servicesGdpPct - manufacturingGdpPct - 12), 0.5, 65)
  );
  const unemploymentPct = round1(clamp(unempPt?.value ?? 7.2, 1.2, 45));
  const laborForce =
    laborPt?.value && laborPt.value > 0 ? Math.round(laborPt.value) : Math.round(population * 0.44);
  const urbanPct = round1(clamp(urbanPt?.value ?? 52, 12, 100));
  const inflationPct = round1(clamp(inflPt?.value ?? 4.8, -1, 45));
  const lifeExpectancyYears = round1(clamp(lifePt?.value ?? 68.5, 48, 86));

  const aiBaseline = AI_READINESS_BASELINES[country.cca3];
  const aiReadinessIndex = round1(
    aiBaseline?.readinessIndex ?? overview?.aiReadiness?.value ?? clamp(20 + internetPct * 0.55, 16, 82)
  );
  const aiAdoptionPct = round1(
    aiBaseline?.populationAdoptionPct ??
      clamp(internetPct * 0.24 + (aiReadinessIndex / 100) * 14, 2.5, 58)
  );
  // Organic annual AI adoption progression (pts/yr) anchored to digital readiness
  const aiAnnualGrowthPts = round2(clamp(1.2 + (aiReadinessIndex / 100) * 3.1, 1.1, 4.2));

  // Stitch up to 10 years of historical actuals from World Bank series
  const yearSet = new Set<number>();
  const gdpMap = new Map<number, number>();
  const popMap = new Map<number, number>();
  const pcMap = new Map<number, number>();
  const grMap = new Map<number, number>();
  const uemMap = new Map<number, number>();
  const netMap = new Map<number, number>();
  const renMap = new Map<number, number>();

  for (const pt of indicators?.['NY.GDP.MKTP.CD']?.history ?? []) {
    gdpMap.set(pt.year, pt.value);
    yearSet.add(pt.year);
  }
  for (const pt of indicators?.['SP.POP.TOTL']?.history ?? []) {
    popMap.set(pt.year, pt.value);
    yearSet.add(pt.year);
  }
  for (const pt of indicators?.['NY.GDP.PCAP.CD']?.history ?? []) {
    pcMap.set(pt.year, pt.value);
    yearSet.add(pt.year);
  }
  for (const pt of indicators?.['NY.GDP.MKTP.KD.ZG']?.history ?? []) {
    grMap.set(pt.year, pt.value);
  }
  for (const pt of indicators?.['SL.UEM.TOTL.ZS']?.history ?? []) {
    uemMap.set(pt.year, pt.value);
  }
  for (const pt of indicators?.['IT.NET.USER.ZS']?.history ?? []) {
    netMap.set(pt.year, pt.value);
  }
  for (const pt of indicators?.['EG.FEC.RNEW.ZS']?.history ?? []) {
    renMap.set(pt.year, pt.value);
  }

  const historicalSeries: SimulationHistoricalPoint[] = Array.from(yearSet)
    .filter((y) => y < baseYear && y >= baseYear - 10)
    .sort((a, b) => a - b)
    .map((yr) => {
      const g = gdpMap.get(yr) ?? null;
      const p = popMap.get(yr) ?? null;
      const pc = pcMap.get(yr) ?? (g !== null && p !== null && p > 0 ? g / p : null);
      return {
        year: yr,
        gdpUsd: g,
        population: p,
        gdpPerCapitaUsd: pc,
        gdpGrowthPct: grMap.get(yr) ?? null,
        unemploymentPct: uemMap.get(yr) ?? null,
        internetPct: netMap.get(yr) ?? null,
        renewablePct: renMap.get(yr) ?? null,
      };
    });

  return {
    iso3: country.cca3,
    countryName: country.name,
    baseYear,
    hasCoreData,
    gdpUsd,
    gdpYear: gdpPt?.year ?? null,
    gdpGrowthRatePct,
    population,
    populationYear: popPt?.year ?? null,
    populationGrowthRatePct,
    gdpPerCapitaUsd,
    aiAdoptionPct,
    aiReadinessIndex,
    aiAnnualGrowthPts,
    internetPct,
    electricityAccessPct,
    renewableEnergyPct,
    manufacturingGdpPct,
    servicesGdpPct,
    agricultureGdpPct,
    unemploymentPct,
    laborForce,
    urbanPct,
    inflationPct,
    lifeExpectancyYears,
    incomeTier: classifyIncomeTier(gdpPerCapitaUsd),
    historicalSeries,
  };
}

/**
 * Converts a target terminal magnitude multiplier (e.g. 2.0x GDP over 10y) into
 * the equivalent annual percentage-point delta vs the country's baseline growth rate.
 */
export function magnitudeMultiplierToRateDelta(
  baselineAnnualRatePct: number,
  targetMultiplierVsToday: number,
  horizonYears: SimulationHorizonYears,
  minDelta: number,
  maxDelta: number
): number {
  const safeMult = Math.max(0.25, targetMultiplierVsToday);
  const impliedAnnualPct = (Math.pow(safeMult, 1 / horizonYears) - 1) * 100;
  return round2(clamp(impliedAnnualPct - baselineAnnualRatePct, minDelta, maxDelta));
}

/**
 * Converts a canonical rate delta into the implied terminal magnitude multiplier vs today.
 */
export function rateDeltaToMagnitudeMultiplier(
  baselineAnnualRatePct: number,
  deltaPct: number,
  horizonYears: SimulationHorizonYears
): number {
  const annualRate = (baselineAnnualRatePct + deltaPct) / 100;
  const factor = Math.pow(Math.max(0.5, 1 + annualRate), horizonYears);
  return round2(factor);
}

/**
 * Helper for logistic saturation progression (prevents AI adoption, internet, or
 * electricity percentages from unrealistically exceeding 95–100%).
 */
function advanceLogisticPct(currentPct: number, annualGainPts: number, ceilingPct: number): number {
  if (annualGainPts >= 0) {
    const headroom = Math.max(0, ceilingPct - currentPct) / ceilingPct;
    // S-curve damping near ceiling while preserving strong mid-curve response
    const dampedGain = annualGainPts * Math.pow(headroom, 0.55);
    return clamp(currentPct + dampedGain, 1, ceilingPct);
  }
  return clamp(currentPct + annualGainPts * 0.65, 1, ceilingPct);
}

/**
 * Projects a country's Status Quo vs Simulated Scenario over 5, 10, 15, or 20 years,
 * including cross-variable feedback loops and projected regional/global rank shifts.
 */
export function runCountrySimulation(
  baseline: CountrySimulationBaseline,
  params: SimulationParameters,
  horizonYears: SimulationHorizonYears,
  peerContext?: {
    countries: CountryMetadata[];
    overviewByIso3: Record<string, CountryOverviewMetrics>;
    regionFocus: RegionFocus;
    scopeLabel: string;
  }
): SimulationOutcomeSummary {
  const series: SimulationYearPoint[] = [];

  // Running Status Quo state
  let bGdp = baseline.gdpUsd;
  let bPop = baseline.population;
  let bAi = baseline.aiAdoptionPct;
  let bUnemp = baseline.unemploymentPct;
  let bNet = baseline.internetPct;
  let bRenew = baseline.renewableEnergyPct;
  let bMfg = baseline.manufacturingGdpPct;
  let bUrban = baseline.urbanPct;
  let bLife = baseline.lifeExpectancyYears;

  // Running Simulated state
  let sGdp = baseline.gdpUsd;
  let sPop = baseline.population;
  let sAi = baseline.aiAdoptionPct;
  let sUnemp = baseline.unemploymentPct;
  let sNet = baseline.internetPct;
  let sElec = baseline.electricityAccessPct;
  let sRenew = baseline.renewableEnergyPct;
  let sMfg = baseline.manufacturingGdpPct;
  let sSrv = baseline.servicesGdpPct;
  let sAgr = baseline.agricultureGdpPct;
  let sUrban = baseline.urbanPct;
  let sLife = baseline.lifeExpectancyYears;
  const sInflation = round1(clamp(baseline.inflationPct + params.inflationDeltaPct, 0, 60));

  const laborParticipationRatio = baseline.laborForce / Math.max(1, baseline.population);
  const startTier = classifyIncomeTier(baseline.gdpPerCapitaUsd);
  let gdpDoublingYear: number | null = null;
  let incomeTierUpgradeYear: number | null = null;
  let cumulativeAiGdpBonusUsd = 0;

  for (let t = 0; t <= horizonYears; t++) {
    const year = baseline.baseYear + t;

    let aiProductivityLiftPct = 0;
    let effectiveGdpGrowthPct = baseline.gdpGrowthRatePct + params.gdpGrowthDeltaPct;

    if (t > 0) {
      // Natural mild demographic transition over 10–20 years for both paths
      const popDecel = baseline.populationGrowthRatePct > 1.2 ? -0.025 * t : -0.008 * t;
      const bPopRate = clamp(baseline.populationGrowthRatePct + popDecel, -1.5, 4.5);
      const sPopRate = clamp(
        baseline.populationGrowthRatePct + popDecel + params.popGrowthDeltaPct,
        -2.2,
        5.5
      );

      bPop = bPop * (1 + bPopRate / 100);
      sPop = sPop * (1 + sPopRate / 100);

      // Digital, clean energy & AI progression
      bNet = advanceLogisticPct(bNet, 1.4, 98.5);
      bRenew = advanceLogisticPct(bRenew, 0.7, 98);
      bAi = advanceLogisticPct(bAi, baseline.aiAnnualGrowthPts, 94);
      bUrban = advanceLogisticPct(bUrban, 0.45, 97.5);

      const infraBoost = params.cleanInfraDeltaPtsPerYr;
      sNet = advanceLogisticPct(sNet, 1.4 + infraBoost * 0.65, 98.5);
      sElec = advanceLogisticPct(sElec, 0.9 + Math.max(0, infraBoost) * 0.85, 100);
      sRenew = advanceLogisticPct(sRenew, 0.7 + infraBoost * 0.9, 98);
      sAi = advanceLogisticPct(
        sAi,
        baseline.aiAnnualGrowthPts + params.aiAccelDeltaPtsPerYr + (params.coupledFeedback ? Math.max(0, infraBoost) * 0.2 : 0),
        94
      );
      sUrban = advanceLogisticPct(
        sUrban,
        0.45 + (params.coupledFeedback ? Math.max(-0.2, params.manufacturingDeltaPtsPerYr * 0.25) : 0),
        97.5
      );

      // Sector shares evolution
      bMfg = clamp(bMfg + 0.05, 1.5, 45);
      sMfg = clamp(sMfg + 0.05 + params.manufacturingDeltaPtsPerYr * 0.55, 1.5, 48);
      const mfgDelta = sMfg - baseline.manufacturingGdpPct;
      sSrv = clamp(
        baseline.servicesGdpPct + (sAi - baseline.aiAdoptionPct) * 0.14 - mfgDelta * 0.35,
        20,
        86
      );
      sAgr = clamp(100 - sSrv - sMfg - 10, 0.5, 65);

      // Coupled Economic Feedback Loops (when enabled)
      if (params.coupledFeedback) {
        // AI productivity dividend scaled by digital readiness (internet & electricity)
        const readinessGate = clamp((sNet * 0.6 + sElec * 0.4) / 100, 0.25, 1);
        const aiGapPts = sAi - bAi;
        aiProductivityLiftPct = round2(clamp((aiGapPts / 10) * 0.32 * readinessGate, -0.8, 1.9));

        // Industrial expansion + clean energy reliability bonus, offset by high inflation drag
        const industrialLift = params.manufacturingDeltaPtsPerYr * 0.28;
        const infraLift = params.cleanInfraDeltaPtsPerYr * 0.12;
        const inflationDrag = params.inflationDeltaPct > 1.5 ? -(params.inflationDeltaPct - 1.5) * 0.22 : -params.inflationDeltaPct * 0.06;

        effectiveGdpGrowthPct = clamp(
          baseline.gdpGrowthRatePct +
            params.gdpGrowthDeltaPct +
            aiProductivityLiftPct +
            industrialLift +
            infraLift +
            inflationDrag,
          -6.5,
          14.5
        );
      } else {
        effectiveGdpGrowthPct = clamp(
          baseline.gdpGrowthRatePct + params.gdpGrowthDeltaPct,
          -6.5,
          14.5
        );
      }

      const prevSimGdp = sGdp;
      bGdp = bGdp * (1 + baseline.gdpGrowthRatePct / 100);
      sGdp = sGdp * (1 + effectiveGdpGrowthPct / 100);

      if (params.coupledFeedback && aiProductivityLiftPct > 0) {
        cumulativeAiGdpBonusUsd += prevSimGdp * (aiProductivityLiftPct / 100);
      }

      // Okun's Law labor feedback + mild AI transition friction
      bUnemp = clamp(bUnemp, 1.5, 45);
      const growthExcess = effectiveGdpGrowthPct - baseline.gdpGrowthRatePct;
      const okunUnempDelta = params.coupledFeedback
        ? -growthExcess * 0.24 - params.manufacturingDeltaPtsPerYr * 0.12 + (params.aiAccelDeltaPtsPerYr > 4 ? 0.08 : 0)
        : 0;
      sUnemp = clamp(sUnemp + okunUnempDelta, 1.8, 45);

      // Life expectancy rises gradually with GDP per capita gains
      const bPc = bGdp / Math.max(1, bPop);
      const sPc = sGdp / Math.max(1, sPop);
      bLife = clamp(bLife + 0.14, 48, 88);
      const pcRatioBonus = params.coupledFeedback ? clamp(Math.log2(Math.max(0.5, sPc / Math.max(1, bPc))) * 0.22, -0.25, 0.35) : 0;
      sLife = clamp(sLife + 0.14 + pcRatioBonus, 48, 89);
    }

    const bPc = bGdp / Math.max(1, bPop);
    const sPc = sGdp / Math.max(1, sPop);
    const sLaborForce = Math.round(sPop * laborParticipationRatio);
    const sEmployedWorkers = Math.round(sLaborForce * (1 - sUnemp / 100));
    const tier = classifyIncomeTier(sPc);

    if (gdpDoublingYear === null && t > 0 && sGdp >= baseline.gdpUsd * 2) {
      gdpDoublingYear = year;
    }
    if (
      incomeTierUpgradeYear === null &&
      t > 0 &&
      INCOME_TIER_ORDER[tier] > INCOME_TIER_ORDER[startTier]
    ) {
      incomeTierUpgradeYear = year;
    }

    series.push({
      year,
      yearOffset: t,
      baselineGdpUsd: Math.round(bGdp),
      baselinePopulation: Math.round(bPop),
      baselineGdpPerCapitaUsd: Math.round(bPc),
      baselineAiAdoptionPct: round1(bAi),
      baselineUnemploymentPct: round1(bUnemp),
      baselineInternetPct: round1(bNet),
      baselineRenewablePct: round1(bRenew),
      baselineManufacturingPct: round1(bMfg),
      baselineUrbanPct: round1(bUrban),
      baselineLifeExpectancy: round1(bLife),
      simGdpUsd: Math.round(sGdp),
      simPopulation: Math.round(sPop),
      simGdpPerCapitaUsd: Math.round(sPc),
      simAiAdoptionPct: round1(sAi),
      simAiEnterprisePct: round1(clamp(sAi * 1.18 + 6, 4, 97)),
      simUnemploymentPct: round1(sUnemp),
      simLaborForce: sLaborForce,
      simEmployedWorkers: sEmployedWorkers,
      simInternetPct: round1(sNet),
      simElectricityPct: round1(sElec),
      simRenewablePct: round1(sRenew),
      simManufacturingPct: round1(sMfg),
      simServicesPct: round1(sSrv),
      simAgriculturePct: round1(sAgr),
      simUrbanPct: round1(sUrban),
      simInflationPct: sInflation,
      simLifeExpectancy: round1(sLife),
      aiProductivityLiftPct,
      effectiveGdpGrowthPct: round2(effectiveGdpGrowthPct),
      incomeTier: tier,
    });
  }

  const terminal = series[series.length - 1];
  const baselineTerminal = terminal;

  const baselineEmployedEnd = Math.round(
    terminal.baselinePopulation * laborParticipationRatio * (1 - terminal.baselineUnemploymentPct / 100)
  );
  const netJobsCreatedVsBaseline = terminal.simEmployedWorkers - baselineEmployedEnd;

  // Compute Projected Regional/Global GDP Rank Shift against peer baselines
  let rankProjection: SimulationRankProjection | null = null;
  if (peerContext && peerContext.countries.length > 1) {
    const scopedPeers = peerContext.countries.filter((c) =>
      matchesRegionFocus(c, peerContext.regionFocus, 'All')
    );
    const peerList = scopedPeers.some((c) => c.cca3 === baseline.iso3)
      ? scopedPeers
      : peerContext.countries;

    const currentRows: Array<{ iso3: string; gdp: number }> = [];
    const baselineEndRows: Array<{ iso3: string; gdp: number }> = [];
    const simEndRows: Array<{ iso3: string; gdp: number }> = [];

    for (const c of peerList) {
      const ov = peerContext.overviewByIso3[c.cca3];
      const curGdp = c.cca3 === baseline.iso3 ? baseline.gdpUsd : ov?.gdp?.value ?? null;
      if (curGdp === null || curGdp <= 0) continue;

      const peerGrowth = clamp(ov?.gdpGrowth?.value ?? 3.1, -1.5, 8.5);
      const peerProjected =
        c.cca3 === baseline.iso3
          ? terminal.baselineGdpUsd
          : curGdp * Math.pow(1 + peerGrowth / 100, horizonYears);

      currentRows.push({ iso3: c.cca3, gdp: curGdp });
      baselineEndRows.push({ iso3: c.cca3, gdp: peerProjected });
      simEndRows.push({
        iso3: c.cca3,
        gdp: c.cca3 === baseline.iso3 ? terminal.simGdpUsd : peerProjected,
      });
    }

    currentRows.sort((a, b) => b.gdp - a.gdp);
    baselineEndRows.sort((a, b) => b.gdp - a.gdp);
    simEndRows.sort((a, b) => b.gdp - a.gdp);

    const findRank = (rows: Array<{ iso3: string }>) => {
      const idx = rows.findIndex((r) => r.iso3 === baseline.iso3);
      return idx >= 0 ? idx + 1 : null;
    };

    const currentGdpRank = findRank(currentRows);
    const baselineTerminalGdpRank = findRank(baselineEndRows);
    const simulatedTerminalGdpRank = findRank(simEndRows);

    rankProjection = {
      scopeLabel: peerContext.scopeLabel,
      currentGdpRank,
      baselineTerminalGdpRank,
      simulatedTerminalGdpRank,
      totalRanked: currentRows.length,
      rankDeltaVsBaseline:
        baselineTerminalGdpRank !== null && simulatedTerminalGdpRank !== null
          ? baselineTerminalGdpRank - simulatedTerminalGdpRank
          : null,
    };
  }

  return {
    horizonYears,
    targetYear: baseline.baseYear + horizonYears,
    baselineTerminal,
    simulatedTerminal: terminal,
    gdpDeltaUsd: terminal.simGdpUsd - terminal.baselineGdpUsd,
    gdpDeltaPct: round1(
      ((terminal.simGdpUsd - terminal.baselineGdpUsd) / Math.max(1, terminal.baselineGdpUsd)) * 100
    ),
    gdpMagnitudeVsToday: round2(terminal.simGdpUsd / Math.max(1, baseline.gdpUsd)),
    gdpPerCapitaDeltaUsd: terminal.simGdpPerCapitaUsd - terminal.baselineGdpPerCapitaUsd,
    gdpPerCapitaDeltaPct: round1(
      ((terminal.simGdpPerCapitaUsd - terminal.baselineGdpPerCapitaUsd) /
        Math.max(1, terminal.baselineGdpPerCapitaUsd)) *
        100
    ),
    populationDelta: terminal.simPopulation - terminal.baselinePopulation,
    populationDeltaPct: round1(
      ((terminal.simPopulation - terminal.baselinePopulation) /
        Math.max(1, terminal.baselinePopulation)) *
        100
    ),
    populationMagnitudeVsToday: round2(terminal.simPopulation / Math.max(1, baseline.population)),
    aiAdoptionDeltaPts: round1(terminal.simAiAdoptionPct - terminal.baselineAiAdoptionPct),
    aiMagnitudeVsToday: round2(terminal.simAiAdoptionPct / Math.max(0.5, baseline.aiAdoptionPct)),
    unemploymentDeltaPts: round1(terminal.simUnemploymentPct - terminal.baselineUnemploymentPct),
    netJobsCreatedVsBaseline,
    gdpDoublingYear,
    incomeTierStart: startTier,
    incomeTierEnd: terminal.incomeTier,
    incomeTierUpgradeYear,
    cumulativeAiGdpBonusUsd: Math.round(cumulativeAiGdpBonusUsd),
    series,
    rankProjection,
  };
}

function escapeCsvCell(v: string | number): string {
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Exports the full year-by-year Status Quo vs Simulated Scenario trajectory as RFC-4180 CSV. */
export function buildSimulationExportCsv(
  baseline: CountrySimulationBaseline,
  outcome: SimulationOutcomeSummary,
  scenarioLabel: string
): string {
  const header = [
    'Country',
    'ISO3',
    'Scenario',
    'Year',
    'Status_Quo_GDP_USD',
    'Simulated_GDP_USD',
    'Status_Quo_GDP_Per_Capita_USD',
    'Simulated_GDP_Per_Capita_USD',
    'Status_Quo_Population',
    'Simulated_Population',
    'Status_Quo_AI_Adoption_Pct',
    'Simulated_AI_Adoption_Pct',
    'Simulated_Unemployment_Pct',
    'Simulated_Internet_Pct',
    'Simulated_Renewable_Energy_Pct',
    'Simulated_Manufacturing_GDP_Pct',
    'Effective_GDP_Growth_Pct',
    'Income_Tier',
  ];

  const rows = outcome.series.map((pt) =>
    [
      baseline.countryName,
      baseline.iso3,
      scenarioLabel,
      pt.year,
      pt.baselineGdpUsd,
      pt.simGdpUsd,
      pt.baselineGdpPerCapitaUsd,
      pt.simGdpPerCapitaUsd,
      pt.baselinePopulation,
      pt.simPopulation,
      pt.baselineAiAdoptionPct,
      pt.simAiAdoptionPct,
      pt.simUnemploymentPct,
      pt.simInternetPct,
      pt.simRenewablePct,
      pt.simManufacturingPct,
      pt.effectiveGdpGrowthPct,
      pt.incomeTier,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [header.join(','), ...rows].join('\n');
}
