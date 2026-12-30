// Men in plate: how they stand and strike, and how they get up from the ground.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ANIM } from '../src/sim/tune.ts';
import { POSE, frameAt, pose } from '../src/game/recording.ts';
import { combat } from '../src/game/view/combat.ts';
import { fighterScene } from '../src/game/view/fighterScene.ts';
import { HIP } from '../src/game/view/footPoses.ts';
import { GP, GR, GW, GY, HY, J, LA, LH, LK, OW, RA, RH, RK, TP } from '../src/game/view/people.ts';
import { PlateRise } from '../src/game/view/plateRises.ts';
import { Show } from '../src/game/view/show.ts';

type D = Parameters<typeof combat>[3];
const duel = (o: object = {}) => ({ ready: 1, gap: 1.5, foe: 'axeman', guard: 0, reaction: 0, facing: 0, theirs: 0, height: 0, weight: 0, focus: 0, turn: 0, back: 0, aside: 0, blow: 0, own: 0, sin: 0, cos: 0, sum: 0, ...o }) as never as D;

test('on guard a man in plate leans in from the hips over two whole soles', () => {
  for (const who of ['knight', 'captain']) for (let t = 0; t < 900; t += 15) {
    J.fill(0); combat(who, false, 0, duel(), 1, .5, t, 0); const heel = J[RA] + J[RH] + J[RK], front = J[LA] + J[LH] + J[LK];
    assert.ok(J[TP] > .2 && J[TP] < .75, `${who} leans by ${J[TP].toFixed(2)} at ${t}`); assert.ok(heel < .16 && front < .16, `${who} is up on his toes at ${t}: ${heel.toFixed(2)}, ${front.toFixed(2)}`);
  }
});

test('a knight does not hold his sword one way for long, but a giant always has the point before him', () => {
  const ways = (foe: string) => { let back = 0, high = 0, ahead = 0; for (let t = 0; t < 1500; t += 5) { J.fill(0); combat('knight', false, 0, duel({ foe, gap: 2.2 }), 1, .5, t, 0); const yaw = Math.abs(J[GW] + J[OW]); if (yaw > 1.5) back++; else if (J[GY] > 1.25) high++; else ahead++; } return [back, high, ahead]; };
  const man = ways('axeman'), giant = ways('troll'); assert.ok(man.every(n => n > 15) && man[2] > man[0] + man[1], `behind him, up by the helmet, before him: ${man}`); assert.deepEqual(giant.slice(0, 2), [0, 0]);
});

test('knocked over, on his back or on his face, he gets up over a knee and a hand, and it never jumps', () => {
  for (const only of ['knight-fall', 'knight-fall-face', 'captain-fall']) {
    const r = fighterScene(new Show({}), only).make(7), slot = r.bodies.findIndex(b => b?.kind === 'unit'), rise = new PlateRise(), a = new Float32Array(POSE), was = new Float32Array(J.length); let n = 0, knee = 0, last = -1, sank = 0;
    for (let t = 1; t < 400; t++) {
      if (!pose(r, slot, t, frameAt(r, t), a) || rise.at(r, slot, r.bodies[slot].type!, t, a) === undefined) continue; J.fill(0); J[TP] = .1; rise.apply(J); n++;
      if (last === t - 1) for (const i of [HY, TP, RH, LH, RK, LK]) assert.ok(Math.abs(J[i] - was[i]) < .27, `${only}: ${i} goes by ${(J[i] - was[i]).toFixed(2)} at ${t}`);
      const hips = HIP + J[HY]; if (last === t - 1 && hips < HIP + was[HY] - .02) sank++; if (hips > .4 && hips < .56 && J[RK] > 1.3 && Math.abs(J[RH]) < .45 && J[LK] > 1) knee++; was.set(J); last = t;
    }
    assert.ok(n > 60 && n < 90, `${only}: it takes ${n} ticks`); assert.ok(knee > 5, `${only}: ${knee} ticks on one knee`); assert.equal(sank, 0, only); assert.ok(Math.abs(was[TP] - .1) < .03 && was[HY] > -.03, `${only}: he stands as he is told in the end`);
  }
});

test('a knight pushes himself up on his sword: the point stays on the ground while the hilt rises', () => {
  const r = fighterScene(new Show({}), 'knight-fall').make(7), slot = r.bodies.findIndex(b => b?.kind === 'unit'), rise = new PlateRise(), a = new Float32Array(POSE); let high = 0;
  for (let t = 1; t < 400; t++) { if (!pose(r, slot, t, frameAt(r, t), a) || rise.at(r, slot, 'knight', t, a) === undefined || rise.by < .99) continue; J.fill(0); rise.apply(J); assert.ok(J[GR] > .98); const tip = J[GY] - 1.17 * Math.sin(J[GP]); assert.ok(Math.abs(tip) < .06, `the point is ${tip.toFixed(2)} m up at ${t}`); high = Math.max(high, J[GY]); }
  assert.ok(high > .9, `the hilt only comes up to ${high.toFixed(2)} m`);
});

test('whoever stands gets up from nothing, and neither does one who goes down again', () => {
  const r = fighterScene(new Show({}), 'knight-fall').make(7), slot = r.bodies.findIndex(b => b?.kind === 'unit'), rise = new PlateRise(), a = new Float32Array(POSE), ups: number[] = [];
  for (let t = 1; t < 400; t++) if (pose(r, slot, t, frameAt(r, t), a)) { assert.equal(Math.floor(a[8]), ANIM.move); if (rise.at(r, slot, 'knight', t, a) !== undefined) ups.push(t); }
  const lay = ups[0]; assert.ok(ups.every((t, i) => t === lay + i), 'once, in one go'); const before = pose(r, slot, lay - 1, frameAt(r, lay - 1), a) && 1 - 2 * (a[3] ** 2 + a[5] ** 2); assert.ok(before && before < .06, 'from the ground');
});
