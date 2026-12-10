import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  canGoBackHistory,
  canGoForwardHistory,
  createLinkHistory,
  extractDomainLabel,
  goBackHistory,
  goForwardHistory,
  normalizeInAppUrl,
  prefersReaderView,
  pushLinkHistory,
  resolveEmbeddableLinkUrl,
  type InAppLinkHistoryState,
} from '../utils/inAppLinkViewer';
import { dockSlideUpVariants, modalZoomVariants } from '../utils/motionPresets';
import { PanelErrorBoundary } from './PanelErrorBoundary';

export interface InAppLinkWindowProps {
  open: boolean;
  openNonce?: number;
  url: string | null;
  title?: string;
  onClose: () => void;
}

type WindowMode = 'normal' | 'fullscreen' | 'minimized';
type ViewMode = 'web' | 'reader';

interface ReaderPreviewPayload {
  url: string;
  title: string;
  description: string;
  siteName: string;
  paragraphs: string[];
  frameBlockedHint?: boolean;
}

export function InAppLinkWindow({
  open,
  openNonce = 0,
  url,
  title,
  onClose,
}: InAppLinkWindowProps) {
  const [windowMode, setWindowMode] = useState<WindowMode>('normal');
  const [viewMode, setViewMode] = useState<ViewMode>('web');
  const [history, setHistory] = useState<InAppLinkHistoryState>(() => createLinkHistory());
  const [reloadNonce, setReloadNonce] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [readerData, setReaderData] = useState<ReaderPreviewPayload | null>(null);

  // Push new incoming URL onto history stack and restore window if minimized
  useEffect(() => {
    if (!open || !url) return;
    const safeUrl = normalizeInAppUrl(url);
    if (!safeUrl) return;
    const cleanTitle = (title || '').trim() || extractDomainLabel(safeUrl);
    setHistory((prev) => pushLinkHistory(prev, { url: safeUrl, title: cleanTitle }));
    setWindowMode((prev) => (prev === 'minimized' ? 'normal' : prev));
    setViewMode(prefersReaderView(safeUrl) ? 'reader' : 'web');
    setIframeLoaded(false);
    setReaderData(null);
    setReaderError(null);
  }, [open, openNonce, url, title]);

  const currentEntry =
    history.index >= 0 && history.index < history.entries.length
      ? history.entries[history.index]
      : null;

  const resolvedEmbed = useMemo(
    () => (currentEntry ? resolveEmbeddableLinkUrl(currentEntry.url) : null),
    [currentEntry]
  );

  // Escape closes ONLY the link window (capture phase so panels underneath remain open)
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

  // Fetch Reader View content on demand when user switches to Reader mode
  useEffect(() => {
    if (!open || viewMode !== 'reader' || !currentEntry) return;
    if (readerData && readerData.url === currentEntry.url) return;
    let cancelled = false;
    setReaderLoading(true);
    setReaderError(null);

    fetch(`/api/link-reader?url=${encodeURIComponent(currentEntry.url)}`)
      .then(async (res) => {
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error || `Unable to extract readable view (${res.status}).`);
        }
        return (await res.json()) as ReaderPreviewPayload;
      })
      .then((data) => {
        if (cancelled) return;
        setReaderData(data);
        setReaderLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setReaderError(
          err instanceof Error ? err.message : 'Reader summary could not be retrieved for this page.'
        );
        setReaderLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, viewMode, currentEntry, readerData]);

  if (!open || !currentEntry || !resolvedEmbed) return null;

  const domain = extractDomainLabel(currentEntry.url);
  const canBack = canGoBackHistory(history);
  const canForward = canGoForwardHistory(history);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentEntry.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard write failure in restricted contexts
    }
  };

  return (
    <AnimatePresence>
      {open && windowMode === 'minimized' && (
        <motion.div
          key="in-app-link-minimized-pill"
          variants={dockSlideUpVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="region"
          aria-label="Minimized in-app browser window"
          data-testid="in-app-link-minimized-pill"
          className="fixed bottom-[156px] right-4 sm:right-5 z-[90] flex items-center gap-2 rounded-2xl liquid-glass modal-luminous-shell px-3.5 py-2 shadow-2xl"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shrink-0">
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <button
            type="button"
            onClick={() => setWindowMode('normal')}
            data-testid="in-app-link-restore-pill-btn"
            className="flex flex-col text-left hover:opacity-90 min-w-0"
          >
            <span className="truncate text-xs font-semibold text-slate-950 dark:text-white max-w-[175px]">
              {currentEntry.title}
            </span>
            <span className="truncate text-[10.5px] text-slate-500 dark:text-slate-400 max-w-[175px]">
              {domain} · Click to restore
            </span>
          </button>
          <button
            type="button"
            onClick={() => setWindowMode('fullscreen')}
            aria-label="Maximize in-app link window"
            title="Maximize"
            className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close in-app link window"
            title="Close"
            className="glass-interactive flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}

      {open && windowMode !== 'minimized' && (
        <motion.div
          key="in-app-link-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className={`fixed inset-0 z-[90] flex items-center justify-center ${
            windowMode === 'fullscreen'
              ? 'p-0'
              : 'bg-slate-950/35 dark:bg-slate-950/60 p-2 sm:p-5'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget && windowMode !== 'fullscreen') {
              setWindowMode('minimized');
            }
          }}
        >
          <motion.section
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            role="dialog"
            aria-modal="true"
            aria-label={`In-app viewer for ${currentEntry.title}`}
            data-testid="in-app-link-window"
            data-window-mode={windowMode}
            className={`relative flex flex-col overflow-hidden bg-white/[0.97] dark:bg-[#0B1221]/[0.97] text-slate-900 dark:text-slate-100 shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/12 transition-[width,height,border-radius] duration-200 ${
              windowMode === 'fullscreen'
                ? 'h-full w-full rounded-none border-0'
                : 'h-[85vh] w-full max-w-5xl rounded-2xl border border-slate-900/15 dark:border-white/15'
            }`}
          >
            {/* Window Header Chrome */}
            <header className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3 py-2 sm:px-4">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {/* Back / Forward / Reload */}
                <div className="flex items-center overflow-hidden rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] shrink-0">
                  <button
                    type="button"
                    disabled={!canBack}
                    onClick={() => {
                      setHistory((h) => goBackHistory(h));
                      setIframeLoaded(false);
                      setReaderData(null);
                    }}
                    aria-label="Back to previous link"
                    className="flex h-7 w-7 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 border-r border-slate-900/10 dark:border-white/10"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canForward}
                    onClick={() => {
                      setHistory((h) => goForwardHistory(h));
                      setIframeLoaded(false);
                      setReaderData(null);
                    }}
                    aria-label="Forward to next link"
                    className="flex h-7 w-7 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 border-r border-slate-900/10 dark:border-white/10"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIframeLoaded(false);
                      setReloadNonce((n) => n + 1);
                      if (viewMode === 'reader') setReaderData(null);
                    }}
                    aria-label="Reload page"
                    title="Reload"
                    className="flex h-7 w-7 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Title & Address Pill */}
                <div className="flex items-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 px-2.5 py-1 min-w-0 flex-1">
                  <Globe className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-slate-950 dark:text-white leading-tight">
                      {currentEntry.title}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                      {currentEntry.url}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    aria-label="Copy link address"
                    title={copied ? 'Copied' : 'Copy link'}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white shrink-0"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Web Frame vs Reader View Switcher */}
                <div
                  role="group"
                  aria-label="Page display mode"
                  className="hidden sm:flex items-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.04] dark:bg-white/[0.04] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('web')}
                    aria-pressed={viewMode === 'web'}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      viewMode === 'web'
                        ? 'bg-cyan-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    <span>Web View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('reader')}
                    data-testid="in-app-link-reader-btn"
                    aria-pressed={viewMode === 'reader'}
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                      viewMode === 'reader'
                        ? 'bg-cyan-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    <span>Reader</span>
                  </button>
                </div>

                {/* Minimize */}
                <button
                  type="button"
                  onClick={() => setWindowMode('minimized')}
                  data-testid="in-app-link-minimize-btn"
                  aria-label="Minimize in-app link window"
                  title="Minimize window"
                  className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                {/* Maximize / Restore */}
                <button
                  type="button"
                  onClick={() =>
                    setWindowMode((m) => (m === 'fullscreen' ? 'normal' : 'fullscreen'))
                  }
                  data-testid="in-app-link-maximize-btn"
                  aria-label={
                    windowMode === 'fullscreen'
                      ? 'Restore in-app link window'
                      : 'Maximize in-app link window'
                  }
                  title={windowMode === 'fullscreen' ? 'Restore window' : 'Maximize window'}
                  className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10"
                >
                  {windowMode === 'fullscreen' ? (
                    <Minimize2 className="h-3.5 w-3.5" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" />
                  )}
                </button>

                {/* Close */}
                <button
                  type="button"
                  onClick={onClose}
                  data-testid="in-app-link-close-btn"
                  aria-label="Close in-app link window"
                  title="Close"
                  className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Helpful fallback bar for sites with strict frame policies */}
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-900/8 dark:border-white/8 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="truncate">
                Viewing <strong className="font-semibold text-slate-800 dark:text-slate-200">{domain}</strong> inside LEFATSHE.WORLD
              </span>
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === 'web' ? 'reader' : 'web'))}
                className="font-medium text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap shrink-0"
              >
                {viewMode === 'web'
                  ? 'Page blank? Switch to Reader View'
                  : 'Switch back to live Web View'}
              </button>
            </div>

            {/* Viewport Body */}
            <div className="relative flex-1 min-h-0 bg-white dark:bg-[#0B111E]">
              <PanelErrorBoundary title="In-App Link Viewer">
                {viewMode === 'web' ? (
                  <>
                    {!iframeLoaded && (
                      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-white/75 dark:bg-[#0B111E]/75">
                        <div className="flex items-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-sm">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-600 dark:text-cyan-400" />
                          <span>Loading {domain}…</span>
                        </div>
                      </div>
                    )}
                    <iframe
                      key={`${resolvedEmbed.embedUrl}:${reloadNonce}`}
                      title={currentEntry.title}
                      data-testid="in-app-link-iframe"
                      src={resolvedEmbed.embedUrl}
                      onLoad={() => setIframeLoaded(true)}
                      sandbox="allow-same-origin allow-scripts allow-forms allow-presentation"
                      referrerPolicy="no-referrer"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      className="h-full w-full border-0 bg-white"
                    />
                  </>
                ) : (
                  <div className="h-full overflow-y-auto px-5 py-6 sm:px-8 atlas-scroll">
                    {readerLoading ? (
                      <div className="mx-auto max-w-2xl space-y-4 animate-pulse" aria-busy="true">
                        <div className="h-7 w-2/3 rounded-lg bg-slate-900/10 dark:bg-white/10" />
                        <div className="h-4 w-full rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                        <div className="h-4 w-11/12 rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                        <div className="h-4 w-4/5 rounded bg-slate-900/[0.06] dark:bg-white/[0.06]" />
                      </div>
                    ) : readerError ? (
                      <div className="mx-auto max-w-xl rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/90 dark:bg-slate-900/70 p-6 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                          <Globe className="h-4 w-4" aria-hidden="true" />
                          <span>{domain}</span>
                        </div>
                        <h3 className="mt-2 font-display text-lg font-bold text-slate-950 dark:text-white">
                          {currentEntry.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          This external site restricts automated preview and third-party framing. You can copy its address below or try loading it in Web View.
                        </p>
                        <div className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white dark:bg-slate-950/70 px-3 py-2 font-mono text-[11.5px] text-slate-700 dark:text-slate-300 break-all">
                          {currentEntry.url}
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyUrl}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
                          >
                            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copied ? 'Link Copied' : 'Copy URL'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReaderData(null);
                              setReaderError(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Retry Reader</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode('web')}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <span>Try Live Frame</span>
                          </button>
                        </div>
                      </div>
                    ) : readerData ? (
                      <article className="mx-auto max-w-[68ch] space-y-4">
                        <header className="border-b border-slate-900/10 dark:border-white/10 pb-4">
                          <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                            {readerData.siteName || domain}
                          </p>
                          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                            {readerData.title || currentEntry.title}
                          </h1>
                          {readerData.description && (
                            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                              {readerData.description}
                            </p>
                          )}
                        </header>
                        {readerData.paragraphs.length > 0 ? (
                          <div className="space-y-3.5 text-[15px] leading-[1.75] text-slate-800 dark:text-slate-200">
                            {readerData.paragraphs.map((p, idx) => (
                              <p key={idx}>{p}</p>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            No readable article body was exposed by this page. Switch back to Web View to interact with it directly.
                          </p>
                        )}
                      </article>
                    ) : null}
                  </div>
                )}
              </PanelErrorBoundary>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
