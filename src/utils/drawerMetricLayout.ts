import type { Transition } from 'motion/react';
import type { DrawerTab } from '../types/atlas';

/**
 * Shared Framer Motion layoutId slots used across CountryDrawer data tabs so
 * metric cards physically rearrange and re-size (FLIP) when switching tabs.
 */
export const DRAWER_METRIC_SLOT_IDS = [
  'drawer-metric-slot-0',
  'drawer-metric-slot-1',
  'drawer-metric-slot-2',
  'drawer-metric-slot-3',
] as const;

export type DrawerMetricSlotId = (typeof DRAWER_METRIC_SLOT_IDS)[number];

/**
 * Spring physics tuned for smooth, distortion-free FLIP card rearrangement
 * and aspect-ratio resizing inside CountryDrawer.
 */
export const METRIC_CARD_LAYOUT_TRANSITION: Transition = {
  layout: {
    type: 'spring',
    stiffness: 340,
    damping: 30,
    mass: 0.85,
  },
  opacity: {
    duration: 0.18,
    ease: [0.22, 1, 0.36, 1],
  },
};

export function getDrawerMetricSlotId(index: number): DrawerMetricSlotId | undefined {
  if (!Number.isInteger(index) || index < 0 || index >= DRAWER_METRIC_SLOT_IDS.length) {
    return undefined;
  }
  return DRAWER_METRIC_SLOT_IDS[index];
}

/**
 * Returns deterministic shared layoutIds for each tab's primary metric card deck.
 * Semantic pairings (such as Overview's Unemployment Rate at slot-3 morphing into
 * Labor's first card Total Unemployment) ensure smooth cross-tab spatial continuity.
 */
export function getTabMetricSlotIds(tab: DrawerTab): readonly DrawerMetricSlotId[] {
  switch (tab) {
    case 'labor':
      // Total Unemployment inherits Overview's slot-3 (Unemployment Rate),
      // while Youth Unemployment & Participation take slot-1 and slot-2.
      return [
        DRAWER_METRIC_SLOT_IDS[3],
        DRAWER_METRIC_SLOT_IDS[1],
        DRAWER_METRIC_SLOT_IDS[2],
      ];
    case 'demographics':
      // Population Growth inherits Population (slot-1) as first card, then slots 0, 2, 3.
      return [
        DRAWER_METRIC_SLOT_IDS[1],
        DRAWER_METRIC_SLOT_IDS[0],
        DRAWER_METRIC_SLOT_IDS[2],
        DRAWER_METRIC_SLOT_IDS[3],
      ];
    case 'macro':
      // Macro tiles start in a compact 3-column grid, morphing from the 4 headline slots.
      return [
        DRAWER_METRIC_SLOT_IDS[0],
        DRAWER_METRIC_SLOT_IDS[2],
        DRAWER_METRIC_SLOT_IDS[1],
        DRAWER_METRIC_SLOT_IDS[3],
      ];
    case 'overview':
    case 'simulator':
    case 'ai-trends':
    case 'sectors':
    case 'human-interest':
    case 'dossier':
    default:
      return DRAWER_METRIC_SLOT_IDS;
  }
}

export type CountryPresentationMode = 'drawer' | 'flow';

/**
 * Clicking a country or region must always slide in the CountryDrawer side panel
 * rather than opening the MetricFlowPopup automatically. The flow visualization
 * opens only when explicitly requested from the side panel menu.
 */
export function resolveCountrySelectionPresentation(options?: {
  explicitFlowRequest?: boolean;
}): CountryPresentationMode {
  return options?.explicitFlowRequest === true ? 'flow' : 'drawer';
}
