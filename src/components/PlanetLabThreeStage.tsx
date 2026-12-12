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
  Compass,
  Globe2,
  Orbit,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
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

function createStarfield(glowSprite: THREE.Texture): THREE.Points {
  const count = 420;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#e2f0ff'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#fde68a'),
    new THREE.Color('#bae6fd'),
  ];

  for (let i = 0; i < count; i++) {
    // Golden-ratio spherical shell between radius 18 and 30
    const u = (i + 0.5) / count;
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

function getCameraPresetForMode(
  tab: PlanetLabTab,
  dayClimateView: DayClimateViewMode
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  switch (tab) {
    case 'inside':
      return {
        pos: new THREE.Vector3(3.75, 2.05, 3.85),
        target: new THREE.Vector3(0, 0, 0),
      };
    case 'day-climate':
      if (dayClimateView === 'orbit') {
        return {
          pos: new THREE.Vector3(0.4, 5.2, 7.6),
          target: new THREE.Vector3(0, 0, 0),
        };
      }
      return {
        pos: new THREE.Vector3(0.6, 1.05, 5.25),
        target: new THREE.Vector3(0, 0, 0),
      };
    case 'tectonics':
      return {
        pos: new THREE.Vector3(0.6, 2.65, 5.75),
        target: new THREE.Vector3(0, 0.05, 0),
      };
    case 'atmosphere':
      return {
        pos: new THREE.Vector3(0.35, 0.35, 6.2),
        target: new THREE.Vector3(0, 0.1, 0),
      };
    case 'oceans':
      return {
        pos: new THREE.Vector3(0, 0.55, 5.1),
        target: new THREE.Vector3(0, 0, 0),
      };
    case 'distance-time':
      return {
        pos: new THREE.Vector3(0.35, 1.05, 5.25),
        target: new THREE.Vector3(0, 0, 0),
      };
    case 'protect':
      return {
        pos: new THREE.Vector3(0.4, 0.9, 5.15),
        target: new THREE.Vector3(0, 0, 0),
      };
  }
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
  onAnimateHour,
  onAnimateMonth,
}: PlanetLabThreeStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [fallbackResetCounter, setFallbackResetCounter] = useState(0);
  const [hoverHint, setHoverHint] = useState<string | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);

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
  });

  const callbacksRef = useRef({
    onSelectLayer,
    onSelectDestination,
    onAnimateHour,
    onAnimateMonth,
  });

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
    };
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
    const isSoftwareGl = capability.isSoftwareGl;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';

    // Progressive WebGL2 acquisition cascade (handles alpha, antialias & software GPUs cleanly)
    let gl: WebGL2RenderingContext | null = acquireWebGL2Context(canvas, {
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      gl = acquireWebGL2Context(canvas, {
        alpha: true,
        antialias: false,
        failIfMajorPerformanceCaveat: false,
      });
    }
    if (!gl) {
      try {
        const raw = canvas.getContext('webgl2');
        if (raw && !raw.isContextLost()) {
          gl = raw;
        }
      } catch {
        gl = null;
      }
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
        antialias: !isSoftwareGl,
        powerPreference: 'default',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    container.innerHTML = '';
    container.appendChild(canvas);

    const dpr = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor('#060d1b', 1);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060d1b');
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      envRT = createSmoothStudioEnvTexture(renderer, false);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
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
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 13.5;
    controls.target.copy(initialPreset.target);
    controls.update();

    // Shared 3-point warm/cool scientific studio lighting
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.2);
    keyLight.position.set(5, 4, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.95);
    rimLight.position.set(-5, -2, -5);
    scene.add(rimLight);

    // Procedural PBR textures
    const textures = createPlanetLabTextures(renderer);

    // Subtle deep-space starfield backdrop
    const starfield = createStarfield(textures.glowSprite);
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
        56,
        40,
        Math.PI,
        Math.PI * 1.5,
        0,
        Math.PI
      );
      const shellMesh = new THREE.Mesh(shellGeo, outerMat);
      registerLayerMesh(shellMesh, layerId, outerMat);
      grp.add(shellMesh);

      // Seal the two 90-degree vertical cutaway faces using RingGeometry (semi-annulus from -PI/2 to +PI/2)
      const capGeo =
        innerR > 0.01
          ? new THREE.RingGeometry(innerR, outerR, 44, 1, -Math.PI / 2, Math.PI)
          : new THREE.CircleGeometry(outerR, 44, -Math.PI / 2, Math.PI);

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
      emissiveIntensity: 1.65,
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
      new THREE.SphereGeometry(1.75, 64, 48),
      dayNightEarthMat
    );
    planetTiltGroup.add(planetEarthMesh);

    const planetCloudsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.785, 56, 40),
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
      new THREE.SphereGeometry(1.9, 48, 36),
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
    const oceanWaterMat = new THREE.MeshPhysicalMaterial({
      color: '#0284c7',
      roughness: 0.16,
      metalness: 0.08,
      transmission: 0.55,
      transparent: true,
      opacity: 0.72,
      ior: 1.33,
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

    // InstancedMesh for rising magma droplets & volcanic ash plumes (36 instances)
    const magmaParticleCount = 36;
    const magmaParticles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.065, 10, 10),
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
      new THREE.SphereGeometry(1.78, 64, 48),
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
      new THREE.SphereGeometry(1.815, 48, 36),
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
        new THREE.SphereGeometry(1.93, 48, 36),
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
      new THREE.SphereGeometry(1.72, 64, 48),
      distanceEarthMat
    );
    distanceGlobePivot.add(distanceEarthMesh);

    distanceGlobePivot.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.86, 48, 36),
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
      new THREE.SphereGeometry(1.72, 64, 48),
      protectEarthMat
    );
    protectGroup.add(protectEarthMesh);

    const protectClouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.76, 48, 36),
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
      new THREE.SphereGeometry(1.89, 48, 36),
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

    // =========================================================================
    // CAMERA TRANSITIONS, RAYCAST INTERACTION & RESIZE HANDLING
    // =========================================================================
    const desiredCamPos = initialPreset.pos.clone();
    const desiredTarget = initialPreset.target.clone();
    let isTransitioningCamera = false;
    let lastTab = stateRef.current.activeTab;
    let lastDayView = stateRef.current.dayClimateView;

    const triggerCameraReset = () => {
      const preset = getCameraPresetForMode(
        stateRef.current.activeTab,
        stateRef.current.dayClimateView
      );
      desiredCamPos.copy(preset.pos);
      desiredTarget.copy(preset.target);
      isTransitioningCamera = true;
    };
    resetCamRef.current = triggerCameraReset;

    const handleUserOrbitStart = () => {
      isTransitioningCamera = false;
    };
    controls.addEventListener('start', handleUserOrbitStart);

    // Raycaster for 3D click & hover picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointerNdc = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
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
          }
        }
      } else if (st.activeTab === 'oceans') {
        const hits = raycaster.intersectObjects(oceanClickables, false);
        if (hits.length > 0) {
          const destId = hits[0].object.userData.destinationId as string | undefined;
          const found = ALL_DESTINATIONS.find((d) => d.id === destId);
          if (found) {
            callbacksRef.current.onSelectDestination?.(found);
          }
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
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

    // WebGL context loss safety
    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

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
      });
    });
    resizeObserver.observe(container);

    // =========================================================================
    // ZERO-GC ANIMATION LOOP WITH SOFTWARE-GL PACING
    // =========================================================================
    const dummy = new THREE.Object3D();
    const tmpVecA = new THREE.Vector3();
    const tmpVecB = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();

    let rafId = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let elapsedSec = 0;
    let simAnimAccumulator = 0;
    let flightProgress = 0;

    // Pre-seed ocean globe target angles
    let currentOceanRotY = -Math.PI / 2;
    let currentOceanRotX = 0.05;
    let currentDistRotY = -Math.PI / 2;
    let currentDistRotX = 0.12;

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
              setTimeout(poll, 12);
            } else {
              gl.deleteSync(sync);
              rafId = requestAnimationFrame(fn);
            }
          };
          setTimeout(poll, 16);
          return;
        }
      }
      rafId = requestAnimationFrame(fn);
    };

    const animate = (nowMs: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;

      const st = stateRef.current;
      if (st.isPlaying) {
        elapsedSec += dt;
      }

      // Detect tab or sub-view change -> smooth camera transition
      if (st.activeTab !== lastTab || st.dayClimateView !== lastDayView) {
        lastTab = st.activeTab;
        lastDayView = st.dayClimateView;
        triggerCameraReset();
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
          grp.position.x = THREE.MathUtils.damp(grp.position.x, offset.x, 7, dt);
          grp.position.y = THREE.MathUtils.damp(grp.position.y, offset.y, 7, dt);
          grp.position.z = THREE.MathUtils.damp(grp.position.z, offset.z, 7, dt);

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
            const targetEmissive = isSelected ? baseEmissive + 0.55 : baseEmissive * 0.65;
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
      } else if (st.activeTab === 'day-climate') {
        planetViewGroup.visible = st.dayClimateView === 'planet';
        orbitViewGroup.visible = st.dayClimateView === 'orbit';

        // Gently advance hour or month when playing
        if (st.isPlaying) {
          simAnimAccumulator += dt;
          if (st.dayClimateView === 'planet' && simAnimAccumulator >= 0.45) {
            simAnimAccumulator = 0;
            callbacksRef.current.onAnimateHour?.((st.simHour + 1) % 24);
          } else if (st.dayClimateView === 'orbit' && simAnimAccumulator >= 0.9) {
            simAnimAccumulator = 0;
            callbacksRef.current.onAnimateMonth?.((st.simMonth + 1) % 12);
          }
        }

        if (st.dayClimateView === 'planet') {
          const sunDir = computeSunDirectionForHour(st.simHour, st.solarDeclinationDeg);
          tmpVecA.set(sunDir.x, sunDir.y, sunDir.z).normalize();
          dayNightEarthMat.uniforms.uSunDir.value.lerp(tmpVecA, Math.min(1, dt * 8));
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
          // Orbit Seasons View
          textures.sunMap.offset.x = (elapsedSec * 0.025) % 1;
          sunMesh.rotation.y = elapsedSec * 0.16;
          const targetPos = computeOrbitEarthPosition(st.simMonth, 3.55, 3.2);
          orbitEarthAnchor.position.x = THREE.MathUtils.damp(
            orbitEarthAnchor.position.x,
            targetPos.x,
            6,
            dt
          );
          orbitEarthAnchor.position.z = THREE.MathUtils.damp(
            orbitEarthAnchor.position.z,
            targetPos.z,
            6,
            dt
          );
          orbitEarthMesh.rotation.y = elapsedSec * 0.6;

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
        } else if (mode === 'subduction') {
          lX = -1.36 + cycle * 0.18;
          lY = -0.14;
          rX = 1.24;
          rY = 0.06;
        } else if (mode === 'collision') {
          lX = -1.32 + cycle * 0.22;
          rX = 1.32 - cycle * 0.22;
        } else if (mode === 'transform') {
          lX = -1.31;
          rX = 1.31;
          const shear = Math.sin(elapsedSec * 1.4) * 0.42;
          lZ = -shear;
          rZ = shear;
        }

        leftPlateGroup.position.x = THREE.MathUtils.damp(leftPlateGroup.position.x, lX, 6, dt);
        leftPlateGroup.position.y = THREE.MathUtils.damp(leftPlateGroup.position.y, lY, 6, dt);
        leftPlateGroup.position.z = THREE.MathUtils.damp(leftPlateGroup.position.z, lZ, 6, dt);
        rightPlateGroup.position.x = THREE.MathUtils.damp(rightPlateGroup.position.x, rX, 6, dt);
        rightPlateGroup.position.y = THREE.MathUtils.damp(rightPlateGroup.position.y, rY, 6, dt);
        rightPlateGroup.position.z = THREE.MathUtils.damp(rightPlateGroup.position.z, rZ, 6, dt);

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
              // Subduction: magma rises from diving slab up through volcanic vents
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
          7,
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
          const bucket = i % 4; // 0=evap, 1=condense, 2=precip, 3=collection
          let px = 0;
          let py = colBottomY;
          let pz = ((i % 5) - 2) * 0.26;

          if (bucket === 0) {
            // Rise from ocean
            px = -1.45 + (i % 7) * 0.18;
            py = colBottomY + 0.08 + p * 0.68;
          } else if (bucket === 1) {
            // Swirl across clouds toward mountain
            px = -0.8 + p * 1.95;
            py = colBottomY + 0.72 + Math.sin(p * Math.PI * 2 + i) * 0.1;
          } else if (bucket === 2) {
            // Fall as rain over mountains
            px = 0.6 + (i % 6) * 0.18 - p * 0.12;
            py = colBottomY + 0.76 - p * 0.62;
          } else {
            // Flow back down coastal slope to sea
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
          oceansGlobePivot.rotation.y += dt * 0.2;
        }

        const pulse = 1.0 + Math.sin(elapsedSec * 4.0) * 0.22;
        oceanBeaconMap.forEach((b, id) => {
          const isFocused = id === st.focusedDestinationId;
          const targetS = isFocused ? 1.55 * pulse : 0.85;
          b.ring.scale.setScalar(targetS);
          (b.ring.material as THREE.MeshBasicMaterial).opacity = isFocused ? 0.95 : 0.32;
          b.core.scale.setScalar(isFocused ? 1.35 : 0.9);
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
            flightProgress = (flightProgress + dt * 0.22) % 1;
          }
          flightCurve.getPointAt(flightProgress, tmpVecA);
          flightCurve.getPointAt(Math.min(0.999, flightProgress + 0.015), tmpVecB);
          flightPlane.position.copy(tmpVecA);
          tmpUp.copy(tmpVecA).normalize();
          flightPlane.up.copy(tmpUp);
          flightPlane.lookAt(tmpVecB);
        }
      } else if (st.activeTab === 'protect') {
        const ratio = st.totalPledges > 0 ? st.pledgesCount / st.totalPledges : 0;
        protectEarthMat.uniforms.uBiosphereBoost.value = THREE.MathUtils.damp(
          protectEarthMat.uniforms.uBiosphereBoost.value,
          ratio,
          5,
          dt
        );
        protectHaloMat.uniforms.uIntensity.value = 0.58 + ratio * 0.45;
        if (st.isPlaying) {
          protectEarthMesh.rotation.y = elapsedSec * 0.16;
          protectClouds.rotation.y = elapsedSec * 0.21;
        }

        stewardshipOrbits.forEach((orb, idx) => {
          const unlocked = idx < st.pledgesCount;
          const mat = orb.ring.material as THREE.MeshBasicMaterial;
          mat.opacity = THREE.MathUtils.damp(mat.opacity, unlocked ? 0.55 : 0.09, 6, dt);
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
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 6.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 6.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 6.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 6.5, dt);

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
      controls.dispose();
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

  return (
    <div
      className="relative flex h-full min-h-[340px] w-full flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#060d1b] lg:min-h-[490px]"
      data-testid="planet-lab-3d-stage"
    >
      {/* Top minimal viewport label (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute left-3.5 right-3.5 top-3 z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-950/85 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-200">
          <Compass className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="whitespace-nowrap">{stageTitle}</span>
        </div>

        {/* Context-specific 3D view toggle for Day & Seasons */}
        {activeTab === 'day-climate' && onChangeDayClimateView && (
          <div
            className="pointer-events-auto inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-950/90 p-0.5"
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
          resetCounter={fallbackResetCounter}
          onAnimateHour={onAnimateHour}
          onAnimateMonth={onAnimateMonth}
        />
      ) : (
        <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Bottom minimalist studio controls bar (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute bottom-3 left-3.5 right-3.5 z-10 flex items-center justify-between gap-2">
        <div className="rounded-lg border border-slate-800/90 bg-slate-950/85 px-2.5 py-1 text-[11px] font-medium text-slate-300">
          {hoverHint ??
            (activeTab === 'inside'
              ? 'Drag to orbit · Click any 3D layer'
              : activeTab === 'oceans'
                ? 'Drag to orbit · Click any 3D beacon'
                : 'Drag to orbit · Scroll to zoom')}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlaying}
            data-testid="planet-lab-3d-play-toggle"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-slate-100 transition-colors hover:border-sky-400/70 hover:text-sky-300"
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
              resetCamRef.current?.();
              setFallbackResetCounter((c) => c + 1);
            }}
            data-testid="planet-lab-3d-reset-cam"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-sky-400/70 hover:text-white"
            aria-label="Reset 3D camera"
            title="Reset 3D camera"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
