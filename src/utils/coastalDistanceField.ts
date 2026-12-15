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
  /** High-precision IEEE 754 Half-Float RGBA texels (eliminates 8-bit contour staircasing). */
  rgbaHalfFloat: Uint16Array;
}

const INF_SQ = 1e12;
const INF_DIST = 1e6;

/**
 * Exact O(n) 1D Squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher
 * lower envelope of parabolas). Zero heap allocations per call.
 */
function edt1D(
  f: Float32Array,
  d: Float32Array,
  v: Int32Array,
  z: Float32Array,
  n: number
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -1e18;
  z[1] = 1e18;

  for (let q = 1; q < n; q++) {
    const fq = f[q];
    if (fq >= 1e11) continue;

    while (k >= 0) {
      const vk = v[k];
      const fvk = f[vk];
      if (fvk >= 1e11) {
        k--;
        continue;
      }
      const s = (fq + q * q - (fvk + vk * vk)) / (2 * (q - vk));
      if (s <= z[k]) {
        k--;
      } else {
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = 1e18;
        break;
      }
    }

    if (k < 0) {
      k = 0;
      v[0] = q;
      z[0] = -1e18;
      z[1] = 1e18;
    }
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const vk = v[k];
    const fvk = f[vk];
    if (fvk >= 1e11) {
      d[q] = INF_SQ;
    } else {
      const diff = q - vk;
      d[q] = diff * diff + fvk;
    }
  }
}

/**
 * Exact 2D Separable Euclidean Distance Transform with latitude-corrected horizontal
 * pixel spacing and full periodic wrap-around across the ±180° antimeridian.
 * Produces perfectly circular/curved iso-distance contours instead of octagonal Chamfer facets.
 */
function computeExactEuclideanDistance(
  landMask: Uint8Array,
  seedIsLand: boolean,
  width: number,
  height: number,
  dxRow: Float32Array
): Float32Array {
  const size = width * height;
  const vertSq = new Float32Array(size);
  const dist = new Float32Array(size);

  // Pass 1: Vertical 1D squared EDT along each meridian column
  const colIn = new Float32Array(height);
  const colOut = new Float32Array(height);
  const colV = new Int32Array(height);
  const colZ = new Float32Array(height + 1);

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      const isLand = landMask[y * width + x] > 0;
      colIn[y] = isLand === seedIsLand ? 0 : INF_SQ;
    }
    edt1D(colIn, colOut, colV, colZ, height);
    for (let y = 0; y < height; y++) {
      vertSq[y * width + x] = colOut[y];
    }
  }

  // Pass 2: Horizontal 1D squared EDT along each latitude row with full ±180° periodic wrap
  const pad = Math.ceil(width * 0.5);
  const paddedLen = width + pad * 2;
  const rowIn = new Float32Array(paddedLen);
  const rowOut = new Float32Array(paddedLen);
  const rowV = new Int32Array(paddedLen);
  const rowZ = new Float32Array(paddedLen + 1);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    const dx = dxRow[y];
    const invDxSq = 1 / (dx * dx);

    for (let i = 0; i < paddedLen; i++) {
      let srcX = i - pad;
      if (srcX < 0) srcX += width;
      else if (srcX >= width) srcX -= width;
      const vsq = vertSq[rowOffset + srcX];
      rowIn[i] = vsq >= 1e11 ? INF_SQ : vsq * invDxSq;
    }

    edt1D(rowIn, rowOut, rowV, rowZ, paddedLen);

    for (let x = 0; x < width; x++) {
      const sq = rowOut[x + pad];
      dist[rowOffset + x] = sq >= 1e11 ? INF_DIST : dx * Math.sqrt(sq);
    }
  }

  return dist;
}

/**
 * Separable latitude-isotropic Gaussian approximation (multi-pass sliding-window box blur)
 * using row-major memory traversal (L1-cache friendly) with seamless horizontal wrap-around
 * across ±180° longitude. Rounds away coastal jaggedness and sharp medial-axis corners.
 */
function gaussianSmoothPeriodic(
  src: Float32Array,
  width: number,
  height: number,
  dxRow: Float32Array,
  radiusPx: number,
  passes = 2
): Float32Array {
  const size = width * height;
  const out = new Float32Array(src);
  if (radiusPx <= 0 || width < 4 || height < 4) {
    return out;
  }

  const tmp = new Float32Array(size);
  const colSum = new Float32Array(width);
  const maxRx = Math.max(1, Math.floor(width / 4));
  const ry = Math.min(Math.max(1, Math.round(radiusPx)), Math.floor(height / 3));
  const invSpanY = 1 / (ry * 2 + 1);

  for (let pass = 0; pass < passes; pass++) {
    // Horizontal pass (periodic wrap-around, latitude-scaled for isotropic circular smoothing on sphere)
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      const rx = Math.min(maxRx, Math.max(1, Math.round(radiusPx / dxRow[y])));
      const invSpan = 1 / (rx * 2 + 1);

      let acc = 0;
      for (let k = -rx; k <= rx; k++) {
        let sx = k;
        while (sx < 0) sx += width;
        while (sx >= width) sx -= width;
        acc += out[rowOffset + sx];
      }

      for (let x = 0; x < width; x++) {
        tmp[rowOffset + x] = acc * invSpan;
        let removeX = x - rx;
        if (removeX < 0) removeX += width;
        let addX = x + rx + 1;
        if (addX >= width) addX -= width;
        acc += out[rowOffset + addX] - out[rowOffset + removeX];
      }
    }

    // Row-major vertical sliding-window pass (sequential cache access, clamped at poles)
    colSum.fill(0);
    for (let k = -ry; k <= ry; k++) {
      const sy = k < 0 ? 0 : k >= height ? height - 1 : k;
      const srcOff = sy * width;
      for (let x = 0; x < width; x++) {
        colSum[x] += tmp[srcOff + x];
      }
    }

    for (let y = 0; y < height; y++) {
      const dstOff = y * width;
      for (let x = 0; x < width; x++) {
        out[dstOff + x] = colSum[x] * invSpanY;
      }
      const removeY = y - ry < 0 ? 0 : y - ry;
      const addY = y + ry + 1 >= height ? height - 1 : y + ry + 1;
      const remOff = removeY * width;
      const addOff = addY * width;
      for (let x = 0; x < width; x++) {
        colSum[x] += tmp[addOff + x] - tmp[remOff + x];
      }
    }
  }

  return out;
}

const HALF_BYTE_LUT = (() => {
  const lut = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = THREE.DataUtils.toHalfFloat(i / 255);
  }
  return lut;
})();

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes a latitude-aware Exact Euclidean Signed-Distance Field with multi-scale
 * isotropic Gaussian smoothing from every ocean pixel to its nearest shoreline, with
 * full horizontal wrap-around across the ±180° antimeridian.
 *
 * Output channels per pixel (RGBA Uint8 & IEEE-754 Half-Float Uint16):
 * - R: smoothed normalized geodesic distance to nearest coastline (0 = beach/land, 1 = deep ocean)
 * - G: anti-aliased ocean mask (0 = land, 1 = open water)
 * - B: near-shore shoaling envelope (1 right off the beach, smooth exponential decay offshore)
 * - A: 1
 */
export function buildCoastalDistanceField(
  landMask: Uint8Array,
  width: number,
  height: number,
  waterAlpha?: Uint8Array,
  maxDistPxOverride?: number
): CoastalDistanceFieldResult {
  const size = width * height;

  // Precompute latitude-corrected horizontal pixel step weights
  // so shore contours maintain uniform geodesic spacing toward high latitudes.
  const dxRow = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    const latRad = (0.5 - (y + 0.5) / height) * Math.PI;
    dxRow[y] = Math.max(0.18, Math.cos(latRad));
  }

  // Exact Euclidean distance to coastline (eliminates octagonal Chamfer corners & straight facets)
  const oceanDist = computeExactEuclideanDistance(landMask, true, width, height, dxRow);

  // Max distance spans ~18% of pole-to-pole height (~3,600 km), covering Point Nemo cleanly.
  const maxDistPx = maxDistPxOverride ?? Math.max(24, height * 0.18);
  const shoalScale = Math.max(6, maxDistPx * 0.17);

  let smoothDist: Float32Array;

  if (height >= 64) {
    // True Signed Distance Field (+oceanDist in water, -landDist on land) allows smooth
    // multi-scale Gaussian diffusion across the shoreline without kinks or flat beach shelves.
    const landDist = computeExactEuclideanDistance(landMask, false, width, height, dxRow);
    const negClamp = Math.max(4, maxDistPx * 0.28);
    const posClamp = maxDistPx * 1.18;
    const signedField = new Float32Array(size);

    for (let i = 0; i < size; i++) {
      signedField[i] =
        landMask[i] > 0
          ? -Math.min(landDist[i], negClamp)
          : Math.min(oceanDist[i], posClamp);
    }

    // Distance-progressive incremental Gaussian cascade:
    // - Near shore: gently rounds jagged coastline pixels & sharp rocky headlands
    // - Mid shelf: melts away V-shaped medial-axis corners in bays, gulfs & straits
    // - Deep ocean: sweeps swells into wide, graceful, rounded oceanic fronts
    const scale = height / 512;
    const rNear = Math.max(1, Math.round(2.5 * scale));
    const rMid = Math.max(2, Math.round(7.0 * scale));
    const rFar = Math.max(4, Math.round(14.5 * scale));

    const nearBuf = gaussianSmoothPeriodic(signedField, width, height, dxRow, rNear, 2);
    const midBuf = gaussianSmoothPeriodic(nearBuf, width, height, dxRow, rMid, 2);
    const farBuf = gaussianSmoothPeriodic(midBuf, width, height, dxRow, rFar, 2);

    smoothDist = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      if (landMask[i] > 0) {
        smoothDist[i] = 0;
        continue;
      }
      // Evaluate blend factors on already-smoothed nearBuf so transitions never re-introduce creases
      const guide = Math.max(0, nearBuf[i]);
      const tMid = smoothstep01(maxDistPx * 0.028, maxDistPx * 0.19, guide);
      const tFar = smoothstep01(maxDistPx * 0.13, maxDistPx * 0.48, guide);
      const blendedMid = nearBuf[i] + (midBuf[i] - nearBuf[i]) * tMid;
      const blended = blendedMid + (farBuf[i] - blendedMid) * tFar;
      smoothDist[i] = Math.max(0, blended);
    }
  } else {
    smoothDist = oceanDist;
  }

  const rgba = new Uint8Array(size * 4);
  const rgbaHalfFloat = new Uint16Array(size * 4);
  const halfOne = HALF_BYTE_LUT[255];

  for (let i = 0; i < size; i++) {
    const isLand = landMask[i] > 0;
    const oceanByte = waterAlpha ? waterAlpha[i] : isLand ? 0 : 255;
    const p = i * 4;

    if (isLand) {
      rgba[p] = 0;
      rgba[p + 1] = oceanByte;
      rgba[p + 2] = 0;
      rgba[p + 3] = 255;

      rgbaHalfFloat[p] = 0;
      rgbaHalfFloat[p + 1] = HALF_BYTE_LUT[oceanByte];
      rgbaHalfFloat[p + 2] = 0;
      rgbaHalfFloat[p + 3] = halfOne;
      continue;
    }

    const d = Math.min(smoothDist[i], maxDistPx);
    const normDist = Math.max(0, Math.min(1, d / maxDistPx));
    const shoalVal = Math.max(0, Math.min(1, Math.exp(-d / shoalScale)));

    rgba[p] = Math.round(normDist * 255);
    rgba[p + 1] = oceanByte;
    rgba[p + 2] = Math.round(shoalVal * 255);
    rgba[p + 3] = 255;

    rgbaHalfFloat[p] = THREE.DataUtils.toHalfFloat(normDist);
    rgbaHalfFloat[p + 1] = HALF_BYTE_LUT[oceanByte];
    rgbaHalfFloat[p + 2] = THREE.DataUtils.toHalfFloat(shoalVal);
    rgbaHalfFloat[p + 3] = halfOne;
  }

  return {
    width,
    height,
    maxDistPx,
    distances: smoothDist,
    rgba,
    rgbaHalfFloat,
  };
}

const coastalSdfHalfFloatCache = new Map<string, Uint16Array>();

/**
 * Rasterizes the exact 50m GeoJSON world coastlines into an equirectangular
 * shoreline Signed-Distance-Field Half-Float DataTexture aligned 1:1 with Three.js SphereGeometry UVs.
 * Caches the computed Half-Float RGBA texels so toggling between 2D and 3D never recomputes the EDT.
 */
export function createCoastalSdfTexture(
  features: FeatureCollection<Geometry, WorldFeatureProperties>,
  width = 1024,
  height = 512
): THREE.DataTexture | null {
  if (typeof document === 'undefined' || !features?.features?.length) {
    return null;
  }

  const cacheKey = `${features.features.length}:${width}x${height}:hf2`;
  let rgbaHalfFloat = coastalSdfHalfFloatCache.get(cacheKey);

  if (!rgbaHalfFloat) {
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
    ctx.lineWidth = 0.7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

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
    rgbaHalfFloat = field.rgbaHalfFloat;
    coastalSdfHalfFloatCache.set(cacheKey, rgbaHalfFloat);
  }

  const texture = new THREE.DataTexture(
    rgbaHalfFloat,
    width,
    height,
    THREE.RGBAFormat,
    THREE.HalfFloatType
  );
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
