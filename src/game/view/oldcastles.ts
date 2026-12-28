// The Old Narrows and Lantern Hill: their own light, and everything round and on the two castles that only the eye meets.
// Nothing here is solid. What hangs on a wall or a house belongs to its bay and goes with the first stone that bay loses.
import * as THREE from 'three';
import type { Box, Scenario, V3, Weather } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { bays, type Bay } from '../../sim/masonry.ts';
import { Batch, pen } from './batch.ts';
import { uniforms } from './material.ts';
import { crags } from './crags.ts';
import { COL, Kit } from './shapes.ts';
import type { Flame } from './painter.ts';
import type { Place } from './places.ts';
import type { Sky } from './world.ts';

type Air = Partial<Omit<Sky, 'sun' | 'exp'>>;
const SIDES = [-1, 1] as const, PI = Math.PI, WARM = '#ffb45c', CLOTH = '#2c5a50';
/** The own weather of the two places, which the Sandbox takes over when one of them is picked. */
export const airOf = (s: Scenario, sky: Weather['sky']): Air | undefined => (s.land === 'gorge' ? GORGE_AIR[sky] : s.land === 'sea' && s.id !== 'long' ? COAST_AIR[sky] : undefined);
const GORGE_AIR: Partial<Record<Weather['sky'], Air>> = {
  day: { near: 26, far: 135, mid: '#b3c6c9', low: '#cfd8d1', light: '#fbe9cc', power: 3, fill: '#bfd3d8', amb: 1.4, lamp: 0.9 },
  dawn: { near: 22, far: 120 }, dusk: { near: 22, far: 118, power: 2.6 }, night: { near: 20, far: 105 },
  storm: { near: 20, far: 98, light: '#dbe6e6', power: 2.05, fill: '#abc0c7', under: '#55564b', amb: 1.75, lamp: 2.2 },
};
const COAST_AIR: Partial<Record<Weather['sky'], Air>> = {
  dusk: { top: '#24345e', mid: '#a5667a', low: '#f0a06a', light: '#ffa56c', power: 2.1, fill: '#8297d6', under: '#5a4a52', amb: 1.45, lamp: 1.7, near: 40, far: 210 },
  day: { lamp: 0.35 }, dawn: { lamp: 1.3 }, storm: { lamp: 1.9 }, night: { lamp: 2.4 },
};

/** Where the stream comes down into the gorge: a bay in the left cliff with a pool in it, and a thin fall over the back wall. */
const POOL = { z: 9, w: 6, deep: 5.6 };
/** How much further back the cliff starts here, in metres. */
export const niche = (s: Scenario, x: number, z: number) => (s.land === 'gorge' && x < 0 ? POOL.deep * Math.max(0, 1 - ((z - POOL.z) / POOL.w) ** 4) : 0);

/** Leaves that climb a face from its foot, thinner the higher they get. `o` is the left end of the foot, `u` the way along it. */
function ivy(k: Kit, o: V3, u: [number, number], w: number, h: number, seed: number, n = 150) {
  const out = [-u[1], u[0]];
  for (let i = 0; i < n * 2.6; i++) {
    const t = hash(i, seed), stem = Math.floor(hash(i, seed + 1) * 4), up = h * t ** 1.35 * (0.55 + 0.45 * hash(stem, seed + 2)), a = w * ((stem + 0.5) / 4 + 0.09 * Math.sin(up * 1.7 + stem * 2) + (0.3 * (1 - t) + 0.05) * (hash(i, seed + 3) - 0.5));
    const r = 0.07 + 0.075 * hash(i, seed + 4), q = 0.06 + 0.12 * hash(i, seed + 5), spin = (hash(i, seed + 6) - 0.5) * 1.6, p = (da: number, dy: number, d: number) => { const e = da * Math.cos(spin) - dy * Math.sin(spin), f = da * Math.sin(spin) + dy * Math.cos(spin); return [o[0] + u[0] * (a + e) + out[0] * d, o[1] + up + f, o[2] + u[1] * (a + e) + out[1] * d]; };
    const c = ['#2f4a2c', '#3a5a32', '#4a6b38', '#566a38'][Math.floor(hash(i, seed + 7) * 4)], tip = p(0, -r * 1.25, q + 0.05), l = p(-r, r * 0.2, q), m = p(r, r * 0.2, q), top = p(0, r * 0.7, q * 0.5);
    k.raw([tip, m, l, l, m, top], { s: 'grass', c });
  }
}
/** An iron basket of fire on a bracket. */
function cresset(k: Kit, x: number, y: number, z: number, nx: number, nz: number) {
  const X = x + nx * 0.42, Z = z + nz * 0.42, iron = { s: 'iron' as const, c: COL.iron };
  k.bar([x, y - 0.45, z], [X, y - 0.06, Z], 0.035, iron).bar([x, y - 0.02, z], [X, y - 0.02, Z], 0.03, iron).pole(0.2, 0.12, 0.26, 7, { ...iron, at: [X, y + 0.06, Z] }).ball(0.13, { s: 'lamp', c: '#ff8a34', at: [X, y + 0.2, Z] }, 0);
  return [X, y + 0.24, Z] as V3;
}
/** A lantern with glass on four sides, hanging from (x, y, z). */
function lantern(k: Kit, x: number, y: number, z: number, r = 0.13, c = WARM) {
  k.bar([x, y, z], [x, y - r, z], 0.012, { s: 'iron', c: COL.iron }, 4).geo(new THREE.ConeGeometry(r * 1.35, r * 0.9, 4, 1).rotateY(PI / 4), { s: 'iron', c: '#2f2b28', at: [x, y - r * 1.4, z] }).box(r * 1.45, r * 1.9, r * 1.45, { s: 'lamp', c, at: [x, y - r * 2.8, z] }, 0.02).box(r * 1.75, r * 0.25, r * 1.75, { s: 'iron', c: '#2f2b28', at: [x, y - r * 3.85, z] }, 0.01);
  for (const a of SIDES) for (const b of SIDES) k.box(0.022, r * 1.9, 0.022, { s: 'iron', c: '#2f2b28', at: [x + a * r * 0.74, y - r * 2.8, z + b * r * 0.74] }, 0.004);
  return [x, y - r * 2.8, z] as V3;
}
/** A long cloth down a wall, pointed at the end, with a pale stripe. */
function hanging(k: Kit, x: number, y: number, z: number, w: number, h: number, c: string) {
  const f = (y0: number, y1: number, q: number, col: string, d: number) => k.raw([[x - q, y1, z + d], [x + q, y1, z + d], [x + q, y0, z + d], [x - q, y1, z + d], [x + q, y0, z + d], [x - q, y0, z + d]].reverse(), { c: col });
  f(y - h, y, w / 2, c, 0.1); k.raw([[x - w / 2, y - h, z + 0.1], [x, y - h - w * 0.55, z + 0.1], [x + w / 2, y - h, z + 0.1]], { c }); f(y - h + 0.1, y - 0.15, w * 0.09, '#d9cfb0', 0.115); k.bar([x - w * 0.62, y + 0.03, z + 0.08], [x + w * 0.62, y + 0.03, z + 0.08], 0.045, { s: 'wood', c: COL.dark });
}

interface Light { at: V3; r: number; /** a fire and not a lamp */ fire?: boolean; bays: number[] }
interface Span { start: number; end: number; bays: number[] }
const front = (b: Box): [number, number, number, number] => [b.c[0], b.c[1] - b.h[1], b.c[2] + b.h[2], b.h[0]];

/** What the people of the castle have hung on it. */
function dress(s: Scenario, all: Bay[]) {
  const k = new Kit(), lights: Light[] = [], spans: Span[] = [], hearths: { at: Flame; bays: number[] }[] = [];
  const on = (list: number[], f: () => void) => { const start = k.vertices; f(); spans.push({ start, end: k.vertices, bays: list }); };
  if (s.land === 'gorge') for (const b of all) on([b.index], () => {
    const t = b.boxes[0], [x, base, z, a] = front(t), y0 = Math.max(base, b.base), tall = b.crown - y0, fire = (u: number, y: number, v: number, nx: number, nz: number) => lights.push({ at: cresset(k, u, y, v, nx, nz), r: 0.17, fire: true, bays: [b.index] });
    if (b.kind === 'tower') {
      const court = t.c[2] < -10, r = a + 0.03; // the round towers: a fire towards the raiders, or towards the court
      if (tall < 12) fire(x, y0 + tall * 0.72, t.c[2] + r, 0, 1); else hanging(k, x, y0 + 10.2, t.c[2] + r + 0.05, 1.5, 5.4, CLOTH);
      if (!court || tall > 12) for (let i = 0; i < 2; i++) { const m = (i ? 1 : -1) * 0.62 + 0.3 * (hash(b.index, 4) - 0.5); ivy(k, [x + Math.sin(m) * r - 0.75 * Math.cos(m), y0, t.c[2] + Math.cos(m) * r + 0.75 * Math.sin(m) - 0.02], [Math.cos(m), -Math.sin(m)], 1.5, tall * (0.35 + 0.35 * hash(b.index, i)), 40 + b.index * 7 + i, 120); }
    } else if (b.kind === 'keep') {
      const side = Math.sign(x) || 1, inner = Math.abs(x) < 4;
      if (inner) fire(side * 2.3, y0 + 3.1, z + 0.02, 0, 1); else ivy(k, [x - a, y0, z], [1, 0], a * 2, 6.4 + 1.6 * hash(b.index, 2), 11 + b.index, 330);
      if (inner) hanging(k, side * 3.05, y0 + 8.7, z + 0.1, 1.25, 4.3, CLOTH);
    } else if (b.kind === 'wall' && hash(b.index, 9) > 0.42) ivy(k, [x - a, y0, z], [1, 0], a * 2, tall * (0.55 + 0.5 * hash(b.index, 5)), 70 + b.index, 170);
  });
  else {
    const homes = all.filter((b) => b.kind === 'house'), top = (b: Bay) => b.crown - 0.25;
    for (const b of all) on([b.index], () => {
      const t = b.boxes[0], [x, base, z, a] = front(t), lamp = (u: number, y: number, v: number, r = 0.13) => lights.push({ at: lantern(k, u, y, v, r), r, bays: [b.index] });
      if (b.kind === 'house') {
        // a lantern on an arm beside the door, and light behind the panes
        const i = b.index % 2 ? 1 : -1, u = x + i * (a - 0.12), y = base + 2.25; k.bar([u, y, z], [u, y + 0.04, z + 0.62], 0.028, { s: 'iron', c: COL.iron }).bar([u, y - 0.4, z], [u, y, z + 0.4], 0.02, { s: 'iron', c: COL.iron }); lamp(u, y, z + 0.56, 0.14);
        // the panes sit a little back in the frames of the house model, three in front
        const [, h, d] = t.h, tall = Math.min(1.55, a), W = 2 * a, H = 2 * h + tall, D = 2 * d, cy = t.c[1] + tall / 2 - 0.018 * H, pane = { s: 'lamp' as const, c: ['#ffb14e', '#ffa040', '#ffc06a'][b.index % 3] };
        if (hash(b.index, 21) > 0.12) { for (const [e, w] of [[-0.113, 0.046], [-0.018, 0.08], [0.09, 0.066]]) k.box(w * W, 0.095 * H, 0.004, { ...pane, at: [x + e * W, cy, t.c[2] + 0.472 * D] }, 0.001); lights.push({ at: [x, cy, z + 0.12], r: 0.12, bays: [b.index] }); }
        hearths.push({ at: { x: x + a * 0.5, y: b.crown + Math.min(1.55, a) + 0.7, z: t.c[2] - t.h[2] * 0.4, k: 0.75 + 0.5 * hash(b.index, 3), r: 0.2, seed: hash(b.index, 6) }, bays: [b.index] });
      } else if (b.kind === 'parapet' && b.index % 2 === 0) { const y = b.crown + 0.3, v = t.c[2]; k.box(0.3, 1.3, 0.3, { s: 'stone', c: '#b49e7b', at: [x, y + 0.45, v] }, 0.03).box(0.42, 0.1, 0.42, { s: 'stone', c: '#d3c09c', at: [x, y + 1.13, v] }, 0.02).bar([x, y + 1.1, v], [x, y + 1.85, v], 0.03, { s: 'iron', c: COL.iron }).bar([x, y + 1.82, v], [x + 0.36, y + 1.82, v], 0.022, { s: 'iron', c: COL.iron }); lamp(x + 0.34, y + 1.82, v, 0.17); }
      else if (b.kind === 'tower') { const r = a + 0.02; k.bar([x, base + 3.6, t.c[2] + r], [x, base + 3.66, t.c[2] + r + 0.55], 0.035, { s: 'iron', c: COL.iron }); lamp(x, base + 3.66, t.c[2] + r + 0.5, 0.2); }
      else if (b.kind === 'spire') for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0]]) { const w = dx ? t.h[0] : t.h[2], y = base + 3.4; k.box(dx ? 0.1 : 0.8, 1.9, dx ? 0.8 : 0.1, { s: 'lamp', c: '#ffc777', at: [x + dx * (w - 0.35), y + 1.7, t.c[2] + dz * (w - 0.35)] }, 0.02); lights.push({ at: [x + dx * (w + 0.3), y + 1.7, t.c[2] + dz * (w + 0.3)], r: 0.36, bays: [b.index] }); }
    });
    // strings of small lanterns from house to house, high enough to walk and to build under
    for (const [i, b] of homes.entries()) for (const o of homes.slice(i + 1)) {
      const p = b.boxes[0].c, q = o.boxes[0].c, d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (Math.abs(b.base - o.base) > 0.1 || d > 16.5 || Math.abs(p[2] - q[2]) > 3.4) continue;
      if (homes.some((h) => h !== b && h !== o && h.base === b.base && Math.abs(h.boxes[0].c[2] - (p[2] + q[2]) / 2) < 3 && (h.boxes[0].c[0] - p[0]) * (h.boxes[0].c[0] - q[0]) < 0)) continue;
      on([b.index, o.index], () => {
        const l = Math.sign(q[0] - p[0]), A: V3 = [p[0] + l * b.boxes[0].h[0], top(b), p[2] + b.boxes[0].h[2] * 0.7], B: V3 = [q[0] - l * o.boxes[0].h[0], top(o), q[2] + o.boxes[0].h[2] * 0.7], long = Math.abs(B[0] - A[0]); if (long < 1.4) return;
        const n = Math.round(long / 1.1) + 1, at = (j: number): V3 => { const u = j / n; return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - 0.05 * long * 4 * u * (1 - u), A[2] + (B[2] - A[2]) * u]; };
        for (let j = 0; j < n; j++) { k.bar(at(j), at(j + 1), 0.014, { s: 'rope', c: '#4a3a2a' }, 4); if (j) lights.push({ at: lantern(k, ...at(j), 0.085, ['#ffb45c', '#ff9a4a', '#ffcf86'][(i + j) % 3]), r: 0.09, bays: [b.index, o.index] }); }
      });
    }
  }
  return { geo: k.vertices ? k.done() : null, lights, spans, hearths };
}

const FALL_V = /* glsl */ `attribute vec2 way; varying vec2 vWay; varying float vFar; void main() { vWay = way; vec4 m = modelViewMatrix * vec4(position, 1.0); vFar = -m.z; gl_Position = projectionMatrix * m; }`;
const NOISE = /* glsl */ `float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.0), f.x), f.y); }`;
const FALL_F = /* glsl */ `uniform vec3 tint, haze; uniform float uTime, near, far; varying vec2 vWay; varying float vFar; ${NOISE}
void main() { float e = abs(vWay.x * 2.0 - 1.0), y = vWay.y - uTime * 4.6, n = ns(vec2(vWay.x * 9.0, y * 0.55)) * 0.55 + ns(vec2(vWay.x * 23.0, y * 1.5)) * 0.45; float rag = ns(vec2(vWay.x * 4.0, y * 0.22)), a = smoothstep(0.95, 0.1, e + 0.9 * (rag - 0.35)) * smoothstep(0.08, 0.6, n) * (0.55 + 0.45 * rag); vec3 c = mix(tint * 0.45, tint, smoothstep(0.4, 0.8, n)); gl_FragColor = vec4(mix(c, haze, smoothstep(near, far, vFar) * 0.75), a * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const MIST_V = /* glsl */ `attribute vec3 mid; attribute vec4 how; uniform float uTime; varying vec2 vAt; varying float vSeed, vK; void main() { vec3 p = mid; p.x += sin(uTime * 0.05 * how.w + how.z * 6.28) * 3.2; vec4 m = viewMatrix * vec4(p, 1.0); vAt = position.xy; vSeed = how.z; vK = smoothstep(5.0, 20.0, -m.z); m.xy += position.xy * how.xy; gl_Position = projectionMatrix * m; }`;
const MIST_F = /* glsl */ `uniform vec3 tint; uniform float uTime, much; varying vec2 vAt; varying float vSeed, vK; ${NOISE}
void main() { float d = length(vAt), n = ns(vAt * 2.1 + vSeed * 31.0 + vec2(uTime * 0.05, 0.0)) * 0.65 + ns(vAt * 5.3 + vSeed * 17.0 - uTime * 0.04) * 0.35; gl_FragColor = vec4(tint, much * vK * smoothstep(1.0, 0.15, d) * smoothstep(0.2, 0.85, n));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const HALO_V = /* glsl */ `attribute vec4 how; varying float vK; uniform float uTime; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); m.xyz *= 1.0 - 0.35 / max(1.0, -m.z); vK = how.y * (0.88 + 0.12 * sin(uTime * (5.0 + how.z * 4.0) + how.z * 40.0) * how.w); gl_Position = projectionMatrix * m; gl_PointSize = clamp(projectionMatrix[1][1] * how.x * 420.0 / -m.z, 2.0, 190.0); }`;
const HALO_F = /* glsl */ `varying float vK; uniform vec3 tint; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.4) * 0.2 + pow(max(0.0, 1.0 - d * 2.6), 2.0) * 0.32; gl_FragColor = vec4(tint * a * vK, 1.0); }`;
const BIRD_V = /* glsl */ `attribute vec4 how; attribute float wing; uniform float uTime; varying float vS; void main() { float t = uTime * how.y + how.z, r = how.x, flap = sin(uTime * (7.0 + how.w) + how.z * 9.0) * smoothstep(-0.3, 0.6, sin(uTime * 0.6 + how.z * 5.0)); vec3 p = position; p.y += abs(wing) * (0.12 + 0.34 * flap); float c = cos(t), s = sin(t); vec3 q = vec3(p.x * c - p.z * s, p.y, -(p.x * s + p.z * c)); q += vec3(c * r, sin(t * 2.0 + how.w) * 1.6 + how.w, -s * r); vS = abs(wing); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }`;

/** The parts that move or shine: falling water, mist, lamps and what they hang on, birds, boats. The clock alone moves them. */
export class OldCastle {
  group = new THREE.Group();
  /** Fires and chimneys whose wall or house still stands. */
  torches: Flame[] = []; hearths: Flame[] = [];
  private junk: { dispose(): void }[] = []; private kit: ReturnType<typeof dress>; private hung?: Batch; private halo?: THREE.BufferGeometry; private seen?: unknown; private fleet?: Batch; private berths: [number, number, number, number][] = [];
  constructor(s: Scenario, high: boolean, sky: Sky, fog: THREE.Fog, height: (x: number, z: number) => number) {
    const kit = (this.kit = dress(s, bays(s))), gorge = s.land === 'gorge', C = (c: string) => new THREE.Color(c);
    if (kit.geo) { kit.geo.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: kit.geo.attributes.position.count }, (_, i) => i), 1)); this.hung = Batch.still(kit.geo, { cast: high }); this.group.add(this.hung.mesh); this.junk.push(this.hung); }
    const glowing = Math.max(0, Math.min(1, (sky.lamp - 0.5) / 1.3)), add = (g: THREE.BufferGeometry, m: THREE.Material, kind: 'mesh' | 'points' = 'mesh', order = 6) => { const o = kind === 'mesh' ? new THREE.Mesh(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = order; o.raycast = () => {}; this.group.add(o); this.junk.push(g, m); return o; };
    const buffer = (g: THREE.BufferGeometry, name: string, v: number[], n: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(v), n));
    if (glowing > 0 && kit.lights.length) {
      const g = (this.halo = new THREE.BufferGeometry()); buffer(g, 'position', kit.lights.flatMap((l) => l.at), 3); buffer(g, 'how', kit.lights.flatMap((l, i) => [l.r * (l.fire ? 7.5 : 6) + 0.35, glowing, hash(i, 91), l.fire ? 1 : 0.35]), 4);
      // the glow pass takes any alpha over one for fire, so the halos add light and leave alpha alone
      add(g, new THREE.ShaderMaterial({ vertexShader: HALO_V, fragmentShader: HALO_F, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uTime: uniforms.uTime, tint: { value: C('#ff9440') } } }), 'points', 7);
    }
    if (!gorge) { const big = 2.2, rock = Batch.still(crags(stacks().map((b) => ({ c: b.c.map((v) => v / big) as V3, h: b.h.map((v) => v / big) as V3 })), { rock: '#6f6355', warm: '#8f7f68', grass: '#7f8450', soil: '#6a5f54' }, true).scale(big, big, big), { /* seen from afar, so cut coarser */  cast: false }); this.group.add(rock.mesh); this.junk.push(rock); }
    if (gorge) this.water(s, sky, fog, height, add, buffer);
    this.mist(s, high, sky, fog, height, add, buffer); this.birds(s, sky, add, buffer);
    if (!gorge) { this.berths = [[-31, 15, 0.5, 1], [-34.5, 21, 2.7, 0.9], [-39, 8, 1.2, 1.25], [33, 18, -0.6, 1.1], [44, 2, 0.4, 1.3], [-56, -14, 2.2, 1.5], [62, -34, -0.9, 1.6], [30, -52, 1.9, 1.35]]; const k = new Kit(); boat(k); this.fleet = new Batch(k.done(), { cap: this.berths.length, cast: high }); this.group.add(this.fleet.mesh); this.junk.push(this.fleet); }
    this.standing(new Set());
  }
  private water(s: Scenario, sky: Sky, fog: THREE.Fog, height: (x: number, z: number) => number, add: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Object3D, buffer: (g: THREE.BufferGeometry, name: string, v: number[], n: number) => void) {
    const pos: number[] = [], way: number[] = [], y = s.yard;
    // each stream runs down the drawn rock, step by step, and drops free where the rock falls away
    const run = (x0: number, z0: number, dx: number, dz: number, long: number, wide: number, foot: number) => {
      const n = Math.ceil(long / 0.35), row: { p: V3; w: number; d: number }[] = []; let d = 0;
      // the lowest line that never climbs and never cuts into the rock, a hand's breadth clear of it
      const high: number[] = []; for (let i = n, low = foot; i >= 0; i--) { const u = (1 - i / n) * long; for (const e of [-0.5, 0, 0.5]) for (const v of i === n ? [] : [-0.15, 0.2]) low = Math.max(low, height(x0 + dx * (u + v) + dz * (e * wide + 0.5 * Math.sin(u * 0.4)), z0 + dz * (u + v) + dx * (e * wide + 0.5 * Math.sin(u * 0.4))) + 0.1); high[i] = low; }
      for (let i = 0; i <= n; i++) { const u = (1 - i / n) * long, x = x0 + dx * (u - 0.3) + 0.5 * dz * Math.sin(u * 0.4), z = z0 + dz * (u - 0.3) + 0.5 * dx * Math.sin(u * 0.4); const last = row[row.length - 1]; if (last) d += Math.hypot(last.p[0] - x, last.p[1] - high[i], last.p[2] - z); row.push({ p: [x, high[i], z], w: wide * (0.5 + 0.6 * (i / n) + 0.12 * Math.sin(high[i] * 0.7) ** 2), d }); }
      for (let i = 0; i < n; i++) { const [a, b] = [row[i], row[i + 1]], c = (r: typeof a, e: number) => [r.p[0] - dz * e * r.w, r.p[1], r.p[2] + dx * e * r.w]; for (const [r, e] of [[a, -0.5], [b, -0.5], [b, 0.5], [a, -0.5], [b, 0.5], [a, 0.5]] as const) { pos.push(...c(r, e)); way.push(e + 0.5, r.d); } }
    };
    run(y.x0 - POOL.deep - 0.6, POOL.z, -1, 0, 24, 3, 0.06); run(14.6, y.z0 - 0.2, 0, -1, 26, 2.3, 3.05); run(-16.4, y.z0 - 0.2, 0, -1, 24, 1.5, 3.05);
    const g = new THREE.BufferGeometry(); buffer(g, 'position', pos, 3); buffer(g, 'way', way, 2);
    add(g, new THREE.ShaderMaterial({ vertexShader: FALL_V, fragmentShader: FALL_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: uniforms.uTime, tint: { value: new THREE.Color(sky.fill).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(0.42 + 0.1 * sky.power) }, haze: { value: fog.color }, near: { value: fog.near }, far: { value: fog.far } } }));
  }
  private mist(s: Scenario, high: boolean, sky: Sky, fog: THREE.Fog, height: (x: number, z: number) => number, add: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Object3D, buffer: (g: THREE.BufferGeometry, name: string, v: number[], n: number) => void) {
    const pos: number[] = [], mid: number[] = [], how: number[] = [], y = s.yard, gorge = s.land === 'gorge', bank = (x: number, h: number, z: number, w: number, t: number, seed: number) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(a, b, 0); mid.push(x, h, z); how.push(w, t, seed, 0.5 + seed); } };
    const n = high ? 1 : 0.5;
    if (gorge) {
      bank(y.x0 - 3.4, 1.4, POOL.z, 3.6, 2.2, 0.31); bank(14.6, 5, y.z0 - 1, 3, 2.4, 0.62); bank(-16.4, 4.6, y.z0 - 1, 2.2, 1.8, 0.83); // spray at the foot of the falls
      for (let i = 0; i < 26 * n; i++) { const q = i % 2 ? 1 : -1, x = q * (27 + 24 * hash(i, 61)), z = -44 + 84 * hash(i, 62); bank(x, height(x, z) + 1.5 + 3 * hash(i, 63), z, 9 + 8 * hash(i, 64), 2.6 + 2.4 * hash(i, 65), hash(i, 66)); }
      for (let i = 0; i < 9 * n; i++) { const x = -34 + 8.5 * i + 5 * hash(i, 67), z = y.z0 - 5 - 14 * hash(i, 68); bank(x, height(x, z) + 1, z, 12, 4.2, hash(i, 69)); }
    } else for (let i = 0; i < 22 * n; i++) { const a = (i / (22 * n)) * 2 * PI + hash(i, 61), r = 46 + 34 * hash(i, 62), z = -6 + Math.sin(a) * r * 1.05; if (z > 40 && Math.abs(Math.cos(a)) < 0.5) continue; bank(Math.cos(a) * r, 0.4 + 1.6 * hash(i, 63), z, 15 + 11 * hash(i, 64), 2.1 + 1.6 * hash(i, 65), hash(i, 66)); }
    const g = new THREE.BufferGeometry(); buffer(g, 'position', pos, 3); buffer(g, 'mid', mid, 3); buffer(g, 'how', how, 4);
    add(g, new THREE.ShaderMaterial({ vertexShader: MIST_V, fragmentShader: MIST_F, transparent: true, depthWrite: false, uniforms: { uTime: uniforms.uTime, tint: { value: fog.color.clone().lerp(new THREE.Color(sky.fill), 0.35) }, much: { value: gorge ? 0.42 : 0.3 } } }));
  }
  /** Ravens over the gorge, gulls round the spire. */
  private birds(s: Scenario, sky: Sky, add: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Object3D, buffer: (g: THREE.BufferGeometry, name: string, v: number[], n: number) => void) {
    const gorge = s.land === 'gorge', pos: number[] = [], wing: number[] = [], how: number[] = [], w = gorge ? 0.62 : 0.8;
    for (let i = 0; i < (gorge ? 9 : 13); i++) {
      const own = [7 + 17 * hash(i, 71), (0.16 + 0.12 * hash(i, 72)) * (gorge && i % 3 ? 1 : i % 2 ? 1 : 0.8), 6.28 * hash(i, 73), 6 * hash(i, 74)], p = (x: number, y: number, z: number, t: number) => { pos.push(x, y, z); wing.push(t); how.push(...own); };
      // body along the way it flies, then two joints of wing on either side
      p(0.05, 0, 0.36, 0); p(-0.05, 0, 0.36, 0); p(0, 0, -0.42, 0);
      for (const e of SIDES) { p(0, 0, 0.14, 0); p(0, 0, -0.16, 0); p(e * w * 0.55, 0, 0.02, 0.6 * e); p(e * w * 0.55, 0, 0.16, 0.6 * e); p(e * w * 0.5, 0, -0.1, 0.6 * e); p(e * w * 1.15, 0, -0.12, 0.8 * e); }
    }
    const g = new THREE.BufferGeometry(); buffer(g, 'position', pos, 3); buffer(g, 'wing', wing, 1); buffer(g, 'how', how, 4);
    const o = add(g, new THREE.ShaderMaterial({ vertexShader: BIRD_V, fragmentShader: 'varying float vS; uniform vec3 tint, tip; void main() { gl_FragColor = vec4(mix(tint, tip, smoothstep(0.55, 0.8, vS)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', side: THREE.DoubleSide, uniforms: { uTime: uniforms.uTime, tint: { value: gorge ? new THREE.Color('#15171b') : new THREE.Color('#f4efe6').multiplyScalar(0.3 + 0.17 * sky.power) }, tip: { value: new THREE.Color(gorge ? '#1d2026' : '#4b4a4e') } } }));
    o.position.set(gorge ? 2 : 0, gorge ? 21 : 17, gorge ? -16 : -30);
  }
  /** Takes down what hung on a bay as soon as that bay has lost a stone. The same `states` as last time changes nothing. */
  standing(states: { has(bay: number): boolean }) {
    if (states === this.seen) return; this.seen = states; const up = (l: { bays: number[] }) => !l.bays.some((b) => states.has(b));
    this.torches = this.kit.lights.filter((l) => l.fire && up(l)).map((l) => ({ x: l.at[0], y: l.at[1], z: l.at[2], k: 0.5, r: l.r, seed: hash(Math.round(l.at[0] * 9), 5) })); this.hearths = this.kit.hearths.filter(up).map((h) => h.at);
    const geo = this.hung?.mesh.geometry, index = geo?.index; if (geo && index) { let n = 0; for (const p of this.kit.spans) if (up(p)) for (let i = p.start; i < p.end; i++) index.array[n++] = i; index.needsUpdate = true; geo.setDrawRange(0, n); }
    const at = this.halo?.attributes.position; if (at) { this.kit.lights.forEach((l, i) => at.setXYZ(i, l.at[0], up(l) ? l.at[1] : -900, l.at[2])); at.needsUpdate = true; }
  }
  update(t: number) {
    if (!this.fleet) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), d = new THREE.Vector3(); pen.reset(); this.fleet.begin();
    this.berths.forEach(([x, z, yaw, k], i) => { pen.seed = hash(i, 8); this.fleet!.put(m.compose(p.set(x, -0.62 + 0.07 * Math.sin(t * 0.9 + i * 2.1), z), q.setFromEuler(e.set(0.035 * Math.sin(t * 0.8 + i), yaw + 0.05 * Math.sin(t * 0.23 + i * 3), 0.06 * Math.sin(t * 1.05 + i * 1.7))), d.setScalar(k))); }); this.fleet.end();
  }
  dispose() { for (const j of this.junk) j.dispose(); }
}

/** A fishing boat about five metres long, its bow towards +z, with a furled sail and a lantern at the stern. */
function boat(k: Kit) {
  const N = 8, half = (u: number) => 0.92 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6)) * (u < 0 ? 1 : 0.95) + 0.04, rib = (i: number, v: number): V3 => { const u = (i / N) * 2 - 1, w = half(u) * (0.35 + 0.65 * Math.sqrt(v)); return [w, v * 0.85 + 0.42 * u ** 4 * v - 0.1, u * 2.6]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const v = j / 3, w = (j + 1) / 3, a = rib(i, v), b = rib(i + 1, v), c = rib(i + 1, w), d = rib(i, w), col = j === 2 ? '#4f6f73' : ['#6a4a31', '#5d4029', '#74543a'][(i + j) % 3]; for (const e of SIDES) { const t = [a, b, c, a, c, d].map((p) => [p[0] * e, p[1], p[2]]); k.raw(e > 0 ? t.slice().reverse() : t, { s: 'wood', c: col }); k.raw((e > 0 ? t : t.slice().reverse()).map((p) => [p[0] * 0.93, p[1], p[2] * 0.97]), { s: 'wood', c: '#4a3524' }); } }
  k.box(1.5, 0.06, 4, { s: 'wood', c: '#7a5b3e', at: [0, 0.16, 0] }, 0.01); for (const z of [-1.3, 0.2, 1.4]) k.box(1.62, 0.07, 0.3, { s: 'wood', c: COL.sawnB, at: [0, 0.55, z] }, 0.01);
  k.pole(0.05, 0.07, 3.8, 7, { s: 'wood', c: COL.dark, at: [0, 2.1, 0.55] }).bar([-1.35, 3.1, 0.62], [1.35, 3.45, 0.62], 0.045, { s: 'wood', c: COL.dark }).bar([-1.25, 2.98, 0.62], [1.25, 3.3, 0.62], 0.14, { c: '#d8c9a4' }, 7).bar([0, 3.95, 0.55], [0, 0.85, 2.5], 0.012, { s: 'rope', c: '#5b4a36' }, 4).bar([0, 3.95, 0.55], [0, 0.75, -2.4], 0.012, { s: 'rope', c: '#5b4a36' }, 4);
  k.bar([0, 0.6, -2.3], [0, 1.6, -2.45], 0.03, { s: 'wood', c: COL.dark }); lantern(k, 0, 1.6, -2.45, 0.13); k.pole(0.28, 0.3, 0.32, 9, { s: 'wood', c: '#8a6a45', at: [0.35, 0.35, -0.6] });
}

const barrel = (k: Kit, x: number, y: number, z: number, h = 0.85) => k.pole(h * 0.36, h * 0.36, h, 10, { s: 'wood', c: '#7d5c3b', at: [x, y + h / 2, z] }).pole(h * 0.4, h * 0.4, h * 0.45, 10, { s: 'wood', c: '#8a6743', at: [x, y + h / 2, z] }).pole(h * 0.405, h * 0.405, 0.05, 10, { s: 'iron', c: COL.iron, at: [x, y + h * 0.27, z] }).pole(h * 0.405, h * 0.405, 0.05, 10, { s: 'iron', c: COL.iron, at: [x, y + h * 0.73, z] });
const crate = (k: Kit, x: number, y: number, z: number, w: number, r: number) => { k.box(w, w * 0.8, w, { s: 'wood', c: COL.sawnB, at: [x, y + w * 0.4, z], r: [0, r, 0] }, 0.02); for (const v of [0.08, 0.72]) k.box(w + 0.05, 0.07, w + 0.05, { s: 'wood', c: COL.dark, at: [x, y + w * v, z], r: [0, r, 0] }, 0.01); };
function logs(k: Kit, x: number, y: number, z: number, long: number, n: number) { for (let j = 0, id = 0; j < n; j++) for (let i = 0; i < n - j; i++, id++) k.pole(0.13, 0.14, long * (0.92 + 0.08 * hash(id, 3)), 7, { s: 'bark', c: [COL.bark, COL.barkB][id % 2], at: [x, y + 0.13 + j * 0.23, z + (i - (n - j - 1) / 2) * 0.27], r: [0, 0, PI / 2] }); }
function sack(k: Kit, x: number, y: number, z: number, seed: number) { k.ball(0.3, { s: 'wool', c: ['#b8a47c', '#a8946d', '#c4b28b'][seed % 3], at: [x, y + 0.24, z], k: [1, 0.9, 0.8], r: [0, seed, 0] }, 1, 0.1, seed); }

/** Stores along the back of the upper court, behind where anything can be built, and rock that came down into the gorge. */
function buildNarrows(k: Kit, s: Scenario) {
  const y = 3, z = -29.3;
  for (const i of SIDES) { barrel(k, i * 12.2, y, z); barrel(k, i * 13, y, z + 0.1); barrel(k, i * 12.6, y + 0.85, z + 0.05); crate(k, i * 17.4, y, z + 0.1, 0.95, 0.1); crate(k, i * 18.5, y, z, 0.8, -0.2); crate(k, i * 17.6, y + 0.76, z, 0.7, 0.4); logs(k, i * 21.3, y, z + 0.3, 2.2, 5); sack(k, i * 19.4, y, z, 2); sack(k, i * 19.95, y, z + 0.15, 4); sack(k, i * 19.65, y + 0.4, z, 6); }
  for (let i = 0; i < 110; i++) { // boulders at the foot of both cliffs and round the pool
    const e = i % 2 ? 1 : -1, z0 = 5 + 34 * hash(i, 31), r = 0.14 + 0.85 * hash(i, 32) ** 3, into = e < 0 ? niche(s, -1, z0) : 0, x = e * (24.35 + into * (0.35 + 0.6 * hash(i, 33)) + r * 0.6 + 0.5 * hash(i, 34)); if (into > 2 && hash(i, 35) > 0.55) continue;
    k.ball(r, { s: 'rock', c: ['#5f625c', '#6d6c64', '#4f534f', '#77736a'][i % 4], at: [x, r * 0.22, z0], k: [1.1, 0.75, 1], r: [0, i, 0] }, 1, 0.4, i);
  }
  // the pool, dark under the rock
  const n = 22, rim = (i: number): V3 => { const a = (i / n) * 2 * PI, q = 0.9 + 0.12 * hash(i % n, 41); return [-24.55 - 2.35 + Math.cos(a) * 2.35 * q, 0.07, POOL.z + Math.sin(a) * 3.1 * q]; }; for (let i = 0; i < n; i++) k.raw([[-26.9, 0.07, POOL.z], rim(i + 1), rim(i)], { s: 'iron', c: '#31484b' });
}

/** Jetties on both shores, stacks out at sea with a light on one of them, and nets and barrels where nobody can build. */
function buildLantern(k: Kit) {
  const wood = { s: 'wood' as const };
  for (const [i, z, long] of [[-1, 17.5, 9], [1, 13.5, 7.5]] as const) {
    for (let j = 0; j < long / 0.32; j++) k.box(0.28, 0.07, 1.9 + 0.12 * hash(j, i + 3), { ...wood, c: [COL.sawnB, '#8b7153', '#786046'][j % 3], at: [i * (24.4 + j * 0.32), 0.1 + 0.02 * hash(j, 5), z] }, 0.01);
    for (const e of SIDES) { k.timber([i * 24.2, 0, z + e * 0.8], [i * (24.4 + long), 0, z + e * 0.8], 0.13, { ...wood, c: COL.dark }); for (let j = 0; j <= 4; j++) k.pole(0.1, 0.12, 3.4 + (j % 2 ? 0 : 0.7), 7, { ...wood, c: COL.dark, at: [i * (24.8 + (j * (long - 0.6)) / 4), -1.05 + (j % 2 ? 0 : 0.35), z + e * 0.98] }); }
    const X = i * (24.4 + long - 0.4); k.pole(0.05, 0.06, 2.2, 6, { ...wood, c: COL.dark, at: [X, 1.2, z - 0.7] }).bar([X, 2.25, z - 0.7], [X, 2.25, z - 0.2], 0.03, { ...wood, c: COL.dark }); lantern(k, X, 2.25, z - 0.25, 0.17);
    barrel(k, i * 26, 0.14, z - 0.55, 0.7); crate(k, i * 27.1, 0.14, z + 0.55, 0.6, 0.3); sack(k, i * 27.7, 0.14, z + 0.6, 3);
    // nets hung up to dry
    for (const u of [0, 1.6, 3.2]) k.bar([i * 22.9, 0, z + 3 + u], [i * 22.9, 1.55, z + 3 + u], 0.04, { ...wood, c: COL.dark }); k.bar([i * 22.9, 1.5, z + 3], [i * 22.9, 1.5, z + 6.2], 0.035, { ...wood, c: COL.dark });
    for (let j = 0; j <= 12; j++) k.bar([i * 22.9, 1.5, z + 3 + j * 0.265], [i * (22.9 + 0.22), 0.25 + 0.2 * hash(j, 7), z + 3 + j * 0.265 + 0.12 * (hash(j, 8) - 0.5)], 0.009, { s: 'rope', c: '#7a7466' }, 3); for (let j = 1; j < 6; j++) k.bar([i * (22.9 + j * 0.035), 1.5 - j * 0.21, z + 3], [i * (22.9 + j * 0.035), 1.5 - j * 0.21, z + 6.2], 0.009, { s: 'rope', c: '#7a7466' }, 3);
  }
  // stores on the open ends of the streets, east and west of where anything can be built
  for (const i of SIDES) { barrel(k, i * 23.3, 2.1, -18.4); barrel(k, i * 23.2, 2.1, -19.4); barrel(k, i * 22.5, 2.1, -18.8, 0.7); crate(k, i * 23.1, 2.1, -22.4, 0.9, 0.2); crate(k, i * 23.2, 2.1, -23.5, 0.75, -0.3); sack(k, i * 22.4, 2.1, -22.6, 1); sack(k, i * 22.5, 2.1, -23.2, 5); logs(k, i * 22, 2.1, -30.5, 2, 4); logs(k, i * 22.2, 2.1, -35.6, 2, 4); }
  // the sea light: an old round tower on the largest stack, with a fire under its roof
  const [X, y, Z] = LIGHT; for (let j = 0; j < 9; j++) for (let i = 0; i < 12; i++) { const a = ((i + (j % 2) * 0.5) / 12) * 2 * PI, q = 2.15 - j * 0.09; k.box(1.12 * (q / 2), 1.12, 0.5, { s: 'stone', c: ['#a8997c', '#97886c', '#b3a487', '#8a7c63'][Math.floor(4 * hash(i, j + 50))], at: [X + Math.sin(a) * q, y + 0.5 + j * 1.14, Z + Math.cos(a) * q], r: [0, a, 0] }, 0.05); }
  k.pole(1.95, 1.65, 0.45, 12, { s: 'stone', c: '#8b7757', at: [X, y + 10.4, Z] }).pole(0.62, 0.5, 1.5, 8, { s: 'lamp', c: '#ffbe66', at: [X, y + 11.5, Z] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI; k.pole(0.13, 0.13, 1.9, 6, { s: 'stone', c: '#8b7757', at: [X + Math.sin(a) * 1.35, y + 11.5, Z + Math.cos(a) * 1.35] }); } k.geo(new THREE.ConeGeometry(1.95, 2.3, 10), { s: 'plain', c: '#3d4c5e', at: [X, y + 13.5, Z] });
}

const LIGHT: V3 = [-66, 7.6, -60];
/** Rocks that stand in the sea, two or three blocks to each: one tall, the others leaning on its foot. */
function stacks() {
  const out: Box[] = [], put = (x: number, z: number, a: number, d: number, top: number) => out.push({ c: [x, (top - 3.4) / 2, z], h: [a, (top + 3.4) / 2, d] });
  for (const [x, z, r, h] of [[LIGHT[0], LIGHT[2], 5.4, LIGHT[1]], [-50, -34, 3.2, 8.6], [47, -47, 3.1, 7.8], [70, -20, 4, 6.2], [-37, -60, 2, 4.4], [55, 21, 1.9, 3.2], [-64, 9, 2.6, 4]]) for (let j = 0; j < 4; j++) { const m = j * 1.7 + x, q = j ? 0.75 + 0.3 * hash(j, Math.round(x * x)) : 0; put(x + Math.cos(m) * r * q, z + Math.sin(m) * r * q, r * (j ? 0.62 - 0.1 * j : 0.95), r * (j ? 0.7 - 0.12 * j : 0.85), h * (j ? 0.66 - 0.2 * j + 0.1 * hash(j, 7) : 1)); }
  return out;
}

/** The rock of the ledges that stand in the yard, cut from the same beds as the cliffs. */
export const LEDGE = { rock: '#6f716a', warm: '#8a8172', grass: '#52663f', soil: '#6e6549' };
export const NARROWS: Place = {
  back: 1, side: 1, roll: 5, solids: [{ x0: -36, x1: -24, z0: POOL.z - 5, z1: POOL.z + 5, top: 0 }], build: buildNarrows, trees: { share: 1.7, near: 1.5 }, strata: true, blade: 0x5d7038,
  tones: { grass: '#52663f', dry: '#6f7046', dirt: '#76684f', path: '#8a7658', rock: '#73756d', warm: '#8f8676', mud: '#463c30' },
};
export const LANTERN: Place = {
  back: 1, side: 1, roll: 0, solids: [], build: buildLantern, meadow: true, blade: 0x8b8a4c,
  tones: { grass: '#7f8450', dry: '#a89a68', dirt: '#a08a66', path: '#bda67c' },
};
