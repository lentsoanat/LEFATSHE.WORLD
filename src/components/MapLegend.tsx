import { ChevronUp, Map as MapIcon, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CHOROPLETH_METRICS,
  CHOROPLETH_PALETTE,
  NO_DATA_FILL,
} from '../data/africaConstants';
import type {
  ChoroplethMetricKey,
  MapParticleLayers,
  ViewVisibilityConfig,
  VisualTheme,
} from '../types/atlas';
import {
  DATA_NA_LABEL,
  formatMetricValue,
  type ChoroplethScale,
} from '../utils/atlasMath';
import { OCEAN_TURMOIL_META } from '../utils/oceanTurmoil';
import { WEATHER_CATEGORY_META } from '../utils/weatherDisruptions';
import { leftPanelVariants } from '../utils/motionPresets';
import { MobileBottomSheet } from './MobileBottomSheet';

interface MapLegendProps {
  activeMetric: ChoroplethMetricKey;
  choroplethScale: ChoroplethScale;
  visualTheme: VisualTheme;
  photorealOverlayOpacity: number;
  particleLayers: MapParticleLayers;
  viewVisibility: ViewVisibilityConfig;
  oceanTurmoilCount: number;
  weatherDisruptionsCount: number;
  bottomDockVisible: boolean;
  liveFeedVisible: boolean;
  radioTunerVisible?: boolean;
  expanded: boolean;
  isMobile?: boolean;
  freshnessLabel?: string;
  onToggleExpanded: () => void;
  onClose: () => void;
  onToggleParticleLayer?: (layer: keyof MapParticleLayers) => void;
}

const CORRIDOR_LEGEND_ITEMS: Array<{
  key: keyof MapParticleLayers;
  label: string;
  stroke: string;
  dashArray?: string;
}> = [
  { key: 'shippingLanes', label: 'Shipping Lanes', stroke: '#F59E0B', dashArray: '6 3' },
  { key: 'airRoutes', label: 'Air Cargo & Aviation', stroke: '#FB7185', dashArray: '3 3' },
  { key: 'railCorridors', label: 'Rail & Land Freight', stroke: '#34D399', dashArray: '8 2 2 2' },
  { key: 'internetCables', label: 'Subsea Fiber Cables', stroke: '#22D3EE' },
];

const HAZARD_LEGEND_KEYS = ['storm', 'flood', 'wildfire', 'volcano', 'earthquake'] as const;

export function MapLegend({
  activeMetric,
  choroplethScale,
  visualTheme,
  photorealOverlayOpacity,
  particleLayers,
  viewVisibility,
  oceanTurmoilCount,
  weatherDisruptionsCount,
  bottomDockVisible,
  liveFeedVisible,
  radioTunerVisible = false,
  expanded,
  isMobile = false,
  freshnessLabel,
  onToggleExpanded,
  onClose,
  onToggleParticleLayer,
}: MapLegendProps) {
  const activeMeta =
    CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0];
  const minStop = choroplethScale.stops[0];
  const midStop = choroplethScale.stops[Math.floor(choroplethScale.stops.length / 2)];
  const maxStop = choroplethScale.stops[choroplethScale.stops.length - 1];
  const hasRealRange = !(choroplethScale.min === 0 && choroplethScale.max === 1);

  const sourceCredit = activeMeta.sourceCredit;

  // Position dynamically above the desktop bottom dock and/or live ticker so zero overlap occurs
  const bottomOffsetClass =
    bottomDockVisible && liveFeedVisible
      ? 'bottom-[7.75rem]'
      : bottomDockVisible
        ? 'bottom-[5.5rem]'
        : liveFeedVisible
          ? 'bottom-12'
          : 'bottom-4';

  const legendContent = (
    <div className="space-y-3">
              {/* 1. Choropleth Heatmap Color Scale */}
              <section aria-label="Choropleth heatmap scale">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeMeta.label}
                  </span>
                  <span className="font-mono text-[9.5px] uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0">
                    {activeMeta.scaleType === 'log' ? 'Log scale' : 'Linear'}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                  Source: {sourceCredit}
                  {freshnessLabel ? ` · ${freshnessLabel}` : ''}
                </div>

                {/* 5-Step Choropleth Ramp */}
                <div
                  className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full ring-1 ring-slate-900/15 dark:ring-white/15"
                  aria-label="5-step choropleth color gradient from low to high"
                >
                  {CHOROPLETH_PALETTE.map((hex) => (
                    <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
                  ))}
                </div>

                {/* Dynamic Formatted Scale Stops */}
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                  {hasRealRange ? (
                    <>
                      <span>{formatMetricValue(activeMetric, minStop)}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatMetricValue(activeMetric, midStop)}
                      </span>
                      <span className="text-cyan-800 dark:text-cyan-300">
                        {formatMetricValue(activeMetric, maxStop)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Low</span>
                      <span>Mid</span>
                      <span>High</span>
                    </>
                  )}
                </div>

                {/* No Data & Blend Context */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-900/20 dark:border-white/20"
                      style={{ backgroundColor: NO_DATA_FILL }}
                    />
                    <span>{DATA_NA_LABEL}</span>
                  </span>

                  {!viewVisibility.heatmap ? (
                    <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300">
                      Fill OFF
                    </span>
                  ) : visualTheme === 'photoreal' ? (
                    <span className="font-mono text-[10px] text-sky-700 dark:text-sky-300 tabular-nums">
                      Satellite blend {Math.round(photorealOverlayOpacity * 100)}%
                    </span>
                  ) : null}
                </div>
              </section>

              {/* 2. Country & Territory Map Symbols */}
              <section
                aria-label="Country selection and pin symbols"
                className="border-t border-slate-900/10 dark:border-white/10 pt-3"
              >
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Territory Symbols
                </div>
                <div className="grid grid-cols-1 gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3 w-4 rounded-[4px] border-2 border-cyan-400 bg-cyan-400/20 shadow-[0_0_8px_rgba(34,211,238,0.55)] shrink-0"
                    />
                    <span>Selected Country Focus</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3 w-4 rounded-[4px] border-2 border-amber-400 bg-amber-400/18 shrink-0"
                    />
                    <span>Pinned for Comparison</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="flex h-3.5 w-4 items-center justify-center shrink-0"
                      >
                        <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-cyan-400 bg-slate-900/80 dark:bg-cyan-300/30" />
                      </span>
                      <span>Island &amp; Small Nation Pin</span>
                    </span>
                    {!viewVisibility.smallNationPins && (
                      <span className="font-mono text-[9.5px] text-slate-400">OFF</span>
                    )}
                  </div>
                </div>
              </section>

              {/* 3. Trade & Connectivity Corridors */}
              <section
                aria-label="Trade and travel flow symbols"
                className="border-t border-slate-900/10 dark:border-white/10 pt-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Trade &amp; Connectivity Corridors
                  </span>
                  {onToggleParticleLayer && (
                    <span className="text-[9.5px] text-slate-400">Click to toggle</span>
                  )}
                </div>
                <div className="space-y-1">
                  {CORRIDOR_LEGEND_ITEMS.map((item) => {
                    const active = particleLayers[item.key];
                    const Tag = onToggleParticleLayer ? 'button' : 'div';
                    return (
                      <Tag
                        key={item.key}
                        {...(onToggleParticleLayer
                          ? {
                              type: 'button' as const,
                              onClick: () => onToggleParticleLayer(item.key),
                              'aria-pressed': active,
                            }
                          : {})}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-[11px] transition-colors ${
                          onToggleParticleLayer
                            ? 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06]'
                            : ''
                        } ${
                          active
                            ? 'font-medium text-slate-950 dark:text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <svg
                            width="22"
                            height="10"
                            viewBox="0 0 22 10"
                            aria-hidden="true"
                            className="shrink-0"
                          >
                            <line
                              x1="1"
                              y1="5"
                              x2="21"
                              y2="5"
                              stroke={item.stroke}
                              strokeWidth={active ? '2.4' : '1.8'}
                              strokeLinecap="round"
                              strokeDasharray={item.dashArray}
                              strokeOpacity={active ? 1 : 0.65}
                            />
                            <circle
                              cx="16"
                              cy="5"
                              r={active ? '2.2' : '1.6'}
                              fill={item.stroke}
                              fillOpacity={active ? 1 : 0.7}
                            />
                          </svg>
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span
                          className={`font-mono text-[9.5px] shrink-0 ${
                            active
                              ? 'text-cyan-700 dark:text-cyan-300 font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {active ? 'LIVE' : 'OFF'}
                        </span>
                      </Tag>
                    );
                  })}
                </div>
              </section>

              {/* 4. Earth, Ocean & Live Hazard Markers */}
              <section
                aria-label="Ocean waves and live hazard symbols"
                className="border-t border-slate-900/10 dark:border-white/10 pt-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Ocean &amp; Live Hazards
                  </span>
                  <span className="font-mono text-[9.5px] text-slate-500 tabular-nums">
                    {weatherDisruptionsCount} active
                  </span>
                </div>

                {/* Topographical Ocean Contours & Turmoil */}
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                    <span className="flex items-center gap-2">
                      <svg
                        width="22"
                        height="10"
                        viewBox="0 0 22 10"
                        aria-hidden="true"
                        className="shrink-0"
                      >
                        <path
                          d="M1 6 Q 6 1.5, 11 5.5 T 21 5"
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span>Topo Ocean Waves</span>
                    </span>
                    <span className="font-mono text-[9.5px] text-slate-500 tabular-nums">
                      {viewVisibility.oceanContours
                        ? oceanTurmoilCount > 0
                          ? `${oceanTurmoilCount} turmoil`
                          : 'Calm'
                        : 'OFF'}
                    </span>
                  </div>

                  {/* Ocean Turmoil Types */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-[10.5px] text-slate-600 dark:text-slate-400">
                    {(['tsunami', 'cyclone', 'storm_surge'] as const).map((kind) => {
                      const meta = OCEAN_TURMOIL_META[kind];
                      return (
                        <span key={kind} className="inline-flex items-center gap-1">
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full ring-2 ring-offset-0"
                            style={{
                              backgroundColor: meta.accentHex,
                              boxShadow: `0 0 6px ${meta.accentHex}`,
                            }}
                          />
                          <span>{meta.shortLabel}</span>
                        </span>
                      );
                    })}
                  </div>

                  {/* Weather & Natural Hazard Pins */}
                  <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10.5px] text-slate-700 dark:text-slate-300">
                    {HAZARD_LEGEND_KEYS.map((cat) => {
                      const meta = WEATHER_CATEGORY_META[cat];
                      return (
                        <span key={cat} className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="relative flex h-2.5 w-2.5 items-center justify-center"
                          >
                            <span
                              className="absolute inset-0 rounded-full opacity-35"
                              style={{ backgroundColor: meta.ringHex }}
                            />
                            <span
                              className="relative h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: meta.colorHex }}
                            />
                          </span>
                          <span>{meta.shortLabel}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </section>
    </div>
  );

  if (isMobile) {
    return (
      <MobileBottomSheet
        open={expanded}
        title="Map Legend"
        subtitle={activeMeta.label}
        icon={<MapIcon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />}
        testId="map-legend-mobile-sheet"
        closeLabel="Close map legend"
        onClose={onClose}
      >
        {legendContent}
      </MobileBottomSheet>
    );
  }

  return (
    <aside
      data-testid="map-legend"
      aria-label="Map choropleth scale and symbol legend"
      className={`pointer-events-none fixed flex flex-col items-start transition-[bottom,left] duration-200 ${
        radioTunerVisible ? 'left-[23.75rem]' : 'left-5'
      } ${
        expanded ? 'z-[25]' : 'z-20'
      } ${bottomOffsetClass}`}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {!expanded ? (
          <motion.button
            key="legend-collapsed"
            variants={leftPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            type="button"
            data-testid="map-legend-toggle"
            aria-expanded={false}
            onClick={onToggleExpanded}
            title="Expand map legend (choropleth scale & symbols)"
            className="pointer-events-auto glass-interactive flex items-center gap-2.5 rounded-2xl liquid-glass px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/40"
          >
            <MapIcon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
            <span className="font-semibold">Legend</span>
            <span
              aria-hidden="true"
              className="flex h-2 w-14 overflow-hidden rounded-full ring-1 ring-slate-900/12 dark:ring-white/15"
            >
              {CHOROPLETH_PALETTE.map((hex) => (
                <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
              ))}
            </span>
            <span className="max-w-[9rem] truncate font-mono text-[10.5px] text-slate-600 dark:text-slate-300">
              {freshnessLabel ? freshnessLabel.split(' · ')[0] : activeMeta.shortLabel}
            </span>
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </motion.button>
        ) : (
          <motion.div
            key="legend-expanded"
            variants={leftPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            data-testid="map-legend-panel"
            className="pointer-events-auto w-[300px] max-w-[calc(100vw-2.5rem)] max-h-[min(70vh,550px)] flex flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <MapIcon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="font-display text-xs font-bold tracking-wide text-slate-950 dark:text-white truncate">
                    Map Legend
                  </h2>
                </div>
              </div>
              <button
                type="button"
                data-testid="map-legend-collapse"
                onClick={onClose}
                aria-label="Close map legend"
                title="Close legend"
                className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 atlas-scroll">
              {legendContent}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
