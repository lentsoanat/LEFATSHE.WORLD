import { useEffect, useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export interface FloatingBox {
  top: number;
  left: number;
  maxHeight: number;
  width: number;
}

/** Place a menu under (or above) an anchor, fully inside the viewport. */
export function useFloatingBox(
  anchorRef: RefObject<HTMLElement | null>,
  open: boolean,
  preferredWidth: number
): FloatingBox {
  const [box, setBox] = useState<FloatingBox>({
    top: 0,
    left: 8,
    maxHeight: 320,
    width: preferredWidth,
  });

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 10;
      const width = Math.min(preferredWidth, window.innerWidth - margin * 2);
      const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openBelow = spaceBelow >= 180 || spaceBelow >= spaceAbove;
      const maxHeight = Math.max(160, Math.min(520, (openBelow ? spaceBelow : spaceAbove) - 20));
      const top = openBelow
        ? rect.bottom + 8
        : Math.max(margin, rect.top - maxHeight - 8);
      setBox({ top, left, maxHeight, width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchorRef, open, preferredWidth]);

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
