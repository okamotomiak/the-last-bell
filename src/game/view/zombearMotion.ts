// What the zombie bear does that no living animal does: the broken gait, the blows, and the climb.
// A wall is ground stood on end. The way over it is one folded line, from the grass up the face, across the top and
// down again, and every paw holds one spot of that line while the body rises past it. All of it follows from the
// recorded path and how far along it the body is, so any tick can be drawn from cold.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { HANG, HEAVE, pull, type Climb } from '../../sim/zombear.ts';
import { ANIM, HZ, QP, QS, STRIDE, TUNE } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';
import { CH, newPose, type AnimalModel, type BeastRig, type Pose } from './beastRig.ts';
import type { Steps } from './beastGait.ts';
import { add, lift } from './beastPose.ts';

const { clamp, lerp, smoothstep: s } = T.MathUtils, TAU = Math.PI * 2;
type Shape = NonNullable<Parameters<typeof add>[2]>; type Blow = Shape & Required<Pick<Shape, 'near' | 'off'>>;

// ---- on the ground ----
const BITE: Blow[] = [ // lopsided: one paw comes over the top and hooks down across him while the jaws close
  /* wind */ { y: .26, z: -.06, pitch: -1.02, yaw: .2, flex: .12, bend: .34, twist: .28, roll: .2, neck: .16, head: -.02, headYaw: .1, headRoll: .36, ears: 1, near: [.4, 1.5, .06, .7, .5], off: [.1, .85, .42, .6, .4] },
  /* strike */ { y: .22, pitch: -.9, yaw: -.16, flex: -.2, bend: -.26, twist: -.24, roll: -.08, neck: .24, head: .1, headYaw: .16, headRoll: -.3, ears: 1, near: [-.16, 1.4, .74, .2, .1], off: [-.06, 1.26, .66, .2, .1] }, // both paws clap on to him at the height of his chest
  /* follow */ { y: .16, z: -.06, pitch: -.72, yaw: -.2, flex: .1, bend: -.2, twist: -.12, neck: .16, head: .14, headYaw: .2, headRoll: -.3, ears: 1, near: [-.2, 1.15, .74, .3, .2], off: [-.02, 1.05, .66, .3, .2] },
];
const SWIPE: Blow[] = [
  /* wind */ { y: .28, z: -.08, pitch: -1.06, yaw: .55, bend: .3, twist: .6, roll: -.16, neck: .3, head: .1, headYaw: -.45, headRoll: .3, near: [.62, 1.7, -.1, .7, .5], off: [.1, 1.05, .42, .7, .5] },
  /* reach */ { y: .28, pitch: -1.02, yaw: .3, bend: .16, twist: .3, roll: -.08, neck: .22, head: .02, headYaw: -.24, headRoll: .2, near: [.66, 1.6, .5, .1, 0], off: [.12, .95, .6, .3, .2] },
  /* strike */ { y: .24, pitch: -.92, yaw: -.46, bend: -.24, twist: -.5, roll: .1, neck: .16, head: -.04, headYaw: .46, headRoll: -.16, near: [-.28, 1.4, .8, .15, .1], off: [.12, 1.1, .5, .4, .3] },
  /* across */ { y: .2, z: -.04, pitch: -.8, yaw: -.75, bend: -.36, twist: -.6, roll: .16, neck: .12, head: -.02, headYaw: .65, headRoll: -.24, near: [-.92, 1.2, .6, .35, .3], off: [.14, 1, .46, .3, .2] },
  /* follow */ { y: .1, z: -.08, pitch: -.6, yaw: -.65, bend: -.38, twist: -.5, roll: .2, neck: .02, head: .06, headYaw: .55, headRoll: -.26, near: [-.6, .85, .6, .5, .4], off: [.03, .8, .5, .3, .2] },
];
/** The other paw comes over the top: it rears higher, the hips stay behind while the shoulders wind up over them, and it hacks down across him to the ground. */
const HACK: Blow[] = [
  /* wind */ { y: .34, z: -.1, pitch: -1.12, yaw: -.06, bend: -.12, twist: .82, roll: -.3, neck: .5, head: .2, headYaw: -.2, headRoll: .1, near: [.34, 2.15, .1, 1.1, .8], off: [.2, 1.2, .7, .5, .3] },
  /* reach */ { y: .36, z: -.06, pitch: -1.14, yaw: .1, bend: 0, twist: .34, roll: -.22, neck: .4, head: .1, headYaw: -.12, headRoll: .06, near: [.26, 2.1, .46, .5, .2], off: [.22, 1.05, .64, .3, .2] },
  /* strike */ { y: .22, pitch: -.88, yaw: -.2, bend: -.1, twist: -.46, roll: .24, neck: .1, head: 0, headYaw: .26, headRoll: -.2, near: [-.22, 1.4, .8, .2, .1], off: [.24, .8, .48, .5, .4] },
  /* across */ { y: .1, z: -.02, pitch: -.62, yaw: -.4, bend: -.3, twist: -.76, roll: .34, neck: .02, head: .04, headYaw: .4, headRoll: -.3, near: [-.5, .8, .72, .3, .2], off: [.2, .6, .46, .5, .4] },
  /* follow */ { y: 0, z: -.06, pitch: -.36, yaw: -.36, bend: -.34, twist: -.5, roll: .3, neck: 0, head: .1, headYaw: .36, headRoll: -.26, near: [-.46, .4, .5, .5, .4], off: [.1, .5, .5, .3, .2] },
];
/** Both paws at once, flat against his shield: it comes up only half way, draws them in to its chest and throws its whole weight after them. */
const SHOVE: Blow[] = [
  /* wind */ { y: .2, z: -.2, pitch: -.9, flex: .3, neck: -.1, head: .1, near: [.12, 1.05, .1, 1, .8], off: [.12, 1.05, .1, 1, .8] },
  /* reach */ { y: .22, z: -.1, pitch: -.92, flex: .1, neck: -.02, head: .02, near: [.06, 1.2, .4, .6, .1], off: [.06, 1.2, .4, .6, .1] },
  /* strike */ { y: .15, z: .02, pitch: -.8, flex: -.2, neck: .02, head: .04, headRoll: .14, near: [0, 1.2, .8, .05, -.3], off: [0, 1.2, .8, .05, -.3] },
  /* across */ { y: .13, z: .08, pitch: -.72, flex: -.26, neck: 0, head: .06, headRoll: .2, near: [.02, .95, .9, .05, -.2], off: [.02, .95, .9, .05, -.2] },
  /* follow */ { y: .06, z: .02, pitch: -.46, flex: -.1, neck: 0, head: .08, headRoll: .14, near: [.04, .42, .6, .3, .2], off: [.04, .36, .6, .3, .2] },
];
const PAWS = ['near', 'off'] as const, blend: Blow = { near: [0, 0, 0, 0, 0], off: [0, 0, 0, 0, 0] };
/** The pose `v` of the way along a row of them. A paw goes straight from one place to the next instead of dipping to the ground between them. */
function between(row: Blow[], v: number) {
  const i = Math.min(Math.floor(v), row.length - 2), w = v - i, a = row[i], b = row[i + 1];
  for (const k of CH) blend[k] = lerp(a[k] ?? 0, b[k] ?? 0, w);
  for (const k of PAWS) for (let j = 0; j < 5; j++) blend[k][j] = lerp(a[k][j], b[k][j], w);
  return blend;
}
/** The nth blow of its life: down with the right forepaw, round with the left, a shove with both, the right again, and every fifth time the jaws. */
export const picks = (n: number) => n % 5 === 4 ? n & 1 ? .85 : .95 : [.6, .2, BOTH, .6][n % 5];
/** Both forepaws at once. */
export const BOTH = .5;
/** The jaws, or a forepaw, and which: 1 the left, -1 the right. */
const jaws = (pick: number) => pick > .8, which = (pick: number) => pick > .9 || pick > .4 && pick <= .8 ? -1 : 1;
/** Down on its haunches before it goes up. */
const COIL: Shape = { y: -.3, z: -.3, pitch: -.24, flex: .5, neck: .1, head: .02 };
/** The part of a blow at which both forepaws are on the ground again. Until then its weight is on the hind paws alone. */
export const SLAM = .8;
const from: number[] = [];
/** One blow, `u` from 0 to 1. It lands at .55 whichever it is: a paw from the left, a paw from the right, or the jaws. */
export function savage(p: Pose, rig: BeastRig, u: number, active: number, pick: number) {
  if (!u) return;
  const give = s(u, SLAM - .03, SLAM + .04) * (1 - s(u, SLAM + .05, .99)) * active; p.y -= .07 * give; p.pitch += .05 * give; p.head -= .17 * give; p.neck -= .26 * give; // its weight comes down through the elbows
  add(p, rig, COIL, s(u, 0, .13) * (1 - s(u, .19, .36)) * active);
  const load = s(u, .1, .45), high = s(u, .4, .49), hit = s(u, .46, .55), through = s(u, .6, .72), home = clamp((u - .59) / (SLAM - .59), 0, 1) ** 1.1, side = which(pick);
  const last = side > 0 ? 1 : 0; from.splice(0, 7, ...p.paw[last]);
  if (jaws(pick)) {
    // It pulls up, throws itself in, and once it has hold it tears from side to side with its whole forehand.
    const lunge = s(u, .4, .54), shake = Math.sin((u - .56) * 44) * s(u, .56, .61) * (1 - s(u, .78, .94));
    add(p, rig, between(BITE, lunge + through), (load - home) * active, side);
    p.headYaw += .42 * shake * active; p.neckYaw += .3 * shake * active; p.headRoll += .3 * shake * active; p.bend += .16 * shake * active; p.roll += .08 * shake * active;
    for (let i = 0; i < 2; i++) p.paw[i][1] += .1 * Math.sin(Math.PI * home) * active; // both forepaws step back under it
    p.jaw += (1.1 * load * (1 - s(u, .53, .58)) + .12 - p.jaw) * active * (load - home);
  } else {
    // At the height of his chest the paw goes on through and out on the other side. Only then does the forehand come down.
    const past = s(u, .55, .64), sunk = s(u, .64, .77), i = side > 0 ? 0 : 1;
    add(p, rig, between(pick === BOTH ? SHOVE : side > 0 ? SWIPE : HACK, high + hit + past + sunk), (load - home) * active, side);
    if (pick !== BOTH) p.paw[i][0] -= .1 * (hit - past) * active; // a shield is on his left arm
    p.jaw += active * load * (1 - home) * (.95 - p.jaw);
  }
  // The paw it strikes with leaves the ground first. It heaves itself up off the other one.
  if (u < .45) { const w = s(u, .3, .45) / Math.max(load, .001); for (let j = 0; j < 7; j++) p.paw[last][j] = from[j] + (p.paw[last][j] - from[j]) * w; }
}
/** A dwarf is a head and a half shorter than whom those blows are made for: it comes down on him from higher up, with its shoulders and with the paws. */
export function stoops(p: Pose, u: number, active: number) { const by = s(u, .4, .54) * (1 - s(u, .64, .8)) * active; p.pitch += .16 * by; p.y -= .08 * by; for (let i = 0; i < 2; i++) p.paw[i][1] -= Math.min(DEEPER, Math.max(0, p.paw[i][1] - .3)) * by; }
const DEEPER = .42;
/** Nose ahead of the middle of the body as it stands. */
const NOSE = 1.36, tip = new T.Vector3();
/** Where the body stands to somebody `gap` metres off, whose skin or shield is `skin` metres nearer: back on its haunches, then thrown in. */
export function stand(gap: number, skin: number) { return clamp(gap - skin - NOSE, -.75, .12); }
/** How far the body is ahead of its recorded place through a blow, from the pose without that. The blow meets the skin at .55 and the head never goes through it. */
export function thrown(rig: BeastRig, gap: number, skin: number, u: number, pick: number) {
  const back = stand(gap, skin) - .24 * s(u, .03, .32), hit = s(u, .4, .55), away = s(u, .72, .99), side = which(pick), base = stand(gap, skin);
  rig.nose(tip); const free = gap - skin - .1 - tip.z; // the paws strike, the snout stops short of the shield
  let meet = free;
  if (!jaws(pick)) { const i = side > 0 ? 0 : 1; meet = Math.min(free, gap - skin + .1 - rig.at[rig.limbs[i].ids[4]].z - CLAW); }
  return Math.min(free, lerp(lerp(back, clamp(meet, -.7, .34), hit), base, away));
}
/** From the ball of a forepaw to the points of its claws. */
const CLAW = .16;

/** Lays the dead way of moving over the steps of a bear: the bare foreleg gives under it, the head hangs and swings late, the jaw never rests. */
export function rot(p: Pose, rig: BeastRig, q: Steps, tick: number, seed: number, busy: number) {
  const t = tick / HZ + seed * 40, go = s(q.speed, .15, 1.2), run = s(q.gait, 1, 2), free = 1 - busy, H = rig.hip;
  // The left foreleg, bared to the bone, folds a moment after it takes the weight. The shoulder drops into it and is thrown up again.
  const bad = q.paw[0], air = bad.air < 0 ? 1 : 1 - s(bad.air, 0, .35), on = bad.air < 0 ? bad.stand : bad.left, sag = Math.sin(Math.PI * clamp(on * 1.25, 0, 1)) ** 2 * air, kick = s(on, .72, 1) * air;
  p.y -= H * (.05 + .07 * sag * go) * free; p.pitch += (.05 + .1 * sag - .05 * kick) * go * free;
  p.roll += (.11 * sag - .05 * kick) * go * free; p.twist += .12 * sag * go * free; p.yaw += .05 * Math.sin(TAU * q.phase) * go * free;
  if (bad.air >= 0) { const w = Math.sin(Math.PI * bad.air) * go * free; p.paw[0][0] += .1 * w; p.paw[0][1] *= 1 - .45 * w; p.paw[0][3] += .35 * w; p.paw[0][4] += .4 * w; }
  // Running, the whole back closes over the hind paws and is thrown open again.
  const gather = TAU * (q.phase - .95); p.flex += (.68 * Math.cos(gather) - .04) * run * go * free; p.pitch += .11 * Math.sin(gather) * run * go * free; p.y -= H * .07 * Math.cos(gather) * run * go * free;
  // It never finds an even beat: some strides lurch, some hang.
  const n = Math.floor(t * .8), u = t * .8 - n, odd = lerp(hash(n, 71), hash(n + 1, 71), s(u, 0, 1)) - .5;
  p.x += .06 * odd * go * free; p.roll += .1 * odd * go * free; p.bend += .14 * odd * free;
  // Head low and lolling, a beat behind the shoulders.
  const loll = Math.sin(TAU * (q.phase - .22)) * go + (1 - go) * (Math.sin(t * .8) * .7 + Math.sin(t * 1.9) * .3), hang = .7 + .3 * Math.sin(t * .47);
  p.neck += (.24 + .12 * sag * go - .1 * run) * free; p.head += (.2 * hang + .06 * loll - .12 * run) * free;
  p.headRoll += (.2 + .17 * loll) * free; p.headYaw = p.headYaw * .6 + .13 * loll * free; p.neckYaw += .08 * loll * free;
  // Standing, it sways from paw to paw and now and then twitches all over.
  let breath = 0; const beat = t / 2.3, i = Math.floor(beat), jolt = Math.exp(-(((beat - i - .5) / .03) ** 2)) * (hash(i, 5) > .45 ? 1 : .2) * (1 - go) * free;
  { // the weight goes over to one side, a paw of the other is picked up and set down again, and the head swings after
    const still = (1 - go) * free, sway = Math.sin(t * 1.3), m = Math.floor(t * 1.3 / Math.PI), w = t * 1.3 / Math.PI - m, lift = Math.sin(Math.PI * clamp((w - .3) / .4, 0, 1)) * still, k = (m & 1 ? 0 : 1) + (hash(m, 9) > .5 ? 2 : 0);
    p.x += .11 * sway * still; p.roll += .05 * sway * still; p.headYaw += .34 * Math.sin(t * 1.3 - .7) * still; p.neckYaw += .24 * Math.sin(t * 1.3 - .4) * still; p.head += .12 * Math.sin(t * .8) * still;
    const heave = Math.sin(t * 2.4); p.y += .022 * heave * still; p.pitch -= .025 * heave * still; breath = .035 * heave * still; p.paw[k][1] += .1 * lift; p.paw[k][3] += .4 * lift; p.paw[k][4] += .3 * lift;
  }
  p.headYaw += .3 * jolt * (hash(i, 6) - .5) * 2; p.roll += .05 * jolt;
  // The jaw chews on nothing, in fits.
  const fit = s(Math.sin(t * .9), -.4, .5), chew = .5 + .5 * Math.sin(t * 7.3 + 2 * Math.sin(t * 2.1));
  p.jaw += (lerp(.32 + .5 * fit * chew, .5 + .38 * Math.cos(TAU * (q.phase - .6)), run) - p.jaw) * free; p.ears = .6; p.tail -= .2; p.breath = breath;
}
/** Just after the blow that ends it, in seconds: its forelegs go from under it at once, and only then does the rest follow. */
export const LATE = .2;
/** And how long after that its trunk strikes the ground. */
export const THUD = .58;
/** The blade drives its head down, the elbows fold and the chest drops between them. The hips still stand for a moment. */
export function linger(p: Pose, rig: BeastRig, age: number) {
  const drop = s(age, 0, .13) * (1 - s(age, LATE + .14, LATE + .5)), nod = s(age, 0, .06) * (1 - s(age, .1, .34)), sway = s(age, .08, .24) * (1 - s(age, LATE + .1, LATE + .5));
  // Whatever stride it was in, it ends up in the same heap. With the bend of a run still in its back its jaw would go a quarter of a metre into the ground.
  p.y -= p.y * drop; p.pitch -= p.pitch * drop; p.flex -= p.flex * drop; p.neck += (.39 - p.neck) * drop; p.head += (.37 - p.head) * drop;
  p.pitch += .3 * drop; p.y -= rig.hip * .24 * drop; p.z -= .14 * drop; p.flex += .16 * drop; p.neck += .2 * nod - .72 * drop; p.head += .2 * nod - .5 * drop; p.headYaw += .4 * sway; p.headRoll += .34 * sway; p.twist += .2 * sway; p.jaw += (.9 - p.jaw) * drop;
  for (let i = 0; i < 2; i++) { const q = p.paw[i]; q[0] += rig.limbs[i].side * .14 * drop; q[2] += (i ? .3 : .45) * drop; q[3] *= 1 - drop; }
}
/** Nothing holds up a leg of the dead. As the trunk goes over, `turn` round its length, the paws on top hang down across the belly instead of being carried round in the air with it. */
export function limp(p: Pose, rig: BeastRig, turn: number, roll: number) {
  const sn = Math.sin(turn), cs = Math.cos(turn), ground = -rig.hip * .5 * Math.abs(sn), hang = rig.hip * lerp(.55, .36, s(roll, .4, .9)), w = s(roll, .05, .35);
  for (const q of p.paw) { const over = Math.max(0, q[0] * sn + q[1] * cs - ground - hang) * w; q[0] -= sn * over; q[1] -= cs * over; }
}
/** Nothing under it: the legs keep running on air. */
export function flail(p: Pose, rig: BeastRig, tick: number, w: number) {
  if (!w) return;
  for (let i = 0; i < 4; i++) { const a = tick * .27 + [0, 2.4, 3.6, 1.1][i]; lift(p, rig, i, [.12, .24 + .1 * Math.cos(a), (i < 2 ? .16 : -.08) + .22 * Math.sin(a), .5 + .4 * Math.cos(a), .5], w); }
  p.pitch += .1 * Math.sin(tick * .11) * w; p.neck -= .3 * w; p.jaw += (1 - p.jaw) * w;
}

/** Swimming, `w` of the way in: low and level, nose held up, the forelegs paddling in turn under the chest, the hind legs trailing. `down` is how steeply it slides in, head first. */
export function paddle(p: Pose, rig: BeastRig, tick: number, seed: number, w: number, down: number) {
  if (!w) return;
  const t = tick / HZ + seed * 40, beat = t * TAU * 1.1, pull = Math.sin(beat);
  for (const c of CH) if (c !== 'jaw' && c !== 'ears') p[c] *= 1 - w;
  p.y += (-.3 + .035 * Math.sin(t * 2.3) + .02 * Math.cos(beat * 2)) * w; p.z += .03 * Math.cos(beat * 2) * w;
  p.pitch += (-.2 + .03 * Math.sin(t * 2.3 - .8) + .5 * down) * w; p.roll += .06 * pull * w; p.bend += .07 * pull * w; p.twist += .05 * pull * w; p.flex -= .08 * w;
  p.neck += (-.7 + .03 * Math.cos(beat * 2) - .2 * down) * w; p.head += (-.25 + .04 * Math.sin(t * 2.3)) * w; p.headRoll += (.12 + .06 * Math.sin(t * 1.3)) * w; p.headYaw -= .06 * pull * w; p.tail += .2 * w; p.jaw += (.3 + .1 * Math.sin(t * 5) - p.jaw) * w;
  for (let i = 0; i < 4; i++) {
    const a = beat + (i === 0 || i === 3 ? 0 : Math.PI), front = i < 2;
    lift(p, rig, i, front ? [-.02, .14 + .16 * Math.cos(a), .24 + .26 * Math.sin(a), .5 - .4 * Math.sin(a), .4] : [.02, .12 + .08 * Math.cos(a), -.34 + .16 * Math.sin(a), .9, .8], w);
  }
}

// ---- on the wall ----
/** Reach of the body ahead of and behind its middle, where it is laid onto the line. */
const SPAN = .62;
/** How low it presses itself to the wall. */
const PRESS = -.25;
/** Where each paw takes hold, measured from the middle, and how far out to the side: left fore, right fore, left hind, right hind. */
const HOLD = [[.8, .3], [.74, .32], [-.56, .36], [-.6, .34]];
/** Across the top it takes shorter steps. */
const SHORT = .4;
interface Fold { x: number[]; y: number[]; z: number[]; at: number[]; tilt: number[]; corner: number[]; edge: number[] }
export interface Way {
  tick: number; c: Climb; end: number; fell: boolean; cold: boolean; /** seconds from its death on the wall to the ground */ land?: number; /** how far behind its foothold it began, a gap the battle closes as it climbs */ off: number; fold: Fold; sin: number; cos: number;
  /** distance travelled at each point of the path, where that lies on the line, and how many strokes were made by then */ d: number[]; s: number[]; n: number[];
  /** which paw leads, and how many ticks it hangs back on the stone: two of them never climb in step */ lead: 0 | 1; lag: number; up?: [low: number, high: number, rise: number]; down?: [high: number, low: number, fall: number]; /** the stroke at which it leaps off the far edge */ let: number; /** that leap */ leap?: Leap; brakes?: boolean;
}
const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const read = (xs: readonly number[], ys: readonly number[], x: number) => {
  let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++;
  const w = xs[i + 1] - xs[i]; return w ? ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / w : ys[i];
};
/** Off the far edge it goes its own way, whatever its small body does in the battle: it gathers itself on the top, scrambles down the stone, and lands when that body does. `air` is the time that takes, `from` how far its middle is from the edge before. */
interface Leap { air: number; edge: number; high: number; low: number; from: number; /** seconds to the landing, for every HOP metres of the path from `at` on */ at: number; left: number[]; /** seconds after its body in the battle that it lands */ late: number; /** how far along the path the ground is */ foot: number; /** the tick of the first recorded frame there */ down?: number }
const EARLY = .12, HOP = .02, GATHER = .4;
function leaps(W: Way, up: number, id: number, high: number): Leap {
  const { via, legs } = W.c, left = [0]; let t = 0, land = 0, k = up;
  for (let d = W.d[up]; d < W.d[W.d.length - 1]; d += HOP) {
    while (k < legs.length - 1 && d >= W.d[k + 1]) { k++; if (k === id + 1) land = t; }
    t += HOP / pull(legs[k], d - W.d[k], W.d[k + 1] - d, TUNE.gravity); left.push(t);
  }
  const late = W.lead ? -EARLY : EARLY;
  return { air: Math.min((W.lead ? .74 : .62) + .22 * high, land), edge: W.fold.edge[W.fold.edge.length - 1], high, low: via[id + 1][1], from: -.3, at: W.d[up], left: left.map(v => v - land - late), late, foot: W.d[id + 1] };
}
/** Seconds since it landed at `d` along its path, less than nothing before. */
const since = (L: Leap, d: number) => { const i = clamp((d - L.at) / HOP, 0, L.left.length - 1), k = Math.floor(i); return lerp(L.left[k], L.left[Math.min(k + 1, L.left.length - 1)], i - k); };
function way(tick: number, c: Climb, own: number): Way {
  const { via, legs } = c, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), fold: Fold = { x: [], y: [], z: [], at: [], tilt: [], corner: [], edge: [] };
  const put = (x: number, y: number, z: number, tilt: number) => { const f = fold, k = f.x.length; f.at.push(k ? f.at[k - 1] + gap([x, y, z], [f.x[k - 1], f.y[k - 1], f.z[k - 1]]) : 0); f.x.push(x); f.y.push(y); f.z.push(z); if (k) f.tilt.push(tilt); return f.at[k]; };
  const d = [0]; for (let i = 0; i < legs.length; i++) d.push(d[i] + gap(via[i], via[i + 1]));
  const at: number[] = [], n: number[] = [], iu = legs.indexOf('up'), id = legs.indexOf('down'), W: Way = { tick, c, end: Infinity, fell: false, cold: false, off: 0, fold, sin, cos, d, s: at, n, let: Infinity, lead: own & 1 ? 1 : 0, lag: (own & 1 ? 0 : 22) + 12 * hash(own, 4) };
  if (iu > 0) {
    const [x, y, z] = via[iu], [, h] = via[iu + 1]; put(x - sin * 3, y, z - cos * 3, 0);
    const foot = put(x + sin * HANG, y, z + cos * HANG, 0); fold.corner.push(foot);
    const edge = put(x + sin * HANG, h, z + cos * HANG, 1); fold.edge.push(edge);
    for (let i = 0; i < iu; i++) at.push(foot - HANG - (d[iu] - d[i])); at.push(foot - HANG, edge - HANG); W.up = [d[iu], d[iu + 1], h - y];
  } else { const [x, y, z] = via[0]; at.push(put(x - sin * 3, y, z - cos * 3, 0) + 3); }
  for (let i = at.length; i < (id > 0 ? id : via.length); i++) at.push(put(via[i][0], via[i][1], via[i][2], 0));
  if (id > 0) {
    const [x, h, z] = via[id], [x1, y, z1] = via[id + 1];
    const edge = put(x - sin * HANG, h, z - cos * HANG, 0); fold.edge.push(edge);
    const foot = put(x1 - sin * HANG, y, z1 - cos * HANG, -1); fold.corner.push(foot); put(x1 + sin * 3, y, z1 + cos * 3, 0);
    at.push(edge + HANG, foot + HANG); while (at.length < via.length) at.push(foot + HANG + d[at.length] - d[id + 1]); W.down = [d[id], d[id + 1], h - y];
  } else { const [x, y, z] = via[via.length - 1]; put(x + sin * 3, y, z + cos * 3, 0); }
  // Strokes run on through the whole way, whole ones at the start of the wall and at the far edge, in step with the heaves of the recorded body.
  for (let i = 0; i < via.length; i++) n.push(!i ? iu > 0 ? -d[iu] / HEAVE : 0 : i === id ? Math.ceil(n[i - 1] + (d[i] - d[i - 1]) / SHORT - .3) : n[i - 1] + (d[i] - d[i - 1]) / (i > 1 && i > iu + 1 && (id < 0 || i < id) ? SHORT : HEAVE));
  if (id > 0) { const L = W.leap = leaps(W, Math.max(0, iu + 1), id, W.down![2]); let k = 0; while (k < L.left.length - 1 && L.left[k] < -L.air - GATHER) k++; W.let = read(d, n, L.at + k * HOP); }
  return W;
}
/** How far along its path the recorded body is. */
function progress(W: Way, x: number, y: number, z: number) {
  let best = Infinity, d = 0; const { via } = W.c, { up, down } = W;
  // On a face its height says it all: it is still drifting in from where it took hold.
  for (const [k, l] of [[1, up], [-1, down]] as const) if (l) {
    const i = W.d.indexOf(l[0]), low = via[k > 0 ? i : i + 1], high = via[k > 0 ? i + 1 : i], out = ((x - low[0]) * W.sin + (z - low[2]) * W.cos) * k;
    if (k > 0 && i === 1 && W.off && y <= low[1] + .01 && out < .1) return clamp((l[0] + out - W.off) / (1 - W.off / .4), 0, l[0]);
    if (y > low[1] + .01 && y < high[1] - .01 && out < .1) return l[0] + (k > 0 ? y - low[1] : high[1] - y);
  }
  for (let i = 0; i < via.length - 1; i++) {
    const a = via[i], b = via[i + 1], L = W.d[i + 1] - W.d[i], u = L ? clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / (L * L), 0, 1) : 0;
    const o = Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[1] + (b[1] - a[1]) * u - y, a[2] + (b[2] - a[2]) * u - z); if (o < best - 1e-4) { best = o; d = W.d[i] + L * u; }
  }
  return d;
}
/** The middle of the drawn body on the line. It is longer than the recorded one is wide, so it reaches up early, and lets itself down late. */
function middle(W: Way, d: number) {
  let v = read(W.d, W.s, d); const { up, leap } = W;
  if (up) {
    // Reared up it already reaches most of the way. From there it hauls itself over the edge at an even pace, and hangs after every stroke to reach again. At a whole stroke that is nothing, so no hold moves.
    const reach = Math.min(1.2, up[2] * .6) + HANG, end = W.d[W.d.length - 1], over = leap ? .55 : .12, ahead = lerp(reach, over, clamp((d - up[0]) / up[2], 0, 1)), pace = 1 - (reach - over) / up[2];
    v += ahead * s(d, up[0] - .8, up[0] + .25) * (1 - s(d, up[1], Math.min(up[1] + 1.4, end)));
    // Between two heaves its weight drags it back a hand's breadth before the next.
    v -= (.1 * pace + .06) * Math.sin(TAU * read(W.d, W.n, d)) * s(d, up[0], up[0] + .3) * (1 - s(d, up[1] - .3, up[1]));
  }
  // On the far edge it stops and gathers itself.
  if (leap) { const over = v - leap.edge - leap.from; v -= .5 * (over + Math.sqrt(over * over + .01)); }
  return v;
}
const spot = new T.Vector3(), fore = new T.Vector3(), hind = new T.Vector3(), rel = new T.Vector3();
/** A place on the line, and in `tilt` which way the surface runs there: 0 level, 1 straight up, -1 straight down. */
let tilt = 0;
function on(W: Way, v: number, out: T.Vector3, /** how near a fold it begins to turn */ R = .1) {
  const f = W.fold; let i = 0; while (i < f.at.length - 2 && v > f.at[i + 1]) i++;
  const w = (v - f.at[i]) / Math.max(1e-6, f.at[i + 1] - f.at[i]); tilt = f.tilt[i];
  // close to a fold a paw is turned half way
  const a = v - f.at[i], b = f.at[i + 1] - v; if (b < R && i < f.tilt.length - 1) tilt += (f.tilt[i + 1] - tilt) * .5 * (1 - b / R); else if (a < R && i) tilt += (f.tilt[i - 1] - tilt) * .5 * (1 - a / R);
  return out.set(lerp(f.x[i], f.x[i + 1], w), lerp(f.y[i], f.y[i + 1], w), lerp(f.z[i], f.z[i + 1], w));
}
/** The hold paw `i` keeps through stroke `k`: never on the very edge, and never in the fold at the foot. */
function hold(W: Way, i: number, k: number) {
  let v = middle(W, read(W.n, W.d, k)) + HOLD[i][0];
  // a forepaw hooks over the edge and hauls
  const near = W.up ? W.fold.edge[0] : NaN;
  if (v > near - (i < 2 ? .16 : .45) && v < near + (i < 2 ? .75 : .12)) v = near + .13;
  // and nothing is set down past the far side of the top
  if (W.leap) v = Math.min(v, W.leap.edge - .1); else if (W.up) v = Math.min(v, W.s[W.s.length - 1] + .45);
  for (const c of W.fold.corner) if (v > c - .26 && v < c + .24) v = v < c ? c - .26 : c + .24;
  return v;
}
export interface Planted { /** where on the line */ v: number; /** off it */ up: number; held: boolean; stroke: number }
const planted: Planted[] = [0, 1, 2, 3].map(() => ({ v: 0, up: 0, held: false, stroke: 0 }));
/** Which paws hold, and where the others are on their way to. Left fore goes with right hind, right fore with left hind. */
export function paws(W: Way, d: number) {
  const n = read(W.d, W.n, d);
  for (let i = 0; i < 4; i++) {
    const q = planted[i], odd = (i === 0 || i === 3 ? 0 : 1) ^ W.lead, late0 = i < 2 ? -.1 : .1;
    // strokes are counted from one reach of this paw to the next
    const t = Math.min(n, W.let), m = 2 * Math.round((t - odd - late0) / 2) + odd, late = late0 + (i < 2 && m < Math.floor(W.let) - 1 ? .34 * (hash(m + 9 + Math.floor(W.lag * 9), i + 1) - .5) : 0); // no two reaches take equally long
    // on the face it reaches quickly and sets its claws, and only then the body heaves itself up
    const half = W.up && m < read(W.d, W.n, W.up[1]) - 1.5 ? .2 : .33, u = (t - late - m + half) / (2 * half);
    if (u <= 0) { q.v = hold(W, i, m - 1); q.up = 0; q.held = true; q.stroke = m - 1; }
    else if (u >= 1) { q.v = hold(W, i, m + 1); q.up = 0; q.held = true; q.stroke = m + 1; }
    else { // where the next grip is the one it has, as on the edge it hauls itself over, the paw stays on it instead of pawing the air
      const from = hold(W, i, m - 1), to = hold(W, i, m + 1), w = s(Math.abs(to - from), .04, .3);
      q.v = lerp(from, to, s(u, 0, 1)); q.up = (i < 2 ? .12 : .13) * Math.sin(Math.PI * u) * w; q.held = !w; q.stroke = w ? m : m - 1;
    }
  }
  return planted;
}
const wall = newPose(), place = new T.Vector3(), turn = new T.Quaternion(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), basis = new T.Matrix4(), feet = [0, 1, 2, 3].map(() => new T.Vector3()), pads = [[0, 0], [0, 0], [0, 0], [0, 0]], q = new T.Quaternion();
const past = new Float32Array(POSE), goal = new T.Vector3();
/** Its shoulders over its soles: about there it turns over in the air. */
const TALL = .65;
/** How low its shoulders come over the paws that catch it, before it gathers itself. */
const DEEP = .44;
/** Down the far side it drops. Seconds after its body in the battle lands: when its forepaws strike the ground, and when its hind paws do. */
const TOUCH = -.08, LAND = .1;
/** A smooth line through `ys` at `xs`. */
function bow(xs: readonly number[], ys: readonly number[], x: number) {
  let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++;
  const w = xs[i + 1] - xs[i], u = clamp((x - xs[i]) / w, 0, 1), m = (k: number) => k <= 0 || k >= xs.length - 1 ? 0 : (ys[k + 1] - ys[k - 1]) / (xs[k + 1] - xs[k - 1]) * w, a = m(i), b = m(i + 1), d = ys[i + 1] - ys[i];
  return ys[i] + u * (a + u * (3 * d - 2 * a - b + u * (a + b - 2 * d)));
}
const GROUND = -9, SWING = [0, 0, 0, 0, 0, 0, 0], times = [0, 0, 0, 0, 0, 0, 0];
/** While it lies low on the top the forepaws go over the crest one after the other and take hold on the far face, seconds before the body follows. */
function reachOver(W: Way, L: Leap, rig: BeastRig, t: number, a: number) {
  const over = Math.min(.62, .5 * L.high) * lerp(.3, 1, s(t, -L.air - .1, -L.air + .35));
  for (let i = 0; i < 2; i++) {
    const late = (W.lead ? i ^ 1 : i) & 1, from = -L.air - .38 + .26 * late, u = clamp((t - from) / .24, 0, 1), hung = s(u, 0, 1), arc = Math.sin(Math.PI * u), side = rig.home[i].x * 1.2, q = planted[i]; if (!u) continue;
    on(W, L.edge, spot); feet[i].lerp(goal.set(spot.x + W.sin * .27 + X.x * side, L.low + L.high - over, spot.z + W.cos * .27 + X.z * side), hung);
    feet[i].y += .5 * arc; feet[i].x += W.sin * .16 * arc; feet[i].z += W.cos * .16 * arc; q.stroke = GROUND + 1; q.held = t > from + .38;
    for (const k of [0, 1]) pads[i][k] = lerp(pads[i][k], a - .8, hung);
  }
}
/** The way down over what `cling` has laid down, `t` seconds since the landing. `a` is how far its nose was up before.
 *  It tips over the edge, shoulders and forepaws first, slowly and then faster. Its rump gets no higher than it stood: the hind legs shove it outwards, not up. The forepaws take the weight, the chest dips between them, and the hind paws come down after. */
function clamber(W: Way, L: Leap, rig: BeastRig, t: number, a: number) {
  const p = wall, A = L.air, big = s(L.high, .5, 1.5), crest = L.high + TALL - .1, low = Math.min(1, crest - .1), H = crest - low, g = TUNE.gravity;
  // it is already going down at `v` as the paws leave the edge, and free fall takes it on from there
  const v = Math.min(1.4, .8 * H), w = v / 2, T = Math.min(A - .25, (Math.sqrt(w * w + 2 * g * Math.max(.02, H - v * (A + TOUCH) / 2)) - w) / g), off = TOUCH - T, P = off + A, sinks = H - v * T - g * T * T / 2;
  const c = W.fold.edge.length - 1, e = W.fold.at.indexOf(W.fold.edge[c]), x = W.fold.x[e], z = W.fold.z[e], edge = L.low + L.high;
  const on = s(t, -A, -A + .14), out = clamp((t + A) / P, 0, 1), fall = clamp(t - off, 0, T), air = s(t, off - .12, off + .06) * (1 - s(t, TOUCH - .02, TOUCH + .05)), sit = s(t, -A, -A + .4 * P) * (1 - s(t, off - .5 * P, off)), hit = s(t, TOUCH, TOUCH + .1) * (1 - s(t, LAND + .16, LAND + .6));
  // when: it gathers, goes out, pushes off, is half way down, strikes, stands on all four
  times[0] = -A; times[1] = -A + .4 * P; times[2] = off; times[3] = off + .5 * T; times[4] = TOUCH; times[5] = LAND; times[6] = LAND + .3;
  const put = (...v: number[]) => { for (let i = 0; i < 7; i++) SWING[i] = v[i]; return bow(times, SWING, t); };
  const far = put(L.from, .12, .52, .9, 1.22, 1.38, 1.45), u = clamp((t - TOUCH) / .15, 0, 1), sunk = -(v + g * T) * .15;
  const high = t < TOUCH ? crest - sinks * out * out - v * fall - g * fall * fall / 2 : t < TOUCH + .15 ? low + sunk * u * (1 - u) ** 2 + (DEEP - low) * u * u * (3 - 2 * u) : lerp(DEEP, TALL, s(t, TOUCH + .26, LAND + .62));
  const tip = lerp(a, -put(0, .5, .95, .98, .6, .08, 0) * lerp(.45, 1, big), on), sa = Math.sin(tip), ca = Math.cos(tip);
  place.addScaledVector(Y, TALL).lerp(goal.set(x + W.sin * far, L.low + high, z + W.cos * far), on);
  Z.set(W.sin * ca, sa, W.cos * ca); Y.set(-W.sin * sa, ca, -W.cos * sa); place.addScaledVector(Y, -TALL);
  for (const n of CH) wall[n] *= 1 - .8 * on;
  // Crouched on its haunches, stretched out in the air with its eyes on the ground, and folded up over the paws that catch it.
  p.y -= .2 * sit + .2 * hit; p.flex += .42 * sit + .42 * hit + (-.34 + .5 * s(t, off + .45 * T, TOUCH)) * air; p.neck -= .55 * air + .08 * hit; p.head -= .4 * air + .1 * hit; p.jaw = lerp(p.jaw, .45 + .5 * air, on); p.ears = .8;
  p.roll += (W.lead ? -1 : 1) * (.1 * air + .06 * hit); p.twist += (W.lead ? -1 : 1) * .12 * air;
  for (let i = 0; i < 4; i++) {
    const front = i < 2, k = W.lead ? i ^ 1 : i, late = k & 1, h = rig.home[i], q = planted[i], side = h.x * (front ? 1.2 : 1.12);
    const aim = (o: number, y: number) => goal.set(x + W.sin * o + X.x * side, y, z + W.cos * o + X.z * side); let flat = tip, loose = 0;
    if (front) { // they hold on the far face until the body slides off after them. Then the leg is stretched towards the spot where it will land long before it gets there
      const go = off - .22 + .05 * late, to = TOUCH + .05 * late; loose = s(t, go, go + .1) * (1 - s(t, to - .04, to)); q.stroke = t < go ? GROUND + 1 : GROUND; q.held = t <= go ? q.held : t >= to; flat -= .9 * (1 - s(t, go, go + .1));
      feet[i].lerp(aim(1.86 + .14 * late, L.low), s(t, go, to) ** 1.4);
    } else { // they stand on the edge until the body has gone out over it, trail behind it and swing in under it
      const from = -A + (.12 + .3 * late) * P, go = off + .05 * late, to = LAND + .05 * late, step = Math.sin(Math.PI * clamp((t - from) / .12, 0, 1)); loose = s(t, go - .1, go + .08) * (1 - s(t, to - .05, to)) + .5 * step; q.stroke = t < from ? GROUND + 1 : t < go ? GROUND + 2 : GROUND; q.held = t <= from || t >= from + .12 && t <= go || t >= to;
      feet[i].lerp(aim(-.09 - .05 * late, edge), s(t, from, from + .12)); feet[i].y += .07 * step;
      if (t > go) { rel.copy(place).addScaledVector(X, side).addScaledVector(Y, .08 + .1 * late).addScaledVector(Z, h.z - .3); feet[i].lerp(rel, s(t, go, go + .1)).lerp(aim(.95 + .12 * late, L.low), s(t, to - .13, to) ** 1.6);
        // drawn off the edge and down past it, no heel goes into the stone
        const foot = feet[i], by = Math.max(0, .34 * s(edge + .4 - foot.y, 0, .4) * s(t, go, go + .08) - (foot.x - x) * W.sin - (foot.z - z) * W.cos); foot.x += W.sin * by; foot.z += W.cos * by; }
    }
    if (on) { pads[i][0] = lerp(pads[i][0], flat + .06 + (front ? .35 : .9) * loose, on); pads[i][1] = lerp(pads[i][1], flat + (front ? .25 : .7) * loose, on); }
  }
}
/** How far the hind paws rein the body in: up a wall it never rises further than they reach, so that it has to push itself up off them. */
let reined = 0;
/** Lays the body on the wall at distance d along the way: `place`, `turn`, the pose, and where each paw is in the yard. */
function cling(W: Way, rig: BeastRig, d: number, tick: number, seed: number, /** seconds since the climb was over */ gone = 0) {
  const p = wall, v = middle(W, d), n = read(W.d, W.n, d), f = W.fold, { leap } = W, landed = !leap ? 0 : leap.down === undefined || d < leap.foot ? since(leap, d) + gone : (tick - leap.down) / HZ - leap.late; on(W, leap ? Math.min(v + SPAN, leap.edge) : v + SPAN, fore); on(W, v - SPAN, hind);
  const run = (fore.x - hind.x) * W.sin + (fore.z - hind.z) * W.cos, rise = fore.y - hind.y, up = Math.atan2(rise, run), a = up - .24 * Math.max(0, Math.sin(up)) ** 2, sa = Math.sin(a), ca = Math.cos(a);
  Z.set(W.sin * ca, sa, W.cos * ca); Y.set(-W.sin * sa, ca, -W.cos * sa); X.set(W.cos, 0, -W.sin);
  place.addVectors(fore, hind).multiplyScalar(.5);
  // Over an edge the back bridges it, belly just clear of the stone. In the fold at the foot it keeps its head out of the wall.
  let clear = 0; for (const e of f.edge) if (Math.abs(e - v) < SPAN) clear = Math.max(clear, rel.copy(on(W, e, spot)).sub(place).dot(Y));
  let nook = 0; for (const c of f.corner) nook = Math.max(nook, 1 - Math.abs(c - v) / (SPAN + .5));
  place.addScaledVector(Y, clear + .2 * s(nook, 0, 1));
  // Reared up at the foot of the wall it stands on its hind legs, rump off the grass. Coming down, its nose stays out of it.
  const low = Math.min(...f.y), dip = low + (a > 0 ? .12 + 1.1 * sa - .6 * ca : .2 - 1.25 * sa - .75 * ca) - place.y; place.y += .5 * (dip + Math.sqrt(dip * dip + .01)) * Math.abs(sa);
  for (const k of CH) p[k] = 0;
  const steep = Math.abs(sa), beat = Math.sin(Math.PI * n) * (W.lead ? -1 : 1), slip = Math.exp(-((((n / 5 + seed) % 1 - .5) / .04) ** 2)), now = tick / HZ + seed * 40;
  // Each heave comes up out of the bent hind legs: the rump sinks away from the stone between two of them and is driven up and in with the next.
  const low1 = .5 + .5 * Math.cos(TAU * n), haul = a > 0 ? s(steep, .3, .8) : 0, hang = haul * low1 * s(place.y - low, .95, 1.35); p.z = -.1 * haul * low1 - .2 * hang; p.pitch = .1 * hang - (W.up ? .2 - .1 * s(d, W.up[1] - .8, W.up[1] - .4) : .1) * haul * (1 - low1);
  // Hanging, it is out at arm's length with its hips away from the stone. The heave slams it in against the wall.
  p.y = PRESS * (.45 + .55 * steep) + .1 * clear - .12 * haul * (1 - low1) + .1 * hang; p.slide = rig.hip * .07;
  // The shoulder of the reaching paw goes up with it, the hips swing the other way.
  p.x = -.05 * beat; p.yaw = .07 * beat; p.bend = -.2 * beat; p.roll = .07 * beat; p.twist = .12 * beat; p.flex = .17 * Math.cos(TAU * n) + haul * (.16 * low1 - .12 * (1 - low1)) + .45 * clear - .1 * s(nook, 0, 1);
  p.neck = -.2 - .3 * hang + .16 * haul * (1 - low1) - .34 * s(nook, .2, 1) + .25 * clear * Math.sign(a); p.head = -.14 - .3 * s(nook, .2, 1) + .5 * Math.max(0, -sa) * -1;
  // On the way up its eyes are on the edge it grips: above it at first, and level with it as the chest comes over.
  const eyes = f.edge.length && a > 0 ? s(steep, .2, .6) * (1 - s(nook, .1, .5)) : 0;
  if (eyes) { on(W, f.edge[0], spot); const far = Math.max(.4, (spot.x - fore.x) * W.sin + (spot.z - fore.z) * W.cos), aim = clamp(a - Math.atan2(spot.y - fore.y - Y.y * .5 - Z.y * .3, far), 0, 1.3); p.neck += .5 * aim * eyes; p.head += .5 * aim * eyes; } p.headRoll = .2 + .14 * Math.sin(now * 1.7); p.headYaw = .16 * beat; p.neckYaw = .08 * beat;
  p.jaw = .25 + .55 * s(Math.sin(now * 6.1), -.6, .8) + .2 * slip; p.ears = .8; p.tail = -.2; p.tailYaw = .2 * beat;
  if (leap) { const g = s(landed, -leap.air - GATHER, -leap.air); p.y -= .26 * g; p.z -= .18 * g; p.flex += .42 * g; p.pitch -= .2 * g; p.neck += .16 * g; const on = .3 * s(landed, -leap.air - .32, -leap.air); place.x += W.sin * on; place.z += W.cos * on; }
  paws(W, d); reined = up > 0 ? 1 : 0;
  if (leap && W.up) { // the hind leg that still hangs below the edge comes over it before it gathers itself on the top
    const top = f.edge[0] + .13; reined = 1 - s(landed, -leap.air - .1, -leap.air + .05);
    for (let i = 2; i < 4; i++) { const h = planted[i], from = W.up[1] + .1 + .12 * (i - 2), u = s(d, from, from + .5), gap = top - h.v; if (u > 0 && gap > 0) { h.v = lerp(h.v, top, u); h.up = Math.max(h.up, .2 * Math.sin(Math.PI * u) * Math.min(1, gap / .3)); if (u < 1 && gap > .03) h.held = false; } } // one that is all but there already stays down
  }
  for (let i = 0; i < 4; i++) {
    const h = planted[i]; on(W, h.v, spot, .1 + 1.2 * h.up); const b = tilt * Math.PI / 2, out = HOLD[i][1] + .05 * (h.held ? hash(h.stroke + 40, i + 3) - .5 : 0);
    spot.x += X.x * out * rig.limbs[i].side - W.sin * Math.sin(b) * h.up; spot.y += Math.cos(b) * h.up; spot.z += X.z * out * rig.limbs[i].side - W.cos * Math.sin(b) * h.up;
    feet[i].copy(spot);
    // Pads flat on the stone, toes bent in so that the claws bite. A paw on its way hangs from the wrist.
    const hang = h.up / .17, front = i < 2; pads[i][0] = a - b + (front ? .08 : .32) + .5 * hang; pads[i][1] = a - b + .24 * (1 - hang) * Math.abs(tilt) + .5 * hang;
  }
  if (leap && landed > -leap.air - GATHER) reachOver(W, leap, rig, landed, a);
  if (leap && landed > -leap.air) clamber(W, leap, rig, landed, a);
  basis.makeBasis(X, Y, Z); turn.setFromRotationMatrix(basis);
}
/** The rig lifts paws less when the body is low. A paw on a wall must be exactly where it is. */
const squat = (rig: BeastRig, y: number) => clamp(1 + y / (rig.hip * .45), .4, 1);

/** Ticks from the run to the wall, and from the wall back to the ground. */
const ASIDE = .26, LOOK = 30, IN = 16, UP = 16, OUT = 30, was = new T.Vector3(), foot = [0, 1, 2, 3].map(() => new T.Vector3()), inv = new T.Quaternion();
const died = new Float32Array(POSE), HUNG = { W: undefined as unknown as Way, side: 0, low: 0, long: 0, d: 0, yaw: 0 };
/** Which of two it is: neighbours are never the same, so they neither run nor climb in step. */
export const twin = (id: string) => own(id) & 1 ? 1 : -1;
const own = (id: string) => { let n = 7; for (let i = 0; i < id.length; i++) n = n * 31 + id.charCodeAt(i) | 0; return n; };
/** The last stride before the wall: the forepaws are set down ahead of it and stay there, and the weight runs up against them. The rump stays up on its legs. */
const BRAKE: Shape = { y: -.13, z: -.26, pitch: .04, flex: .3, neck: -.34, head: -.16, jaw: .3 };
/** How far it is moved out from a wall at its back, and that wall. */
export interface Room { x: number; z: number; W?: Way; i: number }
/** Metres that spot `x`, `z` still lacks to the line behind which no heel goes into the stone. */
export const lacks = ({ W, i }: Room, x: number, z: number) => W ? Math.max(0, .4 - (x - W.fold.x[i]) * W.sin - (z - W.fold.z[i]) * W.cos) : 0;
/** The climbs of one recording. */
export class Climbs {
  private of?: Recording; private read = 0; private by = new Map<string, Way[]>();
  /** The climb a bear is on, or has just left, at a tick. */
  find(r: Recording, id: string, slot: number, tick: number) {
    if (this.of !== r || this.read > r.events.length) { this.of = r; this.read = 0; this.by.clear(); }
    for (; this.read < r.events.length; this.read++) { const e = r.events[this.read]; if (e.claws) { const l = this.by.get(e.id); if (l) l.push(way(e.tick, e.claws, own(e.id))); else this.by.set(e.id, [way(e.tick, e.claws, own(e.id))]); } }
    const l = this.by.get(id), i = l ? l.findLastIndex(w => w.tick - LOOK <= tick) : -1; if (i < 0) return;
    let W = this.ended(l![i], r, slot); const last = i ? this.ended(l![i - 1], r, slot) : undefined;
    // Straight from one wall onto the next there is no run to brake.
    W.brakes = !last || last.end + OUT <= W.tick - LOOK; if (last && !W.brakes && tick < W.tick - IN) W = last;
    return tick < W.end + OUT ? W : undefined;
  }
  /** The climb with its end known, as far as it is recorded. */
  private ended(W: Way, r: Recording, slot: number) {
    if (W.end === Infinity) { // it ends with the first frame in which it no longer climbs
      const fs = r.frames, o = slot * STRIDE; let i = fs.length - 1, lo = 0; while (lo < i) { const m = (lo + i) >> 1; if (fs[m].tick < W.tick) lo = m + 1; else i = m; }
      for (let seen = false; i < fs.length; i++) {
        if (slot >= fs[i].n) continue; const code = Math.floor(fs[i].xf[o + 8] * 2 / QS + .001);
        if (code === ANIM.climb) { if (!seen) { seen = true; 
            W.cold = this.far(W, fs[i].xf, o, r.bodies[slot].dims) > .7; const [x, , z] = W.c.via[0], d = (fs[i].tick - W.tick) * 2.4 / HZ, at = (fs[i].xf[o] / QP - x) * W.sin + (fs[i].xf[o + 2] / QP - z) * W.cos;
            if (!W.cold && d < .3) W.off = clamp((at - d) / (1 - d / .4), -.5, 0);
          } }
        else if (seen || fs[i].tick > W.tick + 8) { const f = fs[Math.max(0, i - 1)]; W.end = f.tick; W.fell = this.far(W, f.xf, o, r.bodies[slot].dims) < W.d[W.d.length - 1] - .25; break; }
      }
    }
    return W;
  }
  private far(W: Way, xf: ArrayLike<number>, o: number, dims: readonly number[]) { return progress(W, xf[o] / QP, xf[o + 1] / QP - dims[0] - dims[1] - .02, xf[o + 2] / QP); }
  /** The tick at which its body in the battle is down, seen from a tick after that. Its last step carries it past the foot at once, which by distance alone would be a tenth of a second. */
  private foot(W: Way, L: Leap, r: Recording, slot: number, dims: readonly number[], tick: number) {
    if (L.down !== undefined) return L.down;
    const fs = r.frames, o = slot * STRIDE; let i = Math.min(frameAt(r, tick) + 1, fs.length - 1); while (i > 0 && fs[i - 1].tick > W.tick && this.far(W, fs[i - 1].xf, o, dims) >= L.foot) i--; return L.down = fs[i].tick;
  }
  /** Half a tonne comes down off a wall, forepaws first and then the hind paws: calls `put` for each of the two blows on the ground that have been struck by now. */
  thumps(r: Recording, b: { id: string; slot: number; dims: readonly number[] }, tick: number, put: (x: number, y: number, z: number, at: number, front: boolean) => void) {
    const W = this.find(r, b.id, b.slot, tick), L = W?.leap; if (!W || !L || W.fell || !pose(r, b.slot, tick, frameAt(r, tick), died)) return;
    // until its body is down, when that will be is judged by how far it has come, as the pose is
    const d = tick > W.end ? L.foot : this.along(W, r, b.slot, b.dims, died, tick), at = d >= L.foot ? this.foot(W, L, r, b.slot, b.dims, Math.min(tick, W.end)) + L.late * HZ : tick - since(L, d) * HZ, i = W.fold.at.indexOf(L.edge);
    for (const front of [true, false]) { const t = at + (front ? TOUCH : LAND) * HZ, out = front ? 1.93 : 1; if (t <= tick) put(W.fold.x[i] + W.sin * out, L.low, W.fold.z[i] + W.cos * out, t, front); }
  }
  /** How far along its way it is drawn: on the stone each hangs a moment behind its body in the battle, in its own time, and has caught up at both ends. */
  private along(W: Way, r: Recording, slot: number, dims: readonly number[], at: Float32Array, tick: number) {
    const d = progress(W, at[0], at[1] - dims[0] - dims[1] - .02, at[2]), a = W.up ? W.up[0] : 0, n = read(W.d, W.n, d), back = W.lag * s(d, a + .1, a + .9) * (1 - s(n, Math.min(W.let, W.n[W.n.length - 1]) - 1.8, Math.min(W.let, W.n[W.n.length - 1]) - .1));
    if (W.leap && d >= W.leap.foot) this.foot(W, W.leap, r, slot, dims, tick);
    return back > .01 && pose(r, slot, tick - back, frameAt(r, tick - back), past) ? Math.min(d, progress(W, past[0], past[1] - dims[0] - dims[1] - .02, past[2])) : d;
  }
  /** Moves the climb that is laid out along the wall, out of the way of another that climbs close beside it. It comes back over the last `d` metres of its way: when the climb ends is not known while it is played. */
  private aside(W: Way, d: number, tick: number) {
    const len = W.d[W.d.length - 1]; let by = 0; for (const l of this.by.values()) if (!l.includes(W)) for (const o of l) {
      const dx = o.c.via[0][0] - W.c.via[0][0], dz = o.c.via[0][2] - W.c.via[0][2], side = dx * W.cos - dz * W.sin, far = Math.abs(side); if (Math.abs(o.tick - W.tick) > 120 || Math.cos(o.c.yaw - W.c.yaw) < .9 || Math.abs(dx * W.sin + dz * W.cos) > 1 || far > 2.1 || far < .05) continue;
      const from = Math.max(o.tick, W.tick) - 10; by -= Math.sign(side) * Math.min(ASIDE, (2.1 - far) / 2) * s(tick, from, from + 30) * (1 - s(d, len - 1.2, len - .2));
    }
    if (by) { was.copy(X).multiplyScalar(by); place.add(was); for (const f of feet) f.add(was); }
  }
  /** How far it is drawn out from the wall it has climbed down, while its small body in the battle stands with its back to the stone. */
  clear(r: Recording, id: string, slot: number, tick: number, out: Room) {
    out.x = out.z = 0; out.W = undefined; const W = this.by.get(id)?.findLast(w => w.tick <= tick && this.ended(w, r, slot).end <= tick); if (!W?.down || !pose(r, slot, tick, frameAt(r, tick), past)) return;
    const k = W.fold.corner.length - 1, i = W.fold.at.indexOf(W.fold.corner[k]), dx = past[0] - W.fold.x[i], dz = past[2] - W.fold.z[i], off = dx * W.sin + dz * W.cos; if (off < 0 || off > 1.6 || Math.abs(dx * W.cos - dz * W.sin) > 5 || past[1] > W.fold.y[i] + W.down[2]) return;
    const y = Math.atan2(2 * (past[3] * past[5] + past[4] * past[6]), 1 - 2 * (past[3] * past[3] + past[4] * past[4])) - W.c.yaw, c = Math.cos(y), rump = 1.24 * Math.max(0, c) + .42 * Math.abs(Math.sin(y)) + .3 * Math.max(0, -c), by = Math.max(0, rump - off); out.x = W.sin * by; out.z = W.cos * by; out.W = W; out.i = i;
  }
  /** The climb it was killed on, if it was hanging on a face then. */
  hung(r: Recording, b: { id: string; slot: number; dims: readonly number[] }, down: number) {
    const W = this.find(r, b.id, b.slot, down); if (!W || W.end === Infinity || down - W.end > 4 || !pose(r, b.slot, W.end, frameAt(r, W.end), died)) return;
    const y = died[1] - b.dims[0] - b.dims[1] - .02, d = this.along(W, r, b.slot, b.dims, died, W.end), side = W.up && d <= W.up[1] + .05 ? 1 : W.down && d >= W.down[0] - .3 ? -1 : 0; if (!side) return;
    const low = side > 0 ? W.fold.y[0] : W.fold.y[W.fold.y.length - 1], h = y - low; if (h < .3) return;
    HUNG.W = W; HUNG.side = side; HUNG.low = low; HUNG.long = this.fell(W, r, b, low, h); HUNG.d = d; HUNG.yaw = W.c.yaw + (side > 0 ? Math.PI : 0); return HUNG;
  }
  /** Seconds until it reaches the ground. It may catch on the edge for a moment on the way. */
  private fell(W: Way, r: Recording, b: { slot: number; dims: readonly number[] }, low: number, h: number) {
    if (W.land) return W.land; const fs = r.frames, o = b.slot * STRIDE; let i = frameAt(r, W.end);
    for (; i < fs.length && fs[i].tick < W.end + 240; i++) if (b.slot < fs[i].n && fs[i].xf[o + 1] / QP - low < b.dims[0] + b.dims[1] + .12) return W.land = Math.max(.12, (fs[i].tick - W.end) / HZ);
    return Math.max(Math.sqrt(2 * h / 9.81), (fs[Math.min(i, fs.length - 1)].tick - W.end) / HZ + .1);
  }
  /** Killed on the wall it lets go at once: it tips back off the stone with slack legs, strikes the ground and goes over, head away from the wall.
   *  `mesh` and `p` are how it lies in the end, `a` the recorded body, `age` seconds since. */
  drop(H: typeof HUNG, rig: BeastRig, p: Pose, mesh: AnimalModel, a: Float32Array, age: number, tick: number, seed: number) {
    const { W, side, long, d } = H, slack = s(age, .02, .3), lie = s(age, long - .06, long + .5);
    if (lie < 1) {
      cling(W, rig, d, W.end, seed); this.aside(W, d, W.end); inv.copy(turn).invert(); const k = squat(rig, wall.y);
      for (let i = 0; i < 4; i++) {
        const g = p.paw[i], o = rig.limbs[i].side, home = rig.home[i], sway = .05 * Math.sin(tick * .21 + i * 1.7) * slack; rel.subVectors(feet[i], place).applyQuaternion(inv);
        const x = lerp(rel.x, home.x + o * .12, slack), y = lerp(rel.y / k, i < 2 ? .34 : .3, slack), z = lerp(rel.z, home.z + side * (i < 2 ? .3 : .22) + sway, slack);
        g[0] = lerp(x, g[0], lie); g[1] = lerp(y, g[1], lie); g[2] = lerp(z, g[2], lie); g[3] = lerp(lerp(pads[i][0], .8, slack), g[3], lie); g[4] = lerp(lerp(pads[i][1], .6, slack), g[4], lie); g[5] = lerp(.2, g[5], lie); g[6] *= lie;
      }
      for (const c of CH) wall[c] *= 1 - slack * .8; wall.neck += (side > 0 ? -.3 : .2) * slack; wall.head += (side > 0 ? -.3 : .1) * slack; wall.headYaw += .3 * Math.sin(age * 5) * slack; wall.flex -= .16 * slack; wall.bend += .16 * slack; wall.jaw += .5 * slack;
      for (const c of CH) p[c] = lerp(wall[c], p[c], lie);
      place.x += a[0] - died[0]; place.y += a[1] - died[1]; place.z += a[2] - died[2];
      turn.multiply(q.setFromAxisAngle(X.set(1, 0, 0), -.75 * s(age, 0, long + .15)));
      mesh.position.lerpVectors(place, mesh.position, lie); mesh.quaternion.copy(turn.slerp(inv.copy(mesh.quaternion), lie));
    }
    rig.solve(p); rig.write(mesh, 0);
    // Whatever the battle's small body did, the big one stays above the ground and outside the stone.
    const c = W.fold.corner[side > 0 ? 0 : W.fold.corner.length - 1]; on(W, c, spot); let low = Infinity, out = Infinity;
    for (let i = 0, n = mesh.geometry.attributes.position.count; i < n; i += 37) { mesh.getVertexPosition(i, rel).applyQuaternion(mesh.quaternion).add(mesh.position); low = Math.min(low, rel.y); out = Math.min(out, ((spot.x - rel.x) * W.sin + (spot.z - rel.z) * W.cos) * side); }
    mesh.position.y += Math.max(0, H.low - .06 - low); const push = Math.max(0, .03 - out) * side; mesh.position.x -= W.sin * push; mesh.position.z -= W.cos * push;
  }
  /** Whether paw `i` has come down on the ground, not on the stone. */
  landed(i: number) { return planted[i].stroke === GROUND; }
  /** Which paws hold, one bit each. */
  grip() { return planted.reduce((m, q, i) => m | (q.held ? 1 << i : 0), 0); }
  /** Whether the climb is all there is to see. */
  whole(W: Way, tick: number) { return tick <= W.end && (W.cold || tick >= W.tick + UP); }
  /** Going up it keeps its head back from the stone: the neck gives until the snout is a hand's breadth off, up to where it looks over the edge. */
  private chin(W: Way, rig: BeastRig, p: Pose, w: number) {
    for (let n = 0; n < 2; n++) {
      rig.solve(p); rig.nose(rel).applyQuaternion(turn).add(place); const e = (rel.x - W.fold.x[1]) * W.sin + (rel.z - W.fold.z[1]) * W.cos + .18, top = W.up![2] + W.fold.y[1];
      const by = .5 * (e + Math.sqrt(e * e + .003)) * w * (1 - s(rel.y, top + .02, top + .3)); p.neck -= 1.4 * by; p.head += .5 * by;
    }
  }
  /** Puts the climb over the pose that is there, wholly or in part. `a` is the recorded body, `last` where it was as the climb ended. */
  apply(W: Way, rig: BeastRig, p: Pose, mesh: T.Object3D, a: Float32Array, last: Float32Array, dims: readonly number[], tick: number, seed: number, r: Recording, slot: number) {
    const over = tick > W.end, at = over ? last : a, d = this.along(W, r, slot, dims, at, Math.min(tick, W.end)), w = over ? 1 - s(tick, W.end, W.end + (W.leap ? OUT : 20)) : W.cold ? 1 : s(tick, W.tick - IN, W.tick + UP);
    if (W.brakes) add(p, rig, BRAKE, s(tick, W.tick - LOOK, W.tick - 14) * (1 - s(tick, W.tick - 14, W.tick - 2)));
    cling(W, rig, d, tick, seed, over ? (tick - W.end) / HZ : 0);
    // Shaken off, it comes away paws and all. Otherwise only the body moves on.
    this.aside(W, d, Math.min(tick, W.end));
    if (over) { was.set(a[0] - last[0], a[1] - last[1], a[2] - last[2]); place.add(was); if (W.fell) for (const f of feet) f.add(was); }
    if (w < 1) {
      const k = squat(rig, p.y);
      for (let i = 0; i < 4; i++) { const g = p.paw[i]; foot[i].set(g[0], g[1] * k, g[2]).applyQuaternion(mesh.quaternion).add(mesh.position); }
      q.copy(turn); inv.copy(mesh.quaternion); turn.copy(inv).slerp(q, w);
      for (const c of CH) p[c] += (wall[c] - p[c]) * w;
      place.lerpVectors(mesh.position, place, w);
      for (let i = 0; i < 4; i++) { const g = p.paw[i], far = foot[i].distanceTo(feet[i]), u = clamp((w * 1.3 - [0, .3, .15, .3][i]), 0, 1), v = s(u, 0, 1); feet[i].lerpVectors(foot[i], feet[i], v); g[3] += (pads[i][0] - g[3]) * v; g[4] += (pads[i][1] - g[4]) * v; g[5] = .5; g[6] *= 1 - v; g[1] = Math.min(.2, far * .35) * Math.sin(Math.PI * v); }
    } else for (const c of CH) p[c] = wall[c];
    // It is far longer than its body in the battle: nose and rump are kept out of the wall it comes to or leaves.
    const near = over && !W.fell ? 1 - s(tick, W.end + 10, W.end + OUT) : s(tick, W.tick - IN, W.tick - 4), aft = over || W.down && d > W.down[0]; let push = 0;
    if ((aft ? W.down : W.up) && !W.fell) {
      const c = W.fold.corner[aft ? W.fold.corner.length - 1 : 0]; on(W, c, spot); Z.set(0, 0, 1).applyQuaternion(turn); Y.set(0, 1, 0).applyQuaternion(turn);
      const [z, y] = aft ? [-1.42, .8] : [1.62, .95], x = place.x + Z.x * z + Y.x * y - spot.x, zz = place.z + Z.z * z + Y.z * y - spot.z, h = place.y + Z.y * z + Y.y * y, along = x * W.sin + zz * W.cos, e = (aft ? -along : along) + (aft ? .06 : .13), tall = (aft ? W.down![2] : W.up![2]) + spot.y;
      push = .5 * (e + Math.sqrt(e * e + .004)) * near * (1 - s(h, tall - .1, tall + .3)) * (aft ? 1 : 1 - s(d, W.up![1] - .3, W.up![1])) * (aft ? 1 : -1);
      place.x += W.sin * push; place.z += W.cos * push; for (const f of feet) { f.x += W.sin * push * (1 - w); f.z += W.cos * push * (1 - w); }
    }
    const k = squat(rig, p.y); inv.copy(turn).invert();
    for (let i = 0; i < 4; i++) {
      const g = p.paw[i], hop = w < 1 ? g[1] : 0; rel.subVectors(feet[i], place).applyQuaternion(inv);
      g[0] = rel.x; g[1] = (rel.y + hop) / k; g[2] = rel.z; if (w >= 1) { g[3] = pads[i][0]; g[4] = pads[i][1]; g[5] = planted[i].held ? .8 : .2; g[6] = 0; }
    }
    if (reined * w) for (let n = 0; n < 2; n++) { // out of reach of a hind paw, the body comes down to it and in to the stone
      rig.solve(p); was.set(0, 0, 0);
      for (let i = 2; i < 4; i++) if (rig.short[i]) was.addScaledVector(rel.subVectors(feet[i], place).applyQuaternion(inv).sub(rig.at[rig.limbs[i].ids[0]]).normalize(), rig.short[i] * reined * w * .45);
      if (was.lengthSq() < 1e-6) break;
      for (let i = 0; i < 4; i++) { const g = p.paw[i]; g[0] -= was.x; g[1] -= was.y / k; g[2] -= was.z; } place.add(was.applyQuaternion(turn));
    }
    if (W.up && d < W.up[1] + .3 && w) this.chin(W, rig, p, w);
    mesh.position.copy(place); mesh.quaternion.copy(turn);
    return d;
  }
}
