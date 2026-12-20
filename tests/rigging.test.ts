import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { plan } from '../src/sim/layout.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { parseBlueprint, type Rig } from '../src/sim/model.ts';
import { testBuild } from '../src/sim/stress.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';

const s = { ...SCENARIOS.sandbox, engines: [], groups: [], impacts: [], repel: false, objective: false };
const rig: Rig = { mode: 'cord', dx: -0.5, dz: -1.25, threshold: 150, lift: 'gate-1', weight: 'stone-1' };
const yard = (options: Partial<Rig> = {}) => {
  const bp = plan(
    s,
    [
      ['post', -0.72, 0],
      ['plank', 0, 0],
      ['stone', 0.18, 0],
      ['gate', 3, 0],
    ],
    'rope',
    [
      ['guard', -4, -2],
      ['mason', -6, -3],
    ],
  );
  bp.fastenings[0].kind = 'iron';
  bp.fastenings[1].rig = { ...rig, ...options };
  return bp;
};
const cmd = { type: 'rope', id: 'f-2', action: 'cut' } as const;
const advance = (sim: Simulation, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
};
function start(t: TestContext, bp = yard()) {
  const sim = new Simulation(RAPIER, bp, s);
  t.after(() => sim.free());
  advance(sim, 100);
  return sim;
}
test('a guard must reach and cut the right cord before the deck falls. The falling stone then raises the gate', (t) => {
  const sim = start(t);
  sim.command(cmd);
  sim.command(cmd);
  advance(sim, 50);
  assert.ok(sim.links.some((l) => l.id === cmd.id));
  assert.equal(sim.gateOpen('gate-1'), 0);
  advance(sim, 330);
  const events = sim.drain().events;
  const cut = events.find((e) => e.rope === 'cutting')!,
    drop = events.find((e) => e.tie === cmd.id && e.type === 'release')!,
    lift = events.find((e) => e.type === 'gate')!;
  assert.equal(cut.other, 'guard-1');
  assert.ok(drop.tick - cut.tick >= 49);
  assert.ok(lift.tick > drop.tick);
  assert.equal(sim.gateOpen('gate-1'), 1);
  assert.equal(events.filter((e) => e.rope === 'walking').length, 1);
  assert.ok(sim.links.some((l) => l.id === 'f-1'));
  assert.ok(!sim.survey().fastenings.some((f) => f.id === cmd.id));
});
test('a lever can be cancelled, unreachable operators cannot remotely release, and a weight that stays put cannot lift', (t) => {
  const bp = yard({ mode: 'lever' });
  bp.pieces[2].x = 5;
  bp.pieces[2].y = 0.25;
  const sim = start(t, bp);
  sim.command(cmd);
  advance(sim, 20);
  sim.command({ ...cmd, action: 'cancel' });
  advance(sim, 160);
  assert.ok(sim.links.some((l) => l.id === cmd.id));
  sim.command(cmd);
  advance(sim, 290);
  assert.ok(sim.drain().events.some((e) => e.rope === 'pulling'));
  assert.equal(sim.gateOpen('gate-1'), 0);
  const other = start(t, { ...bp, units: [] });
  other.command(cmd);
  advance(other, 200);
  assert.ok(other.drain().events.some((e) => e.type === 'refused'));
  assert.ok(other.links.some((l) => l.id === cmd.id));
});
test('a tripwire reacts only to raiders, a plate totals those standing on it', (t) => {
  for (const mode of ['wire', 'plate'] as const) {
    const sim = start(t, yard({ mode, dx: 0.72, dz: 3 }));
    advance(sim, 5);
    assert.ok(sim.links.some((l) => l.id === cmd.id));
    sim.units.recruit('footman', -0.25, 3);
    advance(sim, 2);
    if (mode === 'plate') {
      assert.ok(sim.links.some((l) => l.id === cmd.id));
      sim.units.recruit('footman', 0.55, 3);
      advance(sim, 3);
    }
    const event = sim.drain().events.find((e) => e.tie === cmd.id && e.type === 'release');
    assert.match(event?.inferred ?? '', mode === 'wire' ? /wire/ : /plate/);
  }
});
test('a weak link releases under its chosen bending load and fire severs an armed line', (t) => {
  for (const mode of ['weak', 'lever'] as const) {
    const sim = start(t, yard({ mode, threshold: 20 }));
    if (mode === 'lever') sim.body('post-1')!.fire = 1;
    advance(sim, 140);
    assert.match(
      sim.drain().events.find((e) => e.tie === cmd.id && e.type === 'release')?.inferred ?? '',
      mode === 'weak' ? /20%/ : /burned/,
    );
  }
});
test('only a mason can reinforce an accessible rope and the bonus cannot stack', (t) => {
  const bp = plan(s, [['post', 0, 0]], 'rope', [
    ['guard', 1, -1],
    ['mason', -2, -1],
  ]);
  const sim = start(t, bp),
    l = sim.links.find((l) => l.id === 'f-1')!,
    base = l.limit;
  for (let i = 0; i < 2; i++) {
    sim.command({ type: 'rope', id: l.id, action: 'reinforce' });
    advance(sim, 340);
  }
  const events = sim.drain().events;
  assert.equal(events.find((e) => e.rope === 'reinforced')?.other, 'mason-1', JSON.stringify(events));
  assert.equal(l.limit, base * 1.5);
});
test('a real settling preview reports the weak joint without touching the build. Release settings round-trip', () => {
  const bp = yard(),
    raw = JSON.stringify(bp),
    r = testBuild(RAPIER, bp, s);
  assert.equal(JSON.stringify(bp), raw);
  assert.ok(r.ties.get('f-2')! > 0.35);
  assert.ok(r.ties.get('f-2')! < 0.6);
  assert.deepEqual(parseBlueprint(JSON.parse(raw), SCENARIOS).fastenings[1].rig, rig);
  bp.pieces[0].x = -1.1;
  bp.pieces[2].x = 0.65;
  bp.fastenings[0].kind = 'rope';
  const failed = testBuild(RAPIER, bp, s);
  assert.equal(failed.ties.get('f-1'), 1);
  assert.ok(failed.slipped.size);
});
test('Long Siege saves preserve new live settings, including threshold and position', (t) => {
  const { village, blueprint } = newVillage('normal', 43);
  const sc = longScenario(village),
    p = plan(sc, [['post', 0, 0]], 'rope');
  const sim = new Simulation(
    RAPIER,
    { ...blueprint, pieces: [...blueprint.pieces, ...p.pieces], fastenings: p.fastenings },
    sc,
  );
  t.after(() => sim.free());
  sim.command({ type: 'rig', id: 'f-1', rig: { mode: 'plate', threshold: 200, dx: 0, dz: 2 } });
  const saved = readLong({ village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() } });
  assert.equal(saved?.blueprint.fastenings.find((f) => f.id === 'f-1')?.rig?.threshold, 200);
});

test('a falling weight can lower an open gate through its ordinary mover', (t) => {
  const bp = yard({ lower: true }),
    sim = start(t, bp);
  sim.command({ type: 'gate', id: 'gate-1', open: true });
  sim.command(cmd);
  advance(sim, 142);
  assert.equal(sim.gateOpen('gate-1'), 1);
  advance(sim, 210);
  assert.equal(sim.gateOpen('gate-1'), 0);
  assert.ok(sim.drain().events.some((e) => e.pulleyOpen === false));
});
test('long siege replay reconstructs earlier rig settings before each edit', async () => {
  const { rigAt } = await import('../src/game/recording.ts');
  const f = yard().fastenings[1];
  const initial = {
    tick: 100,
    type: 'order',
    id: 'post-1',
    observed: 'Release set',
    pos: [0, 0, 0],
    contacts: [],
    previousRig: null,
  } as import('../src/sim/tune.ts').SimEvent;
  const log = [initial, { ...initial, tick: 120, previousRig: { ...rig, mode: 'wire' as const } }];
  assert.equal(rigAt(f, log, 99), undefined);
  assert.equal(rigAt(f, log, 100)?.mode, 'wire');
  assert.equal(rigAt(f, log, 120)?.mode, 'cord');
});
test('a real sandbox design retains its controls when the ground changes', async () => {
  const { fit } = await import('../src/game/siege.ts');
  const bp = yard({ mode: 'plate', threshold: 200 });
  assert.deepEqual(fit(bp, s).fastenings[1].rig, bp.fastenings[1].rig);
});
