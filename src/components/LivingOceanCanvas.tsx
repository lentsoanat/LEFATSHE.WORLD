import { useEffect, useRef } from 'react';
import type { GeoProjection } from 'd3-geo';
import type { OceanTurmoilEvent, VisualTheme } from '../types/atlas';

interface LivingOceanCanvasProps {
  width: number;
  height: number;
  visualTheme: VisualTheme;
  enabled: boolean;
  pan2d: { x: number; y: number };
  zoom2d: number;
  oceanTurmoil?: OceanTurmoilEvent[];
  projection?: GeoProjection;
}

/**
 * Traces a C1-smooth, rounded quadratic Bezier spline through control points
 * (eliminating polygonal lineTo corners and sharp bends on waves and spirals).
 */
function traceSmoothQuadraticPath(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  count: number
): void {
  if (count < 2) return;
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  if (count === 2) {
    ctx.lineTo(xs[1], ys[1]);
    return;
  }
  for (let i = 1; i < count - 1; i++) {
    const midX = (xs[i] + xs[i + 1]) * 0.5;
    const midY = (ys[i] + ys[i + 1]) * 0.5;
    ctx.quadraticCurveTo(xs[i], ys[i], midX, midY);
  }
  ctx.lineTo(xs[count - 1], ys[count - 1]);
}

/**
 * Lightweight 2D Canvas layer rendering smooth, rounded flowing ocean swell lines
 * and localized 24–48h news-informed turmoil rings/spirals beneath the 2D land polygons
 * (so waves gracefully flow into and terminate cleanly behind every coastline).
 */
export function LivingOceanCanvas({
  width,
  height,
  visualTheme,
  enabled,
  pan2d,
  zoom2d,
  oceanTurmoil = [],
  projection,
}: LivingOceanCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({
    width,
    height,
    visualTheme,
    enabled,
    pan2d,
    zoom2d,
    oceanTurmoil,
    projection,
  });
  stateRef.current = {
    width,
    height,
    visualTheme,
    enabled,
    pan2d,
    zoom2d,
    oceanTurmoil,
    projection,
  };

  const startMsRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : 0);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled || width <= 0 || height <= 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const minFrameMs = isCoarsePointer ? 32 : 16;

    // Reusable point buffers to avoid per-frame allocations
    const maxPts = Math.ceil((width + 120) / 18) + 8;
    const waveXs = new Float32Array(maxPts);
    const waveYs = new Float32Array(maxPts);
    const spiralSteps = 44;
    const spiralXs = new Float32Array(spiralSteps);
    const spiralYs = new Float32Array(spiralSteps);

    let rafId = 0;
    let disposed = false;
    let lastDrawMs = 0;

    const drawFrame = (nowMs: number) => {
      const s = stateRef.current;
      if (!s.enabled || s.width <= 0 || s.height <= 0) return;

      const elapsed = prefersReducedMotion ? 1.4 : (nowMs - startMsRef.current) * 0.001;
      const w = s.width;
      const h = s.height;
      const theme = s.visualTheme;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const px = (s.pan2d.x * 0.25) % 240;
      const py = (s.pan2d.y * 0.25) % 180;
      const zScale = Math.max(0.8, Math.min(2.2, Math.sqrt(s.zoom2d)));

      // 1. Smooth, rounded flowing ocean swells gliding gently across open water
      const waveRows = theme === 'photoreal' ? 16 : 20;
      const rowGap = h / (waveRows + 1);
      const step = 20;

      for (let row = 0; row < waveRows; row++) {
        // Subtle vertical drift + gentle rolling swell cadence
        const driftY = Math.sin(elapsed * 0.32 + row * 0.65) * 2.2;
        const yBase = ((row + 1) * rowGap + py * 0.4 + driftY + h) % h;
        const phase = row * 0.94;
        const speed = 0.22 + (row % 3) * 0.065;
        const amp = (4.2 + (row % 4) * 1.4) * (theme === 'photoreal' ? 0.72 : 0.92);

        let ptCount = 0;
        for (let x = -36; x <= w + 36 && ptCount < maxPts; x += step) {
          const nx = (x - px) * 0.0056 * zScale;
          const surge = elapsed * speed + Math.sin(elapsed * 0.45 + row * 0.4) * 0.14;
          const swellY =
            yBase +
            Math.sin(nx * 1.65 + surge + phase) * amp +
            Math.cos(nx * 2.9 - surge * 0.62 + phase * 1.35) * (amp * 0.30) +
            Math.sin(nx * 0.85 - elapsed * 0.12 + phase * 0.6) * (amp * 0.22);
          waveXs[ptCount] = x;
          waveYs[ptCount] = swellY;
          ptCount++;
        }

        const isIndexLine = row % 3 === 0;
        const alpha = isIndexLine ? 0.115 : 0.06;

        // Soft trailing water sheen behind primary ocean swells for fluid depth
        if (isIndexLine) {
          traceSmoothQuadraticPath(ctx, waveXs, waveYs, ptCount);
          const sheenAlpha = alpha * 0.36;
          if (theme === 'light') {
            ctx.strokeStyle = `rgba(14, 116, 158, ${sheenAlpha.toFixed(3)})`;
          } else if (theme === 'photoreal') {
            ctx.strokeStyle = `rgba(186, 230, 253, ${(sheenAlpha * 1.15).toFixed(3)})`;
          } else {
            ctx.strokeStyle = `rgba(56, 189, 248, ${sheenAlpha.toFixed(3)})`;
          }
          ctx.lineWidth = 3.2;
          ctx.stroke();
        }

        traceSmoothQuadraticPath(ctx, waveXs, waveYs, ptCount);
        if (theme === 'light') {
          ctx.strokeStyle = `rgba(14, 100, 140, ${alpha.toFixed(3)})`;
        } else if (theme === 'photoreal') {
          ctx.strokeStyle = `rgba(186, 230, 253, ${(alpha * 1.1).toFixed(3)})`;
        } else {
          ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        }
        ctx.lineWidth = isIndexLine ? 1.15 : 0.75;
        ctx.stroke();
      }

      // 2. Real-world 24–48h Ocean Turmoil Topographical Signatures (Projected onto 2D Water)
      if (s.projection && s.oceanTurmoil.length > 0) {
        const cx = w * 0.5;
        const cy = h * 0.5;
        for (let i = 0; i < s.oceanTurmoil.length; i++) {
          const ev = s.oceanTurmoil[i];
          const projected = s.projection(ev.coordinates);
          if (!projected || !Number.isFinite(projected[0]) || !Number.isFinite(projected[1])) continue;

          // Match AtlasMap's 2D SVG pan & zoom transform exactly
          const sx = cx + s.pan2d.x + (projected[0] - cx) * s.zoom2d;
          const sy = cy + s.pan2d.y + (projected[1] - cy) * s.zoom2d;
          if (sx < -260 || sx > w + 260 || sy < -260 || sy > h + 260) continue;

          const baseRadius = Math.max(28, ev.radiusDeg * 5.2 * s.zoom2d);
          const intensity = Math.max(0.3, Math.min(1, ev.intensity));

          if (ev.kind === 'tsunami' || ev.kind === 'seismic_sea') {
            // Smooth outward-propagating concentric shockwave rings
            const ringCount = 5;
            for (let r = 0; r < ringCount; r++) {
              const prog = ((r / ringCount) + elapsed * 0.18) % 1;
              const rad = 8 + prog * baseRadius;
              const fade = Math.sin(prog * Math.PI) * (1 - prog * 0.45) * intensity * 0.34;
              ctx.beginPath();
              ctx.arc(sx, sy, rad, 0, Math.PI * 2);
              ctx.strokeStyle =
                theme === 'light'
                  ? `rgba(3, 105, 161, ${Math.max(0.01, fade).toFixed(3)})`
                  : `rgba(56, 224, 248, ${Math.max(0.01, fade).toFixed(3)})`;
              ctx.lineWidth = r === 0 ? 1.25 : 0.9;
              ctx.stroke();
            }
          } else if (ev.kind === 'cyclone') {
            // Smooth Coriolis-aligned quadratic Bezier spiral arms
            const arms = 3;
            const spin = ev.hemisphere >= 0 ? -1 : 1; // Screen Y points down
            for (let a = 0; a < arms; a++) {
              const armOffset = (a / arms) * Math.PI * 2 + spin * elapsed * 0.32;
              let sCount = 0;
              for (let k = 3; k < spiralSteps; k++) {
                const frac = k / (spiralSteps - 1);
                const rad = frac * baseRadius;
                const angle = armOffset + spin * frac * Math.PI * 2.4;
                spiralXs[sCount] = sx + Math.cos(angle) * rad;
                spiralYs[sCount] = sy + Math.sin(angle) * rad;
                sCount++;
              }
              traceSmoothQuadraticPath(ctx, spiralXs, spiralYs, sCount);
              const fade = 0.28 * intensity;
              ctx.strokeStyle =
                theme === 'light'
                  ? `rgba(180, 83, 9, ${fade.toFixed(3)})`
                  : `rgba(251, 191, 36, ${fade.toFixed(3)})`;
              ctx.lineWidth = 1.0;
              ctx.stroke();
            }
          } else {
            // Storm surge / marine gale: smoothly pulsing rounded contour arcs
            const ringCount = 4;
            for (let r = 0; r < ringCount; r++) {
              const prog = ((r / ringCount) - elapsed * 0.16 + 100) % 1;
              const rad = 12 + prog * baseRadius * 0.92;
              const fade = Math.sin(prog * Math.PI) * intensity * 0.28;
              ctx.beginPath();
              ctx.ellipse(sx, sy, rad, rad * 0.68, (i * 0.6) % Math.PI, 0, Math.PI * 2);
              ctx.strokeStyle =
                theme === 'light'
                  ? `rgba(14, 116, 144, ${Math.max(0.02, fade).toFixed(3)})`
                  : `rgba(125, 211, 252, ${Math.max(0.02, fade).toFixed(3)})`;
              ctx.lineWidth = 0.95;
              ctx.stroke();
            }
          }
        }
      }
    };

    redrawRef.current = () => {
      if (!disposed) {
        drawFrame(performance.now());
      }
    };

    const tick = (nowMs: number) => {
      if (disposed) return;
      if (!document.hidden && nowMs - lastDrawMs >= minFrameMs) {
        lastDrawMs = nowMs;
        drawFrame(nowMs);
      }
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    drawFrame(performance.now());
    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      redrawRef.current = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [enabled, width, height]);

  // Trigger immediate redraw on pan/zoom/theme updates (essential when reduced motion is active)
  useEffect(() => {
    redrawRef.current?.();
  }, [visualTheme, pan2d.x, pan2d.y, zoom2d, oceanTurmoil, projection]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="living-ocean-canvas"
      style={{ width: `${width}px`, height: `${height}px` }}
      className="pointer-events-none absolute inset-0 z-[3] block"
    />
  );
}
