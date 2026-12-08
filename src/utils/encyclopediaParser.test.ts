import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOpenAlexResearchArticle,
  formatWikidataCivicArticle,
  formatWorldBankProfileArticle,
  parseGrokipediaHtml,
  parseWikipediaExtract,
  reconstructOpenAlexAbstract,
} from './encyclopediaParser';

test('parseWikipediaExtract structures lead paragraphs, H2/H3 sections, and history anchor while stripping References', () => {
  const sample = `
South Africa is the southernmost country in Africa with a rich and complex history.

== History ==
Modern humans have inhabited Southern Africa for more than 100,000 years.

=== Democratic Transition ===
In 1994, South Africa held its first fully democratic elections under Nelson Mandela.

== References ==
Some reference citation that should be omitted.
`;

  const parsed = parseWikipediaExtract(sample);
  assert.equal(parsed.leadParagraphs.length, 1);
  assert.equal(parsed.sections.length, 2);
  assert.equal(parsed.sections[0].heading, 'History');
  assert.equal(parsed.sections[1].level, 3);
  assert.equal(parsed.historySectionId, 'history');
  assert.ok(parsed.wordCount > 20);
});

test('parseGrokipediaHtml extracts clean plain-text headings and tts-block paragraphs without leaking HTML or scripts', () => {
  const html = `
    <article>
      <h1>South Africa</h1>
      <span data-tts-block="true">South Africa spans diverse biomes from the Cape Floral Kingdom to the Kalahari.<sup class="ref">[1]</sup></span>
      <h2>History<button>Copy</button></h2>
      <h3>Prehistory and early human settlements</h3>
      <span data-tts-block="true">Archaeological finds at <a href="/page/Sterkfontein">Sterkfontein</a> reveal early hominid heritage spanning millions of years.<script>alert(1)</script></span>
      <h2>References</h2>
      <span data-tts-block="true">Reference text to ignore cleanly.</span>
    </article>
  `;

  const parsed = parseGrokipediaHtml(html);
  assert.equal(parsed.title, 'South Africa');
  assert.equal(parsed.leadParagraphs.length, 1);
  assert.ok(!parsed.leadParagraphs[0].includes('[1]'));
  assert.equal(parsed.sections.length, 2);
  assert.equal(parsed.sections[0].heading, 'History');
  assert.equal(parsed.historySectionId, 'history');
  assert.ok(!parsed.sections[1].paragraphs[0].includes('alert(1)'));
  assert.ok(parsed.sections[1].paragraphs[0].includes('Sterkfontein'));
});

test('formatWorldBankProfileArticle builds clean institutional taxonomy and baseline sections', () => {
  const article = formatWorldBankProfileArticle(
    'Kenya',
    'KEN',
    {
      id: 'KEN',
      name: 'Kenya',
      region: { value: 'Sub-Saharan Africa' },
      adminregion: { value: 'Sub-Saharan Africa (excluding high income)' },
      incomeLevel: { value: 'Lower middle income' },
      lendingType: { value: 'Blend' },
      capitalCity: 'Nairobi',
      latitude: '-1.286389',
      longitude: '36.817223',
    },
    [{ label: 'GDP (Current USD)', valueText: '$108.0B', year: 2024 }]
  );
  assert.match(article.title, /Kenya/);
  assert.equal(article.canonicalUrl, 'https://data.worldbank.org/country/ken');
  assert.equal(article.sections.length, 3);
  assert.ok(article.leadParagraphs[0].includes('Lower middle income'));
  assert.ok(article.sections[1].paragraphs[0].includes('$108.0B'));
  assert.ok(article.wordCount > 60);
});

test('reconstructOpenAlexAbstract and formatOpenAlexResearchArticle render peer-reviewed works cleanly', () => {
  const abstract = reconstructOpenAlexAbstract({
    Mobile: [0],
    money: [1],
    transformed: [2],
    financial: [3],
    inclusion: [4],
    across: [5],
    East: [6],
    Africa: [7],
    'households.': [8],
  });
  assert.equal(abstract, 'Mobile money transformed financial inclusion across East Africa households.');

  const article = formatOpenAlexResearchArticle('Kenya', [
    {
      display_name: 'The Long-Run Poverty and Gender Impacts of Mobile Money in Kenya',
      publication_year: 2016,
      cited_by_count: 1850,
      doi: 'https://doi.org/10.1126/science.aah5309',
      primary_location: { source: { display_name: 'Science' } },
      authorships: [{ author: { display_name: 'Tavneet Suri' } }, { author: { display_name: 'William Jack' } }],
      concepts: [{ display_name: 'Economics', score: 0.9 }],
      abstract_inverted_index: {
        Mobile: [0],
        money: [1],
        lifted: [2],
        nearly: [3],
        two: [4],
        percent: [5],
        of: [6],
        Kenyan: [7],
        'households.': [8],
      },
    },
  ]);

  assert.equal(article.sections.length, 1);
  assert.ok(article.sections[0].heading.includes('Mobile Money'));
  assert.ok(article.sections[0].paragraphs.some((p) => p.includes('Tavneet Suri')));
  assert.ok(article.sections[0].paragraphs.some((p) => p.includes('1,850 citations')));
  assert.ok(article.wordCount > 40);
});

test('formatWikidataCivicArticle extracts multilingual labels and civic identifiers cleanly', () => {
  const article = formatWikidataCivicArticle('Kenya', {
    id: 'Q114',
    labels: {
      en: { value: 'Kenya' },
      sw: { value: 'Kenya' },
      fr: { value: 'Kenya' },
      ar: { value: 'كينيا' },
    },
    descriptions: { en: { value: 'country in East Africa' } },
    aliases: { en: [{ value: 'Republic of Kenya' }] },
    sitelinks: { enwiki: { site: 'enwiki' }, swwiki: { site: 'swwiki' } },
    claims: {
      P297: [{ mainsnak: { datavalue: { value: 'KE' } } }],
      P298: [{ mainsnak: { datavalue: { value: 'KEN' } } }],
      P474: [{ mainsnak: { datavalue: { value: '+254' } } }],
    },
  });

  assert.equal(article.canonicalUrl, 'https://www.wikidata.org/wiki/Q114');
  assert.ok(article.leadParagraphs[0].includes('country in East Africa'));
  assert.ok(article.sections[0].paragraphs[0].includes('ISO 3166-1 alpha-3: KEN'));
  assert.ok(article.sections[1].paragraphs[0].includes('Arabic: كينيا'));
});

