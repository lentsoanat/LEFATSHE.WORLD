import assert from 'node:assert/strict';
import test from 'node:test';
import type { CountryMetadata } from '../types/atlas';
import {
  computeOrbit2DFrame,
  computeOrbit3DFrame,
  computeSphericalMeanCoordinates,
  dampAngleDeg,
  resolveOrbitAnchor,
  shortestAngleDeltaDeg,
} from './cinematicOrbit';

function makeCountry(partial: Partial<CountryMetadata> & { cca3: string; name: string }): CountryMetadata {
  return {
    cca2: partial.cca3.slice(0, 2),
    ccn3: partial.ccn3 ?? '000',
    officialName: partial.name,
    capital: 'Capital',
    region: 'Africa',
    subregion: 'Southern Africa',
    africaSubregion: 'Southern Africa',
    isSovereignAfrica: true,
    areaKm2: 100_000,
    latlng: [0, 0],
    flagSvg: '',
    flagPng: '',
    flagAlt: '',
    currencies: [],
    languages: [],
    borders: [],
    landlocked: false,
    unMember: true,
    callingCode: null,
    demonym: null,
    ...partial,
  };
}

test('resolveOrbitAnchor prioritizes selected country over subregion and continent', () => {
  const zaf = makeCountry({
    cca3: 'ZAF',
    ccn3: '710',
    name: 'South Africa',
    latlng: [-29, 24],
    africaSubregion: 'Southern Africa',
  });
  const anchor = resolveOrbitAnchor({
    selectedIso3: 'ZAF',
    selectedCoords: [25.08, -28.99],
    countriesByIso3: { ZAF: zaf },
    regionFocus: 'africa',
    subregion: 'West Africa',
  });

  assert.equal(anchor.scope, 'country');
  assert.equal(anchor.label, 'South Africa');
  assert.deepEqual(anchor.coordinates, [25.08, -28.99]);
});

test('resolveOrbitAnchor computes subregion mean centroid when no country is selected', () => {
  const fra = makeCountry({
    cca3: 'FRA',
    ccn3: '250',
    name: 'France',
    region: 'Europe',
    subregion: 'Western Europe',
    africaSubregion: null,
    isSovereignAfrica: false,
    latlng: [46, 2],
  });
  const deu = makeCountry({
    cca3: 'DEU',
    ccn3: '276',
    name: 'Germany',
    region: 'Europe',
    subregion: 'Western Europe',
    africaSubregion: null,
    isSovereignAfrica: false,
    latlng: [51, 10],
  });

  const anchor = resolveOrbitAnchor({
    selectedIso3: null,
    selectedCoords: null,
    countriesByIso3: { FRA: fra, DEU: deu },
    regionFocus: 'europe',
    subregion: 'Western Europe',
    centroidByCcn3: {
      '250': [2.2, 46.2],
      '276': [10.4, 51.2],
    },
  });

  assert.equal(anchor.scope, 'subregion');
  assert.equal(anchor.label, 'Western Europe');
  assert.ok(anchor.coordinates[0] > 5 && anchor.coordinates[0] < 7);
  assert.ok(anchor.coordinates[1] > 48 && anchor.coordinates[1] < 49.5);
});

test('resolveOrbitAnchor falls back to continent center and global center', () => {
  const europeAnchor = resolveOrbitAnchor({
    selectedIso3: null,
    selectedCoords: null,
    countriesByIso3: {},
    regionFocus: 'europe',
    subregion: 'All',
  });
  assert.equal(europeAnchor.scope, 'region');
  assert.equal(europeAnchor.label, 'Europe');

  const globalAnchor = resolveOrbitAnchor({
    selectedIso3: null,
    selectedCoords: null,
    countriesByIso3: {},
    regionFocus: 'global',
    subregion: 'All',
  });
  assert.equal(globalAnchor.scope, 'global');
  assert.equal(globalAnchor.label, 'Global');
});

test('computeSphericalMeanCoordinates handles antimeridian wrap cleanly', () => {
  const mean = computeSphericalMeanCoordinates([
    [175, -18],
    [-175, -16],
  ]);
  assert.ok(mean !== null);
  assert.ok(Math.abs(Math.abs(mean[0]) - 180) < 0.01);
  assert.equal(mean[1], -17);
});

test('computeOrbit3DFrame orbits smoothly around country anchor with zero gamma drift', () => {
  const f0 = computeOrbit3DFrame({
    anchor: [25, -29],
    elapsedSec: 0,
    scope: 'country',
    regionFocus: 'africa',
  });
  const f1 = computeOrbit3DFrame({
    anchor: [25, -29],
    elapsedSec: 4.5,
    scope: 'country',
    regionFocus: 'africa',
  });
  const f2 = computeOrbit3DFrame({
    anchor: [25, -29],
    elapsedSec: 9.0,
    scope: 'country',
    regionFocus: 'africa',
  });

  // Gamma must stay 0 for 1:1 Three.js / D3 border lock
  assert.equal(f0.rotation[2], 0);
  assert.equal(f1.rotation[2], 0);
  assert.equal(f2.rotation[2], 0);

  // Camera visibly moves in both longitude and latitude around the focal anchor
  assert.ok(Math.abs(f1.rotation[0] - f0.rotation[0]) > 5);
  assert.ok(Math.abs(f2.rotation[1] - f0.rotation[1]) > 5);

  // Anchor remains within orbital radius (never spins away to back of globe)
  for (const frame of [f0, f1, f2]) {
    assert.ok(Math.abs(-frame.rotation[0] - 25) <= 14);
    assert.ok(Math.abs(-frame.rotation[1] - -29) <= 10);
    assert.ok(frame.zoom >= 1.2 && frame.zoom <= 3.6);
  }
});

test('computeOrbit2DFrame produces bounded elliptical pan & breathing zoom around anchor', () => {
  const a = computeOrbit2DFrame({
    anchorScreen: [760, 440],
    viewportWidth: 1440,
    viewportHeight: 900,
    elapsedSec: 0,
    scope: 'country',
    regionFocus: 'africa',
  });
  const b = computeOrbit2DFrame({
    anchorScreen: [760, 440],
    viewportWidth: 1440,
    viewportHeight: 900,
    elapsedSec: 4.2,
    scope: 'country',
    regionFocus: 'africa',
  });

  assert.ok(Math.hypot(b.pan.x - a.pan.x, b.pan.y - a.pan.y) > 20);
  assert.ok(a.zoom > 1.5 && b.zoom > 1.5);
  assert.notEqual(Number(a.zoom.toFixed(4)), Number(b.zoom.toFixed(4)));
});

test('shortestAngleDeltaDeg and dampAngleDeg cross the ±180° meridian smoothly', () => {
  assert.equal(shortestAngleDeltaDeg(175, -175), 10);
  assert.equal(shortestAngleDeltaDeg(-175, 175), -10);
  const damped = dampAngleDeg(175, -175, 10, 0.05);
  assert.ok(damped > 175 && damped < 185);
});
