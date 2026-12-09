import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Database,
  ExternalLink,
  Globe,
  GraduationCap,
  History,
  Landmark,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { fetchEncyclopediaArticle } from '../services/dataService';
import type {
  CountryMetadata,
  EncyclopediaArticle,
  EncyclopediaSourceId,
} from '../types/atlas';
import { dockSlideUpVariants, modalZoomVariants } from '../utils/motionPresets';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import { CountryFlag } from './CountryFlag';

interface InAppResearchWindowProps {
  open: boolean;
  country: CountryMetadata | null;
  initialSource: EncyclopediaSourceId;
  isMobile?: boolean;
  minimizedBottomPx?: number;
  onClose: () => void;
}

type WindowMode = 'normal' | 'fullscreen' | 'minimized';
type ViewMode = 'reader' | 'live-frame';

const SOURCE_TABS: Array<{
  id: EncyclopediaSourceId;
  label: string;
  shortLabel: string;
  perspective: string;
  isHistory: boolean;
}> = [
  {
    id: 'openalex-research',
    label: 'OpenAlex Research',
    shortLabel: 'Academic',
    perspective: 'Peer-Reviewed Academic Scholarship',
    isHistory: false,
  },
  {
    id: 'worldbank-profile',
    label: 'World Bank',
    shortLabel: 'World Bank',
    perspective: 'Multilateral Institutional Record',
    isHistory: false,
  },
  {
    id: 'wikivoyage',
    label: 'Wikivoyage',
    shortLabel: 'Field Guide',
    perspective: 'Regional & Cultural Field Guide',
    isHistory: false,
  },
  {
    id: 'wikidata-civic',
    label: 'Wikidata Civic',
    shortLabel: 'Wikidata',
    perspective: 'Structured Civic Knowledge Graph',
    isHistory: false,
  },
  {
    id: 'wikipedia',
    label: 'Wikipedia',
    shortLabel: 'Wikipedia',
    perspective: 'Collaborative Encyclopedia',
    isHistory: false,
  },
  {
    id: 'wikipedia-history',
    label: 'Wikipedia · History',
    shortLabel: 'Wiki History',
    perspective: 'Collaborative History Archive',
    isHistory: true,
  },
  {
    id: 'grokipedia',
    label: 'Grokipedia',
    shortLabel: 'Grokipedia',
    perspective: 'AI-Curated Encyclopedia',
    isHistory: false,
  },
  {
    id: 'grokipedia-history',
    label: 'Grokipedia · History',
    shortLabel: 'Grok History',
    perspective: 'Historical Synthesis',
    isHistory: true,
  },
];

export function InAppResearchWindow({
  open,
  country,
  initialSource,
  isMobile = false,
  minimizedBottomPx = 88,
  onClose,
}: InAppResearchWindowProps) {
  const [source, setSource] = useState<EncyclopediaSourceId>(initialSource);
  const [windowMode, setWindowMode] = useState<WindowMode>('normal');
  const [viewMode, setViewMode] = useState<ViewMode>('reader');
  const [article, setArticle] = useState<EncyclopediaArticle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [fetchNonce, setFetchNonce] = useState(0);

  const readerScrollRef = useRef<HTMLDivElement>(null);

  // Sync incoming source & restore window whenever user launches a new research page
  useEffect(() => {
    if (!open) return;
    setSource(initialSource);
    setWindowMode((prev) => (prev === 'minimized' ? 'normal' : prev));
    setViewMode('reader');
    setSearchQuery('');
  }, [open, initialSource, country?.cca3]);

  // Always pull fresh live article from Grokipedia / Wikipedia on open or source switch
  useEffect(() => {
    if (!open || !country) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setViewMode('reader');

    fetchEncyclopediaArticle(country, source)
      .then((data) => {
        if (cancelled) return;
        setArticle(data);
        setLoading(false);

        // If user opened Grokipedia History, automatically jump to the History section
        if (source === 'grokipedia-history' && data.historySectionId) {
          setActiveSectionId(data.historySectionId);
          window.setTimeout(() => {
            const el = document.getElementById(`research-sec-${data.historySectionId}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        } else {
          setActiveSectionId(null);
          readerScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load encyclopedia article.');
        setArticle(null);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, country, source, fetchNonce]);

  // Escape closes ONLY the research window (capture phase so drawer beneath stays open)
  useEffect(() => {
    if (!open || windowMode === 'minimized') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, windowMode, onClose]);

  const filteredSections = useMemo(() => {
    if (!article) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return article.sections;
    return article.sections.filter(
      (sec) =>
        sec.heading.toLowerCase().includes(q) ||
        sec.paragraphs.some((p) => p.toLowerCase().includes(q))
    );
  }, [article, searchQuery]);

  const activeTabMeta = SOURCE_TABS.find((t) => t.id === source) ?? SOURCE_TABS[0];
  const isFullscreen = windowMode === 'fullscreen';

  const jumpToSection = (sectionId: string) => {
    setActiveSectionId(sectionId);
    const el = document.getElementById(`research-sec-${sectionId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <PanelErrorBoundary title="Research" resetKey={`${country?.cca3 ?? ''}:${windowMode}`}>
    <AnimatePresence initial={false} mode="popLayout">
      {open && country && windowMode === 'minimized' ? (
        <motion.div
          key="research-minimized"
          variants={dockSlideUpVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="region"
          aria-label="Minimized research window"
          data-testid="research-window-minimized"
          style={isMobile ? { bottom: `${minimizedBottomPx}px` } : undefined}
          className={`pointer-events-auto fixed left-1/2 z-50 -translate-x-1/2 flex items-center gap-2.5 rounded-2xl liquid-glass modal-luminous-shell px-3.5 py-2 shadow-2xl border border-cyan-500/35 max-w-[calc(100vw-1.5rem)] ${
            isMobile ? '' : 'top-[4.75rem]'
          }`}
        >
          <CountryFlag
            svgUrl={country.flagSvg}
            pngUrl={country.flagPng}
            alt={country.flagAlt}
            iso2={country.cca2}
            size="xs"
          />
          <button
            type="button"
            onClick={() => setWindowMode('normal')}
            data-testid="research-window-restore"
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded px-1"
          >
            <div className="text-xs font-semibold text-slate-950 dark:text-white whitespace-nowrap">
              {country.name} · {activeTabMeta.label}
            </div>
            <div className="text-[10.5px] text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
              Click to restore reader
            </div>
          </button>
          <div className="flex items-center gap-1 border-l border-slate-900/12 dark:border-white/12 pl-2">
            <button
              type="button"
              onClick={() => setWindowMode('fullscreen')}
              aria-label="Maximize research window to fullscreen"
              title="Fullscreen"
              className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close research window"
              title="Close"
              className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      ) : open && country ? (
        <motion.div
          key="research-window"
          variants={modalZoomVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="false"
          aria-label={`In-app encyclopedia and history research for ${country.name}`}
          data-testid="in-app-research-window"
          data-window-mode={windowMode}
          className={`fixed z-50 flex flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell shadow-2xl border border-slate-900/15 dark:border-white/15 transition-[inset,width,height] duration-300 ${
            isFullscreen
              ? 'inset-2.5 sm:inset-4'
              : 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(1040px,94vw)] h-[min(82vh,760px)]'
          }`}
        >
      {/* Window Chrome Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-slate-950/75 px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <CountryFlag
            svgUrl={country.flagSvg}
            pngUrl={country.flagPng}
            alt={country.flagAlt}
            iso2={country.cca2}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                {article?.title || `${country.name} — ${activeTabMeta.label}`}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span>{article?.providerName || activeTabMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span>{article?.perspectiveLabel || activeTabMeta.perspective}</span>
              {article && article.wordCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {article.wordCount.toLocaleString()} words
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Window Controls: Refresh, Minimize, Fullscreen, Close */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setFetchNonce((n) => n + 1)}
            disabled={loading}
            aria-label="Reload live encyclopedia article"
            title="Pull fresh copy"
            className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setWindowMode('minimized')}
            data-testid="research-window-minimize"
            aria-label="Minimize research window"
            title="Minimize window (keep exploring map)"
            className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWindowMode((m) => (m === 'fullscreen' ? 'normal' : 'fullscreen'))}
            data-testid="research-window-fullscreen"
            aria-label={isFullscreen ? 'Exit fullscreen mode' : 'Expand research window to fullscreen'}
            title={isFullscreen ? 'Restore window size' : 'Fullscreen'}
            className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            data-testid="research-window-close"
            aria-label="Close research window"
            title="Close window"
            className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Source Switcher + Reader/Web Toggle + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 bg-slate-50/85 dark:bg-slate-900/75 px-4 py-2">
        <div
          role="tablist"
          aria-label="Encyclopedia and history source"
          className="flex flex-wrap items-center gap-1"
        >
          {SOURCE_TABS.map((tab) => {
            const active = source === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`research-source-${tab.id}`}
                onClick={() => setSource(tab.id)}
                title={`${tab.label} — ${tab.perspective}`}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'bg-slate-900/[0.05] dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
                }`}
              >
                {tab.id === 'openalex-research' ? (
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                ) : tab.id === 'worldbank-profile' ? (
                  <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                ) : tab.id === 'wikivoyage' ? (
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                ) : tab.id === 'wikidata-civic' ? (
                  <Database className="h-3.5 w-3.5" aria-hidden="true" />
                ) : tab.isHistory ? (
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                ) : tab.id === 'grokipedia' ? (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {article?.embeddableUrl && (
            <div
              role="group"
              aria-label="Reader display mode"
              className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'reader'}
                onClick={() => setViewMode('reader')}
                className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  viewMode === 'reader'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Reader
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'live-frame'}
                onClick={() => setViewMode('live-frame')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  viewMode === 'live-frame'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Globe className="h-3 w-3" aria-hidden="true" />
                <span>Live Page</span>
              </button>
            </div>
          )}

          {viewMode === 'reader' && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter chapters…"
                aria-label="Filter sections in article"
                className="h-7 w-40 sm:w-48 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-slate-950/70 pl-8 pr-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'live-frame' && article?.embeddableUrl ? (
        <div className="relative flex-1 bg-white">
          <iframe
            title={`${article.title} — ${article.providerName}`}
            src={article.embeddableUrl}
            sandbox="allow-same-origin allow-scripts allow-popups"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 bg-white/90 dark:bg-[#0B111E]/95">
          {/* Interactive Table of Contents Sidebar */}
          {article && article.sections.length > 0 && (
            <nav
              aria-label="Article table of contents"
              className="hidden md:flex w-60 shrink-0 flex-col border-r border-slate-900/10 dark:border-white/10 bg-slate-50/75 dark:bg-slate-950/55 overflow-y-auto p-3 atlas-scroll"
            >
              <div className="px-2 pb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Table of Contents
              </div>
              {article.historySectionId && (
                <button
                  type="button"
                  onClick={() => jumpToSection(article.historySectionId!)}
                  className="mb-2 flex items-center gap-1.5 rounded-lg bg-cyan-600/12 dark:bg-cyan-500/15 border border-cyan-600/30 dark:border-cyan-400/30 px-2.5 py-1.5 text-left text-xs font-semibold text-cyan-900 dark:text-cyan-100 hover:bg-cyan-600/20"
                >
                  <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Jump to History</span>
                </button>
              )}
              <ul className="space-y-0.5">
                {article.sections.map((sec) => {
                  const isActive = activeSectionId === sec.id;
                  return (
                    <li key={sec.id}>
                      <button
                        type="button"
                        onClick={() => jumpToSection(sec.id)}
                        className={`w-full rounded-md px-2 py-1 text-left text-xs transition-colors truncate ${
                          sec.level === 3 ? 'pl-4 text-[11px]' : 'font-medium'
                        } ${
                          isActive
                            ? 'bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-100'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {sec.heading}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

          {/* Structured Editorial Article Body */}
          <div
            ref={readerScrollRef}
            className="flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7 atlas-scroll"
          >
            {loading ? (
              <div className="mx-auto max-w-2xl space-y-4 animate-pulse" aria-busy="true">
                <div className="h-7 w-2/3 rounded-lg bg-slate-900/10 dark:bg-white/10" />
                <div className="h-4 w-full rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                <div className="h-4 w-11/12 rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                <div className="h-4 w-4/5 rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                <div className="mt-6 h-6 w-1/3 rounded-lg bg-slate-900/10 dark:bg-white/10" />
                <div className="h-4 w-full rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                <div className="h-4 w-10/12 rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
              </div>
            ) : error ? (
              <div className="mx-auto max-w-xl rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-900 dark:text-rose-100">
                <p className="font-semibold">Unable to load this encyclopedia edition</p>
                <p className="mt-1 text-xs opacity-90">{error}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSource('wikipedia-history')}
                    className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500"
                  >
                    Open Wikipedia History Instead
                  </button>
                  <button
                    type="button"
                    onClick={() => setFetchNonce((n) => n + 1)}
                    className="rounded-lg border border-slate-900/15 dark:border-white/15 px-3 py-1.5 text-xs font-medium"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : article ? (
              <article className="mx-auto max-w-[68ch] space-y-6">
                <header className="border-b border-slate-900/10 dark:border-white/10 pb-4">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {article.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span>Source: {article.providerName}</span>
                    <span aria-hidden="true">·</span>
                    <span>Live in-app pull</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={article.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span>Canonical Reference</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </header>

                {/* Lead Paragraphs */}
                {article.leadParagraphs.length > 0 && !searchQuery.trim() && (
                  <div className="space-y-3.5 text-[15px] leading-[1.75] text-slate-800 dark:text-slate-200">
                    {article.leadParagraphs.map((para, idx) => (
                      <p key={`lead-${idx}`}>{para}</p>
                    ))}
                  </div>
                )}

                {/* Structured Sections */}
                <div className="space-y-6">
                  {filteredSections.map((sec) => (
                    <section
                      key={sec.id}
                      id={`research-sec-${sec.id}`}
                      className="scroll-mt-6 space-y-3"
                    >
                      {sec.level === 2 ? (
                        <h2 className="border-b border-slate-900/10 dark:border-white/10 pb-1.5 font-display text-lg font-semibold text-slate-950 dark:text-white">
                          {sec.heading}
                        </h2>
                      ) : (
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          {sec.heading}
                        </h3>
                      )}
                      {sec.paragraphs.map((para, idx) => (
                        <p
                          key={`${sec.id}-p-${idx}`}
                          className="text-[14.5px] leading-[1.75] text-slate-700 dark:text-slate-300"
                        >
                          {para}
                        </p>
                      ))}
                    </section>
                  ))}

                  {filteredSections.length === 0 && searchQuery.trim() && (
                    <div className="rounded-xl border border-slate-900/10 dark:border-white/10 p-5 text-center text-xs text-slate-600 dark:text-slate-400">
                      No chapters matched &ldquo;{searchQuery}&rdquo;. Try another keyword or switch between Grokipedia and Wikipedia History above.
                    </div>
                  )}
                </div>
              </article>
            ) : null}
          </div>
        </div>
      )}
        </motion.div>
      ) : null}
    </AnimatePresence>
    </PanelErrorBoundary>
  );
}
