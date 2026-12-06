import { useMemo, useState } from 'react';
import {
  Droplets,
  ExternalLink,
  HeartHandshake,
  Leaf,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  CountryFullIndicators,
  CountryHumanInterestData,
  CountryMetadata,
  HumanInterestCategory,
} from '../types/atlas';
import { motion } from 'motion/react';
import {
  DATA_NA_LABEL,
  formatCompactNumber,
  formatPercent,
  formatYears,
  slugifyCountryName,
} from '../utils/atlasMath';
import {
  METRIC_CARD_LAYOUT_TRANSITION,
  getTabMetricSlotIds,
} from '../utils/drawerMetricLayout';

interface HumanInterestTabProps {
  country: CountryMetadata;
  indicators: CountryFullIndicators | null;
  indicatorsLoading: boolean;
  humanInterest: CountryHumanInterestData | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const STORY_CATEGORIES: Array<'All' | HumanInterestCategory> = [
  'All',
  'Humanitarian & Relief',
  'Climate & Nature',
  'Culture & Heritage',
  'Health & Youth',
  'Civic & Society',
];

function getProgressTone(pct: number | null, inverted = false): {
  barClass: string;
  label: string;
} {
  if (pct === null || !Number.isFinite(pct)) {
    return { barClass: 'bg-slate-400', label: 'No data' };
  }
  const effective = inverted ? 100 - pct : pct;
  if (effective >= 80) return { barClass: 'bg-emerald-500', label: 'Strong' };
  if (effective >= 55) return { barClass: 'bg-cyan-500', label: 'Moderate' };
  if (effective >= 35) return { barClass: 'bg-amber-500', label: 'Developing' };
  return { barClass: 'bg-rose-500', label: 'Priority Need' };
}

function getCategoryBadge(cat: HumanInterestCategory): string {
  switch (cat) {
    case 'Humanitarian & Relief':
      return 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30';
    case 'Climate & Nature':
      return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30';
    case 'Culture & Heritage':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30';
    case 'Health & Youth':
      return 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/30';
    default:
      return 'bg-violet-500/15 text-violet-800 dark:text-violet-300 border-violet-500/30';
  }
}

export function HumanInterestTab({
  country,
  indicators,
  indicatorsLoading,
  humanInterest,
  loading,
  error,
  onRefresh,
}: HumanInterestTabProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | HumanInterestCategory>('All');

  const water = indicators?.['SH.H2O.BASW.ZS']?.latest ?? null;
  const sanitation = indicators?.['SH.STA.BASS.ZS']?.latest ?? null;
  const electricity = indicators?.['EG.ELC.ACCS.ZS']?.latest ?? null;
  const literacy = indicators?.['SE.ADT.LITR.ZS']?.latest ?? null;
  const womenParl = indicators?.['SG.GEN.PARL.ZS']?.latest ?? null;
  const forest = indicators?.['AG.LND.FRST.ZS']?.latest ?? null;
  const undernourish = indicators?.['SN.ITK.DEFC.ZS']?.latest ?? null;
  const foodSecurityPct =
    undernourish && Number.isFinite(undernourish.value)
      ? Math.max(0, Math.min(100, 100 - undernourish.value))
      : null;

  const lifeExp = indicators?.['SP.DYN.LE00.IN']?.latest ?? null;
  const infantMort = indicators?.['SP.DYN.IMRT.IN']?.latest ?? null;
  const gini = indicators?.['SI.POV.GINI']?.latest ?? null;
  const netMigration = indicators?.['SM.POP.NETM']?.latest ?? null;

  const wellbeingBars = [
    {
      id: 'water',
      label: 'Basic Drinking Water Access',
      value: water?.value ?? null,
      year: water?.year ?? null,
      unit: '%',
      note: 'WHO / UNICEF JMP',
    },
    {
      id: 'sanitation',
      label: 'Basic Sanitation Services',
      value: sanitation?.value ?? null,
      year: sanitation?.year ?? null,
      unit: '%',
      note: 'WHO / UNICEF JMP',
    },
    {
      id: 'electricity',
      label: 'Household Electricity Access',
      value: electricity?.value ?? null,
      year: electricity?.year ?? null,
      unit: '%',
      note: 'World Bank SE4ALL',
    },
    {
      id: 'food-security',
      label: 'Food Security (Population Adequately Nourished)',
      value: foodSecurityPct,
      year: undernourish?.year ?? null,
      unit: '%',
      note: 'FAO / World Bank',
    },
    {
      id: 'literacy',
      label: 'Adult Literacy Rate (Ages 15+)',
      value: literacy?.value ?? null,
      year: literacy?.year ?? null,
      unit: '%',
      note: 'UNESCO UIS',
    },
    {
      id: 'women-parl',
      label: 'Women in National Parliament',
      value: womenParl?.value ?? null,
      year: womenParl?.year ?? null,
      unit: '%',
      note: 'Inter-Parliamentary Union',
    },
    {
      id: 'forest',
      label: 'Forest & Natural Habitat Cover',
      value: forest?.value ?? null,
      year: forest?.year ?? null,
      unit: '%',
      note: 'FAO Forest Assessment',
    },
  ];

  const filteredStories = useMemo(() => {
    const all = humanInterest?.stories ?? [];
    if (selectedCategory === 'All') return all;
    return all.filter((s) => s.category === selectedCategory);
  }, [humanInterest?.stories, selectedCategory]);

  const iso2Lower = country.cca2.toLowerCase();
  const iso3Upper = country.cca3.toUpperCase();
  const iso3Lower = country.cca3.toLowerCase();
  const slug = slugifyCountryName(country.name);

  const portals = [
    {
      name: 'UN OCHA ReliefWeb',
      desc: 'Live humanitarian alerts, situation reports & disaster response',
      url: `https://reliefweb.int/country/${iso3Lower}`,
    },
    {
      name: 'UNESCO Heritage & Culture',
      desc: 'World Heritage sites, cultural preservation & education metrics',
      url: `https://whc.unesco.org/en/statesparties/${iso2Lower}`,
    },
    {
      name: 'UNHCR Refugee Data',
      desc: 'Displacement statistics, asylum & community protection data',
      url: `https://www.unhcr.org/refugee-statistics/download/?url=2bxU2f`,
    },
    {
      name: 'WHO Country Health Profile',
      desc: 'Public health outcomes, vaccination & universal health coverage',
      url: `https://data.who.int/countries/${country.ccn3 || iso3Upper}`,
    },
    {
      name: 'Climate Watch & Nature',
      desc: 'Climate vulnerability, biodiversity & national adaptation targets',
      url: `https://www.climatewatchdata.org/countries/${iso3Upper}`,
    },
    {
      name: 'Our World in Data',
      desc: 'Human development, poverty reduction & living-standard trends',
      url: `https://ourworldindata.org/country/${slug}`,
    },
  ];

  return (
    <div className="space-y-5" data-testid="human-interest-tab-panel">
      {/* 1. Headline Human Well-Being Cards */}
      <section className="content-surface rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <HeartHandshake className="h-4 w-4 text-rose-500" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Human Well-Being &amp; Quality of Life
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Live public human-development, health, equality, and displacement benchmarks for{' '}
              {country.name} (World Bank, WHO, UNESCO, FAO &amp; UNHCR).
            </p>
          </div>
        </div>

        {(() => {
          const hiSlots = getTabMetricSlotIds('human-interest');
          return (
        <motion.div
          layout
          transition={METRIC_CARD_LAYOUT_TRANSITION}
          data-testid="human-interest-metric-grid"
          className="mt-3.5 grid grid-cols-2 gap-2.5"
        >
          <motion.div
            layout
            layoutId={hiSlots[0]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <Sparkles className="h-3 w-3 text-emerald-500" aria-hidden="true" />
              <span>Life Expectancy</span>
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              {indicatorsLoading && !lifeExp ? '…' : formatYears(lifeExp?.value)}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {lifeExp ? `UN Pop. Div. / WHO · Collected ${lifeExp.year}` : `Checked: UN Pop. Div. / WHO`}
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={hiSlots[1]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <ShieldAlert className="h-3 w-3 text-amber-500" aria-hidden="true" />
              <span>Infant Mortality</span>
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              {indicatorsLoading && !infantMort
                ? '…'
                : infantMort && Number.isFinite(infantMort.value)
                  ? `${infantMort.value.toFixed(1)}`
                  : DATA_NA_LABEL}
              {infantMort && (
                <span className="ml-1 text-[10.5px] font-normal text-slate-500 dark:text-slate-400">
                  / 1,000 births
                </span>
              )}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {infantMort ? `UN IGME / WHO · Collected ${infantMort.year}` : `Checked: UN IGME / WHO`}
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={hiSlots[2]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <Users className="h-3 w-3 text-cyan-500" aria-hidden="true" />
              <span>Income Inequality (Gini)</span>
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              {indicatorsLoading && !gini
                ? '…'
                : gini && Number.isFinite(gini.value)
                  ? `${gini.value.toFixed(1)}`
                  : DATA_NA_LABEL}
              {gini && (
                <span className="ml-1 text-[10.5px] font-normal text-slate-500 dark:text-slate-400">
                  / 100
                </span>
              )}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {gini ? `World Bank PIP · Collected ${gini.year}` : `Checked: World Bank PIP`}
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={hiSlots[3]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <HeartHandshake className="h-3 w-3 text-rose-500" aria-hidden="true" />
              <span>Net Migration Flow</span>
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-slate-950 dark:text-white tabular-nums">
              {indicatorsLoading && !netMigration
                ? '…'
                : netMigration
                  ? `${netMigration.value > 0 ? '+' : netMigration.value < 0 ? '-' : ''}${formatCompactNumber(Math.abs(netMigration.value))}`
                  : DATA_NA_LABEL}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {netMigration ? `UN Pop. Div. · Collected ${netMigration.year}` : `Checked: UN Pop. Div.`}
            </motion.div>
          </motion.div>
        </motion.div>
          );
        })()}

        {/* Visual Progress Gauges */}
        <div className="mt-4 space-y-2.5 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Droplets className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Essential Living Standards &amp; Ecological Gauges</span>
            </span>
            <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
              0–100% scale
            </span>
          </div>

          {wellbeingBars.map((bar) => {
            const tone = getProgressTone(bar.value);
            const widthPct = bar.value !== null ? Math.max(3, Math.min(100, bar.value)) : 0;
            return (
              <div key={bar.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {bar.label}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[11.5px] font-semibold text-slate-950 dark:text-white tabular-nums">
                      {bar.value !== null ? formatPercent(bar.value, 1) : 'N/A'}
                    </span>
                    {bar.value !== null && (
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        · {tone.label}
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${tone.barClass}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span>{bar.note}</span>
                  <span className="font-mono tabular-nums">{bar.year ?? 'Pending'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Live Human-Interest Dispatches (UN OCHA ReliefWeb + Public RSS) */}
      <section className="content-surface rounded-2xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Leaf className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Live Human-Interest &amp; Community Dispatches
              </h3>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {humanInterest?.sources?.length
                ? `Live feeds: ${humanInterest.sources.map((s) => s.title).join(' · ')}`
                : `Humanitarian, climate, heritage & civic coverage for ${country.name}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{loading ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>

        {/* Category Filter Strip */}
        <div
          role="group"
          aria-label="Filter human-interest stories by category"
          className="mt-3 flex flex-wrap gap-1"
        >
          {STORY_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                  active
                    ? 'border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-50'
                    : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}

        {loading && !humanInterest ? (
          <div className="mt-3 space-y-2">
            <div className="h-16 w-full animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/70" />
            <div className="h-16 w-full animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            <div className="h-16 w-full animate-pulse rounded-xl bg-slate-200/60 dark:bg-slate-800/50" />
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/40 p-3 text-center text-xs text-slate-600 dark:text-slate-400">
            No dispatches found for &ldquo;{selectedCategory}&rdquo;.{' '}
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className="font-medium text-cyan-700 dark:text-cyan-300 underline"
              >
                Show all stories
              </button>
            )}
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {filteredStories.map((story) => (
              <article
                key={story.id}
                className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-display text-xs font-semibold leading-snug text-slate-950 dark:text-white">
                    {story.title}
                  </h4>
                  <span
                    className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${getCategoryBadge(
                      story.category
                    )}`}
                  >
                    {story.category}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {story.summary}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                  <span>
                    {story.sourceName}
                    {story.publishedAt
                      ? ` · ${new Date(story.publishedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}`
                      : ''}
                  </span>
                  {story.url && (
                    <a
                      href={story.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-cyan-700 dark:text-cyan-300 hover:underline shrink-0"
                    >
                      <span>Open Report</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. Direct Open Humanitarian, Cultural & Climate Portals */}
      <section className="content-surface rounded-2xl p-4">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
          Direct Public Portals for {country.name}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {portals.map((p) => (
            <a
              key={p.name}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-interactive group flex items-start justify-between gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/45 p-2.5 hover:border-cyan-500/40"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-cyan-700 dark:group-hover:text-cyan-300">
                  {p.name}
                </div>
                <p className="mt-0.5 text-[10.5px] leading-snug text-slate-600 dark:text-slate-400">
                  {p.desc}
                </p>
              </div>
              <ExternalLink
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-cyan-500"
                aria-hidden="true"
              />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
