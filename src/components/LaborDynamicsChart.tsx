import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { select } from 'd3-selection';
import { ensureSelectionTransition } from '../utils/d3SelectionTransition';
import { BarChart3, Info, Sparkles } from 'lucide-react';
import type {
  CountryFullIndicators,
  CountryMetadata,
  CountryOverviewMetrics,
  IndustrySectorId,
  SectorWorkforceProfile,
  VisualTheme,
} from '../types/atlas';
import { formatCompactNumber } from '../utils/atlasMath';
import {
  LABOR_SEGMENT_META,
  computeLaborDynamics,
  sortLaborDynamicsRows,
  type LaborScaleMode,
  type LaborSegmentKey,
  type LaborSortKey,
  type SectorLaborDynamicRow,
} from '../utils/laborDynamics';

interface LaborDynamicsChartProps {
  country: CountryMetadata;
  overview: CountryOverviewMetrics | undefined;
  indicators: CountryFullIndicators | null;
  workforceProfiles: Record<string, SectorWorkforceProfile>;
  visualTheme: VisualTheme;
  selectedSector: IndustrySectorId;
  onSelectSector: (sectorId: IndustrySectorId) => void;
}

interface HoveredSegmentState {
  row: SectorLaborDynamicRow;
  segment: LaborSegmentKey;
  x: number;
  y: number;
}

const SEGMENT_KEYS: LaborSegmentKey[] = ['formal', 'informal', 'aiVulnerable'];

const SORT_OPTIONS: Array<{ id: LaborSortKey; label: string }> = [
  { id: 'workforce', label: 'Size' },
  { id: 'formal', label: 'Formal' },
  { id: 'informal', label: 'Informal' },
  { id: 'aiVulnerable', label: 'AI Risk' },
];

export function LaborDynamicsChart({
  country,
  overview,
  indicators,
  workforceProfiles,
  visualTheme,
  selectedSector,
  onSelectSector,
}: LaborDynamicsChartProps) {
  const isLight = visualTheme === 'light';
  const [scaleMode, setScaleMode] = useState<LaborScaleMode>('percent');
  const [sortKey, setSortKey] = useState<LaborSortKey>('workforce');
  const [focusedSegment, setFocusedSegment] = useState<LaborSegmentKey | null>(null);
  const [hovered, setHovered] = useState<HoveredSegmentState | null>(null);

  const chartWrapperRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(540);

  const dynamics = useMemo(
    () =>
      computeLaborDynamics({
        iso3: country.cca3,
        countryName: country.name,
        indicators,
        overview,
        workforceProfiles,
      }),
    [country.cca3, country.name, indicators, overview, workforceProfiles]
  );

  const hasWorkersHeadcount = dynamics.employedWorkforce !== null && dynamics.employedWorkforce > 0;
  const effectiveScaleMode: LaborScaleMode =
    scaleMode === 'workers' && hasWorkersHeadcount ? 'workers' : 'percent';

  const sortedSectors = useMemo(
    () => sortLaborDynamicsRows(dynamics.sectors, sortKey),
    [dynamics.sectors, sortKey]
  );

  // Measure container width cleanly with rAF-coalesced ResizeObserver
  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el) return;
    let widthRaf = 0;
    const updateWidth = () => {
      const next = Math.max(300, Math.floor(el.getBoundingClientRect().width));
      setContainerWidth((prev) => (prev === next ? prev : next));
    };
    const scheduleUpdateWidth = () => {
      if (widthRaf) return;
      widthRaf = window.requestAnimationFrame(() => {
        widthRaf = 0;
        updateWidth();
      });
    };
    updateWidth();
    const observer = new ResizeObserver(scheduleUpdateWidth);
    observer.observe(el);
    return () => {
      if (widthRaf) window.cancelAnimationFrame(widthRaf);
      observer.disconnect();
    };
  }, []);

  // Reset hover tooltip when country or scale changes
  useEffect(() => {
    setHovered(null);
  }, [country.cca3, effectiveScaleMode, sortKey]);

  // Render D3 horizontal stacked bar chart
  useEffect(() => {
    if (!dynamics.hasData || sortedSectors.length === 0 || !svgRef.current) return;

    const svg = select(svgRef.current);
    ensureSelectionTransition(svg);
    const width = containerWidth;
    const isNarrow = width < 440;
    const rowHeight = 46;
    const margin = {
      top: 8,
      right: effectiveScaleMode === 'workers' ? 54 : 18,
      bottom: 30,
      left: isNarrow ? 112 : 136,
    };
    const innerWidth = Math.max(140, width - margin.left - margin.right);
    const innerHeight = sortedSectors.length * rowHeight;
    const totalHeight = margin.top + innerHeight + margin.bottom;

    svg
      .attr('viewBox', `0 0 ${width} ${totalHeight}`)
      .attr('width', width)
      .attr('height', totalHeight);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const transitionMs = prefersReducedMotion ? 0 : 380;

    const colors: Record<LaborSegmentKey, string> = {
      formal: isLight ? LABOR_SEGMENT_META.formal.lightColor : LABOR_SEGMENT_META.formal.darkColor,
      informal: isLight
        ? LABOR_SEGMENT_META.informal.lightColor
        : LABOR_SEGMENT_META.informal.darkColor,
      aiVulnerable: isLight
        ? LABOR_SEGMENT_META.aiVulnerable.lightColor
        : LABOR_SEGMENT_META.aiVulnerable.darkColor,
    };

    const textPrimary = isLight ? '#0F172A' : '#F1F5F9';
    const textMuted = isLight ? '#64748B' : '#94A3B8';
    const gridColor = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.12)';
    const trackBg = isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.045)';
    const activeRowBg = isLight ? 'rgba(8, 145, 178, 0.09)' : 'rgba(34, 211, 238, 0.11)';
    const activeStroke = isLight ? '#0891B2' : '#22D3EE';

    // Ensure defs (hatch pattern for AI-exposed segment + row clip paths)
    let defs = svg.select<SVGDefsElement>('defs');
    if (defs.empty()) {
      defs = svg.append('defs');
    }

    const patternId = `labor-ai-hatch-${country.cca3.toLowerCase()}`;
    let hatch = defs.select<SVGPatternElement>(`#${patternId}`);
    if (hatch.empty()) {
      hatch = defs
        .append('pattern')
        .attr('id', patternId)
        .attr('width', 7)
        .attr('height', 7)
        .attr('patternUnits', 'userSpaceOnUse')
        .attr('patternTransform', 'rotate(45)');
      hatch.append('rect').attr('width', 7).attr('height', 7).attr('class', 'hatch-bg');
      hatch
        .append('line')
        .attr('x1', 0)
        .attr('y1', 0)
        .attr('x2', 0)
        .attr('y2', 7)
        .attr('stroke', 'rgba(255, 255, 255, 0.24)')
        .attr('stroke-width', 2);
    }
    hatch.select('.hatch-bg').attr('fill', colors.aiVulnerable);

    // Scales
    const yScale = d3
      .scaleBand<string>()
      .domain(sortedSectors.map((d) => d.sectorId))
      .range([0, innerHeight])
      .paddingInner(0.32)
      .paddingOuter(0.12);

    const maxWorkers =
      d3.max(sortedSectors, (d) => d.totalWorkers ?? 0) ?? 1;
    const xDomainMax = effectiveScaleMode === 'percent' ? 100 : maxWorkers * 1.06;

    const xScale = d3.scaleLinear().domain([0, xDomainMax]).range([0, innerWidth]).nice(4);

    const barHeight = Math.max(18, Math.min(28, yScale.bandwidth()));
    const barYOffset = (yScale.bandwidth() - barHeight) / 2;

    // Update per-row rounded clip paths so stacked segments share clean rounded bar ends
    const clipData = sortedSectors.map((d) => {
      const fullVal = effectiveScaleMode === 'percent' ? 100 : d.totalWorkers ?? 0;
      return {
        sectorId: d.sectorId,
        y: (yScale(d.sectorId) ?? 0) + barYOffset,
        width: Math.max(0, xScale(fullVal)),
      };
    });

    defs
      .selectAll<SVGClipPathElement, (typeof clipData)[number]>('clipPath.bar-clip')
      .data(clipData, (d) => d.sectorId)
      .join((enter) => {
        const cp = enter
          .append('clipPath')
          .attr('class', 'bar-clip')
          .attr('id', (d) => `bar-clip-${country.cca3}-${d.sectorId}`);
        cp.append('rect').attr('rx', 6).attr('ry', 6);
        return cp;
      })
      .select('rect')
      .attr('x', 0)
      .attr('height', barHeight)
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('y', (d) => d.y)
      .attr('width', (d) => d.width);

    // Main plot group
    let plot = svg.select<SVGGElement>('g.plot-root');
    if (plot.empty()) {
      plot = svg.append('g').attr('class', 'plot-root');
      plot.append('g').attr('class', 'grid-layer');
      plot.append('g').attr('class', 'row-bg-layer');
      plot.append('g').attr('class', 'bars-layer');
      plot.append('g').attr('class', 'inline-labels-layer');
      plot.append('g').attr('class', 'row-totals-layer');
      plot.append('g').attr('class', 'y-labels-layer');
      plot.append('g').attr('class', 'x-axis-layer');
    }
    plot.attr('transform', `translate(${margin.left}, ${margin.top})`);

    // Vertical gridlines
    const tickCount = isNarrow ? 4 : 5;
    const xTicks = xScale.ticks(tickCount);
    plot
      .select<SVGGElement>('g.grid-layer')
      .selectAll<SVGLineElement, number>('line.grid-line')
      .data(xTicks, (d) => String(d))
      .join('line')
      .attr('class', 'grid-line')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', gridColor)
      .attr('stroke-dasharray', '2,3');

    // Bottom X-axis
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(tickCount)
      .tickSize(0)
      .tickPadding(10)
      .tickFormat((val) => {
        const num = Number(val);
        if (effectiveScaleMode === 'percent') return `${num}%`;
        if (num === 0) return '0';
        return formatCompactNumber(num);
      });

    const xAxisGroup = plot
      .select<SVGGElement>('g.x-axis-layer')
      .attr('transform', `translate(0, ${innerHeight})`);
    xAxisGroup.call(xAxis);
    xAxisGroup.select('.domain').attr('stroke', gridColor);
    xAxisGroup
      .selectAll('text')
      .attr('fill', textMuted)
      .style('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .style('font-size', '10.5px');

    // Row highlight backgrounds + full track bars (accessible clickable targets)
    const rowBgGroup = plot.select<SVGGElement>('g.row-bg-layer');
    const rowGroups = rowBgGroup
      .selectAll<SVGGElement, SectorLaborDynamicRow>('g.sector-row-hit')
      .data(sortedSectors, (d) => d.sectorId)
      .join((enter) => {
        const g = enter
          .append('g')
          .attr('class', 'sector-row-hit')
          .style('cursor', 'pointer');
        g.append('rect').attr('class', 'row-halo').attr('rx', 8).attr('ry', 8);
        g.append('rect').attr('class', 'bar-track').attr('rx', 6).attr('ry', 6);
        return g;
      });

    rowGroups
      .attr('role', 'button')
      .attr('tabindex', 0)
      .attr('data-testid', (d) => `labor-bar-row-${d.sectorId}`)
      .attr(
        'aria-label',
        (d) =>
          `${d.label}: ${d.formalPct.toFixed(0)}% formal, ${d.informalPct.toFixed(0)}% informal, ${d.aiVulnerablePct.toFixed(0)}% AI-exposure-vulnerable. Click to inspect sector.`
      )
      .on('click', (_event, d) => {
        onSelectSector(d.sectorId);
      })
      .on('keydown', (event: KeyboardEvent, d) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelectSector(d.sectorId);
        }
      });

    rowGroups
      .select<SVGRectElement>('rect.row-halo')
      .attr('x', -margin.left + 2)
      .attr('width', Math.max(0, width - 4))
      .attr('height', rowHeight - 4)
      .attr('fill', (d) => (d.sectorId === selectedSector ? activeRowBg : 'transparent'))
      .attr('stroke', (d) => (d.sectorId === selectedSector ? activeStroke : 'transparent'))
      .attr('stroke-opacity', 0.45)
      .attr('stroke-width', 1)
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('y', (d) => (yScale(d.sectorId) ?? 0) - (rowHeight - yScale.bandwidth()) / 2 + 2);

    rowGroups
      .select<SVGRectElement>('rect.bar-track')
      .attr('x', 0)
      .attr('width', innerWidth)
      .attr('height', barHeight)
      .attr('fill', trackBg)
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('y', (d) => (yScale(d.sectorId) ?? 0) + barYOffset);

    // Prepare D3 stack generator
    const stackGenerator = d3
      .stack<SectorLaborDynamicRow, LaborSegmentKey>()
      .keys(SEGMENT_KEYS)
      .value((row, key) => {
        if (effectiveScaleMode === 'percent') {
          if (key === 'formal') return row.formalPct;
          if (key === 'informal') return row.informalPct;
          return row.aiVulnerablePct;
        }
        if (key === 'formal') return row.formalWorkers ?? 0;
        if (key === 'informal') return row.informalWorkers ?? 0;
        return row.aiVulnerableWorkers ?? 0;
      });

    const stackedSeries = stackGenerator(sortedSectors);

    // Flatten stacked rects with segment key metadata so clipPath per row works cleanly
    interface FlatSegmentDatum {
      key: LaborSegmentKey;
      row: SectorLaborDynamicRow;
      x0: number;
      x1: number;
      pctValue: number;
      workerValue: number | null;
    }

    const flatSegments: FlatSegmentDatum[] = [];
    for (const series of stackedSeries) {
      const segKey = series.key;
      for (const pt of series) {
        const row = pt.data;
        flatSegments.push({
          key: segKey,
          row,
          x0: pt[0],
          x1: pt[1],
          pctValue:
            segKey === 'formal'
              ? row.formalPct
              : segKey === 'informal'
                ? row.informalPct
                : row.aiVulnerablePct,
          workerValue:
            segKey === 'formal'
              ? row.formalWorkers
              : segKey === 'informal'
                ? row.informalWorkers
                : row.aiVulnerableWorkers,
        });
      }
    }

    // Draw stacked bar segments
    const barsLayer = plot.select<SVGGElement>('g.bars-layer');
    const segRects = barsLayer
      .selectAll<SVGRectElement, FlatSegmentDatum>('rect.labor-segment')
      .data(flatSegments, (d) => `${d.row.sectorId}-${d.key}`)
      .join((enter) =>
        enter
          .append('rect')
          .attr('class', 'labor-segment')
          .style('cursor', 'pointer')
          .attr('y', (d) => (yScale(d.row.sectorId) ?? 0) + barYOffset)
          .attr('height', barHeight)
          .attr('x', 0)
          .attr('width', 0)
      );

    segRects
      .attr('data-testid', (d) => `labor-seg-${d.row.sectorId}-${d.key}`)
      .attr('clip-path', (d) => `url(#bar-clip-${country.cca3}-${d.row.sectorId})`)
      .attr('fill', (d) =>
        d.key === 'aiVulnerable' ? `url(#${patternId})` : colors[d.key]
      )
      .attr('stroke', isLight ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.55)')
      .attr('stroke-width', 1)
      .on('mouseenter', function (_event: MouseEvent, d) {
        select(this).attr('filter', 'brightness(1.14)');
        const segMidX = margin.left + (xScale(d.x0) + xScale(d.x1)) / 2;
        const rowTopY = margin.top + (yScale(d.row.sectorId) ?? 0);
        setHovered({
          row: d.row,
          segment: d.key,
          x: segMidX,
          y: rowTopY,
        });
      })
      .on('mousemove', (event: MouseEvent, d) => {
        const wrapper = chartWrapperRef.current;
        if (!wrapper) return;
        const rect = wrapper.getBoundingClientRect();
        setHovered({
          row: d.row,
          segment: d.key,
          x: event.clientX - rect.left,
          y: margin.top + (yScale(d.row.sectorId) ?? 0),
        });
      })
      .on('mouseleave', function () {
        select(this).attr('filter', null);
        setHovered(null);
      })
      .on('click', (_event, d) => {
        onSelectSector(d.row.sectorId);
      })
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('x', (d) => xScale(d.x0))
      .attr('y', (d) => (yScale(d.row.sectorId) ?? 0) + barYOffset)
      .attr('width', (d) => Math.max(0, xScale(d.x1) - xScale(d.x0)))
      .attr('height', barHeight)
      .attr('fill-opacity', (d) => {
        if (!focusedSegment) return 0.94;
        return d.key === focusedSegment ? 1 : 0.2;
      });

    // Direct inline percentage / count labels inside segments wide enough to read cleanly
    const inlineLayer = plot.select<SVGGElement>('g.inline-labels-layer');
    inlineLayer
      .selectAll<SVGTextElement, FlatSegmentDatum>('text.seg-label')
      .data(flatSegments, (d) => `${d.row.sectorId}-${d.key}`)
      .join('text')
      .attr('class', 'seg-label')
      .attr('pointer-events', 'none')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .style('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .style('font-size', '10.5px')
      .style('font-weight', '600')
      .attr('fill', '#FFFFFF')
      .text((d) => {
        const segPx = xScale(d.x1) - xScale(d.x0);
        const minPx = effectiveScaleMode === 'percent' ? 32 : 42;
        if (segPx < minPx) return '';
        if (effectiveScaleMode === 'percent') return `${Math.round(d.pctValue)}%`;
        return d.workerValue !== null ? formatCompactNumber(d.workerValue) : '';
      })
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('x', (d) => (xScale(d.x0) + xScale(d.x1)) / 2)
      .attr('y', (d) => (yScale(d.row.sectorId) ?? 0) + barYOffset + barHeight / 2)
      .attr('opacity', (d) => {
        if (!focusedSegment) return 0.96;
        return d.key === focusedSegment ? 1 : 0.18;
      });

    // Right-side total worker callouts in "Workers" scale mode
    const totalsLayer = plot.select<SVGGElement>('g.row-totals-layer');
    totalsLayer
      .selectAll<SVGTextElement, SectorLaborDynamicRow>('text.row-total')
      .data(effectiveScaleMode === 'workers' ? sortedSectors : [], (d) => d.sectorId)
      .join('text')
      .attr('class', 'row-total')
      .attr('pointer-events', 'none')
      .attr('dominant-baseline', 'central')
      .style('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .style('font-size', '10.5px')
      .style('font-weight', '600')
      .attr('fill', textPrimary)
      .text((d) => (d.totalWorkers !== null ? formatCompactNumber(d.totalWorkers) : ''))
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('x', (d) => xScale(d.totalWorkers ?? 0) + 7)
      .attr('y', (d) => (yScale(d.sectorId) ?? 0) + barYOffset + barHeight / 2);

    // Custom crisp Y-axis sector labels (sector name + workforce share sub-label)
    const yLabelsLayer = plot.select<SVGGElement>('g.y-labels-layer');
    const yGroups = yLabelsLayer
      .selectAll<SVGGElement, SectorLaborDynamicRow>('g.y-sector-label')
      .data(sortedSectors, (d) => d.sectorId)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'y-sector-label').style('pointer-events', 'none');
        g.append('text').attr('class', 'y-title');
        g.append('text').attr('class', 'y-sub');
        return g;
      });

    yGroups
      .transition()
      .duration(transitionMs)
      .ease(d3.easeCubicOut)
      .attr('transform', (d) => `translate(-10, ${(yScale(d.sectorId) ?? 0) + yScale.bandwidth() / 2})`);

    yGroups
      .select<SVGTextElement>('text.y-title')
      .attr('text-anchor', 'end')
      .attr('y', -4)
      .style('font-size', isNarrow ? '11px' : '11.5px')
      .style('font-weight', (d) => (d.sectorId === selectedSector ? '700' : '600'))
      .attr('fill', (d) => (d.sectorId === selectedSector ? activeStroke : textPrimary))
      .text((d) => d.shortLabel);

    yGroups
      .select<SVGTextElement>('text.y-sub')
      .attr('text-anchor', 'end')
      .attr('y', 10)
      .style('font-family', 'JetBrains Mono, ui-monospace, monospace')
      .style('font-size', '9.5px')
      .attr('fill', textMuted)
      .text((d) =>
        d.totalWorkers !== null && effectiveScaleMode === 'percent'
          ? `${d.sectorWorkforceSharePct.toFixed(0)}% · ${formatCompactNumber(d.totalWorkers)}`
          : `${d.sectorWorkforceSharePct.toFixed(1)}% of jobs`
      );
  }, [
    dynamics.hasData,
    sortedSectors,
    containerWidth,
    effectiveScaleMode,
    focusedSegment,
    selectedSector,
    isLight,
    country.cca3,
    onSelectSector,
  ]);

  const toggleFocus = (seg: LaborSegmentKey) => {
    setFocusedSegment((prev) => (prev === seg ? null : seg));
  };

  if (!dynamics.hasData) {
    return (
      <section
        className="content-surface rounded-2xl p-4 sm:p-5"
        aria-label="Labor Dynamics workforce distribution"
        data-testid="labor-dynamics-section"
      >
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Labor Dynamics
          </h3>
        </div>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
          {dynamics.headlineTakeaway}
        </p>
      </section>
    );
  }

  return (
    <section
      className="content-surface rounded-2xl p-4 sm:p-5"
      aria-label="Labor Dynamics workforce distribution across sectors"
      data-testid="labor-dynamics-section"
    >
      {/* Header & Interactive Controls */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white whitespace-nowrap">
                Labor Dynamics
              </h3>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {country.name}
              {dynamics.dataYear ? ` · ${dynamics.dataYear}` : ''}
            </span>
          </div>

          <div
            role="group"
            aria-label="Chart scale mode"
            className="flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-slate-950/60 p-0.5 shrink-0"
          >
            <button
              type="button"
              data-testid="labor-scale-percent"
              aria-pressed={effectiveScaleMode === 'percent'}
              onClick={() => setScaleMode('percent')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                effectiveScaleMode === 'percent'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              % Mix
            </button>
            <button
              type="button"
              data-testid="labor-scale-workers"
              aria-pressed={effectiveScaleMode === 'workers'}
              disabled={!hasWorkersHeadcount}
              title={
                hasWorkersHeadcount
                  ? 'Scale bars by total workers per sector'
                  : 'Total labor force headcount unavailable for this country'
              }
              onClick={() => setScaleMode('workers')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                effectiveScaleMode === 'workers'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              Workers
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Workforce split across sectors — Formal, Informal &amp; AI-exposed roles
          </p>

          <div
            role="group"
            aria-label="Sort sectors by metric"
            className="flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-slate-950/60 p-0.5 shrink-0"
          >
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`labor-sort-${opt.id}`}
                aria-pressed={sortKey === opt.id}
                onClick={() => setSortKey(opt.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sortKey === opt.id
                    ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* National Workforce Composition Ribbon + 3 Interactive Spotlight Legend Totals */}
      <div className="mt-4">
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
          aria-hidden="true"
        >
          <div
            style={{
              width: `${dynamics.totals.formalPct}%`,
              backgroundColor: isLight
                ? LABOR_SEGMENT_META.formal.lightColor
                : LABOR_SEGMENT_META.formal.darkColor,
              opacity: !focusedSegment || focusedSegment === 'formal' ? 1 : 0.25,
            }}
            className="transition-all duration-300"
          />
          <div
            style={{
              width: `${dynamics.totals.informalPct}%`,
              backgroundColor: isLight
                ? LABOR_SEGMENT_META.informal.lightColor
                : LABOR_SEGMENT_META.informal.darkColor,
              opacity: !focusedSegment || focusedSegment === 'informal' ? 1 : 0.25,
            }}
            className="transition-all duration-300"
          />
          <div
            style={{
              width: `${dynamics.totals.aiVulnerablePct}%`,
              backgroundImage: `repeating-linear-gradient(45deg, ${
                isLight
                  ? LABOR_SEGMENT_META.aiVulnerable.lightColor
                  : LABOR_SEGMENT_META.aiVulnerable.darkColor
              }, ${
                isLight
                  ? LABOR_SEGMENT_META.aiVulnerable.lightColor
                  : LABOR_SEGMENT_META.aiVulnerable.darkColor
              } 5px, rgba(255,255,255,0.28) 5px, rgba(255,255,255,0.28) 7px)`,
              opacity: !focusedSegment || focusedSegment === 'aiVulnerable' ? 1 : 0.25,
            }}
            className="transition-all duration-300"
          />
        </div>

        {/* 3 Clickable Category Spotlight Buttons */}
        <div
          role="group"
          aria-label="Highlight workforce category"
          className="mt-3 grid grid-cols-3 divide-x divide-slate-900/10 dark:divide-white/10"
        >
          {SEGMENT_KEYS.map((key) => {
            const meta = LABOR_SEGMENT_META[key];
            const pct =
              key === 'formal'
                ? dynamics.totals.formalPct
                : key === 'informal'
                  ? dynamics.totals.informalPct
                  : dynamics.totals.aiVulnerablePct;
            const workers =
              key === 'formal'
                ? dynamics.totals.formalWorkers
                : key === 'informal'
                  ? dynamics.totals.informalWorkers
                  : dynamics.totals.aiVulnerableWorkers;
            const isFocused = focusedSegment === key;
            const isDimmed = focusedSegment !== null && !isFocused;
            const swatchColor = isLight ? meta.lightColor : meta.darkColor;

            return (
              <button
                key={key}
                type="button"
                data-testid={`labor-legend-${key}`}
                aria-pressed={isFocused}
                onClick={() => toggleFocus(key)}
                className={`group flex flex-col items-start px-2.5 py-1.5 text-left transition-opacity first:pl-0.5 last:pr-0.5 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-cyan-500 rounded-md ${
                  isDimmed ? 'opacity-45' : 'opacity-100'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    style={
                      key === 'aiVulnerable'
                        ? {
                            backgroundImage: `repeating-linear-gradient(45deg, ${swatchColor}, ${swatchColor} 3px, rgba(255,255,255,0.4) 3px, rgba(255,255,255,0.4) 4.5px)`,
                          }
                        : { backgroundColor: swatchColor }
                    }
                    aria-hidden="true"
                  />
                  <span className="truncate">{meta.label}</span>
                </span>
                <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono tabular-nums">
                  <span className="text-base sm:text-lg font-semibold text-slate-950 dark:text-white">
                    {pct.toFixed(1)}%
                  </span>
                  {workers !== null && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatCompactNumber(workers)}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Plain-Language At-a-Glance Takeaway */}
        <p className="mt-2.5 flex items-start gap-2 border-t border-slate-900/8 dark:border-white/8 pt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          <Sparkles
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400"
            aria-hidden="true"
          />
          <span>{dynamics.headlineTakeaway}</span>
        </p>
      </div>

      {/* D3 Horizontal Stacked Bar Chart Canvas + Floating Tooltip */}
      <div
        ref={chartWrapperRef}
        className="relative mt-3 w-full select-none"
        data-testid="labor-dynamics-d3-container"
      >
        <svg
          ref={svgRef}
          className="block w-full overflow-visible"
          role="img"
          aria-label={`D3 stacked bar chart of ${country.name} labor dynamics across 7 sectors showing formal employment, informal sector, and AI-exposure-vulnerable roles`}
        />

        {/* Floating Interactive D3 Tooltip */}
        {hovered && (() => {
          const flipBelow = hovered.y < 145;
          return (
            <div
              role="tooltip"
              data-testid="labor-dynamics-tooltip"
              style={{
                left: `${Math.max(8, Math.min(containerWidth - 264, hovered.x - 128))}px`,
                top: flipBelow ? `${hovered.y + 42}px` : `${Math.max(8, hovered.y - 10)}px`,
                transform: flipBelow ? 'none' : 'translateY(-100%)',
              }}
              className="pointer-events-none absolute z-30 w-64 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/95 dark:bg-slate-950/95 p-3 shadow-xl backdrop-blur-md"
            >
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-display text-xs font-semibold text-slate-950 dark:text-white truncate">
                {hovered.row.label}
              </div>
              <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                {hovered.row.sectorWorkforceSharePct.toFixed(1)}% of jobs
              </span>
            </div>

            <div className="mt-2 space-y-1.5 text-[11px]">
              {SEGMENT_KEYS.map((segKey) => {
                const segMeta = LABOR_SEGMENT_META[segKey];
                const isActiveSeg = hovered.segment === segKey;
                const valPct =
                  segKey === 'formal'
                    ? hovered.row.formalPct
                    : segKey === 'informal'
                      ? hovered.row.informalPct
                      : hovered.row.aiVulnerablePct;
                const valWorkers =
                  segKey === 'formal'
                    ? hovered.row.formalWorkers
                    : segKey === 'informal'
                      ? hovered.row.informalWorkers
                      : hovered.row.aiVulnerableWorkers;
                return (
                  <div
                    key={segKey}
                    className={`flex items-center justify-between gap-2 rounded-md px-1.5 py-0.5 ${
                      isActiveSeg
                        ? 'bg-slate-900/[0.06] dark:bg-white/[0.08] font-semibold text-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="h-2 w-2 shrink-0 rounded-[2px]"
                        style={{
                          backgroundColor: isLight ? segMeta.lightColor : segMeta.darkColor,
                        }}
                      />
                      <span className="truncate">{segMeta.shortLabel}</span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {valPct.toFixed(1)}%
                      {valWorkers !== null ? ` · ${formatCompactNumber(valWorkers)}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="mt-2 border-t border-slate-900/10 dark:border-white/10 pt-1.5 text-[10.5px] leading-snug text-slate-600 dark:text-slate-400">
              {hovered.row.insight}
            </p>
            <div className="mt-1 text-[10px] font-medium text-cyan-700 dark:text-cyan-400">
              Click bar to inspect sector drill-down
            </div>
            </div>
          );
        })()}
      </div>

      {/* Footer Provenance & Filter Reset */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/8 dark:border-white/8 pt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-start gap-1.5 min-w-0 flex-1">
          <Info className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="leading-snug">
            Click any sector bar to drill down · Click Formal / Informal / AI-Exposed above to spotlight · {dynamics.provenanceNote}
          </span>
        </div>
        {focusedSegment && (
          <button
            type="button"
            onClick={() => setFocusedSegment(null)}
            className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
          >
            Show all 3 segments
          </button>
        )}
      </div>
    </section>
  );
}
