// What a giant does to the ground when he tears a post out of it: the crust cracks and rides up in plates round the foot, then it all flies apart,
// and the post takes a clump of soil with a few roots along with it. Everything is worked out from the moment it came out, so a seek shows the same.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { HZ, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { Clods } from './earth.ts';
import { mix, seg } from './footPoses.ts';
import { Heave, type Turf } from './heave.ts';
import { footUp, GIVES } from './uproot.ts';

type Stroke = (a: T.Vector3, b: T.Vector3, width: number, tint: string) => void;
/** Ticks until the last of it lies still. */
const SETTLES = 200, PLATES = 7, G = 9.81;
const M = new T.Matrix4(), M2 = new T.Matrix4(), P = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3(), Q = new T.Quaternion(), LOG = new T.Quaternion();
const WAS = new Float32Array(POSE), ROOT = ['#6b4a2c', '#573a22', '#7d5a38'];

export class TornEarth {
  group = new T.Group(); private clods = new Clods({ heaps: 12, clods: 420, crumbs: 420 }); private heave = new Heave(9000); private was = ''; private seen = new Map<string, Float32Array>();
  constructor() { this.group.add(this.clods.group, this.heave.mesh); }
  on(land: Turf | undefined) { if (this.heave.on(land)) this.was = '-'; }
  /** Where a log is drawn now. */
  sees(id: string, at: Float32Array) { let a = this.seen.get(id); if (!a) this.seen.set(id, a = new Float32Array(7)); a.set(at.subarray(0, 7)); }
  begin() { this.seen.clear(); }
  draw(r: Recording | null, idx: Index | null, tick: number, calm: boolean, stroke: Stroke) {
    const all = r && idx ? idx.ripped.filter(e => tick > e.tick - GIVES).slice(-6) : [];
    const state = all.map(e => e.tick + (tick < e.tick + SETTLES ? ':' + tick : '') + (this.seen.get(e.other!)?.join() ?? '')).join(';') + +calm;
    for (const e of all) if (tick >= e.tick) this.roots(e, r!, idx!, tick, stroke);
    if (state === this.was) return; this.was = state;
    this.clods.begin(); this.heave.begin();
    for (const e of all) { this.ground(e, tick, calm); if (tick >= e.tick) this.clump(e, r!, idx!, tick); }
    this.clods.end(); this.heave.end();
  }
  private ground(e: SimEvent, tick: number, calm: boolean) {
    const t = tick - e.tick, s = t / HZ, q = seg(t, -GIVES, -2), w = e.wide!, x = e.pos[0], z = e.pos[2], y = e.pos[1] - e.power! / 2 + .004, key = Math.round(x * 97 + z * 31) + e.tick;
    // it goes up in jerks, with every heave of his
    const up = .25 * seg(q, .02, .3) + .3 * seg(q, .4, .62) + .45 * seg(q, .76, 1), hi = 1.35 * w * up, lo = .42 * w * up;
    const R = [1.06, 2.35, 4.2], lift = [hi, lo, 0], deep = [.34, .26], TAU = Math.PI * 2;
    const edge = (ring: number, i: number) => (i % PLATES + .5 * (ring ? 1 : 0) + .5 * (hash(key + ring * 31, i % PLATES) - .5)) / PLATES * TAU + Math.floor(i / PLATES) * TAU;
    const spot = (a: number, o: number, k: number) => { const f = w * o * (1 + .22 * (hash(key, k) - .5) * (o > 1.2 ? 1 : .2)); return [x + Math.sin(a) * f, z + Math.cos(a) * f] as const; };
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < PLATES; i++) {
      const a = edge(ring, i), b = edge(ring, i + 1), id = key + ring * 50 + i * 7, gap = .05 / R[ring + 1] + .05 * up, rim: (readonly [number, number])[] = [], K = 4;
      for (let k = 0; k <= K; k++) { const c = mix(a + gap, b - gap, k / K); rim.push(spot(c, R[ring + 1] - .04, Math.round(c * 19) + 200 + ring * 90)); }
      for (let k = K; k >= 0; k--) { const c = mix(a + gap * 1.3, b - gap * 1.3, k / K); rim.push(spot(c, R[ring] + .05, Math.round(c * 19) + 110 + ring * 90)); }
      const mid = (a + b) / 2, sx = Math.sin(mid), sz = Math.cos(mid), own = .75 + .5 * hash(id, 1), rise = lift[ring] * own - lift[ring + 1], far = w * (R[ring + 1] - R[ring]);
      let tilt = Math.atan2(rise, far), h = lift[ring + 1], out = 0, yaw = 0;
      if (t >= 0) { // the inner plates are thrown, the outer ones fall back askew
        const vy = ring ? .5 + .6 * hash(id, 2) : 1.5 + 1.5 * hash(id, 2), v = ring ? .12 : .5 + .9 * hash(id, 3), land = 2 * vy / G + .08, n = Math.min(1, s / land), rest = (ring ? .1 : -.25) + .35 * (hash(id, 4) - .3);
        h = h * (1 - n) + vy * n * land * (1 - n) + w * .05 * n; out = v * land * n * 1.35; tilt = mix(tilt, rest - (ring ? 0 : TAU * (hash(id, 6) > .6 ? 1 : 0)), n); yaw = (hash(id, 5) - .5) * 1.1 * n;
      }
      // it turns about its outer edge, which stays where it was as long as the post is in
      const ex = x + sx * w * R[ring + 1], ez = z + sz * w * R[ring + 1], turnsAt = t >= 0 && !ring ? .5 * seg(s, 0, .1) : 0, cx = ex - sx * far * turnsAt, cz = ez - sz * far * turnsAt;
      N.set(sz, 0, -sx); M.makeTranslation(cx + sx * out, y + h + (q < .02 ? -.05 : 0), cz + sz * out).multiply(M2.makeRotationFromQuaternion(Q.setFromAxisAngle(N, tilt))).multiply(M2.makeRotationY(yaw)).multiply(M2.makeTranslation(-cx, -y, -cz));
      const bare = (px: number, pz: number) => { const o = Math.hypot(px - x, pz - z) / w; return 1.1 - .42 * (o - 1); };
      this.heave.slab(rim, y, w * deep[ring] * seg(q, 0, .2), M, bare, id);
    }
    // cracks run out beyond the plates
    for (let i = 0; i < (calm ? 4 : 8); i++) { const a = i / 8 * TAU + hash(key, 300 + i), long = w * (4.2 + 2.6 * hash(key, 310 + i)), reach = long * seg(q, .05 + .3 * hash(key, 320 + i), .95); if (reach < w * 1.3) continue;
      const line: [number, number, number][] = [], wide: number[] = []; for (let k = 0; k < 5; k++) { const o = w + (reach - w) * k / 4, c = a + .22 * (hash(key + i, 330 + k) - .5) * k; line.push([x + Math.sin(c) * o, y + .008, z + Math.cos(c) * o]); wide.push(.075 * w * q * (1 - k / 4.4)); } this.heave.rift(line, wide); }
    // loose soil under the plates, which the post pushes up before it
    if (t < 0) this.clods.heap(x, y - .03, z, w * 2.5, .03 + hi * .92, key); else this.clods.heap(x, y - .03, z, w * (2.5 + .7 * seg(s, 0, .3)), .03 + mix(hi * .92, .24 * w, seg(s, 0, .28)), key);
    // lumps lie in the cracks, and go up with the burst
    const many = calm ? 16 : 46, from = t < 0 ? 12 : many;
    for (let i = 0; i < from; i++) {
      const id = key + 400 + i * 11, a = hash(id, 1) * TAU, big = i % 5 === 0, size = w * (big ? .3 + .24 * hash(id, 2) : .1 + .16 * hash(id, 2)), o = w * (1 + .7 * hash(id, 3)), low = y + .85 * hi * (1 - .5 * (o / w - 1));
      if (t < 0) { this.clods.clod(x + Math.sin(a) * o, low + .02 * w * Math.sin(t + i) * q, z + Math.cos(a) * o, size * .8 * seg(q, .3, .7), id); continue; }
      const late = .09 * hash(id, 7), g = Math.max(0, s - late), vy = (big ? 1.5 : 2.1) + 1.9 * hash(id, 4), v = .35 + 1.5 * hash(id, 5) ** 1.4, h0 = low - y, land = (vy + Math.sqrt(vy * vy + 2 * G * h0)) / G, n = Math.min(g, land), roll = Math.min(1, Math.max(0, g - land) / .45), d = v * n + .22 * v * (1 - (1 - roll) ** 2);
      N.set(hash(id, 8) - .5, hash(id, 9) - .5, hash(id, 10) - .5).normalize(); Q.setFromAxisAngle(N, (4 + 7 * hash(id, 12)) * (n + .3 * roll));
      this.clods.clod(x + Math.sin(a) * (o + d), y + h0 + vy * n - G / 2 * n * n, z + Math.cos(a) * (o + d), size, id, Q);
    }
    // crumbs: a spray at once, then what trickles off the foot of the post as it goes up
    if (t >= 0 && !calm) for (let i = 0; i < 130; i++) {
      const id = key + 2000 + i * 7, a = hash(id, 1) * TAU, drip = i > 60, at = drip ? (3 + 62 * hash(id, 2) ** 1.3) / HZ : .07 * hash(id, 2), g = s - at; if (g < 0) continue;
      const vy = drip ? -.1 : 1.4 + 2.9 * hash(id, 4), v = drip ? .25 * hash(id, 5) : .3 + 1.9 * hash(id, 5), h0 = drip ? footUp(at * HZ) : .5 * hi, land = (vy + Math.sqrt(vy * vy + 2 * G * h0)) / G, n = Math.min(g, land), o = w * (.3 + .9 * hash(id, 3)) + v * n;
      this.clods.clod(x + Math.sin(a) * o, y + h0 + vy * n - G / 2 * n * n, z + Math.cos(a) * o, .009 + .024 * hash(id, 6) ** 2, id);
    }
  }
  private turned = new WeakMap<SimEvent, boolean>();
  /** Whether it was set in the ground with its other end. */
  private headDown(e: SimEvent, r: Recording, b: BodyMeta) {
    let is = this.turned.get(e); if (is === undefined) { is = pose(r, b.slot, e.tick - 1, frameAt(r, e.tick - 1), WAS) && A.set(0, 1, 0).applyQuaternion(Q.fromArray(WAS, 3)).y < 0; this.turned.set(e, is); } return is;
  }
  /** The foot of the post as it is drawn now, and which way is out of its end. */
  private foot(e: SimEvent, r: Recording, idx: Index, tick: number): BodyMeta | undefined {
    const a = this.seen.get(e.other!), slot = idx.slot.get(e.other!), b = slot === undefined ? undefined : r.bodies[slot]; if (!a || !b || tick >= b.died) return;
    LOG.fromArray(a, 3); if (this.headDown(e, r, b)) LOG.multiply(Q.set(1, 0, 0, 0)); P.fromArray(a).add(A.set(0, -b.dims[1] / 2, 0).applyQuaternion(LOG)); return b;
  }
  private clump(e: SimEvent, r: Recording, idx: Index, tick: number) {
    if (!this.foot(e, r, idx, tick)) return; const w = e.wide!, key = Math.round(e.pos[0] * 53) + e.tick, s = (tick - e.tick) / HZ;
    for (let i = 0; i < 38; i++) { const id = key + i * 17, a = hash(id, 1) * 6.283, under = i < 11, o = w * (under ? .75 * Math.sqrt(hash(id, 2)) : .92), h = under ? -.12 * w * hash(id, 3) : w * .75 * hash(id, 3) ** 1.5, goes = .25 + 3.4 * hash(id, 5); if (i % 3 === 1 && s > goes) continue;
      const size = w * (under ? .4 + .26 * hash(id, 4) : .2 + .24 * hash(id, 4) * (1 - h / w)); B.set(Math.cos(a) * o, h - size * .2, Math.sin(a) * o).applyQuaternion(LOG).add(P); this.clods.clod(B.x, B.y - size * .22, B.z, size, id, LOG); }
  }
  private roots(e: SimEvent, r: Recording, idx: Index, tick: number, stroke: Stroke) {
    if (!this.foot(e, r, idx, tick)) return; const w = e.wide!, key = Math.round(e.pos[0] * 71) + e.tick, s = (tick - e.tick) / HZ;
    for (let i = 0; i < 24; i++) { const id = key + i * 23, a = (i + .8 * hash(id, 1)) / 24 * 6.283 * 2, long = w * (.8 + 1.45 * hash(id, 2)) * (.55 + .45 * seg(s, 0, .2)), flat = .25 + .85 * hash(id, 3); let c = a, d = -flat * .55, o = w * .5, h = -.02;
      A.set(Math.cos(c) * o, h, Math.sin(c) * o).applyQuaternion(LOG).add(P);
      for (let k = 0; k < 5; k++) { c += .55 * (hash(id, 10 + k) - .5); d -= .22 * (.3 + hash(id, 20 + k)); const l = long / 5; o += Math.cos(d) * l; h += Math.sin(d) * l; const droop = .05 * l * k * k + .012 * k * Math.sin(s * 17 + i) * Math.exp(-2 * s);
        B.set(Math.cos(c) * o, h, Math.sin(c) * o).applyQuaternion(LOG).add(P); B.y -= droop; stroke(A, B, w * (.125 - .021 * k) * (.6 + .6 * hash(id, 4)), ROOT[i % 3]); A.copy(B); } }
  }
  dispose() { this.clods.dispose(); this.heave.dispose(); }
}
