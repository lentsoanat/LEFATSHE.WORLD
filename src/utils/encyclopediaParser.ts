import type { EncyclopediaSection } from '../types/atlas.ts';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&ndash;|&#8211;/gi, '–')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function cleanText(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<sup[\s\S]*?<\/sup>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<button[\s\S]*?<\/button>/gi, '')
      .replace(/<svg[\s\S]*?<\/svg>/gi, '')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugifySectionId(heading: string, index: number): string {
  const base = heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `section-${index}`;
}

export function findHistorySectionId(sections: EncyclopediaSection[]): string | null {
  const exact = sections.find((s) => /^history$/i.test(s.heading.trim()));
  if (exact) return exact.id;
  const partial = sections.find((s) => /\bhistory\b|\bprehistory\b|\bcolonial\b|\bindependence\b/i.test(s.heading));
  return partial ? partial.id : null;
}

/**
 * Parses MediaWiki plain-text extract (`explaintext=1&exsectionformat=wiki`) into lead paragraphs + structured sections.
 */
export function parseWikipediaExtract(extract: string): {
  leadParagraphs: string[];
  sections: EncyclopediaSection[];
  historySectionId: string | null;
  wordCount: number;
} {
  const lines = extract.split(/\r?\n/);
  const leadParagraphs: string[] = [];
  const sections: EncyclopediaSection[] = [];
  let current: EncyclopediaSection | null = null;
  let sectionIdx = 0;

  const SKIP_HEADINGS = /^(see also|references|external links|further reading|notes|bibliography|sources|citations)$/i;
  let skipRest = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headingMatch = line.match(/^(={2,4})\s*([^=]+?)\s*\1$/);
    if (headingMatch) {
      const levelRaw = headingMatch[1].length;
      const heading = headingMatch[2].trim();
      if (SKIP_HEADINGS.test(heading)) {
        skipRest = true;
        current = null;
        continue;
      }
      skipRest = false;
      sectionIdx += 1;
      current = {
        id: slugifySectionId(heading, sectionIdx),
        level: levelRaw <= 2 ? 2 : 3,
        heading,
        paragraphs: [],
      };
      sections.push(current);
      continue;
    }

    if (skipRest) continue;
    if (line.length < 24) continue;

    if (current) {
      current.paragraphs.push(line);
    } else {
      leadParagraphs.push(line);
    }
  }

  // Drop empty sections that have no paragraphs and aren't parent H2 headers for an H3
  const filteredSections = sections.filter((sec, i) => {
    if (sec.paragraphs.length > 0) return true;
    const next = sections[i + 1];
    return sec.level === 2 && Boolean(next && next.level === 3 && next.paragraphs.length > 0);
  });

  const allText = [
    ...leadParagraphs,
    ...filteredSections.flatMap((s) => s.paragraphs),
  ].join(' ');
  const wordCount = allText ? allText.split(/\s+/).filter(Boolean).length : 0;

  return {
    leadParagraphs,
    sections: filteredSections,
    historySectionId: findHistorySectionId(filteredSections),
    wordCount,
  };
}

/**
 * Safely parses Grokipedia server-rendered HTML `<article>` into clean, structured plain-text
 * lead paragraphs and hierarchical sections (zero raw HTML returned to the client).
 */
export function parseGrokipediaHtml(html: string): {
  title: string | null;
  leadParagraphs: string[];
  sections: EncyclopediaSection[];
  historySectionId: string | null;
  wordCount: number;
} {
  const articleMatch = html.match(/<article\b[\s\S]*?<\/article>/i);
  const scope = articleMatch ? articleMatch[0] : html;

  const h1Match = scope.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = h1Match ? cleanText(h1Match[1]) : null;

  const leadParagraphs: string[] = [];
  const sections: EncyclopediaSection[] = [];
  let current: EncyclopediaSection | null = null;
  let sectionIdx = 0;

  const SKIP_HEADINGS = /^(references|contents|suggest an edit|sign in|read|contribute|external links|see also)$/i;
  let skipSection = false;

  // Match structural tokens in document order: h2, h3, Grokipedia data-tts-block spans, and standard <p> blocks
  const tokenRegex =
    /<(h2|h3)\b[^>]*>([\s\S]*?)<\/\1>|<span\b[^>]*data-tts-block="true"[^>]*>([\s\S]*?)<\/span>|<p\b[^>]*>([\s\S]*?)<\/p>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(scope)) !== null) {
    const headingTag = match[1];
    if (headingTag) {
      const headingText = cleanText(match[2] || '');
      if (!headingText || SKIP_HEADINGS.test(headingText)) {
        skipSection = true;
        current = null;
        continue;
      }
      skipSection = false;
      sectionIdx += 1;
      current = {
        id: slugifySectionId(headingText, sectionIdx),
        level: headingTag.toLowerCase() === 'h2' ? 2 : 3,
        heading: headingText,
        paragraphs: [],
      };
      sections.push(current);
      continue;
    }

    if (skipSection) continue;
    const rawBody = match[3] || match[4] || '';
    const text = cleanText(rawBody);
    if (text.length < 36) continue;

    if (current) {
      current.paragraphs.push(text);
    } else {
      leadParagraphs.push(text);
    }
  }

  const filteredSections = sections.filter((sec, i) => {
    if (sec.paragraphs.length > 0) return true;
    const next = sections[i + 1];
    return sec.level === 2 && Boolean(next && next.level === 3 && next.paragraphs.length > 0);
  });

  const allText = [
    ...leadParagraphs,
    ...filteredSections.flatMap((s) => s.paragraphs),
  ].join(' ');
  const wordCount = allText ? allText.split(/\s+/).filter(Boolean).length : 0;

  return {
    title,
    leadParagraphs,
    sections: filteredSections,
    historySectionId: findHistorySectionId(filteredSections),
    wordCount,
  };
}

function countWords(leadParagraphs: string[], sections: EncyclopediaSection[]): number {
  const allText = [...leadParagraphs, ...sections.flatMap((s) => s.paragraphs)].join(' ');
  return allText ? allText.split(/\s+/).filter(Boolean).length : 0;
}

export interface RawWorldBankCountryEntry {
  id?: string;
  iso2Code?: string;
  name?: string;
  region?: { id?: string; iso2code?: string; value?: string };
  adminregion?: { id?: string; value?: string };
  incomeLevel?: { id?: string; value?: string };
  lendingType?: { id?: string; value?: string };
  capitalCity?: string;
  longitude?: string;
  latitude?: string;
}

/**
 * Formats a World Bank `/v2/country/{iso3}` record + optional indicator highlights into a structured reader dossier.
 */
export function formatWorldBankProfileArticle(
  countryName: string,
  iso3: string,
  entry: RawWorldBankCountryEntry,
  indicatorSummaries: Array<{ label: string; valueText: string; year: number | null }> = []
): {
  title: string;
  canonicalUrl: string;
  leadParagraphs: string[];
  sections: EncyclopediaSection[];
  historySectionId: string | null;
  wordCount: number;
} {
  const cleanName = entry.name?.trim() || countryName;
  const upperIso3 = (entry.id || iso3 || '').toUpperCase();
  const regionVal = entry.region?.value?.trim() || 'Global';
  const incomeVal = entry.incomeLevel?.value?.trim() || 'Not classified';
  const lendingVal = entry.lendingType?.value?.trim() || 'Not classified';
  const adminRegion = entry.adminregion?.value?.trim();
  const capital = entry.capitalCity?.trim();
  const lat = entry.latitude?.trim();
  const lon = entry.longitude?.trim();

  const leadParagraphs = [
    `${cleanName} (${upperIso3}) is classified by the World Bank Group within the ${regionVal} region under the "${incomeVal}" income taxonomy and "${lendingVal}" lending framework.`,
    capital
      ? `Its administrative capital is ${capital}${lat && lon ? ` (coordinates ${Number(lat).toFixed(2)}° latitude, ${Number(lon).toFixed(2)}° longitude)` : ''}.${adminRegion ? ` For development operations, it is tracked inside the ${adminRegion} portfolio.` : ''}`
      : `World Bank open national accounts and household surveys provide standardized multilateral benchmarks across macroeconomics, poverty, infrastructure, and human capital.`,
  ];

  const sections: EncyclopediaSection[] = [
    {
      id: 'institutional-classification',
      level: 2,
      heading: 'Multilateral Classification & Governance Scope',
      paragraphs: [
        `World Bank Region: ${regionVal}${adminRegion ? ` · Operational Portfolio: ${adminRegion}` : ''}.`,
        `Income Group Classification: ${incomeVal}. Income groupings are recalibrated annually each July using Gross National Income (GNI) per capita via the World Bank Atlas method.`,
        `Lending Eligibility Category: ${lendingVal}. Countries classified as IDA receive concessional grants and zero/low-interest credits; IBRD members borrow on market-linked sovereign terms; Blend nations access both windows.`,
      ],
    },
  ];

  if (indicatorSummaries.length > 0) {
    sections.push({
      id: 'verified-statistical-baseline',
      level: 2,
      heading: 'Latest Verified Statistical Baseline',
      paragraphs: indicatorSummaries.map(
        (item) =>
          `${item.label}: ${item.valueText}${item.year ? ` (reported ${item.year}, World Bank WDI)` : ' (World Bank WDI)'}.`
      ),
    });
  }

  sections.push({
    id: 'methodology-perspective',
    level: 2,
    heading: 'Why This Source Differs From General Encyclopedias',
    paragraphs: [
      `Unlike crowd-edited encyclopedias, the World Bank Open Data catalogue compiles harmonized official national accounts submitted by national statistical offices, central banks, the IMF, UN agencies, and the International Labour Organization.`,
      `Figures follow internationally audited accounting standards (SNA 2008 / BPM6), enabling apples-to-apples comparisons across sovereign states and multi-decade historical trajectories.`,
    ],
  });

  const canonicalUrl = `https://data.worldbank.org/country/${encodeURIComponent(upperIso3.toLowerCase())}`;

  return {
    title: `${cleanName} — World Bank Institutional Profile`,
    canonicalUrl,
    leadParagraphs,
    sections,
    historySectionId: null,
    wordCount: countWords(leadParagraphs, sections),
  };
}

/**
 * Reconstructs a readable plain-text abstract from OpenAlex's `abstract_inverted_index`.
 */
export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined,
  maxWords = 95
): string | null {
  if (!invertedIndex || typeof invertedIndex !== 'object') return null;
  const words: string[] = [];
  for (const [token, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0 && pos < maxWords * 2) {
        words[pos] = token;
      }
    }
  }
  const compact = words.filter((w): w is string => typeof w === 'string' && w.length > 0);
  if (compact.length < 8) return null;
  const sliced = compact.slice(0, maxWords).join(' ').replace(/\s+/g, ' ').trim();
  return compact.length > maxWords ? `${sliced}…` : sliced;
}

export interface RawOpenAlexWork {
  id?: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  cited_by_count?: number | null;
  primary_location?: {
    source?: { display_name?: string | null } | null;
    landing_page_url?: string | null;
  } | null;
  authorships?: Array<{
    author?: { display_name?: string | null } | null;
    institutions?: Array<{ display_name?: string | null }> | null;
  }> | null;
  concepts?: Array<{ display_name?: string | null; score?: number | null }> | null;
  abstract_inverted_index?: Record<string, number[]> | null;
}

/**
 * Formats top cited OpenAlex peer-reviewed academic works about a country into structured scholarly sections.
 */
export function formatOpenAlexResearchArticle(
  countryName: string,
  works: RawOpenAlexWork[]
): {
  title: string;
  canonicalUrl: string;
  leadParagraphs: string[];
  sections: EncyclopediaSection[];
  historySectionId: string | null;
  wordCount: number;
} {
  const validWorks = works.filter((w) => (w.display_name || w.title || '').trim().length > 8);
  const totalCitations = validWorks.reduce((sum, w) => sum + (w.cited_by_count ?? 0), 0);

  const leadParagraphs = [
    `This dossier surfaces independent, peer-reviewed academic scholarship indexed by OpenAlex covering ${countryName}'s economy, public policy, society, history, and environment.`,
    validWorks.length > 0
      ? `Showing ${validWorks.length} highly cited scholarly publications representing ${totalCitations.toLocaleString()} cumulative academic citations across international journals and university presses.`
      : `No highly cited OpenAlex works were returned for ${countryName} on this query.`,
  ];

  const sections: EncyclopediaSection[] = [];

  validWorks.slice(0, 8).forEach((work, idx) => {
    const titleText = cleanText(work.display_name || work.title || `Study ${idx + 1}`);
    const year = work.publication_year ? String(work.publication_year) : 'n.d.';
    const citations =
      typeof work.cited_by_count === 'number'
        ? `${work.cited_by_count.toLocaleString()} citations`
        : 'peer-reviewed';
    const venue = work.primary_location?.source?.display_name?.trim() || 'Academic Journal / Repository';
    const authors = (work.authorships ?? [])
      .map((a) => a.author?.display_name?.trim())
      .filter((n): n is string => Boolean(n))
      .slice(0, 4);
    const authorLine =
      authors.length > 0
        ? `Authors: ${authors.join(', ')}${(work.authorships?.length ?? 0) > 4 ? ' et al.' : ''}.`
        : 'Authorship indexed in OpenAlex.';
    const topics = (work.concepts ?? [])
      .filter((c) => c.display_name && (c.score ?? 0) >= 0.25)
      .map((c) => c.display_name!.trim())
      .slice(0, 5);
    const abstractText = reconstructOpenAlexAbstract(work.abstract_inverted_index);
    const doiRef = work.doi ? `Reference DOI: ${work.doi}` : null;

    const paragraphs = [
      `Published ${year} in ${venue} · ${citations}. ${authorLine}`,
      ...(abstractText ? [abstractText] : []),
      ...(topics.length > 0 ? [`Key research domains: ${topics.join(' · ')}.`] : []),
      ...(doiRef ? [doiRef] : []),
    ];

    sections.push({
      id: slugifySectionId(`study-${idx + 1}-${titleText.slice(0, 40)}`, idx + 1),
      level: 2,
      heading: `${idx + 1}. ${titleText}`,
      paragraphs,
    });
  });

  const canonicalUrl = `https://openalex.org/works?search=${encodeURIComponent(`${countryName} economy society`)}&sort=cited_by_count:desc`;

  return {
    title: `${countryName} — Peer-Reviewed Academic Research`,
    canonicalUrl,
    leadParagraphs,
    sections,
    historySectionId: null,
    wordCount: countWords(leadParagraphs, sections),
  };
}

export interface RawWikidataEntity {
  id?: string;
  labels?: Record<string, { value?: string }>;
  descriptions?: Record<string, { value?: string }>;
  aliases?: Record<string, Array<{ value?: string }>>;
  sitelinks?: Record<string, { site?: string; title?: string }>;
  claims?: Record<
    string,
    Array<{
      mainsnak?: {
        datavalue?: {
          type?: string;
          value?: unknown;
        };
      };
    }>
  >;
}

/**
 * Formats a Wikidata entity JSON record into a clean civic knowledge-graph dossier.
 */
export function formatWikidataCivicArticle(
  countryName: string,
  entity: RawWikidataEntity
): {
  title: string;
  canonicalUrl: string;
  leadParagraphs: string[];
  sections: EncyclopediaSection[];
  historySectionId: string | null;
  wordCount: number;
} {
  const qid = entity.id?.trim() || 'Q0';
  const label = entity.labels?.en?.value?.trim() || countryName;
  const description =
    entity.descriptions?.en?.value?.trim() ||
    `Sovereign state and structured civic knowledge entity tracked in Wikidata (${qid}).`;

  const enAliases = (entity.aliases?.en ?? [])
    .map((a) => a.value?.trim())
    .filter((v): v is string => Boolean(v));

  const sitelinkCount = entity.sitelinks ? Object.keys(entity.sitelinks).length : 0;
  const claimCount = entity.claims ? Object.keys(entity.claims).length : 0;

  // Extract select multilingual official names for cultural breadth
  const nativeLabels: string[] = [];
  const sampleLangs: Array<[string, string]> = [
    ['fr', 'French'],
    ['es', 'Spanish'],
    ['ar', 'Arabic'],
    ['sw', 'Swahili'],
    ['pt', 'Portuguese'],
    ['zh', 'Chinese'],
    ['de', 'German'],
    ['ru', 'Russian'],
    ['ja', 'Japanese'],
    ['hi', 'Hindi'],
  ];
  for (const [code, langName] of sampleLangs) {
    const val = entity.labels?.[code]?.value?.trim();
    if (val) nativeLabels.push(`${langName}: ${val}`);
  }

  // Extract string identifiers cleanly (e.g. P297 ISO2, P298 ISO3, P474 calling code, P78 TLD, P2250 / P1082 etc.)
  const readStringClaim = (prop: string): string | null => {
    const val = entity.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
    return typeof val === 'string' && val.trim() ? val.trim() : null;
  };
  const iso2 = readStringClaim('P297');
  const iso3 = readStringClaim('P298');
  const callingCode = readStringClaim('P474');
  const tld = readStringClaim('P78');
  const officialWebsite = readStringClaim('P856');

  const leadParagraphs = [
    `${label} — ${description}.`,
    `Wikidata entity ${qid} links ${sitelinkCount.toLocaleString()} global Wikimedia language editions and ${claimCount.toLocaleString()} structured civic, geographic, and archival property statements maintained under CC0 open public-domain licensing.`,
  ];

  const sections: EncyclopediaSection[] = [
    {
      id: 'sovereign-identifiers',
      level: 2,
      heading: 'Structured Sovereign & Civic Identifiers',
      paragraphs: [
        [
          `Wikidata QID: ${qid}`,
          iso2 ? `ISO 3166-1 alpha-2: ${iso2}` : null,
          iso3 ? `ISO 3166-1 alpha-3: ${iso3}` : null,
          callingCode ? `ITU Calling Code: ${callingCode}` : null,
          tld ? `Internet Top-Level Domain: ${tld}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        ...(officialWebsite ? [`Official National Portal registered on Wikidata: ${officialWebsite}`] : []),
        ...(enAliases.length > 0
          ? [`Known English aliases and diplomatic names: ${enAliases.slice(0, 10).join(', ')}.`]
          : []),
      ],
    },
  ];

  if (nativeLabels.length > 0) {
    sections.push({
      id: 'multilingual-nomenclature',
      level: 2,
      heading: 'Multilingual & International Nomenclature',
      paragraphs: [
        `Across international diplomatic and linguistic registries, ${label} is officially referenced as: ${nativeLabels.join(' · ')}.`,
        `Cross-referencing multilingual names helps researchers verify regional treaties, municipal archives, and non-English news wires without Anglocentric bias.`,
      ],
    });
  }

  sections.push({
    id: 'open-knowledge-graph',
    level: 2,
    heading: 'Structured Knowledge Graph Context',
    paragraphs: [
      `Unlike narrative encyclopedias, Wikidata stores atomic, machine-verifiable statements backed by primary government registries, national libraries, ISO committees, and United Nations identifiers.`,
      `Researchers and journalists can inspect all ${claimCount} linked property classes—including heads of state history, treaty memberships, currency series, and border definitions—directly on the canonical Wikidata record.`,
    ],
  });

  const canonicalUrl = `https://www.wikidata.org/wiki/${encodeURIComponent(qid)}`;

  return {
    title: `${label} — Wikidata Civic Knowledge Graph`,
    canonicalUrl,
    leadParagraphs,
    sections,
    historySectionId: null,
    wordCount: countWords(leadParagraphs, sections),
  };
}

