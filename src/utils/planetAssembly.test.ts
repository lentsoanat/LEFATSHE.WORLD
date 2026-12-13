import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Feature, Polygon } from 'geojson';
import {
  AVIATION_REVEAL_START_T,
  PLANET_ASSEMBLY_DURATION_MS,
  SOLAR_HANDOFF_ASSEMBLY_PREROLL,
  buildPlanetAssemblyPlan,
  computeAssemblyThreeRevealAlpha,
  computeOffViewportLaunchDistance,
  computePostAssemblyAviationReveal,
  computeRotatingAssemblyLambda,
  easeMagneticSnap,
  evaluateCountryAssemblyFrame,
  evaluateGlobeThudImpulse,
  evaluatePlanetEvolutionStage,
  smootherStep,
} from './planetAssembly.ts';
import { ATLAS_NATURAL_SPIN_DEG_PER_SEC } from './solarSystemIntro.ts';

function makeBoxFeature(lon: number, lat: number, name: string): Feature<Polygon, { name: string }> {
  const d = 2;
  return {
    type: 'Feature',
    properties: { name },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [lon - d, lat - d],
        [lon - d, lat + d],
        [lon + d, lat + d],
        [lon + d, lat - d],
        [lon - d, lat - d],
      ]],
    },
  };
}

describe('planetAssembly', () => {
  it('advances Earth longitude continuously at the exact Atlas natural rotation speed during assembly', () => {
    const startLambda = -19;
    const afterOneSec = computeRotatingAssemblyLambda(startLambda, 1);
    const afterFullAssembly = computeRotatingAssemblyLambda(
      startLambda,
      PLANET_ASSEMBLY_DURATION_MS / 1000
    );

    assert.equal(computeRotatingAssemblyLambda(startLambda, 0), startLambda);
    assert.ok(
      Math.abs(afterOneSec - (startLambda + ATLAS_NATURAL_SPIN_DEG_PER_SEC)) < 1e-6,
      'Must match Atlas Play button rotation speed (8.5 deg/sec eastward)'
    );
    assert.ok(
      afterFullAssembly > startLambda + 25,
      'Earth must visibly rotate continuously across the full assembly duration'
    );
  });

  it('orders front-facing countries sequentially before back-hemisphere countries with generous evolution tail', () => {
    const features = [
      makeBoxFeature(-160, -20, 'FarPacific'),
      makeBoxFeature(20, 2, 'CentralAfrica'),
      makeBoxFeature(36, -1, 'EastAfrica'),
      makeBoxFeature(10, 48, 'Europe'),
      makeBoxFeature(-100, 40, 'NorthAmerica'),
    ];

    const plan = buildPlanetAssemblyPlan(features, [19, 1.5]);
    assert.equal(plan.length, 5);
    assert.ok(PLANET_ASSEMBLY_DURATION_MS >= 2800);

    const central = plan.find((p) => p.feature.properties.name === 'CentralAfrica')!;
    const east = plan.find((p) => p.feature.properties.name === 'EastAfrica')!;
    const far = plan.find((p) => p.feature.properties.name === 'FarPacific')!;

    assert.equal(central.frontFacing, true);
    assert.equal(far.frontFacing, false);
    assert.ok(central.startT < far.startT, 'Front-facing countries must start arriving before far-hemisphere ones');
    assert.ok(east.startT < far.startT);

    for (const item of plan) {
      assert.ok(item.startT >= 0 && item.endT <= 0.86);
      assert.ok(item.endT > item.startT);
    }
  });

  it('launches every continent strictly OUTSIDE the camera viewport and swoops smoothly onto Earth with tactile cushion settle', () => {
    const W = 1440;
    const H = 900;
    const spec = {
      startT: 0.2,
      endT: 0.48,
      swirlAngle: 0.2,
      launchDistFactor: 0.45,
    };

    const before = evaluateCountryAssemblyFrame({
      spec,
      globalProgress: 0.1,
      centroidScreen: [820, 420],
      globeCenter: [720, 450],
      globeRadius: 340,
      viewportWidth: W,
      viewportHeight: H,
    });
    assert.equal(before.visible, false);
    assert.equal(before.locked, false);
    assert.equal(before.shadowAlpha, 0);

    // At the exact moment of appearance (u ~ 0.005), the continent MUST start strictly outside [0, W] x [0, H]
    const launchFrame = evaluateCountryAssemblyFrame({
      spec,
      globalProgress: spec.startT + 0.001,
      centroidScreen: [820, 420],
      globeCenter: [720, 450],
      globeRadius: 340,
      viewportWidth: W,
      viewportHeight: H,
    });
    const launchX = 820 + launchFrame.offsetX;
    const launchY = 420 + launchFrame.offsetY;
    const isOutsideViewport = launchX < -80 || launchX > W + 80 || launchY < -80 || launchY > H + 80;
    assert.equal(
      isOutsideViewport,
      true,
      `Continent must launch strictly outside viewport [0,${W}]x[0,${H}], got (${launchX.toFixed(1)}, ${launchY.toFixed(1)})`
    );

    // Verify off-viewport helper across all 4 screen quadrants
    for (const [cx, cy, dx, dy] of [
      [720, 450, 1, 0],
      [720, 450, -1, 0],
      [720, 450, 0, 1],
      [720, 450, 0, -1],
    ] as const) {
      const dist = computeOffViewportLaunchDistance({
        origin: [cx, cy],
        dirX: dx,
        dirY: dy,
        viewportWidth: W,
        viewportHeight: H,
        marginPx: 220,
      });
      const px = cx + dx * dist;
      const py = cy + dy * dist;
      assert.ok(px <= -200 || px >= W + 200 || py <= -200 || py >= H + 200);
    }

    let prevScale = launchFrame.scale;
    let prevAlpha = 0;
    let sawDropShadow = false;
    for (let step = 1; step <= 40; step++) {
      const g = spec.startT + (spec.endT - spec.startT) * (step / 40);
      const frame = evaluateCountryAssemblyFrame({
        spec,
        globalProgress: g,
        centroidScreen: [820, 420],
        globeCenter: [720, 450],
        globeRadius: 340,
        viewportWidth: W,
        viewportHeight: H,
      });
      assert.ok(
        Math.abs(frame.scale - prevScale) < 0.04,
        `Scale jumped abruptly at step ${step}: ${prevScale} -> ${frame.scale}`
      );
      assert.ok(
        frame.alpha >= prevAlpha - 1e-6,
        `Alpha must fade in monotonically: ${prevAlpha} -> ${frame.alpha}`
      );
      if (frame.shadowAlpha > 0.12) sawDropShadow = true;
      prevScale = frame.scale;
      prevAlpha = frame.alpha;
    }

    assert.equal(sawDropShadow, true, 'Expected visible ocean drop-shadow as continent nears Earth');

    const early = evaluateCountryAssemblyFrame({
      spec,
      globalProgress: 0.24,
      centroidScreen: [820, 420],
      globeCenter: [720, 450],
      globeRadius: 340,
      viewportWidth: W,
      viewportHeight: H,
    });
    const late = evaluateCountryAssemblyFrame({
      spec,
      globalProgress: 0.42,
      centroidScreen: [820, 420],
      globeCenter: [720, 450],
      globeRadius: 340,
      viewportWidth: W,
      viewportHeight: H,
    });
    const earlyDist = Math.hypot(early.offsetX, early.offsetY);
    const lateDist = Math.hypot(late.offsetX, late.offsetY);
    assert.equal(early.visible, true);
    assert.ok(earlyDist > 350, `Expected off-viewport launch distance, got ${earlyDist}`);
    assert.ok(lateDist < earlyDist, 'Country must glide inward toward its rightful place on the globe');
    assert.ok(late.altitudeFactor < early.altitudeFactor);

    const landed = evaluateCountryAssemblyFrame({
      spec,
      globalProgress: 0.50,
      centroidScreen: [820, 420],
      globeCenter: [720, 450],
      globeRadius: 340,
      viewportWidth: W,
      viewportHeight: H,
    });
    assert.equal(landed.visible, true);
    assert.equal(landed.locked, true);
    assert.equal(landed.offsetX, 0);
    assert.equal(landed.offsetY, 0);
    assert.equal(landed.altitudeFactor, 0);
    assert.equal(landed.shadowAlpha, 0);
    assert.ok(Math.abs(landed.scale - 1) <= 0.03, 'Post-lock thud settle scale must remain subtle near 1.0');
    assert.equal(landed.alpha, 1);
    assert.ok(landed.lockFlash > 0, 'Expected coastline seam illumination right after socket-lock');
    assert.ok(landed.touchdownRipple > 0, 'Expected subtle ocean ripple on plug-in touchdown');

    const settled = evaluateCountryAssemblyFrame({
      spec,
      globalProgress: 0.9,
      centroidScreen: [820, 420],
      globeCenter: [720, 450],
      globeRadius: 340,
      viewportWidth: W,
      viewportHeight: H,
    });
    assert.equal(settled.scale, 1);
    assert.equal(settled.lockFlash, 0);
    assert.equal(settled.touchdownRipple, 0);
  });

  it('evaluates subtle, clamped, damped planetary thud impulses that decay smoothly to rest', () => {
    const idle = evaluateGlobeThudImpulse([], 1.0);
    assert.deepEqual(idle, { offsetX: 0, offsetY: 0, scalePulse: 1, shockIntensity: 0 });

    const single = [{ impactTimeSec: 1.0, dirX: -1, dirY: 0, weight: 0.9 }];
    const peak = evaluateGlobeThudImpulse(single, 1.045);
    assert.ok(peak.offsetX < -0.4 && peak.offsetX >= -3.2, `Expected gentle inward recoil, got ${peak.offsetX}`);
    assert.ok(peak.scalePulse < 1.0 && peak.scalePulse > 0.992, `Expected subtle micro-compression, got ${peak.scalePulse}`);
    assert.ok(peak.shockIntensity > 0.15);

    // Even a massive wave of 20 simultaneous impacts stays tastefully clamped
    const wave = Array.from({ length: 20 }, () => ({
      impactTimeSec: 2.0,
      dirX: 1,
      dirY: 1,
      weight: 1.0,
    }));
    const clamped = evaluateGlobeThudImpulse(wave, 2.04);
    assert.ok(Math.abs(clamped.offsetX) <= 3.21);
    assert.ok(Math.abs(clamped.offsetY) <= 3.21);
    assert.ok(Math.abs(clamped.scalePulse - 1) <= 0.0075);

    // Fully decays back to exact rest after 0.4s
    const rested = evaluateGlobeThudImpulse(single, 1.45);
    assert.deepEqual(rested, { offsetX: 0, offsetY: 0, scalePulse: 1, shockIntensity: 0 });
  });

  it('evolves smoothly from primordial ocean ball to 3D Earth and seamlessly cross-fades interactive SVG', () => {
    assert.equal(smootherStep(0), 0);
    assert.equal(smootherStep(0.5), 0.5);
    assert.equal(smootherStep(1), 1);

    assert.equal(easeMagneticSnap(0), 0);
    assert.equal(easeMagneticSnap(1), 1);
    assert.ok(easeMagneticSnap(0.5) > 0.5 && easeMagneticSnap(0.5) < 0.85);

    assert.ok(SOLAR_HANDOFF_ASSEMBLY_PREROLL > 0.05 && SOLAR_HANDOFF_ASSEMBLY_PREROLL < 0.15);
    assert.equal(computeAssemblyThreeRevealAlpha(0), 0);
    assert.equal(computeAssemblyThreeRevealAlpha(0.32), 0);
    const midReveal = computeAssemblyThreeRevealAlpha(0.46);
    assert.ok(midReveal > 0.3 && midReveal < 0.7, `Expected gradual mid-evolution reveal, got ${midReveal}`);
    assert.equal(computeAssemblyThreeRevealAlpha(0.58), 1);
    assert.equal(computeAssemblyThreeRevealAlpha(1), 1);

    const startStage = evaluatePlanetEvolutionStage(0, true);
    assert.ok(startStage.sphereScale >= 0.95 && startStage.sphereScale < 1);
    assert.equal(startStage.oceanSphereAlpha, 1);
    assert.equal(startStage.threeRevealAlpha, 0);
    assert.equal(startStage.svgHandoffAlpha, 0);
    assert.equal(startStage.canvasAlpha, 1);

    // Lossless alpha guarantee: while ThreeEarthCanvas is still revealing, glossy ocean sphere stays 1.0
    const bridgeStage = evaluatePlanetEvolutionStage(0.46, true);
    assert.ok(bridgeStage.threeRevealAlpha > 0.3 && bridgeStage.threeRevealAlpha < 0.75);
    assert.equal(bridgeStage.oceanSphereAlpha, 1);

    // Once ThreeEarthCanvas is fully opaque (1.0), glossy ocean sphere smoothly dissolves onto it
    const evolveStage = evaluatePlanetEvolutionStage(0.68, true);
    assert.equal(evolveStage.sphereScale, 1);
    assert.equal(evolveStage.threeRevealAlpha, 1);
    assert.ok(evolveStage.oceanSphereAlpha > 0.2 && evolveStage.oceanSphereAlpha < 0.85);
    assert.ok(evolveStage.atmosphereBloom > 0.5);

    const handoffStage = evaluatePlanetEvolutionStage(0.92, true);
    assert.equal(handoffStage.threeRevealAlpha, 1);
    assert.equal(handoffStage.oceanSphereAlpha, 0);
    assert.ok(handoffStage.svgHandoffAlpha > 0.4 && handoffStage.svgHandoffAlpha < 1);
    assert.ok(handoffStage.canvasAlpha > 0 && handoffStage.canvasAlpha < 0.8);

    const endStage = evaluatePlanetEvolutionStage(1, true);
    assert.equal(endStage.threeRevealAlpha, 1);
    assert.equal(endStage.svgHandoffAlpha, 1);
    assert.equal(endStage.canvasAlpha, 0);
    assert.equal(endStage.aviationRevealAlpha, 1);
  });

  it('keeps aviation paths strictly hidden until every continent piece has settled into place', () => {
    const features = [
      makeBoxFeature(-95, 38, 'North America'),
      makeBoxFeature(-58, -14, 'South America'),
      makeBoxFeature(15, 48, 'Europe'),
      makeBoxFeature(24, 2, 'Africa'),
      makeBoxFeature(98, 34, 'Asia'),
      makeBoxFeature(134, -25, 'Australia'),
      makeBoxFeature(-150, -30, 'Far Backside'),
    ];
    const plan = buildPlanetAssemblyPlan(features, [20, 10]);
    const latestContinentEndT = Math.max(...plan.map((p) => p.endT));

    assert.ok(
      AVIATION_REVEAL_START_T > latestContinentEndT,
      `Expected aviation reveal (${AVIATION_REVEAL_START_T}) strictly after all continents settle (${latestContinentEndT})`
    );
    assert.equal(computePostAssemblyAviationReveal(0), 0);
    assert.equal(computePostAssemblyAviationReveal(latestContinentEndT), 0);
    assert.equal(computePostAssemblyAviationReveal(AVIATION_REVEAL_START_T), 0);

    const midAviation = computePostAssemblyAviationReveal(0.93);
    assert.ok(midAviation > 0.25 && midAviation < 0.75, `Expected smooth post-assembly ease, got ${midAviation}`);
    assert.equal(computePostAssemblyAviationReveal(1), 1);

    // Evolution stage mirrors this invariant
    assert.equal(evaluatePlanetEvolutionStage(0.5, true).aviationRevealAlpha, 0);
    assert.equal(evaluatePlanetEvolutionStage(0.85, true).aviationRevealAlpha, 0);
    assert.ok(evaluatePlanetEvolutionStage(0.94, true).aviationRevealAlpha > 0.3);
    assert.equal(evaluatePlanetEvolutionStage(1, true).aviationRevealAlpha, 1);
  });
});

