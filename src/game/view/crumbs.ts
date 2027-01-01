// The small stuff a breaking stone leaves: a low heap where one went to pieces, and a few bits under every crack and lost corner. Only drawn: nobody trips over it and nobody has to clear it. All of it follows from the event and the time since, so a rewind shows the same.
import * as THREE from 'three';
import { hash } from '../../sim/math.ts';
import { stoneColor } from '../../sim/ashlar.ts';
import type { V3 } from '../../sim/model.ts';
import { HZ, type SimEvent } from '../../sim/tune.ts';
import { terrainAt, type Recording } from '../recording.ts';
import { Batch, pen } from './batch.ts';
import { cutMaterial } from './material.ts';
import { shardMesh, wander } from './shardArt.ts';
import { shatter, type Shard } from '../../sim/shards.ts';
import { LIMESTONE, stoneModel, type Model } from './stonewatch.ts';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Colour of the stones a player builds with, small and great, and of the ready-made castles, as the kit has them. */
export const ROCK = { small: new THREE.Color(.64, .76, .96), great: new THREE.Color(1.12, 1.04, .86), ball: new THREE.Color(.86, .87, .88) };
/** The same grey as the small stones, less blue: bits this small are mostly seen from their shaded side. */
const GRIT = new THREE.Color(.76, .8, .9), lime = new THREE.Color();
export const castleColor = (land: string | undefined, section: number, key: number) => lime.set(stoneColor(land as never, section, key)).multiply(LIMESTONE.color).multiplyScalar(LIMESTONE.tint);
/** Breaks drawn at once, the newest first, and bits in the heap of one cubic metre. */
const MOST = 170, FEW = 45, BITS = 34;
/** The stone, by the length of its side, above which a heap grows by having more bits and no longer only by bigger ones, and the most bits in one heap. */
const GREAT = .88, PILE = 110;
/** Bits come in three shapes. */
const KINDS = 3;

/** One rough lump, about 1 across. */
function lump(seed: number) {
  const s: Shard = shatter({ of: [1.5, 1.3, 1.4], cuts: [] }, [.1, 0, 0], 6, seed * 71 + 5).reduce((a, b) => (a.cuts.length >= b.cuts.length ? a : b)), g = shardMesh(s, false), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.pos), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.nor), 3)); geo.setIndex(g.raw.map((_, i) => i));
  geo.computeBoundingBox(); const b = geo.boundingBox!, c = b.getCenter(new THREE.Vector3()), d = b.getSize(new THREE.Vector3()); geo.translate(-c.x, -c.y, -c.z); geo.scale(1 / d.x, 1 / d.y, 1 / d.z); return geo;
}
/** A ball as wide as this, in metres, or wider is drawn with the surface of a cut stone: stretched that far, the facets of a thrown boulder would be as big as doors. */
export const GREAT_BALL = 1.1;
/** A great ball of stone, 1 from the middle to the face, dressed round with the chisel and never quite true. */
export function ballModel(): Model {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 18).deleteAttribute('normal').deleteAttribute('uv'), 1e-4), at = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) { const p: V3 = [at.getX(i), at.getY(i), at.getZ(i)], k = .985 + .014 * wander(p, 2.6) + .007 * wander(p, 7); at.setXYZ(i, p[0] * k, p[1] * k, p[2] * k); }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(at.count * 2), 2));
  const model = stoneModel(g, cutMaterial('Round stone', new THREE.Color(1, 1, 1)), 1), s = model.geometry.attributes.aS as THREE.BufferAttribute; for (let i = 0; i < s.count; i++) s.setZ(i, .5); return model; // newly cut, so nothing grows on it
}
/** The ground below a place: rock and castle floors, but nothing that may be carried off or knocked over. Null over water. */
export function groundUnder(r: Recording, tick: number, x: number, z: number, top: number): number | null {
  if (r.scenario.moats?.some(m => x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1)) return null;
  let y = 0; for (const { c, h } of terrainAt(r, tick)) { const at = c[1] + h[1]; if (at <= top && at > y && Math.abs(x - c[0]) < h[0] && Math.abs(z - c[2]) < h[2]) y = at; } return y;
}
interface Bit { from: V3; to: V3; time: number; size: V3; turn: THREE.Quaternion; spin: V3; kind: number; seed: number }
/** Where the bits of one break start and end. `way`: which way the blow went. */
export function scatter(e: SimEvent, floor: number, way: { x: number; z: number }): Bit[] {
  const whole = e.crumbs, d = whole ?? [.3, .25, .3], vol = d[0] * d[1] * d[2], side = Math.cbrt(vol), key = e.tick * 31 + Math.round(e.pos[0] * 97) + Math.round(e.pos[2] * 57);
  const over = Math.max(1, side / GREAT), lump = side / over ** .7;
  const n = whole ? Math.round(Math.min(PILE, Math.min(30, 7 + BITS * vol) * over ** 1.5)) : e.type === 'chip' ? 4 : 7, r = (i: number, k: number) => hash(key + i * 13, k), high = whole ? .3 * side : 0, wide = whole ? side * 1.05 : .55;
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4 + r(0, 1) * 6.28, u = Math.sqrt((i + .5) / n), k = whole ? lump * (.62 - .3 * u) * (.55 + .75 * r(i, 2)) : (i ? .07 : .15) * (.7 + .6 * r(i, 2)), size: V3 = [k * (1 + .4 * r(i, 3)), k * (.55 + .4 * r(i, 4)), k];
    const push = whole ? .25 : .5, to: V3 = [e.pos[0] + Math.cos(a) * u * wide + way.x * push * r(i, 5), 0, e.pos[2] + Math.sin(a) * u * wide + way.z * push * r(i, 5)]; to[1] = floor + high * (1 - u * u) + size[1] * .36;
    const from: V3 = [e.pos[0] + (r(i, 6) - .5) * d[0] * .7, Math.max(to[1], e.pos[1] + (r(i, 7) - .5) * d[1] * .8), e.pos[2] + (r(i, 8) - .5) * d[2] * .7];
    return { from, to, time: Math.sqrt(2 * (from[1] - to[1]) / 9.8) + .12 + .22 * r(i, 9), size, turn: new THREE.Quaternion().setFromEuler(new THREE.Euler((r(i, 10) - .5) * .7, r(i, 11) * 6.28, (r(i, 12) - .5) * .7)), spin: [r(i, 13) - .5, r(i, 14) - .5, r(i, 15) - .5], kind: Math.floor(r(i, 16) * KINDS), seed: r(i, 17) };
  });
}
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), X = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
export class Crumbs {
  private batches: Batch[]; readonly group = new THREE.Group(); private known = new WeakMap<SimEvent, { floor: number | null; bits: Bit[] }>();
  constructor() {
    const mat = cutMaterial('Rubble', new THREE.Color(1, 1, 1));
    this.batches = Array.from({ length: KINDS }, (_, i) => { const b = new Batch(new THREE.BufferGeometry(), { cap: 256 }), model = stoneModel(lump(i), mat, 1), s = model.geometry.attributes.aS as THREE.BufferAttribute; for (let k = 0; k < s.count; k++) s.setZ(k, .5); b.install(model, true); this.group.add(b.mesh); return b; });
    this.group.matrixAutoUpdate = false;
  }
  draw(r: Recording | null, breaks: readonly SimEvent[], tick: number, reduced: boolean, blow: (e: SimEvent) => { x: number; z: number }) {
    for (const b of this.batches) b.begin();
    if (r) for (let i = breaks.length - 1, n = 0; i >= 0 && n < (reduced ? FEW : MOST); i--) {
      const e = breaks[i]; if (e.tick > tick) continue; n++;
      let k = this.known.get(e); const old = k?.floor;
      if (!k || old! > .05) { const floor = groundUnder(r, tick, e.pos[0], e.pos[2], e.pos[1] + .1); if (!k || floor !== old) this.known.set(e, k = { floor, bits: floor === null ? [] : scatter(e, floor, blow(e)) }); }
      const age = (tick - e.tick) / HZ, castle = /^(ashlar|masonry)-(\d+)(?:-(\d+))?/.exec(e.id), fell = /^(rubble|chip)-/.test(e.id);
      const c = castle || fell ? castleColor(r.scenario.land, +(castle?.[2] ?? 0), +(castle?.[3] ?? 1)) : /^block/.test(e.id) ? ROCK.great : GRIT;
      pen.reset(); for (const b of k.bits) {
        const u = Math.min(1, age / b.time), up = (b.time * b.time * 9.8 / 2 - (b.from[1] - b.to[1])) * u; // thrown up just enough to land in time
        P.set(b.from[0] + (b.to[0] - b.from[0]) * u, u < 1 ? b.from[1] + up - 4.9 * (u * b.time) ** 2 : b.to[1], b.from[2] + (b.to[2] - b.from[2]) * u);
        Q.copy(b.turn); if (u < 1) { const w = (1 - u) * 6; R.setFromAxisAngle(X.set(...b.spin).normalize(), w); Q.premultiply(R); }
        const shade = .82 + .36 * b.seed; pen.r = 2 * c.r * shade - 1; pen.g = 2 * c.g * shade - 1; pen.b = 2 * c.b * shade - 1; /* aS.z is a half here, so that no moss grows on fresh rubble: see VERT in material.ts */ pen.seed = b.seed;
        this.batches[b.kind].put(M.compose(P, Q, Z.set(...b.size)));
      }
    }
    for (const b of this.batches) b.end(); pen.reset();
  }
  dispose() { for (const b of this.batches) b.dispose(); }
}
