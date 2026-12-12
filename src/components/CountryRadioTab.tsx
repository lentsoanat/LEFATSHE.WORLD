import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Heart,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Shuffle,
  SkipForward,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  CountryMetadata,
  CountryRadioPayload,
  RadioPlaybackStatus,
  RadioStation,
} from '../types/atlas';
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
import { trayCollapseVariants } from '../utils/motionPresets';
import { RadioEqualizer } from './RadioEqualizer';

interface CountryRadioTabProps {
  country: CountryMetadata;
  payload: CountryRadioPayload | null;
  isLoading: boolean;
  loadError: string | null;
  isOnline: boolean;
  activeCountryIso3: string | null;
  currentStationId: string | null;
  playbackStatus: RadioPlaybackStatus;
  playbackError: string | null;
  onPlayStation: (station: RadioStation, country: CountryMetadata, list: RadioStation[]) => void;
  onPlayNextStation: () => void;
  onRefresh: () => void;
}

type CountryRadioFilterId = RadioGenreFilter | 'saved';

const GENRE_FILTERS: Array<{ id: CountryRadioFilterId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Saved' },
  { id: 'news', label: 'News & Talk' },
  { id: 'music', label: 'Music' },
  { id: 'culture', label: 'Culture' },
];

export function CountryRadioTab({
  country,
  payload,
  isLoading,
  loadError,
  isOnline,
  activeCountryIso3,
  currentStationId,
  playbackStatus,
  playbackError,
  onPlayStation,
  onPlayNextStation,
  onRefresh,
}: CountryRadioTabProps) {
  const [genreFilter, setGenreFilter] = useState<CountryRadioFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadRadioFavoriteIds());

  useEffect(() => subscribeRadioFavorites(setFavoriteIds), []);

  const stations = payload?.stations ?? [];
  const isThisCountryActive =
    activeCountryIso3 !== null && activeCountryIso3.toUpperCase() === country.cca3.toUpperCase();

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const activeStation = useMemo(
    () =>
      isThisCountryActive && currentStationId
        ? stations.find((st) => st.id === currentStationId) ?? null
        : null,
    [isThisCountryActive, currentStationId, stations]
  );

  const genreCounts = useMemo(() => {
    const counts: Record<CountryRadioFilterId, number> = {
      all: stations.length,
      saved: 0,
      news: 0,
      music: 0,
      culture: 0,
    };
    for (const st of stations) {
      if (favoriteSet.has(st.id)) counts.saved += 1;
      counts[classifyRadioGenre(st)] += 1;
    }
    return counts;
  }, [stations, favoriteSet]);

  const filteredStations = useMemo(() => {
    if (genreFilter === 'saved') {
      const savedOnly = stations.filter((st) => favoriteSet.has(st.id));
      return filterRadioStations(savedOnly, 'all', searchQuery);
    }
    return filterRadioStations(stations, genreFilter, searchQuery);
  }, [stations, favoriteSet, genreFilter, searchQuery]);

  const handleToggleFavorite = (stationId: string) => {
    setFavoriteIds(toggleRadioFavoriteId(stationId));
  };

  const handleShufflePlay = () => {
    const pool = filteredStations.length > 0 ? filteredStations : stations;
    if (pool.length === 0) return;
    const candidates = pool.length > 1 ? pool.filter((s) => s.id !== currentStationId) : pool;
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    onPlayStation(pick, country, stations);
  };

  return (
    <div className="space-y-3.5" data-testid="country-radio-tab">
      {/* Live On-Air Spotlight Card when this nation is actively tuned */}
      <AnimatePresence initial={false}>
        {activeStation && (
          <motion.div
            key={`radio-spotlight-${activeStation.id}`}
            variants={trayCollapseVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-cyan-500/40 bg-gradient-to-r from-cyan-600/14 via-teal-500/10 to-sky-500/8 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onPlayStation(activeStation, country, stations)}
                    aria-label={
                      playbackStatus === 'playing'
                        ? `Pause ${activeStation.name}`
                        : `Play ${activeStation.name}`
                    }
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-[0_6px_16px_-4px_rgba(6,182,212,0.55)] hover:brightness-110 transition-all"
                  >
                    {playbackStatus === 'connecting' || playbackStatus === 'buffering' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : playbackStatus === 'playing' ? (
                      <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-xs font-bold text-slate-950 dark:text-white">
                        {activeStation.name}
                      </span>
                      <RadioEqualizer active={playbackStatus === 'playing'} size="md" />
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300">
                      #{activeStation.rank} · {formatRadioStationMeta(activeStation)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(activeStation.id)}
                    aria-label={
                      favoriteSet.has(activeStation.id)
                        ? `Remove ${activeStation.name} from saved`
                        : `Save ${activeStation.name}`
                    }
                    aria-pressed={favoriteSet.has(activeStation.id)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                      favoriteSet.has(activeStation.id)
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'border-slate-900/10 dark:border-white/12 bg-white/70 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:text-rose-500'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${favoriteSet.has(activeStation.id) ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {stations.length > 1 && (
                    <button
                      type="button"
                      onClick={onPlayNextStation}
                      aria-label="Next radio station"
                      title="Next station"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/12 bg-white/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
                    >
                      <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Studio Media Header */}
      <div className="rounded-xl content-surface p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white truncate">
                {stations.length > 0 ? `${stations.length} Live Stations` : 'Live Radio'} · {country.name}
              </h3>
            </div>
            <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-slate-400">
              Continuous audio dock stays live as you rotate the globe or switch nations.
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {stations.length > 0 && isOnline && (
              <>
                <button
                  type="button"
                  data-testid="radio-tab-play-top-btn"
                  onClick={() => onPlayStation(stations[0], country, stations)}
                  className="glass-interactive flex h-8 items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/14 dark:bg-cyan-500/18 px-3 text-xs font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/22 dark:hover:bg-cyan-500/28 whitespace-nowrap"
                >
                  {isThisCountryActive &&
                  currentStationId === stations[0].id &&
                  playbackStatus === 'playing' ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause #1</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Tune #1</span>
                    </>
                  )}
                </button>
                {stations.length > 1 && (
                  <button
                    type="button"
                    data-testid="radio-tab-shuffle-btn"
                    onClick={handleShufflePlay}
                    title="Shuffle a random station"
                    aria-label="Play a random radio station"
                    className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-300"
                  >
                    <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading || !isOnline}
              aria-label="Refresh radio stations"
              title="Refresh live station list"
              className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Media Search & Genre Filter Controls */}
        {stations.length > 0 && (
          <div className="space-y-2 border-t border-slate-900/8 dark:border-white/8 pt-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter ${stations.length} stations by name, city, or genre…`}
                aria-label="Filter radio stations"
                data-testid="radio-station-search"
                className="h-8 w-full rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-slate-950/60 pl-8 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500/60 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear station filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter stations by category">
              {GENRE_FILTERS.map((g) => {
                const count = genreCounts[g.id];
                const active = genreFilter === g.id;
                if (g.id !== 'all' && count === 0) return null;
                return (
                  <button
                    key={g.id}
                    type="button"
                    data-testid={`radio-genre-filter-${g.id}`}
                    onClick={() => setGenreFilter(g.id)}
                    aria-pressed={active}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                        : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:border-cyan-500/35 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {g.label}{' '}
                    <span className="font-mono text-[10px] opacity-75 tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Offline Notice */}
      {!isOnline && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-50/85 dark:bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-100"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <div className="font-semibold">Offline — Live Audio Paused</div>
            <p className="mt-0.5 text-[11px] opacity-90">
              Cached map boundaries and country profiles remain available offline. Reconnect to stream live broadcasts.
            </p>
          </div>
        </div>
      )}

      {/* Playback Stream Error Banner with 1-Click Failover */}
      {isThisCountryActive && playbackStatus === 'error' && playbackError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50/85 dark:bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-950 dark:text-rose-100"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <span className="truncate">{playbackError}</span>
          </span>
          {stations.length > 1 && (
            <button
              type="button"
              onClick={onPlayNextStation}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-white/80 dark:bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-900 dark:text-rose-100 hover:bg-white dark:hover:bg-rose-500/30 whitespace-nowrap shrink-0"
            >
              <SkipForward className="h-3 w-3" aria-hidden="true" />
              <span>Try Next Station</span>
            </button>
          )}
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && stations.length === 0 ? (
        <div className="space-y-2 animate-pulse" aria-busy="true" aria-label="Loading live radio stations">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((rank) => (
            <div
              key={rank}
              className="flex items-center gap-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] p-3"
            >
              <div className="h-9 w-9 shrink-0 rounded-full bg-slate-900/10 dark:bg-white/10" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-44 rounded bg-slate-900/12 dark:bg-white/12" />
                <div className="h-2.5 w-32 rounded bg-slate-900/8 dark:bg-white/8" />
              </div>
            </div>
          ))}
        </div>
      ) : loadError && stations.length === 0 ? (
        <div className="rounded-xl border border-slate-900/12 dark:border-white/12 bg-slate-900/[0.03] dark:bg-white/[0.03] p-5 text-center">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{loadError}</p>
          {isOnline && (
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 px-3 py-1.5 text-xs font-semibold text-cyan-900 dark:text-cyan-100"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      ) : stations.length === 0 ? (
        <div className="rounded-xl border border-slate-900/12 dark:border-white/12 bg-slate-900/[0.03] dark:bg-white/[0.03] p-5 text-center">
          <Radio className="mx-auto h-6 w-6 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            No public live streams listed for {country.name}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Try refreshing or tuning a neighboring nation on the map.
          </p>
        </div>
      ) : filteredStations.length === 0 ? (
        <div className="rounded-xl border border-slate-900/12 dark:border-white/12 bg-slate-900/[0.03] dark:bg-white/[0.03] p-4 text-center">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            No stations match that filter
          </p>
          <button
            type="button"
            onClick={() => {
              setGenreFilter('all');
              setSearchQuery('');
            }}
            className="mt-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
          >
            Show all {stations.length} stations
          </button>
        </div>
      ) : (
        <ol className="space-y-2" aria-label={`Live radio stations in ${country.name}`}>
          {filteredStations.map((station) => {
            const isCurrent = isThisCountryActive && currentStationId === station.id;
            const isPlaying = isCurrent && playbackStatus === 'playing';
            const isConnecting =
              isCurrent && (playbackStatus === 'connecting' || playbackStatus === 'buffering');
            const isErrored = isCurrent && playbackStatus === 'error';
            const isFav = favoriteSet.has(station.id);

            return (
              <li
                key={station.id}
                data-testid={`radio-station-row-${station.rank}`}
                className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-[background-color,border-color,transform] duration-150 ease-out hover:-translate-y-[1px] ${
                  isCurrent
                    ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/[0.11] dark:bg-cyan-500/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'glass-panel-subtle hover:border-cyan-600/35 dark:hover:border-cyan-400/35 hover:bg-cyan-50/50 dark:hover:bg-white/[0.08]'
                }`}
              >
                {/* Play / Pause Primary Action */}
                <button
                  type="button"
                  disabled={!isOnline}
                  data-testid={`radio-play-btn-${station.rank}`}
                  onClick={() => onPlayStation(station, country, stations)}
                  aria-label={isPlaying ? `Pause ${station.name}` : `Play ${station.name}`}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all disabled:opacity-45 ${
                    isPlaying
                      ? 'border-cyan-400 bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-sm'
                      : isCurrent
                        ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-900 dark:text-cyan-100'
                        : 'border-slate-900/12 dark:border-white/15 bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 group-hover:border-cyan-500/50 group-hover:bg-cyan-500/15 group-hover:text-cyan-900 dark:group-hover:text-cyan-100'
                  }`}
                >
                  {isConnecting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
                  )}
                </button>

                {/* Station Info */}
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => onPlayStation(station, country, stations)}
                  className="min-w-0 flex-1 text-left disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
                      #{station.rank}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                      {station.name}
                    </span>
                    {isPlaying && <RadioEqualizer active size="sm" />}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="truncate">{formatRadioStationMeta(station)}</span>
                    {isCurrent && (
                      <span
                        className={`font-mono text-[10.5px] font-semibold ${
                          isErrored
                            ? 'text-rose-600 dark:text-rose-400'
                            : isPlaying
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-cyan-700 dark:text-cyan-300'
                        }`}
                      >
                        ·{' '}
                        {isPlaying
                          ? 'On Air'
                          : isConnecting
                            ? 'Connecting…'
                            : isErrored
                              ? 'Unavailable'
                              : 'Paused'}
                      </span>
                    )}
                  </div>
                </button>

                {/* Favorite Station Toggle */}
                <button
                  type="button"
                  onClick={() => handleToggleFavorite(station.id)}
                  aria-label={isFav ? `Remove ${station.name} from saved stations` : `Save ${station.name}`}
                  aria-pressed={isFav}
                  title={isFav ? 'Remove from saved stations' : 'Save station'}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isFav
                      ? 'text-rose-500 dark:text-rose-400 hover:bg-rose-500/12'
                      : 'text-slate-400 hover:bg-slate-900/8 dark:hover:bg-white/10 hover:text-rose-500'
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                </button>

                {/* Optional Broadcaster Website Link */}
                {station.homepageUrl && (
                  <a
                    href={station.homepageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${station.name} website`}
                    title={`Open ${station.name} website`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900/8 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {/* Concise Source Footer */}
      {payload && stations.length > 0 && (
        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
          Source:{' '}
          {payload.source === 'radio-browser'
            ? 'Open Radio Browser + Verified Broadcasters (ranked by live health)'
            : 'Verified Public Broadcast Directory'}
          {' · '}
          Keyboard: <kbd className="font-mono">M</kbd> to mute
        </p>
      )}
    </div>
  );
}
