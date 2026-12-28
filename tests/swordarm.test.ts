// What falls when a knight has taken the sword arm off a shield bearer (swordarm.ts): the arm with the sword, the tall shield and he himself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { BEARER } from '../src/game/view/bearer.ts';
import { armOf, jointsOf } from '../src/game/view/posing.ts';
import { pairUp } from '../src/game/view/headsman.ts';
import { faller } from '../src/game/view/ragdoll.ts';
import { bleeder } from '../src/game/view/shorn.ts';

const at = (m: Matrix4, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(m);
const REELS = BEARER.until!, falls = [.82, .94, 1.08].flatMap(z => [-60, -20, 20].map(turn => {
  const p = pairUp({ x: 0, y: 0, z: 0, yaw: -.9, tall: 1.24 }, { x: 0, y: 0, z, yaw: Math.PI + turn * Math.PI / 180, tall: 1.15 }, BEARER)!, start = BEARER.pose(0, p), before = BEARER.pose(-1, p), on = BEARER.reels!(start, p), reels = Array.from({ length: REELS + 1 }, (_, t) => on(t)), to = Math.atan2(p.victim.x - p.knight.x, p.victim.z - p.knight.z);
  // As headsman.ts does it: he holds himself up for a while, and then nothing does.
  const falls = faller({ now: jointsOf(reels[REELS]), before: jointsOf(reels[REELS - 1]), scale: 1.15, ...BEARER.push(to), ground: () => 0, solids: [] }); falls.to(90 - REELS); const all = [...reels.slice(0, REELS).map(r => jointsOf(r)), ...falls.all], down = falls.hit!.tick + REELS, line = (t: number, a: number, b: number, wide: number) => { const j = all[t]; return [...j.subarray(a * 3, a * 3 + 3), ...j.subarray(b * 3, b * 3 + 3), wide]; };
  const loose = BEARER.sheds!(p, () => 0); loose.to(t => [line(t, 0, 2, .16), line(t, 9, 10, .16), line(t, 10, 11, .14), line(t, 12, 13, .16), line(t, 13, 14, .14)]); return { p, to, start, before, reels, all, down, loose, arm: loose.limb.map((l, t) => [at(l[0]), at(l[1]), at(loose.weapon![t]), at(loose.weapon![t], 0, 0, .7)]) };
})), joint = (j: Float32Array, i: number) => new Vector3().fromArray(j, i * 3), [PELVIS, CHEST, SHR, SHL, HAL, KNEE] = [0, 1, 3, 6, 8, 13];

test('the arm with the sword is off him at once, turns over in the air, comes down in one go, jumps once and lies still', () => {
  for (const { start, before, loose, arm, all, to, p } of falls) {
    const was = armOf(before, 1, 'R'), old = [at(was[0]), at(was[1]), at(before.weapon), at(before.weapon, 0, 0, .7)], far = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
    armOf(start, 1, 'R').forEach((m, i) => assert.deepEqual(loose.limb[0][i].elements, m.elements)); assert.ok(far(old, arm[0]) < .16 && far(arm[0].slice(0, 3), arm[1].slice(0, 3)) < .22 && far(arm[1].slice(0, 3), arm[2].slice(0, 3)) < .22, 'it does not jump');
    const gap = arm.map(([raw], t) => raw.distanceTo(joint(all[t], SHR))); assert.ok(gap[4] > .5 && gap[8] > .9 && gap[16] > 1.5, `the gap is ${[4, 8, 16].map(t => gap[t].toFixed(2))}`); for (let t = 3; t < 90; t++) assert.ok(gap[t] > Math.min(1.5, gap[t - 1]), `it comes back to him at ${t}: ${gap[t].toFixed(2)}`);
    const way = (t: number) => arm[t][3].clone().sub(arm[t][2]).normalize(); let turns = 0; for (let t = 1; t <= 26; t++) turns += way(t).angleTo(way(t - 1)); assert.ok(turns > 2.6, `it turns by ${turns.toFixed(1)}`);
    const out = new Vector3(Math.cos(to), 0, -Math.sin(to)); assert.ok(arm[60][2].clone().sub(arm[0][2]).dot(out) > .9, 'out to his right'); assert.ok(arm.every(([raw, elbow, hand]) => Math.min(...[raw, elbow, hand].map(q => Math.hypot(q.x - p.knight.x, q.z - p.knight.z))) > .3), 'and not over the one who struck him');
    for (const [t, [raw, elbow, hand, point]] of arm.entries()) if (t) { assert.ok(Math.min(raw.y, elbow.y, hand.y) > .03 && point.y > 0, `none of it is in the ground at ${t}`); assert.ok(point.y > .06 || hand.y < .45, `it stands on its point at ${t}`); if (t > 42) assert.ok(Math.max(raw.y, elbow.y, hand.y, point.y) < .16, `it is down at ${t}`); if (t > 45) assert.ok(far(arm[t - 1], arm[t]) < .003, `it is still at ${t}`); }
    const lands = loose.hits.limb!.tick, high = Math.max(...arm.slice(lands + 6, lands + 14).map(a => a[2].y)); assert.ok(lands > 18 && lands < 32, `down at ${lands}`); assert.ok(high - arm[60][2].y > .03 && high - arm[60][2].y < .16, `its hop is ${(high - arm[60][2].y).toFixed(3)}`);
  }
});
test('the shield is never by itself: on his arm until he goes over, and down before he is', () => {
  for (const { loose: { shield, hits }, reels, all, down } of falls) {
    for (let t = 0; t <= REELS; t++) assert.ok(at(shield[t], 0, 0, -BEARER.grips!).distanceTo(joint(all[t], HAL)) < .16, `his hand is off it at ${t}`); assert.deepEqual(shield[REELS].elements, reels[REELS].shield!.elements);
    const lean = shield.map(m => Math.acos(Math.min(1, m.elements[5] / Math.hypot(m.elements[4], m.elements[5], m.elements[6])))); for (let t = REELS + 2; t < hits.flat!.tick; t++) assert.ok(lean[t] > lean[t - 1], `it comes back up at ${t}`); assert.ok(hits.flat!.tick < down && lean[REELS + 11] > .7, `flat at ${hits.flat!.tick}, he at ${down}`); assert.ok(lean[REELS + 4] - lean[REELS] < lean[REELS + 12] - lean[REELS + 8], 'slowly first and then fast');
    for (const [t, m] of shield.entries()) if (t > 1) { assert.ok(at(m).distanceTo(at(shield[t - 1])) < .12 && at(m, 0, .62).distanceTo(at(shield[t - 1], 0, .62)) < .24, `it jumps at ${t}`); for (const x of [-.36, 0, .36]) for (const y of [-.62, .62]) assert.ok(at(m, x, y, Math.sqrt(.45 ** 2 - x * x) - .45).y > -.03, `it is in the ground at ${t}`); if (t > 56) { assert.ok(at(m).y < .12, `its middle is ${at(m).y.toFixed(2)} up`); assert.ok(at(m).distanceTo(at(shield[t - 1])) < .004); } }
  }
});
test('the blow twists him round, he goes down on one knee and stays there for a moment, and then he goes over in one go', () => {
  for (const { all, down } of falls) {
    const chest = all.map(j => joint(j, CHEST)), hips = all.map(j => joint(j, PELVIS)), side = all.map(j => joint(j, SHL).sub(joint(j, SHR))), yaw = side.map(s => Math.atan2(-s.z, s.x)), off = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    assert.ok(off(yaw[3] - yaw[0]) < -.15 && off(yaw[18] - yaw[3]) > .7, `he turns by ${off(yaw[3] - yaw[0]).toFixed(2)} and ${off(yaw[18] - yaw[3]).toFixed(2)}`);
    for (let t = 12; t <= REELS; t++) assert.ok(hips[t].y > .45 && hips[t].y < .75 && chest[t].y > .8, `he kneels at ${t}, his hips ${hips[t].y.toFixed(2)} up`); assert.ok(Math.min(all[14][KNEE * 3 + 1], all[14][10 * 3 + 1]) < .2, 'on a knee');
    for (let t = 1; t < 60; t++) assert.ok(chest[t].distanceTo(chest[t - 1]) < .11, `he jumps at ${t}`); for (let t = REELS + 4; t < down; t++) assert.ok(chest[t].y < chest[t - 1].y + .002, `up at ${t}`); assert.ok(down > 38 && down < 48, `he is down at ${down}`);
    const low = Math.min(...chest.slice(down, down + 4).map(c => c.y)), high = Math.max(...chest.slice(down + 3, down + 12).map(c => c.y)); assert.ok(high - low < .14, `he jumps ${(high - low).toFixed(3)}`); for (let t = 62; t < 90; t++) assert.ok(chest[t].distanceTo(chest[t - 1]) < .004 && hips[t].distanceTo(hips[t - 1]) < .004, `he is not still at ${t}`);
  }
});
test('it is dark, starts up and out along the way of the blade, and pumps weaker and weaker for as long as he goes down', () => {
  const { pulses, flung, dark = 0, pools } = BEARER.bleeds!, bled = bleeder(5, 100, t => ({ p: new Vector3(0, 1.4 - t * .02, 0), out: new Vector3(.8, .1, 0) }), () => 0, pulses, flung(0), dark)(200);
  assert.ok(flung(0).y > .1 && flung(0).x > .8, 'up and to his right'); for (let i = 1; i < pulses.length; i++) assert.ok(pulses[i][1] < pulses[i - 1][1] && pulses[i][0] > pulses[i - 1][0]); assert.ok(pulses.at(-1)![0] > REELS + 20);
  assert.ok(bled.every(d => d.dark! >= .5 && d.size < .05), 'no large bright patch'); assert.ok(bled.filter(d => d.at < 104).length > 100, 'most of it at once'); assert.ok(bled.filter(d => d.at > 100 + REELS && d.at < 160).length > 40, 'and some all the way down');
  assert.ok(pools![0][0] < 12 && Math.max(...pools!.map(p => p[1])) > 1, 'a pool from early on, and a wide one'); assert.ok(bleeder(5, 100, () => ({ p: new Vector3(0, 1, 0), out: new Vector3(1, 0, 0) }), () => 0, pulses, flung(0))(110).some(d => d.dark! < .2), 'and for everybody else it is as it was');
});
