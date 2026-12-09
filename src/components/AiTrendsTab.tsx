import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BrainCircuit,
  ExternalLink,
  Flame,
  Globe2,
  MapPin,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AI_READINESS_BASELINES } from '../data/globalFlows';
import {
  METRIC_CARD_LAYOUT_TRANSITION,
  getTabMetricSlotIds,
} from '../utils/drawerMetricLayout';
import type {
  CountryAiIntelligence,
  CountryMetadata,
  CountryTrendsSentiment,
  TimeHorizon,
  VisualTheme,
} from '../types/atlas';
import { computeRegionalAiCards } from '../utils/intelligenceUtils';

interface AiTrendsTabProps {
  country: CountryMetadata;
  allCountries: CountryMetadata[];
  visualTheme: VisualTheme;
  horizon: TimeHorizon;
  aiIntel: CountryAiIntelligence | null;
  aiLoading: boolean;
  aiError: string | null;
  trendsData: CountryTrendsSentiment | null;
  trendsLoading: boolean;
  trendsError: string | null;
  onChangeHorizon: (horizon: TimeHorizon) => void;
  onRefreshAi: () => void;
  onRefreshTrends: () => void;
}

const HORIZONS: Array<{ id: TimeHorizon; label: string }> = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: '1y', label: '1y' },
  { id: '5y', label: '5y' },
];

const TREND_CATEGORIES = [
  'All',
  'AI & Automation',
  'Tech & Startups',
  'Industry & Energy',
  'Business & Investment',
  'Digital Infrastructure',
] as const;

export function AiTrendsTab({
  country,
  allCountries,
  visualTheme,
  horizon,
  aiIntel,
  aiLoading,
  aiError,
  trendsData,
  trendsLoading,
  trendsError,
  onChangeHorizon,
  onRefreshAi,
  onRefreshTrends,
}: AiTrendsTabProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const isLight = visualTheme === 'light';
  const baseline = AI_READINESS_BASELINES[country.cca3] ?? null;

  const filteredTopics = useMemo(() => {
    const all = trendsData?.topics ?? [];
    if (selectedCategory === 'All') return all;
    return all.filter((t) => t.category.toLowerCase() === selectedCategory.toLowerCase());
  }, [trendsData?.topics, selectedCategory]);

  const regionalCards = useMemo(
    () => computeRegionalAiCards(allCountries, AI_READINESS_BASELINES, country.isSovereignAfrica ? 'africa' : 'global'),
    [allCountries, country.isSovereignAfrica]
  );

  const readiness = aiIntel?.readinessIndex ?? baseline?.readinessIndex ?? null;
  const internetPct = aiIntel?.infrastructureScore ?? null;
  const mixPublished = aiIntel?.mixPublished === true;
  const categoryMix = aiIntel?.categoryMix ?? {
    consumerPct: 0,
    enterprisePct: 0,
    developerPct: 0,
  };
  const dataYear = aiIntel?.dataYear || (baseline?.year ? String(baseline.year) : '2024');
  const liveAiHeadlineCount = aiIntel?.topUseCases?.length ?? 0;

  const gridStroke = isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.08)';
  const tickColor = isLight ? '#475569' : '#94A3B8';

  const sentimentBadgeClass = (sent: 'positive' | 'neutral' | 'negative') => {
    if (sent === 'positive') {
      return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30';
    }
    if (sent === 'negative') {
      return 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30';
    }
    return 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30';
  };

  const headlineMoodSummary = useMemo(() => {
    const topics = trendsData?.topics ?? [];
    if (topics.length === 0) return null;
    const pos = topics.filter((t) => t.sentiment === 'positive').length;
    const neu = topics.filter((t) => t.sentiment === 'neutral').length;
    const neg = topics.filter((t) => t.sentiment === 'negative').length;
    const total = topics.length;
    return {
      total,
      pos,
      neu,
      neg,
      posPct: Math.round((pos / total) * 100),
      neuPct: Math.round((neu / total) * 100),
      negPct: Math.max(0, 100 - Math.round((pos / total) * 100) - Math.round((neu / total) * 100)),
    };
  }, [trendsData?.topics]);

  return (
    <div className="space-y-5" data-testid="ai-trends-tab-panel">
      {/* MODULE 1: GOVERNMENT AI READINESS & DIGITAL CONNECTIVITY */}
      <section className="content-surface rounded-2xl p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                AI Readiness &amp; Digital Connectivity
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {aiIntel?.takeaway ||
                (readiness !== null
                  ? `${country.name} scores ${readiness.toFixed(1)}/100 on the Oxford Insights Government AI Readiness Index (${dataYear}).`
                  : `Published AI readiness and live AI news coverage for ${country.name}.`)}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshAi}
            disabled={aiLoading}
            className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${aiLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{aiLoading ? 'Updating…' : 'Refresh AI'}</span>
          </button>
        </div>

        {aiError && (
          <div className="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            Showing published benchmark baseline ({aiError})
          </div>
        )}

        {/* 4 Verified AI & Connectivity KPIs (Layout-animated) */}
        {(() => {
          const aiSlots = getTabMetricSlotIds('ai-trends');
          return (
        <motion.div
          layout
          transition={METRIC_CARD_LAYOUT_TRANSITION}
          data-testid="ai-trends-metric-grid"
          className="mt-3.5 grid grid-cols-2 gap-2.5"
        >
          <motion.div
            layout
            layoutId={aiSlots[0]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Gov. AI Readiness Index
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-xl font-semibold text-cyan-800 dark:text-cyan-300 tabular-nums">
              {readiness !== null ? `${readiness.toFixed(1)}` : 'Data not available'}
              {readiness !== null && (
                <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">/ 100</span>
              )}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              Oxford Insights ({dataYear})
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={aiSlots[1]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Internet Connectivity
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-xl font-semibold text-slate-950 dark:text-white tabular-nums">
              {internetPct !== null ? `${internetPct.toFixed(1)}%` : 'Data not available'}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              World Bank / UN ITU
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={aiSlots[2]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Live AI News Signals
            </motion.div>
            <motion.div layout="position" className="mt-1 font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {aiLoading ? 'Loading…' : `${liveAiHeadlineCount} ${liveAiHeadlineCount === 1 ? 'story' : 'stories'}`}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              Google News RSS feed
            </motion.div>
          </motion.div>

          <motion.div
            layout
            layoutId={aiSlots[3]}
            transition={METRIC_CARD_LAYOUT_TRANSITION}
            style={{ borderRadius: 12 }}
            data-metric-layout-card="true"
            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/55 p-3"
          >
            <motion.div layout="position" className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Capital &amp; Subregion
            </motion.div>
            <motion.div layout="position" className="mt-1 text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
              {aiIntel?.regionalHubs && aiIntel.regionalHubs.length > 0
                ? aiIntel.regionalHubs.join(' · ')
                : country.capital || country.subregion}
            </motion.div>
            <motion.div layout="position" className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              {country.africaSubregion ?? country.subregion}
            </motion.div>
          </motion.div>
        </motion.div>
          );
        })()}

        {/* Category Mix Stacked Bar — rendered ONLY when a verified published breakdown exists */}
        {mixPublished && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
              <span>AI Usage Category Mix</span>
              <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                Consumer {categoryMix.consumerPct}% · Enterprise {categoryMix.enterprisePct}% · Dev {categoryMix.developerPct}%
              </span>
            </div>
            <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="bg-cyan-500 transition-[width] duration-300"
                style={{ width: `${categoryMix.consumerPct}%` }}
                title={`Consumer AI: ${categoryMix.consumerPct}%`}
              />
              <div
                className="bg-emerald-500 transition-[width] duration-300"
                style={{ width: `${categoryMix.enterprisePct}%` }}
                title={`Enterprise AI: ${categoryMix.enterprisePct}%`}
              />
              <div
                className="bg-violet-500 transition-[width] duration-300"
                style={{ width: `${categoryMix.developerPct}%` }}
                title={`Developer / API AI: ${categoryMix.developerPct}%`}
              />
            </div>
          </div>
        )}

        {/* Recent AI Headlines & Methodology Note */}
        {aiIntel && (
          <div className="mt-3.5 grid gap-2.5 border-t border-slate-900/10 dark:border-white/10 pt-3">
            {aiIntel.topUseCases.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Recent AI &amp; Tech Headlines
                </div>
                <ul className="mt-1 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {aiIntel.topUseCases.map((uc, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span>{uc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              <strong className="font-semibold text-slate-800 dark:text-slate-200">Source &amp; Methodology: </strong>
              {aiIntel.policyHighlights}
            </p>
          </div>
        )}

        {/* Regional Comparison Cards */}
        {regionalCards.length > 0 && (
          <div className="mt-4 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Globe2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <span>Regional AI Readiness Comparison</span>
              </span>
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                Oxford Insights 2024 (0–100)
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {regionalCards.slice(0, 6).map((card) => {
                const isOwnRegion =
                  card.regionName === country.africaSubregion || card.regionName === country.region;
                return (
                  <div
                    key={card.regionName}
                    className={`rounded-xl border p-2.5 ${
                      isOwnRegion
                        ? 'border-cyan-500/40 bg-cyan-500/10'
                        : 'border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-slate-900/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                        {card.regionName}
                      </span>
                      <span className="font-mono text-xs font-semibold text-cyan-800 dark:text-cyan-300 tabular-nums">
                        {card.avgReadiness.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                      <span>{card.countryCount} {card.countryCount === 1 ? 'nation' : 'nations'}</span>
                      <span className="truncate max-w-[100px]">Top: {card.leaderName}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* MODULE 2: LIVE TRENDING TOPICS & SENTIMENT OVER TIME */}
      <section className="content-surface rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Tech, AI &amp; Business Opportunity Trends
              </h3>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {trendsData?.feedSource || `Tech, AI, Industry & Commercial Intelligence (${country.name})`}
            </p>
          </div>

          <button
            type="button"
            onClick={onRefreshTrends}
            disabled={trendsLoading}
            className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${trendsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{trendsLoading ? 'Syncing…' : 'Refresh Feed'}</span>
          </button>
        </div>

        {/* Floating Liquid Glass Time-Horizon Control Bar */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Sentiment and search trend time horizon"
            data-testid="trends-horizon-switcher"
            className="liquid-glass inline-flex items-center gap-0.5 rounded-xl p-1"
          >
            {HORIZONS.map((h) => {
              const active = horizon === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`horizon-btn-${h.id}`}
                  onClick={() => onChangeHorizon(h.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-cyan-600/20 dark:bg-cyan-500/25 text-cyan-950 dark:text-cyan-50 border border-cyan-600/35 dark:border-cyan-400/35'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-transparent'
                  }`}
                >
                  {h.label}
                </button>
              );
            })}
          </div>

          {trendsData && (
            <div
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${sentimentBadgeClass(
                trendsData.overallSentiment
              )}`}
            >
              {trendsData.netSentimentScore >= 0 ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              )}
              <span className="capitalize">{trendsData.overallSentiment}</span>
              <span className="font-mono tabular-nums">
                ({trendsData.netSentimentScore >= 0 ? '+' : ''}
                {trendsData.netSentimentScore})
              </span>
            </div>
          )}
        </div>

        {trendsError && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
            {trendsError}
          </div>
        )}

        {trendsLoading && !trendsData ? (
          <div className="mt-4 space-y-2.5">
            <div className="h-44 w-full animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/70" />
            <div className="h-14 w-full animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            <div className="h-14 w-full animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          </div>
        ) : trendsData ? (
          <>
            {/* Plain-language 1-line takeaway */}
            <p className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {trendsData.takeaway}
            </p>

            {/* Observed Sentiment Over Publication Dates or Live Headline Mood Breakdown */}
            {trendsData.sentimentSeries.length > 0 ? (
              <div className="mt-3.5">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Headline Sentiment by Publication Date ({horizon})
                  </span>
                  <span className="flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                      Pos
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-slate-400" />
                      Neu
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
                      Neg
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-0.5 w-3 bg-cyan-400" />
                      Vol
                    </span>
                  </span>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={trendsData.sentimentSeries}
                      margin={{ top: 6, right: 6, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="period"
                        tick={{ fontSize: 10.5, fill: tickColor }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 10, fill: tickColor }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
                          borderColor: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.14)',
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: isLight ? '#0F172A' : '#F8FAFC',
                        }}
                        formatter={(value: unknown, name?: unknown) => {
                          const num = typeof value === 'number' ? value : Number(value);
                          const labelName = String(name ?? '');
                          if (labelName === 'searchVolumeIndex') return [`${num}/100`, 'Relative Headline Volume'];
                          return [
                            `${num}%`,
                            `${labelName.charAt(0).toUpperCase()}${labelName.slice(1)} Mood`,
                          ];
                        }}
                        labelFormatter={(label, payload) => {
                          const note = (payload?.[0]?.payload as { driverNote?: string } | undefined)?.driverNote;
                          return note ? `${label} — ${note}` : String(label);
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="positive"
                        stackId="mood"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.28}
                      />
                      <Area
                        type="monotone"
                        dataKey="neutral"
                        stackId="mood"
                        stroke="#94A3B8"
                        fill="#94A3B8"
                        fillOpacity={0.22}
                      />
                      <Area
                        type="monotone"
                        dataKey="negative"
                        stackId="mood"
                        stroke="#F43F5E"
                        fill="#F43F5E"
                        fillOpacity={0.26}
                      />
                      <Line
                        type="monotone"
                        dataKey="searchVolumeIndex"
                        stroke="#22D3EE"
                        strokeWidth={2.2}
                        dot={{ r: 3, fill: '#22D3EE' }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : headlineMoodSummary ? (
              <div className="mt-3.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/45 p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Observed Headline Sentiment ({headlineMoodSummary.total} headlines)
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Pos {headlineMoodSummary.pos} · Neu {headlineMoodSummary.neu} · Neg {headlineMoodSummary.neg}
                  </span>
                </div>
                <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${headlineMoodSummary.posPct}%` }}
                  />
                  <div
                    className="bg-slate-400 transition-[width] duration-300"
                    style={{ width: `${headlineMoodSummary.neuPct}%` }}
                  />
                  <div
                    className="bg-rose-500 transition-[width] duration-300"
                    style={{ width: `${headlineMoodSummary.negPct}%` }}
                  />
                </div>
              </div>
            ) : null}

            {/* Sub-Region Hotspots (ISO 3166-2) */}
            {trendsData.subregionHotspots.length > 0 && (
              <div className="mt-4 border-t border-slate-900/10 dark:border-white/10 pt-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  <span>Sub-Region Search Hotspots</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {trendsData.subregionHotspots.map((spot, idx) => (
                    <div
                      key={`${spot.region}-${idx}`}
                      className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/45 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {spot.region}
                        </span>
                        <span className="font-mono text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                          {spot.interestIndex}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                        Top: {spot.topTopic}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Live Tech, AI & Business Opportunities Feed with Category Filters */}
            <div className="mt-4 border-t border-slate-900/10 dark:border-white/10 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Tech, AI &amp; Industry Opportunities ({country.name})
                </div>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredTopics.length} signal{filteredTopics.length === 1 ? '' : 's'}
                </span>
              </div>

              {/* Category Filter Strip */}
              <div
                role="group"
                aria-label="Filter trends by industry focus"
                data-testid="trends-category-filters"
                className="mt-2 flex flex-wrap gap-1"
              >
                {TREND_CATEGORIES.map((cat) => {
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

              <div className="mt-2.5 space-y-2">
                {filteredTopics.length === 0 ? (
                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/40 p-3 text-center text-xs text-slate-600 dark:text-slate-400">
                    No signals matched &ldquo;{selectedCategory}&rdquo; in this window.{' '}
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('All')}
                      className="font-medium text-cyan-700 dark:text-cyan-300 underline"
                    >
                      Show all signals
                    </button>
                  </div>
                ) : (
                  filteredTopics.map((topic, idx) => (
                    <article
                      key={`${topic.title}-${idx}`}
                      className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-900/50 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display text-xs font-semibold text-slate-950 dark:text-white">
                              {idx + 1}. {topic.title}
                            </span>
                            <span className="font-mono text-[10.5px] text-cyan-800 dark:text-cyan-300 tabular-nums">
                              {topic.trafficLabel}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                            {topic.category}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize ${sentimentBadgeClass(
                            topic.sentiment
                          )}`}
                        >
                          {topic.sentiment}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {topic.summary}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        {topic.relatedQueries.length > 0 && (
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                            Related: {topic.relatedQueries.join(' · ')}
                          </div>
                        )}
                        {topic.sourceUrl && (
                          <a
                            href={topic.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline shrink-0"
                          >
                            <span>Read Source</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>

            {/* Grounded Source Links & Timestamp */}
            {trendsData.sources.length > 0 && (
              <div className="mt-3.5 border-t border-slate-900/10 dark:border-white/10 pt-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Provenance:</span>
                  {trendsData.sources.slice(0, 4).map((s) => (
                    <a
                      key={s.uri}
                      href={s.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span className="truncate max-w-[150px]">{s.title}</span>
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </section>
    </div>
  );
}
