import { useEffect, useMemo, useRef } from 'react';
import { geoGraticule, geoNaturalEarth1, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import type { ProjectionMode, VisualTheme } from '../types/atlas';
import type { WorldFeatureProperties } from '../services/dataService';
import {
  PLANET_ASSEMBLY_DURATION_MS,
  buildPlanetAssemblyPlan,
  evaluateCountryAssemblyFrame,
  evaluatePlanetEvolutionStage,
  isCoordOnVisibleHemisphere,
} from '../utils/planetAssembly';
import type { MorphFeatureStyle } from './ProjectionMorphCanvas';

interface GlobeAssemblyCanvasProps {
  width: number;
  height: number;
  projectionMode: ProjectionMode;
  rotation3d: [number, number, number];
  zoom3d: number;
  globeCenterOffset?: { x: number; y: number };
  center2d: [number, number];
  baseScale2d: number;
  styledFeatures: MorphFeatureStyle[];
  visualTheme: VisualTheme;
  showGraticule: boolean;
  useThreeUnderlay: boolean;
  fromSolarIntro?: boolean;
  onThreeReveal?: (alpha: number) => void;
  onEvolutionFrame?: (threeAlpha: number, svgHandoffAlpha: number) => void;
  onComplete: () => void;
}

const GRATICULE_GEO = geoGraticule().step([20, 20])();

interface PreparedCountryPiece {
  featureIndex: number;
  path: Path2D;
  centroidScreen: [number, number];
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  startT: number;
  endT: number;
  swirlAngle: number;
  launchDistFactor: number;
}

/**
 * Hardware-composited 60fps planetary genesis & evolution entrance.
 * Begins with a breathing primordial ocean sphere, smoothly glides every country along
 * C² curved orbital arcs onto its rightful geographic position, then organically evolves
 * the blue sphere into the living Three.js 3D Earth + interactive SVG overlay with zero pop.
 */
export function GlobeAssemblyCanvas({
  width,
  height,
  projectionMode,
  rotation3d,
  zoom3d,
  globeCenterOffset = { x: 0, y: 0 },
  center2d,
  baseScale2d,
  styledFeatures,
  visualTheme,
  showGraticule,
  useThreeUnderlay,
  fromSolarIntro = false,
  onThreeReveal,
  onEvolutionFrame,
  onComplete,
}: GlobeAssemblyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacksRef = useRef({ onThreeReveal, onEvolutionFrame, onComplete });
  callbacksRef.current = { onThreeReveal, onEvolutionFrame, onComplete };

  // Keep dynamic props in refs so mid-flight data arrival (choropleth colors, Three.js readiness)
  // smoothly blends in-place without EVER restarting the planetary evolution from 0.
  const useThreeRef = useRef(useThreeUnderlay);
  useThreeRef.current = useThreeUnderlay;
  const themeRef = useRef(visualTheme);
  themeRef.current = visualTheme;
  const elapsedMsRef = useRef(0);
  const dampedThreeAlphaRef = useRef(0);

  // Snapshot initial projection & camera framing once so auto-spin, drawer shifts, or fly-to
  // can NEVER rebuild 180 Path2Ds or restart the planetary evolution mid-flight.
  const initialCameraRef = useRef({
    rotation3d: [...rotation3d] as [number, number, number],
    zoom3d,
    globeCenterOffset: { x: globeCenterOffset.x, y: globeCenterOffset.y },
    center2d: [...center2d] as [number, number],
    baseScale2d,
    showGraticule,
  });

  // Snapshot initial feature geometry once for the entrance (live choropleth colors sync in-place below)
  const initialFeaturesRef = useRef<MorphFeatureStyle[] | null>(null);
  if (!initialFeaturesRef.current && styledFeatures.length > 0) {
    initialFeaturesRef.current = styledFeatures;
  }
  const baseFeatures = initialFeaturesRef.current ?? styledFeatures;

  const prepared = useMemo(() => {
    if (width <= 0 || height <= 0 || baseFeatures.length === 0) return null;

    const cam = initialCameraRef.current;
    const cx = width * 0.5 + cam.globeCenterOffset.x;
    const cy = height * 0.5 * (projectionMode === '3d' ? 1.01 : 1.02) + cam.globeCenterOffset.y;
    const radius = Math.min(width, height) * 0.4 * Math.max(0.4, cam.zoom3d);

    const proj =
      projectionMode === '3d'
        ? geoOrthographic()
            .scale(radius)
            .translate([cx, cy])
            .rotate(cam.rotation3d)
            .clipAngle(90)
        : geoNaturalEarth1()
            .center(cam.center2d)
            .scale(cam.baseScale2d)
            .translate([
              width * 0.52 + cam.globeCenterOffset.x,
              height * 0.51 + cam.globeCenterOffset.y,
            ]);

    const pathGen = geoPath(proj);
    const focalLonLat: [number, number] =
      projectionMode === '3d' ? [-cam.rotation3d[0], -cam.rotation3d[1]] : cam.center2d;

    const rawFeatures = baseFeatures.map((s) => s.feature);
    const plan = buildPlanetAssemblyPlan(rawFeatures, focalLonLat);

    const pieces: PreparedCountryPiece[] = [];
    for (let i = 0; i < plan.length; i++) {
      const spec = plan[i];
      const item = baseFeatures[spec.index];
      if (!item) continue;

      if (projectionMode === '3d' && !isCoordOnVisibleHemisphere(spec.centroid, cam.rotation3d)) {
        continue;
      }

      const d = pathGen(spec.feature as Feature<Geometry, WorldFeatureProperties>);
      if (!d) continue;

      const centroidPt = pathGen.centroid(spec.feature as Feature<Geometry>);
      const screenC: [number, number] =
        centroidPt && Number.isFinite(centroidPt[0]) && Number.isFinite(centroidPt[1])
          ? [centroidPt[0], centroidPt[1]]
          : [cx, cy];

      pieces.push({
        featureIndex: spec.index,
        path: new Path2D(d),
        centroidScreen: screenC,
        fill: item.fill && item.fill !== 'transparent' ? item.fill : '#1E3A5F',
        fillOpacity: Math.max(0.42, item.fillOpacity || 0.85),
        stroke: item.stroke && item.stroke !== 'none' ? item.stroke : 'rgba(148, 163, 184, 0.35)',
        strokeWidth: item.strokeWidth || 0.65,
        startT: spec.startT,
        endT: spec.endT,
        swirlAngle: spec.swirlAngle,
        launchDistFactor: spec.launchDistFactor,
      });
    }

    // Re-normalize staggered start/end across visible hemisphere pieces so continents coalesce
    // in a rich, unhurried wave (0.04 -> 0.80), leaving generous breathing room for 3D evolution.
    const visibleCount = pieces.length;
    if (visibleCount > 1) {
      for (let i = 0; i < visibleCount; i++) {
        const frac = i / (visibleCount - 1);
        const startT = 0.04 + Math.pow(frac, 0.92) * 0.48;
        pieces[i].startT = startT;
        pieces[i].endT = Math.min(0.82, startT + 0.28);
      }
    }

    const graticuleD = cam.showGraticule ? pathGen(GRATICULE_GEO) : null;
    const graticulePath = graticuleD ? new Path2D(graticuleD) : null;

    return {
      pieces,
      graticulePath,
      cx,
      cy,
      radius,
    };
  }, [width, height, projectionMode, baseFeatures]);

  // Synchronize live choropleth styles into prepared pieces in-place without restarting the RAF loop
  useEffect(() => {
    if (!prepared || styledFeatures.length === 0) return;
    for (const piece of prepared.pieces) {
      const latest = styledFeatures[piece.featureIndex];
      if (!latest) continue;
      if (latest.fill && latest.fill !== 'transparent') {
        piece.fill = latest.fill;
      }
      if (Number.isFinite(latest.fillOpacity)) {
        piece.fillOpacity = Math.max(0.32, latest.fillOpacity);
      }
      if (latest.stroke && latest.stroke !== 'none') {
        piece.stroke = latest.stroke;
      }
    }
  }, [prepared, styledFeatures]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !prepared || width <= 0 || height <= 0) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      callbacksRef.current.onEvolutionFrame?.(1, 1);
      callbacksRef.current.onThreeReveal?.(1);
      callbacksRef.current.onComplete();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));

    const { pieces, graticulePath, cx, cy, radius } = prepared;

    let rafId = 0;
    let cancelled = false;
    let lastTs = performance.now();

    const drawFrame = (progress: number, dtSec: number) => {
      const hasThree = useThreeRef.current;
      const stage = evaluatePlanetEvolutionStage(progress, hasThree);

      // Exponentially damp the 3D Earth reveal alpha so even if WebGL finishes initializing
      // mid-flight, the transition from blue sphere to sculpted 3D Earth never jumps.
      const targetThree = hasThree ? stage.threeRevealAlpha : 0;
      const dampFactor = 1 - Math.exp(-8.5 * Math.max(0.004, dtSec));
      dampedThreeAlphaRef.current += (targetThree - dampedThreeAlphaRef.current) * dampFactor;
      if (progress >= 0.995) {
        dampedThreeAlphaRef.current = hasThree ? 1 : 0;
      }
      const effectiveThreeReveal = Math.max(0, Math.min(1, dampedThreeAlphaRef.current));

      canvas.setAttribute('data-assembly-progress', progress.toFixed(3));
      canvas.style.opacity = stage.canvasAlpha.toFixed(4);
      callbacksRef.current.onThreeReveal?.(effectiveThreeReveal);
      callbacksRef.current.onEvolutionFrame?.(effectiveThreeReveal, stage.svgHandoffAlpha);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const theme = themeRef.current;
      const isLight = theme === 'light';
      const isPhotoreal = theme === 'photoreal';
      const oceanAlpha = hasThree ? 1 - effectiveThreeReveal : 1;
      const effectiveSphereScale = fromSolarIntro ? 1 : stage.sphereScale;
      const curRadius = projectionMode === '3d' ? radius * effectiveSphereScale : radius;

      // 1. Primordial Ocean Sphere & Evolving Atmospheric Halo (3D mode)
      if (projectionMode === '3d') {
        const haloAlpha = Math.max(0, 1 - effectiveThreeReveal * 0.72) + stage.atmosphereBloom * 0.22;
        if (haloAlpha > 0.01) {
          const outerR = curRadius * (1.16 + stage.atmosphereBloom * 0.05);
          const atmoGrad = ctx.createRadialGradient(cx, cy, curRadius * 0.80, cx, cy, outerR);
          if (isLight) {
            atmoGrad.addColorStop(0, `rgba(14, 165, 233, ${(0.20 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(0.55, `rgba(56, 189, 248, ${(0.08 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          } else {
            atmoGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.28 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(0.52, `rgba(14, 165, 233, ${(0.11 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
          }
          ctx.fillStyle = atmoGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bare primordial blue ocean ball smoothly dissolving into the living Three.js 3D Earth
        if (oceanAlpha > 0.008) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, curRadius, 0, Math.PI * 2);
          const oceanGrad = ctx.createRadialGradient(
            cx - curRadius * 0.28,
            cy - curRadius * 0.28,
            curRadius * 0.06,
            cx,
            cy,
            curRadius * 1.06
          );
          if (isLight) {
            oceanGrad.addColorStop(0, '#E2F0FC');
            oceanGrad.addColorStop(0.62, '#C2DAF1');
            oceanGrad.addColorStop(1, '#93B7DE');
          } else if (isPhotoreal) {
            oceanGrad.addColorStop(0, '#102C52');
            oceanGrad.addColorStop(0.58, '#07172E');
            oceanGrad.addColorStop(1, '#020814');
          } else {
            oceanGrad.addColorStop(0, '#132744');
            oceanGrad.addColorStop(0.60, '#0A162B');
            oceanGrad.addColorStop(1, '#050A15');
          }
          ctx.globalAlpha = oceanAlpha;
          ctx.fillStyle = oceanGrad;
          ctx.fill();

          // Delicate latitude/longitude meridian web on the primordial sphere
          if (graticulePath) {
            ctx.clip();
            ctx.strokeStyle = isLight
              ? 'rgba(15, 23, 42, 0.075)'
              : 'rgba(125, 211, 252, 0.10)';
            ctx.lineWidth = 0.65;
            ctx.stroke(graticulePath);
          }
          ctx.restore();
        }
      }

      // 2. Draw SETTLED countries clipped onto the sphere surface (applying smooth breathing scale)
      ctx.save();
      if (projectionMode === '3d') {
        ctx.beginPath();
        ctx.arc(cx, cy, curRadius + 0.5, 0, Math.PI * 2);
        ctx.clip();

        if (Math.abs(effectiveSphereScale - 1) > 0.0005) {
          ctx.translate(cx, cy);
          ctx.scale(effectiveSphereScale, effectiveSphereScale);
          ctx.translate(-cx, -cy);
        }
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.65;

      const flyingQueue: Array<{
        piece: PreparedCountryPiece;
        frame: ReturnType<typeof evaluateCountryAssemblyFrame>;
      }> = [];

      // Blend locked landmass opacity smoothly toward final SVG target opacity so the final handoff is invisible
      const landSurfaceFade = isPhotoreal && hasThree
        ? 1 - effectiveThreeReveal * 0.25
        : 1 - effectiveThreeReveal * 0.08;

      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i];
        const frame = evaluateCountryAssemblyFrame({
          spec: piece,
          globalProgress: progress,
          centroidScreen: piece.centroidScreen,
          globeCenter: [cx, cy],
          globeRadius: curRadius,
        });
        if (!frame.visible) continue;

        if (!frame.locked) {
          flyingQueue.push({ piece, frame });
          continue;
        }

        const lockedAlpha = piece.fillOpacity * landSurfaceFade;
        if (lockedAlpha > 0.01) {
          ctx.globalAlpha = lockedAlpha;
          ctx.fillStyle = piece.fill;
          ctx.fill(piece.path);
          ctx.globalAlpha = 0.82 * landSurfaceFade;
          ctx.strokeStyle = piece.stroke;
          ctx.stroke(piece.path);
        }

        // Delicate ocean surface ripple expanding softly where the landmass seats onto Earth
        if (frame.touchdownRipple > 0.01 && frame.touchdownRipple < 0.99 && oceanAlpha > 0.05) {
          const [px, py] = piece.centroidScreen;
          const rFade = 1 - frame.touchdownRipple;
          const rippleR = 5 + frame.touchdownRipple * 24;
          ctx.globalAlpha = rFade * rFade * 0.22 * oceanAlpha;
          ctx.strokeStyle = isLight ? '#0284C7' : '#7DD3FC';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(px, py, rippleR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.lineWidth = 0.65;
        }

        // Soft crust-integration rim shimmer right after touchdown
        if (frame.lockFlash > 0.015) {
          ctx.globalAlpha = frame.lockFlash * 0.42 * landSurfaceFade;
          ctx.strokeStyle = isLight ? '#0284C7' : '#7DD3FC';
          ctx.lineWidth = 1.25;
          ctx.stroke(piece.path);
          ctx.lineWidth = 0.65;
        }
      }

      // Planetary awakening wave: soft translucent atmospheric contour sweep as the living 3D Earth emerges
      if (projectionMode === '3d' && hasThree && stage.atmosphereBloom > 0.02 && stage.evolutionWaveRadius > 0.02) {
        const waveR = curRadius * stage.evolutionWaveRadius;
        const innerR = Math.max(0, waveR - curRadius * 0.28);
        const waveOriginX = cx - curRadius * 0.22;
        const waveOriginY = cy - curRadius * 0.20;
        const waveGrad = ctx.createRadialGradient(
          waveOriginX,
          waveOriginY,
          innerR,
          waveOriginX,
          waveOriginY,
          waveR
        );
        const waveColor = isLight ? '14, 165, 233' : '125, 211, 252';
        const peak = (0.14 * stage.atmosphereBloom).toFixed(3);
        waveGrad.addColorStop(0, `rgba(${waveColor}, 0)`);
        waveGrad.addColorStop(0.68, `rgba(${waveColor}, ${peak})`);
        waveGrad.addColorStop(1, `rgba(${waveColor}, 0)`);
        ctx.globalAlpha = 1;
        ctx.fillStyle = waveGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Spherical depth lighting over locked landmasses (fades gently as Three.js real 3D lighting takes over)
      if (projectionMode === '3d' && oceanAlpha > 0.02) {
        const lightGrad = ctx.createRadialGradient(
          cx - curRadius * 0.3,
          cy - curRadius * 0.28,
          curRadius * 0.05,
          cx,
          cy,
          curRadius * 1.04
        );
        if (isLight) {
          lightGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.18 * oceanAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0)');
          lightGrad.addColorStop(1, `rgba(15, 23, 42, ${(0.20 * oceanAlpha).toFixed(3)})`);
        } else {
          lightGrad.addColorStop(0, `rgba(186, 230, 253, ${(0.12 * oceanAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
          lightGrad.addColorStop(0.86, `rgba(2, 6, 23, ${(0.22 * oceanAlpha).toFixed(3)})`);
          lightGrad.addColorStop(1, `rgba(2, 6, 23, ${(0.42 * oceanAlpha).toFixed(3)})`);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = lightGrad;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.restore(); // End sphere clip

      // 3. Draw GLIDING countries coalescing gracefully from orbit along curved trajectories (unclipped)
      for (let i = 0; i < flyingQueue.length; i++) {
        const { piece, frame } = flyingQueue[i];
        const [px, py] = piece.centroidScreen;
        const fx = px + frame.offsetX;
        const fy = py + frame.offsetY;

        // Delicate curved orbital filament guiding the piece into its slot
        const dist = Math.hypot(frame.offsetX, frame.offsetY);
        if (dist > 5) {
          ctx.save();
          const grad = ctx.createLinearGradient(fx, fy, px, py);
          const trailColor = isLight ? '14, 165, 233' : '125, 211, 252';
          const trailAlpha = 0.19 * frame.alpha * Math.min(1, dist / 45);
          grad.addColorStop(0, `rgba(${trailColor}, 0)`);
          grad.addColorStop(1, `rgba(${trailColor}, ${trailAlpha.toFixed(3)})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.95;
          // Gentle quadratic curve bowed slightly perpendicular to the approach line
          const midX = (fx + px) * 0.5 - frame.offsetY * 0.10;
          const midY = (fy + py) * 0.5 + frame.offsetX * 0.10;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.quadraticCurveTo(midX, midY, px, py);
          ctx.stroke();
          ctx.restore();
        }

        // Smooth C² landmass transform around its centroid
        ctx.save();
        ctx.translate(fx, fy);
        if (Math.abs(frame.tiltRad) > 0.001) {
          ctx.rotate(frame.tiltRad);
        }
        ctx.scale(frame.scale, frame.scale);
        ctx.translate(-px, -py);

        ctx.globalAlpha = piece.fillOpacity * frame.alpha * landSurfaceFade;
        ctx.fillStyle = piece.fill;
        ctx.fill(piece.path);

        ctx.globalAlpha = Math.min(1, frame.alpha * (0.72 + frame.lockFlash * 0.25));
        ctx.strokeStyle =
          frame.lockFlash > 0.25
            ? isLight
              ? '#0284C7'
              : '#7DD3FC'
            : piece.stroke;
        ctx.lineWidth = frame.lockFlash > 0.25 ? 1.15 : 0.75;
        ctx.stroke(piece.path);
        ctx.restore();
      }

      // 4. Crisp outer planetary rim fading organically into Three.js's Fresnel rim
      if (projectionMode === '3d' && oceanAlpha > 0.015) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, curRadius, 0, Math.PI * 2);
        ctx.strokeStyle = isLight
          ? `rgba(2, 132, 199, ${(0.28 * oceanAlpha).toFixed(3)})`
          : `rgba(56, 189, 248, ${(0.36 * oceanAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.15;
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      if (cancelled) return;
      const dtMs = Math.min(120, Math.max(4, now - lastTs));
      lastTs = now;
      elapsedMsRef.current += dtMs;

      const progress = Math.max(0, Math.min(1, elapsedMsRef.current / PLANET_ASSEMBLY_DURATION_MS));
      drawFrame(progress, dtMs / 1000);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        callbacksRef.current.onThreeReveal?.(1);
        callbacksRef.current.onEvolutionFrame?.(1, 1);
        callbacksRef.current.onComplete();
      }
    };

    drawFrame(Math.max(0, Math.min(1, elapsedMsRef.current / PLANET_ASSEMBLY_DURATION_MS)), 0.016);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [prepared, width, height, projectionMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="globe-assembly-canvas"
      data-assembly-projection={projectionMode}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="pointer-events-none absolute inset-0 z-[16] block will-change-[opacity]"
    />
  );
}
