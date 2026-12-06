import { useEffect, useState } from 'react';
import type { VisualTheme } from '../types/atlas';

function wantsLiveAtlas() {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.matchMedia('(max-width: 767px)').matches) return false;
  return true;
}

const POSTER: Record<VisualTheme, string> = {
  dark: 'dark',
  light: 'light',
  photoreal: 'satellite',
};

/** Real atlas UI behind the hero. A captured frame of that appearance shows until the live view is ready. */
export function LandingAtlasBackdrop({ theme }: { theme: VisualTheme }) {
  const [live, setLive] = useState(false);
  const [liveReady, setLiveReady] = useState(false);
  const poster = POSTER[theme];
  const light = theme === 'light';

  useEffect(() => {
    setLiveReady(false);
  }, [theme]);

  useEffect(() => {
    if (!wantsLiveAtlas()) return;
    let raf = 0;
    let idle = 0;
    let timer = 0;
    raf = window.requestAnimationFrame(() => {
      raf = window.requestAnimationFrame(() => {
        if ('requestIdleCallback' in window) {
          idle = window.requestIdleCallback(() => setLive(true), { timeout: 1600 });
        } else {
          timer = window.setTimeout(() => setLive(true), 700);
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, []);

  const themeParam = theme === 'photoreal' ? 'satellite' : theme;

  return (
    <a
      href={`/atlas?theme=${themeParam}`}
      aria-label="Open the atlas"
      className={`absolute inset-0 block overflow-hidden ${light ? 'bg-[#E7EEF6]' : 'bg-[#070B14]'}`}
    >
      <picture>
        <source media="(min-width: 768px)" srcSet={`/landing/atlas-${poster}-1440.avif`} type="image/avif" />
        <source media="(min-width: 768px)" srcSet={`/landing/atlas-${poster}-1440.webp`} type="image/webp" />
        <source
          srcSet={`/landing/atlas-${poster}-390.avif 390w, /landing/atlas-${poster}-780.avif 780w`}
          type="image/avif"
          sizes="100vw"
        />
        <source
          srcSet={`/landing/atlas-${poster}-390.webp 390w, /landing/atlas-${poster}-780.webp 780w`}
          type="image/webp"
          sizes="100vw"
        />
        <img
          src={`/landing/atlas-${poster}-780.webp`}
          alt=""
          width={1440}
          height={900}
          decoding="async"
          fetchPriority="low"
          className="h-full w-full scale-[1.04] object-cover object-center blur-[1.5px]"
        />
      </picture>
      {live && (
        <iframe
          key={theme}
          title="Live LEFATSHE.WORLD atlas"
          src={`/atlas?projection=3d&region=africa&metric=gdp&spin=1&theme=${themeParam}`}
          tabIndex={-1}
          onLoad={() => setLiveReady(true)}
          className={`pointer-events-none absolute inset-0 h-full w-full scale-[1.03] border-0 blur-[1.5px] transition-opacity duration-700 ${
            liveReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          light
            ? 'bg-gradient-to-r from-white/92 via-white/68 to-white/28 max-md:from-white/92 max-md:via-white/80 max-md:to-white/58'
            : 'bg-gradient-to-r from-[#070B14]/92 via-[#070B14]/62 to-[#070B14]/30 max-md:from-[#070B14]/90 max-md:via-[#070B14]/78 max-md:to-[#070B14]/55'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${
          light ? 'from-white via-transparent to-white/40' : 'from-[#070B14] via-transparent to-[#070B14]/35'
        }`}
      />
      {theme === 'photoreal' && (
        <span className="pointer-events-none absolute bottom-3 right-4 text-[10px] text-slate-300">
          Imagery: NASA Blue Marble
        </span>
      )}
    </a>
  );
}
