// A part whose model is fetched on demand is asked for by the first picture that needs it, also where something plainer stands in for it until then.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES } from '../src/game/mechanismPlans.ts';
import type { Batch } from '../src/game/view/batch.ts';
import { makeTies, Painter, pieceThing } from '../src/game/view/painter.ts';

/** The parts that one picture of a plan asks for. */
function asked(id: string, change: (g: object) => void = () => {}) {
  const plan = structuredClone(EXAMPLES[id].plan), bp = { ...plan, units: [] } as unknown as Parameters<typeof makeTies>[0], out = new Set<string>(), painter = new Painter(), b = (painter as unknown as { b: Record<string, Batch> }).b;
  for (const p of bp.pieces) if (p.gear) change(p.gear);
  for (const k of Object.keys(b)) b[k].ask = () => { out.add(k); };
  const still = bp.pieces.map(p => pieceThing(p)); painter.setStill(still);
  painter.paint({ time: 0, dt: 1, tick: 0, rec: null, still, ghosts: [], blueprint: bp, ties: makeTies(bp, []), sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
  painter.dispose(); return out;
}

test('a cart on rails asks for its own model, though plain boards are drawn until it is there', () => assert.ok(asked('cart').has('cartBase')));
test('so does a cart without rails', () => assert.ok(asked('cart', g => { delete (g as { drop?: number }).drop; }).has('cartFrame')));
test('and the bow, the cask, the smoke pot and the brazier', () => {
  for (const [id, part] of [['bow', 'bowHead'], ['pitch', 'cask'], ['water', 'cask'], ['smokePot', 'smokePot'], ['brazier', 'brazier']]) assert.ok(asked(id).has(part), `${part} for ${id}`);
});
