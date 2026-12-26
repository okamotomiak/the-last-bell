// The clips for a golem that is short of a limb, as they lie in golem.glb: right length, joined up, feet and fists where they belong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { ACT, CONTACT } from '../src/sim/golem.ts';
import { loader } from '../src/game/view/gltf.ts';
import { ARM, ARM_SIZE, readMoves, SETS } from '../src/game/view/golemMoves.ts';
import { grasp } from '../src/game/view/golemLimbs.ts';

const S = 1.65, NEW = ['Grab', 'Stamp', 'Barge', 'Crawl', 'Crawl_One', 'Arm_Torn'];
/** The model without its pictures, so that it loads without a browser. */
async function load() {
  const b = readFileSync(new URL('../public/actors/golem.glb', import.meta.url)), end = 20 + b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, end));
  for (const m of j.materials) for (const o of [m, m.pbrMetallicRoughness ?? {}]) for (const k of Object.keys(o)) if (/Texture$/.test(k)) delete o[k];
  delete j.textures; delete j.images; b.write(JSON.stringify(j).padEnd(end - 20), 20, end - 20); return loader.parseAsync(Uint8Array.from(b).buffer, '');
}
const { scene, animations } = await load(), clip = (n: string) => animations.find(c => c.name === n)!, bone = (n: string) => scene.getObjectByName(n)!;
const mixer = new T.AnimationMixer(scene), at = (n: string, t: number) => { mixer.stopAllAction(); mixer.clipAction(clip(n)).setLoop(T.LoopOnce, 1).play().clampWhenFinished = true; mixer.setTime(t); scene.updateMatrixWorld(true); return (b: string) => bone(b).getWorldPosition(new T.Vector3()); };

test('the old moves are all there, and each new one is as long as the act it is for', () => {
  assert.deepEqual(animations.map(c => c.name).sort(), ['Idle', 'Awaken', 'Walk', 'Strike', 'Stagger', 'Quake', 'Fall', ...NEW].sort());
  for (const [n, ticks] of [['Grab', ACT.grab], ['Stamp', ACT.stamp], ['Barge', ACT.barge], ['Arm_Torn', ACT.torn], ['Crawl', 180], ['Crawl_One', 90]] as const) assert.ok(Math.abs(clip(n).duration - ticks / 60) < .02, `${n} lasts ${clip(n).duration.toFixed(2)} s for ${ticks} ticks`);
});
test('they begin and end standing at rest, or lying as they began, so nothing jumps', () => {
  const ends = (n: string, t: number, was: string, u: number) => { const p = at(was, u), a = ['Pelvis', 'Brow', 'LSole', 'RSole'].map(p), q = at(n, t); ['Pelvis', 'Brow', 'LSole', 'RSole'].forEach((b, i) => assert.ok(q(b).distanceTo(a[i]) < .05, `${n} at ${t.toFixed(1)} s: ${b} is ${q(b).distanceTo(a[i]).toFixed(3)} from it`)); };
  for (const n of ['Stamp', 'Barge', 'Arm_Torn']) for (const t of [0, clip(n).duration]) ends(n, t, 'Idle', 0);
  for (const n of ['Grab', 'Crawl', 'Crawl_One']) ends(n, clip(n).duration, n, 0);
});
test('the foot comes down as the stamp lands, and the one it stands on never moves', () => {
  const hit = CONTACT.stamp * clip('Stamp').duration, foot = (t: number) => at('Stamp', t)('RSole'), still = at('Stamp', 0)('LSole'); let high = 0;
  for (let t = 0; t <= clip('Stamp').duration; t += .05) { high = Math.max(high, foot(t).y); assert.ok(at('Stamp', t)('LSole').distanceTo(still) < .01, `the other foot moves at ${t.toFixed(2)} s`); }
  assert.ok(high > .8, `it lifts it ${high.toFixed(2)}`); assert.ok(foot(hit - .1).y > .4); assert.ok(foot(hit).y < .23, `${foot(hit).y.toFixed(2)} up as it should land`);
});
test('the shoulder is as far forward as it goes when the barge lands', () => {
  const hit = CONTACT.barge * clip('Barge').duration, z = (t: number) => at('Barge', t)('RUpper').z; let first = 0; for (let t = 0; t < hit; t += 1 / 30) first = Math.max(first, z(t));
  assert.ok(z(hit) - z(0) > .5, `${(z(hit) - z(0)).toFixed(2)} forward`); assert.ok(z(hit) >= first - .02);
});
test('the arm that grabs was animated along the line the game draws it on', () => {
  const g = readMoves(scene, animations).grab, p = new Float32Array(SETS), v = new T.Vector3(); let off = 0, when = 0;
  for (let u = 0; u <= 1; u += .05) { g.at(u, false, p); grasp(u, v); const d = Math.hypot(p[ARM] + v.x / S, p[ARM + 1] - v.y / S, p[ARM + 2] - v.z / S); if (d > off) { off = d; when = u; } }
  assert.ok(off < .2, `${off.toFixed(2)} off at ${when.toFixed(2)}: GRASP in golemLimbs.ts and the clip Grab no longer agree`);
});
test('played for the left arm it is the same pose in a mirror', () => {
  const g = readMoves(scene, animations).crawl, a = new Float32Array(SETS), b = new Float32Array(SETS);
  g.at(.3, false, a); g.at(.3, true, b); assert.ok(Math.abs(a[0] + b[0]) < 1e-6 && a[1] === b[1] && a[2] === b[2]);
  for (const [r, l] of [[ARM, ARM + ARM_SIZE], [ARM + ARM_SIZE, ARM]]) { assert.ok(Math.abs(a[r] + b[l]) < 1e-6); assert.equal(a[r + 1], b[l + 1]); assert.equal(a[r + 2], b[l + 2]); }
  // half a round on, the crawl is itself the other way about
  g.at(.8, false, b); g.at(.3, true, a); for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[i] - b[i]) < .02, `hips ${i}: ${a[i].toFixed(3)} and ${b[i].toFixed(3)}`);
});
