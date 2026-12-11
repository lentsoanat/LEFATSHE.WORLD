import type { CountryMetadata } from '../types/atlas';

export const PINNED_COUNTRIES_STORAGE_KEY = 'lefatshe:pinned-countries:v1';
export const RECENT_COUNTRIES_STORAGE_KEY = 'lefatshe:recent-countries:v1';
export const DEFAULT_PINNED_ISO3S: readonly string[] = ['ZAF', 'GBR', 'USA', 'JPN'];
export const MAX_PINNED_COUNTRIES = 8;
export const MAX_RECENT_COUNTRIES = 8;

export interface ResolvedTimezone {
  iana?: string;
  /** Standard or current offset from UTC in minutes (east positive, e.g., +120 for UTC+2). */
  offsetMinutes: number;
  label: string;
}

export interface LocalClockSnapshot {
  time24: string;
  time12: string;
  hour24: number;
  minute: number;
  dayLabel: string;
  isBusinessHours: boolean;
  isDaytime: boolean;
  diffHoursFromLocal: number;
  offsetLabel: string;
}

export interface SharedOverlapHour {
  utcHour: number;
  inBusinessCount: number;
  totalCount: number;
  allInBusiness: boolean;
  localHours: number[];
}

export interface SharedOverlapSummary {
  hours: SharedOverlapHour[];
  bestWindowUtcStart: number | null;
  bestWindowDuration: number;
  allOverlapCount: number;
}

export interface GreatCircleFlightEstimate {
  distanceKm: number;
  distanceMiles: number;
  flightMinutes: number;
  flightLabel: string;
  timeDiffHours: number;
  timeDiffLabel: string;
}

export interface FxRatesSnapshot {
  base: string;
  date: string;
  rates: Record<string, number>;
  source: 'ecb-live' | 'fallback';
}

/**
 * Canonical IANA timezones for primary capitals/financial centers across 90+ countries.
 * Countries not listed fall back seamlessly to solar longitude offset (`Math.round(lon / 15)`).
 */
const CANONICAL_IANA_BY_ISO3: Record<string, string> = {
  AFG: 'Asia/Kabul',
  AGO: 'Africa/Luanda',
  ARE: 'Asia/Dubai',
  ARG: 'America/Argentina/Buenos_Aires',
  AUS: 'Australia/Sydney',
  AUT: 'Europe/Vienna',
  BEL: 'Europe/Brussels',
  BGD: 'Asia/Dhaka',
  BGR: 'Europe/Sofia',
  BHR: 'Asia/Bahrain',
  BOL: 'America/La_Paz',
  BRA: 'America/Sao_Paulo',
  BWA: 'Africa/Gaborone',
  CAN: 'America/Toronto',
  CHE: 'Europe/Zurich',
  CHL: 'America/Santiago',
  CHN: 'Asia/Shanghai',
  CIV: 'Africa/Abidjan',
  CMR: 'Africa/Douala',
  COD: 'Africa/Kinshasa',
  COL: 'America/Bogota',
  CRI: 'America/Costa_Rica',
  CUB: 'America/Havana',
  CZE: 'Europe/Prague',
  DEU: 'Europe/Berlin',
  DNK: 'Europe/Copenhagen',
  DOM: 'America/Santo_Domingo',
  DZA: 'Africa/Algiers',
  ECU: 'America/Guayaquil',
  EGY: 'Africa/Cairo',
  ESP: 'Europe/Madrid',
  EST: 'Europe/Tallinn',
  ETH: 'Africa/Addis_Ababa',
  FIN: 'Europe/Helsinki',
  FRA: 'Europe/Paris',
  GBR: 'Europe/London',
  GHA: 'Africa/Accra',
  GRC: 'Europe/Athens',
  HKG: 'Asia/Hong_Kong',
  HRV: 'Europe/Zagreb',
  HUN: 'Europe/Budapest',
  IDN: 'Asia/Jakarta',
  IND: 'Asia/Kolkata',
  IRL: 'Europe/Dublin',
  IRN: 'Asia/Tehran',
  IRQ: 'Asia/Baghdad',
  ISL: 'Atlantic/Reykjavik',
  ISR: 'Asia/Jerusalem',
  ITA: 'Europe/Rome',
  JAM: 'America/Jamaica',
  JOR: 'Asia/Amman',
  JPN: 'Asia/Tokyo',
  KAZ: 'Asia/Almaty',
  KEN: 'Africa/Nairobi',
  KHM: 'Asia/Phnom_Penh',
  KOR: 'Asia/Seoul',
  KWT: 'Asia/Kuwait',
  LBN: 'Asia/Beirut',
  LKA: 'Asia/Colombo',
  LSO: 'Africa/Maseru',
  LTU: 'Europe/Vilnius',
  LUX: 'Europe/Luxembourg',
  LVA: 'Europe/Riga',
  MAR: 'Africa/Casablanca',
  MEX: 'America/Mexico_City',
  MMR: 'Asia/Yangon',
  MNG: 'Asia/Ulaanbaatar',
  MOZ: 'Africa/Maputo',
  MUS: 'Indian/Mauritius',
  MYS: 'Asia/Kuala_Lumpur',
  NAM: 'Africa/Windhoek',
  NGA: 'Africa/Lagos',
  NLD: 'Europe/Amsterdam',
  NOR: 'Europe/Oslo',
  NPL: 'Asia/Kathmandu',
  NZL: 'Pacific/Auckland',
  OMN: 'Asia/Muscat',
  PAK: 'Asia/Karachi',
  PAN: 'America/Panama',
  PER: 'America/Lima',
  PHL: 'Asia/Manila',
  POL: 'Europe/Warsaw',
  PRT: 'Europe/Lisbon',
  PRY: 'America/Asuncion',
  QAT: 'Asia/Qatar',
  ROU: 'Europe/Bucharest',
  RUS: 'Europe/Moscow',
  RWA: 'Africa/Kigali',
  SAU: 'Asia/Riyadh',
  SDN: 'Africa/Khartoum',
  SEN: 'Africa/Dakar',
  SGP: 'Asia/Singapore',
  SRB: 'Europe/Belgrade',
  SVK: 'Europe/Bratislava',
  SVN: 'Europe/Ljubljana',
  SWE: 'Europe/Stockholm',
  SWZ: 'Africa/Mbabane',
  THA: 'Asia/Bangkok',
  TUN: 'Africa/Tunis',
  TUR: 'Europe/Istanbul',
  TWN: 'Asia/Taipei',
  TZA: 'Africa/Dar_es_Salaam',
  UGA: 'Africa/Kampala',
  UKR: 'Europe/Kyiv',
  URY: 'America/Montevideo',
  USA: 'America/New_York',
  UZB: 'Asia/Tashkent',
  VEN: 'America/Caracas',
  VNM: 'Asia/Ho_Chi_Minh',
  ZAF: 'Africa/Johannesburg',
  ZMB: 'Africa/Lusaka',
  ZWE: 'Africa/Harare',
};

/** Offline-safe fallback FX rates (per 1 USD) used strictly when live ECB feed is unavailable. */
export const FALLBACK_FX_RATES_PER_USD: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  ZAR: 18.4,
  JPY: 152.5,
  CNY: 7.24,
  INR: 83.6,
  AUD: 1.53,
  CAD: 1.37,
  CHF: 0.88,
  BRL: 5.18,
  MXN: 17.1,
  KRW: 1365,
  SGD: 1.34,
  HKD: 7.82,
  NOK: 10.8,
  SEK: 10.6,
  NZD: 1.66,
  TRY: 32.4,
  PLN: 3.98,
  THB: 36.2,
  IDR: 15950,
  MYR: 4.72,
  PHP: 57.1,
  CZK: 23.2,
  HUF: 362,
  ILS: 3.72,
  DKK: 6.86,
  RON: 4.58,
  ISK: 139,
  BGN: 1.8,
};

export const POPULAR_CURRENCIES: ReadonlyArray<{ code: string; name: string; symbol: string }> = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'Fr' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican Peso', symbol: '$' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr' },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'ILS', name: 'Israeli Shekel', symbol: '₪' },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč' },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr' },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft' },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei' },
  { code: 'ISK', name: 'Icelandic Krona', symbol: 'kr' },
];

export function formatUtcOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return 'UTC';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(Math.round(offsetMinutes));
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0
    ? `UTC${sign}${hours}`
    : `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

function computeIanaOffsetMinutes(iana: string, now: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: iana,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map: Record<string, number> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = Number(part.value);
      }
    }
    const hour = map.hour === 24 ? 0 : (map.hour ?? 0);
    const asUtcMs = Date.UTC(
      map.year ?? now.getUTCFullYear(),
      (map.month ?? now.getUTCMonth() + 1) - 1,
      map.day ?? now.getUTCDate(),
      hour,
      map.minute ?? 0,
      map.second ?? 0
    );
    return Math.round((asUtcMs - now.getTime()) / 60000);
  } catch {
    return null;
  }
}

export function resolveCountryTimezone(
  iso3: string,
  latlng?: [number, number] | null,
  now: Date = new Date()
): ResolvedTimezone {
  const code = iso3.toUpperCase();
  const iana = CANONICAL_IANA_BY_ISO3[code];
  if (iana) {
    const offsetMinutes = computeIanaOffsetMinutes(iana, now);
    if (offsetMinutes !== null) {
      return {
        iana,
        offsetMinutes,
        label: formatUtcOffsetLabel(offsetMinutes),
      };
    }
  }

  const lon = Array.isArray(latlng) && Number.isFinite(latlng[1]) ? latlng[1] : 0;
  const approxHours = Math.max(-12, Math.min(14, Math.round(lon / 15)));
  const offsetMinutes = approxHours * 60;
  return {
    offsetMinutes,
    label: formatUtcOffsetLabel(offsetMinutes),
  };
}

export function getLocalClockSnapshot(
  tz: ResolvedTimezone,
  now: Date = new Date()
): LocalClockSnapshot {
  const shiftedMs = now.getTime() + tz.offsetMinutes * 60_000;
  const shifted = new Date(shiftedMs);

  const hour24 = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const time24 = `${pad2(hour24)}:${pad2(minute)}`;

  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const meridiem = hour24 >= 12 ? 'PM' : 'AM';
  const time12 = `${h12}:${pad2(minute)} ${meridiem}`;

  // Compare calendar day vs user's local clock
  const localDayKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const targetDayKey = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  let dayLabel = 'Today';
  if (targetDayKey > localDayKey) dayLabel = 'Tomorrow';
  else if (targetDayKey < localDayKey) dayLabel = 'Yesterday';

  const localOffsetMinutes = -now.getTimezoneOffset();
  const diffHoursFromLocal = Math.round(((tz.offsetMinutes - localOffsetMinutes) / 60) * 10) / 10;

  return {
    time24,
    time12,
    hour24,
    minute,
    dayLabel,
    isBusinessHours: hour24 >= 9 && hour24 < 17,
    isDaytime: hour24 >= 6 && hour24 < 19,
    diffHoursFromLocal,
    offsetLabel: tz.label,
  };
}

export function computeSharedBusinessOverlap(
  timezones: readonly ResolvedTimezone[]
): SharedOverlapSummary {
  const totalCount = timezones.length;
  const hours: SharedOverlapHour[] = [];

  for (let utcHour = 0; utcHour < 24; utcHour++) {
    const localHours = timezones.map((tz) => {
      const shifted = (utcHour + tz.offsetMinutes / 60) % 24;
      return (shifted + 24) % 24;
    });
    const inBusinessCount = localHours.filter((h) => h >= 8.5 && h < 18).length;
    hours.push({
      utcHour,
      inBusinessCount,
      totalCount,
      allInBusiness: totalCount > 0 && inBusinessCount === totalCount,
      localHours,
    });
  }

  // Find longest contiguous window of `allInBusiness` (or highest overlap count if none)
  const targetCount =
    hours.some((h) => h.allInBusiness)
      ? totalCount
      : Math.max(0, ...hours.map((h) => h.inBusinessCount));

  let bestStart: number | null = null;
  let bestLen = 0;

  if (targetCount > 0) {
    // Double the ring to detect windows crossing midnight UTC
    let runStart = -1;
    let runLen = 0;
    for (let i = 0; i < 48; i++) {
      const h = hours[i % 24];
      const qualifies = h.inBusinessCount >= targetCount;
      if (qualifies) {
        if (runStart === -1) runStart = i;
        runLen = Math.min(24, runLen + 1);
        if (runLen > bestLen) {
          bestLen = runLen;
          bestStart = runStart % 24;
        }
      } else {
        runStart = -1;
        runLen = 0;
      }
    }
  }

  return {
    hours,
    bestWindowUtcStart: bestStart,
    bestWindowDuration: bestLen,
    allOverlapCount: hours.filter((h) => h.allInBusiness).length,
  };
}

export function computeGreatCircleFlight(
  fromLatLng: [number, number],
  toLatLng: [number, number],
  fromOffsetMinutes: number,
  toOffsetMinutes: number
): GreatCircleFlightEstimate {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const [lat1, lon1] = fromLatLng;
  const [lat2, lon2] = toLatLng;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  const distanceKm = Math.round(6371 * c);
  const distanceMiles = Math.round(distanceKm * 0.621371);

  // Typical commercial jet cruise ~860 km/h + 35m climb/descent overhead (0m if same location)
  const flightMinutes =
    distanceKm < 25 ? 0 : Math.round((distanceKm / 860) * 60 + 35);
  const fh = Math.floor(flightMinutes / 60);
  const fm = flightMinutes % 60;
  const flightLabel =
    flightMinutes === 0 ? 'Local' : fh === 0 ? `${fm}m` : `${fh}h ${fm}m`;

  const timeDiffHours =
    Math.round(((toOffsetMinutes - fromOffsetMinutes) / 60) * 10) / 10;
  const timeDiffLabel =
    timeDiffHours === 0
      ? 'Same time'
      : timeDiffHours > 0
      ? `+${timeDiffHours}h ahead`
      : `${timeDiffHours}h behind`;

  return {
    distanceKm,
    distanceMiles,
    flightMinutes,
    flightLabel,
    timeDiffHours,
    timeDiffLabel,
  };
}

export function convertCurrencyAmount(
  amount: number,
  fromCode: string,
  toCode: string,
  ratesPerUsd: Record<string, number>
): number | null {
  if (!Number.isFinite(amount)) return null;
  const from = fromCode.toUpperCase();
  const to = toCode.toUpperCase();
  if (from === to) return amount;

  const fromRate = from === 'USD' ? 1 : ratesPerUsd[from];
  const toRate = to === 'USD' ? 1 : ratesPerUsd[to];
  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return null;
  }
  return (amount / fromRate) * toRate;
}

export function pickCountryOfTheDay(
  countries: readonly CountryMetadata[],
  dateKey?: string
): CountryMetadata | null {
  if (!countries.length) return null;
  const eligible = countries.filter(
    (c) => Boolean(c.cca3 && c.name && c.capital && c.flagSvg)
  );
  const pool = eligible.length > 0 ? eligible : countries;
  const sorted = [...pool].sort((a, b) => a.cca3.localeCompare(b.cca3));

  const now = new Date();
  const key =
    dateKey ??
    `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(
      now.getUTCDate()
    ).padStart(2, '0')}`;

  // Deterministic FNV-1a hash of YYYY-MM-DD
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = Math.abs(hash) % sorted.length;
  return sorted[index] ?? null;
}

export function loadPinnedCountries(): string[] {
  try {
    const raw = window.localStorage.getItem(PINNED_COUNTRIES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_PINNED_ISO3S];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_PINNED_ISO3S];
    const cleaned = parsed
      .filter((code): code is string => typeof code === 'string' && code.length === 3)
      .map((code) => code.toUpperCase());
    return Array.from(new Set(cleaned)).slice(0, MAX_PINNED_COUNTRIES);
  } catch {
    return [...DEFAULT_PINNED_ISO3S];
  }
}

export function savePinnedCountries(iso3s: readonly string[]): void {
  try {
    const cleaned = Array.from(
      new Set(iso3s.map((c) => c.toUpperCase()).filter((c) => c.length === 3))
    ).slice(0, MAX_PINNED_COUNTRIES);
    window.localStorage.setItem(PINNED_COUNTRIES_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage quota / private mode
  }
}

export function togglePinnedCountry(current: readonly string[], iso3: string): string[] {
  const code = iso3.toUpperCase();
  if (current.includes(code)) {
    return current.filter((c) => c !== code);
  }
  return [code, ...current].slice(0, MAX_PINNED_COUNTRIES);
}

export function loadRecentCountries(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_COUNTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((code): code is string => typeof code === 'string' && code.length === 3)
          .map((code) => code.toUpperCase())
      )
    ).slice(0, MAX_RECENT_COUNTRIES);
  } catch {
    return [];
  }
}

export function recordRecentCountry(current: readonly string[], iso3: string): string[] {
  const code = iso3.toUpperCase();
  const next = [code, ...current.filter((c) => c !== code)].slice(0, MAX_RECENT_COUNTRIES);
  try {
    window.localStorage.setItem(RECENT_COUNTRIES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
