import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ARCH_SIZE, archPieces, cost, parseBlueprint, sizeOf, type Blueprint, type Piece } from '../src/sim/model.ts';
import { WALL, ghosts, place, spotFor, type Brush } from '../src/game/editing.ts';
import { copyBrush, chosen, group, members } from '../src/game/groups.ts';
import { snapFrame } from '../src/game/autoJoin.ts';
import { stock } from '../src/game/designer.ts';
import { preview as price } from '../src/game/preview.ts';
import { brushPart } from '../src/game/workshopEdits.ts';

const sc = { ...SCENARIOS.sandbox, terrain: [] };
const empty: Blueprint = { ...sc.starter, pieces: [], fastenings: [], units: [] };
function copy(bp: Blueprint, p = bp.pieces[0], squad: string[] = []): Brush {
  const brush = copyBrush(p, chosen({ sel: p.id, squad, bp }), bp, WALL);
  if (typeof brush === 'string') assert.fail(brush);
  return { ...brush, lift: 0, fastenWith: 'rope' };
}
function preview(bp: Blueprint, b: Brush, x: number, z = 0, scenario = sc) {
  const spot = spotFor(b, { x, y: 0, z, id: null, n: [0, 1, 0] }, bp, scenario);
  return ghosts(b, spot, spot, bp, scenario);
}
function put(bp: Blueprint, b: Brush, x: number, z = 0) {
  const g = preview(bp, b, x, z);
  assert.equal(g[0].error, null);
  return place(g, sc)(bp);
}

test('Copy keeps a custom cut and orientation, with fresh undamaged pieces on every click', () => {
  const items: Piece[] = [
    { id: 'beam-1', kind: 'beam', cut: [4.75, .25, .5], sawn: true, roll: 15, yaw: 90, x: -7, y: 1, z: 0 },
    { id: 'post-1', kind: 'post', cut: [.28, 1.35, .28], yaw: 0, x: -7, y: 1, z: 0 },
    { id: 'stone-1', kind: 'stone', cut: [.65, .65, .65], round: true, yaw: 0, x: -7, y: 1, z: 0 },
    { id: 'plank-1', kind: 'plank', cut: [2, .14, .9], rim: [.15, .15, 0, 0], pitch: 10, yaw: 0, x: -7, y: 1, z: 0 },
  ];
  for (const item of items) {
    const bp = { ...empty, pieces: [{ ...item, wear: .3 }] };
    const b = copy(bp);
    const next = put(put(bp, b, 0), b, 7);
    for (const p of next.pieces.slice(1)) {
      assert.deepEqual(sizeOf(p), sizeOf(item));
      assert.notEqual(p.cut, item.cut);
      for (const k of ['yaw', 'roll', 'pitch', 'rim', 'sawn', 'round', 'wear'] as const) assert.deepEqual(p[k], item[k]);
    }
    assert.notEqual(next.pieces[1].cut, next.pieces[2].cut);
  }
});

test('A copied group can rotate and repeat with fresh IDs, joints and no outside ties', () => {
  const bp = group(['post-1', 'beam-1'])({ ...empty, pieces: [
    { id: 'post-1', kind: 'post', x: -7, y: 1, z: 0, yaw: 0, cut: [.3, 2, .3] },
    { id: 'beam-1', kind: 'beam', x: -6, y: 2.15, z: 0, yaw: 0, cut: [2.4, .3, .3] },
    { id: 'post-2', kind: 'post', x: -5, y: 1, z: 0, yaw: 0, cut: [.3, 2, .3] },
  ], fastenings: [
    { id: 'a', kind: 'rope', a: 'beam-1', b: 'post-1' },
    { id: 'b', kind: 'rope', a: 'beam-1', b: 'post-2' },
  ] });
  const original = structuredClone(bp);
  const b = copy(bp, bp.pieces[1]);
  const tag = price(preview(bp, b, 0), bp, sc, 'rope', false);
  assert.match(tag!.detail, /2 pieces together/);
  const first = put(bp, { ...b, yaw: 90 }, 0);
  const next = put(first, b, 6);
  assert.deepEqual(bp, original);
  assert.equal(next.pieces.length, 7);
  assert.equal(next.fastenings.length, 4);
  assert.equal(new Set(next.fastenings.map(f => f.id)).size, 4);
  for (const i of [3, 5]) {
    const [post, beam] = next.pieces.slice(i);
    assert.deepEqual(members(beam.id, next), [post.id, beam.id]);
    assert.deepEqual([beam.x - post.x, beam.z - post.z], i === 3 ? [0, -1] : [1, 0]);
    assert.ok(next.fastenings.some(f => f.a === beam.id && f.b === post.id));
    assert.deepEqual(beam.cut, bp.pieces[1].cut);
    assert.equal(beam.y, 2.15);
  }
  assert.deepEqual(parseBlueprint(next, SCENARIOS).pieces, next.pieces);
  const blocked = preview(bp, b, 0, 0, { ...sc, budget: cost(bp) });
  assert.ok(blocked.every(g => g.error?.includes('budget')));
  assert.equal(place(blocked, sc)(bp), bp);
  assert.equal(place(preview(bp, b, -6), sc)(bp), bp);
});

test('Designer brush preserves scaled arch stones and deck sides', () => {
  const common = { yaw: 0, postHeight: 3, roll: 0, foot: false };
  const wedge = archPieces(0, 0, 0, 0, 1, ARCH_SIZE.width * 1.5)[0];
  const stone = brushPart(empty, { ...common, stock: 'wedge', cuts: { wedge: wedge.cut } });
  assert.ok(wedge.cut);
  assert.deepEqual(stone.cut, wedge.cut);
  const deck = brushPart(empty, { ...common, stock: 'plank', cuts: { plank: [3, .2, 1] }, rim: [0, 0, .2, .2] });
  assert.deepEqual(deck.rim, [0, 0, .2, .2]);
});

test('A multi-selection of traps gets its own group and independent triggers', () => {
  const bp = structuredClone(empty);
  for (const [i, kind] of (['trip', 'bow', 'alarm'] as const).entries()) {
    const part = stock(bp, kind);
    part.x = -8 + i * 2;
    part.y = sizeOf(part)[1] / 2;
    part.assembly = i === 2 ? 'rig-2' : 'rig-1';
    bp.pieces.push(part);
  }
  const [trip, bow, alarm] = bp.pieces;
  trip.gear!.cords = [{ to: bow.id }];
  const next = put(bp, copy(bp, trip, [trip.id, alarm.id]), 4);
  const [switchCopy, bowCopy, alarmCopy] = next.pieces.slice(3);
  assert.equal(switchCopy.gear!.cords![0].to, bowCopy.id);
  assert.equal(switchCopy.assembly, bowCopy.assembly);
  assert.equal(new Set(next.pieces.map(p => p.assembly)).size, 4);
  assert.deepEqual(members(alarmCopy.id, next), [switchCopy.id, bowCopy.id, alarmCopy.id]);
  assert.equal(trip.gear!.cords[0].to, bow.id);
});

test('Designer auto-join keeps an exact copied post height even within snapping tolerance', () => {
  const deck = { ...stock(empty, 'plank'), y: 2.0704 };
  const bp = { ...empty, pieces: [deck] };
  const post: Piece = { ...stock(bp, 'post'), cut: [.25, 2, .25], postHeight: undefined, y: 1 };
  const joined = snapFrame(bp, post, [.06, 1, 0], 2, 60, 'place');
  assert.deepEqual(joined.cut, post.cut);
});
