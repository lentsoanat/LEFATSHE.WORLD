import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BASE_LANDING_COUNTRY_CATALOG,
  getKeywordAssistance,
  lookupLandingCountryByIso3,
  mergeCountriesIntoSearchCatalog,
  searchLandingCountries,
  splitHighlightSegments,
} from './landingCountrySearch.ts';
import { buildDeepLinkSearchParams, parseDeepLinkSearchParams } from './intelligenceUtils.ts';
import { PLANET_ASSEMBLY_DURATION_MS, computeRotatingAssemblyLambda } from './planetAssembly.ts';
import { ATLAS_NATURAL_SPIN_DEG_PER_SEC } from './solarSystemIntro.ts';
import type { CountryMetadata } from '../types/atlas.ts';

describe('landingCountrySearch', () => {
  it('finds countries directly by name and ISO3 code', () => {
    const byName = searchLandingCountries('Botswana');
    assert.equal(byName[0]?.entry.iso3, 'BWA');
    assert.equal(byName[0]?.matchReason, null);

    const byCode = searchLandingCountries('ZAF');
    assert.equal(byCode[0]?.entry.iso3, 'ZAF');
    assert.equal(byCode[0]?.matchReason, 'Code: ZAF');
  });

  it('finds countries via capital cities, common abbreviations, and major city aliases', () => {
    const byCapital = searchLandingCountries('Nairobi');
    assert.equal(byCapital[0]?.entry.iso3, 'KEN');
    assert.equal(byCapital[0]?.matchReason, 'Capital: Nairobi');

    const byAbbr = searchLandingCountries('DRC');
    assert.equal(byAbbr[0]?.entry.iso3, 'COD');
    assert.ok(byAbbr[0]?.matchReason?.includes('DRC'));

    const byCity = searchLandingCountries('Johannesburg');
    assert.equal(byCity[0]?.entry.iso3, 'ZAF');
    assert.ok(byCity[0]?.matchReason?.includes('Johannesburg'));

    const byUk = searchLandingCountries('UK');
    assert.equal(byUk[0]?.entry.iso3, 'GBR');
  });

  it('finds countries via regional and bloc keywords such as SADC, BRICS, and Nordic', () => {
    const sadc = searchLandingCountries('SADC', BASE_LANDING_COUNTRY_CATALOG, 12);
    const sadcCodes = sadc.map((r) => r.entry.iso3);
    assert.ok(sadcCodes.includes('ZAF'));
    assert.ok(sadcCodes.includes('BWA'));
    assert.ok(sadcCodes.includes('NAM'));
    assert.equal(sadc[0]?.matchReason, 'Keyword: SADC');

    const brics = searchLandingCountries('BRICS', BASE_LANDING_COUNTRY_CATALOG, 10);
    const bricsCodes = brics.map((r) => r.entry.iso3);
    assert.ok(bricsCodes.includes('BRA'));
    assert.ok(bricsCodes.includes('IND'));
    assert.ok(bricsCodes.includes('ZAF'));

    const nordic = searchLandingCountries('Nordic', BASE_LANDING_COUNTRY_CATALOG, 6);
    const nordicCodes = nordic.map((r) => r.entry.iso3);
    for (const code of ['SWE', 'NOR', 'DNK', 'FIN', 'ISL']) {
      assert.ok(nordicCodes.includes(code), `Expected Nordic keyword to include ${code}`);
    }
  });

  it('handles diacritics and typo-tolerant fuzzy queries', () => {
    const ivory = searchLandingCountries('cote divoire');
    assert.equal(ivory[0]?.entry.iso3, 'CIV');

    const typoBotswana = searchLandingCountries('botwana');
    assert.equal(typoBotswana[0]?.entry.iso3, 'BWA');
    assert.equal(typoBotswana[0]?.isFuzzy, true);

    const typoZimbabwe = searchLandingCountries('zimbabe');
    assert.equal(typoZimbabwe[0]?.entry.iso3, 'ZWE');
    assert.equal(typoZimbabwe[0]?.isFuzzy, true);
  });

  it('merges remote /api/countries/all metadata while converting [lat, lon] to [lon, lat]', () => {
    const remoteMock: CountryMetadata[] = [
      {
        cca2: 'FJ',
        cca3: 'FJI',
        ccn3: '242',
        name: 'Fiji',
        officialName: 'Republic of Fiji',
        flagSvg: '',
        flagPng: '',
        flagAlt: 'Flag of Fiji',
        capital: 'Suva',
        region: 'Oceania',
        subregion: 'Melanesia',
        africaSubregion: null,
        isSovereignAfrica: false,
        currencies: [{ code: 'FJD', name: 'Fijian dollar', symbol: '$' }],
        languages: ['English', 'Fijian'],
        areaKm2: 18272,
        latlng: [-18.0, 175.0],
        borders: [],
        landlocked: false,
        unMember: true,
        callingCode: '+679',
        demonym: 'Fijian',
      },
      {
        cca2: 'BO',
        cca3: 'BOL',
        ccn3: '068',
        name: 'Bolivia',
        officialName: 'Plurinational State of Bolivia',
        flagSvg: '',
        flagPng: '',
        flagAlt: 'Flag of Bolivia',
        capital: 'Sucre',
        region: 'Americas',
        subregion: 'South America',
        africaSubregion: null,
        isSovereignAfrica: false,
        currencies: [{ code: 'BOB', name: 'Bolivian boliviano', symbol: 'Bs.' }],
        languages: ['Spanish'],
        areaKm2: 1098581,
        latlng: [-17.0, -65.0],
        borders: ['BRA', 'PER', 'CHL', 'ARG', 'PRY'],
        landlocked: true,
        unMember: true,
        callingCode: '+591',
        demonym: 'Bolivian',
      },
    ];

    const merged = mergeCountriesIntoSearchCatalog(remoteMock);
    const fiji = searchLandingCountries('Suva', merged);
    assert.equal(fiji[0]?.entry.iso3, 'FJI');
    assert.deepEqual(fiji[0]?.entry.lonLat, [175.0, -18.0]);
    assert.equal(fiji[0]?.matchReason, 'Capital: Suva');

    const landlocked = searchLandingCountries('landlocked', merged, 10);
    assert.ok(landlocked.some((r) => r.entry.iso3 === 'BOL'));
  });

  it('provides inline autocomplete, highlight segments, and contextual keyword assistance', () => {
    const emptyAssist = getKeywordAssistance('');
    assert.equal(emptyAssist.inlineCompletion, null);
    assert.ok(emptyAssist.suggestedKeywords.length >= 5);

    const partialAssist = getKeywordAssistance('Bots');
    assert.equal(partialAssist.inlineCompletion, 'Botswana');

    const blocAssist = getKeywordAssistance('SADC');
    assert.ok(blocAssist.activeKeywordHint?.includes('Southern African Development Community'));

    const lookup = lookupLandingCountryByIso3('jpn');
    assert.equal(lookup?.name, 'Japan');
    assert.deepEqual(lookup?.lonLat, [138.25, 36.2]);

    const segs = splitHighlightSegments('South Africa', 'Africa');
    assert.deepEqual(segs, [
      { text: 'South ', match: false },
      { text: 'Africa', match: true },
    ]);
  });

  it('parses intro=1 deep links and aligns intro assembly end longitude onto searched countries', () => {
    const parsed = parseDeepLinkSearchParams('?country=JPN&intro=1&theme=dark');
    assert.equal(parsed.country, 'JPN');
    assert.equal(parsed.intro, true);
    assert.equal(parsed.theme, 'dark');

    // Share URL serialization omits one-shot intro=1 so shared links open directly
    const serialized = buildDeepLinkSearchParams(parsed);
    assert.ok(serialized.includes('country=JPN'));
    assert.equal(serialized.includes('intro=1'), false);

    // Pre-rotated start longitude ends squarely at -targetLon when GlobeAssemblyCanvas completes
    const targetLon = 138.25;
    const durationSec = PLANET_ASSEMBLY_DURATION_MS / 1000;
    const startLambda = -targetLon - durationSec * ATLAS_NATURAL_SPIN_DEG_PER_SEC;
    const endLambda = computeRotatingAssemblyLambda(startLambda, durationSec, ATLAS_NATURAL_SPIN_DEG_PER_SEC);
    assert.ok(Math.abs(endLambda - -targetLon) < 1e-6);
  });
});
