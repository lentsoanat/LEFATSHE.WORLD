import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { VisualTheme } from '../types/atlas';
import {
  BASE_CAMERA_FOV_DEG,
  EARTH_PLANET_SPEC,
  HANDOFF_START_T,
  SOLAR_INTRO_DURATION_MS,
  SOLAR_SYSTEM_PLANETS,
  computePlanetPosition,
  evaluateSolarSystemIntroFrame,
  smootherStep,
  type SolarIntroPhase,
  type SolarPlanetSpec,
} from '../utils/solarSystemIntro';
import { acquireWebGL2Context, detectWebGLCapability } from '../utils/webglSupport';

export interface SolarSystemIntroCanvasProps {
  width: number;
  height: number;
  visualTheme: VisualTheme;
  zoom3d: number;
  globeCenterOffset?: { x: number; y: number };
  featuresReady: boolean;
  onPhaseChange?: (phase: SolarIntroPhase) => void;
  onBeginHandoff: () => void;
  onComplete: () => void;
  onSkip: () => void;
}

const SUN_RADIUS = 6.2;
const WARP_STREAK_COUNT = 260;
const STAR_COUNT = 1600;

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates a procedural planetary surface texture on an HTML5 Canvas (zero external 404s).
 * Earth is deliberately rendered as a PURE primordial blue ocean ball (NO continents!)
 * with subtle swirling oceanic currents & delicate meridian sheen so its axial spin is vivid.
 */
function createPlanetTexture(planet: SolarPlanetSpec, maxAnisotropy: number): THREE.CanvasTexture {
  const w = planet.isEarth ? 512 : 256;
  const h = planet.isEarth ? 256 : 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(planet.order * 9173 + 41);

  if (ctx) {
    if (planet.isEarth) {
      // Pure primordial blue ocean ball — rich deep-sapphire bathymetry matching Atlas dark ocean
      // with swirling cerulean ocean currents & crisp faint graticule so spin is unmistakable.
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#071832');
      grad.addColorStop(0.18, '#0C2B54');
      grad.addColorStop(0.42, '#12427A');
      grad.addColorStop(0.5, '#164E8E');
      grad.addColorStop(0.58, '#12427A');
      grad.addColorStop(0.82, '#0C2B54');
      grad.addColorStop(1.0, '#06152C');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft undulating oceanic current bands (wraps seamlessly horizontally)
      for (let i = 0; i < 48; i++) {
        const cy = 18 + rand() * (h - 36);
        const cx = rand() * w;
        const rx = 28 + rand() * 72;
        const ry = 5 + rand() * 14;
        const isBright = rand() > 0.42;
        const alpha = 0.08 + rand() * 0.12;
        const drawSpot = (ox: number) => {
          const g = ctx.createRadialGradient(ox, cy, 1, ox, cy, rx);
          if (isBright) {
            g.addColorStop(0, `rgba(56, 189, 248, ${alpha.toFixed(3)})`);
            g.addColorStop(0.6, `rgba(14, 165, 233, ${(alpha * 0.45).toFixed(3)})`);
            g.addColorStop(1, 'rgba(14, 165, 233, 0)');
          } else {
            g.addColorStop(0, `rgba(4, 18, 42, ${(alpha * 1.15).toFixed(3)})`);
            g.addColorStop(1, 'rgba(4, 18, 42, 0)');
          }
          ctx.save();
          ctx.translate(ox, cy);
          ctx.scale(1, ry / rx);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };
        drawSpot(cx);
        if (cx - rx < 0) drawSpot(cx + w);
        if (cx + rx > w) drawSpot(cx - w);
      }

      // Delicate translucent cartographic graticule lines so spinning motion is crystal clear
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 1;
      for (let lon = 0; lon < 18; lon++) {
        const x = (lon / 18) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let lat = 1; lat < 9; lat++) {
        const y = (lat / 9) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else if (planet.id === 'jupiter' || planet.id === 'saturn') {
      // Gas giant equatorial cloud belts
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, planet.secondaryColor);
      grad.addColorStop(0.5, planet.baseColor);
      grad.addColorStop(1, planet.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const bandCount = planet.id === 'jupiter' ? 16 : 12;
      for (let b = 0; b < bandCount; b++) {
        const y = (b / bandCount) * h;
        const bh = (h / bandCount) * (0.55 + rand() * 0.75);
        ctx.fillStyle =
          b % 3 === 0 ? planet.accentColor : b % 2 === 0 ? planet.secondaryColor : planet.baseColor;
        ctx.globalAlpha = 0.28 + rand() * 0.34;
        ctx.fillRect(0, y, w, bh);
      }
      ctx.globalAlpha = 1;

      if (planet.id === 'jupiter') {
        // Iconic Great Red Spot
        ctx.save();
        ctx.translate(w * 0.62, h * 0.63);
        ctx.scale(1.65, 1);
        const spot = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
        spot.addColorStop(0, '#C8552E');
        spot.addColorStop(0.65, '#A94121');
        spot.addColorStop(1, 'rgba(169, 65, 33, 0)');
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (planet.id === 'mars') {
      ctx.fillStyle = planet.baseColor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) {
        const x = rand() * w;
        const y = 14 + rand() * (h - 28);
        const r = 6 + rand() * 22;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(105, 34, 14, 0.45)' : 'rgba(244, 162, 118, 0.32)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Polar ice caps
      ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.fillRect(0, 0, w, 7);
      ctx.fillRect(0, h - 6, w, 6);
    } else if (planet.id === 'neptune' || planet.id === 'uranus') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, planet.secondaryColor);
      grad.addColorStop(0.5, planet.baseColor);
      grad.addColorStop(1, planet.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) {
        const y = 12 + rand() * (h - 24);
        ctx.fillStyle = planet.accentColor;
        ctx.globalAlpha = 0.14 + rand() * 0.16;
        ctx.fillRect(0, y, w, 3 + rand() * 6);
      }
      ctx.globalAlpha = 1;
    } else {
      // Mercury, Venus, Pluto
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, planet.secondaryColor);
      grad.addColorStop(0.5, planet.baseColor);
      grad.addColorStop(1, planet.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 36; i++) {
        const x = rand() * w;
        const y = 8 + rand() * (h - 16);
        const r = 4 + rand() * 14;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, i % 3 === 0 ? planet.accentColor : planet.secondaryColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates radial ring texture for Saturn & Uranus with authentic Cassini Division bands.
 */
function createPlanetRingTexture(isSaturn: boolean): THREE.CanvasTexture {
  const w = 256;
  const h = 4;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1); // 0 = inner edge, 1 = outer edge
      if (isSaturn) {
        let alpha = 0;
        let color = '#E7D4AB';
        if (u < 0.14) {
          // C-ring (faint inner)
          alpha = (u / 0.14) * 0.28;
          color = '#B9A481';
        } else if (u < 0.56) {
          // B-ring (dense, bright)
          const ripples = 0.8 + 0.2 * Math.sin(u * 95);
          alpha = (0.68 + 0.18 * Math.sin(u * 35)) * ripples;
          color = '#F3E3BD';
        } else if (u < 0.64) {
          // Cassini Division gap
          alpha = 0.06;
          color = '#6E5E49';
        } else if (u < 0.96) {
          // A-ring
          const ripples = 0.82 + 0.18 * Math.cos(u * 80);
          alpha = 0.56 * ripples * (1 - Math.max(0, (u - 0.88) / 0.08));
          color = '#DEC99D';
        } else {
          alpha = 0;
        }
        ctx.fillStyle = color;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.fillRect(x, 0, 1, h);
      } else {
        // Uranus faint icy ring
        const edge = Math.sin(u * Math.PI);
        ctx.fillStyle = '#A5F3FC';
        ctx.globalAlpha = edge * 0.28;
        ctx.fillRect(x, 0, 1, h);
      }
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates radial additive solar corona / glow texture.
 */
function createSunGlowTexture(withRays: boolean): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
    if (!withRays) {
      grad.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
      grad.addColorStop(0.18, 'rgba(255, 224, 140, 0.88)');
      grad.addColorStop(0.42, 'rgba(251, 146, 60, 0.34)');
      grad.addColorStop(0.72, 'rgba(234, 88, 12, 0.08)');
      grad.addColorStop(1.0, 'rgba(234, 88, 12, 0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(255, 238, 185, 0.42)');
      grad.addColorStop(0.35, 'rgba(251, 191, 36, 0.14)');
      grad.addColorStop(1.0, 'rgba(251, 146, 60, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    if (withRays) {
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 16; i++) {
        ctx.rotate((Math.PI * 2) / 16);
        const rayGrad = ctx.createLinearGradient(0, 0, cx, 0);
        const rayAlpha = i % 2 === 0 ? 0.18 : 0.09;
        rayGrad.addColorStop(0, `rgba(255, 240, 196, ${rayAlpha})`);
        rayGrad.addColorStop(0.65, `rgba(251, 191, 36, ${(rayAlpha * 0.25).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(cx, 0);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates soft translucent swirling wispy mist around primordial blue Earth
 * to accentuate axial spin without drawing any landmasses.
 */
function createPrimordialMistTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(4242);
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) {
      const cx = rand() * w;
      const cy = 24 + rand() * (h - 48);
      const rx = 20 + rand() * 58;
      const ry = 4 + rand() * 11;
      const alpha = 0.055 + rand() * 0.09;
      const draw = (ox: number) => {
        const g = ctx.createRadialGradient(ox, cy, 1, ox, cy, rx);
        g.addColorStop(0, `rgba(186, 230, 253, ${alpha.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(125, 211, 252, ${(alpha * 0.42).toFixed(3)})`);
        g.addColorStop(1, 'rgba(125, 211, 252, 0)');
        ctx.save();
        ctx.translate(ox, cy);
        ctx.rotate((rand() - 0.5) * 0.25);
        ctx.scale(1, ry / rx);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      draw(cx);
      if (cx - rx < 0) draw(cx + w);
      if (cx + rx > w) draw(cx - w);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp pinpoint star sprite.
 */
function createStarTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(224,242,254,0.82)');
    g.addColorStop(1, 'rgba(224,242,254,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tapered glowing hyperdrive warp streak texture (bright starlight head -> electric cyan tail).
 */
function createWarpStreakTexture(): THREE.CanvasTexture {
  const w = 16;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Horizontal cross-section glow (bright core tapering to edges)
    const lenGrad = ctx.createLinearGradient(0, 0, 0, h);
    lenGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    lenGrad.addColorStop(0.08, 'rgba(255, 255, 255, 1.0)');
    lenGrad.addColorStop(0.28, 'rgba(186, 230, 253, 0.92)');
    lenGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.36)');
    lenGrad.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
    ctx.fillStyle = lenGrad;
    ctx.fillRect(0, 0, w, h);

    // Mask edges horizontally so streaks have silky feathered sides
    ctx.globalCompositeOperation = 'destination-in';
    const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
    sideGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    sideGrad.addColorStop(0.32, 'rgba(255,255,255,0.85)');
    sideGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
    sideGrad.addColorStop(0.68, 'rgba(255,255,255,0.85)');
    sideGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = sideGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft glowing radial beacon halo for Earth in the distant solar system view.
 */
function createEarthBeaconTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const g = ctx.createRadialGradient(c, c, c * 0.45, c, c, c);
    g.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)');
    g.addColorStop(0.55, 'rgba(56, 189, 248, 0.34)');
    g.addColorStop(0.74, 'rgba(125, 211, 252, 0.55)');
    g.addColorStop(0.88, 'rgba(56, 189, 248, 0.14)');
    g.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a circular/inclined 3D orbital path LineLoop for a planet.
 */
function createOrbitLoopGeometry(planet: SolarPlanetSpec, segments = 128): THREE.BufferGeometry {
  const positions = new Float32Array(segments * 3);
  const sinInc = Math.sin(planet.inclinationRad);
  const cosInc = Math.cos(planet.inclinationRad);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * planet.orbitRadius;
    const zFlat = Math.sin(a) * planet.orbitRadius;
    positions[i * 3] = x;
    positions[i * 3 + 1] = zFlat * sinInc;
    positions[i * 3 + 2] = zFlat * cosInc;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

/**
 * Full-screen 3D Solar System -> Warp-Speed Fly-In -> Spinning Blue Earth opening experience.
 * Renders the Sun and all 9 orbiting planets from deep space, blasts into Earth at warp speed
 * with FOV stretch & hyperdrive star streaks, arrives at a pure spinning blue ocean sphere
 * pixel-aligned to the Atlas 3D globe, and seamlessly hands off to GlobeAssemblyCanvas.
 */
export function SolarSystemIntroCanvas({
  width,
  height,
  visualTheme,
  zoom3d,
  globeCenterOffset = { x: 0, y: 0 },
  featuresReady,
  onPhaseChange,
  onBeginHandoff,
  onComplete,
  onSkip,
}: SolarSystemIntroCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  const propsRef = useRef({
    width,
    height,
    visualTheme,
    zoom3d,
    globeCenterOffset,
    featuresReady,
    onPhaseChange,
    onBeginHandoff,
    onComplete,
    onSkip,
  });
  propsRef.current = {
    width,
    height,
    visualTheme,
    zoom3d,
    globeCenterOffset,
    featuresReady,
    onPhaseChange,
    onBeginHandoff,
    onComplete,
    onSkip,
  };

  // Escape key lets users skip the intro cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        propsRef.current.onSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    const outer = containerRef.current;
    if (!mount || !outer) return;

    let disposed = false;
    let frameId = 0;
    let handoffFired = false;
    let lastPhase: SolarIntroPhase | null = null;
    let elapsedMs = 0;
    let extraSpinSec = 0;
    let lastNow = performance.now();

    const capability = detectWebGLCapability();
    const isSoftwareGl = capability.isSoftwareGl;

    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    const glContext = capability.supported
      ? acquireWebGL2Context(canvas, {
          alpha: true,
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        })
      : null;

    // Lightweight 2D Canvas fallback if WebGL2 is unavailable
    if (!glContext) {
      mount.innerHTML = '';
      mount.appendChild(canvas);
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) {
        propsRef.current.onBeginHandoff();
        propsRef.current.onComplete();
        return;
      }

      const draw2dFallback = (progress: number, extraSec: number) => {
        const p = propsRef.current;
        const w = Math.max(1, p.width);
        const h = Math.max(1, p.height);
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

        const state = evaluateSolarSystemIntroFrame({
          progress,
          viewportWidth: w,
          viewportHeight: h,
          zoom3d: p.zoom3d,
          extraSpinSec: extraSec,
        });

        outer.setAttribute('data-solar-phase', state.phase);
        outer.setAttribute('data-solar-progress', state.progress.toFixed(3));
        outer.style.opacity = state.canvasOpacity.toFixed(4);
        if (state.phase !== lastPhase) {
          lastPhase = state.phase;
          p.onPhaseChange?.(state.phase);
        }

        ctx2d.fillStyle = '#03060E';
        ctx2d.fillRect(0, 0, w, h);

        const cx = w * 0.5;
        const cy = h * 0.5;
        if (state.phase !== 'earth-spin') {
          const sunScale = 1 + state.warpIntensity * 0.4;
          const sunGrad = ctx2d.createRadialGradient(cx, cy, 4, cx, cy, 70 * sunScale);
          sunGrad.addColorStop(0, '#FFFBE6');
          sunGrad.addColorStop(0.28, '#FBBF24');
          sunGrad.addColorStop(1, 'rgba(234,88,12,0)');
          ctx2d.fillStyle = sunGrad;
          ctx2d.beginPath();
          ctx2d.arc(cx, cy, 70 * sunScale, 0, Math.PI * 2);
          ctx2d.fill();

          const scale = Math.min(w, h) / 230;
          for (const planet of SOLAR_SYSTEM_PLANETS) {
            const pos = computePlanetPosition(planet, progress, extraSec);
            ctx2d.strokeStyle = planet.isEarth
              ? 'rgba(56,189,248,0.28)'
              : 'rgba(148,163,184,0.14)';
            ctx2d.lineWidth = 1;
            ctx2d.beginPath();
            ctx2d.ellipse(
              cx,
              cy,
              planet.orbitRadius * scale,
              planet.orbitRadius * scale * 0.42,
              0,
              0,
              Math.PI * 2
            );
            ctx2d.stroke();

            const px = cx + pos.x * scale;
            const py = cy + pos.z * scale * 0.42;
            ctx2d.fillStyle = planet.baseColor;
            ctx2d.beginPath();
            ctx2d.arc(px, py, Math.max(2.5, planet.radius * 2.2), 0, Math.PI * 2);
            ctx2d.fill();
          }
        } else {
          const r = Math.min(w, h) * 0.4 * Math.max(0.4, p.zoom3d);
          const gx = cx + (p.globeCenterOffset?.x ?? 0);
          const gy = h * 0.5 * 1.01 + (p.globeCenterOffset?.y ?? 0);
          const ocean = ctx2d.createRadialGradient(gx - r * 0.28, gy - r * 0.28, r * 0.06, gx, gy, r);
          ocean.addColorStop(0, '#1964B4');
          ocean.addColorStop(0.6, '#0A1A36');
          ocean.addColorStop(1, '#050A15');
          ctx2d.fillStyle = ocean;
          ctx2d.beginPath();
          ctx2d.arc(gx, gy, r, 0, Math.PI * 2);
          ctx2d.fill();
        }
      };

      const step2d = (now: number) => {
        if (disposed) return;
        const dt = Math.min(120, Math.max(4, now - lastNow));
        lastNow = now;
        const candidateProgress = Math.min(1, (elapsedMs + dt) / SOLAR_INTRO_DURATION_MS);
        if (candidateProgress >= HANDOFF_START_T && !propsRef.current.featuresReady) {
          extraSpinSec += dt / 1000;
          draw2dFallback(HANDOFF_START_T - 0.005, extraSpinSec);
          frameId = window.requestAnimationFrame(step2d);
          return;
        }
        elapsedMs += dt;
        const progress = Math.min(1, elapsedMs / SOLAR_INTRO_DURATION_MS);
        if (progress >= HANDOFF_START_T && !handoffFired) {
          handoffFired = true;
          propsRef.current.onBeginHandoff();
        }
        draw2dFallback(progress, extraSpinSec);
        if (progress < 1) {
          frameId = window.requestAnimationFrame(step2d);
        } else {
          propsRef.current.onComplete();
        }
      };

      draw2dFallback(0, 0);
      frameId = window.requestAnimationFrame(step2d);
      return () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
      };
    }

    // ---- Hardware / Software WebGL2 Three.js Solar System Renderer ----
    mount.innerHTML = '';
    mount.appendChild(canvas);

    const initW = Math.max(1, propsRef.current.width);
    const initH = Math.max(1, propsRef.current.height);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: glContext,
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    const spaceColor = new THREE.Color('#03060E');
    const lightAtlasBg = new THREE.Color('#DBE7F4');
    const darkAtlasBg = new THREE.Color('#070B14');
    const scratchBgColor = new THREE.Color();
    scene.background = spaceColor.clone();

    // Subtle procedural environment (kept very low so space planets never show studio softbox reflections)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.05;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(BASE_CAMERA_FOV_DEG, initW / initH, 0.15, 1600);
    scene.add(camera);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // ---- Lighting Rig ----
    const sunPointLight = new THREE.PointLight(0xfff1d6, 3.6, 680, 0.2);
    sunPointLight.position.set(0, 0, 0);
    scene.add(sunPointLight);

    // Clean upper-left directional sunlight matching GlobeAssemblyCanvas & ThreeEarthCanvas
    const keyFillLight = new THREE.DirectionalLight(0xeef6ff, 1.05);
    keyFillLight.position.set(-42, 34, 32);
    scene.add(keyFillLight);

    const cosmicHemi = new THREE.HemisphereLight(0x7cc4ff, 0x061024, 0.45);
    scene.add(cosmicHemi);

    // Track disposable resources
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // ---- 1. Deep-Space Starfield ----
    const starPositions = new Float32Array(STAR_COUNT * 3);
    const starColors = new Float32Array(STAR_COUNT * 3);
    const starRand = seededRand(8801);
    const tmpColor = new THREE.Color();
    for (let i = 0; i < STAR_COUNT; i++) {
      // Distribute across a vast celestial sphere, denser slightly near galactic plane
      const u = starRand() * 2 - 1;
      const biasedU = i < STAR_COUNT * 0.35 ? u * 0.28 : u;
      const theta = starRand() * Math.PI * 2;
      const r = 420 + starRand() * 380;
      const sinPhi = Math.sqrt(Math.max(0, 1 - biasedU * biasedU));
      starPositions[i * 3] = r * sinPhi * Math.cos(theta);
      starPositions[i * 3 + 1] = r * biasedU;
      starPositions[i * 3 + 2] = r * sinPhi * Math.sin(theta);

      const tintRoll = starRand();
      if (tintRoll < 0.28) tmpColor.set('#BAE6FD');
      else if (tintRoll < 0.48) tmpColor.set('#FEF3C7');
      else tmpColor.set('#F8FAFC');
      const brightness = 0.45 + starRand() * 0.55;
      starColors[i * 3] = tmpColor.r * brightness;
      starColors[i * 3 + 1] = tmpColor.g * brightness;
      starColors[i * 3 + 2] = tmpColor.b * brightness;
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starTex = track(createStarTexture());
    const starMat = track(
      new THREE.PointsMaterial({
        size: 2.6,
        map: starTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      })
    );
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.frustumCulled = false;
    scene.add(starPoints);

    // ---- 2. The Sun (Composite Group: animated plasma photosphere + inner/outer corona sprites) ----
    const sunGroup = new THREE.Group();
    const sunGeo = track(new THREE.SphereGeometry(SUN_RADIUS, 40, 32));
    const sunPlasmaMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vPos;
          varying vec3 vViewPos;
          void main() {
            vPos = normalize(position);
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = mvPos.xyz;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vPos;
          varying vec3 vViewPos;

          float hash3(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }

          float noise3(vec3 x) {
            vec3 i = floor(x);
            vec3 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
                  mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
                  mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }

          void main() {
            vec3 q = vPos * 4.5 + vec3(uTime * 0.18, -uTime * 0.12, uTime * 0.14);
            float n = noise3(q) * 0.62 + noise3(q * 2.2 - uTime * 0.24) * 0.38;
            vec3 viewDir = normalize(-vViewPos);
            float ndotv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);

            vec3 coreWhite = vec3(1.0, 0.98, 0.86);
            vec3 gold = vec3(1.0, 0.74, 0.24);
            vec3 deepOrange = vec3(0.95, 0.36, 0.08);

            vec3 surface = mix(deepOrange, gold, smoothstep(0.22, 0.78, n));
            surface = mix(surface, coreWhite, smoothstep(0.45, 0.98, ndotv * 0.85 + n * 0.28));
            gl_FragColor = vec4(surface * 1.15, 1.0);
          }
        `,
      })
    );
    const sunMesh = new THREE.Mesh(sunGeo, sunPlasmaMat);
    sunGroup.add(sunMesh);

    const sunInnerGlowTex = track(createSunGlowTexture(false));
    const sunInnerMat = track(
      new THREE.SpriteMaterial({
        map: sunInnerGlowTex,
        color: 0xffefc2,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const sunInnerSprite = new THREE.Sprite(sunInnerMat);
    sunInnerSprite.scale.setScalar(SUN_RADIUS * 4.8);
    sunGroup.add(sunInnerSprite);

    const sunRaysTex = track(createSunGlowTexture(true));
    const sunRaysMat = track(
      new THREE.SpriteMaterial({
        map: sunRaysTex,
        color: 0xffd27a,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const sunRaysSprite = new THREE.Sprite(sunRaysMat);
    sunRaysSprite.scale.setScalar(SUN_RADIUS * 8.2);
    sunGroup.add(sunRaysSprite);
    scene.add(sunGroup);

    // ---- 3. All 9 Orbiting Planets & Orbital Rings ----
    const sharedUnitSphere = track(new THREE.SphereGeometry(1, 28, 22));
    const earthSphereGeo = track(new THREE.SphereGeometry(EARTH_PLANET_SPEC.radius, 48, 36));
    const earthMistGeo = track(new THREE.SphereGeometry(EARTH_PLANET_SPEC.radius * 1.012, 40, 28));
    const earthInnerRimGeo = track(new THREE.SphereGeometry(EARTH_PLANET_SPEC.radius * 1.005, 40, 28));
    const earthOuterHaloGeo = track(new THREE.SphereGeometry(EARTH_PLANET_SPEC.radius * 1.18, 40, 28));

    const saturnRingTex = track(createPlanetRingTexture(true));
    const uranusRingTex = track(createPlanetRingTexture(false));
    const earthBeaconTex = track(createEarthBeaconTexture());

    interface PlanetRig {
      spec: SolarPlanetSpec;
      group: THREE.Group;
      spinMesh: THREE.Mesh;
      orbitLineMat: THREE.LineBasicMaterial;
      baseOrbitOpacity: number;
    }

    const planetRigs: PlanetRig[] = [];
    let earthMistMesh: THREE.Mesh | null = null;
    let earthMistMat: THREE.MeshStandardMaterial | null = null;
    let earthAtmoMat: THREE.ShaderMaterial | null = null;
    let earthHaloMat: THREE.ShaderMaterial | null = null;
    let earthBeaconMat: THREE.SpriteMaterial | null = null;
    let earthBeaconSprite: THREE.Sprite | null = null;
    let earthOceanMat: THREE.MeshStandardMaterial | null = null;

    for (const spec of SOLAR_SYSTEM_PLANETS) {
      // Orbit loop ring around Sun
      const orbitGeo = track(createOrbitLoopGeometry(spec, 144));
      const baseOrbitOpacity = spec.isEarth ? 0.36 : 0.14;
      const orbitLineMat = track(
        new THREE.LineBasicMaterial({
          color: spec.isEarth ? 0x38bdf8 : 0x94a3b8,
          transparent: true,
          opacity: baseOrbitOpacity,
          depthWrite: false,
        })
      );
      const orbitLoop = new THREE.LineLoop(orbitGeo, orbitLineMat);
      scene.add(orbitLoop);

      // Planet group
      const group = new THREE.Group();
      const tex = track(createPlanetTexture(spec, maxAnisotropy));

      let spinMesh: THREE.Mesh;
      if (spec.isEarth) {
        // Hero Earth: pure primordial blue ocean ball — matte-satin ocean (zero studio softbox glare!)
        const oceanMat = track(
          new THREE.MeshStandardMaterial({
            map: tex,
            color: 0xffffff,
            roughness: 0.62,
            metalness: 0.02,
            envMapIntensity: 0.04,
            emissive: new THREE.Color('#06152B'),
            emissiveIntensity: 0.42,
          })
        );
        earthOceanMat = oceanMat;
        spinMesh = new THREE.Mesh(earthSphereGeo, oceanMat);
        spinMesh.rotation.z = spec.axialTiltRad;
        group.add(spinMesh);

        // Subtle wispy translucent ocean mist rotating slightly faster for unmistakable 3D spin
        const mistTex = track(createPrimordialMistTexture());
        const mistMat = track(
          new THREE.MeshStandardMaterial({
            map: mistTex,
            transparent: true,
            opacity: 0.44,
            roughness: 0.92,
            metalness: 0.0,
            envMapIntensity: 0.02,
            depthWrite: false,
          })
        );
        earthMistMat = mistMat;
        earthMistMesh = new THREE.Mesh(earthMistGeo, mistMat);
        earthMistMesh.rotation.z = spec.axialTiltRad;
        group.add(earthMistMesh);

        // 1. Delicate surface-hugging Fresnel atmospheric limb sheen (FrontSide on R*1.005 — zero outer bubble!)
        earthAtmoMat = track(
          new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color('#38BDF8') },
              uIntensity: { value: 0.44 },
            },
            vertexShader: `
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vNormal = normalize(normalMatrix * normal);
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vViewPos = mvPos.xyz;
                gl_Position = projectionMatrix * mvPos;
              }
            `,
            fragmentShader: `
              uniform vec3 uColor;
              uniform float uIntensity;
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vec3 viewDir = normalize(-vViewPos);
                float rim = 1.0 - max(0.0, dot(viewDir, normalize(vNormal)));
                float glow = pow(rim, 3.4) * uIntensity;
                gl_FragColor = vec4(uColor, clamp(glow, 0.0, 0.72));
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.FrontSide,
          })
        );
        const innerRimMesh = new THREE.Mesh(earthInnerRimGeo, earthAtmoMat);
        group.add(innerRimMesh);

        // 2. Soft outer Rayleigh atmospheric scatter halo (BackSide fades smoothly to 0 at outer edge!)
        earthHaloMat = track(
          new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color('#38BDF8') },
              uIntensity: { value: 0.42 },
            },
            vertexShader: `
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vNormal = normalize(normalMatrix * normal);
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vViewPos = mvPos.xyz;
                gl_Position = projectionMatrix * mvPos;
              }
            `,
            fragmentShader: `
              uniform vec3 uColor;
              uniform float uIntensity;
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vec3 viewDir = normalize(-vViewPos);
                // On BackSide, -vNormal faces viewer at center & goes to 0 smoothly at the outer silhouette
                float radial = max(0.0, dot(viewDir, -normalize(vNormal)));
                float glow = pow(radial, 3.8) * uIntensity;
                gl_FragColor = vec4(uColor, clamp(glow, 0.0, 0.55));
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.BackSide,
          })
        );
        const outerHaloMesh = new THREE.Mesh(earthOuterHaloGeo, earthHaloMat);
        group.add(outerHaloMesh);

        // Soft glowing sapphire locator halo around Earth during the distant solar system establishing view
        earthBeaconMat = track(
          new THREE.SpriteMaterial({
            map: earthBeaconTex,
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        earthBeaconSprite = new THREE.Sprite(earthBeaconMat);
        earthBeaconSprite.scale.setScalar(spec.radius * 4.4);
        group.add(earthBeaconSprite);
      } else {
        const mat = track(
          new THREE.MeshStandardMaterial({
            map: tex,
            color: 0xffffff,
            roughness: 0.78,
            metalness: 0.02,
            envMapIntensity: 0.04,
            emissive: new THREE.Color(spec.secondaryColor),
            emissiveIntensity: 0.18,
          })
        );
        spinMesh = new THREE.Mesh(sharedUnitSphere, mat);
        spinMesh.scale.setScalar(spec.radius);
        spinMesh.rotation.z = spec.axialTiltRad;
        group.add(spinMesh);

        // Iconic Saturn & Uranus ring systems
        if (spec.hasRings && spec.ringInnerFactor && spec.ringOuterFactor) {
          const innerR = spec.radius * spec.ringInnerFactor;
          const outerR = spec.radius * spec.ringOuterFactor;
          const ringGeo = track(new THREE.RingGeometry(innerR, outerR, 64));
          // Remap ring UVs radially from 0 (inner) -> 1 (outer) so radial band texture wraps cleanly
          const posAttr = ringGeo.attributes.position;
          const uvAttr = ringGeo.attributes.uv;
          for (let i = 0; i < posAttr.count; i++) {
            const vx = posAttr.getX(i);
            const vy = posAttr.getY(i);
            const dist = Math.hypot(vx, vy);
            const radialU = (dist - innerR) / Math.max(0.0001, outerR - innerR);
            uvAttr.setXY(i, radialU, 0.5);
          }
          uvAttr.needsUpdate = true;

          const ringMat = track(
            new THREE.MeshStandardMaterial({
              map: spec.id === 'saturn' ? saturnRingTex : uranusRingTex,
              color: 0xffffff,
              transparent: true,
              opacity: spec.id === 'saturn' ? 0.92 : 0.45,
              roughness: 0.8,
              metalness: 0.02,
              envMapIntensity: 0.04,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          );
          const ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.x = Math.PI * 0.5;
          ringMesh.rotation.y = spec.axialTiltRad;
          group.add(ringMesh);
        }
      }

      scene.add(group);
      planetRigs.push({
        spec,
        group,
        spinMesh,
        orbitLineMat,
        baseOrbitOpacity,
      });
    }

    // ---- 4. Camera-Space 3D Warp-Speed Hyperdrive Streak Ribbons (InstancedMesh) ----
    interface WarpStreakSeed {
      angle: number;
      radial: number;
      z: number;
      speed: number;
      thickness: number;
    }
    const warpRand = seededRand(9907);
    const warpSeeds: WarpStreakSeed[] = [];
    const warpStreakTex = track(createWarpStreakTexture());
    // Plane lies in YZ-like ribbon aligned along Z, rotated radially around camera forward axis (-Z)
    const warpQuadGeo = track(new THREE.PlaneGeometry(1, 1));
    // Orient plane so local +Y maps along +Z (travel axis) and width faces radially inward toward camera center
    warpQuadGeo.rotateX(Math.PI * 0.5);

    const warpMat = track(
      new THREE.MeshBasicMaterial({
        map: warpStreakTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    const warpInstanced = new THREE.InstancedMesh(warpQuadGeo, warpMat, WARP_STREAK_COUNT);
    warpInstanced.frustumCulled = false;
    warpInstanced.visible = false;

    const _streakColor = new THREE.Color();
    for (let i = 0; i < WARP_STREAK_COUNT; i++) {
      const angle = warpRand() * Math.PI * 2;
      // Ring tunnel around center so Earth stays unobstructed dead-center while hyperdrive streaks rocket past!
      const radial = 3.8 + Math.pow(warpRand(), 0.75) * 24.0;
      const z = -4.0 - warpRand() * 84.0;
      const speed = 0.78 + warpRand() * 0.85;
      const thickness = 0.14 + warpRand() * 0.22;
      warpSeeds.push({ angle, radial, z, speed, thickness });

      const roll = warpRand();
      if (roll < 0.52) _streakColor.set('#BAE6FD');
      else if (roll < 0.82) _streakColor.set('#FFFFFF');
      else _streakColor.set('#38BDF8');
      warpInstanced.setColorAt(i, _streakColor);
    }
    if (warpInstanced.instanceColor) warpInstanced.instanceColor.needsUpdate = true;
    camera.add(warpInstanced);

    // Pre-allocated scratch helpers (zero GC inside animation loop)
    const _lookTarget = new THREE.Vector3();
    const _dummyPos = new THREE.Vector3();
    const _dummyScale = new THREE.Vector3();
    const _dummyQuat = new THREE.Quaternion();
    const _dummyMat = new THREE.Matrix4();
    const _zAxis = new THREE.Vector3(0, 0, 1);

    const _lightEarthTint = new THREE.Color('#CBE1F6');
    const _darkEarthBaseTint = new THREE.Color('#FFFFFF');
    const _darkAtlasHandoffTint = new THREE.Color('#7FA0C6');
    const _lightEmissive = new THREE.Color('#5A92C6');
    const _darkEmissive = new THREE.Color('#06152B');
    const _darkHandoffEmissive = new THREE.Color('#081326');

    let lastW = initW;
    let lastH = initH;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function renderFrame(progress: number, dtSec: number, extraSec: number) {
      const p = propsRef.current;
      const w = Math.max(1, p.width);
      const h = Math.max(1, p.height);
      if (w !== lastW || h !== lastH) {
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        renderer.setSize(w, h, false);
      }

      const state = evaluateSolarSystemIntroFrame({
        progress,
        viewportWidth: w,
        viewportHeight: h,
        zoom3d: p.zoom3d,
        extraSpinSec: extraSec,
      });

      if (outer) {
        outer.setAttribute('data-solar-phase', state.phase);
        outer.setAttribute('data-solar-progress', state.progress.toFixed(3));
        outer.style.opacity = state.canvasOpacity.toFixed(4);
      }
      if (state.phase !== lastPhase) {
        lastPhase = state.phase;
        p.onPhaseChange?.(state.phase);
      }

      const elapsedSec = (progress * SOLAR_INTRO_DURATION_MS) / 1000 + extraSec;

      // Animate Sun plasma & gentle corona spin
      sunPlasmaMat.uniforms.uTime.value = elapsedSec;
      sunRaysMat.rotation = elapsedSec * 0.08;

      // Update all 9 orbiting planets
      for (let i = 0; i < planetRigs.length; i++) {
        const rig = planetRigs[i];
        const pos = computePlanetPosition(rig.spec, progress, extraSec);
        rig.group.position.set(pos.x, pos.y, pos.z);
        rig.orbitLineMat.opacity = rig.baseOrbitOpacity * state.orbitLinesOpacity;

        if (rig.spec.isEarth) {
          // Earth visibly spins on its axis when we arrive!
          rig.spinMesh.rotation.y = state.earthSpinRad;
          if (earthMistMesh) {
            earthMistMesh.rotation.y = state.earthSpinRad * 1.18 + 0.4;
          }
        } else {
          rig.spinMesh.rotation.y = elapsedSec * rig.spec.spinSpeed;
        }
      }

      // Subtle glowing locator halo around Earth during the distant solar system establishing view
      if (earthBeaconSprite && earthBeaconMat) {
        earthBeaconMat.opacity = state.earthBeaconOpacity * 0.62;
        const pulseScale = EARTH_PLANET_SPEC.radius * (4.1 + Math.sin(elapsedSec * 3.8) * 0.25);
        earthBeaconSprite.scale.setScalar(pulseScale);
      }

      // Update camera position, target, warp FOV stretch, and exact pixel-center view offset for handoff
      camera.position.set(state.cameraPos.x, state.cameraPos.y, state.cameraPos.z);
      _lookTarget.set(state.cameraTarget.x, state.cameraTarget.y, state.cameraTarget.z);
      camera.lookAt(_lookTarget);
      camera.fov = state.fovDeg;

      // Blend exact viewport pixel center offset during earth-spin so handoff to GlobeAssemblyCanvas is sub-pixel exact
      const offsetBlend = smootherStep(Math.max(0, Math.min(1, (progress - 0.70) / 0.16)));
      const dxPx = (p.globeCenterOffset?.x ?? 0) * offsetBlend;
      const dyPx = (h * 0.005 + (p.globeCenterOffset?.y ?? 0)) * offsetBlend;
      if (Math.abs(dxPx) > 0.05 || Math.abs(dyPx) > 0.05) {
        camera.setViewOffset(w, h, -dxPx, -dyPx, w, h);
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();

      // Update camera-space 3D hyperdrive warp streak ribbons
      if (state.warpIntensity > 0.005) {
        warpInstanced.visible = true;
        warpMat.opacity = Math.min(0.95, Math.pow(state.warpIntensity, 0.7) * 0.96);
        const travelSpeed = (58 + state.warpIntensity * 290) * Math.max(0.004, dtSec);
        const streakLen = 3.5 + state.warpIntensity * 26.0;

        for (let i = 0; i < WARP_STREAK_COUNT; i++) {
          const seed = warpSeeds[i];
          seed.z += travelSpeed * seed.speed;
          if (seed.z > -0.8) {
            seed.z = -84.0 - (seed.z % 14.0);
          }
          const x = Math.cos(seed.angle) * seed.radial;
          const y = Math.sin(seed.angle) * seed.radial;
          const len = streakLen * seed.speed;
          _dummyPos.set(x, y, seed.z - len * 0.5);
          // Rotate each ribbon around camera Z-axis so its broad face points tangentially toward viewer
          _dummyQuat.setFromAxisAngle(_zAxis, seed.angle + Math.PI * 0.5);
          _dummyScale.set(seed.thickness * (0.7 + state.warpIntensity * 0.65), 1, len);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          warpInstanced.setMatrixAt(i, _dummyMat);
        }
        warpInstanced.instanceMatrix.needsUpdate = true;
      } else {
        warpInstanced.visible = false;
        warpMat.opacity = 0;
      }

      // Smoothly match ocean luminance & backdrop near handoff so GlobeAssemblyCanvas crossfade is invisible
      if (p.visualTheme === 'light') {
        scratchBgColor.copy(spaceColor).lerp(lightAtlasBg, state.themeBackdropBlend);
        scene.background = scratchBgColor;
        starMat.opacity = 0.92 * (1 - state.themeBackdropBlend);
        if (earthOceanMat) {
          earthOceanMat.color.copy(_darkEarthBaseTint).lerp(_lightEarthTint, state.themeBackdropBlend);
          earthOceanMat.emissive.copy(_darkEmissive).lerp(_lightEmissive, state.themeBackdropBlend);
          earthOceanMat.emissiveIntensity = 0.42 + state.themeBackdropBlend * 0.45;
        }
        if (earthMistMat) {
          earthMistMat.opacity = 0.44 * (1 - state.themeBackdropBlend * 0.8);
        }
        if (earthAtmoMat) {
          earthAtmoMat.uniforms.uIntensity.value = 0.44 * (1 - state.themeBackdropBlend * 0.55);
        }
        if (earthHaloMat) {
          earthHaloMat.uniforms.uIntensity.value = 0.42 * (1 - state.themeBackdropBlend * 0.45);
        }
      } else {
        scratchBgColor.copy(spaceColor).lerp(darkAtlasBg, state.themeBackdropBlend * 0.9);
        scene.background = scratchBgColor;
        starMat.opacity = 0.92;
        // Gently deepen ocean tone into GlobeAssemblyCanvas's dark nocturnal sapphire ocean (#132744 -> #0A162B)
        if (earthOceanMat) {
          earthOceanMat.color
            .copy(_darkEarthBaseTint)
            .lerp(_darkAtlasHandoffTint, state.themeBackdropBlend * 0.65);
          earthOceanMat.emissive
            .copy(_darkEmissive)
            .lerp(_darkHandoffEmissive, state.themeBackdropBlend);
        }
        if (earthMistMat) {
          earthMistMat.opacity = 0.44 * (1 - state.themeBackdropBlend * 0.72);
        }
      }

      renderer.render(scene, camera);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      // Clamp dt generously for software WebGL so animation progresses reliably without huge leaps
      const maxDtMs = isSoftwareGl ? 220 : 80;
      const dtMs = Math.min(maxDtMs, Math.max(8, now - lastNow));
      lastNow = now;

      const candidateProgress = Math.min(1, (elapsedMs + dtMs) / SOLAR_INTRO_DURATION_MS);

      // If we reached handoff point while world GeoJSON is still downloading,
      // keep Earth peacefully spinning as a bare blue ball until features arrive!
      if (candidateProgress >= HANDOFF_START_T && !propsRef.current.featuresReady) {
        extraSpinSec += dtMs / 1000;
        renderFrame(HANDOFF_START_T - 0.005, dtMs / 1000, extraSpinSec);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = window.requestAnimationFrame(tick);
        return;
      }

      elapsedMs += dtMs;
      const progress = Math.min(1, elapsedMs / SOLAR_INTRO_DURATION_MS);

      if (progress >= HANDOFF_START_T && !handoffFired) {
        handoffFired = true;
        propsRef.current.onBeginHandoff();
      }

      renderFrame(progress, dtMs / 1000, extraSpinSec);

      if (progress < 1) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = window.requestAnimationFrame(tick);
      } else {
        propsRef.current.onComplete();
      }
    }

    // Draw initial establishing solar system vista immediately on mount
    renderFrame(0, 0.016, 0);
    if (isSoftwareGl) afterDraw(tick);
    else frameId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      for (let i = 0; i < disposables.length; i++) {
        disposables[i].dispose();
      }
      envRT.dispose();
      renderer.dispose();
      try {
        glContext.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // Ignore context loss errors on cleanup
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="solar-system-intro"
      data-solar-phase="orbiting"
      data-solar-progress="0.000"
      data-planet-count={String(SOLAR_SYSTEM_PLANETS.length)}
      className="absolute inset-0 z-[28] overflow-hidden bg-[#03060E] will-change-[opacity]"
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <div ref={mountRef} aria-hidden="true" className="h-full w-full" />

      {/* Quiet, accessible Skip Intro button (solid translucent fill — zero backdrop-blur over WebGL) */}
      <button
        type="button"
        onClick={onSkip}
        aria-label="Skip solar system intro"
        data-testid="skip-solar-intro"
        className="fixed bottom-5 right-5 z-[32] flex items-center gap-1.5 rounded-full border border-white/15 bg-[#070B14]/80 px-3.5 py-1.5 text-xs font-medium tracking-wide text-slate-200 transition-colors hover:border-sky-400/50 hover:bg-[#0D1628]/90 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <span>Skip Intro</span>
      </button>
    </div>
  );
}
