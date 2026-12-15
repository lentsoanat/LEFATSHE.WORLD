import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTurmoilKind,
  deriveOceanTurmoilFromDisruptions,
  extractOceanTurmoilFromRssItems,
  mergeOceanTurmoilEvents,
  normalizeNewsTurmoilEvents,
} from './oceanTurmoil';
import { buildCoastalDistanceField } from './coastalDistanceField';
import type { WeatherDisruptionEvent } from '../types/atlas';

describe('oceanTurmoil 24-48h classification and merging', () => {
  it('classifies tsunami, cyclone, storm surge, marine gale, and offshore seismic alerts', () => {
    assert.equal(classifyTurmoilKind('Tsunami Warning issued off Honshu coast'), 'tsunami');
    assert.equal(classifyTurmoilKind('Tropical Cyclone Freddy approaching Mozambique'), 'cyclone');
    assert.equal(classifyTurmoilKind('Coastal storm surge warning along Bay of Bengal'), 'storm_surge');
    assert.equal(classifyTurmoilKind('Severe gale and high swell in North Atlantic'), 'marine_gale');
    assert.equal(classifyTurmoilKind('M6.8 Submarine Earthquake offshore Tonga'), 'seismic_sea');
  });

  it('derives ocean turmoil only within the 48h window and sets Coriolis hemisphere correctly', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    const recentIso = new Date(now - 6 * 3600 * 1000).toISOString();
    const staleIso = new Date(now - 72 * 3600 * 1000).toISOString();

    const disruptions: WeatherDisruptionEvent[] = [
      {
        id: 'gdacs-tc-south',
        title: 'Tropical Cyclone Dikeledi',
        category: 'storm',
        categoryLabel: 'Severe Storm / Cyclone',
        severity: 'red',
        coordinates: [48.2, -16.4],
        magnitudeLabel: 'Category 3',
        countryHint: 'Madagascar',
        summary: 'Intense tropical cyclone over Indian Ocean.',
        sourceName: 'GDACS (UN/EC)',
        sourceUrl: 'https://www.gdacs.org',
        updatedAt: recentIso,
      },
      {
        id: 'usgs-stale-quake',
        title: 'M6.5 Earthquake offshore Chile',
        category: 'earthquake',
        categoryLabel: 'Earthquake',
        severity: 'orange',
        coordinates: [-73.5, -35.2],
        magnitudeLabel: 'M6.5',
        countryHint: 'Chile',
        summary: 'Older offshore tremor.',
        sourceName: 'USGS',
        sourceUrl: 'https://earthquake.usgs.gov',
        updatedAt: staleIso,
      },
      {
        id: 'eonet-inland-fire',
        title: 'Inland Wildfire',
        category: 'wildfire',
        categoryLabel: 'Wildfire',
        severity: 'advisory',
        coordinates: [24.0, -25.0],
        magnitudeLabel: null,
        countryHint: 'Botswana',
        summary: 'Dry bushfire far inland.',
        sourceName: 'NASA EONET',
        sourceUrl: 'https://eonet.gsfc.nasa.gov',
        updatedAt: recentIso,
      },
    ];

    const derived = deriveOceanTurmoilFromDisruptions(disruptions, 48, now);
    assert.equal(derived.length, 1);
    assert.equal(derived[0].kind, 'cyclone');
    assert.equal(derived[0].updatedAt, recentIso);
    assert.equal(derived[0].hemisphere, -1); // Southern Hemisphere CW spin
    assert.ok(derived[0].hoursAgo <= 48);
  });

  it('normalizes news-grounded events and deduplicates overlapping telemetry within 420km', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    const recentIso = new Date(now - 4 * 3600 * 1000).toISOString();

    const newsEvents = normalizeNewsTurmoilEvents(
      [
        {
          title: 'Typhoon Koinu in Philippine Sea',
          kind: 'cyclone',
          lat: 18.2,
          lon: 126.5,
          radiusDeg: 14,
          intensity: 0.92,
          headline: 'Typhoon Koinu churns rough seas east of Luzon',
          summary: 'Sustained cyclonic swells impacting Philippine Sea shipping lanes.',
          region: 'Philippine Sea',
          occurredAt: recentIso,
          sourceName: 'Reuters',
          sourceUrl: 'https://www.reuters.com/world/typhoon-koinu',
        },
        {
          title: 'Old Tsunami Event',
          kind: 'tsunami',
          lat: 35.0,
          lon: 142.0,
          hoursAgo: 96,
          occurredAt: new Date(now - 96 * 3600 * 1000).toISOString(),
        },
      ],
      now
    );

    assert.equal(newsEvents.length, 1);
    assert.equal(newsEvents[0].isNewsInformed, true);
    assert.equal(newsEvents[0].hemisphere, 1);

    const telemetryEvents = deriveOceanTurmoilFromDisruptions(
      [
        {
          id: 'gdacs-tc-near',
          title: 'Tropical Cyclone Koinu',
          category: 'storm',
          categoryLabel: 'Severe Storm / Cyclone',
          severity: 'red',
          coordinates: [127.0, 18.5], // ~60km from news event -> should deduplicate
          magnitudeLabel: 'Cat 3',
          countryHint: 'Philippines',
          summary: 'GDACS alert.',
          sourceName: 'GDACS (UN/EC)',
          sourceUrl: 'https://www.gdacs.org',
          updatedAt: recentIso,
        },
      ],
      48,
      now
    );

    const merged = mergeOceanTurmoilEvents(newsEvents, telemetryEvents, 12);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].isNewsInformed, true);
    assert.equal(merged[0].sourceName, 'Reuters');
  });

  it('extracts verified 24-48h maritime RSS headlines while filtering sports and stale noise', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    const recentPub = new Date(now - 5 * 3600 * 1000).toUTCString();
    const stalePub = new Date(now - 90 * 3600 * 1000).toUTCString();

    const extracted = extractOceanTurmoilFromRssItems(
      [
        {
          title: 'Tsunami advisory issued for Honshu coast after M6.9 quake',
          link: 'https://www.reuters.com/world/japan-tsunami',
          pubDate: recentPub,
          sourceName: 'Reuters',
        },
        {
          title: 'Carolina Hurricanes beat Florida in NHL thriller',
          link: 'https://www.espn.com/nhl/game',
          pubDate: recentPub,
          sourceName: 'ESPN',
        },
        {
          title: 'Cyclone warning hits Madagascar coast',
          link: 'https://www.bbc.com/news/world-africa',
          pubDate: stalePub,
          sourceName: 'BBC News',
        },
      ],
      now,
      48
    );

    assert.equal(extracted.length, 1);
    assert.equal(extracted[0].kind, 'tsunami');
    assert.equal(extracted[0].region, 'Japan / NW Pacific');
    assert.equal(extracted[0].isNewsInformed, true);
  });
});

describe('buildCoastalDistanceField shoreline SDF', () => {
  it('sets land to 0, grows monotonically offshore, and wraps seamlessly across ±180° longitude', () => {
    const width = 32;
    const height = 16;
    const landMask = new Uint8Array(width * height);

    // Place a small island touching x=0 at the equator row y=8
    const eqRow = 8;
    landMask[eqRow * width + 0] = 1;

    const result = buildCoastalDistanceField(landMask, width, height);
    const landIdx = eqRow * width + 0;
    const right1Idx = eqRow * width + 1;
    const right4Idx = eqRow * width + 4;
    const wrappedLeft1Idx = eqRow * width + (width - 1);

    // Land pixel has zero distance and zero ocean mask
    assert.equal(result.distances[landIdx], 0);
    assert.equal(result.rgba[landIdx * 4], 0);
    assert.equal(result.rgba[landIdx * 4 + 1], 0);

    // Ocean pixel grows monotonically away from shoreline
    assert.ok(result.distances[right1Idx] > 0);
    assert.ok(result.distances[right4Idx] > result.distances[right1Idx]);
    assert.equal(result.rgba[right1Idx * 4 + 1], 255);

    // Near-shore shoaling envelope (B channel) is higher right next to beach than further offshore
    assert.ok(result.rgba[right1Idx * 4 + 2] > result.rgba[right4Idx * 4 + 2]);

    // Horizontal wrap-around across the ±180° antimeridian matches symmetric distance
    assert.ok(
      Math.abs(result.distances[wrappedLeft1Idx] - result.distances[right1Idx]) < 0.05,
      `Expected antimeridian wrap distance ${result.distances[wrappedLeft1Idx]} to match ${result.distances[right1Idx]}`
    );
  });

  it('produces true circular Euclidean distances (no octagonal Chamfer corners) and smooth Half-Float SDF precision', () => {
    const width = 128;
    const height = 64;
    const landMask = new Uint8Array(width * height);
    const cx = 64;
    const cy = 32;
    // Place a small 3x3 island at the equator
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        landMask[(cy + dy) * width + (cx + dx)] = 1;
      }
    }

    const result = buildCoastalDistanceField(landMask, width, height);
    assert.equal(result.rgbaHalfFloat.length, width * height * 4);

    // At the equator, cardinal distance (dx=10, dy=0) and diagonal distance (dx=7, dy=7 -> hypot=9.9)
    // should be very close (circular contours rather than octagonal Chamfer polygons).
    const cardinalDist = result.distances[cy * width + (cx + 10)];
    const diagonalDist = result.distances[(cy + 7) * width + (cx + 7)];
    assert.ok(cardinalDist > 0 && diagonalDist > 0);
    assert.ok(
      Math.abs(cardinalDist - diagonalDist) < 0.85,
      `Expected smooth circular isotropy between cardinal (${cardinalDist.toFixed(2)}) and diagonal (${diagonalDist.toFixed(2)})`
    );

    // Land pixel stays strictly 0 in both float and Half-Float channels
    const centerIdx = cy * width + cx;
    assert.equal(result.distances[centerIdx], 0);
    assert.equal(result.rgbaHalfFloat[centerIdx * 4], 0);
  });
});

