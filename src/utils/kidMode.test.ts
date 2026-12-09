import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CountryMetadata } from '../types/atlas';
import {
  buildKidCountryProfile,
  formatKidPopulationAnalogy,
  formatKidSizeAnalogy,
  formatKidWeatherTip,
  getKidExplorerRank,
} from './kidMode';

const BOTSWANA: CountryMetadata = {
  cca3: 'BWA',
  cca2: 'BW',
  ccn3: '072',
  name: 'Botswana',
  officialName: 'Republic of Botswana',
  capital: 'Gaborone',
  region: 'Africa',
  subregion: 'Southern Africa',
  africaSubregion: 'Southern Africa',
  isSovereignAfrica: true,
  areaKm2: 581_730,
  flagSvg: 'https://flagcdn.com/bw.svg',
  flagPng: 'https://flagcdn.com/w320/bw.png',
  flagAlt: 'Flag of Botswana',
  languages: ['English', 'Tswana'],
  currencies: [{ code: 'BWP', name: 'Botswana pula', symbol: 'P' }],
  borders: ['NAM', 'ZAF', 'ZMB', 'ZWE'],
  latlng: [-22, 24],
  landlocked: true,
  unMember: true,
  callingCode: '+267',
  demonym: 'Motswana',
};

const ICELAND: CountryMetadata = {
  cca3: 'ISL',
  cca2: 'IS',
  ccn3: '352',
  name: 'Iceland',
  officialName: 'Iceland',
  capital: 'Reykjavik',
  region: 'Europe',
  subregion: 'Northern Europe',
  africaSubregion: null,
  isSovereignAfrica: false,
  areaKm2: 103_000,
  flagSvg: 'https://flagcdn.com/is.svg',
  flagPng: 'https://flagcdn.com/w320/is.png',
  flagAlt: 'Flag of Iceland',
  languages: ['Icelandic'],
  currencies: [{ code: 'ISK', name: 'Icelandic króna', symbol: 'kr' }],
  borders: [],
  latlng: [65, -18],
  landlocked: false,
  unMember: true,
  callingCode: '+354',
  demonym: 'Icelander',
};

describe('Kid Mode profile & rank helpers', () => {
  it('returns curated greeting, fun fact, and kid-safe links for featured nations', () => {
    const profile = buildKidCountryProfile(BOTSWANA, undefined, 31, 0);
    assert.equal(profile.greeting, 'Dumela!');
    assert.ok(profile.funFact.includes('Okavango') || profile.funFact.includes('elephants'));
    assert.ok(profile.weatherTip.includes('sunglasses'));
    assert.ok(profile.sizeAnalogy.includes('soccer fields'));
    assert.ok(profile.kidSafeLinks.length > 0);
    assert.ok(
      profile.kidSafeLinks.every((l) =>
        ['Arts & Culture', 'Sites & Heritage', 'Travel & Geography'].includes(l.category)
      )
    );
  });

  it('builds engaging fallback profiles for any non-curated country', () => {
    const profile = buildKidCountryProfile(ICELAND, undefined, 2, 73);
    assert.ok(profile.greeting.length > 0);
    assert.ok(profile.funFact.includes('Reykjavik'));
    assert.ok(profile.weatherTip.includes('Snowy'));
    assert.ok(profile.readAloudScript.includes('Iceland'));
  });

  it('formats size, population, and weather analogies across ranges', () => {
    assert.ok(formatKidSizeAnalogy(10_000_000).includes('billion'));
    assert.ok(formatKidSizeAnalogy(500).includes('thousand'));
    assert.ok(formatKidPopulationAnalogy(1_400_000_000).includes('billion'));
    assert.ok(formatKidPopulationAnalogy(55_000_000).includes('million'));
    assert.ok(formatKidWeatherTip(15, 61).includes('rain'));
    assert.ok(formatKidWeatherTip(4, 0).includes('Chilly'));
  });

  it('progresses Kid Explorer ranks cleanly by collected stamp count', () => {
    assert.equal(getKidExplorerRank(0).title, 'Curious Cub');
    assert.equal(getKidExplorerRank(5).title, 'Globe Hopper');
    assert.equal(getKidExplorerRank(12).title, 'Continent Ranger');
    assert.equal(getKidExplorerRank(20).title, 'World Captain');
    assert.equal(getKidExplorerRank(35).title, 'Planet Hero');
  });
});
