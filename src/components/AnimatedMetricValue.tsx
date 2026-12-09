import { useEffect, useRef, useState } from 'react';
import {
  interpolateMetricValue,
  resolveCountUpStartValue,
  shouldAnimateCountUp,
} from '../utils/countUp';

interface AnimatedMetricValueProps {
  value: number;
  scopeKey: string;
  format: (value: number) => string;
  durationMs?: number;
  className?: string;
  testId?: string;
}

/**
 * Smoothly counts up regional summary KPI numbers using requestAnimationFrame
 * when switching geographic scopes or when metric values update.
 * Anchors the animation clock on the first painted frame so heavy 3D globe
 * transitions never swallow the count-up motion, honors prefers-reduced-motion,
 * and cancels in-flight frames cleanly.
 */
export function AnimatedMetricValue({
  value,
  scopeKey,
  format,
  durationMs = 650,
  className,
  testId,
}: AnimatedMetricValueProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const currentDisplayRef = useRef<number>(value);
  const prevScopeRef = useRef<string>(scopeKey);
  const rafIdRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isInitialMount = !mountedRef.current;
    mountedRef.current = true;

    const scopeChanged = prevScopeRef.current !== scopeKey;
    prevScopeRef.current = scopeKey;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (isInitialMount) {
      currentDisplayRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startValue = resolveCountUpStartValue(currentDisplayRef.current, value, scopeChanged);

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
  }, [value, scopeKey, durationMs]);

  return (
    <span
      data-testid={testId}
      data-target-value={String(value)}
      data-scope-key={scopeKey}
      className={className}
    >
      {format(displayValue)}
    </span>
  );
}
