import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ANIM } from '../src/sim/tune.ts';
import { joint } from '../src/game/view/engines.ts';
import { J, HY, TP, TR, TY, RX, RY, RZ, RE, GR, GY, OX, OZ } from '../src/game/view/people.ts';
import { special } from '../src/game/view/reinforcePoses.ts';

const act = (code: number, p: number, amp = 0) => { J.fill(0); special('siegeGiant', code, p, 0, amp, 1, .3); };
/** Where the right hand is above the soles, in metres. */
function hand() { const m = new T.Matrix4(), id = new T.Matrix4(); joint(m, id, J[OX], .84 + J[HY], J[OZ], J[TP], J[TY], J[TR]); joint(m, m.clone(), -.25, .48, 0, J[RX], J[RY], J[RZ]); joint(m, m.clone(), 0, -.27, 0, J[RE]); return new T.Vector3(0, -.255, 0).applyMatrix4(m).multiplyScalar(2.36); }

test('the giant takes his hand back low behind his hip and brings it round into somebody half his size, at the moment the battle counts the blow', () => {
  act(ANIM.strike, .38); const from = hand(); assert.ok(from.y < 2.1 && from.z < -.7, `taken back to ${from.toArray()}`); act(ANIM.strike, .55); const h = hand(); assert.ok(h.y < 1.9 && h.z > .8, `lands at ${h.toArray()}`);
});
test('his hands are on the stone from the ground to the throw, and off it after', () => {
  act(ANIM.wall, .3); assert.ok(J[GR] > .99 && J[GY] < .25 && J[TP] > .7, 'stooping'); act(ANIM.wall, .99); assert.ok(J[GR] > .99 && J[TP] < .2, 'upright'); act(ANIM.roof, .42); assert.ok(J[GR] > .99 && J[GY] * 2.36 > 4.4); act(ANIM.roof, .75); assert.ok(J[GR] < .7, 'reaching on after it'); act(ANIM.roof, .98); assert.equal(J[GR], 0);
});
test('no act of his begins or ends with a jump', () => {
  for (const code of [ANIM.wall, ANIM.strike, ANIM.roof]) { let was: number[] | undefined; for (let p = 0; p < 1; p += .01) { act(code, p); const now = [...J.slice(0, 17)]; if (was) for (let i = 0; i < 17; i++) if (i < 5 || i > 12 || J[GR] < .99 /* else the stone says where the arms are */) assert.ok(Math.abs(now[i] - was[i]) < .5, `act ${code} slot ${i} at ${p.toFixed(2)}: ${was[i]} to ${now[i]}`); was = now; } }
});
