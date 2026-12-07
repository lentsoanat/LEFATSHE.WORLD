import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Check,
  ChevronDown,
  Compass,
  Contrast,
  EyeOff,
  Factory,
  GitCompareArrows,
  Globe2,
  Info,
  Link2,
  MapPin,
  Moon,
  RefreshCw,
  Satellite,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ContinentId,
  CountryMetadata,
  CountryOverviewMetrics,
  RegionFocus,
  SubregionFilter,
  UniversalSearchSuggestion,
  ViewVisibilityConfig,
  VisualTheme,
} from '../types/atlas';
import {
  CONTINENT_BY_ID,
  CONTINENT_CATALOG,
  getCountryCanonicalSubregion,
  getRegionLabel,
  isContinentId,
} from '../data/continents';
import {
  filterCountries,
  formatCompactCurrency,
  matchesRegionFocus,
} from '../utils/atlasMath';
import { parseUniversalSearchQuery } from '../utils/intelligenceUtils';
import { popoverZoomVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';
import { BuiltByCredit } from './BuiltByCredit';
import { FloatingOverlay, useFloatingBox } from './FloatingOverlay';
import { navigateClientRoute } from '../utils/atlasRoute';

interface TopBarProps {
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  visualTheme: VisualTheme;
  reducedTransparency: boolean;
  viewVisibility: ViewVisibilityConfig;
  weatherPanelOpen: boolean;
  focusMode: boolean;
  legendVisible: boolean;
  countries: CountryMetadata[];
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  compareCount: number;
  lastUpdatedTs: number | null;
  isRefreshing: boolean;
  onChangeRegion: (region: RegionFocus) => void;
  onChangeVisualTheme: (theme: VisualTheme) => void;
  onToggleReducedTransparency: () => void;
  onToggleViewVisibility: (key: keyof ViewVisibilityConfig) => void;
  onToggleWeatherPanel: () => void;
  onToggleFocusMode: () => void;
  onToggleLegendVisible: () => void;
  onResetDefaultLayout: () => void;
  onSelectCountry: (country: CountryMetadata) => void;
  onSelectSuggestion: (suggestion: UniversalSearchSuggestion) => void;
  industriesOpen?: boolean;
  onOpenIndustries?: () => void;
  onOpenCompare: () => void;
  onRefreshLive: () => void;
  onOpenSources: () => void;
  onCopyShareLink: () => Promise<boolean>;
  freshnessLabel: string;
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
    title: 'NASA Blue Marble Satellite mode (Press T to cycle)',
    Icon: Satellite,
  },
];

export function TopBar({
  regionFocus,
  subregion,
  visualTheme,
  reducedTransparency,
  viewVisibility,
  weatherPanelOpen,
  focusMode,
  legendVisible,
  countries,
  overviewByIso3,
  compareCount,
  lastUpdatedTs,
  isRefreshing,
  onChangeRegion,
  onChangeVisualTheme,
  onToggleReducedTransparency,
  onToggleViewVisibility,
  onToggleWeatherPanel,
  onToggleFocusMode,
  onToggleLegendVisible,
  onResetDefaultLayout,
  onSelectCountry,
  onSelectSuggestion,
  industriesOpen = false,
  onOpenIndustries,
  onOpenCompare,
  onRefreshLive,
  onOpenSources,
  onCopyShareLink,
  freshnessLabel,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [regionMenuOpen, setRegionMenuOpen] = useState(false);
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const listboxId = 'atlas-search-results';

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const regionMenuRef = useRef<HTMLDivElement>(null);
  const regionButtonRef = useRef<HTMLButtonElement>(null);
  const displayMenuRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchPanelRef = useRef<HTMLDivElement>(null);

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

  const activeRegionShortLabel = isContinentId(regionFocus)
    ? CONTINENT_BY_ID[regionFocus].shortLabel
    : 'Global View';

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
      const target = e.target;
      const el = target instanceof Element ? target : null;
      const inSearch =
        Boolean(searchWrapRef.current?.contains(target as Node)) ||
        Boolean(mobileSearchPanelRef.current?.contains(target as Node)) ||
        Boolean(el?.closest('#atlas-search-results, [data-overlay-anchor="search"]'));
      const inRegion =
        Boolean(regionMenuRef.current?.contains(target as Node)) ||
        Boolean(el?.closest('#atlas-region-menu'));
      const inDisplay =
        Boolean(displayMenuRef.current?.contains(target as Node)) ||
        Boolean(el?.closest('[data-testid="display-settings-menu"]'));
      if (!inSearch) {
        setDropdownOpen(false);
        setMobileSearchOpen(false);
      }
      if (!inRegion) setRegionMenuOpen(false);
      if (!inDisplay) setDisplayMenuOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRegionMenuOpen(false);
        setDisplayMenuOpen(false);
        setDropdownOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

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

  const regionBox = useFloatingBox(regionButtonRef, regionMenuOpen, 344);
  const displayBox = useFloatingBox(displayMenuRef, displayMenuOpen, 312);
  const searchBox = useFloatingBox(searchWrapRef, dropdownOpen, 448);
  const mobileSearchBox = useFloatingBox(mobileSearchInputRef, mobileSearchOpen, 360);

  const formattedUpdated = lastUpdatedTs
    ? new Date(lastUpdatedTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  const renderResultsList = (box: { top: number; left: number; width: number; maxHeight: number }) => (
    <motion.div
      variants={popoverZoomVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      id={listboxId}
      role="listbox"
      aria-label="Universal intelligence search results"
      data-testid="search-results-listbox"
      data-floating-layer=""
      style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
      className="fixed z-[80] overflow-y-auto rounded-2xl liquid-glass modal-luminous-shell p-1.5 atlas-scroll"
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
              id={`atlas-search-option-${idx}`}
              role="option"
              aria-selected={idx === activeIndex}
              data-testid={`quick-jump-${idx}`}
              onClick={() => handleSelectQuickJump(s)}
              className={`glass-interactive flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left ${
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
          {regionFocus !== 'global' && subregion !== 'All' ? subregion : getRegionLabel(regionFocus)}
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
              id={`atlas-search-option-${itemIdx}`}
              role="option"
              aria-selected={itemIdx === activeIndex}
              onClick={() => handleSelect(c)}
              className={`glass-interactive flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left ${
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
                    {getCountryCanonicalSubregion(c) ?? c.subregion}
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
    <motion.header
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -18 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="pointer-events-none fixed inset-x-0 top-0 z-30 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3.5"
    >
      <div className="pointer-events-auto relative mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-1.5 overflow-visible rounded-2xl liquid-glass px-2 sm:gap-2.5 sm:px-4">
        {/* Left: Brand Wordmark + Unified Region Switcher */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              navigateClientRoute('/');
            }}
            className="flex items-center gap-2 shrink-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            aria-label="LEFATSHE.WORLD home"
            title="LEFATSHE.WORLD — Back to overview"
          >
            <span className="relative flex h-7 w-7 items-center justify-center rounded-xl bg-cyan-500/12 border border-cyan-500/25">
              <Compass className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            </span>
            <h1 className="font-display text-[11px] font-bold tracking-[0.03em] text-slate-900 dark:text-white whitespace-nowrap sm:text-sm sm:tracking-[0.04em]">
              <span className="sr-only">LEFATSHE.WORLD</span>
              <span aria-hidden="true" className="hidden min-[520px]:inline sm:hidden">
                LEFATSHE
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                LEFATSHE<span className="text-cyan-600 dark:text-cyan-400">.WORLD</span>
              </span>
            </h1>
          </a>

          <span
            aria-hidden="true"
            className="hidden sm:inline-block h-4 w-px bg-slate-900/12 dark:bg-white/12"
          />

          {/* Single Unified Region Dropdown (Global + 6 Continents) */}
          <div ref={regionMenuRef} className="relative">
            <button
              ref={regionButtonRef}
              type="button"
              data-testid="continent-selector-trigger"
              aria-haspopup="menu"
              aria-expanded={regionMenuOpen}
              aria-controls="atlas-region-menu"
              title="Choose a continent or the global view"
              onClick={() => setRegionMenuOpen((v) => !v)}
              className={`glass-interactive flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                regionMenuOpen
                  ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-950 dark:text-cyan-50 glow-cyan'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-800 dark:text-slate-100 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]'
              }`}
            >
              {regionFocus === 'global' ? (
                <Globe2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              ) : (
                <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              )}
              <span>{activeRegionShortLabel}</span>
              <ChevronDown
                className={`h-3 w-3 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                  regionMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {regionMenuOpen && (
                <FloatingOverlay>
                <motion.div
                  variants={popoverZoomVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  role="menu"
                  aria-label="Select region or continent focus"
                  id="atlas-region-menu"
                  data-testid="continent-selector-menu"
                  data-floating-layer=""
                  style={{ top: regionBox.top, left: regionBox.left, width: regionBox.width, maxHeight: regionBox.maxHeight }}
                  className="fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl liquid-glass modal-luminous-shell p-1.5 atlas-scroll"
                >
                  <div className="grid grid-cols-2 gap-1 sm:grid-cols-1">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={regionFocus === 'global'}
                    data-testid="region-global-btn"
                    onClick={() => {
                      onChangeRegion('global');
                      setRegionMenuOpen(false);
                    }}
                    className={`glass-interactive col-span-2 sm:col-span-1 flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition-colors ${
                      regionFocus === 'global'
                        ? 'bg-cyan-600/16 dark:bg-cyan-500/22 text-slate-950 dark:text-white border border-cyan-600/35 dark:border-cyan-400/35'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Globe2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold leading-tight text-slate-950 dark:text-white">
                          Global View
                        </div>
                        <div className="hidden text-[10.5px] text-slate-600 dark:text-slate-400 sm:block">
                          All countries &amp; global corridors
                        </div>
                      </div>
                    </div>
                    {regionFocus === 'global' && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
                    )}
                  </button>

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
                            setRegionMenuOpen(false);
                          }}
                          className={`glass-interactive flex w-full items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 text-left transition-colors sm:items-start sm:px-2.5 sm:py-2 ${
                            isActive
                              ? 'bg-cyan-600/16 dark:bg-cyan-500/22 text-slate-950 dark:text-white border border-cyan-600/35 dark:border-cyan-400/35'
                              : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07] border border-transparent'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="truncate text-xs font-semibold leading-tight text-slate-950 dark:text-white">
                                <span className="sm:hidden">{continent.shortLabel}</span>
                                <span className="hidden sm:inline">{continent.label}</span>
                              </span>
                              {count > 0 && (
                                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {count}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 hidden text-[10.5px] leading-snug text-slate-600 dark:text-slate-400 sm:block">
                              {continent.tagline}
                            </p>
                          </div>
                          {isActive && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-300"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
                </FloatingOverlay>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center: Universal Search */}
        <div ref={searchWrapRef} data-overlay-anchor="search" className="relative hidden md:block flex-1 min-w-0 max-w-md">
          <label htmlFor="atlas-country-search" className="sr-only">
            Search country by name, capital, or sector
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={desktopSearchInputRef}
            id="atlas-country-search"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={dropdownOpen}
            aria-controls={listboxId}
            aria-activedescendant={
              dropdownOpen && totalDropdownItems > 0 ? `atlas-search-option-${activeIndex}` : undefined
            }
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
            placeholder="Search country, sector, AI, or trends…"
            className="w-full rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-slate-950/55 py-1.5 pl-8 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:bg-white dark:focus:bg-slate-950/85 focus:outline-none transition-colors"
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
            {dropdownOpen && (
              <FloatingOverlay>{renderResultsList(searchBox)}</FloatingOverlay>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Clean 3-Action Bar (Compare · Hide UI · Display) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            data-testid="mobile-search-toggle"
            data-overlay-anchor="search"
            aria-label="Toggle country search"
            aria-expanded={mobileSearchOpen}
            className="glass-interactive flex md:hidden h-8 w-8 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 shrink-0"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="copy-share-link"
            onClick={() => {
              void onCopyShareLink().then((ok) => {
                if (!ok) return;
                setLinkCopied(true);
                window.setTimeout(() => setLinkCopied(false), 1600);
              });
            }}
            aria-label={linkCopied ? 'Link copied' : 'Copy shareable link to this view'}
            title={linkCopied ? 'Link copied' : 'Copy link to this country, tab, metric, and projection'}
            className="glass-interactive flex h-8 items-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] whitespace-nowrap shrink-0"
          >
            <Link2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <span className="hidden lg:inline">{linkCopied ? 'Copied' : 'Share'}</span>
          </button>

          {onOpenIndustries && (
            <button
              type="button"
              onClick={onOpenIndustries}
              data-testid="open-industries-btn"
              aria-label="Open Industry and Industrialization Deep-Dive Studio"
              title="Explore 16 industries, top sales & export performers, value chains, and country truth (Press I)"
              className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                industriesOpen
                  ? 'border-cyan-500/50 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 glow-cyan'
                  : 'border-cyan-500/25 dark:border-cyan-400/25 bg-cyan-500/[0.08] dark:bg-cyan-500/[0.10] text-cyan-950 dark:text-cyan-100 hover:bg-cyan-500/[0.15] dark:hover:bg-cyan-500/[0.18]'
              }`}
            >
              <Factory
                className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Industries</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCompare}
            data-testid="open-compare-btn"
            aria-label={compareCount > 0 ? `Compare (${compareCount} selected)` : 'Compare countries'}
            className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              compareCount > 0
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:text-amber-100 glow-amber'
                : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]'
            }`}
          >
            <GitCompareArrows
              className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Compare</span>
            {compareCount > 0 && (
              <span className="font-mono text-[10.5px] text-amber-800 dark:text-amber-200 tabular-nums">
                {compareCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleFocusMode}
            data-testid="toggle-focus-mode"
            aria-pressed={focusMode}
            title="Hide all menus for unobstructed map exploration (Press H)"
            className="glass-interactive hidden h-8 min-[420px]:flex items-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            <EyeOff className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span className="hidden lg:inline">Hide UI</span>
          </button>

          {/* Consolidated Display & Workspace Settings Popover */}
          <div ref={displayMenuRef} className="relative">
            <button
              type="button"
              data-testid="display-settings-trigger"
              aria-haspopup="menu"
              aria-expanded={displayMenuOpen}
              onClick={() => setDisplayMenuOpen((v) => !v)}
              title="Appearance, workspace panels, refresh, and data sources"
              className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                displayMenuOpen
                  ? 'border-cyan-500/45 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 glow-cyan'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]'
              }`}
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Display</span>
            </button>

            <AnimatePresence>
              {displayMenuOpen && (
                <FloatingOverlay>
                <motion.div
                  variants={popoverZoomVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  role="menu"
                  aria-label="Display and workspace settings"
                  data-testid="display-settings-menu"
                  data-floating-layer=""
                  style={{ top: displayBox.top, left: displayBox.left, width: displayBox.width, maxHeight: displayBox.maxHeight }}
                  className="fixed z-[80] overflow-y-auto rounded-2xl liquid-glass modal-luminous-shell p-3.5 atlas-scroll"
                >
                  {/* Appearance Theme Segmented Switch */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Appearance
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">Key: T</span>
                    </div>
                    <div
                      role="group"
                      aria-label="Visual display mode"
                      data-testid="theme-switcher"
                      className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/[0.06] dark:bg-slate-950/65 p-1 border border-slate-900/10 dark:border-white/10"
                    >
                      {THEME_OPTIONS.map(({ id, label, title, Icon }) => {
                        const active = visualTheme === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => onChangeVisualTheme(id)}
                            aria-pressed={active}
                            title={title}
                            data-testid={`theme-btn-${id}`}
                            className={`glass-interactive flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-colors ${
                              active
                                ? id === 'photoreal'
                                  ? 'bg-sky-500/25 text-sky-950 dark:text-sky-100 border border-sky-400/45'
                                  : 'bg-cyan-600/18 dark:bg-cyan-500/22 text-cyan-950 dark:text-cyan-50 border border-cyan-600/35 dark:border-cyan-400/40'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white border border-transparent'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={reducedTransparency}
                      data-testid="toggle-reduced-transparency"
                      onClick={onToggleReducedTransparency}
                      className="mt-2 flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Contrast className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                        <span>High Contrast Glass</span>
                      </span>
                      <span
                        className={`font-mono text-[10px] font-semibold ${
                          reducedTransparency
                            ? 'text-cyan-700 dark:text-cyan-300'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {reducedTransparency ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>

                  {/* Workspace Panels */}
                  <div className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Workspace Panels
                      </span>
                      <button
                        type="button"
                        data-testid="view-reset-default-btn"
                        onClick={onResetDefaultLayout}
                        className="text-[10.5px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                      >
                        Reset
                      </button>
                    </div>
                    <div className="space-y-1">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={legendVisible}
                        data-testid="view-toggle-mapLegend"
                        onClick={onToggleLegendVisible}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <span>Map Legend</span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            legendVisible
                              ? 'text-cyan-700 dark:text-cyan-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {legendVisible ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={viewVisibility.bottomDock}
                        data-testid="view-toggle-bottomDock"
                        onClick={() => onToggleViewVisibility('bottomDock')}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <span>Summary Dock</span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            viewVisibility.bottomDock
                              ? 'text-cyan-700 dark:text-cyan-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {viewVisibility.bottomDock ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={viewVisibility.countryLiveFeed}
                        data-testid="view-toggle-countryLiveFeed"
                        onClick={() => onToggleViewVisibility('countryLiveFeed')}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <span>Country Live Feed Ticker</span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            viewVisibility.countryLiveFeed
                              ? 'text-cyan-700 dark:text-cyan-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {viewVisibility.countryLiveFeed ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={weatherPanelOpen}
                        data-testid="view-toggle-weatherPanel"
                        data-overlay-anchor="weather"
                        onClick={onToggleWeatherPanel}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        <span>Weather &amp; Ocean Watch</span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            weatherPanelOpen
                              ? 'text-cyan-700 dark:text-cyan-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {weatherPanelOpen ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Data Sync & Provenance Footer */}
                  <p className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3 text-[10.5px] leading-snug text-slate-600 dark:text-slate-400">
                    {freshnessLabel}
                  </p>
                  <BuiltByCredit className="mt-2" />
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onRefreshLive();
                        setDisplayMenuOpen(false);
                      }}
                      disabled={isRefreshing}
                      className="glass-interactive flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-cyan-500' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isRefreshing ? 'Syncing…' : formattedUpdated ? `Sync · ${formattedUpdated}` : 'Refresh'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="open-sources-btn"
                      onClick={() => {
                        onOpenSources();
                        setDisplayMenuOpen(false);
                      }}
                      className="glass-interactive flex items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]"
                    >
                      <Info className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span>Sources</span>
                    </button>
                  </div>
                </motion.div>
                </FloatingOverlay>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            ref={mobileSearchPanelRef}
            data-overlay-anchor="search"
            variants={popoverZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="pointer-events-auto relative mx-auto mt-2 max-w-md md:hidden"
          >
            <div className="relative rounded-2xl liquid-glass p-2">
              <Search
                className="pointer-events-none absolute left-5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={mobileSearchInputRef}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={mobileSearchOpen}
                aria-controls={listboxId}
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
                className="w-full rounded-xl border border-slate-900/12 dark:border-white/10 bg-white/90 dark:bg-slate-950/90 py-2 pl-8 pr-8 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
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
            <FloatingOverlay>{renderResultsList(mobileSearchBox)}</FloatingOverlay>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
