// The weight of those who fight on foot: behind the big shield, and in the turn from one enemy to the next.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combat } from '../src/game/view/combat.ts';
import type { Duel } from '../src/game/view/duels.ts';
import { J, OX, OZ, RH, RK } from '../src/game/view/people.ts';

const duel = (o: Partial<Duel> = {}) => ({ guard: 0, reaction: 0, facing: 0, gap: 1.24, height: 0, weight: 0, focus: 0, ready: 1, turn: 1, back: 0, aside: 0, blow: 0, theirs: 0, foe: 'guard', own: 0, sin: 0, cos: 0, sum: 0, ...o }) as Duel;
const put = (d: Duel, tick: number, p = 0) => { J.fill(0); combat('shield', false, p, d, 1, .3, tick, 0); return J; };

test('behind the big shield nobody stands frozen: his weight goes to and fro, he sinks and comes up again', () => {
  const span = (of: () => number) => { let least = 9, most = -9; for (let t = 0; t < 420; t += 3) { put(duel(), t); const v = of(); least = Math.min(least, v); most = Math.max(most, v); } return most - least; };
  const ahead = span(() => J[OZ]), aside = span(() => J[OX]), knee = span(() => J[RK]);
  assert.ok(ahead > .3 && aside > .25 && knee > .85, `to and fro ${ahead.toFixed(2)} m, aside ${aside.toFixed(2)} m, knee ${knee.toFixed(2)}`);
});
test('a blow on the big shield drives him back over the rear knee', () => {
  const e = { tick: 100, from: 1, to: 0, result: 'block' } as const, d = (reaction: number) => duel({ guard: 1, reaction, incoming: e, comes: e } as Partial<Duel>);
  const rest = put(d(0), 100)[OZ], struck = put(d(1), 100)[OZ]; assert.ok(rest - struck > .24, `driven back ${(rest - struck).toFixed(2)} m`);
});
