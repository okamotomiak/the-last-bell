// How far the selected shooters reach, laid over the ground. Strong where they hardly miss, fainter the more their aim is out, with a line where they stop shooting. A group shows as one shape.
import * as THREE from 'three';
import { cover, paintSight, type Sight } from './sight.ts';
import { SPEC, groundUnder, isBow, type Blueprint, type OBB, type Scenario, type Unit, type V3 } from '../../sim/model.ts';
import { AIM, SIGHT, aimError, bowReach } from '../../sim/ranges.ts';
import { ROCK } from '../../sim/craft.ts';
import { kitOf, shotSpread } from '../../sim/engine-throw.ts';
import { FAN } from '../../sim/volley.ts';
import { alive, frameAt, indexOf, pose, POSE, rootId, type Recording } from '../recording.ts';
import { isDown } from '../story.ts';
import type { Ghost } from '../editing.ts';
import { TONE } from './marks.ts';
import { landHeight } from './world.ts';

/** Where one shooter reaches: from lo to hi metres, `half` radians to either side of yaw. `miss` is how far a shot strays over how far it may, at half the way out and right out. */
export interface Fan { id?: string; eye?: number; elevatedRange?: boolean; x: number; z: number; lo: number; hi: number; yaw: number; half: number; raid: boolean; miss: [number, number] }
const rad = Math.PI / 180;
/** An arrow has to find a man this wide. */
const MAN = 0.35;

export function bowFan(type: string, raid: boolean, at: V3, feet: number, rain: number, career?: Unit['career'], rides = false, equipment?: string): Fan | null {
  const eye = feet + 1.47;
  if (type === 'mountainMage') return { eye, x: at[0], z: at[2], lo: ROCK.near, hi: ROCK.reach, yaw: 0, half: Math.PI, raid, miss: [.3, 1] }; /* a rock is as wide as a head, and he throws it as he would by hand */
  if (!isBow(type)) return null; const who: keyof typeof AIM = type === 'mountedArcher' ? 'saddle' : raid || rides ? 'raid' : 'post', hi = who === 'post' ? bowReach(type, feet - 0.05, rain, career, equipment) : SIGHT, miss = (d: number) => d * aimError(who, d) / MAN;
  return { eye, elevatedRange: who === 'post', x: at[0], z: at[2], lo: 0, hi, yaw: 0, half: Math.PI, raid, miss: [miss(hi / 2), miss(hi)] };
}
export function engineFan(type: string, raid: boolean, x: number, z: number, yaw: number, id?: string, top = 1): Fan | null {
  const k = kitOf(type, raid ? 'raid' : 'home'); if (!k) return null; const miss = (d: number) => type === 'volley' ? (FAN.near + FAN.far * d) / 1 : shotSpread(k, d, 0) / (k.flat ? MAN * 2 : k.r);
  return { id, eye: top + k.up, x, z, lo: k.min, hi: k.max, yaw, half: Math.min(180, k.arc) * rad, raid, miss: [miss(k.max / 2), miss(k.max)] };
}
/** Of what is selected in the yard. */
export const fansBuilt = (bp: Blueprint, picked: ReadonlySet<string>, rain: number): Fan[] => !picked.size ? [] : [
  ...bp.units.filter(u => picked.has(u.id)).map(u => bowFan(u.kind, false, [u.x, u.y, u.z], u.y, rain, u.career, false, u.equipment)),
  ...bp.pieces.filter(p => picked.has(p.id) && !p.inactive).map(p => engineFan(p.kind, false, p.x, p.z, p.yaw * rad, p.id, p.y + SPEC[p.kind].size[1]/2))].filter(f => !!f);
/** Of what is in hand. */
export const fansInHand = (ghosts: readonly Ghost[], rain: number): Fan[] => ghosts.filter(g => !g.error).map(({ piece: p, unit: u }) =>
  u ? bowFan(u.kind, false, [u.x, u.y, u.z], u.y, rain, u.career, false, u.equipment) : p ? engineFan(p.kind, false, p.x, p.z, p.yaw * rad, p.id, p.y + SPEC[p.kind].size[1]/2) : null).filter(f => !!f);

const buf = new Float32Array(POSE), Q = new THREE.Quaternion(), V = new THREE.Vector3();
/** Of whoever is selected while a siege runs or is watched again, on either side. */
export function fansLive(r: Recording, tick: number, sel: string | null, squad: string[], rain: number, bp: Blueprint): Fan[] {
  if (!sel || !r.frames.length) return []; const out: Fan[] = [], ix = indexOf(r), fi = frameAt(r, tick);
  for (const id of new Set([sel, ...squad])) {
    const slot = ix.slot.get(id), b = slot === undefined ? undefined : r.bodies[slot]; if (!b || rootId(b.id) !== id || !b.type || !alive(b, tick) || !pose(r, b.slot, tick, fi, buf)) continue; let f: Fan | null = null; const raid = b.side === 'raid';
    if (b.kind === 'unit') { if (!b.animal && !isDown(r, id, tick)) f = bowFan(b.type, raid, [buf[0], buf[1], buf[2]], buf[1] - 0.85, rain, bp.units.find(u => u.id === id)?.career, /(on|from) the Dornak$|^Holding on$/.test(ix.note(id, tick)?.reason ?? ''), (ix.equippedAt.get(id) ?? Infinity) <= tick ? b.type : bp.units.find(u => u.id === id)?.equipment); }
    else if (b.kind === 'engine') { V.set(0, 0, 1).applyQuaternion(Q.set(buf[3], buf[4], buf[5], buf[6])); f = engineFan(b.type, raid, buf[0], buf[2], Math.atan2(V.x, V.z), b.id, buf[1]+b.dims[1]/2); }
    if (f) out.push(f);
  }
  return out;
}

const MOST = 32;
/** So many at most: of those who stand close together one speaks for the others. */
export function fewer(list: Fan[], most = MOST): Fan[] {
  let out = list; for (let d = 0.5; out.length > most; d *= 1.5) out = list.reduce<Fan[]>((all, f) => (all.some(o => o.raid === f.raid && Math.abs(o.hi - f.hi) < d && Math.abs(o.yaw - f.yaw) < 0.1 && Math.hypot(o.x - f.x, o.z - f.z) < d) ? all : [...all, f]), []); return out;
}

const VERT = /* glsl */ `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform sampler2D coverMap; uniform float bands; uniform int n; uniform vec4 at[${MOST}], how[${MOST}]; uniform vec3 own, raid; uniform float edge, fill; varying vec2 vP;
void main() {
  float near[2], good[2]; near[0] = near[1] = 1e3; good[0] = good[1] = 0.0;
  for (int i = 0; i < ${MOST}; i++) {
    if (i >= n) break; vec4 f = at[i], h = how[i]; int s = h.y < 0.0 ? 1 : 0; float wide = abs(h.y); vec2 p = vP - f.xy; float r = length(p), d = max(r - f.w, f.z > 0.0 ? f.z - r : -1e3);
    if (wide < 3.14) { float c = cos(h.x), k = sin(h.x), ahead = p.x * k + p.y * c, side = abs(p.x * c - p.y * k); d = max(d, side * cos(wide) - ahead * sin(wide)); }
    near[s] = min(near[s], d);
    if (fill > 0.0 && d < 0.0 && r > 0.001) {
      float bearing = fract(atan(p.y,p.x) / 6.28318530718);
      float row = (float(i) + min(r/f.w,0.99999)) / bands;
      if (texture2D(coverMap,vec2(bearing,row)).r > 0.5) continue;
    }
    // through no miss at all at the shooter, and what it is at half the way out and right out
    if (d < 0.0) { float u = r / f.w, m = u * (4.0 * h.z - h.w) + u * u * (2.0 * h.w - 4.0 * h.z); good[s] = max(good[s], 1.0 / (1.0 + m * m)); }
  }
  float px = max(length(fwidth(vP)), 0.001), w = max(0.07, px * 0.9), a = 0.0; vec3 c = own;
  for (int s = 0; s < 2; s++) { float line = 1.0 - smoothstep(w, w + px, abs(near[s])), b = max(line * edge, near[s] < 0.0 ? (0.03 + 0.31 * good[s]) * fill : 0.0); if (b > a) { a = b; c = s == 1 ? raid : own; } }
  // Only hatch where every selected shooter lacks a direct shot.
  if (fill > 0.0 && min(near[0],near[1]) < 0.0 && max(good[0],good[1]) == 0.0) {
    float stripe = abs(fract((vP.x + vP.y) * 1.65) - 0.5);
    float ink = 1.0 - smoothstep(0.075, 0.075 + min(0.35, px*1.65), stripe);
    float shade = 0.29 + ink * 0.36;
    if (shade > a) { c = mix(vec3(0.067,0.017,0.012),vec3(1.0,0.34,0.095),ink); a = shade; }
  }
  if (a < 0.004) discard; gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
/** A sheet over the land, fine where the fighting is and coarse further out. */
function sheet(s: Scenario) {
  const line = (a: number, b: number) => { const o: number[] = []; for (let v = a - 2; v <= b + 2; v += 0.5) o.push(v); for (let v = a - 2, d = 1; v > a - 62;) o.unshift(v -= (d = Math.min(3, d * 1.12))); for (let v = o[o.length - 1], d = 1; v < b + 62;) o.push(v += (d = Math.min(3, d * 1.12))); return o; };
  const terrain = s.terrain.filter(t => t.as !== 'tree');
  const y = s.yard, X = line(y.x0, y.x1), Z = line(y.z0, y.z1), pos = new Float32Array(X.length * Z.length * 3), at: number[] = [], dot: OBB = { c: [0, 0, 0], h: [0.1, 0.1, 0.1], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }; let o = 0;
  for (const z of Z) for (const x of X) { dot.c = [x, 50, z]; const out = x < y.x0 || x > y.x1 || z < y.z0 || z > y.z1; pos[o++] = x; pos[o++] = Math.max(0, landHeight(s, x, z), groundUnder(dot, terrain)) + (out ? 0.3 : 0.06); pos[o++] = z; }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) { const a = j * X.length + i, b = a + X.length; at.push(a, b, a + 1, a + 1, b, b + 1); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setIndex(at);
}
export class RangeArt {
  group = new THREE.Group(); private s: Scenario; private ready = false; private at = Array.from({ length: MOST }, () => new THREE.Vector4()); private how = Array.from({ length: MOST }, () => new THREE.Vector4()); private n = { value: 0 }; private mats: THREE.ShaderMaterial[];
  private mask = { value: null as THREE.DataTexture | null };
  private bands = { value: 0 };
  private previous?: Sight;
  private last?: { bp: Blueprint; rec: Recording | null; bucket: number; key: string };
  constructor(s: Scenario) {
    this.s = s; this.group.visible = false;
    // the second one is the outline seen faintly through walls, like the marks
    this.mats = [[0.9, 1, 1], [0.22, 0, 0]].map(([edge, fill, test]) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: !!test, side: THREE.DoubleSide, toneMapped: false, uniforms: { coverMap: this.mask, bands: this.bands, n: this.n, at: { value: this.at }, how: { value: this.how }, own: { value: TONE.verd }, raid: { value: TONE.ember }, edge: { value: edge }, fill: { value: fill } } }));
  }
  show(all: Fan[], bp: Blueprint, rec: Recording | null, tick: number) {
    this.group.visible = all.length > 0; if (!all.length) return;
    if (!this.ready) { this.ready = true; const g = sheet(this.s); for (const m of this.mats) { const k = new THREE.Mesh(g, m); k.frustumCulled = false; k.raycast = () => {}; k.renderOrder = 5; this.group.add(k); } }
    const list = fewer(all);
    // Cache across camera changes and pauses. During playback, update moving
    // cover at 10 Hz, keeping work bounded for a whole squad.
    const bucket = Math.floor(tick / 6);
    const key = list.map(f => [f.id, f.x.toFixed(1), f.z.toFixed(1), f.eye?.toFixed(1), f.hi, f.elevatedRange].join(',')).join(';');
    const last = this.last;
    if (!last || last.bp !== bp || last.rec !== rec || last.bucket !== bucket || last.key !== key) {
      const scene = cover(this.s,bp,rec,tick);
      const prior = this.previous;
      if (!prior || last?.key !== key || prior.clouds.length || scene.clouds.length ||
          prior.boxes.length !== scene.boxes.length || scene.boxes.some((o,i) => {
            const b = prior.boxes[i];
            return b.id !== o.id || b.floor !== o.floor || o.c.some((x,j) =>
              Math.abs(x-b.c[j]) > .015 || o.h[j] !== b.h[j] ||
              o.ax[j].some((v,k) => Math.abs(v-b.ax[j][k]) > .005));
          })) {
        this.previous = scene;
        this.updateMask(list, scene);
      }
      this.last = { bp, rec, bucket, key };
    }
    this.n.value = list.length;
    list.forEach((f, i) => {
      this.at[i].set(f.x, f.z, f.lo, f.hi);
      this.how[i].set(f.yaw, f.raid ? -f.half : f.half, f.miss[0], f.miss[1]);
    });
  }
  private updateMask(list: Fan[], scene: Sight) {
    const n = list.length, angles = n <= 2 ? 512 : n <= 8 ? 256 : 128, rows = n <= 2 ? 128 : 64;
    if (this.bands.value !== n) {
      this.mask.value?.dispose();
      const bytes = new Uint8Array(angles*rows*n);
      this.mask.value = new THREE.DataTexture(bytes, angles, rows*n, THREE.RedFormat);
      this.bands.value = n;
    }
    const map = this.mask.value!;
    list.forEach((f,i) => paintSight(map.image.data as Uint8Array, i*angles*rows, angles, rows, f, scene));
    map.needsUpdate = true;
  }
  dispose() { this.mask.value?.dispose(); for (const m of this.mats) m.dispose(); (this.group.children[0] as THREE.Mesh | undefined)?.geometry.dispose(); }
}
