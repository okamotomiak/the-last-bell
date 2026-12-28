// The example traps on the Trap designer's pages of the field guide. Each one is run the way the designer's Test button runs it,
// from several starting places, because a player never starts the raider in exactly the same spot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { cuttingList } from '../src/game/assembly.ts';
import { bench, blank, designPlan, openDesign } from '../src/game/designer.ts';
import { DesignTest, type Opponent } from '../src/game/designerTest.ts';
import { ENTRIES } from '../src/game/guide/entries.ts';
import { EXAMPLES } from '../src/game/mechanismPlans.ts';
import { purchaseOf } from '../src/game/tackles.ts';
import { previewTrap, validTrapPlan, type TrapPlan } from '../src/game/trapPlans.ts';
import { cost, runError, type Blueprint } from '../src/sim/model.ts';
import { fittings } from '../src/sim/fittings.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const read = (plan: TrapPlan): Blueprint => {
  const bp = openDesign(structuredClone(plan));
  if (typeof bp === 'string') assert.fail(plan.name + ': ' + bp);
  return bp;
};
/** What happens in a test run. A lever is pulled at the tick given. */
function trial(plan: TrapPlan, who: Opponent, x = 0, { pull, ticks = 480, z = 4.5 }: { pull?: number; ticks?: number; z?: number } = {}): SimEvent[] {
  const bp = read(plan), lever = bp.pieces.find((p) => p.gear?.kind === 'lever'), run = new DesignTest(RAPIER, bp, [x, 0, z], who), events: SimEvent[] = [];
  try {
    for (let t = 0; t < ticks; t += 6) events.push(...run.advance(6, lever && t === pull ? { kind: 'test', id: lever.id } : undefined).data.events);
  } finally {
    run.free();
  }
  return events;
}
const struck = (events: SimEvent[]) => events.filter((e) => /^(footman|troll)/.test(e.id) && ['hurt', 'fall', 'down'].includes(e.type));

test('every mechanism and every line tool has a page with an example', () => {
  const pages = ENTRIES.filter((e) => e.group === 'mechanisms').map((e) => e.id).sort();
  assert.deepEqual(pages, [...Object.keys(fittings), 'signal', 'wire', 'chain', 'pulley', 'tackle', 'hinge', 'spikes', 'sand'].sort());
  assert.deepEqual(Object.keys(EXAMPLES).sort(), pages);
  const names = Object.values(EXAMPLES).map((e) => e.plan.name);
  assert.equal(new Set(names).size, names.length);
});

for (const [id, { plan, hint }] of Object.entries(EXAMPLES)) {
  test(`${id}: ${plan.name} uses what its page is about, and can be saved, turned and built step by step`, () => {
    assert.ok(validTrapPlan(plan) && hint);
    const bp = read(plan), lines = bp.fastenings;
    assert.equal(runError(bp, bench), null);
    const has = id in fittings ? bp.pieces.some((p) => p.gear?.kind === id)
      : { signal: bp.pieces.some((p) => (p.gear?.cords?.length ?? 0) > 2), wire: lines.some((f) => f.rig?.wire), chain: lines.some((f) => f.cable?.material === 'chain'), pulley: lines.some((f) => f.cable?.via), tackle: lines.some((f) => purchaseOf(bp, f)?.name === 'Luff tackle'), hinge: lines.some((f) => f.hinge), spikes: bp.pieces.some((p) => p.spikes), sand: bp.pieces.some((p) => p.kind === 'sand') }[id];
    assert.ok(has);
    assert.ok(!bp.pieces.some((p) => p.tree));
    const saved = designPlan(bp, 'My copy');
    assert.ok(validTrapPlan(saved));
    for (const yaw of [0, 90, 180, 270]) assert.equal(previewTrap(saved, { x: 0, z: 0, yaw }, blank(), bench).error, null);

    let made = blank();
    for (const step of cuttingList(plan)) {
      assert.ok(step.targets.length && step.targets.every((at) => at.every(Number.isFinite)));
      const next = step.build(made);
      if (typeof next === 'string') assert.fail(`${step.tool} ${step.detail}: ${next}`);
      made = next;
    }
    assert.equal(cost(made), cost(bp));
    const parts = (b: Blueprint) => b.pieces.map((p) => [p.id, p.kind, ...[p.x, p.y, p.z].map((n) => n.toFixed(4)), p.yaw, p.roll ?? 0, p.cut, p.gear?.kind, p.gear?.cords, p.spikes]).sort((a, c) => String(a[0]).localeCompare(String(c[0])));
    assert.deepEqual(parts(made), parts(bp));
    const ties = (b: Blueprint) => b.fastenings.map((f) => [[f.a, f.b].sort().join(), f.kind, !!f.hinge, f.cable?.material ?? '', !!f.rig?.wire].join()).sort();
    assert.deepEqual(ties(made), ties(bp));
  });
}

for (const id of ['trip', 'plate', 'bow', 'contact', 'cart', 'slide', 'alarm', 'wire', 'chain', 'pulley', 'hinge', 'signal', 'ring', 'spikes', 'sand'])
  test(`${id}: hits whoever comes, wherever they start`, () => {
    const { plan, opponent } = EXAMPLES[id];
    for (const [x, z] of [[-0.4, 4.5], [0, 4.5], [0.4, 4.9]]) {
      const events = trial(plan, opponent, x, { z });
      assert.ok(events.some((e) => e.type === 'trap' || e.type === 'order'), `${id} never went off from ${x}`);
      // the signal page promises three things from one step, and the log may push him before the bolt comes
      assert.ok(struck(events).length, `${id} missed from ${x}`);
    }
  });

test('lever: nothing falls until it is pulled', () => {
  const { plan } = EXAMPLES.lever;
  assert.equal(struck(trial(plan, 'scout')).length, 0);
  assert.ok(struck(trial(plan, 'scout', 0, { pull: 168 })).length);
});
test('signal: one step works the log, the bell and the bow', () => {
  const events = trial(EXAMPLES.signal.plan, 'scout');
  assert.ok(events.some((e) => e.type === 'release') && events.some((e) => e.device === 'alarm') && events.some((e) => e.type === 'fired'));
});
test('alarm: a single soldier crosses in silence, a troll rings it', () => {
  assert.ok(!trial(EXAMPLES.alarm.plan, 'scout').some((e) => e.device === 'alarm'));
  assert.ok(trial(EXAMPLES.alarm.plan, 'troll').some((e) => e.device === 'alarm'));
});
test('chain: a rope in its place does not hold the stone', () => {
  const weak = structuredClone(EXAMPLES.chain.plan);
  for (const f of weak.fastenings) if (f.cable) f.cable.material = 'rope';
  const broke = (plan: TrapPlan) => trial(plan, 'scout', 0, { ticks: 90 }).some((e) => e.type === 'release');
  assert.ok(!broke(EXAMPLES.chain.plan));
  assert.ok(broke(weak), 'the page says that a rope is not enough');
});
test('spikes: the same deck does more harm with the points under it', () => {
  const { plan } = EXAMPLES.spikes, bare = structuredClone(plan);
  for (const p of bare.pieces) delete p.spikes;
  const downed = (p: TrapPlan) => struck(trial(p, 'scout')).filter((e) => e.type === 'down').length;
  assert.deepEqual([downed(plan), downed(bare)], [1, 0], 'the page says so');
});
test('sand: the stone lands in the bed and stays whole, and on bare ground it breaks', () => {
  const { plan } = EXAMPLES.sand, bare = { ...structuredClone(plan), pieces: plan.pieces.filter((p) => p.kind !== 'sand') };
  const broke = (events: SimEvent[]) => events.some((e) => e.type === 'fracture' && /^stone/.test(e.id));
  // with nobody under it, and with a raider in the way
  for (const x of [-0.4, 0, 0.4]) {
    const events = trial(plan, 'scout', x);
    assert.ok(events.some((e) => e.device === 'sand') && !broke(events), `from ${x}`);
  }
  assert.ok([-0.4, 0, 0.4].some((x) => broke(trial(bare, 'scout', x))));
});
test('ring: one cord lets go of both ends of the log', () => {
  const { plan } = EXAMPLES.ring;
  assert.equal(plan.pieces.flatMap((p) => p.gear?.cords ?? []).length, 1);
  assert.equal(trial(plan, 'scout').filter((e) => e.type === 'release').length, 1);
});
test('pitch: the oil is on the ground before the flame, and it burns people', () => {
  const events = trial(EXAMPLES.pitch.plan, 'squad', 0, { ticks: 600 }), at = (w: RegExp) => events.find((e) => w.test(e.observed))?.tick ?? Infinity;
  assert.ok(at(/spilled oil/) < at(/alight/) && at(/alight/) < Infinity);
  assert.ok(events.some((e) => /burnt/.test(e.observed)));
});
test('smoke pot, brazier and powder barrel: the stone breaks the pot, the coals land after the oil, and the blast catches the squad', () => {
  for (const x of [-0.4, 0, 0.4]) {
    assert.equal(trial(EXAMPLES.smokePot.plan, 'squad', x).filter((e) => e.cloud).length, 1);
    const oil = trial(EXAMPLES.brazier.plan, 'squad', x), at = (w: RegExp) => oil.find((e) => w.test(e.observed))?.tick ?? Infinity;
    assert.ok(at(/spilled oil/) < at(/alight/) && at(/alight/) < Infinity);
    const boom = trial(EXAMPLES.powderKeg.plan, 'squad', x), blast = boom.filter((e) => e.type === 'blast');
    assert.equal(blast.length, 1);
    assert.ok(boom.filter((e) => e.type === 'down' && e.tick >= blast[0].tick).length >= 4);
  }
});
test('water: the lever saves the fence, and without it the whole fence burns', () => {
  // they come a little to one side: how far the fire gets depends on who stands where when the bolt comes
  const caught = (pull?: number) => trial(EXAMPLES.water.plan, 'squad', -0.4, { pull, ticks: 1080 }).filter((e) => e.type === 'ignite' && /^post/.test(e.id)).length;
  assert.equal(caught(), 6);
  const events = trial(EXAMPLES.water.plan, 'squad', -0.4, { pull: 570, ticks: 1080 });
  assert.ok(events.some((e) => e.type === 'doused' && /^post/.test(e.id)));
  assert.ok(events.filter((e) => e.type === 'ignite' && /^post/.test(e.id)).length < 6);
});
test('bear and dogs: out of the pen and into the raiders', () => {
  assert.ok(trial(EXAMPLES.bear.plan, 'squad', 0, { ticks: 900 }).some((e) => e.type === 'hurt' && /^footman/.test(e.id) && /bear/i.test(e.observed)));
  assert.ok(trial(EXAMPLES.dog.plan, 'troll', 0, { ticks: 1500 }).some((e) => e.type === 'hurt' && /^troll/.test(e.id)));
});
