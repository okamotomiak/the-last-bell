import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ANIM } from '../src/sim/tune.ts';
import { joint } from '../src/game/view/engines.ts';
import { J, HY, TP, TR, TY, RX, RY, RZ, RE, LX, LE, GL, GP, GR, GW, GX, GY, GZ, OX, OZ } from '../src/game/view/people.ts';
import { special } from '../src/game/view/reinforcePoses.ts';
import { club } from '../src/game/view/clubwork.ts';
import { CLUBS } from '../src/sim/clubs.ts';
import { palm, PITCH } from '../src/sim/irregulars.ts';
import { RH, RK, LH, LK } from '../src/game/view/people.ts';

const act = (code: number, p: number, amp = 0) => { J.fill(0); special('siegeGiant', code, p, 0, amp, 1, .3); };
/** Where the right hand is above the soles, in metres. */
function hand() { const m = new T.Matrix4(), id = new T.Matrix4(); joint(m, id, J[OX], .84 + J[HY], J[OZ], J[TP], J[TY], J[TR]); joint(m, m.clone(), -.25, .48, 0, J[RX], J[RY], J[RZ]); joint(m, m.clone(), 0, -.27, 0, J[RE]); return new T.Vector3(0, -.255, 0).applyMatrix4(m).multiplyScalar(2.36); }

test('the giant takes his hand back wide at the height of his ribs, where it is seen, and brings it round into the chest of somebody half his size, then on and up, at the moment the battle counts the blow', () => {
  act(ANIM.strike, .38); const from = hand(); assert.ok(from.y > 2.2 && from.x < -1.5 && from.z < -.7, `taken back to ${from.toArray()}`); act(ANIM.strike, .55); const h = hand(); assert.ok(h.y < 1.9 && h.y > 1 && h.z > .8, `lands at ${h.toArray()}`); act(ANIM.strike, .72); assert.ok(hand().y > h.y + .5 && hand().x > .5, 'goes through and up');
});
test('his hands are on the stone from the ground to the throw, and off it after', () => {
  act(ANIM.wall, .3); assert.ok(J[GR] > .99 && J[GY] < .25 && J[TP] > .7, 'stooping'); act(ANIM.wall, .99); assert.ok(J[GR] > .99 && J[TP] < .2, 'upright'); act(ANIM.roof, .42); assert.ok(J[GR] > .99 && J[GY] * 2.36 > 4.2); act(ANIM.roof, .75); assert.ok(J[GR] < .7, 'reaching on after it'); act(ANIM.roof, .98); assert.equal(J[GR], 0);
});
test('both arms are thrown out after the stone, and his weight goes with them', () => {
  act(ANIM.roof, .55); const at = hand(), lean = J[TP]; assert.ok(at.z > 1.1 && at.y > 3.7, `lets go at ${at.toArray().map(x => x.toFixed(1))}`); act(ANIM.roof, .68); const on = hand(); assert.ok(J[GR] < .01 && on.z > 2 && on.y > 1.8, `hand at ${on.toArray().map(x => x.toFixed(1))}`); assert.ok(Math.abs(J[RX] - J[LX]) < .15 && Math.max(Math.abs(J[RE]), Math.abs(J[LE])) < .7, 'both alike, and long');
  act(ANIM.roof, .78); assert.ok(J[TP] > lean + .4 && hand().y < 3, 'heavy and forward, the hands no higher than his head');
});
test('no act of his begins or ends with a jump', () => {
  for (const code of [ANIM.wall, ANIM.strike, ANIM.roof]) { let was: number[] | undefined; for (let p = 0; p < 1; p += .01) { act(code, p); const now = [...J.slice(0, 17)]; if (was) for (let i = 0; i < 17; i++) if (i < 5 || i > 12 || J[GR] < .99 /* else the stone says where the arms are */) assert.ok(Math.abs(now[i] - was[i]) < .5, `act ${code} slot ${i} at ${p.toFixed(2)}: ${was[i]} to ${now[i]}`); was = now; } }
});
/** Where the far end of the pole in his hands is above the soles and ahead of him, in metres, and its butt. */
const pole = () => { const m = new T.Matrix4(), a = new T.Matrix4(), id = new T.Matrix4(); joint(a, id, J[GX], J[GY], J[GZ], 0, J[GW]); joint(m, a, 0, 0, 0, J[GP]); const n = Math.min(club.len * .85, 2.2 / 2.36); return new T.Vector3(0, 0, n).applyMatrix4(m).multiplyScalar(2.36); };
test('a club meets the wall at the moment the battle counts the blow, and is never on the other side of it', () => {
  for (const long of [1.4, 2.4, 3.6, 4.8]) { Object.assign(club, { on: true, len: long / 2.36, rad: .085, since: 999, off: 2, high: 1.15 }); let far = -9, at = 0; for (let p = 0; p < 1; p += .01) { act(CLUBS.breach, p); const z = pole(); if (z.y < 3 && z.z > far) { far = z.z; at = p; } }
    assert.ok(far < 2.12, `${long} m: ${far} m ahead at ${at}`); act(CLUBS.breach, .55); if (long > 1.5) assert.ok(pole().z > 1.85, `${long} m: reaches ${pole().z}`); act(CLUBS.breach, .38); assert.ok(pole().z < .3, 'wound up beside and behind him'); } club.on = false;
});
test('he picks a pole up off the ground, rests it on his shoulder, and brings it down on people from over his head', () => {
  Object.assign(club, { on: true, len: 1, rad: .085, since: 999 }); act(CLUBS.grab, .42); assert.ok(J[GR] > .99 && J[GY] * 2.36 < .45, 'down to it'); act(CLUBS.grab, .99); assert.ok(J[GL] < .05 && pole().y > 3 && pole().z < 0, 'over the shoulder');
  act(CLUBS.smash, .4); assert.ok(J[GL] > .9 && J[GY] * 2.36 > 3.9, 'over his head'); act(CLUBS.smash, .55); const e = pole(); assert.ok(e.y < 1.7 && e.z > 1.8, `comes down at ${e.toArray().map(x => x.toFixed(1))}`); club.on = false;
});
test('his fist lands on the wall when the blow counts, lower if the wall is', () => {
  club.low = 0; act(CLUBS.pound, .55); const h = hand(); assert.ok(h.z > 1.1 && h.y > 2, `${h.toArray()}`); club.low = 1; act(CLUBS.pound, .55); assert.ok(hand().y < h.y - .7, `${hand().toArray()}`); club.low = 0;
});
test('the club is taken up, swung and brought back without a jump', () => {
  Object.assign(club, { on: true, len: 1, since: 999, off: 2, high: 1.15 }); for (const code of [CLUBS.grab, CLUBS.breach, CLUBS.smash, CLUBS.sweep, CLUBS.pound]) { let was: number[] | undefined; for (let p = 0; p < 1; p += .01) { act(code, p); const now = [...J.slice(0, 5), ...J.slice(13, 17), J[GX], J[GY], J[GZ], J[GP] / 2, J[GW] / 2]; if (was) for (let i = 0; i < now.length; i++) assert.ok(Math.abs(now[i] - was[i]) < .5, `act ${code} slot ${i} at ${p.toFixed(2)}: ${was[i]} to ${now[i]}`); was = now; } } club.on = false;
});
test('the sweep comes round level from behind his right side to his left, at the height of a chest', () => {
  Object.assign(club, { on: true, len: 1, rad: .085, since: 999 }); act(CLUBS.sweep, .4); assert.ok(pole().x < -1.5 && pole().z < 0, 'wound up'); let was = -9;
  for (let p = .47; p < .64; p += .01) { act(CLUBS.sweep, p); const e = pole(); assert.ok(e.y > .8 && e.y < 2 && J[GL] > .9, `${e.y} m up at ${p.toFixed(2)}`); assert.ok(e.x > was, 'one way all along'); was = e.x; }
  act(CLUBS.sweep, .55); assert.ok(pole().z > 2.4 && Math.abs(pole().x) < 1, `ahead of him as it counts: ${pole().toArray().map(x => x.toFixed(1))}`); act(CLUBS.sweep, .7); assert.ok(pole().x > 1.5, 'and through'); club.on = false;
});
test('he crushes a stone with both hands, winds up on one leg with his right side back, and the pieces leave a hand that is where the battle has them', () => {
  const legs = () => [[RH, RK], [LH, LK]].map(([a, b]) => .107 + .41 * Math.cos(J[a]) + .333 * Math.cos(J[a] + J[b])), at = (p: number) => { act(ANIM.shield, p); J[HY] = Math.max(...legs()) - .84; return hand(); }; // the hips are as high as the longer leg
  for (let p = 0; p < PITCH.goes; p += .02) { const h = at(p), q = new T.Vector3(...palm(p)); assert.ok(h.distanceTo(q) < .46, `${h.distanceTo(q).toFixed(2)} m off at ${p.toFixed(2)}`); }
  at(.55); assert.ok(J[TY] < -.9 && legs()[0] - legs()[1] > .2, 'turned away, the left foot off the ground'); assert.ok(at(.64).z < -.4, 'the arm comes last'); const go = at(PITCH.goes); assert.ok(go.z > .8 && go.y > 3.3, `lets go at ${go.toArray().map(x => x.toFixed(1))}`); assert.ok(at(.8).y < 2 && J[TP] > .6, 'and right over after it');
  let was: number[] | undefined; for (let p = 0; p < 1; p += .01) { act(ANIM.shield, p); const now = [J[TP], J[TR], J[TY], J[RH], J[RK], J[LH], J[LK], J[OZ]]; if (was) now.forEach((x, i) => assert.ok(Math.abs(x - was![i]) < .35, `${i} jumps at ${p.toFixed(2)}`)); was = now; }
});
