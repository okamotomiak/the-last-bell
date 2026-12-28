// A bear with something missing. The model is cut at the elbow, the knee or the neck, and both sides of the cut
// get a ragged end of flesh with the bone in it. Each cut is made once for every model. The piece that came off
// is baked once, as it was at that moment, and then only moved.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { HZ } from '../../sim/tune.ts';
import type { Recording } from '../recording.ts';
import type { AnimalModel, Body } from './beastRig.ts';
import { PARTS } from './creatureLimbs.ts';
import { partHeight, tossed, type Fate } from './gore.ts';

const { smoothstep: s } = T.MathUtils;
/** The joints that go with each part, of a bear, an eagle (they end in _L and _R), a wyvern and a harpy. The arms of a flyer are its wings. */
const side = (s: string) => [new RegExp(`^(fore|paw|toes|arm|f\\d[a-d]|thumb|wing[A-D])${s}$|^(humerus|forearm|tertial|hand|sec\\d|prim\\d(_tip)?)_${s}$`), new RegExp(`^(shin|hock|pad|foot|toe\\d)${s}$|^(shin|foot|toes|hallux)_${s}$`)], [LA, LL] = side('L'), [RA, RL] = side('R');
const GOES: Record<string, RegExp> = { armL: LA, armR: RA, legL: LL, legR: RL, head: /^(head|jaw|ear[LR])$/ };
/** A dwarf's joints hang from these, whatever they are called: his beard goes with his head, and what is in his hand with that. */
const ROOTS: Record<string, string> = { armL: 'foreL', armR: 'foreR', legL: 'shinL', legR: 'shinR', head: 'head' };
/** Whether a joint goes with a part. */
function belongs({ joints, parents }: Body['userData'], part: string, j: number) {
  if (!joints.includes('beard1')) return GOES[part].test(joints[j]); for (let i = j; i >= 0; i = parents[i]) if (joints[i] === ROOTS[part]) return true; return false;
}
const RIM = new T.Color('#2a0a08'), FLESH = new T.Color('#6d1613'), RAW = new T.Color('#8f2a22'), BONE = new T.Color('#d9cba6');
export const raw = { live: new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: T.DoubleSide, flatShading: true }), foul: new T.MeshStandardMaterial({ vertexColors: true, color: '#5d5148', roughness: .5, side: T.DoubleSide, flatShading: true }), /** with the gore turned off: closed, nothing raw to see */ plain: new T.MeshStandardMaterial({ color: '#2b211b', roughness: 1, side: T.DoubleSide, flatShading: true }) };

interface End { /** the middle of the raw end in the model at rest, and the joint it belongs to */ at: T.Vector3; joint: number }
export interface Cut { body: T.BufferGeometry; cap: T.BufferGeometry; userData: Body['userData']; /** one for each missing part, in the order of PARTS */ ends: (End | undefined)[] }
/** Cut through over the belt: everything that hangs from the spine is the upper half. */
const WAIST = 6, /** a hand over the belt, which has a lid of its own, and no farther out than his trunk: the hoses to his axes part unseen */ OVER = .8, WIDE = .23;
export interface Half { body: T.BufferGeometry; cap: T.BufferGeometry; end: End }
interface Piece { geometry: T.BufferGeometry; cap: T.BufferGeometry; end: End }

const V = () => new T.Vector3(), a = V(), b = V(), n = V();
/** Which part each corner belongs to: 0 for the trunk, or one more than its place in PARTS. */
const owners = new WeakMap<T.BufferGeometry, { corner: Uint8Array; weld: Int32Array }>();
function owned(base: Body) {
  let o = owners.get(base.geometry); if (o) return o;
  const { position, skinIndex, skinWeight } = base.geometry.attributes, of = base.userData.joints.map((_, j) => PARTS.findIndex(p => belongs(base.userData, p, j)) + 1), corner = new Uint8Array(position.count), weld = new Int32Array(position.count), seen = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const sum = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 4; k++) sum[of[skinIndex.getComponent(i, k)]] += skinWeight.getComponent(i, k);
    corner[i] = sum.findIndex((v, j) => j > 0 && v > .5) + 1 ? sum.findIndex((v, j) => j > 0 && v > .5) : 0;
    const key = `${Math.round(position.getX(i) * 2000)},${Math.round(position.getY(i) * 2000)},${Math.round(position.getZ(i) * 2000)}`, first = seen.get(key); weld[i] = first ?? i; if (first === undefined) seen.set(key, i);
  }
  owners.set(base.geometry, o = { corner, weld }); return o;
}
const triangles = (g: T.BufferGeometry) => g.index!.count / 3;
/** The part a triangle goes with: the one that has most of its corners. */
const goes = (g: T.BufferGeometry, corner: Uint8Array, t: number) => { const i = g.index!, x = corner[i.getX(t * 3)], y = corner[i.getX(t * 3 + 1)], z = corner[i.getX(t * 3 + 2)]; return x && (x === y || x === z) ? x : y && y === z ? y : 0; };
/** Shares every corner with the whole model and draws only some of its triangles. */
function some(g: T.BufferGeometry, keep: (part: number) => boolean, corner: Uint8Array) {
  const out = new T.BufferGeometry(), index: number[] = []; for (const k of Object.keys(g.attributes)) out.setAttribute(k, g.attributes[k]);
  for (let t = 0; t < triangles(g); t++) if (keep(goes(g, corner, t))) index.push(g.index!.getX(t * 3), g.index!.getX(t * 3 + 1), g.index!.getX(t * 3 + 2));
  out.setIndex(index); out.boundingSphere = new T.Sphere(new T.Vector3(0, .5, 0), 3); return out;
}
/** The raw end where `part` was cut off, for the side that stays or, turned round, for the side that goes. */
function capped(base: Body, part: number, loose: boolean, to: { p: number[]; c: number[]; i: number[]; w: number[] }, corner = owned(base).corner): End {
  const g = base.geometry, { weld } = owned(base), { position, skinIndex, skinWeight } = g.attributes, mine = new Set<string>(), edges: [number, number][] = [], key = (x: number, y: number) => { const p = weld[x], q = weld[y]; return p < q ? `${p},${q}` : `${q},${p}`; };
  const each = (own: boolean, f: (x: number, y: number) => void) => { for (let t = 0; t < triangles(g); t++) if ((goes(g, corner, t) === part) === own) for (let k = 0; k < 3; k++) f(g.index!.getX(t * 3 + k), g.index!.getX(t * 3 + (k + 1) % 3)); };
  each(true, (x, y) => mine.add(key(x, y))); const done = new Set<string>(); each(false, (x, y) => { const k = key(x, y); if (mine.has(k) && !done.has(k)) { done.add(k); if (part !== WAIST || Math.abs(position.getX(x)) < WIDE && Math.abs(position.getX(y)) < WIDE) edges.push([x, y]); } });
  const { joints, rest } = base.userData, id = part === WAIST ? joints.indexOf('spine') : joints.findIndex((_, j) => belongs(base.userData, PARTS[part - 1], j)), from = base.userData.parents[id], tip = part === 5 ? base.userData.muzzle : -1;
  const at = V(), used = new Set(edges.flat()); for (const i of used) at.add(a.fromBufferAttribute(position as T.BufferAttribute, i)); at.divideScalar(used.size || 1);
  // Out of the wound, along the bone.
  n.fromArray(rest, id * 3); if (tip >= 0) n.fromBufferAttribute(position as T.BufferAttribute, tip); n.sub(b.fromArray(rest, from * 3)).normalize(); if (loose) n.negate();
  const sum = new Map<number, number>(); for (const i of used) for (let k = 0; k < 4; k++) sum.set(skinIndex.getComponent(i, k), (sum.get(skinIndex.getComponent(i, k)) ?? 0) + skinWeight.getComponent(i, k));
  const heavy = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4), all = heavy.reduce((v, x) => v + x[1], 0) || 1;
  const push = (p: T.Vector3, c: T.Color, i: number) => { to.p.push(p.x, p.y, p.z); to.c.push(c.r, c.g, c.b); for (let k = 0; k < 4; k++) { to.i.push(i < 0 ? heavy[k]?.[0] ?? 0 : skinIndex.getComponent(i, k)); to.w.push(i < 0 ? (heavy[k]?.[1] ?? 0) / all : skinWeight.getComponent(i, k)); } };
  const ring = (i: number, k: number, out: T.Vector3) => { const h = weld[i] * 7 + part; return out.fromBufferAttribute(position as T.BufferAttribute, i).lerp(at, k * (.8 + .4 * hash(h, 1))).addScaledVector(n, (hash(h, 2) - .35) * .07); };
  const middle = V().copy(at).addScaledVector(n, .015), p = V(), q = V(), p1 = V(), q1 = V();
  for (const [x, y] of edges) {
    p.fromBufferAttribute(position as T.BufferAttribute, x); q.fromBufferAttribute(position as T.BufferAttribute, y); ring(x, .3, p1); ring(y, .3, q1); const flesh = hash(weld[x], 5) < .5 ? FLESH : RAW;
    push(p, RIM, x); push(q, RIM, y); push(q1, flesh, y); push(p, RIM, x); push(q1, flesh, y); push(p1, flesh, x);
    push(p1, flesh, x); push(q1, flesh, y); push(middle, FLESH, -1);
  }
  // The bone, snapped off short: five uneven sides to a point.
  const thick = part >= 5 ? .06 : .042, side = V().set(1, 0, 0).addScaledVector(n, -n.x).normalize(), up = V().crossVectors(n, side);
  const stub = (k: number, high: number, out: T.Vector3) => out.copy(at).addScaledVector(side, Math.cos(k * 1.2566) * thick).addScaledVector(up, Math.sin(k * 1.2566) * thick).addScaledVector(n, high ? .05 + .05 * hash(k % 5, part) : -.03), top = V().copy(at).addScaledVector(n, .045);
  for (let k = 0; k < 5; k++) { stub(k, 0, p); stub(k + 1, 0, q); stub(k, 1, p1); stub(k + 1, 1, q1); for (const v of [p, q, q1, p, q1, p1]) push(v, BONE, -1); push(p1, BONE, -1); push(q1, BONE, -1); push(top, RAW, -1); }
  return { at, joint: heavy[0]?.[0] ?? from };
}
const sheet = () => ({ p: [] as number[], c: [] as number[], i: [] as number[], w: [] as number[] });
function solid(v: ReturnType<typeof sheet>) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(v.c, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(v.i, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(v.w, 4));
  g.computeVertexNormals(); g.boundingSphere = new T.Sphere(new T.Vector3(0, .5, 0), 3); return g;
}
/** Everything made for one model, kept as long as it is. */
export class Cuts {
  private bodies = new Map<number, Cut>(); private pieces = new Map<number, Piece>();
  private base: Body;
  constructor(base: Body) { this.base = base; }
  without(mask: number): Cut {
    let c = this.bodies.get(mask); if (c) return c;
    const { corner } = owned(this.base), to = sheet(), gone = (part: number) => part > 0 && !!(mask >> part - 1 & 1), { userData } = this.base;
    c = { ends: PARTS.map((_, i) => mask >> i & 1 ? capped(this.base, i + 1, false, to) : undefined), body: some(this.base.geometry, p => !gone(p), corner), cap: solid(to), userData: { ...userData, support: userData.support?.filter(i => !gone(corner[i])) } };
    this.bodies.set(mask, c); return c;
  }
  /** What comes off on its own, still in the shape of the model at rest. */
  piece(part: number): Piece {
    let c = this.pieces.get(part); if (c) return c;
    const to = sheet(), end = capped(this.base, part + 1, true, to); this.pieces.set(part, c = { geometry: some(this.base.geometry, p => p === part + 1, owned(this.base).corner), cap: solid(to), end }); return c;
  }
  private both?: { legs: Half; top: Half };
  /** The two halves of a dwarf. Each is drawn on bones of its own. */
  halves() {
    if (this.both) return this.both; const { geometry: g, userData: { joints, parents } } = this.base, { position, skinIndex, skinWeight } = g.attributes, up = joints.map((_, j) => { for (let i = j; i >= 0; i = parents[i]) if (joints[i] === 'spine') return true; return false; }), corner = new Uint8Array(skinIndex.count);
    for (let i = 0; i < corner.length; i++) { let sum = 0, trunk = 0; for (let k = 0; k < 4; k++) { const j = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k); if (up[j]) sum += w; if (/^(pelvis|spine|chest)$/.test(joints[j])) trunk += w; } if (sum > .5 && !(trunk > .5 /* not his beard, nor a keg */ && position.getY(i) < OVER && Math.abs(position.getX(i)) < WIDE)) corner[i] = WAIST; }
    const half = (top: boolean): Half => { const to = sheet(), end = capped(this.base, WAIST, top, to, corner); return { body: some(g, p => p === WAIST === top, corner), cap: solid(to), end }; }; return this.both = { legs: half(false), top: half(true) };
  }
  dispose() { for (const h of this.both ? [this.both.legs, this.both.top] : []) { h.body.dispose(); h.cap.dispose(); } for (const c of [...this.bodies.values()]) { c.body.dispose(); c.cap.dispose(); } for (const c of this.pieces.values()) { c.geometry.dispose(); c.cap.dispose(); } }
}
/** Lays a raw end over the model it belongs to, on the same bones. */
export function capMesh(mesh: AnimalModel) { const m = new T.SkinnedMesh(new T.BufferGeometry(), raw.live); m.bindMode = T.DetachedBindMode; m.bind(mesh.skeleton, new T.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new T.Sphere(new T.Vector3(0, .5, 0), 3); mesh.add(m); return m; }
/** Where the raw end of a part is drawn on a posed model, in the yard. */
export function endOf(mesh: AnimalModel, end: End, out: T.Vector3) { const j = end.joint; mesh.updateMatrix(); return out.copy(end.at).applyMatrix4(mesh.skeleton.boneInverses[j]).applyMatrix4(mesh.skeleton.bones[j].matrixWorld).applyMatrix4(mesh.matrix); }

/** The loose part as it was when it came away, round its own middle. */
export interface Loose { skin: T.BufferGeometry; cap: T.BufferGeometry; middle: T.Vector3; /** the way it is long */ long: T.Vector3; /** its outermost corners */ hull: T.Vector3[]; /** a wing: the way it is thin, square to that. It comes to lie flat */ thin?: T.Vector3 }
const spun = new T.Quaternion(), lies = new T.Quaternion(), ONE = new T.Quaternion(), way = V(), flat = V(), down = V();
export function bake(cuts: Cuts, part: number, posed: AnimalModel): Loose {
  const { geometry, cap, end } = cuts.piece(part), was = posed.geometry; posed.updateMatrix(); const all: T.Vector3[] = [];
  const frozen = (g: T.BufferGeometry) => {
    posed.geometry = g; const index = g.index, count = index ? index.count : g.attributes.position.count, p = new Float32Array(count * 3), at = new Map<number, T.Vector3>();
    for (let k = 0; k < count; k++) { const i = index ? index.getX(k) : k; let v = at.get(i); if (!v) { at.set(i, v = posed.getVertexPosition(i, V()).applyMatrix4(posed.matrix)); all.push(v); } v.toArray(p, k * 3); }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(p, 3));
    for (const name of ['uv', 'color']) { const from = g.attributes[name]; if (!from) continue; const to = new Float32Array(count * from.itemSize); for (let k = 0; k < count; k++) for (let c = 0; c < from.itemSize; c++) to[k * from.itemSize + c] = from.getComponent(index ? index.getX(k) : k, c); out.setAttribute(name, new T.BufferAttribute(to, from.itemSize)); }
    return out;
  };
  const skin = frozen(geometry), stump = frozen(cap); posed.geometry = was;
  const middle = V(); for (const v of all) middle.add(v); middle.divideScalar(all.length);
  const long = V().copy(middle).sub(endOf(posed, end, a)).normalize(); for (const g of [skin, stump]) { g.translate(-middle.x, -middle.y, -middle.z); g.computeVertexNormals(); g.computeBoundingSphere(); }
  // Enough of its outline to know how high it lies, whichever way it is turned.
  const hull = new Set<T.Vector3>(); for (let i = 0; i < 60; i++) { const y = 1 - (i + .5) / 30, f = i * 2.39996, w = Math.sqrt(1 - y * y); a.set(Math.cos(f) * w, y, Math.sin(f) * w); let best = all[0], far = -Infinity; for (const v of all) { const d = v.dot(a); if (d > far) { far = d; best = v; } } hull.add(best); }
  return { skin, cap: stump, middle, long, hull: [...hull].map(v => v.clone().sub(middle)) };
}
/** Puts the loose part where it is by now: away from where it was drawn, over once or twice, and down on its side on the ground. */
export function fly(f: Fate, tick: number, q: Loose, at: T.Vector3, turn: T.Quaternion) {
  const K = f.size ?? 1, up = partHeight(f) * K, now = tossed(f, tick, up, K), x = now.x, y = now.y, z = now.z, { u, T: long, a: to, key, wet } = now, first = tossed(f, f.tick, up, K), t = Math.max(0, tick - f.tick) / HZ;
  const back = 1 - s(t, 0, Math.min(long, .45)); at.set(x + (q.middle.x - first.x) * back, y + (q.middle.y - first.y) * back, z + (q.middle.z - first.z) * back);
  const lay = to + 1 + 1.4 * (hash(key, 8) - .5); way.set(Math.sin(lay), 0, Math.cos(lay)); lies.setFromUnitVectors(q.long, way);
  if (q.thin) { flat.copy(q.thin).applyQuaternion(lies); lies.premultiply(spun.setFromUnitVectors(flat, down.set(0, flat.y < 0 ? -1 : 1, 0))); }
  turn.copy(ONE).slerp(lies, s(u, 0, 1)).premultiply(spun.setFromAxisAngle(way.set(Math.cos(to), 0, -Math.sin(to)), Math.PI * 2 * u));
  let low = Infinity; for (const v of q.hull) low = Math.min(low, way.copy(v).applyQuaternion(turn).y);
  if (wet) return; const g = f.at?.[1] ?? 0, rest = .085 * K; at.y = Math.max(at.y - (rest + low) * u * u, g - low - .012);
}
/** The loose parts of one battle. Another battle, or the same one from another moment, uses its own. */
export class Shed {
  private baked = new WeakMap<object, Loose>(); private made: Loose[] = []; private current?: Recording;
  get(r: Recording, key: object, make: () => Loose) {
    if (this.current !== r) { this.current = r; this.clear(); }
    let q = this.baked.get(key); if (!q) { this.baked.set(key, q = make()); this.made.push(q); } return q;
  }
  clear() { for (const q of this.made) { q.skin.dispose(); q.cap.dispose(); } this.made.length = 0; this.baked = new WeakMap(); }
}
