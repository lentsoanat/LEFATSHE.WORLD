import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHeatmapPulseAlpha,
  createHeatmapPulseState,
  DEFAULT_HEATMAP_PULSE_CONFIG,
  getHeatmapPulseColors,
  stepHeatmapPulses,
} from './globeHeatmapPulse.ts';

function makeDeterministicRng(seed = 12345): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('computeHeatmapPulseAlpha ramps in smoothly, peaks, and fades to zero at duration end', () => {
  const pulse = {
    countryIndex: 7,
    startedAtMs: 1000,
    durationMs: 800,
    intensity: 1,
    variant: 'orange' as const,
  };

  assert.equal(computeHeatmapPulseAlpha(pulse, 1000), 0);
  const early = computeHeatmapPulseAlpha(pulse, 1080);
  const peak = computeHeatmapPulseAlpha(pulse, 1260);
  const late = computeHeatmapPulseAlpha(pulse, 1650);
  const done = computeHeatmapPulseAlpha(pulse, 1800);

  assert.ok(early > 0.3 && early < 1, `expected smooth ramp-in, got ${early}`);
  assert.equal(peak, 1);
  assert.ok(late > 0 && late < 0.5, `expected smooth fade-out, got ${late}`);
  assert.equal(done, 0);
});

test('stepHeatmapPulses spawns random non-overlapping country flashes within 0.48s-0.98s and expires them cleanly', () => {
  const rng = makeDeterministicRng(99);
  const eligible = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  let state = createHeatmapPulseState(0);

  const seenCountries = new Set<number>();
  let maxActiveObserved = 0;

  for (let t = 0; t <= 6000; t += 100) {
    const res = stepHeatmapPulses(state, t, eligible, rng, DEFAULT_HEATMAP_PULSE_CONFIG);
    state = res.state;
    maxActiveObserved = Math.max(maxActiveObserved, state.pulses.length);

    // No duplicate country flashing at the same instant
    const activeIds = new Set(state.pulses.map((p) => p.countryIndex));
    assert.equal(activeIds.size, state.pulses.length);

    for (const p of state.pulses) {
      seenCountries.add(p.countryIndex);
      assert.ok(
        p.durationMs >= DEFAULT_HEATMAP_PULSE_CONFIG.minDurationMs &&
          p.durationMs <= DEFAULT_HEATMAP_PULSE_CONFIG.maxDurationMs,
        `duration ${p.durationMs} out of expected 480-980ms window`
      );
    }
  }

  assert.ok(maxActiveObserved >= 1 && maxActiveObserved <= DEFAULT_HEATMAP_PULSE_CONFIG.maxConcurrent);
  assert.ok(seenCountries.size >= 5, `expected random variety across countries, saw ${seenCountries.size}`);
});

test('getHeatmapPulseColors returns warm orange fill and glowing border rgba values', () => {
  const darkColors = getHeatmapPulseColors('orange', 0.85, false);
  const lightColors = getHeatmapPulseColors('amber', 0.85, true);

  assert.match(darkColors.fill, /^rgba\(249, 115, 22,/);
  assert.match(darkColors.outerBorder, /^rgba\(249, 115, 22,/);
  assert.match(lightColors.fill, /^rgba\(245, 158, 11,/);
  assert.match(lightColors.innerBorder, /^rgba\(253, 224, 71,/);

  const satColors = getHeatmapPulseColors('orange', 0.85, false, true);
  assert.match(satColors.fill, /^rgba\(249, 115, 22,/);
  assert.match(satColors.outerBorder, /^rgba\(249, 115, 22,/);
  assert.match(satColors.innerBorder, /^rgba\(255, 237, 213,/);
  const parseAlpha = (rgba: string) => Number(rgba.split(',')[3]?.replace(')', '').trim());
  assert.ok(
    parseAlpha(satColors.fill) < parseAlpha(darkColors.fill),
    'satellite mode should keep interior fill lighter to preserve terrain clarity'
  );
  assert.ok(
    parseAlpha(satColors.outerBorder) > parseAlpha(darkColors.outerBorder),
    'satellite mode should boost border visibility so blinking borders pop crisply'
  );
});
