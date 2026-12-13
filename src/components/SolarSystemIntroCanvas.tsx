import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { VisualTheme } from '../types/atlas';
import { createSmoothStudioEnvTexture } from '../utils/studioEnv';
import {
  BASE_CAMERA_FOV_DEG,
  EARTH_PLANET_SPEC,
  HANDOFF_START_T,
  MOON_RADIUS,
  SOLAR_INTRO_DURATION_MS,
  SOLAR_SYSTEM_PLANETS,
  computePlanetPosition,
  evaluateSolarSystemIntroFrame,
  getSolarIntroThemePalette,
  smootherStep,
  type SolarIntroPhase,
  type SolarIntroThemePalette,
  type SolarPlanetSpec,
} from '../utils/solarSystemIntro';
import { acquireWebGL2Context, detectWebGLCapability } from '../utils/webglSupport';
import { detectThermalPerformanceProfile, scaleSegments } from '../utils/devicePerformance';
import { LANDING_AVIATION_ROUTES } from '../data/globalFlows';

export interface SolarSystemIntroCanvasProps {
  width: number;
  height: number;
  visualTheme: VisualTheme;
  zoom3d: number;
  globeCenterOffset?: { x: number; y: number };
  featuresReady: boolean;
  destinationLabel?: string | null;
  onPhaseChange?: (phase: SolarIntroPhase) => void;
  onBeginHandoff: () => void;
  onComplete: () => void;
  onSkip: () => void;
}

const SUN_RADIUS = 6.4;
const WARP_STREAK_COUNT = 260;
const STAR_COUNT = 1900;
const ASTEROID_COUNT = 340;
const TRAIL_SEGMENTS = 54;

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
 * Earth is rendered as a pure primordial blue ocean ball (no continents yet — they plug on next!)
 * calibrated to the active Light or Dark visual theme, with deep bathymetric currents & delicate meridians.
 */
function createPlanetTexture(
  planet: SolarPlanetSpec,
  maxAnisotropy: number,
  palette: SolarIntroThemePalette,
  textureScale = 1
): THREE.CanvasTexture {
  const s = Math.max(0.5, Math.min(1, textureScale));
  const w = planet.isEarth ? 1024 : 320;
  const h = planet.isEarth ? 512 : 160;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * s);
  canvas.height = Math.round(h * s);
  const ctx = canvas.getContext('2d');
  const rand = seededRand(planet.order * 9173 + 41);

  if (ctx) {
    if (s !== 1) ctx.scale(s, s);
    if (planet.isEarth) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      const stops = palette.earthOceanStops;
      grad.addColorStop(0.0, stops[0]);
      grad.addColorStop(0.18, stops[1]);
      grad.addColorStop(0.42, stops[2]);
      grad.addColorStop(0.5, stops[3]);
      grad.addColorStop(0.58, stops[4]);
      grad.addColorStop(0.82, stops[5]);
      grad.addColorStop(1.0, stops[6]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Rich bathymetric abyssal basins & mid-ocean ridges (seamless horizontal wrap)
      for (let i = 0; i < 82; i++) {
        const cy = 24 + rand() * (h - 48);
        const cx = rand() * w;
        const rx = 46 + rand() * 130;
        const ry = 10 + rand() * 26;
        const isBright = rand() > 0.44;
        const alpha = (palette.isLight ? 0.12 : 0.095) + rand() * 0.13;
        const drawSpot = (ox: number) => {
          const g = ctx.createRadialGradient(ox, cy, 2, ox, cy, rx);
          if (isBright) {
            g.addColorStop(0, `rgba(${palette.earthCurrentBrightRgb}, ${alpha.toFixed(3)})`);
            g.addColorStop(0.58, `rgba(${palette.earthCurrentBrightRgb}, ${(alpha * 0.42).toFixed(3)})`);
            g.addColorStop(1, `rgba(${palette.earthCurrentBrightRgb}, 0)`);
          } else {
            g.addColorStop(0, `rgba(${palette.earthCurrentDarkRgb}, ${(alpha * 1.15).toFixed(3)})`);
            g.addColorStop(1, `rgba(${palette.earthCurrentDarkRgb}, 0)`);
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

      // Fine equatorial gyre current filaments & sunlit bathymetric wave streams
      ctx.save();
      for (let i = 0; i < 34; i++) {
        const gyY = h * (0.18 + rand() * 0.64);
        const gyX = rand() * w;
        const gyLen = 58 + rand() * 140;
        const gyAmp = 3.5 + rand() * 7.5;
        const gyAlpha = (palette.isLight ? 0.085 : 0.075) + rand() * 0.06;
        ctx.strokeStyle = `rgba(${palette.earthCurrentBrightRgb}, ${gyAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.1 + rand() * 1.4;
        const drawStream = (ox: number) => {
          ctx.beginPath();
          ctx.moveTo(ox, gyY);
          ctx.bezierCurveTo(
            ox + gyLen * 0.33,
            gyY - gyAmp,
            ox + gyLen * 0.66,
            gyY + gyAmp,
            ox + gyLen,
            gyY
          );
          ctx.stroke();
        };
        drawStream(gyX);
        if (gyX + gyLen > w) drawStream(gyX - w);
      }
      ctx.restore();

      // Subtle polar glacial sea sheen
      const northCap = ctx.createLinearGradient(0, 0, 0, h * 0.11);
      northCap.addColorStop(0, palette.isLight ? 'rgba(240, 249, 255, 0.42)' : 'rgba(186, 230, 253, 0.24)');
      northCap.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = northCap;
      ctx.fillRect(0, 0, w, h * 0.11);

      const southCap = ctx.createLinearGradient(0, h, 0, h * 0.89);
      southCap.addColorStop(0, palette.isLight ? 'rgba(240, 249, 255, 0.36)' : 'rgba(186, 230, 253, 0.20)');
      southCap.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = southCap;
      ctx.fillRect(0, h * 0.89, w, h * 0.11);

      // Delicate translucent cartographic graticule lines so Earth's natural rotation is unmistakably legible
      ctx.strokeStyle = palette.earthGraticuleRgba;
      ctx.lineWidth = 1.25;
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
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, planet.secondaryColor);
      grad.addColorStop(0.5, planet.baseColor);
      grad.addColorStop(1, planet.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const bandCount = planet.id === 'jupiter' ? 20 : 14;
      for (let b = 0; b < bandCount; b++) {
        const y = (b / bandCount) * h;
        const bh = (h / bandCount) * (0.55 + rand() * 0.82);
        ctx.fillStyle =
          b % 3 === 0 ? planet.accentColor : b % 2 === 0 ? planet.secondaryColor : planet.baseColor;
        ctx.globalAlpha = 0.26 + rand() * 0.38;
        ctx.fillRect(0, y, w, bh);
      }
      ctx.globalAlpha = 1;

      if (planet.id === 'jupiter') {
        // Turbulent jet-stream eddies
        for (let e = 0; e < 24; e++) {
          const ex = rand() * w;
          const ey = 24 + rand() * (h - 48);
          const er = 8 + rand() * 18;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.scale(2.4, 0.55);
          const eg = ctx.createRadialGradient(0, 0, 1, 0, 0, er);
          eg.addColorStop(0, e % 2 === 0 ? 'rgba(246, 226, 200, 0.42)' : 'rgba(154, 82, 42, 0.35)');
          eg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(0, 0, er, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // Iconic Great Red Spot
        ctx.save();
        ctx.translate(w * 0.62, h * 0.63);
        ctx.scale(1.7, 1);
        const spot = ctx.createRadialGradient(0, 0, 1, 0, 0, 15);
        spot.addColorStop(0, '#D95D32');
        spot.addColorStop(0.58, '#B1421E');
        spot.addColorStop(0.84, 'rgba(242, 206, 174, 0.52)');
        spot.addColorStop(1, 'rgba(169, 65, 33, 0)');
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (planet.id === 'mars') {
      ctx.fillStyle = planet.baseColor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 52; i++) {
        const x = rand() * w;
        const y = 16 + rand() * (h - 32);
        const r = 7 + rand() * 26;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(98, 28, 12, 0.48)' : 'rgba(248, 176, 128, 0.34)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Valles Marineris equatorial canyon scar & darker basaltic Syrtis Major basin
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 18, 8, 0.56)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.53);
      ctx.bezierCurveTo(w * 0.34, h * 0.50, w * 0.44, h * 0.56, w * 0.54, h * 0.54);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 176, 128, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.515);
      ctx.bezierCurveTo(w * 0.34, h * 0.485, w * 0.44, h * 0.545, w * 0.54, h * 0.525);
      ctx.stroke();
      ctx.restore();

      const northIce = ctx.createLinearGradient(0, 0, 0, 12);
      northIce.addColorStop(0, 'rgba(248, 250, 252, 0.92)');
      northIce.addColorStop(0.65, 'rgba(248, 250, 252, 0.55)');
      northIce.addColorStop(1, 'rgba(248, 250, 252, 0)');
      ctx.fillStyle = northIce;
      ctx.fillRect(0, 0, w, 12);

      const southIce = ctx.createLinearGradient(0, h, 0, h - 10);
      southIce.addColorStop(0, 'rgba(248, 250, 252, 0.88)');
      southIce.addColorStop(0.65, 'rgba(248, 250, 252, 0.48)');
      southIce.addColorStop(1, 'rgba(248, 250, 252, 0)');
      ctx.fillStyle = southIce;
      ctx.fillRect(0, h - 10, w, 10);
    } else if (planet.id === 'venus') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#B97E3C');
      grad.addColorStop(0.35, '#E9C689');
      grad.addColorStop(0.65, '#F7DBA2');
      grad.addColorStop(1, '#B97E3C');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) {
        const y = 12 + rand() * (h - 24);
        ctx.fillStyle = i % 2 === 0 ? '#FEF3C7' : '#B45309';
        ctx.globalAlpha = 0.16 + rand() * 0.16;
        ctx.fillRect(0, y, w, 5 + rand() * 12);
      }
      ctx.globalAlpha = 1;
    } else if (planet.id === 'neptune' || planet.id === 'uranus') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, planet.secondaryColor);
      grad.addColorStop(0.5, planet.baseColor);
      grad.addColorStop(1, planet.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        const y = 12 + rand() * (h - 24);
        ctx.fillStyle = planet.accentColor;
        ctx.globalAlpha = 0.16 + rand() * 0.18;
        ctx.fillRect(0, y, w, 3 + rand() * 7);
      }
      ctx.globalAlpha = 1;
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, planet.secondaryColor);
      grad.addColorStop(0.5, planet.baseColor);
      grad.addColorStop(1, planet.secondaryColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) {
        const x = rand() * w;
        const y = 10 + rand() * (h - 20);
        const r = 4 + rand() * 15;
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        g.addColorStop(0, i % 3 === 0 ? planet.accentColor : planet.secondaryColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.36;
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
 * Generates a subtle procedural ocean-current wave bump map for hero Earth so sunlight
 * catches realistic water micro-texture across the spinning blue globe.
 */
function createOceanBumpTexture(maxAnisotropy: number, textureScale = 1): THREE.CanvasTexture {
  const s = Math.max(0.5, Math.min(1, textureScale));
  const w = Math.round(512 * s);
  const h = Math.round(256 * s);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(7331);
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    const waveCount = Math.round(160 * (0.6 + 0.4 * s));
    for (let i = 0; i < waveCount; i++) {
      const cx = rand() * w;
      const cy = 12 * s + rand() * (h - 24 * s);
      const rx = (18 + rand() * 54) * s;
      const ry = (3 + rand() * 9) * s;
      const bright = rand() > 0.5 ? 205 : 65;
      const alpha = 0.14 + rand() * 0.18;
      const draw = (ox: number) => {
        const g = ctx.createRadialGradient(ox, cy, 1, ox, cy, rx);
        g.addColorStop(0, `rgba(${bright},${bright},${bright},${alpha.toFixed(3)})`);
        g.addColorStop(1, `rgba(${bright},${bright},${bright},0)`);
        ctx.save();
        ctx.translate(ox, cy);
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
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a natural, photorealistic cratered lunar albedo texture for Earth's orbiting Moon.
 */
function createMoonTexture(maxAnisotropy: number, textureScale = 1): THREE.CanvasTexture {
  const s = Math.max(0.5, Math.min(1, textureScale));
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * s);
  canvas.height = Math.round(h * s);
  const ctx = canvas.getContext('2d');
  const rand = seededRand(1969);
  if (ctx) {
    if (s !== 1) ctx.scale(s, s);
    // Soft warm-silver lunar regolith base gradient
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#C7CBD2');
    baseGrad.addColorStop(0.5, '#B8BEC8');
    baseGrad.addColorStop(1, '#AEB5C0');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Broad diffused basaltic maria (seas)
    for (let i = 0; i < 32; i++) {
      const x = rand() * w;
      const y = 24 + rand() * (h - 48);
      const rx = 24 + rand() * 58;
      const ry = 16 + rand() * 34;
      const alpha = 0.14 + rand() * 0.22;
      const drawMare = (ox: number) => {
        ctx.save();
        ctx.translate(ox, y);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        g.addColorStop(0, `rgba(92, 99, 112, ${alpha.toFixed(3)})`);
        g.addColorStop(0.6, `rgba(104, 111, 124, ${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, 'rgba(104, 111, 124, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawMare(x);
      if (x - rx < 0) drawMare(x + w);
      if (x + rx > w) drawMare(x - w);
    }

    // Subtle dusty regolith grain & highland mottling
    for (let i = 0; i < 140; i++) {
      const x = rand() * w;
      const y = 10 + rand() * (h - 20);
      const r = 3 + rand() * 14;
      const light = rand() > 0.45;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
      g.addColorStop(0, light ? 'rgba(226, 232, 240, 0.16)' : 'rgba(71, 85, 105, 0.14)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Softly shaded lunar impact craters with diffused basin floors and delicate sunlit rims
    for (let i = 0; i < 65; i++) {
      const x = rand() * w;
      const y = 16 + rand() * (h - 32);
      const r = 2.5 + Math.pow(rand(), 1.8) * 11;
      const cg = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r);
      cg.addColorStop(0, 'rgba(84, 92, 106, 0.22)');
      cg.addColorStop(0.72, 'rgba(100, 108, 122, 0.18)');
      cg.addColorStop(0.92, 'rgba(232, 238, 246, 0.24)');
      cg.addColorStop(1, 'rgba(232, 238, 246, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iconic bright Tycho & Copernicus radial lunar ejecta rays
    const rayCraters = [
      { x: w * 0.36, y: h * 0.72, len: 42, rays: 9 },
      { x: w * 0.68, y: h * 0.44, len: 34, rays: 7 },
    ];
    for (const rc of rayCraters) {
      ctx.save();
      ctx.translate(rc.x, rc.y);
      for (let k = 0; k < rc.rays; k++) {
        const ang = (k / rc.rays) * Math.PI * 2 + (k % 2) * 0.22;
        const rLen = rc.len * (0.65 + (k % 3) * 0.18);
        const rg = ctx.createLinearGradient(0, 0, Math.cos(ang) * rLen, Math.sin(ang) * rLen);
        rg.addColorStop(0, 'rgba(241, 245, 249, 0.34)');
        rg.addColorStop(0.45, 'rgba(226, 232, 240, 0.12)');
        rg.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.strokeStyle = rg;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * rLen, Math.sin(ang) * rLen);
        ctx.stroke();
      }
      ctx.restore();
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
      const u = x / (w - 1);
      if (isSaturn) {
        let alpha = 0;
        let color = '#E7D4AB';
        if (u < 0.14) {
          alpha = (u / 0.14) * 0.30;
          color = '#B9A481';
        } else if (u < 0.56) {
          const ripples = 0.82 + 0.18 * Math.sin(u * 105);
          alpha = (0.72 + 0.18 * Math.sin(u * 38)) * ripples;
          color = '#F6E8C4';
        } else if (u < 0.64) {
          alpha = 0.05;
          color = '#6E5E49';
        } else if (u < 0.96) {
          const ripples = 0.84 + 0.16 * Math.cos(u * 86);
          alpha = 0.60 * ripples * (1 - Math.max(0, (u - 0.88) / 0.08));
          color = '#E2CDA1';
        } else {
          alpha = 0;
        }
        ctx.fillStyle = color;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.fillRect(x, 0, 1, h);
      } else {
        const edge = Math.sin(u * Math.PI);
        ctx.fillStyle = '#A5F3FC';
        ctx.globalAlpha = edge * 0.32;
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
 * Generates radial solar corona / rays texture calibrated for Light or Dark mode.
 */
function createSunGlowTexture(withRays: boolean, isLight: boolean): THREE.CanvasTexture {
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
      if (isLight) {
        grad.addColorStop(0.0, 'rgba(255, 252, 232, 0.98)');
        grad.addColorStop(0.22, 'rgba(251, 191, 36, 0.72)');
        grad.addColorStop(0.48, 'rgba(245, 158, 11, 0.24)');
        grad.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
      } else {
        grad.addColorStop(0.0, 'rgba(255, 254, 240, 1.0)');
        grad.addColorStop(0.16, 'rgba(255, 228, 150, 0.92)');
        grad.addColorStop(0.38, 'rgba(251, 146, 60, 0.40)');
        grad.addColorStop(0.68, 'rgba(234, 88, 12, 0.11)');
        grad.addColorStop(1.0, 'rgba(234, 88, 12, 0.0)');
      }
    } else {
      grad.addColorStop(0.0, isLight ? 'rgba(251, 191, 36, 0.36)' : 'rgba(255, 242, 198, 0.48)');
      grad.addColorStop(0.35, 'rgba(251, 191, 36, 0.16)');
      grad.addColorStop(1.0, 'rgba(251, 146, 60, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    if (withRays) {
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 20; i++) {
        ctx.rotate((Math.PI * 2) / 20);
        const rayGrad = ctx.createLinearGradient(0, 0, cx, 0);
        const rayAlpha = i % 2 === 0 ? 0.18 : 0.09;
        rayGrad.addColorStop(0, `rgba(253, 224, 71, ${rayAlpha})`);
        rayGrad.addColorStop(0.62, `rgba(245, 158, 11, ${(rayAlpha * 0.28).toFixed(3)})`);
        rayGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, -2.8);
        ctx.lineTo(cx, 0);
        ctx.lineTo(0, 2.8);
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
 * Generates a sleek horizontal anamorphic solar flare streak texture.
 */
function createAnamorphicFlareTexture(isLight: boolean): THREE.CanvasTexture {
  const w = 256;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const hGrad = ctx.createLinearGradient(0, 0, w, 0);
    if (isLight) {
      hGrad.addColorStop(0.0, 'rgba(251, 191, 36, 0)');
      hGrad.addColorStop(0.28, 'rgba(253, 224, 71, 0.24)');
      hGrad.addColorStop(0.5, 'rgba(255, 255, 245, 0.72)');
      hGrad.addColorStop(0.72, 'rgba(253, 224, 71, 0.24)');
      hGrad.addColorStop(1.0, 'rgba(251, 191, 36, 0)');
    } else {
      hGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0)');
      hGrad.addColorStop(0.22, 'rgba(251, 191, 36, 0.25)');
      hGrad.addColorStop(0.42, 'rgba(255, 238, 185, 0.68)');
      hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.98)');
      hGrad.addColorStop(0.58, 'rgba(255, 238, 185, 0.68)');
      hGrad.addColorStop(0.78, 'rgba(251, 191, 36, 0.25)');
      hGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
    }
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, h);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.36, 'rgba(255,255,255,0.62)');
    vGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
    vGrad.addColorStop(0.64, 'rgba(255,255,255,0.62)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail swirling trade-wind clouds & cyclone wisps around primordial blue Earth.
 */
function createPrimordialMistTexture(
  isLight: boolean,
  maxAnisotropy: number,
  textureScale = 1
): THREE.CanvasTexture {
  const s = Math.max(0.5, Math.min(1, textureScale));
  const w = Math.round(512 * s);
  const h = Math.round(256 * s);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(4242);
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const rgb = isLight ? '255, 255, 255' : '224, 242, 254';
    // Equatorial trade-wind bands & atmospheric cyclone swirls
    const wispCount = Math.round(140 * (0.6 + 0.4 * s));
    for (let i = 0; i < wispCount; i++) {
      const cx = rand() * w;
      const cy = 18 * s + rand() * (h - 36 * s);
      const rx = (18 + rand() * 54) * s;
      const ry = (3 + rand() * 9.5) * s;
      const alpha = (isLight ? 0.14 : 0.11) + rand() * 0.15;
      const tilt = (rand() - 0.5) * 0.34;
      const draw = (ox: number) => {
        const g = ctx.createRadialGradient(ox, cy, 1, ox, cy, rx);
        g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
        g.addColorStop(0.52, `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.save();
        ctx.translate(ox, cy);
        ctx.rotate(tilt);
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

    // Subtle swirling oceanic cyclone vortices for meteorological realism
    const cycloneCount = Math.round(7 * (0.6 + 0.4 * s));
    for (let c = 0; c < cycloneCount; c++) {
      const cx = rand() * w;
      const cy = h * (0.22 + rand() * 0.56);
      const maxR = (14 + rand() * 18) * s;
      const dir = cy < h * 0.5 ? 1 : -1;
      ctx.save();
      ctx.translate(cx, cy);
      for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        for (let step = 0; step <= 18; step++) {
          const u = step / 18;
          const ang = arm * Math.PI + dir * u * Math.PI * 2.1;
          const r = u * maxR;
          const px = Math.cos(ang) * r * 1.25;
          const py = Math.sin(ang) * r * 0.72;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = `rgba(${rgb}, ${(isLight ? 0.18 : 0.15).toFixed(3)})`;
        ctx.lineWidth = (2.1 - arm * 0.35) * s;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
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
 * Generates a tapered glowing flight-stream ribbon texture calibrated for Light or Dark mode.
 */
function createWarpStreakTexture(isLight: boolean): THREE.CanvasTexture {
  const w = 16;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const lenGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isLight) {
      lenGrad.addColorStop(0.0, 'rgba(2, 132, 199, 0.0)');
      lenGrad.addColorStop(0.1, 'rgba(2, 132, 199, 0.78)');
      lenGrad.addColorStop(0.35, 'rgba(56, 189, 248, 0.52)');
      lenGrad.addColorStop(0.75, 'rgba(125, 211, 252, 0.18)');
      lenGrad.addColorStop(1.0, 'rgba(125, 211, 252, 0.0)');
    } else {
      lenGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
      lenGrad.addColorStop(0.08, 'rgba(255, 255, 255, 1.0)');
      lenGrad.addColorStop(0.28, 'rgba(186, 230, 253, 0.94)');
      lenGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.38)');
      lenGrad.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
    }
    ctx.fillStyle = lenGrad;
    ctx.fillRect(0, 0, w, h);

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
 * Crisp luminous locator ring for Earth in the distant solar system view.
 */
function createEarthBeaconTexture(isLight: boolean): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const g = ctx.createRadialGradient(c, c, c * 0.34, c, c, c);
    if (isLight) {
      g.addColorStop(0.0, 'rgba(2, 132, 199, 0.0)');
      g.addColorStop(0.52, 'rgba(2, 132, 199, 0.38)');
      g.addColorStop(0.70, 'rgba(14, 165, 233, 0.68)');
      g.addColorStop(0.86, 'rgba(56, 189, 248, 0.20)');
      g.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
    } else {
      g.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)');
      g.addColorStop(0.54, 'rgba(56, 189, 248, 0.42)');
      g.addColorStop(0.72, 'rgba(125, 211, 252, 0.78)');
      g.addColorStop(0.86, 'rgba(56, 189, 248, 0.22)');
      g.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
    }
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
function createOrbitLoopGeometry(planet: SolarPlanetSpec, segments = 144): THREE.BufferGeometry {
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
 * Builds a luminous trailing orbital comet-arc Line behind a planet that fades gracefully along its wake.
 */
function createOrbitalCometTrail(
  planet: SolarPlanetSpec,
  palette: SolarIntroThemePalette
): {
  line: THREE.Line;
  geo: THREE.BufferGeometry;
  mat: THREE.LineBasicMaterial;
  positions: Float32Array;
} {
  const positions = new Float32Array(TRAIL_SEGMENTS * 3);
  const colors = new Float32Array(TRAIL_SEGMENTS * 3);
  const tailCol = new THREE.Color(planet.trailColor);
  const bgFade = new THREE.Color(palette.bgStartHex);
  const c = new THREE.Color();

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    // u = 0 at planet head, u = 1 at faded tail end
    const u = i / (TRAIL_SEGMENTS - 1);
    const fade = Math.pow(1 - u, 1.8);
    if (palette.isLight) {
      c.copy(bgFade).lerp(tailCol, fade);
    } else {
      c.copy(tailCol).multiplyScalar(fade);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: planet.isEarth ? 0.92 : 0.62,
    depthWrite: false,
    blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
  });

  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  return { line, geo, mat, positions };
}

function updateOrbitalCometTrail(
  positions: Float32Array,
  geo: THREE.BufferGeometry,
  planet: SolarPlanetSpec,
  progress: number,
  extraSec: number
) {
  const effectiveT =
    Math.max(0, progress) + Math.max(0, extraSec) / (SOLAR_INTRO_DURATION_MS / 1000);
  const headAngle = planet.initialAngle + planet.angularSpeed * effectiveT;
  const arcLenRad = planet.isEarth ? 1.05 : 0.78;
  const sinInc = Math.sin(planet.inclinationRad);
  const cosInc = Math.cos(planet.inclinationRad);

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    const u = i / (TRAIL_SEGMENTS - 1);
    const a = headAngle - u * arcLenRad;
    const x = Math.cos(a) * planet.orbitRadius;
    const zFlat = Math.sin(a) * planet.orbitRadius;
    positions[i * 3] = x;
    positions[i * 3 + 1] = zFlat * sinInc;
    positions[i * 3 + 2] = zFlat * cosInc;
  }
  geo.attributes.position.needsUpdate = true;
}

/**
 * Generates a soft luminous radial coma glow texture for deep-space shooting comets.
 */
function createCometHeadTexture(isLight: boolean): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    if (isLight) {
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.24, 'rgba(14,165,233,0.90)');
      grad.addColorStop(0.58, 'rgba(56,189,248,0.28)');
      grad.addColorStop(1, 'rgba(56,189,248,0)');
    } else {
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.22, 'rgba(224,242,254,0.92)');
      grad.addColorStop(0.52, 'rgba(56,189,248,0.34)');
      grad.addColorStop(1, 'rgba(56,189,248,0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full-screen 3D Solar System -> Smooth Banked Elastic Fly-In -> Naturally Rotating Blue Earth experience.
 * Features a panoramic procedural Milky Way / sunlit sky dome, animated granulated solar photosphere with
 * anamorphic lens flare, instanced 340-rock Asteroid Belt, glowing planetary comet-trails, cratered orbiting
 * Moon, PBR bathymetric ocean Earth with drifting clouds and Rayleigh terminator atmosphere, and seamless
 * rotation handoff into GlobeAssemblyCanvas.
 */
export function SolarSystemIntroCanvas({
  width,
  height,
  visualTheme,
  zoom3d,
  globeCenterOffset = { x: 0, y: 0 },
  featuresReady,
  destinationLabel = null,
  onPhaseChange,
  onBeginHandoff,
  onComplete,
  onSkip,
}: SolarSystemIntroCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const entryVeilRef = useRef<HTMLDivElement>(null);
  const warpVignetteRef = useRef<HTMLDivElement>(null);
  const captionWrapRef = useRef<HTMLDivElement>(null);
  const captionEyebrowRef = useRef<HTMLSpanElement>(null);
  const captionTitleRef = useRef<HTMLSpanElement>(null);
  const captionTelemetryRef = useRef<HTMLSpanElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const calloutRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pointerTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const finishedRef = useRef(false);
  const skipTimerRef = useRef<number | null>(null);
  const initialPalette = getSolarIntroThemePalette(visualTheme);

  const propsRef = useRef({
    width,
    height,
    visualTheme,
    zoom3d,
    globeCenterOffset,
    featuresReady,
    destinationLabel,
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
    destinationLabel,
    onPhaseChange,
    onBeginHandoff,
    onComplete,
    onSkip,
  };

  const requestSmoothSkip = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const outer = containerRef.current;
    if (!outer || prefersReduced) {
      propsRef.current.onSkip();
      return;
    }
    outer.style.transition = 'opacity 165ms cubic-bezier(0.22, 1, 0.36, 1)';
    outer.style.opacity = '0';
    skipTimerRef.current = window.setTimeout(() => {
      skipTimerRef.current = null;
      propsRef.current.onSkip();
    }, 170);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestSmoothSkip();
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        requestSmoothSkip();
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerTargetRef.current.x = Math.max(-1, Math.min(1, nx));
      pointerTargetRef.current.y = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointermove', onPointerMove);
      if (skipTimerRef.current !== null) {
        window.clearTimeout(skipTimerRef.current);
        skipTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    const outer = containerRef.current;
    if (!mount || !outer) return;

    finishedRef.current = false;
    outer.style.transition = '';
    const palette = getSolarIntroThemePalette(propsRef.current.visualTheme);

    let disposed = false;
    let frameId = 0;
    let handoffFired = false;
    let lastPhase: SolarIntroPhase | null = null;
    let elapsedMs = 0;
    let extraSpinSec = 0;
    let lastNow = performance.now();

    const capability = detectWebGLCapability();
    const isSoftwareGl = capability.isSoftwareGl;
    const thermal = detectThermalPerformanceProfile(isSoftwareGl);

    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    const glContext = capability.supported
      ? acquireWebGL2Context(canvas, {
          alpha: true,
          antialias: thermal.antialias,
          powerPreference: thermal.powerPreference,
        })
      : null;

    // Theme-aware 2D Canvas fallback if WebGL2 is unavailable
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
        const activePalette = getSolarIntroThemePalette(p.visualTheme);
        const w = Math.max(1, p.width);
        const h = Math.max(1, p.height);
        const dpr = thermal.effectiveDpr;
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

        ctx2d.fillStyle = activePalette.bgEndHex;
        ctx2d.fillRect(0, 0, w, h);

        const cx = w * 0.5 + (p.globeCenterOffset?.x ?? 0);
        const cy = h * 0.5 * 1.01 + (p.globeCenterOffset?.y ?? 0);
        const dist = Math.hypot(
          state.cameraPos.x - state.earthPos.x,
          state.cameraPos.y - state.earthPos.y,
          state.cameraPos.z - state.earthPos.z
        );
        const halfFovRad = (state.fovDeg * Math.PI) / 360;
        const R = EARTH_PLANET_SPEC.radius;
        const tanAlpha = R / Math.sqrt(Math.max(0.01, dist * dist - R * R));
        const r = Math.max(6, (tanAlpha / Math.tan(halfFovRad)) * (h * 0.5));

        if (state.orbitLinesOpacity > 0.02) {
          ctx2d.save();
          ctx2d.globalAlpha = state.orbitLinesOpacity;
          const scale = Math.min(w, h) / 240;
          for (const planet of SOLAR_SYSTEM_PLANETS) {
            ctx2d.strokeStyle = planet.isEarth
              ? activePalette.earthOrbitColorHex
              : activePalette.orbitColorHex;
            ctx2d.lineWidth = 1;
            ctx2d.beginPath();
            ctx2d.ellipse(
              w * 0.5,
              h * 0.5,
              planet.orbitRadius * scale,
              planet.orbitRadius * scale * 0.42,
              0,
              0,
              Math.PI * 2
            );
            ctx2d.stroke();
          }
          ctx2d.restore();
        }

        const ocean = ctx2d.createRadialGradient(
          cx - r * 0.28,
          cy - r * 0.28,
          r * 0.06,
          cx,
          cy,
          r
        );
        if (activePalette.isLight) {
          ocean.addColorStop(0, '#60B3F2');
          ocean.addColorStop(0.6, '#2B7EC9');
          ocean.addColorStop(1, '#1A5AA3');
        } else {
          ocean.addColorStop(0, '#1964B4');
          ocean.addColorStop(0.6, '#0A1A36');
          ocean.addColorStop(1, '#050A15');
        }
        ctx2d.fillStyle = ocean;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
        ctx2d.fill();
      };

      const handleVisibility2d = () => {
        if (!document.hidden) {
          lastNow = performance.now();
        }
      };
      document.addEventListener('visibilitychange', handleVisibility2d);

      const step2d = (now: number) => {
        if (disposed || finishedRef.current) return;
        const dt = Math.min(80, Math.max(4, now - lastNow));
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
        const veilEl = entryVeilRef.current;
        if (veilEl) {
          const veilFade = 1 - smootherStep(Math.min(1, elapsedMs / 280));
          veilEl.style.opacity = veilFade.toFixed(3);
          veilEl.style.display = veilFade <= 0.004 ? 'none' : 'block';
        }
        if (progress < 1) {
          frameId = window.requestAnimationFrame(step2d);
        } else if (!finishedRef.current) {
          finishedRef.current = true;
          propsRef.current.onComplete();
        }
      };

      draw2dFallback(0, 0);
      lastNow = performance.now();
      frameId = window.requestAnimationFrame(step2d);
      return () => {
        disposed = true;
        document.removeEventListener('visibilitychange', handleVisibility2d);
        window.cancelAnimationFrame(frameId);
      };
    }

    // ---- Hardware / Software WebGL2 Three.js Solar System Renderer ----
    mount.innerHTML = '';
    mount.appendChild(canvas);

    const initW = Math.max(1, propsRef.current.width);
    const initH = Math.max(1, propsRef.current.height);
    const isCompactViewport = Math.min(initW, initH) < 640 || thermal.isMobileOrCompact;
    const targetDpr = thermal.effectiveDpr;
    const starCount = Math.max(480, Math.round(STAR_COUNT * thermal.particleScale));
    const asteroidCount = Math.max(80, Math.round(ASTEROID_COUNT * thermal.particleScale));
    const warpCount = Math.max(64, Math.round(WARP_STREAK_COUNT * thermal.particleScale));

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: glContext,
        antialias: thermal.antialias,
        alpha: true,
        powerPreference: thermal.powerPreference,
      });
    } catch {
      propsRef.current.onBeginHandoff();
      propsRef.current.onComplete();
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = palette.isLight ? 1.08 : 1.15;
    renderer.setPixelRatio(targetDpr);
    renderer.setSize(initW, initH, false);
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    const bgStartColor = new THREE.Color(palette.bgStartHex);
    const bgEndColor = new THREE.Color(palette.bgEndHex);
    const scratchBgColor = new THREE.Color();
    scene.background = bgStartColor.clone();

    const envRT = createSmoothStudioEnvTexture(renderer, palette.isLight);
    scene.environment = envRT.texture;
    scene.environmentIntensity = palette.isLight ? 0.64 : 0.56;

    const camera = new THREE.PerspectiveCamera(BASE_CAMERA_FOV_DEG, initW / initH, 0.15, 2200);
    scene.add(camera);

    const maxAnisotropy = Math.min(thermal.maxAnisotropy, renderer.capabilities.getMaxAnisotropy());

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // ---- 0. Panoramic Procedural Sky Dome (Milky Way in Dark / Painterly Sunlit Sky in Light) ----
    const skyDomeGeo = track(
      new THREE.SphereGeometry(
        1220,
        scaleSegments(36, thermal.geometryScale, 20),
        scaleSegments(24, thermal.geometryScale, 14)
      )
    );
    const skyDomeMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uZenith: { value: new THREE.Color(palette.skyZenithHex) },
          uHorizon: { value: new THREE.Color(palette.skyHorizonHex) },
          uNebulaA: { value: new THREE.Color(palette.skyNebulaPrimaryHex) },
          uNebulaB: { value: new THREE.Color(palette.skyNebulaSecondaryHex) },
          uEndBg: { value: new THREE.Color(palette.bgEndHex) },
          uMilkyStrength: { value: palette.skyMilkyWayStrength },
          uBlendToBg: { value: 0 },
          uIsLight: { value: palette.isLight ? 1.0 : 0.0 },
          uLowDetail: { value: thermal.enableComplexShaders ? 0.0 : 1.0 },
          uTime: { value: 0 },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          uniform vec3 uNebulaA;
          uniform vec3 uNebulaB;
          uniform vec3 uEndBg;
          uniform float uMilkyStrength;
          uniform float uBlendToBg;
          uniform float uIsLight;
          uniform float uLowDetail;
          uniform float uTime;
          varying vec3 vDir;

          float hash3(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.11, 0.23, 0.37));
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
            vec3 d = normalize(vDir);
            float hGrad = clamp(1.0 - abs(d.y) * 1.15, 0.0, 1.0);
            vec3 col = mix(uZenith, uHorizon, pow(hGrad, 1.4));

            // Diagonal galactic Milky Way dust ribbon (or sunlit sky silk band in Light mode)
            float galPlane = dot(d, normalize(vec3(0.32, 0.86, -0.39)));
            float band = exp(-galPlane * galPlane * 12.5);
            vec3 drift = vec3(uTime * 0.012, -uTime * 0.008, uTime * 0.010);
            float n1 = noise3(d * 4.2 + drift);
            float n2 = uLowDetail > 0.5 ? n1 : noise3(d * 9.6 + vec3(2.4, -1.7, 3.1) - drift * 0.7);
            float dust = smoothstep(0.28, 0.82, n1 * 0.65 + n2 * 0.35);

            if (uIsLight > 0.5) {
              // Soft airy solar radiance wash + subtle celestial cirrus shimmer around the horizon
              float silk = 0.88 + 0.12 * sin(uTime * 0.55 + n1 * 5.0);
              col += uNebulaA * band * dust * 0.16 * silk * uMilkyStrength;
              col += uNebulaB * pow(max(0.0, dot(d, normalize(vec3(-0.2, 0.15, -0.95)))), 3.6) * 0.21;
            } else {
              // Deep sapphire & violet Milky Way cloud glow with warm golden galactic core & dust rifts
              float rift = uLowDetail > 0.5 ? 0.32 : smoothstep(0.40, 0.72, noise3(d * 14.5 + drift * 0.5));
              float coreDir = pow(max(0.0, dot(d, normalize(vec3(-0.55, 0.18, -0.81)))), 6.0);
              float shimmer = 0.92 + 0.08 * sin(uTime * 0.65 + n2 * 6.2);
              vec3 milky = mix(uNebulaA, uNebulaB, n2) * band * (0.45 + 0.55 * dust) * (1.0 - 0.42 * rift);
              col += milky * 0.38 * shimmer * uMilkyStrength;
              col += vec3(0.95, 0.68, 0.38) * coreDir * band * (0.35 + 0.65 * dust) * 0.16 * uMilkyStrength;
            }

            // Smoothly harmonize sky dome to exact Atlas canvas color at handoff
            col = mix(col, uEndBg, uBlendToBg);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    skyDomeMesh.frustumCulled = false;
    scene.add(skyDomeMesh);

    // ---- Theme-Calibrated Lighting Rig ----
    const sunPointLight = new THREE.PointLight(0xfff1d6, palette.sunPointIntensity, 740, 0.18);
    sunPointLight.position.set(0, 0, 0);
    scene.add(sunPointLight);

    const keyFillLight = new THREE.DirectionalLight(0xeef6ff, palette.keyLightIntensity);
    keyFillLight.position.set(-42, 34, 32);
    scene.add(keyFillLight);

    // Camera-aligned upper-left studio gloss key & lower-right rim light matching ThreeEarthCanvas
    // sunKey (-540, 340, 580) & rimBack (520, -240, -240) so Earth's curved liquid-gloss highlight
    // locks onto the exact same screen quadrant from zoom arrival straight through handoff.
    const earthGlossLight = new THREE.DirectionalLight(0xfff8ee, 0);
    earthGlossLight.target.position.set(0, 0, -1);
    earthGlossLight.position.set(-0.627, 0.395, -0.326);
    camera.add(earthGlossLight);
    camera.add(earthGlossLight.target);

    const earthRimLight = new THREE.DirectionalLight(0x38bdf8, 0);
    earthRimLight.target.position.set(0, 0, -1);
    earthRimLight.position.set(0.62, -0.29, -1.72);
    camera.add(earthRimLight);
    camera.add(earthRimLight.target);

    const cosmicHemi = new THREE.HemisphereLight(
      palette.ambientSkyHex,
      palette.ambientGroundHex,
      palette.ambientIntensity
    );
    scene.add(cosmicHemi);

    // ---- 1. Living Twinkling Multi-Magnitude Starfield / Celestial Motes ----
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);
    const starRand = seededRand(8801);
    const tmpColor = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
      const u = starRand() * 2 - 1;
      const biasedU = i < starCount * 0.42 ? u * 0.24 : u;
      const theta = starRand() * Math.PI * 2;
      const r = 420 + starRand() * 440;
      const sinPhi = Math.sqrt(Math.max(0, 1 - biasedU * biasedU));
      starPositions[i * 3] = r * sinPhi * Math.cos(theta);
      starPositions[i * 3 + 1] = r * biasedU;
      starPositions[i * 3 + 2] = r * sinPhi * Math.sin(theta);

      const tintRoll = starRand();
      if (tintRoll < 0.28) tmpColor.set(palette.starSecondaryHex);
      else if (tintRoll < 0.48) tmpColor.set(palette.starTertiaryHex);
      else tmpColor.set(palette.starPrimaryHex);
      const brightness = palette.isLight ? 0.70 + starRand() * 0.30 : 0.48 + starRand() * 0.52;
      starColors[i * 3] = tmpColor.r * brightness;
      starColors[i * 3 + 1] = tmpColor.g * brightness;
      starColors[i * 3 + 2] = tmpColor.b * brightness;

      // Power-law star magnitudes: most delicate pinpoints, ~8% bright hero beacons
      const magRoll = starRand();
      const baseSize = magRoll > 0.92 ? 4.4 + starRand() * 2.6 : 1.65 + Math.pow(starRand(), 1.8) * 2.3;
      starSizes[i] = palette.isLight ? baseSize * 0.85 : baseSize;
      starPhases[i] = starRand() * Math.PI * 20;
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
    const starMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: palette.starOpacity },
          uPixelRatio: { value: targetDpr },
        },
        vertexShader: `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          uniform float uPixelRatio;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vColor = aColor;
            float speed = 1.35 + mod(aPhase, 2.35);
            vTwinkle = 0.72 + 0.28 * sin(uTime * speed + aPhase);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            float distScale = 460.0 / max(120.0, -mvPos.z);
            gl_PointSize = clamp(aSize * uPixelRatio * distScale, 1.3, 14.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vTwinkle;
          void main() {
            vec2 p = gl_PointCoord - vec2(0.5);
            float r2 = dot(p, p) * 4.0;
            if (r2 > 1.0) discard;
            float core = exp(-r2 * 9.0);
            float halo = exp(-r2 * 2.6) * 0.44;
            float alpha = clamp((core + halo) * vTwinkle * uOpacity, 0.0, 1.0);
            vec3 col = mix(vColor, vec3(1.0), core * 0.45);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: palette.starUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.frustumCulled = false;
    scene.add(starPoints);

    // ---- 1a. Foreground 3D Parallax Cosmic Dust Motes (vivid depth cues during orbital fly-through) ----
    const dustCount = Math.max(90, Math.round(320 * thermal.particleScale));
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSizes = new Float32Array(dustCount);
    const dustPhases = new Float32Array(dustCount);
    const dustRand = seededRand(4419);
    for (let i = 0; i < dustCount; i++) {
      const ang = dustRand() * Math.PI * 2;
      const rad = 14 + Math.pow(dustRand(), 0.75) * 112;
      dustPositions[i * 3] = Math.cos(ang) * rad;
      dustPositions[i * 3 + 1] = (dustRand() - 0.5) * 32;
      dustPositions[i * 3 + 2] = Math.sin(ang) * rad;
      dustSizes[i] = 1.6 + dustRand() * 3.1;
      dustPhases[i] = dustRand() * Math.PI * 16;
    }
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));
    const cosmicDustMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: palette.isLight ? 0.30 : 0.46 },
          uPixelRatio: { value: targetDpr },
          uColorA: { value: new THREE.Color(palette.isLight ? '#0EA5E9' : '#7DD3FC') },
          uColorB: { value: new THREE.Color(palette.isLight ? '#D97706' : '#FDE68A') },
        },
        vertexShader: `
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          uniform float uPixelRatio;
          varying float vAlpha;
          varying float vMix;
          void main() {
            vec3 pos = position;
            pos.y += sin(uTime * 0.45 + aPhase) * 0.35;
            vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
            float dist = max(6.0, -mvPos.z);
            float nearFade = smoothstep(5.0, 14.0, dist);
            float farFade = 1.0 - smoothstep(130.0, 260.0, dist);
            vAlpha = nearFade * farFade * (0.55 + 0.45 * sin(uTime * 1.4 + aPhase));
            vMix = 0.5 + 0.5 * sin(aPhase * 1.7);
            gl_PointSize = clamp(aSize * uPixelRatio * (52.0 / dist), 1.2, 8.5);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          varying float vAlpha;
          varying float vMix;
          void main() {
            vec2 p = gl_PointCoord - vec2(0.5);
            float r2 = dot(p, p) * 4.0;
            if (r2 > 1.0) discard;
            float glow = exp(-r2 * 4.5);
            vec3 col = mix(uColorA, uColorB, vMix);
            gl_FragColor = vec4(col, clamp(glow * vAlpha * uOpacity, 0.0, 0.72));
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: palette.starUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const cosmicDustPoints = new THREE.Points(dustGeo, cosmicDustMat);
    cosmicDustPoints.frustumCulled = false;
    scene.add(cosmicDustPoints);

    // ---- 1b. Deep-Space Shooting Comets (glowing coma head + dual ion & warm dust tails) ----
    const COMET_SEGMENTS = 14;
    const cometHeadTex = track(createCometHeadTexture(palette.isLight));
    interface ShootingComet {
      line: THREE.Line;
      geo: THREE.BufferGeometry;
      mat: THREE.LineBasicMaterial;
      positions: Float32Array;
      dustLine: THREE.Line;
      dustGeo: THREE.BufferGeometry;
      dustMat: THREE.LineBasicMaterial;
      dustPositions: Float32Array;
      headSprite: THREE.Sprite;
      headMat: THREE.SpriteMaterial;
      headScale: number;
      origin: THREE.Vector3;
      velocity: THREE.Vector3;
      arcDip: THREE.Vector3;
      tStart: number;
      tEnd: number;
      tailLen: number;
    }
    const shootingComets: ShootingComet[] = [];
    const cometSpecs = [
      {
        origin: new THREE.Vector3(-190, 96, -245),
        velocity: new THREE.Vector3(245, -72, 34),
        arcDip: new THREE.Vector3(0, 14, -18),
        tStart: 0.03,
        tEnd: 0.25,
        tailLen: 28,
        headScale: 6.2,
      },
      {
        origin: new THREE.Vector3(210, 118, -210),
        velocity: new THREE.Vector3(-230, -84, 52),
        arcDip: new THREE.Vector3(0, 18, 12),
        tStart: 0.16,
        tEnd: 0.40,
        tailLen: 32,
        headScale: 6.8,
      },
      {
        origin: new THREE.Vector3(-140, 74, -175),
        velocity: new THREE.Vector3(195, -48, 66),
        arcDip: new THREE.Vector3(0, 10, -14),
        tStart: 0.30,
        tEnd: 0.54,
        tailLen: 24,
        headScale: 5.4,
      },
    ];
    const cometHeadCol = new THREE.Color(palette.isLight ? '#0284C7' : '#F8FAFC');
    const cometTailCol = new THREE.Color(palette.isLight ? '#7DD3FC' : '#38BDF8');
    const cometDustStartCol = new THREE.Color(palette.isLight ? '#D97706' : '#FDE68A');
    const cometDustEndCol = new THREE.Color(palette.isLight ? '#FCD34D' : '#F59E0B');
    const cometScratchCol = new THREE.Color();
    for (const cSpec of cometSpecs) {
      const cPos = new Float32Array(COMET_SEGMENTS * 3);
      const cCol = new Float32Array(COMET_SEGMENTS * 3);
      const dPos = new Float32Array(COMET_SEGMENTS * 3);
      const dCol = new Float32Array(COMET_SEGMENTS * 3);
      for (let i = 0; i < COMET_SEGMENTS; i++) {
        const u = i / (COMET_SEGMENTS - 1);
        const fade = Math.pow(1 - u, 1.8);
        cometScratchCol.copy(cometHeadCol).lerp(cometTailCol, Math.min(1, u * 1.3));
        cCol[i * 3] = cometScratchCol.r * fade;
        cCol[i * 3 + 1] = cometScratchCol.g * fade;
        cCol[i * 3 + 2] = cometScratchCol.b * fade;

        const dustFade = Math.pow(1 - u, 2.2) * 0.72;
        cometScratchCol.copy(cometDustStartCol).lerp(cometDustEndCol, Math.min(1, u * 1.4));
        dCol[i * 3] = cometScratchCol.r * dustFade;
        dCol[i * 3 + 1] = cometScratchCol.g * dustFade;
        dCol[i * 3 + 2] = cometScratchCol.b * dustFade;
      }
      const cGeo = track(new THREE.BufferGeometry());
      cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      cGeo.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
      const cMat = track(
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
        })
      );
      const cLine = new THREE.Line(cGeo, cMat);
      cLine.frustumCulled = false;
      cLine.visible = false;
      scene.add(cLine);

      const dGeo = track(new THREE.BufferGeometry());
      dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
      dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
      const dMat = track(
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
        })
      );
      const dLine = new THREE.Line(dGeo, dMat);
      dLine.frustumCulled = false;
      dLine.visible = false;
      scene.add(dLine);

      const headMat = track(
        new THREE.SpriteMaterial({
          map: cometHeadTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
        })
      );
      const headSprite = new THREE.Sprite(headMat);
      headSprite.scale.setScalar(cSpec.headScale);
      headSprite.visible = false;
      scene.add(headSprite);

      shootingComets.push({
        line: cLine,
        geo: cGeo,
        mat: cMat,
        positions: cPos,
        dustLine: dLine,
        dustGeo: dGeo,
        dustMat: dMat,
        dustPositions: dPos,
        headSprite,
        headMat,
        ...cSpec,
      });
    }

    // ---- 2. The Sun (Animated Granulated Photosphere + Volumetric Corona Shell + Rays + Anamorphic Flare) ----
    const sunGroup = new THREE.Group();
    const sunGeo = track(
      new THREE.SphereGeometry(
        SUN_RADIUS,
        scaleSegments(44, thermal.geometryScale, 24),
        scaleSegments(34, thermal.geometryScale, 18)
      )
    );
    const sunPlasmaMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1 },
          uLowDetail: { value: thermal.enableComplexShaders ? 0.0 : 1.0 },
        },
        transparent: true,
        depthWrite: true,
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
          uniform float uOpacity;
          uniform float uLowDetail;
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
            vec3 q = vPos * 5.1 + vec3(uTime * 0.22, -uTime * 0.14, uTime * 0.16);
            float n1 = noise3(q);
            float n2 = noise3(q * 2.4 - vec3(uTime * 0.28, uTime * 0.18, -uTime * 0.12));
            float n3 = uLowDetail > 0.5 ? n2 : noise3(q * 5.6 + vec3(-uTime * 0.2, uTime * 0.26, uTime * 0.15));
            float n = n1 * 0.48 + n2 * 0.34 + n3 * 0.18;

            // Subtle dark solar magnetic sunspots & bright faculae filaments
            float spotNoise = uLowDetail > 0.5 ? n1 : noise3(vPos * 3.4 + vec3(uTime * 0.08, 0.0, -uTime * 0.06));
            float sunspot = smoothstep(0.19, 0.07, spotNoise) * smoothstep(0.68, 0.22, abs(vPos.y));

            vec3 viewDir = normalize(-vViewPos);
            float ndotv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);
            float rim = pow(1.0 - ndotv, 2.1);

            vec3 coreWhite = vec3(1.0, 0.99, 0.90);
            vec3 gold = vec3(1.0, 0.77, 0.24);
            vec3 deepOrange = vec3(0.95, 0.32, 0.06);
            vec3 umbra = vec3(0.42, 0.11, 0.02);
            vec3 chromoRim = vec3(1.0, 0.56, 0.14);

            vec3 surface = mix(deepOrange, gold, smoothstep(0.20, 0.76, n));
            surface = mix(surface, coreWhite, smoothstep(0.42, 0.95, ndotv * 0.84 + n * 0.32));
            surface = mix(surface, umbra, sunspot * 0.58);
            surface += chromoRim * rim * 0.74;
            gl_FragColor = vec4(surface * 1.16, clamp(uOpacity, 0.0, 1.0));
          }
        `,
      })
    );
    const sunMesh = new THREE.Mesh(sunGeo, sunPlasmaMat);
    sunGroup.add(sunMesh);

    // Volumetric animated chromosphere prominence shell around the Sun's limb
    const sunCoronaGeo = track(
      new THREE.SphereGeometry(
        SUN_RADIUS * 1.19,
        scaleSegments(36, thermal.geometryScale, 20),
        scaleSegments(26, thermal.geometryScale, 16)
      )
    );
    const sunCoronaMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: palette.sunUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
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
          uniform float uOpacity;
          varying vec3 vNormal;
          varying vec3 vPos;
          varying vec3 vViewPos;

          float hash3(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.13, 0.27, 0.31));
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
            vec3 viewDir = normalize(-vViewPos);
            float ndotv = max(0.0, dot(normalize(vNormal), viewDir));
            float rim = pow(1.0 - ndotv, 2.75);
            float arc = noise3(vPos * 6.5 + vec3(uTime * 0.45, -uTime * 0.32, uTime * 0.28));
            float wisp = noise3(vPos * 12.0 - vec3(uTime * 0.62, uTime * 0.38, 0.0));
            float prominence = smoothstep(0.28, 0.85, arc * 0.65 + wisp * 0.35);
            vec3 col = mix(vec3(1.0, 0.44, 0.08), vec3(1.0, 0.86, 0.42), prominence);
            float alpha = rim * (0.35 + 0.65 * prominence) * 0.72 * uOpacity;
            if (alpha < 0.005) discard;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
          }
        `,
      })
    );
    const sunCoronaMesh = new THREE.Mesh(sunCoronaGeo, sunCoronaMat);
    sunGroup.add(sunCoronaMesh);

    const sunInnerGlowTex = track(createSunGlowTexture(false, palette.isLight));
    const sunInnerMat = track(
      new THREE.SpriteMaterial({
        map: sunInnerGlowTex,
        color: 0xffefc2,
        transparent: true,
        opacity: palette.sunCoronaOpacity,
        depthWrite: false,
        blending: palette.sunUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const sunInnerSprite = new THREE.Sprite(sunInnerMat);
    sunInnerSprite.scale.setScalar(SUN_RADIUS * (palette.isLight ? 4.4 : 5.2));
    sunGroup.add(sunInnerSprite);

    const sunRaysTex = track(createSunGlowTexture(true, palette.isLight));
    const sunRaysMat = track(
      new THREE.SpriteMaterial({
        map: sunRaysTex,
        color: 0xffd27a,
        transparent: true,
        opacity: palette.sunRaysOpacity,
        depthWrite: false,
        blending: palette.sunUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const sunRaysSprite = new THREE.Sprite(sunRaysMat);
    sunRaysSprite.scale.setScalar(SUN_RADIUS * (palette.isLight ? 7.2 : 8.8));
    sunGroup.add(sunRaysSprite);

    const sunFlareTex = track(createAnamorphicFlareTexture(palette.isLight));
    const sunFlareMat = track(
      new THREE.SpriteMaterial({
        map: sunFlareTex,
        color: 0xfff4d6,
        transparent: true,
        opacity: palette.sunFlareOpacity,
        depthWrite: false,
        blending: palette.sunUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const sunFlareSprite = new THREE.Sprite(sunFlareMat);
    sunFlareSprite.scale.set(SUN_RADIUS * 14.5, SUN_RADIUS * 1.55, 1);
    sunGroup.add(sunFlareSprite);

    // Subtle warm-cyan ecliptic zodiacal dust glow plane framing the inner solar system
    const zodiacalGeo = track(new THREE.RingGeometry(SUN_RADIUS * 1.35, 52, 64));
    const zodiacalMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: palette.isLight ? 0.14 : 0.24 },
          uInnerCol: { value: new THREE.Color(palette.isLight ? '#F59E0B' : '#FDE68A') },
          uOuterCol: { value: new THREE.Color(palette.isLight ? '#38BDF8' : '#0EA5E9') },
        },
        vertexShader: `
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          uniform vec3 uInnerCol;
          uniform vec3 uOuterCol;
          varying vec3 vLocalPos;
          void main() {
            float r = length(vLocalPos.xy);
            float u = clamp((r - 8.64) / (52.0 - 8.64), 0.0, 1.0);
            float radialFalloff = pow(1.0 - u, 2.5) * smoothstep(0.0, 0.08, u);
            vec3 col = mix(uInnerCol, uOuterCol, smoothstep(0.08, 0.72, u));
            float alpha = radialFalloff * uOpacity;
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: palette.sunUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const zodiacalMesh = new THREE.Mesh(zodiacalGeo, zodiacalMat);
    zodiacalMesh.rotation.x = Math.PI * 0.5;
    sunGroup.add(zodiacalMesh);
    scene.add(sunGroup);

    // ---- 3. Instanced Asteroid Belt between Mars & Jupiter (340 rocks in 1 draw call) ----
    const asteroidGeo = track(new THREE.DodecahedronGeometry(1, 0));
    const asteroidMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.08,
        transparent: true,
        opacity: 1,
        depthWrite: true,
        envMapIntensity: palette.isLight ? 0.14 : 0.06,
      })
    );
    const asteroidMesh = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
    asteroidMesh.frustumCulled = false;

    const beltRand = seededRand(5150);
    const beltGroup = new THREE.Group();
    const _aDummy = new THREE.Object3D();
    const _aColor = new THREE.Color();
    const _aBase = new THREE.Color(palette.asteroidColorHex);
    const _aAccent = new THREE.Color(palette.asteroidAccentHex);

    for (let i = 0; i < asteroidCount; i++) {
      const angle = beltRand() * Math.PI * 2;
      const radius = 36.8 + beltRand() * 5.0;
      const y = (beltRand() - 0.5) * 2.1;
      _aDummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      _aDummy.rotation.set(beltRand() * Math.PI, beltRand() * Math.PI, beltRand() * Math.PI);
      const s = 0.08 + Math.pow(beltRand(), 2.2) * 0.24;
      _aDummy.scale.set(s * (0.7 + beltRand() * 0.7), s * (0.65 + beltRand() * 0.65), s * (0.7 + beltRand() * 0.7));
      _aDummy.updateMatrix();
      asteroidMesh.setMatrixAt(i, _aDummy.matrix);

      _aColor.copy(_aBase).lerp(_aAccent, beltRand());
      asteroidMesh.setColorAt(i, _aColor);
    }
    asteroidMesh.instanceMatrix.needsUpdate = true;
    if (asteroidMesh.instanceColor) asteroidMesh.instanceColor.needsUpdate = true;
    beltGroup.add(asteroidMesh);
    scene.add(beltGroup);

    // ---- 4. All 9 Orbiting Planets, Orbital Guides, Glowing Comet-Trails & Earth's Moon ----
    const sharedUnitSphere = track(
      new THREE.SphereGeometry(
        1,
        scaleSegments(30, thermal.geometryScale, 18),
        scaleSegments(24, thermal.geometryScale, 14)
      )
    );
    const earthSphereGeo = track(
      new THREE.SphereGeometry(
        EARTH_PLANET_SPEC.radius,
        scaleSegments(64, thermal.geometryScale, 36),
        scaleSegments(48, thermal.geometryScale, 26)
      )
    );
    const earthMistGeo = track(
      new THREE.SphereGeometry(
        EARTH_PLANET_SPEC.radius * 1.014,
        scaleSegments(48, thermal.geometryScale, 28),
        scaleSegments(36, thermal.geometryScale, 20)
      )
    );
    const earthAuroraGeo = track(
      new THREE.SphereGeometry(
        EARTH_PLANET_SPEC.radius * 1.022,
        scaleSegments(44, thermal.geometryScale, 24),
        scaleSegments(28, thermal.geometryScale, 16)
      )
    );
    const earthInnerRimGeo = track(
      new THREE.SphereGeometry(
        EARTH_PLANET_SPEC.radius * 1.006,
        scaleSegments(48, thermal.geometryScale, 28),
        scaleSegments(36, thermal.geometryScale, 20)
      )
    );
    const earthOuterHaloGeo = track(
      new THREE.SphereGeometry(
        EARTH_PLANET_SPEC.radius * 1.19,
        scaleSegments(48, thermal.geometryScale, 28),
        scaleSegments(36, thermal.geometryScale, 20)
      )
    );
    const moonSphereGeo = track(
      new THREE.SphereGeometry(
        MOON_RADIUS,
        scaleSegments(28, thermal.geometryScale, 18),
        scaleSegments(22, thermal.geometryScale, 14)
      )
    );

    const saturnRingTex = track(createPlanetRingTexture(true));
    const uranusRingTex = track(createPlanetRingTexture(false));
    const earthBeaconTex = track(createEarthBeaconTexture(palette.isLight));
    const oceanBumpTex = track(createOceanBumpTexture(maxAnisotropy, thermal.textureScale));
    const moonTex = track(createMoonTexture(maxAnisotropy, thermal.textureScale));

    const moonMat = track(
      new THREE.MeshStandardMaterial({
        map: moonTex,
        bumpMap: moonTex,
        bumpScale: 0.02,
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 1,
        depthWrite: true,
        envMapIntensity: palette.isLight ? 0.10 : 0.04,
      })
    );
    const moonMesh = new THREE.Mesh(moonSphereGeo, moonMat);
    scene.add(moonMesh);

    interface GalileanMoonRig {
      mesh: THREE.Mesh;
      orbitR: number;
      speed: number;
      phase: number;
      tilt: number;
    }

    interface PlanetRig {
      spec: SolarPlanetSpec;
      group: THREE.Group;
      spinMesh: THREE.Mesh;
      planetMat?: THREE.MeshStandardMaterial;
      atmoRimMat?: THREE.ShaderMaterial;
      baseAtmoIntensity?: number;
      ringMat?: THREE.MeshStandardMaterial;
      saturnRingShaderMat?: THREE.ShaderMaterial;
      saturnRingMesh?: THREE.Mesh;
      baseRingOpacity?: number;
      galileanMoons?: GalileanMoonRig[];
      orbitLineMat: THREE.LineBasicMaterial;
      baseOrbitOpacity: number;
      trail: ReturnType<typeof createOrbitalCometTrail>;
      baseTrailOpacity: number;
    }

    const PLANET_ATMO_RIM_COLORS: Record<string, { hex: string; intensity: number }> = {
      venus: { hex: '#FDE68A', intensity: 0.56 },
      mars: { hex: '#FB923C', intensity: 0.44 },
      jupiter: { hex: '#FDBA74', intensity: 0.42 },
      saturn: { hex: '#FDE68A', intensity: 0.40 },
      uranus: { hex: '#67E8F9', intensity: 0.54 },
      neptune: { hex: '#38BDF8', intensity: 0.60 },
    };

    const galileanMoonMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xeadcc6,
        roughness: 0.85,
        metalness: 0.02,
        transparent: true,
        opacity: 1,
        depthWrite: true,
        emissive: new THREE.Color('#645747'),
        emissiveIntensity: palette.isLight ? 0.30 : 0.20,
      })
    );

    const planetRigs: PlanetRig[] = [];
    let earthMistMesh: THREE.Mesh | null = null;
    let earthMistMat: THREE.MeshStandardMaterial | null = null;
    let earthAuroraMesh: THREE.Mesh | null = null;
    let earthAuroraMat: THREE.ShaderMaterial | null = null;
    let earthAtmoMat: THREE.ShaderMaterial | null = null;
    let earthHaloMat: THREE.ShaderMaterial | null = null;
    let earthBeaconMat: THREE.SpriteMaterial | null = null;
    let earthBeaconSprite: THREE.Sprite | null = null;
    let earthLockRingMesh: THREE.Mesh | null = null;
    let earthLockRingMat: THREE.MeshBasicMaterial | null = null;
    let earthLockRingOuterMesh: THREE.Mesh | null = null;
    let earthLockRingOuterMat: THREE.MeshBasicMaterial | null = null;
    let earthOceanMat: THREE.MeshPhysicalMaterial | null = null;
    interface EarthPreviewArc {
      points: THREE.Vector3[];
      lineMat: THREE.LineBasicMaterial;
      phase: number;
      speed: number;
    }
    let earthFlightGroup: THREE.Group | null = null;
    let earthFlightArcs: EarthPreviewArc[] = [];
    let earthFlightPulseGeo: THREE.BufferGeometry | null = null;
    let earthFlightPulseMat: THREE.PointsMaterial | null = null;
    let earthFlightPulsePositions: Float32Array | null = null;

    for (const spec of SOLAR_SYSTEM_PLANETS) {
      const orbitGeo = track(createOrbitLoopGeometry(spec, 160));
      const baseOrbitOpacity = spec.isEarth ? palette.earthOrbitOpacity : palette.orbitOpacity;
      const orbitLineMat = track(
        new THREE.LineBasicMaterial({
          color: new THREE.Color(spec.isEarth ? palette.earthOrbitColorHex : palette.orbitColorHex),
          transparent: true,
          opacity: baseOrbitOpacity,
          depthWrite: false,
        })
      );
      const orbitLoop = new THREE.LineLoop(orbitGeo, orbitLineMat);
      scene.add(orbitLoop);

      const trail = createOrbitalCometTrail(spec, palette);
      track(trail.geo);
      track(trail.mat);
      scene.add(trail.line);

      const group = new THREE.Group();
      const tex = track(createPlanetTexture(spec, maxAnisotropy, palette, thermal.textureScale));

      let spinMesh: THREE.Mesh;
      let nonEarthMat: THREE.MeshStandardMaterial | undefined;
      let atmoRimMat: THREE.ShaderMaterial | undefined;
      let baseAtmoIntensity: number | undefined;
      let nonEarthRingMat: THREE.MeshStandardMaterial | undefined;
      let saturnRingShaderMat: THREE.ShaderMaterial | undefined;
      let saturnRingMesh: THREE.Mesh | undefined;
      let baseRingOpacity: number | undefined;
      let galileanMoons: GalileanMoonRig[] | undefined;

      if (spec.isEarth) {
        const oceanMat = track(
          new THREE.MeshPhysicalMaterial({
            map: tex,
            bumpMap: oceanBumpTex,
            bumpScale: 0.015,
            color: new THREE.Color(palette.earthTintStartHex),
            roughness: palette.isLight ? 0.25 : 0.26,
            metalness: 0.04,
            clearcoat: 0.80,
            clearcoatRoughness: 0.20,
            reflectivity: 0.92,
            envMapIntensity: palette.isLight ? 0.66 : 0.60,
            emissive: new THREE.Color(palette.earthEmissiveStartHex),
            emissiveIntensity: palette.isLight ? 0.24 : 0.26,
          })
        );
        earthOceanMat = oceanMat;
        spinMesh = new THREE.Mesh(earthSphereGeo, oceanMat);
        spinMesh.rotation.z = spec.axialTiltRad;
        group.add(spinMesh);

        const mistTex = track(
          createPrimordialMistTexture(palette.isLight, maxAnisotropy, thermal.textureScale)
        );
        const mistMat = track(
          new THREE.MeshStandardMaterial({
            map: mistTex,
            transparent: true,
            opacity: palette.isLight ? 0.54 : 0.50,
            roughness: 0.9,
            metalness: 0.0,
            envMapIntensity: 0.03,
            depthWrite: false,
          })
        );
        earthMistMat = mistMat;
        earthMistMesh = new THREE.Mesh(earthMistGeo, mistMat);
        earthMistMesh.rotation.z = spec.axialTiltRad;
        group.add(earthMistMesh);

        // Delicate Polar Aurora Shimmer Shell (peaking during close approach, dissolving before handoff)
        earthAuroraMat = track(
          new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uOpacity: { value: 0 },
              uIsLight: { value: palette.isLight ? 1.0 : 0.0 },
            },
            vertexShader: `
              varying vec3 vLocalDir;
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vLocalDir = normalize(position);
                vNormal = normalize(normalMatrix * normal);
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vViewPos = mvPos.xyz;
                gl_Position = projectionMatrix * mvPos;
              }
            `,
            fragmentShader: `
              uniform float uTime;
              uniform float uOpacity;
              uniform float uIsLight;
              varying vec3 vLocalDir;
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                float absLat = abs(vLocalDir.y);
                float lon = atan(vLocalDir.z, vLocalDir.x);
                float wave = sin(lon * 5.0 + uTime * 1.5) * 0.045 + cos(lon * 9.0 - uTime * 2.1) * 0.025;
                float band = exp(-pow((absLat - (0.85 + wave)) * 16.5, 2.0));
                float curtain = 0.55 + 0.45 * sin(lon * 13.0 + uTime * 2.8 + absLat * 14.0);
                vec3 viewDir = normalize(-vViewPos);
                float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormal))), 1.35);
                vec3 colDark = mix(vec3(0.18, 0.92, 0.68), vec3(0.28, 0.76, 1.0), 0.5 + 0.5 * sin(lon * 4.0 + uTime));
                vec3 colLight = vec3(0.32, 0.78, 0.98);
                vec3 col = mix(colDark, colLight, uIsLight);
                float alpha = band * curtain * (0.45 + 0.55 * fresnel) * uOpacity;
                if (alpha < 0.005) discard;
                gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
            side: THREE.FrontSide,
          })
        );
        earthAuroraMesh = new THREE.Mesh(earthAuroraGeo, earthAuroraMat);
        earthAuroraMesh.rotation.z = spec.axialTiltRad;
        group.add(earthAuroraMesh);

        // Sun-direction-aware Rayleigh Fresnel Atmosphere with twilight terminator sheen
        earthAtmoMat = track(
          new THREE.ShaderMaterial({
            uniforms: {
              uDayColor: { value: new THREE.Color(palette.earthAtmoHex) },
              uTwilightColor: { value: new THREE.Color(palette.earthTwilightHex) },
              uSunDir: { value: new THREE.Vector3(-0.7, 0.3, 0.6).normalize() },
              uIntensity: { value: palette.earthAtmoIntensity },
            },
            vertexShader: `
              varying vec3 vWorldNormal;
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vWorldNormal = normalize(mat3(modelMatrix) * normal);
                vNormal = normalize(normalMatrix * normal);
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vViewPos = mvPos.xyz;
                gl_Position = projectionMatrix * mvPos;
              }
            `,
            fragmentShader: `
              uniform vec3 uDayColor;
              uniform vec3 uTwilightColor;
              uniform vec3 uSunDir;
              uniform float uIntensity;
              varying vec3 vWorldNormal;
              varying vec3 vNormal;
              varying vec3 vViewPos;
              void main() {
                vec3 viewDir = normalize(-vViewPos);
                float rim = 1.0 - max(0.0, dot(viewDir, normalize(vNormal)));
                float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
                float dayMask = smoothstep(-0.28, 0.55, sunDot);
                float twilightBand = exp(-pow((sunDot + 0.04) * 3.4, 2.0));
                vec3 scatterCol = mix(uDayColor, uTwilightColor, twilightBand * 0.38);
                float glow = pow(rim, 2.9) * uIntensity * (0.36 + 0.64 * dayMask);
                gl_FragColor = vec4(scatterCol, clamp(glow, 0.0, 0.78));
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
            side: THREE.FrontSide,
          })
        );
        const innerRimMesh = new THREE.Mesh(earthInnerRimGeo, earthAtmoMat);
        group.add(innerRimMesh);

        // Soft outer Rayleigh atmospheric scatter halo
        earthHaloMat = track(
          new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color(palette.earthAtmoHex) },
              uIntensity: { value: palette.earthHaloIntensity },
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
                float radial = max(0.0, dot(viewDir, -normalize(vNormal)));
                float glow = pow(radial, 3.6) * uIntensity;
                gl_FragColor = vec4(uColor, clamp(glow, 0.0, 0.58));
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
            side: THREE.BackSide,
          })
        );
        const outerHaloMesh = new THREE.Mesh(earthOuterHaloGeo, earthHaloMat);
        group.add(outerHaloMesh);

        // Glowing cerulean locator halo around distant tiny Earth so viewer tracks destination immediately
        earthBeaconMat = track(
          new THREE.SpriteMaterial({
            map: earthBeaconTex,
            color: new THREE.Color(palette.earthBeaconHex),
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
          })
        );
        earthBeaconSprite = new THREE.Sprite(earthBeaconMat);
        earthBeaconSprite.scale.setScalar(spec.radius * 5.6);
        group.add(earthBeaconSprite);

        // Razor-thin equatorial orbital lock-on ring during mid-approach (dissolves completely before handoff)
        const earthLockRingGeo = track(new THREE.TorusGeometry(spec.radius * 1.48, 0.012, 8, 96));
        earthLockRingMat = track(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(palette.isLight ? '#0284C7' : '#38BDF8'),
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
          })
        );
        earthLockRingMesh = new THREE.Mesh(earthLockRingGeo, earthLockRingMat);
        earthLockRingMesh.rotation.x = Math.PI * 0.5 - spec.axialTiltRad * 0.85;
        earthLockRingMesh.visible = false;
        group.add(earthLockRingMesh);

        // Delicate inclined secondary orbital ring for a modern dual-gimbal approach accent
        const earthLockRingOuterGeo = track(new THREE.TorusGeometry(spec.radius * 1.72, 0.0085, 8, 96));
        const hasDestination = Boolean(propsRef.current.destinationLabel);
        earthLockRingOuterMat = track(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(
              hasDestination
                ? palette.isLight
                  ? '#D97706'
                  : '#FDE68A'
                : palette.isLight
                  ? '#0EA5E9'
                  : '#7DD3FC'
            ),
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
          })
        );
        earthLockRingOuterMesh = new THREE.Mesh(earthLockRingOuterGeo, earthLockRingOuterMat);
        earthLockRingOuterMesh.rotation.x = Math.PI * 0.34;
        earthLockRingOuterMesh.rotation.y = 0.42;
        earthLockRingOuterMesh.visible = false;
        group.add(earthLockRingOuterMesh);

        // Luminous orbital aviation preview arcs bridging space arrival into the live Atlas flight network
        earthFlightGroup = new THREE.Group();
        earthFlightGroup.visible = false;
        const previewRoutes = LANDING_AVIATION_ROUTES.slice(0, 5);
        const latLonToEarthVec = (lonDeg: number, latDeg: number, r: number): THREE.Vector3 => {
          const phi = (90 - latDeg) * (Math.PI / 180);
          const theta = (lonDeg + 180) * (Math.PI / 180);
          return new THREE.Vector3(
            -r * Math.sin(phi) * Math.cos(theta),
            r * Math.cos(phi),
            r * Math.sin(phi) * Math.sin(theta)
          );
        };
        const ARC_STEPS = 32;
        const arcColor = new THREE.Color(palette.isLight ? '#0284C7' : '#7DD3FC');
        earthFlightArcs = previewRoutes.map((route, idx) => {
          const [startLon, startLat] = route.waypoints[0];
          const [endLon, endLat] = route.waypoints[route.waypoints.length - 1];
          const startVec = latLonToEarthVec(startLon, startLat, 1).normalize();
          const endVec = latLonToEarthVec(endLon, endLat, 1).normalize();
          const chord = startVec.distanceTo(endVec);
          const peakLift = spec.radius * (0.045 + Math.min(0.11, chord * 0.06));
          const pts: THREE.Vector3[] = [];
          const posArr = new Float32Array((ARC_STEPS + 1) * 3);
          for (let s = 0; s <= ARC_STEPS; s++) {
            const u = s / ARC_STEPS;
            const interp = startVec.clone().lerp(endVec, u).normalize();
            const r = spec.radius * 1.016 + Math.sin(Math.PI * u) * peakLift;
            interp.multiplyScalar(r);
            pts.push(interp);
            posArr[s * 3] = interp.x;
            posArr[s * 3 + 1] = interp.y;
            posArr[s * 3 + 2] = interp.z;
          }
          const lineGeo = track(new THREE.BufferGeometry());
          lineGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
          const lineMat = track(
            new THREE.LineBasicMaterial({
              color: arcColor,
              transparent: true,
              opacity: 0,
              depthWrite: false,
              blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
            })
          );
          const arcLine = new THREE.Line(lineGeo, lineMat);
          earthFlightGroup!.add(arcLine);
          return {
            points: pts,
            lineMat,
            phase: idx * 0.21,
            speed: 0.24 + (idx % 3) * 0.055,
          };
        });
        earthFlightPulsePositions = new Float32Array(earthFlightArcs.length * 3);
        earthFlightPulseGeo = track(new THREE.BufferGeometry());
        earthFlightPulseGeo.setAttribute(
          'position',
          new THREE.BufferAttribute(earthFlightPulsePositions, 3)
        );
        earthFlightPulseMat = track(
          new THREE.PointsMaterial({
            color: new THREE.Color(palette.isLight ? '#0EA5E9' : '#E0F2FE'),
            size: spec.radius * 0.068,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            sizeAttenuation: true,
            blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
          })
        );
        const flightPulses = new THREE.Points(earthFlightPulseGeo, earthFlightPulseMat);
        flightPulses.frustumCulled = false;
        earthFlightGroup.add(flightPulses);
        spinMesh.add(earthFlightGroup);
      } else {
        const mat = track(
          new THREE.MeshStandardMaterial({
            map: tex,
            color: 0xffffff,
            roughness: 0.76,
            metalness: 0.02,
            transparent: true,
            opacity: 1,
            depthWrite: true,
            envMapIntensity: palette.isLight ? 0.10 : 0.05,
            emissive: new THREE.Color(spec.secondaryColor),
            emissiveIntensity: palette.isLight ? 0.28 : 0.18,
          })
        );
        nonEarthMat = mat;
        spinMesh = new THREE.Mesh(sharedUnitSphere, mat);
        spinMesh.scale.setScalar(spec.radius);
        spinMesh.rotation.z = spec.axialTiltRad;
        group.add(spinMesh);

        // Subtle atmospheric Fresnel limb shell for worlds with substantial atmospheres
        const rimSpec = PLANET_ATMO_RIM_COLORS[spec.id];
        if (rimSpec) {
          baseAtmoIntensity = rimSpec.intensity * (palette.isLight ? 0.65 : 1.0);
          atmoRimMat = track(
            new THREE.ShaderMaterial({
              uniforms: {
                uColor: { value: new THREE.Color(rimSpec.hex) },
                uIntensity: { value: baseAtmoIntensity },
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
                  float rim = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormal))), 3.1);
                  float alpha = rim * uIntensity;
                  if (alpha < 0.004) discard;
                  gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.75));
                }
              `,
              transparent: true,
              depthWrite: false,
              side: THREE.FrontSide,
              blending: palette.isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
            })
          );
          const rimMesh = new THREE.Mesh(sharedUnitSphere, atmoRimMat);
          rimMesh.scale.setScalar(spec.radius * 1.055);
          group.add(rimMesh);
        }

        // Orbiting Galilean moons around Jupiter (Io, Europa, Ganymede)
        if (spec.id === 'jupiter') {
          const jMoons = [
            { r: spec.radius * 1.55, size: 0.14, speed: 1.45, phase: 0.4, tilt: 0.06 },
            { r: spec.radius * 1.98, size: 0.12, speed: 0.98, phase: 2.35, tilt: -0.05 },
            { r: spec.radius * 2.48, size: 0.17, speed: 0.68, phase: 4.15, tilt: 0.04 },
          ];
          galileanMoons = jMoons.map((m) => {
            const mMesh = new THREE.Mesh(sharedUnitSphere, galileanMoonMat);
            mMesh.scale.setScalar(m.size);
            group.add(mMesh);
            return {
              mesh: mMesh,
              orbitR: m.r,
              speed: m.speed,
              phase: m.phase,
              tilt: m.tilt,
            };
          });
        }

        if (spec.hasRings && spec.ringInnerFactor && spec.ringOuterFactor) {
          const innerR = spec.radius * spec.ringInnerFactor;
          const outerR = spec.radius * spec.ringOuterFactor;
          const ringGeo = track(new THREE.RingGeometry(innerR, outerR, 72));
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

          const ringBaseOp = spec.id === 'saturn' ? 0.94 : 0.48;
          baseRingOpacity = ringBaseOp;
          if (spec.id === 'saturn') {
            // Custom analytical planetary shadow shader so Saturn casts a true crisp shadow across its icy rings
            saturnRingShaderMat = track(
              new THREE.ShaderMaterial({
                uniforms: {
                  uMap: { value: saturnRingTex },
                  uSunDirLocal: { value: new THREE.Vector3(-1, 0, 0) },
                  uPlanetRadius: { value: spec.radius },
                  uOpacity: { value: ringBaseOp },
                  uAmbient: { value: palette.isLight ? 0.42 : 0.24 },
                },
                vertexShader: `
                  varying vec2 vUv;
                  varying vec3 vLocalPos;
                  void main() {
                    vUv = uv;
                    vLocalPos = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                  }
                `,
                fragmentShader: `
                  uniform sampler2D uMap;
                  uniform vec3 uSunDirLocal;
                  uniform float uPlanetRadius;
                  uniform float uOpacity;
                  uniform float uAmbient;
                  varying vec2 vUv;
                  varying vec3 vLocalPos;
                  void main() {
                    vec4 texCol = texture2D(uMap, vUv);
                    float alpha = texCol.a * uOpacity;
                    if (alpha < 0.01) discard;
                    // Ray from ring point toward Sun: shadow when point lies on night side within planet's cylinder
                    float proj = dot(vLocalPos, normalize(uSunDirLocal));
                    vec3 perp = vLocalPos - normalize(uSunDirLocal) * proj;
                    float distToAxis = length(perp);
                    float inShadow = smoothstep(uPlanetRadius * 1.04, uPlanetRadius * 0.92, distToAxis) * step(proj, 0.0);
                    float lightFactor = mix(1.0, uAmbient, inShadow);
                    // Subtle icy shimmer across bright B-ring
                    float shimmer = 0.94 + 0.08 * sin(vUv.x * 38.0);
                    gl_FragColor = vec4(texCol.rgb * lightFactor * shimmer, alpha);
                  }
                `,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
              })
            );
            const ringMesh = new THREE.Mesh(ringGeo, saturnRingShaderMat);
            ringMesh.rotation.x = Math.PI * 0.5;
            ringMesh.rotation.y = spec.axialTiltRad;
            saturnRingMesh = ringMesh;
            group.add(ringMesh);
          } else {
            const ringMat = track(
              new THREE.MeshStandardMaterial({
                map: uranusRingTex,
                color: 0xffffff,
                transparent: true,
                opacity: ringBaseOp,
                roughness: 0.78,
                metalness: 0.02,
                envMapIntensity: 0.05,
                side: THREE.DoubleSide,
                depthWrite: false,
              })
            );
            nonEarthRingMat = ringMat;
            const ringMesh = new THREE.Mesh(ringGeo, ringMat);
            ringMesh.rotation.x = Math.PI * 0.5;
            ringMesh.rotation.y = spec.axialTiltRad;
            group.add(ringMesh);
          }
        }
      }

      scene.add(group);
      planetRigs.push({
        spec,
        group,
        spinMesh,
        planetMat: nonEarthMat,
        atmoRimMat,
        baseAtmoIntensity,
        ringMat: nonEarthRingMat,
        saturnRingShaderMat,
        saturnRingMesh,
        baseRingOpacity,
        galileanMoons,
        orbitLineMat,
        baseOrbitOpacity,
        trail,
        baseTrailOpacity: spec.isEarth ? 0.92 : 0.62,
      });
    }

    const planetRigById = new Map<string, PlanetRig>();
    for (let i = 0; i < planetRigs.length; i++) {
      planetRigById.set(planetRigs[i].spec.id, planetRigs[i]);
    }

    // ---- 5. Camera-Space 3D Flight-Stream Ribbons (InstancedMesh) ----
    interface WarpStreakSeed {
      angle: number;
      radial: number;
      z: number;
      speed: number;
      thickness: number;
    }
    const warpRand = seededRand(9907);
    const warpSeeds: WarpStreakSeed[] = [];
    const warpStreakTex = track(createWarpStreakTexture(palette.isLight));
    const warpQuadGeo = track(new THREE.PlaneGeometry(1, 1));
    warpQuadGeo.rotateX(Math.PI * 0.5);

    const warpMat = track(
      new THREE.MeshBasicMaterial({
        map: warpStreakTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: palette.warpUseAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    const warpInstanced = new THREE.InstancedMesh(warpQuadGeo, warpMat, warpCount);
    warpInstanced.frustumCulled = false;
    warpInstanced.visible = false;

    const _streakColor = new THREE.Color();
    for (let i = 0; i < warpCount; i++) {
      const angle = warpRand() * Math.PI * 2;
      const radial = 4.2 + Math.pow(warpRand(), 0.76) * 25.0;
      const z = -4.0 - warpRand() * 88.0;
      const speed = 0.70 + warpRand() * 0.85;
      const thickness = 0.11 + warpRand() * 0.19;
      warpSeeds.push({ angle, radial, z, speed, thickness });

      const roll = warpRand();
      if (roll < 0.5) _streakColor.set(palette.warpStreakColors[0]);
      else if (roll < 0.8) _streakColor.set(palette.warpStreakColors[1]);
      else _streakColor.set(palette.warpStreakColors[2]);
      warpInstanced.setColorAt(i, _streakColor);
    }
    if (warpInstanced.instanceColor) warpInstanced.instanceColor.needsUpdate = true;
    camera.add(warpInstanced);

    const _lookTarget = new THREE.Vector3();
    const _dummyPos = new THREE.Vector3();
    const _dummyScale = new THREE.Vector3();
    const _dummyQuat = new THREE.Quaternion();
    const _dummyMat = new THREE.Matrix4();
    const _zAxis = new THREE.Vector3(0, 0, 1);
    const _sunDirFromEarth = new THREE.Vector3();
    const _saturnSunDir = new THREE.Vector3();
    const _saturnInvQuat = new THREE.Quaternion();

    const _earthTintStart = new THREE.Color(palette.earthTintStartHex);
    const _earthTintEnd = new THREE.Color(palette.earthTintEndHex);
    const _earthEmissiveStart = new THREE.Color(palette.earthEmissiveStartHex);
    const _earthEmissiveEnd = new THREE.Color(palette.earthEmissiveEndHex);

    const _invCamQuat = new THREE.Quaternion();
    let lastW = initW;
    let lastH = initH;

    function afterDraw(cb: () => void, delayMs = 80) {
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
          frameId = window.setTimeout(cb, delayMs);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastCaptionKey = '';
    let smoothPtrX = 0;
    let smoothPtrY = 0;
    const _projVec = new THREE.Vector3();
    const FEATURED_CALLOUT_IDS = ['sun', 'earth', 'mars', 'jupiter', 'saturn'] as const;

    function formatFlightTelemetry(
      progress: number,
      warpIntensity: number,
      destName: string | null
    ): string {
      // Smooth logarithmic approach from ~184 million km down to low Earth orbit (~12,742 km)
      const clamped = Math.max(0, Math.min(1, progress / 0.82));
      const eased = smootherStep(clamped);
      const logStart = Math.log10(184_000_000);
      const logEnd = Math.log10(12_742);
      const km = Math.pow(10, logStart + (logEnd - logStart) * eased);
      const distStr =
        km >= 1_000_000
          ? `${(km / 1_000_000).toFixed(1)} million km from Earth`
          : `${Math.round(km).toLocaleString()} km from Earth`;
      const stageLabel =
        progress < 0.25
          ? 'Solar System'
          : warpIntensity > 0.28
            ? destName && progress >= 0.44
              ? `Heading to ${destName}`
              : 'High-Speed Approach'
            : progress < 0.64
              ? destName
                ? `Heading to ${destName}`
                : 'Approaching Orbit'
              : destName
                ? `Approach Vector · ${destName}`
                : 'Entering Earth Orbit';
      return `${distStr} · ${stageLabel}`;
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

      const elapsedSec = (progress * SOLAR_INTRO_DURATION_MS) / 1000 + extraSec;

      // Internal opaque-to-transparent veil dissolves briskly over the first 200ms so
      // nothing underneath the intro canvas can ever bleed through on Frame 0.
      const veilEl = entryVeilRef.current;
      if (veilEl) {
        const veilAlpha = 1 - smootherStep(Math.min(1, elapsedSec / 0.20));
        if (veilAlpha <= 0.004) {
          veilEl.style.opacity = '0';
          veilEl.style.display = 'none';
        } else {
          veilEl.style.display = 'block';
          veilEl.style.opacity = veilAlpha.toFixed(4);
        }
      }

      // Dynamic optical warp vignette & atmospheric arrival glow (pure compositor opacity/transform)
      const vignetteEl = warpVignetteRef.current;
      if (vignetteEl) {
        const warpGlow =
          (0.22 * (1 - state.themeBackdropBlend) + state.warpIntensity * 0.58) *
          state.canvasOpacity *
          (1 - state.themeBackdropBlend * 0.85);
        vignetteEl.style.opacity = Math.max(0, Math.min(1, warpGlow)).toFixed(3);
        const vigScale = 1 + state.warpIntensity * 0.06;
        vignetteEl.style.transform = `scale3d(${vigScale.toFixed(4)}, ${vigScale.toFixed(4)}, 1)`;
      }

      if (outer && !finishedRef.current) {
        outer.setAttribute('data-solar-phase', state.phase);
        outer.setAttribute('data-solar-progress', state.progress.toFixed(3));
        outer.style.opacity = state.canvasOpacity.toFixed(4);
      }
      if (state.phase !== lastPhase) {
        lastPhase = state.phase;
        p.onPhaseChange?.(state.phase);
      }

      // Quiet, pill-free editorial journey caption (direct DOM refs — zero React re-renders)
      const capWrap = captionWrapRef.current;
      if (capWrap) {
        let capKey = '';
        let eyebrow = '';
        let title = '';
        let capAlpha = 0;
        const destName = p.destinationLabel?.trim() || null;
        if (progress < 0.28) {
          capKey = 'solar';
          eyebrow = 'SOLAR SYSTEM';
          title = 'Our Solar System';
          const introIn = 0.48 + 0.52 * smootherStep(Math.min(1, progress / 0.06));
          capAlpha =
            introIn *
            (1 - smootherStep(Math.max(0, (progress - 0.22) / 0.06)));
        } else if (progress >= 0.28 && progress < 0.65) {
          capKey = destName ? `flight-${destName}` : 'flight';
          eyebrow = 'APPROACHING';
          title = destName ? `Heading to ${destName}` : 'Heading Home · Earth';
          capAlpha =
            smootherStep(Math.min(1, (progress - 0.28) / 0.06)) *
            (1 - smootherStep(Math.max(0, (progress - 0.58) / 0.07)));
        } else if (progress >= 0.64 && progress < 0.80) {
          capKey = destName ? `earth-${destName}` : 'earth';
          eyebrow = destName ? `DESTINATION · ${destName.toUpperCase()}` : 'PLANET EARTH';
          title = destName ? `Arriving in ${destName}` : 'Building the World Map';
          capAlpha =
            smootherStep(Math.min(1, (progress - 0.64) / 0.05)) *
            (1 - smootherStep(Math.max(0, (progress - 0.75) / 0.05)));
        }
        if (capKey && capKey !== lastCaptionKey) {
          lastCaptionKey = capKey;
          if (captionEyebrowRef.current) captionEyebrowRef.current.textContent = eyebrow;
          if (captionTitleRef.current) captionTitleRef.current.textContent = title;
        }
        const finalCapAlpha = capAlpha * state.canvasOpacity;
        capWrap.style.opacity = finalCapAlpha.toFixed(3);
        capWrap.style.transform = `translate3d(0, ${((1 - capAlpha) * 6).toFixed(1)}px, 0)`;
        if (captionTelemetryRef.current && (frameIndex < 2 || elapsedSec - lastTelemetryUpdateSec >= 0.065)) {
          lastTelemetryUpdateSec = elapsedSec;
          const nextTelemetry = formatFlightTelemetry(progress, state.warpIntensity, destName);
          if (nextTelemetry !== lastTelemetryText) {
            lastTelemetryText = nextTelemetry;
            captionTelemetryRef.current.textContent = nextTelemetry;
          }
        }
        if (progressBarRef.current) {
          const pct = Math.min(100, Math.max(0, (progress / 0.84) * 100));
          progressBarRef.current.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
        }
      }

      // Animate sky dome shimmer, twinkling starfield, foreground parallax dust & dual-tail shooting comets
      skyDomeMat.uniforms.uTime.value = elapsedSec;
      starMat.uniforms.uTime.value = elapsedSec;
      cosmicDustMat.uniforms.uTime.value = elapsedSec;
      const dustFade = state.orbitLinesOpacity * (1 - state.themeBackdropBlend);
      cosmicDustPoints.visible = dustFade > 0.01;
      cosmicDustMat.uniforms.uOpacity.value = (palette.isLight ? 0.30 : 0.46) * dustFade;

      for (let cIdx = 0; cIdx < shootingComets.length; cIdx++) {
        const comet = shootingComets[cIdx];
        const uComet = (progress - comet.tStart) / Math.max(0.001, comet.tEnd - comet.tStart);
        if (uComet > 0 && uComet < 1 && state.orbitLinesOpacity > 0.04) {
          comet.line.visible = true;
          comet.dustLine.visible = true;
          comet.headSprite.visible = true;
          const fade = Math.sin(uComet * Math.PI);
          const baseOp = fade * (palette.isLight ? 0.56 : 0.90) * state.orbitLinesOpacity;
          comet.mat.opacity = baseOp;
          comet.dustMat.opacity = baseOp * 0.72;
          comet.headMat.opacity = Math.min(1, baseOp * 1.15);
          const spanU = comet.tailLen / Math.max(1, comet.velocity.length());
          for (let s = 0; s < COMET_SEGMENTS; s++) {
            const frac = s / (COMET_SEGMENTS - 1);
            const tPos = Math.max(0, uComet - frac * spanU);
            const arch = 4 * tPos * (1 - tPos);
            const px = comet.origin.x + comet.velocity.x * tPos + comet.arcDip.x * arch;
            const py = comet.origin.y + comet.velocity.y * tPos + comet.arcDip.y * arch;
            const pz = comet.origin.z + comet.velocity.z * tPos + comet.arcDip.z * arch;
            comet.positions[s * 3] = px;
            comet.positions[s * 3 + 1] = py;
            comet.positions[s * 3 + 2] = pz;
            // Subtle curved secondary dust-tail offset
            const spread = frac * frac * 3.2;
            comet.dustPositions[s * 3] = px;
            comet.dustPositions[s * 3 + 1] = py + spread;
            comet.dustPositions[s * 3 + 2] = pz - spread * 0.45;
          }
          comet.geo.attributes.position.needsUpdate = true;
          comet.dustGeo.attributes.position.needsUpdate = true;
          comet.headSprite.position.set(comet.positions[0], comet.positions[1], comet.positions[2]);
          comet.headSprite.scale.setScalar(comet.headScale * (0.85 + 0.25 * fade));
        } else {
          comet.line.visible = false;
          comet.dustLine.visible = false;
          comet.headSprite.visible = false;
        }
      }

      // Animate Sun photosphere, volumetric corona prominences, rays & lens flare — dissolving smoothly on approach
      const sunFade = state.sunOpacity;
      sunGroup.visible = sunFade > 0.004;
      sunPlasmaMat.uniforms.uTime.value = elapsedSec;
      sunPlasmaMat.uniforms.uOpacity.value = sunFade;
      sunPlasmaMat.depthWrite = sunFade > 0.92;
      sunCoronaMat.uniforms.uTime.value = elapsedSec;
      sunCoronaMat.uniforms.uOpacity.value = sunFade;
      sunCoronaMesh.rotation.y = elapsedSec * 0.14;
      const sunPulse = 1 + 0.032 * Math.sin(elapsedSec * 1.45);
      sunInnerSprite.scale.setScalar(SUN_RADIUS * (palette.isLight ? 4.4 : 5.2) * sunPulse);
      sunInnerMat.opacity = palette.sunCoronaOpacity * sunFade;
      sunRaysSprite.scale.setScalar(
        SUN_RADIUS * (palette.isLight ? 7.2 : 8.8) * (1 + 0.025 * Math.cos(elapsedSec * 1.15))
      );
      sunRaysMat.rotation = elapsedSec * 0.085;
      sunRaysMat.opacity = palette.sunRaysOpacity * sunFade;
      sunFlareMat.opacity =
        palette.sunFlareOpacity *
        (0.86 + 0.14 * Math.sin(elapsedSec * 2.1)) *
        sunFade;
      zodiacalMat.uniforms.uOpacity.value = (palette.isLight ? 0.14 : 0.24) * sunFade;

      // Slowly revolve Asteroid Belt and melt it smoothly away as we sweep past Mars toward Earth
      beltGroup.rotation.y = elapsedSec * 0.045;
      const beltFade = state.asteroidBeltOpacity;
      beltGroup.visible = beltFade > 0.004;
      asteroidMat.opacity = beltFade;
      asteroidMat.depthWrite = beltFade > 0.92;

      // Update all 9 planets, Fresnel rims, Saturn ring shadows, Galilean moons & trails with C² depth dissolve
      const planetsFade = state.distantPlanetsOpacity;
      galileanMoonMat.opacity = planetsFade;
      galileanMoonMat.depthWrite = planetsFade > 0.92;
      for (let i = 0; i < planetRigs.length; i++) {
        const rig = planetRigs[i];
        const pos = computePlanetPosition(rig.spec, progress, extraSec);
        rig.group.position.set(pos.x, pos.y, pos.z);
        rig.orbitLineMat.opacity = rig.baseOrbitOpacity * state.orbitLinesOpacity;
        rig.trail.mat.opacity = rig.baseTrailOpacity * state.orbitLinesOpacity;

        if (state.orbitLinesOpacity > 0.006) {
          rig.trail.line.visible = true;
          if (!isCompactViewport || frameIndex < 2 || frameIndex % 2 === 0) {
            updateOrbitalCometTrail(rig.trail.positions, rig.trail.geo, rig.spec, progress, extraSec);
          }
        } else {
          rig.trail.line.visible = false;
        }

        if (rig.spec.isEarth) {
          rig.spinMesh.rotation.y = state.earthSpinRad;
          if (earthMistMesh) {
            earthMistMesh.rotation.y = state.earthSpinRad * 1.15 + 0.35;
          }
          if (earthAuroraMesh && earthAuroraMat) {
            earthAuroraMesh.rotation.y = state.earthSpinRad * 0.92;
            earthAuroraMat.uniforms.uTime.value = elapsedSec;
            const approachBell =
              smootherStep(Math.max(0, Math.min(1, (progress - 0.24) / 0.22))) *
              (1 - state.themeBackdropBlend);
            const auroraOp = (palette.isLight ? 0.22 : 0.44) * approachBell;
            earthAuroraMat.uniforms.uOpacity.value = auroraOp;
            earthAuroraMesh.visible = auroraOp > 0.008;
          }
          if (earthAtmoMat) {
            _sunDirFromEarth.set(-pos.x, -pos.y, -pos.z).normalize();
            earthAtmoMat.uniforms.uSunDir.value.copy(_sunDirFromEarth);
          }
          // Subtle mid-approach dual-gimbal orbital lock-on rings (completely gone well before handoff at 0.80)
          if (earthLockRingMesh && earthLockRingMat) {
            const lockIn = smootherStep(Math.max(0, Math.min(1, (progress - 0.16) / 0.14)));
            const lockOut = 1 - smootherStep(Math.max(0, Math.min(1, (progress - 0.46) / 0.16)));
            const lockOp = lockIn * lockOut * (palette.isLight ? 0.36 : 0.48);
            earthLockRingMesh.visible = lockOp > 0.006;
            earthLockRingMat.opacity = lockOp;
            const lockScale = 1.32 - lockIn * 0.28;
            earthLockRingMesh.scale.setScalar(lockScale);
            earthLockRingMesh.rotation.z = elapsedSec * 0.42;
            if (earthLockRingOuterMesh && earthLockRingOuterMat) {
              const outerOp = lockOp * 0.62;
              earthLockRingOuterMesh.visible = outerOp > 0.005;
              earthLockRingOuterMat.opacity = outerOp;
              earthLockRingOuterMesh.scale.setScalar(1.42 - lockIn * 0.36);
              earthLockRingOuterMesh.rotation.z = -elapsedSec * 0.28;
            }
          }
          // Luminous orbital aviation preview arcs shimmer in during final approach, foreshadowing the Atlas flight layer
          if (
            earthFlightGroup &&
            earthFlightPulseGeo &&
            earthFlightPulseMat &&
            earthFlightPulsePositions
          ) {
            const arcIn = smootherStep(Math.max(0, Math.min(1, (progress - 0.48) / 0.18)));
            const arcOut = 1 - smootherStep(Math.max(0, Math.min(1, (progress - 0.76) / 0.14)));
            const arcAlpha = arcIn * arcOut;
            earthFlightGroup.visible = arcAlpha > 0.008;
            if (earthFlightGroup.visible) {
              const lineOp = arcAlpha * (palette.isLight ? 0.44 : 0.62);
              earthFlightPulseMat.opacity = arcAlpha * (palette.isLight ? 0.82 : 0.96);
              for (let a = 0; a < earthFlightArcs.length; a++) {
                const arc = earthFlightArcs[a];
                arc.lineMat.opacity = lineOp;
                const u = (arc.phase + elapsedSec * arc.speed) % 1;
                const fIdx = u * (arc.points.length - 1);
                const i0 = Math.floor(fIdx);
                const i1 = Math.min(arc.points.length - 1, i0 + 1);
                const frac = fIdx - i0;
                const p0 = arc.points[i0];
                const p1 = arc.points[i1];
                earthFlightPulsePositions[a * 3] = p0.x + (p1.x - p0.x) * frac;
                earthFlightPulsePositions[a * 3 + 1] = p0.y + (p1.y - p0.y) * frac;
                earthFlightPulsePositions[a * 3 + 2] = p0.z + (p1.z - p0.z) * frac;
              }
              earthFlightPulseGeo.attributes.position.needsUpdate = true;
            }
          }
        } else {
          rig.group.visible = planetsFade > 0.004;
          rig.spinMesh.rotation.y = elapsedSec * rig.spec.spinSpeed;
          if (rig.planetMat) {
            rig.planetMat.opacity = planetsFade;
            rig.planetMat.depthWrite = planetsFade > 0.92;
          }
          if (rig.atmoRimMat && rig.baseAtmoIntensity !== undefined) {
            rig.atmoRimMat.uniforms.uIntensity.value = rig.baseAtmoIntensity * planetsFade;
          }
          if (rig.ringMat && rig.baseRingOpacity !== undefined) {
            rig.ringMat.opacity = rig.baseRingOpacity * planetsFade;
          }
          if (rig.saturnRingShaderMat && rig.saturnRingMesh && rig.baseRingOpacity !== undefined) {
            rig.saturnRingShaderMat.uniforms.uOpacity.value = rig.baseRingOpacity * planetsFade;
            // Transform Sun direction (-pos) into Saturn ring mesh local space with zero allocations
            _saturnSunDir.set(-pos.x, -pos.y, -pos.z).normalize();
            _saturnInvQuat.copy(rig.saturnRingMesh.quaternion).invert();
            _saturnSunDir.applyQuaternion(_saturnInvQuat);
            rig.saturnRingShaderMat.uniforms.uSunDirLocal.value.copy(_saturnSunDir);
          }
          if (rig.galileanMoons) {
            for (let mIdx = 0; mIdx < rig.galileanMoons.length; mIdx++) {
              const gm = rig.galileanMoons[mIdx];
              const mAng = gm.phase + elapsedSec * gm.speed;
              const mz = Math.sin(mAng) * gm.orbitR;
              gm.mesh.position.set(
                Math.cos(mAng) * gm.orbitR,
                mz * Math.sin(gm.tilt),
                mz * Math.cos(gm.tilt)
              );
            }
          }
        }
      }

      // Position & gently spin Earth's orbiting Moon with velvet C² fade & subtle orbital drift away from focus
      const moonFade = state.moonOpacity;
      const moonRecede = 1 + (1 - moonFade) * 0.28;
      moonMesh.position.set(
        state.earthPos.x + (state.moonPos.x - state.earthPos.x) * moonRecede,
        state.earthPos.y + (state.moonPos.y - state.earthPos.y) * moonRecede,
        state.earthPos.z + (state.moonPos.z - state.earthPos.z) * moonRecede
      );
      moonMesh.rotation.y = elapsedSec * 0.25;
      moonMesh.visible = moonFade > 0.004;
      moonMat.opacity = moonFade;
      moonMat.depthWrite = moonFade > 0.92;

      if (earthBeaconSprite && earthBeaconMat) {
        earthBeaconMat.opacity = state.earthBeaconOpacity * (palette.isLight ? 0.62 : 0.74);
        const pulseScale = EARTH_PLANET_SPEC.radius * (4.8 + Math.sin(elapsedSec * 3.8) * 0.42);
        earthBeaconSprite.scale.setScalar(pulseScale);
      }

      // Smooth banked camera flight position, gaze target, subtle interactive pointer parallax, roll lean & FOV
      const ptrDamp = 1 - Math.exp(-5.4 * Math.max(0.004, dtSec));
      smoothPtrX += (pointerTargetRef.current.x - smoothPtrX) * ptrDamp;
      smoothPtrY += (pointerTargetRef.current.y - smoothPtrY) * ptrDamp;
      // Gently decay parallax to exact 0 well before Earth handoff so pixel alignment stays exact
      const parallaxWeight =
        (1 - smootherStep(Math.max(0, Math.min(1, (progress - 0.38) / 0.28)))) *
        (1 - state.themeBackdropBlend);
      const pOffX = smoothPtrX * 4.4 * parallaxWeight;
      const pOffY = -smoothPtrY * 2.8 * parallaxWeight;

      camera.position.set(
        state.cameraPos.x + pOffX,
        state.cameraPos.y + pOffY,
        state.cameraPos.z
      );
      _lookTarget.set(state.cameraTarget.x, state.cameraTarget.y, state.cameraTarget.z);
      camera.lookAt(_lookTarget);
      if (Math.abs(state.cameraRollRad) > 1e-4) {
        camera.rotateZ(state.cameraRollRad);
      }
      camera.fov = state.fovDeg;

      const offsetBlend = smootherStep(Math.max(0, Math.min(1, (progress - 0.66) / 0.22)));
      const dxPx = (p.globeCenterOffset?.x ?? 0) * offsetBlend;
      const dyPx = (h * 0.005 + (p.globeCenterOffset?.y ?? 0)) * offsetBlend;
      if (Math.abs(dxPx) > 0.05 || Math.abs(dyPx) > 0.05) {
        camera.setViewOffset(w, h, -dxPx, -dyPx, w, h);
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      // Keep the smooth single-softbox studio environment locked to camera screen space
      _invCamQuat.copy(camera.quaternion).invert();
      scene.environmentRotation.setFromQuaternion(_invCamQuat);

      // Project live 3D minimalist planet callouts (zero React re-renders)
      const calloutFadeIn = 0.45 + 0.55 * smootherStep(Math.max(0, Math.min(1, progress / 0.05)));
      const distantCalloutAlpha =
        calloutFadeIn *
        (1 - smootherStep(Math.max(0, Math.min(1, (progress - 0.36) / 0.16)))) *
        state.canvasOpacity;
      const earthCalloutAlpha =
        calloutFadeIn *
        (1 - smootherStep(Math.max(0, Math.min(1, (progress - 0.60) / 0.12)))) *
        state.canvasOpacity;

      for (let c = 0; c < FEATURED_CALLOUT_IDS.length; c++) {
        const cid = FEATURED_CALLOUT_IDS[c];
        const el = calloutRefs.current[cid];
        if (!el) continue;
        const alpha = cid === 'earth' ? earthCalloutAlpha : distantCalloutAlpha;
        if (alpha <= 0.015) {
          el.style.opacity = '0';
          continue;
        }
        if (cid === 'sun') {
          _projVec.set(0, 6.2, 0);
        } else {
          const rig = planetRigById.get(cid);
          if (!rig) {
            el.style.opacity = '0';
            continue;
          }
          _projVec.copy(rig.group.position);
          _projVec.y += rig.spec.radius * 1.45 + 0.55;
        }
        _projVec.project(camera);
        if (_projVec.z < -1 || _projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        const edgeDist = Math.min(sx, w - sx, sy, h - sy);
        if (edgeDist < 28) {
          el.style.opacity = '0';
          continue;
        }
        const edgeFade = smootherStep(Math.min(1, (edgeDist - 28) / 56));
        const finalAlpha = alpha * edgeFade;
        el.style.opacity = finalAlpha.toFixed(3);
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }

      // Update camera-space 3D flight-stream ribbons
      if (state.warpIntensity > 0.006) {
        warpInstanced.visible = true;
        warpMat.opacity = Math.min(
          palette.warpOpacityMax,
          Math.pow(state.warpIntensity, 0.78) * palette.warpOpacityMax
        );
        const travelSpeed = (58 + state.warpIntensity * 265) * Math.max(0.004, dtSec);
        const streakLen = 3.2 + state.warpIntensity * 22.0;

        for (let i = 0; i < warpCount; i++) {
          const seed = warpSeeds[i];
          seed.z += travelSpeed * seed.speed;
          if (seed.z > -0.8) {
            seed.z = -88.0 - (seed.z % 14.0);
          }
          const x = Math.cos(seed.angle) * seed.radial;
          const y = Math.sin(seed.angle) * seed.radial;
          const len = streakLen * seed.speed;
          _dummyPos.set(x, y, seed.z - len * 0.5);
          _dummyQuat.setFromAxisAngle(_zAxis, seed.angle + Math.PI * 0.5);
          _dummyScale.set(seed.thickness * (0.65 + state.warpIntensity * 0.52), 1, len);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          warpInstanced.setMatrixAt(i, _dummyMat);
        }
        warpInstanced.instanceMatrix.needsUpdate = true;
      } else {
        warpInstanced.visible = false;
        warpMat.opacity = 0;
      }

      // Smoothly harmonize sky dome & backdrop with Atlas canvas while keeping Earth continuously glossy!
      scratchBgColor.copy(bgStartColor).lerp(bgEndColor, state.themeBackdropBlend);
      scene.background = scratchBgColor;
      skyDomeMat.uniforms.uBlendToBg.value = state.themeBackdropBlend;

      // Smoothly transition from solar-system sunlight to studio globe gloss matching ThreeEarthCanvas
      // so the blue sphere stays continuously glossy with zero over-exposure or matte dip.
      const arrivalGloss = smootherStep(Math.max(0, Math.min(1, (progress - 0.36) / 0.36)));
      sunPointLight.intensity = palette.sunPointIntensity * sunFade;
      keyFillLight.intensity = palette.keyLightIntensity * (1 - arrivalGloss);
      earthGlossLight.intensity = (palette.isLight ? 1.24 : 1.32) * arrivalGloss;
      earthRimLight.intensity = 0.34 * arrivalGloss;
      cosmicHemi.intensity = THREE.MathUtils.lerp(
        palette.ambientIntensity,
        palette.isLight ? 1.20 : 0.88,
        arrivalGloss
      );
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        palette.isLight ? 1.08 : 1.14,
        1.04,
        arrivalGloss
      );

      if (palette.isLight) {
        starMat.uniforms.uOpacity.value = palette.starOpacity * (1 - state.themeBackdropBlend * 0.88);
        if (earthOceanMat) {
          earthOceanMat.color.copy(_earthTintStart).lerp(_earthTintEnd, state.themeBackdropBlend * 0.50);
          earthOceanMat.emissive
            .copy(_earthEmissiveStart)
            .lerp(_earthEmissiveEnd, state.themeBackdropBlend);
          earthOceanMat.emissiveIntensity = 0.24 - arrivalGloss * 0.06;
          earthOceanMat.clearcoat = 0.72 + arrivalGloss * 0.08;
          earthOceanMat.clearcoatRoughness = 0.22 - arrivalGloss * 0.02;
        }
        if (earthMistMat) {
          earthMistMat.opacity = 0.42 * (1 - state.themeBackdropBlend * 0.85);
        }
        if (earthAtmoMat) {
          earthAtmoMat.uniforms.uIntensity.value =
            palette.earthAtmoIntensity * (1 - state.themeBackdropBlend * 0.20);
        }
        if (earthHaloMat) {
          earthHaloMat.uniforms.uIntensity.value =
            palette.earthHaloIntensity * (1 - state.themeBackdropBlend * 0.16);
        }
      } else {
        starMat.uniforms.uOpacity.value = palette.starOpacity;
        if (earthOceanMat) {
          earthOceanMat.color
            .copy(_earthTintStart)
            .lerp(_earthTintEnd, state.themeBackdropBlend * 0.30);
          earthOceanMat.emissive
            .copy(_earthEmissiveStart)
            .lerp(_earthEmissiveEnd, state.themeBackdropBlend);
          earthOceanMat.emissiveIntensity = 0.26 - arrivalGloss * 0.08;
          earthOceanMat.clearcoat = 0.72 + arrivalGloss * 0.10;
          earthOceanMat.clearcoatRoughness = 0.22 - arrivalGloss * 0.03;
        }
        if (earthMistMat) {
          earthMistMat.opacity = 0.36 * (1 - state.themeBackdropBlend * 0.78);
        }
      }

      renderer.render(scene, camera);
    }

    let smoothDtMs = 16.67;
    let frameIndex = 0;
    let lastTelemetryUpdateSec = -1;
    let lastTelemetryText = '';
    let isPageHidden = typeof document !== 'undefined' && document.hidden;

    const handleVisibilityChange = () => {
      isPageHidden = document.hidden;
      if (!isPageHidden && !disposed && !finishedRef.current) {
        lastNow = performance.now();
        smoothDtMs = 16.67;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        if (isSoftwareGl) afterDraw(tick, 40);
        else frameId = window.requestAnimationFrame(tick);
      }
    };
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      if (disposed || finishedRef.current) return;
      finishedRef.current = true;
      if (!handoffFired) {
        handoffFired = true;
        propsRef.current.onBeginHandoff();
      }
      propsRef.current.onComplete();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    function tick() {
      if (disposed || finishedRef.current || isPageHidden) return;
      const now = performance.now();
      const inHandoff = elapsedMs / SOLAR_INTRO_DURATION_MS >= HANDOFF_START_T;
      const maxDtMs = isSoftwareGl ? (inHandoff ? 280 : 220) : frameIndex < 5 ? 16.67 : 40;
      const rawDtMs = Math.min(maxDtMs, Math.max(4, now - lastNow));
      lastNow = now;
      frameIndex += 1;
      // Exponentially smooth frame delta on GPUs so isolated GC or timer blips never cause camera jumps
      smoothDtMs = isSoftwareGl ? rawDtMs : smoothDtMs + (rawDtMs - smoothDtMs) * 0.20;
      const dtMs = isSoftwareGl ? rawDtMs : Math.min(32, Math.max(4, smoothDtMs));

      const candidateProgress = Math.min(1, (elapsedMs + dtMs) / SOLAR_INTRO_DURATION_MS);

      if (candidateProgress >= HANDOFF_START_T && !propsRef.current.featuresReady) {
        extraSpinSec += dtMs / 1000;
        renderFrame(HANDOFF_START_T - 0.005, dtMs / 1000, extraSpinSec);
        if (isSoftwareGl) afterDraw(tick, 40);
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
        // Once handoff begins, all distant solar bodies are hidden; pace software WebGL briskly
        // so SolarSystemIntroCanvas finishes fading & unmounts well before GlobeAssemblyCanvas ends.
        if (isSoftwareGl) afterDraw(tick, progress >= HANDOFF_START_T ? 12 : 80);
        else frameId = window.requestAnimationFrame(tick);
      } else if (!finishedRef.current) {
        finishedRef.current = true;
        propsRef.current.onComplete();
      }
    }

    // Pre-compile shaders once on hardware GPUs so mid-flight approach & fades never hitch,
    // then reset lastNow right after Frame 0 so Frame 1 never leaps past shader-compile time.
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    renderFrame(0, 0.016, 0);
    lastNow = performance.now();
    if (!isPageHidden) {
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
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
  }, [visualTheme]);

  return (
    <div
      ref={containerRef}
      data-testid="solar-system-intro"
      data-solar-theme={visualTheme}
      data-solar-phase="orbiting"
      data-solar-progress="0.000"
      data-planet-count={String(SOLAR_SYSTEM_PLANETS.length)}
      className="absolute inset-0 z-[14] overflow-hidden will-change-[opacity]"
      style={{
        width: `${width}px`,
        height: `${height}px`,
        backgroundColor: initialPalette.containerBg,
      }}
    >
      <div ref={mountRef} aria-hidden="true" className="h-full w-full" />

      {/* Dynamic optical warp vignette & atmospheric depth layer (compositor-only, zero backdrop-blur) */}
      <div
        ref={warpVignetteRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[28] will-change-[opacity,transform]"
        style={{
          opacity: 0.22,
          background: initialPalette.isLight
            ? 'radial-gradient(ellipse 76% 72% at 50% 50%, rgba(255,255,255,0) 46%, rgba(14,116,144,0.16) 84%, rgba(12,74,110,0.26) 100%)'
            : 'radial-gradient(ellipse 76% 72% at 50% 50%, rgba(2,5,13,0) 44%, rgba(8,47,73,0.26) 82%, rgba(2,5,13,0.68) 100%)',
        }}
      />

      {/* Opaque-to-transparent Frame-0 entry veil (prevents any bleed-through while dissolving smoothly) */}
      <div
        ref={entryVeilRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[33] will-change-[opacity]"
        style={{
          backgroundColor: initialPalette.containerBg,
          opacity: 1,
        }}
      />

      {/* Live 3D-projected minimalist planet callouts (direct DOM ref transforms — zero React re-renders) */}
      <div
        aria-hidden="true"
        data-testid="solar-planet-callouts"
        className="pointer-events-none absolute inset-0 z-[29] overflow-hidden select-none"
      >
        {(
          [
            { id: 'sun', label: 'SUN', accent: false },
            {
              id: 'earth',
              label: destinationLabel
                ? `EARTH · ${destinationLabel.toUpperCase()}`
                : 'EARTH · DESTINATION',
              accent: true,
            },
            { id: 'mars', label: 'MARS', accent: false },
            { id: 'jupiter', label: 'JUPITER', accent: false },
            { id: 'saturn', label: 'SATURN', accent: false },
          ] as const
        ).map(({ id, label, accent }) => (
          <div
            key={id}
            ref={(el) => {
              calloutRefs.current[id] = el;
            }}
            style={{ opacity: 0 }}
            className="absolute left-0 top-0 flex flex-col items-center gap-0.5 will-change-[transform,opacity]"
          >
            <span
              className={`font-mono text-[9.5px] font-semibold tracking-[0.2em] whitespace-nowrap ${
                accent
                  ? initialPalette.isLight
                    ? 'text-sky-800 drop-shadow-[0_1px_6px_rgba(255,255,255,0.95)]'
                    : 'text-cyan-300 drop-shadow-[0_1px_10px_rgba(34,211,238,0.55)]'
                  : initialPalette.isLight
                    ? 'text-slate-700/90 drop-shadow-[0_1px_6px_rgba(255,255,255,0.9)]'
                    : 'text-slate-200/80 drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]'
              }`}
            >
              {label}
            </span>
            <span
              className={`h-2.5 w-px ${
                accent
                  ? initialPalette.isLight
                    ? 'bg-sky-600/75'
                    : 'bg-cyan-400/80'
                  : initialPalette.isLight
                    ? 'bg-slate-600/45'
                    : 'bg-white/35'
              }`}
            />
            <span
              className={`h-1 w-1 rounded-full ${
                accent
                  ? initialPalette.isLight
                    ? 'bg-sky-600'
                    : 'bg-cyan-300'
                  : initialPalette.isLight
                    ? 'bg-slate-600/65'
                    : 'bg-white/60'
              }`}
            />
          </div>
        ))}
      </div>

      {/* Quiet, pill-free editorial journey caption + clear live distance readout */}
      <div
        ref={captionWrapRef}
        aria-hidden="true"
        data-testid="solar-intro-caption"
        className="pointer-events-none fixed bottom-[calc(var(--safe-bottom)+1.35rem)] left-[calc(var(--safe-left)+1.25rem)] z-[31] flex flex-col gap-0.5 select-none will-change-[opacity,transform]"
        style={{ opacity: 0 }}
      >
        <span
          ref={captionEyebrowRef}
          className={`font-mono text-[10px] font-semibold tracking-[0.22em] uppercase ${
            initialPalette.isLight ? 'text-sky-800/85' : 'text-cyan-300/85'
          }`}
        >
          SOLAR SYSTEM
        </span>
        <span
          ref={captionTitleRef}
          className={`font-display text-sm sm:text-base font-semibold tracking-tight ${
            initialPalette.isLight
              ? 'text-slate-900 drop-shadow-[0_1px_10px_rgba(255,255,255,0.85)]'
              : 'text-white/95 drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)]'
          }`}
        >
          Our Solar System
        </span>
        <span
          ref={captionTelemetryRef}
          className={`mt-0.5 font-sans text-[11px] font-medium tracking-wide tabular-nums ${
            initialPalette.isLight ? 'text-slate-700/90' : 'text-slate-300/90'
          }`}
        >
          184.0 million km from Earth · Solar System
        </span>
        <div
          className={`mt-1.5 h-[2px] w-40 overflow-hidden rounded-full ${
            initialPalette.isLight ? 'bg-slate-900/12' : 'bg-white/15'
          }`}
        >
          <div
            ref={progressBarRef}
            className={`h-full w-full origin-left ${
              initialPalette.isLight ? 'bg-sky-600/85' : 'bg-cyan-400/90'
            }`}
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </div>

      {/* Quiet, accessible Skip Intro button (solid translucent fill — zero backdrop-blur over WebGL) */}
      <button
        type="button"
        onClick={requestSmoothSkip}
        aria-label="Skip solar system intro"
        data-testid="skip-solar-intro"
        className={`fixed bottom-[calc(var(--safe-bottom)+1.25rem)] right-[calc(var(--safe-right)+1.25rem)] z-[32] flex min-h-[40px] sm:min-h-[36px] items-center gap-2 rounded-full border px-4 sm:px-3.5 py-1.5 text-xs font-medium tracking-wide transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          initialPalette.isLight
            ? 'border-slate-900/15 bg-white/90 text-slate-800 hover:border-sky-600/50 hover:bg-white hover:text-slate-950'
            : 'border-white/15 bg-[#070B14]/86 text-slate-200 hover:border-sky-400/50 hover:bg-[#0D1628]/94 hover:text-white'
        }`}
      >
        <span>Skip Intro</span>
        <kbd
          className={`hidden sm:inline-block rounded border px-1.5 py-0.5 font-mono text-[9.5px] leading-none ${
            initialPalette.isLight
              ? 'border-slate-900/15 bg-slate-100/80 text-slate-600'
              : 'border-white/15 bg-white/10 text-slate-300'
          }`}
        >
          Esc
        </kbd>
      </button>
    </div>
  );
}
