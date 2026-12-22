// What a join leaves behind when it gives way. Worked out from the time since the break, so a pause,
// a single step and a rewind all show the same thing.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { hash } from '../../sim/math.ts';
import { recoil } from './ropeBreak.ts';
import type { Stroke } from './cableArt.ts';

/** Where a wrap sits: round a log along y, or round a board along x. pose is the timber's own, without scale. */
export interface Seat { pose: Matrix4; board: boolean; at: number; /** half the thickness and half the width */ h: number; w: number }
const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);
const p = new Vector3(), last = new Vector3(), out = new Vector3(), along = new Vector3(), dir = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), s = new Vector3();
const q = new Quaternion(), flat = new Quaternion(), turn = new Quaternion(), m = new Matrix4(), from = new Matrix4();

function round(a: Seat, angle: number, lift: number, slide: number, to: Vector3) {
  const c = Math.cos(angle), n = Math.sin(angle), k = a.board ? 1 / Math.max(Math.abs(c), Math.abs(n)) : 1;
  return a.board ? to.set(a.at + slide, n * k * (a.h + lift), c * k * (a.w + lift)) : to.set(c * (a.h + lift), a.at + slide, n * (a.w + lift));
}
/** The angle round the timber that faces a point in the yard. */
export function facing(a: Seat, point: Vector3) {
  p.copy(point).applyMatrix4(m.copy(a.pose).invert());
  return a.board ? Math.atan2(p.y / a.h, p.z / a.w) : Math.atan2(p.z, p.x);
}
const ease = (age: number, over: number) => 1 - (1 - Math.min(1, Math.max(0, age) / over)) ** 3;

/** Thrown clear, one bounce, then flat on the floor. Turns whole circles, so it always lands lying down.
 * ponytail: it only knows one floor height, so debris falls through a deck below. Trace the pieces if that ever shows. */
export function thrown(to: Matrix4, start: Matrix4, v: Vector3, age: number, floor: number, key: number, lying?: Quaternion) {
  start.decompose(p, q, s);
  const y = Math.min(floor, p.y), land = (v.y + Math.sqrt(v.y * v.y + 19.6 * (p.y - y))) / 9.8, t = Math.min(age, land), hop = 0.28 * (9.8 * land - v.y), up = hop / 4.9, b = Math.min(Math.max(0, age - land), up);
  p.set(p.x + v.x * (t + b * 0.4), age < land ? p.y + v.y * t - 4.9 * t * t : y + hop * b - 4.9 * b * b, p.z + v.z * (t + b * 0.4));
  const u = Math.min(1, age / (land + up || 1));
  flat.setFromAxisAngle(UP, hash(key, 1) * 6.283); if (lying) flat.multiply(lying);
  turn.setFromAxisAngle(dir.set(hash(key, 2) - 0.5, hash(key, 3) - 0.5, hash(key, 4) - 0.5).normalize(), 6.2832 * (1 + Math.floor(hash(key, 5) * 3)) * u);
  return to.compose(p, q.slerp(flat, u).multiply(turn), ONE);
}

/** The wrap parts where it was tightest, spins open, and is left hanging in frayed tails. */
export function burstRope(a: Seat, tight: number, age: number, key: number, energy: number, draw: Stroke, tint: string, tails = true) {
  const step = Math.PI / (a.board ? 4 : 6), mid = (a.board ? Math.round(tight / step) * step : tight) + Math.PI, e = ease(age, 0.24), half = Math.PI * (3 - (1.55 + 0.35 * hash(key, 0)) * e);
  const place = (f: number, to: Vector3) => round(a, mid + f, 0.022 + 0.04 * e * (Math.abs(f) / half) ** 2, (f / 6.2832) * (0.042 + 0.03 * e), to).applyMatrix4(a.pose);
  const n = Math.floor(half / step);
  place(-half, last);
  for (let i = -n; i <= n + 1; i++) { place(i > n ? half : i * step, p); if (last.distanceToSquared(p) > 1e-6) draw(last, p, 0.054, tint); last.copy(p); }
  if (tails && e > 0.02) for (const side of [-1, 1]) {
    place(side * half, along); place(side * (half - 0.2), dir); dir.sub(along).negate();
    round(a, mid + side * half, 1, 0, out).sub(round(a, mid + side * half, 0, 0, p)).transformDirection(a.pose);
    recoil(draw, along.clone(), dir.clone(), (0.3 + 0.42 * hash(key, side + 3)) * e, age, energy, hash(key, side + 5), tint, false, out.clone());
  }
}

/** One half of the band is thrown off, the other springs open and stays on the timber. Plates are drawn as boxes. */
export function burstBand(a: Seat, tight: number, age: number, key: number, floor: number, tall: number, was: Seat | null, box: (at: Matrix4) => void) {
  const plate = (b: Seat, angle: number, lift: number, to: Matrix4) => {
    const d = 0.3; round(b, angle - d, lift, 0, X); round(b, angle + d, lift, 0, Y); round(b, angle, lift, 0, p); const len = X.distanceTo(Y); X.subVectors(Y, X).normalize(); Y.set(b.board ? 1 : 0, b.board ? 0 : 1, 0); Z.crossVectors(X, Y).normalize();
    return to.makeBasis(X, Y, Z).setPosition(p).scale(s.set(len, tall, 0.026));
  };
  const e = ease(age, 0.12), ring = Math.sin(age * 75) * Math.exp(-6 * age);
  for (let i = -2; i <= 2; i++) box(plate(a, tight + Math.PI + i * 0.6, 0.014 + (0.13 * e + 0.03 * ring) * (i / 2) ** 2, m).premultiply(a.pose));
  if (!was) return;
  // About the middle of the half that goes, so it tumbles round itself.
  round(was, tight, 0, 0, out); const about = new Matrix4().setPosition(out), back = about.clone().invert();
  from.multiplyMatrices(was.pose, about); const fly = thrown(new Matrix4(), from, kick(was, tight, key, 2.4, new Vector3()), age, floor + 0.03, key).multiply(back);
  for (let i = -2; i <= 2; i++) box(plate(was, tight + i * 0.6, 0.014, m).premultiply(fly));
  for (let i = 0; i < 5; i++) {
    round(was, tight + (i - 2) * 0.5, 0.03, (hash(key, i) - 0.5) * tall, p); from.copy(was.pose).multiply(about.makeTranslation(p));
    box(thrown(m, from, kick(was, tight + (i - 2) * 0.5, key + i * 7, 3.4, along), age, floor + 0.012, key + i).scale(s.set(0.11, 0.022, 0.022)));
  }
}
/** Out from the break, and up. */
export function kick(a: Seat, angle: number, key: number, speed: number, to: Vector3) {
  round(a, angle, 1, 0, to).sub(round(a, angle, 0, 0, Z)).transformDirection(a.pose).multiplyScalar(speed * (0.6 + 0.6 * hash(key, 8)));
  to.x += hash(key, 9) - 0.5; to.y += speed * (0.35 + 0.4 * hash(key, 10)); to.z += hash(key, 11) - 0.5; return to;
}
/** The bed cracks into four patches that stay on their stone, and crumbs drop from its edge. bed is a unit box, stretched. */
export function crumble(bed: Matrix4, was: Matrix4 | null, age: number, key: number, floor: number, box: (at: Matrix4) => void) {
  const e = ease(age, 0.18), sx = X.setFromMatrixColumn(bed, 0).length(), sy = X.setFromMatrixColumn(bed, 1).length(), sz = X.setFromMatrixColumn(bed, 2).length(), size = [sx, sy, sz], thin = size.indexOf(Math.min(...size)), a = (thin + 1) % 3, b = (thin + 2) % 3;
  for (let i = 0; i < 4; i++) {
    const at = [0, 0, 0], k = [1, 1, 1], u = i & 1 ? 1 : -1, w = i & 2 ? 1 : -1; at[a] = u * (0.25 + 0.01 * e); at[b] = w * (0.25 + 0.01 * e); k[a] = 0.5 - e * (0.05 + 0.2 * hash(key, i)); k[b] = 0.5 - e * (0.05 + 0.2 * hash(key, i + 4)); k[thin] = 1 - 0.25 * e;
    box(m.copy(bed).multiply(from.makeScale(k[0], k[1], k[2]).setPosition(at[0], at[1], at[2])));
  }
  if (!was) return;
  out.setFromMatrixPosition(was);
  for (let i = 0; i < 9; i++) {
    const at = [0, 0, 0], edge = i % 4; at[edge < 2 ? a : b] = edge & 1 ? 0.52 : -0.52; at[edge < 2 ? b : a] = hash(key, i + 20) - 0.5; along.set(at[0], at[1], at[2]).applyMatrix4(was);
    dir.subVectors(along, out).normalize().multiplyScalar(0.7 + 1.1 * hash(key, i + 30)); dir.y += 0.9 * hash(key, i + 40); const v = dir.clone(), k = 0.05 + 0.08 * hash(key, i + 50);
    box(thrown(m, from.makeTranslation(along), v, age, floor + k * 0.3, key + i).scale(s.set(k * 1.4, k * 0.7, k)));
  }
}
