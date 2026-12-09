import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  CloudSun,
  Compass,
  ExternalLink,
  Flag,
  Globe2,
  MapPin,
  MessageCircleHeart,
  Ruler,
  Shuffle,
  Sparkles,
  Stamp,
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
import { buildKidCountryProfile } from '../utils/kidMode';
import { drawerSlideVariants } from '../utils/motionPresets';
import { selectPreferredFemaleVoice } from '../utils/speechVoice';
import { CountryFlag } from './CountryFlag';

interface KidCountryCardProps {
  country: CountryMetadata;
  overview?: CountryOverviewMetrics;
  dossier?: CountryDossierData | null;
  countriesByIso3: Record<string, CountryMetadata>;
  isNewStamp: boolean;
  totalStamps: number;
  onSelectNeighbor: (country: CountryMetadata) => void;
  onSpinAnother: () => void;
  onOpenSprint: () => void;
  onOpenTrivia: () => void;
  onClose: () => void;
}

/**
 * Colourful, kid-friendly Storybook Country Card shown in place of the adult
 * macroeconomic CountryDrawer whenever Kid Mode is enabled.
 */
export function KidCountryCard({
  country,
  overview,
  dossier,
  countriesByIso3,
  isNewStamp,
  totalStamps,
  onSelectNeighbor,
  onSpinAnother,
  onOpenSprint,
  onOpenTrivia,
  onClose,
}: KidCountryCardProps) {
  const [speaking, setSpeaking] = useState(false);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  const weatherTemp = dossier?.weather?.temperatureC ?? null;
  const weatherCode = dossier?.weather?.weatherCode ?? null;

  const profile = useMemo(
    () => buildKidCountryProfile(country, overview, weatherTemp, weatherCode),
    [country, overview, weatherTemp, weatherCode]
  );

  const neighbors = useMemo(
    () =>
      country.borders
        .map((iso3) => countriesByIso3[iso3])
        .filter((c): c is CountryMetadata => Boolean(c))
        .slice(0, 6),
    [country.borders, countriesByIso3]
  );

  const speechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  // Preload browser speech voices so a natural female English voice is ready immediately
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
    const utterance = new SpeechSynthesisUtterance(profile.readAloudScript);
    const availableVoices = voicesRef.current.length > 0 ? voicesRef.current : synth.getVoices();
    const femaleVoice = selectPreferredFemaleVoice(availableVoices, 'en');
    if (femaleVoice) {
      utterance.voice = femaleVoice;
      utterance.lang = femaleVoice.lang || 'en-US';
    } else {
      utterance.lang = 'en-US';
    }
    utterance.rate = 0.96;
    utterance.pitch = 1.06;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  };

  return (
    <motion.aside
      key={country.cca3}
      variants={drawerSlideVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      aria-label={`${country.name} Kid Explorer Card`}
      data-testid="kid-country-card"
      className="fixed inset-y-0 right-0 z-40 flex w-[min(100vw,450px)] flex-col overflow-hidden border-l-2 border-sky-400/60 bg-gradient-to-b from-[#fffef7] via-[#f0f9ff] to-[#fdf4ff] dark:from-[#1b1646] dark:via-[#14254c] dark:to-[#271546] shadow-2xl"
    >
      <div className="kid-rainbow-ring h-2 w-full shrink-0" aria-hidden="true" />

      {/* Header with Giant Flag & Greeting */}
      <div className="relative border-b border-sky-200/80 dark:border-white/10 bg-white/75 dark:bg-white/[0.04] px-5 pt-4 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="rounded-2xl border-2 border-amber-300/80 bg-white p-1.5 shadow-md shrink-0">
              <CountryFlag
                svgUrl={country.flagSvg}
                pngUrl={country.flagPng}
                alt={country.flagAlt}
                iso2={country.cca2}
                size="lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-800 dark:text-sky-200">
                  <Globe2 className="h-3 w-3" aria-hidden="true" />
                  {country.africaSubregion ?? country.subregion ?? country.region}
                </span>
                {isNewStamp && (
                  <span
                    data-testid="kid-new-stamp-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm"
                  >
                    <Stamp className="h-3 w-3" aria-hidden="true" />
                    NEW STAMP!
                  </span>
                )}
              </div>
              <h2 className="mt-1 font-display text-2xl font-black tracking-tight text-indigo-950 dark:text-white leading-tight">
                {country.name}
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-indigo-700/80 dark:text-sky-200">
                Passport Stamp #{totalStamps} collected
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close storybook country card"
            data-testid="kid-card-close-btn"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border-2 border-indigo-200 dark:border-white/15 bg-white dark:bg-white/10 text-indigo-700 dark:text-white hover:bg-indigo-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Read Aloud + Wonder Highlight Strip */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100/90 dark:bg-amber-400/20 px-3 py-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-100 min-w-0">
            <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true" />
            <span className="truncate">{profile.wonderLabel}</span>
          </div>

          {speechSupported && (
            <button
              type="button"
              data-testid="kid-read-aloud-btn"
              onClick={handleToggleSpeech}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold shadow-sm transition-transform active:scale-95 whitespace-nowrap ${
                speaking
                  ? 'bg-rose-500 text-white'
                  : 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white hover:brightness-105'
              }`}
            >
              {speaking ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Read Aloud</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Storybook Content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 atlas-scroll">
        {/* Big Fun Fact Spotlight */}
        <div className="rounded-3xl border-2 border-amber-300/90 dark:border-amber-400/35 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-500/18 dark:to-orange-500/12 p-4 shadow-sm">
          <div className="text-[11px] font-black uppercase tracking-wider text-orange-600 dark:text-amber-300">
            Super Fun Fact
          </div>
          <p className="mt-1.5 text-sm font-semibold leading-relaxed text-amber-950 dark:text-amber-50">
            {profile.funFact}
          </p>
        </div>

        {/* 4 Colourful Adventure Tiles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Say Hello */}
          <div className="rounded-3xl border-2 border-pink-300/80 dark:border-pink-400/35 bg-gradient-to-br from-pink-50 to-rose-50 dark:from-pink-500/15 dark:to-rose-500/15 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-pink-700 dark:text-pink-200">
              <MessageCircleHeart className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Say Hello!</span>
            </div>
            <div className="mt-1.5 font-display text-xl font-black text-pink-950 dark:text-white">
              {profile.greeting}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-pink-800/80 dark:text-pink-200/85">
              in {profile.greetingLanguage}
            </div>
          </div>

          {/* Capital City */}
          <div className="rounded-3xl border-2 border-sky-300/80 dark:border-sky-400/35 bg-gradient-to-br from-sky-50 to-cyan-50 dark:from-sky-500/15 dark:to-cyan-500/15 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-sky-700 dark:text-sky-200">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Capital City</span>
            </div>
            <div className="mt-1.5 font-display text-xl font-black text-sky-950 dark:text-white break-words">
              {country.capital || 'Heartland'}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-sky-800/80 dark:text-sky-200/85">
              {country.region}
            </div>
          </div>

          {/* Weather & Packing Tip */}
          <div className="rounded-3xl border-2 border-emerald-300/80 dark:border-emerald-400/35 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-500/15 dark:to-teal-500/15 p-3.5 sm:col-span-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-200">
              <CloudSun className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Explorer Packing Tip</span>
            </div>
            <p className="mt-1 text-xs font-bold leading-relaxed text-emerald-950 dark:text-emerald-50">
              {profile.weatherTip}
            </p>
          </div>

          {/* Size & Population Kid Analogy */}
          <div className="rounded-3xl border-2 border-violet-300/80 dark:border-violet-400/35 bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-500/15 dark:to-fuchsia-500/15 p-3.5 sm:col-span-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-violet-700 dark:text-violet-200">
              <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>How Big Is {country.name}?</span>
            </div>
            <p className="mt-1 text-xs font-bold text-violet-950 dark:text-violet-50">
              {profile.sizeAnalogy}
            </p>
            <p className="mt-1 text-xs font-semibold text-violet-800/85 dark:text-violet-200/90">
              {profile.populationAnalogy}
            </p>
          </div>
        </div>

        {/* Neighboring Countries: Hop Across the Border! */}
        {neighbors.length > 0 && (
          <div className="rounded-3xl border-2 border-sky-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-900 dark:text-sky-200">
              <Compass className="h-4 w-4 text-sky-500" aria-hidden="true" />
              <span>Hop Across the Border!</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {neighbors.map((neighbor) => (
                <button
                  key={neighbor.cca3}
                  type="button"
                  onClick={() => onSelectNeighbor(neighbor)}
                  className="flex items-center gap-1.5 rounded-2xl border-2 border-sky-200/90 dark:border-sky-400/30 bg-sky-50/80 dark:bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-indigo-950 dark:text-white transition-transform hover:-translate-y-0.5 hover:border-amber-400"
                >
                  <CountryFlag
                    svgUrl={neighbor.flagSvg}
                    pngUrl={neighbor.flagPng}
                    alt={neighbor.flagAlt}
                    iso2={neighbor.cca2}
                    size="xs"
                  />
                  <span>{neighbor.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Kid-Safe Culture, Heritage & Encyclopedia Links */}
        {profile.kidSafeLinks.length > 0 && (
          <div className="rounded-3xl border-2 border-teal-200/90 dark:border-white/12 bg-white/85 dark:bg-white/[0.05] p-3.5">
            <div className="text-xs font-extrabold text-teal-900 dark:text-teal-200">
              Explore Culture, Heritage &amp; Wonders
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {profile.kidSafeLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-2xl border border-teal-200/80 dark:border-white/10 bg-teal-50/60 dark:bg-white/[0.04] px-3 py-2 text-xs font-bold text-teal-950 dark:text-teal-100 hover:border-teal-400 hover:bg-teal-100/70"
                >
                  <span className="truncate">{link.name}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-300" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        )}
        {/* Trusted Sources Note */}
        <p
          data-testid="kid-sources-note"
          className="text-center text-[11px] font-semibold text-indigo-700/75 dark:text-sky-200/75"
        >
          Verified live facts from World Bank, Open-Meteo &amp; UNESCO
        </p>
      </div>

      {/* Playful Footer Actions */}
      <div className="border-t border-sky-200/80 dark:border-white/10 bg-white/85 dark:bg-indigo-950/90 px-4 py-3">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onSpinAnother}
            className="flex h-10 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 active:scale-95 whitespace-nowrap"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Spin Next</span>
          </button>
          <button
            type="button"
            onClick={onOpenSprint}
            className="flex h-10 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 px-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 active:scale-95 whitespace-nowrap"
          >
            <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Flag Sprint</span>
          </button>
          <button
            type="button"
            onClick={onOpenTrivia}
            className="flex h-10 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 active:scale-95 whitespace-nowrap"
          >
            <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Trivia</span>
          </button>
        </div>
      </div>
    </motion.aside>
  );
}
