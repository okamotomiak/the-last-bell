// Each of these once broke the physics. See tune.ts for the limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER as R } from './lab.ts';
import { blank, stock } from '../src/game/designer.ts';
import { connect } from '../src/game/ropeEditor.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import type { Piece, V3 } from '../src/sim/model.ts';

/** Two posts and a beam, with the beam's underside at `h`. */
function portal(h: number, width: number, joined = true) {
  const bp = blank();
  const put = (k: 'post' | 'sawn' | 'stone' | 'block' | 'plank', y: number, cut?: V3, x = 0) => {
    const p: Piece = { ...stock(bp, k), x, y, ...(cut && { cut }) };
    if (cut) delete p.postHeight;
    bp.pieces.push(p);
    return p;
  };
  const posts = [-1, 1].map((s) => put('post', h / 2, [0.5, h, 0.5], (s * (width - 0.5)) / 2));
  for (const p of posts) bp.fastenings.push({ id: 'foot-' + p.id, kind: 'iron', a: p.id, b: 'ground' });
  const beam = put('sawn', h + 0.15, [width, 0.3, 0.3]);
  if (joined) for (const p of posts) bp.fastenings.push({ id: 'cap-' + p.id, kind: 'iron', a: p.id, b: beam.id });
  return { bp, put, beam };
}
function broken(bp: ReturnType<typeof blank>, id: string, ticks = 240) {
  const t = new DesignTest(R, bp);
  try {
    return t.advance(ticks).data.events.find((e) => (e.type === 'split' || e.type === 'fracture') && e.id === id);
  } finally {
    t.free();
  }
}

test('A stack that falls asleep still weighs on its beam, joined or loose', () => {
  for (const joined of [true, false]) {
    const { bp, put, beam } = portal(2.4, 3.75, joined);
    for (let i = 0; i < 5; i++) {
      put('block', 2.7 + 0.7 * (i + 0.5));
      if (i) bp.fastenings.push({ id: 'bed-' + i, kind: 'mortar', a: 'block-' + i, b: 'block-' + (i + 1) });
    }
    assert.ok(broken(bp, beam.id), 'seven tonnes stayed up, joined ' + joined);
  }
});
test('A stock beam bears two stones, joined or loose. The bearing below is not counted twice', () => {
  for (const joined of [true, false]) {
    const { bp, put, beam } = portal(2.4, 2.5, joined);
    put('stone', 2.95);
    put('stone', 3.45);
    assert.ok(!broken(bp, beam.id), 'two stones broke it, joined ' + joined);
  }
});
test('Two stones stay two stones: a contact the engine left out does not add its old push', () => {
  const bp = blank();
  const beam = { ...stock(bp, 'beam'), y: 2.55, cut: [2.5, 0.3, 0.3] as V3 };
  for (const x of [-1.15, 1.15]) {
    const p: Piece = { ...stock(bp, 'post'), x, y: 1.2, cut: [0.4, 2.4, 0.4] };
    delete p.postHeight;
    bp.pieces.push(p);
    bp.fastenings.push({ id: 'foot-' + p.id, kind: 'iron', a: p.id, b: 'ground' }, { id: 'cap-' + p.id, kind: 'rope', a: p.id, b: beam.id });
  }
  bp.pieces.push(beam);
  for (const y of [2.95, 3.45]) bp.pieces.push({ ...stock(bp, 'stone'), y, cut: [0.9, 0.5, 0.5] });
  assert.ok(!broken(bp, beam.id, 300));
});
test('Weight hung from a beam counts like weight set down on it', () => {
  for (const [kg, breaks] of [[1000, false], [3000, true]] as const) {
    const { bp, put, beam } = portal(4, 3.6);
    const s = Math.cbrt(kg / 2100);
    const load = put('stone', 2, [s, s, s]);
    for (const x of [-0.25, 0, 0.25]) {
      const line = connect(bp, { id: beam.id, point: [x, -0.15, 0] }, { id: load.id, point: [x * s, s / 2, 0] });
      line.cable!.material = 'chain';
      bp.fastenings.push(line);
    }
    const e = broken(bp, beam.id);
    assert.equal(!!e, breaks, kg + ' kg');
    if (e) assert.match(e.inferred ?? '', /hanging/);
  }
});
test('Stone bears by its size: a pebble is crushed, a stack of eight great stones stands', () => {
  const small = blank();
  small.pieces.push({ ...stock(small, 'stone'), y: 0.05, cut: [0.1, 0.1, 0.1] });
  for (let i = 0; i < 4; i++) small.pieces.push({ ...stock(small, 'block'), y: 0.1 + 0.7 * (i + 0.5) });
  assert.ok(broken(small, 'stone-1'), 'a pebble held six tonnes');
  const tall = blank();
  for (let i = 0; i < 8; i++) tall.pieces.push({ ...stock(tall, 'block'), y: 0.7 * (i + 0.5) });
  assert.ok(!broken(tall, 'block-1'));
});
test('A small part dropped from a height lands on a thin deck and does not pass through', () => {
  for (const [size, h, deck] of [[0.05, 8, 0.05], [0.1, 15, 0.14], [0.2, 15, 0.05]]) {
    const { bp, put } = portal(1.2, 2.5);
    bp.pieces.pop();
    bp.fastenings = bp.fastenings.filter((f) => f.b === 'ground');
    put('plank', 1.2 + deck / 2, [2.5, deck, 0.9]);
    put('stone', h, [size, size, size]);
    const t = new DesignTest(R, bp);
    try {
      t.advance(240);
      assert.ok(t.sim.pos(t.sim.body('stone-1')!)[1] > 1.2, `${size} m from ${h} m`);
    } finally {
      t.free();
    }
  }
});
