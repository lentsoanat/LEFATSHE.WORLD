import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildOsmPinUrl,
  buildPublicPlacesQuery,
  mergePublicPlaces,
  normalizeWikiUrl,
} from './publicPlaces.ts';
import type { PublicPlaceItem } from '../types/atlas.ts';

describe('publicPlaces keyless open-data helpers', () => {
  it('builds safe OpenStreetMap pin URLs and normalizes Wikipedia links', () => {
    assert.equal(
      buildOsmPinUrl(-25.7479, 28.2293),
      'https://www.openstreetmap.org/?mlat=-25.74790&mlon=28.22930#map=15/-25.74790/28.22930'
    );
    assert.equal(
      normalizeWikiUrl('en:Table Mountain'),
      'https://en.wikipedia.org/wiki/Table_Mountain'
    );
    assert.equal(normalizeWikiUrl('javascript:alert(1)'), null);
    assert.equal(
      normalizeWikiUrl('https://en.wikipedia.org/wiki/Nairobi_National_Park'),
      'https://en.wikipedia.org/wiki/Nairobi_National_Park'
    );
  });

  it('builds topic and custom place queries without paid APIs', () => {
    const topicQ = buildPublicPlacesQuery({
      countryName: 'Kenya',
      capital: 'Nairobi',
      topic: 'airports',
    });
    assert.match(topicQ.osmQuery, /international airport/i);
    assert.match(topicQ.osmQuery, /Nairobi/i);

    const customQ = buildPublicPlacesQuery({
      countryName: 'South Africa',
      capital: 'Pretoria',
      customQuery: 'Kruger National Park',
    });
    assert.match(customQ.osmQuery, /Kruger National Park/i);
    assert.equal(customQ.displayQuery, 'Kruger National Park');
  });

  it('merges and deduplicates overlapping OpenStreetMap and Wikipedia places', () => {
    const wikiPlace: PublicPlaceItem = {
      id: 'wiki-1',
      name: 'Nairobi National Park',
      category: 'Nature & Park',
      address: 'Kenya',
      summary: 'A major wildlife reserve bordering Kenya’s capital city.',
      lat: -1.3733,
      lng: 36.8589,
      source: 'wikipedia',
      osmUrl: buildOsmPinUrl(-1.3733, 36.8589),
      wikipediaUrl: 'https://en.wikipedia.org/wiki/Nairobi_National_Park',
    };
    const osmDuplicate: PublicPlaceItem = {
      id: 'osm-1',
      name: 'Nairobi National Park',
      category: 'National Park',
      address: 'Langata Road, Nairobi, Kenya',
      summary: null,
      lat: -1.3735,
      lng: 36.859,
      source: 'openstreetmap',
      osmUrl: buildOsmPinUrl(-1.3735, 36.859),
      wikipediaUrl: null,
    };
    const farOutlier: PublicPlaceItem = {
      id: 'osm-2',
      name: 'Unrelated Faraway Place',
      category: 'Park',
      address: 'Iceland',
      summary: null,
      lat: 64.1466,
      lng: -21.9426,
      source: 'openstreetmap',
      osmUrl: buildOsmPinUrl(64.1466, -21.9426),
      wikipediaUrl: null,
    };

    const merged = mergePublicPlaces(
      [osmDuplicate, farOutlier],
      [wikiPlace],
      { lat: -1.2921, lng: 36.8219 }
    );

    assert.equal(merged.length, 1);
    assert.equal(merged[0].source, 'combined');
    assert.equal(merged[0].address, 'Langata Road, Nairobi, Kenya');
    assert.ok(merged[0].summary?.includes('wildlife reserve'));
    assert.equal(merged[0].wikipediaUrl, 'https://en.wikipedia.org/wiki/Nairobi_National_Park');
  });
});
