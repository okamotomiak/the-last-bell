import test from 'node:test';
import assert from 'node:assert/strict';
import { attributedInjuries, bodyChart, hitSource, injuriesAt, sourceName } from '../src/game/condition.ts';
import { humanName } from '../src/game/names.ts';
import { deeds, newRecording, tally } from '../src/game/recording.ts';
import { readScars } from '../src/sim/wounds.ts';
import { D, man, RAPIER, Simulation, yard } from './people.lab.ts';

function duel() {
  const bp = man(man(D('timber', []), 'guard', 0, 1), 'archer', 1, 2);
  const sc = yard([]);
  const sim = new Simulation(RAPIER, bp, sc, {});
  const r = newRecording(1, bp, sc);
  const guard = sim.units.find('guard-1')!, archer = sim.units.find('archer-1')!;
  const enemy = sim.units.recruit('footman', 0, 5);
  const collect = () => {
    const batch = sim.drain();
    for (const b of batch.bodies) r.bodies[b.slot] = b;
    r.events.push(...batch.events);
    r.wounds!.push(...batch.wounds);
  };
  return { sim, r, guard, archer, enemy, collect };
}

test('wounds on one limb stay grouped by attacker and survive bandaging and rewind', t => {
  const { sim, r, guard, enemy, collect } = duel();
  t.after(() => sim.free());
  const other = sim.units.recruit('footman', 1, 5);
  sim.step();
  sim.units.hurt(guard, 0.5, enemy.id, 'Cut', 'cut', 'armR');
  const first = sim.tick;
  sim.step();
  sim.units.hurt(guard, 0.5, other.id, 'Cut', 'cut', 'armR');
  collect();
  const wounds = (at: number) => attributedInjuries(r, injuriesAt(r, guard.id, at));
  const detail = (at: number) => bodyChart(wounds(at), false).rows[0].detail;
  assert.equal(detail(sim.tick), 'Deep cut from ' + humanName(enemy) + '\nDeep cut from ' + humanName(other));
  assert.equal(detail(first), 'Deep cut from ' + humanName(enemy));
  const saved = readScars(JSON.parse(JSON.stringify(sim.units.survivors().find(u => u.id === guard.id)?.wounds)))!;
  assert.equal(bodyChart([{ ...saved[0], old: true }], false).rows[0].detail, detail(first) + ' · bandaged');
  assert.equal(bodyChart([{ part: 'armR', how: 'cut', old: true }], false).rows[0].detail, 'Deep cut · bandaged');
});

test('only the final attacker gets the kill, from that tick, including across Long Siege stretches', t => {
  const { sim, r, guard, archer, enemy, collect } = duel();
  t.after(() => sim.free());
  sim.step();
  sim.units.hurt(enemy, .5, guard.id, 'Cut', 'cut');
  sim.units.topple(enemy, 'Knocked down', guard.id);
  sim.step();
  sim.units.hurt(enemy, 99, archer.id, 'Shot', 'arrow');
  sim.units.hurt(guard, 99, archer.id, 'Friendly fire', 'arrow');
  collect();
  assert.deepEqual(deeds(r, guard.id, sim.tick).downed, []);
  assert.deepEqual(deeds(r, archer.id, sim.tick - 1).downed, []);
  const result = deeds(r, archer.id, sim.tick);
  assert.deepEqual(result.downed, [enemy.id]);
  assert.deepEqual(result.own, [guard.id]);
  assert.equal(sourceName(hitSource(r, archer.id)!), humanName(archer));
  assert.deepEqual(deeds({ ...r, events: [], before: tally(r) }, archer.id, 0).downed, [enemy.id]);
});

test('animals are neutral and traps use their fitted names', t => {
  const { sim, r, guard, archer, collect } = duel();
  t.after(() => sim.free());
  sim.step();
  sim.units.hurt(guard, 99, archer.id, 'Maul');
  collect();
  const beast = r.bodies.find(b => b.id === archer.id)!;
  Object.assign(beast, { id: 'plank-7', animal: 'bear', side: undefined });
  for (const e of r.events) if (e.other === archer.id) e.other = beast.id;
  assert.equal(hitSource(r, beast.id), 'Bear 07');
  assert.deepEqual(deeds(r, beast.id, sim.tick).downed, [guard.id]);
  r.blueprint.pieces.push({id:'merlon-3',kind:'merlon',x:0,y:0,z:0,yaw:0,gear:{kind:'bow'}});
  assert.equal(hitSource(r, 'merlon-3'), 'Crossbow 03');
  assert.equal(sourceName('troll-2'), 'Troll 02');
  assert.equal(hitSource(r, 'water'), 'the moat');
  assert.equal(hitSource(r, ''), undefined);
});
