import type { VisualTheme } from '../types/atlas';

export interface CountryFocusStyleInput {
  hasSelection: boolean;
  isSelected: boolean;
  isCompared: boolean;
  isHovered: boolean;
  isInteractive: boolean;
  isSubregionMatch: boolean;
  visualTheme: VisualTheme;
  heatmapEnabled: boolean;
  photorealOverlayOpacity: number;
  baseFill: string;
}

export interface CountryFocusStyleResult {
  fill: string;
  fillOpacity: number;
  strokeOpacity: number;
  isDimmed: boolean;
}

export interface SmallPinFocusOpacityInput {
  hasSelection: boolean;
  isSelected: boolean;
  isCompared: boolean;
  isHovered: boolean;
  isSubregionMatch: boolean;
}

/**
 * Blends a 6-digit hex color toward a deep slate scrim (#020617) so Satellite/Photoreal
 * heatmap countries recede calmly beneath the spotlighted country without SVG filters.
 */
export function blendHexTowardDarkScrim(hex: string, darkWeight: number): string {
  const cleaned = hex.trim();
  const match = /^#([0-9a-fA-F]{6})$/.exec(cleaned);
  if (!match) return `rgba(2, 6, 23, ${Math.max(0.25, Math.min(0.7, darkWeight)).toFixed(2)})`;
  const w = Math.max(0, Math.min(1, darkWeight));
  const raw = parseInt(match[1], 16);
  const r = (raw >> 16) & 255;
  const g = (raw >> 8) & 255;
  const b = raw & 255;
  const targetR = 2;
  const targetG = 6;
  const targetB = 23;
  const nr = Math.round(r * (1 - w) + targetR * w);
  const ng = Math.round(g * (1 - w) + targetG * w);
  const nb = Math.round(b * (1 - w) + targetB * w);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

/**
 * Computes consistent fill, fillOpacity, and strokeOpacity across 2D, 3D, and morph views.
 * When any country is selected, surrounding countries receive a subtle, refined opacity dim
 * so visual attention locks onto the selected country while keeping geography legible.
 */
export function computeCountryFocusStyle(input: CountryFocusStyleInput): CountryFocusStyleResult {
  const {
    hasSelection,
    isSelected,
    isCompared,
    isHovered,
    isInteractive,
    isSubregionMatch,
    visualTheme,
    heatmapEnabled,
    photorealOverlayOpacity,
    baseFill,
  } = input;

  const isPhotoreal = visualTheme === 'photoreal';
  const isLight = visualTheme === 'light';

  // Non-interactive background landmasses (e.g. outside focused continent)
  if (!isInteractive) {
    if (!hasSelection) {
      return {
        fill: baseFill,
        fillOpacity: isPhotoreal ? 1 : isLight ? 0.88 : 0.72,
        strokeOpacity: 1,
        isDimmed: false,
      };
    }

    if (isPhotoreal) {
      return {
        fill: 'rgba(2, 6, 23, 0.44)',
        fillOpacity: 1,
        strokeOpacity: 0.34,
        isDimmed: true,
      };
    }

    return {
      fill: baseFill,
      fillOpacity: isLight ? 0.36 : 0.3,
      strokeOpacity: isLight ? 0.38 : 0.34,
      isDimmed: true,
    };
  }

  // Interactive countries — Photoreal / Satellite theme
  if (isPhotoreal) {
    if (!hasSelection) {
      if (heatmapEnabled) {
        const basePhotoAlpha = isSubregionMatch ? photorealOverlayOpacity : 0.06;
        return {
          fill: baseFill,
          fillOpacity: isHovered ? Math.max(0.24, basePhotoAlpha + 0.12) : basePhotoAlpha,
          strokeOpacity: 1,
          isDimmed: false,
        };
      }
      return {
        fill: baseFill,
        fillOpacity: 1,
        strokeOpacity: 1,
        isDimmed: false,
      };
    }

    if (isSelected) {
      return {
        fill: baseFill,
        fillOpacity: heatmapEnabled ? Math.max(0.36, photorealOverlayOpacity + 0.16) : 1,
        strokeOpacity: 1,
        isDimmed: false,
      };
    }

    if (isCompared) {
      return {
        fill: heatmapEnabled ? baseFill : 'rgba(2, 6, 23, 0.14)',
        fillOpacity: heatmapEnabled ? Math.max(0.24, photorealOverlayOpacity * 0.85) : 1,
        strokeOpacity: 0.88,
        isDimmed: false,
      };
    }

    if (isHovered) {
      return {
        fill: heatmapEnabled ? baseFill : 'rgba(56, 189, 248, 0.16)',
        fillOpacity: heatmapEnabled
          ? Math.max(0.22, (isSubregionMatch ? photorealOverlayOpacity : 0.08) + 0.06)
          : 1,
        strokeOpacity: 0.86,
        isDimmed: false,
      };
    }

    // Surrounding non-selected countries in Satellite mode: subtle dark translucent scrim
    // dims the underlying satellite texture while preserving muted choropleth hint when active.
    if (heatmapEnabled) {
      return {
        fill: isSubregionMatch
          ? blendHexTowardDarkScrim(baseFill, 0.64)
          : 'rgba(2, 6, 23, 0.46)',
        fillOpacity: isSubregionMatch ? Math.max(0.46, Math.min(0.62, photorealOverlayOpacity + 0.18)) : 0.5,
        strokeOpacity: isSubregionMatch ? 0.36 : 0.24,
        isDimmed: true,
      };
    }

    return {
      fill: 'rgba(2, 6, 23, 0.42)',
      fillOpacity: 1,
      strokeOpacity: 0.36,
      isDimmed: true,
    };
  }

  // Interactive countries — Dark and Light cartographic themes
  if (!hasSelection) {
    const defaultFillOpacity = isLight ? 0.9 : 0.92;
    const mutedSubregionOpacity = isLight ? 0.25 : 0.26;
    return {
      fill: baseFill,
      fillOpacity: isSubregionMatch ? (isHovered ? 1 : defaultFillOpacity) : mutedSubregionOpacity,
      strokeOpacity: isSubregionMatch ? 1 : 0.55,
      isDimmed: false,
    };
  }

  if (isSelected) {
    return {
      fill: baseFill,
      fillOpacity: 1,
      strokeOpacity: 1,
      isDimmed: false,
    };
  }

  if (isCompared) {
    return {
      fill: baseFill,
      fillOpacity: isSubregionMatch ? (isLight ? 0.82 : 0.84) : 0.34,
      strokeOpacity: 0.9,
      isDimmed: false,
    };
  }

  if (isHovered) {
    return {
      fill: baseFill,
      fillOpacity: isSubregionMatch ? (isLight ? 0.72 : 0.74) : 0.38,
      strokeOpacity: 0.85,
      isDimmed: false,
    };
  }

  // Surrounding non-selected countries: refined spotlight dimming
  if (!isSubregionMatch) {
    return {
      fill: baseFill,
      fillOpacity: 0.14,
      strokeOpacity: 0.26,
      isDimmed: true,
    };
  }

  return {
    fill: baseFill,
    fillOpacity: isLight ? 0.42 : 0.38,
    strokeOpacity: isLight ? 0.48 : 0.42,
    isDimmed: true,
  };
}

/**
 * Computes opacity for small/island nation pins so non-selected pins recede gently
 * in sync with surrounding country polygons whenever a country is selected.
 */
export function computeSmallPinFocusOpacity(input: SmallPinFocusOpacityInput): number {
  const { hasSelection, isSelected, isCompared, isHovered, isSubregionMatch } = input;
  if (!hasSelection) {
    return isSubregionMatch ? 1 : 0.3;
  }
  if (isSelected) return 1;
  if (isCompared) return 0.88;
  if (isHovered) return 0.85;
  return isSubregionMatch ? 0.38 : 0.16;
}
