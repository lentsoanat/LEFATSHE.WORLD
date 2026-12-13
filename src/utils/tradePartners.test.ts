import test from 'node:test';
import assert from 'node:assert/strict';
import { tradePartnersFor } from '../data/tradePartners.ts';

test('trade partner snapshot includes DR Congo and stays keyless', () => {
  const cod = tradePartnersFor('cod');
  assert.equal(cod[0]?.iso3, 'CHN');
  assert.ok(cod.every((row) => row.sharePct > 0 && row.sharePct <= 100));
  assert.equal(tradePartnersFor('XYZ').length, 0);
});
