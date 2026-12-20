import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { RAPIER } from './lab.ts';
import { addBuilt, newRecording } from '../src/game/recording.ts';
import { plan } from '../src/sim/layout.ts';
import type { Fastening, Rig } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { IDEAS, longScenario, newVillage, readLong } from '../src/sim/village.ts';

const line: Fastening = {
  id: 'rope-1', kind: 'rope', a: 'post-1', b: 'post-2',
  cable: { a: [0, .05, -.2], b: [0, .05, -.2], slack: .1 },
};
const routed: Fastening = {
  ...line, cable: { ...line.cable!, via: { id: 'post-3', point: [0, .8, .2] } },
};
const wire: Rig = { mode: 'wire', dx: 6.5, dz: 0, threshold: 150, wire: [6.5, -1, 6.5, 1] };
function villageYard(t: TestContext) {
  const { village, blueprint } = newVillage('normal', 17);
  village.known = IDEAS.map(i => i.id);
  const site = longScenario(village);
  const yard = plan(site, [['post', -2, 1], ['post', -1.6, 1], ['post', 0, 1]], 'rope', [['mason', -2, 0]]);
  const sim = new Simulation(RAPIER, { ...blueprint, pieces: [...blueprint.pieces, ...yard.pieces],
    units: [...blueprint.units, ...yard.units], fastenings: [...blueprint.fastenings, ...yard.fastenings] }, site);
  t.after(() => sim.free());
  for (let i = 0; i < 120; i++) sim.step();
  sim.drain();
  return sim;
}
function edit(sim: Simulation, before: Fastening | null, after: Fastening | null, at = sim.tick) {
  sim.command({ type: 'editRope', at, before, after });
  return sim.drain();
}

test('paused Long Siege edits and undoes one cable while preserving the joint, parallel rope and recording', t => {
  const sim = villageYard(t), rec = newRecording(1, structuredClone(sim.bp), sim.s);
  const original = sim.survey().fastenings, stock = { ...sim.realm!.s.stock };
  const parallel = { ...line, id: 'rope-2' };
  for (const f of [line, parallel]) {
    const batch = edit(sim, null, f);
    assert.ok(batch.built.length, JSON.stringify(batch.events));
    addBuilt(rec, batch.built);
  }
  (sim.realm as unknown as { wave(): void }).wave();
  const moved = edit(sim, line, routed);
  addBuilt(rec, moved.built);
  assert.deepEqual(rec.blueprint.fastenings.find(f => f.id === line.id), routed);
  assert.equal(sim.links.find(l => l.id === line.id)?.cable?.via?.body.id, 'post-3');
  assert.deepEqual(sim.realm!.s.castle?.ties.find(f => f.id === line.id), routed);
  const controlled = { ...routed, rig: wire };
  const live = sim.links.find(l => l.id === line.id);
  addBuilt(rec, edit(sim, routed, controlled).built);
  assert.equal(sim.links.find(l => l.id === line.id), live);
  const resumed = readLong(JSON.parse(JSON.stringify({ village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() } })));
  assert.deepEqual(resumed.blueprint.fastenings.find(f => f.id === line.id)?.rig, wire);
  addBuilt(rec, edit(sim, controlled, null).built);
  assert.ok(!sim.realm!.s.castle?.ties.some(f => f.id === line.id));
  assert.deepEqual(sim.survey().fastenings, [...original, parallel]);
  sim.command({ type: 'editRope', at: sim.tick, before: null, after: controlled, undo: true });
  addBuilt(rec, sim.drain().built);
  assert.deepEqual(rec.blueprint.fastenings, [...original, parallel, controlled]);
  assert.deepEqual(sim.survey().fastenings, rec.blueprint.fastenings);
  assert.deepEqual(sim.realm!.s.stock, stock);
});

test('the release of a grounded tie can be edited without rebuilding its physics joint', t => {
  const sim = villageYard(t), f = sim.bp.fastenings.find(f => f.a === line.a && f.b === 'ground')!;
  const before = sim.links.find(l => l.id === f.id), armed = { ...f, rig: wire };
  assert.ok(before);
  assert.deepEqual(edit(sim, f, armed).built[0].fastenings, [armed]);
  assert.equal(sim.links.find(l => l.id === f.id), before);
  assert.equal(edit(sim, armed, null).events.at(-1)?.type, 'refused');
  assert.equal(edit(sim, armed, f).events.at(-1)?.previousRig?.mode, 'wire');
  assert.equal(sim.links.find(l => l.id === f.id), before);
});

test('stale commands, invalid knots, unsafe wire ends and moving guide bodies leave the old rope intact', t => {
  const sim = villageYard(t);
  edit(sim, null, line);
  const old = sim.links.find(l => l.id === line.id), stock = { ...sim.realm!.s.stock };
  assert.ok(old);
  const no = (batch: ReturnType<typeof edit>) => {
    assert.equal(batch.events.at(-1)?.type, 'refused');
    assert.equal(batch.built.length, 0);
    assert.equal(sim.links.find(l => l.id === line.id), old);
    assert.deepEqual(sim.survey().fastenings.find(f => f.id === line.id), line);
    assert.deepEqual(sim.realm!.s.stock, stock);
  };
  no(edit(sim, line, routed, sim.tick - 1));
  no(edit(sim, routed, null));
  no(edit(sim, null, line));
  no(edit(sim, line, { ...line, cable: { ...line.cable!, slack: 9 } }));
  no(edit(sim, line, { ...line, rig: { ...wire, wire: [6.5, -80, 6.5, 80] } }));
  const guide = sim.body('post-3')!;
  guide.rb.setLinvel({ x: 0, y: 2, z: 0 }, true);
  no(edit(sim, line, routed));
  guide.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  guide.rb.setTranslation({ x: 0, y: 4, z: 1 }, true);
  no(edit(sim, line, routed));
});

test('a mason at work and a reinforced rope are protected from destructive edits', t => {
  const sim = villageYard(t);
  edit(sim, null, line);
  const link = sim.links.find(l => l.id === line.id)!, base = link.limit;
  sim.command({ type: 'rope', id: line.id, action: 'reinforce' });
  assert.ok(sim.drain().events.some(e => e.rope === 'walking' || e.rope === 'reinforcing'));
  assert.equal(edit(sim, line, null).events.at(-1)?.type, 'refused');
  for (let i = 0; i < 340; i++) sim.step();
  assert.equal(link.limit, base * 1.5);
  assert.equal(edit(sim, line, routed).events.at(-1)?.type, 'refused');
  assert.equal(sim.links.find(l => l.id === line.id), link);
});

test('Long Siege Rebuild remembers an unspent reserve, while autosaving does not reset the live rope', t => {
  const sim=villageYard(t);
  const armed={...line,rig:{...wire,payout:2}};
  assert.ok(edit(sim,null,armed).built.length);
  assert.ok(sim.rigging.cutWire(armed.id));
  (sim.realm as unknown as { wave(): void }).wave();
  const stored=sim.realm!.s.castle!.ties.find(f=>f.id===line.id);
  assert.equal(sim.survey().fastenings.find(f=>f.id===line.id)?.cable?.slack,2.1);
  assert.equal(sim.survey().rigMotion?.paid[0].rig.payout,2);
  assert.equal(stored?.rig?.payout,2);
  assert.equal(stored?.cable?.slack,.1);
  assert.equal(sim.survey('live').fastenings.find(f=>f.id===line.id)?.cable?.slack,2.1);
  assert.equal(sim.rigging.cutWire(armed.id),false);
});
