// What a troll, a siege giant and a golem do when they send a demolitionist's barrel back, see sim/fuse.ts: a kick, a throw from over the head, and a sweep of the fist. All of it runs on the clock that starts
// with their 'boot' event, so any moment of it can be drawn from cold, and foot, hands and fist meet the barrel on the tick the battle says.
import * as T from 'three';
import { heldAt, TOSS, type Toss } from '../../sim/fuse.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import type { Brawl } from './brawl.ts';
import { HULK } from './duel.ts';
import { arm, AT, type Shakes } from './riding.ts';
import type { Index } from '../recording.ts';

const { smoothstep: smooth } = T.MathUtils;
/** Turns are yaw, pitch and roll; places are metres of a man of ordinary size, +z ahead, +x to its left. Hands are where the wrists are as seen from the chest, feet are steps from where they stand: out, up, ahead, and how far the toes point down. */
interface Pose { hips: number[]; trunk: number[]; head: number[]; left: number[]; right: number[]; footL: number[]; footR: number[] }
const KEYS = ['hips', 'trunk', 'head', 'left', 'right', 'footL', 'footR'] as const, STILL = [0, 0, 0, 0];
const BASE: Pose = { hips: [0, 0, 0], trunk: [0, .12, 0], head: [0, .05, 0], left: [.36, -.34, .16], right: [-.36, -.34, .16], footL: STILL, footR: STILL };
const key = (p: Partial<Pose>): Pose => ({ ...BASE, ...p });
const KICK: readonly (readonly [number, Pose])[] = [
  [0, BASE],
  [13, key({ hips: [.09, -.05, .02], trunk: [.12, .22, -.05], head: [-.05, .30, 0], left: [.44, -.16, .26], right: [-.44, -.24, -.02], footR: [0, .10, -.22, .5] })],
  [25, key({ hips: [.12, -.05, .06], trunk: [.34, .26, -.10], head: [-.25, .28, .05], left: [.44, .02, .36], right: [-.46, -.10, -.20], footR: [.02, .30, -.52, 1] })],
  [TOSS.kick.at, key({ hips: [.10, -.03, .06], trunk: [-.12, .04, -.04], head: [.05, .32, 0], left: [.48, -.04, .10], right: [-.46, -.06, .16], footR: [.10, .05, .38, .1] })],
  [45, key({ hips: [.10, .01, .10], trunk: [-.36, -.20, .04], head: [.25, .20, 0], left: [.50, .06, -.14], right: [-.40, .06, .36], footR: [.14, .56, .74, -.45] })],
  [59, key({ hips: [.05, -.05, .10], trunk: [-.10, .16, .02], head: [.05, .02, 0], left: [.44, -.20, .10], right: [-.42, -.18, .24], footR: [.04, .10, .34, -.2] })],
  [65, key({ hips: [0, -.06, .08], trunk: [0, .18, 0], footR: [0, 0, .22, 0] })],
  [TOSS.kick.all, key({ footR: [0, 0, .12, 0] })],
];
const THROW: readonly (readonly [number, Pose])[] = [
  [0, BASE],
  [12, key({ hips: [0, -.22, -.08], trunk: [0, .62, 0], head: [0, -.10, 0], left: [.30, -.42, .30], right: [-.30, -.42, .30], footL: [.05, 0, 0, 0], footR: [-.05, 0, 0, 0] })],
  [TOSS.throw.grabs, key({ hips: [0, -.36, -.14], trunk: [0, 1.02, 0], head: [0, -.30, 0], left: [.30, -.42, .30], right: [-.30, -.42, .30], footL: [.05, 0, 0, 0], footR: [-.05, 0, 0, 0] })],
  [34, key({ hips: [0, -.16, -.06], trunk: [0, .40, 0], head: [0, -.10, 0], left: [.24, 0, .40], right: [-.24, 0, .40], footL: [.05, 0, 0, 0], footR: [-.05, 0, 0, 0] })],
  [TOSS.throw.at - 8, key({ hips: [0, .02, -.03], trunk: [0, -.32, 0], head: [0, .10, 0], left: [.24, .56, .05], right: [-.24, .56, .05], footL: [.05, 0, 0, 0], footR: [-.05, 0, -.16, 0] })],
  [TOSS.throw.at, key({ hips: [0, 0, .08], trunk: [0, .10, 0], head: [0, .02, 0], left: [.22, .48, .26], right: [-.22, .48, .26], footL: [.05, 0, 0, 0], footR: [-.05, .02, -.16, .35] })],
  [62, key({ hips: [0, -.08, .12], trunk: [0, .52, 0], head: [0, -.22, 0], left: [.26, .02, .46], right: [-.26, .02, .46], footL: [.05, 0, 0, 0], footR: [-.03, .06, -.05, .3] })],
  [72, key({ hips: [0, -.05, .10], trunk: [0, .32, 0], head: [0, -.10, 0], left: [.34, -.28, .26], right: [-.34, -.28, .26], footL: [.03, 0, 0, 0], footR: [0, 0, .10, 0] })],
  [TOSS.throw.all, key({ footR: [0, 0, .10, 0] })],
];
/** The golem has the same words for its own bones: its fists are metres of its model from the middle of its ribs. */
const SWAT: readonly (readonly [number, Pose])[] = [
  [0, key({ trunk: [0, 0, 0], left: [1.15, -.75, .45], right: [-1.15, -.75, .45] })],
  [16, key({ hips: [0, -.12, 0], trunk: [-.45, .30, 0], head: [.35, .25, 0], left: [1.1, -.5, .7], right: [-1.5, -.30, -.25] })],
  [30, key({ hips: [0, -.22, 0], trunk: [-.62, .42, .06], head: [.5, .25, 0], left: [1.0, -.4, .8], right: [-1.55, -.35, -.45] })],
  [TOSS.swat.at, key({ hips: [0, -.40, 0], trunk: [.25, .66, .05], head: [-.1, .15, 0], left: [1.25, -.5, .3], right: [-.35, -1.32, 1.2] })],
  [56, key({ hips: [0, -.16, 0], trunk: [.70, .28, -.05], head: [-.45, .05, 0], left: [1.4, -.55, .0], right: [.55, -.35, 1.45] })],
  [72, key({ hips: [0, -.06, 0], trunk: [.30, .12, 0], head: [-.2, 0, 0], left: [1.2, -.7, .35], right: [-.5, -.6, 1.0] })],
  [TOSS.swat.all, key({ trunk: [0, 0, 0], left: [1.15, -.75, .45], right: [-1.15, -.75, .45] })],
];
const table = (t: typeof KICK) => t.map(([k, p]) => [k, KEYS.flatMap(n => p[n])] as const), TABLES: Record<Toss, ReturnType<typeof table>> = { kick: table(KICK), throw: table(THROW), swat: table(SWAT) };
const N = KEYS.length * 3 + 2, HIPS = 0, TRUNK = 3, HEAD = 6, LEFT = 9, RIGHT = 12, FOOT = [15, 19] as const, now = new Float32Array(N), reach = new Float32Array(6);
/** Through the poses without a stop, except where something turns back. */
function between(t: ReturnType<typeof table>, k: number, out: Float32Array) {
  let i = 0; while (i < t.length - 2 && k >= t[i + 1][0]) i++; const [a, b] = [t[i], t[i + 1]], h = b[0] - a[0], u = Math.min(1, Math.max(0, (k - a[0]) / h)), ease = (l: number, r: number) => l * r <= 0 ? 0 : 2 * l * r / (l + r);
  for (let c = 0; c < N; c++) { const d = (b[1][c] - a[1][c]) / h, m0 = i ? ease((a[1][c] - t[i - 1][1][c]) / (a[0] - t[i - 1][0]), d) : 0, m1 = i + 2 < t.length ? ease(d, (t[i + 2][1][c] - b[1][c]) / (t[i + 2][0] - b[0])) : 0; out[c] = (1 + 2 * u) * (1 - u) ** 2 * a[1][c] + u * (1 - u) ** 2 * h * m0 + u * u * (3 - 2 * u) * b[1][c] + u * u * (u - 1) * h * m1; }
}
const E = new T.Euler(), P = new T.Quaternion(), Q = new T.Quaternion(), CHEST = new T.Quaternion(), A = new T.Vector3(), B = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
const WIDE = .20, TALL = .84, ANKLE = .11, /** where the wrists are on the barrel, from its middle */ GRIP = .13;
/** Its whole body after k ticks, on the spot and facing `yaw`. `tall`: how much larger than a man it is. */
export function tossed(row: Float32Array, how: 'kick' | 'throw', k: number, yaw: number, tall: number) {
  const p = now; between(TABLES[how], k, p); A.set(p[HIPS], TALL + p[HIPS + 1], p[HIPS + 2]).applyAxisAngle(UP, yaw).toArray(row, 0);
  const bend = (part: 'pelvis' | 'spine1' | 'spine2' | 'chest', share: number) => P.setFromEuler(E.set(p[TRUNK + 1] * share, yaw + p[TRUNK] * share, p[TRUNK + 2] * share, 'YXZ')).toArray(row, AT[part]);
  bend('pelvis', .3); bend('spine1', .5); B.set(0, .3, 0).applyQuaternion(P).add(A); bend('spine2', .8); bend('chest', 1); CHEST.copy(P);
  for (const [part, share] of [['neck', .5], ['head', 1]] as const) P.copy(CHEST).multiply(Q.setFromEuler(E.set(p[HEAD + 1] * share, p[HEAD] * share, p[HEAD + 2] * share, 'YXZ'))).toArray(row, AT[part]);
  const holds = how === 'throw' ? smooth(k, 10, TOSS.throw.grabs) * (1 - smooth(k, TOSS.throw.at, TOSS.throw.at + 5)) : 0; Q.copy(CHEST).invert();
  for (const right of [false, true]) {
    const s = right ? -1 : 1, i = right ? RIGHT : LEFT, high = smooth(p[i + 1], -.1, .4); for (let c = 0; c < 3; c++) reach[c] = p[i + c];
    if (holds) { const [out, up] = heldAt(Math.min(k, TOSS.throw.at)); A.set(s * GRIP, up / tall - .02, out / tall).applyAxisAngle(UP, yaw).sub(B).applyQuaternion(Q); for (let c = 0; c < 3; c++) reach[c] += (A.getComponent(c) - reach[c]) * holds; }
    reach[3] = s; reach[4] = -.3 + .9 * high; reach[5] = -.6 + .9 * high; arm(row, right, CHEST, reach, 0, 3, 1);
  }
  for (const right of [true, false]) {
    const s = right ? -1 : 1, f = FOOT[right ? 1 : 0]; A.set(s * WIDE + p[f], ANKLE + p[f + 1], p[f + 2]).applyAxisAngle(UP, yaw).toArray(row, right ? 3 : 6);
    Q.setFromEuler(E.set(p[f + 3], yaw + s * .22, 0, 'YXZ')).toArray(row, right ? AT.ftR : AT.ftL); Q.toArray(row, right ? AT.toR : AT.toL); Q.setFromEuler(E.set(0, yaw + s * .25, 0, 'YXZ')).toArray(row, right ? AT.thR : AT.thL);
  }
}
/** The last time it went for a barrel, how far into that it is, and how much of it shows. */
function last(idx: Index, id: string, tick: number): { how: Toss; k: number; w: number } | undefined {
  const l = idx.boots.get(id); if (!l) return; const e = l.findLast(e => e.tick <= tick); if (!e) return; const how = e.inferred as Toss, { all } = TOSS[how], k = Math.min(tick, idx.down.get(id) ?? Infinity) - e.tick, since = tick - e.tick - k;
  const w = smooth(k, 0, 9) * (1 - smooth(k, all - 10, all)) * (1 - smooth(since, 0, 14)); return w > 0 ? { how, k, w } : undefined;
}
const brawl: Brawl = { feet: new T.Matrix4(), row: new Float32Array(HULK), w: 0, lies: false, turn: 0 };
export function tossAt(idx: Index, b: BodyMeta, tick: number, tall: number, at: T.Vector3, yaw: number): Brawl | undefined {
  const l = last(idx, b.id, tick); if (!l || l.how === 'swat') return; tossed(brawl.row, l.how, l.k, yaw, tall); brawl.feet.makeScale(tall, tall, tall).setPosition(at.x, at.y, at.z); brawl.w = l.w; return brawl;
}
const swats: Shakes = { w: 0, ribs: new T.Euler(0, 0, 0, 'YXZ'), hips: 0, head: new T.Euler(0, 0, 0, 'YXZ'), fists: [new T.Vector3(), new T.Vector3()], reach: [1, 1] };
/** The same for the golem. */
export function swatAt(idx: Index, id: string, tick: number): Shakes | undefined {
  const l = last(idx, id, tick); if (!l || l.how !== 'swat') return; const p = now; between(TABLES.swat, l.k, p); swats.w = l.w; swats.hips = p[HIPS + 1]; swats.ribs.set(p[TRUNK + 1], p[TRUNK], p[TRUNK + 2]); swats.head.set(p[HEAD + 1], p[HEAD], p[HEAD + 2]);
  swats.fists[0].fromArray(p, LEFT); swats.fists[1].fromArray(p, RIGHT); return swats;
}
