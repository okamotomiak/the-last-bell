// A beast on fire. Singed once, it whips round and snaps at the place. Alight, it flings its head about, bites at its own flanks, lashes its tail, shudders
// and stamps, and whatever has wings beats them. Killed by it, it kicks for a few seconds and is still. Read from the same burns as people (ablaze.ts), at one tick,
// so a replay, a pause and a jump show the same. Nothing here changes the battle: it runs where it ran before.
import * as T from 'three';
import { clamp } from '../../sim/math.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import type { Blaze } from './ablaze.ts';
import type { Pose } from './beastRig.ts';

/** What the fire adds to a pose, in radians. Nose down and to its left are positive. */
export interface Panic { /** how much of all this there is, 0 to 1 */ by: number; nod: number; look: number; tilt: number; gape: number; roll: number; pitch: number; yaw: number; /** in parts of its height */ sink: number; lash: number; tuck: number; wing: number; /** right fore, left fore, right hind, left hind: how far each foot is lifted, or kicks */ feet: [number, number, number, number]; kicks: boolean }
const still = (): Panic => ({ by: 0, nod: 0, look: 0, tilt: 0, gape: 0, roll: 0, pitch: 0, yaw: 0, sink: 0, lash: 0, tuck: 0, wing: 0, feet: [0, 0, 0, 0], kicks: false });
const ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, { sin, max } = Math;
/** A killed one kicks for so many seconds. */
export const KICKS = 3.2;
/** The dead feel nothing, stone does not burn, and a swarm has no one body to throw about. */
const NUMB = new Set(['zombear', 'golem', 'batSwarm']);
/** In the middle of these it goes on with what it does, and only jerks. */
const BUSY = new Set<number>([ANIM.strike, ANIM.sweep, ANIM.leap, ANIM.climb, ANIM.vault]);

/** How a beast of this kind panics at a moment, or nothing. pace: a wolf 1, whatever is bigger is slower. */
export function panics(b: Blaze | undefined, kind: string, code: number, time: number, seed: number, pace = 1): Panic | undefined {
  if (!b || NUMB.has(kind)) return undefined; const o = still(), a = time * 9 * pace + seed * 40;
  if (code === ANIM.down) { // only what died of it kicks, less and less
    if (b.dead === undefined) return undefined; const t = b.dead / HZ, k = o.by = ease(t / .4) * (1 - ease((t - 1) / (KICKS - 1))); if (k < .01) return undefined;
    o.kicks = true; o.nod = -.3 * k + .3 * k * sin(a * .9); o.look = .3 * k * sin(a * .7 + 1); o.gape = k * (.3 + .2 * sin(a * .8)); o.lash = .45 * k * sin(a); o.wing = .25 * k * sin(a * 1.1);
    for (let i = 0; i < 4; i++) o.feet[i] = k * sin(a * (1.05 + .09 * i) + i * 1.9); return o;
  }
  const far = b.fire >= b.singe * .8, k = o.by = max(b.fire, b.singe * .8) * (BUSY.has(code) ? .3 : 1); if (k < .01) return undefined;
  if (!far) { // round to where it hurts, and a few quick snaps at it
    const side = b.part === 'armL' || b.part === 'legL' || b.part === 'body' ? 1 : -1, back = b.part === 'legL' || b.part === 'legR', snap = max(0, sin(a * 1.6));
    o.look = side * k * ((back ? 1.15 : .85) + .14 * snap); o.nod = k * (.12 + .2 * snap); o.tilt = -side * .25 * k; o.gape = .5 * k * (1 - snap); o.lash = .4 * k * sin(a * 1.2); o.tuck = .3 * k; o.roll = .05 * k * sin(a * 2.1); o.wing = .25 * k * snap;
    o.feet[back ? side > 0 ? 3 : 2 : side > 0 ? 1 : 0] = .6 * k * max(0, sin(a * .9)); return o;
  }
  // Now it throws its head up, now it bites at one flank and then at the other.
  const flank = Math.tanh(2.6 * sin(a * .23 + seed * 9)), bites = flank * flank, snap = sin(a * 1.25);
  o.look = k * (1.05 * flank + .25 * sin(a * .9)); o.nod = k * (-.66 * (1 - bites) + .18 * bites + .3 * sin(a * .74)); o.tilt = k * (-.22 * flank + .2 * sin(a * .57 + 1)); o.gape = k * (.38 + .26 * snap);
  o.roll = k * (.15 * sin(a * .52 + .7) + .035 * sin(a * 2.3)); o.pitch = k * .13 * sin(a * .61); o.yaw = k * (.2 * flank + .1 * sin(a * .43)); o.sink = k * (.07 + .05 * sin(a * .8)); o.lash = .75 * k * sin(a * 1.15); o.tuck = .45 * k; o.wing = k * (.45 + .5 * sin(a * 1.1));
  const s = sin(a * .85), t = sin(a * .85 + 1.7); o.feet = [k * max(0, s), k * max(0, -s), k * .6 * max(0, t), k * .6 * max(0, -t)]; return o;
}
/** Adds it to the pose of a dog, a bear or Dornak's great beast. The paws that are not lifted keep the ground. */
export function frets(p: Pose, o: Panic, hip: number, /** how much of it there is room for */ w = 1, /** it carries people on its back, who must not be shaken off */ laden = false) {
  const neck = .55 * w, head = .45 * w; p.neckYaw += o.look * neck; p.headYaw += o.look * head; p.neck += o.nod * neck; p.head += o.nod * head; p.headRoll += o.tilt * w; p.jaw = max(p.jaw, Math.min(1, o.gape * 1.5) * w); p.ears += (1 - p.ears) * o.by * w;
  p.tailYaw += o.lash * w; p.tail -= o.tuck * .6 * w;
  if (!laden && !o.kicks) { p.roll += o.roll * w; p.pitch += o.pitch * w; p.yaw += o.yaw * .6 * w; p.bend += o.look * .22 * w; p.y -= o.sink * hip * w; }
  if (laden) return;
  // p.paw: left fore, right fore, left hind, right hind
  [1, 0, 3, 2].forEach((from, i) => { const f = o.feet[from] * w, q = p.paw[i]; if (o.kicks) q[2] += f * .3 * hip; else { q[1] += f * .3 * hip; q[3] += f * .4; } });
}

interface Body { joints: string[]; parents: number[] }
/** The joints of those that play clips, by what they are. Not every beast has every one. */
const NECK = ['neck1', 'neck2'], TAIL = ['tail1', 'tail2', 'tail3', 'tail4'], SIDES = ['L', 'R'] as const;
const FORE = [['shoulder_F', 'elbow_F'], ['upper', 'fore']], HIND = [['hip_H', 'stifle_H'], ['thigh_', 'shin_'], ['thigh', 'shin']], WING = ['wingA', 'arm', 'humerus_'];
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), axis = new T.Vector3(), by = new T.Quaternion();
/** Adds it to a horse or to anything with wings, once its skeleton has been posed. on: how much of its weight is on its feet, 0 in the air. */
export function thrashes(rig: { readonly at: readonly T.Vector3[]; readonly q: readonly T.Quaternion[] }, { joints, parents }: Body, o: Panic, on: number) {
  const many = rig.at.length /* a model may have a jaw more than its skeleton */, id = (j: string) => { const i = joints.indexOf(j); return i < many ? i : -1; }, moved = new Uint8Array(many);
  const swing = (i: number, about: T.Vector3, angle: number) => {
    if (i < 0 || Math.abs(angle) < 1e-4) return; const from = parents[i]; axis.copy(about); if (from >= 0) axis.applyQuaternion(rig.q[from]); by.setFromAxisAngle(axis.normalize(), angle); moved.fill(0); const c = rig.at[i];
    for (let j = i; j < many; j++) if (j === i || parents[j] >= 0 && moved[parents[j]]) { moved[j] = 1; if (j !== i) rig.at[j].sub(c).applyQuaternion(by).add(c); rig.q[j].premultiply(by); }
  };
  const necks = NECK.map(id).filter(i => i >= 0), n = necks.length + 1; for (const i of [...necks, id('head')]) { swing(i, Y, o.look / n * 1.1); swing(i, X, o.nod / n * 1.2); } swing(id('head'), Z, o.tilt);
  TAIL.forEach((t, k) => { swing(id(t), Y, o.lash * (.3 + .1 * k)); }); swing(id('tail'), Y, o.lash * .5);
  // wings: on the ground they beat half open, in the air they only falter
  const flap = o.wing * (o.kicks ? 1 : .3 + .8 * on); for (const s of SIDES) for (const w of WING) { const k = s === 'L' ? 1 : -1; swing(id(w + s), Y, -k * .8 * flap * on); swing(id(w + s), Z, k * flap); }
  // feet: it paws the ground, or kicks where it lies. In the air they thrash.
  const air = 1 - on; SIDES.forEach((s, k) => { const side = 1 - k; for (const [legs, first] of [[FORE, 0], [HIND, 2]] as const) { const f = o.feet[first + side], names = legs.find(([top]) => id(top + s) >= 0); if (!names || joints.includes('neck1') && first === 2 && !o.kicks && on > .5) continue; /* whoever lifts a forefoot stands on the hind ones */
    const lift = o.kicks ? .45 * f : f * (.75 + .1 * air); swing(id(names[0] + s), X, -lift); swing(id(names[1] + s), X, Math.abs(lift) * (first ? .8 : 1.5)); } });
}
