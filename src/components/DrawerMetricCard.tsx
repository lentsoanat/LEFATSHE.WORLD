import type { ReactNode } from 'react';
import { GitBranch } from 'lucide-react';
import { motion } from 'motion/react';
import { DATA_NA_LABEL } from '../utils/atlasMath';
import { formatSourceCredit } from '../utils/officialSources';
import { METRIC_CARD_LAYOUT_TRANSITION } from '../utils/drawerMetricLayout';
import { AnimatedFormattedMetric } from './AnimatedMetricValue';

export interface DrawerMetricCardProps {
  label: string;
  value: string;
  year?: number | null;
  source?: string;
  subtext?: string;
  layoutId?: string;
  onClick?: () => void;
  testId?: string;
  valueClassName?: string;
  extra?: ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Framer Motion layout-animated metric card used across CountryDrawer data tabs.
 * Uses `layout` + optional shared `layoutId` on the card surface and `layout="position"`
 * on inner content rows so cards gracefully rearrange and resize without distorting text.
 */
export function DrawerMetricCard({
  label,
  value,
  year,
  source = 'World Bank / OECD',
  subtext,
  layoutId,
  onClick,
  testId,
  valueClassName,
  extra,
  compact = false,
  className = '',
}: DrawerMetricCardProps) {
  const isNA = value === DATA_NA_LABEL;
  const sourceLabel = subtext || source;
  const attribution = isNA
    ? `Checked: ${sourceLabel}`
    : formatSourceCredit(sourceLabel, year ?? null);

  const innerContent = (
    <>
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className="flex items-center justify-between gap-2"
      >
        <span
          className={`truncate ${
            compact ? 'text-[11px]' : 'text-xs'
          } text-slate-600 dark:text-slate-400`}
          title={label}
        >
          {label}
        </span>
        {onClick && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
            <GitBranch className="h-3 w-3" aria-hidden="true" />
            <span>Flow</span>
          </span>
        )}
      </motion.div>
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className={`mt-1.5 font-mono font-semibold tabular-nums ${
          valueClassName
            ? valueClassName
            : isNA
              ? 'text-xs font-medium text-slate-500 dark:text-slate-400'
              : compact
                ? 'text-sm text-slate-950 dark:text-white'
                : 'text-lg text-slate-950 dark:text-white'
        }`}
      >
        {isNA ? (
          value
        ) : (
          <AnimatedFormattedMetric
            value={value}
            scopeKey={`${layoutId ?? label}:${label}`}
            durationMs={540}
            animateOnMount
          />
        )}
      </motion.div>
      {extra && (
        <motion.div
          layout="position"
          transition={METRIC_CARD_LAYOUT_TRANSITION}
          className="mt-1"
        >
          {extra}
        </motion.div>
      )}
      <motion.div
        layout="position"
        transition={METRIC_CARD_LAYOUT_TRANSITION}
        className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400"
      >
        <span className="truncate" title={attribution}>
          {attribution}
        </span>
      </motion.div>
    </>
  );

  const sharedMotionProps = {
    layout: true as const,
    layoutId,
    transition: METRIC_CARD_LAYOUT_TRANSITION,
    initial: layoutId ? false : { opacity: 0, scale: 0.97 },
    animate: { opacity: 1, scale: 1 },
    style: { borderRadius: compact ? 8 : 12 },
  };

  if (onClick) {
    return (
      <motion.button
        {...sharedMotionProps}
        type="button"
        data-testid={testId}
        data-metric-layout-card="true"
        onClick={onClick}
        title={`Open interactive visual breakdown flow for ${label}`}
        className={`w-full text-left rounded-xl glass-panel-subtle ${
          compact ? 'px-3 py-2.5' : 'p-3.5'
        } transition-colors hover:border-cyan-500/50 hover:bg-cyan-50/40 dark:hover:bg-cyan-500/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 ${className}`}
      >
        {innerContent}
      </motion.button>
    );
  }

  return (
    <motion.div
      {...sharedMotionProps}
      data-testid={testId}
      data-metric-layout-card="true"
      className={`rounded-xl glass-panel-subtle ${
        compact ? 'px-3 py-2.5' : 'p-3.5'
      } transition-colors hover:border-slate-900/20 dark:hover:border-white/15 ${className}`}
    >
      {innerContent}
    </motion.div>
  );
}
