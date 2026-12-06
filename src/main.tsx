import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { shouldOpenAtlas } from './utils/atlasRoute';
import './index.css';

const AtlasApp = lazy(() => import('./App.tsx'));
const LandingPage = lazy(() => import('./landing/LandingPage.tsx'));

function Root() {
  const openAtlas = shouldOpenAtlas(window.location.pathname, window.location.search);
  const Page = openAtlas ? AtlasApp : LandingPage;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#070B14] text-slate-100">
          <p className="font-display text-sm font-semibold tracking-wide">LEFATSHE.WORLD</p>
        </div>
      }
    >
      <Page />
    </Suspense>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
