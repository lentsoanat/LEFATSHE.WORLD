import { useState } from 'react';
import {
  Award,
  Brain,
  Flag,
  Shuffle,
  Sparkles,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CountryMetadata } from '../types/atlas';
import { getKidExplorerRank } from '../utils/kidMode';
import { popoverZoomVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';

interface KidExplorerBarProps {
  stamps: string[];
  countriesByIso3: Record<string, CountryMetadata>;
  drawerOpen?: boolean;
  onSpinGlobe: () => void;
  onOpenSprint: () => void;
  onOpenTrivia: () => void;
  onSelectStampedCountry: (country: CountryMetadata) => void;
  onClearStamps: () => void;
}

/**
 * Colourful, joyful bottom adventure bar shown when Kid Mode is active.
 * Replaces dense adult telemetry chrome with big friendly buttons:
 * Explorer Passport Stamps, Spin the Globe, Flag & Capital Sprint, and World Trivia.
 */
export function KidExplorerBar({
  stamps,
  countriesByIso3,
  drawerOpen = false,
  onSpinGlobe,
  onOpenSprint,
  onOpenTrivia,
  onSelectStampedCountry,
  onClearStamps,
}: KidExplorerBarProps) {
  const [passportOpen, setPassportOpen] = useState(false);

  const rank = getKidExplorerRank(stamps.length);
  const progressPct = Math.min(100, Math.round((stamps.length / rank.nextMilestone) * 100));

  const stampedCountries = stamps
    .map((iso3) => countriesByIso3[iso3])
    .filter((c): c is CountryMetadata => Boolean(c));

  return (
    <div
      data-testid="kid-explorer-bar"
      className={`pointer-events-none fixed bottom-3 left-0 z-30 px-3 sm:px-5 transition-[right] duration-300 ${
        drawerOpen ? 'right-0 md:right-[470px]' : 'right-0'
      }`}
    >
      <div className="pointer-events-none mx-auto flex max-w-4xl flex-col items-center gap-2.5">
        {/* Expandable Explorer Passport Stamp Book */}
        <AnimatePresence>
          {passportOpen && (
            <motion.div
              variants={popoverZoomVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              data-testid="kid-passport-popover"
              className="pointer-events-auto w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-white/95 dark:bg-indigo-950/95 shadow-2xl"
            >
              <div className="kid-rainbow-ring h-1.5 w-full" aria-hidden="true" />
              <div className="flex items-center justify-between gap-3 border-b border-amber-400/25 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shrink-0">
                    <Stamp className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-extrabold text-indigo-950 dark:text-white truncate">
                      My World Explorer Passport
                    </h3>
                    <p className="text-xs font-medium text-indigo-700/80 dark:text-amber-200">
                      Level {rank.level} · {rank.title} ({stamps.length}/{rank.nextMilestone} to next rank)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {stamps.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearStamps}
                      aria-label="Clear passport stamps"
                      title="Reset passport stamps"
                      className="flex h-8 items-center gap-1 rounded-xl border border-rose-300/70 bg-rose-50 dark:bg-rose-500/15 px-2.5 text-xs font-bold text-rose-700 dark:text-rose-200 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Reset</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPassportOpen(false)}
                    aria-label="Close explorer passport"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-200 dark:border-white/15 bg-indigo-50 dark:bg-white/10 text-indigo-700 dark:text-white hover:bg-indigo-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto p-4 atlas-scroll">
                {stampedCountries.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-sky-300/70 bg-sky-50/70 dark:bg-sky-500/10 px-4 py-6 text-center">
                    <p className="font-display text-sm font-bold text-sky-900 dark:text-sky-100">
                      No passport stamps yet!
                    </p>
                    <p className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-200">
                      Tap any country on the globe or hit &ldquo;Spin the Globe!&rdquo; to collect your first flag stamp.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {stampedCountries.map((country) => (
                      <button
                        key={country.cca3}
                        type="button"
                        onClick={() => {
                          onSelectStampedCountry(country);
                          setPassportOpen(false);
                        }}
                        className="group flex items-center gap-2 rounded-2xl border-2 border-sky-200/80 dark:border-sky-400/25 bg-gradient-to-br from-white to-sky-50 dark:from-indigo-900/60 dark:to-sky-950/60 px-2.5 py-2 text-left transition-transform hover:-translate-y-0.5 hover:border-amber-400"
                      >
                        <CountryFlag
                          svgUrl={country.flagSvg}
                          pngUrl={country.flagPng}
                          alt={country.flagAlt}
                          iso2={country.cca2}
                          size="xs"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-indigo-950 dark:text-white">
                            {country.name}
                          </div>
                          <div className="truncate text-[10px] font-medium text-sky-700 dark:text-sky-300">
                            {country.capital || country.region}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Colourful Adventure Command Bar */}
        <div className="pointer-events-auto relative w-full overflow-hidden rounded-3xl border-2 border-sky-400/60 bg-white/95 dark:bg-indigo-950/92 shadow-2xl">
          <div className="kid-rainbow-ring h-1.5 w-full" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-4">
            {/* Passport Progress Pill */}
            <button
              type="button"
              data-testid="kid-passport-btn"
              aria-expanded={passportOpen}
              onClick={() => setPassportOpen((v) => !v)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl border-2 border-amber-300/80 dark:border-amber-400/35 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-500/15 dark:to-orange-500/15 px-3 py-2 text-left transition-transform active:scale-[0.98] hover:border-amber-400"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm">
                <Award className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-display text-xs font-extrabold text-amber-950 dark:text-amber-100 sm:text-sm">
                    {rank.title}
                  </span>
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-amber-900 dark:text-amber-200 tabular-nums shrink-0">
                    {stamps.length} {stamps.length === 1 ? 'Stamp' : 'Stamps'}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/80 dark:bg-amber-950/70">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 transition-all duration-500"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
              </div>
            </button>

            {/* Big Playful Action Buttons */}
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
              <button
                type="button"
                data-testid="kid-spin-globe-btn"
                onClick={onSpinGlobe}
                className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 text-xs sm:text-sm font-extrabold text-white shadow-md shadow-emerald-500/25 transition-transform hover:brightness-105 active:scale-95 whitespace-nowrap"
              >
                <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Spin Globe!</span>
              </button>

              <button
                type="button"
                data-testid="kid-play-sprint-btn"
                onClick={onOpenSprint}
                className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 px-3.5 text-xs sm:text-sm font-extrabold text-white shadow-md shadow-rose-500/25 transition-transform hover:brightness-105 active:scale-95 whitespace-nowrap"
              >
                <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Flag Sprint</span>
              </button>

              <button
                type="button"
                data-testid="kid-play-trivia-btn"
                onClick={onOpenTrivia}
                className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3.5 text-xs sm:text-sm font-extrabold text-white shadow-md shadow-violet-500/25 transition-transform hover:brightness-105 active:scale-95 whitespace-nowrap"
              >
                <Brain className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Trivia</span>
              </button>
            </div>
          </div>
          <div className="hidden items-center justify-center gap-1.5 border-t border-sky-200/60 dark:border-white/10 bg-sky-50/70 dark:bg-white/[0.04] px-3 py-1 text-[11px] font-semibold text-sky-800 dark:text-sky-200 sm:flex">
            <Sparkles className="h-3 w-3 text-amber-500 shrink-0" aria-hidden="true" />
            <span>Kid Explorer Mode — Tap any country on the globe to collect its flag stamp &amp; fun facts!</span>
          </div>
        </div>
      </div>
    </div>
  );
}
