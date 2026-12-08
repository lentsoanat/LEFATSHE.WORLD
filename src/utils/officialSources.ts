import type {
  CountryDossierData,
  CountryFullIndicators,
  CountryLiveFeedItem,
  CountryMetadata,
  CountryOfficialStatsPayload,
  CountryOverviewMetrics,
  DrawerTab,
  IndustrySectorId,
  LiveFeedSubject,
  OfficialStatMetric,
  WeatherDisruptionEvent,
  WorldBankIndicatorCode,
} from '../types/atlas.ts';
import {
  describeWmoWeatherCode,
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
} from './atlasMath.ts';

export interface IndicatorProvenanceMeta {
  organization: string;
  shortOrg: string;
  dataset: string;
}

/**
 * Authoritative originating-organization attribution for every World Bank WDI code.
 * Many WDI series are compiled from specialized UN and international statistical agencies
 * (UN Population Division, ILOSTAT, WHO, UNESCO UIS, IMF, FAO, ITU, SIPRI, EDGAR).
 */
export const INDICATOR_PROVENANCE: Partial<
  Record<WorldBankIndicatorCode, IndicatorProvenanceMeta>
> = {
  'NY.GDP.MKTP.CD': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'National Accounts (NY.GDP.MKTP.CD)',
  },
  'SP.POP.TOTL': {
    organization: 'UN Population Division (WPP) & World Bank',
    shortOrg: 'UN Pop. Div. / WB',
    dataset: 'World Population Prospects (SP.POP.TOTL)',
  },
  'NY.GDP.PCAP.CD': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'National Accounts (NY.GDP.PCAP.CD)',
  },
  'NY.GDP.MKTP.KD.ZG': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'National Accounts (NY.GDP.MKTP.KD.ZG)',
  },
  'SL.UEM.TOTL.ZS': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'ILO Modeled Estimates (SL.UEM.TOTL.ZS)',
  },
  'SL.UEM.1524.ZS': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'Youth Labor Estimates (SL.UEM.1524.ZS)',
  },
  'SL.TLF.CACT.ZS': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'Labor Force Participation (SL.TLF.CACT.ZS)',
  },
  'SL.TLF.TOTL.IN': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'Total Labor Force (SL.TLF.TOTL.IN)',
  },
  'SP.POP.0014.TO.ZS': {
    organization: 'UN Population Division (World Population Prospects)',
    shortOrg: 'UN Population Div.',
    dataset: 'Age Structure (SP.POP.0014.TO.ZS)',
  },
  'SP.POP.1564.TO.ZS': {
    organization: 'UN Population Division (World Population Prospects)',
    shortOrg: 'UN Population Div.',
    dataset: 'Age Structure (SP.POP.1564.TO.ZS)',
  },
  'SP.POP.65UP.TO.ZS': {
    organization: 'UN Population Division (World Population Prospects)',
    shortOrg: 'UN Population Div.',
    dataset: 'Age Structure (SP.POP.65UP.TO.ZS)',
  },
  'SP.POP.TOTL.FE.ZS': {
    organization: 'UN Population Division (World Population Prospects)',
    shortOrg: 'UN Population Div.',
    dataset: 'Sex Ratio Estimates (SP.POP.TOTL.FE.ZS)',
  },
  'SP.URB.TOTL.IN.ZS': {
    organization: 'UN World Urbanization Prospects',
    shortOrg: 'UN Urbanization',
    dataset: 'Urban Population Share (SP.URB.TOTL.IN.ZS)',
  },
  'SP.POP.GROW': {
    organization: 'UN Population Division (WPP) & World Bank',
    shortOrg: 'UN Pop. Div. / WB',
    dataset: 'Annual Population Growth (SP.POP.GROW)',
  },
  'SP.DYN.LE00.IN': {
    organization: 'UN Population Division & WHO Estimates',
    shortOrg: 'UN / WHO / WB',
    dataset: 'Life Expectancy at Birth (SP.DYN.LE00.IN)',
  },
  'SP.DYN.TFRT.IN': {
    organization: 'UN Population Division (WPP)',
    shortOrg: 'UN Population Div.',
    dataset: 'Fertility Rate (SP.DYN.TFRT.IN)',
  },
  'SE.ADT.LITR.ZS': {
    organization: 'UNESCO Institute for Statistics (UIS)',
    shortOrg: 'UNESCO (UIS)',
    dataset: 'Adult Literacy Rate (SE.ADT.LITR.ZS)',
  },
  'NV.AGR.TOTL.ZS': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'Agriculture Value Added (NV.AGR.TOTL.ZS)',
  },
  'NV.IND.TOTL.ZS': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'Industry Value Added (NV.IND.TOTL.ZS)',
  },
  'NV.SRV.TOTL.ZS': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'Services Value Added (NV.SRV.TOTL.ZS)',
  },
  'NV.IND.MANF.ZS': {
    organization: 'UNIDO / World Bank National Accounts',
    shortOrg: 'UNIDO / World Bank',
    dataset: 'Manufacturing Share (NV.IND.MANF.ZS)',
  },
  'SL.AGR.EMPL.ZS': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'Agriculture Employment (SL.AGR.EMPL.ZS)',
  },
  'SL.IND.EMPL.ZS': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'Industry Employment (SL.IND.EMPL.ZS)',
  },
  'SL.SRV.EMPL.ZS': {
    organization: 'International Labour Organization (ILOSTAT)',
    shortOrg: 'ILO (ILOSTAT)',
    dataset: 'Services Employment (SL.SRV.EMPL.ZS)',
  },
  'FP.CPI.TOTL.ZG': {
    organization: 'IMF International Financial Statistics',
    shortOrg: 'IMF (IFS) / WB',
    dataset: 'Consumer Price Inflation (FP.CPI.TOTL.ZG)',
  },
  'NE.EXP.GNFS.ZS': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'Exports of Goods & Services (NE.EXP.GNFS.ZS)',
  },
  'NE.IMP.GNFS.ZS': {
    organization: 'World Bank & OECD National Accounts',
    shortOrg: 'World Bank / OECD',
    dataset: 'Imports of Goods & Services (NE.IMP.GNFS.ZS)',
  },
  'BX.KLT.DINV.WD.GD.ZS': {
    organization: 'IMF Balance of Payments & UNCTAD',
    shortOrg: 'IMF / UNCTAD / WB',
    dataset: 'FDI Net Inflows (BX.KLT.DINV.WD.GD.ZS)',
  },
  'GC.TAX.TOTL.GD.ZS': {
    organization: 'IMF Government Finance Statistics',
    shortOrg: 'IMF (GFS) / WB',
    dataset: 'Tax Revenue % GDP (GC.TAX.TOTL.GD.ZS)',
  },
  'MS.MIL.XPND.GD.ZS': {
    organization: 'Stockholm International Peace Research Institute (SIPRI)',
    shortOrg: 'SIPRI / World Bank',
    dataset: 'Military Expenditure (MS.MIL.XPND.GD.ZS)',
  },
  'SH.XPD.CHEX.GD.ZS': {
    organization: 'World Health Organization (WHO GHED)',
    shortOrg: 'WHO (GHED)',
    dataset: 'Health Expenditure % GDP (SH.XPD.CHEX.GD.ZS)',
  },
  'SE.XPD.TOTL.GD.ZS': {
    organization: 'UNESCO Institute for Statistics (UIS)',
    shortOrg: 'UNESCO (UIS)',
    dataset: 'Education Spend % GDP (SE.XPD.TOTL.GD.ZS)',
  },
  'SI.POV.GINI': {
    organization: 'World Bank Poverty & Inequality Platform (PIP)',
    shortOrg: 'World Bank (PIP)',
    dataset: 'Gini Index (SI.POV.GINI)',
  },
  'IT.CEL.SETS.P2': {
    organization: 'International Telecommunication Union (UN ITU)',
    shortOrg: 'UN ITU / World Bank',
    dataset: 'Mobile Cellular Subscriptions (IT.CEL.SETS.P2)',
  },
  'IT.NET.USER.ZS': {
    organization: 'International Telecommunication Union (UN ITU)',
    shortOrg: 'UN ITU / World Bank',
    dataset: 'Individuals Using Internet (IT.NET.USER.ZS)',
  },
  'EN.GHG.CO2.PC.CE.AR5': {
    organization: 'EU EDGAR / IPCC AR5 Emissions Database',
    shortOrg: 'EDGAR / IPCC',
    dataset: 'CO₂ Emissions per Capita (EN.GHG.CO2.PC.CE.AR5)',
  },
  'AG.LND.FRST.ZS': {
    organization: 'Food and Agriculture Organization (UN FAO)',
    shortOrg: 'UN FAO',
    dataset: 'Global Forest Resources (AG.LND.FRST.ZS)',
  },
  'AG.LND.ARBL.ZS': {
    organization: 'Food and Agriculture Organization (UN FAO)',
    shortOrg: 'UN FAO',
    dataset: 'FAOSTAT Arable Land (AG.LND.ARBL.ZS)',
  },
  'EG.FEC.RNEW.ZS': {
    organization: 'IEA, IRENA & UN Statistics Division',
    shortOrg: 'IEA / IRENA / UNSD',
    dataset: 'Renewable Energy Share (EG.FEC.RNEW.ZS)',
  },
};

export function getIndicatorSourceMeta(code: WorldBankIndicatorCode): IndicatorProvenanceMeta {
  return (
    INDICATOR_PROVENANCE[code] ?? {
      organization: 'World Bank Open Data',
      shortOrg: 'World Bank',
      dataset: code,
    }
  );
}

/**
 * Formats an explicit data provenance credit showing both the organization
 * and when the data was collected (e.g. "WHO Global Health Observatory · Collected 2023").
 */
export function formatSourceCredit(
  organization: string,
  collectedYearOrLabel?: number | string | null
): string {
  const cleanOrg = organization.trim() || 'Official Public Data';
  if (collectedYearOrLabel === null || collectedYearOrLabel === undefined || collectedYearOrLabel === '') {
    return cleanOrg;
  }
  const str = String(collectedYearOrLabel).trim();
  if (/^\d{4}$/.test(str)) {
    return `${cleanOrg} · Collected ${str}`;
  }
  return `${cleanOrg} · ${str}`;
}

export function formatOfficialMetricValue(
  value: number | null | undefined,
  unit: string
): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  if (unit === '%') return `${value.toFixed(1)}%`;
  if (unit === 'years') return `${value.toFixed(1)} yrs`;
  if (unit === 'per_10k') return `${value.toFixed(1)} / 10k`;
  if (unit === 'per_1k') return `${value.toFixed(1)} / 1,000`;
  if (unit === 'per_100k') return `${Math.round(value).toLocaleString('en-US')} / 100k`;
  if (unit === 'index_100') return `${value.toFixed(0)} / 100`;
  if (unit === 'ug_m3') return `${value.toFixed(1)} µg/m³`;
  if (unit === 'signed_%') {
    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(1)}%`;
  }
  return value.toFixed(1);
}

export function findOfficialMetric(
  payload: CountryOfficialStatsPayload | null | undefined,
  id: string
): OfficialStatMetric | null {
  if (!payload?.metrics?.length) return null;
  const found = payload.metrics.find((m) => m.id === id && m.value !== null);
  return found ?? null;
}

export function classifyFeedHeadlineTarget(text: string): {
  subject: LiveFeedSubject;
  subjectLabel: string;
  targetTab: DrawerTab;
  targetSectorId?: IndustrySectorId;
} {
  const lower = text.toLowerCase();

  if (
    /\b(who|world health|health|hospital|vaccine|malaria|cholera|epidemic|medical|pharma|clinic|nutrition|maternal|water|sanitation)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'health-un',
      subjectLabel: 'Health & UN',
      targetTab: 'macro',
    };
  }
  if (
    /\b(tourism|tourist|tourists|travel|safari|beach|beaches|resort|national park|unesco|ecotourism|backpacking|hotel|visitors|vacation|sightseeing|traveler|traveller|destination)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'tourism',
      subjectLabel: 'Tourism & Travel',
      targetTab: 'sectors',
      targetSectorId: 'tourism',
    };
  }
  if (
    /\b(tiktok|youtube|instagram|reddit|viral|trending|creator|creators|influencer|podcast|social media|vlog|street interview|meme|online community|livestream)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'social',
      subjectLabel: 'Social & Viral',
      targetTab: 'ai-trends',
    };
  }
  if (
    /\b(cuisine|street food|restaurant|culinary|music|afrobeats|amapiano|concert|festival|film|cinema|movie|museum|gallery|nightlife|fashion|art exhibition|theatre|leisure|lifestyle)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'leisure',
      subjectLabel: 'Culture & Leisure',
      targetTab: 'human-interest',
    };
  }
  if (
    /\b(football|soccer|rugby|cricket|athletics|marathon|stadium|afcon|fifa|olympics|championship|tournament|premier league|basketball|tennis|boxing)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'sports',
      subjectLabel: 'Sports & Events',
      targetTab: 'human-interest',
    };
  }
  if (
    /\b(ai|artificial intelligence|startup|fintech|tech|software|cloud|data center|5g|telecom|cyber|digital|innovation|semiconductor)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'ai-trends',
      subjectLabel: 'AI & Tech',
      targetTab: 'ai-trends',
    };
  }
  if (
    /\b(unicef|unhcr|ocha|reliefweb|humanitarian|refugee|aid|food security|famine|community|school|education|culture|heritage|rights)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'human-interest',
      subjectLabel: 'Human Interest',
      targetTab: 'human-interest',
    };
  }
  if (
    /\b(jobs|employment|unemployment|wage|wages|union|strike|workforce|labor|labour|ilo|hiring|skills)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'labor',
      subjectLabel: 'Labor',
      targetTab: 'labor',
    };
  }
  if (/\b(solar|wind|grid|power|electricity|oil|gas|renewable|hydrogen|energy)\b/.test(lower)) {
    return {
      subject: 'sectors',
      subjectLabel: 'Energy Sector',
      targetTab: 'sectors',
      targetSectorId: 'energy',
    };
  }
  if (/\b(mining|gold|copper|lithium|cobalt|platinum|diamond|mineral|ore)\b/.test(lower)) {
    return {
      subject: 'sectors',
      subjectLabel: 'Mining Sector',
      targetTab: 'sectors',
      targetSectorId: 'mining',
    };
  }
  if (/\b(farm|agriculture|crop|harvest|wheat|maize|cocoa|coffee|livestock|fao)\b/.test(lower)) {
    return {
      subject: 'sectors',
      subjectLabel: 'Agriculture',
      targetTab: 'sectors',
      targetSectorId: 'agriculture',
    };
  }
  if (/\b(port|rail|airport|airline|shipping|logistics|highway|infrastructure|corridor)\b/.test(lower)) {
    return {
      subject: 'sectors',
      subjectLabel: 'Infrastructure',
      targetTab: 'sectors',
      targetSectorId: 'construction',
    };
  }
  if (
    /\b(imf|world bank|gdp|inflation|central bank|interest rate|debt|bond|currency|export|import|trade|tariff|budget|tax|investment)\b/.test(
      lower
    )
  ) {
    return {
      subject: 'economy',
      subjectLabel: 'Economy',
      targetTab: 'macro',
    };
  }
  if (/\b(storm|cyclone|flood|drought|earthquake|heatwave|wildfire|tsunami|weather|climate)\b/.test(lower)) {
    return {
      subject: 'weather',
      subjectLabel: 'Weather & Climate',
      targetTab: 'overview',
    };
  }
  return {
    subject: 'overview',
    subjectLabel: 'National Brief',
    targetTab: 'overview',
  };
}

/**
 * Merges live country headlines (server feed) with live official institutional metrics
 * (WHO, IMF, UNSD, ILO, World Bank, Open-Meteo, NASA/GDACS hazards) into a unified,
 * clickable bottom Live Feed stream tailored to the selected country.
 */
export function buildMergedCountryLiveFeed(params: {
  country: CountryMetadata;
  serverItems: CountryLiveFeedItem[];
  officialStats: CountryOfficialStatsPayload | null;
  indicators: CountryFullIndicators | null;
  overview: CountryOverviewMetrics | undefined;
  dossier: CountryDossierData | null;
  nearbyDisruptions: WeatherDisruptionEvent[];
}): CountryLiveFeedItem[] {
  const {
    country,
    serverItems,
    officialStats,
    indicators,
    overview,
    dossier,
    nearbyDisruptions,
  } = params;

  const synthetic: CountryLiveFeedItem[] = [];

  // 1. Live meteorology from Open-Meteo
  if (dossier?.weather) {
    const w = dossier.weather;
    synthetic.push({
      id: `live-weather-${country.cca3}`,
      subject: 'weather',
      subjectLabel: 'Weather',
      headline: `${country.capital}: ${w.temperatureC.toFixed(1)}°C, ${describeWmoWeatherCode(w.weatherCode)}${
        w.windKmh !== null ? ` · Wind ${Math.round(w.windKmh)} km/h` : ''
      }`,
      sourceName: 'Open-Meteo WMO',
      collectedAtLabel: 'Live observation',
      targetTab: 'overview',
      kind: 'weather',
    });
  }

  // 2. Nearby active natural hazards (NASA EONET / UN GDACS / USGS)
  if (nearbyDisruptions.length > 0) {
    const top = nearbyDisruptions[0];
    synthetic.push({
      id: `live-hazard-${top.id}`,
      subject: 'weather',
      subjectLabel: 'Hazard Alert',
      headline: `${top.title}${top.magnitudeLabel ? ` (${top.magnitudeLabel})` : ''}`,
      sourceName: top.sourceName,
      collectedAtLabel: 'Active 24–48h',
      targetTab: 'overview',
      kind: 'weather',
    });
  }

  // 3. Official WHO, IMF & UNSD metrics (with exact collection year)
  if (officialStats?.metrics?.length) {
    const preferredIds = [
      'who_life_expectancy',
      'who_uhc_index',
      'imf_real_gdp_growth',
      'imf_gov_debt_gdp',
      'unsd_electricity_access',
      'unsd_women_parliament',
      'who_doctors_10k',
    ];
    for (const metricId of preferredIds) {
      const m = officialStats.metrics.find((item) => item.id === metricId && item.displayValue);
      if (!m || !m.displayValue) continue;
      synthetic.push({
        id: `official-${country.cca3}-${m.id}`,
        subject: m.domain === 'fiscal' ? 'economy' : 'health-un',
        subjectLabel: m.domain === 'fiscal' ? 'IMF Fiscal' : m.agencyShort === 'UNSD' ? 'UN SDG' : 'WHO Health',
        headline: `${m.label}: ${m.displayValue}`,
        sourceName: m.agencyShort,
        collectedAtLabel: m.collectedYear ? `Collected ${m.collectedYear}` : 'Official release',
        targetTab: m.domain === 'demographics' ? 'demographics' : 'macro',
        kind: 'official',
      });
    }
  }

  // 4. World Bank / ILO / UN Population headline metrics
  const gdp = indicators?.['NY.GDP.MKTP.CD']?.latest ?? overview?.gdp ?? null;
  if (gdp) {
    synthetic.push({
      id: `wb-gdp-${country.cca3}`,
      subject: 'economy',
      subjectLabel: 'Economy',
      headline: `Nominal GDP: ${formatCompactCurrency(gdp.value)}`,
      sourceName: 'World Bank / OECD',
      collectedAtLabel: `Collected ${gdp.year}`,
      targetTab: 'overview',
      kind: 'official',
    });
  }

  const pop = indicators?.['SP.POP.TOTL']?.latest ?? overview?.population ?? null;
  if (pop) {
    synthetic.push({
      id: `un-pop-${country.cca3}`,
      subject: 'demographics',
      subjectLabel: 'Demographics',
      headline: `Population: ${formatCompactNumber(pop.value)}`,
      sourceName: 'UN Pop. Div. / WB',
      collectedAtLabel: `Collected ${pop.year}`,
      targetTab: 'demographics',
      kind: 'official',
    });
  }

  const unemp = indicators?.['SL.UEM.TOTL.ZS']?.latest ?? overview?.unemployment ?? null;
  if (unemp) {
    synthetic.push({
      id: `ilo-unemp-${country.cca3}`,
      subject: 'labor',
      subjectLabel: 'Labor',
      headline: `Unemployment Rate: ${formatPercent(unemp.value, 1)}`,
      sourceName: 'ILO (ILOSTAT)',
      collectedAtLabel: `Collected ${unemp.year}`,
      targetTab: 'labor',
      kind: 'official',
    });
  }

  // Interleave live multi-perspective dispatches (tourism, leisure, social, sports, news) with official snapshots
  const merged: CountryLiveFeedItem[] = [];
  const maxLen = Math.max(serverItems.length, synthetic.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < serverItems.length) merged.push(serverItems[i]);
    if (i < synthetic.length) merged.push(synthetic[i]);
  }
  return merged.slice(0, 26);
}
