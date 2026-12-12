import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldOpenAtlas } from './atlasRoute.ts';

test('bare home is the landing page and query deep links open the atlas', () => {
  assert.equal(shouldOpenAtlas('/', ''), false);
  assert.equal(shouldOpenAtlas('/', '?country=COD&tab=ai-trends&metric=population&region=global&projection=3d'), true);
  assert.equal(shouldOpenAtlas('/atlas', ''), true);
  assert.equal(shouldOpenAtlas('/atlas/', '?metric=gdp'), true);
  assert.equal(shouldOpenAtlas('/', '?kid=1&theme=light'), true);
  assert.equal(shouldOpenAtlas('/atlas', '?kid=1&theme=light'), true);
  assert.equal(shouldOpenAtlas('/about', ''), false);
  assert.equal(shouldOpenAtlas('/', '?utm_source=whatsapp&utm_medium=social'), false);
  assert.equal(shouldOpenAtlas('/', '?fbclid=IwAR123456'), false);
  assert.equal(shouldOpenAtlas('/index.html', ''), false);
});
