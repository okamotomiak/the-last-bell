// Formations: the shapes, walking there together, facing one way, closing up and holding a charge. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import type { Piece, Unit, UnitKind } from '../src/sim/model.ts';
import { HZ, type Command } from '../src/sim/tune.ts';
import { wrap } from '../src/sim/math.ts';
import { SHAPES, places, spot, type Form } from '../src/sim/formations.ts';
import { braced, ranked } from '../src/sim/pikes.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';

await RAPIER.init();
const run = (s: Simulation, secs: number) => { for (let i = 0; i < secs * HZ; i++) s.step(); };
const men = (kind: UnitKind, n: number, x: number, z: number, from = 1): Unit[] => Array.from({ length: n }, (_, i) => ({ id: `${kind}-${i + from}`, kind, x: x + (i % 4) * 1.3, y: 0, z: z + Math.floor(i / 4) * 1.3, yaw: 180 }));
const yard = (units: Unit[], pieces: Piece[] = [], script?: { tick: number; cmd: Command }[]) => { const n = newVillage('normal', 5); n.blueprint.pieces.push(...pieces); n.blueprint.units = [...n.blueprint.units.filter(u => u.kind === 'villager'), ...units]; return new Simulation(RAPIER, n.blueprint, longScenario(n.village), { script }); };
const order = (s: Simulation, ids: string[], x: number, z: number, form?: Form) => s.command({ type: 'move', ids, x, y: 0, z, form });
const who = (s: Simulation, kind: string) => s.units.home.filter(u => u.type === kind);

test('every shape has a place for everyone, and no two share one', () => {
  for (const shape of SHAPES) for (let n = 1; n <= 40; n++) {
    const all = places(shape, n); assert.equal(all.length, n, `${shape} of ${n}`);
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) { const d = Math.hypot(a.left - b.left, a.ahead - b.ahead); assert.ok(d > .7, `${shape} of ${n}: ${d.toFixed(2)} m apart`); }
  }
  assert.equal(new Set(places('wall', 12).map(p => p.rank)).size, 2); assert.equal(places('wall', 12, 4).filter(p => !p.rank).length, 4);
  // a square looks out on every side, and nobody looks in
  for (const p of places('square', 12)) assert.ok(p.left * Math.sin(p.turn) + p.ahead * Math.cos(p.turn) > .5, JSON.stringify(p));
});
test('where the ground is narrow the ranks get shorter and there are more of them', () => {
  const all = places('wall', 12, 6, p => Math.abs(p.left) < 1); assert.equal(all.length, 12); assert.ok(all.every(p => Math.abs(p.left) < 1)); assert.ok(Math.max(...all.map(p => p.rank)) >= 4);
});
test('eight pikemen walk over together, form two ranks and set their pikes to the front', () => {
  const units = men('pikeman', 8, -8, -2), ids = units.map(u => u.id), s = yard(units); run(s, .5); order(s, ids, 2, 6, { shape: 'wall', yaw: 0 });
  run(s, 3); const mid = who(s, 'pikeman'), gone = mid.map(u => Math.hypot(u.home[0] - u.x, u.home[2] - u.z)); assert.ok(Math.max(...gone) - Math.min(...gone) < 3.5, `they keep together: ${gone.map(d => d.toFixed(1))}`);
  run(s, 9); const all = who(s, 'pikeman'), want = places('wall', 8).map(p => spot(p, 2, 6, 0));
  for (const [x, z] of want) assert.ok(all.some(u => Math.hypot(u.x - x, u.z - z) < .2), `nobody at ${x.toFixed(2)}, ${z.toFixed(2)}: ${all.map(u => `${u.x.toFixed(2)},${u.z.toFixed(2)}`)}`);
  for (const u of all) { assert.ok(Math.abs(wrap(u.yaw)) < .15, `${u.id} looks ${u.yaw.toFixed(2)}`); assert.ok(braced(s.units, u) && ranked(s.units, u), u.id); }
  // turned about where they stand
  order(s, ids, 2, 6, { shape: 'wall', yaw: Math.PI / 2 }); run(s, 8); for (const u of who(s, 'pikeman')) assert.ok(Math.abs(wrap(u.yaw - Math.PI / 2)) < .2, `${u.id} looks ${u.yaw.toFixed(2)}`); s.free();
});
test('bows stand behind the pikes, and guards in a wall do not run out', () => {
  const units = [...men('archer', 4, -4, 2), ...men('pikeman', 4, -4, 0), ...men('guard', 2, 4, 0)], ids = units.map(u => u.id), s = yard(units); run(s, .5); order(s, ids, 0, 5, { shape: 'wall', yaw: 0, wide: 5 }); run(s, 9);
  assert.ok(Math.min(...who(s, 'pikeman').map(u => u.z)) > Math.max(...who(s, 'archer').map(u => u.z)), 'pikes in front'); const g = who(s, 'guard')[0], home = [...g.home]; s.units.recruit('footman', g.x, g.z + 4.2).mem.hidden = 0; let far = 0; for (let i = 0; i < 2 * HZ; i++) { s.step(); far = Math.max(far, Math.hypot(g.x - home[0], g.z - home[2])); } assert.ok(far < 1.9, `${far}`); s.free();
});
test('when one falls the others close up, and a new order without a formation ends it', () => {
  const units = men('guard', 6, -3, 0), ids = units.map(u => u.id), s = yard(units); run(s, .5); order(s, ids, 0, 5, { shape: 'line', yaw: 0 }); run(s, 7); const wide = () => { const x = who(s, 'guard').filter(u => u.state !== 'down').map(u => u.x); return Math.max(...x) - Math.min(...x); }, was = wide(); assert.ok(Math.abs(was - 5.5) < .4, `${was}`);
  const fallen = who(s, 'guard').sort((a, b) => a.x - b.x)[2]; s.units.hurt(fallen, 99, 'bell', 'Test'); run(s, 5); assert.ok(Math.abs(wide() - 4.4) < .4, `${wide()}`);
  order(s, ids, -5, 2); run(s, .1); assert.equal(s.units.ranks.list.length, 0); assert.ok(who(s, 'guard').every(u => u.state === 'down' || u.mem.form == null)); s.free();
});
test('nobody is sent behind a wall, and a gap is filled in depth', () => {
  const wall: Piece[] = []; for (const side of [-1, 1]) for (let i = 0; i < 5; i++) wall.push({ id: `block-${wall.length + 1}`, kind: 'block', x: side * (1.9 + .71 + i * 1.41), y: .35, z: 5, yaw: 0 });
  const units = men('pikeman', 8, -2, 0), s = yard(units, wall); run(s, .5); order(s, units.map(u => u.id), 0, 5, { shape: 'wall', yaw: 0, wide: 8 }); run(s, 9);
  const all = who(s, 'pikeman'); assert.ok(all.every(u => u.z < 5.3), 'behind the front'); assert.ok(all.filter(u => u.z > 4.5).length <= 5); assert.ok(all.every(u => Math.hypot(u.x - u.home[0], u.z - u.home[2]) < .3), all.map(u => `${u.x.toFixed(1)},${u.z.toFixed(1)}`).join(' ')); s.free();
});
test('a wall of pikes stops a rush that a loose crowd does not', () => {
  const fight = (form: Form) => { const units = men('pikeman', 8, -2, 1), s = yard(units); run(s, .5); order(s, units.map(u => u.id), 0, 5, form); run(s, 8); for (let i = 0; i < 8; i++) s.units.recruit(i % 2 ? 'warg' : 'footman', -3 + i * .85, 15); run(s, 22); const r = [who(s, 'pikeman').reduce((n, u) => n + Math.max(0, u.state === 'down' ? 0 : u.hp), 0), s.units.raiders.filter(u => u.state !== 'down' && !u.b.gone).length]; s.free(); return r; };
  const wall = fight({ shape: 'wall', yaw: 0 }), loose = fight({ shape: 'loose', yaw: 0 }); assert.ok(wall[0] > loose[0], `health left: wall ${wall}, loose ${loose}`);
});
test('replaying the order gives the same ranks, and the way they face is kept', () => {
  const units = men('guard', 5, -3, 0), s = yard(units); run(s, 1); order(s, units.map(u => u.id), 1, 5, { shape: 'square', yaw: 1 }); run(s, 6); const script = s.drains().flatMap(o => o.commands), t = yard(units, [], script); run(t, 7);
  for (const u of who(s, 'guard')) { const v = t.units.find(u.id)!; assert.deepEqual([v.x, v.z], [u.x, u.z]); const kept = s.survey().units.find(k => k.id === u.id)!; assert.ok(Math.abs(wrap(kept.yaw * Math.PI / 180 - Number(u.mem.form))) < .01); } s.free(); t.free();
});
