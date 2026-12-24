// The siege giant's death: one knee, one arm, and then all of him.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { GiantFall } from '../src/game/view/giantFall.ts';
import * as Poses from '../src/game/view/footPoses.ts';
import { HP, HY, J, LA, LH, LK, LX, LY, LZ, LE, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, newWalk } from '../src/game/view/people.ts';
import { Painter } from '../src/game/view/painter.ts';
import { joint } from '../src/game/view/engines.ts';
import { deathSounds, grounded } from '../src/game/view/deaths.ts';
import { newRecording } from '../src/game/recording.ts';
import { ANIM, QP, QQ, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

const K = 2.36, HIPS = .84 * K;
/** As the battle tips him: slow, then faster, on the ground 2.9 seconds after the blow. `way` is where he falls, seen from where he faces. */
const over = (t: number) => Math.min(1.52, .03 * Math.exp(1.36 * t));
function at(t: number, way: number) {
  const a = over(t), up = new Vector3(Math.sin(way) * Math.sin(a), Math.cos(a), Math.cos(way) * Math.sin(a)), turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up), place = new Vector3(), fall = new GiantFall();
  fall.at(t, place, turn, new Vector3(), 0, K, 0, t > 2.9 ? (t - 2.9) * 60 : -1); J.fill(0); fall.apply(J);
  const root = new Matrix4().compose(place, turn, new Vector3(K, K, K)), chest = joint(new Matrix4(), root, 0, .84 + J[HY], 0, J[TP], J[TY], J[TR]), knee = (right: boolean) => new Vector3(0, -.41, 0).applyMatrix4(joint(new Matrix4(), root, right ? -.105 : .105, .84 + J[HY], 0, right ? J[RH] : J[LH]));
  const hand = (right: boolean) => { const u = joint(new Matrix4(), chest, right ? -.25 : .25, .48, 0, right ? J[RX] : J[LX], right ? J[RY] : J[LY], right ? J[RZ] : J[LZ]); return new Vector3(0, -.255, 0).applyMatrix4(joint(new Matrix4(), u, 0, -.27, 0, right ? J[RE] : J[LE])); };
  const foot = (right: boolean) => new Vector3(0, -.333, 0).applyMatrix4(joint(new Matrix4(), joint(new Matrix4(), root, right ? -.105 : .105, .84 + J[HY], 0, right ? J[RH] : J[LH]), 0, -.41, 0, right ? J[RK] : J[LK]));
  const toes = Math.max(-J[RA], -J[LA]); // feet stretched out behind, as far as the ankles let them
  return { toes, feet: [foot(true), foot(false)], hips: new Vector3().setFromMatrixPosition(chest), head: new Vector3(0, .58, 0).applyMatrix4(chest), knees: [knee(true), knee(false)], hands: [hand(true), hand(false)], up };
}
test('one knee gives, he props himself on that arm, and then he lies at full length where the battle has him', () => {
  for (const way of [0, .9, -1.4, 2.2, -2.8]) {
    const side = way < 0 ? 0 : 1; assert.ok(at(.05, way).hips.y > .72 * K, 'he is on his feet as he is hit');
    const struck = at(1, way), props = at(1.42, way); assert.ok(struck.knees[side].y < .12 * K, `the knee is ${struck.knees[side].y} up when it strikes`); assert.ok(struck.knees[1 - side].y > struck.knees[side].y + .1 * K, 'and the other one is not down');
    assert.ok(props.hands[side].y < .14 * K, `the hand that props him is ${props.hands[side].y} up`); assert.ok(props.hands[1 - side].y > .25 * K, 'and the other holds the wound');
    const lies = at(3.6, way), along = lies.head.clone().sub(lies.hips); assert.ok(along.y < .25 * K && along.dot(lies.up) > .5 * K, `lies folded: ${along.toArray()}`); assert.ok(lies.hips.distanceTo(lies.up.clone().multiplyScalar(HIPS)) < .1 * K, 'the hips are where the battle has them');
    let head = 9; for (let t = 1.1; t < 2.9; t += .05) { const y = at(t, way).head.y; assert.ok(y < head + (t < 1.95 ? .26 : .05) * K /* once he tries to get up */, `rises again at ${t.toFixed(2)}, ${way}`); head = Math.min(head, y); }
  }
});
test('nothing of him jumps on the way', () => {
  for (const way of [0, 1.3, 2.2, -2.8]) for (let t = .02, a = at(t, way); t < 3.4; t += 1 / 60) { const b = at(t + 1 / 60, way); for (const k of ['hips', 'head'] as const) assert.ok(a[k].distanceTo(b[k]) < .26, `${k} ${a[k].distanceTo(b[k]).toFixed(2)} m in a tick at ${t.toFixed(2)}, ${way}`); a = b; }
});
test('the knee is heard, and then all of him', () => {
  const r = newRecording(1, {} as never, { moats: [] } as never); r.bodies = [{ slot: 0, id: 'a', kind: 'unit', type: 'siegeGiant', dims: [.34, 1.71, .34], born: 0, died: Infinity } as BodyMeta];
  for (let tick = 0; tick <= 330; tick += 3) { const a = tick < 60 ? 0 : over((tick - 60) / 60), xf = new Int16Array(STRIDE); xf[1] = (.34 + 1.71 * Math.cos(a)) * QP; xf[3] = Math.sin(a / 2) * QQ; xf[6] = Math.cos(a / 2) * QQ; xf[8] = ANIM.down; r.frames.push({ tick, n: 1, xf }); }
  r.events = [{ tick: 60, type: 'down', id: 'a', contacts: [], observed: '', inferred: 'Struck', pos: [0, 0, 0] }]; r.wounds = [];
  assert.deepEqual(deathSounds(r, 119, 120).map(s => s.name), ['thud']); const heard = deathSounds(r, 121, 260).map(s => s.name); assert.equal(heard[0], 'topple'); assert.ok(heard.includes('beastfall'), 'the breath is pressed out of him');
});
test('he staggers round foot by foot, nothing slides, and he bounces once he is down', () => {
  for (const way of [2.2, -2.8, 0]) { const lifted = [0, 0]; for (let t = .02; t < .98; t += 1 / 60) { const a = at(t, way), b = at(t + 1 / 60, way), on = [0, 1].filter(i => Math.min(a.feet[i].y, b.feet[i].y) < .125 * K); for (const i of [0, 1]) lifted[i] = Math.max(lifted[i], a.feet[i].y); const slip = Math.min(...on.map(i => Math.hypot(a.feet[i].x - b.feet[i].x, a.feet[i].z - b.feet[i].z))); if (t < .66) assert.ok(slip < .03, `both feet slide, ${slip.toFixed(3)} m in a tick at ${t.toFixed(2)}, ${way}`); } assert.ok(Math.min(...lifted) > .17 * K, `a foot stays on the ground: ${lifted.map(x => x.toFixed(2))}`); }
  const low = at(2.9, 1.3).hips.y, up = Math.max(...[1, 3, 5, 7, 9].map(k => at(2.9 + k / 60, 1.3).hips.y)); assert.ok(up > low + .03 * K, `bounces ${(up - low).toFixed(3)} m`);
});
test('he comes to lie flat: hips, thighs, shins and insteps on the earth and both hands beside him', () => {
  for (const way of [0, 1.3, 2.2, -2.8]) { const a = at(4, way); for (const y of [a.hips.y, ...a.knees.map(k => k.y), ...a.feet.map(f => f.y)]) assert.ok(y < .2 * K, `${(y / K).toFixed(2)} of his length up at ${way}`); assert.ok(a.toes < -.7, `the soles stand up: ${a.toes.toFixed(2)}, ${way}`); assert.ok(Math.max(...a.hands.map(h => h.y)) < .16 * K, `a hand hangs in the air at ${way}`); }
});
test('the foot behind the knee he is down on lies along the ground and not in it', () => {
  for (const way of [0, 1.3, 2.2, -2.8]) for (let t = 1.05; t < 2.6; t += .1) { const a = at(t, way), y = a.feet[way < 0 ? 0 : 1].y; assert.ok(y > .02 * K, `the ankle is ${(y / K).toFixed(3)} of his length up at ${t.toFixed(2)}, ${way}`); const toe = Math.min(-J[LA], -J[RA]); assert.ok(toe < -1.2, `the toes point down: ${toe.toFixed(2)}`); }
});
test('under fire he stoops behind his arm and does not squat, so that death takes him from his feet', () => {
  J.fill(0); Poses.shelters(1, 3); assert.ok(J[RK] < 1.3 && J[LK] < 1.3, `knees ${J[RK]}`); assert.ok(J[RE] < -.8 && J[TP] > .25);
});
test('he goes on sinking from the blow, tries to get up from the knee and cannot, and his legs fold one after the other', () => {
  for (const way of [1.3, -1.4]) {
    let hips = at(.02, way).hips.y; for (let t = .1; t < 1; t += .1) { const y = at(t, way).hips.y; assert.ok(y < hips + .04 * K && y < .77 * K, `stands up taller at ${t.toFixed(1)}`); hips = y; }
    // the battle may keep him on the knee for long: here it has not tipped him yet
    const kneels = (t: number) => { const place = new Vector3(), fall = new GiantFall(); fall.at(t, place, new Quaternion(), new Vector3(), 0, K, 0, -1); J.fill(0); fall.apply(J); return { high: place.y / K + .84 + J[HY], lean: J[TP] }; };
    const low = kneels(1.4), tries = kneels(1.72), fails = kneels(2); assert.ok(tries.high > low.high + .045 && tries.lean < low.lean - .1, `he only sits there: ${low.high.toFixed(2)} ${tries.high.toFixed(2)}`); assert.ok(fails.high < tries.high - .04 && fails.lean > tries.lean + .1, 'and sinks back');
    let apart = 0; for (let t = 2.2; t < 2.9; t += .05) { at(t, way); apart = Math.max(apart, Math.abs(J[RK] - J[LK])); } assert.ok(apart > .5, `both legs go out like a plank: ${apart.toFixed(2)}`);
  }
});
test('he is thrown up once as he strikes the ground, no higher than so much weight can be', () => {
  const r = newRecording(1, {} as never, { moats: [] } as never), b = { slot: 0, id: 'a', kind: 'unit', type: 'siegeGiant', dims: [.42, 1.71, .42], born: 0, died: Infinity } as BodyMeta; r.bodies = [b]; r.wounds = [];
  for (let tick = 0; tick <= 330; tick += 3) { const a = tick < 60 ? 0 : over((tick - 60) / 60), xf = new Int16Array(STRIDE); xf[1] = (.42 + 1.71 * Math.cos(a)) * QP; xf[3] = Math.sin(a / 2) * QQ; xf[6] = Math.cos(a / 2) * QQ; xf[8] = tick < 60 ? 0 : ANIM.down; r.frames.push({ tick, n: 1, xf }); }
  r.events = [{ tick: 60, type: 'down', id: 'a', contacts: [], observed: '', inferred: 'Struck', pos: [0, 0, 0] }]; const p = new Painter(), on = grounded(r, 'a')!; p['fallStart'].set([0, 2.1, 0, 0, 0, 0, 1]);
  const high = (tick: number) => { const at = new Vector3(0, .42, 0), turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.52); p['giantFalls'](r, b, newWalk(), 60, tick, at, turn, 1.74 * K, 0); return at.y; };
  const up = Math.max(...[...Array(30).keys()].map(k => high(on + k))) - high(on); assert.ok(up > .03 && up < .14, `he goes up ${up.toFixed(2)} m again`);
});
test('a palm pushes on the raised knee as he tries to rise, and once he is down his arm holds head and shoulders up a moment before they drop', () => {
  for (const way of [0, 1.3, -1.4]) {
    const still = (t: number) => { const place = new Vector3(), turn = new Quaternion(), fall = new GiantFall(); fall.at(t, place, turn, new Vector3(), 0, K, 0, -1); J.fill(0); fall.apply(J); };
    still(1.7); const root = joint(new Matrix4(), new Matrix4(), 0, .84 + J[HY], 0), chest = joint(new Matrix4(), root, 0, 0, 0, J[TP], J[TY], J[TR]), knee = new Vector3(0, -.41, 0).applyMatrix4(joint(new Matrix4(), root, -.105, 0, 0, J[RH])), upper = joint(new Matrix4(), chest, -.25, .48, 0, J[RX], J[RY], J[RZ]), palm = new Vector3(0, -.255, 0).applyMatrix4(joint(new Matrix4(), upper, 0, -.27, 0, J[RE]));
    assert.ok(palm.distanceTo(knee) < .17, `the palm is ${palm.distanceTo(knee).toFixed(2)} from the knee`);
    const [lands, holds, rests] = [2.9, 2.98, 3.3].map(t => at(t, way)); assert.ok(holds!.head.y > rests!.head.y + .08 * K, `head and shoulders drop ${(holds!.head.y - rests!.head.y).toFixed(2)} m after him`); assert.ok(lands!.hips.y < .3 * K, 'his hips are down first');
  }
});
