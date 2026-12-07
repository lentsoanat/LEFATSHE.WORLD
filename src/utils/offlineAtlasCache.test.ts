import assert from 'node:assert/strict';
import test from 'node:test';
import {
  summarizeOfflineReadiness,
  type OfflineAtlasCacheStatus,
} from './offlineAtlasCache';

const baseStatus: OfflineAtlasCacheStatus = {
  supported: true,
  swActive: true,
  geometryCached: true,
  metadataCached: true,
  overviewCached: true,
  countryEntriesCount: 0,
  isReady: true,
};

test('summarizeOfflineReadiness reports ready state when online with cached geometry and metadata', () => {
  const summary = summarizeOfflineReadiness(
    { ...baseStatus, countryEntriesCount: 3 },
    true
  );
  assert.equal(summary.tone, 'ready');
  assert.equal(summary.label, 'Offline Atlas Ready');
  assert.match(summary.detail, /3 cached country dossiers/);
});

test('summarizeOfflineReadiness reports warming state when online before cache finishes', () => {
  const summary = summarizeOfflineReadiness(
    { ...baseStatus, geometryCached: false, isReady: false },
    true
  );
  assert.equal(summary.tone, 'warming');
  assert.equal(summary.label, 'Caching Atlas Assets');
});

test('summarizeOfflineReadiness distinguishes offline-ready vs offline-incomplete', () => {
  const readyOffline = summarizeOfflineReadiness(baseStatus, false);
  assert.equal(readyOffline.tone, 'offline');
  assert.equal(readyOffline.label, 'Offline Mode · Map Ready');

  const incompleteOffline = summarizeOfflineReadiness(
    { ...baseStatus, metadataCached: false, isReady: false },
    false
  );
  assert.equal(incompleteOffline.tone, 'offline');
  assert.equal(incompleteOffline.label, 'Offline Mode');
});

test('summarizeOfflineReadiness handles browsers without service worker / Cache API support', () => {
  const unsupported = summarizeOfflineReadiness(
    { ...baseStatus, supported: false, swActive: false, isReady: false },
    true
  );
  assert.equal(unsupported.tone, 'unsupported');
});
