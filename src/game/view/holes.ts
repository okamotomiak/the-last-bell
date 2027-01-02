// Where sappers dig: the hole and its spoil, the ridge of earth that creeps to the wall over their gallery, and the pit that opens under it.
// All of it follows from the recorded events and the tick, so a jump in the replay shows the same.
import { burning } from './airGlow.ts';
import * as THREE from 'three';
import { Batch, HOME, pen } from './batch.ts';
import { boulderGeo, COL } from './shapes.ts';
import { fitKit, loadKit } from './field-kit.ts';
import { DELVE, ENTER, FILLING, GALLERY, grown, PIT, SAP } from '../../sim/sapping.ts';
import { HZ, type SimEvent } from '../../sim/tune.ts';
import type { V3 } from '../../sim/model.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../recording.ts';
import { hash } from '../../sim/math.ts';
import { live } from './live.ts';
import { Clods, hollowMaterial, Patches, shafts } from './earth.ts';
import { Heave, type Turf } from './heave.ts';
import { WallFace } from './wallFace.ts';

/** How deep he stands in it by the time he goes under. */
const SUNK = .8;
export { FILLING };
/** Since when a mason has been at the filling without a break, or -1 when he is not at it. */
export function fillingSince(r: Recording, id: string, tick: number) {
  const idx = indexOf(r), note = idx.note(id, tick); if (note?.reason !== 'Filling in the hole') return -1;
  const told = idx.notes.get(id)!; let k = told.indexOf(note); while (k > 0 && told[k - 1].reason === note.reason) k--; return told[k].tick;
}
/** Rubble goes in when he sets a stone down or strikes it, not in between: the first such moment from `t` on. */
function struckAt(t: number, from: number) { const at = t - from; if (from < 0 || at < 0) return t; const k = at % FILLING.beat, lands = FILLING.set + FILLING.lands; return t - k + ([LAID + 2, lands, lands + FILLING.blow].find(c => c >= k) ?? FILLING.beat + LAID + 2); }
/** He goes down by steps, each on the stroke that earns it, and settles into it: not a slide. */
function sunk(d: Dug, tick: number) {
  let y = 0; for (const th of [.02, .3, .55, .8]) { const at = d.work.find(w => w[1] >= th)?.[0]; if (at !== undefined && tick >= at) y += SUNK / 4 * seg(tick, at, at + 9) + .08 * Math.sin(Math.PI * seg(tick, at + 3, at + 21)); }
  return y;
}
export interface Dug { at: V3; to: V3; long: number; from: number; open: number; lit: number; /** from when until when nobody dug, because somebody had come down after them */ holds: [number, number][]; end: number; how: string; /** strokes and spadefuls: the tick, how much of the hole there is after it, and who did it */ work: [number, number, string][]; /** how full the break into the gallery is, and since when */ fills: [number, number][]; /** where a mason breaks into the gallery from above, and since when */ over?: V3; since?: number; masons?: Set<string>; /** where the stone that caved it in came down */ hit?: V3 }
const known = new WeakMap<Recording, { n: number; map: Map<string, Dug> }>();
export function holesOf(r: Recording) {
  const all = indexOf(r).mines; let k = known.get(r); if (!k || k.n > all.length) known.set(r, k = { n: 0, map: new Map() });
  for (; k.n < all.length; k.n++) {
    const e: SimEvent = all[k.n], h = e.hole!; let d = k.map.get(h.id);
    if (!d) k.map.set(h.id, d = { at: h.at, to: h.to, long: Math.hypot(h.to[0] - h.at[0], h.to[2] - h.at[2]), from: e.tick, open: -1, lit: -1, holds: [], end: Infinity, how: '', work: [], fills: [] });
    if (h.step === 'kept') { const w = h.was!; Object.assign(d, { from: w.from, open: w.open, lit: w.lit, holds: (w.holds ?? []).map(([a, b]) => [a, b >= 1e9 ? Infinity : b]), end: w.end ?? Infinity, how: w.how ?? '', over: w.over, since: w.since, work: [[w.from - 60, h.dug, ''], [w.from - 30, h.dug, '']] }); }
    else if (h.step === 'fill' && Math.hypot(e.pos[0] - d.at[0], e.pos[2] - d.at[2]) > .5) { d.over ??= e.pos; d.since ??= e.tick; (d.masons ??= new Set()).add(e.id); d.fills.push([e.tick, 1 - (h.dug ?? 1)]); } else if (h.step === 'stroke' || h.step === 'fill') d.work.push([e.tick, h.dug ?? 0, e.id]); else if (h.step === 'under') { d.open = e.tick; d.work.push([e.tick, 1, e.id]); } else if (h.step === 'lit') d.lit = e.tick; else if (h.step === 'enter') { if (!(d.holds.at(-1)?.[1] === Infinity)) d.holds.push([e.tick, Infinity]); } else if (h.step === 'resume') { const k = d.holds.at(-1); if (k) k[1] = e.tick; } else if (h.step !== 'dig' && h.step !== 'clash') { d.end = e.tick; d.how = h.step; if (h.step === 'crushed') d.hit = [e.pos[0], d.at[1], e.pos[2]]; }
  }
  return k.map.values();
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** Where the ridge starts, clear of the mouth, and how often the man below shoves the ground up. */
const MOUTH = .78, LURCH = 45;
/** Nobody shoves while they fight down there. He ends the shove he is at, and begins again with a whole one: so the ridge never slips back, and
 *  is the same live, when nobody knows yet that they will come, as in the replay. */
const beatAt = (t: number) => Math.ceil(t / LURCH) * LURCH, still = (d: Dug, tick: number) => d.holds.some(([a, b]) => tick >= beatAt(a) && tick < beatAt(b));
/** Ticks since they got to the wall in which somebody worked there. */
const worked = (d: Dug, there: number, tick: number) => tick - there - d.holds.reduce((n, [a, b]) => n + Math.max(0, Math.min(tick, b) - Math.max(there, a)), 0);
/** How far the ridge has got as it is seen: he stops, gathers himself and shoves, which is the same pace on the whole as the sim's. */
function heaved(d: Dug, tick: number) {
  const front = (d: Dug, t: number) => reached(d.holds.length ? { ...d, holds: d.holds.map(([a, b]) => [beatAt(a), beatAt(b)]) } : d, t);
  const beat = Math.floor(tick / LURCH), u = Math.min(1, (tick - beat * LURCH) / 9), a = front(d, beat * LURCH), b = front(d, (beat + 1) * LURCH), k = seg(u, 0, 1), far = tick >= d.end ? front(d, tick) : a + (b - a) * k;
  return { beat, u, far, heave: still(d, tick) ? 0 : Math.sin(Math.PI * Math.min(1, (tick - beat * LURCH) / 26)) - .25 * Math.sin(Math.PI * seg(tick - beat * LURCH, 24, 40)) };
}
/** How much of the hole is there at this tick, 0 to 1. */
export function dugAt(d: Dug, tick: number) { let was = 0, now = 0, at = d.from; for (const [t, by] of d.work) { if (t > tick) break; was = now; now = by; at = t; } return was + (now - was) * seg(tick, at, at + 7); }
export const front = (d: Dug, tick: number) => reached(d, tick);
const reached = (d: Dug, tick: number) => tick < d.open || d.open < 0 ? 0 : grown(d, Math.min(tick, d.end)) * d.long;
/** Whether there is an open hole at that spot for soldiers to go down. */
export const opensAt = (r: Recording, x: number, z: number, tick: number) => [...holesOf(r)].some(d => d.open >= 0 && tick >= d.open && tick < d.end && Math.hypot(d.at[0] - x, d.at[2] - z) < DELVE.aim);
/** The ridge comes up short of the wall, at its foot: since when it has been there, or -1. */
const SHORT = .42;
const arrived = (d: Dug, tick: number) => d.open >= 0 && tick >= d.open && heaved(d, Math.min(tick, d.end)).far >= d.long - SHORT ? born(d, d.long - SHORT, tick) : -1;
/** How long after the blow the cave-in gets back to the mouth: it runs along the gallery from where the stone struck. */
const RUNS = 8;
const reaches = (d: Dug) => d.hit && Math.hypot(d.hit[0] - d.at[0], d.hit[2] - d.at[2]) >= 1.3 ? Math.hypot(d.hit[0] - d.at[0], d.hit[2] - d.at[2]) : 0;
/** The first tick at which the ridge had got `s` metres. */
function born(d: Dug, s: number, tick: number) { let a = d.open, b = Math.min(tick, d.end); while (b - a > 1) { const m = (a + b) / 2 /* the tick may be between two: halving whole numbers would never end */; if (heaved(d, m).far < s) a = m; else b = m; } return b; }
/** The defenders' stones thrown while somebody is down a hole: drawn large (see HoleArt), so that the blow can be seen. All of it is known
 *  when the stone is loosed, so that it looks the same live and on the way back through the replay. */
function shots(r: Recording, d: Dug, tick: number) { return d.open < 0 ? [] : r.bodies.filter(b => b && b.kind === 'boulder' && b.side !== 'raid' && b.born >= d.open && b.born < d.end && tick >= b.born && tick < b.died); }
/** How high a man at x, z has to step to be on the fallen blocks there and not in them. It comes and goes over a stride. */
function onBlocks(r: Recording, ground: number, x: number, z: number, tick: number) {
  let up = 0; const fi = frameAt(r, tick);
  for (const b of r.bodies) { if (!b || b.kind !== 'stone' || b.slot < 0 || tick < b.born || tick >= b.died || !pose(r, b.slot, tick, fi, B)) continue;
    const w = 1 - seg(Math.hypot(B[0] - x, B[2] - z), Math.min(b.dims[0], b.dims[2]) / 2, Math.min(b.dims[0], b.dims[2]) / 2 + .35), top = B[1] + b.dims[1] / 2 - ground; if (w > 0 && top < .9) up = Math.max(up, top * w); }
  return up;
}
/** His body is seen to go down between two records, a tick or two after he goes under: until it is there he is still drawn lower by the rest. */
const LAGS = 4;
/** How much lower than his body somebody is drawn who stands or lies in a hole. `rests` is how high his middle is on level ground. */
export function standsIn(r: Recording, x: number, y: number, z: number, tick: number, rests: number) {
  for (const d of holesOf(r)) {
    if (tick < d.from || (tick >= d.end && (d.how === 'filled' || d.how === 'crushed'))) continue;
    if (d.how === 'fall' && tick > d.end) { const far = Math.hypot(d.to[0] - x, d.to[2] - z), on = 1 - seg(far, .6, 1.5); // over the heap and the blocks that rolled out of it, not through them
      const up = Math.max(on > 0 ? .45 * on * seg(tick, d.end + 30, d.end + 180) : 0, far < 4 ? onBlocks(r, d.to[1], x, z, tick) : 0); if (up > 0) return -up; }
    if (d.open >= 0 && tick >= d.open + LAGS && rests > .4) continue; // once a man is under, the sim itself lowers whoever goes in or comes out
    const far = Math.hypot(d.at[0] - x, d.at[2] - z); if (far >= .9) continue;
    return Math.max(0, sunk(d, tick) * (1 - seg(far, .3, .9)) - Math.max(0, d.at[1] + rests - y)); // once he goes under, his body itself is down there
  }
  return 0;
}

const EARTH = ['#3f2f22', '#4b3929', '#574431', '#63503b'].map(c => new THREE.Color(c)), CAP = 2400, HOLES = 40, TURN = 6.283;
const BOULDER = new THREE.Color(COL.boulder);
const CRACK = new THREE.Color('#140d08'), BLOCKS = 160, B = new Float32Array(POSE), B2 = new Float32Array(POSE), ROCK = new THREE.Color('#87827a'), FLAME = ['#ff5a14', '#ff8a1e', '#ffc23a'].map(c => new THREE.Color(c)), FIRE = 420;
/** Where his hands are before him when they are down at a stone, and when in the beat it leaves the heap and is laid. */
const UP = new THREE.Vector3(0, 1, 0), /** how far a crack is drawn off the stone */ OUT = .012, /** metres between two points of it */ FINE = .028, /** ticks from the thump until the stone begins to split */ CRACKS = 10, /** how far before him his hands take a stone and leave it, and how big it is in them */ SETS = .54, HELD = .18, TAKEN = 22, LAID = 56 /* he lets go of it, see folkCues */, ROUND = 32, PALE = new THREE.Color('#c9c7bf');
const M = new THREE.Matrix4(), ROLL = new THREE.Quaternion(), Q = new THREE.Quaternion(), E = new THREE.Euler(), T = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
/** The turf over the gallery, cut across: how far out each line of it lies, and how high it stands there. Split along the top. */
const ACROSS = [-.54, -.36, -.17, 0, .17, .36, .54], RISE = [-.04, .36, .78, .94, .78, .36, -.04] /* a rounded back: with a sharp one any row that jumps is a spike */, ROWS = .14, /** corners of the cracks in all walls together */ SKIN = 18000;
/** While the props go in under the wall: every so many ticks the man below knocks one home. */
const KNOCK = 30, FIRST = 30, KNOCKS = 9;
const knocked = (hitAt: number) => hitAt < FIRST ? { n: 0, age: -1 } : { n: Math.min(KNOCKS, Math.floor((hitAt - FIRST) / KNOCK) + 1), age: hitAt - FIRST - (Math.min(KNOCKS, Math.floor((hitAt - FIRST) / KNOCK) + 1) - 1) * KNOCK };
/** The mouths that are really open: the ground and the grass leave them out, and one looks down into the earth (x, y, z, how wide). */
const MOUTHS = 12, mouths = { value: Array.from({ length: MOUTHS }, () => new THREE.Vector4()) };
function pierce(m: THREE.Material) {
  const wide = m.customProgramCacheKey().startsWith('earth-patch') ? 1 : 1.05 /* the turf ends under the loose earth on it, or a thread of it shows all round */;
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '-pits';
  m.onBeforeCompile = (s, gl) => { was.call(m, s, gl); s.uniforms.mouths = mouths;
    s.vertexShader = 'varying vec3 mouthAt;\n' + s.vertexShader.replace('#include <project_vertex>', `vec4 pitPoint = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        pitPoint = instanceMatrix * pitPoint;
      #endif
      mouthAt = (modelMatrix * pitPoint).xyz;
      #include <project_vertex>`);
    s.fragmentShader = `varying vec3 mouthAt; uniform vec4 mouths[${MOUTHS}];\n/* nobody digs a circle */ float brink(vec2 p, float seed) { float a = atan(p.y, p.x); return 1. + .035 * sin(a * 3. + seed * 5.) + .03 * sin(a * 7. + 1.) + .02 * sin(a * 17.); }\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      for (int i = 0; i < ${MOUTHS}; i++) if (mouths[i].w > 0. && abs(mouthAt.y - mouths[i].y) < .7 && distance(mouthAt.xz, mouths[i].xz) < mouths[i].w * ${wide.toFixed(2)} * brink(mouthAt.xz - mouths[i].xz, mouths[i].x)) discard;`); };
  m.needsUpdate = true;
}
/** Down the side of a hole: how wide it is there and how far down (of its depth). This is the break where a wall went down, which
 * is as wide and as deep as the one the timber falls into (PIT in sapping.ts). */
const BREAK = [[1.17, -.012], [1.03, -.02], [.96, -.2], [.91, -.45], [.85, -.7], [.77, -.88], [.62, -.97], [.3, -1], [0, -.97]] as const, ROUNDS = 30, FALLEN = 1.2;
function bowl(side: readonly (readonly [number, number])[], rough: number, key: number) {
  const at: number[] = [], tri: number[] = [], last = side.length - 1, n = (i: number, j: number) => i * ROUNDS + j % ROUNDS;
  for (let i = 0; i <= last; i++) for (let j = 0; j < ROUNDS; j++) { const a = j / ROUNDS * TURN, [w, y] = side[i], k = i && i < last ? rough : 0, lump = .6 * Math.sin(a * 3 + key + i * .5) + .4 * Math.sin(a * 7 + key * 2 - i) + (hash(i * 31 + j, key) - .5), r = w * (1 - k * (.5 + .5 * lump)); at.push(Math.sin(a) * r, y + (i > 1 && i < last ? k * .5 * (hash(i * 17 + j, key + 1) - .5) : 0), Math.cos(a) * r); }
  for (let i = 0; i < last; i++) for (let j = 0; j < ROUNDS; j++) tri.push(n(i, j), n(i, j + 1), n(i + 1, j), n(i, j + 1), n(i + 1, j + 1), n(i + 1, j)); // it is looked at from within
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(tri); g.computeVertexNormals(); return g;
}
/** How far down the break is, so far from its middle. */
const low = (r: number) => PIT.deep * (1 - seg(r / FALLEN, .74, 1));
/** Layers of dark in a pit, one under the other: whoever goes down is lost in them by and by. */
const GLOOM = [.3, .5, .7, .9, 1.15, 1.45];
/** A disc that is clear at its edge, so that it draws no line on the side of the pit. */
function haze() {
  const g = new THREE.RingGeometry(0, 1, 20, 4).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = 1 - seg(Math.hypot(p.getX(i), p.getZ(i)), .5, 1); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g;
}
export class HoleArt {
  group = new THREE.Group(); private clods = new Clods({ heaps: 1000, clods: 2800, crumbs: 2600 }); private strewn = new Patches(280); private pits = new Patches(HOLES); private lumps: THREE.InstancedMesh; private fire: THREE.InstancedMesh; private stone: THREE.InstancedMesh; private shade: THREE.InstancedMesh; private round = new Batch(boulderGeo(), { cap: ROUND }); private heave = new Heave(); private turf: THREE.Mesh; private side: THREE.InstancedMesh; private basin: THREE.InstancedMesh; private gloom: THREE.InstancedMesh; private ng = 0; private nm = 0; private nb = 0; private open = 0; private seen = 0; private nt = 0; private ns = 0; private nsh = 0; private n = 0; private nf = 0; private last: Recording | null = null; private was = ''; /** where nothing grows any more: middle, radius, middle. A new list each time it changes */ mouths: readonly V3[] = [];
  constructor() {
    const g = new THREE.IcosahedronGeometry(1, 0), c = new THREE.CircleGeometry(1, 11).rotateX(-Math.PI / 2);
    this.lumps = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), CAP);
    this.lumps.setColorAt(0, EARTH[0]); this.fire = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5).translate(0, .5, 0), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .72, blending: THREE.AdditiveBlending, depthWrite: false }), FIRE); this.fire.setColorAt(0, FLAME[0]); this.fire.onBeforeRender = () => burning(this.fire, .5); this.stone = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: ROCK, roughness: 1, flatShading: true }), BLOCKS);
    this.shade = new THREE.InstancedMesh(c, new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: .5, depthWrite: false }), 8);
    this.side = shafts(MOUTHS); this.basin = new THREE.InstancedMesh(bowl(BREAK, .1, 8), hollowMaterial(), MOUTHS); this.gloom = new THREE.InstancedMesh(haze(), new THREE.MeshBasicMaterial({ color: '#0b0705', vertexColors: true, transparent: true, opacity: .3, depthWrite: false }), MOUTHS * GLOOM.length);
    for (const m of [this.lumps, this.fire, this.stone, this.shade, this.side, this.basin, this.gloom]) { m.count = 0; m.visible = false; m.frustumCulled = false; m.raycast = () => {}; m.receiveShadow = m !== this.side && m !== this.basin /* the ground over it would shade all of it */; this.group.add(m); } this.lumps.castShadow = this.stone.castShadow = true; this.pits.mesh.renderOrder = 2; this.group.add(this.heave.mesh, this.strewn.mesh, this.pits.mesh, this.clods.group, this.round.mesh);
    const skin = new THREE.BufferGeometry(); for (const a of ['position', 'color']) skin.setAttribute(a, new THREE.BufferAttribute(new Float32Array(SKIN * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.turf = new THREE.Mesh(skin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide /* the skin is wound inside out and a crack is not: a crack in a wall throws no shadow on it */ })); this.turf.frustumCulled = false; this.turf.raycast = () => {}; this.turf.receiveShadow = this.turf.castShadow = true; this.group.add(this.turf); if (typeof document !== 'undefined') loadKit('yard').then(kit => fitKit(kit, 'body', { boulder: this.round })).catch(() => {}); // the textured rock the painter draws with
  }
  /** A crack in the stones of a wall: through `pts` (metres aside, metres up), opened as far as `far` segments, tapering to its tip. It keeps to the stones and ends where they do. */
  private crack(wall: WallFace, pts: [number, number][], far: number, wide: number, key: number) {
    const pos = this.turf.geometry.attributes.position as THREE.BufferAttribute, col = this.turf.geometry.attributes.color as THREE.BufferAttribute, end = Math.min(far, pts.length - 1); let was: { p: V3; n: V3; w: number; l: number; r: number } | undefined, a0: V3 | undefined, b0: V3 | undefined;
    for (let j = 0; j < end; j++) { const [a, h] = pts[j], [c, e] = pts[j + 1], u = Math.min(1, end - j), steps = Math.max(1, Math.ceil(Math.hypot(c - a, e - h) / FINE));
      for (let i = j ? 1 : 0; i <= steps; i++) { const v = Math.min(u, i / steps), n = key + j * 40 + i, spot = wall.on(a + (c - a) * v + (i % steps ? .016 * (hash(n, 86) - .5) : 0), h + (e - h) * v); if (!spot) return;
        const w = wide * Math.max(.07, 1 - (j + v) / end), now = { ...spot, w, l: w * (.45 + .9 * hash(n, 87)), r: w * (.45 + .9 * hash(n, 88)) };
        if (was) { const d: V3 = [now.p[0] - was.p[0], now.p[1] - was.p[1], now.p[2] - was.p[2]], long = Math.hypot(...d); if (long > .14) return; // another stone, well behind this one or before it
          if (long < 1e-4) continue; const at = (q: typeof now, s: number): V3 => { const [x, y, z] = q.n, to = (t: number): V3 => [q.p[0] + (y * d[2] - z * d[1]) * t, q.p[1] + (z * d[0] - x * d[2]) * t, q.p[2] + (x * d[1] - y * d[0]) * t]; let t = s / long; for (let i = 0; i < 3 && !wall.under(to(t), q.n); i++) t *= .4 /* not past the edge of the stone */; const e = to(t); return [e[0] + x * OUT, e[1] + y * OUT, e[2] + z * OUT]; };
          if (this.nt + 6 > SKIN) return; const p = a0 ?? at(was, was.l), q = b0 ?? at(was, -was.r), g = at(now, now.l), o = at(now, -now.r); a0 = g; b0 = o; for (const m of [p, q, g, q, o, g]) { pos.setXYZ(this.nt, ...m); col.setXYZ(this.nt++, CRACK.r, CRACK.g, CRACK.b); } }
        was = now; if (v >= u) break; } }
  }
  private flame(x: number, y: number, z: number, w: number, h: number, key: number) { if (this.nf >= FIRE || w < .008) return; M.compose(P.set(x, y, z), Q.setFromEuler(E.set((hash(key, 2) - .5) * .5, hash(key, 3) * 6.28, (hash(key, 4) - .5) * .5)), S.set(w, h, w)); this.fire.setMatrixAt(this.nf, M); this.fire.setColorAt(this.nf++, FLAME[Math.floor(hash(key, 7) * 3)]); }
  /** Tongues of flame that leap and die, and sparks that go up from them. */
  private blaze(x: number, y: number, z: number, wide: number, tick: number, key: number, by: number) {
    for (let i = 0; i < 9; i++) { const u = (tick / 26 + hash(key + i, 41)) % 1, k = Math.sin(Math.PI * u) * by, a = i * 2.4, o = wide * Math.sqrt(i / 9), lick = 1 + .35 * Math.sin(tick * (.55 + .3 * hash(key + i, 46)) + i * 2) /* no tongue holds its shape */, sway = .06 * Math.sin(tick * .23 + i * 1.7); this.flame(x + Math.sin(a) * o + sway, y, z + Math.cos(a) * o, .13 * k / lick, (.35 + .5 * hash(key + i, 42)) * k * lick, key + i + (tick >> 2) % 7); this.flame(x + Math.sin(a) * o + sway * 1.8, y + .03, z + Math.cos(a) * o, .06 * k, (.2 + .25 * hash(key + i, 42)) * k / lick, key + i + 500 + (tick >> 1) % 11); }
    for (let i = 0; i < 10; i++) { const n = tick / 50 + hash(key + i, 43), u = n % 1, j = key + i + Math.floor(n) * 17; this.flame(x + (hash(j, 44) - .5) * (wide + u * .6), y + .2 + u * 1.3, z + (hash(j, 45) - .5) * (wide + u * .6), .022 * (1 - u) * by, .07, j); }
  }
  /** A bit of earth. What has a colour of its own (rock, turf, a crack) is a plain lump, all else a clod like those of the craters (earth.ts), its middle where the lump's would be. */
  private lump(x: number, y: number, z: number, w: number, h: number, key: number, color?: THREE.Color) { if (h < .01) return; if (!color) { this.clods.clod(x, y - w * .22, z, w, key); return; } if (this.n >= CAP || w < .015) return; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, hash(key, 3) * 6.28, 0)), S.set(w * (.85 + .4 * hash(key, 5)), h, w)); this.lumps.setMatrixAt(this.n, M); this.lumps.setColorAt(this.n++, color); }
  /** A break in the ground, drawn flat with its depth worked out for each pixel. */
  private pit(at: V3, r: number, deep: number, seed: number, y = .024) { this.pits.put('pit', at[0], at[1] + y, at[2], r, deep, seed); }
  /** Earth thrown up in a ring round a hole. `high` says how much of it lies on a side, `k` how much there is yet, `hops` how far each bit of it is thrown up just now. */
  private ring(x: number, y: number, z: number, r: number, h: number, key: number, high: (a: number) => number, k: (i: number) => number, hops: (i: number) => number = () => 0, n = Math.round(r * 19)) {
    for (let i = 0; i < n; i++) { const a = (i + .5 * hash(key + i, 1)) / n * TURN, out = r + .16 * (hash(key + i, 2) - .3), g = k(hash(key + i, 4)), up = high(a); this.clods.heap(x + Math.sin(a) * out, y, z + Math.cos(a) * out, (.27 + .13 * hash(key + i, 6)) * (.5 + .5 * g) * (.7 + .3 * up), h * (.55 + .7 * hash(key + i, 8)) * up * g, key + i); }
    for (let i = 0; i < n * 3.4; i++) { const u = hash(key + i, 41), a = hash(key + i, 42) * TURN, out = r - .14 + .62 * u, g = k(hash(key + i, 43)), up = high(a), on = Math.max(0, 1 - Math.abs(out - r) / .3); this.clods.clod(x + Math.sin(a) * out, y + h * .7 * on * up * g + hops(hash(key + i, 9)), z + Math.cos(a) * out, (.045 + .115 * hash(key + i, 44) ** 1.7) * (1.1 - .4 * u) * g, key + 60 + i); }
    for (let i = 0; i < n * 3.2; i++) { const u = hash(key + i, 51), a = hash(key + i, 52) * TURN, out = r - .1 + 1.05 * u * u, g = k(hash(key + i, 53)), on = Math.max(0, 1 - Math.abs(out - r) / .3); this.clods.clod(x + Math.sin(a) * out, y + h * .75 * on * high(a) * g + hops(hash(key + i, 10)), z + Math.cos(a) * out, (.014 + .026 * hash(key + i, 54)) * g, key + 160 + i); }
  }
  /** A mouth one can look into, `deep` metres down to where he stands. */
  private mouth(at: V3, r: number, deep: number, seed: number) { if (r < .05) return; if (this.open >= MOUTHS) return this.pit(at, r, deep, seed);
    this.side.setMatrixAt(this.nm++, M.compose(P.set(at[0], at[1], at[2]), Q.identity(), S.set(r, deep, r))); mouths.value[this.open++].set(at[0], at[1], at[2], r);
    for (const y of GLOOM) if (y < deep) this.gloom.setMatrixAt(this.ng++, M.compose(P.set(at[0], at[1] - y, at[2]), Q.identity(), S.set(r * .97, 1, r * .97))); }
  /** Where the ground fell in, open too, so that whatever stands or lies in it is seen down to its foot. */
  private fell(at: V3, k: number, seed: number) { const r = FALLEN * k; if (r < .05) return; if (this.open >= MOUTHS) return this.pit(at, r, PIT.deep * k, seed, .02);
    this.basin.setMatrixAt(this.nb++, M.compose(P.set(at[0], at[1], at[2]), Q.setFromAxisAngle(UP, seed * TURN), S.set(r, PIT.deep * k, r))); mouths.value[this.open++].set(at[0], at[1], at[2], r); }
  /** The ground and the grass of the yard as it is now (it is built anew now and then) learn to leave the mouths out. */
  private pierced() { let top: THREE.Object3D = this.group; while (top.parent) top = top.parent;
    top.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material; if (m?.customProgramCacheKey && o !== this.pits.mesh && (o.name.startsWith('Grass ') || m.customProgramCacheKey().includes('-ground-contact') || m.customProgramCacheKey().startsWith('earth-patch') /* earth strewn about it, and old craters */ || (o as THREE.Mesh).geometry.type === 'CircleGeometry' && (m as THREE.MeshStandardMaterial).alphaMap /* the bruises of the turf */) && !m.customProgramCacheKey().includes('-pits')) pierce(m); }); }
  /** The blocks the pit takes do not vanish: each drops from where it was last and lies in a heap in the gap. */
  private rubble(r: Recording, d: Dug, tick: number) {
    let i = 0; for (const b of r.bodies) {
      if (!b || b.kind !== 'stone' || b.slot < 0 || b.died <= d.end || b.died > d.end + SAP.gulps * SAP.sink || b.died > tick || this.ns >= BLOCKS) continue;
      if (!pose(r, b.slot, b.died - 1, frameAt(r, b.died - 1), B) || Math.hypot(B[0] - d.to[0], B[2] - d.to[2]) > 2.2) continue;
      const k = b.slot * 13, age = (tick - b.died) / HZ, rest = d.to[1] + .08 - low(Math.hypot(B[0] + (hash(k, 52) - .5) * .9 - d.to[0], B[2] + (hash(k, 53) - .5) * 1.5 - d.to[2])) + .16 * hash(k, 51) * (i++ % 3), y = Math.max(rest, B[1] - 4.9 * age * age), down = Math.max(0, Math.min(1, (B[1] - y) / Math.max(.05, B[1] - rest)));
      M.compose(P.set(B[0] + (hash(k, 52) - .5) * .9 * down, y, B[2] + (hash(k, 53) - .5) * 1.5 * down), Q.setFromEuler(E.set((hash(k, 54) - .5) * 1.1 * down, hash(k, 55) * 6.28 * down, (hash(k, 56) - .5) * 1.1 * down)), S.set(b.dims[0] * .9, b.dims[1] * .9, b.dims[2] * .9)); this.stone.setMatrixAt(this.ns++, M);
    }
  }
  /** The very stone he carries, mesh and colour (see painter), so that it does not turn into another as he sets it down. */
  private rock(x: number, y: number, z: number, w: number, key: number, turn?: Float32Array, roll = 0, yaw?: number) { pen.reset(); pen.tint(BOULDER); if (yaw !== undefined) pen.heat = HOME; /* lit as it is in his hands */ if (turn) Q.set(turn[3], turn[4], turn[5], turn[6]).normalize(); else if (yaw !== undefined) Q.setFromEuler(T.set(-roll, yaw, 0, 'YXZ')); else Q.setFromEuler(E.set(0, hash(key, 3) * 6.28, 0)); if (roll && yaw === undefined) Q.premultiply(ROLL.setFromEuler(E.set(roll, 0, roll * .6))); this.round.put(M.compose(P.set(x, y, z), Q, S.setScalar(w))); }
  /** A length of a crack, from `a` toward `b` as far as it has opened. */
  private split(a: V3, b: V3, open: number, w: number) { if (this.n >= CAP || open <= 0) return; S.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const long = S.length() * open; M.compose(P.set(a[0], a[1], a[2]).addScaledVector(S.normalize(), long / 2), Q.setFromUnitVectors(UP, S), S.set(w, long * .72, w)); this.lumps.setMatrixAt(this.n, M); this.lumps.setColorAt(this.n++, CRACK); }
  /** The ground of the yard that is shown, for the turf that is heaved up. */
  on(land: Turf | undefined) { if (this.heave.on(land)) this.was = '-'; }
  /** The mangonel's stone on its way over, and where it ends: it drives down into the break and stays there, half buried. */
  private shot(r: Recording, d: Dug, tick: number) {
    const gone = tick - d.end;
    for (const b of shots(r, d, tick)) { if (!b) continue;
      if (!pose(r, b.slot, tick, frameAt(r, tick), B)) continue;
      if (tick < d.end + 6) this.round.mesh.castShadow = false; // one shadow, the one under it that closes on it: the sun's lay off to one side
      const size = b.dims[0] * (1 + 1.5 * seg(tick, b.born, b.born + 40));
      let x = B[0], y = B[1] + (size - b.dims[0]) * (d.how === 'crushed' ? seg(tick, d.end - 6, d.end + 6) : 1) * (B[1] < d.at[1] + size ? 1 : 0), z = B[2], roll = 0;
      // the one that broke the gallery in stays where it struck (at the mouth the sim itself wedges it there)
      const at = reaches(d) ? d.hit! : d.at;
      if (d.how === 'crushed' && gone >= 0 && Math.hypot(x - at[0], z - at[2]) < 1.5) {
        const sink = Math.min(1, gone / 3) /* stopped */;
        x += (at[0] - x) * sink; z += (at[2] - z) * sink; y += (at[1] - size * .08 - y) * sink; /* it stands proud of the break it plugs */ y += size * (-.1 * Math.sin(Math.PI * seg(gone, 0, 8)) + .08 * Math.sin(Math.PI * seg(gone, 8, 19))) /* it drives in deeper than it stays, comes up a little and settles */; roll = .12 * seg(gone, 3, 16);
      }
      this.rock(x, y, z, size, 7, B, roll);
    }
  }
  /** Where it strikes: the ground is punched in, the rim of the break jumps and lies back, sods turn over, cracks shoot out. */
  private crater(at: V3, gone: number, key: number) {
    const [x, y, z] = at, jump = Math.sin(Math.PI * Math.min(1, (gone + 3) / 19)) /* on the very tick it strikes */; this.pit(at, .72 * seg(gone, 0, 3), .5, hash(key, 20), .03);
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, o = .5 + .3 * seg(gone, 0, 8) + .12 * hash(key + i, 14), w = .14 + .11 * hash(key + i, 15); this.lump(x + Math.sin(a) * o, y + .02 + jump * (.18 + .22 * hash(key + i, 16)), z + Math.cos(a) * o, w, w * (.75 - .35 * jump) * seg(gone, 0, 3), key + 3000 + i); }
    for (let i = 0; i < 8; i++) { const a = i * .785 + hash(key + i, 17), u = seg(gone, 0, 24), o = .5 + (.7 + .7 * hash(key + i, 18)) * u; this.heave.sod(x + Math.sin(a) * o, y + .08 + .9 * u * (1 - u) * 2, z + Math.cos(a) * o, .15 * seg(gone, 0, 3), a, 7 * u * (1 - u) + .35, key + 3050 + i); }
    for (let i = 0; i < 7; i++) { const line: V3[] = [], wide: number[] = []; for (let j = 0; j < 9; j++) { const a = i * .9 + .5 * hash(key + i, 19) + (hash(key + i * 9 + j, 20) - .5) * .25, o = .8 + j * .13; line.push([x + Math.sin(a) * o, y + .018, z + Math.cos(a) * o]); wide.push((.034 - .0036 * j) * seg(gone, j * .7, j * .7 + 2)); } this.heave.rift(line, wide); }
  }
  /** The stones he lays in (the hammer goes to his belt meanwhile, see people.ts). All where his hands are in folkPoses, so that nothing comes from nowhere. */
  private masonry(r: Recording, d: Dug, id: string, tick: number) {
    const from = fillingSince(r, id, Math.min(tick, d.end - 1)); if (from < 0) return;
    const b = r.bodies.find(b => b?.id === id), full = d.fills.reduce((a, f) => f[0] <= tick ? f[1] : a, 0); if (!b || b.slot < 0 || !pose(r, b.slot, Math.min(tick, d.end - 1), frameAt(r, Math.min(tick, d.end - 1)), B)) return;
    const dx = (d.to[0] - d.at[0]) / d.long, dz = (d.to[2] - d.at[2]) / d.long, x = B[0], z = B[2], y = B[1] - b.dims[0] - b.dims[1], at = Math.min(tick, d.end) - from, k = at % FILLING.beat, key = b.slot * 31;
    const laid = Math.floor(at / FILLING.beat) + (k >= LAID ? 1 : 0), shut = d.end <= tick, since = k - FILLING.set - FILLING.lands, j = since >= 0 ? since % FILLING.blow : -1;
    // it lies where his hands left it, and the two blows drive it down into the break: that makes the place the next one is set in
    for (let i = 0; i < laid; i++) { const t = at - i * FILLING.beat, blow = (n: number) => { const s = t - FILLING.set - FILLING.lands - n * FILLING.blow; return seg(s, 0, 3) - .12 * Math.sin(Math.PI * seg(s, 3, 9)); };
      this.rock(x + dz * SETS, y + .17 + .05 * (1 - seg(t, LAID, LAID + 3)) - .06 * blow(0) - .07 * blow(1), z - dx * SETS, HELD, key + i, undefined, 0, Math.atan2(dz, -dx)); }
    // the stones he takes, in a row away behind him. The nearest is the one he takes, and the rest lose their hold and roll up after it
    const taken = Math.floor(at / FILLING.beat) + (k >= TAKEN ? 1 : 0), rolls = k >= TAKEN ? 1 - seg(k, TAKEN + 6, TAKEN + 24) : 0;
    for (let i = taken; i < 3; i++) { const off = SETS + .37 * (i - taken + rolls); this.rock(x + dx * off, y + .07 + .05 * (i - taken + rolls), z + dz * off, HELD, key + i, undefined, (i - taken + rolls) * 2, Math.atan2(dx, dz)); }
    if (shut) return;
    // its landing and each blow of the hammer throw chips and earth off it
    const hit = j >= 0 && j < 16 ? j / 16 : k >= LAID + 2 && k < LAID + 16 ? (k - LAID - 2) / 14 : -1;
    if (hit >= 0) for (let i = 0; i < 20; i++) { const a = i * 2.4 + Math.floor(at / FILLING.blow), o = .21 + .5 * hit /* off its foot, not across its face */; this.lump(x + dz * SETS + Math.sin(a) * o, y + .1 + 2 * hit * (1 - hit) * (.25 + .5 * hash(key + i, 34)), z - dx * SETS + Math.cos(a) * o, .06 * (1 - .6 * hit), .05, key + 1400 + i, i % 2 ? PALE : EARTH[3]); }
  }
  /** Once the ground has given way and lies still, or he has left the hole he began, it looks the same from one tick to the next. */
  private rests(r: Recording, d: Dug, tick: number) { return tick > d.end ? tick > d.end + 5 * HZ + SAP.gulps * SAP.sink && !shots(r, d, tick).length : d.open < 0 && !d.over && tick > (d.work.findLast(w => w[0] <= tick)?.[0] ?? d.from) + 2 * HZ; }
  draw(r: Recording | null, tick: number) {
    // most of the time nobody digs, and everything lies as it did a moment ago
    const all = r ? [...holesOf(r)].filter(d => tick >= d.from).slice(-16) : [], state = all.map(d => `${d.at[0]},${d.at[2]},${dugAt(d, tick).toFixed(3)},${tick > d.end ? d.how : ''}${this.rests(r!, d, tick) ? '' : tick}`).join(';');
    if (state === this.was && (r === this.last || !state)) { this.keeps(); return; } this.was = state; this.last = r;
    this.n = this.nf = this.ns = this.nsh = this.ng = this.open = this.nm = this.nb = 0; this.nt = 0; this.round.begin(); this.round.mesh.castShadow = true; this.clods.begin(); this.heave.begin(); this.strewn.begin(); this.pits.begin(); const bare: V3[] = []; let key: number;
    if (r) for (const d of all) { // the oldest grow over, and leave the earth to the new
      key = hash(d.at[0] * 7.3 + d.at[2], 31) * 1e5 | 0; const seed = hash(key, 17),  [x, y, z] = d.at, dug = dugAt(d, tick), gone = tick - d.end, far2 = reaches(d), late = gone - far2 * RUNS /* at the mouth */, over = (d.how === 'filled' || d.how === 'crushed') && late >= 0 ? seg(late, 0, d.how === 'filled' ? 40 : 14) : 0, sx = (d.to[0] - x) / d.long, sz = (d.to[2] - z) / d.long;
      this.mouth(d.at, (.42 + .24 * dug) /* open from the first spadeful: he is never shin deep in whole turf */ * (d.how === 'crushed' ? 1 - seg(late, 12, 34) : 1 - over) * seg(dug, 0, .1), .1 + sunk(d, tick) + (d.open >= 0 ? 1.4 * seg(tick, d.open, d.open + 20) : 0), seed);
      this.strewn.put('strewn', x, y + .014, z, .95 * seg(dug, 0, .3), 0, seed); if (dug > .15) bare.push([x, 1.2, z]);
      // every blow of a pick throws earth up out of the hole, and so does a man dropping into it
      for (const [t, by, who] of d.work) { if (who && d.open >= 0 && t >= d.open) { // going in, he knocks loose earth off the rim and it falls in after him
          const man = r.bodies.find(b => b?.id === who), first = t === d.open, start = t + (first ? ENTER.duck : ENTER.slip), age = tick - start; if (age < 0 || age >= 40 || !man || man.slot < 0 || !pose(r, man.slot, start, frameAt(r, start), B)) continue;
          const a0 = first ? Math.atan2(-sx, -sz) : Math.atan2(B[0] - x, B[2] - z);
          for (let i = 0; i < 16; i++) { const j = key + t * 5 + i, a = a0 + (hash(j, 66) - .5) * (first ? 6 : 1.5), q = Math.max(0, age - 14 * hash(j, 67)) / 20, o = .66 - .45 * Math.min(1, q), w = (.04 + .05 * hash(j, 68)) * (1 - seg(q, .8, 1.3)); this.lump(x + Math.sin(a) * o, y + .07 + .12 * Math.sin(Math.PI * Math.min(1, q * 1.6)) - 1.5 * Math.max(0, q - .45) ** 2, z + Math.cos(a) * o, w, w * .8, j); }
          continue; }
        const u = (tick - t) / 34; if (!who || u < 0 || u >= 1) continue;
        // ahead of the man who struck, by the length of arm and pick; a man dropping in throws it up at the mouth
        const man = r.bodies.find(b => b?.id === who); let cx = x + sx * .15, cz = z + sz * .15; if (man && man.slot >= 0 && pose(r, man.slot, t, frameAt(r, t), B) && Math.hypot(B[0] - x, B[2] - z) < 2) { const f = Math.atan2(2 * (B[3] * B[5] + B[4] * B[6]), 1 - 2 * (B[3] * B[3] + B[4] * B[4])); cx = B[0] + Math.sin(f) * .7; cz = B[2] + Math.cos(f) * .7; }
        for (let i = 0; i < 14; i++) { const j = key + t * 3 + i, a = i * 2.4 + hash(j, 61), o = .05 + (.3 + .55 * hash(j, 62)) * u, w = (.05 + .06 * hash(j, 63)) * (1 - .6 * u); this.lump(cx + Math.sin(a) * o, y + .03 + 4 * u * (1 - u) * (.14 + .45 * hash(j, 64)) * (.6 + .4 * by), cz + Math.cos(a) * o, w, w * .85, j + 1); } }
      // turf broken up where the picks land, before there is a hole to speak of
      if (dug < .8) for (let i = 0; i < 12; i++) { const a = i * 2.4, o = .1 * Math.sqrt(i), k = seg(dug, hash(key + i, 24) * .12, .04 + hash(key + i, 24) * .12) * (1 - seg(dug, .4, .8)); this.lump(x + Math.sin(a) * o, y - .06 - sunk(d, tick), z + Math.cos(a) * o, (.07 + .06 * hash(key + i, 25)) * k, .06 * k, key + 900 + i); }
      // the spoil lies in a ring, higher at his back and open toward the wall
      const falls = d.how === 'crushed' && gone > 0;
      this.ring(x, y, z, .92 * (1 - (falls ? .28 * seg(gone, 6, 28) : 0)) /* the rim falls in round it */, .24 * (1 - (d.how === 'crushed' ? 0 : .4) * over), key, a => 1 - .6 * Math.max(0, Math.cos(a) * sz + Math.sin(a) * sx), u => seg(dug, u * .4, .5 + u * .5), u => falls ? .22 * u * Math.sin(Math.PI * Math.min(1, gone / 15)) : 0, 17);
      // the shadow of a stone coming over: it closes on the ground as the stone does
      if (d.open >= 0 && tick >= d.open && (gone < 0 || d.how === 'crushed' && gone < 10)) for (const b of r.bodies) { if (!b || b.kind !== 'boulder' || tick < b.born || tick >= b.died || this.nsh >= 8 || !pose(r, b.slot, tick, frameAt(r, tick), B)) continue; const high = B[1] - y; if (high < .5 || Math.hypot(B[0] - x, B[2] - z) > 6 || d.hit && !(pose(r, b.slot, Math.min(d.end, b.died - 1), frameAt(r, Math.min(d.end, b.died - 1)), B2) && Math.hypot(B2[0] - d.hit[0], B2[2] - d.hit[2]) < 1.6)) continue;
        const w = .22 + .4 * (1 - Math.min(1, high / 6)); this.shade.setMatrixAt(this.nsh++, M.compose(P.set(B[0], y + .05, B[2]), Q.identity(), S.set(w, 1, w))); }
      this.shot(r, d, tick);
      if (d.how === 'crushed' && gone >= 0 && gone < 3) live.shake = Math.max(live.shake, .2);
      if (d.how === 'crushed' && gone >= 0) this.crater(far2 ? d.hit! : d.at, gone, key);
      if (d.how === 'crushed' && gone >= 0) { // the stone drives the earth out all round: each clod flies its own way, falls, and lies where it fell
        for (let i = 0; i < 40; i++) { const j = key + 1000 + i, a = i * 2.4 + 1.5 * hash(j, 26), vy = 1.8 + 3 * hash(j, 27), t = Math.min(2 * vy / 16, Math.max(0, gone + 1.5) * 1.6 / HZ) /* they are off the moment it strikes */, o = .5 + (1 + 2.6 * hash(j, 29)) * t, w = (.08 + .15 * hash(j, 65) * hash(j, 66)) * (1 - seg(gone, 24 + 8 * hash(j, 30), 42)) /* down hard, and gone into the grass */, c = far2 ? d.hit! : d.at;
          this.lump(c[0] + Math.sin(a) * o, c[1] + vy * t - 8 * t * t + w * .4, c[2] + Math.cos(a) * o, w, w * .8, j); }
        // rubble slides in after it from the lip and chokes the mouth to the brim
        for (let i = 0; i < 22; i++) { const a = i * 2.4, k = seg(late, 8 + i % 7 * 2, 24 + i % 7 * 2), o = (.34 + .24 * Math.sqrt(i / 22)) * (1.5 - .5 * k), w = .12 + .08 * hash(key + i, 32); this.lump(x + Math.sin(a) * o, y - .03 + .06 * k + .12 * Math.sin(Math.PI * k), z + Math.cos(a) * o, w * seg(late, 8, 14), w * .8 * seg(late, 8, 14), key + 1100 + i); }
      }
      if (over && d.how !== 'crushed') { for (let i = 0; i < 14; i++) { const a = i * 2.4, o = .19 * Math.sqrt(i); this.clods.heap(x + Math.sin(a) * o, y, z + Math.cos(a) * o, .36 * over, .2 * over * (1.1 - i * .04), key + 900 + i); } for (let i = 0; i < 30; i++) { const a = i * 2.4, o = .125 * Math.sqrt(i); this.clods.clod(x + Math.sin(a) * o, y + .16 * over * (1 - o), z + Math.cos(a) * o, (.03 + .1 * hash(key + i, 24) ** 2) * over, key + 930 + i); } }
      if (d.over && tick >= d.since!) { const k = seg(tick, d.since!, d.since! + 60), shut = gone >= 0 ? seg(gone, 0, 14) : 0; this.pit(d.over, .55 * k * (1 - shut), .8 * k, seed); this.strewn.put('strewn', d.over[0], d.over[1] + .014, d.over[2], .65 * k, 0, seed);
        // rubble and earth go back in: each stroke of work drops some, and the heap rises out of the break
        let full = 0; const by1 = [...d.masons ?? []][0], since = by1 ? fillingSince(r, by1, Math.min(tick, d.end - 1)) : -1, ox = -.24 * sz, oz = .24 * sx; // from under the stone he works on, seen from the middle of the break
        for (const [told, by] of d.fills) { const t = struckAt(told, since); if (t > tick) break; full = by; const u = seg(tick, t, t + 12); for (let i = 0; i < 6; i++) { const j = Math.round(by * 100) * 7 + i, a = j * 2.4, o = .34 * Math.sqrt(hash(key + j, 31)); const grow = .3 + .7 * u, room = Math.hypot(Math.sin(a) * o - ox, Math.cos(a) * o - oz) || 1, clear = Math.max(1, .3 / room) /* round the stone, not through it */, qx = ox + (Math.sin(a) * o - ox) * clear, qz = oz + (Math.cos(a) * o - oz) * clear, out = seg(u, 0, .5) /* clear of the stone before it hops */; this.lump(d.over[0] + mix(ox, qx, out), d.over[1] + mix(-.12, .02 + .1 * by, seg(u, .3, 1)) + .2 * Math.sin(Math.PI * seg(u, .3, 1)), d.over[2] + mix(oz, qz, out), (.09 + .06 * hash(key + j, 32)) * grow, (.08 + .06 * hash(key + j, 33)) * grow, key + 1200 + j); } }
        for (const id of d.masons ?? []) this.masonry(r, d, id, tick);
        if (shut) for (let i = 0; i < 12; i++) { const a = i * 2.4, o = .15 * Math.sqrt(i); this.clods.heap(d.over[0] + mix(ox, Math.sin(a) * o, shut), d.over[1] - .1 * (1 - shut) + .16 * Math.sin(Math.PI * shut), d.over[2] + mix(oz, Math.cos(a) * o, shut), .24 * (.5 + .5 * shut), (.09 + .05 * full) * (.5 + .5 * shut) * (1 - i * .05), key + 1300 + i); }
        this.ring(d.over[0], d.over[1], d.over[2], .66 * (1 - .45 * shut), .13, key + 1200, () => 1, () => k); }
      if (d.open >= 0 && tick >= d.open) {
        // the ridge: he heaves the ground up over him a shove at a time. Each lurch splits the turf ahead, throws up a mound where he is and leaves it to settle behind him
        const head = heaved(d, tick), stop = d.long - SHORT, far = Math.min(head.far, stop), there = arrived(d, tick), hitAt = there < 0 || tick >= d.end ? -1 : worked(d, there, tick), flat = d.how === 'fall' && gone > 0 ? seg(gone, 0, 50) * .55 : over * .6, going = far > MOUTH && far < stop && tick < d.end && !still(d, tick), thump = hitAt < 0 ? 1 : (1 + .9 * Math.sin(Math.PI * Math.min(1, hitAt / 18))) * (1 - .6 * seg(hitAt, 16, 36));
        const along = (s: number, side: number, up: number): V3 => [x + sx * s + sz * side, y + (d.to[1] - y) * s / d.long + up, z + sz * s - sx * side];
        const struck = far2 && gone >= 0 ? (d.hit![0] - x) * sx + (d.hit![2] - z) * sz : 0;
        // the turf itself is heaved up in one skin, split along the top. Each stretch swells as he shoves under it, a little too high, and settles
        const knock = tick < d.end ? knocked(hitAt) : { n: 0, age: -1 }, bump = knock.age >= 0 && knock.age < 16 ? Math.sin(Math.PI * knock.age / 16) : 0;
        const sagAt = (s: number) => struck ? seg(gone - Math.abs(struck - s) * RUNS, 0, 12) * .7 : flat, jolts = (s: number) => d.lit >= 0 && gone < 0 ? .09 * seg(tick, d.lit + SAP.burn - 45, d.lit + SAP.burn) * seg(s, d.long - 2, d.long) * Math.abs(Math.sin(tick * .5 + s * 9)) : 0;
        const rows: V3[][] = [], step = GALLERY.pace * LURCH / HZ, off = front(d, Math.ceil((d.open + SAP.down) / LURCH) * LURCH);
        for (let i = 0, s = MOUTH; far > MOUTH; i++, s += ROWS) {
          const last = s >= far, at = last ? far : s, age = tick - born(d, at, tick), pop = seg(age, 0, 24) + .16 * Math.sin(Math.PI * seg(age, 10, 46)), end = .06 + .94 * seg(far - at, -.04, .5), root = .2 + .8 * seg(at, MOUTH - .02, MOUTH + .4);
          // the hump over him: it stands well over the rest, and sinks to it as he goes on
          const hump = going || hitAt >= 0 ? seg(1 - Math.abs(far - .3 - at) / .8, 0, 1) * seg(far, MOUTH, MOUTH + .5) * thump : 0, props = bump * seg(at, stop - .8, stop - .2);
          const nth = Math.floor((at - off) / step), knot = .5 + .5 * Math.sin(Math.PI * ((at - off) / step - nth)) ** .6, high = .78 * ((.14 + .16 * hash(key + nth, 11) + .03 * hash(key + i, 11)) * knot * pop * (1 - sagAt(at)) + hump * (.12 + .12 * (going ? Math.max(0, head.heave) : 0)) + .11 * props + jolts(at)) * root * end, wide = (.62 + .3 * knot + .2 * hash(key + i, 10) + .3 * hump) * (.6 + .4 * end);
          const since = tick - head.beat * LURCH - 8 - (far - at) * 7, shudder = tick < d.end && (going || hitAt < 40) && since > 0 && since < 22 ? Math.sin(since * .85) * (1 - since / 22) : 0, size = .85 + .3 * hash(key + nth, 16), astray = (.1 * Math.sin(at * 4.3 + key) + .16 * (hash(key + nth, 17) - .5)) * seg(at, MOUTH, MOUTH + .6);
          rows.push(ACROSS.map((o, j) => { const n = key + i * 11 + j, q = j && j < 6 ? hash(n, 12) - .5 : 0; return along(at + (last ? 0 : (hash(n, 13) - .5) * .07), o * wide * (1 - .08 * shudder) + astray + q * .08 + .025 * shudder, RISE[j] * high * size * (1 + q * .3) * (1 + .12 * shudder) + .008); }));
          if (last) break;
        }
        if (rows.length > 1) this.heave.ridge(rows, key);
        for (let s = MOUTH + .17, i = 0; s < far; s += .6, i++) { const p = along(s, 0, .014); bare.push([p[0], .42, p[2]]); this.strewn.put('strewn', ...p, .42 * seg(far - s, -.05, .45), 0, hash(key + i, 18)); }
        for (let nth = 0, s = off + step / 2; s < far - .1 && s < stop; nth++, s += step) { const age = tick - born(d, s, tick); if (age < 0 || s < MOUTH) continue;
          for (let j = 0; j < 3; j++) { const n = key + nth * 5 + j, sd = (nth + j) % 2 ? 1 : -1, u = seg(age, 0, 22), [qx, qy, qz] = along(s + (j - 1) * .13, sd * (.12 + (.34 + .22 * hash(n, 41)) * u), Math.max(.04, .2 * (1 - u) * (1 - sagAt(s)) + .04) + 1.8 * u * (1 - u) * (.3 + .3 * hash(n, 42)));
            const w = (.1 + .07 * hash(n, 43)) * seg(age, 0, 4); if (j === 1) this.clods.clod(qx, qy, qz, w * .5, n); else { const over = hash(n, 45) < .16 /* lands on its face */; this.heave.sod(qx, qy - .04 + w * (over ? .3 : .1), qz, w * (over ? .75 : 1), hash(n, 44) * 6.28, sd * ((over ? 2.7 : .16 + .2 * hash(n, 46)) + 2 * u * (1 - u)), n); } } }
        for (let s = MOUTH + .1, i = 100; s < far; s += .085, i++) { const age = tick - born(d, s, tick), sag = sagAt(s), sd = hash(key + i, 9) > .5 ? 1 : -1;
          // dirt spurts where it breaks through
          if (age < 26) for (let j = 0; j < 2; j++) { const n = key + i * 7 + j, t = age / HZ, a = hash(n, 92) * 6.28, v = 1.1 + 1.6 * hash(n, 93), [qx, qy, qz] = along(s + Math.cos(a) * .7 * t, sd * .1 + Math.sin(a) * (.15 + .9 * t), Math.max(0, .14 + v * t - 4.9 * t * t)), c = .055 * (1 - seg(age, 16, 26)); this.lump(qx, qy, qz, c, c, n); }
          // clods broken off the lips of the split, no two alike, rolling out to lie on the flanks
          if (i % 2) { const roll = seg(age, 14, 52), big = hash(key + i, 14), w = .045 + .09 * big * big, [px, py, pz] = along(s + .1 * hash(key + i, 15), sd * (.1 + (.18 + .2 * hash(key + i, 16)) * roll), (.2 * (1 - .75 * roll) + .1 * Math.sin(Math.PI * roll)) * (1 - sag) + w * .3); this.lump(px, py, pz, w * seg(age, 4, 10), w * .75 * seg(age, 4, 10), key + i); } }
        if (going) {
          // ahead of the hump the ground is splitting: a crooked dark crack that runs on as he shoves
          for (const side of [0, -1, 1]) { const line: V3[] = [], wide: number[] = []; for (let j = 0; j < (side ? 5 : 10); j++) { const s = far - .1 + (side ? .16 : 0) + j * .07; if (s >= stop) break; const open = seg(tick - head.beat * LURCH, 20 + j * 2.5, 24 + j * 2.5) /* before the next blow, as he sets his back to it */;
              line.push(along(s, (hash(key + j + Math.floor(s * 6), 91) - .5) * .13 + side * (.05 + .06 * j), .016)); wide.push((side ? .012 : .034) * (1 - j / (side ? 5 : 10)) * open * (.6 + .8 * hash(key + j + Math.floor(s * 6), 90))); } this.heave.rift(line, wide); }
        }
        if (going || hitAt >= 0 && hitAt < 90) {
          // each shove throws pebbles and sods off the top: they fly, fall, roll a little way and lie
          for (let beat = head.beat - 3; beat <= head.beat; beat++) { const age = (tick - beat * LURCH - 4) / HZ, at = Math.min(stop, heaved(d, beat * LURCH + 14).far); if (age < 0 || at <= MOUTH + .5 || still(d, beat * LURCH)) continue;
            for (let j = 0; j < 12; j++) { const n = key + beat * 13 + j, sd = j % 2 ? 1 : -1, vy = .9 + 1.5 * hash(n, 36), T = 2 * vy / 9.8, t = Math.min(T, age), roll = Math.min(.35, Math.max(0, age - T)), w = (.035 + .065 * hash(n, 38)) * (1 - seg(age, 1.3, 2));
              const [px, py, pz] = along(at - .2 + .3 * (hash(n, 37) - .3) + .5 * hash(n, 35) * t, sd * (.14 + (.35 + .8 * hash(n, 39)) * (t + .4 * roll * (1 - roll))), Math.max(0, .22 * (1 - t / T) + vy * t - 4.9 * t * t) + w * .4); this.lump(px, py, pz, w, w * .8, n); } }
        }
        // it fetches up at the foot of the wall with a thump. Then a crack climbs the stone from there a jerk at a time, and the chips that fall
        // are the ones its tip breaks out, at the moment it breaks them
        if (hitAt >= 0) {
          if (hitAt < 3) live.shake = Math.max(live.shake, .35);
          const wall = new WallFace(r, d.to, sx, sz, tick), foot = wall.on(0, .12)?.p, deep = foot ? (foot[0] - d.to[0]) * sx + (foot[2] - d.to[2]) * sz : 0; // what he digs for may be the middle of a thick wall
          const face = (side: number, up: number, out: number): V3 => [d.to[0] - sx * (out - deep) + sz * side, d.to[1] + up, d.to[2] - sz * (out - deep) - sx * side], punch = Math.sin(Math.PI * Math.min(1, hitAt / 18));
          for (let i = 0; i < 14; i++) { const [px, py, pz] = face((i - 6.5) * .11, .02 + punch * (.1 + .3 * hash(key + i, 76)), .12 + .2 * hash(key + i, 77)), w = (.09 + .09 * hash(key + i, 78)) * seg(hitAt, 0, 5); this.lump(px, py, pz, w, w * .8, key + 1750 + i); }
          // it runs up from the ground in a ragged line, never twice the same way, with thinner ones forking off it
          const main: [number, number][] = [[0, 0]]; for (let j = 1; j < 24; j++) { const was = main[j - 1][0]; main.push([was + (hash(key + j, 71) - .5) * .2 - was * .25, main[j - 1][1] + .04 + .1 * hash(key + j, 72)]); }
          const when = (j: number) => CRACKS + j % 5 * 1.5 + 22 * Math.floor(j / 5) /* it goes in three jerks */;
          const chip = (side: number, up: number, born: number, n: number) => { const on = wall.on(side, up); if (!on || on.n[1] > .7 /* over the top of the wall nothing falls */) return; const from: V3 = [on.p[0] + on.n[0] * .03, on.p[1], on.p[2] + on.n[2] * .03], age = (hitAt - born) / HZ; if (age < 0) return; const vy = .7 * hash(n, 73), h = from[1] - d.to[1] - .03, t = Math.min(age, (vy + Math.sqrt(vy * vy + 19.6 * h)) / 9.8), out = (.3 + .9 * hash(n, 74)) * t, aside = (hash(n, 79) - .5) * 1.1 * t, w = .018 + .024 * hash(n, 75); this.lump(from[0] - sx * out + sz * aside, Math.max(d.to[1] + w * .5, from[1] + vy * t - 4.9 * t * t), from[2] - sz * out - sx * aside, w, w * .7, n, ROCK); };
          // and each prop knocked home below drives it a length higher, a moment after the ground there has jumped, and widens it
          const knocks = knocked(Math.min(hitAt, d.end - there)), later = (n: number) => FIRST + (n - 1) * KNOCK + 5, widen = 1 + .09 * knocks.n;
          let far = 0; for (let j = 0; j < 14 + knocks.n; j++) far += seg(hitAt, j < 14 ? when(j) : later(j - 13), (j < 14 ? when(j) : later(j - 13)) + 3);
          this.crack(wall, main, far, .02 * widen * (.6 + .4 * seg(hitAt, CRACKS, CRACKS + 50)), key);
          // the grit its tip breaks out falls once, from where it broke, and lies
          for (let j = 1; j < far; j += 2) { const born = j < 14 ? when(j - 1) + 2 : later(j - 13) + 2; if (j < 14 + knocks.n) for (let c = 0; c < 2; c++) chip(main[j][0], main[j][1], born, key + 1700 + j * 2 + c); }
          const fork = (j: number, sd: number, from: number, long: number) => { const [a, h] = main[j], n = key + j * 7, pts: [number, number][] = [[a, h]]; for (let i = 1; i < 5; i++) pts.push([pts[i - 1][0] + sd * (.03 + .08 * hash(n + i, 81)), pts[i - 1][1] + (hash(n + i, 83) - .25) * .12]); this.crack(wall, pts, long * seg(hitAt, from, from + 4 * long), .01 * widen, n); };
          for (const [j, sd] of [[2, -1], [5, 1], [8, -1], [11, 1]]) fork(j, sd, when(j) + 2, j < 8 ? 4 : 3);
          for (let n = 1; n <= knocks.n; n++) { const j = 3 + n * 5 % 11; fork(j, n % 2 ? 1 : -1, later(n) + 2, 3); for (let c = 0; c < 3; c++) chip(main[j][0], main[j][1], later(n) + 2, key + 1900 + n * 20 + c); }
        }
        // the fire: at the mouth, and a glow that runs along under the ridge to the props
        if (d.lit >= 0 && tick >= d.lit && d.how !== 'filled' && d.how !== 'crushed' && tick < d.end + 2 * HZ) {
          const by = seg(tick, d.lit, d.lit + 30) * Math.max(1 - seg(gone, 2, 60), .16 * (1 - seg(gone, 80, 118))) /* the fall smothers it by and by, and embers go on a while */, run = seg(tick, d.lit + 60, d.lit + SAP.burn - 10);
          this.blaze(x, y + .02, z, .24, tick, key + 2000, by * seg(tick, d.lit + SAP.burn - 20, d.lit + SAP.burn + 10)); // nothing at the mouth until they are out of it
          const s = d.long - (d.long - .9) * run; this.blaze(d.to[0] - sx * .15, d.to[1] + .08, d.to[2] - sz * .15, .2 + .35 * seg(tick, d.lit, d.lit + SAP.burn), tick, key + 2100, by);
          for (let o = d.long - .55, i = 0; o > s; o -= .55, i++) this.blaze(x + sx * o, y + (d.to[1] - y) * o / d.long + .1, z + sz * o + (hash(key + i, 82) - .5) * .2, .2, tick + i * 7, key + 2300 + i * 40, by * (.25 + .7 * hash(key + i, 81)) /* some clumps roar and some only lick: not a fence */);
          for (let j = 0; j < 14; j++) { const o = s + j * .16, f = .6 + .4 * Math.sin(tick * .4 + j * 2); if (o < d.long) this.flame(x + sx * o, y + (d.to[1] - y) * o / d.long + .12, z + sz * o, .05 * f * by, .12 * f * by, key + 2200 + j); }
        }
        if (d.how === 'fall' && gone > 0) this.rubble(r, d, tick);
        if (d.how === 'fall' && gone > 0) { const k = seg(gone, 0, 45); bare.push([d.to[0], 1.5, d.to[2]]); this.fell(d.to, k, hash(key, 19)); this.strewn.put('strewn', d.to[0], d.to[1] + .012, d.to[2], 1.25 * k, 0, seed); this.ring(d.to[0], d.to[1], d.to[2], 1.3, .15, key + 1500, () => 1, () => k); }
      }
    }
    if (bare.length !== this.mouths.length || bare.some((m, i) => m.some((v, k) => v !== this.mouths[i][k]))) this.mouths = bare;
    this.round.end(); this.clods.end(); this.heave.end(); this.strewn.end(); this.pits.end(); for (let i = this.open; i < MOUTHS; i++) mouths.value[i].w = 0; this.keeps();
    this.turf.geometry.setDrawRange(0, this.nt); this.turf.visible = this.nt > 0; if (this.nt) for (const a of Object.values(this.turf.geometry.attributes)) a.needsUpdate = true;
    for (const [m, n] of [[this.lumps, this.n], [this.fire, this.nf], [this.stone, this.ns], [this.shade, this.nsh], [this.side, this.nm], [this.basin, this.nb], [this.gloom, this.ng]] as const) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  }
  /** The yard is built anew now and then, also while nothing stirs in the holes. */
  private keeps() { if (!this.open) this.seen = 0; else if (!(this.seen++ % 30)) this.pierced(); }
  dispose() { for (const m of [this.round, this.clods, this.heave, this.strewn, this.pits]) m.dispose(); for (const m of [this.turf, this.lumps, this.fire, this.stone, this.shade, this.side, this.basin, this.gloom]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); } }
}
/** Puffs that belong to no event: earth that trickles off the head of the ridge, and the smoke of the props. */
export function stirs(r: Recording, tick: number, puff: (p: V3, secs: number, key: number, what: 'earth' | 'smoke') => void) {
  let key = 0; for (const d of holesOf(r)) {
    key += 500; if (tick < d.from || tick > d.end + 3 * HZ) continue;
    // earth smokes off the ground where each pick lands
    if (d.open < 0 || tick < d.open + HZ) for (const [t, , who] of d.work) { const age = (tick - t) / HZ; if (!who || t >= d.open && d.open >= 0 || age < 0 || age >= .5) continue; const man = r.bodies.find(b => b?.id === who); if (!man || man.slot < 0 || !pose(r, man.slot, t, frameAt(r, t), B)) continue; const f = Math.atan2(2 * (B[3] * B[5] + B[4] * B[6]), 1 - 2 * (B[3] * B[3] + B[4] * B[4])); puff([B[0] + Math.sin(f) * .7, d.at[1] + .08, B[2] + Math.cos(f) * .7], age, key + 440 + t % 89, 'earth'); }
    if (d.open < 0 || tick < d.open) continue;
    // and dirt smokes off the lip as the second man slides over it; the first drops out of sight and a breath of dust comes up where he went
    for (let j = 0; j < 3; j++) { const age = (tick - d.open - ENTER.duck - 8 - j * 5) / HZ; if (age >= 0 && age < 1) puff([d.at[0] + Math.sin(j * 2.1) * .2, d.at[1] + .1, d.at[2] + Math.cos(j * 2.1) * .2], age, key + 480 + j, 'earth'); }
    for (const [t, by, who] of d.work) if (who && by >= 1 && t > d.open) for (let j = 0; j < 4; j++) { const age = (tick - t - ENTER.drop - j * 4) / HZ; if (age >= 0 && age < 1) puff([d.at[0] + Math.sin(j * 1.9) * .4, d.at[1] + .1, d.at[2] + Math.cos(j * 1.9) * .4], age, key + 420 + j, 'earth'); }
    // dust streams off a stone as it comes over
    for (const b of shots(r, d, tick)) for (let t = Math.floor(tick / 3) * 3; b && t > tick - 30 && t > b.born; t -= 3) { if (!pose(r, b.slot, t - 3, frameAt(r, t - 3), B)) continue; const x = B[0], y = B[1], z = B[2]; if (pose(r, b.slot, t, frameAt(r, t), B) && Math.hypot(B[0] - x, B[1] - y, B[2] - z) > .12) puff([B[0], B[1] + .2, B[2]], (tick - t) / HZ, key + 200 + t % 97, 'earth'); }
    if (d.over) for (const id of d.masons ?? []) { const from = fillingSince(r, id, Math.min(tick, d.end - 1)); if (from >= 0) for (let t = from + LAID + 10; t <= tick && t < d.end; t += FILLING.beat) for (const on of [0, FILLING.set + FILLING.lands - LAID - 10, FILLING.set + FILLING.lands + FILLING.blow - LAID - 10]) if (tick >= t + on && tick - t - on < HZ) for (let j = 0; j < 3; j++) puff([d.over[0] + (j - 1) * .25, d.over[1] + .25, d.over[2]], (tick - t - on) / HZ, key + 300 + j + (t + on) % 97, 'earth'); } // each stone lands with a thud, and every blow on it raises dust
    for (let t = Math.floor(tick / LURCH) * LURCH + 3; t > tick - HZ && t > d.open + SAP.down; t -= LURCH) { const s = heaved(d, t + 6).far; if (s <= 1.1 || s >= d.long - SHORT || t >= d.end || still(d, t)) continue;
      const sx = (d.to[0] - d.at[0]) / d.long, sz = (d.to[2] - d.at[2]) / d.long; for (let j = -2; j <= 2; j++) { puff([d.at[0] + sx * (s - .15 * Math.abs(j)) + sz * j * .24, d.at[1] + .12, d.at[2] + sz * (s - .15 * Math.abs(j)) - sx * j * .24], (tick - t) / HZ, key + t + 80 + j, 'earth'); if (Math.abs(j) < 2) puff([d.at[0] + sx * s + sz * j * .14, d.at[1] + .34, d.at[2] + sz * s - sx * j * .14], (tick - t) / HZ, key + t + 90 + j, 'earth'); } }
    for (let t = Math.floor(tick / 9) * 9; t > tick - 2 * HZ && t > d.open; t -= 9) {
      const far = heaved(d, t).far, p: V3 = [d.at[0] + (d.to[0] - d.at[0]) * far / d.long, d.at[1] + (d.to[1] - d.at[1]) * far / d.long + .1, d.at[2] + (d.to[2] - d.at[2]) * far / d.long];
      const there = arrived(d, t); if (there >= 0 && t < d.end) { const k = knocked(worked(d, there, t)); if (k.n && k.age < 9 && !still(d, t)) for (let j = -1; j <= 1; j++) puff([d.to[0] - (d.to[0] - d.at[0]) / d.long * .3 + (d.to[2] - d.at[2]) / d.long * j * .3, d.to[1] + .25 + .3 * (j & 1), d.to[2] - (d.to[2] - d.at[2]) / d.long * .3 - (d.to[0] - d.at[0]) / d.long * j * .3], (tick - t) / HZ, key + t + 60 + j, 'earth'); }
      if (there >= 0 && t < there + 30 && t < d.end) for (let j = -2; j <= 2; j++) puff([d.to[0] + (d.to[2] - d.at[2]) / d.long * j * .28, d.to[1] + .15 + .2 * (j & 1), d.to[2] - (d.to[0] - d.at[0]) / d.long * j * .28], (tick - t) / HZ, key + t + 20 + j, 'earth');
      if (far > 1.1 /* clear of the mouth, or it is a pale ball in the hole */ && far < d.long && t < d.end && !still(d, t) && t % LURCH < 27 /* none while he gathers himself */) { puff(p, (tick - t) / HZ, key + t, 'earth'); puff([p[0], p[1] + .08, p[2]], (tick - t) / HZ, key + t + 3, 'earth'); } if (d.lit >= 0 && t > d.lit && t < d.end + 40 && d.how !== 'crushed' && d.how !== 'filled') { if (t > d.lit + SAP.burn - 40) puff([d.at[0], d.at[1] + .5, d.at[2]], (tick - t) / HZ, key + t + 10, 'smoke'); puff([d.to[0], d.to[1] + .6, d.to[2]], (tick - t) / HZ, key + t + 11, 'smoke'); puff(p, (tick - t) / HZ, key + t + 2, 'smoke'); for (let o = .9 + (t / 9 % 3) * .4; o < far - .4; o += 1.2) puff([d.at[0] + (d.to[0] - d.at[0]) * o / d.long, d.at[1] + .5, d.at[2] + (d.to[2] - d.at[2]) * o / d.long], (tick - t) / HZ, key + t + 40 + (o * 10 | 0), 'smoke'); }
    }
  }
}
