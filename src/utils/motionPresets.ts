import type { Transition, Variants } from 'motion/react';

/**
 * Shared iOS-inspired spring physics & motion curves for LEFATSHE.WORLD.
 * Strictly animates GPU-composited properties (transform, opacity, filter)
 * so map rendering and modals stay locked at 60–120fps.
 */

export const IOS_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
export const IOS_DECEL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const IOS_SPRING: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const IOS_MODAL_SPRING: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 28,
  mass: 0.88,
};

export const IOS_SNAPPY_SPRING: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 32,
  mass: 0.7,
};

export const IOS_GENTLE_SPRING: Transition = {
  type: 'spring',
  stiffness: 290,
  damping: 29,
  mass: 0.94,
};

/** Full-screen dimmed backdrop fade */
export const modalBackdropVariants: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.22, ease: IOS_DECEL_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.2, ease: IOS_EASE },
  },
};

/** Centered modal / artifact zooming smoothly into and out of the screen (iOS style) */
export const modalZoomVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.88,
    y: 20,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_MODAL_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.91,
    y: 14,
    transition: { duration: 0.2, ease: IOS_EASE },
  },
};

/** Slide-over side drawer with subtle iOS sheet depth */
export const drawerSlideVariants: Variants = {
  initial: {
    x: '104%',
    opacity: 0.78,
    scale: 0.985,
  },
  animate: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 350,
      damping: 34,
      mass: 0.9,
    },
  },
  exit: {
    x: '104%',
    opacity: 0.65,
    scale: 0.985,
    transition: { duration: 0.24, ease: IOS_EASE },
  },
};

/** Dropdown / menu popover blooming softly from its trigger */
export const popoverZoomVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.92,
    y: -8,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.93,
    y: -6,
    transition: { duration: 0.16, ease: IOS_EASE },
  },
};

/** Floating utility panels anchored to the right/bottom edges */
export const floatingPanelVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.9,
    y: 18,
    x: 10,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    x: 0,
    transition: IOS_MODAL_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.92,
    y: 14,
    x: 8,
    transition: { duration: 0.19, ease: IOS_EASE },
  },
};

/** Left-anchored floating panel (Layers / Bookmarks) */
export const leftPanelVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.93,
    x: -16,
  },
  animate: {
    opacity: 1,
    scale: 1,
    x: 0,
    transition: IOS_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.94,
    x: -14,
    transition: { duration: 0.18, ease: IOS_EASE },
  },
};

/** Bottom floating docks & telemetry bars */
export const dockSlideUpVariants: Variants = {
  initial: {
    opacity: 0,
    y: 26,
    scale: 0.97,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: IOS_SPRING,
  },
  exit: {
    opacity: 0,
    y: 22,
    scale: 0.97,
    transition: { duration: 0.2, ease: IOS_EASE },
  },
};

/** Hover tooltips & badges popping swiftly into place */
export const tooltipPopVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.9,
    y: 6,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 520,
      damping: 32,
      mass: 0.55,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.93,
    y: 4,
    transition: { duration: 0.12, ease: 'easeOut' },
  },
};

/** Subtle staggered content reveal inside modals & drawers */
export const staggerContainerVariants: Variants = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.03,
    },
  },
};

export const staggerItemVariants: Variants = {
  initial: { opacity: 0, y: 10, scale: 0.985 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 400,
      damping: 30,
      mass: 0.75,
    },
  },
};

/** Shared tactile micro-interaction props */
export const TACTILE_TAP = { scale: 0.95 };
export const TACTILE_HOVER = { scale: 1.025 };
export const CARD_HOVER = { y: -1.5, scale: 1.008 };
