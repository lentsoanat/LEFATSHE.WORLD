import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CloudLightning,
  CloudSun,
  Compass,
  Crosshair,
  Database,
  Download,
  Droplets,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  HeartPulse,
  History,
  Landmark,
  MapPin,
  Palette,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
  TrendingUp,
  Wind,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ALL_WORLD_BANK_INDICATORS } from '../data/africaConstants';
import {
  METRIC_CARD_LAYOUT_TRANSITION,
  getTabMetricSlotIds,
} from '../utils/drawerMetricLayout';
import type {
  CountryBriefing,
  CountryDossierData,
  CountryFullIndicators,
  CountryMetadata,
  EncyclopediaSourceId,
  KnowledgeInterestCategory,
  WeatherDisruptionEvent,
} from '../types/atlas';
import {
  buildAuthoritativeCountryLinks,
  buildCountryExportCsv,
  describeWmoWeatherCode,
} from '../utils/atlasMath';
import {
  KNOWLEDGE_INTEREST_CATEGORIES,
  countPlatformsByInterest,
  filterKnowledgePlatforms,
  groupKnowledgePlatformsByInterest,
} from '../utils/knowledgeBase';
import {
  WEATHER_CATEGORY_META,
  deriveOpenMeteoAlert,
  findNearbyDisruptions,
  formatDisruptionAge,
} from '../utils/weatherDisruptions';
import { BriefingMarkdown } from './BriefingMarkdown';

interface CountryDossierTabProps {
  country: CountryMetadata;
  indicators: CountryFullIndicators | null;
  dossier: CountryDossierData | null;
  isLoadingDossier: boolean;
  weatherDisruptions: WeatherDisruptionEvent[];
  briefing: CountryBriefing | null;
  isLoadingBriefing: boolean;
  briefingError: string | null;
  onOpenResearchWindow: (country: CountryMetadata, source: EncyclopediaSourceId) => void;
  onLocateDisruption: (event: WeatherDisruptionEvent) => void;
  onRequestBriefing: (country: CountryMetadata) => void;
}

function getCategoryIcon(category: KnowledgeInterestCategory) {
  switch (category) {
    case 'Data Science & Open Data':
      return Database;
    case 'Arts & Culture':
      return Palette;
    case 'Sites & Heritage':
      return MapPin;
    case 'Travel & Geography':
      return Compass;
    case 'Economy & Trade':
      return TrendingUp;
    case 'Science & Research':
      return GraduationCap;
    case 'Society & Governance':
      return Scale;
    case 'Health & Climate':
      return HeartPulse;
  }
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CountryDossierTab({
  country,
  indicators,
  dossier,
  isLoadingDossier,
  weatherDisruptions,
  briefing,
  isLoadingBriefing,
  briefingError,
  onOpenResearchWindow,
  onLocateDisruption,
  onRequestBriefing,
}: CountryDossierTabProps) {
  const [selectedInterest, setSelectedInterest] = useState<'All' | KnowledgeInterestCategory>('All');
  const [kbQuery, setKbQuery] = useState('');

  const portalLinks = useMemo(() => buildAuthoritativeCountryLinks(country), [country]);

  const categoryCounts = useMemo(
    () => countPlatformsByInterest(portalLinks),
    [portalLinks]
  );

  const filteredLinks = useMemo(
    () => filterKnowledgePlatforms(portalLinks, selectedInterest, kbQuery),
    [portalLinks, selectedInterest, kbQuery]
  );

  const groupedLinks = useMemo(
    () => groupKnowledgePlatformsByInterest(filteredLinks),
    [filteredLinks]
  );

  const weatherWatch = useMemo(
    () => deriveOpenMeteoAlert(dossier?.weather ?? null),
    [dossier?.weather]
  );

  const nearbyDisruptions = useMemo(
    () => findNearbyDisruptions(weatherDisruptions, country.name, country.latlng, 1250),
    [weatherDisruptions, country.name, country.latlng]
  );

  const handleDownloadCsv = () => {
    const csv = buildCountryExportCsv(country, indicators, ALL_WORLD_BANK_INDICATORS);
    triggerFileDownload(
      `${country.cca3.toLowerCase()}-lefatshe-world-indicators.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleDownloadJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'LEFATSHE.WORLD (World Bank Open Data + World Countries + Wikipedia + Open-Meteo + NASA EONET)',
      country,
      indicators: indicators ?? {},
      dossier: dossier ?? null,
      nearbyDisruptions,
      authoritativePortals: portalLinks,
    };
    triggerFileDownload(
      `${country.cca3.toLowerCase()}-lefatshe-world-dossier.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const liveWeather = dossier?.weather ?? null;

  return (
    <div className="space-y-5" data-testid="country-dossier-tab">
      {/* 1. EXPORT LIVE DATASET BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl glass-panel-subtle px-4 py-3">
        <div className="min-w-0">
          <div className="font-display text-xs font-semibold text-slate-950 dark:text-white">
            Export Live Open Dataset · {country.name}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            Download all 48 World Bank indicators, metadata &amp; portal links for offline analysis
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            data-testid="export-csv-btn"
            className="glass-interactive flex items-center gap-1.5 rounded-lg border border-emerald-600/35 dark:border-emerald-400/35 bg-emerald-600/12 dark:bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-100 hover:bg-emerald-600/20 dark:hover:bg-emerald-500/25 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            data-testid="export-json-btn"
            className="glass-interactive flex items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {/* 2. CATEGORIZED COUNTRY KNOWLEDGE BASE BY USER INTEREST (42+ PLATFORMS INCLUDING KAGGLE, ARTS & SITES) */}
      <section
        className="rounded-xl content-surface p-4"
        aria-label="Categorized country knowledge base"
        data-testid="country-knowledge-base-section"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                Country Knowledge Base · {country.name}
              </h3>
            </div>
            <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-slate-400">
              {portalLinks.length} curated global platforms organized by user interest — Kaggle datasets, museums, heritage sites, travel, research &amp; macro data
            </p>
          </div>
          <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            {filteredLinks.length} / {portalLinks.length} · ISO {country.cca3}
          </span>
        </div>

        {/* Instant Platform & Topic Search */}
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={kbQuery}
            onChange={(e) => setKbQuery(e.target.value)}
            placeholder={`Search Kaggle, UNESCO, museums, parks, travel, papers for ${country.name}…`}
            aria-label={`Filter knowledge platforms for ${country.name}`}
            data-testid="kb-search-input"
            className="h-9 w-full rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-slate-950/60 pl-9 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
          />
          {kbQuery && (
            <button
              type="button"
              onClick={() => setKbQuery('')}
              aria-label="Clear platform search"
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* User-Interest Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter knowledge base by user interest"
          className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 atlas-scroll"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedInterest === 'All'}
            data-testid="kb-category-all"
            onClick={() => setSelectedInterest('All')}
            className={`glass-interactive inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium whitespace-nowrap ${
              selectedInterest === 'All'
                ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/14 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
            }`}
          >
            <span>All Interests</span>
            <span className="font-mono text-[10px] opacity-75 tabular-nums">
              {categoryCounts.All}
            </span>
          </button>

          {KNOWLEDGE_INTEREST_CATEGORIES.map((cat) => {
            const Icon = getCategoryIcon(cat.id);
            const active = selectedInterest === cat.id;
            const slug = cat.id.toLowerCase().replace(/[^a-z0-9]+/g, '-');
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`kb-category-${slug}`}
                onClick={() => setSelectedInterest(cat.id)}
                className={`glass-interactive inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium whitespace-nowrap ${
                  active
                    ? 'border-cyan-600/45 dark:border-cyan-400/45 bg-cyan-600/14 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                    : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-cyan-700 dark:text-cyan-300' : cat.accentClass}`} aria-hidden="true" />
                <span>{cat.shortLabel}</span>
                <span className="font-mono text-[10px] opacity-75 tabular-nums">
                  {categoryCounts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Categorized Platform Cards */}
        {groupedLinks.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-900/15 dark:border-white/15 px-4 py-6 text-center">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              No platforms matched &ldquo;{kbQuery}&rdquo; in {selectedInterest}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedInterest('All');
                setKbQuery('');
              }}
              className="mt-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
            >
              Reset interest filters
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {groupedLinks.map(({ meta, links }) => {
              const CategoryIcon = getCategoryIcon(meta.id);
              return (
                <div key={meta.id} data-testid={`kb-group-${meta.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/[0.08] dark:border-white/[0.08] pb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CategoryIcon className={`h-3.5 w-3.5 shrink-0 ${meta.accentClass}`} aria-hidden="true" />
                      <h4 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {meta.id}
                      </h4>
                    </div>
                    <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {meta.tagline}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {links.map((portal) => (
                      <div
                        key={portal.id}
                        className={`group flex flex-col justify-between rounded-xl border px-3 py-2.5 transition-colors ${
                          portal.featured
                            ? 'border-cyan-600/22 dark:border-cyan-400/22 bg-white/85 dark:bg-white/[0.04] hover:border-cyan-600/50 dark:hover:border-cyan-400/50'
                            : 'border-slate-900/10 dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.025] hover:border-cyan-600/45 dark:hover:border-cyan-400/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <a
                              href={portal.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-testid={`portal-link-${portal.id}`}
                              className="inline-flex max-w-full items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-white group-hover:text-cyan-800 dark:group-hover:text-cyan-200 focus-visible:outline-none focus-visible:underline"
                            >
                              <span className="truncate">{portal.name}</span>
                              <ExternalLink
                                className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-300"
                                aria-hidden="true"
                              />
                            </a>
                            <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {portal.domain} · {portal.interestFocus}
                            </div>
                          </div>
                          {portal.inAppSourceId && (
                            <button
                              type="button"
                              onClick={() => onOpenResearchWindow(country, portal.inAppSourceId!)}
                              data-testid={`portal-inapp-${portal.id}`}
                              title={`Read ${portal.name} inside the app`}
                              className="glass-interactive inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-cyan-600/30 dark:border-cyan-400/30 bg-cyan-50/80 dark:bg-cyan-500/12 px-2 text-[10.5px] font-semibold text-cyan-900 dark:text-cyan-200 hover:bg-cyan-100/80 dark:hover:bg-cyan-500/22 whitespace-nowrap"
                            >
                              <BookOpen className="h-3 w-3" aria-hidden="true" />
                              <span>Reader</span>
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                          {portal.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. MULTI-PERSPECTIVE IN-APP COUNTRY KNOWLEDGE LIBRARY (6 INDEPENDENT SOURCES) */}
      <section
        className="rounded-xl content-surface p-4"
        aria-label="Multi-perspective country knowledge library"
        data-testid="dossier-encyclopedia-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Multi-Perspective Knowledge Library
            </h3>
          </div>
          <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
            6 independent sources · In-app reader
          </span>
        </div>

        <p className="mt-1 text-[11.5px] text-slate-600 dark:text-slate-400">
          Cross-check {country.name} across peer-reviewed academia, multilateral records, regional
          field guides, civic registries, and general encyclopedias to avoid single-source bias.
        </p>

        {/* Primary Independent Perspectives (Beyond General Encyclopedias) */}
        <div className="mt-3">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Independent Academic, Multilateral &amp; Field Sources
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="dossier-open-openalex-research"
              onClick={() => onOpenResearchWindow(country, 'openalex-research')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-emerald-600/30 dark:border-emerald-400/30 bg-emerald-50/75 dark:bg-emerald-500/10 px-3 py-2.5 text-left hover:border-emerald-600/60 dark:hover:border-emerald-400/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                  <GraduationCap
                    className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">OpenAlex Academic Research</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Top cited peer-reviewed studies &amp; journals
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                Papers
              </span>
            </button>

            <button
              type="button"
              data-testid="dossier-open-worldbank-profile"
              onClick={() => onOpenResearchWindow(country, 'worldbank-profile')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-sky-600/30 dark:border-sky-400/30 bg-sky-50/75 dark:bg-sky-500/10 px-3 py-2.5 text-left hover:border-sky-600/60 dark:hover:border-sky-400/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-950 dark:text-sky-100">
                  <Landmark
                    className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">World Bank Institutional</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Income group, lending taxonomy &amp; national accounts
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                Official
              </span>
            </button>

            <button
              type="button"
              data-testid="dossier-open-wikivoyage"
              onClick={() => onOpenResearchWindow(country, 'wikivoyage')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-50/75 dark:bg-amber-500/10 px-3 py-2.5 text-left hover:border-amber-500/65"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950 dark:text-amber-100">
                  <Compass
                    className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">Wikivoyage Field Guide</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Cities, local culture, cuisine, languages &amp; transit
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                Guide
              </span>
            </button>

            <button
              type="button"
              data-testid="dossier-open-wikidata-civic"
              onClick={() => onOpenResearchWindow(country, 'wikidata-civic')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-violet-500/35 bg-violet-50/75 dark:bg-violet-500/10 px-3 py-2.5 text-left hover:border-violet-500/65"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-950 dark:text-violet-100">
                  <Database
                    className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">Wikidata Civic Graph</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Multilingual names, treaties &amp; open identifiers
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                Graph
              </span>
            </button>
          </div>
        </div>

        {/* General Encyclopedias & Historical Timelines */}
        <div className="mt-3.5">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            General Encyclopedias &amp; History Archives
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="dossier-open-wikipedia"
              onClick={() => onOpenResearchWindow(country, 'wikipedia')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-50/85 dark:bg-white/[0.04] px-3 py-2 text-left hover:border-cyan-500/45"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-950 dark:text-white">
                  <BookOpen className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300 shrink-0" aria-hidden="true" />
                  <span className="truncate">Wikipedia · {country.name}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Reader mode + live page view
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                In-App
              </span>
            </button>

            <button
              type="button"
              data-testid="dossier-open-wikipedia-history"
              onClick={() => onOpenResearchWindow(country, 'wikipedia-history')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-indigo-500/35 bg-indigo-50/75 dark:bg-indigo-500/10 px-3 py-2 text-left hover:border-indigo-500/65"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950 dark:text-indigo-100">
                  <History className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">History of {country.name}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Dedicated historical timeline archive
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                History
              </span>
            </button>

            <button
              type="button"
              data-testid="dossier-open-grokipedia"
              onClick={() => onOpenResearchWindow(country, 'grokipedia')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-cyan-600/30 dark:border-cyan-400/30 bg-cyan-50/75 dark:bg-cyan-500/10 px-3 py-2 text-left hover:border-cyan-600/60 dark:hover:border-cyan-400/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-950 dark:text-cyan-100">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">Grokipedia · {country.name}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Structured AI-curated overview
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                In-App
              </span>
            </button>

            <button
              type="button"
              data-testid="dossier-open-grokipedia-history"
              onClick={() => onOpenResearchWindow(country, 'grokipedia-history')}
              className="glass-interactive flex items-center justify-between gap-2 rounded-lg border border-slate-900/12 dark:border-white/12 bg-slate-50/75 dark:bg-white/[0.03] px-3 py-2 text-left hover:border-amber-500/50"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <History className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">Grokipedia · History</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Direct jump to historical chapters
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                History
              </span>
            </button>
          </div>
        </div>

        {/* Live Wikipedia Executive Extract */}
        {isLoadingDossier && !dossier ? (
          <div className="mt-3.5 space-y-2 border-t border-slate-900/10 dark:border-white/10 pt-3 animate-pulse">
            <div className="h-3 w-3/4 rounded bg-slate-900/10 dark:bg-white/10" />
            <div className="h-3 w-full rounded bg-slate-900/10 dark:bg-white/10" />
            <div className="h-3 w-5/6 rounded bg-slate-900/10 dark:bg-white/10" />
          </div>
        ) : dossier?.wikipedia ? (
          <div className="mt-3.5 border-t border-slate-900/10 dark:border-white/10 pt-3">
            {dossier.wikipedia.description && (
              <div className="text-[11.5px] font-medium text-slate-600 dark:text-slate-400">
                {dossier.wikipedia.description}
              </div>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
              {dossier.wikipedia.extract}
            </p>
          </div>
        ) : null}
      </section>

      {/* 3. LIVE METEOROLOGY & REGIONAL WEATHER DISRUPTION WATCH */}
      <section
        className="rounded-xl content-surface p-4"
        aria-label="Live weather and regional disruption watch"
        data-testid="dossier-weather-watch"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudLightning
              className="h-4 w-4 text-sky-600 dark:text-sky-400"
              aria-hidden="true"
            />
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Live Weather &amp; Disruption Watch
            </h3>
          </div>
          <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
            Open-Meteo · NASA EONET · GDACS · USGS
          </span>
        </div>

        {/* Open-Meteo Live Status + Alert */}
        {liveWeather ? (
          <div className="mt-3 space-y-3">
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                weatherWatch.level === 'warning'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-950 dark:text-rose-100'
                  : weatherWatch.level === 'advisory'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                {weatherWatch.level === 'normal' ? (
                  <CloudSun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{weatherWatch.headline}</span>
              </div>
              {weatherWatch.details.length > 0 && (
                <p className="mt-0.5 text-[11px] opacity-90">{weatherWatch.details.join(' · ')}</p>
              )}
            </div>

            {(() => {
              const dossierSlots = getTabMetricSlotIds('dossier');
              return (
            <motion.div
              layout
              transition={METRIC_CARD_LAYOUT_TRANSITION}
              data-testid="dossier-metric-grid"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              <motion.div
                layout
                layoutId={dossierSlots[0]}
                transition={METRIC_CARD_LAYOUT_TRANSITION}
                style={{ borderRadius: 8 }}
                data-metric-layout-card="true"
                className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2"
              >
                <motion.div layout="position" className="text-[10px] text-slate-500 dark:text-slate-400">Current Temp</motion.div>
                <motion.div layout="position" className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                  {liveWeather.temperatureC.toFixed(1)}°C
                </motion.div>
                <motion.div layout="position" className="text-[10px] text-slate-500 truncate">
                  {describeWmoWeatherCode(liveWeather.weatherCode)}
                </motion.div>
              </motion.div>
              <motion.div
                layout
                layoutId={dossierSlots[1]}
                transition={METRIC_CARD_LAYOUT_TRANSITION}
                style={{ borderRadius: 8 }}
                data-metric-layout-card="true"
                className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2"
              >
                <motion.div layout="position" className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <Wind className="h-3 w-3" aria-hidden="true" />
                  <span>Wind / Gusts</span>
                </motion.div>
                <motion.div layout="position" className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                  {liveWeather.windKmh != null ? `${Math.round(liveWeather.windKmh)}` : '—'}
                  {liveWeather.windGustsKmh != null
                    ? ` / ${Math.round(liveWeather.windGustsKmh)}`
                    : ''}{' '}
                  <span className="text-[10px] font-normal">km/h</span>
                </motion.div>
                <motion.div layout="position" className="text-[10px] text-slate-500">10m surface</motion.div>
              </motion.div>
              <motion.div
                layout
                layoutId={dossierSlots[2]}
                transition={METRIC_CARD_LAYOUT_TRANSITION}
                style={{ borderRadius: 8 }}
                data-metric-layout-card="true"
                className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2"
              >
                <motion.div layout="position" className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                  <Droplets className="h-3 w-3" aria-hidden="true" />
                  <span>Humidity / Precip</span>
                </motion.div>
                <motion.div layout="position" className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                  {liveWeather.humidityPct != null ? `${Math.round(liveWeather.humidityPct)}%` : '—'}
                </motion.div>
                <motion.div layout="position" className="text-[10px] font-mono text-slate-500 tabular-nums">
                  {liveWeather.precipitationMm != null
                    ? `${liveWeather.precipitationMm.toFixed(1)} mm`
                    : '0.0 mm'}
                </motion.div>
              </motion.div>
              <motion.div
                layout
                layoutId={dossierSlots[3]}
                transition={METRIC_CARD_LAYOUT_TRANSITION}
                style={{ borderRadius: 8 }}
                data-metric-layout-card="true"
                className="rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-2"
              >
                <motion.div layout="position" className="text-[10px] text-slate-500 dark:text-slate-400">Pressure</motion.div>
                <motion.div layout="position" className="mt-0.5 font-mono text-sm font-bold text-slate-950 dark:text-white tabular-nums">
                  {liveWeather.surfacePressureHpa != null
                    ? `${Math.round(liveWeather.surfacePressureHpa)}`
                    : '—'}{' '}
                  <span className="text-[10px] font-normal">hPa</span>
                </motion.div>
                <motion.div layout="position" className="text-[10px] text-slate-500">Sea-level equiv.</motion.div>
              </motion.div>
            </motion.div>
              );
            })()}

            {/* 3-Day Forecast Outlook */}
            {liveWeather.forecastDays && liveWeather.forecastDays.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {liveWeather.forecastDays.slice(0, 3).map((day) => (
                  <div
                    key={day.date}
                    className="rounded-lg border border-slate-900/8 dark:border-white/8 bg-slate-50/80 dark:bg-white/[0.025] px-2.5 py-2 text-[11px]"
                  >
                    <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {day.date}
                    </div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {day.tempMaxC != null ? `${Math.round(day.tempMaxC)}°` : '—'} /{' '}
                      {day.tempMinC != null ? `${Math.round(day.tempMinC)}°C` : '—'}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-600 dark:text-slate-400">
                      {day.weatherCode != null ? describeWmoWeatherCode(day.weatherCode) : '—'}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-sky-700 dark:text-sky-300 tabular-nums">
                      {day.precipitationMm != null ? `${day.precipitationMm.toFixed(1)}mm` : '0.0mm'}
                      {day.windGustsMaxKmh != null
                        ? ` · ${Math.round(day.windGustsMaxKmh)} km/h`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            {isLoadingDossier
              ? `Pulling live Open-Meteo telemetry for ${country.capital}…`
              : 'Live weather telemetry currently unavailable.'}
          </p>
        )}

        {/* Active Regional Weather Disruptions & Natural Hazards */}
        <div className="mt-3.5 border-t border-slate-900/10 dark:border-white/10 pt-3">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Active Regional Disruptions Within 1,250 km ({nearbyDisruptions.length})
            </span>
            <span className="text-slate-500 dark:text-slate-400">Click to locate on map</span>
          </div>

          {nearbyDisruptions.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {nearbyDisruptions.map(({ event: ev, distanceKm }) => {
                const meta = WEATHER_CATEGORY_META[ev.category];
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onLocateDisruption(ev)}
                      className="glass-interactive flex w-full items-center justify-between gap-2 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-2.5 py-2 text-left hover:border-sky-500/45"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: meta.colorHex }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {ev.title}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                          {meta.shortLabel}
                          {distanceKm != null ? ` · ${Math.round(distanceKm).toLocaleString()} km` : ''}{' '}
                          · {ev.sourceName} · {formatDisruptionAge(ev.updatedAt)}
                        </div>
                      </div>
                      <Crosshair className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-1.5 text-[11.5px] text-slate-600 dark:text-slate-400">
              No active severe storms, cyclones, wildfires, or M5.2+ earthquakes currently tracked
              within 1,250 km of {country.name}.
            </p>
          )}
        </div>
      </section>

      {/* 4. LIVE 2026 INTELLIGENCE BRIEF (SEARCH-GROUNDED) */}
      <section className="rounded-xl glass-panel-subtle p-4" aria-label="Live 2026 intelligence brief">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Live 2026 Intelligence Briefing
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Current-year outlook, growth industries &amp; trade corridors grounded in live Google
              Search
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequestBriefing(country)}
            disabled={isLoadingBriefing}
            className="glass-interactive flex items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingBriefing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isLoadingBriefing ? 'Researching…' : briefing ? 'Refresh Brief' : 'Generate Brief'}</span>
          </button>
        </div>

        {isLoadingBriefing && (
          <div className="mt-3.5 space-y-2.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/50 dark:bg-white/[0.02] p-3.5 animate-pulse">
            <div className="flex items-center gap-2 text-xs text-cyan-700 dark:text-cyan-300">
              <Globe className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Searching live 2026 economic &amp; geopolitical sources for {country.name}…</span>
            </div>
            <div className="h-3 w-40 rounded bg-slate-900/10 dark:bg-white/10" />
            <div className="h-2.5 w-full rounded bg-slate-900/10 dark:bg-white/[0.07]" />
            <div className="h-2.5 w-5/6 rounded bg-slate-900/10 dark:bg-white/[0.07]" />
          </div>
        )}

        {!isLoadingBriefing && briefingError && (
          <div className="mt-3.5 rounded-lg border border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 p-3.5">
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <div>
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Live Briefing Unavailable
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {briefingError}
                </p>
                <button
                  type="button"
                  onClick={() => onRequestBriefing(country)}
                  className="mt-2.5 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                >
                  Try Again
                </button>
              </div>
            </div>
          </div>
        )}

        {!isLoadingBriefing && briefing && (
          <div className="mt-3.5 space-y-3 border-t border-slate-900/10 dark:border-white/10 pt-3.5">
            <BriefingMarkdown markdown={briefing.content} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span>
                Generated {new Date(briefing.generatedAt).toLocaleString()} · Google Search
                Grounding
              </span>
              <span className="font-mono text-slate-500">
                {briefing.sources.length} source{briefing.sources.length === 1 ? '' : 's'}
              </span>
            </div>
            {briefing.sources.length > 0 && (
              <ul className="space-y-1.5">
                {briefing.sources.map((src, idx) => (
                  <li key={src.uri}>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-2 rounded-lg border border-slate-900/10 dark:border-white/5 bg-white/70 dark:bg-white/[0.02] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:border-cyan-600/35 dark:hover:border-cyan-400/30 hover:bg-cyan-50/70 dark:hover:bg-cyan-500/10 hover:text-slate-950 dark:hover:text-white transition-colors"
                    >
                      <span className="truncate">
                        <span className="mr-1.5 font-mono text-[10px] text-slate-500">
                          [{idx + 1}]
                        </span>
                        {src.title}
                      </span>
                      <ExternalLink
                        className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-cyan-700 dark:group-hover:text-cyan-300"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {!isLoadingBriefing && !briefing && !briefingError && (
          <p className="mt-3 border-t border-slate-900/10 dark:border-white/10 pt-2.5 text-[11.5px] text-slate-600 dark:text-slate-400">
            Click <strong className="text-slate-900 dark:text-slate-200">Generate Brief</strong> for
            a search-grounded 2026 macroeconomic, export, and geopolitical synthesis with live web
            citations.
          </p>
        )}
      </section>
    </div>
  );
}
