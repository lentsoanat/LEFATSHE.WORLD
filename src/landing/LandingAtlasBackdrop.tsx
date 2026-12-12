import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { geoArea, geoEquirectangular, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { feature as topoFeature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import type { VisualTheme } from '../types/atlas';
import { acquireWebGL2Context, detectWebGLCapability } from '../utils/webglSupport';
import { detectThermalPerformanceProfile, scaleSegments } from '../utils/devicePerformance';
import {
  computeHeatmapPulseAlpha,
  createHeatmapPulseState,
  getHeatmapPulseColors,
  stepHeatmapPulses,
  type HeatmapPulseConfig,
  type HeatmapPulseSchedulerState,
} from '../utils/globeHeatmapPulse';

const POSTER: Record<VisualTheme, string> = {
  dark: 'dark',
  light: 'light',
  photoreal: 'satellite',
};

const BLUE_MARBLE_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg';
const EARTH_TOPOLOGY_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png';
const EARTH_WATER_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png';

const GLOBE_RADIUS = 2.32;
const BASE_LON_ROTATION = -1.72; // Frames Africa, Europe & Atlantic nicely on arrival

const LANDING_HEATMAP_CONFIG: HeatmapPulseConfig = {
  minDurationMs: 500,
  maxDurationMs: 1000,
  minSpawnIntervalMs: 180,
  maxSpawnIntervalMs: 420,
  maxConcurrent: 7,
};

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
    if (geoArea(feat) < 0.00035) return; // Skip sub-pixel slivers so every flash is clearly visible
    indices.push(idx);
  });
  return indices;
}

function buildEquirectangularCountryPaths(
  geo: FeatureCollection<Geometry>,
  width: number,
  height: number,
  eligibleIndices: readonly number[]
): Map<number, Path2D> {
  const projection = geoEquirectangular()
    .scale(width / (2 * Math.PI))
    .translate([width / 2, height / 2]);
  const pathGen = geoPath(projection);
  const map = new Map<number, Path2D>();
  for (const idx of eligibleIndices) {
    const feat = geo.features[idx];
    if (!feat) continue;
    const svgD = pathGen(feat);
    if (svgD) {
      map.set(idx, new Path2D(svgD));
    }
  }
  return map;
}

let cachedWorldFeaturesPromise: Promise<FeatureCollection<Geometry> | null> | null = null;

function loadWorldLandFeatures(): Promise<FeatureCollection<Geometry> | null> {
  if (!cachedWorldFeaturesPromise) {
    cachedWorldFeaturesPromise = fetch('/api/world-atlas')
      .then(async (res) => {
        if (!res.ok) return null;
        const topo = (await res.json()) as Topology<{ countries: GeometryCollection }>;
        if (!topo?.objects?.countries) return null;
        const geo = topoFeature(topo, topo.objects.countries);
        return geo.type === 'FeatureCollection' ? (geo as FeatureCollection<Geometry>) : null;
      })
      .catch(() => null);
  }
  return cachedWorldFeaturesPromise;
}

function paintEarthCanvas(
  canvas: HTMLCanvasElement,
  theme: VisualTheme,
  worldGeo: FeatureCollection<Geometry> | null
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isLight = theme === 'light';
  const isSatellite = theme === 'photoreal';

  // Ocean base gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (isLight) {
    oceanGrad.addColorStop(0, '#9ec4e6');
    oceanGrad.addColorStop(0.5, '#bfdcf4');
    oceanGrad.addColorStop(1, '#98bfe2');
  } else if (isSatellite) {
    oceanGrad.addColorStop(0, '#0a3363');
    oceanGrad.addColorStop(0.28, '#0f4c8a');
    oceanGrad.addColorStop(0.5, '#125da6');
    oceanGrad.addColorStop(0.74, '#0d4680');
    oceanGrad.addColorStop(1, '#082a52');
  } else {
    oceanGrad.addColorStop(0, '#061122');
    oceanGrad.addColorStop(0.5, '#0b1e39');
    oceanGrad.addColorStop(1, '#061020');
  }
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cartographic graticule lines (omitted in Satellite mode for natural orbital look)
  if (!isSatellite) {
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(125, 211, 252, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lon = -150; lon <= 180; lon += 30) {
      const x = ((lon + 180) / 360) * w;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = ((90 - lat) / 180) * h;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  if (!worldGeo) return;

  const projection = geoEquirectangular()
    .scale(w / (2 * Math.PI))
    .translate([w / 2, h / 2]);
  const path = geoPath(projection, ctx);

  // Landmass fills
  ctx.beginPath();
  path(worldGeo);
  if (isLight) {
    ctx.fillStyle = '#f8fbff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.58)';
    ctx.lineWidth = 1.45;
    ctx.stroke();
  } else if (isSatellite) {
    // Natural latitude-banded biome palette while Blue Marble imagery loads or offline
    const landGrad = ctx.createLinearGradient(0, 0, 0, h);
    landGrad.addColorStop(0, '#e2e8f0');
    landGrad.addColorStop(0.14, '#5a7a56');
    landGrad.addColorStop(0.32, '#9a8c5c');
    landGrad.addColorStop(0.44, '#c2a673');
    landGrad.addColorStop(0.54, '#2d6a3e');
    landGrad.addColorStop(0.7, '#6f8752');
    landGrad.addColorStop(0.86, '#9ca38f');
    landGrad.addColorStop(1, '#e5eef6');
    ctx.fillStyle = landGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  } else {
    ctx.fillStyle = '#143055';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }
}

function buildWaterRoughnessTexture(img: HTMLImageElement, textureScale = 1): THREE.CanvasTexture {
  const s = Math.max(0.5, Math.min(1, textureScale));
  const w = Math.round(1024 * s);
  const h = Math.round(512 * s);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h);
    const data = frame.data;
    // earth-water.png is bright on ocean, dark on land.
    // Convert to roughness: ocean = ~0.42 (subtle sunlit sheen), land = ~0.92 (natural matte terrain)
    for (let i = 0; i < data.length; i += 4) {
      const waterMask = data[i] / 255;
      const roughByte = Math.round((0.92 - waterMask * 0.5) * 255);
      data[i] = roughByte;
      data[i + 1] = roughByte;
      data[i + 2] = roughByte;
      data[i + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createStarfieldPoints(particleScale = 1): THREE.Points {
  const count = Math.max(160, Math.round(420 * particleScale));
  const positions = new Float32Array(count * 3);
  let seed = 9137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = 14 + rand() * 8;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 0.055,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.visible = false;
  return pts;
}

function createCloudTexture(textureScale = 1): THREE.CanvasTexture {
  const s = Math.max(0.5, Math.min(1, textureScale));
  const w = Math.round(1024 * s);
  const h = Math.round(512 * s);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const cloudCount = Math.round(240 * (0.55 + 0.45 * s));
    for (let i = 0; i < cloudCount; i++) {
      const cx = rand() * w;
      const cy = 36 * s + rand() * (h - 72 * s);
      const rx = (24 + rand() * 96) * s;
      const ry = (6 + rand() * 20) * s;
      const alpha = 0.045 + rand() * 0.09;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.55, `rgba(241, 248, 255, ${alpha * 0.48})`);
      grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((rand() - 0.5) * 0.32);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createOrbitRingGeometry(radius: number, segments = 128): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

/**
 * Lightweight 2D Canvas Orthographic 3D Globe fallback used when WebGL is disabled or sandboxed.
 * Produces zero WebGL console errors while preserving the exact fixed scroll-rotating 3D globe motion.
 */
function mountCanvas2DOrthographicGlobe(
  host: HTMLDivElement,
  themeRef: { current: VisualTheme },
  prefersReducedMotion: boolean,
  onReady: () => void
): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  canvas.setAttribute('data-testid', 'landing-2d-orthographic-globe-canvas');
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
    return () => {};
  }

  const thermal2d = detectThermalPerformanceProfile(false);
  let disposed = false;
  let width = Math.max(1, host.clientWidth || window.innerWidth);
  let height = Math.max(1, host.clientHeight || window.innerHeight);
  let dpr = thermal2d.effectiveDpr;
  let worldGeo: FeatureCollection<Geometry> | null = null;
  let eligibleIndices: number[] = [];
  let pulseState: HeatmapPulseSchedulerState = createHeatmapPulseState(performance.now());
  const graticule = geoGraticule10();

  const handleResize = () => {
    width = Math.max(1, host.clientWidth || window.innerWidth);
    height = Math.max(1, host.clientHeight || window.innerHeight);
    dpr = detectThermalPerformanceProfile(false).effectiveDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  handleResize();

  const ro = new ResizeObserver(handleResize);
  ro.observe(host);

  void loadWorldLandFeatures().then((geo) => {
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

  let idleLon = 0;
  let currentLon = -18 + scrollY * 0.085;
  let currentLat = -12 - scrollProgress * 14;
  let lastTime = performance.now();
  let lastDrawTime = 0;
  let rafId = 0;
  let isHidden = document.hidden;

  const renderFrame = (now: number) => {
    if (disposed) return;
    if (
      thermal2d.minFrameIntervalMs > 0 &&
      lastDrawTime > 0 &&
      now - lastDrawTime < thermal2d.minFrameIntervalMs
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
      idleLon += dt * 2.4;
    }

    const targetLon = -18 + idleLon + scrollY * 0.085;
    const targetLat = -12 - scrollProgress * 14;
    const alpha = 1 - Math.exp(-(prefersReducedMotion ? 16 : 6.5) * dt);
    currentLon += (targetLon - currentLon) * alpha;
    currentLat += (targetLat - currentLat) * alpha;

    const isDesktop = width >= 1024;
    const radius = Math.min(width, height) * (isDesktop ? 0.56 : 0.48);
    const cx = isDesktop ? width * 0.68 - scrollProgress * 44 : width * 0.5;
    const cy = height * 0.52 - scrollProgress * 24;

    const theme = themeRef.current;
    const isLight = theme === 'light';
    const isSat = theme === 'photoreal';

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Outer atmospheric halo
    const halo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.18);
    if (isLight) {
      halo.addColorStop(0, 'rgba(14, 165, 233, 0.22)');
      halo.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    } else {
      halo.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      halo.addColorStop(0.55, 'rgba(14, 165, 233, 0.12)');
      halo.addColorStop(1, 'rgba(14, 165, 233, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Sphere ocean fill with directional shading
    const sphereGrad = ctx.createRadialGradient(
      cx - radius * 0.32,
      cy - radius * 0.28,
      radius * 0.12,
      cx,
      cy,
      radius
    );
    if (isLight) {
      sphereGrad.addColorStop(0, '#d7ebfa');
      sphereGrad.addColorStop(0.65, '#a8cce9');
      sphereGrad.addColorStop(1, '#7eaad4');
    } else if (isSat) {
      sphereGrad.addColorStop(0, '#1e6eb8');
      sphereGrad.addColorStop(0.58, '#104985');
      sphereGrad.addColorStop(1, '#072146');
    } else {
      sphereGrad.addColorStop(0, '#13315c');
      sphereGrad.addColorStop(0.65, '#091a34');
      sphereGrad.addColorStop(1, '#040b18');
    }

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = sphereGrad;
    ctx.fill();

    // Clip to sphere for graticule + landmasses
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const projection = geoOrthographic()
      .scale(radius)
      .translate([cx, cy])
      .rotate([currentLon, currentLat, 4])
      .clipAngle(90);
    const path = geoPath(projection, ctx);

    // Subtle graticule (suppressed in Satellite mode for natural orbital imagery feel)
    if (!isSat) {
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(125, 211, 252, 0.12)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Real continents
    if (worldGeo) {
      ctx.beginPath();
      path(worldGeo);
      if (isLight) {
        ctx.fillStyle = '#f8fbff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(14, 116, 144, 0.55)';
        ctx.lineWidth = 1.05;
        ctx.stroke();
      } else if (isSat) {
        const satLand = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
        satLand.addColorStop(0, '#d9e3ec');
        satLand.addColorStop(0.22, '#5a8158');
        satLand.addColorStop(0.45, '#bfa36e');
        satLand.addColorStop(0.62, '#347447');
        satLand.addColorStop(0.85, '#7c8d5e');
        satLand.addColorStop(1, '#e2eaf2');
        ctx.fillStyle = satLand;
        ctx.fill();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#183964';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      // Periodic random orange country heatmap & border flashes across Dark, Light & Satellite views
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
          ctx.lineWidth = isSat ? 4.6 : 4.2;
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.strokeStyle = colors.innerBorder;
          ctx.lineWidth = isSat ? 2.0 : 1.7;
          ctx.stroke();
        }
      }
    }

    // Limb specular & terminator shading
    const rimShade = ctx.createRadialGradient(
      cx - radius * 0.28,
      cy - radius * 0.26,
      radius * 0.45,
      cx,
      cy,
      radius
    );
    rimShade.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rimShade.addColorStop(0.75, 'rgba(2, 6, 23, 0.06)');
    rimShade.addColorStop(1, isLight ? 'rgba(14, 116, 144, 0.22)' : 'rgba(2, 6, 23, 0.56)');
    ctx.fillStyle = rimShade;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();

    // Subtle orbital ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22 + scrollProgress * 0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.14, radius * 0.36, 0, 0, Math.PI * 2);
    ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.22)' : 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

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
  onReady();

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    ro.disconnect();
    window.removeEventListener('scroll', readScroll);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (canvas.parentNode === host) {
      host.removeChild(canvas);
    }
  };
}

/**
 * Viewport-fixed 3D Earth globe backdrop for the Landing Page.
 * Stays anchored in view as the user scrolls and smoothly rotates + tilts with scroll progress.
 * Safely probes WebGL2 capability before constructing Three.js so sandboxed/WebGL-disabled
 * environments emit zero console errors and seamlessly render a 2D orthographic 3D globe instead.
 */
export function LandingAtlasBackdrop({ theme }: { theme: VisualTheme }) {
  const poster = POSTER[theme];
  const light = theme === 'light';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const fallbackImgRef = useRef<HTMLImageElement | null>(null);
  const themeRef = useRef<VisualTheme>(theme);
  themeRef.current = theme;

  const [globeReady, setGlobeReady] = useState(false);

  // Warm the interactive Atlas bundle during idle time for instant launch
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let idleId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const warmAtlasBundle = () => {
      void import('../App.tsx');
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(warmAtlasBundle, { timeout: 1500 });
    } else {
      timerId = setTimeout(warmAtlasBundle, 650);
    }
    return () => {
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, []);

  // Three.js scroll-rotating 3D globe lifecycle with silent WebGL2 probe + 2D orthographic fallback
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host || typeof window === 'undefined') return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const capability = detectWebGLCapability();
    if (!capability.supported) {
      return mountCanvas2DOrthographicGlobe(host, themeRef, prefersReducedMotion, () =>
        setGlobeReady(true)
      );
    }

    const isSoftwareGl = capability.isSoftwareGl;
    const thermal = detectThermalPerformanceProfile(isSoftwareGl);

    const canvas = document.createElement('canvas');
    const context = acquireWebGL2Context(canvas, {
      alpha: true,
      antialias: thermal.antialias,
      powerPreference: thermal.powerPreference,
    });

    if (!context) {
      return mountCanvas2DOrthographicGlobe(host, themeRef, prefersReducedMotion, () =>
        setGlobeReady(true)
      );
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context,
        antialias: thermal.antialias,
        alpha: true,
        powerPreference: thermal.powerPreference,
      });
    } catch {
      renderer = null;
    }

    if (!renderer) {
      return mountCanvas2DOrthographicGlobe(host, themeRef, prefersReducedMotion, () =>
        setGlobeReady(true)
      );
    }

    renderer.setPixelRatio(thermal.effectiveDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full';
    renderer.domElement.setAttribute('data-testid', 'landing-3d-globe-canvas');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    camera.position.set(0, 0.12, 7.2);

    // Studio environment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;

    // Key + Rim + Hemisphere lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0b1629, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e8, 2.25);
    keyLight.position.set(6.5, 3.6, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-5.8, -1.8, -3.5);
    scene.add(rimLight);

    // Root globe assembly
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const texScale = thermal.textureScale;
    const maxAniso = Math.min(thermal.maxAnisotropy, renderer.capabilities.getMaxAnisotropy());
    const earthCanvas = document.createElement('canvas');
    earthCanvas.width = Math.round(2048 * texScale);
    earthCanvas.height = Math.round(1024 * texScale);
    paintEarthCanvas(earthCanvas, themeRef.current, null);

    const earthTex = new THREE.CanvasTexture(earthCanvas);
    earthTex.colorSpace = THREE.SRGBColorSpace;
    earthTex.anisotropy = maxAniso;
    earthTex.wrapS = THREE.RepeatWrapping;
    earthTex.wrapT = THREE.ClampToEdgeWrapping;
    earthTex.needsUpdate = true;

    const sphereW = scaleSegments(64, thermal.geometryScale, 36);
    const sphereH = scaleSegments(48, thermal.geometryScale, 28);
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, sphereW, sphereH);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.72,
      metalness: 0.08,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    // Lightweight transparent country heatmap pulse overlay sphere (zero extra network bandwidth)
    const HEATMAP_TEX_W = Math.round(1024 * texScale);
    const HEATMAP_TEX_H = Math.round(512 * texScale);
    const heatmapStrokeScale = HEATMAP_TEX_W / 1024;
    const heatmapCanvas = document.createElement('canvas');
    heatmapCanvas.width = HEATMAP_TEX_W;
    heatmapCanvas.height = HEATMAP_TEX_H;
    const heatmapCtx = heatmapCanvas.getContext('2d');
    const heatmapTex = new THREE.CanvasTexture(heatmapCanvas);
    heatmapTex.colorSpace = THREE.SRGBColorSpace;
    heatmapTex.wrapS = THREE.RepeatWrapping;
    heatmapTex.wrapT = THREE.ClampToEdgeWrapping;
    heatmapTex.needsUpdate = true;

    const heatmapGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS * 1.0165,
      sphereW,
      sphereH
    );
    const heatmapMat = new THREE.MeshBasicMaterial({
      map: heatmapTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const heatmapMesh = new THREE.Mesh(heatmapGeo, heatmapMat);
    heatmapMesh.renderOrder = 2;
    globeGroup.add(heatmapMesh);

    // Subtle drifting cloud veil
    const cloudTex = createCloudTexture(texScale);
    const cloudGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS * 1.014,
      scaleSegments(40, thermal.geometryScale, 26),
      scaleSegments(30, thermal.geometryScale, 20)
    );
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      roughness: 0.9,
      metalness: 0,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeGroup.add(cloudMesh);

    // Fresnel atmospheric rim halo
    const atmoGeo = new THREE.SphereGeometry(
      GLOBE_RADIUS * 1.075,
      scaleSegments(44, thermal.geometryScale, 28),
      scaleSegments(32, thermal.geometryScale, 20)
    );
    const atmoUniforms = {
      uGlowColor: { value: new THREE.Color(0x38bdf8) },
      uIntensity: { value: 0.78 },
    };
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: atmoUniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uGlowColor;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 2.8);
          gl_FragColor = vec4(uGlowColor, fresnel * uIntensity);
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    globeGroup.add(atmoMesh);

    // Subtle inclined orbital meridian rings
    const ringSegs = scaleSegments(128, thermal.geometryScale, 72);
    const ringGeo1 = createOrbitRingGeometry(GLOBE_RADIUS * 1.15, ringSegs);
    const ringMat1 = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
    });
    const ring1 = new THREE.Line(ringGeo1, ringMat1);
    ring1.rotation.set(0.42, 0.25, 0.18);
    globeGroup.add(ring1);

    const ringGeo2 = createOrbitRingGeometry(GLOBE_RADIUS * 1.24, ringSegs);
    const ringMat2 = new THREE.LineBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.14,
    });
    const ring2 = new THREE.Line(ringGeo2, ringMat2);
    ring2.rotation.set(-0.55, 0.8, -0.22);
    globeGroup.add(ring2);

    // Subtle orbital deep-space starfield (shown in Satellite mode to mirror the in-app photoreal globe)
    const starfield = createStarfieldPoints(thermal.particleScale);
    scene.add(starfield);

    let disposed = false;
    let worldGeoCache: FeatureCollection<Geometry> | null = null;
    let satelliteTexture: THREE.Texture | null = null;
    let topoBumpTexture: THREE.Texture | null = null;
    let waterRoughnessTexture: THREE.CanvasTexture | null = null;
    let satelliteAssetsRequested = false;
    let appliedTheme: VisualTheme | null = null;

    const applyThemeLook = (nextTheme: VisualTheme) => {
      if (disposed) return;
      appliedTheme = nextTheme;
      const isLight = nextTheme === 'light';
      const isSat = nextTheme === 'photoreal';

      paintEarthCanvas(earthCanvas, nextTheme, worldGeoCache);
      earthTex.needsUpdate = true;

      if (isSat) {
        earthMat.map = satelliteTexture ?? earthTex;
        earthMat.bumpMap = topoBumpTexture;
        earthMat.bumpScale = topoBumpTexture ? 0.052 : 0;
        earthMat.roughnessMap = waterRoughnessTexture;
        earthMat.roughness = waterRoughnessTexture ? 1.0 : 0.78;
        earthMat.metalness = 0.04;
      } else {
        earthMat.map = earthTex;
        earthMat.bumpMap = null;
        earthMat.bumpScale = 0;
        earthMat.roughnessMap = null;
        earthMat.roughness = isLight ? 0.8 : 0.72;
        earthMat.metalness = isLight ? 0.04 : 0.1;
      }
      earthMat.needsUpdate = true;

      if (isSat) {
        // Realistic orbital solar illumination matching the Atlas's photoreal Earth
        hemiLight.color.setHex(0xe0f2fe);
        hemiLight.groundColor.setHex(0x0f1d33);
        hemiLight.intensity = 1.24;
        keyLight.color.setHex(0xfffaf0);
        keyLight.position.set(5.4, 2.9, 6.4);
        keyLight.intensity = 2.95;
        rimLight.color.setHex(0x7dd3fc);
        rimLight.intensity = 1.05;
        renderer!.toneMappingExposure = 1.22;
      } else {
        hemiLight.color.setHex(isLight ? 0xf8fafc : 0xdbeafe);
        hemiLight.groundColor.setHex(isLight ? 0x94a3b8 : 0x091324);
        hemiLight.intensity = isLight ? 1.25 : 0.92;
        keyLight.color.setHex(0xfff6e8);
        keyLight.position.set(6.5, 3.6, 5.2);
        keyLight.intensity = isLight ? 2.0 : 2.35;
        rimLight.color.setHex(isLight ? 0x0284c7 : 0x38bdf8);
        rimLight.intensity = isLight ? 0.75 : 1.2;
        renderer!.toneMappingExposure = 1.08;
      }

      atmoUniforms.uGlowColor.value.setHex(isLight ? 0x0ea5e9 : isSat ? 0x38bdf8 : 0x38bdf8);
      atmoUniforms.uIntensity.value = isLight ? 0.42 : isSat ? 0.96 : 0.76;
      cloudMat.opacity = isLight ? 0.32 : isSat ? 0.72 : 0.46;

      // In Satellite mode, hide cartographic wire rings while keeping blinking country border flashes active
      ring1.visible = !isSat;
      ring2.visible = !isSat;
      heatmapMesh.visible = true;
      starfield.visible = isSat;

      ringMat1.color.setHex(isLight ? 0x0284c7 : 0x38bdf8);
      ringMat1.opacity = isLight ? 0.2 : 0.22;
      ringMat2.color.setHex(isLight ? 0x0ea5e9 : 0x7dd3fc);
      ringMat2.opacity = isLight ? 0.12 : 0.14;

      if (isSat && !satelliteAssetsRequested) {
        satelliteAssetsRequested = true;
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        const maxAniso = Math.min(8, renderer!.capabilities.getMaxAnisotropy());

        // 1. NASA Blue Marble sunlit color map
        loader.load(
          BLUE_MARBLE_URL,
          (tex) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = maxAniso;
            satelliteTexture = tex;
            if (themeRef.current === 'photoreal') {
              earthMat.map = tex;
              earthMat.needsUpdate = true;
            }
          },
          undefined,
          () => {
            // Keep biome-shaded Earth canvas if offline
          }
        );

        // 2. SRTM Elevation Topology bump relief map (sculpts mountain chains & continental shelves)
        loader.load(
          EARTH_TOPOLOGY_URL,
          (tex) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.anisotropy = maxAniso;
            topoBumpTexture = tex;
            if (themeRef.current === 'photoreal') {
              earthMat.bumpMap = tex;
              earthMat.bumpScale = 0.052;
              earthMat.needsUpdate = true;
            }
          },
          undefined,
          () => {
            // Optional relief layer
          }
        );

        // 3. Ocean/Land Water Mask -> physical roughness separation (glossy sunlit oceans vs matte continents)
        const waterImg = new Image();
        waterImg.crossOrigin = 'anonymous';
        waterImg.onload = () => {
          if (disposed) return;
          waterRoughnessTexture = buildWaterRoughnessTexture(waterImg, texScale);
          waterRoughnessTexture.anisotropy = maxAniso;
          if (themeRef.current === 'photoreal') {
            earthMat.roughnessMap = waterRoughnessTexture;
            earthMat.roughness = 1.0;
            earthMat.needsUpdate = true;
          }
        };
        waterImg.src = EARTH_WATER_URL;
      }
    };

    applyThemeLook(themeRef.current);

    let eligibleHeatmapIndices: number[] = [];
    let countryHeatmapPaths = new Map<number, Path2D>();
    let heatmapPulseState: HeatmapPulseSchedulerState = createHeatmapPulseState(performance.now());
    let lastHeatmapPaintMs = 0;

    void loadWorldLandFeatures().then((geo) => {
      if (disposed || !geo) return;
      worldGeoCache = geo;
      eligibleHeatmapIndices = getEligibleHeatmapCountryIndices(geo);
      countryHeatmapPaths = buildEquirectangularCountryPaths(
        geo,
        HEATMAP_TEX_W,
        HEATMAP_TEX_H,
        eligibleHeatmapIndices
      );
      paintEarthCanvas(earthCanvas, themeRef.current, geo);
      earthTex.needsUpdate = true;
    });

    // Resize handling
    let basePosX = 1.25;
    const handleResize = () => {
      if (!renderer || disposed) return;
      const w = Math.max(1, host.clientWidth || window.innerWidth);
      const h = Math.max(1, host.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      const isDesktop = w >= 1024;
      basePosX = isDesktop ? 1.32 : 0;
      camera.position.z = isDesktop ? 6.95 : 8.15;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    handleResize();

    const ro = new ResizeObserver(handleResize);
    ro.observe(host);

    // Passive scroll listener feeding damped 3D globe rotation + subtle parallax
    let scrollY = window.scrollY || 0;
    let scrollProgress = 0;

    const readScroll = () => {
      scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      scrollProgress = Math.min(1, Math.max(0, scrollY / maxScroll));
    };
    readScroll();
    window.addEventListener('scroll', readScroll, { passive: true });

    let idleAngle = 0;
    let currentRotY = BASE_LON_ROTATION + scrollY * 0.00145;
    let currentRotX = 0.22 + scrollProgress * 0.24;
    let currentPosX = basePosX;
    let currentPosY = -scrollProgress * 0.28;

    globeGroup.position.set(currentPosX, currentPosY, 0);
    earthMesh.rotation.set(currentRotX, currentRotY, 0.08);
    cloudMesh.rotation.set(currentRotX, currentRotY + 0.15, 0.08);

    let lastTickMs = performance.now();
    let lastRenderMs = 0;
    let rafId = 0;
    let swTimerId: ReturnType<typeof setTimeout> | null = null;
    let isPageHidden = document.hidden;

    const afterDraw = (cb: () => void) => {
      const gl = renderer?.getContext() as WebGL2RenderingContext | undefined;
      if (!gl || typeof gl.fenceSync !== 'function') {
        swTimerId = setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || isPageHidden) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          swTimerId = setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          swTimerId = setTimeout(cb, 80);
        }
      };
      swTimerId = setTimeout(poll, 5);
    };

    const scheduleNextFrame = () => {
      if (disposed || isPageHidden) return;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (swTimerId !== null) {
        clearTimeout(swTimerId);
        swTimerId = null;
      }
      if (isSoftwareGl) {
        afterDraw(() => {
          swTimerId = null;
          if (!disposed && !isPageHidden) {
            tick();
          }
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed || !renderer || isPageHidden) return;

      const nowMs = performance.now();
      const themeChanged = appliedTheme !== themeRef.current;
      if (
        !isSoftwareGl &&
        !themeChanged &&
        thermal.minFrameIntervalMs > 0 &&
        lastRenderMs > 0 &&
        nowMs - lastRenderMs < thermal.minFrameIntervalMs
      ) {
        scheduleNextFrame();
        return;
      }
      lastRenderMs = nowMs;

      if (themeChanged) {
        applyThemeLook(themeRef.current);
      }

      const dt = Math.min((nowMs - lastTickMs) / 1000, 0.05);
      lastTickMs = nowMs;
      if (!prefersReducedMotion) {
        idleAngle += dt * 0.042;
      }

      const targetRotY = BASE_LON_ROTATION + idleAngle + scrollY * 0.00145;
      const targetRotX = 0.22 + scrollProgress * 0.26;
      const targetPosX = basePosX - scrollProgress * (basePosX > 0 ? 0.42 : 0);
      const targetPosY = -scrollProgress * 0.28;

      const dampFactor = prefersReducedMotion ? 16 : 6.5;
      currentRotY = THREE.MathUtils.damp(currentRotY, targetRotY, dampFactor, dt);
      currentRotX = THREE.MathUtils.damp(currentRotX, targetRotX, dampFactor, dt);
      currentPosX = THREE.MathUtils.damp(currentPosX, targetPosX, 5.5, dt);
      currentPosY = THREE.MathUtils.damp(currentPosY, targetPosY, 5.5, dt);

      globeGroup.position.set(currentPosX, currentPosY, 0);
      earthMesh.rotation.set(currentRotX, currentRotY, 0.08);
      heatmapMesh.rotation.set(currentRotX, currentRotY, 0.08);
      cloudMesh.rotation.set(currentRotX * 0.96, currentRotY * 1.08 + idleAngle * 0.35, 0.08);
      ring1.rotation.y = currentRotY * 0.28;
      ring2.rotation.y = -currentRotY * 0.18;

      // Update lightweight orange country heatmap & border flashes (throttled per thermal budget)
      if (!prefersReducedMotion && heatmapCtx && eligibleHeatmapIndices.length > 0) {
        const minInterval = thermal.heatmapUploadIntervalMs;
        if (nowMs - lastHeatmapPaintMs >= minInterval) {
          lastHeatmapPaintMs = nowMs;
          const stepped = stepHeatmapPulses(
            heatmapPulseState,
            nowMs,
            eligibleHeatmapIndices,
            Math.random,
            LANDING_HEATMAP_CONFIG
          );
          heatmapPulseState = stepped.state;

          if (stepped.changed) {
            heatmapCtx.clearRect(0, 0, HEATMAP_TEX_W, HEATMAP_TEX_H);
            const isLightNow = themeRef.current === 'light';
            const isSatNow = themeRef.current === 'photoreal';
            for (const pulse of heatmapPulseState.pulses) {
              const alpha = computeHeatmapPulseAlpha(pulse, nowMs);
              if (alpha <= 0.01) continue;
              const cachedPath = countryHeatmapPaths.get(pulse.countryIndex);
              if (!cachedPath) continue;
              const colors = getHeatmapPulseColors(pulse.variant, alpha, isLightNow, isSatNow);
              heatmapCtx.fillStyle = colors.fill;
              heatmapCtx.fill(cachedPath);
              heatmapCtx.strokeStyle = colors.outerBorder;
              heatmapCtx.lineWidth = (isSatNow ? 4.8 : 4.2) * heatmapStrokeScale;
              heatmapCtx.lineJoin = 'round';
              heatmapCtx.stroke(cachedPath);
              heatmapCtx.strokeStyle = colors.innerBorder;
              heatmapCtx.lineWidth = (isSatNow ? 2.1 : 1.7) * heatmapStrokeScale;
              heatmapCtx.stroke(cachedPath);
            }
            heatmapTex.needsUpdate = true;
          }
        }
      }

      renderer.render(scene, camera);

      window.__LEFATSHE_LANDING_GLOBE__ = {
        mode: 'webgl3d',
        rotationY: Number(currentRotY.toFixed(4)),
        rotationX: Number(currentRotX.toFixed(4)),
        scrollY: Math.round(scrollY),
        activeHeatmapPulses: heatmapPulseState.pulses.length,
        activeCountryIndices: heatmapPulseState.pulses.map((p) => p.countryIndex),
      };

      scheduleNextFrame();
    };

    const handleVisibility = () => {
      isPageHidden = document.hidden;
      if (!isPageHidden && !disposed) {
        lastTickMs = performance.now();
        scheduleNextFrame();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Render initial frame immediately and reveal canvas
    renderer.render(scene, camera);
    window.__LEFATSHE_LANDING_GLOBE__ = {
      mode: 'webgl3d',
      rotationY: Number(currentRotY.toFixed(4)),
      rotationX: Number(currentRotX.toFixed(4)),
      scrollY: Math.round(scrollY),
      activeHeatmapPulses: 0,
      activeCountryIndices: [],
    };
    setGlobeReady(true);
    scheduleNextFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (swTimerId !== null) clearTimeout(swTimerId);
      ro.disconnect();
      window.removeEventListener('scroll', readScroll);
      document.removeEventListener('visibilitychange', handleVisibility);

      earthGeo.dispose();
      earthMat.dispose();
      earthTex.dispose();
      heatmapGeo.dispose();
      heatmapMat.dispose();
      heatmapTex.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      cloudTex.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      starfield.geometry.dispose();
      (starfield.material as THREE.Material).dispose();
      satelliteTexture?.dispose();
      topoBumpTexture?.dispose();
      waterRoughnessTexture?.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Lightweight parallax fallback if neither WebGL nor 2D canvas globe is active
  useEffect(() => {
    if (globeReady || typeof window === 'undefined') return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let frameId = 0;
    const updateParallax = () => {
      frameId = 0;
      const img = fallbackImgRef.current;
      if (!img) return;
      const y = window.scrollY || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, y / maxScroll));
      const rotateDeg = (progress * 7.5).toFixed(2);
      const shiftY = (-progress * 26).toFixed(1);
      img.style.transform = `translate3d(0, ${shiftY}px, 0) scale(1.24) rotate(${rotateDeg}deg)`;
    };
    const onScroll = () => {
      if (!frameId) frameId = requestAnimationFrame(updateParallax);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [globeReady]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="landing-globe-backdrop"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-500 ${
        light ? 'bg-[#E6EFF8]' : theme === 'photoreal' ? 'bg-[#030712]' : 'bg-[#060B16]'
      }`}
    >
      {/* Instant first-paint backdrop & graceful non-WebGL fallback */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 [mask-image:radial-gradient(ellipse_66%_64%_at_66%_52%,#000_26%,transparent_78%)] max-lg:[mask-image:radial-gradient(ellipse_88%_60%_at_50%_58%,#000_20%,transparent_74%)] ${
          globeReady ? (theme === 'photoreal' ? 'opacity-0' : 'opacity-20') : 'opacity-100'
        }`}
      >
        <picture>
          <source media="(min-width: 768px)" srcSet={`/landing/atlas-${poster}-1440.avif`} type="image/avif" />
          <source media="(min-width: 768px)" srcSet={`/landing/atlas-${poster}-1440.webp`} type="image/webp" />
          <source
            srcSet={`/landing/atlas-${poster}-390.avif 390w, /landing/atlas-${poster}-780.avif 780w`}
            type="image/avif"
            sizes="100vw"
          />
          <source
            srcSet={`/landing/atlas-${poster}-390.webp 390w, /landing/atlas-${poster}-780.webp 780w`}
            type="image/webp"
            sizes="100vw"
          />
          <img
            ref={fallbackImgRef}
            src={`/landing/atlas-${poster}-780.webp`}
            alt=""
            width={1440}
            height={900}
            decoding="async"
            fetchPriority="high"
            className="h-full w-full scale-[1.24] object-cover object-center transition-transform duration-300 will-change-transform"
          />
        </picture>
      </div>

      {/* Live 3D Scroll-Rotating Globe Layer */}
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 transition-opacity duration-700 ${
          globeReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Atmospheric vignette & editorial readability scrim (lighter over right globe in Satellite mode so Blue Marble shines vividly) */}
      <span
        className={`absolute inset-0 ${
          light
            ? 'bg-gradient-to-r from-[#EEF4FB]/82 via-[#EEF4FB]/40 to-transparent max-lg:from-[#EEF4FB]/76 max-lg:via-[#EEF4FB]/54 max-lg:to-[#EEF4FB]/32'
            : theme === 'photoreal'
              ? 'bg-gradient-to-r from-[#030712]/80 via-[#030712]/28 to-transparent max-lg:from-[#030712]/74 max-lg:via-[#030712]/42 max-lg:to-[#030712]/20'
              : 'bg-gradient-to-r from-[#060B16]/88 via-[#060B16]/52 to-transparent max-lg:from-[#060B16]/80 max-lg:via-[#060B16]/62 max-lg:to-[#060B16]/46'
        }`}
      />
      <span
        className={`absolute inset-0 bg-gradient-to-b ${
          light
            ? 'from-[#EEF4FB]/72 via-transparent to-[#EEF4FB]/88'
            : theme === 'photoreal'
              ? 'from-[#030712]/48 via-transparent to-[#030712]/62'
              : 'from-[#060B16]/72 via-transparent to-[#060B16]/88'
        }`}
      />
      <span
        className={`absolute -left-24 top-1/4 h-96 w-96 rounded-full blur-3xl ${
          light ? 'bg-cyan-400/22' : theme === 'photoreal' ? 'bg-sky-500/10' : 'bg-cyan-500/14'
        }`}
      />
      <span
        className={`absolute right-8 bottom-12 h-80 w-80 rounded-full blur-3xl ${
          light ? 'bg-sky-300/24' : theme === 'photoreal' ? 'bg-sky-400/16' : 'bg-sky-500/12'
        }`}
      />
      {theme === 'photoreal' && (
        <span className="absolute bottom-3 right-4 text-[10px] text-slate-300/80">
          Imagery: NASA Blue Marble
        </span>
      )}
    </div>
  );
}
