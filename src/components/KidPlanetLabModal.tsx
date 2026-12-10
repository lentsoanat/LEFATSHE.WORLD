import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Compass,
  Globe2,
  HeartHandshake,
  Layers,
  Moon,
  Navigation,
  Sparkles,
  Sun,
  Thermometer,
  Waves,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  EARTH_CONTINENTS,
  EARTH_LAND_PERCENT,
  EARTH_LAYERS,
  EARTH_OCEAN_PERCENT,
  EARTH_OCEANS,
  EARTH_PROTECTOR_ACTIONS,
  evaluateClimateZoneByLatitude,
  evaluateDayNightHour,
  type EarthFeatureDestination,
  type EarthLayerSpec,
} from '../utils/kidPlanetLab';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';

export type PlanetLabTab = 'inside' | 'day-climate' | 'oceans' | 'protect';

interface KidPlanetLabModalProps {
  open: boolean;
  pledges: string[];
  onTogglePledge: (pledgeId: string) => void;
  onFlyToDestination: (dest: EarthFeatureDestination) => void;
  onClose: () => void;
}

/**
 * Interactive "Planet Lab: How Earth Works" studio for Kid Mode.
 * Teaches the core planetary concepts every young explorer needs:
 * Earth's 4 inner layers, Day & Night spin, Equator-to-Pole climate zones,
 * the 5 Great Oceans & 7 Continents (with live 3D globe Fly-There), and Earth stewardship.
 */
export function KidPlanetLabModal({
  open,
  pledges,
  onTogglePledge,
  onFlyToDestination,
  onClose,
}: KidPlanetLabModalProps) {
  const [activeTab, setActiveTab] = useState<PlanetLabTab>('inside');
  const [selectedLayerId, setSelectedLayerId] = useState<EarthLayerSpec['id']>('crust');
  const [simHour, setSimHour] = useState<number>(12);
  const [simLat, setSimLat] = useState<number>(10);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeLayer =
    EARTH_LAYERS.find((layer) => layer.id === selectedLayerId) ?? EARTH_LAYERS[0];
  const dayNightLesson = evaluateDayNightHour(simHour);
  const climateLesson = evaluateClimateZoneByLatitude(simLat);
  const pledgeSet = new Set(pledges);

  // Explorer pin position on the 24h Day/Night orbital circle (Sun shines from the left)
  // At 12:00 PM (angle 0), pin faces left toward the Sun (-1, 0).
  const pinRad = (dayNightLesson.sunAngleDeg * Math.PI) / 180;
  const pinX = 160 - Math.cos(pinRad) * 58;
  const pinY = 82 - Math.sin(pinRad) * 58;

  // Climate marker vertical position along Earth's curve (0° equator = y 82, ±90° pole = y 26..138)
  const latY = 82 - (simLat / 90) * 52;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="true"
          aria-label="Planet Lab: How Earth Works"
          data-testid="kid-planet-lab-modal"
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5"
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/15 bg-[#FFFDF8] dark:bg-[#0D1628] shadow-2xl"
          >
            {/* Sunlit storybook accent line */}
            <div
              className="h-1 w-full shrink-0 bg-gradient-to-r from-sky-500 via-emerald-500 to-amber-400"
              aria-hidden="true"
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#111D35]/95 px-5 py-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
                  <Globe2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-tight">
                    Planet Lab: How Earth Works
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
                    Tap, slide, and explore inside our planet, day and night, climates, oceans, and continents.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Planet Lab"
                data-testid="kid-planet-lab-close"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 4 Progressive Topic Tabs */}
            <div className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-[#0B1222]/80 px-5 py-2.5">
              <div
                role="tablist"
                aria-label="Planet Lab topics"
                className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
              >
                {(
                  [
                    { id: 'inside', label: 'Inside Earth', Icon: Layers },
                    { id: 'day-climate', label: 'Day & Climate', Icon: Sun },
                    { id: 'oceans', label: 'Oceans & Land', Icon: Waves },
                    { id: 'protect', label: 'Protect Earth', Icon: HeartHandshake },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`planet-lab-tab-${id}`}
                      onClick={() => setActiveTab(id)}
                      className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 hover:border-sky-400'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Lab Workspace */}
            <div className="flex-1 overflow-y-auto p-5 atlas-scroll">
              {activeTab === 'inside' && (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-start">
                  {/* Left: Interactive Earth Cross-Section SVG */}
                  <div className="md:col-span-5 flex flex-col items-center rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#0B1325] p-5">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Tap any ring to peek inside Planet Earth
                    </p>
                    <svg
                      viewBox="0 0 260 260"
                      className="mt-3 h-56 w-56 select-none"
                      role="img"
                      aria-label="Interactive cross-section diagram of Earth's four layers"
                    >
                      {/* Subtle atmospheric glow */}
                      <circle cx="130" cy="130" r="122" fill="#38BDF8" opacity="0.14" />
                      {/* 1. Crust */}
                      <circle
                        cx="130"
                        cy="130"
                        r="112"
                        fill="#0EA5E9"
                        stroke={selectedLayerId === 'crust' ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={selectedLayerId === 'crust' ? 4 : 2}
                        className="cursor-pointer transition-opacity hover:opacity-95"
                        onClick={() => setSelectedLayerId('crust')}
                      />
                      {/* Landmass detail on crust rim */}
                      <path
                        d="M52 68 C74 44, 114 32, 148 36 C126 48, 108 56, 86 72 Z"
                        fill="#10B981"
                        pointerEvents="none"
                      />
                      {/* 2. Mantle */}
                      <circle
                        cx="130"
                        cy="130"
                        r="94"
                        fill="#EA580C"
                        stroke={selectedLayerId === 'mantle' ? '#FFFFFF' : '#FDBA74'}
                        strokeWidth={selectedLayerId === 'mantle' ? 4 : 1.5}
                        className="cursor-pointer transition-opacity hover:opacity-95"
                        onClick={() => setSelectedLayerId('mantle')}
                      />
                      {/* 3. Outer Core */}
                      <circle
                        cx="130"
                        cy="130"
                        r="56"
                        fill="#F59E0B"
                        stroke={selectedLayerId === 'outer-core' ? '#FFFFFF' : '#FEF08A'}
                        strokeWidth={selectedLayerId === 'outer-core' ? 4 : 1.5}
                        className="cursor-pointer transition-opacity hover:opacity-95"
                        onClick={() => setSelectedLayerId('outer-core')}
                      />
                      {/* 4. Inner Core */}
                      <circle
                        cx="130"
                        cy="130"
                        r="26"
                        fill="#FDE047"
                        stroke={selectedLayerId === 'inner-core' ? '#0F172A' : '#FFFFFF'}
                        strokeWidth={selectedLayerId === 'inner-core' ? 3.5 : 1.5}
                        className="cursor-pointer transition-opacity hover:opacity-95"
                        onClick={() => setSelectedLayerId('inner-core')}
                      />
                    </svg>

                    {/* Layer Quick Selector Buttons */}
                    <div className="mt-4 grid w-full grid-cols-2 gap-2">
                      {EARTH_LAYERS.map((layer) => {
                        const selected = layer.id === selectedLayerId;
                        return (
                          <button
                            key={layer.id}
                            type="button"
                            data-testid={`earth-layer-btn-${layer.id}`}
                            onClick={() => setSelectedLayerId(layer.id)}
                            className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                              selected
                                ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-slate-950 dark:text-white shadow-sm'
                                : 'border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-sky-400'
                            }`}
                          >
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                              style={{ backgroundColor: layer.fillHex }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{layer.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Selected Layer Field Guide */}
                  <div
                    data-testid="earth-layer-detail"
                    className="md:col-span-7 space-y-4 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: activeLayer.fillHex }}
                          aria-hidden="true"
                        />
                        <span>Earth Layer Explorer</span>
                      </div>
                      <h3 className="mt-1 font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                        {activeLayer.name}
                      </h3>
                      <p className="mt-0.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                        {activeLayer.tagline}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-y border-slate-200/80 dark:border-white/10 py-3.5">
                      <div>
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          How thick is it?
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                          {activeLayer.thicknessLabel}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          How hot is it?
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                          {activeLayer.tempLabel}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-amber-50/85 dark:bg-amber-500/12 border border-amber-200/80 dark:border-amber-400/25 p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Imagine It Like This</span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-amber-50">
                        {activeLayer.analogy}
                      </p>
                    </div>

                    <p className="text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                      {activeLayer.fact}
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'day-climate' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Interactive Simulation 1: Why Earth Has Day & Night */}
                  <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                          Why Do We Have Day &amp; Night?
                        </h3>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Earth completes one full spin every 24 hours.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        {dayNightLesson.isDaytime ? (
                          <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
                        ) : (
                          <Moon className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                        )}
                        {dayNightLesson.formattedHour}
                      </span>
                    </div>

                    {/* Sun-to-Earth Live Spin SVG */}
                    <div className="rounded-xl bg-[#0B162C] p-3">
                      <svg
                        viewBox="0 0 280 164"
                        className="h-36 w-full"
                        role="img"
                        aria-label="Diagram showing sunlight shining on half of spinning Earth"
                      >
                        {/* Stars on night side */}
                        <circle cx="240" cy="28" r="1.4" fill="#E2E8F0" opacity="0.85" />
                        <circle cx="258" cy="64" r="1.1" fill="#BAE6FD" opacity="0.7" />
                        <circle cx="246" cy="128" r="1.5" fill="#FDE68A" opacity="0.8" />
                        <circle cx="222" cy="144" r="1.2" fill="#E2E8F0" opacity="0.75" />
                        {/* Sun on left */}
                        <circle cx="26" cy="82" r="24" fill="#FBBF24" />
                        <circle cx="26" cy="82" r="32" fill="#F59E0B" opacity="0.22" />
                        {/* Sunlight rays */}
                        <line x1="56" y1="54" x2="94" y2="54" stroke="#FDE047" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.65" />
                        <line x1="60" y1="82" x2="94" y2="82" stroke="#FDE047" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.8" />
                        <line x1="56" y1="110" x2="94" y2="110" stroke="#FDE047" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.65" />
                        {/* Earth Sphere: Day half (left) & Night shadow half (right) */}
                        <circle cx="160" cy="82" r="52" fill="#0EA5E9" />
                        <path d="M160 30 A52 52 0 0 1 160 134 Z" fill="#0F172A" opacity="0.78" />
                        <text x="128" y="86" fill="#FFFFFF" fontSize="10" fontWeight="700" textAnchor="middle">
                          DAY
                        </text>
                        <text x="190" y="86" fill="#CBD5E1" fontSize="10" fontWeight="700" textAnchor="middle">
                          NIGHT
                        </text>
                        {/* Explorer location pin orbiting Earth */}
                        <circle cx={pinX} cy={pinY} r="7" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.2" />
                      </svg>
                    </div>

                    {/* Interactive 24-Hour Spin Slider */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                        <label htmlFor="kid-spin-hour-slider">Spin Earth (Hour of Day)</label>
                        <span className="font-mono text-sky-700 dark:text-sky-300 tabular-nums">
                          {dayNightLesson.phase} · {dayNightLesson.formattedHour}
                        </span>
                      </div>
                      <input
                        id="kid-spin-hour-slider"
                        data-testid="planet-lab-hour-slider"
                        type="range"
                        min={0}
                        max={23}
                        step={1}
                        value={simHour}
                        onChange={(e) => setSimHour(Number(e.target.value))}
                        className="mt-2 h-2.5 w-full cursor-pointer accent-sky-600"
                      />
                      <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span>12 AM</span>
                        <span>6 AM</span>
                        <span>12 PM</span>
                        <span>6 PM</span>
                        <span>11 PM</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3.5">
                      <div className="text-sm font-extrabold text-slate-950 dark:text-white">
                        {dayNightLesson.headline}
                      </div>
                      <p className="mt-1 text-xs sm:text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                        {dayNightLesson.explanation}
                      </p>
                    </div>
                  </section>

                  {/* Interactive Simulation 2: Equator, Poles & Climate Zones */}
                  <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                          Equator, Poles &amp; Climate Zones
                        </h3>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Slide from the South Pole to the North Pole.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        <Thermometer className="h-4 w-4 text-amber-500" aria-hidden="true" />
                        {simLat === 0 ? '0°' : `${Math.abs(simLat)}°${simLat > 0 ? 'N' : 'S'}`}
                      </span>
                    </div>

                    {/* Climate Band Earth SVG */}
                    <div className="rounded-xl bg-[#0B162C] p-3">
                      <svg
                        viewBox="0 0 280 164"
                        className="h-36 w-full"
                        role="img"
                        aria-label="Diagram of Earth's Polar, Temperate, and Tropical climate belts"
                      >
                        <defs>
                          <clipPath id="climateEarthClip">
                            <circle cx="140" cy="82" r="58" />
                          </clipPath>
                        </defs>
                        <g clipPath="url(#climateEarthClip)">
                          {/* Polar North */}
                          <rect x="82" y="24" width="116" height="22" fill="#BAE6FD" />
                          {/* Temperate North */}
                          <rect x="82" y="46" width="116" height="22" fill="#34D399" />
                          {/* Tropical Equator Belt */}
                          <rect x="82" y="68" width="116" height="28" fill="#F59E0B" />
                          {/* Temperate South */}
                          <rect x="82" y="96" width="116" height="22" fill="#34D399" />
                          {/* Polar South */}
                          <rect x="82" y="118" width="116" height="22" fill="#BAE6FD" />
                        </g>
                        {/* Equator dashed line */}
                        <line x1="72" y1="82" x2="208" y2="82" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="4 3" />
                        <text x="214" y="85" fill="#FDE68A" fontSize="10" fontWeight="700">
                          Equator
                        </text>
                        <text x="140" y="18" fill="#BAE6FD" fontSize="10" fontWeight="700" textAnchor="middle">
                          North Pole
                        </text>
                        <text x="140" y="156" fill="#BAE6FD" fontSize="10" fontWeight="700" textAnchor="middle">
                          South Pole
                        </text>
                        {/* Interactive latitude marker */}
                        <line x1="78" y1={latY} x2="202" y2={latY} stroke="#FFFFFF" strokeWidth="2.4" />
                        <circle cx="140" cy={latY} r="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
                      </svg>
                    </div>

                    {/* Interactive Latitude Slider */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                        <label htmlFor="kid-latitude-slider">Move Along Earth (Latitude)</label>
                        <span className="font-mono text-emerald-700 dark:text-emerald-300">
                          {climateLesson.shortLabel} Zone
                        </span>
                      </div>
                      <input
                        id="kid-latitude-slider"
                        data-testid="planet-lab-lat-slider"
                        type="range"
                        min={-90}
                        max={90}
                        step={5}
                        value={simLat}
                        onChange={(e) => setSimLat(Number(e.target.value))}
                        className="mt-2 h-2.5 w-full cursor-pointer accent-emerald-600"
                      />
                      <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span>90°S Pole</span>
                        <span>0° Equator</span>
                        <span>90°N Pole</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] p-3.5 space-y-1.5">
                      <div className="text-sm font-extrabold text-slate-950 dark:text-white">
                        {climateLesson.label} · {climateLesson.hemisphere}
                      </div>
                      <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                        {climateLesson.sunlightNote}
                      </p>
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Wildlife here: {climateLesson.wildlifeNote}
                      </p>
                    </div>
                  </section>
                </div>
              )}

              {activeTab === 'oceans' && (
                <div className="space-y-5">
                  {/* 71% Water vs 29% Land Visual Proportion Bar */}
                  <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-extrabold text-slate-950 dark:text-white">
                        Why Is Earth Called the Blue Marble?
                      </h3>
                      <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                        {EARTH_OCEAN_PERCENT}% Water · {EARTH_LAND_PERCENT}% Land
                      </span>
                    </div>
                    <div className="mt-2.5 flex h-4 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div
                        className="flex items-center justify-center bg-sky-500 text-[10px] font-bold text-white"
                        style={{ width: `${EARTH_OCEAN_PERCENT}%` }}
                      >
                        5 Great Oceans ({EARTH_OCEAN_PERCENT}%)
                      </div>
                      <div
                        className="flex items-center justify-center bg-emerald-500 text-[10px] font-bold text-white"
                        style={{ width: `${EARTH_LAND_PERCENT}%` }}
                      >
                        7 Continents ({EARTH_LAND_PERCENT}%)
                      </div>
                    </div>
                  </section>

                  {/* 5 Great Oceans */}
                  <section>
                    <h3 className="font-display text-base font-extrabold text-slate-950 dark:text-white">
                      The 5 Great Oceans
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {EARTH_OCEANS.map((ocean) => (
                        <div
                          key={ocean.id}
                          className="flex flex-col justify-between rounded-2xl border border-sky-200/90 dark:border-sky-400/20 bg-white dark:bg-white/[0.04] p-4"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-sm font-extrabold text-slate-950 dark:text-white">
                                {ocean.name}
                              </span>
                              <Waves className="h-4 w-4 text-sky-500 shrink-0" aria-hidden="true" />
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                              {ocean.sizeNote}
                            </p>
                            <p className="mt-2 text-xs font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                              {ocean.fact}
                            </p>
                          </div>
                          <button
                            type="button"
                            data-testid={`fly-dest-${ocean.id}`}
                            onClick={() => {
                              onFlyToDestination(ocean);
                              onClose();
                            }}
                            className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-700 active:scale-[0.98] transition-all"
                          >
                            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Fly to {ocean.name}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 7 Continents (Including Antarctica!) */}
                  <section>
                    <h3 className="font-display text-base font-extrabold text-slate-950 dark:text-white">
                      The 7 Continents
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {EARTH_CONTINENTS.map((cont) => (
                        <div
                          key={cont.id}
                          className="flex flex-col justify-between rounded-2xl border border-emerald-200/90 dark:border-emerald-400/20 bg-white dark:bg-white/[0.04] p-4"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-sm font-extrabold text-slate-950 dark:text-white">
                                {cont.name}
                              </span>
                              <Compass className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                              {cont.sizeNote}
                            </p>
                            <p className="mt-2 text-xs font-medium leading-relaxed text-slate-700 dark:text-slate-300">
                              {cont.fact}
                            </p>
                          </div>
                          <button
                            type="button"
                            data-testid={`fly-dest-${cont.id}`}
                            onClick={() => {
                              onFlyToDestination(cont);
                              onClose();
                            }}
                            className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 active:scale-[0.98] transition-all"
                          >
                            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Fly to {cont.name}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {activeTab === 'protect' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/90 dark:border-emerald-400/25 bg-emerald-50/75 dark:bg-emerald-500/12 p-4">
                    <div>
                      <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                        Become an Earth Protector
                      </h3>
                      <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-emerald-100">
                        Planet Earth is the only home we have! Tap the promises you want to keep every day.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {pledges.length}/{EARTH_PROTECTOR_ACTIONS.length} Pledged
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {EARTH_PROTECTOR_ACTIONS.map((action) => {
                      const pledged = pledgeSet.has(action.id);
                      return (
                        <button
                          key={action.id}
                          type="button"
                          aria-pressed={pledged}
                          data-testid={`earth-pledge-${action.id}`}
                          onClick={() => onTogglePledge(action.id)}
                          className={`flex min-h-[112px] flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                            pledged
                              ? 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-500/18 text-slate-950 dark:text-white shadow-sm'
                              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-slate-100 hover:border-emerald-400'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="font-display text-sm font-extrabold">
                                {action.title}
                              </div>
                              <p className="mt-1 text-xs font-medium leading-relaxed text-slate-600 dark:text-slate-300">
                                {action.description}
                              </p>
                            </div>
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                pledged
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                              }`}
                            >
                              {pledged && <Check className="h-4 w-4" aria-hidden="true" />}
                            </span>
                          </div>
                          <div className="mt-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            {pledged ? `Pledged! ${action.impactNote}` : action.impactNote}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
