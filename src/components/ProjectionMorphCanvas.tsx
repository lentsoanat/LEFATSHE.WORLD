import { useEffect, useMemo, useRef } from 'react';
import { geoDistance, geoGraticule, geoPath } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import type { VisualTheme } from '../types/atlas';
import type { WorldFeatureProperties } from '../services/dataService';
import {
  PROJECTION_MORPH_DURATION_MS,
  buildMorphProjection,
  buildMorphSilhouettePoints,
  computeMorphFrameParams,
  type MorphEndpoint2D,
  type MorphEndpoint3D,
} from '../utils/projectionMorph';

export interface MorphFeatureStyle {
  feature: Feature<Geometry, WorldFeatureProperties>;
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  strokeOpacity?: number;
  isSelected: boolean;
  isCompared: boolean;
}

export interface MorphPinItem {
  iso3: string;
  coordinates: [number, number];
  color: string;
  isSelected: boolean;
  opacity: number;
}

interface MorphFillBucket {
  fill: string;
  baseAlpha: number;
  strokeAlpha: number;
  list: Feature<Geometry, WorldFeatureProperties>[];
}

interface ProjectionMorphCanvasProps {
  width: number;
  height: number;
  direction: 'folding' | 'flattening';
  startProgress: number;
  endpoint2d: MorphEndpoint2D;
  endpoint3d: MorphEndpoint3D;
  styledFeatures: MorphFeatureStyle[];
  pins: MorphPinItem[];
  visualTheme: VisualTheme;
  showGraticule: boolean;
  showSmallPins: boolean;
  useThreeUnderlay: boolean;
  onProgress?: (rawT: number, threeRevealAlpha: number) => void;
  onComplete: (finalTarget: '2d' | '3d') => void;
}

const SPHERE_GEO = { type: 'Sphere' } as const;
const GRATICULE_GEO = geoGraticule().step([20, 20])();

/**
 * Hardware-composited 60fps Canvas2D renderer that smoothly folds the flat 2D Natural Earth atlas
 * into a spherical 3D Orthographic ball (and unfolds/flattens it back into 2D) without triggering
 * per-frame React/SVG DOM reconciliation across 240+ 50m GeoJSON polygons.
 */
export function ProjectionMorphCanvas({
  width,
  height,
  direction,
  startProgress,
  endpoint2d,
  endpoint3d,
  styledFeatures,
  pins,
  visualTheme,
  showGraticule,
  showSmallPins,
  useThreeUnderlay,
  onProgress,
  onComplete,
}: ProjectionMorphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const callbacksRef = useRef({ onProgress, onComplete });
  callbacksRef.current = { onProgress, onComplete };

  // Pre-group country polygons into fill buckets ONCE per morph instead of allocating Maps every rAF
  const preGrouped = useMemo(() => {
    const map = new Map<string, MorphFillBucket>();
    let defaultBorderStroke: string | null = null;
    const selected: MorphFeatureStyle[] = [];

    for (let i = 0; i < styledFeatures.length; i++) {
      const item = styledFeatures[i];
      if (item.isSelected) selected.push(item);
      if (!defaultBorderStroke && item.stroke && item.stroke !== 'none' && !item.isSelected && !item.isCompared) {
        defaultBorderStroke = item.stroke;
      }
      if (item.fill && item.fill !== 'transparent' && item.fillOpacity > 0.005) {
        const qAlpha = Math.round(item.fillOpacity * 20) / 20;
        const qStrokeAlpha = Math.round((item.strokeOpacity ?? 0.85) * 20) / 20;
        const key = `${item.fill}|${qAlpha}|${qStrokeAlpha}`;
        let bucket = map.get(key);
        if (!bucket) {
          bucket = { fill: item.fill, baseAlpha: qAlpha, strokeAlpha: qStrokeAlpha, list: [] };
          map.set(key, bucket);
        }
        bucket.list.push(item.feature);
      }
    }
    return {
      buckets: Array.from(map.values()),
      defaultBorderStroke,
      selected,
    };
  }, [styledFeatures]);

  const styleDataRef = useRef({
    preGrouped,
    pins,
    visualTheme,
    showGraticule,
    showSmallPins,
    useThreeUnderlay,
  });
  styleDataRef.current = {
    preGrouped,
    pins,
    visualTheme,
    showGraticule,
    showSmallPins,
    useThreeUnderlay,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      callbacksRef.current.onComplete(direction === 'folding' ? '3d' : '2d');
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, width > 1100 ? 1.15 : 1.25);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));

    const targetT = direction === 'folding' ? 1 : 0;
    const clampedStart = Math.max(0, Math.min(1, startProgress));
    const remainingFrac = Math.max(0.08, Math.abs(targetT - clampedStart));
    const durationMs = Math.max(220, Math.round(PROJECTION_MORPH_DURATION_MS * remainingFrac));

    let rafId = 0;
    let cancelled = false;
    let elapsedMs = 0;
    let lastFrameTs = performance.now();

    const drawFrame = (rawT: number) => {
      const {
        preGrouped: grouped,
        pins: pinList,
        visualTheme: theme,
        showGraticule: drawGrat,
        showSmallPins: drawPins,
        useThreeUnderlay: threeUnderlay,
      } = styleDataRef.current;

      const isLight = theme === 'light';
      const isPhotoreal = theme === 'photoreal';

      const params = computeMorphFrameParams(rawT, endpoint2d, endpoint3d);
      const proj = buildMorphProjection(params);
      const pathGen = geoPath(proj, ctx);

      canvas.setAttribute('data-morph-progress', params.rawT.toFixed(3));
      callbacksRef.current.onProgress?.(params.rawT, params.threeRevealAlpha);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const sphereCenterX = params.translate[0];
      const sphereCenterY = params.translate[1];
      const sphereRadius = Math.max(40, params.scale);

      // 1. Soft orbital atmosphere halo expanding as the flat map curls into a 3D ball
      if (params.atmosphereAlpha > 0.01) {
        const haloAlpha =
          params.atmosphereAlpha *
          (threeUnderlay ? 1 - params.threeRevealAlpha * 0.72 : 1);
        if (haloAlpha > 0.01) {
          const outerR = sphereRadius * 1.18;
          const atmoGrad = ctx.createRadialGradient(
            sphereCenterX,
            sphereCenterY,
            sphereRadius * 0.84,
            sphereCenterX,
            sphereCenterY,
            outerR
          );
          if (isLight) {
            atmoGrad.addColorStop(0, `rgba(14, 165, 233, ${(0.22 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(0.55, `rgba(56, 189, 248, ${(0.09 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          } else {
            atmoGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.28 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(0.5, `rgba(14, 165, 233, ${(0.11 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
          }
          ctx.fillStyle = atmoGrad;
          ctx.beginPath();
          ctx.arc(sphereCenterX, sphereCenterY, outerR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Build the exact analytical morphing ocean / planet silhouette
      const silhouettePts = buildMorphSilhouettePoints(params);
      const traceSilhouette = () => {
        ctx.beginPath();
        if (silhouettePts.length >= 3) {
          ctx.moveTo(silhouettePts[0][0], silhouettePts[0][1]);
          for (let i = 1; i < silhouettePts.length; i++) {
            ctx.lineTo(silhouettePts[i][0], silhouettePts[i][1]);
          }
          ctx.closePath();
        } else {
          pathGen(SPHERE_GEO);
        }
      };

      ctx.save();
      traceSilhouette();

      // Fill the morphing ocean surface (cross-dissolves into live Three.js Earth near t=1)
      const oceanAlpha = threeUnderlay
        ? Math.max(0, 1 - params.threeRevealAlpha)
        : 1;
      const baseOceanStrength =
        params.morphWeight < 0.06
          ? 0.55 + (params.morphWeight / 0.06) * 0.45
          : 1;
      const effectiveOceanAlpha = oceanAlpha * baseOceanStrength;

      if (effectiveOceanAlpha > 0.01) {
        const oceanGrad = ctx.createRadialGradient(
          sphereCenterX - sphereRadius * 0.24 * params.sphereShading,
          sphereCenterY - sphereRadius * 0.26 * params.sphereShading,
          sphereRadius * 0.08,
          sphereCenterX,
          sphereCenterY,
          sphereRadius * (1.1 + (1 - params.morphWeight) * 1.45)
        );
        if (isLight) {
          oceanGrad.addColorStop(0, '#E2F0FC');
          oceanGrad.addColorStop(0.62, '#C2DAF1');
          oceanGrad.addColorStop(1, '#98BBE0');
        } else if (isPhotoreal) {
          oceanGrad.addColorStop(0, '#102A4C');
          oceanGrad.addColorStop(0.58, '#081830');
          oceanGrad.addColorStop(1, '#030916');
        } else {
          oceanGrad.addColorStop(0, '#12223C');
          oceanGrad.addColorStop(0.62, '#0A1324');
          oceanGrad.addColorStop(1, '#060A13');
        }
        ctx.save();
        ctx.globalAlpha = effectiveOceanAlpha;
        ctx.fillStyle = oceanGrad;
        ctx.fill();
        ctx.restore();
      }

      // Clip interior map layers cleanly to the curving planet silhouette
      ctx.clip();

      // 3. Curving longitude/latitude graticule lines
      if (drawGrat) {
        ctx.beginPath();
        pathGen(GRATICULE_GEO);
        ctx.strokeStyle = isPhotoreal
          ? 'rgba(224, 242, 254, 0.14)'
          : isLight
            ? 'rgba(15, 23, 42, 0.085)'
            : 'rgba(148, 163, 184, 0.085)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }

      // 4. Choropleth country polygons bending smoothly into the sphere / flattening out
      // Using pre-grouped fill buckets & simplified morph rings for locked 60fps Canvas2D rendering
      const { buckets, defaultBorderStroke, selected: selFeats } = grouped;
      const photorealFade = isPhotoreal && threeUnderlay ? 1 - params.threeRevealAlpha * 0.25 : 1;

      ctx.lineJoin = 'bevel';
      ctx.lineWidth = isPhotoreal ? 0.65 : 0.6;
      if (defaultBorderStroke) {
        ctx.strokeStyle = defaultBorderStroke;
      }

      for (let b = 0; b < buckets.length; b++) {
        const bucket = buckets[b];
        const alpha = bucket.baseAlpha * photorealFade;
        if (alpha <= 0.005) continue;
        ctx.beginPath();
        for (let i = 0; i < bucket.list.length; i++) {
          pathGen(bucket.list[i]);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = bucket.fill;
        ctx.fill();
        if (defaultBorderStroke) {
          ctx.globalAlpha = bucket.strokeAlpha * 0.85;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // 5. Luminous highlight contour for currently selected country
      if (selFeats.length > 0) {
        ctx.save();
        ctx.lineJoin = 'bevel';
        for (let i = 0; i < selFeats.length; i++) {
          ctx.beginPath();
          pathGen(selFeats[i].feature);
          ctx.strokeStyle = isLight ? 'rgba(14, 165, 233, 0.42)' : 'rgba(34, 211, 238, 0.45)';
          ctx.lineWidth = 4.6;
          ctx.stroke();

          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Small & island nation pins following the folding/flattening surface
      if (drawPins && pinList.length > 0) {
        const viewCenter: [number, number] = [-params.rotate[0], -params.rotate[1]];
        const maxRad =
          params.clipAngleDeg !== null
            ? ((params.clipAngleDeg - 2) * Math.PI) / 180
            : Math.PI;

        for (let i = 0; i < pinList.length; i++) {
          const pin = pinList[i];
          if (params.clipAngleDeg !== null) {
            const dist = geoDistance(pin.coordinates, viewCenter);
            if (dist > maxRad) continue;
          }
          const pt = proj(pin.coordinates);
          if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
          ctx.save();
          ctx.globalAlpha = pin.opacity;
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], pin.isSelected ? 5.2 : 3.6, 0, Math.PI * 2);
          ctx.fillStyle = pin.color;
          ctx.fill();
          ctx.strokeStyle = pin.isSelected
            ? '#FFFFFF'
            : isLight
              ? 'rgba(15, 23, 42, 0.65)'
              : 'rgba(248, 250, 252, 0.85)';
          ctx.lineWidth = pin.isSelected ? 1.6 : 1.05;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. 3D Spherical Volume Lighting & Limb Darkening (forms as it folds, melts as it flattens)
      if (params.sphereShading > 0.01) {
        const shadeAlpha =
          params.sphereShading *
          (threeUnderlay ? 1 - params.threeRevealAlpha * 0.5 : 1);
        const lightGrad = ctx.createRadialGradient(
          sphereCenterX - sphereRadius * 0.3,
          sphereCenterY - sphereRadius * 0.28,
          sphereRadius * 0.05,
          sphereCenterX,
          sphereCenterY,
          sphereRadius * 1.04
        );
        if (isLight) {
          lightGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.22 * shadeAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0)');
          lightGrad.addColorStop(0.86, `rgba(15, 23, 42, ${(0.12 * shadeAlpha).toFixed(3)})`);
          lightGrad.addColorStop(1, `rgba(15, 23, 42, ${(0.26 * shadeAlpha).toFixed(3)})`);
        } else {
          lightGrad.addColorStop(0, `rgba(186, 230, 253, ${(0.14 * shadeAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.54, 'rgba(0, 0, 0, 0)');
          lightGrad.addColorStop(0.84, `rgba(2, 6, 23, ${(0.26 * shadeAlpha).toFixed(3)})`);
          lightGrad.addColorStop(1, `rgba(2, 6, 23, ${(0.48 * shadeAlpha).toFixed(3)})`);
        }
        ctx.fillStyle = lightGrad;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.restore(); // End Sphere clip

      // 8. Crisp outer rim border around the curving planet silhouette
      if (params.sphereShading > 0.04) {
        const rimAlpha =
          params.sphereShading *
          (threeUnderlay ? 1 - params.threeRevealAlpha * 0.35 : 1);
        ctx.save();
        traceSilhouette();
        ctx.strokeStyle = isPhotoreal
          ? `rgba(125, 211, 252, ${(0.44 * rimAlpha).toFixed(3)})`
          : isLight
            ? `rgba(2, 132, 199, ${(0.3 * rimAlpha).toFixed(3)})`
            : `rgba(56, 189, 248, ${(0.38 * rimAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      if (cancelled) return;
      // Clamp per-frame delta so GC spikes never teleport the fold, while keeping real-time pace
      const dt = Math.min(55, Math.max(4, now - lastFrameTs));
      lastFrameTs = now;
      elapsedMs += dt;

      const frac = Math.max(0, Math.min(1, elapsedMs / durationMs));
      const curRawT = clampedStart + (targetT - clampedStart) * frac;

      drawFrame(curRawT);

      if (frac < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        callbacksRef.current.onComplete(targetT === 1 ? '3d' : '2d');
      }
    };

    // Draw initial frame synchronously before first rAF for zero-frame flicker on click
    drawFrame(clampedStart);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [width, height, direction, startProgress, endpoint2d, endpoint3d]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="projection-morph-canvas"
      data-morph-direction={direction}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="pointer-events-none absolute inset-0 z-[15] block"
    />
  );
}
