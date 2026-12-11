import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Clock,
  Compass,
  Coins,
  Moon,
  Plane,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { CountryMetadata, CountryOverviewMetrics } from '../types/atlas';
import { CountryFlag } from './CountryFlag';
import { formatCompactCurrency, formatCompactNumber } from '../utils/atlasMath';
import {
  computeGreatCircleFlight,
  computeSharedBusinessOverlap,
  convertCurrencyAmount,
  FALLBACK_FX_RATES_PER_USD,
  getLocalClockSnapshot,
  MAX_PINNED_COUNTRIES,
  pickCountryOfTheDay,
  POPULAR_CURRENCIES,
  resolveCountryTimezone,
  type FxRatesSnapshot,
} from '../utils/dailyDesk';
import { fetchFxRates } from '../services/dataService';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';

export type DailyDeskTab = 'clock' | 'currency' | 'flight';

interface DailyDeskModalProps {
  open: boolean;
  initialTab?: DailyDeskTab;
  onClose: () => void;
  countries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  pinnedIso3s: string[];
  onTogglePinCountry: (iso3: string) => void;
  selectedIso3: string | null;
  onSelectCountry: (iso3: string) => void;
  onPlayCountryRadio: (iso3: string) => void;
}

function formatUtcHourAsLocal(utcHour: number, localOffsetMinutes: number): string {
  const localHour = ((utcHour + localOffsetMinutes / 60) % 24 + 24) % 24;
  const h = Math.floor(localHour);
  const m = Math.round((localHour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const DailyDeskModal: React.FC<DailyDeskModalProps> = ({
  open,
  initialTab = 'clock',
  onClose,
  countries,
  countriesByIso3,
  overviewByIso3,
  pinnedIso3s,
  onTogglePinCountry,
  selectedIso3,
  onSelectCountry,
  onPlayCountryRadio,
}) => {
  const [activeTab, setActiveTab] = useState<DailyDeskTab>(initialTab);
  const [now, setNow] = useState<Date>(() => new Date());
  const [pinQuery, setPinQuery] = useState('');
  const [clockFormat24, setClockFormat24] = useState(true);
  const [hoveredUtcHour, setHoveredUtcHour] = useState<number | null>(null);

  // Currency converter state
  const [fxSnapshot, setFxSnapshot] = useState<FxRatesSnapshot | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  const [amountInput, setAmountInput] = useState('1000');
  const [fromCurrency, setFromCurrency] = useState('USD');
  const [toCurrency, setToCurrency] = useState('ZAR');

  // Flight calculator state
  const [flightFromIso3, setFlightFromIso3] = useState<string>('ZAF');
  const [flightToIso3, setFlightToIso3] = useState<string>('GBR');

  const panelRef = useRef<HTMLDivElement | null>(null);
  const fxFetchingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setNow(new Date());
    }
  }, [open, initialTab]);

  // Live clock tick while open
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, [open]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Load live ECB exchange rates once when desk opens
  useEffect(() => {
    if (!open || fxSnapshot || fxFetchingRef.current) return;
    fxFetchingRef.current = true;
    let cancelled = false;
    setFxLoading(true);
    fetchFxRates()
      .then((snap) => {
        if (!cancelled) setFxSnapshot(snap);
      })
      .catch(() => {
        if (!cancelled) {
          setFxSnapshot({
            base: 'USD',
            date: new Date().toISOString().slice(0, 10),
            rates: { ...FALLBACK_FX_RATES_PER_USD },
            source: 'fallback',
          });
        }
      })
      .finally(() => {
        fxFetchingRef.current = false;
        if (!cancelled) setFxLoading(false);
      });
    return () => {
      cancelled = true;
      fxFetchingRef.current = false;
    };
  }, [open, fxSnapshot]);

  // Sync default flight pair with selected / pinned countries
  useEffect(() => {
    if (!open) return;
    if (selectedIso3 && countriesByIso3[selectedIso3]) {
      setFlightFromIso3(selectedIso3);
      const other = pinnedIso3s.find((c) => c !== selectedIso3) ?? 'GBR';
      if (other !== selectedIso3) setFlightToIso3(other);
    } else if (pinnedIso3s.length >= 2) {
      setFlightFromIso3(pinnedIso3s[0]);
      setFlightToIso3(pinnedIso3s[1]);
    }
  }, [open, selectedIso3, pinnedIso3s, countriesByIso3]);

  const pinnedCountries = useMemo(
    () =>
      pinnedIso3s
        .map((iso3) => countriesByIso3[iso3])
        .filter((c): c is CountryMetadata => Boolean(c)),
    [pinnedIso3s, countriesByIso3]
  );

  const pinnedClockRows = useMemo(
    () =>
      pinnedCountries.map((country) => {
        const tz = resolveCountryTimezone(country.cca3, country.latlng, now);
        const clock = getLocalClockSnapshot(tz, now);
        return { country, tz, clock };
      }),
    [pinnedCountries, now]
  );

  const overlapSummary = useMemo(
    () => computeSharedBusinessOverlap(pinnedClockRows.map((r) => r.tz)),
    [pinnedClockRows]
  );

  const pinSearchResults = useMemo(() => {
    const q = pinQuery.trim().toLowerCase();
    if (!q) return [];
    return countries
      .filter((c) => !pinnedIso3s.includes(c.cca3))
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.capital.toLowerCase().includes(q) ||
          c.cca3.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [pinQuery, countries, pinnedIso3s]);

  const activeRates = fxSnapshot?.rates ?? FALLBACK_FX_RATES_PER_USD;
  const availableCurrencyCodes = useMemo(() => {
    const known = new Set<string>(['USD', ...Object.keys(activeRates)]);
    return POPULAR_CURRENCIES.filter((c) => known.has(c.code));
  }, [activeRates]);

  const parsedAmount = useMemo(() => {
    const cleaned = amountInput.replace(/,/g, '').trim();
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [amountInput]);

  const convertedValue = useMemo(
    () => convertCurrencyAmount(parsedAmount, fromCurrency, toCurrency, activeRates),
    [parsedAmount, fromCurrency, toCurrency, activeRates]
  );

  const unitRate = useMemo(
    () => convertCurrencyAmount(1, fromCurrency, toCurrency, activeRates),
    [fromCurrency, toCurrency, activeRates]
  );

  const inverseRate = useMemo(
    () => convertCurrencyAmount(1, toCurrency, fromCurrency, activeRates),
    [fromCurrency, toCurrency, activeRates]
  );

  const pinnedQuickCurrencies = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ code: string; countryName: string; iso3: string }> = [];
    const candidates = selectedIso3
      ? [selectedIso3, ...pinnedIso3s]
      : [...pinnedIso3s];
    for (const iso3 of candidates) {
      const c = countriesByIso3[iso3];
      const code = c?.currencies?.[0]?.code?.toUpperCase();
      if (code && !seen.has(code) && (code === 'USD' || Boolean(activeRates[code]))) {
        seen.add(code);
        list.push({ code, countryName: c.name, iso3 });
      }
    }
    return list.slice(0, 6);
  }, [selectedIso3, pinnedIso3s, countriesByIso3, activeRates]);

  const sortedCountries = useMemo(
    () => [...countries].sort((a, b) => a.name.localeCompare(b.name)),
    [countries]
  );

  const flightFromCountry = countriesByIso3[flightFromIso3] ?? pinnedCountries[0] ?? null;
  const flightToCountry = countriesByIso3[flightToIso3] ?? pinnedCountries[1] ?? null;

  const flightEstimate = useMemo(() => {
    if (!flightFromCountry?.latlng || !flightToCountry?.latlng) return null;
    const tzFrom = resolveCountryTimezone(flightFromCountry.cca3, flightFromCountry.latlng, now);
    const tzTo = resolveCountryTimezone(flightToCountry.cca3, flightToCountry.latlng, now);
    return computeGreatCircleFlight(
      flightFromCountry.latlng,
      flightToCountry.latlng,
      tzFrom.offsetMinutes,
      tzTo.offsetMinutes
    );
  }, [flightFromCountry, flightToCountry, now]);

  const countryOfTheDay = useMemo(() => pickCountryOfTheDay(countries), [countries]);
  const cotdOverview = countryOfTheDay ? overviewByIso3[countryOfTheDay.cca3] : undefined;
  const cotdClock = useMemo(() => {
    if (!countryOfTheDay) return null;
    const tz = resolveCountryTimezone(countryOfTheDay.cca3, countryOfTheDay.latlng, now);
    return getLocalClockSnapshot(tz, now);
  }, [countryOfTheDay, now]);

  const localOffsetMinutes = -now.getTimezoneOffset();
  const localTimeStr = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !clockFormat24,
  });

  const handleRefreshFx = async () => {
    setFxLoading(true);
    try {
      const fresh = await fetchFxRates(true);
      setFxSnapshot(fresh);
    } catch {
      // keep existing snapshot
    } finally {
      setFxLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="atlas-modal-scrim fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            ref={panelRef}
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Daily World Desk"
            data-testid="daily-desk-modal"
            className="liquid-glass modal-luminous-shell relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-900/15 dark:border-white/15 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-4 py-3.5 sm:px-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  <h2 className="truncate font-display text-base font-bold tracking-tight text-slate-950 dark:text-white sm:text-lg">
                    World Desk
                  </h2>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  Your local time {localTimeStr}
                  <span aria-hidden="true"> · </span>
                  {pinnedCountries.length} pinned {pinnedCountries.length === 1 ? 'nation' : 'nations'}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                data-testid="close-daily-desk"
                aria-label="Close World Desk"
                className="glass-interactive flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Segmented Tab Strip */}
            <div className="flex items-center gap-1 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.02] px-4 py-2 sm:px-6">
              {(
                [
                  { id: 'clock', label: 'World Clock', icon: Clock },
                  { id: 'currency', label: 'Currency', icon: Coins },
                  { id: 'flight', label: 'Flight & Daily', icon: Plane },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`daily-desk-tab-${id}`}
                    onClick={() => setActiveTab(id)}
                    aria-pressed={active}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-cyan-600 text-white shadow-sm dark:bg-cyan-500/25 dark:text-cyan-100 dark:ring-1 dark:ring-cyan-400/40'
                        : 'text-slate-700 hover:bg-slate-900/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto atlas-scroll p-4 sm:p-6">
              {activeTab === 'clock' && (
                <div className="space-y-5">
                  {/* Top controls: Pin search + 24h toggle */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 max-w-sm">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={pinQuery}
                        onChange={(e) => setPinQuery(e.target.value)}
                        placeholder={
                          pinnedCountries.length >= MAX_PINNED_COUNTRIES
                            ? `Max ${MAX_PINNED_COUNTRIES} pinned — unpin one to add`
                            : 'Pin a country or capital…'
                        }
                        disabled={pinnedCountries.length >= MAX_PINNED_COUNTRIES}
                        data-testid="daily-desk-pin-search"
                        className="h-9 w-full rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-slate-900/60 pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none disabled:opacity-50"
                      />
                      {pinSearchResults.length > 0 && (
                        <div className="absolute left-0 right-0 top-10 z-20 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900 p-1 shadow-xl">
                          {pinSearchResults.map((c) => (
                            <button
                              key={c.cca3}
                              type="button"
                              onClick={() => {
                                onTogglePinCountry(c.cca3);
                                setPinQuery('');
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <CountryFlag
                                  svgUrl={c.flagSvg}
                                  pngUrl={c.flagPng}
                                  alt={c.flagAlt}
                                  iso2={c.cca2}
                                  size="sm"
                                />
                                <span className="truncate font-medium text-slate-900 dark:text-white">
                                  {c.name}
                                </span>
                                <span className="truncate text-slate-500 dark:text-slate-400">
                                  {c.capital}
                                </span>
                              </span>
                              <Plus className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setClockFormat24((v) => !v)}
                      className="self-start sm:self-auto rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] whitespace-nowrap"
                    >
                      Format: {clockFormat24 ? '24-hour' : '12-hour'}
                    </button>
                  </div>

                  {/* Pinned Country Clocks */}
                  {pinnedClockRows.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-900/15 dark:border-white/15 p-6 text-center text-xs text-slate-600 dark:text-slate-400">
                      Search above to pin your everyday countries for live clocks and meeting overlap.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-900/8 dark:divide-white/8 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/65 dark:bg-slate-950/35">
                      {pinnedClockRows.map(({ country, clock }) => {
                        const diffStr =
                          clock.diffHoursFromLocal === 0
                            ? 'Local'
                            : clock.diffHoursFromLocal > 0
                            ? `+${clock.diffHoursFromLocal}h`
                            : `${clock.diffHoursFromLocal}h`;
                        return (
                          <div
                            key={country.cca3}
                            className="flex items-center justify-between gap-3 px-3.5 py-3 sm:px-4"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <CountryFlag
                                svgUrl={country.flagSvg}
                                pngUrl={country.flagPng}
                                alt={country.flagAlt}
                                iso2={country.cca2}
                                size="md"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                                    {country.name}
                                  </span>
                                  {clock.isDaytime ? (
                                    <Sun
                                      className="h-3.5 w-3.5 shrink-0 text-amber-500"
                                      aria-label="Daytime"
                                    />
                                  ) : (
                                    <Moon
                                      className="h-3.5 w-3.5 shrink-0 text-indigo-400"
                                      aria-label="Nighttime"
                                    />
                                  )}
                                </div>
                                <p className="truncate text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {country.capital}
                                  <span aria-hidden="true"> · </span>
                                  {clock.offsetLabel} ({diffStr})
                                  <span aria-hidden="true"> · </span>
                                  <span
                                    className={
                                      clock.isBusinessHours
                                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {clock.isBusinessHours ? 'Work hours' : 'Off hours'}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right">
                                <div className="font-mono text-base font-bold tracking-tight text-slate-950 dark:text-white tabular-nums sm:text-lg">
                                  {clockFormat24 ? clock.time24 : clock.time12}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {clock.dayLabel}
                                </div>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectCountry(country.cca3);
                                    onClose();
                                  }}
                                  title={`Fly to ${country.name}`}
                                  aria-label={`Fly to ${country.name}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-300"
                                >
                                  <Compass className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onPlayCountryRadio(country.cca3);
                                    onClose();
                                  }}
                                  title={`Listen to live radio from ${country.name}`}
                                  aria-label={`Listen to live radio from ${country.name}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-300"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onTogglePinCountry(country.cca3)}
                                  title={`Unpin ${country.name}`}
                                  aria-label={`Unpin ${country.name}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 24-Hour Shared Working-Hours Overlap */}
                  {pinnedClockRows.length >= 2 && (
                    <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-950/30 p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          Shared Working-Hours Window
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {overlapSummary.allOverlapCount > 0 && overlapSummary.bestWindowUtcStart !== null ? (
                            <>
                              Best overlap:{' '}
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatUtcHourAsLocal(overlapSummary.bestWindowUtcStart, localOffsetMinutes)}–
                                {formatUtcHourAsLocal(
                                  (overlapSummary.bestWindowUtcStart + overlapSummary.bestWindowDuration) % 24,
                                  localOffsetMinutes
                                )}{' '}
                                local
                              </span>{' '}
                              ({overlapSummary.allOverlapCount}h all open)
                            </>
                          ) : overlapSummary.bestWindowUtcStart !== null ? (
                            <>
                              Peak overlap starts{' '}
                              <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                                {formatUtcHourAsLocal(overlapSummary.bestWindowUtcStart, localOffsetMinutes)} local
                              </span>
                            </>
                          ) : (
                            'Add 2+ countries to compare hours'
                          )}
                        </p>
                      </div>

                      <div
                        className="mt-3 grid grid-cols-12 gap-1 sm:grid-cols-24"
                        role="group"
                        aria-label="24-hour UTC overlap grid"
                      >
                        {overlapSummary.hours.map((slot) => {
                          const ratio =
                            slot.totalCount > 0 ? slot.inBusinessCount / slot.totalCount : 0;
                          const isCurrentUtc = slot.utcHour === now.getUTCHours();
                          const bgClass = slot.allInBusiness
                            ? 'bg-emerald-500/80 dark:bg-emerald-400/75 text-white dark:text-slate-950'
                            : ratio >= 0.5
                            ? 'bg-cyan-500/45 dark:bg-cyan-400/35 text-slate-900 dark:text-cyan-100'
                            : 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-500 dark:text-slate-400';
                          return (
                            <button
                              key={slot.utcHour}
                              type="button"
                              onMouseEnter={() => setHoveredUtcHour(slot.utcHour)}
                              onMouseLeave={() => setHoveredUtcHour(null)}
                              onFocus={() => setHoveredUtcHour(slot.utcHour)}
                              onBlur={() => setHoveredUtcHour(null)}
                              className={`flex h-8 flex-col items-center justify-center rounded text-[10px] font-mono tabular-nums transition-transform hover:scale-105 ${bgClass} ${
                                isCurrentUtc ? 'ring-2 ring-slate-950 dark:ring-white' : ''
                              }`}
                              title={`${String(slot.utcHour).padStart(2, '0')}:00 UTC · ${slot.inBusinessCount}/${slot.totalCount} in work hours`}
                            >
                              {String(slot.utcHour).padStart(2, '0')}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {hoveredUtcHour !== null ? (
                          <span>
                            At {String(hoveredUtcHour).padStart(2, '0')}:00 UTC:{' '}
                            {pinnedClockRows
                              .map((r, i) => {
                                const h = overlapSummary.hours[hoveredUtcHour]?.localHours[i] ?? 0;
                                return `${r.country.cca3} ${String(Math.floor(h)).padStart(2, '0')}:00`;
                              })
                              .join(' · ')}
                          </span>
                        ) : (
                          <span>Hover any UTC hour cell to preview local time in every pinned nation.</span>
                        )}
                        <span>Green = all working · Ring = current UTC hour</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'currency' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-slate-950/35 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                          Live Currency Converter
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {fxSnapshot?.source === 'ecb-live'
                            ? `European Central Bank rates · ${fxSnapshot.date}`
                            : fxLoading
                            ? 'Fetching live ECB exchange rates…'
                            : 'Reference rates (offline mode)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRefreshFx}
                        disabled={fxLoading}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${fxLoading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {/* Input + Pair Controls */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.25fr)_auto_minmax(0,1fr)]">
                      <div className="min-w-0">
                        <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                          Amount &amp; From
                        </label>
                        <div className="flex min-w-0 gap-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="any"
                            value={amountInput}
                            onChange={(e) => setAmountInput(e.target.value)}
                            data-testid="fx-amount-input"
                            aria-label="Amount to convert"
                            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white dark:bg-slate-900/70 px-3 font-mono text-sm font-semibold text-slate-950 dark:text-white tabular-nums focus:border-cyan-500 focus:outline-none"
                          />
                          <select
                            value={fromCurrency}
                            onChange={(e) => setFromCurrency(e.target.value)}
                            aria-label="From currency"
                            data-testid="fx-from-select"
                            className="h-10 min-w-0 w-36 shrink-0 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white dark:bg-slate-900/70 px-2.5 font-mono text-xs font-semibold text-slate-950 dark:text-white focus:border-cyan-500 focus:outline-none"
                          >
                            {availableCurrencyCodes.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code} · {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-end justify-center pb-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFromCurrency(toCurrency);
                            setToCurrency(fromCurrency);
                          }}
                          aria-label="Swap currencies"
                          data-testid="fx-swap-btn"
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 hover:text-cyan-700 dark:hover:text-cyan-300"
                        >
                          <ArrowLeftRight className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="min-w-0">
                        <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                          Convert To
                        </label>
                        <select
                          value={toCurrency}
                          onChange={(e) => setToCurrency(e.target.value)}
                          aria-label="Target currency"
                          data-testid="fx-to-select"
                          className="h-10 min-w-0 w-full rounded-lg border border-slate-900/12 dark:border-white/12 bg-white dark:bg-slate-900/70 px-3 font-mono text-xs font-semibold text-slate-950 dark:text-white focus:border-cyan-500 focus:outline-none"
                        >
                          {availableCurrencyCodes.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.code} · {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Quick Amount Presets */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {['100', '500', '1000', '5000', '10000'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setAmountInput(preset)}
                          className={`rounded-md px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                            amountInput === preset
                              ? 'bg-cyan-600 text-white dark:bg-cyan-500/25 dark:text-cyan-100'
                              : 'bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.1] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          {Number(preset).toLocaleString()}
                        </button>
                      ))}
                    </div>

                    {/* Result Readout */}
                    <div className="mt-5 border-t border-slate-900/10 dark:border-white/10 pt-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {parsedAmount.toLocaleString()} {fromCurrency} equals
                      </div>
                      <div
                        data-testid="fx-result-value"
                        className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-950 dark:text-white tabular-nums sm:text-3xl"
                      >
                        {convertedValue !== null
                          ? `${convertedValue.toLocaleString(undefined, {
                              minimumFractionDigits: convertedValue >= 100 ? 2 : 4,
                              maximumFractionDigits: convertedValue >= 100 ? 2 : 4,
                            })} ${toCurrency}`
                          : 'Unavailable'}
                      </div>
                      {unitRate !== null && inverseRate !== null && (
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                          1 {fromCurrency} = {unitRate.toFixed(4)} {toCurrency}
                          <span aria-hidden="true"> · </span>
                          1 {toCurrency} = {inverseRate.toFixed(4)} {fromCurrency}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quick-Load From Pinned Nations */}
                  {pinnedQuickCurrencies.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Quick Set Target From Your Nations
                      </h4>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {pinnedQuickCurrencies.map((item) => {
                          const rate = convertCurrencyAmount(1, fromCurrency, item.code, activeRates);
                          return (
                            <button
                              key={item.code}
                              type="button"
                              onClick={() => setToCurrency(item.code)}
                              className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors ${
                                toCurrency === item.code
                                  ? 'border-cyan-500/50 bg-cyan-500/12 dark:bg-cyan-500/18'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/65 dark:bg-white/[0.04] hover:border-cyan-500/35'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-mono text-xs font-bold text-slate-950 dark:text-white">
                                  {item.code}
                                </div>
                                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.countryName}
                                </div>
                              </div>
                              {rate !== null && (
                                <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums shrink-0 ml-2">
                                  {rate >= 100 ? rate.toFixed(1) : rate.toFixed(2)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'flight' && (
                <div className="space-y-5">
                  {/* Great-Circle Flight & Jet-Lag Calculator */}
                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-slate-950/35 p-4 sm:p-5">
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                      Flight Distance &amp; Jet-Lag Estimator
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Great-circle distance, estimated nonstop jet time, and timezone shift.
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                      <select
                        value={flightFromIso3}
                        onChange={(e) => setFlightFromIso3(e.target.value)}
                        aria-label="Origin country"
                        data-testid="flight-from-select"
                        className="h-10 min-w-0 w-full rounded-lg border border-slate-900/12 dark:border-white/12 bg-white dark:bg-slate-900/70 px-3 text-xs font-medium text-slate-950 dark:text-white focus:border-cyan-500 focus:outline-none"
                      >
                        {sortedCountries.map((c) => (
                          <option key={c.cca3} value={c.cca3}>
                            {c.name} ({c.capital})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setFlightFromIso3(flightToIso3);
                          setFlightToIso3(flightFromIso3);
                        }}
                        aria-label="Swap flight route"
                        className="flex h-10 w-10 shrink-0 items-center justify-center self-center justify-self-center rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
                      >
                        <ArrowLeftRight className="h-4 w-4" />
                      </button>

                      <select
                        value={flightToIso3}
                        onChange={(e) => setFlightToIso3(e.target.value)}
                        aria-label="Destination country"
                        data-testid="flight-to-select"
                        className="h-10 min-w-0 w-full rounded-lg border border-slate-900/12 dark:border-white/12 bg-white dark:bg-slate-900/70 px-3 text-xs font-medium text-slate-950 dark:text-white focus:border-cyan-500 focus:outline-none"
                      >
                        {sortedCountries.map((c) => (
                          <option key={c.cca3} value={c.cca3}>
                            {c.name} ({c.capital})
                          </option>
                        ))}
                      </select>
                    </div>

                    {flightEstimate && (
                      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-900/10 dark:border-white/10 pt-4">
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Distance
                          </div>
                          <div
                            data-testid="flight-distance-value"
                            className="mt-0.5 font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums"
                          >
                            {flightEstimate.distanceKm.toLocaleString()} km
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {flightEstimate.distanceMiles.toLocaleString()} miles
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Est. Nonstop
                          </div>
                          <div className="mt-0.5 font-mono text-lg font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                            {flightEstimate.flightLabel}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Cruise ~860 km/h
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Time Shift
                          </div>
                          <div className="mt-0.5 font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums">
                            {flightEstimate.timeDiffLabel}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            At destination
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Country of the Day */}
                  {countryOfTheDay && (
                    <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-slate-950/35 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CountryFlag
                            svgUrl={countryOfTheDay.flagSvg}
                            pngUrl={countryOfTheDay.flagPng}
                            alt={countryOfTheDay.flagAlt}
                            iso2={countryOfTheDay.cca2}
                            size="lg"
                            waving
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                              Country of the Day
                            </div>
                            <h4 className="truncate font-display text-lg font-bold text-slate-950 dark:text-white">
                              {countryOfTheDay.name}
                            </h4>
                            <p className="truncate text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                              {countryOfTheDay.capital}
                              <span aria-hidden="true"> · </span>
                              {countryOfTheDay.subregion || countryOfTheDay.region}
                              {cotdClock && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  Local {cotdClock.time24}
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {cotdOverview?.population?.value !== null && cotdOverview?.population?.value !== undefined && (
                          <span>
                            Population{' '}
                            <strong className="font-mono text-slate-950 dark:text-white">
                              {formatCompactNumber(cotdOverview.population.value)}
                            </strong>
                          </span>
                        )}
                        {cotdOverview?.gdp?.value !== null && cotdOverview?.gdp?.value !== undefined && (
                          <span>
                            GDP{' '}
                            <strong className="font-mono text-slate-950 dark:text-white">
                              {formatCompactCurrency(cotdOverview.gdp.value)}
                            </strong>
                          </span>
                        )}
                        {countryOfTheDay.currencies?.[0] && (
                          <span>
                            Currency{' '}
                            <strong className="font-mono text-slate-950 dark:text-white">
                              {countryOfTheDay.currencies[0].code}
                            </strong>
                          </span>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCountry(countryOfTheDay.cca3);
                            onClose();
                          }}
                          className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          <span>Fly &amp; Explore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onPlayCountryRadio(countryOfTheDay.cca3);
                            onClose();
                          }}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-cyan-500/40"
                        >
                          <Radio className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>Tune Live Radio</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
