import type { Transition, Variants } from 'motion/react';

/**
 * Shared iOS-inspired spring physics and smooth motion presets
 * tuned for LEFATSHE.WORLD liquid-glass surfaces and modals.
 */
export const IOS_SPRING: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 32,
  mass: 0.9,
};

export const IOS_SNAPPY_SPRING: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 34,
  mass: 0.78,
};

export const IOS_EASE: Transition = {
  duration: 0.24,
  ease: [0.22, 1, 0.36, 1],
};

export const TACTILE_TAP = {
  scale: 0.96,
};

export const CARD_HOVER = {
  y: -1.5,
  scale: 1.01,
  transition: IOS_SNAPPY_SPRING,
};

export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  initial: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.22, ease: 'easeOut' } },
  animate: { opacity: 1, transition: { duration: 0.22, ease: 'easeOut' } },
  exit: { opacity: 0, transition: { duration: 0.18, ease: 'easeIn' } },
};

export const modalZoomVariants: Variants = {
  hidden: { opacity: 0, scale: 0.92, y: 14 },
  initial: { opacity: 0, scale: 0.92, y: 14 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SPRING,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.94,
    y: 10,
    transition: { duration: 0.18, ease: [0.32, 0, 0.67, 0] },
  },
};

export const popoverZoomVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: -12 },
  initial: { opacity: 0, scale: 0.96, y: -12 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SNAPPY_SPRING,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: -10,
    transition: { duration: 0.17, ease: [0.32, 0, 0.67, 0] },
  },
};

export const menuSlideUpVariants: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 14 },
  initial: { opacity: 0, scale: 0.97, y: 14 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SNAPPY_SPRING,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: IOS_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 12,
    transition: { duration: 0.17, ease: [0.32, 0, 0.67, 0] },
  },
};

export const trayCollapseVariants: Variants = {
  hidden: { opacity: 0, height: 0, y: -6 },
  initial: { opacity: 0, height: 0, y: -6 },
  visible: {
    opacity: 1,
    height: 'auto',
    y: 0,
    transition: {
      height: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
      opacity: { duration: 0.2, ease: 'easeOut' },
      y: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
    },
  },
  animate: {
    opacity: 1,
    height: 'auto',
    y: 0,
    transition: {
      height: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
      opacity: { duration: 0.2, ease: 'easeOut' },
      y: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
    },
  },
  exit: {
    opacity: 0,
    height: 0,
    y: -6,
    transition: {
      height: { duration: 0.2, ease: [0.32, 0, 0.67, 0] },
      opacity: { duration: 0.14, ease: 'easeIn' },
      y: { duration: 0.16, ease: 'easeIn' },
    },
  },
};

export const tabPanelFadeVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  initial: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.13, ease: [0.32, 0, 0.67, 0] },
  },
};

export const drawerSlideVariants: Variants = {
  hidden: { opacity: 0, x: 48, scale: 0.985 },
  initial: { opacity: 0, x: 48, scale: 0.985 },
  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: IOS_SPRING,
  },
  animate: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: IOS_SPRING,
  },
  exit: {
    opacity: 0,
    x: 42,
    scale: 0.985,
    transition: { duration: 0.2, ease: [0.32, 0, 0.67, 0] },
  },
};

export const leftPanelVariants: Variants = {
  hidden: { opacity: 0, x: -24, scale: 0.97 },
  initial: { opacity: 0, x: -24, scale: 0.97 },
  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: IOS_SNAPPY_SPRING,
  },
  animate: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: IOS_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    x: -20,
    scale: 0.97,
    transition: { duration: 0.18, ease: [0.32, 0, 0.67, 0] },
  },
};

export const floatingPanelVariants: Variants = {
  hidden: { opacity: 0, x: 24, scale: 0.97 },
  initial: { opacity: 0, x: 24, scale: 0.97 },
  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: IOS_SNAPPY_SPRING,
  },
  animate: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: IOS_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    x: 20,
    scale: 0.97,
    transition: { duration: 0.18, ease: [0.32, 0, 0.67, 0] },
  },
};

export const dockSlideUpVariants: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.97 },
  initial: { opacity: 0, y: 22, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: IOS_SNAPPY_SPRING,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: IOS_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    y: 18,
    scale: 0.97,
    transition: { duration: 0.18, ease: [0.32, 0, 0.67, 0] },
  },
};
