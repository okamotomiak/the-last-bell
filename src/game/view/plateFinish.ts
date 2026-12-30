// How a man in plate is finished. A cut does not kill him where he stands: whoever has beaten him closes with him, throws him over backwards across his own leg,
// goes down on a knee beside him and drives the point of the long sword in under the helmet with both hands. Where nobody has the time for that he still goes over like the weight he carries.
// The battle only knows that he died and that the other one walks on: all of this is painted over it. Only what has happened already counts, and what is known a dozen ticks ahead, so it is the same live, played and jumped to.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { isKnight } from '../../sim/model.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import { POSE, frameAt, indexOf, pose, since, type Recording } from '../recording.ts';
import { knocks } from './gore.ts';
import { HIP, SOLE, handTo, legAt, mix, rowAt, seg } from './footPoses.ts';
import { GE, GL, GO, GP, GR, GS, GW, GX, GY, GZ, HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';
import { BESIDE, BLADE, HEAVY, KNEELS, LAST, LETS, NECK, SLOW, STABS, STRIKES, felledOf, leavesAt, sizeOf, type Fell } from './plateFell.ts';

const A = new Float32Array(POSE), B = new Float32Array(POSE), R = new Float32Array(24), H = new THREE.Vector3();
// Ticks, then how far along his hips are from where he stood, how high, the back forwards, aside and round, the head, right hip and knee, left hip and knee, right arm forwards, out, elbow, and the left one. He faces the one who throws him, so all of it goes backwards.
const THROWN = [
  [0, 0, .81, .1, 0, 0, 0, -.15, .3, -.1, .25, -.6, -.25, -.8, -.6, .25, -.8],
  [6, .03, .8, -.12, .05, .1, .4, -.1, .35, -.2, .4, -1, -.4, -.7, -.9, .5, -.6],
  [14, .13, .73, -.42, .1, .15, .3, -.4, .8, -.55, .7, -1.5, -.6, -.6, -1.4, .7, -.5],
  [21, .38, .56, -.92, .1, .2, .4, -1.05, .7, -1.3, .6, -1.4, -1, -.4, -1.2, 1.1, -.4],
  [28, .72, .25, -1.36, .05, .1, .45, -1.8, .5, -2, .45, -.8, -1.3, -.3, -.7, 1.3, -.3],
  [STRIKES, .82, .13, -1.5, 0, .05, -.15, -2, .5, -2.15, .5, -.4, -1.35, -.2, -.4, 1.35, -.2],
  [36, .88, .155, -1.45, 0, 0, .2, -1.8, .55, -1.95, .75, -.35, -1.25, -.4, -.35, 1.25, -.4],
  [45, .9, .12, -1.5, .04, 0, -.05, -1.62, .3, -1.98, .95, -.2, -1.1, -.35, -.2, 1.1, -.35]] as const;
const LIES = [...THROWN, [70, .9, .12, -1.52, .06, .05, -.12, -1.56, .16, -1.85, .75, -.1, -1.05, -.3, -.08, 1, -.45], [130, .9, .12, -1.52, .07, .06, -.14, -1.55, .12, -1.72, .45, -.08, -1.05, -.28, -.06, 1, -.42]];
/** With the other one over him he gets his free hand up against it, the other lies there with the sword in it, and it does not help him. */
const STABBED = [...THROWN, [54, .9, .125, -1.4, .02, .04, .45, -1.75, .6, -2.05, 1.05, -.2, -1.1, -.4, -1.3, .15, -.8], [STABS - 1, .9, .125, -1.4, 0, 0, .5, -1.8, .7, -2.05, 1.05, -.3, -1.05, -.5, -1.45, .1, -.7],
  [STABS + 4, .92, .15, -1.52, .05, .05, -.35, -2, .95, -1.75, .5, -.45, -1.2, -.9, -1.6, .4, -.9], [STABS + 11, .91, .125, -1.47, 0, 0, -.1, -1.7, .55, -1.95, .85, -.3, -1.1, -.6, -1.2, .5, -1], [STABS + 24, .91, .12, -1.52, .05, .04, -.15, -1.58, .2, -1.88, .8, -.15, -1, -.4, -.4, .9, -.8], [150, .91, .12, -1.52, .07, .06, -.18, -1.55, .12, -1.7, .42, -.08, -1.02, -.3, -.1, .98, -.45]];
const FALLEN = new Float32Array(24);

/** The one who goes down. */
export class PlateFall {
  aside = 0;   private t = 0; private hands = 0; private slow = 1;
  /** Puts his soles to `at` and `turn`. */
  at(r: Recording, b: BodyMeta, k: Fell, tick: number, at: THREE.Vector3, turn: THREE.Quaternion, floor: number): this {
    const t = this.t = tick - k.down; this.slow = k.throws ? 1 : SLOW; this.hands = k.throws ? 1 - seg(tick, leavesAt(r, k, tick), leavesAt(r, k, tick) + 10) : 0; this.aside = seg(t / this.slow, 22, 40); const [a] = this.row(), s = Math.sin(k.way), c = Math.cos(k.way);
    if (k.throws && !k.rings && t > STABS - 6 && leavesAt(r, k, tick) > k.down + STABS - 6) { k.rings = true; const pos: [number, number, number] = [k.x + s * NECK * k.K, floor + .2, k.z + c * NECK * k.K]; knocks(r, { tick: k.down + STABS, pos, name: 'clash', vol: .5, rate: 1.3 }); knocks(r, { tick: k.down + STABS + 1, pos, name: 'chest', vol: .4, rate: .8 }); }
    at.set(k.x + s * a * k.K, floor, k.z + c * a * k.K); turn.setFromAxisAngle(H.set(0, 1, 0), k.face + wrap(k.way + Math.PI - k.face) * seg(t, 0, 16));
    // Whatever moves him once he lies there takes him along.
    if (t > 150 && pose(r, b.slot, k.down + 150, frameAt(r, k.down + 150), A) && pose(r, b.slot, tick, frameAt(r, tick), B)) { at.x += B[0] - A[0]; at.z += B[2] - A[2]; } return this;
  }
  private row() { const { t, hands } = this, a = rowAt(LIES, t / this.slow, FALLEN); if (hands > 0) { const b = rowAt(STABBED, t, R); for (let i = 0; i < 16; i++) a[i] = mix(a[i], b[i], hands); } return a; }
  apply(J: Float32Array) {
    const r = this.row(); J[HY] = r[1] - HIP; J[OX] = J[OZ] = J[OW] = 0; J[TP] = r[2]; J[TR] = r[3]; J[TY] = r[4]; J[HP] = r[5]; J[HW] = .25 * seg(this.t, STRIKES, 80); J[RH] = r[6]; J[RK] = r[7]; J[LH] = r[8]; J[LK] = r[9]; J[RA] = J[LA] = .45 * seg(this.t, 12, 30);
    J[RX] = r[10]; J[RY] = 0; J[RZ] = r[11]; J[RE] = r[12]; J[LX] = r[13]; J[LY] = 0; J[LZ] = r[14]; J[LE] = r[15];
  }
}

// Ticks, how far along and beside him he is, his hips up and ahead, the back forwards and round to him, the head, and how much he kneels.
const WINS = [
  [0, 0, 0, .79, .02, .25, 0, 0, 0], [8, .28, .3, .74, .08, .32, .1, -.1, 0], [14, .56, .62, .7, .12, .46, .5, 0, 0], [22, .82, .8, .69, .12, .66, 1, .15, 0], [31, .955, .9, .72, .06, .5, 1, .25, 0],
  [41, .975, .95, .66, .03, .34, 1, .3, .25], [51, 1, 1, .49, .03, .16, 1, .35, 1], [58, 1, 1, .53, .01, .02, 1, .45, 1], [STABS, 1, 1, .47, .08, .42, 1, .2, 1], [71, 1, 1, .455, .09, .5, 1, .2, 1], [80, 1, 1, .47, .06, .4, 1, .3, 1], [LETS, 1.02, 1, .74, .03, .3, .7, .2, 0], [LETS + 30, 1.03, 1, .8, 0, .15, .3, .1, 0]] as const;
/** Where the hips are along the line at those moments, from where he began to where he kneels. */
const ALONG = [[0, 0], [20, .48], [51, 1], [300, 1]] as const, ON = new Float32Array(2);
/** The steps of the foot next to the one on the ground and of the other one: from when to when, and to where along the line. */
const NEAR = [[3, 13, .1], [28, 39, .27], [84, 95, .56]] as const, FAR = [[14, 26, .42], [40, 50, 1.02], [98, 108, .74]] as const;

/** How far down the blade that hand is. */
const GRASPS = .36;
export class PlateWin {
  /** How much of him is still at it, and how much of his place. */
  by = 0; slack = 0; loose = 0; speed = 0; /** strides he has taken on his way back, over those the battle has him take */ walked = 0; readonly late = true; private t = 0; private k!: Fell; private on = 0; private K = 1; private mirrored = false; private readonly place = new THREE.Vector3(); private face = 0; private held = 0;
  /** Whether he is at it at that tick. */
  ready(r: Recording, b: BodyMeta, tick: number): boolean {
    this.by = this.held = this.speed = this.walked = 0; if (!isKnight(b.type) || b.slot < 0) return false; const ix = indexOf(r); let k: Fell | undefined;
    for (let i = since(r.events, tick - LAST); i < r.events.length && r.events[i].tick < tick; i++) { const e = r.events[i]; if (e.type !== 'down') continue; const o = r.bodies[ix.slot.get(e.id) ?? -1]; if (!o || !HEAVY.has(o.type ?? '') || ix.down.get(e.id) !== e.tick) continue; const f = felledOf(r, o); if (f?.throws && f.by === b.slot) k = f; }
    if (!k || (ix.down.get(b.id) ?? Infinity) <= tick) return false; const t = tick - k.down, from = leavesAt(r, k, tick), after = tick - from; this.k = k; this.t = t; this.K = sizeOf(b);
    if (after > 0) { // he walks after where the battle has him, no faster than a man in plate can
      if (!pose(r, b.slot, from, frameAt(r, from), A)) return false; this.stands(from - k.down); const far = Math.hypot(A[0] - this.place.x, A[2] - this.place.z), takes = clamp(far * 34, 24, LAST - 110), u = clamp(after / takes, 0, 1); if (u >= 1 && after > 26) return false;
      this.held = 1 - (u * .35 + .65 * seg(u, 0, 1)); this.walked = far * (1 - this.held) / 1.35; this.speed = far * 60 / takes * seg(after, 4, 16) * (1 - seg(u, .8, 1));
    } else this.held = seg(t, 0, 4);
    this.by = seg(t, 0, 10) * (1 - seg(after, 0, 26)); this.slack = this.by; this.loose = 1 - this.by; this.stands(Math.min(t, from - k.down)); return true;
  }
  /** Where his hips are over the ground `t` ticks after the blow. */
  private stands(t: number) {
    const { k } = this, r = rowAt(WINS, t, R), u = rowAt(ALONG, t, ON)[0], s = Math.sin(k.way), c = Math.cos(k.way), a = this.on = mix(k.from[0], KNEELS * k.K, u), l = mix(k.from[1], k.side * BESIDE * k.K, r[1]); this.mirrored = k.side < 0;
    this.place.set(k.x + s * a + c * l, 0, k.z + c * a - s * l); this.face = k.way - .15 * k.side * seg(t, 4, 20);
  }
  /** Moves him from where the battle has him, `at` and `turn`, to where he is seen. */
  moves(at: THREE.Vector3, turn: THREE.Quaternion) {
    const { place: p, held, by } = this; at.x += (p.x - at.x) * held; at.z += (p.z - at.z) * held; const yaw = Math.atan2(2 * (turn.x * turn.z + turn.w * turn.y), 1 - 2 * (turn.x * turn.x + turn.y * turn.y)), k = Math.max(0, Math.min(by, 1)); turn.setFromAxisAngle(H.set(0, 1, 0), yaw + wrap(this.face - yaw) * k);
    this.seat.set(at.x, 0, at.z); this.yaw = yaw + wrap(this.face - yaw) * k;
  }
  private readonly seat = new THREE.Vector3(); private yaw = 0;
  /** A place along the line, beside it and over the ground, as he sees it. */
  private sees(a: number, l: number, y: number) { const { k, K } = this, s = Math.sin(k.way), c = Math.cos(k.way), x = k.x + (s * a + c * l) * k.K - this.seat.x, z = k.z + (c * a - s * l) * k.K - this.seat.z, fs = Math.sin(this.yaw), fc = Math.cos(this.yaw); return H.set((x * fc - z * fs) / K, y * k.K / K, (x * fs + z * fc) / K); }
  apply(J: Float32Array) {
    const { t, by, k, K } = this; if (by <= 0) return; const r = rowAt(WINS, t, R), set = (i: number, v: number) => { J[i] += (v - J[i]) * by; }, h = r[2], z = r[3], kneels = r[7], q = k.side, start = k.from[0] / k.K, on = this.on / k.K;
    set(HY, h - HIP); set(OX, 0); set(OZ, z); set(OW, 0); set(TP, r[4]); set(TR, 0); set(TY, mix(-.38 * q * r[5], -.34 /* the shoulder of the hand on the blade comes round */, kneels)); set(HP, r[6]); set(HW, -.2 * q * r[5]);
    /** hip, knee and ankle of a foot that stands where it was put down */
    const leg = (steps: typeof NEAR | typeof FAR, at: number): [number, number, number] => { let lift = 0; for (const [a, b, to] of steps) { const u = seg(t, a, b); at = mix(at, to, u); if (t > a && t < b) lift = .1 * Math.sin(Math.PI * u); } const ahead = (at - on) * k.K / K - z, [hip, knee] = legAt(ahead, h - SOLE - lift); return [hip, knee, clamp(-(hip + knee), -.6, .75)]; };
    const near = leg(NEAR, start - .16), far = leg(FAR, start + .16), knee = Math.acos(clamp((h - .07) / .41, -1, 1)), down: [number, number, number] = [-knee * .6, 1.62, .75], n = near.map((v, i) => mix(v, down[i], kneels));
    const [rh, rk, ra, lh, lk, la] = this.mirrored ? [...far, ...n] : [...n, ...far]; set(RH, rh); set(RK, rk); set(RA, ra); set(LH, lh); set(LK, lk); set(LA, la);
    for (const [X, YY, Z, E, o] of [[RX, RY, RZ, RE, -.2], [LX, LY, LZ, LE, .2]] as const) { set(X, -r[4] - .3); set(YY, 0); set(Z, o); set(E, -.6); }
    // His left hand goes to the other one's breast and shoves until that lies there.
    const chest = rowAt(LIES, t / 1, FALLEN), push = seg(t, 2, 11) * (1 - seg(t, 27, 38)); if (push > 0) { const lean = -chest[2]; handTo(J, false, this.sees(chest[0] - .13 * Math.cos(lean) + .38 * Math.sin(lean), .08 * q, chest[1] + .38 * Math.cos(lean) + .13 * Math.sin(lean)), push * by, h); }
    // The sword waits over his shoulder, comes over the top with the point down, and goes in along one line, leaning away from his face.
    const aims = seg(t, 36, 55) * (1 - seg(t, 84, LETS)), at = this.sees(NECK, 0, .15), away = Math.atan2(at.x, at.z) + .34 /* past his right ear, or he would have the pommel in his face */, deep = t < STABS ? mix(-.2, .2, seg(t, STABS - 6, STABS) ** 1.6) : .2 + .03 * seg(t, STABS, 71) - .45 * seg(t, 76, 88), long = BLADE - deep, slant = 1;
    const flat = Math.cos(slant) * long, hx = mix(-.27, at.x - Math.sin(away) * flat, aims), hy = mix(.92 + (h - .72), at.y + Math.sin(slant) * long, aims), hz = mix(.2 + z, at.z - Math.cos(away) * flat, aims);
    set(GX, hx); set(GY, hy); set(GZ, hz); set(GP, mix(-2.05, slant, aims)); set(GW, mix(.1, away, aims)); set(GO, 0); set(GS, 0); set(GE, 0); set(GR, 1); set(GL, 0);
    // The other hand has the blade itself, half way down.
    const holds = seg(t, 46, 56) * (1 - seg(t, 82, 92)); if (holds > 0) handTo(J, false, H.set(hx + Math.sin(away) * Math.cos(slant) * GRASPS, hy - Math.sin(slant) * GRASPS, hz + Math.cos(away) * Math.cos(slant) * GRASPS), holds * by, h);
  }
}
