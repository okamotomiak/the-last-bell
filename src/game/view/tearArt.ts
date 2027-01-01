// The ends of broken timber, by what broke it: see sim/tears.ts. A cap stands on the shortened timber, grows along y and reaches y = 1 at the
// break. Whatever struck it came from +x. The cap of the upper half is made as the lower one's counterpart, so that hewn and torn halves fit together.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import type { How, Tear } from '../../sim/tears.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import { Batch, pen } from './batch.ts';
import { woodMaterial } from './material.ts';
import { Kit, type Put } from './shapes.ts';
import { placed } from './timberSkin.ts';
import { reachOf, struck, tornBoard } from './tornBoard.ts';

type Section = 'round' | 'flat';
const PI2 = Math.PI * 2, clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const FRESH = '#e8c58f', PALE = '#d6aa6c', DEEP = '#a8763f', BRUISED = '#8a6238';

/** Rim of a timber's cross section at `a` round the grain: a round one of radius 1, or a board one thick (x) and one wide (z). */
const rim = (s: Section, a: number, k = 1): [number, number] => {
  const x = Math.cos(a), z = Math.sin(a); if (s === 'round') return [x * 0.97 * k, z * 0.97 * k];
  const m = 0.5 / Math.max(Math.abs(x), Math.abs(z)); return [x * m * k, z * m * k];
};
/** Corners of a board count, so the rim is walked in steps that meet them. */
const STEPS = { round: 14, flat: 16 };
/** -1 to 1 across the timber, from the far side to the one that was struck. */
const across = (s: Section, x: number) => s === 'round' ? x : x * 2;

/** A solid stump with a top of any height: `high` gives it over the cross section, `slim` draws it in. */
function stump(k: Kit, s: Section, high: (x: number, z: number, rho: number) => number, slim: (y: number) => number, top: (x: number, z: number, i: number, ring: number) => string, side: Put, rings = 3) {
  const n = STEPS[s], at = (i: number, r: number) => { const a = (i % n) / n * PI2, [x, z] = rim(s, a, r / rings), y = Math.max(0.02, high(x, z, r / rings)), w = slim(y); return [x * w, y, z * w]; };
  for (let i = 0; i < n; i++) {
    const a = at(i, rings), b = at(i + 1, rings), [ax, az] = rim(s, i / n * PI2), [bx, bz] = rim(s, (i + 1) / n * PI2), A = [ax, -0.04, az], B = [bx, -0.04, bz];
    k.raw([A, a, b, A, b, B], side);
    for (let r = 0; r < rings; r++) {
      const p = at(i, r), q = at(i, r + 1), t = at(i + 1, r + 1), u = at(i + 1, r), put: Put = { s: 'wood', c: top((q[0] + t[0]) / 2, (q[2] + t[2]) / 2, i, r) };
      k.raw([p, t, q], put); if (r) k.raw([p, u, t], put);
    }
  }
}
/** Splinters standing side by side over the whole cross section, each a tapering sliver as high as `high` says and leaning as `lean` says. */
function brush(k: Kit, s: Section, seed: number, high: (x: number, z: number, i: number) => number, lean: (x: number, z: number, i: number) => [number, number], colors: string[], blunt: number) {
  const cells: [number, number, number, number, boolean][] = [];
  if (s === 'round') for (const [r, n, w] of [[0, 1, 0.27], [0.36, 6, 0.21], [0.64, 10, 0.2], [0.87, 16, 0.18]] as const) for (let i = 0; i < n; i++) { const a = (i + 0.5 * hash(n, seed)) / n * PI2; cells.push([Math.cos(a) * r, Math.sin(a) * r, w, w, r > 0.7]); }
  else for (let i = 0; i < 3; i++) for (let j = 0; j < 14; j++) cells.push([(i - 1) / 3, (j + 0.5) / 14 - 0.5, 0.17, 0.0357, i !== 1]);
  cells.forEach(([x, z, w, d, outer], i) => {
    const h = high(x, z, i), [lx, lz] = lean(x, z, i), turn = s === 'round' ? Math.atan2(z, x) : 0, c = Math.cos(turn), n = Math.sin(turn), skew = (hash(seed + 5, i) - 0.5) * 1.2;
    const p = (u: number, v: number, y: number, t: number) => { const a = u * w * t, b = v * d * t + skew * d * (1 - t); return [x + c * a - n * b + lx * y * y, y * h, z + n * a + c * b + lz * y * y]; };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], mid = 0.45 + 0.25 * hash(seed + 1, i), wide = 0.72 + 0.2 * hash(seed + 2, i);
    for (let e = 0; e < 4; e++) {
      const a = corners[e], b = corners[(e + 1) % 4], bark = outer && (s === 'flat' ? Math.sign(x) === a[0] && a[0] === b[0] : a[0] === 1 && b[0] === 1), put: Put = bark ? { s: 'wood', c: '#ffffff', tint: true } : { s: 'wood', c: colors[(i + e) % colors.length] };
      const lo = p(a[0], a[1], -0.04 / h, 1), lp = p(b[0], b[1], -0.04 / h, 1), m = p(a[0], a[1], mid, wide), mp = p(b[0], b[1], mid, wide), t = p(a[0], a[1], 1 - 0.12 * hash(seed + 3, i * 4 + e), blunt), tp = p(b[0], b[1], 1 - 0.12 * hash(seed + 3, i * 4 + (e + 1) % 4), blunt);
      k.raw([lo, m, mp, lo, mp, lp], put); k.raw([m, t, tp, m, tp, mp], put);
    }
    k.raw([[0, 2], [0, 1]].flatMap(([a, b]) => { const f = (q: number) => p(corners[q][0], corners[q][1], 1 - 0.12 * hash(seed + 3, i * 4 + q), blunt); return a === 0 && b === 2 ? [f(0), f(3), f(2)] : [f(0), f(2), f(1)]; }), { s: 'wood', c: colors[i % colors.length] });
  });
}

const SIDE: Put = { s: 'wood', c: '#ffffff', tint: true };
/** The upper cap is turned over to stand against the lower one, which swaps its z: see seat(). */
const SHAPE: Record<How, (s: Section, upper: boolean) => T.BufferGeometry> = {
  // Hewn from one side in a few clean strokes, and the last fibres on the far side torn when it fell.
  axe: (s, upper) => {
    const k = new Kit(), flip = upper ? -1 : 1, far = -0.62;
    const facet = (x: number, z: number) => { const u = across(s, x), v = across(s, z) * flip, stroke = Math.floor((v + 1) * 1.6 + 0.35 * (upper ? 1 : 0)); return clamp(0.05 + (1 - u) * 0.5 + 0.16 * (hash(stroke, upper ? 3 : 7) - 0.5) + 0.07 * v * (stroke % 2 ? 1 : -1)); };
    stump(k, s, (x, z, rho) => across(s, x) < far && rho > 0.3 ? 0.8 + 0.2 * hash(Math.round(x * 90), Math.round(z * 90) + (upper ? 9 : 0)) : Math.min(0.88, facet(x, z)), () => 1,
      (x, z, i, r) => across(s, x) < far ? DEEP : Math.floor((across(s, z) * flip + 1) * 1.6 + 0.35 * (upper ? 1 : 0)) % 2 ? PALE : FRESH, SIDE, 4);
    return k.done();
  },
  // Torn along the grain: long on one half where it is short on the other.
  bend: (s, upper) => {
    const k = new Kit(), way = upper ? -1 : 1;
    brush(k, s, upper ? 31 : 11, (x, z, i) => { const u = across(s, x) * 0.72 + across(s, z) * way * 0.5, low = 0.16 + 0.6 * ease(-0.75, 0.75, -u); return clamp((upper ? 0.92 - low : low) + (hash(i, upper ? 17 : 13) > 0.72 ? 0.34 : 0.4 * (hash(i, upper ? 29 : 23) - 0.62))) * 0.94 + 0.06; },
      (x, z, i) => [(hash(i, 3) - 0.5) * 0.16, (hash(i, 4) - 0.5) * 0.16], [FRESH, PALE, FRESH, DEEP], 0.16);
    return k.done();
  },
  // Eaten away by fire to a blunt, cracked cone.
  fire: (s, upper) => {
    const k = new Kit(), seed = upper ? 5 : 2, coal = ['#1d1916', '#2a2521', '#151210', '#38312b'];
    stump(k, s, (x, z, rho) => clamp((0.96 - 0.5 * rho ** 1.6) * (0.68 + 0.34 * hash(Math.round(x * 40) + seed, Math.round(z * 40)))), y => 1 - 0.34 * y,
      (_, __, i, r) => coal[(i * 3 + r * 5) % 4], { s: 'wood', c: '#26201b' }, 4);
    return k.done();
  },
  // Beaten flat: short, blunt fibres spread like a worn brush, and least of them where the blow landed.
  crush: (s, upper) => {
    const k = new Kit(), seed = upper ? 47 : 53, wide = s === 'round' ? 0.5 : 0.42;
    brush(k, s, seed, (x, _, i) => 0.3 + 0.36 * (1 - across(s, x)) / 2 + 0.34 * hash(i, seed), (x, z, i) => [x * wide * (0.5 + hash(i, 6)) - 0.12 * (s === 'round' ? 1 : 0.5), z * wide * (s === 'round' ? 0.6 + hash(i, 7) : 0.35 * hash(i, 7))], [PALE, BRUISED, DEEP, PALE, BRUISED], 0.62);
    return k.done();
  },
};
/** The wood of timberSkin.ts, its maps laid on in metres. What was inside until now is lighter than any face that has seen the weather. */
function dress(g: T.BufferGeometry, s: Section) {
  const surf = g.getAttribute('aS'), color = g.getAttribute('aCol'), n = surf.count, what = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const outside = surf.getZ(i) > 0; what.set([outside && s === 'round' ? 0 : 1, 0, 0], i * 3); surf.setZ(i, 0); surf.setX(i, S_WOOD);
    if (!outside) color.setXYZ(i, color.getX(i) * NEW[0], color.getY(i) * NEW[1], color.getZ(i) * NEW[2]);
  }
  g.setAttribute('aWood', new T.BufferAttribute(what, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}
const NEW = [2.35, 2.85, 4.3], S_WOOD = 1;
/** How long each cap is: times the radius of a log. For boards see reachOf(). */
const REACH: Record<How, number> = { axe: 1.5, bend: 3.1, fire: 1.9, crush: 1.25 };
/** Seconds in which a burnt end goes on glowing. */
const EMBERS = 14;
const ACROSS = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI), TURN = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), M = new T.Matrix4();

export class TearArt {
  private caps = new Map<string, Batch>(); private group: T.Group; private skin?: T.MeshStandardMaterial;
  constructor(group: T.Group) { this.group = group; }
  begin() { for (const b of this.caps.values()) b.begin(); }
  end() { for (const b of this.caps.values()) b.end(); }
  dispose() { for (const b of this.caps.values()) b.dispose(); this.caps.clear(); this.skin?.dispose(); this.skin = undefined; }
  /** How much of end k its cap takes the place of. Nothing where the end is whole, undefined where nobody knows what broke it. */
  reach(b: BodyMeta, k: number): number | undefined {
    if (!b.cut[k]) return 0; const t = b.ends?.[k]; if (!t) return;
    const log = b.kind === 'log', L = b.dims[log ? 1 : 0];
    return Math.min(log ? REACH[t.how] * b.dims[0] : reachOf(t.how, Math.min(b.dims[1], b.dims[2])), L * (b.cut[0] && b.cut[1] ? 0.36 : 0.45));
  }
  /** How dark the fire that ate through one of its ends has left the rest of a timber. */
  soot(b: BodyMeta) { return b.ends?.some((t, k) => t?.how === 'fire' && b.cut[k]) ? 0.82 : 0; }
  /** One for each section, end and side: a battle breaks few sorts of timber, and each of them often. */
  private board(b: BodyMeta, k: number, t: Tear) {
    const [, thick, wide] = b.dims, from = struck(t.side, thick, wide), key = `${t.how} ${k} ${from} ${thick.toFixed(2)} ${wide.toFixed(2)}`; let batch = this.caps.get(key);
    if (!batch) { this.caps.set(key, batch = new Batch(tornBoard({ how: t.how, high: !!k, thick, wide, boards: wide > .7 ? 4 : 1, from }), { cap: 4, mat: this.wood() })); batch.begin(); this.group.add(batch.mesh); }
    return batch;
  }
  private wood() { if (!this.skin) { this.skin = woodMaterial('broken timber'); this.skin.flatShading = true; } return this.skin; }
  /** Puts the cap on end k, in the colour the pen has for the outside of the timber. `p` and `q` are where the whole body is. */
  put(b: BodyMeta, k: number, t: Tear, p: T.Vector3, q: T.Quaternion, reach: number, seconds: number, /** what the cap on the other end takes */ rest = 0) {
    const log = b.kind === 'log', ax = log ? 1 : 0, L = b.dims[ax], { wear, scorch, fire, bite } = pen;
    if (t.how === 'fire') { pen.scorch = Math.max(pen.scorch, 0.9); pen.fire = Math.max(fire, 0.11 * Math.max(0, 1 - seconds / EMBERS) ** 1.5); }
    P.set(0, 0, 0).setComponent(ax, (k ? 1 : -1) * (L / 2 - reach)).applyQuaternion(q).add(p);
    if (!log) { pen.bite = placed((k ? 1 : -1) * (L - reach - rest) / 2); this.board(b, k, t).put(M.compose(P, q, S.set(reach, 1, 1))); }
    else {
      const section = b.frame ? 'flat' : 'round', key = `${t.how}${section}${k ? 'a' : 'b'}`, side = b.frame ? Math.cos(t.side) < 0 ? Math.PI : 0 : t.side, w = b.frame ? b.dims[0] * 1.72 : b.dims[0]; let batch = this.caps.get(key);
      if (!batch) { this.caps.set(key, batch = new Batch(dress(SHAPE[t.how](section, !k), section), { cap: 16, mat: this.wood() })); batch.begin(); this.group.add(batch.mesh); }
      Q.copy(q); if (!k) Q.multiply(ACROSS); Q.multiply(TURN.setFromAxisAngle(Y, k ? -side : side)); pen.bite = -99; pen.wear = 0; batch.put(M.compose(P, Q, S.set(w, reach, w)));
    }
    pen.wear = wear; pen.scorch = scorch; pen.fire = fire; pen.bite = bite;
  }
}
