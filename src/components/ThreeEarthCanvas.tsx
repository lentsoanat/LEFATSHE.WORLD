import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { createSmoothStudioEnvTexture } from '../utils/studioEnv';
import type {
  MapParticleLayers,
  OceanTurmoilEvent,
  VisualTheme,
  WeatherDisruptionEvent,
} from '../types/atlas';
import type { WorldFeatureProperties } from '../services/dataService';
import {
  GLOBAL_AIR_ROUTES,
  GLOBAL_INTERNET_CABLES,
  GLOBAL_RAIL_CORRIDORS,
  GLOBAL_SHIPPING_LANES,
} from '../data/globalFlows';
import { d3RotationToGlobeEuler, geoToSphereCartesian } from '../utils/atlasMath';
import { createCoastalSdfTexture } from '../utils/coastalDistanceField';
import { buildExtrudedCountryGeometryData } from '../utils/countryExtrusion3D';
import { interpolateGreatCircleWaypoints } from '../utils/intelligenceUtils';
import { OCEAN_TURMOIL_META } from '../utils/oceanTurmoil';
import { WEATHER_CATEGORY_META } from '../utils/weatherDisruptions';
import { detectThermalPerformanceProfile } from '../utils/devicePerformance';
import { acquireWebGL2Context, detectWebGLCapability } from '../utils/webglSupport';

const BLUE_MARBLE_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg';
const EARTH_TOPOLOGY_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png';
const EARTH_WATER_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png';

const MAX_TURMOIL_UNIFORMS = 12;

interface ThreeEarthCanvasProps {
  width: number;
  height: number;
  visualTheme: VisualTheme;
  rotation3d: [number, number, number];
  zoom3d: number;
  selectedCoords: [number, number] | null;
  selectedFeature?: Feature<Geometry, WorldFeatureProperties> | null;
  selectedFillColor?: string | null;
  globeAutoSpin: boolean;
  particleLayers: MapParticleLayers;
  showOceanWaves: boolean;
  showAtmosphereClouds: boolean;
  showWeatherDisruptions: boolean;
  weatherDisruptions: WeatherDisruptionEvent[];
  oceanTurmoil: OceanTurmoilEvent[];
  worldFeatures: FeatureCollection<Geometry, WorldFeatureProperties> | null;
  active?: boolean;
  /** Suspends continuous ambient RAF frames while keeping the last rendered frame visible (e.g. behind modals or mobile drawers). */
  paused?: boolean;
  revealOpacity?: number;
  /** Suppresses aviation & trade flow layers during intro/continent assembly, then smoothly draws them in once continents settle. */
  suppressFlows?: boolean;
  centerOffset?: { x: number; y: number };
  captureRef?: MutableRefObject<(() => HTMLCanvasElement | null) | null>;
  onReady?: () => void;
  onWebglFallback?: () => void;
}


/**
 * Generates a calm, matte bathymetric ocean gradient canvas texture for Dark and Light 3D globes
 * (no decorative blobs or hard-baked grid lines so real topographical contours and view toggles stay crisp).
 */
function createCartographicGlobeTexture(mode: 'dark' | 'light'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    if (mode === 'dark') {
      grad.addColorStop(0, '#071A3C');
      grad.addColorStop(0.28, '#0E3168');
      grad.addColorStop(0.5, '#16488E');
      grad.addColorStop(0.72, '#0E3168');
      grad.addColorStop(1, '#061532');
    } else {
      grad.addColorStop(0, '#6AB4F0');
      grad.addColorStop(0.5, '#8ECAF8');
      grad.addColorStop(1, '#5FA8E8');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a neutral 2x2 fallback data texture so custom shader uniforms always sample validly.
 */
function createFallbackMaskTexture(r: number, g = r, b = r): THREE.DataTexture {
  const data = new Uint8Array([
    r, g, b, 255,
    r, g, b, 255,
    r, g, b, 255,
    r, g, b, 255,
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft procedural wispy orbital cloud veil with trade-wind bands.
 */
function createProceduralCloudTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 240; i++) {
      const cx = rand() * w;
      const cy = 36 + rand() * (h - 72);
      const rx = 24 + rand() * 92;
      const ry = 7 + rand() * 22;
      const alpha = 0.035 + rand() * 0.075;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(0.55, `rgba(224, 242, 254, ${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((rand() - 0.5) * 0.32);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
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

/**
 * Creates a soft radial glow dot sprite for orbital stars and particle flows.
 */
function createStarSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.35, 'rgba(224, 242, 254, 0.72)');
    g.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPower;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vec3 viewDir = normalize(vViewPosition);
    float rim = clamp(0.70 - dot(-vNormal, viewDir), 0.0, 1.0);
    float glow = pow(rim, uPower) * uIntensity;
    gl_FragColor = vec4(uColor, glow);
  }
`;

const INNER_LIMB_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSunColor;
  uniform float uIntensity;
  uniform float uPower;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vec3 viewDir = normalize(vViewPosition);
    vec3 norm = normalize(vNormal);
    float fresnel = pow(clamp(1.0 - max(dot(norm, viewDir), 0.0), 0.0, 1.0), uPower);
    float sunBias = clamp(dot(norm, normalize(vec3(0.72, 0.42, 0.56))) * 0.5 + 0.55, 0.25, 1.15);
    vec3 finalCol = mix(uColor, uSunColor, smoothstep(0.65, 1.0, sunBias) * 0.35);
    gl_FragColor = vec4(finalCol, fresnel * uIntensity * sunBias);
  }
`;

// Scratch vectors pre-allocated outside render loop (zero GC)
const _beaconPos = new THREE.Vector3();
const _beaconUp = new THREE.Vector3(0, 1, 0);
const _beaconDir = new THREE.Vector3();
const _beaconQuat = new THREE.Quaternion();

interface EarthShaderUniforms {
  uTime: { value: number };
  uWaterMap: { value: THREE.Texture };
  uWaterReady: { value: number };
  uCoastSdfMap: { value: THREE.Texture };
  uCoastSdfReady: { value: number };
  uCoastSdfSize: { value: THREE.Vector2 };
  uTopoMap: { value: THREE.Texture };
  uTopoReady: { value: number };
  uWavesEnabled: { value: number };
  uThemeMode: { value: number }; // 0 = dark, 1 = light, 2 = photoreal
  uTopoScale: { value: number };
  uTurmoilPosType: { value: THREE.Vector4[] };
  uTurmoilParams: { value: THREE.Vector4[] };
  uTurmoilCount: { value: number };
}

function packTurmoilUniforms(
  events: OceanTurmoilEvent[],
  posTypeArr: THREE.Vector4[],
  paramsArr: THREE.Vector4[]
): number {
  const capped = (events || []).slice(0, MAX_TURMOIL_UNIFORMS);
  for (let i = 0; i < MAX_TURMOIL_UNIFORMS; i++) {
    if (i < capped.length) {
      const ev = capped[i];
      const [lon, lat] = ev.coordinates;
      const p = geoToSphereCartesian(lon, lat, 1);
      const len = Math.hypot(p.x, p.y, p.z) || 1;
      const meta = OCEAN_TURMOIL_META[ev.kind];
      posTypeArr[i].set(p.x / len, p.y / len, p.z / len, meta.shaderTypeCode);
      const radiusRad = THREE.MathUtils.degToRad(Math.max(4, Math.min(24, ev.radiusDeg)));
      const intensity = Math.max(0.25, Math.min(1, ev.intensity));
      const spin = ev.hemisphere >= 0 ? 1 : -1;
      const phaseOffset = ((i * 1.6180339) % 1) * Math.PI * 2;
      paramsArr[i].set(radiusRad, intensity, spin, phaseOffset);
    } else {
      posTypeArr[i].set(0, 1, 0, 0);
      paramsArr[i].set(0.1, 0, 1, 0);
    }
  }
  return capped.length;
}

export function ThreeEarthCanvas({
  width,
  height,
  visualTheme,
  rotation3d,
  zoom3d,
  selectedCoords,
  selectedFeature = null,
  selectedFillColor = null,
  globeAutoSpin,
  particleLayers,
  showOceanWaves,
  showAtmosphereClouds,
  showWeatherDisruptions,
  weatherDisruptions,
  oceanTurmoil,
  worldFeatures,
  active = true,
  paused = false,
  revealOpacity = 1,
  suppressFlows = false,
  centerOffset = { x: 0, y: 0 },
  captureRef,
  onReady,
  onWebglFallback,
}: ThreeEarthCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const captureRefHolder = useRef(captureRef);
  captureRefHolder.current = captureRef;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Mutable live state ref read by the WebGL scene without ever tearing down the renderer
  const stateRef = useRef({
    width,
    height,
    visualTheme,
    rotation3d,
    zoom3d,
    selectedCoords,
    selectedFeature,
    selectedFillColor,
    globeAutoSpin,
    particleLayers,
    showOceanWaves,
    showAtmosphereClouds,
    showWeatherDisruptions,
    weatherDisruptions,
    oceanTurmoil,
    worldFeatures,
    active,
    paused,
    suppressFlows,
    centerOffset,
  });
  stateRef.current = {
    width,
    height,
    visualTheme,
    rotation3d,
    zoom3d,
    selectedCoords,
    selectedFeature,
    selectedFillColor,
    globeAutoSpin,
    particleLayers,
    showOceanWaves,
    showAtmosphereClouds,
    showWeatherDisruptions,
    weatherDisruptions,
    oceanTurmoil,
    worldFeatures,
    active,
    paused,
    suppressFlows,
    centerOffset,
  };

  const requestRenderRef = useRef<(() => void) | null>(null);
  const syncThemeRef = useRef<((theme: VisualTheme, showClouds: boolean) => void) | null>(null);
  const syncResizeRef = useRef<((w: number, h: number) => void) | null>(null);
  const syncDisruptionsRef = useRef<((events: WeatherDisruptionEvent[]) => void) | null>(null);
  const syncTurmoilRef = useRef<((events: OceanTurmoilEvent[]) => void) | null>(null);
  const syncCoastSdfRef = useRef<
    ((features: FeatureCollection<Geometry, WorldFeatureProperties> | null) => void) | null
  >(null);
  const syncSelectedCountryRef = useRef<
    ((feature: Feature<Geometry, WorldFeatureProperties> | null, fillHex: string | null) => void) | null
  >(null);
  const didMountRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onFallbackRef = useRef(onWebglFallback);
  onFallbackRef.current = onWebglFallback;

  // Mount Three.js WebGLRenderer once cleanly
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const webglCapability = detectWebGLCapability();
    if (!webglCapability.supported) {
      setStatus('error');
      onFallbackRef.current?.();
      return;
    }

    const isSoftwareGl = webglCapability.isSoftwareGl;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const coarseDevice =
      (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 800px)').matches) ||
      (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4);

    const thermal = detectThermalPerformanceProfile(isSoftwareGl);
    const antialias = thermal.antialias && !coarseDevice;
    const canvas = document.createElement('canvas');
    const context = acquireWebGL2Context(canvas, {
      alpha: true,
      antialias,
      powerPreference: 'high-performance',
    });
    if (!context) {
      setStatus('error');
      onFallbackRef.current?.();
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context,
        antialias,
        alpha: true,
        powerPreference: thermal.powerPreference,
      });
    } catch {
      setStatus('error');
      onFallbackRef.current?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(thermal.effectiveDpr);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'three-earth-canvas');
    renderer.domElement.setAttribute('data-engine', 'three-webgl');

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Smooth single-softbox studio environment map (zero RoomEnvironment box polka-dots)
    const envRT: THREE.WebGLRenderTarget | null = createSmoothStudioEnvTexture(
      renderer,
      stateRef.current.visualTheme === 'light'
    );
    scene.environment = envRT.texture;
    scene.environmentIntensity = stateRef.current.visualTheme === 'light' ? 0.64 : 0.56;

    const { width: initW, height: initH } = stateRef.current;
    const camera = new THREE.OrthographicCamera(
      -initW * 0.5,
      initW * 0.5,
      initH * 0.5,
      -initH * 0.5,
      -2000,
      2000
    );
    camera.position.set(0, 0, 900);
    camera.lookAt(0, 0, 0);

    // Soft, balanced 3-point cartographic lighting rig (no harsh specular disco-ball glare)
    const sunKey = new THREE.DirectionalLight(0xfff8ee, 1.32);
    sunKey.position.set(-540, 340, 580);
    scene.add(sunKey);

    const hemiFill = new THREE.HemisphereLight(0xcbe8fd, 0x091322, 0.92);
    scene.add(hemiFill);

    const rimBack = new THREE.DirectionalLight(0x38bdf8, 0.34);
    rimBack.position.set(520, -240, -240);
    scene.add(rimBack);

    // Orbital Starfield
    const starCount = isSoftwareGl ? 180 : 480;
    const starPositions = new Float32Array(starCount * 3);
    let starSeed = 918273;
    const starRand = () => {
      starSeed = (starSeed * 16807) % 2147483647;
      return (starSeed - 1) / 2147483646;
    };
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (starRand() - 0.5) * 2400;
      starPositions[i * 3 + 1] = (starRand() - 0.5) * 1600;
      starPositions[i * 3 + 2] = -350 - starRand() * 600;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starSprite = createStarSpriteTexture();
    const starMat = new THREE.PointsMaterial({
      size: 3.1,
      map: starSprite,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xe0f2fe,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Root scaling group (scaled to exact D3 pixel radius R)
    const globeRoot = new THREE.Group();
    scene.add(globeRoot);

    // Rotating planetary body group (locked 1:1 to D3 rotation3d)
    const globeBody = new THREE.Group();
    globeBody.rotation.order = 'XYZ';
    globeRoot.add(globeBody);

    // Textures
    const darkTex = createCartographicGlobeTexture('dark');
    const lightTex = createCartographicGlobeTexture('light');
    const cloudTex = createProceduralCloudTexture();
    const fallbackWaterMask = createFallbackMaskTexture(255);
    const fallbackCoastSdf = createFallbackMaskTexture(128, 255, 0);
    const fallbackTopoMap = createFallbackMaskTexture(0);

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    darkTex.anisotropy = maxAniso;
    lightTex.anisotropy = maxAniso;
    cloudTex.anisotropy = maxAniso;

    let blueMarbleTex: THREE.Texture | null = null;
    let blueMarbleLoaded = false;
    let topoTex: THREE.Texture | null = null;
    let waterTex: THREE.Texture | null = null;
    let coastSdfTex: THREE.DataTexture | null = null;

    // Pre-allocated fixed-size turmoil uniform arrays (zero per-frame allocations)
    const turmoilPosType = Array.from({ length: MAX_TURMOIL_UNIFORMS }, () => new THREE.Vector4(0, 1, 0, 0));
    const turmoilParams = Array.from({ length: MAX_TURMOIL_UNIFORMS }, () => new THREE.Vector4(0.1, 0, 1, 0));
    const initialTurmoilCount = packTurmoilUniforms(
      stateRef.current.oceanTurmoil,
      turmoilPosType,
      turmoilParams
    );

    const earthUniforms: EarthShaderUniforms = {
      uTime: { value: 0 },
      uWaterMap: { value: fallbackWaterMask },
      uWaterReady: { value: 0 },
      uCoastSdfMap: { value: fallbackCoastSdf },
      uCoastSdfReady: { value: 0 },
      uCoastSdfSize: { value: new THREE.Vector2(1024, 512) },
      uTopoMap: { value: fallbackTopoMap },
      uTopoReady: { value: 0 },
      uWavesEnabled: { value: stateRef.current.showOceanWaves ? 1 : 0 },
      uThemeMode: { value: 0 },
      uTopoScale: { value: 0.02 },
      uTurmoilPosType: { value: turmoilPosType },
      uTurmoilParams: { value: turmoilParams },
      uTurmoilCount: { value: initialTurmoilCount },
    };

    // 1. Sculpted Earth Sphere with Shore-Converging Topographical Wave Lines & 24-48h Turmoil Shader
    const earthSegW = isSoftwareGl ? 44 : 96;
    const earthSegH = isSoftwareGl ? 28 : 64;
    const earthGeo = new THREE.SphereGeometry(1, earthSegW, earthSegH);
    const earthMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: darkTex,
      roughness: 0.26,
      metalness: 0.04,
      clearcoat: 0.82,
      clearcoatRoughness: 0.19,
      reflectivity: 0.92,
      envMapIntensity: 0.60,
      bumpScale: isSoftwareGl ? 0.012 : 0.026,
    });

    // Inject shore-converging topographical contour wave lines into BOTH hardware GPU and software WebGL
    // (Vertex-texture relief sampling stays hardware-only to keep SwiftShader completely stall-free)
    earthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = earthUniforms.uTime;
      shader.uniforms.uWaterMap = earthUniforms.uWaterMap;
      shader.uniforms.uWaterReady = earthUniforms.uWaterReady;
      shader.uniforms.uCoastSdfMap = earthUniforms.uCoastSdfMap;
      shader.uniforms.uCoastSdfReady = earthUniforms.uCoastSdfReady;
      shader.uniforms.uCoastSdfSize = earthUniforms.uCoastSdfSize;
      shader.uniforms.uTopoMap = earthUniforms.uTopoMap;
      shader.uniforms.uTopoReady = earthUniforms.uTopoReady;
      shader.uniforms.uWavesEnabled = earthUniforms.uWavesEnabled;
      shader.uniforms.uThemeMode = earthUniforms.uThemeMode;
      shader.uniforms.uTopoScale = earthUniforms.uTopoScale;
      shader.uniforms.uTurmoilPosType = earthUniforms.uTurmoilPosType;
      shader.uniforms.uTurmoilParams = earthUniforms.uTurmoilParams;
      shader.uniforms.uTurmoilCount = earthUniforms.uTurmoilCount;

      shader.vertexShader =
        `
        ${
          !isSoftwareGl
            ? `
        uniform sampler2D uTopoMap;
        uniform float uTopoReady;
        uniform sampler2D uWaterMap;
        uniform float uWaterReady;
        uniform float uTopoScale;
        `
            : ''
        }
        varying vec2 vEarthUv;
        varying vec3 vObjPos;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vEarthUv = uv;
        vObjPos = position;
        ${
          !isSoftwareGl
            ? `
        float elevSample = uTopoReady > 0.5 ? texture2D(uTopoMap, uv).r : 0.0;
        float waterSample = uWaterReady > 0.5 ? texture2D(uWaterMap, uv).r : 1.0;
        // Subtle mountain relief on continents only — zero ocean blob wobble
        float landRelief = (1.0 - smoothstep(0.35, 0.65, waterSample)) * elevSample * uTopoScale;
        transformed += normal * landRelief;
        `
            : ''
        }
        `
      );

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform sampler2D uWaterMap;
        uniform float uWaterReady;
        uniform sampler2D uCoastSdfMap;
        uniform float uCoastSdfReady;
        uniform vec2 uCoastSdfSize;
        uniform sampler2D uTopoMap;
        uniform float uTopoReady;
        uniform float uWavesEnabled;
        uniform float uThemeMode;
        uniform vec4 uTurmoilPosType[${MAX_TURMOIL_UNIFORMS}];
        uniform vec4 uTurmoilParams[${MAX_TURMOIL_UNIFORMS}];
        uniform int uTurmoilCount;
        varying vec2 vEarthUv;
        varying vec3 vObjPos;

        // 4-tap hardware-accelerated uniform Cubic B-Spline texture lookup.
        // Guarantees C2-continuous curvature so ocean wave contours remain completely smooth and rounded
        // with zero sharp corners, polygonal edges, or texel grid artifacts at any zoom level.
        vec4 sampleCoastSdfCubic(sampler2D tex, vec2 uv, vec2 texSize) {
          vec2 tc = uv * texSize - 0.5;
          vec2 f = fract(tc);
          vec2 i = floor(tc);
          vec2 f2 = f * f;
          vec2 f3 = f2 * f;

          vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
          vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
          vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0;
          vec2 w3 = f3 / 6.0;

          vec2 s0 = w0 + w1;
          vec2 s1 = w2 + w3;
          vec2 t0 = (i - 0.5 + w1 / s0) / texSize;
          vec2 t1 = (i + 1.5 + w3 / s1) / texSize;

          return (texture2D(tex, vec2(t0.x, t0.y)) * s0.x +
                  texture2D(tex, vec2(t1.x, t0.y)) * s1.x) * s0.y +
                 (texture2D(tex, vec2(t0.x, t1.y)) * s0.x +
                  texture2D(tex, vec2(t1.x, t1.y)) * s1.x) * s1.y;
        }
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // Crisp bilinear ocean mask preserves exact shoreline termination;
        // C2 cubic B-spline distance & shoaling channels make every wave line silky and rounded.
        vec4 coastSdfCrisp = uCoastSdfReady > 0.5
          ? texture2D(uCoastSdfMap, vEarthUv)
          : vec4(0.5, 1.0, 0.0, 1.0);
        vec4 coastSdfSmooth = uCoastSdfReady > 0.5
          ? sampleCoastSdfCubic(uCoastSdfMap, vEarthUv, uCoastSdfSize)
          : coastSdfCrisp;
        float coastDist = coastSdfSmooth.r;
        float sdfOcean = coastSdfCrisp.g;
        float shoalEnv = coastSdfSmooth.b;
        float wMask = uWaterReady > 0.5 ? texture2D(uWaterMap, vEarthUv).r : 1.0;
        float isOcean = uCoastSdfReady > 0.5
          ? smoothstep(0.38, 0.72, sdfOcean)
          : smoothstep(0.32, 0.68, wMask);

        // 1. Smooth, Rounded Flowing Ocean Wave Contours Gliding Toward Every Coastline
        //    Strictly terminates cleanly at beaches, islands, and borders — zero sharp corners.
        if (uWavesEnabled > 0.5 && isOcean > 0.02) {
          vec3 unitPos = normalize(vObjPos);
          // Soft coastal termination mask (vanishes fluidly right along the beach line)
          float shoreTermination = uCoastSdfReady > 0.5
            ? smoothstep(0.002, 0.020, coastDist) * isOcean
            : isOcean;

          // Low-frequency, gently animated 3D spherical swell drift:
          // breathes fluidly in open water and aligns smoothly parallel to every shoreline near coast.
          float swellA = sin(unitPos.x * 5.2 + unitPos.y * 3.8 + unitPos.z * 4.6 - uTime * 0.14);
          float swellB = cos(unitPos.x * 8.4 - unitPos.z * 7.2 + unitPos.y * 5.6 + uTime * 0.11);
          float swellC = sin(unitPos.y * 11.2 - unitPos.x * 6.8 + unitPos.z * 7.9 - uTime * 0.09);
          float organicWarp = (swellA * 0.56 + swellB * 0.30 + swellC * 0.14)
            * 0.013 * smoothstep(0.024, 0.30, coastDist);

          // Singularity-free concave shoaling curve: wavelength compresses naturally as water
          // shallows toward beaches while keeping a finite, smooth gradient all the way to shore.
          float shoalDist = pow(coastDist + 0.018, 0.74) - pow(0.018, 0.74);

          // Fluid shoreward flow with gentle ocean-swell surge cadence (always advancing smoothly)
          float flowTime = uTime * 0.21 + sin(uTime * 0.42 - shoalDist * 7.5) * 0.042;
          float calmPhase = (shoalDist + organicWarp) * 23.0 + flowTime;

          // Asymmetric flowing-water crest profile:
          // soft rounded shoreward leading edge + silky trailing water sheen behind each wave.
          float fwCalm = max(fwidth(calmPhase), 0.018);
          float aliasFade = 1.0 - smoothstep(0.24, 0.52, fwCalm);
          float dMinor = fract(calmPhase) - 0.5;
          float aaLead = clamp(fwCalm * 1.55, 0.048, 0.22);
          float aaTrail = clamp(fwCalm * 2.35, 0.115, 0.34);
          float minorCrest = pow(
            clamp(smoothstep(-aaLead, 0.0, dMinor) * (1.0 - smoothstep(0.0, aaTrail, dMinor)), 0.0, 1.0),
            0.85
          ) * aliasFade;
          float flowSheen = smoothstep(-0.02, 0.06, dMinor) * (1.0 - smoothstep(0.06, 0.36, dMinor)) * 0.24 * aliasFade;

          // Broad primary ocean swell (1 in 3 waves carries a deeper harmonic highlight)
          float majorPhase = calmPhase * 0.333333;
          float fwMajor = max(fwidth(majorPhase), 0.012);
          float majorAliasFade = 1.0 - smoothstep(0.24, 0.52, fwMajor);
          float dMajor = fract(majorPhase) - 0.5;
          float aaMajorLead = clamp(fwMajor * 1.60, 0.042, 0.20);
          float aaMajorTrail = clamp(fwMajor * 2.45, 0.105, 0.32);
          float majorCrest = smoothstep(-aaMajorLead, 0.0, dMajor)
            * (1.0 - smoothstep(0.0, aaMajorTrail, dMajor))
            * majorAliasFade;

          // Whisper-soft coastal lap glow where incoming swells gently dissolve onto beaches
          float shoreLap = smoothstep(0.042, 0.005, coastDist)
            * smoothstep(0.0, 0.009, coastDist)
            * (0.26 + 0.12 * sin(uTime * 1.15 + swellA * 2.2));

          // Delicate near-shore bathymetric emphasis tapering softly offshore
          float calmLine = (minorCrest * 0.58 + flowSheen + majorCrest * 0.38)
            * mix(0.42, 1.0, shoalEnv)
            + shoreLap * 0.42;

          // 24–48h Real-World News & Telemetry Ocean Turmoil Perturbations
          float turmoilCalmSuppress = 0.0;
          float turmoilLineAccum = 0.0;
          vec3 turmoilTintAccum = vec3(0.0);

          for (int i = 0; i < ${MAX_TURMOIL_UNIFORMS}; i++) {
            if (i >= uTurmoilCount) break;
            vec4 posType = uTurmoilPosType[i];
            float typeCode = posType.w;
            if (typeCode < 0.5) continue;

            vec4 tParams = uTurmoilParams[i];
            float radiusRad = max(tParams.x, 0.04);
            float intensity = tParams.y;
            float spinDir = tParams.z;
            float phaseOff = tParams.w;

            vec3 centerDir = normalize(posType.xyz);
            float cosAng = clamp(dot(unitPos, centerDir), -1.0, 1.0);
            float angDist = acos(cosAng);
            if (angDist > radiusRad * 1.35) continue;

            float normR = angDist / radiusRad;
            float envelope = (1.0 - smoothstep(0.18, 1.25, normR)) * intensity;
            turmoilCalmSuppress = max(turmoilCalmSuppress, envelope * 0.65);

            if (typeCode < 1.5) {
              // TSUNAMI / OFFSHORE SEISMIC SEA: smooth outward-propagating concentric shockwave rings
              // that compress near shorelines and stop cleanly at the coast
              float shockPhase = normR * 10.5 - uTime * 0.95 + shoalEnv * 1.85 + phaseOff;
              float fwShock = max(fwidth(shockPhase), 0.025);
              float dShock = fract(shockPhase) - 0.5;
              float aaShock = clamp(fwShock * 1.65, 0.052, 0.28);
              float shockLine = smoothstep(-aaShock, 0.0, dShock) * (1.0 - smoothstep(0.0, aaShock * 1.45, dShock));
              float epiFade = smoothstep(0.03, 0.14, normR);
              float w = shockLine * envelope * epiFade;
              turmoilLineAccum += w * 1.15;
              vec3 tsunamiColor = uThemeMode > 0.5 && uThemeMode < 1.5
                ? vec3(0.03, 0.46, 0.68)
                : vec3(0.22, 0.88, 0.96);
              turmoilTintAccum += tsunamiColor * w * 1.15;
            } else if (typeCode < 2.5) {
              // CYCLONE / TYPHOON / HURRICANE: smooth Coriolis logarithmic spiral vortex contours
              vec3 refUp = abs(centerDir.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
              vec3 e1 = normalize(cross(refUp, centerDir));
              vec3 e2 = cross(centerDir, e1);
              vec3 rel = unitPos - centerDir * cosAng;
              float theta = atan(dot(rel, e2), dot(rel, e1));
              float eyeMask = smoothstep(0.05, 0.18, normR);
              float spiralPhase = normR * 8.5 - spinDir * (theta / 6.2831853) * 3.0 - uTime * 0.54 + phaseOff;
              float fwSpiral = max(fwidth(spiralPhase), 0.028);
              float dSpiral = fract(spiralPhase) - 0.5;
              float aaSpiral = clamp(fwSpiral * 1.65, 0.055, 0.28);
              float spiralLine = smoothstep(-aaSpiral, 0.0, dSpiral) * (1.0 - smoothstep(0.0, aaSpiral * 1.45, dSpiral));
              float w = spiralLine * envelope * eyeMask;
              turmoilLineAccum += w * 1.05;
              vec3 cycloneColor = uThemeMode > 0.5 && uThemeMode < 1.5
                ? vec3(0.76, 0.34, 0.05)
                : vec3(0.98, 0.68, 0.28);
              turmoilTintAccum += cycloneColor * w * 1.05;
            } else {
              // STORM SURGE / MARINE GALE: amplified, smoother faster-approaching coastal wave trains
              float surgePhase = (shoalDist + organicWarp * 1.25) * 36.0 + uTime * 0.72 + phaseOff;
              float fwSurge = max(fwidth(surgePhase), 0.024);
              float dSurge = fract(surgePhase) - 0.5;
              float aaSurgeLead = clamp(fwSurge * 1.55, 0.048, 0.24);
              float aaSurgeTrail = clamp(fwSurge * 2.25, 0.105, 0.34);
              float surgeLine = smoothstep(-aaSurgeLead, 0.0, dSurge) * (1.0 - smoothstep(0.0, aaSurgeTrail, dSurge));
              float w = surgeLine * envelope * mix(0.65, 1.15, shoalEnv);
              turmoilLineAccum += w * 0.95;
              vec3 surgeColor = uThemeMode > 0.5 && uThemeMode < 1.5
                ? vec3(0.05, 0.38, 0.58)
                : vec3(0.42, 0.80, 0.98);
              turmoilTintAccum += surgeColor * w * 0.95;
            }
          }

          // Subtle cartographic contour ink colors tailored per theme (faint, refined, never loud)
          vec3 calmLineColor = uThemeMode > 1.5
            ? vec3(0.68, 0.88, 0.98)
            : (uThemeMode > 0.5 ? vec3(0.09, 0.38, 0.56) : vec3(0.38, 0.78, 0.96));
          float calmOpacity = uThemeMode > 1.5 ? 0.26 : (uThemeMode > 0.5 ? 0.23 : 0.27);

          float finalCalmStrength = calmLine * (1.0 - turmoilCalmSuppress) * calmOpacity * shoreTermination;
          diffuseColor.rgb = mix(diffuseColor.rgb, calmLineColor, clamp(finalCalmStrength, 0.0, 0.42));

          if (turmoilLineAccum > 0.005) {
            vec3 avgTurmoilColor = turmoilTintAccum / max(turmoilLineAccum, 0.001);
            float turmoilOpacity = uThemeMode > 1.5 ? 0.46 : (uThemeMode > 0.5 ? 0.44 : 0.50);
            float finalTurmoilStrength = clamp(turmoilLineAccum * turmoilOpacity * shoreTermination, 0.0, 0.62);
            diffuseColor.rgb = mix(diffuseColor.rgb, avgTurmoilColor, finalTurmoilStrength);
          }
        }

        // 2. Sculpted Topographical Hillshade Relief on Continents
        if (uTopoReady > 0.5 && isOcean < 0.72) {
          float landFactor = 1.0 - isOcean;
          vec2 texel = vec2(1.0 / 1024.0, 1.0 / 512.0);
          float hC = texture2D(uTopoMap, vEarthUv).r;
          float hR = texture2D(uTopoMap, vEarthUv + vec2(texel.x, 0.0)).r;
          float hU = texture2D(uTopoMap, vEarthUv + vec2(0.0, texel.y)).r;
          float slope = (hR - hC) * 4.0 + (hU - hC) * 3.0;
          float hillshade = clamp(1.0 + slope * 0.52, 0.74, 1.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * hillshade, landFactor * 0.68);
          if (uThemeMode > 1.5) {
            float ridge = smoothstep(0.52, 0.92, hC) * landFactor;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + vec3(0.04, 0.04, 0.03), ridge * 0.32);
          }
        }
        `
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        float rOceanMask = uCoastSdfReady > 0.5
          ? smoothstep(0.38, 0.72, texture2D(uCoastSdfMap, vEarthUv).g)
          : (uWaterReady > 0.5 ? smoothstep(0.32, 0.68, texture2D(uWaterMap, vEarthUv).r) : 1.0);
        // Continuous lustrous glossy ocean finish with satin-lacquered landmasses matching the intro sphere
        roughnessFactor = mix(0.54, 0.24, rOceanMask);
        `
      );
    };

    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeBody.add(earthMesh);

    // 2. Dynamic Procedural Cloud Deck Shell
    const cloudGeo = new THREE.SphereGeometry(1.016, 32, 24);
    const cloudMat = new THREE.MeshLambertMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudMesh.visible = false;
    globeBody.add(cloudMesh);

    // 3. Dual-Layer Fresnel Rayleigh Atmospheric Halo (Outer BackSide Halo + Inner FrontSide Limb Scatter)
    const atmoGeo = new THREE.SphereGeometry(1.074, 36, 26);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#38BDF8') },
        uIntensity: { value: 0.50 },
        uPower: { value: 2.55 },
      },
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    globeRoot.add(atmoMesh);

    const innerLimbGeo = new THREE.SphereGeometry(1.007, 40, 28);
    const innerLimbMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#22D3EE') },
        uSunColor: { value: new THREE.Color('#BAE6FD') },
        uIntensity: { value: 0.28 },
        uPower: { value: 3.6 },
      },
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: INNER_LIMB_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
    });
    const innerLimbMesh = new THREE.Mesh(innerLimbGeo, innerLimbMat);
    innerLimbMesh.renderOrder = 3;
    globeRoot.add(innerLimbMesh);

    // 4. 3D Extruded Country Pop-Out Relief + Luminous Pulsing Border Glow (Replaces Center Pulsing Dot)
    const selectedCountryGroup = new THREE.Group();
    selectedCountryGroup.visible = false;
    globeBody.add(selectedCountryGroup);

    const extrudedDisposables: Array<{ dispose: () => void }> = [];
    const extrudedBorderLineMats: THREE.LineBasicMaterial[] = [];
    const extrudedHaloMats: THREE.MeshBasicMaterial[] = [];
    let extrudedCapMat: THREE.MeshStandardMaterial | null = null;
    let extrudedWallMat: THREE.MeshStandardMaterial | null = null;
    let extrudeAnimProgress = 0;

    const clearExtrudedCountry3D = () => {
      while (selectedCountryGroup.children.length > 0) {
        selectedCountryGroup.remove(selectedCountryGroup.children[0]);
      }
      extrudedBorderLineMats.length = 0;
      extrudedHaloMats.length = 0;
      extrudedCapMat = null;
      extrudedWallMat = null;
      extrudedDisposables.forEach((d) => d.dispose());
      extrudedDisposables.length = 0;
      selectedCountryGroup.visible = false;
    };

    const rebuildExtrudedCountry3D = (
      feature: Feature<Geometry, WorldFeatureProperties> | null,
      fillHex: string | null
    ) => {
      clearExtrudedCountry3D();
      if (!feature) return;

      const geomData = buildExtrudedCountryGeometryData(feature, {
        baseRadius: 1.0015,
        topRadius: 1.068,
        borderRadiusOffset: 0.0032,
        maxEdgeChord: isSoftwareGl ? 0.14 : 0.088,
      });
      if (!geomData) return;

      const baseColor = new THREE.Color(fillHex || '#0891B2');
      // Keep the authentic choropleth hue vibrant on the elevated 3D top face
      const capColor = baseColor.clone().lerp(new THREE.Color('#FFFFFF'), 0.10);
      const wallColor = baseColor.clone().lerp(new THREE.Color('#0284C7'), 0.52);

      // 4A. Curved Extruded Top Cap Surface
      const capGeo = new THREE.BufferGeometry();
      capGeo.setAttribute('position', new THREE.BufferAttribute(geomData.capPositions, 3));
      capGeo.setAttribute('normal', new THREE.BufferAttribute(geomData.capNormals, 3));
      capGeo.setIndex(new THREE.BufferAttribute(geomData.capIndices, 1));

      const capMat = new THREE.MeshStandardMaterial({
        color: capColor,
        emissive: baseColor,
        emissiveIntensity: 0.44,
        roughness: 0.30,
        metalness: 0.10,
        side: THREE.DoubleSide,
      });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.renderOrder = 14;
      selectedCountryGroup.add(capMesh);
      extrudedCapMat = capMat;
      extrudedDisposables.push(capGeo, capMat);

      // 4B. Vertical 3D Cliff Side Walls connecting Earth crust to elevated country top
      const wallGeo = new THREE.BufferGeometry();
      wallGeo.setAttribute('position', new THREE.BufferAttribute(geomData.wallPositions, 3));
      wallGeo.setAttribute('normal', new THREE.BufferAttribute(geomData.wallNormals, 3));
      wallGeo.setIndex(new THREE.BufferAttribute(geomData.wallIndices, 1));

      const wallMat = new THREE.MeshStandardMaterial({
        color: wallColor,
        emissive: new THREE.Color('#22D3EE'),
        emissiveIntensity: 0.62,
        roughness: 0.24,
        metalness: 0.28,
        side: THREE.DoubleSide,
      });
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.renderOrder = 13;
      selectedCountryGroup.add(wallMesh);
      extrudedWallMat = wallMat;
      extrudedDisposables.push(wallGeo, wallMat);

      // 4C. Luminous Pulsing Glowing Border Ribbon + Crisp Inner Perimeter Rim
      const borderMat = new THREE.LineBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      });
      extrudedBorderLineMats.push(borderMat);
      extrudedDisposables.push(borderMat);

      const haloOuterMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      extrudedHaloMats.push(haloOuterMat);
      extrudedDisposables.push(haloOuterMat);

      const glowSkirtMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      extrudedHaloMats.push(glowSkirtMat);
      extrudedDisposables.push(glowSkirtMat);

      for (const ringArr of geomData.borderRings) {
        const ringGeo = new THREE.BufferGeometry();
        ringGeo.setAttribute('position', new THREE.BufferAttribute(ringArr, 3));
        const borderLine = new THREE.Line(ringGeo, borderMat);
        borderLine.renderOrder = 16;
        selectedCountryGroup.add(borderLine);
        extrudedDisposables.push(ringGeo);

        // Build vertical glowing luminous ribbon skirt right along the lifted rim
        const vertCount = ringArr.length / 3;
        if (vertCount >= 4) {
          const ribbonPos = new Float32Array(vertCount * 2 * 3);
          const ribbonIdx: number[] = [];
          const innerScale = 0.992;
          const outerScale = 1.011;
          for (let i = 0; i < vertCount; i++) {
            const x = ringArr[i * 3];
            const y = ringArr[i * 3 + 1];
            const z = ringArr[i * 3 + 2];
            ribbonPos[i * 6] = x * innerScale;
            ribbonPos[i * 6 + 1] = y * innerScale;
            ribbonPos[i * 6 + 2] = z * innerScale;
            ribbonPos[i * 6 + 3] = x * outerScale;
            ribbonPos[i * 6 + 4] = y * outerScale;
            ribbonPos[i * 6 + 5] = z * outerScale;
            if (i < vertCount - 1) {
              const a = i * 2;
              const b = a + 1;
              const c = a + 2;
              const d = a + 3;
              ribbonIdx.push(a, b, c, b, d, c);
            }
          }
          const ribbonGeo = new THREE.BufferGeometry();
          ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3));
          ribbonGeo.setIndex(ribbonIdx);
          const ribbonMesh = new THREE.Mesh(ribbonGeo, haloOuterMat);
          ribbonMesh.renderOrder = 15;
          selectedCountryGroup.add(ribbonMesh);
          extrudedDisposables.push(ribbonGeo);

          // Base ground aura ring hugging Earth's surface around the extruded country
          const basePos = new Float32Array(vertCount * 2 * 3);
          const baseScaleA = 1.003 / 1.0608;
          const baseScaleB = 1.024 / 1.0608;
          for (let i = 0; i < vertCount; i++) {
            const x = ringArr[i * 3];
            const y = ringArr[i * 3 + 1];
            const z = ringArr[i * 3 + 2];
            basePos[i * 6] = x * baseScaleA;
            basePos[i * 6 + 1] = y * baseScaleA;
            basePos[i * 6 + 2] = z * baseScaleA;
            basePos[i * 6 + 3] = x * baseScaleB;
            basePos[i * 6 + 4] = y * baseScaleB;
            basePos[i * 6 + 5] = z * baseScaleB;
          }
          const baseGeo = new THREE.BufferGeometry();
          baseGeo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
          baseGeo.setIndex(ribbonIdx);
          const baseMesh = new THREE.Mesh(baseGeo, glowSkirtMat);
          baseMesh.renderOrder = 12;
          selectedCountryGroup.add(baseMesh);
          extrudedDisposables.push(baseGeo);
        }
      }

      extrudeAnimProgress = prefersReducedMotion || isSoftwareGl ? 1 : 0.02;
      selectedCountryGroup.scale.setScalar(0.95 + extrudeAnimProgress * 0.05);
      selectedCountryGroup.visible = true;
    };

    syncSelectedCountryRef.current = rebuildExtrudedCountry3D;
    if (stateRef.current.selectedFeature) {
      rebuildExtrudedCountry3D(
        stateRef.current.selectedFeature,
        stateRef.current.selectedFillColor ?? null
      );
    }

    // 5. Live 3D Weather Disruptions & Cyclone Tracks Group
    const weatherGroup3D = new THREE.Group();
    globeBody.add(weatherGroup3D);
    const weatherPulseRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phaseOffset: number }> = [];
    const weatherDisposables: Array<{ dispose: () => void }> = [];

    const clearWeather3D = () => {
      while (weatherGroup3D.children.length > 0) {
        weatherGroup3D.remove(weatherGroup3D.children[0]);
      }
      weatherPulseRings.length = 0;
      weatherDisposables.forEach((d) => d.dispose());
      weatherDisposables.length = 0;
    };

    const rebuildWeather3D = (events: WeatherDisruptionEvent[]) => {
      clearWeather3D();
      if (!events || events.length === 0) return;

      const sharedDotGeo = new THREE.SphereGeometry(0.011, 10, 8);
      const sharedRingGeo = new THREE.RingGeometry(0.018, 0.027, 24);
      weatherDisposables.push(sharedDotGeo, sharedRingGeo);

      events.slice(0, 42).forEach((ev, idx) => {
        const meta = WEATHER_CATEGORY_META[ev.category];
        const colorHex = new THREE.Color(
          ev.severity === 'red' ? '#F43F5E' : ev.severity === 'orange' ? '#F59E0B' : meta.colorHex
        );
        const [lon, lat] = ev.coordinates;
        const p = geoToSphereCartesian(lon, lat, 1.022);
        const anchor = new THREE.Group();
        _beaconPos.set(p.x, p.y, p.z);
        _beaconDir.copy(_beaconPos).normalize();
        _beaconQuat.setFromUnitVectors(_beaconUp, _beaconDir);
        anchor.position.copy(_beaconPos);
        anchor.quaternion.copy(_beaconQuat);

        const dotMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const dot = new THREE.Mesh(sharedDotGeo, dotMat);
        anchor.add(dot);
        weatherDisposables.push(dotMat);

        const ringMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(sharedRingGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        anchor.add(ring);
        weatherDisposables.push(ringMat);
        weatherPulseRings.push({ mesh: ring, mat: ringMat, phaseOffset: (idx * 0.17) % 1 });

        weatherGroup3D.add(anchor);

        // Cyclone / severe storm track ribbon on globe
        if (ev.track && ev.track.length >= 2) {
          const pts = ev.track.map(([tlon, tlat]) => {
            const tp = geoToSphereCartesian(tlon, tlat, 1.021);
            return new THREE.Vector3(tp.x, tp.y, tp.z);
          });
          const trackGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const trackMat = new THREE.LineBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
          });
          weatherGroup3D.add(new THREE.Line(trackGeo, trackMat));
          weatherDisposables.push(trackGeo, trackMat);
        }
      });
    };

    syncDisruptionsRef.current = rebuildWeather3D;
    rebuildWeather3D(stateRef.current.weatherDisruptions);

    const syncTurmoil = (events: OceanTurmoilEvent[]) => {
      earthUniforms.uTurmoilCount.value = packTurmoilUniforms(
        events,
        earthUniforms.uTurmoilPosType.value,
        earthUniforms.uTurmoilParams.value
      );
    };
    syncTurmoilRef.current = syncTurmoil;

    let coastSdfTimerId = 0;
    let coastSdfIdleId = 0;
    const cancelPendingCoastSdf = () => {
      if (coastSdfTimerId) {
        window.clearTimeout(coastSdfTimerId);
        coastSdfTimerId = 0;
      }
      if (coastSdfIdleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(coastSdfIdleId);
        coastSdfIdleId = 0;
      }
    };

    const rebuildCoastSdf = (
      features: FeatureCollection<Geometry, WorldFeatureProperties> | null
    ) => {
      cancelPendingCoastSdf();
      if (!features?.features?.length) return;
      const runBuild = () => {
        coastSdfTimerId = 0;
        coastSdfIdleId = 0;
        if (disposed) return;
        const sdfW = isSoftwareGl ? 512 : 1024;
        const sdfH = isSoftwareGl ? 256 : 512;
        const nextTex = createCoastalSdfTexture(features, sdfW, sdfH);
        if (!nextTex) return;
        if (disposed) {
          nextTex.dispose();
          return;
        }
        if (coastSdfTex) {
          coastSdfTex.dispose();
        }
        coastSdfTex = nextTex;
        earthUniforms.uCoastSdfMap.value = coastSdfTex;
        earthUniforms.uCoastSdfSize.value.set(sdfW, sdfH);
        earthUniforms.uCoastSdfReady.value = 1;
        requestRender();
      };
      // Defer the synchronous Chamfer EDT off the initial mount / intro handoff frame to avoid main-thread hitches
      if (typeof window.requestIdleCallback === 'function') {
        coastSdfIdleId = window.requestIdleCallback(runBuild, { timeout: 240 });
      } else {
        coastSdfTimerId = window.setTimeout(runBuild, 64);
      }
    };
    syncCoastSdfRef.current = rebuildCoastSdf;
    rebuildCoastSdf(stateRef.current.worldFeatures);

    // 6. Toggleable 3D Geodesic Particle/Atom Overlays (4 Modalities)
    interface ParticleTrack3D {
      vectors: THREE.Vector3[];
      speed: number;
      startIndex: number;
      count: number;
    }

    const buildFlowLayer = (
      corridors: typeof GLOBAL_SHIPPING_LANES,
      radius: number,
      lineHex: number,
      particleHex: number,
      particlesPerCorridor: number,
      baseSpeed: number,
      arcElevation = 0,
      options?: {
        aviationStyle?: boolean;
        cometSegments?: number;
      }
    ) => {
      const aviationStyle = Boolean(options?.aviationStyle);
      const cometSegments = Math.max(1, options?.cometSegments ?? 1);
      const group = new THREE.Group();
      group.visible = false;
      const lineGeos: THREE.BufferGeometry[] = [];
      const lineVertexCounts: number[] = [];
      let baseLineOpacity = aviationStyle ? 0.34 : 0.5;
      let basePtsOpacity = aviationStyle ? 0.94 : 0.95;
      let baseHubOpacity = 0.78;
      let lastRevealApplied = -1;

      const lineMat = new THREE.LineBasicMaterial({
        color: lineHex,
        transparent: true,
        opacity: baseLineOpacity,
        depthWrite: false,
      });

      const tracks: ParticleTrack3D[] = [];
      let totalParticles = 0;
      const hubPositions: number[] = [];

      for (let cIdx = 0; cIdx < corridors.length; cIdx++) {
        const c = corridors[cIdx];
        const dense = interpolateGreatCircleWaypoints(c.waypoints, aviationStyle ? 18 : 8);
        const totalPts = Math.max(1, dense.length - 1);

        // Scale aviation arc altitude organically by great-circle distance so long-haul routes arch cleanly
        let effectiveArcElev = arcElevation;
        if (aviationStyle && c.waypoints.length >= 2) {
          const pA = geoToSphereCartesian(c.waypoints[0][0], c.waypoints[0][1], 1);
          const pB = geoToSphereCartesian(
            c.waypoints[c.waypoints.length - 1][0],
            c.waypoints[c.waypoints.length - 1][1],
            1
          );
          const chord = Math.hypot(pA.x - pB.x, pA.y - pB.y, pA.z - pB.z);
          effectiveArcElev = 0.022 + Math.min(0.082, chord * 0.044);

          // Collect crisp airport hub endpoint positions right above the sphere surface
          const hubA = geoToSphereCartesian(c.waypoints[0][0], c.waypoints[0][1], radius + 0.004);
          const hubB = geoToSphereCartesian(
            c.waypoints[c.waypoints.length - 1][0],
            c.waypoints[c.waypoints.length - 1][1],
            radius + 0.004
          );
          hubPositions.push(hubA.x, hubA.y, hubA.z, hubB.x, hubB.y, hubB.z);
        }

        const vectors = dense.map(([lon, lat], idx) => {
          const frac = idx / totalPts;
          const elev = effectiveArcElev > 0 ? Math.sin(frac * Math.PI) * effectiveArcElev : 0;
          const pt = geoToSphereCartesian(lon, lat, radius + elev);
          return new THREE.Vector3(pt.x, pt.y, pt.z);
        });
        if (vectors.length < 2) continue;

        const lg = new THREE.BufferGeometry().setFromPoints(vectors);
        lineGeos.push(lg);
        lineVertexCounts.push(vectors.length);
        group.add(new THREE.Line(lg, lineMat));

        const speedVariance = aviationStyle ? 0.88 + ((cIdx * 7) % 5) * 0.065 : 1;
        tracks.push({
          vectors,
          speed: baseSpeed * speedVariance,
          startIndex: totalParticles,
          count: particlesPerCorridor,
        });
        totalParticles += particlesPerCorridor * cometSegments;
      }

      const positions = new Float32Array(totalParticles * 3);
      const ptsGeo = new THREE.BufferGeometry();
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const ptsMat = new THREE.PointsMaterial({
        size: aviationStyle ? (isSoftwareGl ? 6.8 : 8.2) : isSoftwareGl ? 7.5 : 8.5,
        map: starSprite,
        color: particleHex,
        transparent: true,
        opacity: basePtsOpacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pointsMesh = new THREE.Points(ptsGeo, ptsMat);
      group.add(pointsMesh);

      let hubGeo: THREE.BufferGeometry | null = null;
      let hubMat: THREE.PointsMaterial | null = null;
      if (hubPositions.length > 0) {
        hubGeo = new THREE.BufferGeometry();
        hubGeo.setAttribute('position', new THREE.Float32BufferAttribute(hubPositions, 3));
        hubMat = new THREE.PointsMaterial({
          size: isSoftwareGl ? 5.5 : 6.8,
          map: starSprite,
          color: 0xbae6fd,
          transparent: true,
          opacity: baseHubOpacity,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        group.add(new THREE.Points(hubGeo, hubMat));
      }

      globeBody.add(group);

      const setReveal = (reveal: number) => {
        const r = Math.max(0, Math.min(1, reveal));
        if (Math.abs(r - lastRevealApplied) < 0.001) return;
        lastRevealApplied = r;

        // Progressive hub -> arc draw-in -> flight comet launch once continents settle
        const lineEase = r * r * (3 - 2 * r);
        const cometEase = Math.max(0, Math.min(1, (r - 0.28) / 0.72));
        const cometSmooth = cometEase * cometEase * (3 - 2 * cometEase);
        const hubEase = Math.min(1, r * 1.45);

        lineMat.opacity = baseLineOpacity * lineEase;
        ptsMat.opacity = basePtsOpacity * cometSmooth;
        if (hubMat) {
          hubMat.opacity = baseHubOpacity * hubEase;
        }

        const nLines = lineGeos.length;
        for (let i = 0; i < nLines; i++) {
          const totalVerts = lineVertexCounts[i];
          if (r >= 0.998) {
            lineGeos[i].setDrawRange(0, totalVerts);
          } else if (r <= 0.002) {
            lineGeos[i].setDrawRange(0, 0);
          } else {
            const stagger = nLines > 1 ? (i / (nLines - 1)) * 0.24 : 0;
            const localT = Math.max(0, Math.min(1, (r - stagger) / (1 - stagger)));
            const easedT = localT * localT * (3 - 2 * localT);
            const drawCount = localT <= 0.01 ? 0 : Math.max(2, Math.round(totalVerts * easedT));
            lineGeos[i].setDrawRange(0, drawCount);
          }
        }
      };

      const updateParticles = (elapsedSec: number) => {
        const attr = ptsGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let tIdx = 0; tIdx < tracks.length; tIdx++) {
          const track = tracks[tIdx];
          const n = track.vectors.length - 1;
          const phaseOffset = ((tIdx * 0.193) % 1 + 1) % 1;
          for (let i = 0; i < track.count; i++) {
            const headT = (i / track.count + phaseOffset + elapsedSec * track.speed) % 1;
            for (let s = 0; s < cometSegments; s++) {
              const t = Math.max(0, headT - s * 0.016);
              const scaled = t * n;
              const segIdx = Math.min(n - 1, Math.floor(scaled));
              const frac = scaled - segIdx;
              const a = track.vectors[segIdx];
              const b = track.vectors[segIdx + 1];
              const idx = track.startIndex + i * cometSegments + s;
              attr.setXYZ(
                idx,
                a.x + (b.x - a.x) * frac,
                a.y + (b.y - a.y) * frac,
                a.z + (b.z - a.z) * frac
              );
            }
          }
        }
        attr.needsUpdate = true;
      };

      updateParticles(1.8);

      const syncTheme = (theme: VisualTheme) => {
        if (!aviationStyle) return;
        if (theme === 'light') {
          lineMat.color.setHex(0x0284c7);
          baseLineOpacity = 0.36;
          ptsMat.color.setHex(0x0369a1);
          ptsMat.blending = THREE.NormalBlending;
          basePtsOpacity = 0.88;
          if (hubMat) {
            hubMat.color.setHex(0x0284c7);
            hubMat.blending = THREE.NormalBlending;
            baseHubOpacity = 0.72;
          }
        } else if (theme === 'photoreal') {
          lineMat.color.setHex(0x7dd3fc);
          baseLineOpacity = 0.34;
          ptsMat.color.setHex(0xe0f2fe);
          ptsMat.blending = THREE.AdditiveBlending;
          basePtsOpacity = 0.96;
          if (hubMat) {
            hubMat.color.setHex(0xbae6fd);
            hubMat.blending = THREE.AdditiveBlending;
            baseHubOpacity = 0.82;
          }
        } else {
          lineMat.color.setHex(0x38bdf8);
          baseLineOpacity = 0.32;
          ptsMat.color.setHex(0xbae6fd);
          ptsMat.blending = THREE.AdditiveBlending;
          basePtsOpacity = 0.94;
          if (hubMat) {
            hubMat.color.setHex(0x7dd3fc);
            hubMat.blending = THREE.AdditiveBlending;
            baseHubOpacity = 0.78;
          }
        }
        const prevReveal = lastRevealApplied < 0 ? 1 : lastRevealApplied;
        lastRevealApplied = -1;
        setReveal(prevReveal);
      };

      const dispose = () => {
        lineGeos.forEach((g) => g.dispose());
        lineMat.dispose();
        ptsGeo.dispose();
        ptsMat.dispose();
        hubGeo?.dispose();
        hubMat?.dispose();
      };

      return { group, updateParticles, setReveal, syncTheme, dispose };
    };

    const shippingLayer3D = buildFlowLayer(
      GLOBAL_SHIPPING_LANES,
      1.024,
      0xf59e0b,
      0xfbbf24,
      isSoftwareGl ? 10 : 20,
      0.055
    );

    const airLayer3D = buildFlowLayer(
      GLOBAL_AIR_ROUTES,
      1.018,
      0x38bdf8,
      0xbae6fd,
      isSoftwareGl ? 2 : 3,
      0.135,
      0.052,
      { aviationStyle: true, cometSegments: isSoftwareGl ? 2 : 4 }
    );

    const railLayer3D = buildFlowLayer(
      GLOBAL_RAIL_CORRIDORS,
      1.021,
      0x10b981,
      0x34d399,
      isSoftwareGl ? 10 : 18,
      0.072
    );

    const cablesLayer3D = buildFlowLayer(
      GLOBAL_INTERNET_CABLES,
      1.019,
      0x22d3ee,
      0x67e8f9,
      isSoftwareGl ? 12 : 24,
      0.12
    );

    // Sync theme appearance & atmosphere/clouds visibility cleanly
    const applyTheme = (theme: VisualTheme, showClouds: boolean) => {
      atmoMesh.visible = showClouds;
      innerLimbMesh.visible = showClouds;
      airLayer3D.syncTheme(theme);
      if (theme === 'photoreal') {
        earthMat.map = blueMarbleTex ?? darkTex;
        earthMat.bumpScale = 0.030;
        earthMat.clearcoat = 0.82;
        earthMat.clearcoatRoughness = 0.18;
        earthMat.envMapIntensity = 0.54;
        earthMat.needsUpdate = true;
        scene.environmentIntensity = 0.52;
        earthUniforms.uThemeMode.value = 2;
        earthUniforms.uTopoScale.value = 0.022;
        cloudMesh.visible = showClouds;
        cloudMat.opacity = 0.26;
        atmoMat.uniforms.uColor.value.set('#38BDF8');
        atmoMat.uniforms.uIntensity.value = 0.68;
        atmoMat.uniforms.uPower.value = 2.35;
        atmoMat.blending = THREE.AdditiveBlending;
        innerLimbMat.uniforms.uColor.value.set('#38BDF8');
        innerLimbMat.uniforms.uSunColor.value.set('#E0F2FE');
        innerLimbMat.uniforms.uIntensity.value = 0.34;
        innerLimbMat.uniforms.uPower.value = 3.4;
        innerLimbMat.blending = THREE.AdditiveBlending;
        sunKey.intensity = 1.52;
        hemiFill.intensity = 0.94;
        stars.visible = showClouds;
        starMat.opacity = 0.66;
        setStatus(blueMarbleLoaded ? 'ready' : 'loading');
      } else if (theme === 'light') {
        earthMat.map = lightTex;
        earthMat.bumpScale = 0.016;
        earthMat.clearcoat = 0.82;
        earthMat.clearcoatRoughness = 0.19;
        earthMat.envMapIntensity = 0.68;
        earthMat.needsUpdate = true;
        scene.environmentIntensity = 0.64;
        earthUniforms.uThemeMode.value = 1;
        earthUniforms.uTopoScale.value = 0.014;
        cloudMesh.visible = false;
        atmoMat.uniforms.uColor.value.set('#0284C7');
        atmoMat.uniforms.uIntensity.value = 0.28;
        atmoMat.uniforms.uPower.value = 2.85;
        atmoMat.blending = THREE.NormalBlending;
        innerLimbMat.uniforms.uColor.value.set('#0284C7');
        innerLimbMat.uniforms.uSunColor.value.set('#7DD3FC');
        innerLimbMat.uniforms.uIntensity.value = 0.16;
        innerLimbMat.uniforms.uPower.value = 4.0;
        innerLimbMat.blending = THREE.NormalBlending;
        sunKey.intensity = 1.24;
        hemiFill.intensity = 1.20;
        stars.visible = false;
        setStatus('ready');
      } else {
        earthMat.map = darkTex;
        earthMat.bumpScale = 0.020;
        earthMat.clearcoat = 0.84;
        earthMat.clearcoatRoughness = 0.18;
        earthMat.envMapIntensity = 0.62;
        earthMat.needsUpdate = true;
        scene.environmentIntensity = 0.58;
        earthUniforms.uThemeMode.value = 0;
        earthUniforms.uTopoScale.value = 0.016;
        cloudMesh.visible = showClouds;
        cloudMat.opacity = 0.09;
        atmoMat.uniforms.uColor.value.set('#38BDF8');
        atmoMat.uniforms.uIntensity.value = 0.52;
        atmoMat.uniforms.uPower.value = 2.55;
        atmoMat.blending = THREE.AdditiveBlending;
        innerLimbMat.uniforms.uColor.value.set('#22D3EE');
        innerLimbMat.uniforms.uSunColor.value.set('#BAE6FD');
        innerLimbMat.uniforms.uIntensity.value = 0.28;
        innerLimbMat.uniforms.uPower.value = 3.6;
        innerLimbMat.blending = THREE.AdditiveBlending;
        sunKey.intensity = 1.36;
        hemiFill.intensity = 0.90;
        stars.visible = showClouds;
        starMat.opacity = 0.48;
        setStatus('ready');
      }
    };

    const applyResize = (w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      const cx = w * 0.5;
      const cy = h * 0.5 * 1.01;
      camera.left = -cx;
      camera.right = w - cx;
      camera.top = cy;
      camera.bottom = -(h - cy);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    syncThemeRef.current = applyTheme;
    syncResizeRef.current = applyResize;

    applyResize(initW, initH);
    applyTheme(stateRef.current.visualTheme, stateRef.current.showAtmosphereClouds);

    // Load NASA Blue Marble, SRTM Topology Bump/Relief, and Water Mask asynchronously
    let disposed = false;
    const texLoader = new THREE.TextureLoader();
    texLoader.setCrossOrigin('anonymous');

    texLoader.load(
      BLUE_MARBLE_URL,
      (loaded) => {
        if (disposed) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = maxAniso;
        blueMarbleTex = loaded;
        blueMarbleLoaded = true;
        if (stateRef.current.visualTheme === 'photoreal') {
          earthMat.map = blueMarbleTex;
          earthMat.needsUpdate = true;
          requestRender();
          setStatus('ready');
        }
      },
      undefined,
      () => {
        if (!disposed) {
          blueMarbleLoaded = true;
          setStatus('ready');
        }
      }
    );

    texLoader.load(
      EARTH_TOPOLOGY_URL,
      (loaded) => {
        if (disposed) {
          loaded.dispose();
          return;
        }
        loaded.anisotropy = maxAniso;
        topoTex = loaded;
        if (!isSoftwareGl) {
          earthMat.bumpMap = topoTex;
          earthMat.needsUpdate = true;
        }
        earthUniforms.uTopoMap.value = topoTex;
        earthUniforms.uTopoReady.value = 1;
        requestRender();
      },
      undefined,
      () => {
        // Non-fatal: fallback flat relief stays active
      }
    );

    texLoader.load(
      EARTH_WATER_URL,
      (loaded) => {
        if (disposed) {
          loaded.dispose();
          return;
        }
        loaded.anisotropy = maxAniso;
        waterTex = loaded;
        earthUniforms.uWaterMap.value = waterTex;
        earthUniforms.uWaterReady.value = 1;
        requestRender();
      },
      undefined,
      () => {
        // Non-fatal: exact 50m GeoJSON coast SDF remains primary mask
      }
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced rendering + software-WebGL fence pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTick = performance.now();
    // Smooth post-assembly reveal progress for aviation & trade flow networks (0 while continents assemble -> 1 once settled)
    let flowRevealProgress = stateRef.current.suppressFlows ? 0 : 1;

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // Fallback timeout
      }
      frameId = window.setTimeout(cb, 30);
    }

    function renderOnce() {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;
      const elapsedSec = now / 1000;

      const s = stateRef.current;
      const radius = Math.min(s.width, s.height) * 0.4 * s.zoom3d;
      globeRoot.scale.setScalar(Math.max(1, radius));
      globeRoot.position.set(
        s.centerOffset?.x ?? 0,
        -(s.centerOffset?.y ?? 0),
        0
      );

      const euler = d3RotationToGlobeEuler(s.rotation3d);
      globeBody.rotation.set(euler.x, euler.y, euler.z);

      // Update live shoreward topographical wave & turmoil uniforms (hardware GPU only to keep software WebGL stall-free)
      earthUniforms.uWavesEnabled.value = !isSoftwareGl && s.showOceanWaves ? 1 : 0;
      if (!prefersReducedMotion) {
        earthUniforms.uTime.value = elapsedSec;
      }

      // Subtle cloud drift and gentle orbital starfield parallax
      if (cloudMesh.visible && !prefersReducedMotion) {
        cloudMesh.rotation.y += dt * 0.014;
      }
      if (stars.visible) {
        stars.rotation.y = euler.y * 0.08;
        stars.rotation.x = euler.x * 0.06;
      }

      // Animate 3D extruded country pop-out relief & pulsing luminous border glow
      if (selectedCountryGroup.visible) {
        if (!prefersReducedMotion && !isSoftwareGl) {
          extrudeAnimProgress = THREE.MathUtils.damp(extrudeAnimProgress, 1, 7.2, dt);
          const breathe = Math.sin(elapsedSec * 2.55) * 0.5 + 0.5;
          const liftScale = 0.946 + extrudeAnimProgress * 0.054 + breathe * 0.0055 * extrudeAnimProgress;
          selectedCountryGroup.scale.setScalar(liftScale);

          if (extrudedCapMat) {
            extrudedCapMat.emissiveIntensity = 0.22 + breathe * 0.16;
          }
          if (extrudedWallMat) {
            extrudedWallMat.emissiveIntensity = 0.30 + breathe * 0.26;
          }
          for (let i = 0; i < extrudedBorderLineMats.length; i++) {
            extrudedBorderLineMats[i].opacity = 0.78 + breathe * 0.22;
          }
          for (let i = 0; i < extrudedHaloMats.length; i++) {
            extrudedHaloMats[i].opacity = i === 0 ? 0.36 + breathe * 0.44 : 0.2 + breathe * 0.26;
          }
        } else {
          selectedCountryGroup.scale.setScalar(1.0);
        }
      }

      // Subtle living breath on the atmospheric Fresnel rim glow
      if (atmoMesh.visible && !prefersReducedMotion) {
        const baseIntensity =
          s.visualTheme === 'photoreal' ? 0.65 : s.visualTheme === 'light' ? 0.25 : 0.46;
        atmoMat.uniforms.uIntensity.value = baseIntensity + Math.sin(elapsedSec * 1.3) * 0.055;
      }

      // Animate 3D weather disruption storm radar rings
      weatherGroup3D.visible = s.showWeatherDisruptions && s.weatherDisruptions.length > 0;
      if (weatherGroup3D.visible && !prefersReducedMotion) {
        for (const item of weatherPulseRings) {
          const p = (elapsedSec * 0.65 + item.phaseOffset) % 1;
          item.mesh.scale.setScalar(0.85 + p * 1.85);
          item.mat.opacity = (1 - p) * 0.78;
        }
      }

      // Toggle & animate 3D geodesic 4-modality flows — strictly hidden while continents are assembling,
      // then gracefully drawn across the settled continents from hub to hub!
      if (s.suppressFlows) {
        flowRevealProgress = 0;
      } else if (flowRevealProgress < 1) {
        flowRevealProgress =
          prefersReducedMotion || isSoftwareGl
            ? 1
            : Math.min(1, flowRevealProgress + dt * 0.92);
      }
      const flowsVisible = !s.suppressFlows && flowRevealProgress > 0.004;

      shippingLayer3D.group.visible = flowsVisible && s.particleLayers.shippingLanes;
      if (shippingLayer3D.group.visible) {
        shippingLayer3D.setReveal(flowRevealProgress);
        shippingLayer3D.updateParticles(elapsedSec);
      }
      airLayer3D.group.visible = flowsVisible && s.particleLayers.airRoutes;
      if (airLayer3D.group.visible) {
        airLayer3D.setReveal(flowRevealProgress);
        airLayer3D.updateParticles(elapsedSec);
      }
      railLayer3D.group.visible = flowsVisible && s.particleLayers.railCorridors;
      if (railLayer3D.group.visible) {
        railLayer3D.setReveal(flowRevealProgress);
        railLayer3D.updateParticles(elapsedSec);
      }
      cablesLayer3D.group.visible = flowsVisible && s.particleLayers.internetCables;
      if (cablesLayer3D.group.visible) {
        cablesLayer3D.setReveal(flowRevealProgress);
        cablesLayer3D.updateParticles(elapsedSec);
      }

      renderer.render(scene, camera);
      if (!reportedFirstFrame) {
        reportedFirstFrame = true;
        onReadyRef.current?.();
      }
    }

    let reportedFirstFrame = false;
    let lastDrawMs = 0;
    function requestRender() {
      if (disposed || !stateRef.current.active) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame((now) => {
        if (disposed || !stateRef.current.active) {
          renderBusy = false;
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          renderBusy = false;
          return;
        }
        if (
          thermal.minFrameIntervalMs > 0 &&
          lastDrawMs > 0 &&
          now - lastDrawMs < thermal.minFrameIntervalMs
        ) {
          renderBusy = false;
          requestRender();
          return;
        }
        lastDrawMs = now;
        renderDirty = false;
        renderOnce();
        const done = () => {
          renderBusy = false;
          if (disposed || !stateRef.current.active) return;
          const hidden = typeof document !== 'undefined' && document.hidden;
          const ambientOcean =
            thermal.tier !== 'eco' && !coarseDevice && stateRef.current.showOceanWaves;
          const activeFlowsAnimating =
            !stateRef.current.suppressFlows &&
            (stateRef.current.particleLayers.shippingLanes ||
              stateRef.current.particleLayers.airRoutes ||
              stateRef.current.particleLayers.railCorridors ||
              stateRef.current.particleLayers.internetCables);
          const shouldContinue =
            !isSoftwareGl &&
            !prefersReducedMotion &&
            !hidden &&
            !stateRef.current.paused &&
            (ambientOcean ||
              stateRef.current.showWeatherDisruptions ||
              Boolean(stateRef.current.selectedFeature) ||
              (stateRef.current.visualTheme === 'photoreal' && stateRef.current.showAtmosphereClouds) ||
              stateRef.current.globeAutoSpin ||
              activeFlowsAnimating ||
              (!stateRef.current.suppressFlows && flowRevealProgress < 0.999));
          if (renderDirty || shouldContinue) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    if (captureRefHolder.current) {
      captureRefHolder.current.current = () => {
        if (disposed) return null;
        renderOnce();
        return renderer.domElement;
      };
    }
    requestRender();

    const onVisibility = () => {
      if (!document.hidden) requestRender();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // WebGL context loss & recovery safety
    let contextLossFallbackTimer = 0;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      window.cancelAnimationFrame(frameId);
      frameId = 0;
      renderBusy = false;
      window.clearTimeout(contextLossFallbackTimer);
      contextLossFallbackTimer = window.setTimeout(() => {
        if (!disposed) {
          setStatus('error');
          onFallbackRef.current?.();
        }
      }, 2500);
    };
    const onContextRestored = () => {
      window.clearTimeout(contextLossFallbackTimer);
      renderBusy = false;
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    return () => {
      disposed = true;
      cancelPendingCoastSdf();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(contextLossFallbackTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      clearWeather3D();
      clearExtrudedCountry3D();
      earthGeo.dispose();
      earthMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      innerLimbGeo.dispose();
      innerLimbMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      starSprite.dispose();
      darkTex.dispose();
      lightTex.dispose();
      cloudTex.dispose();
      fallbackWaterMask.dispose();
      fallbackCoastSdf.dispose();
      fallbackTopoMap.dispose();
      coastSdfTex?.dispose();
      blueMarbleTex?.dispose();
      topoTex?.dispose();
      waterTex?.dispose();
      shippingLayer3D.dispose();
      airLayer3D.dispose();
      railLayer3D.dispose();
      cablesLayer3D.dispose();
      envRT?.dispose();
      renderer.dispose();
      requestRenderRef.current = null;
      syncThemeRef.current = null;
      syncResizeRef.current = null;
      syncDisruptionsRef.current = null;
      syncTurmoilRef.current = null;
      syncCoastSdfRef.current = null;
      syncSelectedCountryRef.current = null;
      if (captureRefHolder.current) {
        captureRefHolder.current.current = null;
      }
      didMountRef.current = false;
    };
  }, []);

  // Sync theme & atmosphere/clouds updates without recreating renderer
  useEffect(() => {
    if (!didMountRef.current) return;
    syncThemeRef.current?.(visualTheme, showAtmosphereClouds);
    requestRenderRef.current?.();
  }, [visualTheme, showAtmosphereClouds]);

  // Sync resize updates without recreating renderer
  useEffect(() => {
    if (!didMountRef.current) return;
    syncResizeRef.current?.(width, height);
    requestRenderRef.current?.();
  }, [width, height]);

  // Sync 50m GeoJSON world coastlines into shoreline distance field DataTexture
  useEffect(() => {
    if (!didMountRef.current) return;
    syncCoastSdfRef.current?.(worldFeatures);
    requestRenderRef.current?.();
  }, [worldFeatures]);

  // Sync 24-48h real-world ocean turmoil events into shader uniforms
  useEffect(() => {
    if (!didMountRef.current) return;
    syncTurmoilRef.current?.(oceanTurmoil);
    requestRenderRef.current?.();
  }, [oceanTurmoil]);

  // Sync live weather disruptions into 3D markers & storm tracks
  useEffect(() => {
    if (!didMountRef.current) return;
    syncDisruptionsRef.current?.(weatherDisruptions);
    requestRenderRef.current?.();
  }, [weatherDisruptions]);

  // Sync selected country 3D extruded relief & glowing perimeter border
  useEffect(() => {
    if (!didMountRef.current) return;
    syncSelectedCountryRef.current?.(selectedFeature, selectedFillColor);
    requestRenderRef.current?.();
  }, [selectedFeature, selectedFillColor]);

  // Sync camera / rotation / zoom / selection / layers / active resume
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (active) {
      requestRenderRef.current?.();
    }
  }, [
    active,
    paused,
    suppressFlows,
    rotation3d,
    zoom3d,
    centerOffset.x,
    centerOffset.y,
    selectedCoords,
    selectedFeature,
    selectedFillColor,
    globeAutoSpin,
    showOceanWaves,
    showAtmosphereClouds,
    showWeatherDisruptions,
    particleLayers.shippingLanes,
    particleLayers.airRoutes,
    particleLayers.railCorridors,
    particleLayers.internetCables,
  ]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      data-testid="photoreal-earth-layer"
      data-status={status}
      data-active={active ? 'on' : 'off'}
      data-selected-extruded={selectedFeature ? 'on' : 'off'}
      data-waves={showOceanWaves ? 'on' : 'off'}
      data-turmoil-count={oceanTurmoil.length}
      data-disruptions={showWeatherDisruptions ? 'on' : 'off'}
      data-clouds={showAtmosphereClouds ? 'on' : 'off'}
      data-shipping={particleLayers.shippingLanes ? 'on' : 'off'}
      data-air={particleLayers.airRoutes ? 'on' : 'off'}
      data-rail={particleLayers.railCorridors ? 'on' : 'off'}
      data-cables={particleLayers.internetCables ? 'on' : 'off'}
      style={{
        opacity: active ? revealOpacity : 0,
        visibility: active ? 'visible' : 'hidden',
      }}
      className="pointer-events-none absolute inset-0 z-[2] overflow-hidden"
    />
  );
}

