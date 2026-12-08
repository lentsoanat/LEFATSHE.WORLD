import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultiPerspectiveQueries,
  buildYouTubeEmbedUrl,
  buildYouTubeNewsQuery,
  buildYouTubePerspectiveQuery,
  clampMiniPlayerPosition,
  classifyVideoPerspective,
  computeInitialMiniPlayerPosition,
  formatPerspectiveLabel,
  getNewsChannelsForContext,
  interleavePerspectiveVideos,
  isValidYouTubeChannelId,
  isValidYouTubeVideoId,
  normalizeYouTubePerspective,
  parseYouTubeChannelRss,
  parseYouTubeInitialDataVideos,
  titleMatchesNewsArea,
} from './youtubeNews';

test('validates YouTube video & channel IDs and builds safe youtube-nocookie embed URLs', () => {
  assert.equal(isValidYouTubeVideoId('dQw4w9WgXcQ'), true);
  assert.equal(isValidYouTubeVideoId('abc_123-XYZ'), true);
  assert.equal(isValidYouTubeVideoId('javascript:alert(1)'), false);
  assert.equal(isValidYouTubeVideoId('too-short'), false);
  assert.equal(isValidYouTubeChannelId('UCknLrEdhRCp1aegoMqRaCZg'), true);
  assert.equal(isValidYouTubeChannelId('bad/id'), false);

  const safeEmbed = buildYouTubeEmbedUrl('dQw4w9WgXcQ', true);
  assert.ok(safeEmbed?.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?'));
  assert.ok(safeEmbed?.includes('autoplay=1'));
  assert.equal(buildYouTubeEmbedUrl('<script>bad</script>'), null);
});

test('parses ytInitialData search HTML into sanitized video items including live streams', () => {
  const samplePayload = {
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      videoRenderer: {
                        videoId: 'Fux1MB5fvjY',
                        title: { runs: [{ text: 'Egypt Suez Canal Trade Update' }] },
                        ownerText: {
                          runs: [
                            {
                              text: 'Al Jazeera English',
                              navigationEndpoint: {
                                browseEndpoint: { browseId: 'UCNye-wNBqNL5ZzHSJj3l8Bg' },
                              },
                            },
                          ],
                        },
                        publishedTimeText: { simpleText: '3 hours ago' },
                        lengthText: { simpleText: '4:18' },
                        shortViewCountText: { simpleText: '42K views' },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'NXT1LVgYZ68',
                        title: { simpleText: 'LIVE: Cairo & Regional News Desk' },
                        ownerText: { runs: [{ text: 'Africanews' }] },
                        badges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW', label: 'LIVE' } }],
                      },
                    },
                    {
                      // Duplicate ID should be ignored
                      videoRenderer: {
                        videoId: 'Fux1MB5fvjY',
                        title: { simpleText: 'Duplicate Entry' },
                      },
                    },
                    {
                      // Invalid ID should be rejected
                      videoRenderer: {
                        videoId: 'bad"id',
                        title: { simpleText: 'Malicious ID' },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  };

  const fakeHtml = `<html><body><script>var ytInitialData = ${JSON.stringify(samplePayload)};</script></body></html>`;
  const videos = parseYouTubeInitialDataVideos(fakeHtml, 5);

  assert.equal(videos.length, 2);
  assert.equal(videos[0].videoId, 'Fux1MB5fvjY');
  assert.equal(videos[0].title, 'Egypt Suez Canal Trade Update');
  assert.equal(videos[0].channelName, 'Al Jazeera English');
  assert.equal(videos[0].channelId, 'UCNye-wNBqNL5ZzHSJj3l8Bg');
  assert.equal(videos[0].durationText, '4:18');
  assert.equal(videos[0].isLive, false);

  assert.equal(videos[1].videoId, 'NXT1LVgYZ68');
  assert.equal(videos[1].isLive, true);
  assert.equal(videos[1].durationText, 'LIVE');
});

test('parses official YouTube Atom RSS XML into channel videos', () => {
  const nowMs = Date.parse('2026-12-06T12:00:00Z');
  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
      <entry>
        <yt:videoId>AbCdEfGhIjK</yt:videoId>
        <title>South Africa Energy &amp; Logistics Briefing</title>
        <published>2026-12-06T09:00:00Z</published>
        <author><name>SABC News</name></author>
      </entry>
      <entry>
        <yt:videoId>invalid</yt:videoId>
        <title>Should Skip</title>
      </entry>
    </feed>`;

  const items = parseYouTubeChannelRss(
    rssXml,
    { channelId: 'UC8yH-uI81UUtEMDsowQyx1g', name: 'SABC News' },
    5,
    nowMs
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].videoId, 'AbCdEfGhIjK');
  assert.equal(items[0].title, 'South Africa Energy & Logistics Briefing');
  assert.equal(items[0].publishedText, '3h ago');
  assert.equal(items[0].sourceKind, 'channel');
});

test('matches authentic local and regional news channels for countries and points of interest', () => {
  const zafChannels = getNewsChannelsForContext({ iso3: 'ZAF', region: 'Southern Africa', limit: 4 });
  assert.equal(zafChannels[0].name, 'SABC News');
  assert.ok(zafChannels.some((c) => c.name === 'Africanews'));

  const kenChannels = getNewsChannelsForContext({ iso3: 'KEN', region: 'East Africa', limit: 4 });
  assert.ok(kenChannels.some((c) => c.name === 'Citizen TV Kenya'));

  const jpnChannels = getNewsChannelsForContext({ iso3: 'JPN', region: 'Asia', limit: 4 });
  assert.equal(jpnChannels[0].name, 'NHK World-Japan');

  assert.equal(
    buildYouTubeNewsQuery({ areaName: 'Suez Canal & Red Sea', kind: 'corridor' }),
    'Suez Canal & Red Sea shipping trade logistics news'
  );
  assert.equal(
    buildYouTubeNewsQuery({ areaName: 'Kenya', kind: 'country' }),
    'Kenya latest news today'
  );
});

test('clamps draggable mini-player position strictly inside safe viewport bounds', () => {
  const viewport = { width: 1440, height: 900 };
  const panel = { width: 368, height: 340 };

  const clampedTopLeft = clampMiniPlayerPosition({ x: -120, y: -50 }, panel, viewport);
  assert.equal(clampedTopLeft.x, 12);
  assert.equal(clampedTopLeft.y, 68);

  const clampedBottomRight = clampMiniPlayerPosition({ x: 2000, y: 2000 }, panel, viewport);
  assert.equal(clampedBottomRight.x, 1440 - 368 - 12);
  assert.equal(clampedBottomRight.y, 900 - 340 - 12);

  const initial = computeInitialMiniPlayerPosition(viewport, panel, true);
  assert.ok(initial.x >= 12 && initial.x <= 1440 - 368 - 12);
  assert.ok(initial.y >= 68 && initial.y <= 900 - 340 - 12);
});

test('titleMatchesNewsArea matches country names, demonyms, capitals, and ISO3 aliases while rejecting unrelated titles', () => {
  assert.equal(titleMatchesNewsArea('South Africa rand rallies on reform push', 'South Africa', 'ZAF'), true);
  assert.equal(titleMatchesNewsArea('Eskom grid stability update from Johannesburg', 'South Africa', 'ZAF'), true);
  assert.equal(titleMatchesNewsArea('DRC mining corridor investment rises in Kinshasa', 'DR Congo', 'COD'), true);
  assert.equal(titleMatchesNewsArea('Ivory Coast cocoa harvest expands', "Côte d'Ivoire", 'CIV'), true);
  assert.equal(titleMatchesNewsArea('Kenya tech startups raise new round', 'Kenya', 'KEN'), true);
  assert.equal(titleMatchesNewsArea('Tokyo semiconductor export report', 'Kenya', 'KEN'), false);
  assert.equal(titleMatchesNewsArea('Any global headline', 'Global View'), true);
});

test('supports multi-perspective country queries, normalization, classification, and balanced interleaving', () => {
  assert.equal(normalizeYouTubePerspective('tourism'), 'tourism');
  assert.equal(normalizeYouTubePerspective('LEISURE'), 'leisure');
  assert.equal(normalizeYouTubePerspective('unknown'), 'all');
  assert.equal(formatPerspectiveLabel('all'), 'All Perspectives');
  assert.equal(formatPerspectiveLabel('tourism'), 'Tourism');
  assert.equal(formatPerspectiveLabel('social'), 'Social & Life');

  assert.ok(buildYouTubePerspectiveQuery('Kenya', 'tourism').toLowerCase().includes('travel'));
  assert.ok(buildYouTubePerspectiveQuery('Kenya', 'leisure').toLowerCase().includes('culture'));
  assert.ok(buildYouTubePerspectiveQuery('Kenya', 'social').toLowerCase().includes('vlog'));

  const multi = buildMultiPerspectiveQueries('Morocco');
  assert.equal(multi.length, 4);
  assert.deepEqual(
    multi.map((m) => m.perspective),
    ['tourism', 'leisure', 'social', 'news']
  );

  assert.equal(classifyVideoPerspective('48 Hours Safari & Beach Travel Guide in Kenya'), 'tourism');
  assert.equal(classifyVideoPerspective('Street Food & Music Festival Tour in Marrakech'), 'leisure');
  assert.equal(classifyVideoPerspective('Day in the Life Vlog — Viral Lagos Creators'), 'social');
  assert.equal(classifyVideoPerspective('AFCON Football Match Highlights & Stadium Crowd'), 'sports');

  const merged = interleavePerspectiveVideos(
    [
      {
        perspective: 'tourism',
        videos: [
          {
            videoId: 'aaaaaaaaaaa',
            title: 'Travel Guide',
            channelName: 'Traveler',
            channelId: null,
            publishedText: '2d ago',
            durationText: null,
            viewCountText: null,
            thumbnailUrl: '',
            isLive: false,
            sourceKind: 'search',
            perspective: 'tourism',
          },
          {
            videoId: 'bbbbbbbbbbb',
            title: 'Safari Vlog',
            channelName: 'Traveler',
            channelId: null,
            publishedText: '4d ago',
            durationText: null,
            viewCountText: null,
            thumbnailUrl: '',
            isLive: false,
            sourceKind: 'search',
            perspective: 'tourism',
          },
        ],
      },
      {
        perspective: 'leisure',
        videos: [
          {
            videoId: 'ccccccccccc',
            title: 'Street Food',
            channelName: 'Foodie',
            channelId: null,
            publishedText: '1d ago',
            durationText: null,
            viewCountText: null,
            thumbnailUrl: '',
            isLive: false,
            sourceKind: 'search',
            perspective: 'leisure',
          },
        ],
      },
      {
        perspective: 'social',
        videos: [
          {
            videoId: 'ddddddddddd',
            title: 'Daily Life',
            channelName: 'Local Vlog',
            channelId: null,
            publishedText: '3d ago',
            durationText: null,
            viewCountText: null,
            thumbnailUrl: '',
            isLive: false,
            sourceKind: 'search',
            perspective: 'social',
          },
          {
            videoId: 'aaaaaaaaaaa', // duplicate should be skipped
            title: 'Travel Guide Dup',
            channelName: 'Traveler',
            channelId: null,
            publishedText: '2d ago',
            durationText: null,
            viewCountText: null,
            thumbnailUrl: '',
            isLive: false,
            sourceKind: 'search',
            perspective: 'tourism',
          },
        ],
      },
    ],
    10
  );

  assert.deepEqual(
    merged.map((v) => v.videoId),
    ['aaaaaaaaaaa', 'ccccccccccc', 'ddddddddddd', 'bbbbbbbbbbb']
  );
});
