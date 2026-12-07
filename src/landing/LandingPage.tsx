import { useEffect, useState, type ComponentType, type MouseEvent } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CloudLightning,
  Compass,
  ExternalLink,
  GitCompareArrows,
  Globe2,
  Layers,
  Moon,
  Newspaper,
  Radio,
  Satellite,
  Ship,
  Sparkles,
  Sun,
} from 'lucide-react';
import { BuiltByCredit } from '../components/BuiltByCredit';
import type { VisualTheme } from '../types/atlas';
import { navigateClientRoute } from '../utils/atlasRoute';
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
  badge: string;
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
    badge: 'All Countries',
    description:
      'Tap any nation on the map to explore its economy, population, jobs, inflation, health, capital weather, and history—with the source and year right beside every figure.',
    ctaLabel: 'Explore country profiles',
    Icon: Compass,
    accentDark: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/25',
    accentLight: 'text-cyan-800 bg-cyan-500/12 border-cyan-600/25',
  },
  {
    title: '2D Map & Interactive 3D Globe',
    badge: '12 Data Layers',
    description:
      'Switch effortlessly between a flat atlas and a smooth 3D globe in Dark, Light, or NASA Satellite view. Color the map by GDP, growth, youth share, AI readiness, or clean energy.',
    query: 'projection=3d',
    ctaLabel: 'Launch the 3D globe',
    Icon: Globe2,
    accentDark: 'text-sky-300 bg-sky-500/15 border-sky-400/25',
    accentLight: 'text-sky-800 bg-sky-500/12 border-sky-600/25',
  },
  {
    title: 'Side-by-Side Country Comparison',
    badge: 'Up to 3 Nations',
    description:
      'Pick up to three countries to compare economic performance, living standards, demographics, and workforce trends side by side on the exact same scale.',
    query: 'panel=compare',
    ctaLabel: 'Open comparison studio',
    Icon: GitCompareArrows,
    accentDark: 'text-amber-300 bg-amber-500/15 border-amber-400/25',
    accentLight: 'text-amber-800 bg-amber-500/12 border-amber-600/25',
  },
  {
    title: 'Industry Deep-Dives & Best Performers',
    badge: '16 Industries',
    description:
      'See which countries lead each industry in export sales, factory output, and industrialization—then drill down into value chains, flagship companies, and real bottlenecks.',
    query: 'panel=industries&sector=manufacturing',
    ctaLabel: 'Explore top industry performers',
    Icon: BarChart3,
    accentDark: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25',
    accentLight: 'text-emerald-800 bg-emerald-500/12 border-emerald-600/25',
  },
  {
    title: 'Global Trade & Subsea Cables',
    badge: '4 Live Networks',
    description:
      'Turn on animated shipping lanes, air cargo routes, rail corridors, and undersea internet cables to see how goods, flights, and data move across regions.',
    query: 'shipping=1&cables=1&region=global',
    ctaLabel: 'See trade & cable routes',
    Icon: Ship,
    accentDark: 'text-indigo-300 bg-indigo-500/15 border-indigo-400/25',
    accentLight: 'text-indigo-800 bg-indigo-500/12 border-indigo-600/25',
  },
  {
    title: 'Live Weather Hazards & Regional TV',
    badge: 'Real-Time Watch',
    description:
      'Track active storms, floods, wildfires, and earthquakes as they happen, and watch live regional news channels in a movable picture-in-picture player.',
    query: 'panel=weather',
    ctaLabel: 'Open live hazard watch',
    Icon: CloudLightning,
    accentDark: 'text-rose-300 bg-rose-500/15 border-rose-400/25',
    accentLight: 'text-rose-800 bg-rose-500/12 border-rose-600/25',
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
    name: 'Google News, ReliefWeb & TV',
    role: 'Regional headlines & broadcasts',
    cadence: 'Current economic, humanitarian, and regional news refreshed throughout the day.',
  },
  {
    name: 'Wikipedia & Oxford Insights',
    role: 'Historical context & AI readiness',
    cadence: 'In-app country background reading plus annual government AI readiness scores.',
  },
];

const QUICK_HIGHLIGHTS = [
  { value: '54 + 190', label: 'African nations upfront, plus every country worldwide' },
  { value: '12 Layers', label: 'Color-coded heatmaps for GDP, jobs, tech & climate' },
  { value: '2D & 3D', label: 'Flat map, interactive 3D globe & NASA satellite view' },
  { value: '100% Free', label: 'No account, no paywall, and easy link sharing' },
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
      delete document.documentElement.dataset.page;
    };
  }, []);

  useEffect(() => {
    document.title = 'LEFATSHE.WORLD — Interactive Africa & World Data Atlas';
    const previous = document.querySelector('meta[name="description"]')?.getAttribute('content');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        'Explore every country through live public data. Compare economies, demographics, trade routes, weather hazards, and regional news on an interactive 2D & 3D map.'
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

  const handleSpaClick = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateClientRoute(href);
  };

  const primaryHref = atlasHref(theme);
  const globeHref = atlasHref(theme, 'projection=3d');
  const compareHref = atlasHref(theme, 'panel=compare');
  const flowsHref = atlasHref(theme, 'shipping=1&cables=1&region=global');

  return (
    <div
      className={`min-h-[100dvh] transition-colors duration-300 ${
        light ? 'bg-[#EEF4FB] text-slate-900' : 'bg-[#070B14] text-slate-100'
      }`}
    >
      {/* Sticky Modern Glass Navigation */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-xl transition-colors ${
          light
            ? 'border-slate-900/10 bg-[#EEF4FB]/80'
            : 'border-white/10 bg-[#070B14]/78'
        }`}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={handleSpaClick('/')}
              className={`inline-flex items-center gap-2.5 font-display text-sm sm:text-base font-bold tracking-wide ${
                light ? 'text-slate-950' : 'text-white'
              }`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                  light
                    ? 'border-cyan-600/30 bg-cyan-500/12 text-cyan-700'
                    : 'border-cyan-400/30 bg-cyan-400/12 text-cyan-300'
                }`}
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                LEFATSHE<span className={light ? 'text-cyan-700' : 'text-cyan-300'}>.WORLD</span>
              </span>
            </a>
            <span
              className={`hidden md:inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                light
                  ? 'border-slate-900/10 bg-white/70 text-slate-600'
                  : 'border-white/10 bg-white/[0.04] text-slate-400'
              }`}
            >
              &ldquo;Lefatshe&rdquo; — The World
            </span>
          </div>

          <nav aria-label="Page sections" className="hidden lg:flex items-center gap-6 text-sm font-medium">
            <a
              href="#features"
              className={light ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'}
            >
              What You Get
            </a>
            <a
              href="#live-pulse"
              className={light ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'}
            >
              Today&rsquo;s Snapshot
            </a>
            <a
              href="#sources"
              className={light ? 'text-slate-700 hover:text-slate-950' : 'text-slate-300 hover:text-white'}
            >
              Data Sources
            </a>
          </nav>

          <a
            href={primaryHref}
            onClick={handleSpaClick(primaryHref)}
            className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-[0_8px_24px_-6px_rgba(34,211,238,0.55)] transition-all hover:-translate-y-0.5 hover:from-cyan-200 hover:to-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <span>Open Atlas</span>
            <ArrowRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
        </div>
      </header>

      <main>
        {/* Spatial Hero Section */}
        <section className="relative overflow-hidden">
          <LandingAtlasBackdrop theme={theme} />

          <div className="relative z-10 mx-auto grid min-h-[calc(100svh-4.25rem)] w-full max-w-6xl items-center gap-10 px-5 py-12 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
            {/* Left Column: Clear Value Proposition & Prominent Open Atlas CTA */}
            <div>
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-wide ${
                  light
                    ? 'border-cyan-700/25 bg-white/85 text-cyan-900 shadow-sm'
                    : 'border-cyan-400/25 bg-slate-950/65 text-cyan-200'
                }`}
              >
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                <span>Africa-First · Global Coverage · Live Public Data</span>
              </div>

              <h1
                className={`mt-5 font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.45rem] ${
                  light ? 'text-slate-950' : 'text-white'
                }`}
              >
                Explore Africa and the world through{' '}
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
                  light ? 'text-slate-700' : 'text-slate-200/95'
                }`}
              >
                See how countries compare at a glance. Explore economies, populations, job markets,
                shipping routes, weather alerts, and local news on one interactive 2D and 3D map—starting
                with Africa and reaching every country on Earth.
              </p>

              {/* Big, Unmistakable Primary Call-to-Action */}
              <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                <a
                  href={primaryHref}
                  onClick={handleSpaClick(primaryHref)}
                  data-testid="landing-open-atlas-cta"
                  className="group inline-flex w-full sm:w-auto items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-8 py-4 sm:px-10 sm:py-[1.125rem] font-display text-base sm:text-lg font-bold text-slate-950 shadow-[0_18px_44px_-8px_rgba(34,211,238,0.62)] ring-1 ring-white/40 transition-all duration-200 hover:-translate-y-0.5 hover:from-cyan-200 hover:via-cyan-300 hover:to-sky-300 hover:shadow-[0_22px_52px_-6px_rgba(56,189,248,0.78)] active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
                >
                  <Globe2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Open Atlas</span>
                  <ArrowRight
                    className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </a>

                <a
                  href="#features"
                  className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border px-5 py-4 text-sm font-semibold transition-colors ${
                    light
                      ? 'border-slate-900/15 bg-white/80 text-slate-800 hover:border-cyan-700/35 hover:bg-white'
                      : 'border-white/15 bg-slate-950/55 text-slate-200 hover:border-cyan-300/40 hover:bg-slate-900/75'
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0 text-cyan-500" aria-hidden="true" />
                  <span>See what&rsquo;s inside</span>
                </a>
              </div>

              <div
                className={`mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium ${
                  light ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  Free &amp; instant — no sign-up
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  Every figure cites its source &amp; year
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  Smooth on phone, tablet &amp; desktop
                </span>
              </div>

              {/* Interactive Map Style Switcher */}
              <div className="mt-7">
                <p
                  className={`mb-2 text-xs font-semibold uppercase tracking-wider ${
                    light ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Preview &amp; launch in your preferred map style
                </p>
                <div
                  role="radiogroup"
                  aria-label="Map appearance"
                  data-testid="landing-appearance"
                  className={`inline-flex flex-wrap rounded-full border p-1 backdrop-blur-md ${
                    light
                      ? 'border-slate-900/15 bg-white/85 shadow-sm'
                      : 'border-white/15 bg-slate-950/65'
                  }`}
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
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                          selected
                            ? 'bg-cyan-300 text-slate-950 shadow-sm'
                            : light
                              ? 'text-slate-700 hover:bg-slate-900/5 hover:text-slate-950'
                              : 'text-slate-200 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <BuiltByCredit className="mt-5" onLight={light} />
            </div>

            {/* Right Column: "What You Get at a Glance" Summary Card + Direct Mode Launchers */}
            <aside
              aria-label="Platform summary at a glance"
              className={`rounded-3xl border p-6 backdrop-blur-xl transition-colors ${
                light
                  ? 'border-slate-900/12 bg-white/88 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.16)]'
                  : 'border-white/12 bg-slate-950/72 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.78)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${
                    light ? 'text-cyan-800' : 'text-cyan-300'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>What&rsquo;s inside the app</span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                    light ? 'bg-slate-900/6 text-slate-700' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Live &amp; Interactive
                </span>
              </div>

              <h2
                className={`mt-2.5 font-display text-xl font-bold leading-snug ${
                  light ? 'text-slate-950' : 'text-white'
                }`}
              >
                One map for economics, people, trade, and live world events.
              </h2>

              <div className="mt-5 grid grid-cols-2 gap-3">
                {QUICK_HIGHLIGHTS.map((stat) => (
                  <div
                    key={stat.value}
                    className={`rounded-2xl border p-3.5 ${
                      light
                        ? 'border-slate-900/10 bg-slate-50/90'
                        : 'border-white/10 bg-white/[0.04]'
                    }`}
                  >
                    <div
                      className={`font-display text-lg font-bold ${
                        light ? 'text-cyan-800' : 'text-cyan-300'
                      }`}
                    >
                      {stat.value}
                    </div>
                    <p
                      className={`mt-1 text-xs leading-snug ${
                        light ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div
                className={`mt-5 border-t pt-4 ${
                  light ? 'border-slate-900/10' : 'border-white/10'
                }`}
              >
                <p
                  className={`text-xs font-medium ${
                    light ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Jump straight into a view:
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <a
                    href={globeHref}
                    onClick={handleSpaClick(globeHref)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      light
                        ? 'border-slate-900/12 bg-white text-slate-800 hover:border-cyan-600/45 hover:text-cyan-900'
                        : 'border-white/12 bg-white/[0.05] text-slate-200 hover:border-cyan-300/45 hover:text-white'
                    }`}
                  >
                    <Globe2 className="h-3.5 w-3.5 text-cyan-500" aria-hidden="true" />
                    <span>3D Globe</span>
                  </a>
                  <a
                    href={compareHref}
                    onClick={handleSpaClick(compareHref)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      light
                        ? 'border-slate-900/12 bg-white text-slate-800 hover:border-amber-600/45 hover:text-amber-900'
                        : 'border-white/12 bg-white/[0.05] text-slate-200 hover:border-amber-300/45 hover:text-white'
                    }`}
                  >
                    <GitCompareArrows className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>Compare Countries</span>
                  </a>
                  <a
                    href={flowsHref}
                    onClick={handleSpaClick(flowsHref)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      light
                        ? 'border-slate-900/12 bg-white text-slate-800 hover:border-emerald-600/45 hover:text-emerald-900'
                        : 'border-white/12 bg-white/[0.05] text-slate-200 hover:border-emerald-300/45 hover:text-white'
                    }`}
                  >
                    <Ship className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    <span>Trade &amp; Cables</span>
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* Clear Summary of Everything You Can Get From the App */}
        <section
          id="features"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:py-20"
          aria-label="What you can get from LEFATSHE.WORLD"
        >
          <div className="max-w-2xl">
            <p
              className={`text-xs font-semibold uppercase tracking-[0.18em] ${
                light ? 'text-cyan-800' : 'text-cyan-300'
              }`}
            >
              Everything in one place
            </p>
            <h2
              className={`mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl ${
                light ? 'text-slate-950' : 'text-white'
              }`}
            >
              What you can do with LEFATSHE.WORLD
            </h2>
            <p
              className={`mt-3 text-base leading-relaxed ${
                light ? 'text-slate-700' : 'text-slate-300'
              }`}
            >
              Instead of digging through dozens of separate spreadsheets and news sites, open any
              region or country to get a clear, plain-language picture of how it works today.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {APP_FEATURES.map((feature) => {
              const Icon = feature.Icon;
              const target = atlasHref(theme, feature.query);
              return (
                <a
                  key={feature.title}
                  href={target}
                  onClick={handleSpaClick(target)}
                  className={`group flex flex-col justify-between rounded-2xl border p-6 transition-all duration-200 hover:-translate-y-1 ${
                    light
                      ? 'border-slate-900/10 bg-white/90 shadow-sm hover:border-cyan-600/40 hover:shadow-md'
                      : 'border-white/10 bg-white/[0.035] hover:border-cyan-400/35 hover:bg-white/[0.055]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                          light ? feature.accentLight : feature.accentDark
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          light
                            ? 'border-slate-900/10 bg-slate-100 text-slate-700'
                            : 'border-white/10 bg-white/[0.05] text-slate-300'
                        }`}
                      >
                        {feature.badge}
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
                        light ? 'text-slate-700' : 'text-slate-300'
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

        {/* Today's Live Global & Africa Snapshot (Natural Language) */}
        <section
          id="live-pulse"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-16 sm:pb-20"
          aria-label="Live public snapshot"
        >
          <div
            className={`rounded-3xl border p-6 sm:p-8 ${
              light
                ? 'border-slate-900/10 bg-white/85 shadow-sm'
                : 'border-white/10 bg-slate-950/60'
            }`}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] ${
                    light ? 'text-cyan-800' : 'text-cyan-300'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live data preview</span>
                </span>
                <h2
                  className={`mt-1.5 font-display text-2xl font-bold sm:text-3xl ${
                    light ? 'text-slate-950' : 'text-white'
                  }`}
                >
                  Today&rsquo;s global pulse
                </h2>
              </div>
              <p className={`text-xs sm:text-sm ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                Pulled automatically from the World Bank and live Africa economic news feeds.
              </p>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              <article
                className={`rounded-2xl border p-5 ${
                  light ? 'border-slate-900/10 bg-slate-50/90' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <p className={`text-xs font-semibold uppercase tracking-wide ${light ? 'text-slate-500' : 'text-slate-400'}`}>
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

              <article
                className={`rounded-2xl border p-5 ${
                  light ? 'border-slate-900/10 bg-slate-50/90' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <p className={`text-xs font-semibold uppercase tracking-wide ${light ? 'text-slate-500' : 'text-slate-400'}`}>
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

              <article
                className={`rounded-2xl border p-5 ${
                  light ? 'border-slate-900/10 bg-slate-50/90' : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <p className={`text-xs font-semibold uppercase tracking-wide ${light ? 'text-slate-500' : 'text-slate-400'}`}>
                  Live Africa Economy Stories
                </p>
                {pulse ? (
                  <>
                    <p className={`mt-2 font-mono text-3xl font-bold tabular-nums ${light ? 'text-slate-950' : 'text-cyan-100'}`}>
                      {pulse.headlines.length} stories
                    </p>
                    <p className={`mt-1.5 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                      Updated recently from regional &amp; international publishers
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
                  <h3 className={`font-display text-sm font-semibold ${light ? 'text-slate-900' : 'text-slate-200'}`}>
                    Latest headlines across African markets
                  </h3>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {pulse.headlines.map((item) => {
                    const relDate = formatFriendlyDate(item.publishedAt);
                    return (
                      <li
                        key={item.title}
                        className={`rounded-2xl border p-3.5 transition-colors ${
                          light
                            ? 'border-slate-900/10 bg-white hover:border-cyan-600/35'
                            : 'border-white/10 bg-white/[0.025] hover:border-cyan-400/30'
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
                              className={`mt-2 flex items-center justify-between gap-2 text-xs ${
                                light ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              <span className="truncate font-medium">
                                {item.sourceName}
                                {relDate ? ` · ${relDate}` : ''}
                              </span>
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
                            </div>
                          </a>
                        ) : (
                          <div>
                            <p className={`text-sm font-medium leading-snug ${light ? 'text-slate-900' : 'text-slate-100'}`}>
                              {item.title}
                            </p>
                            <p className={`mt-2 text-xs ${light ? 'text-slate-500' : 'text-slate-400'}`}>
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
          className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-16 sm:pb-20"
          aria-label="Data sources and freshness"
        >
          <div className="max-w-2xl">
            <p
              className={`text-xs font-semibold uppercase tracking-[0.18em] ${
                light ? 'text-cyan-800' : 'text-cyan-300'
              }`}
            >
              Transparent &amp; verifiable
            </p>
            <h2
              className={`mt-2 font-display text-2xl font-bold sm:text-3xl ${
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
              Every number on the map comes from an open public dataset—never invented—so you can
              always check where a statistic came from and when it was recorded.
            </p>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SOURCES.map((source) => (
              <div
                key={source.name}
                className={`rounded-2xl border p-4.5 ${
                  light
                    ? 'border-slate-900/10 bg-white/85 shadow-sm'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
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
                    light ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  {source.cadence}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Prominent Call-to-Action Banner */}
        <section className="mx-auto max-w-6xl px-5 pb-16" aria-label="Launch the interactive atlas">
          <div
            className={`relative overflow-hidden rounded-3xl border p-8 sm:p-10 text-center ${
              light
                ? 'border-cyan-600/25 bg-gradient-to-br from-white via-cyan-50/75 to-sky-100/75 shadow-md'
                : 'border-cyan-400/25 bg-gradient-to-br from-slate-900/95 via-[#0B192E] to-slate-950 shadow-2xl'
            }`}
          >
            <h2
              className={`font-display text-2xl font-bold sm:text-3xl ${
                light ? 'text-slate-950' : 'text-white'
              }`}
            >
              Ready to explore the map?
            </h2>
            <p
              className={`mx-auto mt-2.5 max-w-xl text-sm sm:text-base leading-relaxed ${
                light ? 'text-slate-700' : 'text-slate-300'
              }`}
            >
              Start in Africa, switch to any continent or the 3D globe, compare countries side by
              side, and share any view with a single link.
            </p>
            <div className="mt-6 flex justify-center">
              <a
                href={primaryHref}
                onClick={handleSpaClick(primaryHref)}
                className="group inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-cyan-300 via-cyan-400 to-sky-400 px-9 py-4 font-display text-base sm:text-lg font-bold text-slate-950 shadow-[0_16px_42px_-8px_rgba(34,211,238,0.62)] transition-all duration-200 hover:-translate-y-0.5 hover:from-cyan-200 hover:to-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                <Globe2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Open Atlas</span>
                <ArrowRight
                  className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className={`border-t px-5 py-8 ${light ? 'border-slate-900/10' : 'border-white/10'}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className={`font-display text-sm font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
              LEFATSHE.WORLD
            </p>
            <p className={`mt-1 max-w-xl text-xs leading-relaxed ${light ? 'text-slate-600' : 'text-slate-400'}`}>
              Interactive Africa-first world atlas powered by open public data from the World Bank,
              WHO, IMF, UN, Wikipedia, Open-Meteo, NASA EONET, GDACS, and USGS.
            </p>
          </div>
          <BuiltByCredit onLight={light} />
        </div>
      </footer>
    </div>
  );
}
