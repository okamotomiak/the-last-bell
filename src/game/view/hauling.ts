// People who clear rubble: two or more who drag a stone go backwards with their arms straight, others push from behind, one who finds it
// too heavy for him strains at it and calls the others, and what is light enough he picks up and carries off against his belly.
// All of it is read off the recording: what he is about, which piece it is and where that lies.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { sole } from './contact.ts';
import { own } from './gait.ts';
import { GL, GR, HP, HW, J, LA, LE, LH, LK, LX, LZ, RA, RE, RH, RK, RX, RZ, TP, TR, TY } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
type Role = 'pull' | 'push' | 'strain' | 'pick' | 'carry' | 'put';
const ROLES: [string, Role][] = [['Dragging', 'pull'], ['Pushing', 'push'], ['Picking up', 'pick'], ['Carrying', 'carry'], ['Putting', 'put']];
/** u: how far he is with it, or how far through one heave. high, far: where his hands go, over his soles and ahead of him, for a person of ordinary size. on: how hard he is at it. */
interface Haul { role: Role; u: number; high: number; far: number; on: number; /** for one who has let go for a moment: how far he is through calling the others */ calls: number; bar: Matrix4; right: Vector3; left: Vector3 }
const mine: Haul = { role: 'pull', u: 0, high: 0, far: 0, on: 1, calls: 0, bar: new Matrix4(), right: new Vector3(), left: new Vector3() };
let now: Haul | undefined; export const takesHaul = (h?: Haul) => { now = h; };

const slots = new WeakMap<Recording, { n: number; of: Map<string, BodyMeta> }>();
function piece(r: Recording, id: string) {
  let s = slots.get(r); if (!s || s.n > r.bodies.length) slots.set(r, s = { n: 0, of: new Map() }); for (; s.n < r.bodies.length; s.n++) { const b = r.bodies[s.n]; if (b) s.of.set(b.id, b); } return s.of.get(id);
}
const A = new Float32Array(POSE), Q = new Quaternion(), BACK = new Quaternion(), C = new Vector3(), HALF = new Vector3(), F = new Vector3(), S = new Vector3(), UP = new Vector3(0, 1, 0);
/** The spot on the piece nearest to this one. */
const onto = (p: Vector3) => p.sub(C).applyQuaternion(BACK).clamp(S.copy(HALF).negate(), HALF).applyQuaternion(Q).add(C);
/** Ticks from one try at something too heavy to the next. */
const TRY = 190;

/** What he is hauling at a tick, given his pose then. */
export function haulOf(r: Recording, idx: Index, b: BodyMeta, a: Float32Array, tick: number, K: number, seed: number): Haul | undefined {
  if (Math.floor(a[8] + 1e-3) !== ANIM.push) return; const note = idx.note(b.id, tick); if (!note?.site) return;
  const role = note.reason.includes('too heavy') ? 'strain' : ROLES.find(([w]) => note.reason.startsWith(w))?.[1], o = role && piece(r, note.site); if (!role || !o || !alive(o, tick) || !pose(r, o.slot, tick, frameAt(r, tick), A)) return;
  const h = mine, p = a[8] - ANIM.push, d = o.dims, floor = sole(a, b.dims); h.role = role; h.on = 1; h.calls = 0; h.u = role === 'pick' ? clamp(p / .3, 0, 1) : role === 'put' ? clamp((p - .7) / .29, 0, 1) : p;
  if (role === 'strain') { const c = (tick - note.tick + seed * 9) % TRY / TRY; h.on = seg(c, 0, .07) * (1 - seg(c, .46, .53)); h.calls = seg(c, .56, .66) * (1 - seg(c, .9, 1)); h.u = c; }
  C.set(A[0], A[1], A[2]); Q.set(A[3], A[4], A[5], A[6]).normalize(); BACK.copy(Q).invert(); if (o.kind === 'boulder') HALF.setScalar(d[0] * .8); else if (o.kind === 'log' || o.kind === 'bolt') HALF.set(d[0] * .9, d[1] / 2, d[0] * .9); else HALF.set(d[0] / 2, d[1] / 2, d[2] / 2);
  let rise = 0; for (let i = 0; i < 3; i++) rise += Math.abs(S.set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(Q).y) * HALF.getComponent(i);
  const yaw = Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])); F.set(Math.sin(yaw), 0, Math.cos(yaw)); const lifts = role === 'pick' || role === 'carry' || role === 'put';
  // He takes a stone by its upper edge to drag it, sets his palms against it to push, and has them under what he carries.
  const y = lifts ? C.y - rise : role === 'push' ? clamp(C.y + rise * .45, floor + .42 * K, floor + 1.12 * K) : clamp(C.y + rise, floor + .3 * K, floor + 1.02 * K), ahead = lifts ? F.x * (C.x - a[0]) + F.z * (C.z - a[2]) : .1;
  for (const [hand, s] of [[h.right, -1], [h.left, 1]] as const) { const w = s * (lifts ? .25 : .2) * K; onto(hand.set(a[0] + F.x * ahead + F.z * w, y, a[2] + F.z * ahead - F.x * w)); if (!lifts && role !== 'push') hand.y -= .015; }
  S.copy(h.right).add(h.left).multiplyScalar(.5); h.high = (S.y - floor) / K; h.far = ((S.x - a[0]) * F.x + (S.z - a[2]) * F.z) / K; if (h.far > 1.15 || h.high > 1.7) return;
  h.bar.makeRotationFromQuaternion(Q.setFromAxisAngle(UP, yaw)).setPosition(S); return h;
}
/** Where his hands are, unless they are off it for now. */
export const haulBar = (h?: Haul) => !h || (h.role === 'strain' && h.on < .3) || (h.role === 'pick' && h.u < .16) ? undefined : h.bar;
/** Puts the spot for one hand there. */
export function palm(right: boolean, out: Vector3) { if (now) out.copy(right ? now.right : now.left); return !!now; }

/** Bent knees with the boots flat under him, one ahead of the other. */
export function crouch(drop: number, apart: number) {
  const k = 2 * Math.acos(clamp(1 - drop / .82, .3, 1)); J[RK] = k + .15 * apart; J[LK] = k + .3 * apart; J[RH] = -k / 2 - .42 * apart; J[LH] = -k / 2 + .4 * apart; J[RA] = clamp(-J[RH] - J[RK], -.8, .5); J[LA] = clamp(-J[LH] - J[LK], -.8, .5);
}
/** How far his hips have to come down, and he has to bend, for his arms to get there. */
const HIPS = .84, TRUNK = .48;
export function bends(high: number, far: number, arm: number, least: number, sink = .27) {
  let best = least, off = 9; for (let t = least; t < 1.3; t += .03) { const drop = .04 + sink * seg(t, .1, 1.2), y = HIPS - drop + TRUNK * Math.cos(t), z = TRUNK * Math.sin(t) - .1 * seg(t, .3, 1.1), d = Math.hypot(y - high, far - z); if (d < arm) return t; if (d < off - .01) { off = d; best = t; } }
  return best; // out of reach: as near as he gets
}
let low = 0;
/** The pose, over whatever he does otherwise. */
export function hauls(seed: number, tick: number) {
  low = 0; if (!now) return; const { role, u, high, far } = now, heave = Math.sin(2 * Math.PI * u), sway = Math.sin(tick * .021 + seed * 30);
  J[GR] = J[GL] = J[TR] = J[TY] = 0; J[RZ] = -.12; J[LZ] = .12;
  if (role === 'pull' || role === 'strain') {
    // Weight back on the heels, back straight, and the arms no more than ropes. With each heave the hips go back and the chest comes up.
    const on = now.on, hard = role === 'strain' ? on : .5 + .5 * heave, shake = role === 'strain' ? .014 * on * Math.sin(tick * .9 + seed * 9) : 0, t = bends(high, far, .51, .16);
    crouch(.05 + (.27 * seg(t, .1, 1.2) + .05 * hard) * on, .75 * on + .15); J[TP] = mix(.04, t - .1 * hard + shake, on); J[HP] = mix(0, -.5 * t + .3 * hard, on); J[HW] = 0; J[TR] = shake + .03 * sway;
    J[RX] = J[LX] = mix(-.05, -t - .7, on); J[RE] = J[LE] = mix(-.2, -.12, on); low = .27 * seg(t, .1, 1.2) + .035 * hard;
    if (role === 'pull') { const back = seg(Math.sin(tick * .027 + seed * 41), .55, .85); J[HW] = (seed > .5 ? .95 : -.95) * back; J[TY] = J[HW] * .16; } // a look over his shoulder at where he is going
    const c = now.calls; if (c) { const beck = Math.sin(tick * .19); J[HW] = (seed > .5 ? 1.05 : -1.05) * c; J[TY] = J[HW] * .3; J[RX] = mix(J[RX], -2.35, c); J[RE] = mix(J[RE], -.75 - .5 * beck, c); J[RZ] = mix(J[RZ], -.4, c); J[TP] = mix(J[TP], -.03, c); }
  } else if (role === 'push') {
    // He leans in over the leading knee with the other leg long behind him.
    const t = Math.max(bends(high, far, .43, .42), .42); crouch(.07 + .16 * seg(t, .4, 1.2) + .03 * heave, 1.2); J[TP] = t + .07 * heave; J[HP] = -.62 * t; J[HW] = .16 * sway; J[RX] = J[LX] = -t - .95; J[RE] = J[LE] = -.55; J[RZ] = -.2; J[LZ] = .2; low = .05 + .14 * seg(t, .4, 1.2);
  } else {
    // Down to it on bent knees, up with it, and off with his back against the weight.
    const down = role === 'pick' ? seg(u, 0, .36) * (1 - seg(u, .45, 1)) : role === 'put' ? seg(u, 0, .9) : 0, t = role === 'carry' ? -.1 : mix(-.1, Math.max(.3, bends(high, far, .5, .3)), down);
    crouch(.03 + .33 * down, .3 + .3 * down); J[TP] = t; J[HP] = mix(.1, -.35 * t, down); J[HW] = role === 'carry' ? .22 * sway : 0; J[TR] = role === 'carry' ? .03 * sway : 0; J[RX] = J[LX] = mix(-.45, -t - .5, down); J[RE] = J[LE] = mix(-1.2, -.2, down); low = .035;
  }
}
/** Their legs under a load, on top of the recorded stride: deeper knees and boots further apart. */
export function heavily() { if (now && low) { own.dip += low * .85; own.wide += .05; } }
