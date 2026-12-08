import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blendHexTowardDarkScrim,
  computeCountryFocusStyle,
  computeSmallPinFocusOpacity,
} from './countryFocusStyle';

test('unselected state preserves full default opacity across dark and light themes', () => {
  const dark = computeCountryFocusStyle({
    hasSelection: false,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'dark',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#0EA5E9',
  });
  assert.equal(dark.fillOpacity, 0.92);
  assert.equal(dark.strokeOpacity, 1);
  assert.equal(dark.isDimmed, false);

  const light = computeCountryFocusStyle({
    hasSelection: false,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'light',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#0EA5E9',
  });
  assert.equal(light.fillOpacity, 0.9);
  assert.equal(light.strokeOpacity, 1);
  assert.equal(light.isDimmed, false);
});

test('selecting a country dims surrounding interactive and non-interactive countries while keeping selected crisp', () => {
  const selected = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: true,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'dark',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#10B981',
  });
  assert.equal(selected.fillOpacity, 1);
  assert.equal(selected.strokeOpacity, 1);
  assert.equal(selected.isDimmed, false);

  const neighbor = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'dark',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#0EA5E9',
  });
  assert.equal(neighbor.isDimmed, true);
  assert.ok(neighbor.fillOpacity >= 0.32 && neighbor.fillOpacity <= 0.45);
  assert.ok(neighbor.strokeOpacity < 0.6);

  const backgroundLand = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: false,
    isSubregionMatch: true,
    visualTheme: 'dark',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#111827',
  });
  assert.equal(backgroundLand.isDimmed, true);
  assert.ok(backgroundLand.fillOpacity < 0.4);
});

test('hovering a neighbor or pinning a compared country lifts it above dimmed peers', () => {
  const dimmed = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'light',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#0EA5E9',
  });
  const hovered = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: true,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'light',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#0EA5E9',
  });
  const compared = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: true,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'light',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#0EA5E9',
  });

  assert.ok(hovered.fillOpacity > dimmed.fillOpacity);
  assert.ok(compared.fillOpacity > hovered.fillOpacity);
  assert.equal(hovered.isDimmed, false);
  assert.equal(compared.isDimmed, false);
});

test('photoreal satellite theme applies a dark scrim veil to surrounding countries', () => {
  const photoNeighborNoHeatmap = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'photoreal',
    heatmapEnabled: false,
    photorealOverlayOpacity: 0.32,
    baseFill: 'rgba(0, 0, 0, 0.001)',
  });
  assert.equal(photoNeighborNoHeatmap.isDimmed, true);
  assert.match(photoNeighborNoHeatmap.fill, /^rgba\(2,\s*6,\s*23,/);

  const photoNeighborHeatmap = computeCountryFocusStyle({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isInteractive: true,
    isSubregionMatch: true,
    visualTheme: 'photoreal',
    heatmapEnabled: true,
    photorealOverlayOpacity: 0.32,
    baseFill: '#38BDF8',
  });
  assert.equal(photoNeighborHeatmap.isDimmed, true);
  assert.match(photoNeighborHeatmap.fill, /^rgb\(/);
  assert.ok(photoNeighborHeatmap.fillOpacity >= 0.45);
  assert.equal(blendHexTowardDarkScrim('#FFFFFF', 0.5), 'rgb(129, 131, 139)');
});

test('small nation pins dim proportionally when another country is selected', () => {
  assert.equal(
    computeSmallPinFocusOpacity({
      hasSelection: false,
      isSelected: false,
      isCompared: false,
      isHovered: false,
      isSubregionMatch: true,
    }),
    1
  );
  assert.equal(
    computeSmallPinFocusOpacity({
      hasSelection: true,
      isSelected: true,
      isCompared: false,
      isHovered: false,
      isSubregionMatch: true,
    }),
    1
  );
  const dimmedPin = computeSmallPinFocusOpacity({
    hasSelection: true,
    isSelected: false,
    isCompared: false,
    isHovered: false,
    isSubregionMatch: true,
  });
  assert.ok(dimmedPin >= 0.3 && dimmedPin <= 0.45);
});
