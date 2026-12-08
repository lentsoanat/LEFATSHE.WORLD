import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Feature, Polygon } from 'geojson';
import {
  computeCountryFlyoverZoom2D,
  computeCountryFlyoverZoom3D,
  computeSafeFlyoverCorridor,
  estimateCountryAngularSpanDeg,
} from './flyoverFraming.ts';

function rectCountry(lon0: number, lat0: number, lon1: number, lat1: number): Feature<Polygon> {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [lon0, lat0],
        [lon0, lat1],
        [lon1, lat1],
        [lon1, lat0],
        [lon0, lat0],
      ]],
    },
  };
}

describe('flyoverFraming', () => {
  it('centers the selected country cleanly in the open corridor between YouTube and Country Drawer', () => {
    const corridor = computeSafeFlyoverCorridor({
      viewportWidth: 1440,
      viewportHeight: 900,
      drawerOpen: true,
      youtubeFloatingOpen: true,
      youtubeWidth: 380,
      leftHudExpanded: false,
    });

    // Left edge clears floating YouTube (380 + 24 = 404); right edge clears lg drawer (616 -> x=824)
    assert.ok(corridor.leftInset >= 400);
    assert.ok(corridor.rightInset >= 600);
    assert.ok(corridor.safeCenterX > corridor.leftInset + 100);
    assert.ok(corridor.safeCenterX < 1440 - corridor.rightInset - 100);
    // Offset shifts left of viewport midpoint (720) so drawer never overlaps country
    assert.ok(corridor.offsetX < -50 && corridor.offsetX > -160);
    assert.equal(corridor.isConstrained, true);
  });

  it('shifts further left when Country Drawer is open and YouTube is closed', () => {
    const noYt = computeSafeFlyoverCorridor({
      viewportWidth: 1440,
      viewportHeight: 900,
      drawerOpen: true,
      youtubeFloatingOpen: false,
    });
    assert.ok(noYt.safeWidth > 700);
    assert.ok(noYt.safeCenterX < 500, `Expected center well left of drawer, got ${noYt.safeCenterX}`);
    assert.ok(noYt.offsetX < -220);
  });

  it('keeps viewport centered when neither drawer nor YouTube is open', () => {
    const open = computeSafeFlyoverCorridor({
      viewportWidth: 1440,
      viewportHeight: 900,
      drawerOpen: false,
      youtubeFloatingOpen: false,
    });
    assert.ok(Math.abs(open.offsetX) < 10);
    assert.equal(open.isConstrained, false);
  });

  it('computes tighter zoom for smaller countries (Kenya) than huge countries (Brazil)', () => {
    const corridor = computeSafeFlyoverCorridor({
      viewportWidth: 1440,
      viewportHeight: 900,
      drawerOpen: true,
      youtubeFloatingOpen: true,
    });

    const kenya = rectCountry(34, -4.6, 41.9, 5.0); // ~9.6 deg span
    const brazil = rectCountry(-73.9, -33.7, -34.8, 5.2); // ~39 deg span

    const kenyaSpan = estimateCountryAngularSpanDeg(kenya);
    const brazilSpan = estimateCountryAngularSpanDeg(brazil);
    assert.ok(kenyaSpan < 12 && kenyaSpan > 7);
    assert.ok(brazilSpan > 30);

    const z3dKenya = computeCountryFlyoverZoom3D({
      feature: kenya,
      corridor,
      baseRadius: 360,
    });
    const z3dBrazil = computeCountryFlyoverZoom3D({
      feature: brazil,
      corridor,
      baseRadius: 360,
    });
    assert.ok(z3dKenya > z3dBrazil, `Expected Kenya zoom (${z3dKenya}) > Brazil zoom (${z3dBrazil})`);
    assert.ok(z3dKenya >= 1.8 && z3dKenya <= 3.1);

    const z2dKenya = computeCountryFlyoverZoom2D({
      feature: kenya,
      corridor,
      baseScale2d: 266,
    });
    assert.ok(z2dKenya >= 1.75 && z2dKenya <= 4.6);
  });
});
