import { useEffect, useRef, useState, type ComponentType, type MouseEvent } from 'react';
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
  Satellite,
  Sparkles,
  Sun,
} from 'lucide-react';
import { BuiltByCredit } from '../components/BuiltByCredit';
import type { VisualTheme } from '../types/atlas';
import {
  navigateClientRoute,
  prefetchAtlasBundle,
  shouldOpenAtlas,
} from '../utils/atlasRoute';
import { saveKidModePreference } from '../utils/kidMode';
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
  { id: 'what-is-an-atlas', label: 'What Is an Atlas?' },
  { id: 'features', label: 'Explore' },
  { id: 'live-pulse', label: 'Global Pulse' },
  { id: 'sources', label: 'Data Sources' },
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

interface FeatureCard {
  title: string;
  meta: string;
  description: string;
  query?: string;
  ctaLabel: string;
  Icon: ComponentType<{ className?: string }>;
  accentDark: string;
  accentLight: string;
}

const APP_FEATURES: FeatureCard[] = [
  {
    title: 'Complete Country Profiles',
    meta: '195+ Countries & Territories',
    description:
      'Tap any nation on the map to explore its economy, population, jobs, inflation, health, capital weather, and history—with the source and year right beside every figure.',
    ctaLabel: 'Explore country profiles',
    Icon: Compass,
    accentDark: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/25',
    accentLight: 'text-cyan-800 bg-cyan-500/12 border-cyan-600/25',
  },
  {
    title: 'Everyday World Desk',
    meta: 'World Clocks · Live ECB FX · Flights',
    description:
      'Pin your everyday countries to track live local times and shared working-hours overlap, convert currencies at live European Central Bank rates, and estimate nonstop flights and jet lag.',
    query: 'panel=desk',
    ctaLabel: 'Open World Desk',
    Icon: Clock,
    accentDark: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25',
    accentLight: 'text-emerald-800 bg-emerald-500/12 border-emerald-600/25',
  },
  {
    title: 'Live World Radio Stations',
    meta: 'Up to 20 Live Broadcasts / Country',
    description:
      'Tune in to live radio stations broadcasting from any country with instant genre filtering and a docked studio tuner that keeps playing as you explore the planet.',
    query: 'country=KEN&tab=radio',
    ctaLabel: 'Listen to world radio',
    Icon: Radio,
    accentDark: 'text-sky-300 bg-sky-500/15 border-sky-400/25',
    accentLight: 'text-sky-800 bg-sky-500/12 border-sky-600/25',
  },
  {
    title: '2D Atlas, 3D Globe & 27 Map Types',
    meta: '12 Live Data Layers · NASA Satellite',
    description:
      'Switch effortlessly between a flat atlas, 27 cartographic modes, and a smooth 3D globe in Dark, Light, or NASA Satellite view—cached offline for instant loading.',
    query: 'projection=3d',
    ctaLabel: 'Launch the 3D globe',
    Icon: Globe2,
    accentDark: 'text-teal-300 bg-teal-500/15 border-teal-400/25',
    accentLight: 'text-teal-800 bg-teal-500/12 border-teal-600/25',
  },
  {
    title: 'Compare Nations & 16 Industries',
    meta: '3-Nation Studio · Trade & Cables',
    description:
      'Compare up to three countries side by side on the exact same scale, explore top exporters across 16 sectors, and animate global shipping lanes and subsea cables.',
    query: 'panel=compare',
    ctaLabel: 'Open comparison studio',
    Icon: GitCompareArrows,
    accentDark: 'text-amber-300 bg-amber-500/15 border-amber-400/25',
    accentLight: 'text-amber-800 bg-amber-500/12 border-amber-600/25',
  },
  {
    title: 'Live Weather Hazards & Regional TV',
    meta: 'Real-Time Watch',
    description:
      'Track active storms, floods, wildfires, ocean swells, and earthquakes as they happen, and watch regional news channels in a movable picture-in-picture player.',
    query: 'panel=weather',
    ctaLabel: 'Open live hazard watch',
    Icon: CloudLightning,
    accentDark: 'text-rose-300 bg-rose-500/15 border-rose-400/25',
    accentLight: 'text-rose-800 bg-rose-500/12 border-rose-600/25',
  },
];

const ATLAS_PILLARS = [
  {
    index: '01',
    title: 'Maps paired with real statistics',
    body: 'Instead of static borders in a printed book, every country carries verified economic, demographic, health, and climate numbers from public international agencies.',
  },
  {
    index: '02',
    title: 'Layered views you control',
    body: 'Switch between 12 color-coded map layers, filter by any continent or subregion, tune in to live local radio stations, or turn on live shipping lanes and storm alerts.',
  },
  {
    index: '03',
    title: 'Built for instant comparison',
    body: 'Zoom from a full planetary view straight into a single nation, compare three economies side by side, or share your exact map viewpoint with one link.',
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
    cadence: 'Open global hazard alerts refreshed every few minutes.',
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
  { index: '01', name: 'Inside Earth', detail: 'Cutaway crust, mantle & 5,500 °C core' },
  { index: '02', name: 'Day & Seasons', detail: '23.4° axial tilt, equinoxes & photoperiod' },
  { index: '03', name: 'Plate Tectonics', detail: '4 live fault regimes, volcanoes & uplift' },
  { index: '04', name: 'Atmosphere', detail: 'Sea level to ISS 408 km & auroras' },
  { index: '05', name: 'Oceans & Continents', detail: '5 ocean basins, trenches & 7 continents' },
  { index: '06', name: 'World Weather', detail: 'Live global wind, storms & climate zones' },
  { index: '07', name: 'Distance & Time', detail: 'Great-circle routes & live time zones' },
] as const;

const QUICK_HIGHLIGHTS = [
  { value: '195+', label: 'Countries & territories across every continent' },
  { value: '7 Sims', label: 'Interactive 3D Planet Lab Earth science studio' },
  { value: 'World Desk', label: 'World clocks, live ECB rates & flight estimator' },
  { value: 'Live Radio', label: 'Public radio stations streaming worldwide' },
];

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

export default function LandingPage() {
  const [pulse, setPulse] = useState<PublicPulse | null>(null);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [theme, setTheme] = useState<VisualTheme>(readStoredTheme);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeSection, setActiveSection] = useState<string>('');
  const [launchingAtlas, setLaunchingAtlas] = useState<'light' | 'dark' | null>(null);
  const launchTimerRef = useRef<number | null>(null);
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
    let idleId: number | null = null;
    const warmTimer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(() => prefetchAtlasBundle(), { timeout: 2200 });
      } else {
        prefetchAtlasBundle();
      }
    }, 650);
    return () => {
      window.clearTimeout(warmTimer);
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
      }
      delete document.documentElement.dataset.page;
    };
  }, []);

  // Track scroll progress bar + active header section smoothly
  useEffect(() => {
    let frameId = 0;
    const syncScrollUi = () => {
      frameId = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, y / maxScroll)));

      let current = '';
      for (const item of NAV_SECTIONS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= 140) current = item.id;
      }
      setActiveSection(current);
    };

    const onScroll = () => {
      if (!frameId) frameId = requestAnimationFrame(syncScrollUi);
    };
    syncScrollUi();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, []);

  useEffect(() => {
    document.title = 'LEFATSHE.WORLD — Interactive World Data Atlas';
    const previous = document.querySelector('meta[name="description"]')?.getAttribute('content');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        'Explore every country on Earth through live public data. Compare economies, demographics, industries, live top 10 world radio, trade routes, and weather hazards on an interactive 2D & 3D atlas.'
      );
    return () => {
      if (previous) {
        document.querySelector('meta[name="description"]')?.setAttribute('content', previous);
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/public-pulse', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Pulse ${res.status}`);
        return (await res.json()) as PublicPulse;
      })
      .then(setPulse)
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPulseError('Live headlines are temporarily offline, but the full interactive atlas is ready.');
      });
    return () => controller.abort();
  }, []);

  const handleSpaClick = (href: string, mode: 'adult' | 'kid' | 'preserve' = 'adult') => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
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
      }, 165);
      return;
    }
    navigateClientRoute(href);
  };

  const handleSectionAnchorClick =
    (sectionId: string) => (e: MouseEvent<HTMLAnchorElement>) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

  const primaryHref = atlasHref(theme);
  const planetLabHref = atlasHref(theme, 'panel=planet-lab');
  const kidModeHref = '/atlas?kid=1&theme=light';
  const globeHref = atlasHref(theme, 'projection=3d');
  const deskHref = atlasHref(theme, 'panel=desk');
  const radioHref = atlasHref(theme, 'country=KEN&tab=radio');

  return (
    <div
      className={`relative min-h-[100dvh] transition-colors duration-300 ${
        light ? 'text-slate-900' : 'text-slate-100'
      }`}
    >
      {/* Viewport-Fixed 3D Scroll-Rotating Globe Backdrop (never scrolls away with content) */}
      <LandingAtlasBackdrop theme={theme} />

      {/* Seamless optical launch veil matching SolarSystemIntroCanvas containerBg */}
      <div
        aria-hidden="true"
        data-testid="landing-launch-veil"
        className={`pointer-events-none fixed inset-0 z-[95] transition-opacity duration-[170ms] ease-out ${
          launchingAtlas === 'light'
            ? 'bg-[#D4E6F8] opacity-100'
            : launchingAtlas === 'dark'
              ? 'bg-[#02050D] opacity-100'
              : 'opacity-0'
        }`}
      />

      {/* Clean 3-Zone Stationary Liquid Glass Header (Sticky + Safe-Area Aware for iOS & Android) */}
      <header
        data-testid="landing-header"
        className="sticky top-0 inset-x-0 z-40 liquid-glass-nav pt-[var(--safe-top)] pl-[var(--safe-left)] pr-[var(--safe-right)] transition-colors"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-3.5 py-2.5 sm:gap-8 sm:px-5 sm:py-3.5">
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

          <nav aria-label="Page sections" className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {NAV_SECTIONS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={handleSectionAnchorClick(item.id)}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors ${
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

          <a
            href={primaryHref}
            onClick={handleSpaClick(primaryHref)}
            onPointerEnter={prefetchAtlasBundle}
            onFocus={prefetchAtlasBundle}
            onTouchStart={prefetchAtlasBundle}
            data-testid="landing-header-open-atlas"
            className="glass-interactive group inline-flex min-h-[40px] sm:min-h-[42px] items-center gap-1.5 sm:gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_8px_24px_-6px_rgba(34,211,238,0.55)] ring-1 ring-white/50 hover:-translate-y-0.5 hover:from-cyan-200 hover:to-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 whitespace-nowrap shrink-0"
          >
            <span>Open the Atlas</span>
            <ArrowRight
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        </div>

        {/* Smooth Compositor-Only Scroll Progress Hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full overflow-hidden bg-transparent"
        >
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-transform duration-100 ease-out"
            style={{ transform: `scaleX(${scrollProgress})` }}
          />
        </div>
      </header>

      <main className="relative z-10 overflow-x-clip">
        {/* Spatial Hero Section over Fixed Rotating 3D Globe */}
        <section className="relative">
          <div className="mx-auto grid min-h-[calc(100svh-4.5rem)] w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-5 sm:py-16 lg:grid-cols-[1.12fr_0.88fr] lg:gap-12">
            {/* Left Column: Clear Global Value Proposition & Big Primary CTA */}
            <div>
              <p
                className={`inline-flex items-center gap-2 text-xs sm:text-sm font-semibold tracking-wide ${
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
                className={`mt-4 font-display text-4xl font-bold leading-[1.04] tracking-tight text-balance sm:text-5xl lg:text-[3.7rem] ${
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
                className={`mt-5 max-w-xl text-base sm:text-lg leading-relaxed ${
                  light ? 'text-slate-800' : 'text-slate-100/95'
                }`}
              >
                Explore every country&rsquo;s economy, world clocks, live ECB rates, world radio,
                weather hazards, and interactive 3D Earth science simulations—all on one seamless
                2D map and 3D globe.
              </p>

              {/* Big, Unmistakable Primary Call-to-Action */}
              <div className="mt-8 flex flex-col items-stretch gap-3.5 sm:flex-row sm:items-center">
                <a
                  href={primaryHref}
                  onClick={handleSpaClick(primaryHref)}
                  onPointerEnter={prefetchAtlasBundle}
                  onFocus={prefetchAtlasBundle}
                  onTouchStart={prefetchAtlasBundle}
                  data-testid="landing-open-atlas-cta"
                  className="glass-interactive group relative isolate overflow-hidden inline-flex min-h-[62px] w-full sm:w-auto items-center justify-center gap-3.5 rounded-2xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-10 py-4.5 sm:px-12 sm:py-5 font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 shadow-[0_20px_48px_-8px_rgba(34,211,238,0.65)] ring-1 ring-white/50 hover:-translate-y-0.5 hover:from-cyan-200 hover:via-cyan-300 hover:to-sky-300 hover:shadow-[0_24px_56px_-6px_rgba(56,189,248,0.82)] active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 whitespace-nowrap"
                >
                  {/* Very faded, gently drifting topographical contour map layer */}
                  <span
                    aria-hidden="true"
                    data-testid="cta-topo-lines"
                    className="pointer-events-none select-none absolute -inset-4 z-0 opacity-[0.17] transition-opacity duration-300 group-hover:opacity-[0.23]"
                  >
                    <svg
                      viewBox="0 0 420 120"
                      preserveAspectRatio="xMidYMid slice"
                      className="cta-topo-drift-a absolute inset-0 h-full w-full"
                      fill="none"
                    >
                      {/* Primary elevation ridge system (left-west highlands) */}
                      <path
                        d="M-30 96 C 18 76, 48 16, 118 22 C 184 28, 206 84, 274 78 C 336 72, 370 24, 448 34"
                        stroke="#082f49"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                      <path
                        d="M-24 114 C 34 88, 62 34, 122 38 C 178 42, 198 96, 270 92 C 334 88, 368 42, 446 52"
                        stroke="#082f49"
                        strokeWidth="1.05"
                        strokeOpacity="0.88"
                      />
                      <path
                        d="M12 72 C 42 40, 88 26, 134 44 C 172 58, 178 96, 136 106 C 88 118, 28 102, 12 72 Z"
                        stroke="#082f49"
                        strokeWidth="1.1"
                        strokeOpacity="0.85"
                      />
                      <path
                        d="M42 70 C 60 50, 94 42, 122 54 C 146 64, 146 86, 118 92 C 88 98, 52 88, 42 70 Z"
                        stroke="#082f49"
                        strokeWidth="0.9"
                        strokeOpacity="0.72"
                      />
                      <path
                        d="M70 69 C 82 59, 102 56, 114 64 C 124 71, 120 81, 104 83 C 86 85, 72 78, 70 69 Z"
                        stroke="#082f49"
                        strokeWidth="0.85"
                        strokeOpacity="0.62"
                      />
                      {/* Secondary ridge system (eastern escarpment) */}
                      <path
                        d="M236 52 C 268 18, 330 8, 378 30 C 414 46, 420 86, 376 102 C 324 120, 250 100, 236 52 Z"
                        stroke="#082f49"
                        strokeWidth="1.15"
                        strokeOpacity="0.86"
                      />
                      <path
                        d="M268 54 C 292 30, 336 24, 368 40 C 392 52, 392 78, 362 88 C 326 100, 276 84, 268 54 Z"
                        stroke="#082f49"
                        strokeWidth="0.9"
                        strokeOpacity="0.72"
                      />
                      <path
                        d="M300 57 C 314 44, 340 42, 356 51 C 370 59, 368 72, 350 76 C 328 81, 304 71, 300 57 Z"
                        stroke="#082f49"
                        strokeWidth="0.8"
                        strokeOpacity="0.6"
                      />
                    </svg>
                    <svg
                      viewBox="0 0 420 120"
                      preserveAspectRatio="xMidYMid slice"
                      className="cta-topo-drift-b absolute inset-0 h-full w-full"
                      fill="none"
                    >
                      {/* Fine counter-drifting intermediate saddle contours */}
                      <path
                        d="M-32 42 C 26 24, 72 -4, 142 10 C 206 22, 230 58, 296 42 C 352 28, 390 -2, 452 12"
                        stroke="#0c4a6e"
                        strokeWidth="0.9"
                        strokeOpacity="0.7"
                        strokeDasharray="2 0"
                      />
                      <path
                        d="M-26 22 C 38 6, 90 -8, 162 18 C 218 38, 252 114, 336 108 C 388 104, 418 76, 454 84"
                        stroke="#0c4a6e"
                        strokeWidth="0.85"
                        strokeOpacity="0.64"
                      />
                      <path
                        d="M158 14 C 192 26, 214 54, 206 86 C 198 112, 230 124, 278 112"
                        stroke="#0c4a6e"
                        strokeWidth="0.8"
                        strokeOpacity="0.58"
                      />
                    </svg>
                  </span>
                  <Globe2 className="relative z-10 h-6 w-6 shrink-0" aria-hidden="true" />
                  <span className="relative z-10">Open the Atlas</span>
                  <ArrowRight
                    className="relative z-10 h-6 w-6 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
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
                    light
                      ? 'text-cyan-800 hover:text-cyan-950'
                      : 'text-cyan-300 hover:text-cyan-200'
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
                  Preview the 3D globe, pick a style, or jump straight into Kid Mode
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
                    className={`glass-interactive group inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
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

              <BuiltByCredit className="mt-5" onLight={light} />
            </div>

            {/* Right Column: Clean Single-Elevation Editorial Summary Card (Hairline Dividers — Zero Nested Card Boxes) */}
            <aside
              aria-label="Platform summary at a glance"
              className="liquid-glass-card rounded-3xl p-6 sm:p-7 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className={light ? 'text-cyan-800' : 'text-cyan-300'}>
                  Inside LEFATSHE.WORLD
                </span>
                <span className={`font-mono text-[11px] ${light ? 'text-slate-600' : 'text-slate-300'}`}>
                  Live &amp; Interactive
                </span>
              </div>

              <h2
                className={`mt-2.5 font-display text-xl font-bold leading-snug text-balance ${
                  light ? 'text-slate-950' : 'text-white'
                }`}
              >
                One world atlas for economies, 3D Earth science, everyday clocks, and live radio.
              </h2>

              {/* Hairline-divided 2x2 stat grid (zero nested rounded boxes) */}
              <div
                className={`mt-5 grid grid-cols-2 border-y ${
                  light ? 'border-slate-900/10' : 'border-white/12'
                }`}
              >
                {QUICK_HIGHLIGHTS.map((stat, idx) => (
                  <div
                    key={stat.value}
                    className={`py-4 ${idx % 2 === 0 ? 'pr-4' : 'pl-4'} ${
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
                      className={`mt-1 text-xs leading-snug ${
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
                  Jump straight into a view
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
          className="mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-5 pt-16 pb-8 sm:pt-20"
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
                  charts designed to help you understand how places, people, and systems connect
                  across the Earth. Historically bound as a reference book—named after the
                  mythological figure Atlas holding the celestial sphere—a modern digital atlas
                  turns static geography into a living, searchable picture of the world.
                </p>

                <p
                  className={`mt-4 text-sm sm:text-base leading-relaxed ${
                    light ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  In Setswana and Sesotho, <em>Lefatshe</em> means <strong>&ldquo;The World.&rdquo;</strong>{' '}
                  LEFATSHE.WORLD combines classic cartography with live public statistics so anyone
                  can see economies, demographics, trade corridors, and natural events in one clear
                  view.
                </p>
              </div>

              {/* Hairline-divided editorial pillars (zero nested cards-within-cards) */}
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

        {/* Clear Summary of Everything You Can Get From the App */}
        <section
          id="features"
          className="mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-5 py-14 sm:py-18"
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
              Instead of digging through dozens of separate spreadsheets and news sites, open any
              continent or country to get a clear, plain-language picture of how it works today.
            </p>
          </div>

          {/* Featured Asymmetric Planet Lab Marquee Card */}
          <div
            data-testid="landing-planet-lab-showcase"
            className="liquid-glass-card mt-10 overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-9"
          >
            <div className="grid gap-8 lg:grid-cols-[1.02fr_0.98fr] lg:items-center">
              <div>
                <div className="flex items-center gap-2.5">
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

                <p
                  className={`mt-3 text-sm sm:text-base leading-relaxed ${
                    light ? 'text-slate-700' : 'text-slate-200/90'
                  }`}
                >
                  Slice open the planet&rsquo;s 6,371 km interior, tilt the seasons across 12
                  months, push tectonic plates to raise the Himalayas or ignite volcanic arcs, and
                  climb through every atmospheric layer to the ISS—smoothly tuned for desktop and
                  mobile.
                </p>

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
                  <span
                    className={`text-xs font-medium ${
                      light ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Interactive 3D orbits · Real scientific constants
                  </span>
                </div>
              </div>

              {/* Clean Hairline-Divided 7-Module Editorial Index */}
              <div
                className={`divide-y lg:border-l lg:pl-8 ${
                  light
                    ? 'divide-slate-900/10 lg:border-slate-900/10'
                    : 'divide-white/10 lg:border-white/12'
                }`}
              >
                {PLANET_LAB_MODULES.map((mod) => (
                  <div
                    key={mod.index}
                    className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                          light ? 'text-cyan-800' : 'text-cyan-300'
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
                    </div>
                    <span
                      className={`text-right text-xs truncate ${
                        light ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      {mod.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {APP_FEATURES.map((feature) => {
              const Icon = feature.Icon;
              const target = atlasHref(theme, feature.query);
              return (
                <a
                  key={feature.title}
                  href={target}
                  onClick={handleSpaClick(target)}
                  className="liquid-glass-card glass-interactive group flex flex-col justify-between rounded-2xl p-6 hover:-translate-y-1 hover:border-cyan-500/45 dark:hover:border-cyan-300/45"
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
                      className={`mt-4 font-display text-lg font-bold ${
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
                  </div>

                  <div
                    className={`mt-5 inline-flex items-center gap-1.5 text-xs font-semibold ${
                      light
                        ? 'text-cyan-800 group-hover:text-cyan-950'
                        : 'text-cyan-300 group-hover:text-cyan-200'
                    }`}
                  >
                    <span>{feature.ctaLabel}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        {/* Today's Live Global Snapshot */}
        <section
          id="live-pulse"
          className="mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-5 pb-16 sm:pb-20"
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
                Pulled automatically from the World Bank and live global economic news feeds.
              </p>
            </div>

            {/* Hairline-divided KPI strip (zero nested card boxes) */}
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
                    <p className={`mt-2 font-mono text-3xl font-bold tabular-nums ${light ? 'text-slate-950' : 'text-cyan-100'}`}>
                      {formatCount(pulse.population.value)}
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Latest World Bank global total ({pulse.population.year})
                    </p>
                  </>
                ) : (
                  <p className={`mt-3 h-9 animate-pulse rounded-lg ${light ? 'bg-slate-900/10' : 'bg-white/10'}`} aria-busy="true" />
                )}
              </article>

              <article className="py-5 md:px-6">
                <p className={`text-xs font-semibold ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                  Global Economic Output (GDP)
                </p>
                {pulse?.gdp ? (
                  <>
                    <p className={`mt-2 font-mono text-3xl font-bold tabular-nums ${light ? 'text-slate-950' : 'text-cyan-100'}`}>
                      {formatCount(pulse.gdp.value, true)}
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Combined global GDP in US dollars ({pulse.gdp.year})
                    </p>
                  </>
                ) : (
                  <p className={`mt-3 h-9 animate-pulse rounded-lg ${light ? 'bg-slate-900/10' : 'bg-white/10'}`} aria-busy="true" />
                )}
              </article>

              <article className="py-5 md:pl-6">
                <p className={`text-xs font-semibold ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                  Global Economy Headlines
                </p>
                {pulse ? (
                  <>
                    <p className={`mt-2 font-mono text-3xl font-bold tabular-nums ${light ? 'text-slate-950' : 'text-cyan-100'}`}>
                      {pulse.headlines.length} stories
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Updated recently from international publishers
                    </p>
                  </>
                ) : (
                  <p className={`mt-3 h-9 animate-pulse rounded-lg ${light ? 'bg-slate-900/10' : 'bg-white/10'}`} aria-busy="true" />
                )}
              </article>
            </div>

            {pulseError && (
              <p className={`mt-4 text-sm ${light ? 'text-amber-800' : 'text-amber-200'}`}>{pulseError}</p>
            )}

            {pulse && pulse.headlines.length > 0 && (
              <div className="mt-6">
                <div className="mb-3 flex items-center gap-2">
                  <Newspaper className={`h-4 w-4 ${light ? 'text-cyan-700' : 'text-cyan-300'}`} aria-hidden="true" />
                  <h3 className={`font-display text-sm font-semibold ${light ? 'text-slate-900' : 'text-slate-100'}`}>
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
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                            </div>
                          </a>
                        ) : (
                          <div>
                            <p className={`text-sm font-medium leading-snug ${light ? 'text-slate-900' : 'text-slate-100'}`}>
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

        {/* Plain-Language Data Sources & Freshness */}
        <section
          id="sources"
          className="mx-auto max-w-6xl scroll-mt-[calc(var(--safe-top)+5.25rem)] px-5 pb-16 sm:pb-20"
          aria-label="Data sources and freshness"
        >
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
                light ? 'text-slate-800' : 'text-slate-200/95'
              }`}
            >
              Every number on the map comes from an open public dataset—never invented—so you can
              always check where a statistic came from and when it was recorded.
            </p>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SOURCES.map((source) => (
              <div
                key={source.name}
                className="liquid-glass-card rounded-2xl p-5"
              >
                <div className={`font-display text-sm font-bold ${light ? 'text-slate-950' : 'text-white'}`}>
                  {source.name}
                </div>
                <div
                  className={`mt-0.5 text-xs font-semibold ${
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
            ))}
          </div>
        </section>

        {/* Bottom Prominent Liquid Glass Call-to-Action Banner */}
        <section className="mx-auto max-w-6xl px-5 pb-16" aria-label="Launch the interactive atlas">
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
                className="glass-interactive group inline-flex min-h-[62px] w-full sm:w-auto items-center justify-center gap-3.5 rounded-2xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-10 py-4.5 sm:px-12 sm:py-5 font-display text-lg sm:text-xl font-bold text-slate-950 shadow-[0_18px_46px_-8px_rgba(34,211,238,0.65)] ring-1 ring-white/50 hover:-translate-y-0.5 hover:from-cyan-200 hover:to-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 whitespace-nowrap"
              >
                <Globe2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Open the Atlas</span>
                <ArrowRight
                  className="h-6 w-6 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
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

      <footer className={`relative z-10 liquid-glass-nav border-t border-b-0 px-5 py-8 ${light ? 'border-slate-900/10' : 'border-white/10'}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className={`font-display text-sm font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
              LEFATSHE.WORLD
            </p>
            <p className={`mt-1 max-w-xl text-xs leading-relaxed ${light ? 'text-slate-700' : 'text-slate-300'}`}>
              Interactive world data atlas powered by open public data from the World Bank,
              WHO, IMF, UN, Radio Browser, Wikipedia, Open-Meteo, NASA EONET, GDACS, and USGS.
            </p>
          </div>
          <BuiltByCredit onLight={light} />
        </div>
      </footer>
    </div>
  );
}
