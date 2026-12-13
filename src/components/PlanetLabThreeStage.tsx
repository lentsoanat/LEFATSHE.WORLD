/**
 * Unified interactive Three.js WebGL2 3D simulator stage for Planet Lab.
 *
 * Uses ONE shared WebGL2 context across all 7 Planet Lab modes (switching scene sub-groups
 * cleanly with zero context churn) to stay well within browser WebGL context caps alongside
 * the main LEFATSHE 3D globe. Includes OrbitControls, 3D raycast picking, procedural PBR
 * CanvasTextures, custom day/night + Fresnel shaders, software-GL pacing, and full cleanup.
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Camera,
  Compass,
  Gauge,
  Globe2,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  EARTH_AXIAL_TILT_DEG,
  EARTH_CONTINENTS,
  EARTH_LAYERS,
  EARTH_OCEANS,
  type EarthFeatureDestination,
  type EarthLayerSpec,
  type PlanetLabTab,
  type TectonicBoundaryId,
  type WaterCycleStage,
} from '../utils/kidPlanetLab';
import {
  detectThermalPerformanceProfile,
  scaleSegments,
} from '../utils/devicePerformance';
import {
  altitudeKmToNormalizedHeight,
  buildGreatCircleArcPoints,
  computeExplodedLayerOffset,
  computeOrbitEarthPosition,
  computeSunDirectionForHour,
  latLonToCartesian,
  targetGlobeRotationForLatLon,
} from '../utils/planetLabThreeMath';
import {
  createPlanetLabTextures,
  type PlanetLabTextureBundle,
} from '../utils/planetLabTextures';
import { createSmoothStudioEnvTexture } from '../utils/studioEnv';
import {
  acquireWebGL2Context,
  detectWebGLCapability,
} from '../utils/webglSupport';
import { PlanetLabCanvasFallback } from './PlanetLabCanvasFallback';

export type DayClimateViewMode = 'planet' | 'orbit';

export interface PlanetLabThreeStageProps {
  activeTab: PlanetLabTab;
  // Inside Earth
  selectedLayerId: EarthLayerSpec['id'];
  onSelectLayer?: (layerId: EarthLayerSpec['id']) => void;
  explodeFactor: number;
  // Day & Seasons
  dayClimateView: DayClimateViewMode;
  onChangeDayClimateView?: (mode: DayClimateViewMode) => void;
  simHour: number;
  simLat: number;
  simMonth: number;
  solarDeclinationDeg: number;
  // Tectonics
  selectedTectonic: TectonicBoundaryId;
  // Atmosphere & Water Cycle
  simAltitudeKm: number;
  activeWaterStage: WaterCycleStage['id'];
  // Oceans & Continents
  focusedDestinationId: string;
  onSelectDestination?: (dest: EarthFeatureDestination) => void;
  // Distance & Time
  fromPoint: { name: string; lat: number; lon: number };
  toPoint: { name: string; lat: number; lon: number };
  simLon: number;
  // Protect Earth
  pledgesCount: number;
  totalPledges: number;
  // Playback controls
  isPlaying: boolean;
  onTogglePlaying: () => void;
  simSpeed?: number;
  onChangeSimSpeed?: (speed: number) => void;
  isStageExpanded?: boolean;
  onToggleStageExpanded?: () => void;
  cameraResetSignal?: number;
  // Optional callbacks for live animated sliders
  onAnimateHour?: (nextHour: number) => void;
  onAnimateMonth?: (nextMonth: number) => void;
}

interface StageLiveState {
  activeTab: PlanetLabTab;
  selectedLayerId: EarthLayerSpec['id'];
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
  fromPoint: { name: string; lat: number; lon: number };
  toPoint: { name: string; lat: number; lon: number };
  simLon: number;
  pledgesCount: number;
  totalPledges: number;
  isPlaying: boolean;
  simSpeed: number;
}

const DEG2RAD = Math.PI / 180;
const AXIAL_TILT_RAD = EARTH_AXIAL_TILT_DEG * DEG2RAD;
const ALL_DESTINATIONS: readonly EarthFeatureDestination[] = [
  ...EARTH_OCEANS,
  ...EARTH_CONTINENTS,
];

function createAtmosphereHaloMaterial(
  colorHex: string,
  intensity: number = 0.85,
  power: number = 3.2
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        float rim = 1.0 - max(0.0, dot(normalize(vNormalWorld), normalize(vViewDir)));
        float glow = pow(clamp(rim, 0.0, 1.0), uPower) * uIntensity;
        gl_FragColor = vec4(uColor, glow);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

function createDayNightEarthMaterial(
  textures: PlanetLabTextureBundle
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: textures.earthDayMap },
      uNightMap: { value: textures.earthNightMap },
      uRoughnessMap: { value: textures.earthRoughnessMap },
      uSunDir: { value: new THREE.Vector3(0.2, 0.25, 0.94).normalize() },
      uBiosphereBoost: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uRoughnessMap;
      uniform vec3 uSunDir;
      uniform float uBiosphereBoost;
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndotl = dot(N, L);
        float dayFactor = smoothstep(-0.14, 0.22, ndotl);
        float diffuse = max(0.0, ndotl);

        vec3 dayCol = texture2D(uDayMap, vUv).rgb;
        // Optional living-biosphere lushness lift for Protect Earth mode
        dayCol.g += uBiosphereBoost * 0.06 * dayCol.g;

        vec3 nightLights = texture2D(uNightMap, vUv).rgb;
        float rough = texture2D(uRoughnessMap, vUv).r;
        float isOcean = 1.0 - smoothstep(0.32, 0.65, rough);

        // Specular ocean glint on day hemisphere
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 42.0) * isOcean * 0.65 * dayFactor;

        // Subtle atmospheric twilight band right across terminator
        float twilight = exp(-pow((ndotl + 0.02) * 7.2, 2.0)) * 0.34;
        vec3 twilightCol = vec3(0.98, 0.45, 0.16) * twilight;

        // Ambient earthshine on dark side so continents remain gently readable
        vec3 darkSide = dayCol * vec3(0.06, 0.09, 0.16) + nightLights * 1.45;
        vec3 litSide = dayCol * (0.24 + 1.02 * diffuse) + vec3(0.86, 0.94, 1.0) * spec;

        // Subtle Rayleigh horizon rim
        float rim = pow(1.0 - max(0.0, dot(N, V)), 3.2);
        vec3 rimCol = vec3(0.24, 0.66, 0.98) * rim * (0.18 + 0.48 * dayFactor);

        vec3 finalCol = mix(darkSide, litSide, dayFactor) + twilightCol + rimCol;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

function createStarfield(glowSprite: THREE.Texture, count: number = 420): THREE.Points {
  const safeCount = Math.max(120, Math.round(count));
  const positions = new Float32Array(safeCount * 3);
  const colors = new Float32Array(safeCount * 3);
  const palette = [
    new THREE.Color('#e2f0ff'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#fde68a'),
    new THREE.Color('#bae6fd'),
  ];

  for (let i = 0; i < safeCount; i++) {
    // Golden-ratio spherical shell between radius 18 and 30
    const u = (i + 0.5) / safeCount;
    const phi = Math.acos(1 - 2 * u);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 18 + ((i * 73) % 13);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.24,
    map: glowSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  return new THREE.Points(geo, mat);
}

/** Builds a miniature composite 3D airplane (fuselage, swept wings, tail fin). */
function createMiniaturePlaneMesh(accentHex: string = '#38bdf8'): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.28,
    metalness: 0.45,
    emissive: '#38bdf8',
    emissiveIntensity: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.3,
    metalness: 0.35,
    emissive: accentHex,
    emissiveIntensity: 0.45,
  });

  // Fuselage pointing along +Z
  const fuselage = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.14, 6, 10),
    bodyMat
  );
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  // Swept main wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.008, 0.048), accentMat);
  wing.position.set(0, 0, 0.01);
  group.add(wing);

  // Tail stabilizer & vertical fin
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.006, 0.03), bodyMat);
  tailWing.position.set(0, 0.006, -0.072);
  group.add(tailWing);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.036), accentMat);
  fin.position.set(0, 0.026, -0.072);
  group.add(fin);

  return group;
}

/** Builds a miniature composite International Space Station (truss, modules, twin solar arrays). */
function createMiniatureISSMesh(): THREE.Group {
  const iss = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.32,
    metalness: 0.78,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.25,
    metalness: 0.6,
    emissive: '#f59e0b',
    emissiveIntensity: 0.35,
  });

  // Main truss
  const truss = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.026, 0.026), metalMat);
  iss.add(truss);

  // Habitation core cylinders
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 12), metalMat);
  core.rotation.x = Math.PI / 2;
  iss.add(core);

  // 4 pairs of golden solar panels
  [-0.31, -0.2, 0.2, 0.31].forEach((x) => {
    const panelTop = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.22), solarMat);
    panelTop.position.set(x, 0, 0.13);
    iss.add(panelTop);
    const panelBot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.22), solarMat);
    panelBot.position.set(x, 0, -0.13);
    iss.add(panelBot);
  });

  return iss;
}

function createLatitudeRing(
  radius: number,
  latDeg: number,
  colorHex: string,
  opacity: number = 0.45
): THREE.Mesh {
  const latRad = latDeg * DEG2RAD;
  const ringRadius = radius * Math.cos(latRad);
  const y = radius * Math.sin(latRad);
  const geo = new THREE.TorusGeometry(Math.max(0.02, ringRadius), 0.008, 8, 96);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

interface CameraAngleOption {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

function getCameraAngleOptions(
  tab: PlanetLabTab,
  dayClimateView: DayClimateViewMode
): readonly CameraAngleOption[] {
  switch (tab) {
    case 'inside':
      return [
        { id: 'default', label: 'Cutaway', pos: [3.75, 2.05, 3.85], target: [0, 0, 0] },
        { id: 'core', label: 'Core Zoom', pos: [2.25, 0.95, 2.35], target: [0.15, 0.05, 0.15] },
        { id: 'polar', label: 'Polar', pos: [0.35, 5.2, 1.3], target: [0, 0, 0] },
      ];
    case 'day-climate':
      if (dayClimateView === 'orbit') {
        return [
          { id: 'default', label: 'Oblique', pos: [0.4, 5.2, 7.6], target: [0, 0, 0] },
          { id: 'top', label: 'Top Orbit', pos: [0, 8.9, 1.6], target: [0, 0, 0] },
          { id: 'ecliptic', label: 'Side Tilt', pos: [0, 1.35, 8.2], target: [0, 0, 0] },
        ];
      }
      return [
        { id: 'default', label: 'Front', pos: [0.6, 1.05, 5.25], target: [0, 0, 0] },
        { id: 'polar', label: 'Arctic', pos: [0.4, 4.45, 2.2], target: [0, 0, 0] },
        { id: 'side', label: 'Terminator', pos: [4.95, 0.65, 1.4], target: [0, 0, 0] },
      ];
    case 'tectonics':
      return [
        { id: 'default', label: 'Diorama', pos: [0.6, 2.65, 5.75], target: [0, 0.05, 0] },
        { id: 'section', label: 'Side Cut', pos: [0, 0.55, 5.45], target: [0, -0.08, 0] },
        { id: 'aerial', label: 'Aerial', pos: [0.2, 5.6, 2.1], target: [0, 0, 0] },
      ];
    case 'atmosphere':
      return [
        { id: 'default', label: 'Column', pos: [0.35, 0.35, 6.2], target: [0, 0.1, 0] },
        { id: 'surface', label: 'Surface', pos: [0.45, -1.35, 3.65], target: [0, -1.45, 0] },
        { id: 'orbit', label: 'Space Edge', pos: [0.55, 1.9, 3.9], target: [0, 1.35, 0] },
      ];
    case 'oceans':
      return [
        { id: 'default', label: 'Globe', pos: [0, 0.55, 5.1], target: [0, 0, 0] },
        { id: 'close', label: 'Close', pos: [0, 0.35, 3.65], target: [0, 0, 0] },
        { id: 'polar', label: 'Polar', pos: [0, 4.75, 1.6], target: [0, 0, 0] },
      ];
    case 'distance-time':
      return [
        { id: 'default', label: 'Route', pos: [0.35, 1.05, 5.25], target: [0, 0, 0] },
        { id: 'high', label: 'Wide Arc', pos: [0.45, 2.35, 5.65], target: [0, 0, 0] },
      ];
    case 'protect':
      return [
        { id: 'default', label: 'Biosphere', pos: [0.4, 0.9, 5.15], target: [0, 0, 0] },
        { id: 'rings', label: 'Wide Orbit', pos: [0.9, 2.4, 6.2], target: [0, 0, 0] },
      ];
  }
}

function getCameraPresetForMode(
  tab: PlanetLabTab,
  dayClimateView: DayClimateViewMode
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const first = getCameraAngleOptions(tab, dayClimateView)[0];
  return {
    pos: new THREE.Vector3(...first.pos),
    target: new THREE.Vector3(...first.target),
  };
}

/** Creates a sleek 3D directional arrow indicator for plate tectonics motion vectors. */
function createTectonicVectorArrow(colorHex: string): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.58, 10), mat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = -0.14;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 12), mat);
  head.rotation.z = -Math.PI / 2;
  head.position.x = 0.24;
  group.add(shaft, head);
  return group;
}

export function PlanetLabThreeStage({
  activeTab,
  selectedLayerId,
  onSelectLayer,
  explodeFactor,
  dayClimateView,
  onChangeDayClimateView,
  simHour,
  simLat,
  simMonth,
  solarDeclinationDeg,
  selectedTectonic,
  simAltitudeKm,
  activeWaterStage,
  focusedDestinationId,
  onSelectDestination,
  fromPoint,
  toPoint,
  simLon,
  pledgesCount,
  totalPledges,
  isPlaying,
  onTogglePlaying,
  simSpeed: controlledSimSpeed,
  onChangeSimSpeed,
  isStageExpanded = false,
  onToggleStageExpanded,
  cameraResetSignal = 0,
  onAnimateHour,
  onAnimateMonth,
}: PlanetLabThreeStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLSpanElement | null>(null);
  const calloutSubRef = useRef<HTMLSpanElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [fallbackResetCounter, setFallbackResetCounter] = useState(0);
  const [hoverHint, setHoverHint] = useState<string | null>(null);
  const [internalSpeed, setInternalSpeed] = useState<number>(1);
  const [activeAngleId, setActiveAngleId] = useState<string>('default');
  const effectiveSpeed = controlledSimSpeed ?? internalSpeed;

  const setCamAngleRef = useRef<((pos: [number, number, number], target: [number, number, number]) => void) | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);
  const wakeStageRef = useRef<(() => void) | null>(null);

  const stateRef = useRef<StageLiveState>({
    activeTab,
    selectedLayerId,
    explodeFactor,
    dayClimateView,
    simHour,
    simLat,
    simMonth,
    solarDeclinationDeg,
    selectedTectonic,
    simAltitudeKm,
    activeWaterStage,
    focusedDestinationId,
    fromPoint,
    toPoint,
    simLon,
    pledgesCount,
    totalPledges,
    isPlaying,
    simSpeed: effectiveSpeed,
  });

  const callbacksRef = useRef({
    onSelectLayer,
    onSelectDestination,
    onAnimateHour,
    onAnimateMonth,
  });

  useEffect(() => {
    setActiveAngleId('default');
  }, [activeTab, dayClimateView]);

  useEffect(() => {
    if (cameraResetSignal > 0) {
      resetCamRef.current?.();
      setActiveAngleId('default');
      setFallbackResetCounter((c) => c + 1);
    }
  }, [cameraResetSignal]);

  useEffect(() => {
    stateRef.current = {
      activeTab,
      selectedLayerId,
      explodeFactor,
      dayClimateView,
      simHour,
      simLat,
      simMonth,
      solarDeclinationDeg,
      selectedTectonic,
      simAltitudeKm,
      activeWaterStage,
      focusedDestinationId,
      fromPoint,
      toPoint,
      simLon,
      pledgesCount,
      totalPledges,
      isPlaying,
      simSpeed: effectiveSpeed,
    };
    wakeStageRef.current?.();
  }, [
    activeTab,
    selectedLayerId,
    explodeFactor,
    dayClimateView,
    simHour,
    simLat,
    simMonth,
    solarDeclinationDeg,
    selectedTectonic,
    simAltitudeKm,
    activeWaterStage,
    focusedDestinationId,
    fromPoint,
    toPoint,
    simLon,
    pledgesCount,
    totalPledges,
    isPlaying,
    effectiveSpeed,
  ]);

  useEffect(() => {
    callbacksRef.current = {
      onSelectLayer,
      onSelectDestination,
      onAnimateHour,
      onAnimateMonth,
    };
  }, [onSelectLayer, onSelectDestination, onAnimateHour, onAnimateMonth]);

  // Single persistent WebGL2 lifecycle for the entire modal session
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const capability = detectWebGLCapability();
    if (!capability.supported) {
      setWebglUnavailable(true);
      return;
    }

    const isSoftwareGl = capability.isSoftwareGl;
    const thermal = detectThermalPerformanceProfile(isSoftwareGl);

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';

    // Progressive WebGL2 acquisition cascade (thermal-aware powerPreference & antialias)
    let gl: WebGL2RenderingContext | null = acquireWebGL2Context(canvas, {
      alpha: true,
      antialias: thermal.antialias,
      powerPreference: thermal.powerPreference,
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      gl = acquireWebGL2Context(canvas, {
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      });
    }

    if (!gl) {
      setWebglUnavailable(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl,
        alpha: true,
        antialias: thermal.antialias,
        powerPreference: thermal.powerPreference,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    container.innerHTML = '';
    container.appendChild(canvas);

    renderer.setPixelRatio(thermal.effectiveDpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor('#07111f', 0);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    scene.background = null;
    scene.fog = new THREE.FogExp2('#0b1730', 0.012);
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      envRT = createSmoothStudioEnvTexture(renderer, false);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 1.05;
    } catch {
      envRT = null;
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    const initialPreset = getCameraPresetForMode(
      stateRef.current.activeTab,
      stateRef.current.dayClimateView
    );
    camera.position.copy(initialPreset.pos);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.068;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 13.5;
    controls.target.copy(initialPreset.target);
    controls.update();

    // Shared 3-point warm/cool scientific studio lighting
    const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#1e1b4b', 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.55);
    keyLight.position.set(5, 4.5, 6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#c4b5fd', 0.62);
    fillLight.position.set(-3.2, 2.4, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#22d3ee', 1.25);
    rimLight.position.set(-5, -1.5, -5);
    scene.add(rimLight);

    // Adaptive procedural PBR textures (half-res on mobile to stay cool & fast)
    const textures = createPlanetLabTextures(renderer, {
      textureScale: thermal.textureScale,
      maxAnisotropy: thermal.maxAnisotropy,
    });

    const sphereSegW = scaleSegments(64, thermal.geometryScale, 32);
    const sphereSegH = scaleSegments(48, thermal.geometryScale, 24);
    const cloudSegW = scaleSegments(52, thermal.geometryScale, 26);
    const cloudSegH = scaleSegments(38, thermal.geometryScale, 20);

    // Subtle deep-space starfield backdrop
    const starfield = createStarfield(
      textures.glowSprite,
      Math.round(420 * thermal.particleScale)
    );
    scene.add(starfield);

    // =========================================================================
    // SCENE 1: INSIDE EARTH (3D Cutaway + Exploded View + Geodynamo)
    // =========================================================================
    const insideGroup = new THREE.Group();
    scene.add(insideGroup);

    const insidePivot = new THREE.Group();
    insideGroup.add(insidePivot);

    const insideClickables: THREE.Object3D[] = [];
    const insideLayerGroups: Record<EarthLayerSpec['id'], THREE.Group> = {
      crust: new THREE.Group(),
      mantle: new THREE.Group(),
      'outer-core': new THREE.Group(),
      'inner-core': new THREE.Group(),
    };
    const insideLayerMaterials: Record<EarthLayerSpec['id'], THREE.MeshStandardMaterial[]> = {
      crust: [],
      mantle: [],
      'outer-core': [],
      'inner-core': [],
    };

    const registerLayerMesh = (
      mesh: THREE.Mesh,
      layerId: EarthLayerSpec['id'],
      mat: THREE.MeshStandardMaterial
    ) => {
      mesh.userData.earthLayerId = layerId;
      insideClickables.push(mesh);
      insideLayerMaterials[layerId].push(mat);
    };

    // Helper to create sealed 90-degree cutaway cap walls for any hollow/solid 3/4 sphere
    // SphereGeometry with phiStart = Math.PI/2, phiLength = Math.PI * 1.5 leaves the +X/+Z front-right quadrant open!
    // Wall 1 sits at phi = Math.PI/2 (on +Z half-plane), Wall 2 sits at phi = 2*PI (on -X? Wait: x=-r cos(phi), z=r sin(phi))
    // Let's verify exact phi edges:
    // At phi = 0: x = -r, z = 0 (-X)
    // At phi = PI/2: x = 0, z = +r (+Z)
    // At phi = PI: x = +r, z = 0 (+X)
    // At phi = 3*PI/2: x = 0, z = -r (-Z)
    // So to leave the front-right (+X, +Z) quadrant OPEN (phi from PI/2 to PI), we render the 3/4 sphere
    // from phiStart = PI, phiLength = Math.PI * 1.5 (covering +X -> -Z -> -X -> +Z)!
    // Cutaway edge 1 is at phi = PI (+X half-plane: x>=0, z=0, normal facing +Z).
    // Cutaway edge 2 is at phi = PI/2 (+Z half-plane: z>=0, x=0, normal facing +X).
    const addCutawayShell = (
      layerId: EarthLayerSpec['id'],
      outerR: number,
      innerR: number,
      outerMat: THREE.MeshStandardMaterial,
      capMat: THREE.MeshStandardMaterial
    ) => {
      const grp = insideLayerGroups[layerId];
      const shellGeo = new THREE.SphereGeometry(
        outerR,
        scaleSegments(56, thermal.geometryScale, 28),
        scaleSegments(40, thermal.geometryScale, 20),
        Math.PI,
        Math.PI * 1.5,
        0,
        Math.PI
      );
      const shellMesh = new THREE.Mesh(shellGeo, outerMat);
      registerLayerMesh(shellMesh, layerId, outerMat);
      grp.add(shellMesh);

      // Seal the two 90-degree vertical cutaway faces using RingGeometry (semi-annulus from -PI/2 to +PI/2)
      const capSegs = scaleSegments(44, thermal.geometryScale, 24);
      const capGeo =
        innerR > 0.01
          ? new THREE.RingGeometry(innerR, outerR, capSegs, 1, -Math.PI / 2, Math.PI)
          : new THREE.CircleGeometry(outerR, capSegs, -Math.PI / 2, Math.PI);

      // Wall 1: x >= 0, z = 0, facing +Z
      const cap1 = new THREE.Mesh(capGeo, capMat);
      cap1.position.z = 0.002;
      registerLayerMesh(cap1, layerId, capMat);
      grp.add(cap1);

      // Wall 2: z >= 0, x = 0, facing +X (rotate Y by -PI/2 maps +X to +Z, normal +Z to -X -> DoubleSide handles cleanly)
      const cap2 = new THREE.Mesh(capGeo, capMat);
      cap2.rotation.y = -Math.PI / 2;
      cap2.position.x = 0.002;
      registerLayerMesh(cap2, layerId, capMat);
      grp.add(cap2);

      insidePivot.add(grp);
    };

    const crustOuterMat = new THREE.MeshStandardMaterial({
      map: textures.earthDayMap,
      roughnessMap: textures.earthRoughnessMap,
      bumpMap: textures.earthBumpMap,
      bumpScale: 0.035,
      roughness: 0.86,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const crustCapMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.55,
      metalness: 0.15,
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    addCutawayShell('crust', 1.85, 1.72, crustOuterMat, crustCapMat);

    // 3/4 Cloud veil + atmospheric Fresnel halo attached to Crust group
    const insideClouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.89, 48, 36, Math.PI, Math.PI * 1.5, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        map: textures.earthCloudsMap,
        transparent: true,
        opacity: 0.65,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    insideLayerGroups.crust.add(insideClouds);

    const insideHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.98, 48, 36),
      createAtmosphereHaloMaterial('#38bdf8', 0.68, 3.6)
    );
    insideLayerGroups.crust.add(insideHalo);

    // Mantle (1.72 -> 1.06)
    const mantleOuterMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      roughness: 0.65,
      metalness: 0.12,
      emissive: '#ea580c',
      emissiveMap: textures.magmaMap,
      emissiveIntensity: 0.85,
      side: THREE.DoubleSide,
    });
    const mantleCapMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      roughness: 0.52,
      metalness: 0.1,
      emissive: '#f97316',
      emissiveMap: textures.magmaMap,
      emissiveIntensity: 0.95,
      side: THREE.DoubleSide,
    });
    addCutawayShell('mantle', 1.72, 1.06, mantleOuterMat, mantleCapMat);

    // Outer Core (1.06 -> 0.52) + Geomagnetic Dipole Field Lines
    const outerCoreMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      color: '#fbbf24',
      roughness: 0.34,
      metalness: 0.55,
      emissive: '#f59e0b',
      emissiveIntensity: 1.05,
      side: THREE.DoubleSide,
    });
    const outerCoreCapMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.5,
      emissive: '#d97706',
      emissiveIntensity: 0.95,
      side: THREE.DoubleSide,
    });
    addCutawayShell('outer-core', 1.06, 0.52, outerCoreMat, outerCoreCapMat);

    // 6 translucent 3D dipolar geomagnetic field curves arching around Earth
    const dipoleGroup = new THREE.Group();
    const dipoleMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const az = (i / 6) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 40; s++) {
        // Dipole equation r = L * sin^2(theta)
        const theta = 0.26 + (s / 40) * (Math.PI - 0.52);
        const rDipole = 2.85 * Math.sin(theta) * Math.sin(theta);
        const x = rDipole * Math.sin(theta) * Math.cos(az);
        const y = rDipole * Math.cos(theta);
        const z = rDipole * Math.sin(theta) * Math.sin(az);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.011, 6, false), dipoleMat);
      dipoleGroup.add(tube);
    }
    insidePivot.add(dipoleGroup);

    // Inner Core (solid incandescent sphere R=0.52)
    const innerCoreMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      roughness: 0.22,
      metalness: 0.72,
      emissive: '#fde047',
      emissiveIntensity: 2.15,
    });
    const innerCoreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.52, 40, 32), innerCoreMat);
    registerLayerMesh(innerCoreMesh, 'inner-core', innerCoreMat);
    insideLayerGroups['inner-core'].add(innerCoreMesh);

    const innerCoreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#fef08a',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    innerCoreGlow.scale.set(1.85, 1.85, 1);
    insideLayerGroups['inner-core'].add(innerCoreGlow);
    insidePivot.add(insideLayerGroups['inner-core']);

    // =========================================================================
    // SCENE 2: DAY, SEASONS & CLIMATE (Dual View: Planet View + Heliocentric Orbit)
    // =========================================================================
    const dayClimateGroup = new THREE.Group();
    scene.add(dayClimateGroup);

    // 2A: Planet & Climate View
    const planetViewGroup = new THREE.Group();
    dayClimateGroup.add(planetViewGroup);

    const planetTiltGroup = new THREE.Group();
    planetTiltGroup.rotation.z = -AXIAL_TILT_RAD;
    planetViewGroup.add(planetTiltGroup);

    const dayNightEarthMat = createDayNightEarthMaterial(textures);
    const planetEarthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, sphereSegW, sphereSegH),
      dayNightEarthMat
    );
    planetTiltGroup.add(planetEarthMesh);

    const planetCloudsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.785, cloudSegW, cloudSegH),
      new THREE.MeshStandardMaterial({
        map: textures.earthCloudsMap,
        transparent: true,
        opacity: 0.42,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    planetTiltGroup.add(planetCloudsMesh);

    const planetHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.9, cloudSegW, cloudSegH),
      createAtmosphereHaloMaterial('#38bdf8', 0.72, 3.4)
    );
    planetTiltGroup.add(planetHalo);

    // Axial pole rod + polar caps
    const axisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 4.45, 12),
      new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.75 })
    );
    planetTiltGroup.add(axisRod);

    const northCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    northCap.position.y = 2.26;
    planetTiltGroup.add(northCap);

    // Reference Equator, Tropics & Polar Circles
    planetTiltGroup.add(createLatitudeRing(1.77, 0, '#fbbf24', 0.6));
    planetTiltGroup.add(createLatitudeRing(1.77, 23.44, '#fb923c', 0.3));
    planetTiltGroup.add(createLatitudeRing(1.77, -23.44, '#fb923c', 0.3));
    planetTiltGroup.add(createLatitudeRing(1.77, 66.56, '#93c5fd', 0.32));
    planetTiltGroup.add(createLatitudeRing(1.77, -66.56, '#93c5fd', 0.32));

    // Active Latitude Explorer Ring + Beacon
    const activeLatRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.78, 0.018, 12, 96),
      new THREE.MeshBasicMaterial({ color: '#f43f5e' })
    );
    activeLatRing.rotation.x = Math.PI / 2;
    planetTiltGroup.add(activeLatRing);

    const latBeaconGroup = new THREE.Group();
    const latBeaconCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fff1f2' })
    );
    const latBeaconGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#fb7185',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    latBeaconGlow.scale.set(0.45, 0.45, 1);
    latBeaconGroup.add(latBeaconCore, latBeaconGlow);
    planetTiltGroup.add(latBeaconGroup);

    // Visual solar indicator orb in Planet View so users see where the Sun shines from
    const planetSunOrb = new THREE.Group();
    const planetSunCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    const planetSunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#f59e0b',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    planetSunHalo.scale.set(1.4, 1.4, 1);
    planetSunOrb.add(planetSunCore, planetSunHalo);
    planetViewGroup.add(planetSunOrb);

    // 2B: Heliocentric Orbital Seasons View
    const orbitViewGroup = new THREE.Group();
    dayClimateGroup.add(orbitViewGroup);

    // Blazing 3D Sun at origin
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 48, 36),
      new THREE.MeshBasicMaterial({ map: textures.sunMap })
    );
    orbitViewGroup.add(sunMesh);

    const sunCoronaInner = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#fde047',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunCoronaInner.scale.set(3.2, 3.2, 1);
    orbitViewGroup.add(sunCoronaInner);

    const sunCoronaOuter = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#ea580c',
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunCoronaOuter.scale.set(5.4, 5.4, 1);
    orbitViewGroup.add(sunCoronaOuter);

    const orbitSunLight = new THREE.PointLight('#fffbeb', 18, 22, 1.3);
    orbitViewGroup.add(orbitSunLight);

    // Elliptical orbital path tube
    const orbitPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const m = (i / 96) * 12;
      const pos = computeOrbitEarthPosition(m, 3.55, 3.2);
      orbitPts.push(new THREE.Vector3(pos.x, pos.y, pos.z));
    }
    const orbitTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(orbitPts, true), 128, 0.018, 8, true),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 })
    );
    orbitViewGroup.add(orbitTube);

    // 4 Solstice & Equinox Orbital Nodes (Mar=2, Jun=5, Sep=8, Dec=11)
    [
      { month: 2, color: '#34d399' },
      { month: 5, color: '#fbbf24' },
      { month: 8, color: '#fb923c' },
      { month: 11, color: '#60a5fa' },
    ].forEach(({ month, color }) => {
      const p = computeOrbitEarthPosition(month, 3.55, 3.2);
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 16, 16),
        new THREE.MeshBasicMaterial({ color })
      );
      node.position.set(p.x, 0, p.z);
      orbitViewGroup.add(node);
    });

    // Orbiting Tilted Earth (inertial axis stays tilted toward +X Polaris!)
    const orbitEarthAnchor = new THREE.Group();
    const orbitEarthTilt = new THREE.Group();
    orbitEarthTilt.rotation.z = -AXIAL_TILT_RAD;
    orbitEarthAnchor.add(orbitEarthTilt);

    const orbitEarthMat = createDayNightEarthMaterial(textures);
    const orbitEarthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 48, 36),
      orbitEarthMat
    );
    orbitEarthTilt.add(orbitEarthMesh);

    const orbitEarthHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 32, 24),
      createAtmosphereHaloMaterial('#38bdf8', 0.72, 3.2)
    );
    orbitEarthTilt.add(orbitEarthHalo);

    const orbitAxisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 1.92, 10),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    orbitEarthTilt.add(orbitAxisRod);

    const orbitNorthArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.052, 0.14, 12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    orbitNorthArrow.position.y = 0.98;
    orbitEarthTilt.add(orbitNorthArrow);

    orbitEarthTilt.add(createLatitudeRing(0.695, 0, '#fbbf24', 0.75));
    orbitViewGroup.add(orbitEarthAnchor);

    // =========================================================================
    // SCENE 3: PLATE TECTONICS (3D Dynamic Geological Diorama)
    // =========================================================================
    const tectonicsGroup = new THREE.Group();
    scene.add(tectonicsGroup);

    // Glowing asthenosphere magma chamber base
    const asthenosphereMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      emissive: '#ea580c',
      emissiveMap: textures.magmaMap,
      emissiveIntensity: 1.05,
      roughness: 0.5,
      metalness: 0.1,
    });
    const asthenosphere = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.72, 2.7),
      asthenosphereMat
    );
    asthenosphere.position.y = -0.98;
    tectonicsGroup.add(asthenosphere);

    const magmaLight = new THREE.PointLight('#fb923c', 5.5, 9, 1.6);
    magmaLight.position.set(0, -0.35, 1.2);
    tectonicsGroup.add(magmaLight);

    const plateRockMat = new THREE.MeshStandardMaterial({
      map: textures.strataMap,
      roughness: 0.85,
      metalness: 0.06,
    });
    const basaltMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.78,
      metalness: 0.12,
    });
    const landSurfaceMat = new THREE.MeshStandardMaterial({
      color: '#4d7c4f',
      roughness: 0.88,
      metalness: 0.04,
    });
    // Single-pass glossy clearcoat ocean (avoids expensive WebGL transmission multi-pass on mobile!)
    const oceanWaterMat = new THREE.MeshPhysicalMaterial({
      color: '#0284c7',
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.78,
    });

    // Left Tectonic Plate assembly
    const leftPlateGroup = new THREE.Group();
    const leftSlab = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.62, 2.55), plateRockMat);
    const leftTop = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.1, 2.56), landSurfaceMat);
    leftTop.position.y = 0.34;
    const leftWater = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.18, 2.5), oceanWaterMat);
    leftWater.position.y = 0.42;
    leftPlateGroup.add(leftSlab, leftTop, leftWater);
    tectonicsGroup.add(leftPlateGroup);

    // Right Tectonic Plate assembly
    const rightPlateGroup = new THREE.Group();
    const rightSlab = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.68, 2.55), plateRockMat);
    const rightTop = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.1, 2.56), landSurfaceMat);
    rightTop.position.y = 0.38;
    const rightWater = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.16, 2.5), oceanWaterMat);
    rightWater.position.y = 0.44;
    rightPlateGroup.add(rightSlab, rightTop, rightWater);
    tectonicsGroup.add(rightPlateGroup);

    // Diving Subduction Oceanic Slab (visible in subduction mode)
    const divingSlab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.34, 2.46), basaltMat);
    divingSlab.position.set(0.15, -0.45, 0);
    divingSlab.rotation.z = -0.58;
    tectonicsGroup.add(divingSlab);

    // Central Divergent Magma Ridge Fissure
    const riftRidge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.52, 0.75, 16),
      new THREE.MeshStandardMaterial({
        map: textures.magmaMap,
        emissive: '#f97316',
        emissiveIntensity: 1.55,
        roughness: 0.45,
      })
    );
    riftRidge.scale.set(0.7, 1, 2.3);
    riftRidge.position.set(0, -0.22, 0);
    tectonicsGroup.add(riftRidge);

    // Subduction Volcanic Arc (3 composite volcano cones with glowing craters)
    const volcanoArcGroup = new THREE.Group();
    const volcanoRockMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.9,
      metalness: 0.05,
    });
    const lavaVentMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });
    [
      { x: 0.95, z: -0.72, h: 0.72, r: 0.46 },
      { x: 1.15, z: 0.08, h: 0.94, r: 0.56 },
      { x: 0.88, z: 0.78, h: 0.64, r: 0.42 },
    ].forEach((v) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(v.r, v.h, 14, 1, false),
        volcanoRockMat
      );
      cone.position.set(v.x, 0.42 + v.h * 0.45, v.z);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.08, 12), lavaVentMat);
      vent.position.set(v.x, 0.42 + v.h * 0.92, v.z);
      volcanoArcGroup.add(cone, vent);
    });
    tectonicsGroup.add(volcanoArcGroup);

    // Continental Collision Himalayan Mountain Range (5 snow-capped peaks)
    const collisionRangeGroup = new THREE.Group();
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.62,
      metalness: 0.05,
    });
    [
      { x: -0.25, z: -0.75, h: 0.92, r: 0.58 },
      { x: 0.12, z: -0.25, h: 1.38, r: 0.72 },
      { x: -0.08, z: 0.32, h: 1.18, r: 0.66 },
      { x: 0.28, z: 0.75, h: 0.88, r: 0.54 },
      { x: -0.42, z: -0.05, h: 0.84, r: 0.52 },
    ].forEach((m) => {
      const base = new THREE.Mesh(new THREE.ConeGeometry(m.r, m.h, 7), volcanoRockMat);
      base.position.set(m.x, 0.35 + m.h * 0.44, m.z);
      const snow = new THREE.Mesh(
        new THREE.ConeGeometry(m.r * 0.42, m.h * 0.42, 7),
        snowCapMat
      );
      snow.position.set(m.x, 0.35 + m.h * 0.74, m.z);
      collisionRangeGroup.add(base, snow);
    });
    tectonicsGroup.add(collisionRangeGroup);

    // Transform Fault Glowing Seam + Seismic Wave Ripple Ring
    const faultSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.78, 2.62),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.85 })
    );
    faultSeam.position.set(0, 0.04, 0);
    tectonicsGroup.add(faultSeam);

    const seismicRippleMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const seismicRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 40),
      seismicRippleMat
    );
    seismicRipple.rotation.x = -Math.PI / 2;
    seismicRipple.position.set(0, 0.48, 0);
    tectonicsGroup.add(seismicRipple);

    // Directional 3D tectonic plate motion arrows (visually clarify force vectors in all 4 regimes)
    const leftForceArrow = createTectonicVectorArrow('#38bdf8');
    leftForceArrow.position.set(-1.35, 0.96, 0.1);
    const rightForceArrow = createTectonicVectorArrow('#fb923c');
    rightForceArrow.position.set(1.35, 0.96, 0.1);
    tectonicsGroup.add(leftForceArrow, rightForceArrow);

    // InstancedMesh for rising magma droplets & volcanic ash plumes
    const magmaParticleCount = Math.max(16, Math.round(36 * thermal.particleScale));
    const magmaParticles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.9 }),
      magmaParticleCount
    );
    tectonicsGroup.add(magmaParticles);

    // =========================================================================
    // SCENE 4: SKY & WATER (3D Atmospheric Column & Hydrologic Cutaway)
    // =========================================================================
    const atmosphereGroup = new THREE.Group();
    scene.add(atmosphereGroup);

    const colBottomY = -2.1;
    const colHeight = 4.2;

    // Sculpted Coastal Terrain Base (Ocean + Coastal Mountain + River)
    const seaBlock = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.36, 2.2),
      new THREE.MeshPhysicalMaterial({
        color: '#0284c7',
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 0.7,
      })
    );
    seaBlock.position.set(-1.05, colBottomY - 0.12, 0);
    atmosphereGroup.add(seaBlock);

    const coastBlock = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.42, 2.2),
      new THREE.MeshStandardMaterial({ color: '#3f7a49', roughness: 0.88 })
    );
    coastBlock.position.set(1.05, colBottomY - 0.08, 0);
    atmosphereGroup.add(coastBlock);

    const mountainPeak1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.85, 0.88, 7),
      new THREE.MeshStandardMaterial({ color: '#5c6b73', roughness: 0.9 })
    );
    mountainPeak1.position.set(1.38, colBottomY + 0.5, -0.25);
    const mountainSnow1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 0.36, 7),
      snowCapMat
    );
    mountainSnow1.position.set(1.38, colBottomY + 0.77, -0.25);
    const mountainPeak2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 0.62, 7),
      new THREE.MeshStandardMaterial({ color: '#4c7250', roughness: 0.88 })
    );
    mountainPeak2.position.set(0.75, colBottomY + 0.36, 0.42);
    atmosphereGroup.add(mountainPeak1, mountainSnow1, mountainPeak2);

    // Translucent stacked atmospheric boundary rings & glowing strata veil
    const strataSpecs = [
      { km: 12, color: '#38bdf8', opacity: 0.32 },  // Tropopause
      { km: 30, color: '#fbbf24', opacity: 0.48 },  // Ozone Layer peak
      { km: 50, color: '#818cf8', opacity: 0.32 },  // Stratopause
      { km: 85, color: '#c084fc', opacity: 0.34 },  // Mesopause
      { km: 100, color: '#34d399', opacity: 0.52 }, // Kármán Line (edge of space)
      { km: 500, color: '#94a3b8', opacity: 0.32 }, // Exobase
    ];
    strataSpecs.forEach((st) => {
      const y = colBottomY + altitudeKmToNormalizedHeight(st.km) * colHeight;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.05, 0.014, 8, 64),
        new THREE.MeshBasicMaterial({
          color: st.color,
          transparent: true,
          opacity: st.opacity,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      atmosphereGroup.add(ring);
    });

    // Translucent Ozone protective golden veil (15–35 km)
    const ozoneY = colBottomY + altitudeKmToNormalizedHeight(26) * colHeight;
    const ozoneBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.02, 2.02, 0.32, 40, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ozoneBand.position.y = ozoneY;
    atmosphereGroup.add(ozoneBand);

    // Fluffy Volumetric 3D Cumulus Cloud Clusters (Troposphere)
    const cloudClusterGroup = new THREE.Group();
    const cloudPuffMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
    });
    const puffOffsets: Array<[number, number, number, number]> = [
      [-0.75, 0, 0.1, 0.28], [-0.45, 0.12, 0.04, 0.34], [-0.15, 0.04, 0.12, 0.27],
      [0.42, 0.08, -0.22, 0.3], [0.74, 0.16, -0.15, 0.34], [1.02, 0.04, -0.24, 0.26],
    ];
    puffOffsets.forEach(([x, dy, z, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), cloudPuffMat);
      puff.position.set(x, colBottomY + 0.68 + dy, z);
      puff.scale.set(1.25, 0.78, 1.0);
      cloudClusterGroup.add(puff);
    });
    atmosphereGroup.add(cloudClusterGroup);

    // Miniature Jetliner (~11 km) & Weather Balloon (~30 km)
    const atmoPlane = createMiniaturePlaneMesh('#38bdf8');
    atmoPlane.scale.setScalar(1.35);
    atmoPlane.position.set(-0.9, colBottomY + altitudeKmToNormalizedHeight(11) * colHeight, 0.6);
    atmoPlane.rotation.y = Math.PI / 2;
    atmosphereGroup.add(atmoPlane);

    const balloonGroup = new THREE.Group();
    const balloonSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 18, 14),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.45 })
    );
    const balloonPayload = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, 0.06),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 })
    );
    balloonPayload.position.y = -0.28;
    balloonGroup.add(balloonSphere, balloonPayload);
    balloonGroup.position.set(0.95, ozoneY, 0.5);
    atmosphereGroup.add(balloonGroup);

    // Mesosphere Shooting Star Meteors (50-85 km)
    const meteorGroup = new THREE.Group();
    const mesoY = colBottomY + altitudeKmToNormalizedHeight(68) * colHeight;
    const meteorMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.9,
    });
    const meteors: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.024, 0.65, 8), meteorMat);
      m.rotation.z = -0.95;
      m.position.set(-1.1 + i * 0.95, mesoY + (i - 1) * 0.14, 0.35 - i * 0.25);
      meteorGroup.add(m);
      meteors.push(m);
    }
    atmosphereGroup.add(meteorGroup);

    // Thermosphere Aurora Ribbon & International Space Station (~408 km)
    const auroraY = colBottomY + altitudeKmToNormalizedHeight(210) * colHeight;
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 2.4 + uTime * 1.6) * 0.22;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vertFade = sin(vUv.y * 3.14159);
          float shimmer = 0.55 + 0.45 * sin(vUv.x * 16.0 - uTime * 2.2);
          vec3 green = vec3(0.16, 0.95, 0.58);
          vec3 violet = vec3(0.68, 0.35, 0.98);
          vec3 col = mix(green, violet, smoothstep(0.35, 0.95, vUv.y));
          float alpha = vertFade * shimmer * 0.48;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const auroraCurtain = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.68, 28, 6), auroraMat);
    auroraCurtain.position.set(0, auroraY, -0.55);
    atmosphereGroup.add(auroraCurtain);

    const issMesh = createMiniatureISSMesh();
    const issY = colBottomY + altitudeKmToNormalizedHeight(408) * colHeight;
    issMesh.position.set(0.6, issY, 0.35);
    atmosphereGroup.add(issMesh);

    // Exosphere Observation Satellite (~560 km)
    const satGroup = new THREE.Group();
    const satBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.16),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.3 })
    );
    const satWings = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.012, 0.12),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#38bdf8',
        emissiveIntensity: 0.4,
      })
    );
    satGroup.add(satBody, satWings);
    satGroup.position.set(
      -0.75,
      colBottomY + altitudeKmToNormalizedHeight(560) * colHeight,
      0.15
    );
    atmosphereGroup.add(satGroup);

    // Dynamic Altitude Probe + Laser Ring tracking simAltitudeKm
    const altitudeProbeGroup = new THREE.Group();
    const probeRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.12, 0.026, 12, 72),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    probeRing.rotation.x = Math.PI / 2;
    const probeBody = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 1),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#38bdf8',
        emissiveIntensity: 1.2,
        roughness: 0.25,
      })
    );
    probeBody.position.set(0, 0, 2.12);
    const probeGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    probeGlow.scale.set(0.55, 0.55, 1);
    probeGlow.position.set(0, 0, 2.12);
    altitudeProbeGroup.add(probeRing, probeBody, probeGlow);
    atmosphereGroup.add(altitudeProbeGroup);

    // Hydrologic Water-Cycle Animated Particles (48 InstancedMesh droplets)
    const waterParticleCount = 48;
    const waterParticleMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.9,
    });
    const waterParticles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      waterParticleMat,
      waterParticleCount
    );
    atmosphereGroup.add(waterParticles);

    // =========================================================================
    // SCENE 5: OCEANS & LAND (3D Bathymetry Globe + 12 Interactive Beacons)
    // =========================================================================
    const oceansGroup = new THREE.Group();
    scene.add(oceansGroup);

    const oceansGlobePivot = new THREE.Group();
    oceansGroup.add(oceansGlobePivot);

    const oceansEarthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.78, sphereSegW, sphereSegH),
      new THREE.MeshStandardMaterial({
        map: textures.earthDayMap,
        roughnessMap: textures.earthRoughnessMap,
        bumpMap: textures.earthBumpMap,
        bumpScale: 0.04,
        roughness: 0.78,
        metalness: 0.14,
      })
    );
    oceansGlobePivot.add(oceansEarthMesh);

    const oceansCloudsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.815, cloudSegW, cloudSegH),
      new THREE.MeshStandardMaterial({
        map: textures.earthCloudsMap,
        transparent: true,
        opacity: 0.34,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    oceansGlobePivot.add(oceansCloudsMesh);

    oceansGlobePivot.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.93, cloudSegW, cloudSegH),
        createAtmosphereHaloMaterial('#0ea5e9', 0.82, 3.2)
      )
    );

    const oceanClickables: THREE.Object3D[] = [];
    const oceanBeaconMap = new Map<
      string,
      { group: THREE.Group; ring: THREE.Mesh; core: THREE.Mesh }
    >();

    ALL_DESTINATIONS.forEach((dest) => {
      const [lon, lat] = dest.lonLat;
      const p = latLonToCartesian(lat, lon, 1.81);
      const bGroup = new THREE.Group();
      bGroup.position.set(p.x, p.y, p.z);
      // Orient beacon outward along surface normal
      bGroup.lookAt(p.x * 2, p.y * 2, p.z * 2);

      const isOcean = dest.kind === 'ocean';
      const baseColor = isOcean ? '#38bdf8' : '#34d399';
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 16, 16),
        new THREE.MeshBasicMaterial({ color: baseColor })
      );
      core.userData.destinationId = dest.id;
      oceanClickables.push(core);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.095, 0.14, 28),
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        })
      );
      ring.position.z = 0.01;
      ring.userData.destinationId = dest.id;
      oceanClickables.push(ring);

      bGroup.add(core, ring);
      oceansGlobePivot.add(bGroup);
      oceanBeaconMap.set(dest.id, { group: bGroup, ring, core });
    });

    // =========================================================================
    // SCENE 6: DISTANCE & TIME (3D Great-Circle Flight Arc + Solar Meridian)
    // =========================================================================
    const distanceGroup = new THREE.Group();
    scene.add(distanceGroup);

    const distanceGlobePivot = new THREE.Group();
    distanceGroup.add(distanceGlobePivot);

    const distanceEarthMat = createDayNightEarthMaterial(textures);
    const distanceEarthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.72, sphereSegW, sphereSegH),
      distanceEarthMat
    );
    distanceGlobePivot.add(distanceEarthMesh);

    distanceGlobePivot.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.86, cloudSegW, cloudSegH),
        createAtmosphereHaloMaterial('#38bdf8', 0.65, 3.5)
      )
    );

    // 12 subtle 15°-spaced longitude meridian rings (= 24 hourly solar bands)
    const meridianMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.14,
    });
    for (let i = 0; i < 12; i++) {
      const mRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.735, 0.005, 6, 72),
        meridianMat
      );
      mRing.rotation.y = (i / 12) * Math.PI;
      distanceGlobePivot.add(mRing);
    }

    // Active illuminated Solar Clock Longitude Meridian
    const activeLonMeridian = new THREE.Mesh(
      new THREE.TorusGeometry(1.755, 0.016, 10, 96),
      new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.9 })
    );
    distanceGlobePivot.add(activeLonMeridian);

    // Dynamic Great-Circle Flight Arc Container + Plane
    const flightArcGroup = new THREE.Group();
    distanceGlobePivot.add(flightArcGroup);

    let flightArcMesh: THREE.Mesh | null = null;
    let flightCurve: THREE.CatmullRomCurve3 | null = null;
    let lastRouteKey = '';

    const originBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#34d399' })
    );
    const destBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fbbf24' })
    );
    const flightPlane = createMiniaturePlaneMesh('#38bdf8');
    flightPlane.scale.setScalar(1.25);
    flightArcGroup.add(originBeacon, destBeacon, flightPlane);

    const rebuildFlightArcIfNeeded = (
      from: { lat: number; lon: number },
      to: { lat: number; lon: number }
    ) => {
      const key = `${from.lat.toFixed(2)},${from.lon.toFixed(2)}->${to.lat.toFixed(2)},${to.lon.toFixed(2)}`;
      if (key === lastRouteKey) return;
      lastRouteKey = key;

      if (flightArcMesh) {
        flightArcMesh.geometry.dispose();
        (flightArcMesh.material as THREE.Material).dispose();
        flightArcGroup.remove(flightArcMesh);
        flightArcMesh = null;
      }

      const arcPts = buildGreatCircleArcPoints(
        from.lat,
        from.lon,
        to.lat,
        to.lon,
        1.74,
        0.58,
        64
      );
      const vectors = arcPts.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
      flightCurve = new THREE.CatmullRomCurve3(vectors);

      const tubeGeo = new THREE.TubeGeometry(flightCurve, 64, 0.02, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.92,
      });
      flightArcMesh = new THREE.Mesh(tubeGeo, tubeMat);
      flightArcGroup.add(flightArcMesh);

      const startPos = vectors[0];
      const endPos = vectors[vectors.length - 1];
      originBeacon.position.copy(startPos);
      destBeacon.position.copy(endPos);
    };

    // =========================================================================
    // SCENE 7: PROTECT EARTH (Living Biosphere Earth + Pledge Orbital Rings)
    // =========================================================================
    const protectGroup = new THREE.Group();
    scene.add(protectGroup);

    const protectEarthMat = createDayNightEarthMaterial(textures);
    const protectEarthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.72, sphereSegW, sphereSegH),
      protectEarthMat
    );
    protectGroup.add(protectEarthMesh);

    const protectClouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.76, cloudSegW, cloudSegH),
      new THREE.MeshStandardMaterial({
        map: textures.earthCloudsMap,
        transparent: true,
        opacity: 0.45,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    protectGroup.add(protectClouds);

    const protectHaloMat = createAtmosphereHaloMaterial('#34d399', 0.78, 3.1);
    const protectHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.89, cloudSegW, cloudSegH),
      protectHaloMat
    );
    protectGroup.add(protectHalo);

    const stewardshipOrbits: Array<{ ring: THREE.Mesh; sat: THREE.Mesh; speed: number }> = [];
    for (let i = 0; i < 6; i++) {
      const r = 2.08 + i * 0.14;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.012, 8, 84),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#34d399' : '#38bdf8',
          transparent: true,
          opacity: 0.15,
        })
      );
      ring.rotation.x = Math.PI / 2 + (i - 2.5) * 0.22;
      ring.rotation.y = i * 0.45;
      const sat = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#6ee7b7' : '#7dd3fc',
        })
      );
      ring.add(sat);
      protectGroup.add(ring);
      stewardshipOrbits.push({ ring, sat, speed: 0.45 + i * 0.12 });
    }

    // Pre-compile shaders on hardware GPU so switching between all 7 tabs never stutters
    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Ignore optional pre-warm failure
      }
    }

    // =========================================================================
    // CAMERA TRANSITIONS, RAYCAST INTERACTION & RESIZE HANDLING
    // =========================================================================
    const desiredCamPos = initialPreset.pos.clone();
    const desiredTarget = initialPreset.target.clone();
    let isTransitioningCamera = false;
    let lastTab = stateRef.current.activeTab;
    let lastDayView = stateRef.current.dayClimateView;
    let dirtyFrames = 36;

    const wakeStage = () => {
      dirtyFrames = Math.max(dirtyFrames, 36);
    };
    wakeStageRef.current = wakeStage;

    const triggerCameraReset = () => {
      const preset = getCameraPresetForMode(
        stateRef.current.activeTab,
        stateRef.current.dayClimateView
      );
      desiredCamPos.copy(preset.pos);
      desiredTarget.copy(preset.target);
      isTransitioningCamera = true;
      wakeStage();
    };
    resetCamRef.current = triggerCameraReset;

    setCamAngleRef.current = (pos, target) => {
      desiredCamPos.set(pos[0], pos[1], pos[2]);
      desiredTarget.set(target[0], target[1], target[2]);
      isTransitioningCamera = true;
      wakeStage();
    };

    const handleUserOrbitStart = () => {
      isTransitioningCamera = false;
      wakeStage();
    };
    const handleControlsChange = () => {
      wakeStage();
    };
    controls.addEventListener('start', handleUserOrbitStart);
    controls.addEventListener('change', handleControlsChange);

    // Raycaster for 3D click & throttled desktop hover picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverRaycastMs = 0;

    const updatePointerNdc = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      wakeStage();
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return; // Ignore orbit drags

      updatePointerNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);

      const st = stateRef.current;
      if (st.activeTab === 'inside') {
        const hits = raycaster.intersectObjects(insideClickables, false);
        if (hits.length > 0) {
          const hitLayer = hits[0].object.userData.earthLayerId as
            | EarthLayerSpec['id']
            | undefined;
          if (hitLayer) {
            callbacksRef.current.onSelectLayer?.(hitLayer);
            wakeStage();
          }
        }
      } else if (st.activeTab === 'oceans') {
        const hits = raycaster.intersectObjects(oceanClickables, false);
        if (hits.length > 0) {
          const destId = hits[0].object.userData.destinationId as string | undefined;
          const found = ALL_DESTINATIONS.find((d) => d.id === destId);
          if (found) {
            callbacksRef.current.onSelectDestination?.(found);
            wakeStage();
          }
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      if (!thermal.enableHoverRaycast || ev.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastHoverRaycastMs < 55) return;
      lastHoverRaycastMs = now;

      const st = stateRef.current;
      if (st.activeTab !== 'inside' && st.activeTab !== 'oceans') {
        canvas.style.cursor = 'grab';
        setHoverHint(null);
        return;
      }
      updatePointerNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const targets = st.activeTab === 'inside' ? insideClickables : oceanClickables;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        canvas.style.cursor = 'pointer';
        if (st.activeTab === 'inside') {
          const id = hits[0].object.userData.earthLayerId as string | undefined;
          if (id) setHoverHint(`Click to inspect ${id.replace('-', ' ')}`);
        } else {
          const id = hits[0].object.userData.destinationId as string | undefined;
          const found = ALL_DESTINATIONS.find((d) => d.id === id);
          if (found) setHoverHint(`Focus ${found.name}`);
        }
      } else {
        canvas.style.cursor = 'grab';
        setHoverHint(null);
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointermove', handlePointerMove);

    // WebGL context loss safety + tab visibility pause
    let contextLost = false;
    let isTabHidden = typeof document !== 'undefined' && document.hidden;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      wakeStage();
    };
    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (!isTabHidden) {
        lastTimeMs = performance.now();
        lastDrawMs = 0;
        wakeStage();
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // ResizeObserver (rAF-coalesced so canvas resizing never triggers a ResizeObserver loop)
    let resizeRaf = 0;
    let lastW = width;
    let lastH = height;
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const nextW = Math.max(260, Math.round(entry.contentRect.width));
      const nextH = Math.max(240, Math.round(entry.contentRect.height));
      if (nextW === lastW && nextH === lastH) return;
      lastW = nextW;
      lastH = nextH;
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        if (disposed) return;
        camera.aspect = lastW / lastH;
        camera.updateProjectionMatrix();
        renderer.setSize(lastW, lastH, false);
        wakeStage();
      });
    });
    resizeObserver.observe(container);

    // =========================================================================
    // ZERO-GC ANIMATION LOOP WITH MOBILE THERMAL PACING & PAUSED-IDLE SLEEP
    // =========================================================================
    const dummy = new THREE.Object3D();
    const tmpVecA = new THREE.Vector3();
    const tmpVecB = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const tmpProj = new THREE.Vector3();

    let rafId = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let lastDrawMs = 0;
    let elapsedSec = 0;
    let flightProgress = 0;

    // Silky continuous sub-hour & sub-month accumulators for Day & Seasons
    let smoothHour = stateRef.current.simHour;
    let lastObservedHour = stateRef.current.simHour;
    let smoothMonth = stateRef.current.simMonth;
    let lastObservedMonth = stateRef.current.simMonth;
    let lastCalloutKey = '';

    // Pre-seed ocean globe target angles
    let currentOceanRotY = -Math.PI / 2;
    let currentOceanRotX = 0.05;
    let currentDistRotY = -Math.PI / 2;
    let currentDistRotX = 0.12;

    const updateProjectedCallout = (
      worldPos: THREE.Vector3 | null,
      title: string,
      subtitle: string
    ) => {
      const el = calloutRef.current;
      if (!el) return;
      if (!worldPos) {
        if (lastCalloutKey !== '') {
          el.style.opacity = '0';
          lastCalloutKey = '';
        }
        return;
      }
      tmpProj.copy(worldPos).project(camera);
      const visible =
        tmpProj.z >= -1 &&
        tmpProj.z <= 1 &&
        Math.abs(tmpProj.x) <= 0.92 &&
        Math.abs(tmpProj.y) <= 0.88;
      if (!visible) {
        el.style.opacity = '0';
        return;
      }
      const px = (tmpProj.x * 0.5 + 0.5) * lastW;
      const py = (-tmpProj.y * 0.5 + 0.5) * lastH;
      const clampedX = Math.max(82, Math.min(lastW - 82, px));
      const clampedY = Math.max(54, Math.min(lastH - 58, py - 24));
      el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = '1';

      const nextKey = `${title}|${subtitle}`;
      if (nextKey !== lastCalloutKey) {
        lastCalloutKey = nextKey;
        if (calloutTitleRef.current) calloutTitleRef.current.textContent = title;
        if (calloutSubRef.current) calloutSubRef.current.textContent = subtitle;
      }
    };

    const scheduleNextFrame = (fn: FrameRequestCallback) => {
      if (disposed) return;
      if (capability.isSoftwareGl) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl.flush();
          const poll = () => {
            if (disposed) {
              gl.deleteSync(sync);
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.TIMEOUT_EXPIRED) {
              setTimeout(poll, 14);
            } else {
              gl.deleteSync(sync);
              rafId = requestAnimationFrame(fn);
            }
          };
          setTimeout(poll, 18);
          return;
        }
      }
      rafId = requestAnimationFrame(fn);
    };

    const animate = (nowMs: number) => {
      if (disposed) return;

      // Pause cleanly while tab is hidden (zero GPU burn in background)
      if (isTabHidden) {
        rafId = requestAnimationFrame(animate);
        return;
      }

      // Mobile / Eco thermal FPS pacing
      if (
        thermal.minFrameIntervalMs > 0 &&
        lastDrawMs > 0 &&
        nowMs - lastDrawMs < thermal.minFrameIntervalMs
      ) {
        rafId = requestAnimationFrame(animate);
        return;
      }

      const st = stateRef.current;

      // Detect tab or sub-view change -> smooth camera transition
      if (st.activeTab !== lastTab || st.dayClimateView !== lastDayView) {
        lastTab = st.activeTab;
        lastDayView = st.dayClimateView;
        triggerCameraReset();
      }

      // When paused and camera/transitions have settled, sleep GPU until user interacts
      const needsRender = st.isPlaying || isTransitioningCamera || dirtyFrames > 0;
      if (!needsRender) {
        lastTimeMs = nowMs;
        rafId = requestAnimationFrame(animate);
        return;
      }

      lastDrawMs = nowMs;
      if (!st.isPlaying && dirtyFrames > 0) {
        dirtyFrames -= 1;
      }

      const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      const dt = rawDt;
      const speed = Math.max(0.25, Math.min(3, st.simSpeed || 1));

      if (st.isPlaying) {
        elapsedSec += dt * speed;
      }

      // Toggle active scene visibility
      insideGroup.visible = st.activeTab === 'inside';
      dayClimateGroup.visible = st.activeTab === 'day-climate';
      tectonicsGroup.visible = st.activeTab === 'tectonics';
      atmosphereGroup.visible = st.activeTab === 'atmosphere';
      oceansGroup.visible = st.activeTab === 'oceans';
      distanceGroup.visible = st.activeTab === 'distance-time';
      protectGroup.visible = st.activeTab === 'protect';

      // Subtle background starfield drift
      starfield.rotation.y = elapsedSec * 0.008;

      let calloutWorld: THREE.Vector3 | null = null;
      let calloutTitle = '';
      let calloutSub = '';

      // -----------------------------------------------------------------------
      // UPDATE ACTIVE 3D SCENE
      // -----------------------------------------------------------------------
      if (st.activeTab === 'inside') {
        textures.magmaMap.offset.x = (elapsedSec * 0.03) % 1;
        textures.magmaMap.offset.y = (elapsedSec * 0.018) % 1;
        insideClouds.rotation.y = elapsedSec * 0.04;
        dipoleGroup.rotation.y = elapsedSec * 0.14;
        if (st.isPlaying) {
          insidePivot.rotation.y = Math.sin(elapsedSec * 0.28) * 0.24;
        }

        // Smooth exploded cutaway offsets + active layer highlight
        (['crust', 'mantle', 'outer-core', 'inner-core'] as const).forEach((layerId) => {
          const offset = computeExplodedLayerOffset(layerId, st.explodeFactor);
          const grp = insideLayerGroups[layerId];
          grp.position.x = THREE.MathUtils.damp(grp.position.x, offset.x, 7.5, dt);
          grp.position.y = THREE.MathUtils.damp(grp.position.y, offset.y, 7.5, dt);
          grp.position.z = THREE.MathUtils.damp(grp.position.z, offset.z, 7.5, dt);

          const isSelected = st.selectedLayerId === layerId;
          insideLayerMaterials[layerId].forEach((m) => {
            const baseEmissive =
              layerId === 'crust'
                ? 0.12
                : layerId === 'mantle'
                  ? 0.85
                  : layerId === 'outer-core'
                    ? 0.95
                    : 1.5;
            const targetEmissive = isSelected ? baseEmissive + 0.58 : baseEmissive * 0.65;
            m.emissiveIntensity = THREE.MathUtils.damp(
              m.emissiveIntensity,
              targetEmissive,
              8,
              dt
            );
          });
        });

        const corePulse = 1.72 + Math.sin(elapsedSec * 3.0) * 0.15;
        innerCoreGlow.scale.set(corePulse, corePulse, 1);

        // Project active selected layer cutaway point for floating 3D callout
        const activeLayerMeta = EARTH_LAYERS.find((l) => l.id === st.selectedLayerId);
        if (activeLayerMeta) {
          const layerRadiusAnchor =
            st.selectedLayerId === 'crust'
              ? 1.78
              : st.selectedLayerId === 'mantle'
                ? 1.24
                : st.selectedLayerId === 'outer-core'
                  ? 0.72
                  : 0.12;
          const activeGrp = insideLayerGroups[st.selectedLayerId];
          tmpVecB.set(layerRadiusAnchor * 0.72, 0.32, layerRadiusAnchor * 0.72);
          activeGrp.localToWorld(tmpVecB);
          calloutWorld = tmpVecB;
          calloutTitle = activeLayerMeta.name;
          calloutSub = activeLayerMeta.thicknessLabel;
        }
      } else if (st.activeTab === 'day-climate') {
        planetViewGroup.visible = st.dayClimateView === 'planet';
        orbitViewGroup.visible = st.dayClimateView === 'orbit';

        // Sync continuous visual hour/month whenever user manually scrubs slider
        if (st.simHour !== lastObservedHour) {
          smoothHour = st.simHour;
          lastObservedHour = st.simHour;
        }
        if (st.simMonth !== lastObservedMonth) {
          smoothMonth = st.simMonth;
          lastObservedMonth = st.simMonth;
        }

        // Silky continuous sub-hour / sub-month orbital & diurnal motion
        if (st.isPlaying) {
          if (st.dayClimateView === 'planet') {
            smoothHour = (smoothHour + dt * 2.1 * speed) % 24;
            const nextIntHour = Math.floor(smoothHour) % 24;
            if (nextIntHour !== lastObservedHour) {
              lastObservedHour = nextIntHour;
              callbacksRef.current.onAnimateHour?.(nextIntHour);
            }
          } else {
            smoothMonth = (smoothMonth + dt * 1.1 * speed) % 12;
            const nextIntMonth = Math.floor(smoothMonth) % 12;
            if (nextIntMonth !== lastObservedMonth) {
              lastObservedMonth = nextIntMonth;
              callbacksRef.current.onAnimateMonth?.(nextIntMonth);
            }
          }
        }

        if (st.dayClimateView === 'planet') {
          const sunDir = computeSunDirectionForHour(smoothHour, st.solarDeclinationDeg);
          tmpVecA.set(sunDir.x, sunDir.y, sunDir.z).normalize();
          if (dayNightEarthMat.uniforms.uSunDir.value.dot(tmpVecA) < -0.98) {
            dayNightEarthMat.uniforms.uSunDir.value.x += 0.15;
          }
          dayNightEarthMat.uniforms.uSunDir.value.lerp(tmpVecA, Math.min(1, dt * 10)).normalize();
          planetSunOrb.position.copy(dayNightEarthMat.uniforms.uSunDir.value).multiplyScalar(3.4);

          planetEarthMesh.rotation.y = elapsedSec * 0.08;
          planetCloudsMesh.rotation.y = elapsedSec * 0.115;

          // Update active latitude ring & beacon smoothly
          const latRad = st.simLat * DEG2RAD;
          const targetY = 1.78 * Math.sin(latRad);
          const targetScale = Math.max(0.06, Math.cos(latRad));
          activeLatRing.position.y = THREE.MathUtils.damp(activeLatRing.position.y, targetY, 9, dt);
          const curScale = THREE.MathUtils.damp(activeLatRing.scale.x, targetScale, 9, dt);
          activeLatRing.scale.set(curScale, curScale, 1);

          latBeaconGroup.position.set(0, activeLatRing.position.y, 1.79 * curScale);
        } else {
          // Smooth continuous Heliocentric Orbit Seasons View
          textures.sunMap.offset.x = (elapsedSec * 0.025) % 1;
          sunMesh.rotation.y = elapsedSec * 0.16;
          const targetPos = computeOrbitEarthPosition(smoothMonth, 3.55, 3.2);
          orbitEarthAnchor.position.x = THREE.MathUtils.damp(
            orbitEarthAnchor.position.x,
            targetPos.x,
            8,
            dt
          );
          orbitEarthAnchor.position.z = THREE.MathUtils.damp(
            orbitEarthAnchor.position.z,
            targetPos.z,
            8,
            dt
          );
          orbitEarthMesh.rotation.y = elapsedSec * 0.65;

          // Sun direction vector from Earth toward origin (0,0,0)
          tmpVecA
            .set(-orbitEarthAnchor.position.x, 0, -orbitEarthAnchor.position.z)
            .normalize();
          orbitEarthMat.uniforms.uSunDir.value.copy(tmpVecA);
        }
      } else if (st.activeTab === 'tectonics') {
        textures.magmaMap.offset.x = (elapsedSec * 0.04) % 1;
        textures.magmaMap.offset.y = (elapsedSec * 0.02) % 1;

        const mode = st.selectedTectonic;
        const cycle = (Math.sin(elapsedSec * 1.15) + 1) * 0.5; // 0..1 rhythmic motion
        const arrowBob = Math.sin(elapsedSec * 2.4) * 0.06;

        // Smooth plate target positions per tectonic regime
        let lX = -1.35;
        let lY = 0;
        let lZ = 0;
        let rX = 1.35;
        let rY = 0;
        let rZ = 0;

        if (mode === 'divergent') {
          lX = -1.42 - cycle * 0.36;
          rX = 1.42 + cycle * 0.36;
          leftForceArrow.position.set(lX - 0.12 - arrowBob, 0.96, 0.2);
          leftForceArrow.rotation.set(0, Math.PI, 0);
          rightForceArrow.position.set(rX + 0.12 + arrowBob, 0.96, 0.2);
          rightForceArrow.rotation.set(0, 0, 0);
        } else if (mode === 'subduction') {
          lX = -1.36 + cycle * 0.18;
          lY = -0.14;
          rX = 1.24;
          rY = 0.06;
          leftForceArrow.position.set(lX + 0.2 + arrowBob, 0.88, 0.2);
          leftForceArrow.rotation.set(0, 0, -0.35);
          rightForceArrow.position.set(rX - 0.12 - arrowBob, 1.04, 0.2);
          rightForceArrow.rotation.set(0, Math.PI, 0);
        } else if (mode === 'collision') {
          lX = -1.32 + cycle * 0.22;
          rX = 1.32 - cycle * 0.22;
          leftForceArrow.position.set(lX + 0.12 + arrowBob, 1.0, 0.2);
          leftForceArrow.rotation.set(0, 0, 0);
          rightForceArrow.position.set(rX - 0.12 - arrowBob, 1.0, 0.2);
          rightForceArrow.rotation.set(0, Math.PI, 0);
        } else if (mode === 'transform') {
          lX = -1.31;
          rX = 1.31;
          const shear = Math.sin(elapsedSec * 1.4) * 0.42;
          lZ = -shear;
          rZ = shear;
          leftForceArrow.position.set(lX, 0.96, lZ - 0.18);
          leftForceArrow.rotation.set(0, Math.PI / 2, 0);
          rightForceArrow.position.set(rX, 0.96, rZ + 0.18);
          rightForceArrow.rotation.set(0, -Math.PI / 2, 0);
        }

        leftPlateGroup.position.x = THREE.MathUtils.damp(leftPlateGroup.position.x, lX, 6.5, dt);
        leftPlateGroup.position.y = THREE.MathUtils.damp(leftPlateGroup.position.y, lY, 6.5, dt);
        leftPlateGroup.position.z = THREE.MathUtils.damp(leftPlateGroup.position.z, lZ, 6.5, dt);
        rightPlateGroup.position.x = THREE.MathUtils.damp(rightPlateGroup.position.x, rX, 6.5, dt);
        rightPlateGroup.position.y = THREE.MathUtils.damp(rightPlateGroup.position.y, rY, 6.5, dt);
        rightPlateGroup.position.z = THREE.MathUtils.damp(rightPlateGroup.position.z, rZ, 6.5, dt);

        // Mode-specific feature visibility & uplift scaling
        leftWater.visible = mode === 'divergent' || mode === 'subduction';
        rightWater.visible = mode === 'divergent';
        divingSlab.visible = mode === 'subduction';
        riftRidge.visible = mode === 'divergent';
        volcanoArcGroup.visible = mode === 'subduction';
        collisionRangeGroup.visible = mode === 'collision';
        faultSeam.visible = mode === 'transform';
        seismicRipple.visible = mode === 'transform';

        if (mode === 'collision') {
          const uplift = 0.72 + cycle * 0.36;
          collisionRangeGroup.scale.y = THREE.MathUtils.damp(
            collisionRangeGroup.scale.y,
            uplift,
            6,
            dt
          );
        }
        if (mode === 'divergent') {
          riftRidge.scale.x = 0.55 + cycle * 0.55;
        }
        if (mode === 'transform') {
          const pulse = (elapsedSec * 0.9) % 1;
          const s = 0.6 + pulse * 4.4;
          seismicRipple.scale.set(s, s, 1);
          seismicRippleMat.opacity = (1 - pulse) * 0.85;
        }

        // Magma & volcanic particles (divergent upwelling or subduction volcanic plumes)
        magmaParticles.visible = mode === 'divergent' || mode === 'subduction';
        if (magmaParticles.visible) {
          for (let i = 0; i < magmaParticleCount; i++) {
            const phase = ((elapsedSec * 0.55 + i / magmaParticleCount) % 1);
            if (mode === 'divergent') {
              const px = Math.sin(i * 4.1) * 0.24;
              const py = -0.82 + phase * 1.18;
              const pz = ((i % 9) - 4) * 0.26;
              dummy.position.set(px, py, pz);
              const sc = Math.sin(phase * Math.PI) * 1.1;
              dummy.scale.setScalar(Math.max(0.01, sc));
            } else {
              const ventIdx = i % 3;
              const vx = ventIdx === 0 ? 0.95 : ventIdx === 1 ? 1.15 : 0.88;
              const vz = ventIdx === 0 ? -0.72 : ventIdx === 1 ? 0.08 : 0.78;
              const py = -0.65 + phase * 2.35;
              const drift = phase > 0.65 ? (phase - 0.65) * 0.85 : 0;
              dummy.position.set(
                vx + Math.sin(elapsedSec * 2 + i) * 0.07 + drift,
                py,
                vz + Math.cos(elapsedSec * 1.7 + i) * 0.06
              );
              const sc = phase > 0.65 ? 0.85 + (phase - 0.65) * 2.2 : 0.72;
              dummy.scale.setScalar(sc);
            }
            dummy.updateMatrix();
            magmaParticles.setMatrixAt(i, dummy.matrix);
          }
          magmaParticles.instanceMatrix.needsUpdate = true;
        }
      } else if (st.activeTab === 'atmosphere') {
        // Smooth altitude probe tracking
        const normH = altitudeKmToNormalizedHeight(st.simAltitudeKm);
        const targetProbeY = colBottomY + normH * colHeight;
        altitudeProbeGroup.position.y = THREE.MathUtils.damp(
          altitudeProbeGroup.position.y,
          targetProbeY,
          8,
          dt
        );
        probeBody.rotation.y = elapsedSec * 1.4;

        // Animate clouds, plane, balloon, meteors, aurora & ISS
        cloudClusterGroup.position.x = Math.sin(elapsedSec * 0.35) * 0.22;
        atmoPlane.position.x = -1.55 + ((elapsedSec * 0.42) % 3.1);
        balloonGroup.position.y = ozoneY + Math.sin(elapsedSec * 1.3) * 0.08;
        auroraMat.uniforms.uTime.value = elapsedSec;
        issMesh.position.x = Math.sin(elapsedSec * 0.48) * 1.15;
        issMesh.position.z = Math.cos(elapsedSec * 0.48) * 0.45;
        issMesh.rotation.y = elapsedSec * 0.35;
        satGroup.rotation.y = -elapsedSec * 0.5;

        meteors.forEach((m, idx) => {
          const p = ((elapsedSec * 0.85 + idx * 0.33) % 1);
          m.position.x = -1.4 + p * 2.4 + idx * 0.25;
          m.position.y = mesoY + 0.32 - p * 0.52;
        });

        // Animate Hydrologic Water Cycle droplets with active stage emphasis
        const stage = st.activeWaterStage;
        waterParticleMat.color.set(
          stage === 'evaporation'
            ? '#fde047'
            : stage === 'condensation'
              ? '#e0f2fe'
              : stage === 'precipitation'
                ? '#38bdf8'
                : '#2dd4bf'
        );

        for (let i = 0; i < waterParticleCount; i++) {
          const p = (elapsedSec * 0.45 + i / waterParticleCount) % 1;
          const bucket = i % 4;
          let px = 0;
          let py = colBottomY;
          let pz = ((i % 5) - 2) * 0.26;

          if (bucket === 0) {
            px = -1.45 + (i % 7) * 0.18;
            py = colBottomY + 0.08 + p * 0.68;
          } else if (bucket === 1) {
            px = -0.8 + p * 1.95;
            py = colBottomY + 0.72 + Math.sin(p * Math.PI * 2 + i) * 0.1;
          } else if (bucket === 2) {
            px = 0.6 + (i % 6) * 0.18 - p * 0.12;
            py = colBottomY + 0.76 - p * 0.62;
          } else {
            px = 1.25 - p * 1.9;
            py = colBottomY + 0.32 - p * 0.24;
          }

          const isStageActive =
            (bucket === 0 && stage === 'evaporation') ||
            (bucket === 1 && stage === 'condensation') ||
            (bucket === 2 && stage === 'precipitation') ||
            (bucket === 3 && stage === 'collection');
          const scale = isStageActive ? 1.55 : 0.72;
          dummy.position.set(px, py, pz);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          waterParticles.setMatrixAt(i, dummy.matrix);
        }
        waterParticles.instanceMatrix.needsUpdate = true;

        // Floating 3D altitude probe callout
        tmpVecB.set(0.35, altitudeProbeGroup.position.y + 0.12, 0.25);
        calloutWorld = tmpVecB;
        calloutTitle = `Altitude Probe · ${st.simAltitudeKm} km`;
        calloutSub =
          st.simAltitudeKm <= 12
            ? 'Troposphere'
            : st.simAltitudeKm <= 50
              ? 'Stratosphere'
              : st.simAltitudeKm <= 85
                ? 'Mesosphere'
                : st.simAltitudeKm <= 500
                  ? 'Thermosphere'
                  : 'Exosphere';
      } else if (st.activeTab === 'oceans') {
        oceansCloudsMesh.rotation.y = elapsedSec * 0.045;
        const focused = ALL_DESTINATIONS.find((d) => d.id === st.focusedDestinationId);
        if (focused) {
          const [lon, lat] = focused.lonLat;
          const target = targetGlobeRotationForLatLon(lat, lon);
          currentOceanRotY = THREE.MathUtils.damp(currentOceanRotY, target.rotY, 5.5, dt);
          currentOceanRotX = THREE.MathUtils.damp(currentOceanRotX, target.rotX, 5.5, dt);
          oceansGlobePivot.rotation.y = currentOceanRotY;
          oceansGlobePivot.rotation.x = currentOceanRotX;
        } else if (st.isPlaying) {
          oceansGlobePivot.rotation.y += dt * 0.2 * speed;
        }

        const pulse = 1.0 + Math.sin(elapsedSec * 4.0) * 0.22;
        oceanBeaconMap.forEach((b, id) => {
          const isFocused = id === st.focusedDestinationId;
          const targetS = isFocused ? 1.55 * pulse : 0.85;
          b.ring.scale.setScalar(targetS);
          (b.ring.material as THREE.MeshBasicMaterial).opacity = isFocused ? 0.95 : 0.32;
          b.core.scale.setScalar(isFocused ? 1.35 : 0.9);
          if (isFocused && focused) {
            b.core.getWorldPosition(tmpVecB);
            calloutWorld = tmpVecB;
            calloutTitle = focused.name;
            calloutSub = focused.kind === 'ocean' ? 'Ocean Basin' : 'Continent';
          }
        });
      } else if (st.activeTab === 'distance-time') {
        rebuildFlightArcIfNeeded(st.fromPoint, st.toPoint);

        // Rotate globe smoothly toward midpoint of the flight route
        const midLon = (st.fromPoint.lon + st.toPoint.lon) * 0.5;
        const midLat = (st.fromPoint.lat + st.toPoint.lat) * 0.5;
        const target = targetGlobeRotationForLatLon(midLat, midLon);
        currentDistRotY = THREE.MathUtils.damp(currentDistRotY, target.rotY, 4.5, dt);
        currentDistRotX = THREE.MathUtils.damp(currentDistRotX, target.rotX, 4.5, dt);
        distanceGlobePivot.rotation.y = currentDistRotY;
        distanceGlobePivot.rotation.x = currentDistRotX;

        // Solar meridian longitude ring rotation
        activeLonMeridian.rotation.y = -st.simLon * DEG2RAD;

        // Animate miniature plane along the Great-Circle arc
        if (flightCurve) {
          if (st.isPlaying) {
            flightProgress = (flightProgress + dt * 0.22 * speed) % 1;
          }
          flightCurve.getPointAt(flightProgress, tmpVecA);
          flightCurve.getPointAt(Math.min(0.999, flightProgress + 0.015), tmpVecB);
          flightPlane.position.copy(tmpVecA);
          tmpUp.copy(tmpVecA).normalize();
          flightPlane.up.copy(tmpUp);
          flightPlane.lookAt(tmpVecB);

          flightPlane.getWorldPosition(tmpVecB);
          calloutWorld = tmpVecB;
          calloutTitle = `${st.fromPoint.name} → ${st.toPoint.name}`;
          calloutSub = `${Math.round(flightProgress * 100)}% of arc`;
        }
      } else if (st.activeTab === 'protect') {
        const ratio = st.totalPledges > 0 ? st.pledgesCount / st.totalPledges : 0;
        protectEarthMat.uniforms.uBiosphereBoost.value = THREE.MathUtils.damp(
          protectEarthMat.uniforms.uBiosphereBoost.value,
          ratio,
          5,
          dt
        );
        protectHaloMat.uniforms.uIntensity.value = 0.58 + ratio * 0.48;
        if (st.isPlaying) {
          protectEarthMesh.rotation.y = elapsedSec * 0.16;
          protectClouds.rotation.y = elapsedSec * 0.21;
        }

        stewardshipOrbits.forEach((orb, idx) => {
          const unlocked = idx < st.pledgesCount;
          const mat = orb.ring.material as THREE.MeshBasicMaterial;
          mat.opacity = THREE.MathUtils.damp(mat.opacity, unlocked ? 0.58 : 0.09, 6, dt);
          orb.sat.visible = unlocked;
          if (unlocked) {
            const ang = elapsedSec * orb.speed + idx * 1.1;
            const r = 2.08 + idx * 0.14;
            orb.sat.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0);
          }
        });
      }

      // Smooth damped camera preset transitions (cancelled on user drag)
      if (isTransitioningCamera) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 3.4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 3.4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 3.4, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 3.4, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 3.4, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 3.4, dt);

        if (
          camera.position.distanceTo(desiredCamPos) < 0.025 &&
          controls.target.distanceTo(desiredTarget) < 0.025
        ) {
          isTransitioningCamera = false;
        }
      }

      controls.update();

      if (!contextLost) {
        renderer.render(scene, camera);
        updateProjectedCallout(calloutWorld, calloutTitle, calloutSub);
      }

      scheduleNextFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleUserOrbitStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.InstancedMesh
        ) {
          obj.geometry?.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material?.dispose();
        }
      });

      textures.dispose();
      envRT?.dispose();
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // Ignore if context was already released
      }
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  const stageTitle =
    activeTab === 'inside'
      ? 'Interactive 3D Earth Cutaway'
      : activeTab === 'day-climate'
        ? dayClimateView === 'orbit'
          ? '3D Heliocentric Solar Orbit'
          : '3D Day-Night & Climate Globe'
        : activeTab === 'tectonics'
          ? '3D Plate Tectonics Diorama'
          : activeTab === 'atmosphere'
            ? '3D Atmospheric Column & Water Cycle'
            : activeTab === 'oceans'
              ? '3D Global Ocean & Continent Explorer'
              : activeTab === 'distance-time'
                ? '3D Great-Circle Flight & Solar Clock'
                : '3D Living Biosphere Earth';

  const stageLegend: Array<{ color: string; label: string }> =
    activeTab === 'inside'
      ? [
          { color: '#38bdf8', label: 'Crust' },
          { color: '#fb923c', label: 'Mantle' },
          { color: '#f59e0b', label: 'Outer core' },
          { color: '#fef08a', label: 'Inner core' },
        ]
      : activeTab === 'day-climate'
        ? [
            { color: '#fde68a', label: 'Day' },
            { color: '#1e3a8a', label: 'Night' },
            { color: '#fb7185', label: 'Tropics' },
            { color: '#7dd3fc', label: 'Polar' },
          ]
        : activeTab === 'tectonics'
          ? [
              { color: '#38bdf8', label: 'Ocean plate' },
              { color: '#4ade80', label: 'Continent' },
              { color: '#fb923c', label: 'Volcanoes' },
              { color: '#ef4444', label: 'Mantle' },
            ]
          : activeTab === 'atmosphere'
            ? [
                { color: '#7dd3fc', label: 'Air' },
                { color: '#e2e8f0', label: 'Clouds' },
                { color: '#38bdf8', label: 'Rain' },
                { color: '#fbbf24', label: 'Sun' },
              ]
            : activeTab === 'oceans'
              ? [
                  { color: '#0284c7', label: 'Ocean' },
                  { color: '#22c55e', label: 'Land' },
                  { color: '#f8fafc', label: 'Ice' },
                ]
              : activeTab === 'distance-time'
                ? [
                    { color: '#38bdf8', label: 'Route' },
                    { color: '#fbbf24', label: 'Sunlit' },
                    { color: '#64748b', label: 'Night' },
                  ]
                : [
                    { color: '#22c55e', label: 'Life' },
                    { color: '#38bdf8', label: 'Water' },
                    { color: '#f59e0b', label: 'Climate' },
                  ];

  const cameraAngles = getCameraAngleOptions(activeTab, dayClimateView);
  const speedSteps = [0.5, 1, 2] as const;

  const handleCycleSpeed = () => {
    const idx = speedSteps.indexOf(effectiveSpeed as (typeof speedSteps)[number]);
    const next = speedSteps[(idx + 1) % speedSteps.length];
    if (onChangeSimSpeed) onChangeSimSpeed(next);
    else setInternalSpeed(next);
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-cyan-900/50 bg-[#07111f] bg-[radial-gradient(ellipse_at_50%_38%,#1d4e89_0%,#12203c_42%,#070b16_78%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_40px_-24px_rgba(8,47,73,0.85)] transition-[min-height] duration-300 ${
        isStageExpanded
          ? 'min-h-[420px] sm:min-h-[540px] lg:min-h-[620px]'
          : 'min-h-[300px] sm:min-h-[360px] lg:min-h-[500px]'
      }`}
      data-testid="planet-lab-3d-stage"
    >
      {/* Top minimal studio HUD bar (zero backdrop-blur over WebGL for mobile smoothness) */}
      <div className="pointer-events-none absolute left-3 right-3 top-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/75 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-200">
          <Compass className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="whitespace-nowrap">{stageTitle}</span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {/* Context-specific 3D view toggle for Day & Seasons */}
          {activeTab === 'day-climate' && onChangeDayClimateView && (
            <div
              className="inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-950/92 p-0.5"
              role="tablist"
              aria-label="3D simulation camera view"
            >
              <button
                type="button"
                onClick={() => onChangeDayClimateView('planet')}
                data-testid="planet-lab-3d-view-planet"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dayClimateView === 'planet'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe2 className="h-3.5 w-3.5 shrink-0" />
                <span>Planet View</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDayClimateView('orbit')}
                data-testid="planet-lab-3d-view-orbit"
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dayClimateView === 'orbit'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Orbit className="h-3.5 w-3.5 shrink-0" />
                <span>Orbit View</span>
              </button>
            </div>
          )}

          {/* Camera angle presets (desktop / tablet quick viewpoints) */}
          {!webglUnavailable && cameraAngles.length > 1 && (
            <div
              className="hidden sm:inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-950/92 p-0.5"
              role="group"
              aria-label="3D camera angle presets"
            >
              <Camera className="mx-1.5 h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
              {cameraAngles.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setActiveAngleId(opt.id);
                    setCamAngleRef.current?.(opt.pos, opt.target);
                  }}
                  className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    activeAngleId === opt.id
                      ? 'bg-slate-700/90 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Stage expand toggle */}
          {onToggleStageExpanded && (
            <button
              type="button"
              onClick={onToggleStageExpanded}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-950/92 text-slate-300 transition-colors hover:border-sky-400/70 hover:text-white"
              aria-label={isStageExpanded ? 'Restore stage size' : 'Expand 3D stage'}
              title={isStageExpanded ? 'Restore stage size' : 'Expand 3D stage'}
            >
              {isStageExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Three.js WebGL2 Stage OR Seamless Interactive 3D-Projected Canvas Fallback */}
      {webglUnavailable ? (
        <PlanetLabCanvasFallback
          activeTab={activeTab}
          selectedLayerId={selectedLayerId}
          onSelectLayer={onSelectLayer}
          explodeFactor={explodeFactor}
          dayClimateView={dayClimateView}
          simHour={simHour}
          simLat={simLat}
          simMonth={simMonth}
          solarDeclinationDeg={solarDeclinationDeg}
          selectedTectonic={selectedTectonic}
          simAltitudeKm={simAltitudeKm}
          activeWaterStage={activeWaterStage}
          focusedDestinationId={focusedDestinationId}
          onSelectDestination={onSelectDestination}
          fromPoint={fromPoint}
          toPoint={toPoint}
          simLon={simLon}
          pledgesCount={pledgesCount}
          totalPledges={totalPledges}
          isPlaying={isPlaying}
          simSpeed={effectiveSpeed}
          resetCounter={fallbackResetCounter}
          onAnimateHour={onAnimateHour}
          onAnimateMonth={onAnimateMonth}
        />
      ) : (
        <>
          <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />
          {/* Live 3D-projected floating telemetry callout (DOM transform updated zero-GC) */}
          <div
            ref={calloutRef}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="pointer-events-none absolute left-0 top-0 z-10 rounded-lg border border-sky-400/45 bg-slate-950/92 px-2.5 py-1 shadow-lg transition-opacity duration-200"
            aria-hidden="true"
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
              <span ref={calloutTitleRef} className="text-[11px] font-bold text-white" />
            </div>
            <span
              ref={calloutSubRef}
              className="block pl-3 font-mono text-[10px] font-medium tabular-nums text-sky-300"
            />
          </div>
        </>
      )}

      <div
        data-testid="planet-lab-stage-legend"
        className="pointer-events-none absolute bottom-12 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5"
      >
        {stageLegend.map((item) => (
          <span
            key={item.label}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-2 py-0.5 text-[10px] font-medium text-slate-100"
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.label}
          </span>
        ))}
      </div>

      {/* Bottom minimalist studio controls bar (zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2">
        <div className="truncate rounded-lg border border-slate-800/90 bg-slate-950/90 px-2.5 py-1 text-[11px] font-medium text-slate-300">
          {hoverHint ??
            (activeTab === 'inside'
              ? 'Drag to orbit · Tap any 3D layer'
              : activeTab === 'oceans'
                ? 'Drag to orbit · Tap any 3D beacon'
                : 'Drag to orbit · Pinch or scroll to zoom')}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleCycleSpeed}
            data-testid="planet-lab-3d-speed-toggle"
            className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950/92 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-slate-200 transition-colors hover:border-sky-400/70 hover:text-sky-300"
            aria-label={`Simulation speed ${effectiveSpeed}x — click to cycle`}
            title="Cycle simulation speed (0.5×, 1×, 2×)"
          >
            <Gauge className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>{effectiveSpeed}×</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlaying}
            data-testid="planet-lab-3d-play-toggle"
            className="inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950/92 px-2.5 py-1 text-[11px] font-semibold text-slate-100 transition-colors hover:border-sky-400/70 hover:text-sky-300"
            aria-label={isPlaying ? 'Pause 3D simulation' : 'Play 3D simulation'}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAngleId('default');
              resetCamRef.current?.();
              setFallbackResetCounter((c) => c + 1);
            }}
            data-testid="planet-lab-3d-reset-cam"
            className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950/92 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-sky-400/70 hover:text-white"
            aria-label="Reset 3D camera"
            title="Reset 3D camera (R)"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
