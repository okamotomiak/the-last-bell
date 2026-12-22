import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RAPIER } from './lab.ts';
import { bench, blank, join, joints, stock } from '../src/game/designer.ts';
import { applyTest, DesignTest } from '../src/game/designerTest.ts';
import { firstFailure, newRecording, type Recording } from '../src/game/recording.ts';
import { makeTies, Painter } from '../src/game/view/painter.ts';
import { thrown } from '../src/game/view/joinBreak.ts';
import { attachBrace, resizeParts } from '../src/game/workshopEdits.ts';
import { connect, lengthOf } from '../src/game/ropeEditor.ts';
import { soundOf } from '../src/game/sound.ts';
import { sizeOf, type Blueprint, type Piece, type V3 } from '../src/sim/model.ts';

const part = (bp: Blueprint, kind: 'post' | 'sawn' | 'stone' | 'plank', at: V3, cut: V3) => {
  const p: Piece = { ...stock(bp, kind), x: at[0], y: at[1], z: at[2], cut };
  delete p.postHeight; bp.pieces.push(p); return p;
};
/** A beam on one post with a stone dropped on its far end. */
function run(kind: 'rope' | 'iron') {
  const bp = blank(), post = part(bp, 'post', [-1, 1.2, 0], [.4, 2.4, .4]), beam = part(bp, 'sawn', [0, 2.55, 0], [2.6, .3, .3]);
  part(bp, 'stone', [.9, 4.4, 0], [.7, .7, .7]);
  bp.fastenings.push({ id: 'foot', kind: 'iron', a: post.id, b: 'ground' }, { id: 'top', kind, a: post.id, b: beam.id });
  const rec = newRecording(1, bp, bench), t = new DesignTest(RAPIER, bp);
  for (let i = 0; i < 60; i++) applyTest(rec, t.advance(2));
  t.free(); return rec;
}
function drawn(rec: Recording, tick: number, reduced = false) {
  const painter = new Painter(); painter.reduced = reduced; painter.setStill([]);
  painter.paint({ time: tick / 60, dt: 1, tick, rec, still: [], ghosts: [], blueprint: rec.blueprint, ties: makeTies(rec.blueprint, []), sel: null,
    target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
  const b = (painter as unknown as { b: Record<string, { n: number; mesh: THREE.InstancedMesh }> }).b;
  const n = Object.fromEntries(['rope', 'loopRope', 'collar', 'loopIron', 'strand', 'scrap', 'sliver'].map(k => [k, b[k]?.n ?? 0]));
  for (const k of ['strand', 'scrap', 'sliver']) for (let i = 0; i < b[k].n * 16; i++) assert.ok(Number.isFinite(b[k].mesh.instanceMatrix.array[i]), k);
  painter.dispose(); return n;
}

test('a rope join leaves frayed ends when it breaks, and a rewind ties it again', () => {
  const rec = run('rope'), at = rec.events.find(e => e.type === 'release' && e.tie === 'top')!.tick;
  const before = drawn(rec, at - 3), after = drawn(rec, at + 12);
  assert.ok(before.rope + before.loopRope >= 1);
  assert.equal(before.strand, 0);
  assert.equal(after.rope + after.loopRope, 0);
  assert.ok(after.strand > 30, String(after.strand));
  assert.deepEqual(drawn(rec, at - 3), before);
  assert.ok(drawn(rec, at + 12, true).strand > 0, 'reduced effects still show what broke');
});

test('an iron band bursts into plates, and a timber that splits throws splinters', () => {
  const rec = run('iron'), at = rec.events.find(e => e.type === 'release' && e.tie === 'top')!.tick, split = rec.events.find(e => e.type === 'split')!.tick;
  assert.equal(drawn(rec, at - 3).scrap, 0);
  assert.ok(drawn(rec, at + 12).scrap >= 15);
  assert.equal(drawn(rec, split - 3).sliver, 0);
  assert.ok(drawn(rec, split + 6).sliver > 20);
  assert.ok(firstFailure(rec));
});

test('a join tied again after it broke is drawn whole', () => {
  const rec = run('rope'), at = rec.events.find(e => e.type === 'release' && e.tie === 'top')!.tick;
  rec.retied = { 'beam-1|post-1': at + 20 };
  assert.ok(drawn(rec, at + 12).strand > 0);
  assert.equal(drawn(rec, at + 30).strand, 0);
});

test('debris starts where it broke and ends lying on the floor', () => {
  const from = new THREE.Matrix4().makeTranslation(1, 3, -2), at = new THREE.Vector3();
  const go = (age: number) => at.setFromMatrixPosition(thrown(new THREE.Matrix4(), from, new THREE.Vector3(1, 2, 0), age, .02, 7)).clone();
  assert.ok(go(0).distanceTo(new THREE.Vector3(1, 3, -2)) < 1e-6);
  for (let t = 0; t < 4; t += .05) assert.ok(go(t).y >= .02 - 1e-6);
  assert.ok(Math.abs(go(4).y - .02) < 1e-6 && go(4).distanceTo(go(9)) < 1e-6);
});

test('each kind of join has its own sound', () => {
  const e = { type: 'release', tick: 1, id: 'post-1', pos: [0, 0, 0], observed: '' } as unknown as Parameters<typeof soundOf>[0];
  assert.equal(new Set(['rope', 'iron', 'mortar', undefined].map(k => soundOf(e, undefined, k)![0])).size, 4);
});

/** The frame from a play test: a loaded deck between two posts, a brace, and tight ropes at both ends. */
function crane() {
  let bp = blank();
  const low = part(bp, 'post', [0, 2.2, .25], [.5, 4.4, .5]), tall = part(bp, 'post', [2.75, 3.2, .25], [.5, 6.4, .5]), deck = part(bp, 'plank', [1.125, 4.5, .25], [2.75, .2, 1]);
  for (const j of joints(bp)) { const r = join(bp, j, 'iron'); if (typeof r === 'string') throw Error(r); bp = r; }
  bp = attachBrace(bp, { id: low.id, point: [0, 1, 0] }, { id: deck.id, point: [.1, 0, 0] }, .26).bp;
  part(bp, 'stone', [.6, 4.85, .25], [.6, .5, .8]);
  for (const z of [-.4, .4]) { const f = connect(bp, { id: tall.id, point: [-.25, 2.8, z / 4] }, { id: deck.id, point: [-1.1, .1, z] }); f.cable!.slack = 0; bp.fastenings.push(f); }
  return bp;
}
test('resizing a post takes its deck, load, brace and tight ropes along', () => {
  for (const [axis, sizes] of [[1, [4.6, 5.2, 4]], [0, [.55, .75, .4]]] as const) for (const size of sizes) {
    const bp = crane(), { bp: next, reason } = resizeParts(bp, ['post-1'], axis, size), get = (id: string, b = next) => b.pieces.find(p => p.id === id)!;
    assert.equal(reason, undefined, `${axis} ${size}`);
    assert.ok(Math.abs(sizeOf(get('post-1'))[axis] - size) < 1e-6);
    assert.equal(next.fastenings.length, bp.fastenings.length);
    const rise = axis === 1 ? size - 4.4 : 0;
    assert.ok(Math.abs(get('plank-1').y - get('plank-1', bp).y - rise) < 1e-3);
    assert.ok(Math.abs(get('stone-1').y - get('stone-1', bp).y - rise) < 1e-3, 'the load rides');
    for (const f of next.fastenings) if (f.cable) assert.ok(!f.cable.slack && lengthOf(next.pieces, f) > 0, 'the ropes stay tight');
    assert.deepEqual(get('post-2'), get('post-2', bp));
  }
});
test('lengthening a deck pushes its end posts apart', () => {
  const bp = crane(), { bp: next, reason } = resizeParts(bp, ['plank-1'], 0, 3.25);
  assert.equal(reason, undefined);
  const gap = (b: Blueprint) => b.pieces[1].x - b.pieces[0].x;
  assert.ok(gap(next) > gap(bp) + .2);
});
