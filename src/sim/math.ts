import type { Q4, V3 } from './model.ts';

export const qmul = (a: Q4, b: Q4): Q4 => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qinv = (q: Q4): Q4 => [-q[0], -q[1], -q[2], q[3]];
export const rot = (q: Q4, v: V3): V3 => {
  const t: V3 = [2 * (q[1] * v[2] - q[2] * v[1]), 2 * (q[2] * v[0] - q[0] * v[2]), 2 * (q[0] * v[1] - q[1] * v[0])];
  return [
    v[0] + q[3] * t[0] + q[1] * t[2] - q[2] * t[1],
    v[1] + q[3] * t[1] + q[2] * t[0] - q[0] * t[2],
    v[2] + q[3] * t[2] + q[0] * t[1] - q[1] * t[0],
  ];
};
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const v = (a: V3) => ({ x: a[0], y: a[1], z: a[2] });
export const arr = (a: { x: number; y: number; z: number }): V3 => [a.x, a.y, a.z];
export const qo = (q: Q4) => ({ x: q[0], y: q[1], z: q[2], w: q[3] });
export const qa = (q: { x: number; y: number; z: number; w: number }): Q4 => [q.x, q.y, q.z, q.w];
export const yawQ = (a: number): Q4 => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
export const axisQ = (x: V3, a: number): Q4 => [x[0] * Math.sin(a / 2), x[1] * Math.sin(a / 2), x[2] * Math.sin(a / 2), Math.cos(a / 2)];
/** Turns a log's own axis (y) so it lies along -x. */
export const ZUP: Q4 = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Launch velocity that carries a stone from a to b in T seconds under gravity g. */
export const ballistic = (a: V3, b: V3, T: number, g = 9.81): V3 => [(b[0] - a[0]) / T, (b[1] - a[1]) / T + 0.5 * g * T, (b[2] - a[2]) / T];
