import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FLOW_CORRIDORS,
  GLOBAL_AIR_ROUTES,
  GLOBAL_INTERNET_CABLES,
  GLOBAL_RAIL_CORRIDORS,
  GLOBAL_SHIPPING_LANES,
} from '../data/globalFlows';
import {
  formatTradeBillions,
  getActiveCorridors,
  summarizeActiveCorridors,
} from './corridorAnalytics';

test('all 24 global trade and travel corridors have valid commodities summing to 100% and positive annual trade values', () => {
  assert.equal(ALL_FLOW_CORRIDORS.length, 24);
  assert.equal(GLOBAL_SHIPPING_LANES.length, 6);
  assert.equal(GLOBAL_AIR_ROUTES.length, 6);
  assert.equal(GLOBAL_RAIL_CORRIDORS.length, 6);
  assert.equal(GLOBAL_INTERNET_CABLES.length, 6);

  for (const corridor of ALL_FLOW_CORRIDORS) {
    assert.ok(corridor.annualTradeValueUsdBillions > 0, `${corridor.id} must have positive trade value`);
    assert.ok(corridor.waypoints.length >= 2, `${corridor.id} must have >= 2 waypoints`);
    assert.ok(corridor.commodities.length >= 2, `${corridor.id} must list commodities`);
    assert.ok(corridor.source.length > 0, `${corridor.id} must cite a public source`);
    const sum = corridor.commodities.reduce((acc, c) => acc + c.sharePct, 0);
    assert.equal(sum, 100, `${corridor.id} commodity shares must sum to 100 (got ${sum})`);
  }
});

test('getActiveCorridors filters accurately across all 4 modalities', () => {
  const none = getActiveCorridors({
    shippingLanes: false,
    airRoutes: false,
    railCorridors: false,
    internetCables: false,
  });
  assert.equal(none.length, 0);

  const airAndRail = getActiveCorridors({
    shippingLanes: false,
    airRoutes: true,
    railCorridors: true,
    internetCables: false,
  });
  assert.equal(airAndRail.length, 12);
  assert.ok(airAndRail.every((c) => c.kind === 'air' || c.kind === 'rail'));
});

test('summarizeActiveCorridors computes accurate trade totals and commodity categories', () => {
  const summary = summarizeActiveCorridors({
    shippingLanes: true,
    airRoutes: true,
    railCorridors: true,
    internetCables: true,
  });
  assert.equal(summary.totalChannels, 24);
  assert.ok(summary.totalAnnualTradeBillions > 8000);
  assert.equal(summary.byModality.shipping.count, 6);
  assert.equal(summary.byModality.air.count, 6);
  assert.equal(summary.byModality.rail.count, 6);
  assert.equal(summary.byModality.cable.count, 6);

  const catShareSum = summary.topCommodityCategories.reduce((s, c) => s + c.sharePct, 0);
  assert.ok(Math.abs(catShareSum - 100) <= 0.5);
});

test('formatTradeBillions formats billions and trillions cleanly', () => {
  assert.equal(formatTradeBillions(640), '$640B / yr');
  assert.equal(formatTradeBillions(1450), '$1.45T / yr');
  assert.equal(formatTradeBillions(0), '$0 / yr');
});
