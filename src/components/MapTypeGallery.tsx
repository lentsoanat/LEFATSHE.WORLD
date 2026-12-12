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
import { leftPanelVariants, trayCollapseVariants } from '../utils/motionPresets';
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

/** High-craft miniature SVG preview reflecting each map style's real cartographic look */
function MapTypeMiniPreview({ def, isLight }: { def: MapTypeDefinition; isLight: boolean }) {
  const [c0, c1, c2, c3] = def.previewPalette;
  const bg = isLight ? def.oceanTintLight : def.oceanTintDark;
  const gradId = `hm-prev-${def.id}-${isLight ? 'l' : 'd'}`;

  return (
    <svg
      viewBox="0 0 88 52"
      className="h-12 w-20 shrink-0 rounded-lg border border-black/10 dark:border-white/15 shadow-sm"
      aria-hidden="true"
    >
      <rect width="88" height="52" rx="6" fill={bg} />

      {def.id === 'political' && (
        <>
          <path d="M6 11 Q20 7 37 9 L41 28 L12 33 Z" fill={c0} stroke={isLight ? '#FFFFFF' : '#E2E8F0'} strokeWidth="0.95" />
          <path d="M37 9 Q56 8 76 13 L71 33 L41 28 Z" fill={c1} stroke={isLight ? '#FFFFFF' : '#E2E8F0'} strokeWidth="0.95" />
          <path d="M12 33 L41 28 L52 46 Q30 48 15 44 Z" fill={c2} stroke={isLight ? '#FFFFFF' : '#E2E8F0'} strokeWidth="0.95" />
          <path d="M41 28 L71 33 L78 46 L52 46 Z" fill={c3} stroke={isLight ? '#FFFFFF' : '#E2E8F0'} strokeWidth="0.95" />
          {/* Star-in-circle capital markers */}
          <circle cx="24" cy="20" r="3" fill="#FFFBEB" stroke="#B45309" strokeWidth="0.9" />
          <circle cx="24" cy="20" r="1.2" fill="#D97706" />
          <circle cx="56" cy="21" r="3" fill="#FFFBEB" stroke="#B45309" strokeWidth="0.9" />
          <circle cx="56" cy="21" r="1.2" fill="#D97706" />
        </>
      )}

      {def.id === 'physical' && (
        <>
          <path d="M8 13 Q34 5 77 14 L79 39 Q44 47 11 39 Z" fill={c0} />
          <path d="M16 20 Q34 15 48 24 Q36 33 18 29 Z" fill={c1} opacity="0.9" />
          {/* Shaded mountain ridge chain */}
          <path d="M44 16 L54 10 L65 18 L58 31 L42 26 Z" fill={c2} />
          <path d="M46 17 L54 11 L62 19" fill="none" stroke="#F8FAFC" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
          <path d="M48 20 L55 15 L63 22" fill="none" stroke="#5C4033" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
          {/* Double-cased river */}
          <path d="M14 16 Q30 27 46 35 T76 28" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeOpacity="0.35" strokeLinecap="round" />
          <path d="M14 16 Q30 27 46 35 T76 28" fill="none" stroke="#2563EB" strokeWidth="1.35" strokeLinecap="round" />
        </>
      )}

      {def.id === 'topographic' && (
        <>
          {/* Organic irregular contour rings */}
          <path d="M12 28 Q16 10 44 8 Q74 9 77 27 Q74 44 44 45 Q14 44 12 28 Z" fill={c0} stroke={c1} strokeWidth="1.15" />
          <path d="M20 27 Q23 14 44 13 Q65 14 68 27 Q65 39 44 40 Q22 39 20 27 Z" fill="none" stroke={c1} strokeWidth="1.05" />
          <path d="M28 26 Q31 18 44 18 Q57 18 59 26 Q57 34 44 35 Q30 34 28 26 Z" fill={c2} fillOpacity="0.65" stroke={c3} strokeWidth="1.15" />
          <path d="M36 26 Q38 22 44 22 Q50 22 51 26 Q50 30 44 31 Q37 30 36 26 Z" fill="none" stroke={c3} strokeWidth="1" />
          <polygon points="44,21 47.2,27.5 40.8,27.5" fill={c3} stroke="#FFF" strokeWidth="0.6" />
        </>
      )}

      {def.id === 'road' && (
        <>
          <rect x="6" y="6" width="76" height="40" rx="4" fill={isLight ? '#EDEAE2' : '#1A2230'} />
          {/* Secondary road */}
          <path d="M8 21 L80 35" fill="none" stroke={c2} strokeWidth="1.4" strokeDasharray="3 2" />
          <path d="M22 6 L46 46" fill="none" stroke={isLight ? '#FFFFFF' : '#0F172A'} strokeWidth="3.2" />
          <path d="M22 6 L46 46" fill="none" stroke={c1} strokeWidth="1.9" />
          {/* Primary expressway with casing */}
          <path d="M8 38 Q32 22 80 14" fill="none" stroke={isLight ? '#78350F' : '#020617'} strokeWidth="4.2" strokeLinecap="round" />
          <path d="M8 38 Q32 22 80 14" fill="none" stroke={c0} strokeWidth="2.5" strokeLinecap="round" />
          {/* Highway shield badge */}
          <rect x="49" y="13" width="16" height="9" rx="2.5" fill="#15803D" stroke="#FFFFFF" strokeWidth="0.8" />
          <text x="57" y="19.5" textAnchor="middle" fontSize="5.6" fontWeight="700" fill="#FFFFFF">I-80</text>
          {/* Interchange circle */}
          <circle cx="34" cy="25" r="3" fill="#FFFFFF" stroke={c3} strokeWidth="1.3" />
        </>
      )}

      {def.id === 'cadastral' && (
        <>
          <rect x="7" y="7" width="23" height="17" fill={c0} fillOpacity="0.6" stroke="#FFFFFF" strokeWidth="0.9" />
          <rect x="30" y="7" width="26" height="17" fill={c1} fillOpacity="0.6" stroke="#FFFFFF" strokeWidth="0.9" />
          <rect x="56" y="7" width="25" height="22" fill={c2} fillOpacity="0.6" stroke="#FFFFFF" strokeWidth="0.9" />
          <rect x="7" y="24" width="33" height="21" fill={c2} fillOpacity="0.5" stroke="#FFFFFF" strokeWidth="0.9" />
          <rect x="40" y="24" width="16" height="21" fill={c3} fillOpacity="0.55" stroke="#FFFFFF" strokeWidth="0.9" />
          <rect x="56" y="29" width="25" height="16" fill={c0} fillOpacity="0.55" stroke="#FFFFFF" strokeWidth="0.9" />
          <text x="18.5" y="17.5" textAnchor="middle" fontSize="5.2" fontWeight="700" fill={isLight ? '#1E293B' : '#F8FAFC'}>RES</text>
          <text x="43" y="17.5" textAnchor="middle" fontSize="5.2" fontWeight="700" fill={isLight ? '#1E293B' : '#F8FAFC'}>BIZ</text>
          <text x="68.5" y="20" textAnchor="middle" fontSize="5.2" fontWeight="700" fill={isLight ? '#1E293B' : '#F8FAFC'}>PARK</text>
        </>
      )}

      {def.id === 'nautical' && (
        <>
          <path d="M0 0 L24 0 L18 22 L28 52 L0 52 Z" fill={c2} stroke={isLight ? '#9A8B6E' : '#57534E'} strokeWidth="0.8" />
          <path d="M26 4 Q35 24 31 48" fill="none" stroke={c1} strokeWidth="0.9" opacity="0.7" />
          <path d="M35 4 Q45 24 41 48" fill="none" stroke={c1} strokeWidth="0.8" opacity="0.45" />
          {/* Cased magenta shipping lane */}
          <path d="M36 45 L78 12" fill="none" stroke="#C026D3" strokeWidth="2.8" strokeOpacity="0.22" />
          <path d="M36 45 L78 12" fill="none" stroke="#C026D3" strokeWidth="1.4" strokeDasharray="3.5 2" />
          {/* Miniature compass rose */}
          <g transform="translate(65, 34)">
            <circle r="8" fill="none" stroke={c1} strokeWidth="0.7" opacity="0.7" />
            <polygon points="0,-7 1.6,0 0,7 -1.6,0" fill={c1} opacity="0.65" />
            <polygon points="-7,0 0,-1.6 7,0 0,1.6" fill={c1} opacity="0.65" />
            <polygon points="0,-7 1.5,0 0,0" fill={c3} />
          </g>
          {/* Lighthouse beacon */}
          <circle cx="24" cy="18" r="2.2" fill="#F59E0B" stroke="#FFF" strokeWidth="0.6" />
        </>
      )}

      {def.id === 'aeronautical' && (
        <>
          <rect x="9" y="8" width="70" height="36" fill="none" stroke={c2} strokeWidth="0.95" strokeDasharray="3 2" />
          <line x1="13" y1="39" x2="75" y2="13" stroke={c1} strokeWidth="2.6" strokeOpacity="0.25" />
          <line x1="13" y1="39" x2="75" y2="13" stroke={c1} strokeWidth="1.4" />
          <line x1="18" y1="13" x2="71" y2="39" stroke={c0} strokeWidth="1.2" />
          {/* VOR Compass Rose */}
          <circle cx="44" cy="26" r="9.5" fill="none" stroke={c0} strokeWidth="0.95" strokeDasharray="2 1.8" />
          <circle cx="44" cy="26" r="6" fill="none" stroke={c0} strokeWidth="0.7" />
          <polygon points="44,21.5 47.6,28 40.4,28" fill="#F59E0B" stroke="#FFF" strokeWidth="0.5" />
        </>
      )}

      {def.id === 'bathymetric' && (
        <>
          <rect width="88" height="52" rx="6" fill={c3} />
          <path d="M0 11 Q28 19 52 9 T88 15 L88 0 L0 0 Z" fill={c0} opacity="0.7" />
          <path d="M0 21 Q30 30 58 19 T88 26 L88 15 Q52 9 28 19 Z" fill={c1} opacity="0.45" />
          {/* Mid-ocean ridge with fracture ticks */}
          <path d="M10 25 L78 22" fill="none" stroke={c0} strokeWidth="1.5" strokeDasharray="3 2" />
          <line x1="28" y1="21" x2="28" y2="28" stroke={c0} strokeWidth="0.8" opacity="0.7" />
          <line x1="52" y1="20" x2="52" y2="27" stroke={c0} strokeWidth="0.8" opacity="0.7" />
          {/* Deep ocean trench */}
          <path d="M12 38 Q44 45 78 34" fill="none" stroke="#020617" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M12 38 Q44 45 78 34" fill="none" stroke="#38BDF8" strokeWidth="0.9" strokeOpacity="0.65" />
        </>
      )}

      {def.id === 'planar' && (
        <>
          <rect x="8" y="8" width="14" height="10" rx="1" fill={c1} />
          <rect x="25" y="8" width="18" height="10" rx="1" fill={c2} />
          <rect x="46" y="8" width="12" height="16" rx="1" fill="#22C55E" fillOpacity="0.55" />
          <rect x="61" y="8" width="19" height="12" rx="1" fill={c1} />
          <rect x="8" y="22" width="18" height="20" rx="1" fill={c2} />
          <rect x="30" y="22" width="13" height="12" rx="1" fill={c3} />
          <rect x="30" y="37" width="28" height="7" rx="1" fill={c1} />
          <rect x="61" y="24" width="19" height="20" rx="1" fill={c2} />
          <circle cx="44" cy="26" r="17" fill="none" stroke={c0} strokeWidth="0.9" strokeDasharray="3 2" opacity="0.6" />
        </>
      )}

      {def.id === 'choropleth' && (
        <>
          <path d="M8 10 L36 10 L36 28 L8 28 Z" fill={c0} stroke="#FFFFFF" strokeWidth="0.9" />
          <path d="M36 10 L62 10 L62 28 L36 28 Z" fill={c2} stroke="#FFFFFF" strokeWidth="0.9" />
          <path d="M62 10 L80 10 L80 42 L62 42 Z" fill={c3} stroke="#FFFFFF" strokeWidth="0.9" />
          <path d="M8 28 L62 28 L62 42 L8 42 Z" fill={c1} stroke="#FFFFFF" strokeWidth="0.9" />
        </>
      )}

      {def.id === 'dot-density' && (
        <>
          <rect x="8" y="8" width="72" height="36" rx="4" fill={isLight ? '#E2E8F0' : '#131C2E'} />
          {[
            [20, 18], [24, 22], [22, 26], [28, 20], [26, 25], [31, 24], [18, 24],
            [52, 16], [56, 20], [58, 17], [60, 22], [55, 25], [63, 19], [66, 23],
            [40, 34], [45, 36], [68, 36],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="1.85" fill={idx % 2 === 0 ? c0 : c1} />
          ))}
        </>
      )}

      {def.id === 'proportional-symbol' && (
        <>
          <circle cx="24" cy="26" r="12" fill={c0} fillOpacity="0.35" stroke={c0} strokeWidth="1.4" />
          <circle cx="24" cy="26" r="2" fill="#FFFFFF" />
          <circle cx="54" cy="22" r="15" fill={c1} fillOpacity="0.35" stroke={c1} strokeWidth="1.4" />
          <circle cx="54" cy="22" r="2.2" fill="#FFFFFF" />
          <circle cx="70" cy="36" r="6" fill={c2} fillOpacity="0.45" stroke={c1} strokeWidth="1.2" />
          <circle cx="38" cy="38" r="4.5" fill={c2} fillOpacity="0.45" stroke={c0} strokeWidth="1" />
        </>
      )}

      {def.id === 'heat-map' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={c3} stopOpacity="0.95" />
              <stop offset="45%" stopColor={c2} stopOpacity="0.72" />
              <stop offset="80%" stopColor={c1} stopOpacity="0.35" />
              <stop offset="100%" stopColor={c0} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="30" cy="26" r="22" fill={`url(#${gradId})`} />
          <circle cx="62" cy="22" r="18" fill={`url(#${gradId})`} />
        </>
      )}

      {def.id === 'cartogram' && (
        <>
          <rect x="11" y="11" width="28" height="28" rx="4" fill="#000" opacity="0.16" />
          <rect x="10" y="10" width="28" height="28" rx="4" fill={c0} stroke="#FFFFFF" strokeWidth="1" />
          <rect x="40" y="8" width="22" height="18" rx="4" fill={c1} stroke="#FFFFFF" strokeWidth="1" />
          <rect x="64" y="10" width="14" height="14" rx="3" fill={c2} stroke="#FFFFFF" strokeWidth="1" />
          <rect x="40" y="28" width="38" height="16" rx="4" fill={c3} stroke="#FFFFFF" strokeWidth="1" />
        </>
      )}

      {def.id === 'flow-map' && (
        <>
          <path d="M14 36 Q42 8 74 18" fill="none" stroke={c1} strokeWidth="4.4" strokeOpacity="0.25" strokeLinecap="round" />
          <path d="M14 36 Q42 8 74 18" fill="none" stroke={c1} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M14 36 Q46 28 74 38" fill="none" stroke={c0} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M22 14 Q48 20 74 18" fill="none" stroke={c2} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="14" cy="36" r="3" fill="#FFFFFF" stroke={c1} strokeWidth="1.2" />
          <circle cx="74" cy="18" r="3" fill="#FFFFFF" stroke={c1} strokeWidth="1.2" />
        </>
      )}

      {def.id === 'isoline' && (
        <>
          <path d="M4 13 Q28 5 52 13 T84 11" fill="none" stroke={c3} strokeWidth="1.9" />
          <path d="M4 23 Q28 15 52 23 T84 21" fill="none" stroke={c2} strokeWidth="1.9" />
          <path d="M4 33 Q28 25 52 33 T84 31" fill="none" stroke={c1} strokeWidth="1.9" />
          <path d="M4 43 Q28 35 52 43 T84 41" fill="none" stroke={c0} strokeWidth="1.9" />
        </>
      )}

      {def.id === 'dasymetric' && (
        <>
          <rect x="8" y="8" width="72" height="36" rx="4" fill={c2} opacity="0.45" />
          {/* Uninhabited hatched region */}
          <line x1="40" y1="10" x2="54" y2="24" stroke="#94A3B8" strokeWidth="0.8" opacity="0.6" />
          <line x1="48" y1="10" x2="62" y2="24" stroke="#94A3B8" strokeWidth="0.8" opacity="0.6" />
          <line x1="56" y1="10" x2="70" y2="24" stroke="#94A3B8" strokeWidth="0.8" opacity="0.6" />
          {/* Settled corridors */}
          <path d="M10 14 Q28 12 36 22 Q24 28 10 24 Z" fill={c0} />
          <path d="M52 26 Q70 22 78 34 Q66 42 50 38 Z" fill={c1} />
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
          <path d="M6 6 L82 6 L82 15 Q44 17 6 14 Z" fill={c3} />
          <path d="M6 14 Q44 17 82 15 L82 25 Q44 27 6 24 Z" fill={c1} />
          <path d="M6 24 Q44 27 82 25 L82 36 Q44 38 6 35 Z" fill={c0} />
          <path d="M6 35 Q44 38 82 36 L82 46 L6 46 Z" fill={c2} />
        </>
      )}

      {def.id === 'weather-synoptic' && (
        <>
          {/* Concentric isobars */}
          <circle cx="25" cy="18" r="12" fill="none" stroke={c0} strokeWidth="0.65" opacity="0.45" />
          <circle cx="62" cy="34" r="12" fill="none" stroke={c1} strokeWidth="0.65" opacity="0.45" />
          {/* Cold front with blue triangles */}
          <path d="M10 40 Q28 24 46 20" fill="none" stroke={c0} strokeWidth="1.9" />
          <polygon points="22,30 27,27 26,33" fill={c0} />
          <polygon points="34,23 39,21 38,27" fill={c0} />
          {/* Warm front with red semicircles */}
          <path d="M46 20 Q62 20 78 30" fill="none" stroke={c1} strokeWidth="1.9" />
          <circle cx="57" cy="19.5" r="2.2" fill={c1} />
          <circle cx="68" cy="23.5" r="2.2" fill={c1} />
          {/* H / L pressure badges */}
          <circle cx="25" cy="18" r="6.5" fill={c0} stroke="#FFFFFF" strokeWidth="0.8" />
          <text x="25" y="21" textAnchor="middle" fontSize="8" fontWeight="800" fill="#FFFFFF">H</text>
          <circle cx="62" cy="34" r="6.5" fill={c1} stroke="#FFFFFF" strokeWidth="0.8" />
          <text x="62" y="37" textAnchor="middle" fontSize="8" fontWeight="800" fill="#FFFFFF">L</text>
        </>
      )}

      {def.id === 'geological' && (
        <>
          <path d="M8 10 L44 10 L36 42 L8 42 Z" fill={c0} opacity="0.8" />
          <path d="M44 10 L80 10 L80 28 L40 28 Z" fill={c1} opacity="0.8" />
          <path d="M40 28 L80 28 L80 42 L36 42 Z" fill={c2} opacity="0.8" />
          {/* Tectonic fault with subduction teeth */}
          <path d="M12 40 Q42 26 76 12" fill="none" stroke="#E11D48" strokeWidth="2.1" />
          <polygon points="30,31 35,28 31,26" fill="#E11D48" />
          <polygon points="52,21 57,19 53,16" fill="#E11D48" />
        </>
      )}

      {def.id === 'soil' && (
        <>
          <path d="M8 8 L80 8 L80 20 Q44 23 8 19 Z" fill={c0} />
          <path d="M8 19 Q44 23 80 20 L80 32 Q44 35 8 31 Z" fill={c1} />
          <path d="M8 31 Q44 35 80 32 L80 44 L8 44 Z" fill={c2} />
        </>
      )}

      {def.id === 'lulc' && (
        <>
          <path d="M8 8 L46 8 L40 30 L8 28 Z" fill={c0} />
          <path d="M46 8 L80 8 L80 30 L40 30 Z" fill={c1} />
          <path d="M8 28 L80 30 L80 44 L8 44 Z" fill={c2} />
          <circle cx="58" cy="20" r="3.8" fill={c3} stroke="#FFF" strokeWidth="0.6" />
          <circle cx="28" cy="20" r="2.8" fill={c3} stroke="#FFF" strokeWidth="0.6" />
        </>
      )}

      {def.id === 'hazard' && (
        <>
          <path d="M12 42 Q26 14 48 16 T78 38" fill="none" stroke={c0} strokeWidth="2.4" />
          <circle cx="26" cy="20" r="6" fill={c1} fillOpacity="0.4" stroke={c1} strokeWidth="1.2" />
          <circle cx="62" cy="26" r="7" fill={c0} fillOpacity="0.35" stroke={c0} strokeWidth="1.2" />
          {/* Cyclone spiral dot */}
          <circle cx="46" cy="36" r="4.5" fill="none" stroke={c3} strokeWidth="1.3" strokeDasharray="4 2" />
          <circle cx="46" cy="36" r="1.5" fill={c3} />
        </>
      )}

      {def.id === 'historical' && (
        <>
          {/* Subtle rhumb lines */}
          <line x1="0" y1="52" x2="88" y2="0" stroke={c0} strokeWidth="0.5" opacity="0.25" />
          <line x1="0" y1="0" x2="88" y2="52" stroke={c0} strokeWidth="0.5" opacity="0.25" />
          <ellipse cx="30" cy="24" rx="18" ry="11" fill={c1} opacity="0.65" />
          <ellipse cx="62" cy="26" rx="14" ry="10" fill={c2} opacity="0.65" />
          <path d="M14 32 Q44 13 74 22" fill="none" stroke="#991B1B" strokeWidth="1.7" strokeDasharray="3.5 2" />
          {/* Mini antique compass rose */}
          <g transform="translate(73, 39)">
            <circle r="6" fill="none" stroke={c0} strokeWidth="0.7" />
            <polygon points="0,-5 1.3,0 0,5 -1.3,0" fill={c0} />
            <polygon points="-5,0 0,-1.3 5,0 0,1.3" fill={c0} />
          </g>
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
              fillOpacity={i === 3 ? 0.58 : 0.32}
              stroke="#FFFFFF"
              strokeOpacity="0.28"
              strokeWidth="0.6"
            />
          ))}
        </>
      )}

      {def.id === 'transit-schematic' && (
        <>
          <polyline points="10,16 34,16 48,30 78,30" fill="none" stroke={c0} strokeWidth="2.8" strokeLinejoin="round" />
          <polyline points="14,40 34,20 56,20 74,10" fill="none" stroke={c1} strokeWidth="2.8" strokeLinejoin="round" />
          <polyline points="42,8 42,44" fill="none" stroke={c2} strokeWidth="2.4" />
          {/* Harry Beck capsule interchange hubs */}
          <rect x="30" y="14" width="8" height="8" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.3" />
          <circle cx="42" cy="20" r="3.1" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.3" />
          <circle cx="48" cy="30" r="3.1" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.3" />
          <circle cx="74" cy="10" r="3.1" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.3" />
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
        (m.technicalTerm?.toLowerCase().includes(q) ?? false) ||
        (m.searchTerms?.some((t) => t.toLowerCase().includes(q)) ?? false) ||
        m.keyFeatures.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [query, activeCategory]);

  const activeDef = MAP_TYPE_BY_ID[activeMapType];

  const subtleBorder = isLight ? 'border-slate-200/80' : 'border-white/10';
  const mutedText = isLight ? 'text-slate-500' : 'text-slate-400';

  const renderSubControls = () => (
    <AnimatePresence initial={false}>
      {activeDef.hasSubControls && (
        <motion.div
          key={`map-sub-controls-${activeDef.hasSubControls}`}
          variants={trayCollapseVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className={`overflow-hidden border-b ${subtleBorder} ${
            isLight ? 'bg-sky-50/70' : 'bg-sky-500/[0.07]'
          }`}
        >
          <div className="px-4 py-2.5">
        {activeDef.hasSubControls === 'bivariate' && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              Pick Two Statistics to Compare
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={`text-[10px] ${mutedText}`}>Left → Right</span>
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
                <span className={`text-[10px] ${mutedText}`}>Bottom → Top</span>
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
            <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">
              Show Lines For
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'temperature', label: 'Temperature (°C)' },
                  { id: 'pressure', label: 'Air Pressure (hPa)' },
                  { id: 'rainfall', label: 'Rainfall (mm)' },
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
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              Time Period
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ancient', label: 'Ancient (~200 CE)' },
                  { id: 'exploration', label: 'Age of Voyages (~1550)' },
                  { id: 'modern-1900', label: 'Industrial Era (~1900)' },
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
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (isMobile) {
    return (
      <MobileBottomSheet
        open={isOpen}
        title="World Map Styles"
        subtitle={`Active: ${activeDef.name} · 27 styles`}
        icon={<Compass className="h-5 w-5 text-sky-500" aria-hidden="true" />}
        testId="map-type-gallery"
        closeLabel="Close World Map Styles"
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
                placeholder="Search 27 map styles (e.g. weather, ocean floor, roads, history)…"
                aria-label="Search map styles"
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
                  aria-label="Clear map style search"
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

          {renderSubControls()}

          {/* Mobile Cards */}
          <div className="space-y-2 px-4 py-3">
            {filteredMaps.length === 0 ? (
              <div className={`py-8 text-center text-xs ${mutedText}`}>
                No map styles matched “{query}”.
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
                <Compass className="h-4 w-4 text-sky-500 dark:text-sky-400" />
                <h2 className="font-display text-sm font-semibold tracking-tight">
                  World Map Styles
                </h2>
                <span className={`font-mono text-[11px] ${mutedText}`}>· 27 styles</span>
              </div>
              <p className={`mt-0.5 truncate text-xs ${mutedText}`}>
                Active: <span className="font-medium text-sky-600 dark:text-sky-400">{activeDef.name}</span> — {activeDef.tagline}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close World Map Styles"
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
                placeholder="Search 27 map styles (e.g. weather, ocean floor, roads, history)…"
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

          {renderSubControls()}

          {/* Map Style Cards List */}
          <div className="flex-1 overflow-y-auto px-3 py-3 atlas-scroll">
            {filteredMaps.length === 0 ? (
              <div className={`py-10 text-center text-xs ${mutedText}`}>
                No map styles matched “{query}”.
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
              <Layers className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
              Works in both 2D flat map &amp; 3D globe views
            </span>
            <span className="font-mono text-[10px]">Press M to toggle</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
