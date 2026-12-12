import { useEffect, useRef, useState } from 'react';
import { geoArea, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { feature as topoFeature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import type { VisualTheme } from '../types/atlas';
import { detectThermalPerformanceProfile } from '../utils/devicePerformance';
import {
  computeHeatmapPulseAlpha,
  createHeatmapPulseState,
  getHeatmapPulseColors,
  stepHeatmapPulses,
  type HeatmapPulseConfig,
  type HeatmapPulseSchedulerState,
} from '../utils/globeHeatmapPulse';

const LANDING_HEATMAP_CONFIG: HeatmapPulseConfig = {
  minDurationMs: 520,
  maxDurationMs: 1050,
  minSpawnIntervalMs: 210,
  maxSpawnIntervalMs: 460,
  maxConcurrent: 6,
};

interface StarDot {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
}

declare global {
  interface Window {
    __LEFATSHE_LANDING_GLOBE__?: {
      mode: 'webgl3d' | 'canvas2d-3d' | 'fallback';
      rotationY: number;
      rotationX: number;
      scrollY: number;
      activeHeatmapPulses?: number;
      activeCountryIndices?: number[];
    };
  }
}

function getEligibleHeatmapCountryIndices(geo: FeatureCollection<Geometry>): number[] {
  const indices: number[] = [];
  geo.features.forEach((feat, idx) => {
    const idStr = String(feat.id ?? '');
    if (idStr === '010' || idStr === '10') return; // Skip Antarctica
    if (geoArea(feat) < 0.00045) return; // Skip sub-pixel slivers so every flash reads clearly
    indices.push(idx);
  });
  return indices;
}

function generateStars(count: number): StarDot[] {
  const stars: StarDot[] = [];
  let seed = 9137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rand(),
      y: rand(),
      r: 0.55 + rand() * 1.15,
      alpha: 0.22 + rand() * 0.58,
      phase: rand() * Math.PI * 2,
    });
  }
  return stars;
}

let cachedWorldFeaturesPromise: Promise<FeatureCollection<Geometry> | null> | null = null;

/**
 * Fetches the ultra-lightweight 110m World Atlas TopoJSON (~28 KB gzipped, ~7x smaller than 50m)
 * with graceful fallback to /api/world-atlas if needed.
 */
function loadLandingWorldFeatures(): Promise<FeatureCollection<Geometry> | null> {
  if (!cachedWorldFeaturesPromise) {
    cachedWorldFeaturesPromise = (async () => {
      for (const endpoint of ['/api/world-atlas-lite', '/api/world-atlas']) {
        try {
          const res = await fetch(endpoint);
          if (!res.ok) continue;
          const topo = (await res.json()) as Topology<{ countries: GeometryCollection }>;
          if (!topo?.objects?.countries) continue;
          const geo = topoFeature(topo, topo.objects.countries);
          if (geo.type === 'FeatureCollection') {
            return geo as FeatureCollection<Geometry>;
          }
        } catch {
          // Try next fallback endpoint
        }
      }
      return null;
    })();
  }
  return cachedWorldFeaturesPromise;
}

/**
 * Ultra-lightweight, zero-Three.js orthographic 3D Earth backdrop for the Landing Page.
 * Eliminates ~1.4 MB of Three.js JS and multi-megabyte external textures on landing page arrival
 * while delivering smooth 60fps scroll-coupled 3D rotation, pointer parallax, atmospheric scattering,
 * orbital meridian rings, and live country heatmap pulse flashes across Light, Dark, and Satellite themes.
 */
export function LandingAtlasBackdrop({ theme }: { theme: VisualTheme }) {
  const light = theme === 'light';
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<VisualTheme>(theme);
  themeRef.current = theme;
  const [globeReady, setGlobeReady] = useState(false);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || typeof window === 'undefined') return;

    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full';
    canvas.setAttribute('data-testid', 'landing-3d-globe-canvas');
    host.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (canvas.parentNode === host) host.removeChild(canvas);
      window.__LEFATSHE_LANDING_GLOBE__ = {
        mode: 'fallback',
        rotationY: 0,
        rotationX: 0,
        scrollY: window.scrollY || 0,
      };
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const thermal = detectThermalPerformanceProfile(false);
    const stars = generateStars(Math.max(40, Math.round(96 * thermal.particleScale)));
    const graticule = geoGraticule10();

    let disposed = false;
    let width = Math.max(1, host.clientWidth || window.innerWidth);
    let height = Math.max(1, host.clientHeight || window.innerHeight);
    let dpr = Math.min(thermal.effectiveDpr, 1.75);
    let worldGeo: FeatureCollection<Geometry> | null = null;
    let landFade = 0;
    let eligibleIndices: number[] = [];
    let pulseState: HeatmapPulseSchedulerState = createHeatmapPulseState(performance.now());

    const handleResize = () => {
      width = Math.max(1, host.clientWidth || window.innerWidth);
      height = Math.max(1, host.clientHeight || window.innerHeight);
      dpr = Math.min(detectThermalPerformanceProfile(false).effectiveDpr, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    handleResize();

    const ro = new ResizeObserver(handleResize);
    ro.observe(host);

    void loadLandingWorldFeatures().then((geo) => {
      if (!disposed && geo) {
        worldGeo = geo;
        eligibleIndices = getEligibleHeatmapCountryIndices(geo);
      }
    });

    let scrollY = window.scrollY || 0;
    let scrollProgress = 0;
    const readScroll = () => {
      scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollProgress = Math.min(1, Math.max(0, scrollY / maxScroll));
    };
    readScroll();
    window.addEventListener('scroll', readScroll, { passive: true });

    // Gentle desktop pointer parallax (zero work on coarse touch devices)
    let pointerNormX = 0;
    let pointerNormY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    const isFinePointer =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;

    const onPointerMove = (e: PointerEvent) => {
      if (!isFinePointer || prefersReducedMotion) return;
      pointerNormX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerNormY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    if (isFinePointer && !prefersReducedMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    let idleLon = 0;
    let currentLon = -18 + scrollY * 0.085;
    let currentLat = -10 - scrollProgress * 14;
    let lastTime = performance.now();
    let lastDrawTime = 0;
    let rafId = 0;
    let isHidden = document.hidden;

    const renderFrame = (now: number) => {
      if (disposed) return;
      if (
        thermal.minFrameIntervalMs > 0 &&
        lastDrawTime > 0 &&
        now - lastDrawTime < thermal.minFrameIntervalMs
      ) {
        if (!disposed && !isHidden) {
          rafId = requestAnimationFrame(renderFrame);
        }
        return;
      }
      lastDrawTime = now;

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!prefersReducedMotion) {
        idleLon += dt * 2.6;
      }
      if (worldGeo && landFade < 1) {
        landFade = Math.min(1, landFade + dt * 2.8);
      }

      const damp = 1 - Math.exp(-(prefersReducedMotion ? 16 : 6.2) * dt);
      smoothPointerX += (pointerNormX - smoothPointerX) * damp * 0.65;
      smoothPointerY += (pointerNormY - smoothPointerY) * damp * 0.65;

      const targetLon = -18 + idleLon + scrollY * 0.085 + smoothPointerX * 5.5;
      const targetLat = -10 - scrollProgress * 14 - smoothPointerY * 3.8;
      currentLon += (targetLon - currentLon) * damp;
      currentLat += (targetLat - currentLat) * damp;

      const isDesktop = width >= 1024;
      const radius = Math.min(width, height) * (isDesktop ? 0.55 : 0.47);
      const cx =
        (isDesktop ? width * 0.69 - scrollProgress * 46 : width * 0.5) - smoothPointerX * 14;
      const cy = height * 0.52 - scrollProgress * 22 - smoothPointerY * 10;

      const currentTheme = themeRef.current;
      const isLight = currentTheme === 'light';
      const isSat = currentTheme === 'photoreal';

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle deep-space starfield in Dark & Satellite views (zero texture bytes)
      if (!isLight) {
        const starBase = isSat ? 0.92 : 0.45;
        for (const s of stars) {
          const twinkle = prefersReducedMotion
            ? 1
            : 0.72 + 0.28 * Math.sin(now * 0.0014 + s.phase);
          ctx.fillStyle = `rgba(226, 238, 255, ${(s.alpha * starBase * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Outer atmospheric Fresnel glow halo
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.86, cx, cy, radius * 1.24);
      if (isLight) {
        halo.addColorStop(0, 'rgba(14, 165, 233, 0.22)');
        halo.addColorStop(0.45, 'rgba(56, 189, 248, 0.09)');
        halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      } else if (isSat) {
        halo.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
        halo.addColorStop(0.42, 'rgba(14, 165, 233, 0.16)');
        halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
      } else {
        halo.addColorStop(0, 'rgba(34, 211, 238, 0.30)');
        halo.addColorStop(0.48, 'rgba(14, 165, 233, 0.11)');
        halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Back half of inclined orbital rings (drawn behind sphere for crisp 3D depth)
      if (!isSat) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.24 + scrollProgress * 0.14);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 1.18, radius * 0.34, 0, Math.PI, Math.PI * 2);
        ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.16)' : 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // Sphere ocean base with sunlit specular highlight & terminator shading
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.34,
        cy - radius * 0.3,
        radius * 0.08,
        cx,
        cy,
        radius
      );
      if (isLight) {
        sphereGrad.addColorStop(0, '#e3f2fd');
        sphereGrad.addColorStop(0.55, '#b6d8f2');
        sphereGrad.addColorStop(1, '#7eaad4');
      } else if (isSat) {
        sphereGrad.addColorStop(0, '#237bc8');
        sphereGrad.addColorStop(0.52, '#114d8c');
        sphereGrad.addColorStop(1, '#061d3e');
      } else {
        sphereGrad.addColorStop(0, '#163968');
        sphereGrad.addColorStop(0.58, '#0a1d3a');
        sphereGrad.addColorStop(1, '#040b18');
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();

      // Clip interior of Earth sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      const projection = geoOrthographic()
        .scale(radius)
        .translate([cx, cy])
        .rotate([currentLon, currentLat, 5])
        .clipAngle(90);
      const path = geoPath(projection, ctx);

      // Cartographic graticule lines in Dark & Light modes
      if (!isSat) {
        ctx.beginPath();
        path(graticule);
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.075)' : 'rgba(125, 211, 252, 0.11)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      // Continents & countries (smooth fade-in once the tiny 110m geometry arrives)
      if (worldGeo && landFade > 0.01) {
        ctx.save();
        ctx.globalAlpha = landFade;
        ctx.beginPath();
        path(worldGeo);
        if (isLight) {
          ctx.fillStyle = '#f8fbff';
          ctx.fill();
          ctx.strokeStyle = 'rgba(14, 116, 144, 0.48)';
          ctx.lineWidth = 0.95;
          ctx.stroke();
        } else if (isSat) {
          const satLand = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
          satLand.addColorStop(0, '#e2ebf2');
          satLand.addColorStop(0.18, '#557d57');
          satLand.addColorStop(0.42, '#c5a872');
          satLand.addColorStop(0.58, '#2d6e44');
          satLand.addColorStop(0.82, '#7d8e5f');
          satLand.addColorStop(1, '#e6eef5');
          ctx.fillStyle = satLand;
          ctx.fill();
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
          ctx.lineWidth = 0.65;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#183b68';
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }

        // Subtle atmospheric cloud wisps in Satellite mode (procedural, zero texture download)
        if (isSat) {
          ctx.save();
          ctx.globalAlpha = landFade * 0.22;
          const cloudOffset = ((now * 0.004) % (radius * 2)) - radius;
          for (let band = -2; band <= 2; band++) {
            const by = cy + band * radius * 0.34;
            const grad = ctx.createLinearGradient(
              cx - radius + cloudOffset * 0.35,
              by,
              cx + radius + cloudOffset * 0.35,
              by + 20
            );
            grad.addColorStop(0, 'rgba(255,255,255,0)');
            grad.addColorStop(0.35, 'rgba(241,248,255,0.55)');
            grad.addColorStop(0.65, 'rgba(255,255,255,0.22)');
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.strokeStyle = grad;
            ctx.lineWidth = radius * 0.075;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(cx, by + radius * 0.6, radius * 0.92, -Math.PI * 0.68, -Math.PI * 0.32);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Signature live orange/amber country heatmap pulses
        if (!prefersReducedMotion && eligibleIndices.length > 0) {
          const stepped = stepHeatmapPulses(
            pulseState,
            now,
            eligibleIndices,
            Math.random,
            LANDING_HEATMAP_CONFIG
          );
          pulseState = stepped.state;

          for (const pulse of pulseState.pulses) {
            const alpha = computeHeatmapPulseAlpha(pulse, now);
            if (alpha <= 0.01) continue;
            const feat = worldGeo.features[pulse.countryIndex];
            if (!feat) continue;
            const colors = getHeatmapPulseColors(pulse.variant, alpha, isLight, isSat);
            ctx.beginPath();
            path(feat);
            ctx.fillStyle = colors.fill;
            ctx.fill();
            ctx.strokeStyle = colors.outerBorder;
            ctx.lineWidth = isSat ? 4.2 : 3.8;
            ctx.lineJoin = 'round';
            ctx.stroke();
            ctx.strokeStyle = colors.innerBorder;
            ctx.lineWidth = isSat ? 1.8 : 1.5;
            ctx.stroke();
          }
        }

        ctx.restore();
      }

      // Directional sunlight highlight + crisp limb terminator shading
      const rimShade = ctx.createRadialGradient(
        cx - radius * 0.3,
        cy - radius * 0.28,
        radius * 0.42,
        cx,
        cy,
        radius
      );
      rimShade.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
      rimShade.addColorStop(0.7, 'rgba(2, 6, 23, 0.06)');
      rimShade.addColorStop(1, isLight ? 'rgba(14, 116, 144, 0.24)' : 'rgba(2, 6, 23, 0.62)');
      ctx.fillStyle = rimShade;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      // Subtle inner atmospheric crescent rim on sunlit edge
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 0.75, 0, Math.PI * 2);
      ctx.strokeStyle = isLight
        ? 'rgba(14, 165, 233, 0.34)'
        : isSat
          ? 'rgba(125, 211, 252, 0.46)'
          : 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.restore(); // end sphere clip

      // Front half of orbital ring (drawn over sphere for tactile 3D depth)
      if (!isSat) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.24 + scrollProgress * 0.14);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 1.18, radius * 0.34, 0, 0, Math.PI);
        ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.26)' : 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 1.15;
        ctx.stroke();

        // Second fine counter-tilted meridian ring
        ctx.rotate(0.56 - scrollProgress * 0.1);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 1.26, radius * 0.28, 0, 0, Math.PI * 2);
        ctx.strokeStyle = isLight ? 'rgba(14, 165, 233, 0.13)' : 'rgba(125, 211, 252, 0.13)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      window.__LEFATSHE_LANDING_GLOBE__ = {
        mode: 'canvas2d-3d',
        rotationY: Number(((currentLon * Math.PI) / 180).toFixed(4)),
        rotationX: Number(((currentLat * Math.PI) / 180).toFixed(4)),
        scrollY: Math.round(scrollY),
        activeHeatmapPulses: pulseState.pulses.length,
        activeCountryIndices: pulseState.pulses.map((p) => p.countryIndex),
      };

      if (!disposed && !isHidden) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibility = () => {
      isHidden = document.hidden;
      if (!isHidden && !disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    renderFrame(performance.now());
    setGlobeReady(true);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('scroll', readScroll);
      if (isFinePointer && !prefersReducedMotion) {
        window.removeEventListener('pointermove', onPointerMove);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      if (canvas.parentNode === host) {
        host.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="landing-globe-backdrop"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-500 ${
        light ? 'bg-[#E6EFF8]' : theme === 'photoreal' ? 'bg-[#030712]' : 'bg-[#060B16]'
      }`}
    >
      {/* Zero-byte CSS ambient atmospheric depth */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          light
            ? 'bg-[radial-gradient(ellipse_75%_65%_at_70%_48%,rgba(56,189,248,0.22),transparent_72%)]'
            : theme === 'photoreal'
              ? 'bg-[radial-gradient(ellipse_72%_62%_at_70%_48%,rgba(14,165,233,0.18),transparent_72%)]'
              : 'bg-[radial-gradient(ellipse_75%_65%_at_70%_48%,rgba(34,211,238,0.14),transparent_72%)]'
        }`}
      />

      {/* Lightweight 60fps 3D Orthographic Globe Canvas */}
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 transition-opacity duration-500 ${
          globeReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Measured editorial readability scrim */}
      <span
        className={`absolute inset-0 ${
          light
            ? 'bg-gradient-to-r from-[#EEF4FB]/88 via-[#EEF4FB]/46 to-transparent max-lg:from-[#EEF4FB]/82 max-lg:via-[#EEF4FB]/58 max-lg:to-[#EEF4FB]/32'
            : theme === 'photoreal'
              ? 'bg-gradient-to-r from-[#030712]/84 via-[#030712]/36 to-transparent max-lg:from-[#030712]/78 max-lg:via-[#030712]/48 max-lg:to-[#030712]/22'
              : 'bg-gradient-to-r from-[#060B16]/90 via-[#060B16]/54 to-transparent max-lg:from-[#060B16]/82 max-lg:via-[#060B16]/62 max-lg:to-[#060B16]/44'
        }`}
      />
      <span
        className={`absolute inset-0 bg-gradient-to-b ${
          light
            ? 'from-[#EEF4FB]/70 via-transparent to-[#EEF4FB]/90'
            : theme === 'photoreal'
              ? 'from-[#030712]/45 via-transparent to-[#030712]/70'
              : 'from-[#060B16]/72 via-transparent to-[#060B16]/92'
        }`}
      />
    </div>
  );
}
