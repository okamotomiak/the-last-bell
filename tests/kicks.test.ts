import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { D, RAPIER, stage } from './reinforce.lab.ts';
import { watch } from './over-wall.lab.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ANIM, HZ, type Exchange } from '../src/sim/tune.ts';
import { raiderStrike, strike } from '../src/sim/melee.ts';
import type { Person } from '../src/sim/units.ts';
import type { Scenario } from '../src/sim/model.ts';

/** Keep the two in reach between decisions, with real bodies for the impulse. */
function duel(t: TestContext, home: 'knight' | 'guard' = 'knight', orc = false, field: Partial<Scenario> = {}) {
  const g = stage(null, [[home, 0, -1]], { march: true, terrain: [], ...field });
  t.after(g.free);
  const { s, us } = g, a = us.home[0], b = us.recruit('orc', 0, -.06);
  const [u, v] = orc ? [b, a] : [a, b], swing = orc ? raiderStrike : strike;
  const cues: Exchange[] = [];
  s.exchange = e => { cues.push(e); };
  u.mem.blows = 3;
  const advance = (ticks: number, foe: Person = v) => {
    for (let i = 0; i < ticks; i++) { s.tick++; swing(us, u, foe); }
  };
  return { ...g, u, v, cues, advance };
}

test('knights and orcs spend one blow kicking a close opponent down, without a weapon wound', t => {
  for (const orc of [false, true]) {
    const { s, u, v, advance, cues } = duel(t, 'knight', orc), hp = v.hp;
    advance(12);
    assert.deepEqual(cues.map(e => e.result), ['windup']);
    assert.notEqual(v.state, 'fallen');
    advance(27);
    assert.deepEqual(cues.map(e => [e.kick, e.result]), [[true, 'windup'], [true, 'hit']]);
    assert.equal(u.mem.blows, 4);
    assert.equal(v.hp, hp);
    assert.equal(v.state, 'fallen');
    assert.ok(v.b.rb.linvel().z * (orc ? -1 : 1) > 3.2);
    const fall = s.drain().events.find(e => e.type === 'fall');
    assert.equal(fall?.other, u.id);
    assert.match(fall!.inferred!, /^Kicked by /);
  }
});

test('the same knockback can carry an opponent over the edge of a moat', t => {
  const { v, advance, step, log } = duel(t, 'knight', false, { moats: [{ x0: -8, x1: 8, z0: .3, z1: 6 }] });
  const hp = v.hp;
  advance(29);
  assert.equal(v.hp, hp);
  assert.equal(v.state, 'fallen');
  assert.ok(step(2 * HZ, () => log.some(e => e.type === 'splash' && e.id === v.id)));
});

test('a raised shield stops a kick only where it covers the defender', t => {
  for (const front of [true, false]) {
    const { v, cues, advance } = duel(t, 'guard', true), hp = v.hp;
    advance(16);
    v.pose = ANIM.shield;
    if (!front) v.yaw = Math.PI;
    advance(22);
    assert.ok(cues[1].kick);
    assert.equal(cues[1].result, front ? 'block' : 'hit');
    assert.equal(v.state === 'fallen', !front);
    assert.equal(v.hp, hp);
  }
});

test('a step away or change of target wastes the kick, and its cooldown still applies', t => {
  for (const change of [true, false]) {
    const { s, us, u, v, cues, advance } = duel(t), other = us.recruit('footman', .2, -.1);
    const hp = [v.hp, other.hp];
    advance(20);
    if (!change) v.z += .4;
    advance(14, change ? other : v);
    assert.deepEqual(cues.map(e => [e.to, e.result]), [[v.b.slot, 'windup'], [v.b.slot, 'evade']]);
    assert.deepEqual([v.hp, other.hp], hp);
    assert.equal(v.state, 'seek');
    assert.equal(other.state, 'seek');
    v.z = -.06;
    u.mem.blows = 3;
    s.tick += HZ;
    advance(1);
    assert.ok(!cues[2].kick);
    s.tick += 5 * HZ;
    advance(1);
    assert.ok(cues[3].kick);
  }
});

test('no kick through a wall, against a giant, while limping or against someone just up', t => {
  const wall = duel(t, 'knight', false, { terrain: [{ c: [0, .8, -.53], h: [1, .8, .03] }] });
  wall.advance(1);
  assert.ok(!wall.cues[0].kick);
  const { s, us, u, v, advance, cues } = duel(t);
  advance(1, us.recruit('siegeGiant', 0, -.06));
  s.tick += 2;
  u.limp = .65;
  advance(1);
  s.tick += 2;
  u.limp = 1;
  v.mem.kickSafe = s.tick + HZ;
  advance(1);
  assert.equal(cues.length, 3);
  assert.ok(cues.every(e => !e.kick));
  s.tick += HZ;
  advance(1);
  assert.ok(cues[3].kick);
});

test('the fitted boots stay up through impact and come down smoothly after the opponent falls', async () => {
  for (const [who, seed] of [['knight', 2], ['orc', 3]] as const) {
    const bp = D('sandbox', []);
    bp.seed = seed;
    bp.units = [{ id: 'knight-1', kind: 'knight', x: 0, y: 0, z: -.6, yaw: 0 }];
    const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 };
    const sim = new Simulation(RAPIER, bp, sc, {}), r = newRecording(1, bp, sc);
    try {
      for (let i = 0; i < 280; i++) { if (i === 92) sim.units.recruit('orc', 0, .55); sim.step(); }
      Object.assign(r, sim.drain());
    } finally { sim.free(); }
    const hit = indexOf(r).exchanges.find(e => e.kick && e.result === 'hit' && r.bodies[e.from].type === who);
    assert.ok(hit);
    const w = await watch(r, r.bodies[hit.from].id);
    try {
      let height = 0;
      for (let t = hit.tick - 40; t <= hit.tick + 26; t++) {
        const { boots: [right, left], hips } = w.see(t)!;
        if (t === hit.tick) assert.ok(right.y > .8 && left.y < .2 && hips.y > .65, who);
        if (t > hit.tick) assert.ok(height - right.y < .18, who + ' drops the boot too fast at ' + t);
        height = right.y;
      }
      assert.ok(height < .35);
    } finally { w.painter.dispose(); }
  }
});

test('a guard keeps the fourth-blow shield bash', t => {
  const { advance, cues } = duel(t, 'guard');
  advance(35);
  assert.equal(cues.length, 2);
  assert.ok(cues.every(e => e.bash && !e.kick));
});
