import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGrokipediaHtml, parseWikipediaExtract } from './encyclopediaParser';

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
