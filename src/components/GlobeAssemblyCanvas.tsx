import { useEffect, useMemo, useRef } from 'react';
import { geoArea, geoGraticule, geoNaturalEarth1, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import type { ProjectionMode, VisualTheme } from '../types/atlas';
import type { WorldFeatureProperties } from '../services/dataService';
import {
  PLANET_ASSEMBLY_DURATION_MS,
  SOLAR_HANDOFF_ASSEMBLY_PREROLL,
  buildPlanetAssemblyPlan,
  clamp01,
  computeRotatingAssemblyLambda,
  evaluateCountryAssemblyFrame,
  evaluateGlobeThudImpulse,
  evaluatePlanetEvolutionStage,
  isCoordOnVisibleHemisphere,
  smootherStep,
  type GlobeThudImpact,
} from '../utils/planetAssembly';
import { ATLAS_NATURAL_SPIN_DEG_PER_SEC } from '../utils/solarSystemIntro';
import { featureCountryCcn3 } from '../utils/atlasFeatureIds';
import { detectWebGLCapability } from '../utils/webglSupport';
import type { MorphFeatureStyle } from './ProjectionMorphCanvas';

interface AssemblyTargetCountry {
  iso3: string;
  ccn3?: string | null;
  name: string;
  lonLat: [number, number];
}

function matchesAssemblyTargetCountry(
  feature: Feature<Geometry, WorldFeatureProperties>,
  target: AssemblyTargetCountry
): boolean {
  if (target.ccn3) {
    const featCcn3 = featureCountryCcn3(feature);
    if (featCcn3 && featCcn3 === target.ccn3) return true;
  }
  const featName = (feature.properties?.name || '').trim().toLowerCase();
  const targetName = target.name.trim().toLowerCase();
  return Boolean(featName && targetName && featName === targetName);
}

interface GlobeAssemblyCanvasProps {
  width: number;
  height: number;
  projectionMode: ProjectionMode;
  rotation3d: [number, number, number];
  zoom3d: number;
  globeCenterOffset?: { x: number; y: number };
  center2d: [number, number];
  baseScale2d: number;
  styledFeatures: MorphFeatureStyle[];
  visualTheme: VisualTheme;
  showGraticule: boolean;
  useThreeUnderlay: boolean;
  expectThreeUnderlay?: boolean;
  fromSolarIntro?: boolean;
  naturalSpinEnabled?: boolean;
  targetCountry?: AssemblyTargetCountry | null;
  onThreeReveal?: (alpha: number) => void;
  onEvolutionFrame?: (threeAlpha: number, svgHandoffAlpha: number) => void;
  onRotationFrame?: (rotation3d: [number, number, number]) => void;
  onComplete: (finalRotation3d?: [number, number, number]) => void;
}

const GRATICULE_GEO = geoGraticule().step([20, 20])();

interface PreparedAssemblyPiece {
  featureIndex: number;
  feature: Feature<Geometry, WorldFeatureProperties>;
  centroid: [number, number];
  /** Normalized tactile landmass weight in [0.35, 1.0] for subtle thud recoil scaling. */
  impactWeight: number;
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  startT: number;
  endT: number;
  swirlAngle: number;
  launchDistFactor: number;
  /** Pre-baked 2D path & centroid when running in static 2D projection mode. */
  staticPath2d: Path2D | null;
  staticCentroid2d: [number, number] | null;
}

/**
 * Hardware-composited 60fps planetary genesis & tactile continent plug-in entrance.
 *
 * Earth keeps rotating continuously at its exact natural planetary speed (`8.5 deg/sec`
 * eastward, matching the Play / Auto-Spin button) while countries descend in choreographed
 * continental waves with soft ocean drop-shadows, tactile elastic socket-lock plug-in settle,
 * glowing coastline seams, and expanding ocean ripples anchored to the turning planet —
 * then smoothly evolves into the live rotating Three.js 3D Earth + SVG with zero pause or pop.
 */
export function GlobeAssemblyCanvas({
  width,
  height,
  projectionMode,
  rotation3d,
  zoom3d,
  globeCenterOffset = { x: 0, y: 0 },
  center2d,
  baseScale2d,
  styledFeatures,
  visualTheme,
  showGraticule,
  useThreeUnderlay,
  expectThreeUnderlay = false,
  fromSolarIntro = false,
  naturalSpinEnabled = true,
  targetCountry = null,
  onThreeReveal,
  onEvolutionFrame,
  onRotationFrame,
  onComplete,
}: GlobeAssemblyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacksRef = useRef({
    onThreeReveal,
    onEvolutionFrame,
    onRotationFrame,
    onComplete,
  });
  callbacksRef.current = {
    onThreeReveal,
    onEvolutionFrame,
    onRotationFrame,
    onComplete,
  };

  // Keep dynamic props in refs so mid-flight data arrival (choropleth colors, Three.js readiness)
  // smoothly blends in-place without EVER restarting the planetary evolution from 0.
  const useThreeRef = useRef(useThreeUnderlay);
  useThreeRef.current = useThreeUnderlay;
  const expectThreeRef = useRef(expectThreeUnderlay);
  expectThreeRef.current = expectThreeUnderlay;
  const themeRef = useRef(visualTheme);
  themeRef.current = visualTheme;
  const naturalSpinRef = useRef(naturalSpinEnabled);
  naturalSpinRef.current = naturalSpinEnabled;
  const targetCountryRef = useRef(targetCountry);
  targetCountryRef.current = targetCountry;
  const elapsedMsRef = useRef(
    fromSolarIntro ? PLANET_ASSEMBLY_DURATION_MS * SOLAR_HANDOFF_ASSEMBLY_PREROLL : 0
  );
  const dampedThreeAlphaRef = useRef(0);

  // Snapshot initial projection & camera framing once so external state updates never restart mid-flight.
  const initialCameraRef = useRef({
    rotation3d: [...rotation3d] as [number, number, number],
    zoom3d,
    globeCenterOffset: { x: globeCenterOffset.x, y: globeCenterOffset.y },
    center2d: [...center2d] as [number, number],
    baseScale2d,
    showGraticule,
  });

  // Snapshot initial feature geometry once for the entrance (live choropleth colors sync in-place below)
  const initialFeaturesRef = useRef<MorphFeatureStyle[] | null>(null);
  if (!initialFeaturesRef.current && styledFeatures.length > 0) {
    initialFeaturesRef.current = styledFeatures;
  }
  const baseFeatures = initialFeaturesRef.current ?? styledFeatures;

  const prepared = useMemo(() => {
    if (width <= 0 || height <= 0 || baseFeatures.length === 0) return null;

    const cam = initialCameraRef.current;
    const cx = width * 0.5 + cam.globeCenterOffset.x;
    const cy = height * 0.5 * (projectionMode === '3d' ? 1.01 : 1.02) + cam.globeCenterOffset.y;
    const radius = Math.min(width, height) * 0.4 * Math.max(0.4, cam.zoom3d);

    // Mid-assembly focal center (accounts for natural eastward rotation during assembly,
    // or radiates directly outward from the searched destination country when targeted!)
    const midLambda =
      projectionMode === '3d' && naturalSpinRef.current
        ? computeRotatingAssemblyLambda(cam.rotation3d[0], (PLANET_ASSEMBLY_DURATION_MS / 1000) * 0.42)
        : cam.rotation3d[0];
    const focalLonLat: [number, number] = targetCountryRef.current
      ? targetCountryRef.current.lonLat
      : projectionMode === '3d'
        ? [-midLambda, -cam.rotation3d[1]]
        : cam.center2d;

    const rawFeatures = baseFeatures.map((s) => s.feature);
    const plan = buildPlanetAssemblyPlan(rawFeatures, focalLonLat);

    let proj2dPathGen: ReturnType<typeof geoPath> | null = null;
    let graticulePath2d: Path2D | null = null;
    if (projectionMode === '2d') {
      const proj2d = geoNaturalEarth1()
        .center(cam.center2d)
        .scale(cam.baseScale2d)
        .translate([
          width * 0.52 + cam.globeCenterOffset.x,
          height * 0.51 + cam.globeCenterOffset.y,
        ]);
      proj2dPathGen = geoPath(proj2d);
      const gd = cam.showGraticule ? proj2dPathGen(GRATICULE_GEO) : null;
      graticulePath2d = gd ? new Path2D(gd) : null;
    }

    const pieces: PreparedAssemblyPiece[] = [];
    for (let i = 0; i < plan.length; i++) {
      const spec = plan[i];
      const item = baseFeatures[spec.index];
      if (!item) continue;

      let staticPath2d: Path2D | null = null;
      let staticCentroid2d: [number, number] | null = null;
      if (proj2dPathGen) {
        const d = proj2dPathGen(spec.feature as Feature<Geometry, WorldFeatureProperties>);
        if (!d) continue;
        staticPath2d = new Path2D(d);
        const cPt = proj2dPathGen.centroid(spec.feature as Feature<Geometry>);
        staticCentroid2d =
          cPt && Number.isFinite(cPt[0]) && Number.isFinite(cPt[1]) ? [cPt[0], cPt[1]] : [cx, cy];
      }

      const rawArea = geoArea(spec.feature as Feature<Geometry>);
      const impactWeight = Math.max(0.35, Math.min(1.0, 0.36 + Math.sqrt(Math.max(0, rawArea)) * 1.45));

      pieces.push({
        featureIndex: spec.index,
        feature: spec.feature as Feature<Geometry, WorldFeatureProperties>,
        centroid: spec.centroid,
        impactWeight,
        fill: item.fill && item.fill !== 'transparent' ? item.fill : '#1E3A5F',
        fillOpacity: Math.max(0.44, item.fillOpacity || 0.86),
        stroke: item.stroke && item.stroke !== 'none' ? item.stroke : 'rgba(148, 163, 184, 0.36)',
        strokeWidth: item.strokeWidth || 0.65,
        startT: spec.startT,
        endT: spec.endT,
        swirlAngle: spec.swirlAngle,
        launchDistFactor: spec.launchDistFactor,
        staticPath2d,
        staticCentroid2d,
      });
    }

    // Re-normalize staggered start/end cleanly across visible hemisphere pieces so
    // continental waves flow continuously right after the blue planet arrives from space.
    const visiblePieces =
      projectionMode === '3d'
        ? pieces.filter(
            (p) =>
              isCoordOnVisibleHemisphere(p.centroid, cam.rotation3d) ||
              isCoordOnVisibleHemisphere(p.centroid, [midLambda, cam.rotation3d[1], 0])
          )
        : pieces;
    const visCount = visiblePieces.length;
    if (visCount > 1) {
      // When coming from the solar zoom-in, launch the leading continental wave immediately (startBase = 0)
      // so countries are already streaming in the exact instant the elastic bounce settles.
      const startBase = fromSolarIntro ? 0.0 : 0.025;
      const startSpan = 0.47;
      for (let i = 0; i < visCount; i++) {
        const frac = i / (visCount - 1);
        const startT = startBase + Math.pow(frac, 0.92) * startSpan;
        visiblePieces[i].startT = startT;
        visiblePieces[i].endT = Math.min(0.80, startT + 0.28);
      }
    }

    // When flying straight to a searched country, seat that destination nation early so surrounding
    // regions radiate crisply outward from the user's chosen country.
    const initialTarget = targetCountryRef.current;
    if (initialTarget) {
      for (let i = 0; i < pieces.length; i++) {
        if (matchesAssemblyTargetCountry(pieces[i].feature, initialTarget)) {
          pieces[i].startT = Math.min(pieces[i].startT, fromSolarIntro ? 0.01 : 0.03);
          pieces[i].endT = Math.min(pieces[i].endT, 0.30);
        }
      }
    }

    return {
      pieces,
      graticulePath2d,
      cx,
      cy,
      radius,
      startRotation3d: cam.rotation3d,
      showGraticule: cam.showGraticule,
    };
  }, [width, height, projectionMode, baseFeatures, fromSolarIntro]);

  // Synchronize live choropleth styles into prepared pieces in-place without restarting the RAF loop
  useEffect(() => {
    if (!prepared || styledFeatures.length === 0) return;
    for (const piece of prepared.pieces) {
      const latest = styledFeatures[piece.featureIndex];
      if (!latest) continue;
      if (latest.fill && latest.fill !== 'transparent') {
        piece.fill = latest.fill;
      }
      if (Number.isFinite(latest.fillOpacity)) {
        piece.fillOpacity = Math.max(0.32, latest.fillOpacity);
      }
      if (latest.stroke && latest.stroke !== 'none') {
        piece.stroke = latest.stroke;
      }
    }
  }, [prepared, styledFeatures]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !prepared || width <= 0 || height <= 0) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      callbacksRef.current.onEvolutionFrame?.(1, 1);
      callbacksRef.current.onThreeReveal?.(1);
      callbacksRef.current.onComplete();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));

    const { pieces, graticulePath2d, cx, cy, radius, startRotation3d, showGraticule: showGrat } =
      prepared;

    const isSoftwareGl = detectWebGLCapability().isSoftwareGl;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Optional soft tactile acoustic thud synth — only fires if AudioContext is already unlocked by user gesture
    let audioCtx: AudioContext | null = null;
    if (!prefersReducedMotion && typeof window !== 'undefined') {
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          const candidate = new AudioCtor();
          if (candidate.state === 'running') {
            audioCtx = candidate;
          } else {
            // Silently close if browser autoplay policy suspended it (never trigger console warnings)
            void candidate.close().catch(() => {});
          }
        }
      } catch {
        audioCtx = null;
      }
    }

    let lastThudSoundMs = 0;
    const playSubtleThudTap = (weight: number, nowMs: number) => {
      if (!audioCtx || audioCtx.state !== 'running') return;
      if (nowMs - lastThudSoundMs < 78) return;
      lastThudSoundMs = nowMs;
      try {
        const t0 = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        const startHz = 72 + (1 - weight) * 24;
        osc.frequency.setValueAtTime(startHz, t0);
        osc.frequency.exponentialRampToValueAtTime(36, t0 + 0.085);

        const peakGain = 0.016 + weight * 0.022;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.1);
      } catch {
        // Non-fatal
      }
    };

    // Reusable D3 orthographic projection + canvas path generator (zero per-frame Path2D allocations)
    const liveProj3d = geoOrthographic().translate([cx, cy]).clipAngle(90);
    const livePath3d = geoPath(liveProj3d, ctx);

    const lockedPieces = new Set<number>();
    const activeImpacts: GlobeThudImpact[] = [];

    let rafId = 0;
    let timerId = 0;
    let cancelled = false;
    let lastTs = performance.now();
    let lastRotSyncTs = 0;
    let latestLiveRotation: [number, number, number] = [...startRotation3d];

    const drawFrame = (progress: number, dtSec: number, nowTs: number) => {
      const hasThree = useThreeRef.current;
      const stage = evaluatePlanetEvolutionStage(progress, hasThree);

      // Compute Earth's live continuous natural rotation (matching the Atlas Play button!)
      const elapsedSec = elapsedMsRef.current / 1000;
      const spinRate =
        projectionMode === '3d' && naturalSpinRef.current ? ATLAS_NATURAL_SPIN_DEG_PER_SEC : 0;
      const liveLambda = computeRotatingAssemblyLambda(startRotation3d[0], elapsedSec, spinRate);
      latestLiveRotation = [liveLambda, startRotation3d[1], startRotation3d[2]];

      // Exponentially damp the 3D Earth reveal alpha so transition never jumps
      const targetThree = hasThree ? stage.threeRevealAlpha : 0;
      const dampFactor = 1 - Math.exp(-10.5 * Math.max(0.004, dtSec));
      dampedThreeAlphaRef.current += (targetThree - dampedThreeAlphaRef.current) * dampFactor;
      if (progress >= 0.992) {
        dampedThreeAlphaRef.current = hasThree ? 1 : 0;
      }
      const effectiveThreeReveal = Math.max(0, Math.min(1, dampedThreeAlphaRef.current));

      canvas.setAttribute('data-assembly-progress', progress.toFixed(3));
      canvas.setAttribute('data-assembly-lambda', liveLambda.toFixed(2));
      canvas.style.opacity = stage.canvasAlpha.toFixed(4);
      callbacksRef.current.onThreeReveal?.(effectiveThreeReveal);
      callbacksRef.current.onEvolutionFrame?.(effectiveThreeReveal, stage.svgHandoffAlpha);

      // Keep ThreeEarthCanvas & SVG underneath in lockstep without thrashing React SVG while fully hidden
      const rotSyncIntervalMs = isSoftwareGl
        ? 260
        : stage.svgHandoffAlpha > 0.005
          ? 28
          : 75;
      if (
        projectionMode === '3d' &&
        spinRate > 0 &&
        (effectiveThreeReveal > 0.004 || stage.svgHandoffAlpha > 0.004) &&
        nowTs - lastRotSyncTs >= rotSyncIntervalMs
      ) {
        lastRotSyncTs = nowTs;
        callbacksRef.current.onRotationFrame?.(latestLiveRotation);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const theme = themeRef.current;
      const isLight = theme === 'light';
      const isPhotoreal = theme === 'photoreal';
      // Lossless two-way sphere compositing (combined alpha === 1.000 at every frame):
      // 1) From SolarSystemIntroCanvas (z-[14], opaque while g in [0.80, 0.87]):
      //    blend our matching glossy ocean sphere 0 -> 1 smoothly across progress [0.105, 0.215].
      // 2) Into ThreeEarthCanvas (z-[2]): hold our glossy ocean opaque until ThreeEarthCanvas
      //    is nearly 1.0 underneath, then dissolve smoothly into the live glossy 3D Earth.
      const solarBridgeAlpha = fromSolarIntro
        ? smootherStep(clamp01((progress - SOLAR_HANDOFF_ASSEMBLY_PREROLL) / 0.095))
        : 1;
      const threeReadyGate = hasThree
        ? smootherStep(clamp01((effectiveThreeReveal - 0.80) / 0.20))
        : 0;
      const oceanAlpha = solarBridgeAlpha * (1 - (1 - stage.oceanSphereAlpha) * threeReadyGate);
      const arrivalDiveScale =
        projectionMode === '3d' && targetCountryRef.current
          ? 1 + 0.045 * smootherStep(clamp01((progress - 0.74) / 0.26))
          : 1;
      const effectiveSphereScale = (fromSolarIntro ? 1 : stage.sphereScale) * arrivalDiveScale;
      const curRadius = projectionMode === '3d' ? radius * effectiveSphereScale : radius;

      if (projectionMode === '3d') {
        liveProj3d.scale(curRadius).rotate(latestLiveRotation);
      }

      // Evaluate active damped planetary micro-thud recoil before painting the globe
      const nowSec = elapsedSec;
      while (activeImpacts.length > 0 && nowSec - activeImpacts[0].impactTimeSec > 0.38) {
        activeImpacts.shift();
      }
      const thud =
        projectionMode === '3d' && !prefersReducedMotion
          ? evaluateGlobeThudImpulse(activeImpacts, nowSec)
          : { offsetX: 0, offsetY: 0, scalePulse: 1, shockIntensity: 0 };

      // Apply subtle, physically damped planetary thud recoil & micro-compression to sphere + landed pieces
      ctx.save();
      if (
        projectionMode === '3d' &&
        (Math.abs(thud.offsetX) > 0.01 ||
          Math.abs(thud.offsetY) > 0.01 ||
          Math.abs(thud.scalePulse - 1) > 1e-4)
      ) {
        ctx.translate(cx + thud.offsetX, cy + thud.offsetY);
        ctx.scale(thud.scalePulse, thud.scalePulse);
        ctx.translate(-cx, -cy);
      }

      // 1. Continuously Glossy Rotating Ocean Sphere & Evolving Atmospheric Halo (3D mode)
      if (projectionMode === '3d') {
        const haloAlpha =
          solarBridgeAlpha *
          (Math.max(0, 1 - effectiveThreeReveal * 0.72) +
            stage.atmosphereBloom * 0.22 +
            thud.shockIntensity * 0.12);
        if (haloAlpha > 0.01) {
          const outerR = curRadius * (1.17 + stage.atmosphereBloom * 0.05 + thud.shockIntensity * 0.014);
          const atmoGrad = ctx.createRadialGradient(cx, cy, curRadius * 0.80, cx, cy, outerR);
          if (isLight) {
            atmoGrad.addColorStop(0, `rgba(14, 165, 233, ${(0.22 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(0.55, `rgba(56, 189, 248, ${(0.09 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          } else {
            atmoGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.32 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(0.52, `rgba(14, 165, 233, ${(0.13 * haloAlpha).toFixed(3)})`);
            atmoGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
          }
          ctx.fillStyle = atmoGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Lustrous glossy sapphire ocean sphere matching SolarSystemIntroCanvas & ThreeEarthCanvas
        if (oceanAlpha > 0.008) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, curRadius, 0, Math.PI * 2);
          ctx.clip();

          // 1a. Rich sapphire spherical ocean shading lit from upper-left (-0.30R, -0.26R)
          const oceanGrad = ctx.createRadialGradient(
            cx - curRadius * 0.30,
            cy - curRadius * 0.26,
            curRadius * 0.05,
            cx,
            cy,
            curRadius * 1.05
          );
          if (isLight) {
            oceanGrad.addColorStop(0, '#A2DCFD');
            oceanGrad.addColorStop(0.34, '#60B4F3');
            oceanGrad.addColorStop(0.72, '#3488D8');
            oceanGrad.addColorStop(1, '#1E5FA8');
          } else if (isPhotoreal) {
            oceanGrad.addColorStop(0, '#2363AA');
            oceanGrad.addColorStop(0.36, '#133E7A');
            oceanGrad.addColorStop(0.72, '#0A224A');
            oceanGrad.addColorStop(1, '#040D20');
          } else {
            oceanGrad.addColorStop(0, '#2260A6');
            oceanGrad.addColorStop(0.38, '#133D78');
            oceanGrad.addColorStop(0.74, '#0A224A');
            oceanGrad.addColorStop(1, '#040D20');
          }
          ctx.globalAlpha = oceanAlpha;
          ctx.fillStyle = oceanGrad;
          ctx.fillRect(cx - curRadius - 1, cy - curRadius - 1, curRadius * 2 + 2, curRadius * 2 + 2);

          // 1b. Live rotating latitude/longitude meridian web so Earth's natural rotation is unmistakably alive
          if (showGrat) {
            ctx.strokeStyle = isLight
              ? 'rgba(224, 242, 254, 0.22)'
              : 'rgba(125, 211, 252, 0.14)';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            livePath3d(GRATICULE_GEO);
            ctx.stroke();
          }

          // 1c. Broad studio clearcoat reflection bloom aligned with ThreeEarthCanvas upper-left sunKey
          const specX = cx - curRadius * 0.31;
          const specY = cy - curRadius * 0.24;
          const broadGloss = ctx.createRadialGradient(
            specX,
            specY,
            curRadius * 0.02,
            specX,
            specY,
            curRadius * 0.56
          );
          broadGloss.addColorStop(0, isLight ? 'rgba(255, 255, 255, 0.56)' : 'rgba(224, 242, 254, 0.44)');
          broadGloss.addColorStop(0.38, isLight ? 'rgba(224, 242, 254, 0.24)' : 'rgba(125, 211, 252, 0.16)');
          broadGloss.addColorStop(1, 'rgba(125, 211, 252, 0)');
          ctx.fillStyle = broadGloss;
          ctx.fillRect(cx - curRadius - 1, cy - curRadius - 1, curRadius * 2 + 2, curRadius * 2 + 2);

          // 1d. Curved liquid-glass studio softbox core matching WebGL clearcoat reflection 1:1
          ctx.save();
          ctx.translate(cx - curRadius * 0.31, cy - curRadius * 0.24);
          ctx.rotate(-0.55);
          ctx.scale(1, 0.88);
          const crispSpec = ctx.createRadialGradient(0, 0, curRadius * 0.01, 0, 0, curRadius * 0.22);
          crispSpec.addColorStop(0, isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(252, 253, 255, 0.82)');
          crispSpec.addColorStop(0.38, isLight ? 'rgba(255, 255, 255, 0.46)' : 'rgba(224, 242, 254, 0.38)');
          crispSpec.addColorStop(0.74, isLight ? 'rgba(224, 242, 254, 0.12)' : 'rgba(186, 230, 253, 0.10)');
          crispSpec.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = crispSpec;
          ctx.beginPath();
          ctx.arc(0, 0, curRadius * 0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 1e. Inner Rayleigh Fresnel limb gloss ring hugging the curved horizon
          const innerRim = ctx.createRadialGradient(
            cx,
            cy,
            curRadius * 0.76,
            cx,
            cy,
            curRadius
          );
          innerRim.addColorStop(0, 'rgba(56, 189, 248, 0)');
          innerRim.addColorStop(0.72, isLight ? 'rgba(186, 230, 253, 0.14)' : 'rgba(56, 189, 248, 0.14)');
          innerRim.addColorStop(1, isLight ? 'rgba(224, 242, 254, 0.36)' : 'rgba(125, 211, 252, 0.34)');
          ctx.fillStyle = innerRim;
          ctx.fillRect(cx - curRadius - 1, cy - curRadius - 1, curRadius * 2 + 2, curRadius * 2 + 2);

          ctx.restore();
        }
      } else if (graticulePath2d) {
        ctx.save();
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.075)' : 'rgba(125, 211, 252, 0.10)';
        ctx.lineWidth = 0.65;
        ctx.stroke(graticulePath2d);
        ctx.restore();
      }

      // 2. Draw SETTLED countries clipped onto the live rotating sphere surface
      ctx.save();
      if (projectionMode === '3d') {
        ctx.beginPath();
        ctx.arc(cx, cy, curRadius + 0.5, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.65;

      const flyingQueue: Array<{
        piece: PreparedAssemblyPiece;
        centroidScreen: [number, number];
        frame: ReturnType<typeof evaluateCountryAssemblyFrame>;
      }> = [];

      const landSurfaceFade =
        isPhotoreal && hasThree
          ? 1 - effectiveThreeReveal * 0.25
          : 1 - effectiveThreeReveal * 0.08;
      let targetLabelAnchor: { x: number; y: number; name: string; alpha: number } | null = null;

      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i];

        let centroidScreen: [number, number];
        if (projectionMode === '3d') {
          if (!isCoordOnVisibleHemisphere(piece.centroid, latestLiveRotation)) continue;
          const projPt = liveProj3d(piece.centroid);
          if (!projPt || !Number.isFinite(projPt[0]) || !Number.isFinite(projPt[1])) continue;
          centroidScreen = [projPt[0], projPt[1]];
        } else {
          if (!piece.staticPath2d || !piece.staticCentroid2d) continue;
          centroidScreen = piece.staticCentroid2d;
        }

        const frame = evaluateCountryAssemblyFrame({
          spec: piece,
          globalProgress: progress,
          centroidScreen,
          globeCenter: [cx, cy],
          globeRadius: curRadius,
          viewportWidth: width,
          viewportHeight: height,
        });
        if (!frame.visible) continue;

        if (!frame.locked) {
          flyingQueue.push({ piece, centroidScreen, frame });
          continue;
        }

        // Detect first lock-in moment to inject a subtle directional planetary thud recoil & soft bass tap
        if (!lockedPieces.has(piece.featureIndex)) {
          lockedPieces.add(piece.featureIndex);
          if (progress > 0.04 && progress < 0.90) {
            let inDx = cx - centroidScreen[0];
            let inDy = cy - centroidScreen[1];
            const inLen = Math.hypot(inDx, inDy);
            if (inLen > 1) {
              inDx /= inLen;
              inDy /= inLen;
            } else {
              inDx = 0;
              inDy = 1;
            }
            activeImpacts.push({
              impactTimeSec: nowSec,
              dirX: inDx,
              dirY: inDy,
              weight: piece.impactWeight,
            });
            playSubtleThudTap(piece.impactWeight, nowTs);
          }
        }

        const lockedAlpha = piece.fillOpacity * landSurfaceFade;
        const hasSeatPulse = Math.abs(frame.scale - 1) > 0.0015;
        if (lockedAlpha > 0.01) {
          if (hasSeatPulse) {
            ctx.save();
            ctx.translate(centroidScreen[0], centroidScreen[1]);
            ctx.scale(frame.scale, frame.scale);
            ctx.translate(-centroidScreen[0], -centroidScreen[1]);
          }
          ctx.fillStyle = piece.fill;
          ctx.strokeStyle = piece.stroke;
          if (projectionMode === '3d') {
            ctx.beginPath();
            livePath3d(piece.feature);
            ctx.globalAlpha = lockedAlpha;
            ctx.fill();
            ctx.globalAlpha = 0.84 * landSurfaceFade;
            ctx.stroke();
          } else if (piece.staticPath2d) {
            ctx.globalAlpha = lockedAlpha;
            ctx.fill(piece.staticPath2d);
            ctx.globalAlpha = 0.84 * landSurfaceFade;
            ctx.stroke(piece.staticPath2d);
          }
          if (hasSeatPulse) {
            ctx.restore();
          }
        }

        // Dual concentric expanding ocean shockwave ripples anchored to the country's live rotating [lon, lat]
        if (frame.touchdownRipple > 0.01 && frame.touchdownRipple < 0.99 && oceanAlpha > 0.04) {
          const [px, py] = centroidScreen;
          const rFade = 1 - frame.touchdownRipple;
          const rippleScale = 0.82 + piece.impactWeight * 0.55;
          const primaryR = (7 + frame.touchdownRipple * 34) * rippleScale;
          ctx.strokeStyle = isLight ? '#0284C7' : '#7DD3FC';
          ctx.globalAlpha = rFade * rFade * 0.34 * oceanAlpha;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(px, py, primaryR, 0, Math.PI * 2);
          ctx.stroke();

          // Secondary inner echo wave for realistic physical impact feel
          const echoU = Math.max(0, (frame.touchdownRipple - 0.14) / 0.86);
          if (echoU > 0.01) {
            const echoFade = 1 - echoU;
            const echoR = (4 + echoU * 22) * rippleScale;
            ctx.globalAlpha = echoFade * echoFade * 0.22 * oceanAlpha;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.arc(px, py, echoR, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.lineWidth = 0.65;
        }

        // Luminous coastline socket-lock seam shimmer right after plugging into Earth's crust
        if (frame.lockFlash > 0.015) {
          ctx.globalAlpha = frame.lockFlash * 0.62 * landSurfaceFade;
          ctx.strokeStyle = isLight ? '#0284C7' : '#BAE6FD';
          ctx.lineWidth = 1.55;
          if (projectionMode === '3d') {
            ctx.beginPath();
            livePath3d(piece.feature);
            ctx.stroke();
          } else if (piece.staticPath2d) {
            ctx.stroke(piece.staticPath2d);
          }
          ctx.lineWidth = 0.65;
        }

        // Highlight the searched destination country with a crisp arrival outline once seated
        const activeTarget = targetCountryRef.current;
        if (activeTarget && matchesAssemblyTargetCountry(piece.feature, activeTarget)) {
          const beaconAlpha =
            smootherStep(clamp01((progress - 0.16) / 0.22)) * (1 - stage.svgHandoffAlpha * 0.65);
          if (beaconAlpha > 0.02) {
            ctx.save();
            ctx.globalAlpha = 0.94 * beaconAlpha;
            ctx.strokeStyle = isLight ? '#0284C7' : '#38BDF8';
            ctx.lineWidth = 2.05;
            if (projectionMode === '3d') {
              ctx.beginPath();
              livePath3d(piece.feature);
              ctx.stroke();
            } else if (piece.staticPath2d) {
              ctx.stroke(piece.staticPath2d);
            }
            const [tx, ty] = centroidScreen;
            const ringPulse = 10 + Math.sin(elapsedSec * 5.2) * 2.4;
            ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.72)' : 'rgba(56, 189, 248, 0.84)';
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            ctx.arc(tx, ty, ringPulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = isLight ? '#0369A1' : '#7DD3FC';
            ctx.beginPath();
            ctx.arc(tx, ty, 3.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            targetLabelAnchor = {
              x: tx,
              y: ty,
              name: activeTarget.name,
              alpha: beaconAlpha,
            };
          }
        }
      }

      // 2b. Soft Ocean Drop-Shadows cast onto the rotating sphere directly beneath descending landmasses!
      for (let i = 0; i < flyingQueue.length; i++) {
        const { piece, centroidScreen, frame } = flyingQueue[i];
        if (frame.shadowAlpha < 0.015) continue;
        const [px, py] = centroidScreen;
        // Shadow shifts slightly down-right away from upper-left sunlight proportional to orbital altitude
        const shadowShiftX = frame.offsetX * 0.24 + frame.altitudeFactor * 6.5;
        const shadowShiftY = frame.offsetY * 0.24 + frame.altitudeFactor * 7.5;
        const shadowScale = 0.92 + frame.altitudeFactor * 0.14;

        ctx.save();
        ctx.translate(px + shadowShiftX, py + shadowShiftY);
        ctx.scale(shadowScale, shadowScale);
        ctx.translate(-px, -py);
        ctx.globalAlpha = frame.shadowAlpha * (0.45 + 0.55 * oceanAlpha);
        ctx.fillStyle = isLight ? '#0C3666' : '#020612';
        if (projectionMode === '3d') {
          ctx.beginPath();
          livePath3d(piece.feature);
          ctx.fill();
        } else if (piece.staticPath2d) {
          ctx.fill(piece.staticPath2d);
        }
        ctx.restore();
      }

      // Planetary awakening wave: translucent atmospheric contour sweep as the living 3D Earth emerges
      if (
        projectionMode === '3d' &&
        hasThree &&
        stage.atmosphereBloom > 0.02 &&
        stage.evolutionWaveRadius > 0.02
      ) {
        const waveR = curRadius * stage.evolutionWaveRadius;
        const innerR = Math.max(0, waveR - curRadius * 0.28);
        const waveOriginX = cx - curRadius * 0.22;
        const waveOriginY = cy - curRadius * 0.20;
        const waveGrad = ctx.createRadialGradient(
          waveOriginX,
          waveOriginY,
          innerR,
          waveOriginX,
          waveOriginY,
          waveR
        );
        const waveColor = isLight ? '14, 165, 233' : '125, 211, 252';
        const peak = (0.15 * stage.atmosphereBloom).toFixed(3);
        waveGrad.addColorStop(0, `rgba(${waveColor}, 0)`);
        waveGrad.addColorStop(0.68, `rgba(${waveColor}, ${peak})`);
        waveGrad.addColorStop(1, `rgba(${waveColor}, 0)`);
        ctx.globalAlpha = 1;
        ctx.fillStyle = waveGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Continuous glossy clearcoat sheen over locked landmasses so the globe stays lustrous
      // throughout country plug-in and blends invisibly into the final glossy 3D Earth + SVG sheen
      if (projectionMode === '3d') {
        const glossVeilAlpha = 0.72 + 0.28 * oceanAlpha;
        const lightGrad = ctx.createRadialGradient(
          cx - curRadius * 0.30,
          cy - curRadius * 0.26,
          curRadius * 0.04,
          cx,
          cy,
          curRadius * 1.04
        );
        if (isLight) {
          lightGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.24 * glossVeilAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.45, `rgba(224, 242, 254, ${(0.08 * glossVeilAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0)');
          lightGrad.addColorStop(1, `rgba(15, 23, 42, ${(0.16 * glossVeilAlpha).toFixed(3)})`);
        } else {
          lightGrad.addColorStop(0, `rgba(224, 242, 254, ${(0.22 * glossVeilAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.42, `rgba(125, 211, 252, ${(0.07 * glossVeilAlpha).toFixed(3)})`);
          lightGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
          lightGrad.addColorStop(0.88, `rgba(2, 6, 23, ${(0.18 * glossVeilAlpha).toFixed(3)})`);
          lightGrad.addColorStop(1, `rgba(2, 6, 23, ${(0.34 * glossVeilAlpha).toFixed(3)})`);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = lightGrad;
        ctx.fillRect(0, 0, width, height);

        // Subtle curved specular clearcoat arc gliding over settled landmasses
        ctx.save();
        ctx.translate(cx - curRadius * 0.33, cy - curRadius * 0.29);
        ctx.rotate(-0.62);
        ctx.scale(1, 0.56);
        const topSpec = ctx.createRadialGradient(0, 0, curRadius * 0.01, 0, 0, curRadius * 0.24);
        topSpec.addColorStop(
          0,
          isLight
            ? `rgba(255, 255, 255, ${(0.26 * glossVeilAlpha).toFixed(3)})`
            : `rgba(240, 249, 255, ${(0.20 * glossVeilAlpha).toFixed(3)})`
        );
        topSpec.addColorStop(0.55, 'rgba(224, 242, 254, 0.05)');
        topSpec.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = topSpec;
        ctx.beginPath();
        ctx.arc(0, 0, curRadius * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore(); // End sphere clip

      // 3. Draw DESCENDING countries plugging smoothly into their live rotating coastal sockets (unclipped)
      const cullPad = Math.max(240, curRadius * 0.85);
      for (let i = 0; i < flyingQueue.length; i++) {
        const { piece, centroidScreen, frame } = flyingQueue[i];
        const [px, py] = centroidScreen;
        const fx = px + frame.offsetX;
        const fy = py + frame.offsetY;

        // Cull far off-viewport pieces so Canvas2D never wastes gradients or path draws outside camera frustum
        if (fx < -cullPad || fx > width + cullPad || fy < -cullPad || fy > height + cullPad) {
          continue;
        }

        // Luminous orbital tether guiding the landmass straight into its moving socket on Earth
        const dist = Math.hypot(frame.offsetX, frame.offsetY);
        if (dist > 4) {
          ctx.save();
          const grad = ctx.createLinearGradient(fx, fy, px, py);
          const trailColor = isLight ? '2, 132, 199' : '125, 211, 252';
          const trailAlpha = 0.28 * frame.alpha * Math.min(1, dist / 38);
          grad.addColorStop(0, `rgba(${trailColor}, 0)`);
          grad.addColorStop(0.55, `rgba(${trailColor}, ${(trailAlpha * 0.52).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${trailColor}, ${trailAlpha.toFixed(3)})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.15;
          const midX = (fx + px) * 0.5 - frame.offsetY * 0.10;
          const midY = (fy + py) * 0.5 + frame.offsetX * 0.10;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.quadraticCurveTo(midX, midY, px, py);
          ctx.stroke();

          // Subtle socket-target pin glimmer right on Earth's surface before contact
          if (frame.localProgress > 0.45 && dist < 180) {
            const targetAlpha =
              smootherStep(clamp01((frame.localProgress - 0.45) / 0.35)) *
              (1 - smootherStep(clamp01((frame.localProgress - 0.88) / 0.12))) *
              0.36;
            if (targetAlpha > 0.01) {
              ctx.fillStyle = `rgba(${trailColor}, ${targetAlpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(px, py, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // Tactile 3D plug-in landmass transform around its live rotating centroid
        ctx.save();
        ctx.translate(fx, fy);
        if (Math.abs(frame.tiltRad) > 0.001) {
          ctx.rotate(frame.tiltRad);
        }
        ctx.scale(frame.scale, frame.scale);
        ctx.translate(-px, -py);

        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.fillStyle = piece.fill;
        ctx.strokeStyle =
          frame.lockFlash > 0.22
            ? isLight
              ? '#0284C7'
              : '#BAE6FD'
            : piece.stroke;
        ctx.lineWidth = frame.lockFlash > 0.22 ? 1.3 : 0.8;

        if (projectionMode === '3d') {
          ctx.beginPath();
          livePath3d(piece.feature);
          ctx.globalAlpha = piece.fillOpacity * frame.alpha * landSurfaceFade;
          ctx.fill();
          ctx.globalAlpha = Math.min(1, frame.alpha * (0.76 + frame.lockFlash * 0.24));
          ctx.stroke();
        } else if (piece.staticPath2d) {
          ctx.globalAlpha = piece.fillOpacity * frame.alpha * landSurfaceFade;
          ctx.fill(piece.staticPath2d);
          ctx.globalAlpha = Math.min(1, frame.alpha * (0.76 + frame.lockFlash * 0.24));
          ctx.stroke(piece.staticPath2d);
        }
        ctx.restore();
      }

      // 4. Crisp outer planetary rim fading organically into Three.js's Fresnel rim
      if (projectionMode === '3d' && oceanAlpha > 0.015) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, curRadius, 0, Math.PI * 2);
        ctx.strokeStyle = isLight
          ? `rgba(2, 132, 199, ${(0.30 * oceanAlpha + thud.shockIntensity * 0.14).toFixed(3)})`
          : `rgba(56, 189, 248, ${(0.40 * oceanAlpha + thud.shockIntensity * 0.18).toFixed(3)})`;
        ctx.lineWidth = 1.25 + thud.shockIntensity * 0.45;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Unclipped editorial leader label for the searched destination country
      if (targetLabelAnchor && targetLabelAnchor.alpha > 0.04) {
        const { x: tx, y: ty, name, alpha: lblAlpha } = targetLabelAnchor;
        const labelText = name.toUpperCase();
        const goLeft = tx > width * 0.72;
        const goDown = ty < height * 0.18;
        const elbowX = tx + (goLeft ? -22 : 22);
        const elbowY = ty + (goDown ? 20 : -20);
        const textX = elbowX + (goLeft ? -8 : 8);

        ctx.save();
        ctx.globalAlpha = lblAlpha;
        ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.78)' : 'rgba(125, 211, 252, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(elbowX + (goLeft ? -5 : 5), elbowY);
        ctx.stroke();

        ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        ctx.textAlign = goLeft ? 'right' : 'left';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(2, 6, 23, 0.92)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = isLight ? '#0C4A6E' : '#E0F2FE';
        ctx.fillText(labelText, textX, elbowY);
        ctx.restore();
      }

      ctx.restore(); // End planetary thud recoil transform
    };

    const scheduleNext = () => {
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => tick(performance.now()), 120);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    let smoothDtMs = 16.67;
    let frameIndex = 0;
    let threeWaitMs = 0;
    let completedOnce = false;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTs = performance.now();
        smoothDtMs = 16.67;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const tick = (now: number) => {
      if (cancelled || completedOnce) return;
      const maxDt = isSoftwareGl ? 180 : frameIndex < 3 ? 16.67 : 44;
      const rawDtMs = Math.min(maxDt, Math.max(4, now - lastTs));
      lastTs = now;
      frameIndex += 1;
      smoothDtMs = isSoftwareGl ? rawDtMs : smoothDtMs + (rawDtMs - smoothDtMs) * 0.26;
      const dtMs = isSoftwareGl ? rawDtMs : Math.min(34, Math.max(4, smoothDtMs));

      const preProgress = Math.max(0, Math.min(1, elapsedMsRef.current / PLANET_ASSEMBLY_DURATION_MS));
      const waitingForThree =
        expectThreeRef.current &&
        !useThreeRef.current &&
        preProgress >= 0.90 &&
        threeWaitMs < 1800;
      if (waitingForThree) {
        threeWaitMs += dtMs;
        // Gently pace final dissolve so ThreeEarthCanvas paints its first glossy frame underneath
        elapsedMsRef.current += dtMs * 0.16;
      } else {
        elapsedMsRef.current += dtMs;
      }

      const progress = Math.max(0, Math.min(1, elapsedMsRef.current / PLANET_ASSEMBLY_DURATION_MS));
      drawFrame(progress, dtMs / 1000, now);

      if (progress < 1) {
        scheduleNext();
      } else {
        completedOnce = true;
        rafId = 0;
        timerId = 0;
        callbacksRef.current.onRotationFrame?.(latestLiveRotation);
        callbacksRef.current.onThreeReveal?.(1);
        callbacksRef.current.onEvolutionFrame?.(1, 1);
        callbacksRef.current.onComplete(latestLiveRotation);
      }
    };

    const initNow = performance.now();
    drawFrame(
      Math.max(0, Math.min(1, elapsedMsRef.current / PLANET_ASSEMBLY_DURATION_MS)),
      0.016,
      initNow
    );
    lastTs = performance.now();
    scheduleNext();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [prepared, width, height, projectionMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="globe-assembly-canvas"
      data-assembly-projection={projectionMode}
      style={{ width: `${width}px`, height: `${height}px` }}
      className="pointer-events-none absolute inset-0 z-[18] block will-change-[opacity]"
    />
  );
}
