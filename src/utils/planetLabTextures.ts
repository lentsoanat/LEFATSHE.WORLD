/**
 * Procedural CanvasTexture PBR asset generator for the Planet Lab Three.js simulators.
 *
 * Produces zero-404, geographically recognizable equirectangular Earth maps
 * (day biome albedo, roughness/ocean-specular mask, elevation bump, night city lights,
 * swirling cloud cover) plus molten magma convection, tectonic rock strata, solar
 * granulation, and soft radial glow sprites.
 */
import * as THREE from 'three';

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
  dispose: () => void;
}

export interface PlanetLabTextureOptions {
  /** Resolution multiplier (e.g. 0.5 on mobile/eco, 1 on desktop). */
  textureScale?: number;
  /** Maximum anisotropic filtering cap. */
  maxAnisotropy?: number;
}

// Hand-crafted equirectangular coastline polygons ([lon, lat]) for crisp, recognizable continents
// with zero external network dependencies.
export const CONTINENT_POLYGONS: ReadonlyArray<{
  biome: 'temperate' | 'tropical' | 'arid' | 'polar' | 'mixed';
  coords: ReadonlyArray<readonly [number, number]>;
}> = [
  // North America
  {
    biome: 'temperate',
    coords: [
      [-168, 66], [-161, 70], [-140, 70], [-124, 70], [-110, 68], [-94, 68], [-82, 63],
      [-78, 53], [-64, 59], [-55, 52], [-66, 44], [-71, 41], [-76, 35], [-81, 30],
      [-80, 25], [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-88, 21], [-83, 15],
      [-78, 8], [-84, 9], [-92, 14], [-104, 19], [-110, 24], [-115, 31], [-121, 34],
      [-124, 41], [-125, 49], [-135, 57], [-148, 61], [-160, 56], [-166, 60],
    ],
  },
  // Greenland
  {
    biome: 'polar',
    coords: [
      [-52, 60], [-42, 60], [-32, 68], [-20, 74], [-18, 81], [-36, 83], [-56, 81],
      [-68, 76], [-56, 70], [-52, 64],
    ],
  },
  // South America
  {
    biome: 'tropical',
    coords: [
      [-78, 9], [-72, 12], [-62, 10], [-51, 2], [-44, -2], [-35, -6], [-39, -15],
      [-41, -22], [-48, -27], [-53, -34], [-63, -41], [-66, -48], [-68, -55], [-73, -53],
      [-74, -44], [-71, -32], [-70, -18], [-81, -5], [-79, 2],
    ],
  },
  // Africa
  {
    biome: 'mixed',
    coords: [
      [-17, 15], [-16, 22], [-10, 32], [-5, 36], [10, 37], [15, 32], [25, 32],
      [33, 31], [38, 21], [43, 12], [51, 11], [49, 4], [41, -3], [40, -14],
      [35, -24], [28, -33], [19, -35], [15, -26], [12, -16], [12, -6], [9, 4],
      [2, 6], [-8, 5], [-15, 11],
    ],
  },
  // Madagascar
  {
    biome: 'tropical',
    coords: [[49, -12], [50, -18], [47, -25], [44, -24], [45, -17]],
  },
  // Europe + Scandinavia
  {
    biome: 'temperate',
    coords: [
      [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58],
      [6, 61], [14, 68], [28, 71], [38, 68], [46, 66], [56, 68], [60, 58],
      [48, 47], [40, 44], [30, 46], [28, 41], [23, 37], [19, 41], [14, 45],
      [16, 40], [11, 44], [5, 43], [0, 39], [-5, 36],
    ],
  },
  // UK & Ireland
  {
    biome: 'temperate',
    coords: [[-6, 50], [1, 51], [1, 55], [-3, 58], [-6, 56]],
  },
  // Arabia
  {
    biome: 'arid',
    coords: [
      [35, 30], [42, 31], [49, 30], [56, 25], [59, 22], [54, 16], [44, 13], [40, 20],
    ],
  },
  // Asia
  {
    biome: 'mixed',
    coords: [
      [27, 41], [38, 42], [48, 46], [58, 56], [66, 68], [84, 73], [106, 76],
      [136, 73], [166, 69], [176, 65], [162, 58], [156, 51], [142, 53], [136, 44],
      [129, 36], [122, 39], [122, 31], [120, 23], [109, 20], [109, 12], [103, 2],
      [99, 8], [97, 16], [90, 22], [82, 16], [77, 8], [72, 20], [66, 25],
      [56, 26], [49, 30], [36, 36],
    ],
  },
  // Japan
  {
    biome: 'temperate',
    coords: [[130, 32], [136, 34], [141, 38], [145, 44], [141, 43], [136, 37], [130, 34]],
  },
  // Indonesia / Borneo / New Guinea
  {
    biome: 'tropical',
    coords: [[96, 5], [105, -6], [116, -8], [114, -5], [102, 1]],
  },
  {
    biome: 'tropical',
    coords: [[109, 2], [118, 5], [117, -3], [111, -3]],
  },
  {
    biome: 'tropical',
    coords: [[132, -2], [142, -3], [150, -9], [142, -8], [135, -5]],
  },
  // Australia
  {
    biome: 'arid',
    coords: [
      [114, -22], [122, -17], [131, -12], [137, -12], [142, -11], [146, -18],
      [153, -27], [150, -37], [141, -38], [134, -33], [125, -33], [115, -34], [113, -26],
    ],
  },
  // New Zealand
  {
    biome: 'temperate',
    coords: [[173, -35], [178, -38], [173, -43], [167, -46], [171, -41]],
  },
  // Antarctica
  {
    biome: 'polar',
    coords: [
      [-180, -72], [-150, -75], [-115, -73], [-80, -72], [-62, -64], [-55, -69],
      [-30, -74], [0, -70], [35, -69], [72, -68], [110, -67], [145, -68], [175, -73],
      [180, -72], [180, -90], [-180, -90],
    ],
  },
];

// Real-world major metropolitan regions for warm night-side city lights ([lon, lat, radiusPx, intensity])
const CITY_LIGHT_CLUSTERS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-74, 41, 18, 1.0], [-87, 42, 15, 0.85], [-118, 34, 15, 0.9], [-99, 19, 12, 0.85],
  [-46, -23, 14, 0.85], [-58, -34, 11, 0.75], [-74, 5, 9, 0.6],
  [0, 51, 16, 1.0], [3, 48, 16, 0.95], [10, 50, 18, 0.95], [12, 43, 14, 0.85],
  [-3, 40, 12, 0.8], [21, 52, 13, 0.78], [37, 56, 15, 0.85], [29, 41, 12, 0.85],
  [31, 30, 14, 0.95], [3, 36, 9, 0.65], [3, 6, 11, 0.75], [28, -26, 12, 0.85],
  [37, -1, 9, 0.62], [55, 25, 13, 0.9], [51, 35, 11, 0.75],
  [77, 28, 22, 1.0], [73, 19, 16, 0.9], [88, 22, 16, 0.85], [80, 13, 13, 0.8],
  [116, 40, 20, 1.0], [121, 31, 22, 1.0], [114, 23, 18, 0.95], [104, 30, 14, 0.8],
  [127, 37, 13, 0.95], [139, 36, 18, 1.0], [107, -6, 13, 0.8], [104, 1, 10, 0.85],
  [100, 14, 11, 0.78], [151, -34, 11, 0.8], [145, -38, 10, 0.75],
];

function lonToX(lon: number, width: number): number {
  return ((lon + 180) / 360) * width;
}

function latToY(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

function traceContinentPath(
  ctx: CanvasRenderingContext2D,
  coords: ReadonlyArray<readonly [number, number]>,
  w: number,
  h: number
): void {
  if (coords.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(lonToX(coords[0][0], w), latToY(coords[0][1], h));
  for (let i = 1; i < coords.length; i++) {
    ctx.lineTo(lonToX(coords[i][0], w), latToY(coords[i][1], h));
  }
  ctx.closePath();
}

/** Deterministic fast pseudo-random for repeatable surface detail. */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function createEarthDayTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const w = Math.round(1024 * scale);
  const h = Math.round(512 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Deep oceanic bathymetry base gradient (pole-to-equator rich marine blues)
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0.0, '#184b7a');
  oceanGrad.addColorStop(0.14, '#0c325e');
  oceanGrad.addColorStop(0.35, '#072752');
  oceanGrad.addColorStop(0.5, '#093468');
  oceanGrad.addColorStop(0.65, '#072752');
  oceanGrad.addColorStop(0.86, '#0d3666');
  oceanGrad.addColorStop(1.0, '#194d7a');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle abyssal ocean texture & mid-ocean ridge bathymetry shimmer
  ctx.save();
  ctx.strokeStyle = 'rgba(42, 138, 204, 0.16)';
  ctx.lineWidth = Math.max(2, 7 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Mid-Atlantic Ridge S-curve
  const marPoints: Array<[number, number]> = [
    [-20, 64], [-31, 48], [-38, 32], [-44, 16], [-30, 0], [-14, -15], [-14, -35], [-10, -52],
  ];
  marPoints.forEach(([lon, lat], idx) => {
    const x = lonToX(lon, w);
    const y = latToY(lat, h);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Soft ocean current & depth variations
  const currentBlobs = Math.round(60 * Math.max(0.5, scale));
  for (let i = 0; i < currentBlobs; i++) {
    const cx = hash2(i, 1.3) * w;
    const cy = (0.12 + hash2(i, 2.7) * 0.76) * h;
    const rx = (34 + hash2(i, 4.1) * 90) * scale;
    const ry = (14 + hash2(i, 5.9) * 34) * scale;
    const g = ctx.createRadialGradient(cx, cy, Math.max(1, 2 * scale), cx, cy, rx);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(28, 118, 186, 0.11)' : 'rgba(3, 18, 42, 0.18)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Turquoise continental shelf halo around all landmasses
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const poly of CONTINENT_POLYGONS) {
    traceContinentPath(ctx, poly.coords, w, h);
    ctx.strokeStyle = 'rgba(34, 184, 214, 0.24)';
    ctx.lineWidth = Math.max(3, 10 * scale);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(56, 212, 232, 0.28)';
    ctx.lineWidth = Math.max(1.5, 4 * scale);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Draw clipped land biome painting
  ctx.save();
  ctx.beginPath();
  for (const poly of CONTINENT_POLYGONS) {
    if (poly.coords.length === 0) continue;
    ctx.moveTo(lonToX(poly.coords[0][0], w), latToY(poly.coords[0][1], h));
    for (let i = 1; i < poly.coords.length; i++) {
      ctx.lineTo(lonToX(poly.coords[i][0], w), latToY(poly.coords[i][1], h));
    }
    ctx.closePath();
  }
  ctx.clip();

  // Base latitudinal vegetation & biome band across clipped continents
  const landGrad = ctx.createLinearGradient(0, 0, 0, h);
  landGrad.addColorStop(0.0, '#e8f1f8');   // Arctic ice
  landGrad.addColorStop(0.12, '#627d62');  // Tundra / boreal
  landGrad.addColorStop(0.24, '#2f6b3e');  // Boreal forest
  landGrad.addColorStop(0.34, '#6d8a47');  // Temperate / steppe
  landGrad.addColorStop(0.43, '#b89f69');  // Subtropical dry belt
  landGrad.addColorStop(0.5, '#1d6938');   // Equatorial rainforest
  landGrad.addColorStop(0.58, '#558742');  // Southern savanna
  landGrad.addColorStop(0.68, '#a68b58');  // Southern arid belt
  landGrad.addColorStop(0.78, '#4e7d47');  // Southern temperate
  landGrad.addColorStop(0.87, '#d5e4f0');  // Antarctic fringe
  landGrad.addColorStop(1.0, '#f0f6fc');   // Antarctic ice sheet
  ctx.fillStyle = landGrad;
  ctx.fillRect(0, 0, w, h);

  // Paint iconic regional biomes (Sahara, Amazon, Congo, Arabia, Australia Outback, Himalayas, Greenland)
  const paintBiomeBlob = (
    lon: number,
    lat: number,
    rxDeg: number,
    ryDeg: number,
    color: string
  ) => {
    const cx = lonToX(lon, w);
    const cy = latToY(lat, h);
    const rx = (rxDeg / 360) * w;
    const ry = (ryDeg / 180) * h;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Sahara & Sahel golden ochre
  paintBiomeBlob(12, 23, 34, 14, 'rgba(214, 181, 118, 0.95)');
  paintBiomeBlob(45, 22, 16, 10, 'rgba(208, 173, 112, 0.92)');
  // Gobi & Central Asian desert
  paintBiomeBlob(96, 42, 22, 9, 'rgba(189, 162, 109, 0.78)');
  // Australian Outback red-ochre
  paintBiomeBlob(133, -25, 19, 10, 'rgba(196, 128, 74, 0.88)');
  // Kalahari / Namib
  paintBiomeBlob(20, -23, 10, 9, 'rgba(194, 159, 98, 0.75)');
  // Amazon, Congo & SE Asia lush emerald rainforests
  paintBiomeBlob(-62, -5, 19, 12, 'rgba(22, 107, 52, 0.92)');
  paintBiomeBlob(21, 0, 14, 10, 'rgba(24, 110, 54, 0.92)');
  paintBiomeBlob(112, 0, 18, 11, 'rgba(22, 114, 58, 0.9)');
  // European & North American vibrant greens
  paintBiomeBlob(14, 50, 22, 10, 'rgba(56, 124, 68, 0.75)');
  paintBiomeBlob(-92, 42, 26, 12, 'rgba(52, 122, 66, 0.75)');
  // Snow-capped major mountain ranges (Himalayas, Andes, Rockies)
  paintBiomeBlob(86, 30, 14, 5, 'rgba(232, 240, 248, 0.82)');
  paintBiomeBlob(-70, -20, 4, 24, 'rgba(218, 226, 235, 0.58)');
  paintBiomeBlob(-112, 46, 6, 16, 'rgba(210, 222, 232, 0.52)');
  // Greenland ice cap
  paintBiomeBlob(-42, 73, 18, 13, 'rgba(238, 246, 252, 0.95)');

  // Fine organic terrain grain speckles for tactile realism
  const grainCount = Math.round(900 * Math.max(0.45, scale));
  for (let i = 0; i < grainCount; i++) {
    const gx = hash2(i, 9.1) * w;
    const gy = hash2(i, 13.7) * h;
    const r = Math.max(1, (1.5 + hash2(i, 17.3) * 5) * scale);
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(12, 34, 18, 0.08)';
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crisp subtle shoreline stroke
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(220, 244, 255, 0.22)';
  ctx.lineWidth = 1.1;
  for (const poly of CONTINENT_POLYGONS) {
    traceContinentPath(ctx, poly.coords, w, h);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createEarthRoughnessTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const w = Math.round(512 * scale);
  const h = Math.round(256 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth specular ocean (~0.24 roughness)
  ctx.fillStyle = '#3d3d3d';
  ctx.fillRect(0, 0, w, h);

  // Matte continental terrain (~0.84 roughness)
  for (const poly of CONTINENT_POLYGONS) {
    traceContinentPath(ctx, poly.coords, w, h);
    ctx.fillStyle = poly.biome === 'polar' ? '#9e9e9e' : '#d6d6d6';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createEarthBumpTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const w = Math.round(512 * scale);
  const h = Math.round(256 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Ocean basin low height
  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, w, h);

  // Raised continental platforms
  for (const poly of CONTINENT_POLYGONS) {
    traceContinentPath(ctx, poly.coords, w, h);
    ctx.fillStyle = '#888888';
    ctx.fill();
  }

  // Mountain ranges highest bump
  const mountainRidges: Array<[number, number, number, number]> = [
    [86, 30, 16, 6],   // Himalayas
    [-70, -20, 5, 26], // Andes
    [-112, 46, 7, 18], // Rockies
    [12, 46, 8, 4],    // Alps
    [36, -2, 5, 14],   // East African Highlands
  ];
  for (const [lon, lat, rxDeg, ryDeg] of mountainRidges) {
    const cx = lonToX(lon, w);
    const cy = latToY(lat, h);
    const rx = (rxDeg / 360) * w;
    const ry = (ryDeg / 180) * h;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, 'rgba(136,136,136,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createEarthNightLightsTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const w = Math.round(1024 * scale);
  const h = Math.round(512 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Clip city lights to continents so lights stay cleanly on land
  ctx.save();
  ctx.beginPath();
  for (const poly of CONTINENT_POLYGONS) {
    if (poly.coords.length === 0) continue;
    ctx.moveTo(lonToX(poly.coords[0][0], w), latToY(poly.coords[0][1], h));
    for (let i = 1; i < poly.coords.length; i++) {
      ctx.lineTo(lonToX(poly.coords[i][0], w), latToY(poly.coords[i][1], h));
    }
    ctx.closePath();
  }
  ctx.clip();

  const sparksPerCluster = Math.max(6, Math.round(14 * scale));
  for (let idx = 0; idx < CITY_LIGHT_CLUSTERS.length; idx++) {
    const [lon, lat, rawRad, intensity] = CITY_LIGHT_CLUSTERS[idx];
    const rad = Math.max(3, rawRad * scale);
    const cx = lonToX(lon, w);
    const cy = latToY(lat, h);

    // Warm urban metro halo
    const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, rad);
    g.addColorStop(0, `rgba(255, 224, 148, ${0.9 * intensity})`);
    g.addColorStop(0.42, `rgba(255, 168, 66, ${0.46 * intensity})`);
    g.addColorStop(1, 'rgba(255, 130, 30, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Crisp city pinpoint sparks around each metro corridor
    for (let j = 0; j < sparksPerCluster; j++) {
      const ang = hash2(idx * 17 + j, 3.1) * Math.PI * 2;
      const dist = hash2(idx * 23 + j, 7.7) * rad * 0.82;
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist * 0.72;
      ctx.fillStyle = `rgba(255, 238, 186, ${0.65 + hash2(idx, j) * 0.35})`;
      const dotSize = Math.max(1.2, 1.8 * scale);
      ctx.fillRect(sx, sy, dotSize, dotSize);
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createEarthCloudsTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const w = Math.round(1024 * scale);
  const h = Math.round(512 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Equatorial ITCZ cloud wisps & mid-latitude cyclone swirls
  const cloudCount = Math.round(190 * Math.max(0.55, scale));
  for (let i = 0; i < cloudCount; i++) {
    const cx = hash2(i, 1.7) * w;
    // Favor equatorial band & mid-latitude storm tracks
    const bandChoice = i % 3;
    const baseY =
      bandChoice === 0
        ? h * (0.44 + hash2(i, 2.3) * 0.12)
        : bandChoice === 1
          ? h * (0.14 + hash2(i, 2.9) * 0.18)
          : h * (0.68 + hash2(i, 3.7) * 0.18);
    const rx = (18 + hash2(i, 4.9) * 58) * scale;
    const ry = (6 + hash2(i, 6.1) * 18) * scale;
    const alpha = 0.14 + hash2(i, 7.3) * 0.28;
    const rot = (hash2(i, 8.9) - 0.5) * 0.45;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(240, 248, 255, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createMagmaTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const size = Math.round(512 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c1406';
  ctx.fillRect(0, 0, size, size);

  // Convective glowing magma cells (tiled smoothly across edges)
  const cellCount = Math.round(85 * Math.max(0.55, scale));
  for (let i = 0; i < cellCount; i++) {
    const cx = hash2(i, 11.2) * size;
    const cy = hash2(i, 19.8) * size;
    const r = (22 + hash2(i, 29.4) * 56) * scale;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, r * 0.06, px, py, r);
        g.addColorStop(0, i % 3 === 0 ? 'rgba(255, 244, 168, 0.94)' : 'rgba(255, 164, 46, 0.88)');
        g.addColorStop(0.45, 'rgba(234, 88, 12, 0.65)');
        g.addColorStop(0.8, 'rgba(124, 24, 8, 0.28)');
        g.addColorStop(1, 'rgba(60, 10, 4, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createRockStrataTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const w = Math.round(512 * scale);
  const h = Math.round(256 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bands = [
    { stop: 0.0, color: '#4d7c4f' },   // Surface topsoil / vegetation
    { stop: 0.14, color: '#8f6c4a' },  // Upper sedimentary sandstone
    { stop: 0.34, color: '#785a43' },  // Reddish siltstone
    { stop: 0.56, color: '#5c534c' },  // Compressed limestone/shale
    { stop: 0.78, color: '#424752' },  // Deep basaltic/granitic lower crust
    { stop: 1.0, color: '#2b2f38' },   // Lithospheric base
  ];
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  bands.forEach((b) => grad.addColorStop(b.stop, b.color));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle wavy geological bedding lines
  for (let row = 0; row < 16; row++) {
    const baseY = (row / 16) * h;
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(255, 242, 224, 0.12)' : 'rgba(12, 16, 24, 0.18)';
    ctx.lineWidth = Math.max(1, (2 + (row % 3)) * scale);
    ctx.beginPath();
    const step = Math.max(8, Math.round(16 * scale));
    for (let x = 0; x <= w; x += step) {
      const wave = Math.sin((x / w) * Math.PI * 4 + row) * 3.5 * scale;
      if (x === 0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.stroke();
  }

  // Mineral speckle grain
  const specks = Math.round(600 * Math.max(0.45, scale));
  for (let i = 0; i < specks; i++) {
    const x = hash2(i, 4.4) * w;
    const y = hash2(i, 8.8) * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, Math.max(1, 2.2 * scale), Math.max(1, 1.5 * scale));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createSunSurfaceTexture(maxAniso: number, scale: number): THREE.CanvasTexture {
  const size = Math.round(512 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, size, size);

  const granules = Math.round(140 * Math.max(0.5, scale));
  for (let i = 0; i < granules; i++) {
    const cx = hash2(i, 31.1) * size;
    const cy = hash2(i, 41.7) * size;
    const r = (12 + hash2(i, 53.3) * 38) * scale;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    if (i % 4 === 0) {
      g.addColorStop(0, 'rgba(255, 253, 224, 0.95)');
      g.addColorStop(0.5, 'rgba(253, 224, 71, 0.55)');
      g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else {
      g.addColorStop(0, 'rgba(234, 88, 12, 0.62)');
      g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.22, 'rgba(255, 255, 255, 0.72)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPlanetLabTextures(
  renderer: THREE.WebGLRenderer,
  options?: PlanetLabTextureOptions
): PlanetLabTextureBundle {
  const scale = Math.max(0.35, Math.min(1, options?.textureScale ?? 1));
  const capAniso = options?.maxAnisotropy ?? 8;
  const maxAniso = Math.min(capAniso, renderer.capabilities.getMaxAnisotropy() || 1);
  const earthDayMap = createEarthDayTexture(maxAniso, scale);
  const earthRoughnessMap = createEarthRoughnessTexture(maxAniso, scale);
  const earthBumpMap = createEarthBumpTexture(maxAniso, scale);
  const earthNightMap = createEarthNightLightsTexture(maxAniso, scale);
  const earthCloudsMap = createEarthCloudsTexture(maxAniso, scale);
  const magmaMap = createMagmaTexture(maxAniso, scale);
  const strataMap = createRockStrataTexture(maxAniso, scale);
  const sunMap = createSunSurfaceTexture(maxAniso, scale);
  const glowSprite = createGlowSpriteTexture();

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
