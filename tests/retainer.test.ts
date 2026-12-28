import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { plan } from '../src/sim/layout.ts';
import { type Piece, type Blueprint, suspensionError } from '../src/sim/model.ts';
import { SETTLE, tickOf, type SimEvent } from '../src/sim/tune.ts';
import { dist } from '../src/sim/math.ts';
import { hungPiece, retainerFor } from '../src/sim/suspension.ts';
import { SIEGE0, readDesign, siegeScenario } from '../src/game/siege.ts';
import { place, removePiece, suspensionPreview } from '../src/game/editing.ts';
import { hangRig, snapBraces } from '../src/game/swing.ts';

const siege = { ...SIEGE0, people: { ...SIEGE0.people, footman: 11 }, bell: true, engines: [], duration: 23 };
const sc = siegeScenario(siege);
const empty = plan(sc, []);
const posts: Piece[] = [-2.5, 2.5].map((x, i) => ({
  id: 'post-' + (i + 1),
  kind: 'post',
  postHeight: 4.8,
  x,
  y: 2.4,
  z: 1.5,
  yaw: 0,
}));
const initial = place(suspensionPreview(posts, empty, sc), sc)(empty);
const load = hungPiece('beam-1', 'beam', posts[0], posts[1], 62, 0.94, sc.terrain);
function yard(foot: 'rope' | 'iron') {
  const g = hangRig(load, initial, sc);
  assert.equal(g[0].error, null);
  const hung = place(g, sc, foot)(initial);
  return place(snapBraces(posts[0], posts[1], hung, sc), sc)(hung);
}
const read = (b: Blueprint) => readDesign({ ...b, siege, mode: 'sandbox' }, siege).bp;

test('a hand-built swing includes one real rear post or reuses a selected one, with a separate rope control', () => {
  const bp = read(yard('iron'));
  assert.equal(bp.pieces.length, 6);
  const p = bp.pieces.find((q) => q.sling)!;
  assert.equal(p.sling?.rear, 'post-3');
  assert.equal(bp.fastenings.find((f) => f.a === 'post-3')?.kind, 'iron');
  assert.equal(bp.fastenings.find((f) => f.a === p.id)?.kind, 'rope');
  const without = removePiece(p.id, sc)(bp);
  const reused = hangRig(load, without, sc, 'post-3');
  assert.equal(reused.length, 1);
  assert.equal(reused[0].error, null);
  assert.equal(reused[0].piece?.sling?.rear, 'post-3');
  assert.match(hangRig(load, initial, sc, 'post-1')[0].error!, /separate/);
  assert.match(suspensionError(bp.pieces.map((q) => (q.id === 'post-3' ? { ...q, z: 0 } : q)))!, /behind/);
  const removed = removePiece('post-3', sc)(bp);
  assert.ok(!removed.pieces.some((q) => q.sling));
  assert.ok(!removed.fastenings.some((f) => f.a === p.id));
});

test('the loaded post flexes before release and survives saving without turning into rubble', (t) => {
  const bp = yard('iron'),
    sim = new Simulation(RAPIER, bp, sc);
  t.after(() => sim.free());
  const post = sim.body('post-3')!,
    log = sim.body('beam-1')!;
  const catchLine = sim.links.find((l) => l.retainer)!;
  assert.equal(catchLine.a, post);
  assert.equal(catchLine.b, log);
  assert.equal(catchLine.retainer!.supports.length, 3);
  assert.equal(
    catchLine.retainer!.length,
    retainerFor(
      bp.pieces.find((p) => p.sling)!,
      bp.pieces,
      sc.terrain,
    ).length,
  );
  for (let i = 0; i < SETTLE; i++) sim.step();
  assert.ok(dist(sim.pos(post), post.home) > 0.02);
  assert.ok(dist(sim.pos(log), log.home) > 0.04);
  assert.ok(sim.flex(catchLine) > 0);
  assert.ok(!sim.drain().events.some((e) => e.type === 'shift' && [log.id, post.id].includes(e.id)));
  const restored = read({ ...bp, ...sim.survey() });
  assert.equal(restored.pieces.find((p) => p.sling)?.sling?.rear, post.id);
  assert.equal(restored.fastenings.length, bp.fastenings.length);
  sim.damage(post, 2, 'test', 'Split');
  assert.ok(!sim.links.some((l) => l.retainer));
  assert.ok(!sim.survey().pieces.some((p) => p.sling));
  for (let i = 0; i < 320; i++) sim.step();
  const releases = sim.drain().events.filter((e) => e.type === 'release' && e.id === log.id);
  assert.equal(releases.length, 1);
  assert.match(releases[0].inferred!, /before the trigger/);
});

test('changing only the rear fastening changes release from a trip to a repeatable early failure', () => {
  function run(tie: 'iron' | 'rope') {
    const sim = new Simulation(RAPIER, yard(tie), sc);
    const events: SimEvent[] = [];
    try {
      for (let i = 0; i < tickOf(18); i++) {
        sim.step();
        events.push(...sim.drain().events);
      }
      return events.filter((e) => e.type === 'release' && e.id === 'beam-1').map(({ tick, inferred }) => ({ tick, inferred }));
    } finally {
      sim.free();
    }
  }
  const weak = run('rope'),
    strong = run('iron');
  assert.equal(weak.length, 1);
  assert.equal(strong.length, 1);
  assert.ok(weak[0].tick < SETTLE && strong[0].tick > SETTLE);
  assert.match(weak[0].inferred!, /before the trigger/);
  assert.match(strong[0].inferred!, /wire/);
  assert.deepEqual(run('rope'), weak);
});
