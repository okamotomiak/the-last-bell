// The grappler and her three knives, up on a wall half a metre thick: from the belt to the hand, from the hand to the man, and what she does in between.
import { ANIM, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import * as THREE from 'three';
import { joint } from './engines.ts';
import { byChest, legAt, HIP, mix, rowAt, seg, SHIN, SOLE, stand, THIGH, thrower } from './footPoses.ts';
import { HP, HW, HY, J, LA, OW, OX, OZ, RA, RH, RK, LH, LK, TP, TR, TY } from './people.ts';
import { faceAhead, hookOf, riseOf } from './rope.ts';

const act = (r: Recording, i: number, slot: number) => slot < r.frames[i].n ? r.frames[i].xf[slot * STRIDE + 8] * 2 / QS : 0;
/** Reads off the recording what her hands need to know of the past, and gives how many knives she has left. */
export function takesKnife(r: Recording | null | undefined, ix: Index | null | undefined, id: string, slot: number, tick: number, at: ArrayLike<number>) {
  thrower.left = 3; thrower.rise = thrower.face = thrower.since = thrower.held = undefined; thrower.armed = thrower.up = false; thrower.low = 0; if (!r || !ix) return 3; thrower.face = faceAhead(r, ix, id, tick, at);
  for (const i of ix.tossed) { const t = ix.shots.get(i)!; if (t.what === 'knife' && t.by === id && t.born <= tick) { thrower.left--; thrower.since = tick - t.born; } }
  const hook = hookOf(ix, id, tick); if (hook) thrower.rise = riseOf(hook, at[1]); thrower.up = Math.abs(thrower.rise ?? 9) < .4;
  if (at[8] < 1) for (let j = frameAt(r, tick), k = j; j >= 0 && tick - r.frames[j].tick < 34; j--) if (Math.floor(act(r, j, slot)) === ANIM.leap) { thrower.low = 1 - seg(tick - r.frames[Math.min(j + 1, k)].tick, 10, 32); break; }
  // a throw that was broken off, because its man went down, goes on at the next one from as far as it had come
  let i = frameAt(r, tick), p = act(r, i, slot); const from = i; if (Math.floor(p) === ANIM.crank) while (i > 0 && Math.floor(act(r, i - 1, slot)) === ANIM.crank && act(r, i - 1, slot) <= p) p = act(r, --i, slot); else i++;
  for (let k = 1; k < 5 && i - k >= 0; k++) { const q = act(r, i - k, slot); if (Math.floor(q) !== ANIM.crank) continue; if (q % 1 > .05 && q % 1 < .54 && (i <= from || tick - r.frames[i - k].tick < 14)) thrower.held = q % 1; break; }
  return thrower.left;
}
const NEAR = new Float32Array(POSE);
/** The battle turns her in one jerk to whatever comes next, and between the leap and the landing it has her standing for a moment. As drawn she begins to turn a little before and ends a little after, and lands as she comes down. */
export function poised(r: Recording, b: BodyMeta, tick: number, a: Float32Array) {
  if (b.slot < 0 || 1 - 2 * (a[3] * a[3] + a[5] * a[5]) < .98 || Math.floor(a[8] + 1e-3) === ANIM.down) return; let y = 0, w = 0; const last = Math.min(b.died - 1, r.frames.at(-1)!.tick), code = Math.floor(a[8]);
  for (let k = -4; k <= 16; k += 4) { const t = tick + k * Math.max(0, Math.min(1, (k < 0 ? tick - b.born : last - tick) / 16)); if (!pose(r, b.slot, t, frameAt(r, t), NEAR)) continue; const same = NEAR[4] * a[4] + NEAR[6] * a[6] < 0 ? -1 : 1; y += NEAR[4] * same; w += NEAR[6] * same; }
  const n = Math.hypot(y, w); if (n > .1) { a[3] = a[5] = 0; a[4] = y / n; a[6] = w / n; }
  if (code !== ANIM.move || a[8] < .48 || a[8] > .5) return; const i = Math.min(frameAt(r, tick) + 1, r.frames.length - 1), then = [i, i + 1].find(j => j < r.frames.length && Math.floor(act(r, j, b.slot)) === ANIM.leap); a[8] = ANIM.leap + (then === undefined ? .5 : Math.max(.5, act(r, then, b.slot) % 1 - (r.frames[then].tick - tick) * .0102));
}
/** Hips half turned along the wall and the boots side by side on it, this far to each side: a stride across it would end in the air. */
const ALONG = -.95, APART = .18, MID = -.07;
/** She stands on those two spots whatever the hips do. weight: how far they are over the left boot, out: towards the man, hips: how far round, heel: how far the rear one is off the ground. */
function onWall(h: number, weight: number, out: number, hips: number, heel: number, pitch: number, turn: number, lean: number) {
  const a = ALONG + hips, s = Math.sin(a), c = Math.cos(a), z = MID + out, ahead = (x: number) => mix((x - weight) * s + (MID - z) * c, (MID - z + Math.sign(x) * .09 * s) / c, .7) /* the leg swings only fore and aft: rather off that spot along the wall than off the wall */, up = .125 * Math.sin(heel) - .085 * (1 - Math.cos(heel)), on = .125 * (1 - Math.cos(heel)) + .085 * Math.sin(heel);
  stand(h, 0, pitch, turn, lean, 0, 0, 0, 0, 0); [J[RH], J[RK]] = legAt(ahead(-APART) + on, h - SOLE - up); [J[LH], J[LK]] = legAt(ahead(APART), h - SOLE);
  J[RA] = heel - J[RH] - J[RK]; J[LA] = -J[LH] - J[LK]; J[OX] = weight; J[OZ] = z; J[OW] = a;
}
const CHEST = new THREE.Matrix4(), NONE = new THREE.Matrix4(), LOOK = new THREE.Vector3();
/** Whatever the trunk does, her eyes stay on the man before her, a little below: only a tenth of the turn is left in the neck. aside: she looks past him. To be called when the chest has its last turn. */
function eyes(aside = 0) {
  joint(CHEST, NONE.identity(), 0, 0, 0, J[TP], J[TY], J[TR]); const to = .1 * (J[TY] + J[OW]) + aside - J[OW]; LOOK.set(Math.sin(to), -.1, Math.cos(to)).normalize().transformDirection(CHEST.invert());
  J[HW] = Math.atan2(LOOK.x, LOOK.z); J[HP] = .5 * J[TP] - Math.asin(LOOK.y);
}
type Rows = readonly (readonly number[])[];
/** Moment, hips up, over the left boot, out, round, rear heel, trunk forward, turned, leaning. She sinks back on to the rear leg and coils; then the heel, the hips, the chest, the elbow
 *  and the hand go one after the other, her weight goes on over the left boot after the knife, and from there she comes up. It leaves her at .55. */
const THROW: Rows = [
  [0, .7, 0, 0, 0, 0, .18, -.25, 0], [.12, .64, -.05, -.01, -.08, 0, .22, -.5, .05], [.27, .68, -.08, -.03, -.14, 0, .02, -.98, .14], [.38, .71, -.085, -.04, -.16, 0, -.14, -1.12, .16], [.44, .7, -.03, -.01, -.08, .25, -.12, -1.05, .08],
  [.49, .69, .03, .03, .2, .55, .02, -.62, -.02], [.55, .67, .06, .05, .33, .75, .22, -.02, -.1], [.64, .63, .075, .06, .36, .85, .4, .24, -.14], [.76, .64, .08, .05, .3, .7, .4, .22, -.12], [.88, .73, .075, .02, .1, .25, .2, -.05, -.07], [1, .79, .065, 0, -.05, 0, .06, -.3, -.05]];
/** The hands go with the chest: across, up from the hips, ahead. The right one back past the ribs, up behind the ear, left behind as the shoulder comes round, over, and down across to the other hip. */
const RIGHT: Rows = [[0, -.1, .27, .3], [.12, -.26, .2, .2], [.26, -.46, .46, .02], [.36, -.37, .8, -.08], [.46, -.4, .84, -.13], [.505, -.33, .85, .1], [.55, -.13, .68, .45], [.6, .05, .4, .44], [.68, .22, .1, .32], [.78, .2, .04, .27], [.9, -.08, -.02, .28], [1, -.28, -.03, .12]];
/** The left one points at him while the right goes back, and is pulled in to the ribs as it comes over. */
const LEFT: Rows = [[0, .2, .24, .3], [.12, .34, .36, .36], [.27, .6, .5, .3], [.4, .64, .5, .22], [.47, .52, .4, .26], [.55, .27, .19, .23], [.65, .2, .12, .17], [.8, .24, .08, .17], [1, .29, .0, .13]];
/** The wrist at the hilts in her belt. */
const BELT = [-.17, .12, .2] as const;
/** In ticks from the moment the last knife left her hand: she stands easy, her hand goes to the belt, the next knife is out, and by the last one she stands with it as the throw begins, which the battle has happen just then. */
const REACHES = 62, DRAWN = 80, READY = 99;
const H = new Float32Array(12);
/** easy: of the way to where the hands hang while she stands and looks. */
function hands(p: number, atBelt: number, h: number, easy = 0) {
  for (const right of [true, false]) { const [x, y, z] = rowAt(right ? RIGHT : LEFT, p, H), [ex, ey, ez] = (right ? RIGHT : LEFT)[(right ? RIGHT : LEFT).length - 1].slice(1), to = right ? atBelt : 0; byChest(right, mix(mix(x, ex, easy), BELT[0], to), mix(mix(y, ey, easy), BELT[1], to), mix(mix(z, ez, easy), BELT[2], to), 1, h); } J[TY] -= J[OW];
}
/** The first knife comes out of the belt as the throw begins. The others she has in her hand by then. */
export function casts(p: number) {
  const nth = 2 - Math.min(2, Math.max(0, thrower.left - (p < .55 ? 1 : 0))), ready = nth > 0 && thrower.since !== undefined; let coil = 0; if (thrower.held !== undefined && p < thrower.held) { coil = seg(p, 0, .1) * (1 - seg(p, thrower.held - .1, thrower.held)); p = thrower.held; }
  const b = rowAt(THROW, p, H), h = b[0] - .02 * nth * seg(p, 0, .2) * (1 - seg(p, .7, 1)) - .03 * coil; onWall(h, b[1] - .02 * coil, b[2], b[3], b[4], b[5], b[6] - .1 * coil + (nth === 1 ? -.1 : 0) * seg(p, .1, .3) * (1 - seg(p, .8, 1)), b[7]);
  thrower.armed = p < .55 && (ready || p > .12); hands(p, ready ? 0 : seg(p, 0, .08) * (1 - seg(p, .13, .24)), h); eyes();
}
/** Between two throws she stands easy, her weight on one hip, and looks for the next man; then she draws, and sinks into the next throw with the knife coming up. With nobody there she stands easy again. low: crouched, not to be seen. */
export function waits(by: number, time: number, low = 0) {
  if (by <= 0 || !thrower.up && (thrower.left > 2 || thrower.left < 1)) return; const was = J.slice(); J.fill(0);
  if (thrower.held !== undefined && thrower.left) casts(thrower.held); else {
    const s = thrower.since ?? 999, more = thrower.left > 0, draws = more && s < 400, down = low * (draws ? seg(s, REACHES, READY) : 1), belt = draws ? seg(s, REACHES, DRAWN - 6) * (1 - seg(s, DRAWN + 1, READY - 4)) : 0, tug = draws ? seg(s, DRAWN - 5, DRAWN) * (1 - seg(s, DRAWN, DRAWN + 9)) : 0, easy = (draws ? 1 - seg(s, REACHES + 4, READY) * (1 - seg(s, READY + 40, READY + 80)) : 1) * (1 - down);
    const breath = Math.sin(time * 3.1), shifts = Math.tanh(2.2 * Math.sin(.8 * time)), hip = easy * mix(1, shifts, seg(s, 150, 200)), looks = draws && s < READY + 40 ? .5 * seg(s, 36, 46) - .95 * seg(s, 52, 64) + .45 * seg(s, 72, 88) : .45 * Math.tanh(2.5 * Math.sin(time * 1.35));
    const height = mix(.7, .79, easy) - .07 * down - .006 * breath; onWall(height, .065 * hip + .012 * Math.sin(time * 2.1), .008 * Math.sin(time * 1.7), -.05 * easy - .1 * belt, 0, mix(.18, .06, easy) + .16 * down + .06 * belt + .022 * breath, -.25 - .05 * easy + .25 * looks * easy - .25 * belt + .22 * tug, -.05 * hip + .05 * belt);
    thrower.armed = more && thrower.left < 3 && s > DRAWN; hands(0, belt, height, easy); eyes(looks);
  }
  for (let i = 0; i < J.length; i++) J[i] = mix(was[i], J[i], by);
}
/** The leap begins in the crouch she waited in on the wall, and `by` of it is still there. Leaping, how high her hips are is hers to say: the longer leg stands on the stone. */
export function springs(by: number, time: number) {
  if (by <= 0 || !thrower.up) return; waits(by, time, 1); const reach = (hip: number, knee: number) => THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee);
  J[HY] = Math.max(reach(J[RH], J[RK]), reach(J[LH], J[LK])) + SOLE - HIP;
}
