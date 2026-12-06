import { useEffect } from 'react';
import type { VisualTheme } from '../types/atlas';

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

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${light ? 'bg-[#E7EEF6]' : 'bg-[#070B14]'}`}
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
          className="h-full w-full scale-[1.03] object-cover object-center transition-all duration-500"
        />
      </picture>
      <span
        className={`absolute inset-0 ${
          light
            ? 'bg-gradient-to-r from-[#EEF4FB]/96 via-[#EEF4FB]/82 to-[#EEF4FB]/38 max-lg:from-[#EEF4FB]/95 max-lg:via-[#EEF4FB]/88 max-lg:to-[#EEF4FB]/72'
            : 'bg-gradient-to-r from-[#070B14]/95 via-[#070B14]/76 to-[#070B14]/34 max-lg:from-[#070B14]/94 max-lg:via-[#070B14]/84 max-lg:to-[#070B14]/65'
        }`}
      />
      <span
        className={`absolute inset-0 bg-gradient-to-t ${
          light
            ? 'from-[#EEF4FB] via-transparent to-[#EEF4FB]/50'
            : 'from-[#070B14] via-transparent to-[#070B14]/45'
        }`}
      />
      <span
        className={`absolute -left-24 top-1/4 h-96 w-96 rounded-full blur-3xl ${
          light ? 'bg-cyan-400/20' : 'bg-cyan-500/14'
        }`}
      />
      {theme === 'photoreal' && (
        <span className="absolute bottom-3 right-4 text-[10px] text-slate-300/85">
          Imagery: NASA Blue Marble
        </span>
      )}
    </div>
  );
}
