import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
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
import type { CountryMetadata } from '../types/atlas';
import { filterRadioStations, formatRadioStationMeta } from '../utils/radioStations';
import { dockSlideUpVariants, popoverZoomVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';
import { MobileBottomSheet } from './MobileBottomSheet';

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

  const filteredActiveStations = useMemo(
    () => filterRadioStations(activeStations, 'all', stationSearch),
    [activeStations, stationSearch]
  );

  if (!tunerVisible || !activeCountry) return null;

  const isPlaying = status === 'playing';
  const isBusy = status === 'connecting' || status === 'buffering';
  const canSwitchToSelected =
    Boolean(selectedCountry) &&
    selectedCountry!.cca3.toUpperCase() !== activeCountry.cca3.toUpperCase() &&
    isOnline;

  const currentRank = currentStation?.rank ?? 1;
  const volumePct = muted ? 0 : Math.round(volume * 100);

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
              <div className="mx-auto flex h-12 max-w-md items-center gap-2 rounded-2xl liquid-glass modal-luminous-shell px-2.5">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause live radio' : 'Play live radio'}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-white"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" aria-hidden="true" />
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
                    <div className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                      {currentStation?.name ?? `${activeCountry.name} Radio`}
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
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-700 dark:text-slate-200"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={dismissTuner}
                  aria-label="Stop and close radio tuner"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400"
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
          subtitle={`${activeStations.length} Live Broadcasts`}
          icon={<Radio className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
          testId="mobile-radio-sheet"
          closeLabel="Close live radio tuner"
          onClose={onCloseMobileSheet}
        >
          <div className="space-y-3">
            {canSwitchToSelected && selectedCountry && (
              <button
                type="button"
                onClick={() => void tuneCountry(selectedCountry, true)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-cyan-600/35 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-950 dark:text-cyan-100"
              >
                <span className="truncate">Switch radio to {selectedCountry.name}</span>
                <span className="font-mono text-[10px] shrink-0">Tune #1</span>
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

            <div className="space-y-1.5">
              {activeStations.map((st) => {
                const active = currentStation?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => playStation(st, activeCountry, activeStations)}
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left ${
                      active
                        ? 'border-cyan-500/45 bg-cyan-500/14 text-slate-950 dark:text-white'
                        : 'border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                      #{st.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">{st.name}</div>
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
      className="fixed left-4 z-30 hidden w-[336px] max-w-[calc(100vw-2rem)] flex-col gap-2 md:flex transition-[bottom] duration-200"
    >
      {/* Expandable Station Switcher Popover with Quick Search */}
      <AnimatePresence>
        {tunerExpanded && (
          <motion.div
            variants={popoverZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            data-testid="global-radio-station-list"
            className="rounded-2xl liquid-glass modal-luminous-shell p-2.5"
          >
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => onFocusActiveCountry(activeCountry)}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-80"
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
              {activeStations.length > 1 && (
                <button
                  type="button"
                  onClick={handleShuffle}
                  title="Shuffle station"
                  aria-label="Play random station"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/12"
                >
                  <Shuffle className="h-3 w-3" aria-hidden="true" />
                  <span>Shuffle</span>
                </button>
              )}
            </div>

            {activeStations.length > 6 && (
              <div className="relative mb-2">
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

            <div className="max-h-[300px] space-y-1 overflow-y-auto pr-0.5 atlas-scroll">
              {filteredActiveStations.map((st) => {
                const active = currentStation?.id === st.id;
                const rowPlaying = active && isPlaying;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`tuner-station-${st.rank}`}
                    onClick={() => playStation(st, activeCountry, activeStations)}
                    className={`glass-interactive flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-slate-950 dark:text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="w-6 font-mono text-[10.5px] font-bold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0">
                      #{st.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold">{st.name}</div>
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
                );
              })}
            </div>

            {canSwitchToSelected && selectedCountry && (
              <button
                type="button"
                data-testid="tuner-switch-country-btn"
                onClick={() => void tuneCountry(selectedCountry, true)}
                className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/10 dark:bg-cyan-500/14 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/18"
              >
                <span className="truncate">Tune into {selectedCountry.name}</span>
                <span className="font-mono text-[10px] shrink-0">Switch</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Docked Studio Audio Bar */}
      <div className="rounded-2xl liquid-glass modal-luminous-shell p-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="tuner-play-pause-btn"
            onClick={togglePlayPause}
            disabled={!currentStation || !isOnline}
            aria-label={isPlaying ? 'Pause live radio' : 'Play live radio'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-white shadow-sm hover:bg-cyan-500 disabled:opacity-45 transition-colors"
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
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10"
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
