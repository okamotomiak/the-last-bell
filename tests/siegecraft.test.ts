// What the raiders' engines aim at: cover before walls, people before walls, and the spot where a siege tower docks. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { habit, type Blueprint, type EngineSpec, type V3 } from '../src/sim/model.ts';
import { CLEAR, DOCKED, SPARE } from '../src/sim/siegecraft.ts';
import type { Engine } from '../src/sim/engines.ts';

const spec = (type: EngineSpec['type'], x: number, z: number): EngineSpec => ({ id: `${type}-1`, type, x, z, yaw: 180, t: 0, crew: 4, aim: habit(type) });
/** A log wall with two decks of planks, a timber shield on each, an archer behind each shield, and a roof on posts further back with two guards under it. */
function castle(): Blueprint {
  const bp = D('sandbox', [...row('post', 12, -4.3, 0.775, 0), ...row('post', 12, -4.3, 0.775, -0.9), ['plank', -3, -0.45], ['plank', 3, -0.45], ['merlon', -3, -0.1], ['merlon', 3, -0.1],
    ['post', -0.9, -3.1], ['post', 0.9, -3.1], ['post', -0.9, -4.5], ['post', 0.9, -4.5]]);
  const top = bp.pieces.find(p => p.kind === 'plank')!.y + 0.08, posts = bp.pieces.find(p => p.kind === 'post')!;
  bp.pieces.push({ id: 'roof-1', kind: 'roof', x: 0, y: posts.y * 2 + 0.35, z: -3.8, yaw: 0 });
  bp.units = [{ id: 'archer-1', kind: 'archer', x: -3, y: top, z: -0.6, yaw: 0 }, { id: 'archer-2', kind: 'archer', x: 3, y: top, z: -0.6, yaw: 0 }, { id: 'guard-1', kind: 'guard', x: -0.4, y: 0, z: -3.8, yaw: 0 }, { id: 'guard-2', kind: 'guard', x: 0.4, y: 0, z: -3.8, yaw: 0 }];
  return bp;
}
const siege = (bp: Blueprint, ...engines: EngineSpec[]) => new Simulation(RAPIER, bp, { ...SCENARIOS.sandbox, groups: [{ t: 0, count: 1 }], repel: false, duration: 60, engines });
/** What it would throw at now, best first. */
const wants = (s: Simulation, id: string) => { const T = s.engines.throwing, e = s.engines.find(id)!; return T['raidTargets'](e, T.kit(e)); };
const names = (s: Simulation, id: string) => wants(s, id).map(m => m.b?.id ?? '');
const far = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const steps = (s: Simulation, n: number) => { for (let i = 0; i < n; i++) s.step(); };

test('a trebuchet takes the cover off first, then keeps to one stretch of wall', () => {
  const s = siege(castle(), spec('trebuchet', 0, 24)); steps(s, 30); const seen = names(s, 'trebuchet-1');
  assert.deepEqual(seen.slice(0, 3).sort(), ['merlon-1', 'merlon-2', 'roof-1']); assert.ok(!seen.some(n => /^(archer|guard)/.test(n)), `${seen}`);
  for (const id of ['merlon-1', 'merlon-2', 'roof-1', 'archer-1', 'archer-2']) s.remove(s.body(id)!); const wall = wants(s, 'trebuchet-1'), at = wall[0].p;
  assert.match(wall[0].b!.id, /^post/); s.remove(wall[0].b!); const next = wants(s, 'trebuchet-1')[0]; assert.ok(far(next.p, at) < 1.3, `the gap grows from there: ${far(next.p, at)}`);
  const out = s.drain().events.filter(e => /turns on the wall/.test(e.observed)); s.free(); assert.equal(out.length, 0, 'nothing is said before the first stone');
});
test('a roof far behind the wall with nobody under it is no decoy', () => {
  const bp = castle(), roof = bp.pieces.at(-1)!; for (const p of bp.pieces) if (p === roof || (p.kind === 'post' && p.z < -2)) p.z -= 3; bp.units = bp.units.slice(0, 2); bp.fastenings = [];
  const s = siege(bp, spec('trebuchet', 0, 24)); steps(s, 5); const seen = names(s, 'trebuchet-1'); s.free(); assert.ok(!seen.includes('roof-1') && seen.includes('merlon-1'), `${seen}`);
});
test('of four stones a catapult throws two at people, one at cover and one at the wall', () => {
  const s = siege(castle(), spec('catapult', 0, 14)); steps(s, 30); const e = s.engines.find('catapult-1') as Engine, kinds = [0, 1, 2, 3].map(n => { e.shots = n; return names(s, 'catapult-1')[0].split('-')[0]; }); s.free();
  assert.equal(kinds.filter(k => k === 'archer' || k === 'guard').length, 2, `${kinds}`); assert.equal(kinds.filter(k => k === 'roof' || k === 'merlon').length, 1); assert.equal(kinds.filter(k => k === 'post').length, 1);
});
test('all of them clear the place a siege tower makes for, and hold off once it is there', () => {
  const s = siege(castle(), { ...spec('tower', -3, 12) }, spec('catapult', 4, 14), spec('trebuchet', 0, 24), spec('ballista', 5, 14)); let c = s.engines.find('tower-1')!.course;
  for (let i = 0; i < 400 && c?.phase !== 'go'; i++) { s.step(); c = s.engines.find('tower-1')!.course; } assert.equal(c!.phase, 'go'); const to = c!.to; assert.ok(far(to, [-3, 0, 0]) < CLEAR, `${to}`);
  const cat = s.engines.find('catapult-1') as Engine; const first = [0, 1, 2, 3].map(n => { cat.shots = n; return wants(s, 'catapult-1')[0]; }).filter(m => !/^post/.test(m.b!.id)); assert.equal(first.length, 3); for (const m of first) assert.ok(far(m.p, to) < CLEAR, `catapult at ${m.b!.id}`);
  assert.equal(names(s, 'ballista-1')[0], 'archer-1'); assert.equal(names(s, 'trebuchet-1')[0], 'merlon-1');
  for (const m of wants(s, 'trebuchet-1')) if (/^post/.test(m.b!.id)) assert.ok(far(m.p, to) > SPARE, `${m.b!.id} is the wall the tower needs`);
  c!.left = 1; for (const n of [0, 1, 2, 3]) { cat.shots = n; assert.ok(far(wants(s, 'catapult-1')[0].p, to) >= DOCKED, 'not on their own heads'); } s.free();
});
test('a catapult holds its stone when its own people are in the fight, and then takes something else', () => {
  const s = siege(castle(), spec('catapult', 0, 14)); steps(s, 30); const T = s.engines.throwing, e = s.engines.find('catapult-1')!, K = T.kit(e);
  const p = s.units.at(s.units.find('archer-1')!); for (let i = 0; i < 3; i++) s.units.recruit('footman', p[0] + 0.4 * i - 0.4, p[2] + 0.5); steps(s, 2);
  const mark = wants(s, 'catapult-1').find(m => m.b?.id === 'archer-1')!; assert.ok(T['crowded'](e, K, mark.p)); e.avoid = mark.p; const other = T['choose'](e, K); s.free(); assert.ok(other && other.who !== 'archer-1', `${other?.who}`);
});
