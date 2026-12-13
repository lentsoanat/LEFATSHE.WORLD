import assert from 'node:assert/strict';
import test from 'node:test';
import { atlasPathToPreviewUrl, rewriteLinkPreviewUrl } from './linkPreview.ts';

test('crawler /atlas URLs keep every query parameter on the preview route', () => {
  assert.equal(
    rewriteLinkPreviewUrl('/atlas?country=COD&theme=dark&tab=sectors', 'Twitterbot/1.0'),
    '/api/preview?country=COD&theme=dark&tab=sectors'
  );
  assert.equal(
    rewriteLinkPreviewUrl('/atlas?country=KEN', 'facebookexternalhit/1.1'),
    '/api/preview?country=KEN'
  );
  assert.equal(
    rewriteLinkPreviewUrl('/atlas?country=EGY', 'Slackbot-LinkExpanding 1.0'),
    '/api/preview?country=EGY'
  );
  assert.equal(rewriteLinkPreviewUrl('/atlas', 'WhatsApp/2.1'), '/api/preview');
});

test('browsers are not rewritten, and non-atlas paths stay put', () => {
  assert.equal(
    rewriteLinkPreviewUrl('/atlas?country=KEN', 'Mozilla/5.0'),
    null
  );
  assert.equal(rewriteLinkPreviewUrl('/api/health', 'Twitterbot/1.0'), null);
  assert.equal(atlasPathToPreviewUrl('/api/preview?country=KEN'), null);
  assert.equal(
    atlasPathToPreviewUrl('/atlas?country=ZAF&metric=gdp'),
    '/api/preview?country=ZAF&metric=gdp'
  );
});
