import { useMemo, useRef, useState } from 'react';
import {
  CloudLightning,
  Crosshair,
  ExternalLink,
  RefreshCw,
  Tv,
  Waves,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  GlobalWeatherDisruptionsPayload,
  OceanTurmoilEvent,
  OceanTurmoilPayload,
  WeatherDisruptionCategory,
  WeatherDisruptionEvent,
} from '../types/atlas';
import { OCEAN_TURMOIL_META } from '../utils/oceanTurmoil';
import {
  WEATHER_CATEGORY_META,
  formatDisruptionAge,
} from '../utils/weatherDisruptions';
import { floatingPanelVariants } from '../utils/motionPresets';
import { useDismissOverlay } from './FloatingOverlay';
import { MobileBottomSheet } from './MobileBottomSheet';
import { PanelErrorBoundary } from './PanelErrorBoundary';

interface WeatherDisruptionsPanelProps {
  open: boolean;
  isMobile?: boolean;
  desktopBottomPx?: number;
  desktopMaxHeightCss?: string;
  payload: GlobalWeatherDisruptionsPayload | null;
  oceanTurmoil: OceanTurmoilPayload | null;
  loading: boolean;
  loadingTurmoil: boolean;
  selectedDisruptionId: string | null;
  selectedTurmoilId?: string | null;
  showHazardsOnMap: boolean;
  showOceanContoursOnMap: boolean;
  onSelectEvent: (event: WeatherDisruptionEvent) => void;
  onSelectTurmoil: (event: OceanTurmoilEvent) => void;
  onWatchDisruptionNews?: (event: WeatherDisruptionEvent) => void;
  onWatchTurmoilNews?: (event: OceanTurmoilEvent) => void;
  onToggleHazardsOnMap: () => void;
  onToggleOceanContoursOnMap: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

const FILTER_ORDER: Array<'all' | WeatherDisruptionCategory> = [
  'all',
  'storm',
  'flood',
  'wildfire',
  'volcano',
  'earthquake',
  'drought',
  'ice',
];

export function WeatherDisruptionsPanel({
  open,
  isMobile = false,
  desktopBottomPx = 96,
  desktopMaxHeightCss = 'min(64vh, 520px)',
  payload,
  oceanTurmoil,
  loading,
  loadingTurmoil,
  selectedDisruptionId,
  selectedTurmoilId = null,
  showHazardsOnMap,
  showOceanContoursOnMap,
  onSelectEvent,
  onSelectTurmoil,
  onWatchDisruptionNews,
  onWatchTurmoilNews,
  onToggleHazardsOnMap,
  onToggleOceanContoursOnMap,
  onRefresh,
  onClose,
}: WeatherDisruptionsPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  useDismissOverlay(open && !isMobile, onClose, panelRef, 'weather');
  const [activeTab, setActiveTab] = useState<'ocean' | 'hazards'>('ocean');
  const [categoryFilter, setCategoryFilter] = useState<'all' | WeatherDisruptionCategory>('all');

  const events = payload?.events ?? [];
  const turmoilEvents = oceanTurmoil?.events ?? [];

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'all') return events;
    return events.filter((e) => e.category === categoryFilter);
  }, [events, categoryFilter]);

  const severeCount = events.filter((e) => e.severity === 'red' || e.severity === 'orange').length;
  const isBusy = loading || loadingTurmoil;
  const subtitleText = `${turmoilEvents.length} ocean 24–48h · ${events.length} hazards${
    severeCount > 0 ? ` · ${severeCount} elevated` : ''
  }`;

  const watchContent = (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Mode Tabs + Inline Map Visibility Switches */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2 md:px-3.5">
        <div
          role="tablist"
          aria-label="Watch feed tabs"
          className="flex items-center rounded-lg bg-slate-900/[0.06] dark:bg-slate-950/60 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ocean'}
            data-testid="watch-tab-ocean"
            onClick={() => setActiveTab('ocean')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              activeTab === 'ocean'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            Ocean 24–48h <span className="font-mono opacity-85 tabular-nums">{turmoilEvents.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'hazards'}
            data-testid="watch-tab-hazards"
            onClick={() => setActiveTab('hazards')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              activeTab === 'hazards'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            All Hazards <span className="font-mono opacity-85 tabular-nums">{events.length}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={showOceanContoursOnMap}
            onClick={onToggleOceanContoursOnMap}
            title="Show or hide ocean wave lines on the map"
            className={`rounded-md border px-1.5 py-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
              showOceanContoursOnMap
                ? 'border-cyan-500/40 bg-cyan-500/14 text-cyan-900 dark:text-cyan-100'
                : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
            }`}
          >
            Waves {showOceanContoursOnMap ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={showHazardsOnMap}
            onClick={onToggleHazardsOnMap}
            title="Toggle hazard markers on map"
            className={`rounded-md border px-1.5 py-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
              showHazardsOnMap
                ? 'border-rose-500/40 bg-rose-500/14 text-rose-900 dark:text-rose-100'
                : 'border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400'
            }`}
          >
            Markers {showHazardsOnMap ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {activeTab === 'ocean' ? (
        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5 atlas-scroll">
          {/* Brief factual sea-state summary */}
          {oceanTurmoil?.briefSummary && (
            <div className="rounded-xl border border-cyan-600/20 dark:border-cyan-400/20 bg-cyan-600/[0.06] dark:bg-cyan-500/[0.08] px-3 py-2 text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
              {oceanTurmoil.briefSummary}
            </div>
          )}

          {loadingTurmoil && turmoilEvents.length === 0 ? (
            <div className="space-y-2 animate-pulse p-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.05]" />
              ))}
            </div>
          ) : turmoilEvents.length === 0 ? (
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 p-4 text-center text-xs text-slate-600 dark:text-slate-400">
              No verified tsunamis, tropical cyclones, or severe coastal surges reported in the last
              24–48 hours. Ocean waves are currently calm along coastlines.
            </div>
          ) : (
            turmoilEvents.map((ev) => {
              const meta = OCEAN_TURMOIL_META[ev.kind];
              const isSelected = selectedTurmoilId === ev.id;
              const ageLabel = ev.updatedAt
                ? formatDisruptionAge(ev.updatedAt)
                : ev.hoursAgo < 1
                  ? 'Just now'
                  : `${Math.round(ev.hoursAgo)}h ago`;

              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    isSelected
                      ? 'border-cyan-500/55 bg-cyan-500/12 dark:bg-cyan-500/16'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-900/45 hover:bg-white/85 dark:hover:bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTurmoil(ev)}
                      className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600 dark:text-slate-400">
                        <span
                          className="font-semibold"
                          style={{ color: meta.accentHex }}
                        >
                          {meta.shortLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{ev.region}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ageLabel}</span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold leading-snug text-slate-950 dark:text-white">
                        {ev.headline}
                      </div>
                      <div className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {ev.summary}
                      </div>
                      <div className="mt-1.5 text-[10.5px] font-medium text-cyan-800 dark:text-cyan-300">
                        Wave pattern: {meta.behaviorNote}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectTurmoil(ev)}
                      aria-label={`Locate ${ev.title} on globe`}
                      title="Fly camera to ocean disturbance"
                      className="glass-interactive flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-cyan-500/15 hover:text-cyan-700 dark:hover:text-cyan-200"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-900/8 dark:border-white/8 pt-1.5 text-[10.5px] text-slate-600 dark:text-slate-400">
                    <span className="truncate">
                      {ev.sourceName}
                      {ev.isNewsInformed ? ' · Verified 24–48h News' : ' · Live Telemetry'}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {onWatchTurmoilNews && (
                        <button
                          type="button"
                          data-testid={`watch-turmoil-news-${ev.id}`}
                          onClick={() => onWatchTurmoilNews(ev)}
                          className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-300 hover:underline"
                        >
                          <Tv className="h-3 w-3" aria-hidden="true" />
                          <span>Watch News</span>
                        </button>
                      )}
                      {ev.sourceUrl && (
                        <a
                          href={ev.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                        >
                          <span>Source</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <>
          {/* Category Filter Buttons */}
          <div
            role="group"
            aria-label="Filter disruptions by hazard type"
            className="flex flex-wrap items-center gap-1 border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2.5"
          >
            {FILTER_ORDER.map((cat) => {
              const count =
                cat === 'all' ? events.length : payload?.countsByCategory?.[cat] ?? 0;
              if (cat !== 'all' && count === 0) return null;
              const active = categoryFilter === cat;
              const label = cat === 'all' ? 'All' : WEATHER_CATEGORY_META[cat].shortLabel;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-slate-900/[0.05] dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
                  }`}
                >
                  {label} <span className="font-mono opacity-80 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Live Hazard Events Feed */}
          <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 atlas-scroll">
            {loading && events.length === 0 ? (
              <div className="space-y-2 animate-pulse p-1">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.05]" />
                ))}
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 p-4 text-center text-xs text-slate-600 dark:text-slate-400">
                No active disruptions reported in this category right now.
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isSelected = selectedDisruptionId === ev.id;
                const meta = WEATHER_CATEGORY_META[ev.category];
                const severityText =
                  ev.severity === 'red'
                    ? 'Red Alert'
                    : ev.severity === 'orange'
                      ? 'Orange Alert'
                      : 'Advisory';
                const severityClass =
                  ev.severity === 'red'
                    ? 'text-rose-700 dark:text-rose-300'
                    : ev.severity === 'orange'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-sky-700 dark:text-sky-300';

                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isSelected
                        ? 'border-sky-500/50 bg-sky-500/12 dark:bg-sky-500/15'
                        : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-900/45 hover:bg-white/85 dark:hover:bg-slate-900/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
                      >
                        <div className="flex items-center gap-1.5 text-[10.5px] text-slate-600 dark:text-slate-400">
                          <span className={`font-semibold ${severityClass}`}>{severityText}</span>
                          <span aria-hidden="true">·</span>
                          <span>{meta.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDisruptionAge(ev.updatedAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-semibold leading-snug text-slate-950 dark:text-white">
                          {ev.title}
                        </div>
                        <div className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {ev.summary}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectEvent(ev)}
                        aria-label={`Locate ${ev.title} on map`}
                        title="Fly camera to event"
                        className="glass-interactive flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-200"
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-900/8 dark:border-white/8 pt-1.5 text-[10.5px] text-slate-600 dark:text-slate-400">
                      <span className="truncate">
                        {ev.sourceName}
                        {ev.magnitudeLabel ? ` · ${ev.magnitudeLabel}` : ''}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {onWatchDisruptionNews && (
                          <button
                            type="button"
                            data-testid={`watch-disruption-news-${ev.id}`}
                            onClick={() => onWatchDisruptionNews(ev)}
                            className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-300 hover:underline"
                          >
                            <Tv className="h-3 w-3" aria-hidden="true" />
                            <span>Watch News</span>
                          </button>
                        )}
                        <a
                          href={ev.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300 hover:underline"
                        >
                          <span>Report</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <PanelErrorBoundary title="Weather watch" resetKey={String(open)}>
      {isMobile ? (
        <MobileBottomSheet
          open={open}
          title="Weather & Ocean Watch"
          subtitle={subtitleText}
          icon={
            activeTab === 'ocean' ? (
              <Waves className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            ) : (
              <CloudLightning className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            )
          }
          testId="weather-disruptions-panel"
          closeLabel="Close weather and ocean watch"
          headerActions={
            <button
              type="button"
              onClick={onRefresh}
              disabled={isBusy}
              aria-label="Refresh live weather and ocean turmoil feeds"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} />
            </button>
          }
          onClose={onClose}
        >
          <div className="-mx-4 -my-3.5 flex flex-col">{watchContent}</div>
        </MobileBottomSheet>
      ) : (
        <AnimatePresence>
          {open && (
            <motion.aside
              key="weather-watch-panel"
              variants={floatingPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              aria-label="Live ocean turmoil and global weather hazard watch"
              ref={panelRef}
              data-testid="weather-disruptions-panel"
              style={{
                bottom: `${desktopBottomPx}px`,
                maxHeight: `min(${desktopMaxHeightCss}, calc(100dvh - var(--atlas-hud-top) - 14rem))`,
              }}
              className="pointer-events-auto fixed right-[4.5rem] z-30 flex w-[360px] max-w-[calc(100vw-6rem)] flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell transition-[bottom] duration-200"
            >
              {/* Desktop Header */}
              <div className="flex items-start justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {activeTab === 'ocean' ? (
                      <Waves
                        className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <CloudLightning
                        className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <h2 className="truncate font-display text-sm font-semibold text-slate-950 dark:text-white">
                      Weather &amp; Ocean Turmoil Watch
                    </h2>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="font-mono tabular-nums">{turmoilEvents.length}</span> ocean 24–48h
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{events.length}</span> hazards
                    {severeCount > 0 && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-medium text-rose-700 dark:text-rose-300">
                          {severeCount} elevated
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={isBusy}
                    aria-label="Refresh live weather and ocean turmoil feeds"
                    title="Refresh live global weather & 24–48h ocean turmoil"
                    className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close weather and ocean watch panel"
                    className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {watchContent}
            </motion.aside>
          )}
        </AnimatePresence>
      )}
    </PanelErrorBoundary>
  );
}

