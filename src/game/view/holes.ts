// Where sappers dig: the hole and its spoil, the ridge of earth that creeps to the wall over their gallery, and the pit that opens under it.
// All of it follows from the recorded events and the tick, so a jump in the replay shows the same.
import * as THREE from 'three';
import { DELVE, grown, SAP } from '../../sim/sapping.ts';
import { HZ, type SimEvent } from '../../sim/tune.ts';
import type { V3 } from '../../sim/model.ts';
import { indexOf, type Recording } from '../recording.ts';
import { hash } from '../../sim/math.ts';
import { Clods, Patches } from './earth.ts';

/** How deep he stands in it by the time he goes under. */
const SUNK = .8;
export interface Dug { at: V3; to: V3; long: number; from: number; open: number; lit: number; /** from when until when nobody dug, because somebody had come down after them */ holds: [number, number][]; end: number; how: string; /** strokes and spadefuls: the tick, how much of the hole there is after it, and who did it */ work: [number, number, string][]; /** where a mason breaks into the gallery from above, and since when */ over?: V3; since?: number }
const known = new WeakMap<Recording, { n: number; map: Map<string, Dug> }>();
export function holesOf(r: Recording) {
  const all = indexOf(r).mines; let k = known.get(r); if (!k || k.n > all.length) known.set(r, k = { n: 0, map: new Map() });
  for (; k.n < all.length; k.n++) {
    const e: SimEvent = all[k.n], h = e.hole!; let d = k.map.get(h.id);
    if (!d) k.map.set(h.id, d = { at: h.at, to: h.to, long: Math.hypot(h.to[0] - h.at[0], h.to[2] - h.at[2]), from: e.tick, open: -1, lit: -1, holds: [], end: Infinity, how: '', work: [] });
    if (h.step === 'kept') { const w = h.was!; Object.assign(d, { from: w.from, open: w.open, lit: w.lit, holds: (w.holds ?? []).map(([a, b]) => [a, b >= 1e9 ? Infinity : b]), end: w.end ?? Infinity, how: w.how ?? '', over: w.over, since: w.since, work: [[w.from - 60, h.dug, ''], [w.from - 30, h.dug, '']] }); }
    else if (h.step === 'fill' && Math.hypot(e.pos[0] - d.at[0], e.pos[2] - d.at[2]) > .5) { d.over ??= e.pos; d.since ??= e.tick; } else if (h.step === 'stroke' || h.step === 'fill') d.work.push([e.tick, h.dug ?? 0, e.id]); else if (h.step === 'under') { d.open = e.tick; d.work.push([e.tick, 1, e.id]); } else if (h.step === 'lit') d.lit = e.tick; else if (h.step === 'enter') { if (!(d.holds.at(-1)?.[1] === Infinity)) d.holds.push([e.tick, Infinity]); } else if (h.step === 'resume') { const k = d.holds.at(-1); if (k) k[1] = e.tick; } else if (h.step !== 'dig' && h.step !== 'clash') { d.end = e.tick; d.how = h.step; }
  }
  return k.map.values();
}
const seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** How much of the hole is there at this tick, 0 to 1. */
export function dugAt(d: Dug, tick: number) { let was = 0, now = 0, at = d.from; for (const [t, by] of d.work) { if (t > tick) break; was = now; now = by; at = t; } return was + (now - was) * seg(tick, at, at + 14); }
export const front = (d: Dug, tick: number) => tick < d.open || d.open < 0 ? 0 : grown(d, Math.min(tick, d.end)) * d.long;
/** Whether there is an open hole at that spot for soldiers to go down. */
export const opensAt = (r: Recording, x: number, z: number, tick: number) => [...holesOf(r)].some(d => d.open >= 0 && tick >= d.open && tick < d.end && Math.hypot(d.at[0] - x, d.at[2] - z) < DELVE.aim);
/** How much lower than his body somebody is drawn who stands or lies in a hole. `rests` is how high his middle is on level ground. */
export function standsIn(r: Recording, x: number, y: number, z: number, tick: number, rests: number) {
  for (const d of holesOf(r)) {
    if (tick < d.from || (tick >= d.end && (d.how === 'filled' || d.how === 'crushed'))) continue; const far = Math.hypot(d.at[0] - x, d.at[2] - z); if (far >= .9) continue;
    return Math.max(0, SUNK * dugAt(d, tick) * (1 - seg(far, .3, .9)) - Math.max(0, d.at[1] + rests - y)); // once he goes under, his body itself is down there
  }
  return 0;
}

const HOLES = 40, TURN = 6.283;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export class HoleArt {
  group = new THREE.Group(); private clods = new Clods({ heaps: 1000, clods: 2800, crumbs: 2600 }); private strewn = new Patches(280); private pits = new Patches(HOLES); private wood: THREE.InstancedMesh; private nw = 0; private was = ''; /** where nothing grows any more: middle, radius, middle. A new list each time it changes */ mouths: readonly V3[] = [];
  constructor() {
    this.wood = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#7d5b38', roughness: .9 }), HOLES * 2); this.wood.count = 0; this.wood.visible = false; this.wood.frustumCulled = false; this.wood.raycast = () => {}; this.wood.castShadow = this.wood.receiveShadow = true;
    this.pits.mesh.renderOrder = 2; this.group.add(this.strewn.mesh, this.pits.mesh, this.clods.group, this.wood);
  }
  /** Earth thrown up in a ring round a hole. `high` says how much of it lies on a side, `k` how much there is yet. */
  private ring(x: number, y: number, z: number, r: number, h: number, key: number, high: (a: number) => number, k: (i: number) => number) {
    const n = Math.round(r * 19);
    for (let i = 0; i < n; i++) { const a = (i + .5 * hash(key + i, 1)) / n * TURN, out = r + .16 * (hash(key + i, 2) - .3), g = k(hash(key + i, 4)), up = high(a); this.clods.heap(x + Math.sin(a) * out, y, z + Math.cos(a) * out, (.27 + .13 * hash(key + i, 6)) * (.5 + .5 * g) * (.7 + .3 * up), h * (.55 + .7 * hash(key + i, 8)) * up * g, key + i); }
    for (let i = 0; i < n * 3.4; i++) { const u = hash(key + i, 41), a = hash(key + i, 42) * TURN, out = r - .14 + .62 * u, g = k(hash(key + i, 43)), up = high(a), on = Math.max(0, 1 - Math.abs(out - r) / .3); this.clods.clod(x + Math.sin(a) * out, y + h * .7 * on * up * g, z + Math.cos(a) * out, (.045 + .115 * hash(key + i, 44) ** 1.7) * (1.1 - .4 * u) * g, key + 60 + i); }
    for (let i = 0; i < n * 3.2; i++) { const u = hash(key + i, 51), a = hash(key + i, 52) * TURN, out = r - .1 + 1.05 * u * u, g = k(hash(key + i, 53)), on = Math.max(0, 1 - Math.abs(out - r) / .3); this.clods.clod(x + Math.sin(a) * out, y + h * .75 * on * high(a) * g, z + Math.cos(a) * out, (.014 + .026 * hash(key + i, 54)) * g, key + 160 + i); }
  }
  draw(r: Recording | null, tick: number) {
    // most of the time nobody digs, and everything lies as it did a moment ago
    const all = r ? [...holesOf(r)].filter(d => tick >= d.from).slice(-16) : []; let state = '';
    for (const d of all) { const gone = Math.min(60, tick - d.end), far = front(d, tick); state += `${d.at[0]},${d.at[2]},${dugAt(d, tick).toFixed(3)},${far.toFixed(2)},${Math.min(20, tick - d.from)},${gone < 0 ? -1 : gone},${d.over && tick >= d.since! ? Math.min(60, tick - d.since!) : -1},${d.open >= 0 && tick >= d.open ? Math.min(20, tick - d.open) : -1}${far > 0 && far < d.long && tick < d.end ? tick : ''};`; }
    if (state === this.was) return; this.was = state;
    this.nw = 0; this.clods.begin(); this.strewn.begin(); this.pits.begin(); const mouths: V3[] = []; let key: number;
    for (const d of all) { // the oldest grow over, and leave the earth to the new
      key = hash(d.at[0] * 7.3 + d.at[2], 31) * 1e5 | 0; const [x, y, z] = d.at, dug = dugAt(d, tick), gone = tick - d.end, over = gone >= 0 && (d.how === 'filled' || d.how === 'crushed') ? seg(gone, 0, d.how === 'filled' ? 40 : 14) : 0, sx = (d.to[0] - x) / d.long, sz = (d.to[2] - z) / d.long, seed = hash(key, 17);
      this.pits.put('pit', x, y + .024, z, (.22 + .5 * dug) * (1 - over) * seg(tick, d.from, d.from + 20), .15 + 1.2 * dug, seed); this.strewn.put('strewn', x, y + .014, z, .95 * seg(dug, 0, .3), 0, seed);
      if (dug > .15) mouths.push([x, 1.2, z]);
      // the spoil lies in a ring, higher at his back and open toward the wall
      const ahead = (a: number) => Math.cos(a) * sz + Math.sin(a) * sx;
      this.ring(x, y, z, .95, .24 * (1 - .4 * over), key, a => 1 - .6 * Math.max(0, ahead(a)), u => seg(dug, u * .4, .5 + u * .5));
      if (over) { const deep = d.how === 'filled' ? .2 : .1; for (let i = 0; i < 14; i++) { const a = i * 2.4, o = .19 * Math.sqrt(i); this.clods.heap(x + Math.sin(a) * o, y, z + Math.cos(a) * o, .36 * over, deep * over * (1.1 - i * .04), key + 900 + i); } for (let i = 0; i < 30; i++) { const a = i * 2.4, o = .125 * Math.sqrt(i); this.clods.clod(x + Math.sin(a) * o, y + deep * .8 * over * (1 - o), z + Math.cos(a) * o, (.03 + .1 * hash(key + i, 24) ** 2) * over, key + 930 + i); } }
      if (d.over && tick >= d.since!) { const k = seg(tick, d.since!, d.since! + 60), shut = gone >= 0 ? seg(gone, 0, 30) : 0; this.pits.put('pit', d.over[0], d.over[1] + .024, d.over[2], .5 * k * (1 - shut), .8 * k, seed); this.strewn.put('strewn', d.over[0], d.over[1] + .014, d.over[2], .65 * k, 0, seed); this.ring(d.over[0], d.over[1], d.over[2], .66 * (1 - .45 * shut), .13, key + 1200, () => 1, () => k); }
      if (d.open >= 0 && tick >= d.open) { // two poles of the ladder stand out of the mouth until it goes
        const up = seg(tick, d.open - 1, d.open + 20) * (1 - over); if (up > 0 && this.nw < HOLES * 2 - 2) for (const o of [-.15, .15]) this.wood.setMatrixAt(this.nw++, M.compose(P.set(x - sx * .64 + sz * o, y + .02 + .2 * up, z - sz * .64 - sx * o), Q.setFromEuler(E.set(-.22 * sz, 0, .22 * sx)), S.set(.055, .72 * up, .055)));
        // a bank of earth is pushed up over the gallery as it goes forward
        const far = front(d, tick), flat = d.how === 'fall' && gone > 0 ? seg(gone, 0, 50) * .55 : over * .6;
        for (let s = .95, i = 0; s < far; s += .15, i++) {
          const k = seg(far - s, -.05, .45), off = (hash(key + i, 9) - .5) * .22, shake = far < d.long && far > front(d, tick - 2) && far - s < .5 ? .02 * Math.sin(tick * .9 + i) : 0, at = (e: number, q: number): V3 => [x + sx * (s + q) + sz * e, y + (d.to[1] - y) * s / d.long + shake, z + sz * (s + q) - sx * e], h = (.13 + .09 * hash(key + i, 11)) * k * (1 - flat);
          this.clods.heap(...at(off, 0), (.27 + .13 * hash(key + i, 10)) * k, h, key + 300 + i); if (i % 4 === 0) { const p = at(0, 0); mouths.push([p[0], .42, p[2]]); this.strewn.put('strewn', p[0], p[1] + .014, p[2], .42 * k, 0, hash(key + i, 18)); }
          for (let j = 0; j < 4; j++) { const e = (hash(key + i, 60 + j) - .5) * .7, p = at(e, .15 * hash(key + i, 63 + j)); p[1] += h * .8 * Math.max(0, 1 - Math.abs(e - off) / .3); this.clods.clod(...p, (.035 + .1 * hash(key + i, 66 + j) ** 1.7) * k, key + 400 + i * 4 + j); }
          for (let j = 0; j < 4; j++) { const e = (hash(key + i, 70 + j) - .5) * 1.1, p = at(e, .15 * hash(key + i, 74 + j)); p[1] += h * .8 * Math.max(0, 1 - Math.abs(e - off) / .3); this.clods.clod(...p, (.014 + .024 * hash(key + i, 78 + j)) * k, key + 640 + i * 4 + j); }
        }
        if (d.how === 'fall' && gone > 0) { const k = seg(gone, 0, 45); mouths.push([d.to[0], 1.5, d.to[2]]); this.pits.put('pit', d.to[0], d.to[1] + .02, d.to[2], 1.2 * k, .75 * k, hash(key, 19)); this.strewn.put('strewn', d.to[0], d.to[1] + .012, d.to[2], 1.25 * k, 0, seed); this.ring(d.to[0], d.to[1], d.to[2], 1.3, .15, key + 1500, () => 1, () => k); }
      }
    }
    if (mouths.length !== this.mouths.length || mouths.some((m, i) => m.some((v, k) => v !== this.mouths[i][k]))) this.mouths = mouths;
    this.clods.end(); this.strewn.end(); this.pits.end(); const n = this.nw; this.wood.count = n; this.wood.visible = n > 0; if (n) this.wood.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of [this.clods, this.strewn, this.pits]) m.dispose(); this.wood.geometry.dispose(); (this.wood.material as THREE.Material).dispose(); this.wood.dispose(); }
}
/** Puffs that belong to no event: earth that trickles off the head of the ridge, and the smoke of the props. */
export function stirs(r: Recording, tick: number, puff: (p: V3, secs: number, key: number, what: 'earth' | 'smoke') => void) {
  let key = 0; for (const d of holesOf(r)) {
    key += 500; if (d.open < 0 || tick < d.open || tick > d.end + 3 * HZ) continue;
    for (let t = Math.floor(tick / 9) * 9; t > tick - 2 * HZ && t > d.open; t -= 9) {
      const far = front(d, t), p: V3 = [d.at[0] + (d.to[0] - d.at[0]) * far / d.long, d.at[1] + (d.to[1] - d.at[1]) * far / d.long + .1, d.at[2] + (d.to[2] - d.at[2]) * far / d.long];
      if (far > .9 && far < d.long && far > front(d, t - 2) && t < d.end) puff(p, (tick - t) / HZ, key + t, 'earth'); if (d.lit >= 0 && t > d.lit && t < d.end + 40 && d.how !== 'crushed' && d.how !== 'filled') { puff(d.at, (tick - t) / HZ, key + t + 1, 'smoke'); puff(p, (tick - t) / HZ, key + t + 2, 'smoke'); }
    }
  }
}
