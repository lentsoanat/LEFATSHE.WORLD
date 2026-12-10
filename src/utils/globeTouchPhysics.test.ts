import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPolarResistance,
  applyZoomRubberBand,
  clampGlobeZoom,
  computeGlobeDragSensitivity,
  computeTouchReleaseVelocity,
  getDragSlopPx,
  GLOBE_LAT_HARD_LIMIT,
  GLOBE_LAT_SOFT_LIMIT,
  GLOBE_ZOOM_MAX,
  GLOBE_ZOOM_MIN,
  isDoubleTapGesture,
  isWithinTapSlop,
  stepGlobeMomentum,
} from './globeTouchPhysics';

test('touch drag slop tolerates fingertip wobble while mouse remains crisp', () => {
  assert.equal(getDragSlopPx('touch'), 9);
  assert.equal(getDragSlopPx('mouse'), 4);
  assert.equal(isWithinTapSlop(6, 5, 'touch'), true);
  assert.equal(isWithinTapSlop(10, 0, 'touch'), false);
  assert.equal(isWithinTapSlop(5, 0, 'mouse'), false);
});

test('globe drag sensitivity scales inversely with viewport globe radius and zoom', () => {
  const mobileSens = computeGlobeDragSensitivity(390, 844, 1, 'touch');
  const desktopSens = computeGlobeDragSensitivity(1440, 900, 1, 'mouse');
  assert.ok(mobileSens > desktopSens * 1.8, 'Compact mobile screen should rotate more degrees per pixel');

  const zoomedSens = computeGlobeDragSensitivity(390, 844, 2, 'touch');
  assert.ok(Math.abs(zoomedSens - mobileSens * 0.5) < 0.001, 'Doubling zoom should halve sensitivity');
});

test('windowed release velocity is frame-rate-independent across 60Hz and 120Hz', () => {
  // Constant 0.8 px/ms leftward flick over 96ms
  const samples60 = Array.from({ length: 7 }, (_, i) => ({
    x: 300 - i * 16 * 0.8,
    y: 400,
    t: 1000 + i * 16,
  }));
  const samples120 = Array.from({ length: 13 }, (_, i) => ({
    x: 300 - i * 8 * 0.8,
    y: 400,
    t: 1000 + i * 8,
  }));

  const v60 = computeTouchReleaseVelocity(samples60, 1096, 'touch');
  const v120 = computeTouchReleaseVelocity(samples120, 1096, 'touch');

  assert.ok(v60.vx < -0.75);
  assert.ok(Math.abs(v60.vx - v120.vx) < 0.03, `Expected 60Hz (${v60.vx}) ~= 120Hz (${v120.vx})`);
});

test('release velocity survives fingertip lift-off micro-stall and zeros on deliberate hold', () => {
  const flickWithLiftoffStall = [
    { x: 100, y: 200, t: 1000 },
    { x: 130, y: 200, t: 1016 },
    { x: 162, y: 200, t: 1032 },
    { x: 194, y: 200, t: 1048 },
    // Final micro-stall sample as finger lifts off glass
    { x: 194.2, y: 200, t: 1060 },
  ];
  const vFlick = computeTouchReleaseVelocity(flickWithLiftoffStall, 1064, 'touch');
  assert.ok(vFlick.vx > 1.5, `Expected preserved flick velocity, got ${vFlick.vx}`);

  // Deliberate pause > 120ms before lifting should produce zero glide
  const vHold = computeTouchReleaseVelocity(flickWithLiftoffStall, 1210, 'touch');
  assert.equal(vHold.vx, 0);
  assert.equal(vHold.vy, 0);
});

test('polar resistance cushions smoothly beyond soft limit without exceeding hard limit', () => {
  assert.equal(applyPolarResistance(45), 45);
  const pulled = applyPolarResistance(85);
  assert.ok(pulled > GLOBE_LAT_SOFT_LIMIT && pulled < GLOBE_LAT_HARD_LIMIT);
  const extreme = applyPolarResistance(-300);
  assert.ok(extreme < -GLOBE_LAT_SOFT_LIMIT && extreme > -GLOBE_LAT_HARD_LIMIT);
});

test('zoom rubber band resists beyond bounds while clampGlobeZoom snaps cleanly', () => {
  assert.equal(applyZoomRubberBand(2.0), 2.0);
  const under = applyZoomRubberBand(0.3);
  assert.ok(under < GLOBE_ZOOM_MIN && under > 0.54);
  const over = applyZoomRubberBand(7.5);
  assert.ok(over > GLOBE_ZOOM_MAX && over < 5.05);
  assert.equal(clampGlobeZoom(under), GLOBE_ZOOM_MIN);
  assert.equal(clampGlobeZoom(over), GLOBE_ZOOM_MAX);
});

test('globe momentum glides smoothly with frame-rate-independent travel and rebounds polar over-pull', () => {
  const simulate = (dtMs: number) => {
    let rot: [number, number, number] = [0, 74, 0]; // Over-pulled past +68° polar soft limit
    let vel = { x: 1.2, y: 0 };
    for (let t = 0; t < 2000; t += dtMs) {
      const step = stepGlobeMomentum({
        rotation: rot,
        velocityPxPerMs: vel,
        dtMs,
        viewportWidth: 390,
        viewportHeight: 844,
        zoom3d: 1,
        pointerType: 'touch',
      });
      rot = step.rotation;
      vel = step.velocityPxPerMs;
      if (!step.active) break;
    }
    return { rot, vel };
  };

  const sim60 = simulate(16);
  const sim120 = simulate(8);

  assert.ok(sim60.rot[0] > 140, `Expected generous touch flick glide, got ${sim60.rot[0]}°`);
  assert.ok(
    Math.abs(sim60.rot[0] - sim120.rot[0]) < 1.5,
    `Expected 60Hz (${sim60.rot[0]}) ~= 120Hz (${sim120.rot[0]}) total glide`
  );
  assert.ok(
    Math.abs(sim60.rot[1] - GLOBE_LAT_SOFT_LIMIT) < 0.15,
    `Expected polar rebound to ${GLOBE_LAT_SOFT_LIMIT}°, got ${sim60.rot[1]}°`
  );
  assert.equal(sim60.vel.x, 0);
});

test('double-tap detection requires close spatial proximity and fast interval', () => {
  assert.equal(isDoubleTapGesture({ x: 200, y: 300, t: 1000 }, { x: 210, y: 306, t: 1200 }), true);
  assert.equal(isDoubleTapGesture({ x: 200, y: 300, t: 1000 }, { x: 210, y: 306, t: 1450 }), false);
  assert.equal(isDoubleTapGesture({ x: 200, y: 300, t: 1000 }, { x: 260, y: 300, t: 1180 }), false);
});
