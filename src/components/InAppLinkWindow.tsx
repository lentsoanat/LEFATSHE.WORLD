import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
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
  requestedUrl?: string;
  url: string;
  title: string;
  description: string;
  siteName: string;
  headings?: string[];
  paragraphs: string[];
  frameBlockedHint?: boolean;
  partial?: boolean;
  statusCode?: number;
  blockedReason?: string;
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
  const [readerFetchNonce, setReaderFetchNonce] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [readerData, setReaderData] = useState<ReaderPreviewPayload | null>(null);
  const lastFetchedReaderKeyRef = useRef<string | null>(null);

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
    lastFetchedReaderKeyRef.current = null;
  }, [open, openNonce, url, title]);

  const currentEntry =
    history.index >= 0 && history.index < history.entries.length
      ? history.entries[history.index]
      : null;

  const currentUrl = currentEntry?.url ?? null;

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

  // Fetch Reader View content once per (URL, retryNonce) — immune to HTTP redirect URL changes
  useEffect(() => {
    if (!open || viewMode !== 'reader' || !currentUrl) return;
    const fetchKey = `${currentUrl}::${readerFetchNonce}`;
    if (lastFetchedReaderKeyRef.current === fetchKey) return;
    lastFetchedReaderKeyRef.current = fetchKey;

    let cancelled = false;
    setReaderLoading(true);
    setReaderError(null);

    fetch(`/api/link-reader?url=${encodeURIComponent(currentUrl)}`)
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
  }, [open, viewMode, currentUrl, readerFetchNonce]);

  const canRenderWindow = Boolean(open && currentEntry && resolvedEmbed);
  const activeExternalUrl = currentEntry
    ? normalizeInAppUrl(readerData?.url ?? '') ?? currentEntry.url
    : '';
  const domain = activeExternalUrl ? extractDomainLabel(activeExternalUrl) : '';
  const canBack = canGoBackHistory(history);
  const canForward = canGoForwardHistory(history);

  const navigateHistory = (direction: 'back' | 'forward') => {
    const nextState = direction === 'back' ? goBackHistory(history) : goForwardHistory(history);
    if (nextState.index === history.index) return;
    const nextEntry = nextState.entries[nextState.index];
    setHistory(nextState);
    setIframeLoaded(false);
    setReaderData(null);
    setReaderError(null);
    lastFetchedReaderKeyRef.current = null;
    if (nextEntry) {
      setViewMode(prefersReaderView(nextEntry.url) ? 'reader' : 'web');
    }
  };

  const handleCopyUrl = async () => {
    if (!activeExternalUrl) return;
    try {
      await navigator.clipboard.writeText(activeExternalUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard write failure in restricted contexts
    }
  };

  const handleRetryReader = () => {
    lastFetchedReaderKeyRef.current = null;
    setReaderData(null);
    setReaderError(null);
    setReaderFetchNonce((n) => n + 1);
  };

  return (
    <AnimatePresence>
      {canRenderWindow && currentEntry && windowMode === 'minimized' && (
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

      {canRenderWindow && currentEntry && resolvedEmbed && windowMode !== 'minimized' && (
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
                    onClick={() => navigateHistory('back')}
                    aria-label="Back to previous link"
                    className="flex h-7 w-7 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 border-r border-slate-900/10 dark:border-white/10"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canForward}
                    onClick={() => navigateHistory('forward')}
                    aria-label="Forward to next link"
                    className="flex h-7 w-7 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-35 border-r border-slate-900/10 dark:border-white/10"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (viewMode === 'reader') {
                        handleRetryReader();
                      } else {
                        setIframeLoaded(false);
                        setReloadNonce((n) => n + 1);
                      }
                    }}
                    aria-label="Reload page"
                    title="Reload"
                    className="flex h-7 w-7 items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Title & Address Bar */}
                <div className="flex items-center gap-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/80 dark:bg-slate-950/60 px-2.5 py-1 min-w-0 flex-1">
                  <Globe className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-slate-950 dark:text-white leading-tight">
                      {readerData?.title || currentEntry.title}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                      {activeExternalUrl}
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
                {/* Direct Open in New Tab (bypasses capture interceptor) */}
                <a
                  href={activeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-inapp-bypass="true"
                  data-testid="in-app-link-open-external"
                  aria-label={`Open ${domain} in a new browser tab`}
                  title="Open in new tab"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-600/25 dark:border-cyan-400/25 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Open Site</span>
                </a>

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
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/8 dark:border-white/8 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="truncate">
                Viewing <strong className="font-semibold text-slate-800 dark:text-slate-200">{domain}</strong> inside LEFATSHE.WORLD
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === 'web' ? 'reader' : 'web'))}
                  className="font-medium text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap"
                >
                  {viewMode === 'web'
                    ? 'Page blank? Switch to Reader View'
                    : 'Try live Web View'}
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
                <a
                  href={activeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-inapp-bypass="true"
                  className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200 hover:text-cyan-700 dark:hover:text-cyan-300 hover:underline whitespace-nowrap"
                >
                  <span>Open in New Tab</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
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
                      sandbox="allow-same-origin allow-scripts allow-forms allow-presentation allow-popups"
                      referrerPolicy="no-referrer"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      className="h-full w-full border-0 bg-white"
                    />
                  </>
                ) : (
                  <div className="h-full overflow-y-auto px-5 py-6 sm:px-8 atlas-scroll">
                    {readerLoading ? (
                      <div className="mx-auto max-w-2xl space-y-4 animate-pulse" aria-busy="true">
                        <div className="h-4 w-32 rounded bg-cyan-500/20" />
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
                          This external portal restricts automated reader extraction and embedded framing. Open it directly in a new tab for the full interactive page.
                        </p>
                        <div className="mt-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white dark:bg-slate-950/70 px-3 py-2 font-mono text-[11.5px] text-slate-700 dark:text-slate-300 break-all">
                          {activeExternalUrl}
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <a
                            href={activeExternalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-inapp-bypass="true"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Open Official Page</span>
                          </a>
                          <button
                            type="button"
                            onClick={handleCopyUrl}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copied ? 'Link Copied' : 'Copy URL'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRetryReader}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Retry Reader</span>
                          </button>
                        </div>
                      </div>
                    ) : readerData ? (
                      <article className="mx-auto max-w-[70ch] space-y-5">
                        <header className="border-b border-slate-900/10 dark:border-white/10 pb-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                              {readerData.siteName || domain}
                            </p>
                            <a
                              href={activeExternalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-inapp-bypass="true"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-cyan-500 transition-colors"
                            >
                              <span>Open Official Portal</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </div>
                          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                            {readerData.title || currentEntry.title}
                          </h1>
                          {readerData.description && (
                            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                              {readerData.description}
                            </p>
                          )}
                        </header>

                        {readerData.headings && readerData.headings.length > 0 && (
                          <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03] px-4 py-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Page Sections & Highlights
                            </div>
                            <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-200">
                              {readerData.headings.slice(0, 8).map((h, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-cyan-500 shrink-0" aria-hidden="true" />
                                  <span>{h}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {readerData.paragraphs.length > 0 ? (
                          <div className="space-y-3.5 text-[15px] leading-[1.75] text-slate-800 dark:text-slate-200">
                            {readerData.paragraphs.map((p, idx) => (
                              <p key={idx}>{p}</p>
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-50/90 dark:bg-slate-900/60 p-5 space-y-3">
                            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                              {readerData.blockedReason ||
                                'This source is an interactive data dashboard or live portal whose full charts, tables, and filters run directly on the publisher website.'}
                            </p>
                            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white dark:bg-slate-950/70 px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                              {activeExternalUrl}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <a
                                href={activeExternalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-inapp-bypass="true"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Launch Full Portal in New Tab</span>
                              </a>
                              <button
                                type="button"
                                onClick={handleCopyUrl}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/15 bg-white dark:bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10"
                              >
                                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                                <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
                              </button>
                              {!readerData.frameBlockedHint && (
                                <button
                                  type="button"
                                  onClick={() => setViewMode('web')}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/12 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
                                >
                                  <span>Try Embedded Frame</span>
                                </button>
                              )}
                            </div>
                          </div>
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

