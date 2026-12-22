import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { blank, join, joints, locate, setPart, stock, type JointChoice } from '../src/game/designer.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { makeTies, Painter, pieceThing } from '../src/game/view/painter.ts';

const ok = (b: Blueprint | string) => { if (typeof b === 'string') throw Error(b); return b; };

// A post with a deck held at its side.
function shelf(kind: JointChoice) {
  let bp = blank();
  const post = locate(bp, { ...stock(bp, 'post'), postHeight: undefined, cut: [.4, 2.6, .4] }, [-1.5, 0, 0], false, true);
  bp = ok(setPart(bp, post));
  const deck = locate(bp, stock(bp, 'plank'), [-.05, 1.8, 0], false);
  bp = ok(setPart(bp, deck));
  const at = joints(bp).find(j => j.b !== 'ground')!;
  return { bp: ok(join(bp, at, kind)), at: at.p, deck: deck.id };
}
const shapes = (kind: JointChoice, ground: boolean) => {
  const { bp } = shelf(kind), post = bp.pieces[0].id;
  const at = joints(bp).find(j => j.b === 'ground' && j.a === post)!;
  const made = ground ? ok(join(bp, at, kind)) : bp;
  const tie = made.fastenings.find(f => (f.b === 'ground') === ground)!;
  return makeTies({ ...made, fastenings: [tie] }, [])[0].parts.map(p => p.shape).sort().join();
};

test('each wood join has its own hardware, on a part and on the ground', () => {
  for (const ground of [false, true]) {
    const looks = (['iron', 'pin', 'hinge', 'rope'] as const).map(k => shapes(k, ground));
    assert.equal(new Set(looks).size, 4, looks.join(' / '));
  }
});

test('a swivel ball and a hinge strap sit where the parts meet', () => {
  for (const [kind, shape] of [['pin', 'swivel'], ['hinge', 'hingeLeaf']] as const) {
    const { bp, at } = shelf(kind);
    const part = makeTies(bp, []).flatMap(t => t.parts).find(p => p.shape === shape)!;
    const pose = pieceThing(bp.pieces.find(p => p.id === part.host)!).pose;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pose.slice(0, 3)),
      new THREE.Quaternion(...pose.slice(3, 7)), new THREE.Vector3(1, 1, 1)).multiply(part.local);
    assert.ok(new THREE.Vector3().setFromMatrixPosition(m).distanceTo(new THREE.Vector3(...at)) < .2, kind);
  }
});

test('joins are drawn while building, before any test is run', () => {
  const { bp } = shelf('hinge'), still = bp.pieces.map(p => pieceThing(p)), painter = new Painter();
  painter.setStill(still);
  painter.paint({ time: 0, dt: 1, tick: 0, rec: null, still, ghosts: [], blueprint: bp, ties: makeTies(bp, []), sel: null,
    target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
  const b = (painter as unknown as { b: Record<string, { n: number }> }).b;
  assert.equal(b.hinge.n, 1);
  assert.equal(b.hingeLeaf.n, 1);
  painter.dispose();
  // The build view must hand the painter its poses, or every join is skipped.
  assert.match(readFileSync(new URL('../src/game/ui/DesignScene.tsx', import.meta.url), 'utf8'), /painter\.setStill\(still\);\s+painter\.paint\(/);
});
