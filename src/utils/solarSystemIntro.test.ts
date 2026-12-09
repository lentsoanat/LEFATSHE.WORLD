import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASE_CAMERA_FOV_DEG,
  EARTH_PLANET_SPEC,
  HANDOFF_START_T,
  PEAK_WARP_FOV_DEG,
  PHASE_ORBIT_END,
  PHASE_WARP_END,
  SOLAR_INTRO_DURATION_MS,
  SOLAR_SYSTEM_PLANETS,
  computeExactSphereCameraDistance,
  computePlanetPosition,
  evaluateSolarSystemIntroFrame,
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

    // Strictly increasing orbital radii
    for (let i = 1; i < SOLAR_SYSTEM_PLANETS.length; i++) {
      assert.ok(
        SOLAR_SYSTEM_PLANETS[i].orbitRadius > SOLAR_SYSTEM_PLANETS[i - 1].orbitRadius,
        `${SOLAR_SYSTEM_PLANETS[i].name} must orbit further out than ${SOLAR_SYSTEM_PLANETS[i - 1].name}`
      );
    }

    // Saturn has iconic rings
    const saturn = SOLAR_SYSTEM_PLANETS.find((p) => p.id === 'saturn')!;
    assert.equal(saturn.hasRings, true);
    assert.ok((saturn.ringOuterFactor ?? 0) > (saturn.ringInnerFactor ?? 0));
  });

  it('moves all 9 planets along their orbits around the Sun at their specified orbital radii', () => {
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

    // Verify inverse projection recovers exact pixel radius: min(w, h) * 0.4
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

  it('transitions cleanly across orbiting -> warp -> earth-spin -> seamless handoff', () => {
    assert.ok(SOLAR_INTRO_DURATION_MS >= 4500 && SOLAR_INTRO_DURATION_MS <= 7000);

    const start = evaluateSolarSystemIntroFrame({
      progress: 0,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(start.phase, 'orbiting');
    assert.equal(start.warpIntensity, 0);
    assert.equal(start.fovDeg, BASE_CAMERA_FOV_DEG);
    assert.equal(start.orbitLinesOpacity, 1);
    assert.equal(start.handoffStarted, false);
    assert.equal(start.canvasOpacity, 1);

    const startDistToSun = Math.hypot(start.cameraPos.x, start.cameraPos.y, start.cameraPos.z);
    assert.ok(startDistToSun > 130, `Camera must start very far from solar system, got ${startDistToSun}`);

    // Peak warp phase
    const midWarp = evaluateSolarSystemIntroFrame({
      progress: (PHASE_ORBIT_END + PHASE_WARP_END) * 0.5,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(midWarp.phase, 'warp');
    assert.ok(midWarp.warpIntensity > 0.75, `Expected strong warp intensity mid-flight, got ${midWarp.warpIntensity}`);
    assert.ok(
      midWarp.fovDeg > BASE_CAMERA_FOV_DEG + 25 && midWarp.fovDeg <= PEAK_WARP_FOV_DEG + 0.1,
      `Expected wide warp FOV kick, got ${midWarp.fovDeg}`
    );

    // Arrived at spinning blue Earth
    const spinEarly = evaluateSolarSystemIntroFrame({
      progress: PHASE_WARP_END + 0.05,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    const spinLate = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_START_T - 0.02,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(spinEarly.phase, 'earth-spin');
    assert.equal(spinLate.phase, 'earth-spin');
    assert.equal(spinEarly.warpIntensity, 0);
    assert.equal(spinLate.fovDeg, BASE_CAMERA_FOV_DEG);
    assert.ok(
      spinLate.earthSpinRad - spinEarly.earthSpinRad > 1.2,
      'Earth must visibly spin during the blue-ball arrival beat'
    );

    // Distance to Earth at spinLate must match exact locked camera distance
    const distLate = Math.hypot(
      spinLate.cameraPos.x - spinLate.earthPos.x,
      spinLate.cameraPos.y - spinLate.earthPos.y,
      spinLate.cameraPos.z - spinLate.earthPos.z
    );
    const expectedLockDist = computeExactSphereCameraDistance({
      sphereRadius: EARTH_PLANET_SPEC.radius,
      fovDeg: BASE_CAMERA_FOV_DEG,
      viewportWidth: 1440,
      viewportHeight: 900,
      zoom3d: 1,
    });
    assert.ok(
      Math.abs(distLate - expectedLockDist) < 0.05,
      `Arrival distance ${distLate} must match exact lock distance ${expectedLockDist}`
    );

    // Handoff end fades out cleanly
    const end = evaluateSolarSystemIntroFrame({
      progress: 1,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    assert.equal(end.handoffStarted, true);
    assert.equal(end.canvasOpacity, 0);
  });

  it('keeps Earth spinning continuously if extraSpinSec is positive while waiting for features', () => {
    const f1 = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_START_T - 0.01,
      viewportWidth: 1440,
      viewportHeight: 900,
      extraSpinSec: 0.5,
    });
    const f2 = evaluateSolarSystemIntroFrame({
      progress: HANDOFF_START_T - 0.01,
      viewportWidth: 1440,
      viewportHeight: 900,
      extraSpinSec: 1.5,
    });
    assert.equal(f2.canvasOpacity, 1);
    assert.ok(f2.earthSpinRad > f1.earthSpinRad + 1.0);
  });
});
