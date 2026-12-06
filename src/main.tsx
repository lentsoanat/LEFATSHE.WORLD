import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ATLAS_NAVIGATE_EVENT, shouldOpenAtlas } from './utils/atlasRoute';
import './index.css';

const AtlasApp = lazy(() => import('./App.tsx'));
const LandingPage = lazy(() => import('./landing/LandingPage.tsx'));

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
