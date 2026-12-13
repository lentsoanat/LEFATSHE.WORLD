import { Component, Suspense, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ATLAS_NAVIGATE_EVENT, shouldOpenAtlas } from './utils/atlasRoute';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { warmOfflineAtlasCache } from './utils/offlineAtlasCache';
import { InAppBrowserHost } from './components/InAppBrowserHost';
import './index.css';

interface RootErrorBoundaryProps {
  resetKey: string;
  isLight: boolean;
  children: ReactNode;
}

interface RootErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends Component<RootErrorBoundaryProps, RootErrorBoundaryState> {
  state: RootErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[LEFATSHE root]', error, info.componentStack);
  }

  componentDidUpdate(prevProps: RootErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { isLight } = this.props;
    return (
      <div
        role="alert"
        data-testid="root-error-fallback"
        className={`flex min-h-[100dvh] items-center justify-center p-6 ${
          isLight ? 'bg-[#D4E6F8] text-slate-900' : 'bg-[#02050D] text-slate-100'
        }`}
      >
        <div
          className={`w-full max-w-md rounded-2xl border p-6 shadow-xl ${
            isLight
              ? 'border-slate-900/12 bg-white/95 text-slate-900'
              : 'border-white/15 bg-slate-950/90 text-slate-100'
          }`}
        >
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-600 dark:text-cyan-400">
            LEFATSHE.WORLD
          </p>
          <h1 className="mt-2 font-display text-lg font-bold tracking-tight">
            Something interrupted this view
          </h1>
          <p
            className={`mt-2 text-sm leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            Your saved preferences and pinned countries are intact. Retry the view or reload the
            atlas.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                isLight
                  ? 'border-slate-900/15 bg-slate-100 text-slate-900 hover:bg-slate-200'
                  : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              Reload Page
            </button>
          </div>
        </div>
      </div>
    );
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW() {
      // Never download ~1.1 MB of atlas API payloads while a visitor is just reading the landing page
      // or browsing on a Save-Data / metered connection.
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
        .connection;
      if (conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') {
        return;
      }
      if (!shouldOpenAtlas(window.location.pathname, window.location.search)) {
        return;
      }
      const scheduleWarm = () => {
        void warmOfflineAtlasCache(false);
      };
      // Wait for initial App data requests to settle into SW runtime cache before verifying/warming
      window.setTimeout(() => {
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(scheduleWarm, { timeout: 4000 });
        } else {
          scheduleWarm();
        }
      }, 4500);
    },
    onRegisterError(err) {
      console.warn('[LEFATSHE PWA] Service worker registration error:', err);
    },
  });
}

const AtlasApp = lazyWithRetry(() => import('./App.tsx'));
const LandingPage = lazyWithRetry(() => import('./landing/LandingPage.tsx'));

function readInitialFallbackIsLight(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const paramTheme = params.get('theme');
    if (paramTheme === 'light') return true;
    if (paramTheme === 'dark' || paramTheme === 'satellite' || paramTheme === 'photoreal') {
      return false;
    }
    if (params.get('kid') === '1') return true;
    return localStorage.getItem('terrapulse_visual_theme_v1') === 'light';
  } catch {
    return false;
  }
}

function Root() {
  const [routeKey, setRouteKey] = useState(
    () => `${window.location.pathname}${window.location.search}`
  );
  const openAtlas = shouldOpenAtlas(window.location.pathname, window.location.search);
  const fallbackLight = readInitialFallbackIsLight();

  useEffect(() => {
    const syncRoute = () => {
      setRouteKey(`${window.location.pathname}${window.location.search}`);
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener(ATLAS_NAVIGATE_EVENT, syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener(ATLAS_NAVIGATE_EVENT, syncRoute);
    };
  }, []);

  // Re-key only when switching between Landing and Atlas so internal URL sync does not remount App
  const viewKey = openAtlas ? 'atlas' : routeKey;
  const Page = openAtlas ? AtlasApp : LandingPage;

  return (
    <>
      <RootErrorBoundary resetKey={viewKey} isLight={fallbackLight}>
        <Suspense
          fallback={
            <div
              className={`flex min-h-[100dvh] items-center justify-center transition-colors ${
                fallbackLight ? 'bg-[#D4E6F8] text-slate-900' : 'bg-[#02050D] text-slate-100'
              }`}
            >
              <div
                className="flex flex-col items-center gap-2.5 opacity-0 animate-[fadeIn_240ms_ease-out_260ms_forwards]"
                style={{ animationFillMode: 'forwards' }}
              >
                <div
                  className={`h-4 w-4 animate-spin rounded-full border-2 border-t-transparent ${
                    fallbackLight ? 'border-sky-600' : 'border-cyan-400'
                  }`}
                />
                <p className="font-display text-xs font-semibold tracking-[0.18em] uppercase opacity-80">
                  LEFATSHE.WORLD
                </p>
              </div>
            </div>
          }
        >
          <Page key={viewKey} />
        </Suspense>
      </RootErrorBoundary>
      <InAppBrowserHost />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
