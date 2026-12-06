import { useEffect, type MouseEvent } from 'react';
import type { VisualTheme } from '../types/atlas';
import { navigateClientRoute } from '../utils/atlasRoute';

const POSTER: Record<VisualTheme, string> = {
  dark: 'dark',
  light: 'light',
  photoreal: 'satellite',
};

/**
 * Responsive AVIF/WebP hero backdrop matching the selected atlas appearance,
 * while warming the interactive Atlas bundle during idle time for instant launch.
 */
export function LandingAtlasBackdrop({ theme }: { theme: VisualTheme }) {
  const poster = POSTER[theme];
  const light = theme === 'light';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let idleId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const warmAtlasBundle = () => {
      void import('../App.tsx');
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(warmAtlasBundle, { timeout: 1500 });
    } else {
      timerId = setTimeout(warmAtlasBundle, 650);
    }
    return () => {
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, []);

  const themeParam = theme === 'photoreal' ? 'satellite' : theme;
  const targetHref = `/atlas?theme=${themeParam}`;

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateClientRoute(targetHref);
  };

  return (
    <a
      href={targetHref}
      onClick={handleClick}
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
          fetchPriority="high"
          className="h-full w-full scale-[1.03] object-cover object-center transition-opacity duration-300"
        />
      </picture>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          light
            ? 'bg-gradient-to-r from-[#EEF4FB]/94 via-[#EEF4FB]/74 to-[#EEF4FB]/30 max-md:from-[#EEF4FB]/94 max-md:via-[#EEF4FB]/84 max-md:to-[#EEF4FB]/62'
            : 'bg-gradient-to-r from-[#070B14]/92 via-[#070B14]/64 to-[#070B14]/28 max-md:from-[#070B14]/92 max-md:via-[#070B14]/80 max-md:to-[#070B14]/56'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${
          light ? 'from-[#EEF4FB] via-transparent to-[#EEF4FB]/40' : 'from-[#070B14] via-transparent to-[#070B14]/35'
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
