import { useEffect, useRef, useState } from 'react';
import { geoArea, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { feature as topoFeature, mesh as topoMesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry, MultiLineString } from 'geojson';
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
import {
  createPhotorealLandingGlobeRenderer,
  type PhotorealLandingGlobeRenderer,
} from './photorealGlobeRenderer';

const LANDING_HEATMAP_CONFIG: HeatmapPulseConfig = {
  minDurationMs: 560,
  maxDurationMs: 1120,
  minSpawnIntervalMs: 220,
  maxSpawnIntervalMs: 480,
  maxConcurrent: 6,
};

function wrapAngleDeltaDeg(target: number, current: number): number {
  let diff = ((target - current + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  tint: string;
}

interface CloudPatch {
  lon: number;
  lat: number;
  rx: number;
  ry: number;
  angle: number;
  opacity: number;
}

interface LandingWorldLayers {
  countries: FeatureCollection<Geometry>;
  coastlines: MultiLineString;
  borders: MultiLineString;
  eligibleIndices: number[];
  resolution: '110m' | '50m';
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
  const tints = ['226, 238, 255', '186, 230, 253', '254, 243, 199', '241, 245, 249'];
  let seed = 9137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const bright = rand() > 0.88;
    stars.push({
      x: rand(),
      y: rand(),
      r: bright ? 1.05 + rand() * 0.75 : 0.45 + rand() * 0.75,
      alpha: bright ? 0.55 + rand() * 0.35 : 0.16 + rand() * 0.42,
      phase: rand() * Math.PI * 2,
      tint: tints[Math.floor(rand() * tints.length)] ?? tints[0],
    });
  }
  return stars;
}

const SATELLITE_CLOUD_PATCHES: readonly CloudPatch[] = [
  { lon: -24, lat: 24, rx: 0.24, ry: 0.11, angle: -0.25, opacity: 0.22 },
  { lon: 18, lat: 46, rx: 0.28, ry: 0.13, angle: 0.18, opacity: 0.2 },
  { lon: 52, lat: -14, rx: 0.22, ry: 0.12, angle: -0.15, opacity: 0.18 },
  { lon: -58, lat: -28, rx: 0.26, ry: 0.11, angle: 0.22, opacity: 0.2 },
  { lon: 108, lat: 16, rx: 0.25, ry: 0.12, angle: -0.2, opacity: 0.19 },
  { lon: 146, lat: -36, rx: 0.27, ry: 0.12, angle: 0.14, opacity: 0.21 },
  { lon: -102, lat: 38, rx: 0.24, ry: 0.11, angle: -0.18, opacity: 0.19 },
  { lon: -6, lat: -44, rx: 0.3, ry: 0.13, angle: 0.1, opacity: 0.22 },
];

let cachedLiteLayersPromise: Promise<LandingWorldLayers | null> | null = null;
let cachedHiResLayersPromise: Promise<LandingWorldLayers | null> | null = null;

function buildWorldLayers(
  topo: Topology<{ countries: GeometryCollection }>,
  resolution: '110m' | '50m'
): LandingWorldLayers | null {
  if (!topo?.objects?.countries) return null;
  const geo = topoFeature(topo, topo.objects.countries);
  if (geo.type !== 'FeatureCollection') return null;
  const countries = geo as FeatureCollection<Geometry>;
  const coastlines = topoMesh(topo, topo.objects.countries, (a, b) => a === b);
  const borders = topoMesh(topo, topo.objects.countries, (a, b) => a !== b);
  return {
    countries,
    coastlines,
    borders,
    eligibleIndices: getEligibleHeatmapCountryIndices(countries),
    resolution,
  };
}

async function fetchWorldLayers(
  endpoint: string,
  resolution: '110m' | '50m'
): Promise<LandingWorldLayers | null> {
  try {
    const res = await fetch(endpoint);
    if (!res.ok) return null;
    const topo = (await res.json()) as Topology<{ countries: GeometryCollection }>;
    return buildWorldLayers(topo, resolution);
  } catch {
    return null;
  }
}

/**
 * Loads lightweight 110m geometry immediately for instant landing paint, then upgrades
 * to crisp 50m coastlines when the visitor is not on a metered / slow connection.
 */
function loadLiteWorldLayers(): Promise<LandingWorldLayers | null> {
  if (!cachedLiteLayersPromise) {
    cachedLiteLayersPromise = (async () => {
      const lite = await fetchWorldLayers('/api/world-atlas-lite', '110m');
      if (lite) return lite;
      return fetchWorldLayers('/api/world-atlas', '50m');
    })();
  }
  return cachedLiteLayersPromise;
}

function loadHiResWorldLayers(): Promise<LandingWorldLayers | null> {
  if (!cachedHiResLayersPromise) {
    cachedHiResLayersPromise = fetchWorldLayers('/api/world-atlas', '50m');
  }
  return cachedHiResLayersPromise;
}

/**
 * High-fidelity, zero-Three.js scroll-coupled 3D orthographic Earth backdrop for the Landing Page.
 * Reacts smoothly to page scrolling and country-search preview focus with crisp coastlines,
 * directional sunlit relief, Rayleigh atmospheric scattering, and live heatmap pulses across
 * Light, Dark, and Satellite themes.
 */
export function LandingAtlasBackdrop({
  theme,
  focusLonLat = null,
}: {
  theme: VisualTheme;
  focusLonLat?: [number, number] | null;
}) {
  const light = theme === 'light';
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<VisualTheme>(theme);
  themeRef.current = theme;
  const focusLonLatRef = useRef<[number, number] | null>(focusLonLat);
  focusLonLatRef.current = focusLonLat;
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
    const stars = generateStars(Math.max(48, Math.round(120 * thermal.particleScale)));
    const graticule = geoGraticule10();

    let disposed = false;
    let width = Math.max(1, host.clientWidth || window.innerWidth);
    let height = Math.max(1, host.clientHeight || window.innerHeight);
    let dpr = Math.min(thermal.effectiveDpr, 2);
    let worldLayers: LandingWorldLayers | null = null;
    let landFade = 0;
    let pulseState: HeatmapPulseSchedulerState = createHeatmapPulseState(performance.now());

    const handleResize = () => {
      width = Math.max(1, host.clientWidth || window.innerWidth);
      height = Math.max(1, host.clientHeight || window.innerHeight);
      dpr = Math.min(detectThermalPerformanceProfile(false).effectiveDpr, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    handleResize();

    const ro = new ResizeObserver(handleResize);
    ro.observe(host);

    const conn = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    const allowHiResUpgrade =
      !conn?.saveData && conn?.effectiveType !== 'slow-2g' && conn?.effectiveType !== '2g';

    void loadLiteWorldLayers().then((layers) => {
      if (disposed || !layers) return;
      if (!worldLayers) {
        worldLayers = layers;
      }
      if (allowHiResUpgrade && layers.resolution === '110m') {
        void loadHiResWorldLayers().then((hiRes) => {
          if (!disposed && hiRes) {
            worldLayers = hiRes;
            pulseState = createHeatmapPulseState(performance.now());
          }
        });
      }
    });

    let scrollY = window.scrollY || 0;
    let cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    let scrollProgress = Math.min(1, Math.max(0, scrollY / cachedMaxScroll));
    const readScroll = () => {
      scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      scrollProgress = Math.min(1, Math.max(0, scrollY / cachedMaxScroll));
    };
    const refreshScrollBounds = () => {
      cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      readScroll();
    };
    readScroll();
    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', refreshScrollBounds, { passive: true });

    let idleLon = 0;
    let currentLon = -18 + scrollY * 0.095;
    let currentLat = -10 - scrollProgress * 16;
    let lastTime = performance.now();
    let lastDrawTime = 0;
    let rafId = 0;
    let isHidden = document.hidden;

    // Lazily created WebGL2 photorealistic NASA Blue Marble renderer for Satellite view (zero overhead in Dark/Light modes)
    let photorealRenderer: PhotorealLandingGlobeRenderer | null = null;
    let photorealInitAttempted = false;
    const ensurePhotorealRenderer = () => {
      if (!photorealInitAttempted) {
        photorealInitAttempted = true;
        photorealRenderer = createPhotorealLandingGlobeRenderer();
      }
      return photorealRenderer;
    };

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

      const activeFocus = focusLonLatRef.current;
      if (!prefersReducedMotion && !activeFocus) {
        idleLon += dt * 2.4;
      }
      if (worldLayers && landFade < 1) {
        landFade = Math.min(1, landFade + dt * 3.2);
      }

      const damp = 1 - Math.exp(-(prefersReducedMotion ? 16 : activeFocus ? 7.4 : 6.2) * dt);

      if (activeFocus) {
        const focusTargetLon = -activeFocus[0];
        const focusTargetLat = Math.max(-56, Math.min(56, -activeFocus[1]));
        currentLon += wrapAngleDeltaDeg(focusTargetLon, currentLon) * damp;
        currentLat += (focusTargetLat - currentLat) * damp;
        // Keep idleLon aligned so releasing focus resumes scroll-coupled drift with zero snap-back
        idleLon = currentLon - (-18 + scrollY * 0.095);
      } else {
        const targetLon = -18 + idleLon + scrollY * 0.095;
        const targetLat = Math.max(-56, Math.min(56, -10 - scrollProgress * 16));
        currentLon += (targetLon - currentLon) * damp;
        currentLat += (targetLat - currentLat) * damp;
      }

      const isDesktop = width >= 1024;
      const radius = Math.min(width, height) * (isDesktop ? 0.56 : 0.47);
      const cx = isDesktop ? width * 0.7 - scrollProgress * 54 : width * 0.5;
      const cy = height * 0.52 - scrollProgress * 26;

      const currentTheme = themeRef.current;
      const isLight = currentTheme === 'light';
      const isSat = currentTheme === 'photoreal';

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Multi-temperature deep-space starfield in Dark & Satellite views
      if (!isLight) {
        const starBase = isSat ? 0.94 : 0.52;
        for (const s of stars) {
          const twinkle = prefersReducedMotion
            ? 1
            : 0.74 + 0.26 * Math.sin(now * 0.0013 + s.phase);
          ctx.fillStyle = `rgba(${s.tint}, ${(s.alpha * starBase * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Realistic WebGL2 NASA Blue Marble Earth in Satellite mode (matches in-app ThreeEarthCanvas Satellite view)
      let photorealRendered = false;
      if (isSat) {
        const satRenderer = ensurePhotorealRenderer();
        if (satRenderer) {
          const cloudShift = prefersReducedMotion ? 0.08 : (now * 0.0000034) % 1;
          const out = satRenderer.render({
            radiusCssPx: radius,
            dpr,
            rotationDeg: [currentLon, currentLat, 5],
            cloudShift,
            nowMs: now,
          });
          if (out) {
            const halfSpan = radius * out.spanFactor;
            ctx.drawImage(out.canvas, cx - halfSpan, cy - halfSpan, halfSpan * 2, halfSpan * 2);
            photorealRendered = true;
          }
        }
      }

      if (!photorealRendered) {
        // Outer atmospheric Rayleigh scattering halo (stronger on the sunlit upper-left horizon)
        const halo = ctx.createRadialGradient(
          cx - radius * 0.14,
          cy - radius * 0.14,
          radius * 0.84,
          cx,
          cy,
          radius * 1.28
        );
        if (isLight) {
          halo.addColorStop(0, 'rgba(14, 165, 233, 0.24)');
          halo.addColorStop(0.45, 'rgba(56, 189, 248, 0.10)');
          halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else if (isSat) {
          halo.addColorStop(0, 'rgba(56, 189, 248, 0.48)');
          halo.addColorStop(0.38, 'rgba(14, 165, 233, 0.20)');
          halo.addColorStop(0.7, 'rgba(30, 64, 175, 0.06)');
          halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
        } else {
          halo.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
          halo.addColorStop(0.44, 'rgba(14, 165, 233, 0.13)');
          halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
        }
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.28, 0, Math.PI * 2);
        ctx.fill();

        // Sphere ocean base with realistic sunlit key, subsurface depth & terminator drop-off
        const sphereGrad = ctx.createRadialGradient(
          cx - radius * 0.36,
          cy - radius * 0.32,
          radius * 0.06,
          cx + radius * 0.08,
          cy + radius * 0.08,
          radius * 1.06
        );
        if (isLight) {
          sphereGrad.addColorStop(0, '#eef7ff');
          sphereGrad.addColorStop(0.36, '#cbe5f9');
          sphereGrad.addColorStop(0.72, '#99c4e6');
          sphereGrad.addColorStop(1, '#6f9ec9');
        } else if (isSat) {
          sphereGrad.addColorStop(0, '#2a8ad4');
          sphereGrad.addColorStop(0.34, '#155fa6');
          sphereGrad.addColorStop(0.7, '#093468');
          sphereGrad.addColorStop(1, '#041229');
        } else {
          sphereGrad.addColorStop(0, '#1a4276');
          sphereGrad.addColorStop(0.4, '#0f284e');
          sphereGrad.addColorStop(0.76, '#07152c');
          sphereGrad.addColorStop(1, '#030814');
        }

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = sphereGrad;
        ctx.fill();
      }

      // Clip interior of Earth sphere for vector borders, heatmap pulses & search locator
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

      // Ultra-fine geographic graticule strictly inside the sphere in Dark & Light modes
      if (!isSat) {
        ctx.beginPath();
        path(graticule);
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(125, 211, 252, 0.085)';
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }

      // Continents, coastal shelves & crisp international borders
      if (worldLayers && landFade > 0.01) {
        ctx.save();
        ctx.globalAlpha = landFade;

        if (!photorealRendered) {
          // Soft coastal bathymetric glow behind coastlines
          ctx.beginPath();
          path(worldLayers.coastlines);
          ctx.strokeStyle = isLight
            ? 'rgba(14, 165, 233, 0.16)'
            : isSat
              ? 'rgba(56, 189, 248, 0.24)'
              : 'rgba(34, 211, 238, 0.16)';
          ctx.lineWidth = isSat ? 3.2 : 2.6;
          ctx.lineJoin = 'round';
          ctx.stroke();

          // Sunlit continental elevation fill
          ctx.beginPath();
          path(worldLayers.countries);
          if (isLight) {
            const lightLand = ctx.createRadialGradient(
              cx - radius * 0.32,
              cy - radius * 0.3,
              radius * 0.05,
              cx,
              cy,
              radius * 1.15
            );
            lightLand.addColorStop(0, '#ffffff');
            lightLand.addColorStop(0.65, '#f2f7fc');
            lightLand.addColorStop(1, '#dce9f5');
            ctx.fillStyle = lightLand;
            ctx.fill();
          } else if (isSat) {
            const satLand = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
            satLand.addColorStop(0, '#e8f0f6');
            satLand.addColorStop(0.16, '#4f7a52');
            satLand.addColorStop(0.38, '#bfa16b');
            satLand.addColorStop(0.54, '#2a6b41');
            satLand.addColorStop(0.78, '#718556');
            satLand.addColorStop(1, '#e8f0f6');
            ctx.fillStyle = satLand;
            ctx.fill();
          } else {
            const darkLand = ctx.createRadialGradient(
              cx - radius * 0.32,
              cy - radius * 0.3,
              radius * 0.08,
              cx + radius * 0.12,
              cy + radius * 0.12,
              radius * 1.12
            );
            darkLand.addColorStop(0, '#224f84');
            darkLand.addColorStop(0.52, '#163864');
            darkLand.addColorStop(1, '#0c203e');
            ctx.fillStyle = darkLand;
            ctx.fill();
          }
        }

        // Delicate interior country borders (hairline overlay on realistic Satellite Blue Marble)
        ctx.beginPath();
        path(worldLayers.borders);
        ctx.strokeStyle = isLight
          ? 'rgba(14, 116, 144, 0.24)'
          : photorealRendered
            ? 'rgba(224, 242, 254, 0.15)'
            : isSat
              ? 'rgba(224, 242, 254, 0.16)'
              : 'rgba(125, 211, 252, 0.20)';
        ctx.lineWidth = photorealRendered ? 0.5 : 0.6;
        ctx.stroke();

        // Razor-sharp exterior shorelines in vector modes (and ultra-faint cartographic outline on Blue Marble)
        if (!photorealRendered) {
          ctx.beginPath();
          path(worldLayers.coastlines);
          ctx.strokeStyle = isLight
            ? 'rgba(14, 116, 144, 0.54)'
            : isSat
              ? 'rgba(186, 230, 253, 0.34)'
              : 'rgba(56, 189, 248, 0.52)';
          ctx.lineWidth = isSat ? 0.75 : 0.95;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }

        // Soft diffused orbital cloud patches only in Canvas2D Satellite fallback (WebGL2 renders volumetric drifting clouds natively)
        if (isSat && !photorealRendered) {
          const cloudDrift = prefersReducedMotion ? 0 : (now * 0.0012) % 360;
          ctx.save();
          for (const patch of SATELLITE_CLOUD_PATCHES) {
            const pt = projection([((patch.lon + cloudDrift + 540) % 360) - 180, patch.lat]);
            if (!pt) continue;
            ctx.save();
            ctx.translate(pt[0], pt[1]);
            ctx.rotate(patch.angle);
            ctx.scale(1, patch.ry / patch.rx);
            const rPatch = radius * patch.rx;
            const cGrad = ctx.createRadialGradient(0, 0, rPatch * 0.08, 0, 0, rPatch);
            cGrad.addColorStop(0, `rgba(248, 252, 255, ${(patch.opacity * landFade).toFixed(3)})`);
            cGrad.addColorStop(
              0.5,
              `rgba(240, 248, 255, ${(patch.opacity * 0.45 * landFade).toFixed(3)})`
            );
            cGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = cGrad;
            ctx.beginPath();
            ctx.arc(0, 0, rPatch, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }

        // Signature live orange/amber country heatmap pulses
        if (!prefersReducedMotion && worldLayers.eligibleIndices.length > 0) {
          const stepped = stepHeatmapPulses(
            pulseState,
            now,
            worldLayers.eligibleIndices,
            Math.random,
            LANDING_HEATMAP_CONFIG
          );
          pulseState = stepped.state;

          for (const pulse of pulseState.pulses) {
            const alpha = computeHeatmapPulseAlpha(pulse, now);
            if (alpha <= 0.01) continue;
            const feat = worldLayers.countries.features[pulse.countryIndex];
            if (!feat) continue;
            const colors = getHeatmapPulseColors(pulse.variant, alpha, isLight, isSat);
            ctx.beginPath();
            path(feat);
            ctx.fillStyle = colors.fill;
            ctx.fill();
            ctx.strokeStyle = colors.outerBorder;
            ctx.lineWidth = isSat ? 4.0 : 3.6;
            ctx.lineJoin = 'round';
            ctx.stroke();
            ctx.strokeStyle = colors.innerBorder;
            ctx.lineWidth = isSat ? 1.7 : 1.4;
            ctx.stroke();
          }
        }

        // Interactive country-preview locator beacon when user hovers or matches a country in hero search
        if (activeFocus) {
          const focusPt = projection(activeFocus);
          if (focusPt) {
            const pulseCycle = prefersReducedMotion ? 0.5 : (now * 0.0014) % 1;
            const ringR = 5 + pulseCycle * 18;
            const ringAlpha = (1 - pulseCycle) * 0.78;
            ctx.strokeStyle = isLight
              ? `rgba(2, 132, 199, ${ringAlpha.toFixed(3)})`
              : `rgba(56, 189, 248, ${ringAlpha.toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(focusPt[0], focusPt[1], ringR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = isLight ? '#0284c7' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(focusPt[0], focusPt[1], 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = isLight ? '#ffffff' : '#e0f2fe';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }

        ctx.restore();
      }

      if (!photorealRendered) {
        // Directional sunlight highlight + deep limb terminator shading
        const rimShade = ctx.createRadialGradient(
          cx - radius * 0.34,
          cy - radius * 0.3,
          radius * 0.36,
          cx,
          cy,
          radius
        );
        rimShade.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
        rimShade.addColorStop(0.65, 'rgba(2, 6, 23, 0.06)');
        rimShade.addColorStop(1, isLight ? 'rgba(14, 116, 144, 0.26)' : 'rgba(2, 6, 23, 0.68)');
        ctx.fillStyle = rimShade;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

        // Subtle upper-left sunlit specular sheen harmonizing with the in-app 3D globe
        ctx.save();
        ctx.translate(cx - radius * 0.31, cy - radius * 0.26);
        ctx.rotate(-0.56);
        ctx.scale(1, 0.78);
        const specGlint = ctx.createRadialGradient(0, 0, radius * 0.01, 0, 0, radius * 0.3);
        specGlint.addColorStop(0, isLight ? 'rgba(255, 255, 255, 0.36)' : 'rgba(224, 242, 254, 0.18)');
        specGlint.addColorStop(
          0.52,
          isLight ? 'rgba(224, 242, 254, 0.12)' : 'rgba(125, 211, 252, 0.06)'
        );
        specGlint.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = specGlint;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Sunlit atmospheric limb crescent along the horizon edge
        const limbGrad = ctx.createLinearGradient(
          cx - radius,
          cy - radius,
          cx + radius * 0.85,
          cy + radius * 0.85
        );
        if (isLight) {
          limbGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
          limbGrad.addColorStop(0.45, 'rgba(14, 165, 233, 0.36)');
          limbGrad.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
        } else if (isSat) {
          limbGrad.addColorStop(0, 'rgba(186, 230, 253, 0.78)');
          limbGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.38)');
          limbGrad.addColorStop(1, 'rgba(2, 6, 23, 0.2)');
        } else {
          limbGrad.addColorStop(0, 'rgba(165, 243, 252, 0.62)');
          limbGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.28)');
          limbGrad.addColorStop(1, 'rgba(2, 6, 23, 0.18)');
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 0.85, 0, Math.PI * 2);
        ctx.strokeStyle = limbGrad;
        ctx.lineWidth = 1.85;
        ctx.stroke();
      }

      ctx.restore(); // end sphere clip
      ctx.restore();

      window.__LEFATSHE_LANDING_GLOBE__ = {
        mode: photorealRendered ? 'webgl3d' : 'canvas2d-3d',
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
      window.removeEventListener('resize', refreshScrollBounds);
      document.removeEventListener('visibilitychange', handleVisibility);
      photorealRenderer?.dispose();
      photorealRenderer = null;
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
      {/* Subtle ambient atmospheric horizon depth */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          light
            ? 'bg-[radial-gradient(ellipse_75%_65%_at_70%_48%,rgba(56,189,248,0.22),transparent_72%)]'
            : theme === 'photoreal'
              ? 'bg-[radial-gradient(ellipse_72%_62%_at_70%_48%,rgba(14,165,233,0.18),transparent_72%)]'
              : 'bg-[radial-gradient(ellipse_75%_65%_at_70%_48%,rgba(34,211,238,0.14),transparent_72%)]'
        }`}
      />

      {/* High-Fidelity Scroll-Driven 3D Orthographic Globe Canvas */}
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
            ? 'bg-gradient-to-r from-[#EEF4FB]/88 via-[#EEF4FB]/44 to-transparent max-lg:from-[#EEF4FB]/82 max-lg:via-[#EEF4FB]/56 max-lg:to-[#EEF4FB]/30'
            : theme === 'photoreal'
              ? 'bg-gradient-to-r from-[#030712]/84 via-[#030712]/34 to-transparent max-lg:from-[#030712]/78 max-lg:via-[#030712]/46 max-lg:to-[#030712]/20'
              : 'bg-gradient-to-r from-[#060B16]/90 via-[#060B16]/50 to-transparent max-lg:from-[#060B16]/82 max-lg:via-[#060B16]/60 max-lg:to-[#060B16]/40'
        }`}
      />
      <span
        className={`absolute inset-0 bg-gradient-to-b ${
          light
            ? 'from-[#EEF4FB]/68 via-transparent to-[#EEF4FB]/88'
            : theme === 'photoreal'
              ? 'from-[#030712]/42 via-transparent to-[#030712]/68'
              : 'from-[#060B16]/70 via-transparent to-[#060B16]/90'
        }`}
      />
    </div>
  );
}
