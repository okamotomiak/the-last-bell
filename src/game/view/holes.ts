// Where sappers dig: the hole and its spoil, the ridge of earth that creeps to the wall over their gallery, and the pit that opens under it.
// All of it follows from the recorded events and the tick, so a jump in the replay shows the same.
import * as THREE from 'three';
import { grown, SAP } from '../../sim/sapping.ts';
import { HZ, type SimEvent } from '../../sim/tune.ts';
import type { V3 } from '../../sim/model.ts';
import { indexOf, type Recording } from '../recording.ts';
import { hash } from '../../sim/math.ts';

/** How deep he stands in it by the time he goes under. */
const SUNK = .8;
export interface Dug { at: V3; to: V3; long: number; from: number; open: number; lit: number; end: number; how: string; /** strokes and spadefuls: the tick, how much of the hole there is after it, and who did it */ work: [number, number, string][]; /** where a mason breaks into the gallery from above, and since when */ over?: V3; since?: number }
const known = new WeakMap<Recording, { n: number; map: Map<string, Dug> }>();
export function holesOf(r: Recording) {
  const all = indexOf(r).mines; let k = known.get(r); if (!k || k.n > all.length) known.set(r, k = { n: 0, map: new Map() });
  for (; k.n < all.length; k.n++) {
    const e: SimEvent = all[k.n], h = e.hole!; let d = k.map.get(h.id);
    if (!d) k.map.set(h.id, d = { at: h.at, to: h.to, long: Math.hypot(h.to[0] - h.at[0], h.to[2] - h.at[2]), from: e.tick, open: -1, lit: -1, end: Infinity, how: '', work: [] });
    if (h.step === 'kept') { const w = h.was!; Object.assign(d, { from: w.from, open: w.open, lit: w.lit, end: w.end ?? Infinity, how: w.how ?? '', over: w.over, since: w.since, work: [[w.from - 60, h.dug, ''], [w.from - 30, h.dug, '']] }); }
    else if (h.step === 'fill' && Math.hypot(e.pos[0] - d.at[0], e.pos[2] - d.at[2]) > .5) { d.over ??= e.pos; d.since ??= e.tick; } else if (h.step === 'stroke' || h.step === 'fill') d.work.push([e.tick, h.dug ?? 0, e.id]); else if (h.step === 'under') { d.open = e.tick; d.work.push([e.tick, 1, e.id]); } else if (h.step === 'lit') d.lit = e.tick; else if (h.step !== 'dig') { d.end = e.tick; d.how = h.step; }
  }
  return k.map.values();
}
const seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** How much of the hole is there at this tick, 0 to 1. */
export function dugAt(d: Dug, tick: number) { let was = 0, now = 0, at = d.from; for (const [t, by] of d.work) { if (t > tick) break; was = now; now = by; at = t; } return was + (now - was) * seg(tick, at, at + 14); }
export const front = (d: Dug, tick: number) => tick < d.open || d.open < 0 ? 0 : grown(d, Math.min(tick, d.end)) * d.long;
/** How much lower than his body somebody is drawn who stands or lies in a hole. `rests` is how high his middle is on level ground. */
export function standsIn(r: Recording, x: number, y: number, z: number, tick: number, rests: number) {
  for (const d of holesOf(r)) {
    if (tick < d.from || (tick >= d.end && (d.how === 'filled' || d.how === 'crushed'))) continue; const far = Math.hypot(d.at[0] - x, d.at[2] - z); if (far >= .9) continue;
    return Math.max(0, SUNK * dugAt(d, tick) * (1 - seg(far, .3, .9)) - Math.max(0, d.at[1] + rests - y)); // once he goes under, his body itself is down there
  }
  return 0;
}

const EARTH = ['#3f2f22', '#4b3929', '#574431', '#63503b'].map(c => new THREE.Color(c)), CAP = 2400, HOLES = 40;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export class HoleArt {
  group = new THREE.Group(); private lumps: THREE.InstancedMesh; private dark: THREE.InstancedMesh; private wood: THREE.InstancedMesh; private n = 0; private nd = 0; private nw = 0;
  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 0), c = new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2);
    this.lumps = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), CAP); this.dark = new THREE.InstancedMesh(c, new THREE.MeshBasicMaterial({ color: '#150e09' }), HOLES); this.wood = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#7d5b38', roughness: .9 }), HOLES * 2);
    this.lumps.setColorAt(0, EARTH[0]); for (const m of [this.lumps, this.dark, this.wood]) { m.count = 0; m.frustumCulled = false; m.raycast = () => {}; m.receiveShadow = true; this.group.add(m); } this.lumps.castShadow = this.wood.castShadow = true;
  }
  private lump(x: number, y: number, z: number, w: number, h: number, key: number) { if (this.n >= CAP || w < .015 || h < .01) return; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, hash(key, 3) * 6.28, 0)), S.set(w * (.85 + .4 * hash(key, 5)), h, w)); this.lumps.setMatrixAt(this.n, M); this.lumps.setColorAt(this.n++, EARTH[Math.floor(hash(key, 7) * 4)]); }
  private pit(at: V3, r: number, y = .024) { if (this.nd >= HOLES || r < .03) return; this.dark.setMatrixAt(this.nd++, M.compose(P.set(at[0], at[1] + y, at[2]), Q.identity(), S.set(r, 1, r))); }
  draw(r: Recording | null, tick: number) {
    this.n = this.nd = this.nw = 0; let key: number;
    if (r) for (const d of [...holesOf(r)].slice(-16)) { // the oldest grow over, and leave the lumps to the new
      key = hash(d.at[0] * 7.3 + d.at[2], 31) * 1e5 | 0; if (tick < d.from) continue; const [x, y, z] = d.at, dug = dugAt(d, tick), gone = tick - d.end, over = gone >= 0 && (d.how === 'filled' || d.how === 'crushed') ? seg(gone, 0, d.how === 'filled' ? 40 : 14) : 0, sx = (d.to[0] - x) / d.long, sz = (d.to[2] - z) / d.long;
      this.pit(d.at, (.2 + .44 * dug) * (1 - over) * seg(tick, d.from, d.from + 20));
      // the spoil lies in a ring, higher at his back and open toward the wall
      for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283 + .2 * hash(key + i, 1), ahead = Math.cos(a) * sz + Math.sin(a) * sx, high = 1 - .6 * Math.max(0, ahead), out = .7 + .42 * hash(key + i, 2), k = seg(dug * 26, hash(key + i, 4) * 18, 8 + hash(key + i, 4) * 18); this.lump(x + Math.sin(a) * out, y, z + Math.cos(a) * out, (.12 + .13 * hash(key + i, 6)) * k, (.07 + .17 * hash(key + i, 8)) * high * k * (1 - .5 * over), key + i); }
      if (over) for (let i = 0; i < 15; i++) { const a = i * 2.4, o = .16 * Math.sqrt(i); this.lump(x + Math.sin(a) * o, y - (d.how === 'filled' ? 0 : .05), z + Math.cos(a) * o, .24 * over, (d.how === 'filled' ? .26 : .13) * over * (1 - i * .035), key + 40 + i); }
      if (d.over && tick >= d.since!) { const k = seg(tick, d.since!, d.since! + 60), shut = gone >= 0 ? seg(gone, 0, 30) : 0; this.pit(d.over, .42 * k * (1 - shut)); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, o = (.5 + .25 * hash(key + i, 21)) * (1 - .55 * shut * (i % 2)); this.lump(d.over[0] + Math.sin(a) * o, d.over[1], d.over[2] + Math.cos(a) * o, (.09 + .09 * hash(key + i, 22)) * k, (.06 + .1 * hash(key + i, 23)) * k, key + 700 + i); } }
      if (d.open >= 0 && tick >= d.open) { // two poles of the ladder stand out of the mouth until it goes
        const up = seg(tick, d.open - 1, d.open + 20) * (1 - over); if (up > 0 && this.nw < HOLES * 2 - 2) for (const o of [-.15, .15]) this.wood.setMatrixAt(this.nw++, M.compose(P.set(x - sx * .5 + sz * o, y + .02 + .2 * up, z - sz * .5 - sx * o), Q.setFromEuler(E.set(-.22 * sz, 0, .22 * sx)), S.set(.055, .72 * up, .055)));
        const far = front(d, tick), flat = d.how === 'fall' && gone > 0 ? seg(gone, 0, 50) * .55 : over * .6;
        for (let s = .95, i = 100; s < far; s += .085, i++) { const k = seg(far - s, -.05, .45), off = (hash(key + i, 9) - .5) * 2, side = off * .3, w = .15 + .14 * hash(key + i, 10), shake = far < d.long && far - s < .5 ? .02 * Math.sin(tick * .9 + i) : 0; this.lump(x + sx * s + sz * side, y + (d.to[1] - y) * s / d.long, z + sz * s - sx * side, w * k, (.09 + .1 * hash(key + i, 11)) * (1.45 - Math.abs(off)) * k * (1 - flat) + shake, key + i); }
        if (d.how === 'fall' && gone > 0) { const k = seg(gone, 0, 45); this.pit(d.to, 1.15 * k, .02); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, o = 1.1 + .35 * hash(key + i, 12); this.lump(d.to[0] + Math.sin(a) * o, d.to[1], d.to[2] + Math.cos(a) * o, (.15 + .13 * hash(key + i, 13)) * k, (.1 + .12 * hash(key + i, 14)) * k, key + 300 + i); } }
      }
    }
    for (const [m, n] of [[this.lumps, this.n], [this.dark, this.nd], [this.wood, this.nw]] as const) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  }
  dispose() { for (const m of [this.lumps, this.dark, this.wood]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } }
}
/** Puffs that belong to no event: earth that trickles off the head of the ridge, and the smoke of the props. */
export function stirs(r: Recording, tick: number, puff: (p: V3, secs: number, key: number, what: 'earth' | 'smoke') => void) {
  let key = 0; for (const d of holesOf(r)) {
    key += 500; if (d.open < 0 || tick < d.open || tick > d.end + 3 * HZ) continue;
    for (let t = Math.floor(tick / 9) * 9; t > tick - 2 * HZ && t > d.open; t -= 9) {
      const far = front(d, t), p: V3 = [d.at[0] + (d.to[0] - d.at[0]) * far / d.long, d.at[1] + (d.to[1] - d.at[1]) * far / d.long + .1, d.at[2] + (d.to[2] - d.at[2]) * far / d.long];
      if (far > .9 && far < d.long && t < d.end) puff(p, (tick - t) / HZ, key + t, 'earth'); if (d.lit >= 0 && t > d.lit && t < d.end + 40 && d.how !== 'crushed' && d.how !== 'filled') { puff(d.at, (tick - t) / HZ, key + t + 1, 'smoke'); puff(p, (tick - t) / HZ, key + t + 2, 'smoke'); }
    }
  }
}
