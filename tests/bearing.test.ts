// The weight of those who fight on foot: behind the big shield, and in the turn from one enemy to the next.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combat } from '../src/game/view/combat.ts';
import { Matrix4 } from 'three';
import { hold, newFoot, newLeg } from '../src/game/view/gait.ts';
import type { Duel } from '../src/game/view/duels.ts';
import { J, newWalk, OX, OZ, RK, turnRound } from '../src/game/view/people.ts';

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
test('a boot that goes round to face somebody else is lifted higher than one that only shifts', () => {
  const lift = (turn: number) => {
    const f = newFoot(), other = newFoot(), base = new Matrix4().makeTranslation(0, .5, 0); let top = 0;
    for (let t = 0; t < 40; t++) {
      const leg = newLeg(), at = new Matrix4().makeRotationY(t ? turn : 0).setPosition(t ? .2 : 0, .5, 0); for (const m of [leg.thigh, leg.shin, leg.heel, leg.toe]) m.copy(t ? at : base);
      leg.thigh.elements[13] = .95; hold(leg, f, other, 1, 0, 1, 1, 0, 1, 0, 0, !t); top = Math.max(top, leg.heel.elements[13] - .5);
    }
    return top;
  };
  const plain = lift(0), round = lift(1); assert.ok(round > plain + .035, `lifted ${plain.toFixed(3)} m to shift and ${round.toFixed(3)} m to turn`);
});
test('told to face one way and then the other in a moment, his head does not whip to and fro', () => {
  const w = newWalk(); let was = 0, far = 0, whip = 0; w.behind = -3; for (let t = 0; t < 14; t++) { turnRound(w, 1, 9); whip = Math.max(whip, Math.abs(w.leads - was)); was = w.leads; far = Math.max(far, w.leads); }
  for (let t = 0; t < 40; t++) { if (t % 8 === 0) w.behind = t % 16 ? -2 : 2; turnRound(w, 1, 9); whip = Math.max(whip, Math.abs(w.leads - was)); was = w.leads; }
  assert.ok(far > .8 && whip < .11, `the head gets ${far.toFixed(2)} ahead, by ${whip.toFixed(2)} in a tick at most`);
});
