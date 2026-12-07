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
 * Lightweight 2D Canvas layer rendering faint topographical ocean contour lines
 * and localized 24–48h news-informed turmoil rings/spirals beneath the 2D land polygons
 * (so lines cleanly terminate at every coastline).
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled || width <= 0 || height <= 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastDraw = 0;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const s = stateRef.current;
      if (!s.enabled || s.width <= 0 || s.height <= 0) return;

      const t = prefersReducedMotion ? 1.4 : (now - startTime) / 1000;
      const w = s.width;
      const h = s.height;
      const theme = s.visualTheme;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const px = (s.pan2d.x * 0.25) % 240;
      const py = (s.pan2d.y * 0.25) % 180;
      const zScale = Math.max(0.8, Math.min(2.2, Math.sqrt(s.zoom2d)));

      // 1. Faint cartographic topographical bathymetry lines across open water
      const waveRows = theme === 'photoreal' ? 16 : 22;
      const rowGap = h / (waveRows + 1);

      for (let row = 0; row < waveRows; row++) {
        const yBase = ((row + 1) * rowGap + py * 0.4 + h) % h;
        const phase = row * 0.92;
        const speed = 0.28 + (row % 3) * 0.1;
        const amp = (3.8 + (row % 4) * 1.5) * (theme === 'photoreal' ? 0.72 : 0.92);

        ctx.beginPath();
        const step = 24;
        for (let x = -28; x <= w + 28; x += step) {
          const nx = (x - px) * 0.0078 * zScale;
          const swellY =
            yBase +
            Math.sin(nx * 2.0 + t * speed + phase) * amp +
            Math.cos(nx * 3.8 - t * (speed * 0.65) + phase * 1.5) * (amp * 0.34);
          if (x === -28) ctx.moveTo(x, swellY);
          else ctx.lineTo(x, swellY);
        }

        const isIndexLine = row % 3 === 0;
        const alpha = isIndexLine ? 0.105 : 0.055;
        if (theme === 'light') {
          ctx.strokeStyle = `rgba(14, 100, 140, ${alpha.toFixed(3)})`;
        } else if (theme === 'photoreal') {
          ctx.strokeStyle = `rgba(186, 230, 253, ${(alpha * 1.1).toFixed(3)})`;
        } else {
          ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        }
        ctx.lineWidth = isIndexLine ? 1.05 : 0.7;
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
            // Outward-propagating concentric shockwave contour rings
            const ringCount = 5;
            for (let r = 0; r < ringCount; r++) {
              const prog = ((r / ringCount) + t * 0.24) % 1;
              const rad = 8 + prog * baseRadius;
              const fade = (1 - prog) * intensity * 0.34;
              ctx.beginPath();
              ctx.arc(sx, sy, rad, 0, Math.PI * 2);
              ctx.strokeStyle =
                theme === 'light'
                  ? `rgba(3, 105, 161, ${fade.toFixed(3)})`
                  : `rgba(56, 224, 248, ${fade.toFixed(3)})`;
              ctx.lineWidth = r === 0 ? 1.2 : 0.85;
              ctx.stroke();
            }
          } else if (ev.kind === 'cyclone') {
            // Coriolis-aligned spiral contour arms
            const arms = 3;
            const spin = ev.hemisphere >= 0 ? -1 : 1; // Screen Y points down
            for (let a = 0; a < arms; a++) {
              const armOffset = (a / arms) * Math.PI * 2 + spin * t * 0.45;
              ctx.beginPath();
              const steps = 36;
              for (let k = 3; k <= steps; k++) {
                const frac = k / steps;
                const rad = frac * baseRadius;
                const angle = armOffset + spin * frac * Math.PI * 2.4;
                const x = sx + Math.cos(angle) * rad;
                const y = sy + Math.sin(angle) * rad;
                if (k === 3) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              }
              const fade = 0.28 * intensity;
              ctx.strokeStyle =
                theme === 'light'
                  ? `rgba(180, 83, 9, ${fade.toFixed(3)})`
                  : `rgba(251, 191, 36, ${fade.toFixed(3)})`;
              ctx.lineWidth = 0.95;
              ctx.stroke();
            }
          } else {
            // Storm surge / marine gale: compressed pulsing contour arcs
            const ringCount = 4;
            for (let r = 0; r < ringCount; r++) {
              const prog = ((r / ringCount) - t * 0.22 + 10) % 1;
              const rad = 12 + prog * baseRadius * 0.92;
              const fade = (1 - Math.abs(prog - 0.5) * 1.6) * intensity * 0.26;
              ctx.beginPath();
              ctx.ellipse(sx, sy, rad, rad * 0.68, (i * 0.6) % Math.PI, 0, Math.PI * 2);
              ctx.strokeStyle =
                theme === 'light'
                  ? `rgba(14, 116, 144, ${Math.max(0.03, fade).toFixed(3)})`
                  : `rgba(125, 211, 252, ${Math.max(0.03, fade).toFixed(3)})`;
              ctx.lineWidth = 0.9;
              ctx.stroke();
            }
          }
        }
      }
    };

    if (prefersReducedMotion) {
      drawFrame(startTime);
      return;
    }

    const loop = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= 36) {
        lastDraw = now;
        drawFrame(now);
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      if (!document.hidden && rafId === 0) {
        lastDraw = 0;
        rafId = window.requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    drawFrame(startTime);
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, width, height, visualTheme]);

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

