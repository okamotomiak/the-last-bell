// Where a dwarf on foot strikes somebody who is not built like a man: a knee or the belly of a troll or a giant, the head, the neck or the shoulder of a warg or a dog. And how he looks at them.
// Which part it is is settled by the moment the blow began, so it stays the same through the whole of it. Where that part is comes from the foe as drawn in this picture, or, if he has not been drawn, from where the recording has him.
import * as T from 'three';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';

/** Joints of whoever is big or low, as drawn in this picture. A giant: hip, knee and ankle of the right leg, then of the left. A beast: head, neck, shoulders and haunches. */
export type Drawn = Map<string, T.Vector3[]>;
export const HULKS = new Set(['troll', 'siegeGiant', 'golem']), BEASTS = new Set(['warg', 'dog']);
/** How high the eyes are, and how far ahead of the middle of the body. */
const EYES: Record<string, [number, number]> = { dog: [.58, .42], warg: [.8, .6], zombear: [1.7, .5], troll: [2.5, .2], siegeGiant: [3.2, .2], golem: [3, .5] };
/** Hips and knees over the ground, how far apart they are, and how thick a leg and the belly are, from the middle to the skin. */
const LEGS: Record<string, [number, number, number, number, number]> = { troll: [1.38, .65, .28, .15, .34], siegeGiant: [1.9, 1.02, .3, .15, .34], golem: [1.6, .8, .5, .3, .5] };
/** Head, neck, shoulders and haunches: how high, how far ahead, and from the middle to the skin. */
const HIDE: Record<string, [number, number, number][]> = { warg: [[.76, .62, .11], [.8, .42, .16], [.8, .2, .22], [.8, -.38, .2]], dog: [[.58, .42, .07], [.56, .3, .08], [.52, .18, .12], [.52, -.3, .11]] };
const { abs, cos, sin, atan2, max, min, hypot } = Math, a = new Float32Array(POSE), b = new Float32Array(POSE), P = new T.Vector3(), Q = new T.Vector3(), H = new T.Vector3();
/** Whoever is not here is somebody he fights as he fights a man. */
export const strange = (type: string) => type in EYES;
/** How far up he has to look to see the eyes of one of them whose middle is `gap` metres off, in radians. */
export function gaze(type: string, gap: number) { const [high, ahead] = EYES[type]; return min(.72, max(-.8, atan2(high - 1.22, max(.35, gap - ahead)))); }
const headed = (q: Float32Array) => atan2(2 * (q[3] * q[5] + q[4] * q[6]), 1 - 2 * (q[3] ** 2 + q[4] ** 2));

/** The skin that a blow goes for, in the world. from: 1 for the axe in his right hand, -1 for the one in his left. both: both axes at once. Undefined for a foe of ordinary build. */
export function skin(out: T.Vector3, r: Recording, me: number, foe: number, drawn: Drawn, began: number, tick: number, which: number, from: number, both: boolean, at: T.Vector3): T.Vector3 | undefined {
  const f = r.bodies[foe], type = f?.animal ?? f?.type ?? ''; if (!f || !HULKS.has(type) && !BEASTS.has(type)) return;
  if (!pose(r, me, began, frameAt(r, began), a) || !pose(r, foe, began, frameAt(r, began), b)) return; const to = atan2(b[0] - a[0], b[2] - a[2]), meets = -cos(headed(b) - to);
  if (!pose(r, foe, tick, frameAt(r, tick), b)) return; const yaw = headed(b), foot = b[1] - f.dims[0] - f.dims[1], known = drawn.get(f.id), put = (v: T.Vector3, side: number, high: number, ahead: number) => v.set(b[0] + cos(yaw) * side + sin(yaw) * ahead, foot + high, b[2] - sin(yaw) * side + cos(yaw) * ahead); let thick: number;
  if (HULKS.has(type)) {
    const [hip, knee, wide, leg, belly] = LEGS[type], joint = (v: T.Vector3, left: boolean, k: number) => known ? v.copy(known[k + (left ? 3 : 0)]) : put(v, left ? wide / 2 * (1 + k) : -wide / 2 * (1 + k), [hip, knee, .1][k], 0);
    if (both && type === 'troll') { joint(out, true, 0).add(joint(P, false, 0)).multiplyScalar(.5); out.y -= .14; thick = belly; }
    // The leg on the side of the hand that has the axe, just above the knee.
    else { const left = from * meets > 0; joint(out, left, 0).lerp(joint(P, left, 1), [.86, 1, .72][which % 3]); thick = leg; }
    // One of them may stand higher than the other, on a deck or a slope. Then it is whatever is level with his axe: further down the leg, or up the thigh and into the belly.
    const level = min(at.y + 1.3, max(at.y + .5, out.y)); if (abs(level - out.y) > 1e-4) {
      const left = from * meets > 0; joint(H, left, 0); joint(P, left, 1); if (level < P.y) { joint(Q, left, 2); out.lerpVectors(Q, P, min(1, max(0, (level - Q.y) / max(.05, P.y - Q.y)))); }
      else if (level < H.y) out.lerpVectors(P, H, (level - P.y) / max(.05, H.y - P.y)); else { joint(Q, !left, 0).add(H).multiplyScalar(.5); const up = min(1, (level - H.y) / .3); out.copy(H).lerp(Q, up); thick += (belly - thick) * up; } out.y = level;
    }
  } else {
    const rows = HIDE[type], part = (v: T.Vector3, k: number) => known ? v.copy(known[k]) : put(v, 0, rows[k][0], rows[k][1]);
    if (meets > .25) { const k = which % 3; part(out, k); thick = rows[k][2]; out.y += thick * .55; }
    else { // it does not face him: the flank, wherever that is nearest
      part(out, 2); part(P, 3).sub(out); const u = ((at.x - out.x) * P.x + (at.z - out.z) * P.z) / max(.01, P.x * P.x + P.z * P.z); out.addScaledVector(P, min(1, max(0, u))); thick = rows[2][2]; out.y += thick * .55;
    }
  }
  Q.set(at.x - out.x, 0, at.z - out.z); const far = hypot(Q.x, Q.z) || 1; return out.addScaledVector(Q, min(thick, far * .5) / far);
}
