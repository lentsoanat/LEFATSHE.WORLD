/**
 * High-resolution Earth, Cloud, Geological & Solar Texture Engine for Planet Lab.
 *
 * 1. Instant zero-404 smooth procedural fallback textures (per-pixel ImageData FBM noise,
 *    zero blocky fillRect artifacts) so WebGL renders immediately on frame 1.
 * 2. Asynchronous upgrade to real NASA Blue Marble satellite photography, NASA Black Marble
 *    night city lights, NASA SRTM topography, and NASA ocean specular mask (matching the
 *    main LEFATSHE 3D globe), plus Natural Earth TopoJSON cartographic fallback offline.
 */
import * as THREE from 'three';
import { geoEquirectangular, geoPath } from 'd3-geo';
import { createNoise2D, createNoise3D } from 'simplex-noise';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';

const NASA_EARTH_DAY_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg';
const NASA_EARTH_NIGHT_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg';
const NASA_EARTH_TOPOLOGY_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png';
const NASA_EARTH_WATER_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png';

export interface PlanetLabTextureBundle {
  earthDayMap: THREE.CanvasTexture;
  earthRoughnessMap: THREE.CanvasTexture;
  earthBumpMap: THREE.CanvasTexture;
  earthNightMap: THREE.CanvasTexture;
  earthCloudsMap: THREE.CanvasTexture;
  magmaMap: THREE.CanvasTexture;
  strataMap: THREE.CanvasTexture;
  sunMap: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  /** Upgrades textures to NASA Blue Marble satellite maps with Natural Earth offline fallback. */
  upgradeWithNaturalEarth: (signal?: AbortSignal) => Promise<boolean>;
  dispose: () => void;
}

/** Deterministic PRNG (Mulberry32) so textures never flicker between reloads. */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ContinentPolygonSpec {
  readonly biome: 'polar' | 'arid' | 'tropical' | 'mixed' | 'temperate';
  readonly coords: ReadonlyArray<readonly [number, number]>;
}

/**
 * Fallback continent outlines in [lon, lat] degrees (also shared with 2D CanvasFallback).
 */
export const CONTINENT_POLYGONS: ReadonlyArray<ContinentPolygonSpec> = [
  // North America
  {
    biome: 'temperate',
    coords: [
      [-168, 66], [-152, 70], [-134, 69], [-115, 68], [-94, 63], [-82, 62], [-64, 59],
      [-55, 52], [-66, 44], [-75, 36], [-81, 25], [-89, 21], [-97, 25], [-105, 20],
      [-115, 30], [-124, 41], [-128, 52], [-146, 60], [-162, 58],
    ],
  },
  // Greenland
  {
    biome: 'polar',
    coords: [[-52, 60], [-42, 62], [-22, 71], [-18, 81], [-45, 83], [-68, 76], [-56, 68]],
  },
  // South America
  {
    biome: 'tropical',
    coords: [
      [-79, 9], [-72, 12], [-60, 8], [-50, 1], [-35, -6], [-38, -14], [-41, -22],
      [-52, -33], [-65, -43], [-68, -55], [-74, -52], [-72, -38], [-71, -18], [-81, -5],
    ],
  },
  // Europe
  {
    biome: 'temperate',
    coords: [
      [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 55], [10, 58], [5, 62],
      [16, 69], [28, 71], [42, 67], [52, 60], [45, 48], [32, 46], [26, 41], [22, 37],
      [15, 38], [12, 44], [5, 43], [-4, 36],
    ],
  },
  // Africa
  {
    biome: 'mixed',
    coords: [
      [-17, 15], [-13, 28], [-6, 36], [10, 37], [25, 32], [33, 31], [43, 12], [51, 11],
      [41, -2], [40, -15], [33, -26], [20, -35], [14, -22], [11, -6], [9, 4], [-8, 5],
    ],
  },
  // Madagascar
  {
    biome: 'tropical',
    coords: [[49, -12], [50, -19], [46, -25], [44, -22], [45, -15]],
  },
  // Asia
  {
    biome: 'mixed',
    coords: [
      [27, 41], [42, 42], [52, 60], [68, 73], [105, 77], [142, 73], [176, 66], [162, 59],
      [142, 53], [134, 43], [122, 38], [121, 31], [115, 22], [108, 15], [102, 10],
      [98, 17], [90, 22], [80, 8], [72, 20], [66, 25], [56, 26], [50, 29], [44, 13],
      [35, 31], [34, 37],
    ],
  },
  // Japan & Maritime SE Asia
  {
    biome: 'temperate',
    coords: [[130, 31], [137, 35], [141, 41], [145, 44], [140, 39], [132, 34]],
  },
  {
    biome: 'tropical',
    coords: [[96, 5], [106, -6], [118, -8], [114, -2], [104, 1]],
  },
  {
    biome: 'tropical',
    coords: [[109, 2], [118, 6], [117, -3], [111, -3]],
  },
  {
    biome: 'tropical',
    coords: [[131, -2], [141, -3], [150, -9], [143, -9], [134, -5]],
  },
  // Australia
  {
    biome: 'arid',
    coords: [
      [114, -22], [122, -17], [131, -12], [136, -12], [142, -11], [149, -20],
      [153, -28], [150, -37], [141, -38], [131, -32], [115, -34], [113, -26],
    ],
  },
  // New Zealand
  {
    biome: 'temperate',
    coords: [[173, -35], [178, -38], [174, -42], [167, -46], [170, -41]],
  },
  // Antarctica
  {
    biome: 'polar',
    coords: [
      [-180, -72], [-145, -74], [-100, -73], [-60, -64], [-25, -72], [10, -70],
      [55, -67], [100, -66], [145, -67], [180, -72], [180, -90], [-180, -90],
    ],
  },
];

const CITY_CLUSTERS: ReadonlyArray<readonly [number, number, number]> = [
  [-74, 40.7, 1.0], [-87.6, 41.8, 0.78], [-118.2, 34.0, 0.85], [-122.4, 37.7, 0.7],
  [-99.1, 19.4, 0.85], [-46.6, -23.5, 0.9], [-58.4, -34.6, 0.78], [-77.0, -12.0, 0.55],
  [-0.1, 51.5, 0.95], [2.3, 48.8, 0.92], [13.4, 52.5, 0.85], [12.5, 41.9, 0.8],
  [-3.7, 40.4, 0.8], [37.6, 55.7, 0.85], [28.9, 41.0, 0.82],
  [31.2, 30.0, 0.92], [3.4, 6.5, 0.82], [28.0, -26.2, 0.82], [36.8, -1.3, 0.65],
  [55.3, 25.2, 0.88], [72.8, 19.0, 0.98], [77.2, 28.6, 1.0], [88.3, 22.5, 0.86],
  [100.5, 13.7, 0.78], [103.8, 1.3, 0.85], [106.8, -6.2, 0.85],
  [114.2, 22.3, 0.98], [121.5, 31.2, 1.0], [116.4, 39.9, 0.98], [126.9, 37.5, 0.95],
  [139.7, 35.7, 1.0], [151.2, -33.9, 0.78], [144.9, -37.8, 0.68],
];

function lonLatToXY(lon: number, lat: number, w: number, h: number): [number, number] {
  return [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas unavailable for Planet Lab textures');
  }
  return [canvas, ctx];
}

function fbm3D(
  noise3: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
  z: number,
  octaves: number = 4
): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    value += amp * noise3(x * freq, y * freq, z * freq);
    freq *= 2.08;
    amp *= 0.5;
  }
  return value;
}

/**
 * Generates an ultra-smooth, per-pixel spherical noise canvas (zero blocky squares!).
 * Computes at `genW x genH` directly into ImageData and bilinearly upscales cleanly.
 */
function buildSmoothCloudsCanvas(w: number, h: number): HTMLCanvasElement {
  const genW = 512;
  const genH = 256;
  const [small, sCtx] = createCanvas(genW, genH);
  const img = sCtx.createImageData(genW, genH);
  const data = img.data;
  const noise3 = createNoise3D(mulberry32(90210));

  for (let py = 0; py < genH; py += 1) {
    const v = py / genH;
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);
    const absLatDeg = Math.abs((0.5 - v) * 180);

    // Realistic ITCZ equatorial + mid-latitude storm track cloud weighting
    const itcz = Math.exp(-Math.pow(absLatDeg / 13, 2)) * 0.22;
    const stormBelt = Math.exp(-Math.pow((absLatDeg - 48) / 16, 2)) * 0.28;
    const polarBand = absLatDeg > 66 ? 0.16 : 0;

    for (let px = 0; px < genW; px += 1) {
      const lon = (px / genW) * Math.PI * 2 - Math.PI;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      // Gentle Coriolis domain warp for authentic wispy cyclone spirals
      const warpX = fbm3D(noise3, sx * 2.1 + 3.1, sy * 2.1, sz * 2.1, 3) * 0.42;
      const warpZ = fbm3D(noise3, sx * 2.1, sy * 2.1 + 5.7, sz * 2.1, 3) * 0.42;

      const base = fbm3D(
        noise3,
        (sx + warpX) * 3.1,
        sy * 3.8,
        (sz + warpZ) * 3.1,
        4
      );
      const fine = fbm3D(
        noise3,
        (sx - warpZ * 0.5) * 7.4,
        sy * 8.0,
        (sz + warpX * 0.5) * 7.4,
        3
      );

      const density = base * 0.72 + fine * 0.28 + itcz + stormBelt + polarBand;
      const alpha = Math.max(0, Math.min(1, (density - 0.19) * 2.35));
      // Softly feather opacity so Earth continents remain crisp underneath
      const finalAlpha = Math.round(Math.pow(alpha, 1.3) * 195);

      const idx = (py * genW + px) * 4;
      data[idx] = 248;
      data[idx + 1] = 252;
      data[idx + 2] = 255;
      data[idx + 3] = finalAlpha;
    }
  }

  sCtx.putImageData(img, 0, 0);

  const [out, outCtx] = createCanvas(w, h);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(small, 0, 0, w, h);
  return out;
}

/**
 * Generates smooth per-pixel fallback Earth maps (day, roughness, bump, night)
 * from either fallback polygons or Natural Earth GeoJSON.
 */
function paintProceduralEarthMaps(
  dayCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  bumpCanvas: HTMLCanvasElement,
  nightCanvas: HTMLCanvasElement,
  geoLandFeature?: Parameters<ReturnType<typeof geoPath>>[0]
): void {
  const w = dayCanvas.width;
  const h = dayCanvas.height;
  const dCtx = dayCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const nCtx = nightCanvas.getContext('2d')!;

  const traceLand = (ctx: CanvasRenderingContext2D) => {
    if (geoLandFeature) {
      const projection = geoEquirectangular()
        .scale(w / (2 * Math.PI))
        .translate([w / 2, h / 2]);
      const pathGen = geoPath(projection, ctx);
      ctx.beginPath();
      pathGen(geoLandFeature);
      return;
    }
    ctx.beginPath();
    CONTINENT_POLYGONS.forEach((poly) => {
      poly.coords.forEach(([lon, lat], idx) => {
        const [x, y] = lonLatToXY(lon, lat, w, h);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    });
  };

  // 1. Deep smooth ocean gradient
  const oceanGrad = dCtx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, '#0c2747');
  oceanGrad.addColorStop(0.22, '#0a3360');
  oceanGrad.addColorStop(0.5, '#0c4276');
  oceanGrad.addColorStop(0.78, '#0a3360');
  oceanGrad.addColorStop(1, '#0d2642');
  dCtx.fillStyle = oceanGrad;
  dCtx.fillRect(0, 0, w, h);

  // Subtle shallow turquoise continental shelf glow
  dCtx.save();
  traceLand(dCtx);
  dCtx.strokeStyle = 'rgba(34, 148, 196, 0.24)';
  dCtx.lineWidth = Math.max(3, w / 220);
  dCtx.lineJoin = 'round';
  dCtx.stroke();
  dCtx.restore();

  // Smooth biome overlay painted inside land clip (per-pixel ImageData at 512x256 -> upscaled)
  const bioW = 512;
  const bioH = 256;
  const [bioCanvas, bioCtx] = createCanvas(bioW, bioH);
  const bioImg = bioCtx.createImageData(bioW, bioH);
  const bd = bioImg.data;
  const landNoise = createNoise3D(mulberry32(4219));

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;

  // Real-world arid desert centers [lonDeg, latDeg, lonRadius, latRadius, strength]
  const desertZones: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [14, 23, 28, 10, 1.0],   // Sahara
    [46, 23, 14, 9, 0.95],   // Arabian
    [66, 40, 16, 8, 0.72],   // Kyzylkum / Taklamakan
    [102, 42, 14, 6, 0.65],  // Gobi
    [132, -25, 16, 9, 0.92], // Australian Outback
    [-111, 31, 10, 7, 0.72], // Sonoran / Mojave
    [18, -24, 7, 7, 0.68],   // Namib / Kalahari
    [-69, -23, 4, 8, 0.65],  // Atacama
  ];

  for (let py = 0; py < bioH; py += 1) {
    const v = py / bioH;
    const latDeg = (0.5 - v) * 180;
    const absLat = Math.abs(latDeg);
    const latRad = (latDeg * Math.PI) / 180;
    const cosL = Math.cos(latRad);
    const sinL = Math.sin(latRad);

    for (let px = 0; px < bioW; px += 1) {
      const lonDeg = (px / bioW) * 360 - 180;
      const lonRad = (lonDeg * Math.PI) / 180;
      const sx = cosL * Math.cos(lonRad);
      const sy = sinL;
      const sz = cosL * Math.sin(lonRad);

      const elev = Math.max(
        0,
        Math.min(1, 0.5 + fbm3D(landNoise, sx * 4.5, sy * 4.5, sz * 4.5, 4) * 0.72)
      );
      const humid = Math.max(
        0,
        Math.min(1, 0.5 + fbm3D(landNoise, sx * 2.6 + 9.2, sy * 2.6, sz * 2.6, 3) * 0.68)
      );
      const warp = fbm3D(landNoise, sx * 5.2, sy * 5.2, sz * 5.2, 3) * 0.22;

      // Smooth latitude-driven base biome (rainforest -> temperate forest -> boreal -> tundra)
      const tropMix = 1 - smoothstep(8, 28, absLat + warp * 14);
      const borealMix = smoothstep(46, 63, absLat + warp * 12);
      const iceMix = smoothstep(64, 75, absLat + warp * 9);

      // Temperate forest / grassland base
      let r = mix(46, 86, 1 - humid) + elev * 18;
      let g = mix(92, 114, humid) + elev * 16;
      let b = mix(44, 62, 1 - humid) + elev * 10;

      // Blend rich emerald tropical rainforest near equator
      r = mix(r, 24 + elev * 20, tropMix * (0.55 + humid * 0.45));
      g = mix(g, 82 + elev * 24, tropMix * (0.55 + humid * 0.45));
      b = mix(b, 38 + elev * 12, tropMix * (0.55 + humid * 0.45));

      // Blend deeper pine-taiga & mossy tundra at high latitudes
      r = mix(r, 56 + elev * 26, borealMix);
      g = mix(g, 82 + elev * 24, borealMix);
      b = mix(b, 58 + elev * 22, borealMix);

      // Smooth geographic arid/desert blending (no sharp horizontal bands!)
      let arid = 0;
      for (let dz = 0; dz < desertZones.length; dz += 1) {
        const [dlon, dlat, rx, ry, str] = desertZones[dz];
        const dx = (lonDeg - dlon) / rx;
        const dy = (latDeg - dlat) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 3.6) {
          arid = Math.max(arid, Math.exp(-d2 * 1.15) * str);
        }
      }
      const desertFactor = smoothstep(0.16, 0.78, arid + (0.5 - humid) * 0.35 + warp * 0.45);
      const desertR = 178 + elev * 34;
      const desertG = 152 + elev * 28;
      const desertB = 108 + elev * 20;
      r = mix(r, desertR, desertFactor);
      g = mix(g, desertG, desertFactor);
      b = mix(b, desertB, desertFactor);

      // Mountain granite & alpine snow ridges
      if (elev > 0.68) {
        const mMix = smoothstep(0.68, 0.92, elev);
        r = mix(r, 152 + mMix * 48, mMix * 0.75);
        g = mix(g, 148 + mMix * 50, mMix * 0.75);
        b = mix(b, 142 + mMix * 56, mMix * 0.75);
      }

      // Polar ice sheet blending
      r = mix(r, 232, iceMix);
      g = mix(g, 240, iceMix);
      b = mix(b, 248, iceMix);

      const idx = (py * bioW + px) * 4;
      bd[idx] = Math.max(0, Math.min(255, Math.round(r)));
      bd[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      bd[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      bd[idx + 3] = 255;
    }
  }
  bioCtx.putImageData(bioImg, 0, 0);

  dCtx.save();
  traceLand(dCtx);
  dCtx.clip();
  dCtx.imageSmoothingEnabled = true;
  dCtx.imageSmoothingQuality = 'high';
  dCtx.drawImage(bioCanvas, 0, 0, w, h);
  dCtx.restore();

  // Crisp polar ice caps
  const northCap = dCtx.createLinearGradient(0, 0, 0, h * 0.12);
  northCap.addColorStop(0, 'rgba(236, 245, 255, 0.95)');
  northCap.addColorStop(0.65, 'rgba(222, 236, 250, 0.55)');
  northCap.addColorStop(1, 'rgba(222, 236, 250, 0)');
  dCtx.fillStyle = northCap;
  dCtx.fillRect(0, 0, w, h * 0.12);

  const southCap = dCtx.createLinearGradient(0, h * 0.87, 0, h);
  southCap.addColorStop(0, 'rgba(226, 238, 252, 0)');
  southCap.addColorStop(0.4, 'rgba(232, 242, 252, 0.78)');
  southCap.addColorStop(1, 'rgba(242, 248, 255, 0.98)');
  dCtx.fillStyle = southCap;
  dCtx.fillRect(0, h * 0.87, w, h * 0.13);

  // 2. Roughness map: shiny ocean (0.14), matte land (0.86)
  rCtx.fillStyle = '#242424';
  rCtx.fillRect(0, 0, w, h);
  rCtx.save();
  traceLand(rCtx);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fill();
  rCtx.restore();

  // 3. Smooth bump/elevation map
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, w, h);
  bCtx.save();
  traceLand(bCtx);
  bCtx.fillStyle = '#808080';
  bCtx.fill();
  bCtx.restore();

  // 4. Night city lights map
  nCtx.fillStyle = '#010308';
  nCtx.fillRect(0, 0, w, h);
  nCtx.save();
  traceLand(nCtx);
  nCtx.fillStyle = '#060c18';
  nCtx.fill();
  nCtx.clip();

  const cityRand = mulberry32(2026);
  CITY_CLUSTERS.forEach(([lon, lat, intensity]) => {
    const [cx, cy] = lonLatToXY(lon, lat, w, h);
    const radius = (w / 62) * (0.65 + intensity * 0.65);
    const glow = nCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    glow.addColorStop(0, `rgba(255, 226, 152, ${Math.min(0.95, 0.62 + intensity * 0.34)})`);
    glow.addColorStop(0.4, `rgba(255, 178, 72, ${0.32 * intensity})`);
    glow.addColorStop(1, 'rgba(255, 130, 30, 0)');
    nCtx.fillStyle = glow;
    nCtx.beginPath();
    nCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    nCtx.fill();

    const satellites = Math.round(6 + intensity * 10);
    for (let i = 0; i < satellites; i += 1) {
      const ang = cityRand() * Math.PI * 2;
      const dist = (0.2 + cityRand() * 0.95) * radius;
      nCtx.fillStyle = `rgba(255, 212, 128, ${0.38 + cityRand() * 0.45})`;
      nCtx.beginPath();
      nCtx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 0.9 + cityRand() * 1.1, 0, Math.PI * 2);
      nCtx.fill();
    }
  });
  nCtx.restore();
}

/** Smooth per-pixel tileable magma convection texture (zero blocky artifacts). */
function buildMagmaCanvas(size: number): HTMLCanvasElement {
  const gen = 256;
  const [small, sCtx] = createCanvas(gen, gen);
  const img = sCtx.createImageData(gen, gen);
  const d = img.data;
  const noise3 = createNoise3D(mulberry32(777));

  for (let py = 0; py < gen; py += 1) {
    const v = (py / gen) * Math.PI * 2;
    const cy = Math.cos(v);
    const sy = Math.sin(v);
    for (let px = 0; px < gen; px += 1) {
      const u = (px / gen) * Math.PI * 2;
      const cx = Math.cos(u);
      const sx = Math.sin(u);
      const n1 = fbm3D(noise3, cx * 1.8 + 1.2, sx * 1.8, cy * 1.8 + sy * 0.7, 4);
      const n2 = fbm3D(noise3, cx * 3.2 - sy * 1.4, cy * 3.2, sx * 3.2, 3);
      const ridge = 1 - Math.min(1, Math.abs(n1 * 1.55 + n2 * 0.45));
      const heat = Math.pow(Math.max(0, Math.min(1, ridge)), 1.9);

      const idx = (py * gen + px) * 4;
      d[idx] = Math.round(96 + heat * 159);
      d[idx + 1] = Math.round(18 + Math.pow(heat, 1.35) * 186);
      d[idx + 2] = Math.round(8 + Math.pow(heat, 2.7) * 112);
      d[idx + 3] = 255;
    }
  }
  sCtx.putImageData(img, 0, 0);

  const [out, outCtx] = createCanvas(size, size);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(small, 0, 0, size, size);
  return out;
}

/** Crisp layered sedimentary & basaltic strata for 3D tectonic lithospheric slabs. */
function buildStrataCanvas(w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(w, h);
  const noise2 = createNoise2D(mulberry32(31415));

  const bands = [
    { y0: 0.0, y1: 0.14, color: '#3b6a48' },
    { y0: 0.14, y1: 0.30, color: '#78624d' },
    { y0: 0.30, y1: 0.50, color: '#5c524b' },
    { y0: 0.50, y1: 0.72, color: '#453e3b' },
    { y0: 0.72, y1: 1.0, color: '#2c292b' },
  ];

  bands.forEach((b) => {
    ctx.fillStyle = b.color;
    ctx.fillRect(0, b.y0 * h, w, (b.y1 - b.y0) * h + 2);
  });

  // Natural undulating geological bedding lines
  for (let i = 0; i < 24; i += 1) {
    const baseY = (i / 24) * h;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,235,205,0.09)' : 'rgba(10,12,18,0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const wave = noise2(x * 0.015, i * 0.42) * 7;
      if (x === 0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.stroke();
  }
  return canvas;
}

/** Smooth per-pixel solar photosphere granulation texture. */
function buildSunCanvas(size: number): HTMLCanvasElement {
  const gen = 256;
  const [small, sCtx] = createCanvas(gen, gen);
  const img = sCtx.createImageData(gen, gen);
  const d = img.data;
  const noise3 = createNoise3D(mulberry32(9999));

  for (let py = 0; py < gen; py += 1) {
    const v = (py / gen) * Math.PI * 2;
    const cy = Math.cos(v);
    const sy = Math.sin(v);
    for (let px = 0; px < gen; px += 1) {
      const u = (px / gen) * Math.PI * 2;
      const cx = Math.cos(u);
      const sx = Math.sin(u);
      const gran = 0.5 + 0.5 * fbm3D(noise3, cx * 2.8, sx * 2.8, cy * 2.8 + sy * 0.8, 4);
      const flare = Math.pow(Math.max(0, gran), 1.3);

      const idx = (py * gen + px) * 4;
      d[idx] = Math.round(235 + flare * 20);
      d[idx + 1] = Math.round(125 + flare * 120);
      d[idx + 2] = Math.round(22 + Math.pow(flare, 2.2) * 165);
      d[idx + 3] = 255;
    }
  }
  sCtx.putImageData(img, 0, 0);

  const [out, outCtx] = createCanvas(size, size);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(small, 0, 0, size, size);
  return out;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeat: boolean = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function loadImageWithCors(url: string, signal?: AbortSignal): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const onAbort = () => {
      img.onload = null;
      img.onerror = null;
      resolve(null);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    img.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve(img);
    };
    img.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve(null);
    };
    img.src = url;
  });
}

function drawImageToCanvasTexture(
  tex: THREE.CanvasTexture,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  invertGrayscale: boolean = false
): void {
  const canvas = tex.image as HTMLCanvasElement;
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  if (invertGrayscale) {
    // NASA earth-water.png is bright on water & dark on land; invert into roughness (low on ocean, high on land)
    try {
      const imgData = ctx.getImageData(0, 0, targetW, targetH);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const water = data[i]; // 255 = ocean, 0 = land
        // Map ocean -> ~34 (0.13 glossy), land -> ~222 (0.87 matte)
        const rough = Math.round(222 - (water / 255) * 188);
        data[i] = rough;
        data[i + 1] = rough;
        data[i + 2] = rough;
        data[i + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // Cross-origin readback blocked; keep existing procedural roughness map
      return;
    }
  }
  tex.needsUpdate = true;
}

function buildGlowSpriteCanvas(size: number): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(size, size);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function createPlanetLabTextures(
  renderer?: THREE.WebGLRenderer,
  options?: { textureScale?: number; maxAnisotropy?: number }
): PlanetLabTextureBundle {
  const texScale = Math.max(0.5, Math.min(1, options?.textureScale ?? 1));
  const maxAniso = Math.max(
    1,
    Math.min(
      options?.maxAnisotropy ?? 8,
      renderer?.capabilities?.getMaxAnisotropy?.() ?? 8
    )
  );
  const initW = Math.round(1024 * texScale);
  const initH = Math.round(512 * texScale);
  const hiW = Math.round(2048 * texScale);
  const hiH = Math.round(1024 * texScale);

  const [dayCanvas] = createCanvas(initW, initH);
  const [roughCanvas] = createCanvas(initW, initH);
  const [bumpCanvas] = createCanvas(initW, initH);
  const [nightCanvas] = createCanvas(initW, initH);

  paintProceduralEarthMaps(dayCanvas, roughCanvas, bumpCanvas, nightCanvas);

  const earthDayMap = configureTexture(dayCanvas, true);
  earthDayMap.anisotropy = maxAniso;
  const earthRoughnessMap = configureTexture(roughCanvas, false);
  earthRoughnessMap.anisotropy = maxAniso;
  const earthBumpMap = configureTexture(bumpCanvas, false);
  earthBumpMap.anisotropy = maxAniso;
  const earthNightMap = configureTexture(nightCanvas, true);
  earthNightMap.anisotropy = maxAniso;
  const earthCloudsMap = configureTexture(buildSmoothCloudsCanvas(initW, initH), true);
  earthCloudsMap.anisotropy = maxAniso;
  const magmaMap = configureTexture(buildMagmaCanvas(Math.round(512 * texScale)), true, true);
  const strataMap = configureTexture(buildStrataCanvas(Math.round(512 * texScale), Math.round(256 * texScale)), true, true);
  const sunMap = configureTexture(buildSunCanvas(Math.round(512 * texScale)), true, true);
  const glowSprite = configureTexture(buildGlowSpriteCanvas(128), true, false);

  let upgraded = false;

  const upgradeWithNaturalEarth = async (signal?: AbortSignal): Promise<boolean> => {
    if (upgraded) return false;
    upgraded = true;
    let changed = false;

    // 1. Try real NASA Blue Marble + Black Marble + SRTM + Water satellite photography first
    try {
      const [dayImg, nightImg, topoImg, waterImg] = await Promise.all([
        loadImageWithCors(NASA_EARTH_DAY_URL, signal),
        loadImageWithCors(NASA_EARTH_NIGHT_URL, signal),
        loadImageWithCors(NASA_EARTH_TOPOLOGY_URL, signal),
        loadImageWithCors(NASA_EARTH_WATER_URL, signal),
      ]);
      if (signal?.aborted) return false;

      if (dayImg) {
        drawImageToCanvasTexture(earthDayMap, dayImg, hiW, hiH);
        changed = true;
      }
      if (nightImg) {
        drawImageToCanvasTexture(earthNightMap, nightImg, hiW, hiH);
        changed = true;
      }
      if (topoImg) {
        drawImageToCanvasTexture(earthBumpMap, topoImg, initW, initH);
        changed = true;
      }
      if (waterImg) {
        drawImageToCanvasTexture(earthRoughnessMap, waterImg, initW, initH, true);
        changed = true;
      }
      if (dayImg) {
        return changed;
      }
    } catch {
      // Fall through to local Natural Earth vector upgrade
    }

    // 2. Offline / fallback: repaint with crisp Natural Earth TopoJSON from local server
    try {
      const res = await fetch('/api/world-atlas-lite', { signal });
      if (!res.ok || signal?.aborted) return changed;
      const topo = (await res.json()) as Topology;
      if (signal?.aborted || !topo?.objects) return changed;
      const objKey = topo.objects.land ? 'land' : Object.keys(topo.objects)[0];
      if (!objKey) return changed;
      const geo = feature(topo, topo.objects[objKey]);
      paintProceduralEarthMaps(dayCanvas, roughCanvas, bumpCanvas, nightCanvas, geo);
      earthDayMap.needsUpdate = true;
      earthRoughnessMap.needsUpdate = true;
      earthBumpMap.needsUpdate = true;
      earthNightMap.needsUpdate = true;
      return true;
    } catch {
      return changed;
    }
  };

  return {
    earthDayMap,
    earthRoughnessMap,
    earthBumpMap,
    earthNightMap,
    earthCloudsMap,
    magmaMap,
    strataMap,
    sunMap,
    glowSprite,
    upgradeWithNaturalEarth,
    dispose: () => {
      earthDayMap.dispose();
      earthRoughnessMap.dispose();
      earthBumpMap.dispose();
      earthNightMap.dispose();
      earthCloudsMap.dispose();
      magmaMap.dispose();
      strataMap.dispose();
      sunMap.dispose();
      glowSprite.dispose();
    },
  };
}
