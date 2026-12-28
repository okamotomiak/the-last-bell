// What a sapper has in front of him: his pick goes into the face of the post and stays there, not through it.
import type { BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';

const A = new Float32Array(POSE), B = new Float32Array(POSE);
/** How far ahead of him the point is to end up, as if he were 1.74 m tall, and how far from the face of the wood he is drawn. */
const OPEN = 1, STAND = .98, WINDOW = 12; let point = OPEN, high = .9; export const pointAt = () => point;
/** How high over his soles the point goes in, as if he were 1.74 m tall: the notch is drawn .96 m up the post, and he leans into it. */
const NOTCH = .67; export const biteAt = () => high;
const out = { near: 1.5, x: 0, z: 0, s: 0, c: 1, K: 1 }, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, ease = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const logs: BodyMeta[] = [];
/** The logs he could be at in these last moments: a castle has hundreds, and he is asked about many ticks. */
function gather(r: Recording, b: BodyMeta, tick: number) {
  logs.length = 0; const fi = frameAt(r, tick); if (!pose(r, b.slot, tick, fi, A)) return;
  for (const o of r.bodies) if (o?.kind === 'log' && o.born <= tick && o.died > tick - 2 * WINDOW && (!pose(r, o.slot, tick, fi, B) || Math.abs(B[0] - A[0]) + Math.abs(B[2] - A[2]) < 6)) logs.push(o);
}
/** The face of the nearest post before him, and the way he would have to step back from it. */
function face(r: Recording, b: BodyMeta, tick: number, stand = STAND) {
  out.near = 1.5; out.x = out.z = 0; const fi = frameAt(r, tick); if (!pose(r, b.slot, tick, fi, A)) return false;
  const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), s = out.s = Math.sin(f), c = out.c = Math.cos(f), K = out.K = (b.dims[0] + b.dims[1]) * 2 / 1.74; let most = 0;
  for (const o of logs) {
    if (tick < o.born || tick >= o.died || !pose(r, o.slot, tick, fi, B)) continue; const x = B[0] - A[0], z = B[2] - A[2], up = 1 - 2 * (B[3] * B[3] + B[5] * B[5]); if (Math.abs(up) < .7 || Math.abs(x) + Math.abs(z) > 3 || Math.abs(B[1] - A[1]) > o.dims[1] / 2 + .3) continue;
    // where its middle line is at the height of his chest
    const t = (A[1] - B[1]) / up, px = x + 2 * (B[3] * B[4] - B[5] * B[6]) * t, pz = z + 2 * (B[4] * B[5] + B[3] * B[6]) * t, ahead = px * s + pz * c, side = Math.abs(px * c - pz * s); if (ahead < .05) continue;
    const to = ahead - o.dims[0]; if (ahead > .3 && side < .35) out.near = Math.min(out.near, to + .03); most = Math.max(most, clamp(stand * K - to, 0, .5) * (1 - ease(side, .35, .6)) * ease(ahead, .05, .3));
  }
  out.x = -s * most; out.z = -c * most; return true;
}
/** He walks and is pushed up against the wood, but nobody swings a pick with his nose on it: how far back he is drawn. It is a mean of the last moments, so that he takes the steps. dead: ticks since he was struck down. */
export function standsBack(r: Recording, b: BodyMeta, tick: number, dead = 0) {
  const k = (1 - ease(dead, 0, 24)) / WINDOW; let x = 0, z = 0; if (k) gather(r, b, tick - dead); if (k && logs.length) for (let i = 0; i < WINDOW; i++) if (face(r, b, tick - dead - 2 * i)) { x += out.x; z += out.z; } return { x: x * k, z: z * k };
}
/** The same for whoever has an axe, for as long as he hews. cuts: whether he did at a tick. */
export function makesRoom(r: Recording, b: BodyMeta, tick: number, dead: number, stand: number, cuts: (tick: number) => boolean) {
  const k = (1 - ease(dead, 0, 24)) / WINDOW; let x = 0, z = 0, near = false; if (k) for (let i = 0; i < WINDOW; i++) {
    const t = tick - dead - 2 * i; if (!cuts(t)) continue; if (!near) { near = true; gather(r, b, tick - dead); } if (logs.length && face(r, b, t, stand)) { x += out.x; z += out.z; }
  } return { x: x * k, z: z * k };
}
export function takesPost(r?: Recording | null, b?: BodyMeta, tick = 0) {
  point = OPEN; if (!r || !b || b.slot < 0) return; high = NOTCH * 1.74 / ((b.dims[0] + b.dims[1]) * 2); const by = standsBack(r, b, tick); if (!face(r, b, tick) || out.near >= 1.5) return;
  point = clamp((out.near - by.x * out.s - by.z * out.c) / out.K, .5, 1.15);
}
