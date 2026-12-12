import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface MobileBottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  testId?: string;
  closeLabel?: string;
  headerActions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Accessible, thumb-friendly mobile bottom sheet rendered above all map HUD controls (z-[60]).
 * Prevents panels from ever sitting behind the 2D/3D toggle or other floating controls.
 */
export function MobileBottomSheet({
  open,
  title,
  subtitle,
  icon,
  testId,
  closeLabel,
  headerActions,
  onClose,
  children,
}: MobileBottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex flex-col justify-end md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-testid={testId}
        >
          {/* Dimmed backdrop — tap anywhere outside sheet to close */}
          <motion.button
            type="button"
            aria-label={closeLabel ?? `Close ${title}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onClick={onClose}
            className="atlas-modal-scrim absolute inset-0"
          />

          {/* Elevated Sheet Container */}
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{
              y: { type: 'spring', stiffness: 400, damping: 36, mass: 0.92 },
              opacity: { duration: 0.2, ease: 'easeOut' },
            }}
            className="relative z-10 flex max-h-[min(84dvh,680px)] w-full flex-col overflow-hidden rounded-t-3xl border-t border-slate-900/12 dark:border-white/15 bg-white/97 dark:bg-[#0B1222]/98 text-slate-900 dark:text-slate-100 shadow-[0_-20px_60px_-14px_rgba(2,6,23,0.55)] pb-[env(safe-area-inset-bottom,0px)]"
          >
            {/* Visual Grab Handle */}
            <div className="flex shrink-0 justify-center pt-2.5 pb-1" aria-hidden="true">
              <span className="h-1.5 w-11 rounded-full bg-slate-900/15 dark:bg-white/20" />
            </div>

            {/* Sticky Sheet Header with Large Touch Close Button */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 px-4 pt-1 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {icon && <span className="shrink-0">{icon}</span>}
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-bold text-slate-950 dark:text-white">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {headerActions}
                <button
                  type="button"
                  data-testid={testId ? `${testId}-close` : 'mobile-sheet-close'}
                  onClick={onClose}
                  aria-label={closeLabel ?? `Close ${title}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-900/10 dark:border-white/12 bg-slate-900/[0.05] dark:bg-white/[0.08] text-slate-700 dark:text-slate-100 active:scale-95 transition-transform"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Scrollable Sheet Content */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 atlas-scroll">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
