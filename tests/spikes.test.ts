// Iron spikes on the faces of a part. They go with it as it swings, falls and breaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { openDesign } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { brushPart, configureGear, dressStones, mirror, spikeFace } from '../src/game/workshopEdits.ts';
import { drawingSpace, isUnder, lookFrom, tip, viewpoint } from '../src/game/ui/designerSpace.ts';
import { fitGear } from '../src/sim/fittings.ts';
import { rot } from '../src/sim/math.ts';
import { knotAt, parseBlueprint, pieceCost, sizeOf, type Blueprint, type Piece, type V3 } from '../src/sim/model.ts';
import { FACES, bodySpikes, canSpike, faceNames, halfSpikes, spikeCost, spikeError, spikeSpots, stab } from '../src/sim/spikes.ts';

const LEFT = 1, RIGHT = 2, BOTTOM = 4, TOP = 8, FRONT = 32;
const part = (kind: Piece['kind'], more: Partial<Piece> = {}): Piece => ({ id: kind + '-1', kind, x: 0, y: 1, z: 0, yaw: 0, ...more });
const plan = (pieces: Piece[], fastenings: Blueprint['fastenings'] = []) => {
  const bp = openDesign({ name: 'spikes', workshop: true, resetAfterRaid: true, pieces, fastenings } as any);
  if (typeof bp === 'string') throw new Error(bp);
  return bp;
};
/** Runs the parts with one person standing in front of them, and gives the health they lost and why. */
function trial(pieces: Piece[], z: number, ticks: number, who: 'footman' | 'troll' = 'footman', fastenings: Blueprint['fastenings'] = [], heedless = false) {
  const d = new DesignTest(RAPIER, plan(pieces, fastenings)), why: string[] = [];
  d.sim.nav.heedless = heedless; // walks into the points as raiders do who find no other way
  d.sim.units.recruit(who, 0, z);
  const u = d.sim.units.list.at(-1)!;
  for (let i = 0; i < ticks; i += 30) why.push(...d.advance(30).data.events.map((e) => e.inferred ?? '').filter((s) => /spikes/.test(s)));
  const lost = u.maxHp - u.hp;
  d.free();
  return { lost, why };
}

test('Spikes save, cost iron and only fit parts with a flat or round side to hold them', () => {
  const sc = siegeScenario({ ...SIEGE0 }), log = part('beam', { y: 0.2, spikes: BOTTOM });
  const bp = { ...sc.starter, pieces: [log], fastenings: [], units: [] } as Blueprint;
  const read = (b: Blueprint) => parseBlueprint(JSON.parse(JSON.stringify(b)), { [bp.scenario]: sc });
  assert.equal(read(bp).pieces[0].spikes, BOTTOM);
  for (const spikes of [0, 64, -1, 1.5]) assert.ok(spikeError({ ...log, spikes }), String(spikes));
  assert.throws(() => read({ ...bp, pieces: [{ ...log, spikes: 64 }] }));
  assert.equal(canSpike(part('stone', { round: true })), false);
  assert.equal(canSpike(part('gate')), false);
  assert.equal(pieceCost(log) - pieceCost({ ...log, spikes: undefined }), spikeCost(log));
  assert.ok(spikeCost(part('plank', { spikes: TOP })) > spikeCost(part('plank', { spikes: RIGHT })), 'a wide face takes more iron');
});

test('Editing keeps spikes on the face they were set on', () => {
  const bp = plan([part('merlon', { cut: [1, 0.8, 0.2] }), part('stone', { x: 4 })]), ids = bp.pieces.map((p) => p.id);
  const on = spikeFace(spikeFace(bp, ids, 5, true).bp, ['merlon-1'], 0, true).bp;
  assert.deepEqual(on.pieces.map((p) => p.spikes), [LEFT | FRONT, FRONT]);
  assert.equal(mirror(on, ['merlon-1'], 0).copy[0].spikes, RIGHT | FRONT);
  assert.equal(dressStones(on, ['stone-1'], true).bp.pieces[1].spikes, undefined, 'a ball has no side for them');
  const railed = configureGear(on, on.pieces[0], fitGear('slide'));
  assert.ok(typeof railed !== 'string' && railed.pieces[0].spikes === undefined, 'a part on rails takes none');
  const off = spikeFace(on, ['stone-1'], 5, false).bp.pieces[1];
  assert.ok(!('spikes' in off));
  const brush = { stock: 'plank', yaw: 0, postHeight: 2.4, roll: 45, foot: true, spikes: { plank: TOP } } as const;
  assert.equal(brushPart(bp, brush).spikes, TOP);
  assert.equal(brushPart(bp, { ...brush, stock: 'block' }).spikes, undefined);
});

test('The side picked in each view is the one under the pointer', () => {
  const deck = part('plank', { y: 2 }), log = part('beam', { y: 2 });
  const look = (view: 'Front' | 'Top' | 'Angle', p: Piece, at: V3) => {
    const space = drawingSpace(900, 700, viewpoint(view));
    return faceNames(p)[space.faceAt(space.screen(knotAt(p, at)), p)];
  };
  assert.equal(look('Front', deck, [0, 0.06, 0.4]), 'Top');
  assert.equal(look('Front', deck, [0, -0.06, 0.4]), 'Bottom');
  assert.equal(look('Front', log, [0, 0, 0.1]), 'Front');
  assert.equal(look('Top', log, [0, 0.1, 0]), 'Top');
  assert.equal(look('Angle', deck, [0.2, 0.07, 0]), 'Top');
  assert.deepEqual(faceNames({ ...deck, yaw: 180 }), ['Right', 'Left', 'Bottom', 'Top', 'Front', 'Back']);
});

test('From under the ground a tap finds the bottom of a part that lies on it', () => {
  const under = lookFrom(viewpoint('Front'), true), space = drawingSpace(900, 700, under);
  assert.ok(isUnder(under) && !isUnder(lookFrom(under, false)));
  for (const p of [part('plank', { y: 0.07 }), part('beam', { y: 0.2, yaw: 90 }), part('stone', { y: 0.5 }), part('plank', { y: 0.07, yaw: 45 })]) {
    const pt = space.screen(knotAt(p, [0, -sizeOf(p)[1] / 2, 0]));
    assert.equal(space.hit(pt, [p]), p);
    assert.equal(faceNames(p)[space.faceAt(pt, p)], 'Bottom');
  }
  // Of two parts one on the other the lower one is nearer from here.
  const low = part('plank', { y: 0.07 }), high = { ...low, id: 'plank-2', y: 0.21 };
  assert.equal(space.hit(space.screen([0, 0, 0]), [high, low]), low);
});

test('The view goes under the ground and back, and never looks along it', () => {
  assert.ok(Math.abs(tip(0.48, 0.1) - 0.58) < 1e-9);
  assert.equal(tip(0.48, -0.4), 0.14);
  assert.equal(tip(0.48, -0.5), -0.14);
  assert.equal(tip(0.48, -9), -1.45);
  assert.equal(tip(-0.48, 0.5), 0.14);
  // A pointer still says where on the ground it is, so parts can be dragged from below.
  for (const pitch of [-1.45, -0.48, -0.14]) {
    const s = drawingSpace(900, 700, { ...viewpoint('Angle'), pitch }), at = s.world(s.screen([1, 2, -3]), 2);
    at.forEach((n, i) => assert.ok(Math.abs(n - [1, 2, -3][i]) < 1e-6));
  }
  const kept = { ...viewpoint('Angle', 3), yaw: 2, focus: [1, 0.2, 1] as V3 };
  assert.deepEqual(lookFrom(kept, true), { ...kept, pitch: -kept.pitch });
});

test('A lying log has its points where its own frame says, and a half keeps none on the torn end', () => {
  for (const yaw of [0, 90]) {
    const d = new DesignTest(RAPIER, plan([part('beam', { y: 0.2, yaw, spikes: TOP })])), b = d.sim.body('beam-1')!, q = d.sim.rotation(b);
    const spots = spikeSpots(b, b.spikes!);
    assert.ok(spots.length >= 10);
    for (const { out } of spots) assert.ok(rot(q, out)[1] > 0.6, 'every point looks up');
    d.free();
  }
  assert.equal(bodySpikes(part('post', { spikes: LEFT })), LEFT);
  const all = 63, ends = 2 * 1;
  assert.equal(halfSpikes(all, 1, [false, true]), all & ~(2 << ends));
  assert.equal(halfSpikes(LEFT, 0, [true, false]), undefined);
  const d = new DesignTest(RAPIER, plan([part('plank', { y: 0.07, spikes: LEFT | TOP })])), b = d.sim.body('plank-1')!;
  assert.ok(d.sim.split(b, d.sim.pos(b), 'test', 1e6, 'test'));
  assert.deepEqual(d.sim.bodies.filter((x) => x.parent === 'plank-1' && x.rb).map((x) => x.spikes), [LEFT | TOP, TOP]);
  d.free();
  assert.equal(FACES.length, 6);
});

test('A falling part with spikes under it is deadlier than the same part without', () => {
  assert.deepEqual([0.3, 1, 3, 6, 9].map(stab), [0, 1, 2, 4, 6]);
  const drop = (y: number, who: 'footman' | 'troll', spikes?: number) =>
    trial([part('plank', { y, z: -0.3, cut: [2.4, 0.05, 1.6], ...(spikes && { spikes }) })], 0.1, 120, who);
  for (const [y, who] of [[3.1, 'footman'], [4.5, 'troll']] as const) {
    const bare = drop(y, who), spiked = drop(y, who, BOTTOM);
    assert.equal(bare.why.length, 0);
    assert.match(spiked.why.join(), /Driven onto the spikes of Deck 01/);
    assert.ok(spiked.lost > bare.lost, `${who}: ${spiked.lost} against ${bare.lost}`);
  }
  assert.equal(drop(3.1, 'footman', TOP).why.length, 0, 'points on the far side do nothing');
});

test('Standing spikes wound a raider once and never kill him by themselves', () => {
  const wall = (z: number, n: number): [Piece, Blueprint['fastenings'][number]] => [
    part('merlon', { id: 'merlon-' + n, y: 0.6, z, cut: [1.6, 1.2, 0.2], spikes: FRONT }), { id: 'foot-' + n, a: 'merlon-' + n, b: 'ground', kind: 'iron' }];
  const walls = [wall(0, 1), wall(-2, 2)];
  const pieces = walls.map((w) => w[0]), ties = walls.map((w) => w[1]);
  assert.deepEqual(trial(pieces, 1.5, 300, 'footman', ties), { lost: 0, why: [] }, 'he sees them and goes round');
  assert.deepEqual(trial(pieces, 1.5, 300, 'footman', ties, true), { lost: 1, why: ['Caught on the spikes of Timber shield 01'] });
  const floor = trial([part('plank', { y: 0.03, cut: [6, 0.06, 1.6], spikes: TOP })], 1.8, 300, 'footman', [], true);
  assert.deepEqual(floor, { lost: 1, why: ['Stepped on the spikes of Deck 01'] });
});
