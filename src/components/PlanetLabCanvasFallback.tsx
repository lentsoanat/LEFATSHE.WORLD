/**
 * Interactive 3D-projected HTML5 2D Canvas simulator engine for Planet Lab.
 *
 * Activates automatically whenever WebGL2 is unavailable, disabled by browser
 * policy, or loses its GPU context—guaranteeing every single Planet Lab module
 * stays realistic, animated, orbitable, and click-interactive on 100% of devices.
 */
import { useEffect, useRef } from 'react';
import {
  EARTH_AXIAL_TILT_DEG,
  EARTH_CONTINENTS,
  EARTH_OCEANS,
  type EarthFeatureDestination,
  type EarthLayerSpec,
  type PlanetLabTab,
  type TectonicBoundaryId,
  type WaterCycleStage,
} from '../utils/kidPlanetLab';
import {
  altitudeKmToNormalizedHeight,
  buildGreatCircleArcPoints,
  computeOrbitEarthPosition,
  computeSunDirectionForHour,
  latLonToCartesian,
} from '../utils/planetLabThreeMath';
import { CONTINENT_POLYGONS } from '../utils/planetLabTextures';
import type { DayClimateViewMode } from './PlanetLabThreeStage';

import { detectThermalPerformanceProfile } from '../utils/devicePerformance';

export interface PlanetLabCanvasFallbackProps {
  activeTab: PlanetLabTab;
  selectedLayerId: EarthLayerSpec['id'];
  onSelectLayer?: (layerId: EarthLayerSpec['id']) => void;
  explodeFactor: number;
  dayClimateView: DayClimateViewMode;
  simHour: number;
  simLat: number;
  simMonth: number;
  solarDeclinationDeg: number;
  selectedTectonic: TectonicBoundaryId;
  simAltitudeKm: number;
  activeWaterStage: WaterCycleStage['id'];
  focusedDestinationId: string;
  onSelectDestination?: (dest: EarthFeatureDestination) => void;
  fromPoint: { name: string; lat: number; lon: number };
  toPoint: { name: string; lat: number; lon: number };
  simLon: number;
  pledgesCount: number;
  totalPledges: number;
  isPlaying: boolean;
  simSpeed?: number;
  resetCounter: number;
  onAnimateHour?: (nextHour: number) => void;
  onAnimateMonth?: (nextMonth: number) => void;
}

const DEG2RAD = Math.PI / 180;
const ALL_DESTINATIONS: readonly EarthFeatureDestination[] = [
  ...EARTH_OCEANS,
  ...EARTH_CONTINENTS,
];

interface RotatedPoint {
  x: number;
  y: number;
  z: number;
}

function projectSpherePoint(
  latDeg: number,
  lonDeg: number,
  rotLonDeg: number,
  rotLatDeg: number,
  radius: number
): RotatedPoint {
  const lat = latDeg * DEG2RAD;
  const lon = (lonDeg - rotLonDeg) * DEG2RAD;
  const tilt = rotLatDeg * DEG2RAD;

  const cosLat = Math.cos(lat);
  const x0 = radius * cosLat * Math.sin(lon);
  const y0 = radius * Math.sin(lat);
  const z0 = radius * cosLat * Math.cos(lon);

  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const y1 = y0 * cosT - z0 * sinT;
  const z1 = y0 * sinT + z0 * cosT;

  return { x: x0, y: -y1, z: z1 };
}

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  const bg = ctx.createRadialGradient(w * 0.45, h * 0.42, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  bg.addColorStop(0, '#0d1d3a');
  bg.addColorStop(0.55, '#071124');
  bg.addColorStop(1, '#040914');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 95; i++) {
    const sx = ((Math.sin(i * 127.1 + 1.3) * 43758.5453) % 1 + 1) % 1;
    const sy = ((Math.sin(i * 311.7 + 2.7) * 43758.5453) % 1 + 1) % 1;
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1.2 + (i % 5) * 0.4) + i));
    const r = i % 7 === 0 ? 1.65 : 1.05;
    ctx.fillStyle =
      i % 9 === 0
        ? `rgba(253, 224, 71, ${twinkle * 0.75})`
        : `rgba(219, 234, 254, ${twinkle * 0.8})`;
    ctx.beginPath();
    ctx.arc(sx * w, sy * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRealisticEarthGlobe(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  rotLonDeg: number,
  rotLatDeg: number,
  opts: {
    sunX?: number;
    sunY?: number;
    sunZ?: number;
    showNightLights?: boolean;
    showMeridians?: boolean;
    atmosphereColor?: string;
    biosphereBoost?: number;
    cloudOffsetDeg?: number;
  } = {}
): void {
  const {
    sunX = -0.45,
    sunY = -0.35,
    sunZ = 0.82,
    showNightLights = false,
    showMeridians = false,
    atmosphereColor = 'rgba(56, 189, 248, 0.55)',
    biosphereBoost = 0,
    cloudOffsetDeg = 0,
  } = opts;

  // Outer Rayleigh atmospheric aura
  const aura = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.24);
  aura.addColorStop(0, atmosphereColor);
  aura.addColorStop(0.45, 'rgba(14, 165, 233, 0.16)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();

  // Deep lit ocean sphere gradient
  const lightX = cx + sunX * R * 0.52;
  const lightY = cy + sunY * R * 0.52;
  const oceanGrad = ctx.createRadialGradient(lightX, lightY, R * 0.08, cx, cy, R * 1.15);
  oceanGrad.addColorStop(0, '#1e88c8');
  oceanGrad.addColorStop(0.42, '#0b4b8a');
  oceanGrad.addColorStop(0.78, '#072752');
  oceanGrad.addColorStop(1, '#031129');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  // Optional 15-deg meridian & latitude graticule
  if (showMeridians) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
    ctx.lineWidth = 1;
    for (let lon = -180; lon < 180; lon += 15) {
      ctx.beginPath();
      let started = false;
      for (let lat = -84; lat <= 84; lat += 8) {
        const p = projectSpherePoint(lat, lon, rotLonDeg, rotLatDeg, R);
        if (p.z > 0) {
          if (!started) {
            ctx.moveTo(cx + p.x, cy + p.y);
            started = true;
          } else {
            ctx.lineTo(cx + p.x, cy + p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }
  }

  // Project and render real geographic continents with biome fills
  for (const poly of CONTINENT_POLYGONS) {
    const projected: RotatedPoint[] = [];
    let visibleCount = 0;
    for (const [lon, lat] of poly.coords) {
      const p = projectSpherePoint(lat, lon, rotLonDeg, rotLatDeg, R);
      projected.push(p);
      if (p.z > -R * 0.06) visibleCount++;
    }
    if (visibleCount < 3) continue;

    ctx.beginPath();
    projected.forEach((p, idx) => {
      // Clamp slightly behind limb onto horizon edge for smooth spherical silhouette
      let px = p.x;
      let py = p.y;
      if (p.z < 0) {
        const len = Math.hypot(px, py) || 1;
        px = (px / len) * R;
        py = (py / len) * R;
      }
      if (idx === 0) ctx.moveTo(cx + px, cy + py);
      else ctx.lineTo(cx + px, cy + py);
    });
    ctx.closePath();

    const fill =
      poly.biome === 'polar'
        ? '#e8f3fc'
        : poly.biome === 'arid'
          ? '#c79c63'
          : poly.biome === 'tropical'
            ? biosphereBoost > 0.3
              ? '#1e8a4c'
              : '#1f7040'
            : poly.biome === 'mixed'
              ? biosphereBoost > 0.3
                ? '#3d8b4e'
                : '#4d824b'
              : '#3c7a49';
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 212, 232, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Drifting soft cloud wisps
  ctx.fillStyle = 'rgba(248, 250, 252, 0.2)';
  for (let i = 0; i < 16; i++) {
    const cLat = ((i * 29) % 130) - 65;
    const cLon = (((i * 47) % 360) - 180) + cloudOffsetDeg;
    const p = projectSpherePoint(cLat, cLon, rotLonDeg, rotLatDeg, R * 0.99);
    if (p.z <= 0) continue;
    const scale = Math.max(0.25, p.z / R);
    ctx.beginPath();
    ctx.ellipse(cx + p.x, cy + p.y, R * 0.17 * scale, R * 0.055 * scale, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Day/night spherical shadow shading & twilight terminator
  const nightX = cx - sunX * R * 0.72;
  const nightY = cy - sunY * R * 0.72;
  const shadowGrad = ctx.createRadialGradient(
    cx + sunX * R * 0.45,
    cy + sunY * R * 0.45,
    R * 0.15,
    nightX,
    nightY,
    R * 1.42
  );
  shadowGrad.addColorStop(0, 'rgba(255, 250, 235, 0.12)');
  shadowGrad.addColorStop(0.54, 'rgba(0, 0, 0, 0)');
  shadowGrad.addColorStop(0.68, showNightLights ? 'rgba(234, 88, 12, 0.22)' : 'rgba(6, 16, 36, 0.28)');
  shadowGrad.addColorStop(0.84, 'rgba(3, 10, 26, 0.76)');
  shadowGrad.addColorStop(1, 'rgba(2, 6, 18, 0.9)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  // Warm city lights on the night hemisphere
  if (showNightLights) {
    const cityCoords: Array<[number, number]> = [
      [-74, 41], [-87, 42], [-118, 34], [-46, -23], [0, 51], [10, 50],
      [31, 30], [28, -26], [77, 28], [116, 40], [121, 31], [139, 36], [151, -34],
    ];
    for (const [lon, lat] of cityCoords) {
      const p = projectSpherePoint(lat, lon, rotLonDeg, rotLatDeg, R);
      if (p.z <= 0) continue;
      const nx = p.x / R;
      const ny = p.y / R;
      const nz = p.z / R;
      const lit = nx * sunX + ny * sunY + nz * sunZ;
      if (lit < 0.08) {
        const glow = Math.min(1, (0.08 - lit) * 2.4);
        const g = ctx.createRadialGradient(cx + p.x, cy + p.y, 0.5, cx + p.x, cy + p.y, 9);
        g.addColorStop(0, `rgba(255, 224, 130, ${glow})`);
        g.addColorStop(1, 'rgba(255, 160, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + p.x, cy + p.y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Crisp Fresnel limb highlight
  const rimGrad = ctx.createRadialGradient(cx, cy, R * 0.76, cx, cy, R);
  rimGrad.addColorStop(0, 'rgba(0,0,0,0)');
  rimGrad.addColorStop(0.84, 'rgba(56, 189, 248, 0.14)');
  rimGrad.addColorStop(1, 'rgba(125, 211, 252, 0.52)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  ctx.restore();
}

export function PlanetLabCanvasFallback(props: PlanetLabCanvasFallbackProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Interactive drag-orbit state
  const orbitRef = useRef({
    lonOffset: 0,
    latOffset: 10,
    dragging: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
  });

  // Hit-testing registry updated every frame for direct canvas click selection
  const hitTargetsRef = useRef<
    Array<
      | { kind: 'layer'; id: EarthLayerSpec['id']; cx: number; cy: number; rInner: number; rOuter: number }
      | { kind: 'dest'; dest: EarthFeatureDestination; x: number; y: number; r: number }
    >
  >([]);

  useEffect(() => {
    orbitRef.current.lonOffset = 0;
    orbitRef.current.latOffset = 10;
  }, [props.resetCounter, props.activeTab, props.dayClimateView]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const thermal = detectThermalPerformanceProfile(false);
    let rafId = 0;
    let lastMs = performance.now();
    let lastDrawMs = 0;
    let elapsed = 0;
    let animAcc = 0;
    let oceanLon = -155;
    let oceanLat = 2;
    let isHidden = typeof document !== 'undefined' && document.hidden;

    let resizeRaf = 0;
    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = thermal.effectiveDpr;
      const w = Math.max(280, Math.round(parent.clientWidth));
      const h = Math.max(260, Math.round(parent.clientHeight));
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        resize();
      });
    };

    resize();
    const ro = new ResizeObserver(scheduleResize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.downX = e.clientX;
      orbitRef.current.downY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.lonOffset -= dx * 0.45;
      orbitRef.current.latOffset = Math.max(
        -70,
        Math.min(70, orbitRef.current.latOffset + dy * 0.35)
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      orbitRef.current.dragging = false;
      const dist = Math.hypot(
        e.clientX - orbitRef.current.downX,
        e.clientY - orbitRef.current.downY
      );
      if (dist > 6) return;

      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      for (const hit of hitTargetsRef.current) {
        if (hit.kind === 'dest') {
          if (Math.hypot(px - hit.x, py - hit.y) <= hit.r) {
            propsRef.current.onSelectDestination?.(hit.dest);
            return;
          }
        } else if (hit.kind === 'layer') {
          const d = Math.hypot(px - hit.cx, py - hit.cy);
          if (d >= hit.rInner && d <= hit.rOuter) {
            propsRef.current.onSelectLayer?.(hit.id);
            return;
          }
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);

    const onVisibilityChange = () => {
      isHidden = document.hidden;
      if (!isHidden) {
        lastMs = performance.now();
        lastDrawMs = 0;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const renderFrame = (nowMs: number) => {
      if (isHidden) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      if (
        thermal.minFrameIntervalMs > 0 &&
        lastDrawMs > 0 &&
        nowMs - lastDrawMs < thermal.minFrameIntervalMs
      ) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      lastDrawMs = nowMs;

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const p = propsRef.current;
      const speed = p.simSpeed ?? 1;

      if (p.isPlaying) {
        elapsed += dt * speed;
      }

      const dpr = thermal.effectiveDpr;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const cx = w * 0.5;
      const cy = h * 0.52;
      const baseR = Math.min(w, h) * 0.34;
      hitTargetsRef.current = [];

      drawStarfield(ctx, w, h, elapsed);

      // =======================================================================
      // 1. INSIDE EARTH — 3D Cutaway + Exploded Separation + Geomagnetic Field
      // =======================================================================
      if (p.activeTab === 'inside') {
        const exp = p.explodeFactor;

        // Geomagnetic dipole field loops
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 1.5;
        for (let i = 1; i <= 3; i++) {
          const rx = baseR * (1.18 + i * 0.2);
          const ry = baseR * (1.06 + i * 0.14);
          ctx.beginPath();
          ctx.ellipse(cx - baseR * 0.45 * i * 0.25, cy, rx * 0.52, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(cx + baseR * 0.45 * i * 0.25, cy, rx * 0.52, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Outer Earth globe (shifted slightly back-left when exploded)
        const crustX = cx - exp * baseR * 0.28;
        const crustY = cy + exp * baseR * 0.08;
        drawRealisticEarthGlobe(
          ctx,
          crustX,
          crustY,
          baseR,
          20 + orbitRef.current.lonOffset + elapsed * 6,
          12 + orbitRef.current.latOffset * 0.4,
          { cloudOffsetDeg: elapsed * 10 }
        );

        // Draw crisp 90-degree cutaway wedge revealing concentric layers
        const layers: Array<{
          id: EarthLayerSpec['id'];
          rFrac: number;
          innerFrac: number;
          colorA: string;
          colorB: string;
          shift: number;
          label: string;
        }> = [
          { id: 'crust', rFrac: 1.0, innerFrac: 0.92, colorA: '#38bdf8', colorB: '#0284c7', shift: -0.28, label: 'Crust' },
          { id: 'mantle', rFrac: 0.92, innerFrac: 0.58, colorA: '#f97316', colorB: '#9a3412', shift: -0.05, label: 'Mantle' },
          { id: 'outer-core', rFrac: 0.58, innerFrac: 0.3, colorA: '#fbbf24', colorB: '#d97706', shift: 0.16, label: 'Outer Core' },
          { id: 'inner-core', rFrac: 0.3, innerFrac: 0, colorA: '#fef9c3', colorB: '#facc15', shift: 0.38, label: 'Inner Core' },
        ];

        // Darken cutaway quadrant background cleanly
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(crustX, crustY);
        ctx.arc(crustX, crustY, baseR * 1.01, -Math.PI * 0.5, 0.05);
        ctx.closePath();
        ctx.fillStyle = '#09111f';
        ctx.fill();
        ctx.restore();

        for (const layer of layers) {
          const lx = cx + exp * baseR * layer.shift;
          const ly = cy - exp * baseR * layer.shift * 0.35;
          const rOut = baseR * layer.rFrac;
          const rIn = baseR * layer.innerFrac;
          const isSel = p.selectedLayerId === layer.id;

          ctx.save();
          const grad = ctx.createRadialGradient(lx, ly, rIn * 0.5, lx, ly, rOut);
          grad.addColorStop(0, layer.colorA);
          grad.addColorStop(1, layer.colorB);
          ctx.fillStyle = grad;

          ctx.beginPath();
          if (layer.id === 'inner-core') {
            ctx.arc(lx, ly, rOut, 0, Math.PI * 2);
          } else {
            ctx.moveTo(lx, ly);
            ctx.arc(lx, ly, rOut, -Math.PI * 0.5, 0.05);
            ctx.closePath();
          }
          ctx.fill();

          // Highlight active selected layer with crisp luminous edge
          if (isSel) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
          ctx.restore();

          hitTargetsRef.current.push({
            kind: 'layer',
            id: layer.id,
            cx: lx,
            cy: ly,
            rInner: rIn,
            rOuter: rOut,
          });
        }

        // Incandescent core glow
        const coreX = cx + exp * baseR * 0.38;
        const coreY = cy - exp * baseR * 0.38 * 0.35;
        const coreGlow = ctx.createRadialGradient(coreX, coreY, 2, coreX, coreY, baseR * 0.52);
        coreGlow.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
        coreGlow.addColorStop(0.5, 'rgba(250, 204, 21, 0.28)');
        coreGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(coreX, coreY, baseR * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }

      // =======================================================================
      // 2. DAY & SEASONS — Planet View OR Heliocentric Orbit View
      // =======================================================================
      else if (p.activeTab === 'day-climate') {
        if (p.isPlaying) {
          animAcc += dt;
          if (p.dayClimateView === 'planet' && animAcc >= 0.5) {
            animAcc = 0;
            p.onAnimateHour?.((p.simHour + 1) % 24);
          } else if (p.dayClimateView === 'orbit' && animAcc >= 0.95) {
            animAcc = 0;
            p.onAnimateMonth?.((p.simMonth + 1) % 12);
          }
        }

        if (p.dayClimateView === 'planet') {
          const sunDir = computeSunDirectionForHour(p.simHour, p.solarDeclinationDeg);
          const tiltRad = -EARTH_AXIAL_TILT_DEG * DEG2RAD;

          // Sun indicator orb orbiting around planet
          const sunOrbX = cx + sunDir.x * baseR * 1.48;
          const sunOrbY = cy - sunDir.y * baseR * 1.3;
          const sunHalo = ctx.createRadialGradient(sunOrbX, sunOrbY, 4, sunOrbX, sunOrbY, 42);
          sunHalo.addColorStop(0, 'rgba(254, 240, 138, 0.98)');
          sunHalo.addColorStop(0.45, 'rgba(245, 158, 11, 0.45)');
          sunHalo.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = sunHalo;
          ctx.beginPath();
          ctx.arc(sunOrbX, sunOrbY, 42, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(tiltRad);

          // Axial pole rod
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -baseR * 1.28);
          ctx.lineTo(0, baseR * 1.28);
          ctx.stroke();

          drawRealisticEarthGlobe(
            ctx,
            0,
            0,
            baseR,
            15 + orbitRef.current.lonOffset - elapsed * 10,
            orbitRef.current.latOffset * 0.35,
            {
              sunX: sunDir.x,
              sunY: -sunDir.y,
              sunZ: sunDir.z,
              showNightLights: true,
              cloudOffsetDeg: -elapsed * 14,
            }
          );

          // Equator & Explorer Latitude ring
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, baseR, baseR * 0.14, 0, 0, Math.PI * 2);
          ctx.stroke();

          const latRad = p.simLat * DEG2RAD;
          const latY = -Math.sin(latRad) * baseR;
          const latRx = Math.max(4, Math.cos(latRad) * baseR);
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(0, latY, latRx, Math.max(2, latRx * 0.15), 0, 0, Math.PI * 2);
          ctx.stroke();

          // Explorer beacon on latitude ring
          ctx.fillStyle = '#fff1f2';
          ctx.beginPath();
          ctx.arc(0, latY + Math.max(2, latRx * 0.15), 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Heliocentric Orbit View
          const rx = Math.min(w * 0.38, 220);
          const ry = Math.min(h * 0.24, 115);

          // Elliptical orbital ring
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();

          // 4 Solstice & Equinox markers
          [
            { m: 2, label: 'Mar Equinox', col: '#34d399' },
            { m: 5, label: 'Jun Solstice', col: '#fbbf24' },
            { m: 8, label: 'Sep Equinox', col: '#fb923c' },
            { m: 11, label: 'Dec Solstice', col: '#60a5fa' },
          ].forEach((n) => {
            const op = computeOrbitEarthPosition(n.m, rx, ry);
            ctx.fillStyle = n.col;
            ctx.beginPath();
            ctx.arc(cx + op.x, cy + op.z, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
            ctx.font = '600 10px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.fillText(n.label, cx + op.x, cy + op.z + (op.z >= 0 ? 18 : -10));
          });

          // Central glowing 3D Sun
          const sunR = Math.min(w, h) * 0.11;
          const sunAura = ctx.createRadialGradient(cx, cy, sunR * 0.3, cx, cy, sunR * 2.8);
          sunAura.addColorStop(0, '#fef9c3');
          sunAura.addColorStop(0.32, '#f59e0b');
          sunAura.addColorStop(0.62, 'rgba(234, 88, 12, 0.25)');
          sunAura.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sunAura;
          ctx.beginPath();
          ctx.arc(cx, cy, sunR * 2.8, 0, Math.PI * 2);
          ctx.fill();

          const sunCore = ctx.createRadialGradient(cx - sunR * 0.2, cy - sunR * 0.2, 2, cx, cy, sunR);
          sunCore.addColorStop(0, '#fffbeb');
          sunCore.addColorStop(0.55, '#fde047');
          sunCore.addColorStop(1, '#ea580c');
          ctx.fillStyle = sunCore;
          ctx.beginPath();
          ctx.arc(cx, cy, sunR, 0, Math.PI * 2);
          ctx.fill();

          // Orbiting Tilted Earth
          const earthPos = computeOrbitEarthPosition(p.simMonth, rx, ry);
          const ex = cx + earthPos.x;
          const ey = cy + earthPos.z;
          const eR = Math.max(22, sunR * 0.68);
          const toSunLen = Math.hypot(-earthPos.x, -earthPos.z) || 1;

          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(-EARTH_AXIAL_TILT_DEG * DEG2RAD);
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -eR * 1.45);
          ctx.lineTo(0, eR * 1.45);
          ctx.stroke();

          drawRealisticEarthGlobe(ctx, 0, 0, eR, -elapsed * 35, 10, {
            sunX: -earthPos.x / toSunLen,
            sunY: -earthPos.z / toSunLen * 0.5,
            sunZ: 0.65,
            showNightLights: true,
          });
          ctx.restore();
        }
      }

      // =======================================================================
      // 3. PLATE TECTONICS — Animated Isometric Geological Block Diorama
      // =======================================================================
      else if (p.activeTab === 'tectonics') {
        const mode = p.selectedTectonic;
        const cycle = (Math.sin(elapsed * 1.5) + 1) * 0.5;
        const blockW = Math.min(w * 0.34, 175);
        const blockH = Math.min(h * 0.19, 78);
        const baseY = cy + blockH * 0.35;

        // Glowing asthenosphere magma bed
        const magmaGrad = ctx.createLinearGradient(0, baseY + 12, 0, baseY + blockH * 1.15);
        magmaGrad.addColorStop(0, '#f97316');
        magmaGrad.addColorStop(0.55, '#c2410c');
        magmaGrad.addColorStop(1, '#5c1406');
        ctx.fillStyle = magmaGrad;
        ctx.fillRect(cx - blockW * 1.15, baseY + 18, blockW * 2.3, blockH * 0.9);

        let gap = 8;
        let shearY = 0;
        if (mode === 'divergent') gap = 22 + cycle * 34;
        else if (mode === 'collision') gap = Math.max(-14, 12 - cycle * 24);
        else if (mode === 'transform') {
          gap = 6;
          shearY = Math.sin(elapsed * 1.7) * 20;
        } else if (mode === 'subduction') {
          gap = -4;
        }

        const drawSlab = (
          x: number,
          y: number,
          width: number,
          height: number,
          hasWater: boolean
        ) => {
          // 3D top face
          ctx.fillStyle = hasWater ? '#0369a1' : '#3f7a49';
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 28, y - 22);
          ctx.lineTo(x + width + 28, y - 22);
          ctx.lineTo(x + width, y);
          ctx.closePath();
          ctx.fill();

          // Rock strata front face
          const rockGrad = ctx.createLinearGradient(0, y, 0, y + height);
          rockGrad.addColorStop(0, '#8f6c4a');
          rockGrad.addColorStop(0.45, '#5c534c');
          rockGrad.addColorStop(1, '#2b2f38');
          ctx.fillStyle = rockGrad;
          ctx.fillRect(x, y, width, height);
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.strokeRect(x, y, width, height);
        };

        // Diving oceanic slab in subduction mode
        if (mode === 'subduction') {
          ctx.save();
          ctx.translate(cx - 8, baseY - blockH * 0.45);
          ctx.rotate(0.55);
          ctx.fillStyle = '#334155';
          ctx.fillRect(0, 0, blockW * 0.95, 28);
          ctx.restore();
        }

        drawSlab(
          cx - blockW - gap * 0.5,
          baseY - blockH + (mode === 'subduction' ? 12 : 0) - shearY * 0.4,
          blockW,
          blockH,
          mode === 'divergent' || mode === 'subduction'
        );
        drawSlab(
          cx + gap * 0.5,
          baseY - blockH + shearY * 0.4,
          blockW,
          blockH,
          mode === 'divergent'
        );

        // Mode-specific dramatic geological landforms
        if (mode === 'divergent') {
          const riftGlow = ctx.createRadialGradient(cx, baseY + 12, 4, cx, baseY - 12, 58);
          riftGlow.addColorStop(0, '#fef08a');
          riftGlow.addColorStop(0.45, '#f97316');
          riftGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
          ctx.fillStyle = riftGlow;
          ctx.beginPath();
          ctx.arc(cx, baseY - 8, 58, 0, Math.PI * 2);
          ctx.fill();
        } else if (mode === 'subduction') {
          // Volcanic arc cones + rising magma droplets
          [0.35, 0.62].forEach((offset, i) => {
            const vx = cx + blockW * offset;
            const vy = baseY - blockH - 8;
            const vh = i === 0 ? 58 : 44;
            ctx.fillStyle = '#475569';
            ctx.beginPath();
            ctx.moveTo(vx - 32, vy);
            ctx.lineTo(vx, vy - vh);
            ctx.lineTo(vx + 32, vy);
            ctx.closePath();
            ctx.fill();
            // Glowing vent & ash plume
            ctx.fillStyle = '#fb923c';
            ctx.beginPath();
            ctx.arc(vx, vy - vh + 2, 5, 0, Math.PI * 2);
            ctx.fill();
            for (let k = 0; k < 5; k++) {
              const phase = (elapsed * 0.7 + k * 0.2 + i * 0.15) % 1;
              ctx.fillStyle = `rgba(251, 146, 60, ${1 - phase})`;
              ctx.beginPath();
              ctx.arc(vx + phase * 22, vy - vh - phase * 48, 4 + phase * 6, 0, Math.PI * 2);
              ctx.fill();
            }
          });
        } else if (mode === 'collision') {
          const uplift = 0.75 + cycle * 0.35;
          [
            { dx: -36, h: 66 * uplift },
            { dx: 0, h: 98 * uplift },
            { dx: 34, h: 72 * uplift },
          ].forEach((m) => {
            const my = baseY - blockH - 6;
            ctx.fillStyle = '#475569';
            ctx.beginPath();
            ctx.moveTo(cx + m.dx - 38, my);
            ctx.lineTo(cx + m.dx, my - m.h);
            ctx.lineTo(cx + m.dx + 38, my);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#f1f5f9';
            ctx.beginPath();
            ctx.moveTo(cx + m.dx - 14, my - m.h * 0.62);
            ctx.lineTo(cx + m.dx, my - m.h);
            ctx.lineTo(cx + m.dx + 14, my - m.h * 0.62);
            ctx.closePath();
            ctx.fill();
          });
        } else if (mode === 'transform') {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx, baseY - blockH - 22);
          ctx.lineTo(cx, baseY + 14);
          ctx.stroke();
          const pulse = (elapsed * 0.85) % 1;
          ctx.strokeStyle = `rgba(251, 191, 36, ${1 - pulse})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(cx, baseY - blockH - 6, 16 + pulse * 95, 8 + pulse * 34, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // =======================================================================
      // 4. SKY & WATER — Vertical Atmospheric Column + Hydrologic Cycle
      // =======================================================================
      else if (p.activeTab === 'atmosphere') {
        const topY = 48;
        const botY = h - 54;
        const colH = botY - topY;

        // Sky gradient from deep space to sunlit troposphere
        const skyGrad = ctx.createLinearGradient(0, topY, 0, botY);
        skyGrad.addColorStop(0.0, 'rgba(15, 23, 42, 0.35)');
        skyGrad.addColorStop(0.28, 'rgba(30, 41, 82, 0.5)');
        skyGrad.addColorStop(0.55, 'rgba(37, 99, 235, 0.34)');
        skyGrad.addColorStop(0.82, 'rgba(56, 189, 248, 0.36)');
        skyGrad.addColorStop(1.0, 'rgba(125, 211, 252, 0.45)');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(w * 0.08, topY, w * 0.84, colH);

        // Strata lines + labels
        const bands = [
          { km: 12, name: 'Troposphere (0–12 km)', col: '#38bdf8' },
          { km: 30, name: 'Ozone Shield (~25 km)', col: '#fbbf24' },
          { km: 50, name: 'Stratopause (50 km)', col: '#818cf8' },
          { km: 85, name: 'Mesopause (85 km)', col: '#c084fc' },
          { km: 100, name: 'Kármán Line (100 km)', col: '#34d399' },
          { km: 500, name: 'Exobase (500 km)', col: '#94a3b8' },
        ];
        bands.forEach((b) => {
          const y = botY - altitudeKmToNormalizedHeight(b.km) * colH;
          ctx.strokeStyle = b.col;
          ctx.globalAlpha = 0.4;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(w * 0.08, y);
          ctx.lineTo(w * 0.92, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = b.col;
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(b.name, w * 0.1, y - 5);
        });
        ctx.globalAlpha = 1;

        // Aurora shimmer in Thermosphere
        const auroraY = botY - altitudeKmToNormalizedHeight(220) * colH;
        const auroraGrad = ctx.createLinearGradient(w * 0.2, auroraY - 22, w * 0.8, auroraY + 22);
        auroraGrad.addColorStop(0, 'rgba(52, 211, 153, 0)');
        auroraGrad.addColorStop(0.4, 'rgba(52, 211, 153, 0.35)');
        auroraGrad.addColorStop(0.65, 'rgba(168, 85, 247, 0.32)');
        auroraGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = auroraGrad;
        ctx.beginPath();
        for (let x = w * 0.15; x <= w * 0.85; x += 12) {
          const wy = auroraY + Math.sin(x * 0.03 + elapsed * 2) * 9;
          if (x === w * 0.15) ctx.moveTo(x, wy - 14);
          else ctx.lineTo(x, wy - 14);
        }
        ctx.lineTo(w * 0.85, auroraY + 18);
        ctx.lineTo(w * 0.15, auroraY + 18);
        ctx.closePath();
        ctx.fill();

        // Coastal ocean & mountain base
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(w * 0.08, botY - 14, w * 0.44, 18);
        ctx.fillStyle = '#3f7a49';
        ctx.beginPath();
        ctx.moveTo(w * 0.48, botY + 4);
        ctx.lineTo(w * 0.72, botY - 56);
        ctx.lineTo(w * 0.92, botY + 4);
        ctx.closePath();
        ctx.fill();

        // Hydrologic water-cycle animated droplets
        const stageColor =
          p.activeWaterStage === 'evaporation'
            ? '#fde047'
            : p.activeWaterStage === 'condensation'
              ? '#f8fafc'
              : p.activeWaterStage === 'precipitation'
                ? '#38bdf8'
                : '#2dd4bf';
        ctx.fillStyle = stageColor;
        for (let i = 0; i < 20; i++) {
          const phase = (elapsed * 0.45 + i / 20) % 1;
          let px = w * 0.25;
          let py = botY - 12;
          if (p.activeWaterStage === 'evaporation') {
            px = w * (0.16 + (i % 6) * 0.05);
            py = botY - 14 - phase * 58;
          } else if (p.activeWaterStage === 'condensation') {
            px = w * (0.22 + phase * 0.46);
            py = botY - 68 + Math.sin(phase * Math.PI * 2 + i) * 7;
          } else if (p.activeWaterStage === 'precipitation') {
            px = w * (0.58 + (i % 5) * 0.05) - phase * 10;
            py = botY - 68 + phase * 54;
          } else {
            px = w * (0.76 - phase * 0.34);
            py = botY - 36 + phase * 24;
          }
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Glowing Altitude Probe tracking simAltitudeKm
        const probeY = botY - altitudeKmToNormalizedHeight(p.simAltitudeKm) * colH;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.08, probeY);
        ctx.lineTo(w * 0.92, probeY);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, probeY, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // =======================================================================
      // 5. OCEANS & LAND — Interactive 3D-Projected Beacon Globe
      // =======================================================================
      else if (p.activeTab === 'oceans') {
        const focused = ALL_DESTINATIONS.find((d) => d.id === p.focusedDestinationId);
        if (focused && !orbitRef.current.dragging) {
          oceanLon += (focused.lonLat[0] - oceanLon) * Math.min(1, dt * 4.5);
          oceanLat += (focused.lonLat[1] - oceanLat) * Math.min(1, dt * 4.5);
        }
        const rotLon = oceanLon + orbitRef.current.lonOffset;
        const rotLat = Math.max(-75, Math.min(75, oceanLat + (orbitRef.current.latOffset - 10)));

        drawRealisticEarthGlobe(ctx, cx, cy, baseR, rotLon, rotLat, {
          cloudOffsetDeg: elapsed * 7,
          atmosphereColor: 'rgba(14, 165, 233, 0.62)',
        });

        // 12 interactive ocean & continent beacons
        for (const dest of ALL_DESTINATIONS) {
          const pt = projectSpherePoint(dest.lonLat[1], dest.lonLat[0], rotLon, rotLat, baseR);
          if (pt.z <= 0) continue;
          const bx = cx + pt.x;
          const by = cy + pt.y;
          const isFocused = dest.id === p.focusedDestinationId;
          const col = dest.kind === 'ocean' ? '#38bdf8' : '#34d399';

          if (isFocused) {
            const pulse = 10 + Math.sin(elapsed * 4) * 3.5;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(bx, by, pulse, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(bx, by, isFocused ? 6 : 4.2, 0, Math.PI * 2);
          ctx.fill();

          hitTargetsRef.current.push({
            kind: 'dest',
            dest,
            x: bx,
            y: by,
            r: 14,
          });
        }
      }

      // =======================================================================
      // 6. DISTANCE & TIME — 3D Great-Circle Flight Arc & Solar Meridian
      // =======================================================================
      else if (p.activeTab === 'distance-time') {
        const midLon = (p.fromPoint.lon + p.toPoint.lon) * 0.5 + orbitRef.current.lonOffset;
        const midLat = Math.max(
          -65,
          Math.min(65, (p.fromPoint.lat + p.toPoint.lat) * 0.5 + (orbitRef.current.latOffset - 10))
        );

        drawRealisticEarthGlobe(ctx, cx, cy, baseR, midLon, midLat, {
          showMeridians: true,
          showNightLights: true,
          cloudOffsetDeg: elapsed * 6,
        });

        // Illuminated golden Solar Meridian for simLon
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let startedMeridian = false;
        for (let lat = -86; lat <= 86; lat += 6) {
          const mp = projectSpherePoint(lat, p.simLon, midLon, midLat, baseR * 1.01);
          if (mp.z > 0) {
            if (!startedMeridian) {
              ctx.moveTo(cx + mp.x, cy + mp.y);
              startedMeridian = true;
            } else {
              ctx.lineTo(cx + mp.x, cy + mp.y);
            }
          } else {
            startedMeridian = false;
          }
        }
        ctx.stroke();

        // Great-Circle elevated flight arc + animated plane
        const arc3d = buildGreatCircleArcPoints(
          p.fromPoint.lat,
          p.fromPoint.lon,
          p.toPoint.lat,
          p.toPoint.lon,
          1,
          0.32,
          48
        );
        const projectedArc: Array<{ x: number; y: number; z: number }> = arc3d.map((pt) => {
          // Convert back to spherical for matching camera rotation
          const r = Math.hypot(pt.x, pt.y, pt.z) || 1;
          const lat = Math.asin(Math.max(-1, Math.min(1, pt.y / r))) / DEG2RAD;
          const lon = Math.atan2(pt.z, -pt.x) / DEG2RAD - 180;
          const sp = projectSpherePoint(lat, lon, midLon, midLat, baseR * r);
          return { x: cx + sp.x, y: cy + sp.y, z: sp.z };
        });

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        let startedArc = false;
        projectedArc.forEach((ap) => {
          if (ap.z > -baseR * 0.15) {
            if (!startedArc) {
              ctx.moveTo(ap.x, ap.y);
              startedArc = true;
            } else {
              ctx.lineTo(ap.x, ap.y);
            }
          } else {
            startedArc = false;
          }
        });
        ctx.stroke();

        // Origin & Destination pins
        const pStart = projectedArc[0];
        const pEnd = projectedArc[projectedArc.length - 1];
        if (pStart.z > 0) {
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(pStart.x, pStart.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (pEnd.z > 0) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(pEnd.x, pEnd.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Animated jet marker gliding along Great-Circle arc
        const idx = Math.floor(((elapsed * 0.25) % 1) * (projectedArc.length - 1));
        const jet = projectedArc[idx];
        if (jet && jet.z > -baseR * 0.1) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(jet.x, jet.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // =======================================================================
      // 7. PROTECT EARTH — Living Biosphere Earth + Pledge Stewardship Rings
      // =======================================================================
      else {
        const ratio = p.totalPledges > 0 ? p.pledgesCount / p.totalPledges : 0;
        drawRealisticEarthGlobe(
          ctx,
          cx,
          cy,
          baseR * 0.94,
          15 + orbitRef.current.lonOffset - elapsed * 14,
          10 + orbitRef.current.latOffset * 0.4,
          {
            atmosphereColor: `rgba(52, 211, 153, ${0.4 + ratio * 0.45})`,
            biosphereBoost: ratio,
            cloudOffsetDeg: -elapsed * 18,
          }
        );

        for (let i = 0; i < 6; i++) {
          const unlocked = i < p.pledgesCount;
          const rx = baseR * (1.12 + i * 0.08);
          const ry = rx * 0.34;
          const tilt = (i - 2.5) * 0.28;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(tilt);
          ctx.strokeStyle = unlocked
            ? i % 2 === 0
              ? 'rgba(52, 211, 153, 0.72)'
              : 'rgba(56, 189, 248, 0.72)'
            : 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = unlocked ? 1.8 : 1;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();

          if (unlocked) {
            const ang = elapsed * (0.65 + i * 0.15) + i;
            ctx.fillStyle = i % 2 === 0 ? '#6ee7b7' : '#7dd3fc';
            ctx.beginPath();
            ctx.arc(Math.cos(ang) * rx, Math.sin(ang) * ry, 4.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="planet-lab-2d-3d-canvas"
      className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
    />
  );
}
