import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EARTH_CONTINENTS,
  EARTH_LAND_PERCENT,
  EARTH_LAYERS,
  EARTH_OCEAN_PERCENT,
  EARTH_OCEANS,
  EARTH_PROTECTOR_ACTIONS,
  computeLocalSolarClock,
  evaluateClimateZoneByLatitude,
  evaluateDayNightHour,
} from './kidPlanetLab.ts';

test('Planet Lab ships complete Earth layers, 5 oceans, 7 continents, and 71/29 water-land balance', () => {
  assert.equal(EARTH_LAYERS.length, 4);
  assert.deepEqual(
    EARTH_LAYERS.map((l) => l.id),
    ['crust', 'mantle', 'outer-core', 'inner-core']
  );

  assert.equal(EARTH_OCEAN_PERCENT + EARTH_LAND_PERCENT, 100);
  assert.equal(EARTH_OCEANS.length, 5);
  assert.equal(EARTH_CONTINENTS.length, 7);
  assert.ok(EARTH_CONTINENTS.some((c) => c.id === 'antarctica'));
  assert.ok(EARTH_PROTECTOR_ACTIONS.length >= 4);

  for (const dest of [...EARTH_OCEANS, ...EARTH_CONTINENTS]) {
    assert.ok(dest.lonLat[0] >= -180 && dest.lonLat[0] <= 180, `${dest.name} lon out of range`);
    assert.ok(dest.lonLat[1] >= -90 && dest.lonLat[1] <= 90, `${dest.name} lat out of range`);
    assert.ok(dest.fact.length > 20);
  }
});

test('evaluateClimateZoneByLatitude accurately classifies Tropical, Temperate, and Polar zones and Equator distance', () => {
  const equator = evaluateClimateZoneByLatitude(0.4);
  assert.equal(equator.id, 'tropical');
  assert.equal(equator.hemisphere, 'Right on the Equator');

  const gaborone = evaluateClimateZoneByLatitude(-24.6);
  assert.equal(gaborone.id, 'temperate');
  assert.equal(gaborone.hemisphere, 'Southern Hemisphere');
  assert.ok(gaborone.distanceFromEquatorKm > 2600 && gaborone.distanceFromEquatorKm < 2900);
  assert.match(gaborone.equatorRelationText, /south of the Equator/i);

  const arctic = evaluateClimateZoneByLatitude(78);
  assert.equal(arctic.id, 'polar');
  assert.equal(arctic.hemisphere, 'Northern Hemisphere');
});

test('computeLocalSolarClock computes live daytime vs nighttime across opposite longitudes', () => {
  // 12:00 UTC
  const noonUtc = Date.UTC(2026, 5, 15, 12, 0, 0);
  const london = computeLocalSolarClock(0, noonUtc);
  assert.equal(london.hour24, 12);
  assert.equal(london.isDaytime, true);
  assert.equal(london.formattedTime, '12:00 PM');

  const pacificNight = computeLocalSolarClock(180, noonUtc);
  assert.equal(pacificNight.hour24, 0);
  assert.equal(pacificNight.isDaytime, false);
  assert.equal(pacificNight.phaseLabel, 'Nighttime');
});

test('evaluateDayNightHour steps cleanly through Sunrise, Midday, Sunset, and Nighttime', () => {
  const sunrise = evaluateDayNightHour(6);
  const noon = evaluateDayNightHour(12);
  const sunset = evaluateDayNightHour(18);
  const midnight = evaluateDayNightHour(0);

  assert.equal(sunrise.phase, 'Sunrise');
  assert.equal(sunrise.isDaytime, true);
  assert.equal(noon.phase, 'Midday');
  assert.equal(noon.sunAngleDeg, 0);
  assert.equal(sunset.phase, 'Sunset');
  assert.equal(midnight.phase, 'Nighttime');
  assert.equal(midnight.isDaytime, false);
});
