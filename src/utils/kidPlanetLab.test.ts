import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EARTH_CONTINENTS,
  EARTH_LAND_PERCENT,
  EARTH_LAYERS,
  EARTH_OCEAN_PERCENT,
  EARTH_OCEANS,
  EARTH_PROTECTOR_ACTIONS,
  TECTONIC_BOUNDARIES,
  TECTONIC_LANDMARKS,
  WATER_CYCLE_STAGES,
  computeGreatCircleJourney,
  computeLocalSolarClock,
  evaluateAtmosphereAltitude,
  evaluateClimateZoneByLatitude,
  evaluateDayNightHour,
  evaluateEarthSeason,
} from './kidPlanetLab.ts';

test('Planet Lab ships complete Earth layers, 5 oceans, 7 continents, tectonics, water cycle, and 71/29 balance', () => {
  assert.equal(EARTH_LAYERS.length, 4);
  assert.deepEqual(
    EARTH_LAYERS.map((l) => l.id),
    ['crust', 'mantle', 'outer-core', 'inner-core']
  );

  assert.equal(EARTH_OCEAN_PERCENT + EARTH_LAND_PERCENT, 100);
  assert.equal(EARTH_OCEANS.length, 5);
  assert.equal(EARTH_CONTINENTS.length, 7);
  assert.equal(TECTONIC_BOUNDARIES.length, 4);
  assert.equal(TECTONIC_LANDMARKS.length, 4);
  assert.equal(WATER_CYCLE_STAGES.length, 4);
  assert.ok(EARTH_CONTINENTS.some((c) => c.id === 'antarctica'));
  assert.ok(EARTH_PROTECTOR_ACTIONS.length >= 4);

  for (const dest of [...EARTH_OCEANS, ...EARTH_CONTINENTS, ...TECTONIC_LANDMARKS]) {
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

test('evaluateEarthSeason models opposite hemisphere seasons, solstices, and daylight duration', () => {
  const june = evaluateEarthSeason(5, 45);
  assert.equal(june.monthName, 'June');
  assert.equal(june.northSeason, 'Summer');
  assert.equal(june.southSeason, 'Winter');
  assert.ok(june.solarDeclinationDeg > 20);
  assert.ok(june.daylightHoursAtLat > 14);

  const dec = evaluateEarthSeason(11, 45);
  assert.equal(dec.northSeason, 'Winter');
  assert.equal(dec.southSeason, 'Summer');
  assert.ok(dec.solarDeclinationDeg < -20);
  assert.ok(dec.daylightHoursAtLat < 10);
});

test('evaluateAtmosphereAltitude transitions cleanly from Troposphere to Exosphere', () => {
  assert.equal(evaluateAtmosphereAltitude(5).layerId, 'troposphere');
  assert.equal(evaluateAtmosphereAltitude(28).layerId, 'stratosphere');
  assert.equal(evaluateAtmosphereAltitude(68).layerId, 'mesosphere');
  assert.equal(evaluateAtmosphereAltitude(408).layerId, 'thermosphere');
  assert.equal(evaluateAtmosphereAltitude(560).layerId, 'exosphere');
});

test('computeGreatCircleJourney calculates accurate Haversine distances and equator crossings', () => {
  // Johannesburg to London (~9,050 km)
  const jnbToLon = computeGreatCircleJourney(
    { name: 'Johannesburg', lat: -26.2, lon: 28.0 },
    { name: 'London', lat: 51.5, lon: -0.1 }
  );
  assert.ok(jnbToLon.distanceKm > 8700 && jnbToLon.distanceKm < 9400);
  assert.equal(jnbToLon.crossesEquator, true);
  assert.ok(jnbToLon.estimatedFlightHours > 9 && jnbToLon.estimatedFlightHours < 13);
});
