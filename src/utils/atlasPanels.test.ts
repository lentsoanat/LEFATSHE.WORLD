import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ATLAS_OVERLAY_STATE,
  computeDesktopHudClearance,
  computeMobileFloatingOffsets,
  dismissTransientOverlays,
  openTopPopover,
  shouldDimOrYieldSpatialHud,
  toggleLegendPanel,
  toggleMapGalleryPanel,
  toggleMobileSheet,
  toggleRadioExpanded,
  toggleStudioPanel,
  toggleSummaryLeaders,
  toggleWeatherPanel,
} from './atlasPanels';

test('mobile sheets enforce strict single-panel mutual exclusion including maps', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  state = toggleStudioPanel(state, true);
  assert.equal(state.mobileSheet, 'layers');
  assert.equal(state.studioOpen, true);

  state = toggleMapGalleryPanel(state, true);
  assert.equal(state.mobileSheet, 'maps');
  assert.equal(state.mapGalleryOpen, true);
  assert.equal(state.studioOpen, false);

  state = toggleLegendPanel(state, true);
  assert.equal(state.mobileSheet, 'legend');
  assert.equal(state.legendExpanded, true);
  assert.equal(state.mapGalleryOpen, false);

  state = toggleWeatherPanel(state, true);
  assert.equal(state.mobileSheet, 'weather');
  assert.equal(state.weatherOpen, true);
  assert.equal(state.legendExpanded, false);

  state = openTopPopover(state, 'region', true);
  assert.equal(state.topPopover, 'region');
  assert.equal(state.mobileSheet, 'none');
  assert.equal(state.weatherOpen, false);

  state = openTopPopover(state, 'region', true);
  assert.equal(state.topPopover, 'none');
});

test('desktop enforces zero-overlap mutual exclusion on the left rail while permitting opposite-rail weather on wide screens', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  // Open Studio on desktop
  state = toggleStudioPanel(state, false, false);
  assert.equal(state.studioOpen, true);

  // Opening Legend automatically closes Studio so left-rail panels never vertically overlap
  state = toggleLegendPanel(state, false, false);
  assert.equal(state.legendExpanded, true);
  assert.equal(state.studioOpen, false);

  // Opening Map Gallery closes Legend
  state = toggleMapGalleryPanel(state, false, false);
  assert.equal(state.mapGalleryOpen, true);
  assert.equal(state.legendExpanded, false);

  // Expanding Radio list closes Map Gallery
  state = toggleRadioExpanded(state, false);
  assert.equal(state.radioExpanded, true);
  assert.equal(state.mapGalleryOpen, false);

  // On wide desktop (>= 1024px), Weather (right rail) can coexist with Radio (left rail)
  state = toggleWeatherPanel(state, false, false);
  assert.equal(state.weatherOpen, true);
  assert.equal(state.radioExpanded, true);

  // Opening Summary Top 5 leaders closes Weather & Radio expanded panels so bottom strip never collides
  state = toggleSummaryLeaders(state, false);
  assert.equal(state.summaryLeadersOpen, true);
  assert.equal(state.weatherOpen, false);
  assert.equal(state.radioExpanded, false);

  // Opening TopBar popover closes Summary Top 5 & Map Gallery
  state = openTopPopover(state, 'display', false);
  assert.equal(state.topPopover, 'display');
  assert.equal(state.summaryLeadersOpen, false);

  state = dismissTransientOverlays(state, false);
  assert.equal(state.topPopover, 'none');
});

test('tablet (768-1023px) enforces cross-rail mutual exclusion between left and right expanded panels', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  state = toggleStudioPanel(state, false, true);
  assert.equal(state.studioOpen, true);

  // Opening Weather on tablet closes Studio so left & right panels never crash on 768px width
  state = toggleWeatherPanel(state, false, true);
  assert.equal(state.weatherOpen, true);
  assert.equal(state.studioOpen, false);

  // Opening Map Gallery on tablet closes Weather
  state = toggleMapGalleryPanel(state, false, true);
  assert.equal(state.mapGalleryOpen, true);
  assert.equal(state.weatherOpen, false);
});

test('toggleMobileSheet switches cleanly between tools, stats, maps, layers, and closes on repeat', () => {
  let state = INITIAL_ATLAS_OVERLAY_STATE;

  state = toggleMobileSheet(state, 'stats');
  assert.equal(state.mobileSheet, 'stats');

  state = toggleMobileSheet(state, 'maps');
  assert.equal(state.mobileSheet, 'maps');
  assert.equal(state.mapGalleryOpen, true);

  state = toggleMobileSheet(state, 'tools');
  assert.equal(state.mobileSheet, 'tools');
  assert.equal(state.mapGalleryOpen, false);

  state = toggleMobileSheet(state, 'tools');
  assert.equal(state.mobileSheet, 'none');
});

test('spatial HUD yields on mobile for any overlay, on desktop for Display menu, and on tablet for overlays/drawer', () => {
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
      mapGalleryOpen: true,
    }),
    true
  );
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: false,
      isTablet: false,
      mobileSheet: 'none',
      drawerOpen: false,
      topPopover: 'display',
    }),
    true
  );
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: false,
      isTablet: true,
      mobileSheet: 'none',
      drawerOpen: true,
      topPopover: 'none',
    }),
    true
  );
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: false,
      isTablet: true,
      mobileSheet: 'none',
      drawerOpen: false,
      topPopover: 'none',
      weatherOpen: true,
    }),
    true
  );
  assert.equal(
    shouldDimOrYieldSpatialHud({
      isMobile: false,
      isTablet: false,
      mobileSheet: 'none',
      drawerOpen: true,
      topPopover: 'region',
    }),
    false
  );
});

test('computeDesktopHudClearance guarantees vertical separation above dock, live feed, leaders strip, and radio bar', () => {
  const base = computeDesktopHudClearance({
    bottomDockVisible: true,
    liveFeedVisible: false,
    summaryLeadersOpen: false,
    radioTunerVisible: false,
  });
  const withFeed = computeDesktopHudClearance({
    bottomDockVisible: true,
    liveFeedVisible: true,
    summaryLeadersOpen: false,
    radioTunerVisible: false,
  });
  const withRadio = computeDesktopHudClearance({
    bottomDockVisible: true,
    liveFeedVisible: true,
    summaryLeadersOpen: false,
    radioTunerVisible: true,
  });
  const withLeaders = computeDesktopHudClearance({
    bottomDockVisible: true,
    liveFeedVisible: true,
    summaryLeadersOpen: true,
    radioTunerVisible: false,
  });

  assert.ok(withFeed.railBottomPx >= base.railBottomPx + 40);
  assert.ok(withRadio.legendBottomPx >= withRadio.railBottomPx + 68);
  assert.ok(withLeaders.railBottomPx >= withFeed.railBottomPx + 70);
});

test('computeMobileFloatingOffsets stacks dock, radio bar, trade pill, and research pill with zero overlap', () => {
  const offsets = computeMobileFloatingOffsets({
    liveFeedVisible: true,
    radioVisible: true,
    tradeVisible: true,
  });

  assert.ok(offsets.dockBottomPx >= 44, 'Dock must clear 40px live feed bar');
  assert.ok(offsets.radioBarBottomPx >= offsets.dockBottomPx + 64, 'Radio bar must clear mobile dock');
  assert.ok(offsets.tradePillBottomPx >= offsets.radioBarBottomPx + 50, 'Trade pill must clear radio bar');
  assert.ok(offsets.researchPillBottomPx >= offsets.tradePillBottomPx + 42, 'Research pill must clear trade pill');
});
