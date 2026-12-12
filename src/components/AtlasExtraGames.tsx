import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Eye,
  FlaskConical,
  Grid2x2,
  Lightbulb,
  MapPin,
  Play,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { CONTINENT_CATALOG } from '../data/continents';
import type { CountryMetadata, CountryOverviewMetrics, RegionFocus } from '../types/atlas';
import { playCorrectChime, playVictoryFanfare, playWrongTone } from '../utils/arcadeAudio';
import {
  buildBorderDetectiveQuestion,
  buildFlagMemoryDeck,
  buildHigherLowerMatchup,
  buildMysteryDetectiveQuestion,
  buildPlanetScienceDeck,
  loadArcadeExtraScores,
  saveArcadeExtraScores,
  type ArcadeExtraHighScores,
  type BorderDetectiveQuestion,
  type DetectiveMode,
  type HigherLowerMatchup,
  type HigherLowerMetric,
  type MemoryCard,
  type MysteryDetectiveQuestion,
  type PlanetScienceQuestion,
} from '../utils/atlasGames';
import { CountryFlag } from './CountryFlag';

const SCOPE_OPTIONS: Array<{ id: RegionFocus; label: string }> = [
  { id: 'global', label: 'Global' },
  ...CONTINENT_CATALOG.map((c) => ({ id: c.id as RegionFocus, label: c.shortLabel })),
];

interface ExtraGamesBaseProps {
  kidMode: boolean;
  defaultRegion: RegionFocus;
  soundEnabled: boolean;
  countries: CountryMetadata[];
  countriesByIso3: Record<string, CountryMetadata>;
  overviewByIso3: Record<string, CountryOverviewMetrics>;
  onExploreCountry: (country: CountryMetadata) => void;
  onClose: () => void;
}

/* ============================================================================
   GAME 3: HIGHER OR LOWER — GLOBAL STAT SHOWDOWN
   ============================================================================ */
export function HigherLowerGameView({
  kidMode,
  defaultRegion,
  soundEnabled,
  countries,
  overviewByIso3,
  onExploreCountry,
  onClose,
}: ExtraGamesBaseProps) {
  const [metric, setMetric] = useState<HigherLowerMetric>(kidMode ? 'area' : 'mixed');
  const [scope, setScope] = useState<RegionFocus>(defaultRegion);
  const [matchup, setMatchup] = useState<HigherLowerMatchup | null>(() =>
    buildHigherLowerMatchup(countries, overviewByIso3, kidMode ? 'area' : 'mixed', defaultRegion)
  );
  const [streak, setStreak] = useState(0);
  const [scores, setScores] = useState<ArcadeExtraHighScores>(() => loadArcadeExtraScores());
  const [revealed, setRevealed] = useState<{ guess: 'higher' | 'lower'; correct: boolean } | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const recentRef = useRef<string[]>([]);

  const startFresh = useCallback(
    (nextMetric: HigherLowerMetric = metric, nextScope: RegionFocus = scope) => {
      recentRef.current = [];
      const first = buildHigherLowerMatchup(countries, overviewByIso3, nextMetric, nextScope);
      if (first) {
        recentRef.current = [first.champion.cca3, first.challenger.cca3];
      }
      setMatchup(first);
      setStreak(0);
      setRevealed(null);
      setGameOver(false);
    },
    [countries, overviewByIso3, metric, scope]
  );

  useEffect(() => {
    if (!matchup && countries.length >= 2) {
      startFresh(metric, scope);
    }
  }, [countries.length, matchup, metric, scope, startFresh]);

  const handleGuess = (guess: 'higher' | 'lower') => {
    if (!matchup || revealed) return;
    const isCorrect =
      matchup.winner === 'tie' ||
      (guess === 'higher' && matchup.winner === 'challenger') ||
      (guess === 'lower' && matchup.winner === 'champion');

    setRevealed({ guess, correct: isCorrect });

    if (isCorrect) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      playCorrectChime(nextStreak, soundEnabled);
      if (nextStreak > scores.higherLowerBestStreak) {
        const updated = { ...scores, higherLowerBestStreak: nextStreak };
        setScores(updated);
        saveArcadeExtraScores(updated);
      }
    } else {
      playWrongTone(soundEnabled);
      setGameOver(true);
    }
  };

  const handleNext = () => {
    if (!matchup) return;
    const nextChamp = matchup.challenger;
    recentRef.current = [...recentRef.current.slice(-10), nextChamp.cca3];
    const next = buildHigherLowerMatchup(
      countries,
      overviewByIso3,
      metric,
      scope,
      nextChamp,
      recentRef.current
    );
    setMatchup(next);
    setRevealed(null);
  };

  return (
    <div className="space-y-4" data-testid="higher-lower-game">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-white/12 bg-slate-50/80 dark:bg-white/[0.04] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'area', label: 'Land Area' },
              { id: 'population', label: 'Population' },
              { id: 'gdp', label: 'Economy (GDP)' },
              { id: 'mixed', label: 'Mixed' },
            ] as Array<{ id: HigherLowerMetric; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMetric(item.id);
                startFresh(item.id, scope);
              }}
              className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                metric === item.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-sky-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs font-bold tabular-nums">
          <span className="text-slate-700 dark:text-slate-200">
            Streak: <strong className="font-mono text-sky-700 dark:text-sky-300">{streak}</strong>
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="flex items-center gap-1 text-amber-700 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            Best: <strong className="font-mono">{scores.higherLowerBestStreak}</strong>
          </span>
        </div>
      </div>

      {/* Region Scope */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SCOPE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setScope(opt.id);
              startFresh(metric, opt.id);
            }}
            className={`h-8 rounded-lg border px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              scope === opt.id
                ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-900 dark:text-sky-200'
                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:border-sky-300'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {!matchup ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] p-6 text-center text-sm text-slate-600 dark:text-slate-300">
          Live metrics for this region are still loading. Try switching to Land Area or Global scope!
        </div>
      ) : (
        <>
          <div className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Comparing {matchup.metricLabel}
          </div>

          {/* Two Country Versus Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Known Champion */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] p-5 text-center">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Reference Country
                </div>
                <div className="mt-3 flex justify-center">
                  <CountryFlag
                    svgUrl={matchup.champion.flagSvg}
                    pngUrl={matchup.champion.flagPng}
                    alt={matchup.champion.flagAlt}
                    iso2={matchup.champion.cca2}
                    size="lg"
                  />
                </div>
                <h3 className="mt-3 font-display text-xl font-extrabold text-slate-950 dark:text-white">
                  {matchup.champion.name}
                </h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {matchup.champion.region} · Capital: {matchup.champion.capital || 'N/A'}
                </p>
              </div>

              <div className="mt-4 rounded-xl bg-slate-50 dark:bg-white/[0.05] px-4 py-3">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {matchup.metricLabel}
                </div>
                <div className="mt-0.5 font-mono text-2xl font-black text-sky-700 dark:text-sky-300 tabular-nums">
                  {matchup.championFormatted}
                </div>
              </div>
            </div>

            {/* Mystery Challenger */}
            <div className="flex flex-col justify-between rounded-2xl border border-sky-300/80 dark:border-sky-400/30 bg-sky-50/40 dark:bg-sky-500/10 p-5 text-center">
              <div>
                <div className="text-xs font-bold text-sky-700 dark:text-sky-300">
                  Challenger Country
                </div>
                <div className="mt-3 flex justify-center">
                  <CountryFlag
                    svgUrl={matchup.challenger.flagSvg}
                    pngUrl={matchup.challenger.flagPng}
                    alt={matchup.challenger.flagAlt}
                    iso2={matchup.challenger.cca2}
                    size="lg"
                  />
                </div>
                <h3 className="mt-3 font-display text-xl font-extrabold text-slate-950 dark:text-white">
                  {matchup.challenger.name}
                </h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {matchup.challenger.region} · Capital: {matchup.challenger.capital || 'N/A'}
                </p>
              </div>

              {!revealed ? (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Is {matchup.challenger.name}&rsquo;s {matchup.metricLabel.toLowerCase()}…
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="hl-higher-btn"
                      onClick={() => handleGuess('higher')}
                      className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      <span>Higher</span>
                    </button>
                    <button
                      type="button"
                      data-testid="hl-lower-btn"
                      onClick={() => handleGuess('lower')}
                      className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-sm font-extrabold text-white shadow-sm hover:bg-rose-700 active:scale-[0.98] transition-all whitespace-nowrap"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      <span>Lower</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-xl bg-white dark:bg-[#0D1628]/80 px-4 py-3 border border-slate-200 dark:border-white/12">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Actual {matchup.metricLabel}
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-2xl font-black tabular-nums ${
                      revealed.correct
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {matchup.challengerFormatted}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Feedback & Continue Bar */}
          {revealed && (
            <div
              className={`rounded-2xl border p-4 ${
                revealed.correct
                  ? 'border-emerald-300 dark:border-emerald-400/35 bg-emerald-50/80 dark:bg-emerald-500/15'
                  : 'border-rose-300 dark:border-rose-400/35 bg-rose-50/80 dark:bg-rose-500/15'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {revealed.correct ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 text-rose-600 dark:text-rose-300 shrink-0" aria-hidden="true" />
                  )}
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-relaxed">
                    <div className="font-bold">
                      {revealed.correct
                        ? `Spot on! Streak is now ${streak}.`
                        : `Run ended at streak ${streak}.`}
                    </div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-200">{matchup.fact}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onExploreCountry(matchup.challenger);
                      onClose();
                    }}
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/20 bg-white dark:bg-white/[0.08] px-3 text-xs font-bold text-slate-800 dark:text-white hover:border-sky-400 whitespace-nowrap"
                  >
                    <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                    <span>View {matchup.challenger.name}</span>
                  </button>

                  {!gameOver ? (
                    <button
                      type="button"
                      data-testid="hl-next-btn"
                      onClick={handleNext}
                      className="flex h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-700 whitespace-nowrap"
                    >
                      <span>Next Matchup</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startFresh()}
                      className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play Again</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ============================================================================
   GAME 4: GEO DETECTIVE (BORDER DETECTIVE + 3-CLUE MYSTERY NATION)
   ============================================================================ */
export function DetectiveGameView({
  defaultRegion,
  soundEnabled,
  countries,
  countriesByIso3,
  onExploreCountry,
  onClose,
}: ExtraGamesBaseProps) {
  const [mode, setMode] = useState<DetectiveMode>('mystery');
  const [scope, setScope] = useState<RegionFocus>(defaultRegion);
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [cluesShown, setCluesShown] = useState(1);
  const [pickedIso3, setPickedIso3] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [scores, setScores] = useState<ArcadeExtraHighScores>(() => loadArcadeExtraScores());
  const recentRef = useRef<string[]>([]);

  const totalRounds = 6;

  const [borderQ, setBorderQ] = useState<BorderDetectiveQuestion | null>(() =>
    buildBorderDetectiveQuestion(countries, countriesByIso3, defaultRegion)
  );
  const [mysteryQ, setMysteryQ] = useState<MysteryDetectiveQuestion | null>(() =>
    buildMysteryDetectiveQuestion(countries, defaultRegion)
  );

  const loadQuestion = useCallback(
    (nextMode: DetectiveMode, nextScope: RegionFocus) => {
      if (nextMode === 'border') {
        const q = buildBorderDetectiveQuestion(
          countries,
          countriesByIso3,
          nextScope,
          recentRef.current
        );
        if (q) recentRef.current = [...recentRef.current.slice(-10), q.target.cca3];
        setBorderQ(q);
      } else {
        const q = buildMysteryDetectiveQuestion(countries, nextScope, recentRef.current);
        if (q) recentRef.current = [...recentRef.current.slice(-10), q.target.cca3];
        setMysteryQ(q);
      }
      setCluesShown(1);
      setPickedIso3(null);
    },
    [countries, countriesByIso3]
  );

  const restart = useCallback(
    (nextMode: DetectiveMode = mode, nextScope: RegionFocus = scope) => {
      recentRef.current = [];
      setRound(1);
      setScore(0);
      setFinished(false);
      loadQuestion(nextMode, nextScope);
    },
    [mode, scope, loadQuestion]
  );

  const activeCorrectIso3 = mode === 'border' ? borderQ?.correctIso3 : mysteryQ?.correctIso3;
  const activeTarget = mode === 'border' ? borderQ?.target : mysteryQ?.target;
  const activeOptions = mode === 'border' ? borderQ?.options ?? [] : mysteryQ?.options ?? [];
  const activeExplanation = mode === 'border' ? borderQ?.explanation : mysteryQ?.explanation;

  const potentialPoints = mode === 'mystery' ? (cluesShown === 1 ? 300 : cluesShown === 2 ? 200 : 100) : 150;

  const handleAnswer = (iso3: string) => {
    if (pickedIso3 !== null || !activeCorrectIso3) return;
    setPickedIso3(iso3);
    const correct = iso3 === activeCorrectIso3;
    if (correct) {
      const nextScore = score + potentialPoints;
      setScore(nextScore);
      playCorrectChime(round, soundEnabled);
      if (nextScore > scores.detectiveBestScore) {
        const updated = { ...scores, detectiveBestScore: nextScore };
        setScores(updated);
        saveArcadeExtraScores(updated);
      }
    } else {
      playWrongTone(soundEnabled);
    }
  };

  const handleAdvance = () => {
    if (round >= totalRounds) {
      setFinished(true);
      playVictoryFanfare(soundEnabled);
      return;
    }
    setRound((r) => r + 1);
    loadQuestion(mode, scope);
  };

  return (
    <div className="space-y-4" data-testid="detective-game">
      {/* Mode & Score Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-white/12 bg-slate-50/80 dark:bg-white/[0.04] px-4 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('mystery');
              restart('mystery', scope);
            }}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
              mode === 'mystery'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>3-Clue Mystery</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('border');
              restart('border', scope);
            }}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
              mode === 'border'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Border Detective</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
          <span className="text-slate-600 dark:text-slate-300">
            Case {Math.min(round, totalRounds)}/{totalRounds}
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-sky-700 dark:text-sky-300">{score} pts</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-amber-700 dark:text-amber-300">Best {scores.detectiveBestScore}</span>
        </div>
      </div>

      {/* Scope Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SCOPE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setScope(opt.id);
              restart(mode, opt.id);
            }}
            className={`h-8 rounded-lg border px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              scope === opt.id
                ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-900 dark:text-sky-200'
                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:border-sky-300'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {finished ? (
        <div className="rounded-2xl border border-amber-300/70 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-500/10 p-6 text-center space-y-3">
          <Trophy className="mx-auto h-10 w-10 text-amber-500" aria-hidden="true" />
          <h3 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white">
            Case File Closed!
          </h3>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
            Final Detective Score: <strong className="font-mono text-sky-700 dark:text-sky-300">{score} pts</strong> · Best: {scores.detectiveBestScore} pts
          </p>
          <button
            type="button"
            onClick={() => restart()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 text-sm font-extrabold text-white hover:bg-sky-700"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Start New 6-Case Mission</span>
          </button>
        </div>
      ) : (
        <>
          {/* Case Prompt */}
          {mode === 'mystery' && mysteryQ && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Mystery Nation Case #{round}
                </span>
                <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  Solve now for +{potentialPoints} pts
                </span>
              </div>

              <div className="space-y-2">
                {mysteryQ.clues.slice(0, cluesShown).map((clue, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    <Lightbulb className="mt-0.5 h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-slate-950 dark:text-white">Clue {i + 1}:</strong> {clue}
                    </span>
                  </div>
                ))}
              </div>

              {cluesShown < 3 && pickedIso3 === null && (
                <button
                  type="button"
                  data-testid="detective-reveal-clue-btn"
                  onClick={() => setCluesShown((c) => Math.min(3, c + 1))}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-400/35 bg-amber-50 dark:bg-amber-500/15 px-3.5 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/25"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reveal Clue {cluesShown + 1} (reduces reward by 100 pts)</span>
                </button>
              )}
            </div>
          )}

          {mode === 'border' && borderQ && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] p-5 text-center space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                Which country shares a direct land border with…
              </div>
              <div className="flex items-center justify-center gap-3">
                <CountryFlag
                  svgUrl={borderQ.target.flagSvg}
                  pngUrl={borderQ.target.flagPng}
                  alt={borderQ.target.flagAlt}
                  iso2={borderQ.target.cca2}
                  size="md"
                />
                <h3 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                  {borderQ.target.name}
                </h3>
              </div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Region: {borderQ.target.africaSubregion ?? borderQ.target.subregion ?? borderQ.target.region} · {borderQ.target.borders.length} total land borders
              </p>
            </div>
          )}

          {/* 4 Choices */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {activeOptions.map((opt, idx) => {
              const isCorrect = opt.cca3 === activeCorrectIso3;
              const isPicked = pickedIso3 === opt.cca3;
              let style =
                'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white hover:border-sky-400 hover:bg-sky-50/60 dark:hover:bg-sky-500/15';
              if (pickedIso3 !== null) {
                if (isCorrect) {
                  style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-100';
                } else if (isPicked) {
                  style = 'border-rose-500 bg-rose-50 dark:bg-rose-500/20 text-rose-950 dark:text-rose-100';
                } else {
                  style = 'border-slate-200/70 dark:border-white/8 opacity-55';
                }
              }
              return (
                <button
                  key={opt.cca3}
                  type="button"
                  data-testid={`detective-option-${idx}`}
                  disabled={pickedIso3 !== null}
                  onClick={() => handleAnswer(opt.cca3)}
                  className={`flex min-h-[54px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all ${style}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <CountryFlag
                      svgUrl={opt.flagSvg}
                      pngUrl={opt.flagPng}
                      alt={opt.flagAlt}
                      iso2={opt.cca2}
                      size="xs"
                    />
                    <span className="truncate text-sm font-bold">{opt.name}</span>
                  </span>
                  {pickedIso3 !== null && isCorrect && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                  )}
                  {pickedIso3 !== null && isPicked && !isCorrect && (
                    <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-300 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {pickedIso3 !== null && activeExplanation && activeTarget && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.04] p-4">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex-1 min-w-[200px]">
                {activeExplanation}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onExploreCountry(activeTarget);
                    onClose();
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/20 bg-white dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-800 dark:text-white whitespace-nowrap"
                >
                  <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                  <span>Explore on Globe</span>
                </button>
                <button
                  type="button"
                  onClick={handleAdvance}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-700 whitespace-nowrap"
                >
                  <span>{round >= totalRounds ? 'See Results' : 'Next Case'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ============================================================================
   GAME 5: FLAG MEMORY MATCH + PLANET SCIENCE CHALLENGE
   ============================================================================ */
export function MemoryScienceGameView({
  kidMode,
  defaultRegion,
  soundEnabled,
  countries,
  onExploreCountry,
  onClose,
}: ExtraGamesBaseProps) {
  const [subMode, setSubMode] = useState<'memory' | 'science'>('memory');
  const [pairCount, setPairCount] = useState<6 | 8>(kidMode ? 6 : 8);
  const [scope, setScope] = useState<RegionFocus>(defaultRegion);
  const [deck, setDeck] = useState<MemoryCard[]>(() =>
    buildFlagMemoryDeck(countries, defaultRegion, kidMode ? 6 : 8)
  );
  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [matchedIso3, setMatchedIso3] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [scores, setScores] = useState<ArcadeExtraHighScores>(() => loadArcadeExtraScores());
  const flipTimerRef = useRef<number | null>(null);

  // Planet Science quiz state
  const [scienceDeck, setScienceDeck] = useState<PlanetScienceQuestion[]>(() =>
    buildPlanetScienceDeck(kidMode, 8)
  );
  const [scienceIdx, setScienceIdx] = useState(0);
  const [sciencePicked, setSciencePicked] = useState<number | null>(null);
  const [scienceScore, setScienceScore] = useState(0);
  const [scienceDone, setScienceDone] = useState(false);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  const resetMemory = useCallback(
    (nextPairs: 6 | 8 = pairCount, nextScope: RegionFocus = scope) => {
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
      setDeck(buildFlagMemoryDeck(countries, nextScope, nextPairs));
      setFlippedIds([]);
      setMatchedIso3([]);
      setMoves(0);
      setLocked(false);
    },
    [countries, pairCount, scope]
  );

  const resetScience = useCallback(() => {
    setScienceDeck(buildPlanetScienceDeck(kidMode, 8));
    setScienceIdx(0);
    setSciencePicked(null);
    setScienceScore(0);
    setScienceDone(false);
  }, [kidMode]);

  const handleCardFlip = (card: MemoryCard) => {
    if (locked || flippedIds.includes(card.id) || matchedIso3.includes(card.pairIso3)) return;
    const nextFlipped = [...flippedIds, card.id];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const first = deck.find((c) => c.id === nextFlipped[0]);
      const second = deck.find((c) => c.id === nextFlipped[1]);
      if (first && second && first.pairIso3 === second.pairIso3) {
        const nextMatched = [...matchedIso3, first.pairIso3];
        setMatchedIso3(nextMatched);
        setFlippedIds([]);
        playCorrectChime(nextMatched.length, soundEnabled);
        if (nextMatched.length === deck.length / 2) {
          playVictoryFanfare(soundEnabled);
          const key = pairCount === 6 ? 'memoryBestMoves6' : 'memoryBestMoves8';
          const prevBest = scores[key];
          if (prevBest === null || nextMoves < prevBest) {
            const updated = { ...scores, [key]: nextMoves };
            setScores(updated);
            saveArcadeExtraScores(updated);
          }
        }
      } else {
        setLocked(true);
        playWrongTone(soundEnabled);
        flipTimerRef.current = window.setTimeout(() => {
          setFlippedIds([]);
          setLocked(false);
        }, 780);
      }
    }
  };

  const memoryWon = deck.length > 0 && matchedIso3.length === deck.length / 2;
  const matchedCountries = useMemo(() => {
    const seen = new Set<string>();
    return deck
      .filter((c) => {
        if (seen.has(c.pairIso3)) return false;
        seen.add(c.pairIso3);
        return true;
      })
      .map((c) => c.country);
  }, [deck]);

  const currentSciQ = scienceDeck[scienceIdx] ?? null;

  const handleSciencePick = (idx: number) => {
    if (sciencePicked !== null || !currentSciQ) return;
    setSciencePicked(idx);
    if (idx === currentSciQ.correctIndex) {
      const nextScore = scienceScore + 100;
      setScienceScore(nextScore);
      playCorrectChime(scienceIdx + 1, soundEnabled);
      if (nextScore > scores.scienceBestScore) {
        const updated = { ...scores, scienceBestScore: nextScore };
        setScores(updated);
        saveArcadeExtraScores(updated);
      }
    } else {
      playWrongTone(soundEnabled);
    }
  };

  const handleScienceNext = () => {
    if (scienceIdx + 1 >= scienceDeck.length) {
      setScienceDone(true);
      playVictoryFanfare(soundEnabled);
      return;
    }
    setScienceIdx((i) => i + 1);
    setSciencePicked(null);
  };

  return (
    <div className="space-y-4" data-testid="memory-science-game">
      {/* Sub-mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-white/12 bg-slate-50/80 dark:bg-white/[0.04] px-4 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubMode('memory')}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
              subMode === 'memory'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Flag Memory Match</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('science')}
            className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
              subMode === 'science'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-200'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Planet Science Quiz</span>
          </button>
        </div>

        {subMode === 'memory' ? (
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
            <span className="text-slate-700 dark:text-slate-200">
              Pairs: {matchedIso3.length}/{deck.length / 2}
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-sky-700 dark:text-sky-300">Moves: {moves}</span>
            <button
              type="button"
              onClick={() => resetMemory()}
              className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-400"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Shuffle</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
            <span className="text-slate-600 dark:text-slate-300">
              Q {Math.min(scienceIdx + 1, scienceDeck.length)}/{scienceDeck.length}
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="font-mono text-emerald-700 dark:text-emerald-300">{scienceScore} pts</span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-amber-700 dark:text-amber-300">Best {scores.scienceBestScore}</span>
          </div>
        )}
      </div>

      {subMode === 'memory' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setScope(opt.id);
                    resetMemory(pairCount, opt.id);
                  }}
                  className={`h-8 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap ${
                    scope === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {([6, 8] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setPairCount(n);
                    resetMemory(n, scope);
                  }}
                  className={`h-8 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap ${
                    pairCount === n
                      ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-900 dark:text-sky-200'
                      : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {n} Pairs
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Match each country&rsquo;s <strong>Flag</strong> card with its matching <strong>Country &amp; Capital</strong> card!
          </p>

          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {deck.map((card, idx) => {
              const isMatched = matchedIso3.includes(card.pairIso3);
              const isFaceUp = isMatched || flippedIds.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`memory-card-${idx}`}
                  onClick={() => handleCardFlip(card)}
                  aria-label={isFaceUp ? `${card.country.name} ${card.kind}` : `Hidden card ${idx + 1}`}
                  className={`flex min-h-[88px] flex-col items-center justify-center rounded-xl border p-2.5 text-center transition-all ${
                    isMatched
                      ? 'border-emerald-400 bg-emerald-50/90 dark:bg-emerald-500/15'
                      : isFaceUp
                        ? 'border-sky-500 bg-white dark:bg-[#111D35] shadow-sm'
                        : 'border-slate-200 dark:border-white/12 bg-slate-100 dark:bg-white/[0.06] hover:border-sky-400'
                  }`}
                >
                  {!isFaceUp ? (
                    <span className="flex flex-col items-center gap-1 text-slate-500 dark:text-slate-400">
                      <Sparkles className="h-4 w-4 text-sky-500" aria-hidden="true" />
                      <span className="font-mono text-[11px] font-bold">#{idx + 1}</span>
                    </span>
                  ) : card.kind === 'flag' ? (
                    <div className="flex flex-col items-center gap-1">
                      <CountryFlag
                        svgUrl={card.country.flagSvg}
                        pngUrl={card.country.flagPng}
                        alt={card.country.flagAlt}
                        iso2={card.country.cca2}
                        size="md"
                      />
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Flag
                      </span>
                    </div>
                  ) : (
                    <div className="min-w-0 w-full">
                      <div className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight line-clamp-2">
                        {card.country.name}
                      </div>
                      <div className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {card.country.capital || card.country.region}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {memoryWon && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-400/35 bg-emerald-50/80 dark:bg-emerald-500/15 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
                  <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
                  <span>All {pairCount} pairs matched in {moves} moves!</span>
                </div>
                <button
                  type="button"
                  onClick={() => resetMemory()}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play Again</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchedCountries.map((c) => (
                  <button
                    key={c.cca3}
                    type="button"
                    onClick={() => {
                      onExploreCountry(c);
                      onClose();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-white dark:bg-white/[0.06] px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <CountryFlag svgUrl={c.flagSvg} pngUrl={c.flagPng} alt={c.flagAlt} iso2={c.cca2} size="xs" />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {subMode === 'science' && (
        <>
          {scienceDone ? (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-500/10 p-6 text-center space-y-3">
              <Trophy className="mx-auto h-10 w-10 text-amber-500" aria-hidden="true" />
              <h3 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                Planet Science Lab Complete!
              </h3>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                Score: <strong className="font-mono text-emerald-700 dark:text-emerald-300">{scienceScore} / {scienceDeck.length * 100} pts</strong> · Best: {scores.scienceBestScore} pts
              </p>
              <button
                type="button"
                onClick={resetScience}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-extrabold text-white hover:bg-emerald-700"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Play New Science Quiz</span>
              </button>
            </div>
          ) : (
            currentSciQ && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] p-5">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    Planet Lab Topic · {currentSciQ.topic}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-extrabold text-slate-950 dark:text-white leading-snug">
                    {currentSciQ.question}
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {currentSciQ.options.map((opt, idx) => {
                    const isCorrect = idx === currentSciQ.correctIndex;
                    const isPicked = sciencePicked === idx;
                    let style =
                      'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white hover:border-emerald-400';
                    if (sciencePicked !== null) {
                      if (isCorrect) {
                        style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-100';
                      } else if (isPicked) {
                        style = 'border-rose-500 bg-rose-50 dark:bg-rose-500/20 text-rose-950 dark:text-rose-100';
                      } else {
                        style = 'border-slate-200/70 dark:border-white/8 opacity-55';
                      }
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={sciencePicked !== null}
                        onClick={() => handleSciencePick(idx)}
                        className={`flex min-h-[52px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-bold transition-all ${style}`}
                      >
                        <span>{opt}</span>
                        {sciencePicked !== null && isCorrect && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                        )}
                        {sciencePicked !== null && isPicked && !isCorrect && (
                          <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-300 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {sciencePicked !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.04] p-4">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex-1 min-w-[200px]">
                      {currentSciQ.explanation}
                    </p>
                    <button
                      type="button"
                      onClick={handleScienceNext}
                      className="flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 whitespace-nowrap"
                    >
                      <span>{scienceIdx + 1 >= scienceDeck.length ? 'Finish Quiz' : 'Next Question'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}

export const EXTRA_GAME_ICONS = {
  higherLower: Scale,
  detective: Search,
  memoryScience: Grid2x2,
};
