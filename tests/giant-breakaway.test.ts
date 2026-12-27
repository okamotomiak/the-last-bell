// A siege giant that tears loose from the cables: the rule alone, then whole fights in the simulation.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stage, type Man } from './reinforce.lab.ts';
import { yard } from './people.lab.ts';
import { battle, model } from './wings.lab.ts';
import { yard as painted } from './packs.ts';
import { indexOf } from '../src/game/recording.ts';
import type { Painter } from '../src/game/view/painter.ts';
import { fallAt } from '../src/game/view/dwarfHurt.ts';
import { faced, over, tilt } from '../src/game/view/vanguardRig.ts';
import { tensionAt } from '../src/game/view/riding.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { breakFree, haulHolder, haulImpulse, WRENCH_TICKS, type Holder } from '../src/sim/breakaway.ts';
import { claimed, grips } from '../src/sim/takedown.ts';
import { HZ } from '../src/sim/tune.ts';
import { brace, HAULS, resist, SNAP, snapPoint, struggle } from '../src/game/view/giantStrain.ts';

const giant = { type: 'siegeGiant', hp: 16, i: 17 };
const left: Holder = { i: 1, able: true, grip: 'armL', taut: 20 }, right: Holder = { i: 2, able: true, grip: 'armR', taut: 34 };
const both = [left, right];
const roll = (p: number, held = both, tick = 200, phase: 'circling' | 'heaved' = 'circling', who = giant) => breakFree(who, held, tick, () => p, phase);

test('it wrenches every three seconds, and a second cable makes it harder', () => {
  assert.equal(roll(0, both, 199).length, 0);
  assert.equal(roll(.27, [left]).length, 1); assert.equal(roll(.28, [left]).length, 0);
  assert.equal(roll(.177).length, 2); assert.equal(roll(.178).length, 0);
  assert.equal(roll(0, both, 20 + 2 * WRENCH_TICKS).length, 2);
});
test('only a living siege giant breaks loose, and only from cables that still hold', () => {
  assert.equal(roll(0, [{ ...left, end: 200 }, { ...right, able: false }]).length, 0);
  assert.equal(roll(0, [{ ...left, grip: 'loop' }, { ...right, grip: 'legR' }]).length, 0);
  assert.equal(roll(0, [{ ...left, taut: undefined }]).length, 0);
  for (const who of [{ ...giant, type: 'troll' }, { ...giant, type: 'golem' }, { ...giant, hp: 0 }]) assert.equal(roll(0, both, 200, 'circling', who).length, 0);
});
test('a heave tears every cable loose, and each dwarf has his own luck', () => {
  assert.ok(roll(.8, both, 115, 'heaved').every(e => e.breakaway === 'released'));
  const out = breakFree(giant, both, 200, (_, k) => k === 351 ? .9 : 0, 'circling');
  assert.deepEqual(out.map(e => e.breakaway), ['flung', 'released']);
});
test('the cable pulls him towards the giant and up, above his middle, and past it', () => {
  let pulls = 0;
  haulHolder({ worldCom: () => ({ x: 6, y: 1, z: 0 }), mass: () => 50, applyImpulseAtPoint(v, p, wake) { assert.ok(wake && v.x < 0 && v.y > 0 && p.y > 1); pulls++; } }, { x: .8, z: 0 }, { x: 0, z: 0, yaw: 0 }, 1);
  assert.equal(pulls, 1);
  for (let k = 0; k < 16; k++) for (const yaw of [0, 1, 3]) {
    const a = k * Math.PI / 8, from = { x: 6 * Math.sin(a), z: 6 * Math.cos(a) }, hook = { x: .8 * Math.cos(yaw), z: -.8 * Math.sin(yaw) }, v = haulImpulse(from, hook, { x: 0, z: 0, yaw }, 1, 1), fast = Math.hypot(v.x, v.z);
    assert.ok(-(from.x * v.x + from.z * v.z) / 6 / fast > .9, 'towards it'); assert.ok(Math.abs(from.x * v.z - from.z * v.x) / fast > 1.69, 'and not into it');
  }
});

const lines = both.map(h => ({ shot: { snare: h.grip }, tight: h.taut!, end: 200, breakaway: 'flung' as const })), at = (t: number) => struggle(t, lines);
test('its arms take turns, and the wrench peaks on the tick that counts', () => {
  assert.ok(at(58).left > .98 && at(110).right > .8);
  assert.ok(at(188).load > .98 && at(200).yank > .98);
  assert.ok(at(204).recoil > 0 && !at(216).recoil);
  assert.ok(at(200).curlL > .25 && at(200).curlL < .35, 'only a little while the cable holds'); assert.ok(at(210).curlL > .98 && at(210).curlR > .98 && !at(239).shows);
  assert.ok(brace(at(58), 'armL') > brace(at(58), 'armR')); assert.equal(brace(at(58), 'legL'), 0);
  for (let t = 0; t <= 220; t++) {
    const p = new Float32Array(22); resist(p, 1, at(t)); assert.ok(p.every(Number.isFinite));
    assert.equal(at(t).yank, struggle(t, [...lines].reverse()).yank);
  }
});
test('a broken cable starts at the hook and ends in the winder', () => {
  const hand = { x: 0, y: 1, z: 0 }, tip = { x: 4, y: 5, z: 0 };
  assert.equal(snapPoint({ x: 0, y: 0, z: 0 }, hand, tip, 0, 1, 1).x, 4); assert.equal(snapPoint({ x: 0, y: 0, z: 0 }, hand, tip, 13, 1, 1).x, 0);
});

const three: Man[] = [['vanguard', -5, 5], ['vanguard', 5, 5], ['vanguard', 0, 10]], front: Man[] = [['vanguard', -2, -3], ['vanguard', 0, -3]];
function fight(men: Man[], seed: number, type: 'siegeGiant' | 'troll' = 'siegeGiant') {
  const bp = D('timber', []) as Blueprint; bp.seed = seed;
  const g = stage(bp, men, { march: true, terrain: [] }), o = g.us.recruit(type, 0, 5); o.yaw = Math.PI; return { ...g, o };
}
type Fight = ReturnType<typeof fight>;
const torn = (g: Fight) => g.log.filter(e => e.type === 'unhook' && e.breakaway);

/** Each flung dwarf leaves the ground once and lands; the others keep their feet. */
function lands(g: Fight) {
  const all = torn(g), t = all[0].tick, seen = all.map(e => { const u = g.us.find(e.id)!; return { e, u, x: u.x, z: u.z, y: u.y, up: 0, near: Math.hypot(u.x - g.o.x, u.z - g.o.z), gx: g.o.x, gz: g.o.z, state: u.state }; });
  assert.ok(all.every(e => e.tick === t)); assert.equal(grips(g.o), 0); assert.equal(claimed(g.o), false);
  for (const s of seen) assert.equal(s.state === 'fallen', s.e.breakaway === 'flung', g.told());
  g.step(HZ, () => { for (const s of seen) s.up = Math.max(s.up, s.u.y - s.y); });
  for (const s of seen) if (s.e.breakaway === 'flung') {
    const d = Math.hypot(s.u.x - s.x, s.u.z - s.z); assert.ok(d > 1.5 && d < 12, `he went ${d.toFixed(1)} m`); assert.ok(Math.hypot(s.u.x - s.gx, s.u.z - s.gz) < s.near - 1, 'towards the giant'); assert.ok(s.up > .2 && s.up < 2.5, `and ${s.up.toFixed(1)} m up`);
  }
  assert.equal(torn(g).length, all.length, 'once for each cable');
}

test('in a fight a heave that throws the rider tears the helpers off too', () => {
  const g = fight(three, 8);
  try {
    assert.ok(g.step(14 * HZ, () => g.log.some(e => e.type === 'unlatch' && e.inferred === 'thrown')), g.told());
    const heave = g.log.find(e => e.type === 'unlatch')!; assert.equal(torn(g).length, 2); assert.equal(torn(g)[0].tick, heave.tick);
    lands(g);
  } finally { g.free(); }
});
test('while the attacker is still on his way round, it can wrench free', () => {
  const g = fight(front, 1); // 28 in 100 with one cable
  try { assert.ok(g.step(12 * HZ, () => torn(g).length > 0), g.told()); lands(g); } finally { g.free(); }
});
test('a troll never breaks loose this way', () => {
  for (const seed of [3, 8]) { const g = fight(three, seed, 'troll'); try { g.step(12 * HZ); assert.equal(torn(g).length, 0); } finally { g.free(); } }
});
test('the recording keeps how each cable went, and a jump in the replay draws the same whip', async () => {
  const bp = D('timber', []); bp.seed = 8; bp.units = three.map(([kind, x, z], i) => ({ id: 'vanguard-' + (i + 1), kind, x, y: 0, z, yaw: 0 }));
  const r = battle(bp, yard([], { march: true, terrain: [], duration: 40 }), 520, {}, sim => { if (sim.tick === 100) sim.units.recruit('siegeGiant', 0, 5).yaw = Math.PI; });
  const ix = indexOf(r), cut = r.events.filter(e => e.breakaway), end = cut[0].tick; assert.deepEqual(cut.map(e => e.breakaway).sort(), ['flung', 'released']);
  for (const e of cut) assert.equal(ix.tethers.get(e.id)!.find(l => l.end === end)!.breakaway, e.breakaway);
  assert.ok(tensionAt(ix, 'siegeGiant-1', end)!.yank > .4); assert.ok(tensionAt(ix, 'siegeGiant-1', end + 4)!.recoil > .5); assert.equal(tensionAt(ix, 'siegeGiant-1', end + 39), undefined);
  const dwarf = await model('vanguard'); let painter!: Painter; const draw = await painted(r, true, 'siegeGiant', p => { painter = p; p.mounts.install('vanguard', dwarf); });
  const links = (t: number) => { draw(t); const m = (painter.mounts.cables as unknown as { links: { count: number; instanceMatrix: { array: ArrayLike<number> } } }).links; return Array.from(m.instanceMatrix.array).slice(0, m.count * 16); };
  const during = links(end + 5); assert.ok(during.length > 0 && during.every(Number.isFinite)); links(end + 40); links(end - 30); const again = links(end + 5); assert.equal(again.length, during.length); assert.ok(again.every((v, i) => Math.abs(v - during[i]) < .005));
  const hauled = cut.find(e => e.breakaway === 'flung')!, slot = r.bodies.findIndex(b => b.id === hauled.id), fall = fallAt(r, slot, end + 20, tilt, over, t => faced(r, slot, t, 0)); assert.equal(fall.way, 'Down_Face_Hard', 'head first, towards it');
  assert.ok(links(end + HAULS + SNAP + 1).length < during.length);
});
