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
  hoveredCorridorId?: string | null;
}

interface PrecomputedRoute {
  id: string;
  kind: FlowModalityKind;
  colorHex: string;
  points: Array<[number, number]>;
  particleCount: number;
  speed: number;
}

interface BaseProjectedRoute extends PrecomputedRoute {
  basePts: Array<[number, number]>;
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
    tailSpan: 0.018,
    coreRadius: 1.85,
    haloRadius: 5.8,
    lineWidth: 1.4,
  },
  air: {
    lightHex: '#0284C7',
    darkFallbackHex: '#38BDF8',
    haloInnerDark: 'rgba(224, 242, 254, 0.98)',
    haloMid: 'rgba(56, 189, 248, 0.56)',
    haloOuter: 'rgba(56, 189, 248, 0)',
    dash: null,
    tailSpan: 0.065,
    coreRadius: 1.8,
    haloRadius: 6.4,
    lineWidth: 1.15,
  },
  rail: {
    lightHex: '#059669',
    darkFallbackHex: '#34D399',
    haloInnerDark: 'rgba(209, 250, 229, 0.96)',
    haloMid: 'rgba(52, 211, 153, 0.52)',
    haloOuter: 'rgba(52, 211, 153, 0)',
    dash: [2, 3],
    tailSpan: 0.02,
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
    tailSpan: 0.024,
    coreRadius: 1.55,
    haloRadius: 5.0,
    lineWidth: 1.15,
  },
};

const HALO_SPRITE_SIZE = 32;
const haloSpriteCache = new Map<string, HTMLCanvasElement>();

function getParticleHaloSprite(
  kind: FlowModalityKind,
  isLight: boolean,
  baseColor: string
): HTMLCanvasElement {
  const key = `${kind}:${isLight ? 'L' : 'D'}:${baseColor}`;
  const cached = haloSpriteCache.get(key);
  if (cached) return cached;

  const sprite = document.createElement('canvas');
  sprite.width = HALO_SPRITE_SIZE;
  sprite.height = HALO_SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    const visual = MODALITY_VISUALS[kind];
    const half = HALO_SPRITE_SIZE * 0.5;
    const grad = sctx.createRadialGradient(half, half, 0.8, half, half, half);
    grad.addColorStop(0, isLight ? baseColor : visual.haloInnerDark);
    grad.addColorStop(0.48, visual.haloMid);
    grad.addColorStop(1, visual.haloOuter);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, HALO_SPRITE_SIZE, HALO_SPRITE_SIZE);
  }
  haloSpriteCache.set(key, sprite);
  return sprite;
}

function drawMiniAircraft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  scale: number,
  fillColor: string,
  accentColor: string,
  isLight: boolean
) {
  // Subtle offset ground shadow for aerial flying-over depth
  ctx.save();
  ctx.translate(x + 2.6 * scale, y + 4.2 * scale);
  ctx.rotate(angleRad);
  ctx.scale(scale * 0.85, scale * 0.85);
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(2, 6, 23, 0.55)';
  ctx.beginPath();
  ctx.moveTo(6.4, 0);
  ctx.lineTo(-1.4, -4.8);
  ctx.lineTo(-0.4, -0.9);
  ctx.lineTo(-5.2, -2.0);
  ctx.lineTo(-4.2, 0);
  ctx.lineTo(-5.2, 2.0);
  ctx.lineTo(-0.4, 0.9);
  ctx.lineTo(-1.4, 4.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp oriented aircraft silhouette
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.scale(scale, scale);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(7.0, 0);
  ctx.lineTo(1.2, -1.2);
  ctx.lineTo(-1.8, -5.8);
  ctx.lineTo(-3.1, -5.1);
  ctx.lineTo(-1.1, -1.0);
  ctx.lineTo(-5.0, -0.8);
  ctx.lineTo(-6.3, -2.6);
  ctx.lineTo(-7.1, -2.1);
  ctx.lineTo(-5.8, 0);
  ctx.lineTo(-7.1, 2.1);
  ctx.lineTo(-6.3, 2.6);
  ctx.lineTo(-5.0, 0.8);
  ctx.lineTo(-1.1, 1.0);
  ctx.lineTo(-3.1, 5.1);
  ctx.lineTo(-1.8, 5.8);
  ctx.lineTo(1.2, 1.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function ParticleFlowsCanvas({
  width,
  height,
  projection,
  pan2d,
  zoom2d,
  visualTheme,
  particleLayers,
  selectedCorridorId = null,
  hoveredCorridorId = null,
}: ParticleFlowsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startTimeRef = useRef<number>(performance.now());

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
        points: interpolateGreatCircleWaypoints(lane.waypoints, 12),
        particleCount: 15,
        speed: 0.052,
      });
    }
    GLOBAL_AIR_ROUTES.forEach((air, idx) => {
      out.push({
        id: air.id,
        kind: 'air',
        colorHex: air.colorHex,
        points: interpolateGreatCircleWaypoints(air.waypoints, 22),
        particleCount: 3,
        speed: 0.11 + ((idx * 7) % 5) * 0.012,
      });
    });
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
        particleCount: 18,
        speed: 0.115,
      });
    }
    return out;
  }, []);

  // Base geographic projection only recalculates when projection or active layer toggles change (NOT on pan/zoom!)
  const baseProjectedRoutes = useMemo<BaseProjectedRoute[]>(() => {
    if (!enabled) return [];
    return precomputed
      .filter((r) => {
        if (r.kind === 'shipping') return particleLayers.shippingLanes;
        if (r.kind === 'air') return particleLayers.airRoutes;
        if (r.kind === 'rail') return particleLayers.railCorridors;
        return particleLayers.internetCables;
      })
      .map((route) => {
        const basePts: Array<[number, number]> = [];
        for (const lonLat of route.points) {
          const p = projection(lonLat);
          if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
          basePts.push([p[0], p[1]]);
        }
        return { ...route, basePts };
      })
      .filter((r) => r.basePts.length >= 2);
  }, [
    enabled,
    precomputed,
    particleLayers.shippingLanes,
    particleLayers.airRoutes,
    particleLayers.railCorridors,
    particleLayers.internetCables,
    projection,
  ]);

  // Keep volatile camera & hover state in a ref so the animation loop NEVER tears down or resets during pan/zoom/hover
  const renderStateRef = useRef({
    baseProjectedRoutes,
    pan2d,
    zoom2d,
    visualTheme,
    selectedCorridorId,
    hoveredCorridorId,
  });
  renderStateRef.current = {
    baseProjectedRoutes,
    pan2d,
    zoom2d,
    visualTheme,
    selectedCorridorId,
    hoveredCorridorId,
  };

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coarse =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768);
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.35 : 1.65);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const scratchPtsPool = new Map<string, Array<[number, number]>>();

    const drawFrame = (now: number) => {
      const {
        baseProjectedRoutes: routes,
        pan2d: curPan,
        zoom2d: curZoom,
        visualTheme: curTheme,
        selectedCorridorId: curSelectedId,
        hoveredCorridorId: curHoveredId,
      } = renderStateRef.current;

      const isLight = curTheme === 'light';
      const elapsedSec = prefersReduced ? 4.2 : (now - startTimeRef.current) / 1000;
      const cx = width * 0.5;
      const cy = height * 0.5;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const activeFocusId = curHoveredId || curSelectedId;
      const hasFocus = Boolean(
        activeFocusId && routes.some((r) => r.id === activeFocusId)
      );

      for (const route of routes) {
        const basePts = route.basePts;
        if (basePts.length < 2) continue;

        // Fast affine camera transform directly into screen space reusing scratch buffers (zero per-frame GC)
        let pts = scratchPtsPool.get(route.id);
        if (!pts || pts.length !== basePts.length) {
          pts = Array.from({ length: basePts.length }, () => [0, 0] as [number, number]);
          scratchPtsPool.set(route.id, pts);
        }
        for (let i = 0; i < basePts.length; i++) {
          pts[i][0] = cx + curPan.x + (basePts[i][0] - cx) * curZoom;
          pts[i][1] = cy + curPan.y + (basePts[i][1] - cy) * curZoom;
        }

        const visual = MODALITY_VISUALS[route.kind];
        const isSelected = Boolean(curSelectedId && route.id === curSelectedId);
        const isHovered = Boolean(curHoveredId && route.id === curHoveredId);
        const isHighlighted = isSelected || isHovered;
        const dimFactor = hasFocus && !isHighlighted ? 0.32 : 1;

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

        if (isHighlighted) {
          ctx.save();
          ctx.strokeStyle = baseColor;
          ctx.globalAlpha = isHovered ? (isLight ? 0.38 : 0.52) : (isLight ? 0.3 : 0.42);
          ctx.lineWidth = visual.lineWidth * (isHovered ? 5.2 : 4.4);
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }

        ctx.strokeStyle = baseColor;
        ctx.globalAlpha = isHighlighted
          ? 0.96
          : (isLight ? 0.38 : 0.32) * dimFactor;
        ctx.lineWidth = isHighlighted ? visual.lineWidth * 1.95 : visual.lineWidth;
        if (visual.dash && !isHighlighted) {
          ctx.setLineDash(visual.dash);
        }
        ctx.stroke();
        ctx.restore();

        // 2. Flowing aircraft / ships / trains / subsea pulses along corridor (zero per-particle gradient allocations)
        const haloSprite = getParticleHaloSprite(route.kind, isLight, baseColor);
        const tailAlpha = (isHighlighted ? 0.82 : isLight ? 0.48 : 0.58) * dimFactor;
        const tailWidth = isHighlighted ? visual.lineWidth * 1.95 : visual.lineWidth * 1.3;
        const count = route.particleCount;
        for (let i = 0; i < count; i++) {
          const offset = i / count;
          const t = (offset + elapsedSec * route.speed) % 1;
          const pos = samplePolylineAtT(pts, t);
          if (!pos) continue;

          const [px, py] = pos;
          if (px < -24 || px > width + 24 || py < -24 || py > height + 24) continue;

          const tailT = Math.max(0, t - visual.tailSpan);
          const tailPos = samplePolylineAtT(pts, tailT);
          const aheadPos = route.kind === 'air' ? samplePolylineAtT(pts, Math.min(1, t + 0.008)) : null;

          const hasShortTail =
            tailPos && Math.hypot(px - tailPos[0], py - tailPos[1]) < 84;

          if (hasShortTail && tailPos) {
            ctx.beginPath();
            ctx.moveTo(tailPos[0], tailPos[1]);
            ctx.lineTo(px, py);
            ctx.strokeStyle = baseColor;
            ctx.globalAlpha = tailAlpha;
            ctx.lineWidth = tailWidth;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          // Directional flying aircraft silhouette with ground shadow for aviation corridors
          if (route.kind === 'air') {
            let dx = 1;
            let dy = 0;
            if (aheadPos) {
              const ad = Math.hypot(aheadPos[0] - px, aheadPos[1] - py);
              if (ad > 0.5 && ad < 84) {
                dx = aheadPos[0] - px;
                dy = aheadPos[1] - py;
              }
            } else if (hasShortTail && tailPos) {
              dx = px - tailPos[0];
              dy = py - tailPos[1];
            }
            const angle = Math.atan2(dy, dx);
            const planeScale = isHighlighted ? 1.18 : 0.9;
            const haloRadius = isHighlighted ? visual.haloRadius * 1.45 : visual.haloRadius;

            ctx.globalAlpha = dimFactor;
            ctx.drawImage(
              haloSprite,
              px - haloRadius,
              py - haloRadius,
              haloRadius * 2,
              haloRadius * 2
            );

            drawMiniAircraft(
              ctx,
              px,
              py,
              angle,
              planeScale,
              isLight ? baseColor : '#F0F9FF',
              isLight ? '#FFFFFF' : baseColor,
              isLight
            );
            continue;
          }

          // Outer glow halo (cached sprite) & crisp atomic core for shipping, rail & subsea cable pulses
          const haloRadius = isHighlighted ? visual.haloRadius * 1.4 : visual.haloRadius;
          ctx.globalAlpha = dimFactor;
          ctx.drawImage(
            haloSprite,
            px - haloRadius,
            py - haloRadius,
            haloRadius * 2,
            haloRadius * 2
          );

          ctx.fillStyle = isLight ? baseColor : '#FFFFFF';
          ctx.beginPath();
          ctx.arc(
            px,
            py,
            isHighlighted ? visual.coreRadius * 1.38 : visual.coreRadius,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        // 3. Crisp airport hub endpoint glints for aviation corridors (matching homepage globe)
        if (route.kind === 'air' && pts.length >= 2) {
          const endpoints = [pts[0], pts[pts.length - 1]];
          for (const [ex, ey] of endpoints) {
            if (ex < -16 || ex > width + 16 || ey < -16 || ey > height + 16) continue;
            ctx.fillStyle = isHighlighted
              ? isLight
                ? '#0369A1'
                : '#E0F2FE'
              : baseColor;
            ctx.globalAlpha = isHighlighted ? 0.96 : (isLight ? 0.65 : 0.72) * dimFactor;
            ctx.beginPath();
            ctx.arc(ex, ey, isHighlighted ? 3.2 : 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      if (!prefersReduced && !document.hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      } else {
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !prefersReduced && rafId === 0) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, width, height]);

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
