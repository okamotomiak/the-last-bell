// The dwarven mountain mage: his rocks, the stones he stops, his strength, and that he never pushes harder than he can.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, D, TOWER, type Man } from './reinforce.lab.ts';
import { model } from './wings.lab.ts';
import { FORCE, grounded, mightLeft } from '../src/sim/mountain.ts';
import { CRAFT, CRAFTS, HIT, MIGHT, mightAt, ROCK } from '../src/sim/craft.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Blueprint, UnitKind, V3 } from '../src/sim/model.ts';
import type { Put } from './designs.ts';

const KIND = 'mountainMage' as UnitKind, G = 9.81;
const men = (n: number, y = 0): Man[] => Array.from({ length: n }, (_, i) => [KIND, i * 1.4 - (n - 1) * .7, -4, y]);
const own = (log: SimEvent[], type: string) => log.filter(e => e.type === type && e.id.startsWith(KIND));
/** One stone out of an engine, straight at them. */
function thrown(n: number, mass: number, speed: number, type: 'catapult' | 'trebuchet', far = 28) {
  const g = stage(null, men(n)), e = g.s.engines.bring(type, 0, far, false), from: V3 = [0, 2, 16], to: V3 = [0, 1, -4.2], T = 20 / speed;
  const b = g.s.boulder(from, [(to[0] - from[0]) / T, (to[1] - from[1]) / T + G / 2 * T, (to[2] - from[2]) / T], mass, 'raid', e.id); g.s.engines.throwing.track(b, e.id, [0, 0, 0]); return { ...g, b };
}

test('he breaks a rock out of the ground and it knocks a footman down', () => {
  const g = stage(null, men(1)); try {
    const o = g.us.recruit('footman', 0, 9); let rock: string | undefined, low = 9;
    assert.ok(g.step(8 * HZ, () => { const u = g.of(KIND)[0], b = u.mem.stone ? g.s.body(u.mem.stone as string) : undefined; if (b && !b.gone) { rock = b.id; low = Math.min(low, g.s.pos(b)[1]); assert.ok(Math.abs(b.rb.mass() - ROCK.mass) < 1); } return o.hp < o.maxHp; }), g.told());
    assert.ok(rock && low < .4, `it comes from ${low.toFixed(2)} m`); assert.equal(own(g.log, 'heave').length >= 1, true); assert.ok(g.said(/threw a rock/) >= 1); assert.ok(o.mem.stunned || o.state === 'down' || g.said(/[Kk]nocked/) || o.hp < o.maxHp);
  } finally { g.free(); }
});

test('he stops a catapult stone in the air, holds it and throws it back', () => {
  const g = thrown(1, 90, 14, 'catapult', 16); try {
    const hp = g.of(KIND)[0].hp; assert.ok(g.step(6 * HZ, () => own(g.log, 'halt').length), g.told());
    assert.ok(g.step(8 * HZ, () => g.said(/threw .* back/)), g.told()); assert.equal(g.of(KIND)[0].hp, hp);
    const halt = own(g.log, 'halt')[0], back = g.log.find(e => /threw .* back/.test(e.observed))!; assert.ok(back.tick - halt.tick > HZ / 2, 'it hangs before him for a moment'); const v = g.b.rb.linvel(); assert.ok(v.z > 5, `it flies back at ${v.z.toFixed(1)} m/s`);
  } finally { g.free(); }
});

test('a trebuchet stone is too much for one and not for two', () => {
  for (const n of [1, 2]) { const g = thrown(n, 340, 22, 'trebuchet'); try {
    g.step(5 * HZ); const stopped = own(g.log, 'halt').length, aside = own(g.log, 'swerve').length;
    if (n === 1) { assert.equal(stopped, 0, g.told()); assert.ok(aside, 'he pushes it aside'); } else assert.ok(stopped, g.told()); assert.equal(g.of(KIND).length, n);
  } finally { g.free(); } }
});

test('no stone is ever pushed harder than they can push together', () => {
  for (const [n, mass, speed, type] of [[1, 90, 14, 'catapult'], [2, 340, 22, 'trebuchet']] as const) { const g = thrown(n, mass, speed, type); try {
    let was: V3 | undefined; g.step(8 * HZ, () => { if (g.b.gone) return true; const v = g.b.rb.linvel(), p = g.s.pos(g.b), now: V3 = [v.x, v.y, v.z], hands = g.of(KIND).filter(u => u.mem.stone === g.b.id).length;
      if (was && hands && p[1] > .9) { const most = hands * FORCE / g.b.rb.mass() / HZ + G / HZ + .02 * 25 / HZ + .3; assert.ok(Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]) <= most, `at tick ${g.s.tick} it changes by ${Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]).toFixed(2)} m/s, ${most.toFixed(2)} at most`); } was = now; return false; });
  } finally { g.free(); } }
});

test('every rock takes strength, the recording says how much is left, and rest brings it back', () => {
  const g = stage(null, men(1)); try {
    const u = g.of(KIND)[0], o = g.us.recruit('troll', 0, 14); o.hp = o.maxHp = 90; o.mem.stunned = 1e9; o.b.rb.setLinearDamping(99); let least: number = MIGHT.full;
    g.step(9 * HZ, () => { least = Math.min(least, mightLeft(u, g.s.tick)); assert.ok(Math.abs(mightAt(g.log, u.id, g.s.tick) - mightLeft(u, g.s.tick)) < 1.5); return !able(u); }); assert.ok(least < 60 && least >= 0, `${least}`);
    o.hp = 1; g.us.hurt(o, 99, u.id, '', 'cut'); const then = mightLeft(u, g.s.tick); g.step(5 * HZ); assert.ok(mightLeft(u, g.s.tick) > then + 20, g.told());
  } finally { g.free(); } function able(p: { hp: number }) { return p.hp > 0; }
});

test('on planks he feels no stone, on a stone wall he does', () => {
  const wall = D('timber', Array.from({ length: 4 }, (_, k) => [-1.1, 0, 1.1].map(x => ['stone', x, 3, k] as Put)).flat()) as Blueprint;
  for (const [bp, throws] of [[TOWER(), false], [wall, true]] as const) { const g = stage(bp, [[KIND, 0, 3, throws ? 2 : 2.85]]); try {
    const u = g.of(KIND)[0]; assert.ok(g.us.feet(u) > 1, `he stands at ${g.us.feet(u).toFixed(1)} m`); assert.equal(grounded(g.us, u), throws); g.us.recruit('footman', 0, 12); g.step(4 * HZ); assert.equal(own(g.log, 'heave').length > 0, throws, g.told());
  } finally { g.free(); } }
});

test('his moves keep time with the battle', async () => {
  const { clips } = (await model('mountainMage')).userData; for (const name of ['Heave', 'Catch', 'Hold', 'Hurl', 'Lower', 'Aside', 'Tired', 'Ready', 'Back', 'Cut_R', 'Walk', 'Run', 'Idle', 'Hit', 'Death', 'Cheer', 'Fall'] as const) assert.ok(clips[name], `there is no ${name}`);
  assert.equal(HIT, .55); assert.equal(new Set(Object.values(CRAFT)).size, 7); for (const all of Object.values(CRAFTS)) assert.ok(all > 20);
});
