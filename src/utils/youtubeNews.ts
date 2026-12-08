import type {
  YouTubeContentPerspective,
  YouTubeNewsChannel,
  YouTubeNewsContext,
  YouTubeVideoItem,
} from '../types/atlas.ts';

export interface YouTubePerspectiveOption {
  id: YouTubeContentPerspective;
  label: string;
  shortLabel: string;
  description: string;
}

export const YOUTUBE_PERSPECTIVE_OPTIONS: YouTubePerspectiveOption[] = [
  {
    id: 'all',
    label: 'All Perspectives',
    shortLabel: 'All',
    description: 'News, tourism, culture, leisure & social life',
  },
  {
    id: 'tourism',
    label: 'Tourism & Travel',
    shortLabel: 'Tourism',
    description: 'Destinations, landscapes, travel guides & nature',
  },
  {
    id: 'leisure',
    label: 'Culture & Leisure',
    shortLabel: 'Culture',
    description: 'Cuisine, music, art, festivals & lifestyle',
  },
  {
    id: 'social',
    label: 'Social & Life',
    shortLabel: 'Social',
    description: 'Daily life vlogs, local creators & street voices',
  },
  {
    id: 'news',
    label: 'News & Affairs',
    shortLabel: 'News',
    description: 'Current headlines, reporting & national updates',
  },
  {
    id: 'economy',
    label: 'Economy & Tech',
    shortLabel: 'Economy',
    description: 'Business, startups, trade & infrastructure',
  },
  {
    id: 'sports',
    label: 'Sports & Events',
    shortLabel: 'Sports',
    description: 'Football, athletics, stadium culture & highlights',
  },
];

export function normalizeYouTubePerspective(raw: unknown): YouTubeContentPerspective {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    val === 'all' ||
    val === 'news' ||
    val === 'tourism' ||
    val === 'leisure' ||
    val === 'social' ||
    val === 'economy' ||
    val === 'sports'
  ) {
    return val;
  }
  return 'all';
}

export function formatPerspectiveLabel(
  perspective: YouTubeContentPerspective | undefined
): string {
  switch (perspective) {
    case 'all':
      return 'All Perspectives';
    case 'tourism':
      return 'Tourism';
    case 'leisure':
      return 'Culture & Leisure';
    case 'social':
      return 'Social & Life';
    case 'economy':
      return 'Economy';
    case 'sports':
      return 'Sports';
    case 'news':
    default:
      return 'News';
  }
}

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_CHANNEL_ID_RE = /^[A-Za-z0-9_-]{16,32}$/;

/**
 * Verified public YouTube news broadcasters mapped by country ISO3 and region.
 * Every channelId listed here resolves via YouTube's official Atom RSS feed and channel URL.
 */
export const VERIFIED_YOUTUBE_NEWS_CHANNELS: YouTubeNewsChannel[] = [
  {
    channelId: 'UC1_E8NeF5QHY2dtdLRBCCLA',
    name: 'Africanews',
    scopeLabel: 'Pan-African News',
    regionTag: 'Africa',
    regionMatches: ['africa', 'north africa', 'west africa', 'east africa', 'central africa', 'southern africa'],
  },
  {
    channelId: 'UC8yH-uI81UUtEMDsowQyx1g',
    name: 'SABC News',
    scopeLabel: 'South Africa & SADC',
    regionTag: 'Southern Africa',
    iso3Matches: ['ZAF', 'NAM', 'BWA', 'ZWE', 'LSO', 'SWZ', 'MOZ', 'ZMB'],
    regionMatches: ['southern africa', 'africa'],
  },
  {
    channelId: 'UCEXGDNclvmg6RW0vipJYsTQ',
    name: 'Channels Television',
    scopeLabel: 'Nigeria & West Africa',
    regionTag: 'West Africa',
    iso3Matches: ['NGA', 'GHA', 'SEN', 'CIV', 'BEN', 'TGO', 'CMR'],
    regionMatches: ['west africa', 'africa'],
  },
  {
    channelId: 'UChBQgieUidXV1CmDxSdRm3g',
    name: 'Citizen TV Kenya',
    scopeLabel: 'Kenya & East Africa',
    regionTag: 'East Africa',
    iso3Matches: ['KEN', 'TZA', 'UGA', 'RWA', 'ETH', 'SOM', 'SSD'],
    regionMatches: ['east africa', 'africa'],
  },
  {
    channelId: 'UCqBJ47FjJcl61fmSbcadAVg',
    name: 'NTV Kenya',
    scopeLabel: 'East Africa News',
    regionTag: 'East Africa',
    iso3Matches: ['KEN', 'UGA', 'TZA', 'RWA'],
    regionMatches: ['east africa'],
  },
  {
    channelId: 'UCNye-wNBqNL5ZzHSJj3l8Bg',
    name: 'Al Jazeera English',
    scopeLabel: 'MENA, Africa & Global',
    regionTag: 'Global',
    iso3Matches: ['EGY', 'MAR', 'DZA', 'TUN', 'LBY', 'SDN', 'SAU', 'ARE', 'QAT', 'JOR', 'TUR'],
    regionMatches: ['north africa', 'africa', 'asia', 'global', 'middle east'],
  },
  {
    channelId: 'UCQfwfsi5VrQ8yKZ-UWmAEFg',
    name: 'France 24 English',
    scopeLabel: 'Europe, Africa & World',
    regionTag: 'Europe & Africa',
    iso3Matches: ['FRA', 'MAR', 'DZA', 'TUN', 'SEN', 'CIV', 'CMR', 'COD', 'BEL', 'CHE'],
    regionMatches: ['europe', 'africa', 'north africa', 'west africa', 'central africa', 'global'],
  },
  {
    channelId: 'UC16niRr50-MSBwiO3YDb3RA',
    name: 'BBC News',
    scopeLabel: 'UK, Europe & World',
    regionTag: 'Europe',
    iso3Matches: ['GBR', 'IRL'],
    regionMatches: ['europe', 'global'],
  },
  {
    channelId: 'UCknLrEdhRCp1aegoMqRaCZg',
    name: 'DW News',
    scopeLabel: 'Germany, Europe & World',
    regionTag: 'Europe',
    iso3Matches: ['DEU', 'AUT', 'CHE', 'POL', 'NLD'],
    regionMatches: ['europe', 'africa', 'global'],
  },
  {
    channelId: 'UCSrZ3UV4jOidv8ppoVuvW9Q',
    name: 'Euronews',
    scopeLabel: 'Pan-European News',
    regionTag: 'Europe',
    iso3Matches: ['ITA', 'ESP', 'PRT', 'GRC', 'SWE', 'NOR', 'FIN', 'UKR', 'ROU'],
    regionMatches: ['europe'],
  },
  {
    channelId: 'UCoMdktPbSTixAyNGwb-UYkQ',
    name: 'Sky News',
    scopeLabel: 'UK & Breaking World',
    regionTag: 'Europe',
    iso3Matches: ['GBR'],
    regionMatches: ['europe'],
  },
  {
    channelId: 'UCo8bcnLyZH8tBIH9V1mLgqQ',
    name: 'CNA',
    scopeLabel: 'Asia-Pacific & Trade',
    regionTag: 'Asia',
    iso3Matches: ['SGP', 'MYS', 'IDN', 'THA', 'VNM', 'PHL', 'CHN', 'KOR', 'TWN'],
    regionMatches: ['asia', 'southeastern asia', 'eastern asia'],
  },
  {
    channelId: 'UC_gUM8rL-Lrg6O3adPW9K1g',
    name: 'WION',
    scopeLabel: 'South Asia & World',
    regionTag: 'Asia',
    iso3Matches: ['IND', 'PAK', 'BGD', 'LKA', 'NPL'],
    regionMatches: ['asia', 'southern asia'],
  },
  {
    channelId: 'UCSPEjw8F2nQDtmUKPFNF7_A',
    name: 'NHK World-Japan',
    scopeLabel: 'Japan & East Asia',
    regionTag: 'Asia',
    iso3Matches: ['JPN', 'KOR'],
    regionMatches: ['asia', 'eastern asia'],
  },
  {
    channelId: 'UCVgO39Bk5sMo66-6o6Spn6Q',
    name: 'ABC News Australia',
    scopeLabel: 'Australia & Pacific',
    regionTag: 'Oceania',
    iso3Matches: ['AUS', 'NZL', 'PNG', 'FJI'],
    regionMatches: ['oceania'],
  },
  {
    channelId: 'UC6ZFN9Tx6xh-skXCuRHCDpQ',
    name: 'PBS NewsHour',
    scopeLabel: 'United States & World',
    regionTag: 'Americas',
    iso3Matches: ['USA', 'MEX'],
    regionMatches: ['north_america', 'americas', 'north america'],
  },
  {
    channelId: 'UCuFFtHWoLl5fauMMD5Ww2jA',
    name: 'CBC News',
    scopeLabel: 'Canada & North America',
    regionTag: 'Americas',
    iso3Matches: ['CAN', 'USA'],
    regionMatches: ['north_america', 'americas', 'north america'],
  },
  {
    channelId: 'UChqUTb7kYRX8-EiaN3XFrSQ',
    name: 'Reuters',
    scopeLabel: 'Global Markets & Trade',
    regionTag: 'Global',
    regionMatches: ['global', 'south_america', 'south america', 'americas'],
  },
  {
    channelId: 'UC52X5wxOL_s5yw0dQk7NtgA',
    name: 'Associated Press',
    scopeLabel: 'Global Breaking News',
    regionTag: 'Global',
    regionMatches: ['global', 'south_america', 'south america', 'north_america'],
  },
];

export function isValidYouTubeVideoId(id: unknown): id is string {
  return typeof id === 'string' && YOUTUBE_VIDEO_ID_RE.test(id);
}

export function isValidYouTubeChannelId(id: unknown): id is string {
  return typeof id === 'string' && YOUTUBE_CHANNEL_ID_RE.test(id);
}

export function buildYouTubeThumbnailUrl(videoId: string): string {
  if (!isValidYouTubeVideoId(videoId)) return '';
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function buildYouTubeEmbedUrl(videoId: string, autoplay = false): string | null {
  if (!isValidYouTubeVideoId(videoId)) return null;
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  if (autoplay) {
    params.set('autoplay', '1');
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function buildYouTubeWatchUrl(videoId: string): string | null {
  if (!isValidYouTubeVideoId(videoId)) return null;
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function buildYouTubeChannelUrl(channelId: string): string | null {
  if (!isValidYouTubeChannelId(channelId)) return null;
  return `https://www.youtube.com/channel/${channelId}`;
}

export function buildYouTubePerspectiveQuery(
  areaName: string,
  perspective: YouTubeContentPerspective
): string {
  const cleanArea = areaName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 90);
  if (!cleanArea) return 'world culture travel news';

  switch (perspective) {
    case 'tourism':
      return `${cleanArea} travel guide tourism destinations things to do`;
    case 'leisure':
      return `${cleanArea} food culture music lifestyle documentary`;
    case 'social':
      return `${cleanArea} daily life vlog street interview local creators`;
    case 'economy':
      return `${cleanArea} economy business innovation infrastructure`;
    case 'sports':
      return `${cleanArea} sports football athletics highlights culture`;
    case 'all':
      return `${cleanArea} travel culture daily life news`;
    case 'news':
    default:
      return `${cleanArea} latest news today`;
  }
}

export function buildMultiPerspectiveQueries(
  areaName: string
): Array<{ perspective: Exclude<YouTubeContentPerspective, 'all'>; query: string }> {
  const perspectives: Array<Exclude<YouTubeContentPerspective, 'all'>> = [
    'tourism',
    'leisure',
    'social',
    'news',
  ];
  return perspectives.map((perspective) => ({
    perspective,
    query: buildYouTubePerspectiveQuery(areaName, perspective),
  }));
}

export function classifyVideoPerspective(
  title: string,
  fallback: Exclude<YouTubeContentPerspective, 'all'> = 'news'
): Exclude<YouTubeContentPerspective, 'all'> {
  const lower = title.toLowerCase();
  if (
    /\b(football|soccer|rugby|cricket|stadium|highlights|goals|match|afcon|fifa|marathon|athletics|olympics|championship|premier league|basketball)\b/.test(
      lower
    )
  ) {
    return 'sports';
  }
  if (
    /\b(vlog|day in the life|living in|daily life|street interview|locals|reaction|tiktok|trending|viral|podcast|creator|expat|moving to|cost of living|meet the)\b/.test(
      lower
    )
  ) {
    return 'social';
  }
  if (
    /\b(street food|food|cuisine|recipe|music|amapiano|afrobeats|festival|concert|art|museum|dance|nightlife|fashion|restaurant|cooking|culture|heritage|cinema|film)\b/.test(
      lower
    )
  ) {
    return 'leisure';
  }
  if (
    /\b(travel|tourism|visit|places to visit|things to do|guide|safari|beach|island|resort|national park|itinerary|backpacking|hotel|scenic|4k walk|drone|city tour|guided tour)\b/.test(
      lower
    )
  ) {
    return 'tourism';
  }
  if (
    /\b(economy|gdp|startup|business|tech|investment|trade|market|bank|inflation|industry|infrastructure|port|energy)\b/.test(
      lower
    )
  ) {
    return 'economy';
  }
  return fallback;
}

/**
 * Round-robin interleaves videos from multiple perspective buckets so the default
 * "All Perspectives" view immediately showcases tourism, culture, social life, and news.
 */
export function interleavePerspectiveVideos(
  batches: Array<{
    perspective: Exclude<YouTubeContentPerspective, 'all'>;
    videos: YouTubeVideoItem[];
  }>,
  limit = 16
): YouTubeVideoItem[] {
  const merged: YouTubeVideoItem[] = [];
  const seen = new Set<string>();
  const maxBatchLen = batches.reduce((acc, b) => Math.max(acc, b.videos.length), 0);

  for (let idx = 0; idx < maxBatchLen && merged.length < limit; idx++) {
    for (const batch of batches) {
      if (merged.length >= limit) break;
      const vid = batch.videos[idx];
      if (!vid || seen.has(vid.videoId)) continue;
      seen.add(vid.videoId);
      merged.push({
        ...vid,
        perspective: vid.perspective ?? classifyVideoPerspective(vid.title, batch.perspective),
      });
    }
  }

  return merged;
}

export function buildYouTubeNewsQuery(
  ctx: Pick<YouTubeNewsContext, 'areaName' | 'kind' | 'queryOverride' | 'perspective'>
): string {
  if (ctx.queryOverride && ctx.queryOverride.trim()) {
    return ctx.queryOverride.trim().slice(0, 140);
  }
  const cleanArea = ctx.areaName.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 90);
  if (!cleanArea) return 'world latest news today';

  switch (ctx.kind) {
    case 'corridor':
      return `${cleanArea} shipping trade logistics news`;
    case 'disruption':
      return `${cleanArea} weather alert disaster news update`;
    case 'turmoil':
      return `${cleanArea} ocean storm tsunami news update`;
    case 'region':
      return ctx.perspective && ctx.perspective !== 'news'
        ? buildYouTubePerspectiveQuery(cleanArea, ctx.perspective)
        : `${cleanArea} latest breaking news economy today`;
    case 'country':
    default:
      return ctx.perspective
        ? buildYouTubePerspectiveQuery(cleanArea, ctx.perspective)
        : `${cleanArea} latest news today`;
  }
}

export function getNewsChannelsForContext(params: {
  iso3?: string;
  region?: string;
  limit?: number;
}): YouTubeNewsChannel[] {
  const upperIso3 = (params.iso3 || '').trim().toUpperCase();
  const lowerRegion = (params.region || '').trim().toLowerCase();
  const limit = params.limit ?? 6;

  const scored = VERIFIED_YOUTUBE_NEWS_CHANNELS.map((ch, idx) => {
    let score = 0;
    const isGlobalNetwork = Boolean(ch.regionMatches?.includes('global'));
    if (upperIso3 && ch.iso3Matches?.includes(upperIso3)) {
      score += 100;
    }
    if (
      lowerRegion &&
      ch.regionMatches?.some(
        (r) => r !== 'global' && (lowerRegion.includes(r) || r.includes(lowerRegion))
      )
    ) {
      score += isGlobalNetwork ? 32 : 55;
    }
    if (isGlobalNetwork) {
      score += 10;
    }
    return { ch, score, idx };
  });

  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, limit).map((s) => s.ch);
}

const GENERIC_AREA_STOPWORDS = new Set([
  'latest',
  'breaking',
  'news',
  'today',
  'economy',
  'business',
  'infrastructure',
  'update',
  'world',
  'global',
  'republic',
  'democratic',
  'kingdom',
  'states',
  'united',
  'federation',
  'islands',
  'island',
  'north',
  'south',
  'east',
  'west',
  'central',
  'southern',
  'northern',
  'eastern',
  'western',
]);

const ISO3_NEWS_ALIASES: Record<string, string[]> = {
  ZAF: ['south africa', 'south african', 'pretoria', 'johannesburg', 'cape town', 'eskom', 'sabc'],
  NGA: ['nigeria', 'nigerian', 'abuja', 'lagos'],
  KEN: ['kenya', 'kenyan', 'nairobi', 'ruto'],
  EGY: ['egypt', 'egyptian', 'cairo', 'suez'],
  ETH: ['ethiopia', 'ethiopian', 'addis ababa'],
  GHA: ['ghana', 'ghanaian', 'accra'],
  COD: ['congo', 'drc', 'kinshasa', 'goma', 'congolese'],
  COG: ['congo', 'brazzaville'],
  CIV: ['ivory coast', 'cote d ivoire', 'abidjan', 'ivorian'],
  MAR: ['morocco', 'moroccan', 'rabat', 'casablanca'],
  TZA: ['tanzania', 'tanzanian', 'dar es salaam', 'dodoma'],
  RWA: ['rwanda', 'rwandan', 'kigali'],
  UGA: ['uganda', 'ugandan', 'kampala'],
  SEN: ['senegal', 'senegalese', 'dakar'],
  DZA: ['algeria', 'algerian', 'algiers'],
  TUN: ['tunisia', 'tunisian', 'tunis'],
  BWA: ['botswana', 'gaborone'],
  NAM: ['namibia', 'namibian', 'windhoek'],
  ZMB: ['zambia', 'zambian', 'lusaka'],
  ZWE: ['zimbabwe', 'zimbabwean', 'harare'],
  MOZ: ['mozambique', 'mozambican', 'maputo'],
  AGO: ['angola', 'angolan', 'luanda'],
  LSO: ['lesotho', 'maseru', 'basotho'],
  SWZ: ['eswatini', 'swaziland', 'mbabane'],
  USA: ['united states', 'u s', 'usa', 'american', 'washington'],
  GBR: ['united kingdom', 'uk', 'britain', 'british', 'london'],
  ARE: ['uae', 'emirates', 'dubai', 'abu dhabi'],
  CHN: ['china', 'chinese', 'beijing'],
  IND: ['india', 'indian', 'new delhi', 'mumbai'],
  JPN: ['japan', 'japanese', 'tokyo'],
  DEU: ['germany', 'german', 'berlin'],
  FRA: ['france', 'french', 'paris'],
  BRA: ['brazil', 'brazilian', 'brasilia'],
};

function normalizeMatchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Checks whether a YouTube video headline plausibly relates to a country or region.
 */
export function titleMatchesNewsArea(
  title: string,
  areaName: string,
  iso3?: string
): boolean {
  const normTitle = ` ${normalizeMatchText(title)} `;
  if (normTitle.trim().length === 0) return false;

  const normArea = normalizeMatchText(areaName);
  if (!normArea || normArea === 'global' || normArea === 'global view' || normArea === 'world') {
    return true;
  }

  if (normTitle.includes(` ${normArea} `)) {
    return true;
  }

  const upperIso = (iso3 || '').trim().toUpperCase();
  const aliases = upperIso ? ISO3_NEWS_ALIASES[upperIso] : undefined;
  if (aliases?.some((alias) => normTitle.includes(` ${alias} `))) {
    return true;
  }

  const meaningfulTokens = normArea
    .split(' ')
    .filter((tok) => tok.length >= 4 && !GENERIC_AREA_STOPWORDS.has(tok));

  for (const token of meaningfulTokens) {
    const stem = token.length >= 6 ? token.slice(0, -1) : token;
    if (normTitle.includes(` ${token}`) || (stem.length >= 5 && normTitle.includes(` ${stem}`))) {
      return true;
    }
  }

  return false;
}

function readYtText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const rec = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof rec.simpleText === 'string') return rec.simpleText.trim();
  if (Array.isArray(rec.runs)) {
    return rec.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function walkForVideoRenderers(node: unknown, out: Record<string, unknown>[], maxNodes: number): void {
  if (!node || typeof node !== 'object' || out.length >= maxNodes) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      walkForVideoRenderers(item, out, maxNodes);
      if (out.length >= maxNodes) return;
    }
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as Record<string, unknown>);
    if (out.length >= maxNodes) return;
  }
  for (const key of Object.keys(obj)) {
    if (key === 'videoRenderer') continue;
    walkForVideoRenderers(obj[key], out, maxNodes);
    if (out.length >= maxNodes) return;
  }
}

/**
 * Extracts real YouTube video entries from the ytInitialData JSON payload embedded in YouTube search HTML.
 */
export function parseYouTubeInitialDataVideos(html: string, limit = 10): YouTubeVideoItem[] {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  let jsonStart = -1;
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx !== -1) {
      jsonStart = idx + marker.length;
      break;
    }
  }
  if (jsonStart === -1) return [];

  // Extract balanced top-level JSON object starting at jsonStart
  const braceStart = html.indexOf('{', jsonStart);
  if (braceStart === -1) return [];

  let depth = 0;
  let inString = false;
  let escaped = false;
  let braceEnd = -1;
  for (let i = braceStart; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        braceEnd = i;
        break;
      }
    }
  }

  if (braceEnd === -1) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(html.slice(braceStart, braceEnd + 1));
  } catch {
    return [];
  }

  const renderers: Record<string, unknown>[] = [];
  walkForVideoRenderers(parsed, renderers, limit * 3);

  const videos: YouTubeVideoItem[] = [];
  const seen = new Set<string>();

  for (const r of renderers) {
    if (videos.length >= limit) break;
    const videoId = r.videoId;
    if (!isValidYouTubeVideoId(videoId) || seen.has(videoId)) continue;

    const title = readYtText(r.title).slice(0, 140);
    if (!title) continue;

    const channelName =
      readYtText(r.ownerText) ||
      readYtText(r.longBylineText) ||
      readYtText(r.shortBylineText) ||
      'YouTube News';

    let channelId: string | null = null;
    const ownerRuns = (r.ownerText as { runs?: Array<{ navigationEndpoint?: { browseEndpoint?: { browseId?: unknown } } }> })?.runs;
    const rawBrowseId = ownerRuns?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
    if (isValidYouTubeChannelId(rawBrowseId)) {
      channelId = rawBrowseId;
    }

    const publishedText = readYtText(r.publishedTimeText) || '';
    const durationText = readYtText(r.lengthText) || null;
    const viewCountText = readYtText(r.shortViewCountText) || readYtText(r.viewCountText) || null;

    const badges = Array.isArray(r.badges) ? r.badges : [];
    const isLive =
      !durationText ||
      badges.some((b) => {
        const label = (b as { metadataBadgeRenderer?: { label?: unknown; style?: unknown } })
          ?.metadataBadgeRenderer;
        return (
          label?.style === 'BADGE_STYLE_TYPE_LIVE_NOW' ||
          String(label?.label || '').toUpperCase().includes('LIVE')
        );
      });

    seen.add(videoId);
    videos.push({
      videoId,
      title,
      channelName: channelName.slice(0, 80),
      channelId,
      publishedText: publishedText || (isLive ? 'Live now' : 'Recent'),
      durationText: isLive ? 'LIVE' : durationText,
      viewCountText,
      thumbnailUrl: buildYouTubeThumbnailUrl(videoId),
      isLive,
      sourceKind: 'search',
    });
  }

  return videos;
}

function decodeXmlBasic(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export function formatRelativeYouTubeDate(isoDate: string | null | undefined, nowMs = Date.now()): string {
  if (!isoDate) return 'Recent';
  const parsed = Date.parse(isoDate);
  if (!Number.isFinite(parsed)) return 'Recent';
  const diffMin = Math.max(1, Math.round((nowMs - parsed) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.round(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(parsed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Parses official YouTube Atom RSS XML (`https://www.youtube.com/feeds/videos.xml?channel_id=...`).
 */
export function parseYouTubeChannelRss(
  xml: string,
  channel: Pick<YouTubeNewsChannel, 'channelId' | 'name'>,
  limit = 6,
  nowMs = Date.now()
): YouTubeVideoItem[] {
  const entries: YouTubeVideoItem[] = [];
  const seen = new Set<string>();
  const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRe.exec(xml)) !== null && entries.length < limit) {
    const block = match[1];
    const vidMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/i);
    const authorMatch = block.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i);

    const videoId = vidMatch?.[1]?.trim();
    if (!isValidYouTubeVideoId(videoId) || seen.has(videoId)) continue;

    const title = titleMatch ? decodeXmlBasic(titleMatch[1]).slice(0, 140) : '';
    if (!title) continue;

    seen.add(videoId);
    const channelName = authorMatch ? decodeXmlBasic(authorMatch[1]).slice(0, 80) : channel.name;
    entries.push({
      videoId,
      title,
      channelName,
      channelId: isValidYouTubeChannelId(channel.channelId) ? channel.channelId : null,
      publishedText: formatRelativeYouTubeDate(pubMatch?.[1]?.trim(), nowMs),
      durationText: null,
      viewCountText: null,
      thumbnailUrl: buildYouTubeThumbnailUrl(videoId),
      isLive: false,
      sourceKind: 'channel',
    });
  }

  return entries;
}

export interface MiniPlayerPosition {
  x: number;
  y: number;
}

export interface MiniPlayerDimensions {
  width: number;
  height: number;
}

/**
 * Clamps the draggable mini player cleanly inside safe viewport margins so it can never be lost off-screen.
 */
export function clampMiniPlayerPosition(
  pos: MiniPlayerPosition,
  panel: MiniPlayerDimensions,
  viewport: MiniPlayerDimensions,
  margin = 12
): MiniPlayerPosition {
  const topFloor = Math.max(margin, 68); // Clear TopBar
  const maxX = Math.max(margin, viewport.width - panel.width - margin);
  const maxY = Math.max(topFloor, viewport.height - panel.height - margin);
  return {
    x: Math.round(Math.max(margin, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(topFloor, Math.min(maxY, pos.y))),
  };
}

/**
 * Computes a non-overlapping default docking position for the floating YouTube mini player.
 * Anchors bottom-left above Legend/Summary when the right Country Drawer is open, or bottom-left by default.
 */
export function computeInitialMiniPlayerPosition(
  viewport: MiniPlayerDimensions,
  panel: MiniPlayerDimensions,
  preferLeft = true
): MiniPlayerPosition {
  const x = preferLeft ? 16 : Math.max(16, viewport.width - panel.width - 72);
  const y = Math.max(124, viewport.height - panel.height - 134);
  return clampMiniPlayerPosition({ x, y }, panel, viewport);
}
