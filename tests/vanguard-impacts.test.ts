// The impact effects must work from the recording alone, including after seeking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Vector3 } from 'three';
import { battle } from './wings.lab.ts';
import { D, yard } from './people.lab.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts';
import { BITE_AFTER, hooks, reach } from '../src/game/view/cables.ts';
import { Particles, cBLOOD } from '../src/game/view/particles.ts';
import { HIT, REEL, REELS } from '../src/sim/vanguard.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const id = 'vanguard-1';
function duel(type: 'siegeGiant' | 'troll' | 'golem', ticks: number) {
  const bp = D('timber', []);
  bp.units = [{ id, kind: 'vanguard', x: 0, y: 0, z: 0, yaw: 0 }];
  const s = yard([], { march: true, yard: { x0: -12, x1: 12, z0: -10, z1: 36 }, duration: 90 });
  return battle(bp, s, ticks, {}, sim => {
    if (sim.tick === 93) sim.units.recruit(type, 0, 11.4);
  });
}

/** Run the normal particle pass without a canvas. Only keep the flying blood. */
function drops(r: Recording, tick: number, gore = true, reduced = false) {
  const out: Vector3[] = [];
  const fx = Object.assign(Object.create(Particles.prototype), {
    gore, reduced, density: 1, fragments: 0, trails: new WeakMap(), buf: new Float32Array(POSE),
    v: new Vector3(), d: new Vector3(), tone: new Color(), way: {}, arrows: {},
    put(_kind: number, x: number, y: number, z: number, _size: number, color: Color, alpha: number) {
      if (cBLOOD.includes(color) && alpha > 0 && y > .1) out.push(new Vector3(x, y, z));
    },
  }) as Particles;
  fx.play(r, tick);
  return out;
}

for (const type of ['siegeGiant', 'troll'] as const) test(`both barbs draw blood on contact with a moving ${type}, never on firing`, () => {
  const r = duel(type, 210), shot = indexOf(r).barbs[0];
  assert.ok(shot?.other);
  const t = shot.tick + BITE_AFTER, p = Math.round(HIT * REELS.aim) + BITE_AFTER;
  assert.equal(reach(REEL.aim, p / REELS.aim), 1);
  assert.ok(reach(REEL.aim, (p - 1) / REELS.aim) < 1);
  assert.equal(drops(r, t - .01).length, 0);
  const left = new Vector3(), right = new Vector3(), hit = drops(r, t);
  assert.ok(hooks(r, id, t, left, right));
  for (const h of [left, right]) assert.ok(hit.some(v => v.distanceTo(h) < .12), `missing spurt at ${h.toArray()}`);
  assert.ok(hit.every(v => Math.min(v.distanceTo(left), v.distanceTo(right)) < .18));
  assert.equal(drops(r, t + 3, false).length, 0);
  const few = drops(r, t + 3, true, true);
  assert.ok(few.length > 0 && few.length < hit.length && few.length <= 12);
  assert.equal(drops(r, t + 70).length, 0);
  assert.deepEqual(drops(r, t), hit);
  assert.ok(!r.wounds?.some(w => w.tick <= t), 'the shot itself must not deal another hit');

  for (const stop of ['unhook', 'down'] as const) {
    const e: SimEvent = { ...shot, type: stop, tick: shot.tick + 5, id: stop === 'unhook' ? id : shot.other };
    const cut: Recording = { ...r, events: [...r.events, e].sort((a, b) => a.tick - b.tick) };
    assert.equal(drops(cut, t + 3).length, 0, stop);
  }
});

test('hooks hitting a stone golem stay dry', () => {
  const r = duel('golem', 210), shot = indexOf(r).barbs[0];
  assert.ok(shot?.other?.startsWith('golem'));
  assert.equal(drops(r, shot.tick + BITE_AFTER + 3).length, 0);
});

test('both axes spray from the turning neck, including on rewind', () => {
  const r = duel('siegeGiant', 680), cuts = r.events.filter(e => e.id === id && e.type === 'chop');
  assert.ok(cuts.length >= 2);
  assert.equal(drops(r, cuts[0].tick - 1).length, 0);
  const samples = cuts.map(cut => {
    const tick = cut.tick, slot = indexOf(r).slot.get(cut.other!)!, q = new Float32Array(POSE);
    assert.ok(pose(r, slot, tick, frameAt(r, tick), q));
    const high = drops(r, tick).filter(v => v.y > 2);
    assert.ok(high.length > 15);
    assert.ok(high.every(v => v.y > 2.7 && v.y < 3.5 && Math.hypot(v.x - q[0], v.z - q[2]) < .9));
    assert.equal(drops(r, tick + 3, false).length, 0);
    return high;
  });
  assert.deepEqual(drops(r, cuts[0].tick).filter(v => v.y > 2), samples[0]);
});
