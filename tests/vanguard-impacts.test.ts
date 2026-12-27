// The impact effects must work from the recording alone, including after seeking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Matrix4, Vector3 } from 'three';
import { battle, model } from './wings.lab.ts';
import { yard as painted } from './packs.ts';
import type { Painter } from '../src/game/view/painter.ts';
import type { Punctures } from '../src/game/view/barbs.ts';
import { D, yard } from './people.lab.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts';
import { BITE_AFTER, hooks, reach } from '../src/game/view/cables.ts';
import { Particles, cBLOOD } from '../src/game/view/particles.ts';
import { HIT, REEL, REELS } from '../src/sim/vanguard.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const id = 'vanguard-1';
function duel(type: 'siegeGiant' | 'troll' | 'golem', ticks: number, second = false) {
  const bp = D('timber', []);
  bp.units = [{ id, kind: 'vanguard', x: 0, y: 0, z: 0, yaw: 0 }];
  const s = yard([], { march: true, yard: { x0: -12, x1: 12, z0: -10, z1: 36 }, duration: 90 });
  return battle(bp, s, ticks, {}, sim => {
    if (sim.tick === 93) sim.units.recruit(type, 0, 11.4);
    if (second && sim.tick === 96) sim.units.recruit(type, 8, 27);
  });
}

/** Run the normal particle pass without a canvas. Only keep the flying blood. */
function drops(r: Recording, tick: number, gore = true, reduced = false, contacts?: Punctures) {
  const out: Vector3[] = [];
  const fx = Object.assign(Object.create(Particles.prototype), {
    gore, reduced, density: 1, fragments: 0, trails: new WeakMap(), buf: new Float32Array(POSE),
    v: new Vector3(), d: new Vector3(), tone: new Color(), way: {}, arrows: {},
    put(_kind: number, x: number, y: number, z: number, _size: number, color: Color, alpha: number) {
      if (cBLOOD.includes(color) && alpha > 0 && y > .1) out.push(new Vector3(x, y, z));
    },
  }) as Particles;
  fx.play(r, tick, 0, contacts);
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

for (const type of ['siegeGiant', 'troll'] as const) test(`the points sink into the animated ${type} and leave two cable sockets on the skin`, async () => {
  // The other monster shares the same mesh and takes the last row of
  // the skinning palette. Both hooks must stay on the first monster.
  const r = duel(type, 210, true), shot = indexOf(r).barbs[0], hit = shot.tick + BITE_AFTER;
  const target = indexOf(r).slot.get(shot.other!)!, body = new Float32Array(POSE);
  const dwarf = await model('vanguard');
  let painter!: Painter;
  const draw = await painted(r, true, type, p => { painter = p; p.mounts.install('vanguard', dwarf); });
  const cables = painter.mounts.cables;
  draw(hit - 4);
  assert.equal(cables['barbs'].count, 2);
  assert.equal(cables['sockets'].count, 0);
  assert.equal(cables.contacts.size, 0);
  draw(hit);
  const pair = cables.contacts.get(shot)!;
  const blood = drops(r, hit, true, false, cables.contacts);
  for (const h of pair) assert.ok(blood.some(p => p.distanceTo(h.at) < .1));
  const m = new Matrix4(), p = new Vector3();
  for (const tick of [hit + 4, hit + 18, hit + 7]) {
    draw(tick);
    const current = cables.contacts.get(shot)!;
    assert.equal(cables.hides.size, 2);
    assert.ok(pose(r, target, tick, frameAt(r, tick), body));
    assert.equal(cables['barbs'].count, 0);
    assert.equal(cables['sockets'].count, 2);
    assert.equal(cables['wounds'].count, 2);
    assert.ok(current[0].at.distanceTo(current[1].at) > .25);
    current.forEach(({ at, normal }, side) => {
      assert.ok(Math.hypot(at.x - body[0], at.z - body[2]) < 1.5);
      cables['sockets'].getMatrixAt(side, m);
      assert.ok(p.setFromMatrixPosition(m).distanceTo(at) < .001);
      assert.ok(p.set(0, 1, 0).transformDirection(m).dot(normal) > .99);
      cables['links'].getMatrixAt(side * 10 + 9, m);
      assert.ok(p.set(0, .5, 0).applyMatrix4(m).distanceTo(at) < .075);
    });
  }
  painter.people.gore = false; draw(hit + 6);
  assert.equal(cables['wounds'].count, 0);
  assert.equal(cables['sockets'].count, 2);
  draw(hit - 4);
  assert.equal(cables['barbs'].count, 2);
  assert.equal(cables.contacts.size, 0, 'rewinding clears both attachment points');
});

test('the entry marks stay on the moving shoulders after retrieval and never appear on a cancelled shot', async () => {
  const r = duel('siegeGiant', 240), shot = indexOf(r).barbs[0], t = shot.tick + BITE_AFTER;
  const dwarf = await model('vanguard');
  for (const after of [false, true]) {
    const cut: SimEvent = { ...shot, id, type: 'unhook', tick: Math.round(t) + (after ? 5 : -5) };
    const recording = { ...r, events: [...r.events, cut].sort((a, b) => a.tick - b.tick) };
    let painter!: Painter;
    const draw = await painted(recording, true, 'siegeGiant', p => { painter = p; p.mounts.install('vanguard', dwarf); });
    const cables = painter.mounts.cables;
    draw(t + 30);
    assert.equal(cables['sockets'].count, 0);
    assert.equal(cables['wounds'].count, after ? 2 : 0);
    draw(t - 2);
    assert.equal(cables['wounds'].count, 0);
    painter.people.gore = false; draw(t + 30);
    assert.equal(cables['wounds'].count, 0);
  }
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
