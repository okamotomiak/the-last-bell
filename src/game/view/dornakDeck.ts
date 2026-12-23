// The platform on a Dornak's back, made to break: its boards are cut where the four quarters part, and each quarter gets a bone of its own.
import * as T from 'three';
import type { Body } from './beastRig.ts';

export const BOARD = ['board0', 'board1', 'board2', 'board3'];
/** Left and right, front and rear. Middle and half extents of each quarter, at rest. */
export const PARTS: { at: T.Vector3; half: T.Vector3; left: number; front: number }[] = [];

/** Shows the end grain where a board was cut: closes the outline that the cut edges make in the plane. */
function ends(edges: number[][], u: number, v: number): number[][] {
  const name = (q: number[]) => `${Math.round(q[u] * 1e3)},${Math.round(q[v] * 1e3)}`, next = new Map<string, number[][]>(), out: number[][] = [];
  for (let i = 0; i < edges.length; i += 2) if (name(edges[i]) !== name(edges[i + 1])) { const k = name(edges[i]); next.set(k, [...next.get(k) ?? [], edges[i + 1]]); }
  for (let [k] of next) for (;;) {
    const loop: number[][] = [], first = k; let q = next.get(k)?.pop(); if (!q) break;
    while (q && loop.length < 400) { loop.push(q); const to = name(q); if (to === first) break; q = next.get(to)?.pop(); }
    if (loop.length < 3 || !q || name(q) !== first) break;
    for (const f of T.ShapeUtils.triangulateShape(loop.map(p => new T.Vector2(p[u], p[v])), [])) out.push(loop[f[0]], loop[f[1]], loop[f[2]]);
  }
  return out;
}

/** Gives every quarter of the platform a bone of its own. Alive they all go with the back, so it is one platform. */
export function breakable({ geometry: g, userData: d }: Body) {
  if (d.joints.includes(BOARD[0]) || !d.deck) return;
  const pos = g.attributes.position, idx = Array.from(g.index!.array), n = pos.count, key = new Map<string, number>(), up: number[] = [], of = new Int32Array(n), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`; let j = key.get(k); if (j === undefined) { j = up.length; up.push(j); key.set(k, j); } of[i] = j; }
  for (let t = 0; t < idx.length; t += 3) { up[root(of[idx[t]])] = root(of[idx[t + 1]]); up[root(of[idx[t + 1]])] = root(of[idx[t + 2]]); }
  // what stands free of the body and wholly under or above the floor is platform. The straps stay on the beast
  const low = new Map<number, number>(); for (let i = 0; i < n; i++) { const r = root(of[i]); low.set(r, Math.min(low.get(r) ?? 9, pos.getY(i))); }
  // A corner is place, normal and picture. The planks are single long faces: given whole to one quarter each would stick out of it as a splinter as long as the platform.
  const { normal, uv } = g.attributes, first = d.joints.length, kept: number[] = [], made: number[][] = [], twin = new Map<string, number>(), size = [0, 1, 2, 3].map(() => new T.Box3()), p = new T.Vector3();
  const read = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i), normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)];
  const put = (q: number[], part: number) => { const k = q.map(v => Math.round(v * 1e4)).join() + ',' + part; let j = twin.get(k); if (j === undefined) { twin.set(k, j = n + made.length); made.push([...q, part]); size[part].expandByPoint(p.fromArray(q)); } kept.push(j); };
  const cuts = new Map<string, number[][]>(), split = (poly: number[][], k: number, at: number, way: number, group: string) => {
    const out: number[][] = [], edge: number[][] = []; let on = 0;
    poly.forEach((q, i) => {
      const r = poly[(i + 1) % poly.length], a = (q[k] - at) * way, b = (r[k] - at) * way; if (a >= 0) out.push(q);
      if (a * b >= 0) return; const c = q.map((v, j) => v + (r[j] - v) * a / (a - b)); out.push(c); edge[a > 0 ? 0 : 1] = c; on++;
    });
    if (on === 2) { const list = cuts.get(group) ?? []; cuts.set(group, list); list.push(edge[1], edge[0]); }
    return out.length > 2 ? out : [];
  };
  const fan = (poly: number[][], part: number) => { for (let i = 1; i < poly.length - 1; i++) { put(poly[0], part); put(poly[i], part); put(poly[i + 1], part); } };
  for (let t = 0; t < idx.length; t += 3) {
    const r = root(of[idx[t]]), tri = [idx[t], idx[t + 1], idx[t + 2]]; if (low.get(r)! < 2) { kept.push(...tri); continue; }
    for (let part = 0; part < 4; part++) { const half = split(tri.map(read), 0, 0, part < 2 ? 1 : -1, `${r},0,${part}`); if (half.length) fan(split(half, 2, d.deck[2], part % 2 ? -1 : 1, `${r},2,${part}`), part); }
  }
  for (const [group, edges] of cuts) {
    const [, k, part] = group.split(',').map(Number), way = k ? part % 2 ? 1 : -1 : part < 2 ? -1 : 1;
    // a cut across is met by the other cut too: keep to this quarter's side of it
    const cap = ends(edges, k ? 0 : 2, 1); for (let i = 0; i < cap.length; i += 3) {
      const f = cap.slice(i, i + 3).map(q => { const c = q.slice(); c[3] = k ? 0 : way; c[4] = 0; c[5] = k ? way : 0; return c; }), [a, b, c] = f, o = k ? 0 : 2, turn = ((b[o] - a[o]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[o] - a[o])) * way * (k ? 1 : -1);
      if (turn < 0) f.reverse(); fan(k ? f : split(f, 2, d.deck[2], part % 2 ? -1 : 1, 'x'), part);
    }
  }
  const from: Record<string, number> = { position: 0, normal: 3, uv: 6 };
  for (const [name, a] of Object.entries(g.attributes)) {
    const w = a.itemSize, old = a.array, all = new T.BufferAttribute(new (old.constructor as Float32ArrayConstructor)((n + made.length) * w), w, a.normalized); all.array.set(old);
    made.forEach((q, j) => { for (let k = 0; k < w; k++) all.setComponent(n + j, k, name === 'skinIndex' ? k ? 0 : first + q[8] : name === 'skinWeight' ? k ? 0 : 1 : q[from[name] + k]); });
    g.setAttribute(name, all);
  }
  g.setIndex(kept);
  size.forEach((b, i) => { const at = b.getCenter(new T.Vector3()); PARTS[i] = { at, half: b.getSize(new T.Vector3()).multiplyScalar(.5), left: i < 2 ? 1 : -1, front: i % 2 ? -1 : 1 }; d.joints.push(BOARD[i]); d.parents.push(d.joints.indexOf('spine2')); d.rest.push(at.x, at.y, at.z); });
}
