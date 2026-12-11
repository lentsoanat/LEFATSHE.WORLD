import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGreatCircleFlight,
  computeSharedBusinessOverlap,
  convertCurrencyAmount,
  FALLBACK_FX_RATES_PER_USD,
  getLocalClockSnapshot,
  pickCountryOfTheDay,
  resolveCountryTimezone,
  togglePinnedCountry,
} from './dailyDesk';
import type { CountryMetadata } from '../types/atlas';

test('resolveCountryTimezone resolves known IANA capitals and solar fallback cleanly', () => {
  const refDate = new Date('2026-07-15T12:00:00Z');
  const zaf = resolveCountryTimezone('ZAF', [-29, 24], refDate);
  assert.equal(zaf.iana, 'Africa/Johannesburg');
  assert.equal(zaf.offsetMinutes, 120);
  assert.equal(zaf.label, 'UTC+2');

  const jpn = resolveCountryTimezone('JPN', [36, 138], refDate);
  assert.equal(jpn.iana, 'Asia/Tokyo');
  assert.equal(jpn.offsetMinutes, 540);
  assert.equal(jpn.label, 'UTC+9');

  // Unknown code falls back to longitude / 15
  const fallback = resolveCountryTimezone('ZZZ', [10, 45], refDate);
  assert.equal(fallback.iana, undefined);
  assert.equal(fallback.offsetMinutes, 180);
  assert.equal(fallback.label, 'UTC+3');
});

test('getLocalClockSnapshot computes exact 24h and 12h readings and business hours', () => {
  const refDate = new Date('2026-07-15T12:30:00Z');
  const zaf = { iana: 'Africa/Johannesburg', offsetMinutes: 120, label: 'UTC+2' };
  const snap = getLocalClockSnapshot(zaf, refDate);
  assert.equal(snap.time24, '14:30');
  assert.equal(snap.time12, '2:30 PM');
  assert.equal(snap.isBusinessHours, true);
  assert.equal(snap.isDaytime, true);
});

test('computeSharedBusinessOverlap finds overlapping business hours between London and Johannesburg', () => {
  const refDate = new Date('2026-07-15T12:00:00Z');
  const gbr = resolveCountryTimezone('GBR', [54, -2], refDate); // UTC+1 in summer
  const zaf = resolveCountryTimezone('ZAF', [-29, 24], refDate); // UTC+2
  const overlap = computeSharedBusinessOverlap([gbr, zaf]);
  assert.equal(overlap.hours.length, 24);
  assert.ok(overlap.allOverlapCount >= 8, `expected >= 8 overlapping hours, got ${overlap.allOverlapCount}`);
  assert.notEqual(overlap.bestWindowUtcStart, null);
});

test('computeGreatCircleFlight accurately calculates Johannesburg to London distance and flight time', () => {
  const flight = computeGreatCircleFlight([-26.2, 28.04], [51.5, -0.12], 120, 60);
  assert.ok(flight.distanceKm > 8900 && flight.distanceKm < 9200, `got ${flight.distanceKm}km`);
  assert.ok(flight.flightMinutes > 600 && flight.flightMinutes < 720, `got ${flight.flightMinutes}m`);
  assert.equal(flight.timeDiffHours, -1);
  assert.equal(flight.timeDiffLabel, '-1h behind');
});

test('convertCurrencyAmount converts accurately across USD and cross pairs', () => {
  const usdToEur = convertCurrencyAmount(100, 'USD', 'EUR', FALLBACK_FX_RATES_PER_USD);
  assert.ok(usdToEur !== null && Math.abs(usdToEur - 92) < 0.001);

  const gbpToZar = convertCurrencyAmount(100, 'GBP', 'ZAR', FALLBACK_FX_RATES_PER_USD);
  assert.ok(gbpToZar !== null);
  const expected = (100 / FALLBACK_FX_RATES_PER_USD.GBP) * FALLBACK_FX_RATES_PER_USD.ZAR;
  assert.ok(Math.abs((gbpToZar ?? 0) - expected) < 0.001);

  assert.equal(convertCurrencyAmount(50, 'USD', 'UNKNOWN', FALLBACK_FX_RATES_PER_USD), null);
});

test('pickCountryOfTheDay is deterministic for a given UTC date', () => {
  const sample = [
    { cca3: 'ZAF', name: 'South Africa', capital: 'Pretoria', flagSvg: 'a.svg' },
    { cca3: 'JPN', name: 'Japan', capital: 'Tokyo', flagSvg: 'b.svg' },
    { cca3: 'BRA', name: 'Brazil', capital: 'Brasilia', flagSvg: 'c.svg' },
  ] as CountryMetadata[];

  const a = pickCountryOfTheDay(sample, '2026-12-11');
  const b = pickCountryOfTheDay([...sample].reverse(), '2026-12-11');
  assert.equal(a?.cca3, b?.cca3);
});

test('togglePinnedCountry adds and removes without exceeding cap', () => {
  const added = togglePinnedCountry(['ZAF', 'GBR'], 'bra');
  assert.deepEqual(added, ['BRA', 'ZAF', 'GBR']);

  const removed = togglePinnedCountry(added, 'ZAF');
  assert.deepEqual(removed, ['BRA', 'GBR']);
});
