// Logs lie about and roll through people. Legs go over them or round them, and never through.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { POSE, pose, type Recording } from '../recording.ts';
import { stepTo, type Leg } from './gait.ts';

interface Trunk { x: number; y: number; z: number; /** along it */ ax: number; ay: number; az: number; /** level, and square to it */ nx: number; nz: number; half: number; r: number }
export interface Trunks { n: number; list: Trunk[]; tick: number; slots: number[]; bodies: number }
const known = new WeakMap<Recording, Trunks>(), P = new Float32Array(POSE);
/** Every loose log that lies more or less level at this tick. */
export function logsAt(r: Recording, tick: number, fi: number): Trunks {
  let t = known.get(r); if (!t) known.set(r, t = { n: 0, list: [], tick: NaN, slots: [], bodies: 0 }); if (t.tick === tick && t.bodies === r.bodies.length) return t;
  for (; t.bodies < r.bodies.length; t.bodies++) if (r.bodies[t.bodies]?.kind === 'log' && !r.bodies[t.bodies].frame) t.slots.push(t.bodies);
  t.tick = tick; t.n = 0;
  for (const slot of t.slots) {
    const b = r.bodies[slot]; if (tick < b.born || tick >= b.died || !pose(r, slot, tick, fi, P)) continue;
    const ax = 2 * (P[3] * P[4] - P[6] * P[5]), ay = 1 - 2 * (P[3] * P[3] + P[5] * P[5]), az = 2 * (P[4] * P[5] + P[6] * P[3]), l = Math.hypot(ax, az); if (l < .85) continue;
    const o = t.list[t.n] ??= {} as Trunk; t.n++; o.x = P[0]; o.y = P[1]; o.z = P[2]; o.ax = ax; o.ay = ay; o.az = az; o.nx = az / l; o.nz = -ax / l; o.half = b.dims[1] / 2; o.r = b.dims[0];
  }
  return t;
}
const reach = (o: Trunk, m: Matrix4) => { const e = m.elements; return Math.abs(e[13] - o.y) < 1.6 && Math.hypot(e[12] - o.x, e[14] - o.z) < o.half + 1.3; };
const A = new Vector3(), B = new Vector3(), G = new Vector3(), H = new Vector3();
/** What touches a log first: heel, ball of the foot, toes and the middle of the shin, seen from the shin or the boot. The last number is how much further the ankle has to go for it. */
const SPOTS: [boolean, number, number, number, number][] = [[true, 0, -.333, 0, 1], [true, 0, -.41, .02, 1], [true, 0, -.41, .14, 1], [false, 0, -.16, 0, 1.6]];
/** Moves the way out on towards where it should be, never in one go. */
function towards(s: Float32Array, o: number, goal: Vector3, most: number) {
  const x = goal.x - s[o], y = goal.y - s[o + 1], z = goal.z - s[o + 2], l = Math.hypot(x, y, z), k = l > most ? most / l : 1;
  s[o] += x * k; s[o + 1] += y * k; s[o + 2] += z * k; return Math.abs(s[o]) + Math.abs(s[o + 1]) + Math.abs(s[o + 2]) > 1e-4;
}
/** Someone on their feet: the boot in the air is lifted over whatever they walk up to, one that stands is set down beside it. s: how far out of the way each ankle is, eased. vx, vz: where they go, per tick. */
export function stepOver(leg: Leg, logs: Trunks, s: Float32Array, i: number, K: number, ground: number, swings: boolean, vx: number, vz: number, ticks: number, anew: boolean, /** how far he still picks his way: who slides or falls along with the timber does not climb it */ picks = 1) {
  G.set(0, 0, 0);
  for (let n = 0; n < logs.n; n++) {
    const o = logs.list[n]; if (!reach(o, leg.thigh)) continue;
    const h = leg.thigh.elements, hip = (h[12] - o.x) * o.nx + (h[14] - o.z) * o.nz, side = hip < 0 ? -1 : 1, v = -(vx * o.nx + vz * o.nz) * side, on = ground > o.y - o.r * .3, over = on || swings && v > .006 || s[i * 3 + 1] > .03; // a boot that came down on it stands on it
    for (const [boot, x, y, z, far] of SPOTS) {
      B.set(x, y, z).applyMatrix4(boot ? leg.heel : leg.shin).sub(A.set(o.x, o.y, o.z)); if (Math.abs(B.x * o.ax + B.y * o.ay + B.z * o.az) > o.half + .06) continue;
      const R = o.r + (boot ? .05 : .08) * K, u = Math.max(0, side * (B.x * o.nx + B.z * o.nz)), ahead = over && !on ? Math.max(0, u - Math.max(0, v) * 9) : u;
      if (over) { if (ahead < R) G.y = Math.max(G.y, (Math.sqrt(R * R - ahead * ahead) - B.y) * far); }
      else if (Math.abs(B.y) < R) { const out = (Math.sqrt(R * R - B.y * B.y) - side * (B.x * o.nx + B.z * o.nz)) * far; if (out > 0 && out > (G.x * o.nx + G.z * o.nz) * side) { G.x = o.nx * side * out; G.z = o.nz * side * out; } }
    }
  }
  const l = G.length(); if (l > .55 * K) G.multiplyScalar(.55 * K / l); G.multiplyScalar(picks); // no hip goes higher
  if (towards(s, i * 3, G, anew ? 9 : .045 * ticks)) stepTo(leg, A.set(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]), K);
}
const Q = new Quaternion(), T1 = new Matrix4(), T2 = new Matrix4(), OLD = new Matrix4(), KNEE = new Vector3(), FOOT = new Vector3();
/** Out of a log on the side the hip is on, so that both ends of a leg agree about it. */
function away(logs: Trunks, p: Vector3, hip: Matrix4, thick: number, /** how far they are going over any log that is thin enough for it: that one has no side any more */ over = 0) {
  G.set(0, 0, 0);
  for (let n = 0; n < logs.n; n++) {
    const o = logs.list[n]; if (!reach(o, hip)) continue; A.set(o.ax, o.ay, o.az); B.set(p.x - o.x, p.y - o.y, p.z - o.z); const a = B.dot(A), R = o.r + thick; if (Math.abs(a) > o.half) continue;
    B.addScaledVector(A, -a); const in2 = R * R - B.lengthSq(); if (in2 <= 0) continue;
    H.setFromMatrixPosition(hip); H.x -= o.x; H.y -= o.y; H.z -= o.z; const b = H.dot(A); H.addScaledVector(A, -b);
    if (o.r > THICK && Math.abs(b) > o.half) { const end = Math.sign(b) * (o.half + thick) - a; if (end * end > G.lengthSq()) G.copy(A).multiplyScalar(end); continue; } /* past the end of a thick one: out by the end */ H.y = Math.max(0, H.y); if (H.lengthSq() < 1e-6) continue;
    // with the hip right down on it, it is about to roll over them and neither side is the way out. While they are still up in the air over it, the way out is up
    const aside = Math.min(1, Math.max(0, H.length() / R - .4) * 2.5), u = B.dot(H.normalize()), out = (Math.sqrt(u * u + in2) - u) * aside * (o.r > THICK ? 1 : 1 - over); if (out * out > G.lengthSq()) G.copy(H).multiplyScalar(out);
  }
  return G;
}
/** Turns a bone about its upper end so that what was at `from` points to `to`. */
function turn(m: Matrix4, from: Vector3, to: Vector3) { const e = m.elements, x = e[12], y = e[13], z = e[14]; Q.setFromUnitVectors(from.normalize(), to.normalize()); m.premultiply(T1.makeRotationFromQuaternion(Q)).setPosition(x, y, z); }
/** Someone on the ground: knee and ankle are pushed out of the log that went over them. */
export function pushOut(thigh: Matrix4, shin: Matrix4, leg: Leg | undefined, logs: Trunks, s: Float32Array, i: number, K: number, ticks: number, anew: boolean, /** how far the hips have gone over it, 0 to 1: the legs follow them */ over = 0) {
  const most = anew ? 9 : (.1 + .1 * over) * ticks, k = i * 3; KNEE.set(0, -.41, 0).applyMatrix4(thigh); FOOT.set(0, -.36, 0).applyMatrix4(shin); GK.copy(away(logs, KNEE, thigh, .08 * K, over)); GF.copy(away(logs, FOOT, thigh, .09 * K, over));
  if (over) {
    GK.addScaledVector(clear(logs, KNEE, thigh, .08 * K, LIMP), over); GF.addScaledVector(clear(logs, FOOT, thigh, .09 * K, LIMP), over);
    // a shin with an end on either side of the log lies on top of it
    MID.copy(KNEE).add(GK).add(FOOT).add(GF).multiplyScalar(.5); const up = clear(logs, MID, thigh, .08 * K, LIMP).y * over; GK.y += up; GF.y += up;
  }
  const a = towards(s, 6 + k, GK, most), b = towards(s, k, GF, most); if (!a && !b) return;
  OLD.copy(shin); H.setFromMatrixPosition(thigh); const o = 6 + i * 3;
  B.copy(KNEE).sub(H); A.set(KNEE.x + s[o], KNEE.y + s[o + 1], KNEE.z + s[o + 2]).sub(H);
  // a knee that would have to be where the hip is has no way of its own: it goes out on the side of the foot, or the leg would whip round
  const lost = Math.max(0, 1 - A.length() / (.41 * K)); if (lost) { G.set(FOOT.x - H.x, 0, FOOT.z - H.z); if (G.lengthSq() > 1e-6) A.addScaledVector(G.normalize(), .3 * K * lost); }
  turn(thigh, B, A);
  B.copy(FOOT).sub(KNEE); A.set(0, -.41, 0).applyMatrix4(thigh); shin.setPosition(A); H.set(FOOT.x + s[i * 3], FOOT.y + s[i * 3 + 1], FOOT.z + s[i * 3 + 2]).sub(A); turn(shin, B, H);
  if (leg) { T2.copy(shin).multiply(OLD.invert()); leg.heel.premultiply(T2); leg.toe.premultiply(T2); }
}
/** A block of a wall: its middle and half its size, and which way it is turned. */
export type Stone = [x: number, y: number, z: number, w: number, h: number, d: number, yaw: number];
/** Whoever falls down along a wall does not drag his boots through it: the shin turns away from the face his hip is in front of. */
export function offWall(thigh: Matrix4, shin: Matrix4, leg: Leg | undefined, stones: Stone[], K: number) {
  let out = 0; G.set(0, 0, 0); KNEE.setFromMatrixPosition(shin);
  for (const [x, y, z, w, h, d, yaw] of stones) {
    const c = Math.cos(yaw), s = Math.sin(yaw), e = thigh.elements, u = (e[12] - x) * c - (e[14] - z) * s, v = (e[12] - x) * s + (e[14] - z) * c, front = Math.abs(v) - d > Math.abs(u) - w, by = front ? Math.abs(v) - d : Math.abs(u) - w; if (by <= 0 || e[13] - y - h > by) continue; // still up on it
    const side = Math.sign(front ? v : u), nx = side * (front ? s : c), nz = side * (front ? c : -s), face = front ? d : w;
    for (const toe of [0, .16]) {
      FOOT.set(0, -.4, toe).applyMatrix4(shin); const a = (FOOT.x - x) * nx + (FOOT.z - z) * nz, along = (FOOT.x - x) * nz - (FOOT.z - z) * nx; if (Math.abs(FOOT.y - y) > h + .03 || Math.abs(along) > (front ? w : d) + .05) continue;
      const deep = face + .05 * K - a; if (deep > out) { out = deep; G.set(nx, 0, nz); B.copy(FOOT); }
    }
  }
  if (!out) return;
  // as long as it was, and that much less of it towards the wall
  B.sub(KNEE); const l = B.length(), n = B.dot(G); A.copy(B).addScaledVector(G, -n); if (A.lengthSq() < 1e-6) A.set(0, 1, 0); const m = Math.min(l, n + out); A.setLength(Math.sqrt(l * l - m * m)).addScaledVector(G, m); OLD.copy(shin); turn(shin, B, A); if (leg) { T2.copy(shin).multiply(OLD.invert()); leg.heel.premultiply(T2); leg.toe.premultiply(T2); }
}
/** The way up over a log that a body can roll across. Before one thicker than that they go down, and the battle keeps them out of it. */
function clear(logs: Trunks, p: Vector3, near: Matrix4, thick: number, /** how steeply it comes down again behind the log */ fall = 1) {
  G.set(0, 0, 0);
  for (let n = 0; n < logs.n; n++) {
    const o = logs.list[n]; if (o.r > THICK || !reach(o, near)) continue; A.set(o.ax, o.ay, o.az); B.set(p.x - o.x, p.y - o.y, p.z - o.z); const a = B.dot(A), R = o.r + thick, ends = Math.min(1, (o.half + .3 - Math.abs(a)) / .2); if (ends <= 0) continue;
    B.addScaledVector(A, -a); const h = B.x * o.nx + B.z * o.nz, off = Math.abs(h);
    G.y = Math.max(G.y, ((off < R * Math.SQRT1_2 ? Math.sqrt(R * R - h * h) : R * Math.SQRT1_2 - (off - R * Math.SQRT1_2) * fall /* and down again on a slope, not over an edge */) - B.y) * ends);
  }
  return G;
}
/** A leg drops off the back of a log as it rolls away, it does not float down after it. */
const LIMP = 2;
const THICK = .28, GK = new Vector3(), GF = new Vector3(), MID = new Vector3(), HIP = new Vector3(), CHEST = new Vector3();
/** Whoever a log sweeps off their feet goes over it, hips and chest: they are never seen inside it. `root` carries the legs, `trunk` hangs from it by the hips. */
export function rideOver(root: Matrix4, trunk: Matrix4, logs: Trunks, K: number) {
  HIP.setFromMatrixPosition(trunk); CHEST.set(0, .42, 0).applyMatrix4(trunk); H.copy(CHEST).sub(HIP); FOOT.copy(clear(logs, HIP, trunk, .13 * K)); const up = clear(logs, CHEST, trunk, .2 * K); if (FOOT.lengthSq() + up.lengthSq() < 1e-8) return;
  KNEE.copy(CHEST).add(up).sub(HIP).sub(FOOT); turn(trunk, H, KNEE);
  for (const m of [root, trunk]) { m.elements[12] += FOOT.x; m.elements[13] += FOOT.y; m.elements[14] += FOOT.z; }
}
/** Broken bone comes out of a limb at an angle to it: up on the side that can be seen and a little outwards, so that it never points into the ground or on along the limb. */
export function bared(m: Matrix4, s: number, by: number) {
  const e = m.elements; H.set(-e[4], -e[5], -e[6]).normalize(); A.set(s * e[0], s * e[1], s * e[2]).normalize().multiplyScalar(.6); A.y += 1; A.addScaledVector(H, -A.dot(H)).normalize().multiplyScalar(Math.sin(by)).addScaledVector(H, Math.cos(by)); turn(m, H, A); return m;
}
/** Broken bone never sticks into the log that broke it: one that would point at a log close by leans along it and out instead, the less the further off the log is, or it would snap round as that rolls away. */
export function shunned(m: Matrix4, logs: Trunks) {
  for (let n = 0; n < logs.n; n++) {
    const o = logs.list[n], e = m.elements; if (!reach(o, m)) continue; A.set(o.ax, o.ay, o.az); B.set(e[12] - o.x, e[13] - o.y, e[14] - o.z); const a = B.dot(A); B.addScaledVector(A, -a);
    const near = Math.min(1, (o.r + .75 - B.length()) / .5, (o.half + .4 - Math.abs(a)) / .3); if (near <= 0) continue;
    G.set(-e[4], -e[5], -e[6]).normalize(); H.copy(G); const in2 = G.dot(B.normalize()); if (in2 < .35) turn(m, H, G.addScaledVector(B, (.35 - in2) * near));
  }
}
/** What drops onto a log lies on it, not in it: `long` metres each way along its z it is lifted clear. */
export function liftOff(m: Matrix4, logs: Trunks, long: number) {
  let up = 0;
  for (let n = 0; n < logs.n; n++) {
    const o = logs.list[n], R = o.r + .06; if (!reach(o, m)) continue;
    for (let i = -8; i <= 8; i++) {
      B.set(0, 0, i / 8 * long).applyMatrix4(m); B.x -= o.x; B.y -= o.y; B.z -= o.z; if (Math.abs(B.x * o.ax + B.y * o.ay + B.z * o.az) > o.half + .06) continue;
      const u = B.x * o.nx + B.z * o.nz, h = Math.sqrt(Math.max(0, R * R - u * u)); if (h && B.y > -h /* one that hangs or leans over it leaves it where it is */) up = Math.max(up, h - B.y);
    }
  }
  m.elements[13] += up;
}
/** Whoever comes down on top of what he held does not keep it inside him: it slides out from under his chest and head, on the side it ends up on. `by`: how far that has gone, 0 to 1. */
export function slideOff(at: Matrix4, trunk: Matrix4, to: Vector3, K: number, by: number) {
  const R = .24 * K; let far = 0; CHEST.set(0, .4, 0).applyMatrix4(trunk); G.set(to.x - CHEST.x, 0, to.z - CHEST.z).normalize(); HIP.setFromMatrixPosition(trunk); MID.set(0, .75, 0).applyMatrix4(trunk).sub(HIP);
  for (let i = 0; i < 8; i++) {
    A.set(0, 0, -.15 + i * .14).applyMatrix4(at).sub(HIP); A.addScaledVector(MID, -Math.min(1, Math.max(0, A.dot(MID) / MID.lengthSq()))); const in2 = R * R - A.lengthSq(); if (in2 <= 0) continue;
    const u = A.dot(G); far = Math.max(far, Math.sqrt(u * u + in2) - u);
  }
  at.elements[12] += G.x * far * by; at.elements[14] += G.z * far * by;
}
