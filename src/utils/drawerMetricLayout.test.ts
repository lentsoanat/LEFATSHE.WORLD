import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAWER_METRIC_SLOT_IDS,
  getDrawerMetricSlotId,
  getTabMetricSlotIds,
  resolveCountrySelectionPresentation,
} from './drawerMetricLayout';

test('getDrawerMetricSlotId returns deterministic slots for indices 0..3 and undefined otherwise', () => {
  assert.equal(getDrawerMetricSlotId(0), 'drawer-metric-slot-0');
  assert.equal(getDrawerMetricSlotId(1), 'drawer-metric-slot-1');
  assert.equal(getDrawerMetricSlotId(2), 'drawer-metric-slot-2');
  assert.equal(getDrawerMetricSlotId(3), 'drawer-metric-slot-3');
  assert.equal(getDrawerMetricSlotId(-1), undefined);
  assert.equal(getDrawerMetricSlotId(4), undefined);
  assert.equal(getDrawerMetricSlotId(1.5), undefined);
});

test('getTabMetricSlotIds maps Labor Total Unemployment to Overview Unemployment slot for continuity', () => {
  const overviewSlots = getTabMetricSlotIds('overview');
  const laborSlots = getTabMetricSlotIds('labor');

  assert.equal(overviewSlots.length, 4);
  assert.equal(laborSlots.length, 3);
  assert.equal(laborSlots[0], overviewSlots[3]);
  assert.equal(new Set(laborSlots).size, 3);
});

test('getTabMetricSlotIds provides unique valid slot IDs across every data tab', () => {
  const tabs = [
    'overview',
    'simulator',
    'ai-trends',
    'sectors',
    'human-interest',
    'demographics',
    'macro',
    'labor',
    'dossier',
  ] as const;

  for (const tab of tabs) {
    const slots = getTabMetricSlotIds(tab);
    assert.ok(slots.length >= 3, `expected >= 3 slots for ${tab}`);
    assert.equal(new Set(slots).size, slots.length, `duplicate slots found for ${tab}`);
    for (const id of slots) {
      assert.ok(
        (DRAWER_METRIC_SLOT_IDS as readonly string[]).includes(id),
        `unexpected slot ${id} in ${tab}`
      );
    }
  }
});

test('resolveCountrySelectionPresentation always opens drawer on country/region click and flow only on explicit request', () => {
  assert.equal(resolveCountrySelectionPresentation(), 'drawer');
  assert.equal(resolveCountrySelectionPresentation({}), 'drawer');
  assert.equal(resolveCountrySelectionPresentation({ explicitFlowRequest: false }), 'drawer');
  assert.equal(resolveCountrySelectionPresentation({ explicitFlowRequest: true }), 'flow');
});
