// Who is drawn with how many triangles. Everybody has a list of levels (public/lod/, made by scripts/make-lods.ts): the detailed model, a lighter list over
// its corners, the model as it always was, and two or three lighter lists over the corners of that. Each picture everybody gets the lightest one that lies
// less than about a pixel off the whole, by how large they are on the screen, and whoever is out of sight is left out.
// It depends on where the camera is and on nothing that came before it, so the same tick from the same place is the same picture.
import * as T from 'three';
import { arrivals } from '../arrivals.ts';
import { graphics, MODEL_BUDGET, type Step } from '../graphics.ts';
import { affordable, closeup } from './closeup.ts';
import { DRAWN } from './marks.ts';
import { unpackLists, type Lists } from './lodPack.ts';
import { uniforms } from './material.ts';
import { Sent } from './sent.ts';

/** Only shadows and what is mirrored in water see this layer: everybody who is needed there, with a light model. */
export const CAST = 2;
/** How far a level may lie off the whole model, in pixels, for each step of `detail`. */
const OFF: Record<Step, number> = { 0: 1.3, 1: 1, 2: .75, 3: .45 };
/** The same for shadows and the mirror. */
const SOFT = 3;
/** How far the model everybody starts with lies off the detailed one, as a share of its size. */
const PLAIN = .0033;
/** So many more triangles are cheaper than one more draw call, for each step of `detail`. On Low a weak processor waits for calls long before its graphics card does for triangles. */
const CALL: Record<Step, number> = { 0: 24000, 1: 8000, 2: 4000, 3: 4000 };
/** Between two levels both are drawn, each with the pixels the other leaves out, over this share of the way. */
const BLEND = .1;
/** A detailed model that has just come in is mixed in over so many pictures. */
const COMES = 12;

/** Where the picture is taken from. Without one (tests, the field guide) everybody is drawn whole, as before there were levels. */
export const sight = { on: false, eye: new T.Vector3(), ahead: new T.Vector3(), /** pixels to a metre, a metre away */ scale: 1, planes: new Float64Array(24), /** the way the sun shines, if it throws shadows */ sun: new T.Vector3(), shades: false, /** the ground lies nowhere lower */ low: -8, /** how high the water is, if it mirrors */ mirror: NaN, picture: 0 };
/** ?whole draws everybody with the model as it was before there were levels, to compare. */
const whole = typeof location !== 'undefined' && new URLSearchParams(location.search).has('whole');
const M = new T.Matrix4(), F = new T.Frustum(), V = new T.Vector3();
export function aim(camera: T.Camera, height: number, o: { sun?: T.DirectionalLight; mirror?: number; low?: number } = {}) {
  const lens = camera as T.PerspectiveCamera; sight.on = !!lens.isPerspectiveCamera && !closeup.on && height > 0 && !whole; if (!sight.on) return;
  camera.updateMatrixWorld(); camera.layers.enable(DRAWN); sight.picture++;
  F.setFromProjectionMatrix(M.multiplyMatrices(lens.projectionMatrix, camera.matrixWorldInverse), lens.coordinateSystem, lens.reversedDepth);
  F.planes.forEach((p, i) => { sight.planes[i * 4] = p.normal.x; sight.planes[i * 4 + 1] = p.normal.y; sight.planes[i * 4 + 2] = p.normal.z; sight.planes[i * 4 + 3] = p.constant; });
  sight.eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(sight.ahead); sight.scale = height * lens.projectionMatrix.elements[5] / 2;
  sight.shades = !!o.sun?.castShadow; if (o.sun) { sight.sun.subVectors(o.sun.target.position, o.sun.position).normalize(); o.sun.shadow.camera.layers.enable(CAST); if (sight.sun.y > -.05) sight.shades = false; }
  sight.mirror = o.mirror ?? NaN; sight.low = o.low ?? -8; finery.settle();
}
/** What a mirror sees: no marks, and everybody by the light model that throws their shadow. */
export const mirrored = (camera: T.Camera) => { camera.layers.disable(DRAWN); camera.layers.enable(CAST); };
/** Whether a ball is in the picture, moved along by d. A little is added: the camera may still shake. */
function seen(x: number, y: number, z: number, r: number, dx = 0, dy = 0, dz = 0) {
  const p = sight.planes; r = r * 1.05 + .15;
  for (let i = 0; i < 24; i += 4) { const a = p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3]; if (a < -r && a + p[i] * dx + p[i + 1] * dy + p[i + 2] * dz < -r) return false; }
  return true;
}
/** Whether the shadow of a ball falls into the picture, or it is mirrored there. */
function shades(x: number, y: number, z: number, r: number) {
  const s = sight.sun, far = Math.max(0, y + r - sight.low) / -s.y;
  return sight.shades && seen(x, y, z, r, s.x * far, s.y * far, s.z * far) || sight.mirror === sight.mirror && seen(x, 2 * sight.mirror - y, z, r);
}
/** How large something is on the screen, in pixels. What is in the middle of the picture counts for a little more, and so does whoever is selected. */
export function pixels(size: number, x: number, y: number, z: number, picked = false) {
  const { eye, ahead } = sight, dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.max(.35, Math.hypot(dx, dy, dz)), middle = (dx * ahead.x + dy * ahead.y + dz * ahead.z) / d;
  return size * sight.scale / d * (1 + .25 * T.MathUtils.smoothstep(middle, .93, .99)) * (picked ? 1.4 : 1);
}
/** What may lie how far off now. */
export const slack = () => OFF[graphics.now.detail] / Math.max(.3, graphics.ease);

/** The lists of a file, fetched once. Nothing if there are none, and then everybody is whole. */
const files = new Map<string, Promise<Map<string, Lists>>>();
export function lists(file: string, name = ''): Promise<Lists | undefined> {
  let f = files.get(file);
  if (!f) files.set(file, f = arrivals.hold(fetch('/lod/' + file + '.bin').then(async r => { if (!r.ok) throw Error(r.status + ''); return unpackLists(new Uint8Array(await r.arrayBuffer())); }).catch(e => { console.warn('No levels for ' + file, e); return new Map<string, Lists>(); })));
  return f.then(m => m.get(name));
}
/** Whether those lists were made for this very model. */
export const fits = (l: Lists | undefined, g: T.BufferGeometry) => !!l && l.corners === g.attributes.position.count && l.whole === g.index?.count;

/** Something detailed that may be let go again. */
export interface Fine { name: string; /** largest on the screen in this picture */ px: number; /** when it was last wanted */ last: number; state: 'none' | 'loading' | 'here' | 'broken'; bytes: number; /** what it will take, near enough */ guess: number; fetch(): Promise<number>; drop(): void }
/** The detailed models, fetched one after another, the largest on the screen first, for as long as there is room. The one longest out of use goes first. */
export const finery = {
  all: new Set<Fine>(), busy: false, bytes: 0,
  want(f: Fine, px: number) { finery.all.add(f); if (f.last !== sight.picture) f.px = 0; f.px = Math.max(f.px, px); f.last = sight.picture; },
  /** Once a picture, with what the last one wanted. */
  settle() {
    const room = affordable() ? MODEL_BUDGET[graphics.now.detail] * 1048576 : 0, { all } = finery; let next: Fine | undefined;
    const oldest = () => { let old: Fine | undefined; for (const f of all) if (f.state === 'here' && (!old || f.last < old.last || f.last === old.last && f.px < old.px)) old = f; return old; };
    while (finery.bytes > room) { const old = oldest(); if (!old) break; finery.let(old); } // the setting was turned down
    for (const f of all) if (f.state === 'none' && f.last >= sight.picture - 1 && (!next || f.px > next.px)) next = f;
    if (!next || finery.busy || next.guess > room) return;
    // Whoever has not been wanted for a second and a half makes room, and so does somebody much smaller.
    while (finery.bytes + next.guess > room) { const old = oldest(); if (!old || old.last >= sight.picture - 90 && old.px * 1.3 > next.px) return; finery.let(old); }
    const f = next; f.state = 'loading'; finery.busy = true;
    f.fetch().then(bytes => { if (f.state !== 'loading') return; f.state = 'here'; f.bytes = bytes; finery.bytes += bytes; }).catch(e => { if (f.state === 'loading') f.state = 'broken'; console.warn('Keeping the light model of ' + f.name, e); }).finally(() => { finery.busy = false; });
  },
  let(f: Fine) { if (f.state === 'here') { finery.bytes -= f.bytes; f.drop(); } f.bytes = 0; f.state = 'none'; },
  /** Its owner is gone. */
  forget(f: Fine) { finery.let(f); finery.all.delete(f); },
};
export function weigh(g: T.BufferGeometry, maps: (T.Texture | null | undefined)[]) {
  let n = g.index?.array.byteLength ?? 0; const seen = new Set<unknown>();
  for (const a of Object.values(g.attributes)) { const arr = (a as T.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as T.InterleavedBufferAttribute).data.array : a.array; if (!seen.has(arr)) { seen.add(arr); n += arr.byteLength; } }
  for (const m of maps) { const i = m?.image as { width?: number; height?: number } | undefined; if (i?.width && i.height) n += i.width * i.height * 4 * 4 / 3; } return n;
}

/** A model that can be worn instead of the usual one. */
export interface Finer { geometry: T.BufferGeometry; map: T.Texture | null; lists?: Lists }
export interface Rows {
  /** where the nth of those drawn is: middle, how far it reaches, and how large it is along its longest side */ ball(i: number, out: Ball): void;
  /** the row of its pose for the detailed model, if it needs one of its own */ row?(i: number): number;
}
export interface Ball { x: number; y: number; z: number; r: number; size: number }
interface Level { e: number; tris: number; fine: boolean; index: T.BufferAttribute | T.InterleavedBufferAttribute; geometry: T.BufferGeometry }
interface Heap { mesh: T.InstancedMesh; at: Map<string, T.InstancedBufferAttribute>; sent: WeakMap<T.InstancedBufferAttribute, Sent>; cap: number; n: number }
const ball: Ball = { x: 0, y: 0, z: 0, r: 0, size: 0 }, BALL = new T.Sphere(new T.Vector3(), 1e5);
/** All of one batch, shared out over its levels. The batch keeps them in the order they were stamped, and nothing else has to know. */
export class Crowd {
  private levels: Level[] = []; private near: Heap[] = []; private far: Heap[] = [];
  private mesh: T.InstancedMesh; private rows: Rows; private fine?: Fine; private worn?: Finer; private since = 0; private of?: T.BufferGeometry; private light?: Lists;
  /** for each of them: its level and the lighter one it is mixed with, how much of the first is seen, and the one its shadow has */
  private a = new Int8Array(64); private b = new Int8Array(64); private t = new Float32Array(64); private c = new Int8Array(64); private count: number[] = []; private to: number[] = [];
  private skins = new WeakMap<T.Material, T.Material>(); private made: T.Material[] = [];
  constructor(mesh: T.InstancedMesh, rows: Rows, /** fetches the detailed one, and lets it go */ finer?: { name: string; fetch: () => Promise<Finer>; free: (f: Finer) => void }) {
    this.mesh = mesh; this.rows = rows;
    if (finer) this.fine = { name: finer.name, px: 0, last: 0, state: 'none', bytes: 0, guess: (finer.name.startsWith('kit/') ? 7 : 24) * 1048576, fetch: async () => { const f = await finer.fetch(); if (this.gone) { finer.free(f); return 0; } this.worn = f; this.since = 0; this.build(); return weigh(f.geometry, [f.map]); }, drop: () => { const f = this.worn; this.worn = undefined; this.build(); if (f) finer.free(f); this.made.forEach(m => m.dispose()); this.made = []; this.skins = new WeakMap(); } };
  }
  private gone = false;
  /** The lists for the model the batch has now. */
  give(light?: Lists) { this.light = light; this.of = undefined; }
  get size() { return this.levels.length; }
  /** Back to one mesh with everybody in it. */
  rest() { if (this.mesh.layers.mask === 1) return; this.mesh.layers.mask = 1; for (const h of [...this.near, ...this.far]) if (h) h.mesh.visible = false; }
  private build() {
    this.clear(); const g = this.of = this.mesh.geometry, { index } = g; if (!index) return;
    const add = (from: T.BufferGeometry, fine: boolean, e: number, index: Level['index']) => { this.levels.push({ e, tris: index.count / 3, fine, index, geometry: from }); };
    // A list is of its model alone, so the numbers are as short as those of the model.
    const short = (l: Uint32Array, corners: number) => new T.BufferAttribute(corners < 65536 ? Uint16Array.from(l) : l, 1);
    const w = this.worn; if (w?.geometry.index) { add(w.geometry, true, 0, w.geometry.index); if (fits(w.lists, w.geometry)) for (const l of w.lists!.lists) if (l.error < PLAIN * 1.8) add(w.geometry, true, Math.min(l.error, .7 * PLAIN), short(l.tris, w.lists!.corners)); }
    add(g, false, this.fine && this.fine.state !== 'broken' ? PLAIN : 0, index); if (fits(this.light, g)) for (const l of this.light!.lists) add(g, false, Math.max(l.error, this.levels.at(-1)!.e * 1.1), short(l.tris, this.light!.corners));
  }
  private clear() {
    for (const h of [...this.near, ...this.far]) if (h) { this.mesh.remove(h.mesh); const g = h.mesh.geometry; for (const k in g.attributes) if (!(g.attributes[k] as T.InstancedBufferAttribute).isInstancedBufferAttribute) g.deleteAttribute(k); g.setIndex(null); g.dispose(); h.mesh.dispose(); }
    this.near = []; this.far = []; this.levels = [];
  }
  private heap(list: Heap[], l: number, n: number, casts: boolean): Heap {
    let h = list[l]; const { mesh } = this, level = this.levels[l];
    if (!h) {
      const g = new T.BufferGeometry(); for (const k in level.geometry.attributes) { const a = level.geometry.attributes[k]; if (!(a as T.InstancedBufferAttribute).isInstancedBufferAttribute) g.setAttribute(k, a); }
      g.setIndex(level.index as T.BufferAttribute); g.addGroup(0, level.index.count, 0);
      const m = new T.InstancedMesh(g, mesh.material, 0); m.frustumCulled = false; m.boundingSphere = BALL; m.raycast = () => {}; m.matrixAutoUpdate = false; m.receiveShadow = mesh.receiveShadow; m.castShadow = casts; m.layers.set(casts ? CAST : DRAWN); m.userData.lod = (casts ? 'cast ' : '') + (level.fine ? 'fine ' : '') + level.tris; mesh.add(m); h = list[l] = { mesh: m, at: new Map(), sent: new WeakMap(), cap: 0, n: 0 };
    }
    h.mesh.customDepthMaterial = mesh.customDepthMaterial; h.mesh.material = level.fine ? this.dressed(mesh.material) : mesh.material;
    if (h.cap < n) { h.cap = Math.max(8, h.cap); while (h.cap < n) h.cap *= 2; h.at.clear(); }
    const has = (k: string, from: T.InstancedBufferAttribute) => { let a = h.at.get(k); if (!a) { a = new T.InstancedBufferAttribute(new Float32Array(h.cap * from.itemSize), from.itemSize).setUsage(T.DynamicDrawUsage); h.at.set(k, a); if (k === 'instanceMatrix') { h.mesh.dispose(); h.mesh.instanceMatrix = a; } else h.mesh.geometry.setAttribute(k, a); } return a; };
    has('instanceMatrix', mesh.instanceMatrix); for (const k in mesh.geometry.attributes) { const a = mesh.geometry.attributes[k] as T.InstancedBufferAttribute; if (a.isInstancedBufferAttribute) has(k, a); }
    h.n = 0; return h;
  }
  /** The same surface with the detailed picture on it. */
  private dressed(mat: T.Material | T.Material[]): T.Material | T.Material[] {
    if (Array.isArray(mat)) return mat.map(m => this.dressed(m) as T.Material); let m = this.skins.get(mat); if (m) return m;
    m = mat.clone(); m.defines = { ...mat.defines }; (m as T.MeshStandardMaterial).map = this.worn!.map; m.onBeforeCompile = (s, r) => mat.onBeforeCompile(s, r); m.customProgramCacheKey = () => mat.customProgramCacheKey(); m.onBeforeRender = mat.onBeforeRender; this.skins.set(mat, m); this.made.push(m); return m;
  }
  /** Shares out the n in the batch. False if there is no camera to go by, and then the batch draws them itself. */
  share(n: number): boolean {
    if (!sight.on || closeup.on) { this.rest(); return false; }
    if (this.of !== this.mesh.geometry) this.build(); const { levels } = this; if (!levels.length) { this.rest(); return false; }
    if (this.a.length < n) { const cap = Math.max(n, this.a.length * 2); this.a = new Int8Array(cap); this.b = new Int8Array(cap); this.t = new Float32Array(cap); this.c = new Int8Array(cap); }
    const { a, b, t, c, count, to } = this, L = levels.length, off = slack(), { iA, iB } = this.mesh.geometry.attributes, ghosts = iB?.array, first = levels.findIndex(l => !l.fine), mixed = this.worn ? Math.fround(Math.min(1, ++this.since / COMES)) : 1, /** which of them are mixed because the detailed one has just come */ comes = (i: number) => mixed < 1 && levels[a[i]].fine && t[i] === mixed ? 2 : 0, casts = this.mesh.castShadow && (sight.shades || sight.mirror === sight.mirror);
    // Half and half is every other pixel, which shows on a bright blade. So the grid goes round by one pixel a picture, and the eye sees the mean.
    if (mixed < 1) uniforms.uMix.value.set(this.since >> 1 & 1, (this.since + 1) >> 1 & 1);
    count.length = 2 * L; count.fill(0); let most = 0;
    for (let i = 0; i < n; i++) {
      this.rows.ball(i, ball); const { x, y, z, r, size } = ball, inside = seen(x, y, z, r), shaded = casts && shades(x, y, z, r); a[i] = b[i] = c[i] = -1; t[i] = 1; if (!inside && !shaded) continue;
      const px = pixels(size, x, y, z, !!iA && iA.array[i * 4 + 3] > 0);
      if (inside) {
        most = Math.max(most, px); let l = L - 1; while (l > 0 && levels[l].e * px > off) l--;
        const over = l + 1 < L ? levels[l + 1].e * px / off - 1 : 1; let d = l, k = 1; if (over < BLEND) { d = l + 1; k = over / BLEND; } if (levels[l].fine && mixed < 1) { d = first; k = mixed; }
        if (ghosts && ghosts[i * 4] > .01) { d = l; k = 1; } /* half seen anyway */ a[i] = l; b[i] = d; t[i] = k; count[l]++;
      }
      if (shaded) { let l = L - 1; while (l > first && levels[l].e * px > off * SOFT) l--; c[i] = L + l; count[L + l]++; }
    }
    if (this.fine && graphics.now.detail && PLAIN * most > off) finery.want(this.fine, most);
    // Where so few have a level that it is not worth a draw call, they get the next better one.
    for (let l = 0; l < 2 * L; l++) to[l] = l;
    for (let l = 2 * L - 1; l > 0; l--) { if (l === L || l < L && levels[l - 1].fine && !levels[l].fine) continue; let up = l - 1; const end = l > L ? L + first : 0; while (up > end && !count[up]) up--; if (up < end || !count[l] || !count[up] || l < L && levels[up].fine && !levels[l].fine) continue; if (count[l] * (levels[up % L].tris - levels[l % L].tris) < CALL[graphics.now.detail]) { count[up] += count[l]; count[l] = 0; to[l] = up; } }
    const home = (l: number) => { while (to[l] !== l) l = to[l]; return l; };
    count.fill(0); for (let i = 0; i < n; i++) { if (a[i] >= 0) { a[i] = home(a[i]); b[i] = t[i] < 1 ? home(b[i]) : a[i]; count[a[i]]++; if (b[i] !== a[i]) count[b[i]]++; } if (c[i] >= 0) count[c[i] = home(c[i])]++; }
    this.mesh.layers.mask = 0; const heaps: (Heap | undefined)[] = []; for (let l = 0; l < 2 * L; l++) { const list = l < L ? this.near : this.far; if (count[l]) heaps[l] = this.heap(list, l % L, count[l], l >= L); else if (list[l % L]) { list[l % L].mesh.visible = false; list[l % L].mesh.count = 0; } }
    for (let i = 0; i < n; i++) { if (a[i] >= 0) { const two = b[i] !== a[i]; this.stamp(heaps[a[i]]!, i, levels[a[i]].fine, two ? 1 - t[i] + comes(i) : 0); if (two) this.stamp(heaps[b[i]]!, i, levels[b[i]].fine, t[i] - 1 - comes(i)); } if (c[i] >= 0) this.stamp(heaps[c[i]]!, i, false, 0); }
    for (const h of heaps) if (h) { h.mesh.count = h.n; h.mesh.visible = h.n > 0; /* what stands still is not handed over again, and so its shadow can be kept */ for (const at of h.at.values()) { let s = h.sent.get(at); if (!s) h.sent.set(at, s = new Sent()); s.send(at, h.n); } }
    return true;
  }
  /** Copies the ith into a heap. fades: the pixels it leaves out, or with a minus the only ones it has. Two more for a model that has just come. */
  private stamp(h: Heap, i: number, fine: boolean, fades: number) {
    const j = h.n++, { mesh } = this;
    for (const [k, to] of h.at) { const from = (k === 'instanceMatrix' ? mesh.instanceMatrix : mesh.geometry.attributes[k]).array, s = to.itemSize, out = to.array; for (let q = 0; q < s; q++) out[j * s + q] = from[i * s + q]; if (k === 'iB' && fades) out[j * 4] = fades; }
    if (fine && this.rows.row) h.at.get('instanceMatrix')!.array[j * 16] = this.rows.row(i);
  }
  dispose() { this.gone = true; if (this.fine) finery.forget(this.fine); this.clear(); }
}

/** The ball around everything a mesh stamps, for things that do not bend. */
export function solid(mesh: T.InstancedMesh): Rows {
  let g: T.BufferGeometry | undefined, size = 1;
  return { ball(i, out) {
    if (g !== mesh.geometry) { g = mesh.geometry; g.computeBoundingSphere(); g.computeBoundingBox(); const s = g.boundingBox!.getSize(V); size = Math.max(s.x, s.y, s.z); }
    const e = mesh.instanceMatrix.array, o = i * 16, { center: c, radius } = g.boundingSphere!, k = Math.sqrt(Math.max(e[o] ** 2 + e[o + 1] ** 2 + e[o + 2] ** 2, e[o + 4] ** 2 + e[o + 5] ** 2 + e[o + 6] ** 2, e[o + 8] ** 2 + e[o + 9] ** 2 + e[o + 10] ** 2));
    out.x = e[o] * c.x + e[o + 4] * c.y + e[o + 8] * c.z + e[o + 12]; out.y = e[o + 1] * c.x + e[o + 5] * c.y + e[o + 9] * c.z + e[o + 13]; out.z = e[o + 2] * c.x + e[o + 6] * c.y + e[o + 10] * c.z + e[o + 14]; out.r = radius * k; out.size = size * k;
  } };
}
/** For each joint the ball around all the corners that hang on it, at rest: x, y, z, radius, four numbers a joint. Radius -1 where there are none. */
export function jointBalls(g: T.BufferGeometry, joints: number): Float32Array {
  const { position: p, _bones: ids, _blend: by } = g.attributes, box = Array.from({ length: joints }, () => new T.Box3()), out = new Float32Array(joints * 4), v = new T.Vector3(), c = new T.Vector3();
  const each = (f: (j: number) => void) => { for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (let k = 0; k < 4; k++) if (by.getComponent(i, k) > .004) f(ids.getComponent(i, k)); } };
  each(j => box[j]?.expandByPoint(v)); box.forEach((b, j) => { if (b.isEmpty()) out[j * 4 + 3] = -1; else b.getCenter(c).toArray(out, j * 4); });
  each(j => { if (box[j]) out[j * 4 + 3] = Math.max(out[j * 4 + 3], Math.hypot(v.x - out[j * 4], v.y - out[j * 4 + 1], v.z - out[j * 4 + 2])); }); return out;
}
/** The ball around somebody whose joints lie like this, from the balls at rest. `rows`: a matrix for each joint, from `at` on. */
export function bodyBall(rows: Float32Array, at: number, balls: Float32Array, tall: number, out: Ball) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, s = 0;
  for (let j = 0, o = at; j * 4 < balls.length; j++, o += 16) {
    const r = balls[j * 4 + 3]; if (r < 0) continue; const cx = balls[j * 4], cy = balls[j * 4 + 1], cz = balls[j * 4 + 2];
    const k = Math.sqrt(Math.max(rows[o] ** 2 + rows[o + 1] ** 2 + rows[o + 2] ** 2, rows[o + 4] ** 2 + rows[o + 5] ** 2 + rows[o + 6] ** 2, rows[o + 8] ** 2 + rows[o + 9] ** 2 + rows[o + 10] ** 2)), q = r * k;
    const x = rows[o] * cx + rows[o + 4] * cy + rows[o + 8] * cz + rows[o + 12], y = rows[o + 1] * cx + rows[o + 5] * cy + rows[o + 9] * cz + rows[o + 13], z = rows[o + 2] * cx + rows[o + 6] * cy + rows[o + 10] * cz + rows[o + 14];
    if (!j || s < .05) s = Math.max(s, k); if (x - q < x0) x0 = x - q; if (x + q > x1) x1 = x + q; if (y - q < y0) y0 = y - q; if (y + q > y1) y1 = y + q; if (z - q < z0) z0 = z - q; if (z + q > z1) z1 = z + q;
  }
  out.x = (x0 + x1) / 2; out.y = (y0 + y1) / 2; out.z = (z0 + z1) / 2; out.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; out.size = s * tall;
}

type Hide = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
/** One model for all the levels of a beast: the same corners, and the lists one after another. Every beast draws the piece of it that is its level. */
interface Pile { geometry: T.BufferGeometry; levels: { e: number; from: number; count: number }[] }
function pile(g: T.BufferGeometry, l: Lists | undefined): Pile {
  const own = g.index!.array, more = fits(l, g) ? l!.lists : [], all = new (g.attributes.position.count < 65536 ? Uint16Array : Uint32Array)(own.length + more.reduce((n, x) => n + x.tris.length, 0)), geometry = new T.BufferGeometry(), levels: Pile['levels'] = [{ e: 0, from: 0, count: own.length }];
  all.set(own); let at = own.length; for (const x of more) { all.set(x.tris, at); levels.push({ e: x.error, from: at, count: x.tris.length }); at += x.tris.length; }
  for (const k in g.attributes) geometry.setAttribute(k, g.attributes[k]); geometry.setIndex(new T.BufferAttribute(all, 1)); geometry.boundingBox = g.boundingBox; geometry.boundingSphere = g.boundingSphere; return { geometry, levels };
}
/** The levels of one kind of beast. Each has a mesh and bones of its own, so there is nothing to share out: it only draws less of its model. */
export class Kin {
  private base: Hide; private light?: Pile; private worn?: { of: Hide; pile: Pile }; private fine?: Fine; private size = 1; private middle = new T.Vector3(); private reach = 1; private gone = false;
  constructor(name: string, base: Hide, /** fetches the detailed one, on the same bones */ finer?: () => Promise<Hide>) {
    this.base = base; if (!base.geometry.index) return; /* only bones: nothing to make lighter */ this.light = pile(base.geometry, undefined); base.geometry.computeBoundingBox(); const b = base.geometry.boundingBox!, s = b.getSize(new T.Vector3()); this.size = Math.max(s.x, s.y, s.z); b.getCenter(this.middle); this.reach = s.length() * .9;
    if (typeof window === 'undefined') return;
    void lists(name).then(l => { if (this.gone || !l) return; this.unpile(this.light!); this.light = pile(base.geometry, l); });
    if (finer) this.fine = { name, px: 0, last: 0, state: 'none', bytes: 0, guess: 24 * 1048576, drop: () => { const w = this.worn; this.worn = undefined; if (w) { this.unpile(w.pile); shed(w.of); } }, fetch: async () => { const [of, l] = await Promise.all([finer(), lists('detail/' + name)]); if (this.gone) { shed(of); return 0; } this.worn = { of, pile: pile(of.geometry, l) }; return weigh(of.geometry, [of.material.map]); } };
  }
  /** Once it stands where it is drawn. One that has lost a part keeps the model it was given. */
  fit(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, picked = false) {
    const { base, light } = this, whole = mesh.geometry === base.geometry; mesh.onBeforeRender = mesh.onBeforeShadow = nothing; if (mesh.userData.lent) { mesh.userData.lent = false; mesh.material.map = base.material.map; } // only what was put on here: the field guide puts on others
    if (!light || !whole || !sight.on || closeup.on) return; mesh.updateMatrix(); const e = mesh.matrix.elements, { x, y, z } = V.copy(this.middle).applyMatrix4(mesh.matrix), k = Math.sqrt(Math.max(e[0] ** 2 + e[1] ** 2 + e[2] ** 2, e[4] ** 2 + e[5] ** 2 + e[6] ** 2)), r = this.reach * k;
    const inside = seen(x, y, z, r); if (!inside && !(mesh.castShadow && shades(x, y, z, r))) { mesh.visible = false; return; }
    const px = pixels(this.size * k, x, y, z, picked), off = slack(), w = this.worn; if (inside && this.fine && graphics.now.detail && PLAIN * px > off) finery.want(this.fine, px);
    const near = w && PLAIN * px > off, { geometry, levels } = near ? w.pile : light; mesh.geometry = geometry; if (near) { mesh.material.map = w.of.material.map; mesh.userData.lent = true; }
    const pick = (most: number, last: number) => { let l = last; while (l && levels[l].e * px > most && !(near && l === 1 && .7 * PLAIN * px <= most)) l--; return levels[l]; };
    // The last list of a detailed model is for its shadow.
    const own = pick(off, near && levels.length > 2 ? levels.length - 2 : levels.length - 1), shade = near ? levels[levels.length - 1] : pick(off * SOFT, levels.length - 1);
    mesh.onBeforeShadow = () => geometry.setDrawRange(shade.from, shade.count); mesh.onBeforeRender = (_r, _s, camera) => { const l = camera.layers.mask & 1 << CAST ? shade : own; geometry.setDrawRange(l.from, l.count); };
  }
  private unpile({ geometry: g }: Pile) { for (const k in g.attributes) g.deleteAttribute(k); g.dispose(); }
  /** Lets go of its levels. The model itself is whoever's who made this. */
  dispose() { this.gone = true; if (this.fine) finery.forget(this.fine); if (this.light) this.unpile(this.light); }
}
const nothing = () => {}, shed = (m: Hide) => { m.geometry.dispose(); m.material.map?.dispose(); m.material.normalMap?.dispose(); m.material.dispose(); };
/** Up to how many pixels tall each level is used at `high`, for scripts/check-lods.ts. */
export function sizes(errors: number[], fine: boolean) { const off = OFF[2]; let e = fine ? PLAIN : 0; return { first: off / (.7 * PLAIN), plain: off / PLAIN, light: errors.map(x => off / (e = Math.max(x, e * 1.1))) }; }
