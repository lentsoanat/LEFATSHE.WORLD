import assert from 'node:assert/strict';
import test from 'node:test';
import type { AtlasBookmark } from '../types/atlas';
import {
  BOOKMARKS_STORAGE_KEY,
  MAX_SAVED_BOOKMARKS,
  buildDefaultBookmarkName,
  formatBookmarkTimestamp,
  loadBookmarksFromStorage,
  sanitizeBookmarkRecord,
  saveBookmarksToStorage,
  slugifyBookmarkFilename,
  summarizeBookmarkMeta,
} from './bookmarks';

function makeSampleBookmark(overrides: Partial<AtlasBookmark> = {}): AtlasBookmark {
  return {
    id: 'bm-1',
    name: 'Cape Storm Corridor',
    createdAt: '2026-12-05T10:00:00.000Z',
    screenshotDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    camera: {
      projectionMode: '3d',
      regionFocus: 'africa',
      subregion: 'Southern Africa',
      pan2dNorm: { x: 0.12, y: -0.05 },
      zoom2d: 2.2,
      rotation3d: [-24.5, 31.2, 0],
      zoom3d: 1.85,
      globeAutoSpin: false,
    },
    layers: {
      visualTheme: 'photoreal',
      photorealOverlayOpacity: 0.35,
      activeMetric: 'gdp',
      particleLayers: {
        shippingLanes: true,
        airRoutes: false,
        railCorridors: true,
        internetCables: false,
      },
      viewVisibility: {
        oceanContours: true,
        hazards: true,
        heatmap: true,
        countryBorders: true,
        graticule: false,
        smallNationPins: true,
        atmosphereClouds: true,
        layersPanel: true,
        rightControls: true,
        bottomDock: true,
        countryLiveFeed: true,
        tradeInspector: true,
        mapHints: false,
      },
    },
    selectedIso3: 'ZAF',
    ...overrides,
  };
}

test('sanitizeBookmarkRecord rejects malformed entries and clamps out-of-range camera values', () => {
  assert.equal(sanitizeBookmarkRecord(null), null);
  assert.equal(sanitizeBookmarkRecord({ id: '', name: 'Test' }), null);

  const sanitized = sanitizeBookmarkRecord({
    id: '  bm-clamp ',
    name: '  Custom View  ',
    screenshotDataUrl: 'javascript:alert(1)',
    selectedIso3: 'invalid-code',
    camera: {
      projectionMode: '3d',
      regionFocus: 'europe',
      pan2dNorm: { x: 99, y: -99 },
      zoom2d: 40,
      rotation3d: [120, -140, 0],
      zoom3d: 0.1,
      globeAutoSpin: 1,
    },
    layers: {
      visualTheme: 'photoreal',
      photorealOverlayOpacity: 3,
      activeMetric: 'unknown_metric',
      particleLayers: { shippingLanes: true },
    },
  });

  assert.ok(sanitized);
  assert.equal(sanitized.id, 'bm-clamp');
  assert.equal(sanitized.name, 'Custom View');
  assert.equal(sanitized.screenshotDataUrl, null);
  assert.equal(sanitized.selectedIso3, null);
  assert.deepEqual(sanitized.camera.pan2dNorm, { x: 5, y: -5 });
  assert.equal(sanitized.camera.zoom2d, 7);
  assert.equal(sanitized.camera.rotation3d[1], -85);
  assert.equal(sanitized.camera.zoom3d, 0.65);
  assert.equal(sanitized.layers.photorealOverlayOpacity, 0.65);
  assert.equal(sanitized.layers.activeMetric, 'gdp');
  assert.equal(sanitized.layers.particleLayers.shippingLanes, true);
  assert.equal(sanitized.layers.particleLayers.airRoutes, false);
});

test('saveBookmarksToStorage and loadBookmarksFromStorage round-trip and trim oldest thumbnails on quota errors', () => {
  const backing = new Map<string, string>();
  const normalStore = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
  };

  const b1 = makeSampleBookmark({ id: 'bm-new', name: 'Newest View' });
  const b2 = makeSampleBookmark({ id: 'bm-old', name: 'Oldest View' });

  const saveOk = saveBookmarksToStorage([b1, b2], normalStore);
  assert.deepEqual(saveOk, { ok: true, trimmedThumbnails: false });

  const loaded = loadBookmarksFromStorage(normalStore);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].id, 'bm-new');
  assert.equal(loaded[0].selectedIso3, 'ZAF');
  assert.equal(loaded[0].camera.zoom3d, 1.85);
  assert.equal(loaded[0].layers.viewVisibility.graticule, false);

  // Simulate localStorage QuotaExceededError unless oldest screenshot thumbnail is stripped
  const bigThumb = `data:image/jpeg;base64,${'A'.repeat(400)}`;
  const quotaBacking = new Map<string, string>();
  const quotaStore = {
    getItem: (k: string) => quotaBacking.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > 1600) {
        throw new Error('QuotaExceededError');
      }
      quotaBacking.set(k, v);
    },
  };

  const quotaSave = saveBookmarksToStorage(
    [
      makeSampleBookmark({ id: 'bm-1', screenshotDataUrl: bigThumb }),
      makeSampleBookmark({ id: 'bm-2', screenshotDataUrl: bigThumb }),
    ],
    quotaStore
  );
  assert.equal(quotaSave.ok, true);
  assert.equal(quotaSave.trimmedThumbnails, true);
  assert.ok(quotaBacking.has(BOOKMARKS_STORAGE_KEY));

  const recovered = loadBookmarksFromStorage(quotaStore);
  assert.equal(recovered.length, 2);
  assert.equal(recovered[1].screenshotDataUrl, null);
});

test('loadBookmarksFromStorage enforces MAX_SAVED_BOOKMARKS cap', () => {
  const many = Array.from({ length: MAX_SAVED_BOOKMARKS + 5 }, (_, i) =>
    makeSampleBookmark({ id: `bm-${i}`, name: `View ${i}` })
  );
  const store = {
    getItem: () => JSON.stringify(many),
  };
  const loaded = loadBookmarksFromStorage(store);
  assert.equal(loaded.length, MAX_SAVED_BOOKMARKS);
});

test('bookmark naming, metadata summary, timestamp, and filename helpers produce clean strings', () => {
  const countryName = buildDefaultBookmarkName({
    projectionMode: '3d',
    regionFocus: 'africa',
    subregion: 'All',
    activeMetric: 'gdp',
    selectedCountryName: 'Kenya',
  });
  assert.equal(countryName, 'Kenya · 3D Globe');

  const regionName = buildDefaultBookmarkName({
    projectionMode: '2d',
    regionFocus: 'africa',
    subregion: 'West Africa',
    activeMetric: 'population',
    selectedCountryName: null,
  });
  assert.equal(regionName, 'West Africa · 2D Atlas · Population');

  const meta = summarizeBookmarkMeta(makeSampleBookmark());
  assert.deepEqual(meta, ['3D Globe', 'Satellite', 'Nominal GDP', '2 flows', 'Hazards']);

  assert.equal(
    formatBookmarkTimestamp('2026-12-05T10:00:00.000Z', Date.parse('2026-12-05T10:00:20.000Z')),
    'Just now'
  );
  assert.equal(
    formatBookmarkTimestamp('2026-12-05T10:00:00.000Z', Date.parse('2026-12-05T10:15:00.000Z')),
    '15m ago'
  );
  assert.equal(slugifyBookmarkFilename('Cape Storm / 3D Globe!'), 'cape-storm-3d-globe.jpg');
  assert.equal(slugifyBookmarkFilename('   '), 'atlas-viewpoint.jpg');
});
