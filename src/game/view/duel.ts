// Two bears against each other (sim/bearDuel.ts), drawn from the long fight both animated files share. Every beat of theirs is a stretch of it, laid on the yard where the cue says, so paws, teeth
// and backs stay together as they were made. From one beat to the next both go on moving in the old one while they slide into the new one, and a paw that has to come down elsewhere is lifted there.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { DUEL, placeOf } from '../../sim/bearDuel.ts';
import { CUTS, LYING } from '../../sim/bear-beats.ts';
import type { Exchange } from '../../sim/tune.ts';
import type { Index } from '../recording.ts';
import type { BeastRig } from './beastRig.ts';

const { smoothstep: s, clamp } = MathUtils, WIDE = 76;
/** Where the loins are, how hips, chest, neck and head are turned, the jaw, the four paws with heel and toes, the ways of elbows and knees, how the paws are turned, and the shoulder blades. All of it in the yard, not from the bear. */
export type Shape = Float64Array;
export interface Bout { shape: Shape; /** how much of it shows */ w: number; /** its belly is up */ under: boolean; /** the row of the long fight */ row: number }
let rows: Float32Array[] | undefined, ready: Promise<void> | undefined;
/** The long fight is only fetched once there are two bears to fight it. Until it is there they stand and swipe like any bear. */
export const loadFight = () => ready ??= import('./fight-data.ts').then(({ FIGHT, ROWS, SCALE }) => {
  const raw = new Int16Array(Uint8Array.from(atob(FIGHT), c => c.charCodeAt(0)).buffer); let o = 0;
  rows = [0, 1].map(() => { const out = new Float32Array(ROWS * WIDE); for (let c = 0; c < WIDE; c++) for (let i = 0, v = 0; i < ROWS; i++) out[i * WIDE + c] = (v += raw[o++]) / SCALE[c]; return out; });
}).catch(e => { ready = undefined; console.warn('No bear fight', e); });

const q = new Quaternion(), turn = new Quaternion(), up = new Vector3(0, 1, 0), v = new Vector3(), row = new Float64Array(WIDE);
/** Turns everything in a shape that has a heading, from one ground to another. */
function face(out: Shape, yaw: number) {
  turn.setFromAxisAngle(up, yaw); for (let k = 0; k < 4; k++) { q.fromArray(out, 3 + k * 4).premultiply(turn).toArray(out, 3 + k * 4); q.fromArray(out, 52 + k * 4).premultiply(turn).toArray(out, 52 + k * 4); v.fromArray(out, 40 + k * 3).applyQuaternion(turn).toArray(out, 40 + k * 3); }
  for (const o of [68, 72]) q.fromArray(out, o).premultiply(turn).toArray(out, o);
}
/** One of the two at a row of the long fight, with this rig's own bones, on that ground. */
function shape(rig: BeastRig, second: boolean, at: number, place: { x: number; z: number; yaw: number }, out: Shape) {
  const R = rows![second ? 1 : 0], x = clamp(at, 0, R.length / WIDE - 1.001), i = Math.floor(x), f = x - i, yaw = place.yaw + (second ? -1 : 1) * Math.PI / 2, sin = Math.sin(yaw), cos = Math.cos(yaw);
  for (let c = 0; c < WIDE; c++) row[c] = R[i * WIDE + c] + (R[(i + 1) * WIDE + c] - R[i * WIDE + c]) * f; out.set(row);
  const put = (o: number, rest: Vector3) => { const a = row[o] + rest.x, b = row[o + 2] + rest.z; out[o] = place.x + a * cos + b * sin; out[o + 2] = place.z - a * sin + b * cos; };
  put(0, rig.rest[rig.id.spine2]); rig.limbs.forEach((l, k) => { put(20 + k * 5, rig.rest[l.ids[l.front ? 4 : 3]]); out[21 + k * 5] = Math.max(0, row[21 + k * 5]); }); face(out, yaw);
  // The two backs are not alike: the brown bear's is flatter, so in the other's part it lies lower.
  if (second === (rig.kind === 'bear')) out[1] += (second ? -.055 : .055) * s(-belly(out), .5, .95); return out;
}
const belly = (a: Shape) => 1 - 2 * (a[3] * a[3] + a[5] * a[5]);
/** Goes from one shape to another. A paw that stands and has to come down elsewhere steps there, one of each pair after the other; one in the air goes along with the body. */
export function blend(a: Shape, b: Shape, u: number) {
  const w = s(u, 0, 1), mix = (o: number, n: number, w: number) => { let d = 1; if (n === 4) { d = 0; for (let c = 0; c < 4; c++) d += a[o + c] * b[o + c]; } for (let c = 0; c < n; c++) a[o + c] += (b[o + c] * (d < 0 ? -1 : 1) - a[o + c]) * w; };
  for (let k = 0; k < 4; k++) { const o = 20 + k * 5, far = Math.hypot(b[o] - a[o], b[o + 2] - a[o + 2]), stands = 1 - s(Math.max(a[o + 1], b[o + 1]), .05, .3), t = u + (clamp((u - (k % 3 ? .3 : 0)) / .7, 0, 1) - u) * stands; mix(o, 5, s(t, 0, 1)); a[o + 1] += Math.min(.24, far * .55) * Math.sin(Math.PI * t) * stands; mix(52 + k * 4, 4, s(t, 0, 1)); mix(3 + k * 4, 4, w); mix(40 + k * 3, 3, w); }
  mix(0, 3, w); mix(19, 1, w); mix(68, 4, w); mix(72, 4, w); return a;
}
const old = new Float64Array(WIDE);
/** What the fight has a bear do at a tick, or nothing. freeze: the last row it still acts in, for one that somebody else killed. */
export function boutAt(idx: Index, rig: BeastRig, slot: number, tick: number, out: Shape, freeze = Infinity): Bout | undefined {
  const { duels } = idx; let part: Exchange | undefined, e: Exchange | undefined, was: Exchange | undefined;
  for (let i = duels.length - 1; i >= 0; i--) {
    const d = duels[i]; if (d.tick > tick || d.from !== slot && d.to !== slot) continue;
    if (d.bear === 'part') { if (e) break; part = d; continue; }
    if (!e) { e = d; if (tick - d.tick >= DUEL.join) break; } else { if (d.start === e.start) was = d; break; }
  }
  if (!e || part && tick >= part.tick + DUEL.leave && freeze === Infinity) return; if (!rows) { void loadFight(); return; }
  const at = (d: Exchange) => Math.min(d.beat!.at + (tick - d.tick) * DUEL.rate, freeze), now = at(e); shape(rig, e.to === slot, now, placeOf(e), out);
  if (was) { shape(rig, was.to === slot, at(was), placeOf(was), old); blend(old, out, (tick - e.tick) / DUEL.join); out.set(old); }
  return { shape: out, w: clamp((tick - e.start!) / DUEL.enter, 0, 1) * (part && freeze === Infinity ? 1 - (tick - part.tick) / DUEL.leave : 1), under: belly(out) < -.3 && LYING[e.to === slot ? 1 : 0].some(([a, b]) => now > a && now < b), row: now };
}
/** The turns of a shape as a bear that looks this way has them, for BeastRig.bends. */
export function bendsOf(from: Shape, heading: number, out: Float64Array) { old.set(from); face(old, -heading); out.set(old.subarray(40, 68)); out.set(old.subarray(3, 19), 28); out.set(old.subarray(68), 44); return out; }
/** The last hold and what follows it: from there on the one below is meant to die, and does as the clip has it. */
export const dies = (row: number) => row >= CUTS[31];
