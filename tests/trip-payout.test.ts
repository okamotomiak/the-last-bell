import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { plan } from '../src/sim/layout.ts';
import { parseBlueprint, type Blueprint, type Fastening } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SETTLE, ropeKey } from '../src/sim/tune.ts';
import { connect, drawWire, setLine } from '../src/game/ropeEditor.ts';
import { addBuilt, newRecording, ropeVersions, rigAt } from '../src/game/recording.ts';

const site = { ...SCENARIOS.sandbox, terrain: [], engines: [], groups: [], impacts: [], objective: false, repel: false };
function hanging(payout = 1, count = 2) {
  const bp = plan(site, [], null);
  const host = { kind: 'post' as const, id: 'post-1', x: 0, y: 2.4, z: 0, yaw: 0, tree: true as const };
  const deck = { kind: 'plank' as const, id: 'plank-1', x: 0, y: 3, z: 1, yaw: 0 };
  bp.pieces = [host, deck];
  for (let i = 0; i < count; i++) {
    const k = connect(bp, { id: host.id, point: [0, 2, 0.2] }, { id: deck.id, point: [i ? 1 : -1, 0, 0] });
    const wired = drawWire(host, k, [-2, 0, 2], [2, 0, 2]);
    wired.rig!.payout = payout;
    bp.fastenings.push(wired);
  }
  return bp;
}
function run(t: TestContext, bp: Blueprint) {
  const s = new Simulation(RAPIER, bp, site);
  t.after(() => s.free());
  return s;
}
function step(s: Simulation, n: number) {
  for (let i = 0; i < n; i++) s.step();
}
function from(bp: Blueprint, f: Fastening) {
  return parseBlueprint({ ...bp, fastenings: [f] }, { [site.id]: site });
}

test('the finite wire pays out a real reserve only on crossing and one segment can open two separate lines', (t) => {
  const bp = hanging(),
    original = structuredClone(bp),
    s = run(t, bp);
  step(s, SETTLE + 2);
  const links = s.links.filter((l) => l.cable);
  const old = links.map((l) => l.cable!.length);
  assert.equal(links.length, 2);
  s.units.recruit('footman', 3, 2);
  step(s, 1);
  assert.deepEqual(
    links.map((l) => l.cable!.length),
    old,
  );
  s.units.recruit('footman', 0, 2);
  step(s, 2);
  assert.deepEqual(
    links.map((l) => l.cable!.length),
    old.map((a) => a + 1),
  );
  assert.ok(links.every((l) => s.links.includes(l) && l.joint?.isValid()));
  assert.equal(s.rigging.cutWire(links[0].id), false);
  step(s, 100);
  const out = s.drain();
  const events = out.events.filter((e) => e.type === 'order' && e.rope === 'paid' && e.tie);
  assert.equal(events.length, 2);
  assert.equal(out.events.filter((e) => e.type === 'release' && links.some((l) => l.id === e.tie)).length, 0);
  assert.deepEqual(bp, original);
  assert.ok(s.survey('live').fastenings.every((f) => !f.rig && f.cable?.slack === 1));
  const r = newRecording(1, bp, site);
  addBuilt(r, out.built);
  const tick = events[0].tick;
  const versions = ropeVersions(r.blueprint, r.cableEdits);
  assert.equal(versions.filter((v) => v.until === tick && v.f.rig?.wire).length, 2);
  assert.equal(versions.filter((v) => v.from === tick && !v.f.rig && v.f.cable?.slack === 1).length, 2);
  assert.equal(rigAt(r.blueprint.fastenings[0], events, tick - 1)?.payout, 1);
  assert.equal(rigAt(r.blueprint.fastenings[0], events, tick), undefined);
});
test('paying out different amounts leads to different travel and an untripped cable holds', (t) => {
  const landed = [0, 0.5, 1.5, 3].map((pay) => {
    const bp = hanging(pay || 1),
      s = run(t, bp);
    step(s, SETTLE + 3);
    const body = s.body('plank-1')!;
    const y = s.pos(body)[1];
    if (pay) assert.ok(s.rigging.cutWire(bp.fastenings[0].id));
    assert.equal(s.pos(body)[1], y);
    let low = y;
    for (let i = 0; i < 140 && !body.gone; i++) {
      s.step();
      if (!body.gone) low = Math.min(low, s.pos(body)[1]);
    }
    return low;
  });
  assert.ok(
    landed[0] > landed[1] + 0.25 && landed[1] > landed[2] + 0.5 && landed[2] > landed[3] + 0.5,
    JSON.stringify(landed),
  );
});
test('payout preserves a shared-length pulley constraint and wakes a sleeping end', (t) => {
  const bp = hanging(2, 1);
  bp.pieces.push({ kind: 'stone', id: 'stone-1', x: -1.3, y: 0.25, z: 0.8, yaw: 0 });
  const line = bp.fastenings[0];
  line.b = 'stone-1';
  line.cable!.via = { id: 'plank-1', point: [0, 0, 0] };
  line.cable!.b = [0, 0, 0];
  const s = run(t, bp);
  const l = s.links.find((l) => l.cable)!;
  const length = l.cable!.length;
  s.body('stone-1')!.rb.sleep();
  assert.ok(s.rigging.cutWire(line.id));
  assert.equal(l.cable!.length, length + 2);
  assert.ok(l.cable!.via && !l.joint && !s.body('stone-1')!.rb.isSleeping());
  step(s, 60);
  assert.ok(s.links.includes(l));
});
test('a linked wire, its reserve and editing identity survive parsing and reject invalid settings', () => {
  const bp = hanging(2);
  const [f] = bp.fastenings;
  const parsed = from(bp, f);
  assert.equal(ropeKey(parsed.fastenings[0]), ropeKey(f));
  for (const payout of [0, NaN, Infinity, -1, 7]) {
    const bad = { ...f, rig: { ...f.rig!, payout } };
    assert.throws(() => from(bp, bad), /payout/);
    assert.equal(typeof setLine(bp, site, bad), 'string');
  }
  assert.throws(() => from(bp, { ...f, cable: undefined }), /payout/);
  assert.throws(() => from(bp, { ...f, cable: { ...f.cable!, slack: 4.5 } }), /payout/);
  assert.notEqual(ropeKey(f), ropeKey({ ...f, rig: { ...f.rig!, payout: 0.2 } }));
});

test('off-seat spent pieces are salvage between waves, not restored with an open line', (t) => {
  const bp = hanging(1.5),
    s = run(t, bp);
  step(s, SETTLE);
  const line = bp.fastenings[0].id;
  assert.ok(s.rigging.cutWire(line));
  step(s, 80);
  const snapshot = s.survey();
  assert.ok(!snapshot.pieces.some((p) => p.id === 'plank-1'));
  assert.equal(snapshot.rubble.length, 1);
  assert.equal(snapshot.fastenings.length, 0);
  assert.ok(Math.abs(snapshot.rubble[0].p[1] - s.pos(s.body('plank-1')!)[1]) < 0.001);
  assert.ok(s.survey('record').fastenings.every((f) => !f.rig && f.cable?.slack === 1.5));
  assert.equal(s.rigging.cutWire(line), false);
});
