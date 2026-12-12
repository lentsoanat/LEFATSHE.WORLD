import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  Loader2,
  Pause,
  Play,
  Radio,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { RadioPlayerController } from '../hooks/useRadioPlayer';
import type { CountryMetadata, RadioStation } from '../types/atlas';
import {
  classifyRadioGenre,
  filterRadioStations,
  formatRadioStationMeta,
  type RadioGenreFilter,
} from '../utils/radioStations';
import {
  loadRadioFavoriteIds,
  subscribeRadioFavorites,
  toggleRadioFavoriteId,
} from '../utils/radioFavorites';
import { dockSlideUpVariants, menuSlideUpVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';
import { MobileBottomSheet } from './MobileBottomSheet';
import { RadioEqualizer } from './RadioEqualizer';

interface GlobalRadioTunerProps {
  radio: RadioPlayerController;
  selectedCountry: CountryMetadata | null;
  isOnline: boolean;
  isMobile: boolean;
  liveFeedVisible: boolean;
  desktopBottomPx?: number;
  mobileBottomPx?: number;
  hideMobileBar?: boolean;
  desktopExpanded?: boolean;
  onToggleDesktopExpanded?: () => void;
  mobileSheetOpen: boolean;
  onOpenMobileSheet: () => void;
  onCloseMobileSheet: () => void;
  onFocusActiveCountry: (country: CountryMetadata) => void;
}

type TunerFilterId = RadioGenreFilter | 'saved';

const TUNER_FILTERS: Array<{ id: TunerFilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Saved' },
  { id: 'news', label: 'News' },
  { id: 'music', label: 'Music' },
  { id: 'culture', label: 'Culture' },
];

function statusText(status: RadioPlayerController['status'], isOnline: boolean): string {
  if (!isOnline) return 'Offline';
  switch (status) {
    case 'playing':
      return 'Live';
    case 'connecting':
      return 'Connecting…';
    case 'buffering':
      return 'Buffering…';
    case 'paused':
      return 'Paused';
    case 'error':
      return 'Stream issue';
    default:
      return 'Ready';
  }
}

/**
 * Interactive world-band tuning strip: lets users click directly across
 * station notches like scrubbing an analog/digital world receiver.
 */
function StationTuningBand({
  stations,
  currentStationId,
  isPlaying,
  disabled,
  onSelect,
}: {
  stations: RadioStation[];
  currentStationId: string | null;
  isPlaying: boolean;
  disabled: boolean;
  onSelect: (station: RadioStation) => void;
}) {
  if (stations.length <= 1) return null;
  const visibleBand = stations.slice(0, 16);

  return (
    <div
      className="flex items-center gap-[3px] rounded-xl border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.035] dark:bg-slate-950/45 px-2 py-1.5"
      role="group"
      aria-label="Interactive station tuning dial"
    >
      <span className="mr-1 shrink-0 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Band
      </span>
      <div className="flex flex-1 items-center gap-[3px]">
        {visibleBand.map((st, idx) => {
          const isCurrent = st.id === currentStationId;
          const isMajorTick = idx % 4 === 0;
          return (
            <button
              key={st.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(st)}
              title={`#${st.rank} ${st.name}`}
              aria-label={`Tune #${st.rank} ${st.name}`}
              aria-pressed={isCurrent}
              className="group relative flex h-5 flex-1 items-center justify-center rounded-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 disabled:opacity-40"
            >
              <span
                className={`w-full rounded-full transition-all duration-150 ${
                  isCurrent
                    ? isPlaying
                      ? 'h-4 bg-gradient-to-t from-cyan-600 via-cyan-400 to-teal-300 shadow-[0_0_8px_rgba(34,211,238,0.65)]'
                      : 'h-3.5 bg-cyan-500'
                    : isMajorTick
                      ? 'h-2.5 bg-slate-400/60 dark:bg-slate-500/60 group-hover:h-3.5 group-hover:bg-cyan-500/75'
                      : 'h-1.5 bg-slate-300/80 dark:bg-slate-600/70 group-hover:h-3 group-hover:bg-cyan-400/75'
                }`}
              />
            </button>
          );
        })}
      </div>
      <span className="ml-1 shrink-0 font-mono text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums">
        {visibleBand.length}ch
      </span>
    </div>
  );
}

export function GlobalRadioTuner({
  radio,
  selectedCountry,
  isOnline,
  isMobile,
  liveFeedVisible,
  desktopBottomPx,
  mobileBottomPx,
  hideMobileBar = false,
  desktopExpanded,
  onToggleDesktopExpanded,
  mobileSheetOpen,
  onOpenMobileSheet,
  onCloseMobileSheet,
  onFocusActiveCountry,
}: GlobalRadioTunerProps) {
  const [stationSearch, setStationSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState<TunerFilterId>('all');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadRadioFavoriteIds());

  useEffect(() => subscribeRadioFavorites(setFavoriteIds), []);

  const {
    activeCountry,
    activeStations,
    currentStation,
    status,
    error,
    volume,
    muted,
    tunerVisible,
    tunerExpanded: hookTunerExpanded,
    playStation,
    tuneCountry,
    togglePlayPause,
    playNextStation,
    playPrevStation,
    dismissTuner,
    setTunerExpanded,
    setVolume,
    toggleMute,
  } = radio;

  const tunerExpanded = desktopExpanded !== undefined ? desktopExpanded : hookTunerExpanded;
  const handleToggleExpanded = () => {
    if (onToggleDesktopExpanded) {
      onToggleDesktopExpanded();
    } else {
      setTunerExpanded(!hookTunerExpanded);
    }
  };

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const filterCounts = useMemo(() => {
    const counts: Record<TunerFilterId, number> = {
      all: activeStations.length,
      saved: 0,
      news: 0,
      music: 0,
      culture: 0,
    };
    for (const st of activeStations) {
      if (favoriteSet.has(st.id)) counts.saved += 1;
      counts[classifyRadioGenre(st)] += 1;
    }
    return counts;
  }, [activeStations, favoriteSet]);

  const filteredActiveStations = useMemo(() => {
    if (genreFilter === 'saved') {
      const savedOnly = activeStations.filter((st) => favoriteSet.has(st.id));
      return filterRadioStations(savedOnly, 'all', stationSearch);
    }
    return filterRadioStations(activeStations, genreFilter, stationSearch);
  }, [activeStations, favoriteSet, genreFilter, stationSearch]);

  if (!tunerVisible || !activeCountry) return null;

  const isPlaying = status === 'playing';
  const isBusy = status === 'connecting' || status === 'buffering';
  const canSwitchToSelected =
    Boolean(selectedCountry) &&
    selectedCountry!.cca3.toUpperCase() !== activeCountry.cca3.toUpperCase() &&
    isOnline;

  const currentRank = currentStation?.rank ?? 1;
  const volumePct = muted ? 0 : Math.round(volume * 100);
  const currentIsFavorite = Boolean(currentStation && favoriteSet.has(currentStation.id));

  const handleToggleFavorite = (stationId: string) => {
    setFavoriteIds(toggleRadioFavoriteId(stationId));
  };

  const handleShuffle = () => {
    if (activeStations.length < 2) return;
    const pool = activeStations.filter((s) => s.id !== currentStation?.id);
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? activeStations[0];
    playStation(pick, activeCountry, activeStations);
  };

  if (isMobile) {
    return (
      <>
        <AnimatePresence>
          {!mobileSheetOpen && !hideMobileBar && (
            <motion.div
              key="mobile-radio-bar"
              variants={dockSlideUpVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              data-testid="global-radio-tuner-mobile"
              style={{
                bottom:
                  mobileBottomPx !== undefined
                    ? `calc(${mobileBottomPx}px + env(safe-area-inset-bottom, 0px))`
                    : liveFeedVisible
                      ? 'calc(6.75rem + env(safe-area-inset-bottom, 0px))'
                      : 'calc(4.6rem + env(safe-area-inset-bottom, 0px))',
              }}
              className="fixed inset-x-3 z-30 md:hidden transition-[bottom] duration-200"
            >
              <div className="mx-auto flex min-h-[54px] max-w-md items-center gap-2 rounded-2xl liquid-glass modal-luminous-shell border border-cyan-500/25 px-2.5 py-1.5 shadow-[0_14px_34px_-10px_rgba(2,6,23,0.45)]">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause live radio' : 'Play live radio'}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-sm active:scale-95 transition-transform"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[0.5px] fill-current" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenMobileSheet}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <CountryFlag
                    svgUrl={activeCountry.flagSvg}
                    pngUrl={activeCountry.flagPng}
                    alt={activeCountry.flagAlt}
                    iso2={activeCountry.cca2}
                    size="xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                        {currentStation?.name ?? `${activeCountry.name} Radio`}
                      </span>
                      <RadioEqualizer active={isPlaying} size="sm" />
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-600 dark:text-slate-400 tabular-nums">
                      #{currentRank}/{Math.max(1, activeStations.length)} · {activeCountry.name} ·{' '}
                      {statusText(status, isOnline)}
                    </div>
                  </div>
                </button>

                {activeStations.length > 1 && (
                  <button
                    type="button"
                    onClick={playNextStation}
                    aria-label="Next radio station"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 active:scale-95 transition-transform"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={dismissTuner}
                  aria-label="Stop and close radio tuner"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 active:scale-95 transition-transform"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <MobileBottomSheet
          open={mobileSheetOpen}
          title={`${activeCountry.name} · Live Radio`}
          subtitle={`${activeStations.length} Live Broadcasts · ${statusText(status, isOnline)}`}
          icon={<Radio className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
          testId="mobile-radio-sheet"
          closeLabel="Close live radio tuner"
          headerActions={
            <button
              type="button"
              onClick={() => {
                onCloseMobileSheet();
                onFocusActiveCountry(activeCountry);
              }}
              aria-label={`Locate ${activeCountry.name} on globe`}
              title={`Locate ${activeCountry.name} on globe`}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-slate-900/[0.04] dark:bg-white/[0.06] text-cyan-700 dark:text-cyan-300"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
            </button>
          }
          onClose={onCloseMobileSheet}
        >
          <div className="space-y-3.5">
            {/* Tactile Now Playing Studio Deck */}
            <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/12 via-teal-500/6 to-transparent p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CountryFlag
                    svgUrl={activeCountry.flagSvg}
                    pngUrl={activeCountry.flagPng}
                    alt={activeCountry.flagAlt}
                    iso2={activeCountry.cca2}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-sm font-bold text-slate-950 dark:text-white">
                        {currentStation?.name ?? `${activeCountry.name} Radio`}
                      </span>
                      <RadioEqualizer active={isPlaying} size="md" />
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                      {currentStation ? formatRadioStationMeta(currentStation) : activeCountry.name}
                    </div>
                  </div>
                </div>
                {currentStation && (
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(currentStation.id)}
                    aria-label={currentIsFavorite ? 'Remove station from favorites' : 'Save favorite station'}
                    aria-pressed={currentIsFavorite}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                      currentIsFavorite
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'border-slate-900/10 dark:border-white/12 bg-white/70 dark:bg-white/[0.06] text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${currentIsFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Primary Mobile Transport Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeStations.length < 2}
                    onClick={playPrevStation}
                    aria-label="Previous station"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 disabled:opacity-40 active:scale-95 transition-transform"
                  >
                    <SkipBack className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    disabled={!currentStation || !isOnline}
                    aria-label={isPlaying ? 'Pause live radio' : 'Play live radio'}
                    className="flex h-11 min-w-[104px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 px-4 text-xs font-bold text-white shadow-sm disabled:opacity-45 active:scale-95 transition-transform"
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : isPlaying ? (
                      <>
                        <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span>Listen</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={activeStations.length < 2}
                    onClick={playNextStation}
                    aria-label="Next station"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 disabled:opacity-40 active:scale-95 transition-transform"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {activeStations.length > 1 && (
                  <button
                    type="button"
                    onClick={handleShuffle}
                    aria-label="Shuffle station"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/12 text-cyan-800 dark:text-cyan-200 active:scale-95 transition-transform"
                  >
                    <Shuffle className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Interactive Tuning Band */}
              <StationTuningBand
                stations={activeStations}
                currentStationId={currentStation?.id ?? null}
                isPlaying={isPlaying}
                disabled={!isOnline}
                onSelect={(st) => playStation(st, activeCountry, activeStations)}
              />

              {/* Volume Control */}
              <div className="flex items-center gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute radio' : 'Mute radio'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-rose-500" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Radio volume"
                  className="h-1.5 flex-1 cursor-pointer accent-cyan-600 dark:accent-cyan-400"
                />
                <span className="w-9 text-right font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  {volumePct}%
                </span>
              </div>
            </div>

            {canSwitchToSelected && selectedCountry && (
              <button
                type="button"
                onClick={() => void tuneCountry(selectedCountry, true)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-cyan-600/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-950 dark:text-cyan-100"
              >
                <span className="truncate">Switch radio to {selectedCountry.name}</span>
                <span className="font-mono text-[10.5px] shrink-0">Tune #1</span>
              </button>
            )}

            {error && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-900 dark:text-rose-100">
                <span className="truncate">{error}</span>
                {activeStations.length > 1 && (
                  <button
                    type="button"
                    onClick={playNextStation}
                    className="shrink-0 font-semibold underline"
                  >
                    Next
                  </button>
                )}
              </div>
            )}

            {/* Mobile Search + Genre Filters */}
            {activeStations.length > 4 && (
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={stationSearch}
                    onChange={(e) => setStationSearch(e.target.value)}
                    placeholder="Find station or genre…"
                    aria-label="Search tuner stations"
                    className="h-10 w-full rounded-xl border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-slate-950/60 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {TUNER_FILTERS.map((f) => {
                    const count = filterCounts[f.id];
                    if (f.id !== 'all' && count === 0) return null;
                    const active = genreFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setGenreFilter(f.id)}
                        className={`min-h-[34px] whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-cyan-500/50 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50'
                            : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.label}{' '}
                        <span className="font-mono text-[10px] opacity-75 tabular-nums">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {filteredActiveStations.map((st) => {
                const active = currentStation?.id === st.id;
                const isFav = favoriteSet.has(st.id);
                return (
                  <div
                    key={st.id}
                    className={`flex min-h-[52px] w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                      active
                        ? 'border-cyan-500/45 bg-cyan-500/14 text-slate-950 dark:text-white'
                        : 'border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => playStation(st, activeCountry, activeStations)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left py-1"
                    >
                      <span className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
                        #{st.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold">{st.name}</span>
                          {active && isPlaying && <RadioEqualizer active size="sm" />}
                        </div>
                        <div className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                          {formatRadioStationMeta(st)}
                        </div>
                      </div>
                      {active && isPlaying ? (
                        <Pause className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
                      ) : (
                        <Play className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(st.id)}
                      aria-label={isFav ? `Unsave ${st.name}` : `Save ${st.name}`}
                      aria-pressed={isFav}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        isFav
                          ? 'text-rose-500 dark:text-rose-400'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </MobileBottomSheet>
      </>
    );
  }

  return (
    <motion.aside
      variants={dockSlideUpVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      aria-label="Live world radio tuner"
      data-testid="global-radio-tuner"
      style={{ bottom: `${desktopBottomPx ?? (liveFeedVisible ? 120 : 88)}px` }}
      className="fixed left-4 z-30 hidden w-[356px] max-w-[calc(100vw-2rem)] flex-col gap-2 md:flex transition-[bottom] duration-200"
    >
      {/* Expandable Station Switcher Popover with Smooth Upward Slide + Fade */}
      <AnimatePresence>
        {tunerExpanded && (
          <motion.div
            variants={menuSlideUpVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            data-testid="global-radio-station-list"
            className="rounded-2xl liquid-glass modal-luminous-shell p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 px-0.5">
              <button
                type="button"
                onClick={() => onFocusActiveCountry(activeCountry)}
                title={`Fly to ${activeCountry.name} on globe`}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition-opacity"
              >
                <CountryFlag
                  svgUrl={activeCountry.flagSvg}
                  pngUrl={activeCountry.flagPng}
                  alt={activeCountry.flagAlt}
                  iso2={activeCountry.cca2}
                  size="xs"
                />
                <span className="truncate font-display text-xs font-bold text-slate-950 dark:text-white">
                  {activeCountry.name} · {activeStations.length} Stations
                </span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onFocusActiveCountry(activeCountry)}
                  title={`Locate ${activeCountry.name} on globe`}
                  aria-label={`Locate ${activeCountry.name} on globe`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10 dark:text-slate-400 dark:hover:bg-white/10 hover:text-cyan-600 dark:hover:text-cyan-300"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {activeStations.length > 1 && (
                  <button
                    type="button"
                    onClick={handleShuffle}
                    title="Shuffle station"
                    aria-label="Play random station"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/12"
                  >
                    <Shuffle className="h-3 w-3" aria-hidden="true" />
                    <span>Shuffle</span>
                  </button>
                )}
              </div>
            </div>

            {/* Interactive World-Band Station Tuning Strip */}
            <StationTuningBand
              stations={activeStations}
              currentStationId={currentStation?.id ?? null}
              isPlaying={isPlaying}
              disabled={!isOnline}
              onSelect={(st) => playStation(st, activeCountry, activeStations)}
            />

            {/* Genre & Saved Filter Strip */}
            {activeStations.length > 3 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {TUNER_FILTERS.map((f) => {
                  const count = filterCounts[f.id];
                  if (f.id !== 'all' && count === 0) return null;
                  const active = genreFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGenreFilter(f.id)}
                      className={`whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                        active
                          ? 'border-cyan-500/50 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50'
                          : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:border-cyan-500/35'
                      }`}
                    >
                      {f.label}{' '}
                      <span className="font-mono text-[9.5px] opacity-75 tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeStations.length > 5 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={stationSearch}
                  onChange={(e) => setStationSearch(e.target.value)}
                  placeholder="Find station or genre…"
                  aria-label="Search tuner stations"
                  className="h-7 w-full rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-slate-950/60 pl-7 pr-2 text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500/60 focus:outline-none"
                />
              </div>
            )}

            <div className="max-h-[268px] space-y-1 overflow-y-auto pr-0.5 atlas-scroll">
              {filteredActiveStations.length === 0 ? (
                <div className="py-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                  No stations match that filter.
                </div>
              ) : (
                filteredActiveStations.map((st) => {
                  const active = currentStation?.id === st.id;
                  const rowPlaying = active && isPlaying;
                  const isFav = favoriteSet.has(st.id);
                  return (
                    <div
                      key={st.id}
                      className={`glass-interactive flex w-full items-center gap-1.5 rounded-xl px-2 py-1.5 transition-colors ${
                        active
                          ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-slate-950 dark:text-white ring-1 ring-cyan-500/30'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`tuner-station-${st.rank}`}
                        onClick={() => playStation(st, activeCountry, activeStations)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="w-6 font-mono text-[10.5px] font-bold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
                          #{st.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold">{st.name}</span>
                            {rowPlaying && <RadioEqualizer active size="sm" />}
                          </div>
                          <div className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                            {formatRadioStationMeta(st)}
                          </div>
                        </div>
                        {rowPlaying ? (
                          <Pause className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                        ) : (
                          <Play className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(st.id)}
                        aria-label={isFav ? `Remove ${st.name} from favorites` : `Save ${st.name} to favorites`}
                        aria-pressed={isFav}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                          isFav
                            ? 'text-rose-500 dark:text-rose-400'
                            : 'text-slate-400 hover:text-rose-500 dark:hover:text-rose-400'
                        }`}
                      >
                        <Heart className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {canSwitchToSelected && selectedCountry && (
              <button
                type="button"
                data-testid="tuner-switch-country-btn"
                onClick={() => void tuneCountry(selectedCountry, true)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/10 dark:bg-cyan-500/14 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/18"
              >
                <span className="truncate">Tune into {selectedCountry.name}</span>
                <span className="font-mono text-[10px] shrink-0">Switch</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Docked Studio Audio Deck */}
      <div className="rounded-2xl liquid-glass modal-luminous-shell border border-cyan-500/20 dark:border-cyan-400/20 p-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="tuner-play-pause-btn"
            onClick={togglePlayPause}
            disabled={!currentStation || !isOnline}
            aria-label={isPlaying ? 'Pause live radio' : 'Play live radio'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-[0_6px_18px_-4px_rgba(6,182,212,0.55)] hover:brightness-110 active:scale-95 disabled:opacity-45 transition-all"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onFocusActiveCountry(activeCountry)}
                title={`Open ${activeCountry.name} Live Radio tab`}
                className="shrink-0 hover:opacity-80"
              >
                <CountryFlag
                  svgUrl={activeCountry.flagSvg}
                  pngUrl={activeCountry.flagPng}
                  alt={activeCountry.flagAlt}
                  iso2={activeCountry.cca2}
                  size="xs"
                />
              </button>
              <span
                data-testid="tuner-station-name"
                className="truncate text-xs font-semibold text-slate-950 dark:text-white"
              >
                {currentStation?.name ?? `${activeCountry.name} Live Radio`}
              </span>
              <RadioEqualizer active={isPlaying} size="sm" />
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-600 dark:text-slate-400">
              <span className="truncate font-medium">{activeCountry.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums shrink-0">
                #{currentRank}/{Math.max(1, activeStations.length)}
              </span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="tuner-status-label"
                className={`font-mono font-semibold shrink-0 ${
                  status === 'error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : isPlaying
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-cyan-700 dark:text-cyan-300'
                }`}
              >
                {statusText(status, isOnline)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {currentStation && (
              <button
                type="button"
                onClick={() => handleToggleFavorite(currentStation.id)}
                aria-label={currentIsFavorite ? 'Remove favorite station' : 'Save favorite station'}
                aria-pressed={currentIsFavorite}
                title={currentIsFavorite ? 'Saved station' : 'Save station'}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                  currentIsFavorite
                    ? 'text-rose-500 dark:text-rose-400 hover:bg-rose-500/12'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-rose-500'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${currentIsFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              data-testid="tuner-prev-btn"
              disabled={activeStations.length < 2}
              onClick={playPrevStation}
              aria-label="Previous station"
              title="Previous station"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35"
            >
              <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="tuner-next-btn"
              disabled={activeStations.length < 2}
              onClick={playNextStation}
              aria-label="Next station"
              title="Next station"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="tuner-expand-btn"
              onClick={handleToggleExpanded}
              aria-expanded={tunerExpanded}
              aria-label={tunerExpanded ? 'Collapse station list' : 'Show all stations'}
              title={tunerExpanded ? 'Hide station list' : `Browse ${activeStations.length} stations`}
              className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                tunerExpanded
                  ? 'bg-cyan-500/18 text-cyan-700 dark:text-cyan-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
              }`}
            >
              {tunerExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              data-testid="tuner-close-btn"
              onClick={dismissTuner}
              aria-label="Stop and close radio tuner"
              title="Stop audio and close tuner"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bottom Audio Controls: Volume with % readout + Context Switch / Codec */}
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-900/8 dark:border-white/8 pt-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="tuner-mute-btn"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute radio' : 'Mute radio'}
              title={muted ? 'Unmute (Press M)' : 'Mute (Press M)'}
              className="flex h-6 w-6 items-center justify-center rounded text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Radio volume"
              className="h-1 w-20 cursor-pointer accent-cyan-600 dark:accent-cyan-400"
            />
            <span className="w-7 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {volumePct}%
            </span>
          </div>

          {status === 'error' && error ? (
            <button
              type="button"
              onClick={playNextStation}
              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap"
            >
              <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Try Next</span>
            </button>
          ) : canSwitchToSelected && selectedCountry ? (
            <button
              type="button"
              onClick={() => void tuneCountry(selectedCountry, true)}
              className="truncate text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
            >
              Switch to {selectedCountry.name} →
            </button>
          ) : (
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {currentStation?.bitrateKbps
                ? `${currentStation.bitrateKbps} kbps ${currentStation.codec}`
                : currentStation?.codec ?? 'Live'}
            </span>
          )}
        </div>
      </div>
    </motion.aside>
  );
}
