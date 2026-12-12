import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CURATED_COUNTRY_CODES,
  classifyRadioGenre,
  filterRadioStations,
  formatRadioStationMeta,
  getCuratedFallbackStations,
  isBrowserPlayableCodec,
  isSafeRadioStreamUrl,
  mergeWithCuratedStations,
  normalizeStationNameKey,
  rankAndSelectTopStations,
  resolvePlaybackUrl,
  type RawRadioBrowserStation,
} from './radioStations.ts';

test('isSafeRadioStreamUrl accepts public HTTP(S) URLs and rejects SSRF / private / non-HTTP targets', () => {
  assert.equal(isSafeRadioStreamUrl('https://icecast.radiofrance.fr/fip-midfi.mp3'), true);
  assert.equal(isSafeRadioStreamUrl('http://stream.example.org:8000/live'), true);

  assert.equal(isSafeRadioStreamUrl('http://localhost:3000/secret'), false);
  assert.equal(isSafeRadioStreamUrl('http://127.0.0.1:8080/live.mp3'), false);
  assert.equal(isSafeRadioStreamUrl('http://10.0.0.5/stream.mp3'), false);
  assert.equal(isSafeRadioStreamUrl('http://192.168.1.10/stream.mp3'), false);
  assert.equal(isSafeRadioStreamUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeRadioStreamUrl('http://172.16.0.2/internal'), false);
  assert.equal(isSafeRadioStreamUrl('http://[::1]/stream'), false);
  assert.equal(isSafeRadioStreamUrl('file:///etc/passwd'), false);
  assert.equal(isSafeRadioStreamUrl('javascript:alert(1)'), false);
  assert.equal(isSafeRadioStreamUrl('ftp://radio.example.org/live.mp3'), false);
  assert.equal(isSafeRadioStreamUrl('not-a-url'), false);
  assert.equal(isSafeRadioStreamUrl(''), false);
});

test('isBrowserPlayableCodec accepts MP3/AAC/OGG/OPUS and rejects HLS/playlists/WMA/FLV', () => {
  assert.equal(isBrowserPlayableCodec('MP3', 'https://radio.example.com/live.mp3', 0), true);
  assert.equal(isBrowserPlayableCodec('AAC+', 'https://radio.example.com/live.aac', 0), true);
  assert.equal(isBrowserPlayableCodec('OGG', 'https://radio.example.com/live.ogg', 0), true);
  assert.equal(isBrowserPlayableCodec('OPUS', 'https://radio.example.com/live.opus', 0), true);

  assert.equal(isBrowserPlayableCodec('AAC', 'https://radio.example.com/master.m3u8', 0), false);
  assert.equal(isBrowserPlayableCodec('MP3', 'https://radio.example.com/stream', 1), false);
  assert.equal(isBrowserPlayableCodec('MP3', 'https://radio.example.com/listen.pls', 0), false);
  assert.equal(isBrowserPlayableCodec('WMA', 'https://radio.example.com/live.wma', 0), false);
  assert.equal(isBrowserPlayableCodec('FLV', 'https://radio.example.com/live', 0), false);
});

test('normalizeStationNameKey collapses bitrate and stream format suffixes', () => {
  assert.equal(
    normalizeStationNameKey('Capital FM 128kbps MP3 Live'),
    normalizeStationNameKey('Capital FM 64k AAC Stream')
  );
  assert.equal(normalizeStationNameKey('BBC World Service HD'), 'bbc world service');
});

test('rankAndSelectTopStations deduplicates broadcasters, excludes unplayable streams, and supports up to 20 stations', () => {
  const raw: RawRadioBrowserStation[] = [
    {
      stationuuid: 's1-low',
      name: 'Capital FM 64k MP3',
      url_resolved: 'http://radio.example.co.ke/cap64.mp3',
      codec: 'MP3',
      bitrate: 64,
      lastcheckok: 1,
      clickcount: 1500,
      votes: 90,
      tags: 'news,pop',
    },
    {
      stationuuid: 's1-high',
      name: 'Capital FM 128kbps MP3',
      url_resolved: 'https://radio.example.co.ke/cap128.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 2500,
      votes: 180,
      tags: 'news,pop,nairobi',
      state: 'Nairobi',
    },
    {
      stationuuid: 's-hls',
      name: 'HLS Only FM',
      url_resolved: 'https://radio.example.co.ke/live.m3u8',
      codec: 'AAC',
      hls: 1,
      lastcheckok: 1,
      clickcount: 99999,
    },
    {
      stationuuid: 's-ssrf',
      name: 'Internal Radio',
      url_resolved: 'http://127.0.0.1:9000/stream.mp3',
      codec: 'MP3',
      lastcheckok: 1,
      clickcount: 99999,
    },
    ...Array.from({ length: 22 }, (_, i) => ({
      stationuuid: `s-extra-${i + 2}`,
      name: `Kenya Station ${i + 2}`,
      url_resolved: i === 1 ? `http://radio.example.co.ke/st${i + 2}.mp3` : `https://radio.example.co.ke/st${i + 2}.mp3`,
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: i === 1 ? 3500 : 2000 - i * 40,
      votes: 100 - i * 2,
    })),
  ];

  const top20 = rankAndSelectTopStations(raw, {
    iso2: 'KE',
    countryName: 'Kenya',
  });

  assert.equal(top20.length, 20);
  assert.equal(top20[0].id, 's1-high');
  assert.equal(top20[19].rank, 20);
  assert.equal(top20.some((s) => s.id === 's1-low'), false);
  assert.equal(top20.some((s) => s.id === 's-hls'), false);
  assert.equal(top20.some((s) => s.id === 's-ssrf'), false);
  const httpSt = top20.find((s) => s.id === 's-extra-3');
  assert.ok(httpSt);
  assert.equal(httpSt.needsProxy, true);
  assert.equal(httpSt.isHttps, false);
});

test('resolvePlaybackUrl routes HTTP streams and forceProxy failovers through /api/radio/stream', () => {
  assert.equal(
    resolvePlaybackUrl({ streamUrl: 'https://stream.example.com/a.mp3', needsProxy: false }, false),
    'https://stream.example.com/a.mp3'
  );
  assert.equal(
    resolvePlaybackUrl({ streamUrl: 'http://stream.example.com/a.mp3', needsProxy: true }, false),
    '/api/radio/stream?url=http%3A%2F%2Fstream.example.com%2Fa.mp3'
  );
  assert.equal(
    resolvePlaybackUrl({ streamUrl: 'https://stream.example.com/a.mp3', needsProxy: false }, true),
    '/api/radio/stream?url=https%3A%2F%2Fstream.example.com%2Fa.mp3'
  );
});

test('getCuratedFallbackStations includes Metro FM for South Africa and validates all curated streams across 30+ nations', () => {
  assert.ok(CURATED_COUNTRY_CODES.length >= 30, `Expected >= 30 curated nations, got ${CURATED_COUNTRY_CODES.length}`);

  const za = getCuratedFallbackStations('ZA', 'South Africa');
  assert.ok(za.length >= 15, `Expected expanded ZA stations, got ${za.length}`);
  assert.equal(za[0].name, 'Metro FM');
  assert.equal(za[0].rank, 1);
  assert.match(formatRadioStationMeta(za[0]), /kbps AAC/);

  const yfm = za.find((s) => s.name.includes('YFM'));
  assert.ok(yfm, 'Expected YFM 99.2 in South Africa curated radio list');
  assert.equal(yfm.state, 'Johannesburg');
  assert.equal(yfm.codec, 'HLS');
  assert.equal(isBrowserPlayableCodec(yfm.codec, yfm.streamUrl, 0), true);

  const talk702 = za.find((s) => s.name.includes('702'));
  assert.ok(talk702);
  assert.equal(classifyRadioGenre(talk702), 'news');
  const newsOnly = filterRadioStations(za, 'news', '');
  assert.ok(newsOnly.length >= 3);
  const capeSearch = filterRadioStations(za, 'all', 'cape');
  assert.ok(capeSearch.some((s) => s.name.includes('Cape Town')));

  // Validate every curated station across every nation passes URL safety & browser codec checks
  for (const iso2 of CURATED_COUNTRY_CODES) {
    const list = getCuratedFallbackStations(iso2, iso2);
    assert.ok(list.length >= 2, `Expected >= 2 stations for ${iso2}, got ${list.length}`);
    for (const s of list) {
      assert.equal(isSafeRadioStreamUrl(s.streamUrl), true, `Unsafe URL for ${iso2}/${s.name}`);
      assert.equal(isBrowserPlayableCodec(s.codec, s.streamUrl, 0), true, `Unplayable codec for ${iso2}/${s.name}`);
      assert.equal(s.isHttps, true, `Expected HTTPS curated stream for ${iso2}/${s.name}`);
    }
  }

  const merged = mergeWithCuratedStations(za.slice(0, 2), za, 24);
  assert.equal(merged.length, za.length);
  assert.equal(merged[0].name, 'Metro FM');
});
