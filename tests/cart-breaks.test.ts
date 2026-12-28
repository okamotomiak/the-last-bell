import assert from 'node:assert/strict';
import test from 'node:test';
import { blank, locate, stock, setPart } from '../src/game/designer.ts';
import { siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { trackLeft } from '../src/game/view/gearArt.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';

for (const flat of [true, false]) test(`a ${flat ? 'flat' : 'covered'} wheel cart breaks into planks and rolling wheels and leaves its track standing`, () => {
  const bp = blank(), p = stock(bp, 'cart');
  if (!flat) { delete p.gear!.drop; delete p.gear!.endHeight; delete p.gear!.sections; p.cut = [1.4, 1.37, .5]; }
  const put = setPart(bp, locate(bp, p, [0, 0, 0], true, true));
  if (typeof put === 'string') assert.fail(put);
  const sim = new Simulation(RAPIER, put, siegeScenario({ ...SIEGE0, engines: [], bell: true, people: { ...SIEGE0.people, footman: 0 } }));
  try {
    for (let i = 0; i < 30; i++) sim.step();
    const cart = sim.body(p.id)!, tracks = sim.cartTracks.length, at = sim.tick;
    assert.ok(sim.damage(cart, 2, 'footman-1', 'Struck'));
    const bits = sim.bodies.filter(b => !b.gone && b.parent === p.id), wheels = bits.filter(b => b.wreckPart === 'wheel');
    assert.equal(wheels.length, 4); assert.equal(bits.length, flat ? 14 : 20);
    const from = wheels.map(w => sim.pos(w)); let rolled = 0;
    for (let i = 0; i < 360; i++) { sim.step(); rolled = Math.max(rolled, ...wheels.map((w, k) => Math.hypot(sim.pos(w)[0] - from[k][0], sim.pos(w)[2] - from[k][2]))); }
    assert.ok(rolled > .25 && rolled < 8, `a wheel went ${rolled.toFixed(2)} m`);
    for (const b of bits) { const y = sim.pos(b)[1], v = b.rb.linvel(); assert.ok(y > 0 && y < 1.6, `${b.id} ended at ${y}`); assert.ok(Math.hypot(v.x, v.y, v.z) < .6, `${b.id} is still moving`); }
    assert.equal(sim.cartTracks.length, tracks);
    const out = sim.drain(), dead = out.bodies.find(b => b.id === p.id && b.died < Infinity)!, rec = { bodies: out.bodies } as never;
    assert.ok(trackLeft(rec, dead, at + 5)); assert.ok(!trackLeft(rec, dead, at - 1));
    assert.ok(!wheels.some(w => sim.split(w, sim.pos(w), 'x', 0, 'Chopped')));
  } finally { sim.free(); }
});
