import test from 'node:test';
import assert from 'node:assert/strict';
import {
  altitudeKmToNormalizedHeight,
  buildGreatCircleArcPoints,
  computeExplodedLayerOffset,
  computeOrbitEarthPosition,
  computeSunDirectionForHour,
  latLonToCartesian,
  targetGlobeRotationForLatLon,
} from './planetLabThreeMath.ts';

test('latLonToCartesian maps Prime Meridian, Poles, and East/West hemispheres accurately', () => {
  const eqPrime = latLonToCartesian(0, 0, 2);
  assert.ok(Math.abs(eqPrime.x - 2) < 1e-6);
  assert.ok(Math.abs(eqPrime.y) < 1e-6);
  assert.ok(Math.abs(eqPrime.z) < 1e-6);

  const northPole = latLonToCartesian(90, 25, 2);
  assert.ok(Math.abs(northPole.y - 2) < 1e-6);
  assert.ok(Math.hypot(northPole.x, northPole.z) < 1e-6);

  const east90 = latLonToCartesian(0, 90, 2);
  assert.ok(Math.abs(east90.z + 2) < 1e-6);

  const west90 = latLonToCartesian(0, -90, 2);
  assert.ok(Math.abs(west90.z - 2) < 1e-6);
});

test('buildGreatCircleArcPoints elevates midpoint smoothly and handles antipodal guard', () => {
  const pts = buildGreatCircleArcPoints(-26.2, 28.0, 35.7, 139.7, 1.74, 0.58, 32);
  assert.equal(pts.length, 33);

  const rStart = Math.hypot(pts[0].x, pts[0].y, pts[0].z);
  const rMid = Math.hypot(pts[16].x, pts[16].y, pts[16].z);
  const rEnd = Math.hypot(pts[32].x, pts[32].y, pts[32].z);

  assert.ok(Math.abs(rStart - 1.74) < 1e-4);
  assert.ok(Math.abs(rEnd - 1.74) < 1e-4);
  assert.ok(rMid > 2.0, `Expected elevated Great-Circle midpoint > 2.0, got ${rMid}`);

  // Antipodal guard (0,0) -> (0,180) must never return NaN
  const anti = buildGreatCircleArcPoints(0, 0, 0, 180, 1.74, 0.58, 16);
  for (const p of anti) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  }
});

test('computeOrbitEarthPosition places June at -X (North tilts toward Sun) and Dec at +X', () => {
  const dec = computeOrbitEarthPosition(11, 3.5, 3.2);
  assert.ok(dec.x > 3.4);
  assert.ok(Math.abs(dec.z) < 1e-6);

  const jun = computeOrbitEarthPosition(5, 3.5, 3.2);
  assert.ok(jun.x < -3.4);
  assert.ok(Math.abs(jun.z) < 1e-6);
});

test('computeSunDirectionForHour places sunrise in East (+X), noon at +Z, sunset in West (-X), midnight at -Z', () => {
  const sunriseEq = computeSunDirectionForHour(6, 0);
  assert.ok(Math.abs(sunriseEq.x - 1) < 1e-6);
  assert.ok(Math.abs(sunriseEq.z) < 1e-6);

  const noonEq = computeSunDirectionForHour(12, 0);
  assert.ok(Math.abs(noonEq.z - 1) < 1e-6);
  assert.ok(Math.abs(noonEq.x) < 1e-6);

  const sunsetEq = computeSunDirectionForHour(18, 0);
  assert.ok(Math.abs(sunsetEq.x + 1) < 1e-6);
  assert.ok(Math.abs(sunsetEq.z) < 1e-6);

  const midnightEq = computeSunDirectionForHour(0, 0);
  assert.ok(Math.abs(midnightEq.z + 1) < 1e-6);
  assert.ok(Math.abs(midnightEq.x) < 1e-6);
});

test('altitudeKmToNormalizedHeight is strictly monotonic from 0 km to 600 km', () => {
  const samples = [0, 5, 12, 30, 50, 70, 85, 100, 408, 500, 600];
  let prev = -1;
  for (const km of samples) {
    const h = altitudeKmToNormalizedHeight(km);
    assert.ok(h > prev, `Expected height(${km}) > ${prev}, got ${h}`);
    assert.ok(h >= 0 && h <= 1);
    prev = h;
  }
});

test('computeExplodedLayerOffset separates concentric shells linearly with explodeFactor', () => {
  const closed = computeExplodedLayerOffset('inner-core', 0);
  assert.equal(closed.x, 0);
  assert.equal(closed.z, 0);

  const openCrust = computeExplodedLayerOffset('crust', 1);
  const openInner = computeExplodedLayerOffset('inner-core', 1);
  assert.ok(openCrust.x < 0 && openInner.x > 0);
});

test('targetGlobeRotationForLatLon clamps extreme polar tilts safely', () => {
  const north = targetGlobeRotationForLatLon(90, 0);
  const south = targetGlobeRotationForLatLon(-90, 0);
  assert.ok(north.rotX <= 1.25 && north.rotX > 0);
  assert.ok(south.rotX >= -1.25 && south.rotX < 0);
});
