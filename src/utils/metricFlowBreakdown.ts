import { AI_READINESS_BASELINES } from '../data/globalFlows';
import type {
  ChoroplethMetricKey,
  CountryAiIntelligence,
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  DrawerTab,
  SectorWorkforceProfile,
} from '../types/atlas';
import {
  DATA_NA_LABEL,
  computeDemographicDerived,
  computeMerchandiseExportMix,
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatSignedPercent,
  formatYears,
} from './atlasMath';
import { computeLaborDynamics } from './laborDynamics';

export interface FlowStreamItem {
  id: string;
  label: string;
  shortLabel: string;
  /** Displayed formatted value (e.g. "$252.9B", "41.8M", "62.4%") */
  formattedValue: string;
  /** Percentage share used to scale ribbon thickness (0..100) */
  sharePct: number;
  /** Optional secondary badge (e.g. "62.4% of GDP" or "2024") */
  sublabel: string;
  /** Plain-language explanation shown on hover/focus */
  explanation: string;
  /** Official source tag (e.g. "World Bank · NV.SRV.TOTL.ZS") */
  sourceCode: string;
  color: string;
  accentLight: string;
}

export interface FlowDriverFact {
  label: string;
  value: string;
  source: string;
}

export interface MetricFlowModel {
  metric: ChoroplethMetricKey;
  title: string;
  subtitle: string;
  centerLabel: string;
  centerValue: string;
  centerYear: number | null;
  centerSource: string;
  leftColumnTitle: string;
  rightColumnTitle: string;
  incomingStreams: FlowStreamItem[];
  outgoingStreams: FlowStreamItem[];
  drivers: FlowDriverFact[];
  takeaway: string;
  hasFlowData: boolean;
  recommendedTab: DrawerTab;
}

export interface BuildMetricFlowInput {
  country: CountryMetadata;
  metric: ChoroplethMetricKey;
  indicators: CountryFullIndicators | null;
  overview: CountryOverviewMetrics | undefined;
  aiIntel?: CountryAiIntelligence | null;
  workforceProfiles?: Record<string, SectorWorkforceProfile>;
}

function clampShare(pct: number): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return Math.min(100, Math.max(0, pct));
}

function normalizeSharesForVisual(items: FlowStreamItem[]): FlowStreamItem[] {
  const positive = items.filter((it) => it.sharePct > 0.2);
  if (positive.length === 0) return [];
  const total = positive.reduce((acc, it) => acc + it.sharePct, 0);
  if (total <= 0) return positive;
  // Preserve real sublabels while keeping ribbon thickness proportional
  return positive.map((it) => ({
    ...it,
    sharePct: Math.max(4, (it.sharePct / total) * 100),
  }));
}

export function buildMetricFlowBreakdown({
  country,
  metric,
  indicators,
  overview,
  aiIntel,
  workforceProfiles,
}: BuildMetricFlowInput): MetricFlowModel {
  const gdpPt = indicators?.['NY.GDP.MKTP.CD']?.latest ?? overview?.gdp ?? null;
  const popPt = indicators?.['SP.POP.TOTL']?.latest ?? overview?.population ?? null;
  const gdpPcPt = indicators?.['NY.GDP.PCAP.CD']?.latest ?? overview?.gdpPerCapita ?? null;
  const gdpGrowthPt = indicators?.['NY.GDP.MKTP.KD.ZG']?.latest ?? overview?.gdpGrowth ?? null;
  const unempPt = indicators?.['SL.UEM.TOTL.ZS']?.latest ?? overview?.unemployment ?? null;
  const youthUnempPt = indicators?.['SL.UEM.1524.ZS']?.latest ?? overview?.youthUnemployment ?? null;
  const lfpPt = indicators?.['SL.TLF.CACT.ZS']?.latest ?? overview?.laborParticipation ?? null;
  const totalLaborPt = indicators?.['SL.TLF.TOTL.IN']?.latest ?? null;

  const srvPct = indicators?.['NV.SRV.TOTL.ZS']?.latest ?? null;
  const indPct = indicators?.['NV.IND.TOTL.ZS']?.latest ?? null;
  const manfPct = indicators?.['NV.IND.MANF.ZS']?.latest ?? null;
  const agrPct = indicators?.['NV.AGR.TOTL.ZS']?.latest ?? null;
  const expPct = indicators?.['NE.EXP.GNFS.ZS']?.latest ?? null;
  const impPct = indicators?.['NE.IMP.GNFS.ZS']?.latest ?? null;
  const taxRevPct = indicators?.['GC.TAX.TOTL.GD.ZS']?.latest ?? null;
  const fdiPct = indicators?.['BX.KLT.DINV.WD.GD.ZS']?.latest ?? null;
  const inflationPt = indicators?.['FP.CPI.TOTL.ZG']?.latest ?? null;

  const age0to14 = indicators?.['SP.POP.0014.TO.ZS']?.latest ?? overview?.youthShare ?? null;
  const age15to64 = indicators?.['SP.POP.1564.TO.ZS']?.latest ?? null;
  const age65Plus = indicators?.['SP.POP.65UP.TO.ZS']?.latest ?? null;
  const femalePt = indicators?.['SP.POP.TOTL.FE.ZS']?.latest ?? null;
  const urbanPt = indicators?.['SP.URB.TOTL.IN.ZS']?.latest ?? null;
  const popGrowthPt = indicators?.['SP.POP.GROW']?.latest ?? null;
  const lifeExpPt = indicators?.['SP.DYN.LE00.IN']?.latest ?? null;
  const fertilityPt = indicators?.['SP.DYN.TFRT.IN']?.latest ?? null;
  const literacyPt = indicators?.['SE.ADT.LITR.ZS']?.latest ?? null;
  const netMigPt = indicators?.['SM.POP.NETM']?.latest ?? null;

  const derivedDemo = computeDemographicDerived({
    femalePct: femalePt?.value ?? null,
    urbanPct: urbanPt?.value ?? null,
    age0to14: age0to14?.value ?? null,
    age15to64: age15to64?.value ?? null,
    age65Plus: age65Plus?.value ?? null,
  });

  // 0. NEW EXPANDED HEATMAP METRICS (GDP Growth, Inflation, Internet, Renewables, Life Exp, Urbanization)
  if (metric === 'gdpGrowth' || metric === 'inflation') {
    const isGrowth = metric === 'gdpGrowth';
    const primaryPt = isGrowth
      ? gdpGrowthPt
      : indicators?.['FP.CPI.TOTL.ZG']?.latest ?? overview?.inflation ?? null;
    const agrGrowth = indicators?.['NV.AGR.TOTL.KD.ZG']?.latest ?? null;
    const indGrowth = indicators?.['NV.IND.TOTL.KD.ZG']?.latest ?? null;
    const srvGrowth = indicators?.['NV.SRV.TOTL.KD.ZG']?.latest ?? null;

    const rawIncoming: FlowStreamItem[] = [];
    if (srvGrowth) {
      rawIncoming.push({
        id: 'mac-srv-g',
        label: 'Services Sector Growth',
        shortLabel: 'Services YoY',
        formattedValue: formatSignedPercent(srvGrowth.value, 1),
        sharePct: Math.max(12, Math.min(60, Math.abs(srvGrowth.value) * 7 + 14)),
        sublabel: `real annual (${srvGrowth.year})`,
        explanation: `Services value-added grew ${formatSignedPercent(srvGrowth.value, 1)} YoY, anchoring macroeconomic momentum.`,
        sourceCode: `World Bank · NV.SRV.TOTL.KD.ZG (${srvGrowth.year})`,
        color: '#06b6d4',
        accentLight: '#0284c7',
      });
    }
    if (indGrowth) {
      rawIncoming.push({
        id: 'mac-ind-g',
        label: 'Industry & Construction Growth',
        shortLabel: 'Industry YoY',
        formattedValue: formatSignedPercent(indGrowth.value, 1),
        sharePct: Math.max(12, Math.min(60, Math.abs(indGrowth.value) * 7 + 12)),
        sublabel: `real annual (${indGrowth.year})`,
        explanation: `Industrial output shifted ${formatSignedPercent(indGrowth.value, 1)} YoY across manufacturing, mining, and utilities.`,
        sourceCode: `World Bank · NV.IND.TOTL.KD.ZG (${indGrowth.year})`,
        color: '#8b5cf6',
        accentLight: '#7c3aed',
      });
    }
    if (agrGrowth) {
      rawIncoming.push({
        id: 'mac-agr-g',
        label: 'Agriculture Output Growth',
        shortLabel: 'Agri YoY',
        formattedValue: formatSignedPercent(agrGrowth.value, 1),
        sharePct: Math.max(10, Math.min(50, Math.abs(agrGrowth.value) * 7 + 10)),
        sublabel: `real annual (${agrGrowth.year})`,
        explanation: `Agricultural output changed ${formatSignedPercent(agrGrowth.value, 1)} YoY, directly influencing food prices and rural incomes.`,
        sourceCode: `World Bank · NV.AGR.TOTL.KD.ZG (${agrGrowth.year})`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const rawOutgoing: FlowStreamItem[] = [];
    if (expPct) {
      rawOutgoing.push({
        id: 'mac-exp',
        label: 'Exports Share of GDP',
        shortLabel: 'Exports',
        formattedValue: formatPercent(expPct.value, 1),
        sharePct: Math.max(14, clampShare(expPct.value)),
        sublabel: '% of GDP',
        explanation: `Exports represent ${expPct.value.toFixed(1)}% of GDP, transmitting global demand and FX inflows.`,
        sourceCode: `World Bank · NE.EXP.GNFS.ZS (${expPct.year})`,
        color: '#34d399',
        accentLight: '#059669',
      });
    }
    if (impPct) {
      rawOutgoing.push({
        id: 'mac-imp',
        label: 'Imports Share of GDP',
        shortLabel: 'Imports',
        formattedValue: formatPercent(impPct.value, 1),
        sharePct: Math.max(14, clampShare(impPct.value)),
        sublabel: '% of GDP',
        explanation: `Imports represent ${impPct.value.toFixed(1)}% of GDP, influencing domestic price pass-through and supply chains.`,
        sourceCode: `World Bank · NE.IMP.GNFS.ZS (${impPct.year})`,
        color: '#f59e0b',
        accentLight: '#d97706',
      });
    }
    if (fdiPct) {
      rawOutgoing.push({
        id: 'mac-fdi',
        label: 'Foreign Direct Investment',
        shortLabel: 'FDI Inflows',
        formattedValue: formatPercent(fdiPct.value, 2),
        sharePct: Math.max(10, Math.min(45, Math.abs(fdiPct.value) * 6 + 10)),
        sublabel: '% of GDP',
        explanation: `Net FDI inflows stand at ${fdiPct.value.toFixed(2)}% of GDP.`,
        sourceCode: `World Bank · BX.KLT.DINV.WD.GD.ZS (${fdiPct.year})`,
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }

    return {
      metric,
      title: isGrowth
        ? `Real GDP Growth Dynamics · ${country.name}`
        : `Inflation & Price Stability · ${country.name}`,
      subtitle: isGrowth
        ? 'Sectoral expansion rates flowing into trade openness and investment momentum'
        : 'Consumer price inflation alongside sectoral output and external trade exposure',
      centerLabel: isGrowth ? 'Real GDP Growth' : 'Inflation (CPI)',
      centerValue: isGrowth
        ? formatSignedPercent(primaryPt?.value, 1)
        : formatPercent(primaryPt?.value, 1),
      centerYear: primaryPt?.year ?? null,
      centerSource: isGrowth ? 'World Bank · NY.GDP.MKTP.KD.ZG' : 'World Bank / IMF · FP.CPI.TOTL.ZG',
      leftColumnTitle: 'Sectoral Output Drivers',
      rightColumnTitle: 'External & Capital Channels',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers: [
        {
          label: 'Nominal GDP',
          value: formatCompactCurrency(gdpPt?.value),
          source: gdpPt ? `WB ${gdpPt.year}` : 'WB',
        },
        {
          label: 'Real GDP Growth',
          value: formatSignedPercent(gdpGrowthPt?.value, 1),
          source: gdpGrowthPt ? `WB ${gdpGrowthPt.year}` : 'WB',
        },
        {
          label: 'Inflation (CPI)',
          value: formatPercent((inflationPt ?? overview?.inflation)?.value, 1),
          source: (inflationPt ?? overview?.inflation)
            ? `WB ${(inflationPt ?? overview?.inflation)!.year}`
            : 'WB',
        },
        {
          label: 'Tax Revenue',
          value: formatPercent(taxRevPct?.value, 1),
          source: taxRevPct ? `WB ${taxRevPct.year}` : 'WB',
        },
      ],
      takeaway: primaryPt
        ? isGrowth
          ? `${country.name} recorded ${formatSignedPercent(primaryPt.value, 1)} real GDP growth in ${primaryPt.year}.`
          : `${country.name} experienced ${formatPercent(primaryPt.value, 1)} annual consumer price inflation in ${primaryPt.year}.`
        : `${isGrowth ? 'GDP growth' : 'Inflation'} data is currently unavailable for ${country.name}.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'macro',
    };
  }

  if (metric === 'internetUsers' || metric === 'renewableEnergy') {
    const isInternet = metric === 'internetUsers';
    const netPt = indicators?.['IT.NET.USER.ZS']?.latest ?? overview?.internetUsers ?? null;
    const renPt = indicators?.['EG.FEC.RNEW.ZS']?.latest ?? overview?.renewableEnergy ?? null;
    const elecPt = indicators?.['EG.ELC.ACCS.ZS']?.latest ?? null;
    const mobilePt = indicators?.['IT.CEL.SETS.P2']?.latest ?? null;
    const primaryPt = isInternet ? netPt : renPt;

    const rawIncoming: FlowStreamItem[] = [];
    if (elecPt) {
      rawIncoming.push({
        id: 'infra-elec',
        label: 'Electricity Access',
        shortLabel: 'Power Grid',
        formattedValue: formatPercent(elecPt.value, 1),
        sharePct: Math.max(15, clampShare(elecPt.value)),
        sublabel: '% of population',
        explanation: `${elecPt.value.toFixed(1)}% of residents have access to electricity, foundational for both digital connectivity and clean energy transition.`,
        sourceCode: `World Bank · EG.ELC.ACCS.ZS (${elecPt.year})`,
        color: '#f59e0b',
        accentLight: '#d97706',
      });
    }
    if (netPt) {
      rawIncoming.push({
        id: 'infra-net',
        label: 'Internet Adoption',
        shortLabel: 'Internet Users',
        formattedValue: formatPercent(netPt.value, 1),
        sharePct: Math.max(15, clampShare(netPt.value)),
        sublabel: '% of population online',
        explanation: `${netPt.value.toFixed(1)}% of individuals actively use the internet across fixed and mobile broadband.`,
        sourceCode: `ITU / WB · IT.NET.USER.ZS (${netPt.year})`,
        color: '#06b6d4',
        accentLight: '#0284c7',
      });
    }
    if (renPt) {
      rawIncoming.push({
        id: 'infra-ren',
        label: 'Renewable Energy Share',
        shortLabel: 'Renewables',
        formattedValue: formatPercent(renPt.value, 1),
        sharePct: Math.max(14, clampShare(renPt.value)),
        sublabel: '% of final energy',
        explanation: `Renewables supply ${renPt.value.toFixed(1)}% of total final energy consumption.`,
        sourceCode: `IEA / IRENA · EG.FEC.RNEW.ZS (${renPt.year})`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const rawOutgoing: FlowStreamItem[] = [];
    if (mobilePt) {
      rawOutgoing.push({
        id: 'infra-mob',
        label: 'Mobile Cellular Density',
        shortLabel: 'Mobile / 100',
        formattedValue: `${mobilePt.value.toFixed(0)} / 100`,
        sharePct: Math.max(18, Math.min(85, mobilePt.value * 0.65)),
        sublabel: 'subscriptions per 100 people',
        explanation: `${mobilePt.value.toFixed(1)} mobile cellular subscriptions per 100 residents power digital commerce and inclusion.`,
        sourceCode: `ITU / WB · IT.CEL.SETS.P2 (${mobilePt.year})`,
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }
    if (urbanPt ?? overview?.urbanPopulation) {
      const up = urbanPt ?? overview?.urbanPopulation!;
      rawOutgoing.push({
        id: 'infra-urb',
        label: 'Urban Infrastructure Density',
        shortLabel: 'Urban Share',
        formattedValue: formatPercent(up.value, 1),
        sharePct: Math.max(15, clampShare(up.value)),
        sublabel: '% urban residents',
        explanation: `${up.value.toFixed(1)}% urban population concentrates grid, fiber, and commercial infrastructure demand.`,
        sourceCode: `UN / WB · SP.URB.TOTL.IN.ZS (${up.year})`,
        color: '#8b5cf6',
        accentLight: '#7c3aed',
      });
    }

    return {
      metric,
      title: isInternet
        ? `Digital Connectivity & Broadband · ${country.name}`
        : `Clean Energy & Grid Transition · ${country.name}`,
      subtitle: isInternet
        ? 'Grid access and mobile adoption driving national internet penetration'
        : 'Electricity access and renewable energy mix across final energy consumption',
      centerLabel: isInternet ? 'Internet Adoption' : 'Renewable Energy',
      centerValue: formatPercent(primaryPt?.value, 1),
      centerYear: primaryPt?.year ?? null,
      centerSource: isInternet ? 'ITU / WB · IT.NET.USER.ZS' : 'IEA / IRENA / WB · EG.FEC.RNEW.ZS',
      leftColumnTitle: 'Core Infrastructure Pillars',
      rightColumnTitle: 'Adoption & Spatial Reach',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers: [
        {
          label: 'Internet Users',
          value: formatPercent(netPt?.value, 1),
          source: netPt ? `ITU ${netPt.year}` : 'ITU',
        },
        {
          label: 'Renewable Share',
          value: formatPercent(renPt?.value, 1),
          source: renPt ? `WB ${renPt.year}` : 'WB',
        },
        {
          label: 'Electricity Access',
          value: formatPercent(elecPt?.value, 1),
          source: elecPt ? `WB ${elecPt.year}` : 'WB',
        },
        {
          label: 'Mobile / 100',
          value: mobilePt ? `${mobilePt.value.toFixed(0)}` : DATA_NA_LABEL,
          source: mobilePt ? `ITU ${mobilePt.year}` : 'ITU',
        },
      ],
      takeaway: primaryPt
        ? isInternet
          ? `${primaryPt.value.toFixed(1)}% of ${country.name}'s population uses the internet (${primaryPt.year}).`
          : `Renewable sources account for ${primaryPt.value.toFixed(1)}% of ${country.name}'s final energy consumption (${primaryPt.year}).`
        : `${isInternet ? 'Internet adoption' : 'Renewable energy'} metrics are currently unavailable for ${country.name}.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'macro',
    };
  }

  if (metric === 'lifeExpectancy' || metric === 'urbanPopulation') {
    const isLife = metric === 'lifeExpectancy';
    const lePt = lifeExpPt ?? overview?.lifeExpectancy ?? null;
    const urbPt = urbanPt ?? overview?.urbanPopulation ?? null;
    const primaryPt = isLife ? lePt : urbPt;

    const rawIncoming: FlowStreamItem[] = [];
    if (urbPt) {
      rawIncoming.push({
        id: 'soc-urb',
        label: 'Urban Population Share',
        shortLabel: 'Urban',
        formattedValue: formatPercent(urbPt.value, 1),
        sharePct: Math.max(12, clampShare(urbPt.value)),
        sublabel: '% living in cities',
        explanation: `${urbPt.value.toFixed(1)}% of ${country.name}'s residents live in urban areas.`,
        sourceCode: `UN / WB · SP.URB.TOTL.IN.ZS (${urbPt.year})`,
        color: '#06b6d4',
        accentLight: '#0284c7',
      });
      const ruralVal = Math.max(0, 100 - urbPt.value);
      rawIncoming.push({
        id: 'soc-rur',
        label: 'Rural Population Share',
        shortLabel: 'Rural',
        formattedValue: formatPercent(ruralVal, 1),
        sharePct: Math.max(10, clampShare(ruralVal)),
        sublabel: '% living in rural areas',
        explanation: `${ruralVal.toFixed(1)}% of residents live in rural communities.`,
        sourceCode: `Derived · SP.URB.TOTL.IN.ZS (${urbPt.year})`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const rawOutgoing: FlowStreamItem[] = [];
    if (lePt) {
      rawOutgoing.push({
        id: 'soc-le',
        label: 'Life Expectancy at Birth',
        shortLabel: 'Life Exp.',
        formattedValue: formatYears(lePt.value),
        sharePct: Math.max(25, Math.min(90, lePt.value)),
        sublabel: `years (${lePt.year})`,
        explanation: `Average life expectancy at birth is ${formatYears(lePt.value)}, summarizing public health and living conditions.`,
        sourceCode: `WHO / WB · SP.DYN.LE00.IN (${lePt.year})`,
        color: '#34d399',
        accentLight: '#059669',
      });
    }
    if (literacyPt) {
      rawOutgoing.push({
        id: 'soc-lit',
        label: 'Adult Literacy Rate',
        shortLabel: 'Literacy',
        formattedValue: formatPercent(literacyPt.value, 1),
        sharePct: Math.max(15, clampShare(literacyPt.value)),
        sublabel: '% adults literate',
        explanation: `${literacyPt.value.toFixed(1)}% adult literacy reflects foundational human development.`,
        sourceCode: `UNESCO / WB · SE.ADT.LITR.ZS (${literacyPt.year})`,
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }

    return {
      metric,
      title: isLife
        ? `Longevity & Public Health · ${country.name}`
        : `Urbanization & Settlement Profile · ${country.name}`,
      subtitle: isLife
        ? 'Settlement structure and human development indicators shaping national life expectancy'
        : 'Urban-rural distribution linked to longevity, literacy, and demographic scale',
      centerLabel: isLife ? 'Life Expectancy' : 'Urbanization',
      centerValue: isLife ? formatYears(primaryPt?.value) : formatPercent(primaryPt?.value, 1),
      centerYear: primaryPt?.year ?? null,
      centerSource: isLife ? 'WHO / WB · SP.DYN.LE00.IN' : 'UN / WB · SP.URB.TOTL.IN.ZS',
      leftColumnTitle: 'Urban & Rural Balance',
      rightColumnTitle: 'Human Development Outcomes',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers: [
        {
          label: 'Life Expectancy',
          value: formatYears(lePt?.value),
          source: lePt ? `WHO/WB ${lePt.year}` : 'WB',
        },
        {
          label: 'Urban Share',
          value: formatPercent(urbPt?.value, 1),
          source: urbPt ? `UN/WB ${urbPt.year}` : 'WB',
        },
        {
          label: 'Population Growth',
          value: formatPercent(popGrowthPt?.value, 2),
          source: popGrowthPt ? `WB ${popGrowthPt.year}` : 'WB',
        },
        {
          label: 'Fertility Rate',
          value: fertilityPt ? `${fertilityPt.value.toFixed(2)}` : DATA_NA_LABEL,
          source: fertilityPt ? `WB ${fertilityPt.year}` : 'WB',
        },
      ],
      takeaway: primaryPt
        ? isLife
          ? `Life expectancy at birth in ${country.name} stands at ${formatYears(primaryPt.value)} (${primaryPt.year}).`
          : `${primaryPt.value.toFixed(1)}% of ${country.name}'s population resides in urban centers (${primaryPt.year}).`
        : `${isLife ? 'Life expectancy' : 'Urbanization'} data is currently unavailable for ${country.name}.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'demographics',
    };
  }

  // 1. NOMINAL GDP CONTRIBUTOR FLOW
  if (metric === 'gdp') {
    const gdpVal = gdpPt?.value ?? null;
    const rawIncoming: FlowStreamItem[] = [];

    if (srvPct) {
      const usd = gdpVal ? (gdpVal * srvPct.value) / 100 : null;
      rawIncoming.push({
        id: 'gdp-services',
        label: 'Services & Digital Economy',
        shortLabel: 'Services',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(srvPct.value, 1),
        sharePct: clampShare(srvPct.value),
        sublabel: `${srvPct.value.toFixed(1)}% of GDP`,
        explanation: `Services (finance, trade, telecoms, tourism, tech & government) generate ${srvPct.value.toFixed(1)}%${usd ? ` (${formatCompactCurrency(usd)})` : ''} of ${country.name}'s economy.`,
        sourceCode: `World Bank · NV.SRV.TOTL.ZS (${srvPct.year})`,
        color: '#06b6d4',
        accentLight: '#0284c7',
      });
    }

    const manfShare = manfPct ? clampShare(manfPct.value) : 0;
    const indTotal = indPct ? clampShare(indPct.value) : 0;
    const nonManfInd = Math.max(0, indTotal - manfShare);

    if (manfPct && manfShare > 0.3) {
      const usd = gdpVal ? (gdpVal * manfShare) / 100 : null;
      rawIncoming.push({
        id: 'gdp-manufacturing',
        label: 'Manufacturing & Processing',
        shortLabel: 'Manufacturing',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(manfShare, 1),
        sharePct: manfShare,
        sublabel: `${manfShare.toFixed(1)}% of GDP`,
        explanation: `Factory production, industrial processing, and finished goods contribute ${manfShare.toFixed(1)}%${usd ? ` (${formatCompactCurrency(usd)})` : ''} of total GDP.`,
        sourceCode: `World Bank · NV.IND.MANF.ZS (${manfPct.year})`,
        color: '#8b5cf6',
        accentLight: '#7c3aed',
      });
    }

    if (indPct && nonManfInd > 0.4) {
      const usd = gdpVal ? (gdpVal * nonManfInd) / 100 : null;
      rawIncoming.push({
        id: 'gdp-industry-core',
        label: manfShare > 0.3 ? 'Mining, Energy & Construction' : 'Industry & Construction',
        shortLabel: manfShare > 0.3 ? 'Mining & Energy' : 'Industry',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(nonManfInd, 1),
        sharePct: nonManfInd,
        sublabel: `${nonManfInd.toFixed(1)}% of GDP`,
        explanation: `${manfShare > 0.3 ? 'Extractive industries, utilities, energy generation, and construction' : 'Total industrial output (mining, energy, construction & factories)'} account for ${nonManfInd.toFixed(1)}%${usd ? ` (${formatCompactCurrency(usd)})` : ''} of GDP.`,
        sourceCode: `World Bank · NV.IND.TOTL.ZS (${indPct.year})`,
        color: '#f59e0b',
        accentLight: '#d97706',
      });
    }

    if (agrPct) {
      const usd = gdpVal ? (gdpVal * agrPct.value) / 100 : null;
      rawIncoming.push({
        id: 'gdp-agriculture',
        label: 'Agriculture, Forestry & Fishing',
        shortLabel: 'Agriculture',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(agrPct.value, 1),
        sharePct: clampShare(agrPct.value),
        sublabel: `${agrPct.value.toFixed(1)}% of GDP`,
        explanation: `Primary food production, agribusiness, forestry, and fisheries contribute ${agrPct.value.toFixed(1)}%${usd ? ` (${formatCompactCurrency(usd)})` : ''} to ${country.name}'s total output.`,
        sourceCode: `World Bank · NV.AGR.TOTL.ZS (${agrPct.year})`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const sumSectors =
      (srvPct?.value ?? 0) + (indPct?.value ?? manfShare) + (agrPct?.value ?? 0);
    const residual = Math.max(0, 100 - sumSectors);
    if (rawIncoming.length >= 2 && residual > 1.5 && residual < 35) {
      const usd = gdpVal ? (gdpVal * residual) / 100 : null;
      rawIncoming.push({
        id: 'gdp-net-taxes',
        label: 'Net Product Taxes & Subsidies',
        shortLabel: 'Net Taxes',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(residual, 1),
        sharePct: residual,
        sublabel: `${residual.toFixed(1)}% of GDP`,
        explanation: `Value-added taxes on products less subsidies reconcile sector value-added with total market-price GDP (${residual.toFixed(1)}%).`,
        sourceCode: 'Derived from World Bank value-added accounts',
        color: '#64748b',
        accentLight: '#475569',
      });
    }

    // Outgoing expenditure & trade channels
    const rawOutgoing: FlowStreamItem[] = [];
    if (expPct) {
      const usd = gdpVal ? (gdpVal * expPct.value) / 100 : null;
      rawOutgoing.push({
        id: 'gdp-exports',
        label: 'Exports of Goods & Services',
        shortLabel: 'Exports',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(expPct.value, 1),
        sharePct: clampShare(expPct.value),
        sublabel: `${expPct.value.toFixed(1)}% of GDP`,
        explanation: `Cross-border sales of goods and services equal ${expPct.value.toFixed(1)}% of GDP${usd ? ` (${formatCompactCurrency(usd)})` : ''}.`,
        sourceCode: `World Bank · NE.EXP.GNFS.ZS (${expPct.year})`,
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }
    if (taxRevPct) {
      const usd = gdpVal ? (gdpVal * taxRevPct.value) / 100 : null;
      rawOutgoing.push({
        id: 'gdp-tax-revenue',
        label: 'Fiscal Tax Revenue Base',
        shortLabel: 'Tax Revenue',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(taxRevPct.value, 1),
        sharePct: clampShare(taxRevPct.value),
        sublabel: `${taxRevPct.value.toFixed(1)}% of GDP`,
        explanation: `National tax collection equals ${taxRevPct.value.toFixed(1)}% of GDP${usd ? ` (${formatCompactCurrency(usd)})` : ''}, funding public infrastructure and social services.`,
        sourceCode: `World Bank · GC.TAX.TOTL.GD.ZS (${taxRevPct.year})`,
        color: '#34d399',
        accentLight: '#059669',
      });
    }
    if (impPct) {
      const usd = gdpVal ? (gdpVal * impPct.value) / 100 : null;
      rawOutgoing.push({
        id: 'gdp-imports',
        label: 'Import Demand Footprint',
        shortLabel: 'Imports',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(impPct.value, 1),
        sharePct: clampShare(impPct.value),
        sublabel: `${impPct.value.toFixed(1)}% of GDP`,
        explanation: `Imported machinery, energy, and consumer goods equal ${impPct.value.toFixed(1)}% of GDP${usd ? ` (${formatCompactCurrency(usd)})` : ''}.`,
        sourceCode: `World Bank · NE.IMP.GNFS.ZS (${impPct.year})`,
        color: '#fb7185',
        accentLight: '#e11d48',
      });
    }
    if (fdiPct && fdiPct.value > 0.1) {
      const usd = gdpVal ? (gdpVal * fdiPct.value) / 100 : null;
      rawOutgoing.push({
        id: 'gdp-fdi',
        label: 'Foreign Direct Investment',
        shortLabel: 'FDI Inflows',
        formattedValue: usd ? formatCompactCurrency(usd) : formatPercent(fdiPct.value, 1),
        sharePct: Math.max(4, clampShare(fdiPct.value) * 3),
        sublabel: `${fdiPct.value.toFixed(1)}% of GDP`,
        explanation: `Net foreign direct investment inflows represent ${fdiPct.value.toFixed(2)}% of GDP${usd ? ` (${formatCompactCurrency(usd)})` : ''}.`,
        sourceCode: `World Bank · BX.KLT.DINV.WD.GD.ZS (${fdiPct.year})`,
        color: '#a78bfa',
        accentLight: '#7c3aed',
      });
    }

    const exportMix = computeMerchandiseExportMix({
      fuel: indicators?.['TX.VAL.FUEL.ZS.UN']?.latest ?? null,
      oresMetals: indicators?.['TX.VAL.MMTL.ZS.UN']?.latest ?? null,
      manufactures: indicators?.['TX.VAL.MANF.ZS.UN']?.latest ?? null,
      food: indicators?.['TX.VAL.FOOD.ZS.UN']?.latest ?? null,
    });
    const topExport = exportMix.slice().sort((a, b) => b.value - a.value)[0] ?? null;

    const drivers: FlowDriverFact[] = [
      {
        label: 'Annual GDP Growth',
        value: formatSignedPercent(gdpGrowthPt?.value),
        source: gdpGrowthPt ? `WB ${gdpGrowthPt.year}` : 'WB',
      },
      {
        label: 'CPI Inflation',
        value: formatPercent(inflationPt?.value, 1),
        source: inflationPt ? `WB ${inflationPt.year}` : 'WB',
      },
      {
        label: 'Top Export Category',
        value: topExport ? `${topExport.label} (${topExport.value.toFixed(0)}%)` : DATA_NA_LABEL,
        source: 'UN Comtrade / WB',
      },
      {
        label: 'GDP per Capita',
        value: gdpPcPt ? `$${Math.round(gdpPcPt.value).toLocaleString('en-US')}` : DATA_NA_LABEL,
        source: gdpPcPt ? `WB ${gdpPcPt.year}` : 'WB',
      },
    ];

    const leadSector = rawIncoming.slice().sort((a, b) => b.sharePct - a.sharePct)[0];
    return {
      metric,
      title: `What Makes Up ${country.name}'s GDP`,
      subtitle: 'Value-added sector contributors flowing into Nominal GDP and macro channels',
      centerLabel: 'Nominal GDP',
      centerValue: formatCompactCurrency(gdpVal),
      centerYear: gdpPt?.year ?? null,
      centerSource: 'World Bank · NY.GDP.MKTP.CD',
      leftColumnTitle: 'Economic Contributors (Supply)',
      rightColumnTitle: 'Trade & Investment Channels',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers,
      takeaway: leadSector
        ? `${leadSector.label} is ${country.name}'s largest GDP engine (${leadSector.sublabel}), anchored by ${formatCompactCurrency(gdpVal)} in total annual output.`
        : `Nominal GDP stands at ${formatCompactCurrency(gdpVal)}; full sector shares load live from World Bank accounts.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'macro',
    };
  }

  // 2. POPULATION DEMOGRAPHIC FLOW
  if (metric === 'population') {
    const popVal = popPt?.value ?? null;
    const rawIncoming: FlowStreamItem[] = [];

    if (age0to14) {
      const cnt = popVal ? (popVal * age0to14.value) / 100 : null;
      rawIncoming.push({
        id: 'pop-youth',
        label: 'Youth Cohort (Ages 0–14)',
        shortLabel: 'Ages 0–14',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(age0to14.value, 1),
        sharePct: clampShare(age0to14.value),
        sublabel: `${age0to14.value.toFixed(1)}% of population`,
        explanation: `Children and young adolescents aged 0–14 represent ${age0to14.value.toFixed(1)}%${cnt ? ` (${formatCompactNumber(cnt)} people)` : ''} of ${country.name}.`,
        sourceCode: `World Bank · SP.POP.0014.TO.ZS (${age0to14.year})`,
        color: '#22d3ee',
        accentLight: '#0284c7',
      });
    }
    if (age15to64) {
      const cnt = popVal ? (popVal * age15to64.value) / 100 : null;
      rawIncoming.push({
        id: 'pop-working',
        label: 'Working Age (Ages 15–64)',
        shortLabel: 'Ages 15–64',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(age15to64.value, 1),
        sharePct: clampShare(age15to64.value),
        sublabel: `${age15to64.value.toFixed(1)}% of population`,
        explanation: `The core working-age population (15–64) makes up ${age15to64.value.toFixed(1)}%${cnt ? ` (${formatCompactNumber(cnt)} people)` : ''} of the nation.`,
        sourceCode: `World Bank · SP.POP.1564.TO.ZS (${age15to64.year})`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }
    if (age65Plus) {
      const cnt = popVal ? (popVal * age65Plus.value) / 100 : null;
      rawIncoming.push({
        id: 'pop-senior',
        label: 'Senior Citizens (Ages 65+)',
        shortLabel: 'Ages 65+',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(age65Plus.value, 1),
        sharePct: clampShare(age65Plus.value),
        sublabel: `${age65Plus.value.toFixed(1)}% of population`,
        explanation: `Older adults aged 65 and over make up ${age65Plus.value.toFixed(1)}%${cnt ? ` (${formatCompactNumber(cnt)} people)` : ''}.`,
        sourceCode: `World Bank · SP.POP.65UP.TO.ZS (${age65Plus.year})`,
        color: '#f59e0b',
        accentLight: '#d97706',
      });
    }

    const rawOutgoing: FlowStreamItem[] = [];
    if (urbanPt) {
      const cnt = popVal ? (popVal * urbanPt.value) / 100 : null;
      rawOutgoing.push({
        id: 'pop-urban',
        label: 'Urban Residents',
        shortLabel: 'Urban',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(urbanPt.value, 1),
        sharePct: clampShare(urbanPt.value),
        sublabel: `${urbanPt.value.toFixed(1)}% urban`,
        explanation: `${urbanPt.value.toFixed(1)}% of ${country.name}'s population${cnt ? ` (${formatCompactNumber(cnt)})` : ''} lives in cities and urban centers.`,
        sourceCode: `World Bank · SP.URB.TOTL.IN.ZS (${urbanPt.year})`,
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }
    if (derivedDemo.ruralPct !== null) {
      const cnt = popVal ? (popVal * derivedDemo.ruralPct) / 100 : null;
      rawOutgoing.push({
        id: 'pop-rural',
        label: 'Rural Residents',
        shortLabel: 'Rural',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(derivedDemo.ruralPct, 1),
        sharePct: clampShare(derivedDemo.ruralPct),
        sublabel: `${derivedDemo.ruralPct.toFixed(1)}% rural`,
        explanation: `${derivedDemo.ruralPct.toFixed(1)}%${cnt ? ` (${formatCompactNumber(cnt)} people)` : ''} resides in rural towns and agricultural communities.`,
        sourceCode: 'Derived from World Bank Urban %',
        color: '#34d399',
        accentLight: '#059669',
      });
    }
    if (femalePt && derivedDemo.malePct !== null) {
      const fCnt = popVal ? (popVal * femalePt.value) / 100 : null;
      const mCnt = popVal ? (popVal * derivedDemo.malePct) / 100 : null;
      rawOutgoing.push({
        id: 'pop-female',
        label: 'Female Population',
        shortLabel: 'Female',
        formattedValue: fCnt ? formatCompactNumber(fCnt) : formatPercent(femalePt.value, 1),
        sharePct: clampShare(femalePt.value),
        sublabel: `${femalePt.value.toFixed(1)}% female`,
        explanation: `Women and girls comprise ${femalePt.value.toFixed(1)}%${fCnt ? ` (${formatCompactNumber(fCnt)})` : ''} of the total population.`,
        sourceCode: `World Bank · SP.POP.TOTL.FE.ZS (${femalePt.year})`,
        color: '#ec4899',
        accentLight: '#db2777',
      });
      rawOutgoing.push({
        id: 'pop-male',
        label: 'Male Population',
        shortLabel: 'Male',
        formattedValue: mCnt ? formatCompactNumber(mCnt) : formatPercent(derivedDemo.malePct, 1),
        sharePct: clampShare(derivedDemo.malePct),
        sublabel: `${derivedDemo.malePct.toFixed(1)}% male`,
        explanation: `Men and boys comprise ${derivedDemo.malePct.toFixed(1)}%${mCnt ? ` (${formatCompactNumber(mCnt)})` : ''} of the total population.`,
        sourceCode: 'Derived from World Bank Female %',
        color: '#6366f1',
        accentLight: '#4f46e5',
      });
    }

    const drivers: FlowDriverFact[] = [
      {
        label: 'Annual Pop Growth',
        value: formatSignedPercent(popGrowthPt?.value),
        source: popGrowthPt ? `WB ${popGrowthPt.year}` : 'WB',
      },
      {
        label: 'Life Expectancy',
        value: formatYears(lifeExpPt?.value),
        source: lifeExpPt ? `WB ${lifeExpPt.year}` : 'WB',
      },
      {
        label: 'Fertility Rate',
        value: fertilityPt ? `${fertilityPt.value.toFixed(2)} births` : DATA_NA_LABEL,
        source: fertilityPt ? `WB ${fertilityPt.year}` : 'WB',
      },
      {
        label: 'Net Migration',
        value:
          netMigPt !== null
            ? `${netMigPt.value >= 0 ? '+' : ''}${formatCompactNumber(netMigPt.value)}`
            : DATA_NA_LABEL,
        source: netMigPt ? `UN/WB ${netMigPt.year}` : 'WB',
      },
    ];

    return {
      metric,
      title: `${country.name}'s Population & Demographics Flow`,
      subtitle: 'Age structure flowing through total population into urban/rural and gender balance',
      centerLabel: 'Total Population',
      centerValue: formatCompactNumber(popVal),
      centerYear: popPt?.year ?? null,
      centerSource: 'World Bank · SP.POP.TOTL',
      leftColumnTitle: 'Age Cohorts',
      rightColumnTitle: 'Settlement & Gender Split',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers,
      takeaway:
        age15to64 && urbanPt
          ? `${country.name}'s ${formatCompactNumber(popVal)} residents are ${age15to64.value.toFixed(1)}% working age (15–64) and ${urbanPt.value.toFixed(1)}% urban.`
          : `${country.name} has an official population of ${formatCompactNumber(popVal)}.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'demographics',
    };
  }

  // 3. GDP PER CAPITA PRODUCTIVITY FLOW
  if (metric === 'gdpPerCapita') {
    const pcVal = gdpPcPt?.value ?? null;
    const rawIncoming: FlowStreamItem[] = [];
    if (pcVal && srvPct) {
      const part = (pcVal * srvPct.value) / 100;
      rawIncoming.push({
        id: 'pc-srv',
        label: 'Services Output / Person',
        shortLabel: 'Services / Cap',
        formattedValue: `$${Math.round(part).toLocaleString('en-US')}`,
        sharePct: clampShare(srvPct.value),
        sublabel: `${srvPct.value.toFixed(1)}% of per-capita GDP`,
        explanation: `The services economy contributes roughly $${Math.round(part).toLocaleString('en-US')} per citizen annually.`,
        sourceCode: `Derived · NY.GDP.PCAP.CD × NV.SRV.TOTL.ZS`,
        color: '#06b6d4',
        accentLight: '#0284c7',
      });
    }
    if (pcVal && indPct) {
      const part = (pcVal * indPct.value) / 100;
      rawIncoming.push({
        id: 'pc-ind',
        label: 'Industry & Mfg / Person',
        shortLabel: 'Industry / Cap',
        formattedValue: `$${Math.round(part).toLocaleString('en-US')}`,
        sharePct: clampShare(indPct.value),
        sublabel: `${indPct.value.toFixed(1)}% of per-capita GDP`,
        explanation: `Industrial production, energy, and manufacturing add $${Math.round(part).toLocaleString('en-US')} per citizen.`,
        sourceCode: `Derived · NY.GDP.PCAP.CD × NV.IND.TOTL.ZS`,
        color: '#8b5cf6',
        accentLight: '#7c3aed',
      });
    }
    if (pcVal && agrPct) {
      const part = (pcVal * agrPct.value) / 100;
      rawIncoming.push({
        id: 'pc-agr',
        label: 'Agriculture / Person',
        shortLabel: 'Agri / Cap',
        formattedValue: `$${Math.round(part).toLocaleString('en-US')}`,
        sharePct: clampShare(agrPct.value),
        sublabel: `${agrPct.value.toFixed(1)}% of per-capita GDP`,
        explanation: `Agriculture, forestry, and fisheries contribute $${Math.round(part).toLocaleString('en-US')} per citizen.`,
        sourceCode: `Derived · NY.GDP.PCAP.CD × NV.AGR.TOTL.ZS`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const healthPct = indicators?.['SH.XPD.CHEX.GD.ZS']?.latest ?? null;
    const eduPct = indicators?.['SE.XPD.TOTL.GD.ZS']?.latest ?? null;
    const giniPt = indicators?.['SI.POV.GINI']?.latest ?? null;
    const outputPerWorker =
      gdpPt && totalLaborPt && totalLaborPt.value > 0
        ? gdpPt.value / totalLaborPt.value
        : null;

    const rawOutgoing: FlowStreamItem[] = [];
    if (outputPerWorker) {
      rawOutgoing.push({
        id: 'pc-worker',
        label: 'GDP per Active Worker',
        shortLabel: 'Per Worker',
        formattedValue: `$${Math.round(outputPerWorker).toLocaleString('en-US')}`,
        sharePct: 44,
        sublabel: `${formatCompactNumber(totalLaborPt?.value)} labor force`,
        explanation: `Dividing total GDP by the active labor force yields $${Math.round(outputPerWorker).toLocaleString('en-US')} in annual output per worker.`,
        sourceCode: 'Derived · NY.GDP.MKTP.CD ÷ SL.TLF.TOTL.IN',
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }
    if (healthPct && pcVal) {
      rawOutgoing.push({
        id: 'pc-health',
        label: 'Health Spend / Person',
        shortLabel: 'Health Spend',
        formattedValue: `$${Math.round((pcVal * healthPct.value) / 100).toLocaleString('en-US')}`,
        sharePct: Math.max(12, healthPct.value * 2.4),
        sublabel: `${healthPct.value.toFixed(1)}% of GDP`,
        explanation: `Health expenditure equals ${healthPct.value.toFixed(1)}% of GDP (about $${Math.round((pcVal * healthPct.value) / 100).toLocaleString('en-US')} per resident).`,
        sourceCode: `World Bank · SH.XPD.CHEX.GD.ZS (${healthPct.year})`,
        color: '#34d399',
        accentLight: '#059669',
      });
    }
    if (eduPct && pcVal) {
      rawOutgoing.push({
        id: 'pc-edu',
        label: 'Education Spend / Person',
        shortLabel: 'Education',
        formattedValue: `$${Math.round((pcVal * eduPct.value) / 100).toLocaleString('en-US')}`,
        sharePct: Math.max(12, eduPct.value * 2.4),
        sublabel: `${eduPct.value.toFixed(1)}% of GDP`,
        explanation: `Public education investment represents ${eduPct.value.toFixed(1)}% of GDP (approx. $${Math.round((pcVal * eduPct.value) / 100).toLocaleString('en-US')} per capita).`,
        sourceCode: `World Bank · SE.XPD.TOTL.GD.ZS (${eduPct.year})`,
        color: '#f59e0b',
        accentLight: '#d97706',
      });
    }

    const drivers: FlowDriverFact[] = [
      {
        label: 'Total Nominal GDP',
        value: formatCompactCurrency(gdpPt?.value),
        source: gdpPt ? `WB ${gdpPt.year}` : 'WB',
      },
      {
        label: 'Total Population',
        value: formatCompactNumber(popPt?.value),
        source: popPt ? `WB ${popPt.year}` : 'WB',
      },
      {
        label: 'Gini Inequality Index',
        value: giniPt ? giniPt.value.toFixed(1) : DATA_NA_LABEL,
        source: giniPt ? `WB ${giniPt.year}` : 'WB',
      },
      {
        label: 'Adult Literacy',
        value: formatPercent(literacyPt?.value, 1),
        source: literacyPt ? `WB ${literacyPt.year}` : 'WB',
      },
    ];

    return {
      metric,
      title: `GDP per Capita Breakdown · ${country.name}`,
      subtitle: 'Per-resident economic value generated by each sector and social reinvestment',
      centerLabel: 'GDP per Capita',
      centerValue: pcVal ? `$${Math.round(pcVal).toLocaleString('en-US')}` : DATA_NA_LABEL,
      centerYear: gdpPcPt?.year ?? null,
      centerSource: 'World Bank · NY.GDP.PCAP.CD',
      leftColumnTitle: 'Per-Person Sector Output',
      rightColumnTitle: 'Productivity & Social Spend',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers,
      takeaway: pcVal
        ? `Each resident of ${country.name} represents $${Math.round(pcVal).toLocaleString('en-US')} in annual economic output (${formatCompactCurrency(gdpPt?.value)} ÷ ${formatCompactNumber(popPt?.value)}).`
        : `Per-capita output data is currently unavailable from World Bank.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'macro',
    };
  }

  // 4. AI ADOPTION & READINESS FLOW
  if (metric === 'aiReadiness') {
    const baseline = AI_READINESS_BASELINES[country.cca3] ?? null;
    const readiness =
      aiIntel?.readinessIndex ?? overview?.aiReadiness?.value ?? baseline?.readinessIndex ?? null;
    const popAi = aiIntel?.populationPenetrationPct ?? baseline?.populationAdoptionPct ?? null;
    const entAi = aiIntel?.enterprisePenetrationPct ?? baseline?.enterpriseAdoptionPct ?? null;
    const internetPt = indicators?.['IT.NET.USER.ZS']?.latest ?? null;
    const mobilePt = indicators?.['IT.CEL.SETS.P2']?.latest ?? null;
    const hiTechPt = indicators?.['TX.VAL.TECH.MF.ZS']?.latest ?? null;
    const ictSvcPt = indicators?.['BX.GSR.CCIS.ZS']?.latest ?? null;
    const elecPt = indicators?.['EG.ELC.ACCS.ZS']?.latest ?? null;

    const rawIncoming: FlowStreamItem[] = [];
    if (internetPt) {
      rawIncoming.push({
        id: 'ai-internet',
        label: 'Internet Connectivity',
        shortLabel: 'Internet Access',
        formattedValue: formatPercent(internetPt.value, 1),
        sharePct: clampShare(internetPt.value),
        sublabel: 'of population online',
        explanation: `${internetPt.value.toFixed(1)}% of residents use the internet — the core consumer & developer distribution layer for AI.`,
        sourceCode: `ITU / WB · IT.NET.USER.ZS (${internetPt.year})`,
        color: '#22d3ee',
        accentLight: '#0284c7',
      });
    }
    if (elecPt) {
      rawIncoming.push({
        id: 'ai-power',
        label: 'Electricity Grid Access',
        shortLabel: 'Power Grid',
        formattedValue: formatPercent(elecPt.value, 1),
        sharePct: clampShare(elecPt.value),
        sublabel: 'population electrified',
        explanation: `Reliable electricity reaches ${elecPt.value.toFixed(1)}% of ${country.name}, underpinning data centers and digital workloads.`,
        sourceCode: `World Bank · EG.ELC.ACCS.ZS (${elecPt.year})`,
        color: '#f59e0b',
        accentLight: '#d97706',
      });
    }
    if (mobilePt) {
      rawIncoming.push({
        id: 'ai-mobile',
        label: 'Mobile Subscriptions',
        shortLabel: 'Mobile Reach',
        formattedValue: `${mobilePt.value.toFixed(0)} / 100`,
        sharePct: Math.min(100, mobilePt.value * 0.65),
        sublabel: 'per 100 people',
        explanation: `Mobile penetration stands at ${mobilePt.value.toFixed(1)} subscriptions per 100 inhabitants, driving mobile-first AI adoption.`,
        sourceCode: `ITU / WB · IT.CEL.SETS.P2 (${mobilePt.year})`,
        color: '#8b5cf6',
        accentLight: '#7c3aed',
      });
    }
    if (readiness !== null && rawIncoming.length < 3) {
      rawIncoming.push({
        id: 'ai-gov',
        label: 'AI Governance & Policy',
        shortLabel: 'Policy Pillar',
        formattedValue: `${readiness.toFixed(1)} / 100`,
        sharePct: clampShare(readiness),
        sublabel: 'Oxford Insights Index',
        explanation: `Institutional readiness, data governance, and public digital infrastructure anchor ${country.name}'s ${readiness.toFixed(1)}/100 score.`,
        sourceCode: 'Oxford Insights / ITU',
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const rawOutgoing: FlowStreamItem[] = [];
    if (popAi !== null) {
      rawOutgoing.push({
        id: 'ai-pop-use',
        label: 'Population AI Usage',
        shortLabel: 'Consumer AI',
        formattedValue: `${popAi.toFixed(1)}%`,
        sharePct: Math.max(10, clampShare(popAi)),
        sublabel: 'active population share',
        explanation: `Approximately ${popAi.toFixed(1)}% of ${country.name}'s population actively engages with AI-powered tools and services.`,
        sourceCode: 'Oxford Insights / Live AI Intel',
        color: '#38bdf8',
        accentLight: '#0284c7',
      });
    }
    if (entAi !== null) {
      rawOutgoing.push({
        id: 'ai-ent-use',
        label: 'Enterprise AI Deployment',
        shortLabel: 'Enterprise AI',
        formattedValue: `${entAi.toFixed(1)}%`,
        sharePct: Math.max(10, clampShare(entAi)),
        sublabel: 'firms deploying AI',
        explanation: `An estimated ${entAi.toFixed(1)}% of formal enterprises in ${country.name} integrate AI into operations or workflows.`,
        sourceCode: 'Oxford Insights / Live AI Intel',
        color: '#a78bfa',
        accentLight: '#7c3aed',
      });
    }
    if (ictSvcPt) {
      rawOutgoing.push({
        id: 'ai-ict-exp',
        label: 'ICT & Digital Service Exports',
        shortLabel: 'ICT Exports',
        formattedValue: formatPercent(ictSvcPt.value, 1),
        sharePct: Math.max(8, clampShare(ictSvcPt.value)),
        sublabel: '% of service exports',
        explanation: `ICT and computer services represent ${ictSvcPt.value.toFixed(1)}% of ${country.name}'s commercial service exports.`,
        sourceCode: `World Bank · BX.GSR.CCIS.ZS (${ictSvcPt.year})`,
        color: '#34d399',
        accentLight: '#059669',
      });
    }

    const drivers: FlowDriverFact[] = [
      {
        label: 'Population AI Use',
        value: popAi !== null ? `${popAi.toFixed(1)}%` : DATA_NA_LABEL,
        source: 'AI Index',
      },
      {
        label: 'Enterprise AI Use',
        value: entAi !== null ? `${entAi.toFixed(1)}%` : DATA_NA_LABEL,
        source: 'AI Index',
      },
      {
        label: 'High-Tech Exports',
        value: formatPercent(hiTechPt?.value, 1),
        source: hiTechPt ? `WB ${hiTechPt.year}` : 'WB',
      },
      {
        label: 'Internet Users',
        value: formatPercent(internetPt?.value, 1),
        source: internetPt ? `ITU ${internetPt.year}` : 'ITU',
      },
    ];

    return {
      metric,
      title: `AI Readiness & Digital Flow · ${country.name}`,
      subtitle: 'Digital infrastructure foundations feeding national AI readiness and enterprise adoption',
      centerLabel: 'AI Readiness',
      centerValue: readiness !== null ? `${readiness.toFixed(1)} / 100` : DATA_NA_LABEL,
      centerYear: overview?.aiReadiness?.year ?? 2025,
      centerSource: 'Oxford Insights · ITU · World Bank',
      leftColumnTitle: 'Infrastructure & Foundations',
      rightColumnTitle: 'AI Adoption & Tech Output',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers,
      takeaway:
        readiness !== null
          ? `${country.name} scores ${readiness.toFixed(1)}/100 on AI readiness${internetPt ? ` backed by ${internetPt.value.toFixed(1)}% internet connectivity` : ''}.`
          : `AI readiness index is currently unavailable for ${country.name}.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'ai-trends',
    };
  }

  // 5. UNEMPLOYMENT & LABOR FORCE FLOW
  if (metric === 'unemployment') {
    const laborVal = totalLaborPt?.value ?? null;
    const uRate = unempPt?.value ?? null;
    const empRate = uRate !== null ? Math.max(0, 100 - uRate) : null;
    const empSrv = indicators?.['SL.SRV.EMPL.ZS']?.latest ?? null;
    const empInd = indicators?.['SL.IND.EMPL.ZS']?.latest ?? null;
    const empAgr = indicators?.['SL.AGR.EMPL.ZS']?.latest ?? null;
    const laborDyn = computeLaborDynamics({
      iso3: country.cca3,
      countryName: country.name,
      indicators,
      overview,
      workforceProfiles,
    });

    const rawIncoming: FlowStreamItem[] = [];
    if (empSrv) {
      const cnt = laborVal && empRate !== null ? (laborVal * (empRate / 100) * empSrv.value) / 100 : null;
      rawIncoming.push({
        id: 'lab-srv',
        label: 'Services Employment',
        shortLabel: 'Services Jobs',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(empSrv.value, 1),
        sharePct: clampShare(empSrv.value),
        sublabel: `${empSrv.value.toFixed(1)}% of employed`,
        explanation: `${empSrv.value.toFixed(1)}% of employed workers${cnt ? ` (${formatCompactNumber(cnt)})` : ''} work across commerce, finance, health, education & tech.`,
        sourceCode: `ILO / WB · SL.SRV.EMPL.ZS (${empSrv.year})`,
        color: '#06b6d4',
        accentLight: '#0284c7',
      });
    }
    if (empInd) {
      const cnt = laborVal && empRate !== null ? (laborVal * (empRate / 100) * empInd.value) / 100 : null;
      rawIncoming.push({
        id: 'lab-ind',
        label: 'Industry & Mfg Jobs',
        shortLabel: 'Industry Jobs',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(empInd.value, 1),
        sharePct: clampShare(empInd.value),
        sublabel: `${empInd.value.toFixed(1)}% of employed`,
        explanation: `${empInd.value.toFixed(1)}% of employed workers${cnt ? ` (${formatCompactNumber(cnt)})` : ''} work in factories, mining, utilities, and construction.`,
        sourceCode: `ILO / WB · SL.IND.EMPL.ZS (${empInd.year})`,
        color: '#8b5cf6',
        accentLight: '#7c3aed',
      });
    }
    if (empAgr) {
      const cnt = laborVal && empRate !== null ? (laborVal * (empRate / 100) * empAgr.value) / 100 : null;
      rawIncoming.push({
        id: 'lab-agr',
        label: 'Agriculture Workforce',
        shortLabel: 'Agri Jobs',
        formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(empAgr.value, 1),
        sharePct: clampShare(empAgr.value),
        sublabel: `${empAgr.value.toFixed(1)}% of employed`,
        explanation: `${empAgr.value.toFixed(1)}% of employed workers${cnt ? ` (${formatCompactNumber(cnt)})` : ''} work in farming, forestry, and fisheries.`,
        sourceCode: `ILO / WB · SL.AGR.EMPL.ZS (${empAgr.year})`,
        color: '#10b981',
        accentLight: '#059669',
      });
    }

    const rawOutgoing: FlowStreamItem[] = [];
    if (laborDyn.hasData) {
      rawOutgoing.push({
        id: 'lab-formal',
        label: 'Formal Employment',
        shortLabel: 'Formal Roles',
        formattedValue: `${laborDyn.totals.formalPct.toFixed(0)}%`,
        sharePct: laborDyn.totals.formalPct,
        sublabel: `${formatCompactNumber(laborDyn.totals.formalWorkers)} workers`,
        explanation: `Contracted formal roles with social protection represent ~${laborDyn.totals.formalPct.toFixed(1)}% of the employed workforce.`,
        sourceCode: 'ILO / World Bank Labor Dynamics',
        color: '#10b981',
        accentLight: '#059669',
      });
      rawOutgoing.push({
        id: 'lab-informal',
        label: 'Informal Sector',
        shortLabel: 'Informal Roles',
        formattedValue: `${laborDyn.totals.informalPct.toFixed(0)}%`,
        sharePct: laborDyn.totals.informalPct,
        sublabel: `${formatCompactNumber(laborDyn.totals.informalWorkers)} workers`,
        explanation: `Informal and micro-enterprise livelihoods account for ~${laborDyn.totals.informalPct.toFixed(1)}% of total employment.`,
        sourceCode: 'ILO / World Bank Labor Dynamics',
        color: '#f59e0b',
        accentLight: '#d97706',
      });
      rawOutgoing.push({
        id: 'lab-ai-exp',
        label: 'AI-Exposure Vulnerable',
        shortLabel: 'AI-Exposed',
        formattedValue: `${laborDyn.totals.aiVulnerablePct.toFixed(0)}%`,
        sharePct: laborDyn.totals.aiVulnerablePct,
        sublabel: `${formatCompactNumber(laborDyn.totals.aiVulnerableWorkers)} roles`,
        explanation: `Approximately ${laborDyn.totals.aiVulnerablePct.toFixed(1)}% of jobs face high cognitive/routine AI automation exposure.`,
        sourceCode: 'ILO / IMF AI Exposure Model',
        color: '#a78bfa',
        accentLight: '#7c3aed',
      });
    }

    const unemployedCnt =
      laborVal && uRate !== null ? (laborVal * uRate) / 100 : null;

    const drivers: FlowDriverFact[] = [
      {
        label: 'Total Labor Force',
        value: formatCompactNumber(laborVal),
        source: totalLaborPt ? `ILO ${totalLaborPt.year}` : 'ILO',
      },
      {
        label: 'Unemployed People',
        value: formatCompactNumber(unemployedCnt),
        source: 'Derived · ILO',
      },
      {
        label: 'Youth Unemp (15–24)',
        value: formatPercent(youthUnempPt?.value, 1),
        source: youthUnempPt ? `ILO ${youthUnempPt.year}` : 'ILO',
      },
      {
        label: 'Participation Rate',
        value: formatPercent(lfpPt?.value, 1),
        source: lfpPt ? `ILO ${lfpPt.year}` : 'ILO',
      },
    ];

    return {
      metric,
      title: `Workforce & Unemployment Flow · ${country.name}`,
      subtitle: 'Sector employment feeding into formal, informal, and AI-exposed workforce segments',
      centerLabel: 'Unemployment',
      centerValue: formatPercent(uRate, 1),
      centerYear: unempPt?.year ?? null,
      centerSource: 'ILO / World Bank · SL.UEM.TOTL.ZS',
      leftColumnTitle: 'Employment by Macro Sector',
      rightColumnTitle: 'Formal / Informal / AI Split',
      incomingStreams: normalizeSharesForVisual(rawIncoming),
      outgoingStreams: normalizeSharesForVisual(rawOutgoing),
      drivers,
      takeaway:
        uRate !== null
          ? `${country.name} has a ${uRate.toFixed(1)}% unemployment rate${youthUnempPt ? ` (${youthUnempPt.value.toFixed(1)}% among ages 15–24)` : ''} across a ${formatCompactNumber(laborVal)} labor force.`
          : `Official unemployment data is unavailable for ${country.name}.`,
      hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
      recommendedTab: 'labor',
    };
  }

  // 6. YOUTH SHARE (AGES 0–14) & DEMOGRAPHIC DIVIDEND FLOW
  const popVal = popPt?.value ?? null;
  const youthVal = age0to14?.value ?? null;
  const youthCnt = popVal && youthVal !== null ? (popVal * youthVal) / 100 : null;
  const eduPct = indicators?.['SE.XPD.TOTL.GD.ZS']?.latest ?? null;
  const infantMort = indicators?.['SP.DYN.IMRT.IN']?.latest ?? null;

  const rawIncoming: FlowStreamItem[] = [];
  if (age0to14) {
    rawIncoming.push({
      id: 'yth-014',
      label: 'Children & Youth (0–14)',
      shortLabel: 'Ages 0–14',
      formattedValue: youthCnt ? formatCompactNumber(youthCnt) : formatPercent(age0to14.value, 1),
      sharePct: clampShare(age0to14.value),
      sublabel: `${age0to14.value.toFixed(1)}% of nation`,
      explanation: `${age0to14.value.toFixed(1)}% of ${country.name}${youthCnt ? ` (${formatCompactNumber(youthCnt)} young people)` : ''} is under age 15 — shaping future schools and labor markets.`,
      sourceCode: `World Bank · SP.POP.0014.TO.ZS (${age0to14.year})`,
      color: '#22d3ee',
      accentLight: '#0284c7',
    });
  }
  if (age15to64) {
    const cnt = popVal ? (popVal * age15to64.value) / 100 : null;
    rawIncoming.push({
      id: 'yth-1564',
      label: 'Working-Age Support (15–64)',
      shortLabel: 'Working Age',
      formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(age15to64.value, 1),
      sharePct: clampShare(age15to64.value),
      sublabel: `${age15to64.value.toFixed(1)}% of nation`,
      explanation: `Adults aged 15–64 (${age15to64.value.toFixed(1)}%) support youth education and form the economic base.`,
      sourceCode: `World Bank · SP.POP.1564.TO.ZS (${age15to64.year})`,
      color: '#10b981',
      accentLight: '#059669',
    });
  }
  if (age65Plus) {
    const cnt = popVal ? (popVal * age65Plus.value) / 100 : null;
    rawIncoming.push({
      id: 'yth-65',
      label: 'Seniors (65+)',
      shortLabel: 'Ages 65+',
      formattedValue: cnt ? formatCompactNumber(cnt) : formatPercent(age65Plus.value, 1),
      sharePct: clampShare(age65Plus.value),
      sublabel: `${age65Plus.value.toFixed(1)}% of nation`,
      explanation: `Seniors 65+ represent ${age65Plus.value.toFixed(1)}% of the total population.`,
      sourceCode: `World Bank · SP.POP.65UP.TO.ZS (${age65Plus.year})`,
      color: '#f59e0b',
      accentLight: '#d97706',
    });
  }

  const rawOutgoing: FlowStreamItem[] = [];
  if (literacyPt) {
    rawOutgoing.push({
      id: 'yth-lit',
      label: 'Adult Literacy Foundation',
      shortLabel: 'Literacy',
      formattedValue: formatPercent(literacyPt.value, 1),
      sharePct: clampShare(literacyPt.value),
      sublabel: 'ages 15+ literate',
      explanation: `${literacyPt.value.toFixed(1)}% adult literacy sets the human-capital baseline for incoming youth cohorts.`,
      sourceCode: `UNESCO / WB · SE.ADT.LITR.ZS (${literacyPt.year})`,
      color: '#34d399',
      accentLight: '#059669',
    });
  }
  if (youthUnempPt) {
    rawOutgoing.push({
      id: 'yth-unemp',
      label: 'Youth Unemployment (15–24)',
      shortLabel: 'Youth Unemp.',
      formattedValue: formatPercent(youthUnempPt.value, 1),
      sharePct: Math.max(12, clampShare(youthUnempPt.value)),
      sublabel: 'of youth labor force',
      explanation: `${youthUnempPt.value.toFixed(1)}% of young adults (15–24) seeking work are currently unemployed.`,
      sourceCode: `ILO / WB · SL.UEM.1524.ZS (${youthUnempPt.year})`,
      color: '#fb7185',
      accentLight: '#e11d48',
    });
  }
  if (eduPct) {
    rawOutgoing.push({
      id: 'yth-edu',
      label: 'Public Education Investment',
      shortLabel: 'Edu Spend',
      formattedValue: formatPercent(eduPct.value, 1),
      sharePct: Math.max(12, eduPct.value * 8),
      sublabel: '% of GDP',
      explanation: `Government allocates ${eduPct.value.toFixed(1)}% of GDP to schools, universities, and training.`,
      sourceCode: `World Bank · SE.XPD.TOTL.GD.ZS (${eduPct.year})`,
      color: '#38bdf8',
      accentLight: '#0284c7',
    });
  }

  const drivers: FlowDriverFact[] = [
    {
      label: 'Youth Count (0–14)',
      value: formatCompactNumber(youthCnt),
      source: 'Derived · WB',
    },
    {
      label: 'Fertility Rate',
      value: fertilityPt ? `${fertilityPt.value.toFixed(2)} births` : DATA_NA_LABEL,
      source: fertilityPt ? `WB ${fertilityPt.year}` : 'WB',
    },
    {
      label: 'Dependency Ratio',
      value:
        derivedDemo.totalDependencyRatio !== null
          ? `${derivedDemo.totalDependencyRatio.toFixed(0)} / 100`
          : DATA_NA_LABEL,
      source: 'Derived · WB',
    },
    {
      label: 'Infant Mortality',
      value: infantMort ? `${infantMort.value.toFixed(1)} / 1k` : DATA_NA_LABEL,
      source: infantMort ? `WB ${infantMort.year}` : 'WB',
    },
  ];

  return {
    metric: 'youthShare',
    title: `Youth Demographics & Pipeline · ${country.name}`,
    subtitle: 'Generational balance flowing into education, literacy, and youth employment outcomes',
    centerLabel: 'Youth (0–14)',
    centerValue: formatPercent(youthVal, 1),
    centerYear: age0to14?.year ?? null,
    centerSource: 'World Bank · SP.POP.0014.TO.ZS',
    leftColumnTitle: 'Generational Structure',
    rightColumnTitle: 'Education & Youth Pipeline',
    incomingStreams: normalizeSharesForVisual(rawIncoming),
    outgoingStreams: normalizeSharesForVisual(rawOutgoing),
    drivers,
    takeaway:
      youthVal !== null
        ? `${youthVal.toFixed(1)}% of ${country.name} (${formatCompactNumber(youthCnt)}) is aged 0–14${fertilityPt ? `, with a fertility rate of ${fertilityPt.value.toFixed(2)} births per woman` : ''}.`
        : `Youth share data is currently unavailable for ${country.name}.`,
    hasFlowData: rawIncoming.length > 0 || rawOutgoing.length > 0,
    recommendedTab: 'demographics',
  };
}
