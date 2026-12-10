import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { OfflineAtlasCacheStatus } from '../utils/offlineAtlasCache';

interface OfflineIndicatorProps {
  isOnline: boolean;
  cacheStatus: OfflineAtlasCacheStatus;
}

export function OfflineIndicator({ isOnline, cacheStatus }: OfflineIndicatorProps) {
  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          key="offline-indicator"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
          role="status"
          aria-live="polite"
          data-testid="offline-indicator"
          className="pointer-events-auto fixed left-1/2 top-[var(--atlas-hud-top)] z-30 flex max-w-[min(92vw,30rem)] -translate-x-1/2 items-center gap-2.5 rounded-xl border border-amber-500/45 bg-amber-50/95 px-3.5 py-2 text-xs font-medium text-amber-950 shadow-lg backdrop-blur-md dark:bg-slate-950/92 dark:text-amber-100"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span className="truncate">
            {cacheStatus.isReady
              ? 'Offline Mode · Cached World Atlas & country metadata active'
              : 'Offline Mode · Serving locally cached map data'}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
