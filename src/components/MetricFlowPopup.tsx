import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  GitBranch,
  History,
  Layers,
  TrendingUp,
  Tv,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CHOROPLETH_METRICS } from '../data/africaConstants';
import type {
  ChoroplethMetricKey,
  CountryAiIntelligence,
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  DrawerTab,
  EncyclopediaSourceId,
  SectorWorkforceProfile,
  VisualTheme,
} from '../types/atlas';
import {
  buildMetricFlowBreakdown,
  type FlowStreamItem,
} from '../utils/metricFlowBreakdown';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';
import { AnimatedFormattedMetric } from './AnimatedMetricValue';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import { CountryFlag } from './CountryFlag';

interface MetricFlowPopupProps {
  open: boolean;
  country: CountryMetadata | null;
  metric: ChoroplethMetricKey;
  visualTheme: VisualTheme;
  indicators: CountryFullIndicators | null;
  overview: CountryOverviewMetrics | undefined;
  isLoadingIndicators: boolean;
  aiIntel: CountryAiIntelligence | null;
  workforceProfiles: Record<string, SectorWorkforceProfile>;
  onChangeMetric: (metric: ChoroplethMetricKey) => void;
  onOpenDrawerTab: (tab: DrawerTab) => void;
  onOpenResearchWindow: (country: CountryMetadata, source: EncyclopediaSourceId) => void;
  onOpenYouTubeNews?: (country: CountryMetadata) => void;
  onClose: () => void;
}

interface PositionedNode {
  item: FlowStreamItem;
  yCenter: number;
  barTop: number;
  barHeight: number;
  centerTop: number;
  centerBottom: number;
}

/**
 * Computes vertically stacked Sankey-style bar positions and smooth hub attachment spans
 * so every curved cubic Bézier ribbon scales cleanly to its contributor percentage.
 */
function layoutFlowColumn(
  items: FlowStreamItem[],
  topPad: number,
  usableHeight: number,
  hubTop: number,
  hubHeight: number
): PositionedNode[] {
  if (items.length === 0) return [];
  const gap = items.length > 4 ? 10 : 14;
  const totalGaps = gap * Math.max(0, items.length - 1);
  const availH = Math.max(100, usableHeight - totalGaps);
  const shareSum = items.reduce((acc, it) => acc + Math.max(4, it.sharePct), 0) || 1;

  let curY = topPad;
  let hubCursor = hubTop;

  return items.map((item) => {
    const frac = Math.max(4, item.sharePct) / shareSum;
    const barHeight = Math.max(30, availH * frac);
    const yCenter = curY + barHeight * 0.5;
    const span = Math.max(8, hubHeight * frac);
    const node: PositionedNode = {
      item,
      yCenter,
      barTop: curY,
      barHeight,
      centerTop: hubCursor,
      centerBottom: hubCursor + span,
    };
    curY += barHeight + gap;
    hubCursor += span;
    return node;
  });
}

function buildRibbonPath(
  x1: number,
  y1Top: number,
  y1Bot: number,
  x2: number,
  y2Top: number,
  y2Bot: number
): string {
  const cx = (x1 + x2) * 0.5;
  return [
    `M ${x1.toFixed(1)} ${y1Top.toFixed(1)}`,
    `C ${cx.toFixed(1)} ${y1Top.toFixed(1)}, ${cx.toFixed(1)} ${y2Top.toFixed(1)}, ${x2.toFixed(1)} ${y2Top.toFixed(1)}`,
    `L ${x2.toFixed(1)} ${y2Bot.toFixed(1)}`,
    `C ${cx.toFixed(1)} ${y2Bot.toFixed(1)}, ${cx.toFixed(1)} ${y1Bot.toFixed(1)}, ${x1.toFixed(1)} ${y1Bot.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function buildCenterlinePath(x1: number, y1: number, x2: number, y2: number): string {
  const cx = (x1 + x2) * 0.5;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx.toFixed(1)} ${y1.toFixed(1)}, ${cx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function MetricFlowPopup({
  open,
  country,
  metric,
  visualTheme,
  indicators,
  overview,
  isLoadingIndicators,
  aiIntel,
  workforceProfiles,
  onChangeMetric,
  onOpenDrawerTab,
  onOpenResearchWindow,
  onOpenYouTubeNews,
  onClose,
}: MetricFlowPopupProps) {
  const [activeStreamId, setActiveStreamId] = useState<string | null>(null);

  const isLight = visualTheme === 'light';

  // Escape closes ONLY this pop-up (capture phase)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    setActiveStreamId(null);
  }, [country?.cca3, metric]);

  const flow = useMemo(() => {
    if (!country) return null;
    return buildMetricFlowBreakdown({
      country,
      metric,
      indicators,
      overview,
      aiIntel,
      workforceProfiles,
    });
  }, [country, metric, indicators, overview, aiIntel, workforceProfiles]);

  // SVG Flow Diagram Coordinate System (viewBox 880 x 350)
  const SVG_W = 880;
  const SVG_H = 350;
  const LEFT_CARD_W = 216;
  const RIGHT_CARD_W = 216;
  const HUB_W = 166;
  const HUB_H = 152;
  const HUB_X = (SVG_W - HUB_W) * 0.5;
  const HUB_Y = (SVG_H - HUB_H) * 0.5;
  const LEFT_END_X = LEFT_CARD_W;
  const RIGHT_START_X = SVG_W - RIGHT_CARD_W;

  const leftNodes = flow
    ? layoutFlowColumn(flow.incomingStreams, 20, SVG_H - 40, HUB_Y + 14, HUB_H - 28)
    : [];
  const rightNodes = flow
    ? layoutFlowColumn(flow.outgoingStreams, 20, SVG_H - 40, HUB_Y + 14, HUB_H - 28)
    : [];

  const allStreams = flow ? [...flow.incomingStreams, ...flow.outgoingStreams] : [];
  const activeStream = allStreams.find((s) => s.id === activeStreamId) ?? null;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return (
    <PanelErrorBoundary title="Metric flow" resetKey={`${country?.cca3 ?? ''}:${String(open)}`}>
    <AnimatePresence>
      {open && country && flow && (
        <motion.div
          key="metric-flow-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="true"
          aria-label={`${country.name} visual metric breakdown flow`}
          data-testid="metric-flow-popup"
          className="fixed inset-0 z-50 flex items-center justify-center atlas-modal-scrim p-3 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative flex max-h-[92vh] w-full max-w-[980px] flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell border border-cyan-500/25 shadow-2xl"
          >
        {/* Top Floating Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <CountryFlag
              svgUrl={country.flagSvg}
              pngUrl={country.flagPng}
              alt={country.flagAlt}
              iso2={country.cca2}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <GitBranch
                  className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0"
                  aria-hidden="true"
                />
                <h2 className="truncate font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                  {flow.title}
                </h2>
              </div>
              <p className="mt-0.5 truncate text-[11.5px] text-slate-600 dark:text-slate-400">
                {flow.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="flow-open-full-drawer-btn"
              onClick={() => onOpenDrawerTab(flow.recommendedTab)}
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-cyan-600/40 dark:border-cyan-400/40 bg-cyan-600/15 dark:bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-950 dark:text-cyan-50 hover:bg-cyan-600/25 dark:hover:bg-cyan-500/30 whitespace-nowrap"
            >
              <span>Full Country Profile</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close metric breakdown flow popup"
              data-testid="close-metric-flow-btn"
              className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/15 hover:text-slate-950 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Metric Flow Switcher Tabs (Liquid Glass strip) */}
        <div
          role="tablist"
          aria-label="Switch headline metric breakdown"
          className="shrink-0 flex items-center gap-1.5 overflow-x-auto border-b border-slate-900/10 dark:border-white/10 px-4 py-2 sm:px-5 atlas-scroll"
        >
          {CHOROPLETH_METRICS.map((m) => {
            const active = m.key === metric;
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`flow-metric-tab-${m.key}`}
                onClick={() => onChangeMetric(m.key)}
                className={`glass-interactive rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-50 border border-cyan-600/40 dark:border-cyan-400/40'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white border border-transparent'
                }`}
              >
                {m.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Crisp High-Contrast Content Body (Preserving Data Legibility) */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-white/94 dark:bg-[#0A1120]/96 px-4 py-4 sm:px-5 atlas-scroll">
          {/* Column Captions */}
          <div className="mb-1.5 hidden sm:grid grid-cols-3 items-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>{flow.leftColumnTitle}</span>
            <span className="text-center text-cyan-700 dark:text-cyan-300">
              {flow.centerLabel} Total
            </span>
            <span className="text-right">{flow.rightColumnTitle}</span>
          </div>

          {/* Interactive SVG Visual Flow Diagram */}
          {isLoadingIndicators && !flow.hasFlowData ? (
            <div
              className="flex h-[320px] flex-col items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.02] p-6"
              aria-busy="true"
            >
              <div className="h-9 w-9 rounded-full border-2 border-cyan-500/30 border-t-cyan-500 animate-spin" />
              <p className="mt-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                Pulling live World Bank breakdown streams for {country.name}…
              </p>
            </div>
          ) : flow.hasFlowData ? (
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1629] p-2 sm:p-3 overflow-x-auto">
              <svg
                key={`${country.cca3}-${metric}`}
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                role="img"
                aria-label={`${flow.title} visual flow diagram`}
                data-testid="metric-flow-svg"
                className="w-full min-w-[660px] h-auto select-none"
              >
                <defs>
                  {/* Hub radial glow */}
                  <radialGradient id="flowHubGlow" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor={isLight ? '#0284c7' : '#22d3ee'} stopOpacity="0.24" />
                    <stop offset="100%" stopColor={isLight ? '#0284c7' : '#22d3ee'} stopOpacity="0" />
                  </radialGradient>

                  {/* Individual ribbon gradients */}
                  {leftNodes.map((n) => {
                    const strokeCol = isLight ? n.item.accentLight : n.item.color;
                    return (
                      <linearGradient
                        key={`grad-l-${n.item.id}`}
                        id={`grad-${n.item.id}`}
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor={strokeCol} stopOpacity={isLight ? '0.62' : '0.68'} />
                        <stop offset="55%" stopColor={strokeCol} stopOpacity={isLight ? '0.32' : '0.36'} />
                        <stop offset="100%" stopColor="#06b6d4" stopOpacity={isLight ? '0.52' : '0.58'} />
                      </linearGradient>
                    );
                  })}
                  {rightNodes.map((n) => {
                    const strokeCol = isLight ? n.item.accentLight : n.item.color;
                    return (
                      <linearGradient
                        key={`grad-r-${n.item.id}`}
                        id={`grad-${n.item.id}`}
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor="#06b6d4" stopOpacity={isLight ? '0.52' : '0.58'} />
                        <stop offset="45%" stopColor={strokeCol} stopOpacity={isLight ? '0.3' : '0.34'} />
                        <stop offset="100%" stopColor={strokeCol} stopOpacity={isLight ? '0.62' : '0.68'} />
                      </linearGradient>
                    );
                  })}
                </defs>

                {/* Subtle ambient focal glow behind center total */}
                <circle
                  cx={SVG_W * 0.5}
                  cy={SVG_H * 0.5}
                  r={122}
                  fill="url(#flowHubGlow)"
                />

                {/* Incoming Curved Bézier Ribbons + Animated Energy Pulses */}
                {leftNodes.map((n, idx) => {
                  const isDimmed = activeStreamId !== null && activeStreamId !== n.item.id;
                  const isActive = activeStreamId === n.item.id;
                  const strokeCol = isLight ? n.item.accentLight : n.item.color;
                  const ribbonD = buildRibbonPath(
                    LEFT_END_X,
                    n.barTop + 3,
                    n.barTop + n.barHeight - 3,
                    HUB_X,
                    n.centerTop,
                    n.centerBottom
                  );
                  const centerLineD = buildCenterlinePath(
                    LEFT_END_X,
                    n.yCenter,
                    HUB_X,
                    (n.centerTop + n.centerBottom) * 0.5
                  );
                  const durSec = Math.max(2.1, 3.8 - (n.item.sharePct / 100) * 1.4);

                  return (
                    <g
                      key={n.item.id}
                      onMouseEnter={() => setActiveStreamId(n.item.id)}
                      onMouseLeave={() => setActiveStreamId(null)}
                      onClick={() =>
                        setActiveStreamId((prev) => (prev === n.item.id ? null : n.item.id))
                      }
                      className="cursor-pointer transition-opacity duration-200"
                      style={{ opacity: isDimmed ? 0.25 : 1 }}
                    >
                      <path
                        d={ribbonD}
                        fill={`url(#grad-${n.item.id})`}
                        stroke={isActive ? strokeCol : 'none'}
                        strokeWidth={isActive ? 1.5 : 0}
                      />
                      <path
                        d={centerLineD}
                        fill="none"
                        stroke={strokeCol}
                        strokeOpacity={isActive ? 0.85 : 0.35}
                        strokeWidth={isActive ? 1.8 : 1}
                        strokeDasharray="4 6"
                      />
                      {!prefersReducedMotion && (
                        <path
                          d={centerLineD}
                          fill="none"
                          stroke={strokeCol}
                          strokeOpacity={isActive ? 0.95 : 0.78}
                          strokeWidth={isActive ? 4.4 : 3.4}
                          strokeLinecap="round"
                          strokeDasharray="1 63"
                          className="flow-bead-stream"
                          style={{
                            animationDuration: `${durSec.toFixed(2)}s`,
                            animationDelay: `-${(idx * 0.45).toFixed(2)}s`,
                          }}
                        />
                      )}

                      {/* Left Contributor Node Card */}
                      <rect
                        x={6}
                        y={n.barTop}
                        width={LEFT_CARD_W - 6}
                        height={n.barHeight}
                        rx={10}
                        fill={isLight ? '#FFFFFF' : '#111D35'}
                        stroke={isActive ? strokeCol : isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)'}
                        strokeWidth={isActive ? 1.8 : 1}
                      />
                      {/* Left color indicator bar */}
                      <rect
                        x={6}
                        y={n.barTop}
                        width={5}
                        height={n.barHeight}
                        rx={2.5}
                        fill={strokeCol}
                      />
                      <text
                        x={19}
                        y={n.yCenter - (n.barHeight >= 46 ? 5 : 1)}
                        fill={isLight ? '#0F172A' : '#F1F5F9'}
                        fontSize={11.5}
                        fontWeight={600}
                      >
                        {n.item.shortLabel}
                      </text>
                      {n.barHeight >= 42 && (
                        <text
                          x={19}
                          y={n.yCenter + 11}
                          fill={isLight ? '#64748B' : '#94A3B8'}
                          fontSize={10}
                        >
                          {n.item.sublabel}
                        </text>
                      )}
                      <text
                        x={LEFT_CARD_W - 10}
                        y={n.yCenter + 4}
                        textAnchor="end"
                        fill={strokeCol}
                        fontSize={12}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, ui-monospace, monospace"
                      >
                        <AnimatedFormattedMetric
                          value={n.item.formattedValue}
                          scopeKey={`${country.cca3}:${metric}:${n.item.id}`}
                          as="tspan"
                          durationMs={560}
                          animateOnMount
                        />
                      </text>
                    </g>
                  );
                })}

                {/* Outgoing Curved Bézier Ribbons + Animated Energy Pulses */}
                {rightNodes.map((n, idx) => {
                  const isDimmed = activeStreamId !== null && activeStreamId !== n.item.id;
                  const isActive = activeStreamId === n.item.id;
                  const strokeCol = isLight ? n.item.accentLight : n.item.color;
                  const ribbonD = buildRibbonPath(
                    HUB_X + HUB_W,
                    n.centerTop,
                    n.centerBottom,
                    RIGHT_START_X,
                    n.barTop + 3,
                    n.barTop + n.barHeight - 3
                  );
                  const centerLineD = buildCenterlinePath(
                    HUB_X + HUB_W,
                    (n.centerTop + n.centerBottom) * 0.5,
                    RIGHT_START_X,
                    n.yCenter
                  );
                  const durSec = Math.max(2.2, 3.9 - (n.item.sharePct / 100) * 1.4);

                  return (
                    <g
                      key={n.item.id}
                      onMouseEnter={() => setActiveStreamId(n.item.id)}
                      onMouseLeave={() => setActiveStreamId(null)}
                      onClick={() =>
                        setActiveStreamId((prev) => (prev === n.item.id ? null : n.item.id))
                      }
                      className="cursor-pointer transition-opacity duration-200"
                      style={{ opacity: isDimmed ? 0.25 : 1 }}
                    >
                      <path
                        d={ribbonD}
                        fill={`url(#grad-${n.item.id})`}
                        stroke={isActive ? strokeCol : 'none'}
                        strokeWidth={isActive ? 1.5 : 0}
                      />
                      <path
                        d={centerLineD}
                        fill="none"
                        stroke={strokeCol}
                        strokeOpacity={isActive ? 0.85 : 0.35}
                        strokeWidth={isActive ? 1.8 : 1}
                        strokeDasharray="4 6"
                      />
                      {!prefersReducedMotion && (
                        <path
                          d={centerLineD}
                          fill="none"
                          stroke={strokeCol}
                          strokeOpacity={isActive ? 0.95 : 0.78}
                          strokeWidth={isActive ? 4.4 : 3.4}
                          strokeLinecap="round"
                          strokeDasharray="1 63"
                          className="flow-bead-stream"
                          style={{
                            animationDuration: `${durSec.toFixed(2)}s`,
                            animationDelay: `-${(0.3 + idx * 0.5).toFixed(2)}s`,
                          }}
                        />
                      )}

                      {/* Right Outgoing Node Card */}
                      <rect
                        x={RIGHT_START_X}
                        y={n.barTop}
                        width={RIGHT_CARD_W - 6}
                        height={n.barHeight}
                        rx={10}
                        fill={isLight ? '#FFFFFF' : '#111D35'}
                        stroke={isActive ? strokeCol : isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)'}
                        strokeWidth={isActive ? 1.8 : 1}
                      />
                      <rect
                        x={SVG_W - 11}
                        y={n.barTop}
                        width={5}
                        height={n.barHeight}
                        rx={2.5}
                        fill={strokeCol}
                      />
                      <text
                        x={RIGHT_START_X + 11}
                        y={n.yCenter - (n.barHeight >= 46 ? 5 : 1)}
                        fill={isLight ? '#0F172A' : '#F1F5F9'}
                        fontSize={11.5}
                        fontWeight={600}
                      >
                        {n.item.shortLabel}
                      </text>
                      {n.barHeight >= 42 && (
                        <text
                          x={RIGHT_START_X + 11}
                          y={n.yCenter + 11}
                          fill={isLight ? '#64748B' : '#94A3B8'}
                          fontSize={10}
                        >
                          {n.item.sublabel}
                        </text>
                      )}
                      <text
                        x={SVG_W - 19}
                        y={n.yCenter + 4}
                        textAnchor="end"
                        fill={strokeCol}
                        fontSize={12}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, ui-monospace, monospace"
                      >
                        <AnimatedFormattedMetric
                          value={n.item.formattedValue}
                          scopeKey={`${country.cca3}:${metric}:${n.item.id}`}
                          as="tspan"
                          durationMs={560}
                          animateOnMount
                        />
                      </text>
                    </g>
                  );
                })}

                {/* Center Focal Headline Total Hub */}
                <g>
                  <rect
                    x={HUB_X}
                    y={HUB_Y}
                    width={HUB_W}
                    height={HUB_H}
                    rx={18}
                    fill={isLight ? '#0F172A' : '#081326'}
                    stroke={isLight ? '#0284c7' : '#22d3ee'}
                    strokeWidth={2}
                  />
                  <rect
                    x={HUB_X + 6}
                    y={HUB_Y + 6}
                    width={HUB_W - 12}
                    height={HUB_H - 12}
                    rx={13}
                    fill="none"
                    stroke="rgba(56, 189, 248, 0.25)"
                    strokeWidth={1}
                  />
                  <text
                    x={SVG_W * 0.5}
                    y={HUB_Y + 42}
                    textAnchor="middle"
                    fill="#7DD3FC"
                    fontSize={10.5}
                    fontWeight={600}
                    letterSpacing="0.06em"
                  >
                    {flow.centerLabel.toUpperCase()}
                  </text>
                  <text
                    x={SVG_W * 0.5}
                    y={HUB_Y + 84}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={26}
                    fontWeight={800}
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                  >
                    <AnimatedFormattedMetric
                      value={flow.centerValue}
                      scopeKey={`${country.cca3}:${metric}:center`}
                      as="tspan"
                      durationMs={640}
                      animateOnMount
                      testId="metric-flow-center-value"
                    />
                  </text>
                  <text
                    x={SVG_W * 0.5}
                    y={HUB_Y + 112}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize={10.5}
                  >
                    {country.cca3}
                    {flow.centerYear ? ` · ${flow.centerYear}` : ''}
                  </text>
                  <text
                    x={SVG_W * 0.5}
                    y={HUB_Y + 132}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize={9}
                  >
                    Hover any stream
                  </text>
                </g>
              </svg>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-6 text-center">
              <div className="font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                <AnimatedFormattedMetric
                  value={flow.centerValue}
                  scopeKey={`${country.cca3}:${metric}:center`}
                  durationMs={640}
                  animateOnMount
                  testId="metric-flow-center-value"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                Detailed component breakdown series are currently unavailable from World Bank for{' '}
                {country.name} under this metric. Try switching to another metric tab above.
              </p>
            </div>
          )}

          {/* Interactive Stream Explanation / One-Line Takeaway Bar */}
          <div
            data-testid="metric-flow-insight"
            className="mt-3 rounded-xl border border-cyan-600/25 dark:border-cyan-400/25 bg-cyan-50/75 dark:bg-cyan-500/[0.08] px-3.5 py-2.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-cyan-950 dark:text-cyan-100">
                {activeStream ? `${activeStream.label} · ${activeStream.formattedValue}` : 'Key Takeaway'}
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {activeStream ? activeStream.sourceCode : flow.centerSource}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              {activeStream ? activeStream.explanation : flow.takeaway}
            </p>
          </div>

          {/* 4 Context Driver Cards */}
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {flow.drivers.map((d) => (
              <div
                key={d.label}
                className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.03] px-3 py-2.5"
              >
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{d.label}</div>
                <div className="mt-1 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums truncate">
                  <AnimatedFormattedMetric
                    value={d.value}
                    scopeKey={`${country.cca3}:${metric}:${d.label}`}
                    durationMs={520}
                    animateOnMount
                  />
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">{d.source}</div>
              </div>
            ))}
          </div>

          {/* Quick Deep-Dive Launch Strip */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenDrawerTab('sectors')}
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-100/80 dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-cyan-500/45"
            >
              <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Sector Workforce Drill-Down</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawerTab('simulator')}
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-100/80 dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-emerald-500/45"
            >
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>10–20Y Simulator</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawerTab('ai-trends')}
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-100/80 dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-violet-500/45"
            >
              <BrainCircuit className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              <span>AI &amp; Live Trends</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenResearchWindow(country, 'grokipedia-history')}
              className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-50/80 dark:bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-950 dark:text-amber-100 hover:border-amber-500/60"
            >
              <History className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>In-App History</span>
            </button>
            {onOpenYouTubeNews && (
              <button
                type="button"
                data-testid="flow-watch-youtube-btn"
                onClick={() => onOpenYouTubeNews(country)}
                className="glass-interactive inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-50/85 dark:bg-rose-500/12 px-2.5 py-1.5 text-xs font-medium text-rose-950 dark:text-rose-100 hover:border-rose-500/60"
              >
                <Tv className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>Live News Video</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer Provenance Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 px-4 py-2.5 sm:px-5 text-[11px]">
          <span className="text-slate-600 dark:text-slate-400">
            Interactive metric flow breakdown · Hover any stream to inspect drivers
          </span>

          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live World Bank · ILO · Oxford Insights</span>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </PanelErrorBoundary>
  );
}
