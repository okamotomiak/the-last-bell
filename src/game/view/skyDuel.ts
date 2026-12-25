// The giant eagle against the wyvern or a harpy, or two eagles against the wyvern (sim/skyDuel.ts), drawn from the clips both were animated in. The battle has their hips and their heading right already: here every joint is turned as the clip has it,
// on the light model's own bones, and on the ground tail and wings are laid along it. Into the fight and out of it the ordinary flight goes over into the clips and back.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { clipAt, CLIPS, PAIR, SKY, type Who } from '../../sim/skyDuel.ts';
import type { Exchange } from '../../sim/tune.ts';
import type { Index } from '../recording.ts';
import type { ClipRig, WyvernRig } from './clipRig.ts';
import type { Noise } from './gait.ts';
import type { MountRig } from './mountRig.ts';
import { drape } from './wings.ts';

const { smoothstep: s, clamp } = MathUtils;
type Pack = { wide: number; row: Float32Array; hips: number };
let packs: Pack[] | undefined, ready: Promise<void> | undefined, pairs: Pack[] | undefined, both: Promise<void> | undefined;
const unpack = ({ SKY: data, ROWS, UNIT }: { SKY: { cols: number[]; still: number[][]; turn: string }[]; ROWS: number; UNIT: number }): Pack[] => data.map(({ cols, still, turn }) => {
  const raw = new Int16Array(Uint8Array.from(atob(turn), c => c.charCodeAt(0)).buffer), wide = cols.at(-1)! + 1, row = new Float32Array(ROWS * wide), hips = cols.find(c => c % 4 === 3 && c < wide - 1)! >> 2; let o = 0;
  for (const [c, v] of still) for (let i = 0; i < ROWS; i++) row[i * wide + c] = v; for (const c of cols) for (let i = 0, v = 0; i < ROWS; i++) row[i * wide + c] = (v += raw[o++]) / UNIT;
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < (wide - 1) / 4; j++) if (j !== hips) { const k = i * wide + j * 4; row[k + 3] = Math.sqrt(Math.max(0, 1 - row[k] ** 2 - row[k + 1] ** 2 - row[k + 2] ** 2)); }
  return { wide, row, hips };
});
/** The eagle, the wyvern and the harpy. Only fetched once there are two to fight. Until it is there they fly about each other as they always did. */
export const loadSky = () => ready ??= import('./sky-data.ts').then(m => { packs = unpack(m); }).catch(e => { ready = undefined; console.warn('No fight in the air', e); });
/** The first eagle, the wyvern and the second eagle. */
export const loadPair = () => both ??= import('./pair-data.ts').then(m => { pairs = unpack(m); }).catch(e => { both = undefined; console.warn('No fight of two eagles', e); });

/** The fight somebody is in at a tick, how much of it shows, and the row of the clips it has come to. */
export function skyAt(idx: Index, slot: number, tick: number, died = Infinity): { row: number; w: number; who: Who; clip: string; /** the row at which it was done for, if it was */ fell?: number } | undefined {
  let part: Exchange | undefined, e: Exchange | undefined; const { duels } = idx;
  for (let i = duels.length - 1; i >= 0 && !e; i--) { const d = duels[i]; if (d.tick > Math.min(tick, died) || d.from !== slot && d.to !== slot) continue; if (d.bear === 'part') { if (died < Infinity) continue; part = d; } else e = d; }
  if (!e || part && tick >= part.tick + SKY.leave || tick > died + 30) return; const end = Math.min(part?.tick ?? Infinity, died);
  if (!(e.beat!.at >= PAIR ? pairs : packs)) return;
  // Whoever is done for goes on in the clip for as long as it still shows.
  return { row: e.beat!.at + (tick - e.tick) * SKY.rate, clip: clipAt(e.beat!.at), fell: tick > died ? e.beat!.at + (died - e.tick) * SKY.rate : undefined, who: e.to === slot ? 1 : e.beat!.pair ?? 0, w: s(tick - e.start!, 0, SKY.enter) * (tick > end ? 1 - s(tick - end, 0, died < Infinity ? 30 : SKY.leave) : 1) };
}
const a = new Quaternion(), b = new Quaternion(), own4 = new Quaternion(), was: Quaternion[] = [], off = new Vector3(), own = new Vector3(), Z = new Vector3(0, 0, 1);
/** From a turn of its own to one of the clips, by the way round that it had when it was done for, though it may roll so far as it falls that the other way is shorter. half: the fourth part of the turn it had in the clips then. */
function tumble(q: Quaternion, to: Quaternion, w: number, half: number) {
  const A = q.w < 0 ? -1 : 1, B = half < 0 ? -1 : 1, angle = Math.acos(clamp(q.dot(to) * A * B, -.985, .9999)), u = Math.sin((1 - w) * angle) * A, v = Math.sin(w * angle) * B; q.set(q.x * u + to.x * v, q.y * u + to.y * v, q.z * u + to.z * v, q.w * u + to.w * v).normalize();
}
/** Turns the joints of a rig that has its ordinary pose into the clip. tall: how high its hips are over where it is drawn. bank: how far it leans into its bend. floor: where the ground is under it. fell: the row at which it was done for. */
export function fights(rig: ClipRig | WyvernRig | MountRig, who: Who, at: number, w: number, tall: number, bank: number, floor: number, fell?: number) {
  const pair = at >= PAIR; if (pair) { at -= PAIR; if (fell !== undefined) fell -= PAIR; } const { wide, row, hips } = pair ? pairs![who] : packs!['type' in rig ? 2 : who], { rest, parents } = rig.skeleton, n = rest.length, x = clamp(at, 0, row.length / wide - 1.001), i = Math.floor(x) * wide, f = x - Math.floor(x);
  for (let j = 0; j < n; j++) (was[j] ??= new Quaternion()).copy(rig.q[j]);
  const spot = off.set(0, tall, 0).lerp(rig.at[hips], 1 - w).clone(), offs: Vector3[] = []; for (let j = 0; j < n; j++) { const p = parents[j]; offs[j] = p < 0 ? new Vector3() : rig.at[j].clone().sub(rig.at[p]).applyQuaternion(a.copy(was[p]).invert()).lerp(own.copy(rest[j]).sub(rest[p]), w); }
  // Joint by joint on its parent, so that no wing goes the long way round between the two.
  for (let k = 0; k < n; k++) {
    a.fromArray(row, i + k * 4).slerp(b.fromArray(row, i + wide + k * 4), f).normalize(); const p = parents[k];
    if (k === hips) { a.premultiply(b.setFromAxisAngle(Z, bank)); rig.q[k].copy(was[k]); if (fell === undefined) rig.q[k].slerp(a, w); else tumble(rig.q[k], a, w, row[Math.floor(fell) * wide + k * 4 + 3]); if (p >= 0) rig.q[p].copy(rig.q[k]); }
    else if (p >= 0) { own4.copy(was[p]).invert().multiply(was[k]); if (fell === undefined) own4.slerp(a, w); else tumble(own4, a, w, a.w); rig.q[k].copy(rig.q[p]).multiply(own4); }
  }
  const up = parents[hips]; if (up >= 0) rig.at[up].copy(spot).sub(offs[hips].applyQuaternion(rig.q[up]));
  for (let k = 0; k < n; k++) { const p = parents[k]; if (k === hips) rig.at[k].copy(spot); else if (p >= 0) rig.at[k].copy(offs[k]).applyQuaternion(rig.q[p]).add(rig.at[p]); }
  if ('gape' in rig) rig.gape += (clamp((row[i + wide - 1] + (row[i + 2 * wide - 1] - row[i + wide - 1]) * f) / .6, 0, 1) - rig.gape) * w;
  if (floor > -8 && 'flesh' in rig) drape(rig.at, rig.q, parents, rig.flesh, floor);
}
/** By clip: seconds into it and what is heard of whom. */
const HEARD: Record<string, [at: number, who: Who, what: Noise['what'], loud: number][]> = {
  Air_RoarAndScream: [[.7, 1, 'cry', 1.2], [1.3, 0, 'cry', 1.1]], Air_TalonStrike: [[.75, 0, 'cry', .9]], Air_WyvernLunge: [[.95, 1, 'jaws', 1], [.5, 1, 'cry', .7]], Air_DiveStrike: [[1.9, 0, 'cry', 1.1]], Air_ToChase: [[1.2, 1, 'cry', .8]], Chase_SnapAndRoll: [[.95, 1, 'jaws', 1]], Chase_TailSnap: [[.8, 1, 'jaws', 1], [.95, 0, 'cry', .8]],
  Clinch_ClimbAndDuck: [[.8, 1, 'jaws', .8], [1.7, 1, 'jaws', .8]], Clinch_BiteAndShake: [[.8, 1, 'jaws', 1], [1.05, 0, 'cry', 1]], Clinch_BeakStrikes: [[1.15, 1, 'cry', .8]], Clinch_Crash: [[.4, 0, 'cry', .8]], Ground_WyvernBite: [[.9, 1, 'jaws', 1]], Ground_LeapStrike: [[.6, 0, 'cry', .9], [1.5, 1, 'cry', .7]], Ground_OverTheEdge: [[1.2, 1, 'cry', .8]], Finish_EagleFalls: [[.8, 1, 'jaws', 1], [1, 0, 'cry', 1.1]],
  Duo_Circle: [[1.7, 1, 'jaws', .9], [2.4, 2, 'cry', .9], [3.4, 1, 'jaws', .9]], Duo_FeintAndStrike: [[.5, 1, 'cry', .7], [.95, 1, 'jaws', 1], [1.2, 2, 'cry', 1]], Duo_OneTwo: [[.75, 0, 'cry', .9], [1.5, 2, 'cry', 1], [2, 1, 'cry', 1]], Duo_TailSwat: [[.6, 1, 'cry', 1], [1.05, 2, 'cry', 1.1]], Duo_DecoyAndDive: [[.8, 2, 'cry', .9], [1.35, 1, 'jaws', 1], [2, 0, 'cry', 1.1]],
  Duo_ToChase: [[1.2, 1, 'cry', .8]], Duo_TailGrab: [[.95, 1, 'jaws', 1], [1.6, 1, 'cry', 1.1], [3.35, 1, 'jaws', 1]], Duo_BreakTheChase: [[.8, 1, 'jaws', 1], [1.1, 2, 'cry', 1], [1.55, 1, 'cry', .9]], Duo_Rescue: [[.8, 1, 'jaws', 1], [1.05, 0, 'cry', 1], [1.4, 2, 'cry', 1], [2.2, 1, 'cry', .9]], Duo_TearTogether: [[.5, 1, 'cry', 1]],
  Duo_ShakeAndTwist: [[1.6, 1, 'jaws', 1], [2.3, 1, 'cry', .8]], Duo_ThrownOff: [[.4, 1, 'cry', 1.2], [.7, 2, 'cry', .9]], Duo_CrashAndGuard: [[.4, 0, 'cry', .8], [6.5, 2, 'cry', 1.2]], Duo_Shield: [[1, 1, 'jaws', 1], [1.1, 2, 'cry', 1], [1.6, 1, 'cry', .8]], Duo_FinishTogether: [[1.2, 0, 'cry', 1], [1.5, 2, 'cry', 1.1], [2, 1, 'cry', 1]], Duo_WyvernBeatsBoth: [[.8, 1, 'jaws', 1], [1, 0, 'cry', 1.1], [1.5, 2, 'cry', 1]],
};
/** What is heard of one of them between two ticks. */
export function cries(idx: Index, slot: number, type: string, from: number, tick: number, at: Vector3, out: Noise[]) {
  if (tick <= from || tick - from > 12) return; const b = skyAt(idx, slot, tick); if (!b || b.w < .5) return; const { row } = b, start = row - (tick - from) * SKY.rate, zero = CLIPS[b.clip][0], me = b.who;
  for (const [sec, who, what, speed] of HEARD[b.clip] ?? []) if (who === me && zero + sec * 15 > start && zero + sec * 15 <= row) out.push({ what, type, speed, x: at.x, y: at.y + 1, z: at.z });
}
