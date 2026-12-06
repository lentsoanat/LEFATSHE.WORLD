import { useEffect, useRef, useState } from 'react';
import { geoNaturalEarth1 } from 'd3-geo';
import { CONTINENT_BY_ID, isContinentId } from '../data/continents';
import type { ProjectionMode, RegionFocus } from '../types/atlas';

const BLUE_MARBLE_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const DEFAULT_GLOBAL_CENTER: [number, number] = [12, 12];

interface EarthTextureData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

let cachedTexture: EarthTextureData | null = null;
let texturePromise: Promise<EarthTextureData> | null = null;

function loadBlueMarbleTexture(): Promise<EarthTextureData> {
  if (cachedTexture) return Promise.resolve(cachedTexture);
  if (texturePromise) return texturePromise;

  texturePromise = new Promise<EarthTextureData>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const targetW = Math.min(1600, img.naturalWidth || 1600);
        const targetH = Math.min(800, img.naturalHeight || 800);
        const off = document.createElement('canvas');
        off.width = targetW;
        off.height = targetH;
        const ctx = off.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const imageData = ctx.getImageData(0, 0, targetW, targetH);
        cachedTexture = {
          data: imageData.data,
          width: targetW,
          height: targetH,
        };
        resolve(cachedTexture);
      } catch (err) {
        texturePromise = null;
        reject(err);
      }
    };
    img.onerror = () => {
      texturePromise = null;
      reject(new Error('Unable to load NASA Blue Marble texture'));
    };
    img.src = BLUE_MARBLE_URL;
  });

  return texturePromise;
}

interface PhotorealEarthCanvasProps {
  width: number;
  height: number;
  projectionMode: ProjectionMode;
  regionFocus: RegionFocus;
  pan2d: { x: number; y: number };
  zoom2d: number;
  rotation3d: [number, number, number];
  zoom3d: number;
  isDragging: boolean;
}

export function PhotorealEarthCanvas({
  width,
  height,
  projectionMode,
  regionFocus,
  pan2d,
  zoom2d,
  rotation3d,
  zoom3d,
  isDragging,
}: PhotorealEarthCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sphereBufRef = useRef<HTMLCanvasElement | null>(null);
  const [texture, setTexture] = useState<EarthTextureData | null>(cachedTexture);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    cachedTexture ? 'ready' : 'loading'
  );

  useEffect(() => {
    if (cachedTexture) {
      setTexture(cachedTexture);
      setStatus('ready');
      return;
    }
    let alive = true;
    loadBlueMarbleTexture()
      .then((tex) => {
        if (!alive) return;
        setTexture(tex);
        setStatus('ready');
      })
      .catch(() => {
        if (!alive) return;
        setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, []);

  // 2D Natural Earth satellite projection — renders once per (width, height, regionFocus),
  // then pans/zooms at 120fps via CSS transform locked 1:1 with the SVG layer.
  useEffect(() => {
    if (projectionMode !== '2d' || !texture || width <= 0 || height <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sampleScale = Math.min(1, 780 / Math.max(width, height));
    const sw = Math.max(120, Math.round(width * sampleScale));
    const sh = Math.max(80, Math.round(height * sampleScale));

    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;

    const imgData = offCtx.createImageData(sw, sh);
    const out = imgData.data;
    const texData = texture.data;
    const texW = texture.width;
    const texH = texture.height;

    const continentMeta = isContinentId(regionFocus) ? CONTINENT_BY_ID[regionFocus] : null;
    const baseScale = continentMeta
      ? Math.min(width, height) * continentMeta.scale2dFactor
      : Math.min(width / 5.4, height / 2.85);

    const proj = geoNaturalEarth1()
      .center(continentMeta ? continentMeta.center2d : DEFAULT_GLOBAL_CENTER)
      .scale(baseScale)
      .translate([width * 0.52, height * 0.51]);

    const invScaleX = width / sw;
    const invScaleY = height / sh;

    for (let y = 0; y < sh; y++) {
      const sy = (y + 0.5) * invScaleY;
      const rowOffset = y * sw * 4;
      for (let x = 0; x < sw; x++) {
        const sx = (x + 0.5) * invScaleX;
        const lonLat = proj.invert?.([sx, sy]);
        if (
          !lonLat ||
          !Number.isFinite(lonLat[0]) ||
          !Number.isFinite(lonLat[1]) ||
          lonLat[0] < -180 ||
          lonLat[0] > 180 ||
          lonLat[1] < -90 ||
          lonLat[1] > 90
        ) {
          continue;
        }
        const check = proj(lonLat);
        if (!check || Math.abs(check[0] - sx) > 3 || Math.abs(check[1] - sy) > 3) {
          continue;
        }

        let u = (lonLat[0] + 180) / 360;
        if (u < 0) u += 1;
        else if (u >= 1) u -= 1;
        const v = Math.max(0, Math.min(0.9999, (90 - lonLat[1]) / 180));

        const tx = Math.floor(u * (texW - 1));
        const ty = Math.floor(v * (texH - 1));
        const ti = (ty * texW + tx) * 4;
        const oi = rowOffset + x * 4;

        // Subtle atmospheric contrast lift for satellite clarity
        out[oi] = Math.min(255, Math.round(texData[ti] * 1.06));
        out[oi + 1] = Math.min(255, Math.round(texData[ti + 1] * 1.07));
        out[oi + 2] = Math.min(255, Math.round(texData[ti + 2] * 1.09));
        out[oi + 3] = 255;
      }
    }

    offCtx.putImageData(imgData, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [projectionMode, regionFocus, texture, width, height]);

  // 3D Orthographic Globe photorealistic sphere projection with directional solar lighting & Rayleigh rim glow
  useEffect(() => {
    if (projectionMode !== '3d' || !texture || width <= 0 || height <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cx = width * 0.5;
    const cy = height * 0.5 * 1.01;
    const R = Math.min(width, height) * 0.4 * zoom3d;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Outer Rayleigh atmospheric halo around the orbital globe
    const haloGrad = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.14);
    haloGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    haloGrad.addColorStop(0.45, 'rgba(37, 99, 235, 0.14)');
    haloGrad.addColorStop(1, 'rgba(3, 7, 18, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.14, 0, Math.PI * 2);
    ctx.fill();

    // Render textured lit sphere into reusable compact square buffer
    const bufSize = isDragging ? 260 : 380;
    let off = sphereBufRef.current;
    if (!off) {
      off = document.createElement('canvas');
      sphereBufRef.current = off;
    }
    if (off.width !== bufSize || off.height !== bufSize) {
      off.width = bufSize;
      off.height = bufSize;
    }
    const offCtx = off.getContext('2d');
    if (!offCtx) return;

    const imgData = offCtx.createImageData(bufSize, bufSize);
    const out = imgData.data;
    const texData = texture.data;
    const texW = texture.width;
    const texH = texture.height;

    const lambda0 = -rotation3d[0] * DEG2RAD;
    const phi0 = -rotation3d[1] * DEG2RAD;
    const cosPhi0 = Math.cos(phi0);
    const sinPhi0 = Math.sin(phi0);

    // Upper-left orbital sun direction (normalized)
    const lx = -0.34;
    const ly = 0.32;
    const lz = 0.884;
    // Specular half-vector between viewer (0,0,1) and sun
    const hx = lx * 0.5;
    const hy = ly * 0.5;
    const hz = (lz + 1) * 0.5;
    const hLen = Math.hypot(hx, hy, hz) || 1;
    const nhx = hx / hLen;
    const nhy = hy / hLen;
    const nhz = hz / hLen;

    const half = bufSize * 0.5;
    const invHalf = 1 / half;

    for (let y = 0; y < bufSize; y++) {
      const ny = -(y + 0.5 - half) * invHalf; // North up
      const ny2 = ny * ny;
      const rowOffset = y * bufSize * 4;
      for (let x = 0; x < bufSize; x++) {
        const nx = (x + 0.5 - half) * invHalf;
        const rho2 = nx * nx + ny2;
        if (rho2 > 1) continue;

        const nz = Math.sqrt(1 - rho2);

        // Inverse orthographic projection locked to d3.geoOrthographic().rotate([lambda, phi, 0])
        let sinLat = ny * cosPhi0 + nz * sinPhi0;
        if (sinLat > 1) sinLat = 1;
        else if (sinLat < -1) sinLat = -1;
        const latDeg = Math.asin(sinLat) * RAD2DEG;
        const lonRad = lambda0 + Math.atan2(nx, nz * cosPhi0 - ny * sinPhi0);
        let lonDeg = lonRad * RAD2DEG;
        lonDeg = ((lonDeg + 180) % 360 + 360) % 360 - 180;

        const u = (lonDeg + 180) / 360;
        const v = Math.max(0, Math.min(0.9999, (90 - latDeg) / 180));
        const tx = Math.floor(u * (texW - 1));
        const ty = Math.floor(v * (texH - 1));
        const ti = (ty * texW + tx) * 4;

        const r0 = texData[ti];
        const g0 = texData[ti + 1];
        const b0 = texData[ti + 2];

        // Directional solar Lambertian shading
        const ndotl = nx * lx + ny * ly + nz * lz;
        const diffuse = 0.34 + 0.78 * Math.max(0, ndotl);

        // Subtle solar glint on ocean pixels
        let spec = 0;
        if (b0 > r0 * 1.15 && b0 > g0 * 1.04) {
          const ndoth = Math.max(0, nx * nhx + ny * nhy + nz * nhz);
          if (ndoth > 0.72) {
            spec = Math.pow(ndoth, 18) * 42;
          }
        }

        // Rayleigh atmospheric limb scattering
        const rim = Math.pow(1 - nz, 2.75) * 0.52;
        const invRim = 1 - rim;

        const r = Math.min(255, Math.round((r0 * diffuse + spec) * invRim + 74 * rim));
        const g = Math.min(255, Math.round((g0 * diffuse + spec) * invRim + 168 * rim));
        const b = Math.min(255, Math.round((b0 * diffuse + spec * 1.1) * invRim + 250 * rim));

        // Soft anti-aliased edge on outermost pixel ring
        const edgeAlpha = rho2 > 0.982 ? Math.max(0, Math.min(255, Math.round(((1 - rho2) / 0.018) * 255))) : 255;

        const oi = rowOffset + x * 4;
        out[oi] = r;
        out[oi + 1] = g;
        out[oi + 2] = b;
        out[oi + 3] = edgeAlpha;
      }
    }

    offCtx.putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, cx - R, cy - R, R * 2, R * 2);
  }, [projectionMode, texture, width, height, rotation3d, zoom3d, isDragging]);

  const cssTransform2d =
    projectionMode === '2d'
      ? `translate(${width * 0.5 + pan2d.x}px, ${height * 0.5 + pan2d.y}px) scale(${zoom2d}) translate(${-width * 0.5}px, ${-height * 0.5}px)`
      : undefined;

  return (
    <div
      aria-hidden="true"
      data-testid="photoreal-earth-layer"
      data-status={status}
      className="pointer-events-none absolute inset-0 z-[2] overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        style={{
          width: `${width}px`,
          height: `${height}px`,
          transform: cssTransform2d,
          transformOrigin: '0 0',
          willChange: projectionMode === '2d' ? 'transform' : undefined,
        }}
        className="block"
      />
    </div>
  );
}
