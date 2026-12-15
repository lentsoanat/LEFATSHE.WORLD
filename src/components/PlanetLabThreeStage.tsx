/**
 * Unified interactive Three.js WebGL2 3D simulator stage for Planet Lab.
 *
 * Uses ONE shared WebGL2 context across all 7 Planet Lab modes (switching scene sub-groups
 * cleanly with zero context churn) to stay well within browser WebGL context caps alongside
 * the main LEFATSHE 3D globe. Features:
 * - Natural Earth TopoJSON + Simplex-noise FBM PBR Earth maps
 * - Custom Rayleigh/Mie day-night + polar aurora + bump-relief Earth shader
 * - Animated GLSL solar photosphere & orbiting 3D Moon in Heliocentric Orbit
 * - Streaming geomagnetic dipole particles & seismic shadow wave in Inside Earth
 * - Sculpted 3D tectonic magma conduits, volcanic arcs, mountain uplifts & shockwaves
 * - Clickable 3D atmospheric landmarks (Jet, Balloon, Meteors, ISS, Satellite) & rainfall
 * - Great-Circle flight arc with ground-track shadow & contrail jet
 * - Unified bottom observatory dock with camera angles, playback, speed & PNG snapshot
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Camera,
  Compass,
  Download,
  Gauge,
  Globe2,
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

export interface StageTelemetryItem {
  label: string;
  value: string;
}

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
  onSelectOrbitMonth?: (monthIndex: number) => void;
  // Tectonics
  selectedTectonic: TectonicBoundaryId;
  // Atmosphere & Water Cycle
  simAltitudeKm: number;
  onSelectAltitudeKm?: (km: number) => void;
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
  // Playback & Studio layout controls
  isPlaying: boolean;
  onTogglePlaying: () => void;
  simSpeed?: number;
  onChangeSimSpeed?: (speed: number) => void;
  isStageExpanded?: boolean;
  onToggleStageExpanded?: () => void;
  cameraResetSignal?: number;
  // Optional live telemetry overlay ribbon for desktop observatory view
  telemetryOverlay?: readonly StageTelemetryItem[];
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

function createCosmicBackdropDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(52, 32, 24);
  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        // Subtle galactic plane band tilted at 34 degrees
        float band = exp(-pow((d.y * 0.82 + d.x * 0.45 - d.z * 0.25) * 3.8, 2.0));
        float cloud = 0.5 + 0.5 * sin(d.x * 7.0 + d.z * 5.0) * cos(d.y * 6.0 - d.x * 4.0);
        vec3 baseSpace = mix(vec3(0.015, 0.032, 0.072), vec3(0.032, 0.065, 0.135), d.y * 0.5 + 0.5);
        vec3 nebula = mix(vec3(0.04, 0.12, 0.24), vec3(0.08, 0.16, 0.32), cloud) * band * 0.48;
        gl_FragColor = vec4(baseSpace + nebula, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function createAtmosphereHaloMaterial(
  colorHex: string,
  intensity: number = 0.72,
  power: number = 3.8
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
        // BackSide normal faces outward while V points toward camera:
        // dot(-N, V) is 0.0 right at the outer silhouette and rises softly inward,
        // creating a realistic orbital Rayleigh glow with zero hard circular edge!
        float limb = clamp(dot(normalize(-vNormalWorld), normalize(vViewDir)), 0.0, 1.0);
        float glow = pow(limb, uPower) * uIntensity;
        gl_FragColor = vec4(uColor, glow);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
}

function createSolarPhotosphereMaterial(sunMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunMap: { value: sunMap },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uSunMap;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec2 uvA = vUv + vec2(uTime * 0.018, sin(vUv.y * 8.0 + uTime * 0.6) * 0.008);
        vec2 uvB = vUv * 1.6 - vec2(uTime * 0.012, uTime * 0.009);
        vec3 granA = texture2D(uSunMap, uvA).rgb;
        vec3 granB = texture2D(uSunMap, uvB).rgb;
        vec3 plasma = mix(granA, granB, 0.35);

        float ndotv = max(0.0, dot(normalize(vNormalWorld), normalize(vViewDir)));
        // Photospheric limb darkening + hot chromospheric rim flare
        float limb = pow(ndotv, 0.45);
        float flare = pow(1.0 - ndotv, 2.8);
        vec3 coreCol = mix(vec3(0.95, 0.32, 0.04), vec3(1.0, 0.96, 0.78), limb * plasma.g);
        vec3 col = coreCol * 1.15 + vec3(1.0, 0.68, 0.16) * flare * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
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
      uBumpMap: { value: textures.earthBumpMap },
      uSunDir: { value: new THREE.Vector3(0.2, 0.25, 0.94).normalize() },
      uBiosphereBoost: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = normalize(position);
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
      uniform sampler2D uBumpMap;
      uniform vec3 uSunDir;
      uniform float uBiosphereBoost;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Subtle topographic relief gradient from SRTM elevation map
        float hC = texture2D(uBumpMap, vUv).r;
        float hX = texture2D(uBumpMap, vUv + vec2(0.0014, 0.0)).r;
        float hY = texture2D(uBumpMap, vUv + vec2(0.0, 0.0028)).r;
        float reliefShade = clamp(1.0 + ((hC - hX) * L.x + (hC - hY) * L.y) * 1.15, 0.86, 1.16);

        float ndotl = dot(N, L);
        float dayFactor = smoothstep(-0.14, 0.22, ndotl);
        float diffuse = max(0.0, ndotl) * reliefShade;

        vec3 dayCol = texture2D(uDayMap, vUv).rgb;
        // Optional living-biosphere lushness lift for Protect Earth mode
        dayCol.g += uBiosphereBoost * 0.09 * dayCol.g;
        dayCol.b += uBiosphereBoost * 0.03 * dayCol.b;

        vec3 nightLights = texture2D(uNightMap, vUv).rgb;
        float rough = texture2D(uRoughnessMap, vUv).r;
        float isOcean = 1.0 - smoothstep(0.28, 0.62, rough);

        // Crisp specular ocean sun-glint on day hemisphere
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 64.0) * isOcean * 0.72 * dayFactor;
        float broadSpec = pow(max(0.0, dot(N, H)), 16.0) * isOcean * 0.14 * dayFactor;

        // Multi-band Rayleigh + Mie twilight terminator glow
        float twilightCore = exp(-pow((ndotl + 0.015) * 8.5, 2.0));
        float twilightOuter = exp(-pow((ndotl + 0.055) * 5.2, 2.0));
        vec3 twilightCol = vec3(1.0, 0.46, 0.14) * twilightCore * 0.30 + vec3(0.42, 0.20, 0.64) * twilightOuter * 0.10;

        // Subtle polar aurora oval shimmer on night side near magnetic poles
        float absLat = abs(vLocalPos.y);
        float auroraRing = exp(-pow((absLat - 0.93) * 24.0, 2.0));
        float auroraWave = 0.55 + 0.45 * sin(atan(vLocalPos.z, vLocalPos.x) * 6.0 + uTime * 1.3);
        vec3 auroraCol = vec3(0.14, 0.94, 0.56) * auroraRing * auroraWave * (1.0 - dayFactor) * 0.38;

        // Ambient earthshine on dark side so continents remain gently readable
        vec3 darkSide = dayCol * vec3(0.05, 0.08, 0.145) + nightLights * 1.55 + auroraCol;
        vec3 litSide = dayCol * (0.24 + 1.06 * diffuse) + vec3(0.9, 0.96, 1.0) * (spec + broadSpec);

        // Atmospheric Rayleigh horizon rim
        float rim = pow(1.0 - max(0.0, dot(N, V)), 3.6);
        vec3 rimCol = mix(vec3(0.16, 0.50, 0.96), vec3(0.32, 0.78, 1.0), dayFactor) * rim * (0.18 + 0.48 * dayFactor);

        vec3 finalCol = mix(darkSide, litSide, dayFactor) + twilightCol + rimCol;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

function createStarfield(glowSprite: THREE.Texture, count: number = 520): THREE.Points {
  const safeCount = Math.max(140, Math.round(count));
  const positions = new Float32Array(safeCount * 3);
  const colors = new Float32Array(safeCount * 3);
  const palette = [
    new THREE.Color('#e2f0ff'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#fde68a'),
    new THREE.Color('#bae6fd'),
    new THREE.Color('#c7d2fe'),
  ];

  for (let i = 0; i < safeCount; i++) {
    const u = (i + 0.5) / safeCount;
    const phi = Math.acos(1 - 2 * u);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 19 + ((i * 73) % 18);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = palette[i % palette.length];
    const brightness = 0.65 + ((i * 37) % 35) / 100;
    colors[i * 3] = c.r * brightness;
    colors[i * 3 + 1] = c.g * brightness;
    colors[i * 3 + 2] = c.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.26,
    map: glowSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  return new THREE.Points(geo, mat);
}

/** Builds a miniature composite 3D jet aircraft (fuselage, swept wings, winglets, tail fin, engine glow). */
function createMiniaturePlaneMesh(accentHex: string = '#38bdf8'): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.26,
    metalness: 0.48,
    emissive: '#38bdf8',
    emissiveIntensity: 0.24,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.28,
    metalness: 0.4,
    emissive: accentHex,
    emissiveIntensity: 0.5,
  });

  const fuselage = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.15, 6, 10),
    bodyMat
  );
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.008, 0.05), accentMat);
  wing.position.set(0, 0, 0.01);
  group.add(wing);

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.006, 0.03), bodyMat);
  tailWing.position.set(0, 0.006, -0.075);
  group.add(tailWing);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.052, 0.038), accentMat);
  fin.position.set(0, 0.028, -0.075);
  group.add(fin);

  return group;
}

/** Builds a miniature composite International Space Station (truss, hab modules, cupola, 8 solar arrays). */
function createMiniatureISSMesh(): THREE.Group {
  const iss = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.3,
    metalness: 0.82,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.22,
    metalness: 0.65,
    emissive: '#f59e0b',
    emissiveIntensity: 0.4,
  });

  const truss = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.028, 0.028), metalMat);
  iss.add(truss);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 12), metalMat);
  core.rotation.x = Math.PI / 2;
  iss.add(core);

  const crossLab = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10), metalMat);
  crossLab.rotation.z = Math.PI / 2;
  crossLab.position.z = 0.06;
  iss.add(crossLab);

  [-0.33, -0.21, 0.21, 0.33].forEach((x) => {
    const panelTop = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.006, 0.24), solarMat);
    panelTop.position.set(x, 0, 0.14);
    iss.add(panelTop);
    const panelBot = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.006, 0.24), solarMat);
    panelBot.position.set(x, 0, -0.14);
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
        { id: 'default', label: 'Cutaway', pos: [4.35, 2.35, 4.45], target: [0, 0, 0] },
        { id: 'core', label: 'Core Zoom', pos: [2.55, 1.15, 2.65], target: [0.1, 0.05, 0.1] },
        { id: 'polar', label: 'Polar', pos: [0.35, 5.75, 1.5], target: [0, 0, 0] },
      ];
    case 'day-climate':
      if (dayClimateView === 'orbit') {
        return [
          { id: 'default', label: 'Oblique', pos: [0.35, 5.4, 9.2], target: [0, -0.1, 0] },
          { id: 'top', label: 'Top Orbit', pos: [0, 10.2, 1.8], target: [0, 0, 0] },
          { id: 'ecliptic', label: 'Side Tilt', pos: [0, 1.65, 9.6], target: [0, 0, 0] },
        ];
      }
      return [
        { id: 'default', label: 'Front', pos: [2.05, 1.15, 5.75], target: [0, 0, 0] },
        { id: 'polar', label: 'Arctic', pos: [0.4, 4.9, 2.45], target: [0, 0, 0] },
        { id: 'side', label: 'Terminator', pos: [5.55, 0.75, 1.6], target: [0, 0, 0] },
      ];
    case 'tectonics':
      return [
        { id: 'default', label: 'Diorama', pos: [0.65, 2.95, 6.45], target: [0, 0.05, 0] },
        { id: 'section', label: 'Cross-Cut', pos: [0, 0.65, 5.95], target: [0, -0.06, 0] },
        { id: 'aerial', label: 'Aerial', pos: [0.2, 6.2, 2.35], target: [0, 0, 0] },
      ];
    case 'atmosphere':
      return [
        { id: 'default', label: 'Column', pos: [0.35, 0.45, 7.1], target: [0, -0.05, 0] },
        { id: 'surface', label: 'Water Cycle', pos: [0.45, -1.2, 4.15], target: [0, -1.4, 0] },
        { id: 'orbit', label: 'Space Edge', pos: [0.55, 1.95, 4.35], target: [0, 1.35, 0] },
      ];
    case 'oceans':
      return [
        { id: 'default', label: 'Globe', pos: [0, 0.6, 5.95], target: [0, 0, 0] },
        { id: 'close', label: 'Close', pos: [0, 0.4, 4.25], target: [0, 0, 0] },
        { id: 'polar', label: 'Polar', pos: [0, 5.3, 1.85], target: [0, 0, 0] },
      ];
    case 'distance-time':
      return [
        { id: 'default', label: 'Route', pos: [0.35, 1.1, 6.15], target: [0, 0, 0] },
        { id: 'high', label: 'Wide Arc', pos: [0.45, 2.5, 6.45], target: [0, 0, 0] },
      ];
    case 'protect':
      return [
        { id: 'default', label: 'Biosphere', pos: [0.45, 0.95, 6.05], target: [0, 0, 0] },
        { id: 'rings', label: 'Wide Orbit', pos: [0.95, 2.55, 6.95], target: [0, 0, 0] },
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
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.2,
    transparent: true,
    opacity: 0.95,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.58, 12), mat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = -0.14;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.28, 14), mat);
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
  onSelectOrbitMonth,
  selectedTectonic,
  simAltitudeKm,
  onSelectAltitudeKm,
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
  telemetryOverlay,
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
  const [snapshotFlash, setSnapshotFlash] = useState(false);
  const effectiveSpeed = controlledSimSpeed ?? internalSpeed;

  const setCamAngleRef = useRef<
    ((pos: [number, number, number], target: [number, number, number]) => void) | null
  >(null);
  const resetCamRef = useRef<(() => void) | null>(null);
  const wakeStageRef = useRef<(() => void) | null>(null);
  const exportSnapshotRef = useRef<(() => void) | null>(null);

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
    onSelectOrbitMonth,
    onSelectAltitudeKm,
    onAnimateHour,
    onAnimateMonth,
  });

  useEffect(() => {
    setActiveAngleId('default');
    if (calloutRef.current) {
      calloutRef.current.style.opacity = '0';
      calloutRef.current.style.visibility = 'hidden';
    }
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
      onSelectOrbitMonth,
      onSelectAltitudeKm,
      onAnimateHour,
      onAnimateMonth,
    };
  }, [
    onSelectLayer,
    onSelectDestination,
    onSelectOrbitMonth,
    onSelectAltitudeKm,
    onAnimateHour,
    onAnimateMonth,
  ]);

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
    renderer.toneMappingExposure = 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor('#050b18', 1);

    const width = Math.max(280, container.clientWidth);
    const height = Math.max(220, container.clientHeight);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050b18');
    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      envRT = createSmoothStudioEnvTexture(renderer, false);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.78;
    } catch {
      envRT = null;
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    const computeResponsivePos = (
      basePos: THREE.Vector3,
      target: THREE.Vector3,
      aspectRatio: number
    ): THREE.Vector3 => {
      // Pull camera back gently on narrow/portrait mobile viewports so Earth never clips HUD
      const scale = aspectRatio < 1.05 ? Math.min(1.42, 1.08 / Math.max(0.68, aspectRatio)) : 1;
      return basePos.clone().sub(target).multiplyScalar(scale).add(target);
    };
    const initialPreset = getCameraPresetForMode(
      stateRef.current.activeTab,
      stateRef.current.dayClimateView
    );
    camera.position.copy(
      computeResponsivePos(initialPreset.pos, initialPreset.target, width / height)
    );

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.068;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 16.0;
    controls.target.copy(initialPreset.target);
    controls.update();

    // Shared 3-point warm/cool scientific observatory studio lighting
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.35);
    keyLight.position.set(5, 4, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.05);
    rimLight.position.set(-5, -2, -5);
    scene.add(rimLight);

    // Adaptive procedural PBR textures + progressive Natural Earth TopoJSON coastline upgrade
    const textures = createPlanetLabTextures(renderer, {
      textureScale: thermal.textureScale,
      maxAnisotropy: thermal.maxAnisotropy,
    });
    const abortCtrl = new AbortController();

    const sphereSegW = scaleSegments(64, thermal.geometryScale, 32);
    const sphereSegH = scaleSegments(48, thermal.geometryScale, 24);
    const cloudSegW = scaleSegments(52, thermal.geometryScale, 26);
    const cloudSegH = scaleSegments(38, thermal.geometryScale, 20);

    // Cosmic nebula dome + twinkling starfield
    const cosmicDome = createCosmicBackdropDome();
    scene.add(cosmicDome);

    const starfield = createStarfield(
      textures.glowSprite,
      Math.round(520 * thermal.particleScale)
    );
    scene.add(starfield);

    // =========================================================================
    // SCENE 1: INSIDE EARTH (3D Cutaway + Exploded View + Geodynamo + Seismic)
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

      const capSegs = scaleSegments(48, thermal.geometryScale, 24);
      const capGeo =
        innerR > 0.01
          ? new THREE.RingGeometry(innerR, outerR, capSegs, 1, -Math.PI / 2, Math.PI)
          : new THREE.CircleGeometry(outerR, capSegs, -Math.PI / 2, Math.PI);

      const cap1 = new THREE.Mesh(capGeo, capMat);
      cap1.position.z = 0.002;
      registerLayerMesh(cap1, layerId, capMat);
      grp.add(cap1);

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
      bumpScale: 0.032,
      roughness: 0.85,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    // Realistic rocky basalt/granite lithosphere cross-section (not neon cyan)
    const crustCapMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.82,
      metalness: 0.12,
      emissive: '#334155',
      emissiveIntensity: 0.18,
      side: THREE.DoubleSide,
    });
    addCutawayShell('crust', 1.85, 1.74, crustOuterMat, crustCapMat);

    const insideClouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.885, 48, 36, Math.PI, Math.PI * 1.5, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        map: textures.earthCloudsMap,
        transparent: true,
        opacity: 0.45,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    insideLayerGroups.crust.add(insideClouds);

    const insideHalo = new THREE.Mesh(
      new THREE.SphereGeometry(2.04, 48, 36),
      createAtmosphereHaloMaterial('#38bdf8', 0.85, 4.2)
    );
    insideLayerGroups.crust.add(insideHalo);

    // Mantle (1.74 -> 1.06) with smooth crimson-amber silicate convection rock
    const mantleOuterMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      color: '#c2410c',
      roughness: 0.68,
      metalness: 0.08,
      emissive: '#b91c1c',
      emissiveMap: textures.magmaMap,
      emissiveIntensity: 0.85,
      side: THREE.DoubleSide,
    });
    const mantleCapMat = new THREE.MeshStandardMaterial({
      color: '#c2410c',
      roughness: 0.54,
      metalness: 0.08,
      emissive: '#ea580c',
      emissiveIntensity: 0.72,
      side: THREE.DoubleSide,
    });
    addCutawayShell('mantle', 1.74, 1.06, mantleOuterMat, mantleCapMat);

    // Outer Core (1.06 -> 0.52) molten liquid iron-nickel alloy
    const outerCoreMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      color: '#fbbf24',
      roughness: 0.32,
      metalness: 0.55,
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      side: THREE.DoubleSide,
    });
    const outerCoreCapMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.5,
      emissive: '#d97706',
      emissiveIntensity: 0.85,
      side: THREE.DoubleSide,
    });
    addCutawayShell('outer-core', 1.06, 0.52, outerCoreMat, outerCoreCapMat);

    const dipoleGroup = new THREE.Group();
    const dipoleCurves: THREE.CatmullRomCurve3[] = [];
    const dipoleMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const az = (i / 6) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 40; s++) {
        const theta = 0.24 + (s / 40) * (Math.PI - 0.48);
        const rDipole = 2.92 * Math.sin(theta) * Math.sin(theta);
        pts.push(
          new THREE.Vector3(
            rDipole * Math.sin(theta) * Math.cos(az),
            rDipole * Math.cos(theta),
            rDipole * Math.sin(theta) * Math.sin(az)
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      dipoleCurves.push(curve);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.011, 6, false), dipoleMat);
      dipoleGroup.add(tube);
    }

    // Animated geomagnetic flux particles gliding along the 6 dipole field lines
    const fluxParticleCount = Math.max(18, Math.round(36 * thermal.particleScale));
    const fluxParticles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.032, 8, 8),
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      fluxParticleCount
    );
    fluxParticles.frustumCulled = false;
    dipoleGroup.add(fluxParticles);
    insidePivot.add(dipoleGroup);

    // Inner Core (solid incandescent crystalline sphere R=0.52)
    const innerCoreMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      roughness: 0.18,
      metalness: 0.78,
      emissive: '#fde047',
      emissiveIntensity: 1.75,
    });
    const innerCoreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.52, 40, 32), innerCoreMat);
    registerLayerMesh(innerCoreMesh, 'inner-core', innerCoreMat);
    insideLayerGroups['inner-core'].add(innerCoreMesh);

    const innerCoreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#fef08a',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    innerCoreGlow.scale.set(1.9, 1.9, 1);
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
        opacity: 0.44,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    planetTiltGroup.add(planetCloudsMesh);

    const planetHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.96, cloudSegW, cloudSegH),
      createAtmosphereHaloMaterial('#38bdf8', 0.85, 4.2)
    );
    planetTiltGroup.add(planetHalo);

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
    planetTiltGroup.add(createLatitudeRing(1.77, 0, '#fbbf24', 0.65));
    planetTiltGroup.add(createLatitudeRing(1.77, 23.44, '#fb923c', 0.34));
    planetTiltGroup.add(createLatitudeRing(1.77, -23.44, '#fb923c', 0.34));
    planetTiltGroup.add(createLatitudeRing(1.77, 66.56, '#93c5fd', 0.36));
    planetTiltGroup.add(createLatitudeRing(1.77, -66.56, '#93c5fd', 0.36));

    // Active Latitude Explorer Ring + Beacon
    const activeLatRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.78, 0.02, 12, 96),
      new THREE.MeshBasicMaterial({ color: '#f43f5e' })
    );
    activeLatRing.rotation.x = Math.PI / 2;
    planetTiltGroup.add(activeLatRing);

    const latBeaconGroup = new THREE.Group();
    const latBeaconCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fff1f2' })
    );
    const latBeaconGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#fb7185',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    latBeaconGlow.scale.set(0.48, 0.48, 1);
    latBeaconGroup.add(latBeaconCore, latBeaconGlow);
    planetTiltGroup.add(latBeaconGroup);

    // Visual solar indicator orb in Planet View
    const planetSunOrb = new THREE.Group();
    const planetSunMat = createSolarPhotosphereMaterial(textures.sunMap);
    const planetSunCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 28, 24),
      planetSunMat
    );
    const planetSunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#f59e0b',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    planetSunHalo.scale.set(1.05, 1.05, 1);
    planetSunOrb.add(planetSunCore, planetSunHalo);
    planetViewGroup.add(planetSunOrb);

    // 2B: Heliocentric Orbital Seasons View
    const orbitViewGroup = new THREE.Group();
    dayClimateGroup.add(orbitViewGroup);

    // Animated GLSL Photosphere Sun at origin
    const sunPhotosphereMat = createSolarPhotosphereMaterial(textures.sunMap);
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 48, 36),
      sunPhotosphereMat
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
    sunCoronaInner.scale.set(2.35, 2.35, 1);
    orbitViewGroup.add(sunCoronaInner);

    const sunCoronaOuter = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#ea580c',
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunCoronaOuter.scale.set(3.9, 3.9, 1);
    orbitViewGroup.add(sunCoronaOuter);

    const orbitSunLight = new THREE.PointLight('#fffbeb', 18, 28, 1.3);
    orbitViewGroup.add(orbitSunLight);

    // Subtle ecliptic plane reference grid ring
    const eclipticRing = new THREE.Mesh(
      new THREE.RingGeometry(3.45, 3.92, 96),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    eclipticRing.rotation.x = -Math.PI / 2;
    orbitViewGroup.add(eclipticRing);

    // Elliptical orbital path tube
    const orbitPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const m = (i / 96) * 12;
      const pos = computeOrbitEarthPosition(m, 3.85, 3.45);
      orbitPts.push(new THREE.Vector3(pos.x, pos.y, pos.z));
    }
    const orbitTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(orbitPts, true), 128, 0.016, 8, true),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.48 })
    );
    orbitViewGroup.add(orbitTube);

    // 4 Clickable Solstice & Equinox Orbital Nodes
    const orbitClickables: THREE.Object3D[] = [];
    const ORBIT_NODE_SPECS = [
      { month: 2, label: 'March Equinox', color: '#34d399' },
      { month: 5, label: 'June Solstice', color: '#fbbf24' },
      { month: 8, label: 'September Equinox', color: '#fb923c' },
      { month: 11, label: 'December Solstice', color: '#60a5fa' },
    ] as const;

    ORBIT_NODE_SPECS.forEach(({ month, label, color }) => {
      const p = computeOrbitEarthPosition(month, 3.85, 3.45);
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 18, 18),
        new THREE.MeshBasicMaterial({ color })
      );
      node.position.set(p.x, 0, p.z);
      node.userData.orbitMonth = month;
      node.userData.orbitLabel = label;
      orbitClickables.push(node);

      const haloRing = new THREE.Mesh(
        new THREE.RingGeometry(0.13, 0.165, 24),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      haloRing.rotation.x = -Math.PI / 2;
      haloRing.position.set(p.x, 0.01, p.z);
      haloRing.userData.orbitMonth = month;
      haloRing.userData.orbitLabel = label;
      orbitClickables.push(haloRing);

      orbitViewGroup.add(node, haloRing);
    });

    // Subtle sunlight ray line from Sun to orbiting Earth
    const sunRayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(3.85, 0, 0),
    ]);
    const sunRayLine = new THREE.Line(
      sunRayGeo,
      new THREE.LineBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.36,
      })
    );
    orbitViewGroup.add(sunRayLine);

    // Orbiting Tilted Earth + Orbiting 3D Moon
    const orbitEarthAnchor = new THREE.Group();
    const orbitEarthTilt = new THREE.Group();
    orbitEarthTilt.rotation.z = -AXIAL_TILT_RAD;
    orbitEarthAnchor.add(orbitEarthTilt);

    const orbitEarthMat = createDayNightEarthMaterial(textures);
    const orbitEarthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 48, 36),
      orbitEarthMat
    );
    orbitEarthTilt.add(orbitEarthMesh);

    const orbitEarthHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.61, 32, 24),
      createAtmosphereHaloMaterial('#38bdf8', 0.85, 4.2)
    );
    orbitEarthTilt.add(orbitEarthHalo);

    const orbitAxisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 1.56, 10),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    orbitEarthTilt.add(orbitAxisRod);

    const orbitNorthArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.044, 0.12, 12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    orbitNorthArrow.position.y = 0.8;
    orbitEarthTilt.add(orbitNorthArrow);

    orbitEarthTilt.add(createLatitudeRing(0.555, 0, '#fbbf24', 0.78));

    // Orbiting 3D Moon around Earth
    const moonOrbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.94, 0.006, 6, 64),
      new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.28 })
    );
    moonOrbitRing.rotation.x = Math.PI / 2 - 0.1;
    orbitEarthAnchor.add(moonOrbitRing);

    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 22, 18),
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.92,
        metalness: 0.04,
      })
    );
    orbitEarthAnchor.add(moonMesh);

    orbitViewGroup.add(orbitEarthAnchor);

    // =========================================================================
    // SCENE 3: PLATE TECTONICS (3D Dynamic Geological Diorama)
    // =========================================================================
    const tectonicsGroup = new THREE.Group();
    scene.add(tectonicsGroup);

    const asthenosphereMat = new THREE.MeshStandardMaterial({
      map: textures.magmaMap,
      emissive: '#ea580c',
      emissiveMap: textures.magmaMap,
      emissiveIntensity: 1.12,
      roughness: 0.48,
      metalness: 0.1,
    });
    const asthenosphere = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.78, 2.74),
      asthenosphereMat
    );
    asthenosphere.position.y = -1.0;
    tectonicsGroup.add(asthenosphere);

    const magmaLight = new THREE.PointLight('#fb923c', 6.0, 10, 1.5);
    magmaLight.position.set(0, -0.35, 1.3);
    tectonicsGroup.add(magmaLight);

    const plateRockMat = new THREE.MeshStandardMaterial({
      map: textures.strataMap,
      roughness: 0.84,
      metalness: 0.06,
    });
    const basaltMat = new THREE.MeshStandardMaterial({
      color: '#2c384a',
      roughness: 0.76,
      metalness: 0.14,
    });
    const landSurfaceMat = new THREE.MeshStandardMaterial({
      color: '#4a7c4d',
      roughness: 0.88,
      metalness: 0.04,
    });
    const oceanWaterMat = new THREE.MeshPhysicalMaterial({
      color: '#0284c7',
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.76,
    });

    // Left Tectonic Plate assembly
    const leftPlateGroup = new THREE.Group();
    const leftSlab = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.62, 2.55), plateRockMat);
    const leftTop = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.11, 2.56), landSurfaceMat);
    leftTop.position.y = 0.34;
    const leftWater = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.19, 2.5), oceanWaterMat);
    leftWater.position.y = 0.43;
    leftPlateGroup.add(leftSlab, leftTop, leftWater);
    tectonicsGroup.add(leftPlateGroup);

    // Right Tectonic Plate assembly
    const rightPlateGroup = new THREE.Group();
    const rightSlab = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.68, 2.55), plateRockMat);
    const rightTop = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.11, 2.56), landSurfaceMat);
    rightTop.position.y = 0.38;
    const rightWater = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.17, 2.5), oceanWaterMat);
    rightWater.position.y = 0.45;
    rightPlateGroup.add(rightSlab, rightTop, rightWater);
    tectonicsGroup.add(rightPlateGroup);

    // Diving Subduction Oceanic Slab + Glowing Magma Conduit Pipes feeding the Volcanoes
    const divingSlab = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.35, 2.46), basaltMat);
    divingSlab.position.set(0.15, -0.45, 0);
    divingSlab.rotation.z = -0.58;
    tectonicsGroup.add(divingSlab);

    const conduitMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.78,
    });
    const volcanoArcGroup = new THREE.Group();
    const volcanoRockMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.9,
      metalness: 0.05,
    });
    const lavaVentMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    [
      { x: 0.95, z: -0.72, h: 0.76, r: 0.48 },
      { x: 1.15, z: 0.08, h: 0.98, r: 0.58 },
      { x: 0.88, z: 0.78, h: 0.68, r: 0.44 },
    ].forEach((v) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(v.r, v.h, 14, 1, false),
        volcanoRockMat
      );
      cone.position.set(v.x, 0.42 + v.h * 0.45, v.z);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.09, 12), lavaVentMat);
      vent.position.set(v.x, 0.42 + v.h * 0.92, v.z);
      // Glowing magma conduit pipe connecting subducting slab melting zone to crater
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.09, v.h + 1.05, 10),
        conduitMat
      );
      pipe.position.set(v.x, -0.05 + v.h * 0.42, v.z);
      volcanoArcGroup.add(cone, vent, pipe);
    });
    tectonicsGroup.add(volcanoArcGroup);

    // Central Divergent Magma Ridge Fissure
    const riftRidge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.56, 0.78, 16),
      new THREE.MeshStandardMaterial({
        map: textures.magmaMap,
        emissive: '#f97316',
        emissiveIntensity: 1.65,
        roughness: 0.42,
      })
    );
    riftRidge.scale.set(0.7, 1, 2.35);
    riftRidge.position.set(0, -0.22, 0);
    tectonicsGroup.add(riftRidge);

    // Continental Collision Himalayan Mountain Range (6 jagged snow-capped peaks)
    const collisionRangeGroup = new THREE.Group();
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.58,
      metalness: 0.06,
    });
    [
      { x: -0.25, z: -0.78, h: 0.96, r: 0.58 },
      { x: 0.12, z: -0.26, h: 1.44, r: 0.74 },
      { x: -0.08, z: 0.34, h: 1.24, r: 0.68 },
      { x: 0.28, z: 0.78, h: 0.92, r: 0.56 },
      { x: -0.44, z: -0.05, h: 0.88, r: 0.54 },
      { x: 0.42, z: -0.58, h: 0.78, r: 0.48 },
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

    // Transform Fault Glowing Seam + Dual Seismic Wave Ripple Rings
    const faultSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.8, 2.64),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.88 })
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
      new THREE.RingGeometry(0.18, 0.26, 44),
      seismicRippleMat
    );
    seismicRipple.rotation.x = -Math.PI / 2;
    seismicRipple.position.set(0, 0.49, 0);

    const seismicRipple2Mat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const seismicRipple2 = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 44),
      seismicRipple2Mat
    );
    seismicRipple2.rotation.x = -Math.PI / 2;
    seismicRipple2.position.set(0, 0.5, 0);
    tectonicsGroup.add(seismicRipple, seismicRipple2);

    const leftForceArrow = createTectonicVectorArrow('#38bdf8');
    leftForceArrow.position.set(-1.35, 0.98, 0.1);
    const rightForceArrow = createTectonicVectorArrow('#fb923c');
    rightForceArrow.position.set(1.35, 0.98, 0.1);
    tectonicsGroup.add(leftForceArrow, rightForceArrow);

    const magmaParticleCount = Math.max(20, Math.round(44 * thermal.particleScale));
    const magmaParticles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.036, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.78 }),
      magmaParticleCount
    );
    magmaParticles.frustumCulled = false;
    tectonicsGroup.add(magmaParticles);

    // =========================================================================
    // SCENE 4: SKY & WATER (3D Atmospheric Column + Clickable Landmarks + Water Cycle)
    // =========================================================================
    const atmosphereGroup = new THREE.Group();
    scene.add(atmosphereGroup);

    const colBottomY = -2.1;
    const colHeight = 4.2;

    // Translucent atmospheric gradient cylinder shell framing the vertical column
    const atmoShellMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          vec3 low = vec3(0.12, 0.56, 0.92);
          vec3 mid = vec3(0.16, 0.24, 0.62);
          vec3 high = vec3(0.04, 0.06, 0.18);
          vec3 col = mix(low, mid, smoothstep(0.0, 0.45, vUv.y));
          col = mix(col, high, smoothstep(0.45, 0.95, vUv.y));
          float alpha = mix(0.14, 0.02, vUv.y);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const atmoCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(2.04, 2.04, colHeight, 44, 1, true),
      atmoShellMat
    );
    atmoCylinder.position.y = colBottomY + colHeight * 0.5;
    atmosphereGroup.add(atmoCylinder);

    // Sculpted Coastal Terrain Base (Ocean + Coastal Mountain + River)
    const seaBlock = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.36, 2.2),
      new THREE.MeshPhysicalMaterial({
        color: '#0284c7',
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 0.8,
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

    // Shimmering coastal river channel flowing from mountain back to sea
    const riverRibbon = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.05, 0.24),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    riverRibbon.position.set(0.45, colBottomY + 0.13, 0.22);
    riverRibbon.rotation.z = 0.08;
    atmosphereGroup.add(riverRibbon);

    const mountainPeak1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.86, 0.92, 7),
      new THREE.MeshStandardMaterial({ color: '#5c6b73', roughness: 0.9 })
    );
    mountainPeak1.position.set(1.38, colBottomY + 0.52, -0.25);
    const mountainSnow1 = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 0.38, 7),
      snowCapMat
    );
    mountainSnow1.position.set(1.38, colBottomY + 0.8, -0.25);
    const mountainPeak2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 0.64, 7),
      new THREE.MeshStandardMaterial({ color: '#4c7250', roughness: 0.88 })
    );
    mountainPeak2.position.set(0.75, colBottomY + 0.37, 0.42);
    atmosphereGroup.add(mountainPeak1, mountainSnow1, mountainPeak2);

    // Atmospheric boundary rings
    const strataSpecs = [
      { km: 12, color: '#38bdf8', opacity: 0.35 },
      { km: 30, color: '#fbbf24', opacity: 0.5 },
      { km: 50, color: '#818cf8', opacity: 0.35 },
      { km: 85, color: '#c084fc', opacity: 0.36 },
      { km: 100, color: '#34d399', opacity: 0.56 },
      { km: 500, color: '#94a3b8', opacity: 0.35 },
    ];
    strataSpecs.forEach((st) => {
      const y = colBottomY + altitudeKmToNormalizedHeight(st.km) * colHeight;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.05, 0.015, 8, 64),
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

    const ozoneY = colBottomY + altitudeKmToNormalizedHeight(26) * colHeight;
    const ozoneBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.02, 2.02, 0.34, 40, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.16,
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
      opacity: 0.93,
    });
    const puffOffsets: Array<[number, number, number, number]> = [
      [-0.75, 0, 0.1, 0.28], [-0.45, 0.12, 0.04, 0.35], [-0.15, 0.04, 0.12, 0.28],
      [0.42, 0.08, -0.22, 0.31], [0.74, 0.16, -0.15, 0.35], [1.02, 0.04, -0.24, 0.26],
    ];
    puffOffsets.forEach(([x, dy, z, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), cloudPuffMat);
      puff.position.set(x, colBottomY + 0.68 + dy, z);
      puff.scale.set(1.25, 0.78, 1.0);
      cloudClusterGroup.add(puff);
    });
    atmosphereGroup.add(cloudClusterGroup);

    // Clickable Atmospheric Landmarks (Jetliner, Weather Balloon, Meteors, ISS, Satellite)
    const atmosphereClickables: THREE.Object3D[] = [];
    const tagAtmoClickable = (obj: THREE.Object3D, altitudeKm: number, label: string) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.userData.atmoAltitudeKm = altitudeKm;
          child.userData.atmoLabel = label;
          atmosphereClickables.push(child);
        }
      });
    };

    const atmoPlane = createMiniaturePlaneMesh('#38bdf8');
    atmoPlane.scale.setScalar(1.4);
    atmoPlane.position.set(-0.9, colBottomY + altitudeKmToNormalizedHeight(11) * colHeight, 0.6);
    atmoPlane.rotation.y = Math.PI / 2;
    tagAtmoClickable(atmoPlane, 11, 'Jetliner (11 km)');
    atmosphereGroup.add(atmoPlane);

    const balloonGroup = new THREE.Group();
    const balloonSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 18, 14),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.4 })
    );
    const balloonPayload = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.065),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 })
    );
    balloonPayload.position.y = -0.28;
    balloonGroup.add(balloonSphere, balloonPayload);
    balloonGroup.position.set(0.95, ozoneY, 0.5);
    tagAtmoClickable(balloonGroup, 28, 'Ozone Weather Balloon (28 km)');
    atmosphereGroup.add(balloonGroup);

    const meteorGroup = new THREE.Group();
    const mesoY = colBottomY + altitudeKmToNormalizedHeight(68) * colHeight;
    const meteorMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.92,
    });
    const meteors: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.028, 0.72, 8), meteorMat);
      m.rotation.z = -0.95;
      m.position.set(-1.1 + i * 0.95, mesoY + (i - 1) * 0.14, 0.35 - i * 0.25);
      meteorGroup.add(m);
      meteors.push(m);
    }
    tagAtmoClickable(meteorGroup, 70, 'Mesosphere Meteors (70 km)');
    atmosphereGroup.add(meteorGroup);

    const auroraY = colBottomY + altitudeKmToNormalizedHeight(210) * colHeight;
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 2.4 + uTime * 1.6) * 0.24;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vertFade = sin(vUv.y * 3.14159);
          float shimmer = 0.55 + 0.45 * sin(vUv.x * 16.0 - uTime * 2.2);
          vec3 green = vec3(0.14, 0.96, 0.58);
          vec3 violet = vec3(0.68, 0.35, 0.98);
          vec3 col = mix(green, violet, smoothstep(0.32, 0.92, vUv.y));
          float alpha = vertFade * shimmer * 0.54;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const auroraCurtain = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.72, 30, 6), auroraMat);
    auroraCurtain.position.set(0, auroraY, -0.55);
    atmosphereGroup.add(auroraCurtain);

    const issMesh = createMiniatureISSMesh();
    const issY = colBottomY + altitudeKmToNormalizedHeight(408) * colHeight;
    issMesh.position.set(0.6, issY, 0.35);
    tagAtmoClickable(issMesh, 408, 'International Space Station (408 km)');
    atmosphereGroup.add(issMesh);

    const satGroup = new THREE.Group();
    const satBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.15, 0.17),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.75, roughness: 0.28 })
    );
    const satWings = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.014, 0.13),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#38bdf8',
        emissiveIntensity: 0.45,
      })
    );
    satGroup.add(satBody, satWings);
    satGroup.position.set(
      -0.75,
      colBottomY + altitudeKmToNormalizedHeight(560) * colHeight,
      0.15
    );
    tagAtmoClickable(satGroup, 560, 'Earth Observation Satellite (560 km)');
    atmosphereGroup.add(satGroup);

    // Dynamic Altitude Probe + Laser Ring tracking simAltitudeKm
    const altitudeProbeGroup = new THREE.Group();
    const probeRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.12, 0.028, 12, 72),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    probeRing.rotation.x = Math.PI / 2;
    const probeBody = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.125, 1),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#38bdf8',
        emissiveIntensity: 1.25,
        roughness: 0.22,
      })
    );
    probeBody.position.set(0, 0, 2.12);
    const probeGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: '#38bdf8',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    probeGlow.scale.set(0.58, 0.58, 1);
    probeGlow.position.set(0, 0, 2.12);
    altitudeProbeGroup.add(probeRing, probeBody, probeGlow);
    atmosphereGroup.add(altitudeProbeGroup);

    // Hydrologic Water-Cycle Animated Particles
    const waterParticleCount = 56;
    const waterParticleMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.92,
    });
    const waterParticles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      waterParticleMat,
      waterParticleCount
    );
    waterParticles.frustumCulled = false;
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
        bumpScale: 0.048,
        roughness: 0.76,
        metalness: 0.14,
      })
    );
    oceansGlobePivot.add(oceansEarthMesh);

    const oceansCloudsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.815, cloudSegW, cloudSegH),
      new THREE.MeshStandardMaterial({
        map: textures.earthCloudsMap,
        transparent: true,
        opacity: 0.35,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    oceansGlobePivot.add(oceansCloudsMesh);

    oceansGlobePivot.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.98, cloudSegW, cloudSegH),
        createAtmosphereHaloMaterial('#0ea5e9', 0.86, 4.2)
      )
    );

    const oceanClickables: THREE.Object3D[] = [];
    const oceanBeaconMap = new Map<
      string,
      { group: THREE.Group; ring: THREE.Mesh; core: THREE.Mesh; stem: THREE.Mesh }
    >();

    ALL_DESTINATIONS.forEach((dest) => {
      const [lon, lat] = dest.lonLat;
      const p = latLonToCartesian(lat, lon, 1.81);
      const bGroup = new THREE.Group();
      bGroup.position.set(p.x, p.y, p.z);
      bGroup.lookAt(p.x * 2, p.y * 2, p.z * 2);

      const isOcean = dest.kind === 'ocean';
      const baseColor = isOcean ? '#38bdf8' : '#34d399';

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8),
        new THREE.MeshBasicMaterial({ color: baseColor, transparent: true, opacity: 0.75 })
      );
      stem.rotation.x = Math.PI / 2;
      stem.position.z = 0.08;

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 16, 16),
        new THREE.MeshBasicMaterial({ color: baseColor })
      );
      core.position.z = 0.16;
      core.userData.destinationId = dest.id;
      oceanClickables.push(core);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.095, 0.145, 28),
        new THREE.MeshBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
        })
      );
      ring.position.z = 0.015;
      ring.userData.destinationId = dest.id;
      oceanClickables.push(ring);

      bGroup.add(stem, core, ring);
      oceansGlobePivot.add(bGroup);
      oceanBeaconMap.set(dest.id, { group: bGroup, ring, core, stem });
    });

    // =========================================================================
    // SCENE 6: DISTANCE & TIME (3D Great-Circle Flight Arc + Ground Track + Solar Meridian)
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
        new THREE.SphereGeometry(1.93, cloudSegW, cloudSegH),
        createAtmosphereHaloMaterial('#38bdf8', 0.82, 4.2)
      )
    );

    const meridianMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.15,
    });
    for (let i = 0; i < 12; i++) {
      const mRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.735, 0.005, 6, 72),
        meridianMat
      );
      mRing.rotation.y = (i / 12) * Math.PI;
      distanceGlobePivot.add(mRing);
    }

    const activeLonMeridian = new THREE.Mesh(
      new THREE.TorusGeometry(1.755, 0.017, 10, 96),
      new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.92 })
    );
    distanceGlobePivot.add(activeLonMeridian);

    const flightArcGroup = new THREE.Group();
    distanceGlobePivot.add(flightArcGroup);

    let flightArcMesh: THREE.Mesh | null = null;
    let groundTrackMesh: THREE.Mesh | null = null;
    let flightCurve: THREE.CatmullRomCurve3 | null = null;
    let lastRouteKey = '';

    const originBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#34d399' })
    );
    const destBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fbbf24' })
    );
    const flightPlane = createMiniaturePlaneMesh('#38bdf8');
    flightPlane.scale.setScalar(1.3);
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
      if (groundTrackMesh) {
        groundTrackMesh.geometry.dispose();
        (groundTrackMesh.material as THREE.Material).dispose();
        flightArcGroup.remove(groundTrackMesh);
        groundTrackMesh = null;
      }

      const arcPts = buildGreatCircleArcPoints(
        from.lat,
        from.lon,
        to.lat,
        to.lon,
        1.74,
        0.26,
        64
      );
      const vectors = arcPts.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
      flightCurve = new THREE.CatmullRomCurve3(vectors);

      const tubeGeo = new THREE.TubeGeometry(flightCurve, 64, 0.016, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.94,
      });
      flightArcMesh = new THREE.Mesh(tubeGeo, tubeMat);
      flightArcGroup.add(flightArcMesh);

      // Surface ground-track geodesic shadow directly beneath the flight arc
      const groundPts = buildGreatCircleArcPoints(
        from.lat,
        from.lon,
        to.lat,
        to.lon,
        1.732,
        0.008,
        48
      ).map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
      const groundCurve = new THREE.CatmullRomCurve3(groundPts);
      groundTrackMesh = new THREE.Mesh(
        new THREE.TubeGeometry(groundCurve, 48, 0.009, 6, false),
        new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.42,
        })
      );
      flightArcGroup.add(groundTrackMesh);

      originBeacon.position.copy(vectors[0]);
      destBeacon.position.copy(vectors[vectors.length - 1]);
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
        opacity: 0.46,
        roughness: 0.9,
        depthWrite: false,
      })
    );
    protectGroup.add(protectClouds);

    const protectHaloMat = createAtmosphereHaloMaterial('#34d399', 0.84, 4.2);
    const protectHalo = new THREE.Mesh(
      new THREE.SphereGeometry(1.94, cloudSegW, cloudSegH),
      protectHaloMat
    );
    protectGroup.add(protectHalo);

    const stewardshipOrbits: Array<{ ring: THREE.Mesh; sat: THREE.Mesh; speed: number }> = [];
    for (let i = 0; i < 6; i++) {
      const r = 2.08 + i * 0.14;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.013, 8, 84),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#34d399' : '#38bdf8',
          transparent: true,
          opacity: 0.15,
        })
      );
      ring.rotation.x = Math.PI / 2 + (i - 2.5) * 0.22;
      ring.rotation.y = i * 0.45;
      const sat = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.072, 0),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#6ee7b7' : '#7dd3fc',
        })
      );
      ring.add(sat);
      protectGroup.add(ring);
      stewardshipOrbits.push({ ring, sat, speed: 0.45 + i * 0.12 });
    }

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Ignore optional pre-warm failure
      }
    }

    // =========================================================================
    // CAMERA TRANSITIONS, RAYCAST INTERACTION, SNAPSHOT & RESIZE HANDLING
    // =========================================================================
    const desiredCamPos = computeResponsivePos(
      initialPreset.pos,
      initialPreset.target,
      width / height
    );
    const desiredTarget = initialPreset.target.clone();
    let isTransitioningCamera = false;
    let lastTab = stateRef.current.activeTab;
    let lastDayView = stateRef.current.dayClimateView;
    let dirtyFrames = 36;

    const wakeStage = () => {
      dirtyFrames = Math.max(dirtyFrames, 36);
      // Bypass frame throttle immediately when user switches tabs or drags controls
      lastDrawMs = 0;
    };
    wakeStageRef.current = wakeStage;

    // Trigger asynchronous NASA Blue Marble / Natural Earth texture upgrade
    textures
      .upgradeWithNaturalEarth(abortCtrl.signal)
      .then((upgraded) => {
        if (upgraded && !disposed) wakeStage();
      })
      .catch(() => {
        // Graceful offline fallback already active
      });

    const triggerCameraReset = () => {
      const preset = getCameraPresetForMode(
        stateRef.current.activeTab,
        stateRef.current.dayClimateView
      );
      desiredCamPos.copy(
        computeResponsivePos(preset.pos, preset.target, camera.aspect || 1)
      );
      desiredTarget.copy(preset.target);
      isTransitioningCamera = true;
      wakeStage();
    };
    resetCamRef.current = triggerCameraReset;

    setCamAngleRef.current = (pos, target) => {
      const nextTarget = new THREE.Vector3(target[0], target[1], target[2]);
      const nextPos = new THREE.Vector3(pos[0], pos[1], pos[2]);
      desiredCamPos.copy(
        computeResponsivePos(nextPos, nextTarget, camera.aspect || 1)
      );
      desiredTarget.copy(nextTarget);
      isTransitioningCamera = true;
      wakeStage();
    };

    exportSnapshotRef.current = () => {
      if (disposed || contextLost) return;
      renderer.render(scene, camera);
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `planet-lab-${stateRef.current.activeTab}.png`;
        link.click();
        setSnapshotFlash(true);
        window.setTimeout(() => setSnapshotFlash(false), 380);
      } catch {
        // Ignore blocked downloads
      }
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

    // Raycaster for 3D click & throttled desktop hover picking across 4 interactive modes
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
      if (dist > 6) return;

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
      } else if (st.activeTab === 'day-climate' && st.dayClimateView === 'orbit') {
        const hits = raycaster.intersectObjects(orbitClickables, false);
        if (hits.length > 0) {
          const m = hits[0].object.userData.orbitMonth as number | undefined;
          if (typeof m === 'number') {
            callbacksRef.current.onSelectOrbitMonth?.(m);
            wakeStage();
          }
        }
      } else if (st.activeTab === 'atmosphere') {
        const hits = raycaster.intersectObjects(atmosphereClickables, false);
        if (hits.length > 0) {
          const km = hits[0].object.userData.atmoAltitudeKm as number | undefined;
          if (typeof km === 'number') {
            callbacksRef.current.onSelectAltitudeKm?.(km);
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
      const targets =
        st.activeTab === 'inside'
          ? insideClickables
          : st.activeTab === 'oceans'
            ? oceanClickables
            : st.activeTab === 'day-climate' && st.dayClimateView === 'orbit'
              ? orbitClickables
              : st.activeTab === 'atmosphere'
                ? atmosphereClickables
                : null;

      if (!targets) {
        canvas.style.cursor = 'grab';
        setHoverHint(null);
        return;
      }

      updatePointerNdc(ev);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        canvas.style.cursor = 'pointer';
        const ud = hits[0].object.userData;
        if (ud.earthLayerId) {
          setHoverHint(`Inspect ${String(ud.earthLayerId).replace('-', ' ')}`);
        } else if (ud.destinationId) {
          const found = ALL_DESTINATIONS.find((d) => d.id === ud.destinationId);
          if (found) setHoverHint(`Focus ${found.name}`);
        } else if (ud.orbitLabel) {
          setHoverHint(`Jump to ${String(ud.orbitLabel)}`);
        } else if (ud.atmoLabel) {
          setHoverHint(`Probe ${String(ud.atmoLabel)}`);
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

    // ResizeObserver (rAF-coalesced)
    let resizeRaf = 0;
    let lastW = width;
    let lastH = height;
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const nextW = Math.max(240, Math.round(entry.contentRect.width));
      const nextH = Math.max(200, Math.round(entry.contentRect.height));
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
    // ZERO-GC ANIMATION LOOP WITH SOFTWARE-GL PACING & PAUSED-IDLE SLEEP
    // =========================================================================
    const dummy = new THREE.Object3D();
    const tmpVecA = new THREE.Vector3();
    const tmpVecB = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const tmpProj = new THREE.Vector3();

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTimeMs = performance.now();
    let lastDrawMs = 0;
    let elapsedSec = 0;
    let flightProgress = 0;

    let smoothHour = stateRef.current.simHour;
    let lastObservedHour = stateRef.current.simHour;
    let smoothMonth = stateRef.current.simMonth;
    let lastObservedMonth = stateRef.current.simMonth;
    let lastCalloutKey = '';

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
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        lastCalloutKey = '';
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
        el.style.visibility = 'hidden';
        return;
      }
      const px = (tmpProj.x * 0.5 + 0.5) * lastW;
      const py = (-tmpProj.y * 0.5 + 0.5) * lastH;
      const clampedX = Math.max(82, Math.min(lastW - 82, px));
      const clampedY = Math.max(96, Math.min(lastH - 64, py - 22));
      el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.visibility = 'visible';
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
            const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (status === gl.UNSIGNALED) {
              timerId = window.setTimeout(poll, 8);
            } else {
              gl.deleteSync(sync);
              timerId = window.setTimeout(() => {
                if (!disposed) rafId = requestAnimationFrame(fn);
              }, 24);
            }
          };
          timerId = window.setTimeout(poll, 8);
          return;
        }
      }
      rafId = requestAnimationFrame(fn);
    };

    const animate = (nowMs: number) => {
      if (disposed) return;

      if (isTabHidden) {
        rafId = requestAnimationFrame(animate);
        return;
      }

      const st = stateRef.current;
      const switchedSimulator = st.activeTab !== lastTab || st.dayClimateView !== lastDayView;

      if (
        !switchedSimulator &&
        thermal.minFrameIntervalMs > 0 &&
        lastDrawMs > 0 &&
        nowMs - lastDrawMs < thermal.minFrameIntervalMs
      ) {
        rafId = requestAnimationFrame(animate);
        return;
      }

      if (switchedSimulator) {
        lastTab = st.activeTab;
        lastDayView = st.dayClimateView;
        // Immediately hide any lingering callout from the previous simulator tab
        if (calloutRef.current) {
          calloutRef.current.style.opacity = '0';
          calloutRef.current.style.visibility = 'hidden';
        }
        lastCalloutKey = '';
        // Snap camera immediately to the new simulator's framing so tabs switch crisply with zero lag
        triggerCameraReset();
        camera.position.copy(desiredCamPos);
        controls.target.copy(desiredTarget);
        isTransitioningCamera = false;
      }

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

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      const speed = Math.max(0.25, Math.min(3, st.simSpeed || 1));

      if (st.isPlaying) {
        elapsedSec += dt * speed;
      }

      insideGroup.visible = st.activeTab === 'inside';
      dayClimateGroup.visible = st.activeTab === 'day-climate';
      tectonicsGroup.visible = st.activeTab === 'tectonics';
      atmosphereGroup.visible = st.activeTab === 'atmosphere';
      oceansGroup.visible = st.activeTab === 'oceans';
      distanceGroup.visible = st.activeTab === 'distance-time';
      protectGroup.visible = st.activeTab === 'protect';

      starfield.rotation.y = elapsedSec * 0.007;

      let calloutWorld: THREE.Vector3 | null = null;
      let calloutTitle = '';
      let calloutSub = '';

      if (st.activeTab === 'inside') {
        textures.magmaMap.offset.x = (elapsedSec * 0.028) % 1;
        textures.magmaMap.offset.y = (elapsedSec * 0.016) % 1;
        insideClouds.rotation.y = elapsedSec * 0.04;
        dipoleGroup.rotation.y = elapsedSec * 0.14;
        if (st.isPlaying) {
          insidePivot.rotation.y = Math.sin(elapsedSec * 0.28) * 0.24;
        }

        // Stream geomagnetic dipole particles smoothly along all 6 field curves
        for (let i = 0; i < fluxParticleCount; i++) {
          const curve = dipoleCurves[i % dipoleCurves.length];
          const t = (elapsedSec * 0.26 + i / fluxParticleCount) % 1;
          curve.getPointAt(t, tmpVecA);
          dummy.position.copy(tmpVecA);
          const pulse = Math.sin(t * Math.PI);
          dummy.scale.setScalar(0.55 + pulse * 0.85);
          dummy.updateMatrix();
          fluxParticles.setMatrixAt(i, dummy.matrix);
        }
        fluxParticles.instanceMatrix.needsUpdate = true;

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
                ? 0.14
                : layerId === 'mantle'
                  ? 0.88
                  : layerId === 'outer-core'
                    ? 0.98
                    : 1.55;
            const targetEmissive = isSelected ? baseEmissive + 0.6 : baseEmissive * 0.62;
            m.emissiveIntensity = THREE.MathUtils.damp(
              m.emissiveIntensity,
              targetEmissive,
              8,
              dt
            );
          });
        });

        const corePulse = 1.78 + Math.sin(elapsedSec * 3.0) * 0.16;
        innerCoreGlow.scale.set(corePulse, corePulse, 1);

        const activeLayerMeta = EARTH_LAYERS.find((l) => l.id === st.selectedLayerId);
        if (activeLayerMeta) {
          const activeGrp = insideLayerGroups[st.selectedLayerId];
          if (st.selectedLayerId === 'crust') {
            tmpVecB.set(1.62, 0.34, -0.36);
          } else if (st.selectedLayerId === 'mantle') {
            tmpVecB.set(1.24, 0.72, 0.14);
          } else if (st.selectedLayerId === 'outer-core') {
            tmpVecB.set(0.68, 0.36, 0.18);
          } else {
            tmpVecB.set(0.06, 0.12, 0.36);
          }
          activeGrp.localToWorld(tmpVecB);
          calloutWorld = tmpVecB;
          calloutTitle = activeLayerMeta.name;
          calloutSub = activeLayerMeta.thicknessLabel;
        }
      } else if (st.activeTab === 'day-climate') {
        planetViewGroup.visible = st.dayClimateView === 'planet';
        orbitViewGroup.visible = st.dayClimateView === 'orbit';

        if (st.simHour !== lastObservedHour) {
          smoothHour = st.simHour;
          lastObservedHour = st.simHour;
        }
        if (st.simMonth !== lastObservedMonth) {
          smoothMonth = st.simMonth;
          lastObservedMonth = st.simMonth;
        }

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
          dayNightEarthMat.uniforms.uTime.value = elapsedSec;
          planetSunMat.uniforms.uTime.value = elapsedSec;
          const sunDir = computeSunDirectionForHour(smoothHour, st.solarDeclinationDeg);
          tmpVecA.set(sunDir.x, sunDir.y, sunDir.z).normalize();
          if (dayNightEarthMat.uniforms.uSunDir.value.dot(tmpVecA) < -0.98) {
            dayNightEarthMat.uniforms.uSunDir.value.x += 0.15;
          }
          dayNightEarthMat.uniforms.uSunDir.value.lerp(tmpVecA, Math.min(1, dt * 10)).normalize();
          planetSunOrb.position.copy(dayNightEarthMat.uniforms.uSunDir.value).multiplyScalar(2.65);

          planetEarthMesh.rotation.y = elapsedSec * 0.08;
          planetCloudsMesh.rotation.y = elapsedSec * 0.115;

          const latRad = st.simLat * DEG2RAD;
          const targetY = 1.78 * Math.sin(latRad);
          const targetScale = Math.max(0.06, Math.cos(latRad));
          activeLatRing.position.y = THREE.MathUtils.damp(activeLatRing.position.y, targetY, 9, dt);
          const curScale = THREE.MathUtils.damp(activeLatRing.scale.x, targetScale, 9, dt);
          activeLatRing.scale.set(curScale, curScale, 1);

          latBeaconGroup.position.set(0, activeLatRing.position.y, 1.79 * curScale);
        } else {
          sunPhotosphereMat.uniforms.uTime.value = elapsedSec;
          orbitEarthMat.uniforms.uTime.value = elapsedSec;
          sunMesh.rotation.y = elapsedSec * 0.14;
          const targetPos = computeOrbitEarthPosition(smoothMonth, 3.85, 3.45);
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

          // Update Moon orbit around Earth
          const moonAng = elapsedSec * 1.45;
          moonMesh.position.set(
            Math.cos(moonAng) * 0.94,
            Math.sin(moonAng) * 0.09,
            Math.sin(moonAng) * 0.94
          );

          // Update solar ray connecting Sun to Earth
          const posAttr = sunRayGeo.attributes.position as THREE.BufferAttribute;
          posAttr.setXYZ(1, orbitEarthAnchor.position.x, 0, orbitEarthAnchor.position.z);
          posAttr.needsUpdate = true;

          tmpVecA
            .set(-orbitEarthAnchor.position.x, 0, -orbitEarthAnchor.position.z)
            .normalize();
          orbitEarthMat.uniforms.uSunDir.value.copy(tmpVecA);
        }
      } else if (st.activeTab === 'tectonics') {
        textures.magmaMap.offset.x = (elapsedSec * 0.04) % 1;
        textures.magmaMap.offset.y = (elapsedSec * 0.02) % 1;

        const mode = st.selectedTectonic;
        const cycle = (Math.sin(elapsedSec * 1.15) + 1) * 0.5;
        const arrowBob = Math.sin(elapsedSec * 2.4) * 0.06;

        let lX = -1.35;
        let lY = 0;
        let lZ = 0;
        let rX = 1.35;
        let rY = 0;
        let rZ = 0;

        if (mode === 'divergent') {
          lX = -1.42 - cycle * 0.36;
          rX = 1.42 + cycle * 0.36;
          leftForceArrow.position.set(lX - 0.12 - arrowBob, 0.98, 0.2);
          leftForceArrow.rotation.set(0, Math.PI, 0);
          rightForceArrow.position.set(rX + 0.12 + arrowBob, 0.98, 0.2);
          rightForceArrow.rotation.set(0, 0, 0);
        } else if (mode === 'subduction') {
          lX = -1.36 + cycle * 0.18;
          lY = -0.14;
          rX = 1.24;
          rY = 0.06;
          leftForceArrow.position.set(lX + 0.2 + arrowBob, 0.9, 0.2);
          leftForceArrow.rotation.set(0, 0, -0.35);
          rightForceArrow.position.set(rX - 0.12 - arrowBob, 1.06, 0.2);
          rightForceArrow.rotation.set(0, Math.PI, 0);
        } else if (mode === 'collision') {
          lX = -1.32 + cycle * 0.22;
          rX = 1.32 - cycle * 0.22;
          leftForceArrow.position.set(lX + 0.12 + arrowBob, 1.02, 0.2);
          leftForceArrow.rotation.set(0, 0, 0);
          rightForceArrow.position.set(rX - 0.12 - arrowBob, 1.02, 0.2);
          rightForceArrow.rotation.set(0, Math.PI, 0);
        } else if (mode === 'transform') {
          lX = -1.31;
          rX = 1.31;
          const shear = Math.sin(elapsedSec * 1.4) * 0.44;
          lZ = -shear;
          rZ = shear;
          leftForceArrow.position.set(lX, 0.98, lZ - 0.18);
          leftForceArrow.rotation.set(0, Math.PI / 2, 0);
          rightForceArrow.position.set(rX, 0.98, rZ + 0.18);
          rightForceArrow.rotation.set(0, -Math.PI / 2, 0);
        }

        leftPlateGroup.position.x = THREE.MathUtils.damp(leftPlateGroup.position.x, lX, 6.5, dt);
        leftPlateGroup.position.y = THREE.MathUtils.damp(leftPlateGroup.position.y, lY, 6.5, dt);
        leftPlateGroup.position.z = THREE.MathUtils.damp(leftPlateGroup.position.z, lZ, 6.5, dt);
        rightPlateGroup.position.x = THREE.MathUtils.damp(rightPlateGroup.position.x, rX, 6.5, dt);
        rightPlateGroup.position.y = THREE.MathUtils.damp(rightPlateGroup.position.y, rY, 6.5, dt);
        rightPlateGroup.position.z = THREE.MathUtils.damp(rightPlateGroup.position.z, rZ, 6.5, dt);

        leftWater.visible = mode === 'divergent' || mode === 'subduction';
        rightWater.visible = mode === 'divergent';
        divingSlab.visible = mode === 'subduction';
        riftRidge.visible = mode === 'divergent';
        volcanoArcGroup.visible = mode === 'subduction';
        collisionRangeGroup.visible = mode === 'collision';
        faultSeam.visible = mode === 'transform';
        seismicRipple.visible = mode === 'transform';
        seismicRipple2.visible = mode === 'transform';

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
          const p1 = (elapsedSec * 0.88) % 1;
          const p2 = (elapsedSec * 0.88 + 0.5) % 1;
          seismicRipple.scale.set(0.6 + p1 * 4.5, 0.6 + p1 * 4.5, 1);
          seismicRippleMat.opacity = (1 - p1) * 0.88;
          seismicRipple2.scale.set(0.6 + p2 * 4.5, 0.6 + p2 * 4.5, 1);
          seismicRipple2Mat.opacity = (1 - p2) * 0.65;
        }

        magmaParticles.visible = mode === 'divergent' || mode === 'subduction';
        if (magmaParticles.visible) {
          for (let i = 0; i < magmaParticleCount; i++) {
            const phase = (elapsedSec * 0.55 + i / magmaParticleCount) % 1;
            if (mode === 'divergent') {
              const px = Math.sin(i * 4.1) * 0.24;
              const py = -0.82 + phase * 1.24;
              const pz = ((i % 9) - 4) * 0.26;
              dummy.position.set(px, py, pz);
              const sc = Math.sin(phase * Math.PI) * 1.15;
              dummy.scale.setScalar(Math.max(0.01, sc));
            } else {
              const ventIdx = i % 3;
              const vx = ventIdx === 0 ? 0.95 : ventIdx === 1 ? 1.15 : 0.88;
              const vz = ventIdx === 0 ? -0.72 : ventIdx === 1 ? 0.08 : 0.78;
              const py = -0.58 + phase * 2.15;
              const drift = phase > 0.55 ? (phase - 0.55) * 0.75 : 0;
              dummy.position.set(
                vx + Math.sin(elapsedSec * 2 + i) * 0.06 + drift,
                py,
                vz + Math.cos(elapsedSec * 1.7 + i) * 0.05
              );
              const taper = Math.sin(phase * Math.PI);
              const sc = Math.max(0.05, taper * 1.15);
              dummy.scale.setScalar(sc);
            }
            dummy.updateMatrix();
            magmaParticles.setMatrixAt(i, dummy.matrix);
          }
          magmaParticles.instanceMatrix.needsUpdate = true;
        }
      } else if (st.activeTab === 'atmosphere') {
        const normH = altitudeKmToNormalizedHeight(st.simAltitudeKm);
        const targetProbeY = colBottomY + normH * colHeight;
        altitudeProbeGroup.position.y = THREE.MathUtils.damp(
          altitudeProbeGroup.position.y,
          targetProbeY,
          8,
          dt
        );
        probeBody.rotation.y = elapsedSec * 1.4;

        cloudClusterGroup.position.x = Math.sin(elapsedSec * 0.35) * 0.22;
        atmoPlane.position.x = -1.55 + ((elapsedSec * 0.42) % 3.1);
        balloonGroup.position.y = ozoneY + Math.sin(elapsedSec * 1.3) * 0.08;
        auroraMat.uniforms.uTime.value = elapsedSec;
        issMesh.position.x = Math.sin(elapsedSec * 0.48) * 1.15;
        issMesh.position.z = Math.cos(elapsedSec * 0.48) * 0.45;
        issMesh.rotation.y = elapsedSec * 0.35;
        satGroup.rotation.y = -elapsedSec * 0.5;

        meteors.forEach((m, idx) => {
          const p = (elapsedSec * 0.85 + idx * 0.33) % 1;
          m.position.x = -1.4 + p * 2.4 + idx * 0.25;
          m.position.y = mesoY + 0.32 - p * 0.52;
        });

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
          const pz = ((i % 5) - 2) * 0.26;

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
          dummy.scale.set(
            bucket === 2 && isStageActive ? 0.55 : scale,
            bucket === 2 && isStageActive ? 2.4 : scale,
            scale
          );
          dummy.updateMatrix();
          waterParticles.setMatrixAt(i, dummy.matrix);
        }
        waterParticles.instanceMatrix.needsUpdate = true;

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
          const targetS = isFocused ? 1.65 * pulse : 0.82;
          b.ring.scale.setScalar(targetS);
          (b.ring.material as THREE.MeshBasicMaterial).opacity = isFocused ? 0.96 : 0.3;
          b.core.scale.setScalar(isFocused ? 1.4 : 0.88);
          b.stem.visible = isFocused;
          if (isFocused && focused) {
            b.core.getWorldPosition(tmpVecB);
            calloutWorld = tmpVecB;
            calloutTitle = focused.name;
            calloutSub = focused.kind === 'ocean' ? 'Ocean Basin' : 'Continent';
          }
        });
      } else if (st.activeTab === 'distance-time') {
        distanceEarthMat.uniforms.uTime.value = elapsedSec;
        rebuildFlightArcIfNeeded(st.fromPoint, st.toPoint);

        const midLon = (st.fromPoint.lon + st.toPoint.lon) * 0.5;
        const midLat = (st.fromPoint.lat + st.toPoint.lat) * 0.5;
        const target = targetGlobeRotationForLatLon(midLat, midLon);
        currentDistRotY = THREE.MathUtils.damp(currentDistRotY, target.rotY, 4.5, dt);
        currentDistRotX = THREE.MathUtils.damp(currentDistRotX, target.rotX, 4.5, dt);
        distanceGlobePivot.rotation.y = currentDistRotY;
        distanceGlobePivot.rotation.x = currentDistRotX;

        activeLonMeridian.rotation.y = -st.simLon * DEG2RAD;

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
        protectEarthMat.uniforms.uTime.value = elapsedSec;
        const ratio = st.totalPledges > 0 ? st.pledgesCount / st.totalPledges : 0;
        protectEarthMat.uniforms.uBiosphereBoost.value = THREE.MathUtils.damp(
          protectEarthMat.uniforms.uBiosphereBoost.value,
          ratio,
          5,
          dt
        );
        protectHaloMat.uniforms.uIntensity.value = 0.6 + ratio * 0.52;
        if (st.isPlaying) {
          protectEarthMesh.rotation.y = elapsedSec * 0.16;
          protectClouds.rotation.y = elapsedSec * 0.21;
        }

        stewardshipOrbits.forEach((orb, idx) => {
          const unlocked = idx < st.pledgesCount;
          const mat = orb.ring.material as THREE.MeshBasicMaterial;
          mat.opacity = THREE.MathUtils.damp(mat.opacity, unlocked ? 0.62 : 0.09, 6, dt);
          orb.sat.visible = unlocked;
          if (unlocked) {
            const ang = elapsedSec * orb.speed + idx * 1.1;
            const r = 2.08 + idx * 0.14;
            orb.sat.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0);
          }
        });
      }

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
        updateProjectedCallout(calloutWorld, calloutTitle, calloutSub);
      }

      scheduleNextFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      abortCtrl.abort();
      cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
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
          obj instanceof THREE.InstancedMesh ||
          obj instanceof THREE.Line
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
      ? '3D Earth Interior Cutaway'
      : activeTab === 'day-climate'
        ? dayClimateView === 'orbit'
          ? 'Heliocentric Solar Orbit'
          : 'Day-Night & Climate Globe'
        : activeTab === 'tectonics'
          ? 'Plate Tectonics Diorama'
          : activeTab === 'atmosphere'
            ? 'Atmospheric Column & Water Cycle'
            : activeTab === 'oceans'
              ? 'Global Ocean & Continent Explorer'
              : activeTab === 'distance-time'
                ? 'Great-Circle Flight & Solar Clock'
                : 'Living Biosphere Earth';

  const cameraAngles = getCameraAngleOptions(activeTab, dayClimateView);
  const speedSteps = [0.5, 1, 2] as const;

  const handleCycleSpeed = () => {
    const idx = speedSteps.indexOf(effectiveSpeed as (typeof speedSteps)[number]);
    const next = speedSteps[(idx + 1) % speedSteps.length];
    if (onChangeSimSpeed) onChangeSimSpeed(next);
    else setInternalSpeed(next);
  };

  const handleCycleAngle = () => {
    if (cameraAngles.length <= 1) return;
    const curIdx = cameraAngles.findIndex((a) => a.id === activeAngleId);
    const next = cameraAngles[(curIdx + 1) % cameraAngles.length];
    setActiveAngleId(next.id);
    setCamAngleRef.current?.(next.pos, next.target);
  };

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-[#050b18] lg:rounded-2xl lg:border lg:border-slate-700/70"
      data-testid="planet-lab-3d-stage"
    >
      {/* Top minimal studio HUD bar (zero backdrop-blur over WebGL for mobile smoothness) */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 z-10 flex items-start justify-between gap-2 sm:left-3.5 sm:right-3.5 sm:top-3">
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-700/75 bg-[#070e1d]/92 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-200">
            <Compass className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="whitespace-nowrap">{stageTitle}</span>
          </div>

          {/* Desktop observatory inline telemetry ribbon (unobtrusive top-left) */}
          {telemetryOverlay && telemetryOverlay.length > 0 && (
            <div className="hidden lg:flex items-center divide-x divide-slate-800 rounded-lg border border-slate-800/90 bg-[#070e1d]/90">
              {telemetryOverlay.map((item) => (
                <div key={item.label} className="px-2.5 py-1">
                  <span className="block text-[9px] font-semibold tracking-wide text-slate-400">
                    {item.label}
                  </span>
                  <span className="block max-w-[140px] truncate font-mono text-[11px] font-semibold tabular-nums text-slate-100">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {/* Context-specific 3D view toggle for Day & Seasons */}
          {activeTab === 'day-climate' && onChangeDayClimateView && (
            <div
              className="inline-flex items-center rounded-lg border border-slate-700/80 bg-[#070e1d]/94 p-0.5"
              role="tablist"
              aria-label="3D simulation camera view"
            >
              <button
                type="button"
                onClick={() => onChangeDayClimateView('planet')}
                data-testid="planet-lab-3d-view-planet"
                className={`inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dayClimateView === 'planet'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe2 className="h-3.5 w-3.5 shrink-0" />
                <span>Planet</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDayClimateView('orbit')}
                data-testid="planet-lab-3d-view-orbit"
                className={`inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dayClimateView === 'orbit'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Orbit className="h-3.5 w-3.5 shrink-0" />
                <span>Orbit</span>
              </button>
            </div>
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
          <div
            ref={mountRef}
            className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
          />
          {/* Live 3D-projected floating telemetry callout (DOM transform updated zero-GC) */}
          <div
            ref={calloutRef}
            style={{ opacity: 0, visibility: 'hidden', willChange: 'transform, opacity' }}
            className="pointer-events-none absolute left-0 top-0 z-10 rounded-lg border border-sky-400/45 bg-[#070e1d]/94 px-2.5 py-1 shadow-lg"
            aria-hidden="true"
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span ref={calloutTitleRef} className="text-[11px] font-bold text-white" />
            </div>
            <span
              ref={calloutSubRef}
              className="block font-mono text-[10px] font-medium tabular-nums text-sky-300"
            />
          </div>
        </>
      )}

      {/* Subtle snapshot capture flash */}
      {snapshotFlash && (
        <div
          className="pointer-events-none absolute inset-0 z-20 bg-white/25 transition-opacity duration-300"
          aria-hidden="true"
        />
      )}

      {/* Unified Bottom Observatory Control Dock (zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2 sm:bottom-3 sm:left-3.5 sm:right-3.5">
        <div className="hidden md:block truncate rounded-lg border border-slate-800/90 bg-[#070e1d]/92 px-2.5 py-1.5 text-[11px] font-medium text-slate-300">
          {hoverHint ??
            (activeTab === 'inside'
              ? 'Drag to orbit · Click any 3D layer'
              : activeTab === 'oceans'
                ? 'Drag to orbit · Click any 3D beacon'
                : activeTab === 'day-climate' && dayClimateView === 'orbit'
                  ? 'Drag to orbit · Click solstice or equinox markers'
                  : activeTab === 'atmosphere'
                    ? 'Drag to orbit · Click Jet, Balloon, ISS, or Satellite'
                    : 'Drag to orbit · Scroll or pinch to zoom')}
        </div>

        <div className="pointer-events-auto ml-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-700/80 bg-[#070e1d]/95 p-1">
          {/* Desktop inline camera angle presets */}
          {!webglUnavailable && cameraAngles.length > 1 && (
            <>
              <div
                className="hidden sm:inline-flex items-center gap-0.5 border-r border-slate-800 pr-1.5"
                role="group"
                aria-label="3D camera angle presets"
              >
                <Camera className="mx-1 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                {cameraAngles.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setActiveAngleId(opt.id);
                      setCamAngleRef.current?.(opt.pos, opt.target);
                    }}
                    className={`min-h-[30px] whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                      activeAngleId === opt.id
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Mobile single-tap camera angle cycler */}
              <button
                type="button"
                onClick={handleCycleAngle}
                className="inline-flex sm:hidden min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg bg-slate-800/90 px-2.5 text-[11px] font-semibold text-slate-200 active:bg-slate-700"
                aria-label="Switch camera angle"
              >
                <Camera className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>
                  {cameraAngles.find((a) => a.id === activeAngleId)?.label ?? cameraAngles[0].label}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCycleSpeed}
            data-testid="planet-lab-3d-speed-toggle"
            className="inline-flex min-h-[34px] sm:min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg px-2.5 font-mono text-[11px] font-semibold tabular-nums text-slate-200 transition-colors hover:bg-slate-800 hover:text-sky-300"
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
            className="inline-flex min-h-[34px] sm:min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-800/90 px-2.5 text-[11px] font-semibold text-slate-100 transition-colors hover:bg-slate-700 hover:text-sky-300"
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
            className="inline-flex min-h-[34px] sm:min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Reset 3D camera"
            title="Reset 3D camera (R)"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden xs:inline sm:inline">Reset</span>
          </button>

          {!webglUnavailable && (
            <button
              type="button"
              onClick={() => exportSnapshotRef.current?.()}
              data-testid="planet-lab-3d-snapshot"
              className="hidden sm:inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              aria-label="Save 3D simulation snapshot"
              title="Save PNG snapshot"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
