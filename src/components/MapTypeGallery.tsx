import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Compass, Layers, Search, X } from 'lucide-react';
import type {
  ChoroplethMetricKey,
  HistoricalEraId,
  IsolineVariable,
  MapTypeCategoryId,
  MapTypeId,
  MapTypeSubOptions,
  VisualTheme,
} from '../types/atlas';
import {
  MAP_TYPES,
  MAP_TYPE_BY_ID,
  MAP_TYPE_CATEGORIES,
  type MapTypeDefinition,
} from '../data/mapTypes';
import { AnimatePresence, motion } from 'motion/react';
import { CHOROPLETH_METRICS } from '../data/africaConstants';
import { leftPanelVariants } from '../utils/motionPresets';
import { MobileBottomSheet } from './MobileBottomSheet';

interface MapTypeGalleryProps {
  isOpen: boolean;
  onClose: () => void;
  activeMapType: MapTypeId;
  onSelectMapType: (id: MapTypeId) => void;
  subOptions: MapTypeSubOptions;
  onChangeSubOptions: (next: Partial<MapTypeSubOptions>) => void;
  visualTheme: VisualTheme;
  isMobile?: boolean;
  desktopMaxHeightCss?: string;
}

/** Custom miniature inline SVG preview conveying each map type's exact cartographic signature */
function MapTypeMiniPreview({ def, isLight }: { def: MapTypeDefinition; isLight: boolean }) {
  const [c0, c1, c2, c3] = def.previewPalette;
  const bg = isLight ? def.oceanTintLight : def.oceanTintDark;

  return (
    <svg
      viewBox="0 0 88 52"
      className="h-12 w-20 shrink-0 rounded-lg border border-black/10 dark:border-white/10"
      aria-hidden="true"
    >
      <rect width="88" height="52" rx="6" fill={bg} />

      {def.id === 'political' && (
        <>
          <path d="M8 10 L36 8 L40 28 L12 32 Z" fill={c0} stroke="#fff" strokeWidth="1" />
          <path d="M36 8 L76 12 L72 34 L40 28 Z" fill={c1} stroke="#fff" strokeWidth="1" />
          <path d="M12 32 L40 28 L52 46 L16 46 Z" fill={c2} stroke="#fff" strokeWidth="1" />
          <path d="M40 28 L72 34 L78 47 L52 46 Z" fill={c3} stroke="#fff" strokeWidth="1" />
          <circle cx="25" cy="20" r="2.2" fill="#F59E0B" stroke="#fff" strokeWidth="0.8" />
          <circle cx="56" cy="22" r="2.2" fill="#F59E0B" stroke="#fff" strokeWidth="0.8" />
        </>
      )}

      {def.id === 'physical' && (
        <>
          <path d="M10 12 Q35 6 76 14 L78 40 Q42 46 12 38 Z" fill={c0} />
          <ellipse cx="32" cy="24" rx="16" ry="8" fill={c1} opacity="0.9" />
          <path d="M44 16 L54 11 L64 20 L56 30 L42 26 Z" fill={c2} />
          <path d="M18 16 Q32 28 46 36 T74 28" fill="none" stroke="#38BDF8" strokeWidth="1.6" />
        </>
      )}

      {def.id === 'topographic' && (
        <>
          <ellipse cx="44" cy="26" rx="34" ry="20" fill={c0} stroke={c1} strokeWidth="1.2" />
          <ellipse cx="44" cy="26" rx="25" ry="14" fill="none" stroke={c1} strokeWidth="1.2" />
          <ellipse cx="44" cy="26" rx="16" ry="9" fill={c2} opacity="0.7" stroke={c3} strokeWidth="1" />
          <ellipse cx="44" cy="26" rx="7" ry="4" fill="none" stroke={c3} strokeWidth="1" />
          <polygon points="44,21 47,27 41,27" fill={c3} />
        </>
      )}

      {def.id === 'road' && (
        <>
          <rect x="6" y="6" width="76" height="40" rx="4" fill={isLight ? '#E2E8F0' : '#1E293B'} />
          <path d="M8 38 Q32 22 80 14" fill="none" stroke={c0} strokeWidth="2.6" />
          <path d="M22 6 L46 46" fill="none" stroke={c1} strokeWidth="1.8" />
          <path d="M8 20 L80 34" fill="none" stroke={c2} strokeWidth="1.1" strokeDasharray="3 2" />
          <circle cx="35" cy="26" r="3" fill="#38BDF8" stroke="#fff" strokeWidth="1" />
          <circle cx="62" cy="18" r="2.5" fill="#38BDF8" stroke="#fff" strokeWidth="0.9" />
        </>
      )}

      {def.id === 'cadastral' && (
        <>
          <rect x="8" y="8" width="22" height="16" fill={c0} opacity="0.55" stroke="#fff" strokeWidth="0.9" />
          <rect x="30" y="8" width="26" height="16" fill={c1} opacity="0.55" stroke="#fff" strokeWidth="0.9" />
          <rect x="56" y="8" width="24" height="22" fill={c2} opacity="0.55" stroke="#fff" strokeWidth="0.9" />
          <rect x="8" y="24" width="32" height="20" fill={c2} opacity="0.55" stroke="#fff" strokeWidth="0.9" />
          <rect x="40" y="24" width="16" height="20" fill={c3} opacity="0.55" stroke="#fff" strokeWidth="0.9" />
          <rect x="56" y="30" width="24" height="14" fill={c0} opacity="0.55" stroke="#fff" strokeWidth="0.9" />
        </>
      )}

      {def.id === 'nautical' && (
        <>
          <path d="M0 0 L24 0 L18 22 L28 52 L0 52 Z" fill={c2} />
          <path d="M26 4 Q36 24 32 48" fill="none" stroke={c1} strokeWidth="1" />
          <path d="M36 4 Q48 24 44 48" fill="none" stroke={c1} strokeWidth="1" opacity="0.65" />
          <path d="M40 44 L76 12" fill="none" stroke="#A855F7" strokeWidth="1.6" strokeDasharray="4 2" />
          <circle cx="56" cy="28" r="2.6" fill="#F59E0B" />
          <polygon points="70,36 74,43 66,43" fill={c3} />
        </>
      )}

      {def.id === 'aeronautical' && (
        <>
          <rect x="10" y="8" width="68" height="36" fill="none" stroke={c2} strokeWidth="1" strokeDasharray="3 2" />
          <line x1="14" y1="38" x2="74" y2="14" stroke={c1} strokeWidth="1.6" />
          <line x1="20" y1="14" x2="70" y2="38" stroke={c0} strokeWidth="1.3" />
          <circle cx="44" cy="26" r="8" fill="none" stroke={c0} strokeWidth="1" />
          <polygon points="44,22 48,28 40,28" fill="#F59E0B" />
        </>
      )}

      {def.id === 'bathymetric' && (
        <>
          <rect width="88" height="52" rx="6" fill={c3} />
          <path d="M0 10 Q28 18 52 8 T88 14 L88 0 L0 0 Z" fill={c0} opacity="0.65" />
          <path d="M0 20 Q30 30 58 18 T88 26" fill="none" stroke={c1} strokeWidth="1.5" />
          <path d="M12 36 Q44 44 78 32" fill="none" stroke="#020617" strokeWidth="3.5" />
          <path d="M10 26 L78 24" fill="none" stroke={c1} strokeWidth="1.2" strokeDasharray="3 2" />
        </>
      )}

      {def.id === 'planar' && (
        <>
          <rect x="8" y="8" width="14" height="10" fill={c1} />
          <rect x="25" y="8" width="18" height="10" fill={c2} />
          <rect x="46" y="8" width="12" height="16" fill={c3} />
          <rect x="61" y="8" width="18" height="12" fill={c1} />
          <rect x="8" y="22" width="18" height="20" fill={c2} />
          <rect x="30" y="22" width="13" height="12" fill={c3} />
          <rect x="30" y="37" width="28" height="7" fill={c1} />
          <rect x="61" y="24" width="18" height="20" fill={c2} />
        </>
      )}

      {def.id === 'choropleth' && (
        <>
          <path d="M8 10 L36 10 L36 28 L8 28 Z" fill={c0} stroke="#fff" strokeWidth="0.8" />
          <path d="M36 10 L62 10 L62 28 L36 28 Z" fill={c2} stroke="#fff" strokeWidth="0.8" />
          <path d="M62 10 L80 10 L80 42 L62 42 Z" fill={c3} stroke="#fff" strokeWidth="0.8" />
          <path d="M8 28 L62 28 L62 42 L8 42 Z" fill={c1} stroke="#fff" strokeWidth="0.8" />
        </>
      )}

      {def.id === 'dot-density' && (
        <>
          <rect x="8" y="8" width="72" height="36" rx="4" fill={isLight ? '#E2E8F0' : '#1E293B'} />
          {[
            [20, 18], [24, 22], [22, 26], [28, 20], [26, 25], [31, 24], [18, 24],
            [52, 16], [56, 20], [58, 17], [60, 22], [55, 25], [63, 19], [66, 23],
            [40, 34], [45, 36], [68, 36],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="1.9" fill={idx % 2 === 0 ? c0 : c1} />
          ))}
        </>
      )}

      {def.id === 'proportional-symbol' && (
        <>
          <circle cx="24" cy="26" r="12" fill={c0} fillOpacity="0.45" stroke={c0} strokeWidth="1.5" />
          <circle cx="54" cy="22" r="15" fill={c1} fillOpacity="0.45" stroke={c1} strokeWidth="1.5" />
          <circle cx="70" cy="36" r="6" fill={c2} fillOpacity="0.55" stroke={c1} strokeWidth="1.2" />
          <circle cx="38" cy="38" r="4.5" fill={c2} fillOpacity="0.55" stroke={c0} strokeWidth="1" />
        </>
      )}

      {def.id === 'heat-map' && (
        <>
          <defs>
            <radialGradient id="hm-prev-1" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={c3} stopOpacity="0.95" />
              <stop offset="45%" stopColor={c2} stopOpacity="0.7" />
              <stop offset="80%" stopColor={c1} stopOpacity="0.35" />
              <stop offset="100%" stopColor={c0} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="30" cy="26" r="22" fill="url(#hm-prev-1)" />
          <circle cx="62" cy="22" r="18" fill="url(#hm-prev-1)" />
        </>
      )}

      {def.id === 'cartogram' && (
        <>
          <rect x="10" y="10" width="28" height="28" rx="4" fill={c0} stroke="#fff" strokeWidth="1" />
          <rect x="40" y="8" width="22" height="18" rx="4" fill={c1} stroke="#fff" strokeWidth="1" />
          <rect x="64" y="10" width="14" height="14" rx="3" fill={c2} stroke="#fff" strokeWidth="1" />
          <rect x="40" y="28" width="38" height="16" rx="4" fill={c3} stroke="#fff" strokeWidth="1" />
        </>
      )}

      {def.id === 'flow-map' && (
        <>
          <path d="M14 36 Q42 8 74 18" fill="none" stroke={c1} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M14 36 Q46 28 74 38" fill="none" stroke={c0} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M22 14 Q48 20 74 18" fill="none" stroke={c2} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="14" cy="36" r="3" fill="#fff" />
          <circle cx="74" cy="18" r="3" fill="#fff" />
        </>
      )}

      {def.id === 'isoline' && (
        <>
          <path d="M4 14 Q28 6 52 14 T84 12" fill="none" stroke={c3} strokeWidth="1.8" />
          <path d="M4 24 Q28 16 52 24 T84 22" fill="none" stroke={c2} strokeWidth="1.8" />
          <path d="M4 34 Q28 26 52 34 T84 32" fill="none" stroke={c1} strokeWidth="1.8" />
          <path d="M4 44 Q28 36 52 44 T84 42" fill="none" stroke={c0} strokeWidth="1.8" />
        </>
      )}

      {def.id === 'dasymetric' && (
        <>
          <rect x="8" y="8" width="72" height="36" rx="4" fill={c2} opacity="0.55" />
          <path d="M10 14 Q28 12 36 22 Q24 28 10 24 Z" fill={c0} />
          <path d="M52 26 Q70 22 78 34 Q66 42 50 38 Z" fill={c1} />
          <line x1="38" y1="12" x2="66" y2="24" stroke="#94A3B8" strokeWidth="1" strokeDasharray="2 2" />
        </>
      )}

      {def.id === 'bivariate' && (
        <g transform="translate(22, 6)">
          {[
            ['#BE64AC', '#8C62AA', '#3B4994'],
            ['#DFB0D6', '#A5ADD3', '#5698B9'],
            ['#E8E8E8', '#ACE4E4', '#5AC8C8'],
          ].map((row, r) =>
            row.map((col, c) => (
              <rect
                key={`${r}-${c}`}
                x={c * 14}
                y={r * 13}
                width="13"
                height="12"
                rx="1.5"
                fill={col}
              />
            ))
          )}
        </g>
      )}

      {def.id === 'climate' && (
        <>
          <rect x="6" y="6" width="76" height="9" fill={c3} />
          <rect x="6" y="15" width="76" height="10" fill={c1} />
          <rect x="6" y="25" width="76" height="11" fill={c0} />
          <rect x="6" y="36" width="76" height="10" fill={c2} />
        </>
      )}

      {def.id === 'weather-synoptic' && (
        <>
          <path d="M12 38 Q30 20 50 18" fill="none" stroke={c0} strokeWidth="2" />
          <path d="M50 18 Q64 20 78 30" fill="none" stroke={c1} strokeWidth="2" />
          <circle cx="26" cy="18" r="7" fill={c0} fillOpacity="0.25" stroke={c0} strokeWidth="1" />
          <text x="23" y="21" fontSize="9" fontWeight="700" fill="#fff">H</text>
          <circle cx="56" cy="34" r="7" fill={c1} fillOpacity="0.25" stroke={c1} strokeWidth="1" />
          <text x="53" y="37" fontSize="9" fontWeight="700" fill="#fff">L</text>
        </>
      )}

      {def.id === 'geological' && (
        <>
          <path d="M8 10 L44 10 L36 42 L8 42 Z" fill={c0} opacity="0.75" />
          <path d="M44 10 L80 10 L80 28 L40 28 Z" fill={c1} opacity="0.75" />
          <path d="M40 28 L80 28 L80 42 L36 42 Z" fill={c2} opacity="0.75" />
          <path d="M12 40 Q42 26 76 12" fill="none" stroke="#F43F5E" strokeWidth="2.2" />
        </>
      )}

      {def.id === 'soil' && (
        <>
          <rect x="8" y="8" width="72" height="12" rx="2" fill={c0} />
          <rect x="8" y="20" width="72" height="12" rx="2" fill={c1} />
          <rect x="8" y="32" width="72" height="12" rx="2" fill={c2} />
        </>
      )}

      {def.id === 'lulc' && (
        <>
          <path d="M8 8 L46 8 L40 30 L8 28 Z" fill={c0} />
          <path d="M46 8 L80 8 L80 30 L40 30 Z" fill={c1} />
          <path d="M8 28 L80 30 L80 44 L8 44 Z" fill={c2} />
          <circle cx="58" cy="20" r="4" fill={c3} />
          <circle cx="28" cy="20" r="3" fill={c3} />
        </>
      )}

      {def.id === 'hazard' && (
        <>
          <path d="M12 42 Q26 14 48 16 T78 38" fill="none" stroke={c0} strokeWidth="2.6" />
          <circle cx="26" cy="20" r="6" fill={c1} fillOpacity="0.45" stroke={c1} strokeWidth="1.2" />
          <circle cx="62" cy="26" r="7" fill={c0} fillOpacity="0.4" stroke={c0} strokeWidth="1.2" />
          <circle cx="46" cy="36" r="4.5" fill={c3} fillOpacity="0.5" />
        </>
      )}

      {def.id === 'historical' && (
        <>
          <ellipse cx="32" cy="24" rx="18" ry="11" fill={c1} opacity="0.65" />
          <ellipse cx="62" cy="26" rx="14" ry="10" fill={c2} opacity="0.65" />
          <path d="M16 32 Q44 14 74 22" fill="none" stroke="#DC2626" strokeWidth="1.8" strokeDasharray="4 2" />
          <circle cx="32" cy="24" r="2.2" fill="#F59E0B" />
          <circle cx="62" cy="26" r="2.2" fill="#F59E0B" />
        </>
      )}

      {def.id === 'time-zone' && (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect
              key={i}
              x={8 + i * 12}
              y={6}
              width="12"
              height="40"
              fill={i === 3 ? c3 : i % 2 === 0 ? c0 : c1}
              fillOpacity={i === 3 ? 0.55 : 0.35}
              stroke="#fff"
              strokeOpacity="0.25"
              strokeWidth="0.6"
            />
          ))}
        </>
      )}

      {def.id === 'transit-schematic' && (
        <>
          <polyline points="10,16 34,16 48,30 78,30" fill="none" stroke={c0} strokeWidth="2.6" />
          <polyline points="14,40 34,20 56,20 74,10" fill="none" stroke={c1} strokeWidth="2.6" />
          <polyline points="42,8 42,44" fill="none" stroke={c2} strokeWidth="2.4" />
          {[
            [34, 16],
            [42, 20],
            [48, 30],
            [74, 10],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="3" fill="#fff" stroke="#0F172A" strokeWidth="1.2" />
          ))}
        </>
      )}
    </svg>
  );
}

export function MapTypeGallery({
  isOpen,
  onClose,
  activeMapType,
  onSelectMapType,
  subOptions,
  onChangeSubOptions,
  visualTheme,
  isMobile = false,
  desktopMaxHeightCss = 'calc(100dvh - 18rem)',
}: MapTypeGalleryProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | MapTypeCategoryId>('all');
  const searchRef = useRef<HTMLInputElement>(null);
  const isLight = visualTheme === 'light';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredMaps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MAP_TYPES.filter((m) => {
      if (activeCategory !== 'all' && m.category !== activeCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.shortName.toLowerCase().includes(q) ||
        m.tagline.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.keyFeatures.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [query, activeCategory]);

  const activeDef = MAP_TYPE_BY_ID[activeMapType];

  const subtleBorder = isLight ? 'border-slate-200/80' : 'border-white/10';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  if (isMobile) {
    return (
      <MobileBottomSheet
        open={isOpen}
        title="Cartographic Map Types"
        subtitle={`Active: ${activeDef.name} · 27 modes`}
        icon={<Compass className="h-5 w-5 text-sky-500" aria-hidden="true" />}
        testId="map-type-gallery"
        closeLabel="Close Map Types Gallery"
        onClose={onClose}
      >
        <div className="-mx-4 -my-3.5 flex flex-col">
          {/* Search & Category Tabs */}
          <div className={`space-y-2.5 border-b px-4 py-3 ${subtleBorder}`}>
            <div className="relative">
              <Search className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedText}`} />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 27 map modes (e.g. choropleth, bivariate, night, radar)…"
                aria-label="Search map types"
                data-testid="map-type-search"
                className={`h-9 w-full rounded-xl border pl-9 pr-8 text-xs outline-none transition ${
                  isLight
                    ? 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white'
                    : 'border-white/10 bg-white/5 text-slate-100 placeholder:text-slate-500 focus:border-sky-400/70 focus:bg-white/10'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear map type search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 atlas-scroll">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition ${
                  activeCategory === 'all'
                    ? 'bg-sky-500 text-white'
                    : isLight
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      : 'bg-white/8 text-slate-300 hover:bg-white/12'
                }`}
              >
                All ({MAP_TYPES.length})
              </button>
              {MAP_TYPE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition ${
                    activeCategory === cat.id
                      ? 'bg-sky-500 text-white'
                      : isLight
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/8 text-slate-300 hover:bg-white/12'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-2 px-4 py-3">
            {filteredMaps.length === 0 ? (
              <div className={`py-8 text-center text-xs ${mutedText}`}>
                No map types matched “{query}”.
              </div>
            ) : (
              filteredMaps.map((m) => {
                const isSelected = m.id === activeMapType;
                const catMeta = MAP_TYPE_CATEGORIES.find((c) => c.id === m.category);
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`map-type-option-${m.id}`}
                    onClick={() => onSelectMapType(m.id)}
                    className={`group flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? isLight
                          ? 'border-sky-500 bg-sky-50/90 ring-1 ring-sky-500/30'
                          : 'border-sky-400/70 bg-sky-500/15 ring-1 ring-sky-400/30'
                        : isLight
                          ? 'border-slate-200/80 bg-white/80 hover:border-slate-300'
                          : 'border-white/8 bg-white/[0.025] hover:border-white/20'
                    }`}
                  >
                    <MapTypeMiniPreview def={m} isLight={isLight} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{m.name}</span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className={`text-[10px] ${mutedText}`}>{catMeta?.shortLabel}</span>
                          {isSelected && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-sky-500 text-white">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </div>
                      </div>
                      <p className={`mt-0.5 line-clamp-2 text-[11px] leading-snug ${mutedText}`}>
                        {m.description}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </MobileBottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="map-type-gallery-panel"
          variants={leftPanelVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          data-testid="map-type-gallery"
          style={{ maxHeight: desktopMaxHeightCss }}
          className={`pointer-events-auto fixed left-[calc(var(--safe-left)+1rem)] top-[var(--atlas-hud-top-lower)] z-[45] flex w-[420px] lg:w-[500px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell ${
            isLight ? 'text-slate-900' : 'text-slate-100'
          }`}
        >
      {/* Header */}
      <div className={`flex items-center justify-between border-b px-4 py-3 ${subtleBorder}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-sky-400" />
            <h2 className="font-display text-sm font-semibold tracking-tight">
              Cartographic Map Types
            </h2>
            <span className={`font-mono text-[11px] ${mutedText}`}>· 27 modes</span>
          </div>
          <p className={`mt-0.5 truncate text-xs ${mutedText}`}>
            Active: <span className="font-medium text-sky-400">{activeDef.name}</span> — {activeDef.tagline}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Map Types Gallery"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
            isLight
              ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
              : 'border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search & Category Tabs */}
      <div className={`space-y-2.5 border-b px-4 py-3 ${subtleBorder}`}>
        <div className="relative">
          <Search className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedText}`} />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 27 map types (e.g. bathymetric, bivariate, soil, cartogram)…"
            data-testid="map-type-search"
            className={`w-full rounded-xl border py-2 pl-9 pr-8 text-xs outline-none transition ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white'
                : 'border-white/10 bg-white/[0.04] text-slate-100 placeholder:text-slate-500 focus:border-sky-400/60 focus:bg-white/[0.07]'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 ${mutedText} hover:text-sky-400`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            data-testid="map-cat-all"
            className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
              activeCategory === 'all'
                ? 'bg-sky-500 text-white'
                : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            All (27)
          </button>
          {MAP_TYPE_CATEGORIES.map((cat) => {
            const count = MAP_TYPES.filter((m) => m.category === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                data-testid={`map-cat-${cat.id}`}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                  active
                    ? 'bg-sky-500 text-white'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {cat.shortLabel} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Contextual Sub-Controls for Bivariate / Isoline / Historical */}
      {activeDef.hasSubControls && (
        <div
          className={`border-b px-4 py-2.5 ${subtleBorder} ${
            isLight ? 'bg-sky-50/70' : 'bg-sky-500/[0.07]'
          }`}
        >
          {activeDef.hasSubControls === 'bivariate' && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-sky-400">
                Bivariate 3×3 Matrix Variables
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className={`text-[10px] ${mutedText}`}>X-Axis (Horizontal →)</span>
                  <select
                    value={subOptions.bivariateX}
                    onChange={(e) =>
                      onChangeSubOptions({ bivariateX: e.target.value as ChoroplethMetricKey })
                    }
                    className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs outline-none ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-white/15 bg-slate-900 text-slate-100'
                    }`}
                  >
                    {CHOROPLETH_METRICS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.shortLabel}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={`text-[10px] ${mutedText}`}>Y-Axis (Vertical ↑)</span>
                  <select
                    value={subOptions.bivariateY}
                    onChange={(e) =>
                      onChangeSubOptions({ bivariateY: e.target.value as ChoroplethMetricKey })
                    }
                    className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs outline-none ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-white/15 bg-slate-900 text-slate-100'
                    }`}
                  >
                    {CHOROPLETH_METRICS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.shortLabel}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {activeDef.hasSubControls === 'isoline' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-teal-400">Isoline Variable</span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'temperature', label: 'Isotherms (°C)' },
                    { id: 'pressure', label: 'Isobars (hPa)' },
                    { id: 'rainfall', label: 'Isohyets (mm)' },
                  ] as Array<{ id: IsolineVariable; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeSubOptions({ isolineVariable: item.id })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      subOptions.isolineVariable === item.id
                        ? 'bg-teal-500 text-white'
                        : isLight
                          ? 'bg-white text-slate-700 hover:bg-slate-100'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeDef.hasSubControls === 'historical' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-amber-400">Historical Era</span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'ancient', label: 'Ancient ~200 CE' },
                    { id: 'exploration', label: 'Exploration ~1550' },
                    { id: 'modern-1900', label: 'Industrial ~1900' },
                  ] as Array<{ id: HistoricalEraId; label: string }>
                ).map((era) => (
                  <button
                    key={era.id}
                    type="button"
                    onClick={() => onChangeSubOptions({ historicalEra: era.id })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      subOptions.historicalEra === era.id
                        ? 'bg-amber-600 text-white'
                        : isLight
                          ? 'bg-white text-slate-700 hover:bg-slate-100'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {era.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Map Type Cards List */}
      <div className="flex-1 overflow-y-auto px-3 py-3">
        {filteredMaps.length === 0 ? (
          <div className={`py-10 text-center text-xs ${mutedText}`}>
            No map types matched “{query}”.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {filteredMaps.map((m) => {
              const isSelected = m.id === activeMapType;
              const catMeta = MAP_TYPE_CATEGORIES.find((c) => c.id === m.category);
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`map-type-option-${m.id}`}
                  onClick={() => onSelectMapType(m.id)}
                  className={`group flex w-full items-start gap-3 rounded-xl border p-2.5 text-left transition ${
                    isSelected
                      ? isLight
                        ? 'border-sky-500 bg-sky-50/90 ring-1 ring-sky-500/30'
                        : 'border-sky-400/70 bg-sky-500/15 ring-1 ring-sky-400/30'
                      : isLight
                        ? 'border-slate-200/80 bg-white/80 hover:border-slate-300 hover:bg-slate-50'
                        : 'border-white/8 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.06]'
                  }`}
                >
                  <MapTypeMiniPreview def={m} isLight={isLight} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">
                        {m.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className={`text-[10px] ${mutedText}`}>
                          {catMeta?.shortLabel}
                        </span>
                        {isSelected && (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-sky-500 text-white">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                    </div>
                    <p className={`mt-0.5 line-clamp-2 text-[11px] leading-snug ${mutedText}`}>
                      {m.description}
                    </p>
                    <div className={`mt-1 truncate text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {m.keyFeatures.join(' · ')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer note */}
      <div className={`flex items-center justify-between border-t px-4 py-2 text-[11px] ${subtleBorder} ${mutedText}`}>
        <span className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-sky-400" />
          Works across both 2D flat atlas &amp; 3D globe
        </span>
        <span className="font-mono text-[10px]">Press M to toggle</span>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
