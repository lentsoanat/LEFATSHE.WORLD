import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_POST_PATHS,
  clientIpFromHeaders,
  createAiRateLimiter,
  publicCacheHeaders,
  publicCacheSeconds,
} from './httpPolicy.ts';

test('AI limiter blocks the 17th call inside the window and then allows a new window', () => {
  let now = 1_000_000;
  const limiter = createAiRateLimiter({
    windowMs: 10_000,
    maxPerWindow: 2,
    now: () => now,
  });
  assert.equal(limiter.consume('1.2.3.4').ok, true);
  assert.equal(limiter.consume('1.2.3.4').ok, true);
  const blocked = limiter.consume('1.2.3.4');
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSec > 0);
  assert.equal(limiter.consume('9.9.9.9').ok, true);
  now += 10_001;
  assert.equal(limiter.consume('1.2.3.4').ok, true);
});

test('client IP and cache windows stay on public feeds only', () => {
  assert.equal(
    clientIpFromHeaders({ 'x-forwarded-for': '203.0.113.8, 10.0.0.1' }),
    '203.0.113.8'
  );
  assert.equal(publicCacheSeconds('/api/weather-disruptions'), 120);
  const headers = publicCacheHeaders(120);
  assert.match(headers['Cache-Control'], /s-maxage=120/);
  assert.match(headers['Vercel-CDN-Cache-Control'], /s-maxage=120/);
  assert.match(headers['CDN-Cache-Control'], /s-maxage=120/);
  assert.equal(publicCacheSeconds('/api/countries/all'), 6 * 60 * 60);
  assert.equal(publicCacheSeconds('/api/briefing'), 0);
  assert.equal(AI_POST_PATHS.has('/api/ai-intelligence'), false);
  assert.equal(AI_POST_PATHS.has('/api/sector-workforce'), false);
});
