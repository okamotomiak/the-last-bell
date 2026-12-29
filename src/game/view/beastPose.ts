// How a dog and a bear carry themselves: standing, on the move, and the named poses of a fight.
// Each named pose is a change to the pose beneath it. A paw given by a pose leaves the ground
// for a place near the body. Every other paw stays where the footfalls planted it.
import { MathUtils } from 'three';
import { hash } from '../../sim/math.ts';
import { HZ } from '../../sim/tune.ts';
import { CH, type BeastRig, type Channel, type Pose } from './beastRig.ts';
import type { Steps } from './beastGait.ts';
import { gaits } from './beastClips.ts';
import { strides } from './zombearClips.ts';

const { clamp } = MathUtils, ss = MathUtils.smoothstep, TAU = Math.PI * 2;
/** x (outward), y, z from where the paw stands at rest, heel, toes */
type Reach = [number, number, number, number, number];
type Shape = Partial<Record<Channel, number>> & { arms?: Reach; legs?: Reach; near?: Reach; off?: Reach };
type Names = 'buckle' | 'crouch' | 'spring' | 'bite' | 'brace' | 'dip' | 'flinch' | 'fold' | 'rest' | 'rear' | 'over' | 'drive' | 'across' | 'pin' | 'tug' | 'withdraw' | 'shove' | 'wind' | 'reach' | 'strike' | 'follow';
export const DOG: Partial<Record<Names, Shape>> = {
  crouch: { y: -.085, z: -.07, pitch: .12, flex: .2, neck: .16, head: -.06, tail: .1, ears: .8 },
  spring: { pitch: -.24, flex: -.34, neck: -.12, head: -.02, tail: .5, ears: 1, arms: [.0, .17, .2, .75, .5], legs: [.01, .11, -.1, .85, .9] },
  bite: { y: -.03, pitch: .03, flex: -.16, neck: .12, head: .1, ears: .9, tail: .25 },
  brace: { y: -.05, z: -.05, pitch: -.13, flex: .22, neck: .1, tail: .2 },
  shove: { y: .03, z: -.17, pitch: -.26, flex: .16, neck: -.14, head: .02, ears: .9, jaw: .25 },
  dip: { y: -.05, pitch: .09, neck: .34, head: .3, ears: .7 },
  flinch: { y: -.075, z: -.07, x: .05, pitch: .07, flex: .26, bend: -.32, neck: -.12, neckYaw: -.3, head: -.12, headYaw: -.5, headRoll: .3, ears: 1, tail: -.5, jaw: .3 },
  buckle: { y: -.07, pitch: .22, flex: .2, neck: .2, head: .3, tail: -.3, ears: .4, jaw: -.1 },
  fold: { y: -.2, pitch: .16, flex: .2, neck: .2, head: .3, tail: -.3, ears: .4, jaw: -.1, arms: [.02, .03, -.1, .9, .9], legs: [.03, .02, .1, .1, 0] },
  rest: { pitch: 0, flex: .12, neck: .1, head: .1, tail: -.2, jaw: -.05, ears: .3, arms: [.02, .06, .12, .6, .7], legs: [.01, .05, -.02, .5, .7] },
};
export const BEAR: Partial<Record<Names, Shape>> = {
  // The rush ends in one blow: up off that paw with the shoulder drawn back, down across him from outside, and on past the other foreleg.
  rear: { y: .15, z: -.1, pitch: -.36, yaw: .24, bend: .3, twist: .3, roll: -.12, neck: .16, head: .06, headYaw: -.26, ears: 1, near: [.36, 1.02, .1, .7, .5] },
  over: { y: .15, pitch: -.38, yaw: .12, bend: .16, twist: .2, roll: -.06, neck: .14, head: .06, headYaw: -.14, ears: 1, near: [.46, 1.36, .72, .1, 0] },
  drive: { y: .04, z: -.03, pitch: -.32, yaw: -.24, bend: -.28, twist: -.34, roll: .1, flex: -.2, neck: -.1, head: .1, headYaw: .4, ears: 1, near: [-.16, 1.1, .92, .2, .1] },
  across: { y: -.06, z: .1, pitch: -.02, yaw: -.42, bend: -.5, twist: -.46, roll: .2, neck: .06, head: .16, headYaw: .3, ears: 1, near: [-.56, .3, .56, .5, .4] },
  pin: { y: -.19, z: .06, pitch: .2, flex: .1, neck: .3, head: .4, ears: 1, arms: [.02, .2, .56, .12, .1] },
  tug: { y: .05, z: -.19, pitch: -.13, neck: -.12, head: -.1, headYaw: .2, headRoll: .12 },
  withdraw: { y: .07, z: -.13, pitch: -.24, neck: .02, head: -.1, ears: .7, arms: [.02, .3, .14, .7, .5] },
  // The whole back turns away with the paw, then throws it across.
  wind: { y: .2, z: -.12, pitch: -.52, yaw: .2, bend: .3, twist: .16, roll: -.07, neck: .22, head: .02, headYaw: -.3, ears: 1, near: [.3, 1.08, .02, .7, .4], off: [-.02, .34, .12, .7, .5] },
  reach: { y: .2, z: .03, pitch: -.46, yaw: .08, bend: .12, twist: .1, neck: .2, head: .02, headYaw: -.14, ears: 1, near: [.2, 1.12, .72, .1, 0], off: [-.02, .36, .1, .7, .5] },
  strike: { y: .1, z: .12, pitch: -.26, yaw: -.16, bend: -.24, twist: -.12, neck: .12, head: .04, headYaw: .2, ears: 1, near: [-.17, .93, 1.0, .25, .1], off: [0, .16, .06, .5, .3] },
  follow: { y: -.05, z: .1, pitch: .05, yaw: -.24, bend: -.34, twist: -.18, roll: .05, neck: .1, head: .1, headYaw: .3, ears: .8, near: [-.5, .3, .5, .6, .4], off: [.03, .0, .04, .1, 0] },
  flinch: { y: -.07, z: -.09, x: .05, pitch: .06, flex: .15, bend: -.16, neck: .16, headYaw: -.26, headRoll: .14, ears: 1, jaw: .5 },
  buckle: { y: -.14, pitch: .16, flex: .15, neck: .3, head: .4, ears: .4, jaw: .15 },
  fold: { y: -.38, pitch: .14, flex: .15, neck: .3, head: .4, ears: .4, jaw: .15, arms: [.04, .05, -.12, .7, .6], legs: [.06, .03, .2, .1, 0] },
  rest: { flex: .14, neck: .16, head: .16, jaw: .2, ears: .3, arms: [.1, .12, .2, .5, .4], legs: [0, .1, -.02, .4, .4] },
};

/** Adds a named pose. `side` 1 mirrors it for the left forepaw, -1 for the right. */
export function add(p: Pose, rig: BeastRig, shape: Shape | undefined, w: number, side = 1) {
  if (!shape || !w) return;
  for (const k of CH) {
    const v = shape[k];
    if (v) p[k] += v * w * (k === 'x' || k === 'yaw' || k === 'roll' || k === 'bend' || k === 'twist' || k === 'neckYaw' || k === 'headYaw' || k === 'headRoll' || k === 'tailYaw' ? side : 1);
  }
  for (let i = 0; i < 4; i++) {
    const s = rig.limbs[i].side, to = i > 1 ? shape.legs : shape.arms ?? (s === side ? shape.near : shape.off);
    if (to) lift(p, rig, i, to, w);
  }
}
/** Takes one paw off the ground, `w` of the way to a place given beside its shoulder or hip. */
export function lift(p: Pose, rig: BeastRig, i: number, to: Reach, w: number) {
  const paw = p.paw[i], h = rig.home[i], s = rig.limbs[i].side, k = Math.min(1, w);
  paw[0] += (h.x + s * to[0] - paw[0]) * k; paw[1] += (to[1] - paw[1]) * k; paw[2] += (h.z + to[2] - paw[2]) * k;
  paw[3] += (to[3] - paw[3]) * k; paw[4] += (to[4] - paw[4]) * k; paw[5] *= 1 - k; paw[6] *= 1 - k;
}

/** Standing and moving, from the footfalls. x, z and yaw say where the model stands. `busy` is 1 in the middle of a blow.
 *  `shift` is what the fight does to each paw: x, up, z, and how firmly it is held to the ground. */
export function carry(p: Pose, rig: BeastRig, s: Steps, x: number, z: number, yaw: number, tick: number, seed: number, busy: number, shift: Float64Array[]) {
  const { dog, hip: H } = rig, g = s.gait, on = ss(s.speed, .06, .5) * (1 - busy * .7), walk = Math.max(0, 1 - g), run = Math.max(0, g - 1), trot = 1 - walk - run;
  for (const k of CH) p[k] = 0;
  const wave = (n: number, at: number) => Math.cos(TAU * n * (s.phase - at));
  const [lf, lh] = dog ? [.54, .31] : [.56, .32];
  // Walk. Each end of the body rises over its standing leg and dips on the side of the lifted one.
  const w = on * walk, rise = H * (dog ? .013 : .017), fore = rise * wave(2, lf), hind = rise * wave(2, lh), span = rig.rest[rig.id.upperL].z - rig.rest[rig.id.thighL].z;
  const rc = (dog ? .04 : .11) * wave(1, lf), rh = (dog ? .045 : .09) * wave(1, lh), yc = (dog ? -.05 : -.075) * wave(1, lf - .31), yh = (dog ? -.07 : -.08) * wave(1, 0);
  p.y += w * (fore + hind) / 2; p.pitch += w * (hind - fore) / span;
  p.roll += w * (rc + rh) / 2; p.twist += w * (rc - rh); p.yaw += w * (yc + yh) / 2; p.bend += w * (yc - yh);
  p.x += w * H * (dog ? .02 : .075) * wave(1, (lf + lh) / 2);
  p.head += w * ((dog ? .035 : .06) * wave(2, lf + .1) + (dog ? .03 : .1)); p.neck += w * (dog ? .06 : .32 + .04 * wave(2, lf));
  // A bear swings its low head from side to side against the forepaw it stands on.
  if (!dog) { p.headYaw += w * .1 * wave(1, lf + .1); p.neckYaw += w * .06 * wave(1, lf); p.headRoll += w * .05 * wave(1, lf); }
  // Trot. Level back, a spring from each pair to the next.
  p.y += on * trot * H * -.026 * wave(2, .2); p.yaw += on * trot * -.02 * wave(1, 0); p.bend += on * trot * .035 * wave(1, .0); if (dog) { p.flex += on * trot * (.05 + .13 * wave(2, .14)); p.tail += on * trot * .1 * wave(2, .3); }
  p.neck += on * trot * -.07; p.head += on * trot * .02 * wave(2, .3);
  // Gallop. The back closes while all four paws are gathered under it and opens as the hind legs drive.
  const tuck = wave(1, dog ? .93 : .95), nod = wave(1, dog ? .64 : .7), reach = on * run;
  p.flex += reach * ((dog ? .84 : .3) * tuck + (dog ? .04 : .05)); p.pitch += reach * (dog ? .1 * nod : .13 * nod - .07); // a bear carries its rump level with its shoulders
  p.y += reach * H * ((dog ? .055 : .07) * wave(1, dog ? .97 : .02) - .03);
  p.roll += reach * .04 * wave(1, .3); p.neck += reach * ((dog ? .2 : .16) - (dog ? .11 : .1) * nod); p.head += reach * (.06 + .05 * nod); p.ears += reach * .75;
  p.tail += on * (.12 * trot + .42 * run + run * .26 * wave(1, .2)); p.curl += on * run * .2 * wave(1, .4);
  p.tailYaw += on * (.14 * walk * wave(1, .1) + .07 * trot * wave(1, .1));
  p.slide = H * (dog ? .05 : .085) * (1 - run * .4);
  // They have clips of their own for all of that.
  const dead = rig.kind === 'zombear', own = dog || dead || rig.kind === 'bear', still = (1 - ss(s.speed, .06, .5)) * (1 - busy); if (dead) strides(p, s, tick, seed); else if (own) gaits(p, dog, s.phase, tick / HZ, seed, still, w, on * trot, reach); if (dog) p.flex = p.flex * (1 + .4 * reach) + on * trot * .13 * wave(2, .14); else if (own && !dead) p.pitch -= .03 * (w + on * trot + reach); // a little more of a dog's back than the clip shows, and a bear's rump no higher than its shoulders
  if (rig.kind === 'dornak') for (const k of CH) p[k] = 0; // it has clips for all of that, see dornakClips.ts
  // Lean into a bend, sit back to stop, drive forward to start.
  p.roll -= clamp(s.speed * s.spin / 9.8 * .7, -.24, .24) * (rig.kind === 'bear' ? 1 - busy : 1) /* pulled up on both hind paws for a blow, it no longer leans into the bend */; const most = dog ? .85 : .45, curl = clamp(s.spin * (dog ? .2 : .17), -most, most) * (on * .8 + .2); p.bend += curl; p.tailYaw += curl * .9; p.neckYaw += curl * (dog ? .5 : .3); p.headYaw += clamp(s.spin * .14, -.55, .55); // head and shoulders are round first, the tail swings out against them
  p.pitch += clamp(-s.pull * .012, -.07, .07) * on; p.z += clamp(s.pull * .006, -.05, .05) * on;

  // Standing: weight goes from paw to paw, the head turns to something and stays on it a while.
  const calm = (1 - ss(s.speed, .05, .4)) * (1 - busy), time = tick / HZ, n = Math.floor(seed * 9973);
  const slow = Math.sin(time * .9 + seed * 17) * .6 + Math.sin(time * .53 + seed * 31) * .4, every = dog ? 1.7 : 2.9;
  const u = time / every + seed * 7, i = Math.floor(u), to = ss(u - i, 0, dog ? .2 : .42), look = (k: number, m: number) => { const a = hash(k + n, m) * 2 - 1; return a * Math.abs(a) ** .5; };
  const at = (m: number) => (look(i - 1, m) + (look(i, m) - look(i - 1, m)) * to) * (own ? .4 : 1);
  p.x += calm * H * .022 * slow; p.roll += calm * .016 * slow; p.bend += calm * .05 * at(3);
  p.headYaw += calm * (dog ? .55 : .42) * at(3); p.neckYaw += calm * .2 * at(3);
  p.head += calm * ((dog ? .1 : .16) * at(5) + (dog ? 0 : .1)); p.neck += calm * ((dog ? .1 : .16) * at(5) + (dog ? 0 : .14)); p.headRoll += calm * (dog ? .12 : .05) * at(8);
  const flick = Math.exp(-(((u - i - .55) / .035) ** 2)) * (hash(i + n, 11) > .45 ? 1 : 0);
  p.ears += calm * (.16 + .5 * flick);
  const cheer = dog ? .5 + .5 * Math.sin(time * .7 + seed * 40) : 0;
  p.tail += calm * (dog ? .1 : 0); p.tailYaw += calm * ((dog ? .36 : .05) * cheer * Math.sin(time * 9.5 + seed * 20) + .1 * slow);
  // A dog pants in bouts, quicker and wider after a run than at rest.
  const pant = dog ? ss(Math.sin(time * .55 + seed * 12), -.35, .1) : 0, beat = Math.sin(time * TAU * 3.4), calmBreath = Math.sin(time * TAU * (dog ? .42 : .25) + seed * 9);
  p.jaw = dog ? .14 + .4 * Math.max(pant * calm, .75 * on) + .1 * pant * calm * beat + .1 * run * nod : .06 + .12 * run;
  p.breath = (dog ? .022 : .02) * (calm * (calmBreath * (1 - pant * .7) + pant * .55 * beat) + run * on * tuck * .8);
  p.y += calm * H * .004 * calmBreath;

  const sin = Math.sin(yaw), cos = Math.cos(yaw), high = dog ? walk * .16 + trot * .2 + run * .33 : walk * .11 + trot * .12 + run * .17; // a bear barely clears the ground
  for (let k = 0; k < 4; k++) {
    const paw = p.paw[k], q = s.paw[k], dx = q.x + shift[k][0] - x, dz = q.z + shift[k][2] - z, front = k < 2;
    paw[0] = dx * cos - dz * sin; paw[2] = dx * sin + dz * cos;
    const back = (rig.home[k].z - paw[2]) / H, air = q.air < 0 ? 0 : (1 - shift[k][3]) * Math.sin(Math.PI * q.air ** (front ? .86 : .92)), early = q.air < 0 ? 0 : (1 - shift[k][3]) * ss(q.air, 0, .34) * (1 - ss(q.air, .34, .97));
    paw[1] = shift[k][1] + air * H * Math.max(.09, high * (front ? 1 : .8));
    // The heel comes up as the leg trails. In the air the wrist folds and the pads face back.
    const trail = front ? ss(back, .1, .5) * .75 : dog ? clamp(back * 1.15, -.32, .75) : ss(back, .08, .5) * .8;
    paw[3] = trail + early * (front ? (dog ? .75 + .5 * Math.min(1, g) : .7 + .3 * run) : dog ? .3 + .35 * run : .4) + clamp(shift[k][1] * 3, 0, .5);
    paw[4] = q.air < 0 ? clamp(shift[k][1] * 4, 0, .6) : (1 - shift[k][3]) * paw[3] * ss(q.air, 0, .2) * (1 - ss(q.air, .6, .95)) * 1.15 - (front ? .12 : .1) * ss(q.air, .7, .9) * (1 - ss(q.air, .93, 1));
    // A planted paw keeps its heading while the body turns over it.
    paw[6] = clamp(Math.atan2(Math.sin(q.yaw - yaw), Math.cos(q.yaw - yaw)), -.9, .9);
    // Hanging toes and claws must clear the ground, and the ball gives a little as the heel comes up.
    paw[1] += dog ? Math.max(0, .075 * Math.sin(clamp(paw[4], 0, 1.5)) - .02) : Math.max(0, .2 * Math.sin(clamp(paw[4], 0, 1.5)) - .01) + .022 * ss(paw[3], .1, .8);
    paw[5] = q.air < 0 ? .5 + .5 * Math.sin(Math.PI * q.stand) * on : .5 - .5 * Math.sin(Math.PI * q.air);
  }
}
