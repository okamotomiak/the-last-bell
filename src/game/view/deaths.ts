// How a body goes down before it lies there. The battle owns where it is and which way it tips; this is what it does on the way.
// Everything comes from the recording and the tick, so a rewind shows the same death.
import { FLAT, pulledDown } from './brawl.ts';
import { bowDown, DOWN, fallOf } from './unhorsed.ts';
import type * as THREE from 'three';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, hash, wrap } from '../../sim/math.ts';
import { hulk } from '../../sim/roster.ts';
import { ANIM, HZ, QP, QQ, QS, STRIDE, type SimEvent } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import type { SoundName } from '../sound.ts';
import { POSE, frameAt, indexOf, pose, since, type Recording } from '../recording.ts';
import { BACK, FACE } from './fall-data.ts';
import { BITE, HURLED, WRING, fateAt, type Fate } from './gore.ts';
import { wring } from './bites.ts';
import { kneels, SUNK, tornOff } from './creatureLimbs.ts';
import { joint } from './engines.ts';
import { REEL } from './giant-data.ts';
import { woman } from './cast.ts';
import { HP, HW, HY, J, LE, LH, LK, RA, LA, LX, LY, LZ, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';
import { giantAct } from './reinforcePoses.ts';
import { REELS } from './giantFall.ts';
import { drops } from './zombiePoses.ts';
import { riddenOf, STRIKES as THROWN } from './ridden.ts';
import { felledOf, landsAt } from './plateFell.ts';
import { downAt, falling, shotOf, sooner, sprawls, struck, type Shot } from './shot.ts';

const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The last wound decides how they go. `how` tells an arrow from an edge, `yaw` is the way it travelled: 0 when it came from behind. */
export type Last = Pick<Wound, 'part' | 'how' | 'yaw'> | undefined;
// HY, TP, TY, TR, HP, then RX, RZ, RE, LX, LZ, LE, RH, RK, LH, LK of people.ts, in the order of the recorded rows. Written out: that file loads this one first.
const SLOTS = [0, 1, 3, 2, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15, 16];
const ROW = new Float32Array(SLOTS.length);

/** The legs of whoever goes over backwards. His hips only ever sink, faster and faster. One foot stays where it is, the other steps back under him to catch him and gives way. */
function backs(s: Shot, t: number, e: ArrayLike<number>, weight: number) {
  const back = Math.asin(clamp(e[9] / Math.hypot(e[8], e[9], e[10]), -1, 1)), k = weight * seg(t, .03, .12) * (1 - seg(back, 1.35, 1.57));
  const hips = Math.min(.8 - .68 * clamp((t - .06) / (downAt(s) - .07), 0, 1) ** 1.4, .12 + .68 * (1 - seg(back, .05, 1.3))) /* before his back is level he sits on the ground */, long = mix(hips / Math.cos(clamp(back, -.5, 1)), STAND, seg(back, .3, .95)) /* the seat comes down behind his heels, not on them */, gone = long * Math.sin(back), first = hash(Math.round(s.seed * 9973), 80) < .5, strides = seg(t, .04, .25), step = .52 * strides, air = .1 * Math.sin(Math.PI * strides);
  J[HY] = mix(J[HY], long - STAND, k); const on = seg(t, .2, .35) * weight; J[TP] = mix(J[TP], Math.min(J[TP], .12 + .15 * back), on); /* his back goes along, it does not stay upright and then whip down */
  for (const right of [true, false]) { const at = gone + (right === first ? -.06 - step : .14), h = Math.max(.06, hips - .08 - (right === first ? air : 0)), reach = clamp(Math.hypot(at, h), .2, .825), bend = Math.acos(clamp((reach * reach - .41 * .41 - .42 * .42) / (2 * .41 * .42), -1, 1));
    J[right ? RH : LH] = mix(J[right ? RH : LH], clamp(back - Math.atan2(at, h) - Math.asin(clamp(.42 * Math.sin(bend) / reach, -1, 1)), -2, .6), k); J[right ? RK : LK] = mix(J[right ? RK : LK], bend, k); }
}
/** Sinks to the knees, folds, sits down or drops like a sack, and gives way to the body lying down as it tips. `e` is the root of the body, t the seconds since the blow, `weight` less while they hang in the air. */
export function dying(e: ArrayLike<number>, t: number, type: string, seed: number, w: Last, weight = 1, /** the head is off, or the neck broken, or gone under a weight that drops them there and then */ skull?: 'gone' | 'neck' | 'under' | 'reels', /** something lies on them or has them in its jaws */ held?: unknown, /** what an arrow did to them first */ shot?: Shot, /** how much of the way the back stays upright while the body tips */ stays = 1) {
  if (shot) { const up = weight * seg(Math.abs(e[5]), .03, .71); dying(e, sooner(shot, falling(shot, t)) * (shot.over ? 1.25 : 1), type, seed, shot.over ? { ...w!, part: 'body' } : w, weight * seg(t, shot.holds - .06, shot.holds + .12), skull, shot.over || held, undefined, shot.over ? .3 : 1); if (shot.over) { /* thrown over, he does not sink down on his heels first */ const give = 1 - .7 * seg(Math.abs(e[5]), .03, .5); for (const i of [HY, RH, RK, LH, LK]) J[i] *= give; } sprawls(shot, t, 1 - seg(Math.abs(e[5]), .03, .6)); struck(shot, t, up); if (shot.over && shot.fall !== 'limp') { const on = seg(t, .08, downAt(shot) + .06), sits = Math.sin(Math.PI * on ** .8) * weight; J[TP] += -.06 * up * seg(t, .06, .2) - .12 * sits; /* once he is going over he does not straighten up again, but his seat gives way under him and comes down first, no plank does that */ J[HP] += .35 * sits; backs(shot, t, e, weight); } if (up > 0) { /* on his soles or his heels, never lifted onto his toes */ const lean = Math.asin(clamp(-e[9], -1, 1)), k = seg(up, .1, .5) * seg(t, 0, .06); J[RA] = mix(J[RA], clamp(-J[RH] - J[RK] - lean, -.9, .6), k); J[LA] = mix(J[LA], clamp(-J[LH] - J[LK] - lean, -.9, .6), k); } return; }
  const upright = weight * seg(Math.abs(e[5]), .03, .71); if (upright <= 0) return;
  // a knock to the head that has not broken the neck through yet: he stays up on it until the second crack, and only then drops
  if (skull === 'reels') { dying(e, Math.max(0, t - HELD), type, seed, w, weight, 'neck', held); stagger(t, upright * seg(t, 0, .02) * (1 - seg(t, HELD + .02, HELD + .14)), Math.sign(Math.sin(w?.yaw ?? 1)) || 1);
    return; }
  const r = (i: number) => hash(Math.round(seed * 9973), i), part = w?.part ?? 'body', how = w?.how ?? 'cut', behind = skull !== 'under' && Math.cos(w?.yaw ?? Math.PI) > .35, arrow = how === 'arrow' || how === 'bolt';
  // how far it has tipped forwards already, and sideways
  const pitch = stays * Math.asin(clamp(-e[9], -1, 1)), side = stays * Math.asin(clamp(e[1], -1, 1)), limp = (part === 'head' || skull === 'gone') && !hulk(type), dead = type === 'zombie';
  if (type === 'siegeGiant') { // reels, throws his arms up and sinks to his knees while the battle still has him standing, then goes over
    giantAct(REEL, t / 2.4, upright * seg(t, 0, .25)); const low = (h: number, k: number) => .41 * Math.cos(h) + Math.max(.07, .333 * Math.cos(h + k) + .107);
    J[HY] = mix(J[HY], Math.max(low(J[RH], J[RK]), low(J[LH], J[LK])) - .85, upright); return;
  }
  if (hulk(type)) {
    // It stands a moment too long, beats the air for its balance and goes over in one piece.
    const k = upright * seg(t, .05, .5), beat = t * 5.2 + seed * 6;
    J[HY] = mix(J[HY], -.05, k); J[TP] = mix(J[TP], .24 * Math.sin(t * 2.7) - .5 * pitch, k); J[TR] = mix(J[TR], .16 * Math.sin(t * 2.1 + 1), k); J[HP] = mix(J[HP], -.2 + .35 * seg(t, .5, 1.4), k);
    J[RX] = mix(J[RX], -1.1 + .75 * Math.sin(beat), k); J[LX] = mix(J[LX], -.9 + .75 * Math.sin(beat + 2.4), k); J[RZ] = mix(J[RZ], -.95, k); J[LZ] = mix(J[LZ], .95, k); J[RE] = mix(J[RE], -.45, k); J[LE] = mix(J[LE], -.5, k);
    J[RH] = mix(J[RH], -.16 - pitch, k); J[LH] = mix(J[LH], .12 - pitch, k); J[RK] = mix(J[RK], .3, k); J[LK] = mix(J[LK], .14, k); return;
  }
  // which way: the wound says first, and the battle as soon as it tips
  const lean = Math.hypot(e[1], e[9]), first = limp ? .5 : behind ? 1 : arrow ? .1 : part === 'body' ? .95 : r(1) < .5 ? .85 : .2;
  const face = mix(first, seg(-e[9] / Math.max(lean, .01), -.5, .4), seg(lean, .12, .42));
  let s = t / ((limp ? .62 : skull === 'under' ? .72 : arrow ? 1.45 : 1.12) * (.86 + .34 * r(2)));
  // an orc gets half way up again, and staggers on
  if (type === 'orc' && !limp) s -= .3 * Math.sin(Math.PI * seg(t, .34, .98));
  const x = clamp(s, 0, 1) * (FACE.length - 1.001), i = Math.floor(x), f = x - i;
  for (let n = 0; n < SLOTS.length; n++) ROW[n] = mix(mix(BACK[i][n], BACK[i + 1][n], f), mix(FACE[i][n], FACE[i + 1][n], f), face) / 100;
  // recorded people rest on their hands. These have other uses for them
  const hold = seg(t, .07, .24) * (1 - seg(s, .5, .85)), hung = limp || dead;
  const arm = (right: boolean, fore: number, out: number, bend: number, turn: number, by: number) => { const o = right ? 5 : 8, q = right ? -1 : 1; ROW[o] = mix(ROW[o], fore, by); ROW[o + 1] = mix(ROW[o + 1], q * out, by); ROW[o + 2] = mix(ROW[o + 2], bend, by); J[right ? RY : LY] = -q * turn * by * upright; };
  if (hung) { const loose = seg(t, 0, .2) * (1 - seg(s, .8, 1)); arm(true, .12 - .3 * r(4), .16 + .3 * r(5), -.18 - .5 * r(6), 0, loose); arm(false, .1 - .3 * r(7), .16 + .3 * r(8), -.2 - .5 * r(9), 0, loose); ROW[4] = mix(ROW[4], .75, loose); ROW[1] *= limp ? .55 : .8; ROW[3] += (r(10) - .5) * (dead ? 1.1 : .5) * loose;
    // no two alike: one knee goes before the other, and which is up to them
    const early = r(12) < .5 ? 12 : 14, stiff = skull === 'gone' ? loose * (1 - .8 * seg(t, .1, .28)) : 0; if (limp) ROW[26 - early] *= 1 - .45 * seg(t, 0, .1) * (1 - seg(s, .5, .9));
    // without a head the legs lock for a moment, then one knee gives and the rest follows
    if (stiff) { ROW[0] = mix(ROW[0], -.04, stiff); ROW[1] = mix(ROW[1], .06, stiff); ROW[11] = mix(ROW[11], -.06, stiff); ROW[13] = mix(ROW[13], .05, stiff); ROW[12] = mix(ROW[12], .1, stiff); ROW[14] = mix(ROW[14], .1, stiff); const by = seg(t, .1 + .14 * r(13), .42) * (.6 + .6 * r(13)) * stiff; ROW[early] += .85 * by; ROW[early - 1] -= .45 * by; }
    // a broken neck drops them sideways over the knee that went first, the head loose on the shoulder
    else if (skull === 'neck') { const way = Math.abs(e[1]) > .06 ? Math.sign(e[1]) : seed < .5 ? -1 : 1, over = seg(t, .04, .3) * (1 - seg(s, .75, 1)); ROW[2] += way * .35 * over; ROW[3] += way * .55 * over; ROW[4] = mix(ROW[4], .1, over); }
  }
  else if (behind) { const thrown = seg(t, .02, .22) * (1 - seg(t, .34, .66)), up = r(3); ROW[1] = mix(ROW[1], -.34, thrown); ROW[4] = mix(ROW[4], -.55, thrown); const fling = e[13] > UP ? .3 : 1; /* up on a wall that would make a leap of it */ arm(true, (-1.5 - .7 * up) * fling, .75 * fling, -.4, 0, thrown); arm(false, (-2.1 + .7 * up) * fling, .75 * fling, -.5, 0, thrown); }
  else if (part === 'armL' || part === 'armR') { const hurt = part === 'armR'; arm(!hurt, -.4, -.34, -1.3, 1, hold) /* the hand to the other arm, below the face */; arm(hurt, -.12, .1, -.75, .3, hold); }
  else if (part === 'legL' || part === 'legR') {
    const right = part === 'legR', give = seg(t, .03, .3) * (1 - seg(s, .55, 1)); arm(right, -.62, .02, -.35, .2, hold); arm(!right, -1.1, .95, -.5, 0, hold);
    // the bad leg folds, the good one holds a little longer, and it turns them
    ROW[right ? 12 : 14] += .55 * give; ROW[right ? 14 : 12] *= 1 - .35 * give; ROW[2] += (right ? -1 : 1) * .55 * give; ROW[3] += (right ? 1 : -1) * .22 * give;
  }
  else if (arrow) { arm(true, -.68, -.12, -2.02, .75, hold); arm(false, r(4) < .5 ? -.5 : -.95, r(4) < .5 ? -.05 : .8, r(4) < .5 ? -1.9 : -.6, r(4) < .5 ? .7 : 0, hold); }
  else { arm(true, -.3 - .2 * r(4), -.06, -1.42, .95, hold); arm(false, -.22 - .2 * r(5), -.04, -1.55, .95, hold); ROW[1] += .2 * hold; }
  if (dead) { ROW[11] += .3 * Math.sin(t * 9 + seed * 6) * (1 - seg(t, .3, .9)); ROW[13] -= .4 * r(11); }
  if (skull !== 'under' && !held) kneel(e, t, r, limp, skull === 'gone' ? .08 : 0, part === 'legR' ? 11 : part === 'legL' ? 13 : r(12) < .5 ? 11 : 13, upright);
  // the recording knows only the world, the joints hang from a body that tips
  if (stays < 1) ROW[0] *= seg(Math.abs(e[5]), 0, 1); // hips let down along a body that is half over would shoot out towards the feet
  ROW[1] -= pitch; ROW[3] -= .7 * side; ROW[11] -= pitch; ROW[13] -= pitch;
  const k = upright * seg(t, 0, .2); for (let n = 0; n < SLOTS.length; n++) J[SLOTS[n]] = mix(J[SLOTS[n]], ROW[n], k);
  J[HW] *= 1 - k;
  if (skull === 'gone' && how === 'blow') { const dip = upright * Math.sin(Math.PI * seg(t, 0, .18)); /* what burst the head goes down through him first: the knees give and catch once */ J[HY] -= .085 * dip; J[TP] += .16 * dip; J[RH] -= .46 * dip; J[LH] -= .46 * dip; J[RK] += .92 * dip; J[LK] += .92 * dip; }
  if (dead && !skull && !held) drops(t, seed, face, pitch, upright * seg(t, 0, .08) * (1 - seg(e[13], .3, UP)));
}

/** The battle keeps some standing for a second after their death. Nobody waits for the fall crouched over his heels: the knees give, first the one and then the other, come down on the
    ground with the shins behind them, and from there he goes over without a stop: the back bends and the head hangs, the shoulders go ahead of the slow capsule the way it is tipping, and
    the knees stay where they are until he is nearly down. `first` is the thigh in ROW that goes first, `late` how long the legs still lock. */
/** Seconds he is still on his feet after such a knock: when the second crack is heard, see fateOf in gore.ts. */
export const HELD = 42 / 60;
/** How far such a knock has thrown him by then, in metres: off his feet at once, and caught in two steps. */
export const reeled = (t: number) => .32 * (1 - Math.exp(-Math.max(0, t) * 11)) + .26 * seg(t, .24, .58);
/** Two steps: when the foot leaves the ground, when it is down again, and how far on that is. */
const STEPS = [[.03, .2, .42], [.3, .56, .72]] as const;
/** The rock throws head and shoulders over away from it, `to` 1 for his left and -1 for his right, and he goes after them: the near foot catches him, the other comes past it, and there
    he stands and sways. A hand comes up to the side of his neck. It hardly gets there: the neck gives. */
function stagger(t: number, k: number, to: number) {
  if (k <= 0) return; const hit = seg(t, -.01, .05) * (1 - seg(t, .22, .6)), wild = seg(t, .02, .1) * (1 - seg(t, .26, .44)), hand = seg(t, .38, .6), sway = seg(t, .44, .56) * Math.sin((t - .44) * 9), gone = reeled(t);
  const set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
  set(TR, -to * (.62 * hit + .12 * wild + .09 * sway)); set(TY, to * (.55 * hit + .2 * wild)); set(TP, .3 * hit + .22 * wild + .05 * sway); set(HP, .1 * hit + .1 * hand); set(HW, 0);
  let dip = .05 * hit;
  STEPS.forEach(([up, down, at], i) => { const u = clamp((t - up) / (down - up), 0, 1), air = Math.sin(Math.PI * u), right = (to < 0) === !i, fore = clamp((at * u * u * (3 - 2 * u) - gone) / .84, -.6, .6), bend = .22 + 1.05 * air + .25 * wild;
    set(right ? RH : LH, -Math.asin(fore) - .5 * bend); set(right ? RK : LK, bend); set(right ? RA : LA, u < 1 ? .2 * air : clamp(Math.asin(fore) - .5 * bend, -.5, .5)); dip = Math.max(dip, .84 * (1 - Math.cos(fore)) * (1 - air) + .03); });
  set(HY, -dip);
  // the free arm is thrown out low for balance, clear of what struck him, and only then feels for what hurts. What the other one holds swings out and down
  set(LX, mix(.1 + .3 * wild, -.95, hand)); set(LZ, mix(.25 + .3 * wild, .62, hand)); set(LE, mix(-.35, -2.3, hand)); set(LY, -.75 * hand);
  set(RX, -.35 - .35 * wild); set(RZ, -.25 - .75 * wild); set(RE, -.45 - .3 * (1 - wild)); set(RY, 0);
}
function kneel(e: ArrayLike<number>, t: number, r: (i: number) => number, limp: boolean, late: number, first: number, upright: number) {
  const up = e[5] / Math.hypot(e[4], e[5], e[6]), low = 1 - seg(e[13], .3, UP) /* up on a wall he goes over the edge */; t -= late; if (low <= 0 || t <= 0) return;
  const pitch = Math.asin(clamp(-e[9], -1, 1)), side = Math.asin(clamp(e[1], -1, 1)), tilt = Math.acos(clamp(up, -1, 1)), way = first === 11 ? -1 : 1, set = (i: number, v: number, by: number) => { ROW[i] = mix(ROW[i], v, by); };
  const down = seg(t, 0, .24) * low, sunk = seg(t, .16, .62) * (.7 + .3 * r(14)), back = seg(-pitch, 0, .3);
  // how far the shoulders are ahead of the capsule, and round which shoulder he goes over
  const ahead = .95 * (1 - tilt / 1.57) * seg(t, .2, .5), turn = clamp(way + 8 * side, -1, 1) * Math.sin(Math.PI * clamp((tilt + .25 * seg(t, .22, .6)) / 1.5, 0, 1)) * (.2 + .5 * back) * (1 - seg(Math.abs(side), 0, .7)), bow = (.14 + (.42 + .2 * r(15)) * sunk) * (1 - seg(tilt, .25, 1));
  set(0, -.36 - .16 * sunk, down); set(1, pitch + bow + ahead * pitch, down); set(2, way * .12 + turn + .4 * ROW[2], down); set(3, .7 * side + way * .1 + .5 * ROW[3] + 1.2 * turn + ahead * side, down); set(4, (limp ? .8 : .35 + .45 * sunk) * (1 - .6 * back * seg(tilt, .5, 1.1)), down);
  for (const thigh of [11, 13]) { const lead = thigh === first, by = (lead ? seg(t, 0, .24) : seg(t, .06, .32)) * low; set(thigh, pitch * (1 + .3 * back) - .08 - .3 * sunk - (lead ? 0 : .12), by);
    set(thigh + 1, clamp(1.57 - ROW[thigh], .1, 2.55), by); J[thigh === 11 ? RA : LA] = 1.15 * seg(by, .6, 1) * upright * (1 - seg(tilt, .5, 1)); }
  // one hand stays on the wound a while longer, the other falls and feels for the ground on the side he goes to
  const fore = pitch + bow + ahead * pitch;
  for (const s of [-1, 1]) { const o = s < 0 ? 5 : 8, props = s === way || limp, slack = (props ? seg(t, .18, .42) : seg(t, .5, .85)) * low;
    set(o, props && !limp ? -fore - .25 + .55 * back : clamp(-fore, -1.1, .35) - .1, slack); set(o + 1, s * (.12 + .1 * r(18 + s) + (props ? .3 : .12) * seg(tilt, .15, .7)), slack); set(o + 2, props ? -.2 : -.35 - .3 * r(20 + s), slack); }
}
const REST = new Float32Array(POSE), AT = new Vector3(), LEANS = new Vector3(), WAY = new Vector3(), TIP = new Quaternion();
/** The battle tips the dead over like a slow post: more than a second long they would kneel there upright. Once the knees are down the body goes over ahead of it, about its feet, the way it is tipping,
    and as far as it is going to lie: whoever comes to rest against a wall is not laid through it. `q` is how the battle has them, `t` the seconds since the blow. */
export function topples(r: Recording, slot: number, onset: number, q: Quaternion, t: number, seed: number, /** where his middle was as the blow fell */ high: number) {
  const up = LEANS.set(0, 1, 0).applyQuaternion(q), tilt = Math.acos(clamp(up.y, -1, 1)), u = (t - .24) / (.46 + .16 * hash(Math.round(seed * 9973), 23)); if (u <= 0 || up.y < .05) return;
  const end = onset + 110, known = r.frames.length && r.frames[r.frames.length - 1].tick >= end && pose(r, slot, end, frameAt(r, end), REST); AT.copy(up).setY(0);
  if (known) { const lies = AT.set(0, 1, 0).applyQuaternion(TIP.fromArray(REST, 3)); if (lies.y >= up.y || REST[1] > high - .4 /* something holds him up */) return; const y = Math.max(0, lies.y);
    const goes = tipsAt(r, slot, onset); if (goes) { AT.set(Math.sin(goes.way), 0, Math.cos(goes.way)); if (tilt > .04) AT.lerp(WAY.copy(up).setY(0).normalize(), seg(tilt, .1, TIPS)).normalize(); } else if (tilt < .04) return; else AT.copy(up).setY(0).normalize();
    AT.multiplyScalar(Math.sqrt(1 - y * y)).setY(y); }
  else if (tilt < .04) return; else AT.normalize();
  // he falls, he is not let down: slow at first and then faster and faster
  q.premultiply(TIP.setFromUnitVectors(up, AT).slerp(STILL, 1 - Math.min(1, u * u) * (known ? 1 : seg(tilt, .04, .1))));
}
const STILL = new Quaternion();
/** From here on it is settled which way somebody goes down, in radians. */
const TIPS = .35, LEVEL = 1.58;
interface Tip { onset: number; next: number; yaw: number; at?: number; way: number }
const tipped = new WeakMap<Recording, Map<string, Tip>>(), headed = (q: ArrayLike<number>, o: number) => { const x = 2 * (q[o] * q[o + 1] - q[o + 3] * q[o + 2]), z = 2 * (q[o + 1] * q[o + 2] + q[o + 3] * q[o]); return { way: Math.atan2(x, z), tilt: Math.acos(clamp(1 - 2 * (q[o] ** 2 + q[o + 2] ** 2), -1, 1)), /* how he is turned about his own length */ yaw: 2 * Math.atan2(q[o + 1], q[o + 3]) }; };
function tipOf(r: Recording, slot: number, onset: number) {
  let all = tipped.get(r); if (!all) tipped.set(r, all = new Map()); const key = `${slot} ${onset}`; let k = all.get(key); if (!k) { if (!pose(r, slot, onset, frameAt(r, onset), REST)) return; all.set(key, k = { onset, next: onset, way: 0, yaw: headed(REST, 3).yaw }); }
  for (const end = Math.min(onset + 600, r.frames[r.frames.length - 1].tick); k.at === undefined && k.next <= end; k.next++) { if (!pose(r, slot, k.next, frameAt(r, k.next), REST)) break; const h = headed(REST, 3); if (h.tilt >= TIPS) { k.at = k.next; k.way = h.way; } }
  return k;
}
/** Which way he goes down, once the recording has got that far. */
const tipsAt = (r: Recording, slot: number, onset: number) => { const k = tipOf(r, slot, onset); return k?.at === undefined ? undefined : k; };
const about = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), SWING = new Quaternion(), UPWARD = new Vector3(0, 1, 0), LEAN = new Vector3();
/** Whoever is left leaning on something is pushed about and turned by everybody who goes by, and would swing over from his face onto his back. He goes down the one way he first tipped, and lies flat where the battle's body may roll on. */
export function steady(r: Recording, slot: number, onset: number, tick: number, q: Quaternion) {
  const k = tipOf(r, slot, onset); if (!k) return; const h = headed([q.x, q.y, q.z, q.w], 0), way = k.at !== undefined && tick >= k.at ? k.way : h.way;
  q.setFromAxisAngle(UPWARD, k.yaw).premultiply(SWING.setFromAxisAngle(LEAN.set(Math.cos(way), 0, -Math.sin(way)), Math.min(h.tilt, LEVEL)));
}
interface Drop { from: number; landed?: number; high: number }
/** Whoever slides off an edge later than this has gone down already, and goes over it lying as he lies. */
const SOON = 12;
const leapt = new WeakMap<Recording, Map<number, { onset: number; next: number; of: Drop[] }>>();
/** Whether somebody dead has been off the ground since, thrown up by a trap or over an edge: how he went down before that no longer counts. `landed` is when he was back on it, and `high` where his middle was then. */
export function hurtled(r: Recording, slot: number, onset: number, tick: number): Drop | undefined {
  let all = leapt.get(r); if (!all) leapt.set(r, all = new Map()); let k = all.get(slot); if (k?.onset !== onset) all.set(slot, k = { onset, next: frameAt(r, onset) + 1, of: [] });
  for (; k.next < r.frames.length; k.next++) { const a = r.frames[k.next - 1], b = r.frames[k.next]; if (a.n <= slot || b.n <= slot || a.tick < onset) continue; const o = slot * STRIDE + 1, fast = Math.abs(b.xf[o] - a.xf[o]) / QP * HZ / Math.max(1, b.tick - a.tick), last = k.of[k.of.length - 1], off = last && last.landed === undefined;
    if (!off && fast > 3 && (a.tick - onset <= SOON || b.xf[o] > a.xf[o])) k.of.push({ from: a.tick, high: 0 }); else if (off && b.tick - last.from > 4 && [0, 1, 2].every(j => { const u = r.frames[k!.next - j], w = r.frames[k!.next - j - 1]; return w && Math.abs(u.xf[o] - w.xf[o]) / QP * HZ / Math.max(1, u.tick - w.tick) < .3; }) /* for longer than at the top of the way up */) { last.landed = r.frames[k.next - 3].tick; last.high = b.xf[o] / QP; } }
  const d = k.of.findLast(d => d.from <= tick); return d && d.landed !== undefined && d.landed > tick ? { ...d, landed: undefined } : d;
}
/** In the jaws of a warg: down on one knee or dragged over by the arm, thrown about by every jerk, and let go of again when it tears. */
export function bitten(e: ArrayLike<number>, f: Fate, tick: number, seed: number) { clenched(e, f, tick, seed); ripped(f, tick); }
function clenched(e: ArrayLike<number>, f: Fate, tick: number, seed: number) {
  const m = f.maul!, end = f.off ? f.tick : m.from + WRING, a = tick - m.from, by = seg(a, 0, 9) * (1 - seg(tick, end, end + 18)); if (by <= 0) return;
  const up = seg(Math.abs(e[5]), .1, .75), part = m.part, right = part.endsWith('R'), low = seg(a, 0, 24) * up, jerk = wring(f, tick - 2), to = m.toward - Math.atan2(e[8], e[10]), leg = part[0] === 'l', arm = part[0] === 'a', wild = tick * .33 + seed * 9;
  const set = (i: number, v: number, k = by) => { J[i] = mix(J[i], v, k); }, near = Math.atan2(e[4] * Math.sin(m.toward) + e[6] * Math.cos(m.toward), Math.abs(e[5])), lean = leg ? -.34 : arm ? Math.min(1.3, Math.max(-.3, .3 - near)) : .12; // whoever hangs by the arm is kept upright by it
  // away from it when it has a leg, bent down over it when it has an arm
  // flat on the face or the back there is no way they face, and it must not swap ends in one tick
  const faces = seg(Math.hypot(e[8], e[10]) / Math.hypot(e[8], e[9], e[10]), 0, .12) * lean * (arm ? 1 : up);
  set(TP, Math.cos(to) * faces * (.5 + .5 * low)); set(TR, -Math.sin(to) * faces + (leg ? .45 : .2) * jerk); set(TY, (leg ? .6 : .26) * jerk + (arm ? (right ? -.3 : .3) : 0)); set(HP, leg ? .3 : -.1); set(HW, -.4 * jerk);
  set(HY, (leg ? -.3 : arm ? -.4 : -.27) * low);
  // one knee on the ground, or both when it is dragged forwards
  const knee = (thigh: number, shin: number, on: boolean) => { set(thigh, (on ? .06 : arm ? -1.45 : -.95) * low); set(shin, .12 + (on ? 1.42 : arm ? 1.33 : 1.2) * low); }; // a foot flat in front of them, not under the ground, or it would hold them up
  if (leg) knee(right ? LH : RH, right ? LK : RK, true); else { knee(RH, RK, right || !arm); knee(LH, LK, !right && arm); }
  // the free hands beat at it, or feel for the ground
  const beat = (x: number, z: number, elbow: number, s: number, prop: boolean) => { const k = by * up; set(x, prop ? .55 : -1.15 + .5 * Math.sin(wild), k); set(z, s * (prop ? .5 : .12) + .15 * Math.cos(wild), k); set(elbow, prop ? -.25 : -.7 + .35 * Math.sin(wild + 1), k); };
  // the fight goes out of them before the limb does
  const fight = 1 - .85 * seg(a, WRING - 26, WRING - 4);
  // on the ground they kick at it with whatever it does not hold, and claw at the dirt
  const lies = by * seg(1 - up, .35, .9) * seg(a, 26, 44), kick = (thigh: number, shin: number, o: number) => { const u = mix(.16, (leg ? .42 : .65) + (leg ? .4 : .36) * Math.sin(wild + o), fight); set(thigh, -u, lies); set(shin, 1.25 * u, lies); } /* the heel stays off the ground, or it would push them up */, claw = (x: number, z: number, elbow: number, s: number) => { set(x, -.7 + .6 * Math.sin(wild * .8 + s), lies); set(z, s * (.55 + .25 * Math.cos(wild * .8)), lies); set(elbow, -.7 + .4 * Math.sin(wild + s), lies); };
  if (part !== 'legR') kick(RH, RK, 0); if (part !== 'legL') kick(LH, LK, 2.4); if (part !== 'armR') claw(RX, RZ, RE, -1); if (part !== 'armL') claw(LX, LZ, LE, 1);
  if (part !== 'armR') beat(RX, RZ, RE, -1, leg && !right); if (part !== 'armL') beat(LX, LZ, LE, 1, leg && right);
}
/** The last jerk that goes through a body as the warg gets away with the limb. */
function ripped(f: Fate, tick: number) {
  const u = tick - f.tick; if (!f.off || u < 0 || u > 45) return; const late = Math.max(0, u - 5), a = seg(u, -1, 5) * Math.exp(-late / 11), w = Math.cos(late * .34), b = seg(u, 0, 7) * Math.exp(-u / 14);
  J[TP] += .4 * a * w; J[HP] -= .35 * a * w; J[TY] += .3 * a * Math.sin(u * .3);
  if (f.off !== 'armR') { J[RX] -= .6 * a * w; J[RZ] -= .1 * a; J[RE] -= .5 * a; } if (f.off !== 'armL') { J[LX] -= .5 * a * w; J[LZ] += .1 * a; J[LE] -= .5 * a; }
  if (f.off !== 'legR') { J[RH] -= .35 * b; J[RK] += .6 * b; } if (f.off !== 'legL') { J[LH] -= .3 * b; J[LK] += .5 * b; }
}
/** Ticks from a deck's blow until nothing holds a body up under it any longer: no time at all without a head, a moment with a broken neck, and the rest are spent a second later. */
export const spent = (f: Fate) => f.burst || f.off === 'head' ? 2 : f.neck !== undefined ? f.neck - f.tick : 60;
/** A deck can hang for a second on its ropes and against its posts. Whoever it struck does not hold it up: the blow drives them to their knees at once, the neck and the back fold under it, and they go down in a heap long before the battle tips them. `over` is how high it still is. */
export function bearing(e: ArrayLike<number>, f: Fate, tick: number, over: number, seed: number) {
  if (!f.flat || f.slow || f.burst || f.off === 'head') return; const on = tick - f.tick, k = seg(over, .8, 1.5) * seg(Math.abs(e[5]) / Math.hypot(e[4], e[5], e[6]), .5, .9) * (1 - seg(on, spent(f), spent(f) + 24)) * seg(on, 0, 4); if (k <= 0) return;
  const knees = seg(on, -2, 13), fold = seg(on, 5, 44 + 14 * seed), shake = .05 * Math.sin(on * .9 + seed * 9) * (1 - fold), way = seed < .5 ? -1 : 1, set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
  set(HY, -.42 * knees - .3 * fold); set(TP, .3 * knees + .95 * fold + shake); set(TR, way * (.16 * knees + .1 * fold)); set(TY, way * .25 * knees); set(HP, .75 * knees); set(HW, way * .4 * knees);
  // one knee is down before the other, and the arms come up over the head on the way
  for (const s of [-1, 1]) { const right = s < 0, late = s === way ? knees : seg(on, 2, 20); set(right ? RH : LH, -.35 * late - 1.15 * fold); set(right ? RK : LK, 1.75 * late + .65 * fold); set(right ? RX : LX, -2.3 * knees + .5 * fold + shake * s); set(right ? RZ : LZ, s * .35); set(right ? RE : LE, -1.5 * knees); }
}
/** How much of the way down a rock has driven whoever is under it, 0 to 1: `over` is how high its underside still is. From there on they lie down under it. */
export const stooped = (over: number) => clamp((1.75 - over) / 1, 0, 1);
/** A rock comes down on somebody on their feet. The head goes under its lower face and stays there: the back rounds, the knees fold as far as that takes, and only then does it lay them down. `lies` is how far they are down already. */
export function buckles(f: Fate, tick: number, over: number, seed: number, lies: number) {
  if (f.slow !== ROCK || f.burst || f.off === 'head') return; const s = stooped(over), k = seg(s, 0, .06) * (1 - seg(lies, .6, 1)) * (1 - seg(tick - f.tick, 40, 60)); if (k <= 0) return;
  // whoever it throws on his back sits down under it, chin on the chest. Whoever goes down on his face bows
  const way = seed < .5 ? -1 : 1, bow = (Math.cos(f.yaw) < 0 ? .6 : 1.25) * s, nod = 1.35 * s, set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
  set(TP, bow); set(HP, nod - .5 * bow); set(TR, way * .16 * s); set(TY, way * .3 * s); set(HW, way * .35 * s);
  // as deep as it takes to get the back of the neck under it, and no deeper than a crouch
  const hips = clamp(over - .1 - .18 * seg(s, .45, .85) - .55 * Math.cos(bow) - .26 * Math.max(0, Math.cos(nod)), .27, STAND), bend = Math.acos(clamp((hips - .06) / (STAND - .06), 0, 1)); set(HY, hips - STAND);
  // one foot is further forward than the other, both on the ground, and the arms are thrown out to the sides
  for (const side of [-1, 1]) { const right = side < 0, fore = side === way ? 1.2 : .8; set(right ? RH : LH, -bend * fore); set(right ? RK : LK, 2 * bend); set(right ? RA : LA, bend * (fore - 2)); set(right ? RX : LX, -.5 * s); set(right ? RZ : LZ, side * (.2 + .9 * s)); set(right ? RE : LE, -.5 - .5 * s); }
}
/** What `slow` is under a rock, and under nothing else. And how high the hips are of someone who stands. */
export const ROCK = 2, STAND = .84;
/** Not everyone is dead when they lie there. A few lift the head and reach for something, or draw a knee up, then it leaves them. */
export function lastBreath(e: ArrayLike<number>, t: number, seed: number, w: Last) {
  const r = hash(Math.round(seed * 9973), 21); if (r > .3 || w?.part === 'head') return;
  const from = 1.5 + 3 * r, a = seg(t, from, from + .9) * (1 - seg(t, from + 1.9, from + 2.7)); if (a <= 0) return;
  const down = e[9] < .1, right = r < .15, shake = .05 * Math.sin(t * 17);
  J[HP] += (down ? -.42 : .36) * a; J[TP] += (down ? -.16 : .14) * a;
  J[right ? RX : LX] = mix(J[right ? RX : LX], (down ? -2.75 : -1.75) + shake, a); J[right ? RE : LE] = mix(J[right ? RE : LE], -.25, a); J[right ? RZ : LZ] = mix(J[right ? RZ : LZ], right ? -.2 : .2, a);
  J[right ? LK : RK] += (down ? .35 : .7) * a; J[right ? LH : RH] -= .35 * a;
}

/** Shot or knocked off something high, they are not let down in one pose: the arms wheel and the legs tread air until the ground has them. */
export function flails(f: Fate, tick: number) {
  if (f.landed === undefined || f.flung || f.flat) return; const t = (tick - f.tick) / HZ;
  // what knocks him off jerks him on the tick it arrives: back and head thrown, arms flung up. His boots stay where they are until his hips are out over the edge
  const jerk = seg(t, -.02, .05) * (1 - seg(t, .2, .42)); if (jerk > 0) for (const [i, v] of [[TP, -.45], [HP, -.7], [TY, .4], [RX, -2.4], [LX, -1.5], [RZ, -1.2], [LZ, 1], [RE, -.3], [LE, -.4], [RH, .05], [RK, .1], [LH, -.05], [LK, .1]]) J[i] = mix(J[i], v, jerk);
  // the shins take the ground first, the legs fold up under him and the trunk is thrown down over them
  const u = tick - f.landed, down = seg(u, -9, -2) * (1 - seg(u, 5, 16)), slam = seg(u, 0, 9), nod = seg(u, -7, -3); if (down > 0) for (const [i, v] of [[RH, -1.2 - .4 * slam], [LH, -.8 - .5 * slam], [RK, 1.3 + .7 * slam], [LK, 1 + .8 * slam], [TP, .15 + .1 * nod - .2 * slam], [HP, -.3 + .35 * nod - .2 * slam], [RX, -1.5], [LX, -1.3], [RE, -.6], [LE, -.8]]) J[i] = mix(J[i], v, down);
  const k = seg(t, .26, .5) /* clear of the wall by then */ * (1 - seg(tick, f.landed - 9, f.landed - 2)); if (k <= 0) return; J[TP] = mix(J[TP], .1 + .12 * Math.sin(t * 9), k); J[TR] = mix(J[TR], .2 * Math.sin(t * 11), k); J[HP] = mix(J[HP], -.35, k);
  for (const s of [-1, 1]) { const right = s < 0, w = t * 13 + (right ? 0 : 2.6), set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
    set(right ? RX : LX, -1.7 + 1.1 * Math.sin(w)); set(right ? RZ : LZ, s * (.8 + .5 * Math.cos(w))); set(right ? RE : LE, -.5 - .4 * Math.sin(w + 1)); set(right ? RH : LH, -.5 + .75 * Math.sin(w * .8 + 1.5)); set(right ? RK : LK, .8 + .7 * Math.cos(w * .8)); }
}
/** What a club lands on bends round it at once: the trunk and the head are left behind the hips, arms and legs still where the blow found them. He straightens as he flies. */
export function folded(f: Fate, tick: number) {
  const t = tick - f.tick; if (!f.flung || f.hung || f.off === 'head' /* that one goes round with the club */) return; const k = seg(t, -1, 2) * (1 - seg(t, 6, 18)); if (k <= 0) return; const set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
  set(TP, .75); set(HP, -.3); set(TR, -.7); /* over it, to the side it comes from */ set(RX, -1.4); set(LX, -1.7); set(RE, -.3); set(LE, -.5); set(RH, -1); set(LH, -.6); set(RK, .5); set(LK, .9);
}
/** An arm comes off someone on their feet: the blow spins the shoulder away and throws the head back, the other hand claps to the stump, the knees go and he folds over it onto
    the side that lost it. All inside a second, however long the battle leaves him standing against whatever is beside him. */
export function maimed(f: Fate, tick: number, e: ArrayLike<number>, /** thrown over backwards by it: his back and his legs have that to do */ thrown = false) {
  const t = (tick - f.tick) / HZ; if (f.flat || f.flung || f.maul || !f.off?.startsWith('arm') || t < 0) return;
  // only while he is up: once the body goes over, the fall and the way he lies have the say
  const k = seg(t, 0, .07) * seg(Math.abs(e[5]) / Math.hypot(e[4], e[5], e[6]), .3, .75), way = f.off === 'armR' ? -1 : 1 /* as the arm that is gone: 1 for the left */, reel = seg(t, 0, .1) * (1 - seg(t, .2, .45)), clutch = seg(t, .1, .28), drop = seg(t, .12, .5), over = seg(t, .4, 1);
  const set = (i: number, v: number, by = 1) => { J[i] = mix(J[i], v, by * k); }, by = thrown ? seg(t, 0, .1) * (1 - seg(t, .3, .55)) : 1;
  set(TY, way * (.85 * reel + .35 * drop), by); set(TR, way * (-.3 * reel + .15 * drop + .45 * over), by); if (!thrown) { set(TP, -.15 * reel + .75 * drop + .4 * over); set(HP, -.35 * reel + .45 * drop + .2 * over); } set(HW, way * .5 * reel, by);
  if (!thrown) set(HY, Math.min(J[HY], -.08 * reel - .34 * drop - .04 * over));
  if (!thrown) for (const s of [-1, 1]) { const right = s < 0, hurt = s === way; set(right ? RH : LH, hurt ? -.1 - .15 * drop : -.55 * reel * (1 - drop) - .3 * drop); set(right ? RK : LK, Math.max(J[right ? RK : LK], hurt ? .2 + 1.45 * drop : .7 * reel * (1 - drop) + 1.85 * drop)) /* never straighter than he already is, or he comes up again */; set(right ? RA : LA, 1.1 * drop); }
  // the good hand goes across to the raw shoulder and holds on to it
  const right = way > 0, q = right ? -1 : 1; set(right ? RX : LX, -1.25 + .5 * over, clutch); set(right ? RZ : LZ, -q * .55, clutch); set(right ? RE : LE, -2.35, clutch); set(right ? RY : LY, -q * .9, clutch);
}

/** How far to raise the hips so that whichever comes first, a knee, a boot, the chest or the head, meets the floor and does not go through it. `root` carries the scale of the body, and is itself lifted while a warg has hold of it. */
export function settle(root: THREE.Matrix4, P: ArrayLike<number>, pelvis: number, floor: number, K: number, /** seconds since the blow */ t: number, /** where the battle has his soles */ soles: number, /** in the jaws of a warg */ held?: Fate, tick = 0, /** how far off the ground he may be left lying */ slack = .07, /** he sinks straight down, not along a back that is already leaning: that would pull his seat to his feet */ straight = false) {
  const begun = seg(t, 0, .15) * (straight ? 1 /* the soles of the battle's body go up as it tips, he does not */ : 1 - seg(soles - floor, .2, .6)), stands = Math.abs(root.elements[5]) / K, weight = begun * seg(stands, .03, .71);
  joint(HIPS, root, 0, pelvis, 0, P[TP], P[TY], P[TR]); let legs = 9, trunk = 9; const m = held?.maul, loose = m ? seg(tick, held!.off ? held!.tick : m.from + WRING, (held!.off ? held!.tick : m.from + WRING) + 18) : 1;
  const low = (m: THREE.Matrix4, x: number, y: number, z: number, thick: number) => { const e = m.elements; return e[1] * x + e[5] * y + e[9] * z + e[13] - thick * K; };
  for (const s of [-1, 1]) {
    const right = s < 0; if (loose < 1 && m!.part === (right ? 'legR' : 'legL')) continue; // that one is where the jaws are
    joint(THIGH, root, s * .105, pelvis + .01, 0, P[right ? RH : LH], 0, s * .05); joint(SHIN, THIGH, 0, -.41, 0, P[right ? RK : LK]);
    legs = Math.min(legs, low(SHIN, 0, 0, 0, .065), low(joint(SHIN, SHIN, 0, -.42, 0, P[right ? RA : LA]), 0, 0, -.05, 0), low(SHIN, 0, 0, .15, 0)); trunk = Math.min(trunk, low(HIPS, s * .16, .42, 0, .1));
  }
  trunk = Math.min(trunk, low(HIPS, 0, .3, 0, .13), low(HIPS, 0, 0, 0, .12), low(HIPS, 0, .74, .02, .13));
  if (straight) { const drop = Math.max(0, Math.min(legs, trunk) - floor - Math.max(0, slack) * K * (1 - seg(stands, 0, .4))) * begun; root.elements[13] -= drop; legs -= drop; trunk -= drop; }
  const up = Math.max(.35, root.elements[5] / K), by = (floor - legs) * weight, to = Math.max(by, floor - trunk > by ? Math.min(.25 * K, floor - trunk) : by);
  // half over he would hang in the air by the capsule he tips with: he goes down with it
  root.elements[13] -= Math.max(0, Math.min(legs, trunk) + to * Math.min(1, stands / up) - floor - slack * K * (1 - seg(stands, 0, .4))) * begun * loose * (1 - seg(stands, .8, .97));
  // as long as it is dragged about it is only kept out of the ground, not set down on it, and straight up: along the spine it would slide away from the jaws
  if (loose < 1) root.elements[13] += Math.max(0, floor - legs, to) * seg(tick, m!.from, m!.from + 8) * (1 - loose);
  return to * loose / up / K;
}
/** From this high up somebody who dies has an edge to go over. */
const UP = .6;
/** Up there the soles stay flat on the stone until he goes over: on the tips of his toes he seems to jump off. */
export function planted(e: ArrayLike<number>, f: Fate) {
  if (e[13] < UP || f.flung) return; const lean = Math.asin(clamp(-e[9], -1, 1)), k = 1 - seg(Math.abs(lean), .6, 1.2);
  J[RA] = mix(J[RA], clamp(-J[RH] - J[RK] - lean, -.9, .6), k); J[LA] = mix(J[LA], clamp(-J[LH] - J[LK] - lean, -.9, .6), k);
}
/** How far somebody who dies up on a wall has come clear of its top: legs that fold while he is still up there must bring him down, or he hops. */
export function rises(root: THREE.Matrix4, P: ArrayLike<number>, pelvis: number, top: number, K: number) {
  let low = 9; for (const right of [true, false]) { joint(THIGH, root, right ? -.105 : .105, pelvis + .01, 0, P[right ? RH : LH], 0, right ? -.05 : .05); joint(SHIN, THIGH, 0, -.41, 0, P[right ? RK : LK]); low = Math.min(low, SHIN.elements[13] - .065 * K); const e = joint(SHIN, SHIN, 0, -.42, 0, P[right ? RA : LA]).elements; low = Math.min(low, e[13] - .05 * e[9], e[13] + .15 * e[9]); }
  joint(HIPS, root, 0, pelvis, 0, P[TP], P[TY], P[TR]); const e = HIPS.elements; for (const y of [0, .42, .74]) low = Math.min(low, e[13] + y * e[5] - .12 * K);
  return Math.max(0, low - top);
}
const HIPS = new Matrix4(), THIGH = new Matrix4(), SHIN = new Matrix4();

/** With a broken neck they come to rest half turned. Whoever goes over on one side rolls on towards the back or the face, or an arm would be left up in the air with nothing under it. */
export function halfTurned(e: ArrayLike<number>, f: Fate, tick: number, seed: number) {
  if (f.neck === undefined || f.neck === f.landed /* he comes to lie as he fell, and an arrow in his back stays where it is */) return;
  if (!f.maul && f.cues.some(c => c[1] === 'snap')) slack(tick - f.neck, seed, e[9] > 0); const k = Math.hypot(e[8], e[9], e[10]), up = e[9] / k, side = e[1] / k;
  J[TY] += ((seed < .5 ? -1 : 1) * .35 * clamp(up * 1.5, -1, 1) * (1 - Math.abs(side)) + (f.flung ? 0 /* he turns over and over, and would flop from side to side */ : ROLL) * side * clamp(up * 6, -1, 1)) * seg(tick - f.neck, 10, 40);
}
const ROLL = 1.1;
/** The neck went with the blow: the arms never catch him. They lie along the body, one of them under the chest, and once he is down he sprawls. */
function slack(n: number, seed: number, /** he lies on his back: nothing of him stays up in the air */ supine: boolean) {
  const k = seg(n, 6, 24), way = seed < .5 ? -1 : 1, set = (i: number, v: number, by = k) => { J[i] = mix(J[i], v, by); };
  // nothing lies straight: one arm folded under him and the other thrown out past his head, one knee drawn right up and the other leg trailing
  const down = seg(n, 22, 46);
  for (const s of [-1, 1]) { const right = s < 0, under = s === way; if (supine) { set(right ? RX : LX, under ? -.15 : -.1, down); set(right ? RZ : LZ, s * (under ? .35 : 1.35), down); set(right ? RE : LE, under ? -.25 : -.7, down); set(right ? RY : LY, 0); set(right ? RH : LH, under ? -.05 : -.75, down); set(right ? RK : LK, under ? .35 : 1.7, down) /* one knee stays drawn up and fallen over: two straight legs side by side look like sleep */; continue; }
    set(right ? RX : LX, under ? -.45 : mix(.12, -2.5, down)); set(right ? RZ : LZ, s * (under ? -.2 : .14 + .3 * down)); set(right ? RE : LE, under ? mix(-.6, -1.8, down) : mix(-.12, -.55, down)); set(right ? RY : LY, 0); set(right ? RH : LH, under ? .25 : -1.35, down); set(right ? RK : LK, under ? .3 : 1.9, down); }
  set(TY, way * .35, down); set(TP, supine ? .02 : .25, down);
}
const NECK = { by: 0, yaw: 0, roll: 0, turn: 0 };
/** How a broken neck hangs: over on one shoulder, along the ground and not into it once the body lies. `chest` is where the trunk is. */
export function snapped(chest: THREE.Matrix4, tick: number, f: Fate, seed: number) {
  const n = tick - f.neck!, e = chest.elements, k = Math.hypot(e[8], e[9], e[10]), way = seed < .5 ? -1 : 1, by = clamp((n + 2) / 7, 0, 1), late = Math.max(0, n);
  // Sideways onto the shoulder in a tenth of a second, and it stays there: through the fall and on the ground, with a jolt as it gives. Only a head that would be laid into the ground stops short of it
  const side = -way * e[1] / k, up = e[9] / k, low = Math.max(0, -side - .15) * Math.min(1, Math.hypot(e[1], e[9]) / k * 1.4), jolt = late && .16 * Math.sin(late * .5) * Math.exp(-late / 7);
  // Before that, a knock on the head from a rock throws it over the far shoulder and it comes back: the blow is seen to land on him
  const q = tick - f.tick, whip = n < 0 && q >= 0 && f.cues.some(c => c[1] === 'snap') ? -Math.sin(f.yaw) * (q < 2 ? .5 * (q + 1) : Math.exp(-Math.max(0, q - 4) / 8) * Math.cos(Math.max(0, q - 4) * .16)) : 0;
  NECK.by = by; NECK.yaw = 0; NECK.roll = whip * .95 + by * way * ((1.32 + .35 * clamp(up, 0, 1) /* face up it lies in the plane of the ground, and can go right over */) * (1 - .4 * low) + jolt); NECK.turn = by * way * .25 * (1 - up); return NECK;
}

interface Rest { down: number; read: number; at?: number }
const rests = new WeakMap<Recording, Map<string, Rest>>();
/** The necromancer, in seconds after the blow: one knee strikes and then the other, his staff lies with the bell, and he lies. staffFall.ts draws it. */
export const KNEELS = .98, BOTH = 1.28, CLANKS = 1.3, LIES = 2.02;
/** Ticks from his death until the siege giant's knee strikes the ground, see giantFall.ts. */
export const STRIKES = 60;
/** Ticks from its death until the drawn zombie bear lies on the ground. */
export const BEAR_LANDS = 40;
/** And from there until its chest heaves for the last time. */
export const BEAR_HEAVES = 28;
/** The tick a dead body meets the ground, once the recording has got that far. */
export function grounded(r: Recording, id: string): number | undefined {
  const ix = indexOf(r), down = ix.down.get(id), slot = ix.slot.get(id); if (down === undefined || slot === undefined) return;
  let all = rests.get(r); if (!all) rests.set(r, all = new Map());
  const shot = shotOf(r, id); let k = all.get(id); if (!k || k.down !== down) all.set(id, k = { down, read: Math.max(1, frameAt(r, down) + 1) });
  if (riddenOf(r, r.bodies[slot])) return k.at = down + THROWN;
  if (hulk(r.bodies[slot].type) && pulledDown(ix, slot, down)) return k.at = down + FLAT;
  if (r.bodies[slot].type === 'troll' && kneels(r, id, down)) return k.at = down + SUNK;
  const fells = shot && felledOf(r, r.bodies[slot]); if (fells) return k.at = landsAt(r, fells);
  if (k.at !== undefined) return k.at; const o = slot * STRIDE, start = r.frames[frameAt(r, down)];
  // A dead bear is drawn falling by its own clock, not by its short round body in the battle. Off a wall the two come down together.
  if (r.bodies[slot].type === 'zombear' && start.xf[o + 1] < 0) return; // it dies swimming and sinks: nothing hits the ground
  if (r.bodies[slot].type === 'zombear' && slot < start.n && Math.floor(start.xf[o + 8] * 2 / QS + .001) !== ANIM.climb) return k.at = down + BEAR_LANDS;
  for (; k.read < r.frames.length && r.frames[k.read].tick < down + 5 * HZ; k.read++) {
    const a = r.frames[k.read - 1], b = r.frames[k.read]; if (slot >= a.n || slot >= b.n) continue;
    const up = 1 - 2 * ((b.xf[o + 3] / QQ) ** 2 + (b.xf[o + 5] / QQ) ** 2), v = (b.xf[o + 1] - a.xf[o + 1]) / QP * HZ / Math.max(1, b.tick - a.tick);
    if (Math.abs(up) < .57 && v > -.8 && b.xf[o + 1] < start.xf[o + 1] - .2 * QP) return k.at = shot ? down + Math.round(downAt(shot) * HZ) /* where he is seen to, not where the battle has it */ : b.tick;
  }
}
/** The same, as it is drawn: without its head a bear does not hang on for a moment, see LATE in zombearMotion.ts. */
export const lands = (r: Recording, id: string, gore: boolean) => { const at = grounded(r, id); return at !== undefined && gore && r.bodies[indexOf(r).slot.get(id)!].type === 'zombear' && fateAt(r, id, at)?.off === 'head' ? at - 12 : at; };
/** A troll comes down like a tree and leaves the ground once more. Metres. */
export function crash(at: number | undefined, tick: number) { const t = at === undefined ? -1 : tick - at; return t <= 0 || t >= 16 ? 0 : .16 * Math.sin(Math.PI * t / 16); }
/** A log rides up over each body it runs down. Metres. */
export function bumped(r: Recording, id: string, tick: number) {
  let up = 0; const ws = r.wounds; if (!ws) return 0;
  for (let i = since(ws, tick - 24); i < ws.length && ws[i].tick <= tick; i++) if (ws[i].by === id && ws[i].last) up = Math.max(up, Math.sin(Math.PI * seg(tick - ws[i].tick, 7 /* once he is down: sooner, it sets him standing on the log */, 24)));
  return .08 * up;
}
const LAIN = new Float32Array(POSE);
/** How much someone lies in the way of a point put down at x, z: 0 to 1, from when they have come to rest. */
export function underfoot(r: Recording, tick: number, x: number, y: number, z: number) {
  let most = 0; const ix = indexOf(r);
  for (const [id, down] of ix.down) {
    const slot = ix.slot.get(id); if (down > tick || slot === undefined || r.bodies[slot].died <= tick || !pose(r, slot, tick, frameAt(r, tick), LAIN) || Math.abs(LAIN[1] - y) > 1) continue;
    most = Math.max(most, (1 - seg(Math.hypot(LAIN[0] - x, LAIN[2] - z), .9, 1.35)) * seg(tick - down, 4, 34));
  }
  return most;
}
/** How far somebody has looked up at the rock that is about to come down on him: 0 to 1, over the last fifth of a second. */
export function dread(r: Recording, id: string, slot: number, tick: number) {
  const ix = indexOf(r), down = ix.down.get(id); if (down === undefined || tick >= down + 7 || tick < down - 13) return 0;
  const w = ix.wounds.get(id)?.findLast(w => w.last), by = ix.slot.get(w?.by ?? ''); if (by === undefined || r.bodies[by].kind !== 'boulder' || w!.part === 'head' || !pose(r, slot, down, frameAt(r, down), LAIN)) return 0;
  const y = LAIN[1]; return pose(r, by, down - 6, frameAt(r, down - 6), LAIN) && LAIN[1] > y + 1 ? seg(tick, down - 13, down - 3) * (1 - seg(tick, down + 2, down + 7)) /* it is a hand's breadth off him yet as the battle has him dead */ : 0;
}
const WET = /moat|water/;
export interface Heard { e: SimEvent; name: SoundName; vol: number; rate?: number }
/** The cry belongs to the blow, the fall to the moment the body is on the ground. After tick a, up to b. With blood on, whoever is pressed flat goes down at once and is heard being crushed, not falling. */
export function deathSounds(r: Recording, a: number, b: number, gore = false) {
  const out: Heard[] = [], ix = indexOf(r);
  for (let i = since(r.events, a - 5 * HZ); i < r.events.length && r.events[i].tick <= b; i++) {
    const e = r.events[i], slot = ix.slot.get(e.id), who = slot === undefined ? undefined : r.bodies[slot];
    // one that loses a limb and lives cries out
    if (e.type === 'hurt' && who && e.tick > a && tornOff(r, e.id, e.tick).some(l => l.tick === e.tick)) out.push({ e, ...(BEASTS[who.type ?? ''] ? { name: BEASTS[who.type!]![0], vol: 1, rate: 1.15 * BEASTS[who.type!]![2] } : { name: who.type === 'troll' ? 'grunt' : 'roar', vol: 1, rate: who.type === 'troll' ? .5 : who.type === 'zombear' ? .66 : 1.1 }) });
    if (!dies(e, who)) continue;
    const type = who!.type, rate = .9 + .2 * hash(e.tick, slot!), bear = type === 'zombear', big = hulk(type) || bear, beast = type === 'dornak', wild = BEASTS[type ?? ''], she = woman(who!), part = ix.wounds.get(e.id)?.findLast(w => w.last)?.part;
    // nobody cries out who is hit on the head, or has none left. A club is seen to touch a little after its blow counts
    const f = gore ? fateAt(r, e.id, b) : undefined, cry = f?.flung ? f.tick : f?.maul && !f.maul.dog ? e.tick + BITE : e.tick;
    if (cry > a && cry <= b && part !== 'head' && !f?.burst && f?.off !== 'head') out.push(wild ? { e, name: wild[0], vol: wild[1], rate: wild[2] * rate } : beast ? { e, name: 'roar', vol: 1, rate: .42 } : she && gore ? { e, name: 'shriek', vol: .42, rate: .94 + .6 * (rate - .9) } /* the takes are louder than those of a man */ : { e, name: bear ? 'gasp' : type === 'orc' || big ? 'grunt' : type === 'zombie' ? 'groan' : 'cry', vol: big ? 1 : .6, rate: bear ? .85 : big ? .55 : she ? rate * 1.3 : rate });
    if (beast) continue; // its fall is an event of its own
    const knee = e.tick + STRIKES; if (type === 'siegeGiant' && knee > a && knee <= b && !f?.flat && !f?.flung) out.push({ e, name: 'thud', vol: .9, rate: .6 });
    if (type === 'siegeGiant' && !f?.flat && !f?.flung) for (const [, lands] of REELS) { const at = e.tick + Math.round(lands * HZ); if (at > a && at <= b) out.push({ e, name: 'golem-step', vol: .8, rate: .9 }); }
    if (type === 'sapper' && !f?.flat && !f?.flung && !f?.half && !f?.maul) for (const [s, name, vol] of PICKMAN) { const at = e.tick + Math.round(s * HZ); if (at > a && at <= b) out.push({ e, name, vol, rate: 1 }); }
    if (type === 'necromancer' && !f?.flat && !f?.flung && !f?.half && !f?.maul) { for (const [s, name, vol, rate] of BELLMAN) { const at = e.tick + Math.round(s * HZ); if (at > a && at <= b) out.push({ e, name, vol, rate }); } continue; }
    const bare = bear && f?.off === 'head', at = f?.flat ? undefined : fallOf(r, who!, e.tick) ? e.tick + DOWN : lands(r, e.id, gore); if (at === undefined) continue;
    if (type === 'wyvern') { const down = wyvernDown(e.tick, at); if (down > a && down <= b) out.push({ e, name: 'beastfall', vol: 1.1, rate: 1 }); if (down + 10 > a && down + 10 <= b) out.push({ e, name: 'wingdrag', vol: .5, rate: 1 }); /* the upper wing slides down over it */ if (down + 20 > a && down + 20 <= b) out.push({ e, name: 'thud', vol: .22, rate: 1.15 }); /* the end of the tail comes down last */ continue; }
    if (at > a && at <= b && !(f?.fell && !f.flung && at > f.landed!) /* he has come down already, from a wall, and that was heard */) { const mute = f && (f.burst || f.half || f.off === 'head' || f.neck !== undefined && f.neck <= at + HELD * HZ /* the knock had the wind out of him, even if the neck only gives as he lands */); /* the sound of a fall has a gasp in it, of a man */ if (type === 'siegeGiant' && !mute) out.push({ e, name: 'topple', vol: 1.1 }, { e, name: 'beastfall', vol: .55, rate: .9 }); else out.push(type === 'siegeGiant' ? { e, name: 'topple', vol: 1.1 } : { e, name: fallOf(r, who!, e.tick) ? 'bodyfall' : big || mute || she || wild ? 'thud' : 'fall', vol: big ? 1.1 : mute ? .45 : type === 'batSwarm' ? .12 : .55, rate: big ? .7 : 1 }); }
    const off = !f?.flat && fallOf(r, who!, e.tick); if (off) for (const [t, name, vol, rate] of [[13, 'whinny', .55, 1], [bowDown(off), 'bowdrop', type === 'mountedArcher' ? .4 : 0, 1], [100, 'snort', .42, 1]] as const) if (vol && e.tick + t > a && e.tick + t <= b) out.push({ e, name, vol, rate });
    if (bear && !bare && at + BEAR_HEAVES - 8 > a && at + BEAR_HEAVES - 8 <= b) out.push({ e, name: 'groan', vol: .8, rate: .5 });
    if (big && at + 16 > a && at + 16 <= b) out.push({ e, name: 'thud', vol: .6, rate: .9 });
  }
  return out;
}
/** His knees, the length of him, his staff, and the cracked bell on the ground. */
const BELLMAN: readonly (readonly [number, SoundName, number, number])[] = [[KNEELS, 'thud', .35, 1.15], [BOTH, 'thud', .25, 1.05], [LIES, 'fall', .5, 1], [CLANKS, 'stick', .6, .7], [CLANKS, 'knell', .5, 1.12]];
/** The sapper's knees, and his pick on the ground, see sapperMoves.ts. The length of him is heard as anybody's is. */
const PICKMAN: readonly (readonly [number, SoundName, number])[] = [[.42, 'thud', .3], [.53, 'stick', .5]];
/** How the beasts among the reinforcements cry out, where a person would: which sound, how loud, how high. */
const BEASTS: Record<string, readonly [SoundName, number, number] | undefined> = { wyvern: ['screech', 1, .72], griffin: ['eagle', .9, .7], giantEagle: ['eagle', .75, .9], harpy: ['screech', .6, 1.2], batSwarm: ['screech', .12, 2], warhorse: ['roar', .7, .85], bayHorse: ['roar', .6, .95], vanguard: ['dwarf-fall', .8, 1], demolitionist: ['miner-fall', .8, 1], mountainMage: ['miner-fall', .8, .9] };
/** When its chest strikes the ground, see WyvernRig.fall: it stands a while before it goes over. */
const wyvernDown = (hit: number, landed: number) => Math.max(hit + 52, landed + 8);
/** Someone with a voice, on dry land. */
export const dies = (e: SimEvent, who?: { kind: string; type?: string; animal?: string }) => e.type === 'down' && who?.kind === 'unit' && !who.animal && who.type !== 'golem' && who.type !== 'warg' && !WET.test(e.inferred ?? '');
/** A club is faster than what it hits: the body goes with it for a moment, instead of the club passing through. Metres along the blow. */
export function shoved(f: Fate, tick: number) { const t = tick - f.tick; return f.flung ? (f.hung ? .35 + .45 * hash(f.tick, 31) : .5) * (f.hung ? seg(t, -1, 5) : seg(t, 0, 4)) * (1 - seg(t, 8, 44)) : 0; }
/** And sideways, the way the club goes round, for as long as it is at him. One that takes the head goes over the rest of him, which stays behind. Metres. */
export const swept = (f: Fate, tick: number) => f.flung && !f.hung && f.off !== 'head' ? .5 * seg(tick - f.tick, 0, 5) * (1 - seg(tick - f.tick, 8, 50)) : 0;
/** What a hanging log hits goes over at once, chest first and the boots behind, until the battle has them that far over itself. Radians. */
export const bowled = (f: Fate, tick: number) => f.hung ? .85 * seg(tick - f.tick, -1, 8) * (1 - seg(tick - f.tick, 12, 30)) : 0;
/** A club takes him round with it the way it swings: once about his own length while he is in the air, so that he comes down just as the battle has him. Radians. */
const TWIRL = 52, whirled = (t: number) => -2 * Math.PI * (1 - (1 - clamp(t / TWIRL, 0, 1)) ** 1.6);
/** One goes over on his face, the next rolls over his left shoulder and the one after that over his right. Radians round his own length. */
export const spun = (f: Fate, tick: number) => f.hung ? [.3, 1.9, -1.5][(f.nth ?? 0) % 3] * (.8 + .4 * hash(f.tick, 33)) * seg(tick - f.tick, 0, 16) * (1 - seg(tick, (f.landed ?? f.tick + HURLED) - 2, (f.landed ?? f.tick + HURLED) + 16)) : f.flung ? whirled((tick - f.tick - 6 /* the club has him first */) * TWIRL / (TWIRL - 6)) : 0;
/** What the limbs do meanwhile: reach ahead with the legs trailing, curl round what hurts, or be thrown open with one leg in front of the other. Whoever is down again has both legs down. */
const STREWN = () => [
  [[TP, -.1], [HP, .35], [RX, -2.7], [LX, -2.2], [RZ, -.25], [LZ, .5], [RE, -.2], [LE, -.5], [RH, .15], [LH, -.2], [RK, .3], [LK, .75]],
  [[TP, .75], [HP, .75], [RX, -.7], [LX, -.95], [RZ, .25], [LZ, -.15], [RE, -1.7], [LE, -1.4], [RH, -1.5], [LH, -1.05], [RK, 1.7], [LK, 1.35]],
  [[TP, -.3], [HP, .1], [RX, -.5], [LX, .7], [RZ, -1.5], [LZ, .9], [RE, -.5], [LE, -.15], [RH, -1.1], [LH, .1], [RK, .5], [LK, .6]],
] as const;
/** And three ways to lie for those the same log has rolled over: an arm past the head and a knee drawn up, spread out, or turned the other way with the other arm up. */
const ROLLED = () => [
  [[RX, -2.6], [RZ, -.45], [RE, -.3], [LZ, .35], [LE, -.9], [LH, -.65], [LK, 1.1], [TY, .3]],
  [[RZ, -1.4], [LZ, 1.1], [TR, .16]],
  [[LX, -2.4], [LZ, .5], [LE, -.5], [RZ, -.3], [RE, -.2], [RH, -.45], [RK, .8], [TY, -.35], [TR, -.12]],
] as const;
export function strewn(e: ArrayLike<number>, f: Fate, tick: number) {
  // a blade takes an arm: he is wrenched round away from it, head thrown back, and the hand he has left goes to the stump
  if (f.swung && !f.flung && !f.maul && f.off?.startsWith('arm')) { const u = tick - f.tick, k = seg(u, -1, 4) * (1 - seg(u, 18, 34)) * (1 - seg(Math.abs(e[5]) / Math.hypot(e[4], e[5], e[6]), .55, .95)) /* on his feet it is maimed() that does it */ /* over before he is down, or the hand passes through the ground on its way out */, s = f.off === 'armR' ? -1 : 1; if (k > 0) { J[TY] -= s * .7 * k; J[TR] -= s * .25 * k; J[TP] -= .35 * k * (1 - seg(u, 8, 24)); J[HP] -= .5 * k * (1 - seg(u, 8, 24)); for (const [i, v] of [[s < 0 ? LX : RX, -1.25], [s < 0 ? LZ : RZ, -s * .55], [s < 0 ? LE : RE, -1.9]]) J[i] = mix(J[i], v, k); } }
  // an arm a rock has broken is folded in under it: one that lies clear of it has nothing to break on
  if (f.slow === ROCK && f.pressed !== undefined) for (const right of [true, false]) if (f.broken[right ? 'armR' : 'armL'] === f.pressed) { const k = seg(tick, f.pressed - 1, f.pressed + 11), s = right ? -1 : 1; for (const [i, v] of [[right ? RX : LX, -.3], [right ? RZ : LZ, -s * .2], [right ? RE : LE, -1.5], [right ? RY : LY, -s]]) J[i] = mix(J[i], v, k); }
  if (f.slow === 6) { const u = tick - f.tick, k = seg(u, 6, 28); for (const [i, v] of ROLLED()[(f.nth ?? 0) % 3]) J[i] = mix(J[i], v, k);
    // taken off his feet: both arms are thrown out wide and back and wheel as he goes over, neither hand reaches down to the log to vault on it
    const fly = seg(u, -1, 4) * (1 - seg(u, 16, 30)), wheel = Math.sin(u * .45); if (fly > 0) for (const [i, v] of [[RX, .5 + .8 * wheel], [LX, .3 - .8 * wheel], [RZ, -1.6], [LZ, 1.6], [RE, -.2], [LE, -.3]]) J[i] = mix(J[i], v, fly); return; }
  // who slid to a stop without a head lies with one arm bent by the shoulder and the other trailing along the hip
  if (f.flung && !f.hung && f.off === 'head') { const right = hash(f.tick, 34) < .5, s = right ? -1 : 1, k = seg(tick - f.tick, 18, 44); for (const [i, v] of [[right ? RX : LX, .3], [right ? RZ : LZ, s * .16], [right ? RE : LE, -.2], [right ? RY : LY, 0], [right ? LX : RX, -1.5], [right ? LZ : RZ, -s * .75], [right ? LE : RE, -1.35]]) J[i] = mix(J[i], v, k); }
  // and whoever a club takes is folded round it on the tick it lands: trunk and head whip over it, arms and legs are left behind, stretched at it
  if (f.flung && !f.hung && f.off !== 'head' && !f.burst) { const u = tick - f.tick, k = seg(u, -1, 1) * (1 - seg(u, 9, 26)), way = Math.cos(f.yaw) < 0 ? 1 : -1; for (const [i, v] of [[TP, .85 * way], [HP, .7 * way], [TR, .25], [RX, -1.7], [LX, -2.1], [RZ, -.5], [LZ, .8], [RE, -.3], [LE, -.6], [RH, -1.25], [LH, -.7], [RK, .5], [LK, 1.1]]) J[i] = mix(J[i], v, k); }
  // and whoever a club sent flying has nothing left that could hold a leg up off the ground: one lies out straight, the other is bent back under him the wrong way
  if (f.flung && !f.hung && f.off !== 'head' && f.landed !== undefined) { const down = seg(tick - f.landed, 0, 8); if (down > 0) { for (const [i, v] of [[TP, 0], [TR, .12], [HP, 0], [RH, -.04], [RK, .1], [LH, 0], [LK, -.3]]) J[i] = mix(J[i], v, down); J[f.off === 'armR' ? LX : RX] = mix(J[f.off === 'armR' ? LX : RX], -2.5, down); J[f.off === 'armR' ? LZ : RZ] = mix(J[f.off === 'armR' ? LZ : RZ], f.off === 'armR' ? 1 : -1, down); } }
  if (!f.hung) return; const land = f.landed ?? f.tick + HURLED, k = seg(tick - f.tick, 1, 11) * (1 - seg(tick, land, land + 26)), lies = seg(tick, land - 6, land + 6) * (1 - seg(tick, land + 50, land + 90)), prone = -.3 * clamp(-e[9], 0, 1);
  for (const [i, v] of STREWN()[(f.nth ?? 0) % 3]) J[i] = mix(J[i], v + .12 * Math.sin(tick * .3 + i), .85 * k);
  for (const [thigh, shin] of [[RH, RK], [LH, LK]]) { J[thigh] = mix(J[thigh], prone + clamp(J[thigh], -.1, 0), lies); J[shin] = mix(J[shin], Math.min(J[shin], .12), lies); }
}
/** And whoever a hanging log sweeps off their feet leaves the ground, some higher than others. Metres. */
export const lifted = (f: Fate, tick: number) => f.flung && !f.hung && f.landed !== undefined && tick > f.landed && tick < f.landed + 14 ? .2 * Math.sin(Math.PI * (tick - f.landed) / 14) /* hurled that far he comes off the ground once more */ : f.hung ? (.18 + .4 * hash(f.tick, 32)) * Math.sin(Math.PI * clamp((tick - f.tick) / HURLED, 0, 1)) : 0;
const HEAD = new Vector3(), OVER = new Quaternion();
/** Someone without a head who is struck away by a club: over he goes in the time it takes to fall, and slides on to where the battle has him. at is under his boots, half is half of him, way the direction he is sent. */
export function flungLow(f: Fate, tick: number, at: THREE.Vector3, turned: THREE.Quaternion, half: number, way: number) {
  if (tick < f.tick) return; const t = tick - f.tick, s = t / 60, up = HEAD.set(0, 1, 0).applyQuaternion(turned), flat = Math.hypot(up.x, up.z), own = seg(flat, .02, .15), a = f.at![3], by = Math.max(Math.acos(clamp(up.y, -1, 1)), 1.52 * seg(t, 0, HURLED));
  const x = mix(Math.sin(way), up.x / (flat || 1), own), z = mix(Math.cos(way), up.z / (flat || 1), own); at.addScaledVector(up, half); const over = by - Math.acos(clamp(up.y, -1, 1));
  // The battle's body may roll on and on. He twirls once as he goes, and what is left of that when he is down brings him onto his chest: from there he slides.
  const first = wrap(way - a), once = first > -1.6 ? first - 2 * Math.PI : first; turned.multiply(OVER.setFromAxisAngle(HEAD.set(0, 1, 0), a - 2 * Math.atan2(turned.y, turned.w) + (once + wrap(Math.atan2(x, z) - way)) * whirled(t * TWIRL / 38) / (-2 * Math.PI)));
  turned.premultiply(OVER.setFromAxisAngle(HEAD.set(z, 0, -x).normalize(), over)); at.y = Math.min(at.y, f.at![1] + Math.max(.2 + (half - .2) * Math.max(0, Math.cos(by)), half + .3 * s - 4.9 * s * s)); at.addScaledVector(HEAD.set(0, 1, 0).applyQuaternion(turned), -half);
}
