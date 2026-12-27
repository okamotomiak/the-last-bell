import assert from 'node:assert/strict';
import test from 'node:test';
import { D, man, RAPIER, Simulation, yard } from './people.lab.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { COMBAT, combatMood } from '../src/sim/morale.ts';
import type { Person } from '../src/sim/units.ts';

function fight() {
  const s = new Simulation(RAPIER, man(D('timber', []), 'archer', 0, -5), yard([]));
  const bow = s.units.recruit('bowman', 0, 5);
  return { s, bow, archer: s.units.home[0] };
}

test('fear takes priority over inspiration, without stacking fire or affecting zombies', () => {
  const {s, bow, archer} = fight();
  const captain = s.units.recruit('captain', 2, 5);
  const zombie = s.units.recruit('zombie', 1, 5);
  const effect = (u: Person) => s.units.combat(u);
  assert.equal(effect(captain), COMBAT.steady);
  assert.equal(effect(bow), COMBAT.inspired);
  captain.x = 6;
  assert.equal(effect(bow), COMBAT.steady);
  captain.x = 2;
  for (const state of ['retreat', 'down', 'fallen', 'recovering', 'climb'] as const) {
    captain.state = state;
    assert.equal(effect(bow), COMBAT.steady);
  }
  captain.state = 'seek';
  s.units.recruit('captain', -2, 5);
  assert.equal(effect(bow), COMBAT.inspired);
  bow.stress = bow.nerve * .25;
  assert.equal(effect(bow), COMBAT.worried);
  bow.stress = bow.nerve * .5;
  assert.equal(effect(bow), COMBAT.scared);
  bow.stress = bow.nerve * .75;
  assert.equal(effect(bow), COMBAT.terrified);
  assert.equal(combatMood(.25, true, true, true), 'terrified');
  zombie.stress = archer.stress = 200;
  assert.equal(effect(zombie), COMBAT.steady);
  assert.equal(effect(archer), COMBAT.steady, 'the castle keeps its nerve');
  s.free();
});

test('a burning pool interrupts inspiration and dousing it restores the bonus', () => {
  const s = new Simulation(RAPIER, D('timber', [['oil',0,4]]), yard([]));
  const bow = s.units.recruit('bowman', 0, 6);
  s.units.recruit('captain', 2, 6);
  const pool = s.body('oil-1')!;
  assert.equal(s.units.combat(bow), COMBAT.inspired);
  pool.fire = 1;
  s.fire.step();
  assert.equal(s.units.combat(bow), COMBAT.scared);
  pool.fire = 0;
  assert.equal(s.units.combat(bow), COMBAT.inspired);
  s.free();
});

test('the same arrow rolls produce wider misses with fear and tighter shots with a captain', () => {
  function volley(left: number, led: boolean) {
    const { s, bow, archer } = fight();
    if (led) s.units.recruit('captain', 2, 5);
    bow.stress = bow.nerve * (1 - left);
    for (let i = 1; i <= 128; i++) {
      s.tick = i;
      assert.ok(s.units.loose(bow, [0, archer.y + .15, -5], null, .031));
    }
    const angles = s.drain().shots.map(({vel}) => Math.abs(Math.atan2(vel[0], -vel[2])));
    s.free();
    return angles.reduce((x,y) => x+y, 0);
  }
  const steady = volley(1, false);
  assert.ok(steady > 0 && volley(1, true) < steady);
  assert.ok(volley(.65, false) > steady);
  assert.ok(volley(.4, false) > volley(.65, false));
  assert.ok(volley(.15, false) > volley(.4, false));
  assert.equal(volley(.4, true), volley(.4, false));
});

test('first attack can hesitate, but never indefinitely or during ordinary work', () => {
  function timing(left: number, led = false, pose: number = ANIM.strike) {
    const { s, bow } = fight();
    if (led) s.units.recruit('captain', 2, 5);
    bow.stress = bow.nerve * (1-left);
    const hits: number[] = [];
    for (let t = 0; t < HZ * 30; t++) {
      s.tick = t;
      s.units.swing(bow, 72, pose, () => hits.push(t));
    }
    s.free();
    return [hits[0], hits.length];
  }
  assert.deepEqual(timing(1), [40,25]);
  assert.deepEqual(timing(1,true), [37,26]);
  assert.deepEqual(timing(.4), [54,21]);
  assert.deepEqual(timing(.15), [62,19]);
  assert.deepEqual(timing(.15,false,ANIM.repair), timing(1));
});

test('a wound and changing morale on either side of contact never duplicate a blow', () => {
  const { s, bow, archer } = fight();
  s.units.recruit('captain', 1, 5);
  let hits = 0, starts = 0;
  for (let t = 0; t < 600; t++) {
    s.tick = t;
    bow.stress = t % 26 < 13 ? 0 : bow.nerve * .6;
    bow.grip = t % 48 < 24 ? 1.5 : 1;
    s.units.swing(bow, 72, ANIM.strike, () => { assert.equal(starts, hits + 1); hits++; }, archer);
    if (bow.mem.swing === t && bow.mem.swung === t) { assert.equal(starts, hits); starts++; }
  }
  assert.ok(hits >= 5 && hits <= 9);
  assert.ok(starts === hits || starts === hits + 1);
  s.free();
});
