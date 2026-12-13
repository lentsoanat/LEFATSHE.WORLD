import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  ArrowRight,
  Atom,
  BarChart3,
  BookOpen,
  Clock,
  CloudLightning,
  Compass,
  ExternalLink,
  GitCompareArrows,
  Globe2,
  Layers,
  Map as MapIcon,
  Moon,
  Newspaper,
  Radio,
  RefreshCw,
  Satellite,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  AnimatedFormattedMetric,
  AnimatedMetricValue,
} from '../components/AnimatedMetricValue';
import { BuiltByCredit } from '../components/BuiltByCredit';
import type { VisualTheme } from '../types/atlas';
import { fetchCountriesMetadata } from '../services/dataService';
import {
  navigateClientRoute,
  prefetchAtlasBundle,
  shouldOpenAtlas,
} from '../utils/atlasRoute';
import { saveKidModePreference } from '../utils/kidMode';
import {
  BASE_LANDING_COUNTRY_CATALOG,
  getKeywordAssistance,
  mergeCountriesIntoSearchCatalog,
  searchLandingCountries,
  splitHighlightSegments,
  type LandingCountryEntry,
} from '../utils/landingCountrySearch';
import { LandingAtlasBackdrop } from './LandingAtlasBackdrop';

const THEME_STORAGE_KEY = 'terrapulse_visual_theme_v1';

const APPEARANCE: Array<{
  id: VisualTheme;
  label: string;
  Icon: typeof Moon;
}> = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
  { id: 'photoreal', label: 'Satellite', Icon: Satellite },
];

const NAV_SECTIONS = [
  { id: 'what-is-an-atlas', label: 'Overview' },
  { id: 'features', label: 'Explore' },
  { id: 'live-pulse', label: 'Global Pulse' },
  { id: 'sources', label: 'Sources' },
] as const;

const FEATURED_PILL_COUNTRIES: ReadonlyArray<{
  iso3: string;
  label: string;
  lonLat: [number, number];
}> = [
  { iso3: 'ZAF', label: 'South Africa', lonLat: [24.0, -29.0] },
  { iso3: 'BWA', label: 'Botswana', lonLat: [24.0, -22.0] },
  { iso3: 'KEN', label: 'Kenya', lonLat: [37.9, -0.02] },
  { iso3: 'NGA', label: 'Nigeria', lonLat: [8.68, 9.08] },
  { iso3: 'JPN', label: 'Japan', lonLat: [138.25, 36.2] },
  { iso3: 'BRA', label: 'Brazil', lonLat: [-51.93, -14.24] },
];

const WORLD_DESK_CITIES: ReadonlyArray<{
  city: string;
  tz: string;
  lonLat: [number, number];
}> = [
  { city: 'Johannesburg', tz: 'Africa/Johannesburg', lonLat: [28.04, -26.20] },
  { city: 'London', tz: 'Europe/London', lonLat: [-0.12, 51.51] },
  { city: 'New York', tz: 'America/New_York', lonLat: [-74.00, 40.71] },
  { city: 'Tokyo', tz: 'Asia/Tokyo', lonLat: [139.69, 35.69] },
];

const RADIO_QUICK_PICKS = [
  { iso3: 'KEN', label: 'Kenya' },
  { iso3: 'ZAF', label: 'South Africa' },
  { iso3: 'NGA', label: 'Nigeria' },
  { iso3: 'JPN', label: 'Japan' },
] as const;

function readStoredTheme(): VisualTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'photoreal') return saved;
  } catch {
    // Private mode can block storage.
  }
  return 'dark';
}

function themeParam(theme: VisualTheme): string {
  return theme === 'photoreal' ? 'satellite' : theme;
}

function atlasHref(theme: VisualTheme, extra?: string): string {
  const params = new URLSearchParams(extra ?? '');
  params.set('theme', themeParam(theme));
  const qs = params.toString();
  return qs ? `/atlas?${qs}` : '/atlas';
}

interface PulsePoint {
  year: number;
  value: number;
}

interface PulseHeadline {
  title: string;
  link: string | null;
  publishedAt: string | null;
  sourceName: string;
}

interface PublicPulse {
  population: PulsePoint | null;
  gdp: PulsePoint | null;
  headlines: PulseHeadline[];
  fetchedAt: string;
  sources: Array<{ title: string; uri: string }>;
}

interface BentoFeature {
  id: string;
  title: string;
  meta: string;
  description: string;
  query?: string;
  ctaLabel: string;
  spanClass: string;
  Icon: ComponentType<{ className?: string }>;
  accentDark: string;
  accentLight: string;
  highlights?: readonly string[];
}

const BENTO_FEATURES: BentoFeature[] = [
  {
    id: 'profiles',
    title: 'Complete Country Profiles',
    meta: '195+ Countries & Territories',
    description:
      'Tap any nation on the map to read its economy, population, jobs, inflation, health, capital weather, and encyclopedia history—with the source and latest published year beside every figure.',
    ctaLabel: 'Explore country profiles',
    spanClass: 'md:col-span-7',
    Icon: Compass,
    accentDark: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/25',
    accentLight: 'text-cyan-800 bg-cyan-500/12 border-cyan-600/25',
    highlights: ['GDP & Growth', 'Demographics & Jobs', 'Capital Weather', 'In-App History'],
  },
  {
    id: 'world-desk',
    title: 'Everyday World Desk',
    meta: 'World Clocks · Live ECB FX · Flights',
    description:
      'Pin your everyday countries to track live local times and shared working-hours overlap, convert currencies at live European Central Bank rates, and estimate nonstop flight times.',
    query: 'panel=desk',
    ctaLabel: 'Open World Desk',
    spanClass: 'md:col-span-5',
    Icon: Clock,
    accentDark: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25',
    accentLight: 'text-emerald-800 bg-emerald-500/12 border-emerald-600/25',
  },
  {
    id: 'radio',
    title: 'Live World Radio Stations',
    meta: 'Up to 20 Broadcasts / Country',
    description:
      'Tune in to live public radio stations broadcasting from any nation with instant genre filtering and a docked studio tuner that keeps playing as you explore the map.',
    query: 'country=KEN&tab=radio',
    ctaLabel: 'Listen to world radio',
    spanClass: 'md:col-span-5',
    Icon: Radio,
    accentDark: 'text-sky-300 bg-sky-500/15 border-sky-400/25',
    accentLight: 'text-sky-800 bg-sky-500/12 border-sky-600/25',
  },
  {
    id: 'globe-modes',
    title: '2D Atlas, 3D Globe & 27 Map Types',
    meta: '12 Live Data Layers · NASA Satellite',
    description:
      'Morph smoothly between a flat cartographic atlas, 27 specialized map styles, and an interactive 3D globe in Dark, Light, or Satellite view—engineered to stay light on mobile batteries and data.',
    query: 'projection=3d',
    ctaLabel: 'Launch the 3D globe',
    spanClass: 'md:col-span-7',
    Icon: Globe2,
    accentDark: 'text-teal-300 bg-teal-500/15 border-teal-400/25',
    accentLight: 'text-teal-800 bg-teal-500/12 border-teal-600/25',
    highlights: ['27 Cartographic Modes', '12 Choropleth Metrics', 'Offline-Ready Shell', 'Thermal Mobile Tuning'],
  },
  {
    id: 'compare',
    title: 'Compare Nations & 16 Industries',
    meta: '3-Nation Studio · Trade & Subsea Cables',
    description:
      'Put up to three countries side by side on identical scales, browse top global exporters across 16 industrial sectors, and inspect live shipping lanes, air corridors, and undersea cables.',
    query: 'panel=compare',
    ctaLabel: 'Open comparison studio',
    spanClass: 'md:col-span-6',
    Icon: GitCompareArrows,
    accentDark: 'text-amber-300 bg-amber-500/15 border-amber-400/25',
    accentLight: 'text-amber-800 bg-amber-500/12 border-amber-600/25',
  },
  {
    id: 'hazards',
    title: 'Live Weather Hazards & Regional TV',
    meta: 'Real-Time Global Watch',
    description:
      'Monitor active cyclones, floods, wildfires, ocean swells, and earthquakes from NASA EONET, GDACS, and USGS, alongside regional news broadcasts in a movable mini-player.',
    query: 'panel=weather',
    ctaLabel: 'Open live hazard watch',
    spanClass: 'md:col-span-6',
    Icon: CloudLightning,
    accentDark: 'text-rose-300 bg-rose-500/15 border-rose-400/25',
    accentLight: 'text-rose-800 bg-rose-500/12 border-rose-600/25',
  },
];

const ATLAS_PILLARS = [
  {
    index: '01',
    title: 'Maps paired with verified statistics',
    body: 'Instead of static borders in a printed book, every country carries live economic, demographic, health, and climate numbers pulled from open international agencies.',
  },
  {
    index: '02',
    title: 'Layered views you control',
    body: 'Switch between 12 color-coded map layers, filter by any continent or subregion, tune in to live local radio, or toggle shipping lanes and storm alerts.',
  },
  {
    index: '03',
    title: 'Built for instant comparison',
    body: 'Move from a planetary overview straight into a single nation, compare three economies side by side, or share your exact camera viewpoint with one link.',
  },
];

const SOURCES = [
  {
    name: 'World Bank, IMF & ILO',
    role: 'Economy, population & jobs',
    cadence: 'Official annual national indicators, always labeled with the latest published year.',
  },
  {
    name: 'WHO & United Nations (SDG)',
    role: 'Health, water, energy & society',
    cadence: 'Verified health coverage, life expectancy, electricity access, and social indicators.',
  },
  {
    name: 'NASA EONET, GDACS & USGS',
    role: 'Storms, wildfires & earthquakes',
    cadence: 'Open global hazard alerts refreshed continuously from scientific agencies.',
  },
  {
    name: 'Open-Meteo & ECB Rates',
    role: 'Capital weather & currencies',
    cadence: 'Live weather conditions in national capitals and daily reference exchange rates.',
  },
  {
    name: 'Radio Browser, News & TV',
    role: 'Live world radio & headlines',
    cadence: 'Public live audio broadcasts per country alongside current global news feeds.',
  },
  {
    name: 'Wikipedia & Oxford Insights',
    role: 'Historical context & AI readiness',
    cadence: 'In-app country background reading plus annual Government AI Readiness Index scores.',
  },
];

const PLANET_LAB_MODULES = [
  {
    index: '01',
    name: 'Inside Earth',
    detail: 'Cutaway crust, mantle & 5,500 °C core',
    stat: '6,371 km radius · 5,500 °C inner core',
    summary:
      'Peel back Earth’s crust, glowing convective mantle, liquid outer core, and solid iron-nickel inner core with interactive cutaway sliders and seismic depth readouts.',
  },
  {
    index: '02',
    name: 'Day & Seasons',
    detail: '23.4° axial tilt, equinoxes & photoperiod',
    stat: '23.44° obliquity · 365.24-day orbit',
    summary:
      'Watch Earth spin eastward in real time while shifting across the 12 months to see how axial tilt drives solstices, equinoxes, and polar daylight.',
  },
  {
    index: '03',
    name: 'Plate Tectonics',
    detail: '4 live fault regimes, volcanoes & uplift',
    stat: '4 fault types · up to 10 cm/yr drift',
    summary:
      'Push continental and oceanic plates together, pull mid-ocean ridges apart, or trigger transform slip to raise mountain chains and volcanic island arcs.',
  },
  {
    index: '04',
    name: 'Atmosphere',
    detail: 'Sea level to ISS 408 km & auroras',
    stat: '5 layers · 0 km to 408 km ISS orbit',
    summary:
      'Climb continuously from weather clouds in the troposphere through the ozone shield, mesosphere meteors, and auroral thermosphere up to low Earth orbit.',
  },
  {
    index: '05',
    name: 'Oceans & Continents',
    detail: '5 ocean basins, trenches & 7 continents',
    stat: '71% ocean surface · 10,984 m trench',
    summary:
      'Inspect bathymetric ocean basins, continental shelves, and major abyssal trenches alongside all seven continents on an interactive planetary sphere.',
  },
  {
    index: '06',
    name: 'World Weather',
    detail: 'Global wind cells, storms & climate zones',
    stat: '3 circulation cells · Hadley to Polar',
    summary:
      'Explore trade winds, jet streams, Coriolis deflection, and climate belts shaping rainfall, deserts, and storm tracks across both hemispheres.',
  },
  {
    index: '07',
    name: 'Distance & Time',
    detail: 'Great-circle routes & live time zones',
    stat: '24 time meridians · 40,075 km equator',
    summary:
      'Trace curved great-circle flight paths between cities and see how Earth’s 15°-per-hour rotation creates synchronized global time zones.',
  },
] as const;

const QUICK_HIGHLIGHTS = [
  { value: '195+', label: 'Countries & territories' },
  { value: '7 Sims', label: '3D Planet Lab modules' },
  { value: '27 Styles', label: '2D & 3D map views' },
  { value: 'Live Radio', label: 'Worldwide public stations' },
] as const;

function formatCount(value: number, money = false): string {
  const prefix = money ? '$' : '';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${prefix}${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${prefix}${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${prefix}${(value / 1e6).toFixed(1)}M`;
  return `${prefix}${value.toLocaleString('en-US')}`;
}

function formatFriendlyDate(raw: string | null): string | null {
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return null;
  const diffMin = Math.max(1, Math.round((Date.now() - parsed) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.round(diffHr / 24);
  if (diffDays <= 7) return `${diffDays}d ago`;
  return new Date(parsed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatCityClock(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(date);
  } catch {
    return '--:--';
  }
}

function isCityDaytime(date: Date, timeZone: string): boolean {
  try {
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone,
    }).format(date);
    const hr = Number.parseInt(hourStr, 10);
    return Number.isFinite(hr) ? hr >= 7 && hr < 19 : true;
  } catch {
    return true;
  }
}

function formatCoordLabel(lonLat: [number, number]): string {
  const [lon, lat] = lonLat;
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(1)}°${latDir}, ${Math.abs(lon).toFixed(1)}°${lonDir}`;
}

function PlanetLabSchematic({
  moduleIndex,
  light,
}: {
  moduleIndex: number;
  light: boolean;
}) {
  const strokeMain = light ? '#0e7490' : '#67e8f9';
  const strokeSoft = light ? 'rgba(15,23,42,0.22)' : 'rgba(226,232,240,0.22)';
  const accentWarm = light ? '#d97706' : '#fbbf24';
  const accentCoral = light ? '#e11d48' : '#fb7185';
  const accentEmerald = light ? '#059669' : '#34d399';

  return (
    <svg
      viewBox="0 0 112 112"
      aria-hidden="true"
      className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-visible"
      fill="none"
    >
      {moduleIndex === 0 && (
        /* 01 Inside Earth: concentric cutaway core layers */
        <g>
          <circle cx="56" cy="56" r="46" stroke={strokeMain} strokeWidth="1.5" strokeOpacity="0.85" />
          <path d="M56 10 A46 46 0 1 0 102 56 L56 56 Z" fill={strokeMain} fillOpacity="0.12" />
          <circle cx="56" cy="56" r="35" stroke={accentWarm} strokeWidth="1.25" strokeDasharray="3 2" />
          <path d="M56 21 A35 35 0 0 1 91 56 L56 56 Z" fill={accentWarm} fillOpacity="0.18" />
          <circle cx="56" cy="56" r="22" fill={accentCoral} fillOpacity="0.24" stroke={accentCoral} strokeWidth="1.2" />
          <circle cx="56" cy="56" r="10" fill={accentWarm} fillOpacity="0.78" />
          <line x1="56" y1="56" x2="98" y2="30" stroke={strokeSoft} strokeWidth="1" />
        </g>
      )}
      {moduleIndex === 1 && (
        /* 02 Day & Seasons: 23.4° axial tilt & solar orbit */
        <g>
          <ellipse cx="56" cy="56" rx="48" ry="18" stroke={strokeSoft} strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="20" cy="56" r="9" fill={accentWarm} fillOpacity="0.85" />
          <g transform="translate(72, 56) rotate(23.4)">
            <line x1="0" y1="-34" x2="0" y2="34" stroke={strokeMain} strokeWidth="1.4" strokeDasharray="2 2" />
            <circle cx="0" cy="0" r="20" fill={strokeMain} fillOpacity="0.16" stroke={strokeMain} strokeWidth="1.5" />
            <ellipse cx="0" cy="0" rx="20" ry="6" stroke={strokeMain} strokeWidth="1" strokeOpacity="0.6" />
          </g>
          <line x1="33" y1="56" x2="48" y2="56" stroke={accentWarm} strokeWidth="1.3" strokeLinecap="round" />
        </g>
      )}
      {moduleIndex === 2 && (
        /* 03 Plate Tectonics: colliding plates & mantle plume */
        <g>
          <path d="M10 64 L48 64 L56 84 L10 84 Z" fill={strokeMain} fillOpacity="0.16" stroke={strokeMain} strokeWidth="1.4" />
          <path d="M58 58 L72 42 L84 54 L102 54 L102 84 L62 84 Z" fill={accentEmerald} fillOpacity="0.16" stroke={accentEmerald} strokeWidth="1.4" />
          <path d="M18 52 L40 52 M35 48 L41 52 L35 56" stroke={accentWarm} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M94 42 L72 42 M77 38 L71 42 L77 46" stroke={accentCoral} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M56 96 C 56 82, 52 72, 56 58" stroke={accentCoral} strokeWidth="1.6" strokeDasharray="2 2" />
        </g>
      )}
      {moduleIndex === 3 && (
        /* 04 Atmosphere: 5 concentric altitude arcs + ISS orbit */
        <g>
          <path d="M14 96 A58 58 0 0 1 98 96" fill={strokeMain} fillOpacity="0.18" stroke={strokeMain} strokeWidth="1.6" />
          <path d="M10 80 A68 68 0 0 1 102 80" stroke={strokeMain} strokeWidth="1.2" strokeOpacity="0.7" />
          <path d="M8 62 A80 80 0 0 1 104 62" stroke={accentEmerald} strokeWidth="1.15" strokeOpacity="0.7" strokeDasharray="4 3" />
          <path d="M10 42 A92 92 0 0 1 102 42" stroke={accentWarm} strokeWidth="1.1" strokeOpacity="0.7" />
          <circle cx="76" cy="29" r="3.2" fill={accentWarm} />
          <line x1="68" y1="29" x2="84" y2="29" stroke={accentWarm} strokeWidth="1.4" />
        </g>
      )}
      {moduleIndex === 4 && (
        /* 05 Oceans & Continents: sphere with ocean basin & trench depth contour */
        <g>
          <circle cx="56" cy="56" r="44" fill={strokeMain} fillOpacity="0.12" stroke={strokeMain} strokeWidth="1.5" />
          <path d="M22 46 C 34 36, 46 42, 50 56 C 52 68, 42 82, 32 76 C 24 70, 18 56, 22 46 Z" fill={accentEmerald} fillOpacity="0.28" stroke={accentEmerald} strokeWidth="1.25" />
          <path d="M62 32 C 74 28, 86 38, 84 54 C 82 66, 70 74, 62 66 C 56 58, 56 38, 62 32 Z" fill={accentEmerald} fillOpacity="0.24" stroke={accentEmerald} strokeWidth="1.25" />
          <path d="M20 76 C 42 86, 72 86, 92 72" stroke={strokeMain} strokeWidth="1.2" strokeDasharray="3 2" />
        </g>
      )}
      {moduleIndex === 5 && (
        /* 06 World Weather: planetary jet streams & Hadley wind arrows */
        <g>
          <circle cx="56" cy="56" r="43" stroke={strokeSoft} strokeWidth="1.25" />
          <path d="M20 40 C 38 30, 74 30, 92 40" stroke={strokeMain} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M14 56 C 38 66, 74 46, 98 56" stroke={accentWarm} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M20 72 C 38 82, 74 82, 92 72" stroke={accentEmerald} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="72" cy="48" r="7" stroke={accentCoral} strokeWidth="1.3" strokeDasharray="2 2" />
          <circle cx="72" cy="48" r="2.2" fill={accentCoral} />
        </g>
      )}
      {moduleIndex === 6 && (
        /* 07 Distance & Time: meridian grid + great-circle flight arc */
        <g>
          <circle cx="56" cy="56" r="43" stroke={strokeSoft} strokeWidth="1.3" />
          <ellipse cx="56" cy="56" rx="22" ry="43" stroke={strokeSoft} strokeWidth="1" />
          <line x1="13" y1="56" x2="99" y2="56" stroke={strokeSoft} strokeWidth="1" />
          <path d="M28 70 Q 54 18, 86 42" stroke={strokeMain} strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="28" cy="70" r="3.5" fill={accentWarm} />
          <circle cx="86" cy="42" r="3.5" fill={accentEmerald} />
        </g>
      )}
    </svg>
  );
}

export default function LandingPage() {
  const [pulse, setPulse] = useState<PublicPulse | null>(null);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [theme, setTheme] = useState<VisualTheme>(readStoredTheme);
  const [activeSection, setActiveSection] = useState<string>('');
  const [launchingAtlas, setLaunchingAtlas] = useState<'light' | 'dark' | null>(null);
  const [countryQuery, setCountryQuery] = useState('');
  const [countryCatalog, setCountryCatalog] = useState<LandingCountryEntry[]>(
    BASE_LANDING_COUNTRY_CATALOG
  );
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [hoveredCountry, setHoveredCountry] = useState<{
    label: string;
    lonLat: [number, number];
  } | null>(null);
  const [selectedLabIdx, setSelectedLabIdx] = useState(0);
  const [clockNow, setClockNow] = useState(() => new Date());
  const launchTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollProgressBarRef = useRef<HTMLDivElement | null>(null);
  const catalogFetchStartedRef = useRef(false);
  const light = theme === 'light';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', !light);
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }, [theme, light]);

  useEffect(() => {
    document.documentElement.dataset.page = 'landing';
    return () => {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
      }
      delete document.documentElement.dataset.page;
    };
  }, []);

  // Refresh the World Desk live preview clocks once per 30s (zero bandwidth, negligible CPU)
  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Track scroll progress bar via compositor-only DOM ref (zero React re-renders per scroll frame) + active header section
  useEffect(() => {
    let frameId = 0;
    let cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    let sectionTops: Array<{ id: string; top: number }> = [];

    const measureLayout = () => {
      cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollYNow = window.scrollY || document.documentElement.scrollTop || 0;
      const nextTops: Array<{ id: string; top: number }> = [];
      for (const item of NAV_SECTIONS) {
        const el = document.getElementById(item.id);
        if (el) {
          nextTops.push({ id: item.id, top: el.getBoundingClientRect().top + scrollYNow });
        }
      }
      sectionTops = nextTops;
    };

    const syncScrollUi = () => {
      frameId = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const progress = Math.min(1, Math.max(0, y / cachedMaxScroll));
      if (scrollProgressBarRef.current) {
        scrollProgressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      let current = '';
      const thresholdY = y + 160;
      for (let i = 0; i < sectionTops.length; i++) {
        if (sectionTops[i].top <= thresholdY) {
          current = sectionTops[i].id;
        }
      }
      setActiveSection((prev) => (prev === current ? prev : current));
    };

    const onScroll = () => {
      if (!frameId) frameId = requestAnimationFrame(syncScrollUi);
    };
    const onResize = () => {
      measureLayout();
      syncScrollUi();
    };

    measureLayout();
    syncScrollUi();
    // Re-measure once after lazy sections / fonts settle
    const settleTimer = window.setTimeout(onResize, 650);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, []);

  // Compositor-only reveal observer for below-the-fold sections (zero dependencies)
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.landing-reveal'));
    if (nodes.length === 0) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((el) => el.setAttribute('data-visible', 'true'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight * 0.98) {
            entry.target.setAttribute('data-visible', 'true');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -3% 0px', threshold: 0.01 }
    );

    const viewportH = window.innerHeight || 800;
    nodes.forEach((el) => {
      if (el.getBoundingClientRect().top <= viewportH * 0.96) {
        el.setAttribute('data-visible', 'true');
      } else {
        observer.observe(el);
      }
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.title = 'LEFATSHE.WORLD — Interactive World Data Atlas';
    const previous = document.querySelector('meta[name="description"]')?.getAttribute('content');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        'Explore every country on Earth through live public data. Compare economies, demographics, industries, live world radio, trade routes, and weather hazards on an interactive 2D & 3D atlas.'
      );
    return () => {
      if (previous) {
        document.querySelector('meta[name="description"]')?.setAttribute('content', previous);
      }
    };
  }, []);

  const fetchPublicPulse = useCallback((signal?: AbortSignal) => {
    setPulseLoading(true);
    setPulseError(null);
    fetch('/api/public-pulse', { signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Pulse ${res.status}`);
        return (await res.json()) as PublicPulse;
      })
      .then((data) => {
        setPulse(data);
        setPulseLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPulseLoading(false);
        setPulseError('Live headlines are temporarily offline, but the full interactive atlas is ready.');
      });
  }, []);

  // Load lightweight public pulse only once the pulse section approaches the viewport (saves bandwidth on bounce)
  useEffect(() => {
    const controller = new AbortController();
    let started = false;
    const loadPulse = () => {
      if (started) return;
      started = true;
      fetchPublicPulse(controller.signal);
    };

    const pulseEl = document.getElementById('live-pulse');
    if (pulseEl && typeof IntersectionObserver !== 'undefined') {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            loadPulse();
            obs.disconnect();
          }
        },
        { rootMargin: '320px 0px' }
      );
      obs.observe(pulseEl);
      return () => {
        obs.disconnect();
        controller.abort();
      };
    }

    loadPulse();
    return () => controller.abort();
  }, [fetchPublicPulse]);

  const launchRoute = (href: string, mode: 'adult' | 'kid' | 'preserve' = 'adult') => {
    if (launchTimerRef.current !== null) return;
    if (mode === 'kid') {
      saveKidModePreference(true);
    } else if (mode === 'adult') {
      saveKidModePreference(false);
    }
    const parsed = new URL(href, window.location.origin);
    const goingToAtlas = shouldOpenAtlas(parsed.pathname, parsed.search);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (goingToAtlas && !prefersReduced) {
      prefetchAtlasBundle();
      const paramTheme = parsed.searchParams.get('theme');
      const targetLight =
        mode === 'kid' ||
        paramTheme === 'light' ||
        (paramTheme !== 'dark' &&
          paramTheme !== 'satellite' &&
          paramTheme !== 'photoreal' &&
          light);
      setLaunchingAtlas(targetLight ? 'light' : 'dark');
      launchTimerRef.current = window.setTimeout(() => {
        launchTimerRef.current = null;
        navigateClientRoute(href);
      }, 115);
      return;
    }
    navigateClientRoute(href);
  };

  const handleSpaClick =
    (href: string, mode: 'adult' | 'kid' | 'preserve' = 'adult') =>
    (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      launchRoute(href, mode);
    };

  const handleSectionAnchorClick =
    (sectionId: string) => (e: MouseEvent<HTMLAnchorElement>) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

  const ensureFullCountryCatalog = useCallback(() => {
    if (catalogFetchStartedRef.current) return;
    catalogFetchStartedRef.current = true;
    fetchCountriesMetadata('all')
      .then((remote) => {
        if (Array.isArray(remote) && remote.length > 0) {
          setCountryCatalog(mergeCountriesIntoSearchCatalog(remote));
        }
      })
      .catch(() => {
        // Keep instant-boot curated catalog available offline without blocking UX.
        catalogFetchStartedRef.current = false;
      });
  }, []);

  // Quietly expand the instant-boot index to all ~200+ countries shortly after landing paint
  useEffect(() => {
    const timer = window.setTimeout(() => {
      ensureFullCountryCatalog();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [ensureFullCountryCatalog]);

  // Global "/" shortcut focuses Instant Country Jump when not typing in another field
  useEffect(() => {
    const onGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const input = searchInputRef.current;
      if (!input) return;
      event.preventDefault();
      ensureFullCountryCatalog();
      prefetchAtlasBundle();
      input.focus({ preventScroll: false });
      input.select();
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [ensureFullCountryCatalog]);

  const matchedCountries = useMemo(
    () => searchLandingCountries(countryQuery, countryCatalog, 6),
    [countryQuery, countryCatalog]
  );

  const keywordAssistance = useMemo(
    () => getKeywordAssistance(countryQuery, countryCatalog, matchedCountries),
    [countryQuery, countryCatalog, matchedCountries]
  );

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [countryQuery, matchedCountries.length]);

  const activeGlobePreview = useMemo(() => {
    if (hoveredCountry) return hoveredCountry;
    const activeMatch = matchedCountries[activeMatchIdx] ?? matchedCountries[0];
    if (activeMatch) {
      return { label: activeMatch.entry.name, lonLat: activeMatch.entry.lonLat };
    }
    return null;
  }, [hoveredCountry, matchedCountries, activeMatchIdx]);

  const countryJumpHref = useCallback(
    (iso3: string) => atlasHref(theme, `country=${iso3.toUpperCase()}&intro=1`),
    [theme]
  );

  const handleQuickCountrySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const targetMatch = matchedCountries[activeMatchIdx] ?? matchedCountries[0];
    if (targetMatch) {
      launchRoute(countryJumpHref(targetMatch.entry.iso3));
    } else if (!countryQuery.trim()) {
      launchRoute(primaryHref);
    }
  };

  const applyKeywordSuggestion = (nextQuery: string) => {
    ensureFullCountryCatalog();
    prefetchAtlasBundle();
    setCountryQuery(nextQuery);
    setHoveredCountry(null);
    setActiveMatchIdx(0);
    searchInputRef.current?.focus();
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setCountryQuery('');
      setHoveredCountry(null);
      return;
    }
    if (
      e.key === 'Tab' &&
      keywordAssistance.inlineCompletion &&
      countryQuery.trim().length >= 2 &&
      keywordAssistance.inlineCompletion.toLowerCase() !== countryQuery.trim().toLowerCase()
    ) {
      e.preventDefault();
      setCountryQuery(keywordAssistance.inlineCompletion);
      return;
    }
    if (matchedCountries.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveMatchIdx((prev) => (prev + 1) % matchedCountries.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveMatchIdx((prev) => (prev - 1 + matchedCountries.length) % matchedCountries.length);
    }
  };

  const highlightedMatch = matchedCountries[activeMatchIdx] ?? matchedCountries[0] ?? null;
  const allMatchesFuzzy =
    matchedCountries.length > 0 && matchedCountries.every((item) => item.isFuzzy);
  const renderHighlighted = (text: string) =>
    splitHighlightSegments(text, countryQuery).map((seg, idx) =>
      seg.match ? (
        <span
          key={idx}
          className={
            light
              ? 'font-bold text-cyan-800 underline decoration-cyan-600/45 underline-offset-2'
              : 'font-bold text-cyan-300'
          }
        >
          {seg.text}
        </span>
      ) : (
        <span key={idx}>{seg.text}</span>
      )
    );

  const primaryHref = atlasHref(theme);
  const planetLabHref = atlasHref(theme, 'panel=planet-lab');
  const kidModeHref = '/atlas?kid=1&theme=light';
  const globeHref = atlasHref(theme, 'projection=3d');
  const deskHref = atlasHref(theme, 'panel=desk');
  const radioHref = atlasHref(theme, 'country=KEN&tab=radio');
  const activeLabModule = PLANET_LAB_MODULES[selectedLabIdx] ?? PLANET_LAB_MODULES[0];

  return (
    <div
      className={`relative min-h-[100dvh] transition-colors duration-300 ${
        light ? 'text-slate-900' : 'text-slate-100'
      }`}
    >
      {/* High-Fidelity Scroll-Driven 3D Orthographic Globe Backdrop */}
      <LandingAtlasBackdrop
        theme={theme}
        focusLonLat={activeGlobePreview?.lonLat ?? null}
      />

      {/* Seamless optical launch veil matching SolarSystemIntroCanvas containerBg */}
      <div
        aria-hidden="true"
        data-testid="landing-launch-veil"
        className={`pointer-events-none fixed inset-0 z-[95] transition-opacity duration-[115ms] ease-out ${
          launchingAtlas === 'light'
            ? 'bg-[#D4E6F8] opacity-100'
            : launchingAtlas === 'dark'
              ? 'bg-[#02050D] opacity-100'
              : 'opacity-0'
        }`}
      />

      {/* Clean 3-Zone Stationary Liquid Glass Header (Compact Sticky + Safe-Area Aware) */}
      <header
        data-testid="landing-header"
        className="sticky top-0 inset-x-0 z-40 liquid-glass-nav pt-[var(--safe-top)] pl-[var(--safe-left)] pr-[var(--safe-right)] transition-colors"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-8 sm:px-6 sm:py-3">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={handleSpaClick('/')}
            className={`inline-flex items-center gap-2 sm:gap-2.5 font-display text-sm sm:text-base font-bold tracking-wide whitespace-nowrap shrink-0 ${
              light ? 'text-slate-950' : 'text-white'
            }`}
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                light
                  ? 'border-cyan-600/30 bg-cyan-500/15 text-cyan-700'
                  : 'border-cyan-400/35 bg-cyan-400/15 text-cyan-300'
              }`}
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              LEFATSHE<span className={light ? 'text-cyan-700' : 'text-cyan-300'}>.WORLD</span>
            </span>
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav aria-label="Page sections" className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {NAV_SECTIONS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={handleSectionAnchorClick(item.id)}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 ${
                    isActive
                      ? light
                        ? 'text-cyan-900 font-semibold'
                        : 'text-white font-semibold'
                      : light
                        ? 'text-slate-600 hover:text-slate-950'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full transition-transform duration-200 origin-left ${
                      light ? 'bg-cyan-600' : 'bg-cyan-300'
                    } ${isActive ? 'scale-x-100' : 'scale-x-0'}`}
                  />
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <a
            href={primaryHref}
            onClick={handleSpaClick(primaryHref)}
            onPointerEnter={prefetchAtlasBundle}
            onFocus={prefetchAtlasBundle}
            onTouchStart={prefetchAtlasBundle}
            data-testid="landing-header-open-atlas"
            className="glass-interactive group inline-flex min-h-[40px] items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-4 sm:px-5 py-2 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_8px_24px_-6px_rgba(34,211,238,0.52)] ring-1 ring-white/50 hover:-translate-y-0.5 hover:from-cyan-200 hover:to-sky-300 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 whitespace-nowrap shrink-0"
          >
            <span>Open the Atlas</span>
            <ArrowRight
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        </div>

        {/* Smooth Compositor-Only Scroll Progress Hairline */}
        <div aria-hidden="true" className="h-[2px] w-full overflow-hidden bg-transparent">
          <div
            ref={scrollProgressBarRef}
            className="h-full w-full origin-left bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 will-change-transform"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </header>

      <main className="relative z-10 overflow-x-clip">
        {/* Hero Section over Fixed Rotating 3D Globe */}
        <section className="relative">
          <div className="mx-auto grid min-h-[calc(100svh-4.25rem)] w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-[1.14fr_0.86fr] lg:gap-12">
            {/* Left Column: Clear Global Value Proposition & Primary CTA */}
            <div>
              <p
                className={`inline-flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold tracking-wide ${
                  light ? 'text-cyan-800' : 'text-cyan-300'
                }`}
              >
                <span>World Data Atlas</span>
                <span aria-hidden="true" className="opacity-45">·</span>
                <span>Planet Lab 3D</span>
                <span aria-hidden="true" className="opacity-45">·</span>
                <span>195+ Countries</span>
              </p>

              <h1
                className={`mt-4 font-display text-[clamp(2.35rem,4.5vw,3.9rem)] font-bold leading-[1.03] tracking-[-0.03em] text-balance ${
                  light ? 'text-slate-950' : 'text-white'
                }`}
              >
                Explore the entire world through{' '}
                <span
                  className={
                    light
                      ? 'bg-gradient-to-r from-cyan-700 via-sky-600 to-teal-600 bg-clip-text text-transparent'
                      : 'bg-gradient-to-r from-cyan-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent'
                  }
                >
                  clear, live data.
                </span>
              </h1>

              <p
                className={`mt-5 max-w-xl text-base sm:text-[17px] leading-relaxed ${
                  light ? 'text-slate-800' : 'text-slate-200/95'
                }`}
              >
                Inspect every country&rsquo;s economy, world clocks, live ECB exchange rates, live
                world radio, active weather hazards, and 3D Earth science simulations—on one fast,
                low-bandwidth 2D map and 3D globe.
              </p>

              {/* Primary CTA + Secondary Planet Lab Launch */}
              <div className="mt-8 flex flex-col items-stretch gap-3.5 sm:flex-row sm:items-center">
                <a
                  href={primaryHref}
                  onClick={handleSpaClick(primaryHref)}
                  onPointerEnter={prefetchAtlasBundle}
                  onFocus={prefetchAtlasBundle}
                  onTouchStart={prefetchAtlasBundle}
                  data-testid="landing-open-atlas-cta"
                  className="glass-interactive group relative isolate overflow-hidden inline-flex min-h-[60px] w-full sm:w-auto items-center justify-center gap-3.5 rounded-2xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-9 py-4 sm:px-11 sm:py-4.5 font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 shadow-[0_20px_48px_-10px_rgba(34,211,238,0.62)] ring-1 ring-white/50 hover:-translate-y-0.5 hover:from-cyan-200 hover:via-cyan-300 hover:to-sky-300 hover:shadow-[0_24px_56px_-8px_rgba(56,189,248,0.78)] active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 whitespace-nowrap"
                >
                  <Globe2 className="relative z-10 h-5.5 w-5.5 shrink-0" aria-hidden="true" />
                  <span className="relative z-10">Open the Atlas</span>
                  <ArrowRight
                    className="relative z-10 h-5.5 w-5.5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </a>

                <a
                  href={planetLabHref}
                  onClick={handleSpaClick(planetLabHref)}
                  onPointerEnter={prefetchAtlasBundle}
                  onFocus={prefetchAtlasBundle}
                  onTouchStart={prefetchAtlasBundle}
                  data-testid="landing-planet-lab-cta"
                  className={`liquid-glass-card glass-interactive group inline-flex min-h-[58px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl px-6 py-3.5 text-sm sm:text-base font-semibold whitespace-nowrap ${
                    light
                      ? 'text-slate-900 hover:border-cyan-600/50 hover:text-cyan-950'
                      : 'text-slate-100 hover:border-cyan-300/50 hover:text-white'
                  }`}
                >
                  <Atom className="h-4.5 w-4.5 shrink-0 text-cyan-500 dark:text-cyan-300" aria-hidden="true" />
                  <span>Explore Planet Lab</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 opacity-70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </a>
              </div>

              <div
                className={`mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-[13px] font-medium ${
                  light ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                <span>Free &amp; instant — no sign-up</span>
                <span aria-hidden="true">·</span>
                <span>Every figure cites its source &amp; year</span>
                <span aria-hidden="true">·</span>
                <a
                  href="#what-is-an-atlas"
                  onClick={handleSectionAnchorClick('what-is-an-atlas')}
                  className={`inline-flex items-center gap-1 underline decoration-dotted underline-offset-4 transition-colors ${
                    light ? 'text-cyan-800 hover:text-cyan-950' : 'text-cyan-300 hover:text-cyan-200'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>What is an atlas?</span>
                </a>
              </div>

              {/* Interactive Map Style Switcher + Direct Kid Mode Launcher */}
              <div className="mt-7">
                <p
                  className={`mb-2 text-xs font-semibold tracking-wide ${
                    light ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Preview the 3D globe style or launch Kid Mode
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div
                    role="radiogroup"
                    aria-label="Map appearance"
                    data-testid="landing-appearance"
                    className="liquid-glass inline-flex flex-wrap rounded-xl p-1"
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                      event.preventDefault();
                      const index = APPEARANCE.findIndex((item) => item.id === theme);
                      const step = event.key === 'ArrowRight' ? 1 : -1;
                      const next = APPEARANCE[(index + step + APPEARANCE.length) % APPEARANCE.length];
                      setTheme(next.id);
                    }}
                  >
                    {APPEARANCE.map((item) => {
                      const selected = theme === item.id;
                      const Icon = item.Icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-testid={`landing-theme-${item.id}`}
                          onClick={() => setTheme(item.id)}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                            selected
                              ? 'bg-cyan-300 text-slate-950 shadow-sm'
                              : light
                                ? 'text-slate-800 hover:bg-slate-900/5 hover:text-slate-950'
                                : 'text-slate-200 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <a
                    href={kidModeHref}
                    onClick={handleSpaClick(kidModeHref, 'kid')}
                    data-testid="landing-kid-mode-btn"
                    aria-label="Open Kid Mode Atlas"
                    className={`glass-interactive group inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                      light
                        ? 'border-amber-600/30 bg-amber-500/10 text-amber-950 hover:border-amber-600/50 hover:bg-amber-500/16'
                        : 'border-amber-400/30 bg-amber-400/10 text-amber-200 hover:border-amber-300/55 hover:bg-amber-400/18'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-300" aria-hidden="true" />
                    <span>Kid Mode</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                </div>
              </div>

              <BuiltByCredit className="mt-6" onLight={light} />
            </div>

            {/* Right Column: Interactive Quick-Launch Command Card */}
            <aside
              aria-label="Quick country search and platform overview"
              className="liquid-glass-card rounded-3xl p-6 sm:p-8 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className={light ? 'text-cyan-800' : 'text-cyan-300'}>
                  Instant Country Jump
                </span>
                <span className={`font-mono text-[11px] tabular-nums truncate ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                  {activeGlobePreview
                    ? `${activeGlobePreview.label} · ${formatCoordLabel(activeGlobePreview.lonLat)}`
                    : '195+ Nations'}
                </span>
              </div>

              {/* Quick Country Finder with Keyword Assistance & Live 3D Globe Targeting */}
              <form onSubmit={handleQuickCountrySubmit} className="relative mt-3">
                <label htmlFor="landing-country-search" className="sr-only">
                  Jump directly to a country by name, capital, code, or keyword
                </label>
                <Search
                  className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                    light ? 'text-slate-500' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="landing-country-search"
                  data-testid="landing-country-search"
                  type="text"
                  role="combobox"
                  aria-expanded={matchedCountries.length > 0}
                  aria-controls="landing-country-listbox"
                  aria-autocomplete="list"
                  value={countryQuery}
                  onFocus={() => {
                    ensureFullCountryCatalog();
                    prefetchAtlasBundle();
                  }}
                  onChange={(e) => {
                    ensureFullCountryCatalog();
                    setCountryQuery(e.target.value);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Country, capital, code, or keyword (e.g. Nairobi, SADC, BRICS)..."
                  autoComplete="off"
                  spellCheck={false}
                  className={`w-full min-h-[44px] rounded-xl border pl-10 py-2.5 text-sm outline-none transition-colors ${
                    countryQuery ? 'pr-24' : 'pr-4'
                  } ${
                    light
                      ? 'border-slate-900/12 bg-white/85 text-slate-950 placeholder:text-slate-500 focus:border-cyan-600'
                      : 'border-white/14 bg-slate-950/55 text-white placeholder:text-slate-400 focus:border-cyan-400'
                  }`}
                />

                {/* Inline Tab-complete assist, Clear action, or subtle "/" focus shortcut */}
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  {!countryQuery && (
                    <kbd
                      aria-hidden="true"
                      className={`pointer-events-none hidden sm:inline-flex h-6 min-w-[22px] items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-semibold ${
                        light
                          ? 'border-slate-900/12 bg-slate-900/5 text-slate-500'
                          : 'border-white/12 bg-white/5 text-slate-400'
                      }`}
                    >
                      /
                    </kbd>
                  )}
                  {keywordAssistance.inlineCompletion && countryQuery.trim().length >= 2 && (
                    <button
                      type="button"
                      onClick={() => applyKeywordSuggestion(keywordAssistance.inlineCompletion!)}
                      data-testid="landing-search-autocomplete"
                      title={`Complete to ${keywordAssistance.inlineCompletion} (Tab)`}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                        light
                          ? 'border-cyan-700/25 bg-cyan-500/10 text-cyan-800 hover:bg-cyan-500/18'
                          : 'border-cyan-400/30 bg-cyan-400/12 text-cyan-200 hover:bg-cyan-400/20'
                      }`}
                    >
                      <span className="max-w-[78px] truncate">{keywordAssistance.inlineCompletion}</span>
                      <span className="opacity-65">Tab</span>
                    </button>
                  )}
                  {countryQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setCountryQuery('');
                        setHoveredCountry(null);
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear country search"
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        light
                          ? 'text-slate-500 hover:bg-slate-900/8 hover:text-slate-900'
                          : 'text-slate-400 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </form>

              {/* Contextual Keyword Assistant Bar */}
              <div
                data-testid="landing-keyword-assist"
                className={`mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] ${
                  light ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                <span className={`font-semibold ${light ? 'text-slate-700' : 'text-slate-300'}`}>
                  {keywordAssistance.activeKeywordHint ? 'Matched:' : 'Keywords:'}
                </span>
                {keywordAssistance.activeKeywordHint ? (
                  <span className={light ? 'text-cyan-800 font-medium' : 'text-cyan-300 font-medium'}>
                    {keywordAssistance.activeKeywordHint}
                  </span>
                ) : (
                  keywordAssistance.suggestedKeywords.slice(0, 5).map((kw, idx) => (
                    <span key={kw.label} className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => applyKeywordSuggestion(kw.query)}
                        title={kw.hint}
                        className={`font-medium underline-offset-4 hover:underline transition-colors ${
                          light
                            ? 'text-slate-700 hover:text-cyan-900'
                            : 'text-slate-300 hover:text-cyan-200'
                        }`}
                      >
                        {kw.label}
                      </button>
                      {idx < Math.min(5, keywordAssistance.suggestedKeywords.length) - 1 && (
                        <span aria-hidden="true" className="opacity-35">·</span>
                      )}
                    </span>
                  ))
                )}
              </div>

              {/* Live filtered results, helpful zero-match guidance, or curated quick-jump links */}
              {matchedCountries.length > 0 ? (
                <div className="mt-2.5">
                  <ul
                    id="landing-country-listbox"
                    role="listbox"
                    aria-label="Matching countries"
                    data-testid="landing-country-results"
                    onMouseLeave={() => setHoveredCountry(null)}
                    className={`divide-y overflow-hidden rounded-xl border ${
                      light
                        ? 'divide-slate-900/8 border-slate-900/10 bg-white/80'
                        : 'divide-white/8 border-white/10 bg-slate-950/65'
                    }`}
                  >
                    {allMatchesFuzzy && (
                      <li
                        role="presentation"
                        className={`px-3.5 py-1.5 text-[11px] font-medium ${
                          light
                            ? 'bg-slate-900/[0.03] text-slate-600'
                            : 'bg-white/[0.03] text-slate-400'
                        }`}
                      >
                        Closest matches for &ldquo;{countryQuery.trim()}&rdquo;
                      </li>
                    )}
                    {matchedCountries.map((result, idx) => {
                      const c = result.entry;
                      const href = countryJumpHref(c.iso3);
                      const isHighlighted = idx === activeMatchIdx;
                      return (
                        <li key={c.iso3} role="option" aria-selected={isHighlighted}>
                          <a
                            href={href}
                            onClick={handleSpaClick(href)}
                            onMouseEnter={() => {
                              setActiveMatchIdx(idx);
                              setHoveredCountry({ label: c.name, lonLat: c.lonLat });
                              prefetchAtlasBundle();
                            }}
                            onFocus={() => {
                              setActiveMatchIdx(idx);
                              setHoveredCountry({ label: c.name, lonLat: c.lonLat });
                            }}
                            className={`flex min-h-[42px] items-center justify-between gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors ${
                              isHighlighted
                                ? light
                                  ? 'bg-cyan-500/12 text-cyan-950'
                                  : 'bg-cyan-400/16 text-white'
                                : light
                                  ? 'text-slate-900 hover:bg-cyan-500/10 hover:text-cyan-950'
                                  : 'text-slate-100 hover:bg-cyan-400/12 hover:text-white'
                            }`}
                          >
                            <div className="min-w-0 flex flex-col">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold truncate">
                                  {renderHighlighted(c.name)}
                                </span>
                                <span
                                  className={`font-mono text-[10px] shrink-0 ${
                                    light ? 'text-slate-500' : 'text-slate-400'
                                  }`}
                                >
                                  {c.iso3}
                                </span>
                              </div>
                              {(result.matchReason || c.capital) && (
                                <span
                                  className={`text-[11px] truncate ${
                                    result.matchReason
                                      ? light
                                        ? 'text-cyan-800'
                                        : 'text-cyan-300/90'
                                      : light
                                        ? 'text-slate-500'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {result.matchReason
                                    ? renderHighlighted(result.matchReason)
                                    : `Capital: ${c.capital}`}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[11px] ${light ? 'text-slate-500' : 'text-slate-400'}`}
                              >
                                {c.subregion || c.region}
                              </span>
                              {isHighlighted && (
                                <ArrowRight
                                  className={`h-3.5 w-3.5 ${
                                    light ? 'text-cyan-700' : 'text-cyan-300'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                  {highlightedMatch && (
                    <p
                      className={`mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[11px] ${
                        light ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      <span className="truncate">
                        Press <span className="font-mono font-semibold">Enter</span> to fly from space straight to{' '}
                        <span className={light ? 'font-semibold text-slate-900' : 'font-semibold text-slate-200'}>
                          {highlightedMatch.entry.name}
                        </span>
                      </span>
                      <span className="hidden sm:inline shrink-0 font-mono text-[10px] opacity-75">
                        ↑↓ navigate
                      </span>
                    </p>
                  )}
                </div>
              ) : countryQuery.trim().length > 0 ? (
                <div
                  className={`mt-2.5 rounded-xl border px-3.5 py-3 text-xs ${
                    light
                      ? 'border-slate-900/10 bg-white/70 text-slate-700'
                      : 'border-white/10 bg-slate-950/55 text-slate-300'
                  }`}
                >
                  <p className="font-medium">
                    No country matched &ldquo;{countryQuery.trim()}&rdquo;.
                  </p>
                  <p className={`mt-1 text-[11px] ${light ? 'text-slate-500' : 'text-slate-400'}`}>
                    Try a country name, capital city (e.g. Gaborone, Tokyo), ISO code (ZAF, UK), or a keyword above.
                  </p>
                </div>
              ) : (
                <div
                  onMouseLeave={() => setHoveredCountry(null)}
                  className={`mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs ${
                    light ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <span>Popular:</span>
                  {FEATURED_PILL_COUNTRIES.map((c, idx) => {
                    const href = countryJumpHref(c.iso3);
                    return (
                      <span key={c.iso3} className="inline-flex items-center gap-2.5">
                        <a
                          href={href}
                          onClick={handleSpaClick(href)}
                          onMouseEnter={() => {
                            setHoveredCountry({ label: c.label, lonLat: c.lonLat });
                            prefetchAtlasBundle();
                          }}
                          onFocus={() => setHoveredCountry({ label: c.label, lonLat: c.lonLat })}
                          onBlur={() => setHoveredCountry(null)}
                          className={`font-medium underline-offset-4 hover:underline transition-colors ${
                            light
                              ? 'text-cyan-800 hover:text-cyan-950'
                              : 'text-cyan-300 hover:text-cyan-100'
                          }`}
                        >
                          {c.label}
                        </a>
                        {idx < FEATURED_PILL_COUNTRIES.length - 1 && (
                          <span aria-hidden="true" className="opacity-40">·</span>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Hairline-divided 2x2 stat grid */}
              <div
                className={`mt-5 grid grid-cols-2 border-y ${
                  light ? 'border-slate-900/10' : 'border-white/12'
                }`}
              >
                {QUICK_HIGHLIGHTS.map((stat, idx) => (
                  <div
                    key={stat.value}
                    className={`py-3.5 ${idx % 2 === 0 ? 'pr-4' : 'pl-4'} ${
                      idx % 2 === 1
                        ? light
                          ? 'border-l border-slate-900/10'
                          : 'border-l border-white/12'
                        : ''
                    } ${
                      idx >= 2
                        ? light
                          ? 'border-t border-slate-900/10'
                          : 'border-t border-white/12'
                        : ''
                    }`}
                  >
                    <div
                      className={`font-display text-lg font-bold tabular-nums ${
                        light ? 'text-cyan-800' : 'text-cyan-300'
                      }`}
                    >
                      {stat.value}
                    </div>
                    <p
                      className={`mt-0.5 text-xs leading-snug ${
                        light ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-5">
                <p
                  className={`text-xs font-medium ${
                    light ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Open a workspace directly
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <a
                    href={planetLabHref}
                    onClick={handleSpaClick(planetLabHref)}
                    className={`glass-interactive inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      light
                        ? 'border-cyan-600/25 bg-cyan-500/[0.08] text-cyan-950 hover:border-cyan-600/50 hover:bg-cyan-500/[0.14]'
                        : 'border-cyan-400/25 bg-cyan-400/[0.08] text-cyan-100 hover:border-cyan-300/55 hover:bg-cyan-400/[0.14]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Atom className="h-3.5 w-3.5 shrink-0 text-cyan-500 dark:text-cyan-300" aria-hidden="true" />
                      <span className="truncate">Planet Lab</span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                  </a>
                  <a
                    href={globeHref}
                    onClick={handleSpaClick(globeHref)}
                    className={`glass-interactive inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      light
                        ? 'border-slate-900/10 bg-white/65 text-slate-800 hover:border-cyan-600/45 hover:text-cyan-900'
                        : 'border-white/12 bg-white/[0.04] text-slate-100 hover:border-cyan-300/45 hover:bg-white/[0.09]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Globe2 className="h-3.5 w-3.5 shrink-0 text-cyan-500" aria-hidden="true" />
                      <span className="truncate">3D Globe</span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                  </a>
                  <a
                    href={deskHref}
                    onClick={handleSpaClick(deskHref)}
                    className={`glass-interactive inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      light
                        ? 'border-slate-900/10 bg-white/65 text-slate-800 hover:border-emerald-600/45 hover:text-emerald-900'
                        : 'border-white/12 bg-white/[0.04] text-slate-100 hover:border-emerald-300/45 hover:bg-white/[0.09]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" aria-hidden="true" />
                      <span className="truncate">World Desk</span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                  </a>
                  <a
                    href={radioHref}
                    onClick={handleSpaClick(radioHref)}
                    className={`glass-interactive inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      light
                        ? 'border-slate-900/10 bg-white/65 text-slate-800 hover:border-sky-600/45 hover:text-sky-900'
                        : 'border-white/12 bg-white/[0.04] text-slate-100 hover:border-sky-300/45 hover:bg-white/[0.09]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Radio className="h-3.5 w-3.5 shrink-0 text-sky-500 dark:text-sky-400" aria-hidden="true" />
                      <span className="truncate">Live Radio</span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* Editorial Definition Section: What Is an Atlas? */}
        <section
          id="what-is-an-atlas"
          data-testid="atlas-definition-section"
          className="landing-reveal mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-4 pt-14 pb-8 sm:px-6 sm:pt-20"
          aria-label="What is an atlas?"
        >
          <div className="liquid-glass-card rounded-3xl p-6 sm:p-10">
            <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
              <div>
                <p
                  className={`inline-flex items-center gap-2 text-xs font-semibold tracking-wide ${
                    light ? 'text-cyan-800' : 'text-cyan-300'
                  }`}
                >
                  <MapIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Definition</span>
                </p>
                <h2
                  className={`mt-2 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl ${
                    light ? 'text-slate-950' : 'text-white'
                  }`}
                >
                  What is an atlas?
                </h2>

                <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    className={`font-display text-xl font-bold ${
                      light ? 'text-slate-950' : 'text-white'
                    }`}
                  >
                    atlas
                  </span>
                  <span
                    className={`font-mono text-xs ${
                      light ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    /ˈæt.ləs/ · noun
                  </span>
                </div>

                <p
                  className={`mt-3 text-base sm:text-[17px] leading-relaxed ${
                    light ? 'text-slate-800' : 'text-slate-100/95'
                  }`}
                >
                  An <strong>atlas</strong> is a curated collection of maps and visual reference
                  charts built to show how places, people, and systems connect across the Earth.
                  Historically bound as a reference book—named after Atlas holding the celestial
                  sphere—a modern digital atlas turns static geography into a living, searchable
                  picture of the world.
                </p>

                <p
                  className={`mt-4 text-sm sm:text-base leading-relaxed ${
                    light ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  In Setswana and Sesotho, <em>Lefatshe</em> means <strong>&ldquo;The World.&rdquo;</strong>{' '}
                  LEFATSHE.WORLD brings classic cartography together with live public statistics so
                  anyone can examine economies, demographics, trade corridors, and natural events in
                  one place.
                </p>
              </div>

              {/* Hairline-divided editorial pillars */}
              <div
                className={`divide-y lg:border-l lg:pl-8 ${
                  light
                    ? 'divide-slate-900/10 lg:border-slate-900/10'
                    : 'divide-white/12 lg:border-white/12'
                }`}
              >
                {ATLAS_PILLARS.map((pillar, idx) => (
                  <div
                    key={pillar.index}
                    className={idx === 0 ? 'pb-5' : idx === ATLAS_PILLARS.length - 1 ? 'pt-5' : 'py-5'}
                  >
                    <div className="flex items-baseline gap-3">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          light ? 'text-cyan-800' : 'text-cyan-300'
                        }`}
                      >
                        {pillar.index}.
                      </span>
                      <h3
                        className={`font-display text-base font-bold ${
                          light ? 'text-slate-950' : 'text-white'
                        }`}
                      >
                        {pillar.title}
                      </h3>
                    </div>
                    <p
                      className={`mt-1.5 pl-7 text-sm leading-relaxed ${
                        light ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {pillar.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Asymmetric Bento Showcase */}
        <section
          id="features"
          className="landing-reveal mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-4 py-14 sm:px-6 sm:py-18"
          aria-label="What you can explore in LEFATSHE.WORLD"
        >
          <div className="max-w-2xl">
            <p
              className={`text-xs font-semibold tracking-wide ${
                light ? 'text-cyan-800' : 'text-cyan-300'
              }`}
            >
              Everything in one place
            </p>
            <h2
              className={`mt-2 text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl ${
                light ? 'text-slate-950' : 'text-white'
              }`}
            >
              What you can do inside the atlas
            </h2>
            <p
              className={`mt-3 text-base leading-relaxed ${
                light ? 'text-slate-800' : 'text-slate-200/95'
              }`}
            >
              Instead of juggling separate spreadsheets, news sites, and maps, open any continent or
              country for a clear, source-backed view of how it works today.
            </p>
          </div>

          {/* Interactive Planet Lab Marquee Card */}
          <div
            data-testid="landing-planet-lab-showcase"
            className="liquid-glass-card mt-9 overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-9"
          >
            <div className="grid gap-8 lg:grid-cols-[1.04fr_0.96fr] lg:items-center">
              <div>
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      light
                        ? 'border-cyan-600/30 bg-cyan-500/12 text-cyan-800'
                        : 'border-cyan-400/30 bg-cyan-400/15 text-cyan-300'
                    }`}
                  >
                    <Layers className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p
                      className={`text-xs font-semibold tracking-wide ${
                        light ? 'text-cyan-800' : 'text-cyan-300'
                      }`}
                    >
                      Interactive 3D Earth Science Studio
                    </p>
                    <p className={`text-[11px] font-mono ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      7 Hands-On Simulators · Guided Experiments
                    </p>
                  </div>
                </div>

                <h3
                  className={`mt-4 font-display text-2xl font-bold tracking-tight text-balance sm:text-3xl ${
                    light ? 'text-slate-950' : 'text-white'
                  }`}
                >
                  Planet Lab: dissect Earth from inner core to orbit.
                </h3>

                {/* Live Interactive Module Preview Readout + Bespoke Vector Schematic */}
                <div
                  className={`mt-5 flex items-center gap-4 sm:gap-5 border-t pt-5 ${
                    light ? 'border-slate-900/10' : 'border-white/12'
                  }`}
                >
                  <div
                    className={`flex shrink-0 items-center justify-center rounded-2xl border p-2 ${
                      light
                        ? 'border-cyan-700/15 bg-cyan-500/[0.06]'
                        : 'border-cyan-300/15 bg-cyan-400/[0.05]'
                    }`}
                  >
                    <PlanetLabSchematic moduleIndex={selectedLabIdx} light={light} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className={`font-display text-sm sm:text-[15px] font-bold ${
                          light ? 'text-cyan-900' : 'text-cyan-200'
                        }`}
                      >
                        {activeLabModule.index}. {activeLabModule.name}
                      </span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          light ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        <AnimatedFormattedMetric
                          value={activeLabModule.stat}
                          scopeKey={`lab-module-${selectedLabIdx}`}
                          durationMs={480}
                          animateOnMount
                        />
                      </span>
                    </div>
                    <p
                      className={`mt-2 text-sm sm:text-[15px] leading-relaxed ${
                        light ? 'text-slate-700' : 'text-slate-200/90'
                      }`}
                    >
                      {activeLabModule.summary}
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a
                    href={planetLabHref}
                    onClick={handleSpaClick(planetLabHref)}
                    onPointerEnter={prefetchAtlasBundle}
                    onFocus={prefetchAtlasBundle}
                    onTouchStart={prefetchAtlasBundle}
                    className={`glass-interactive group inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold whitespace-nowrap transition-colors ${
                      light
                        ? 'bg-slate-950 text-white hover:bg-cyan-900'
                        : 'bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                    }`}
                  >
                    <Atom className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Launch Planet Lab</span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                  <span className={`text-xs font-medium ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                    Select a module to preview · Tuned for mobile &amp; desktop
                  </span>
                </div>
              </div>

              {/* Interactive Hairline-Divided 7-Module Selector Index */}
              <div
                role="tablist"
                aria-label="Planet Lab simulator modules"
                className={`divide-y lg:border-l lg:pl-8 ${
                  light
                    ? 'divide-slate-900/10 lg:border-slate-900/10'
                    : 'divide-white/10 lg:border-white/12'
                }`}
              >
                {PLANET_LAB_MODULES.map((mod, idx) => {
                  const selected = idx === selectedLabIdx;
                  return (
                    <button
                      key={mod.index}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedLabIdx(idx)}
                      onMouseEnter={() => setSelectedLabIdx(idx)}
                      className={`group flex w-full min-h-[42px] items-baseline justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? light
                            ? 'bg-cyan-500/10 text-slate-950'
                            : 'bg-cyan-400/12 text-white'
                          : light
                            ? 'hover:bg-slate-900/[0.04]'
                            : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-baseline gap-2.5 min-w-0">
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                            selected
                              ? light
                                ? 'text-cyan-800'
                                : 'text-cyan-300'
                              : light
                                ? 'text-slate-500'
                                : 'text-slate-400'
                          }`}
                        >
                          {mod.index}
                        </span>
                        <span
                          className={`font-display text-sm font-bold shrink-0 ${
                            light ? 'text-slate-950' : 'text-white'
                          }`}
                        >
                          {mod.name}
                        </span>
                      </span>
                      <span
                        className={`text-right text-xs truncate ${
                          selected
                            ? light
                              ? 'text-cyan-900 font-medium'
                              : 'text-cyan-200 font-medium'
                            : light
                              ? 'text-slate-600'
                              : 'text-slate-400'
                        }`}
                      >
                        {mod.detail}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Asymmetric Bento Capability Grid (12-column editorial balance) */}
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
            {BENTO_FEATURES.map((feature) => {
              const Icon = feature.Icon;
              const target = atlasHref(theme, feature.query);
              return (
                <article
                  key={feature.id}
                  className={`liquid-glass-card group flex flex-col justify-between rounded-2xl p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-500/45 dark:hover:border-cyan-300/45 ${feature.spanClass}`}
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          light ? feature.accentLight : feature.accentDark
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          light ? 'text-slate-600' : 'text-slate-300'
                        }`}
                      >
                        {feature.meta}
                      </span>
                    </div>

                    <h3
                      className={`mt-4 font-display text-lg sm:text-xl font-bold tracking-tight ${
                        light ? 'text-slate-950' : 'text-white'
                      }`}
                    >
                      {feature.title}
                    </h3>
                    <p
                      className={`mt-2 text-sm leading-relaxed ${
                        light ? 'text-slate-700' : 'text-slate-200/90'
                      }`}
                    >
                      {feature.description}
                    </p>

                    {/* Live World Desk Clock Preview (Zero Network Bandwidth) */}
                    {feature.id === 'world-desk' && (
                      <div
                        className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t pt-3.5 text-xs ${
                          light ? 'border-slate-900/10' : 'border-white/10'
                        }`}
                      >
                        {WORLD_DESK_CITIES.map((entry) => {
                          const daytime = isCityDaytime(clockNow, entry.tz);
                          return (
                            <button
                              key={entry.city}
                              type="button"
                              onMouseEnter={() =>
                                setHoveredCountry({ label: entry.city, lonLat: entry.lonLat })
                              }
                              onMouseLeave={() => setHoveredCountry(null)}
                              onFocus={() =>
                                setHoveredCountry({ label: entry.city, lonLat: entry.lonLat })
                              }
                              onBlur={() => setHoveredCountry(null)}
                              onClick={() => launchRoute(deskHref)}
                              className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-1 -mx-1.5 text-left transition-colors ${
                                light ? 'hover:bg-cyan-500/10' : 'hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {daytime ? (
                                  <Sun
                                    className={`h-3 w-3 shrink-0 ${
                                      light ? 'text-amber-600' : 'text-amber-300/90'
                                    }`}
                                    aria-label="Daytime"
                                  />
                                ) : (
                                  <Moon
                                    className={`h-3 w-3 shrink-0 ${
                                      light ? 'text-slate-500' : 'text-sky-300/75'
                                    }`}
                                    aria-label="Nighttime"
                                  />
                                )}
                                <span className={`truncate ${light ? 'text-slate-700' : 'text-slate-300'}`}>
                                  {entry.city}
                                </span>
                              </span>
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  light ? 'text-slate-950' : 'text-emerald-300'
                                }`}
                              >
                                {formatCityClock(clockNow, entry.tz)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Quick Radio Country Launch Links */}
                    {feature.id === 'radio' && (
                      <div
                        className={`mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t pt-3.5 text-xs ${
                          light ? 'border-slate-900/10 text-slate-600' : 'border-white/10 text-slate-400'
                        }`}
                      >
                        <span>Tune in:</span>
                        {RADIO_QUICK_PICKS.map((pick, idx) => {
                          const rHref = atlasHref(theme, `country=${pick.iso3}&tab=radio`);
                          return (
                            <span key={pick.iso3} className="inline-flex items-center gap-2.5">
                              <a
                                href={rHref}
                                onClick={handleSpaClick(rHref)}
                                className={`font-semibold underline-offset-4 hover:underline ${
                                  light ? 'text-sky-800 hover:text-sky-950' : 'text-sky-300 hover:text-sky-100'
                                }`}
                              >
                                {pick.label}
                              </a>
                              {idx < RADIO_QUICK_PICKS.length - 1 && (
                                <span aria-hidden="true" className="opacity-40">·</span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Clean unboxed typographic metadata strip for wide cards */}
                    {feature.highlights && (
                      <div
                        className={`mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t pt-3.5 text-xs font-medium ${
                          light ? 'border-slate-900/10 text-slate-600' : 'border-white/10 text-slate-300'
                        }`}
                      >
                        {feature.highlights.map((item, idx) => (
                          <span key={item} className="inline-flex items-center gap-2.5">
                            <span>{item}</span>
                            {idx < feature.highlights!.length - 1 && (
                              <span aria-hidden="true" className="opacity-40">·</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5">
                    <a
                      href={target}
                      onClick={handleSpaClick(target)}
                      onPointerEnter={prefetchAtlasBundle}
                      onFocus={prefetchAtlasBundle}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold transition-colors ${
                        light
                          ? 'text-cyan-800 hover:text-cyan-950'
                          : 'text-cyan-300 hover:text-cyan-100'
                      }`}
                    >
                      <span>{feature.ctaLabel}</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Today's Live Global Snapshot */}
        <section
          id="live-pulse"
          className="landing-reveal mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-4 pb-16 sm:px-6 sm:pb-20"
          aria-label="Live global public snapshot"
        >
          <div className="liquid-glass-card rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide ${
                    light ? 'text-cyan-800' : 'text-cyan-300'
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live data preview</span>
                </span>
                <h2
                  className={`mt-1.5 text-balance font-display text-2xl font-bold sm:text-3xl ${
                    light ? 'text-slate-950' : 'text-white'
                  }`}
                >
                  Today&rsquo;s global pulse
                </h2>
              </div>
              <p className={`text-xs sm:text-sm ${light ? 'text-slate-700' : 'text-slate-300'}`}>
                Pulled on demand from the World Bank and live global economic news feeds.
              </p>
            </div>

            {/* Hairline-divided KPI strip */}
            <div
              className={`mt-6 grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0 border-y ${
                light
                  ? 'divide-slate-900/10 border-slate-900/10'
                  : 'divide-white/12 border-white/12'
              }`}
            >
              <article className="py-5 md:pr-6">
                <p className={`text-xs font-semibold ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                  World Population
                </p>
                {pulse?.population ? (
                  <>
                    <p
                      className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                        light ? 'text-slate-950' : 'text-cyan-100'
                      }`}
                    >
                      <AnimatedMetricValue
                        value={pulse.population.value}
                        scopeKey={`landing-pulse-pop:${pulse.population.year}`}
                        format={(v) => formatCount(v)}
                        durationMs={700}
                        animateOnMount
                      />
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Latest World Bank global total ({pulse.population.year})
                    </p>
                  </>
                ) : (
                  <p
                    className={`mt-3 h-9 animate-pulse rounded-lg ${
                      light ? 'bg-slate-900/10' : 'bg-white/10'
                    }`}
                    aria-busy="true"
                  />
                )}
              </article>

              <article className="py-5 md:px-6">
                <p className={`text-xs font-semibold ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                  Global Economic Output (GDP)
                </p>
                {pulse?.gdp ? (
                  <>
                    <p
                      className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                        light ? 'text-slate-950' : 'text-cyan-100'
                      }`}
                    >
                      <AnimatedMetricValue
                        value={pulse.gdp.value}
                        scopeKey={`landing-pulse-gdp:${pulse.gdp.year}`}
                        format={(v) => formatCount(v, true)}
                        durationMs={740}
                        animateOnMount
                      />
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Combined global GDP in US dollars ({pulse.gdp.year})
                    </p>
                  </>
                ) : (
                  <p
                    className={`mt-3 h-9 animate-pulse rounded-lg ${
                      light ? 'bg-slate-900/10' : 'bg-white/10'
                    }`}
                    aria-busy="true"
                  />
                )}
              </article>

              <article className="py-5 md:pl-6">
                <p className={`text-xs font-semibold ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                  Global Economy Headlines
                </p>
                {pulse ? (
                  <>
                    <p
                      className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                        light ? 'text-slate-950' : 'text-cyan-100'
                      }`}
                    >
                      {pulse.headlines.length} stories
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Updated recently from international publishers
                    </p>
                  </>
                ) : (
                  <p
                    className={`mt-3 h-9 animate-pulse rounded-lg ${
                      light ? 'bg-slate-900/10' : 'bg-white/10'
                    }`}
                    aria-busy="true"
                  />
                )}
              </article>
            </div>

            {pulseError && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className={`text-sm ${light ? 'text-amber-800' : 'text-amber-200'}`}>{pulseError}</p>
                <button
                  type="button"
                  onClick={() => fetchPublicPulse()}
                  disabled={pulseLoading}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    light
                      ? 'border-slate-900/15 bg-white/80 text-slate-900 hover:border-cyan-600/50'
                      : 'border-white/15 bg-white/[0.06] text-slate-100 hover:border-cyan-300/50'
                  }`}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${pulseLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{pulseLoading ? 'Refreshing...' : 'Retry'}</span>
                </button>
              </div>
            )}

            {pulse && pulse.headlines.length > 0 && (
              <div className="mt-6">
                <div className="mb-3 flex items-center gap-2">
                  <Newspaper
                    className={`h-4 w-4 ${light ? 'text-cyan-700' : 'text-cyan-300'}`}
                    aria-hidden="true"
                  />
                  <h3
                    className={`font-display text-sm font-semibold ${
                      light ? 'text-slate-900' : 'text-slate-100'
                    }`}
                  >
                    Latest headlines across world markets
                  </h3>
                </div>
                <ul
                  className={`grid gap-x-8 sm:grid-cols-2 divide-y sm:divide-y-0 ${
                    light ? 'divide-slate-900/10' : 'divide-white/10'
                  }`}
                >
                  {pulse.headlines.map((item) => {
                    const relDate = formatFriendlyDate(item.publishedAt);
                    return (
                      <li
                        key={item.title}
                        className={`py-3.5 sm:border-b ${
                          light ? 'sm:border-slate-900/10' : 'sm:border-white/10'
                        }`}
                      >
                        {item.link ? (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group block"
                          >
                            <p
                              className={`text-sm font-medium leading-snug group-hover:underline ${
                                light
                                  ? 'text-slate-900 group-hover:text-cyan-800'
                                  : 'text-slate-100 group-hover:text-cyan-200'
                              }`}
                            >
                              {item.title}
                            </p>
                            <div
                              className={`mt-1.5 flex items-center justify-between gap-2 text-xs ${
                                light ? 'text-slate-600' : 'text-slate-400'
                              }`}
                            >
                              <span className="truncate font-medium">
                                {item.sourceName}
                                {relDate ? ` · ${relDate}` : ''}
                              </span>
                              <ExternalLink
                                className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
                                aria-hidden="true"
                              />
                            </div>
                          </a>
                        ) : (
                          <div>
                            <p
                              className={`text-sm font-medium leading-snug ${
                                light ? 'text-slate-900' : 'text-slate-100'
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                              {item.sourceName}
                              {relDate ? ` · ${relDate}` : ''}
                            </p>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Architectural Hairline-Divided Public Sources Ledger */}
        <section
          id="sources"
          className="landing-reveal mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-4 pb-16 sm:px-6 sm:pb-20"
          aria-label="Data sources and freshness"
        >
          <div className="liquid-glass-card rounded-3xl p-6 sm:p-9">
            <div className="max-w-2xl">
              <p
                className={`text-xs font-semibold tracking-wide ${
                  light ? 'text-cyan-800' : 'text-cyan-300'
                }`}
              >
                Transparent &amp; verifiable
              </p>
              <h2
                className={`mt-2 text-balance font-display text-2xl font-bold sm:text-3xl ${
                  light ? 'text-slate-950' : 'text-white'
                }`}
              >
                Powered by trusted public institutions
              </h2>
              <p
                className={`mt-2 text-sm sm:text-base leading-relaxed ${
                  light ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                Every figure on the map comes directly from an open public dataset so you can verify
                where a statistic originated and when it was published.
              </p>
            </div>

            <div
              className={`mt-7 grid sm:grid-cols-2 lg:grid-cols-3 border-t ${
                light ? 'border-slate-900/10' : 'border-white/12'
              }`}
            >
              {SOURCES.map((source, idx) => {
                const borderColor = light ? 'border-slate-900/10' : 'border-white/10';
                const mobileTop = idx > 0 ? 'border-t' : '';
                const smTop = idx < 2 ? 'sm:border-t-0' : 'sm:border-t';
                const lgTop = idx < 3 ? 'lg:border-t-0' : 'lg:border-t';
                const smLeft = idx % 2 === 1 ? 'sm:border-l sm:pl-6' : 'sm:pr-6';
                const lgLeft =
                  idx % 3 === 0
                    ? 'lg:border-l-0 lg:pl-0 lg:pr-6'
                    : idx % 3 === 2
                      ? 'lg:border-l lg:pl-6 lg:pr-0'
                      : 'lg:border-l lg:px-6';
                return (
                  <div
                    key={source.name}
                    className={`py-5 ${mobileTop} ${smTop} ${lgTop} ${smLeft} ${lgLeft} ${borderColor}`}
                  >
                    <div
                      className={`font-display text-sm font-bold ${
                        light ? 'text-slate-950' : 'text-white'
                      }`}
                    >
                      {source.name}
                    </div>
                    <div
                      className={`mt-1 text-xs font-semibold ${
                        light ? 'text-cyan-800' : 'text-cyan-300'
                      }`}
                    >
                      {source.role}
                    </div>
                    <p
                      className={`mt-2 text-xs leading-relaxed ${
                        light ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {source.cadence}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom Prominent Liquid Glass Call-to-Action Banner */}
        <section
          className="landing-reveal mx-auto max-w-6xl px-4 pb-16 sm:px-6"
          aria-label="Launch the interactive atlas"
        >
          <div className="liquid-glass relative overflow-hidden rounded-3xl p-8 sm:p-12 text-center">
            <h2
              className={`text-balance font-display text-2xl font-bold sm:text-4xl ${
                light ? 'text-slate-950' : 'text-white'
              }`}
            >
              Ready to explore the world?
            </h2>
            <p
              className={`mx-auto mt-3 max-w-xl text-sm sm:text-base leading-relaxed ${
                light ? 'text-slate-800' : 'text-slate-200/95'
              }`}
            >
              Spin the 3D globe, experiment inside Planet Lab, check world clocks and ECB exchange
              rates in World Desk, listen to live radio worldwide, and share any view with a single
              link.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={primaryHref}
                onClick={handleSpaClick(primaryHref)}
                onPointerEnter={prefetchAtlasBundle}
                onFocus={prefetchAtlasBundle}
                onTouchStart={prefetchAtlasBundle}
                data-testid="landing-bottom-open-atlas-cta"
                className="glass-interactive group inline-flex min-h-[60px] w-full sm:w-auto items-center justify-center gap-3.5 rounded-2xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-10 py-4 sm:px-11 sm:py-4.5 font-display text-lg sm:text-xl font-bold text-slate-950 shadow-[0_18px_46px_-8px_rgba(34,211,238,0.62)] ring-1 ring-white/50 hover:-translate-y-0.5 hover:from-cyan-200 hover:to-sky-300 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 whitespace-nowrap"
              >
                <Globe2 className="h-5.5 w-5.5 shrink-0" aria-hidden="true" />
                <span>Open the Atlas</span>
                <ArrowRight
                  className="h-5.5 w-5.5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </a>
              <a
                href={planetLabHref}
                onClick={handleSpaClick(planetLabHref)}
                onPointerEnter={prefetchAtlasBundle}
                onFocus={prefetchAtlasBundle}
                onTouchStart={prefetchAtlasBundle}
                className={`glass-interactive group inline-flex min-h-[58px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl border px-7 py-4 text-sm sm:text-base font-semibold whitespace-nowrap ${
                  light
                    ? 'border-slate-900/15 bg-white/75 text-slate-900 hover:border-cyan-600/50 hover:text-cyan-950'
                    : 'border-white/15 bg-white/[0.06] text-slate-100 hover:border-cyan-300/50 hover:bg-white/[0.11]'
                }`}
              >
                <Atom className="h-4.5 w-4.5 shrink-0 text-cyan-500 dark:text-cyan-300" aria-hidden="true" />
                <span>Open Planet Lab</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 opacity-70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer
        className={`relative z-10 liquid-glass-nav border-t border-b-0 px-4 py-8 sm:px-6 ${
          light ? 'border-slate-900/10' : 'border-white/10'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className={`font-display text-sm font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
              LEFATSHE.WORLD
            </p>
            <p className={`mt-1 max-w-xl text-xs leading-relaxed ${light ? 'text-slate-700' : 'text-slate-300'}`}>
              Interactive world data atlas powered by open public data from the World Bank, WHO,
              IMF, UN, Radio Browser, Wikipedia, Open-Meteo, NASA EONET, GDACS, and USGS.
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4 text-xs font-medium">
              {NAV_SECTIONS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={handleSectionAnchorClick(item.id)}
                  className={`transition-colors ${
                    light ? 'text-slate-600 hover:text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <BuiltByCredit onLight={light} />
          </div>
        </div>
      </footer>
    </div>
  );
}
