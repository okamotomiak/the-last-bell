// The grappler on top of a wall: her knives first, then down inside by drops of no more than four stones or a rope let down from the top.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stones } from './people.lab.ts';
import { stage, type Man } from './reinforce.lab.ts';
import { DROP } from '../src/sim/irregulars.ts';
import type { Blueprint } from '../src/sim/model.ts';
import type { Put } from './designs.ts';

const FAR: Man = ['guard', 0, -5.5];
function raid(puts: Put[], men: Man[] = [FAR], at: [number, number] = [0, 9]) {
  const g = stage(D('timber', puts, 'mortar') as Blueprint, men), u = g.us.recruit('stealthGrappler', ...at), falls: number[] = []; let last: unknown;
  const step = (n: number, each?: () => unknown) => g.step(n, () => { if (u.mem.step === 'drop' && last !== 'drop') falls.push(Number(u.mem.fall)); last = u.mem.step; return each?.(); });
  return { ...g, u, falls, step };
}
const knives = (g: ReturnType<typeof raid>) => [...g.shots.values()].filter(k => k.what === 'knife').length;

test('from four stones up she drops inside unhurt and goes for the bell', () => {
  const g = raid(stones(4), []); try {
    assert.ok(g.step(3600, () => g.falls.length && !g.u.mem.step), g.told()); assert.equal(g.falls.length, 1); assert.ok(g.falls[0] > 1.8 && g.falls[0] <= DROP + .05, `${g.falls}`);
    assert.equal(g.u.hp, g.u.maxHp); assert.notEqual(g.u.state, 'fallen'); assert.ok(g.u.z < -2.7 && g.us.feet(g.u) < .2, g.told()); assert.ok(g.us.war.reach(g.u)); assert.ok(g.step(900, () => g.u.z < -4), g.told());
  } finally { g.free(); }
});
test('five stones are too deep to jump: she lets a rope down inside and gets in unhurt', () => {
  const g = raid(stones(5), []); try { assert.ok(g.step(4200, () => g.u.z < -2.7 && g.us.feet(g.u) < .2 && !g.u.mem.step), g.told()); assert.equal(g.falls.length, 0); assert.equal(g.u.hp, g.u.maxHp); assert.ok([...g.us.lines.values()].some(l => l.down), 'a rope hangs inside'); } finally { g.free(); }
});
test('a ledge halfway makes two smaller drops of one that is too deep', () => {
  const g = raid([...stones(6), ...stones(3, -3.36)]); try {
    assert.ok(g.step(4200, () => g.falls.length === 2 && !g.u.mem.step), g.told()); assert.ok(g.falls.every(h => h <= DROP + .05), `${g.falls}`); assert.equal(g.u.hp, g.u.maxHp); assert.ok(g.u.z < -3.2 && g.us.feet(g.u) < .2, g.told());
  } finally { g.free(); }
});
test('she throws every knife she can before she drops, and with nobody in sight she does not wait', () => {
  const g = raid(stones(4), [['guard', 0, -5]]); try {
    g.us.home[0].hp = g.us.home[0].maxHp = 50; assert.ok(g.step(3600, () => g.u.mem.step === 'top'), g.told()); assert.ok(g.step(1500, () => g.u.mem.step === 'drop'), g.told()); assert.equal(g.u.mem.thrown, 3); assert.equal(knives(g), 3);
  } finally { g.free(); }
  const h = raid(stones(4), []); try { assert.ok(h.step(3600, () => h.u.mem.step === 'top'), h.told()); assert.ok(h.step(240, () => h.u.mem.step === 'drop'), h.told()); assert.equal(knives(h), 0); } finally { h.free(); }
});
test('a hit in mid air, or losing her nerve, leaves nobody hanging', () => {
  for (const what of ['hit', 'nerve']) {
    const g = raid(stones(4)); try {
      assert.ok(g.step(4200, () => g.u.mem.step === 'drop'), g.told()); g.step(10); if (what === 'hit') g.us.topple(g.u, 'Test', null); else g.us.retreat(g.u);
      g.step(120); assert.ok(!g.u.mem.ride && g.us.feet(g.u) < .6, `${what}: ${g.told()}`); g.step(300); assert.ok(g.u.mem.step !== 'drop');
    } finally { g.free(); }
  }
});
test('she takes the way in farther along rather than a wall she would have to climb back down', () => {
  const g = raid([...stones(6), ...stones(3, -3.36).filter(([, x]) => x > 1)], [FAR], [-1.5, 9]); try { assert.ok(g.step(4200, () => g.falls.length === 2), g.told()); assert.ok(g.u.x > .4, g.told()); } finally { g.free(); }
});
const gated = () => { const row = (h: number) => Array.from({ length: 13 }, (_, i) => ['stone', -3.12 + i * .52, -2.4, 90] as Put).filter(([, x]) => Math.abs(x) > 1.2); return [['gate', 0, -2.4], ...Array.from({ length: 4 }, (_, h) => row(h)).flat()] as Put[]; };
test('down inside she opens the gate for the others, and leaves it alone when nobody is waiting', () => {
  for (const many of [3, 0]) {
    const g = raid(gated(), [], [-2.5, 9]); try {
      const gate = g.s.bodies.find(b => b.kind === 'gate'); assert.ok(gate, 'a gate'); for (let i = 0; i < many; i++) { const o = g.us.recruit('bowman', i - 1, 8.5); o.hp = o.maxHp = 9; }
      const open = g.step(4200, () => g.s.gateOpen(gate!.id) > .9); assert.equal(open, many > 0, g.told()); if (many) { assert.equal(g.u.mem.opened, 1); assert.ok(g.step(1500, () => g.us.list.some(o => o.type === 'bowman' && o.z < -2.8) || g.s.result), g.told()); } else assert.ok(g.falls.length, g.told());
    } finally { g.free(); }
  }
});
