import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  Flame,
  Gamepad2,
  Grid2x2,
  Lightbulb,
  Play,
  RotateCcw,
  Scale,
  Search,
  SkipForward,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CONTINENT_CATALOG, getRegionLabel } from '../data/continents';
import type {
  CountryMetadata,
  CountryOverviewMetrics,
  RegionFocus,
} from '../types/atlas';
import {
  playCorrectChime,
  playVictoryFanfare,
  playWrongTone,
} from '../utils/arcadeAudio';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';
import {
  INITIAL_SPRINT_SCORE_STATE,
  RELAXED_QUESTION_LIMIT,
  applySprintSkip,
  buildSprintStorageKey,
  computeSprintAccuracy,
  evaluateSprintAnswer,
  generateSprintQuestion,
  getEligibleSprintCountries,
  getSprintRankBadge,
  loadSprintHighScores,
  saveSprintHighScore,
  type SprintDurationOption,
  type SprintGameMode,
  type SprintQuestion,
  type SprintScoreState,
} from '../utils/sprintGame';
import {
  INITIAL_TRIVIA_SCORE_STATE,
  TRIVIA_CATEGORIES,
  buildWorldTriviaDeck,
  evaluateTriviaAnswer,
  loadTriviaHighScores,
  pickFiftyFiftyEliminations,
  saveTriviaHighScore,
  type TriviaCategoryId,
  type TriviaQuestion,
  type TriviaScoreState,
} from '../utils/worldTrivia';
import { CountryFlag } from './CountryFlag';
import {
  DetectiveGameView,
  HigherLowerGameView,
  MemoryScienceGameView,
} from './AtlasExtraGames';

export type AtlasGameTab =
  | 'sprint'
  | 'trivia'
  | 'higher-lower'
  | 'detective'
  | 'memory-science';

interface AtlasGamesModalProps {
  isOpen: boolean;
  initialGame: AtlasGameTab;
  kidMode: boolean;
  defaultRegion: RegionFocus;
  countries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  onExploreCountry: (country: CountryMetadata) => void;
  onClose: () => void;
}

interface SprintReviewedEntry {
  country: CountryMetadata;
  correct: boolean;
}

const SPRINT_MODES: Array<{ id: SprintGameMode; label: string; desc: string }> = [
  { id: 'flags', label: 'Flags', desc: 'Spot the country from its flag' },
  { id: 'capitals', label: 'Capitals', desc: 'Match capitals & countries' },
  { id: 'mixed', label: 'Mixed Sprint', desc: 'Flags + capitals lightning mix' },
];

const SPRINT_DURATIONS: Array<{ id: SprintDurationOption; label: string }> = [
  { id: 60, label: '60s Sprint' },
  { id: 30, label: '30s Blitz' },
  { id: 0, label: 'Relaxed (10 Qs)' },
];

const TRIVIA_LENGTHS: Array<5 | 10 | 15> = [5, 10, 15];

const SCOPE_OPTIONS: Array<{ id: RegionFocus; label: string }> = [
  { id: 'global', label: 'Global' },
  ...CONTINENT_CATALOG.map((c) => ({ id: c.id as RegionFocus, label: c.shortLabel })),
];

export function AtlasGamesModal({
  isOpen,
  initialGame,
  kidMode,
  defaultRegion,
  countries,
  countriesByIso3,
  overviewByIso3,
  onExploreCountry,
  onClose,
}: AtlasGamesModalProps) {
  const [activeGame, setActiveGame] = useState<AtlasGameTab>(initialGame);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // --- FLAG & CAPITAL SPRINT STATE ---
  const [sprintPhase, setSprintPhase] = useState<'setup' | 'playing' | 'results'>('setup');
  const [sprintMode, setSprintMode] = useState<SprintGameMode>('mixed');
  const [sprintScope, setSprintScope] = useState<RegionFocus>(defaultRegion);
  const [sprintDuration, setSprintDuration] = useState<SprintDurationOption>(kidMode ? 0 : 60);
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [sprintScore, setSprintScore] = useState<SprintScoreState>(INITIAL_SPRINT_SCORE_STATE);
  const [sprintQuestion, setSprintQuestion] = useState<SprintQuestion | null>(null);
  const [sprintQuestionIndex, setSprintQuestionIndex] = useState<number>(0);
  const [sprintFeedback, setSprintFeedback] = useState<{
    chosenIso3: string;
    isCorrect: boolean;
    points: number;
    timeBonus: number;
  } | null>(null);
  const [sprintReviewed, setSprintReviewed] = useState<SprintReviewedEntry[]>([]);
  const [sprintNewBest, setSprintNewBest] = useState<boolean>(false);
  const [sprintHighScores, setSprintHighScores] = useState(() => loadSprintHighScores());

  const sprintRecentRef = useRef<string[]>([]);
  const sprintAdvanceTimerRef = useRef<number | null>(null);

  // --- WORLD TRIVIA STATE ---
  const [triviaPhase, setTriviaPhase] = useState<'setup' | 'playing' | 'results'>('setup');
  const [triviaCategory, setTriviaCategory] = useState<TriviaCategoryId>('all');
  const [triviaLength, setTriviaLength] = useState<5 | 10 | 15>(10);
  const [triviaKidFriendly, setTriviaKidFriendly] = useState<boolean>(kidMode);
  const [triviaDeck, setTriviaDeck] = useState<TriviaQuestion[]>([]);
  const [triviaIndex, setTriviaIndex] = useState<number>(0);
  const [triviaScore, setTriviaScore] = useState<TriviaScoreState>(INITIAL_TRIVIA_SCORE_STATE);
  const [triviaSelectedIdx, setTriviaSelectedIdx] = useState<number | null>(null);
  const [triviaEliminated, setTriviaEliminated] = useState<number[]>([]);
  const [triviaLastPoints, setTriviaLastPoints] = useState<number>(0);
  const [triviaNewBest, setTriviaNewBest] = useState<boolean>(false);
  const [triviaHighScores, setTriviaHighScores] = useState(() => loadTriviaHighScores());

  // Sync defaults when opening modal
  useEffect(() => {
    if (!isOpen) return;
    setActiveGame(initialGame);
    setSprintScope(defaultRegion);
    setTriviaKidFriendly(kidMode);
    setSprintDuration(kidMode ? 0 : 60);
  }, [isOpen, initialGame, defaultRegion, kidMode]);

  // Clear pending timers on unmount or close
  useEffect(() => {
    if (!isOpen && sprintAdvanceTimerRef.current !== null) {
      window.clearTimeout(sprintAdvanceTimerRef.current);
      sprintAdvanceTimerRef.current = null;
    }
    return () => {
      if (sprintAdvanceTimerRef.current !== null) {
        window.clearTimeout(sprintAdvanceTimerRef.current);
        sprintAdvanceTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const eligibleSprintPool = useMemo(
    () => getEligibleSprintCountries(countries, sprintScope),
    [countries, sprintScope]
  );

  const sprintBucketKey = buildSprintStorageKey(sprintMode, sprintScope, sprintDuration);
  const currentSprintBest = sprintHighScores[sprintBucketKey] ?? null;

  const triviaBucketKey = `${triviaCategory}:${triviaKidFriendly ? 'kid' : 'explorer'}:${triviaLength}`;
  const currentTriviaBest = triviaHighScores[triviaBucketKey] ?? null;

  const finishSprintRound = useCallback(
    (finalScoreState: SprintScoreState) => {
      if (sprintAdvanceTimerRef.current !== null) {
        window.clearTimeout(sprintAdvanceTimerRef.current);
        sprintAdvanceTimerRef.current = null;
      }
      const { record, isNewBest } = saveSprintHighScore(
        sprintBucketKey,
        finalScoreState.score,
        finalScoreState.bestStreak
      );
      setSprintHighScores((prev) => ({ ...prev, [sprintBucketKey]: record }));
      setSprintNewBest(isNewBest && finalScoreState.score > 0);
      setSprintPhase('results');
      playVictoryFanfare(soundEnabled);
    },
    [sprintBucketKey, soundEnabled]
  );

  // Countdown clock for timed Flag & Capital Sprint
  useEffect(() => {
    if (!isOpen || activeGame !== 'sprint' || sprintPhase !== 'playing' || sprintDuration === 0) {
      return;
    }
    if (timeLeft <= 0) {
      finishSprintRound(sprintScore);
      return;
    }
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, activeGame, sprintPhase, sprintDuration, timeLeft, finishSprintRound, sprintScore]);

  const startSprintRound = useCallback(() => {
    if (sprintAdvanceTimerRef.current !== null) {
      window.clearTimeout(sprintAdvanceTimerRef.current);
      sprintAdvanceTimerRef.current = null;
    }
    const pool = getEligibleSprintCountries(countries, sprintScope);
    if (pool.length < 4) return;
    sprintRecentRef.current = [];
    const firstQ = generateSprintQuestion(pool, sprintMode, [], 0);
    if (!firstQ) return;
    sprintRecentRef.current = [firstQ.target.cca3];

    setSprintScore(INITIAL_SPRINT_SCORE_STATE);
    setSprintQuestion(firstQ);
    setSprintQuestionIndex(0);
    setSprintFeedback(null);
    setSprintReviewed([]);
    setSprintNewBest(false);
    setTimeLeft(sprintDuration === 0 ? 0 : sprintDuration);
    setSprintPhase('playing');
  }, [countries, sprintScope, sprintMode, sprintDuration]);

  const advanceSprintQuestion = useCallback(
    (nextIndex: number, latestScore: SprintScoreState) => {
      if (sprintDuration === 0 && nextIndex >= RELAXED_QUESTION_LIMIT) {
        finishSprintRound(latestScore);
        return;
      }
      const nextQ = generateSprintQuestion(
        eligibleSprintPool,
        sprintMode,
        sprintRecentRef.current.slice(-14),
        nextIndex
      );
      if (!nextQ) {
        finishSprintRound(latestScore);
        return;
      }
      sprintRecentRef.current = [...sprintRecentRef.current.slice(-14), nextQ.target.cca3];
      setSprintQuestion(nextQ);
      setSprintQuestionIndex(nextIndex);
      setSprintFeedback(null);
    },
    [eligibleSprintPool, sprintMode, sprintDuration, finishSprintRound]
  );

  const handleSprintAnswer = useCallback(
    (chosenIso3: string) => {
      if (!sprintQuestion || sprintFeedback !== null || sprintPhase !== 'playing') return;
      const isCorrect = chosenIso3 === sprintQuestion.correctIso3;
      const outcome = evaluateSprintAnswer(sprintScore, isCorrect);

      setSprintScore(outcome.nextState);
      setSprintFeedback({
        chosenIso3,
        isCorrect,
        points: outcome.pointsAwarded,
        timeBonus: outcome.timeBonusSeconds,
      });
      setSprintReviewed((prev) => {
        const exists = prev.some((e) => e.country.cca3 === sprintQuestion.target.cca3);
        if (exists) return prev;
        return [...prev, { country: sprintQuestion.target, correct: isCorrect }];
      });

      if (outcome.timeBonusSeconds > 0 && sprintDuration > 0) {
        setTimeLeft((prev) => Math.min(sprintDuration + 15, prev + outcome.timeBonusSeconds));
      }

      if (isCorrect) {
        playCorrectChime(outcome.nextState.streak, soundEnabled);
      } else {
        playWrongTone(soundEnabled);
      }

      sprintAdvanceTimerRef.current = window.setTimeout(() => {
        advanceSprintQuestion(sprintQuestionIndex + 1, outcome.nextState);
      }, isCorrect ? 420 : 760);
    },
    [
      sprintQuestion,
      sprintFeedback,
      sprintPhase,
      sprintScore,
      sprintDuration,
      soundEnabled,
      advanceSprintQuestion,
      sprintQuestionIndex,
    ]
  );

  const handleSprintSkip = useCallback(() => {
    if (!sprintQuestion || sprintFeedback !== null || sprintPhase !== 'playing') return;
    const nextState = applySprintSkip(sprintScore);
    setSprintScore(nextState);
    setSprintReviewed((prev) => {
      if (prev.some((e) => e.country.cca3 === sprintQuestion.target.cca3)) return prev;
      return [...prev, { country: sprintQuestion.target, correct: false }];
    });
    advanceSprintQuestion(sprintQuestionIndex + 1, nextState);
  }, [sprintQuestion, sprintFeedback, sprintPhase, sprintScore, advanceSprintQuestion, sprintQuestionIndex]);

  // --- WORLD TRIVIA HANDLERS ---
  const startTriviaRound = useCallback(() => {
    const deck = buildWorldTriviaDeck({
      category: triviaCategory,
      kidFriendly: triviaKidFriendly,
      count: triviaLength,
      countries,
      overviewByIso3,
    });
    if (deck.length === 0) return;
    setTriviaDeck(deck);
    setTriviaIndex(0);
    setTriviaScore(INITIAL_TRIVIA_SCORE_STATE);
    setTriviaSelectedIdx(null);
    setTriviaEliminated([]);
    setTriviaLastPoints(0);
    setTriviaNewBest(false);
    setTriviaPhase('playing');
  }, [triviaCategory, triviaKidFriendly, triviaLength, countries, overviewByIso3]);

  const currentTriviaQuestion = triviaDeck[triviaIndex] ?? null;

  const handleTriviaAnswer = useCallback(
    (optionIdx: number) => {
      if (!currentTriviaQuestion || triviaSelectedIdx !== null || triviaPhase !== 'playing') return;
      if (triviaEliminated.includes(optionIdx)) return;

      const isCorrect = optionIdx === currentTriviaQuestion.correctIndex;
      const outcome = evaluateTriviaAnswer(triviaScore, isCorrect);
      setTriviaSelectedIdx(optionIdx);
      setTriviaScore(outcome.nextState);
      setTriviaLastPoints(outcome.pointsAwarded);

      if (isCorrect) {
        playCorrectChime(outcome.nextState.streak, soundEnabled);
      } else {
        playWrongTone(soundEnabled);
      }
    },
    [currentTriviaQuestion, triviaSelectedIdx, triviaPhase, triviaEliminated, triviaScore, soundEnabled]
  );

  const handleTriviaNext = useCallback(() => {
    if (triviaPhase !== 'playing') return;
    if (triviaIndex + 1 >= triviaDeck.length) {
      const total = triviaDeck.length || 1;
      const accuracyPct = Math.round((triviaScore.correctCount / total) * 100);
      const { record, isNewBest } = saveTriviaHighScore(
        triviaBucketKey,
        triviaScore.score,
        accuracyPct
      );
      setTriviaHighScores((prev) => ({ ...prev, [triviaBucketKey]: record }));
      setTriviaNewBest(isNewBest && triviaScore.score > 0);
      setTriviaPhase('results');
      playVictoryFanfare(soundEnabled);
      return;
    }
    setTriviaIndex((idx) => idx + 1);
    setTriviaSelectedIdx(null);
    setTriviaEliminated([]);
    setTriviaLastPoints(0);
  }, [triviaPhase, triviaIndex, triviaDeck.length, triviaScore, triviaBucketKey, soundEnabled]);

  const handleUseFiftyFifty = useCallback(() => {
    if (
      !currentTriviaQuestion ||
      triviaSelectedIdx !== null ||
      triviaEliminated.length > 0 ||
      triviaScore.hintsRemaining <= 0
    ) {
      return;
    }
    const toHide = pickFiftyFiftyEliminations(currentTriviaQuestion.correctIndex);
    setTriviaEliminated(toHide);
    setTriviaScore((prev) => ({ ...prev, hintsRemaining: prev.hintsRemaining - 1 }));
  }, [currentTriviaQuestion, triviaSelectedIdx, triviaEliminated.length, triviaScore.hintsRemaining]);

  // Keyboard shortcuts inside modal (1-4 answers, S skip, Enter next, Esc close)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (activeGame === 'sprint' && sprintPhase === 'playing' && sprintQuestion) {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const opt = sprintQuestion.options[Number(e.key) - 1];
          if (opt) handleSprintAnswer(opt.cca3);
        } else if (e.key.toLowerCase() === 's') {
          handleSprintSkip();
        }
      } else if (activeGame === 'trivia' && triviaPhase === 'playing' && currentTriviaQuestion) {
        if (['1', '2', '3', '4'].includes(e.key) && triviaSelectedIdx === null) {
          handleTriviaAnswer(Number(e.key) - 1);
        } else if (e.key === 'Enter' && triviaSelectedIdx !== null) {
          e.preventDefault();
          handleTriviaNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    onClose,
    activeGame,
    sprintPhase,
    sprintQuestion,
    handleSprintAnswer,
    handleSprintSkip,
    triviaPhase,
    currentTriviaQuestion,
    triviaSelectedIdx,
    handleTriviaAnswer,
    handleTriviaNext,
  ]);

  const sprintAccuracy = computeSprintAccuracy(sprintScore);
  const sprintRank = getSprintRankBadge(sprintScore.score, sprintAccuracy);

  const triviaAccuracy =
    triviaDeck.length > 0 ? Math.round((triviaScore.correctCount / triviaDeck.length) * 100) : 0;
  const triviaRank = getSprintRankBadge(triviaScore.score, triviaAccuracy);

  const triviaFeaturedCountries = useMemo(() => {
    const seen = new Set<string>();
    const list: CountryMetadata[] = [];
    for (const q of triviaDeck) {
      if (!q.relatedIso3 || seen.has(q.relatedIso3)) continue;
      const c = countriesByIso3[q.relatedIso3];
      if (c) {
        seen.add(q.relatedIso3);
        list.push(c);
      }
    }
    return list;
  }, [triviaDeck, countriesByIso3]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="true"
          aria-label="Atlas Arcade — Flag & Capital Sprint and World Trivia"
          data-testid="atlas-games-modal"
          className="atlas-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className={`relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl shadow-2xl ${
              kidMode
                ? 'border-2 border-amber-400/80 bg-gradient-to-b from-[#fffef7] via-[#f0f9ff] to-[#fdf4ff] dark:from-[#1d1647] dark:via-[#14254c] dark:to-[#2a1548]'
                : 'liquid-glass modal-luminous-shell'
            }`}
          >
            {kidMode && <div className="kid-rainbow-ring h-2 w-full shrink-0" aria-hidden="true" />}

            {/* Top Studio Header + Clean 5-Game Switcher Strip */}
            <div className="border-b border-slate-900/10 dark:border-white/10 px-4 pt-3.5 pb-3 sm:px-5 space-y-3">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
                    <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-extrabold text-slate-950 dark:text-white leading-tight truncate">
                      {kidMode ? 'Explorer Arcade · 5 World Games' : 'Atlas Games Studio · 5 World Games'}
                    </h2>
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                      {activeGame === 'sprint'
                        ? 'Match flags & capital cities fast'
                        : activeGame === 'trivia'
                          ? 'Wonders, wildlife & live atlas facts'
                          : activeGame === 'higher-lower'
                            ? 'Compare live population, area & GDP across nations'
                            : activeGame === 'detective'
                              ? 'Solve 3-clue mystery nations & border neighbor cases'
                              : 'Flip flag memory cards & ace Earth science challenges'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((v) => !v)}
                    aria-label={soundEnabled ? 'Mute game sounds' : 'Unmute game sounds'}
                    title={soundEnabled ? 'Sound effects ON' : 'Sound effects OFF'}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10"
                  >
                    {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close games studio"
                    data-testid="close-games-modal-btn"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Choose Atlas game"
                className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-slate-950/50 p-1 atlas-scroll"
              >
                {(
                  [
                    { id: 'sprint', label: 'Flag Sprint', icon: Flag },
                    { id: 'trivia', label: 'World Trivia', icon: Brain },
                    { id: 'higher-lower', label: 'Higher / Lower', icon: Scale },
                    { id: 'detective', label: 'Geo Detective', icon: Search },
                    { id: 'memory-science', label: 'Memory & Science', icon: Grid2x2 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeGame === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`game-tab-${tab.id}`}
                      onClick={() => setActiveGame(tab.id)}
                      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 atlas-scroll">
              {/* ============================================================
                  GAME 1: FLAG & CAPITAL SPRINT
                 ============================================================ */}
              {activeGame === 'sprint' && (
                <>
                  {sprintPhase === 'setup' && (
                    <div className="space-y-5" data-testid="sprint-setup-screen">
                      <div className="rounded-2xl border border-orange-400/30 bg-gradient-to-br from-orange-500/10 via-amber-500/10 to-rose-500/10 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                              Flag &amp; Capital Sprint
                            </h3>
                            <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                              Hit 3 right answers in a row for a <strong className="text-orange-600 dark:text-amber-300">2x multiplier +2s time bonus</strong>!
                            </p>
                          </div>
                          {currentSprintBest && (
                            <div className="flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2">
                              <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                              <div className="text-right">
                                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                                  Personal Best
                                </div>
                                <div className="font-mono text-sm font-extrabold text-amber-950 dark:text-white tabular-nums">
                                  {currentSprintBest.bestScore.toLocaleString()} pts
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Challenge Type */}
                      <div>
                        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Challenge Type
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {SPRINT_MODES.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              data-testid={`sprint-mode-${m.id}`}
                              aria-pressed={sprintMode === m.id}
                              onClick={() => setSprintMode(m.id)}
                              className={`rounded-2xl border-2 p-3 text-left transition-all ${
                                sprintMode === m.id
                                  ? 'border-orange-500 bg-orange-500/12 text-slate-950 dark:text-white shadow-sm'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-orange-400/50'
                              }`}
                            >
                              <div className="font-display text-sm font-extrabold">{m.label}</div>
                              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                {m.desc}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Region Scope */}
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Region Scope
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            {eligibleSprintPool.length} countries ready
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {SCOPE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={sprintScope === opt.id}
                              onClick={() => setSprintScope(opt.id)}
                              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                                sprintScope === opt.id
                                  ? 'border-cyan-500 bg-cyan-500/18 text-cyan-950 dark:text-cyan-100'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/65 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:border-cyan-400/50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Timer Option */}
                      <div>
                        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Game Pace
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {SPRINT_DURATIONS.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              aria-pressed={sprintDuration === d.id}
                              onClick={() => setSprintDuration(d.id)}
                              className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors ${
                                sprintDuration === d.id
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-950 dark:text-emerald-100'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/65 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{d.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-1">
                        <button
                          type="button"
                          data-testid="sprint-start-btn"
                          disabled={eligibleSprintPool.length < 4}
                          onClick={startSprintRound}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 text-sm font-extrabold text-white shadow-lg shadow-rose-500/25 transition-transform hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>Start Flag &amp; Capital Sprint!</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {sprintPhase === 'playing' && sprintQuestion && (
                    <div className="space-y-4" data-testid="sprint-playing-screen">
                      {/* Live Score & Timer HUD */}
                      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] px-3 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                            Score
                          </div>
                          <div
                            data-testid="sprint-live-score"
                            className="font-mono text-lg font-extrabold text-slate-950 dark:text-white tabular-nums"
                          >
                            {sprintScore.score}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 px-3 py-2">
                          <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                            Streak
                          </div>
                          <div className="flex items-center gap-1.5 font-mono text-lg font-extrabold text-amber-900 dark:text-amber-200 tabular-nums">
                            <Flame className="h-4 w-4 text-orange-500" aria-hidden="true" />
                            <span>{sprintScore.streak}</span>
                            {sprintScore.multiplier > 1 && (
                              <span className="rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                                {sprintScore.multiplier}x
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.05] px-3 py-2">
                          <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                            {sprintDuration > 0 ? 'Time Left' : 'Question'}
                          </div>
                          <div
                            data-testid="sprint-live-timer"
                            className={`font-mono text-lg font-extrabold tabular-nums ${
                              sprintDuration > 0 && timeLeft <= 10
                                ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                                : 'text-cyan-700 dark:text-cyan-300'
                            }`}
                          >
                            {sprintDuration > 0
                              ? `${timeLeft}s`
                              : `${sprintQuestionIndex + 1}/${RELAXED_QUESTION_LIMIT}`}
                          </div>
                        </div>

                        <div className="hidden sm:flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={handleSprintSkip}
                            disabled={sprintFeedback !== null}
                            title="Skip question (Key: S)"
                            className="flex h-10 items-center gap-1 rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 disabled:opacity-40"
                          >
                            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Skip</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSprintPhase('setup')}
                            title="End round and change mode"
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-rose-500/10 hover:text-rose-600"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Progress / Countdown Bar */}
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            sprintDuration > 0 && timeLeft <= 10
                              ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                              : 'bg-gradient-to-r from-cyan-500 via-emerald-500 to-amber-400'
                          }`}
                          style={{
                            width: `${
                              sprintDuration > 0
                                ? Math.min(100, Math.round((timeLeft / sprintDuration) * 100))
                                : Math.round(((sprintQuestionIndex + 1) / RELAXED_QUESTION_LIMIT) * 100)
                            }%`,
                          }}
                        />
                      </div>

                      {/* Prompt Stage */}
                      <div className="relative flex flex-col items-center justify-center rounded-3xl border-2 border-sky-400/35 bg-gradient-to-b from-white/90 to-sky-50/80 dark:from-slate-900/80 dark:to-indigo-950/70 px-5 py-6 text-center shadow-inner">
                        {sprintFeedback && (
                          <div
                            data-testid="sprint-feedback-banner"
                            className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold ${
                              sprintFeedback.isCorrect
                                ? 'bg-emerald-500 text-white'
                                : 'bg-rose-500 text-white'
                            }`}
                          >
                            {sprintFeedback.isCorrect ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  +{sprintFeedback.points} pts!
                                  {sprintFeedback.timeBonus > 0
                                    ? ` +${sprintFeedback.timeBonus}s Bonus!`
                                    : ''}
                                </span>
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  Answer: {sprintQuestion.target.name} ({sprintQuestion.target.capital})
                                </span>
                              </>
                            )}
                          </div>
                        )}

                        {sprintQuestion.promptType === 'flag-to-country' && (
                          <>
                            <span className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                              Which country flies this flag?
                            </span>
                            <div className="mt-4 overflow-hidden rounded-2xl border-2 border-slate-900/15 dark:border-white/20 bg-white p-2 shadow-lg">
                              <img
                                src={sprintQuestion.target.flagSvg || sprintQuestion.target.flagPng}
                                alt="Mystery country flag"
                                className="h-24 w-36 object-cover rounded-xl sm:h-28 sm:w-44"
                              />
                            </div>
                          </>
                        )}

                        {sprintQuestion.promptType === 'capital-to-country' && (
                          <>
                            <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-amber-300">
                              Which country&rsquo;s capital city is…
                            </span>
                            <div className="mt-3 font-display text-3xl font-black tracking-tight text-slate-950 dark:text-white sm:text-4xl">
                              {sprintQuestion.target.capital}
                            </div>
                            <span className="mt-2 rounded-full bg-slate-900/[0.06] dark:bg-white/10 px-3 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                              Hint: {sprintQuestion.target.region}
                            </span>
                          </>
                        )}

                        {sprintQuestion.promptType === 'country-to-capital' && (
                          <>
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                              What is the capital city of…
                            </span>
                            <div className="mt-3 flex items-center justify-center gap-3">
                              <CountryFlag
                                svgUrl={sprintQuestion.target.flagSvg}
                                pngUrl={sprintQuestion.target.flagPng}
                                alt={sprintQuestion.target.flagAlt}
                                iso2={sprintQuestion.target.cca2}
                                size="md"
                              />
                              <span className="font-display text-2xl font-black text-slate-950 dark:text-white sm:text-3xl">
                                {sprintQuestion.target.name}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      {/* 4 Tactile Answer Options */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {sprintQuestion.options.map((opt, idx) => {
                          const isCorrectOpt = opt.cca3 === sprintQuestion.correctIso3;
                          const isChosen = sprintFeedback?.chosenIso3 === opt.cca3;
                          const label =
                            sprintQuestion.promptType === 'country-to-capital'
                              ? opt.capital
                              : opt.name;

                          let btnStyle =
                            'border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-900 dark:text-white hover:border-cyan-500 hover:bg-cyan-50/70 dark:hover:bg-cyan-500/15';
                          if (sprintFeedback) {
                            if (isCorrectOpt) {
                              btnStyle =
                                'border-emerald-500 bg-emerald-500/20 text-emerald-950 dark:text-emerald-100';
                            } else if (isChosen && !isCorrectOpt) {
                              btnStyle =
                                'border-rose-500 bg-rose-500/20 text-rose-950 dark:text-rose-100';
                            } else {
                              btnStyle =
                                'border-slate-900/8 dark:border-white/8 bg-white/40 dark:bg-white/[0.02] text-slate-500 opacity-60';
                            }
                          }

                          return (
                            <button
                              key={opt.cca3}
                              type="button"
                              data-testid={`sprint-option-${idx}`}
                              data-correct={isCorrectOpt ? 'true' : 'false'}
                              disabled={sprintFeedback !== null}
                              onClick={() => handleSprintAnswer(opt.cca3)}
                              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all active:scale-[0.98] ${btnStyle}`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-900/[0.07] dark:bg-white/10 font-mono text-xs font-bold">
                                  {idx + 1}
                                </span>
                                <span className="truncate font-display text-sm font-bold">
                                  {label}
                                </span>
                              </div>
                              {sprintFeedback && isCorrectOpt && (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              )}
                              {sprintFeedback && isChosen && !isCorrectOpt && (
                                <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Mobile Skip & Reset row */}
                      <div className="flex items-center justify-between sm:hidden pt-1">
                        <button
                          type="button"
                          onClick={handleSprintSkip}
                          disabled={sprintFeedback !== null}
                          className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Skip</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSprintPhase('setup')}
                          className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Change Mode</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {sprintPhase === 'results' && (
                    <div className="space-y-5" data-testid="sprint-results-screen">
                      <div className="rounded-3xl border-2 border-amber-400/50 bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-rose-500/15 p-5 text-center">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg">
                          <Trophy className="h-7 w-7" aria-hidden="true" />
                        </div>
                        <div className="mt-2.5 flex items-center justify-center gap-1">
                          {[1, 2, 3].map((star) => (
                            <Star
                              key={star}
                              className={`h-5 w-5 ${
                                star <= sprintRank.stars
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          ))}
                        </div>
                        <h3 className="mt-2 font-display text-2xl font-black text-slate-950 dark:text-white">
                          {sprintRank.title}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          {sprintRank.subtitle}
                        </p>
                        {sprintNewBest && (
                          <div className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-white shadow-sm">
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>NEW PERSONAL BEST!</span>
                          </div>
                        )}

                        <div className="mt-4 grid grid-cols-3 gap-2.5">
                          <div className="rounded-2xl bg-white/80 dark:bg-slate-950/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Score</div>
                            <div className="font-mono text-xl font-black text-slate-950 dark:text-white tabular-nums">
                              {sprintScore.score}
                            </div>
                          </div>
                          <div className="rounded-2xl bg-white/80 dark:bg-slate-950/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Accuracy</div>
                            <div className="font-mono text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {sprintAccuracy}%
                            </div>
                          </div>
                          <div className="rounded-2xl bg-white/80 dark:bg-slate-950/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Best Streak</div>
                            <div className="font-mono text-xl font-black text-orange-600 dark:text-amber-300 tabular-nums">
                              {sprintScore.bestStreak}
                            </div>
                          </div>
                        </div>
                      </div>

                      {sprintReviewed.length > 0 && (
                        <div>
                          <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                            Tap any country from your sprint to explore it on the globe:
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {sprintReviewed.slice(0, 12).map((entry) => (
                              <button
                                key={entry.country.cca3}
                                type="button"
                                onClick={() => {
                                  onExploreCountry(entry.country);
                                  onClose();
                                }}
                                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-transform hover:-translate-y-0.5 ${
                                  entry.correct
                                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                                    : 'border-rose-500/35 bg-rose-500/10 text-rose-950 dark:text-rose-100'
                                }`}
                              >
                                <CountryFlag
                                  svgUrl={entry.country.flagSvg}
                                  pngUrl={entry.country.flagPng}
                                  alt={entry.country.flagAlt}
                                  iso2={entry.country.cca2}
                                  size="xs"
                                />
                                <span>{entry.country.name}</span>
                                <span className="text-[10px] opacity-75">· {entry.country.capital}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid="sprint-play-again-btn"
                          onClick={startSprintRound}
                          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 text-sm font-extrabold text-white shadow-md hover:brightness-105"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>Play Again ({getRegionLabel(sprintScope)})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSprintPhase('setup')}
                          className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] px-4 text-xs font-bold text-slate-800 dark:text-slate-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Change Mode</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ============================================================
                  GAME 2: WORLD TRIVIA
                 ============================================================ */}
              {activeGame === 'trivia' && (
                <>
                  {triviaPhase === 'setup' && (
                    <div className="space-y-5" data-testid="trivia-setup-screen">
                      <div className="rounded-2xl border border-violet-400/35 bg-gradient-to-br from-violet-500/12 via-fuchsia-500/10 to-sky-500/10 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">
                              World Explorer Trivia
                            </h3>
                            <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                              Wonders, wildlife, cultures, and live World Atlas data questions—with two <strong className="text-violet-700 dark:text-violet-300">50/50 Hints</strong> every game!
                            </p>
                          </div>
                          {currentTriviaBest && (
                            <div className="flex items-center gap-2 rounded-2xl border border-violet-400/40 bg-violet-500/15 px-3.5 py-2">
                              <Trophy className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                              <div className="text-right">
                                <div className="text-[10px] font-bold uppercase tracking-wide text-violet-800 dark:text-violet-200">
                                  Personal Best
                                </div>
                                <div className="font-mono text-sm font-extrabold text-violet-950 dark:text-white tabular-nums">
                                  {currentTriviaBest.bestScore.toLocaleString()} pts ({currentTriviaBest.bestAccuracy}%)
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Topic Category */}
                      <div>
                        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Trivia Category
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {TRIVIA_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              data-testid={`trivia-cat-${cat.id}`}
                              aria-pressed={triviaCategory === cat.id}
                              onClick={() => setTriviaCategory(cat.id)}
                              className={`rounded-xl border-2 px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                                triviaCategory === cat.id
                                  ? 'border-violet-500 bg-violet-500/18 text-violet-950 dark:text-violet-100'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:border-violet-400/50'
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Round Length + Difficulty */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Round Length
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {TRIVIA_LENGTHS.map((len) => (
                              <button
                                key={len}
                                type="button"
                                aria-pressed={triviaLength === len}
                                onClick={() => setTriviaLength(len)}
                                className={`rounded-xl border-2 py-2 text-xs font-bold transition-colors ${
                                  triviaLength === len
                                    ? 'border-fuchsia-500 bg-fuchsia-500/15 text-fuchsia-950 dark:text-fuchsia-100'
                                    : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {len} Qs
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Question Level
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              aria-pressed={triviaKidFriendly}
                              onClick={() => setTriviaKidFriendly(true)}
                              className={`rounded-xl border-2 py-2 text-xs font-bold transition-colors ${
                                triviaKidFriendly
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-950 dark:text-emerald-100'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              Kid-Friendly
                            </button>
                            <button
                              type="button"
                              aria-pressed={!triviaKidFriendly}
                              onClick={() => setTriviaKidFriendly(false)}
                              className={`rounded-xl border-2 py-2 text-xs font-bold transition-colors ${
                                !triviaKidFriendly
                                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-950 dark:text-cyan-100'
                                  : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              All-Ages Mix
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-1">
                        <button
                          type="button"
                          data-testid="trivia-start-btn"
                          onClick={startTriviaRound}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 text-sm font-extrabold text-white shadow-lg shadow-violet-500/25 transition-transform hover:brightness-105 active:scale-[0.99]"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>Start World Trivia!</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {triviaPhase === 'playing' && currentTriviaQuestion && (
                    <div className="space-y-4" data-testid="trivia-playing-screen">
                      {/* Trivia Live HUD */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded-xl bg-violet-500/15 px-3 py-1.5 font-mono text-xs font-extrabold text-violet-800 dark:text-violet-200 tabular-nums">
                            Q {triviaIndex + 1} / {triviaDeck.length}
                          </span>
                          <span
                            data-testid="trivia-live-score"
                            className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-white/[0.06] px-3 py-1.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white tabular-nums"
                          >
                            {triviaScore.score} pts
                          </span>
                          {triviaScore.streak >= 2 && (
                            <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 py-1.5 font-mono text-xs font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
                              <Flame className="h-3.5 w-3.5 text-orange-500" aria-hidden="true" />
                              {triviaScore.streak}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-testid="trivia-hint-btn"
                            disabled={
                              triviaSelectedIdx !== null ||
                              triviaEliminated.length > 0 ||
                              triviaScore.hintsRemaining <= 0
                            }
                            onClick={handleUseFiftyFifty}
                            className="flex h-8 items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3 text-xs font-extrabold text-amber-900 dark:text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 whitespace-nowrap"
                          >
                            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>50/50 ({triviaScore.hintsRemaining})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setTriviaPhase('setup')}
                            title="Change category or restart"
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 transition-all duration-300"
                          style={{
                            width: `${Math.round(((triviaIndex + 1) / triviaDeck.length) * 100)}%`,
                          }}
                        />
                      </div>

                      {/* Question Prompt Card */}
                      <div className="rounded-3xl border-2 border-violet-400/35 bg-gradient-to-b from-white/95 to-violet-50/75 dark:from-slate-900/85 dark:to-violet-950/60 p-5 shadow-inner">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800 dark:text-violet-200">
                            {TRIVIA_CATEGORIES.find((c) => c.id === currentTriviaQuestion.category)?.label ??
                              'World Trivia'}
                          </span>
                          {currentTriviaQuestion.difficulty === 'kid' && (
                            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-800 dark:text-emerald-200">
                              Explorer Friendly
                            </span>
                          )}
                        </div>
                        <h3
                          data-testid="trivia-question-prompt"
                          className="mt-3 font-display text-lg font-extrabold leading-snug text-slate-950 dark:text-white sm:text-xl"
                        >
                          {currentTriviaQuestion.prompt}
                        </h3>
                      </div>

                      {/* 4 Answer Choices */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {currentTriviaQuestion.options.map((optText, idx) => {
                          const eliminated = triviaEliminated.includes(idx);
                          const isCorrect = idx === currentTriviaQuestion.correctIndex;
                          const isChosen = triviaSelectedIdx === idx;

                          let styleClass =
                            'border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-slate-900 dark:text-white hover:border-violet-500 hover:bg-violet-50/70 dark:hover:bg-violet-500/15';
                          if (eliminated) {
                            styleClass =
                              'border-dashed border-slate-900/10 dark:border-white/10 bg-slate-100/50 dark:bg-white/[0.02] text-slate-400 line-through opacity-35 pointer-events-none';
                          } else if (triviaSelectedIdx !== null) {
                            if (isCorrect) {
                              styleClass =
                                'border-emerald-500 bg-emerald-500/20 text-emerald-950 dark:text-emerald-100';
                            } else if (isChosen) {
                              styleClass =
                                'border-rose-500 bg-rose-500/20 text-rose-950 dark:text-rose-100';
                            } else {
                              styleClass =
                                'border-slate-900/8 dark:border-white/8 bg-white/40 dark:bg-white/[0.02] text-slate-500 opacity-55';
                            }
                          }

                          return (
                            <button
                              key={`${currentTriviaQuestion.id}-${idx}`}
                              type="button"
                              data-testid={`trivia-option-${idx}`}
                              data-correct={isCorrect ? 'true' : 'false'}
                              data-eliminated={eliminated ? 'true' : 'false'}
                              disabled={triviaSelectedIdx !== null || eliminated}
                              onClick={() => handleTriviaAnswer(idx)}
                              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all active:scale-[0.98] ${styleClass}`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-900/[0.07] dark:bg-white/10 font-mono text-xs font-bold">
                                  {idx + 1}
                                </span>
                                <span className="font-display text-sm font-bold leading-snug">
                                  {optText}
                                </span>
                              </div>
                              {triviaSelectedIdx !== null && isCorrect && (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              )}
                              {triviaSelectedIdx !== null && isChosen && !isCorrect && (
                                <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Did You Know? Explanation & Next Button */}
                      {triviaSelectedIdx !== null && (
                        <div
                          data-testid="trivia-explanation-card"
                          className={`rounded-2xl border-2 p-4 ${
                            triviaSelectedIdx === currentTriviaQuestion.correctIndex
                              ? 'border-emerald-400/60 bg-emerald-500/12'
                              : 'border-amber-400/60 bg-amber-500/12'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-black uppercase tracking-wide text-slate-900 dark:text-white">
                              {triviaSelectedIdx === currentTriviaQuestion.correctIndex
                                ? `Spot On! +${triviaLastPoints} pts`
                                : 'Good Try! Did You Know?'}
                            </span>
                            {currentTriviaQuestion.relatedIso3 &&
                              countriesByIso3[currentTriviaQuestion.relatedIso3] && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onExploreCountry(
                                      countriesByIso3[currentTriviaQuestion.relatedIso3!]
                                    );
                                    onClose();
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-white/85 dark:bg-white/10 px-2.5 py-1 text-[11px] font-bold text-sky-800 dark:text-sky-200 hover:underline"
                                >
                                  <Compass className="h-3 w-3" aria-hidden="true" />
                                  <span>
                                    Fly to {countriesByIso3[currentTriviaQuestion.relatedIso3].name}
                                  </span>
                                </button>
                              )}
                          </div>
                          <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-800 dark:text-slate-100">
                            {currentTriviaQuestion.explanation}
                          </p>
                          <div className="mt-3 flex justify-end">
                            <button
                              type="button"
                              data-testid="trivia-next-btn"
                              onClick={handleTriviaNext}
                              className="flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-4 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
                            >
                              <span>
                                {triviaIndex + 1 >= triviaDeck.length
                                  ? 'See Final Score'
                                  : 'Next Question'}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {triviaPhase === 'results' && (
                    <div className="space-y-5" data-testid="trivia-results-screen">
                      <div className="rounded-3xl border-2 border-violet-400/50 bg-gradient-to-br from-violet-500/15 via-fuchsia-500/10 to-sky-500/15 p-5 text-center">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg">
                          <Trophy className="h-7 w-7" aria-hidden="true" />
                        </div>
                        <div className="mt-2.5 flex items-center justify-center gap-1">
                          {[1, 2, 3].map((star) => (
                            <Star
                              key={star}
                              className={`h-5 w-5 ${
                                star <= triviaRank.stars
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          ))}
                        </div>
                        <h3 className="mt-2 font-display text-2xl font-black text-slate-950 dark:text-white">
                          {triviaRank.title}
                        </h3>
                        <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          You answered {triviaScore.correctCount} out of {triviaDeck.length} World Trivia questions right!
                        </p>
                        {triviaNewBest && (
                          <div className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-violet-600 px-3 py-1 text-xs font-extrabold text-white shadow-sm">
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>NEW TRIVIA RECORD!</span>
                          </div>
                        )}

                        <div className="mt-4 grid grid-cols-3 gap-2.5">
                          <div className="rounded-2xl bg-white/80 dark:bg-slate-950/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Score</div>
                            <div className="font-mono text-xl font-black text-slate-950 dark:text-white tabular-nums">
                              {triviaScore.score}
                            </div>
                          </div>
                          <div className="rounded-2xl bg-white/80 dark:bg-slate-950/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Accuracy</div>
                            <div className="font-mono text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {triviaAccuracy}%
                            </div>
                          </div>
                          <div className="rounded-2xl bg-white/80 dark:bg-slate-950/50 p-3">
                            <div className="text-[10px] font-bold uppercase text-slate-500">Best Streak</div>
                            <div className="font-mono text-xl font-black text-violet-700 dark:text-violet-300 tabular-nums">
                              {triviaScore.bestStreak}
                            </div>
                          </div>
                        </div>
                      </div>

                      {triviaFeaturedCountries.length > 0 && (
                        <div>
                          <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                            Explore the countries featured in your trivia round:
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {triviaFeaturedCountries.slice(0, 10).map((country) => (
                              <button
                                key={country.cca3}
                                type="button"
                                onClick={() => {
                                  onExploreCountry(country);
                                  onClose();
                                }}
                                className="flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/10 px-2.5 py-1.5 text-xs font-bold text-violet-950 dark:text-violet-100 transition-transform hover:-translate-y-0.5"
                              >
                                <CountryFlag
                                  svgUrl={country.flagSvg}
                                  pngUrl={country.flagPng}
                                  alt={country.flagAlt}
                                  iso2={country.cca2}
                                  size="xs"
                                />
                                <span>{country.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid="trivia-play-again-btn"
                          onClick={startTriviaRound}
                          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 px-4 text-sm font-extrabold text-white shadow-md hover:brightness-105"
                        >
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>Play New Trivia Round</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTriviaPhase('setup')}
                          className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] px-4 text-xs font-bold text-slate-800 dark:text-slate-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Change Topic</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ============================================================
                  GAME 3: HIGHER OR LOWER — GLOBAL STAT SHOWDOWN
                 ============================================================ */}
              {activeGame === 'higher-lower' && (
                <HigherLowerGameView
                  kidMode={kidMode}
                  defaultRegion={defaultRegion}
                  soundEnabled={soundEnabled}
                  countries={countries}
                  countriesByIso3={countriesByIso3}
                  overviewByIso3={overviewByIso3}
                  onExploreCountry={onExploreCountry}
                  onClose={onClose}
                />
              )}

              {/* ============================================================
                  GAME 4: GEO DETECTIVE (3-CLUE MYSTERY & BORDER DETECTIVE)
                 ============================================================ */}
              {activeGame === 'detective' && (
                <DetectiveGameView
                  kidMode={kidMode}
                  defaultRegion={defaultRegion}
                  soundEnabled={soundEnabled}
                  countries={countries}
                  countriesByIso3={countriesByIso3}
                  overviewByIso3={overviewByIso3}
                  onExploreCountry={onExploreCountry}
                  onClose={onClose}
                />
              )}

              {/* ============================================================
                  GAME 5: FLAG MEMORY MATCH & PLANET SCIENCE QUIZ
                 ============================================================ */}
              {activeGame === 'memory-science' && (
                <MemoryScienceGameView
                  kidMode={kidMode}
                  defaultRegion={defaultRegion}
                  soundEnabled={soundEnabled}
                  countries={countries}
                  countriesByIso3={countriesByIso3}
                  overviewByIso3={overviewByIso3}
                  onExploreCountry={onExploreCountry}
                  onClose={onClose}
                />
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
