import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Cable,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudLightning,
  Download,
  Eye,
  GitBranch,
  Globe2,
  Layers,
  Loader2,
  Map as MapIcon,
  Minus,
  Pause,
  Pencil,
  Plane,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Satellite,
  Ship,
  SlidersHorizontal,
  TrainFront,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import {
  AFRICA_SUBREGION_LIST,
  CHOROPLETH_METRICS,
  CHOROPLETH_PALETTE,
  NO_DATA_FILL,
} from '../data/africaConstants';
import { getRegionLabel } from '../data/continents';
import type {
  AfricaSubregion,
  AtlasBookmark,
  ChoroplethMetricKey,
  CountryMetadata,
  MapParticleLayers,
  ProjectionMode,
  RegionFocus,
  ViewVisibilityConfig,
  VisualTheme,
} from '../types/atlas';
import {
  DATA_NA_LABEL,
  formatMetricValue,
  type ChoroplethScale,
  type RankedCountryEntry,
} from '../utils/atlasMath';
import {
  MAX_SAVED_BOOKMARKS,
  buildDefaultBookmarkName,
  formatBookmarkTimestamp,
  slugifyBookmarkFilename,
  summarizeBookmarkMeta,
} from '../utils/bookmarks';
import {
  IOS_SNAPPY_SPRING,
  TACTILE_TAP,
  floatingPanelVariants,
  leftPanelVariants,
  popoverZoomVariants,
} from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';

interface MapControlsHudProps {
  regionFocus: RegionFocus;
  subregion: AfricaSubregion;
  visualTheme: VisualTheme;
  photorealOverlayOpacity: number;
  globeAutoSpin: boolean;
  particleLayers: MapParticleLayers;
  viewVisibility: ViewVisibilityConfig;
  showOceanWaves: boolean;
  showWeatherDisruptions: boolean;
  oceanTurmoilCount: number;
  weatherDisruptionsCount: number;
  weatherPanelOpen: boolean;
  autoFlowPopup: boolean;
  activeMetric: ChoroplethMetricKey;
  choroplethScale: ChoroplethScale;
  projectionMode: ProjectionMode;
  topRanked: RankedCountryEntry[];
  selectedIso3: string | null;
  selectedCountryName?: string | null;
  bookmarks: AtlasBookmark[];
  activeBookmarkId: string | null;
  isCapturingBookmark: boolean;
  bookmarkNotice: string | null;
  onSaveBookmark: (customName?: string) => Promise<void> | void;
  onRestoreBookmark: (bookmark: AtlasBookmark) => void;
  onRenameBookmark: (id: string, nextName: string) => void;
  onUpdateBookmarkSnapshot: (id: string) => Promise<void> | void;
  onDeleteBookmark: (id: string) => void;
  onClearAllBookmarks: () => void;
  onChangeMetric: (metric: ChoroplethMetricKey) => void;
  onChangeSubregion: (subregion: AfricaSubregion) => void;
  onChangeProjection: (mode: ProjectionMode) => void;
  onChangePhotorealOverlayOpacity: (val: number) => void;
  onToggleGlobeAutoSpin: () => void;
  onToggleParticleLayer: (layer: keyof MapParticleLayers) => void;
  onToggleViewVisibility: (key: keyof ViewVisibilityConfig) => void;
  onToggleOceanWaves: () => void;
  onToggleWeatherDisruptions: () => void;
  onToggleWeatherPanel: () => void;
  onToggleAutoFlowPopup: () => void;
  onSelectCountry: (country: CountryMetadata) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

export function MapControlsHud({
  regionFocus,
  subregion,
  visualTheme,
  photorealOverlayOpacity,
  globeAutoSpin,
  particleLayers,
  viewVisibility,
  showOceanWaves,
  showWeatherDisruptions,
  oceanTurmoilCount,
  weatherDisruptionsCount,
  weatherPanelOpen,
  autoFlowPopup,
  activeMetric,
  choroplethScale,
  projectionMode,
  topRanked,
  selectedIso3,
  selectedCountryName = null,
  bookmarks,
  activeBookmarkId,
  isCapturingBookmark,
  bookmarkNotice,
  onSaveBookmark,
  onRestoreBookmark,
  onRenameBookmark,
  onUpdateBookmarkSnapshot,
  onDeleteBookmark,
  onClearAllBookmarks,
  onChangeMetric,
  onChangeSubregion,
  onChangeProjection,
  onChangePhotorealOverlayOpacity,
  onToggleGlobeAutoSpin,
  onToggleParticleLayer,
  onToggleViewVisibility,
  onToggleOceanWaves,
  onToggleWeatherDisruptions,
  onToggleWeatherPanel,
  onToggleAutoFlowPopup,
  onSelectCountry,
  onZoomIn,
  onZoomOut,
  onResetView,
}: MapControlsHudProps) {
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const draftInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!bookmarksOpen) {
      setConfirmClearAll(false);
      setEditingId(null);
    }
  }, [bookmarksOpen]);

  const activeMeta =
    CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0];
  const minStop = choroplethScale.stops[0];
  const midStop = choroplethScale.stops[Math.floor(choroplethScale.stops.length / 2)];
  const maxStop = choroplethScale.stops[choroplethScale.stops.length - 1];

  const leadersScopeTitle =
    regionFocus === 'africa' && subregion !== 'All'
      ? `${subregion.replace(' Africa', '')} Top 5`
      : `${getRegionLabel(regionFocus)} Top 5`;

  const suggestedBookmarkName = buildDefaultBookmarkName({
    regionFocus,
    subregion,
    projectionMode,
    activeMetric,
    selectedCountryName,
  });

  const handleCreateBookmarkSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isCapturingBookmark) return;
    const trimmed = draftName.trim();
    await onSaveBookmark(trimmed || undefined);
    setDraftName('');
  };

  const handleQuickCapture = async () => {
    if (isCapturingBookmark) return;
    await onSaveBookmark();
    setBookmarksOpen(true);
  };

  const handleDownloadScreenshot = (bookmark: AtlasBookmark) => {
    if (!bookmark.screenshotDataUrl) return;
    const link = document.createElement('a');
    link.href = bookmark.screenshotDataUrl;
    link.download = slugifyBookmarkFilename(bookmark.name);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCommitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenameBookmark(id, trimmed);
    }
    setEditingId(null);
    setEditingName('');
  };

  const handleRefreshSnapshot = async (id: string) => {
    if (updatingId || isCapturingBookmark) return;
    setUpdatingId(id);
    try {
      await onUpdateBookmarkSnapshot(id);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <>
      {/* Left Floating Layers, Subregion & Live Top 5 Leaders HUD */}
      <AnimatePresence>
        {viewVisibility.layersPanel && (
          <motion.aside
            key="left-layers-hud"
            aria-label="Map data layers and filters"
            variants={leftPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="pointer-events-none fixed left-3 top-[4.5rem] z-20 flex flex-col gap-2 sm:left-5 sm:top-20"
          >
            {/* Mobile toggle button */}
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              onClick={() => setMobileLayersOpen((v) => !v)}
              aria-expanded={mobileLayersOpen}
              className="pointer-events-auto glass-interactive flex items-center gap-2 self-start rounded-xl glass-panel px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 md:hidden"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
              <span>{activeMeta.shortLabel}</span>
            </motion.button>

            {/* Desktop collapsed re-open chip */}
            <AnimatePresence>
              {desktopCollapsed && (
                <motion.button
                  key="desktop-layers-chip"
                  type="button"
                  variants={leftPanelVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  whileTap={TACTILE_TAP}
                  onClick={() => setDesktopCollapsed(false)}
                  aria-label="Expand map layers panel"
                  className="pointer-events-auto glass-interactive glow-cyan hidden md:flex items-center gap-2 self-start rounded-xl glass-panel px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white"
                >
                  <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  <span>{activeMeta.shortLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                </motion.button>
              )}
            </AnimatePresence>

            <div
              className={`pointer-events-auto w-[268px] max-h-[calc(100vh-11.5rem)] overflow-y-auto rounded-2xl glass-panel modal-luminous-shell p-3.5 atlas-scroll ${
                mobileLayersOpen ? 'block' : 'hidden'
              } ${desktopCollapsed ? 'md:hidden' : 'md:block'}`}
            >
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Heatmap Layer</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeMetric === 'aiReadiness'
                  ? 'Oxford / ITU'
                  : activeMetric === 'population'
                    ? 'UN Pop. / WB'
                    : activeMetric === 'unemployment'
                      ? 'ILO / WB'
                      : 'World Bank / OECD'}
              </span>
              <button
                type="button"
                onClick={() => setDesktopCollapsed(true)}
                aria-label="Collapse map layers panel"
                title="Collapse panel for full-screen map"
                className="hidden md:flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Photorealism Satellite Overlay Blend Control */}
          {visualTheme === 'photoreal' && (
            <div className="mt-2.5 rounded-xl border border-sky-400/25 bg-sky-500/10 p-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-sky-100">
                  <Satellite className="h-3 w-3 text-sky-300" aria-hidden="true" />
                  <span>Heatmap Overlay</span>
                </span>
                <span className="font-mono text-[10.5px] text-sky-200 tabular-nums">
                  {Math.round(photorealOverlayOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Photorealism economic heatmap overlay opacity"
                data-testid="photoreal-opacity-slider"
                min={0}
                max={65}
                step={5}
                value={Math.round(photorealOverlayOpacity * 100)}
                onChange={(e) => onChangePhotorealOverlayOpacity(Number(e.target.value) / 100)}
                className="mt-1.5 h-1.5 w-full cursor-pointer accent-sky-400"
              />
              <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>Pure Satellite</span>
                <span>Data Blend</span>
              </div>
            </div>
          )}

          {/* 5 Choropleth Modes */}
          <div
            role="radiogroup"
            aria-label="Choropleth heatmap metric"
            className="mt-2.5 flex flex-col gap-1"
          >
            {CHOROPLETH_METRICS.map((metric) => {
              const selected = metric.key === activeMetric;
              return (
                <button
                  key={metric.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeMetric(metric.key)}
                  className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                    selected
                      ? 'bg-cyan-600/15 dark:bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 font-medium border border-cyan-600/35 dark:border-cyan-400/35'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white border border-transparent'
                  }`}
                >
                  <span className="truncate">{metric.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dynamic Color Ramp Legend */}
          <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <div className="flex h-2 w-full overflow-hidden rounded-full ring-1 ring-slate-900/10 dark:ring-white/10">
              {CHOROPLETH_PALETTE.map((hex) => (
                <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-600 dark:text-slate-400 tabular-nums">
              {choroplethScale.min === 0 && choroplethScale.max === 1 ? (
                <>
                  <span>—</span>
                  <span>—</span>
                  <span>—</span>
                </>
              ) : (
                <>
                  <span>{formatMetricValue(activeMetric, minStop)}</span>
                  <span>{formatMetricValue(activeMetric, midStop)}</span>
                  <span>{formatMetricValue(activeMetric, maxStop)}</span>
                </>
              )}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-900/15 dark:border-white/15"
                style={{ backgroundColor: NO_DATA_FILL }}
              />
              <span>{DATA_NA_LABEL}</span>
            </div>
          </div>

          {/* Toggleable 4-Modality Trade & Travel Flow Overlays */}
          <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Trade &amp; Travel Channels
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">2D &amp; 3D</span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5">
              <button
                type="button"
                role="switch"
                aria-checked={particleLayers.shippingLanes}
                data-testid="toggle-shipping-lanes"
                onClick={() => onToggleParticleLayer('shippingLanes')}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  particleLayers.shippingLanes
                    ? 'bg-amber-500/15 text-amber-900 dark:text-amber-100 border border-amber-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Ship
                    className={`h-3.5 w-3.5 shrink-0 ${
                      particleLayers.shippingLanes
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Shipping Lanes</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    particleLayers.shippingLanes
                      ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                      : 'bg-slate-400/50 dark:bg-slate-600'
                  }`}
                />
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={particleLayers.airRoutes}
                data-testid="toggle-air-routes"
                onClick={() => onToggleParticleLayer('airRoutes')}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  particleLayers.airRoutes
                    ? 'bg-rose-500/15 text-rose-900 dark:text-rose-100 border border-rose-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Plane
                    className={`h-3.5 w-3.5 shrink-0 ${
                      particleLayers.airRoutes
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Air Cargo &amp; Aviation</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    particleLayers.airRoutes
                      ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.95)]'
                      : 'bg-slate-400/50 dark:bg-slate-600'
                  }`}
                />
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={particleLayers.railCorridors}
                data-testid="toggle-rail-corridors"
                onClick={() => onToggleParticleLayer('railCorridors')}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  particleLayers.railCorridors
                    ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-100 border border-emerald-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <TrainFront
                    className={`h-3.5 w-3.5 shrink-0 ${
                      particleLayers.railCorridors
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Rail &amp; Land Freight</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    particleLayers.railCorridors
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]'
                      : 'bg-slate-400/50 dark:bg-slate-600'
                  }`}
                />
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={particleLayers.internetCables}
                data-testid="toggle-internet-cables"
                onClick={() => onToggleParticleLayer('internetCables')}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  particleLayers.internetCables
                    ? 'bg-cyan-500/15 text-cyan-950 dark:text-cyan-100 border border-cyan-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Cable
                    className={`h-3.5 w-3.5 shrink-0 ${
                      particleLayers.internetCables
                        ? 'text-cyan-600 dark:text-cyan-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Internet Cables</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${
                    particleLayers.internetCables
                      ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)]'
                      : 'bg-slate-400/50 dark:bg-slate-600'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Earth Dynamics & Live Weather Disruption Layers */}
          <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Earth &amp; Ocean Dynamics
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">24–48h Live</span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5">
              <button
                type="button"
                role="switch"
                aria-checked={showOceanWaves}
                data-testid="toggle-ocean-waves"
                onClick={onToggleOceanWaves}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  showOceanWaves
                    ? 'bg-sky-500/15 text-sky-950 dark:text-sky-100 border border-sky-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Waves
                    className={`h-3.5 w-3.5 shrink-0 ${
                      showOceanWaves
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Topo Wave Lines</span>
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {showOceanWaves
                    ? oceanTurmoilCount > 0
                      ? `ON · ${oceanTurmoilCount}`
                      : 'ON'
                    : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={showWeatherDisruptions}
                data-testid="toggle-weather-disruptions"
                onClick={onToggleWeatherDisruptions}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  showWeatherDisruptions
                    ? 'bg-rose-500/14 text-rose-950 dark:text-rose-100 border border-rose-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CloudLightning
                    className={`h-3.5 w-3.5 shrink-0 ${
                      showWeatherDisruptions
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Hazards on Map</span>
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {showWeatherDisruptions ? `ON · ${weatherDisruptionsCount}` : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                aria-expanded={weatherPanelOpen}
                data-testid="open-weather-panel-hud"
                onClick={onToggleWeatherPanel}
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  weatherPanelOpen
                    ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-50 border border-cyan-500/45'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08]'
                }`}
              >
                <span className="truncate">Weather &amp; Ocean Watch</span>
                <span className="font-mono text-[10px] tabular-nums text-cyan-700 dark:text-cyan-300">
                  {weatherPanelOpen ? 'Hide' : 'Open'}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={autoFlowPopup}
                data-testid="toggle-auto-flow-popup"
                onClick={onToggleAutoFlowPopup}
                title="Automatically show the visual metric breakdown flow pop-up when clicking any country"
                className={`glass-interactive flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  autoFlowPopup
                    ? 'bg-emerald-500/14 text-emerald-950 dark:text-emerald-100 border border-emerald-500/40 font-medium'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <GitBranch
                    className={`h-3.5 w-3.5 shrink-0 ${
                      autoFlowPopup
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Click Flow Pop-up</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {autoFlowPopup ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>

          {/* Granular View Visibility Toggles inside Left View Pane */}
          <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Eye className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <span>Display &amp; Panels</span>
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">On / Off</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1">
              {(
                [
                  { key: 'heatmap' as const, label: 'Heatmap' },
                  { key: 'countryBorders' as const, label: 'Borders' },
                  { key: 'graticule' as const, label: 'Lat/Lon Grid' },
                  { key: 'smallNationPins' as const, label: 'Island Pins' },
                  { key: 'atmosphereClouds' as const, label: '3D Clouds' },
                  { key: 'bottomDock' as const, label: 'Bottom Dock' },
                  { key: 'countryLiveFeed' as const, label: 'Live Feed' },
                  { key: 'rightControls' as const, label: 'Right Bar' },
                  { key: 'mapHints' as const, label: 'Map Hints' },
                ] as const
              ).map((item) => {
                const on = viewVisibility[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    data-testid={`hud-toggle-${item.key}`}
                    onClick={() => onToggleViewVisibility(item.key)}
                    className={`glass-interactive flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                      on
                        ? 'bg-cyan-600/14 dark:bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 border border-cyan-600/30 dark:border-cyan-400/30 font-medium'
                        : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 border border-transparent hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="font-mono text-[9.5px] shrink-0">{on ? 'ON' : 'OFF'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saved Viewpoint Bookmarks Launcher inside Left HUD */}
          <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Bookmark className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <span>Saved Viewpoints</span>
              </span>
              <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                {bookmarks.length}/{MAX_SAVED_BOOKMARKS}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={isCapturingBookmark}
                onClick={() => void handleQuickCapture()}
                className="glass-interactive flex items-center justify-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/15 dark:bg-cyan-500/18 px-2 py-1.5 text-[11px] font-medium text-cyan-950 dark:text-cyan-50 hover:bg-cyan-600/22 dark:hover:bg-cyan-500/25 disabled:opacity-60 whitespace-nowrap"
              >
                {isCapturingBookmark ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Save View</span>
              </button>
              <button
                type="button"
                aria-expanded={bookmarksOpen}
                onClick={() => setBookmarksOpen((v) => !v)}
                className={`glass-interactive flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                  bookmarksOpen
                    ? 'bg-slate-900/12 dark:bg-white/14 text-slate-950 dark:text-white border border-slate-900/20 dark:border-white/25'
                    : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08]'
                }`}
              >
                <Bookmark className="h-3 w-3" aria-hidden="true" />
                <span>{bookmarksOpen ? 'Hide List' : 'Bookmarks'}</span>
              </button>
            </div>
          </div>

          {/* Subregion Filter (Africa Primary Focus) */}
          {regionFocus === 'africa' && (
            <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                African Subregion
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1">
                {AFRICA_SUBREGION_LIST.map((sub) => {
                  const active = subregion === sub;
                  const shortName = sub === 'All' ? 'All 54 Nations' : sub.replace(' Africa', '');
                  return (
                    <button
                      key={sub}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeSubregion(sub)}
                      className={`glass-interactive rounded-lg px-2 py-1.5 text-left text-[11px] font-medium whitespace-nowrap truncate ${
                        active
                          ? 'bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-100 border border-emerald-600/35 dark:border-emerald-400/40'
                          : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
                      }`}
                    >
                      {shortName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Ranked Top 5 Leaders (shown on taller viewports; compact screens use the Bottom Discovery Dock Top 5) */}
          {topRanked.length > 0 && (
            <div className="hidden [@media(min-height:840px)]:block mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {leadersScopeTitle}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  by {activeMeta.shortLabel}
                </span>
              </div>
              <ol className="mt-2 space-y-1" aria-label={`Top 5 ranked by ${activeMeta.label}`}>
                {topRanked.slice(0, 5).map((entry) => {
                  const isCurrent = selectedIso3 === entry.country.cca3;
                  return (
                    <li key={entry.country.cca3}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCountry(entry.country);
                          setMobileLayersOpen(false);
                        }}
                        className={`glass-interactive flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left ${
                          isCurrent
                            ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-slate-950 dark:text-white border border-cyan-600/35 dark:border-cyan-400/35'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07] hover:text-slate-950 dark:hover:text-white border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-3.5 font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                            {entry.rank}
                          </span>
                          <CountryFlag
                            svgUrl={entry.country.flagSvg}
                            pngUrl={entry.country.flagPng}
                            alt={entry.country.flagAlt}
                            iso2={entry.country.cca2}
                            size="xs"
                          />
                          <span className="truncate text-xs font-medium">{entry.country.name}</span>
                        </div>
                        <span className="font-mono text-[11px] font-medium text-cyan-800 dark:text-cyan-200 tabular-nums shrink-0">
                          {formatMetricValue(activeMetric, entry.value)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Right Floating Projection & Zoom Controls */}
      <AnimatePresence>
        {viewVisibility.rightControls && (
          <motion.div
            key="right-controls-hud"
            aria-label="Map projection and zoom controls"
            variants={floatingPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="pointer-events-none fixed right-3 top-[4.5rem] z-20 flex flex-col items-end gap-2 sm:right-5 sm:top-20"
          >
        {/* 2D/3D Projection Toggle + Viewpoint Bookmarks Trigger Row */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Viewpoint bookmarks controls"
            className="flex items-center gap-0.5 rounded-xl liquid-glass p-1"
          >
            <button
              type="button"
              disabled={isCapturingBookmark}
              data-testid="quick-save-bookmark-btn"
              onClick={() => void handleQuickCapture()}
              title="Capture current 2D/3D camera, screenshot & active layers as a bookmark"
              className="glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-60 whitespace-nowrap"
            >
              {isCapturingBookmark ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              ) : (
                <Camera className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">Save View</span>
            </button>
            <button
              type="button"
              aria-expanded={bookmarksOpen}
              data-testid="toggle-bookmarks-btn"
              onClick={() => setBookmarksOpen((v) => !v)}
              title="Open saved camera viewpoints & layer bookmarks"
              className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                bookmarksOpen
                  ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-900 dark:text-cyan-100 border border-cyan-600/35 dark:border-cyan-400/35'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white border border-transparent'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Bookmarks</span>
              {bookmarks.length > 0 && (
                <span className="font-mono text-[10.5px] tabular-nums text-cyan-700 dark:text-cyan-300">
                  {bookmarks.length}
                </span>
              )}
            </button>
          </div>

          <div
            role="group"
            aria-label="Map projection mode"
            className="relative flex items-center rounded-xl liquid-glass p-1"
          >
            <button
              type="button"
              onClick={() => onChangeProjection('2d')}
              aria-pressed={projectionMode === '2d'}
              title="Switch to 2D Flat Atlas (Press G)"
              className={`relative glass-interactive flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                projectionMode === '2d'
                  ? 'text-cyan-900 dark:text-cyan-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              {projectionMode === '2d' && (
                <motion.span
                  layoutId="projection-mode-pill"
                  transition={IOS_SNAPPY_SPRING}
                  className="absolute inset-0 rounded-lg bg-cyan-600/16 dark:bg-cyan-500/22 border border-cyan-600/35 dark:border-cyan-400/45 glow-cyan"
                />
              )}
              <MapIcon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
              <span className="relative z-10">2D Atlas</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeProjection('3d')}
              aria-pressed={projectionMode === '3d'}
              title="Switch to 3D Interactive Globe (Press G)"
              className={`relative glass-interactive flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                projectionMode === '3d'
                  ? 'text-cyan-900 dark:text-cyan-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              {projectionMode === '3d' && (
                <motion.span
                  layoutId="projection-mode-pill"
                  transition={IOS_SNAPPY_SPRING}
                  className="absolute inset-0 rounded-lg bg-cyan-600/16 dark:bg-cyan-500/22 border border-cyan-600/35 dark:border-cyan-400/45 glow-cyan"
                />
              )}
              <Globe2 className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
              <span className="relative z-10">3D Globe</span>
            </button>
          </div>
        </div>

        {/* Quick Liquid Glass Particle Overlay Strip (accessible even when left HUD is collapsed) */}
        <div
          role="group"
          aria-label="Quick global flow overlays"
          className="pointer-events-auto flex items-center gap-1 rounded-xl liquid-glass p-1"
        >
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            aria-pressed={particleLayers.shippingLanes}
            onClick={() => onToggleParticleLayer('shippingLanes')}
            title="Toggle Global Shipping Lanes"
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              particleLayers.shippingLanes
                ? 'bg-amber-500/20 text-amber-900 dark:text-amber-100 border border-amber-500/45 glow-amber'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
            }`}
          >
            <Ship className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Shipping</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            aria-pressed={particleLayers.airRoutes}
            onClick={() => onToggleParticleLayer('airRoutes')}
            title="Toggle Air Cargo & Aviation Corridors"
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              particleLayers.airRoutes
                ? 'bg-rose-500/20 text-rose-900 dark:text-rose-100 border border-rose-500/45 glow-rose'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
            }`}
          >
            <Plane className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Air</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            aria-pressed={particleLayers.railCorridors}
            onClick={() => onToggleParticleLayer('railCorridors')}
            title="Toggle Rail & Land Freight Corridors"
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              particleLayers.railCorridors
                ? 'bg-emerald-500/20 text-emerald-900 dark:text-emerald-100 border border-emerald-500/45 glow-emerald'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
            }`}
          >
            <TrainFront className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Rail</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            aria-pressed={particleLayers.internetCables}
            onClick={() => onToggleParticleLayer('internetCables')}
            title="Toggle Submarine Internet Cables"
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              particleLayers.internetCables
                ? 'bg-cyan-500/20 text-cyan-950 dark:text-cyan-100 border border-cyan-500/45 glow-cyan'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
            }`}
          >
            <Cable className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Cables</span>
          </motion.button>
          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-px bg-slate-900/12 dark:bg-white/15"
          />
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            role="switch"
            aria-checked={showOceanWaves}
            data-testid="quick-toggle-waves"
            onClick={onToggleOceanWaves}
            title="Toggle shore-converging topographical wave lines on or off"
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              showOceanWaves
                ? 'bg-sky-500/20 text-sky-950 dark:text-sky-100 border border-sky-500/45 glow-cyan'
                : 'text-slate-500 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
            }`}
          >
            <Waves className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Waves</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            role="switch"
            aria-checked={showWeatherDisruptions}
            data-testid="quick-toggle-hazards"
            onClick={onToggleWeatherDisruptions}
            title={
              showWeatherDisruptions
                ? 'Hide hazard markers on map'
                : 'Show hazard markers on map'
            }
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              showWeatherDisruptions
                ? 'bg-rose-500/20 text-rose-950 dark:text-rose-100 border border-rose-500/45 glow-rose'
                : 'text-slate-500 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
            }`}
          >
            <CloudLightning
              className={`h-3 w-3 ${
                showWeatherDisruptions
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Hazards</span>
            {showWeatherDisruptions && weatherDisruptionsCount > 0 && (
              <span className="font-mono text-[10px] tabular-nums text-rose-700 dark:text-rose-300">
                {weatherDisruptionsCount}
              </span>
            )}
          </motion.button>
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            aria-pressed={weatherPanelOpen}
            data-testid="open-weather-watch-btn"
            onClick={onToggleWeatherPanel}
            title="Open Live 24–48h Ocean Turmoil & Hazard Watch feed"
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              weatherPanelOpen
                ? 'bg-cyan-600/20 text-cyan-950 dark:text-cyan-100 border border-cyan-500/45 glow-cyan'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
            }`}
          >
            <Radio className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <span className="hidden md:inline">Watch</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            role="switch"
            aria-checked={viewVisibility.countryLiveFeed}
            data-testid="quick-toggle-live-feed"
            onClick={() => onToggleViewVisibility('countryLiveFeed')}
            title={
              viewVisibility.countryLiveFeed
                ? 'Hide bottom Country Live Feed ticker'
                : 'Show bottom Country Live Feed ticker'
            }
            className={`glass-interactive flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              viewVisibility.countryLiveFeed
                ? 'bg-emerald-500/20 text-emerald-950 dark:text-emerald-100 border border-emerald-500/45 glow-emerald'
                : 'text-slate-500 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                viewVisibility.countryLiveFeed
                  ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.9)]'
                  : 'bg-slate-400 dark:bg-slate-600'
              }`}
            />
            <span className="hidden md:inline">Live Feed</span>
          </motion.button>
        </div>

        {/* Zoom, Reset & 3D Auto-Spin Controls */}
        <div className="pointer-events-auto flex flex-col overflow-hidden rounded-xl liquid-glass">
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={onZoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="glass-interactive flex h-9 w-9 items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white border-b border-slate-900/10 dark:border-white/10"
          >
            <Plus className="h-4 w-4" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={onZoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="glass-interactive flex h-9 w-9 items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white border-b border-slate-900/10 dark:border-white/10"
          >
            <Minus className="h-4 w-4" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={onResetView}
            aria-label="Reset map view"
            title="Reset map view"
            className={`glass-interactive flex h-9 w-9 items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white ${
              projectionMode === '3d' ? 'border-b border-slate-900/10 dark:border-white/10' : ''
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </motion.button>
          {projectionMode === '3d' && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={onToggleGlobeAutoSpin}
              aria-pressed={globeAutoSpin}
              aria-label={globeAutoSpin ? 'Pause 3D globe orbit rotation' : 'Auto-rotate 3D globe'}
              title={globeAutoSpin ? 'Pause globe orbit spin' : 'Auto-rotate 3D globe'}
              data-testid="globe-autospin-btn"
              className={`glass-interactive flex h-9 w-9 items-center justify-center ${
                globeAutoSpin
                  ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-800 dark:text-cyan-200 glow-cyan'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {globeAutoSpin ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </motion.button>
          )}
        </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Viewpoint Bookmarks Panel (Camera + Viewport Screenshots + Layer Configurations) */}
      <AnimatePresence>
        {bookmarksOpen && (
          <motion.section
            key="bookmarks-panel"
            aria-label="Saved viewpoint bookmarks"
            data-testid="bookmarks-panel"
            variants={popoverZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`origin-top-right fixed z-30 flex w-[332px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl glass-panel modal-luminous-shell ${
              viewVisibility.rightControls
                ? 'right-14 sm:right-16 top-[10.25rem] sm:top-[10.75rem] max-h-[calc(100vh-15.5rem)]'
                : 'right-3 sm:right-5 top-[4.5rem] sm:top-20 max-h-[calc(100vh-11rem)]'
            }`}
          >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Bookmark className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <h2 className="truncate font-display text-xs font-semibold text-slate-950 dark:text-white">
                Viewpoint Bookmarks
              </h2>
              <span className="font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                {bookmarks.length}/{MAX_SAVED_BOOKMARKS}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBookmarksOpen(false)}
              aria-label="Close bookmarks panel"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Save Current Viewport Form */}
          <form
            onSubmit={(e) => void handleCreateBookmarkSubmit(e)}
            className="border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2.5"
          >
            <div className="flex items-center gap-1.5">
              <input
                ref={draftInputRef}
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={80}
                placeholder={suggestedBookmarkName}
                aria-label="Bookmark name"
                data-testid="bookmark-name-input"
                className="min-w-0 flex-1 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/70 dark:bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:border-cyan-500/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isCapturingBookmark}
                data-testid="save-bookmark-submit-btn"
                className="glass-interactive flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/18 dark:bg-cyan-500/22 px-2.5 py-1.5 text-xs font-medium text-cyan-950 dark:text-cyan-50 hover:bg-cyan-600/25 dark:hover:bg-cyan-500/30 disabled:opacity-60 whitespace-nowrap"
              >
                {isCapturingBookmark ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isCapturingBookmark ? 'Saving…' : 'Save'}</span>
              </button>
            </div>
            <p className="mt-1.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              Captures {projectionMode === '3d' ? '3D globe' : '2D map'} camera, viewport screenshot &amp; active layers.
            </p>
            <AnimatePresence>
              {bookmarkNotice && (
                <motion.div
                  key="bookmark-notice"
                  role="status"
                  aria-live="polite"
                  variants={popoverZoomVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="mt-1.5 rounded-md bg-cyan-600/14 dark:bg-cyan-500/18 border border-cyan-500/30 px-2 py-1 text-[11px] font-medium text-cyan-900 dark:text-cyan-100"
                >
                  {bookmarkNotice}
                </motion.div>
              )}
            </AnimatePresence>
          </form>

          {/* Saved Bookmarks List */}
          <div className="flex-1 overflow-y-auto px-3 py-2.5 atlas-scroll">
            {bookmarks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-900/15 dark:border-white/15 px-4 py-7 text-center">
                <Camera className="h-6 w-6 text-cyan-600/80 dark:text-cyan-400/80" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                  No viewpoints saved yet
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Snapshot any 2D or 3D camera angle with its viewport screenshot and active layer configuration.
                </p>
                <button
                  type="button"
                  disabled={isCapturingBookmark}
                  onClick={() => void handleCreateBookmarkSubmit()}
                  className="glass-interactive mt-3 flex items-center gap-1.5 rounded-lg border border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/16 dark:bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-950 dark:text-cyan-50 hover:bg-cyan-600/24 dark:hover:bg-cyan-500/28 disabled:opacity-60"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Current View</span>
                </button>
              </div>
            ) : (
              <ul className="space-y-2.5" aria-label="Saved viewport bookmarks">
                {bookmarks.map((bookmark) => {
                  const isActive = activeBookmarkId === bookmark.id;
                  const isEditing = editingId === bookmark.id;
                  const isUpdating = updatingId === bookmark.id;
                  const metaLine = summarizeBookmarkMeta(bookmark).join(' · ');

                  return (
                    <li
                      key={bookmark.id}
                      data-testid={`bookmark-card-${bookmark.id}`}
                      className={`overflow-hidden rounded-xl border transition-colors ${
                        isActive
                          ? 'border-cyan-500/55 bg-cyan-500/[0.08] dark:bg-cyan-500/[0.11]'
                          : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] hover:border-slate-900/20 dark:hover:border-white/20'
                      }`}
                    >
                      {/* Viewport Screenshot Preview (Click to Restore) */}
                      <button
                        type="button"
                        onClick={() => onRestoreBookmark(bookmark)}
                        aria-label={`Restore bookmark ${bookmark.name}`}
                        className="group relative block aspect-[16/9] w-full overflow-hidden bg-slate-950/90 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                      >
                        {bookmark.screenshotDataUrl ? (
                          <img
                            src={bookmark.screenshotDataUrl}
                            alt={`Saved viewport screenshot for ${bookmark.name}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-slate-900 via-slate-950 to-sky-950 text-slate-400">
                            {bookmark.camera.projectionMode === '3d' ? (
                              <Globe2 className="h-5 w-5 text-cyan-400/70" aria-hidden="true" />
                            ) : (
                              <MapIcon className="h-5 w-5 text-cyan-400/70" aria-hidden="true" />
                            )}
                            <span className="text-[10.5px]">Viewport preview unavailable</span>
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-0 flex items-end justify-between bg-gradient-to-t from-slate-950/75 via-transparent to-transparent px-2.5 py-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                          <span className="text-[11px] font-medium text-white">
                            Restore viewpoint &amp; layers
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-cyan-200">
                            {bookmark.camera.projectionMode === '3d'
                              ? `${bookmark.camera.zoom3d.toFixed(1)}×`
                              : `${bookmark.camera.zoom2d.toFixed(1)}×`}
                          </span>
                        </div>
                      </button>

                      {/* Card Details & Actions */}
                      <div className="px-2.5 py-2">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitRename(bookmark.id);
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setEditingName('');
                                }
                              }}
                              maxLength={80}
                              autoFocus
                              aria-label="Edit bookmark name"
                              className="min-w-0 flex-1 rounded-md border border-cyan-500/50 bg-white/85 dark:bg-slate-950/80 px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitRename(bookmark.id)}
                              aria-label="Save bookmark name"
                              className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-600/20 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-600/30"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditingName('');
                              }}
                              aria-label="Cancel rename"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-baseline justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onRestoreBookmark(bookmark)}
                              className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                            >
                              {bookmark.name}
                            </button>
                            {isActive && (
                              <span className="shrink-0 font-mono text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
                                Active
                              </span>
                            )}
                          </div>
                        )}

                        {/* Unboxed Metadata Row */}
                        <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-400">
                          {metaLine}
                        </p>

                        {/* Timestamp + Row Actions */}
                        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-900/[0.07] dark:border-white/[0.07] pt-1.5">
                          <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                            {formatBookmarkTimestamp(bookmark.createdAt)}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(bookmark.id);
                                setEditingName(bookmark.name);
                              }}
                              aria-label={`Rename ${bookmark.name}`}
                              title="Rename bookmark"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating || isCapturingBookmark}
                              onClick={() => void handleRefreshSnapshot(bookmark.id)}
                              aria-label={`Update snapshot for ${bookmark.name}`}
                              title="Overwrite with current camera, screenshot & layers"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-cyan-700 dark:hover:text-cyan-300 disabled:opacity-50 transition-colors"
                            >
                              <RefreshCw className={`h-3 w-3 ${isUpdating ? 'animate-spin' : ''}`} />
                            </button>
                            {bookmark.screenshotDataUrl && (
                              <button
                                type="button"
                                onClick={() => handleDownloadScreenshot(bookmark)}
                                aria-label={`Download screenshot for ${bookmark.name}`}
                                title="Download viewport screenshot (JPG)"
                                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                              >
                                <Download className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteBookmark(bookmark.id)}
                              aria-label={`Delete ${bookmark.name}`}
                              title="Delete bookmark"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer: Local Storage Status & Inline 2-Step Clear All */}
          {bookmarks.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 px-3.5 py-2 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">Saved locally</span>
              {confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllBookmarks();
                      setConfirmClearAll(false);
                    }}
                    className="rounded-md bg-rose-500/18 px-2 py-0.5 text-[11px] font-medium text-rose-800 dark:text-rose-200 hover:bg-rose-500/28"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
                >
                  Clear All
                </button>
              )}
            </div>
          )}
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
