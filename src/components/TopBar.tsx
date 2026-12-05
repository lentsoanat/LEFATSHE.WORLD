import React, { useMemo, useRef, useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Compass,
  Contrast,
  Eye,
  GitCompareArrows,
  Globe2,
  Info,
  MapPin,
  Moon,
  RefreshCw,
  Satellite,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type {
  AfricaSubregion,
  ContinentId,
  CountryMetadata,
  CountryOverviewMetrics,
  MapParticleLayers,
  RegionFocus,
  UniversalSearchSuggestion,
  ViewVisibilityConfig,
  VisualTheme,
} from '../types/atlas';
import {
  CONTINENT_BY_ID,
  CONTINENT_CATALOG,
  getRegionLabel,
  isContinentId,
} from '../data/continents';
import {
  filterCountries,
  formatCompactCurrency,
  matchesRegionFocus,
} from '../utils/atlasMath';
import { parseUniversalSearchQuery } from '../utils/intelligenceUtils';
import {
  IOS_SNAPPY_SPRING,
  TACTILE_TAP,
  popoverZoomVariants,
} from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';

interface TopBarProps {
  regionFocus: RegionFocus;
  subregion: AfricaSubregion;
  visualTheme: VisualTheme;
  reducedTransparency: boolean;
  viewVisibility: ViewVisibilityConfig;
  particleLayers: MapParticleLayers;
  weatherPanelOpen: boolean;
  autoFlowPopup: boolean;
  oceanTurmoilCount: number;
  weatherDisruptionsCount: number;
  countries: CountryMetadata[];
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  compareCount: number;
  lastUpdatedTs: number | null;
  isRefreshing: boolean;
  onChangeRegion: (region: RegionFocus) => void;
  onChangeVisualTheme: (theme: VisualTheme) => void;
  onToggleReducedTransparency: () => void;
  onToggleViewVisibility: (key: keyof ViewVisibilityConfig) => void;
  onToggleParticleLayer: (layer: keyof MapParticleLayers) => void;
  onToggleWeatherPanel: () => void;
  onToggleAutoFlowPopup: () => void;
  onSetAllVisibility: (visible: boolean) => void;
  onCleanMapView: () => void;
  onSelectCountry: (country: CountryMetadata) => void;
  onSelectSuggestion: (suggestion: UniversalSearchSuggestion) => void;
  onOpenCompare: () => void;
  onRefreshLive: () => void;
  onOpenSources: () => void;
}

const THEME_OPTIONS: Array<{
  id: VisualTheme;
  label: string;
  title: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dark', label: 'Dark', title: 'Dark Atlas mode (Press T to cycle)', Icon: Moon },
  { id: 'light', label: 'Light', title: 'Light Atlas mode (Press T to cycle)', Icon: Sun },
  {
    id: 'photoreal',
    label: 'Satellite',
    title: 'Photorealism NASA Blue Marble Earth mode (Press T to cycle)',
    Icon: Satellite,
  },
];

export function TopBar({
  regionFocus,
  subregion,
  visualTheme,
  reducedTransparency,
  viewVisibility,
  particleLayers,
  weatherPanelOpen,
  autoFlowPopup,
  oceanTurmoilCount,
  weatherDisruptionsCount,
  countries,
  overviewByIso3,
  compareCount,
  lastUpdatedTs,
  isRefreshing,
  onChangeRegion,
  onChangeVisualTheme,
  onToggleReducedTransparency,
  onToggleViewVisibility,
  onToggleParticleLayer,
  onToggleWeatherPanel,
  onToggleAutoFlowPopup,
  onSetAllVisibility,
  onCleanMapView,
  onSelectCountry,
  onSelectSuggestion,
  onOpenCompare,
  onRefreshLive,
  onOpenSources,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [continentMenuOpen, setContinentMenuOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [lastContinent, setLastContinent] = useState<ContinentId>('africa');

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const continentMenuRef = useRef<HTMLDivElement>(null);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isContinentId(regionFocus)) {
      setLastContinent(regionFocus);
    }
  }, [regionFocus]);

  const continentCounts = useMemo(() => {
    const counts: Record<ContinentId, number> = {
      africa: 0,
      europe: 0,
      asia: 0,
      'north-america': 0,
      'south-america': 0,
      oceania: 0,
    };
    for (const c of countries) {
      for (const meta of CONTINENT_CATALOG) {
        if (matchesRegionFocus(c, meta.id, 'All')) {
          counts[meta.id] += 1;
        }
      }
    }
    return counts;
  }, [countries]);

  const activeContinentMeta = isContinentId(regionFocus)
    ? CONTINENT_BY_ID[regionFocus]
    : CONTINENT_BY_ID[lastContinent];

  const quickJumpSuggestions = useMemo(() => {
    if (!query.trim()) return [];
    return parseUniversalSearchQuery(query, countries, regionFocus, subregion);
  }, [query, countries, regionFocus, subregion]);

  const results = useMemo(() => {
    const filtered = filterCountries(countries, query, regionFocus, subregion);
    if (!query.trim()) {
      return [...filtered]
        .sort((a, b) => {
          const gdpA = overviewByIso3[a.cca3]?.gdp?.value ?? -1;
          const gdpB = overviewByIso3[b.cca3]?.gdp?.value ?? -1;
          return gdpB - gdpA;
        })
        .slice(0, 8);
    }
    return filtered.slice(0, 8);
  }, [countries, overviewByIso3, query, regionFocus, subregion]);

  const totalDropdownItems = quickJumpSuggestions.length + results.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, regionFocus, subregion]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
      if (continentMenuRef.current && !continentMenuRef.current.contains(e.target as Node)) {
        setContinentMenuOpen(false);
      }
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContinentMenuOpen(false);
        setViewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const hiddenElementsCount = useMemo(() => {
    return Object.values(viewVisibility).filter((v) => !v).length;
  }, [viewVisibility]);

  // Global "/" shortcut to focus search instantly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (window.innerWidth < 768) {
        setMobileSearchOpen(true);
      } else {
        desktopSearchInputRef.current?.focus();
        setDropdownOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  const handleSelect = (country: CountryMetadata) => {
    onSelectCountry(country);
    setQuery('');
    setDropdownOpen(false);
    setMobileSearchOpen(false);
  };

  const handleSelectQuickJump = (suggestion: UniversalSearchSuggestion) => {
    onSelectSuggestion(suggestion);
    setQuery('');
    setDropdownOpen(false);
    setMobileSearchOpen(false);
  };

  const formattedUpdated = lastUpdatedTs
    ? new Date(lastUpdatedTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  const renderResultsList = () => (
    <motion.div
      key="search-results-popover"
      role="listbox"
      aria-label="Universal intelligence search results"
      data-testid="search-results-listbox"
      variants={popoverZoomVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="origin-top absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-96 overflow-y-auto rounded-xl glass-panel modal-luminous-shell p-1.5 atlas-scroll"
    >
      {quickJumpSuggestions.length > 0 && (
        <div className="mb-1.5 border-b border-slate-900/10 dark:border-white/10 pb-1.5">
          <div className="flex items-center gap-1.5 px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Direct Intelligence Jump</span>
          </div>
          {quickJumpSuggestions.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              data-testid={`quick-jump-${idx}`}
              onClick={() => handleSelectQuickJump(s)}
              className={`glass-interactive flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left ${
                idx === activeIndex
                  ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-slate-950 dark:text-white'
                  : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CountryFlag
                  svgUrl={s.country.flagSvg}
                  pngUrl={s.country.flagPng}
                  alt={s.country.flagAlt}
                  iso2={s.country.cca2}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                    {s.title}
                  </div>
                  <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                    {s.subtitle}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-md border border-cyan-600/30 dark:border-cyan-400/30 bg-cyan-600/10 dark:bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-800 dark:text-cyan-200">
                {s.badgeText ?? 'Jump'}
              </span>
            </button>
          ))}
        </div>
      )}

      {!query.trim() && results.length > 0 && (
        <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Largest Economies ·{' '}
          {regionFocus === 'africa' && subregion !== 'All' ? subregion : getRegionLabel(regionFocus)}
        </div>
      )}
      {results.length === 0 && quickJumpSuggestions.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
          No matching countries or sectors. Try &ldquo;South Africa Healthcare&rdquo; or &ldquo;Kenya AI&rdquo;.
        </div>
      ) : (
        results.map((c, idx) => {
          const itemIdx = quickJumpSuggestions.length + idx;
          const gdp = overviewByIso3[c.cca3]?.gdp?.value ?? null;
          return (
            <button
              key={c.cca3}
              type="button"
              role="option"
              aria-selected={itemIdx === activeIndex}
              onClick={() => handleSelect(c)}
              className={`glass-interactive flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left ${
                itemIdx === activeIndex
                  ? 'bg-cyan-600/15 dark:bg-cyan-500/18 text-slate-950 dark:text-white'
                  : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CountryFlag
                  svgUrl={c.flagSvg}
                  pngUrl={c.flagPng}
                  alt={c.flagAlt}
                  iso2={c.cca2}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {c.name}
                  </div>
                  <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                    {c.capital}
                    <span aria-hidden="true"> · </span>
                    {c.africaSubregion ?? c.subregion}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                {gdp !== null ? (
                  <div className="font-mono text-[11px] font-medium text-cyan-800 dark:text-cyan-200 tabular-nums">
                    {formatCompactCurrency(gdp)}
                  </div>
                ) : (
                  <div className="font-mono text-[10px] text-slate-500">{c.cca3}</div>
                )}
              </div>
            </button>
          );
        })
      )}
    </motion.div>
  );

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 px-3 pt-3 sm:px-5 sm:pt-4">
      <div className="pointer-events-auto mx-auto flex h-12 sm:h-13 max-w-[1600px] items-center justify-between gap-2 sm:gap-3 rounded-2xl liquid-glass px-2.5 sm:px-4">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2 shrink-0" aria-label="LEFATSHE.WORLD">
          <Compass className="h-5 w-5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline font-display text-sm sm:text-[15px] font-bold tracking-[0.04em] text-slate-900 dark:text-white whitespace-nowrap">
            LEFATSHE<span className="text-cyan-600 dark:text-cyan-400">.WORLD</span>
          </span>
        </div>

        {/* Zone 2: Region Switcher & Desktop Instant Search */}
        <div className="flex flex-1 items-center justify-center gap-2 min-w-0 max-w-xl">
          <div
            role="group"
            aria-label="Region focus"
            className="flex items-center rounded-lg bg-slate-900/[0.06] dark:bg-slate-950/65 p-0.5 border border-slate-900/10 dark:border-white/10 shrink-0"
          >
            {/* Interactive Continent Focus Selector Dropdown */}
            <div ref={continentMenuRef} className="relative">
              <button
                type="button"
                data-testid="continent-selector-trigger"
                aria-haspopup="menu"
                aria-expanded={continentMenuOpen}
                aria-pressed={regionFocus !== 'global'}
                onClick={() => setContinentMenuOpen((v) => !v)}
                className={`glass-interactive flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 ${
                  regionFocus !== 'global'
                    ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-900 dark:text-cyan-100 border border-cyan-600/35 dark:border-cyan-400/35'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
                }`}
              >
                <MapPin className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
                <span>
                  {regionFocus !== 'global' ? activeContinentMeta.shortLabel : 'Continents'}
                </span>
                <ChevronDown
                  className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                    continentMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {continentMenuOpen && (
                  <motion.div
                    key="continent-selector-menu"
                    role="menu"
                    aria-label="Select continent focus"
                    data-testid="continent-selector-menu"
                    variants={popoverZoomVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    className="origin-top-left absolute left-0 top-[calc(100%+8px)] z-50 w-[280px] sm:w-[300px] max-h-[340px] overflow-y-auto rounded-xl liquid-glass modal-luminous-shell p-1.5 atlas-scroll shadow-2xl"
                  >
                    <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Focus Continent
                    </div>
                    <div className="space-y-0.5">
                      {CONTINENT_CATALOG.map((continent) => {
                        const isActive = regionFocus === continent.id;
                        const count = continentCounts[continent.id];
                        return (
                          <button
                            key={continent.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={isActive}
                            data-testid={`continent-option-${continent.id}`}
                            onClick={() => {
                              onChangeRegion(continent.id);
                              setContinentMenuOpen(false);
                            }}
                            className={`glass-interactive flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                              isActive
                                ? 'bg-cyan-600/16 dark:bg-cyan-500/22 text-slate-950 dark:text-white border border-cyan-600/35 dark:border-cyan-400/35 glow-cyan'
                                : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07] border border-transparent'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-950 dark:text-white">
                                  {continent.label}
                                </span>
                                {count > 0 && (
                                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    ({count})
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[10.5px] leading-snug text-slate-600 dark:text-slate-400">
                                {continent.tagline}
                              </p>
                            </div>
                            {isActive && (
                              <Check
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-300"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              data-testid="region-global-btn"
              onClick={() => {
                setContinentMenuOpen(false);
                onChangeRegion('global');
              }}
              aria-pressed={regionFocus === 'global'}
              className={`glass-interactive flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 ${
                regionFocus === 'global'
                  ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-900 dark:text-cyan-100 border border-cyan-600/35 dark:border-cyan-400/35'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 border border-transparent'
              }`}
            >
              <Globe2 className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
              <span>
                Global<span className="hidden lg:inline"> View</span>
              </span>
            </button>
          </div>

          <div ref={searchWrapRef} className="relative hidden md:block flex-1 min-w-0 max-w-sm">
            <label htmlFor="atlas-country-search" className="sr-only">
              Search country by name, capital, or subregion
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={desktopSearchInputRef}
              id="atlas-country-search"
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDropdownOpen(false);
                  desktopSearchInputRef.current?.blur();
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveIndex((i) => Math.min(Math.max(0, totalDropdownItems - 1), i + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveIndex((i) => Math.max(0, i - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (activeIndex < quickJumpSuggestions.length) {
                    handleSelectQuickJump(quickJumpSuggestions[activeIndex]);
                  } else {
                    const c = results[activeIndex - quickJumpSuggestions.length];
                    if (c) handleSelect(c);
                  }
                }
              }}
              placeholder="Search country, sector, AI, or trends… (e.g. South Africa Healthcare)"
              className="w-full rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 py-1.5 pl-8 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-600/60 dark:focus:border-cyan-400/50 focus:bg-white dark:focus:bg-slate-950/85 focus:outline-none transition-colors"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-900/12 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 lg:inline"
              >
                /
              </kbd>
            )}
            <AnimatePresence>
              {dropdownOpen && renderResultsList()}
            </AnimatePresence>
          </div>
        </div>

        {/* Zone 3: Visual Mode Switcher & Primary Tools */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Dark / Light / Photorealism (Satellite) Switcher */}
          <div
            role="group"
            aria-label="Visual display mode"
            data-testid="theme-switcher"
            className="relative flex items-center rounded-lg bg-slate-900/[0.06] dark:bg-slate-950/65 p-0.5 border border-slate-900/10 dark:border-white/10 shrink-0"
          >
            {THEME_OPTIONS.map(({ id, label, title, Icon }) => {
              const active = visualTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeVisualTheme(id)}
                  aria-pressed={active}
                  aria-label={`${label} visual mode`}
                  title={title}
                  data-testid={`theme-btn-${id}`}
                  className={`relative glass-interactive flex items-center gap-1 rounded-md px-1.5 sm:px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? id === 'photoreal'
                        ? 'text-sky-100'
                        : 'text-cyan-900 dark:text-cyan-100'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="topbar-theme-pill"
                      transition={IOS_SNAPPY_SPRING}
                      className={`absolute inset-0 rounded-md ${
                        id === 'photoreal'
                          ? 'bg-sky-500/28 border border-sky-400/50 glow-cyan'
                          : 'bg-cyan-600/16 dark:bg-cyan-500/22 border border-cyan-600/35 dark:border-cyan-400/40 glow-cyan'
                      }`}
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="relative z-10 hidden xl:inline">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Master View & Layer Visibility Menu */}
          <div ref={viewMenuRef} className="relative">
            <motion.button
              type="button"
              whileTap={TACTILE_TAP}
              data-testid="view-visibility-trigger"
              aria-haspopup="menu"
              aria-expanded={viewMenuOpen}
              onClick={() => setViewMenuOpen((v) => !v)}
              title="Show or hide any map layer, hazards, or on-screen view panel"
              className={`glass-interactive flex h-8 sm:h-auto items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 sm:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                viewMenuOpen || hiddenElementsCount > 0
                  ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/16 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100 glow-cyan'
                  : 'border-slate-900/12 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
              <span className="hidden sm:inline">View</span>
              {hiddenElementsCount > 0 && (
                <span className="font-mono text-[10px] tabular-nums opacity-85">
                  -{hiddenElementsCount}
                </span>
              )}
            </motion.button>

            <AnimatePresence>
              {viewMenuOpen && (
                <motion.div
                  key="view-visibility-menu"
                  role="menu"
                  aria-label="Toggle map layers and view panels"
                  data-testid="view-visibility-menu"
                  variants={popoverZoomVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="origin-top-right absolute right-0 top-[calc(100%+8px)] z-50 w-[min(320px,calc(100vw-1.5rem))] max-h-[min(78vh,560px)] overflow-y-auto rounded-2xl liquid-glass modal-luminous-shell p-3 atlas-scroll shadow-2xl"
                >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-900/10 dark:border-white/10">
                  <div>
                    <div className="text-xs font-semibold text-slate-950 dark:text-white">
                      View &amp; Layer Visibility
                    </div>
                    <div className="text-[10.5px] text-slate-600 dark:text-slate-400">
                      Toggle any layer, hazard, or screen panel
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-testid="view-show-all-btn"
                      onClick={() => onSetAllVisibility(true)}
                      className="rounded-md border border-slate-900/12 dark:border-white/12 bg-white/70 dark:bg-white/[0.06] px-2 py-1 text-[10.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-cyan-600/15 hover:text-cyan-900 dark:hover:text-cyan-100 whitespace-nowrap"
                    >
                      Show All
                    </button>
                    <button
                      type="button"
                      data-testid="view-clean-map-btn"
                      onClick={onCleanMapView}
                      className="rounded-md border border-slate-900/12 dark:border-white/12 bg-white/70 dark:bg-white/[0.06] px-2 py-1 text-[10.5px] font-medium text-slate-800 dark:text-slate-200 hover:bg-cyan-600/15 hover:text-cyan-900 dark:hover:text-cyan-100 whitespace-nowrap"
                    >
                      Clean Map
                    </button>
                  </div>
                </div>

                {/* Group 1: Map & 3D Globe Layers */}
                <div className="mt-2.5">
                  <div className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Map &amp; 3D Globe Layers
                  </div>
                  <div className="space-y-1">
                    {(
                      [
                        {
                          key: 'oceanContours' as const,
                          label: 'Topographical Wave Lines',
                          meta:
                            oceanTurmoilCount > 0
                              ? `${oceanTurmoilCount} turmoil`
                              : 'Calm',
                        },
                        {
                          key: 'hazards' as const,
                          label: 'Hazards & Weather Markers',
                          meta:
                            weatherDisruptionsCount > 0
                              ? `${weatherDisruptionsCount} active`
                              : undefined,
                        },
                        { key: 'heatmap' as const, label: 'Country Heatmap Fill' },
                        { key: 'countryBorders' as const, label: 'Country Borders' },
                        { key: 'graticule' as const, label: 'Lat / Lon Grid Lines' },
                        { key: 'smallNationPins' as const, label: 'Island & Small Nation Pins' },
                        { key: 'atmosphereClouds' as const, label: '3D Clouds & Atmosphere' },
                      ] as Array<{ key: keyof ViewVisibilityConfig; label: string; meta?: string }>
                    ).map((item) => {
                      const on = viewVisibility[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          role="switch"
                          aria-checked={on}
                          data-testid={`view-toggle-${item.key}`}
                          onClick={() => onToggleViewVisibility(item.key)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            on
                              ? 'bg-cyan-600/12 dark:bg-cyan-500/15 text-slate-950 dark:text-white'
                              : 'bg-slate-900/[0.03] dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="min-w-0 truncate">
                            {item.label}
                            {item.meta && (
                              <span className="ml-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                · {item.meta}
                              </span>
                            )}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-semibold shrink-0 ${
                              on
                                ? 'text-cyan-700 dark:text-cyan-300'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {on ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Group 2: Trade & Connectivity Channels */}
                <div className="mt-3 pt-2.5 border-t border-slate-900/10 dark:border-white/10">
                  <div className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Trade &amp; Connectivity Flows
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { key: 'shippingLanes' as const, label: 'Shipping Lanes' },
                        { key: 'airRoutes' as const, label: 'Air Routes' },
                        { key: 'railCorridors' as const, label: 'Rail Freight' },
                        { key: 'internetCables' as const, label: 'Internet Cables' },
                      ] as const
                    ).map((flow) => {
                      const on = particleLayers[flow.key];
                      return (
                        <button
                          key={flow.key}
                          type="button"
                          role="switch"
                          aria-checked={on}
                          onClick={() => onToggleParticleLayer(flow.key)}
                          className={`flex items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                            on
                              ? 'bg-cyan-600/14 dark:bg-cyan-500/18 text-slate-950 dark:text-white font-medium'
                              : 'bg-slate-900/[0.03] dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{flow.label}</span>
                          <span className="font-mono text-[9.5px] shrink-0">{on ? 'ON' : 'OFF'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Group 3: On-Screen View Panels & Overlays */}
                <div className="mt-3 pt-2.5 border-t border-slate-900/10 dark:border-white/10">
                  <div className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    On-Screen View Panels
                  </div>
                  <div className="space-y-1">
                    {(
                      [
                        { key: 'layersPanel' as const, label: 'Left Layers & Filters Panel' },
                        { key: 'rightControls' as const, label: 'Right Controls & Zoom Bar' },
                        { key: 'bottomDock' as const, label: 'Bottom Summary Dock' },
                        { key: 'countryLiveFeed' as const, label: 'Country Live Feed Bar' },
                        { key: 'tradeInspector' as const, label: 'Trade Channel Inspector' },
                        { key: 'mapHints' as const, label: 'Map Keyboard Hints' },
                      ] as const
                    ).map((panel) => {
                      const on = viewVisibility[panel.key];
                      return (
                        <button
                          key={panel.key}
                          type="button"
                          role="switch"
                          aria-checked={on}
                          data-testid={`view-toggle-${panel.key}`}
                          onClick={() => onToggleViewVisibility(panel.key)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            on
                              ? 'bg-cyan-600/12 dark:bg-cyan-500/15 text-slate-950 dark:text-white'
                              : 'bg-slate-900/[0.03] dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{panel.label}</span>
                          <span
                            className={`font-mono text-[10px] font-semibold shrink-0 ${
                              on
                                ? 'text-cyan-700 dark:text-cyan-300'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {on ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={weatherPanelOpen}
                      data-testid="view-toggle-weatherPanel"
                      onClick={onToggleWeatherPanel}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        weatherPanelOpen
                          ? 'bg-cyan-600/12 dark:bg-cyan-500/15 text-slate-950 dark:text-white'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate">Weather &amp; Ocean Turmoil Watch</span>
                      <span
                        className={`font-mono text-[10px] font-semibold shrink-0 ${
                          weatherPanelOpen
                            ? 'text-cyan-700 dark:text-cyan-300'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {weatherPanelOpen ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoFlowPopup}
                      data-testid="view-toggle-autoFlowPopup"
                      onClick={onToggleAutoFlowPopup}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        autoFlowPopup
                          ? 'bg-cyan-600/12 dark:bg-cyan-500/15 text-slate-950 dark:text-white'
                          : 'bg-slate-900/[0.03] dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="truncate">Click Flow Pop-up</span>
                      <span
                        className={`font-mono text-[10px] font-semibold shrink-0 ${
                          autoFlowPopup
                            ? 'text-cyan-700 dark:text-cyan-300'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {autoFlowPopup ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Accessibility: Reduced Transparency Fallback Toggle */}
          <button
            type="button"
            onClick={onToggleReducedTransparency}
            aria-pressed={reducedTransparency}
            aria-label={
              reducedTransparency
                ? 'Disable reduced transparency mode'
                : 'Enable reduced transparency high-contrast mode'
            }
            title={
              reducedTransparency
                ? 'Reduced Transparency: ON (High-contrast opaque surfaces)'
                : 'Toggle Reduced Transparency (High-contrast fallback)'
            }
            data-testid="toggle-reduced-transparency"
            className={`glass-interactive hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border shrink-0 ${
              reducedTransparency
                ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-100'
                : 'border-slate-900/12 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            aria-label="Toggle country search"
            aria-expanded={mobileSearchOpen}
            className="glass-interactive flex md:hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white shrink-0"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={onOpenCompare}
            aria-label={compareCount > 0 ? `Compare (${compareCount} selected)` : 'Compare countries'}
            className={`glass-interactive flex h-8 sm:h-auto items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 sm:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              compareCount > 0
                ? 'border-amber-500/45 bg-amber-500/16 text-amber-900 dark:text-amber-100 hover:bg-amber-500/24 glow-amber'
                : 'border-slate-900/12 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <GitCompareArrows
              className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Compare</span>
            {compareCount > 0 && (
              <span className="font-mono text-[11px] text-amber-800 dark:text-amber-200 tabular-nums">
                ({compareCount})
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={onRefreshLive}
            disabled={isRefreshing}
            title={
              formattedUpdated
                ? `Refresh live World Bank & country data (last synced ${formattedUpdated})`
                : 'Refresh live data'
            }
            aria-label="Refresh live data"
            className="glass-interactive flex h-8 w-8 sm:h-auto sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] sm:px-2.5 sm:py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-cyan-600 dark:text-cyan-400' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden 2xl:inline">
              {isRefreshing ? 'Syncing…' : formattedUpdated ? `Synced ${formattedUpdated}` : 'Refresh'}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={TACTILE_TAP}
            onClick={onOpenSources}
            aria-label="Data sources and methodology"
            className="glass-interactive flex h-8 w-8 sm:h-auto sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] sm:px-2.5 sm:py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            <Info className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span className="hidden lg:inline">Methodology</span>
          </motion.button>
        </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            key="mobile-search-bar"
            variants={popoverZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="origin-top pointer-events-auto relative mx-auto mt-2 max-w-md md:hidden"
          >
            <div className="relative rounded-xl glass-panel modal-luminous-shell p-2">
              <Search
                className="pointer-events-none absolute left-5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={mobileSearchInputRef}
                type="text"
                aria-label="Search country by name, capital, or subregion"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setMobileSearchOpen(false);
                  else if (e.key === 'Enter') {
                    if (quickJumpSuggestions[0]) handleSelectQuickJump(quickJumpSuggestions[0]);
                    else if (results[0]) handleSelect(results[0]);
                  }
                }}
                placeholder="Search country, sector, AI, or trends…"
                className="w-full rounded-lg border border-slate-900/12 dark:border-white/10 bg-white/90 dark:bg-slate-950/90 py-2 pl-8 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-600/50 dark:focus:border-cyan-400/50 focus:outline-none"
              />
              <button
                type="button"
                aria-label="Close mobile search"
                onClick={() => {
                  setQuery('');
                  setMobileSearchOpen(false);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {renderResultsList()}
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
