import { useEffect, useState } from 'react';
import { BuiltByCredit } from '../components/BuiltByCredit';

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

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
        <a href="/" className="font-display text-sm font-bold tracking-wide">
          LEFATSHE<span className="text-cyan-300">.WORLD</span>
        </a>
        <a
          href="/atlas"
          className="rounded-full border border-cyan-300/40 bg-cyan-400/15 px-4 py-2 text-sm font-semibold text-cyan-50 hover:bg-cyan-400/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          Open the atlas
        </a>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 md:grid-cols-[1.15fr_0.85fr] md:pt-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
              Africa-first public atlas
            </p>
            <h1 className="mt-3 max-w-xl font-display text-4xl font-bold leading-tight text-white sm:text-5xl">
              A live map of countries, built from public data.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
              LEFATSHE.WORLD opens on Africa and reaches the rest of the world. Population, GDP,
              labour, weather, hazards, and headlines come from public feeds. Briefings are
              assembled from those sources, with the year and the link beside the number.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="/atlas"
                className="rounded-full bg-cyan-300 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
              >
                Open the atlas
              </a>
              <a
                href="/atlas?country=COD&tab=ai-trends&metric=population&region=global&projection=3d"
                className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-semibold text-slate-100 hover:border-cyan-300/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                DR Congo, 3D
              </a>
            </div>
            <BuiltByCredit className="mt-5" />
          </div>
          <div className="flex justify-center" aria-hidden="true">
            <div className="landing-globe relative h-64 w-64 sm:h-80 sm:w-80">
              <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_32%_30%,#a5f3fc_0%,#0891b2_28%,#0f2744_58%,#070B14_78%)] shadow-[0_0_80px_rgba(34,211,238,0.22)]" />
              <div className="landing-globe-lines absolute inset-3 rounded-full border border-cyan-100/20" />
              <div className="absolute inset-0 rounded-full bg-[repeating-linear-gradient(90deg,transparent,transparent_18px,rgba(224,242,254,0.14)_19px),repeating-linear-gradient(0deg,transparent,transparent_18px,rgba(224,242,254,0.12)_19px)] opacity-70 [mask-image:radial-gradient(circle,black_60%,transparent_72%)]" />
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-14 sm:grid-cols-3" aria-label="What the atlas does">
          {[
            ['Search any country', 'Type a name, jump to a sector or the AI tab, and keep the link.'],
            ['Compare on the same scale', 'World Bank units stay next to the year they were observed.'],
            ['Read a sourced brief', 'Headlines, indicators, and a Wikipedia lead. Not a generated essay.'],
          ].map(([title, body]) => (
            <article key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <h2 className="font-display text-base font-semibold text-white">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{body}</p>
            </article>
          ))}
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-14" aria-label="Live public snapshot">
          <h2 className="font-display text-2xl font-semibold text-white">Live snapshot</h2>
          <p className="mt-1 text-sm text-slate-400">
            World totals are the World Bank aggregate. Headlines are the latest Google News RSS items for an Africa economy query.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">World population</p>
              {pulse?.population ? (
                <>
                  <p className="mt-2 font-mono text-2xl text-cyan-100">{formatCount(pulse.population.value)}</p>
                  <p className="mt-1 text-xs text-slate-400">World Bank SP.POP.TOTL · {pulse.population.year}</p>
                </>
              ) : (
                <p className="mt-3 h-8 animate-pulse rounded bg-white/10" aria-busy="true" />
              )}
            </article>
            <article className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">World GDP</p>
              {pulse?.gdp ? (
                <>
                  <p className="mt-2 font-mono text-2xl text-cyan-100">{formatCount(pulse.gdp.value, true)}</p>
                  <p className="mt-1 text-xs text-slate-400">World Bank NY.GDP.MKTP.CD · {pulse.gdp.year}</p>
                </>
              ) : (
                <p className="mt-3 h-8 animate-pulse rounded bg-white/10" aria-busy="true" />
              )}
            </article>
            <article className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Headlines returned</p>
              {pulse ? (
                <>
                  <p className="mt-2 font-mono text-2xl text-cyan-100">{pulse.headlines.length}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Google News RSS items in this response
                    {pulse.fetchedAt ? ` · fetched ${new Date(pulse.fetchedAt).toLocaleString()}` : ''}
                  </p>
                </>
              ) : (
                <p className="mt-3 h-8 animate-pulse rounded bg-white/10" aria-busy="true" />
              )}
            </article>
          </div>
          {pulseError && <p className="mt-3 text-sm text-amber-200">{pulseError}</p>}
          {pulse && pulse.headlines.length > 0 && (
            <ul className="mt-4 space-y-2">
              {pulse.headlines.map((item) => (
                <li key={item.title} className="text-sm text-slate-200">
                  {item.link ? (
                    <a href={item.link} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-200 hover:underline">
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                  <span className="text-slate-400">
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
          <h2 className="font-display text-2xl font-semibold text-white">Sources, and how fresh they are</h2>
          <ul className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10">
            {SOURCES.map((source) => (
              <li key={source.name} className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                <span className="font-medium text-cyan-100">{source.name}</span>
                <span className="text-sm text-slate-300">{source.cadence}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-white/10 px-5 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-sm font-semibold text-white">LEFATSHE.WORLD</p>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400">
              World Bank, Wikipedia, Google News RSS, Frankfurter, Open-Meteo, NASA EONET, GDACS, and USGS.
              AI readiness on the map is a bundled annual benchmark.
            </p>
          </div>
          <BuiltByCredit />
        </div>
      </footer>
    </div>
  );
}
