/**
 * Country-name markers used to drop radio stations whose metadata clearly
 * belongs to a different nation than the one currently selected.
 */
const COUNTRY_MARKERS: Array<{ iso2: string; names: string[] }> = [
  { iso2: 'AF', names: ['afghanistan'] },
  { iso2: 'AL', names: ['albania'] },
  { iso2: 'DZ', names: ['algeria'] },
  { iso2: 'AR', names: ['argentina'] },
  { iso2: 'AU', names: ['australia'] },
  { iso2: 'AT', names: ['austria'] },
  { iso2: 'BD', names: ['bangladesh'] },
  { iso2: 'BE', names: ['belgium'] },
  { iso2: 'BR', names: ['brazil', 'brasil'] },
  { iso2: 'BG', names: ['bulgaria'] },
  { iso2: 'KH', names: ['cambodia'] },
  { iso2: 'CM', names: ['cameroon'] },
  { iso2: 'CA', names: ['canada'] },
  { iso2: 'CL', names: ['chile'] },
  { iso2: 'CN', names: ['china'] },
  { iso2: 'CO', names: ['colombia'] },
  { iso2: 'CD', names: ['congo', 'drc', 'dr congo'] },
  { iso2: 'CG', names: ['congo'] },
  { iso2: 'CR', names: ['costa rica'] },
  { iso2: 'HR', names: ['croatia'] },
  { iso2: 'CU', names: ['cuba'] },
  { iso2: 'CY', names: ['cyprus'] },
  { iso2: 'CZ', names: ['czech', 'czechia'] },
  { iso2: 'DK', names: ['denmark'] },
  { iso2: 'DO', names: ['dominican'] },
  { iso2: 'EC', names: ['ecuador'] },
  { iso2: 'EG', names: ['egypt'] },
  { iso2: 'SV', names: ['el salvador'] },
  { iso2: 'ET', names: ['ethiopia'] },
  { iso2: 'FI', names: ['finland'] },
  { iso2: 'FR', names: ['france', 'french'] },
  { iso2: 'DE', names: ['germany', 'deutschland'] },
  { iso2: 'GH', names: ['ghana'] },
  { iso2: 'GR', names: ['greece', 'greek'] },
  { iso2: 'GT', names: ['guatemala'] },
  { iso2: 'HT', names: ['haiti'] },
  { iso2: 'HN', names: ['honduras'] },
  { iso2: 'HK', names: ['hong kong'] },
  { iso2: 'HU', names: ['hungary'] },
  { iso2: 'IS', names: ['iceland'] },
  { iso2: 'IN', names: ['india'] },
  { iso2: 'ID', names: ['indonesia'] },
  { iso2: 'IR', names: ['iran'] },
  { iso2: 'IQ', names: ['iraq'] },
  { iso2: 'IE', names: ['ireland', 'irish'] },
  { iso2: 'IL', names: ['israel'] },
  { iso2: 'IT', names: ['italy', 'italia'] },
  { iso2: 'JM', names: ['jamaica', 'jamaican'] },
  { iso2: 'JP', names: ['japan', 'japanese'] },
  { iso2: 'KE', names: ['kenya', 'kenyan'] },
  { iso2: 'KR', names: ['korea', 'korean'] },
  { iso2: 'KW', names: ['kuwait'] },
  { iso2: 'LB', names: ['lebanon'] },
  { iso2: 'MY', names: ['malaysia'] },
  { iso2: 'MX', names: ['mexico', 'mexican'] },
  { iso2: 'MA', names: ['morocco'] },
  { iso2: 'MZ', names: ['mozambique'] },
  { iso2: 'MM', names: ['myanmar', 'burma'] },
  { iso2: 'NP', names: ['nepal'] },
  { iso2: 'NL', names: ['netherlands', 'dutch', 'holland'] },
  { iso2: 'NZ', names: ['new zealand'] },
  { iso2: 'NG', names: ['nigeria', 'nigerian'] },
  { iso2: 'NE', names: ['niger'] },
  { iso2: 'NO', names: ['norway'] },
  { iso2: 'PK', names: ['pakistan'] },
  { iso2: 'PA', names: ['panama'] },
  { iso2: 'PE', names: ['peru'] },
  { iso2: 'PH', names: ['philippines', 'filipino'] },
  { iso2: 'PL', names: ['poland', 'polish'] },
  { iso2: 'PT', names: ['portugal', 'portuguese'] },
  { iso2: 'PR', names: ['puerto rico'] },
  { iso2: 'RO', names: ['romania'] },
  { iso2: 'RU', names: ['russia', 'russian'] },
  { iso2: 'RW', names: ['rwanda'] },
  { iso2: 'SA', names: ['saudi'] },
  { iso2: 'SN', names: ['senegal'] },
  { iso2: 'RS', names: ['serbia'] },
  { iso2: 'SG', names: ['singapore'] },
  { iso2: 'SK', names: ['slovakia'] },
  { iso2: 'SI', names: ['slovenia'] },
  { iso2: 'ZA', names: ['south africa'] },
  { iso2: 'ES', names: ['spain', 'spanish'] },
  { iso2: 'LK', names: ['sri lanka'] },
  { iso2: 'SD', names: ['sudan'] },
  { iso2: 'SE', names: ['sweden', 'swedish'] },
  { iso2: 'CH', names: ['switzerland', 'swiss'] },
  { iso2: 'TW', names: ['taiwan'] },
  { iso2: 'TZ', names: ['tanzania'] },
  { iso2: 'TH', names: ['thailand', 'thai'] },
  { iso2: 'TT', names: ['trinidad'] },
  { iso2: 'TN', names: ['tunisia'] },
  { iso2: 'TR', names: ['turkey', 'turkish'] },
  { iso2: 'UG', names: ['uganda'] },
  { iso2: 'UA', names: ['ukraine'] },
  { iso2: 'AE', names: ['emirates', 'dubai', 'uae'] },
  { iso2: 'GB', names: ['united kingdom', 'britain', 'england', 'scotland', 'wales', 'british'] },
  { iso2: 'US', names: ['united states', 'america', 'american', 'usa'] },
  { iso2: 'UY', names: ['uruguay'] },
  { iso2: 'VE', names: ['venezuela'] },
  { iso2: 'VN', names: ['vietnam', 'vietnamese'] },
  { iso2: 'ZM', names: ['zambia'] },
  { iso2: 'ZW', names: ['zimbabwe'] },
];

const REGION_MARKERS: Array<{ iso2s: string[]; names: string[] }> = [
  {
    iso2s: ['JM', 'TT', 'BB', 'BS', 'HT', 'DO', 'CU', 'PR', 'GD', 'LC', 'VC', 'AG', 'DM', 'KN'],
    names: ['caribbean', 'carribean', 'west indies'],
  },
];

const SORTED_MARKERS = COUNTRY_MARKERS.flatMap((entry) =>
  entry.names.map((name) => ({ iso2: entry.iso2, name }))
).sort((a, b) => b.name.length - a.name.length);

function haystackOf(parts: Array<string | undefined | null>): string {
  return parts
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  if (!phrase) return false;
  return (` ${haystack} `).includes(` ${phrase} `);
}

export function selectedCountryAliases(iso2: string, countryName: string): string[] {
  const upper = iso2.trim().toUpperCase();
  const aliases = new Set<string>();
  const normalizedName = haystackOf([countryName]);
  if (normalizedName) aliases.add(normalizedName);
  for (const entry of COUNTRY_MARKERS) {
    if (entry.iso2 === upper) {
      entry.names.forEach((name) => aliases.add(name));
    }
  }
  if (upper) aliases.add(upper.toLowerCase());
  return [...aliases];
}

/**
 * True when a station name or tags clearly point at a different nation.
 */
export function stationIndicatesForeignCountry(
  raw: { name?: string; tags?: string; country?: string; countrycode?: string },
  iso2: string,
  _countryName: string
): boolean {
  const selected = iso2.trim().toUpperCase();
  // Use name/tags only. Radio Browser often stamps the selected country onto foreign streams.
  const haystack = haystackOf([raw.name, raw.tags]);
  if (!haystack) return false;

  for (const marker of SORTED_MARKERS) {
    if (marker.iso2 === selected) continue;
    if (containsPhrase(haystack, marker.name)) return true;
  }

  for (const region of REGION_MARKERS) {
    if (region.iso2s.includes(selected)) continue;
    if (region.names.some((name) => containsPhrase(haystack, name))) return true;
  }

  return false;
}
