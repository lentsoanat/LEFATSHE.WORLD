import test from 'node:test';
import assert from 'node:assert/strict';
import {
  featureCountryCcn3,
  isPrimaryAtlasFeature,
  resolveAtlasFeatureIdentity,
} from './atlasFeatureIds.ts';

test('Kosovo geometry receives ISO numeric 383 and stays a primary country', () => {
  const identity = resolveAtlasFeatureIdentity('Kosovo', undefined);
  assert.deepEqual(identity, { id: '383' });
  assert.equal(isPrimaryAtlasFeature({ properties: {} }), true);
});

test('Ashmore and Cartier no longer reuse Australia’s numeric id', () => {
  const ashmore = resolveAtlasFeatureIdentity('Ashmore and Cartier Is.', '036');
  const australia = resolveAtlasFeatureIdentity('Australia', '036');
  assert.equal(australia.id, '036');
  assert.equal(ashmore.id === '036', false);
  assert.equal(ashmore.selectCcn3, '036');
  assert.equal(
    featureCountryCcn3({ id: ashmore.id, properties: { selectCcn3: ashmore.selectCcn3 } }),
    '036'
  );
  assert.equal(isPrimaryAtlasFeature({ properties: { selectCcn3: '036' } }), false);
});

test('disputed polygons click through to their parent country', () => {
  assert.equal(resolveAtlasFeatureIdentity('Somaliland', undefined).selectCcn3, '706');
  assert.equal(resolveAtlasFeatureIdentity('N. Cyprus', undefined).selectCcn3, '196');
  assert.equal(resolveAtlasFeatureIdentity('Indian Ocean Ter.', undefined).selectCcn3, '086');
});
