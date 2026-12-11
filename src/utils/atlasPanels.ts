/**
 * Pure panel & overlay coordination state machine and geometric clearance
 * calculators for desktop (>= 1024px), tablet (768-1023px), and mobile (< 768px).
 *
 * Zero-Overlap Design Invariants:
 * 1. Mobile (< 768px): Strict single-overlay rule — at most ONE bottom sheet or
 *    TopBar popover is open at any time. Floating mini-bars stack cleanly with
 *    guaranteed vertical gaps.
 * 2. Desktop & Tablet Left Rail: Studio, Map Gallery, Expanded Legend, and
 *    Expanded Radio List occupy the left vertical rail and are strictly mutually
 *    exclusive so they can never vertically collide on any screen height.
 * 3. Tablet (768-1023px) Cross-Rail: Left-rail expanded panels and Right-rail
 *    expanded panels (Weather / Trade) are also mutually exclusive because narrow
 *    tablet viewports cannot safely host both sidebars simultaneously.
 * 4. Summary Top-5 Leaders Strip: Mutually exclusive with expanded bottom panels
 *    (Legend, Weather, Radio list, Map Gallery) so bottom overlays never collide.
 * 5. Right Spatial Zoom Stack: Yields on mobile when any sheet/drawer/popover is
 *    open, and yields on tablet (< 1024px) whenever CountryDrawer is open.
 */

export type TopBarPopoverId = 'none' | 'region' | 'tools' | 'display' | 'search';

export type MobileSheetId =
  | 'none'
  | 'maps'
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
  mapGalleryOpen: boolean;
  legendExpanded: boolean;
  weatherOpen: boolean;
  summaryLeadersOpen: boolean;
  radioExpanded: boolean;
  mobileSheet: MobileSheetId;
}

export const INITIAL_ATLAS_OVERLAY_STATE: AtlasOverlayState = {
  topPopover: 'none',
  studioOpen: false,
  mapGalleryOpen: false,
  legendExpanded: false,
  weatherOpen: false,
  summaryLeadersOpen: false,
  radioExpanded: false,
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
      ...INITIAL_ATLAS_OVERLAY_STATE,
      topPopover: nextPopover,
    };
  }
  return {
    ...state,
    topPopover: nextPopover,
    mapGalleryOpen: false,
    summaryLeadersOpen: false,
  };
}

export function toggleStudioPanel(
  state: AtlasOverlayState,
  isMobile: boolean,
  isTablet = false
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
      ...INITIAL_ATLAS_OVERLAY_STATE,
      studioOpen: true,
      mobileSheet: 'layers',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    studioOpen: true,
    mapGalleryOpen: false,
    legendExpanded: false,
    radioExpanded: false,
    summaryLeadersOpen: false,
    weatherOpen: isTablet ? false : state.weatherOpen,
  };
}

export function toggleMapGalleryPanel(
  state: AtlasOverlayState,
  isMobile: boolean,
  isTablet = false
): AtlasOverlayState {
  const nextOpen = isMobile ? state.mobileSheet !== 'maps' : !state.mapGalleryOpen;
  if (!nextOpen) {
    return {
      ...state,
      mapGalleryOpen: false,
      mobileSheet: state.mobileSheet === 'maps' ? 'none' : state.mobileSheet,
    };
  }
  if (isMobile) {
    return {
      ...INITIAL_ATLAS_OVERLAY_STATE,
      mapGalleryOpen: true,
      mobileSheet: 'maps',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    studioOpen: false,
    mapGalleryOpen: true,
    legendExpanded: false,
    radioExpanded: false,
    summaryLeadersOpen: false,
    weatherOpen: isTablet ? false : state.weatherOpen,
  };
}

export function toggleLegendPanel(
  state: AtlasOverlayState,
  isMobile: boolean,
  isTablet = false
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
      ...INITIAL_ATLAS_OVERLAY_STATE,
      legendExpanded: true,
      mobileSheet: 'legend',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    studioOpen: false,
    mapGalleryOpen: false,
    legendExpanded: true,
    radioExpanded: false,
    summaryLeadersOpen: false,
    weatherOpen: isTablet ? false : state.weatherOpen,
  };
}

export function toggleWeatherPanel(
  state: AtlasOverlayState,
  isMobile: boolean,
  isTablet = false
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
      ...INITIAL_ATLAS_OVERLAY_STATE,
      weatherOpen: true,
      mobileSheet: 'weather',
    };
  }
  return {
    ...state,
    topPopover: 'none',
    weatherOpen: true,
    summaryLeadersOpen: false,
    studioOpen: isTablet ? false : state.studioOpen,
    mapGalleryOpen: isTablet ? false : state.mapGalleryOpen,
    legendExpanded: isTablet ? false : state.legendExpanded,
    radioExpanded: isTablet ? false : state.radioExpanded,
  };
}

export function toggleSummaryLeaders(
  state: AtlasOverlayState,
  isTablet = false
): AtlasOverlayState {
  const nextOpen = !state.summaryLeadersOpen;
  if (!nextOpen) {
    return { ...state, summaryLeadersOpen: false };
  }
  return {
    ...state,
    topPopover: 'none',
    summaryLeadersOpen: true,
    legendExpanded: false,
    radioExpanded: false,
    weatherOpen: false,
    mapGalleryOpen: false,
    studioOpen: isTablet ? false : state.studioOpen,
  };
}

export function toggleRadioExpanded(
  state: AtlasOverlayState,
  isTablet = false
): AtlasOverlayState {
  const nextOpen = !state.radioExpanded;
  if (!nextOpen) {
    return { ...state, radioExpanded: false };
  }
  return {
    ...state,
    topPopover: 'none',
    radioExpanded: true,
    studioOpen: false,
    mapGalleryOpen: false,
    legendExpanded: false,
    summaryLeadersOpen: false,
    weatherOpen: isTablet ? false : state.weatherOpen,
  };
}

export function toggleMobileSheet(
  state: AtlasOverlayState,
  sheet: Exclude<MobileSheetId, 'none'>
): AtlasOverlayState {
  if (state.mobileSheet === sheet) {
    return { ...INITIAL_ATLAS_OVERLAY_STATE };
  }
  return {
    ...INITIAL_ATLAS_OVERLAY_STATE,
    studioOpen: sheet === 'layers',
    mapGalleryOpen: sheet === 'maps',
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
    mapGalleryOpen: false,
    summaryLeadersOpen: false,
    mobileSheet: 'none',
  };
}

/**
 * Computes whether the floating right-side spatial control stack (2D/3D, zoom, weather)
 * should hide/yield so it never collides with an open mobile sheet, popover, or tablet drawer.
 */
export function shouldDimOrYieldSpatialHud(params: {
  isMobile: boolean;
  isTablet?: boolean;
  mobileSheet: MobileSheetId;
  drawerOpen: boolean;
  topPopover: TopBarPopoverId;
  mapGalleryOpen?: boolean;
  weatherOpen?: boolean;
}): boolean {
  // TopBar's right-aligned Tools & Display menus drop directly over the top-right spatial controls
  if (params.topPopover === 'display' || params.topPopover === 'tools') {
    return true;
  }
  if (params.isMobile) {
    return (
      params.mobileSheet !== 'none' ||
      Boolean(params.mapGalleryOpen) ||
      params.drawerOpen ||
      params.topPopover !== 'none'
    );
  }
  if (params.isTablet) {
    return Boolean(params.drawerOpen || params.mapGalleryOpen || params.weatherOpen);
  }
  return false;
}

export interface DesktopHudClearance {
  /** Bottom offset (px) for panels sitting cleanly above bottom dock + live feed. */
  railBottomPx: number;
  /** Bottom offset (px) for collapsed MapLegend pill when stacked above GlobalRadioTuner. */
  legendBottomPx: number;
  /** Safe max-height CSS calc string for top-left Map Studio (starts at 76px) so it never touches bottom controls. */
  topLeftMaxHeightCss: string;
  /** Safe max-height CSS calc string for top-left MapTypeGallery (starts at 120px) so it never touches bottom controls. */
  mapGalleryMaxHeightCss: string;
  /** Safe max-height CSS calc string for bottom-anchored Legend, Weather & Trade panels. */
  bottomPanelMaxHeightCss: string;
}

/**
 * Computes deterministic, collision-free vertical offsets for desktop & tablet HUD panels.
 */
export function computeDesktopHudClearance(params: {
  bottomDockVisible: boolean;
  liveFeedVisible: boolean;
  summaryLeadersOpen: boolean;
  radioTunerVisible: boolean;
}): DesktopHudClearance {
  const liveFeedH = params.liveFeedVisible ? 40 : 0;
  const dockBlockH = params.bottomDockVisible ? 74 : 0; // 58px bar + 16px margin/gap
  const leadersExtraH = params.bottomDockVisible && params.summaryLeadersOpen ? 116 : 0;

  // Base bottom clearance above bottom chrome (minimum 16px from viewport bottom)
  const railBottomPx = Math.max(16, liveFeedH + dockBlockH + leadersExtraH + 12);

  // When GlobalRadioTuner is visible on the bottom-left (~60px tall), stack MapLegend cleanly above it (+72px)
  const legendBottomPx = params.radioTunerVisible ? railBottomPx + 72 : railBottomPx;

  // Reserve room for bottom-left collapsed legend pill (36px) + 20px breathing room
  const topLeftReserveBottomPx = legendBottomPx + 56;
  // Map Studio starts at 76px (4.75rem)
  const topLeftMaxHeightCss = `calc(100dvh - ${76 + topLeftReserveBottomPx}px)`;
  // MapTypeGallery starts at 120px (7.5rem, directly below Maps/Layers buttons)
  const mapGalleryMaxHeightCss = `calc(100dvh - ${120 + topLeftReserveBottomPx}px)`;

  // Bottom-anchored panels (Legend, Weather, Trade) must stay below TopBar (56px) + top-left trigger bar (52px) + 16px gap
  const bottomPanelMaxHeightCss = `calc(100dvh - ${railBottomPx + 128}px)`;

  return {
    railBottomPx,
    legendBottomPx,
    topLeftMaxHeightCss,
    mapGalleryMaxHeightCss,
    bottomPanelMaxHeightCss,
  };
}

export interface MobileFloatingOffsets {
  dockBottomPx: number;
  radioBarBottomPx: number;
  tradePillBottomPx: number;
  researchPillBottomPx: number;
}

/**
 * Computes non-overlapping stacked bottom offsets for mobile floating mini-bars above MobileCommandDock.
 */
export function computeMobileFloatingOffsets(params: {
  liveFeedVisible: boolean;
  radioVisible: boolean;
  tradeVisible: boolean;
}): MobileFloatingOffsets {
  const dockBottomPx = params.liveFeedVisible ? 46 : 10;
  const dockHeight = 58;
  const baseAboveDock = dockBottomPx + dockHeight + 10;

  const radioBarBottomPx = baseAboveDock;
  const tradePillBottomPx = params.radioVisible ? baseAboveDock + 56 : baseAboveDock;
  const researchPillBottomPx =
    tradePillBottomPx + (params.tradeVisible ? 46 : 0);

  return {
    dockBottomPx,
    radioBarBottomPx,
    tradePillBottomPx,
    researchPillBottomPx,
  };
}
