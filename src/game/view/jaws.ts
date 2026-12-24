// Gives the wyvern a mouth. Its model has one, but only painted on: the head is cut open along that line once, when the model is there, lined and given teeth, and the lower half hangs on a joint of its own.
import * as T from 'three';
import type { Body } from './beastRig.ts';

/** The head as it was modelled: which way it points, and where the jaw hangs on it, from the joint of the head. */
export const AHEAD = new T.Vector3(.6079, -.1294, .7834), UP = new T.Vector3(0, 1, 0).addScaledVector(AHEAD, -AHEAD.y).normalize(), SIDE = new T.Vector3().crossVectors(UP, AHEAD), HINGE = AHEAD.clone().multiplyScalar(.05);
const LINE = -.003, BACK = .06, RED = [.9, .335], IVORY = [.815, .971];
export const WIDE = .62;
/** Where the jaw goes when the head is at `at` and turned by `q`, and it is `open`, 0 to 1. */
export function jaw(out: T.Matrix4, at: T.Vector3, q: T.Quaternion, open: number) {
  return out.compose(p.copy(HINGE).applyQuaternion(q).add(at), r.setFromAxisAngle(SIDE, WIDE * open).premultiply(q), ONE);
}
const p = new T.Vector3(), r = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1);
type Vertex = { at: T.Vector3; n: T.Vector3; uv: number[]; j: number[]; w: number[]; x: number; y: number; s: number };
/** Cuts the mouth open. Leaves alone what has no head or already has a jaw. */
export function gapes(base: Body): Body {
  const u = base.userData, head = u.joints.indexOf('head'); if (head < 0 || u.joints.includes('jaw')) return base;
  const g = base.geometry, A = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].map(k => g.getAttribute(k)), I = g.index!, o = new T.Vector3().fromArray(u.rest, head * 3), own = u.joints.length, all: Vertex[] = [], ids: number[] = [];
  const place = (v: Vertex) => { p.copy(v.at).sub(o); v.x = p.dot(AHEAD); v.y = p.dot(UP) - LINE; v.s = p.dot(SIDE); return v; };
  for (let i = 0; i < A[0].count; i++) { const get = (a: number, n: number) => Array.from({ length: n }, (_, k) => A[a].getComponent(i, k)); all.push(place({ at: new T.Vector3(...get(0, 3)), n: new T.Vector3(...get(1, 3)), uv: get(2, 2), j: get(3, 4), w: get(4, 4), x: 0, y: 0, s: 0 })); }
  const own1 = (v: Vertex) => v.j.reduce((a, j, k) => a + (j === head ? v.w[k] : 0), 0), snout = all.map(v => v.x > 0 && Math.abs(v.s) < .2 && Math.abs(v.y) < .3 && own1(v) > .3), lower = new Map<number, number>();
  /** The same vertex as part of the jaw. Towards the hinge the cheek still goes half with the head. */
  const below = (i: number) => { let k = lower.get(i); if (k === undefined) { const v = all[i], by = T.MathUtils.smoothstep(v.x, BACK, BACK + .07), j = [...v.j], w = [...v.w], h = j.indexOf(head), last = w.indexOf(Math.min(...w)); if (h >= 0 && by > 0) { const free = last === h ? (h + 1) % 4 : last; j[free] = own; w[free] = w[h] * by; w[h] *= 1 - by; const sum = w.reduce((a, x) => a + x, 0); w.forEach((x, n) => { w[n] = x / sum; }); } lower.set(i, k = all.push({ ...v, j, w }) - 1); } return k; };
  const cuts = new Map<string, number>(), rim: [number, number][] = [], cut = (a: number, b: number) => { const key = a < b ? `${a},${b}` : `${b},${a}`; let k = cuts.get(key); if (k === undefined) { const v = all[a], w = all[b], t = v.y / (v.y - w.y), near = t < .5 ? v : w; cuts.set(key, k = all.push(place({ ...near, at: v.at.clone().lerp(w.at, t), n: v.n.clone().lerp(w.n, t).normalize(), uv: v.uv.map((x, i) => x + (w.uv[i] - x) * t) })) - 1); } return k; };
  for (let t = 0; t < I.count; t += 3) {
    const f = [0, 1, 2].map(k => I.getX(t + k)), high = f.filter(i => all[i].y >= 0).length; if (!f.every(i => snout[i]) || high === 3) { ids.push(...f); continue; }
    if (!high) { ids.push(...f.map(below)); continue; }
    while ((all[f[0]].y >= 0) !== (high === 1) || (all[f[1]].y >= 0) === (high === 1)|| (all[f[2]].y >= 0) === (high === 1)) f.push(f.shift()!); // the one that is alone on its side comes first
    const [a, b, c] = f, m = cut(a, b), n = cut(a, c), at = high === 1 ? [(i: number) => i, below] : [below, (i: number) => i]; ids.push(at[0](a), at[0](m), at[0](n), at[1](m), at[1](b), at[1](c), at[1](m), at[1](c), at[1](n)); if (Math.max(all[m].x, all[n].x) > BACK) rim.push([m, n]);
  }
  // Red inside, above and below, from the middle of the mouth to its edge; then the teeth, bigger towards the front.
  const like = all[rim[0][0]], add = (v: T.Vector3, n: T.Vector3, uv: number[]) => all.push(place({ ...like, at: v, n, uv, j: [head, 0, 0, 0], w: [1, 0, 0, 0], x: 0, y: 0, s: 0 })) - 1, spot = (x: number, s: number, y: number) => o.clone().addScaledVector(AHEAD, x).addScaledVector(SIDE, s).addScaledVector(UP, y + LINE), DOWN = UP.clone().negate();
  for (const [n, y, half] of [[DOWN, .012, (i: number) => i], [UP, -.012, below]] as const) { const c = half(add(spot(.2, 0, y), n, RED)); for (const [a, b] of rim) ids.push(c, half(add(all[a].at.clone(), n, RED)), half(add(all[b].at.clone(), n, RED))); }
  for (const side of [1, -1]) for (let x = .13; x < .4; x += .034) { const e = rim.flat().map(i => all[i]).filter(v => v.s * side > 0 || x > .37).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0], s = e.s * .93, long = .02 + .035 * T.MathUtils.smoothstep(x, .2, .34);
    for (const [y, half, shift] of [[-long, (i: number) => i, 0], [long * .8, below, .015]] as const) { const q = [spot(x + shift - .011, s, 0), spot(x + shift + .011, s, 0), spot(x + shift, s * .8, 0), spot(x + shift - .004, s * .95, y)], f = (...k: number[]) => { const n = SIDE.clone().multiplyScalar(side); ids.push(...k.map(i => half(add(q[i], n, IVORY)))); }; f(0, 1, 3); f(1, 2, 3); f(2, 0, 3); } }
  const out = new T.BufferGeometry(), F = (n: number, of: (v: Vertex) => number[]) => new T.BufferAttribute(Float32Array.from(all.flatMap(of)), n);
  out.setAttribute('position', F(3, v => v.at.toArray())); out.setAttribute('normal', F(3, v => v.n.toArray())); out.setAttribute('uv', F(2, v => v.uv)); out.setAttribute('skinWeight', F(4, v => v.w)); out.setAttribute('skinIndex', new T.BufferAttribute(Uint8Array.from(all.flatMap(v => v.j)), 4)); out.setIndex(ids);
  g.dispose(); base.geometry = out; base.userData = { ...u, joints: [...u.joints, 'jaw'], parents: [...u.parents, head], rest: [...u.rest, ...o.clone().add(HINGE).toArray()] }; return base;
}
