import type { CountryMetadata, RegionFocus } from '../types/atlas';
import { matchesRegionFocus } from './atlasMath';

export type SprintGameMode = 'flags' | 'capitals' | 'mixed';
export type SprintDurationOption = 30 | 60 | 0; // 0 = Relaxed (no timer, 10 questions)
export type SprintPromptType = 'flag-to-country' | 'capital-to-country' | 'country-to-capital';

export interface SprintQuestion {
  id: string;
  target: CountryMetadata;
  promptType: SprintPromptType;
  options: CountryMetadata[];
  correctIso3: string;
}

export interface SprintScoreState {
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  answeredCount: number;
  multiplier: 1 | 2 | 3;
}

export interface SprintAnswerOutcome {
  nextState: SprintScoreState;
  pointsAwarded: number;
  timeBonusSeconds: number;
}

export interface SprintHighScoreRecord {
  bestScore: number;
  bestStreak: number;
  gamesPlayed: number;
  lastPlayedIso: string;
}

export interface SprintRankBadge {
  title: string;
  stars: 1 | 2 | 3;
  tone: 'amber' | 'cyan' | 'emerald' | 'violet';
  subtitle: string;
}

export const INITIAL_SPRINT_SCORE_STATE: SprintScoreState = {
  score: 0,
  streak: 0,
  bestStreak: 0,
  correctCount: 0,
  wrongCount: 0,
  skippedCount: 0,
  answeredCount: 0,
  multiplier: 1,
};

export const RELAXED_QUESTION_LIMIT = 10;
const SPRINT_STORAGE_KEY = 'lefatshe:sprint-best:v1';

function hasUsableCapital(country: CountryMetadata): boolean {
  const cap = (country.capital || '').trim();
  if (!cap) return false;
  const lower = cap.toLowerCase();
  return lower !== 'n/a' && lower !== 'none' && lower !== 'unknown' && lower !== '—' && lower !== '-';
}

function hasUsableFlag(country: CountryMetadata): boolean {
  return Boolean((country.flagSvg || country.flagPng || '').trim());
}

/**
 * Filters countries down to playable Flag & Capital Sprint candidates for a given region scope.
 * Falls back to all eligible global countries if the requested scope has fewer than 4 nations.
 */
export function getEligibleSprintCountries(
  countries: CountryMetadata[],
  scope: RegionFocus
): CountryMetadata[] {
  const allEligible = countries.filter(
    (c) => Boolean(c.cca3 && c.name) && hasUsableCapital(c) && hasUsableFlag(c)
  );
  if (scope === 'global') return allEligible;

  const scoped = allEligible.filter((c) => matchesRegionFocus(c, scope, 'All'));
  return scoped.length >= 4 ? scoped : allEligible;
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a single 4-option multiple-choice Flag & Capital Sprint question.
 * Prefers distractors from the same continent when available so rounds feel engaging and fair.
 */
export function generateSprintQuestion(
  eligibleCountries: CountryMetadata[],
  mode: SprintGameMode,
  recentIso3s: string[],
  questionIndex: number,
  rng: () => number = Math.random
): SprintQuestion | null {
  if (eligibleCountries.length < 4) return null;

  const recentSet = new Set(recentIso3s);
  const freshPool = eligibleCountries.filter((c) => !recentSet.has(c.cca3));
  const targetPool = freshPool.length > 0 ? freshPool : eligibleCountries;

  const target = targetPool[Math.floor(rng() * targetPool.length)];

  let promptType: SprintPromptType;
  if (mode === 'flags') {
    promptType = 'flag-to-country';
  } else if (mode === 'capitals') {
    promptType = questionIndex % 2 === 0 ? 'capital-to-country' : 'country-to-capital';
  } else {
    const cycle: SprintPromptType[] = [
      'flag-to-country',
      'capital-to-country',
      'country-to-capital',
    ];
    promptType = cycle[questionIndex % cycle.length];
  }

  const sameContinent = eligibleCountries.filter(
    (c) =>
      c.cca3 !== target.cca3 &&
      c.capital.toLowerCase() !== target.capital.toLowerCase() &&
      c.region === target.region
  );
  const otherContinents = eligibleCountries.filter(
    (c) =>
      c.cca3 !== target.cca3 &&
      c.capital.toLowerCase() !== target.capital.toLowerCase() &&
      c.region !== target.region
  );

  const distractorCandidates = [
    ...shuffleWithRng(sameContinent, rng),
    ...shuffleWithRng(otherContinents, rng),
  ];

  const distractors: CountryMetadata[] = [];
  const usedCapitals = new Set<string>([target.capital.toLowerCase()]);
  for (const cand of distractorCandidates) {
    if (distractors.length >= 3) break;
    const capKey = cand.capital.toLowerCase();
    if (usedCapitals.has(capKey)) continue;
    usedCapitals.add(capKey);
    distractors.push(cand);
  }

  if (distractors.length < 3) return null;

  const options = shuffleWithRng([target, ...distractors], rng);

  return {
    id: `${questionIndex}-${target.cca3}-${promptType}`,
    target,
    promptType,
    options,
    correctIso3: target.cca3,
  };
}

export function getStreakMultiplier(streak: number): 1 | 2 | 3 {
  if (streak >= 5) return 3;
  if (streak >= 3) return 2;
  return 1;
}

/**
 * Evaluates an answer and returns updated score state, points earned, and streak time bonus.
 */
export function evaluateSprintAnswer(
  state: SprintScoreState,
  isCorrect: boolean
): SprintAnswerOutcome {
  if (isCorrect) {
    const nextStreak = state.streak + 1;
    const nextMultiplier = getStreakMultiplier(nextStreak);
    const streakBonus = nextStreak >= 3 ? 25 : 0;
    const pointsAwarded = 100 * nextMultiplier + streakBonus;
    const timeBonusSeconds = nextStreak > 0 && nextStreak % 3 === 0 ? 2 : 0;

    return {
      pointsAwarded,
      timeBonusSeconds,
      nextState: {
        score: state.score + pointsAwarded,
        streak: nextStreak,
        bestStreak: Math.max(state.bestStreak, nextStreak),
        correctCount: state.correctCount + 1,
        wrongCount: state.wrongCount,
        skippedCount: state.skippedCount,
        answeredCount: state.answeredCount + 1,
        multiplier: nextMultiplier,
      },
    };
  }

  return {
    pointsAwarded: 0,
    timeBonusSeconds: 0,
    nextState: {
      score: state.score,
      streak: 0,
      bestStreak: state.bestStreak,
      correctCount: state.correctCount,
      wrongCount: state.wrongCount + 1,
      skippedCount: state.skippedCount,
      answeredCount: state.answeredCount + 1,
      multiplier: 1,
    },
  };
}

export function applySprintSkip(state: SprintScoreState): SprintScoreState {
  return {
    ...state,
    streak: 0,
    multiplier: 1,
    skippedCount: state.skippedCount + 1,
  };
}

export function computeSprintAccuracy(state: SprintScoreState): number {
  if (state.answeredCount <= 0) return 0;
  return Math.round((state.correctCount / state.answeredCount) * 100);
}

export function getSprintRankBadge(score: number, accuracyPct: number): SprintRankBadge {
  if (score >= 1600 && accuracyPct >= 80) {
    return {
      title: 'World Legend',
      stars: 3,
      tone: 'amber',
      subtitle: 'Unstoppable geography mastery across the globe!',
    };
  }
  if (score >= 900 || (score >= 600 && accuracyPct >= 75)) {
    return {
      title: 'Capital Champion',
      stars: 3,
      tone: 'emerald',
      subtitle: 'Blazing reflexes and sharp global memory!',
    };
  }
  if (score >= 400) {
    return {
      title: 'Flag Captain',
      stars: 2,
      tone: 'cyan',
      subtitle: 'Great run! Build a 3x streak to climb higher.',
    };
  }
  return {
    title: 'Atlas Scout',
    stars: 1,
    tone: 'violet',
    subtitle: 'Awesome start — every round unlocks more world knowledge!',
  };
}

export function buildSprintStorageKey(
  mode: SprintGameMode,
  scope: RegionFocus,
  duration: SprintDurationOption
): string {
  return `${mode}:${scope}:${duration}`;
}

export function loadSprintHighScores(): Record<string, SprintHighScoreRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SPRINT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SprintHighScoreRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSprintHighScore(
  bucketKey: string,
  score: number,
  bestStreak: number
): { record: SprintHighScoreRecord; isNewBest: boolean } {
  const all = loadSprintHighScores();
  const prev = all[bucketKey];
  const isNewBest = !prev || score > prev.bestScore;
  const record: SprintHighScoreRecord = {
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    bestStreak: Math.max(prev?.bestStreak ?? 0, bestStreak),
    gamesPlayed: (prev?.gamesPlayed ?? 0) + 1,
    lastPlayedIso: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        SPRINT_STORAGE_KEY,
        JSON.stringify({
          ...all,
          [bucketKey]: record,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  return { record, isNewBest };
}
