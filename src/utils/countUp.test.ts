import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampProgress,
  easeOutCubic,
  formatParsedMetricValue,
  interpolateMetricValue,
  parseFormattedMetricValue,
  resolveCountUpStartValue,
  shouldAnimateCountUp,
} from './countUp';

describe('countUp helpers', () => {
  it('clamps progress cleanly into [0, 1]', () => {
    assert.equal(clampProgress(-0.5), 0);
    assert.equal(clampProgress(0), 0);
    assert.equal(clampProgress(0.42), 0.42);
    assert.equal(clampProgress(1), 1);
    assert.equal(clampProgress(2.5), 1);
    assert.equal(clampProgress(Number.NaN), 0);
  });

  it('easeOutCubic is monotonic, starts at 0, ends at 1, and decelerates', () => {
    assert.equal(easeOutCubic(0), 0);
    assert.equal(easeOutCubic(1), 1);
    const q1 = easeOutCubic(0.25);
    const mid = easeOutCubic(0.5);
    const q3 = easeOutCubic(0.75);
    assert.ok(q1 > 0.25 && q1 < mid, `expected 0.25 < ${q1} < ${mid}`);
    assert.ok(mid > 0.5 && mid < q3, `expected 0.5 < ${mid} < ${q3}`);
    assert.ok(q3 > 0.75 && q3 < 1, `expected 0.75 < ${q3} < 1`);
  });

  it('interpolates accurately and snaps to exact endpoints', () => {
    const target = 3_100_000_000_000;
    assert.equal(interpolateMetricValue(0, target, 0), 0);
    assert.equal(interpolateMetricValue(0, target, -0.1), 0);
    assert.equal(interpolateMetricValue(0, target, 1), target);
    assert.equal(interpolateMetricValue(0, target, 1.4), target);

    const halfway = interpolateMetricValue(0, target, 0.5);
    assert.equal(halfway, target * 0.875);
  });

  it('resets start value to 0 when switching regions/metrics and preserves previous value within same scope', () => {
    assert.equal(resolveCountUpStartValue(117_000_000_000_000, 3_100_000_000_000, true), 0);
    assert.equal(resolveCountUpStartValue(3_100_000_000_000, 28_000_000_000_000, true), 0);
    assert.equal(resolveCountUpStartValue(3_100_000_000_000, 3_250_000_000_000, false), 3_100_000_000_000);
    assert.equal(resolveCountUpStartValue(null, 3_100_000_000_000, false), 0);
  });

  it('respects reduced motion and skips no-op animations', () => {
    assert.equal(shouldAnimateCountUp(0, 100, true), false);
    assert.equal(shouldAnimateCountUp(100, 100, false), false);
    assert.equal(shouldAnimateCountUp(0, 100, false), true);
    assert.equal(shouldAnimateCountUp(0, -4.5, false), true);
    assert.equal(shouldAnimateCountUp(0, Number.NaN, false), false);
  });

  it('parses and formats statistical metric strings faithfully across units', () => {
    const samples = [
      '$27.36T',
      '+4.3%',
      '-1.8%',
      '$81,695',
      '78.6 yrs',
      '62.4 / 100',
      '1.66 births/woman',
      '9,833,520 km²',
      '-$4.2B',
      '+$1.42T',
      '334.9M',
    ];

    for (const sample of samples) {
      const parsed = parseFormattedMetricValue(sample);
      assert.ok(parsed !== null, `expected "${sample}" to parse`);
      assert.equal(formatParsedMetricValue(parsed, parsed.value), sample);
    }

    const growth = parseFormattedMetricValue('+4.3%')!;
    assert.equal(formatParsedMetricValue(growth, 0), '0.0%');
    assert.equal(formatParsedMetricValue(growth, 2.15), '+2.2%');

    const negative = parseFormattedMetricValue('-1.8%')!;
    assert.equal(formatParsedMetricValue(negative, -0.0001), '0.0%');
    assert.equal(formatParsedMetricValue(negative, -0.9), '-0.9%');
  });

  it('skips non-statistical strings, calendar years, and multi-number ranges', () => {
    assert.equal(parseFormattedMetricValue('Data not available'), null);
    assert.equal(parseFormattedMetricValue('N/A'), null);
    assert.equal(parseFormattedMetricValue('—'), null);
    assert.equal(parseFormattedMetricValue('2024'), null);
    assert.equal(parseFormattedMetricValue('1998'), null);
    assert.equal(parseFormattedMetricValue('15–24'), null);
    assert.equal(parseFormattedMetricValue('$1.25B (2024)'), null);
    assert.equal(parseFormattedMetricValue('#4'), null);
  });
});

