import { geoBounds } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';

export interface SafeCorridorInputs {
  viewportWidth: number;
  viewportHeight: number;
  /** True when the right-side Country Profile Drawer is open. */
  drawerOpen: boolean;
  /** True when the Country Profile Drawer is in expanded/fullscreen mode. */
  drawerExpanded?: boolean;
  /** True when the floating YouTube screen is visible on the left side. */
  youtubeFloatingOpen: boolean;
  /** Optional measured or known pixel width of the floating YouTube player (default 380). */
  youtubeWidth?: number;
  /** True when the left Map Layers/Controls studio panel is expanded (not collapsed rail). */
  leftHudExpanded?: boolean;
}

export interface SafeFlyoverCorridor {
  /** Safe unobstructed horizontal interval [leftX, rightX] in viewport pixels. */
  leftInset: number;
  rightInset: number;
  topInset: number;
  bottomInset: number;
  safeWidth: number;
  safeHeight: number;
  /** Exact visual center of the unobstructed corridor between YouTube/menu and Country Drawer. */
  safeCenterX: number;
  safeCenterY: number;
  /** Pixel offset from raw viewport center (width/2, height/2) to place the focal country cleanly inside the corridor. */
  offsetX: number;
  offsetY: number;
  /** True when horizontal corridor is constrained enough to tighten flyover orbit amplitude. */
  isConstrained: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes the exact unobstructed screen corridor between left-side overlays
 * (YouTube floating screen / Map Layers menu) and the right-side Country Profile Drawer
 * so a zoomed-in selected country sits cleanly in full view without overlap.
 */
export function computeSafeFlyoverCorridor(inputs: SafeCorridorInputs): SafeFlyoverCorridor {
  const w = Math.max(320, inputs.viewportWidth);
  const h = Math.max(320, inputs.viewportHeight);
  const isMobile = w < 768;

  if (isMobile) {
    // On mobile, CountryDrawer is a bottom/full sheet; keep top half cleanly centered
    const topInset = 64;
    const bottomInset = inputs.drawerOpen ? Math.round(h * 0.48) : 84;
    const safeHeight = Math.max(180, h - topInset - bottomInset);
    const safeCenterX = w * 0.5;
    const safeCenterY = topInset + safeHeight * 0.5;
    return {
      leftInset: 16,
      rightInset: 16,
      topInset,
      bottomInset,
      safeWidth: Math.max(200, w - 32),
      safeHeight,
      safeCenterX,
      safeCenterY,
      offsetX: 0,
      offsetY: safeCenterY - h * 0.5,
      isConstrained: true,
    };
  }

  // Right inset: CountryDrawer is lg:w-[600px] + 12px margin (= 612px), sm:w-[520px] + 12px (= 532px)
  let rightInset = 64; // Right zoom/compass HUD rail when drawer is closed
  if (inputs.drawerOpen) {
    if (inputs.drawerExpanded) {
      rightInset = Math.min(w * 0.62, 680);
    } else {
      rightInset = w >= 1024 ? 616 : 536;
    }
  }

  // Left inset: Floating YouTube screen (~380px + 16px margin) or expanded Map Layers studio (~300px) or collapsed rail (~68px)
  const ytWidth = inputs.youtubeWidth ?? 380;
  let leftInset = 68;
  if (inputs.leftHudExpanded) {
    leftInset = Math.max(leftInset, 304);
  }
  if (inputs.youtubeFloatingOpen) {
    leftInset = Math.max(leftInset, ytWidth + 24);
  }

  // Ensure a sane minimum corridor width even on narrow desktop windows (e.g., 1024px with both panels open)
  const minCorridor = 220;
  if (w - leftInset - rightInset < minCorridor) {
    // Prioritize staying clear of the Country Drawer (which is full-height) while giving YouTube breathing room
    const availableLeft = Math.max(48, w - rightInset - minCorridor);
    leftInset = Math.min(leftInset, availableLeft);
  }

  const topInset = 68;
  const bottomInset = 68;
  const safeWidth = Math.max(160, w - leftInset - rightInset);
  const safeHeight = Math.max(200, h - topInset - bottomInset);

  const safeCenterX = leftInset + safeWidth * 0.5;
  const safeCenterY = topInset + safeHeight * 0.5;

  return {
    leftInset,
    rightInset,
    topInset,
    bottomInset,
    safeWidth,
    safeHeight,
    safeCenterX,
    safeCenterY,
    offsetX: safeCenterX - w * 0.5,
    offsetY: safeCenterY - h * 0.5,
    isConstrained: safeWidth < 560,
  };
}

/**
 * Estimates the angular diameter (in degrees) of a country GeoJSON feature,
 * robustly handling antimeridian-crossing countries (like Russia, Fiji, USA).
 */
export function estimateCountryAngularSpanDeg(feature: Feature<Geometry> | null): number {
  if (!feature) return 10;
  try {
    const [[minLon, minLat], [maxLon, maxLat]] = geoBounds(feature);
    if (
      !Number.isFinite(minLon) ||
      !Number.isFinite(maxLon) ||
      !Number.isFinite(minLat) ||
      !Number.isFinite(maxLat)
    ) {
      return 10;
    }
    let dLon = maxLon - minLon;
    // Antimeridian wrap guard (e.g., Russia/Fiji/USA spans > 180 deg raw)
    if (dLon > 180) {
      dLon = Math.max(12, 360 - dLon);
    }
    const midLatRad = (((minLat + maxLat) * 0.5) * Math.PI) / 180;
    const effectiveLon = Math.max(1, dLon * Math.max(0.3, Math.cos(midLatRad)));
    const dLat = Math.max(1, maxLat - minLat);
    return clamp(Math.max(effectiveLon, dLat), 1.5, 65);
  } catch {
    return 10;
  }
}

/**
 * Computes an ideal 3D orthographic globe zoom so the selected country fits cleanly
 * inside the unobstructed safe corridor (~44% of corridor min dimension) with dramatic close-up detail.
 */
export function computeCountryFlyoverZoom3D(params: {
  feature: Feature<Geometry> | null;
  corridor: SafeFlyoverCorridor;
  baseRadius: number;
}): number {
  const { feature, corridor, baseRadius } = params;
  const spanDeg = estimateCountryAngularSpanDeg(feature);
  const spanRad = (spanDeg * Math.PI) / 180;
  // On an orthographic globe of pixel radius R, a country of angular span s spans ~ R * sin(s)
  const chordFactor = Math.max(0.035, Math.sin(Math.min(Math.PI * 0.45, spanRad)));
  const targetPx = Math.min(corridor.safeWidth, corridor.safeHeight) * 0.46;
  const idealRadius = targetPx / chordFactor;
  const idealZoom = idealRadius / Math.max(80, baseRadius);
  return clamp(idealZoom, 1.55, 3.1);
}

/**
 * Computes an ideal 2D zoom so the selected country fills ~46% of the safe corridor cleanly.
 */
export function computeCountryFlyoverZoom2D(params: {
  feature: Feature<Geometry> | null;
  corridor: SafeFlyoverCorridor;
  baseScale2d: number;
}): number {
  const { feature, corridor, baseScale2d } = params;
  const spanDeg = estimateCountryAngularSpanDeg(feature);
  const spanRad = (spanDeg * Math.PI) / 180;
  const targetPx = Math.min(corridor.safeWidth, corridor.safeHeight) * 0.46;
  const idealScale = targetPx / Math.max(0.03, spanRad);
  const idealZoom = idealScale / Math.max(60, baseScale2d);
  return clamp(idealZoom, 1.75, 4.6);
}
