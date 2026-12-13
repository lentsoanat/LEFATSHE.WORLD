import { CONTINENT_BY_ID, isContinentId } from '../data/continents';
import { isMapTypeId } from '../data/mapTypes';
import type {
  AiReadinessBaseline,
  ChoroplethMetricKey,
  CountryMetadata,
  DeepLinkState,
  DrawerTab,
  IndustrySectorId,
  ProjectionMode,
  RegionFocus,
  SectorWorkforceProfile,
  SubregionFilter,
  TimeHorizon,
  UniversalSearchSuggestion,
} from '../types/atlas';
import { matchesRegionFocus } from './atlasMath';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Spherical linear interpolation (SLERP) along great circles between [lon, lat] waypoints.
 * Produces smooth shipping lane and submarine fiber cable paths on both 2D and 3D globes.
 */
export function interpolateGreatCircleWaypoints(
  waypoints: Array<[number, number]>,
  stepsPerSegment = 14
): Array<[number, number]> {
  if (waypoints.length <= 1) return waypoints.slice();
  const safeSteps = Math.max(2, Math.min(64, Math.floor(stepsPerSegment)));
  const out: Array<[number, number]> = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const [lon1, lat1] = waypoints[i];
    const [lon2, lat2] = waypoints[i + 1];

    const phi1 = lat1 * DEG2RAD;
    const lam1 = lon1 * DEG2RAD;
    const phi2 = lat2 * DEG2RAD;
    const lam2 = lon2 * DEG2RAD;

    const x1 = Math.cos(phi1) * Math.cos(lam1);
    const y1 = Math.cos(phi1) * Math.sin(lam1);
    const z1 = Math.sin(phi1);

    const x2 = Math.cos(phi2) * Math.cos(lam2);
    const y2 = Math.cos(phi2) * Math.sin(lam2);
    const z2 = Math.sin(phi2);

    const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
    const omega = Math.acos(dot);
    const sinOmega = Math.sin(omega);

    const startStep = i === 0 ? 0 : 1;
    for (let s = startStep; s <= safeSteps; s++) {
      const t = s / safeSteps;
      let x: number;
      let y: number;
      let z: number;
      if (sinOmega < 1e-5) {
        x = x1 + (x2 - x1) * t;
        y = y1 + (y2 - y1) * t;
        z = z1 + (z2 - z1) * t;
      } else {
        const a = Math.sin((1 - t) * omega) / sinOmega;
        const b = Math.sin(t * omega) / sinOmega;
        x = a * x1 + b * x2;
        y = a * y1 + b * y2;
        z = a * z1 + b * z2;
      }
      const len = Math.hypot(x, y, z) || 1;
      const lat = Math.asin(Math.max(-1, Math.min(1, z / len))) * RAD2DEG;
      const lon = Math.atan2(y, x) * RAD2DEG;
      out.push([lon, lat]);
    }
  }

  return out;
}

/**
 * Samples a [lon, lat] position at normalized phase t in [0, 1) along an interpolated polyline.
 */
export function samplePolylineAtT(
  points: Array<[number, number]>,
  t: number
): [number, number] | null {
  if (points.length === 0) return null;
  if (points.length === 1) return points[0];
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * (points.length - 1);
  const idx = Math.floor(scaled);
  const nextIdx = Math.min(points.length - 1, idx + 1);
  const frac = scaled - idx;
  const [lonA, latA] = points[idx];
  const [lonB, latB] = points[nextIdx];
  return [lonA + (lonB - lonA) * frac, latA + (latB - latA) * frac];
}

const SECTOR_KEYWORDS: Array<{ id: IndustrySectorId; label: string; patterns: string[] }> = [
  { id: 'healthcare', label: 'Healthcare & Life Sciences', patterns: ['health', 'medical', 'hospital', 'pharma', 'doctor', 'nurse'] },
  { id: 'tech', label: 'Technology, Fintech & Telecoms', patterns: ['tech', 'software', 'fintech', 'telecom', 'digital', 'startup', 'cloud'] },
  { id: 'manufacturing', label: 'Manufacturing & Industrialization', patterns: ['manufactur', 'factory', 'industrial', 'steel', 'textile'] },
  { id: 'finance', label: 'Finance, Banking & Insurance', patterns: ['finance', 'banking', 'bank', 'insurance', 'capital market'] },
  { id: 'agriculture', label: 'Agriculture & Agribusiness', patterns: ['agricult', 'farm', 'agribus', 'crop', 'livestock', 'food'] },
  { id: 'energy', label: 'Energy, Renewables & Grid', patterns: ['energy', 'renewable', 'solar', 'power', 'wind', 'grid', 'hydrogen'] },
  { id: 'mining', label: 'Mining & Critical Minerals', patterns: ['mining', 'mineral', 'lithium', 'cobalt', 'copper', 'gold', 'platinum', 'ore'] },
  { id: 'ev', label: 'Electric Vehicles & Clean Mobility', patterns: ['electric vehicle', 'ev ', ' ev', 'e-mobility', 'battery'] },
  { id: 'ice', label: 'Internal Combustion & Automotive', patterns: ['internal combustion', 'automotive', 'car ', 'vehicle', 'ice '] },
  { id: 'tourism', label: 'Tourism, Aviation & Hospitality', patterns: ['tourism', 'travel', 'hotel', 'hospitality', 'safari', 'airline'] },
  { id: 'education', label: 'Education, Universities & EdTech', patterns: ['education', 'university', 'school', 'edtech', 'literacy', 'student'] },
  { id: 'construction', label: 'Construction, Real Estate & Infrastructure', patterns: ['construction', 'real estate', 'infrastructure', 'housing', 'cement', 'bridge'] },
  { id: 'creative', label: 'Creative Economy, Media & Sports', patterns: ['creative', 'film', 'music', 'gaming', 'media', 'nollywood', 'entertainment'] },
  { id: 'aerospace', label: 'Aerospace, Space & Defense Tech', patterns: ['aerospace', 'space', 'satellite', 'defense', 'aviation manufacturing', 'drone'] },
  { id: 'services', label: 'Services, Trade & Logistics', patterns: ['services', 'logistics', 'port', 'shipping', 'trade', 'freight'] },
];

/**
 * Universal Command/Search Parser:
 * Understands compound queries such as:
 * - "South Africa Healthcare age distribution"
 * - "Kenya AI penetration"
 * - "Germany Human Interest"
 * - "Morocco EV"
 */
export function parseUniversalSearchQuery(
  rawQuery: string,
  countries: CountryMetadata[],
  regionFocus: RegionFocus,
  subregion: SubregionFilter
): UniversalSearchSuggestion[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const scoped = countries.filter((c) => matchesRegionFocus(c, regionFocus, subregion));

  // Match country mention anywhere inside the query (longest country name first for accuracy)
  const sortedByNameLen = [...scoped].sort((a, b) => b.name.length - a.name.length);
  const matchedCountry =
    sortedByNameLen.find(
      (c) =>
        q.includes(c.name.toLowerCase()) ||
        (c.capital && c.capital !== 'N/A' && q.includes(c.capital.toLowerCase())) ||
        q.split(/\s+/).includes(c.cca3.toLowerCase())
    ) ?? null;

  const padded = ` ${q} `;
  const matchedSector = SECTOR_KEYWORDS.find((s) =>
    s.patterns.some((p) => padded.includes(p))
  );
  const wantsAi = /\b(ai|artificial intelligence|llm|genai|penetration|readiness)\b/.test(q);
  const wantsTrends = /\b(trend|trending|sentiment|search|google trends|mood|pulse|opportunity|opportunities)\b/.test(q);
  const wantsHumanInterest = /\b(human|humanitarian|culture|heritage|climate|water|refugee|living standard|wellbeing|well-being|relief|social)\b/.test(q);
  const wantsSimulator = /\b(simulat|forecast|project|projection|scenario|future|10 year|20 year|10-year|20-year|2035|2040|2045)\b/.test(q);
  const wantsAgeOrWorkforce = /\b(age|worker|workforce|demographic|wage|salary|gender|education|employer)\b/.test(q);
  const wantsIndustryLeaderboard = /\b(industr|best performer|top performer|sales|export|leader|value chain|beneficiation)\b/.test(q);
  const wantsRadio = /\b(radio|fm|am|broadcast|station|stations|tuner|listen|audio|music)\b/.test(q);
  const wantsPlaces = /\b(map|maps|google map|street|places|landmark|landmarks|attraction|attractions|airport|airports|visit|park|parks|museum|museums|food|restaurant|restaurants)\b/.test(q);

  const suggestions: UniversalSearchSuggestion[] = [];

  if (matchedCountry) {
    if (wantsPlaces) {
      suggestions.push({
        id: `places-${matchedCountry.cca3}`,
        kind: 'places',
        title: `${matchedCountry.name} · Interactive Google Map & Places`,
        subtitle: `Explore live streets, landmarks & local spots around ${matchedCountry.capital}`,
        country: matchedCountry,
        targetTab: 'places',
        badgeText: 'Street Map',
      });
    }
    if (wantsRadio) {
      suggestions.push({
        id: `radio-${matchedCountry.cca3}`,
        kind: 'radio',
        title: `${matchedCountry.name} · Top 10 Live Radio Stations`,
        subtitle: 'Listen to live national broadcasts & switch stations in real time',
        country: matchedCountry,
        targetTab: 'radio',
        badgeText: 'Live Radio',
      });
    }
    if (matchedSector) {
      suggestions.push({
        id: `sector-${matchedCountry.cca3}-${matchedSector.id}`,
        kind: 'sector',
        title: `${matchedCountry.name} · ${matchedSector.label}`,
        subtitle: wantsAgeOrWorkforce
          ? 'Open Workforce Scale, Age Distribution & Demographics Drill-Down'
          : 'Open Deep Sector Workforce & Industry Intelligence',
        country: matchedCountry,
        targetTab: 'sectors',
        targetSector: matchedSector.id,
        badgeText: 'Sector Drill-Down',
      });
    }
    if (wantsHumanInterest) {
      suggestions.push({
        id: `human-${matchedCountry.cca3}`,
        kind: 'trends',
        title: `${matchedCountry.name} · Human Interest & Living Standards`,
        subtitle: 'Clean water, nutrition, climate resilience & live UN ReliefWeb dispatches',
        country: matchedCountry,
        targetTab: 'human-interest',
        badgeText: 'Human Interest',
      });
    }
    if (wantsAi) {
      suggestions.push({
        id: `ai-${matchedCountry.cca3}`,
        kind: 'ai',
        title: `${matchedCountry.name} · AI Usage & Penetration`,
        subtitle: 'Population & enterprise adoption, readiness index, category mix',
        country: matchedCountry,
        targetTab: 'ai-trends',
        badgeText: 'AI Intelligence',
      });
    }
    if (wantsSimulator) {
      suggestions.push({
        id: `sim-${matchedCountry.cca3}`,
        kind: 'simulator',
        title: `${matchedCountry.name} · 10–20 Year Trajectory Simulator`,
        subtitle: 'Simulate GDP, population & AI adoption scenarios with % or magnitude sliders',
        country: matchedCountry,
        targetTab: 'simulator',
        badgeText: 'Simulator',
      });
    }
    if (wantsTrends) {
      suggestions.push({
        id: `trends-${matchedCountry.cca3}`,
        kind: 'trends',
        title: `${matchedCountry.name} · Tech, AI & Business Opportunity Trends`,
        subtitle: 'Industry signals, startup activity & market sentiment over time',
        country: matchedCountry,
        targetTab: 'ai-trends',
        badgeText: 'Tech & Biz Trends',
      });
    }
  } else if (
    matchedSector ||
    wantsIndustryLeaderboard ||
    wantsAi ||
    wantsTrends ||
    wantsHumanInterest ||
    wantsSimulator ||
    wantsRadio
  ) {
    // No explicit country typed yet — offer Industry Deep-Dive Studio + top 3 relevant anchor nations
    const anchorIso3s =
      regionFocus === 'global'
        ? ['USA', 'ZAF', 'IND']
        : CONTINENT_BY_ID[regionFocus].anchorIso3s;
    const anchors = anchorIso3s
      .map((code) => countries.find((c) => c.cca3 === code))
      .filter((c): c is CountryMetadata => Boolean(c));
    const representativeCountry = anchors[0] ?? scoped[0] ?? countries[0];

    if ((matchedSector || wantsIndustryLeaderboard) && representativeCountry) {
      const secId = matchedSector?.id ?? 'manufacturing';
      const secTitle = matchedSector?.label ?? 'Manufacturing & Industrialization';
      suggestions.push({
        id: `industry-explorer-${secId}`,
        kind: 'industry-explorer',
        title: `${secTitle} · Best Performers & Deep Dive`,
        subtitle:
          'Compare top countries in sales, exports, output & industrialization + sub-sector value chains',
        country: representativeCountry,
        targetSector: secId,
        openIndustryExplorer: true,
        badgeText: 'Industry Leaders',
      });
    }

    for (const c of anchors) {
      if (wantsRadio) {
        suggestions.push({
          id: `radio-${c.cca3}`,
          kind: 'radio',
          title: `${c.name} · Top 10 Live Radio`,
          subtitle: 'Tune directly into the top live broadcasts from this country',
          country: c,
          targetTab: 'radio',
          badgeText: 'Live Radio',
        });
      } else if (wantsSimulator) {
        suggestions.push({
          id: `sim-${c.cca3}`,
          kind: 'simulator',
          title: `${c.name} · 10–20 Year Scenario Simulator`,
          subtitle: 'Model GDP, population, AI adoption & rank shifts over 5–20 years',
          country: c,
          targetTab: 'simulator',
          badgeText: 'Simulator',
        });
      } else if (matchedSector) {
        suggestions.push({
          id: `sector-${c.cca3}-${matchedSector.id}`,
          kind: 'sector',
          title: `${c.name} · ${matchedSector.label}`,
          subtitle: 'Jump to Sector Workforce & Age Distribution Drill-Down',
          country: c,
          targetTab: 'sectors',
          targetSector: matchedSector.id,
          badgeText: 'Sector',
        });
      } else if (wantsHumanInterest) {
        suggestions.push({
          id: `human-${c.cca3}`,
          kind: 'trends',
          title: `${c.name} · Human Interest & Well-Being`,
          subtitle: 'Inspect living standards, climate resilience & UN ReliefWeb stories',
          country: c,
          targetTab: 'human-interest',
          badgeText: 'Human Interest',
        });
      } else if (wantsAi) {
        suggestions.push({
          id: `ai-${c.cca3}`,
          kind: 'ai',
          title: `${c.name} · AI Penetration & Readiness`,
          subtitle: 'Inspect AI adoption rate, growth & category breakdown',
          country: c,
          targetTab: 'ai-trends',
          badgeText: 'AI',
        });
      } else if (wantsTrends) {
        suggestions.push({
          id: `trends-${c.cca3}`,
          kind: 'trends',
          title: `${c.name} · Tech, AI & Business Trends`,
          subtitle: 'Inspect tech, industry & business opportunity trends + sentiment',
          country: c,
          targetTab: 'ai-trends',
          badgeText: 'Trends',
        });
      }
    }
  }

  return suggestions.slice(0, 5);
}

const VALID_TABS = new Set<DrawerTab>([
  'overview',
  'places',
  'radio',
  'ai-trends',
  'sectors',
  'simulator',
  'human-interest',
  'demographics',
  'macro',
  'labor',
  'dossier',
]);
const VALID_SECTORS = new Set<IndustrySectorId>([
  'all',
  'tech',
  'healthcare',
  'manufacturing',
  'finance',
  'agriculture',
  'energy',
  'mining',
  'ev',
  'ice',
  'tourism',
  'education',
  'construction',
  'creative',
  'aerospace',
  'services',
]);
const VALID_HORIZONS = new Set<TimeHorizon>(['24h', '7d', '30d', '1y', '5y']);
const VALID_METRICS = new Set<ChoroplethMetricKey>([
  'gdp',
  'population',
  'gdpPerCapita',
  'gdpGrowth',
  'inflation',
  'unemployment',
  'youthShare',
  'aiReadiness',
  'internetUsers',
  'renewableEnergy',
  'lifeExpectancy',
  'urbanPopulation',
]);

/**
 * Serializes active exploration context into a clean, shareable query string.
 */
export function buildDeepLinkSearchParams(state: DeepLinkState): string {
  const params = new URLSearchParams();
  if (state.country && /^[A-Z]{3}$/.test(state.country.toUpperCase())) {
    params.set('country', state.country.toUpperCase());
  }
  if (state.tab && VALID_TABS.has(state.tab) && state.tab !== 'overview') {
    params.set('tab', state.tab);
  }
  if (state.sector && VALID_SECTORS.has(state.sector) && state.sector !== 'all') {
    params.set('sector', state.sector);
  }
  if (state.subSector && /^[a-z0-9-]{2,48}$/.test(state.subSector)) {
    params.set('subsector', state.subSector);
  }
  if (state.horizon && VALID_HORIZONS.has(state.horizon) && state.horizon !== '30d') {
    params.set('horizon', state.horizon);
  }
  if (state.metric && VALID_METRICS.has(state.metric) && state.metric !== 'gdp') {
    params.set('metric', state.metric);
  }
  if (state.mapType && isMapTypeId(state.mapType) && state.mapType !== 'choropleth') {
    params.set('mapType', state.mapType);
  }
  if (state.region && state.region !== 'global') {
    params.set('region', state.region);
  }
  if (state.projection === '2d' || state.projection === '3d') {
    params.set('projection', state.projection);
  }
  if (state.theme === 'light') params.set('theme', 'light');
  else if (state.theme === 'photoreal') params.set('theme', 'satellite');
  else if (state.theme === 'dark') params.set('theme', 'dark');
  if (state.shipping) {
    params.set('shipping', '1');
  }
  if (state.air === true) {
    params.set('air', '1');
  } else if (state.air === false) {
    params.set('air', '0');
  }
  if (state.corridor && /^[a-z0-9-]{3,48}$/.test(state.corridor)) {
    params.set('corridor', state.corridor);
  }
  if (state.rail) {
    params.set('rail', '1');
  }
  if (state.cables) {
    params.set('cables', '1');
  }
  if (state.subregion && state.subregion !== 'All' && state.subregion.length <= 48) {
    params.set('sub', state.subregion);
  }
  if (typeof state.zoom2d === 'number' && Number.isFinite(state.zoom2d) && Math.abs(state.zoom2d - 1) > 0.02) {
    params.set('z', state.zoom2d.toFixed(2));
  }
  if (typeof state.panX === 'number' && Number.isFinite(state.panX) && Math.abs(state.panX) > 0.01) {
    params.set('px', state.panX.toFixed(3));
  }
  if (typeof state.panY === 'number' && Number.isFinite(state.panY) && Math.abs(state.panY) > 0.01) {
    params.set('py', state.panY.toFixed(3));
  }
  if (typeof state.rotLambda === 'number' && Number.isFinite(state.rotLambda)) {
    params.set('rx', state.rotLambda.toFixed(1));
  }
  if (typeof state.rotPhi === 'number' && Number.isFinite(state.rotPhi)) {
    params.set('ry', state.rotPhi.toFixed(1));
  }
  if (typeof state.zoom3d === 'number' && Number.isFinite(state.zoom3d) && Math.abs(state.zoom3d - 1) > 0.02) {
    params.set('z3', state.zoom3d.toFixed(2));
  }
  if (state.compare && state.compare.length > 0) {
    const codes = state.compare
      .map((code) => code.toUpperCase())
      .filter((code) => /^[A-Z]{3}$/.test(code))
      .slice(0, 3);
    if (codes.length > 0) params.set('cmp', codes.join(','));
  }
  if (state.panel) params.set('panel', state.panel);
  if (state.drawerClosed) params.set('drawer', '0');
  if (typeof state.simYear === 'number' && Number.isFinite(state.simYear)) {
    params.set('yr', String(Math.round(state.simYear)));
  }
  if (state.kid) {
    params.set('kid', '1');
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Safely parses shareable deep-link query params with strict allowlist validation.
 */
export function parseDeepLinkSearchParams(search: string): DeepLinkState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const out: DeepLinkState = {};

  const rawCountry = params.get('country')?.trim().toUpperCase();
  if (rawCountry && /^[A-Z]{3}$/.test(rawCountry)) {
    out.country = rawCountry;
  }

  const rawTab = params.get('tab') as DrawerTab | null;
  if (rawTab && VALID_TABS.has(rawTab)) {
    out.tab = rawTab;
  }

  const rawSector = params.get('sector') as IndustrySectorId | null;
  if (rawSector && VALID_SECTORS.has(rawSector)) {
    out.sector = rawSector;
  }

  const rawSubSector = params.get('subsector')?.trim().toLowerCase();
  if (rawSubSector && /^[a-z0-9-]{2,48}$/.test(rawSubSector)) {
    out.subSector = rawSubSector;
  }

  const rawHorizon = params.get('horizon') as TimeHorizon | null;
  if (rawHorizon && VALID_HORIZONS.has(rawHorizon)) {
    out.horizon = rawHorizon;
  }

  const rawMetric = params.get('metric') as ChoroplethMetricKey | null;
  if (rawMetric && VALID_METRICS.has(rawMetric)) {
    out.metric = rawMetric;
  }

  const rawMapType = params.get('mapType')?.trim().toLowerCase();
  if (isMapTypeId(rawMapType)) {
    out.mapType = rawMapType;
  }

  const rawRegion = params.get('region');
  if (rawRegion && (rawRegion === 'global' || isContinentId(rawRegion))) {
    out.region = rawRegion;
  }

  const rawProj = params.get('projection');
  if (rawProj === '2d' || rawProj === '3d') {
    out.projection = rawProj as ProjectionMode;
  }

  const rawTheme = params.get('theme')?.trim().toLowerCase();
  if (rawTheme === 'dark' || rawTheme === 'light') out.theme = rawTheme;
  else if (rawTheme === 'satellite' || rawTheme === 'photoreal') out.theme = 'photoreal';

  if (params.get('shipping') === '1') out.shipping = true;
  if (params.get('air') === '1') out.air = true;
  else if (params.get('air') === '0') out.air = false;
  if (params.get('rail') === '1') out.rail = true;
  if (params.get('cables') === '1') out.cables = true;
  const rawCorridor = params.get('corridor')?.trim().toLowerCase();
  if (rawCorridor && /^[a-z0-9-]{3,48}$/.test(rawCorridor)) {
    out.corridor = rawCorridor;
  }

  const sub = params.get('sub')?.trim();
  if (sub && sub.length <= 48 && sub !== 'All') out.subregion = sub;

  const num = (key: string, min: number, max: number) => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === '') return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value)) return undefined;
    return Math.max(min, Math.min(max, value));
  };
  const zoom2d = num('z', 0.28, 7);
  if (zoom2d !== undefined) out.zoom2d = zoom2d;
  const panX = num('px', -2, 2);
  if (panX !== undefined) out.panX = panX;
  const panY = num('py', -2, 2);
  if (panY !== undefined) out.panY = panY;
  const rotLambda = num('rx', -180, 180);
  if (rotLambda !== undefined) out.rotLambda = rotLambda;
  const rotPhi = num('ry', -72, 72);
  if (rotPhi !== undefined) out.rotPhi = rotPhi;
  const zoom3d = num('z3', 0.65, 4.5);
  if (zoom3d !== undefined) out.zoom3d = zoom3d;

  const compare = params
    .get('cmp')
    ?.split(',')
    .map((code) => code.trim().toUpperCase())
    .filter((code) => /^[A-Z]{3}$/.test(code))
    .slice(0, 3);
  if (compare && compare.length > 0) out.compare = compare;

  const panel = params.get('panel');
  if (
    panel === 'compare' ||
    panel === 'sources' ||
    panel === 'weather' ||
    panel === 'tv' ||
    panel === 'radio' ||
    panel === 'industries' ||
    panel === 'desk' ||
    panel === 'planet-lab'
  ) {
    out.panel = panel;
  }
  if (params.get('drawer') === '0') out.drawerClosed = true;
  const rawYear = Number(params.get('yr'));
  if (rawYear === 10 || rawYear === 20 || (rawYear >= 2024 && rawYear <= 2100)) {
    out.simYear = rawYear;
  }
  const rawKid = params.get('kid')?.trim().toLowerCase();
  if (rawKid === '1' || rawKid === 'true') out.kid = true;
  else if (rawKid === '0' || rawKid === 'false') out.kid = false;
  if (params.get('intro') === '1') out.intro = true;

  return out;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports a deep sector workforce profile as a clean RFC-4180 CSV spreadsheet.
 */
export function buildSectorWorkforceCsv(profile: SectorWorkforceProfile): string {
  const lines: string[] = [
    ['Section', 'Metric', 'Value', 'Notes'].join(','),
    ['Overview', 'Country', profile.countryName, profile.iso3].map(escapeCsvCell).join(','),
    ['Overview', 'Sector', profile.sectorLabel, profile.sectorId].map(escapeCsvCell).join(','),
    ['Workforce Scale', 'Total Workers', profile.workforceScale.totalWorkersDisplay, profile.workforceScale.takeaway].map(escapeCsvCell).join(','),
    ['Workforce Scale', 'Share of Labor Force (%)', profile.workforceScale.pctOfLaborForce ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Workforce Scale', 'YoY Employment Growth (%)', profile.workforceScale.yoyEmploymentGrowthPct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Age Distribution', 'Median Worker Age', profile.ageDistribution.medianAge ?? 'N/A', profile.ageDistribution.takeaway].map(escapeCsvCell).join(','),
  ];

  for (const b of profile.ageDistribution.brackets) {
    lines.push(
      ['Age Bracket', b.bracket, `${b.sharePct}%`, b.estimatedWorkers ? `${b.estimatedWorkers.toLocaleString('en-US')} est. workers` : '']
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push(
    ['Demographics', 'Female Share (%)', profile.demographics.femalePct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Demographics', 'Male Share (%)', profile.demographics.malePct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Demographics', 'Urban Share (%)', profile.demographics.urbanPct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Demographics', 'Median Annual Wage (USD)', profile.demographics.medianAnnualWageUsd, profile.demographics.regionalHubs.join('; ')].map(escapeCsvCell).join(',')
  );

  for (const ed of profile.demographics.education) {
    lines.push(['Education', ed.level, `${ed.sharePct}%`, ''].map(escapeCsvCell).join(','));
  }

  lines.push(
    ['Public Intelligence', 'GDP Contribution (%)', profile.publicSectorIntelligence.gdpContributionPct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Public Intelligence', 'AI Adoption Score (0-100)', profile.publicSectorIntelligence.aiAdoptionScore ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Public Intelligence', 'Automation Exposure (0-100)', profile.publicSectorIntelligence.automationExposureScore ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Public Intelligence', 'Unionization Rate (%)', profile.publicSectorIntelligence.unionizationRatePct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Public Intelligence', 'Remote Work Rate (%)', profile.publicSectorIntelligence.remoteWorkRatePct ?? 'N/A', ''].map(escapeCsvCell).join(','),
    ['Public Intelligence', 'Major Employers', profile.publicSectorIntelligence.majorEmployers.join('; '), profile.publicSectorIntelligence.openLaborDemand].map(escapeCsvCell).join(',')
  );

  for (const p of profile.provenance) {
    lines.push(['Provenance', p.agency, p.dataset, p.year].map(escapeCsvCell).join(','));
  }

  return lines.join('\n');
}

export interface RegionalAiCardSummary {
  regionName: string;
  avgReadiness: number;
  avgPopulationAdoption: number;
  avgEnterpriseAdoption: number;
  countryCount: number;
  leaderName: string;
  leaderScore: number;
}

/**
 * Computes regional AI penetration & readiness comparison cards from authoritative baselines.
 */
export function computeRegionalAiCards(
  countries: CountryMetadata[],
  baselines: Record<string, AiReadinessBaseline>,
  regionFocus: RegionFocus
): RegionalAiCardSummary[] {
  const buckets = new Map<
    string,
    { sumReady: number; sumPop: number; sumEnt: number; count: number; leaderName: string; leaderScore: number }
  >();

  for (const c of countries) {
    if (!matchesRegionFocus(c, regionFocus, 'All')) continue;
    const base = baselines[c.cca3];
    if (!base) continue;

    const groupKey =
      regionFocus === 'africa'
        ? c.africaSubregion ?? 'Other Africa'
        : regionFocus === 'global'
          ? c.region || 'Other'
          : c.subregion || c.region || 'Other';

    const entry = buckets.get(groupKey) ?? {
      sumReady: 0,
      sumPop: 0,
      sumEnt: 0,
      count: 0,
      leaderName: c.name,
      leaderScore: -1,
    };

    entry.sumReady += base.readinessIndex;
    entry.sumPop += base.populationAdoptionPct;
    entry.sumEnt += base.enterpriseAdoptionPct;
    entry.count += 1;
    if (base.readinessIndex > entry.leaderScore) {
      entry.leaderScore = base.readinessIndex;
      entry.leaderName = c.name;
    }
    buckets.set(groupKey, entry);
  }

  return Array.from(buckets.entries())
    .map(([regionName, b]) => ({
      regionName,
      avgReadiness: Number((b.sumReady / b.count).toFixed(1)),
      avgPopulationAdoption: Number((b.sumPop / b.count).toFixed(1)),
      avgEnterpriseAdoption: Number((b.sumEnt / b.count).toFixed(1)),
      countryCount: b.count,
      leaderName: b.leaderName,
      leaderScore: b.leaderScore,
    }))
    .sort((a, b) => b.avgReadiness - a.avgReadiness);
}
