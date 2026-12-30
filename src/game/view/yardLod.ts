// Shapes too small on the screen for their detail are drawn from a shorter list of triangles. The lists are worked out when a model comes, always
// the same ones, and share its vertices. Each knows how far it strays from the full shape, so the shortest one is taken that strays by about a pixel.
// Which one it is depends only on where the camera stands now: a picture jumped to is the same as one played up to.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import type { Reach } from './cull.ts';
import { graphics } from '../graphics.ts';

/** One list: how far it strays, and where it stands in the index, whole and for each material. */
export type Level = { off: number; start: number; count: number; groups: [start: number, count: number][] };
/** How many pixels a shape may stray, by the detail asked for. */
const STRAY = [2.4, 1.6, 1, .6];
/** Fewer triangles than this are not worth a list. */
const FEW = 40;
let ready = false; const waiting = MeshoptSimplifier.supported ? MeshoptSimplifier.ready.then(() => { ready = true; }) : Promise.resolve();
/** Settles once lists can be made. */
export const simplifier = () => waiting;

const made = new WeakMap<THREE.BufferAttribute, { index: THREE.BufferAttribute; levels: Level[] }>();
/** Puts the shorter lists behind the full one in the index of `g`. The same index is only ever worked out once. */
export function coarser(g: THREE.BufferGeometry, /** whether its material reads a picture by `uv` */ pictured = true, /** whether others join on at its edge, which has to stay as it is */ joined = false): Level[] | undefined {
  const full = g.index; if (!full) return; let r = made.get(full);
  if (!r) {
    if (full.count < FEW * 3) return; if (!ready) { void waiting.then(() => coarser(g, pictured, joined)); return; }
    const p = g.attributes.position, off = g.attributes.aOff, n = p.count, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = p.getComponent(i, k) + (off?.getComponent(i, k) ?? 0);
    // What a corner looks like counts too: wood must not run into iron, nor a lit side into a dark one.
    const of: [string, number[]][] = [['normal', joined ? [.2, .2, .2] : [.06, .06, .06]], ['aCol', [.1, .1, .1]], ['aS', [4, 1, 1, 1]], ['uv', [.3, .3]], ['mixing', [.2, .2, .2, .2]], ['wet', [.2]]], has = of.filter(([k]) => g.attributes[k] && (pictured || k !== 'uv')), weights = has.flatMap(([k, w]) => w.slice(0, g.attributes[k].itemSize)), W = weights.length, L = new Float32Array(n * W);
    let at = 0; for (const [k, w] of has) { const a = g.attributes[k], size = Math.min(w.length, a.itemSize); for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) L[i * W + at + j] = a.getComponent(i, j); at += size; }
    // Where two pieces of the texture or two materials meet, the corner on each side keeps to its own.
    const keep = new Uint8Array(n), first = new Map<string, number>(), uv = pictured ? g.attributes.uv : undefined, kind = g.attributes.aS;
    for (let i = 0; i < n; i++) { const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`, j = first.get(k); if (j === undefined) first.set(k, i); else if (uv && Math.hypot(uv.getX(i) - uv.getX(j), uv.getY(i) - uv.getY(j)) > 1e-3 || kind && Math.abs(kind.getX(i) - kind.getX(j)) > .5) keep[i] = keep[j] = 2; }
    const groups = g.groups.length ? g.groups.map(o => [o.start, Math.min(o.count, full.count - o.start)] as [number, number]) : [[0, full.count] as [number, number]], lists: Uint32Array[] = [Uint32Array.from(full.array)], levels: Level[] = [{ off: 0, start: 0, count: full.count, groups }], size = MeshoptSimplifier.getScale(P, 3); let end = full.count;
    for (const part of [.5, .22, .08]) {
      const cut = groups.map(([s, c]) => { const [list, e] = MeshoptSimplifier.simplifyWithAttributes(lists[0].slice(s, s + c), P, 3, L, W, weights, keep, Math.max(3, Math.floor(c * part / 3) * 3), 1, joined ? ['LockBorder'] : ['Permissive', 'Prune']); return { list, e }; }), count = cut.reduce((a, c) => a + c.list.length, 0), last = levels[levels.length - 1];
      if (!count || count > last.count * .8) continue;
      const l: Level = { off: Math.max(last.off, ...cut.map(c => c.e * size)), start: end, count, groups: [] }; for (const { list } of cut) { l.groups.push([end, list.length]); lists.push(list); end += list.length; } levels.push(l);
    }
    const all = n > 65535 ? new Uint32Array(end) : new Uint16Array(end); let o = 0; for (const l of lists) { all.set(l, o); o += l.length; }
    r = { index: levels.length > 1 ? new THREE.BufferAttribute(all, 1) : full, levels }; made.set(full, r); made.set(r.index, r);
  }
  if (r.levels.length < 2) return;
  if (g.index !== r.index) { g.setIndex(r.index); g.setDrawRange(0, r.levels[0].count); }
  return r.levels;
}
/** The shortest list that strays by no more than `most`. */
export function pickLevel(levels: Level[], most: number) { let l = levels[0]; for (const o of levels) if (o.off <= most) l = o; return l; }

/** How much of a shape one pixel covers where it shows largest, seen through this camera. Nothing when the camera is inside one of the stamps. */
export function pixel(camera: THREE.Camera, high: number, s: Reach) { const e = camera.projectionMatrix.elements, w = camera.matrixWorld.elements; return 2 / (e[5] * high * (e[15] === 1 ? s.largest() : s.nearest(w[12], w[13], w[14]))); }
/** Whether this is the camera under a sheet of water: its near plane is tilted into the surface. Ripples hide more than a pixel. */
export const mirrored = (camera: THREE.Camera) => { const e = camera.projectionMatrix.elements; return e[2] !== 0 || e[6] !== 0; };
const RIPPLES = 3;
const size = new THREE.Vector2(), high = (gl: THREE.WebGLRenderer) => gl.getRenderTarget()?.viewport.w /* the mirror of the water fills only a part of its picture */ ?? gl.getDrawingBufferSize(size).y;
/** Lets a mesh choose its list for every camera that looks at it. */
export function chooses(mesh: THREE.Mesh, s: Reach) {
  const take = (g: THREE.BufferGeometry, group: THREE.Group | null, by: (l: Level[]) => Level) => {
    const r = g.index && made.get(g.index); if (!r || r.index !== g.index || r.levels.length < 2) return; const l = by(r.levels), o = group as unknown as THREE.GeometryGroup | null;
    g.setDrawRange(l.start, l.count); // what a material draws is cut to this as well
    if (o) { const i = g.groups.indexOf(o); if (i >= 0) [o.start, o.count] = l.groups[i]; }
  };
  const full = (l: Level[]) => l[0];
  mesh.onBeforeRender = (gl, _, camera, g, __, group) => take(g, group, l => pickLevel(l, STRAY[graphics.now.detail] / graphics.ease * (mirrored(camera) ? RIPPLES : 1) * pixel(camera, high(gl), s)));
  mesh.onAfterRender = (_, __, ___, g, ____, group) => take(g, group, full);
  // The sun looks at everything from the same distance, one texel of its map after another.
  mesh.onBeforeShadow = (gl, _, __, sun, g, ___, group) => take(g, group as unknown as THREE.Group | null, l => pickLevel(l, pixel(sun, high(gl), s)));
  mesh.onAfterShadow = (_, __, ___, ____, g, _____, group) => take(g, group as unknown as THREE.Group | null, full);
}
