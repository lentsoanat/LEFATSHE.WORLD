import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ATLAS_OVERLAY_STATE,
  dismissTransientOverlays,
  openTopPopover,
  shouldDimOrYieldSpatialHud,
  toggleLegendPanel,
  toggleMobileSheet,
  toggleStudioPanel,
  toggleWeatherPanel,
} from './atlasPanels';

test('mobile sheets enforce strict single-panel mutual exclusion', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  // Opening Layers on mobile opens the layers sheet
  state = toggleStudioPanel(state, true);
  assert.equal(state.mobileSheet, 'layers');
  assert.equal(state.studioOpen, true);
  assert.equal(state.legendExpanded, false);

  // Opening Legend automatically closes Layers on mobile
  state = toggleLegendPanel(state, true);
  assert.equal(state.mobileSheet, 'legend');
  assert.equal(state.legendExpanded, true);
  assert.equal(state.studioOpen, false);

  // Opening Weather closes Legend on mobile
  state = toggleWeatherPanel(state, true);
  assert.equal(state.mobileSheet, 'weather');
  assert.equal(state.weatherOpen, true);
  assert.equal(state.legendExpanded, false);

  // Opening TopBar region popover on mobile closes Weather sheet
  state = openTopPopover(state, 'region', true);
  assert.equal(state.topPopover, 'region');
  assert.equal(state.mobileSheet, 'none');
  assert.equal(state.weatherOpen, false);

  // Toggling same popover closes it cleanly
  state = openTopPopover(state, 'region', true);
  assert.equal(state.topPopover, 'none');
});

test('desktop allows simultaneous Studio + Legend while keeping TopBar popovers mutually exclusive', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  state = toggleStudioPanel(state, false);
  state = toggleLegendPanel(state, false);
  assert.equal(state.studioOpen, true);
  assert.equal(state.legendExpanded, true);

  state = openTopPopover(state, 'region', false);
  assert.equal(state.topPopover, 'region');
  assert.equal(state.studioOpen, true);

  state = openTopPopover(state, 'display', false);
  assert.equal(state.topPopover, 'display');

  state = dismissTransientOverlays(state, false);
  assert.equal(state.topPopover, 'none');
  assert.equal(state.studioOpen, true);
});

test('toggleMobileSheet switches cleanly between tools, stats, layers, and closes on repeat', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  state = toggleMobileSheet(state, 'stats');
  assert.equal(state.mobileSheet, 'stats');

  state = toggleMobileSheet(state, 'tools');
  assert.equal(state.mobileSheet, 'tools');

  state = toggleMobileSheet(state, 'tools');
  assert.equal(state.mobileSheet, 'none');
});

test('spatial HUD yields on mobile whenever a sheet, drawer, or popover is open', () => {
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: true,
      mobileSheet: 'layers',
      drawerOpen: false,
      topPopover: 'none',
    }),
    true
  );
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: true,
      mobileSheet: 'none',
      drawerOpen: false,
      topPopover: 'none',
    }),
    false
  );
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: false,
      mobileSheet: 'none',
      drawerOpen: true,
      topPopover: 'region',
    }),
    false
  );
});
