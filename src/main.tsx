import { Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ATLAS_NAVIGATE_EVENT, shouldOpenAtlas } from './utils/atlasRoute';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { warmOfflineAtlasCache } from './utils/offlineAtlasCache';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW() {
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

function Root() {
  const [routeKey, setRouteKey] = useState(
    () => `${window.location.pathname}${window.location.search}`
  );
  const openAtlas = shouldOpenAtlas(window.location.pathname, window.location.search);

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
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-[#070B14] text-slate-100">
          <div className="flex flex-col items-center gap-2.5">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
            <p className="font-display text-sm font-semibold tracking-wide">LEFATSHE.WORLD</p>
          </div>
        </div>
      }
    >
      <Page key={viewKey} />
    </Suspense>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
