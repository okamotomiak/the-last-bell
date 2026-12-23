// What a golem looks like once siege engines have broken pieces off it: the lean of a one armed walk,
// the crawl on its fists, the blows it has left, the stumps, and the limbs lying in the yard.
// Everything comes from the recording clock and where the golem was, so rewinding works.
import * as T from 'three';
import { ACT, CONTACT, CRAWL, HANGS, HAUL, PLANT, type Act } from '../../sim/golem.ts';
import { LIMBS, type Limb } from '../../sim/wounds.ts';
import { hash } from '../../sim/math.ts';
import { HZ } from '../../sim/tune.ts';

/** A limb that is gone, and for how many seconds. */
export interface Loss { part: Limb; age: number }
/** Writes where the golem was that many ticks ago: x, floor, z, yaw. */
export type Past = (ago: number, out: Float32Array) => boolean;
export interface Broken { off: readonly Loss[]; kind?: Act; /** how far through its act or haul */ part: number; hauling: boolean; walked: number; seconds: number; fell?: number; past?: Past; tick: number; id: string }

const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp, S = 1.65;
const ROOT: Record<Limb, Name> = { armL: 'LUpper', armR: 'RUpper', legL: 'LHip', legR: 'RHip' };
const BONES = ['Pelvis', 'Ribcage', 'Brow', 'LUpper', 'LElbow', 'LFist', 'RUpper', 'RElbow', 'RFist', 'LHip', 'LKnee', 'LSole', 'RHip', 'RKnee', 'RSole'] as const;
type Name = typeof BONES[number];
const age = (o: Broken, leg: boolean) => o.off.reduce((a, l) => l.part.startsWith('leg') === leg ? Math.max(a, l.age) : a, -1);
/** 0 upright, 1 flat on its front. It drops with the leg and has settled well before it starts to haul. */
export const lying = (off: readonly Loss[], fell?: number) => {
  const a = off.reduce((n, l) => l.part.startsWith('leg') ? Math.max(n, l.age) : n, -1) - (fell ?? 0); return a <= 0 ? 0 : smooth(a * HZ / ACT.crash, .3, .74);
};
/** Fist on the ground, in the model's own size: how far out, how high its middle, and how far ahead when resting and when freshly planted. */
const OUT = 1.12, FIST = .3, REST = 1.08, AHEAD = 1.32;

const V = new T.Vector3(), W = new T.Vector3(), U = new T.Vector3(), D = new T.Vector3(), P = new T.Vector3(), E = new T.Euler(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), past = new Float32Array(4);

/** The bones of one golem, bent after its clips have been applied. */
export class Bent {
  private b = {} as Record<Name, T.Bone>; private fists = { L: new T.Vector3(), R: new T.Vector3() }; private seen = { id: '', tick: -99 };
  /** Where each limb would be if it were still there. The piece that flew off starts from here. */
  readonly was = new Map<Limb, T.Matrix4>(); private home = new Map<Limb, T.Matrix4>(); private stumps = new Map<Limb, T.Mesh>(); private glow?: T.MeshStandardMaterial;
  private root: T.Object3D;
  constructor(root: T.Object3D) {
    this.root = root; root.updateMatrixWorld(true); const top = root.matrixWorld.clone().invert();
    for (const n of BONES) this.b[n] = root.getObjectByName(n) as T.Bone;
    for (const l of LIMBS) { this.was.set(l, new T.Matrix4()); this.home.set(l, top.clone().multiply(this.b[ROOT[l]].matrixWorld).invert()); }
  }
  private kept = BONES.map(() => ({ p: new T.Vector3(), q: new T.Quaternion() })); private bent = false;
  /** The mixer skips a bone whose clip has not moved, so what was bent last time is first put straight. */
  before() { if (this.bent) BONES.forEach((n, i) => { this.b[n].position.copy(this.kept[i].p); this.b[n].quaternion.copy(this.kept[i].q); }); this.bent = false; }
  private keep() { this.bent = true; BONES.forEach((n, i) => { this.kept[i].p.copy(this.b[n].position); this.kept[i].q.copy(this.b[n].quaternion); }); }
  private turn(n: Name, w: number, x: number, y = 0, z = 0) { this.b[n].quaternion.slerp(Q.setFromEuler(E.set(x, y, z, 'YXZ')), w); }
  private add(n: Name, x: number, y = 0, z = 0) { this.b[n].quaternion.premultiply(Q.setFromEuler(E.set(x, y, z, 'YXZ'))); }
  /** Two bones reach for a point in the world, the joint between them pushed toward `pole`. `w` blends from the clip. */
  private reach(a: Name, b: Name, c: Name, to: T.Vector3, pole: T.Vector3, w: number) {
    const A = this.b[a], B = this.b[b], C = this.b[c]; A.parent!.updateWorldMatrix(true, false);
    M.copy(A.parent!.matrixWorld).invert(); const t = V.copy(to).applyMatrix4(M).sub(A.position), p = U.copy(pole).transformDirection(M);
    const l1 = B.position.length(), l2 = C.position.length(), d = T.MathUtils.clamp(t.length(), Math.abs(l1 - l2) + .02, (l1 + l2) * .995); t.normalize();
    p.addScaledVector(t, -p.dot(t)).normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    D.copy(t).multiplyScalar(x).addScaledVector(p, y); t.multiplyScalar(d).sub(D);
    Q.setFromUnitVectors(W.copy(B.position).normalize(), D.normalize()); A.quaternion.slerp(Q, w);
    // the second bone is turned as seen from the first at its full bend
    Q2.setFromUnitVectors(W.copy(C.position).normalize(), t.applyQuaternion(Q.invert()).normalize()); B.quaternion.slerp(Q2, w);
  }
  /** Turns a bone to stand as the golem stands, whatever its parents do. */
  private level(n: Name, w: number, pitch = 0) {
    const b = this.b[n]; b.parent!.getWorldQuaternion(Q2).invert(); Q.copy(this.root.quaternion).multiply(P2.setFromAxisAngle(X, pitch)).premultiply(Q2); b.quaternion.slerp(Q, w);
  }
  apply(o: Broken, stump: (l: Limb) => T.Mesh, power: number) {
    const gone = (l: Limb) => o.off.some(x => x.part === l), low = lying(o.off, o.fell);
    if (o.off.length) {
      this.keep();
      if (low < 1) this.stand(o, gone, 1 - low);
      if (low > 0) this.crawl(o, gone, low);
      this.root.updateMatrixWorld(true);
    }
    this.seen.id = o.id; this.seen.tick = o.tick;
    let flare = 0;
    for (const l of LIMBS) {
      const bone = this.b[ROOT[l]], loss = o.off.find(x => x.part === l); let s = this.stumps.get(l);
      if (loss) {
        this.was.get(l)!.copy(bone.matrixWorld).multiply(this.home.get(l)!); flare = Math.max(flare, Math.exp(-loss.age * .9));
        if (!s) { this.stumps.set(l, s = stump(l)); bone.parent!.add(s); s.material = this.glow ??= hotStone(); }
        s.position.copy(bone.position); s.position.x *= .88; s.updateMatrixWorld(true);
      }
      if (s) s.visible = !!loss;
      bone.scale.setScalar(loss ? 1e-3 : 1);
    }
    // the broken runes spit bright, then only smoulder
    if (this.glow) this.glow.emissiveIntensity = power * (.75 + .25 * Math.sin(o.seconds * 5.3) + 3 * flare * (.6 + .4 * Math.sin(o.seconds * 41) * Math.sin(o.seconds * 23)));
  }
  /** On its feet with an arm or both gone. */
  private stand(o: Broken, gone: (l: Limb) => boolean, w: number) {
    const L = gone('armL'), R = gone('armR'), u = o.part; if (!L && !R) return;
    const to = L === R ? 0 : L ? 1 : -1, on = w * smooth(age(o, false), .1, 1.3), step = o.walked / (2.24 * S) * Math.PI * 2;
    // Without the weight on that side the body goes over it at every other step, and it is slow to come back.
    const lurch = Math.sin(step + (to > 0 ? 0 : Math.PI)), go = o.kind || o.fell !== undefined ? 0 : 1;
    this.add('Ribcage', on * (to ? .07 : .15 + .03 * go * Math.sin(step * 2)), on * -to * .13, on * (to ? -to * (.13 + go * .075 * lurch) : go * .07 * Math.sin(step)));
    this.add('Brow', on * -.05, on * to * .1, on * to * .1);
    if (o.kind === 'torn') { // the blow spins it round after the arm, and it hangs there before it finds its feet
      const last = o.off.reduce((a, b) => b.age < a.age ? b : a), s = last.part.endsWith('L') ? 1 : -1, hit = smooth(u, 0, .16) * (1 - smooth(u, .42, .95)), sag = smooth(u, .16, .4) * (1 - smooth(u, .55, 1));
      this.add('Ribcage', -.16 * hit + .3 * sag, -s * .62 * hit, -s * (.24 * hit + .12 * sag)); this.add('Brow', .1 * sag, s * .3 * hit, 0);
    }
    if (o.kind !== 'stamp' && o.kind !== 'barge') return;
    const at = CONTACT[o.kind], up = smooth(u, .05, at - .16), down = T.MathUtils.clamp((u - at + .16) / .16, 0, 1) ** 2.4, back = 1 - smooth(u, at + .16, .98), P0 = this.b.Pelvis, feet = [FL, FR];
    this.root.updateMatrixWorld(true); (['LSole', 'RSole'] as const).forEach((n, i) => feet[i].setFromMatrixPosition(this.b[n].matrixWorld));
    if (o.kind === 'stamp') { // weight onto one leg, the knee comes up, and the whole of it drops on the other foot
      const lift = up * (1 - down), sink = down * back; P0.position.x += w * .2 * (up * .9 * (1 - down) + 0); P0.position.y -= w * (.05 * up * (1 - down) + .17 * sink); P0.position.z += w * .12 * sink;
      this.add('Ribcage', w * (-.12 * lift + .34 * sink), 0, w * -.16 * lift);
      feet[1].add(V.set(.1 * up * back, .62 * lift, .42 * up * back).multiplyScalar(S * w).applyQuaternion(this.root.quaternion));
    } else { // winds the shoulder back, then throws its whole body behind it
      const wind = up * (1 - down), drive = down * back; P0.position.z += w * (-.2 * wind + .42 * drive); P0.position.y -= w * (.07 * wind + .16 * drive);
      this.add('Ribcage', w * (-.14 * wind + .5 * drive), w * (-.6 * wind + .75 * drive), w * .12 * drive); this.add('Brow', w * -.3 * drive, w * (.45 * wind - .5 * drive), 0);
    }
    U0.set(0, .15, 1).applyQuaternion(this.root.quaternion);
    (['L', 'R'] as const).forEach((k, i) => { this.reach(`${k}Hip`, `${k}Knee`, `${k}Sole`, feet[i], W0.copy(U0), w); this.level(`${k}Sole`, w); });
  }
  /** Flat out, hauled along by the fists. */
  private crawl(o: Broken, gone: (l: Limb) => boolean, w: number) {
    const arms = (['R', 'L'] as const).filter(k => !gone(`arm${k}`)), one = arms.length === 1, kind = o.kind, dead = o.fell === undefined ? 0 : smooth(o.fell, 0, .55) ** 2;
    const c = o.part * 2, n = Math.floor(c), p = c - n, lead = arms.length ? arms[one ? 0 : n % 2] : 'R', side = lead === 'R' ? -1 : 1;
    // it rears up on the planted fist to throw the other, then drops its chest and drags
    const up = o.hauling ? Math.sin(Math.min(1, p / PLANT) * Math.PI) ** 1.4 : 0, pull = o.hauling && p > PLANT ? Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) : 0;
    const u = o.part, at = CONTACT.grab, wind = kind === 'grab' ? smooth(u, .02, at - .2) * (1 - smooth(u, at - .16, at)) : 0, hit = kind === 'grab' ? smooth(u, at - .12, at) * (1 - smooth(u, .74, 1)) : 0;
    const shake = kind === 'stagger' ? Math.sin(u * 26) * (1 - u) * .12 : 0, breath = Math.sin(o.seconds * 1.7) * .015, fall = arms.length ? dead : 1;
    const tilt = (one ? 1.27 : 1.17) - .17 * up * (one ? .3 : 1) + .07 * pull - .24 * wind + .16 * hit + .3 * fall + breath, swing = side * (.2 * up - .13 * pull) + side * (-.3 * wind + .34 * hit), roll = side * (.13 * up - .05 * pull + .14 * wind) + shake;
    const pel = this.b.Pelvis; pel.position.lerp(V.set(side * -.05 * up + shake * .3, .27 - .03 * fall + .035 * pull, -.62 - .05 * up + .06 * pull), w);
    this.turn('Pelvis', w, tilt * .8, swing * -.35, roll * -.4); this.turn('Ribcage', w, tilt * .22, swing, roll); this.turn('Brow', w, -tilt * (.78 - .5 * fall) - .12 * wind, swing * -.7, -roll * .6);
    // what is left of the legs trails after it, scraping
    for (const [k, s] of [['L', 1], ['R', -1]] as const) if (!gone(`leg${k}`)) { this.turn(`${k}Hip`, w, 1.42 - tilt * .8 + .05 * pull, s * .1, s * .08); this.turn(`${k}Knee`, w, .12 - .2 * pull); this.turn(`${k}Sole`, w, .85); }
    this.root.updateMatrixWorld(true);
    const dt = o.tick - this.seen.tick, fresh = this.seen.id !== o.id || dt < 0 || dt > 9 || low0(w);
    for (const k of arms) {
      const s = k === 'R' ? -1 : 1, mine = k === lead, ahead = P; let x = s * OUT, y = FIST, z = REST, held = false;
      if (o.hauling) {
        // the fist it leans on stays where it was put down until its own turn comes round
        const plant = (cycles: number, out: T.Vector3) => { const ago = (p + cycles) * HAUL; if (!o.past?.(ago, past)) return false; out.set(s * OUT, FIST, AHEAD).multiplyScalar(S).applyAxisAngle(UP, past[3]); out.x += past[0]; out.y += past[1]; out.z += past[2]; return true; };
        const turn = mine && p < PLANT; held = plant(mine ? 0 : 1, ahead);
        if (held && turn) { const e = p / PLANT, m = smooth(e, .06, .96); if (plant(one ? 1 : 2, W0)) ahead.lerpVectors(W0, ahead, m); ahead.y += S * .5 * Math.sin(Math.PI * Math.min(1, e / .97) ** 1.25); }
        if (!held) z = AHEAD;
      } else if (kind === 'grab' && k === (one ? arms[0] : 'R')) { x = s * lerp(lerp(OUT, 1.42, wind), -.18, hit); y = FIST + .75 * wind; z = lerp(lerp(REST, .5, wind), 1.5, hit); }
      if (fall > 0 && o.fell !== undefined) { x = s * lerp(OUT, 1.2, dead); y = lerp(FIST, .36, dead); held = false; }
      if (!held) this.root.localToWorld(ahead.set(x, y, z));
      const f = this.fists[k]; if (fresh) f.copy(ahead); else { const most = 7.5 * Math.max(1, dt) / HZ, d = f.distanceTo(ahead); if (dt) f.lerp(ahead, d < most ? 1 : most / d); }
      this.reach(`${k}Upper`, `${k}Elbow`, `${k}Fist`, f, W0.set(s * .75, .8, -.6).applyQuaternion(this.root.quaternion), w); this.level(`${k}Fist`, w, .25 + (mine ? -.5 * up : 0));
    }
  }
  dispose() { this.glow?.dispose(); }
}
const low0 = (w: number) => w < .02, FL = new T.Vector3(), FR = new T.Vector3(), U0 = new T.Vector3(), W0 = new T.Vector3(), P2 = new T.Quaternion(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);

// ---- broken stone ----
/** Dark split stone with light only along its cracks: `edge` is 0 where a crack runs. */
const HOT = new T.MeshStandardMaterial({ name: 'stump glow', color: 0x66645a, emissive: 0x2bf0a0, emissiveIntensity: 1, roughness: .95, flatShading: true });
HOT.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 edge; varying vec3 vEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEdge;').replace('#include <emissivemap_fragment>', 'float crackAt = min(vEdge.x, min(vEdge.y, vEdge.z)); totalEmissiveRadiance *= smoothstep(.15, .03, crackAt) + .1 * smoothstep(.9, 0., crackAt); diffuseColor.rgb *= .45 + .55 * smoothstep(.1, .5, crackAt);');
};
const hotStone = () => { const m = HOT.clone(); m.onBeforeCompile = HOT.onBeforeCompile; return m; };
/** The broken end: a rough lump, jagged on the side `out` where the limb went, cracked into a few big pieces. */
function rubble(r: number, out: T.Vector3, seed: number) {
  const g = new T.IcosahedronGeometry(r, 2), p = g.attributes.position as T.BufferAttribute, n = p.count / 3, way = out.clone().normalize(), cell: number[] = [], sides = new Map<string, number[]>(), at = new T.Vector3();
  const seeds = Array.from({ length: 9 }, (_, i) => new T.Vector3(hash(i, seed) - .5, hash(i, seed + 1) - .5, hash(i, seed + 2) - .5).normalize().multiplyScalar(r)), key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v / r * 50)).join();
  for (let f = 0; f < n; f++) {
    at.set(0, 0, 0); for (let k = 0; k < 3; k++) at.add(V.fromBufferAttribute(p, f * 3 + k)); at.divideScalar(3); let best = 0; seeds.forEach((s, i) => { if (s.distanceToSquared(at) < seeds[best].distanceToSquared(at)) best = i; }); cell.push(best);
    for (let k = 0; k < 3; k++) { const e = [key(f * 3 + (k + 1) % 3), key(f * 3 + (k + 2) % 3)].sort().join('|'), l = sides.get(e); if (l) l.push(f); else sides.set(e, [f]); }
  }
  const edge = new Float32Array(p.count * 3).fill(1), move: number[] = [];
  for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { const [a, b] = sides.get([key(f * 3 + (k + 1) % 3), key(f * 3 + (k + 2) % 3)].sort().join('|'))!; if (b !== undefined && cell[a] !== cell[b]) for (let j = 0; j < 3; j++) edge[(f * 3 + j) * 3 + k] = +(j === k); }
  for (let i = 0; i < p.count; i++) { const [x, y, z] = key(i).split(',').map(Number), h = hash(x * 7 + y * 131, z * 17 + seed), front = Math.max(0, V.fromBufferAttribute(p, i).dot(way) / r); move.push(1 - .3 * front + (h - .5) * (.16 + .85 * front)); }
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * move[i], p.getY(i) * move[i], p.getZ(i) * move[i]);
  g.setAttribute('edge', new T.BufferAttribute(edge, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, HOT); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; return m;
}
const stubs = new Map<Limb, T.Mesh>();
export function stump(l: Limb) {
  let g = stubs.get(l); if (!g) { const s = l.endsWith('L') ? 1 : -1, arm = l.startsWith('arm'); stubs.set(l, g = rubble(arm ? .31 : .3, arm ? V.set(s, .1, 0) : V.set(s * .35, -1, 0), LIMBS.indexOf(l) + 3)); }
  return g.clone();
}

/** The very triangles of one limb, cut from the golem's own body and still in its place. */
function cut(body: T.BufferGeometry, bones: T.Bone[], bind: T.Matrix4, l: Limb) {
  const mine = new Set<number>(), root = bones.find(b => b.name === ROOT[l])!; root.traverse(o => { const i = bones.indexOf(o as T.Bone); if (i >= 0) mine.add(i); });
  const ix = body.attributes.skinIndex, w = body.attributes.skinWeight, names = ['position', 'normal', 'uv', 'color'], out = new T.BufferGeometry(), keep: number[] = [];
  const on = (i: number) => { let n = 0; for (let k = 0; k < 4; k++) if (mine.has(ix.getComponent(i, k))) n += w.getComponent(i, k); return n > .5; };
  for (const g of body.groups) { const from = keep.length; for (let i = g.start; i < g.start + g.count; i += 3) if (on(i) && on(i + 1) && on(i + 2)) keep.push(i, i + 1, i + 2); out.addGroup(from, keep.length - from, g.materialIndex); }
  for (const name of names) { const a = body.attributes[name], b = new Float32Array(keep.length * a.itemSize); keep.forEach((i, j) => { for (let k = 0; k < a.itemSize; k++) b[j * a.itemSize + k] = a.getComponent(i, k); }); out.setAttribute(name, new T.BufferAttribute(b, a.itemSize)); }
  return out.applyMatrix4(bind);
}
/** One limb lying in the yard. The middle of its body is the middle of the limb as it hung. */
export class Severed {
  readonly root = new T.Group(); private mats: T.MeshStandardMaterial[]; private glow: T.MeshStandardMaterial; private rest = new T.Matrix4(); private part?: Limb; private mesh = new T.Mesh(); private end?: T.Mesh; private end0?: T.MeshStandardMaterial;
  private kit: { levels: T.BufferGeometry[]; mats: T.MeshStandardMaterial[]; skeleton: T.Skeleton; bind: T.Matrix4; limbs: Map<Limb, T.BufferGeometry>; joints: Map<Limb, T.Vector3> };
  constructor(kit: Severed['kit'], dress: (m: T.MeshStandardMaterial[], power: { value: number }) => void) {
    this.kit = kit; this.mats = kit.mats.map(m => m.clone()); this.glow = this.mats[1]; dress(this.mats, this.power); this.root.matrixAutoUpdate = false; this.root.add(this.mesh); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.raycast = () => {}; this.mesh.material = this.mats;
  }
  private power = { value: 1 };
  draw(l: Limb, at: T.Vector3, q: T.Quaternion, seconds: number, from: T.Matrix4 | undefined, ghost: number, mark: number) {
    if (this.part !== l) {
      this.part = l; let g = this.kit.limbs.get(l); if (!g) this.kit.limbs.set(l, g = cut(this.kit.levels[0], this.kit.skeleton.bones, this.kit.bind, l)); this.mesh.geometry = g;
      if (this.end) this.root.remove(this.end); const s = l.endsWith('L') ? 1 : -1, arm = l.startsWith('arm'), h = HANGS[arm ? 'arm' : 'leg'];
      this.root.add(this.end = rubble(arm ? .27 : .25, V.set(-s, arm ? .5 : 2, 0), LIMBS.indexOf(l) + 9)); this.end.position.copy(this.kit.joints.get(l)!).lerp(V.set(s * h[0] / S, h[1] / S, h[2] / S), .22);
      this.end0?.dispose(); this.end.material = this.end0 = hotStone();
      this.rest.makeRotationZ(-s * h[3]).scale(V.set(S, S, S)).multiply(M.makeTranslation(-s * h[0] / S, -h[1] / S, -h[2] / S));
    }
    const w = from ? smooth(seconds, 0, .24) : 1; FL.copy(at); Q.copy(q);
    // it leaves the shoulder from exactly where the arm was
    if (w < 1) { M.copy(this.rest).invert().premultiply(from!).decompose(FL, Q, V); FL.lerp(at, w); Q.slerp(q, w); }
    this.root.matrix.compose(FL, Q, V.set(1, 1, 1)).multiply(this.rest);
    this.root.matrixWorldNeedsUpdate = true;
    const dim = (1 - smooth(seconds, .3, 3.4)) * (.55 + .45 * Math.sin(seconds * 37) * Math.sin(seconds * 15.7)); // the light goes out of it by fits and starts
    this.power.value = dim; this.glow.emissiveIntensity = 1.35 * Math.max(0, dim); this.end0!.emissiveIntensity = 1.6 * Math.max(0, dim);
    for (const [i, k] of this.mats.entries()) { if (i !== 1) k.emissive.setHex(mark); k.opacity = 1 - ghost; if (k.transparent !== ghost > 0) { k.transparent = ghost > 0; k.needsUpdate = true; } }
  }
  dispose() { for (const m of this.mats) m.dispose(); this.end0?.dispose(); }
}
export const isHaul = (aux: number) => Math.floor(aux + 1e-3) === CRAWL;
/** Which limb a recorded body is, if it is one. */
export const limbOf = (id: string) => LIMBS.find(l => id.startsWith(`limb-${l}-`));
export const jointOf = (skeleton: T.Skeleton, l: Limb) => new T.Vector3().setFromMatrixPosition(skeleton.bones.find(b => b.name === ROOT[l])!.matrixWorld);
