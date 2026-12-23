// The testudo: it forms before arrow range, keeps arrows out, opens where something heavy lands, closes again, and breaks up when too few are left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D, man, posts, RAPIER, Simulation, timeOf, yard } from './people.lab.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import { FEWEST, layout } from '../src/sim/testudo.ts';
import type { V3 } from '../src/sim/model.ts';

const wide = { yard: { x0: -12, x1: 12, z0: -10, z1: 26 }, entry: { x0: -4, x1: 4, z0: 21, z1: 25 }, duration: 90 } as never;
const raid = (types: [string, number][], put: Parameters<typeof D>[1] = [], archers = 1) => { const b = D('timber', put); for (let i = 0; i < archers; i++) man(b, 'archer', i - (archers - 1) / 2, -5); return new Simulation(RAPIER, b, yard(types.map(([type, count]) => ({ type, count, t: 0 })) as never, wide)); };
/** Steps until the block marches, the archers looking but not shooting. */
const quiet = (s: Simulation) => { for (const a of s.units.home) { a.next = 1e9; a.hp = a.maxHp; } };
const marching = (s: Simulation) => { for (let i = 0; i < 20 * HZ; i++) { quiet(s); s.step(); if (s.units.testudos.list[0]?.marching) return s.units.testudos.list[0]; } assert.fail('never marched'); };

test('the layout: a full front, closed sides, everyone has one place and nobody shares it', () => {
  for (let n = FEWEST; n <= 16; n++) for (const g of [0, 2, 6]) {
    const { files, slots } = layout(n, g), shields = slots.filter(s => s.lock); assert.equal(shields.length, n, `${n} ${g}`); assert.equal(slots.filter(s => s.lock === 'front').length, files);
    assert.ok(slots.length - n <= g + 1); slots.forEach((a, i) => slots.forEach((b, k) => { if (i < k) assert.ok(Math.hypot(a.left - b.left, a.ahead - b.ahead) > 0.6, `${n} ${g}`); }));
  }
});
test('six lock shields outside arrow range, five do not, and without archers nobody bothers', () => {
  const s = raid([['shield', 6]]), b = marching(s); assert.equal(b.place.size, 6); assert.ok(Math.hypot(b.x, b.z + 5) > 22, `${b.z}`); s.free();
  for (const [n, a] of [[5, 1], [8, 0]]) { const o = raid([['shield', n]], [], a); for (let i = 0; i < 8 * HZ; i++) { o.step(); assert.equal(o.units.testudos.list.length, 0); } o.free(); }
});
test('it calls out as it forms, sets off and breaks, and names the most wanted person inside', () => {
  const s = raid([['shield', 10], ['axeman', 1], ['captain', 1]]), b = marching(s), all: SimEvent[] = [], told = () => { all.push(...s.drains().flatMap(o => o.events).filter(e => e.testudo)); return all; }, inside = [...b.place].filter(([, p]) => !p.lock).map(([u]) => u);
  assert.deepEqual(told().map(e => e.testudo), ['forms', 'marches']); const who = inside.find(u => u.type === 'captain') ?? inside[0]; assert.ok(who); assert.equal(told()[1].other, who.b.id);
  for (const u of inside) { const p = b.place.get(u)!, si = Math.sin(b.yaw), co = Math.cos(b.yaw); assert.ok(Math.hypot(b.x + p.left * co + p.ahead * si - u.x, b.z - p.left * si + p.ahead * co - u.z) < 0.6, `${u.id} is still outside`); }
  for (const o of [...b.place.keys()].filter(u => u.type === 'shield').slice(0, 6)) s.units.topple(o, 'Test', null); for (let i = 0; i < 3; i++) s.step(); assert.equal(told().at(-1)!.testudo, 'breaks'); s.free();
});
test('arrows from a wall and from the sides mostly stay in the shields, also for those in the middle', () => {
  const s = raid([['shield', 12], ['axeman', 4]]), b = marching(s); let hits = 0, shots = 0; assert.ok([...b.place.values()].some(p => !p.lock), 'someone is sheltered');
  for (let i = 0; i < 900 && b === s.units.testudos.list[0]; i++) {
    quiet(s); s.step(); for (const u of s.units.raiders) { hits += u.maxHp - u.hp; u.hp = u.maxHp; u.stress = 0; } if (i % 12) continue;
    const L = [...b.place.keys()], u = L[(shots * 7) % L.length], p = ([[b.x, 4.5, b.z - 10], [b.x + 14, 1.6, b.z], [b.x - 14, 1.6, b.z]] as V3[])[shots % 3], v = s.shots.solve(p, [u.x + u.vx / 2, u.y + 0.15, u.z + u.vz / 2]); if (v) { s.shots.loose('archer-1', 'home', p, v); shots++; }
  }
  s.free(); assert.ok(shots > 60 && hits / shots < 0.15, `${hits} of ${shots}`);
});
test('a man knocked down leaves a hole, the others close it, and too many at once break it apart', () => {
  const s = raid([['shield', 10]]), b = marching(s), front = () => [...b.place].filter(([, p]) => p.lock === 'front').length, files = front(), u = [...b.place].find(([, p]) => p.lock === 'front')![0];
  s.units.topple(u, 'Test', null); s.step(); assert.equal(front(), files - 1, 'a hole'); for (let i = 0; i < 1.5 * HZ; i++) { quiet(s); s.step(); } assert.ok(s.units.testudos.list.includes(b)); assert.equal(front(), b.files, 'closed');
  for (const o of [...b.place.keys()].slice(0, 5)) s.units.topple(o, 'Test', null); for (let i = 0; i < 3; i++) s.step(); assert.equal(s.units.testudos.list.length, 0); assert.ok(s.units.raiders.every(o => !o.seat)); s.free();
});
test('a heavy stone knocks holes in it', () => {
  const s = raid([['shield', 9]]), b = marching(s), n = b.place.size; const rock = s.make('test-stone', null, 'boulder', [0.35, 0.35, 0.35], [b.x, 2, b.z - 6], [0, 0, 0, 1], false, { mass: 90 }); rock.rb.setLinvel({ x: 0, y: 2, z: 15 }, true);
  let least = n; for (let i = 0; i < HZ; i++) { quiet(s); s.step(); least = Math.min(least, s.units.testudos.list[0]?.place.size ?? 0); } s.free(); assert.ok(least < n - 1, `${least} of ${n}`);
});
test('it gets where it is going: an open yard is taken, a timber wall is cut by the axemen it brings', () => {
  const s = raid([['shield', 8]], [], 2); while (!s.ended && timeOf(s.tick) < 60) s.step(); assert.equal(s.result?.won, false); s.free();
  const w = raid([['shield', 9], ['axeman', 3]], posts(), 2); let cut = 0; while (!w.ended && timeOf(w.tick) < 60) { w.step(); if (!cut && w.units.raiders.some(u => u.mem.job === 'chop')) cut = w.tick; } assert.ok(cut, 'nobody got to the wall with an axe'); w.free();
});
