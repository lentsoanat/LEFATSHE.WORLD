import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  ChevronDown,
  ChevronUp,
  Layers,
  MapPin,
  Package,
  Plane,
  Ship,
  TrainFront,
  Tv,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  CorridorCommoditySlice,
  FlowCorridor,
  FlowModalityKind,
  MapParticleLayers,
} from '../types/atlas';
import {
  formatTradeBillions,
  getActiveCorridors,
  summarizeActiveCorridors,
} from '../utils/corridorAnalytics';
import { floatingPanelVariants } from '../utils/motionPresets';
import { MobileBottomSheet } from './MobileBottomSheet';

interface TradeChannelInspectorProps {
  particleLayers: MapParticleLayers;
  selectedCorridorId: string | null;
  hiddenByDrawer: boolean;
  isMobile?: boolean;
  mobileSheetOpen?: boolean;
  liveFeedVisible?: boolean;
  desktopBottomPx?: number;
  desktopMaxHeightCss?: string;
  mobileBottomPx?: number;
  defaultCollapsed?: boolean;
  onOpenMobileSheet?: () => void;
  onCloseMobileSheet?: () => void;
  onSelectCorridor: (corridorId: string | null) => void;
  onWatchCorridorNews?: (corridor: FlowCorridor) => void;
  onDisableAllFlows: () => void;
}

const MODALITY_META: Record<
  FlowModalityKind,
  {
    label: string;
    short: string;
    dotClass: string;
    badgeClass: string;
    Icon: typeof Ship;
  }
> = {
  shipping: {
    label: 'Maritime Shipping',
    short: 'Shipping',
    dotClass: 'bg-amber-400',
    badgeClass: 'text-amber-800 dark:text-amber-300',
    Icon: Ship,
  },
  air: {
    label: 'Global Aviation & Air Cargo',
    short: 'Aviation',
    dotClass: 'bg-sky-400',
    badgeClass: 'text-sky-700 dark:text-sky-300',
    Icon: Plane,
  },
  rail: {
    label: 'Rail & Land Freight',
    short: 'Rail',
    dotClass: 'bg-emerald-400',
    badgeClass: 'text-emerald-800 dark:text-emerald-300',
    Icon: TrainFront,
  },
  cable: {
    label: 'Subsea Internet Cables',
    short: 'Cables',
    dotClass: 'bg-cyan-400',
    badgeClass: 'text-cyan-800 dark:text-cyan-300',
    Icon: Cable,
  },
};

const COMMODITY_CATEGORY_COLORS: Record<CorridorCommoditySlice['category'], string> = {
  Energy: '#F97316',
  Minerals: '#EAB308',
  Agriculture: '#10B981',
  Manufactured: '#38BDF8',
  'High-Tech': '#8B5CF6',
  Digital: '#06B6D4',
};

export function TradeChannelInspector({
  particleLayers,
  selectedCorridorId,
  hiddenByDrawer,
  isMobile = false,
  mobileSheetOpen = false,
  liveFeedVisible = false,
  desktopBottomPx,
  desktopMaxHeightCss = 'calc(100dvh - 15rem)',
  mobileBottomPx,
  defaultCollapsed = false,
  onOpenMobileSheet,
  onCloseMobileSheet,
  onSelectCorridor,
  onWatchCorridorNews,
  onDisableAllFlows,
}: TradeChannelInspectorProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [filterKind, setFilterKind] = useState<'all' | FlowModalityKind>('all');

  // Auto-expand cleanly whenever a user explicitly selects a corridor on the map or via deep-link
  useEffect(() => {
    if (selectedCorridorId) {
      setCollapsed(false);
    }
  }, [selectedCorridorId]);

  const activeCorridors = useMemo(
    () => getActiveCorridors(particleLayers),
    [particleLayers]
  );

  const summary = useMemo(
    () => summarizeActiveCorridors(particleLayers),
    [particleLayers]
  );

  // Reset modality filter if currently filtered modality is turned off
  useEffect(() => {
    if (filterKind !== 'all' && !activeCorridors.some((c) => c.kind === filterKind)) {
      setFilterKind('all');
    }
  }, [activeCorridors, filterKind]);

  const filteredCorridors = useMemo(() => {
    if (filterKind === 'all') return activeCorridors;
    return activeCorridors.filter((c) => c.kind === filterKind);
  }, [activeCorridors, filterKind]);

  const activeCorridor = useMemo(() => {
    if (selectedCorridorId) {
      const exact = activeCorridors.find((c) => c.id === selectedCorridorId);
      if (exact) return exact;
    }
    return filteredCorridors[0] ?? activeCorridors[0] ?? null;
  }, [selectedCorridorId, activeCorridors, filteredCorridors]);

  const isVisible = activeCorridors.length > 0 && !hiddenByDrawer;

  const activeModalities = (['shipping', 'air', 'rail', 'cable'] as FlowModalityKind[]).filter(
    (k) => summary.byModality[k].count > 0
  );

  const inspectorInner = (
    <>
      {/* Modality Filter Row (when 2+ modalities are active) */}
      {activeModalities.length > 1 && (
        <div className="shrink-0 flex items-center gap-1 overflow-x-auto border-b border-slate-900/10 dark:border-white/10 px-3 py-1.5 atlas-scroll">
              <button
                type="button"
                aria-pressed={filterKind === 'all'}
                onClick={() => setFilterKind('all')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  filterKind === 'all'
                    ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                All ({summary.totalChannels})
              </button>
              {activeModalities.map((k) => {
                const meta = MODALITY_META[k];
                const isSelected = filterKind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFilterKind(k)}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-slate-900/10 dark:bg-white/12 text-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                    <span>{meta.short}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable Body: Channel Picker + Selected Corridor Deep Commodity Breakdown */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 atlas-scroll">
            {/* Compact Scrollable Corridor Selector */}
            <div
              role="listbox"
              aria-label="Select trade corridor to inspect commodities"
              className="grid grid-cols-1 gap-1 max-h-[124px] overflow-y-auto pr-0.5 atlas-scroll"
            >
              {filteredCorridors.map((corridor) => {
                const isCurrent = activeCorridor?.id === corridor.id;
                const meta = MODALITY_META[corridor.kind];
                return (
                  <button
                    key={corridor.id}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    data-testid={`corridor-option-${corridor.id}`}
                    onClick={() => onSelectCorridor(corridor.id)}
                    className={`glass-interactive flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] ${
                      isCurrent
                        ? 'border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/12 dark:bg-cyan-500/18 text-slate-950 dark:text-white font-semibold'
                        : 'border-transparent bg-slate-900/[0.03] dark:bg-white/[0.025] text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} />
                      <span className="truncate">{corridor.name}</span>
                    </span>
                    <span className="font-mono text-[10.5px] font-medium text-cyan-800 dark:text-cyan-300 tabular-nums shrink-0">
                      {corridor.annualTradeValueLabel.replace(' / yr', '')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Channel Deep Commodity & Trade Card */}
            {activeCorridor && (
              <div
                data-testid="selected-corridor-details"
                className="rounded-xl content-surface p-3 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {(() => {
                        const Icon = MODALITY_META[activeCorridor.kind].Icon;
                        return (
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${MODALITY_META[activeCorridor.kind].badgeClass}`}
                            aria-hidden="true"
                          />
                        );
                      })()}
                      <h4 className="font-display text-xs font-bold text-slate-950 dark:text-white truncate">
                        {activeCorridor.name}
                      </h4>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {activeCorridor.subtitle}
                    </p>
                  </div>
                  {onWatchCorridorNews && (
                    <button
                      type="button"
                      data-testid="corridor-watch-youtube-btn"
                      onClick={() => onWatchCorridorNews(activeCorridor)}
                      title={`Watch live YouTube news for ${activeCorridor.name}`}
                      className="glass-interactive inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-50/85 dark:bg-rose-500/12 px-2 py-1 text-[10.5px] font-medium text-rose-900 dark:text-rose-100 hover:border-rose-500/60"
                    >
                      <Tv className="h-3 w-3 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <span>News</span>
                    </button>
                  )}
                </div>

                {/* Avg Annual Trade Value & Annual Volume KPIs */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-2.5 py-2">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {activeCorridor.kind === 'air' && activeCorridor.distanceKm
                        ? 'Flight Distance · Time'
                        : 'Avg. Annual Value'}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold text-slate-950 dark:text-white tabular-nums">
                      {activeCorridor.kind === 'air' && activeCorridor.distanceKm
                        ? `${activeCorridor.distanceKm.toLocaleString('en-US')} km · ${activeCorridor.typicalFlightTime ?? ''}`
                        : activeCorridor.annualTradeValueLabel}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-2.5 py-2">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Annual Traffic / Scale
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 truncate">
                      {activeCorridor.annualVolumeLabel}
                    </div>
                  </div>
                </div>
                {activeCorridor.kind === 'air' &&
                  activeCorridor.airlines &&
                  activeCorridor.airlines.length > 0 && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                      <span className="truncate">
                        <strong className="font-semibold text-slate-900 dark:text-slate-100">
                          Carriers:{' '}
                        </strong>
                        {activeCorridor.airlines.join(', ')}
                      </span>
                      <span className="font-mono text-[10.5px] font-semibold text-sky-700 dark:text-sky-300 shrink-0">
                        {activeCorridor.annualTradeValueLabel.replace(' / yr', '/yr')}
                      </span>
                    </div>
                  )}

                {/* Stacked Commodity Composition Bar + Itemized Breakdown */}
                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Commodities &amp; Cargo Mix
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">Share %</span>
                  </div>
                  <div
                    className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                    aria-hidden="true"
                  >
                    {activeCorridor.commodities.map((c) => (
                      <div
                        key={c.name}
                        style={{
                          width: `${c.sharePct}%`,
                          backgroundColor: COMMODITY_CATEGORY_COLORS[c.category],
                        }}
                        title={`${c.name}: ${c.sharePct}%`}
                      />
                    ))}
                  </div>
                  <ul className="mt-2 space-y-1">
                    {activeCorridor.commodities.map((c) => (
                      <li
                        key={c.name}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-300">
                          <span
                            className="h-2 w-2 shrink-0 rounded-sm"
                            style={{ backgroundColor: COMMODITY_CATEGORY_COLORS[c.category] }}
                          />
                          <span className="truncate">{c.name}</span>
                        </span>
                        <span className="font-mono text-[10.5px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {c.sharePct}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Key Hubs & Strategic Chokepoint */}
                <div className="space-y-1.5 border-t border-slate-900/10 dark:border-white/10 pt-2 text-[11px]">
                  <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                    <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold text-slate-900 dark:text-slate-100">Hubs: </strong>
                      {activeCorridor.keyHubs.join(' · ')}
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5 text-slate-600 dark:text-slate-400">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" aria-hidden="true" />
                    <span className="leading-snug">{activeCorridor.chokepointNote}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Source: {activeCorridor.source}
                  </div>
                </div>
              </div>
            )}
          </div>
    </>
  );

  if (isMobile) {
    return (
      <>
        <AnimatePresence>
          {isVisible && !mobileSheetOpen && onOpenMobileSheet && (
            <motion.button
              key="mobile-trade-trigger"
              variants={floatingPanelVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              type="button"
              onClick={onOpenMobileSheet}
              data-testid="expand-channel-inspector-btn"
              style={{
                bottom:
                  mobileBottomPx !== undefined
                    ? `calc(${mobileBottomPx}px + env(safe-area-inset-bottom, 0px))`
                    : liveFeedVisible
                      ? 'calc(7.1rem + env(safe-area-inset-bottom, 0px))'
                      : 'calc(4.75rem + env(safe-area-inset-bottom, 0px))',
              }}
              className="fixed left-3 z-20 glass-interactive flex min-h-[40px] max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-2xl liquid-glass px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 transition-[bottom] duration-200"
            >
              <Package className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>
                {summary.totalChannels} Trade Channels ·{' '}
                <strong className="font-mono tabular-nums">
                  {formatTradeBillions(summary.totalAnnualTradeBillions)}
                </strong>
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        <MobileBottomSheet
          open={isVisible && mobileSheetOpen}
          title="Trade Channel Atlas"
          subtitle={`${formatTradeBillions(summary.totalAnnualTradeBillions)} · ${summary.totalChannels} active corridors`}
          icon={<Layers className="h-5 w-5 text-amber-500" aria-hidden="true" />}
          testId="trade-channel-inspector"
          closeLabel="Close trade channel inspector"
          headerActions={
            <button
              type="button"
              onClick={() => {
                onDisableAllFlows();
                onCloseMobileSheet?.();
              }}
              aria-label="Turn off all trade flow overlays"
              className="flex h-10 items-center rounded-xl border border-slate-900/10 dark:border-white/12 px-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Clear
            </button>
          }
          onClose={() => onCloseMobileSheet?.()}
        >
          <div className="-mx-4 -my-3.5 flex flex-col">{inspectorInner}</div>
        </MobileBottomSheet>
      </>
    );
  }

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.aside
          key="trade-inspector-shell"
          variants={floatingPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          aria-label="Global trade and travel channel commodity inspector"
          data-testid="trade-channel-inspector"
          style={{ bottom: `${desktopBottomPx ?? (liveFeedVisible ? 126 : 88)}px` }}
          className="pointer-events-none fixed right-[4.5rem] z-30 flex flex-col items-end transition-[bottom] duration-200"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {collapsed ? (
              <motion.button
                key="trade-collapsed"
                type="button"
                variants={floatingPanelVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                onClick={() => setCollapsed(false)}
                data-testid="expand-channel-inspector-btn"
                className="pointer-events-auto glass-interactive flex h-9 items-center gap-2 rounded-xl liquid-glass px-3.5 text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap"
              >
                {activeModalities.length === 1 && activeModalities[0] === 'air' ? (
                  <>
                    <Plane className="h-3.5 w-3.5 text-sky-500 shrink-0" aria-hidden="true" />
                    <span>
                      {summary.byModality.air.count} Flight Routes ·{' '}
                      <strong className="font-mono tabular-nums">
                        {formatTradeBillions(summary.totalAnnualTradeBillions)}
                      </strong>
                    </span>
                  </>
                ) : (
                  <>
                    <Package className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                    <span>
                      {summary.totalChannels} Trade Channels ·{' '}
                      <strong className="font-mono tabular-nums">
                        {formatTradeBillions(summary.totalAnnualTradeBillions)}
                      </strong>
                    </span>
                  </>
                )}
                <ChevronUp className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              </motion.button>
            ) : (
              <motion.div
                key="trade-expanded"
                variants={floatingPanelVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                style={{ maxHeight: desktopMaxHeightCss }}
                className="pointer-events-auto w-[340px] max-w-[calc(100vw-6rem)] flex flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell"
              >
                {/* Header */}
                <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-white">
                      <Layers className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                      <span className="truncate">Trade Channel &amp; Commodity Atlas</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="font-mono font-semibold text-cyan-800 dark:text-cyan-300 tabular-nums">
                        {formatTradeBillions(summary.totalAnnualTradeBillions)}
                      </span>
                      <span>·</span>
                      <span>{summary.totalChannels} active corridors</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCollapsed(true)}
                      aria-label="Minimize trade channel inspector"
                      title="Minimize"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onDisableAllFlows}
                      aria-label="Turn off all trade flow overlays"
                      title="Turn off all flow layers"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {inspectorInner}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
