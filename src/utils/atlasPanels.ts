/**
 * Pure panel & overlay coordination state machine for desktop and mobile viewports.
 *
 * Design invariants:
 * - On mobile (< 768px), only one sheet/popover can be open at a time so panels
 *   never stack on top of one another or hide close buttons behind HUD toggles.
 * - TopBar popovers ('region' | 'display' | 'search') are mutually exclusive on
 *   every viewport size.
 * - Opening a full-screen modal or country drawer automatically dismisses
 *   competing floating panels on mobile and transient popovers on desktop.
 */

export type TopBarPopoverId = 'none' | 'region' | 'display' | 'search';

export type MobileSheetId =
  | 'none'
  | 'layers'
  | 'legend'
  | 'stats'
  | 'tools'
  | 'weather'
  | 'trade'
  | 'radio';

export interface AtlasOverlayState {
  topPopover: TopBarPopoverId;
  studioOpen: boolean;
  legendExpanded: boolean;
  weatherOpen: boolean;
  mobileSheet: MobileSheetId;
}

export const INITIAL_ATLAS_OVERLAY_STATE: AtlasOverlayState = {
  topPopover: 'none',
  studioOpen: false,
  legendExpanded: false,
  weatherOpen: false,
  mobileSheet: 'none',
};

export function openTopPopover(
  state: AtlasOverlayState,
  popover: Exclude<TopBarPopoverId, 'none'>,
  isMobile: boolean
): AtlasOverlayState {
  const nextPopover: TopBarPopoverId = state.topPopover === popover ? 'none' : popover;
  if (nextPopover === 'none') {
    return { ...state, topPopover: 'none' };
  }
  if (isMobile) {
    return {
      topPopover: nextPopover,
      studioOpen: false,
      legendExpanded: false,
      weatherOpen: false,
      mobileSheet: 'none',
    };
  }
  return {
    ...state,
    topPopover: nextPopover,
  };
}

export function toggleStudioPanel(
  state: AtlasOverlayState,
  isMobile: boolean
): AtlasOverlayState {
  const nextOpen = isMobile ? state.mobileSheet !== 'layers' : !state.studioOpen;
  if (!nextOpen) {
    return {
      ...state,
      studioOpen: false,
      mobileSheet: state.mobileSheet === 'layers' ? 'none' : state.mobileSheet,
    };
  }
  if (isMobile) {
    return {
      topPopover: 'none',
      studioOpen: true,
      legendExpanded: false,
      weatherOpen: false,
      mobileSheet: 'layers',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    studioOpen: true,
  };
}

export function toggleLegendPanel(
  state: AtlasOverlayState,
  isMobile: boolean
): AtlasOverlayState {
  const nextOpen = isMobile ? state.mobileSheet !== 'legend' : !state.legendExpanded;
  if (!nextOpen) {
    return {
      ...state,
      legendExpanded: false,
      mobileSheet: state.mobileSheet === 'legend' ? 'none' : state.mobileSheet,
    };
  }
  if (isMobile) {
    return {
      topPopover: 'none',
      studioOpen: false,
      legendExpanded: true,
      weatherOpen: false,
      mobileSheet: 'legend',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    legendExpanded: true,
  };
}

export function toggleWeatherPanel(
  state: AtlasOverlayState,
  isMobile: boolean
): AtlasOverlayState {
  const nextOpen = isMobile ? state.mobileSheet !== 'weather' : !state.weatherOpen;
  if (!nextOpen) {
    return {
      ...state,
      weatherOpen: false,
      mobileSheet: state.mobileSheet === 'weather' ? 'none' : state.mobileSheet,
    };
  }
  if (isMobile) {
    return {
      topPopover: 'none',
      studioOpen: false,
      legendExpanded: false,
      weatherOpen: true,
      mobileSheet: 'weather',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    weatherOpen: true,
  };
}

export function toggleMobileSheet(
  state: AtlasOverlayState,
  sheet: Exclude<MobileSheetId, 'none'>
): AtlasOverlayState {
  if (state.mobileSheet === sheet) {
    return {
      ...state,
      studioOpen: false,
      legendExpanded: false,
      weatherOpen: false,
      mobileSheet: 'none',
    };
  }
  return {
    topPopover: 'none',
    studioOpen: sheet === 'layers',
    legendExpanded: sheet === 'legend',
    weatherOpen: sheet === 'weather',
    mobileSheet: sheet,
  };
}

export function dismissTransientOverlays(
  state: AtlasOverlayState,
  isMobile: boolean
): AtlasOverlayState {
  if (isMobile) {
    return { ...INITIAL_ATLAS_OVERLAY_STATE };
  }
  return {
    ...state,
    topPopover: 'none',
    mobileSheet: 'none',
  };
}

/**
 * Computes whether a floating right-side spatial control stack should hide or yield
 * so it never collides with an open mobile sheet or full-screen drawer.
 */
export function shouldDimOrYieldSpatialHud(params: {
  isMobile: boolean;
  mobileSheet: MobileSheetId;
  drawerOpen: boolean;
  topPopover: TopBarPopoverId;
}): boolean {
  if (params.isMobile) {
    return (
      params.mobileSheet !== 'none' ||
      params.drawerOpen ||
      params.topPopover !== 'none'
    );
  }
  return false;
}
