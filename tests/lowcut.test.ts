// Whoever takes an axe to a standing post brings it down to where the post parts, just above the ground, and into the wood from the side.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3, type Matrix4 } from 'three';
import { D, posts, RAPIER, Simulation, yard } from './people.lab.ts';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';
import { ANIM } from '../src/sim/tune.ts';
import { CUT, HEW } from '../src/sim/clubs.ts';
import { EDGE } from '../src/game/view/woodcut.ts';

const { watch } = await import('./over-wall.lab.ts');
type Put = { put(n: string, m: Matrix4, ...a: unknown[]): void };

for (const type of ['axeman', 'orc'] as const) test(`the axe of an ${type} lands where the post parts, and stays in the wood`, async () => {
  const plan = D('timber', posts()), sc = yard([{ type, count: 1, t: 0 }], { duration: 60 }), s = new Simulation(RAPIER, plan, sc); while (s.tick < 900 && !s.ended) s.step();
  const r = Object.assign(newRecording(1, plan, sc), s.drain()) as Recording; s.free(); r.bodies = r.bodies.reduce((all, b) => { all[b.slot] = b; return all; }, [] as Recording['bodies']);
  const chop = r.events.find(e => e.type === 'chop')!, split = r.events.find(e => e.type === 'split' && e.id === chop.other)!, man = r.bodies.find(b => b?.id === chop.id)!, post = r.bodies.find(b => b?.id === chop.other)!;
  assert.ok(Math.abs(chop.pos[1] - split.pos[1]) < .06, `he strikes at ${chop.pos[1].toFixed(2)} m and it parts at ${split.pos[1].toFixed(2)}`);
  const blows = r.frames.flatMap(f => f.exchanges ?? []).filter(x => x.from === man.slot && x.to === post.slot).map(x => x.tick); assert.equal(chop.pos[1].toFixed(2), CUT.toFixed(2));
  assert.ok(blows.length > 1 && blows.every((t, i) => !i || t - blows[i - 1] === HEW), `the long stroke of a woodcutter, blow after blow: ${blows}`);
  const { see, painter } = await watch(r, man.id), people = painter.people as unknown as Put, put = people.put; let axe: Matrix4[] = []; people.put = function (n, m, ...a) { if (n === 'axe') axe.push(m.clone()); put.call(this, n, m, ...a); };
  const A = new Float32Array(16), P = new Float32Array(16); let seen = 0, before = 9;
  for (let t = chop.tick - 20; t < chop.tick + 130; t++) {
    axe = []; see(t); if (t < chop.tick + 40 || t >= split.tick || !pose(r, man.slot, t, frameAt(r, t), A) || Math.floor(A[8]) !== ANIM.strike) continue; pose(r, post.slot, t, frameAt(r, t), P);
    const p = A[8] % 1, near = (at: number[]) => axe.map(m => new Vector3(...at).applyMatrix4(m)).sort((a, b) => Math.hypot(a.x - P[0], a.z - P[2]) - Math.hypot(b.x - P[0], b.z - P[2]))[0], head = near([0, 0, .7]), edge = near(EDGE.toArray());
    if (p > .5 && p < .58) before = Math.min(before, Math.hypot(head.x - P[0], head.z - P[2])); // on its way in
    if (p < .63 || p > .76) continue; seen++; assert.ok(Math.abs(edge.y - chop.pos[1]) < .12, `${type}: the edge is at ${edge.y.toFixed(2)} m and the notch at ${chop.pos[1].toFixed(2)}`);
    const far = Math.hypot(edge.x - P[0], edge.z - P[2]); assert.ok(far > .06 && far < post.dims[0] + .04, `${type}: the edge is ${far.toFixed(2)} m from the middle of the post`);
  }
  assert.ok(seen > 4, `${seen} seen`); assert.ok(before > post.dims[0], `the head comes within ${before.toFixed(2)} m of the middle of the post on its way`);
});
