import { kicks, lasts, lingers, rowAt, slack, slid, type Dying } from './wargDeath.ts';
import * as THREE from 'three';
import type { Wound } from '../../sim/wounds.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import { clamp } from '../../sim/math.ts';
import { Kit } from './shapes.ts';
import { joint, span } from './engines.ts';
import type { ActorBatch } from './actors.ts';
import { pen, type Batch } from './batch.ts';
import { newAsk } from './wargRig.ts';
import type { Panic } from './beastFire.ts';

const fur = '#51483f', dark = '#302f30', ruff = '#706155', chin = '#b2a28a', nose = '#211f20';
const shape = (f: (k: Kit) => void) => () => { const k = new Kit(); f(k); return k.done(); };
const tooth = '#f2deb1';

export const wargShapes = {
  barrel: shape(k => {
    k.ball(1, { c: fur, k: [.235, .255, .57] });
    k.ball(1, { c: dark, k: [.25, .32, .32], at: [0, .025, .3] });
    k.ball(1, { c: fur, k: [.22, .245, .25], at: [0, -.025, -.37] });
    for (let i = 0; i < 6; i++) {
      const z = -.27 + i * .13;
      k.geo(new THREE.ConeGeometry(.115, .22 + i * .016, 5),
        { c: i % 2 ? dark : '#423d3b', at: [0, .224 + i * .019, z], r: [-.99, 0, 0] });
    }
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      k.geo(new THREE.ConeGeometry(.142, .37, 5), { c: i === 1 ? ruff : fur,
        at: [side * .175, .16 - i * .115, .28 + .04 * i], r: [-2.15, 0, .32 * side] });
    }
  }),
  wolf: shape(k => {
    k.ball(1, { c: fur, k: [.205, .21, .26] });
    k.box(.24, .135, .28, { c: ruff, at: [0, -.032, .228] }, .04);
    k.box(.168, .09, .094, { c: nose, at: [0, -.001, .351] }, .026);
    for (const side of [-1, 1]) {
      k.geo(new THREE.ConeGeometry(.096, .245, 4), { c: dark, at: [side * .133, .19, -.051], r: [-.28, 0, -.26 * side] });
      k.ball(.037, { c: '#ffb334', at: [side * .112, .047, .19], k: [1, .69, .64] });
      k.box(.142, .047, .087, { c: dark, at: [side * .115, .085, .17], r: [0, side * .27, side * .31] }, .013);
      k.geo(new THREE.ConeGeometry(.026, .114, 5), { c: tooth, at: [side * .087, -.124, .299], r: [Math.PI, 0, 0] });
      k.geo(new THREE.ConeGeometry(.106, .25, 5), { c: chin, at: [side * .148, -.089, .052], r: [-2.55, 0, side * .4] });
    }
  }),
  jaw: shape(k => {
    k.box(.178, .088, .285, { c: chin, at: [0, -.04, .131] }, .028);
    k.box(.159, .025, .244, { c: '#662e28', at: [0, .006, .136] }, .01);
  }),
  brush: shape(k => {
    k.ball(1, { c: fur, k: [.083, .1, .295], at: [0, 0, -.235] });
    k.geo(new THREE.ConeGeometry(.096, .34, 6), { c: dark, at: [0, 0, -.477], r: [-Math.PI / 2, 0, 0] });
  }),
  haunch: shape(k => k.pole(.94, .54, 1, 7, { c: fur })),
  hock: shape(k => k.pole(.88, .64, 1, 6, { c: dark })),
  paw: shape(k => k.box(.124, .1, .206, { c: nose, at: [0, 0, .036] }, .031)),
};

const body = new THREE.Matrix4(), head = new THREE.Matrix4(), limb = new THREE.Matrix4(), rolled = new THREE.Matrix4();
const hip = new THREE.Vector3(), knee = new THREE.Vector3(), paw = new THREE.Vector3();
/** What it has in its jaws, or is about to. */
export interface Bite { at: THREE.Vector3; /** how far its head has gone to it, 0 to 1 */ reach: number; /** side to side */ shake: number; /** 1 while it carries what it tore off */ carry: number; /** how hard it leans back on it */ haul: number; /** the jerk back as it comes away, 0 to 1 */ yank: number; /** how far it has backed off with it, in metres */ back: number; /** a whole trunk or a head: the jaws stay wide round it, but they close on a shin or a forearm */ thick: boolean }
/** How far a paw gives ground at a time while it drags something. */
const PACE = .1;
/** and how much less its neck gives once it hauls, so that what it holds comes along. */
const NECK = .22;
/** Between the teeth. x runs across the jaws, from one side of the muzzle to the other. */
export const maw = new THREE.Matrix4();
/** Where the teeth close, seen from the head. */
const THICK = new THREE.Vector3(0, -.33, .36), THIN = new THREE.Vector3(0, -.295, .335), tooth3 = new THREE.Vector3();
const goal = new THREE.Vector3(), neck = new THREE.Vector3(), from = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(), up = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), inverse = new THREE.Matrix4(), look = new THREE.Matrix4();
const smooth = THREE.MathUtils.smoothstep;
type Parts = Record<keyof typeof wargShapes, Batch>;
const stretch = new THREE.Vector3(), ask = newAsk(), unmoved = new THREE.Matrix4().makeTranslation(0, -.727, 0), unmoved2 = new THREE.Matrix4().makeTranslation(0, .727, 0);
const tau = Math.PI * 2;
// The rig faces +Z. Its right paws are at -X, front pair first.
const paws = ['armR', 'armL', 'legR', 'legL'] as const;

const seg0 = THREE.MathUtils.smoothstep, THICKNESS: Record<string, number> = { ribs: .2, chest: .2, loin: .17, hips: .17, neck1: .16, neck2: .13, head: .11, muzzle: .055, jaw: .04, bite: .02, ear_L: .02, ear_R: .02, elbow_L: .05, elbow_R: .05, wrist_L: .035, wrist_R: .035, stifle_L: .07, stifle_R: .07, hock_L: .035, hock_R: .035, paw_L: .04, paw_R: .04, hindpaw_L: .035, hindpaw_R: .035 };
/** Whatever of it is lowest lies on the ground: none of it goes in, and once it is down none of it hangs above. */
function grounds(rig: NonNullable<ActorBatch['beast']>, feet: THREE.Matrix4, lies: number) {
  let low = Infinity; for (const n in THICKNESS) { const v = goal.copy(rig.at[rig.id[n]]).applyMatrix4(feet); low = Math.min(low, v.y - THICKNESS[n]); } low -= base; feet.elements[13] -= low < 0 ? low : low * lies;
}
let base = 0;
const stands = new THREE.Matrix4(), OPEN: Record<string, string> = { armR: 'shoulder_R', armL: 'shoulder_L', legR: 'hip_R', legL: 'hip_L', head: 'neck2' };
/** Where the warg drawn last is open, by the part that was struck. */
export const openAt = (rig: NonNullable<ActorBatch['beast']>, part: string, out: THREE.Vector3) => out.copy(rig.at[rig.id[OPEN[part] ?? 'ribs']]).applyMatrix4(stands);
// The stride follows distance travelled. Offset the hind pair from the
// forelegs, fold them towards the belly in flight and reach before landing.
export function drawWarg(parts: Parts, feet: THREE.Matrix4, code: number, p: number,
  distance: number, speed: number, time: number, seed: number, flop: number, wounds: readonly Wound[], tick: number, actor?: ActorBatch, bite?: Bite, /** how much too near it stands to what it bites */ near = 0, /** knocked over but alive: how far it has gone down on its side, 0 to 1 */ spill = 0, /** strides so far, and whether all it does is wait for a way in */ phased = 0, waits = false, /** how it dies, where the battle shows by what */ dies?: Dying, /** on fire */ panic?: Panic) {
  const rig = actor?.beast; base = feet.elements[13];
  const fallen = code === ANIM.down, sunk = fallen ? p : .8 * spill;
  const k0 = fallen && rig ? dies : undefined, row = k0 && rowAt(k0), lie = k0 ? slack(k0) : 0, last = k0 && lasts(k0);
  const fold = row ? 0 : smooth(sunk, 0, .42);
  const roll = row ? row[1] / 1.56 : fallen ? smooth(sunk, .19, .79) : smooth(sunk, .02, .7);
  const rest = row ? 0 : smooth(sunk, .43, 1.06);
  const direction = k0?.way ?? (seed < .5 ? -1 : 1);
  const sag = row ? row[2] : fallen ? .31 * fold + .17 * roll : .47 * (1 - Math.cos(1.56 * roll)), centre = .727 - sag;
  if (k0) { // it goes over its paws, not about its own middle, and where it goes the battle has mostly moved it already
    const over = .42 * Math.sin(Math.min(1.56, row![1])); joint(rolled, feet, -direction * Math.max(0, over + direction * k0.aside), 0, slid(k0), 0, -direction * row![4]); feet = rolled;
  }
  if (sunk || row) {
    // Roll around the ribcage, keeping its underside on the recorded floor.
    const angle = direction * ((last?.heave ?? 0) + 1.56 * roll + .1 * Math.sin(Math.PI * rest));
    joint(rolled, feet, 0, centre, 0, 0, 0, angle);
    joint(rolled, rolled, 0, -centre, 0);
    feet = rolled;
  }
  pen.r = pen.g = pen.b = 1;
  // Whoever is knocked over and lives scrambles on, low, with short steps that stay where they are put.
  const down = fallen || flop > .1, leap = code === ANIM.leap && !down, crawl = fallen ? 0 : smooth(flop, .1, .8), creep = distance / .9 + seed;
  let injured = -1;
  if (!leap && !down) {
    // Favor one paw at a time, even when several legs are wounded.
    for (let i = wounds.length - 1; i >= 0 && injured < 0; i--) {
      const w = wounds[i];
      if (w.tick <= tick) injured = paws.findIndex(part => part === w.part);
    }
  }
  const run = leap || down || rig ? 0 : clamp(speed / 3.5, 0, 1);
  const phase = (fallen ? 0 : distance / 2.14) + seed, beat = phase * tau;
  const spring = leap && !rig ? Math.sin(p * Math.PI) : 0;
  // Gather, spring with the paws planted, snap at .55 when the blow lands, then back.
  const left = k0 ? lingers(k0) : 0; if (k0 && k0.bit >= 0 && left) p = k0.bit; const strike = code === ANIM.strike && !down || !!k0 && k0.bit >= 0 && left > 0;
  let wind = strike ? smooth(p, 0, .26) * (1 - smooth(p, .34, .5)) : 0, lunge = strike ? smooth(p, .36, .55) * (1 - smooth(p, .66, .97)) : 0;
  if (k0) { wind *= left; lunge *= left; }
  let k = bite?.reach ?? 0; const carry = bite?.carry ?? 0, shake = bite?.shake ?? 0;
  if (bite) goal.copy(bite.at).applyMatrix4(inverse.copy(feet).invert());
  if (bite) k *= smooth(goal.z / (Math.hypot(goal.x, goal.z) || 1), .25, .7); // it cannot bite behind itself
  // it sits back against the weight, more with every jerk, and is thrown back when it comes away
  const pull = bite ? k * bite.haul * clamp((.75 - goal.y) / .2, 0, 1) * (.09 + .07 * Math.abs(shake)) + .34 * bite.yank : 0, grip = bite ? k * bite.haul : 0;
  const stoop = k * clamp(.85 - goal.y, 0, .8), ahead = (row ? row[5] : 0) + THREE.MathUtils.lerp(.4 * lunge - .17 * wind - (strike ? near * (.55 * smooth(p, 0, .2) * (1 - smooth(p, .72, .97)) + .45 * lunge) : 0), clamp(goal.z - (rig ? .76 : .98), -.75, .6), k) - pull, rear = k * clamp(goal.y - .92, 0, .55);
  const breath = fallen || rig ? 0 : Math.sin(time * 3.6 + seed * 9);
  const h = row ? .727 - row[2] - .08 * wind : fallen ? centre : .727 + run * .052 * Math.cos(beat) + .012 * breath - .08 * wind - .2 * stoop - .11 * crawl * (1 - roll) - sag + .4 * rear - .13 * grip;
  const pitch = row ? row[3] + .13 * wind - .07 * lunge : fallen ? .22 * Math.sin(fold * Math.PI) : leap ? -.41 * Math.cos(p * Math.PI) : .05 * crawl * Math.sin(creep * tau) + .108 * run * Math.sin(beat) + .13 * wind - .07 * lunge + .3 * stoop - 1.15 * rear - .1 * grip - .22 * (bite?.yank ?? 0);
  joint(body, feet, .1 * shake * k, h, ahead, pitch, .04 * run * Math.sin(beat) + .16 * shake * k, .13 * shake * k + .05 * crawl * Math.cos(creep * tau) + (injured < 0 ? 0 : injured % 2 ? .08 : -.08));
  if (!rig) parts.barrel.put(body);
  joint(limb, body, 0, .04, -.51, -.33 + .26 * spring + .14 * Math.sin(beat) + .31 * rest, .2 * breath + direction * .38 * rest);
  if (!rig) parts.brush.put(limb);
  joint(head, body, 0, .191 - .07 * lunge + .05 * carry, .548 + .12 * lunge, .055 + .08 * breath - pitch * .45 + .58 * fold - .22 * rest - .3 * carry, .048 * breath - direction * .14 * rest + .62 * shake * carry, .3 * shake * carry);
  const mouth = bite && !bite.thick ? THIN : THICK, held = bite && !bite.thick ? .25 : .6;
  if (bite && k > 0) {
    // Point the muzzle at the limb and stretch the neck to it.
    neck.set(0, .17, .4).applyMatrix4(body); goal.copy(bite.at).sub(neck).normalize();
    look.lookAt(goal, zero, up.setFromMatrixColumn(feet, 1)); const low = bite.thick ? 0 : clamp(2.5 * stoop, 0, 1); // at a shin it does not peck down but lays its head aside and takes it across the jaws
    joint(look, look, 0, 0, 0, -.3 * low, (rig ? .34 : .5) * shake, (rig ? .5 : .7) * shake - .6 * low); q1.setFromRotationMatrix(look);
    // the teeth go exactly where the limb is, as far as the neck lets them
    head.decompose(from, q0, stretch); goal.copy(bite.at).sub(tooth3.copy(mouth).applyQuaternion(q1)).sub(neck);
    const far = goal.length(); head.compose(from.lerp(neck.addScaledVector(goal.divideScalar(far || 1), clamp(far, .06, .42 + .05 * grip)), k), q0.slerp(q1, k), one);
  }
  if (!rig) { joint(maw, head, mouth.x, mouth.y, mouth.z); parts.wolf.put(head); }
  const gape = Math.max(strike ? smooth(p, .16, .42) * (1 - smooth(p, .53, .6)) : 0, k * THREE.MathUtils.lerp(.95, held, carry ? 1 : bite?.haul ?? 0), held * carry); // wide open until it has the limb between its teeth
  if (!rig) {
    joint(limb, head, 0, -.093, .057, .06 + .11 * run + .45 * gape);
    parts.jaw.put(limb);
  }
  // while it pulls, each paw stands braced where it is until the body has gone back over it, and is then set down again further behind, one after the other
  const dig = bite && grip ? bite.back / PACE + 9 : 0;
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1, front = i < 2, sign = front ? 1 : -1;
    const t = (phase + .13 * (i % 2) + (front ? 0 : .49)) % 1;
    const contact = .355, swing = Math.max(0, (t - contact) / (1 - contact));
    const step = t < contact ? .5 - t / contact : -.5 * Math.cos(swing * Math.PI);
    let lift = .19 * Math.sin(swing * Math.PI) * run;
    if (injured === i) lift += .11;
    if (front) lift += .85 * rear + .02 * i * rear;
    const stretch = front ? .34 - .37 * spring : -.41 + .45 * p;
    const dz = leap ? stretch : step * .76 * run;
    const z = front ? .319 : -.367, y = h - Math.sin(pitch) * z;
    const tuck = smooth(sunk, front ? 0 : .14, front ? .4 : .58), kick = fallen ? 0 : .16 * roll * Math.sin(tick * .5 + i * 1.9);
    // on its feet three at a time: planted for .7 of the way, then quickly forward
    const c = (creep + [0, .5, .75, .25][i]) % 1, back = c < .7 ? .5 - c / .7 : -.5 * Math.cos((c - .7) / .3 * Math.PI), raise = c < .7 ? 0 : .09 * Math.sin((c - .7) / .3 * Math.PI);
    const d = (dig + [0, .5, .25, .75][i]) % 1, slip = grip * PACE * (d < .7 ? d - .35 : .35 * Math.cos((d - .7) / .3 * Math.PI)), dug = d < .7 ? 0 : grip * .1 * Math.sin((d - .7) / .3 * Math.PI);
    const footY = sunk ? .052 + .09 * tuck - (.32 + side * .06) * rest + crawl * raise * (1 - roll) : down ? .052 + crawl * raise : leap ? .06 + .1 * spring + (front ? 1 - p : p) * .09 : .052 + lift + dug;
    const hipZ = z + ahead, footZ = z + (leap || fallen ? 0 : (ahead + pull) * (front ? .7 : .12) + .1 * grip + slip) + (leap ? dz - .12 * sign * spring : dz + sign * .06) + crawl * (1 - roll) * .63 * back + kick + sign * (.32 * tuck - .16 * rest) + .095 * side * rest;
    const toes = leap ? .45 : lift * 1.35 + (front ? 1.1 * rear : 0);
    if (k0) {
      // Folded under it as it goes down, then slack: the upper pair sinks onto the lower one.
      const f = row![front ? 10 : 11], kick = kicks(k0, i), above = side * direction > 0 ? 1 : 0, own = k0.seed * 9 + i * 2.3; ask.paws[i * 3] = -.85 * row![2] * smooth(roll, .35, .95) + .3 * f * Math.min(1, row![2] / .3) * (1 - .55 * lie) - lie * (.02 + .05 * Math.sin(own)) + kick.y;
      ask.paws[i * 3 + 1] = (front ? .12 : .1) * f * (1 - lie) + (front ? .14 * Math.sin(own) + .02 : .1 * Math.sin(own) - .05) * lie + kick.z; ask.paws[i * 3 + 2] = lift * 1.35 + (front ? .9 * f : .5 * f); ask.aside[i] = -direction * lie * (above ? .2 : -.01); continue;
    }
    ask.aside[i] = 0; if (rig) { ask.paws[i * 3] = footY - .052; ask.paws[i * 3 + 1] = footZ - z - sign * .06; ask.paws[i * 3 + 2] = toes; continue; }
    const dy = y - footY, stride = footZ - hipZ, len = Math.max(.001, Math.hypot(dy, stride));
    const flex = Math.sqrt(Math.max(.003, .405 ** 2 - len * len * .25));
    const bend = sign * flex;
    const x = side * .166;
    hip.set(x, y, hipZ).applyMatrix4(feet);
    knee.set(x, (y + footY) / 2 - stride * bend / len, (hipZ + footZ) / 2 - dy * bend / len).applyMatrix4(feet);
    paw.set(x, footY, footZ).applyMatrix4(feet);
    span(parts.haunch, knee, hip, front ? .111 : .143);
    span(parts.hock, paw, knee, .072);
    joint(limb, feet, x, footY, footZ, toes);
    parts.paw.put(limb);
  }
  if (!rig) return;
  // Its own body does all of that, standing, running or in the air as its clips have it.
  ask.phase = phased + seed; ask.speed = k0 ? k0.speed : down ? 0 : speed; ask.time = tick ? tick / HZ : time; ask.seed = seed; ask.leap = leap ? p : -1; ask.waits = waits && !bite && !strike && !down; ask.slack = k0 ? smooth(k0.n, 1, 14) : 0; ask.dead = k0 ? 1 - left : fallen ? 1 : 0;
  inverse.copy(feet).invert(); if (leap) ask.trunk.makeRotationX(pitch * .5); else ask.trunk.multiplyMatrices(inverse, body).multiply(unmoved);
  ask.nod = (leap ? .5 * Math.sin(p * Math.PI) : 0) - .07 * lunge - pitch * .45 * +!leap + .58 * fold - .22 * rest - .3 * carry; ask.look = -direction * .14 * rest + .62 * shake * carry; ask.tilt = .3 * shake * carry; ask.gape = gape * .5; ask.grasp = Math.max(k, carry); ask.neck = .56 - NECK * grip;
  if (row) { ask.nod = row[6] - .07 * lunge; ask.look = direction * (row[7] + last!.lift); ask.tilt = direction * row[8]; ask.gape = .5 * Math.max(gape * left, row[9] + last!.gape); }
  ask.lash = ask.tuck = 0; if (panic) { // whatever it holds in its jaws it does not let go of
    const o = panic, w = 1 - ask.grasp; ask.nod += o.nod * w; ask.look += o.look * w; ask.tilt += o.tilt * w; ask.gape = Math.max(ask.gape, o.gape * w); ask.lash = o.lash; ask.tuck = o.tuck;
    if (!o.kicks) { joint(rolled, unmoved2, 0, -o.sink * .727, 0, o.pitch * w, o.yaw * w, o.roll * w); ask.trunk.multiply(rolled.multiply(unmoved)); }
    for (let i = 0; i < 4; i++) if (o.kicks) ask.paws[i * 3 + 1] += .17 * o.feet[i]; else if (!leap) { ask.paws[i * 3] += .2 * o.feet[i]; ask.paws[i * 3 + 2] += .6 * o.feet[i]; }
  }
  ask.reach = bite ? k : 0; ask.thick = !!bite?.thick; if (bite) { ask.at.copy(goal.copy(bite.at).applyMatrix4(inverse)); ask.hold.setFromRotationMatrix(inverse).multiply(q1); }
  rig.act(ask); if (k0) grounds(rig, feet, seg0(k0.n, 5, k0.lands)); for (let i = 0; i < rig.at.length; i++) actor!.set(i, rig.joint(i, feet, limb), i);
  stands.copy(feet); maw.compose(rig.bite, rig.head, one).premultiply(feet); if (carry) joint(maw, maw, 0, 0, -.07 * carry); // what it carries lies back in the corners of its mouth
}
