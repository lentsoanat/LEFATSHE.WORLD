import { useEffect, useMemo, useRef } from 'react';
import type { GeoProjection } from 'd3-geo';
import {
  GLOBAL_AIR_ROUTES,
  GLOBAL_INTERNET_CABLES,
  GLOBAL_RAIL_CORRIDORS,
  GLOBAL_SHIPPING_LANES,
} from '../data/globalFlows';
import type { FlowModalityKind, MapParticleLayers, VisualTheme } from '../types/atlas';
import { interpolateGreatCircleWaypoints, samplePolylineAtT } from '../utils/intelligenceUtils';

interface ParticleFlowsCanvasProps {
  width: number;
  height: number;
  projection: GeoProjection;
  pan2d: { x: number; y: number };
  zoom2d: number;
  visualTheme: VisualTheme;
  particleLayers: MapParticleLayers;
  selectedCorridorId?: string | null;
}

interface PrecomputedRoute {
  id: string;
  kind: FlowModalityKind;
  colorHex: string;
  points: Array<[number, number]>;
  particleCount: number;
  speed: number;
}

const MODALITY_VISUALS: Record<
  FlowModalityKind,
  {
    lightHex: string;
    darkFallbackHex: string;
    haloInnerDark: string;
    haloMid: string;
    haloOuter: string;
    dash: number[] | null;
    tailSpan: number;
    coreRadius: number;
    haloRadius: number;
    lineWidth: number;
  }
> = {
  shipping: {
    lightHex: '#D97706',
    darkFallbackHex: '#F59E0B',
    haloInnerDark: 'rgba(254, 243, 199, 0.96)',
    haloMid: 'rgba(245, 158, 11, 0.5)',
    haloOuter: 'rgba(245, 158, 11, 0)',
    dash: [5, 4],
    tailSpan: 0.015,
    coreRadius: 1.85,
    haloRadius: 5.6,
    lineWidth: 1.4,
  },
  air: {
    lightHex: '#E11D48',
    darkFallbackHex: '#FB7185',
    haloInnerDark: 'rgba(255, 228, 230, 0.98)',
    haloMid: 'rgba(251, 113, 133, 0.56)',
    haloOuter: 'rgba(251, 113, 133, 0)',
    dash: [9, 6],
    tailSpan: 0.032,
    coreRadius: 1.7,
    haloRadius: 5.4,
    lineWidth: 1.25,
  },
  rail: {
    lightHex: '#059669',
    darkFallbackHex: '#34D399',
    haloInnerDark: 'rgba(209, 250, 229, 0.96)',
    haloMid: 'rgba(52, 211, 153, 0.52)',
    haloOuter: 'rgba(52, 211, 153, 0)',
    dash: [2, 3],
    tailSpan: 0.018,
    coreRadius: 1.75,
    haloRadius: 5.2,
    lineWidth: 1.5,
  },
  cable: {
    lightHex: '#0284C7',
    darkFallbackHex: '#22D3EE',
    haloInnerDark: 'rgba(224, 242, 254, 0.98)',
    haloMid: 'rgba(34, 211, 238, 0.54)',
    haloOuter: 'rgba(34, 211, 238, 0)',
    dash: null,
    tailSpan: 0.022,
    coreRadius: 1.55,
    haloRadius: 5.0,
    lineWidth: 1.15,
  },
};

export function ParticleFlowsCanvas({
  width,
  height,
  projection,
  pan2d,
  zoom2d,
  visualTheme,
  particleLayers,
  selectedCorridorId = null,
}: ParticleFlowsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const enabled =
    particleLayers.shippingLanes ||
    particleLayers.airRoutes ||
    particleLayers.railCorridors ||
    particleLayers.internetCables;

  const precomputed = useMemo<PrecomputedRoute[]>(() => {
    const out: PrecomputedRoute[] = [];
    for (const lane of GLOBAL_SHIPPING_LANES) {
      out.push({
        id: lane.id,
        kind: 'shipping',
        colorHex: lane.colorHex,
        points: interpolateGreatCircleWaypoints(lane.waypoints, 10),
        particleCount: 16,
        speed: 0.055,
      });
    }
    for (const air of GLOBAL_AIR_ROUTES) {
      out.push({
        id: air.id,
        kind: 'air',
        colorHex: air.colorHex,
        points: interpolateGreatCircleWaypoints(air.waypoints, 12),
        particleCount: 14,
        speed: 0.145,
      });
    }
    for (const rail of GLOBAL_RAIL_CORRIDORS) {
      out.push({
        id: rail.id,
        kind: 'rail',
        colorHex: rail.colorHex,
        points: interpolateGreatCircleWaypoints(rail.waypoints, 10),
        particleCount: 14,
        speed: 0.072,
      });
    }
    for (const cable of GLOBAL_INTERNET_CABLES) {
      out.push({
        id: cable.id,
        kind: 'cable',
        colorHex: cable.colorHex,
        points: interpolateGreatCircleWaypoints(cable.waypoints, 12),
        particleCount: 20,
        speed: 0.115,
      });
    }
    return out;
  }, []);

  // Project all active corridor points into 2D canvas pixel coordinates whenever camera changes
  const projectedRoutes = useMemo(() => {
    if (!enabled) return [];
    const cx = width * 0.5;
    const cy = height * 0.5;

    return precomputed
      .filter((r) => {
        if (r.kind === 'shipping') return particleLayers.shippingLanes;
        if (r.kind === 'air') return particleLayers.airRoutes;
        if (r.kind === 'rail') return particleLayers.railCorridors;
        return particleLayers.internetCables;
      })
      .map((route) => {
        const screenPts: Array<[number, number]> = [];
        for (const lonLat of route.points) {
          const p = projection(lonLat);
          if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
          const sx = cx + pan2d.x + (p[0] - cx) * zoom2d;
          const sy = cy + pan2d.y + (p[1] - cy) * zoom2d;
          screenPts.push([sx, sy]);
        }
        return {
          ...route,
          screenPts,
        };
      })
      .filter((r) => r.screenPts.length >= 2);
  }, [
    enabled,
    precomputed,
    particleLayers.shippingLanes,
    particleLayers.airRoutes,
    particleLayers.railCorridors,
    particleLayers.internetCables,
    projection,
    width,
    height,
    pan2d.x,
    pan2d.y,
    zoom2d,
  ]);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));

    const isLight = visualTheme === 'light';
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const elapsedSec = prefersReduced ? 4.2 : (now - startTime) / 1000;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const hasSelection = Boolean(
        selectedCorridorId && projectedRoutes.some((r) => r.id === selectedCorridorId)
      );

      for (const route of projectedRoutes) {
        const pts = route.screenPts;
        if (pts.length < 2) continue;

        const visual = MODALITY_VISUALS[route.kind];
        const isSelected = hasSelection && route.id === selectedCorridorId;
        const dimFactor = hasSelection && !isSelected ? 0.35 : 1;

        const baseColor = isLight
          ? visual.lightHex
          : route.colorHex || visual.darkFallbackHex;

        // 1. Corridor trace polyline (skip antimeridian jumps > 35% width)
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          if (Math.hypot(curr[0] - prev[0], curr[1] - prev[1]) > width * 0.35) {
            ctx.moveTo(curr[0], curr[1]);
          } else {
            ctx.lineTo(curr[0], curr[1]);
          }
        }

        if (isSelected) {
          // Outer highlight glow on active inspected corridor
          ctx.save();
          ctx.strokeStyle = baseColor;
          ctx.globalAlpha = isLight ? 0.32 : 0.45;
          ctx.lineWidth = visual.lineWidth * 4.5;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }

        ctx.strokeStyle = baseColor;
        ctx.globalAlpha = isSelected
          ? 0.95
          : (isLight ? 0.38 : 0.32) * dimFactor;
        ctx.lineWidth = isSelected ? visual.lineWidth * 1.9 : visual.lineWidth;
        if (visual.dash && !isSelected) {
          ctx.setLineDash(visual.dash);
        }
        ctx.stroke();
        ctx.restore();

        // 2. Flowing luminous particles / atoms along corridor
        const count = route.particleCount;
        for (let i = 0; i < count; i++) {
          const offset = i / count;
          const t = (offset + elapsedSec * route.speed) % 1;
          const pos = samplePolylineAtT(pts, t);
          if (!pos) continue;

          const [px, py] = pos;
          if (px < -16 || px > width + 16 || py < -16 || py > height + 16) continue;

          // Subtle trailing tail
          const tailT = Math.max(0, t - visual.tailSpan);
          const tailPos = samplePolylineAtT(pts, tailT);
          if (tailPos && Math.hypot(px - tailPos[0], py - tailPos[1]) < 62) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(tailPos[0], tailPos[1]);
            ctx.lineTo(px, py);
            ctx.strokeStyle = baseColor;
            ctx.globalAlpha = (isSelected ? 0.88 : isLight ? 0.48 : 0.56) * dimFactor;
            ctx.lineWidth = isSelected ? visual.lineWidth * 1.85 : visual.lineWidth * 1.25;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
          }

          // Outer glow halo
          const haloRadius = isSelected ? visual.haloRadius * 1.38 : visual.haloRadius;
          const grad = ctx.createRadialGradient(px, py, 0.4, px, py, haloRadius);
          grad.addColorStop(0, isLight ? baseColor : visual.haloInnerDark);
          grad.addColorStop(0.45, visual.haloMid);
          grad.addColorStop(1, visual.haloOuter);

          ctx.save();
          ctx.globalAlpha = dimFactor;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, haloRadius, 0, Math.PI * 2);
          ctx.fill();

          // Bright atomic core
          ctx.fillStyle = isLight ? baseColor : '#FFFFFF';
          ctx.beginPath();
          ctx.arc(
            px,
            py,
            isSelected ? visual.coreRadius * 1.35 : visual.coreRadius,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.restore();
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled, width, height, visualTheme, projectedRoutes, selectedCorridorId]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="particle-flows-2d-canvas"
      data-shipping={particleLayers.shippingLanes ? 'on' : 'off'}
      data-air={particleLayers.airRoutes ? 'on' : 'off'}
      data-rail={particleLayers.railCorridors ? 'on' : 'off'}
      data-cables={particleLayers.internetCables ? 'on' : 'off'}
      className="pointer-events-none absolute inset-0 z-[12] h-full w-full"
    />
  );
}
