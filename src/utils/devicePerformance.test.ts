import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeThermalPerformanceProfile,
  prefersLiteMap,
  scaleSegments,
} from './devicePerformance.ts';

test('desktop high-spec hardware selects high tier with 60fps and full fidelity', () => {
  const profile = computeThermalPerformanceProfile({
    viewportWidth: 1440,
    isCoarsePointer: false,
    devicePixelRatio: 2,
    hardwareConcurrency: 8,
    deviceMemoryGb: 16,
  });

  assert.equal(profile.tier, 'high');
  assert.equal(profile.powerPreference, 'high-performance');
  assert.equal(profile.maxDpr, 2);
  assert.equal(profile.effectiveDpr, 2);
  assert.equal(profile.minFrameIntervalMs, 0);
  assert.equal(profile.textureScale, 1);
  assert.equal(profile.enableComplexShaders, true);
  assert.equal(profile.enableHoverRaycast, true);
});

test('modern touch mobile phone selects balanced thermal budget with low-power GPU and capped DPR', () => {
  const profile = computeThermalPerformanceProfile({
    viewportWidth: 390,
    isCoarsePointer: true,
    devicePixelRatio: 3,
    hardwareConcurrency: 6,
    deviceMemoryGb: 6,
  });

  assert.equal(profile.tier, 'balanced');
  assert.equal(profile.isMobileOrCompact, true);
  assert.equal(profile.isTouchPrimary, true);
  assert.equal(profile.powerPreference, 'low-power');
  assert.equal(profile.maxDpr, 1.25);
  assert.equal(profile.effectiveDpr, 1.25);
  assert.ok(profile.minFrameIntervalMs >= 28);
  assert.equal(profile.textureScale, 0.5);
  assert.equal(profile.antialias, false);
  assert.equal(profile.enableComplexShaders, false);
  assert.equal(profile.enableHoverRaycast, false);
});

test('low-spec mobile phone or software GL drops to eco tier', () => {
  const lowSpecPhone = computeThermalPerformanceProfile({
    viewportWidth: 375,
    isCoarsePointer: true,
    devicePixelRatio: 2,
    hardwareConcurrency: 4,
    deviceMemoryGb: 3,
  });

  assert.equal(lowSpecPhone.tier, 'eco');
  assert.equal(lowSpecPhone.maxDpr, 1);
  assert.equal(lowSpecPhone.powerPreference, 'low-power');
  assert.equal(lowSpecPhone.antialias, false);
  assert.ok(lowSpecPhone.heatmapUploadIntervalMs >= 150);

  const softwareGl = computeThermalPerformanceProfile({
    viewportWidth: 1440,
    isCoarsePointer: false,
    devicePixelRatio: 2,
    hardwareConcurrency: 12,
    isSoftwareGl: true,
  });
  assert.equal(softwareGl.tier, 'eco');
  assert.equal(softwareGl.maxDpr, 1);
});

test('weak phones and reduced motion prefer the flat map', () => {
  assert.equal(
    prefersLiteMap({
      viewportWidth: 390,
      isCoarsePointer: true,
      devicePixelRatio: 3,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
    }),
    true
  );
  assert.equal(
    prefersLiteMap({
      viewportWidth: 1440,
      isCoarsePointer: false,
      devicePixelRatio: 2,
      hardwareConcurrency: 4,
      deviceMemoryGb: 16,
    }),
    true
  );
  assert.equal(
    prefersLiteMap({
      viewportWidth: 1440,
      isCoarsePointer: false,
      devicePixelRatio: 2,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
      prefersReducedMotion: true,
    }),
    true
  );
  assert.equal(
    prefersLiteMap({
      viewportWidth: 1440,
      isCoarsePointer: false,
      devicePixelRatio: 2,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
    }),
    false
  );
});

test('scaleSegments respects minimum floor', () => {
  assert.equal(scaleSegments(64, 0.5, 16), 32);
  assert.equal(scaleSegments(12, 0.4, 8), 8);
});
