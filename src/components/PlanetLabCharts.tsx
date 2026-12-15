import { useMemo } from 'react';
import * as SunCalc from 'suncalc';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  evaluateAtmosphereAltitude,
  evaluateEarthSeason,
  type EarthLayerSpec,
} from '../utils/kidPlanetLab';

export interface SolarEphemerisSnapshot {
  solarAltitudeDeg: number;
  solarAzimuthDeg: number;
  compassBearing: string;
  sunriseLabel: string;
  sunsetLabel: string;
  solarNoonLabel: string;
  moonIlluminationPct: number;
  moonPhaseName: string;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

function formatTimeAtLongitude(date: Date | null | undefined, lonDeg: number): string {
  if (!date || Number.isNaN(date.getTime())) return '—';
  const offsetHours = Math.round(lonDeg / 15);
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  const localMinutes = ((utcMinutes + offsetHours * 60) % 1440 + 1440) % 1440;
  const h24 = Math.floor(localMinutes / 60);
  const min = localMinutes % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${period}`;
}

function describeMoonPhase(phase: number): string {
  if (phase < 0.04 || phase > 0.96) return 'New Moon';
  if (phase < 0.22) return 'Waxing Crescent';
  if (phase < 0.28) return 'First Quarter';
  if (phase < 0.46) return 'Waxing Gibbous';
  if (phase < 0.54) return 'Full Moon';
  if (phase < 0.72) return 'Waning Gibbous';
  if (phase < 0.78) return 'Last Quarter';
  return 'Waning Crescent';
}

/**
 * Computes real astronomical solar elevation, azimuth, sunrise/sunset, and lunar illumination
 * using the open-source SunCalc ephemeris library.
 */
export function computeSolarEphemeris(
  latDeg: number,
  lonDeg: number,
  monthIndex: number,
  hour24: number
): SolarEphemerisSnapshot {
  const safeLat = Math.max(-85, Math.min(85, Number.isFinite(latDeg) ? latDeg : 0));
  const safeLon = Math.max(-180, Math.min(180, Number.isFinite(lonDeg) ? lonDeg : 0));
  const safeMonth = ((Math.round(monthIndex) % 12) + 12) % 12;
  const safeHour = ((hour24 % 24) + 24) % 24;

  // Construct UTC timestamp matching local solar time at the chosen longitude on the 20th of the month
  const offsetHours = Math.round(safeLon / 15);
  const utcHourFloat = safeHour - offsetHours;
  const wholeHours = Math.floor(utcHourFloat);
  const minutes = Math.round((utcHourFloat - wholeHours) * 60);
  const refDate = new Date(Date.UTC(2026, safeMonth, 20, wholeHours, minutes, 0));

  const pos = SunCalc.getPosition(refDate, safeLat, safeLon);
  // suncalc v2 returns altitude and azimuth directly in degrees (0° = North, 90° = East, 180° = South)
  const solarAltitudeDeg = Number(pos.altitude.toFixed(1));
  const rawBearing = ((pos.azimuth % 360) + 360) % 360;
  const solarAzimuthDeg = Math.round(rawBearing);
  const compassBearing = COMPASS_POINTS[Math.round(rawBearing / 45) % 8];

  const noonRefDate = new Date(Date.UTC(2026, safeMonth, 20, 12 - offsetHours, 0, 0));
  const times = SunCalc.getTimes(noonRefDate, safeLat, safeLon);

  let sunriseLabel = formatTimeAtLongitude(times.sunrise, safeLon);
  let sunsetLabel = formatTimeAtLongitude(times.sunset, safeLon);
  const solarNoonLabel = formatTimeAtLongitude(times.solarNoon, safeLon);

  if (sunriseLabel === '—' || sunsetLabel === '—') {
    const noonPos = SunCalc.getPosition(noonRefDate, safeLat, safeLon);
    if (noonPos.altitude > 0) {
      sunriseLabel = '24h Sun';
      sunsetLabel = 'Midnight Sun';
    } else {
      sunriseLabel = 'Polar Night';
      sunsetLabel = 'No Sunset';
    }
  }

  const moon = SunCalc.getMoonIllumination(refDate);

  return {
    solarAltitudeDeg,
    solarAzimuthDeg,
    compassBearing,
    sunriseLabel,
    sunsetLabel,
    solarNoonLabel,
    moonIlluminationPct: Math.round(moon.fraction * 100),
    moonPhaseName: describeMoonPhase(moon.phase),
  };
}

// ============================================================================
// 1. EARTH INTERIOR GEOTHERMAL & PRESSURE PROFILE (Recharts)
// ============================================================================
const INTERIOR_PROFILE_DATA = [
  { depthKm: 0, label: '0', tempC: 15, pressureGpa: 0, layer: 'crust' },
  { depthKm: 70, label: '70', tempC: 850, pressureGpa: 2, layer: 'crust' },
  { depthKm: 660, label: '660', tempC: 1650, pressureGpa: 24, layer: 'mantle' },
  { depthKm: 1800, label: '1.8k', tempC: 2450, pressureGpa: 78, layer: 'mantle' },
  { depthKm: 2891, label: '2.9k', tempC: 3700, pressureGpa: 136, layer: 'outer-core' },
  { depthKm: 4000, label: '4.0k', tempC: 4650, pressureGpa: 240, layer: 'outer-core' },
  { depthKm: 5150, label: '5.1k', tempC: 5250, pressureGpa: 330, layer: 'inner-core' },
  { depthKm: 6371, label: '6.4k', tempC: 5500, pressureGpa: 364, layer: 'inner-core' },
] as const;

const LAYER_MARKER_DEPTH: Record<EarthLayerSpec['id'], { depthKm: number; tempC: number; color: string }> = {
  crust: { depthKm: 70, tempC: 850, color: '#0ea5e9' },
  mantle: { depthKm: 1800, tempC: 2450, color: '#ea580c' },
  'outer-core': { depthKm: 4000, tempC: 4650, color: '#f59e0b' },
  'inner-core': { depthKm: 6371, tempC: 5500, color: '#eab308' },
};

export function InteriorProfileChart({
  selectedLayerId,
}: {
  selectedLayerId: EarthLayerSpec['id'];
}) {
  const marker = LAYER_MARKER_DEPTH[selectedLayerId];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Geothermal Gradient (0 → 6,371 km)
        </span>
        <span className="font-mono text-[10px] tabular-nums text-amber-600 dark:text-amber-300">
          °C vs. Depth
        </span>
      </div>
      <div className="h-[132px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={[...INTERIOR_PROFILE_DATA]}
            margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
          >
            <defs>
              <linearGradient id="planetLabGeoGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.35} />
                <stop offset="42%" stopColor="#ea580c" stopOpacity={0.42} />
                <stop offset="78%" stopColor="#f59e0b" stopOpacity={0.48} />
                <stop offset="100%" stopColor="#fde047" stopOpacity={0.55} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
            <XAxis
              dataKey="depthKm"
              type="number"
              domain={[0, 6371]}
              ticks={[0, 2900, 5150, 6371]}
              tickFormatter={(v) => (v === 0 ? '0' : `${(v / 1000).toFixed(1)}k`)}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 6000]}
              ticks={[0, 3000, 6000]}
              tickFormatter={(v) => `${v / 1000}k°`}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value, name) => {
                const num = Number(value ?? 0);
                return name === 'tempC'
                  ? [`${num.toLocaleString()} °C`, 'Temperature']
                  : [`${num} GPa`, 'Pressure'];
              }}
              labelFormatter={(depth) => `Depth: ${Number(depth ?? 0).toLocaleString()} km`}
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: 10,
                fontSize: 11,
                color: '#f8fafc',
              }}
            />
            <Area
              type="monotone"
              dataKey="tempC"
              stroke="#f97316"
              strokeWidth={2}
              fill="url(#planetLabGeoGrad)"
              isAnimationActive={false}
            />
            <ReferenceLine
              x={marker.depthKm}
              stroke={marker.color}
              strokeDasharray="3 3"
              strokeWidth={1.5}
            />
            <ReferenceDot
              x={marker.depthKm}
              y={marker.tempC}
              r={5}
              fill={marker.color}
              stroke="#ffffff"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ============================================================================
// 2. ANNUAL PHOTOPERIOD CURVE (12 Months @ Live Latitude)
// ============================================================================
const MONTH_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] as const;

export function AnnualDaylightChart({
  simLat,
  simMonth,
  onSelectMonth,
}: {
  simLat: number;
  simMonth: number;
  onSelectMonth?: (monthIndex: number) => void;
}) {
  const data = useMemo(
    () =>
      MONTH_SHORT.map((short, idx) => {
        const s = evaluateEarthSeason(idx, simLat);
        return {
          monthIndex: idx,
          label: short,
          monthName: s.monthName,
          daylight: s.daylightHoursAtLat,
          declination: s.solarDeclinationDeg,
        };
      }),
    [simLat]
  );

  const activePoint = data[simMonth] ?? data[0];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Annual Daylight Curve at {Math.abs(simLat)}°{simLat >= 0 ? 'N' : 'S'}
        </span>
        <span className="font-mono text-[10px] tabular-nums text-sky-600 dark:text-sky-400">
          {activePoint.monthName.slice(0, 3)}: {activePoint.daylight}h
        </span>
      </div>
      <div className="h-[132px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
            onClick={(state) => {
              const rawIdx = state?.activeTooltipIndex;
              const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
              if (Number.isInteger(idx) && idx >= 0 && idx <= 11 && onSelectMonth) {
                onSelectMonth(idx);
              }
            }}
          >
            <defs>
              <linearGradient id="planetLabDaylightGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.42} />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 24]}
              ticks={[0, 12, 24]}
              tickFormatter={(v) => `${v}h`}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine y={12} stroke="#64748b" strokeDasharray="2 4" strokeOpacity={0.6} />
            <Tooltip
              formatter={(val) => [`${Number(val ?? 0)} hours`, 'Daylight']}
              labelFormatter={(_, payload) =>
                String((payload?.[0]?.payload as { monthName?: string } | undefined)?.monthName ?? '')
              }
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: 10,
                fontSize: 11,
                color: '#f8fafc',
              }}
            />
            <Area
              type="monotone"
              dataKey="daylight"
              stroke="#f59e0b"
              strokeWidth={2}
              fill="url(#planetLabDaylightGrad)"
              isAnimationActive={false}
            />
            <ReferenceDot
              x={activePoint.label}
              y={activePoint.daylight}
              r={5}
              fill="#38bdf8"
              stroke="#ffffff"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ============================================================================
// 3. ATMOSPHERIC THERMAL PROFILE (ISA 0 -> 600 km + LEO Marker)
// ============================================================================
const ATMOSPHERE_SAMPLES = [0, 5, 11, 20, 32, 50, 70, 85, 100, 150, 250, 408, 600] as const;

export function AtmosphereTempChart({
  simAltitudeKm,
  onSelectAltitudeKm,
}: {
  simAltitudeKm: number;
  onSelectAltitudeKm?: (km: number) => void;
}) {
  const data = useMemo(
    () =>
      ATMOSPHERE_SAMPLES.map((km) => {
        const info = evaluateAtmosphereAltitude(km);
        return {
          km,
          tempC: info.approxTempC,
          layer: info.layerName,
        };
      }),
    []
  );

  const clampedKm = Math.max(0, Math.min(600, simAltitudeKm));
  const currentTemp = evaluateAtmosphereAltitude(clampedKm).approxTempC;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Thermal Profile (0 → 600 km)
        </span>
        <span className="font-mono text-[10px] tabular-nums text-sky-600 dark:text-sky-400">
          {currentTemp}°C @ {clampedKm} km
        </span>
      </div>
      <div className="h-[132px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
            onClick={(state) => {
              const rawIdx = state?.activeTooltipIndex;
              const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
              const target = Number.isInteger(idx) ? data[idx] : undefined;
              if (target && onSelectAltitudeKm) {
                onSelectAltitudeKm(target.km);
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
            <XAxis
              dataKey="km"
              type="number"
              domain={[0, 600]}
              ticks={[0, 100, 300, 600]}
              tickFormatter={(v) => `${v}km`}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[-120, 1200]}
              ticks={[-100, 0, 500, 1100]}
              tickFormatter={(v) => `${v}°`}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine y={0} stroke="#64748b" strokeDasharray="2 3" strokeOpacity={0.5} />
            <ReferenceLine
              x={clampedKm}
              stroke="#38bdf8"
              strokeWidth={1.5}
              strokeDasharray="3 3"
            />
            <Tooltip
              formatter={(val) => [`${Number(val ?? 0)} °C`, 'Temperature']}
              labelFormatter={(km) => `${km} km (${evaluateAtmosphereAltitude(Number(km ?? 0)).layerName})`}
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: 10,
                fontSize: 11,
                color: '#f8fafc',
              }}
            />
            <Line
              type="monotone"
              dataKey="tempC"
              stroke="#38bdf8"
              strokeWidth={2}
              dot={{ r: 2.5, fill: '#38bdf8', strokeWidth: 0 }}
              activeDot={{ r: 5, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
            <ReferenceDot
              x={clampedKm}
              y={currentTemp}
              r={5}
              fill="#f59e0b"
              stroke="#ffffff"
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ============================================================================
// 4. GREAT-CIRCLE ROUTE FLIGHT & LATITUDE PROFILE
// ============================================================================
export function GreatCircleProfileChart({
  fromPoint,
  toPoint,
  distanceKm,
}: {
  fromPoint: { name: string; lat: number; lon: number };
  toPoint: { name: string; lat: number; lon: number };
  distanceKm: number;
}) {
  const data = useMemo(() => {
    const steps = 16;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const toDeg = (r: number) => (r * 180) / Math.PI;
    const lat1 = toRad(fromPoint.lat);
    const lon1 = toRad(fromPoint.lon);
    const lat2 = toRad(toPoint.lat);
    const lon2 = toRad(toPoint.lon);

    const x1 = Math.cos(lat1) * Math.cos(lon1);
    const y1 = Math.cos(lat1) * Math.sin(lon1);
    const z1 = Math.sin(lat1);
    const x2 = Math.cos(lat2) * Math.cos(lon2);
    const y2 = Math.cos(lat2) * Math.sin(lon2);
    const z2 = Math.sin(lat2);

    const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
    const omega = Math.acos(dot);

    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      let x: number;
      let y: number;
      let z: number;
      if (omega < 0.001) {
        x = x1;
        y = y1;
        z = z1;
      } else {
        const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
        const s2 = Math.sin(t * omega) / Math.sin(omega);
        x = s1 * x1 + s2 * x2;
        y = s1 * y1 + s2 * y2;
        z = s1 * z1 + s2 * z2;
      }
      const lat = Number(toDeg(Math.asin(Math.max(-1, Math.min(1, z)))).toFixed(1));
      const kmMark = Math.round(t * distanceKm);
      return {
        pct: Math.round(t * 100),
        kmMark,
        lat,
      };
    });
  }, [fromPoint, toPoint, distanceKm]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Great-Circle Latitude Track
        </span>
        <span className="font-mono text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400">
          {fromPoint.name} → {toPoint.name}
        </span>
      </div>
      <div className="h-[116px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="planetLabRouteGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.35} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
            <XAxis
              dataKey="pct"
              ticks={[0, 50, 100]}
              tickFormatter={(v) => (v === 0 ? 'Start' : v === 100 ? 'End' : '50%')}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[-90, 90]}
              ticks={[-60, 0, 60]}
              tickFormatter={(v) => `${v}°`}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine y={0} stroke="#38bdf8" strokeDasharray="3 3" strokeOpacity={0.7} />
            <Tooltip
              formatter={(val) => {
                const num = Number(val ?? 0);
                return [`${Math.abs(num)}°${num >= 0 ? 'N' : 'S'}`, 'Latitude'];
              }}
              labelFormatter={(_, payload) =>
                `~${Number((payload?.[0]?.payload as { kmMark?: number } | undefined)?.kmMark ?? 0).toLocaleString()} km along route`
              }
              contentStyle={{
                backgroundColor: '#0f172a',
                borderColor: '#334155',
                borderRadius: 10,
                fontSize: 11,
                color: '#f8fafc',
              }}
            />
            <Area
              type="monotone"
              dataKey="lat"
              stroke="#10b981"
              strokeWidth={2}
              fill="url(#planetLabRouteGrad)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
