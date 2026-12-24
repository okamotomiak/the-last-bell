// How well shooters allow for somebody on the move: a guess, never the exact answer.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage } from './reinforce.lab.ts';
import { D, RAPIER, Simulation, yard } from './people.lab.ts';
import { KIT } from '../src/sim/engine-throw.ts';
import type { Blueprint } from '../src/sim/model.ts';
import type { Person } from '../src/sim/units.ts';
import { judged } from '../src/sim/shots.ts';
import { evade } from '../src/sim/saddle.ts';
import { HZ } from '../src/sim/tune.ts';

test('a bow is right about the pace on average, and the crew of a stone thrower guesses short', () => {
  const all: number[] = [], stone: number[] = []; for (let a = .05; a < 1; a += .1) for (let b = .05; b < 1; b += .1) { all.push(judged(a, b)); stone.push(judged(a, b, true)); }
  const mean = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length; assert.ok(Math.abs(mean(all) - 1) < .01 && Math.abs(mean(stone) - .5) < .01); assert.ok(Math.min(...all) < .6 && Math.max(...all) > 1.4, 'and sometimes far out'); assert.ok(Math.max(...stone) <= 1, 'never ahead of where they will be');
});
test('a rider is hard to hit at a canter and as easy as anyone when the horse stands', () => {
  const g = stage(null, [['guard', 0, 0]]); try {
    const u = g.us.recruit('mountedArcher', 0, 9), h = g.of('bayHorse')[0], man = g.us.recruit('bowman', 5, 9); assert.ok(g.step(10 * HZ, () => Math.hypot(h.vx, h.vz) > 4), g.told());
    assert.ok(evade(g.us, u) > .08 && evade(g.us, h) > .08, `${evade(g.us, u)}`); for (const o of [u, h, man]) { o.vx = 0; o.vz = 0; assert.equal(evade(g.us, o), 0); } man.vx = 5; assert.equal(evade(g.us, man), 0, 'nobody on foot');
  } finally { g.free(); }
});
test('archers in the open hit a circling rider less than half as often as a man on foot', () => {
  const rate = (kind: 'mountedArcher' | 'bowman') => {
    const g = stage(null, [['archer', 0, 0], ['archer', 1.2, 0]]); try {
      const u = g.us.recruit(kind, 0, 9); g.step(50 * HZ, () => { for (const o of g.us.list) { o.hp = o.maxHp = 1e6; o.nerve = Infinity; } return false; });
      const shot = [...g.shots.values()].filter(k => k.by.startsWith('archer')) as unknown as { end: number; hit: string | null }[], done = shot.filter(k => k.end !== Infinity); assert.ok(done.length >= 20, `${done.length} arrows`); return done.filter(k => k.hit === u.id).length / done.length;
    } finally { g.free(); }
  };
  const rider = rate('mountedArcher'), foot = rate('bowman'); assert.ok(rider < foot / 2, `${rider.toFixed(2)} against ${foot.toFixed(2)}`);
});
test('a mangonel aims behind a lone walker, and dead on at one who stands', () => {
  const plan = D('timber', []) as Blueprint; plan.pieces = [{ id: 'mangonel-1', kind: 'mangonel', x: 0, y: .45, z: -3, yaw: 0 }]; plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -4.2, yaw: 0 }];
  const s = new Simulation(RAPIER, plan, yard([], { duration: 400, units: ['guard'] })); try {
    for (let i = 0; i < 60; i++) s.step(); const u = s.units.recruit('footman', 0, 14) as Person, e = s.engines.find('mangonel-1')!; for (let i = 0; i < 40; i++) s.step(); assert.ok(u.vz < -1, `${u.vz}`);
    const T = s.engines.throwing as unknown as { homeTargets(e: unknown, K: unknown): { b: { id: string }; p: number[] }[] }, off: number[] = []; e.work = 1;
    for (let n = 0; n < 40; n++) { e.shots = n; const t = T.homeTargets(e, KIT.mangonel).find(t => t.b.id === u.id)!; off.push((t.p[2] - s.pos(u.b)[2]) / (u.b.rb.linvel().z * 1.9)); }
    assert.ok(off.every(k => k > -.01 && k < 1.01), `${off.map(k => k.toFixed(2))}`); assert.ok(new Set(off.map(k => k.toFixed(2))).size > 15, 'a new guess for every shot'); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); assert.ok(Math.abs(T.homeTargets(e, KIT.mangonel).find(t => t.b.id === u.id)!.p[2] - s.pos(u.b)[2]) < .01);
  } finally { s.free(); }
});
