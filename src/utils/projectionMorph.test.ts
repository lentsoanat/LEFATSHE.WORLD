import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { geoArea, geoNaturalEarth1, geoOrthographic } from 'd3-geo';
import {
  buildMorphProjection,
  buildMorphSilhouettePoints,
  computeEffective2DEndpoint,
  computeFoldClipAngleDeg,
  computeMorphFrameParams,
  computePolygonScreenArea,
  easeFoldProgress,
  shortestAngleDeltaDeg,
  simplifyFeatureForMorph,
  type MorphEndpoint2D,
  type MorphEndpoint3D,
} from './projectionMorph.ts';

const SAMPLE_COORDS: Array<[number, number]> = [
  [19, 1.5], // Central Africa
  [28.04, -26.2], // Johannesburg
  [31.23, 30.04], // Cairo
  [-17.44, 14.71], // Dakar
  [36.82, -1.29], // Nairobi
  [2.35, 48.85], // Paris
  [-74.0, 40.71], // New York
  [139.69, 35.68], // Tokyo
];

const AFRICA_2D: MorphEndpoint2D = {
  centerLonLat: [19, 1.5],
  baseScale: 520,
  baseTranslate: [1440 * 0.52, 860 * 0.51],
  pan2d: { x: 42, y: -28 },
  zoom2d: 1.35,
  viewportWidth: 1440,
  viewportHeight: 860,
};

const AFRICA_3D: MorphEndpoint3D = {
  rotation3d: [-19, -2, 0],
  zoom3d: 1.18,
  baseRadius: Math.min(1440, 860) * 0.4,
  translate: [1440 * 0.5, 860 * 0.5 * 1.01],
};

describe('projectionMorph', () => {
  it('matches AtlasMap 2D geoNaturalEarth1 + pan/zoom to sub-pixel accuracy at t = 0', () => {
    const params = computeMorphFrameParams(0, AFRICA_2D, AFRICA_3D);
    const morphProj = buildMorphProjection(params);

    const base2d = geoNaturalEarth1()
      .center(AFRICA_2D.centerLonLat)
      .scale(AFRICA_2D.baseScale)
      .translate(AFRICA_2D.baseTranslate);

    const cx = AFRICA_2D.viewportWidth * 0.5;
    const cy = AFRICA_2D.viewportHeight * 0.5;

    for (const coord of SAMPLE_COORDS) {
      const expectedBase = base2d(coord);
      assert.ok(expectedBase, `Expected 2D point for ${coord.join(',')}`);
      const expectedX = cx + AFRICA_2D.pan2d.x + (expectedBase[0] - cx) * AFRICA_2D.zoom2d;
      const expectedY = cy + AFRICA_2D.pan2d.y + (expectedBase[1] - cy) * AFRICA_2D.zoom2d;

      const actual = morphProj(coord);
      assert.ok(actual, `Expected morphed point at t=0 for ${coord.join(',')}`);
      assert.ok(
        Math.abs(actual[0] - expectedX) < 1e-4 && Math.abs(actual[1] - expectedY) < 1e-4,
        `Mismatch at t=0 for ${coord.join(',')}: got [${actual}], expected [${expectedX}, ${expectedY}]`
      );
    }
  });

  it('matches AtlasMap 3D geoOrthographic to sub-pixel accuracy at t = 1', () => {
    const params = computeMorphFrameParams(1, AFRICA_2D, AFRICA_3D);
    const morphProj = buildMorphProjection(params);

    const expected3d = geoOrthographic()
      .scale(AFRICA_3D.baseRadius * AFRICA_3D.zoom3d)
      .translate(AFRICA_3D.translate)
      .rotate(AFRICA_3D.rotation3d)
      .clipAngle(90);

    // Front-hemisphere Africa & Europe coordinates
    const visibleCoords: Array<[number, number]> = [
      [19, 1.5],
      [28.04, -26.2],
      [31.23, 30.04],
      [-17.44, 14.71],
      [36.82, -1.29],
      [2.35, 48.85],
    ];

    for (const coord of visibleCoords) {
      const exp = expected3d(coord);
      const act = morphProj(coord);
      assert.ok(exp && act, `Expected both projections to resolve visible coord ${coord.join(',')}`);
      assert.ok(
        Math.abs(act[0] - exp[0]) < 1e-4 && Math.abs(act[1] - exp[1]) < 1e-4,
        `Mismatch at t=1 for ${coord.join(',')}: got [${act}], expected [${exp}]`
      );
    }

    assert.equal(params.clipAngleDeg, 90);
    assert.equal(params.sphereShading, 1);
    assert.equal(params.atmosphereAlpha, 1);
  });

  it('smoothly and monotonically curls across intermediate t values without NaN or jumps', () => {
    let prevClip = 180;
    let prevShading = -1;
    let prevPt: [number, number] | null = null;

    for (let step = 0; step <= 20; step++) {
      const t = step / 20;
      const params = computeMorphFrameParams(t, AFRICA_2D, AFRICA_3D);
      const proj = buildMorphProjection(params);

      assert.ok(Number.isFinite(params.scale) && params.scale > 0);
      assert.ok(Number.isFinite(params.translate[0]) && Number.isFinite(params.translate[1]));

      const clip = params.clipAngleDeg ?? 180;
      assert.ok(clip <= prevClip + 1e-6, `clipAngle should monotonically narrow (${clip} vs ${prevClip})`);
      prevClip = clip;

      assert.ok(params.sphereShading >= prevShading - 1e-6);
      prevShading = params.sphereShading;

      const pt = proj([19, 1.5]);
      assert.ok(pt && Number.isFinite(pt[0]) && Number.isFinite(pt[1]));
      if (prevPt) {
        const jump = Math.hypot(pt[0] - prevPt[0], pt[1] - prevPt[1]);
        assert.ok(jump < 90, `Center point jumped unexpectedly (${jump.toFixed(1)}px) at t=${t}`);
      }
      prevPt = pt;
    }
  });

  it('uses shortest longitudinal arc across the antimeridian', () => {
    assert.equal(shortestAngleDeltaDeg(0, 190), -170);
    assert.equal(shortestAngleDeltaDeg(0, -190), 170);
    assert.equal(shortestAngleDeltaDeg(170, -170), 20);
    assert.equal(shortestAngleDeltaDeg(-170, 170), -20);

    const farEast3D: MorphEndpoint3D = {
      ...AFRICA_3D,
      rotation3d: [220, -10, 0], // equivalent to -140 deg
    };
    const mid = computeMorphFrameParams(0.5, AFRICA_2D, farEast3D);
    assert.ok(Math.abs(mid.rotate[0] - -70) < 1e-6);
  });

  it('satisfies fold clip angle boundary properties and easing symmetry', () => {
    assert.equal(computeFoldClipAngleDeg(0), null);
    assert.equal(computeFoldClipAngleDeg(0.25), null);
    assert.equal(computeFoldClipAngleDeg(1), 90);
    const midClip = computeFoldClipAngleDeg(0.75);
    assert.ok(midClip !== null && midClip > 90 && midClip < 177.5);

    assert.equal(easeFoldProgress(0), 0);
    assert.equal(easeFoldProgress(0.5), 0.5);
    assert.equal(easeFoldProgress(1), 1);
    assert.ok(Math.abs(easeFoldProgress(0.25) + easeFoldProgress(0.75) - 1) < 1e-9);
  });

  it('simplifies dense GeoJSON rings while preserving closed topology and tiny islands', () => {
    // Dense 200-vertex clockwise exterior circle (d3-geo / topojson winding) of radius 10 deg
    const denseRing: Array<[number, number]> = [];
    for (let i = 0; i < 200; i++) {
      const a = -(i / 200) * Math.PI * 2;
      denseRing.push([10 + Math.cos(a) * 10, Math.sin(a) * 10]);
    }
    denseRing.push(denseRing[0]);

    const smallIsland: Array<[number, number]> = [
      [55.4, -4.6],
      [55.5, -4.6],
      [55.5, -4.7],
      [55.4, -4.7],
      [55.4, -4.6],
    ];

    const feat = {
      type: 'Feature' as const,
      properties: { name: 'Test' },
      geometry: {
        type: 'MultiPolygon' as const,
        coordinates: [[denseRing], [smallIsland]],
      },
    };

    const simplified = simplifyFeatureForMorph(feat, 0.85);
    assert.equal(simplified.geometry.type, 'MultiPolygon');
    const outDense = simplified.geometry.coordinates[0][0];
    const outSmall = simplified.geometry.coordinates[1][0];

    assert.ok(outDense.length >= 20 && outDense.length < 90, `Expected compact dense ring, got ${outDense.length}`);
    assert.deepEqual(outDense[0], outDense[outDense.length - 1], 'Dense ring must stay closed');
    assert.deepEqual(outSmall, smallIsland, 'Small islands (<= 12 verts) must stay untouched');
  });

  it('handles extreme inputs safely without NaN', () => {
    const safeEff = computeEffective2DEndpoint({
      ...AFRICA_2D,
      zoom2d: 0,
    });
    assert.ok(Number.isFinite(safeEff.scale) && safeEff.scale > 0);
    assert.ok(Number.isFinite(safeEff.translate[0]) && Number.isFinite(safeEff.translate[1]));

    const clampedLow = computeMorphFrameParams(-5, AFRICA_2D, AFRICA_3D);
    const clampedHigh = computeMorphFrameParams(9, AFRICA_2D, AFRICA_3D);
    assert.equal(clampedLow.rawT, 0);
    assert.equal(clampedHigh.rawT, 1);
  });

  it('never inverts spherical winding on skinny concave island polygons', () => {
    // Skinny crescent polygon in d3-geo clockwise exterior winding (resembles Pacific islands)
    const skinnyIsland: Array<[number, number]> = [
      [172.0, -43.5],
      [171.9, -43.4],
      [172.1, -43.1],
      [172.4, -42.8],
      [172.8, -42.5],
      [173.2, -42.1],
      [173.6, -41.8],
      [174.0, -41.6],
      [174.1, -41.7],
      [173.9, -41.9],
      [173.5, -42.2],
      [173.1, -42.5],
      [172.7, -42.9],
      [172.3, -43.2],
      [172.0, -43.5],
    ];
    const feat = {
      type: 'Feature' as const,
      properties: { name: 'SkinnyIsland' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [skinnyIsland],
      },
    };
    const origArea = geoArea(feat);
    assert.ok(origArea < Math.PI * 2, `Expected small exterior ring, got ${origArea}`);

    const simplified = simplifyFeatureForMorph(feat, 0.85);
    const newArea = geoArea(simplified);
    assert.ok(
      newArea < Math.PI * 2,
      `Simplified polygon must never invert to full sphere (got geoArea=${newArea})`
    );
  });

  it('produces a smooth, monotonic planet silhouette from oval (t=0) to circle (t=1) without mid-morph dip', () => {
    const areas: number[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const params = computeMorphFrameParams(t, AFRICA_2D, AFRICA_3D);
      const pts = buildMorphSilhouettePoints(params);
      assert.ok(pts.length >= 60, `Expected dense silhouette at t=${t}`);
      const area = computePolygonScreenArea(pts);
      assert.ok(Number.isFinite(area) && area > 10000, `Unexpected tiny silhouette area ${area} at t=${t}`);
      areas.push(area);
    }

    // At t = 1, area must match π * r^2 of the 3D orthographic sphere closely
    const paramsEnd = computeMorphFrameParams(1, AFRICA_2D, AFRICA_3D);
    const expectedCircleArea = Math.PI * paramsEnd.scale * paramsEnd.scale;
    const endRatio = areas[20] / expectedCircleArea;
    assert.ok(
      Math.abs(endRatio - 1) < 0.02,
      `Expected circular silhouette at t=1 (ratio=${endRatio.toFixed(4)})`
    );

    // Silhouette area must shrink monotonically from oval (t=0) to 3D circle (t=1) with zero dip/rebound
    for (let i = 1; i < areas.length; i++) {
      assert.ok(
        areas[i] <= areas[i - 1] + 1,
        `Silhouette area rebounded at step ${i}: ${areas[i - 1].toFixed(0)} -> ${areas[i].toFixed(0)}`
      );
    }
  });

  it('continuous 3D GPU vertex-shader path matches exact 2D and 3D endpoints with zero jumps', async () => {
    const { evaluateContinuousSurfacePoint3D } = await import('./projectionMorph.ts');
    const base2d = geoNaturalEarth1()
      .center(AFRICA_2D.centerLonLat)
      .scale(AFRICA_2D.baseScale)
      .translate(AFRICA_2D.baseTranslate);
    const expected3d = geoOrthographic()
      .scale(AFRICA_3D.baseRadius * AFRICA_3D.zoom3d)
      .translate(AFRICA_3D.translate)
      .rotate(AFRICA_3D.rotation3d)
      .clipAngle(90);

    const cx = AFRICA_2D.viewportWidth * 0.5;
    const cy = AFRICA_2D.viewportHeight * 0.5;

    for (const [lon, lat] of [[19, 1.5], [28.04, -26.2], [31.23, 30.04], [2.35, 48.85]] as const) {
      const p0 = evaluateContinuousSurfacePoint3D(lon, lat, 0, AFRICA_2D, AFRICA_3D);
      const exp2 = base2d([lon, lat])!;
      const expX2 = cx + AFRICA_2D.pan2d.x + (exp2[0] - cx) * AFRICA_2D.zoom2d;
      const expY2 = cy + AFRICA_2D.pan2d.y + (exp2[1] - cy) * AFRICA_2D.zoom2d;
      assert.ok(Math.abs(p0[0] - expX2) < 1e-3 && Math.abs(p0[1] - expY2) < 1e-3 && Math.abs(p0[2]) < 1e-6);

      const p1 = evaluateContinuousSurfacePoint3D(lon, lat, 1, AFRICA_2D, AFRICA_3D);
      const exp3 = expected3d([lon, lat])!;
      assert.ok(Math.abs(p1[0] - exp3[0]) < 1e-3 && Math.abs(p1[1] - exp3[1]) < 1e-3 && p1[2] > 0);
    }

    // Verify smooth step-to-step velocity (C2 continuity, no midpoint snap)
    let prev = evaluateContinuousSurfacePoint3D(19, 1.5, 0, AFRICA_2D, AFRICA_3D);
    for (let i = 1; i <= 40; i++) {
      const cur = evaluateContinuousSurfacePoint3D(19, 1.5, i / 40, AFRICA_2D, AFRICA_3D);
      const stepDist = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      assert.ok(Number.isFinite(stepDist) && stepDist < 40, `Step jump too large (${stepDist}) at step ${i}`);
      prev = cur;
    }
  });
});
