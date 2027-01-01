// What hangs in the yard's air: morning mist, dust that feet and falling walls raise, and smoke that drifts off with the wind.
// Dust and smoke are a small map of the yard seen from above. It is worked out from the recording alone, at moments a fifth of a second apart with everything between two of them
// blended, so the same tick has the same dust whether it was played, jumped to or watched live.
import * as THREE from 'three';
import { HZ, QP, STRIDE, type SimEvent } from '../../sim/tune.ts';
import { hash } from '../../sim/math.ts';
import { alive, frameAt, indexOf, since, type Recording } from '../recording.ts';

export const SIZE = 64, HALF = 40, KEY = 12;
const CELL = 2 * HALF / SIZE, AGES = 5;
export interface Puff { x: number; y: number; z: number; k: number; r: number; licks?: boolean }
/** Lays a soft heap of dust on the map: how much there is of it in all does not depend on how far it has spread. */
export function heap(to: Float32Array, x: number, z: number, r: number, much: number, channel = 0) {
  const s = Math.max(CELL, r), u = (x + HALF) / CELL - .5, v = (z + HALF) / CELL - .5, n = 2 * s / CELL, peak = much / (s * s * 3.14);
  for (let j = Math.max(0, Math.ceil(v - n)); j <= Math.min(SIZE - 1, v + n); j++) for (let i = Math.max(0, Math.ceil(u - n)); i <= Math.min(SIZE - 1, u + n); i++) {
    const q = ((i - u) ** 2 + (j - v) ** 2) / (n * n); if (q < 1) to[(j * SIZE + i) * 2 + channel] += peak * (1 - q) ** 2;
  }
}
/** What a moment throws up: how much dust, how much smoke, and how wide. */
export function raised(e: SimEvent): [dust: number, smoke: number, r: number] | null {
  switch (e.type) {
    case 'wrecked': return [9, 0, 2.2];
    case 'ruin': return [5, 0, 1.6];
    case 'breach': return [6, 0, 1.6];
    case 'fracture': { const f = e.masonry?.fallen; return f ? [Math.min(16, 3 + 5 * f.h[0] * f.h[1] * f.h[2]), 0, Math.min(3, 1 + f.h[0])] : null; }
    case 'shatter': return [1.6, 0, .8];
    case 'blast': { const p = e.power ?? 1; return [6 * p, 9 * p, 1.6 + .5 * p]; }
    default: return null;
  }
}
const LASTS = 9 * HZ;
/** The dust of one moment. */
function moment(r: Recording, tick: number, wind: readonly [number, number], out: Float32Array) {
  out.fill(0); if (tick < 1) return out;
  // whoever goes at more than a walk leaves some behind him
  for (let j = 0; j < AGES; j++) {
    const t = tick - j * KEY; if (t < 9) break; const a = r.frames[frameAt(r, t - 9)], b = r.frames[frameAt(r, t)], dt = (b.tick - a.tick) / HZ, age = j * KEY / HZ; if (dt <= 0) continue;
    for (const [slot, m] of r.bodies.entries()) {
      if (!m || m.kind !== 'unit' || slot >= a.n || slot >= b.n || !alive(m, t) || m.born > t - 9) continue; const o = slot * STRIDE, x = b.xf[o] / QP, z = b.xf[o + 2] / QP, size = m.dims[0]; if (b.xf[o + 1] / QP > 1.2 + size * 2.4) continue; // on a wall, or in the air
      const speed = Math.hypot(x - a.xf[o] / QP, z - a.xf[o + 2] / QP) / dt, k = THREE.MathUtils.smoothstep(speed, .7, 3.4); if (k <= 0 || speed > 14) continue;
      heap(out, x + wind[0] * age * .3, z + wind[1] * age * .3, .8 + age * .9, k * Math.min(5, .5 + size * 1.6) * Math.exp(-age / .8) * .3);
    }
  }
  const ix = indexOf(r), rise = (at: readonly number[], when: number, dust: number, smoke: number, wide: number) => {
    const age = (tick - when) / HZ, r = wide + 1.5 * Math.sqrt(age), k = (1 - Math.exp(-age * 5)) * (1 - age * HZ / LASTS), sway = (hash(when, 7) - .5) * .4, x = at[0] + (wind[0] + sway) * age * .32, z = at[2] + (wind[1] + sway) * age * .32;
    if (dust) heap(out, x, z, r, dust * k * Math.exp(-age / 2.4)); if (smoke) heap(out, x, z, r * 1.25, smoke * k * Math.exp(-age / 4.2), 1);
  };
  for (let i = since(ix.thumps, tick - LASTS); i < ix.thumps.length && ix.thumps[i].tick <= tick; i++) { const t = ix.thumps[i]; if (!t.water && t.power > .9) rise(t.p, t.tick, t.power * (t.stone ? 1.5 : .8), 0, .5 + t.power * .35); }
  for (let i = since(r.events, tick - LASTS); i < r.events.length && r.events[i].tick <= tick; i++) { const e = r.events[i], d = raised(e); if (d) rise(e.pos, e.tick, ...d); }
  return out;
}
export class Murk {
  /** red: dust, green: smoke, see murky in grade.js */
  map: THREE.DataTexture; /** how thick the thickest of it is, 0 for clean air */ most = 0;
  private half = new Uint16Array(SIZE * SIZE * 2); private sum = new Float32Array(SIZE * SIZE * 2); private keys = [0, 1].map(() => ({ of: null as object | null, at: -1, grid: new Float32Array(SIZE * SIZE * 2) }));
  constructor() { this.map = new THREE.DataTexture(this.half, SIZE, SIZE, THREE.RGFormat, THREE.HalfFloatType); this.map.minFilter = this.map.magFilter = THREE.LinearFilter; this.map.needsUpdate = true; }
  private key(r: Recording, at: number, wind: readonly [number, number]) {
    let k = this.keys.find(k => k.of === r && k.at === at); if (k) return k.grid; k = this.keys.find(k => k.of !== r || Math.abs(k.at - at) > 1) ?? this.keys[+(this.keys[1].at < this.keys[0].at)];
    k.of = r; k.at = at; return moment(r, at * KEY, wind, k.grid);
  }
  /** dry: how much dust there is to raise. fires: what burns now, whose smoke lies downwind of it. */
  fill(r: Recording | null, tick: number, wind: readonly [number, number], dry: number, fires: readonly Puff[] = [], n = 0) {
    const S = this.sum, t = Math.max(0, tick / KEY - 1), i = Math.floor(t), u = t - i; let most = 0;
    if (r?.frames.length) { const a = this.key(r, i, wind), b = this.key(r, i + 1, wind); for (let j = 0; j < S.length; j += 2) { S[j] = (a[j] + (b[j] - a[j]) * u) * dry; S[j + 1] = a[j + 1] + (b[j + 1] - a[j + 1]) * u; } } else if (n || this.most) S.fill(0); else return;
    for (let j = 0, by = Math.max(1, Math.ceil(n / 24)); j < n; j += by) { const f = fires[j]; if (f.k > .1 && !f.licks) for (let s = 0; s < 5; s++) { const age = .5 + s * 1.3; heap(S, f.x + wind[0] * age * .5, f.z + wind[1] * age * .5, .8 + age * .7, by * f.k * (.6 + f.r) * .8 * Math.exp(-age / 3), 1); } }
    for (let j = 0; j < S.length; j++) if (S[j] > most) most = S[j]; const was = this.most; this.most = most < .004 ? 0 : most; if (!this.most && !was) return;
    for (let j = 0; j < S.length; j++) this.half[j] = S[j] < .001 ? 0 : THREE.DataUtils.toHalfFloat(Math.min(4, S[j])); this.map.needsUpdate = true;
  }
  dispose() { this.map.dispose(); }
}
/** Soft blotches that repeat, for banks of mist. */
export function banks() {
  const n = 64, at = new Uint8Array(n * n), v = (x: number, y: number, m: number, s: number) => { const X = x / n * m, Y = y / n * m, i = Math.floor(X), j = Math.floor(Y), f = (t: number) => t * t * (3 - 2 * t), h = (a: number, b: number) => hash((a % m) * 7 + s, (b % m) * 13 + s), u = f(X - i), w = f(Y - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - w) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * w; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) at[y * n + x] = 255 * (v(x, y, 4, 1) * .55 + v(x, y, 8, 2) * .3 + v(x, y, 16, 3) * .15);
  const t = new THREE.DataTexture(at, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
