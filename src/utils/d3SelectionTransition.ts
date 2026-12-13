import { transition as d3Transition } from 'd3-transition';

/**
 * `d3` is published with `"sideEffects": false`. A namespace import only keeps
 * bindings the file mentions, and `selection.transition()` is a prototype
 * patch inside `d3-transition`, not a binding. Production tree-shaking
 * therefore drops the patch, and the Industries chart throws
 * "transition is not a function" the first time its chunk loads.
 *
 * Importing `transition` from `d3-transition` evaluates that module, which
 * assigns `selection.prototype.transition` on the shared `d3-selection`.
 * The reference below stays live so the binding cannot be shaken out.
 */
void d3Transition;

type AttrHost = {
  attr: (name: string, value: unknown) => unknown;
};

type StaticTransition = {
  duration: (ms: number) => StaticTransition;
  ease: (easing: (t: number) => number) => StaticTransition;
  attr: (name: string, value: unknown) => StaticTransition;
};

/**
 * If this selection's prototype was never patched (duplicate `d3-selection`
 * copy, or the transition module failed to evaluate), install a no-op
 * transition so `.transition().duration().ease().attr()` still paints the
 * final geometry instead of throwing into the drawer error card.
 */
export function ensureSelectionTransition(node: object): void {
  const proto = Object.getPrototypeOf(node) as (AttrHost & { transition?: unknown; selectAll?: unknown }) | null;
  if (!proto || typeof proto.transition === 'function') return;
  if (typeof proto.attr !== 'function' || typeof proto.selectAll !== 'function') return;

  const fallback = function staticTransition(this: AttrHost): StaticTransition {
    const host = this;
    const api: StaticTransition = {
      duration() {
        return api;
      },
      ease() {
        return api;
      },
      attr(name, value) {
        host.attr(name, value);
        return api;
      },
    };
    return api;
  };

  Object.defineProperty(proto, 'transition', {
    value: fallback,
    configurable: true,
    writable: true,
  });
}
