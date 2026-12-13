import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Cable,
  Camera,
  Check,
  ChevronRight,
  CloudLightning,
  Compass,
  Download,
  Globe2,
  Layers,
  Loader2,
  Map as MapIcon,
  Minus,
  Orbit,
  Pause,
  Pencil,
  Plane,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Satellite,
  Ship,
  Sparkles,
  TrainFront,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CHOROPLETH_METRICS,
  CHOROPLETH_PALETTE,
} from '../data/africaConstants';
import {
  getRegionLabel,
  getSubregionHeadingForRegion,
  getSubregionOptionsForRegion,
} from '../data/continents';
import { MAP_TYPE_BY_ID } from '../data/mapTypes';
import type {
  AtlasBookmark,
  ChoroplethMetricKey,
  MapParticleLayers,
  MapTypeId,
  ProjectionMode,
  RegionFocus,
  SubregionFilter,
  ViewVisibilityConfig,
  VisualTheme,
} from '../types/atlas';
import {
  MAX_SAVED_BOOKMARKS,
  buildDefaultBookmarkName,
  formatBookmarkTimestamp,
  slugifyBookmarkFilename,
  summarizeBookmarkMeta,
} from '../utils/bookmarks';
import {
  floatingPanelVariants,
  leftPanelVariants,
  tabPanelFadeVariants,
} from '../utils/motionPresets';
import { MobileBottomSheet } from './MobileBottomSheet';

interface MapControlsHudProps {
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  visualTheme: VisualTheme;
  photorealOverlayOpacity: number;
  globeAutoSpin: boolean;
  cinematicFlyover: boolean;
  particleLayers: MapParticleLayers;
  viewVisibility: ViewVisibilityConfig;
  showOceanWaves: boolean;
  showWeatherDisruptions: boolean;
  oceanTurmoilCount: number;
  weatherDisruptionsCount: number;
  weatherPanelOpen: boolean;
  activeMetric: ChoroplethMetricKey;
  activeMapType?: MapTypeId;
  mapGalleryOpen?: boolean;
  projectionMode: ProjectionMode;
  studioOpen: boolean;
  isMobile?: boolean;
  spatialHudHidden?: boolean;
  leftHudHidden?: boolean;
  drawerOpen?: boolean;
  topLeftMaxHeightCss?: string;
  selectedCountryName?: string | null;
  bookmarks: AtlasBookmark[];
  activeBookmarkId: string | null;
  isCapturingBookmark: boolean;
  bookmarkNotice: string | null;
  onToggleMapGallery?: () => void;
  onToggleStudio: () => void;
  onCloseStudio: () => void;
  onSaveBookmark: (customName?: string) => Promise<void> | void;
  onRestoreBookmark: (bookmark: AtlasBookmark) => void;
  onRenameBookmark: (id: string, nextName: string) => void;
  onUpdateBookmarkSnapshot: (id: string) => Promise<void> | void;
  onDeleteBookmark: (id: string) => void;
  onClearAllBookmarks: () => void;
  onChangeMetric: (metric: ChoroplethMetricKey) => void;
  onChangeSubregion: (subregion: SubregionFilter) => void;
  onChangeProjection: (mode: ProjectionMode) => void;
  onChangePhotorealOverlayOpacity: (val: number) => void;
  onToggleGlobeAutoSpin: () => void;
  onToggleCinematicFlyover: () => void;
  onToggleParticleLayer: (layer: keyof MapParticleLayers) => void;
  onToggleViewVisibility: (key: keyof ViewVisibilityConfig) => void;
  onToggleOceanWaves: () => void;
  onToggleWeatherDisruptions: () => void;
  onToggleWeatherPanel: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

type StudioTab = 'data' | 'overlays' | 'views';

export function MapControlsHud({
  regionFocus,
  subregion,
  visualTheme,
  photorealOverlayOpacity,
  globeAutoSpin,
  cinematicFlyover,
  particleLayers,
  viewVisibility,
  showOceanWaves,
  showWeatherDisruptions,
  oceanTurmoilCount,
  weatherDisruptionsCount,
  weatherPanelOpen,
  activeMetric,
  activeMapType = 'choropleth',
  mapGalleryOpen = false,
  projectionMode,
  studioOpen,
  isMobile = false,
  spatialHudHidden = false,
  leftHudHidden = false,
  drawerOpen = false,
  topLeftMaxHeightCss = 'calc(100dvh - 15rem)',
  selectedCountryName = null,
  bookmarks,
  activeBookmarkId,
  isCapturingBookmark,
  bookmarkNotice,
  onToggleMapGallery,
  onToggleStudio,
  onCloseStudio,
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
  onToggleCinematicFlyover,
  onToggleParticleLayer,
  onToggleViewVisibility,
  onToggleOceanWaves,
  onToggleWeatherDisruptions,
  onToggleWeatherPanel,
  onZoomIn,
  onZoomOut,
  onResetView,
}: MapControlsHudProps) {
  const [studioTab, setStudioTab] = useState<StudioTab>('data');
  const [draftName, setDraftName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const draftInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!studioOpen) {
      setConfirmClearAll(false);
      setEditingId(null);
    }
  }, [studioOpen]);

  const activeMeta =
    CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0];

  const activeFlowsCount =
    (particleLayers.shippingLanes ? 1 : 0) +
    (particleLayers.airRoutes ? 1 : 0) +
    (particleLayers.railCorridors ? 1 : 0) +
    (particleLayers.internetCables ? 1 : 0);

  const activeOverlaysCount =
    activeFlowsCount +
    (showOceanWaves ? 1 : 0) +
    (showWeatherDisruptions ? 1 : 0);

  type MapLensPresetId = 'clean' | 'trade' | 'climate' | 'telemetry';

  const applyMapLensPreset = (preset: MapLensPresetId) => {
    const target: {
      shippingLanes: boolean;
      airRoutes: boolean;
      railCorridors: boolean;
      internetCables: boolean;
      oceanWaves: boolean;
      hazards: boolean;
      atmosphereClouds: boolean;
      graticule: boolean;
    } =
      preset === 'clean'
        ? {
            shippingLanes: false,
            airRoutes: false,
            railCorridors: false,
            internetCables: false,
            oceanWaves: false,
            hazards: false,
            atmosphereClouds: false,
            graticule: false,
          }
        : preset === 'trade'
          ? {
              shippingLanes: true,
              airRoutes: true,
              railCorridors: true,
              internetCables: true,
              oceanWaves: false,
              hazards: false,
              atmosphereClouds: false,
              graticule: true,
            }
          : preset === 'climate'
            ? {
                shippingLanes: false,
                airRoutes: false,
                railCorridors: false,
                internetCables: false,
                oceanWaves: true,
                hazards: true,
                atmosphereClouds: true,
                graticule: true,
              }
            : {
                shippingLanes: true,
                airRoutes: true,
                railCorridors: true,
                internetCables: true,
                oceanWaves: true,
                hazards: true,
                atmosphereClouds: true,
                graticule: true,
              };

    if (particleLayers.shippingLanes !== target.shippingLanes) {
      onToggleParticleLayer('shippingLanes');
    }
    if (particleLayers.airRoutes !== target.airRoutes) {
      onToggleParticleLayer('airRoutes');
    }
    if (particleLayers.railCorridors !== target.railCorridors) {
      onToggleParticleLayer('railCorridors');
    }
    if (particleLayers.internetCables !== target.internetCables) {
      onToggleParticleLayer('internetCables');
    }
    if (showOceanWaves !== target.oceanWaves) {
      onToggleOceanWaves();
    }
    if (showWeatherDisruptions !== target.hazards) {
      onToggleWeatherDisruptions();
    }
    if (viewVisibility.atmosphereClouds !== target.atmosphereClouds) {
      onToggleViewVisibility('atmosphereClouds');
    }
    if (viewVisibility.graticule !== target.graticule) {
      onToggleViewVisibility('graticule');
    }
  };

  const activeLensPreset: MapLensPresetId | null =
    !particleLayers.shippingLanes &&
    !particleLayers.airRoutes &&
    !particleLayers.railCorridors &&
    !particleLayers.internetCables &&
    !showOceanWaves &&
    !showWeatherDisruptions
      ? 'clean'
      : particleLayers.shippingLanes &&
          particleLayers.airRoutes &&
          particleLayers.railCorridors &&
          particleLayers.internetCables &&
          showOceanWaves &&
          showWeatherDisruptions
        ? 'telemetry'
        : particleLayers.shippingLanes &&
            particleLayers.airRoutes &&
            particleLayers.railCorridors &&
            particleLayers.internetCables &&
            !showOceanWaves &&
            !showWeatherDisruptions
          ? 'trade'
          : !particleLayers.shippingLanes &&
              !particleLayers.airRoutes &&
              !particleLayers.railCorridors &&
              !particleLayers.internetCables &&
              showOceanWaves &&
              showWeatherDisruptions
            ? 'climate'
            : null;

  const suggestedBookmarkName = buildDefaultBookmarkName({
    regionFocus,
    subregion,
    projectionMode,
    activeMetric,
    selectedCountryName,
  });

  const flyoverTargetLabel =
    selectedCountryName ??
    (regionFocus !== 'global' && subregion !== 'All'
      ? subregion
      : getRegionLabel(regionFocus));

  const handleCreateBookmarkSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isCapturingBookmark) return;
    const trimmed = draftName.trim();
    await onSaveBookmark(trimmed || undefined);
    setDraftName('');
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

  const studioTabSwitcher = (
    <div
      role="tablist"
      aria-label="Map Studio sections"
      className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/[0.06] dark:bg-slate-950/60 p-1 border border-slate-900/10 dark:border-white/10"
    >
      {(
        [
          { id: 'data' as const, label: 'Data' },
          {
            id: 'overlays' as const,
            label: activeOverlaysCount > 0 ? `Layers (${activeOverlaysCount})` : 'Layers',
          },
          {
            id: 'views' as const,
            label: bookmarks.length > 0 ? `Views (${bookmarks.length})` : 'Views',
          },
        ] as const
      ).map((tab) => {
        const active = studioTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`studio-tab-${tab.id}`}
            onClick={() => setStudioTab(tab.id)}
            className={`min-h-[34px] rounded-lg py-1.5 text-xs md:text-[11px] font-semibold transition-colors whitespace-nowrap ${
              active
                ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-50 border border-cyan-600/35 dark:border-cyan-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const studioTabBody = (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={studioTab}
        variants={tabPanelFadeVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
      >
                  {/* TAB 1: DATA (Choropleth Metrics, Satellite Blend, Subregion) */}
                  {studioTab === 'data' && (
                    <div className="space-y-3">
                      {visualTheme === 'photoreal' && (
                        <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-2.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex items-center gap-1.5 font-medium text-sky-900 dark:text-sky-100">
                              <Satellite className="h-3 w-3 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                              <span>Data Color Blend</span>
                            </span>
                            <span className="font-mono text-[10.5px] text-sky-700 dark:text-sky-200 tabular-nums">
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
                          <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                            <span>Pure Satellite</span>
                            <span>Data Blend</span>
                          </div>
                        </div>
                      )}

                      {/* Subregion Filter (All Continents: Africa, Europe, Asia, Americas, Oceania) */}
                      {(() => {
                        const subregionOptions = getSubregionOptionsForRegion(regionFocus);
                        const subregionHeading = getSubregionHeadingForRegion(regionFocus);
                        if (subregionOptions.length === 0) return null;
                        return (
                          <div data-testid="continent-subregion-section">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                {subregionHeading ?? 'Subregion'}
                              </span>
                              {subregion !== 'All' && (
                                <button
                                  type="button"
                                  onClick={() => onChangeSubregion('All')}
                                  className="text-[10px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-1">
                              {subregionOptions.map((sub) => {
                                const active = subregion === sub.id;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    aria-pressed={active}
                                    data-testid={`subregion-btn-${sub.id
                                      .toLowerCase()
                                      .replace(/[^a-z0-9]+/g, '-')}`}
                                    onClick={() => onChangeSubregion(sub.id)}
                                    title={sub.label}
                                    className={`glass-interactive rounded-xl px-2.5 py-1.5 text-left text-[11px] font-medium whitespace-nowrap truncate ${
                                      active
                                        ? 'bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-100 border border-emerald-600/35 dark:border-emerald-400/40 glow-emerald'
                                        : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07] border border-transparent'
                                    }`}
                                  >
                                    {sub.shortLabel}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      <div className={regionFocus !== 'global' ? 'border-t border-slate-900/10 dark:border-white/10 pt-3' : ''}>
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                          <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Map Data Metric ({CHOROPLETH_METRICS.length})
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 truncate max-w-[115px]">
                            {activeMeta.sourceCredit}
                          </span>
                        </div>
                        <div
                          role="radiogroup"
                          aria-label="Map data metric"
                          className="space-y-2"
                        >
                          {(['Economy', 'Demographics', 'Digital & Energy', 'Labor'] as const).map(
                            (category) => {
                              const categoryMetrics = CHOROPLETH_METRICS.filter(
                                (m) => m.category === category
                              );
                              if (categoryMetrics.length === 0) return null;
                              return (
                                <div key={category}>
                                  <div className="mb-1 px-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                    {category}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1">
                                    {categoryMetrics.map((metric, idx) => {
                                      const selected = metric.key === activeMetric;
                                      const spanFull =
                                        categoryMetrics.length % 2 === 1 &&
                                        idx === categoryMetrics.length - 1;
                                      return (
                                        <button
                                          key={metric.key}
                                          type="button"
                                          role="radio"
                                          aria-checked={selected}
                                          data-testid={`metric-radio-${metric.key}`}
                                          onClick={() => onChangeMetric(metric.key)}
                                          title={metric.label}
                                          className={`glass-interactive flex items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-left text-[11px] ${
                                            spanFull ? 'col-span-2' : ''
                                          } ${
                                            selected
                                              ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-50 font-semibold border border-cyan-600/35 dark:border-cyan-400/40 glow-cyan'
                                              : 'bg-slate-900/[0.03] dark:bg-white/[0.025] text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06] border border-transparent'
                                          }`}
                                        >
                                          <span className="truncate">{metric.shortLabel}</span>
                                          {selected && (
                                            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: LAYERS & SCENE LENSES (1-Click Presets, Global Networks, Live Signals, Cartography) */}
                  {studioTab === 'overlays' && (
                    <div className="space-y-3.5">
                      {/* 1-Click Visual Scene Lenses */}
                      <div data-testid="map-lens-presets">
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                          <span className="flex items-center gap-1 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            <Sparkles className="h-3 w-3 text-cyan-500" aria-hidden="true" />
                            <span>Quick Scene Lenses</span>
                          </span>
                          <span className="text-[10px] text-slate-500">1-click setup</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              {
                                id: 'clean' as const,
                                label: 'Clean Planet',
                                desc: 'Borders & data only',
                                accent: 'from-slate-500/25 to-cyan-500/20',
                              },
                              {
                                id: 'trade' as const,
                                label: 'Global Trade',
                                desc: 'Sea, air, rail & fiber',
                                accent: 'from-amber-500/25 to-cyan-500/20',
                              },
                              {
                                id: 'climate' as const,
                                label: 'Weather & Seas',
                                desc: 'Storms, waves & clouds',
                                accent: 'from-sky-500/25 to-rose-500/20',
                              },
                              {
                                id: 'telemetry' as const,
                                label: 'All Live Layers',
                                desc: 'Every live layer on',
                                accent: 'from-emerald-500/25 to-indigo-500/20',
                              },
                            ] as const
                          ).map((lens) => {
                            const active = activeLensPreset === lens.id;
                            return (
                              <button
                                key={lens.id}
                                type="button"
                                aria-pressed={active}
                                data-testid={`lens-preset-${lens.id}`}
                                onClick={() => applyMapLensPreset(lens.id)}
                                className={`glass-interactive relative overflow-hidden rounded-xl border px-2.5 py-2 text-left transition-all ${
                                  active
                                    ? 'border-cyan-500/55 bg-cyan-500/15 text-cyan-950 dark:text-cyan-50 shadow-sm'
                                    : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-800 dark:text-slate-200 hover:border-cyan-500/35'
                                }`}
                              >
                                <div
                                  className={`pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${lens.accent}`}
                                  aria-hidden="true"
                                />
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-semibold truncate">
                                    {lens.label}
                                  </span>
                                  {active && (
                                    <Check
                                      className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-300"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                                <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {lens.desc}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Global Networks (Trade, Aviation, Rail, Fiber) */}
                      <div className="border-t border-slate-900/10 dark:border-white/10 pt-3">
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                          <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Global Networks
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                            {activeFlowsCount}/4 active
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={particleLayers.shippingLanes}
                            data-testid="toggle-shipping-lanes"
                            onClick={() => onToggleParticleLayer('shippingLanes')}
                            className={`glass-interactive flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs ${
                              particleLayers.shippingLanes
                                ? 'bg-amber-500/14 text-amber-950 dark:text-amber-100 border border-amber-500/40 font-medium'
                                : 'bg-slate-900/[0.035] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Ship
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  particleLayers.shippingLanes ? 'text-amber-500' : 'text-slate-500'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 text-left">
                                <span className="block truncate leading-tight">Shipping Lanes</span>
                                <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  Maritime chokepoints &amp; cargo routes
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                particleLayers.shippingLanes
                                  ? 'bg-amber-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  particleLayers.shippingLanes ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={particleLayers.airRoutes}
                            data-testid="toggle-air-routes"
                            onClick={() => onToggleParticleLayer('airRoutes')}
                            className={`glass-interactive flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs ${
                              particleLayers.airRoutes
                                ? 'bg-sky-500/14 text-sky-950 dark:text-sky-100 border border-sky-500/40 font-medium'
                                : 'bg-slate-900/[0.035] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Plane
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  particleLayers.airRoutes ? 'text-sky-500' : 'text-slate-500'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 text-left">
                                <span className="block truncate leading-tight">Aviation &amp; Air Cargo</span>
                                <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  19 real-world flight corridors
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                particleLayers.airRoutes
                                  ? 'bg-sky-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  particleLayers.airRoutes ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={particleLayers.railCorridors}
                            data-testid="toggle-rail-corridors"
                            onClick={() => onToggleParticleLayer('railCorridors')}
                            className={`glass-interactive flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs ${
                              particleLayers.railCorridors
                                ? 'bg-emerald-500/14 text-emerald-950 dark:text-emerald-100 border border-emerald-500/40 font-medium'
                                : 'bg-slate-900/[0.035] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <TrainFront
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  particleLayers.railCorridors ? 'text-emerald-500' : 'text-slate-500'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 text-left">
                                <span className="block truncate leading-tight">Rail &amp; Land Freight</span>
                                <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  Overland trade &amp; mineral lines
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                particleLayers.railCorridors
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  particleLayers.railCorridors ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={particleLayers.internetCables}
                            data-testid="toggle-internet-cables"
                            onClick={() => onToggleParticleLayer('internetCables')}
                            className={`glass-interactive flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs ${
                              particleLayers.internetCables
                                ? 'bg-cyan-500/14 text-cyan-950 dark:text-cyan-100 border border-cyan-500/40 font-medium'
                                : 'bg-slate-900/[0.035] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Cable
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  particleLayers.internetCables ? 'text-cyan-500' : 'text-slate-500'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 text-left">
                                <span className="block truncate leading-tight">Submarine Fiber Cables</span>
                                <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  Global undersea internet backbone
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                particleLayers.internetCables
                                  ? 'bg-cyan-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  particleLayers.internetCables ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Earth & Ocean Live Signals */}
                      <div className="border-t border-slate-900/10 dark:border-white/10 pt-3">
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                          <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Atmosphere &amp; Ocean Live
                          </span>
                          <span className="text-[10px] text-slate-500">Updated every 24–48 hrs</span>
                        </div>
                        <div className="grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={showOceanWaves}
                            data-testid="toggle-ocean-waves"
                            onClick={onToggleOceanWaves}
                            className={`glass-interactive flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs ${
                              showOceanWaves
                                ? 'bg-sky-500/14 text-sky-950 dark:text-sky-100 border border-sky-500/40 font-medium'
                                : 'bg-slate-900/[0.035] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Waves className="h-3.5 w-3.5 text-sky-500 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 text-left">
                                <span className="block truncate leading-tight">Ocean Waves &amp; Swells</span>
                                <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  {oceanTurmoilCount > 0
                                    ? `${oceanTurmoilCount} active storm & rough sea zones`
                                    : 'Live coastal currents & swells'}
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                showOceanWaves ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  showOceanWaves ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={showWeatherDisruptions}
                            data-testid="toggle-weather-disruptions"
                            onClick={onToggleWeatherDisruptions}
                            className={`glass-interactive flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs ${
                              showWeatherDisruptions
                                ? 'bg-rose-500/14 text-rose-950 dark:text-rose-100 border border-rose-500/40 font-medium'
                                : 'bg-slate-900/[0.035] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <CloudLightning
                                className="h-3.5 w-3.5 text-rose-500 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="min-w-0 text-left">
                                <span className="block truncate leading-tight">Live Natural Hazards</span>
                                <span className="block truncate text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                  {weatherDisruptionsCount} storms, quakes &amp; wildfires
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                showWeatherDisruptions
                                  ? 'bg-rose-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  showWeatherDisruptions ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            aria-expanded={weatherPanelOpen}
                            data-testid="open-weather-panel-hud"
                            onClick={onToggleWeatherPanel}
                            className={`glass-interactive flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium ${
                              weatherPanelOpen
                                ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-50 border border-cyan-500/45'
                                : 'bg-slate-900/[0.04] dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 border border-slate-900/10 dark:border-white/10'
                            }`}
                          >
                            <span>Open Weather &amp; Hazard Feed</span>
                            <ChevronRight
                              className={`h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300 transition-transform ${
                                weatherPanelOpen ? 'rotate-90' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>

                      {/* Cartography Details */}
                      <div className="border-t border-slate-900/10 dark:border-white/10 pt-3">
                        <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Map Details
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { key: 'heatmap' as const, label: 'Data Colors' },
                              { key: 'countryBorders' as const, label: 'Borders' },
                              { key: 'graticule' as const, label: 'Map Grid Lines' },
                              { key: 'smallNationPins' as const, label: 'Island Pins' },
                              { key: 'atmosphereClouds' as const, label: '3D Clouds' },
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
                                className={`glass-interactive flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] ${
                                  on
                                    ? 'bg-cyan-600/14 dark:bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 border border-cyan-600/35 dark:border-cyan-400/35 font-medium'
                                    : 'bg-slate-900/[0.04] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 border border-transparent'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                <span
                                  aria-hidden="true"
                                  className={`h-2 w-2 rounded-full shrink-0 ${
                                    on ? 'bg-cyan-500' : 'bg-slate-400/40 dark:bg-slate-600'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: SAVED VIEWPOINTS (Inline Bookmarks Manager) */}
                  {studioTab === 'views' && (
                    <div className="space-y-3">
                      <form onSubmit={(e) => void handleCreateBookmarkSubmit(e)} className="space-y-2">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Save Current Viewpoint
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-slate-500">
                            {bookmarks.length}/{MAX_SAVED_BOOKMARKS}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={draftInputRef}
                            type="text"
                            maxLength={80}
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            placeholder={suggestedBookmarkName}
                            aria-label="Custom bookmark name"
                            data-testid="bookmark-name-input"
                            className="min-w-0 flex-1 rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-slate-950/60 px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={isCapturingBookmark}
                            data-testid="quick-save-bookmark-btn"
                            title="Capture current camera, layers, and screenshot"
                            className="glass-interactive flex items-center gap-1 rounded-xl border border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/18 dark:bg-cyan-500/22 px-2.5 py-1.5 text-xs font-semibold text-cyan-950 dark:text-cyan-50 hover:bg-cyan-600/25 disabled:opacity-60 shrink-0"
                          >
                            {isCapturingBookmark ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>Save</span>
                          </button>
                        </div>
                      </form>

                      {bookmarkNotice && (
                        <div
                          role="status"
                          className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-medium text-cyan-900 dark:text-cyan-200"
                        >
                          {bookmarkNotice}
                        </div>
                      )}

                      {bookmarks.length === 0 ? (
                        <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.02] px-3 py-5 text-center">
                          <Bookmark className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                          <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                            No saved viewpoints yet
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Save your 2D/3D camera angle, active map style, and layers to jump back anytime.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Saved Library
                            </span>
                            {!confirmClearAll ? (
                              <button
                                type="button"
                                onClick={() => setConfirmClearAll(true)}
                                className="text-[10.5px] text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                              >
                                Clear all
                              </button>
                            ) : (
                              <span className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClearAllBookmarks();
                                    setConfirmClearAll(false);
                                  }}
                                  className="font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmClearAll(false)}
                                  className="text-slate-500 hover:underline"
                                >
                                  Cancel
                                </button>
                              </span>
                            )}
                          </div>

                          {bookmarks.map((bm) => {
                            const isActive = activeBookmarkId === bm.id;
                            const isEditing = editingId === bm.id;
                            const isUpdating = updatingId === bm.id;

                            return (
                              <div
                                key={bm.id}
                                data-testid={`bookmark-card-${bm.id}`}
                                className={`overflow-hidden rounded-xl border transition-colors ${
                                  isActive
                                    ? 'border-cyan-500/45 bg-cyan-500/10'
                                    : 'border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-slate-900/45'
                                }`}
                              >
                                {bm.screenshotDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() => onRestoreBookmark(bm)}
                                    className="block w-full overflow-hidden border-b border-slate-900/10 dark:border-white/10"
                                  >
                                    <img
                                      src={bm.screenshotDataUrl}
                                      alt={`Preview of ${bm.name}`}
                                      className="h-24 w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                                    />
                                  </button>
                                )}
                                <div className="p-2.5">
                                  {isEditing ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={editingName}
                                        onChange={(e) => setEditingName(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleCommitRename(bm.id);
                                          if (e.key === 'Escape') setEditingId(null);
                                        }}
                                        autoFocus
                                        className="min-w-0 flex-1 rounded-lg border border-cyan-500/50 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleCommitRename(bm.id)}
                                        aria-label="Save bookmark name"
                                        className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-600 text-white"
                                      >
                                        <Check className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingId(null)}
                                        aria-label="Cancel rename"
                                        className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onRestoreBookmark(bm)}
                                      className="block w-full text-left"
                                    >
                                      <div className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                                        {bm.name}
                                      </div>
                                      <div className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                                        {summarizeBookmarkMeta(bm)} · {formatBookmarkTimestamp(bm.createdAt)}
                                      </div>
                                    </button>
                                  )}

                                  <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-900/8 dark:border-white/8 pt-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(bm.id);
                                        setEditingName(bm.name);
                                      }}
                                      aria-label={`Rename ${bm.name}`}
                                      title="Rename"
                                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating || isCapturingBookmark}
                                      onClick={() => void handleRefreshSnapshot(bm.id)}
                                      aria-label={`Update snapshot for ${bm.name}`}
                                      title="Overwrite with current view"
                                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
                                    >
                                      <RefreshCw className={`h-3 w-3 ${isUpdating ? 'animate-spin' : ''}`} />
                                    </button>
                                    {bm.screenshotDataUrl && (
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadScreenshot(bm)}
                                        aria-label={`Download PNG for ${bm.name}`}
                                        title="Download PNG snapshot"
                                        className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                                      >
                                        <Download className="h-3 w-3" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onDeleteBookmark(bm.id)}
                                      aria-label={`Delete ${bm.name}`}
                                      title="Delete"
                                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
      </motion.div>
    </AnimatePresence>
  );

  const showRightControls = viewVisibility.rightControls && !spatialHudHidden;

  return (
    <>
      {/* LEFT / SHEET ZONE: 3-Tab Map Studio (Desktop floating panel at z-30; Mobile bottom sheet at z-[60]) */}
      {viewVisibility.layersPanel &&
        (isMobile ? (
          <MobileBottomSheet
            open={studioOpen}
            title="Map Layers"
            subtitle={`${activeMeta.shortLabel}${activeFlowsCount > 0 ? ` · ${activeFlowsCount} flow${activeFlowsCount > 1 ? 's' : ''} active` : ''}`}
            icon={<Layers className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
            testId="map-studio-mobile-sheet"
            closeLabel="Close map layers"
            onClose={onCloseStudio}
          >
            <div className="space-y-3">
              {studioTabSwitcher}
              {studioTabBody}
            </div>
          </MobileBottomSheet>
        ) : !leftHudHidden ? (
          <aside
            aria-label="Map Studio layers, overlays, and saved views"
            className={`pointer-events-none fixed left-[calc(var(--safe-left)+1rem)] top-[var(--atlas-hud-top)] flex flex-col items-start ${
              studioOpen ? 'z-30' : 'z-20'
            }`}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {!studioOpen ? (
                <motion.div
                  key="studio-tucked-group"
                  variants={leftPanelVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="pointer-events-auto flex items-center gap-2"
                >
                  {onToggleMapGallery && (
                    <button
                      type="button"
                      data-testid="map-types-toggle"
                      onClick={onToggleMapGallery}
                      aria-expanded={mapGalleryOpen}
                      title="Pick a map style (Political, Terrain, Climate, Roads & more)"
                      className={`glass-interactive flex h-9 items-center gap-2 rounded-2xl liquid-glass px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        mapGalleryOpen
                          ? 'border-sky-500/60 bg-sky-500/15 text-sky-950 dark:text-sky-100'
                          : 'text-slate-800 dark:text-slate-100 hover:border-sky-500/45'
                      }`}
                    >
                      <Compass className="h-3.5 w-3.5 text-sky-500 shrink-0" aria-hidden="true" />
                      <span className="font-semibold">Map Style</span>
                      <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {MAP_TYPE_BY_ID[activeMapType]?.shortName ?? 'Color Data'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="hidden sm:flex h-1.5 w-7 overflow-hidden rounded-full ring-1 ring-slate-900/10 dark:ring-white/15"
                      >
                        {(MAP_TYPE_BY_ID[activeMapType]?.previewPalette ?? CHOROPLETH_PALETTE.slice(0, 4)).map((hex, idx) => (
                          <span key={`${hex}-${idx}`} className="flex-1" style={{ backgroundColor: hex }} />
                        ))}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="map-studio-toggle"
                    onClick={onToggleStudio}
                    aria-expanded={false}
                    title="Change what colors show (GDP, Population, Internet) & toggle flight routes or weather"
                    className="glass-interactive flex h-9 items-center gap-2 rounded-2xl liquid-glass px-3.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/40 whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                    <span className="font-semibold">Map Data</span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{activeMeta.shortLabel}</span>
                    {activeFlowsCount > 0 && (
                      <span className="flex items-center gap-1 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        +{activeFlowsCount}
                      </span>
                    )}
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="studio-expanded"
                  variants={leftPanelVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  data-testid="map-studio-panel"
                  style={{ maxHeight: topLeftMaxHeightCss }}
                  className="pointer-events-auto w-[300px] max-w-[calc(100vw-2rem)] flex flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell"
                >
                  {/* Studio Header with 1-Click Maps Switch & Clear X Close Button */}
                  <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span className="font-display text-xs font-bold tracking-wide text-slate-950 dark:text-white">
                        Map Layers
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {onToggleMapGallery && (
                        <button
                          type="button"
                          onClick={onToggleMapGallery}
                          title="Browse all 27 world map styles (Press M)"
                          className="glass-interactive flex h-7 items-center gap-1 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-sky-500/45 hover:text-sky-700 dark:hover:text-sky-300 whitespace-nowrap"
                        >
                          <Compass className="h-3 w-3 text-sky-500" aria-hidden="true" />
                          <span>Maps</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="map-studio-tuck"
                        onClick={onCloseStudio}
                        aria-label="Close Map Layers"
                        title="Close Map Layers"
                        className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* 3-Tab Segmented Switcher: Data | Overlays | Views */}
                  <div className="shrink-0 px-3 pt-2.5 pb-1">{studioTabSwitcher}</div>

                  {/* Scrollable Tab Body */}
                  <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 atlas-scroll">
                    {studioTabBody}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </aside>
        ) : null)}

      {/* RIGHT ZONE: Minimal Spatial Navigation ONLY (2D|3D + Zoom Stack) */}
      <AnimatePresence>
        {showRightControls && (
          <motion.div
            key="spatial-controls-stack"
            data-testid="spatial-controls-stack"
            variants={floatingPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            aria-label="Map projection and zoom navigation"
            className={`pointer-events-none fixed z-20 flex flex-col items-end gap-2 ${
              drawerOpen
                ? 'top-[var(--atlas-hud-top)] right-[calc(var(--safe-right)+0.75rem)] sm:right-[calc(var(--safe-right)+1rem)] lg:bottom-[max(1rem,env(safe-area-inset-bottom))] lg:left-[calc(var(--safe-left)+1rem)] lg:right-auto lg:top-auto min-[1680px]:bottom-auto min-[1680px]:left-auto min-[1680px]:top-[var(--atlas-hud-top)] min-[1680px]:right-[616px]'
                : 'top-[var(--atlas-hud-top)] right-[calc(var(--safe-right)+0.75rem)] sm:right-[calc(var(--safe-right)+1rem)]'
            }`}
          >
            {/* Modern Segmented 2D | 3D Projection Switcher with Sliding Active Pill */}
            <div
              role="group"
              aria-label="Map projection mode"
              className="pointer-events-auto relative flex items-center gap-0.5 rounded-2xl liquid-glass p-1"
            >
              <button
                type="button"
                data-testid="projection-2d-btn"
                onClick={() => onChangeProjection('2d')}
                aria-pressed={projectionMode === '2d'}
                title="Switch to Flat 2D Map (Press G)"
                className={`relative z-10 flex min-h-[38px] sm:min-h-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 ${
                  projectionMode === '2d'
                    ? 'text-cyan-950 dark:text-cyan-50'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {projectionMode === '2d' && (
                  <motion.span
                    layoutId="projection-mode-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 rounded-xl bg-cyan-600/18 dark:bg-cyan-500/24 border border-cyan-600/35 dark:border-cyan-400/45 shadow-[0_2px_10px_-2px_rgba(6,182,212,0.3)]"
                  />
                )}
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>2D Map</span>
              </button>
              <button
                type="button"
                data-testid="projection-3d-btn"
                onClick={() => onChangeProjection('3d')}
                aria-pressed={projectionMode === '3d'}
                title="Switch to Interactive 3D Globe (Press G)"
                className={`relative z-10 flex min-h-[38px] sm:min-h-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150 ${
                  projectionMode === '3d'
                    ? 'text-cyan-950 dark:text-cyan-50'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {projectionMode === '3d' && (
                  <motion.span
                    layoutId="projection-mode-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 rounded-xl bg-cyan-600/18 dark:bg-cyan-500/24 border border-cyan-600/35 dark:border-cyan-400/45 shadow-[0_2px_10px_-2px_rgba(6,182,212,0.3)]"
                  />
                )}
                <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>3D Globe</span>
              </button>
            </div>

            {/* Vertical Zoom & Orbit Controls */}
            <div
              role="group"
              aria-label="Zoom and camera controls"
              className="pointer-events-auto flex flex-col items-center gap-0.5 rounded-2xl liquid-glass p-1"
            >
              <button
                type="button"
                onClick={onZoomIn}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="glass-interactive flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onZoomOut}
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="glass-interactive flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
              >
                <Minus className="h-4 w-4" />
              </button>
              <div className="my-0.5 h-px w-5 bg-slate-900/10 dark:bg-white/12" />
              <button
                type="button"
                onClick={onResetView}
                aria-label="Reset camera view"
                title="Reset view"
                className="glass-interactive flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                data-testid="cinematic-flyover-btn"
                onClick={onToggleCinematicFlyover}
                aria-pressed={cinematicFlyover}
                aria-label={
                  cinematicFlyover
                    ? `Stop cinematic fly-over around ${flyoverTargetLabel}`
                    : `Start cinematic fly-over around ${flyoverTargetLabel}`
                }
                title={
                  cinematicFlyover
                    ? `Stop cinematic fly-over · ${flyoverTargetLabel} (Press C)`
                    : `Cinematic fly-over around ${flyoverTargetLabel} (Press C)`
                }
                className={`glass-interactive relative flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl border transition-all ${
                  cinematicFlyover
                    ? 'border-cyan-500/55 bg-cyan-500/22 text-cyan-900 dark:text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.3)]'
                    : 'border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-cyan-700 dark:hover:text-cyan-300'
                }`}
              >
                <Orbit
                  className={`h-4 w-4 ${cinematicFlyover ? 'animate-[spin_7s_linear_infinite]' : ''}`}
                  aria-hidden="true"
                />
                {cinematicFlyover && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-0.5 -top-0.5 inline-flex h-2 w-2 rounded-full bg-cyan-400 ring-2 ring-slate-950/60"
                  />
                )}
              </button>
              {projectionMode === '3d' && (
                <button
                  type="button"
                  onClick={onToggleGlobeAutoSpin}
                  aria-pressed={globeAutoSpin}
                  aria-label={globeAutoSpin ? 'Pause globe auto-rotation' : 'Resume globe auto-rotation'}
                  title={globeAutoSpin ? 'Pause globe spin' : 'Auto-spin globe'}
                  className={`glass-interactive flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl ${
                    globeAutoSpin
                      ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-800 dark:text-cyan-200'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {globeAutoSpin ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
