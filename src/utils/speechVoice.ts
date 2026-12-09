/**
 * Deterministic female voice selector for Web Speech API Read Aloud.
 * Ranks browser SpeechSynthesisVoice candidates so Kid Mode always speaks
 * with a clear, natural female voice across Chrome, Safari, Edge, Firefox,
 * macOS, Windows, iOS, and Android.
 */

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

const KNOWN_FEMALE_NAME_PATTERNS: RegExp[] = [
  // Explicit gender labels (Chrome / Android / Edge / Linux)
  /\bfemale\b/i,
  /\bwoman\b/i,
  /\bgirl\b/i,
  /\bgoogle\s+uk\s+english\s+female\b/i,
  // High-quality Google / Microsoft neural & natural female voices
  /\bgoogle\s+us\s+english\b/i,
  /\b(aria|jenny|zira|sara|sonia|libby|natasha|clara|michelle|emma|ava|ana|ashley|cora|elizabeth|amber|monica|nancy|jane|susan|hazel|catherine|linda|heera|neerja|emily|maisie|mia|molly|rosa|elena)\b/i,
  // Apple macOS / iOS built-in female English voices
  /\b(samantha|karen|moira|tessa|victoria|allison|zoe|nicky|kate|serena|fiona|veena|stephanie|martha|kathy|princess|vicki|agnes|susan|siri.*female)\b/i,
  // Android / ChromeOS Google TTS female voice IDs
  /\ben[-_](us|gb|au)[-_]x[-_](sfg|tpf|tpc|iob|gba|rjs|fis|afa|afg)\b/i,
  // eSpeak / Linux female variants (+f1..+f5)
  /\+f[1-5]\b/i,
];

const KNOWN_MALE_NAME_PATTERNS: RegExp[] = [
  /\bmale\b/i,
  /\bman\b/i,
  /\bboy\b/i,
  /\b(daniel|david|alex|fred|mark|george|guy|ryan|andrew|brian|christopher|eric|steffan|ralph|albert|bruce|junior|oliver|arthur|aaron|gordon|rishi|james|richard|sean|liam|davis|tony|jason|brandon|jacob|roger|thomas|william|martin|lee|evan|nathan|tom|eddy|reed|rocko|grandpa)\b/i,
  /\ben[-_](us|gb|au)[-_]x[-_](sfb|tpd|iol|gbb|gbd|iom|afc|afd)\b/i,
  /\+m[1-7]\b/i,
];

const PREMIUM_FEMALE_BOOST_PATTERNS: RegExp[] = [
  /\b(samantha|ava|allison|zoe|karen|moira|tessa)\b/i,
  /\b(aria|jenny|sonia|libby|emma|michelle|zira)\b/i,
  /\bgoogle\s+(us\s+english|uk\s+english\s+female)\b/i,
  /\b(natural|neural|enhanced|premium)\b/i,
];

function scoreFemaleVoice(voice: SpeechVoiceLike, langPrefix: string): number {
  const name = voice.name || '';
  const lang = (voice.lang || '').toLowerCase();
  const target = langPrefix.toLowerCase();

  let score = 0;

  // Language match is essential for clear pronunciation
  if (lang === target || lang.startsWith(`${target}-`) || lang.startsWith(`${target}_`)) {
    score += 100;
    if (lang.startsWith('en-us') || lang.startsWith('en-gb') || lang.startsWith('en-au')) {
      score += 12;
    }
  } else if (lang.startsWith('en')) {
    score += 65;
  } else {
    score -= 80;
  }

  const isExplicitMale = KNOWN_MALE_NAME_PATTERNS.some((re) => re.test(name));
  const isKnownFemale = KNOWN_FEMALE_NAME_PATTERNS.some((re) => re.test(name));

  if (isExplicitMale && !/\bfemale\b/i.test(name)) {
    score -= 220;
  }

  if (isKnownFemale) {
    score += 140;
  }

  for (const boost of PREMIUM_FEMALE_BOOST_PATTERNS) {
    if (boost.test(name)) {
      score += 24;
    }
  }

  // Prefer crisp local/non-novelty voices over novelty voices (Whisper, Trinoids, Zarvox, etc.)
  if (/\b(zarvox|trinoids|whisper|boing|bells|bubbles|cellos|bad news|good news|hysterical|organ|wobble|superstar|bahh|albert|jester)\b/i.test(name)) {
    score -= 300;
  }

  if (voice.localService) {
    score += 4;
  }

  return score;
}

/**
 * Picks the highest-ranked female voice from a browser SpeechSynthesisVoice list.
 * Returns null only when no voices are available yet.
 */
export function selectPreferredFemaleVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  langPrefix = 'en'
): T | null {
  if (!voices || voices.length === 0) return null;

  let bestVoice: T | null = null;
  let bestScore = -Infinity;

  for (const voice of voices) {
    const score = scoreFemaleVoice(voice, langPrefix);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}
