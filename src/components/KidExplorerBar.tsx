import { useMemo, useState } from 'react';
import {
  Award,
  Brain,
  CheckCircle2,
  Compass,
  Flag,
  FlaskConical,
  Gamepad2,
  Globe2,
  GraduationCap,
  Grid2x2,
  Scale,
  Search,
  Shuffle,
  Stamp,
  Star,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CountryMetadata } from '../types/atlas';
import {
  computeKidContinentProgress,
  evaluateKidExplorerMissions,
  evaluateKidSubjectBadges,
  getKidExplorerRank,
} from '../utils/kidMode';
import type { PlanetLabTab } from '../utils/kidPlanetLab';
import type { AtlasGameTab } from './AtlasGamesModal';
import { popoverZoomVariants } from '../utils/motionPresets';
import { CountryFlag } from './CountryFlag';

type FieldBookTab = 'quests' | 'subjects' | 'stamps';

interface KidExplorerBarProps {
  stamps: string[];
  quizStars?: string[];
  pledgeCount?: number;
  countriesByIso3: Record<string, CountryMetadata>;
  drawerOpen?: boolean;
  onSpinGlobe: () => void;
  onOpenPlanetLab?: (tab?: PlanetLabTab) => void;
  onExploreContinent?: (region: string) => void;
  onOpenSprint: () => void;
  onOpenTrivia: () => void;
  onOpenGame?: (game: AtlasGameTab) => void;
  onSelectStampedCountry: (country: CountryMetadata) => void;
  onClearStamps: () => void;
}

const PLANET_LAB_QUICK_JUMPS: Array<{ tab: PlanetLabTab; label: string }> = [
  { tab: 'inside', label: 'Inside Earth' },
  { tab: 'day-climate', label: 'Seasons & Climate' },
  { tab: 'tectonics', label: 'Tectonics' },
  { tab: 'atmosphere', label: 'Sky & Water' },
  { tab: 'distance-time', label: 'Distance & Time' },
];

/**
 * Clean, joyful floating Explorer Bar for Kid & Learning Mode.
 * Features an expandable World Explorer Field Book (Quests, Subject Badges, Passport Stamps,
 * Planet Lab topic jumps, and 5-game Arcade launcher), Surprise Me! globe spin, and direct game access.
 */
export function KidExplorerBar({
  stamps,
  quizStars = [],
  pledgeCount = 0,
  countriesByIso3,
  drawerOpen = false,
  onSpinGlobe,
  onOpenPlanetLab,
  onExploreContinent,
  onOpenSprint,
  onOpenTrivia,
  onOpenGame,
  onSelectStampedCountry,
  onClearStamps,
}: KidExplorerBarProps) {
  const [bookOpen, setBookOpen] = useState(false);
  const [bookTab, setBookTab] = useState<FieldBookTab>('quests');
  const [hintDismissed, setHintDismissed] = useState(false);

  const rank = getKidExplorerRank(stamps.length);
  const progressPct = Math.min(100, Math.round((stamps.length / rank.nextMilestone) * 100));

  const missions = useMemo(
    () => evaluateKidExplorerMissions(stamps, countriesByIso3, quizStars),
    [stamps, countriesByIso3, quizStars]
  );
  const completedMissions = missions.filter((m) => m.completed).length;

  const subjectBadges = useMemo(
    () => evaluateKidSubjectBadges(stamps, countriesByIso3, quizStars, pledgeCount),
    [stamps, countriesByIso3, quizStars, pledgeCount]
  );
  const completedBadges = subjectBadges.filter((b) => b.completed).length;

  const continentProgress = useMemo(
    () => computeKidContinentProgress(stamps, countriesByIso3),
    [stamps, countriesByIso3]
  );

  const stampedCountries = useMemo(
    () =>
      stamps
        .map((iso3) => countriesByIso3[iso3])
        .filter((c): c is CountryMetadata => Boolean(c)),
    [stamps, countriesByIso3]
  );

  const openBookTo = (tab: FieldBookTab) => {
    if (bookOpen && bookTab === tab) {
      setBookOpen(false);
    } else {
      setBookTab(tab);
      setBookOpen(true);
    }
  };

  return (
    <div
      data-testid="kid-explorer-bar"
      className={`pointer-events-none fixed bottom-3 left-0 z-30 px-3 sm:px-5 transition-[right] duration-300 ${
        drawerOpen ? 'right-0 md:right-[496px]' : 'right-0'
      }`}
    >
      <div className="pointer-events-none mx-auto flex max-w-4xl flex-col items-center gap-2.5">
        {/* Expandable Explorer Field Book (Quests + Subject Mastery + Passport Stamps) */}
        <AnimatePresence>
          {bookOpen && (
            <motion.div
              variants={popoverZoomVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              data-testid="kid-passport-popover"
              className="pointer-events-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/15 bg-[#FFFDF8] dark:bg-[#0D1628] shadow-2xl"
            >
              <div
                className="h-1 w-full bg-gradient-to-r from-amber-400 via-sky-500 to-emerald-500"
                aria-hidden="true"
              />

              {/* Field Book Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#111D35]/95 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm shrink-0">
                    <Stamp className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-extrabold text-slate-950 dark:text-white truncate">
                      World Explorer Field Book
                    </h3>
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      Level {rank.level} · {rank.title} · {stamps.length}/{rank.nextMilestone} stamps to next rank
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    role="tablist"
                    aria-label="Explorer book tabs"
                    className="flex rounded-xl bg-slate-100 dark:bg-white/[0.07] p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={bookTab === 'quests'}
                      data-testid="kid-book-tab-quests"
                      onClick={() => setBookTab('quests')}
                      className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        bookTab === 'quests'
                          ? 'bg-white dark:bg-sky-500/25 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Quests ({completedMissions}/{missions.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={bookTab === 'subjects'}
                      data-testid="kid-book-tab-subjects"
                      onClick={() => setBookTab('subjects')}
                      className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        bookTab === 'subjects'
                          ? 'bg-white dark:bg-sky-500/25 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Subjects ({completedBadges}/{subjectBadges.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={bookTab === 'stamps'}
                      data-testid="kid-book-tab-stamps"
                      onClick={() => setBookTab('stamps')}
                      className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        bookTab === 'stamps'
                          ? 'bg-white dark:bg-sky-500/25 text-slate-950 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Stamps ({stamps.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setBookOpen(false)}
                    aria-label="Close explorer field book"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Field Book Content */}
              <div className="max-h-80 overflow-y-auto p-4 atlas-scroll space-y-4">
                {bookTab === 'quests' && (
                  <>
                    {/* 5-Continent Discovery Tracker */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Globe2 className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                          <span>Continents Explored</span>
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Tap a continent to fly there
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {continentProgress.map((item) => {
                          const hasVisited = item.visited > 0;
                          return (
                            <button
                              key={item.region}
                              type="button"
                              onClick={() => {
                                onExploreContinent?.(item.region);
                                setBookOpen(false);
                              }}
                              className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-all hover:-translate-y-0.5 ${
                                hasVisited
                                  ? 'border-emerald-300/90 dark:border-emerald-400/35 bg-emerald-50/70 dark:bg-emerald-500/12'
                                  : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] hover:border-sky-400'
                              }`}
                            >
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                {item.region}
                              </span>
                              <span className="mt-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                                {item.visited}/{item.total || '—'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Interactive Explorer Quests */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Target className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                          <span>Explorer Quests</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                          {quizStars.length} Quiz {quizStars.length === 1 ? 'Star' : 'Stars'}
                        </span>
                      </div>
                      <div className="mt-2 space-y-2">
                        {missions.map((mission) => {
                          const pct = Math.min(100, Math.round((mission.current / mission.target) * 100));
                          return (
                            <div
                              key={mission.id}
                              data-testid={`kid-mission-${mission.id}`}
                              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                                mission.completed
                                  ? 'border-emerald-300/80 dark:border-emerald-400/35 bg-emerald-50/65 dark:bg-emerald-500/12'
                                  : 'border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  {mission.completed ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                                  ) : (
                                    <Compass className="h-4 w-4 text-sky-500 shrink-0" aria-hidden="true" />
                                  )}
                                  <span className="text-xs font-extrabold text-slate-950 dark:text-white truncate">
                                    {mission.title}
                                  </span>
                                  {mission.completed && (
                                    <span className="text-[10.5px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                                      Done
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                                  {mission.description}
                                </p>
                              </div>

                              <div className="w-20 shrink-0 text-right">
                                <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                                  {mission.current}/{mission.target}
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/12">
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${
                                      mission.completed ? 'bg-emerald-500' : 'bg-sky-500'
                                    }`}
                                    style={{ width: `${Math.max(mission.current > 0 ? 15 : 0, pct)}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {bookTab === 'subjects' && (
                  <>
                    {/* Cross-Subject Mastery Badges */}
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-sky-300">
                        <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Multi-Subject Mastery Badges</span>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {subjectBadges.map((badge) => (
                          <div
                            key={badge.id}
                            className={`rounded-xl border p-3 ${
                              badge.completed
                                ? 'border-emerald-300/90 dark:border-emerald-400/35 bg-emerald-50/70 dark:bg-emerald-500/12'
                                : 'border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                                {badge.subject}
                              </span>
                              <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                                {badge.current}/{badge.target}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs font-extrabold text-slate-950 dark:text-white">
                              {badge.title}
                            </div>
                            <p className="mt-0.5 text-[11.5px] font-medium text-slate-600 dark:text-slate-300">
                              {badge.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Direct Planet Lab Simulation Launchers */}
                    {onOpenPlanetLab && (
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                          <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Jump Into Planet Lab Simulations</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {PLANET_LAB_QUICK_JUMPS.map((item) => (
                            <button
                              key={item.tab}
                              type="button"
                              onClick={() => {
                                setBookOpen(false);
                                onOpenPlanetLab(item.tab);
                              }}
                              className="h-9 rounded-xl border border-sky-300/80 dark:border-sky-400/30 bg-sky-50/80 dark:bg-sky-500/15 px-3 text-xs font-bold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-500/25 whitespace-nowrap"
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* All 5 Arcade Games Launcher */}
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <Gamepad2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>All 5 Explorer Arcade Games</span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {(
                          [
                            { id: 'sprint', label: 'Flag Sprint', icon: Flag },
                            { id: 'trivia', label: 'World Trivia', icon: Brain },
                            { id: 'higher-lower', label: 'Higher / Lower', icon: Scale },
                            { id: 'detective', label: 'Geo Detective', icon: Search },
                            { id: 'memory-science', label: 'Memory & Science', icon: Grid2x2 },
                          ] as const
                        ).map((game) => {
                          const Icon = game.icon;
                          return (
                            <button
                              key={game.id}
                              type="button"
                              onClick={() => {
                                setBookOpen(false);
                                if (onOpenGame) {
                                  onOpenGame(game.id);
                                } else if (game.id === 'trivia') {
                                  onOpenTrivia();
                                } else {
                                  onOpenSprint();
                                }
                              }}
                              className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] px-3 text-xs font-bold text-slate-900 dark:text-white hover:border-sky-400 whitespace-nowrap"
                            >
                              <Icon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
                              <span className="truncate">{game.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {bookTab === 'stamps' &&
                  (stampedCountries.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/70 dark:bg-white/[0.03] px-4 py-7 text-center">
                      <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        Your Explorer Passport is ready!
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                        Tap any country on the globe or click &ldquo;Surprise Me!&rdquo; to collect your first flag stamp.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                        {stampedCountries.map((country) => (
                          <button
                            key={country.cca3}
                            type="button"
                            onClick={() => {
                              onSelectStampedCountry(country);
                              setBookOpen(false);
                            }}
                            className="group flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] px-2.5 py-2 text-left transition-all hover:-translate-y-0.5 hover:border-sky-400"
                          >
                            <CountryFlag
                              svgUrl={country.flagSvg}
                              pngUrl={country.flagPng}
                              alt={country.flagAlt}
                              iso2={country.cca2}
                              size="xs"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                {country.name}
                              </div>
                              <div className="truncate text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                                {country.capital || country.region}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={onClearStamps}
                          aria-label="Clear passport stamps"
                          className="flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-400/30 bg-rose-50/80 dark:bg-rose-500/10 px-2.5 text-xs font-bold text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset Passport</span>
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Gentle first-visit explorer welcome tip */}
        {!bookOpen && !drawerOpen && !hintDismissed && stamps.length === 0 && (
          <div
            data-testid="kid-welcome-hint"
            className="pointer-events-auto flex items-center gap-3 rounded-xl border border-sky-200/90 dark:border-sky-400/25 bg-[#FFFDF8]/96 dark:bg-[#0D1628]/96 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-lg"
          >
            <Globe2 className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>
              Tap any country for 6-subject lessons, open <strong className="text-sky-700 dark:text-sky-300">Planet Lab</strong> to run Earth simulations, or play 5 global games!
            </span>
            <button
              type="button"
              onClick={() => setHintDismissed(true)}
              aria-label="Dismiss explorer tip"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main Clean Explorer Command Bar */}
        <div className="pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white/96 dark:bg-[#0D1628]/96 shadow-2xl">
          <div
            className="h-1 w-full bg-gradient-to-r from-amber-400 via-sky-500 to-emerald-500"
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-2.5 sm:px-4">
            {/* Passport Rank & Progress Button */}
            <button
              type="button"
              data-testid="kid-passport-btn"
              aria-expanded={bookOpen && bookTab === 'stamps'}
              onClick={() => openBookTo('stamps')}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/80 dark:bg-white/[0.04] px-3 py-2 text-left transition-colors hover:border-amber-400 dark:hover:border-amber-400/50 active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
                <Award className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-xs font-extrabold text-slate-950 dark:text-white sm:text-sm">
                    {rank.title}
                  </span>
                  <span className="font-display text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                    {stamps.length} {stamps.length === 1 ? 'Stamp' : 'Stamps'}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/12">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 transition-all duration-500"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
              </div>
            </button>

            {/* Primary + Secondary Explorer Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end">
              <button
                type="button"
                data-testid="kid-spin-globe-btn"
                onClick={onSpinGlobe}
                className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 sm:px-4 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Surprise Me!</span>
              </button>

              {onOpenPlanetLab && (
                <button
                  type="button"
                  data-testid="kid-planet-lab-btn"
                  onClick={() => {
                    setBookOpen(false);
                    onOpenPlanetLab();
                  }}
                  className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-sky-300/90 dark:border-sky-400/35 bg-sky-50/90 dark:bg-sky-500/15 px-3 text-xs sm:text-sm font-bold text-sky-900 dark:text-sky-100 hover:border-sky-500 hover:bg-sky-100/90 dark:hover:bg-sky-500/25 active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
                  <span>Planet Lab</span>
                </button>
              )}

              <button
                type="button"
                data-testid="kid-quests-btn"
                aria-expanded={bookOpen && (bookTab === 'quests' || bookTab === 'subjects')}
                onClick={() => openBookTo('quests')}
                className={`flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border px-3 text-xs sm:text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap ${
                  bookOpen && (bookTab === 'quests' || bookTab === 'subjects')
                    ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 hover:border-sky-400'
                }`}
              >
                <Target className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <span>Field Book</span>
                <span className="font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                  {completedMissions}/{missions.length}
                </span>
              </button>

              <button
                type="button"
                data-testid="kid-play-sprint-btn"
                onClick={onOpenSprint}
                className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-orange-400 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Flag className="h-4 w-4 text-orange-500 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Flags</span>
              </button>

              <button
                type="button"
                data-testid="kid-play-trivia-btn"
                onClick={onOpenTrivia}
                className="flex h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-violet-400 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Brain className="h-4 w-4 text-violet-500 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Trivia</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
