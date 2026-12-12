import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Binoculars,
  BookOpen,
  Brain,
  Calculator,
  Check,
  CheckCircle2,
  CloudRain,
  Compass,
  Droplets,
  FileBarChart2,
  Flag,
  FlaskConical,
  Gamepad2,
  Globe2,
  GraduationCap,
  Landmark,
  Languages,
  Leaf,
  MapPin,
  MessageCircleHeart,
  Moon,
  RotateCcw,
  Ruler,
  Shirt,
  Shuffle,
  Snowflake,
  Sparkles,
  Stamp,
  Star,
  Sun,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  CountryDossierData,
  CountryMetadata,
  CountryOverviewMetrics,
} from '../types/atlas';
import {
  buildCountrySubjectLessons,
  buildKidCountryMiniQuiz,
  buildKidCountryProfile,
  type CountrySubjectId,
  type KidPackingItem,
} from '../utils/kidMode';
import {
  computeLocalSolarClock,
  evaluateClimateZoneByLatitude,
  type LearningDepth,
  type PlanetLabTab,
} from '../utils/kidPlanetLab';
import { openInAppLink } from '../utils/inAppWindowBus';
import { drawerSlideVariants } from '../utils/motionPresets';
import { selectPreferredFemaleVoice } from '../utils/speechVoice';
import { CountryFlag } from './CountryFlag';

type KidCardTab = 'discover' | 'subjects' | 'compare' | 'explore';

interface KidCountryCardProps {
  country: CountryMetadata;
  overview?: CountryOverviewMetrics;
  dossier?: CountryDossierData | null;
  countriesByIso3: Record<string, CountryMetadata>;
  isNewStamp: boolean;
  totalStamps: number;
  hasQuizStar?: boolean;
  learningDepth?: LearningDepth;
  onChangeLearningDepth?: (depth: LearningDepth) => void;
  onEarnQuizStar?: (iso3: string) => void;
  onOpenPlanetLab?: (tab?: PlanetLabTab) => void;
  onOpenFullDossier?: () => void;
  onSelectNeighbor: (country: CountryMetadata) => void;
  onSpinAnother: () => void;
  onOpenSprint: () => void;
  onOpenTrivia: () => void;
  onOpenArcade?: () => void;
  onClose: () => void;
}

function PackingGearIcon({ icon }: { icon: KidPackingItem['icon'] }) {
  switch (icon) {
    case 'sun':
      return <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />;
    case 'rain':
      return <CloudRain className="h-4 w-4 text-sky-500" aria-hidden="true" />;
    case 'snow':
      return <Snowflake className="h-4 w-4 text-cyan-500" aria-hidden="true" />;
    case 'jacket':
      return <Shirt className="h-4 w-4 text-indigo-500" aria-hidden="true" />;
    case 'water':
      return <Droplets className="h-4 w-4 text-teal-500" aria-hidden="true" />;
    default:
      return <Binoculars className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
  }
}

function SubjectIcon({ id }: { id: CountrySubjectId }) {
  switch (id) {
    case 'geography':
      return <Compass className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />;
    case 'climate':
      return <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />;
    case 'history':
      return <Landmark className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />;
    case 'economy':
      return <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
    case 'math-scale':
      return <Calculator className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />;
    default:
      return <Languages className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />;
  }
}

const DEPTH_OPTIONS: Array<{ id: LearningDepth; label: string }> = [
  { id: 'young', label: 'Young' },
  { id: 'student', label: 'Student' },
  { id: 'researcher', label: 'Researcher' },
];

/**
 * Interactive Multi-Subject Field-Guide Country Card shown in Kid & Learning Mode.
 * Scales cleanly across Young Explorer, Student, and Researcher depths with
 * 6 globe-related subject lessons, voice narration, mini-quiz, scale/density meters,
 * explorer backpack checklist, Planet Lab links, and one-tap switch to Full Research Dossier.
 */
export function KidCountryCard({
  country,
  overview,
  dossier,
  countriesByIso3,
  isNewStamp,
  totalStamps,
  hasQuizStar = false,
  learningDepth = 'young',
  onChangeLearningDepth,
  onEarnQuizStar,
  onOpenPlanetLab,
  onOpenFullDossier,
  onSelectNeighbor,
  onSpinAnother,
  onOpenSprint,
  onOpenTrivia,
  onOpenArcade,
  onClose,
}: KidCountryCardProps) {
  const [activeTab, setActiveTab] = useState<KidCardTab>('discover');
  const [activeSubjectId, setActiveSubjectId] = useState<CountrySubjectId>('geography');
  const [speaking, setSpeaking] = useState(false);
  const [selectedQuizIdx, setSelectedQuizIdx] = useState<number | null>(null);
  const [packedIds, setPackedIds] = useState<Record<string, boolean>>({});
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  const weatherTemp = dossier?.weather?.temperatureC ?? null;
  const weatherCode = dossier?.weather?.weatherCode ?? null;

  const profile = useMemo(
    () => buildKidCountryProfile(country, overview, weatherTemp, weatherCode),
    [country, overview, weatherTemp, weatherCode]
  );

  const subjectLessons = useMemo(
    () =>
      buildCountrySubjectLessons(
        country,
        overview,
        weatherTemp,
        weatherCode,
        learningDepth,
        dossier?.wikipedia?.extract ?? null
      ),
    [country, overview, weatherTemp, weatherCode, learningDepth, dossier?.wikipedia?.extract]
  );

  const activeSubject = useMemo(
    () => subjectLessons.find((lesson) => lesson.id === activeSubjectId) ?? subjectLessons[0],
    [subjectLessons, activeSubjectId]
  );

  const planetPlace = useMemo(() => {
    const lat = country.latlng?.[0] ?? 0;
    const lon = country.latlng?.[1] ?? 0;
    const climate = evaluateClimateZoneByLatitude(lat);
    const localClock = computeLocalSolarClock(lon);
    const geographyType =
      !country.landlocked && country.borders.length === 0
        ? 'Ocean Island'
        : country.landlocked
          ? 'Inland Nation'
          : 'Ocean Coast';
    return { climate, localClock, geographyType };
  }, [country.latlng, country.landlocked, country.borders.length]);

  const populationDensity = useMemo(() => {
    const pop = overview?.population?.value ?? null;
    if (!pop || !country.areaKm2 || country.areaKm2 <= 0) return null;
    return pop / country.areaKm2;
  }, [overview?.population?.value, country.areaKm2]);

  const miniQuiz = useMemo(
    () => buildKidCountryMiniQuiz(country, countriesByIso3),
    [country, countriesByIso3]
  );

  const neighbors = useMemo(
    () =>
      country.borders
        .map((iso3) => countriesByIso3[iso3])
        .filter((c): c is CountryMetadata => Boolean(c))
        .slice(0, 8),
    [country.borders, countriesByIso3]
  );

  const speechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  useEffect(() => {
    if (!speechSupported) return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      voicesRef.current = synth.getVoices();
    };
    syncVoices();
    synth.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [speechSupported]);

  useEffect(() => {
    setSpeaking(false);
    setSelectedQuizIdx(null);
    setPackedIds({});
    setActiveTab('discover');
    return () => {
      if (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined') {
        window.speechSynthesis.cancel();
      }
    };
  }, [country.cca3]);

  const handleToggleSpeech = () => {
    if (!speechSupported) return;
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    const script =
      activeTab === 'subjects' && activeSubject
        ? `${country.name}, ${activeSubject.label}. ${activeSubject.summary} ${activeSubject.formulaOrInsight}`
        : profile.readAloudScript;
    const utterance = new SpeechSynthesisUtterance(script);
    const availableVoices = voicesRef.current.length > 0 ? voicesRef.current : synth.getVoices();
    const femaleVoice = selectPreferredFemaleVoice(availableVoices, 'en');
    if (femaleVoice) {
      utterance.voice = femaleVoice;
      utterance.lang = femaleVoice.lang || 'en-US';
    } else {
      utterance.lang = 'en-US';
    }
    utterance.rate = learningDepth === 'young' ? 0.94 : 1.0;
    utterance.pitch = 1.04;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  };

  const handleChooseQuizOption = (idx: number) => {
    setSelectedQuizIdx(idx);
    if (idx === miniQuiz.correctIndex) {
      onEarnQuizStar?.(country.cca3);
    }
  };

  const togglePacked = (id: string) => {
    setPackedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const quizCorrect = selectedQuizIdx === miniQuiz.correctIndex;
  const quizWrong = selectedQuizIdx !== null && selectedQuizIdx !== miniQuiz.correctIndex;
  const packedCount = profile.packingItems.filter((item) => packedIds[item.id]).length;

  return (
    <motion.aside
      key={country.cca3}
      variants={drawerSlideVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      aria-label={`${country.name} Kid Explorer Card`}
      data-testid="kid-country-card"
      className="fixed inset-y-0 right-0 z-40 flex w-[min(100vw,480px)] flex-col overflow-hidden border-l border-slate-200/90 dark:border-white/12 bg-[#FFFDF8] dark:bg-[#0D1628] shadow-2xl"
    >
      {/* Subtle sunlit top storybook rule */}
      <div
        className="h-1 w-full shrink-0 bg-gradient-to-r from-amber-400 via-sky-500 to-emerald-500"
        aria-hidden="true"
      />

      {/* Editorial Country Hero Header */}
      <div className="border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#111D35]/95 px-5 pt-4 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-1.5 shadow-sm shrink-0">
              <CountryFlag
                svgUrl={country.flagSvg}
                pngUrl={country.flagPng}
                alt={country.flagAlt}
                iso2={country.cca2}
                size="lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
                <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {country.africaSubregion ?? country.subregion ?? country.region}
                </span>
                {typeof weatherTemp === 'number' && Number.isFinite(weatherTemp) && (
                  <>
                    <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                      {Math.round(weatherTemp)}°C
                    </span>
                  </>
                )}
              </div>

              <h2 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                {country.name}
              </h2>

              <div className="mt-1 flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                <span className="truncate">Capital: {country.capital || 'Heartland'}</span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="shrink-0 text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                  Stamp #{totalStamps}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close storybook country card"
            data-testid="kid-card-close-btn"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Celebratory New Stamp Banner */}
        {isNewStamp && (
          <div
            data-testid="kid-new-stamp-badge"
            className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300/80 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200"
          >
            <Stamp className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true" />
            <span>New Passport Stamp collected for {country.name}!</span>
          </div>
        )}

        {/* Audience Depth Lens + Primary Voice Read-Aloud */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {onChangeLearningDepth ? (
            <div
              role="group"
              aria-label="Learning depth"
              className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-0.5"
            >
              {DEPTH_OPTIONS.map((opt) => {
                const active = learningDepth === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`kid-card-depth-${opt.id}`}
                    onClick={() => onChangeLearningDepth(opt.id)}
                    aria-pressed={active}
                    className={`h-8 rounded-lg px-2.5 text-[11px] font-bold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-sky-500/25 text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="truncate">{profile.wonderLabel}</span>
            </div>
          )}

          {speechSupported && (
            <button
              type="button"
              data-testid="kid-read-aloud-btn"
              onClick={handleToggleSpeech}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap ${
                speaking
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-sky-600 text-white hover:bg-sky-700'
              }`}
            >
              {speaking ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop Reading</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activeTab === 'subjects' ? 'Read Lesson' : 'Read Aloud'}</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Progressive Disclosure Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Country discovery sections"
          className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] p-1"
        >
          {(
            [
              { id: 'discover', label: 'Discover' },
              { id: 'subjects', label: 'Subjects' },
              { id: 'compare', label: 'Size & Pack' },
              { id: 'explore', label: 'Explore' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`kid-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`h-9 rounded-lg px-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-sky-500/20 text-slate-950 dark:text-white shadow-sm ring-1 ring-slate-200/80 dark:ring-sky-400/40'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 atlas-scroll">
        {activeTab === 'discover' && (
          <>
            {/* Super Fun Fact Editorial Spotlight */}
            <section className="rounded-2xl border border-amber-200/90 dark:border-amber-400/25 bg-amber-50/75 dark:bg-amber-500/10 p-4">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                <span className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Did You Know?</span>
                </span>
                <span className="truncate font-semibold text-amber-700/90 dark:text-amber-200/90">
                  {profile.wonderLabel}
                </span>
              </div>
              <p className="mt-2 text-[14.5px] font-medium leading-relaxed text-slate-900 dark:text-amber-50">
                {profile.funFact}
              </p>
            </section>

            {/* Quick Jump to 6-Subject Classroom */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-sky-300">
                  <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Learn by Subject</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('subjects')}
                  className="text-xs font-bold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap"
                >
                  Open All 6 →
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {subjectLessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      setActiveSubjectId(lesson.id);
                      setActiveTab('subjects');
                    }}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.03] px-2.5 py-2 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-sky-400 hover:bg-sky-50/60 dark:hover:bg-sky-500/15 transition-colors"
                  >
                    <SubjectIcon id={lesson.id} />
                    <span className="truncate">{lesson.shortLabel}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Where on Planet Earth? */}
            <section
              data-testid="kid-planet-context"
              className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                  <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Where on Planet Earth?</span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  {planetPlace.localClock.isDaytime ? (
                    <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                  )}
                  {planetPlace.localClock.formattedTime} · {planetPlace.localClock.phaseLabel}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 dark:border-white/10 pt-3 text-xs">
                <div>
                  <div className="font-medium text-slate-500 dark:text-slate-400">Hemisphere</div>
                  <div className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {planetPlace.climate.hemisphere}
                  </div>
                </div>
                <div>
                  <div className="font-medium text-slate-500 dark:text-slate-400">Climate Zone</div>
                  <div className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {planetPlace.climate.shortLabel} · {planetPlace.geographyType}
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                {planetPlace.climate.equatorRelationText}
              </p>
            </section>

            {/* Say Hello! + Wildlife & Nature */}
            <div className="grid grid-cols-1 gap-3">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                    <MessageCircleHeart className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Say Hello in {profile.greetingLanguage}</span>
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-slate-950 dark:text-white">
                    {profile.greeting}
                  </div>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300">
                  <Languages className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <Leaf className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Nature &amp; Wildlife</span>
                </div>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                  {profile.wildlifeOrNature}
                </p>
              </div>
            </div>

            {/* Interactive Country Mini-Quiz */}
            <section
              data-testid="kid-mini-quiz"
              className="rounded-2xl border border-sky-200/90 dark:border-sky-400/25 bg-sky-50/60 dark:bg-sky-500/10 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-800 dark:text-sky-300">
                  <Star className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
                  <span>Quick Explorer Check</span>
                </div>
                {(hasQuizStar || quizCorrect) && (
                  <span
                    data-testid="kid-quiz-star-earned"
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Star Earned
                  </span>
                )}
              </div>

              <p className="mt-2 text-sm font-bold text-slate-950 dark:text-white">
                {miniQuiz.question}
              </p>

              <div className="mt-3 space-y-2">
                {miniQuiz.options.map((opt, idx) => {
                  const isPicked = selectedQuizIdx === idx;
                  const isCorrectOpt = idx === miniQuiz.correctIndex;
                  const showRight = isPicked && isCorrectOpt;
                  const showTryAgain = isPicked && !isCorrectOpt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      data-testid={`kid-quiz-option-${idx}`}
                      onClick={() => handleChooseQuizOption(idx)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-sm font-bold transition-all active:scale-[0.99] ${
                        showRight
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-100'
                          : showTryAgain
                            ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/20 text-amber-950 dark:text-amber-100'
                            : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628]/80 text-slate-800 dark:text-slate-100 hover:border-sky-400 hover:bg-sky-50/50 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 dark:bg-white/10 font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="truncate">{opt}</span>
                      </span>
                      {showRight && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                      )}
                      {showTryAgain && (
                        <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {quizCorrect && (
                <p
                  data-testid="kid-quiz-feedback"
                  className="mt-3 flex items-start gap-2 rounded-xl bg-emerald-100/80 dark:bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-100"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                  <span>{miniQuiz.explanation}</span>
                </p>
              )}
              {quizWrong && (
                <p
                  data-testid="kid-quiz-feedback"
                  className="mt-3 flex items-start gap-2 rounded-xl bg-amber-100/80 dark:bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-950 dark:text-amber-100"
                >
                  <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                  <span>Good guess! Check the country card above and try another choice.</span>
                </p>
              )}
            </section>
          </>
        )}

        {activeTab === 'subjects' && activeSubject && (
          <div data-testid="kid-subjects-panel" className="space-y-4">
            {/* 6-Subject Selector Grid */}
            <div
              role="tablist"
              aria-label="Global learning subjects"
              className="grid grid-cols-2 gap-2 sm:grid-cols-3"
            >
              {subjectLessons.map((lesson) => {
                const selected = lesson.id === activeSubject.id;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    data-testid={`kid-subject-btn-${lesson.id}`}
                    onClick={() => setActiveSubjectId(lesson.id)}
                    className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                      selected
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-slate-950 dark:text-white shadow-sm'
                        : 'border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:border-sky-300'
                    }`}
                  >
                    <SubjectIcon id={lesson.id} />
                    <span className="truncate">{lesson.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Subject Lesson Sheet */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
                    <SubjectIcon id={activeSubject.id} />
                    <span>{activeSubject.label}</span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="capitalize text-slate-600 dark:text-slate-300">{learningDepth}</span>
                  </div>
                  <h3 className="mt-1 font-display text-lg font-extrabold text-slate-950 dark:text-white">
                    {activeSubject.headline}
                  </h3>
                </div>
              </div>

              <p className="text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                {activeSubject.summary}
              </p>

              {/* Live Country Metrics for This Subject */}
              <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 dark:border-white/10 pt-3">
                {activeSubject.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] px-3 py-2.5"
                  >
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {metric.label}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-slate-950 dark:text-white tabular-nums break-words">
                      {metric.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Key Concept / Formula Box */}
              <div className="rounded-xl border border-sky-200/80 dark:border-sky-400/25 bg-sky-50/70 dark:bg-sky-500/10 px-3.5 py-2.5">
                <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                  {learningDepth === 'young' ? 'Big Idea' : 'Key Formula & Concept'}
                </div>
                <p className="mt-0.5 text-xs font-semibold leading-relaxed text-slate-800 dark:text-slate-100">
                  {activeSubject.formulaOrInsight}
                </p>
              </div>

              {/* Think Like an Explorer Prompt */}
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-400/25 bg-amber-50/70 dark:bg-amber-500/10 px-3.5 py-2.5">
                <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  {learningDepth === 'researcher' ? 'Research Inquiry' : 'Think & Discuss'}
                </div>
                <p className="mt-0.5 text-xs font-semibold leading-relaxed text-slate-800 dark:text-amber-50">
                  {activeSubject.inquiryPrompt}
                </p>
              </div>

              {/* Direct Simulation Handoff to Planet Lab */}
              {onOpenPlanetLab && activeSubject.relatedPlanetLabTab && (
                <button
                  type="button"
                  onClick={() => onOpenPlanetLab(activeSubject.relatedPlanetLabTab)}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-sky-300/80 dark:border-sky-400/30 bg-sky-50/80 dark:bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-500/25 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
                    <span>Experiment with this topic in Planet Lab</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </section>
          </div>
        )}

        {activeTab === 'compare' && (
          <>
            {/* Visual Size, Population & Density Scale Meters */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-700 dark:text-sky-300">
                  <span className="flex items-center gap-1.5">
                    <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Land Size Comparison</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {country.areaKm2 ? `${Math.round(country.areaKm2).toLocaleString()} km²` : 'Globe Scale'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {profile.sizeAnalogy}
                </p>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-500"
                    style={{ width: `${profile.sizeScalePercent}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>Cozy Island</span>
                  <span>Mid-Size</span>
                  <span>Giant Nation</span>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-white/10 pt-4">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>How Many People Live Here?</span>
                  </span>
                  {populationDensity !== null && (
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {populationDensity >= 10
                        ? `${Math.round(populationDensity).toLocaleString()} / km²`
                        : `${populationDensity.toFixed(1)} / km²`}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {profile.populationAnalogy}
                </p>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
                    style={{ width: `${profile.populationScalePercent}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>Small Town</span>
                  <span>Millions</span>
                  <span>Billion+</span>
                </div>
              </div>
            </section>

            {/* Interactive Explorer Backpack (Live Weather Packing Checklist) */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
                  Pack Your Explorer Backpack
                </span>
                <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {packedCount}/{profile.packingItems.length} Packed
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                {profile.weatherTip}
              </p>

              <div className="mt-3 space-y-2">
                {profile.packingItems.map((item) => {
                  const isPacked = Boolean(packedIds[item.id]);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => togglePacked(item.id)}
                      aria-pressed={isPacked}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-sm font-semibold transition-colors ${
                        isPacked
                          ? 'border-emerald-500/80 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-100'
                          : 'border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.03] text-slate-800 dark:text-slate-100 hover:border-sky-400'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <PackingGearIcon icon={item.icon} />
                        <span className={isPacked ? 'line-through opacity-80' : ''}>{item.label}</span>
                      </span>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-lg border ${
                          isPacked
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                        }`}
                      >
                        {isPacked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Culture & Traditions Note */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                Culture &amp; Daily Life
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                {profile.cultureNote}
              </p>
            </section>
          </>
        )}

        {activeTab === 'explore' && (
          <>
            {/* Neighboring Countries: Hop Across the Border */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-sky-300">
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Hop Across the Border</span>
              </div>

              {neighbors.length > 0 ? (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {neighbors.map((neighbor) => (
                    <button
                      key={neighbor.cca3}
                      type="button"
                      onClick={() => onSelectNeighbor(neighbor)}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.03] px-3 py-2 text-left text-xs font-bold text-slate-900 dark:text-white transition-all hover:border-sky-400 hover:bg-sky-50/70 dark:hover:bg-sky-500/15"
                    >
                      <CountryFlag
                        svgUrl={neighbor.flagSvg}
                        pngUrl={neighbor.flagPng}
                        alt={neighbor.flagAlt}
                        iso2={neighbor.cca2}
                        size="xs"
                      />
                      <span className="truncate">{neighbor.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                  {country.name} has no land borders — it is surrounded by ocean waves! Tap &ldquo;Next Country&rdquo; below to fly across the sea.
                </p>
              )}
            </section>

            {/* Planet Lab Direct Launcher */}
            {onOpenPlanetLab && (
              <section className="rounded-2xl border border-sky-200/90 dark:border-sky-400/25 bg-sky-50/65 dark:bg-sky-500/10 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-sky-800 dark:text-sky-300">
                      Planet Lab: Earth Science &amp; Simulations
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      Explore inside Earth, seasons, tectonics, atmosphere, oceans, and distance math.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPlanetLab()}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-sky-700 transition-colors whitespace-nowrap"
                  >
                    <Globe2 className="h-4 w-4" aria-hidden="true" />
                    <span>Open Lab</span>
                  </button>
                </div>
              </section>
            )}

            {/* Seamless Switch to Full Research Dossier */}
            {onOpenFullDossier && (
              <section className="rounded-2xl border border-slate-200/90 dark:border-white/12 bg-white dark:bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Full Research &amp; Economic Dossier
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      Switch to adult research view with World Bank charts, live radio, sectors &amp; simulator.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="kid-open-full-dossier-btn"
                    onClick={onOpenFullDossier}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/20 bg-slate-900 dark:bg-white px-3.5 text-xs font-bold text-white dark:text-slate-950 hover:opacity-90 transition-opacity whitespace-nowrap"
                  >
                    <FileBarChart2 className="h-4 w-4" aria-hidden="true" />
                    <span>Full Dossier</span>
                  </button>
                </div>
              </section>
            )}

            {/* Kid-Safe Culture, Heritage & Encyclopedia Portals */}
            {profile.kidSafeLinks.length > 0 && (
              <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/[0.04] p-4">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  Safe Discovery Reading (Opens Inside App)
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2">
                  {profile.kidSafeLinks.map((link) => (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() =>
                        openInAppLink({
                          url: link.url,
                          title: `${country.name} — ${link.name}`,
                        })
                      }
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50/70 dark:bg-white/[0.03] px-3.5 py-2 text-left text-xs font-bold text-slate-900 dark:text-slate-100 transition-colors hover:border-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/15"
                    >
                      <span className="truncate">{link.name}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Trusted Sources Note */}
        <p
          data-testid="kid-sources-note"
          className="pb-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          Verified live facts from World Bank, Open-Meteo &amp; UNESCO
        </p>
      </div>

      {/* Clear Hierarchy Footer: 1 Primary CTA + Clean Game Shortcuts */}
      <div className="border-t border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#0B1222]/95 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSpinAnother}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Next Country</span>
          </button>

          <button
            type="button"
            onClick={onOpenSprint}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-amber-400 hover:bg-amber-50/70 dark:hover:bg-white/10 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Flag className="h-4 w-4 text-orange-500 shrink-0" aria-hidden="true" />
            <span>Flags</span>
          </button>

          <button
            type="button"
            onClick={onOpenTrivia}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-sky-400 hover:bg-sky-50/70 dark:hover:bg-white/10 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Brain className="h-4 w-4 text-violet-500 shrink-0" aria-hidden="true" />
            <span>Trivia</span>
          </button>

          {onOpenArcade && (
            <button
              type="button"
              onClick={onOpenArcade}
              aria-label="Open All 5 Globe Games"
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-3 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-emerald-400 hover:bg-emerald-50/70 dark:hover:bg-white/10 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Gamepad2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>More</span>
            </button>
          )}
        </div>
      </div>
    </motion.aside>
  );
}
