import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CHART_DATE_PRESETS,
  buildPresetChartSeries,
  clampZoomIndices,
  computeZoomRangeDelta,
  stepZoomWindow,
  type AnnualChartRow,
  type ChartDatePreset,
} from '../utils/chartZoom';
import {
  IOS_SNAPPY_SPRING,
  chartCrossfadeReducedVariants,
  chartCrossfadeVariants,
  chartHeaderTextVariants,
} from '../utils/motionPresets';

export interface ZoomableSeriesDef {
  dataKey: string;
  name: string;
  color: string;
  gradientId?: string;
}

interface ZoomableMetricChartProps {
  title: string;
  sourceLabel: string;
  chartType: 'area' | 'line';
  annualRows: AnnualChartRow[];
  series: ZoomableSeriesDef[];
  primaryDeltaKey: string;
  deltaMode?: 'percent' | 'pp';
  defaultPreset?: ChartDatePreset;
  heightClass?: string;
  isLight: boolean;
  yAxisTickFormatter: (value: number) => string;
  tooltipFormatter: (value: number, name: string) => [string, string];
  emptyMessage: string;
  testIdPrefix: string;
  resetKey?: string;
  /** Optional directional hint (-1 left, 0 neutral, +1 right) for indicator tab switches. */
  transitionDirection?: -1 | 0 | 1;
  /** Optional zero reference line for signed economic series like GDP growth or inflation. */
  showZeroLine?: boolean;
  headerRightSlot?: React.ReactNode;
}

export function ZoomableMetricChart({
  title,
  sourceLabel,
  chartType,
  annualRows,
  series,
  primaryDeltaKey,
  deltaMode = 'percent',
  defaultPreset = '10y',
  heightClass = 'h-56',
  isLight,
  yAxisTickFormatter,
  tooltipFormatter,
  emptyMessage,
  testIdPrefix,
  resetKey,
  transitionDirection = 0,
  showZeroLine = false,
  headerRightSlot,
}: ZoomableMetricChartProps) {
  const prefersReducedMotion = useReducedMotion();
  const [preset, setPreset] = useState<ChartDatePreset>(defaultPreset);
  const [presetDirection, setPresetDirection] = useState<-1 | 0 | 1>(0);
  const [brushRange, setBrushRange] = useState<{ startIndex: number; endIndex: number } | null>(
    null
  );
  const [dragStartLabel, setDragStartLabel] = useState<string | null>(null);
  const [dragEndLabel, setDragEndLabel] = useState<string | null>(null);
  const lastResetKeyRef = useRef(resetKey);

  const numericKeys = useMemo(() => series.map((s) => s.dataKey), [series]);
  const seriesSignature = useMemo(() => numericKeys.join(','), [numericKeys]);

  const presetResult = useMemo(
    () => buildPresetChartSeries(annualRows, preset, numericKeys),
    [annualRows, preset, numericKeys]
  );

  // Reset sub-range brush when country, metric toggle, or preset changes
  useEffect(() => {
    setBrushRange(null);
    setDragStartLabel(null);
    setDragEndLabel(null);
  }, [resetKey, preset, annualRows.length]);

  // Prioritize indicator-switch direction when resetKey changes; otherwise use preset-switch direction
  const effectiveDirection: -1 | 0 | 1 =
    lastResetKeyRef.current !== resetKey
      ? transitionDirection
      : transitionDirection !== 0
        ? transitionDirection
        : presetDirection;

  useEffect(() => {
    lastResetKeyRef.current = resetKey;
  }, [resetKey]);

  const rows = presetResult.rows;
  const totalLen = rows.length;

  const activeWindow = useMemo(() => {
    if (totalLen === 0) return { startIndex: 0, endIndex: 0 };
    if (!brushRange) return { startIndex: 0, endIndex: totalLen - 1 };
    return clampZoomIndices(totalLen, brushRange.startIndex, brushRange.endIndex);
  }, [totalLen, brushRange]);

  const isCustomZoomed =
    totalLen > 2 &&
    (activeWindow.startIndex > 0 || activeWindow.endIndex < totalLen - 1);

  const visibleRows = useMemo(
    () => rows.slice(activeWindow.startIndex, activeWindow.endIndex + 1),
    [rows, activeWindow.startIndex, activeWindow.endIndex]
  );

  const rangeDelta = useMemo(
    () => computeZoomRangeDelta(visibleRows, primaryDeltaKey),
    [visibleRows, primaryDeltaKey]
  );

  const gridStroke = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.09)';
  const axisTick = isLight ? '#475569' : '#94A3B8';
  const brushStroke = isLight ? '#0284C7' : '#38BDF8';
  const brushFill = isLight ? 'rgba(226,232,240,0.68)' : 'rgba(15,23,42,0.72)';

  const tooltipStyle = {
    backgroundColor: isLight ? '#FFFFFF' : '#0F172A',
    border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(56,189,248,0.22)',
    borderRadius: '10px',
    fontSize: '12px',
    color: isLight ? '#0F172A' : '#F1F5F9',
  };

  const handleSelectPreset = (nextPreset: ChartDatePreset) => {
    const prevIdx = CHART_DATE_PRESETS.findIndex((p) => p.id === preset);
    const nextIdx = CHART_DATE_PRESETS.findIndex((p) => p.id === nextPreset);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setPresetDirection(nextIdx > prevIdx ? 1 : -1);
    } else {
      setPresetDirection(0);
    }
    setPreset(nextPreset);
    setBrushRange(null);
  };

  const handleZoomStep = (direction: 'in' | 'out') => {
    if (totalLen <= 2) return;
    const next = stepZoomWindow(
      totalLen,
      activeWindow.startIndex,
      activeWindow.endIndex,
      direction
    );
    if (next.startIndex === 0 && next.endIndex === totalLen - 1) {
      setBrushRange(null);
    } else {
      setBrushRange(next);
    }
  };

  const handleResetZoom = () => {
    setBrushRange(null);
    setDragStartLabel(null);
    setDragEndLabel(null);
    if (preset !== defaultPreset) {
      handleSelectPreset(defaultPreset);
    }
  };

  const handleMouseDown = (state: { activeLabel?: string | number } | null) => {
    if (!state?.activeLabel) return;
    setDragStartLabel(String(state.activeLabel));
    setDragEndLabel(String(state.activeLabel));
  };

  const handleMouseMove = (state: { activeLabel?: string | number } | null) => {
    if (!dragStartLabel || !state?.activeLabel) return;
    setDragEndLabel(String(state.activeLabel));
  };

  const handleMouseUp = () => {
    if (!dragStartLabel || !dragEndLabel) {
      setDragStartLabel(null);
      setDragEndLabel(null);
      return;
    }
    const idxA = rows.findIndex((r) => r.label === dragStartLabel);
    const idxB = rows.findIndex((r) => r.label === dragEndLabel);
    if (idxA !== -1 && idxB !== -1 && Math.abs(idxA - idxB) >= 1) {
      const clamped = clampZoomIndices(totalLen, Math.min(idxA, idxB), Math.max(idxA, idxB));
      setBrushRange(clamped);
    }
    setDragStartLabel(null);
    setDragEndLabel(null);
  };

  const deltaDisplay = useMemo(() => {
    if (!rangeDelta) return null;
    if (deltaMode === 'pp') {
      const sign = rangeDelta.absChange > 0 ? '+' : '';
      return {
        text: `${sign}${rangeDelta.absChange.toFixed(1)} pp`,
        positive: rangeDelta.absChange >= 0,
      };
    }
    if (rangeDelta.pctChange === null) return null;
    const sign = rangeDelta.pctChange > 0 ? '+' : '';
    return {
      text: `${sign}${rangeDelta.pctChange.toFixed(1)}%`,
      positive: rangeDelta.pctChange >= 0,
    };
  }, [rangeDelta, deltaMode]);

  const plotTransitionKey = `${resetKey ?? 'default'}-${chartType}-${seriesSignature}-${preset}-${rows.length >= 2 ? 'data' : 'empty'}`;
  const slideVariants = prefersReducedMotion
    ? chartCrossfadeReducedVariants
    : chartCrossfadeVariants;
  const shouldAnimateSeries = !prefersReducedMotion && !isCustomZoomed && !dragStartLabel;

  return (
    <div
      data-testid={`${testIdPrefix}-card`}
      data-active-preset={preset}
      className="rounded-xl glass-panel-subtle p-4"
    >
      {/* Header Row with Smooth Title & Delta Crossfade */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 min-h-[20px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h3
                key={`${title}-${seriesSignature}`}
                variants={prefersReducedMotion ? chartCrossfadeReducedVariants : chartHeaderTextVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="font-display text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {title}
              </motion.h3>
            </AnimatePresence>
            <AnimatePresence mode="wait" initial={false}>
              {deltaDisplay && rangeDelta && (
                <motion.span
                  key={`${seriesSignature}-${preset}-${deltaDisplay.text}-${rangeDelta.startLabel}-${rangeDelta.endLabel}`}
                  variants={prefersReducedMotion ? chartCrossfadeReducedVariants : chartHeaderTextVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  data-testid={`${testIdPrefix}-delta`}
                  className={`font-mono text-[10.5px] font-semibold tabular-nums ${
                    deltaDisplay.positive
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {deltaDisplay.text} ({rangeDelta.startLabel}–{rangeDelta.endLabel})
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
            {sourceLabel}
            {presetResult.isInterpolated12m && presetResult.anchorSpanLabel
              ? ` · 12-month trajectory anchored to ${presetResult.anchorSpanLabel} World Bank release`
              : ' · Drag across chart or use range slider to zoom'}
          </div>
        </div>
        {headerRightSlot && <div className="shrink-0">{headerRightSlot}</div>}
      </div>

      {/* Interactive Date-Range Preset Switcher + Zoom Controls */}
      {annualRows.length >= 2 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label={`${title} date range`}
            className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-0.5"
          >
            {CHART_DATE_PRESETS.map((opt) => {
              const active = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`${testIdPrefix}-preset-${opt.id}`}
                  aria-pressed={active}
                  title={opt.description}
                  onClick={() => handleSelectPreset(opt.id)}
                  className={`relative rounded-md px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                    active
                      ? 'text-cyan-950 dark:text-cyan-50'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`${testIdPrefix}-preset-pill-${resetKey?.split('-')[0] ?? 'chart'}`}
                      transition={IOS_SNAPPY_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-cyan-600/20 dark:bg-cyan-500/25 shadow-sm ring-1 ring-cyan-500/40"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid={`${testIdPrefix}-zoom-in`}
              onClick={() => handleZoomStep('in')}
              disabled={totalLen <= 3 || activeWindow.endIndex - activeWindow.startIndex <= 2}
              aria-label={`Zoom in on ${title}`}
              title="Zoom in date range"
              className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-200 disabled:opacity-40"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-zoom-out`}
              onClick={() => handleZoomStep('out')}
              disabled={!isCustomZoomed}
              aria-label={`Zoom out on ${title}`}
              title="Zoom out date range"
              className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-200 disabled:opacity-40"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {(isCustomZoomed || preset !== defaultPreset) && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-zoom-reset`}
                onClick={handleResetZoom}
                aria-label={`Reset zoom on ${title}`}
                title="Reset chart zoom"
                className="glass-interactive inline-flex h-7 items-center gap-1 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/15 px-2 text-[10.5px] font-medium text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/20"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fixed-Height Overlapping Crossfade Plot Stage */}
      <div
        className={`relative mt-3 ${heightClass} w-full select-none overflow-hidden`}
        data-testid={`${testIdPrefix}-plot`}
        data-active-preset={preset}
        data-visible-points={visibleRows.length}
      >
        <AnimatePresence initial={false} mode="sync" custom={effectiveDirection}>
          <motion.div
            key={plotTransitionKey}
            custom={effectiveDirection}
            variants={slideVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            data-testid={`${testIdPrefix}-crossfade-layer`}
            className="absolute inset-0 h-full w-full will-change-[opacity,transform,filter]"
          >
            {rows.length >= 2 ? (
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'area' ? (
                  <AreaChart
                    data={rows}
                    margin={{ top: 6, right: 8, left: -10, bottom: 2 }}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                  >
                    <defs>
                      {series.map((s) => {
                        const gradId = `${s.gradientId || `${testIdPrefix}-${s.dataKey}-fill`}-${preset}-${(resetKey ?? 'base').replace(/[^a-zA-Z0-9_-]/g, '')}`;
                        return (
                          <linearGradient
                            key={s.dataKey}
                            id={gradId}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor={s.color} stopOpacity={0.38} />
                            <stop offset="100%" stopColor={s.color} stopOpacity={0.03} />
                          </linearGradient>
                        );
                      })}
                    </defs>
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisTick, fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={14}
                    />
                    <YAxis
                      tick={{ fill: axisTick, fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => yAxisTickFormatter(Number(v))}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown, name: unknown) =>
                        tooltipFormatter(Number(v), String(name))
                      }
                    />
                    {showZeroLine && (
                      <ReferenceLine
                        y={0}
                        stroke={isLight ? 'rgba(15,23,42,0.22)' : 'rgba(226,232,240,0.22)'}
                        strokeDasharray="3 3"
                      />
                    )}
                    {series.map((s) => {
                      const gradId = `${s.gradientId || `${testIdPrefix}-${s.dataKey}-fill`}-${preset}-${(resetKey ?? 'base').replace(/[^a-zA-Z0-9_-]/g, '')}`;
                      return (
                        <Area
                          key={s.dataKey}
                          type="monotone"
                          dataKey={s.dataKey}
                          name={s.name}
                          stroke={s.color}
                          strokeWidth={2}
                          fill={`url(#${gradId})`}
                          activeDot={{ r: 4, strokeWidth: 1.5 }}
                          isAnimationActive={shouldAnimateSeries}
                          animationBegin={0}
                          animationDuration={340}
                          animationEasing="ease-out"
                        />
                      );
                    })}
                    {dragStartLabel && dragEndLabel && (
                      <ReferenceArea
                        x1={dragStartLabel}
                        x2={dragEndLabel}
                        strokeOpacity={0.5}
                        fill={isLight ? 'rgba(2,132,199,0.18)' : 'rgba(56,189,248,0.22)'}
                      />
                    )}
                    {rows.length >= 3 && (
                      <Brush
                        key={`brush-area-${preset}-${seriesSignature}-${rows.length}`}
                        dataKey="label"
                        height={20}
                        stroke={brushStroke}
                        fill={brushFill}
                        travellerWidth={8}
                        startIndex={activeWindow.startIndex}
                        endIndex={activeWindow.endIndex}
                        onChange={(range) => {
                          if (
                            typeof range?.startIndex === 'number' &&
                            typeof range?.endIndex === 'number'
                          ) {
                            const clamped = clampZoomIndices(
                              totalLen,
                              range.startIndex,
                              range.endIndex
                            );
                            if (clamped.startIndex === 0 && clamped.endIndex === totalLen - 1) {
                              setBrushRange(null);
                            } else {
                              setBrushRange(clamped);
                            }
                          }
                        }}
                      />
                    )}
                  </AreaChart>
                ) : (
                  <LineChart
                    data={rows}
                    margin={{ top: 8, right: 8, left: -12, bottom: 2 }}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                  >
                    <CartesianGrid stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisTick, fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={14}
                    />
                    <YAxis
                      tick={{ fill: axisTick, fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => yAxisTickFormatter(Number(v))}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v: unknown, name: unknown) =>
                        tooltipFormatter(Number(v), String(name))
                      }
                    />
                    {showZeroLine && (
                      <ReferenceLine
                        y={0}
                        stroke={isLight ? 'rgba(15,23,42,0.22)' : 'rgba(226,232,240,0.22)'}
                        strokeDasharray="3 3"
                      />
                    )}
                    {series.map((s) => (
                      <Line
                        key={s.dataKey}
                        type="monotone"
                        dataKey={s.dataKey}
                        name={s.name}
                        stroke={s.color}
                        strokeWidth={2}
                        dot={{ r: 2.5 }}
                        activeDot={{ r: 4.5 }}
                        connectNulls
                        isAnimationActive={shouldAnimateSeries}
                        animationBegin={0}
                        animationDuration={340}
                        animationEasing="ease-out"
                      />
                    ))}
                    {dragStartLabel && dragEndLabel && (
                      <ReferenceArea
                        x1={dragStartLabel}
                        x2={dragEndLabel}
                        strokeOpacity={0.5}
                        fill={isLight ? 'rgba(2,132,199,0.18)' : 'rgba(56,189,248,0.22)'}
                      />
                    )}
                    {rows.length >= 3 && (
                      <Brush
                        key={`brush-line-${preset}-${seriesSignature}-${rows.length}`}
                        dataKey="label"
                        height={20}
                        stroke={brushStroke}
                        fill={brushFill}
                        travellerWidth={8}
                        startIndex={activeWindow.startIndex}
                        endIndex={activeWindow.endIndex}
                        onChange={(range) => {
                          if (
                            typeof range?.startIndex === 'number' &&
                            typeof range?.endIndex === 'number'
                          ) {
                            const clamped = clampZoomIndices(
                              totalLen,
                              range.startIndex,
                              range.endIndex
                            );
                            if (clamped.startIndex === 0 && clamped.endIndex === totalLen - 1) {
                              setBrushRange(null);
                            } else {
                              setBrushRange(clamped);
                            }
                          }
                        }}
                      />
                    )}
                  </LineChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center px-4 text-center text-xs text-slate-500">
                {emptyMessage}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Multi-series legend when rendering multiple lines */}
      {series.length > 1 && rows.length >= 2 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-700 dark:text-slate-300">
          {series.map((s) => (
            <span key={s.dataKey} className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.name}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
