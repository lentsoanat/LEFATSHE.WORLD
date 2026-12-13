import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatParsedMetricValue,
  interpolateMetricValue,
  parseFormattedMetricValue,
  resolveCountUpStartValue,
  shouldAnimateCountUp,
} from '../utils/countUp';

export interface UseCountUpOptions {
  durationMs?: number;
  animateOnMount?: boolean;
}

function checkPrefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Smoothly animates a numeric metric using requestAnimationFrame with ease-out cubic easing.
 * Anchors the clock on the first painted frame so heavy map/globe transitions never swallow
 * the count-up motion, honors prefers-reduced-motion, and cancels in-flight frames cleanly.
 */
export function useCountUpValue(
  value: number,
  scopeKey: string,
  { durationMs = 650, animateOnMount = false }: UseCountUpOptions = {}
): number {
  const [displayValue, setDisplayValue] = useState<number>(() =>
    animateOnMount && !checkPrefersReducedMotion() ? 0 : value
  );
  const currentDisplayRef = useRef<number>(displayValue);
  const prevScopeRef = useRef<string>(scopeKey);
  const rafIdRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(false);

  useEffect(() => {
    const prefersReducedMotion = checkPrefersReducedMotion();

    const isInitialMount = !mountedRef.current;
    mountedRef.current = true;

    const scopeChanged = prevScopeRef.current !== scopeKey;
    prevScopeRef.current = scopeKey;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (isInitialMount && !animateOnMount) {
      currentDisplayRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startValue = isInitialMount
      ? 0
      : resolveCountUpStartValue(currentDisplayRef.current, value, scopeChanged);

    if (!shouldAnimateCountUp(startValue, value, prefersReducedMotion) || durationMs <= 0) {
      currentDisplayRef.current = value;
      setDisplayValue(value);
      return;
    }

    currentDisplayRef.current = startValue;
    setDisplayValue(startValue);

    let startTime: number | null = null;

    const step = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const nextValue = interpolateMetricValue(startValue, value, progress);

      currentDisplayRef.current = nextValue;
      setDisplayValue(nextValue);

      if (progress < 1) {
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(step);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [value, scopeKey, durationMs, animateOnMount]);

  return displayValue;
}

interface AnimatedMetricValueProps {
  value: number;
  scopeKey: string;
  format: (value: number) => string;
  durationMs?: number;
  animateOnMount?: boolean;
  className?: string;
  testId?: string;
}

/**
 * Smoothly counts up KPI and statistical numbers when switching metrics,
 * geographic scopes, or when metric values update.
 */
export function AnimatedMetricValue({
  value,
  scopeKey,
  format,
  durationMs = 650,
  animateOnMount = false,
  className,
  testId,
}: AnimatedMetricValueProps) {
  const displayValue = useCountUpValue(value, scopeKey, {
    durationMs,
    animateOnMount,
  });

  const mergedClassName = className
    ? className.includes('tabular-nums')
      ? className
      : `${className} tabular-nums`
    : 'tabular-nums';

  return (
    <span
      data-testid={testId}
      data-target-value={String(value)}
      data-scope-key={scopeKey}
      className={mergedClassName}
    >
      {format(displayValue)}
    </span>
  );
}

interface AnimatedFormattedMetricProps {
  value: string;
  scopeKey: string;
  durationMs?: number;
  animateOnMount?: boolean;
  className?: string;
  testId?: string;
  as?: 'span' | 'tspan';
}

/**
 * Smoothly counts up pre-formatted statistical strings (e.g. "$27.36T", "+4.3%",
 * "78.6 yrs", "$81,695", "62.4 / 100") while rendering non-numeric strings as-is.
 * Supports `as="tspan"` for SVG metric readouts.
 */
export function AnimatedFormattedMetric({
  value,
  scopeKey,
  durationMs = 560,
  animateOnMount = true,
  className,
  testId,
  as = 'span',
}: AnimatedFormattedMetricProps) {
  const parsed = useMemo(() => parseFormattedMetricValue(value), [value]);
  const numericTarget = parsed ? parsed.value : 0;
  const resolvedScopeKey = parsed
    ? `${scopeKey}:${parsed.prefix}:${parsed.suffix}`
    : `${scopeKey}:static`;

  const displayNumber = useCountUpValue(numericTarget, resolvedScopeKey, {
    durationMs: parsed ? durationMs : 0,
    animateOnMount: parsed ? animateOnMount : false,
  });

  const renderedText = parsed
    ? formatParsedMetricValue(parsed, displayNumber)
    : value;

  if (as === 'tspan') {
    return (
      <tspan
        data-testid={testId}
        data-target-value={value}
        className={className}
      >
        {renderedText}
      </tspan>
    );
  }

  const mergedClassName = className
    ? className.includes('tabular-nums')
      ? className
      : `${className} tabular-nums`
    : 'tabular-nums';

  return (
    <span
      data-testid={testId}
      data-target-value={value}
      data-scope-key={resolvedScopeKey}
      className={mergedClassName}
    >
      {renderedText}
    </span>
  );
}

