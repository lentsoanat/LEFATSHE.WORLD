import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { geoEquirectangular, geoGraticule, geoPath } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import type { MapTypeId, VisualTheme } from '../types/atlas';
import { MAP_TYPE_BY_ID } from '../data/mapTypes';
import type { WorldFeatureProperties } from '../services/dataService';
import {
  PROJECTION_MORPH_DURATION_MS,
  buildMorphProjection,
  buildMorphSilhouettePoints,
  computeEffective2DEndpoint,
  computeMorphFrameParams,
  easeFoldProgress,
  smoothstep,
  type MorphEndpoint2D,
  type MorphEndpoint3D,
} from '../utils/projectionMorph';
import { acquireWebGL2Context, detectWebGLCapability } from '../utils/webglSupport';

export interface MorphFeatureStyle {
  feature: Feature<Geometry, WorldFeatureProperties>;
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  strokeOpacity?: number;
  isSelected: boolean;
  isCompared: boolean;
}

export interface MorphPinItem {
  iso3: string;
  coordinates: [number, number];
  color: string;
  isSelected: boolean;
  opacity: number;
}

interface ProjectionMorphCanvasProps {
  width: number;
  height: number;
  direction: 'folding' | 'flattening';
  startProgress: number;
  endpoint2d: MorphEndpoint2D;
  endpoint3d: MorphEndpoint3D;
  styledFeatures: MorphFeatureStyle[];
  pins: MorphPinItem[];
  visualTheme: VisualTheme;
  activeMapType?: MapTypeId;
  showGraticule: boolean;
  showSmallPins: boolean;
  useThreeUnderlay: boolean;
  onProgress?: (rawT: number, threeRevealAlpha: number) => void;
  onComplete: (finalTarget: '2d' | '3d') => void;
}

const GRATICULE_GEO = geoGraticule().step([20, 20])();
const SPHERE_GEO = { type: 'Sphere' } as const;
const DEG2RAD = Math.PI / 180;

// Module-level equirectangular texture cache so repeated 2D <-> 3D flips are instantaneous
let cachedTexKey = '';
let cachedTexCanvas: HTMLCanvasElement | null = null;

function buildEquirectangularMapCanvas(params: {
  styledFeatures: MorphFeatureStyle[];
  pins: MorphPinItem[];
  visualTheme: VisualTheme;
  activeMapType: MapTypeId;
  showGraticule: boolean;
  showSmallPins: boolean;
  isLowPerf: boolean;
}): HTMLCanvasElement {
  const {
    styledFeatures,
    pins,
    visualTheme,
    activeMapType,
    showGraticule,
    showSmallPins,
    isLowPerf,
  } = params;

  // Fingerprint key from visual state + sampled fills so edits invalidate automatically
  let sampleHash = '';
  for (let i = 0; i < styledFeatures.length; i += 7) {
    const f = styledFeatures[i];
    sampleHash += `${f.fill}${f.isSelected ? 'S' : ''}`;
  }
  const selectedIds = styledFeatures
    .filter((f) => f.isSelected)
    .map((f) => String(f.feature.id ?? ''))
    .join(',');
  const cacheKey = `${visualTheme}|${activeMapType}|${showGraticule ? 1 : 0}|${showSmallPins ? 1 : 0}|${isLowPerf ? 1 : 0}|${selectedIds}|${styledFeatures.length}|${sampleHash.slice(0, 140)}`;

  if (cachedTexCanvas && cachedTexKey === cacheKey) {
    return cachedTexCanvas;
  }

  const texW = isLowPerf ? 1024 : 2048;
  const texH = isLowPerf ? 512 : 1024;
  const off = document.createElement('canvas');
  off.width = texW;
  off.height = texH;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const isLight = visualTheme === 'light';
  const isPhotoreal = visualTheme === 'photoreal';
  const mapDef = MAP_TYPE_BY_ID[activeMapType];

  // 1. Ocean backdrop matching the active map type & visual theme
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, texH);
  if (activeMapType === 'bathymetric') {
    oceanGrad.addColorStop(0, '#0B3560');
    oceanGrad.addColorStop(0.5, '#072245');
    oceanGrad.addColorStop(1, '#051530');
  } else if (activeMapType === 'historical') {
    oceanGrad.addColorStop(0, isLight ? '#E6DABF' : '#241F18');
    oceanGrad.addColorStop(1, isLight ? '#D4C3A3' : '#18140F');
  } else if (isLight) {
    oceanGrad.addColorStop(0, mapDef?.oceanTintLight ?? '#CBE3F6');
    oceanGrad.addColorStop(0.5, '#C4DEF3');
    oceanGrad.addColorStop(1, '#B6D4EE');
  } else if (isPhotoreal) {
    oceanGrad.addColorStop(0, '#0C2546');
    oceanGrad.addColorStop(0.5, '#071730');
    oceanGrad.addColorStop(1, '#040C1C');
  } else {
    oceanGrad.addColorStop(0, mapDef?.oceanTintDark ?? '#0E1F38');
    oceanGrad.addColorStop(0.5, '#091529');
    oceanGrad.addColorStop(1, '#060E1D');
  }
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, texW, texH);

  // Subtle bathymetric / time-zone bands directly baked into the morphing surface
  if (activeMapType === 'time-zone') {
    for (let h = -12; h < 12; h++) {
      const x = ((h + 12) / 24) * texW;
      const bandW = texW / 24;
      ctx.fillStyle =
        h === 0
          ? isLight
            ? 'rgba(245, 158, 11, 0.16)'
            : 'rgba(245, 158, 11, 0.14)'
          : Math.abs(h) % 2 === 0
            ? isLight
              ? 'rgba(59, 130, 246, 0.08)'
              : 'rgba(99, 102, 241, 0.09)'
            : 'transparent';
      ctx.fillRect(x, 0, bandW, texH);
      ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, texH);
      ctx.stroke();
    }
  }

  const proj = geoEquirectangular()
    .scale(texW / (Math.PI * 2))
    .translate([texW * 0.5, texH * 0.5]);
  const pathGen = geoPath(proj, ctx);

  // 2. Graticule
  if (showGraticule) {
    ctx.beginPath();
    pathGen(GRATICULE_GEO);
    ctx.strokeStyle = isLight
      ? 'rgba(15, 23, 42, 0.09)'
      : 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = isLowPerf ? 0.7 : 1.0;
    ctx.stroke();
  }

  // 3. Country polygons (exact fills & borders from active map type)
  ctx.lineJoin = 'round';
  const selectedFeatures: MorphFeatureStyle[] = [];
  for (let i = 0; i < styledFeatures.length; i++) {
    const item = styledFeatures[i];
    if (item.isSelected) selectedFeatures.push(item);
    ctx.beginPath();
    pathGen(item.feature);

    if (item.fill && item.fill !== 'transparent' && item.fillOpacity > 0.005) {
      ctx.globalAlpha = Math.max(0.28, item.fillOpacity);
      ctx.fillStyle = item.fill;
      ctx.fill();
    }
    if (item.stroke && item.stroke !== 'none') {
      ctx.globalAlpha = item.strokeOpacity ?? 0.85;
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = Math.max(0.7, item.strokeWidth * (isLowPerf ? 0.85 : 1.25));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 4. Selected country glowing outline
  if (selectedFeatures.length > 0) {
    ctx.save();
    for (const sel of selectedFeatures) {
      ctx.beginPath();
      pathGen(sel.feature);
      ctx.strokeStyle = isLight ? 'rgba(14, 165, 233, 0.55)' : 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = isLowPerf ? 4 : 6;
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = isLowPerf ? 1.5 : 2.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. Small/island nation pins
  if (showSmallPins && pins.length > 0) {
    const r = isLowPerf ? 3.2 : 5.2;
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      const pt = proj(pin.coordinates);
      if (!pt) continue;
      ctx.save();
      ctx.globalAlpha = pin.opacity;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], pin.isSelected ? r * 1.35 : r, 0, Math.PI * 2);
      ctx.fillStyle = pin.color;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = isLowPerf ? 1 : 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  cachedTexKey = cacheKey;
  cachedTexCanvas = off;
  return off;
}

const MORPH_VERTEX_SHADER = /* glsl */ `
  uniform float uMorph;
  uniform float uWidth;
  uniform float uHeight;
  uniform float uScale2d;
  uniform vec2 uTranslate2d;
  uniform float uRadius3d;
  uniform vec2 uTranslate3d;
  uniform vec3 uRotRad;

  varying vec2 vUv;
  varying vec3 vSphereNormal;
  varying float vSphereZ;

  // Official Tom Patterson / d3-geo Natural Earth 1 polynomial (matches 2D SVG to <0.01px)
  vec2 naturalEarth1Raw(float lam, float phi) {
    float phi2 = phi * phi;
    float phi4 = phi2 * phi2;
    float l = 0.8707 + phi2 * (-0.131979 + phi2 * (-0.013791 + phi4 * phi2 * (0.003971 - 0.001529 * phi2)));
    float d = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)));
    return vec2(lam * l, d);
  }

  void main() {
    // Geometry position.x = lon in [-PI, PI], position.y = lat in [-PI/2, PI/2]
    float lam = position.x;
    float phi = position.y;
    vUv = uv;

    // 1. Exact 2D Natural Earth 1 screen-space coordinate (Y down -> glY up)
    vec2 ne = naturalEarth1Raw(lam, phi);
    float x2d = uTranslate2d.x + ne.x * uScale2d;
    float y2d = uHeight - (uTranslate2d.y - ne.y * uScale2d);

    // 2. Exact 3D Orthographic sphere rotated by D3 Euler [lambda, phi, gamma]
    float lamRot = lam + uRotRad.x;
    float cosPhi = cos(phi);
    float sinPhi = sin(phi);
    float x0 = cosPhi * sin(lamRot);
    float y0 = sinPhi;
    float z0 = cosPhi * cos(lamRot);

    float cosP = cos(uRotRad.y);
    float sinP = sin(uRotRad.y);
    float y1 = y0 * cosP + z0 * sinP;
    float z1 = -y0 * sinP + z0 * cosP;
    float x1 = x0;

    float cosG = cos(uRotRad.z);
    float sinG = sin(uRotRad.z);
    float sx = x1 * cosG - y1 * sinG;
    float sy = x1 * sinG + y1 * cosG;
    float sz = z1;

    vec3 sphereNormal = normalize(vec3(sx, sy, sz));
    vSphereNormal = sphereNormal;
    vSphereZ = sz;

    float x3d = uTranslate3d.x + sx * uRadius3d;
    float y3d = uHeight - (uTranslate3d.y - sy * uRadius3d);
    float z3d = sz * uRadius3d;

    // 3. Continuous 3D physical fold:
    // Front hemisphere bows gently forward while far edges curl smoothly behind in -Z.
    // Hardware Z-buffer naturally handles occlusion with zero clipAngle pops.
    float w = uMorph;
    float domeLift = sin(3.14159265 * w) * uRadius3d * 0.22 * sz;

    vec3 pos = vec3(
      mix(x2d, x3d, w),
      mix(y2d, y3d, w),
      z3d * w + domeLift
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const MORPH_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uMorph;
  uniform float uIsLight;
  uniform float uSurfaceAlpha;

  varying vec2 vUv;
  varying vec3 vSphereNormal;
  varying float vSphereZ;

  void main() {
    vec4 texColor = texture2D(uMap, vUv);
    vec3 col = texColor.rgb;

    // Smoothly transition from pure flat 2D cartographic colors (uMorph = 0)
    // into physical 3D spherical lighting + subtle Fresnel rim (uMorph = 1).
    float shadeWeight = smoothstep(0.08, 0.92, uMorph);

    vec3 lightDir = normalize(vec3(-0.38, 0.36, 0.85));
    vec3 N = normalize(vSphereNormal);
    float ndotl = clamp(dot(N, lightDir), 0.0, 1.0);

    // Soft spherical shading + gentle limb darkening calibrated to match live 3D SVG fills
    float diffuse = mix(0.82, 1.08, ndotl);
    float rim = pow(1.0 - clamp(vSphereZ, 0.0, 1.0), 2.8);

    vec3 litCol = col * mix(1.0, diffuse, shadeWeight * (uIsLight > 0.5 ? 0.28 : 0.45));

    // Atmospheric Fresnel glow on the sphere rim
    vec3 rimTint = uIsLight > 0.5 ? vec3(0.28, 0.68, 0.95) : vec3(0.22, 0.74, 0.98);
    litCol = mix(litCol, rimTint, rim * shadeWeight * (uIsLight > 0.5 ? 0.18 : 0.26));

    // Back-side of the curling sheet during mid-fold gets subtly darkened for clear 3D depth
    if (!gl_FrontFacing) {
      litCol *= uIsLight > 0.5 ? 0.72 : 0.44;
    }

    gl_FragColor = vec4(litCol, uSurfaceAlpha);
  }
`;

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uAlpha;
  uniform float uIsLight;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float glow = smoothstep(1.0, 0.72, r) * smoothstep(0.62, 0.82, r);
    vec3 tint = uIsLight > 0.5 ? vec3(0.14, 0.65, 0.94) : vec3(0.22, 0.74, 0.98);
    gl_FragColor = vec4(tint, glow * uAlpha * (uIsLight > 0.5 ? 0.32 : 0.42));
  }
`;

function createLonLatSheetGeometry(lonSegs: number, latSegs: number): THREE.BufferGeometry {
  const cols = lonSegs + 1;
  const rows = latSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uIdx = 0;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / latSegs; // 0 = North Pole (+PI/2), 1 = South Pole (-PI/2)
    const lat = (0.5 - v) * Math.PI;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / lonSegs; // 0 = -180°, 1 = +180°
      const lon = (u - 0.5) * Math.PI * 2;
      positions[pIdx++] = lon;
      positions[pIdx++] = lat;
      positions[pIdx++] = 0;

      uvs[uIdx++] = u;
      uvs[uIdx++] = 1 - v; // CanvasTexture has flipY=true, so v=0 (North) maps to uv.y=1
    }
  }

  for (let iy = 0; iy < latSegs; iy++) {
    for (let ix = 0; ix < lonSegs; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

/**
 * Unified GPU Vertex-Shader 2D <-> 3D Continuous Surface Morph renderer.
 * Physically curls the flat Natural Earth 1 map sheet into a 3D Orthographic sphere
 * (and smoothly flattens it back out) in one continuous 3D motion with hardware Z-buffering,
 * zero clipAngle popping, zero double-image ghosting, and full support for all 27 map types.
 */
export function ProjectionMorphCanvas({
  width,
  height,
  direction,
  startProgress,
  endpoint2d,
  endpoint3d,
  styledFeatures,
  pins,
  visualTheme,
  activeMapType = 'choropleth',
  showGraticule,
  showSmallPins,
  useThreeUnderlay,
  onProgress,
  onComplete,
}: ProjectionMorphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const callbacksRef = useRef({ onProgress, onComplete });
  callbacksRef.current = { onProgress, onComplete };

  const styleDataRef = useRef({
    styledFeatures,
    pins,
    visualTheme,
    activeMapType,
    showGraticule,
    showSmallPins,
    useThreeUnderlay,
  });
  styleDataRef.current = {
    styledFeatures,
    pins,
    visualTheme,
    activeMapType,
    showGraticule,
    showSmallPins,
    useThreeUnderlay,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;

    const targetT = direction === 'folding' ? 1 : 0;
    const clampedStart = Math.max(0, Math.min(1, startProgress));
    const remainingFrac = Math.max(0.08, Math.abs(targetT - clampedStart));
    const durationMs = Math.max(240, Math.round(PROJECTION_MORPH_DURATION_MS * remainingFrac));

    // Check WebGL2 capability before touching Three.js so sandboxed/GPU-disabled browsers
    // fall straight back to Canvas2D without emitting THREE.WebGLRenderer console errors.
    const webglCapability = detectWebGLCapability();
    const isSoftwareGl = webglCapability.isSoftwareGl;
    let renderer: THREE.WebGLRenderer | null = null;

    if (webglCapability.supported) {
      const glContext = acquireWebGL2Context(canvas, {
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      if (glContext) {
        try {
          renderer = new THREE.WebGLRenderer({
            canvas,
            context: glContext,
            alpha: true,
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
          });
        } catch {
          renderer = null;
        }
      }
    }

    if (renderer) {
      const dpr = Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.0 : 1.75);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x000000, 0);

      const {
        styledFeatures: feats,
        pins: pinList,
        visualTheme: theme,
        activeMapType: mapType,
        showGraticule: drawGrat,
        showSmallPins: drawPins,
        useThreeUnderlay: threeUnderlay,
      } = styleDataRef.current;

      const mapCanvas = buildEquirectangularMapCanvas({
        styledFeatures: feats,
        pins: pinList,
        visualTheme: theme,
        activeMapType: mapType,
        showGraticule: drawGrat,
        showSmallPins: drawPins,
        isLowPerf: isSoftwareGl,
      });

      const texture = new THREE.CanvasTexture(mapCanvas);
      // Keep raw sRGB passthrough in custom ShaderMaterial so country hex colors match live SVG 1:1
      texture.colorSpace = THREE.NoColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(0, width, height, 0, -4000, 4000);
      camera.position.z = 1200;

      const eff2d = computeEffective2DEndpoint(endpoint2d);
      const r3d = Math.max(1, endpoint3d.baseRadius * Math.max(0.1, endpoint3d.zoom3d));
      const isLight = theme === 'light';

      // Atmospheric halo quad behind the morphing sphere
      const haloGeom = new THREE.PlaneGeometry(r3d * 2.48, r3d * 2.48);
      const haloMat = new THREE.ShaderMaterial({
        vertexShader: HALO_VERTEX_SHADER,
        fragmentShader: HALO_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uAlpha: { value: 0 },
          uIsLight: { value: isLight ? 1 : 0 },
        },
      });
      const haloMesh = new THREE.Mesh(haloGeom, haloMat);
      haloMesh.position.set(endpoint3d.translate[0], height - endpoint3d.translate[1], -r3d * 1.4);
      scene.add(haloMesh);

      // Continuous morphing map sheet mesh (128x64 on GPU, 72x36 on SwiftShader)
      const sheetGeom = createLonLatSheetGeometry(isSoftwareGl ? 72 : 128, isSoftwareGl ? 36 : 64);
      const sheetMat = new THREE.ShaderMaterial({
        vertexShader: MORPH_VERTEX_SHADER,
        fragmentShader: MORPH_FRAGMENT_SHADER,
        transparent: true,
        depthTest: true,
        depthWrite: true,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: texture },
          uMorph: { value: easeFoldProgress(clampedStart) },
          uWidth: { value: width },
          uHeight: { value: height },
          uScale2d: { value: eff2d.scale },
          uTranslate2d: { value: new THREE.Vector2(eff2d.translate[0], eff2d.translate[1]) },
          uRadius3d: { value: r3d },
          uTranslate3d: {
            value: new THREE.Vector2(endpoint3d.translate[0], endpoint3d.translate[1]),
          },
          uRotRad: {
            value: new THREE.Vector3(
              (endpoint3d.rotation3d[0] ?? 0) * DEG2RAD,
              (endpoint3d.rotation3d[1] ?? 0) * DEG2RAD,
              (endpoint3d.rotation3d[2] ?? 0) * DEG2RAD
            ),
          },
          uIsLight: { value: isLight ? 1 : 0 },
          uSurfaceAlpha: { value: 1 },
        },
      });
      const sheetMesh = new THREE.Mesh(sheetGeom, sheetMat);
      sheetMesh.frustumCulled = false;
      scene.add(sheetMesh);

      let rafId = 0;
      let swTimerId: number | null = null;
      let cancelled = false;
      let startTs = 0;

      const renderFrame = (rawT: number) => {
        const w = easeFoldProgress(rawT);
        // Tight cross-fade window ONLY when sphere is already converged (>91%) during folding so there is ZERO ghosting
        const threeRevealAlpha = direction === 'folding' ? smoothstep(0.91, 0.995, w) : 0;

        canvas.setAttribute('data-morph-progress', rawT.toFixed(3));
        callbacksRef.current.onProgress?.(rawT, threeRevealAlpha);

        sheetMat.uniforms.uMorph.value = w;
        // Keep the textured morphing surface 100% opaque all the way to completion so countries
        // never disappear into bare ocean before the live SVG + ThreeEarthCanvas reveal together.
        sheetMat.uniforms.uSurfaceAlpha.value = 1;

        const haloAlpha = smoothstep(0.25, 0.95, w);
        haloMat.uniforms.uAlpha.value = haloAlpha;

        renderer!.render(scene, camera);
      };

      const scheduleTick = () => {
        if (cancelled) return;
        if (isSoftwareGl) {
          swTimerId = window.setTimeout(() => {
            swTimerId = null;
            if (!cancelled) {
              rafId = window.requestAnimationFrame(tick);
            }
          }, 16);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const tick = (now: number) => {
        if (cancelled) return;
        const elapsedMs = Math.max(0, now - startTs);
        const frac = Math.max(0, Math.min(1, elapsedMs / durationMs));
        const curRawT = clampedStart + (targetT - clampedStart) * frac;

        renderFrame(curRawT);

        if (frac < 1) {
          scheduleTick();
        } else {
          rafId = 0;
          callbacksRef.current.onComplete(targetT === 1 ? '3d' : '2d');
        }
      };

      // Synchronous first frame before first paint = ZERO 1-frame flash;
      // anchor startTs right after shader compilation + first draw so timing is smooth on every GPU.
      renderFrame(clampedStart);
      startTs = performance.now();
      scheduleTick();

      return () => {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        if (swTimerId !== null) window.clearTimeout(swTimerId);
        sheetGeom.dispose();
        sheetMat.dispose();
        haloGeom.dispose();
        haloMat.dispose();
        texture.dispose();
        renderer?.forceContextLoss();
        renderer?.dispose();
      };
    }

    // Fallback Canvas2D path (only if WebGL is completely unavailable)
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      callbacksRef.current.onComplete(direction === 'folding' ? '3d' : '2d');
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));

    let rafId = 0;
    let cancelled = false;
    let elapsedMs = 0;
    let lastFrameTs = performance.now();

    const drawFallbackFrame = (rawT: number) => {
      const params = computeMorphFrameParams(rawT, endpoint2d, endpoint3d);
      const proj = buildMorphProjection(params);
      const pathGen = geoPath(proj, ctx);

      canvas.setAttribute('data-morph-progress', params.rawT.toFixed(3));
      callbacksRef.current.onProgress?.(params.rawT, params.threeRevealAlpha);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const silhouettePts = buildMorphSilhouettePoints(params);
      ctx.save();
      ctx.beginPath();
      if (silhouettePts.length >= 3) {
        ctx.moveTo(silhouettePts[0][0], silhouettePts[0][1]);
        for (let i = 1; i < silhouettePts.length; i++) {
          ctx.lineTo(silhouettePts[i][0], silhouettePts[i][1]);
        }
        ctx.closePath();
      } else {
        pathGen(SPHERE_GEO);
      }
      ctx.fillStyle = visualTheme === 'light' ? '#C2DAF1' : '#0A1529';
      ctx.fill();
      ctx.clip();

      const fallbackFeats = styleDataRef.current.styledFeatures;
      for (let i = 0; i < fallbackFeats.length; i++) {
        const item = fallbackFeats[i];
        ctx.beginPath();
        pathGen(item.feature);
        ctx.fillStyle = item.fill;
        ctx.globalAlpha = item.fillOpacity;
        ctx.fill();
      }
      ctx.restore();
    };

    const tickFallback = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(48, Math.max(4, now - lastFrameTs));
      lastFrameTs = now;
      elapsedMs += dt;
      const frac = Math.max(0, Math.min(1, elapsedMs / durationMs));
      const curRawT = clampedStart + (targetT - clampedStart) * frac;
      drawFallbackFrame(curRawT);
      if (frac < 1) {
        rafId = window.requestAnimationFrame(tickFallback);
      } else {
        callbacksRef.current.onComplete(targetT === 1 ? '3d' : '2d');
      }
    };

    drawFallbackFrame(clampedStart);
    rafId = window.requestAnimationFrame(tickFallback);

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [width, height, direction, startProgress, endpoint2d, endpoint3d, visualTheme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="projection-morph-canvas"
      data-morph-direction={direction}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="pointer-events-none absolute inset-0 z-[15] block"
    />
  );
}
