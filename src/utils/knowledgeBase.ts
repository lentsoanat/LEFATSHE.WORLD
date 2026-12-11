import type {
  CountryMetadata,
  ExternalPortalLink,
  KnowledgeInterestCategory,
} from '../types/atlas';

export interface KnowledgeCategoryMeta {
  id: KnowledgeInterestCategory;
  shortLabel: string;
  tagline: string;
  accentClass: string;
}

export const KNOWLEDGE_INTEREST_CATEGORIES: KnowledgeCategoryMeta[] = [
  {
    id: 'Data Science & Open Data',
    shortLabel: 'Data Science',
    tagline: 'Kaggle datasets, ML repositories, code & structured open data',
    accentClass: 'text-cyan-700 dark:text-cyan-300',
  },
  {
    id: 'Arts & Culture',
    shortLabel: 'Arts & Culture',
    tagline: 'Museums, exhibitions, archives, cinema, music & living traditions',
    accentClass: 'text-fuchsia-700 dark:text-fuchsia-300',
  },
  {
    id: 'Sites & Heritage',
    shortLabel: 'Sites & Heritage',
    tagline: 'UNESCO World Heritage, landmarks, national parks & biodiversity',
    accentClass: 'text-amber-700 dark:text-amber-300',
  },
  {
    id: 'Travel & Geography',
    shortLabel: 'Travel & Maps',
    tagline: 'Destination guides, open street maps, terrain & reference profiles',
    accentClass: 'text-teal-700 dark:text-teal-300',
  },
  {
    id: 'Economy & Trade',
    shortLabel: 'Economy & Trade',
    tagline: 'Macro indicators, bilateral exports, tariffs & development banks',
    accentClass: 'text-sky-700 dark:text-sky-300',
  },
  {
    id: 'Science & Research',
    shortLabel: 'Science & Research',
    tagline: 'Scholarly papers, preprints, citations & R&D education statistics',
    accentClass: 'text-indigo-700 dark:text-indigo-300',
  },
  {
    id: 'Society & Governance',
    shortLabel: 'Society & Civic',
    tagline: 'UN demographics, press freedom, transparency & humanitarian briefs',
    accentClass: 'text-violet-700 dark:text-violet-300',
  },
  {
    id: 'Health & Climate',
    shortLabel: 'Health & Climate',
    tagline: 'Public health, emissions pledges, biomedical literature & Earth observation',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
  },
];

function slugifyName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const CIA_FACTBOOK_SLUG_OVERRIDES: Record<string, string> = {
  BHS: 'bahamas-the',
  BOL: 'bolivia',
  BRN: 'brunei',
  CAF: 'central-african-republic',
  CIV: 'cote-divoire',
  COD: 'congo-democratic-republic-of-the',
  COG: 'congo-republic-of-the',
  CPV: 'cabo-verde',
  CZE: 'czechia',
  GBR: 'united-kingdom',
  GMB: 'gambia-the',
  GNB: 'guinea-bissau',
  GNQ: 'equatorial-guinea',
  IRN: 'iran',
  KOR: 'korea-south',
  LAO: 'laos',
  MDA: 'moldova',
  MKD: 'north-macedonia',
  MMR: 'burma',
  PRK: 'korea-north',
  PSE: 'west-bank',
  RUS: 'russia',
  STP: 'sao-tome-and-principe',
  SWZ: 'eswatini',
  SYR: 'syria',
  TLS: 'timor-leste',
  TUR: 'turkey-turkiye',
  TWN: 'taiwan',
  TZA: 'tanzania',
  USA: 'united-states',
  VEN: 'venezuela',
  VNM: 'vietnam',
};

const OWID_SLUG_OVERRIDES: Record<string, string> = {
  BOL: 'bolivia',
  BRN: 'brunei',
  CIV: 'cote-divoire',
  COD: 'democratic-republic-of-congo',
  COG: 'congo',
  CPV: 'cape-verde',
  CZE: 'czechia',
  GBR: 'united-kingdom',
  IRN: 'iran',
  KOR: 'south-korea',
  LAO: 'laos',
  MDA: 'moldova',
  MKD: 'north-macedonia',
  PRK: 'north-korea',
  RUS: 'russia',
  SWZ: 'eswatini',
  SYR: 'syria',
  TZA: 'tanzania',
  USA: 'united-states',
  VEN: 'venezuela',
  VNM: 'vietnam',
};

/**
 * Generates a curated, 40-platform country-targeted Knowledge Base
 * organized by user interest (Data Science including Kaggle, Arts & Culture,
 * Sites & Heritage, Travel & Geography, Economy & Trade, Science & Research,
 * Society & Governance, and Health & Climate).
 */
export function buildCountryKnowledgeBase(
  country: Pick<CountryMetadata, 'name' | 'cca2' | 'cca3' | 'ccn3' | 'isSovereignAfrica'>
): ExternalPortalLink[] {
  const iso2Lower = (country.cca2 || '').toLowerCase();
  const iso2Upper = (country.cca2 || '').toUpperCase();
  const iso3Upper = (country.cca3 || '').toUpperCase();
  const iso3Lower = (country.cca3 || '').toLowerCase();
  const rawCcn3 = (country.ccn3 || '').trim();
  const ccn3 = /^\d{1,3}$/.test(rawCcn3) ? rawCcn3.padStart(3, '0') : '';
  const slug = slugifyName(country.name);
  const ciaSlug = CIA_FACTBOOK_SLUG_OVERRIDES[iso3Upper] ?? slug;
  const owidSlug = OWID_SLUG_OVERRIDES[iso3Upper] ?? slug;
  const wikiTitle = encodeURIComponent(country.name.replace(/\s+/g, '_'));
  const encodedName = encodeURIComponent(country.name);
  const plusName = encodeURIComponent(country.name).replace(/%20/g, '+');

  return [
    // 1. Data Science & Open Data
    {
      id: 'kaggle',
      name: 'Kaggle',
      category: 'Data Science & Open Data',
      domain: 'kaggle.com',
      interestFocus: 'Datasets & ML Notebooks',
      description: `Community datasets, exploratory notebooks, and machine learning projects about ${country.name}`,
      url: `https://www.kaggle.com/search?q=${encodedName}`,
      featured: true,
      keywords: ['ml', 'ai', 'csv', 'notebooks', 'competitions', 'analytics', 'python'],
    },
    {
      id: 'huggingface-datasets',
      name: 'Hugging Face Datasets',
      category: 'Data Science & Open Data',
      domain: 'huggingface.co',
      interestFocus: 'AI & NLP Corpora',
      description: `Open language, geospatial, tabular, and multimodal AI datasets referencing ${country.name}`,
      url: `https://huggingface.co/datasets?search=${encodedName}`,
      featured: true,
      keywords: ['ai', 'llm', 'nlp', 'parquet', 'machine learning'],
    },
    {
      id: 'google-dataset-search',
      name: 'Google Dataset Search',
      category: 'Data Science & Open Data',
      domain: 'datasetsearch.research.google.com',
      interestFocus: 'Cross-Portal Index',
      description: `Federated search across university, civic, and scientific open data portals for ${country.name}`,
      url: `https://datasetsearch.research.google.com/search?query=${encodedName}`,
      keywords: ['open data', 'government', 'research data', 'schema'],
    },
    {
      id: 'github-open-data',
      name: 'GitHub Open Data & Civic Code',
      category: 'Data Science & Open Data',
      domain: 'github.com',
      interestFocus: 'Repos & GeoJSON',
      description: `Open-source civic datasets, boundary shapefiles, APIs, and analytics code for ${country.name}`,
      url: `https://github.com/search?q=${plusName}+dataset&type=repositories`,
      keywords: ['code', 'geojson', 'open source', 'shapefiles', 'developers'],
    },
    {
      id: 'owid',
      name: 'Our World in Data',
      category: 'Data Science & Open Data',
      domain: 'ourworldindata.org',
      interestFocus: 'Long-Run Charts',
      description: `Research-grade long-run datasets on energy, living standards, tech adoption, and demographics`,
      url: `https://ourworldindata.org/country/${owidSlug}`,
      featured: true,
      keywords: ['charts', 'statistics', 'energy', 'development', 'csv'],
    },
    {
      id: 'wikidata',
      name: 'Wikidata Knowledge Graph',
      category: 'Data Science & Open Data',
      domain: 'wikidata.org',
      interestFocus: 'Linked Open Data',
      description: `Machine-readable civic facts, SPARQL entities, leaders, cities, and multilingual identifiers`,
      url: `https://www.wikidata.org/w/index.php?search=${encodedName}`,
      inAppSourceId: 'wikidata-civic',
      keywords: ['sparql', 'ontology', 'structured', 'entities', 'civic'],
    },

    // 2. Arts & Culture
    {
      id: 'google-arts-culture',
      name: 'Google Arts & Culture',
      category: 'Arts & Culture',
      domain: 'artsandculture.google.com',
      interestFocus: 'Virtual Exhibitions',
      description: `Curated museum collections, high-resolution artworks, cultural stories, and street-view galleries`,
      url: `https://artsandculture.google.com/search?q=${encodedName}`,
      featured: true,
      keywords: ['museums', 'paintings', 'exhibitions', 'art', 'culture', 'heritage'],
    },
    {
      id: 'unesco-ich',
      name: 'UNESCO Intangible Heritage',
      category: 'Arts & Culture',
      domain: 'ich.unesco.org',
      interestFocus: 'Living Traditions',
      description: `Music, oral traditions, festivals, crafts, dance, and culinary heritage from ${country.name}`,
      url: `https://ich.unesco.org/en/lists?text=${encodedName}`,
      featured: true,
      keywords: ['music', 'festivals', 'crafts', 'folklore', 'traditions'],
    },
    {
      id: 'wikimedia-commons',
      name: 'Wikimedia Commons',
      category: 'Arts & Culture',
      domain: 'commons.wikimedia.org',
      interestFocus: 'Cultural Media Archive',
      description: `Open-license cultural photography, historic maps, architecture, audio recordings, and art`,
      url: `https://commons.wikimedia.org/w/index.php?search=${encodedName}`,
      keywords: ['photos', 'images', 'audio', 'creative commons', 'history'],
    },
    {
      id: 'smithsonian-open-access',
      name: 'Smithsonian Open Access',
      category: 'Arts & Culture',
      domain: 'si.edu',
      interestFocus: 'Museum Artifacts',
      description: `Digitized museum objects, cultural artifacts, botanical specimens, and archival media`,
      url: `https://www.si.edu/search/collection-images?edan_q=${encodedName}`,
      keywords: ['artifacts', 'museum', 'collection', 'history', 'design'],
    },
    {
      id: 'met-museum',
      name: 'The Met Collection',
      category: 'Arts & Culture',
      domain: 'metmuseum.org',
      interestFocus: 'Fine Arts & Textiles',
      description: `Sculpture, textiles, ceramics, jewelry, and historical artworks connected to ${country.name}`,
      url: `https://www.metmuseum.org/art/collection/search?q=${encodedName}`,
      keywords: ['art', 'sculpture', 'textiles', 'antiquities', 'gallery'],
    },
    {
      id: 'internet-archive',
      name: 'Internet Archive',
      category: 'Arts & Culture',
      domain: 'archive.org',
      interestFocus: 'Books, Film & Radio',
      description: `Digitized historical books, cinema, classic music recordings, and broadcast archives`,
      url: `https://archive.org/search?query=${encodedName}`,
      keywords: ['books', 'cinema', 'film', 'music', 'newspapers', 'library'],
    },

    // 3. Sites & Heritage
    {
      id: 'unesco-whc',
      name: 'UNESCO World Heritage Sites',
      category: 'Sites & Heritage',
      domain: 'whc.unesco.org',
      interestFocus: 'World Heritage List',
      description: `Inscribed cultural monuments, archaeological sites, and natural wonders in ${country.name}`,
      url: `https://whc.unesco.org/en/list/?search=${encodedName}`,
      featured: true,
      keywords: ['monuments', 'archaeology', 'sites', 'landmarks', 'heritage'],
    },
    {
      id: 'atlas-obscura',
      name: 'Atlas Obscura',
      category: 'Sites & Heritage',
      domain: 'atlasobscura.com',
      interestFocus: 'Hidden Landmarks',
      description: `Unusual historic places, architectural marvels, natural curiosities, and local stories`,
      url: `https://www.atlasobscura.com/search?q=${encodedName}`,
      featured: true,
      keywords: ['places', 'wonders', 'architecture', 'landmarks', 'curiosities'],
    },
    {
      id: 'protected-planet',
      name: 'Protected Planet (UNEP-WCMC)',
      category: 'Sites & Heritage',
      domain: 'protectedplanet.net',
      interestFocus: 'National Parks & Reserves',
      description: `Official registry of national parks, biosphere reserves, and marine conservation areas`,
      url: `https://www.protectedplanet.net/country/${iso3Upper}`,
      keywords: ['parks', 'conservation', 'nature', 'wildlife', 'reserves'],
    },
    {
      id: 'inaturalist',
      name: 'iNaturalist Biodiversity',
      category: 'Sites & Heritage',
      domain: 'inaturalist.org',
      interestFocus: 'Wildlife & Flora',
      description: `Citizen-science species sightings, ecosystems, and natural field guides across ${country.name}`,
      url: `https://www.inaturalist.org/places?q=${encodedName}`,
      keywords: ['wildlife', 'birds', 'plants', 'nature', 'ecology'],
    },
    {
      id: 'gbif',
      name: 'GBIF Species Occurrence',
      category: 'Sites & Heritage',
      domain: 'gbif.org',
      interestFocus: 'Ecological Records',
      description: `Global Biodiversity Information Facility summary of recorded species and habitats`,
      url: `https://www.gbif.org/country/${iso2Upper || iso3Upper}/summary`,
      keywords: ['biodiversity', 'taxonomy', 'species', 'ecology', 'datasets'],
    },

    // 4. Travel & Geography
    {
      id: 'wikivoyage',
      name: 'Wikivoyage Travel Guide',
      category: 'Travel & Geography',
      domain: 'en.wikivoyage.org',
      interestFocus: 'Cities & Itineraries',
      description: `Community-curated destination guide covering cities, regions, transit, cuisine, and safety`,
      url: `https://en.wikivoyage.org/wiki/${wikiTitle}`,
      featured: true,
      inAppSourceId: 'wikivoyage',
      keywords: ['travel', 'tourism', 'cities', 'cuisine', 'routes', 'itinerary'],
    },
    {
      id: 'osm',
      name: 'OpenStreetMap Geography',
      category: 'Travel & Geography',
      domain: 'openstreetmap.org',
      interestFocus: 'Open Cartography',
      description: `Street-level crowd-mapped roads, railways, ports, power grids, and urban footprints`,
      url: `https://www.openstreetmap.org/search?query=${encodedName}`,
      featured: true,
      keywords: ['maps', 'streets', 'railways', 'ports', 'gis', 'cartography'],
    },
    {
      id: 'wikipedia',
      name: 'Wikipedia Encyclopedia',
      category: 'Travel & Geography',
      domain: 'en.wikipedia.org',
      interestFocus: 'History & Reference',
      description: `Comprehensive national overview covering history, regions, culture, politics, and geography`,
      url: `https://en.wikipedia.org/wiki/${wikiTitle}`,
      inAppSourceId: 'wikipedia',
      keywords: ['history', 'encyclopedia', 'overview', 'regions', 'reference'],
    },
    {
      id: 'lonely-planet',
      name: 'Lonely Planet',
      category: 'Travel & Geography',
      domain: 'lonelyplanet.com',
      interestFocus: 'Destination Highlights',
      description: `Curated neighborhoods, cultural highlights, scenic routes, and practical visitor planning`,
      url: `https://www.lonelyplanet.com/search?q=${encodedName}`,
      keywords: ['tourism', 'destinations', 'hotels', 'sightseeing', 'guides'],
    },
    {
      id: 'cia-factbook',
      name: 'CIA World Factbook',
      category: 'Travel & Geography',
      domain: 'cia.gov',
      interestFocus: 'Terrain & Infrastructure',
      description: `Geography, climate, natural resources, transport networks, energy, and strategic profile`,
      url: `https://www.cia.gov/the-world-factbook/countries/${ciaSlug}/`,
      keywords: ['geography', 'borders', 'resources', 'infrastructure', 'energy'],
    },

    // 5. Economy & Trade
    {
      id: 'world-bank',
      name: 'World Bank Open Data',
      category: 'Economy & Trade',
      domain: 'data.worldbank.org',
      interestFocus: 'WDI Macro Series',
      description: `Full 1,400+ WDI macroeconomic, industry, debt, labor, and poverty indicator series`,
      url: `https://data.worldbank.org/country/${iso2Lower || iso3Lower}`,
      featured: true,
      inAppSourceId: 'worldbank-profile',
      keywords: ['gdp', 'macro', 'finance', 'poverty', 'industry', 'indicators'],
    },
    {
      id: 'imf',
      name: 'IMF Country DataMapper',
      category: 'Economy & Trade',
      domain: 'imf.org',
      interestFocus: 'WEO Forecasts',
      description: `World Economic Outlook projections, inflation, fiscal balance, and Article IV reports`,
      url: `https://www.imf.org/en/Countries/${iso3Upper}`,
      featured: true,
      keywords: ['inflation', 'debt', 'fiscal', 'monetary', 'forecasts'],
    },
    {
      id: 'oec',
      name: 'Observatory of Economic Complexity',
      category: 'Economy & Trade',
      domain: 'oec.world',
      interestFocus: 'Trade & Exports',
      description: `Granular HS-code bilateral imports, exports, trading partners, and product complexity`,
      url: `https://oec.world/en/profile/country/${iso3Lower}`,
      keywords: ['exports', 'imports', 'commodities', 'trade', 'supply chain'],
    },
    {
      id: 'wto',
      name: 'World Trade Organization (WTO)',
      category: 'Economy & Trade',
      domain: 'stats.wto.org',
      interestFocus: 'Tariffs & Services',
      description: `Tariff profiles, merchandise & commercial services trade flows, and trade agreements`,
      url: 'https://stats.wto.org/',
      keywords: ['tariffs', 'customs', 'services', 'trade policy'],
    },
    {
      id: country.isSovereignAfrica ? 'afdb' : 'oecd',
      name: country.isSovereignAfrica ? 'African Development Bank Portal' : 'OECD Data Explorer',
      category: 'Economy & Trade',
      domain: country.isSovereignAfrica ? 'afdb.org' : 'oecd.org',
      interestFocus: country.isSovereignAfrica ? 'African Outlook' : 'Policy Benchmarks',
      description: country.isSovereignAfrica
        ? 'African Economic Outlook, regional infrastructure, and AfDB statistical series'
        : 'Policy benchmarks, taxation, industrial productivity, and national economic surveys',
      url: country.isSovereignAfrica
        ? 'https://www.afdb.org/en/countries'
        : `https://www.oecd.org/en/countries/${slug}.html`,
      keywords: ['development', 'policy', 'productivity', 'outlook'],
    },
    {
      id: 'trading-economics',
      name: 'Trading Economics',
      category: 'Economy & Trade',
      domain: 'tradingeconomics.com',
      interestFocus: 'Market & Rates',
      description: `High-frequency economic calendar, central bank interest rates, PMI, and market snapshots`,
      url: `https://tradingeconomics.com/${slug}/indicators`,
      keywords: ['interest rates', 'markets', 'bonds', 'cpi', 'gdp'],
    },

    // 6. Science & Research
    {
      id: 'openalex',
      name: 'OpenAlex Research Graph',
      category: 'Science & Research',
      domain: 'openalex.org',
      interestFocus: 'Scholarly Index',
      description: `Peer-reviewed research papers, university output, authors, and open citation analytics`,
      url: `https://openalex.org/works?search=${encodedName}`,
      featured: true,
      inAppSourceId: 'openalex-research',
      keywords: ['papers', 'universities', 'citations', 'academic', 'research'],
    },
    {
      id: 'google-scholar',
      name: 'Google Scholar',
      category: 'Science & Research',
      domain: 'scholar.google.com',
      interestFocus: 'Academic Literature',
      description: `Journal articles, policy working papers, dissertations, and books studying ${country.name}`,
      url: `https://scholar.google.com/scholar?q=${encodedName}`,
      featured: true,
      keywords: ['journals', 'theses', 'academic', 'studies', 'science'],
    },
    {
      id: 'arxiv',
      name: 'arXiv Preprints',
      category: 'Science & Research',
      domain: 'arxiv.org',
      interestFocus: 'STEM & AI Preprints',
      description: `Open-access computer science, physics, mathematics, and quantitative economics preprints`,
      url: `https://arxiv.org/search/?query=${encodedName}&searchtype=all`,
      keywords: ['preprints', 'ai', 'physics', 'economics', 'stem'],
    },
    {
      id: 'semantic-scholar',
      name: 'Semantic Scholar',
      category: 'Science & Research',
      domain: 'semanticscholar.org',
      interestFocus: 'Citation Graph',
      description: `Indexed scientific papers with influential citation discovery and research summaries`,
      url: `https://www.semanticscholar.org/search?q=${encodedName}`,
      keywords: ['citations', 'literature', 'science', 'research'],
    },
    {
      id: 'unesco',
      name: 'UNESCO Education & Science (UIS)',
      category: 'Science & Research',
      domain: 'uis.unesco.org',
      interestFocus: 'Education & R&D',
      description: `Literacy rates, tertiary STEM enrollment, R&D expenditure, and researcher density`,
      url: `https://uis.unesco.org/en/country/${iso2Lower}`,
      keywords: ['education', 'literacy', 'stem', 'universities', 'rd'],
    },

    // 7. Society & Governance
    {
      id: 'un-data',
      name: 'United Nations Data Portal',
      category: 'Society & Governance',
      domain: 'data.un.org',
      interestFocus: 'UN Statistical Profile',
      description: `UN Statistics Division demographic, social, labor, and Sustainable Development Goals data`,
      url: `https://data.un.org/en/iso/${iso2Lower}.html`,
      featured: true,
      keywords: ['sdg', 'demographics', 'population', 'un', 'social'],
    },
    {
      id: 'transparency-intl',
      name: 'Transparency International',
      category: 'Society & Governance',
      domain: 'transparency.org',
      interestFocus: 'Governance & CPI',
      description: `Corruption Perceptions Index scores, institutional integrity trends, and civic reports`,
      url: `https://www.transparency.org/en/countries/${slug}`,
      keywords: ['corruption', 'governance', 'integrity', 'institutions'],
    },
    {
      id: 'freedom-house',
      name: 'Freedom House',
      category: 'Society & Governance',
      domain: 'freedomhouse.org',
      interestFocus: 'Civic & Digital Rights',
      description: `Annual assessments of political rights, civil liberties, and internet freedom`,
      url: `https://freedomhouse.org/search?keys=${encodedName}`,
      keywords: ['democracy', 'rights', 'elections', 'internet freedom'],
    },
    {
      id: 'rsf-press',
      name: 'Reporters Without Borders (RSF)',
      category: 'Society & Governance',
      domain: 'rsf.org',
      interestFocus: 'Media Landscape',
      description: `World Press Freedom Index ranking, journalism context, and media ecosystem overview`,
      url: `https://rsf.org/en/country/${slug}`,
      keywords: ['journalism', 'media', 'press', 'news'],
    },
    {
      id: 'reliefweb',
      name: 'ReliefWeb (UN OCHA)',
      category: 'Society & Governance',
      domain: 'reliefweb.int',
      interestFocus: 'Humanitarian Briefs',
      description: `Live humanitarian dispatches, situation reports, disaster response, and field updates`,
      url: `https://reliefweb.int/country/${iso3Lower}`,
      keywords: ['humanitarian', 'aid', 'disasters', 'reports', 'ocha'],
    },

    // 8. Health & Climate
    {
      id: 'who',
      name: 'WHO Global Health Data',
      category: 'Health & Climate',
      domain: 'data.who.int',
      interestFocus: 'Public Health',
      description: `Life expectancy, UHC coverage, immunization, disease burden, and health workforce metrics`,
      url: ccn3 ? `https://data.who.int/countries/${ccn3}` : 'https://data.who.int/countries',
      featured: true,
      keywords: ['health', 'medicine', 'life expectancy', 'hospitals', 'who'],
    },
    {
      id: 'climate-watch',
      name: 'Climate Watch & Emissions',
      category: 'Health & Climate',
      domain: 'climatewatchdata.org',
      interestFocus: 'GHG & NDC Pledges',
      description: `Sectoral greenhouse gas emissions, Paris Agreement NDC pledges, and net-zero targets`,
      url: `https://www.climatewatchdata.org/countries/${iso3Upper}`,
      featured: true,
      keywords: ['climate', 'emissions', 'carbon', 'net zero', 'energy'],
    },
    {
      id: 'pubmed',
      name: 'PubMed (NIH)',
      category: 'Health & Climate',
      domain: 'pubmed.ncbi.nlm.nih.gov',
      interestFocus: 'Biomedical Research',
      description: `Biomedical, epidemiology, clinical trials, and public health publications for ${country.name}`,
      url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodedName}`,
      keywords: ['medicine', 'clinical', 'epidemiology', 'biology', 'health'],
    },
    {
      id: 'nasa-worldview',
      name: 'NASA Earthdata Worldview',
      category: 'Health & Climate',
      domain: 'worldview.earthdata.nasa.gov',
      interestFocus: 'Satellite Earth Observation',
      description: `Near-real-time satellite layers for wildfires, storms, aerosols, vegetation, and oceans`,
      url: `https://worldview.earthdata.nasa.gov/`,
      keywords: ['satellite', 'earth', 'nasa', 'fires', 'weather', 'environment'],
    },
  ];
}

export function filterKnowledgePlatforms(
  links: ExternalPortalLink[],
  category: 'All' | KnowledgeInterestCategory,
  query: string
): ExternalPortalLink[] {
  const trimmed = query.trim().toLowerCase();
  return links.filter((link) => {
    if (category !== 'All' && link.category !== category) return false;
    if (!trimmed) return true;
    const haystack = [
      link.name,
      link.domain,
      link.category,
      link.interestFocus,
      link.description,
      ...(link.keywords ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });
}

export function groupKnowledgePlatformsByInterest(
  links: ExternalPortalLink[]
): Array<{
  meta: KnowledgeCategoryMeta;
  links: ExternalPortalLink[];
}> {
  return KNOWLEDGE_INTEREST_CATEGORIES.map((meta) => ({
    meta,
    links: links.filter((item) => item.category === meta.id),
  })).filter((group) => group.links.length > 0);
}

export function countPlatformsByInterest(
  links: ExternalPortalLink[]
): Record<'All' | KnowledgeInterestCategory, number> {
  const counts = {
    All: links.length,
    'Data Science & Open Data': 0,
    'Arts & Culture': 0,
    'Sites & Heritage': 0,
    'Travel & Geography': 0,
    'Economy & Trade': 0,
    'Science & Research': 0,
    'Society & Governance': 0,
    'Health & Climate': 0,
  } satisfies Record<'All' | KnowledgeInterestCategory, number>;

  for (const link of links) {
    counts[link.category] = (counts[link.category] ?? 0) + 1;
  }
  return counts;
}
