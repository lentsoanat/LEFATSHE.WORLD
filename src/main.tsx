import { Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ATLAS_NAVIGATE_EVENT, shouldOpenAtlas } from './utils/atlasRoute';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { warmOfflineAtlasCache } from './utils/offlineAtlasCache';
import { InAppBrowserHost } from './components/InAppBrowserHost';
import './index.css';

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
      <InAppBrowserHost />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
