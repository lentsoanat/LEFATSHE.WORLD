import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  RefreshCw,
  Tv,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  YouTubeContentPerspective,
  YouTubeNewsChannel,
  YouTubeNewsContext,
  YouTubeNewsPayload,
  YouTubeVideoItem,
} from '../types/atlas';
import { fetchYouTubeAreaNews } from '../services/dataService';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import {
  YOUTUBE_PERSPECTIVE_OPTIONS,
  buildYouTubeChannelUrl,
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
  clampMiniPlayerPosition,
  computeInitialMiniPlayerPosition,
  formatPerspectiveLabel,
  type MiniPlayerPosition,
} from '../utils/youtubeNews';
import {
  modalBackdropVariants,
  modalZoomVariants,
  trayCollapseVariants,
} from '../utils/motionPresets';

export type YouTubePlayerDisplayMode = 'floating' | 'minimized' | 'fullscreen';

interface YouTubeMiniPlayerProps {
  open: boolean;
  mode: YouTubePlayerDisplayMode;
  context: YouTubeNewsContext | null;
  onChangeMode: (mode: YouTubePlayerDisplayMode) => void;
  onClose: () => void;
}

const FLOATING_WIDTH = 408;
const FLOATING_HEIGHT_COLLAPSED = 326;
const FLOATING_HEIGHT_EXPANDED = 512;
const MINIMIZED_WIDTH = 316;
const MINIMIZED_HEIGHT = 56;

const KIND_LABELS: Record<YouTubeNewsContext['kind'], string> = {
  country: 'Explore TV',
  corridor: 'Trade Corridor',
  disruption: 'Weather & Hazard Watch',
  turmoil: 'Ocean Watch',
  region: 'Regional TV',
};

function getDefaultPerspectiveForContext(
  ctx: YouTubeNewsContext | null
): YouTubeContentPerspective {
  if (!ctx) return 'all';
  if (ctx.perspective) return ctx.perspective;
  return ctx.kind === 'country' || ctx.kind === 'region' ? 'all' : 'news';
}

function getPerspectiveTextAccent(perspective?: YouTubeContentPerspective): string {
  switch (perspective) {
    case 'tourism':
      return 'text-teal-700 dark:text-teal-300';
    case 'leisure':
      return 'text-fuchsia-700 dark:text-fuchsia-300';
    case 'social':
      return 'text-orange-700 dark:text-orange-300';
    case 'economy':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'sports':
      return 'text-lime-700 dark:text-lime-300';
    case 'news':
      return 'text-cyan-700 dark:text-cyan-300';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

function VideoThumb({
  video,
  isActive,
}: {
  video: YouTubeVideoItem;
  isActive: boolean;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-900/90 ring-1 ring-slate-900/10 dark:ring-white/10">
      {!failed && video.thumbnailUrl ? (
        <img
          src={video.thumbnailUrl}
          alt={video.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-400">
          <Play className="h-4 w-4" aria-hidden="true" />
        </div>
      )}
      {isActive && (
        <div className="absolute inset-0 flex items-center justify-center bg-cyan-950/55">
          <Play className="h-4 w-4 fill-cyan-300 text-cyan-300" aria-hidden="true" />
        </div>
      )}
      {video.durationText && (
        <span
          className={`absolute bottom-1 right-1 rounded px-1 py-0.5 font-mono text-[9px] font-semibold leading-none tabular-nums ${
            video.isLive
              ? 'bg-rose-600 text-white'
              : 'bg-slate-950/85 text-white'
          }`}
        >
          {video.durationText}
        </span>
      )}
    </div>
  );
}

export function YouTubeMiniPlayer({
  open,
  mode,
  context,
  onChangeMode,
  onClose,
}: YouTubeMiniPlayerProps) {
  const [payload, setPayload] = useState<YouTubeNewsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [autoplayNext, setAutoplayNext] = useState(false);
  const [activeTab, setActiveTab] = useState<'latest' | 'channels'>('latest');
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [channelFeedLoading, setChannelFeedLoading] = useState(false);
  const [channelSpecificVideos, setChannelSpecificVideos] = useState<YouTubeVideoItem[] | null>(null);
  const [queueOpen, setQueueOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768
  );
  const [perspective, setPerspective] = useState<YouTubeContentPerspective>(() =>
    getDefaultPerspectiveForContext(context)
  );

  // Draggable viewport position
  const hasUserDraggedRef = useRef(false);
  const computeDefaultPosition = useCallback(
    (
      vp: { width: number; height: number },
      dims: { width: number; height: number },
      displayMode: YouTubePlayerDisplayMode
    ): MiniPlayerPosition => {
      const mobileViewport = vp.width < 768;
      if (displayMode === 'minimized') {
        const effectiveW = mobileViewport ? Math.min(MINIMIZED_WIDTH, vp.width - 20) : MINIMIZED_WIDTH;
        return clampMiniPlayerPosition(
          {
            x: mobileViewport ? Math.max(10, Math.round((vp.width - effectiveW) / 2)) : vp.width - MINIMIZED_WIDTH - 20,
            y: mobileViewport ? 64 : vp.height - MINIMIZED_HEIGHT - 92,
          },
          { width: effectiveW, height: MINIMIZED_HEIGHT },
          vp
        );
      }
      if (mobileViewport) {
        const effectiveW = Math.min(FLOATING_WIDTH, vp.width - 20);
        return clampMiniPlayerPosition(
          {
            x: Math.max(10, Math.round((vp.width - effectiveW) / 2)),
            y: 62,
          },
          { width: effectiveW, height: dims.height },
          vp
        );
      }
      return computeInitialMiniPlayerPosition(vp, dims, true);
    },
    []
  );

  const [position, setPosition] = useState<MiniPlayerPosition>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 420 };
    const vp = { width: window.innerWidth, height: window.innerHeight };
    const initialHeight = vp.width < 768 ? FLOATING_HEIGHT_COLLAPSED : FLOATING_HEIGHT_EXPANDED;
    return computeDefaultPosition(vp, { width: FLOATING_WIDTH, height: initialHeight }, 'floating');
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
  });

  const panelDimensions = useMemo(() => {
    const vpWidth = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const mobileViewport = vpWidth < 768;
    if (mode === 'minimized') {
      return {
        width: mobileViewport ? Math.min(MINIMIZED_WIDTH, vpWidth - 20) : MINIMIZED_WIDTH,
        height: MINIMIZED_HEIGHT,
      };
    }
    return {
      width: mobileViewport ? Math.min(FLOATING_WIDTH, vpWidth - 20) : FLOATING_WIDTH,
      height: queueOpen ? FLOATING_HEIGHT_EXPANDED : FLOATING_HEIGHT_COLLAPSED,
    };
  }, [mode, queueOpen]);

  // Reset mobile docking position & compact tray cleanly each time TV player opens on mobile
  const prevOpenRef = useRef(open);
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (open && !wasOpen && typeof window !== 'undefined' && window.innerWidth < 768) {
      hasUserDraggedRef.current = false;
      setQueueOpen(false);
      const vp = { width: window.innerWidth, height: window.innerHeight };
      setPosition(
        computeDefaultPosition(
          vp,
          { width: Math.min(FLOATING_WIDTH, vp.width - 20), height: FLOATING_HEIGHT_COLLAPSED },
          mode
        )
      );
    }
  }, [open, mode, computeDefaultPosition]);

  // Keep player safely docked & clamped when switching between minimized / expanded / resized viewport
  useEffect(() => {
    if (typeof window === 'undefined' || mode === 'fullscreen') return;
    const syncPos = () => {
      const vp = { width: window.innerWidth, height: window.innerHeight };
      if (!hasUserDraggedRef.current) {
        setPosition(computeDefaultPosition(vp, panelDimensions, mode));
        return;
      }
      setPosition((prev) => clampMiniPlayerPosition(prev, panelDimensions, vp));
    };
    syncPos();
    window.addEventListener('resize', syncPos);
    return () => window.removeEventListener('resize', syncPos);
  }, [mode, panelDimensions, computeDefaultPosition]);

  const floatingRef = useRef<HTMLElement>(null);

  // Escape exits fullscreen theater mode without hijacking Escape when docked as a floating/minimized PiP player.
  useEffect(() => {
    if (!open || mode !== 'fullscreen') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onChangeMode('floating');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, mode, onChangeMode]);

  const supportsMultiPerspective =
    context?.kind === 'country' || context?.kind === 'region';

  const effectiveContext = useMemo<YouTubeNewsContext | null>(() => {
    if (!context) return null;
    if (supportsMultiPerspective) {
      return {
        ...context,
        perspective,
      };
    }
    return context;
  }, [context, perspective, supportsMultiPerspective]);

  const loadAreaVideos = useCallback(
    async (ctx: YouTubeNewsContext, forceRefresh = false, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setActiveChannelId(null);
      setChannelSpecificVideos(null);
      try {
        const res = await fetchYouTubeAreaNews(ctx, { forceRefresh, signal });
        if (signal?.aborted) return;
        setPayload(res);
        const firstVideo = res.videos[0] ?? res.channelVideos[0] ?? null;
        setActiveVideoId(firstVideo?.videoId ?? null);
        setAutoplayNext(false);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch videos for this area.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Reset perspective when user selects a brand-new country or point of interest
  useEffect(() => {
    setPerspective(getDefaultPerspectiveForContext(context));
    setActiveTab('latest');
  }, [context?.id, context?.perspective]);

  // Automatically pick up latest YouTube news whenever the selected country or POI changes
  useEffect(() => {
    if (!open || !effectiveContext) return;
    const controller = new AbortController();
    void loadAreaVideos(effectiveContext, false, controller.signal);
    return () => controller.abort();
  }, [open, effectiveContext, loadAreaVideos]);

  const handleSelectChannel = useCallback(
    async (channel: YouTubeNewsChannel) => {
      if (!effectiveContext) return;
      setActiveChannelId(channel.channelId);
      setChannelFeedLoading(true);
      try {
        const res = await fetchYouTubeAreaNews(effectiveContext, {
          channelId: channel.channelId,
        });
        const vids = res.channelVideos.length > 0 ? res.channelVideos : res.videos;
        setChannelSpecificVideos(vids);
        if (vids[0]) {
          setActiveVideoId(vids[0].videoId);
          setAutoplayNext(true);
        }
      } catch {
        // Retain current channel list gracefully
      } finally {
        setChannelFeedLoading(false);
      }
    },
    [effectiveContext]
  );

  const allKnownVideos = useMemo(() => {
    const list: YouTubeVideoItem[] = [];
    const seen = new Set<string>();
    for (const v of [
      ...(payload?.videos ?? []),
      ...(payload?.channelVideos ?? []),
      ...(channelSpecificVideos ?? []),
    ]) {
      if (!seen.has(v.videoId)) {
        seen.add(v.videoId);
        list.push(v);
      }
    }
    return list;
  }, [payload, channelSpecificVideos]);

  const activeVideo = useMemo(
    () => allKnownVideos.find((v) => v.videoId === activeVideoId) ?? payload?.videos[0] ?? null,
    [allKnownVideos, activeVideoId, payload]
  );

  const embedUrl = activeVideo ? buildYouTubeEmbedUrl(activeVideo.videoId, autoplayNext) : null;
  const watchUrl = activeVideo ? buildYouTubeWatchUrl(activeVideo.videoId) : null;

  // Pointer-captured drag handlers (smooth GPU transform + iframe pointer shield)
  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'fullscreen') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: position.x,
      originY: position.y,
    };
    setIsDragging(true);
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    hasUserDraggedRef.current = true;
    const dx = e.clientX - dragRef.current.startClientX;
    const dy = e.clientY - dragRef.current.startClientY;
    const clamped = clampMiniPlayerPosition(
      {
        x: dragRef.current.originX + dx,
        y: dragRef.current.originY + dy,
      },
      panelDimensions,
      { width: window.innerWidth, height: window.innerHeight }
    );
    setPosition(clamped);
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
  };

  if (!open || !context) return null;

  const displayedLatestVideos = payload?.videos ?? [];
  const displayedChannelVideos = channelSpecificVideos ?? payload?.channelVideos ?? [];
  const channels = payload?.channels ?? [];
  const kindLabel = KIND_LABELS[context.kind];

  // Shared Playlist & Regional News Channels Panel (used in both Floating Tray & Fullscreen Sidebar)
  const renderPlaylistContent = (isTheater: boolean) => (
    <div className={`flex flex-col ${isTheater ? 'h-full min-h-0' : ''}`}>
      {/* Segmented Tabs: Videos vs Channels & Creators */}
      <div className="shrink-0 border-b border-slate-900/10 dark:border-white/10 px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Country TV feed tabs"
            className="flex items-center rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.06] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'latest'}
              data-testid="yt-tab-latest"
              onClick={() => setActiveTab('latest')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'latest'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {isTheater ? 'Explore Videos' : 'Videos'} ({displayedLatestVideos.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'channels'}
              data-testid="yt-tab-channels"
              onClick={() => setActiveTab('channels')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'channels'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {isTheater ? 'Channels & Creators' : 'Channels'} ({channels.length})
            </button>
          </div>

          {supportsMultiPerspective && activeTab === 'latest' && (
            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {formatPerspectiveLabel(perspective)}
            </span>
          )}
        </div>

        {/* Multi-perspective filter bar: Tourism, Culture & Leisure, Social, News, Economy, Sports */}
        {supportsMultiPerspective && activeTab === 'latest' && (
          <div
            role="group"
            aria-label="Country video perspectives"
            data-testid="yt-perspective-bar"
            className="flex items-center gap-1 overflow-x-auto pb-0.5 atlas-scroll"
          >
            {YOUTUBE_PERSPECTIVE_OPTIONS.map((opt) => {
              const selected = perspective === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`yt-perspective-${opt.id}`}
                  title={opt.label}
                  onClick={() => setPerspective(opt.id)}
                  className={`rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-slate-900/14 dark:bg-white/16 text-slate-950 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable Video / Broadcaster List */}
      <div
        className={`flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5 atlas-scroll ${
          isTheater ? 'min-h-0' : 'max-h-[164px]'
        }`}
      >
        {loading && !payload ? (
          <div className="space-y-2 p-1 animate-pulse" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-2.5 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.05] p-2"
              >
                <div className="h-12 w-20 shrink-0 rounded-lg bg-slate-900/10 dark:bg-white/10" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-4/5 rounded bg-slate-900/10 dark:bg-white/10" />
                  <div className="h-2.5 w-1/2 rounded bg-slate-900/10 dark:bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : activeTab === 'latest' ? (
          displayedLatestVideos.length === 0 ? (
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 p-4 text-center text-xs text-slate-600 dark:text-slate-400">
              {error
                ? error
                : `No recent ${formatPerspectiveLabel(perspective).toLowerCase()} videos found for ${context.areaName}.`}
            </div>
          ) : (
            displayedLatestVideos.map((vid) => {
              const isActive = activeVideo?.videoId === vid.videoId;
              const showInlinePerspective =
                supportsMultiPerspective &&
                perspective === 'all' &&
                Boolean(vid.perspective);
              return (
                <button
                  key={vid.videoId}
                  type="button"
                  data-testid={`yt-video-item-${vid.videoId}`}
                  onClick={() => {
                    setActiveVideoId(vid.videoId);
                    setAutoplayNext(true);
                  }}
                  className={`w-full flex items-start gap-2.5 rounded-xl border p-1.5 text-left transition-colors ${
                    isActive
                      ? 'border-cyan-500/45 bg-cyan-500/12 dark:bg-cyan-500/15'
                      : 'border-transparent hover:border-slate-900/10 dark:hover:border-white/10 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <VideoThumb video={vid} isActive={isActive} />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-slate-950 dark:text-white">
                      {vid.title}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                      {showInlinePerspective && (
                        <>
                          <span
                            className={`shrink-0 font-semibold ${getPerspectiveTextAccent(
                              vid.perspective
                            )}`}
                          >
                            {formatPerspectiveLabel(vid.perspective)}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="truncate font-medium">{vid.channelName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 font-mono tabular-nums">{vid.publishedText}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )
        ) : (
          <div className="space-y-2.5">
            {/* Local & Regional News Broadcaster Selector */}
            <div className="space-y-1">
              {channels.map((ch) => {
                const isSelectedChannel = activeChannelId === ch.channelId;
                const chUrl = buildYouTubeChannelUrl(ch.channelId);
                return (
                  <div
                    key={ch.channelId}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                      isSelectedChannel
                        ? 'border-cyan-500/45 bg-cyan-500/12 dark:bg-cyan-500/15'
                        : 'border-slate-900/8 dark:border-white/8 bg-slate-900/[0.025] dark:bg-white/[0.03] hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`yt-channel-btn-${ch.channelId}`}
                      onClick={() => void handleSelectChannel(ch)}
                      className="flex flex-1 items-center gap-2 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/14 text-rose-600 dark:text-rose-300">
                        <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                          {ch.name}
                        </div>
                        <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                          {ch.scopeLabel}
                        </div>
                      </div>
                    </button>

                    {chUrl && (
                      <a
                        href={chUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${ch.name} on YouTube`}
                        title={`Visit ${ch.name} YouTube channel`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Channel Broadcast Uploads */}
            <div className="border-t border-slate-900/10 dark:border-white/10 pt-2">
              <div className="mb-1.5 px-1 text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                {channelFeedLoading
                  ? 'Loading broadcaster uploads…'
                  : activeChannelId
                    ? 'Latest from selected channel'
                    : 'Recent regional broadcast uploads'}
              </div>
              <div className="space-y-1.5">
                {displayedChannelVideos.map((vid) => {
                  const isActive = activeVideo?.videoId === vid.videoId;
                  return (
                    <button
                      key={`ch-${vid.videoId}`}
                      type="button"
                      onClick={() => {
                        setActiveVideoId(vid.videoId);
                        setAutoplayNext(true);
                      }}
                      className={`w-full flex items-start gap-2.5 rounded-xl border p-1.5 text-left transition-colors ${
                        isActive
                          ? 'border-cyan-500/45 bg-cyan-500/12 dark:bg-cyan-500/15'
                          : 'border-transparent hover:border-slate-900/10 dark:hover:border-white/10 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <VideoThumb video={vid} isActive={isActive} />
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 text-[11.5px] font-semibold leading-snug text-slate-950 dark:text-white">
                          {vid.title}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                          <span className="truncate font-medium">{vid.channelName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 font-mono tabular-nums">{vid.publishedText}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <PanelErrorBoundary title="TV news" resetKey={`${context?.areaName ?? ''}:${mode}`}>
    <AnimatePresence mode="wait">
      {mode === 'fullscreen' ? (
        <motion.div
          key="yt-fullscreen-backdrop"
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          role="dialog"
          aria-modal="true"
          aria-label={`Fullscreen YouTube news player for ${context.areaName}`}
          data-testid="youtube-mini-player"
          data-player-mode="fullscreen"
          className="fixed inset-0 z-[85] flex items-center justify-center atlas-modal-scrim p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex h-[min(88vh,780px)] w-full max-w-[1260px] flex-col overflow-hidden rounded-2xl liquid-glass modal-luminous-shell border border-cyan-500/25 shadow-2xl"
          >
            {/* Fullscreen Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500/30">
                  <Radio className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                    {context.areaName} — Explore TV
                  </h2>
                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                    {kindLabel}
                    {supportsMultiPerspective
                      ? ` · ${formatPerspectiveLabel(perspective)}`
                      : ''}
                    {context.subtitle ? ` · ${context.subtitle}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => effectiveContext && void loadAreaVideos(effectiveContext, true)}
                  disabled={loading}
                  aria-label="Refresh YouTube news feed"
                  title="Refresh latest videos"
                  className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  data-testid="yt-minimize-btn"
                  onClick={() => onChangeMode('minimized')}
                  aria-label="Minimize YouTube news player"
                  title="Minimize to floating bar"
                  className="glass-interactive flex h-8 items-center gap-1.5 rounded-lg border border-slate-900/12 dark:border-white/12 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10"
                >
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Minimize</span>
                </button>
                <button
                  type="button"
                  data-testid="yt-exit-fullscreen-btn"
                  onClick={() => onChangeMode('floating')}
                  aria-label="Return to floating mini player"
                  title="Exit fullscreen (Esc)"
                  className="glass-interactive flex h-8 items-center gap-1.5 rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/18 px-2.5 text-xs font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20"
                >
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Mini Player</span>
                </button>
                <button
                  type="button"
                  data-testid="yt-close-btn"
                  onClick={onClose}
                  aria-label="Close YouTube news player"
                  title="Close player"
                  className="glass-interactive flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/12 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Fullscreen Split Body: Left 16:9 Cinema Video + Right Playlist & Channels Sidebar */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_360px]">
              <div className="flex flex-col min-h-0 bg-slate-950/90 p-4">
                <div className="relative flex-1 min-h-[260px] w-full overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
                  {embedUrl ? (
                    <iframe
                      key={embedUrl}
                      src={embedUrl}
                      title={activeVideo?.title || `${context.areaName} YouTube news`}
                      className="h-full w-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                      <Tv className="h-8 w-8 opacity-60" aria-hidden="true" />
                      <span className="text-xs">
                        {loading ? `Loading latest ${context.areaName} videos…` : 'Select a video to play'}
                      </span>
                    </div>
                  )}
                </div>

                {activeVideo && (
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-2 text-white">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm sm:text-base font-semibold leading-snug text-white">
                        {activeVideo.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                        {activeVideo.perspective && (
                          <>
                            <span className="font-semibold text-teal-300">
                              {formatPerspectiveLabel(activeVideo.perspective)}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-medium text-cyan-300">{activeVideo.channelName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{activeVideo.publishedText}</span>
                        {activeVideo.viewCountText && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{activeVideo.viewCountText}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {watchUrl && (
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap"
                      >
                        <span>Watch on YouTube</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col min-h-0 border-t lg:border-t-0 lg:border-l border-slate-900/10 dark:border-white/10">
                {renderPlaylistContent(true)}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : (
        <aside
          key="yt-floating-shell"
          ref={floatingRef}
          aria-label={`Draggable YouTube news mini player for ${context.areaName}`}
          data-testid="youtube-mini-player"
          data-player-mode={mode}
          style={{
            transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
            width: mode === 'minimized' ? MINIMIZED_WIDTH : FLOATING_WIDTH,
          }}
          className="fixed left-0 top-0 z-[75] max-w-[calc(100vw-20px)] will-change-transform"
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.85 }}
            className={`w-full overflow-hidden rounded-2xl liquid-glass modal-luminous-shell border border-cyan-500/30 dark:border-cyan-400/30 shadow-[0_24px_64px_-12px_rgba(2,6,23,0.72)] ring-1 ring-slate-950/10 dark:ring-cyan-400/20 ${
              isDragging ? 'ring-2 ring-cyan-400/70 select-none' : ''
            }`}
          >
          {/* Draggable Top Bar (works in both Floating & Minimized modes) */}
          <div
            data-testid="yt-player-drag-handle"
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            title="Drag anywhere on screen"
            className={`flex items-center justify-between gap-2 px-3 py-2 touch-none ${
              mode === 'floating' ? 'border-b border-slate-900/10 dark:border-white/10' : ''
            } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripHorizontal
                className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500/25">
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 truncate text-xs font-semibold text-slate-950 dark:text-white">
                  <span className="truncate">{context.areaName}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="shrink-0 text-[10.5px] font-medium text-cyan-700 dark:text-cyan-300">
                    {kindLabel}
                  </span>
                </div>
                {mode === 'minimized' && (
                  <div className="truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                    {loading
                      ? 'Loading tourism, culture, social & news videos…'
                      : activeVideo?.title || 'Click expand to explore country videos & TV'}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {mode === 'floating' && (
                <button
                  type="button"
                  onClick={() => effectiveContext && void loadAreaVideos(effectiveContext, true)}
                  disabled={loading}
                  aria-label="Refresh YouTube news feed"
                  title="Refresh latest videos"
                  className="glass-interactive flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              )}

              {mode === 'minimized' ? (
                <button
                  type="button"
                  data-testid="yt-restore-btn"
                  onClick={() => onChangeMode('floating')}
                  aria-label="Expand YouTube mini player"
                  title="Expand mini player"
                  className="glass-interactive flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg bg-cyan-600/15 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-600/25"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="yt-minimize-btn"
                  onClick={() => onChangeMode('minimized')}
                  aria-label="Minimize YouTube mini player"
                  title="Minimize"
                  className="glass-interactive flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                data-testid="yt-fullscreen-btn"
                onClick={() => onChangeMode('fullscreen')}
                aria-label="Open YouTube news player fullscreen"
                title="Fullscreen theater mode"
                className="glass-interactive flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                data-testid="yt-close-btn"
                onClick={onClose}
                aria-label="Close YouTube news player"
                title="Close"
                className="glass-interactive flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Expanded Floating Player Body */}
          {mode === 'floating' && (
            <div>
              {/* 16:9 Video Viewport with Drag Pointer Shield */}
              <div className="relative aspect-video w-full bg-slate-950">
                {embedUrl ? (
                  <iframe
                    key={embedUrl}
                    src={embedUrl}
                    title={activeVideo?.title || `${context.areaName} YouTube news`}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-slate-300">
                    <Tv className="h-7 w-7 text-cyan-400/70" aria-hidden="true" />
                    <span className="text-xs font-medium">
                      {loading
                        ? `Exploring tourism, culture, social & news for ${context.areaName}…`
                        : error || `No video loaded yet for ${context.areaName}`}
                    </span>
                    {error && (
                      <button
                        type="button"
                        onClick={() => effectiveContext && void loadAreaVideos(effectiveContext, true)}
                        className="mt-1 rounded-lg bg-cyan-500/20 px-3 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/30"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {/* Transparent pointer shield while dragging so iframe never swallows pointermove */}
                {isDragging && <div className="absolute inset-0 z-20 bg-transparent" />}
              </div>

              {/* Active Video Caption & Collapsible Queue Toggle */}
              <div className="flex items-start justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                    {activeVideo?.title || `Explore ${context.areaName} TV`}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10.5px] text-slate-600 dark:text-slate-400">
                    {activeVideo?.perspective && (
                      <>
                        <span
                          className={`shrink-0 font-semibold ${getPerspectiveTextAccent(
                            activeVideo.perspective
                          )}`}
                        >
                          {formatPerspectiveLabel(activeVideo.perspective)}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="truncate font-medium">
                      {activeVideo?.channelName || 'Explore TV'}
                    </span>
                    {activeVideo?.publishedText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {activeVideo.publishedText}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {watchUrl && (
                    <a
                      href={watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Watch active video on YouTube"
                      title="Watch on YouTube"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    data-testid="yt-toggle-queue-btn"
                    aria-expanded={queueOpen}
                    onClick={() => setQueueOpen((v) => !v)}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-900/10 dark:border-white/10 px-2 text-[10.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] whitespace-nowrap"
                  >
                    <span>{queueOpen ? 'Hide List' : 'Videos & TV'}</span>
                    {queueOpen ? (
                      <ChevronUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Collapsible Up Next & Regional News Channels Tray */}
              <AnimatePresence initial={false}>
                {queueOpen && (
                  <motion.div
                    key="yt-queue-tray"
                    variants={trayCollapseVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="overflow-hidden"
                  >
                    {renderPlaylistContent(false)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
          </motion.div>
        </aside>
      )}
    </AnimatePresence>
    </PanelErrorBoundary>
  );
}
