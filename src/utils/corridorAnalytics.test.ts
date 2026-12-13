import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FLOW_CORRIDORS,
  GLOBAL_AIR_ROUTES,
  GLOBAL_INTERNET_CABLES,
  GLOBAL_RAIL_CORRIDORS,
  GLOBAL_SHIPPING_LANES,
  LANDING_AVIATION_ROUTES,
} from '../data/globalFlows';
import {
  GLOBAL_ISLAND_NATION_PINS,
  SMALL_AFRICAN_NATION_PINS,
  computeIslandHorizonAttenuation,
  getSmallNationPinsForRegion,
} from '../data/africaConstants';
import {
  buildDeepLinkSearchParams,
  parseDeepLinkSearchParams,
} from './intelligenceUtils';
import {
  formatTradeBillions,
  getActiveCorridors,
  summarizeActiveCorridors,
} from './corridorAnalytics';

test('all 37 global trade and real-world aviation corridors have valid commodities summing to 100% and positive annual trade values', () => {
  assert.equal(GLOBAL_SHIPPING_LANES.length, 6);
  assert.equal(GLOBAL_AIR_ROUTES.length, 19);
  assert.equal(GLOBAL_RAIL_CORRIDORS.length, 6);
  assert.equal(GLOBAL_INTERNET_CABLES.length, 6);
  assert.equal(ALL_FLOW_CORRIDORS.length, 37);
  assert.ok(LANDING_AVIATION_ROUTES.length >= 5, 'should feature homepage aviation routes');

  for (const corridor of ALL_FLOW_CORRIDORS) {
    assert.ok(corridor.annualTradeValueUsdBillions > 0, `${corridor.id} must have positive trade value`);
    assert.ok(corridor.waypoints.length >= 2, `${corridor.id} must have >= 2 waypoints`);
    assert.ok(corridor.commodities.length >= 2, `${corridor.id} must list commodities`);
    assert.ok(corridor.source.length > 0, `${corridor.id} must cite a public source`);
    const sum = corridor.commodities.reduce((acc, c) => acc + c.sharePct, 0);
    assert.equal(sum, 100, `${corridor.id} commodity shares must sum to 100 (got ${sum})`);
  }

  for (const route of GLOBAL_AIR_ROUTES) {
    assert.ok(route.iataPair && route.iataPair.includes('↔'), `${route.id} must include IATA city pair`);
    assert.ok((route.distanceKm ?? 0) >= 1000, `${route.id} must specify real great-circle distance`);
    assert.ok(route.typicalFlightTime && route.typicalFlightTime.includes('h'), `${route.id} must specify typical flight duration`);
    assert.ok((route.airlines?.length ?? 0) >= 1, `${route.id} must list operating airlines`);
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
  assert.equal(airAndRail.length, 25);
  assert.ok(airAndRail.every((c) => c.kind === 'air' || c.kind === 'rail'));
});

test('summarizeActiveCorridors computes accurate trade totals and commodity categories', () => {
  const summary = summarizeActiveCorridors({
    shippingLanes: true,
    airRoutes: true,
    railCorridors: true,
    internetCables: true,
  });
  assert.equal(summary.totalChannels, 37);
  assert.ok(summary.totalAnnualTradeBillions > 8000);
  assert.equal(summary.byModality.shipping.count, 6);
  assert.equal(summary.byModality.air.count, 19);
  assert.equal(summary.byModality.rail.count, 6);
  assert.equal(summary.byModality.cable.count, 6);

  const catShareSum = summary.topCommodityCategories.reduce((s, c) => s + c.sharePct, 0);
  assert.ok(Math.abs(catShareSum - 100) <= 0.5);
});

test('global island pins and smooth 3D horizon attenuation behave monotonically', () => {
  assert.ok(GLOBAL_ISLAND_NATION_PINS.length > SMALL_AFRICAN_NATION_PINS.length);
  assert.equal(getSmallNationPinsForRegion('global').length, GLOBAL_ISLAND_NATION_PINS.length);
  assert.equal(getSmallNationPinsForRegion('africa').length, SMALL_AFRICAN_NATION_PINS.length);
  assert.ok(getSmallNationPinsForRegion('oceania').length >= 4);

  const center = computeIslandHorizonAttenuation(0.2);
  const midLimb = computeIslandHorizonAttenuation(1.25);
  const nearHorizon = computeIslandHorizonAttenuation(1.48);
  const backSide = computeIslandHorizonAttenuation(Math.PI / 2);

  assert.equal(center.opacity, 1);
  assert.equal(center.scale, 1);
  assert.ok(midLimb.opacity > nearHorizon.opacity && nearHorizon.opacity > 0);
  assert.ok(midLimb.scale > nearHorizon.scale && nearHorizon.scale >= 0.62);
  assert.equal(backSide.opacity, 0);
});

test('deep-link serialization and parsing preserve corridor selection and explicit air=0 toggle', () => {
  const qs = buildDeepLinkSearchParams({
    air: true,
    corridor: 'air-jnb-lhr',
  });
  const parsed = parseDeepLinkSearchParams(`?${qs}`);
  assert.equal(parsed.air, true);
  assert.equal(parsed.corridor, 'air-jnb-lhr');

  const parsedOff = parseDeepLinkSearchParams('?air=0');
  assert.equal(parsedOff.air, false);
});

test('formatTradeBillions formats billions and trillions cleanly', () => {
  assert.equal(formatTradeBillions(640), '$640B / yr');
  assert.equal(formatTradeBillions(1450), '$1.45T / yr');
  assert.equal(formatTradeBillions(0), '$0 / yr');
});
