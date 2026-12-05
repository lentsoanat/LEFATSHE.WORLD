import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  geoCentroid,
  geoDistance,
  geoGraticule10,
  geoNaturalEarth1,
  geoOrthographic,
  geoPath,
} from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import {
  AFRICA_STROKE,
  CHOROPLETH_METRICS,
  MUTED_WORLD_FILL,
  MUTED_WORLD_STROKE,
  SMALL_AFRICAN_NATION_PINS,
} from '../data/africaConstants';
import {
  CONTINENT_BY_ID,
  getRegionLabel,
  isContinentId,
} from '../data/continents';
import type {
  AfricaSubregion,
  AtlasCameraState,
  ChoroplethMetricKey,
  CountryMetadata,
  CountryOverviewMetrics,
  MapParticleLayers,
  OceanTurmoilEvent,
  ProjectionMode,
  RegionFocus,
  ViewVisibilityConfig,
  VisualTheme,
  WeatherDisruptionEvent,
} from '../types/atlas';
import type { WorldFeatureProperties } from '../services/dataService';
import {
  computeRegionRank,
  formatMetricValue,
  getChoroplethColor,
  getOverviewMetricPoint,
  matchesRegionFocus,
  normalizeNumericId,
  type ChoroplethScale,
} from '../utils/atlasMath';
import { getActiveCorridors } from '../utils/corridorAnalytics';
import { interpolateGreatCircleWaypoints } from '../utils/intelligenceUtils';
import {
  WEATHER_CATEGORY_META,
  formatDisruptionAge,
  haversineKm,
} from '../utils/weatherDisruptions';
import { animate, stagger } from 'animejs';
import { AnimatePresence, motion } from 'motion/react';
import { captureAtlasViewportScreenshot } from '../utils/viewportCapture';
import { tooltipPopVariants, popoverZoomVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';
import { LivingOceanCanvas } from './LivingOceanCanvas';
import { ParticleFlowsCanvas } from './ParticleFlowsCanvas';
import { PhotorealEarthCanvas } from './PhotorealEarthCanvas';
import { ThreeEarthCanvas } from './ThreeEarthCanvas';

export interface AtlasMapHandle {
  getCameraState: () => AtlasCameraState;
  applyCameraState: (camera: AtlasCameraState, label?: string) => void;
  captureViewportScreenshot: () => Promise<string | null>;
}

interface AtlasMapProps {
  features: FeatureCollection<Geometry, WorldFeatureProperties> | null;
  countriesByCcn3: Record<string, CountryMetadata>;
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  regionFocus: RegionFocus;
  subregion: AfricaSubregion;
  projectionMode: ProjectionMode;
  visualTheme: VisualTheme;
  photorealOverlayOpacity: number;
  globeAutoSpin: boolean;
  particleLayers: MapParticleLayers;
  showOceanWaves: boolean;
  showWeatherDisruptions: boolean;
  weatherDisruptions: WeatherDisruptionEvent[];
  oceanTurmoil: OceanTurmoilEvent[];
  viewVisibility: ViewVisibilityConfig;
  selectedDisruptionId?: string | null;
  focusCoords?: { lon: number; lat: number; seq: number; label?: string } | null;
  selectedCorridorId?: string | null;
  activeMetric: ChoroplethMetricKey;
  choroplethScale: ChoroplethScale;
  selectedIso3: string | null;
  compareIso3s: string[];
  zoomCommand: { seq: number; type: 'in' | 'out' | 'reset' };
  onStopAutoSpin?: () => void;
  onSelectCorridor?: (corridorId: string | null) => void;
  onSelectDisruption?: (event: WeatherDisruptionEvent) => void;
  onSelectCountry: (country: CountryMetadata) => void;
}

interface HoverState {
  country: CountryMetadata;
  x: number;
  y: number;
}

interface DisruptionHoverState {
  event: WeatherDisruptionEvent;
  x: number;
  y: number;
}

interface ActiveFlightArc {
  from: [number, number];
  to: [number, number];
  label: string;
  distanceKm: number;
  progress: number;
}

const DEFAULT_AFRICA_CENTER: [number, number] = [19, 1.5];
const DEFAULT_GLOBAL_CENTER: [number, number] = [12, 12];

// Deterministic orbital starfield coordinates for Photorealism mode
const ORBITAL_STARS: Array<{ cx: number; cy: number; r: number; o: number }> = [
  { cx: 6, cy: 11, r: 0.9, o: 0.55 },
  { cx: 14, cy: 26, r: 0.7, o: 0.4 },
  { cx: 21, cy: 8, r: 1.1, o: 0.65 },
  { cx: 33, cy: 17, r: 0.8, o: 0.45 },
  { cx: 45, cy: 6, r: 0.9, o: 0.5 },
  { cx: 58, cy: 14, r: 0.7, o: 0.35 },
  { cx: 69, cy: 9, r: 1.0, o: 0.6 },
  { cx: 81, cy: 19, r: 0.8, o: 0.5 },
  { cx: 92, cy: 12, r: 1.1, o: 0.65 },
  { cx: 9, cy: 52, r: 0.8, o: 0.42 },
  { cx: 18, cy: 76, r: 1.0, o: 0.55 },
  { cx: 29, cy: 88, r: 0.7, o: 0.4 },
  { cx: 42, cy: 84, r: 0.9, o: 0.5 },
  { cx: 64, cy: 89, r: 0.8, o: 0.45 },
  { cx: 77, cy: 78, r: 1.1, o: 0.6 },
  { cx: 88, cy: 64, r: 0.7, o: 0.4 },
  { cx: 95, cy: 82, r: 0.9, o: 0.5 },
  { cx: 4, cy: 86, r: 0.8, o: 0.45 },
  { cx: 87, cy: 36, r: 0.8, o: 0.48 },
  { cx: 12, cy: 38, r: 0.9, o: 0.5 },
];

export const AtlasMap = forwardRef<AtlasMapHandle, AtlasMapProps>(function AtlasMap(
  {
    features,
    countriesByCcn3,
    countriesByIso3,
    overviewByIso3,
    regionFocus,
    subregion,
    projectionMode,
    visualTheme,
    photorealOverlayOpacity,
    globeAutoSpin,
    particleLayers,
    showOceanWaves,
    showWeatherDisruptions,
    weatherDisruptions,
    oceanTurmoil,
    viewVisibility,
    selectedDisruptionId = null,
    focusCoords = null,
    selectedCorridorId = null,
    activeMetric,
    choroplethScale,
    selectedIso3,
    compareIso3s,
    zoomCommand,
    onStopAutoSpin,
    onSelectCorridor,
    onSelectDisruption,
    onSelectCountry,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const threeCaptureRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const [size, setSize] = useState({ width: 1440, height: 860 });

  // 2D camera state (pan in px relative to default centered projection + zoom multiplier)
  const [zoom2d, setZoom2d] = useState(1);
  const [pan2d, setPan2d] = useState({ x: 0, y: 0 });

  // 3D orthographic rotation [lambda, phi, gamma] and zoom multiplier
  const [rotation3d, setRotation3d] = useState<[number, number, number]>([-19, -2, 0]);
  const [zoom3d, setZoom3d] = useState(1);
  const [webglFallback, setWebglFallback] = useState(false);

  const [hovered, setHovered] = useState<HoverState | null>(null);
  const [hoveredDisruption, setHoveredDisruption] = useState<DisruptionHoverState | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isFlying, setIsFlying] = useState(false);
  const [flightArc, setFlightArc] = useState<ActiveFlightArc | null>(null);

  const zoom2dRef = useRef<number>(zoom2d);
  zoom2dRef.current = zoom2d;
  const pan2dRef = useRef<{ x: number; y: number }>(pan2d);
  pan2dRef.current = pan2d;
  const rotation3dRef = useRef<[number, number, number]>(rotation3d);
  rotation3dRef.current = rotation3d;
  const zoom3dRef = useRef<number>(zoom3d);
  zoom3dRef.current = zoom3d;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const projectionModeRef = useRef(projectionMode);
  projectionModeRef.current = projectionMode;
  const regionFocusRef = useRef(regionFocus);
  regionFocusRef.current = regionFocus;
  const subregionRef = useRef(subregion);
  subregionRef.current = subregion;
  const globeAutoSpinRef = useRef(globeAutoSpin);
  globeAutoSpinRef.current = globeAutoSpin;
  const visualThemeRef = useRef(visualTheme);
  visualThemeRef.current = visualTheme;

  const pendingBookmarkCameraRef = useRef<{ camera: AtlasCameraState; label?: string } | null>(null);
  const suppressAutoCameraUntilRef = useRef<number>(0);

  const lastFocalCoordsRef = useRef<[number, number]>(DEFAULT_AFRICA_CENTER);
  const flyAnimRef = useRef<{ pause: () => void } | null>(null);
  const fly2dRafRef = useRef<number | null>(null);
  const flightFadeTimerRef = useRef<number | null>(null);
  const rippleGroupRef = useRef<SVGGElement>(null);
  const selectedContourRef = useRef<SVGPathElement>(null);

  // Unified rAF damped camera & momentum physics engine (zero desync between SVG + Canvas + WebGL)
  const cameraPhysicsRef = useRef({
    rafId: null as number | null,
    lastTime: 0,
    targetZoom2d: 1,
    targetPanX: 0,
    targetPanY: 0,
    velPanX: 0,
    velPanY: 0,
    targetLambda: -19,
    targetPhi: -2,
    targetGamma: 0,
    targetZoom3d: 1,
    velLambda: 0,
    velPhi: 0,
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    startPanX: number;
    startPanY: number;
    startRot: [number, number, number];
  }>({
    active: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    startPanX: 0,
    startPanY: 0,
    startRot: [-19, -2, 0],
  });

  const stopCameraPhysics = useCallback(() => {
    const p = cameraPhysicsRef.current;
    if (p.rafId !== null) {
      cancelAnimationFrame(p.rafId);
      p.rafId = null;
    }
    p.velPanX = 0;
    p.velPanY = 0;
    p.velLambda = 0;
    p.velPhi = 0;
  }, []);

  const syncPhysicsTargetsToCurrent = useCallback(
    (overrides?: {
      zoom2d?: number;
      panX?: number;
      panY?: number;
      rot?: [number, number, number];
      zoom3d?: number;
    }) => {
      const p = cameraPhysicsRef.current;
      p.targetZoom2d = overrides?.zoom2d ?? zoom2dRef.current;
      p.targetPanX = overrides?.panX ?? pan2dRef.current.x;
      p.targetPanY = overrides?.panY ?? pan2dRef.current.y;
      const rot = overrides?.rot ?? rotation3dRef.current;
      p.targetLambda = rot[0];
      p.targetPhi = rot[1];
      p.targetGamma = rot[2];
      p.targetZoom3d = overrides?.zoom3d ?? zoom3dRef.current;
      p.velPanX = 0;
      p.velPanY = 0;
      p.velLambda = 0;
      p.velPhi = 0;
    },
    []
  );

  const ensureCameraPhysicsRunning = useCallback(() => {
    const p = cameraPhysicsRef.current;
    if (p.rafId !== null) return;
    p.lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - p.lastTime) / 1000));
      p.lastTime = now;
      const dragging = dragRef.current.active;
      const mode = projectionModeRef.current;
      let needsMore = dragging;

      if (mode === '2d') {
        // Apply silky momentum glide after drag release
        if (!dragging && (Math.abs(p.velPanX) > 4 || Math.abs(p.velPanY) > 4)) {
          p.targetPanX += p.velPanX * dt;
          p.targetPanY += p.velPanY * dt;
          const decay = Math.exp(-7.5 * dt);
          p.velPanX *= decay;
          p.velPanY *= decay;
          if (Math.abs(p.velPanX) < 4) p.velPanX = 0;
          if (Math.abs(p.velPanY) < 4) p.velPanY = 0;
          needsMore = true;
        }

        const followRate = dragging ? 30 : 15;
        const alpha = 1 - Math.exp(-followRate * dt);
        const curZ = zoom2dRef.current;
        const curX = pan2dRef.current.x;
        const curY = pan2dRef.current.y;

        const dz = p.targetZoom2d - curZ;
        const dx = p.targetPanX - curX;
        const dy = p.targetPanY - curY;

        if (Math.abs(dz) > 0.0005 || Math.abs(dx) > 0.15 || Math.abs(dy) > 0.15) {
          const nextZ = Math.abs(dz) < 0.0008 ? p.targetZoom2d : curZ + dz * alpha;
          const nextX = Math.abs(dx) < 0.2 ? p.targetPanX : curX + dx * alpha;
          const nextY = Math.abs(dy) < 0.2 ? p.targetPanY : curY + dy * alpha;
          zoom2dRef.current = nextZ;
          pan2dRef.current = { x: nextX, y: nextY };
          setZoom2d(nextZ);
          setPan2d({ x: nextX, y: nextY });
          needsMore = true;
        }
      } else {
        // Apply smooth Apple-Earth orbital momentum after drag release
        if (!dragging && (Math.abs(p.velLambda) > 0.4 || Math.abs(p.velPhi) > 0.4)) {
          p.targetLambda += p.velLambda * dt;
          p.targetPhi = Math.max(-72, Math.min(72, p.targetPhi + p.velPhi * dt));
          const decay = Math.exp(-5.4 * dt);
          p.velLambda *= decay;
          p.velPhi *= decay;
          if (Math.abs(p.velLambda) < 0.4) p.velLambda = 0;
          if (Math.abs(p.velPhi) < 0.4) p.velPhi = 0;
          needsMore = true;
        }

        const followRate = dragging ? 28 : 14;
        const alpha = 1 - Math.exp(-followRate * dt);
        const curRot = rotation3dRef.current;
        const curZ = zoom3dRef.current;

        const dLam = p.targetLambda - curRot[0];
        const dPhi = p.targetPhi - curRot[1];
        const dGam = p.targetGamma - curRot[2];
        const dz = p.targetZoom3d - curZ;

        if (
          Math.abs(dLam) > 0.01 ||
          Math.abs(dPhi) > 0.01 ||
          Math.abs(dGam) > 0.01 ||
          Math.abs(dz) > 0.0006
        ) {
          const nextLam = Math.abs(dLam) < 0.015 ? p.targetLambda : curRot[0] + dLam * alpha;
          const nextPhi = Math.abs(dPhi) < 0.015 ? p.targetPhi : curRot[1] + dPhi * alpha;
          const nextGam = Math.abs(dGam) < 0.015 ? p.targetGamma : curRot[2] + dGam * alpha;
          const nextZ = Math.abs(dz) < 0.0008 ? p.targetZoom3d : curZ + dz * alpha;
          const nextRot: [number, number, number] = [nextLam, nextPhi, nextGam];
          rotation3dRef.current = nextRot;
          zoom3dRef.current = nextZ;
          setRotation3d(nextRot);
          setZoom3d(nextZ);
          needsMore = true;
        }
      }

      if (needsMore) {
        p.rafId = requestAnimationFrame(step);
      } else {
        p.rafId = null;
      }
    };

    p.rafId = requestAnimationFrame(step);
  }, []);

  const isLight = visualTheme === 'light';
  const isPhotoreal = visualTheme === 'photoreal';

  // Measure container cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Gentle orbital auto-spin in 3D Globe mode
  useEffect(() => {
    if (projectionMode !== '3d' || !globeAutoSpin || isDragging || selectedIso3) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;
      setRotation3d(([lambda, phi, gamma]) => [lambda + dt * 0.0085, phi, gamma]);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [projectionMode, globeAutoSpin, isDragging, selectedIso3]);

  // Return to centered framing smoothly when closing a focused country
  useEffect(() => {
    if (!selectedIso3 && projectionMode === '2d') {
      if (
        pendingBookmarkCameraRef.current ||
        performance.now() < suppressAutoCameraUntilRef.current
      ) {
        return;
      }
      const p = cameraPhysicsRef.current;
      p.targetZoom2d = 1;
      p.targetPanX = 0;
      p.targetPanY = 0;
      p.velPanX = 0;
      p.velPanY = 0;
      ensureCameraPhysicsRunning();
    }
  }, [selectedIso3, projectionMode, size.width, ensureCameraPhysicsRunning]);

  const cancelFlyAnimation = useCallback(() => {
    stopCameraPhysics();
    if (flyAnimRef.current) {
      flyAnimRef.current.pause();
      flyAnimRef.current = null;
    }
    if (fly2dRafRef.current !== null) {
      cancelAnimationFrame(fly2dRafRef.current);
      fly2dRafRef.current = null;
    }
    if (flightFadeTimerRef.current !== null) {
      window.clearTimeout(flightFadeTimerRef.current);
      flightFadeTimerRef.current = null;
    }
    setIsFlying(false);
  }, [stopCameraPhysics]);

  // Cinematic Parabolic 2D Flight / Teleport camera transition with altitude swoop & great-circle trail
  const animateMap2dTo = useCallback(
    (
      targetZoom: number,
      targetPanX: number,
      targetPanY: number,
      destCoords?: [number, number] | null,
      destLabel?: string | null
    ) => {
      cancelFlyAnimation();
      const startZoom = zoom2dRef.current;
      const startPanX = pan2dRef.current.x;
      const startPanY = pan2dRef.current.y;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const panDist = Math.hypot(targetPanX - startPanX, targetPanY - startPanY);
      const zoomDist = Math.abs(targetZoom - startZoom);

      if (prefersReduced || (panDist < 4 && zoomDist < 0.03)) {
        setZoom2d(targetZoom);
        setPan2d({ x: targetPanX, y: targetPanY });
        if (destCoords) lastFocalCoordsRef.current = destCoords;
        return;
      }

      const originCoords = lastFocalCoordsRef.current;
      const geoKm = destCoords ? haversineKm(originCoords, destCoords) : 0;
      const showArc = Boolean(destCoords && geoKm > 180);

      // Parabolic altitude dip: pull out smoothly during long hops so the map glides like aerial flight
      const dipStrength = Math.min(0.42, (panDist / Math.max(420, size.width)) * 0.48);
      const duration = Math.round(Math.min(920, Math.max(540, 500 + panDist * 0.45)));
      const startTime = performance.now();
      setIsFlying(true);

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        // Smooth quintic ease-in-out for weightless teleport glide
        const t =
          rawT < 0.5
            ? 4 * rawT * rawT * rawT
            : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

        const baseZoom = startZoom + (targetZoom - startZoom) * t;
        const altitudeFactor = 1 - Math.sin(rawT * Math.PI) * dipStrength;
        const curZoom = Math.max(0.65, baseZoom * altitudeFactor);
        const curPanX = startPanX + (targetPanX - startPanX) * t;
        const curPanY = startPanY + (targetPanY - startPanY) * t;

        setZoom2d(curZoom);
        setPan2d({ x: curPanX, y: curPanY });

        if (showArc && destCoords) {
          setFlightArc({
            from: originCoords,
            to: destCoords,
            label: destLabel || 'Destination',
            distanceKm: Math.round(geoKm),
            progress: rawT,
          });
        }

        if (rawT < 1) {
          fly2dRafRef.current = requestAnimationFrame(step);
        } else {
          fly2dRafRef.current = null;
          zoom2dRef.current = targetZoom;
          pan2dRef.current = { x: targetPanX, y: targetPanY };
          syncPhysicsTargetsToCurrent({ zoom2d: targetZoom, panX: targetPanX, panY: targetPanY });
          setZoom2d(targetZoom);
          setPan2d({ x: targetPanX, y: targetPanY });
          setIsFlying(false);
          if (destCoords) lastFocalCoordsRef.current = destCoords;
          if (showArc) {
            flightFadeTimerRef.current = window.setTimeout(() => {
              setFlightArc(null);
            }, 520);
          }
        }
      };

      fly2dRafRef.current = requestAnimationFrame(step);
    },
    [cancelFlyAnimation, size.width, syncPhysicsTargetsToCurrent]
  );

  // Anime.js smooth 3D globe orbital flight with mid-arc altitude swoop & great-circle trail
  const animateGlobeTo = useCallback(
    (
      targetLambda: number,
      targetPhi: number,
      targetZoom: number,
      duration = 720,
      destLabel?: string | null
    ) => {
      cancelFlyAnimation();
      const startLambda = rotation3dRef.current[0];
      const startPhi = rotation3dRef.current[1];
      const startZoom = zoom3dRef.current;

      // Shortest longitudinal arc across the antimeridian
      let deltaLambda = ((targetLambda - startLambda + 540) % 360) - 180;
      if (Math.abs(deltaLambda) < 0.01) deltaLambda = 0;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const angularDist = Math.hypot(deltaLambda, targetPhi - startPhi);
      const alreadyAtTarget =
        angularDist < 0.5 && Math.abs(targetZoom - startZoom) < 0.02;

      const originCoords: [number, number] = [-startLambda, -startPhi];
      const destCoords: [number, number] = [-targetLambda, -targetPhi];

      if (prefersReduced || alreadyAtTarget) {
        setRotation3d([targetLambda, targetPhi, 0]);
        setZoom3d(targetZoom);
        lastFocalCoordsRef.current = destCoords;
        return;
      }

      const geoKm = haversineKm(originCoords, destCoords);
      const showArc = geoKm > 240;
      const orbitalDip = Math.min(0.24, angularDist * 0.0022);
      const cam = { progress: 0 };
      setIsFlying(true);

      const anim = animate(cam, {
        progress: 1,
        duration: Math.max(duration, Math.min(1050, 540 + angularDist * 3.0)),
        ease: 'inOutCubic',
        onUpdate: () => {
          const p = cam.progress;
          const curLambda = startLambda + deltaLambda * p;
          const curPhi = startPhi + (targetPhi - startPhi) * p;
          const baseZoom = startZoom + (targetZoom - startZoom) * p;
          const swoopZoom = Math.max(0.7, baseZoom * (1 - Math.sin(p * Math.PI) * orbitalDip));
          const nextRot: [number, number, number] = [curLambda, curPhi, 0];
          rotation3dRef.current = nextRot;
          zoom3dRef.current = swoopZoom;
          setRotation3d(nextRot);
          setZoom3d(swoopZoom);
          if (showArc) {
            setFlightArc({
              from: originCoords,
              to: destCoords,
              label: destLabel || 'Destination',
              distanceKm: Math.round(geoKm),
              progress: p,
            });
          }
        },
        onComplete: () => {
          const finalRot: [number, number, number] = [targetLambda, targetPhi, 0];
          rotation3dRef.current = finalRot;
          zoom3dRef.current = targetZoom;
          syncPhysicsTargetsToCurrent({ rot: finalRot, zoom3d: targetZoom });
          setRotation3d(finalRot);
          setZoom3d(targetZoom);
          setIsFlying(false);
          lastFocalCoordsRef.current = destCoords;
          flyAnimRef.current = null;
          if (showArc) {
            flightFadeTimerRef.current = window.setTimeout(() => {
              setFlightArc(null);
            }, 480);
          }
        },
      });
      flyAnimRef.current = anim;
    },
    [cancelFlyAnimation, syncPhysicsTargetsToCurrent]
  );

  // Clean up any active fly animation on unmount
  useEffect(() => () => cancelFlyAnimation(), [cancelFlyAnimation]);

  // Reset view when switching region focus or projection mode (smooth flight across continents!)
  const resetCamera = useCallback(
    (animated = false) => {
      cancelFlyAnimation();
      const continentMeta = isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus] : null;
      const [lam, phi, z] = continentMeta
        ? [continentMeta.rotation3d[0], continentMeta.rotation3d[1], continentMeta.zoom3d]
        : [-15, -15, 0.95];
      const targetCenter: [number, number] = continentMeta
        ? continentMeta.center2d
        : DEFAULT_GLOBAL_CENTER;

      if (projectionMode === '3d') {
        if (animated) {
          animateGlobeTo(lam, phi, z, 680, getRegionLabel(regionFocus));
        } else {
          const nextRot: [number, number, number] = [lam, phi, 0];
          rotation3dRef.current = nextRot;
          zoom3dRef.current = z;
          syncPhysicsTargetsToCurrent({ rot: nextRot, zoom3d: z });
          setRotation3d(nextRot);
          setZoom3d(z);
          lastFocalCoordsRef.current = targetCenter;
        }
      } else {
        if (animated) {
          animateMap2dTo(1, 0, 0, targetCenter, getRegionLabel(regionFocus));
        } else {
          zoom2dRef.current = 1;
          pan2dRef.current = { x: 0, y: 0 };
          syncPhysicsTargetsToCurrent({ zoom2d: 1, panX: 0, panY: 0 });
          setZoom2d(1);
          setPan2d({ x: 0, y: 0 });
          lastFocalCoordsRef.current = targetCenter;
        }
      }
    },
    [regionFocus, projectionMode, cancelFlyAnimation, animateGlobeTo, animateMap2dTo, syncPhysicsTargetsToCurrent]
  );

  const applyCameraNow = useCallback(
    (camera: AtlasCameraState, label?: string) => {
      cancelFlyAnimation();
      suppressAutoCameraUntilRef.current = performance.now() + 950;
      if (camera.projectionMode === '3d') {
        const [lam, phi, gamma] = camera.rotation3d;
        const clampedZoom = Math.max(0.65, Math.min(4.5, camera.zoom3d));
        if (Math.abs(gamma) > 0.01) {
          setRotation3d([lam, phi, gamma]);
          setZoom3d(clampedZoom);
          lastFocalCoordsRef.current = [-lam, -phi];
        } else {
          animateGlobeTo(lam, phi, clampedZoom, 660, label ?? 'Saved Viewpoint');
        }
      } else {
        const curSize = sizeRef.current;
        const targetPanX = camera.pan2dNorm.x * curSize.width;
        const targetPanY = camera.pan2dNorm.y * curSize.height;
        const clampedZoom = Math.max(0.6, Math.min(7, camera.zoom2d));
        animateMap2dTo(clampedZoom, targetPanX, targetPanY, null, label ?? 'Saved Viewpoint');
      }
    },
    [cancelFlyAnimation, animateGlobeTo, animateMap2dTo]
  );

  useImperativeHandle(
    ref,
    () => ({
      getCameraState: () => {
        const curSize = sizeRef.current;
        const safeW = Math.max(1, curSize.width);
        const safeH = Math.max(1, curSize.height);
        return {
          projectionMode: projectionModeRef.current,
          regionFocus: regionFocusRef.current,
          subregion: subregionRef.current,
          zoom2d: Number(zoom2dRef.current.toFixed(4)),
          pan2dNorm: {
            x: Number((pan2dRef.current.x / safeW).toFixed(5)),
            y: Number((pan2dRef.current.y / safeH).toFixed(5)),
          },
          rotation3d: [
            Number(rotation3dRef.current[0].toFixed(3)),
            Number(rotation3dRef.current[1].toFixed(3)),
            Number(rotation3dRef.current[2].toFixed(3)),
          ],
          zoom3d: Number(zoom3dRef.current.toFixed(4)),
          globeAutoSpin: globeAutoSpinRef.current,
        };
      },
      applyCameraState: (camera: AtlasCameraState, label?: string) => {
        suppressAutoCameraUntilRef.current = performance.now() + 950;
        if (
          camera.projectionMode === projectionModeRef.current &&
          camera.regionFocus === regionFocusRef.current
        ) {
          pendingBookmarkCameraRef.current = null;
          applyCameraNow(camera, label);
        } else {
          pendingBookmarkCameraRef.current = { camera, label };
        }
      },
      captureViewportScreenshot: () =>
        captureAtlasViewportScreenshot({
          containerEl: containerRef.current,
          svgEl: svgRef.current,
          captureThreeCanvas: threeCaptureRef.current,
          visualTheme: visualThemeRef.current,
        }),
    }),
    [applyCameraNow]
  );

  const prevRegionRef = useRef<RegionFocus>(regionFocus);
  useEffect(() => {
    const regionChanged = prevRegionRef.current !== regionFocus;
    prevRegionRef.current = regionFocus;
    if (pendingBookmarkCameraRef.current) {
      const pending = pendingBookmarkCameraRef.current;
      pendingBookmarkCameraRef.current = null;
      applyCameraNow(pending.camera, pending.label);
      return;
    }
    // Animate smoothly when flying between continents; snap cleanly on initial mount or 2D/3D swap
    resetCamera(regionChanged);
  }, [regionFocus, projectionMode, resetCamera, applyCameraNow]);

  // Respond to external zoom buttons with smooth exponential damping
  useEffect(() => {
    if (zoomCommand.seq === 0) return;
    if (zoomCommand.type === 'reset') {
      resetCamera(true);
      return;
    }
    const factor = zoomCommand.type === 'in' ? 1.32 : 1 / 1.32;
    const p = cameraPhysicsRef.current;
    if (projectionMode === '2d') {
      const baseZ = p.rafId !== null ? p.targetZoom2d : zoom2dRef.current;
      const nextZ = Math.max(0.6, Math.min(7, baseZ * factor));
      const ratio = nextZ / Math.max(0.01, baseZ);
      p.targetZoom2d = nextZ;
      p.targetPanX = (p.rafId !== null ? p.targetPanX : pan2dRef.current.x) * ratio;
      p.targetPanY = (p.rafId !== null ? p.targetPanY : pan2dRef.current.y) * ratio;
      ensureCameraPhysicsRunning();
    } else {
      if (flyAnimRef.current) {
        flyAnimRef.current.pause();
        flyAnimRef.current = null;
        setIsFlying(false);
      }
      const baseZ = p.rafId !== null ? p.targetZoom3d : zoom3dRef.current;
      p.targetLambda = p.rafId !== null ? p.targetLambda : rotation3dRef.current[0];
      p.targetPhi = p.rafId !== null ? p.targetPhi : rotation3dRef.current[1];
      p.targetGamma = p.rafId !== null ? p.targetGamma : rotation3dRef.current[2];
      p.targetZoom3d = Math.max(0.65, Math.min(4.5, baseZ * factor));
      ensureCameraPhysicsRunning();
    }
  }, [zoomCommand, projectionMode, resetCamera, ensureCameraPhysicsRunning]);

  // Smoothly fly camera to an inspected weather disruption, ocean turmoil zone, or custom coordinate
  useEffect(() => {
    if (!focusCoords || focusCoords.seq === 0) return;
    const matchedDisruption = weatherDisruptions.find((e) => e.id === selectedDisruptionId);
    const label = focusCoords.label ?? matchedDisruption?.title ?? 'Ocean Sector';
    if (projectionMode === '3d') {
      animateGlobeTo(
        -focusCoords.lon,
        -focusCoords.lat,
        Math.max(zoom3dRef.current, 1.38),
        740,
        label
      );
    } else {
      const continentMeta = isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus] : null;
      const baseScale = continentMeta
        ? Math.min(size.width, size.height) * continentMeta.scale2dFactor
        : Math.min(size.width / 5.4, size.height / 2.85);
      const baseProj = geoNaturalEarth1()
        .center(continentMeta ? continentMeta.center2d : DEFAULT_GLOBAL_CENTER)
        .scale(baseScale)
        .translate([size.width * 0.52, size.height * 0.51]);
      const projected = baseProj([focusCoords.lon, focusCoords.lat]);
      if (projected) {
        const targetZoom = 1.65;
        const targetX = size.width * 0.48;
        const targetY = size.height * 0.48;
        animateMap2dTo(
          targetZoom,
          targetX - size.width * 0.5 - (projected[0] - size.width * 0.5) * targetZoom,
          targetY - size.height * 0.5 - (projected[1] - size.height * 0.5) * targetZoom,
          [focusCoords.lon, focusCoords.lat],
          label
        );
      }
    }
  }, [
    focusCoords,
    projectionMode,
    regionFocus,
    size.width,
    size.height,
    selectedDisruptionId,
    weatherDisruptions,
    animateGlobeTo,
    animateMap2dTo,
  ]);

  // Compute centroid map for quick focus when selecting a country
  const centroidByCcn3 = useMemo(() => {
    const map: Record<string, [number, number]> = {};
    if (!features) return map;
    for (const f of features.features) {
      const id = normalizeNumericId(f.id as string | number | undefined);
      if (!id) continue;
      const c = geoCentroid(f as Feature<Geometry>);
      if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
        map[id] = c;
      }
    }
    return map;
  }, [features]);

  const selectedCoords = useMemo<[number, number] | null>(() => {
    if (!selectedIso3) return null;
    const country = countriesByIso3[selectedIso3];
    if (!country) return null;
    const smallPin = SMALL_AFRICAN_NATION_PINS.find((p) => p.iso3 === selectedIso3);
    return smallPin?.coordinates ?? centroidByCcn3[country.ccn3] ?? null;
  }, [selectedIso3, countriesByIso3, centroidByCcn3]);

  // Smoothly fly/teleport camera onto selected country in both 2D & 3D
  useEffect(() => {
    if (!selectedIso3 || !selectedCoords) return;
    if (
      pendingBookmarkCameraRef.current ||
      performance.now() < suppressAutoCameraUntilRef.current
    ) {
      return;
    }
    const destName = countriesByIso3[selectedIso3]?.name ?? selectedIso3;

    if (projectionMode === '3d') {
      animateGlobeTo(
        -selectedCoords[0],
        -selectedCoords[1],
        Math.max(zoom3dRef.current, 1.42),
        780,
        destName
      );
    } else {
      const continentMeta = isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus] : null;
      const baseScale = continentMeta
        ? Math.min(size.width, size.height) * continentMeta.scale2dFactor
        : Math.min(size.width / 5.4, size.height / 2.85);
      const baseProj = geoNaturalEarth1()
        .center(continentMeta ? continentMeta.center2d : DEFAULT_GLOBAL_CENTER)
        .scale(baseScale)
        .translate([size.width * 0.52, size.height * 0.51]);
      const projected = baseProj(selectedCoords);
      if (projected) {
        const targetZoom = continentMeta ? 1.58 : 2.15;
        const desiredScreenX = size.width >= 1024 ? size.width * 0.36 : size.width * 0.5;
        const desiredScreenY = size.height * 0.49;
        const dx =
          desiredScreenX - (size.width * 0.5 + (projected[0] - size.width * 0.5) * targetZoom);
        const dy =
          desiredScreenY - (size.height * 0.5 + (projected[1] - size.height * 0.5) * targetZoom);
        animateMap2dTo(targetZoom, dx, dy, selectedCoords, destName);
      }
    }
  }, [
    selectedIso3,
    selectedCoords,
    countriesByIso3,
    projectionMode,
    regionFocus,
    size.width,
    size.height,
    animateGlobeTo,
    animateMap2dTo,
  ]);

  // Anime.js organic epicenter pulse & glowing contour settle whenever a country is selected
  useEffect(() => {
    if (!selectedIso3) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const anims: Array<{ pause: () => void }> = [];

    if (rippleGroupRef.current) {
      const rings = rippleGroupRef.current.querySelectorAll<SVGCircleElement>('.selection-ripple-ring');
      if (rings.length > 0) {
        anims.push(
          animate(rings, {
            scale: [0.3, 2.85],
            opacity: [0.88, 0],
            delay: stagger(130),
            duration: 820,
            ease: 'outExpo',
          })
        );
      }
    }

    if (selectedContourRef.current) {
      anims.push(
        animate(selectedContourRef.current, {
          opacity: [0.25, 1],
          duration: 340,
          ease: 'outQuad',
        })
      );
    }

    return () => {
      anims.forEach((a) => a.pause());
    };
  }, [selectedIso3, projectionMode]);

  // Build active D3 projection + path generator
  const { projection, pathGen, graticulePath, spherePath } = useMemo(() => {
    const cx = size.width * 0.5;
    const cy = size.height * 0.5;

    if (projectionMode === '3d') {
      const baseRadius = Math.min(size.width, size.height) * 0.4;
      const proj = geoOrthographic()
        .scale(baseRadius * zoom3d)
        .translate([cx, cy * 1.01])
        .rotate(rotation3d)
        .clipAngle(90);
      const pg = geoPath(proj);
      return {
        projection: proj,
        pathGen: pg,
        graticulePath: pg(geoGraticule10()) || '',
        spherePath: pg({ type: 'Sphere' }) || '',
      };
    }

    const continentMeta = isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus] : null;
    const baseScale = continentMeta
      ? Math.min(size.width, size.height) * continentMeta.scale2dFactor
      : Math.min(size.width / 5.4, size.height / 2.85);

    const proj = geoNaturalEarth1()
      .center(continentMeta ? continentMeta.center2d : DEFAULT_GLOBAL_CENTER)
      .scale(baseScale)
      .translate([size.width * 0.52, size.height * 0.51]);

    const pg = geoPath(proj);
    return {
      projection: proj,
      pathGen: pg,
      graticulePath: pg(geoGraticule10()) || '',
      spherePath: pg({ type: 'Sphere' }) || '',
    };
  }, [size.width, size.height, projectionMode, regionFocus, rotation3d, zoom3d]);

  // Precompute SVG paths for countries
  const renderedFeatures = useMemo(() => {
    if (!features) return [];
    return features.features
      .map((f) => {
        const ccn3 = normalizeNumericId(f.id as string | number | undefined);
        const d = pathGen(f as Feature<Geometry>);
        if (!d) return null;
        return {
          key: `${ccn3}-${f.properties?.name || ''}`,
          ccn3,
          fallbackName: f.properties?.name || '',
          d,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [features, pathGen]);

  // Project small/island African nation pins (shown in Africa or Global view)
  const renderedPins = useMemo(() => {
    if (regionFocus !== 'africa' && regionFocus !== 'global') return [];
    const viewCenterLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
    return SMALL_AFRICAN_NATION_PINS.map((pin) => {
      if (projectionMode === '3d') {
        const dist = geoDistance(pin.coordinates, viewCenterLonLat);
        if (dist > Math.PI / 2 - 0.04) return null;
      }
      const pt = projection(pin.coordinates);
      if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
      const country = countriesByIso3[pin.iso3];
      return {
        pin,
        country,
        x: pt[0],
        y: pt[1],
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);
  }, [projection, projectionMode, rotation3d, countriesByIso3, regionFocus]);

  // Interactive 2D hit-test paths for active trade & travel corridors
  const interactiveCorridorPaths = useMemo(() => {
    if (projectionMode !== '2d') return [];
    const active = getActiveCorridors(particleLayers);
    if (active.length === 0) return [];
    return active
      .map((corridor) => {
        const pts: Array<[number, number]> = [];
        for (const coord of corridor.waypoints) {
          const p = projection(coord);
          if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
            pts.push([p[0], p[1]]);
          }
        }
        if (pts.length < 2) return null;
        let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          // Avoid antimeridian line jumps
          if (Math.abs(curr[0] - prev[0]) > size.width * 0.48) {
            d += ` M ${curr[0].toFixed(1)} ${curr[1].toFixed(1)}`;
          } else {
            d += ` L ${curr[0].toFixed(1)} ${curr[1].toFixed(1)}`;
          }
        }
        return { corridor, d };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [projectionMode, particleLayers, projection, size.width]);

  // Pointer drag / rotate with pointer capture, velocity inertia & cursor-anchored smooth wheel zoom
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    cancelFlyAnimation();
    if (globeAutoSpin) onStopAutoSpin?.();
    const now = performance.now();
    syncPhysicsTargetsToCurrent();
    dragRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      startPanX: pan2dRef.current.x,
      startPanY: pan2dRef.current.y,
      startRot: [...rotation3dRef.current] as [number, number, number],
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      if (!dragRef.current.moved) {
        dragRef.current.moved = true;
        setHovered(null);
        setHoveredDisruption(null);
      }
    }
    if (!dragRef.current.moved) return;

    const now = performance.now();
    const dt = Math.max(0.004, Math.min(0.05, (now - dragRef.current.lastTime) / 1000));
    const stepX = e.clientX - dragRef.current.lastX;
    const stepY = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    dragRef.current.lastTime = now;

    const p = cameraPhysicsRef.current;

    if (projectionMode === '2d') {
      p.targetPanX = dragRef.current.startPanX + dx;
      p.targetPanY = dragRef.current.startPanY + dy;
      const instVx = stepX / dt;
      const instVy = stepY / dt;
      p.velPanX = Math.max(-2200, Math.min(2200, p.velPanX * 0.55 + instVx * 0.45));
      p.velPanY = Math.max(-2200, Math.min(2200, p.velPanY * 0.55 + instVy * 0.45));
    } else {
      const sensitivity = 0.27 / Math.max(0.68, zoom3dRef.current);
      p.targetLambda = dragRef.current.startRot[0] + dx * sensitivity;
      p.targetPhi = Math.max(-72, Math.min(72, dragRef.current.startRot[1] - dy * sensitivity));
      p.targetGamma = 0;
      const instVLam = (stepX * sensitivity) / dt;
      const instVPhi = (-stepY * sensitivity) / dt;
      p.velLambda = Math.max(-320, Math.min(320, p.velLambda * 0.55 + instVLam * 0.45));
      p.velPhi = Math.max(-200, Math.min(200, p.velPhi * 0.55 + instVPhi * 0.45));
    }

    ensureCameraPhysicsRunning();
  };

  const handlePointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    if (e && dragRef.current.pointerId !== null) {
      try {
        if (e.currentTarget.hasPointerCapture(dragRef.current.pointerId)) {
          e.currentTarget.releasePointerCapture(dragRef.current.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    const elapsedSinceMove = performance.now() - dragRef.current.lastTime;
    if (elapsedSinceMove > 75 || !dragRef.current.moved) {
      // User paused before releasing — settle cleanly with zero drift
      cameraPhysicsRef.current.velPanX = 0;
      cameraPhysicsRef.current.velPanY = 0;
      cameraPhysicsRef.current.velLambda = 0;
      cameraPhysicsRef.current.velPhi = 0;
    }
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    setIsDragging(false);
    ensureCameraPhysicsRunning();
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (flyAnimRef.current) {
      flyAnimRef.current.pause();
      flyAnimRef.current = null;
      setIsFlying(false);
    }
    if (fly2dRafRef.current !== null) {
      cancelAnimationFrame(fly2dRafRef.current);
      fly2dRafRef.current = null;
      setIsFlying(false);
    }

    // Normalize mouse wheel vs trackpad delta smoothly so zooming feels buttery & continuous
    const unitScale = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? 180 : 1;
    const clampedDelta = Math.max(-140, Math.min(140, e.deltaY * unitScale));
    const zoomFactor = Math.exp(-clampedDelta * 0.0022);

    const p = cameraPhysicsRef.current;

    if (projectionMode === '2d') {
      const baseZ = p.rafId !== null ? p.targetZoom2d : zoom2dRef.current;
      const basePanX = p.rafId !== null ? p.targetPanX : pan2dRef.current.x;
      const basePanY = p.rafId !== null ? p.targetPanY : pan2dRef.current.y;
      const nextZ = Math.max(0.6, Math.min(7, baseZ * zoomFactor));
      const ratio = nextZ / Math.max(0.01, baseZ);

      // Anchor zoom gently around the pointer cursor so zooming in/out feels natural & grounded
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const cursorRelX = e.clientX - rect.left - size.width * 0.5;
        const cursorRelY = e.clientY - rect.top - size.height * 0.5;
        p.targetPanX = cursorRelX - (cursorRelX - basePanX) * ratio;
        p.targetPanY = cursorRelY - (cursorRelY - basePanY) * ratio;
      }
      p.targetZoom2d = nextZ;
    } else {
      const baseZ = p.rafId !== null ? p.targetZoom3d : zoom3dRef.current;
      if (p.rafId === null) {
        p.targetLambda = rotation3dRef.current[0];
        p.targetPhi = rotation3dRef.current[1];
        p.targetGamma = rotation3dRef.current[2];
      }
      p.targetZoom3d = Math.max(0.65, Math.min(4.5, baseZ * zoomFactor));
    }

    ensureCameraPhysicsRunning();
  };

  const handleCountryClick = (country: CountryMetadata | undefined) => {
    if (dragRef.current.moved) return;
    if (!country) return;
    if (!matchesRegionFocus(country, regionFocus, 'All')) return;
    onSelectCountry(country);
  };

  const activeMetricMeta = useMemo(
    () => CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0],
    [activeMetric]
  );

  // Tooltip calculations
  const hoveredMetricPoint = hovered
    ? getOverviewMetricPoint(overviewByIso3[hovered.country.cca3], activeMetric)
    : null;
  const hoveredRegionRank = hovered
    ? computeRegionRank(
        hovered.country.cca3,
        activeMetric,
        countriesByIso3,
        overviewByIso3,
        regionFocus
      )
    : null;

  const tooltipPos = useMemo(() => {
    if (!hovered) return null;
    const tipWidth = 264;
    const tipHeight = 128;
    const offset = 16;
    const left =
      hovered.x + offset + tipWidth > size.width - 12
        ? Math.max(12, hovered.x - tipWidth - offset)
        : hovered.x + offset;
    const top =
      hovered.y + offset + tipHeight > size.height - 12
        ? Math.max(64, hovered.y - tipHeight - offset)
        : Math.max(64, hovered.y + offset);
    return { left, top };
  }, [hovered, size.width, size.height]);

  const transform2d =
    projectionMode === '2d'
      ? `translate(${size.width * 0.5 + pan2d.x}, ${size.height * 0.5 + pan2d.y}) scale(${zoom2d}) translate(${-size.width * 0.5}, ${-size.height * 0.5})`
      : undefined;

  const inversePinScale = projectionMode === '2d' ? 1 / Math.pow(zoom2d, 0.72) : 1;

  const selectedScreenPos = useMemo<[number, number] | null>(() => {
    if (!selectedCoords) return null;
    if (projectionMode === '3d') {
      const viewCenter: [number, number] = [-rotation3d[0], -rotation3d[1]];
      if (geoDistance(selectedCoords, viewCenter) > Math.PI / 2 - 0.04) return null;
    }
    const pt = projection(selectedCoords);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
    return pt;
  }, [selectedCoords, projection, projectionMode, rotation3d]);

  const selectedFeaturePath = useMemo(() => {
    if (!selectedIso3) return null;
    const country = countriesByIso3[selectedIso3];
    if (!country) return null;
    return renderedFeatures.find((f) => f.ccn3 === country.ccn3)?.d ?? null;
  }, [selectedIso3, countriesByIso3, renderedFeatures]);

  const hoveredFeaturePath = useMemo(() => {
    if (!hovered) return null;
    if (hovered.country.cca3 === selectedIso3) return null;
    return renderedFeatures.find((f) => f.ccn3 === hovered.country.ccn3)?.d ?? null;
  }, [hovered, selectedIso3, renderedFeatures]);

  const hoveredMetricShare = useMemo(() => {
    if (!hoveredMetricPoint || !Number.isFinite(hoveredMetricPoint.value)) return null;
    const span = choroplethScale.max - choroplethScale.min;
    if (span <= 0) return null;
    return Math.max(4, Math.min(100, ((hoveredMetricPoint.value - choroplethScale.min) / span) * 100));
  }, [hoveredMetricPoint, choroplethScale]);

  const useThreeGlobe = projectionMode === '3d' && !webglFallback;

  const canvasBgClass = isPhotoreal
    ? 'bg-[#030712]'
    : isLight
      ? 'bg-[#DBE7F4]'
      : 'bg-[#070B14]';

  return (
    <div
      ref={containerRef}
      data-testid="atlas-map-canvas"
      data-projection={projectionMode}
      data-region={regionFocus}
      data-visual-theme={visualTheme}
      className={`relative w-full h-full overflow-hidden select-none transition-colors duration-300 ${canvasBgClass}`}
    >
      {/* Subtle ambient atmospheric ocean illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ocean-ambient-glow"
      />

      {/* Orbital starfield backdrop in 2D Photorealism Mode (3D uses WebGL starfield) */}
      {isPhotoreal && projectionMode === '2d' && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {ORBITAL_STARS.map((s, i) => (
            <circle
              key={i}
              cx={s.cx}
              cy={s.cy}
              r={s.r * 0.14}
              fill="#E0F2FE"
              fillOpacity={s.o}
            />
          ))}
        </svg>
      )}

      {/* Hardware-Accelerated Three.js WebGL 3D Globe (Dark, Light & Satellite Photorealism) */}
      {useThreeGlobe && (
        <ThreeEarthCanvas
          width={size.width}
          height={size.height}
          visualTheme={visualTheme}
          rotation3d={rotation3d}
          zoom3d={zoom3d}
          selectedCoords={selectedCoords}
          globeAutoSpin={globeAutoSpin}
          particleLayers={particleLayers}
          showOceanWaves={showOceanWaves && viewVisibility.oceanContours}
          showAtmosphereClouds={viewVisibility.atmosphereClouds}
          showWeatherDisruptions={showWeatherDisruptions && viewVisibility.hazards}
          weatherDisruptions={weatherDisruptions}
          oceanTurmoil={oceanTurmoil}
          worldFeatures={features}
          captureRef={threeCaptureRef}
          onWebglFallback={() => setWebglFallback(true)}
        />
      )}

      {/* NASA Blue Marble 2D Flat Satellite Earth (or 3D canvas fallback if WebGL unavailable) */}
      {isPhotoreal && !useThreeGlobe && (
        <PhotorealEarthCanvas
          width={size.width}
          height={size.height}
          projectionMode={projectionMode}
          regionFocus={regionFocus}
          pan2d={pan2d}
          zoom2d={zoom2d}
          rotation3d={rotation3d}
          zoom3d={zoom3d}
          isDragging={isDragging}
        />
      )}

      {/* Living 2D Topographical Ocean Contours & 24-48h Turmoil Layer */}
      {projectionMode === '2d' && showOceanWaves && viewVisibility.oceanContours && (
        <LivingOceanCanvas
          width={size.width}
          height={size.height}
          visualTheme={visualTheme}
          enabled={showOceanWaves && viewVisibility.oceanContours}
          pan2d={pan2d}
          zoom2d={zoom2d}
          oceanTurmoil={oceanTurmoil}
          projection={projection}
        />
      )}

      {/* Subtle topographical contour background (2D Vector Dark & Light modes only) */}
      {!isPhotoreal && projectionMode === '2d' && viewVisibility.oceanContours && (
        <svg
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-12 w-[calc(100%+6rem)] h-[calc(100%+6rem)] topo-bg-drift ${
            isLight ? 'opacity-[0.10]' : 'opacity-[0.05]'
          }`}
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
        >
          <g fill="none" stroke={isLight ? '#475569' : '#94A3B8'} strokeWidth="0.85">
            <path d="M-80 180 C 180 90, 420 260, 720 170 C 1020 80, 1240 240, 1520 160" />
            <path d="M-80 240 C 200 150, 450 320, 740 230 C 1030 140, 1260 300, 1520 220" />
            <path d="M-80 310 C 220 220, 480 380, 760 295 C 1040 210, 1280 360, 1520 285" />
            <path d="M-80 510 C 210 420, 470 590, 750 490 C 1030 390, 1260 550, 1520 470" />
            <path d="M-80 580 C 230 490, 490 650, 770 555 C 1050 460, 1280 610, 1520 535" />
            <path d="M-80 660 C 240 570, 510 730, 790 630 C 1070 530, 1290 680, 1520 610" />
          </g>
        </svg>
      )}

      {/* Main interactive D3 SVG viewport */}
      <svg
        ref={svgRef}
        role="img"
        aria-label={`LEFATSHE.WORLD interactive ${projectionMode === '3d' ? '3D globe' : '2D world'} data atlas focused on ${getRegionLabel(regionFocus)}`}
        width={size.width}
        height={size.height}
        className={`atlas-map-svg relative z-10 block w-full h-full ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (!dragRef.current.active) {
            setHovered(null);
            setHoveredDisruption(null);
          }
        }}
        onWheel={handleWheel}
      >
        <defs>
          <radialGradient id="globeOceanGradDark" cx="42%" cy="38%" r="62%">
            <stop offset="0%" stopColor="#132038" />
            <stop offset="68%" stopColor="#0B1324" />
            <stop offset="100%" stopColor="#070B14" />
          </radialGradient>
          <radialGradient id="globeOceanGradLight" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#E0EEFC" />
            <stop offset="65%" stopColor="#BCD6F0" />
            <stop offset="100%" stopColor="#94B8DC" />
          </radialGradient>
          <radialGradient id="globeRimGlow" cx="50%" cy="50%" r="50%">
            <stop offset="88%" stopColor="rgba(56,189,248,0)" />
            <stop
              offset="100%"
              stopColor={isLight ? 'rgba(2,132,199,0.2)' : 'rgba(56,189,248,0.22)'}
            />
          </radialGradient>
          {/* Luminous geographic contour glow for selected country (replaces ugly focus box) */}
          <filter id="selectedCountryGlow" x="-18%" y="-18%" width="136%" height="136%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="hoverCountryGlow" x="-12%" y="-12%" width="124%" height="124%">
            <feGaussianBlur stdDeviation="1.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={transform2d}>
          {/* Ocean Sphere & Subtle Graticules */}
          {projectionMode === '3d' ? (
            <>
              <path
                d={spherePath}
                fill={
                  useThreeGlobe || isPhotoreal
                    ? 'transparent'
                    : isLight
                      ? 'url(#globeOceanGradLight)'
                      : 'url(#globeOceanGradDark)'
                }
                stroke={
                  isPhotoreal
                    ? 'rgba(125, 211, 252, 0.34)'
                    : isLight
                      ? 'rgba(15, 23, 42, 0.16)'
                      : 'rgba(56, 189, 248, 0.24)'
                }
                strokeWidth={1.05}
              />
              {viewVisibility.graticule && (
                <path
                  d={graticulePath}
                  fill="none"
                  stroke={
                    isPhotoreal
                      ? 'rgba(224, 242, 254, 0.12)'
                      : isLight
                        ? 'rgba(15, 23, 42, 0.075)'
                        : 'rgba(148, 163, 184, 0.08)'
                  }
                  strokeWidth={0.55}
                />
              )}
              {!useThreeGlobe && !isPhotoreal && (
                <path d={spherePath} fill="url(#globeRimGlow)" pointerEvents="none" />
              )}
            </>
          ) : (
            viewVisibility.graticule && (
              <path
                d={graticulePath}
                fill="none"
                stroke={
                  isPhotoreal
                    ? 'rgba(224, 242, 254, 0.14)'
                    : isLight
                      ? 'rgba(15, 23, 42, 0.08)'
                      : 'rgba(148, 163, 184, 0.055)'
                }
                strokeWidth={0.6}
                vectorEffect="non-scaling-stroke"
              />
            )
          )}

          {/* Country Polygons (skip hit-testing during drag/rotate for zero-stutter frames) */}
          <g pointerEvents={isDragging ? 'none' : undefined}>
            {renderedFeatures.map((feat) => {
              const country = countriesByCcn3[feat.ccn3];
              const isInteractive = Boolean(country && matchesRegionFocus(country, regionFocus, 'All'));
              const isSubregionMatch =
                regionFocus !== 'africa' ||
                subregion === 'All' ||
                country?.africaSubregion === subregion;

              const isSelected = Boolean(country && selectedIso3 === country.cca3);
              const isCompared = Boolean(country && compareIso3s.includes(country.cca3));
              const isHovered = Boolean(country && hovered?.country.cca3 === country.cca3);

              let fill = isPhotoreal
                ? viewVisibility.heatmap
                  ? 'rgba(2, 6, 23, 0.34)'
                  : 'transparent'
                : isLight
                  ? '#CBD5E1'
                  : MUTED_WORLD_FILL;
              let stroke = viewVisibility.countryBorders
                ? isPhotoreal
                  ? 'rgba(255, 255, 255, 0.16)'
                  : isLight
                    ? '#94A3B8'
                    : MUTED_WORLD_STROKE
                : 'none';
              let fillOpacity = isPhotoreal ? 1 : isLight ? 0.88 : 0.72;
              let strokeWidth = 0.65;

              if (isInteractive && country) {
                const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], activeMetric);
                const metricColor = getChoroplethColor(pt?.value, choroplethScale);
                const neutralLandFill = isPhotoreal
                  ? isSelected || isHovered
                    ? 'rgba(56, 189, 248, 0.22)'
                    : 'rgba(0, 0, 0, 0.001)'
                  : isLight
                    ? '#DCE5F0'
                    : '#182538';
                fill = viewVisibility.heatmap ? metricColor : neutralLandFill;

                if (isPhotoreal) {
                  const baseBorder = viewVisibility.countryBorders ? 'rgba(255, 255, 255, 0.42)' : 'none';
                  stroke = isSelected
                    ? '#FFFFFF'
                    : isCompared
                      ? '#FBBF24'
                      : isHovered
                        ? '#7DD3FC'
                        : baseBorder;
                  if (viewVisibility.heatmap) {
                    const basePhotoAlpha = isSubregionMatch ? photorealOverlayOpacity : 0.06;
                    fillOpacity = isSelected
                      ? Math.max(0.34, basePhotoAlpha + 0.16)
                      : isHovered
                        ? Math.max(0.26, basePhotoAlpha + 0.14)
                        : basePhotoAlpha;
                  } else {
                    fillOpacity = 1;
                  }
                  strokeWidth = isSelected ? 2.1 : isCompared ? 1.6 : isHovered ? 1.45 : 0.75;
                } else if (isLight) {
                  const baseBorder = viewVisibility.countryBorders ? 'rgba(255, 255, 255, 0.82)' : 'none';
                  stroke = isSelected
                    ? '#0F172A'
                    : isCompared
                      ? '#D97706'
                      : isHovered
                        ? '#0284C7'
                        : baseBorder;
                  fillOpacity = isSubregionMatch ? (isHovered || isSelected ? 1 : 0.9) : 0.25;
                  strokeWidth = isSelected ? 2.0 : isCompared ? 1.5 : isHovered ? 1.35 : 0.7;
                } else {
                  const baseBorder = viewVisibility.countryBorders ? AFRICA_STROKE : 'none';
                  stroke = isSelected
                    ? '#F8FAFC'
                    : isCompared
                      ? '#FBBF24'
                      : isHovered
                        ? '#E2E8F0'
                        : baseBorder;
                  fillOpacity = isSubregionMatch ? (isHovered || isSelected ? 1 : 0.92) : 0.26;
                  strokeWidth = isSelected ? 1.9 : isCompared ? 1.45 : isHovered ? 1.3 : 0.7;
                }
              }

              return (
                <path
                  key={feat.key}
                  d={feat.d}
                  fill={fill}
                  fillOpacity={fillOpacity}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  vectorEffect="non-scaling-stroke"
                  className={
                    isInteractive
                      ? 'atlas-country-path cursor-pointer transition-[fill-opacity,stroke] duration-150'
                      : 'pointer-events-none'
                  }
                  role={isInteractive ? 'button' : undefined}
                  tabIndex={isInteractive ? 0 : undefined}
                  aria-label={isInteractive && country ? `Inspect ${country.name}` : undefined}
                  onMouseMove={(e) => {
                    if (!isInteractive || !country) return;
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setHovered({
                      country,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                  onMouseLeave={() => {
                    if (hovered?.country.cca3 === country?.cca3) {
                      setHovered(null);
                    }
                  }}
                  onClick={(e) => {
                    // Blur pointer focus immediately so no browser bounding rectangle ever appears
                    e.currentTarget.blur();
                    handleCountryClick(country);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCountryClick(country);
                    }
                  }}
                />
              );
            })}
          </g>

          {/* Elevated Organic Country Contour Layer (Hovered + Selected Luminous Coastline — Zero Box) */}
          <g pointerEvents="none">
            {hoveredFeaturePath && (
              <path
                d={hoveredFeaturePath}
                fill="none"
                stroke={isLight ? '#0284C7' : '#7DD3FC'}
                strokeWidth={1.75}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                strokeOpacity={0.95}
                filter="url(#hoverCountryGlow)"
              />
            )}
            {selectedFeaturePath && (
              <path
                ref={selectedContourRef}
                data-testid="selected-country-contour"
                d={selectedFeaturePath}
                fill="none"
                stroke={isLight ? '#0369A1' : '#38BDF8'}
                strokeWidth={2.45}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                filter="url(#selectedCountryGlow)"
                className="selected-contour-breathe"
              />
            )}
          </g>

          {/* Concentric Pulsing Selection Beacon & Ripple at Selected Country Centroid */}
          {selectedScreenPos && (
            <g
              ref={rippleGroupRef}
              pointerEvents="none"
              transform={`translate(${selectedScreenPos[0]}, ${selectedScreenPos[1]}) scale(${inversePinScale})`}
            >
              {/* Continuous soft pulsing epicenter rings */}
              <circle
                r={13}
                fill="none"
                stroke={isLight ? '#0284C7' : '#22D3EE'}
                strokeWidth={1.4}
                className="beacon-live-ring"
              />
              <circle
                r={13}
                fill="none"
                stroke={isLight ? '#10B981' : '#67E8F9'}
                strokeWidth={1.1}
                className="beacon-live-ring-delayed"
              />
              {/* Initial selection burst rings */}
              <circle
                className="selection-ripple-ring"
                r={12}
                fill="none"
                stroke={isLight ? '#0284C7' : '#38BDF8'}
                strokeWidth={1.8}
                opacity={0}
                style={{ transformOrigin: '0px 0px' }}
              />
              <circle
                className="selection-ripple-ring"
                r={12}
                fill="none"
                stroke={isLight ? '#0EA5E9' : '#BAE6FD'}
                strokeWidth={1.2}
                opacity={0}
                style={{ transformOrigin: '0px 0px' }}
              />
              <circle
                r={3.5}
                fill={isLight ? '#0284C7' : '#E0F2FE'}
                stroke={isLight ? '#FFFFFF' : '#22D3EE'}
                strokeWidth={1.4}
                filter="url(#selectedCountryGlow)"
              />
            </g>
          )}

          {/* Clickable Glassmorphic Pin/Halo Indicators for Small & Island African Nations */}
          {viewVisibility.smallNationPins && (
          <g>
            {renderedPins.map(({ pin, country, x, y }) => {
              if (!country) return null;
              const isSubregionMatch =
                regionFocus === 'global' ||
                subregion === 'All' ||
                country.africaSubregion === subregion;
              const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], activeMetric);
              const color = getChoroplethColor(pt?.value, choroplethScale);
              const isSelected = selectedIso3 === country.cca3;
              const isHovered = hovered?.country.cca3 === country.cca3;

              return (
                <g
                  key={pin.iso3}
                  transform={`translate(${x}, ${y}) scale(${inversePinScale})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${country.name} (island or small nation)`}
                  data-testid={`small-nation-pin-${pin.iso3}`}
                  className="atlas-pin-node cursor-pointer focus:outline-none"
                  style={{ opacity: isSubregionMatch ? 1 : 0.3 }}
                  onMouseMove={(e) => {
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setHovered({
                      country,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                  onMouseLeave={() => {
                    if (hovered?.country.cca3 === country.cca3) {
                      setHovered(null);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.currentTarget.blur();
                    handleCountryClick(country);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCountryClick(country);
                    }
                  }}
                >
                  <circle r={13} fill="transparent" />
                  <circle
                    r={isSelected || isHovered ? 9.5 : 7.5}
                    fill={isLight ? 'rgba(255, 255, 255, 0.85)' : 'rgba(15, 23, 42, 0.68)'}
                    stroke={
                      isSelected
                        ? isLight
                          ? '#0F172A'
                          : '#F8FAFC'
                        : isHovered
                          ? isLight
                            ? '#0284C7'
                            : '#38BDF8'
                          : isLight
                            ? 'rgba(15,23,42,0.28)'
                            : 'rgba(255,255,255,0.42)'
                    }
                    strokeWidth={isSelected ? 1.6 : 1}
                  />
                  <circle
                    r={3.8}
                    fill={color}
                    stroke={isLight ? '#FFFFFF' : 'rgba(255,255,255,0.92)'}
                    strokeWidth={0.9}
                  />
                  {(isHovered || isSelected || (projectionMode === '2d' && zoom2d >= 1.45)) && (
                    <text
                      x={12}
                      y={3.5}
                      fill={isLight ? '#0F172A' : isSelected ? '#FFFFFF' : '#E2E8F0'}
                      fontSize={10}
                      fontWeight={600}
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      style={{
                        paintOrder: 'stroke',
                        stroke: isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(9, 13, 22, 0.92)',
                        strokeWidth: '3px',
                        strokeLinejoin: 'round',
                      }}
                    >
                      {pin.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
          )}
          {/* Interactive 2D Clickable Trade & Travel Corridor Hit-Targets */}
          {projectionMode === '2d' && interactiveCorridorPaths.length > 0 && onSelectCorridor && (
            <g>
              {interactiveCorridorPaths.map(({ corridor, d }) => (
                <path
                  key={`corridor-hit-${corridor.id}`}
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14 / Math.sqrt(zoom2d)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="cursor-pointer focus:outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect trade corridor ${corridor.name} ($${corridor.annualTradeValueUsdBillions}B/yr)`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (dragRef.current.moved) return;
                    e.currentTarget.blur();
                    onSelectCorridor(corridor.id === selectedCorridorId ? null : corridor.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCorridor(corridor.id === selectedCorridorId ? null : corridor.id);
                    }
                  }}
                >
                  <title>{`${corridor.name} — ~$${corridor.annualTradeValueUsdBillions}B/yr`}</title>
                </path>
              ))}
            </g>
          )}

          {/* Live Global Weather Disruptions & Natural Hazard Radar Markers (NASA EONET · GDACS · USGS) */}
          {showWeatherDisruptions && viewVisibility.hazards && weatherDisruptions.length > 0 && (
            <g data-testid="weather-disruptions-map-layer">
              {weatherDisruptions.map((ev) => {
                // Hide back-of-globe hazards in 3D Orthographic mode
                if (projectionMode === '3d') {
                  const centerLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
                  if (geoDistance(ev.coordinates, centerLonLat) > Math.PI / 2 - 0.04) {
                    return null;
                  }
                }
                const pt = projection(ev.coordinates);
                if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;

                const meta = WEATHER_CATEGORY_META[ev.category];
                const accentHex =
                  ev.severity === 'red'
                    ? '#F43F5E'
                    : ev.severity === 'orange'
                      ? '#F59E0B'
                      : meta.colorHex;
                const isSelectedDisruption = selectedDisruptionId === ev.id;
                const isHoveredDisruption = hoveredDisruption?.event.id === ev.id;

                // Optional cyclone/storm trajectory track line
                let trackPathD: string | null = null;
                if (ev.track && ev.track.length >= 2) {
                  const projectedPts = ev.track
                    .map((coord) => {
                      if (projectionMode === '3d') {
                        const centerLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
                        if (geoDistance(coord, centerLonLat) > Math.PI / 2 - 0.04) return null;
                      }
                      return projection(coord);
                    })
                    .filter((p): p is [number, number] => Boolean(p && Number.isFinite(p[0]) && Number.isFinite(p[1])));
                  if (projectedPts.length >= 2) {
                    trackPathD = projectedPts
                      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
                      .join(' ');
                  }
                }

                return (
                  <g key={ev.id}>
                    {trackPathD && (
                      <path
                        d={trackPathD}
                        fill="none"
                        stroke={accentHex}
                        strokeWidth={1.6 * inversePinScale}
                        strokeDasharray={`${4 * inversePinScale} ${3 * inversePinScale}`}
                        strokeOpacity={0.72}
                        pointerEvents="none"
                      />
                    )}
                    <g
                      transform={`translate(${pt[0]}, ${pt[1]}) scale(${inversePinScale})`}
                      className="cursor-pointer focus:outline-none"
                      role="button"
                      tabIndex={0}
                      data-testid={`weather-marker-${ev.id}`}
                      aria-label={`Weather disruption: ${ev.title} (${ev.sourceName})`}
                      onMouseMove={(e) => {
                        e.stopPropagation();
                        const rect = containerRef.current?.getBoundingClientRect();
                        if (!rect) return;
                        setHovered(null);
                        setHoveredDisruption({
                          event: ev,
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top,
                        });
                      }}
                      onMouseLeave={() => {
                        if (hoveredDisruption?.event.id === ev.id) {
                          setHoveredDisruption(null);
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        e.currentTarget.blur();
                        onSelectDisruption?.(ev);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectDisruption?.(ev);
                        }
                      }}
                    >
                      {/* Invisible comfortable hit zone */}
                      <circle r={13} fill="transparent" />
                      {/* Outer storm radar halo */}
                      <circle
                        r={isSelectedDisruption || isHoveredDisruption ? 12.5 : ev.severity === 'red' ? 10.5 : 8.5}
                        fill={accentHex}
                        fillOpacity={isSelectedDisruption ? 0.28 : 0.16}
                        stroke={accentHex}
                        strokeOpacity={0.78}
                        strokeWidth={isSelectedDisruption ? 1.75 : 1.1}
                        className="weather-radar-ring"
                      />
                      {/* Inner core marker */}
                      <circle
                        r={ev.severity === 'red' ? 4.4 : 3.5}
                        fill={accentHex}
                        stroke={isLight ? '#FFFFFF' : '#090D16'}
                        strokeWidth={1.15}
                      />
                    </g>
                  </g>
                );
              })}
            </g>
          )}
          {/* Luminous Great-Circle Flight / Teleport Trajectory Arc & Comet Head */}
          {flightArc && (() => {
            const pts = interpolateGreatCircleWaypoints([flightArc.from, flightArc.to], 26)
              .map((coord) => {
                if (projectionMode === '3d') {
                  const centerLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
                  if (geoDistance(coord, centerLonLat) > Math.PI / 2 - 0.02) return null;
                }
                return projection(coord);
              })
              .filter((p): p is [number, number] => Boolean(p && Number.isFinite(p[0]) && Number.isFinite(p[1])));
            if (pts.length < 2) return null;
            const d = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
              .join(' ');
            const headIdx = Math.min(pts.length - 1, Math.floor(flightArc.progress * (pts.length - 1)));
            const headPt = pts[headIdx];
            const tailStart = Math.max(0, headIdx - 8);
            const activeTrailD = pts
              .slice(tailStart, headIdx + 1)
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
              .join(' ');
            const fadeOpacity = flightArc.progress >= 1 ? 0.35 : 0.92;
            return (
              <g data-testid="flight-trajectory-arc" pointerEvents="none" style={{ opacity: fadeOpacity }}>
                <path
                  d={d}
                  fill="none"
                  stroke={isLight ? '#0284C7' : '#38BDF8'}
                  strokeOpacity={0.34}
                  strokeWidth={1.6 * inversePinScale}
                  strokeDasharray={`${5 * inversePinScale} ${4 * inversePinScale}`}
                />
                {activeTrailD && (
                  <path
                    d={activeTrailD}
                    fill="none"
                    stroke={isLight ? '#0369A1' : '#7DD3FC'}
                    strokeWidth={2.8 * inversePinScale}
                    strokeLinecap="round"
                  />
                )}
                {headPt && (
                  <g transform={`translate(${headPt[0]}, ${headPt[1]}) scale(${inversePinScale})`}>
                    <circle r={9} fill={isLight ? '#0284C7' : '#38BDF8'} fillOpacity={0.22} />
                    <circle r={4.2} fill={isLight ? '#0284C7' : '#E0F2FE'} stroke="#22D3EE" strokeWidth={1.4} />
                  </g>
                )}
              </g>
            );
          })()}
        </g>
      </svg>

      {/* Auto-fading Liquid Glass Flight / Teleport Telemetry Indicator */}
      <AnimatePresence>
        {flightArc && (
          <motion.div
            key="flight-telemetry-badge"
            variants={popoverZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            data-testid="flight-telemetry-badge"
            aria-live="polite"
            className="pointer-events-none fixed left-1/2 top-[4.65rem] z-30 -translate-x-1/2 flex items-center gap-2 rounded-full liquid-glass glow-cyan px-3.5 py-1.5 text-xs font-medium text-slate-900 dark:text-cyan-50 shadow-lg"
          >
            <span className="relative flex h-2.5 w-2.5 items-center justify-center" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75 animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-500" />
            </span>
            <span>
              {flightArc.progress < 0.96 ? 'Flying to' : 'Arrived at'}{' '}
              <strong className="font-semibold">{flightArc.label}</strong>
            </span>
            <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300 tabular-nums">
              {flightArc.distanceKm.toLocaleString()} km
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2D Animated 4-Modality Trade & Connectivity Particle Overlay */}
      {projectionMode === '2d' && (
        <ParticleFlowsCanvas
          width={size.width}
          height={size.height}
          projection={projection}
          pan2d={pan2d}
          zoom2d={zoom2d}
          visualTheme={visualTheme}
          particleLayers={particleLayers}
          selectedCorridorId={selectedCorridorId}
        />
      )}

      {/* Subtle quiet interaction hint */}
      {!selectedIso3 && viewVisibility.mapHints && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-20 right-5 z-10 hidden lg:flex items-center gap-2 text-[11px] text-slate-600/85 dark:text-slate-400/75 select-none"
        >
          <span>{projectionMode === '3d' ? 'Drag to rotate globe' : 'Drag to pan'}</span>
          <span>·</span>
          <span>Scroll to zoom</span>
          <span>·</span>
          <span>Press / search · T theme</span>
        </div>
      )}

      {/* Loading overlay while 50m TopoJSON loads */}
      {!features && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-100/75 dark:bg-[#090D16]/75 backdrop-blur-sm">
          <div className="glass-panel rounded-xl px-6 py-4 text-center">
            <div className="mx-auto mb-2.5 h-5 w-5 animate-spin rounded-full border-2 border-cyan-600 dark:border-cyan-400 border-t-transparent" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Loading 50m World Atlas geometry…
            </p>
          </div>
        </div>
      )}

      {/* Smart Hover Tooltip (Floating Frosted Glass with Framer Motion iOS Spring Pop) */}
      <AnimatePresence>
        {hovered && tooltipPos && !isDragging && (
          <motion.div
            key="country-hover-tooltip"
            role="tooltip"
            variants={tooltipPopVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{ left: tooltipPos.left, top: tooltipPos.top }}
            className="pointer-events-none absolute z-40 w-[264px] rounded-xl glass-panel glow-cyan px-3.5 py-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <CountryFlag
                svgUrl={hovered.country.flagSvg}
                pngUrl={hovered.country.flagPng}
                alt={hovered.country.flagAlt}
                iso2={hovered.country.cca2}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {hovered.country.name}
                </div>
                <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                  {hovered.country.africaSubregion ?? hovered.country.subregion}
                  <span aria-hidden="true"> · </span>
                  {hovered.country.capital}
                </div>
              </div>
            </div>

            <div className="mt-2.5 border-t border-slate-900/10 dark:border-white/10 pt-2.5">
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                {activeMetricMeta.label}
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-base font-semibold text-slate-950 dark:text-slate-50 tabular-nums">
                  {formatMetricValue(activeMetric, hoveredMetricPoint?.value)}
                </span>
                {hoveredMetricPoint && (
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    {hoveredMetricPoint.year}
                  </span>
                )}
              </div>
              {hoveredMetricShare !== null && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-emerald-400 transition-[width] duration-200"
                    style={{ width: `${hoveredMetricShare}%` }}
                  />
                </div>
              )}
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                <span>
                  {hoveredRegionRank
                    ? `Rank #${hoveredRegionRank.rank} of ${hoveredRegionRank.total} in ${getRegionLabel(regionFocus)}`
                    : hovered.country.region}
                </span>
                <span className="font-medium text-cyan-700 dark:text-cyan-300">Inspect →</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Weather Disruption Hover Tooltip */}
      <AnimatePresence>
        {hoveredDisruption && !isDragging && (
          <motion.div
            key="weather-hover-tooltip"
            role="tooltip"
            variants={tooltipPopVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{
              left: Math.min(size.width - 284, Math.max(12, hoveredDisruption.x + 16)),
              top: Math.min(size.height - 150, Math.max(12, hoveredDisruption.y - 16)),
            }}
            className="pointer-events-none absolute z-40 w-[268px] rounded-xl glass-panel glow-amber px-3.5 py-3 text-left"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {WEATHER_CATEGORY_META[hoveredDisruption.event.category].label}
              </span>
              <span className="font-mono text-[10.5px]">
                {formatDisruptionAge(hoveredDisruption.event.updatedAt)}
              </span>
            </div>
            <div className="mt-1 font-display text-sm font-semibold leading-snug text-slate-950 dark:text-white">
              {hoveredDisruption.event.title}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span>
                {hoveredDisruption.event.sourceName}
                {hoveredDisruption.event.magnitudeLabel
                  ? ` · ${hoveredDisruption.event.magnitudeLabel}`
                  : ''}
              </span>
              <span className="font-medium text-amber-700 dark:text-amber-300">Inspect →</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
