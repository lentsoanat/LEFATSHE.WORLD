import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { geoDistance, type GeoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import type {
  ChoroplethMetricKey,
  CountryMetadata,
  CountryOverviewMetrics,
  MapTypeId,
  MapTypeSubOptions,
  ProjectionMode,
  VisualTheme,
} from '../types/atlas';
import type { WorldFeatureProperties } from '../services/dataService';
import { ALL_FLOW_CORRIDORS } from '../data/globalFlows';
import {
  AERONAUTICAL_WAYPOINTS,
  BATHYMETRIC_FEATURES,
  DASYMETRIC_UNINHABITED_MASKS,
  MAJOR_RIVERS,
  MAJOR_WORLD_CAPITALS,
  MOUNTAIN_PEAKS,
  NAUTICAL_BUOYS_AND_HAZARDS,
  PHYSICAL_MOUNTAIN_RIDGES,
  SYNOPTIC_WEATHER_DATA,
  TECTONIC_FAULT_LINES,
  TOPOGRAPHIC_HIGHLANDS,
  TRANSCONTINENTAL_HIGHWAYS,
  TRANSIT_SCHEMATIC_NETWORK,
  WORLD_OCEAN_LABELS,
  computeCartogramScaleFactor,
  computeDotDensityCount,
  computeProportionalRadius,
  formatLiveUtcClock,
  formatUtcOffsetLabel,
  generateCountryDensityDots,
  generateIsolineContours,
  getHistoricalRoutesAndSites,
  getMetricNumericValue,
  makeOrganicGeoRing,
  type GeoPolyline,
} from '../utils/mapTypeEngine';

interface MapTypeOverlayLayerProps {
  activeMapType: MapTypeId;
  subOptions: MapTypeSubOptions;
  activeMetric: ChoroplethMetricKey;
  projectionMode: ProjectionMode;
  projection: GeoProjection;
  pathGenerator: GeoPath<unknown, GeoPermissibleObjects>;
  rotation3d: [number, number, number];
  zoomScale: number;
  visualTheme: VisualTheme;
  countries: CountryMetadata[];
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  worldFeatures: Feature<Geometry, WorldFeatureProperties>[];
  selectedIso3: string | null;
}

function isCoordVisible(
  lonLat: [number, number],
  projectionMode: ProjectionMode,
  rotation3d: [number, number, number]
): boolean {
  if (projectionMode !== '3d') return true;
  const center: [number, number] = [-rotation3d[0], -rotation3d[1]];
  return geoDistance(lonLat, center) < Math.PI * 0.485;
}

function makeMeridianBandPolygon(lonMin: number, lonMax: number): GeoJSON.Polygon {
  // Clockwise ring in (lon, lat) for d3-geo spherical interior
  const lMin = Math.max(-179.5, Math.min(179.5, lonMin));
  const lMax = Math.max(-179.5, Math.min(179.5, lonMax));
  const ring: Array<[number, number]> = [];
  for (let lat = -76; lat <= 76; lat += 19) ring.push([lMin, lat]);
  for (let lat = 76; lat >= -76; lat -= 19) ring.push([lMax, lat]);
  ring.push([lMin, -76]);
  return { type: 'Polygon', coordinates: [ring] };
}

function lineToGeoJson(coords: Array<[number, number]>): GeoJSON.LineString {
  return { type: 'LineString', coordinates: coords };
}

function ringToGeoJson(ring: Array<[number, number]>): GeoJSON.Polygon {
  return { type: 'Polygon', coordinates: [ring] };
}

function makeStarPoints(outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    pts.push(`${(Math.cos(angle) * r).toFixed(2)},${(Math.sin(angle) * r).toFixed(2)}`);
  }
  return pts.join(' ');
}

/**
 * Renders cartographically realistic, high-craft vector overlays for all 27 Map Types directly in
 * the active D3 projection (supporting both 2D flat atlas and 3D orthographic globe at 60fps).
 */
export function MapTypeOverlayLayer({
  activeMapType,
  subOptions,
  activeMetric,
  projectionMode,
  projection,
  pathGenerator,
  rotation3d,
  zoomScale,
  visualTheme,
  countries,
  overviewByIso3,
  selectedIso3,
}: MapTypeOverlayLayerProps) {
  const isLight = visualTheme === 'light';
  const invZ = Math.max(0.32, Math.min(1.15, 1 / Math.sqrt(Math.max(0.5, zoomScale))));
  const labelStroke = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(2,6,23,0.9)';
  const labelFill = isLight ? '#0F172A' : '#F8FAFC';

  // Live minute tick only while Time Zone Map is active
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    if (activeMapType !== 'time-zone') return;
    setClockNow(new Date());
    const id = window.setInterval(() => setClockNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, [activeMapType]);

  // Pre-compute metric statistics for Data/Thematic modes
  const metricStats = useMemo(() => {
    if (
      activeMapType !== 'dot-density' &&
      activeMapType !== 'proportional-symbol' &&
      activeMapType !== 'heat-map' &&
      activeMapType !== 'cartogram'
    ) {
      return { maxVal: 1, medianVal: 1, items: [] as Array<{ country: CountryMetadata; val: number }> };
    }
    const items: Array<{ country: CountryMetadata; val: number }> = [];
    let maxVal = 0;
    for (const c of countries) {
      if (!c.latlng) continue;
      const v = getMetricNumericValue(overviewByIso3[c.cca3], activeMetric);
      if (v !== null && Number.isFinite(v) && v > 0) {
        items.push({ country: c, val: v });
        if (v > maxVal) maxVal = v;
      }
    }
    items.sort((a, b) => b.val - a.val);
    const sortedVals = items.map((x) => x.val).sort((a, b) => a - b);
    const medianVal = sortedVals[Math.floor(sortedVals.length / 2)] ?? 1;
    return { maxVal: maxVal || 1, medianVal: medianVal || 1, items };
  }, [activeMapType, activeMetric, countries, overviewByIso3]);

  // Pre-compute deterministic density dots once per metric
  const dotDensityPoints = useMemo(() => {
    if (activeMapType !== 'dot-density') return [];
    const pts: Array<{ key: string; coord: [number, number] }> = [];
    for (const { country, val } of metricStats.items) {
      if (!country.latlng) continue;
      const count = computeDotDensityCount(val, metricStats.maxVal, 24);
      const coords = generateCountryDensityDots(
        country.cca3,
        country.latlng[1],
        country.latlng[0],
        country.areaKm2,
        count
      );
      coords.forEach((coord, idx) => {
        pts.push({ key: `${country.cca3}-${idx}`, coord });
      });
    }
    return pts;
  }, [activeMapType, metricStats]);

  // Pre-compute Dorling/Demers proportional-area Cartogram tiles
  const cartogramTiles = useMemo(() => {
    if (activeMapType !== 'cartogram') return [];
    return metricStats.items
      .filter((item) => Boolean(item.country.latlng))
      .slice(0, 140)
      .map(({ country, val }) => {
        const scale = computeCartogramScaleFactor(val, metricStats.medianVal);
        const side = Math.max(7, Math.min(42, 14 * scale));
        const color =
          scale >= 1.25
            ? '#8B5CF6'
            : scale >= 0.88
              ? '#0EA5E9'
              : '#64748B';
        return {
          iso3: country.cca3,
          lat: country.latlng![0],
          lon: country.latlng![1],
          side,
          scale,
          color,
        };
      });
  }, [activeMapType, metricStats]);

  const projectVisible = (lon: number, lat: number): [number, number] | null => {
    if (!isCoordVisible([lon, lat], projectionMode, rotation3d)) return null;
    const pt = projection([lon, lat]);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return null;
    return pt;
  };

  const renderPolylines = (lines: GeoPolyline[], opacity = 0.9) =>
    lines.map((line) => {
      const d = pathGenerator(lineToGeoJson(line.coords));
      if (!d) return null;
      return (
        <path
          key={line.id}
          d={d}
          fill="none"
          stroke={line.color}
          strokeWidth={line.width * invZ}
          strokeDasharray={line.dashed ? `${5 * invZ} ${3.5 * invZ}` : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={opacity}
        />
      );
    });

  /** Classic italic serif ocean labels for realistic atlas character */
  const renderOceanNames = (fillColor: string, opacity = 0.56) =>
    WORLD_OCEAN_LABELS.map((oc) => {
      const pt = projectVisible(oc.lon, oc.lat);
      if (!pt) return null;
      return (
        <text
          key={oc.id}
          x={pt[0]}
          y={pt[1]}
          textAnchor="middle"
          fontSize={8.4 * invZ}
          fontFamily="Georgia, 'Times New Roman', serif"
          fontStyle="italic"
          fontWeight="600"
          letterSpacing={2.2 * invZ}
          fill={fillColor}
          opacity={opacity}
        >
          {oc.label}
        </text>
      );
    });

  /** Authentic 8-point cartographic compass rose (used on Nautical & Historical maps) */
  const renderCompassRose = (
    key: string,
    lon: number,
    lat: number,
    radius: number,
    strokeColor: string,
    accentColor: string,
    withRhumbLines = false
  ) => {
    const pt = projectVisible(lon, lat);
    if (!pt) return null;
    const r = radius * invZ;
    const inner = r * 0.24;
    const diag = r * 0.62;
    return (
      <g key={key} transform={`translate(${pt[0]}, ${pt[1]})`} opacity={0.82}>
        {/* Optional antique portolan rhumb rays */}
        {withRhumbLines &&
          Array.from({ length: 16 }).map((_, idx) => {
            const ang = (idx * Math.PI) / 8;
            const len = r * 8.5;
            return (
              <line
                key={idx}
                x1={0}
                y1={0}
                x2={Math.cos(ang) * len}
                y2={Math.sin(ang) * len}
                stroke={strokeColor}
                strokeWidth={0.45 * invZ}
                opacity={0.22}
              />
            );
          })}
        <circle r={r * 1.15} fill="none" stroke={strokeColor} strokeWidth={0.75 * invZ} opacity={0.65} />
        <circle r={r * 0.92} fill="none" stroke={strokeColor} strokeWidth={0.5 * invZ} strokeDasharray={`${2 * invZ} ${2 * invZ}`} opacity={0.55} />
        {/* Minor diagonal star points */}
        <polygon
          points={`0,${-diag * 0.35} ${diag * 0.7},${-diag * 0.7} ${diag * 0.35},0 ${diag * 0.7},${diag * 0.7} 0,${diag * 0.35} ${-diag * 0.7},${diag * 0.7} ${-diag * 0.35},0 ${-diag * 0.7},${-diag * 0.7}`}
          fill={strokeColor}
          fillOpacity={0.24}
          stroke={strokeColor}
          strokeWidth={0.6 * invZ}
        />
        {/* Cardinal N/E/S/W main points */}
        <polygon points={`0,${-r} ${inner},0 0,${r} ${-inner},0`} fill={strokeColor} fillOpacity={0.25} stroke={strokeColor} strokeWidth={0.75 * invZ} />
        <polygon points={`${-r},0 0,${-inner} ${r},0 0,${inner}`} fill={strokeColor} fillOpacity={0.25} stroke={strokeColor} strokeWidth={0.75 * invZ} />
        {/* North needle accent */}
        <polygon points={`0,${-r} ${inner * 0.85},0 0,0`} fill={accentColor} />
        <circle r={inner * 0.45} fill={accentColor} stroke={strokeColor} strokeWidth={0.6 * invZ} />
        <text
          y={-r * 1.32}
          textAnchor="middle"
          fontSize={7.2 * invZ}
          fontFamily="Georgia, serif"
          fontWeight="700"
          fill={accentColor}
        >
          N
        </text>
      </g>
    );
  };

  /** Draws triangles (cold front / subduction teeth) or semicircles (warm front) along a geographic path */
  const renderOrientedEdgeSymbols = (
    keyPrefix: string,
    coords: Array<[number, number]>,
    shape: 'triangle' | 'semicircle' | 'perp-tick',
    color: string,
    sizePx = 5.2,
    flipSide = 1
  ) => {
    const elements: ReactElement[] = [];
    for (let i = 0; i < coords.length - 1; i++) {
      const a = projectVisible(coords[i][0], coords[i][1]);
      const b = projectVisible(coords[i + 1][0], coords[i + 1][1]);
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const segLen = Math.hypot(dx, dy);
      if (segLen < 8 * invZ) continue;
      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const count = Math.max(1, Math.min(4, Math.floor(segLen / (20 * invZ))));
      for (let k = 1; k <= count; k++) {
        const t = k / (count + 1);
        const mx = a[0] + dx * t;
        const my = a[1] + dy * t;
        const sz = sizePx * invZ;
        if (shape === 'triangle') {
          elements.push(
            <polygon
              key={`${keyPrefix}-${i}-${k}`}
              points={`${-sz * 0.65},0 ${sz * 0.65},0 0,${-sz * 1.15 * flipSide}`}
              fill={color}
              transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}
            />
          );
        } else if (shape === 'semicircle') {
          const r = sz * 0.72;
          elements.push(
            <path
              key={`${keyPrefix}-${i}-${k}`}
              d={`M ${-r} 0 A ${r} ${r} 0 0 ${flipSide > 0 ? 1 : 0} ${r} 0 Z`}
              fill={color}
              transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}
            />
          );
        } else {
          // Seafloor fracture-zone perpendicular tick
          elements.push(
            <line
              key={`${keyPrefix}-${i}-${k}`}
              x1={0}
              y1={-sz * 1.1}
              x2={0}
              y2={sz * 1.1}
              stroke={color}
              strokeWidth={0.9 * invZ}
              opacity={0.75}
              transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}
            />
          );
        }
      }
    }
    return elements;
  };

  // 1. Political World Map — Classic star-in-circle national capitals, megacities & ocean names
  if (activeMapType === 'political') {
    const starPts = makeStarPoints(3.2 * invZ, 1.45 * invZ);
    return (
      <g className="pointer-events-none" data-map-overlay="political">
        {renderOceanNames(isLight ? '#2C5E8A' : '#7DB5E8', isLight ? 0.55 : 0.45)}
        {MAJOR_WORLD_CAPITALS.map((cap) => {
          const pt = projectVisible(cap.lon, cap.lat);
          if (!pt) return null;
          const isCapital = cap.kind === 'capital';
          return (
            <g key={cap.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              {isCapital ? (
                <>
                  <circle
                    r={4.2 * invZ}
                    fill={isLight ? '#FEF3C7' : '#78350F'}
                    stroke={isLight ? '#B45309' : '#FBBF24'}
                    strokeWidth={0.95 * invZ}
                  />
                  <polygon points={starPts} fill={isLight ? '#D97706' : '#FDE047'} />
                </>
              ) : (
                <>
                  <circle
                    r={3.2 * invZ}
                    fill={isLight ? '#FFFFFF' : '#0F172A'}
                    stroke="#0284C7"
                    strokeWidth={1.15 * invZ}
                  />
                  <circle r={1.25 * invZ} fill="#0284C7" />
                </>
              )}
              <text
                x={6 * invZ}
                y={3 * invZ}
                fontSize={(isCapital ? 9.1 : 8.5) * invZ}
                fontWeight={isCapital ? '700' : '600'}
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.5 * invZ}
                paintOrder="stroke"
              >
                {cap.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 2. Physical Terrain Map — Shaded mountain ridges, double-cased rivers, classic serif landforms & oceans
  if (activeMapType === 'physical') {
    const landforms = [
      { id: 'lf-sahara', label: 'SAHARA DESERT', lon: 11, lat: 23.5, color: '#FEF08A' },
      { id: 'lf-himalaya', label: 'HIMALAYAS', lon: 84, lat: 29.5, color: '#F8FAFC' },
      { id: 'lf-andes', label: 'ANDES MOUNTAINS', lon: -70, lat: -18, color: '#F8FAFC' },
      { id: 'lf-rockies', label: 'ROCKY MOUNTAINS', lon: -111, lat: 46, color: '#F8FAFC' },
      { id: 'lf-amazon', label: 'AMAZON BASIN', lon: -62, lat: -4, color: '#BBF7D0' },
      { id: 'lf-congo', label: 'CONGO BASIN', lon: 22, lat: -1, color: '#BBF7D0' },
      { id: 'lf-gobi', label: 'GOBI DESERT', lon: 103, lat: 42.5, color: '#FEF08A' },
      { id: 'lf-outback', label: 'GREAT VICTORIA DESERT', lon: 129, lat: -26, color: '#FEF08A' },
      { id: 'lf-kalahari', label: 'KALAHARI', lon: 21.5, lat: -23.5, color: '#FEF08A' },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="physical">
        {renderOceanNames(isLight ? '#1D5882' : '#7BC2E8', isLight ? 0.56 : 0.44)}

        {/* Shaded Mountain Range Relief Chains (NW sunlight highlight + SE shadow ridge) */}
        {PHYSICAL_MOUNTAIN_RIDGES.map((ridge) => {
          const d = pathGenerator(lineToGeoJson(ridge.coords));
          if (!d) return null;
          return (
            <g key={ridge.id}>
              <path
                d={d}
                fill="none"
                stroke={isLight ? 'rgba(69, 39, 18, 0.36)' : 'rgba(12, 8, 4, 0.55)'}
                strokeWidth={(ridge.width + 5.2) * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
                transform={`translate(${1.6 * invZ}, ${1.8 * invZ})`}
              />
              <path
                d={d}
                fill="none"
                stroke={isLight ? 'rgba(255, 248, 232, 0.52)' : 'rgba(241, 224, 198, 0.28)'}
                strokeWidth={(ridge.width + 2.4) * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
                transform={`translate(${-0.8 * invZ}, ${-0.8 * invZ})`}
              />
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#8C5B38' : '#C7966B'}
                strokeWidth={(ridge.width * 0.85) * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.78}
              />
            </g>
          );
        })}

        {/* Double-Cased Natural Rivers with Italicized Labels */}
        {MAJOR_RIVERS.map((river) => {
          const d = pathGenerator(lineToGeoJson(river.coords));
          if (!d) return null;
          const midCoord = river.coords[Math.floor(river.coords.length / 2)];
          const midPt = projectVisible(midCoord[0], midCoord[1]);
          return (
            <g key={river.id}>
              <path
                d={d}
                fill="none"
                stroke={isLight ? 'rgba(12, 74, 110, 0.4)' : 'rgba(7, 89, 133, 0.7)'}
                strokeWidth={(river.width + 1.5) * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#0284C7' : '#38BDF8'}
                strokeWidth={river.width * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {midPt && (
                <text
                  x={midPt[0] + 4 * invZ}
                  y={midPt[1] - 3 * invZ}
                  fontSize={7.4 * invZ}
                  fontFamily="Georgia, serif"
                  fontStyle="italic"
                  fontWeight="600"
                  fill={isLight ? '#0369A1' : '#7DD3FC'}
                  stroke={labelStroke}
                  strokeWidth={2 * invZ}
                  paintOrder="stroke"
                >
                  {river.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Classic Spaced Serif Landform Names */}
        {landforms.map((lf) => {
          const pt = projectVisible(lf.lon, lf.lat);
          if (!pt) return null;
          return (
            <text
              key={lf.id}
              x={pt[0]}
              y={pt[1]}
              textAnchor="middle"
              fontSize={8.5 * invZ}
              fontFamily="Georgia, 'Times New Roman', serif"
              fontWeight="700"
              letterSpacing={1.8 * invZ}
              fill={isLight ? '#3B2F23' : lf.color}
              stroke={labelStroke}
              strokeWidth={2.4 * invZ}
              paintOrder="stroke"
              opacity={0.94}
            >
              {lf.label}
            </text>
          );
        })}
      </g>
    );
  }

  // 3. Topographic Elevation Map — Organic irregular contour rings, elevation tags & shaded peaks
  if (activeMapType === 'topographic') {
    const contourPalette = ['#4E8458', '#8EA55E', '#CDA559', '#B26C42', '#EFECE6'];
    const contourLabels = ['1000m', '2000m', '3500m', '5000m', '6500m'];
    return (
      <g className="pointer-events-none" data-map-overlay="topographic">
        {TOPOGRAPHIC_HIGHLANDS.map((hl) =>
          Array.from({ length: hl.rings }).map((_, idx) => {
            const frac = 1 - idx / (hl.rings + 0.35);
            const ring = makeOrganicGeoRing(
              hl.lon,
              hl.lat,
              hl.maxRx * frac,
              hl.maxRy * frac,
              `${hl.id}-ring-${idx}`,
              34,
              0.24
            );
            const d = pathGenerator(ringToGeoJson(ring));
            if (!d) return null;
            const col = contourPalette[Math.min(contourPalette.length - 1, idx)];
            const isIndexContour = idx % 2 === 0;
            const labelPt =
              idx === 1 || idx === 3
                ? projectVisible(ring[Math.floor(ring.length * 0.25)][0], ring[Math.floor(ring.length * 0.25)][1])
                : null;
            return (
              <g key={`${hl.id}-${idx}`}>
                {/* Subtle SE terrain shadow for 3D stepped relief */}
                <path
                  d={d}
                  fill="none"
                  stroke={isLight ? 'rgba(60, 35, 14, 0.22)' : 'rgba(0, 0, 0, 0.42)'}
                  strokeWidth={(isIndexContour ? 2.1 : 1.1) * invZ}
                  transform={`translate(${0.9 * invZ}, ${1.1 * invZ})`}
                />
                <path
                  d={d}
                  fill={col}
                  fillOpacity={0.16 + idx * 0.075}
                  stroke={isLight ? '#8C4A1C' : '#E8A555'}
                  strokeOpacity={isIndexContour ? 0.85 : 0.48}
                  strokeWidth={(isIndexContour ? 1.35 : 0.72) * invZ}
                />
                {labelPt && (
                  <text
                    x={labelPt[0]}
                    y={labelPt[1]}
                    textAnchor="middle"
                    fontSize={6.8 * invZ}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    fill={isLight ? '#7C2D12' : '#FDE68A'}
                    stroke={labelStroke}
                    strokeWidth={2 * invZ}
                    paintOrder="stroke"
                    opacity={0.86}
                  >
                    {contourLabels[Math.min(contourLabels.length - 1, idx)]}
                  </text>
                )}
              </g>
            );
          })
        )}
        {MOUNTAIN_PEAKS.map((pk) => {
          const pt = projectVisible(pk.lon, pk.lat);
          if (!pt) return null;
          const s = (pk.size ?? 4) * invZ;
          return (
            <g key={pk.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <polygon
                points={`0,${-s * 1.15} ${s * 1.1},${s * 0.95} ${-s * 1.1},${s * 0.95}`}
                fill="#FFFFFF"
                stroke="#9A3412"
                strokeWidth={1.15 * invZ}
              />
              <circle cy={s * 0.25} r={0.9 * invZ} fill="#9A3412" />
              <text
                x={s + 3.5 * invZ}
                y={2.5 * invZ}
                fontSize={8.4 * invZ}
                fontWeight="700"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.4 * invZ}
                paintOrder="stroke"
              >
                {pk.label} · {pk.sublabel}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 4. World Highways & Roads — Dual-cased expressways, center highlight & authentic route shields
  if (activeMapType === 'road') {
    return (
      <g className="pointer-events-none" data-map-overlay="road">
        {TRANSCONTINENTAL_HIGHWAYS.map((hwy) => {
          const d = pathGenerator(lineToGeoJson(hwy.coords));
          if (!d) return null;
          const midIdx = Math.floor(hwy.coords.length / 2);
          const midCoord = hwy.coords[midIdx];
          const midPt = projectVisible(midCoord[0], midCoord[1]);
          return (
            <g key={hwy.id}>
              {/* Outer dark motorway casing */}
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#78350F' : '#020617'}
                strokeWidth={(hwy.width + 2.1) * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.78}
              />
              {/* Main highway deck */}
              <path
                d={d}
                fill="none"
                stroke={hwy.color}
                strokeWidth={hwy.width * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Subtle center median highlight */}
              <path
                d={d}
                fill="none"
                stroke="#FEF9C3"
                strokeWidth={0.55 * invZ}
                strokeDasharray={`${4 * invZ} ${4 * invZ}`}
                opacity={0.7}
              />
              {/* Authentic green highway route shield badge */}
              {midPt && hwy.shortShield && (
                <g transform={`translate(${midPt[0]}, ${midPt[1]})`}>
                  <rect
                    x={-16 * invZ}
                    y={-6.5 * invZ}
                    width={32 * invZ}
                    height={13 * invZ}
                    rx={3 * invZ}
                    fill="#047857"
                    stroke="#FFFFFF"
                    strokeWidth={0.9 * invZ}
                  />
                  <text
                    textAnchor="middle"
                    y={2.7 * invZ}
                    fontSize={6.8 * invZ}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="800"
                    fill="#FFFFFF"
                  >
                    {hwy.shortShield}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {MAJOR_WORLD_CAPITALS.map((city) => {
          const pt = projectVisible(city.lon, city.lat);
          if (!pt) return null;
          return (
            <g key={city.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={4 * invZ} fill="#FFFFFF" stroke="#0284C7" strokeWidth={1.3 * invZ} />
              <circle r={1.5 * invZ} fill="#0284C7" />
              <text
                x={6 * invZ}
                y={3 * invZ}
                fontSize={8.5 * invZ}
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.4 * invZ}
                paintOrder="stroke"
              >
                {city.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 5. Land & Property Map (Cadastral) — Precision survey grids, lot blocks & readable zone labels
  if (activeMapType === 'cadastral') {
    const parcelLines: GeoPolyline[] = [];
    for (let lon = -165; lon <= 165; lon += 15) {
      parcelLines.push({
        id: `cad-lon-${lon}`,
        label: '',
        color: isLight ? 'rgba(30,41,59,0.22)' : 'rgba(203,213,225,0.22)',
        width: lon % 30 === 0 ? 0.9 : 0.6,
        dashed: lon % 30 !== 0,
        coords: [
          [lon, -60],
          [lon, 0],
          [lon, 72],
        ],
      });
    }
    for (let lat = -50; lat <= 70; lat += 12) {
      parcelLines.push({
        id: `cad-lat-${lat}`,
        label: '',
        color: isLight ? 'rgba(30,41,59,0.22)' : 'rgba(203,213,225,0.22)',
        width: lat % 24 === 0 ? 0.9 : 0.6,
        dashed: lat % 24 !== 0,
        coords: [
          [-170, lat],
          [-85, lat],
          [0, lat],
          [85, lat],
          [170, lat],
        ],
      });
    }
    const zones = [
      { code: 'RES', color: '#F59E0B' },
      { code: 'BIZ', color: '#8B5CF6' },
      { code: 'FARM', color: '#10B981' },
      { code: 'PARK', color: '#0EA5E9' },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="cadastral">
        {renderPolylines(parcelLines, 0.9)}
        {MAJOR_WORLD_CAPITALS.slice(0, 14).map((c, idx) => {
          const pt = projectVisible(c.lon, c.lat);
          if (!pt) return null;
          const z = zones[idx % zones.length];
          const code = `${z.code} · Lot ${101 + idx * 17}`;
          return (
            <g key={c.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <rect
                x={-11 * invZ}
                y={-8 * invZ}
                width={22 * invZ}
                height={16 * invZ}
                fill={z.color}
                fillOpacity={0.14}
                stroke={z.color}
                strokeWidth={1.15 * invZ}
              />
              <line x1={-11 * invZ} y1={0} x2={11 * invZ} y2={0} stroke={z.color} strokeWidth={0.65 * invZ} />
              <line x1={0} y1={-8 * invZ} x2={0} y2={8 * invZ} stroke={z.color} strokeWidth={0.65 * invZ} />
              <text
                x={14 * invZ}
                y={3 * invZ}
                fontSize={8 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={isLight ? '#3B0764' : '#E9D5FF'}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
                paintOrder="stroke"
              >
                {code}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 6. Nautical Sea Chart — Compass roses, coastal shelf halos, magenta sea lanes, lighthouses & depth soundings
  if (activeMapType === 'nautical') {
    const shippingCorridors = ALL_FLOW_CORRIDORS.filter((c) => c.kind === 'shipping').map((c) => ({
      id: `naut-lane-${c.id}`,
      label: c.name,
      color: '#C026D3',
      width: 1.9,
      dashed: true,
      coords: c.waypoints,
    }));
    const depthSoundings = [
      { id: 'ns-1', lon: -38, lat: 38, depth: '3,420m' },
      { id: 'ns-2', lon: -24, lat: -12, depth: '4,180m' },
      { id: 'ns-3', lon: 68, lat: 10, depth: '3,850m' },
      { id: 'ns-4', lon: 88, lat: -18, depth: '4,620m' },
      { id: 'ns-5', lon: -145, lat: 18, depth: '5,110m' },
      { id: 'ns-6', lon: 158, lat: -18, depth: '4,400m' },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="nautical">
        {renderOceanNames(isLight ? '#0C5278' : '#7DD3FC', isLight ? 0.5 : 0.42)}
        {/* Authentic Nautical Compass Roses */}
        {renderCompassRose(
          'naut-rose-atl',
          -34,
          16,
          17,
          isLight ? '#0369A1' : '#38BDF8',
          '#C026D3',
          false
        )}
        {renderCompassRose(
          'naut-rose-ind',
          74,
          -24,
          16,
          isLight ? '#0369A1' : '#38BDF8',
          '#C026D3',
          false
        )}
        {/* Magenta Traffic Separation Shipping Lanes with subtle outer casing */}
        {shippingCorridors.map((lane) => {
          const d = pathGenerator(lineToGeoJson(lane.coords));
          if (!d) return null;
          return (
            <g key={lane.id}>
              <path
                d={d}
                fill="none"
                stroke="rgba(192, 38, 211, 0.22)"
                strokeWidth={5.2 * invZ}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke="#C026D3"
                strokeWidth={1.6 * invZ}
                strokeDasharray={`${6 * invZ} ${3.5 * invZ}`}
                strokeLinecap="round"
                opacity={0.9}
              />
            </g>
          );
        })}
        {/* Open-Ocean Depth Sounding Figures */}
        {depthSoundings.map((ds) => {
          const pt = projectVisible(ds.lon, ds.lat);
          if (!pt) return null;
          return (
            <text
              key={ds.id}
              x={pt[0]}
              y={pt[1]}
              textAnchor="middle"
              fontSize={7.2 * invZ}
              fontFamily="JetBrains Mono, monospace"
              fill={isLight ? '#0369A1' : '#7DD3FC'}
              opacity={0.7}
            >
              {ds.depth}
            </text>
          );
        })}
        {/* Lighthouses (star + light beam flare) & Shoal / Reef Hazards */}
        {NAUTICAL_BUOYS_AND_HAZARDS.map((b) => {
          const pt = projectVisible(b.lon, b.lat);
          if (!pt) return null;
          const isHazard = b.kind === 'hazard';
          const r = 4 * invZ;
          return (
            <g key={b.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              {isHazard ? (
                <>
                  <circle r={r * 1.45} fill="rgba(244, 63, 94, 0.16)" stroke="#F43F5E" strokeWidth={0.85 * invZ} strokeDasharray={`${2 * invZ} ${1.5 * invZ}`} />
                  <polygon
                    points={`0,${-r} ${r},${r * 0.85} ${-r},${r * 0.85}`}
                    fill="#F43F5E"
                    stroke="#FFFFFF"
                    strokeWidth={0.9 * invZ}
                  />
                </>
              ) : (
                <>
                  {/* Lighthouse light beam cone */}
                  <path
                    d={`M 0 0 L ${-r * 1.9} ${-r * 2.2} A ${r * 2.6} ${r * 2.6} 0 0 1 ${r * 0.8} ${-r * 2.6} Z`}
                    fill="#F59E0B"
                    fillOpacity={0.35}
                  />
                  <circle r={r * 0.88} fill="#F59E0B" stroke="#FFFFFF" strokeWidth={1 * invZ} />
                </>
              )}
              <text
                x={6.5 * invZ}
                y={3 * invZ}
                fontSize={8.2 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={isLight ? '#0C4A6E' : '#BAE6FD'}
                stroke={labelStroke}
                strokeWidth={2.3 * invZ}
                paintOrder="stroke"
              >
                {b.label} ({b.sublabel})
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 7. Aviation Flight Chart — Air traffic sectors, glowing jetways & ticked VOR compass roses
  if (activeMapType === 'aeronautical') {
    const airLines = ALL_FLOW_CORRIDORS.filter((c) => c.kind === 'air').map((c) => ({
      id: `aero-${c.id}`,
      label: c.name,
      color: '#22D3EE',
      width: 1.8,
      coords: c.waypoints,
    }));
    const firLines: GeoPolyline[] = [];
    for (let lon = -150; lon <= 150; lon += 30) {
      firLines.push({
        id: `fir-lon-${lon}`,
        label: '',
        color: isLight ? 'rgba(67,56,202,0.28)' : 'rgba(129,140,248,0.34)',
        width: 1.0,
        dashed: true,
        coords: [
          [lon, -65],
          [lon, 0],
          [lon, 75],
        ],
      });
    }
    return (
      <g className="pointer-events-none" data-map-overlay="aeronautical">
        {renderPolylines(firLines, 0.85)}
        {airLines.map((line) => {
          const d = pathGenerator(lineToGeoJson(line.coords));
          if (!d) return null;
          return (
            <g key={line.id}>
              <path
                d={d}
                fill="none"
                stroke="rgba(34, 211, 238, 0.24)"
                strokeWidth={4.4 * invZ}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#0284C7' : '#22D3EE'}
                strokeWidth={1.65 * invZ}
                strokeLinecap="round"
                opacity={0.92}
              />
            </g>
          );
        })}
        {AERONAUTICAL_WAYPOINTS.map((vor) => {
          const pt = projectVisible(vor.lon, vor.lat);
          if (!pt) return null;
          const r = 4.2 * invZ;
          const roseR = r * 2.4;
          return (
            <g key={vor.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              {/* Authentic Aviation VOR Compass Rose with 30-degree ticks */}
              <circle r={roseR} fill="none" stroke="#38BDF8" strokeWidth={0.75 * invZ} opacity={0.75} />
              {Array.from({ length: 12 }).map((_, t) => {
                const ang = (t * Math.PI) / 6;
                const innerTick = t % 3 === 0 ? roseR * 0.72 : roseR * 0.84;
                return (
                  <line
                    key={t}
                    x1={Math.cos(ang) * innerTick}
                    y1={Math.sin(ang) * innerTick}
                    x2={Math.cos(ang) * roseR}
                    y2={Math.sin(ang) * roseR}
                    stroke="#38BDF8"
                    strokeWidth={(t % 3 === 0 ? 1.0 : 0.65) * invZ}
                    opacity={0.8}
                  />
                );
              })}
              {/* Classic hexagonal VOR beacon icon */}
              <polygon
                points={`${-r},0 ${-r * 0.5},${-r * 0.86} ${r * 0.5},${-r * 0.86} ${r},0 ${r * 0.5},${r * 0.86} ${-r * 0.5},${r * 0.86}`}
                fill="#0EA5E9"
                fillOpacity={0.32}
                stroke="#38BDF8"
                strokeWidth={1.1 * invZ}
              />
              <circle r={1.4 * invZ} fill="#F59E0B" />
              <text
                x={roseR + 3.5 * invZ}
                y={2.5 * invZ}
                fontSize={8 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={isLight ? '#0369A1' : '#7DD3FC'}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
                paintOrder="stroke"
              >
                {vor.label} · {vor.sublabel}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 8. Ocean Floor Map (Bathymetric) — Organic abyssal basins, fracture-zone ridges & subduction trenches
  if (activeMapType === 'bathymetric') {
    const abyssalBasins = [
      { id: 'ab-atl', lon: -35, lat: 18, rx: 20, ry: 22 },
      { id: 'ab-satl', lon: -16, lat: -22, rx: 18, ry: 18 },
      { id: 'ab-ind', lon: 75, lat: -18, rx: 22, ry: 18 },
      { id: 'ab-pac1', lon: -140, lat: 12, rx: 32, ry: 24 },
      { id: 'ab-pac2', lon: 160, lat: 24, rx: 18, ry: 16 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="bathymetric">
        {abyssalBasins.map((b) =>
          [1, 0.72, 0.45].map((scale, i) => {
            const ring = makeOrganicGeoRing(
              b.lon,
              b.lat,
              b.rx * scale,
              b.ry * scale,
              `${b.id}-${i}`,
              34,
              0.2
            );
            const d = pathGenerator(ringToGeoJson(ring));
            if (!d) return null;
            return (
              <path
                key={`${b.id}-${i}`}
                d={d}
                fill={['#0284C7', '#1D4ED8', '#091533'][i]}
                fillOpacity={0.22 + i * 0.14}
                stroke="#67E8F9"
                strokeOpacity={0.28 + i * 0.12}
                strokeWidth={0.85 * invZ}
              />
            );
          })
        )}

        {/* Mid-Ocean Ridges with perpendicular seafloor fracture-zone transform ticks */}
        {BATHYMETRIC_FEATURES.ridges.map((ridge) => {
          const d = pathGenerator(lineToGeoJson(ridge.coords));
          if (!d) return null;
          return (
            <g key={ridge.id}>
              <path
                d={d}
                fill="none"
                stroke="rgba(103, 232, 249, 0.28)"
                strokeWidth={6 * invZ}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke="#67E8F9"
                strokeWidth={1.9 * invZ}
                strokeDasharray={`${5 * invZ} ${3 * invZ}`}
                strokeLinecap="round"
              />
              {renderOrientedEdgeSymbols(`ridge-tick-${ridge.id}`, ridge.coords, 'perp-tick', '#67E8F9', 5.4)}
            </g>
          );
        })}

        {/* Deep Hadal Trenches with dark chasm halo & subduction triangles */}
        {BATHYMETRIC_FEATURES.trenches.map((tr) => {
          const d = pathGenerator(lineToGeoJson(tr.coords));
          if (!d) return null;
          return (
            <g key={tr.id}>
              <path
                d={d}
                fill="none"
                stroke="rgba(2, 6, 23, 0.55)"
                strokeWidth={7.5 * invZ}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke="#020617"
                strokeWidth={tr.width * invZ}
                strokeLinecap="round"
              />
              {renderOrientedEdgeSymbols(`trench-teeth-${tr.id}`, tr.coords, 'triangle', '#38BDF8', 4.2, 1)}
            </g>
          );
        })}

        {renderOceanNames('#BAE6FD', 0.44)}

        {BATHYMETRIC_FEATURES.soundings.map((s) => {
          const pt = projectVisible(s.lon, s.lat);
          if (!pt) return null;
          return (
            <g key={s.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={3.2 * invZ} fill="#67E8F9" stroke="#082F49" strokeWidth={1.1 * invZ} />
              <text
                x={5.5 * invZ}
                y={3 * invZ}
                fontSize={8.2 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill="#E0F2FE"
                stroke="rgba(2,6,23,0.92)"
                strokeWidth={2.5 * invZ}
                paintOrder="stroke"
              >
                {s.label} ({s.sublabel})
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 9. City Layout Map (Planar) — Architectural Nolli blocks, civic green parks & orbital ring roads
  if (activeMapType === 'planar') {
    const selectedCountry = selectedIso3
      ? countries.find((c) => c.cca3 === selectedIso3)
      : null;
    const focusCities = [
      ...MAJOR_WORLD_CAPITALS.slice(0, 12),
      ...(selectedCountry?.latlng
        ? [
            {
              id: `sel-city-${selectedCountry.cca3}`,
              label: selectedCountry.capital || selectedCountry.name,
              lon: selectedCountry.latlng[1],
              lat: selectedCountry.latlng[0],
              kind: 'selected',
            },
          ]
        : []),
    ];

    return (
      <g className="pointer-events-none" data-map-overlay="planar">
        {focusCities.map((city) => {
          const pt = projectVisible(city.lon, city.lat);
          if (!pt) return null;
          const isFocus = city.kind === 'selected';
          const s = (isFocus ? 1.55 : 1.05) * invZ;
          return (
            <g key={city.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle
                r={13 * s}
                fill={isLight ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.55)'}
                stroke={isFocus ? '#22C55E' : '#38BDF8'}
                strokeWidth={1.15 * invZ}
                strokeDasharray={`${3.5 * invZ} ${2 * invZ}`}
              />
              {/* Architectural figure-ground city blocks + green civic park */}
              <rect x={-8 * s} y={-7.5 * s} width={6.5 * s} height={5 * s} rx={0.6 * s} fill={isLight ? '#475569' : '#CBD5E1'} opacity={0.88} />
              <rect x={0.8 * s} y={-7.5 * s} width={7 * s} height={5.2 * s} rx={0.6 * s} fill="#F59E0B" opacity={0.92} />
              <rect x={-8 * s} y={0.8 * s} width={6.5 * s} height={6.2 * s} rx={0.6 * s} fill="#22C55E" opacity={0.82} />
              <rect x={0.8 * s} y={0.8 * s} width={6.2 * s} height={5.8 * s} rx={0.6 * s} fill={isLight ? '#334155' : '#94A3B8'} opacity={0.88} />
              {/* Main arterial boulevards */}
              <line x1={-13 * s} y1={0} x2={13 * s} y2={0} stroke={isLight ? '#0F172A' : '#F8FAFC'} strokeWidth={0.85 * invZ} opacity={0.75} />
              <line x1={0} y1={-13 * s} x2={0} y2={13 * s} stroke={isLight ? '#0F172A' : '#F8FAFC'} strokeWidth={0.85 * invZ} opacity={0.75} />
              <text
                x={15.5 * s}
                y={3 * invZ}
                fontSize={8.4 * invZ}
                fontWeight="700"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.3 * invZ}
                paintOrder="stroke"
              >
                {city.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 11. Dot Density Map — Crisp high-contrast luminous data dots
  if (activeMapType === 'dot-density') {
    return (
      <g className="pointer-events-none" data-map-overlay="dot-density">
        {dotDensityPoints.map((d) => {
          const pt = projectVisible(d.coord[0], d.coord[1]);
          if (!pt) return null;
          return (
            <g key={d.key} transform={`translate(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})`}>
              <circle r={3.6 * invZ} fill="#F97316" fillOpacity={0.18} />
              <circle
                r={2.15 * invZ}
                fill="#FB923C"
                fillOpacity={0.94}
                stroke={isLight ? '#7C2D12' : '#FFF7ED'}
                strokeOpacity={0.65}
                strokeWidth={0.5 * invZ}
              />
            </g>
          );
        })}
      </g>
    );
  }

  // 12. Scaled Bubble Map (Proportional Symbol) — Glossy layered rings + top leader labels
  if (activeMapType === 'proportional-symbol') {
    return (
      <g className="pointer-events-none" data-map-overlay="proportional-symbol">
        {metricStats.items.map(({ country, val }, idx) => {
          if (!country.latlng) return null;
          const pt = projectVisible(country.latlng[1], country.latlng[0]);
          if (!pt) return null;
          const r = computeProportionalRadius(val, metricStats.maxVal, 3.2, 26) * invZ;
          if (r <= 0.5) return null;
          const isSel = country.cca3 === selectedIso3;
          return (
            <g key={country.cca3} transform={`translate(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})`}>
              <circle
                r={r}
                fill={isSel ? '#38BDF8' : '#EC4899'}
                fillOpacity={isSel ? 0.42 : 0.28}
                stroke={isSel ? '#FFFFFF' : '#F472B6'}
                strokeWidth={(isSel ? 2.1 : 1.25) * invZ}
              />
              <circle
                r={Math.max(1.5 * invZ, r * 0.22)}
                fill={isSel ? '#E0F2FE' : '#FCE7F3'}
                fillOpacity={0.8}
              />
              {idx < 8 && (
                <text
                  y={3 * invZ}
                  textAnchor="middle"
                  fontSize={7.8 * invZ}
                  fontWeight="700"
                  fill={labelFill}
                  stroke={labelStroke}
                  strokeWidth={2.2 * invZ}
                  paintOrder="stroke"
                >
                  {country.cca3}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 13. Hotspot Heat Map — 3-tier smooth thermal kernels with seamless blending
  if (activeMapType === 'heat-map') {
    const topHotspots = metricStats.items.slice(0, 72);
    return (
      <g className="pointer-events-none" data-map-overlay="heat-map">
        <defs>
          <radialGradient id="kernel-heat-peak" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.82" />
            <stop offset="28%" stopColor="#F97316" stopOpacity="0.58" />
            <stop offset="56%" stopColor="#FACC15" stopOpacity="0.34" />
            <stop offset="80%" stopColor="#22C55E" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="kernel-heat-warm" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.62" />
            <stop offset="42%" stopColor="#FACC15" stopOpacity="0.32" />
            <stop offset="76%" stopColor="#06B6D4" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="kernel-heat-cool" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22C55E" stopOpacity="0.46" />
            <stop offset="55%" stopColor="#06B6D4" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0" />
          </radialGradient>
        </defs>
        {topHotspots.map(({ country, val }) => {
          if (!country.latlng) return null;
          const pt = projectVisible(country.latlng[1], country.latlng[0]);
          if (!pt) return null;
          const norm = Math.sqrt(val / metricStats.maxVal);
          const r = (18 + norm * 52) * invZ;
          const fillId =
            norm > 0.52
              ? 'url(#kernel-heat-peak)'
              : norm > 0.26
                ? 'url(#kernel-heat-warm)'
                : 'url(#kernel-heat-cool)';
          return (
            <circle
              key={country.cca3}
              cx={pt[0]}
              cy={pt[1]}
              r={r}
              fill={fillId}
            />
          );
        })}
      </g>
    );
  }

  // 14. Size-by-Data Map (Cartogram) — Ground-shadowed proportional-area country tiles
  if (activeMapType === 'cartogram') {
    return (
      <g className="pointer-events-none" data-map-overlay="cartogram">
        {cartogramTiles.map((tile) => {
          const pt = projectVisible(tile.lon, tile.lat);
          if (!pt) return null;
          const s = tile.side * invZ;
          const half = s / 2;
          const rx = Math.max(2.2, s * 0.22);
          const isSel = tile.iso3 === selectedIso3;
          return (
            <g key={tile.iso3} transform={`translate(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})`}>
              {/* Soft ground offset shadow */}
              <rect
                x={-half + 1.4 * invZ}
                y={-half + 2.0 * invZ}
                width={s}
                height={s}
                rx={rx}
                fill={isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(2, 6, 23, 0.55)'}
              />
              <rect
                x={-half}
                y={-half}
                width={s}
                height={s}
                rx={rx}
                fill={tile.color}
                fillOpacity={isSel ? 0.96 : 0.84}
                stroke={isSel ? '#FFFFFF' : isLight ? '#FFFFFF' : '#0F172A'}
                strokeWidth={(isSel ? 2.0 : 1.05) * invZ}
              />
              {tile.side >= 15 && (
                <text
                  textAnchor="middle"
                  dy={2.8 * invZ}
                  fontSize={Math.max(6.2, Math.min(9.5, tile.side * 0.28)) * invZ}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  {tile.iso3}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 15. Global Flow Map — Cased luminous trade/flight/rail/cable corridors with hub rings & arrows
  if (activeMapType === 'flow-map') {
    return (
      <g className="pointer-events-none" data-map-overlay="flow-map">
        <defs>
          <marker
            id="flow-arrow-head"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="4.8"
            markerHeight="4.8"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F8FAFC" />
          </marker>
        </defs>
        {ALL_FLOW_CORRIDORS.map((cor) => {
          const d = pathGenerator(lineToGeoJson(cor.waypoints));
          if (!d) return null;
          const weight = Math.max(1.4, Math.min(5.0, Math.sqrt(cor.annualTradeValueUsdBillions / 80) * 1.4));
          const startPt = projectVisible(cor.waypoints[0][0], cor.waypoints[0][1]);
          const endCoord = cor.waypoints[cor.waypoints.length - 1];
          const endPt = projectVisible(endCoord[0], endCoord[1]);
          return (
            <g key={cor.id}>
              <path
                d={d}
                fill="none"
                stroke={cor.colorHex}
                strokeWidth={(weight + 3.2) * invZ}
                strokeLinecap="round"
                opacity={0.22}
              />
              <path
                d={d}
                fill="none"
                stroke={cor.colorHex}
                strokeWidth={weight * invZ}
                strokeLinecap="round"
                opacity={0.92}
                markerEnd="url(#flow-arrow-head)"
              />
              {startPt && (
                <circle cx={startPt[0]} cy={startPt[1]} r={2.6 * invZ} fill={cor.colorHex} stroke="#FFFFFF" strokeWidth={0.8 * invZ} />
              )}
              {endPt && (
                <circle cx={endPt[0]} cy={endPt[1]} r={3.0 * invZ} fill="#FFFFFF" stroke={cor.colorHex} strokeWidth={1.1 * invZ} />
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 16. Weather & Climate Lines (Isoline) — Double-cased smooth equal-value curves with clean tags
  if (activeMapType === 'isoline') {
    const contours = generateIsolineContours(subOptions.isolineVariable);
    return (
      <g className="pointer-events-none" data-map-overlay="isoline">
        {contours.map((c) => {
          const d = pathGenerator(lineToGeoJson(c.coords));
          if (!d) return null;
          const midCoord = c.coords[Math.floor(c.coords.length * 0.52)];
          const midPt = projectVisible(midCoord[0], midCoord[1]);
          return (
            <g key={c.id}>
              <path
                d={d}
                fill="none"
                stroke={c.color}
                strokeWidth={6.5 * invZ}
                opacity={0.16}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke={c.color}
                strokeWidth={2.2 * invZ}
                opacity={0.94}
                strokeLinecap="round"
              />
              {midPt && (
                <text
                  x={midPt[0]}
                  y={midPt[1] - 4.5 * invZ}
                  textAnchor="middle"
                  fontSize={8.8 * invZ}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill={c.color}
                  stroke={labelStroke}
                  strokeWidth={2.6 * invZ}
                  paintOrder="stroke"
                >
                  {c.label}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 17. Inhabited Areas Map (Dasymetric) — Organic cross-hatched uninhabited terrain masks
  if (activeMapType === 'dasymetric') {
    return (
      <g className="pointer-events-none" data-map-overlay="dasymetric">
        <defs>
          <pattern
            id="dasymetric-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke={isLight ? '#475569' : '#94A3B8'}
              strokeWidth="1.15"
              strokeOpacity="0.58"
            />
          </pattern>
        </defs>
        {DASYMETRIC_UNINHABITED_MASKS.map((mask) => {
          const ring = makeOrganicGeoRing(mask.lon, mask.lat, mask.rxDeg, mask.ryDeg, mask.id, 34, 0.22);
          const d = pathGenerator(ringToGeoJson(ring));
          if (!d) return null;
          const pt = projectVisible(mask.lon, mask.lat);
          return (
            <g key={mask.id}>
              <path
                d={d}
                fill={isLight ? '#CBD5E1' : '#0F172A'}
                fillOpacity={mask.opacity}
                stroke={isLight ? '#64748B' : '#475569'}
                strokeWidth={0.95 * invZ}
                strokeDasharray={`${3.5 * invZ} ${2 * invZ}`}
              />
              <path d={d} fill="url(#dasymetric-hatch)" opacity={0.85} />
              {pt && (
                <text
                  x={pt[0]}
                  y={pt[1]}
                  textAnchor="middle"
                  fontSize={7.8 * invZ}
                  fontWeight="600"
                  fill={isLight ? '#334155' : '#CBD5E1'}
                  stroke={labelStroke}
                  strokeWidth={2 * invZ}
                  paintOrder="stroke"
                >
                  {mask.label} (Uninhabited)
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 19. World Climate Zones — Equator/Tropic lines + plain-English regional climate labels
  if (activeMapType === 'climate') {
    const parallels = [
      { id: 'par-arc', lat: 66.5, label: 'Arctic Circle · Polar Tundra', color: '#60A5FA' },
      { id: 'par-can', lat: 23.4, label: 'Tropic of Cancer · Desert Belt', color: '#EAB308' },
      { id: 'par-eq', lat: 0, label: 'Equator · Tropical Rainforest', color: '#10B981' },
      { id: 'par-cap', lat: -23.4, label: 'Tropic of Capricorn', color: '#EAB308' },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="climate">
        {renderOceanNames(isLight ? '#235B85' : '#7BC2E8', 0.42)}
        {parallels.map((p) => {
          const coords: Array<[number, number]> = [];
          for (let lon = -175; lon <= 175; lon += 10) coords.push([lon, p.lat]);
          const d = pathGenerator(lineToGeoJson(coords));
          if (!d) return null;
          const pt = projectVisible(-10, p.lat);
          return (
            <g key={p.id}>
              <path
                d={d}
                fill="none"
                stroke={p.color}
                strokeWidth={1.3 * invZ}
                strokeDasharray={`${5 * invZ} ${3 * invZ}`}
                opacity={0.82}
              />
              {pt && (
                <text
                  x={pt[0]}
                  y={pt[1] - 4.5 * invZ}
                  fontSize={8.1 * invZ}
                  fontWeight="700"
                  fill={isLight ? '#1E293B' : p.color}
                  stroke={labelStroke}
                  strokeWidth={2.3 * invZ}
                  paintOrder="stroke"
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 20. Weather & Fronts Map — Authentic cold-front triangles, warm-front semicircles, isobar rings & layered radar
  if (activeMapType === 'weather-synoptic') {
    return (
      <g className="pointer-events-none" data-map-overlay="weather-synoptic">
        {/* Soft Multi-Layered Organic Rainfall Radar Cells */}
        {SYNOPTIC_WEATHER_DATA.radarCells.map((cell) => {
          const outerRing = makeOrganicGeoRing(cell.lon, cell.lat, cell.rxDeg, cell.ryDeg, `${cell.id}-o`, 30, 0.25);
          const innerRing = makeOrganicGeoRing(cell.lon, cell.lat, cell.rxDeg * 0.56, cell.ryDeg * 0.56, `${cell.id}-i`, 24, 0.22);
          const dOuter = pathGenerator(ringToGeoJson(outerRing));
          const dInner = pathGenerator(ringToGeoJson(innerRing));
          if (!dOuter) return null;
          return (
            <g key={cell.id}>
              <path d={dOuter} fill={cell.color} fillOpacity={cell.opacity * 0.72} />
              {dInner && <path d={dInner} fill={cell.color} fillOpacity={cell.opacity * 1.15} />}
            </g>
          );
        })}

        {/* Concentric Isobar Rings around High/Low Pressure Systems */}
        {SYNOPTIC_WEATHER_DATA.pressureCenters.map((pc) =>
          [14, 9].map((degR, idx) => {
            const ring = makeOrganicGeoRing(pc.lon, pc.lat, degR, degR * 0.78, `${pc.id}-iso-${idx}`, 28, 0.14);
            const d = pathGenerator(ringToGeoJson(ring));
            if (!d) return null;
            return (
              <path
                key={`${pc.id}-iso-${idx}`}
                d={d}
                fill="none"
                stroke={isLight ? 'rgba(30, 58, 138, 0.34)' : 'rgba(186, 230, 253, 0.32)'}
                strokeWidth={0.9 * invZ}
              />
            );
          })
        )}

        {/* Authentic Cold Fronts (blue triangles) & Warm Fronts (red semicircles) */}
        {SYNOPTIC_WEATHER_DATA.fronts.map((fr) => {
          const d = pathGenerator(lineToGeoJson(fr.coords));
          if (!d) return null;
          return (
            <g key={fr.id}>
              <path
                d={d}
                fill="none"
                stroke={fr.color}
                strokeWidth={fr.width * invZ}
                strokeDasharray={fr.dashed ? `${6 * invZ} ${3.5 * invZ}` : undefined}
                strokeLinecap="round"
                opacity={0.95}
              />
              {fr.kind === 'cold' &&
                renderOrientedEdgeSymbols(`cf-${fr.id}`, fr.coords, 'triangle', fr.color, 5.4, 1)}
              {fr.kind === 'warm' &&
                renderOrientedEdgeSymbols(`wf-${fr.id}`, fr.coords, 'semicircle', fr.color, 5.4, 1)}
            </g>
          );
        })}

        {/* Bold Broadcast-Style H / L Pressure Centers */}
        {SYNOPTIC_WEATHER_DATA.pressureCenters.map((pc) => {
          const pt = projectVisible(pc.lon, pc.lat);
          if (!pt) return null;
          const isHigh = pc.kind === 'high';
          return (
            <g key={pc.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle
                r={11.5 * invZ}
                fill={isHigh ? 'rgba(37,99,235,0.2)' : 'rgba(239,68,68,0.22)'}
                stroke={pc.color}
                strokeWidth={1.6 * invZ}
              />
              <text
                y={4.2 * invZ}
                textAnchor="middle"
                fontSize={12.5 * invZ}
                fontWeight="800"
                fill={isHigh ? (isLight ? '#1D4ED8' : '#60A5FA') : '#EF4444'}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
                paintOrder="stroke"
              >
                {pc.label}
              </text>
              <text
                y={19 * invZ}
                textAnchor="middle"
                fontSize={7.6 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
                paintOrder="stroke"
              >
                {pc.sublabel}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 21. Geology & Tectonic Plates — Subduction teeth along plate edges, rift lines & mineral diamonds
  if (activeMapType === 'geological') {
    const minerals = [
      { id: 'min-copper', label: 'Copper & Cobalt Belt', lon: 26.5, lat: -11.5 },
      { id: 'min-bushveld', label: 'Platinum & Chrome Belt', lon: 28.5, lat: -25.2 },
      { id: 'min-lithium', label: 'Lithium Triangle', lon: -67.5, lat: -22.5 },
      { id: 'min-pilbara', label: 'Pilbara Iron Ore', lon: 118.5, lat: -22.0 },
      { id: 'min-can', label: 'Nickel & Uranium Shield', lon: -82.0, lat: 48.0 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="geological">
        {TECTONIC_FAULT_LINES.map((flt) => {
          const d = pathGenerator(lineToGeoJson(flt.coords));
          if (!d) return null;
          return (
            <g key={flt.id}>
              <path
                d={d}
                fill="none"
                stroke={flt.color}
                strokeWidth={(flt.width + 2.6) * invZ}
                opacity={0.22}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke={flt.color}
                strokeWidth={flt.width * invZ}
                strokeDasharray={flt.dashed ? `${5.5 * invZ} ${3.5 * invZ}` : undefined}
                strokeLinecap="round"
                opacity={0.95}
              />
              {flt.kind === 'subduction' &&
                renderOrientedEdgeSymbols(`geo-sub-${flt.id}`, flt.coords, 'triangle', flt.color, 4.4, 1)}
            </g>
          );
        })}
        {minerals.map((m) => {
          const pt = projectVisible(m.lon, m.lat);
          if (!pt) return null;
          const r = 4.4 * invZ;
          return (
            <g key={m.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <polygon
                points={`0,${-r} ${r},0 0,${r} ${-r},0`}
                fill="#F59E0B"
                stroke="#FFFFFF"
                strokeWidth={1 * invZ}
              />
              <text
                x={6.5 * invZ}
                y={3 * invZ}
                fontSize={8.1 * invZ}
                fontWeight="700"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.3 * invZ}
                paintOrder="stroke"
              >
                {m.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 22. World Soil Map — Natural earth typography for major fertile & desert soil regions
  if (activeMapType === 'soil') {
    const soilBelts = [
      { id: 'sb-1', label: 'Rich Black Earth Belt', lon: 36, lat: 49 },
      { id: 'sb-2', label: 'Prairie Farmland Soil', lon: -97, lat: 42 },
      { id: 'sb-3', label: 'Tropical Red Soil', lon: 20, lat: 0 },
      { id: 'sb-4', label: 'Sahara Desert Sand', lon: 12, lat: 24 },
      { id: 'sb-5', label: 'Fertile Pampas Loam', lon: -61, lat: -34 },
      { id: 'sb-6', label: 'Frozen Tundra Soil', lon: 102, lat: 64 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="soil">
        {renderOceanNames(isLight ? '#2D5E82' : '#7BC2E8', 0.42)}
        {soilBelts.map((b) => {
          const pt = projectVisible(b.lon, b.lat);
          if (!pt) return null;
          return (
            <text
              key={b.id}
              x={pt[0]}
              y={pt[1]}
              textAnchor="middle"
              fontSize={8.5 * invZ}
              fontFamily="Georgia, serif"
              fontWeight="700"
              fill={isLight ? '#451A03' : '#FDE68A'}
              stroke={labelStroke}
              strokeWidth={2.4 * invZ}
              paintOrder="stroke"
            >
              {b.label}
            </text>
          );
        })}
      </g>
    );
  }

  // 23. Land Cover & Forests — Global megacity centers & major river wetlands
  if (activeMapType === 'lulc') {
    const wetlands = [
      { id: 'wl-oka', label: 'Okavango Delta', lon: 22.8, lat: -19.2 },
      { id: 'wl-pan', label: 'Pantanal Wetlands', lon: -57.2, lat: -17.8 },
      { id: 'wl-sun', label: 'Sundarbans Forest', lon: 89.2, lat: 21.9 },
      { id: 'wl-nile', label: 'Nile River Delta', lon: 31.1, lat: 31.0 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="lulc">
        {renderOceanNames(isLight ? '#235A80' : '#7BC2E8', 0.4)}
        {MAJOR_WORLD_CAPITALS.map((c) => {
          const pt = projectVisible(c.lon, c.lat);
          if (!pt) return null;
          return (
            <g key={`urb-${c.id}`} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={6.5 * invZ} fill="#F43F5E" fillOpacity={0.22} />
              <circle r={3.6 * invZ} fill="#F43F5E" fillOpacity={0.88} stroke="#FFFFFF" strokeWidth={0.85 * invZ} />
            </g>
          );
        })}
        {wetlands.map((w) => {
          const pt = projectVisible(w.lon, w.lat);
          if (!pt) return null;
          return (
            <g key={w.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={4.2 * invZ} fill="#06B6D4" stroke="#FFFFFF" strokeWidth={1 * invZ} />
              <text
                x={6.5 * invZ}
                y={3 * invZ}
                fontSize={8.2 * invZ}
                fontWeight="700"
                fill={isLight ? '#0E7490' : '#22D3EE'}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
                paintOrder="stroke"
              >
                {w.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 24. Natural Hazard Risk Map — Glowing earthquake belts + organic cyclone basins with spiral icons
  if (activeMapType === 'hazard') {
    const cycloneBasins = [
      { id: 'cyc-atl', label: 'Atlantic Hurricane Belt', lon: -58, lat: 20, rx: 18, ry: 7 },
      { id: 'cyc-wpac', label: 'Pacific Typhoon Basin', lon: 132, lat: 18, rx: 16, ry: 8 },
      { id: 'cyc-swio', label: 'Indian Ocean Cyclone Zone', lon: 55, lat: -17, rx: 14, ry: 6 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="hazard">
        {TECTONIC_FAULT_LINES.slice(0, 3).map((flt) => {
          const d = pathGenerator(lineToGeoJson(flt.coords));
          if (!d) return null;
          return (
            <g key={flt.id}>
              <path d={d} fill="none" stroke="#EF4444" strokeWidth={6 * invZ} opacity={0.22} strokeLinecap="round" />
              <path d={d} fill="none" stroke="#DC2626" strokeWidth={2.2 * invZ} opacity={0.94} strokeLinecap="round" />
            </g>
          );
        })}
        {cycloneBasins.map((b) => {
          const ring = makeOrganicGeoRing(b.lon, b.lat, b.rx, b.ry, b.id, 30, 0.2);
          const d = pathGenerator(ringToGeoJson(ring));
          if (!d) return null;
          const pt = projectVisible(b.lon, b.lat);
          const sr = 5.5 * invZ;
          return (
            <g key={b.id}>
              <path
                d={d}
                fill="#A855F7"
                fillOpacity={0.18}
                stroke="#C084FC"
                strokeWidth={1.35 * invZ}
                strokeDasharray={`${4.5 * invZ} ${3 * invZ}`}
              />
              {pt && (
                <g transform={`translate(${pt[0]}, ${pt[1]})`}>
                  {/* Stylized meteorological cyclone spiral icon */}
                  <circle r={sr * 0.45} fill="none" stroke="#E9D5FF" strokeWidth={1.2 * invZ} />
                  <path
                    d={`M ${sr * 0.35} ${-sr * 0.25} C ${sr * 0.9} ${-sr * 0.9}, ${sr * 0.1} ${-sr * 1.4}, ${-sr * 0.65} ${-sr * 0.95}`}
                    fill="none"
                    stroke="#E9D5FF"
                    strokeWidth={1.15 * invZ}
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${-sr * 0.35} ${sr * 0.25} C ${-sr * 0.9} ${sr * 0.9}, ${-sr * 0.1} ${sr * 1.4}, ${sr * 0.65} ${sr * 0.95}`}
                    fill="none"
                    stroke="#E9D5FF"
                    strokeWidth={1.15 * invZ}
                    strokeLinecap="round"
                  />
                  <text
                    y={14 * invZ}
                    textAnchor="middle"
                    fontSize={8 * invZ}
                    fontWeight="700"
                    fill={isLight ? '#581C87' : '#E9D5FF'}
                    stroke={labelStroke}
                    strokeWidth={2.2 * invZ}
                    paintOrder="stroke"
                  >
                    {b.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 25. Historical World Atlas — Antique compass rose with portolan rhumb lines, serif typography & voyage routes
  if (activeMapType === 'historical') {
    const { routes, sites } = getHistoricalRoutesAndSites(subOptions.historicalEra);
    const inkColor = isLight ? '#5C3A1E' : '#E2C694';
    return (
      <g className="pointer-events-none" data-map-overlay="historical">
        {/* Antique Compass Rose with radiating portolan rhumb navigation lines */}
        {renderCompassRose('hist-rose-1', -34, 14, 19, inkColor, '#B91C1C', true)}
        {renderCompassRose('hist-rose-2', 76, -22, 16, inkColor, '#B91C1C', true)}
        {renderOceanNames(inkColor, isLight ? 0.56 : 0.45)}

        {/* Cased Caravan & Sea Voyage Routes */}
        {routes.map((rt) => {
          const d = pathGenerator(lineToGeoJson(rt.coords));
          if (!d) return null;
          return (
            <g key={rt.id}>
              <path
                d={d}
                fill="none"
                stroke={isLight ? 'rgba(245, 236, 214, 0.72)' : 'rgba(24, 18, 12, 0.7)'}
                strokeWidth={(rt.width + 2.2) * invZ}
                strokeLinecap="round"
              />
              <path
                d={d}
                fill="none"
                stroke={rt.color}
                strokeWidth={rt.width * invZ}
                strokeDasharray={rt.dashed ? `${5.5 * invZ} ${3.5 * invZ}` : undefined}
                strokeLinecap="round"
                opacity={0.94}
              />
            </g>
          );
        })}

        {/* Ornate Double-Ringed Historic Capital Medallions */}
        {sites.map((s) => {
          const pt = projectVisible(s.lon, s.lat);
          if (!pt) return null;
          return (
            <g key={s.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={5 * invZ} fill="none" stroke={inkColor} strokeWidth={0.85 * invZ} />
              <circle r={3.1 * invZ} fill="#D97706" stroke={isLight ? '#FEF3C7' : '#291D12'} strokeWidth={0.9 * invZ} />
              <text
                x={7 * invZ}
                y={2.5 * invZ}
                fontSize={8.8 * invZ}
                fontFamily="Georgia, 'Times New Roman', serif"
                fontWeight="700"
                fill={isLight ? '#451A03' : '#FDE68A'}
                stroke={labelStroke}
                strokeWidth={2.4 * invZ}
                paintOrder="stroke"
              >
                {s.label} · {s.sublabel}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 26. World Time Zones — Shaded alternating UTC vertical bands + Greenwich line + live local clocks
  if (activeMapType === 'time-zone') {
    const meridians: number[] = [];
    for (let h = -12; h <= 12; h++) meridians.push(h);
    return (
      <g className="pointer-events-none" data-map-overlay="time-zone">
        {meridians.map((h) => {
          const leftLon = Math.max(-179.5, h * 15 - 7.5);
          const rightLon = Math.min(179.5, h * 15 + 7.5);
          const bandPath =
            Math.abs(h) < 12 && rightLon > leftLon
              ? pathGenerator(makeMeridianBandPolygon(leftLon, rightLon))
              : null;
          const coords: Array<[number, number]> = [];
          for (let lat = -76; lat <= 76; lat += 16) coords.push([leftLon, lat]);
          const d = pathGenerator(lineToGeoJson(coords));
          const isPrime = h === 0;
          const isDateLine = Math.abs(h) === 12;
          const centerLon = h * 15;
          const labelPt = h % 2 === 0 ? projectVisible(centerLon, 56) : null;
          return (
            <g key={`tz-${h}`}>
              {bandPath && (
                <path
                  d={bandPath}
                  fill={
                    isPrime
                      ? '#F59E0B'
                      : Math.abs(h) % 2 === 0
                        ? isLight
                          ? '#3B82F6'
                          : '#6366F1'
                        : 'transparent'
                  }
                  fillOpacity={isPrime ? 0.12 : isLight ? 0.065 : 0.075}
                />
              )}
              {d && (
                <path
                  d={d}
                  fill="none"
                  stroke={
                    isPrime
                      ? '#F59E0B'
                      : isDateLine
                        ? '#F43F5E'
                        : isLight
                          ? 'rgba(30,64,175,0.28)'
                          : 'rgba(129,140,248,0.34)'
                  }
                  strokeWidth={(isPrime || isDateLine ? 2.0 : 0.85) * invZ}
                  strokeDasharray={isDateLine ? `${5 * invZ} ${3 * invZ}` : undefined}
                />
              )}
              {labelPt && (
                <g transform={`translate(${labelPt[0]}, ${labelPt[1]})`}>
                  <text
                    textAnchor="middle"
                    fontSize={8 * invZ}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="700"
                    fill={isPrime ? '#D97706' : isLight ? '#1E3A8A' : '#C7D2FE'}
                    stroke={labelStroke}
                    strokeWidth={2.2 * invZ}
                    paintOrder="stroke"
                  >
                    {formatUtcOffsetLabel(h)}
                  </text>
                  <text
                    y={10.5 * invZ}
                    textAnchor="middle"
                    fontSize={7.8 * invZ}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    fill={labelFill}
                    stroke={labelStroke}
                    strokeWidth={2 * invZ}
                    paintOrder="stroke"
                  >
                    {formatLiveUtcClock(h, clockNow)}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 27. Subway-Style World Map — Harry Beck double-cased lines, numbered line badges (L1–L5) & interchange hubs
  if (activeMapType === 'transit-schematic') {
    return (
      <g className="pointer-events-none" data-map-overlay="transit-schematic">
        {TRANSIT_SCHEMATIC_NETWORK.lines.map((line) => {
          const d = pathGenerator(lineToGeoJson(line.coords));
          if (!d) return null;
          const badgeCoord = line.coords[Math.floor(line.coords.length * 0.45)];
          const badgePt = projectVisible(badgeCoord[0], badgeCoord[1]);
          return (
            <g key={line.id}>
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#FFFFFF' : '#020617'}
                strokeWidth={(line.width + 2.6) * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={d}
                fill="none"
                stroke={line.color}
                strokeWidth={line.width * invZ}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {badgePt && line.shortShield && (
                <g transform={`translate(${badgePt[0]}, ${badgePt[1]})`}>
                  <rect
                    x={-9 * invZ}
                    y={-6.5 * invZ}
                    width={18 * invZ}
                    height={13 * invZ}
                    rx={6.5 * invZ}
                    fill={line.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.1 * invZ}
                  />
                  <text
                    textAnchor="middle"
                    y={2.8 * invZ}
                    fontSize={7.2 * invZ}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="800"
                    fill="#FFFFFF"
                  >
                    {line.shortShield}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {TRANSIT_SCHEMATIC_NETWORK.stations.map((st) => {
          const pt = projectVisible(st.lon, st.lat);
          if (!pt) return null;
          const isHub = st.kind === 'interchange';
          return (
            <g key={st.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              {isHub ? (
                <rect
                  x={-6.5 * invZ}
                  y={-4.6 * invZ}
                  width={13 * invZ}
                  height={9.2 * invZ}
                  rx={4.6 * invZ}
                  fill="#FFFFFF"
                  stroke="#0F172A"
                  strokeWidth={2.0 * invZ}
                />
              ) : (
                <circle
                  r={3.8 * invZ}
                  fill="#FFFFFF"
                  stroke="#0F172A"
                  strokeWidth={1.6 * invZ}
                />
              )}
              <text
                x={(isHub ? 9.2 : 6.8) * invZ}
                y={3.2 * invZ}
                fontSize={8.8 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="800"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.5 * invZ}
                paintOrder="stroke"
              >
                {st.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  return null;
}
