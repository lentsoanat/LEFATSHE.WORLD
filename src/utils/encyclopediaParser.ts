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
