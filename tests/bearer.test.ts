// The third death in headsman.ts: a knight takes the raised sword arm off a shield bearer (bearer.ts, swordarm.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { BEARER } from '../src/game/view/bearer.ts';
import { jointsOf } from '../src/game/view/posing.ts';
import { knightPose, pairUp } from '../src/game/view/headsman.ts';

const at = (m: Matrix4, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), joint = (j: ArrayLike<number>, i: number) => new Vector3(j[i * 3], j[i * 3 + 1], j[i * 3 + 2]);
const pairs = [.82, .94, 1.08].flatMap(z => [-60, -20, 20].map(turn => pairUp({ x: 0, y: 0, z: 0, yaw: -.9, tall: 1.24 }, { x: 0, y: 0, z, yaw: Math.PI + turn * Math.PI / 180, tall: 1.15 }, BEARER)!));

test('the shield stops on the flat of the sword, and the edge goes up through the arm', () => {
  for (const p of pairs) {
    assert.ok(p, 'they are taken'); const inv = BEARER.pose(-11, p).shield!.invert(), sword = knightPose(-11, p).weapon; let near = Infinity;
    for (let z = .04; z < 1.14; z += .02) { const q = at(sword, 0, 0, z).applyMatrix4(inv); if (Math.abs(q.x) < .36 && Math.abs(q.y) < .62) near = Math.min(near, q.z - Math.sqrt(.45 ** 2 - q.x ** 2) + .45); }
    assert.ok(near > -.01 && near < .08, `the sword is ${near.toFixed(3)} before the boards`);
    const j = jointsOf(BEARER.pose(0, p)), [shoulder, elbow, hand] = [3, 4, 5].map(i => joint(j, i)); assert.ok(hand.y > shoulder.y + .2 && elbow.y > shoulder.y, 'his arm is up');
    const edge = [-.5, 0, .5].map(t => at(knightPose(t, p).weapon, .042, 0, at(knightPose(0, p).weapon.invert(), p.neck.x, p.neck.y, p.neck.z).z)); assert.ok(edge[1].distanceTo(p.neck) < .02, `the edge is ${edge[1].distanceTo(p.neck).toFixed(3)} off the arm`); assert.ok(edge[2].y > edge[0].y + .05, 'it goes up');
  }
});
test('the stop, the coil and the cut are moves a man can make, with room for his limbs and clear of a head', () => {
  const way = (m: Matrix4, x: number, z: number) => new Vector3(x, 0, z).transformDirection(m), turn = (a: Vector3, b: Vector3) => a.angleTo(b) * 180 / Math.PI;
  for (const p of pairs) for (let t = -15; t <= 8; t++) {
    const now = knightPose(t, p), before = knightPose(t - 1, p), j = jointsOf(now), was = jointsOf(before), sword = way(now.weapon, 0, 1), swings = turn(sword, way(before.weapon, 0, 1));
    assert.ok(swings < 32, `at ${t} his sword turns ${swings.toFixed(0)} degrees in one tick`); for (const i of [11, 14]) assert.ok(joint(j, i).distanceTo(joint(was, i)) < .21, `at ${t} a foot jumps ${joint(j, i).distanceTo(joint(was, i)).toFixed(2)}`);
    if (t > 0) continue; const him = BEARER.pose(t, p), board = him.shield!, head = joint(jointsOf(him), 2), a = at(now.weapon, 0, 0, .04), long = at(now.weapon, 0, 0, 1.14).sub(a), near = a.addScaledVector(long, Math.min(1, Math.max(0, head.clone().sub(a).dot(long) / long.lengthSq()))).distanceTo(head);
    assert.ok(near > .2, `at ${t} the blade is ${near.toFixed(2)} from his neck`);
    if (t > -13 && t < -9) { // both stand still on the shield: the sword leans to the knight's left, and no knee, foot or arm is in the boards
      assert.ok(sword.x > .15 && sword.y > .9, `the sword leans ${sword.x.toFixed(2)} to the side`); const inv = board.clone().invert();
      for (const [m, n] of [[9, 10], [10, 11], [12, 13], [13, 14], [3, 4], [4, 5], [6, 7], [7, 8]]) for (let s = 0; s <= 1; s += .1) { const q = joint(j, m).lerp(joint(j, n), s).applyMatrix4(inv); if (Math.abs(q.x) > .36 || Math.abs(q.y) > .62) continue; const gap = q.z - Math.sqrt(.45 ** 2 - q.x ** 2) + .45; assert.ok(gap > .06, `at ${t} a limb (${m}) is ${gap.toFixed(2)} from the boards`); }
    }
    // the shield opens like a heavy door: slow to start, and never faster than this
    const opens = turn(way(board, 0, 1), way(BEARER.pose(t - 1, p).shield!, 0, 1)); assert.ok(opens < (t === -9 ? 5 : 17), `at ${t} the shield turns ${opens.toFixed(1)} degrees`);
  }
});
test('the arm with the sword and the shield come to lie flat, however few tries are made at a time', () => {
  const [p] = pairs.slice(4), clear = () => [[p.knight.x, 0, p.knight.z, p.knight.x, 1.5, p.knight.z, .2]], all = BEARER.sheds!(p, () => 0), bits = BEARER.sheds!(p, () => 0); assert.ok(all.to(clear)); while (!bits.to(clear, 2));
  assert.deepEqual(all.weapon!.map(m => m.elements), bits.weapon!.map(m => m.elements)); assert.deepEqual(all.shield.map(m => m.elements), bits.shield.map(m => m.elements));
  const w = all.weapon!.at(-1)!, arm = all.limb.at(-1)!; for (const [what, y] of [['the point', at(w, 0, 0, .7).y], ['the hand', at(arm[2], 0, 0, 0).y], ['the raw end', at(arm[0], 0, 0, 0).y]] as const) assert.ok(y > 0 && y < .16, `${what} lies at ${y.toFixed(2)}`);
  assert.ok(all.shield.at(-1)!.elements[9] < -.95 * 1.15, 'the shield lies on its face'); all.weapon!.forEach((m, i) => i && assert.ok(at(m, 0, 0, 0).distanceTo(at(all.limb[i][2], 0, 0, 0)) < .08, 'the sword stays in its fist'));
});
