// Wargs and the moats the player digs: over one section, never over two, and nobody else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D, run, yard } from './people.lab.ts';
import { SPEC, type Blueprint, type Piece, type RaiderType } from '../src/sim/model.ts';

const across = (zs: number[]) => zs.flatMap((z, j) => [-4, -2, 0, 2, 4].map((x, i): Piece => ({ id: `moat-${j * 5 + i + 1}`, kind: 'moat', x, y: SPEC.moat.size[1] / 2, z, yaw: 0 })));
const design = (pieces: Piece[]): Blueprint => { const bp = D('timber', []); bp.pieces.push(...pieces); return bp; };
const go = (zs: number[], type: RaiderType = 'warg', count = 4, seconds = 40) => run(design(across(zs)), yard([{ t: 0, count, type }], { duration: seconds, build: { x0: -3.4, x1: 3.4, z0: -4.3, z1: 5 } }));
const leaps = (r: ReturnType<typeof run>) => r.events.filter(e => /leapt over moat/i.test(e.observed)).length, splashes = (r: ReturnType<typeof run>) => r.events.filter(e => e.type === 'splash').length;

test('wargs leap one section, stay dry and reach the bell', () => {
  const r = go([-1]); assert.ok(leaps(r) >= 1, 'nobody leapt'); assert.equal(splashes(r), 0); assert.equal(r.result!.won, false);
});
test('two rows side by side stop them', () => {
  const r = go([-1, 1]); assert.equal(leaps(r), 0); assert.equal(splashes(r), 0); assert.equal(r.result!.won, true);
});
test('two rows with ground between them take two leaps', () => {
  const r = go([-2, 3]); assert.ok(leaps(r) >= 2); assert.equal(splashes(r), 0); assert.equal(r.result!.won, false);
});
test('one that flees leaps back out', () => {
  let ran = false, back = false;
  const r = run(design(across([-1])), yard([{ t: 0, count: 1, type: 'warg' }], { duration: 40, build: { x0: -3.4, x1: 3.4, z0: -4.3, z1: 5 } }), { tune: { capture: 999 } }, sim => {
    const u = sim.units.raiders[0]; if (!u) return; if (!ran && u.z < -2.2 && !u.leap) { ran = true; sim.units.retreat(u); } if (ran && u.z > 1) back = true;
  });
  assert.ok(ran); assert.ok(back, 'it stayed inside'); assert.equal(splashes(r), 0);
});
test('brushwood comes from the side of the field when that is nearer, and never from right beside the water', () => {
  const from: number[][] = [], seen = new Set<string>(), base = yard([]), Y = { ...base.yard, z1: 30 }, entry = { ...base.entry, z0: 26, z1: 30 };
  run(design(across([-1])), yard([{ t: 0, count: 8, type: 'footman' }], { duration: 60, yard: Y, entry, build: { x0: -3.4, x1: 3.4, z0: -4.3, z1: 5 } }), {}, sim => {
    for (const u of sim.units.raiders) { const id = u.mem.bundle as string; if (id && !seen.has(id)) { seen.add(id); from.push([u.x, u.z]); } }
  });
  const side = from.filter(([x, z]) => Math.min(x - Y.x0, Y.x1 - x) < 2.2 && z < entry.z0);
  assert.ok(from.length > 0); console.log('# gathered at', from.map(p => p.map(q => q.toFixed(1)).join()).join(' ')); assert.ok(side.length > 0, 'nobody used the sides'); assert.ok(side.every(([, z]) => z > 0), 'gathered behind the moat');
});
