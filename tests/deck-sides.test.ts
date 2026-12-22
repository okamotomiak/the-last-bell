// Raised deck sides: a lip holds a rolling stone or log until the deck tips past where it climbs over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { openDesign } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { mirror } from '../src/game/workshopEdits.ts';
import { knotAt, parseBlueprint, pieceCost, rimError, spillAngle, type Blueprint, type Piece } from '../src/sim/model.ts';

// A deck tilted `roll` degrees on two posts, low end at -x, with a ball or log resting against that end.
function tray(roll: number, rim: Piece['rim'], load: 'ball' | 'log', r: number) {
  const half = 1.25, a = roll * Math.PI / 180;
  const deck: Piece = { id: 'plank-1', kind: 'plank', x: 0, z: 0, yaw: 0, roll, y: half * Math.sin(a) + .07 * Math.cos(a) + .02, ...(rim && { rim }) };
  const pieces: Piece[] = [deck], fastenings: any[] = [{ id: 'foot-plank-1', a: 'plank-1', b: 'ground', kind: 'iron' }];
  for (const [id, side] of [['post-1', -1], ['post-2', 1]] as const) {
    const [x, y, z] = knotAt(deck, [half - .3, -.07, side * .3]), h = +(y - .1 * Math.tan(a)).toFixed(3);
    pieces.push({ id, kind: 'post', x, y: h / 2, z, yaw: 0, cut: [.2, h, .2] });
    fastenings.push({ id: 'foot-' + id, a: id, b: 'ground', kind: 'iron' }, { id: 'prop-' + id, a: id, b: 'plank-1', kind: 'iron' });
  }
  const lip = rim?.[0] ?? 0, [x, y, z] = knotAt(deck, [-half + (lip ? .06 + (lip < r ? Math.sqrt(r * r - (r - lip) ** 2) : r) : r) + .003, .07 + r + .002, 0]);
  const bp = openDesign({ name: 'tray', workshop: true, resetAfterRaid: true, pieces, fastenings } as any);
  if (typeof bp === 'string') throw new Error(bp);
  bp.pieces.push(load === 'ball' ? { id: 'stone-1', kind: 'stone', x, y, z, yaw: 0, round: true, cut: [2 * r, 2 * r, 2 * r] } : { id: 'beam-1', kind: 'beam', x, y, z, yaw: 90, cut: [.8, 2 * r, 2 * r] });
  const d = new DesignTest(RAPIER, bp), id = bp.pieces.at(-1)!.id; d.advance(240);
  const p = d.sim.pos(d.sim.body(id)!), q = d.sim.pos(d.sim.body('plank-1')!); d.free();
  return p[1] > .25 && Math.abs(p[0] - q[0]) < 1.4;
}

test('A side holds a ball until the deck tips past the angle the panel gives', () => {
  assert.equal(Math.round(spillAngle(.2, .1)), 60);
  assert.ok(tray(44, [.1, 0, 0, 0], 'ball', .2), 'held at 44°');
  assert.ok(!tray(70, [.1, 0, 0, 0], 'ball', .2), 'spilled at 70°');
  assert.ok(!tray(14, undefined, 'ball', .2), 'an open end lets it roll');
  assert.ok(tray(74, [.2, 0, 0, 0], 'ball', .2), 'a side as tall as the ball holds it');
});
test('A side holds a log the same way', () => {
  assert.ok(tray(50, [.1, 0, 0, 0], 'log', .15));
  assert.ok(!tray(80, [.1, 0, 0, 0], 'log', .15));
});
test('Sides save, cost wood, mirror and break with the deck', () => {
  const sc = siegeScenario({ ...SIEGE0 }), deck: Piece = { id: 'plank-1', kind: 'plank', x: 0, y: .07, z: 0, yaw: 0, rim: [.15, 0, .1, .1] };
  const bp = { ...sc.starter, pieces: [deck], fastenings: [], units: [] } as Blueprint;
  assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(bp)), { [bp.scenario]: sc }).pieces[0].rim, deck.rim);
  for (const rim of [[1, 0, 0, 0], [0, 0, 0, 0], [.1, 0, 0]] as any[]) assert.ok(rimError({ kind: 'plank', rim }), String(rim));
  assert.ok(rimError({ kind: 'stone', rim: [.1, 0, 0, 0] }));
  assert.ok(pieceCost(deck) > pieceCost({ ...deck, rim: undefined }));
  assert.deepEqual(mirror(bp, ['plank-1'], 0).copy[0].rim, [0, .15, .1, .1]);
  const plan = openDesign({ name: 'one', workshop: true, resetAfterRaid: true, pieces: [deck], fastenings: [] } as any);
  if (typeof plan === 'string') throw new Error(plan);
  const d = new DesignTest(RAPIER, plan), b = d.sim.body('plank-1')!;
  assert.ok(d.sim.split(b, d.sim.pos(b), 'test', 1e6, 'test'));
  const parts = d.sim.bodies.filter(x => x.parent === 'plank-1' && x.rb);
  assert.deepEqual(parts.map(x => x.rim), [[.15, 0, .1, .1], [0, 0, .1, .1]]);
  d.free();
});
