import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selection } from 'd3-selection';
import { ensureSelectionTransition } from './d3SelectionTransition';

describe('d3 selection transition', () => {
  it('patches selection.prototype.transition via the d3-transition import', () => {
    assert.equal(typeof selection.prototype.transition, 'function');
    const node = Object.create(selection.prototype) as { transition: unknown };
    ensureSelectionTransition(node);
    assert.equal(node.transition, selection.prototype.transition);
  });

  it('draws final attributes immediately when animation is unavailable', () => {
    const calls: Array<[string, unknown]> = [];
    const proto = {
      selectAll() {
        return proto;
      },
      attr(name: string, value: unknown) {
        calls.push([name, value]);
        return proto;
      },
    };
    const node = Object.create(proto) as {
      transition: () => {
        duration: (ms: number) => { ease: (easing: (t: number) => number) => { attr: (name: string, value: unknown) => unknown } };
      };
    };
    ensureSelectionTransition(node);
    node.transition().duration(380).ease((t) => t).attr('width', 42);
    assert.deepEqual(calls, [['width', 42]]);
  });
});
