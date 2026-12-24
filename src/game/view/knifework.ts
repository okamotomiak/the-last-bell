// The grappler and her three knives, up on a wall half a metre thick: from the belt to the hand, from the hand to the man, and what she does in between.
import { ANIM, QS, STRIDE } from '../../sim/tune.ts';
import { frameAt, type Index, type Recording } from '../recording.ts';
import { byChest, legAt, mix, rowAt, seg, SOLE, stand, thrower } from './footPoses.ts';
import { HW, J, RE, LA, OW, OX, OZ, RA, RH, RK, LH, LK, TY } from './people.ts';
import { faceAhead, hookOf } from './rope.ts';

const act = (r: Recording, i: number, slot: number) => slot < r.frames[i].n ? r.frames[i].xf[slot * STRIDE + 8] * 2 / QS : 0;
/** Reads off the recording what her hands need to know of the past, and gives how many knives she has left. */
export function takesKnife(r: Recording | null | undefined, ix: Index | null | undefined, id: string, slot: number, tick: number, at: ArrayLike<number>) {
  thrower.left = 3; thrower.face = thrower.since = thrower.held = undefined; thrower.armed = thrower.up = false; if (!r || !ix) return 3; thrower.face = faceAhead(r, ix, id, tick, at);
  for (const i of ix.tossed) { const t = ix.shots.get(i)!; if (t.what === 'knife' && t.by === id && t.born <= tick) { thrower.left--; thrower.since = tick - t.born; } }
  const hook = hookOf(ix, id, tick); thrower.up = !!hook && Math.abs(at[1] - .84 - (hook.from[1] + hook.vel[1] * (hook.end! - hook.born) / 60 + hook.acc[1] * ((hook.end! - hook.born) / 60) ** 2 / 2)) < .4;
  // a throw that was broken off, because its man went down, goes on at the next one from as far as it had come
  let i = frameAt(r, tick), p = act(r, i, slot); const from = i; if (Math.floor(p) === ANIM.crank) while (i > 0 && Math.floor(act(r, i - 1, slot)) === ANIM.crank && act(r, i - 1, slot) <= p) p = act(r, --i, slot); else i++;
  for (let k = 1; k < 5 && i - k >= 0; k++) { const q = act(r, i - k, slot); if (Math.floor(q) !== ANIM.crank) continue; if (q % 1 > .05 && q % 1 < .54 && (i <= from || tick - r.frames[i - k].tick < 14)) thrower.held = q % 1; break; }
  return thrower.left;
}
/** Hips half turned along the wall and the boots side by side on it, this far to each side: a stride across it would end in the air. */
const ALONG = -.95, APART = .18, MID = -.035;
/** She stands on those two spots whatever the hips do. weight: how far they are over the left boot, out: towards the man, hips: how far round, heel: how far the rear one is off the ground. */
function onWall(h: number, weight: number, out: number, hips: number, heel: number, pitch: number, turn: number, lean: number, head: number) {
  const a = ALONG + hips, s = Math.sin(a), c = Math.cos(a), z = MID + out, ahead = (x: number) => mix((x - weight) * s + (MID - z) * c, (MID - z + Math.sign(x) * .09 * s) / c, .7) /* the leg swings only fore and aft: rather off that spot along the wall than off the wall */, up = .125 * Math.sin(heel) - .085 * (1 - Math.cos(heel)), on = .125 * (1 - Math.cos(heel)) + .085 * Math.sin(heel);
  stand(h, 0, pitch, turn, lean, head, 0, 0, 0, 0); [J[RH], J[RK]] = legAt(ahead(-APART) + on, h - SOLE - up); [J[LH], J[LK]] = legAt(ahead(APART), h - SOLE);
  J[RA] = heel - J[RH] - J[RK]; J[LA] = -J[LH] - J[LK]; J[OX] = weight; J[OZ] = z; J[OW] = a; J[HW] = -.8 * turn;
}
type Rows = readonly (readonly number[])[];
/** Moment, hips up, over the left boot, out, round, rear heel, trunk forward, turned, leaning, head. She sinks back on to the rear leg and coils; then the heel, the hips, the chest, the elbow
 *  and the hand go one after the other, and all of her goes on after the knife. It leaves her at .55. */
const THROW: Rows = [
  [0, .68, 0, 0, 0, 0, .2, -.2, 0, -.1], [.12, .63, -.05, -.01, -.08, 0, .24, -.5, .05, -.1], [.27, .68, -.08, -.03, -.14, 0, .02, -.98, .14, 0], [.38, .71, -.085, -.04, -.16, 0, -.14, -1.12, .16, .04], [.44, .7, -.03, -.01, -.08, .25, -.12, -1.05, .08, .04],
  [.49, .69, .03, .03, .2, .55, .02, -.62, -.02, 0], [.55, .67, .06, .06, .33, .75, .24, .1, -.1, -.1], [.64, .61, .07, .07, .36, .85, .5, .58, -.16, -.32], [.76, .6, .07, .06, .33, .7, .52, .6, -.13, -.34], [.88, .64, .04, .02, .14, .25, .36, .2, -.04, -.22], [1, .68, 0, 0, 0, 0, .2, -.2, 0, -.1]];
/** The hands go with the chest: across, up from the hips, ahead. The right one back past the ribs, up behind the ear, left behind as the shoulder comes round, over, and down across to the other hip. */
const RIGHT: Rows = [[0, -.1, .27, .3], [.12, -.26, .2, .2], [.26, -.46, .46, .02], [.36, -.37, .8, -.08], [.46, -.4, .84, -.13], [.505, -.33, .85, .1], [.55, -.13, .68, .45], [.6, .05, .4, .44], [.68, .22, .1, .32], [.8, .19, .05, .29], [.9, .02, .13, .29], [1, -.1, .2, .28]];
/** The left one points at him while the right goes back, and is pulled in to the ribs as it comes over. */
const LEFT: Rows = [[0, .2, .24, .3], [.12, .34, .36, .36], [.27, .6, .5, .3], [.4, .64, .5, .22], [.47, .52, .4, .26], [.55, .27, .19, .23], [.65, .2, .12, .17], [.8, .2, .13, .18], [1, .2, .24, .3]];
/** The wrist at the hilts in her belt. */
const BELT = [-.17, .12, .2] as const;
/** When it is out of the belt again after a throw, in ticks from the moment the last one left her hand. */
const DRAWN = 48;
const H = new Float32Array(12);
function hands(p: number, atBelt: number, h: number) {
  rowAt(RIGHT, p, H); byChest(true, mix(H[0], BELT[0], atBelt), mix(H[1], BELT[1], atBelt), mix(H[2], BELT[2], atBelt), 1, h); rowAt(LEFT, p, H); byChest(false, H[0], H[1], H[2], 1, h); J[TY] -= J[OW];
}
/** The first knife comes out of the belt as the throw begins. The others she has in her hand by then. */
export function casts(p: number) {
  const nth = 2 - Math.min(2, Math.max(0, thrower.left - (p < .55 ? 1 : 0))), ready = nth > 0 && thrower.since !== undefined; let coil = 0; if (thrower.held !== undefined && p < thrower.held) { coil = seg(p, 0, .1) * (1 - seg(p, thrower.held - .1, thrower.held)); p = thrower.held; }
  const b = rowAt(THROW, p, H), h = b[0] - .02 * nth * seg(p, 0, .2) - .03 * coil; onWall(h, b[1] - .02 * coil, b[2], b[3], b[4], b[5], b[6] - .1 * coil + (nth === 1 ? -.1 : 0) * seg(p, .1, .3) * (1 - seg(p, .8, 1)), b[7], b[8]);
  thrower.armed = p < .55 && (ready || p > .12); hands(p, ready ? 0 : seg(p, 0, .08) * (1 - seg(p, .13, .24)), h);
}
/** Between two throws she comes up, feels for the next hilt, draws it and brings it before her chest, `by` of the way as the walk stops; and as long as she waits her weight goes from boot to boot and she looks for a man. low: crouched, not to be seen. */
export function waits(by: number, time: number, low = 0) {
  if (by <= 0 || !thrower.up && (thrower.left > 2 || thrower.left < 1)) return; const was = J.slice(); J.fill(0);
  if (thrower.held !== undefined && thrower.left) casts(thrower.held); else {
    const s = thrower.since ?? 999, more = thrower.left > 0, belt = more && thrower.since !== undefined ? seg(s, 28, 42) * (1 - seg(s, 51, 66)) : 0, tug = more ? seg(s, 45, 50) * (1 - seg(s, 50, 58)) : 0, a = time * 3.6, w = Math.sin(a), breath = Math.sin(time * 5.1), h = .68 - .06 * Math.sin(a - .7) ** 2 - .05 * belt - .07 * low - .008 * breath;
    onWall(h, .085 * w, .015 * w, -.1 * w - .12 * belt, 0, .2 + .16 * low + .07 * belt + .02 * breath + .1 * Math.cos(a), -.2 - .2 * w - .28 * belt + .2 * tug, -.09 * w + .06 * belt, -.1 - .1 * low + .1 * belt); J[HW] += .3 * Math.sin(time * 1.7) * (1 - belt);
    thrower.armed = more && thrower.left < 3 && s > DRAWN; hands(0, belt, h); J[RE] -= .12 * Math.sin(2 * a) * (1 - belt);
  }
  for (let i = 0; i < J.length; i++) J[i] = mix(was[i], J[i], by);
}
