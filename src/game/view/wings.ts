// What the flyers share when they meet the ground: how thick each part of them is, and laying whatever would be under the ground along it.
import * as T from 'three';
import { ANIM } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, since, alive, type Recording } from '../recording.ts';
import type { WyvernRig } from './clipRig.ts';
import type { State } from './mountRig.ts';

/** For each joint how far its middle stays off the ground, 0 for the trunk, and for the last of each limb where its end is, from the joint in the bind pose. */
export type Flesh = { thick: number[]; tips: (T.Vector3 | undefined)[] };
const TRUNK = /^(hips|spine|chest|body|rump|root|tail1$|thigh|arm|neck1$|neck$)/, SKIN = /^(f\d|thumb|prim|sec|hand|wing[BC])/, v = new T.Vector3(), w = new T.Vector3(), turn = new T.Quaternion(), back = new T.Quaternion();
/** Good enough for a skeleton without its model. */
export const slim = (joints: string[]): Flesh => ({ thick: joints.map(j => TRUNK.test(j) ? 0 : .07), tips: [] });
/** Reads it off the model once. */
export function flesh(g: T.BufferGeometry, joints: string[], parents: number[], rest: T.Vector3[]): Flesh {
  const P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), n = joints.length, far = Array<number>(n).fill(0), wide = joints.map((): number[] => []), tips: Flesh['tips'] = Array(n).fill(undefined);
  for (let i = 0; i < P.count; i++) {
    let k = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, k)) k = c; const j = J.getComponent(i, k); v.fromBufferAttribute(P, i).sub(rest[j]); const l = v.length(); if (l > far[j]) { far[j] = l; (tips[j] ??= new T.Vector3()).copy(v); }
    const next = parents.lastIndexOf(j); if (next >= 0) { w.copy(rest[next]).sub(rest[j]); const u = Math.min(1, Math.max(0, v.dot(w) / Math.max(1e-6, w.lengthSq()))); v.addScaledVector(w, -u); } wide[j].push(v.length());
  }
  return { tips: tips.map((t, i) => parents.includes(i) ? undefined : t), thick: joints.map((j, i) => TRUNK.test(j) ? 0 : SKIN.test(j) ? .07 : parents.includes(i) ? wide[i].sort((a, b) => a - b)[Math.floor(wide[i].length * .7)] ?? .03 : .04) };
}
const off: T.Vector3[] = [];
/** Lays every limb that would go through the ground along it, from its root to its end. Joints come after the ones they hang on. */
export function drape(at: T.Vector3[], q: T.Quaternion[], parents: number[], { thick, tips }: Flesh, floor: number) {
  let low = false; for (let i = 0; i < at.length && !low; i++) { low = at[i].y < floor + thick[i]; if (!low && tips[i]) low = at[i].y + v.copy(tips[i]!).applyQuaternion(q[i]).y < floor; } if (!low) return;
  for (let i = 0; i < at.length; i++) if (parents[i] >= 0) (off[i] ??= new T.Vector3()).copy(at[i]).sub(at[parents[i]]).applyQuaternion(back.copy(q[parents[i]]).invert());
  const lay = (from: T.Vector3, d: T.Vector3, bone: T.Quaternion, need: number) => {
    const l = d.length(); if (l < .02 || from.y + d.y >= need) return; const y = Math.min(l * .98, Math.max(-l, need - from.y)), flat = Math.hypot(d.x, d.z), s = Math.sqrt(l * l - y * y) / (flat || 1);
    w.set(flat > 1e-4 ? d.x * s : l, y, flat > 1e-4 ? d.z * s : 0).normalize(); bone.premultiply(turn.setFromUnitVectors(d.normalize(), w));
  };
  for (let i = 0; i < at.length; i++) {
    const p = parents[i], u = p < 0 ? p : parents[p]; if (p < 0) continue; if (u >= 0) at[p].copy(off[p]).applyQuaternion(q[u]).add(at[u]); if (thick[i]) lay(at[p], v.copy(off[i]).applyQuaternion(q[p]), q[p], floor + thick[i]);
  }
  for (let i = 0; i < at.length; i++) { const p = parents[i]; if (p >= 0) at[i].copy(off[i]).applyQuaternion(q[p]).add(at[p]); if (tips[i]) lay(at[i], v.copy(tips[i]!).applyQuaternion(q[i]), q[i], floor + .04); }
}

const it = new Float32Array(POSE), seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** A wyvern lands close by the engines, closer than there is room for: it is drawn beside what stands in front of it, up to half a metre from where the battle has it, and turned to whoever it faces from there.
 *  Tells it whom it strikes at, too. Moves `at` and gives the turn. */
export function stance(rig: WyvernRig, r: Recording, slot: number, tick: number, code: number, p: number, yaw: number, down: number, at: T.Vector3) {
  const fi = frameAt(r, tick), sin = Math.sin(yaw), cos = Math.cos(yaw), x = at.x, z = at.z; let aside = 0;
  for (const b of r.bodies) { if (b?.kind !== 'engine' || !alive(b, tick) || !pose(r, b.slot, tick, fi, it)) continue; const dx = it[0] - x, dz = it[2] - z, side = dx * cos - dz * sin, ahead = dx * sin + dz * cos, need = Math.min(.55, b.dims[0] / 2 + .5 - Math.abs(side)); if (need > 0) aside -= Math.min(1, Math.max(-1, side / .35)) * need * seg(ahead, -1.4, -.6) * (1 - seg(ahead, 1.7, 2.9)) * down; }
  aside = Math.min(.55, Math.max(-.55, aside)); const by = -Math.atan2(aside, 2.2); at.x += cos * aside; at.z -= sin * aside; rig.prey = undefined;
  if (code === ANIM.strike || code === ANIM.sweep) {
    const long = (code === ANIM.strike ? 80 : 96), blows = indexOf(r).exchanges, from = tick - p * long; let to = -1; for (let i = since(blows, from - 4); i < blows.length && blows[i].tick <= tick; i++) if (blows[i].from === slot && blows[i].result === 'windup') to = blows[i].to;
    const when = Math.min(tick, from + long * .55); if (to >= 0 && pose(r, to, when, frameAt(r, when), it)) { const s = Math.sin(yaw + by), c = Math.cos(yaw + by), dx = it[0] - at.x, dz = it[2] - at.z; rig.prey = aim.set(dx * c - dz * s, it[1] + .45 - at.y, dx * s + dz * c); }
  }
  return by;
}
const aim = new T.Vector3();

/** The claws of a flyer that has somebody: the middle between its feet, and how far back they swing. */
export type Claws = { at: T.Vector3; yaw: number; swing: number; x: number; z: number };
const turned = new T.Quaternion(), swung = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1), low = new T.Matrix4(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);
/** Hangs whoever is at `a` by the shoulders from the claws nearest to them. */
export function hangs(all: Claws[], a: Float32Array, tall: number, out: T.Matrix4): T.Matrix4 | undefined {
  let c: Claws | undefined, near = .9; for (const k of all) { const d = Math.hypot(k.x - a[0], k.z - a[2]); if (d < near) { near = d; c = k; } } if (!c) return;
  return out.compose(c.at, turned.setFromAxisAngle(Y, c.yaw).multiply(swung.setFromAxisAngle(X, c.swing)), ONE).multiply(low.makeTranslation(0, -.83 * tall, 0));
}

/** The eagle takes a captive back in the same place where the harpy has them. It is drawn coming down on her from above, and she is knocked aside and down once she has let go.
 *  Moves `at`, tips the harpy over, and says how far the eagle is above where the battle has it. */
export function apart(r: Recording, slot: number, type: string, tick: number, s: State, at: T.Vector3): number {
  const other = type === 'giantEagle' ? 'harpy' : type === 'harpy' ? 'giantEagle' : ''; if (!other) return 0; const fi = frameAt(r, tick), x = at.x, z = at.z; let rise = 0;
  for (const b of r.bodies) {
    if (b?.type !== other || !alive(b, tick) || !pose(r, b.slot, tick, fi, it) || it[8] >= ANIM.down && it[8] < ANIM.down + 1) continue; const near = 1 - seg(Math.hypot(it[0] - x, it[2] - z, (it[1] - at.y) * .5), .7, 2.1); if (near <= 0) continue;
    if (type === 'giantEagle') { rise = Math.max(rise, .95 * near); continue; }
    const yaw = 2 * Math.atan2(it[4], it[6]), by = near * (1 - s.grab); at.x += Math.cos(yaw) * by * 1.15; at.z -= Math.sin(yaw) * by * 1.15; at.y -= .45 * by; s.bank -= 1.1 * by; s.flare = Math.max(s.flare, by); s.flap = Math.max(s.flap, by);
  }
  at.y += rise; return rise;
}
