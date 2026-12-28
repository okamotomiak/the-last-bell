import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, D, Simulation, yard } from './people.lab.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { plan } from '../src/sim/layout.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { ANIM, HZ, type AgentNote, type SimEvent } from '../src/sim/tune.ts';
import { hash } from '../src/sim/math.ts';

function pass() {
  const s = siegeScenario({
    ...SIEGE0, engines: [], people: { ...SIEGE0.people, footman: 12 }, duration: 40,
    bell: true, shape: 'custom', rocks: [-1, 1].map(i => ({ c: [i*6.375, 1.45, -1.25], h: [4.75, 1.45, 5.25] })),
  });
  // Keep the approach and retreat distances fixed for this seeded morale sequence.
  s.entry = SCENARIOS.sandbox.entry;
  s.yard = SCENARIOS.sandbox.yard;
  const b = plan(s, [
    ['post', 1.335, 1.5], ['plank', .635, 1.5], ['stone', .555, 1.5],
    ['post', -1.335, .25], ['plank', -.635, .25], ['stone', -.555, .25],
  ], 'rope', [['archer',-2.125,-4], ['archer',2.125,-4], ['archer',-2.125,-2.7]]);
  for (const f of b.fastenings) {
    if (f.b === 'ground') f.kind = 'iron';
    else f.rig = { mode: 'wire', dx: -b.pieces.find(p => p.id === f.a)!.x, dz: -.5, threshold: 150 };
  }
  const sim = new Simulation(RAPIER, { ...b, seed: b.seed + 13 }, s); // a throw where somebody comes back to the attack
  const notes: AgentNote[] = [], events: SimEvent[] = [];
  let braced = false;
  try {
    while (!sim.result && sim.tick < 2600) {
      sim.step();
      const d = sim.drain();
      notes.push(...d.notes);
      events.push(...d.events);
      braced ||= sim.units.raiders.some(u => u.state === 'hesitate' && u.pose === ANIM.cower);
    }
    return { result: sim.result, notes, events, braced };
  } finally { sim.free(); }
}

test('the same pass produces a reproducible mix of responses, including a return to the attack', () => {
  const a = pass();
  assert.deepEqual(a, pass());
  assert.ok(a.result && a.braced);
  assert.equal(a.events.filter(e => e.type === 'release').length, 2);
  const regroup = a.notes.filter(n => n.state === 'regroup');
  assert.ok(regroup.some(r => a.notes.some(n => n.id === r.id && n.tick > r.tick && n.state === 'seek')));
  assert.ok(a.notes.some(n => n.reason === 'Scared, but pressing on'));
  const fleeing = a.events.filter(e => e.type === 'retreat');
  assert.ok(new Set(fleeing.map(e => e.tick)).size > 1);
  assert.equal(new Set(fleeing.map(e => e.id)).size, fleeing.length);
});

test('knocking down a fleeing raider at the bell cannot restart capture or double-count the rout', t => {
  const sim = new Simulation(RAPIER, D('timber', []), yard([]));
  t.after(() => sim.free());
  const u = sim.units.recruit('footman', 0, -6.1);
  for (let i = 0; i < 102; i++) sim.step();
  sim.drain();
  sim.units.scare(sim.units.at(u), .1, 10);
  for (let i = 0; i < HZ && u.state !== 'retreat'; i++) sim.step();
  assert.equal(u.state, 'retreat');
  assert.equal(u.cap, 0);
  assert.equal(sim.drain().events.filter(e => e.type === 'retreat').length, 1);
  sim.units.topple(u, 'Tripped on the way out', null);
  for (let i = 0; i < 5 * HZ; i++) sim.step();
  const e = sim.drain().events;
  assert.ok(e.some(x => x.type === 'recover'));
  assert.equal(e.some(x => x.type === 'retreat' || x.type === 'capture-start'), false);
  assert.equal(u.state, 'retreat');
});

test('a moving ally can rally a soldier, but a second shock can still drive him off', t => {
  const sim = new Simulation(RAPIER, D('timber', []), yard([]));
  t.after(() => sim.free());
  const u = sim.units.recruit('footman', 0, 4);
  sim.units.recruit('footman', 2, 4);
  for (let i = 0; i < 102; i++) sim.step();
  const amount = (1.44 - .4 * (.5 - hash(u.seed, 64))) * u.nerve;
  sim.units.scare(sim.units.at(u), .1, amount);
  for (let i = 0; i < 3 * HZ; i++) sim.step();
  const {notes} = sim.drain();
  assert.ok(notes.some(n => n.id === u.id && n.state === 'regroup'));
  assert.ok(notes.some(n => n.id === u.id && n.reason === 'Back with the others'));
  assert.notEqual(u.state, 'retreat');
  sim.units.scare(sim.units.at(u), .1, amount);
  for (let i = 0; i < HZ; i++) sim.step();
  assert.equal(u.state, 'retreat');
});

test('the largest fright is the one told, and one that has worn off gives way to a new one', t => {
  const sim = new Simulation(RAPIER, D('timber', []), yard([])); t.after(() => sim.free());
  const u = sim.units.recruit('footman', 0, 4), scare = (n: number, why: 'fire' | 'arrows' | 'engine') => sim.units.scare(sim.units.at(u), .1, n, why);
  scare(.6, 'fire'); scare(.2, 'arrows'); assert.equal(u.dread, 'fire'); assert.ok(Math.abs(u.stress - .8) < 1e-9);
  scare(.5, 'arrows'); assert.equal(u.dread, 'arrows');
  sim.drain(); sim.step(); assert.equal(sim.drain().moods.find(m => m.id === u.id)?.why, 'arrows');
  u.stress = .1; scare(.2, 'engine'); assert.equal(u.dread, 'engine');
});
