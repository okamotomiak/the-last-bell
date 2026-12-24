import assert from 'node:assert/strict';
import test from 'node:test';
import { drawn, flown } from './wings.lab.ts';

type Drawn = Awaited<ReturnType<typeof drawn>>;
/** Where a joint is against the hips. */
const from = (d: Drawn, j: string) => d.joint(j).sub(d.joint('hips'));
test('a wyvern folds and opens its wings over many ticks, lands with them spread, and keeps them up from bite to bite', async () => {
  const r = flown('wyvern', 420, t => ({ y: Math.max(0, 2.8 - t * 2.4 / 60), code: t < 70 ? 14.3 : t < 200 ? 0 : 1 + (t - 200) % 80 / 80 * .999 })), d = await drawn(r, 'wyvern-1'); let was: ReturnType<Drawn['joint']> | undefined, fast = 0, when = 0;
  for (let t = 54; t < 420; t++) { d.draw(t); const tip = from(d, 'f1dL'); if (was && tip.distanceTo(was) > fast) { fast = tip.distanceTo(was); when = t; } was = tip; } assert.ok(fast < .26, `the tip of a wing goes ${fast} m in tick ${when}`);
  d.draw(66); assert.ok(from(d, 'f1dL').y > .6 && from(d, 'f1dR').y > .6, 'spread to brake');
  for (let t = 262; t < 300; t += 2) { d.draw(t); assert.ok(from(d, 'f1dL').y > .25, `folded between two bites at ${t}: ${from(d, 'f1dL').y}`); }
});
