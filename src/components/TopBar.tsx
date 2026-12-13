import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  CloudLightning,
  Compass,
  Contrast,
  EyeOff,
  Factory,
  FlaskConical,
  Gamepad2,
  GitCompareArrows,
  Globe2,
  HardDriveDownload,
  HelpCircle,
  History,
  Info,
  LayoutGrid,
  Link2,
  MapPin,
  Moon,
  Orbit,
  RefreshCw,
  Satellite,
  Search,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Sun,
  WifiOff,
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
import type { TopBarPopoverId } from '../utils/atlasPanels';
import { popoverZoomVariants, tabPanelFadeVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';
import type { AtlasGameTab } from './AtlasGamesModal';
import type { PlanetLabTab } from '../utils/kidPlanetLab';
import { BuiltByCredit } from './BuiltByCredit';
import { FloatingOverlay, useFloatingBox } from './FloatingOverlay';
import { PWAInstallButton } from './PWAInstallButton';
import { navigateClientRoute } from '../utils/atlasRoute';
import {
  summarizeOfflineReadiness,
  type OfflineAtlasCacheStatus,
} from '../utils/offlineAtlasCache';

interface TopBarProps {
  regionFocus: RegionFocus;
  subregion: SubregionFilter;
  visualTheme: VisualTheme;
  reducedTransparency: boolean;
  viewVisibility: ViewVisibilityConfig;
  weatherPanelOpen: boolean;
  focusMode: boolean;
  legendVisible: boolean;
  activePopover: TopBarPopoverId;
  countries: CountryMetadata[];
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  compareCount: number;
  lastUpdatedTs: number | null;
  isRefreshing: boolean;
  onTogglePopover: (popover: Exclude<TopBarPopoverId, 'none'>) => void;
  onClosePopovers: () => void;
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
  kidMode?: boolean;
  gamesOpen?: boolean;
  onToggleKidMode?: () => void;
  onOpenGames?: (game: AtlasGameTab) => void;
  onOpenPlanetLab?: (tab?: PlanetLabTab) => void;
  onRefreshLive: () => void;
  onOpenSources: () => void;
  onCopyShareLink: () => Promise<boolean>;
  freshnessLabel: string;
  isOnline: boolean;
  offlineCacheStatus: OfflineAtlasCacheStatus;
  isWarmingOfflineCache: boolean;
  onWarmOfflineCache: () => void;
  pinnedIso3s?: string[];
  recentIso3s?: string[];
  dailyDeskOpen?: boolean;
  onOpenDailyDesk?: () => void;
  onReplayIntro?: () => void;
  onOpenQuickHelp?: () => void;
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
  activePopover,
  countries,
  overviewByIso3,
  compareCount,
  lastUpdatedTs,
  isRefreshing,
  onTogglePopover,
  onClosePopovers,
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
  kidMode = false,
  gamesOpen = false,
  onToggleKidMode,
  onOpenGames,
  onOpenPlanetLab,
  onRefreshLive,
  onOpenSources,
  onCopyShareLink,
  freshnessLabel,
  isOnline,
  offlineCacheStatus,
  isWarmingOfflineCache,
  onWarmOfflineCache,
  pinnedIso3s = [],
  recentIso3s = [],
  dailyDeskOpen = false,
  onOpenDailyDesk,
  onReplayIntro,
  onOpenQuickHelp,
}: TopBarProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [linkCopied, setLinkCopied] = useState(false);
  const [displayTab, setDisplayTab] = useState<'appearance' | 'workspace'>('appearance');
  const listboxId = 'atlas-search-results';

  const regionMenuOpen = activePopover === 'region';
  const toolsMenuOpen = activePopover === 'tools';
  const displayMenuOpen = activePopover === 'display';
  const searchOpen = activePopover === 'search';

  const headerOuterRef = useRef<HTMLElement>(null);
  const headerBarRef = useRef<HTMLDivElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const regionMenuRef = useRef<HTMLDivElement>(null);
  const regionButtonRef = useRef<HTMLButtonElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const displayMenuRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchPanelRef = useRef<HTMLDivElement>(null);

  // Publish live TopBar pill height (border-box) so --atlas-hud-top automatically adapts
  // to Dynamic Type / font scaling while --atlas-topbar-top handles iOS/Android safe areas in pure CSS.
  useEffect(() => {
    const barEl = headerBarRef.current;
    if (!barEl) return;

    const rootStyle = document.documentElement.style;
    let heightRaf = 0;
    let lastBarHeight = 0;
    const publishTopbarHeight = () => {
      const barHeight = Math.ceil(barEl.getBoundingClientRect().height || barEl.offsetHeight || 48);
      if (barHeight > 0 && barHeight !== lastBarHeight) {
        lastBarHeight = barHeight;
        rootStyle.setProperty('--atlas-topbar-height', `${barHeight}px`);
      }
    };
    const schedulePublishTopbarHeight = () => {
      if (heightRaf) return;
      heightRaf = window.requestAnimationFrame(() => {
        heightRaf = 0;
        publishTopbarHeight();
      });
    };

    publishTopbarHeight();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(schedulePublishTopbarHeight)
        : null;
    try {
      ro?.observe(barEl, { box: 'border-box' });
    } catch {
      ro?.observe(barEl);
    }
    window.addEventListener('resize', schedulePublishTopbarHeight, { passive: true });
    window.addEventListener('orientationchange', schedulePublishTopbarHeight, { passive: true });
    window.visualViewport?.addEventListener('resize', schedulePublishTopbarHeight);

    return () => {
      if (heightRaf) window.cancelAnimationFrame(heightRaf);
      ro?.disconnect();
      window.removeEventListener('resize', schedulePublishTopbarHeight);
      window.removeEventListener('orientationchange', schedulePublishTopbarHeight);
      window.visualViewport?.removeEventListener('resize', schedulePublishTopbarHeight);
      rootStyle.removeProperty('--atlas-topbar-height');
    };
  }, []);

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

  const countryByIso3 = useMemo(() => {
    const map = new Map<string, CountryMetadata>();
    for (const c of countries) map.set(c.cca3, c);
    return map;
  }, [countries]);

  const pinnedQuickCountries = useMemo(
    () =>
      pinnedIso3s
        .map((iso3) => countryByIso3.get(iso3))
        .filter((c): c is CountryMetadata => Boolean(c))
        .slice(0, 6),
    [pinnedIso3s, countryByIso3]
  );

  const recentQuickCountries = useMemo(
    () =>
      recentIso3s
        .filter((iso3) => !pinnedIso3s.includes(iso3))
        .map((iso3) => countryByIso3.get(iso3))
        .filter((c): c is CountryMetadata => Boolean(c))
        .slice(0, 4),
    [recentIso3s, pinnedIso3s, countryByIso3]
  );

  const totalDropdownItems = quickJumpSuggestions.length + results.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, regionFocus, subregion]);

  useEffect(() => {
    if (!searchOpen || totalDropdownItems === 0) return;
    const optionEl = document.getElementById(`atlas-search-option-${activeIndex}`);
    optionEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, searchOpen, totalDropdownItems]);

  useEffect(() => {
    if (activePopover === 'none') return;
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
      const inTools =
        Boolean(toolsMenuRef.current?.contains(target as Node)) ||
        Boolean(el?.closest('[data-testid="tools-menu"]'));
      const inDisplay =
        Boolean(displayMenuRef.current?.contains(target as Node)) ||
        Boolean(el?.closest('[data-testid="display-settings-menu"]'));

      if (inSearch || inRegion || inTools || inDisplay) {
        return;
      }

      onClosePopovers();
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClosePopovers();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [activePopover, onClosePopovers]);

  // Global "/" and Cmd/Ctrl+K shortcuts to focus search instantly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      const isSlash = e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (!isCmdK && !isSlash) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (!isCmdK && (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable)) {
        return;
      }
      e.preventDefault();
      if (activePopover !== 'search') {
        onTogglePopover('search');
      }
      if (window.innerWidth >= 768) {
        desktopSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePopover, onTogglePopover]);

  useEffect(() => {
    if (searchOpen && typeof window !== 'undefined' && window.innerWidth < 768) {
      mobileSearchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleSelect = (country: CountryMetadata) => {
    onSelectCountry(country);
    setQuery('');
    onClosePopovers();
  };

  const handleSelectQuickJump = (suggestion: UniversalSearchSuggestion) => {
    onSelectSuggestion(suggestion);
    setQuery('');
    onClosePopovers();
  };

  const regionBox = useFloatingBox(regionButtonRef, regionMenuOpen, 344, 'left');
  const toolsBox = useFloatingBox(toolsMenuRef, toolsMenuOpen, 336, 'right');
  const displayBox = useFloatingBox(displayMenuRef, displayMenuOpen, 326, 'right');
  const searchBox = useFloatingBox(searchWrapRef, searchOpen, 448, 'left');
  const mobileSearchBox = useFloatingBox(mobileSearchInputRef, searchOpen, 368, 'left');

  const formattedUpdated = lastUpdatedTs
    ? new Date(lastUpdatedTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  const renderResultsList = (
    box: { top: number; left: number; width: number; maxHeight: number; ready: boolean },
    visibilityClass = ''
  ) => (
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
      className={`fixed z-[80] overflow-y-auto rounded-2xl liquid-glass modal-luminous-shell p-1.5 atlas-scroll ${visibilityClass}`}
    >
      {quickJumpSuggestions.length > 0 && (
        <div className="mb-1.5 border-b border-slate-900/10 dark:border-white/10 pb-1.5">
          <div className="flex items-center gap-1.5 px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Direct Jump</span>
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
              className={`glass-interactive flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left ${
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

      {!query.trim() && (pinnedQuickCountries.length > 0 || recentQuickCountries.length > 0) && (
        <div className="mb-1.5 border-b border-slate-900/10 dark:border-white/10 pb-2 px-1.5 pt-1 space-y-2">
          {pinnedQuickCountries.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                <Star className="h-3 w-3" aria-hidden="true" />
                <span>Pinned Nations</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {pinnedQuickCountries.map((c) => (
                  <button
                    key={`pin-${c.cca3}`}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.05] px-2 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/45 hover:bg-cyan-500/10 transition-colors"
                  >
                    <CountryFlag
                      svgUrl={c.flagSvg}
                      pngUrl={c.flagPng}
                      alt={c.flagAlt}
                      iso2={c.cca2}
                      size="xs"
                    />
                    <span className="max-w-[110px] truncate">{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentQuickCountries.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <History className="h-3 w-3" aria-hidden="true" />
                <span>Recently Viewed</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {recentQuickCountries.map((c) => (
                  <button
                    key={`rec-${c.cca3}`}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 hover:bg-cyan-500/10 transition-colors"
                  >
                    <CountryFlag
                      svgUrl={c.flagSvg}
                      pngUrl={c.flagPng}
                      alt={c.flagAlt}
                      iso2={c.cca2}
                      size="xs"
                    />
                    <span className="max-w-[110px] truncate">{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!query.trim() && (
        <div className="mb-1.5 border-b border-slate-900/10 dark:border-white/10 pb-2 px-1.5 pt-1">
          <div className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Quick Workspaces
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => {
                onClosePopovers();
                onOpenDailyDesk?.();
              }}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.025] dark:bg-white/[0.03] px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/40 hover:bg-cyan-500/10 transition-colors"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Clock className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <span className="truncate">World Desk</span>
              </span>
              <kbd className="font-mono text-[9.5px] text-slate-400">D</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onClosePopovers();
                onOpenCompare();
              }}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.025] dark:bg-white/[0.03] px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-amber-500/40 hover:bg-amber-500/10 transition-colors"
            >
              <span className="flex items-center gap-1.5 truncate">
                <GitCompareArrows className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span className="truncate">Compare Studio</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClosePopovers();
                onOpenIndustries?.();
              }}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.025] dark:bg-white/[0.03] px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/40 hover:bg-cyan-500/10 transition-colors"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Factory className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                <span className="truncate">16 Industries</span>
              </span>
              <kbd className="font-mono text-[9.5px] text-slate-400">I</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onClosePopovers();
                onToggleWeatherPanel();
              }}
              className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.025] dark:bg-white/[0.03] px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors"
            >
              <span className="flex items-center gap-1.5 truncate">
                <CloudLightning className="h-3 w-3 shrink-0 text-rose-500 dark:text-rose-400" aria-hidden="true" />
                <span className="truncate">Weather Watch</span>
              </span>
              <kbd className="font-mono text-[9.5px] text-slate-400">W</kbd>
            </button>
          </div>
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
          No matching countries or sectors. Try &ldquo;Japan Tech&rdquo; or &ldquo;Kenya AI&rdquo;.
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
              className={`glass-interactive flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left ${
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

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      onClosePopovers();
      e.currentTarget.blur();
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
  };

  return (
    <motion.header
      ref={headerOuterRef}
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -18 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="pointer-events-none fixed inset-x-0 top-0 z-30 pt-[var(--atlas-topbar-top)] pl-[calc(var(--safe-left)+0.75rem)] pr-[calc(var(--safe-right)+0.75rem)] sm:pl-[calc(var(--safe-left)+1.25rem)] sm:pr-[calc(var(--safe-right)+1.25rem)]"
    >
      <div
        ref={headerBarRef}
        data-testid="atlas-topbar"
        className="pointer-events-auto relative mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-2 overflow-visible rounded-2xl liquid-glass px-2.5 sm:gap-3 sm:px-4"
      >
        {/* Left: Brand Wordmark + Unified Region Switcher */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              navigateClientRoute('/');
            }}
            className="flex min-h-[36px] items-center gap-2 shrink-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            aria-label="LEFATSHE.WORLD home"
            title="LEFATSHE.WORLD — Back to overview"
          >
            <span className="relative flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-xl bg-cyan-500/12 border border-cyan-500/25">
              <Compass className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            </span>
            <h1 className="font-display text-xs font-bold tracking-[0.03em] text-slate-900 dark:text-white whitespace-nowrap sm:text-sm sm:tracking-[0.04em]">
              <span className="sr-only">LEFATSHE.WORLD</span>
              <span aria-hidden="true" className="hidden min-[440px]:inline sm:hidden">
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
              onClick={() => onTogglePopover('region')}
              className={`glass-interactive flex h-9 sm:h-8 items-center gap-1.5 rounded-xl border px-3 sm:px-2.5 text-xs font-semibold whitespace-nowrap ${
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
                className={`h-3.5 w-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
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
                    style={{
                      top: regionBox.top,
                      left: regionBox.left,
                      width: regionBox.width,
                      maxHeight: regionBox.maxHeight,
                    }}
                    className="fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl liquid-glass modal-luminous-shell p-2 atlas-scroll"
                  >
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-1">
                      <div
                        className={`col-span-2 sm:col-span-1 flex min-h-[42px] w-full items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 transition-colors ${
                          regionFocus === 'global'
                            ? 'bg-cyan-600/16 dark:bg-cyan-500/22 text-slate-950 dark:text-white border border-cyan-600/35 dark:border-cyan-400/35'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07] border border-transparent'
                        }`}
                      >
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={regionFocus === 'global'}
                          data-testid="region-global-btn"
                          onClick={() => {
                            onChangeRegion('global');
                            onClosePopovers();
                          }}
                          className="flex flex-1 items-center gap-2 min-w-0 text-left px-0.5 py-0.5"
                        >
                          <Globe2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold leading-tight text-slate-950 dark:text-white">
                              Global View
                            </div>
                            <div className="text-[10.5px] text-slate-600 dark:text-slate-400">
                              All countries &amp; global corridors
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {regionFocus === 'global' && (
                            <Check className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
                          )}
                        </div>
                      </div>

                      {CONTINENT_CATALOG.map((continent) => {
                        const isActive = regionFocus === continent.id;
                        const count = continentCounts[continent.id];
                        return (
                          <div
                            key={continent.id}
                            className={`flex min-h-[42px] w-full items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 transition-colors sm:items-center ${
                              isActive
                                ? 'bg-cyan-600/16 dark:bg-cyan-500/22 text-slate-950 dark:text-white border border-cyan-600/35 dark:border-cyan-400/35'
                                : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07] border border-transparent'
                            }`}
                          >
                            <button
                              type="button"
                              role="menuitemradio"
                              aria-checked={isActive}
                              data-testid={`continent-option-${continent.id}`}
                              onClick={() => {
                                onChangeRegion(continent.id);
                                onClosePopovers();
                              }}
                              className="min-w-0 flex-1 text-left px-0.5 py-0.5"
                            >
                              <div className="flex items-center gap-1.5">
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
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {isActive && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-300"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                </FloatingOverlay>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Center: Universal Search (Desktop / Tablet) */}
        <div
          ref={searchWrapRef}
          data-overlay-anchor="search"
          className="relative hidden md:block flex-1 min-w-0 max-w-md"
        >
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
            aria-expanded={searchOpen}
            aria-controls={listboxId}
            aria-activedescendant={
              searchOpen && totalDropdownItems > 0 ? `atlas-search-option-${activeIndex}` : undefined
            }
            value={query}
            onFocus={() => {
              if (!searchOpen) onTogglePopover('search');
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!searchOpen) onTogglePopover('search');
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder={
              kidMode
                ? 'Search any country or capital city…'
                : 'Search a country, city, or topic (e.g. Kenya landmarks, Tokyo)…'
            }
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
            {searchOpen && searchBox.ready && (
              <FloatingOverlay>{renderResultsList(searchBox, 'hidden md:block')}</FloatingOverlay>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Streamlined Consolidated Actions (World Desk · Tools · Display) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => onTogglePopover('search')}
            data-testid="mobile-search-toggle"
            data-overlay-anchor="search"
            aria-label={searchOpen ? 'Close country search' : 'Search countries and sectors'}
            aria-expanded={searchOpen}
            className={`glass-interactive flex md:hidden h-9 w-9 items-center justify-center rounded-xl border shrink-0 ${
              searchOpen
                ? 'border-cyan-500/45 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50'
                : 'border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
            }`}
          >
            {searchOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Active Kid Mode Quick Exit Chip (only visible when Kid Mode is active) */}
          {kidMode && onToggleKidMode && (
            <button
              type="button"
              onClick={onToggleKidMode}
              data-testid="toggle-kid-mode-btn"
              aria-pressed={true}
              title="Exit Kid Explorer Mode"
              className="glass-interactive flex h-9 sm:h-8 items-center gap-1.5 rounded-xl border border-amber-500/80 bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 text-xs font-bold text-white shadow-sm shadow-amber-500/25 whitespace-nowrap shrink-0"
            >
              <Smile className="h-3.5 w-3.5 shrink-0 text-white" aria-hidden="true" />
              <span className="hidden sm:inline">Kid Mode</span>
            </button>
          )}

          {/* Everyday World Desk (Live Clocks · FX · Flights · Country of the Day) */}
          {!kidMode && onOpenDailyDesk && (
            <button
              type="button"
              onClick={onOpenDailyDesk}
              data-testid="open-daily-desk-btn"
              aria-label="Open World Desk (Live clocks, currency converter & flights)"
              title="World Desk: Live world clocks, meeting overlap, currency & flights (Press D)"
              className={`glass-interactive flex h-9 sm:h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                dailyDeskOpen
                  ? 'border-cyan-500/55 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 glow-cyan'
                  : 'border-cyan-500/30 dark:border-cyan-400/25 bg-cyan-500/[0.09] dark:bg-cyan-500/[0.12] text-cyan-950 dark:text-cyan-100 hover:bg-cyan-500/[0.16] dark:hover:bg-cyan-500/[0.20]'
              }`}
            >
              <Clock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">My Desk</span>
              {pinnedIso3s.length > 0 && (
                <span className="hidden lg:inline font-mono text-[10.5px] text-cyan-700 dark:text-cyan-300 tabular-nums">
                  {pinnedIso3s.length}
                </span>
              )}
            </button>
          )}

          {/* Consolidated Tools Menu (Desktop & Tablet) */}
          <div ref={toolsMenuRef} className="relative hidden md:block">
            <button
              type="button"
              data-testid="tools-menu-trigger"
              aria-haspopup="menu"
              aria-expanded={toolsMenuOpen}
              aria-label="Open Atlas Tools menu"
              onClick={() => onTogglePopover('tools')}
              title="Industries, Compare, Games, Weather Watch, Share & Space Intro"
              className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                toolsMenuOpen || industriesOpen || gamesOpen
                  ? 'border-cyan-500/45 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 glow-cyan'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              <span>Tools</span>
              {compareCount > 0 && (
                <span className="font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  {compareCount}
                </span>
              )}
              <ChevronDown
                className={`h-3 w-3 text-slate-500 dark:text-slate-400 transition-transform duration-200 ${
                  toolsMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {toolsMenuOpen && (
                <FloatingOverlay>
                  <motion.div
                    variants={popoverZoomVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    role="menu"
                    aria-label="Atlas exploration tools"
                    data-testid="tools-menu"
                    data-floating-layer=""
                    style={{
                      top: toolsBox.top,
                      left: toolsBox.left,
                      width: toolsBox.width,
                      maxHeight: toolsBox.maxHeight,
                    }}
                    className="fixed z-[80] overflow-y-auto rounded-2xl liquid-glass modal-luminous-shell p-3 atlas-scroll"
                  >
                    <div className="mb-2 px-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Explore &amp; Analyze
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {!kidMode && onOpenIndustries && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="open-industries-btn"
                          onClick={() => {
                            onClosePopovers();
                            onOpenIndustries();
                          }}
                          className={`glass-interactive flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                            industriesOpen
                              ? 'border-cyan-500/50 bg-cyan-500/15'
                              : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-cyan-500/40'
                          }`}
                        >
                          <Factory className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                          <span className="text-xs font-semibold text-slate-950 dark:text-white">
                            Industries
                          </span>
                          <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                            16 sectors &amp; exporters
                          </span>
                        </button>
                      )}

                      {!kidMode && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="open-compare-btn"
                          onClick={() => {
                            onClosePopovers();
                            onOpenCompare();
                          }}
                          className={`glass-interactive flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                            compareCount > 0
                              ? 'border-amber-500/45 bg-amber-500/12'
                              : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-amber-500/40'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between">
                            <GitCompareArrows className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                            {compareCount > 0 && (
                              <span className="font-mono text-[10.5px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                                {compareCount}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-slate-950 dark:text-white">
                            Compare
                          </span>
                          <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                            Side-by-side nations
                          </span>
                        </button>
                      )}

                      {onOpenPlanetLab && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="open-planet-lab-btn"
                          onClick={() => {
                            onClosePopovers();
                            onOpenPlanetLab();
                          }}
                          className="glass-interactive flex flex-col items-start gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] p-2.5 text-left hover:border-sky-500/45 transition-colors"
                        >
                          <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                          <span className="text-xs font-semibold text-slate-950 dark:text-white">
                            Planet Lab
                          </span>
                          <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                            Earth science &amp; math
                          </span>
                        </button>
                      )}

                      {onOpenGames && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="open-games-btn"
                          onClick={() => {
                            onClosePopovers();
                            onOpenGames('sprint');
                          }}
                          className="glass-interactive flex flex-col items-start gap-1 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] p-2.5 text-left hover:border-violet-500/45 transition-colors"
                        >
                          <Gamepad2 className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                          <span className="text-xs font-semibold text-slate-950 dark:text-white">
                            Play Games
                          </span>
                          <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                            5 World &amp; Science Games
                          </span>
                        </button>
                      )}

                      {!kidMode && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="tools-weather-btn"
                          onClick={() => {
                            onClosePopovers();
                            onToggleWeatherPanel();
                          }}
                          className={`glass-interactive flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                            weatherPanelOpen
                              ? 'border-rose-500/45 bg-rose-500/12'
                              : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:border-rose-500/40'
                          }`}
                        >
                          <CloudLightning className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                          <span className="text-xs font-semibold text-slate-950 dark:text-white">
                            Weather Watch
                          </span>
                          <span className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">
                            Live storms &amp; quakes
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Quick Actions List */}
                    <div className="mt-2.5 border-t border-slate-900/10 dark:border-white/10 pt-2 space-y-1">
                      {onToggleKidMode && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="toggle-kid-mode-btn"
                          onClick={() => {
                            onClosePopovers();
                            onToggleKidMode();
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07]"
                        >
                          <span className="flex items-center gap-2">
                            <Smile className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            <span>{kidMode ? 'Exit Kid Explorer Mode' : 'Kid Explorer Mode'}</span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {kidMode ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      )}

                      {onReplayIntro && (
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="replay-intro-btn"
                          onClick={() => {
                            onClosePopovers();
                            onReplayIntro();
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.07]"
                        >
                          <span className="flex items-center gap-2">
                            <Orbit className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                            <span>Replay Solar System Intro</span>
                          </span>
                        </button>
                      )}

                      {!kidMode && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            role="menuitem"
                            data-testid="copy-share-link"
                            onClick={() => {
                              void onCopyShareLink().then((ok) => {
                                if (!ok) return;
                                setLinkCopied(true);
                                window.setTimeout(() => setLinkCopied(false), 1600);
                              });
                            }}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]"
                          >
                            <Link2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                            <span>{linkCopied ? 'Copied' : 'Share Link'}</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            data-testid="toggle-focus-mode"
                            onClick={() => {
                              onClosePopovers();
                              onToggleFocusMode();
                            }}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]"
                          >
                            <EyeOff className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            <span>{focusMode ? 'Show UI' : 'Zen Mode'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Subtle Keyboard Cheat Strip */}
                    <div className="mt-2.5 border-t border-slate-900/10 dark:border-white/10 pt-2 text-[9.5px] tracking-tight text-slate-500 dark:text-slate-400 font-mono whitespace-nowrap">
                      / Search · D Desk · M Maps · I Industry · W Watch · G 2D/3D
                    </div>
                  </motion.div>
                </FloatingOverlay>
              )}
            </AnimatePresence>
          </div>

          {/* Consolidated 2-Tab Display & Workspace Settings Popover */}
          <div ref={displayMenuRef} className="relative">
            <button
              type="button"
              data-testid="display-settings-trigger"
              aria-haspopup="menu"
              aria-expanded={displayMenuOpen}
              aria-label="Display and appearance settings"
              onClick={() => onTogglePopover('display')}
              title="Appearance, workspace panels, offline cache & data sources"
              className={`glass-interactive flex h-9 sm:h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                displayMenuOpen
                  ? 'border-cyan-500/45 bg-cyan-500/18 text-cyan-950 dark:text-cyan-50 glow-cyan'
                  : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]'
              }`}
            >
              <SlidersHorizontal
                className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-cyan-600 dark:text-cyan-400"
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
                    style={{
                      top: displayBox.top,
                      left: displayBox.left,
                      width: displayBox.width,
                      maxHeight: displayBox.maxHeight,
                    }}
                    className="fixed z-[80] overflow-y-auto rounded-2xl liquid-glass modal-luminous-shell p-3.5 atlas-scroll"
                  >
                    {/* Clean 2-Tab Header: Appearance | Workspace */}
                    <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.05] p-1">
                      <button
                        type="button"
                        data-testid="display-tab-appearance"
                        onClick={() => setDisplayTab('appearance')}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          displayTab === 'appearance'
                            ? 'bg-white text-slate-950 shadow-sm dark:bg-cyan-500/25 dark:text-cyan-50'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        Appearance
                      </button>
                      <button
                        type="button"
                        data-testid="display-tab-workspace"
                        onClick={() => setDisplayTab('workspace')}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          displayTab === 'workspace'
                            ? 'bg-white text-slate-950 shadow-sm dark:bg-cyan-500/25 dark:text-cyan-50'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        Workspace
                      </button>
                    </div>

                    <AnimatePresence mode="wait" initial={false}>
                      {displayTab === 'appearance' ? (
                        <motion.div
                          key="display-tab-appearance-body"
                          variants={tabPanelFadeVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                        >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Map Theme
                          </span>
                          <span className="hidden sm:inline font-mono text-[10px] text-slate-500">
                            Key: T
                          </span>
                        </div>
                        <div
                          role="group"
                          aria-label="Visual display mode"
                          data-testid="theme-switcher"
                          className="grid grid-cols-3 gap-2"
                        >
                          {THEME_OPTIONS.map(({ id, label, title }) => {
                            const active = visualTheme === id;
                            const swatchBg =
                              id === 'dark'
                                ? 'bg-gradient-to-br from-[#061124] via-[#0d2240] to-[#083344]'
                                : id === 'light'
                                  ? 'bg-gradient-to-br from-[#f8fafc] via-[#e2e8f0] to-[#bae6fd]'
                                  : 'bg-gradient-to-br from-[#08203e] via-[#0e4a7b] to-[#1e7a56]';
                            const globeDot =
                              id === 'dark'
                                ? 'bg-gradient-to-br from-cyan-400/80 via-slate-700 to-slate-900 ring-1 ring-cyan-400/50'
                                : id === 'light'
                                  ? 'bg-gradient-to-br from-sky-300 via-emerald-200 to-slate-100 ring-1 ring-slate-400/50'
                                  : 'bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-900 ring-1 ring-white/60';
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => onChangeVisualTheme(id)}
                                aria-pressed={active}
                                title={title}
                                data-testid={`theme-btn-${id}`}
                                className={`glass-interactive group flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition-all ${
                                  active
                                    ? 'border-cyan-500/65 bg-cyan-500/12 text-cyan-950 dark:text-cyan-50 shadow-sm'
                                    : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:border-cyan-500/35'
                                }`}
                              >
                                <div
                                  className={`relative flex h-10 w-full items-center justify-center overflow-hidden rounded-lg ${swatchBg}`}
                                  aria-hidden="true"
                                >
                                  <span className={`h-6 w-6 rounded-full shadow-md ${globeDot}`} />
                                  {active && (
                                    <span className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-cyan-500 text-white">
                                      <Check className="h-2.5 w-2.5" />
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] font-semibold leading-none">{label}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-2.5 grid grid-cols-1 gap-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={reducedTransparency}
                            data-testid="toggle-reduced-transparency"
                            onClick={onToggleReducedTransparency}
                            className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-slate-900/8 dark:border-white/8 bg-slate-900/[0.025] dark:bg-white/[0.025] px-2.5 py-1.5 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Contrast className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                              <span className="min-w-0">
                                <span className="block font-medium leading-tight">High Contrast Glass</span>
                                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                  Solid opaque panels for crisp legibility
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                reducedTransparency ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  reducedTransparency ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>
                          {onToggleKidMode && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={kidMode}
                              data-testid="display-toggle-kid-mode"
                              onClick={() => {
                                onToggleKidMode();
                                onClosePopovers();
                              }}
                              className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-emerald-500/10 to-sky-500/10 px-2.5 py-1.5 text-left text-xs text-slate-800 dark:text-slate-100 hover:brightness-105 transition-all"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Smile className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                                <span className="min-w-0">
                                  <span className="block font-bold leading-tight">Kid Explorer Mode</span>
                                  <span className="block text-[10px] text-slate-600 dark:text-slate-300">
                                    Colourful storybook cards, stamps &amp; games
                                  </span>
                                </span>
                              </span>
                              <span
                                aria-hidden="true"
                                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                  kidMode ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                    kidMode ? 'translate-x-3.5' : 'translate-x-0.5'
                                  }`}
                                />
                              </span>
                            </button>
                          )}
                        </div>

                        <p className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-[10.5px] leading-snug text-slate-600 dark:text-slate-400">
                          {freshnessLabel}
                        </p>
                        <BuiltByCredit className="mt-1.5" />
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRefreshLive();
                              onClosePopovers();
                            }}
                            disabled={isRefreshing}
                            className="glass-interactive flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] disabled:opacity-50"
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
                              onClosePopovers();
                            }}
                            className="glass-interactive flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09]"
                          >
                            <Info className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                            <span>Sources</span>
                          </button>
                        </div>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="display-tab-workspace-body"
                          variants={tabPanelFadeVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                        >
                        {/* Workspace & HUD Visibility */}
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Visible Panels
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                onToggleFocusMode();
                                onClosePopovers();
                              }}
                              className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300"
                            >
                              {focusMode ? 'Show UI' : 'Zen Mode'}
                            </button>
                            <button
                              type="button"
                              data-testid="view-reset-default-btn"
                              onClick={onResetDefaultLayout}
                              className="text-[10.5px] font-medium text-cyan-700 dark:text-cyan-300 hover:underline"
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={legendVisible}
                            data-testid="view-toggle-mapLegend"
                            onClick={onToggleLegendVisible}
                            className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium leading-tight">Map Legend</span>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                Active metric color scale &amp; unit range
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                legendVisible ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  legendVisible ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={viewVisibility.bottomDock}
                            data-testid="view-toggle-bottomDock"
                            onClick={() => onToggleViewVisibility('bottomDock')}
                            className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium leading-tight">Summary Dock</span>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                Bottom summary bar, live radio &amp; TV controls
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                viewVisibility.bottomDock
                                  ? 'bg-cyan-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  viewVisibility.bottomDock ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={viewVisibility.countryLiveFeed}
                            data-testid="view-toggle-countryLiveFeed"
                            onClick={() => onToggleViewVisibility('countryLiveFeed')}
                            className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium leading-tight">Country Live Ticker</span>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                Real-time headlines &amp; official agency signals
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                viewVisibility.countryLiveFeed
                                  ? 'bg-cyan-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  viewVisibility.countryLiveFeed ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={weatherPanelOpen}
                            data-testid="view-toggle-weatherPanel"
                            data-overlay-anchor="weather"
                            onClick={() => {
                              onToggleWeatherPanel();
                              onClosePopovers();
                            }}
                            className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <span className="min-w-0">
                              <span className="block font-medium leading-tight">Weather &amp; Ocean Watch</span>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                NASA EONET, GDACS &amp; USGS alert feed
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                weatherPanelOpen ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                  weatherPanelOpen ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>
                        </div>

                        {/* Offline Atlas Cache & App Install */}
                        {(() => {
                          const offlineSummary = summarizeOfflineReadiness(offlineCacheStatus, isOnline);
                          return (
                            <div
                              data-testid="offline-cache-status-panel"
                              className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-3"
                            >
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                  Offline Map Cache
                                </span>
                                <span
                                  className={`font-mono text-[10px] font-semibold ${
                                    offlineSummary.tone === 'ready'
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : offlineSummary.tone === 'offline'
                                        ? 'text-amber-700 dark:text-amber-300'
                                        : 'text-cyan-700 dark:text-cyan-300'
                                  }`}
                                >
                                  {offlineSummary.label}
                                </span>
                              </div>
                              <p className="text-[10.5px] leading-snug text-slate-600 dark:text-slate-400">
                                {offlineSummary.detail}
                              </p>
                              <div className="mt-2 space-y-1.5">
                                {isOnline && offlineCacheStatus.supported && (
                                  <button
                                    type="button"
                                    data-testid="warm-offline-cache-btn"
                                    disabled={isWarmingOfflineCache}
                                    onClick={onWarmOfflineCache}
                                    className="glass-interactive flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.09] disabled:opacity-50"
                                  >
                                    <HardDriveDownload
                                      className={`h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 ${
                                        isWarmingOfflineCache ? 'animate-pulse' : ''
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {isWarmingOfflineCache
                                        ? 'Updating Offline Atlas…'
                                        : offlineCacheStatus.isReady
                                          ? 'Refresh Offline Map Cache'
                                          : 'Cache World Atlas Offline'}
                                    </span>
                                  </button>
                                )}
                                {!isOnline && (
                                  <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                                    <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>Offline — cached map stays interactive</span>
                                  </div>
                                )}
                                <PWAInstallButton variant="card" />
                              </div>
                            </div>
                          );
                        })()}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </FloatingOverlay>
              )}
            </AnimatePresence>
          </div>

          {onOpenQuickHelp && (
            <button
              type="button"
              onClick={onOpenQuickHelp}
              data-testid="open-quick-help-btn"
              aria-label="How to use the Atlas"
              title="Quick Guide — how to use the Atlas"
              className="glass-interactive flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:border-cyan-500/45 hover:text-cyan-700 dark:hover:text-cyan-300 shrink-0 transition-colors"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      <AnimatePresence>
        {searchOpen && (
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
                className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={mobileSearchInputRef}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={searchOpen}
                aria-controls={listboxId}
                aria-label="Search country, sector, AI, or trends"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={
                  kidMode
                    ? 'Search any country or capital city…'
                    : 'Search a country, city, or landmarks…'
                }
                className="w-full rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/85 dark:bg-slate-950/70 py-2.5 pl-9 pr-9 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-slate-500 dark:text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {mobileSearchBox.ready && (
              <FloatingOverlay>{renderResultsList(mobileSearchBox, 'md:hidden')}</FloatingOverlay>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
