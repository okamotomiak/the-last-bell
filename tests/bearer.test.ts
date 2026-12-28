// The third death in headsman.ts: a knight takes the raised sword arm off a shield bearer (bearer.ts, swordarm.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { BEARER } from '../src/game/view/bearer.ts';
import { jointsOf } from '../src/game/view/posing.ts';
import { knightPose, pairUp } from '../src/game/view/headsman.ts';
import { newRecording } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { studio } from './gore.lab.ts';
import { RAPIER } from './lab.ts';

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
    if (t > -13 && t < -9) { // the sword lies across the shield, well over to the knight's left, where that then shoves it, and no knee, foot or arm is in the boards
      assert.ok(sword.x > .3 && sword.y > .75, `the sword leans ${sword.x.toFixed(2)} to the side`); const inv = board.clone().invert();
      for (const [m, n] of [[9, 10], [10, 11], [12, 13], [13, 14], [3, 4], [4, 5], [6, 7], [7, 8]]) for (let s = 0; s <= 1; s += .1) { const q = joint(j, m).lerp(joint(j, n), s).applyMatrix4(inv); if (Math.abs(q.x) > .36 || Math.abs(q.y) > .62) continue; const gap = q.z - Math.sqrt(.45 ** 2 - q.x ** 2) + .45; assert.ok(gap > .06, `at ${t} a limb (${m}) is ${gap.toFixed(2)} from the boards`); }
    }
    // the shield opens like a heavy door: slow to start, and never faster than this
    const opens = turn(way(board, 0, 1), way(BEARER.pose(t - 1, p).shield!, 0, 1)); assert.ok(opens < (t === -9 ? 5 : 17), `at ${t} the shield turns ${opens.toFixed(1)} degrees`);
  }
});
test('the shove drives him down, the blade sticks in the arm and breaks out of it, and he goes on with it into a guard', () => {
  const way = (t: number, p: typeof pairs[number]) => new Vector3(0, 0, 1).transformDirection(knightPose(t, p).weapon), turns = (t: number, p: typeof pairs[number]) => way(t, p).angleTo(way(t - 1, p)) * 180 / Math.PI, hips = (t: number, p: typeof pairs[number]) => joint(jointsOf(knightPose(t, p)), 0), line = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => { let near = Infinity; for (let i = 0; i <= 20; i++) { const q = a.clone().lerp(b, i / 20), k = Math.min(1, Math.max(0, q.clone().sub(c).dot(d.clone().sub(c)) / d.distanceToSquared(c))); near = Math.min(near, q.distanceTo(c.clone().lerp(d, k))); } return near; };
  for (const p of pairs) {
    // Shoved while the two lean on each other: the sword gives way all the time, and he sinks under it and coils.
    for (let t = -10; t <= -8; t++) assert.ok(turns(t, p) > 4, `at ${t} the sword stands still on the shield`); assert.ok(hips(-13, p).y - hips(-6, p).y > .08, 'it drives him down');
    // Steep into the arm, stopped there for two ticks, his shoulder thrown up and back by it, and out of it at speed.
    assert.ok(way(0, p).y > .2, `the blade rises by ${way(0, p).y.toFixed(2)} at the cut`); for (const t of [-1, 0]) assert.ok(turns(t, p) < 6, `at ${t} it turns ${turns(t, p).toFixed(0)} degrees in the arm`); assert.ok(turns(-3, p) > 20 && turns(2, p) > 12, 'it comes in fast and goes out fast');
    const [a, b] = [-2.5, 0].map(t => joint(jointsOf(BEARER.pose(t, p)), 3)); assert.ok(b.distanceTo(a) > .05 && b.y > a.y + .02, `his shoulder moves ${b.distanceTo(a).toFixed(3)}`);
    // It never stands still over his head: down on his right by 18, his hips round with it and a foot behind him.
    for (let t = 1; t <= 24; t++) assert.ok(turns(t, p) > 1.5, `at ${t} the sword stands still`); assert.ok(Math.max(...[16, 18, 20].map(t => way(t, p).y)) < .5, 'it sinks'); assert.ok(joint(jointsOf(knightPose(1, p)), 11).distanceTo(joint(jointsOf(knightPose(13, p)), 11)) > .15, 'he catches himself on the other foot');
    // A foot that carries him stays where it is.
    for (let t = -15; t <= 26; t++) for (const i of [11, 14]) { const [u, v] = [t - 1, t].map(t => { const pose = knightPose(t, p), at = i === 11 ? 3 : 6; return new Vector3(pose.row[at], pose.row[at + 1], pose.row[at + 2]); }); if (Math.max(u.y, v.y) - Math.min(...Array.from({ length: 6 }, (_, k) => knightPose(k, p).row[7])) < .004) assert.ok(u.distanceTo(v) < .03, `at ${t} a foot slides ${u.distanceTo(v).toFixed(3)}`); }
    // The other man's own sword is nowhere near his head, and neither is the knight's blade before it is through.
    for (let t = -16; t <= 0; t += .5) { const him = BEARER.pose(t, p), j = jointsOf(him), neck = joint(j, 2), crown = neck.clone().add(neck.clone().sub(joint(j, 1)).setLength(.2)); const own = line(at(him.weapon, 0, 0, .05), at(him.weapon, 0, 0, .7), neck, crown); assert.ok(own > .17, `at ${t} his sword is ${own.toFixed(2)} from his head`); const k = knightPose(t, p).weapon, near = line(at(k, 0, 0, .12), at(k, 0, 0, 1.17), joint(j, 0), neck); assert.ok(near > .27, `at ${t} the blade is ${near.toFixed(2)} from his trunk`); }
  }
});
test('the arm with the sword and the shield come to lie flat, however few tries are made at a time', () => {
  const [p] = pairs.slice(4), clear = () => [[p.knight.x, 0, p.knight.z, p.knight.x, 1.5, p.knight.z, .2]], all = BEARER.sheds!(p, () => 0), bits = BEARER.sheds!(p, () => 0); assert.ok(all.to(clear)); while (!bits.to(clear, 2));
  assert.deepEqual(all.weapon!.map(m => m.elements), bits.weapon!.map(m => m.elements)); assert.deepEqual(all.shield.map(m => m.elements), bits.shield.map(m => m.elements));
  const w = all.weapon!.at(-1)!, arm = all.limb.at(-1)!; for (const [what, y] of [['the point', at(w, 0, 0, .7).y], ['the hand', at(arm[2], 0, 0, 0).y], ['the raw end', at(arm[0], 0, 0, 0).y]] as const) assert.ok(y > 0 && y < .16, `${what} lies at ${y.toFixed(2)}`);
  assert.ok(all.shield.at(-1)!.elements[9] < -.95 * 1.15, 'the shield lies on its face'); all.weapon!.forEach((m, i) => i && assert.ok(at(m, 0, 0, 0).distanceTo(at(all.limb[i][2], 0, 0, 0)) < .08, 'the sword stays in its fist'));
});
test('played out of a real fight, his arm goes into it without a jump and his sword past his head', async () => {
  // In this one his arm has more than half a turn to go, and the short way round changes on the way.
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), seed = 10589, T0 = 1085, field = { ...bp, seed, units: [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: `knight-0${i + 1}`, kind: 'knight', x, y: 0, z: -2 - i % 2, yaw: 0 })) }, plan = { ...scenario, seed, groups: [{ t: 0, count: 12, type: 'shield' }] }, sim = new Simulation(RAPIER, field, plan, {});
  for (let i = 0; i < T0 + 60 && !sim.ended; i++) sim.step(); const r = Object.assign(newRecording(1, field, plan), sim.drain()); sim.free(); const kill = r.wounds!.find(w => w.tick === T0 && w.last && w.part === 'armR')!; assert.ok(kill, 'the fight goes as it did');
  const s = await studio(r), people = s.people, { draw } = people, last = new Map<string, any>(); people.draw = function (...a: any[]) { const id = a[25], m = this.model(a[0], a[8]), n = m?.n ?? 0, tool = (this.gearing as any)[a[0] === 'knight' ? 'longsword' : 'sword'], k = tool.n, taken = !!this.brawl; (draw as any).apply(this, a); if (!this.rehearsing && !this.hidden && (id === kill.id || id === kill.by)) last.set(id, { m, n, tool, k, taken }); };
  const see = (id: string, t: number) => { s.at(T0 + t); const { m, n, tool, k, taken } = last.get(id); return { b: m.bones(n).map((b: Matrix4) => b.clone()) as Matrix4[], w: new Matrix4().fromArray(tool.mesh.instanceMatrix.array, k * 16), taken }; }; let before: ReturnType<typeof see> | undefined, seen = 0;
  for (let t = -16; t < 0; t += .5) { const now = see(kill.id, t); if (now.taken) seen++; for (const j of before ? [2, 3, 10] : []) { const far = at(now.b[j], 0, 0, 0).distanceTo(at(before!.b[j], 0, 0, 0)); assert.ok(far < .2, `at ${t} joint ${j} of his arm jumps ${far.toFixed(2)}`); } before = now; if (t < -14.5) continue; const head = at(now.b[1], 0, .08, 0), hilt = at(now.w, 0, 0, .05), blade = at(now.w, 0, 0, .7).sub(hilt), near = hilt.addScaledVector(blade, Math.min(1, Math.max(0, head.clone().sub(hilt).dot(blade) / blade.lengthSq()))).distanceTo(head); assert.ok(near > .15, `at ${t} his sword is ${near.toFixed(2)} from the middle of his head`); }
  // Nothing is recorded past 60: the knight stays where that left him instead of jumping back to where he struck.
  let hips: Vector3 | undefined; for (let t = 56; t <= 90; t++) { const now = at(see(kill.by!, t).b[0], 0, 0, 0); if (hips) assert.ok(now.distanceTo(hips) < .15, `at ${t} the knight jumps ${now.distanceTo(hips).toFixed(2)}`); hips = now; }
  assert.ok(seen > 25, 'it is played'); s.painter.dispose();
});
