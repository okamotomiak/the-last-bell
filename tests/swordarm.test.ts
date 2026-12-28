// What falls when a knight has taken the sword arm off a shield bearer (swordarm.ts): the arm with the sword, the tall shield and he himself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { BEARER } from '../src/game/view/bearer.ts';
import { armOf, jointsOf } from '../src/game/view/posing.ts';
import { pairUp } from '../src/game/view/headsman.ts';
import { faller } from '../src/game/view/ragdoll.ts';

const at = (m: Matrix4, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(m);
const falls = [.82, .94, 1.08].flatMap(z => [-60, -20, 20].map(turn => {
  const p = pairUp({ x: 0, y: 0, z: 0, yaw: -.9, tall: 1.24 }, { x: 0, y: 0, z, yaw: Math.PI + turn * Math.PI / 180, tall: 1.15 }, BEARER)!, start = BEARER.pose(0, p), before = BEARER.pose(-1, p), body = faller({ now: jointsOf(start), before: jointsOf(before), scale: 1.15, ...BEARER.push(Math.atan2(p.victim.x - p.knight.x, p.victim.z - p.knight.z)), ground: () => 0, solids: [] }), line = (t: number, a: number, b: number, wide: number) => { const j = body.all[t]; return [...j.subarray(a * 3, a * 3 + 3), ...j.subarray(b * 3, b * 3 + 3), wide]; };
  body.to(90); const loose = BEARER.sheds!(p, () => 0); loose.to(t => [line(t, 0, 2, .16), line(t, 9, 10, .16), line(t, 10, 11, .14), line(t, 12, 13, .16), line(t, 13, 14, .14)]); return { p, start, before, body, loose, arm: loose.limb.map((l, t) => [at(l[0]), at(l[1]), at(loose.weapon![t]), at(loose.weapon![t], 0, 0, .7)]) };
}));

test('the arm with the sword goes off from where it was drawn, comes down in one go and lies still soon', () => {
  for (const { start, before, loose, arm } of falls) {
    const was = armOf(before, 1, 'R'), old = [at(was[0]), at(was[1]), at(before.weapon), at(before.weapon, 0, 0, .7)], far = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));
    armOf(start, 1, 'R').forEach((m, i) => assert.deepEqual(loose.limb[0][i].elements, m.elements)); assert.ok(far(old, arm[0]) < .16 && far(arm[0], arm[1]) < .16 && far(arm[1], arm[2]) < .16, 'it does not jump');
    for (const [t, [raw, elbow, hand, point]] of arm.entries()) if (t) { assert.ok(Math.min(raw.y, elbow.y, hand.y) > .03 && point.y > 0, `none of it is in the ground at ${t}`); assert.ok(point.y > .06 || hand.y < .35, `it stands on its point at ${t}`); if (t > 38) assert.ok(Math.max(raw.y, elbow.y, hand.y, point.y) < .16, `it is down at ${t}`); if (t > 45) assert.ok(far(arm[t - 1], arm[t]) < .008, `it is still at ${t}`); }
  }
});
test('the shield goes over its lower rim and lies on its boss, no higher than that is', () => {
  for (const { loose: { shield, hits } } of falls) {
    const lean = shield.map(m => Math.atan2(-m.elements[9], m.elements[5])); for (let t = 2; t < hits.flat!.tick; t++) assert.ok(lean[t] > lean[t - 1] - .01, `it does not come back up at ${t}`); assert.ok(lean[10] - lean[2] < lean[24] - lean[16], 'slowly first and then fast');
    for (const [t, m] of shield.entries()) if (t) { for (const x of [-.36, 0, .36]) for (const y of [-.62, .62]) assert.ok(at(m, x, y, Math.sqrt(.45 ** 2 - x * x) - .45).y > -.02, `it is in the ground at ${t}`); if (t > 46) { assert.ok(at(m).y < .12, `its middle is ${at(m).y.toFixed(2)} up`); assert.ok(at(m).distanceTo(at(shield[t - 1])) < .004); } }
  }
});
test('he goes over away from the blade in one go, jumps once and lies as he landed', () => {
  for (const { body } of falls) {
    const chest = body.all.map(j => new Vector3(j[3], j[4], j[5])), side = body.all.map(j => new Vector3(j[18] - j[9], j[19] - j[10], j[20] - j[11]).normalize()), end = chest[90], down = body.hit!.tick, way = end.clone().sub(chest[0]).setY(0).normalize();
    assert.ok(down > 18 && down < 32, `he is down at ${down}`); for (let t = 2; t < down; t++) { assert.ok(chest[t].y < chest[t - 1].y + .002, `up at ${t}`); assert.ok(chest[t].clone().sub(chest[t - 1]).dot(way) > -.004, `back at ${t}`); }
    const low = Math.min(...chest.slice(down, down + 4).map(c => c.y)), high = Math.max(...chest.slice(down + 3, down + 12).map(c => c.y)); assert.ok(high - low > .03 && high - low < .14, `he jumps ${(high - low).toFixed(3)}`);
    assert.ok(Math.hypot(end.x - chest[down + 6].x, end.z - chest[down + 6].z) < .06, 'he does not slide on'); assert.ok(side[32].angleTo(side[90]) < .15, `he turns by ${side[32].angleTo(side[90]).toFixed(2)} after that`);
  }
});
