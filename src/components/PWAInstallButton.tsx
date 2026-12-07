import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
  className?: string;
}

export function PWAInstallButton({
  variant = 'compact',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) return null;

  const handleClick = () => {
    if (isIOS) {
      setShowIOSModal(true);
      return;
    }
    void promptInstall();
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={handleClick}
          data-testid="pwa-install-card-btn"
          className={`glass-interactive flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/10 dark:bg-cyan-500/14 px-3 py-2 text-left text-xs font-semibold text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/18 dark:hover:bg-cyan-500/22 ${className}`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Download className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <span className="truncate">Install LEFATSHE App</span>
          </span>
          <span className="shrink-0 font-mono text-[10px] text-cyan-700 dark:text-cyan-300">
            Offline PWA
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          data-testid="pwa-install-btn"
          title="Install LEFATSHE.WORLD as a standalone offline-ready app"
          className={`glass-interactive flex h-8 items-center gap-1.5 rounded-xl border border-cyan-600/35 dark:border-cyan-400/35 bg-cyan-600/12 dark:bg-cyan-500/16 px-2.5 text-xs font-medium text-cyan-950 dark:text-cyan-100 hover:bg-cyan-600/20 dark:hover:bg-cyan-500/25 whitespace-nowrap shrink-0 ${className}`}
        >
          <Download className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          <span>Install</span>
        </button>
      )}

      {showIOSModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install LEFATSHE on iOS"
          className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowIOSModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl liquid-glass modal-luminous-shell p-5 text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Install LEFATSHE.WORLD
              </h3>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowIOSModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Add the World Atlas to your Home Screen for full-screen navigation and offline map access:
            </p>
            <ol className="mt-3 space-y-2 text-xs text-slate-800 dark:text-slate-200">
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">1.</span>
                <span>
                  Tap the <Share className="mx-0.5 inline h-3.5 w-3.5" aria-hidden="true" /> Share button in Safari.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">2.</span>
                <span>Select &ldquo;Add to Home Screen&rdquo; and tap Add.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="mt-4 w-full rounded-xl bg-cyan-600 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
