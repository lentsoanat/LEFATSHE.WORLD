import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countDisruptionsByCategory,
  deduplicateDisruptions,
  deriveOpenMeteoAlert,
  findNearbyDisruptions,
  haversineKm,
  normalizeEonetEvents,
  normalizeGdacsEvents,
  normalizeUsgsEvents,
} from './weatherDisruptions';

test('normalizeEonetEvents parses cyclone storm tracks and filters unsafe URLs', () => {
  const events = normalizeEonetEvents({
    events: [
      {
        id: 'EONET_999',
        title: 'Tropical Cyclone <b>Xavier</b>',
        categories: [{ id: 'severeStorms', title: 'Severe Storms' }],
        sources: [{ id: 'JTWC', url: 'javascript:alert(1)' }],
        link: 'https://eonet.gsfc.nasa.gov/api/v3/events/EONET_999',
        geometry: [
          { type: 'Point', coordinates: [175.0, -10.0], magnitudeValue: 45, magnitudeUnit: 'kts', date: '2026-12-04T12:00:00Z' },
          { type: 'Point', coordinates: [176.2, -11.4], magnitudeValue: 70, magnitudeUnit: 'kts', date: '2026-12-05T00:00:00Z' },
        ],
      },
    ],
  });

  assert.equal(events.length, 1);
  assert.equal(events[0].title, 'Tropical Cyclone Xavier');
  assert.equal(events[0].category, 'storm');
  assert.equal(events[0].severity, 'red');
  assert.equal(events[0].magnitudeLabel, '70 kts');
  assert.equal(events[0].track?.length, 2);
  assert.equal(events[0].sourceUrl, 'https://eonet.gsfc.nasa.gov/api/v3/events/EONET_999');
});

test('normalizeGdacsEvents and normalizeUsgsEvents classify alerts and deduplicate nearby hazards', () => {
  const gdacs = normalizeGdacsEvents({
    features: [
      {
        geometry: { type: 'Point', coordinates: [35.2, -19.8] },
        properties: {
          eventtype: 'FL',
          eventid: 101,
          name: 'Mozambique Coastal Floods',
          alertlevel: 'Orange',
          country: 'Mozambique',
          htmldescription: '<p>Orange flood alert near Beira</p>',
          url: { report: 'https://www.gdacs.org/report.aspx?eventid=101' },
        },
      },
    ],
  });
  const usgs = normalizeUsgsEvents({
    features: [
      {
        id: 'us1',
        geometry: { coordinates: [142.3, 38.2, 15] },
        properties: { mag: 6.1, place: '80 km E of Sendai, Japan', time: Date.now() - 3600_000, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us1' },
      },
      {
        id: 'us2',
        geometry: { coordinates: [142.4, 38.3, 15] },
        properties: { mag: 4.5, place: 'Small tremor', time: Date.now() },
      },
    ],
  });

  assert.equal(gdacs.length, 1);
  assert.equal(gdacs[0].category, 'flood');
  assert.equal(gdacs[0].severity, 'orange');
  assert.equal(usgs.length, 1); // Filtered below 5.2
  assert.equal(usgs[0].severity, 'orange');

  // Duplicate storm at almost identical coordinates should collapse into highest severity
  const merged = deduplicateDisruptions([
    { ...gdacs[0], id: 'g1', severity: 'advisory' },
    { ...gdacs[0], id: 'g2', severity: 'red' },
    ...usgs,
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].severity, 'red');

  const counts = countDisruptionsByCategory(merged);
  assert.equal(counts.flood, 1);
  assert.equal(counts.earthquake, 1);
});

test('findNearbyDisruptions matches by proximity and country name', () => {
  const events = normalizeGdacsEvents({
    features: [
      {
        geometry: { type: 'Point', coordinates: [34.8, -19.8] },
        properties: {
          eventtype: 'TC',
          eventid: 500,
          name: 'Cyclone Near Mozambique Channel',
          alertlevel: 'Red',
          country: 'Mozambique',
          url: { report: 'https://www.gdacs.org/report.aspx?eventid=500' },
        },
      },
    ],
  });

  // South Africa lat/lon approx [-29, 24] (~1400km from Beira) vs Mozambique [-18.25, 35] (~170km)
  const nearMoz = findNearbyDisruptions(events, 'Mozambique', [-18.25, 35], 1200, 3);
  assert.equal(nearMoz.length, 1);
  assert.ok(nearMoz[0].distanceKm !== null && nearMoz[0].distanceKm < 300);
  assert.ok(haversineKm([0, 0], [0, 1]) > 105 && haversineKm([0, 0], [0, 1]) < 115);
});

test('deriveOpenMeteoAlert flags severe wind gusts, heavy precipitation, and extreme heat', () => {
  const calm = deriveOpenMeteoAlert({
    temperatureC: 24,
    humidityPct: 52,
    windKmh: 12,
    windGustsKmh: 20,
    precipitationMm: 0,
    weatherCode: 1,
    observedAt: '2026-12-05T12:00',
  });
  assert.equal(calm.level, 'normal');

  const severe = deriveOpenMeteoAlert({
    temperatureC: 31,
    humidityPct: 84,
    windKmh: 48,
    windGustsKmh: 76,
    precipitationMm: 18,
    weatherCode: 95,
    observedAt: '2026-12-05T12:00',
  });
  assert.equal(severe.level, 'warning');
  assert.ok(severe.details.length >= 2);
});
