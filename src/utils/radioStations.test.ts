import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRadioStationMeta,
  getCuratedFallbackStations,
  isBrowserPlayableCodec,
  isSafeRadioStreamUrl,
  normalizeStationNameKey,
  rankAndSelectTopStations,
  resolvePlaybackUrl,
  type RawRadioBrowserStation,
} from './radioStations';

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

test('isBrowserPlayableCodec accepts MP3/AAC/OGG/OPUS and rejects HLS/playlists/WMA', () => {
  assert.equal(isBrowserPlayableCodec('MP3', 'https://radio.example.com/live.mp3', 0), true);
  assert.equal(isBrowserPlayableCodec('AAC+', 'https://radio.example.com/live.aac', 0), true);
  assert.equal(isBrowserPlayableCodec('OGG', 'https://radio.example.com/live.ogg', 0), true);
  assert.equal(isBrowserPlayableCodec('OPUS', 'https://radio.example.com/live.opus', 0), true);

  assert.equal(isBrowserPlayableCodec('AAC', 'https://radio.example.com/master.m3u8', 0), false);
  assert.equal(isBrowserPlayableCodec('MP3', 'https://radio.example.com/stream', 1), false);
  assert.equal(isBrowserPlayableCodec('MP3', 'https://radio.example.com/listen.pls', 0), false);
  assert.equal(isBrowserPlayableCodec('WMA', 'https://radio.example.com/live.wma', 0), false);
});

test('normalizeStationNameKey collapses bitrate and stream format suffixes', () => {
  assert.equal(
    normalizeStationNameKey('Capital FM 128kbps MP3 Live'),
    normalizeStationNameKey('Capital FM 64k AAC Stream')
  );
  assert.equal(normalizeStationNameKey('BBC World Service HD'), 'bbc world service');
});

test('rankAndSelectTopStations deduplicates broadcasters, excludes unplayable streams, and caps strictly at Top 10', () => {
  const raw: RawRadioBrowserStation[] = [
    // Duplicate broadcaster at lower bitrate & HTTP should collapse into the HTTPS 128k entry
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
    // HLS stream should be excluded
    {
      stationuuid: 's-hls',
      name: 'HLS Only FM',
      url_resolved: 'https://radio.example.co.ke/live.m3u8',
      codec: 'AAC',
      hls: 1,
      lastcheckok: 1,
      clickcount: 99999,
    },
    // Private SSRF URL should be excluded
    {
      stationuuid: 's-ssrf',
      name: 'Internal Radio',
      url_resolved: 'http://127.0.0.1:9000/stream.mp3',
      codec: 'MP3',
      lastcheckok: 1,
      clickcount: 99999,
    },
    {
      stationuuid: 's2',
      name: 'Kiss 100 Kenya',
      url_resolved: 'https://radio.example.co.ke/kiss100.aac',
      codec: 'AAC',
      bitrate: 96,
      lastcheckok: 1,
      clickcount: 1900,
      votes: 120,
    },
    {
      stationuuid: 's3',
      name: 'Classic 105',
      url_resolved: 'http://radio.example.co.ke/classic105.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 1400,
      votes: 80,
    },
    {
      stationuuid: 's4',
      name: 'Radio Jambo',
      url_resolved: 'https://radio.example.co.ke/jambo.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 1100,
      votes: 60,
    },
    {
      stationuuid: 's5',
      name: 'NRG Radio',
      url_resolved: 'https://radio.example.co.ke/nrg.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 900,
      votes: 55,
    },
    {
      stationuuid: 's6',
      name: 'Radio Citizen',
      url_resolved: 'https://radio.example.co.ke/citizen.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 820,
      votes: 50,
    },
    {
      stationuuid: 's7',
      name: 'Kameme FM',
      url_resolved: 'https://radio.example.co.ke/kameme.aac',
      codec: 'AAC',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 740,
      votes: 44,
    },
    {
      stationuuid: 's8',
      name: 'Radio Maisha',
      url_resolved: 'https://radio.example.co.ke/maisha.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 680,
      votes: 40,
    },
    {
      stationuuid: 's9',
      name: 'Homeboyz Radio',
      url_resolved: 'https://radio.example.co.ke/homeboyz.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 610,
      votes: 36,
    },
    {
      stationuuid: 's10',
      name: 'Smooth FM Nairobi',
      url_resolved: 'https://radio.example.co.ke/smooth.mp3',
      codec: 'MP3',
      bitrate: 128,
      lastcheckok: 1,
      clickcount: 540,
      votes: 30,
    },
    {
      stationuuid: 's11',
      name: 'Extra Station #11',
      url_resolved: 'https://radio.example.co.ke/extra11.mp3',
      codec: 'MP3',
      bitrate: 64,
      lastcheckok: 1,
      clickcount: 100,
      votes: 10,
    },
  ];

  const top10 = rankAndSelectTopStations(raw, {
    iso2: 'KE',
    countryName: 'Kenya',
  });

  assert.equal(top10.length, 10);
  assert.deepEqual(
    top10.map((s) => s.rank),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  );
  assert.equal(top10[0].id, 's1-high');
  assert.equal(top10.some((s) => s.id === 's1-low'), false);
  assert.equal(top10.some((s) => s.id === 's-hls'), false);
  assert.equal(top10.some((s) => s.id === 's-ssrf'), false);
  assert.equal(top10.some((s) => s.id === 's11'), false);
  const classic = top10.find((s) => s.id === 's3');
  assert.ok(classic);
  assert.equal(classic.needsProxy, true);
  assert.equal(classic.isHttps, false);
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

test('getCuratedFallbackStations returns natively playable stations and formatRadioStationMeta joins cleanly', () => {
  const za = getCuratedFallbackStations('ZA', 'South Africa');
  assert.equal(za.length, 5);
  assert.equal(za[0].rank, 1);
  assert.equal(za[0].countryCode, 'ZA');
  assert.match(formatRadioStationMeta(za[0]), /kbps AAC/);

  // JP seed #1 is HLS and must be automatically filtered out by playability check
  const jp = getCuratedFallbackStations('JP', 'Japan');
  assert.ok(jp.length >= 4);
  assert.equal(jp.some((s) => s.streamUrl.includes('.m3u8')), false);
});
