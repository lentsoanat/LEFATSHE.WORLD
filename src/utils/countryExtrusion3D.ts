import type { Feature, Geometry, Position } from 'geojson';

/**
 * Pure 3D spherical country extrusion math for Three.js WebGL globe.
 * Converts a country's GeoJSON Polygon / MultiPolygon into:
 *  - Curved spherical extruded top cap triangles (with tangent-plane ear-clipping triangulation)
 *  - Vertical beveled cliff side walls connecting Earth surface (baseRadius) to lifted relief (topRadius)
 *  - Elevated border ring polylines for the glowing pulsing border ribbon & outer halo
 *
 * Uses the EXACT same lon/lat -> XYZ spherical coordinate convention as ThreeEarthCanvas:
 *   x = -r * cos(phi) * sin(theta)
 *   y =  r * cos(theta)
 *   z =  r * sin(phi) * sin(theta)
 * where phi = (lon + 180) * PI/180, theta = (90 - lat) * PI/180.
 */

const DEG2RAD = Math.PI / 180;

export interface ExtrudedCountryGeometryData {
  capPositions: Float32Array;
  capNormals: Float32Array;
  capIndices: Uint32Array;
  wallPositions: Float32Array;
  wallNormals: Float32Array;
  wallIndices: Uint32Array;
  borderRings: Float32Array[];
  centroidUnit: [number, number, number];
  polygonCount: number;
}

export function lonLatToSphereVec(
  lonDeg: number,
  latDeg: number,
  radius: number
): [number, number, number] {
  const phi = (lonDeg + 180) * DEG2RAD;
  const theta = (90 - latDeg) * DEG2RAD;
  const sinTheta = Math.sin(theta);
  return [
    -radius * Math.cos(phi) * sinTheta,
    radius * Math.cos(theta),
    radius * Math.sin(phi) * sinTheta,
  ];
}

function normalize3(v: [number, number, number]): [number, number, number] {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a: [number, number, number], b: [number, number, number]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function ringSignedArea2D(pts: Array<[number, number]>): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area * 0.5;
}

function pointInTriangle2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number
): boolean {
  const v0x = cx - ax;
  const v0y = cy - ay;
  const v1x = bx - ax;
  const v1y = by - ay;
  const v2x = px - ax;
  const v2y = py - ay;

  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;

  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-12) return false;
  const inv = 1 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= -1e-7 && v >= -1e-7 && u + v <= 1 + 1e-7;
}

/**
 * Pure deterministic ear-clipping triangulator for simple 2D polygons (CCW oriented).
 * Returns triangle index triples `[i0, i1, i2, ...]` referencing `pts`.
 */
export function triangulateRing2D(pts: Array<[number, number]>): number[] {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

  const indices: number[] = [];
  const area = ringSignedArea2D(pts);
  if (area >= 0) {
    for (let i = 0; i < n; i++) indices.push(i);
  } else {
    for (let i = n - 1; i >= 0; i--) indices.push(i);
  }

  const triangles: number[] = [];
  let guard = n * n * 2;
  let i = 0;

  while (indices.length > 3 && guard > 0) {
    guard--;
    const len = indices.length;
    const prevIdx = indices[(i - 1 + len) % len];
    const currIdx = indices[i % len];
    const nextIdx = indices[(i + 1) % len];

    const a = pts[prevIdx];
    const b = pts[currIdx];
    const c = pts[nextIdx];

    // Check convex ear (CCW cross > 0)
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross > 1e-10) {
      let containsAny = false;
      for (let j = 0; j < len; j++) {
        const testIdx = indices[j];
        if (testIdx === prevIdx || testIdx === currIdx || testIdx === nextIdx) continue;
        const p = pts[testIdx];
        if (pointInTriangle2D(p[0], p[1], a[0], a[1], b[0], b[1], c[0], c[1])) {
          containsAny = true;
          break;
        }
      }
      if (!containsAny) {
        triangles.push(prevIdx, currIdx, nextIdx);
        indices.splice(i % len, 1);
        i = i % Math.max(1, indices.length);
        continue;
      }
    }
    i = (i + 1) % len;
  }

  if (indices.length === 3) {
    triangles.push(indices[0], indices[1], indices[2]);
  }
  return triangles;
}

/**
 * Extracts outer rings from a GeoJSON Polygon or MultiPolygon and cleans consecutive duplicates.
 */
function extractOuterRings(geometry: Geometry | null | undefined): Array<Array<[number, number]>> {
  if (!geometry) return [];
  const rawRings: Position[][] = [];

  if (geometry.type === 'Polygon') {
    if (geometry.coordinates[0]) rawRings.push(geometry.coordinates[0]);
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) {
      if (poly[0]) rawRings.push(poly[0]);
    }
  }

  const cleaned: Array<Array<[number, number]>> = [];
  for (const ring of rawRings) {
    const pts: Array<[number, number]> = [];
    for (const pos of ring) {
      const lon = pos[0];
      const lat = pos[1];
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      if (pts.length > 0) {
        const prev = pts[pts.length - 1];
        if (Math.hypot(lon - prev[0], lat - prev[1]) < 1e-4) continue;
      }
      pts.push([lon, lat]);
    }
    if (pts.length > 1) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) {
        pts.pop();
      }
    }
    if (pts.length >= 3) {
      cleaned.push(pts);
    }
  }
  return cleaned;
}

/**
 * Subdivides long triangle edges onto the curved sphere surface so wide nations
 * (Brazil, Russia, USA, Algeria, etc.) curve smoothly above the globe without sinking.
 */
function appendSphericalSubdividedTriangle(
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  radius: number,
  maxEdgeChord: number,
  depth: number,
  outPositions: number[],
  outNormals: number[],
  outIndices: number[]
): void {
  const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
  const d20 = Math.hypot(p0[0] - p2[0], p0[1] - p2[1], p0[2] - p2[2]);

  if (depth > 0 && Math.max(d01, d12, d20) > maxEdgeChord) {
    const m01 = normalize3([(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5]);
    const m12 = normalize3([(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5, (p1[2] + p2[2]) * 0.5]);
    const m20 = normalize3([(p2[0] + p0[0]) * 0.5, (p2[1] + p0[1]) * 0.5, (p2[2] + p0[2]) * 0.5]);
    appendSphericalSubdividedTriangle(p0, m01, m20, radius, maxEdgeChord, depth - 1, outPositions, outNormals, outIndices);
    appendSphericalSubdividedTriangle(m01, p1, m12, radius, maxEdgeChord, depth - 1, outPositions, outNormals, outIndices);
    appendSphericalSubdividedTriangle(m20, m12, p2, radius, maxEdgeChord, depth - 1, outPositions, outNormals, outIndices);
    appendSphericalSubdividedTriangle(m01, m12, m20, radius, maxEdgeChord, depth - 1, outPositions, outNormals, outIndices);
    return;
  }

  // Ensure outward winding relative to sphere normal
  const e1: [number, number, number] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2: [number, number, number] = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const triNorm = cross3(e1, e2);
  const avgDir = normalize3([p0[0] + p1[0] + p2[0], p0[1] + p1[1] + p2[1], p0[2] + p1[2] + p2[2]]);
  const flip = dot3(triNorm, avgDir) < 0;

  const baseIdx = outPositions.length / 3;
  const verts = flip ? [p0, p2, p1] : [p0, p1, p2];
  for (const u of verts) {
    outPositions.push(u[0] * radius, u[1] * radius, u[2] * radius);
    outNormals.push(u[0], u[1], u[2]);
  }
  outIndices.push(baseIdx, baseIdx + 1, baseIdx + 2);
}

/**
 * Builds complete 3D spherical extruded relief geometry for a GeoJSON country feature.
 */
export function buildExtrudedCountryGeometryData(
  feature: Feature<Geometry> | null | undefined,
  options?: {
    baseRadius?: number;
    topRadius?: number;
    borderRadiusOffset?: number;
    maxEdgeChord?: number;
  }
): ExtrudedCountryGeometryData | null {
  if (!feature?.geometry) return null;
  const rings = extractOuterRings(feature.geometry);
  if (rings.length === 0) return null;

  const baseRadius = options?.baseRadius ?? 1.0012;
  const topRadius = options?.topRadius ?? 1.052;
  const borderRadius = topRadius + (options?.borderRadiusOffset ?? 0.0024);
  const maxEdgeChord = options?.maxEdgeChord ?? 0.095;

  const capPositions: number[] = [];
  const capNormals: number[] = [];
  const capIndices: number[] = [];

  const wallPositions: number[] = [];
  const wallNormals: number[] = [];
  const wallIndices: number[] = [];

  const borderRings: Float32Array[] = [];

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let totalPts = 0;

  for (const ring of rings) {
    // Subsample super-dense island rings gently if huge, keeping sharp coastlines
    const maxRingVerts = 260;
    const stride = ring.length > maxRingVerts ? Math.ceil(ring.length / maxRingVerts) : 1;
    const sampled: Array<[number, number]> = [];
    for (let i = 0; i < ring.length; i += stride) {
      sampled.push(ring[i]);
    }
    if (sampled.length < 3) continue;

    // Unit sphere vectors for this polygon ring
    const unitPts: Array<[number, number, number]> = [];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const [lon, lat] of sampled) {
      const u = lonLatToSphereVec(lon, lat, 1);
      unitPts.push(u);
      cx += u[0];
      cy += u[1];
      cz += u[2];
      sumX += u[0];
      sumY += u[1];
      sumZ += u[2];
      totalPts += 1;
    }

    const ringCenter = normalize3([cx, cy, cz]);
    // Local orthonormal tangent basis (tU, tV) centered at ringCenter for clean triangulation
    const refUp: [number, number, number] =
      Math.abs(ringCenter[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    const tU = normalize3(cross3(refUp, ringCenter));
    const tV = normalize3(cross3(ringCenter, tU));

    // Gnomonic/stereographic tangent projection avoids pole & antimeridian distortion
    const pts2d: Array<[number, number]> = unitPts.map((u) => {
      const d = dot3(u, ringCenter);
      const scale = 1 / Math.max(0.22, 1 + d);
      return [dot3(u, tU) * scale, dot3(u, tV) * scale];
    });

    // 1. Extruded curved top cap triangles
    const triIndices = triangulateRing2D(pts2d);
    for (let t = 0; t + 2 < triIndices.length; t += 3) {
      const a = unitPts[triIndices[t]];
      const b = unitPts[triIndices[t + 1]];
      const c = unitPts[triIndices[t + 2]];
      appendSphericalSubdividedTriangle(
        a,
        b,
        c,
        topRadius,
        maxEdgeChord,
        2,
        capPositions,
        capNormals,
        capIndices
      );
    }

    // 2. Vertical side walls connecting baseRadius -> topRadius around perimeter
    const m = unitPts.length;
    const isCcw = ringSignedArea2D(pts2d) >= 0;
    for (let i = 0; i < m; i++) {
      const uA = unitPts[i];
      const uB = unitPts[(i + 1) % m];

      const aBot: [number, number, number] = [uA[0] * baseRadius, uA[1] * baseRadius, uA[2] * baseRadius];
      const bBot: [number, number, number] = [uB[0] * baseRadius, uB[1] * baseRadius, uB[2] * baseRadius];
      const aTop: [number, number, number] = [uA[0] * topRadius, uA[1] * topRadius, uA[2] * topRadius];
      const bTop: [number, number, number] = [uB[0] * topRadius, uB[1] * topRadius, uB[2] * topRadius];

      // Edge outward normal perpendicular to edge tangent and radial vector
      const edgeDir: [number, number, number] = [uB[0] - uA[0], uB[1] - uA[1], uB[2] - uA[2]];
      const radialMid = normalize3([uA[0] + uB[0], uA[1] + uB[1], uA[2] + uB[2]]);
      let wallNorm = normalize3(cross3(edgeDir, radialMid));
      if (!isCcw) {
        wallNorm = [-wallNorm[0], -wallNorm[1], -wallNorm[2]];
      }

      const base = wallPositions.length / 3;
      wallPositions.push(
        aBot[0], aBot[1], aBot[2],
        bBot[0], bBot[1], bBot[2],
        bTop[0], bTop[1], bTop[2],
        aTop[0], aTop[1], aTop[2]
      );
      for (let k = 0; k < 4; k++) {
        wallNormals.push(wallNorm[0], wallNorm[1], wallNorm[2]);
      }

      if (isCcw) {
        wallIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else {
        wallIndices.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }

    // 3. Closed elevated border ring polyline for glowing pulsing perimeter halo
    const borderArr = new Float32Array((m + 1) * 3);
    for (let i = 0; i <= m; i++) {
      const u = unitPts[i % m];
      borderArr[i * 3] = u[0] * borderRadius;
      borderArr[i * 3 + 1] = u[1] * borderRadius;
      borderArr[i * 3 + 2] = u[2] * borderRadius;
    }
    borderRings.push(borderArr);
  }

  if (capPositions.length === 0 || borderRings.length === 0) return null;

  return {
    capPositions: new Float32Array(capPositions),
    capNormals: new Float32Array(capNormals),
    capIndices: new Uint32Array(capIndices),
    wallPositions: new Float32Array(wallPositions),
    wallNormals: new Float32Array(wallNormals),
    wallIndices: new Uint32Array(wallIndices),
    borderRings,
    centroidUnit: totalPts > 0 ? normalize3([sumX, sumY, sumZ]) : [0, 1, 0],
    polygonCount: borderRings.length,
  };
}
