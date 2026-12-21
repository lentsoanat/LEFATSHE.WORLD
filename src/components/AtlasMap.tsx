import React, {
  forwardRef,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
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
  GLOBAL_ISLAND_NATION_PINS,
  MUTED_WORLD_FILL,
  MUTED_WORLD_STROKE,
  computeIslandHorizonAttenuation,
  getSmallNationPinsForRegion,
} from '../data/africaConstants';
import { tradePartnersFor } from '../data/tradePartners';
import { TradePartnerArcs } from './TradePartnerArcs';
import {
  CONTINENT_BY_ID,
  getCountryCanonicalSubregion,
  getRegionLabel,
  isContinentId,
} from '../data/continents';
import type {
  AtlasCameraState,
  ChoroplethMetricKey,
  CountryMetadata,
  CountryOverviewMetrics,
  FlowCorridor,
  MapParticleLayers,
  MapTypeId,
  MapTypeSubOptions,
  OceanTurmoilEvent,
  ProjectionMode,
  RegionFocus,
  SubregionFilter,
  ViewVisibilityConfig,
  VisualTheme,
  WeatherDisruptionEvent,
} from '../types/atlas';
import { DEFAULT_MAP_TYPE_SUB_OPTIONS } from '../data/mapTypes';
import {
  computeTertileThresholds,
  getMapTypeStyleProfile,
  getMetricNumericValue,
  resolveMapTypeCountryFill,
} from '../utils/mapTypeEngine';
import { AnimatedMetricValue } from './AnimatedMetricValue';
import { MapTypeOverlayLayer } from './MapTypeOverlayLayer';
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
import {
  applyPolarResistance,
  applyZoomRubberBand,
  clampGlobeZoom,
  computeGlobeDragSensitivity,
  computeTouchReleaseVelocity,
  GLOBE_LAT_SOFT_LIMIT,
  GLOBE_ZOOM_MAX,
  GLOBE_ZOOM_MIN,
  isDoubleTapGesture,
  isWithinTapSlop,
  stepGlobeMomentum,
  type PointerInputKind,
  type TouchSample,
} from '../utils/globeTouchPhysics';
import {
  computeCountryFocusStyle,
  computeSmallPinFocusOpacity,
} from '../utils/countryFocusStyle';
import {
  computeOrbit2DFrame,
  computeOrbit3DFrame,
  dampAngleDeg,
  dampScalar,
  resolveOrbitAnchor,
} from '../utils/cinematicOrbit';
import {
  buildFlightArcFrame,
  computeCursorAnchoredPan,
} from '../utils/flightArcMath';
import { interpolateGreatCircleWaypoints } from '../utils/intelligenceUtils';
import { popoverZoomVariants } from '../utils/motionPresets';
import {
  WEATHER_CATEGORY_META,
  formatDisruptionAge,
  haversineKm,
} from '../utils/weatherDisruptions';
import { FastForward, Orbit, Plane, Route, Square } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { captureAtlasViewportScreenshot } from '../utils/viewportCapture';
import { PLANET_ASSEMBLY_DURATION_MS } from '../utils/planetAssembly';
import { CountryFlag } from './CountryFlag';
import { LivingOceanCanvas } from './LivingOceanCanvas';
import { ParticleFlowsCanvas } from './ParticleFlowsCanvas';
import { PhotorealEarthCanvas } from './PhotorealEarthCanvas';
import {
  ProjectionMorphCanvas,
  type MorphFeatureStyle,
  type MorphPinItem,
} from './ProjectionMorphCanvas';
import { GlobeAssemblyCanvas } from './GlobeAssemblyCanvas';
import { SolarSystemIntroCanvas } from './SolarSystemIntroCanvas';
import { ATLAS_NATURAL_SPIN_DEG_PER_SEC } from '../utils/solarSystemIntro';
import {
  featureCountryCcn3,
  isPrimaryAtlasFeature,
} from '../utils/atlasFeatureIds';
import {
  simplifyFeatureForMorph,
  type MorphEndpoint2D,
  type MorphEndpoint3D,
} from '../utils/projectionMorph';
import {
  computeCountryFlyoverZoom2D,
  computeCountryFlyoverZoom3D,
  computeSafeFlyoverCorridor,
} from '../utils/flyoverFraming';
import { detectWebGLCapability } from '../utils/webglSupport';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const ThreeEarthCanvas = lazyWithRetry(() =>
  import('./ThreeEarthCanvas').then((module) => ({ default: module.ThreeEarthCanvas }))
);

function placeOnMap(
  container: HTMLElement | null,
  localLeft: number,
  localTop: number,
  width: number,
  height: number
) {
  const origin = container?.getBoundingClientRect();
  const rawLeft = (origin?.left ?? 0) + localLeft;
  const rawTop = (origin?.top ?? 0) + localTop;
  const viewportWidth = typeof window === 'undefined' ? width : window.innerWidth;
  const viewportHeight = typeof window === 'undefined' ? height : window.innerHeight;
  return {
    left: Math.max(8, Math.min(viewportWidth - width - 8, rawLeft)),
    top: Math.max(8, Math.min(viewportHeight - height - 8, rawTop)),
  };
}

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
  subregion: SubregionFilter;
  projectionMode: ProjectionMode;
  visualTheme: VisualTheme;
  photorealOverlayOpacity: number;
  globeAutoSpin: boolean;
  cinematicFlyover?: boolean;
  drawerOpen?: boolean;
  youtubeFloatingOpen?: boolean;
  leftHudExpanded?: boolean;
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
  activeMapType?: MapTypeId;
  mapSubOptions?: MapTypeSubOptions;
  choroplethScale: ChoroplethScale;
  selectedIso3: string | null;
  compareIso3s: string[];
  zoomCommand: { seq: number; type: 'in' | 'out' | 'reset' };
  onStopAutoSpin?: () => void;
  onStopCinematicFlyover?: () => void;
  onCameraSettled?: () => void;
  onSelectCorridor?: (corridorId: string | null) => void;
  onSelectDisruption?: (event: WeatherDisruptionEvent) => void;
  onSelectCountry: (country: CountryMetadata) => void;
  solarIntroActive?: boolean;
  skipInitialAssembly?: boolean;
  pauseAmbientMotion?: boolean;
  introTargetCountry?: {
    iso3: string;
    ccn3?: string | null;
    name: string;
    lonLat: [number, number] | null;
  } | null;
  onSolarIntroHandoff?: () => void;
  onSolarIntroComplete?: () => void;
  onSolarIntroSkip?: () => void;
  onIntroArrivalComplete?: () => void;
}

// Hoisted once at module scope to avoid regenerating GeoJSON graticule arrays on every 3D rotation frame
const GRATICULE_10_GEO = geoGraticule10();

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

interface CorridorHoverState {
  corridor: FlowCorridor;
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

interface ActiveProjectionMorph {
  seq: number;
  direction: 'folding' | 'flattening';
  startProgress: number;
  endpoint2d: MorphEndpoint2D;
  endpoint3d: MorphEndpoint3D;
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
    cinematicFlyover = false,
    drawerOpen = false,
    youtubeFloatingOpen = false,
    leftHudExpanded = false,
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
    activeMapType = 'choropleth',
    mapSubOptions = DEFAULT_MAP_TYPE_SUB_OPTIONS,
    choroplethScale,
    selectedIso3,
    compareIso3s,
    zoomCommand,
    onStopAutoSpin,
    onStopCinematicFlyover,
    onCameraSettled,
    onSelectCorridor,
    onSelectDisruption,
    onSelectCountry,
    solarIntroActive = false,
    skipInitialAssembly = false,
    pauseAmbientMotion = false,
    introTargetCountry = null,
    onSolarIntroHandoff,
    onSolarIntroComplete,
    onSolarIntroSkip,
    onIntroArrivalComplete,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const threeCaptureRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const [size, setSize] = useState(() =>
    typeof window !== 'undefined'
      ? {
          width: Math.max(320, Math.round(window.innerWidth)),
          height: Math.max(240, Math.round(window.innerHeight)),
        }
      : { width: 1440, height: 860 }
  );
  const [viewportReady, setViewportReady] = useState(false);
  const [polygonLayerVisible, setPolygonLayerVisible] = useState(false);

  // 2D camera state (pan in px relative to default centered projection + zoom multiplier)
  const [zoom2d, setZoom2d] = useState(1);
  const [pan2d, setPan2d] = useState({ x: 0, y: 0 });

  // 3D orthographic rotation [lambda, phi, gamma] and zoom multiplier
  const [rotation3d, setRotation3d] = useState<[number, number, number]>([-19, -2, 0]);
  const [zoom3d, setZoom3d] = useState(1);
  const [webglFallback, setWebglFallback] = useState<boolean>(
    () => !detectWebGLCapability().supported
  );

  const [hovered, setHovered] = useState<HoverState | null>(null);
  const hoveredRef = useRef<HoverState | null>(null);
  hoveredRef.current = hovered;
  const hoverPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const countryTooltipRef = useRef<HTMLDivElement>(null);
  const [hoveredDisruption, setHoveredDisruption] = useState<DisruptionHoverState | null>(null);
  const [hoveredCorridor, setHoveredCorridor] = useState<CorridorHoverState | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isFlying, setIsFlying] = useState(false);
  const [flightArc, setFlightArc] = useState<ActiveFlightArc | null>(null);
  const [morphState, setMorphState] = useState<ActiveProjectionMorph | null>(null);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.projectionTransition = morphState
      ? morphState.direction
      : 'idle';
    return () => {
      delete document.documentElement.dataset.projectionTransition;
    };
  }, [morphState]);
  const [threeMountedOnce, setThreeMountedOnce] = useState<boolean>(
    () => !solarIntroActive && projectionMode === '3d' && detectWebGLCapability().supported
  );
  const [threeReady, setThreeReady] = useState<boolean>(false);
  const [assemblyActive, setAssemblyActive] = useState<boolean>(false);
  const [assemblyFromSolar, setAssemblyFromSolar] = useState<boolean>(false);
  const assemblyPlayedRef = useRef<boolean>(false);
  const assemblyActiveRef = useRef<boolean>(false);
  assemblyActiveRef.current = assemblyActive;
  const assemblyThreeOpacityRef = useRef<number>(0);
  const assemblySvgOpacityRef = useRef<number>(0);

  // Smoothly damped viewport offset for 3D globe so selected country sits cleanly between YouTube & Country Drawer
  const [globeCenterOffset, setGlobeCenterOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const globeCenterOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  globeCenterOffsetRef.current = globeCenterOffset;

  const morphProgressRef = useRef<number>(projectionMode === '3d' ? 1 : 0);
  const morphSeqRef = useRef<number>(0);
  const morphStateRef = useRef<ActiveProjectionMorph | null>(null);
  morphStateRef.current = morphState;
  const threeRevealWrapRef = useRef<HTMLDivElement>(null);
  const prevProjectionModeRef = useRef<ProjectionMode>(projectionMode);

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
  const cinematicFlyoverRef = useRef(cinematicFlyover);
  cinematicFlyoverRef.current = cinematicFlyover;
  const onStopCinematicFlyoverRef = useRef(onStopCinematicFlyover);
  onStopCinematicFlyoverRef.current = onStopCinematicFlyover;
  const onCameraSettledRef = useRef(onCameraSettled);
  onCameraSettledRef.current = onCameraSettled;
  const visualThemeRef = useRef(visualTheme);
  visualThemeRef.current = visualTheme;

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    lastDist: number;
    lastMidX: number;
    lastMidY: number;
  }>({
    active: false,
    lastDist: 0,
    lastMidX: 0,
    lastMidY: 0,
  });

  const computeCountryTooltipCoords = useCallback((x: number, y: number) => {
    const curSize = sizeRef.current;
    const tipWidth = 264;
    const tipHeight = 128;
    const offset = 16;
    const left =
      x + offset + tipWidth > curSize.width - 12
        ? Math.max(12, x - tipWidth - offset)
        : x + offset;
    const top =
      y + offset + tipHeight > curSize.height - 12
        ? Math.max(64, y - tipHeight - offset)
        : Math.max(64, y + offset);
    return placeOnMap(containerRef.current, left, top, 274, 160);
  }, []);

  const updateCountryHover = useCallback(
    (country: CountryMetadata, clientX: number, clientY: number, pointerType?: string) => {
      if (pointerType === 'touch' || dragRef.current.active || pinchRef.current.active) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      hoverPosRef.current = { x, y };
      if (hoveredRef.current?.country.cca3 === country.cca3) {
        if (countryTooltipRef.current) {
          const placed = computeCountryTooltipCoords(x, y);
          countryTooltipRef.current.style.left = `${placed.left}px`;
          countryTooltipRef.current.style.top = `${placed.top}px`;
        }
        return;
      }
      setHovered({ country, x, y });
    },
    [computeCountryTooltipCoords]
  );

  const pendingBookmarkCameraRef = useRef<{ camera: AtlasCameraState; label?: string } | null>(null);
  const suppressAutoCameraUntilRef = useRef<number>(0);

  const lastFocalCoordsRef = useRef<[number, number]>(DEFAULT_AFRICA_CENTER);
  const flyAnimRef = useRef<{ cancel: () => void } | null>(null);
  const fly2dRafRef = useRef<number | null>(null);
  const fly3dRafRef = useRef<number | null>(null);
  const flyTargetSnapRef = useRef<(() => void) | null>(null);
  const flightFadeTimerRef = useRef<number | null>(null);
  const selectedContourRef = useRef<SVGPathElement>(null);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    pointerId: number | null;
    pointerType: PointerInputKind;
    startX: number;
    startY: number;
    anchorX: number;
    anchorY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    samples: TouchSample[];
    startPanX: number;
    startPanY: number;
    startRot: [number, number, number];
  }>({
    active: false,
    moved: false,
    pointerId: null,
    pointerType: 'mouse',
    startX: 0,
    startY: 0,
    anchorX: 0,
    anchorY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
    samples: [],
    startPanX: 0,
    startPanY: 0,
    startRot: [-19, -2, 0],
  });

  // Coalesce high-frequency 120Hz mobile touchmove / pinch updates to 1 React commit per vsync frame
  const dragCommitRafRef = useRef<number | null>(null);
  const pendingDragCommitRef = useRef<{
    pan2d?: { x: number; y: number };
    zoom2d?: number;
    rotation3d?: [number, number, number];
    zoom3d?: number;
  }>({});
  const lastTouchTapRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const suppressNextDblClickUntilRef = useRef<number>(0);

  const flushDragCommit = useCallback(() => {
    if (dragCommitRafRef.current !== null) {
      cancelAnimationFrame(dragCommitRafRef.current);
      dragCommitRafRef.current = null;
    }
    const pending = pendingDragCommitRef.current;
    if (pending.zoom2d !== undefined) {
      setZoom2d(pending.zoom2d);
      pending.zoom2d = undefined;
    }
    if (pending.pan2d !== undefined) {
      setPan2d(pending.pan2d);
      pending.pan2d = undefined;
    }
    if (pending.zoom3d !== undefined) {
      setZoom3d(pending.zoom3d);
      pending.zoom3d = undefined;
    }
    if (pending.rotation3d !== undefined) {
      setRotation3d(pending.rotation3d);
      pending.rotation3d = undefined;
    }
  }, []);

  const scheduleDragCommit = useCallback(() => {
    if (dragCommitRafRef.current !== null) return;
    dragCommitRafRef.current = requestAnimationFrame(() => {
      dragCommitRafRef.current = null;
      const pending = pendingDragCommitRef.current;
      if (pending.zoom2d !== undefined) {
        setZoom2d(pending.zoom2d);
        pending.zoom2d = undefined;
      }
      if (pending.pan2d !== undefined) {
        setPan2d(pending.pan2d);
        pending.pan2d = undefined;
      }
      if (pending.zoom3d !== undefined) {
        setZoom3d(pending.zoom3d);
        pending.zoom3d = undefined;
      }
      if (pending.rotation3d !== undefined) {
        setRotation3d(pending.rotation3d);
        pending.rotation3d = undefined;
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (dragCommitRafRef.current !== null) {
        cancelAnimationFrame(dragCommitRafRef.current);
        dragCommitRafRef.current = null;
      }
    };
  }, []);

  // Smooth spring-damped cursor-anchored zoom & drag release inertia loop
  const smoothLoopRafRef = useRef<number | null>(null);
  const smoothTargetZoom2dRef = useRef<number | null>(null);
  const smoothTargetPan2dRef = useRef<{ x: number; y: number } | null>(null);
  const smoothTargetZoom3dRef = useRef<number | null>(null);
  const inertiaVelRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const inertiaPointerTypeRef = useRef<PointerInputKind>('touch');
  const smoothLastTsRef = useRef<number>(0);

  const isLight = visualTheme === 'light';
  const isPhotoreal = visualTheme === 'photoreal';

  // Measure container cleanly (rAF-coalesced so rapid window resizes never cause layout storms)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let resizeRaf = 0;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportReady(true);
        setSize((prev) =>
          Math.abs(prev.width - rect.width) < 0.5 && Math.abs(prev.height - rect.height) < 0.5
            ? prev
            : { width: rect.width, height: rect.height }
        );
      }
    };
    const scheduleMeasure = () => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        measure();
      });
    };
    measure();
    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(el);
    return () => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      ro.disconnect();
    };
  }, []);

  // Gentle orbital auto-spin in 3D Globe mode (paused while intro, assembling, or folding/flattening)
  useEffect(() => {
    if (
      projectionMode !== '3d' ||
      !globeAutoSpin ||
      cinematicFlyover ||
      isDragging ||
      selectedIso3 ||
      morphState ||
      assemblyActive ||
      solarIntroActive
    )
      return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const isSoftwareGl = detectWebGLCapability().isSoftwareGl;
    const minStepMs = isSoftwareGl ? 1400 : 0;
    const maxDtMs = isSoftwareGl ? 700 : 80;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(maxDtMs, Math.max(4, now - lastTime));
      lastTime = now;
      setRotation3d(([lambda, phi, gamma]) => [
        lambda + (dt / 1000) * ATLAS_NATURAL_SPIN_DEG_PER_SEC,
        phi,
        gamma,
      ]);
      if (minStepMs > 0) {
        timerId = window.setTimeout(() => tick(performance.now()), minStepMs);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    if (minStepMs > 0) {
      timerId = window.setTimeout(() => tick(performance.now()), minStepMs);
    } else {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [
    projectionMode,
    globeAutoSpin,
    cinematicFlyover,
    isDragging,
    selectedIso3,
    morphState,
    assemblyActive,
    solarIntroActive,
  ]);

  const stopSmoothCameraLoop = useCallback(() => {
    if (smoothLoopRafRef.current !== null) {
      cancelAnimationFrame(smoothLoopRafRef.current);
      smoothLoopRafRef.current = null;
    }
    if (dragCommitRafRef.current !== null) {
      cancelAnimationFrame(dragCommitRafRef.current);
      dragCommitRafRef.current = null;
    }
    smoothTargetZoom2dRef.current = null;
    smoothTargetPan2dRef.current = null;
    smoothTargetZoom3dRef.current = null;
    inertiaVelRef.current = { x: 0, y: 0 };
  }, []);

  const ensureSmoothCameraLoop = useCallback(() => {
    if (smoothLoopRafRef.current !== null) return;
    smoothLastTsRef.current = performance.now();

    const tick = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        smoothLoopRafRef.current = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(48, Math.max(4, now - smoothLastTsRef.current));
      smoothLastTsRef.current = now;
      const zoomAlpha = 1 - Math.exp(-dt * 0.0165);
      let keepRunning = false;

      if (smoothTargetZoom2dRef.current !== null) {
        const target = smoothTargetZoom2dRef.current;
        const cur = zoom2dRef.current;
        const diff = target - cur;
        if (Math.abs(diff) < 0.0018) {
          zoom2dRef.current = target;
          setZoom2d(target);
          smoothTargetZoom2dRef.current = null;
        } else {
          const next = cur + diff * zoomAlpha;
          zoom2dRef.current = next;
          setZoom2d(next);
          keepRunning = true;
        }
      }

      if (smoothTargetPan2dRef.current !== null) {
        const targetPan = smoothTargetPan2dRef.current;
        const curPan = pan2dRef.current;
        const dx = targetPan.x - curPan.x;
        const dy = targetPan.y - curPan.y;
        if (Math.hypot(dx, dy) < 0.35) {
          pan2dRef.current = targetPan;
          setPan2d(targetPan);
          smoothTargetPan2dRef.current = null;
        } else {
          const nextPan = {
            x: curPan.x + dx * zoomAlpha,
            y: curPan.y + dy * zoomAlpha,
          };
          pan2dRef.current = nextPan;
          setPan2d(nextPan);
          keepRunning = true;
        }
      }

      if (smoothTargetZoom3dRef.current !== null) {
        const target = smoothTargetZoom3dRef.current;
        const cur = zoom3dRef.current;
        const diff = target - cur;
        if (Math.abs(diff) < 0.0018) {
          zoom3dRef.current = target;
          setZoom3d(target);
          smoothTargetZoom3dRef.current = null;
        } else {
          const next = cur + diff * zoomAlpha;
          zoom3dRef.current = next;
          setZoom3d(next);
          keepRunning = true;
        }
      }

      const vel = inertiaVelRef.current;
      const is3dMode = projectionModeRef.current === '3d';
      const needsPolarRebound =
        is3dMode && Math.abs(rotation3dRef.current[1]) > GLOBE_LAT_SOFT_LIMIT + 0.06;
      const hasVelocity = Math.hypot(vel.x, vel.y) > 0.011;

      if (!dragRef.current.active && (hasVelocity || needsPolarRebound)) {
        if (!is3dMode) {
          const tau2d = inertiaPointerTypeRef.current === 'touch' ? 320 : 210;
          const decay2d = Math.exp(-dt / tau2d);
          const effDt2d = tau2d * (1 - decay2d);
          const nextX = pan2dRef.current.x + vel.x * effDt2d;
          const nextY = pan2dRef.current.y + vel.y * effDt2d;
          pan2dRef.current = { x: nextX, y: nextY };
          setPan2d({ x: nextX, y: nextY });
          vel.x *= decay2d;
          vel.y *= decay2d;
          if (Math.hypot(vel.x, vel.y) > 0.012) {
            keepRunning = true;
          } else {
            vel.x = 0;
            vel.y = 0;
          }
        } else {
          const step = stepGlobeMomentum({
            rotation: rotation3dRef.current,
            velocityPxPerMs: vel,
            dtMs: dt,
            viewportWidth: sizeRef.current.width,
            viewportHeight: sizeRef.current.height,
            zoom3d: zoom3dRef.current,
            pointerType: inertiaPointerTypeRef.current,
          });
          rotation3dRef.current = step.rotation;
          setRotation3d(step.rotation);
          vel.x = step.velocityPxPerMs.x;
          vel.y = step.velocityPxPerMs.y;
          if (step.active) {
            keepRunning = true;
          }
        }
      }

      if (keepRunning) {
        smoothLoopRafRef.current = requestAnimationFrame(tick);
      } else {
        smoothLoopRafRef.current = null;
        onCameraSettledRef.current?.();
      }
    };

    smoothLoopRafRef.current = requestAnimationFrame(tick);
  }, []);

  // Smoothly return to centered framing when closing a focused country in 2D (without wiping manual pan/zoom on resize)
  const prevSelectedIso3Ref = useRef<string | null>(selectedIso3);
  useEffect(() => {
    const wasSelected = prevSelectedIso3Ref.current;
    prevSelectedIso3Ref.current = selectedIso3;
    if (wasSelected && !selectedIso3 && projectionMode === '2d' && !cinematicFlyover && !morphStateRef.current) {
      if (
        pendingBookmarkCameraRef.current ||
        performance.now() < suppressAutoCameraUntilRef.current
      ) {
        return;
      }
      smoothTargetZoom2dRef.current = 1;
      smoothTargetPan2dRef.current = { x: 0, y: 0 };
      ensureSmoothCameraLoop();
    }
  }, [selectedIso3, projectionMode, cinematicFlyover, ensureSmoothCameraLoop]);

  const cancelFlyAnimation = useCallback(() => {
    stopSmoothCameraLoop();
    if (flyAnimRef.current) {
      flyAnimRef.current.cancel();
      flyAnimRef.current = null;
    }
    if (fly2dRafRef.current !== null) {
      cancelAnimationFrame(fly2dRafRef.current);
      fly2dRafRef.current = null;
    }
    if (fly3dRafRef.current !== null) {
      cancelAnimationFrame(fly3dRafRef.current);
      fly3dRafRef.current = null;
    }
    flyTargetSnapRef.current = null;
    if (flightFadeTimerRef.current !== null) {
      window.clearTimeout(flightFadeTimerRef.current);
      flightFadeTimerRef.current = null;
    }
    setIsFlying(false);
  }, [stopSmoothCameraLoop]);

  const handleSkipFlight = useCallback(() => {
    const snap = flyTargetSnapRef.current;
    cancelFlyAnimation();
    snap?.();
    setFlightArc(null);
  }, [cancelFlyAnimation]);

  // Cinematic Parabolic 2D Flight / Teleport camera transition with altitude swoop & elevated aircraft trail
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

      const originCoords = lastFocalCoordsRef.current;
      const geoKm = destCoords ? haversineKm(originCoords, destCoords) : 0;
      const showArc = Boolean(destCoords && geoKm > 150);

      if (prefersReduced || (panDist < 4 && zoomDist < 0.03 && !showArc)) {
        setZoom2d(targetZoom);
        setPan2d({ x: targetPanX, y: targetPanY });
        if (destCoords) lastFocalCoordsRef.current = destCoords;
        return;
      }

      // Parabolic altitude dip: pull out smoothly during long hops so the map glides like aerial flight
      const geoFactor = Math.min(1, geoKm / 9000);
      const dipStrength = Math.min(
        0.42,
        Math.max((panDist / Math.max(420, size.width)) * 0.48, showArc ? 0.14 + geoFactor * 0.16 : 0)
      );
      const duration = Math.round(
        Math.min(1240, Math.max(showArc ? 860 : 580, 540 + panDist * 0.48 + (showArc ? geoFactor * 360 : 0)))
      );
      const startTime = performance.now();
      setIsFlying(true);

      if (showArc && destCoords) {
        setFlightArc({
          from: originCoords,
          to: destCoords,
          label: destLabel || 'Destination',
          distanceKm: Math.round(geoKm),
          progress: 0.01,
        });
      }

      flyTargetSnapRef.current = () => {
        zoom2dRef.current = targetZoom;
        pan2dRef.current = { x: targetPanX, y: targetPanY };
        setZoom2d(targetZoom);
        setPan2d({ x: targetPanX, y: targetPanY });
        if (destCoords) lastFocalCoordsRef.current = destCoords;
      };

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        // Smooth quartic-quintic ease-in-out for weightless aerial glide
        const t =
          rawT < 0.5
            ? 8 * rawT * rawT * rawT * rawT
            : 1 - Math.pow(-2 * rawT + 2, 4) / 2;

        const baseZoom = startZoom + (targetZoom - startZoom) * t;
        const altitudeFactor = 1 - Math.sin(rawT * Math.PI) * dipStrength;
        const curZoom = Math.max(0.65, baseZoom * altitudeFactor);
        const curPanX = startPanX + (targetPanX - startPanX) * t;
        const curPanY = startPanY + (targetPanY - startPanY) * t;

        zoom2dRef.current = curZoom;
        pan2dRef.current = { x: curPanX, y: curPanY };
        setZoom2d(curZoom);
        setPan2d({ x: curPanX, y: curPanY });

        if (showArc && destCoords) {
          setFlightArc({
            from: originCoords,
            to: destCoords,
            label: destLabel || 'Destination',
            distanceKm: Math.round(geoKm),
            progress: t,
          });
        }

        if (rawT < 1) {
          fly2dRafRef.current = requestAnimationFrame(step);
        } else {
          fly2dRafRef.current = null;
          flyTargetSnapRef.current = null;
          zoom2dRef.current = targetZoom;
          pan2dRef.current = { x: targetPanX, y: targetPanY };
          setZoom2d(targetZoom);
          setPan2d({ x: targetPanX, y: targetPanY });
          setIsFlying(false);
          if (destCoords) lastFocalCoordsRef.current = destCoords;
          onCameraSettledRef.current?.();
          if (showArc) {
            flightFadeTimerRef.current = window.setTimeout(() => {
              setFlightArc(null);
            }, 680);
          }
        }
      };

      fly2dRafRef.current = requestAnimationFrame(step);
    },
    [cancelFlyAnimation, size.width]
  );

  // Pure 60fps 3D globe orbital flight with mid-arc altitude swoop & continuous great-circle trail
  const animateGlobeTo = useCallback(
    (
      targetLambda: number,
      targetPhi: number,
      targetZoom: number,
      duration = 760,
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

      if (prefersReduced || alreadyAtTarget || detectWebGLCapability().isSoftwareGl) {
        rotation3dRef.current = [targetLambda, targetPhi, 0];
        zoom3dRef.current = targetZoom;
        setRotation3d([targetLambda, targetPhi, 0]);
        setZoom3d(targetZoom);
        lastFocalCoordsRef.current = destCoords;
        onCameraSettledRef.current?.();
        return;
      }

      const geoKm = haversineKm(originCoords, destCoords);
      const showArc = geoKm > 200;
      const orbitalDip = Math.min(0.28, angularDist * 0.0025);
      const totalDuration = Math.max(duration, Math.min(1140, 580 + angularDist * 3.4));
      const startTime = performance.now();
      setIsFlying(true);

      flyTargetSnapRef.current = () => {
        rotation3dRef.current = [targetLambda, targetPhi, 0];
        zoom3dRef.current = targetZoom;
        setRotation3d([targetLambda, targetPhi, 0]);
        setZoom3d(targetZoom);
        lastFocalCoordsRef.current = destCoords;
      };

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / totalDuration);
        const p =
          rawT < 0.5
            ? 8 * rawT * rawT * rawT * rawT
            : 1 - Math.pow(-2 * rawT + 2, 4) / 2;

        const curLambda = startLambda + deltaLambda * p;
        const curPhi = startPhi + (targetPhi - startPhi) * p;
        const baseZoom = startZoom + (targetZoom - startZoom) * p;
        const swoopZoom = Math.max(0.7, baseZoom * (1 - Math.sin(rawT * Math.PI) * orbitalDip));

        rotation3dRef.current = [curLambda, curPhi, 0];
        zoom3dRef.current = swoopZoom;
        setRotation3d([curLambda, curPhi, 0]);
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

        if (rawT < 1) {
          fly3dRafRef.current = requestAnimationFrame(step);
        } else {
          fly3dRafRef.current = null;
          flyTargetSnapRef.current = null;
          rotation3dRef.current = [targetLambda, targetPhi, 0];
          zoom3dRef.current = targetZoom;
          setRotation3d([targetLambda, targetPhi, 0]);
          setZoom3d(targetZoom);
          setIsFlying(false);
          lastFocalCoordsRef.current = destCoords;
          onCameraSettledRef.current?.();
          if (showArc) {
            flightFadeTimerRef.current = window.setTimeout(() => {
              setFlightArc(null);
            }, 640);
          }
        }
      };

      fly3dRafRef.current = requestAnimationFrame(step);
    },
    [cancelFlyAnimation]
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
          setRotation3d([lam, phi, 0]);
          setZoom3d(z);
          lastFocalCoordsRef.current = targetCenter;
        }
      } else {
        if (animated) {
          animateMap2dTo(1, 0, 0, targetCenter, getRegionLabel(regionFocus));
        } else {
          setZoom2d(1);
          setPan2d({ x: 0, y: 0 });
          lastFocalCoordsRef.current = targetCenter;
        }
      }
    },
    [regionFocus, projectionMode, cancelFlyAnimation, animateGlobeTo, animateMap2dTo]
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
        const clampedZoom = Math.max(0.28, Math.min(7, camera.zoom2d));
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
    if (regionChanged) {
      // Cancel any in-flight fold/flatten morph if user switches continent mid-morph
      if (morphStateRef.current) {
        setMorphState(null);
        morphProgressRef.current = projectionModeRef.current === '3d' ? 1 : 0;
      }
      if (!solarIntroActive && !assemblyActiveRef.current && !introTargetCountry) {
        resetCamera(true);
      }
    }
  }, [regionFocus, resetCamera, applyCameraNow, solarIntroActive, introTargetCountry]);

  // Respond to external zoom buttons with smooth spring easing
  useEffect(() => {
    if (zoomCommand.seq === 0) return;
    if (cinematicFlyoverRef.current) {
      onStopCinematicFlyoverRef.current?.();
    }
    if (zoomCommand.type === 'reset') {
      resetCamera(true);
      return;
    }
    const factor = zoomCommand.type === 'in' ? 1.32 : 1 / 1.32;
    if (projectionMode === '2d') {
      const base = smoothTargetZoom2dRef.current ?? zoom2dRef.current;
      smoothTargetZoom2dRef.current = Math.max(0.28, Math.min(7, base * factor));
      smoothTargetPan2dRef.current = null;
      ensureSmoothCameraLoop();
    } else {
      if (fly3dRafRef.current !== null) {
        cancelAnimationFrame(fly3dRafRef.current);
        fly3dRafRef.current = null;
      }
      const base = smoothTargetZoom3dRef.current ?? zoom3dRef.current;
      smoothTargetZoom3dRef.current = Math.max(0.65, Math.min(4.5, base * factor));
      ensureSmoothCameraLoop();
    }
  }, [zoomCommand, projectionMode, resetCamera, ensureSmoothCameraLoop]);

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
      if (!isPrimaryAtlasFeature(f)) continue;
      const id = normalizeNumericId(f.id as string | number | undefined);
      if (!id || !/^\d{3}$/.test(id)) continue;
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
    const smallPin = GLOBAL_ISLAND_NATION_PINS.find((p) => p.iso3 === selectedIso3);
    return smallPin?.coordinates ?? centroidByCcn3[country.ccn3] ?? null;
  }, [selectedIso3, countriesByIso3, centroidByCcn3]);
  const selectedCoordsRef = useRef<[number, number] | null>(selectedCoords);
  selectedCoordsRef.current = selectedCoords;

  const selectedGeoFeature = useMemo(() => {
    if (!selectedIso3 || !features) return null;
    const country = countriesByIso3[selectedIso3];
    if (!country) return null;
    return (
      features.features.find(
        (f) =>
          isPrimaryAtlasFeature(f) &&
          normalizeNumericId(f.id as string | number | undefined) === country.ccn3
      ) ?? null
    );
  }, [selectedIso3, features, countriesByIso3]);
  const selectedGeoFeatureRef = useRef<Feature<Geometry, WorldFeatureProperties> | null>(
    selectedGeoFeature
  );
  selectedGeoFeatureRef.current = selectedGeoFeature;

  const safeCorridor = useMemo(
    () =>
      computeSafeFlyoverCorridor({
        viewportWidth: size.width,
        viewportHeight: size.height,
        drawerOpen: drawerOpen || Boolean(selectedIso3),
        youtubeFloatingOpen,
        leftHudExpanded,
      }),
    [size.width, size.height, drawerOpen, selectedIso3, youtubeFloatingOpen, leftHudExpanded]
  );
  const safeCorridorRef = useRef(safeCorridor);
  safeCorridorRef.current = safeCorridor;

  // Smoothly slide the 3D globe center into the open corridor between YouTube & Country Profile Drawer
  useEffect(() => {
    const shouldShift =
      projectionMode === '3d' &&
      Boolean(selectedIso3) &&
      (drawerOpen || youtubeFloatingOpen || cinematicFlyover);
    const targetX = shouldShift ? safeCorridor.offsetX : 0;
    const targetY = shouldShift ? safeCorridor.offsetY : 0;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      globeCenterOffsetRef.current = { x: targetX, y: targetY };
      setGlobeCenterOffset({ x: targetX, y: targetY });
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    const step = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const cur = globeCenterOffsetRef.current;
      const nextX = dampScalar(cur.x, targetX, 6.2, dtSec);
      const nextY = dampScalar(cur.y, targetY, 6.2, dtSec);
      if (Math.hypot(targetX - nextX, targetY - nextY) < 0.4) {
        globeCenterOffsetRef.current = { x: targetX, y: targetY };
        setGlobeCenterOffset({ x: targetX, y: targetY });
        return;
      }
      globeCenterOffsetRef.current = { x: nextX, y: nextY };
      setGlobeCenterOffset({ x: nextX, y: nextY });
      rafId = requestAnimationFrame(step);
    };

    if (Math.hypot(targetX - globeCenterOffsetRef.current.x, targetY - globeCenterOffsetRef.current.y) >= 0.4) {
      rafId = requestAnimationFrame(step);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    projectionMode,
    selectedIso3,
    drawerOpen,
    youtubeFloatingOpen,
    cinematicFlyover,
    safeCorridor.offsetX,
    safeCorridor.offsetY,
  ]);

  // Smooth 2D <-> 3D folding/flattening morph transition whenever projectionMode toggles.
  // Committed synchronously in useLayoutEffect BEFORE paint to eliminate any 1-frame snap/flash.
  useLayoutEffect(() => {
    const prevMode = prevProjectionModeRef.current;
    if (prevMode === projectionMode) return;
    prevProjectionModeRef.current = projectionMode;

    if (assemblyActiveRef.current) {
      assemblyPlayedRef.current = true;
      setAssemblyActive(false);
    }

    cancelFlyAnimation();
    setFlightArc(null);
    setHovered(null);
    setHoveredCorridor(null);
    setHoveredDisruption(null);

    const curSize = sizeRef.current;
    const curRegion = regionFocusRef.current;
    const continentMeta = isContinentId(curRegion) ? CONTINENT_BY_ID[curRegion] : null;
    const center2d: [number, number] = continentMeta
      ? continentMeta.center2d
      : DEFAULT_GLOBAL_CENTER;
    const baseScale2d = continentMeta
      ? Math.min(curSize.width, curSize.height) * continentMeta.scale2dFactor
      : Math.min(curSize.width / 5.4, curSize.height / 2.85);
    const baseTranslate2d: [number, number] = [curSize.width * 0.52, curSize.height * 0.51];
    const baseRadius3d = Math.min(curSize.width, curSize.height) * 0.4;
    const translate3d: [number, number] = [
      curSize.width * 0.5 + globeCenterOffsetRef.current.x,
      curSize.height * 0.5 * 1.01 + globeCenterOffsetRef.current.y,
    ];

    const curSelectedCoords = selectedCoordsRef.current;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Suppress competing selected-country / unmount camera auto-resets during morph
    suppressAutoCameraUntilRef.current = performance.now() + 1150;

    // If user reversed direction mid-morph, reuse existing endpoints for a zero-jump turnaround!
    const activeMorph = morphStateRef.current;
    if (activeMorph && !prefersReduced && features) {
      morphSeqRef.current += 1;
      setMorphState({
        seq: morphSeqRef.current,
        direction: projectionMode === '3d' ? 'folding' : 'flattening',
        startProgress: morphProgressRef.current,
        endpoint2d: activeMorph.endpoint2d,
        endpoint3d: activeMorph.endpoint3d,
      });
      return;
    }

    const pendingBookmark = pendingBookmarkCameraRef.current;
    const bookmarkMatchesMode =
      pendingBookmark && pendingBookmark.camera.projectionMode === projectionMode
        ? pendingBookmark
        : null;
    if (bookmarkMatchesMode) {
      pendingBookmarkCameraRef.current = null;
    }

    if (projectionMode === '3d') {
      const targetRot: [number, number, number] = bookmarkMatchesMode
        ? [...bookmarkMatchesMode.camera.rotation3d] as [number, number, number]
        : curSelectedCoords
          ? [-curSelectedCoords[0], -curSelectedCoords[1], 0]
          : continentMeta
            ? [continentMeta.rotation3d[0], continentMeta.rotation3d[1], 0]
            : [-15, -15, 0];
      const targetZoom3d = bookmarkMatchesMode
        ? Math.max(0.65, Math.min(4.5, bookmarkMatchesMode.camera.zoom3d))
        : curSelectedCoords
          ? Math.max(1.38, continentMeta?.zoom3d ?? 1.15)
          : continentMeta
            ? continentMeta.zoom3d
            : 0.95;

      const endpoint2d: MorphEndpoint2D = {
        centerLonLat: center2d,
        baseScale: baseScale2d,
        baseTranslate: baseTranslate2d,
        pan2d: { ...pan2dRef.current },
        zoom2d: zoom2dRef.current,
        viewportWidth: curSize.width,
        viewportHeight: curSize.height,
      };
      const endpoint3d: MorphEndpoint3D = {
        rotation3d: targetRot,
        zoom3d: targetZoom3d,
        baseRadius: baseRadius3d,
        translate: translate3d,
      };

      // Lock 3D globe state to exact destination so ThreeEarthCanvas aligns 1:1 as it blooms through
      rotation3dRef.current = targetRot;
      zoom3dRef.current = targetZoom3d;
      setRotation3d(targetRot);
      setZoom3d(targetZoom3d);
      lastFocalCoordsRef.current = [-targetRot[0], -targetRot[1]];

      if (prefersReduced || !features) {
        morphProgressRef.current = 1;
        setMorphState(null);
        return;
      }

      morphSeqRef.current += 1;
      morphProgressRef.current = 0;
      setMorphState({
        seq: morphSeqRef.current,
        direction: 'folding',
        startProgress: 0,
        endpoint2d,
        endpoint3d,
      });
    } else {
      // Unfolding 3D -> 2D: start from current live 3D rotation & zoom, flatten into target 2D pose
      const endpoint3d: MorphEndpoint3D = {
        rotation3d: [...rotation3dRef.current] as [number, number, number],
        zoom3d: zoom3dRef.current,
        baseRadius: baseRadius3d,
        translate: translate3d,
      };

      let targetZoom2d = 1;
      let targetPan2d = { x: 0, y: 0 };
      if (bookmarkMatchesMode) {
        targetZoom2d = Math.max(0.28, Math.min(7, bookmarkMatchesMode.camera.zoom2d));
        targetPan2d = {
          x: bookmarkMatchesMode.camera.pan2dNorm.x * curSize.width,
          y: bookmarkMatchesMode.camera.pan2dNorm.y * curSize.height,
        };
      } else if (curSelectedCoords) {
        const baseProj = geoNaturalEarth1()
          .center(center2d)
          .scale(baseScale2d)
          .translate(baseTranslate2d);
        const projected = baseProj(curSelectedCoords);
        if (projected && Number.isFinite(projected[0]) && Number.isFinite(projected[1])) {
          targetZoom2d = continentMeta ? 1.58 : 2.15;
          const desiredScreenX =
            curSize.width >= 1024 ? curSize.width * 0.36 : curSize.width * 0.5;
          const desiredScreenY = curSize.height * 0.49;
          targetPan2d = {
            x: desiredScreenX - (curSize.width * 0.5 + (projected[0] - curSize.width * 0.5) * targetZoom2d),
            y: desiredScreenY - (curSize.height * 0.5 + (projected[1] - curSize.height * 0.5) * targetZoom2d),
          };
        }
      }

      const endpoint2d: MorphEndpoint2D = {
        centerLonLat: center2d,
        baseScale: baseScale2d,
        baseTranslate: baseTranslate2d,
        pan2d: targetPan2d,
        zoom2d: targetZoom2d,
        viewportWidth: curSize.width,
        viewportHeight: curSize.height,
      };

      pan2dRef.current = targetPan2d;
      zoom2dRef.current = targetZoom2d;
      setPan2d(targetPan2d);
      setZoom2d(targetZoom2d);
      lastFocalCoordsRef.current = curSelectedCoords ?? center2d;

      if (prefersReduced || !features) {
        morphProgressRef.current = 0;
        setMorphState(null);
        return;
      }

      morphSeqRef.current += 1;
      morphProgressRef.current = 1;
      setMorphState({
        seq: morphSeqRef.current,
        direction: 'flattening',
        startProgress: 1,
        endpoint2d,
        endpoint3d,
      });
    }
  }, [projectionMode, features, webglFallback, cancelFlyAnimation]);

  // Resolve focal anchor for Cinematic Fly-Over (selected country -> active subregion -> continent -> global)
  const orbitAnchor = useMemo(
    () =>
      resolveOrbitAnchor({
        selectedIso3,
        selectedCoords,
        countriesByIso3,
        regionFocus,
        subregion,
        centroidByCcn3,
      }),
    [selectedIso3, selectedCoords, countriesByIso3, regionFocus, subregion, centroidByCcn3]
  );
  const orbitAnchorRef = useRef(orbitAnchor);
  orbitAnchorRef.current = orbitAnchor;

  // Smooth continuous Cinematic Fly-Over orbit loop in both 3D Globe and 2D Atlas modes
  useEffect(() => {
    if (!cinematicFlyover || isDragging) return;
    cancelFlyAnimation();
    setFlightArc(null);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const anchor = orbitAnchorRef.current;
      const curCorridor = safeCorridorRef.current;
      const curFeat = selectedGeoFeatureRef.current;
      if (projectionMode === '3d') {
        const baseRadius = Math.min(sizeRef.current.width, sizeRef.current.height) * 0.4;
        const preferredZoom =
          anchor.scope === 'country'
            ? computeCountryFlyoverZoom3D({ feature: curFeat, corridor: curCorridor, baseRadius })
            : undefined;
        const frame = computeOrbit3DFrame({
          anchor: anchor.coordinates,
          elapsedSec: 0,
          scope: anchor.scope,
          regionFocus: regionFocusRef.current,
          preferredZoom,
          tightOrbit: anchor.scope === 'country' && curCorridor.isConstrained,
        });
        rotation3dRef.current = frame.rotation;
        zoom3dRef.current = frame.zoom;
        setRotation3d(frame.rotation);
        setZoom3d(frame.zoom);
      } else {
        const curRegion = regionFocusRef.current;
        const continentMeta = isContinentId(curRegion) ? CONTINENT_BY_ID[curRegion] : null;
        const curSize = sizeRef.current;
        const baseScale = continentMeta
          ? Math.min(curSize.width, curSize.height) * continentMeta.scale2dFactor
          : Math.min(curSize.width / 5.4, curSize.height / 2.85);
        const baseProj = geoNaturalEarth1()
          .center(continentMeta ? continentMeta.center2d : DEFAULT_GLOBAL_CENTER)
          .scale(baseScale)
          .translate([curSize.width * 0.52, curSize.height * 0.51]);
        const projected = baseProj(anchor.coordinates);
        if (projected && Number.isFinite(projected[0]) && Number.isFinite(projected[1])) {
          const preferredZoom =
            anchor.scope === 'country'
              ? computeCountryFlyoverZoom2D({
                  feature: curFeat,
                  corridor: curCorridor,
                  baseScale2d: baseScale,
                })
              : undefined;
          const frame = computeOrbit2DFrame({
            anchorScreen: [projected[0], projected[1]],
            viewportWidth: curSize.width,
            viewportHeight: curSize.height,
            elapsedSec: 0,
            scope: anchor.scope,
            regionFocus: curRegion,
            targetCenterX: anchor.scope === 'country' ? curCorridor.safeCenterX : undefined,
            targetCenterY: anchor.scope === 'country' ? curCorridor.safeCenterY : undefined,
            preferredZoom,
            tightOrbit: anchor.scope === 'country' && curCorridor.isConstrained,
          });
          pan2dRef.current = frame.pan;
          zoom2dRef.current = frame.zoom;
          setPan2d(frame.pan);
          setZoom2d(frame.zoom);
        }
      }
      lastFocalCoordsRef.current = anchor.coordinates;
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let elapsedSec = 0;

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      elapsedSec += dtSec;

      const anchor = orbitAnchorRef.current;
      const curRegion = regionFocusRef.current;
      const curCorridor = safeCorridorRef.current;
      const curFeat = selectedGeoFeatureRef.current;
      const dampRate = 3.4;

      if (projectionMode === '3d') {
        const baseRadius = Math.min(sizeRef.current.width, sizeRef.current.height) * 0.4;
        const preferredZoom =
          anchor.scope === 'country'
            ? computeCountryFlyoverZoom3D({ feature: curFeat, corridor: curCorridor, baseRadius })
            : undefined;
        const target = computeOrbit3DFrame({
          anchor: anchor.coordinates,
          elapsedSec,
          scope: anchor.scope,
          regionFocus: curRegion,
          preferredZoom,
          tightOrbit: anchor.scope === 'country' && curCorridor.isConstrained,
        });
        const curRot = rotation3dRef.current;
        const nextLambda = dampAngleDeg(curRot[0], target.rotation[0], dampRate, dtSec);
        const nextPhi = dampScalar(curRot[1], target.rotation[1], dampRate, dtSec);
        const nextZoom = dampScalar(zoom3dRef.current, target.zoom, dampRate, dtSec);

        const nextRot: [number, number, number] = [nextLambda, nextPhi, 0];
        rotation3dRef.current = nextRot;
        zoom3dRef.current = nextZoom;
        setRotation3d(nextRot);
        setZoom3d(nextZoom);
      } else {
        const continentMeta = isContinentId(curRegion) ? CONTINENT_BY_ID[curRegion] : null;
        const curSize = sizeRef.current;
        const baseScale = continentMeta
          ? Math.min(curSize.width, curSize.height) * continentMeta.scale2dFactor
          : Math.min(curSize.width / 5.4, curSize.height / 2.85);
        const baseProj = geoNaturalEarth1()
          .center(continentMeta ? continentMeta.center2d : DEFAULT_GLOBAL_CENTER)
          .scale(baseScale)
          .translate([curSize.width * 0.52, curSize.height * 0.51]);
        const projected = baseProj(anchor.coordinates);

        if (projected && Number.isFinite(projected[0]) && Number.isFinite(projected[1])) {
          const preferredZoom =
            anchor.scope === 'country'
              ? computeCountryFlyoverZoom2D({
                  feature: curFeat,
                  corridor: curCorridor,
                  baseScale2d: baseScale,
                })
              : undefined;
          const target = computeOrbit2DFrame({
            anchorScreen: [projected[0], projected[1]],
            viewportWidth: curSize.width,
            viewportHeight: curSize.height,
            elapsedSec,
            scope: anchor.scope,
            regionFocus: curRegion,
            targetCenterX: anchor.scope === 'country' ? curCorridor.safeCenterX : undefined,
            targetCenterY: anchor.scope === 'country' ? curCorridor.safeCenterY : undefined,
            preferredZoom,
            tightOrbit: anchor.scope === 'country' && curCorridor.isConstrained,
          });
          const curPan = pan2dRef.current;
          const nextPan = {
            x: dampScalar(curPan.x, target.pan.x, dampRate, dtSec),
            y: dampScalar(curPan.y, target.pan.y, dampRate, dtSec),
          };
          const nextZoom = dampScalar(zoom2dRef.current, target.zoom, dampRate, dtSec);
          pan2dRef.current = nextPan;
          zoom2dRef.current = nextZoom;
          setPan2d(nextPan);
          setZoom2d(nextZoom);
        }
      }

      lastFocalCoordsRef.current = anchor.coordinates;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [cinematicFlyover, projectionMode, isDragging, cancelFlyAnimation]);

  // Smoothly fly/teleport camera onto selected country in both 2D & 3D (neatly centered in unobstructed corridor)
  useEffect(() => {
    if (!selectedIso3 || !selectedCoords) return;
    if (cinematicFlyover || morphStateRef.current) return;
    if (
      pendingBookmarkCameraRef.current ||
      performance.now() < suppressAutoCameraUntilRef.current
    ) {
      return;
    }
    const destName = countriesByIso3[selectedIso3]?.name ?? selectedIso3;
    const curCorridor = safeCorridorRef.current;
    const curFeat = selectedGeoFeatureRef.current;

    if (projectionMode === '3d') {
      const baseRadius = Math.min(size.width, size.height) * 0.4;
      const fitZoom = computeCountryFlyoverZoom3D({
        feature: curFeat,
        corridor: curCorridor,
        baseRadius,
      });
      animateGlobeTo(
        -selectedCoords[0],
        -selectedCoords[1],
        Math.max(1.45, Math.min(2.45, fitZoom * 0.88)),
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
        const targetZoom = Math.min(
          3.4,
          computeCountryFlyoverZoom2D({
            feature: curFeat,
            corridor: curCorridor,
            baseScale2d: baseScale,
          }) * 0.9
        );
        const desiredScreenX = curCorridor.safeCenterX;
        const desiredScreenY = curCorridor.safeCenterY;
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
    cinematicFlyover,
    countriesByIso3,
    projectionMode,
    regionFocus,
    size.width,
    size.height,
    animateGlobeTo,
    animateMap2dTo,
  ]);

  // Smooth glowing contour settle whenever a country is selected (zero extra animation library bundle)
  useEffect(() => {
    if (!selectedIso3) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const el = selectedContourRef.current;
    if (!el || typeof el.animate !== 'function') return;
    const anim = el.animate([{ opacity: 0.35 }, { opacity: 1 }], {
      duration: 360,
      easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
    });

    return () => {
      anim.cancel();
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
        .translate([cx + globeCenterOffset.x, cy * 1.01 + globeCenterOffset.y])
        .rotate(rotation3d)
        .clipAngle(90);
      const pg = geoPath(proj);
      return {
        projection: proj,
        pathGen: pg,
        graticulePath: viewVisibility.graticule ? pg(GRATICULE_10_GEO) || '' : '',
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
      graticulePath: viewVisibility.graticule ? pg(GRATICULE_10_GEO) || '' : '',
      spherePath: pg({ type: 'Sphere' }) || '',
    };
  }, [
    size.width,
    size.height,
    projectionMode,
    regionFocus,
    rotation3d,
    zoom3d,
    globeCenterOffset.x,
    globeCenterOffset.y,
    viewVisibility.graticule,
  ]);

  // Decimate 50m world polygons ONCE on atlas load (~100k -> ~17k vertices) for locked 60fps 2D <-> 3D morph, assembly & live 3D motion LOD
  const simplifiedMorphFeatures = useMemo(() => {
    if (!features) return [];
    return features.features.map((f) =>
      simplifyFeatureForMorph(f as Feature<Geometry, WorldFeatureProperties>, 0.85)
    );
  }, [features]);

  // Use winding-safe simplified geometry while actively spinning/dragging/flying in 3D, restoring full 50m detail immediately on settle
  const useMotionLod3d =
    projectionMode === '3d' &&
    simplifiedMorphFeatures.length > 0 &&
    (isDragging ||
      globeAutoSpin ||
      cinematicFlyover ||
      Boolean(flightArc) ||
      assemblyActive ||
      solarIntroActive);

  const mapGeometryReady = Boolean(features) && viewportReady && size.width > 0 && size.height > 0;
  const projectionReady =
    mapGeometryReady && (projectionMode !== '3d' || webglFallback || threeReady || solarIntroActive);

  useEffect(() => {
    if (!projectionReady) {
      setPolygonLayerVisible(false);
      return;
    }
    const frame = window.requestAnimationFrame(() => setPolygonLayerVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, [projectionReady]);

  // Precompute SVG paths for countries
  const renderedFeatures = useMemo(() => {
    if (!features || !viewportReady) return [];
    const sourceList = useMotionLod3d ? simplifiedMorphFeatures : features.features;
    return sourceList
      .map((f) => {
        const ccn3 = featureCountryCcn3(f);
        const d = pathGen(f as Feature<Geometry>);
        if (!d || !ccn3) return null;
        return {
          key: `${ccn3}-${f.properties?.name || f.id || ''}`,
          ccn3,
          primary: isPrimaryAtlasFeature(f),
          fallbackName: f.properties?.name || '',
          d,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [features, simplifiedMorphFeatures, useMotionLod3d, pathGen, viewportReady]);

  // Project global & regional small/island nation pins with C² smooth 3D horizon attenuation
  const renderedPins = useMemo(() => {
    const regionPins = getSmallNationPinsForRegion(regionFocus);
    if (regionPins.length === 0) return [];
    const viewCenterLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
    return regionPins
      .map((pin) => {
        let horizonOpacity = 1;
        let horizonScale = 1;
        if (projectionMode === '3d') {
          const dist = geoDistance(pin.coordinates, viewCenterLonLat);
          const atten = computeIslandHorizonAttenuation(dist);
          if (atten.opacity <= 0.015) return null;
          horizonOpacity = atten.opacity;
          horizonScale = atten.scale;
        }
        const pt = projection(pin.coordinates);
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
        const country = countriesByIso3[pin.iso3];
        return {
          pin,
          country,
          x: pt[0],
          y: pt[1],
          horizonOpacity,
          horizonScale,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [projection, projectionMode, rotation3d, countriesByIso3, regionFocus]);

  // Pre-sample great-circle corridor waypoints ONCE per active particleLayers toggle (never recompute per rotation frame!)
  const sampledActiveCorridors = useMemo(() => {
    const active = getActiveCorridors(particleLayers);
    return active.map((corridor) => ({
      corridor,
      sampled: interpolateGreatCircleWaypoints(
        corridor.waypoints,
        corridor.kind === 'air' ? 24 : 14
      ),
    }));
  }, [particleLayers]);

  // Interactive 3D & 2D hit-test paths for active aviation & trade corridors (strictly hidden during intro & continent assembly)
  const interactiveCorridorPaths = useMemo(() => {
    if (solarIntroActive || assemblyActive || sampledActiveCorridors.length === 0) return [];
    const viewCenterLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
    return sampledActiveCorridors
      .map(({ corridor, sampled }) => {
        let d = '';
        let prevPt: [number, number] | null = null;
        let visiblePoints = 0;

        for (const coord of sampled) {
          if (projectionMode === '3d') {
            const dist = geoDistance(coord, viewCenterLonLat);
            if (dist > Math.PI / 2 - 0.04) {
              prevPt = null;
              continue;
            }
          }
          const p = projection(coord);
          if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
            prevPt = null;
            continue;
          }
          visiblePoints += 1;
          const jumpLimit = projectionMode === '3d' ? size.width * 0.32 : size.width * 0.48;
          if (!prevPt || Math.abs(p[0] - prevPt[0]) > jumpLimit || Math.abs(p[1] - prevPt[1]) > jumpLimit) {
            d += `${d ? ' ' : ''}M ${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
          } else {
            d += ` L ${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
          }
          prevPt = [p[0], p[1]];
        }

        if (visiblePoints < 2 || !d) return null;
        return { corridor, d };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [
    solarIntroActive,
    assemblyActive,
    sampledActiveCorridors,
    projectionMode,
    projection,
    rotation3d,
    size.width,
  ]);

  // Pointer drag / rotate + multi-touch 2-finger pinch-to-zoom, release momentum & double-tap zoom
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelFlyAnimation();
    if (assemblyActiveRef.current) {
      assemblyPlayedRef.current = true;
      setAssemblyActive(false);
    }
    if (globeAutoSpin) onStopAutoSpin?.();
    if (cinematicFlyoverRef.current) onStopCinematicFlyoverRef.current?.();
    const pointerType: PointerInputKind =
      e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
    if (pointerType === 'touch') {
      setHovered(null);
      setHoveredCorridor(null);
      setHoveredDisruption(null);
    }

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const rect = svgRef.current?.getBoundingClientRect();
      const left = rect?.left ?? 0;
      const top = rect?.top ?? 0;
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) * 0.5 - left;
      const midY = (pts[0].y + pts[1].y) * 0.5 - top;
      pinchRef.current = {
        active: true,
        lastDist: dist,
        lastMidX: midX,
        lastMidY: midY,
      };
      dragRef.current.active = true;
      dragRef.current.moved = true;
      dragRef.current.pointerType = pointerType;
      dragRef.current.vx = 0;
      dragRef.current.vy = 0;
      dragRef.current.samples = [];
      lastTouchTapRef.current = null;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture isn't supported
      }
      setIsDragging(true);
      return;
    }

    if (activePointersRef.current.size > 2) {
      return;
    }

    const now = performance.now();
    dragRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      pointerType,
      startX: e.clientX,
      startY: e.clientY,
      anchorX: e.clientX,
      anchorY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      vx: 0,
      vy: 0,
      samples: [{ x: e.clientX, y: e.clientY, t: now }],
      startPanX: pan2dRef.current.x,
      startPanY: pan2dRef.current.y,
      startRot: [...rotation3dRef.current] as [number, number, number],
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pinchRef.current.active && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const rect = svgRef.current?.getBoundingClientRect();
      const left = rect?.left ?? 0;
      const top = rect?.top ?? 0;
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) * 0.5 - left;
      const midY = (pts[0].y + pts[1].y) * 0.5 - top;

      // Clamp single-frame pinch ratio spikes from noisy mobile touch digitizers
      const rawRatio = dist / Math.max(12, pinchRef.current.lastDist);
      const ratio = Math.max(0.76, Math.min(1.32, rawRatio));
      const dMidX = midX - pinchRef.current.lastMidX;
      const dMidY = midY - pinchRef.current.lastMidY;

      pinchRef.current.lastDist = dist;
      pinchRef.current.lastMidX = midX;
      pinchRef.current.lastMidY = midY;

      if (projectionMode === '2d') {
        const curZoom = zoom2dRef.current;
        const curPan = pan2dRef.current;
        const nextZoom = Math.max(0.28, Math.min(7, curZoom * ratio));
        const anchored = computeCursorAnchoredPan({
          cursorX: midX,
          cursorY: midY,
          viewportWidth: sizeRef.current.width,
          viewportHeight: sizeRef.current.height,
          currentPanX: curPan.x,
          currentPanY: curPan.y,
          currentZoom: curZoom,
          nextZoom,
        });
        const nextPan = {
          x: anchored.x + dMidX,
          y: anchored.y + dMidY,
        };
        zoom2dRef.current = nextZoom;
        pan2dRef.current = nextPan;
        pendingDragCommitRef.current.zoom2d = nextZoom;
        pendingDragCommitRef.current.pan2d = nextPan;
        scheduleDragCommit();
      } else {
        const curZoom = zoom3dRef.current;
        const nextZoom = applyZoomRubberBand(curZoom * ratio);
        const sensitivity = computeGlobeDragSensitivity(
          sizeRef.current.width,
          sizeRef.current.height,
          Math.max(GLOBE_ZOOM_MIN, nextZoom),
          'touch'
        );
        const curRot = rotation3dRef.current;
        const nextLambda = curRot[0] + dMidX * sensitivity;
        const nextPhi = applyPolarResistance(curRot[1] - dMidY * sensitivity);
        const nextRot: [number, number, number] = [nextLambda, nextPhi, 0];
        zoom3dRef.current = nextZoom;
        rotation3dRef.current = nextRot;
        pendingDragCommitRef.current.zoom3d = nextZoom;
        pendingDragCommitRef.current.rotation3d = nextRot;
        scheduleDragCommit();
      }
      return;
    }

    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const rawDx = e.clientX - dragRef.current.startX;
    const rawDy = e.clientY - dragRef.current.startY;
    const now = performance.now();

    if (!dragRef.current.moved) {
      if (isWithinTapSlop(rawDx, rawDy, dragRef.current.pointerType)) {
        return;
      }
      // Crossed slop threshold: re-anchor cleanly at current fingertip position so zero initial jump occurs
      dragRef.current.moved = true;
      dragRef.current.anchorX = e.clientX;
      dragRef.current.anchorY = e.clientY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      dragRef.current.lastTime = now;
      dragRef.current.startPanX = pan2dRef.current.x;
      dragRef.current.startPanY = pan2dRef.current.y;
      dragRef.current.startRot = [...rotation3dRef.current] as [number, number, number];
      dragRef.current.samples = [{ x: e.clientX, y: e.clientY, t: now }];
      lastTouchTapRef.current = null;
      setHovered(null);
      setHoveredCorridor(null);
      setHoveredDisruption(null);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture isn't supported
      }
      return;
    }

    const dx = e.clientX - dragRef.current.anchorX;
    const dy = e.clientY - dragRef.current.anchorY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    dragRef.current.lastTime = now;

    // Record raw touch sample into bounded sliding window for frame-rate-independent flick physics
    const samples = dragRef.current.samples;
    samples.push({ x: e.clientX, y: e.clientY, t: now });
    if (samples.length > 16) {
      samples.shift();
    }

    if (projectionMode === '2d') {
      const nextPan = {
        x: dragRef.current.startPanX + dx,
        y: dragRef.current.startPanY + dy,
      };
      pan2dRef.current = nextPan;
      pendingDragCommitRef.current.pan2d = nextPan;
      scheduleDragCommit();
    } else {
      const sensitivity = computeGlobeDragSensitivity(
        sizeRef.current.width,
        sizeRef.current.height,
        zoom3dRef.current,
        dragRef.current.pointerType
      );
      const nextLambda = dragRef.current.startRot[0] + dx * sensitivity;
      const nextPhi = applyPolarResistance(dragRef.current.startRot[1] - dy * sensitivity);
      const nextRot: [number, number, number] = [nextLambda, nextPhi, 0];
      rotation3dRef.current = nextRot;
      pendingDragCommitRef.current.rotation3d = nextRot;
      scheduleDragCommit();
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    flushDragCommit();

    if (e) {
      activePointersRef.current.delete(e.pointerId);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release failures
      }
    } else {
      activePointersRef.current.clear();
    }

    const wasPinching = pinchRef.current.active;
    if (activePointersRef.current.size < 2) {
      pinchRef.current.active = false;
    }

    const now = performance.now();

    // Smoothly transition from 2-finger pinch back to 1-finger pan/rotate without jumping
    if (activePointersRef.current.size === 1) {
      const [[remId, remPos]] = Array.from(activePointersRef.current.entries());
      dragRef.current = {
        active: true,
        moved: true,
        pointerId: remId,
        pointerType: dragRef.current.pointerType,
        startX: remPos.x,
        startY: remPos.y,
        anchorX: remPos.x,
        anchorY: remPos.y,
        lastX: remPos.x,
        lastY: remPos.y,
        lastTime: now,
        vx: 0,
        vy: 0,
        samples: [{ x: remPos.x, y: remPos.y, t: now }],
        startPanX: pan2dRef.current.x,
        startPanY: pan2dRef.current.y,
        startRot: [...rotation3dRef.current] as [number, number, number],
      };
      return;
    }

    if (activePointersRef.current.size > 1) {
      return;
    }

    const wasMoved = dragRef.current.moved;
    const pointerType = dragRef.current.pointerType;
    const releaseVel =
      wasMoved && !wasPinching
        ? computeTouchReleaseVelocity(dragRef.current.samples, now, pointerType)
        : { vx: 0, vy: 0 };

    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    dragRef.current.samples = [];
    setIsDragging(false);

    // Clean mobile double-tap-to-zoom on 3D globe (works reliably on iOS Safari & Android Chrome)
    if (!wasMoved && !wasPinching && pointerType === 'touch' && e && e.type !== 'pointercancel') {
      const tap = { x: e.clientX, y: e.clientY, t: now };
      if (isDoubleTapGesture(lastTouchTapRef.current, tap)) {
        lastTouchTapRef.current = null;
        suppressNextDblClickUntilRef.current = now + 450;
        const rect = svgRef.current?.getBoundingClientRect();
        if (rect && projectionModeRef.current === '3d') {
          const clickX = e.clientX - rect.left;
          const clickY = e.clientY - rect.top;
          const inverted = projection.invert?.([clickX, clickY]) as [number, number] | null | undefined;
          if (inverted && Number.isFinite(inverted[0]) && Number.isFinite(inverted[1])) {
            const curZoom = smoothTargetZoom3dRef.current ?? zoom3dRef.current;
            const nextZoom =
              curZoom >= 2.25 ? 1.0 : Math.min(GLOBE_ZOOM_MAX, curZoom * 1.55);
            animateGlobeTo(-inverted[0], -inverted[1], nextZoom, 620, 'Orbit Focus');
          }
        }
        return;
      }
      lastTouchTapRef.current = tap;
    }

    // Rebound rubber-banded pinch zoom smoothly back into [GLOBE_ZOOM_MIN, GLOBE_ZOOM_MAX]
    let needsSpringSettle = false;
    if (
      projectionModeRef.current === '3d' &&
      (zoom3dRef.current < GLOBE_ZOOM_MIN || zoom3dRef.current > GLOBE_ZOOM_MAX)
    ) {
      smoothTargetZoom3dRef.current = clampGlobeZoom(zoom3dRef.current);
      needsSpringSettle = true;
    }

    // Rebound over-pulled polar latitude gently back into [-68°, +68°]
    if (
      projectionModeRef.current === '3d' &&
      Math.abs(rotation3dRef.current[1]) > GLOBE_LAT_SOFT_LIMIT + 0.06
    ) {
      needsSpringSettle = true;
    }

    if (Math.hypot(releaseVel.vx, releaseVel.vy) > 0.025 || needsSpringSettle) {
      inertiaPointerTypeRef.current = pointerType;
      inertiaVelRef.current = { x: releaseVel.vx, y: releaseVel.vy };
      ensureSmoothCameraLoop();
    } else if (wasMoved || wasPinching) {
      onCameraSettledRef.current?.();
    }
  };

  // Smooth double-click fly-in directly toward the clicked location in 2D or 3D
  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (performance.now() < suppressNextDblClickUntilRef.current) return;
    if (cinematicFlyoverRef.current) onStopCinematicFlyoverRef.current?.();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    if (projectionMode === '2d') {
      const curZoom = smoothTargetZoom2dRef.current ?? zoom2dRef.current;
      const curPan = smoothTargetPan2dRef.current ?? pan2dRef.current;
      const nextZoom = Math.min(7, curZoom * 1.65);
      const cx = sizeRef.current.width * 0.5;
      const cy = sizeRef.current.height * 0.5;
      // Compute map-space point under click and center it smoothly
      const mapX = cx + (clickX - cx - curPan.x) / curZoom;
      const mapY = cy + (clickY - cy - curPan.y) / curZoom;
      const targetPanX = (cx - mapX) * nextZoom;
      const targetPanY = (cy - mapY) * nextZoom;
      const destLonLat = projection.invert?.([mapX, mapY]) as [number, number] | null | undefined;
      animateMap2dTo(
        nextZoom,
        targetPanX,
        targetPanY,
        destLonLat && Number.isFinite(destLonLat[0]) ? destLonLat : null,
        hovered?.country.name ?? 'Zoom Target'
      );
    } else {
      const inverted = projection.invert?.([clickX, clickY]) as [number, number] | null | undefined;
      if (inverted && Number.isFinite(inverted[0]) && Number.isFinite(inverted[1])) {
        const nextZoom = Math.min(GLOBE_ZOOM_MAX, (smoothTargetZoom3dRef.current ?? zoom3dRef.current) * 1.38);
        animateGlobeTo(-inverted[0], -inverted[1], nextZoom, 680, hovered?.country.name ?? 'Orbit Focus');
      }
    }
  };

  // Native non-passive wheel & iOS Safari gesture listeners so 2-finger pinch never page-zooms the globe
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (cinematicFlyoverRef.current) {
        onStopCinematicFlyoverRef.current?.();
      }
      if (fly2dRafRef.current !== null || fly3dRafRef.current !== null) {
        cancelFlyAnimation();
      }
      const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
      const factor = Math.exp(-clampedDelta * 0.0016);
      if (projectionMode === '2d') {
        const rect = svgEl.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const baseZoom = smoothTargetZoom2dRef.current ?? zoom2dRef.current;
        const basePan = smoothTargetPan2dRef.current ?? pan2dRef.current;
        const nextZoom = Math.max(0.28, Math.min(7, baseZoom * factor));
        const anchoredPan = computeCursorAnchoredPan({
          cursorX,
          cursorY,
          viewportWidth: sizeRef.current.width,
          viewportHeight: sizeRef.current.height,
          currentPanX: basePan.x,
          currentPanY: basePan.y,
          currentZoom: baseZoom,
          nextZoom,
        });
        smoothTargetZoom2dRef.current = nextZoom;
        smoothTargetPan2dRef.current = anchoredPan;
        ensureSmoothCameraLoop();
      } else {
        const base = smoothTargetZoom3dRef.current ?? zoom3dRef.current;
        smoothTargetZoom3dRef.current = clampGlobeZoom(base * factor);
        ensureSmoothCameraLoop();
      }
    };

    const preventSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    svgEl.addEventListener('wheel', onNativeWheel, { passive: false });
    svgEl.addEventListener('gesturestart', preventSafariGesture, { passive: false });
    svgEl.addEventListener('gesturechange', preventSafariGesture, { passive: false });
    return () => {
      svgEl.removeEventListener('wheel', onNativeWheel);
      svgEl.removeEventListener('gesturestart', preventSafariGesture);
      svgEl.removeEventListener('gesturechange', preventSafariGesture);
    };
  }, [projectionMode, ensureSmoothCameraLoop, cancelFlyAnimation]);

  const handleCountryClick = useCallback(
    (country: CountryMetadata | undefined) => {
      if (dragRef.current.moved) return;
      if (!country) return;
      if (!matchesRegionFocus(country, regionFocus, 'All')) return;
      setHovered(null);
      onSelectCountry(country);
    },
    [regionFocus, onSelectCountry]
  );

  const activeMetricMeta = useMemo(
    () => CHOROPLETH_METRICS.find((m) => m.key === activeMetric) ?? CHOROPLETH_METRICS[0],
    [activeMetric]
  );

  const hoveredIso3 = hovered?.country.cca3 ?? null;

  // Tooltip calculations
  const hoveredMetricPoint = hoveredIso3
    ? getOverviewMetricPoint(overviewByIso3[hoveredIso3], activeMetric)
    : null;
  const hoveredRegionRank = useMemo(
    () =>
      hoveredIso3
        ? computeRegionRank(
            hoveredIso3,
            activeMetric,
            countriesByIso3,
            overviewByIso3,
            regionFocus
          )
        : null,
    [hoveredIso3, activeMetric, countriesByIso3, overviewByIso3, regionFocus]
  );

  const transform2d =
    projectionMode === '2d'
      ? `translate(${size.width * 0.5 + pan2d.x}, ${size.height * 0.5 + pan2d.y}) scale(${zoom2d}) translate(${-size.width * 0.5}, ${-size.height * 0.5})`
      : undefined;

  const inversePinScale = projectionMode === '2d' ? 1 / Math.pow(zoom2d, 0.72) : 1;

  const selectedFillColor = useMemo(() => {
    if (!selectedIso3) return null;
    const pt = getOverviewMetricPoint(overviewByIso3[selectedIso3], activeMetric);
    return getChoroplethColor(pt?.value, choroplethScale);
  }, [selectedIso3, overviewByIso3, activeMetric, choroplethScale]);

  const pathForCountry = (
    iso3: string | null
  ): string | null => {
    if (!iso3) return null;
    const country = countriesByIso3[iso3];
    if (!country) return null;
    return (
      renderedFeatures.find((f) => f.ccn3 === country.ccn3 && f.primary)?.d ??
      renderedFeatures.find((f) => f.ccn3 === country.ccn3)?.d ??
      null
    );
  };

  const selectedFeaturePath = useMemo(
    () => pathForCountry(selectedIso3),
    [selectedIso3, countriesByIso3, renderedFeatures]
  );

  const hoveredFeaturePath = useMemo(() => {
    if (!hoveredIso3 || hoveredIso3 === selectedIso3) return null;
    return pathForCountry(hoveredIso3);
  }, [hoveredIso3, selectedIso3, countriesByIso3, renderedFeatures]);

  const hoveredMetricShare = useMemo(() => {
    if (!hoveredMetricPoint || !Number.isFinite(hoveredMetricPoint.value)) return null;
    const span = choroplethScale.max - choroplethScale.min;
    if (span <= 0) return null;
    return Math.max(4, Math.min(100, ((hoveredMetricPoint.value - choroplethScale.min) / span) * 100));
  }, [hoveredMetricPoint, choroplethScale]);

  const isMorphing = morphState !== null;
  const isMorphPending = prevProjectionModeRef.current !== projectionMode;
  const hideLiveSurfaces = isMorphing || isMorphPending;
  const useThreeGlobe = projectionMode === '3d' && !webglFallback;
  // Mount ThreeEarthCanvas once the first 2D->3D fold completes (or immediately if starting in 3D without solar intro),
  // deferring during the Solar System intro so only one WebGL2 context renders at a time.
  const shouldKeepThreeMounted =
    !webglFallback &&
    !solarIntroActive &&
    (threeMountedOnce || (useThreeGlobe && !hideLiveSurfaces));
  // Pause ThreeEarthCanvas during flattening (3D -> 2D) or during Solar System intro so 100% of GPU bandwidth drives the active stage.
  const isThreeActive =
    !webglFallback &&
    !solarIntroActive &&
    ((useThreeGlobe && !hideLiveSurfaces) ||
      (threeMountedOnce && isMorphing && morphState.direction === 'folding'));

  const handleMorphProgress = useCallback((rawT: number, threeRevealAlpha: number) => {
    morphProgressRef.current = rawT;
    if (threeRevealWrapRef.current && threeMountedOnce) {
      const alpha = morphStateRef.current?.direction === 'folding' ? threeRevealAlpha : 0;
      threeRevealWrapRef.current.style.opacity = String(alpha);
    }
  }, [threeMountedOnce]);

  const handleMorphComplete = useCallback((finalTarget: '2d' | '3d') => {
    morphProgressRef.current = finalTarget === '3d' ? 1 : 0;
    if (finalTarget === '3d' && !webglFallback) {
      setThreeMountedOnce(true);
    }
    if (threeRevealWrapRef.current) {
      threeRevealWrapRef.current.style.opacity = finalTarget === '3d' ? '1' : '0';
    }
    setMorphState(null);
    onCameraSettledRef.current?.();
  }, [webglFallback]);

  // Precompute tertile thresholds for the 3x3 Bivariate Choropleth matrix when active
  const bivariateThresholds = useMemo(() => {
    if (activeMapType !== 'bivariate') return undefined;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const ov of Object.values(overviewByIso3)) {
      const vx = getMetricNumericValue(ov, mapSubOptions.bivariateX);
      const vy = getMetricNumericValue(ov, mapSubOptions.bivariateY);
      if (vx !== null) xs.push(vx);
      if (vy !== null) ys.push(vy);
    }
    return {
      x: computeTertileThresholds(xs),
      y: computeTertileThresholds(ys),
    };
  }, [activeMapType, overviewByIso3, mapSubOptions.bivariateX, mapSubOptions.bivariateY]);

  // Preserve ?autostart=1 from initial load before URL state synchronization strips query flags
  const initialAutostartSkipRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1'
  );

  // Track whether the active Solar System intro has already begun handing off into GlobeAssemblyCanvas
  // so arriving world features during t in [0.80, 1.00] never cancel or reset the active continent assembly.
  const solarHandoffStartedRef = useRef<boolean>(false);

  // Trigger the sequential magnetic country-assembly entrance once on first arrival into the Atlas
  // (deferred while the Solar System warp intro is active, and bypassed when ?autostart=1 is set).
  useEffect(() => {
    if (solarIntroActive) {
      if (solarHandoffStartedRef.current) return;
      assemblyPlayedRef.current = false;
      setAssemblyActive(false);
      setAssemblyFromSolar(false);
      assemblyThreeOpacityRef.current = 0;
      assemblySvgOpacityRef.current = 0;
      if (threeRevealWrapRef.current) {
        threeRevealWrapRef.current.style.opacity = '0';
      }
      if (svgRef.current) {
        svgRef.current.style.opacity = '0';
        svgRef.current.style.visibility = 'hidden';
      }
      return;
    }
    solarHandoffStartedRef.current = false;
    if (assemblyPlayedRef.current || simplifiedMorphFeatures.length === 0) return;
    assemblyPlayedRef.current = true;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (
      prefersReduced ||
      skipInitialAssembly ||
      initialAutostartSkipRef.current ||
      Boolean(selectedIso3)
    )
      return;
    setAssemblyActive(true);
  }, [solarIntroActive, skipInitialAssembly, simplifiedMorphFeatures.length, selectedIso3]);

  const resolvedIntroTarget = useMemo(() => {
    if (!introTargetCountry) return null;
    const targetIso = introTargetCountry.iso3.toUpperCase();
    const targetCcn3 =
      introTargetCountry.ccn3 ?? countriesByIso3[targetIso]?.ccn3 ?? null;
    if (
      introTargetCountry.lonLat &&
      Number.isFinite(introTargetCountry.lonLat[0]) &&
      Number.isFinite(introTargetCountry.lonLat[1])
    ) {
      return {
        iso3: targetIso,
        ccn3: targetCcn3,
        name: introTargetCountry.name,
        lonLat: introTargetCountry.lonLat,
      };
    }
    const targetNameLower = introTargetCountry.name.trim().toLowerCase();
    const feat = simplifiedMorphFeatures.find((f) => {
      if (targetCcn3 && featureCountryCcn3(f) === targetCcn3) return true;
      const featName = (f.properties?.name || '').trim().toLowerCase();
      return Boolean(featName && targetNameLower && featName === targetNameLower);
    });
    if (feat) {
      const c = geoCentroid(feat.geometry);
      if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
        return {
          iso3: targetIso,
          ccn3: targetCcn3 ?? featureCountryCcn3(feat) ?? null,
          name: introTargetCountry.name,
          lonLat: [c[0], c[1]] as [number, number],
        };
      }
    }
    return null;
  }, [introTargetCountry, countriesByIso3, simplifiedMorphFeatures]);

  const introAssemblyStartRotation3d = useMemo<[number, number, number] | null>(() => {
    if (!resolvedIntroTarget) return null;
    const sweepDeg = (PLANET_ASSEMBLY_DURATION_MS / 1000) * ATLAS_NATURAL_SPIN_DEG_PER_SEC;
    const startLambda = -resolvedIntroTarget.lonLat[0] - sweepDeg;
    const startPhi = Math.max(-60, Math.min(60, -resolvedIntroTarget.lonLat[1]));
    return [startLambda, startPhi, 0];
  }, [resolvedIntroTarget]);

  const handleSolarBeginHandoff = useCallback(() => {
    solarHandoffStartedRef.current = true;
    assemblyPlayedRef.current = true;
    assemblyThreeOpacityRef.current = 0;
    assemblySvgOpacityRef.current = 0;
    if (introAssemblyStartRotation3d) {
      rotation3dRef.current = introAssemblyStartRotation3d;
      setRotation3d(introAssemblyStartRotation3d);
    }
    setAssemblyFromSolar(true);
    setAssemblyActive(true);
    onSolarIntroHandoff?.();
  }, [introAssemblyStartRotation3d, onSolarIntroHandoff]);

  const handleSolarComplete = useCallback(() => {
    solarHandoffStartedRef.current = false;
    if (projectionModeRef.current === '3d' && !webglFallback) {
      setThreeMountedOnce(true);
    }
    onSolarIntroComplete?.();
  }, [onSolarIntroComplete, webglFallback]);

  const handleSolarSkip = useCallback(() => {
    solarHandoffStartedRef.current = false;
    assemblyPlayedRef.current = true;
    assemblyThreeOpacityRef.current = projectionModeRef.current === '3d' ? 1 : 0;
    assemblySvgOpacityRef.current = 1;
    setAssemblyActive(false);
    setAssemblyFromSolar(false);
    if (projectionModeRef.current === '3d' && !webglFallback) {
      setThreeMountedOnce(true);
    }
    if (threeRevealWrapRef.current) {
      threeRevealWrapRef.current.style.opacity = projectionModeRef.current === '3d' ? '1' : '0';
    }
    if (svgRef.current) {
      svgRef.current.style.opacity = '';
      svgRef.current.style.visibility = '';
    }
    onSolarIntroSkip?.();
  }, [onSolarIntroSkip, webglFallback]);

  const handleAssemblyEvolutionFrame = useCallback((threeAlpha: number, svgAlpha: number) => {
    assemblyThreeOpacityRef.current = threeAlpha;
    assemblySvgOpacityRef.current = svgAlpha;
    if (threeRevealWrapRef.current) {
      threeRevealWrapRef.current.style.opacity = String(threeAlpha);
    }
    if (svgRef.current) {
      svgRef.current.style.opacity = String(svgAlpha);
      svgRef.current.style.visibility = svgAlpha > 0.005 ? 'visible' : 'hidden';
    }
  }, []);

  const handleAssemblyRotationFrame = useCallback((nextRot: [number, number, number]) => {
    rotation3dRef.current = nextRot;
    setRotation3d(nextRot);
  }, []);

  const handleAssemblyComplete = useCallback((finalRot?: [number, number, number]) => {
    assemblyThreeOpacityRef.current = projectionModeRef.current === '3d' ? 1 : 0;
    assemblySvgOpacityRef.current = 1;
    if (finalRot) {
      rotation3dRef.current = finalRot;
      setRotation3d(finalRot);
    }
    if (projectionModeRef.current === '3d' && !webglFallback) {
      setThreeMountedOnce(true);
    }
    if (threeRevealWrapRef.current) {
      threeRevealWrapRef.current.style.opacity = projectionModeRef.current === '3d' ? '1' : '0';
    }
    if (svgRef.current) {
      svgRef.current.style.opacity = '';
      svgRef.current.style.visibility = '';
    }
    setAssemblyActive(false);
    // Safety guard: ensure SolarSystemIntroCanvas can never linger underneath once assembly finishes
    onSolarIntroComplete?.();
    onIntroArrivalComplete?.();
  }, [onSolarIntroComplete, onIntroArrivalComplete, webglFallback]);

  // Precomputed styles for the 60fps Canvas2D folding/flattening morph & magnetic entrance
  const morphStyledFeatures = useMemo<MorphFeatureStyle[]>(() => {
    if ((!morphState && !assemblyActive) || simplifiedMorphFeatures.length === 0) return [];
    const hasSelection = Boolean(selectedIso3) && !assemblyActive;
    const out: MorphFeatureStyle[] = [];
    for (const f of simplifiedMorphFeatures) {
      const ccn3 = featureCountryCcn3(f);
      if (!ccn3) continue;
      const country = countriesByCcn3[ccn3];
      const isInteractive = Boolean(country && matchesRegionFocus(country, regionFocus, 'All'));
      const isSubregionMatch =
        !country ||
        regionFocus === 'global' ||
        subregion === 'All' ||
        getCountryCanonicalSubregion(country, regionFocus) === subregion;

      const isSelected = Boolean(country && selectedIso3 === country.cca3);
      const isCompared = Boolean(country && compareIso3s.includes(country.cca3));

      let baseFill = isPhotoreal
        ? viewVisibility.heatmap
          ? 'rgba(2, 6, 23, 0.34)'
          : 'rgba(15, 30, 56, 0.55)'
        : isLight
          ? '#CBD5E1'
          : MUTED_WORLD_FILL;
      let stroke = viewVisibility.countryBorders
        ? isPhotoreal
          ? 'rgba(255, 255, 255, 0.22)'
          : isLight
            ? '#94A3B8'
            : MUTED_WORLD_STROKE
        : 'none';
      let strokeWidth = 0.55;

      if (isInteractive && country) {
        const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], activeMetric);
        const metricColor = getChoroplethColor(pt?.value, choroplethScale);
        const neutralLandFill = isPhotoreal
          ? 'rgba(30, 58, 95, 0.52)'
          : isLight
            ? '#DCE5F0'
            : '#182538';
        const resolvedMapColor = resolveMapTypeCountryFill({
          mapType: activeMapType,
          iso3: country.cca3,
          country,
          overview: overviewByIso3[country.cca3],
          isLight,
          visualTheme,
          defaultChoroplethFill: viewVisibility.heatmap ? metricColor : neutralLandFill,
          bivariateThresholds,
          subOptions: mapSubOptions,
        });
        baseFill =
          activeMapType === 'choropleth'
            ? viewVisibility.heatmap
              ? metricColor
              : neutralLandFill
            : resolvedMapColor;

        if (isPhotoreal) {
          const baseBorder = viewVisibility.countryBorders ? 'rgba(255, 255, 255, 0.45)' : 'none';
          stroke = isSelected ? '#FFFFFF' : isCompared ? '#FBBF24' : baseBorder;
          strokeWidth = isSelected ? 1.8 : isCompared ? 1.4 : 0.75;
        } else if (isLight) {
          const baseBorder = viewVisibility.countryBorders ? 'rgba(255, 255, 255, 0.82)' : 'none';
          stroke = isSelected ? '#0F172A' : isCompared ? '#D97706' : baseBorder;
          strokeWidth = isSelected ? 1.8 : isCompared ? 1.4 : 0.7;
        } else {
          const baseBorder = viewVisibility.countryBorders ? AFRICA_STROKE : 'none';
          stroke = isSelected ? '#F8FAFC' : isCompared ? '#FBBF24' : baseBorder;
          strokeWidth = isSelected ? 1.7 : isCompared ? 1.35 : 0.65;
        }
      }

      const focusStyle = computeCountryFocusStyle({
        hasSelection,
        isSelected,
        isCompared,
        isHovered: false,
        isInteractive,
        isSubregionMatch,
        visualTheme,
        heatmapEnabled: viewVisibility.heatmap || activeMapType !== 'choropleth',
        photorealOverlayOpacity,
        baseFill,
      });

      const fillOpacity =
        isPhotoreal && !hasSelection && !isInteractive
          ? 0.72
          : isPhotoreal && !hasSelection && isInteractive && activeMapType !== 'choropleth'
            ? isSubregionMatch
              ? Math.max(0.62, photorealOverlayOpacity + 0.32)
              : 0.14
            : isPhotoreal && !hasSelection && isInteractive && !viewVisibility.heatmap
              ? 0.6
              : isPhotoreal && !hasSelection && isInteractive && viewVisibility.heatmap
                ? isSubregionMatch
                  ? Math.max(0.45, photorealOverlayOpacity + 0.14)
                  : 0.12
                : focusStyle.fillOpacity;

      out.push({
        feature: f as Feature<Geometry, WorldFeatureProperties>,
        fill: focusStyle.fill,
        fillOpacity,
        stroke,
        strokeWidth,
        strokeOpacity: focusStyle.strokeOpacity,
        isSelected,
        isCompared,
      });
    }
    return out;
  }, [
    morphState,
    assemblyActive,
    simplifiedMorphFeatures,
    countriesByCcn3,
    regionFocus,
    subregion,
    selectedIso3,
    compareIso3s,
    isPhotoreal,
    isLight,
    visualTheme,
    viewVisibility.heatmap,
    viewVisibility.countryBorders,
    overviewByIso3,
    activeMetric,
    activeMapType,
    mapSubOptions,
    bivariateThresholds,
    choroplethScale,
    photorealOverlayOpacity,
  ]);

  const morphPins = useMemo<MorphPinItem[]>(() => {
    if (!morphState || !viewVisibility.smallNationPins) return [];
    const regionPins = getSmallNationPinsForRegion(regionFocus);
    if (regionPins.length === 0) return [];
    const hasSelection = Boolean(selectedIso3);
    return regionPins.map((pin) => {
      const country = countriesByIso3[pin.iso3];
      if (!country) return null;
      const isSubregionMatch =
        regionFocus === 'global' ||
        subregion === 'All' ||
        getCountryCanonicalSubregion(country, regionFocus) === subregion;
      const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], activeMetric);
      const isSelected = selectedIso3 === country.cca3;
      const isCompared = compareIso3s.includes(country.cca3);
      return {
        iso3: pin.iso3,
        coordinates: pin.coordinates,
        color: getChoroplethColor(pt?.value, choroplethScale),
        isSelected,
        opacity: computeSmallPinFocusOpacity({
          hasSelection,
          isSelected,
          isCompared,
          isHovered: false,
          isSubregionMatch,
        }),
      };
    }).filter((item): item is MorphPinItem => item !== null);
  }, [
    morphState,
    viewVisibility.smallNationPins,
    regionFocus,
    subregion,
    countriesByIso3,
    overviewByIso3,
    activeMetric,
    choroplethScale,
    selectedIso3,
    compareIso3s,
  ]);

  // Memoized country polygon layer using non-scaling strokes so 60fps 2D pan, zoom, inertia,
  // mouse hover movement, and flying-over aircraft arcs skip reconciling 240+ SVG paths completely.
  const countryPolygonsLayer = useMemo(() => {
    const hasSelection = Boolean(selectedIso3);
    return (
      <g
        opacity={polygonLayerVisible ? 1 : 0}
        style={{ transition: 'opacity 280ms ease-out' }}
      >
        {renderedFeatures.map((feat) => {
          const country = countriesByCcn3[feat.ccn3];
          const isInteractive = Boolean(country && matchesRegionFocus(country, regionFocus, 'All'));
          const isSubregionMatch =
            !country ||
            regionFocus === 'global' ||
            subregion === 'All' ||
            getCountryCanonicalSubregion(country, regionFocus) === subregion;

          const isSelected = Boolean(country && selectedIso3 === country.cca3);
          const isCompared = Boolean(country && compareIso3s.includes(country.cca3));
          const isHovered = Boolean(country && hoveredIso3 === country.cca3);

          let baseFill = isPhotoreal
            ? viewVisibility.heatmap
              ? 'rgba(2, 6, 23, 0.34)'
              : 'transparent'
            : isLight
              ? '#CBD5E1'
              : MUTED_WORLD_FILL;
          const mapStyle = getMapTypeStyleProfile(activeMapType, isLight);
          let stroke = viewVisibility.countryBorders
            ? isPhotoreal
              ? 'rgba(255, 255, 255, 0.16)'
              : activeMapType !== 'choropleth'
                ? mapStyle.mutedBorderColor
                : isLight
                  ? '#94A3B8'
                  : MUTED_WORLD_STROKE
            : 'none';
          let strokeWidth = activeMapType !== 'choropleth' ? Math.max(0.45, mapStyle.borderWidth * 0.85) : 0.55;

          if (isInteractive && country) {
            const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], activeMetric);
            const metricColor = getChoroplethColor(pt?.value, choroplethScale);
            const neutralLandFill = isPhotoreal
              ? isSelected || isHovered
                ? 'rgba(56, 189, 248, 0.18)'
                : 'rgba(0, 0, 0, 0.001)'
              : isLight
                ? '#DCE5F0'
                : '#182538';
            const resolvedMapColor = resolveMapTypeCountryFill({
              mapType: activeMapType,
              iso3: country.cca3,
              country,
              overview: overviewByIso3[country.cca3],
              isLight,
              visualTheme,
              defaultChoroplethFill: viewVisibility.heatmap ? metricColor : neutralLandFill,
              bivariateThresholds,
              subOptions: mapSubOptions,
            });
            baseFill =
              activeMapType === 'choropleth'
                ? viewVisibility.heatmap
                  ? metricColor
                  : neutralLandFill
                : resolvedMapColor;

            if (isPhotoreal) {
              const baseBorder = viewVisibility.countryBorders ? 'rgba(255, 255, 255, 0.42)' : 'none';
              stroke = isSelected
                ? '#FFFFFF'
                : isCompared
                  ? '#FBBF24'
                  : isHovered
                    ? '#7DD3FC'
                    : baseBorder;
              strokeWidth = isSelected ? 2.1 : isCompared ? 1.6 : isHovered ? 1.45 : 0.75;
            } else if (isLight) {
              const baseBorder = viewVisibility.countryBorders
                ? activeMapType !== 'choropleth'
                  ? mapStyle.borderColor
                  : 'rgba(255, 255, 255, 0.82)'
                : 'none';
              stroke = isSelected
                ? '#0F172A'
                : isCompared
                  ? '#D97706'
                  : isHovered
                    ? '#0284C7'
                    : baseBorder;
              strokeWidth = isSelected
                ? 2.0
                : isCompared
                  ? 1.5
                  : isHovered
                    ? 1.35
                    : activeMapType !== 'choropleth'
                      ? mapStyle.borderWidth
                      : 0.7;
            } else {
              const baseBorder = viewVisibility.countryBorders
                ? activeMapType !== 'choropleth'
                  ? mapStyle.borderColor
                  : AFRICA_STROKE
                : 'none';
              stroke = isSelected
                ? '#F8FAFC'
                : isCompared
                  ? '#FBBF24'
                  : isHovered
                    ? '#E2E8F0'
                    : baseBorder;
              strokeWidth = isSelected
                ? 1.8
                : isCompared
                  ? 1.4
                  : isHovered
                    ? 1.25
                    : activeMapType !== 'choropleth'
                      ? mapStyle.borderWidth
                      : 0.65;
            }
          }

          const focusStyle = computeCountryFocusStyle({
            hasSelection,
            isSelected,
            isCompared,
            isHovered,
            isInteractive,
            isSubregionMatch,
            visualTheme,
            heatmapEnabled: viewVisibility.heatmap || activeMapType !== 'choropleth',
            photorealOverlayOpacity,
            baseFill,
          });

          let fill = focusStyle.fill;
          let fillOpacity =
            isPhotoreal && isInteractive && activeMapType !== 'choropleth' && !focusStyle.isDimmed
              ? Math.max(0.62, photorealOverlayOpacity + 0.32)
              : activeMapType === 'cartogram'
                ? Math.min(focusStyle.fillOpacity, 0.24)
                : focusStyle.fillOpacity;
          let strokeOpacity = focusStyle.strokeOpacity;

          if (isInteractive && country && useThreeGlobe && isSelected) {
            // Let the Three.js 3D extruded country relief & glowing border shine unobstructed in 3D Globe mode
            fill = 'rgba(0, 0, 0, 0.001)';
            fillOpacity = 0.01;
            stroke = 'none';
            strokeWidth = 0;
            strokeOpacity = 0;
          }

          return (
            <path
              key={feat.key}
              d={feat.d}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeOpacity={strokeOpacity}
              vectorEffect="non-scaling-stroke"
              data-iso3={country?.cca3}
              data-dimmed={focusStyle.isDimmed ? 'true' : 'false'}
              className={
                isInteractive
                  ? 'atlas-country-path cursor-pointer transition-[fill-opacity,stroke-opacity,stroke] duration-250 ease-out'
                  : 'pointer-events-none transition-[fill-opacity,stroke-opacity] duration-250 ease-out'
              }
              role={isInteractive ? 'button' : undefined}
              tabIndex={isInteractive ? 0 : undefined}
              aria-label={isInteractive && country ? `Inspect ${country.name}` : undefined}
              onPointerMove={(e) => {
                if (!isInteractive || !country) return;
                updateCountryHover(country, e.clientX, e.clientY, e.pointerType);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'touch') return;
                setHovered((prev) => (prev?.country.cca3 === country?.cca3 ? null : prev));
              }}
              onClick={(e) => {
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
    );
  }, [
    renderedFeatures,
    countriesByCcn3,
    regionFocus,
    subregion,
    selectedIso3,
    compareIso3s,
    hoveredIso3,
    isPhotoreal,
    isLight,
    visualTheme,
    viewVisibility.heatmap,
    viewVisibility.countryBorders,
    overviewByIso3,
    activeMetric,
    activeMapType,
    mapSubOptions,
    bivariateThresholds,
    choroplethScale,
    photorealOverlayOpacity,
    updateCountryHover,
    handleCountryClick,
    useThreeGlobe,
    polygonLayerVisible,
  ]);

  const mapStyleProfile = useMemo(
    () => getMapTypeStyleProfile(activeMapType, isLight),
    [activeMapType, isLight]
  );

  const canvasBgStyle = isPhotoreal
    ? { backgroundColor: '#030712' }
    : {
        backgroundColor: mapStyleProfile.oceanBg,
        backgroundImage:
          mapStyleProfile.surfaceTexture === 'parchment'
            ? isLight
              ? 'radial-gradient(ellipse at 50% 45%, rgba(255,250,235,0.45) 0%, rgba(168,138,94,0.22) 100%)'
              : 'radial-gradient(ellipse at 50% 45%, rgba(84,64,40,0.28) 0%, rgba(12,9,5,0.55) 100%)'
            : mapStyleProfile.surfaceTexture === 'ocean-shelf'
              ? isLight
                ? 'radial-gradient(ellipse at 50% 42%, rgba(255,255,255,0.26) 0%, rgba(15,58,96,0.14) 100%)'
                : 'radial-gradient(ellipse at 50% 42%, rgba(32,102,158,0.22) 0%, rgba(2,10,24,0.45) 100%)'
              : mapStyleProfile.surfaceTexture === 'hillshade'
                ? isLight
                  ? 'linear-gradient(135deg, rgba(255,255,245,0.22) 0%, rgba(15,48,74,0.12) 100%)'
                  : 'linear-gradient(135deg, rgba(56,118,162,0.16) 0%, rgba(2,10,22,0.42) 100%)'
                : undefined,
      };

  return (
    <div
      ref={containerRef}
      data-testid="atlas-map-canvas"
      data-projection={projectionMode}
      data-projection-transition={morphState ? morphState.direction : 'idle'}
      data-region={regionFocus}
      data-metric={activeMetric}
      data-map-type={activeMapType}
      data-subregion={subregion}
      data-visual-theme={visualTheme}
      data-webgl-fallback={webglFallback ? 'on' : 'off'}
      data-cinematic-flyover={cinematicFlyover ? 'on' : 'off'}
      data-orbit-target={orbitAnchor.label}
      data-camera-pose={
        projectionMode === '3d'
          ? `3d:${rotation3d[0].toFixed(2)},${rotation3d[1].toFixed(2)},${zoom3d.toFixed(3)}`
          : `2d:${pan2d.x.toFixed(1)},${pan2d.y.toFixed(1)},${zoom2d.toFixed(3)}`
      }
      style={canvasBgStyle}
      className="atlas-globe-stage relative w-full h-full overflow-hidden select-none touch-none overscroll-none transition-colors duration-300"
    >
      {/* Subtle ambient atmospheric ocean illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 ocean-ambient-glow"
      />

      {/* Orbital starfield backdrop in Photorealism Mode whenever WebGL starfield is inactive */}
      {isPhotoreal && !useThreeGlobe && !hideLiveSurfaces && (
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

      {/* Hardware-Accelerated Three.js WebGL 3D Globe (kept warm & paused in 2D for instant re-entry) */}
      {shouldKeepThreeMounted && (
        <div
          ref={threeRevealWrapRef}
          aria-hidden="true"
          style={{
            opacity: assemblyActive
              ? assemblyThreeOpacityRef.current
              : hideLiveSurfaces
                ? 0
                : useThreeGlobe
                  ? 1
                  : 0,
            visibility: assemblyActive || (!hideLiveSurfaces && useThreeGlobe) ? 'visible' : 'hidden',
          }}
          className="pointer-events-none absolute inset-0 z-[2]"
        >
          <Suspense fallback={null}>
            <ThreeEarthCanvas
              width={size.width}
              height={size.height}
              visualTheme={visualTheme}
              rotation3d={rotation3d}
              zoom3d={zoom3d}
              centerOffset={globeCenterOffset}
              selectedCoords={selectedCoords}
              selectedFeature={selectedGeoFeature}
              selectedFillColor={selectedFillColor}
              globeAutoSpin={globeAutoSpin}
              particleLayers={particleLayers}
              showOceanWaves={showOceanWaves && viewVisibility.oceanContours}
              showAtmosphereClouds={viewVisibility.atmosphereClouds}
              showWeatherDisruptions={showWeatherDisruptions && viewVisibility.hazards}
              weatherDisruptions={weatherDisruptions}
              oceanTurmoil={oceanTurmoil}
              worldFeatures={features}
              active={isThreeActive}
              paused={pauseAmbientMotion}
              suppressFlows={solarIntroActive || assemblyActive}
              captureRef={threeCaptureRef}
              onReady={() => setThreeReady(true)}
              onWebglFallback={() => setWebglFallback(true)}
            />
          </Suspense>
        </div>
      )}

      {/* NASA Blue Marble 2D Flat Satellite Earth (or 3D canvas fallback if WebGL unavailable) */}
      {isPhotoreal && !useThreeGlobe && !hideLiveSurfaces && !assemblyActive && (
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
      {projectionMode === '2d' && !hideLiveSurfaces && !assemblyActive && showOceanWaves && viewVisibility.oceanContours && (
        <LivingOceanCanvas
          width={size.width}
          height={size.height}
          visualTheme={visualTheme}
          enabled={
            showOceanWaves &&
            viewVisibility.oceanContours &&
            !hideLiveSurfaces &&
            !assemblyActive &&
            !pauseAmbientMotion
          }
          pan2d={pan2d}
          zoom2d={zoom2d}
          oceanTurmoil={oceanTurmoil}
          projection={projection}
        />
      )}

      {/* Subtle topographical contour background (2D Vector Dark & Light modes only) */}
      {!isPhotoreal && projectionMode === '2d' && !hideLiveSurfaces && !assemblyActive && viewVisibility.oceanContours && (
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

      {/* Distant Solar System -> Warp-Speed Fly-In -> Spinning Blue Earth Opening Sequence */}
      {solarIntroActive && (
        <SolarSystemIntroCanvas
          width={size.width}
          height={size.height}
          visualTheme={visualTheme}
          zoom3d={zoom3d}
          globeCenterOffset={globeCenterOffset}
          featuresReady={simplifiedMorphFeatures.length > 0}
          destinationLabel={introTargetCountry?.name ?? null}
          onBeginHandoff={handleSolarBeginHandoff}
          onComplete={handleSolarComplete}
          onSkip={handleSolarSkip}
        />
      )}

      {/* Magnetic Sequential Country-Assembly Entrance onto the Bare Ocean Globe */}
      {assemblyActive && !morphState && morphStyledFeatures.length > 0 && (
        <GlobeAssemblyCanvas
          width={size.width}
          height={size.height}
          projectionMode={projectionMode}
          rotation3d={introAssemblyStartRotation3d ?? rotation3d}
          zoom3d={zoom3d}
          globeCenterOffset={globeCenterOffset}
          center2d={isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus].center2d : DEFAULT_GLOBAL_CENTER}
          baseScale2d={
            isContinentId(regionFocus)
              ? Math.min(size.width, size.height) * CONTINENT_BY_ID[regionFocus].scale2dFactor
              : Math.min(size.width / 5.4, size.height / 2.85)
          }
          styledFeatures={morphStyledFeatures}
          visualTheme={visualTheme}
          showGraticule={viewVisibility.graticule}
          useThreeUnderlay={!webglFallback && threeMountedOnce && threeReady}
          expectThreeUnderlay={!webglFallback && projectionMode === '3d'}
          fromSolarIntro={assemblyFromSolar}
          naturalSpinEnabled={globeAutoSpin || Boolean(resolvedIntroTarget)}
          targetCountry={resolvedIntroTarget}
          onEvolutionFrame={handleAssemblyEvolutionFrame}
          onRotationFrame={handleAssemblyRotationFrame}
          onComplete={handleAssemblyComplete}
        />
      )}

      {/* 60fps Continuous WebGL Vertex-Shader Folding / Flattening 2D <-> 3D Morph Canvas */}
      {morphState && (
        <ProjectionMorphCanvas
          key={morphState.seq}
          width={size.width}
          height={size.height}
          direction={morphState.direction}
          startProgress={morphState.startProgress}
          endpoint2d={morphState.endpoint2d}
          endpoint3d={morphState.endpoint3d}
          styledFeatures={morphStyledFeatures}
          pins={morphPins}
          visualTheme={visualTheme}
          activeMapType={activeMapType}
          showGraticule={viewVisibility.graticule}
          showSmallPins={viewVisibility.smallNationPins}
          useThreeUnderlay={!webglFallback && threeMountedOnce && threeReady}
          onProgress={handleMorphProgress}
          onComplete={handleMorphComplete}
        />
      )}

      {/* Main interactive D3 SVG viewport */}
      <svg
        ref={svgRef}
        role="img"
        aria-label={`LEFATSHE.WORLD interactive ${projectionMode === '3d' ? '3D globe' : '2D world'} data atlas focused on ${getRegionLabel(regionFocus)}`}
        width={size.width}
        height={size.height}
        style={
          solarIntroActive && !assemblyActive
            ? {
                opacity: 0,
                visibility: 'hidden',
              }
            : assemblyActive
              ? {
                  opacity: assemblySvgOpacityRef.current,
                  visibility: assemblySvgOpacityRef.current > 0.005 ? 'visible' : 'hidden',
                }
              : undefined
        }
        className={`atlas-map-svg relative z-10 block w-full h-full touch-none ${
          hideLiveSurfaces
            ? 'invisible opacity-0 pointer-events-none'
            : solarIntroActive || assemblyActive
              ? 'pointer-events-none'
              : isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onPointerLeave={() => {
          if (!dragRef.current.active) {
            setHovered(null);
            setHoveredCorridor(null);
            setHoveredDisruption(null);
          }
        }}
      >
        <defs>
          <radialGradient id="globeOceanGradDynamic" cx="36%" cy="34%" r="68%">
            <stop offset="0%" stopColor={mapStyleProfile.oceanGradStops[0]} />
            <stop offset="52%" stopColor={mapStyleProfile.oceanGradStops[1]} />
            <stop offset="100%" stopColor={mapStyleProfile.oceanGradStops[2]} />
          </radialGradient>
          <radialGradient id="globeRimGlow" cx="50%" cy="50%" r="50%">
            <stop offset="88%" stopColor="rgba(56,189,248,0)" />
            <stop
              offset="100%"
              stopColor={isLight ? 'rgba(2,132,199,0.2)' : 'rgba(56,189,248,0.18)'}
            />
          </radialGradient>
          {/* Continuous liquid-glass spherical clearcoat sheen unifying final 3D globe oceans & countries */}
          <radialGradient id="globeGlossSheen" cx="35%" cy="37%" r="64%" fx="32%" fy="34%">
            <stop
              offset="0%"
              stopColor={isLight ? 'rgba(255,255,255,0.24)' : 'rgba(224,242,254,0.20)'}
            />
            <stop
              offset="34%"
              stopColor={isLight ? 'rgba(224,242,254,0.08)' : 'rgba(125,211,252,0.06)'}
            />
            <stop offset="68%" stopColor="rgba(0,0,0,0)" />
            <stop
              offset="100%"
              stopColor={isLight ? 'rgba(15,23,42,0.12)' : 'rgba(2,6,23,0.22)'}
            />
          </radialGradient>
          {/* Subtle top specular highlight sheen for elevated 3D country cap */}
          <linearGradient id="countryPopoutSheen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(224,242,254,0.34)" />
            <stop offset="45%" stopColor="rgba(56,189,248,0.08)" />
            <stop offset="100%" stopColor="rgba(2,6,23,0.16)" />
          </linearGradient>
          {/* Lightweight cartographic surface patterns (zero heavy blur cost) */}
          <pattern id="atlasBlueprintGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke={isLight ? 'rgba(30, 58, 138, 0.08)' : 'rgba(125, 211, 252, 0.075)'}
              strokeWidth="0.7"
            />
          </pattern>
          <pattern id="atlasParchmentGrain" width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="5" r="0.65" fill={isLight ? 'rgba(120, 74, 32, 0.11)' : 'rgba(217, 179, 118, 0.08)'} />
            <circle cx="12" cy="14" r="0.55" fill={isLight ? 'rgba(92, 58, 30, 0.09)' : 'rgba(217, 179, 118, 0.06)'} />
            <line x1="0" y1="9" x2="18" y2="9" stroke={isLight ? 'rgba(120, 74, 32, 0.05)' : 'rgba(217, 179, 118, 0.04)'} strokeWidth="0.5" />
          </pattern>
          <pattern id="atlasGeologyStipple" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="3.5" cy="3.5" r="0.7" fill={isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(248, 250, 252, 0.09)'} />
            <circle cx="10.5" cy="10.5" r="0.6" fill={isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(248, 250, 252, 0.07)'} />
          </pattern>
        </defs>

        {/* Subtle lightweight surface texture overlay for blueprint/parchment/geology map types in 2D */}
        {!isPhotoreal && projectionMode === '2d' && mapStyleProfile.surfaceTexture === 'blueprint' && (
          <rect width={size.width} height={size.height} fill="url(#atlasBlueprintGrid)" pointerEvents="none" />
        )}
        {!isPhotoreal && projectionMode === '2d' && mapStyleProfile.surfaceTexture === 'parchment' && (
          <rect width={size.width} height={size.height} fill="url(#atlasParchmentGrain)" pointerEvents="none" />
        )}

        <g transform={transform2d}>
          {/* Ocean Sphere & Subtle Graticules */}
          {projectionMode === '3d' ? (
            <>
              <path
                d={spherePath}
                fill={
                  useThreeGlobe && threeReady
                    ? 'transparent'
                    : isPhotoreal && !useThreeGlobe
                      ? 'transparent'
                      : 'url(#globeOceanGradDynamic)'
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
                      : mapStyleProfile.graticuleColor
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
                    : mapStyleProfile.graticuleColor
                }
                strokeWidth={0.55 / Math.sqrt(zoom2d)}
              />
            )
          )}

          {/* Country Polygons (memoized for 60fps zoom, pan, hover & aircraft flyovers) */}
          {countryPolygonsLayer}

          {/* Subtle geological stipple / parchment texture over land in 2D */}
          {!isPhotoreal && projectionMode === '2d' && mapStyleProfile.surfaceTexture === 'geology' && (
            <rect
              x={-size.width}
              y={-size.height}
              width={size.width * 3}
              height={size.height * 3}
              fill="url(#atlasGeologyStipple)"
              pointerEvents="none"
            />
          )}

          {/* Subtle continuous curved clearcoat gloss pass over the 3D globe so oceans & countries stay seamlessly glossy */}
          {projectionMode === '3d' && (
            <path d={spherePath} fill="url(#globeGlossSheen)" pointerEvents="none" />
          )}

          {/* Specialized Cartographic Vector Overlays for all 27 Map Types */}
          {activeMapType !== 'choropleth' && (
            <MapTypeOverlayLayer
              activeMapType={activeMapType}
              subOptions={mapSubOptions}
              activeMetric={activeMetric}
              projectionMode={projectionMode}
              projection={projection}
              pathGenerator={pathGen}
              rotation3d={rotation3d}
              zoomScale={projectionMode === '2d' ? zoom2d : zoom3d}
              visualTheme={visualTheme}
              countries={Object.values(countriesByIso3)}
              overviewByIso3={overviewByIso3}
              worldFeatures={features?.features ?? []}
              selectedIso3={selectedIso3}
            />
          )}

          {/* Elevated 3D Country Pop-Out Relief + Luminous Pulsing Border Glow (Zero Center Dot) */}
          <g pointerEvents="none">
            {hoveredFeaturePath && (
              <>
                <path
                  d={hoveredFeaturePath}
                  fill="none"
                  stroke={isLight ? '#0EA5E9' : '#38BDF8'}
                  strokeWidth={(projectionMode === '2d' ? 4.4 : 3.8) / (projectionMode === '2d' ? Math.sqrt(zoom2d) : 1)}
                  strokeLinejoin="round"
                  strokeOpacity={isLight ? 0.24 : 0.3}
                />
                <path
                  d={hoveredFeaturePath}
                  fill="none"
                  stroke={isLight ? '#0284C7' : '#BAE6FD'}
                  strokeWidth={(projectionMode === '2d' ? 1.85 : 1.65) / (projectionMode === '2d' ? Math.sqrt(zoom2d) : 1)}
                  strokeLinejoin="round"
                  strokeOpacity={0.96}
                />
              </>
            )}

            {/* 2D Map 3D Extruded Pop-Out Country Relief + Glowing Pulsing Perimeter */}
            {selectedFeaturePath && projectionMode === '2d' && (() => {
              const liftScale = 1 / Math.sqrt(Math.max(0.75, zoom2d));
              const bevelStep = 1.6 * liftScale;
              return (
                <g key={`popout-2d-${selectedIso3}`} data-testid="selected-country-popout-2d">
                  {/* Soft layered ambient ground shadow directly beneath the lifted country (zero SVG blur cost) */}
                  <g transform={`translate(${2.2 * liftScale}, ${6.4 * liftScale})`}>
                    <path
                      d={selectedFeaturePath}
                      fill={isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(2, 6, 23, 0.34)'}
                    />
                  </g>
                  <g transform={`translate(${1.3 * liftScale}, ${4.2 * liftScale})`}>
                    <path
                      d={selectedFeaturePath}
                      fill={isLight ? 'rgba(15, 23, 42, 0.2)' : 'rgba(2, 6, 23, 0.52)'}
                    />
                  </g>

                  {/* Stepped 3D extruded bevel walls giving tangible physical height off the map */}
                  <g transform={`translate(0, ${-bevelStep * 0.4})`}>
                    <path
                      d={selectedFeaturePath}
                      fill={isLight ? '#0369A1' : '#0C4A6E'}
                      fillOpacity={0.92}
                      stroke={isLight ? '#0284C7' : '#0891B2'}
                      strokeWidth={1.1 * liftScale}
                      strokeLinejoin="round"
                    />
                  </g>
                  <g transform={`translate(0, ${-bevelStep * 1.4})`}>
                    <path
                      d={selectedFeaturePath}
                      fill={isLight ? '#0284C7' : '#075985'}
                      fillOpacity={0.94}
                      stroke={isLight ? '#38BDF8' : '#06B6D4'}
                      strokeWidth={0.9 * liftScale}
                      strokeLinejoin="round"
                    />
                  </g>

                  {/* Elevated popped-out top cap + glowing pulsing border halo */}
                  <g className="country-popout-lift">
                    {/* Outer luminous pulsing halo around the lifted perimeter */}
                    <path
                      d={selectedFeaturePath}
                      fill="none"
                      stroke={isLight ? '#0EA5E9' : '#22D3EE'}
                      strokeWidth={6.5 * liftScale}
                      strokeLinejoin="round"
                      className="country-border-glow-pulse"
                    />
                    {/* Elevated solid top country face preserving active heatmap fill */}
                    <path
                      d={selectedFeaturePath}
                      fill={
                        viewVisibility.heatmap && selectedFillColor
                          ? selectedFillColor
                          : isLight
                            ? '#0284C7'
                            : '#0E7490'
                      }
                      fillOpacity={isPhotoreal ? Math.max(0.52, photorealOverlayOpacity + 0.24) : 0.98}
                    />
                    {/* Top bevel specular sheen */}
                    <path
                      d={selectedFeaturePath}
                      fill="url(#countryPopoutSheen)"
                    />
                    {/* Mid translucent glow halo (GPU-fast vector stroke, zero feGaussianBlur) */}
                    <path
                      d={selectedFeaturePath}
                      fill="none"
                      stroke={isLight ? '#38BDF8' : '#7DD3FC'}
                      strokeWidth={4.2 * liftScale}
                      strokeLinejoin="round"
                      strokeOpacity={isLight ? 0.38 : 0.44}
                    />
                    {/* Crisp inner luminous rim contour */}
                    <path
                      ref={selectedContourRef}
                      data-testid="selected-country-contour"
                      d={selectedFeaturePath}
                      fill="none"
                      stroke="#E0F2FE"
                      strokeWidth={2.05 * liftScale}
                      strokeLinejoin="round"
                    />
                  </g>
                </g>
              );
            })()}

            {/* 3D Globe Luminous Pulsing Border Halo synced over Three.js 3D Extruded Relief */}
            {selectedFeaturePath && projectionMode === '3d' && (
              <g key={`popout-3d-${selectedIso3}`} data-testid="selected-country-popout-3d">
                {/* Wide ambient pulsing cyan halo around the lifted 3D country */}
                <path
                  d={selectedFeaturePath}
                  fill="none"
                  stroke={isLight ? '#0EA5E9' : '#22D3EE'}
                  strokeWidth={7.5}
                  strokeLinejoin="round"
                  strokeOpacity={0.28}
                  className="country-border-glow-pulse"
                />
                {/* Mid luminous halo (GPU-fast vector stroke, zero feGaussianBlur) */}
                <path
                  d={selectedFeaturePath}
                  fill="none"
                  stroke={isLight ? '#38BDF8' : '#7DD3FC'}
                  strokeWidth={4.0}
                  strokeLinejoin="round"
                  strokeOpacity={0.46}
                />
                {/* Crisp inner luminous rim contour */}
                <path
                  ref={selectedContourRef}
                  data-testid="selected-country-contour"
                  d={selectedFeaturePath}
                  fill="none"
                  stroke="#E0F2FE"
                  strokeWidth={2.0}
                  strokeLinejoin="round"
                />
              </g>
            )}
          </g>

          {/* Smooth GPU-Accelerated Ocean Beacon Pins for Global & Regional Island / Small Nations */}
          {viewVisibility.smallNationPins && (
          <g>
            {renderedPins.map(({ pin, country, x, y, horizonOpacity, horizonScale }) => {
              if (!country) return null;
              const isSubregionMatch =
                regionFocus === 'global' ||
                subregion === 'All' ||
                getCountryCanonicalSubregion(country, regionFocus) === subregion;
              const pt = getOverviewMetricPoint(overviewByIso3[country.cca3], activeMetric);
              const color = getChoroplethColor(pt?.value, choroplethScale);
              const isSelected = selectedIso3 === country.cca3;
              const isCompared = compareIso3s.includes(country.cca3);
              const isHovered = hovered?.country.cca3 === country.cca3;
              const focusOpacity = computeSmallPinFocusOpacity({
                hasSelection: Boolean(selectedIso3),
                isSelected,
                isCompared,
                isHovered,
                isSubregionMatch,
              });
              const combinedOpacity = Math.max(0, Math.min(1, focusOpacity * horizonOpacity));
              const interactiveScale = isSelected ? 1.24 : isHovered ? 1.18 : 1;
              const innerScale = horizonScale * interactiveScale;
              const showLabel =
                isHovered ||
                isSelected ||
                (projectionMode === '2d' && zoom2d >= 1.42) ||
                (projectionMode === '3d' && zoom3d >= 1.55 && horizonOpacity > 0.78);
              const isIsland = pin.isIsland !== false;

              return (
                <g
                  key={pin.iso3}
                  transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${inversePinScale.toFixed(4)})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${country.name} (${isIsland ? 'island nation' : 'small nation'})`}
                  data-testid={`small-nation-pin-${pin.iso3}`}
                  className="atlas-pin-node cursor-pointer focus:outline-none"
                  style={{ opacity: combinedOpacity }}
                  onPointerMove={(e) => {
                    updateCountryHover(country, e.clientX, e.clientY, e.pointerType);
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'touch') return;
                    if (hoveredRef.current?.country.cca3 === country.cca3) {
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
                  {/* Generous invisible hit-target for effortless hovering & tapping */}
                  <circle r={16} fill="transparent" />

                  {/* Inner animated beacon group — scales smoothly independent of globe coordinate motion */}
                  <g
                    className="island-pin-inner"
                    style={{ transform: `scale(${innerScale.toFixed(4)})` }}
                  >
                    {/* Soft expanding ripple on hover or active selection */}
                    {(isHovered || isSelected) && (
                      <circle
                        r={10.5}
                        fill="none"
                        stroke={
                          isSelected
                            ? isLight
                              ? '#0284C7'
                              : '#38BDF8'
                            : isLight
                              ? 'rgba(2, 132, 199, 0.55)'
                              : 'rgba(56, 189, 248, 0.65)'
                        }
                        strokeWidth={1.25}
                        className="island-pin-ripple"
                      />
                    )}

                    {/* Outer ocean halo ring for island nations */}
                    {isIsland && (
                      <circle
                        r={isSelected || isHovered ? 10.2 : 8.4}
                        fill="none"
                        stroke={
                          isSelected
                            ? isLight
                              ? 'rgba(2, 132, 199, 0.52)'
                              : 'rgba(125, 211, 252, 0.65)'
                            : isHovered
                              ? isLight
                                ? 'rgba(2, 132, 199, 0.42)'
                                : 'rgba(56, 189, 248, 0.55)'
                              : isLight
                                ? 'rgba(14, 165, 233, 0.24)'
                                : 'rgba(125, 211, 252, 0.26)'
                        }
                        strokeWidth={isSelected ? 1.2 : 0.85}
                        className="island-pin-ring"
                      />
                    )}

                    {/* Frosted glass disc */}
                    <circle
                      r={isSelected || isHovered ? 7.6 : 6.4}
                      fill={isLight ? 'rgba(255, 255, 255, 0.90)' : 'rgba(15, 23, 42, 0.76)'}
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
                              ? 'rgba(15,23,42,0.26)'
                              : 'rgba(255,255,255,0.44)'
                      }
                      strokeWidth={isSelected ? 1.55 : 0.95}
                      className="island-pin-ring"
                    />

                    {/* Metric-colored core jewel */}
                    <circle
                      r={3.5}
                      fill={color}
                      stroke={isLight ? '#FFFFFF' : 'rgba(255,255,255,0.94)'}
                      strokeWidth={0.9}
                    />
                  </g>

                  {/* Smooth reveal country label */}
                  <text
                    x={12.5}
                    y={3.5}
                    fill={isLight ? '#0F172A' : isSelected ? '#FFFFFF' : '#E2E8F0'}
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    className="island-pin-label"
                    style={{
                      opacity: showLabel ? 1 : 0,
                      transform: showLabel ? 'translateX(0px)' : 'translateX(-4px)',
                      paintOrder: 'stroke',
                      stroke: isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(9, 13, 22, 0.92)',
                      strokeWidth: '3px',
                      strokeLinejoin: 'round',
                    }}
                  >
                    {pin.name}
                  </text>
                </g>
              );
            })}
          </g>
          )}

          {/* Interactive 3D & 2D Clickable & Hoverable Aviation & Trade Corridor Hit-Targets */}
          {interactiveCorridorPaths.length > 0 && onSelectCorridor && (
            <g>
              {interactiveCorridorPaths.map(({ corridor, d }) => {
                const isActiveHighlight =
                  hoveredCorridor?.corridor.id === corridor.id ||
                  selectedCorridorId === corridor.id;
                const highlightStroke =
                  corridor.kind === 'air'
                    ? isLight
                      ? '#0284C7'
                      : '#7DD3FC'
                    : corridor.colorHex;
                const hitWidth =
                  projectionMode === '3d' ? 14 : 16 / Math.sqrt(zoom2d);
                return (
                  <g key={`corridor-hit-group-${corridor.id}`}>
                    {isActiveHighlight && (
                      <path
                        d={d}
                        fill="none"
                        stroke={highlightStroke}
                        strokeWidth={projectionMode === '3d' ? 2.4 : 2.6 / Math.sqrt(zoom2d)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.92}
                        className="pointer-events-none"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={hitWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="cursor-pointer focus:outline-none"
                      role="button"
                      tabIndex={0}
                      aria-label={
                        corridor.kind === 'air' && corridor.iataPair
                          ? `Inspect flight route ${corridor.iataPair} ${corridor.name}`
                          : `Inspect trade corridor ${corridor.name} ($${corridor.annualTradeValueUsdBillions}B/yr)`
                      }
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'touch' || dragRef.current.active) return;
                        const rect = containerRef.current?.getBoundingClientRect();
                        if (!rect) return;
                        setHoveredCorridor({
                          corridor,
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top,
                        });
                      }}
                      onPointerMove={(e) => {
                        if (e.pointerType === 'touch' || dragRef.current.active) return;
                        const rect = containerRef.current?.getBoundingClientRect();
                        if (!rect) return;
                        setHoveredCorridor({
                          corridor,
                          x: e.clientX - rect.left,
                          y: e.clientY - rect.top,
                        });
                      }}
                      onPointerLeave={() => {
                        setHoveredCorridor((prev) =>
                          prev?.corridor.id === corridor.id ? null : prev
                        );
                      }}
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
                    />
                  </g>
                );
              })}
            </g>
          )}

          {selectedIso3 && !solarIntroActive && !assemblyActive && (() => {
            const origin = countriesByIso3[selectedIso3];
            const originLatLng = origin?.latlng;
            if (!origin || !originLatLng) return null;
            const partners = tradePartnersFor(selectedIso3)
              .map((row) => {
                const meta = countriesByIso3[row.iso3];
                if (!meta?.latlng) return null;
                return {
                  iso3: row.iso3,
                  name: meta.name,
                  sharePct: row.sharePct,
                  lon: meta.latlng[1],
                  lat: meta.latlng[0],
                };
              })
              .filter((row): row is NonNullable<typeof row> => row !== null);
            if (partners.length === 0) return null;
            return (
              <TradePartnerArcs
                originName={origin.name}
                originLon={originLatLng[1]}
                originLat={originLatLng[0]}
                partners={partners}
                project={(lonLat) => {
                  if (projectionMode === '3d') {
                    const centerLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
                    if (geoDistance(lonLat, centerLonLat) > Math.PI / 2 - 0.04) {
                      return null;
                    }
                  }
                  const point = projection(lonLat);
                  return point ? [point[0], point[1]] : null;
                }}
              />
            );
          })()}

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
                      onPointerMove={(e) => {
                        if (e.pointerType === 'touch') return;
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
                      onPointerLeave={(e) => {
                        if (e.pointerType === 'touch') return;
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
          {/* Cinematic Elevated Great-Circle Flyover Arc, Ground Shadow, Contrail & Oriented Jet Craft */}
          {flightArc && (() => {
            const pts = interpolateGreatCircleWaypoints([flightArc.from, flightArc.to], 46)
              .map((coord) => {
                if (projectionMode === '3d') {
                  const centerLonLat: [number, number] = [-rotation3d[0], -rotation3d[1]];
                  if (geoDistance(coord, centerLonLat) > Math.PI / 2 - 0.02) return null;
                }
                return projection(coord);
              })
              .filter((p): p is [number, number] => Boolean(p && Number.isFinite(p[0]) && Number.isFinite(p[1])));
            const frame = buildFlightArcFrame(pts, flightArc.progress, {
              maxLiftPx: projectionMode === '3d' ? 0 : undefined,
              trailSpan: 0.32,
            });
            if (!frame) return null;

            const fadeOpacity = flightArc.progress >= 0.99 ? 0.45 : 0.98;
            const craftScale = inversePinScale * (0.94 + frame.altitudeFactor * 0.42);
            const shadowScale = inversePinScale * (0.85 - frame.altitudeFactor * 0.22);
            const arrivalPulse = Math.max(0, (flightArc.progress - 0.55) / 0.45);

            return (
              <g
                data-testid="flight-trajectory-arc"
                pointerEvents="none"
                style={{ opacity: fadeOpacity, transition: 'opacity 260ms ease-out' }}
              >
                {/* 1. Subtle unlifted ground shadow arc (2D altitude depth cue) */}
                {projectionMode === '2d' && (
                  <path
                    d={frame.groundShadowPath}
                    fill="none"
                    stroke={isLight ? '#0F172A' : '#020617'}
                    strokeOpacity={isLight ? 0.14 : 0.42}
                    strokeWidth={2.2 * inversePinScale}
                    strokeLinecap="round"
                  />
                )}

                {/* 2. Planned elevated great-circle guide track */}
                <path
                  d={frame.fullArcPath}
                  fill="none"
                  stroke={isLight ? '#0284C7' : '#38BDF8'}
                  strokeOpacity={isLight ? 0.26 : 0.24}
                  strokeWidth={1.45 * inversePinScale}
                  strokeDasharray={`${5.5 * inversePinScale} ${4.5 * inversePinScale}`}
                  strokeLinecap="round"
                />

                {/* 3. Completed arc soft luminous trace */}
                {frame.completedPath && (
                  <path
                    d={frame.completedPath}
                    fill="none"
                    stroke={isLight ? '#0284C7' : '#38BDF8'}
                    strokeOpacity={0.34}
                    strokeWidth={2.4 * inversePinScale}
                    strokeLinecap="round"
                  />
                )}

                {/* 4. High-energy contrail bloom + hot inner core behind the craft */}
                {frame.contrailPath && (
                  <>
                    <path
                      d={frame.contrailPath}
                      fill="none"
                      stroke={isLight ? '#0EA5E9' : '#22D3EE'}
                      strokeOpacity={isLight ? 0.28 : 0.34}
                      strokeWidth={6.5 * inversePinScale}
                      strokeLinecap="round"
                    />
                    <path
                      d={frame.contrailPath}
                      fill="none"
                      stroke={isLight ? '#0369A1' : '#E0F2FE'}
                      strokeOpacity={0.92}
                      strokeWidth={2.2 * inversePinScale}
                      strokeLinecap="round"
                    />
                  </>
                )}

                {/* 5. Departure origin beacon */}
                <g transform={`translate(${frame.origin.x}, ${frame.origin.y}) scale(${inversePinScale})`}>
                  <circle
                    r={5.5}
                    fill="none"
                    stroke={isLight ? '#0284C7' : '#38BDF8'}
                    strokeWidth={1.2}
                    strokeOpacity={0.48}
                  />
                  <circle r={2.3} fill={isLight ? '#0284C7' : '#7DD3FC'} />
                </g>

                {/* 6. Destination landing reticle (brightens & locks in as craft approaches) */}
                <g transform={`translate(${frame.destination.x}, ${frame.destination.y}) scale(${inversePinScale})`}>
                  <circle
                    r={7.5 + arrivalPulse * 8}
                    fill="none"
                    stroke={isLight ? '#0284C7' : '#22D3EE'}
                    strokeWidth={1.3}
                    strokeOpacity={0.22 + arrivalPulse * 0.45}
                    className="weather-radar-ring"
                  />
                  <circle
                    r={4.8}
                    fill={isLight ? '#0284C7' : '#22D3EE'}
                    fillOpacity={0.18 + arrivalPulse * 0.25}
                    stroke={isLight ? '#0369A1' : '#E0F2FE'}
                    strokeWidth={1.2}
                  />
                  <circle r={2} fill={isLight ? '#0369A1' : '#FFFFFF'} />
                </g>

                {/* 7. Ground shadow silhouette directly beneath the flying aircraft in 2D */}
                {projectionMode === '2d' && frame.altitudeFactor > 0.04 && (
                  <g
                    transform={`translate(${frame.shadow.x}, ${frame.shadow.y}) rotate(${frame.headingDeg}) scale(${shadowScale})`}
                    opacity={isLight ? 0.22 : 0.45}
                  >
                    <path
                      d="M 9 0 L -2.5 -6.5 L -0.5 -1.4 L -7.5 -2.8 L -6 0 L -7.5 2.8 L -0.5 1.4 L -2.5 6.5 Z"
                      fill="#020617"
                    />
                  </g>
                )}

                {/* 8. Sculpted Delta Jet / Flyover Craft oriented smoothly along heading */}
                <g
                  data-testid="flight-aircraft-craft"
                  transform={`translate(${frame.aircraft.x}, ${frame.aircraft.y}) rotate(${frame.headingDeg}) scale(${craftScale})`}
                >
                  {/* Ambient luminous aura around flying craft */}
                  <circle
                    r={13}
                    fill={isLight ? '#0284C7' : '#38BDF8'}
                    fillOpacity={isLight ? 0.16 : 0.22}
                  />
                  {/* Afterburner slipstream glow */}
                  <ellipse
                    cx={-7.5}
                    cy={0}
                    rx={5.5}
                    ry={2.1}
                    fill={isLight ? '#0EA5E9' : '#22D3EE'}
                    fillOpacity={0.68}
                  />
                  {/* Sleek aircraft silhouette (nose pointing +X) */}
                  <path
                    d="M 10.5 0 L 2.2 -1.9 L -2.6 -8.2 L -4.4 -7.4 L -1.6 -1.6 L -7.4 -1.2 L -9.2 -3.6 L -10.4 -3.1 L -8.6 0 L -10.4 3.1 L -9.2 3.6 L -7.4 1.2 L -1.6 1.6 L -4.4 7.4 L -2.6 8.2 L 2.2 1.9 Z"
                    fill={isLight ? '#0369A1' : '#F0F9FF'}
                    stroke={isLight ? '#FFFFFF' : '#22D3EE'}
                    strokeWidth={0.95}
                    strokeLinejoin="round"
                  />
                  {/* Cockpit / nose specular highlight */}
                  <circle cx={4.2} cy={0} r={1.2} fill={isLight ? '#BAE6FD' : '#FFFFFF'} />
                </g>
              </g>
            );
          })()}
        </g>
      </svg>

      {/* Auto-fading Interactive Liquid Glass Flight Telemetry HUD */}
      <AnimatePresence>
        {flightArc && (() => {
          const pct = Math.max(0, Math.min(100, Math.round(flightArc.progress * 100)));
          const phaseLabel =
            flightArc.progress >= 0.96
              ? 'Arrived'
              : flightArc.progress < 0.24
                ? 'Climbing'
                : flightArc.progress < 0.76
                  ? 'Cruising'
                  : 'Approaching';
          // On tablet/mobile (< 1024px) while CountryDrawer is open, skip the transient flight badge so it never overlaps the drawer
          if (drawerOpen && size.width < 1024) return null;
          const badgeCenteredInOpenMap =
            drawerOpen && size.width >= 1024
              ? Math.round(Math.max(160, (size.width - 616 - 96) / 2))
              : null;
          const useLowerRow = drawerOpen || size.width < 1180;
          return (
            <motion.div
              key="flight-telemetry-hud"
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              data-testid="flight-telemetry-badge"
              aria-live="polite"
              style={badgeCenteredInOpenMap !== null ? { left: `${badgeCenteredInOpenMap}px` } : undefined}
              className={`pointer-events-auto fixed ${
                badgeCenteredInOpenMap === null ? 'left-1/2' : ''
              } ${
                useLowerRow ? 'top-[var(--atlas-hud-top-lower)]' : 'top-[var(--atlas-hud-top)]'
              } z-30 -translate-x-1/2 flex flex-col gap-1.5 rounded-2xl liquid-glass modal-luminous-shell px-4 py-2 text-xs text-slate-900 dark:text-cyan-50 min-w-[248px] max-w-[92vw]`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 ring-1 ring-cyan-500/30">
                    <Plane className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                        {phaseLabel}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <strong className="truncate font-display text-xs font-semibold text-slate-950 dark:text-white">
                        {flightArc.label}
                      </strong>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] font-medium text-cyan-700 dark:text-cyan-300 tabular-nums">
                    {flightArc.distanceKm.toLocaleString()} km
                  </span>
                  {flightArc.progress < 0.96 && (
                    <button
                      type="button"
                      data-testid="flight-skip-btn"
                      onClick={handleSkipFlight}
                      title="Skip flyover animation"
                      aria-label="Skip flyover animation"
                      className="glass-interactive inline-flex items-center gap-1 rounded-lg bg-slate-900/5 dark:bg-white/10 px-2 py-0.5 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-cyan-500/20 hover:text-cyan-900 dark:hover:text-cyan-100"
                    >
                      <FastForward className="h-3 w-3" aria-hidden="true" />
                      <span>Skip</span>
                    </button>
                  )}
                </div>
              </div>
              {/* Smooth luminous flight progress track */}
              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-emerald-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </motion.div>
          );
        })()}
        {cinematicFlyover && !flightArc && !(drawerOpen && size.width < 1024) && (
          <motion.div
            key="cinematic-flyover-hud"
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            data-testid="cinematic-flyover-hud"
            aria-live="polite"
            style={
              drawerOpen && size.width >= 1024
                ? {
                    left: `${Math.round(Math.max(160, (size.width - 616 - 96) / 2))}px`,
                  }
                : undefined
            }
            className={`pointer-events-auto fixed ${
              drawerOpen && size.width >= 1024 ? '' : 'left-1/2'
            } ${
              drawerOpen || size.width < 1180 ? 'top-[var(--atlas-hud-top-lower)]' : 'top-[var(--atlas-hud-top)]'
            } z-30 -translate-x-1/2 flex items-center gap-2.5 rounded-full liquid-glass modal-luminous-shell px-3.5 py-1.5 text-xs text-slate-900 dark:text-cyan-50 max-w-[90vw]`}
          >
            <span className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/18 text-cyan-700 dark:text-cyan-300 ring-1 ring-cyan-500/35">
              <Orbit className="h-3 w-3 animate-[spin_6s_linear_infinite]" aria-hidden="true" />
            </span>
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                Cinematic Fly-Over
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <strong className="truncate font-display text-xs font-semibold text-slate-950 dark:text-white">
                {orbitAnchor.label}
              </strong>
            </div>
            <button
              type="button"
              data-testid="cinematic-flyover-stop-btn"
              onClick={() => onStopCinematicFlyover?.()}
              aria-label="Stop cinematic fly-over"
              title="Stop cinematic fly-over (Press C or drag map)"
              className="glass-interactive ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900/12 dark:border-white/15 bg-slate-900/5 dark:bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/45 hover:bg-cyan-500/20 hover:text-cyan-950 dark:hover:text-cyan-50"
            >
              <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2D Animated 4-Modality Trade & Connectivity Particle Overlay (only after intro & continent assembly) */}
      {projectionMode === '2d' && !isMorphing && !assemblyActive && !solarIntroActive && !pauseAmbientMotion && (
        <ParticleFlowsCanvas
          width={size.width}
          height={size.height}
          projection={projection}
          pan2d={pan2d}
          zoom2d={zoom2d}
          visualTheme={visualTheme}
          particleLayers={particleLayers}
          selectedCorridorId={selectedCorridorId}
          hoveredCorridorId={hoveredCorridor?.corridor.id ?? null}
        />
      )}

      {/* Live Orbital Coordinates & Quiet Interaction Hint */}
      {!selectedIso3 && viewVisibility.mapHints && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-20 right-5 z-10 hidden lg:flex items-center gap-2 text-[11px] text-slate-600/85 dark:text-slate-400/80 select-none"
        >
          {projectionMode === '3d' && (() => {
            const rawLon = ((-rotation3d[0] + 540) % 360) - 180;
            const rawLat = Math.max(-90, Math.min(90, -rotation3d[1]));
            const latDir = rawLat >= 0 ? 'N' : 'S';
            const lonDir = rawLon >= 0 ? 'E' : 'W';
            return (
              <>
                <span className="font-mono text-[10.5px] font-medium text-cyan-700/90 dark:text-cyan-300/85 tabular-nums">
                  {Math.abs(rawLat).toFixed(1)}° {latDir} · {Math.abs(rawLon).toFixed(1)}° {lonDir} · {zoom3d.toFixed(2)}×
                </span>
                <span>·</span>
              </>
            );
          })()}
          <span>{projectionMode === '3d' ? 'Drag to rotate globe' : 'Drag to pan'}</span>
          <span>·</span>
          <span>Scroll or double-click to zoom</span>
          <span>·</span>
          <span>Press / to search</span>
        </div>
      )}

      {/* Loading overlay while 50m TopoJSON loads */}
      {!features && !solarIntroActive && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-100/92 dark:bg-[#090D16]/90">
          <div className="liquid-glass rounded-xl px-6 py-4 text-center">
            <div className="mx-auto mb-2.5 h-5 w-5 animate-spin rounded-full border-2 border-cyan-600 dark:border-cyan-400 border-t-transparent" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Loading 50m World Atlas geometry…
            </p>
          </div>
        </div>
      )}

      {/* Smart Liquid-Glass Country Hover Tooltip */}
      {hovered && !hoveredCorridor && !hoveredDisruption &&
        createPortal(
          <motion.div
            ref={countryTooltipRef}
            key="country-hover-tooltip"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="tooltip"
            data-testid="country-hover-tooltip"
            data-floating-layer=""
            style={computeCountryTooltipCoords(hoverPosRef.current.x, hoverPosRef.current.y)}
            className="pointer-events-none fixed z-[85] w-[274px] overflow-hidden rounded-2xl liquid-glass modal-luminous-shell px-3.5 py-3 text-left"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent"
            />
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
                <div className="truncate text-[11.5px] text-slate-600 dark:text-slate-400">
                  {hovered.country.africaSubregion ?? hovered.country.subregion}
                  <span aria-hidden="true"> · </span>
                  {hovered.country.capital}
                </div>
              </div>
            </div>

            <div className="mt-2.5 border-t border-slate-900/10 dark:border-white/10 pt-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span>{activeMetricMeta.label}</span>
                {hoveredMetricPoint && (
                  <span className="font-mono text-[10.5px] tabular-nums">
                    {hoveredMetricPoint.year}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-base font-semibold text-slate-950 dark:text-slate-50 tabular-nums">
                  {typeof hoveredMetricPoint?.value === 'number' &&
                  Number.isFinite(hoveredMetricPoint.value) ? (
                    <AnimatedMetricValue
                      value={hoveredMetricPoint.value}
                      scopeKey={`${activeMetric}`}
                      format={(v) => formatMetricValue(activeMetric, v)}
                      durationMs={380}
                    />
                  ) : (
                    formatMetricValue(activeMetric, hoveredMetricPoint?.value)
                  )}
                </span>
                {overviewByIso3[hovered.country.cca3]?.gdpGrowth?.value !== undefined && (
                  <span
                    className={`font-mono text-[11px] font-medium tabular-nums ${
                      (overviewByIso3[hovered.country.cca3]?.gdpGrowth?.value ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {(overviewByIso3[hovered.country.cca3]?.gdpGrowth?.value ?? 0) >= 0 ? '+' : ''}
                    {(() => {
                      const growth = overviewByIso3[hovered.country.cca3]?.gdpGrowth?.value;
                      return typeof growth === 'number' && Number.isFinite(growth)
                        ? `${growth.toFixed(1)}% YoY`
                        : '';
                    })()}
                  </span>
                )}
              </div>
              {hoveredMetricShare !== null && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-400 transition-[width] duration-150"
                    style={{ width: `${hoveredMetricShare}%` }}
                  />
                </div>
              )}
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="truncate">
                  {hoveredRegionRank
                    ? `#${hoveredRegionRank.rank} of ${hoveredRegionRank.total} · ${getRegionLabel(regionFocus)}`
                    : hovered.country.region}
                </span>
                <span className="shrink-0 font-medium text-cyan-700 dark:text-cyan-300">
                  Fly & inspect →
                </span>
              </div>
            </div>
          </motion.div>,
          document.body
        )}

      {/* Interactive Trade / Aviation Corridor Hover Tooltip */}
      {hoveredCorridor && !hoveredDisruption &&
        createPortal(
          <motion.div
            key={`corridor-tooltip-${hoveredCorridor.corridor.id}`}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            role="tooltip"
            data-testid="corridor-hover-tooltip"
            data-floating-layer=""
            style={placeOnMap(
              containerRef.current,
              Math.min(size.width - 292, Math.max(12, hoveredCorridor.x + 16)),
              Math.min(size.height - 160, Math.max(68, hoveredCorridor.y - 16)),
              278,
              170
            )}
            className="pointer-events-none fixed z-[85] w-[278px] overflow-hidden rounded-2xl liquid-glass modal-luminous-shell px-3.5 py-3 text-left"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent"
            />
            <div className="flex items-center justify-between gap-2 text-[10.5px]">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      hoveredCorridor.corridor.kind === 'air'
                        ? '#38BDF8'
                        : hoveredCorridor.corridor.colorHex,
                  }}
                />
                {hoveredCorridor.corridor.kind === 'air'
                  ? hoveredCorridor.corridor.iataPair ?? 'Commercial Aviation'
                  : hoveredCorridor.corridor.kind === 'shipping'
                    ? 'Maritime Corridor'
                    : hoveredCorridor.corridor.kind === 'rail'
                      ? 'Rail & Land Freight'
                      : 'Subsea Fiber Cable'}
              </span>
              <span className="font-mono font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                {hoveredCorridor.corridor.annualTradeValueLabel}
              </span>
            </div>
            <div className="mt-1 font-display text-sm font-semibold leading-snug text-slate-950 dark:text-white">
              {hoveredCorridor.corridor.name}
            </div>
            {hoveredCorridor.corridor.kind === 'air' &&
            (hoveredCorridor.corridor.distanceKm || hoveredCorridor.corridor.typicalFlightTime) ? (
              <div className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-slate-600 dark:text-slate-300 tabular-nums">
                {hoveredCorridor.corridor.distanceKm && (
                  <span>{hoveredCorridor.corridor.distanceKm.toLocaleString()} km</span>
                )}
                {hoveredCorridor.corridor.typicalFlightTime && (
                  <>
                    <span className="opacity-40">·</span>
                    <span>{hoveredCorridor.corridor.typicalFlightTime}</span>
                  </>
                )}
              </div>
            ) : null}
            <div className="mt-1 truncate text-[11px] text-slate-600 dark:text-slate-400">
              {hoveredCorridor.corridor.kind === 'air' && hoveredCorridor.corridor.airlines?.length
                ? hoveredCorridor.corridor.airlines.slice(0, 3).join(' · ')
                : hoveredCorridor.corridor.keyHubs.slice(0, 3).join(' · ')}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-900/10 dark:border-white/10 pt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 truncate">
                <Route className="h-3 w-3 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                {hoveredCorridor.corridor.annualVolumeLabel}
              </span>
              <span className="shrink-0 font-medium text-sky-700 dark:text-sky-300">
                Click to inspect
              </span>
            </div>
          </motion.div>,
          document.body
        )}

      {/* Live Weather Disruption Hover Tooltip */}
      {hoveredDisruption &&
        createPortal(
          <motion.div
            key={`disruption-tooltip-${hoveredDisruption.event.id}`}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
            role="tooltip"
            data-testid="disruption-hover-tooltip"
            data-floating-layer=""
            style={placeOnMap(
              containerRef.current,
              Math.min(size.width - 284, Math.max(12, hoveredDisruption.x + 16)),
              Math.min(size.height - 150, Math.max(68, hoveredDisruption.y - 16)),
              268,
              160
            )}
            className="pointer-events-none fixed z-[85] w-[268px] rounded-2xl liquid-glass modal-luminous-shell px-3.5 py-3 text-left"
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
              <span className="font-medium text-cyan-700 dark:text-cyan-300">Inspect →</span>
            </div>
          </motion.div>,
          document.body
        )}
    </div>
  );
});
