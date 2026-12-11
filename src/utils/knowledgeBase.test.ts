import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KNOWLEDGE_INTEREST_CATEGORIES,
  buildCountryKnowledgeBase,
  countPlatformsByInterest,
  filterKnowledgePlatforms,
  groupKnowledgePlatformsByInterest,
} from './knowledgeBase';
import type { CountryMetadata } from '../types/atlas';

const BOTSWANA: Pick<CountryMetadata, 'name' | 'cca2' | 'cca3' | 'ccn3' | 'isSovereignAfrica'> = {
  name: 'Botswana',
  cca2: 'BW',
  cca3: 'BWA',
  ccn3: '072',
  isSovereignAfrica: true,
};

const JAPAN: Pick<CountryMetadata, 'name' | 'cca2' | 'cca3' | 'ccn3' | 'isSovereignAfrica'> = {
  name: 'Japan',
  cca2: 'JP',
  cca3: 'JPN',
  ccn3: '392',
  isSovereignAfrica: false,
};

test('buildCountryKnowledgeBase provides 40+ HTTPS country-targeted links across all 8 interest categories', () => {
  const bwa = buildCountryKnowledgeBase(BOTSWANA);
  assert.ok(bwa.length >= 40, `Expected at least 40 platforms, got ${bwa.length}`);

  const uniqueIds = new Set(bwa.map((l) => l.id));
  assert.equal(uniqueIds.size, bwa.length, 'All platform IDs must be unique');

  for (const link of bwa) {
    assert.ok(link.url.startsWith('https://'), `Expected https URL for ${link.id}`);
    assert.ok(link.domain.length > 0, `Expected domain for ${link.id}`);
    assert.ok(link.interestFocus.length > 0, `Expected interestFocus for ${link.id}`);
  }

  // Kaggle must be prominently included in Data Science & Open Data
  const kaggle = bwa.find((l) => l.id === 'kaggle');
  assert.ok(kaggle, 'Expected Kaggle platform');
  assert.equal(kaggle.category, 'Data Science & Open Data');
  assert.equal(kaggle.url, 'https://www.kaggle.com/search?q=Botswana');
  assert.equal(kaggle.domain, 'kaggle.com');

  // Arts & Culture platforms
  const arts = bwa.filter((l) => l.category === 'Arts & Culture');
  assert.ok(arts.length >= 5, 'Expected at least 5 Arts & Culture platforms');
  assert.ok(arts.some((l) => l.id === 'google-arts-culture'));
  assert.ok(arts.some((l) => l.id === 'unesco-ich'));

  // Sites & Heritage platforms
  const sites = bwa.filter((l) => l.category === 'Sites & Heritage');
  assert.ok(sites.length >= 4, 'Expected at least 4 Sites & Heritage platforms');
  assert.ok(sites.some((l) => l.id === 'unesco-whc'));
  assert.ok(sites.some((l) => l.id === 'atlas-obscura'));
  assert.ok(sites.some((l) => l.id === 'protected-planet' && l.url.includes('BWA')));

  // Regional adaptation: AfDB for African countries, OECD for non-African
  assert.ok(bwa.some((l) => l.id === 'afdb'));
  assert.ok(!bwa.some((l) => l.id === 'oecd'));

  const jpn = buildCountryKnowledgeBase(JAPAN);
  assert.ok(jpn.some((l) => l.id === 'oecd'));
  assert.ok(!jpn.some((l) => l.id === 'afdb'));
});

test('filterKnowledgePlatforms filters cleanly by interest category and keyword query', () => {
  const bwa = buildCountryKnowledgeBase(BOTSWANA);

  const kaggleSearch = filterKnowledgePlatforms(bwa, 'All', 'kaggle');
  assert.equal(kaggleSearch.length, 1);
  assert.equal(kaggleSearch[0].id, 'kaggle');

  const museumSearch = filterKnowledgePlatforms(bwa, 'Arts & Culture', 'museum');
  assert.ok(museumSearch.length >= 2);
  assert.ok(museumSearch.every((l) => l.category === 'Arts & Culture'));

  const sitesOnly = filterKnowledgePlatforms(bwa, 'Sites & Heritage', '');
  assert.ok(sitesOnly.length >= 5);
  assert.ok(sitesOnly.every((l) => l.category === 'Sites & Heritage'));

  const emptySearch = filterKnowledgePlatforms(bwa, 'Arts & Culture', 'xyznonexistent123');
  assert.equal(emptySearch.length, 0);
});

test('groupKnowledgePlatformsByInterest and countPlatformsByInterest cover all categories accurately', () => {
  const jpn = buildCountryKnowledgeBase(JAPAN);
  const groups = groupKnowledgePlatformsByInterest(jpn);
  assert.equal(groups.length, KNOWLEDGE_INTEREST_CATEGORIES.length);

  const counts = countPlatformsByInterest(jpn);
  assert.equal(counts.All, jpn.length);
  const sum = KNOWLEDGE_INTEREST_CATEGORIES.reduce((acc, cat) => acc + counts[cat.id], 0);
  assert.equal(sum, jpn.length);
});

test('buildCountryKnowledgeBase generates valid canonical URLs for special country slugs and agencies', () => {
  const drc = buildCountryKnowledgeBase({
    name: 'DR Congo',
    cca2: 'CD',
    cca3: 'COD',
    ccn3: '180',
    isSovereignAfrica: true,
  });
  const ciaDrc = drc.find((l) => l.id === 'cia-factbook');
  assert.equal(
    ciaDrc?.url,
    'https://www.cia.gov/the-world-factbook/countries/congo-democratic-republic-of-the/'
  );
  const wto = drc.find((l) => l.id === 'wto');
  assert.equal(wto?.url, 'https://stats.wto.org/');
  const afdb = drc.find((l) => l.id === 'afdb');
  assert.equal(afdb?.url, 'https://www.afdb.org/en/countries');

  const dza = buildCountryKnowledgeBase({
    name: 'Algeria',
    cca2: 'DZ',
    cca3: 'DZA',
    ccn3: '12',
    isSovereignAfrica: true,
  });
  const whoDza = dza.find((l) => l.id === 'who');
  assert.equal(whoDza?.url, 'https://data.who.int/countries/012');

  const usa = buildCountryKnowledgeBase({
    name: 'United States',
    cca2: 'US',
    cca3: 'USA',
    ccn3: '840',
    isSovereignAfrica: false,
  });
  const ciaUsa = usa.find((l) => l.id === 'cia-factbook');
  assert.equal(ciaUsa?.url, 'https://www.cia.gov/the-world-factbook/countries/united-states/');
});
