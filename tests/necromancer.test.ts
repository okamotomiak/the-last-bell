// The necromancer's clips: his boots stay where they stand, the last toll is the strongest and falls as the dead rise, a blow throws one shoulder back, and a jump in the replay shows him as playing to it does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { newRecording } from '../src/game/recording.ts';
import { pen } from '../src/game/view/batch.ts';
import { act } from '../src/game/view/folkPoses.ts';
import { TOLLS, bellSwings, tolls } from '../src/game/view/necromancer.ts';
import { GL, J, OX, PeopleArt, TY, newWalk } from '../src/game/view/people.ts';
import { ANIM, QP, QQ, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }), window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => { const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1]; return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o); },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
const pose = (code: number, p: number, hit = 1e4) => { J.fill(0); act.hit = hit; tolls(code, p, 0, 0, 1, .3); act.hit = 1e4; };

test('he shifts his weight from foot to foot and neither boot moves', async () => {
  type Doll = { load(n: string): Promise<void>; start(...x: unknown[]): Doll; bone(i: number, m: Matrix4, bind?: number): void };
  const art = new PeopleArt(), walk = newWalk(), root = new Matrix4(), boots = [new Vector3(), new Vector3()], was = [new Vector3(), new Vector3()], doll = (art['actors'] as never as Record<string, Doll>).necromancer, start = doll.start; await doll.load('necromancer');
  doll.start = function (...x) { const one = start.apply(this, x), bone = Object.getPrototypeOf(one).bone as Doll['bone']; one.bone = function (i, m, bind) { if (i === 5 || i === 9) boots[+(i === 9)].set(0, -.333, 0).applyMatrix4(m); bone.call(this, i, m, bind); }; return one; };
  let most = 0, left = 9, right = -9; for (let t = 1; t < 300; t++) {
    for (const x of art.all) x.begin(); pen.reset(); art.draw('necromancer', root, ANIM.move, 0, 0, walk, t / 60, 1 / 60, .41, 1, 0, 0, 1.05, [], t);
    if (t > 40) { if (t > 41) boots.forEach((b, i) => { most = Math.max(most, b.distanceTo(was[i])); }); left = Math.min(left, walk.pose[OX]); right = Math.max(right, walk.pose[OX]); } boots.forEach((b, i) => was[i].copy(b));
  }
  assert.ok(right - left > .08, `his hips go ${(right - left).toFixed(3)} from side to side`); assert.ok(most < .01, `an ankle goes ${most.toFixed(3)} m in a tick`);
});
test('the bell swings further each time, and furthest as the dead rise', () => {
  const far = TOLLS.map(p => Math.abs(bellSwings(p))); assert.ok(Math.abs(TOLLS.at(-1)! - .8) < .001); for (let i = 1; i < far.length; i++) assert.ok(far[i] > far[i - 1], far.map(x => x.toFixed(2)).join(' '));
  assert.ok(Math.abs(bellSwings(0)) < .001); const after = Math.abs(bellSwings(.8 + .165)); assert.ok(after > .4 && after < 1, `it swings on, ${after.toFixed(2)}`);
});
test('a blow throws his right shoulder back, and both hands stay on the staff', () => {
  pose(ANIM.move, 0); const stands = J[TY]; pose(ANIM.move, 0, 8); assert.ok(J[TY] < stands - .4, `${(J[TY] - stands).toFixed(2)}`); assert.ok(J[GL] > .9); pose(ANIM.move, 0, 36); assert.ok(Math.abs(J[TY] - stands) < .01);
});
test('after a jump in the replay he stands as he would if it had been played', async () => {
  const { watch } = await import('./over-wall.lab.ts'), r = newRecording(1, { pieces: [], fastenings: [], units: [], rubble: [], seed: 1 } as never, { moats: [], groups: [], engines: [], solids: [], structures: [] } as never);
  r.bodies = [{ slot: 0, id: 'a', kind: 'unit', type: 'necromancer', dims: [.25, .6, .25], born: 0, died: Infinity } as BodyMeta];
  for (let tick = 0; tick <= 420; tick += 3) { const xf = new Int16Array(STRIDE), p = (tick - 90) / 170; xf[1] = .85 * QP; xf[6] = QQ; xf[8] = (p >= 0 && p < 1 ? ANIM.wall + p : 0) * 1500; r.frames.push({ tick, n: 1, xf }); }
  const played = await watch(r, 'a'), seen = new Map<number, Vector3[]>(), of = (d: { hips: Vector3; boots: Vector3[]; knees: Vector3[] }) => [d.hips, ...d.boots, ...d.knees].map(v => v.clone());
  for (let t = 1; t < 400; t++) { const d = played.see(t)!; if (t === 60 || t === 200 || t === 226 || t === 390) seen.set(t, of(d)); }
  for (const [t, was] of seen) { const now = of((await watch(r, 'a')).see(t)!), off = Math.max(...now.map((v, i) => v.distanceTo(was[i]))); assert.ok(off < .03, `${off.toFixed(3)} m off at ${t}`); }
});
