import * as THREE from 'three';

/**
 * Generates an optically silky, single-softbox procedural studio environment map via PMREM.
 *
 * Unlike Three.js's multi-panel `RoomEnvironment` (which reflects 5-6 harsh rectangular white
 * walls as polka-dots on glossy clearcoat spheres), this analytical sky-dome shader produces
 * ONE continuous curved upper-left liquid-glass studio highlight aligned to `(-0.626, 0.394, 0.672)`
 * — matching `ThreeEarthCanvas`'s `sunKey (-540, 340, 580)` and `SolarSystemIntroCanvas`'s
 * camera-locked `earthGlossLight` — plus a delicate lower-right azure horizon rim fill.
 */
export function createSmoothStudioEnvTexture(
  renderer: THREE.WebGLRenderer,
  isLight: boolean
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(24, 32, 20);
  const domeMat = new THREE.ShaderMaterial({
    uniforms: {
      uIsLight: { value: isLight ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uIsLight;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float yMix = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

        // Smooth ambient dome gradient (no seams, no harsh box walls)
        vec3 darkNadir = vec3(0.02, 0.06, 0.14);
        vec3 darkHorizon = vec3(0.05, 0.14, 0.30);
        vec3 darkZenith = vec3(0.09, 0.24, 0.48);
        vec3 darkBase = mix(mix(darkNadir, darkHorizon, smoothstep(0.0, 0.5, yMix)), darkZenith, smoothstep(0.45, 1.0, yMix));

        vec3 lightNadir = vec3(0.32, 0.58, 0.84);
        vec3 lightHorizon = vec3(0.58, 0.80, 0.96);
        vec3 lightZenith = vec3(0.86, 0.94, 1.0);
        vec3 lightBase = mix(mix(lightNadir, lightHorizon, smoothstep(0.0, 0.5, yMix)), lightZenith, smoothstep(0.45, 1.0, yMix));

        vec3 col = mix(darkBase, lightBase, uIsLight);

        // Primary upper-left-front studio softbox matching ThreeEarthCanvas sunKey (-540, 340, 580)
        vec3 keyDir = normalize(vec3(-0.626, 0.394, 0.672));
        float keyDot = max(0.0, dot(d, keyDir));
        float softBroad = pow(keyDot, 5.0);
        float softCore = pow(keyDot, 20.0);
        col += vec3(0.84, 0.94, 1.0) * softBroad * mix(0.46, 0.54, uIsLight);
        col += vec3(1.0, 0.99, 0.97) * softCore * mix(1.38, 1.48, uIsLight);

        // Gentle lower-right azure rim fill matching ThreeEarthCanvas rimBack (520, -240, -240)
        vec3 rimDir = normalize(vec3(0.68, -0.34, -0.45));
        float rimDot = max(0.0, dot(d, rimDir));
        col += vec3(0.22, 0.72, 0.98) * pow(rimDot, 4.0) * mix(0.34, 0.24, uIsLight);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(domeMesh);

  const envRT = pmrem.fromScene(envScene, 0.04);

  domeGeo.dispose();
  domeMat.dispose();
  pmrem.dispose();

  return envRT;
}
