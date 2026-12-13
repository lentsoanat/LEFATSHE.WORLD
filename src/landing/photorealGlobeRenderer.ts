/**
 * Lightweight zero-dependency WebGL2 ray-sphere photorealistic Earth renderer
 * for the landing page Satellite view.
 *
 * Matches the in-app ThreeEarthCanvas Satellite appearance (NASA Blue Marble Next Gen,
 * SRTM topographical relief hillshade, water-masked ocean sun glint, drifting wispy
 * orbital clouds with subtle surface shadows, and dual-layer Rayleigh atmospheric glow)
 * while aligning 1:1 with d3-geo's geoOrthographic().rotate([lon, lat, gamma]).
 */

const BLUE_MARBLE_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg';
const EARTH_TOPOLOGY_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png';
const EARTH_WATER_URL =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png';

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
const vec2 POSITIONS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vNdc;
void main() {
  vNdc = POSITIONS[gl_VertexID];
  gl_Position = vec4(vNdc, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 vNdc;
out vec4 fragColor;

uniform sampler2D uBlueMarble;
uniform sampler2D uTopoMap;
uniform sampler2D uWaterMap;
uniform sampler2D uCloudMap;

uniform vec3 uRotationRad;   // (deltaLambda, deltaPhi, deltaGamma) matching d3 geoOrthographic.rotate()
uniform float uSpanFactor;   // half-canvas extent / sphere radius (e.g. 1.24 so outer halo fits cleanly)
uniform float uPixelSize;    // sphere-normalized pixel width (uSpanFactor * 2.0 / canvasPx)
uniform float uCloudShift;   // longitudinal cloud drift in [0, 1)
uniform float uMarbleBlend;  // 0 -> 1 smooth fade as Blue Marble uploads
uniform float uTopoReady;    // 0 or 1
uniform float uWaterReady;   // 0 or 1

const float PI = 3.14159265358979323846;
const float TWO_PI = 6.28318530717958647692;

// Matches ThreeEarthCanvas sunKey (-2.6, 1.8, 3.8) normalized in view space (+X right, +Y up, +Z toward viewer)
const vec3 SUN_DIR = normalize(vec3(-0.525, 0.365, 0.768));

vec4 sampleEquirect(sampler2D tex, vec2 uv, vec3 dPdx, vec3 dPdy, vec3 P) {
  float horiz = max(length(P.xy), 0.06);
  vec3 tLon = vec3(-P.y / horiz, P.x / horiz, 0.0);
  float dudx = dot(dPdx, tLon) / (TWO_PI * horiz);
  float dudy = dot(dPdy, tLon) / (TWO_PI * horiz);
  float cosLat = max(sqrt(max(0.0, 1.0 - P.z * P.z)), 0.06);
  float dvdx = -dPdx.z / (PI * cosLat);
  float dvdy = -dPdy.z / (PI * cosLat);
  return textureGrad(tex, uv, vec2(dudx, dvdx), vec2(dudy, dvdy));
}

void main() {
  vec2 pos = vNdc * uSpanFactor;
  float r2 = dot(pos, pos);
  float r = sqrt(r2);

  // Outer Rayleigh atmospheric scatter halo extending gracefully past the horizon
  float outerHaloMask = smoothstep(1.22, 0.992, r);
  float outerFalloff = pow(clamp((1.22 - r) / 0.228, 0.0, 1.0), 2.85);
  vec2 rimDir2d = r > 1e-4 ? pos / r : vec2(0.0, 1.0);
  float rimSun = dot(vec3(rimDir2d, 0.15), SUN_DIR);
  float sunLimbBoost = 0.42 + 0.58 * smoothstep(-0.45, 0.75, rimSun);
  vec3 outerGlowColor = mix(vec3(0.07, 0.42, 0.88), vec3(0.32, 0.78, 0.99), sunLimbBoost);
  float outerGlowAlpha = outerFalloff * outerHaloMask * (0.42 * sunLimbBoost + 0.10);

  // Smooth anti-aliased sphere silhouette edge
  float edgeWidth = max(uPixelSize * 1.15, 0.0022);
  float sphereMask = 1.0 - smoothstep(1.0 - edgeWidth, 1.0 + edgeWidth * 0.35, r);

  if (sphereMask <= 0.001) {
    fragColor = vec4(outerGlowColor * outerGlowAlpha, outerGlowAlpha);
    return;
  }

  float w = sqrt(max(0.0, 1.0 - min(r2, 0.999999)));
  vec3 Nview = normalize(vec3(pos.x, pos.y, w));

  // Exact inverse of d3-geo geoOrthographic().rotate([deltaLambda, deltaPhi, deltaGamma])
  float dLam = uRotationRad.x;
  float dPhi = uRotationRad.y;
  float dGam = uRotationRad.z;

  float cG = cos(dGam);
  float sG = sin(dGam);
  float y2 = pos.x * cG + pos.y * sG;
  float z2 = pos.y * cG - pos.x * sG;
  float x2 = w;

  float cP = cos(dPhi);
  float sP = sin(dPhi);
  float x1 = x2 * cP + z2 * sP;
  float y1 = y2;
  float z1 = z2 * cP - x2 * sP;

  vec3 P = normalize(vec3(x1, y1, z1));
  vec3 dPdx = dFdx(P);
  vec3 dPdy = dFdy(P);

  float lat = asin(clamp(P.z, -1.0, 1.0));
  float lon = atan(P.y, P.x) - dLam;

  vec2 uv = vec2(fract(lon / TWO_PI + 0.5), clamp(0.5 - lat / PI, 0.0015, 0.9985));

  // Procedural oceanic fallback while NASA Blue Marble streams in
  float latAbs = abs(lat) / (PI * 0.5);
  vec3 fallbackBase = mix(vec3(0.05, 0.24, 0.48), vec3(0.02, 0.11, 0.28), smoothstep(0.15, 0.92, latAbs));

  vec3 marbleRgb = sampleEquirect(uBlueMarble, uv, dPdx, dPdy, P).rgb;
  // Gently enrich Blue Marble saturation & contrast so orbital continents read crisply
  float luma = dot(marbleRgb, vec3(0.299, 0.587, 0.114));
  marbleRgb = mix(vec3(luma), marbleRgb, 1.12);
  marbleRgb = pow(max(marbleRgb, vec3(0.0)), vec3(0.95));

  vec3 surfaceColor = mix(fallbackBase, marbleRgb, uMarbleBlend);

  // Land vs Ocean mask from NASA water mask (1.0 = ocean, 0.0 = land)
  float waterMask = uWaterReady > 0.5
    ? smoothstep(0.30, 0.68, sampleEquirect(uWaterMap, uv, dPdx, dPdy, P).r)
    : smoothstep(0.02, 0.12, surfaceColor.b - max(surfaceColor.r, surfaceColor.g) * 0.92);
  float landMask = 1.0 - waterMask;

  // SRTM topographical bump / hillshade relief on continents
  vec3 Nlit = Nview;
  if (uTopoReady > 0.5 && landMask > 0.02 && uMarbleBlend > 0.05) {
    float du = 0.0012;
    float dv = 0.0024;
    float hC = texture(uTopoMap, uv).r;
    float hR = texture(uTopoMap, vec2(fract(uv.x + du), uv.y)).r;
    float hU = texture(uTopoMap, vec2(uv.x, clamp(uv.y - dv, 0.001, 0.999))).r;
    float dHx = (hR - hC) * 4.2 * landMask * uMarbleBlend;
    float dHy = (hU - hC) * 4.2 * landMask * uMarbleBlend;

    // Build screen-aligned tangent basis from view normal
    vec3 upRef = abs(Nview.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(upRef, Nview));
    vec3 B = cross(Nview, T);
    Nlit = normalize(Nview - T * dHx - B * dHy);
  }

  // Sunlit directional diffuse + soft hemisphere ambient fill + twilight warmth
  float ndotlRaw = dot(Nlit, SUN_DIR);
  float ndotlSphere = dot(Nview, SUN_DIR);
  float diffuse = smoothstep(-0.26, 0.88, ndotlRaw);
  float deepShadow = smoothstep(-0.62, 0.12, ndotlSphere);
  float ambient = mix(0.14, 0.34, deepShadow);
  float sunEnergy = ambient + diffuse * 1.08;

  // Rich oceanic deep-navy tint in shadow hemisphere matching ThreeEarthCanvas
  vec3 litSurface = surfaceColor * sunEnergy;
  litSurface = mix(litSurface, surfaceColor * vec3(0.24, 0.36, 0.58), (1.0 - deepShadow) * 0.42);

  // Realistic water-masked ocean specular sun glint + subtle studio clearcoat sheen
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(SUN_DIR + V);
  float ndoth = max(0.0, dot(Nlit, H));
  float oceanSpecBroad = pow(ndoth, 24.0) * 0.24 * waterMask;
  float oceanSpecSharp = pow(ndoth, 110.0) * 0.42 * waterMask;
  float landSheen = pow(ndoth, 18.0) * 0.035 * landMask;
  float specSunGate = smoothstep(-0.08, 0.32, ndotlSphere);
  vec3 specColor = vec3(0.84, 0.95, 1.0) * (oceanSpecBroad + oceanSpecSharp + landSheen) * specSunGate;

  // Drifting wispy orbital cloud deck + subtle surface shadow cast onto continents/oceans
  vec2 cloudUv = vec2(fract(uv.x - uCloudShift), uv.y);
  vec2 shadowUv = vec2(fract(uv.x - uCloudShift + 0.0045), clamp(uv.y + 0.0032, 0.0015, 0.9985));
  float cloudDensity = sampleEquirect(uCloudMap, cloudUv, dPdx, dPdy, P).a * 0.42;
  float cloudShadow = sampleEquirect(uCloudMap, shadowUv, dPdx, dPdy, P).a * 0.22 * smoothstep(-0.05, 0.45, ndotlSphere);

  litSurface *= (1.0 - cloudShadow);
  litSurface += specColor * (1.0 - cloudDensity * 0.85);

  vec3 cloudLit = mix(vec3(0.22, 0.34, 0.54), vec3(0.97, 0.99, 1.0), smoothstep(-0.24, 0.65, ndotlSphere));
  vec3 combined = mix(litSurface, cloudLit, cloudDensity);

  // Inner Rayleigh Fresnel atmospheric scattering hugging the spherical limb
  float fresnel = pow(1.0 - clamp(Nview.z, 0.0, 1.0), 3.1);
  float limbSun = smoothstep(-0.32, 0.68, ndotlSphere);
  vec3 rayleighCol = mix(vec3(0.12, 0.50, 0.94), vec3(0.62, 0.88, 1.0), limbSun * 0.72);
  float innerLimbStrength = fresnel * (0.30 + 0.58 * limbSun);
  combined += rayleighCol * innerLimbStrength;

  // Subtle upper-left specular clearcoat rim polish matching ThreeEarthCanvas clearcoat
  float rimSheen = pow(1.0 - clamp(Nview.z, 0.0, 1.0), 5.2) * 0.16 * limbSun;
  combined += vec3(0.82, 0.94, 1.0) * rimSheen;

  // Soft filmic tone-curve to prevent blown highlights while keeping crisp satellite contrast
  combined = combined / (1.0 + combined * 0.16);

  // Exact Porter-Duff premultiplied "over" composite of planet interior over outer Rayleigh halo
  vec3 outRgb = combined * sphereMask + (outerGlowColor * outerGlowAlpha) * (1.0 - sphereMask);
  float outAlpha = sphereMask + outerGlowAlpha * (1.0 - sphereMask);
  fragColor = vec4(outRgb, outAlpha);
}
`;

/**
 * Procedural wispy trade-wind & cyclonic orbital cloud deck matching ThreeEarthCanvas.
 */
function createProceduralCloudCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, w, h);
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const cx = rand() * w;
    const latBias = (rand() - 0.5) * 1.72;
    const cy = h * (0.5 + latBias * 0.44);
    const rx = 20 + rand() * 88;
    const ry = 4.5 + rand() * 19;
    const rot = (rand() - 0.5) * 0.46;
    const alpha = 0.04 + rand() * 0.13;

    const drawWrappedPuff = (offsetX: number) => {
      ctx.save();
      ctx.translate(cx + offsetX, cy);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(240, 248, 255, ${(alpha * 0.45).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawWrappedPuff(0);
    if (cx - rx < 0) drawWrappedPuff(w);
    if (cx + rx > w) drawWrappedPuff(-w);
  }

  return canvas;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createPlaceholderTexture(
  gl: WebGL2RenderingContext,
  r: number,
  g: number,
  b: number,
  a: number
): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([r, g, b, a])
  );
  return tex;
}

export interface PhotorealLandingGlobeRenderer {
  /** Renders the photorealistic satellite Earth onto its internal WebGL2 canvas and returns it for compositing. */
  render: (params: {
    radiusCssPx: number;
    dpr: number;
    rotationDeg: [number, number, number];
    cloudShift: number;
    nowMs: number;
  }) => { canvas: HTMLCanvasElement; spanFactor: number } | null;
  isBlueMarbleLoaded: () => boolean;
  dispose: () => void;
}

/**
 * Instantiates a self-contained WebGL2 realistic satellite globe renderer.
 * Returns null if WebGL2 or shader compilation is unavailable so callers fall back cleanly.
 */
export function createPhotorealLandingGlobeRenderer(
  onTextureUpdated?: () => void
): PhotorealLandingGlobeRenderer | null {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const uBlueMarbleLoc = gl.getUniformLocation(program, 'uBlueMarble');
  const uTopoMapLoc = gl.getUniformLocation(program, 'uTopoMap');
  const uWaterMapLoc = gl.getUniformLocation(program, 'uWaterMap');
  const uCloudMapLoc = gl.getUniformLocation(program, 'uCloudMap');
  const uRotationRadLoc = gl.getUniformLocation(program, 'uRotationRad');
  const uSpanFactorLoc = gl.getUniformLocation(program, 'uSpanFactor');
  const uPixelSizeLoc = gl.getUniformLocation(program, 'uPixelSize');
  const uCloudShiftLoc = gl.getUniformLocation(program, 'uCloudShift');
  const uMarbleBlendLoc = gl.getUniformLocation(program, 'uMarbleBlend');
  const uTopoReadyLoc = gl.getUniformLocation(program, 'uTopoReady');
  const uWaterReadyLoc = gl.getUniformLocation(program, 'uWaterReady');

  const marbleTex = createPlaceholderTexture(gl, 12, 48, 96, 255);
  const topoTex = createPlaceholderTexture(gl, 0, 0, 0, 255);
  const waterTex = createPlaceholderTexture(gl, 255, 255, 255, 255);
  const cloudTex = gl.createTexture();

  if (!marbleTex || !topoTex || !waterTex || !cloudTex || !vao) {
    if (marbleTex) gl.deleteTexture(marbleTex);
    if (topoTex) gl.deleteTexture(topoTex);
    if (waterTex) gl.deleteTexture(waterTex);
    if (cloudTex) gl.deleteTexture(cloudTex);
    if (vao) gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    return null;
  }

  // Upload procedural wispy cloud deck immediately (zero network latency)
  const cloudCanvas = createProceduralCloudCanvas();
  gl.bindTexture(gl.TEXTURE_2D, cloudTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cloudCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);

  let disposed = false;
  let blueMarbleLoadedAt = 0;
  let topoReady = false;
  let waterReady = false;
  let lastCanvasPx = 0;

  const uploadImageTexture = (
    tex: WebGLTexture,
    img: HTMLImageElement,
    onDone: () => void
  ) => {
    if (disposed || gl.isContextLost()) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    onDone();
    onTextureUpdated?.();
  };

  const loadRemoteTexture = (url: string, tex: WebGLTexture, onDone: () => void) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => uploadImageTexture(tex, img, onDone);
    img.onerror = () => {
      // Non-fatal: graceful fallback remains active if offline or CDN unreachable
    };
    img.src = url;
  };

  loadRemoteTexture(BLUE_MARBLE_URL, marbleTex, () => {
    blueMarbleLoadedAt = performance.now();
  });
  loadRemoteTexture(EARTH_TOPOLOGY_URL, topoTex, () => {
    topoReady = true;
  });
  loadRemoteTexture(EARTH_WATER_URL, waterTex, () => {
    waterReady = true;
  });

  const SPAN_FACTOR = 1.24;
  const DEG_TO_RAD = Math.PI / 180;

  const render: PhotorealLandingGlobeRenderer['render'] = ({
    radiusCssPx,
    dpr,
    rotationDeg,
    cloudShift,
    nowMs,
  }) => {
    if (disposed || gl.isContextLost() || radiusCssPx < 8) return null;

    // Size strictly to the globe + outer atmospheric halo bounding box (much faster than full-screen shading)
    const targetPx = Math.min(1280, Math.max(128, Math.ceil(radiusCssPx * SPAN_FACTOR * 2 * dpr)));
    if (Math.abs(targetPx - lastCanvasPx) >= 2) {
      lastCanvasPx = targetPx;
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, marbleTex);
    gl.uniform1i(uBlueMarbleLoc, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, topoTex);
    gl.uniform1i(uTopoMapLoc, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, waterTex);
    gl.uniform1i(uWaterMapLoc, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, cloudTex);
    gl.uniform1i(uCloudMapLoc, 3);

    gl.uniform3f(
      uRotationRadLoc,
      rotationDeg[0] * DEG_TO_RAD,
      rotationDeg[1] * DEG_TO_RAD,
      rotationDeg[2] * DEG_TO_RAD
    );
    gl.uniform1f(uSpanFactorLoc, SPAN_FACTOR);
    gl.uniform1f(uPixelSizeLoc, (SPAN_FACTOR * 2) / Math.max(1, canvas.width));
    gl.uniform1f(uCloudShiftLoc, ((cloudShift % 1) + 1) % 1);

    const marbleBlend =
      blueMarbleLoadedAt > 0
        ? Math.min(1, Math.max(0.05, (nowMs - blueMarbleLoadedAt) / 260))
        : 0;
    gl.uniform1f(uMarbleBlendLoc, marbleBlend);
    gl.uniform1f(uTopoReadyLoc, topoReady ? 1 : 0);
    gl.uniform1f(uWaterReadyLoc, waterReady ? 1 : 0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { canvas, spanFactor: SPAN_FACTOR };
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    gl.deleteTexture(marbleTex);
    gl.deleteTexture(topoTex);
    gl.deleteTexture(waterTex);
    gl.deleteTexture(cloudTex);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    canvas.width = 0;
    canvas.height = 0;
  };

  return {
    render,
    isBlueMarbleLoaded: () => blueMarbleLoadedAt > 0,
    dispose,
  };
}
