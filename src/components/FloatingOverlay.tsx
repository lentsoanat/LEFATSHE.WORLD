import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export interface FloatingBox {
  top: number;
  left: number;
  maxHeight: number;
  width: number;
  ready: boolean;
}

export type FloatingAlign = 'left' | 'right';

function computeFloatingBox(
  anchor: HTMLElement | null,
  preferredWidth: number,
  align: FloatingAlign
): FloatingBox {
  if (!anchor || typeof window === 'undefined') {
    return {
      top: 0,
      left: 8,
      maxHeight: 320,
      width: preferredWidth,
      ready: false,
    };
  }
  const rect = anchor.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return {
      top: 0,
      left: 8,
      maxHeight: 320,
      width: preferredWidth,
      ready: false,
    };
  }
  const margin = 10;
  const width = Math.min(preferredWidth, window.innerWidth - margin * 2);
  const rawLeft = align === 'right' ? rect.right - width : rect.left;
  const left = Math.max(margin, Math.min(rawLeft, window.innerWidth - width - margin));
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const openBelow = spaceBelow >= 180 || spaceBelow >= spaceAbove;
  const maxHeight = Math.max(180, Math.min(540, (openBelow ? spaceBelow : spaceAbove) - 16));
  const top = openBelow
    ? rect.bottom + 8
    : Math.max(margin, rect.top - maxHeight - 8);
  return { top, left, maxHeight, width, ready: true };
}

/** Place a menu under (or above) an anchor, fully inside the viewport, with zero frame-1 flash. */
export function useFloatingBox(
  anchorRef: RefObject<HTMLElement | null>,
  open: boolean,
  preferredWidth: number,
  align: FloatingAlign = 'left'
): FloatingBox {
  const [box, setBox] = useState<FloatingBox>(() =>
    open
      ? computeFloatingBox(anchorRef.current, preferredWidth, align)
      : { top: 0, left: 8, maxHeight: 320, width: preferredWidth, ready: false }
  );

  useLayoutEffect(() => {
    if (!open) {
      setBox((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const place = () => {
      const next = computeFloatingBox(anchorRef.current, preferredWidth, align);
      if (!next.ready) return;
      setBox((prev) =>
        prev.ready &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.maxHeight === next.maxHeight
          ? prev
          : next
      );
    };
    place();
    window.addEventListener('resize', place, { passive: true });
    window.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorRef, open, preferredWidth, align]);

  // If anchor is already mounted when `open` flips true, compute synchronously so frame 1 is exact.
  if (open && !box.ready && anchorRef.current) {
    return computeFloatingBox(anchorRef.current, preferredWidth, align);
  }

  return box;
}

export function isInsideFloatingLayer(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-floating-layer]'));
}

/** Render an overlay on document.body, outside overflow and transform ancestors. */
export function FloatingOverlay({
  children,
}: {
  children: ReactNode;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}

/** Close an overlay on Escape and on a press outside its panel. */
export function useDismissOverlay(
  open: boolean,
  onClose: () => void,
  rootRef: RefObject<HTMLElement | null>,
  anchorName?: string
) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || target.isContentEditable) return;
      }
      onClose();
    };
    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-floating-layer]')) return;
      if (
        anchorName &&
        target instanceof Element &&
        target.closest(`[data-overlay-anchor="${anchorName}"]`)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [anchorName, onClose, open, rootRef]);
}
