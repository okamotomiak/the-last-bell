// The griffin's sculpt has one wing growing from its rump and the other from its spine in front of the saddle. Both come off,
// the holes are closed, and the better one goes back on twice, mirrored, at the shoulders.
import sharp from 'sharp';
import * as T from 'three';
const V = (...a) => new T.Vector3(...a);
/** Where the arm of the kept wing runs in the sculpt, and where it goes on the body. Facing +z, one unit = the source. */
const ARM = [V(-.01, .33, .09), V(-.07, .46, .17), V(-.13, .525, .25), V(-.3, .33, .4)], SHOULDER = V(-.05, .315, .07), GROW = 1.25;
/** The body stands this many degrees off its own feet, and this far to one side. */
const STRAIGHT = 8 * Math.PI / 180, MIDDLE = .055;
const way = Math.atan2(ARM[3].x - ARM[0].x, ARM[3].z - ARM[0].z), fit = new T.Matrix4().makeTranslation(...SHOULDER.toArray()).multiply(new T.Matrix4().makeScale(GROW, GROW, GROW)).multiply(new T.Matrix4().makeRotationY(-Math.PI / 2 - way)).multiply(new T.Matrix4().makeTranslation(...ARM[0].clone().negate().toArray()));
const upright = new T.Matrix4().makeTranslation(-MIDDLE, 0, 0).multiply(new T.Matrix4().makeRotationY(-STRAIGHT));
export const straighten = q => V(...q).applyMatrix4(upright).toArray();
export const wing = side => ARM.map(q => { const v = q.clone().applyMatrix4(fit); return [-side * v.x, v.y, v.z]; });

export async function rewing({ p, uv, idx, tex }) {
  const { data, info } = await sharp(tex).raw().toBuffer({ resolveWithObject: true }), n = p.length / 3, at = i => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  const ink = i => { const x = Math.min(info.width - 1, uv[i * 2] * info.width | 0), y = Math.min(info.height - 1, uv[i * 2 + 1] * info.height | 0), o = (y * info.width + x) * info.channels; return [data[o], data[o + 1], data[o + 2]]; };
  // corners at one place are one point
  const places = new Map(), of = new Int32Array(n), pts = [], some = [];
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(j => Math.round(p[i * 3 + j] * 20000)).join(); if (!places.has(k)) { places.set(k, pts.length); pts.push(at(i)); some.push(i); } of[i] = places.get(k); }
  const near = pts.map(() => []); for (let i = 0; i < idx.length; i += 3) for (let j = 0; j < 3; j++) { const a = of[idx[i + j]], b = of[idx[i + (j + 1) % 3]]; near[a].push(b); near[b].push(a); }
  /** Spreads from the wing's tip over everything on the far side of the cut. */
  const flood = (tip, keep) => { let s = 0; pts.forEach((q, i) => { if (q.distanceToSquared(tip) < pts[s].distanceToSquared(tip)) s = i; }); const seen = new Uint8Array(pts.length), todo = [s]; seen[s] = 1; while (todo.length) for (const b of near[todo.pop()]) if (!seen[b] && keep(pts[b], b)) { seen[b] = 1; todo.push(b); } return seen; };
  const fur = i => { const [r, , b] = ink(some[i]); return r - b > 17; };
  const tail = new T.Line3(V(.03, .285, -.19), V(.06, .15, -.31)), root = V();
  const back = flood(V(.22, .33, -.49), (q, i) => q.z < -.1 && !fur(i) && tail.closestPointToPoint(q, true, root).distanceTo(q) > .03 && (q.y > .335 || q.z < -.19 || q.x > .075));
  const front = flood(V(-.3, .33, .4), (q, i) => q.y > .2 && q.x < .005 && !fur(i) && q.z > .055 && q.x < .02 - (q.z - .055) * .35);
  const P = [], U = [], I = [], part = [];
  const add = (v, u, w, k) => { P.push(v.x, v.y, v.z); U.push(u, w); part.push(k); return part.length - 1; };
  const shell = (take, turn, k, flip) => { const map = new Map(); for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]]; if (!take(t)) continue; if (flip) t.reverse(); for (const c of t) { if (!map.has(c)) map.set(c, add(turn(at(c)), uv[c * 2], uv[c * 2 + 1], k)); I.push(map.get(c)); } } };
  const cut = t => t.some(c => back[of[c]]) || t.some(c => front[of[c]]);
  shell(t => !cut(t), v => v.applyMatrix4(upright), 0);
  // close what the wings leave open, in a colour from around the hole
  const next = new Map(); for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]]; if (cut(t)) continue; for (let j = 0; j < 3; j++) { const a = of[t[j]], b = of[t[(j + 1) % 3]], k = a + ',' + b, r = b + ',' + a; if (next.has(r)) next.delete(r); else next.set(k, [b, a]); } }
  const follow = new Map(); for (const [b, a] of next.values()) if (cutAt(a) && cutAt(b)) follow.set(b, a);
  function cutAt(i) { return near[i].some(b => back[b] || front[b]); }
  while (follow.size) {
    const start = follow.keys().next().value, loop = []; for (let i = start; follow.has(i); ) { loop.push(i); const j = follow.get(i); follow.delete(i); i = j; }
    if (loop.length < 3) continue;
    const mid = loop.reduce((s, i) => s.add(pts[i]), V()).divideScalar(loop.length), tone = loop.map(i => { const [r, g, b] = ink(some[i]); return [mid.z < 0 ? r - b : r + g + b, some[i]]; }).sort((a, b) => a[0] - b[0])[Math.floor(loop.length * .7)][1], u = uv[tone * 2], w = uv[tone * 2 + 1];
    const rim = loop.map(i => add(pts[i].clone().applyMatrix4(upright), u, w, 0)), hub = add(mid.applyMatrix4(upright), u, w, 0); rim.forEach((a, i) => I.push(a, rim[(i + 1) % rim.length], hub));
  }
  const all = t => t.every(c => front[of[c]]);
  shell(all, v => v.applyMatrix4(fit), 2); shell(all, v => { v.applyMatrix4(fit); v.x *= -1; return v; }, 1, true);
  return { p: Float32Array.from(P), uv: Float32Array.from(U), idx: I, tex, part };
}
