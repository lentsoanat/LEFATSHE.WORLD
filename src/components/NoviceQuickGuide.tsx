import { useEffect } from 'react';
import { Compass, Globe2, HelpCircle, Layers, MapPin, Radio, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CountryMetadata } from '../types/atlas';

interface NoviceQuickGuideProps {
  visible: boolean;
  featuredCountries: CountryMetadata[];
  onPickCountry: (country: CountryMetadata, openStreetMap?: boolean) => void;
  onOpenHelp: () => void;
  onDismiss: () => void;
}

/**
 * Unobtrusive, plain-language starter strip for first-time visitors.
 * Floats cleanly below the TopBar without blocking the 3D globe and auto-dismisses
 * as soon as the user picks a country or closes it.
 */
export function NoviceQuickGuide({
  visible,
  featuredCountries,
  onPickCountry,
  onOpenHelp,
  onDismiss,
}: NoviceQuickGuideProps) {
  const starterCountry = featuredCountries[0] ?? null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="novice-quick-guide"
          initial={{ opacity: 0, y: -10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.98 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          data-testid="novice-quick-guide"
          role="region"
          aria-label="Quick start guide"
          className="pointer-events-none fixed left-1/2 top-[var(--atlas-hud-top)] z-20 hidden max-w-[min(42rem,calc(100vw-22rem))] -translate-x-1/2 md:flex justify-center px-4"
        >
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2.5 rounded-2xl liquid-glass border border-cyan-500/25 px-3.5 py-2 shadow-lg">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            </span>

            <span className="text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
              <strong className="font-semibold text-slate-950 dark:text-white">New here?</strong>{' '}
              Drag to spin, or click any country to explore.
            </span>

            {starterCountry && (
              <div className="flex items-center gap-1.5 border-l border-slate-900/10 dark:border-white/12 pl-2.5">
                <button
                  type="button"
                  onClick={() => onPickCountry(starterCountry, false)}
                  className="glass-interactive rounded-lg border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/16 px-2.5 py-1 text-[11px] font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/22 whitespace-nowrap transition-colors"
                >
                  Try {starterCountry.name}
                </button>
                <button
                  type="button"
                  onClick={() => onPickCountry(starterCountry, true)}
                  className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-slate-900/10 dark:border-white/12 bg-white/75 dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:border-cyan-500/45 whitespace-nowrap transition-colors"
                >
                  <MapPin className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                  <span>Street Map</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenHelp}
              className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 underline underline-offset-2 whitespace-nowrap"
            >
              How it works
            </button>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss quick start tip"
              className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface QuickHelpDialogProps {
  open: boolean;
  featuredCountries: CountryMetadata[];
  onPickCountry: (country: CountryMetadata, openStreetMap?: boolean) => void;
  onClose: () => void;
}

const HELP_STEPS = [
  {
    Icon: Globe2,
    title: '1. Spin & Click Any Country',
    desc: 'Drag to rotate the 3D Earth, scroll to zoom, and click any country to open its live profile with weather, economy, and people.',
  },
  {
    Icon: MapPin,
    title: '2. Zoom into Interactive Street Maps',
    desc: 'Inside any country profile, tap "Map & Places" to explore real streets, landmarks, airports, and parks powered by OpenStreetMap and Wikipedia.',
  },
  {
    Icon: Search,
    title: '3. Search Anything in Plain English',
    desc: 'Type a country, capital, or topic like "Kenya landmarks" or "Japan radio" in the top search bar to jump straight there.',
  },
  {
    Icon: Layers,
    title: '4. Switch Views & Map Colors',
    desc: 'Use the top-left Map Layers button to change what colors represent (Economy, Population, Internet) or switch 3D Globe to 2D Flat map.',
  },
  {
    Icon: Radio,
    title: '5. Listen & Compare',
    desc: 'Tune into live local radio stations from any nation, or pin up to 3 countries to compare them side by side.',
  },
];

export function QuickHelpDialog({
  open,
  featuredCountries,
  onPickCountry,
  onClose,
}: QuickHelpDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="quick-help-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="How to use LEFATSHE.WORLD"
            data-testid="quick-help-dialog"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl liquid-glass modal-luminous-shell border border-slate-900/12 dark:border-white/15"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">
                  <HelpCircle className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    How to Use the Atlas
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Five simple ways to explore the world — no data background needed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close guide"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto px-5 py-4 space-y-3 atlas-scroll">
              {HELP_STEPS.map(({ Icon, title, desc }) => (
                <div
                  key={title}
                  className="flex items-start gap-3 rounded-xl border border-slate-900/8 dark:border-white/8 bg-white/65 dark:bg-white/[0.03] p-3"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-950 dark:text-white">
                      {title}
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}

              {featuredCountries.length > 0 && (
                <div className="pt-1">
                  <div className="mb-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Jump straight into a country:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {featuredCountries.slice(0, 4).map((c) => (
                      <button
                        key={c.cca3}
                        type="button"
                        onClick={() => {
                          onClose();
                          onPickCountry(c, true);
                        }}
                        className="glass-interactive inline-flex items-center gap-1.5 rounded-xl border border-cyan-600/30 dark:border-cyan-400/30 bg-cyan-600/10 dark:bg-cyan-500/14 px-3 py-1.5 text-xs font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20 transition-colors"
                      >
                        <MapPin className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                        <span>Explore {c.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-900/10 dark:border-white/10 px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-cyan-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
              >
                Got it, let&apos;s explore
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
