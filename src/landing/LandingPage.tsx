import { useEffect, useState, type MouseEvent } from 'react';
import { Moon, Satellite, Sun } from 'lucide-react';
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

const SOURCES = [
  { name: 'World Bank', cadence: 'Annual observations. Catalog updates through the year.' },
  { name: 'Google News RSS', cadence: 'Headlines as the feed publishes them. Cached about 10 minutes.' },
  { name: 'Wikipedia', cadence: 'Article summary at request time. Cached with the dossier for a few hours.' },
  { name: 'Frankfurter / ECB', cadence: 'ECB reference rates, typically each business day.' },
  { name: 'Open-Meteo', cadence: 'Current weather at the capital coordinates.' },
  { name: 'NASA EONET, GDACS, USGS', cadence: 'Open hazards. Cached a few minutes.' },
  { name: 'Oxford Insights AI readiness', cadence: 'Bundled benchmark, year on the legend. Not a live feed.' },
];

function formatCount(value: number, money = false): string {
  const prefix = money ? '$' : '';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${prefix}${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${prefix}${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${prefix}${(value / 1e6).toFixed(1)}M`;
  return `${prefix}${value.toLocaleString('en-US')}`;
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

  const handleSpaClick = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateClientRoute(href);
  };

  useEffect(() => {
    document.documentElement.dataset.page = 'landing';
    return () => {
      delete document.documentElement.dataset.page;
    };
  }, []);

  useEffect(() => {
    document.title = 'LEFATSHE.WORLD — Africa-first live atlas';
    const previous = document.querySelector('meta[name="description"]')?.getAttribute('content');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        'LEFATSHE.WORLD is an Africa-first atlas of public World Bank, news, weather, and hazard data. No account. Open the atlas.'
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
        setPulseError('The live snapshot did not load. The atlas still opens.');
      });
    return () => controller.abort();
  }, []);

  const primaryHref = atlasHref(theme);
  const drcHref = atlasHref(
    theme,
    'country=COD&tab=ai-trends&metric=population&region=global&projection=3d'
  );

  return (
    <div
      className={`min-h-[100dvh] transition-colors duration-300 ${
        light ? 'bg-[#EEF4FB] text-slate-900' : 'bg-[#070B14] text-slate-100'
      }`}
    >
      <main>
        <section className="relative min-h-[100svh]">
          <LandingAtlasBackdrop theme={theme} />
          <div className="pointer-events-none relative z-10 flex min-h-[100svh] flex-col">
            <header className="pointer-events-auto mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-5">
              <a
                href="/"
                onClick={handleSpaClick('/')}
                className={`font-display text-sm font-bold tracking-wide ${light ? 'text-slate-950' : 'text-white'}`}
              >
                LEFATSHE<span className={light ? 'text-cyan-700' : 'text-cyan-300'}>.WORLD</span>
              </a>
              <a
                href={primaryHref}
                onClick={handleSpaClick(primaryHref)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${
                  light
                    ? 'border-cyan-700/35 bg-cyan-500/20 text-slate-950 hover:bg-cyan-400/35'
                    : 'border-cyan-300/35 bg-cyan-400/18 text-cyan-50 hover:bg-cyan-400/28'
                }`}
              >
                Open the atlas
              </a>
            </header>
            <div className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-16 pt-4">
              <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${light ? 'text-cyan-800' : 'text-cyan-300'}`}>
                Africa-first public atlas
              </p>
              <h1 className={`mt-3 max-w-xl font-display text-4xl font-bold leading-tight sm:text-5xl ${light ? 'text-slate-950' : 'text-white'}`}>
                A live map of countries, built from public data.
              </h1>
              <p className={`mt-4 max-w-xl text-base leading-relaxed ${light ? 'text-slate-800' : 'text-slate-200'}`}>
                LEFATSHE.WORLD opens on Africa and reaches the rest of the world. Population, GDP,
                labour, weather, hazards, and headlines come from public feeds. Briefings are
                assembled from those sources, with the year and the link beside the number.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href={primaryHref}
                  onClick={handleSpaClick(primaryHref)}
                  className="rounded-full bg-cyan-300 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
                >
                  Open the atlas
                </a>
                <a
                  href={drcHref}
                  onClick={handleSpaClick(drcHref)}
                  className={`rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${
                    light
                      ? 'border-slate-900/20 bg-white/75 text-slate-900 hover:border-cyan-700/40 hover:bg-white'
                      : 'border-white/20 bg-slate-950/45 text-slate-100 hover:border-cyan-300/50 hover:bg-slate-900/60'
                  }`}
                >
                  DR Congo, 3D
                </a>
              </div>
              <div
                role="radiogroup"
                aria-label="Map appearance"
                data-testid="landing-appearance"
                className={`mt-6 inline-flex w-fit rounded-full border p-1 ${
                  light ? 'border-slate-900/15 bg-white/80' : 'border-white/15 bg-slate-950/60'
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
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                        selected
                          ? 'bg-cyan-300 text-slate-950'
                          : light
                            ? 'text-slate-800 hover:bg-slate-900/5'
                            : 'text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <BuiltByCredit className="mt-5" onLight={light} />
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-14 sm:grid-cols-3" aria-label="What the atlas does">
          {[
            ['Search any country', 'Type a name, jump to a sector or the AI tab, and keep the link.'],
            ['Compare on the same scale', 'World Bank units stay next to the year they were observed.'],
            ['Read a sourced brief', 'Headlines, indicators, and a Wikipedia lead. Not a generated essay.'],
          ].map(([title, body]) => (
            <article
              key={title}
              className={`rounded-2xl border p-4 ${
                light
                  ? 'border-slate-900/10 bg-white/80 shadow-sm'
                  : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <h2 className={`font-display text-base font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
                {title}
              </h2>
              <p className={`mt-2 text-sm leading-relaxed ${light ? 'text-slate-700' : 'text-slate-300'}`}>
                {body}
              </p>
            </article>
          ))}
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-14" aria-label="Live public snapshot">
          <h2 className={`font-display text-2xl font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
            Live snapshot
          </h2>
          <p className={`mt-1 text-sm ${light ? 'text-slate-600' : 'text-slate-400'}`}>
            World totals are the World Bank aggregate. Headlines are the latest Google News RSS items for an Africa economy query.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <article
              className={`rounded-2xl border p-4 ${
                light ? 'border-slate-900/10 bg-white/85 shadow-sm' : 'border-white/10 bg-slate-950/60'
              }`}
            >
              <p className={`text-xs uppercase tracking-wide ${light ? 'text-slate-500' : 'text-slate-400'}`}>
                World population
              </p>
              {pulse?.population ? (
                <>
                  <p className={`mt-2 font-mono text-2xl ${light ? 'text-cyan-800' : 'text-cyan-100'}`}>
                    {formatCount(pulse.population.value)}
                  </p>
                  <p className={`mt-1 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                    World Bank SP.POP.TOTL · {pulse.population.year}
                  </p>
                </>
              ) : (
                <p className={`mt-3 h-8 animate-pulse rounded ${light ? 'bg-slate-900/10' : 'bg-white/10'}`} aria-busy="true" />
              )}
            </article>
            <article
              className={`rounded-2xl border p-4 ${
                light ? 'border-slate-900/10 bg-white/85 shadow-sm' : 'border-white/10 bg-slate-950/60'
              }`}
            >
              <p className={`text-xs uppercase tracking-wide ${light ? 'text-slate-500' : 'text-slate-400'}`}>
                World GDP
              </p>
              {pulse?.gdp ? (
                <>
                  <p className={`mt-2 font-mono text-2xl ${light ? 'text-cyan-800' : 'text-cyan-100'}`}>
                    {formatCount(pulse.gdp.value, true)}
                  </p>
                  <p className={`mt-1 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                    World Bank NY.GDP.MKTP.CD · {pulse.gdp.year}
                  </p>
                </>
              ) : (
                <p className={`mt-3 h-8 animate-pulse rounded ${light ? 'bg-slate-900/10' : 'bg-white/10'}`} aria-busy="true" />
              )}
            </article>
            <article
              className={`rounded-2xl border p-4 ${
                light ? 'border-slate-900/10 bg-white/85 shadow-sm' : 'border-white/10 bg-slate-950/60'
              }`}
            >
              <p className={`text-xs uppercase tracking-wide ${light ? 'text-slate-500' : 'text-slate-400'}`}>
                Headlines returned
              </p>
              {pulse ? (
                <>
                  <p className={`mt-2 font-mono text-2xl ${light ? 'text-cyan-800' : 'text-cyan-100'}`}>
                    {pulse.headlines.length}
                  </p>
                  <p className={`mt-1 text-xs ${light ? 'text-slate-600' : 'text-slate-400'}`}>
                    Google News RSS items in this response
                    {pulse.fetchedAt ? ` · fetched ${new Date(pulse.fetchedAt).toLocaleString()}` : ''}
                  </p>
                </>
              ) : (
                <p className={`mt-3 h-8 animate-pulse rounded ${light ? 'bg-slate-900/10' : 'bg-white/10'}`} aria-busy="true" />
              )}
            </article>
          </div>
          {pulseError && (
            <p className={`mt-3 text-sm ${light ? 'text-amber-800' : 'text-amber-200'}`}>{pulseError}</p>
          )}
          {pulse && pulse.headlines.length > 0 && (
            <ul className="mt-4 space-y-2">
              {pulse.headlines.map((item) => (
                <li key={item.title} className={`text-sm ${light ? 'text-slate-800' : 'text-slate-200'}`}>
                  {item.link ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`hover:underline ${light ? 'hover:text-cyan-700' : 'hover:text-cyan-200'}`}
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                  <span className={light ? 'text-slate-500' : 'text-slate-400'}>
                    {' '}
                    · {item.sourceName}
                    {item.publishedAt ? ` · ${item.publishedAt}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16" aria-label="Data sources and freshness">
          <h2 className={`font-display text-2xl font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
            Sources, and how fresh they are
          </h2>
          <ul
            className={`mt-4 rounded-2xl border ${
              light
                ? 'divide-y divide-slate-900/10 border-slate-900/10 bg-white/80'
                : 'divide-y divide-white/10 border-white/10'
            }`}
          >
            {SOURCES.map((source) => (
              <li key={source.name} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                <span className={`font-medium ${light ? 'text-cyan-800' : 'text-cyan-100'}`}>
                  {source.name}
                </span>
                <span className={`text-sm ${light ? 'text-slate-700' : 'text-slate-300'}`}>
                  {source.cadence}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className={`border-t px-5 py-8 ${light ? 'border-slate-900/10' : 'border-white/10'}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className={`font-display text-sm font-semibold ${light ? 'text-slate-950' : 'text-white'}`}>
              LEFATSHE.WORLD
            </p>
            <p className={`mt-1 max-w-xl text-xs leading-relaxed ${light ? 'text-slate-600' : 'text-slate-400'}`}>
              World Bank, Wikipedia, Google News RSS, Frankfurter, Open-Meteo, NASA EONET, GDACS, and USGS.
              AI readiness on the map is a bundled annual benchmark.
            </p>
          </div>
          <BuiltByCredit onLight={light} />
        </div>
      </footer>
    </div>
  );
}
