// How a bear gets about on what it has left. On three legs the one that is alone at its end does the work of
// two: that end is thrown up while it swings, drops as it takes the weight, and the head goes against it. On two
// it lies on its belly and hauls itself on. The paws stay where the footfalls planted them.
import { MathUtils } from 'three';
import { LEGS, type BeastRig, type Pose } from './beastRig.ts';
import type { Steps } from './beastGait.ts';
import type { Loss } from './creatureLimbs.ts';
import { lift } from './beastPose.ts';

const { smoothstep: s } = MathUtils, TAU = Math.PI * 2;
export const missing = (ls: readonly Loss[]) => ls.reduce((a, l) => a | 1 << LEGS.indexOf(l.off), 0);
/** The paw it can still strike with: its own choice, the other one, or 0 when both are gone. */
export const striker = (gone: number, side: number) => (gone & 3) === 3 ? 0 : gone & 1 ? -1 : gone & 2 ? 1 : side;
/** The dead one's blow, with what it has: see which and jaws in zombearMotion.ts. */
export const pickable = (gone: number, pick: number) => { if (!(gone & 3) && !(gone & gone - 1) || pick > .8 && gone & gone - 1) return pick; const jaws = pick > .8; return gone & gone - 1 ? .85 : gone & 1 ? jaws ? .85 : .2 : jaws ? .95 : .6; };
/** How much longer its blow takes: see gripOf in sim/wounds.ts. */
export const slower = (gone: number) => (gone & 3) === 3 ? 2 : gone & 2 ? 1.7 : gone & 1 ? 1.2 : 1;
/** `free` is 1 while it is up and does nothing else, and 0 in the middle of a blow or once it is dead. */
export function hobble(p: Pose, rig: BeastRig, q: Steps, gone: number, tick: number, seed: number, free: number, live: number, /** the dead one hangs lower in front, and its head lower still */ dead: boolean) {
  if (!gone) return; const H = rig.hip, on = s(q.speed, .04, .3), n = LEGS.filter((_, i) => gone >> i & 1).length;
  for (let i = 0; i < 4; i++) {
    if (!(gone >> i & 1)) continue; const L = rig.limbs[i], front = i < 2, mate = q.paw[i ^ 1], alone = !(gone >> (i ^ 1) & 1);
    // What is left of the leg still tries to walk.
    const reach = Math.sin(TAU * q.phase + i) * on + .25 * Math.sin(tick * .045 + seed * 20 + i) * (1 - on);
    lift(p, rig, i, front ? [-.02, .34 + .05 * reach, .02 + .12 * reach, .8, .5] : [-.02, .34 + .05 * reach, .06 + .12 * reach, .7, .5], live);
    if (!alone) continue;
    const swing = mate.air < 0 ? 0 : Math.sin(Math.PI * mate.air), load = mate.air < 0 ? Math.exp(-mate.stand * 3.4) * s(mate.stand, 0, .12) * on : 0, k = free * (n > 1 ? .35 : 1), way = front ? 1 : -1;
    // Up on the hop and heavily down again. The head is thrown up to help it over.
    p.y += H * (.05 * swing - .045 * load - .025) * k; p.pitch += way * (-.12 * swing + .1 * load + .035) * k;
    p.neck += (front ? -.3 * swing + .24 * load : .2 * swing - .12 * load) * k; p.head += (front ? .1 * swing + .1 * load : -.06 * swing) * k;
    // Its weight hangs over the leg that is left.
    p.x -= L.side * (.075 + .02 * load) * free; p.roll += L.side * (.05 + .05 * load) * free; p.twist += way * L.side * .07 * k; p.bend -= way * L.side * .06 * k;
  }
  if (n < 2) return;
  const heave = Math.sin(TAU * q.phase) * on, fore = (gone & 3) === 3, hind = (gone & 12) === 12, side = (gone & 5) === 5 ? 1 : (gone & 10) === 10 ? -1 : 0, w = free;
  if (fore) { p.y -= H * (dead ? .28 : .4) * w; p.pitch += ((dead ? .31 : .6) + .03 * heave) * w; p.neck -= ((dead ? .95 : .85) + .08 * heave) * w; p.head -= (dead ? .5 : .22) * w; }
  else if (hind) { p.y -= H * (dead ? .24 : .34) * w; p.pitch -= ((dead ? .4 : .53) + .04 * heave) * w; p.neck += .2 * w; p.head += (.18 + .1 * heave) * w; }
  else { p.y -= H * (dead ? .37 : .42) * w; p.roll += side * .16 * w; p.neck -= (dead ? .6 : .22) * w; if (dead) p.head -= .3 * w; }
  // It drags itself on in jerks, and rolls from side to side with every haul.
  p.z += H * .035 * heave * w; p.roll += .07 * Math.cos(TAU * q.phase) * on * w; p.bend += .1 * Math.sin(TAU * q.phase + 1) * on * w; p.jaw += (.3 + .2 * heave - p.jaw) * .6 * w * on;
}
/** A leg in the air is put down this much nearer the middle when there is none beside it. */
export const inward = (gone: number, i: number) => gone >> (i ^ 1) & 1 ? .42 : 1;
/** Shorter steps, the more is missing. */
export const shorter = (gone: number) => gone ? gone & gone - 1 ? .5 : .66 : 1;
/** Its head is off. Nothing holds the forehand up any longer: the forelegs fold first and the end of the neck goes into the ground, then the rest comes down over it. One leg kicks once more. */
export function headless(p: Pose, rig: BeastRig, age: number, roll: number, side: number) {
  const H = rig.hip, down = s(age, .02, .27) * (1 - s(roll, .35, .95)), jolt = Math.exp(-(((age - .3) / .06) ** 2)), kick = Math.exp(-(((age - 1.62) / .12) ** 2));
  // The hips give way while the shoulders are still on their way down, so the rump comes after them instead of standing in the air on the stump
  const hips = s(age, .1, .34);
  p.pitch += (.4 - .5 * hips) * down; p.y -= H * (.2 * down + .03 * jolt); p.neck += (.5 - .4 * hips) * down; p.roll += .1 * side * down;
  for (let i = 0; i < 2; i++) lift(p, rig, i, [.05, .04, -.16, 1, .7], down);
  const leg = p.paw[side > 0 ? 3 : 2]; leg[2] -= H * .34 * kick; leg[1] += H * .1 * kick; leg[3] += .5 * kick; p.bend += .1 * kick * side; p.flex -= .12 * kick;
}
