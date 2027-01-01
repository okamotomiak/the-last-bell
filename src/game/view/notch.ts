// The cut in a timber that somebody is chopping at. It is real: wood is missing where the blows fell, a little more after each of them, until what is left
// gives way. Where the blows went is in the recording, and how deep they are by now follows from how worn the timber is, so a rewind closes the cut again.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import type { V3 } from '../../sim/model.ts';
import { cutAt, sideOf } from '../../sim/tears.ts';
import { SAMPLE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { Batch } from './batch.ts';
import { woodMaterial } from './material.ts';
import { FREE, KIND, TIMBER } from './timberSkin.ts';
import { struck } from './tornBoard.ts';

/** `at`: where along the grain, from the middle, m. `side`: from where it was struck, an angle about the grain. `over`: how far to one side of the middle, as seen from there, m. `deep`: 0 to 1 of the whole thickness. `blunt`: beaten in with a club, not hewn. */
export interface Notch { at: number; side: number; over: number; deep: number; blunt: boolean }
/** `long` along the grain, then across it: the radius twice for a log, else thickness and width. */
export interface Timber { round: boolean; long: number; thick: number; wide: number; boards: number }
/** How deep a cut can get before the rest parts. */
const MOST = .92;
const depthOf = (c: Notch, half: number) => c.deep * MOST * 2 * half;
const heightOf = (c: Notch, depth: number) => Math.min(.05 + (c.blunt ? .8 : .5) * depth, .2 + .2 * depth);
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

/** The timber in its own frame, one by one by one like the models of timberSkin.ts, so that it is put where they would be and the picture on it stays as it was. */
export function notched(t: Timber, cuts: readonly Notch[]) {
  const pos: number[] = [], nor: number[] = [], what: number[] = [], surf: number[] = [], col: number[] = [], grain = t.round ? 1 : 0, size: V3 = t.round ? [t.thick, t.long, t.thick] : [t.long, t.thick, t.wide];
  /** g along the grain, p and q across it, in the order that the sides of a timber are told in. */
  const xyz = (g: number, p: number, q: number): V3 => t.round ? [p, g, q] : [g, p, q];
  const ways = cuts.map(c => {
    let x = Math.cos(c.side), y = Math.sin(c.side), half = t.thick, across = t.thick;
    if (!t.round) { const s = struck(c.side, t.thick, t.wide); [x, y] = Math.abs(s) === 1 ? [s, 0] : [0, s / 2]; half = (Math.abs(s) === 1 ? t.thick : t.wide) / 2; across = (Math.abs(s) === 1 ? t.wide : t.thick) / 2; }
    const over = clamp(c.over, -across, across), reach = across + Math.abs(over), deep = depthOf(c, half);
    return { c, x, y, half, over, deep, /* it spreads to the sides as it gets deeper, until it goes right across */ broad: .13 + reach * 1.3 * c.deep ** .6, tall: heightOf(c, deep), cell: clamp(half * .22, .035, .14) };
  });
  /** How deep the wood is gone at a place on it. */
  const gone = (w: typeof ways[0], g: number, v: number) => {
    const u = (v - w.over) / w.broad; if (u * u >= 1) return 0; const k = Math.sqrt(1 - u * u), x = Math.abs(g - w.c.at) / (w.tall * (.45 + .55 * k) * (g > w.c.at ? .86 : 1)); if (x >= 1) return 0;
    // one flat chip beside the other, no two of the same depth
    const row = Math.floor((g - w.c.at) / (w.cell * .9) + 40.5), lane = Math.floor((v - w.over) / (w.cell * 1.7) + 40.5 + .5 * (row % 2)), chip = hash(row * 7 + lane, 11) - .5;
    return w.deep * k * clamp((w.c.blunt ? Math.sqrt(1 - x * x) : 1 - x) * (1 + (w.c.blunt ? .3 : .16) * chip) , 0, 1);
  };
  /** Where a place on the outside is by now, and how much was taken off it. */
  const carve = (g: number, p: number, q: number, low: (x: number, y: number) => number): [number, number, number] => {
    let off = 0; for (const w of ways) { const u = p * w.x + q * w.y, v = q * w.x - p * w.y, d = gone(w, g, v); if (d <= 0) continue; const to = Math.max(w.half - d, low(w.x, w.y)); if (u <= to) continue; p -= (u - to) * w.x; q -= (u - to) * w.y; off += u - to; } return [p, q, off];
  };
  type Corner = { g: number; p: number; q: number; n: V3; off: number };
  const A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3();
  const tri = (ps: Corner[], open: boolean, skin: V3, dark: number) => {
    const at = ps.map(c => xyz(c.g, c.p, c.q)); A.fromArray(at[1]).sub(N.fromArray(at[0])); B.fromArray(at[2]).sub(N); N.crossVectors(A, B); if (N.lengthSq() < 1e-13) return; N.normalize();
    const id = Math.floor(hash(Math.round(ps[0].g * 9), Math.round((ps[0].p + ps[0].q * 3) * 7)) * 60), tone = .93 + .2 * hash(Math.round(ps[0].g * 90), Math.round((ps[0].p * 3 + ps[0].q) * 70));
    at.forEach((a, i) => {
      const n = open ? N.toArray() : ps[i].n, k = open ? tone * (1 - dark * clamp(ps[i].off / (2 * Math.min(t.thick, t.wide)))) : 1;
      for (let j = 0; j < 3; j++) { pos.push(a[j] / size[j]); nor.push(n[j]); col.push(k); } what.push(...(open ? [KIND.torn, 0, id] : skin)); surf.push(1, grain, 0, 0);
    });
  };
  /** Where it has to be drawn in small steps along the grain. */
  const stations = (from: number, to: number, more: number[]) => {
    const all = [from, to, ...more]; for (const w of ways) { const n = Math.max(7, Math.min(18, Math.round(w.tall / .035))); for (let i = -n; i <= n; i++) all.push(w.c.at + w.tall * i / n); }
    return all.filter(g => g >= from - 1e-6 && g <= to + 1e-6).sort((a, b) => a - b).filter((g, i, l) => !i || g - l[i - 1] > .004);
  };
  /** One piece of wood: its outline at any place along the grain, as sides from corner to corner. */
  const rod = (gs: number[], line: (g: number) => { p: number; q: number; n: V3 }[][], low: (x: number, y: number) => number, skin: V3, sides: boolean) => {
    const rows = gs.map(g => line(g).map(side => side.map((c): Corner => { const [p, q, off] = carve(g, c.p, c.q, low); return { g, p, q, n: c.n, off }; }))), dark = ways.some(w => w.c.blunt) ? .75 : .5;
    for (let r = 0; r + 1 < rows.length; r++) rows[r].forEach((side, s) => { for (let i = 0; i + 1 < side.length; i++) {
      const a = side[i], b = side[i + 1], c = rows[r + 1][s][i + 1], d = rows[r + 1][s][i], n = t.round ? [a.n[0], a.n[2]] : [a.n[1], a.n[2]], faces = !sides || ways.some(w => n[0] * w.x + n[1] * w.y > .5);
      for (const f of (i + r) % 2 ? [[a, d, c], [a, c, b]] : [[a, d, b], [d, c, b]]) tri(t.round ? f : [f[0], f[2], f[1]], faces && f.some(x => x.off > .002), skin, dark);
    } });
    for (const [r, out] of [[0, -1], [rows.length - 1, 1]] as const) { const rim = rows[r].flat(), g = gs[r], mid: Corner = { g, p: 0, q: 0, n: xyz(out, 0, 0), off: 0 }; for (const c of rim) { mid.p += c.p / rim.length; mid.q += c.q / rim.length; } for (let i = 0; i < rim.length; i++) { const a = { ...rim[i], n: mid.n }, b = { ...rim[(i + 1) % rim.length], n: mid.n }; tri(out > 0 === t.round ? [mid, b, a] : [mid, a, b], false, skin, 0); } }
  };
  const extra: [string, Float32Array][] = [];
  if (t.round) { // as logShape in timberSkin.ts has it
    const R = t.thick, L = t.long, ys = [-.5 * L, -.5 * L + .018, -.24 * L, .03 * L, .27 * L, .5 * L - .018, .5 * L], rough = (i: number, r: number) => (i % 4 ? 1 - .065 * hash(i % 16 * 3 + 1, clamp(r, 1, 5) * 7) : 1) * (r % 6 ? 1 : .965 - .008 / R), sub = clamp(Math.round(R / .1), 3, 8);
    rod(stations(-L / 2, L / 2, ys), g => {
      let r = 0; while (r < 5 && g > ys[r + 1]) r++; const k = clamp((g - ys[r]) / (ys[r + 1] - ys[r])), at = (i: number) => { const a = (i % 16) / 16 * Math.PI * 2, w = (rough(i % 16, r) * (1 - k) + rough(i % 16, r + 1) * k) * R; return [Math.cos(a) * w, Math.sin(a) * w]; };
      return [Array.from({ length: 16 * sub + 1 }, (_, j) => { const i = Math.floor(j / sub), f = j / sub - i, [a, b] = [at(i), at(i + 1)], an = j / sub / 16 * Math.PI * 2; return { p: a[0] + (b[0] - a[0]) * f, q: a[1] + (b[1] - a[1]) * f, n: [Math.cos(an), 0, Math.sin(an)] as V3 }; })];
    }, () => -R, [KIND.log, 0, 0], false);
  } else { // and deckShape
    const { boards: n, thick, wide, long } = t, r = n > 1 ? .009 : .006;
    for (let i = 0; i < n; i++) {
      const z = (i + .5) / n - .5, short = (k: number) => n > 1 ? .03 * hash(i, k) : 0, mid = [n > 1 ? -.004 * hash(i, 2) : 0, z * wide], half = [thick / 2, wide / n / 2 - (n > 1 ? .003 : 0)], step = Math.max(.045, Math.min(thick, wide) / 16);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], sides = corners.flatMap(([a, b], k) => { const [c, d] = corners[(k + 1) % 4], flat = k % 2 ? 1 : 0, out: V3 = flat ? [0, a, 0] : [0, 0, b], next: V3 = flat ? [0, 0, d] : [0, c, 0], len = 2 * (half[flat] - r), m = Math.max(1, Math.ceil(len / step)); // k even: along p, k odd: along q
        const from = [mid[0] + a * (half[0] - (flat ? 0 : r)), mid[1] + b * (half[1] - (flat ? r : 0))], to = [mid[0] + c * (half[0] - (flat ? 0 : r)), mid[1] + d * (half[1] - (flat ? r : 0))], then = flat ? [mid[0] + c * (half[0] - r), mid[1] + d * half[1]] : [mid[0] + c * half[0], mid[1] + d * (half[1] - r)];
        return [Array.from({ length: m + 1 }, (_, j) => ({ p: from[0] + (to[0] - from[0]) * j / m, q: from[1] + (to[1] - from[1]) * j / m, n: out })), [{ p: to[0], q: to[1], n: out }, { p: then[0], q: then[1], n: next }]]; });
      rod(stations(-long / 2 + short(4), long / 2 - short(9), []), () => sides, (x, y) => mid[0] * x + mid[1] * y - Math.abs(x) * half[0] - Math.abs(y) * half[1], [KIND.board, z, i + (n > 1 ? 0 : FREE)], true);
    }
    if (n > 1) extra.push(...nails());
  }
  const g = new T.BufferGeometry(), count = pos.length / 3, lists: Record<string, [number[], number]> = { position: [pos, 3], normal: [nor, 3], aOff: [new Array<number>(pos.length).fill(0), 3], aWood: [what, 3], aS: [surf, 4], aCol: [col, 3], uv: [new Array<number>(count * 2).fill(0), 2] };
  for (const [k, [a, n]] of Object.entries(lists)) { const b = extra.find(e => e[0] === k)?.[1], all = new Float32Array(a.length + (b?.length ?? 0)); all.set(a); if (b) all.set(b, a.length); g.setAttribute(k, new T.BufferAttribute(all, n)); }
  const total = g.getAttribute('position').count; g.setIndex(Array.from({ length: total }, (_, i) => i)); g.addGroup(0, total, 0); return g;
}
let iron: [string, Float32Array][] | undefined;
/** The nails of a deck, out of its model. */
function nails() {
  if (iron) return iron; const g = TIMBER.body_deck(), flat = g.toNonIndexed(), s = flat.getAttribute('aS'), on: number[] = []; for (let i = 0; i < s.count; i++) if (s.getX(i) === 3) on.push(i);
  return iron = Object.entries(flat.attributes).map(([k, a]) => [k, new Float32Array(on.flatMap(i => Array.from({ length: a.itemSize }, (_, j) => a.getComponent(i, j))))]);
}

/** The blows a timber has had, and how worn it was before the first. */
interface Blow { tick: number; pos: V3; heavy: boolean; from: number }
const known = new WeakMap<Recording, { n: number; of: Map<number, Blow[]> }>(), START = new Float32Array(POSE);
function blowsOn(r: Recording, idx: Index, slot: number) {
  const all = idx.exchanges; let k = known.get(r); if (!k || k.n > all.length) known.set(r, k = { n: 0, of: new Map() });
  for (; k.n < all.length; k.n++) { const e = all[k.n]; if (e.result !== 'chop') continue; const by = r.bodies[e.from], l = k.of.get(e.to), b = { tick: e.tick, pos: e.pos, from: e.from, heavy: !!by && by.dims[0] > .4 }; if (l) l.push(b); else k.of.set(e.to, [b]); }
  return k.of.get(slot);
}
/** No more cuts than this in one timber. Whoever strikes elsewhere widens the nearest. */
const CUTS = 4, V = new T.Vector3(), Q = new T.Quaternion(), P = new T.Vector3();
/** What a broken half still has of the cuts in the whole. The one it parted at is its torn end now. */
const halves = new WeakMap<BodyMeta, Notch[]>();
function inherited(r: Recording, idx: Index, b: BodyMeta): Notch[] {
  const done = halves.get(b); if (done) return done; const p = b.parent ? r.bodies.find(o => o?.id === b.parent) : undefined, tag = b.id.slice(-1), ax = b.kind === 'log' ? 1 : 0;
  let list: Notch[] = []; if (p && p.kind === b.kind && (tag === 'a' || tag === 'b') && p.dims.every((d, i) => i === ax || Math.abs(d - b.dims[i]) < .001)) {
    const last = Math.max(p.born, p.died - 1), L = b.dims[ax], mid = (tag === 'a' ? -1 : 1) * (p.dims[ax] - L) / 2; if (!Number.isFinite(last) || !pose(r, p.slot, last, frameAt(r, last), START)) return [];
    list = cutsIn(r, idx, p, last, 1 - START[9]).map(c => ({ ...c, at: c.at - mid })).filter(c => Math.abs(c.at) < L / 2 && (tag === 'a' ? L / 2 - c.at : c.at + L / 2) > .3);
  }
  halves.set(b, list); return list;
}
const STRIKER = new Float32Array(POSE);
/** A round post records a blow on the centre line. Recover the face from the
 * attacker's approach at impact, in the timber's own frame so the cut can turn
 * with it. A recorded surface hit already has a side. */
function logFace(r: Recording, hit: Blow, inverse: T.Quaternion) {
  if (!pose(r, hit.from, hit.tick, frameAt(r, hit.tick), STRIKER)) return;
  V.fromArray(STRIKER).sub(P.fromArray(hit.pos));
  const dy = V.y;
  V.y = 0; V.applyQuaternion(inverse);
  if (Math.hypot(V.x, V.z) < .1) V.add(P.set(0, dy, 0).applyQuaternion(inverse));
  return sideOf(V.toArray(), 1);
}
/** The cuts in a timber at a tick. `worn`: 0 to 1 by now. */
export function cutsIn(r: Recording, idx: Index, b: BodyMeta, tick: number, worn: number): Notch[] {
  const old = inherited(r, idx, b), fresh = hewn(r, idx, b, tick, worn); if (!old.length) return fresh;
  // whoever goes on at an old cut goes on from as deep as it was
  const list = old.map(c => ({ ...c })); for (const c of fresh) { const o = list.find(o => Math.abs(o.at - c.at) + Math.abs(o.over - c.over) * .6 + (1 - Math.cos(o.side - c.side)) * .5 < .5); if (o) o.deep += (1 - o.deep) * c.deep; else list.push(c); } return list;
}
function hewn(r: Recording, idx: Index, b: BodyMeta, tick: number, worn: number): Notch[] {
  const blows = blowsOn(r, idx, b.slot); if (!blows || blows[0].tick > tick) return [];
  const whole = Math.max(b.born, blows[0].tick - 2 * SAMPLE); // the recording keeps every few ticks, and the first blow shows in the one before it
  const before = pose(r, b.slot, whole, frameAt(r, whole), START) ? 1 - START[9] : 0, by = clamp((worn - before) / Math.max(.01, 1 - before)); if (by <= .01) return [];
  const log = b.kind === 'log', ax = log ? 1 : 0, L = b.dims[ax], list: (Notch & { blows: number })[] = []; let sum = 0;
  for (const hit of blows) {
    if (hit.tick > tick) break; const k = hit.heavy ? 4 : 1; sum += k;
    if (!pose(r, b.slot, hit.tick, frameAt(r, hit.tick), START)) continue;
    V.fromArray(hit.pos).sub(P.set(START[0], START[1], START[2])).applyQuaternion(Q.set(START[3], START[4], START[5], START[6]).invert()); const spot = V.toArray() as V3, side = sideOf(spot, ax) ?? (log ? logFace(r, hit, Q) : undefined) ?? 0, at = cutAt(L, spot[ax], 'axe', .5) ?? clamp(spot[ax], -L * .3, L * .3);
    let over = 0; if (!log) { const s = struck(side, b.dims[1], b.dims[2]); over = Math.abs(s) === 1 ? spot[2] * s : -spot[1] * s / 2; }
    const gap = (n: Notch) => Math.abs(n.at - at) + Math.abs(n.over - over) * .6 + (1 - Math.cos(n.side - side)) * .5, near = list.reduce<(typeof list)[0] | null>((a, n) => (!a || gap(n) < gap(a) ? n : a), null);
    if (near && (gap(near) < .5 || list.length >= CUTS)) { near.blows += k; continue; } list.push({ at, side, over, deep: 0, blunt: hit.heavy, blows: k });
  }
  const faced = list.some(a => list.some(n => Math.cos(a.side - n.side) < .3)); return list.map(({ blows: n, ...c }) => ({ ...c, deep: by * (faced ? n / sum : Math.sqrt(n / sum)) }));
}

/** Space for an edge or knuckles inside a cut. The shoulder of a broad
 * weapon meets the lips of the notch sooner than a narrow axe bit. */
export function roomInCut(cuts: readonly Notch[], radius: number, along: number, side: number, halfTool: number) {
  let room = 0;
  for (const c of cuts) {
    const face = Math.cos(c.side - side);
    if (face <= 0) continue;
    const depth = depthOf(c, radius);
    const u = (Math.abs(along - c.at) + halfTool) / heightOf(c, depth);
    if (u >= 1) continue;
    room = Math.max(room, face * depth * (c.blunt ? Math.sqrt(1 - u * u) : 1 - u));
  }
  return room;
}

/** A cut is made anew when it got this much deeper, as a share of the whole. */
const STEP = .025;
interface Held { key: string; batch: Batch; used: boolean }
/** Every timber somebody is at has a shape of its own. */
export class Notches {
  private held = new Map<string, Held>(); private group: T.Group; private gone: (b: Batch) => void; private skin?: T.MeshStandardMaterial;
  constructor(group: T.Group, gone: (b: Batch) => void = () => {}) { this.group = group; this.gone = gone; }
  begin() { for (const h of this.held.values()) { h.batch.begin(); h.used = false; } }
  /** What to draw instead of the whole timber, or nothing if nobody has cut into it. `long`: what is left of its length between broken ends, `from`: how far the middle of that is from the middle of it all. */
  of(r: Recording, idx: Index, b: BodyMeta, tick: number, worn: number, long: number, from = 0): Batch | undefined {
    if (worn <= .01 && !b.parent || b.frame) return; const cuts = cutsIn(r, idx, b, tick, worn).map(c => ({ ...c, at: clamp(c.at - from, -long / 2, long / 2), deep: Math.max(STEP, Math.round(c.deep / STEP) * STEP) })); if (!cuts.length) return;
    const key = `${long.toFixed(2)} ${cuts.map(c => `${c.at.toFixed(2)} ${c.side.toFixed(2)} ${c.over.toFixed(2)} ${c.deep.toFixed(3)} ${c.blunt}`)}`; let h = this.held.get(b.id);
    if (!h) { this.held.set(b.id, h = { key: '', batch: new Batch(new T.BufferGeometry(), { cap: 1 }), used: true }); h.batch.whole = true; h.batch.begin(); this.group.add(h.batch.mesh); }
    if (h.key !== key) { const log = b.kind === 'log'; h.key = key; h.batch.install({ geometry: notched({ round: log, long, thick: log ? b.dims[0] : b.dims[1], wide: log ? b.dims[0] : b.dims[2], boards: !log && b.dims[2] > .7 ? 4 : 1 }, cuts), materials: [this.skin ??= woodMaterial('chopped timber')] }, true); }
    h.used = true; return h.batch;
  }
  end() { for (const [id, h] of this.held) if (h.used) h.batch.end(); else { this.gone(h.batch); this.group.remove(h.batch.mesh); h.batch.dispose(); this.held.delete(id); } }
  dispose() { for (const h of this.held.values()) h.batch.dispose(); this.held.clear(); this.skin?.dispose(); this.skin = undefined; }
}
