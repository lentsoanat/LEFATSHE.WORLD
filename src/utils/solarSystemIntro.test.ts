import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ATLAS_NATURAL_SPIN_DEG_PER_SEC,
  ATLAS_NATURAL_SPIN_RAD_PER_SEC,
  BASE_CAMERA_FOV_DEG,
  EARTH_LOCK_SPIN_RAD_PER_SEC,
  EARTH_PLANET_SPEC,
  HANDOFF_FADE_START_T,
  HANDOFF_START_T,
  MOON_ORBIT_RADIUS,
  PEAK_WARP_FOV_DEG,
  PHASE_ORBIT_END,
  PHASE_WARP_END,
  SOLAR_INTRO_DURATION_MS,
  SOLAR_SYSTEM_PLANETS,
  computeEarthContinuousSpin,
  computeElasticArrivalFactor,
  computeExactSphereCameraDistance,
  computeMoonWorldPosition,
  computePlanetPosition,
  evaluateSolarSystemIntroFrame,
  getSolarIntroThemePalette,
} from './solarSystemIntro.ts';

describe('solarSystemIntro', () => {
  it('defines all nine planets orbiting the Sun in order with Earth as the 3rd planet', () => {
    assert.equal(SOLAR_SYSTEM_PLANETS.length, 9);
    const names = SOLAR_SYSTEM_PLANETS.map((p) => p.name);
    assert.deepEqual(names, [
      'Mercury',
      'Venus',
      'Earth',
      'Mars',
      'Jupiter',
      'Saturn',
      'Uranus',
      'Neptune',
      'Pluto',
    ]);

    assert.equal(EARTH_PLANET_SPEC.name, 'Earth');
    assert.equal(EARTH_PLANET_SPEC.order, 3);
    assert.equal(EARTH_PLANET_SPEC.isEarth, true);

    for (let i = 1; i < SOLAR_SYSTEM_PLANETS.length; i++) {
      assert.ok(
        SOLAR_SYSTEM_PLANETS[i].orbitRadius > SOLAR_SYSTEM_PLANETS[i - 1].orbitRadius,
        `${SOLAR_SYSTEM_PLANETS[i].name} must orbit further out than ${SOLAR_SYSTEM_PLANETS[i - 1].name}`
      );
    }

    const saturn = SOLAR_SYSTEM_PLANETS.find((p) => p.id === 'saturn')!;
    assert.equal(saturn.hasRings, true);
    assert.ok((saturn.ringOuterFactor ?? 0) > (saturn.ringInnerFactor ?? 0));
  });

  it('moves all 9 planets and Earths Moon smoothly along their orbits', () => {
    for (const planet of SOLAR_SYSTEM_PLANETS) {
      const p0 = computePlanetPosition(planet, 0);
      const p1 = computePlanetPosition(planet, 0.35);

      const r0 = Math.hypot(p0.x, p0.y, p0.z);
      const r1 = Math.hypot(p1.x, p1.y, p1.z);
      assert.ok(
        Math.abs(r0 - planet.orbitRadius) < 1e-4,
        `${planet.name} radius at t=0 should match orbitRadius`
      );
      assert.ok(
        Math.abs(r1 - planet.orbitRadius) < 1e-4,
        `${planet.name} radius at t=0.35 should remain on orbitRadius`
      );

      const displacement = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
      assert.ok(displacement > 0.5, `${planet.name} must visibly orbit over time`);
    }

    const e0 = computePlanetPosition(EARTH_PLANET_SPEC, 0);
    const m0 = computeMoonWorldPosition(e0, 0);
    const m1 = computeMoonWorldPosition(e0, 0.5);
    const moonDist0 = Math.hypot(m0.x - e0.x, m0.y - e0.y - 0.32, m0.z - e0.z);
    assert.ok(Math.abs(moonDist0 - MOON_ORBIT_RADIUS) < 1e-3);
    assert.ok(Math.hypot(m1.x - m0.x, m1.y - m0.y, m1.z - m0.z) > 0.5);
  });

  it('computes exact perspective distance so Earth subtends the exact Atlas 3D globe pixel radius', () => {
    const viewportWidth = 1440;
    const viewportHeight = 900;
    const R = EARTH_PLANET_SPEC.radius;
    const d = computeExactSphereCameraDistance({
      sphereRadius: R,
      fovDeg: BASE_CAMERA_FOV_DEG,
      viewportWidth,
      viewportHeight,
      zoom3d: 1,
    });

    assert.ok(d > R * 1.2, 'Camera must stay outside the planet sphere');

    const halfFovRad = (BASE_CAMERA_FOV_DEG * Math.PI) / 360;
    const tanAlpha = R / Math.sqrt(d * d - R * R);
    const projectedHalfHeightFraction = tanAlpha / Math.tan(halfFovRad);
    const projectedPxRadius = projectedHalfHeightFraction * (viewportHeight * 0.5);
    const expectedPxRadius = Math.min(viewportWidth, viewportHeight) * 0.4;

    assert.ok(
      Math.abs(projectedPxRadius - expectedPxRadius) < 0.05,
      `Projected pixel radius ${projectedPxRadius} must match Atlas 3D globe radius ${expectedPxRadius}`
    );
  });

  it('flies smoothly with banked roll, monotonic continuous Earth spin, elastic arrival settle, and zero discontinuities', () => {
    assert.ok(SOLAR_INTRO_DURATION_MS >= 4500 && SOLAR_INTRO_DURATION_MS <= 7500);
    assert.equal(ATLAS_NATURAL_SPIN_DEG_PER_SEC, 8.5);
    assert.ok(Math.abs(ATLAS_NATURAL_SPIN_RAD_PER_SEC - (8.5 * Math.PI) / 180) < 1e-9);

    const start = evaluateSolarSystemIntroFrame({
      progress: 0,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(start.phase, 'orbiting');
    assert.equal(start.warpIntensity, 0);
    assert.equal(start.cameraRollRad, 0);
    assert.equal(start.fovDeg, BASE_CAMERA_FOV_DEG);
    assert.equal(start.orbitLinesOpacity, 1);
    assert.equal(start.handoffStarted, false);
    assert.equal(start.canvasOpacity, 1);

    const startDistToEarth = Math.hypot(
      start.cameraPos.x - start.earthPos.x,
      start.cameraPos.y - start.earthPos.y,
      start.cameraPos.z - start.earthPos.z
    );
    assert.ok(
      startDistToEarth > 195,
      `Camera must start very far away so Earth appears as a small ball, got ${startDistToEarth}`
    );

    let prevDist = startDistToEarth;
    let prevFov = start.fovDeg;
    let prevSpin = start.earthSpinRad;
    let sawElasticCloser = false;
    let sawElasticRebound = false;
    let sawBankedRoll = false;
    for (let i = 1; i <= 200; i++) {
      const g = i / 200;
      const frame = evaluateSolarSystemIntroFrame({
        progress: g,
        viewportWidth: 1440,
        viewportHeight: 900,
      });
      const dist = Math.hypot(
        frame.cameraPos.x - frame.earthPos.x,
        frame.cameraPos.y - frame.earthPos.y,
        frame.cameraPos.z - frame.earthPos.z
      );
      const relDelta = Math.abs(dist - prevDist) / Math.max(1, prevDist);
      assert.ok(
        relDelta < 0.12,
        `Camera distance jumped abruptly at g=${g.toFixed(3)}: ${prevDist.toFixed(2)} -> ${dist.toFixed(2)}`
      );
      assert.ok(
        Math.abs(frame.fovDeg - prevFov) < 2.2,
        `FOV jumped abruptly at g=${g.toFixed(3)}: ${prevFov.toFixed(2)} -> ${frame.fovDeg.toFixed(2)}`
      );
      assert.ok(
        frame.earthSpinRad > prevSpin,
        `Earth spin must strictly increase monotonically at g=${g.toFixed(3)}`
      );
      assert.ok(
        frame.earthSpinVelRadPerSec >= EARTH_LOCK_SPIN_RAD_PER_SEC - 1e-6,
        `Earth spin velocity must never drop below natural cruise speed`
      );
      if (Math.abs(frame.cameraRollRad) > 0.04) {
        sawBankedRoll = true;
      }
      if (g >= 0.56 && g <= 0.68 && frame.elasticFactor < 0.97) {
        sawElasticCloser = true;
      }
      if (g >= 0.68 && g <= 0.78 && frame.elasticFactor > 1.005) {
        sawElasticRebound = true;
      }
      prevDist = dist;
      prevFov = frame.fovDeg;
      prevSpin = frame.earthSpinRad;
    }

    assert.equal(sawBankedRoll, true, 'Expected smooth banked roll lean during sweeping flight');
    assert.equal(sawElasticCloser, true, 'Expected smooth elastic momentum cushion closer on arrival');
    assert.equal(sawElasticRebound, true, 'Expected gentle damped elastic rebound before settle');
    assert.equal(computeElasticArrivalFactor(0), 1);
    assert.equal(computeElasticArrivalFactor(HANDOFF_START_T), 1);

    const midWarp = evaluateSolarSystemIntroFrame({
      progress: (PHASE_ORBIT_END + PHASE_WARP_END) * 0.5,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(midWarp.phase, 'warp');
    assert.ok(midWarp.warpIntensity > 0.6);
    assert.ok(midWarp.fovDeg > BASE_CAMERA_FOV_DEG + 10 && midWarp.fovDeg <= PEAK_WARP_FOV_DEG + 0.1);

    const spinEarly = evaluateSolarSystemIntroFrame({
      progress: PHASE_WARP_END,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    const handoffPoint = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_START_T,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(spinEarly.phase, 'earth-spin');
    assert.equal(handoffPoint.phase, 'earth-spin');
    assert.equal(spinEarly.warpIntensity, 0);
    assert.equal(handoffPoint.cameraRollRad, 0);
    assert.equal(handoffPoint.fovDeg, BASE_CAMERA_FOV_DEG);
    assert.ok(
      handoffPoint.earthSpinRad - spinEarly.earthSpinRad > 0.08,
      'Earth must visibly spin during the blue-ball arrival beat'
    );

    const distAtHandoff = Math.hypot(
      handoffPoint.cameraPos.x - handoffPoint.earthPos.x,
      handoffPoint.cameraPos.y - handoffPoint.earthPos.y,
      handoffPoint.cameraPos.z - handoffPoint.earthPos.z
    );
    const expectedLockDist = computeExactSphereCameraDistance({
      sphereRadius: EARTH_PLANET_SPEC.radius,
      fovDeg: BASE_CAMERA_FOV_DEG,
      viewportWidth: 1440,
      viewportHeight: 900,
      zoom3d: 1,
    });
    assert.ok(
      Math.abs(distAtHandoff - expectedLockDist) < 0.02,
      `Handoff distance ${distAtHandoff} must match exact lock distance ${expectedLockDist}`
    );
    // Hold opaque through HANDOFF_FADE_START_T so GlobeAssemblyCanvas bridges seamlessly on top with zero alpha dip
    assert.equal(handoffPoint.canvasOpacity, 1);
    const fadeStartPoint = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_FADE_START_T,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(fadeStartPoint.canvasOpacity, 1);

    const end = evaluateSolarSystemIntroFrame({
      progress: 1,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(end.handoffStarted, true);
    assert.equal(end.canvasOpacity, 0);
  });

  it('provides distinct theme palettes respecting Light and Dark mode selections from frame 0', () => {
    const light = getSolarIntroThemePalette('light');
    const dark = getSolarIntroThemePalette('dark');
    const photoreal = getSolarIntroThemePalette('photoreal');

    assert.equal(light.isLight, true);
    assert.equal(dark.isLight, false);
    assert.equal(photoreal.isLight, false);
    assert.notEqual(light.containerBg, dark.containerBg);
    assert.notEqual(light.skyZenithHex, dark.skyZenithHex);
    assert.equal(light.warpUseAdditive, false);
    assert.equal(dark.warpUseAdditive, true);
    assert.equal(light.bgEndHex, '#DBE7F4');
    assert.equal(dark.bgEndHex, '#070B14');
  });

  it('keeps Earth spinning steadily at natural planetary rate during extraSpinSec', () => {
    const s1 = computeEarthContinuousSpin(HANDOFF_START_T - 0.01, 0.5);
    const s2 = computeEarthContinuousSpin(HANDOFF_START_T - 0.01, 1.5);
    assert.ok(
      Math.abs((s2.angleRad - s1.angleRad) - EARTH_LOCK_SPIN_RAD_PER_SEC) < 1e-4,
      'Extra spin must advance cleanly at natural cruise velocity'
    );

    const f2 = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_START_T - 0.01,
      viewportWidth: 1440,
      viewportHeight: 900,
      extraSpinSec: 1.5,
    });
    assert.equal(f2.canvasOpacity, 1);
  });

  it('fades out distant planets, asteroid belt, Sun, and Moon monotonically with zero abrupt pop-off', () => {
    const start = evaluateSolarSystemIntroFrame({
      progress: 0,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(start.distantPlanetsOpacity, 1);
    assert.equal(start.asteroidBeltOpacity, 1);
    assert.equal(start.sunOpacity, 1);
    assert.equal(start.moonOpacity, 1);

    let prevPlanets = start.distantPlanetsOpacity;
    let prevBelt = start.asteroidBeltOpacity;
    let prevSun = start.sunOpacity;
    let prevMoon = start.moonOpacity;

    for (let i = 1; i <= 200; i++) {
      const g = i / 200;
      const f = evaluateSolarSystemIntroFrame({
        progress: g,
        viewportWidth: 1440,
        viewportHeight: 900,
      });

      assert.ok(f.distantPlanetsOpacity <= prevPlanets + 1e-6);
      assert.ok(f.asteroidBeltOpacity <= prevBelt + 1e-6);
      assert.ok(f.sunOpacity <= prevSun + 1e-6);
      assert.ok(f.moonOpacity <= prevMoon + 1e-6);

      assert.ok(prevPlanets - f.distantPlanetsOpacity < 0.045, `Planets faded too abruptly at g=${g}`);
      assert.ok(prevBelt - f.asteroidBeltOpacity < 0.045, `Asteroid belt faded too abruptly at g=${g}`);
      assert.ok(prevSun - f.sunOpacity < 0.045, `Sun faded too abruptly at g=${g}`);
      assert.ok(prevMoon - f.moonOpacity < 0.045, `Moon faded too abruptly at g=${g}`);

      prevPlanets = f.distantPlanetsOpacity;
      prevBelt = f.asteroidBeltOpacity;
      prevSun = f.sunOpacity;
      prevMoon = f.moonOpacity;
    }

    // Moon should linger visibly longer than distant planets as we approach Earth
    const midApproach = evaluateSolarSystemIntroFrame({
      progress: 0.65,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.ok(
      midApproach.moonOpacity > midApproach.distantPlanetsOpacity,
      'Moon should stay softly visible longer than distant planets during Earth approach'
    );

    // All surrounding bodies must be fully dissolved before handoff begins
    const atHandoff = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_START_T,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(atHandoff.distantPlanetsOpacity, 0);
    assert.equal(atHandoff.asteroidBeltOpacity, 0);
    assert.equal(atHandoff.sunOpacity, 0);
    assert.equal(atHandoff.moonOpacity, 0);
  });
});

