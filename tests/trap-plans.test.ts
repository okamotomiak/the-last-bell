import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { WALL, ghosts, place, suspensionPreview } from '../src/game/editing.ts';
import { snapBraces } from '../src/game/swing.ts';
import { deleteTrapPlan, extractTrap, loadTrapPlans, planIssue, previewTrap, saveTrapPlan } from '../src/game/trapPlans.ts';
import { plan } from '../src/sim/layout.ts';
import { cost, parseBlueprint } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { hungPiece } from '../src/sim/suspension.ts';

const sc = { ...SCENARIOS.sandbox, groups: [], impacts: [], engines: [] };
const empty = plan(sc, []);
const spot = { x: 0, z: 1, yaw: 0 };

function swing() {
  let bp = plan(sc, [['post', -2.25, 2.5], ['post', 2.25, 2.5], ['post', 0, -2.4]], 'iron');
  for (const post of bp.pieces) Object.assign(post, { postHeight: 4.8, y: 2.4 });
  const [left, right, rear] = bp.pieces;
  const log = hungPiece('beam-1', 'beam', left, right, 62, 0.94, sc.terrain);
  log.sling!.rear = rear.id;
  bp = place(suspensionPreview([log], bp, sc), sc)(bp);
  return place(snapBraces(left, right, bp, sc), sc, 'iron')(bp);
}

function pulley() {
  const bp = plan(sc, [['post', -0.72, 0], ['plank', 0, 0], ['stone', 0.18, 0], ['gate', 3, 0]]);
  bp.fastenings[0].kind = 'iron';
  bp.fastenings[1].rig = { mode: 'cord', threshold: 150, dx: -0.5, dz: -1.25, lift: 'gate-1', weight: 'stone-1' };
  return bp;
}

test('selecting a swing or any anchor saves the same complete assembly without the yard', () => {
  const bp = swing(), price = cost(bp);
  bp.pieces.push({ ...bp.pieces[0], id: 'post-4', x: -2.65, fixed: true });
  bp.fastenings.push({ id: 'side', a: 'post-1', b: 'post-4', kind: 'iron' });
  bp.units.push({ kind: 'guard', id: 'guard-1', x: 0, y: 0, z: 0, yaw: 0 });
  bp.pieces[0].wear = 0.4;
  const saved = extractTrap(bp, 'beam-1', '  The sweep   ')!;
  assert.equal(saved.name, 'The sweep');
  assert.equal(saved.pieces.length, 6);
  assert.equal(saved.fastenings.length, 8);
  assert.equal(cost(saved), price);
  assert.ok(!('units' in saved) && !('rubble' in saved));
  assert.ok(saved.pieces.every(p => !p.fixed && !p.wear));
  for (const id of ['post-1', 'post-2', 'post-3']) assert.deepEqual(extractTrap(bp, id, saved.name), saved);
  for (const id of ['guard-1', 'post-4', 'missing']) assert.equal(extractTrap(bp, id, saved.name), null);
  assert.equal(extractTrap(bp, 'beam-1', '  '), null);
});

test('copying twice remaps posts, latch, tripwire and brace feet and charges exactly once per copy', () => {
  const saved = extractTrap(swing(), 'post-3', 'Swing')!;
  const original = structuredClone(saved);
  const first = previewTrap(saved, { x: -3.5, z: 1, yaw: 0 }, empty, sc);
  assert.equal(first.error, null);
  const second = previewTrap(saved, { x: 6, z: 1, yaw: 90 }, first.next, sc);
  assert.equal(second.error, null);
  assert.equal(cost(second.next), cost(saved) * 2);
  assert.equal(second.ghosts.length, 6);
  assert.equal(new Set(second.next.fastenings.map(f => f.id)).size, 16);
  const parsed = parseBlueprint(second.next, SCENARIOS);
  const load = parsed.pieces.find(p => p.id === 'beam-2')!;
  assert.deepEqual(load.sling, { left: 'post-4', right: 'post-5', rear: 'post-6' });
  assert.equal(load.yaw, 90);
  assert.equal(parsed.pieces.find(p => p.id === 'post-6')!.x, 1.1);
  const wire = parsed.fastenings.find(f => f.id === 'hold-beam-2')!.rig!;
  assert.equal(wire.mode, 'wire');
  assert.equal(wire.dx, saved.fastenings.find(f => f.rig)!.rig!.dz);
  assert.equal(wire.dz, 0);
  assert.deepEqual(saved, original);
});

test('the editor brush restores stacked footings, braces and a tuned pressure plate without auto-tying to the yard', () => {
  let bp = plan(sc, [['post', -2.25, 2], ['post', 2.25, 2], ['post', -2.25, 2], ['post', 2.25, 2]], 'iron');
  const [, , left, right] = bp.pieces;
  const log = hungPiece('beam-1', 'beam', left, right, 62, 0.94, sc.terrain);
  bp = place(suspensionPreview([log], bp, sc), sc)(bp);
  bp = place(snapBraces(left, right, bp, sc), sc, 'rope')(bp);
  bp.fastenings.find(f => f.rig)!.rig = { mode: 'plate', threshold: 200, dx: 0.5, dz: 3.75 };
  const saved = extractTrap(bp, 'post-1', 'Double stack')!;
  assert.equal(saved.pieces.length, 7);
  assert.deepEqual(saved, extractTrap(bp, 'brace-2', 'Double stack'));
  const yard = plan(sc, [['post', -2.65, 1]]);
  const to = { ...spot, roll: 0 };
  const brush = { tool: 'logroll', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: { ...WALL, plan: saved } } as const;
  const g = ghosts(brush, to, to, yard, sc);
  assert.equal(g[0].error, null);
  const next = place(g, sc)(yard);
  assert.equal(cost(next), cost(yard) + cost(bp));
  assert.equal(next.fastenings.length, yard.fastenings.length + bp.fastenings.length);
  assert.deepEqual(next.fastenings.find(f => f.rig)!.rig, bp.fastenings.find(f => f.rig)!.rig);
  assert.equal(next.fastenings.filter(f => f.a === 'post-1' || f.b === 'post-1').length, 1);
});

test('a copied pulley actually operates its own gate when the guard pulls the cord', t => {
  const bp = pulley();
  const saved = extractTrap(bp, 'stone-1', 'Latch')!;
  assert.deepEqual(saved, extractTrap(bp, 'gate-1', 'Latch'));
  const yard = plan(sc, [['gate', -6, 2], ['stone', -6, 4]], 'rope', [['guard', -4, -2]]);
  const copy = previewTrap(saved, { x: -0.72, z: 0, yaw: 0 }, yard, sc);
  assert.equal(copy.error, null);
  const release = copy.next.fastenings.find(f => f.rig)!;
  assert.equal(release.rig!.weight, 'stone-2');
  assert.equal(release.rig!.lift, 'gate-2');
  const sim = new Simulation(RAPIER, copy.next, sc);
  t.after(() => sim.free());
  for (let i = 0; i < 100; i++) sim.step();
  sim.command({ type: 'rope', id: release.id, action: 'cut' });
  for (let i = 0; i < 380; i++) sim.step();
  assert.equal(sim.gateOpen('gate-2'), 1);
  assert.equal(sim.gateOpen('gate-1'), 0);
});

test('placement is atomic on shortage, overlap, illegal parts, stale links and broken supports', () => {
  const saved = extractTrap(pulley(), 'plank-1', 'Gate')!;
  const occupied = plan(sc, [['post', 0, 1]]);
  const crowd = plan(sc, [], null, [['guard', 0, 1]]);
  for (const [yard, rules] of [
    [empty, { ...sc, budget: cost(saved) - 1 }],
    [empty, { ...sc, stoneSupply: 0 }],
    [empty, { ...sc, allowed: sc.allowed.filter(k => k !== 'gate') }],
    [occupied, sc], [crowd, sc],
  ] as const) {
    const result = previewTrap(saved, spot, yard, rules);
    assert.ok(result.error);
    assert.equal(result.next, yard);
    assert.ok(result.ghosts.every(g => g.error));
  }
  assert.equal(previewTrap(saved, spot, empty, { ...sc, budget: cost(saved) }).error, null);
  const other = plan(sc, [['gate', 5, 5]]);
  saved.pieces.pop();
  assert.equal(previewTrap(saved, spot, other, sc).next, other);
  const bp = swing();
  bp.pieces[2].fixed = true;
  assert.equal(extractTrap(bp, 'beam-1', 'Stolen post'), null);
});

test('ordinary traps and wall racks save without carrying adjacent wall sections', () => {
  const traps = plan(sc, [['pit', 0, 3], ['snare', -4, 2]]);
  const pit = extractTrap(traps, 'pit-1', 'Pit')!;
  assert.equal(pit.pieces.length, 1);
  assert.equal(previewTrap(pit, spot, empty, sc).error, null);
  const rack = plan(sc, [['post', -0.78, 1], ['post', 0, 1], ['post', 0.78, 1]]);
  rack.pieces.push({ id: 'logroll-1', kind: 'logroll', x: 0, z: 1.69, y: 2.95, yaw: 0, mounted: true });
  const saved = extractTrap(rack, 'logroll-1', 'Watch')!;
  assert.equal(saved.pieces.length, 3);
  assert.equal(previewTrap(saved, { ...spot, yaw: 90 }, empty, sc).error, null);
});

test('named plans persist through the shared IndexedDB store, replace by name, and delete independently', async t => {
  const values = new Map<string, unknown>();
  const db = {
    transaction() {
      const tx = {
        oncomplete: () => {},
        objectStore: () => ({
          get: (k: string) => ({ result: structuredClone(values.get(k)) }),
          put: (v: unknown, k: string) => { values.set(k, structuredClone(v)); return { result: k }; },
        }),
      };
      queueMicrotask(() => tx.oncomplete());
      return tx;
    },
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open() {
      const req = { result: db, onsuccess: () => {} };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  } });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'indexedDB', old);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  });
  const gate = extractTrap(pulley(), 'post-1', 'Gate')!;
  const long = extractTrap(swing(), 'beam-1', 'x'.repeat(52))!;
  assert.equal(long.name.length, 40);
  assert.deepEqual(await Promise.all([saveTrapPlan(gate), saveTrapPlan(long)]), [true, true]);
  assert.equal(await saveTrapPlan({ ...long, name: '  gATE ' }), true);
  const saved = await loadTrapPlans();
  assert.equal(saved.length, 2);
  assert.equal(saved[0].name, 'gATE');
  assert.equal(saved[0].pieces.length, 6);
  assert.equal(await deleteTrapPlan('Gate'), true);
  assert.deepEqual(await loadTrapPlans(), [long]);
});

test('the yard says why it will not take a plan before it is in hand', () => {
  const saved = extractTrap(swing(), 'beam-1', 'Sweep')!;
  const village = { stock: { stone: 0, wood: 0, food: 0 }, known: [] };
  assert.equal(planIssue(saved, sc), null);
  assert.equal(planIssue(saved, { ...sc, allowed: sc.allowed.filter(k => k !== 'beam') }), 'Unavailable in this yard');
  assert.match(planIssue(saved, sc, village)!, /^Needs .+ in Ideas$/);
});
