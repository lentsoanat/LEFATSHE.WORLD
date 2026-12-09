import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkforceProfile,
  composeBriefing,
  parseGoogleNewsRss,
  sectorEmploymentShare,
} from './publicIntel.ts';

test('parses a Google News RSS item without dropping the publisher', () => {
  const xml = `<?xml version="1.0"?><rss><channel><item>
    <title>Kenya opens a new rail spur - Nation</title>
    <link>https://example.com/rail</link>
    <pubDate>Sat, 06 Dec 2026 08:00:00 GMT</pubDate>
    <source url="https://nation.africa">Nation</source>
  </item></channel></rss>`;
  const items = parseGoogleNewsRss(xml, 4);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Kenya opens a new rail spur');
  assert.equal(items[0].sourceName, 'Nation');
  assert.equal(items[0].link, 'https://example.com/rail');
});

test('briefing composition cites only supplied figures', () => {
  const composed = composeBriefing({
    iso3: 'KEN',
    countryName: 'Kenya',
    subregion: 'East Africa',
    capital: 'Nairobi',
    headlines: [
      {
        title: 'Port traffic rises',
        link: 'https://example.com/port',
        publishedAt: 'Sat, 06 Dec 2026 08:00:00 GMT',
        sourceName: 'Example',
      },
    ],
    wiki: null,
    population: { year: 2024, value: 56_000_000 },
    gdp: { year: 2024, value: 100_000_000_000 },
    growth: null,
    inflation: null,
    imfGrowth: null,
    fx: null,
    updatedAt: '2026-12-06T00:00:00.000Z',
  });
  assert.match(composed.content, /56\.00 million/);
  assert.match(composed.content, /2024/);
  assert.match(composed.content, /IMF DataMapper did not return/);
  assert.match(composed.content, /https:\/\/example.com\/port/);
  assert.equal(composed.sources.some((s) => s.uri.includes('example.com')), true);
});

test('sector employment share stays at the published ILO group', () => {
  assert.deepEqual(
    sectorEmploymentShare('agriculture', { agrEmplPct: 40, indEmplPct: 20, srvEmplPct: 40 }),
    { pct: 40, basis: 'World Bank / ILO employment in agriculture (SL.AGR.EMPL.ZS), not a finer crop or firm split' }
  );
  const profile = buildWorkforceProfile({
    iso3: 'KEN',
    countryName: 'Kenya',
    sectorId: 'tech',
    sectorLabel: 'Technology',
    laborContext: { totalLaborForce: 1_000_000, srvEmplPct: 50, femalePopPct: 51 },
    generatedAt: '2026-12-06T00:00:00.000Z',
  });
  assert.equal(profile.workforceScale.totalWorkers, 500_000);
  assert.equal(profile.workforceScale.yoyEmploymentGrowthPct, null);
  assert.equal(profile.ageDistribution.brackets.length, 0);
  assert.match(profile.demographics.takeaway, /national/);
});

test('AI readiness benchmark values stay grounded in Oxford Insights 2024 without fabricating adoption splits', async () => {
  const { AI_READINESS_BASELINES } = await import('../data/globalFlows.ts');
  assert.equal(AI_READINESS_BASELINES.USA.readinessIndex, 87.03);
  assert.equal(AI_READINESS_BASELINES.USA.year, 2024);
  assert.equal(AI_READINESS_BASELINES.ZAF.readinessIndex, 52.91);
  assert.equal(AI_READINESS_BASELINES.MUS.readinessIndex, 53.94);
  assert.equal(AI_READINESS_BASELINES.RWA.readinessIndex, 51.25);
});
