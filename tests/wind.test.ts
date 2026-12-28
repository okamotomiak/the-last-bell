import assert from 'node:assert/strict';
import test from 'node:test';
import { D, RAPIER, Simulation, yard } from './people.lab.ts';
import { LASTS, REST, SPENT, WINDED, spent, tires, weary, windOf } from '../src/sim/wind.ts';
import { newRecording, windAt } from '../src/game/recording.ts';
import { newVillage, longScenario, readLong } from '../src/sim/village.ts';
import { HZ, type Tune } from '../src/sim/tune.ts';
import type { UnitKind, RaiderType } from '../src/sim/model.ts';

/** One of ours and some of theirs, who neither fight nor walk off, for as long as asked. */
function stand(kind: UnitKind, foes: [RaiderType, number][], secs: number, tune: Partial<Tune> = {}, wall = false, start = 1) {
  const bp = D('timber', wall ? [-1, 0, 1, -1, 0, 1].map(x => ['stone', x * .92, 1.2] as never) : []);
  bp.units = [{ id: `${kind}-1`, kind, x: 0, y: 0, z: 0, yaw: 0 }];
  const s = new Simulation(RAPIER, bp, yard([]), { tune }), u = s.units.home[0]; u.stamina = start;
  for (const [type, z] of foes) s.units.recruit(type, foes.length > 1 ? (z % 2) * .8 : 0, z).side;
  for (let i = 0; i < secs * HZ; i++) { for (const o of s.units.list) { o.hp = o.maxHp = 1e6; o.stress = 0; o.hold = 1e9; o.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); } s.step(); }
  return { s, u };
}

test('raiders close by tire a pikeman, more of them sooner, and nobody else is asked to pay', () => {
  const one = stand('pikeman', [['footman', 2]], 8).u.stamina, three = stand('pikeman', [['footman', 1.6], ['footman', 2], ['footman', 1.8]], 8).u.stamina;
  assert.ok(one < .85 && one > .6, `one raider leaves ${one}`); assert.ok(three < one - .15, `three leave ${three}, one ${one}`);
  assert.equal(stand('pikeman', [['footman', 12]], 4).u.stamina, 1);
  assert.equal(stand('archer', [['footman', 2]], 4).u.stamina, 1, 'shooting costs nothing');
  const { s } = stand('guard', [['footman', 1.5]], 6); assert.equal(s.units.list.find(u => u.side === 'raid')!.stamina, 1, 'raiders have their morale instead');
  assert.equal(stand('pikeman', [['footman', 2]], 8, { tiring: 0 }).u.stamina, 1);
});

test('a wall keeps them fresh, and rest away from raiders brings the wind back', () => {
  assert.equal(stand('guard', [['footman', 2.6]], 4, {}, true).u.stamina, 1);
  const back = stand('guard', [], REST / 2, {}, false, 0).u.stamina; assert.ok(Math.abs(back - .5) < .05, `half the rest gives ${back}`);
});

test('winded and spent fighters are slower and miss more, and a spent pike stops no charge', () => {
  const { s, u } = stand('pikeman', [], .2), us = s.units, fresh = us.combat(u);
  u.stamina = WINDED - .01; const winded = us.combat(u); u.stamina = SPENT - .01; const gone = us.combat(u);
  assert.ok(fresh.time < winded.time && winded.time < gone.time && fresh.hit > winded.hit && winded.hit > gone.hit);
  assert.ok(spent(us, u) && weary(us, u).open > 0); s.T.tiring = 0; assert.ok(!spent(us, u)); assert.equal(us.combat(u).time, fresh.time);
  assert.deepEqual([1, .4, .1].map(windOf), ['fresh', 'winded', 'spent']);
  assert.ok(tires({ type: 'reliefCavalry', side: 'home' })); assert.ok(tires({ type: 'knight', side: 'home' }) && !tires({ type: 'footman', side: 'raid' }) && !tires({ type: 'crossbow', side: 'home' })); assert.ok(LASTS.knight! < LASTS.pikeman!);
});

test('the recording knows it at every moment, and older recordings do not mind', () => {
  const { s, u } = stand('guard', [['footman', 1.5]], 8), out = s.drain(), { blueprint, village } = newVillage('normal', 1), r = newRecording(1, blueprint, longScenario(village));
  r.bodies.push(...out.bodies); r.winds!.push(...out.winds);
  assert.equal(windAt(r, u.b as never, 1), 1); assert.equal(windAt(r, u.b as never, 1e9), Math.round(u.stamina * 10) / 10);
  const { winds: _, ...old } = r; assert.equal(windAt(old, u.b as never, 1e9), null);
});

test('a saved Long Siege keeps how tired they are', () => {
  const { village, blueprint } = newVillage('normal', 1); blueprint.units.push({ id: 'guard-90', kind: 'guard', x: 1, y: 0, z: -3, yaw: 0, wind: .3 });
  const back = readLong(JSON.parse(JSON.stringify({ village, blueprint })));
  const s = new Simulation(RAPIER, back.blueprint, longScenario(back.village)), g = s.units.home.find(u => u.id === 'guard-90')!;
  assert.equal(g.stamina, .3); assert.equal(s.units.survivors().find(u => u.id === 'guard-90')!.wind, .3); g.stamina = 1; assert.equal(s.units.survivors().find(u => u.id === 'guard-90')!.wind, undefined);
});
