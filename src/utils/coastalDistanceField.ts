import * as THREE from 'three';
import * as d3 from 'd3-geo';
import type { FeatureCollection, Geometry } from 'geojson';
import type { WorldFeatureProperties } from '../services/dataService';

export interface CoastalDistanceFieldResult {
  width: number;
  height: number;
  maxDistPx: number;
  distances: Float32Array;
  rgba: Uint8Array;
}

/**
 * Computes a latitude-aware Chamfer Euclidean Distance Transform (EDT) from every
 * ocean pixel to its nearest shoreline, with full horizontal wrap-around across
 * the ±180° antimeridian.
 *
 * Output channels per pixel (RGBA Uint8):
 * - R: normalized geodesic distance to nearest coastline (0 = beach/land, 255 = deep ocean)
 * - G: anti-aliased ocean mask (0 = land, 255 = open water)
 * - B: near-shore shoaling envelope (255 right off the beach, exponential decay offshore)
 * - A: 255
 */
export function buildCoastalDistanceField(
  landMask: Uint8Array,
  width: number,
  height: number,
  waterAlpha?: Uint8Array,
  maxDistPxOverride?: number
): CoastalDistanceFieldResult {
  const size = width * height;
  const dist = new Float32Array(size);
  const INF = 1e6;

  for (let i = 0; i < size; i++) {
    dist[i] = landMask[i] > 0 ? 0 : INF;
  }

  // Precompute latitude-corrected horizontal & diagonal pixel step weights
  // so shore contours maintain uniform geodesic spacing toward high latitudes.
  const dxRow = new Float32Array(height);
  const diagRow = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    const latRad = (0.5 - (y + 0.5) / height) * Math.PI;
    const dx = Math.max(0.18, Math.cos(latRad));
    dxRow[y] = dx;
    diagRow[y] = Math.hypot(dx, 1.0);
  }

  // Two full forward+backward Chamfer passes with horizontal wrap-around guarantee
  // seamless contours across the ±180° Pacific antimeridian.
  for (let pass = 0; pass < 2; pass++) {
    // Forward pass (top-left to bottom-right)
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      const dx = dxRow[y];
      const diag = diagRow[y];
      const hasUp = y > 0;
      const upOffset = (y - 1) * width;

      for (let x = 0; x < width; x++) {
        const idx = rowOffset + x;
        let best = dist[idx];
        if (best === 0) continue;

        const leftX = x === 0 ? width - 1 : x - 1;
        const rightX = x === width - 1 ? 0 : x + 1;

        const dLeft = dist[rowOffset + leftX] + dx;
        if (dLeft < best) best = dLeft;

        if (hasUp) {
          const dUp = dist[upOffset + x] + 1.0;
          if (dUp < best) best = dUp;

          const dUpLeft = dist[upOffset + leftX] + diag;
          if (dUpLeft < best) best = dUpLeft;

          const dUpRight = dist[upOffset + rightX] + diag;
          if (dUpRight < best) best = dUpRight;
        }

        dist[idx] = best;
      }
    }

    // Backward pass (bottom-right to top-left)
    for (let y = height - 1; y >= 0; y--) {
      const rowOffset = y * width;
      const dx = dxRow[y];
      const diag = diagRow[y];
      const hasDown = y < height - 1;
      const downOffset = (y + 1) * width;

      for (let x = width - 1; x >= 0; x--) {
        const idx = rowOffset + x;
        let best = dist[idx];
        if (best === 0) continue;

        const leftX = x === 0 ? width - 1 : x - 1;
        const rightX = x === width - 1 ? 0 : x + 1;

        const dRight = dist[rowOffset + rightX] + dx;
        if (dRight < best) best = dRight;

        if (hasDown) {
          const dDown = dist[downOffset + x] + 1.0;
          if (dDown < best) best = dDown;

          const dDownRight = dist[downOffset + rightX] + diag;
          if (dDownRight < best) best = dDownRight;

          const dDownLeft = dist[downOffset + leftX] + diag;
          if (dDownLeft < best) best = dDownLeft;
        }

        dist[idx] = best;
      }
    }
  }

  // Max distance spans ~18% of pole-to-pole height (~3,600 km), covering Point Nemo cleanly.
  const maxDistPx = maxDistPxOverride ?? Math.max(24, height * 0.18);
  const shoalScale = Math.max(6, maxDistPx * 0.16);
  const rgba = new Uint8Array(size * 4);

  for (let i = 0; i < size; i++) {
    const isLand = landMask[i] > 0;
    const d = isLand ? 0 : Math.min(dist[i], maxDistPx);
    const normDist = d / maxDistPx;
    const oceanVal = waterAlpha ? waterAlpha[i] : isLand ? 0 : 255;
    const shoalVal = isLand ? 0 : Math.exp(-d / shoalScale);

    const p = i * 4;
    rgba[p] = Math.round(Math.max(0, Math.min(1, normDist)) * 255);
    rgba[p + 1] = oceanVal;
    rgba[p + 2] = Math.round(Math.max(0, Math.min(1, shoalVal)) * 255);
    rgba[p + 3] = 255;
  }

  return {
    width,
    height,
    maxDistPx,
    distances: dist,
    rgba,
  };
}

const coastalSdfByteCache = new Map<string, Uint8Array>();

/**
 * Rasterizes the exact 50m GeoJSON world coastlines into an equirectangular
 * shoreline Signed-Distance-Field DataTexture aligned 1:1 with Three.js SphereGeometry UVs.
 * Caches the computed RGBA bytes so toggling between 2D and 3D never recomputes the EDT.
 */
export function createCoastalSdfTexture(
  features: FeatureCollection<Geometry, WorldFeatureProperties>,
  width = 1024,
  height = 512
): THREE.DataTexture | null {
  if (typeof document === 'undefined' || !features?.features?.length) {
    return null;
  }

  const cacheKey = `${features.features.length}:${width}x${height}`;
  let rgba = coastalSdfByteCache.get(cacheKey);

  if (!rgba) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    const projection = d3
      .geoEquirectangular()
      .scale(width / (2 * Math.PI))
      .translate([width / 2, height / 2]);

    const path = d3.geoPath(projection, ctx);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.65;
    ctx.lineJoin = 'round';

    ctx.beginPath();
    path(features);
    ctx.fill();
    ctx.stroke();

    const imgData = ctx.getImageData(0, 0, width, height).data;
    const size = width * height;
    const landMask = new Uint8Array(size);
    const waterAlpha = new Uint8Array(size);

    for (let i = 0; i < size; i++) {
      const landLuminance = imgData[i * 4];
      landMask[i] = landLuminance > 118 ? 1 : 0;
      waterAlpha[i] = 255 - landLuminance;
    }

    const field = buildCoastalDistanceField(landMask, width, height, waterAlpha);
    rgba = field.rgba;
    coastalSdfByteCache.set(cacheKey, rgba);
  }

  const texture = new THREE.DataTexture(rgba, width, height, THREE.RGBAFormat);
  // Canvas row y=0 is North Pole (+90°); SphereGeometry uv.y=1 is North Pole -> flipY=true aligns 1:1.
  texture.flipY = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;

  return texture;
}
