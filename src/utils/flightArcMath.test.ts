import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFlightArcFrame,
  computeCursorAnchoredPan,
  computeHeadingDegrees,
  distanceToPolylinePx,
  interpolatePolylineContinuous,
} from './flightArcMath.ts';

describe('flightArcMath', () => {
  it('smoothly interpolates continuous sub-segment positions without discrete jumps', () => {
    const pts: Array<[number, number]> = [
      [0, 0],
      [100, 0],
      [200, 100],
    ];
    const midFirst = interpolatePolylineContinuous(pts, 0.25);
    assert.ok(midFirst);
    assert.equal(midFirst.point.x, 50);
    assert.equal(midFirst.point.y, 0);

    const midSecond = interpolatePolylineContinuous(pts, 0.75);
    assert.ok(midSecond);
    assert.equal(midSecond.point.x, 150);
    assert.equal(midSecond.point.y, 50);
  });

  it('computes accurate SVG heading degrees from tangent vectors', () => {
    assert.equal(computeHeadingDegrees(10, 0), 0);
    assert.equal(computeHeadingDegrees(0, 10), 90);
    assert.equal(computeHeadingDegrees(-10, 0), 180);
    assert.equal(computeHeadingDegrees(0, -10), -90);
  });

  it('elevates the flight arc above the ground shadow at mid-flight and lands flush at endpoints', () => {
    const pts: Array<[number, number]> = [
      [100, 400],
      [250, 400],
      [400, 400],
    ];
    const takeoff = buildFlightArcFrame(pts, 0, { maxLiftPx: 40 });
    const cruise = buildFlightArcFrame(pts, 0.5, { maxLiftPx: 40 });
    const landing = buildFlightArcFrame(pts, 1, { maxLiftPx: 40 });

    assert.ok(takeoff && cruise && landing);
    assert.equal(takeoff.phase, 'Climbing');
    assert.equal(cruise.phase, 'Cruising');
    assert.equal(landing.phase, 'Arrived');

    // Endpoints touch the surface shadow
    assert.ok(Math.abs(takeoff.aircraft.y - takeoff.shadow.y) < 0.01);
    assert.ok(Math.abs(landing.aircraft.y - landing.shadow.y) < 0.01);

    // Mid-flight peaks at full lift above surface shadow
    assert.ok(Math.abs(cruise.shadow.y - cruise.aircraft.y - 40) < 0.01);
    assert.ok(cruise.altitudeFactor > 0.99);
    assert.ok(cruise.contrailPath.startsWith('M'));
    assert.ok(cruise.groundShadowPath.startsWith('M'));
  });

  it('keeps the geographic coordinate under the cursor stationary when zooming', () => {
    const viewportWidth = 1440;
    const viewportHeight = 900;
    const cx = viewportWidth / 2;
    const cy = viewportHeight / 2;
    const mapPtX = 910;
    const mapPtY = 320;
    const currentPanX = 40;
    const currentPanY = -25;
    const currentZoom = 1.5;
    const nextZoom = 2.4;

    // Where mapPt currently appears on screen
    const cursorX = cx + currentPanX + (mapPtX - cx) * currentZoom;
    const cursorY = cy + currentPanY + (mapPtY - cy) * currentZoom;

    const nextPan = computeCursorAnchoredPan({
      cursorX,
      cursorY,
      viewportWidth,
      viewportHeight,
      currentPanX,
      currentPanY,
      currentZoom,
      nextZoom,
    });

    const newScreenX = cx + nextPan.x + (mapPtX - cx) * nextZoom;
    const newScreenY = cy + nextPan.y + (mapPtY - cy) * nextZoom;

    assert.ok(Math.abs(newScreenX - cursorX) < 1e-6);
    assert.ok(Math.abs(newScreenY - cursorY) < 1e-6);
  });

  it('computes polyline hit distance accurately while ignoring antimeridian jumps', () => {
    const pts: Array<[number, number]> = [
      [10, 100],
      [110, 100],
      [1300, 100], // huge antimeridian jump
      [1400, 100],
    ];
    assert.equal(distanceToPolylinePx(60, 105, pts), 5);
    // Point midway across the antimeridian jump should not falsely hit the jump segment
    assert.ok(distanceToPolylinePx(700, 100, pts) > 400);
  });
});
