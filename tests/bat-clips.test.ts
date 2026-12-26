import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { BatRig } from '../src/game/view/batRig.ts';
import type { Clipped } from '../src/game/view/clips.ts';
import { still } from '../src/game/view/mountRig.ts';
import { ANIM } from '../src/sim/tune.ts';
import { drawn, flown, model } from './wings.lab.ts';

type Drawn = Awaited<ReturnType<typeof drawn>>;
const circling = (ticks = 400) => flown('batSwarm', ticks, t => ({ x: 1.2 * Math.sin(t * .034), y: 1.5, z: 1.2 * Math.cos(t * .034), yaw: t * .034 + Math.PI / 2, code: t % 96 < 40 ? ANIM.roof + .6 : 19.6 }));
/** Struck at tick 60, `up` metres a second on its way, `y` metres up. */
const shot = (y: number, up = 0) => flown('batSwarm', 300, t => { const s = Math.max(0, (t - 60) / 60), at = y + up * s - 4.9 * s * s; return t < 60 ? { y, code: 19.6 } : { y: Math.max(0, at), code: ANIM.down, tip: at > 0 ? 0 : 1 }; });
const bones = (d: Drawn, tick: number) => d.draw(tick).skeleton.bones.map(b => ({ at: new Vector3().setFromMatrixPosition(b.matrixWorld), q: new Quaternion().setFromRotationMatrix(b.matrixWorld).normalize(), m: b.matrixWorld.toArray() }));
const joints = (d: Drawn) => d.joints as string[];

test('a jump to any moment shows a bat as playing up to it does, in the air, in a swoop and dead', async () => {
  for (const r of [circling(200), shot(2)]) { const a = await drawn(r, 'batSwarm-1'), played = new Map<number, number[][]>(); for (let t = 0; t <= 180; t++) { const now = bones(a, t).map(b => b.m); if (t % 12 === 0) played.set(t, now); } for (const [t, was] of [...played].reverse()) { const cold = await drawn(r, 'batSwarm-1'); bones(cold, t).forEach((b, i) => b.m.forEach((x, k) => assert.ok(Math.abs(x - was[i][k]) < 1e-9, `tick ${t}`))); } }
});
test('a bat swoops with its wings half shut, then throws both feet out in front of it', async () => {
  const base = await model('batSwarm'), rig = new BatRig(base.userData as unknown as Clipped), s = Object.assign(still('batSwarm'), { v: 4, dive: 1 }), J = base.userData.joints as string[], at = (j: string) => rig.at[J.indexOf(j)], span: number[] = [], feet: number[] = [];
  for (let u = 0; u <= 1; u += .05) { s.dart = u; rig.pose(s, ANIM.roof, .6, 0, .7, .3); span.push(at('wingDL').distanceTo(at('wingDR'))); const q = rig.q[J.indexOf('padL')]; feet.push(new Vector3(.026, -.117, -.013).normalize().applyQuaternion(q).z); }
  assert.ok(span[6] < .8 * Math.max(...span), `wings out all the way: ${span}`); assert.ok(feet[6] < -.5 && Math.max(...feet.slice(9, 13)) > .5, `feet: ${feet.map(x => x.toFixed(2))}`);
});
test('a bat that is struck falls and lies only once it is down, whatever way it was going, crumpled and on the ground', async () => {
  for (const [y, up] of [[2, 0], [2, 3], [.6, 0], [3, -1]]) {
    const r = shot(y, up), d = await drawn(r, 'batSwarm-1'), land = Math.ceil(60 + 60 * (up + Math.sqrt(up * up + 19.6 * y)) / 9.8), root = joints(d).indexOf('pelvis'); let was: Quaternion | undefined, still = 0, turned = 0;
    for (let t = 60; t < land - 9; t++) { const q = bones(d, t)[root].q; if (was) { const by = q.angleTo(was); turned += by; if (by < .004) still++; } was = q; } if (y >= 2) { assert.ok(turned > 2.5, `falls like a plank: ${turned}`); assert.ok(still < 4, `stiff in the air for ${still} ticks`); }
    for (let t = land + 2; t < 300; t += t < land + 40 ? 3 : 40) { d.draw(t); let low = 9, high = -9, wide = 0; const mid = d.joint('chest'); d.skin(v => { low = Math.min(low, v.y); high = Math.max(high, v.y); wide = Math.max(wide, v.distanceTo(mid)); }, 3); assert.ok(low > -.07, `${low} under the ground at ${t}, from ${y}`); if (t > land + 40) { assert.ok(low < .06, `floats at ${low}`); assert.ok(high < .4, `a wing stands ${high} up`); assert.ok(wide < .56, `spread out flat: ${wide}`); } }
  }
});
test('no part of a bat jumps from one tick to the next, from its flight into its swoop, its fall or its landing', async () => {
  // which way each part of a wing points; the skin that closes would spoil the turns read off the bones themselves
  const PARTS = [['pelvis', 'chest'], ['chest', 'head'], ...['L', 'R'].flatMap(k => [['wingA', 'wingB'], ['wingB', 'wingC'], ['wingC', 'wingD']].map(p => p.map(j => j + k)))];
  const worst = async (d: Drawn, a: number, b: number) => { let was: Vector3[] | undefined, most = 0, when = ''; for (let t = a; t < b; t++) { d.draw(t); const now = PARTS.map(([p, q]) => d.joint(q).sub(d.joint(p))); if (was) now.forEach((x, i) => { const by = x.angleTo(was![i]); if (by > most) { most = by; when = `${PARTS[i][0]} at ${t}`; } }); was = now; } return { most, when }; };
  const air = await worst(await drawn(circling(), 'batSwarm-1'), 60, 380); assert.ok(air.most < 1.3, `${air.most} ${air.when}`);
  for (const y of [.8, 1.5, 2, 3]) { const falls = await worst(await drawn(shot(y), 'batSwarm-1'), 62, 200); assert.ok(falls.most < 1, `from ${y}: ${falls.most} ${falls.when}`); }
});
test('no two beats of a bat are alike', async () => {
  const base = await model('batSwarm'), rig = new BatRig(base.userData as unknown as Clipped), s = still('batSwarm'), J = base.userData.joints as string[], tops = [0, 1, 2, 3, 4, 5].map(n => { s.beat = n; rig.pose(s, 19, .6, 0, .7, .3); return rig.at[J.indexOf('wingDL')].y; }); assert.ok(Math.max(...tops) - Math.min(...tops) > .03, `${tops}`);
});
