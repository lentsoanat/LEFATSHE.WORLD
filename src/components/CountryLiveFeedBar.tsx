import { useMemo, useState } from 'react';
import { Pause, Play, Radio, RefreshCw, X } from 'lucide-react';
import { motion } from 'motion/react';
import type {
  CountryLiveFeedItem,
  CountryMetadata,
  LiveFeedSubject,
} from '../types/atlas';
import { dockSlideUpVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';

interface CountryLiveFeedBarProps {
  country: CountryMetadata | null;
  items: CountryLiveFeedItem[];
  loading: boolean;
  onSelectFeedItem: (item: CountryLiveFeedItem) => void;
  onOpenCountryOverview: () => void;
  onRefresh: () => void;
  onHideFeed: () => void;
}

const SUBJECT_FILTER_OPTIONS: Array<{ value: 'all' | LiveFeedSubject; label: string }> = [
  { value: 'all', label: 'All Perspectives' },
  { value: 'tourism', label: 'Tourism & Travel' },
  { value: 'leisure', label: 'Culture & Leisure' },
  { value: 'social', label: 'Social & Viral' },
  { value: 'sports', label: 'Sports & Events' },
  { value: 'economy', label: 'Economy & IMF' },
  { value: 'health-un', label: 'WHO & UN SDG' },
  { value: 'ai-trends', label: 'AI & Tech' },
  { value: 'sectors', label: 'Sectors' },
  { value: 'human-interest', label: 'Human Interest' },
  { value: 'labor', label: 'Labor & ILO' },
  { value: 'demographics', label: 'Demographics' },
  { value: 'weather', label: 'Weather & Hazards' },
];

function getSubjectAccentClass(subject: LiveFeedSubject): string {
  switch (subject) {
    case 'tourism':
      return 'text-teal-700 dark:text-teal-300';
    case 'leisure':
      return 'text-fuchsia-700 dark:text-fuchsia-300';
    case 'social':
      return 'text-indigo-700 dark:text-indigo-300';
    case 'sports':
      return 'text-lime-700 dark:text-lime-300';
    case 'health-un':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'economy':
      return 'text-cyan-700 dark:text-cyan-300';
    case 'ai-trends':
      return 'text-violet-700 dark:text-violet-300';
    case 'sectors':
      return 'text-amber-700 dark:text-amber-300';
    case 'human-interest':
      return 'text-rose-700 dark:text-rose-300';
    case 'labor':
      return 'text-sky-700 dark:text-sky-300';
    case 'weather':
      return 'text-orange-700 dark:text-orange-300';
    default:
      return 'text-slate-700 dark:text-slate-300';
  }
}

export function CountryLiveFeedBar({
  country,
  items,
  loading,
  onSelectFeedItem,
  onOpenCountryOverview,
  onRefresh,
  onHideFeed,
}: CountryLiveFeedBarProps) {
  const [paused, setPaused] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<'all' | LiveFeedSubject>('all');

  const filteredItems = useMemo(() => {
    if (subjectFilter === 'all') return items;
    return items.filter((item) => item.subject === subjectFilter);
  }, [items, subjectFilter]);

  const shouldScroll = filteredItems.length >= 2 && !paused;
  // Duplicate items only for seamless infinite marquee loop when scrolling
  const renderItems = shouldScroll ? [...filteredItems, ...filteredItems] : filteredItems;
  const durationSec = Math.max(30, filteredItems.length * 8.5);

  return (
    <motion.section
      variants={dockSlideUpVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      aria-label="Country multi-perspective live feed"
      data-testid="country-live-feed-bar"
      className="fixed inset-x-0 bottom-0 z-30 flex h-10 items-center border-t border-slate-900/12 dark:border-white/12 bg-white/92 dark:bg-[#080E1B]/95 backdrop-blur-md shadow-[0_-6px_24px_-12px_rgba(15,23,42,0.28)]"
    >
      {/* Left Anchor: Active Country or Prompt */}
      <div className="flex h-full shrink-0 items-center gap-2 border-r border-slate-900/10 dark:border-white/10 px-3 sm:px-4">
        <Radio className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
        {country ? (
          <button
            type="button"
            onClick={onOpenCountryOverview}
            title={`Open ${country.name} full country panel`}
            className="flex items-center gap-1.5 text-left hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
          >
            <CountryFlag
              svgUrl={country.flagSvg}
              pngUrl={country.flagPng}
              alt={country.flagAlt}
              iso2={country.cca2}
              size="xs"
            />
            <span className="max-w-[110px] sm:max-w-[150px] truncate font-display text-xs font-semibold text-slate-950 dark:text-white">
              {country.name}
            </span>
            <span className="hidden md:inline font-mono text-[10px] uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              Pulse Feed
            </span>
          </button>
        ) : (
          <span className="font-display text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
            Country Pulse Feed
          </span>
        )}
      </div>

      {/* Center Interactive Ticker Stream */}
      <div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden">
        {!country ? (
          <div className="truncate px-3 text-xs text-slate-600 dark:text-slate-400">
            Click any country on the map or search bar to stream news, tourism, culture, leisure, social trends, and official data.
          </div>
        ) : loading && filteredItems.length === 0 ? (
          <div className="truncate px-3 text-xs text-slate-600 dark:text-slate-400">
            Streaming news, tourism, culture, social pulse &amp; official data for {country.name}…
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex items-center gap-2 truncate px-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              {subjectFilter === 'all'
                ? `No live stories currently available for ${country.name}.`
                : `No items in this perspective for ${country.name}.`}
            </span>
            {subjectFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className="font-medium text-cyan-700 dark:text-cyan-300 hover:underline shrink-0"
              >
                Show all subjects
              </button>
            )}
          </div>
        ) : (
          <div
            className={`country-feed-track flex items-center gap-6 px-4 ${
              shouldScroll ? 'country-feed-marquee' : 'overflow-x-auto atlas-scroll'
            }`}
            style={
              shouldScroll
                ? ({ '--feed-duration': `${durationSec}s` } as React.CSSProperties)
                : undefined
            }
          >
            {renderItems.map((item, idx) => (
              <button
                key={`${item.id}-${idx}`}
                type="button"
                data-testid={idx < filteredItems.length ? `live-feed-item-${idx}` : undefined}
                onClick={() => onSelectFeedItem(item)}
                title={`Click to open ${item.subjectLabel} section for ${country.name}`}
                className="group inline-flex shrink-0 items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-cyan-600/10 dark:hover:bg-cyan-500/15"
              >
                <span
                  className={`font-mono text-[10.5px] font-semibold uppercase tracking-wide whitespace-nowrap ${getSubjectAccentClass(
                    item.subject
                  )}`}
                >
                  {item.subjectLabel}
                </span>
                <span className="max-w-[340px] truncate font-medium text-slate-900 dark:text-slate-100 group-hover:text-cyan-800 dark:group-hover:text-cyan-200">
                  {item.headline}
                </span>
                <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                  · {item.sourceName} ({item.collectedAtLabel})
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right Controls: Subject Filter, Pause/Play, Refresh, Hide */}
      <div className="flex h-full shrink-0 items-center gap-1 border-l border-slate-900/10 dark:border-white/10 px-2 sm:px-3">
        {country && (
          <>
            <select
              aria-label="Filter country live feed subject"
              data-testid="live-feed-subject-filter"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value as 'all' | LiveFeedSubject)}
              className="hidden sm:block h-7 rounded-md border border-slate-900/12 dark:border-white/12 bg-slate-100/80 dark:bg-slate-900/80 px-2 text-[11px] font-medium text-slate-800 dark:text-slate-200 focus:border-cyan-500/60 focus:outline-none"
            >
              {SUBJECT_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
              aria-label={paused ? 'Resume live feed scrolling' : 'Pause live feed scrolling'}
              title={paused ? 'Resume ticker' : 'Pause ticker'}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh country live feed"
              title="Refresh live feed"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onHideFeed}
          aria-label="Turn off bottom country live feed"
          title="Hide Country Live Feed"
          data-testid="hide-live-feed-btn"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.section>
  );
}
