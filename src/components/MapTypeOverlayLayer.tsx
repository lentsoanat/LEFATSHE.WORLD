import { useEffect, useMemo, useState } from 'react';
import { geoDistance, type GeoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import { featureCountryCcn3 } from '../utils/atlasFeatureIds';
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
  SYNOPTIC_WEATHER_DATA,
  TECTONIC_FAULT_LINES,
  TOPOGRAPHIC_HIGHLANDS,
  TRANSCONTINENTAL_HIGHWAYS,
  TRANSIT_SCHEMATIC_NETWORK,
  computeCartogramScaleFactor,
  computeDotDensityCount,
  computeProportionalRadius,
  formatLiveUtcClock,
  formatUtcOffsetLabel,
  generateCountryDensityDots,
  generateIsolineContours,
  getHistoricalRoutesAndSites,
  getMetricNumericValue,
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

function makeGeoEllipseRing(
  centerLon: number,
  centerLat: number,
  rxDeg: number,
  ryDeg: number,
  segments = 28
): Array<[number, number]> {
  // d3-geo spherical convention: exterior polygon rings must be wound CLOCKWISE
  // in (lon, lat) so the interior is the compact ellipse rather than its global complement.
  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const a = ((segments - i) / segments) * Math.PI * 2;
    const lon = Math.max(-179, Math.min(179, centerLon + Math.cos(a) * rxDeg));
    const lat = Math.max(-82, Math.min(82, centerLat + Math.sin(a) * ryDeg));
    ring.push([lon, lat]);
  }
  return ring;
}

function lineToGeoJson(coords: Array<[number, number]>): GeoJSON.LineString {
  return { type: 'LineString', coordinates: coords };
}

function ringToGeoJson(ring: Array<[number, number]>): GeoJSON.Polygon {
  return { type: 'Polygon', coordinates: [ring] };
}

/**
 * Renders cartographically authentic vector overlays for all 27 Map Types directly in the active
 * D3 projection (supporting both 2D flat atlas and 3D orthographic globe seamlessly).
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
  worldFeatures,
  selectedIso3,
}: MapTypeOverlayLayerProps) {
  const isLight = visualTheme === 'light';
  const invZ = Math.max(0.32, Math.min(1.15, 1 / Math.sqrt(Math.max(0.5, zoomScale))));
  const labelStroke = isLight ? 'rgba(255,255,255,0.88)' : 'rgba(2,6,23,0.88)';
  const labelFill = isLight ? '#0F172A' : '#F8FAFC';

  // Live minute tick only while Time Zone Map is active
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    if (activeMapType !== 'time-zone') return;
    setClockNow(new Date());
    const id = window.setInterval(() => setClockNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, [activeMapType]);

  // Pre-compute metric statistics for Thematic modes (Dot Density, Proportional, Heat Map, Cartogram)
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

  // Pre-compute lightweight Dorling/Demers proportional-area Cartogram tiles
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
              ? '#38BDF8'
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

  // Helper to project a [lon, lat] safely if visible on current hemisphere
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

  // 1. Political Map — Capitals & megacity markers + crisp borders emphasis
  if (activeMapType === 'political') {
    return (
      <g className="pointer-events-none" data-map-overlay="political">
        {MAJOR_WORLD_CAPITALS.map((cap) => {
          const pt = projectVisible(cap.lon, cap.lat);
          if (!pt) return null;
          return (
            <g key={cap.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle
                r={3.2 * invZ}
                fill={cap.kind === 'capital' ? '#F59E0B' : '#38BDF8'}
                stroke="#FFFFFF"
                strokeWidth={1.1 * invZ}
              />
              <text
                x={5 * invZ}
                y={3 * invZ}
                fontSize={9.2 * invZ}
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.4 * invZ}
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

  // 2. Physical Map — Rivers + mountain ranges & desert labels
  if (activeMapType === 'physical') {
    const landforms = [
      { id: 'lf-sahara', label: 'SAHARA DESERT', lon: 11, lat: 23.5, color: '#FDE68A' },
      { id: 'lf-himalaya', label: 'HIMALAYAS', lon: 84, lat: 29.5, color: '#F8FAFC' },
      { id: 'lf-andes', label: 'ANDES', lon: -70, lat: -18, color: '#F8FAFC' },
      { id: 'lf-rockies', label: 'ROCKY MOUNTAINS', lon: -111, lat: 46, color: '#F8FAFC' },
      { id: 'lf-amazon', label: 'AMAZON BASIN', lon: -62, lat: -4, color: '#86EFAC' },
      { id: 'lf-congo', label: 'CONGO BASIN', lon: 22, lat: -1, color: '#86EFAC' },
      { id: 'lf-gobi', label: 'GOBI DESERT', lon: 103, lat: 42.5, color: '#FDE68A' },
      { id: 'lf-outback', label: 'GREAT VICTORIA DESERT', lon: 129, lat: -26, color: '#FDE68A' },
      { id: 'lf-kalahari', label: 'KALAHARI', lon: 21.5, lat: -23.5, color: '#FDE68A' },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="physical">
        {renderPolylines(MAJOR_RIVERS, 0.92)}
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
              fontWeight="700"
              letterSpacing={1.4 * invZ}
              fill={isLight ? '#334155' : lf.color}
              stroke={labelStroke}
              strokeWidth={2.2 * invZ}
              paintOrder="stroke"
              opacity={0.92}
            >
              {lf.label}
            </text>
          );
        })}
      </g>
    );
  }

  // 3. Topographic Map — Nested hypsometric elevation contours & peak benchmarks
  if (activeMapType === 'topographic') {
    const contourPalette = ['#4F8A5B', '#96A962', '#D4A85B', '#B86E43', '#F1F5F9'];
    return (
      <g className="pointer-events-none" data-map-overlay="topographic">
        {TOPOGRAPHIC_HIGHLANDS.map((hl) =>
          Array.from({ length: hl.rings }).map((_, idx) => {
            const frac = 1 - idx / (hl.rings + 0.35);
            const ring = makeGeoEllipseRing(hl.lon, hl.lat, hl.maxRx * frac, hl.maxRy * frac, 26);
            const d = pathGenerator(ringToGeoJson(ring));
            if (!d) return null;
            const col = contourPalette[Math.min(contourPalette.length - 1, idx)];
            return (
              <path
                key={`${hl.id}-${idx}`}
                d={d}
                fill={col}
                fillOpacity={0.14 + idx * 0.06}
                stroke={isLight ? '#78350F' : '#F59E0B'}
                strokeOpacity={0.55 + idx * 0.1}
                strokeWidth={(idx % 2 === 0 ? 1.25 : 0.75) * invZ}
              />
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
                points={`0,${-s} ${s},${s} ${-s},${s}`}
                fill="#F8FAFC"
                stroke="#B45309"
                strokeWidth={1 * invZ}
              />
              <text
                x={s + 3 * invZ}
                y={2 * invZ}
                fontSize={8.4 * invZ}
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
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

  // 4. Road / Street Map — Transcontinental highways & POIs
  if (activeMapType === 'road') {
    return (
      <g className="pointer-events-none" data-map-overlay="road">
        {TRANSCONTINENTAL_HIGHWAYS.map((hwy) => {
          const d = pathGenerator(lineToGeoJson(hwy.coords));
          if (!d) return null;
          return (
            <g key={hwy.id}>
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#78350F' : '#020617'}
                strokeWidth={(hwy.width + 1.4) * invZ}
                strokeLinecap="round"
                opacity={0.7}
              />
              <path
                d={d}
                fill="none"
                stroke={hwy.color}
                strokeWidth={hwy.width * invZ}
                strokeLinecap="round"
              />
            </g>
          );
        })}
        {MAJOR_WORLD_CAPITALS.map((city) => {
          const pt = projectVisible(city.lon, city.lat);
          if (!pt) return null;
          return (
            <g key={city.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <rect
                x={-3 * invZ}
                y={-3 * invZ}
                width={6 * invZ}
                height={6 * invZ}
                rx={1.5 * invZ}
                fill="#38BDF8"
                stroke="#FFFFFF"
                strokeWidth={1 * invZ}
              />
              <text
                x={5.5 * invZ}
                y={3 * invZ}
                fontSize={8.5 * invZ}
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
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

  // 5. Cadastral Map — Precision parcel survey grids & zoning codes
  if (activeMapType === 'cadastral') {
    const parcelLines: GeoPolyline[] = [];
    for (let lon = -165; lon <= 165; lon += 15) {
      parcelLines.push({
        id: `cad-lon-${lon}`,
        label: '',
        color: isLight ? 'rgba(15,23,42,0.22)' : 'rgba(203,213,225,0.22)',
        width: 0.75,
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
        color: isLight ? 'rgba(15,23,42,0.22)' : 'rgba(203,213,225,0.22)',
        width: 0.75,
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
    const zones = ['Z-R1', 'Z-C2', 'Z-A3', 'Z-P4'];
    return (
      <g className="pointer-events-none" data-map-overlay="cadastral">
        {renderPolylines(parcelLines, 0.9)}
        {MAJOR_WORLD_CAPITALS.slice(0, 14).map((c, idx) => {
          const pt = projectVisible(c.lon, c.lat);
          if (!pt) return null;
          const code = `${zones[idx % zones.length]}·P${101 + idx * 17}`;
          return (
            <g key={c.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <rect
                x={-11 * invZ}
                y={-8 * invZ}
                width={22 * invZ}
                height={16 * invZ}
                fill="none"
                stroke={isLight ? '#7C3AED' : '#C084FC'}
                strokeWidth={1.1 * invZ}
              />
              <line x1={-11 * invZ} y1={0} x2={11 * invZ} y2={0} stroke={isLight ? '#7C3AED' : '#C084FC'} strokeWidth={0.6 * invZ} />
              <line x1={0} y1={-8 * invZ} x2={0} y2={8 * invZ} stroke={isLight ? '#7C3AED' : '#C084FC'} strokeWidth={0.6 * invZ} />
              <text
                x={14 * invZ}
                y={3 * invZ}
                fontSize={8 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={isLight ? '#5B21B6' : '#E9D5FF'}
                stroke={labelStroke}
                strokeWidth={2 * invZ}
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

  // 6. Nautical Chart — Traffic separation lanes, buoys, hazards, soundings
  if (activeMapType === 'nautical') {
    const shippingCorridors = ALL_FLOW_CORRIDORS.filter((c) => c.kind === 'shipping').map((c) => ({
      id: `naut-lane-${c.id}`,
      label: c.name,
      color: '#A855F7',
      width: 1.9,
      dashed: true,
      coords: c.waypoints,
    }));
    return (
      <g className="pointer-events-none" data-map-overlay="nautical">
        {renderPolylines(shippingCorridors, 0.85)}
        {NAUTICAL_BUOYS_AND_HAZARDS.map((b) => {
          const pt = projectVisible(b.lon, b.lat);
          if (!pt) return null;
          const isHazard = b.kind === 'hazard';
          return (
            <g key={b.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              {isHazard ? (
                <polygon
                  points={`0,${-4.5 * invZ} ${4.5 * invZ},${4 * invZ} ${-4.5 * invZ},${4 * invZ}`}
                  fill="#F43F5E"
                  stroke="#FFFFFF"
                  strokeWidth={0.9 * invZ}
                />
              ) : (
                <circle
                  r={3.5 * invZ}
                  fill="#F59E0B"
                  stroke="#FFFFFF"
                  strokeWidth={1 * invZ}
                />
              )}
              <text
                x={6 * invZ}
                y={3 * invZ}
                fontSize={8.2 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fill={isLight ? '#0C4A6E' : '#BAE6FD'}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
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

  // 7. Aeronautical Chart — FIR airspace boundaries, jet airways & VOR beacons
  if (activeMapType === 'aeronautical') {
    const airLines = ALL_FLOW_CORRIDORS.filter((c) => c.kind === 'air').map((c) => ({
      id: `aero-${c.id}`,
      label: c.name,
      color: '#22D3EE',
      width: 1.85,
      coords: c.waypoints,
    }));
    const firLines: GeoPolyline[] = [];
    for (let lon = -150; lon <= 150; lon += 30) {
      firLines.push({
        id: `fir-lon-${lon}`,
        label: '',
        color: isLight ? 'rgba(79,70,229,0.28)' : 'rgba(129,140,248,0.34)',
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
        {renderPolylines(airLines, 0.9)}
        {AERONAUTICAL_WAYPOINTS.map((vor) => {
          const pt = projectVisible(vor.lon, vor.lat);
          if (!pt) return null;
          const r = 4.2 * invZ;
          return (
            <g key={vor.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={r * 2.1} fill="none" stroke="#38BDF8" strokeWidth={0.8 * invZ} strokeDasharray={`${2.5 * invZ} ${2 * invZ}`} opacity={0.7} />
              <polygon
                points={`${-r},0 ${-r * 0.5},${-r * 0.86} ${r * 0.5},${-r * 0.86} ${r},0 ${r * 0.5},${r * 0.86} ${-r * 0.5},${r * 0.86}`}
                fill="#0EA5E9"
                fillOpacity={0.35}
                stroke="#38BDF8"
                strokeWidth={1.1 * invZ}
              />
              <circle r={1.4 * invZ} fill="#F59E0B" />
              <text
                x={r * 2.4}
                y={2.5 * invZ}
                fontSize={8 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={isLight ? '#0369A1' : '#7DD3FC'}
                stroke={labelStroke}
                strokeWidth={2 * invZ}
                paintOrder="stroke"
              >
                {vor.label} · FL380
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 8. Bathymetric Map — Ocean ridges, trenches, abyssal depth soundings
  if (activeMapType === 'bathymetric') {
    const abyssalBasins = [
      { id: 'ab-atl', lon: -35, lat: 18, rx: 20, ry: 22 },
      { id: 'ab-ind', lon: 75, lat: -18, rx: 22, ry: 18 },
      { id: 'ab-pac1', lon: -140, lat: 12, rx: 32, ry: 24 },
      { id: 'ab-pac2', lon: 160, lat: 24, rx: 18, ry: 16 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="bathymetric">
        {abyssalBasins.map((b) =>
          [1, 0.72, 0.45].map((scale, i) => {
            const ring = makeGeoEllipseRing(b.lon, b.lat, b.rx * scale, b.ry * scale, 28);
            const d = pathGenerator(ringToGeoJson(ring));
            if (!d) return null;
            return (
              <path
                key={`${b.id}-${i}`}
                d={d}
                fill={['#0284C7', '#1D4ED8', '#0F172A'][i]}
                fillOpacity={0.18 + i * 0.12}
                stroke="#38BDF8"
                strokeOpacity={0.28 + i * 0.12}
                strokeWidth={0.85 * invZ}
              />
            );
          })
        )}
        {renderPolylines(BATHYMETRIC_FEATURES.ridges, 0.92)}
        {renderPolylines(BATHYMETRIC_FEATURES.trenches, 0.95)}
        {BATHYMETRIC_FEATURES.soundings.map((s) => {
          const pt = projectVisible(s.lon, s.lat);
          if (!pt) return null;
          return (
            <g key={s.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={2.8 * invZ} fill="#67E8F9" stroke="#082F49" strokeWidth={1 * invZ} />
              <text
                x={5 * invZ}
                y={3 * invZ}
                fontSize={8.2 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill="#BAE6FD"
                stroke="rgba(2,6,23,0.9)"
                strokeWidth={2.4 * invZ}
                paintOrder="stroke"
              >
                {s.label} {s.sublabel}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  // 9. Planar / City Map — Urban building footprint clusters & radial civic rings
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
          const s = (isFocus ? 1.55 : 1.0) * invZ;
          return (
            <g key={city.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              {/* Outer civic ring road */}
              <circle
                r={12 * s}
                fill="none"
                stroke={isFocus ? '#22C55E' : '#38BDF8'}
                strokeWidth={1.1 * invZ}
                strokeDasharray={`${3 * invZ} ${2 * invZ}`}
                opacity={0.8}
              />
              {/* Orthogonal architectural building footprint cluster */}
              <rect x={-7 * s} y={-7 * s} width={5.5 * s} height={4.5 * s} fill={isLight ? '#475569' : '#CBD5E1'} opacity={0.85} />
              <rect x={0.5 * s} y={-7 * s} width={6.5 * s} height={5 * s} fill="#F59E0B" opacity={0.9} />
              <rect x={-7 * s} y={0.5 * s} width={6 * s} height={6 * s} fill={isLight ? '#64748B' : '#94A3B8'} opacity={0.85} />
              <rect x={1 * s} y={1 * s} width={5 * s} height={5.5 * s} fill={isLight ? '#334155' : '#E2E8F0'} opacity={0.88} />
              <line x1={-12 * s} y1={0} x2={12 * s} y2={0} stroke={isLight ? '#0F172A' : '#F8FAFC'} strokeWidth={0.75 * invZ} opacity={0.65} />
              <line x1={0} y1={-12 * s} x2={0} y2={12 * s} stroke={isLight ? '#0F172A' : '#F8FAFC'} strokeWidth={0.75 * invZ} opacity={0.65} />
              <text
                x={14 * s}
                y={3 * invZ}
                fontSize={8.4 * invZ}
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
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

  // 11. Dot Density Map — Spatial scatter dots inside countries
  if (activeMapType === 'dot-density') {
    return (
      <g className="pointer-events-none" data-map-overlay="dot-density">
        {dotDensityPoints.map((d) => {
          const pt = projectVisible(d.coord[0], d.coord[1]);
          if (!pt) return null;
          return (
            <circle
              key={d.key}
              cx={pt[0]}
              cy={pt[1]}
              r={2.15 * invZ}
              fill="#F97316"
              fillOpacity={0.88}
              stroke={isLight ? '#7C2D12' : '#FFF7ED'}
              strokeOpacity={0.55}
              strokeWidth={0.45 * invZ}
            />
          );
        })}
      </g>
    );
  }

  // 12. Proportional / Graduated Symbol Map — Strictly area-proportional circles
  if (activeMapType === 'proportional-symbol') {
    return (
      <g className="pointer-events-none" data-map-overlay="proportional-symbol">
        {metricStats.items.map(({ country, val }) => {
          if (!country.latlng) return null;
          const pt = projectVisible(country.latlng[1], country.latlng[0]);
          if (!pt) return null;
          const r = computeProportionalRadius(val, metricStats.maxVal, 3.2, 26) * invZ;
          if (r <= 0.5) return null;
          const isSel = country.cca3 === selectedIso3;
          return (
            <circle
              key={country.cca3}
              cx={pt[0]}
              cy={pt[1]}
              r={r}
              fill={isSel ? '#38BDF8' : '#EC4899'}
              fillOpacity={isSel ? 0.52 : 0.36}
              stroke={isSel ? '#FFFFFF' : '#F472B6'}
              strokeWidth={(isSel ? 2.0 : 1.15) * invZ}
            />
          );
        })}
      </g>
    );
  }

  // 13. Heat Map (Isopleth / Kernel Density) — Smooth borderless thermal field
  if (activeMapType === 'heat-map') {
    const topHotspots = metricStats.items.slice(0, 65);
    return (
      <g className="pointer-events-none" data-map-overlay="heat-map">
        <defs>
          <radialGradient id="kernel-heat-high" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.72" />
            <stop offset="35%" stopColor="#F97316" stopOpacity="0.48" />
            <stop offset="68%" stopColor="#FACC15" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="kernel-heat-mid" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.56" />
            <stop offset="48%" stopColor="#22C55E" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
          </radialGradient>
        </defs>
        {topHotspots.map(({ country, val }) => {
          if (!country.latlng) return null;
          const pt = projectVisible(country.latlng[1], country.latlng[0]);
          if (!pt) return null;
          const norm = Math.sqrt(val / metricStats.maxVal);
          const r = (16 + norm * 48) * invZ;
          return (
            <circle
              key={country.cca3}
              cx={pt[0]}
              cy={pt[1]}
              r={r}
              fill={norm > 0.38 ? 'url(#kernel-heat-high)' : 'url(#kernel-heat-mid)'}
            />
          );
        })}
      </g>
    );
  }

  // 14. Cartogram — Demers/Dorling proportional-area country tiles over ghost true geography
  if (activeMapType === 'cartogram') {
    return (
      <g className="pointer-events-none" data-map-overlay="cartogram">
        {cartogramTiles.map((tile) => {
          const pt = projectVisible(tile.lon, tile.lat);
          if (!pt) return null;
          const s = tile.side * invZ;
          const half = s / 2;
          const isSel = tile.iso3 === selectedIso3;
          return (
            <g key={tile.iso3} transform={`translate(${pt[0].toFixed(1)}, ${pt[1].toFixed(1)})`}>
              <rect
                x={-half}
                y={-half}
                width={s}
                height={s}
                rx={Math.max(2, s * 0.22)}
                fill={tile.color}
                fillOpacity={isSel ? 0.92 : 0.78}
                stroke={isSel ? '#FFFFFF' : isLight ? '#FFFFFF' : '#0F172A'}
                strokeWidth={(isSel ? 1.8 : 1.0) * invZ}
              />
              {tile.side >= 16 && (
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

  // 15. Flow Map — Weighted curved directional arcs with arrowheads
  if (activeMapType === 'flow-map') {
    return (
      <g className="pointer-events-none" data-map-overlay="flow-map">
        <defs>
          <marker
            id="flow-arrow-head"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F8FAFC" />
          </marker>
        </defs>
        {ALL_FLOW_CORRIDORS.map((cor) => {
          const d = pathGenerator(lineToGeoJson(cor.waypoints));
          if (!d) return null;
          const weight = Math.max(1.4, Math.min(5.2, Math.sqrt(cor.annualTradeValueUsdBillions / 80) * 1.45));
          return (
            <path
              key={cor.id}
              d={d}
              fill="none"
              stroke={cor.colorHex}
              strokeWidth={weight * invZ}
              strokeLinecap="round"
              opacity={0.88}
              markerEnd="url(#flow-arrow-head)"
            />
          );
        })}
      </g>
    );
  }

  // 16. Isoline / Contour Map — Equal-value isotherms, isobars, or rainfall isohyets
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
                strokeWidth={2.2 * invZ}
                opacity={0.9}
              />
              {midPt && (
                <text
                  x={midPt[0]}
                  y={midPt[1] - 4 * invZ}
                  textAnchor="middle"
                  fontSize={8.8 * invZ}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fill={c.color}
                  stroke={labelStroke}
                  strokeWidth={2.5 * invZ}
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

  // 17. Dasymetric Map — Confines data shading strictly to habitable corridors via uninhabited masks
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
              strokeWidth="1.2"
              strokeOpacity="0.55"
            />
          </pattern>
        </defs>
        {DASYMETRIC_UNINHABITED_MASKS.map((mask) => {
          const ring = makeGeoEllipseRing(mask.lon, mask.lat, mask.rxDeg, mask.ryDeg, 30);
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
                strokeWidth={0.9 * invZ}
                strokeDasharray={`${3 * invZ} ${2 * invZ}`}
              />
              <path d={d} fill="url(#dasymetric-hatch)" opacity={0.8} />
              {pt && (
                <text
                  x={pt[0]}
                  y={pt[1]}
                  textAnchor="middle"
                  fontSize={7.8 * invZ}
                  fontWeight="600"
                  fill={isLight ? '#334155' : '#94A3B8'}
                  stroke={labelStroke}
                  strokeWidth={1.8 * invZ}
                  paintOrder="stroke"
                >
                  {mask.label} (Masked)
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 19. Climate Map — Tropics & Polar Circle latitude reference bands + Köppen codes
  if (activeMapType === 'climate') {
    const parallels = [
      { id: 'par-arc', lat: 66.5, label: 'Arctic Circle (ET/Dfc)', color: '#93C5FD' },
      { id: 'par-can', lat: 23.4, label: 'Tropic of Cancer (BWh/Aw)', color: '#FACC15' },
      { id: 'par-eq', lat: 0, label: 'Equator (Af Tropical)', color: '#10B981' },
      { id: 'par-cap', lat: -23.4, label: 'Tropic of Capricorn', color: '#FACC15' },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="climate">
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
                strokeWidth={1.25 * invZ}
                strokeDasharray={`${5 * invZ} ${3 * invZ}`}
                opacity={0.78}
              />
              {pt && (
                <text
                  x={pt[0]}
                  y={pt[1] - 4 * invZ}
                  fontSize={8 * invZ}
                  fontWeight="600"
                  fill={p.color}
                  stroke={labelStroke}
                  strokeWidth={2 * invZ}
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

  // 20. Weather / Synoptic Map — Radar precipitation, warm/cold fronts & H/L pressure centers
  if (activeMapType === 'weather-synoptic') {
    return (
      <g className="pointer-events-none" data-map-overlay="weather-synoptic">
        {SYNOPTIC_WEATHER_DATA.radarCells.map((cell) => {
          const ring = makeGeoEllipseRing(cell.lon, cell.lat, cell.rxDeg, cell.ryDeg, 26);
          const d = pathGenerator(ringToGeoJson(ring));
          if (!d) return null;
          return (
            <path
              key={cell.id}
              d={d}
              fill={cell.color}
              fillOpacity={cell.opacity}
              stroke={cell.color}
              strokeOpacity={0.55}
              strokeWidth={0.9 * invZ}
            />
          );
        })}
        {renderPolylines(SYNOPTIC_WEATHER_DATA.fronts, 0.95)}
        {SYNOPTIC_WEATHER_DATA.pressureCenters.map((pc) => {
          const pt = projectVisible(pc.lon, pc.lat);
          if (!pt) return null;
          const isHigh = pc.kind === 'high';
          return (
            <g key={pc.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle
                r={11 * invZ}
                fill={isHigh ? 'rgba(56,189,248,0.22)' : 'rgba(239,68,68,0.24)'}
                stroke={pc.color}
                strokeWidth={1.5 * invZ}
              />
              <text
                y={4 * invZ}
                textAnchor="middle"
                fontSize={12 * invZ}
                fontWeight="800"
                fill={pc.color}
                stroke={labelStroke}
                strokeWidth={2 * invZ}
                paintOrder="stroke"
              >
                {pc.label}
              </text>
              <text
                y={18 * invZ}
                textAnchor="middle"
                fontSize={7.8 * invZ}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2 * invZ}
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

  // 21. Geological Map — Tectonic plates, fault lines & mineral provinces
  if (activeMapType === 'geological') {
    const minerals = [
      { id: 'min-copper', label: 'Copperbelt (Cu/Co)', lon: 26.5, lat: -11.5 },
      { id: 'min-bushveld', label: 'Bushveld (Pt/Cr)', lon: 28.5, lat: -25.2 },
      { id: 'min-lithium', label: 'Lithium Triangle', lon: -67.5, lat: -22.5 },
      { id: 'min-pilbara', label: 'Pilbara Iron Ore', lon: 118.5, lat: -22.0 },
      { id: 'min-can', label: 'Canadian Shield (Ni/U)', lon: -82.0, lat: 48.0 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="geological">
        {renderPolylines(TECTONIC_FAULT_LINES, 0.94)}
        {minerals.map((m) => {
          const pt = projectVisible(m.lon, m.lat);
          if (!pt) return null;
          const r = 4 * invZ;
          return (
            <g key={m.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <polygon
                points={`0,${-r} ${r},0 0,${r} ${-r},0`}
                fill="#F59E0B"
                stroke="#FFFFFF"
                strokeWidth={0.9 * invZ}
              />
              <text
                x={6 * invZ}
                y={3 * invZ}
                fontSize={8 * invZ}
                fontWeight="600"
                fill={labelFill}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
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

  // 22. Soil / Pedological Map — Major pedological belts
  if (activeMapType === 'soil') {
    const soilBelts = [
      { id: 'sb-1', label: 'Chernozem Black Earth', lon: 36, lat: 49 },
      { id: 'sb-2', label: 'Great Plains Mollisols', lon: -97, lat: 42 },
      { id: 'sb-3', label: 'Congo / Amazon Oxisols', lon: 20, lat: 0 },
      { id: 'sb-4', label: 'Sahara Aridisols', lon: 12, lat: 24 },
      { id: 'sb-5', label: 'Pampas Fertile Loess', lon: -61, lat: -34 },
      { id: 'sb-6', label: 'Siberian Gelisols', lon: 102, lat: 64 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="soil">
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
              fontWeight="700"
              fill={isLight ? '#451A03' : '#FDE68A'}
              stroke={labelStroke}
              strokeWidth={2.2 * invZ}
              paintOrder="stroke"
            >
              {b.label}
            </text>
          );
        })}
      </g>
    );
  }

  // 23. Land Use / Land Cover (LULC) — Megaregion urban footprints & major wetlands
  if (activeMapType === 'lulc') {
    const wetlands = [
      { id: 'wl-oka', label: 'Okavango Delta', lon: 22.8, lat: -19.2 },
      { id: 'wl-pan', label: 'Pantanal Wetlands', lon: -57.2, lat: -17.8 },
      { id: 'wl-sun', label: 'Sundarbans', lon: 89.2, lat: 21.9 },
      { id: 'wl-nile', label: 'Nile Delta', lon: 31.1, lat: 31.0 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="lulc">
        {MAJOR_WORLD_CAPITALS.map((c) => {
          const pt = projectVisible(c.lon, c.lat);
          if (!pt) return null;
          return (
            <circle
              key={`urb-${c.id}`}
              cx={pt[0]}
              cy={pt[1]}
              r={4.2 * invZ}
              fill="#F43F5E"
              fillOpacity={0.78}
              stroke="#FFFFFF"
              strokeWidth={0.8 * invZ}
            />
          );
        })}
        {wetlands.map((w) => {
          const pt = projectVisible(w.lon, w.lat);
          if (!pt) return null;
          return (
            <g key={w.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={4 * invZ} fill="#06B6D4" stroke="#FFFFFF" strokeWidth={0.9 * invZ} />
              <text
                x={6 * invZ}
                y={3 * invZ}
                fontSize={8 * invZ}
                fontWeight="600"
                fill="#22D3EE"
                stroke={labelStroke}
                strokeWidth={2 * invZ}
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

  // 24. Hazard / Risk Map — Seismic belts & cyclone risk basins
  if (activeMapType === 'hazard') {
    const cycloneBasins = [
      { id: 'cyc-atl', label: 'Atlantic Hurricane Belt', lon: -58, lat: 20, rx: 18, ry: 7 },
      { id: 'cyc-wpac', label: 'W. Pacific Typhoon Basin', lon: 132, lat: 18, rx: 16, ry: 8 },
      { id: 'cyc-swio', label: 'SW Indian Cyclone Zone', lon: 55, lat: -17, rx: 14, ry: 6 },
    ];
    return (
      <g className="pointer-events-none" data-map-overlay="hazard">
        {renderPolylines(TECTONIC_FAULT_LINES.slice(0, 3), 0.92)}
        {cycloneBasins.map((b) => {
          const ring = makeGeoEllipseRing(b.lon, b.lat, b.rx, b.ry, 26);
          const d = pathGenerator(ringToGeoJson(ring));
          if (!d) return null;
          const pt = projectVisible(b.lon, b.lat);
          return (
            <g key={b.id}>
              <path
                d={d}
                fill="#A855F7"
                fillOpacity={0.18}
                stroke="#C084FC"
                strokeWidth={1.3 * invZ}
                strokeDasharray={`${4 * invZ} ${3 * invZ}`}
              />
              {pt && (
                <text
                  x={pt[0]}
                  y={pt[1]}
                  textAnchor="middle"
                  fontSize={8 * invZ}
                  fontWeight="700"
                  fill="#E9D5FF"
                  stroke={labelStroke}
                  strokeWidth={2 * invZ}
                  paintOrder="stroke"
                >
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  // 25. Historical Map — Era trade routes, exploration voyages & historic sites
  if (activeMapType === 'historical') {
    const { routes, sites } = getHistoricalRoutesAndSites(subOptions.historicalEra);
    return (
      <g className="pointer-events-none" data-map-overlay="historical">
        {renderPolylines(routes, 0.94)}
        {sites.map((s) => {
          const pt = projectVisible(s.lon, s.lat);
          if (!pt) return null;
          return (
            <g key={s.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle r={3.6 * invZ} fill="#F59E0B" stroke="#451A03" strokeWidth={1.2 * invZ} />
              <text
                x={6 * invZ}
                y={2 * invZ}
                fontSize={8.6 * invZ}
                fontWeight="700"
                fill={isLight ? '#451A03' : '#FDE68A'}
                stroke={labelStroke}
                strokeWidth={2.2 * invZ}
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

  // 26. Time Zone Map — 24 UTC meridian bands + Prime Meridian + live local clocks
  if (activeMapType === 'time-zone') {
    const meridians: number[] = [];
    for (let h = -12; h <= 12; h++) meridians.push(h);
    return (
      <g className="pointer-events-none" data-map-overlay="time-zone">
        {meridians.map((h) => {
          const boundaryLon = Math.max(-179.5, Math.min(179.5, h * 15 - 7.5));
          const coords: Array<[number, number]> = [];
          for (let lat = -75; lat <= 75; lat += 15) coords.push([boundaryLon, lat]);
          const d = pathGenerator(lineToGeoJson(coords));
          const isPrime = h === 0;
          const isDateLine = Math.abs(h) === 12;
          const centerLon = h * 15;
          const labelPt = h % 2 === 0 ? projectVisible(centerLon, 56) : null;
          return (
            <g key={`tz-${h}`}>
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
                  strokeWidth={(isPrime || isDateLine ? 1.8 : 0.85) * invZ}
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
                    fill={isPrime ? '#F59E0B' : isLight ? '#1E3A8A' : '#C7D2FE'}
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

  // 27. Transit / Schematic Map — Clean octilinear lines & white-ringed interchange stations
  if (activeMapType === 'transit-schematic') {
    return (
      <g className="pointer-events-none" data-map-overlay="transit-schematic">
        {TRANSIT_SCHEMATIC_NETWORK.lines.map((line) => {
          const d = pathGenerator(lineToGeoJson(line.coords));
          if (!d) return null;
          return (
            <g key={line.id}>
              <path
                d={d}
                fill="none"
                stroke={isLight ? '#FFFFFF' : '#020617'}
                strokeWidth={(line.width + 2.2) * invZ}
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
            </g>
          );
        })}
        {TRANSIT_SCHEMATIC_NETWORK.stations.map((st) => {
          const pt = projectVisible(st.lon, st.lat);
          if (!pt) return null;
          const isHub = st.kind === 'interchange';
          return (
            <g key={st.id} transform={`translate(${pt[0]}, ${pt[1]})`}>
              <circle
                r={(isHub ? 5.2 : 3.6) * invZ}
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth={(isHub ? 2.1 : 1.5) * invZ}
              />
              <text
                x={7.5 * invZ}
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
