// The Dornak as it is drawn: a slow four-beat walk under a great weight, the ram, the kneeling and the fall, and the deck its riders
// stand on. The shape is on the same skeleton as the dog and the bear, and the paws are planted by the same footfalls.
// Everything comes from the recording and the tick, so any moment can be drawn from cold.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { BEHIND, BUCKLES, DECK, DEED, DORNAK_POSE, FALLS, KNEELS, LANDS, type Deed } from '../../sim/dornak.ts';
import { HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import { frameAt, type Index, type Recording } from '../recording.ts';
import { loader } from './gltf.ts';
import { animalModel, BeastRig, newPose, type AnimalModel, type Body } from './beastRig.ts';
import { PawTrack } from './beastGait.ts';
import { add, carry, lift } from './beastPose.ts';
import { brace, RAIL, sway, type Under } from './dornakCrew.ts';
import type { BloodHistory } from './blood.ts';
import type { Noise } from './gait.ts';
import type { Walk } from './people.ts';
import { WorkPose } from './work.ts';
import { coat } from './wildlife.ts';

const { smoothstep: s, clamp } = T.MathUtils, TAU = Math.PI * 2;
/** Up to 1 between a and b and back to 0 between c and d. */
const swell = (t: number, a: number, b: number, c: number, d: number) => s(t, a, b) * (1 - s(t, c, d));
const NAME = new Map(Object.entries(DORNAK_POSE).map(([k, v]) => [v, k as keyof typeof DORNAK_POSE]));
type Shape = NonNullable<Parameters<typeof add>[2]>;
/** Named poses. The snout is `jaw`: above 0 it curls in under the head, below 0 it is raised. */
const POSE: Record<'back' | 'drive' | 'low' | 'high' | 'roar' | 'graze' | 'flinch', Shape> = {
  back: { y: -.17, z: -.42, pitch: -.13, flex: .2, neck: .24, head: .34, jaw: 1.5, ears: .8, tail: -.25 },
  drive: { y: -.1, z: .4, pitch: .055, flex: -.1, neck: .13, head: .2, jaw: 1.7, ears: 1, tail: .5 },
  low: { y: -.08, pitch: .02, neck: .26, head: .3, jaw: 1.1, ears: .8 },
  high: { y: .03, z: .1, pitch: -.05, neck: -.2, head: -.36, jaw: .5, ears: .8 },
  roar: { y: .02, z: -.12, pitch: -.07, flex: -.08, neck: -.24, head: -.42, jaw: -2.1, ears: .6, tail: .3 },
  graze: { y: -.05, z: .04, pitch: .035, neck: .34, head: .3, jaw: .1 },
  flinch: { y: -.05, z: -.06, x: .05, bend: -.1, neck: .1, headYaw: -.22, headRoll: .1, jaw: .8, ears: 1 },
};
/** A foreleg folded under it, standing on the wrist, and a leg lying loose. Out, up, forward, heel, toes. */
const KNELT: [number, number, number, number, number] = [.03, .3, -.3, 2.3, .3];

const still = [0, 1, 2, 3].map(() => new Float64Array(4)), shift = still.map(v => v.slice());
const p = newPose(), up = new T.Vector3(0, 1, 0), point = new T.Vector3(), one = new T.Vector3(1, 1, 1), turnQ = new T.Quaternion(), tiltQ = new T.Quaternion(), ahead = new T.Vector3(0, 0, 1), M = new T.Matrix4(), M2 = new T.Matrix4(), euler = new T.Euler();
const codeAt = (r: Recording, i: number, slot: number) => { const f = r.frames[i]; return f && slot < f.n ? f.xf[slot * STRIDE + 8] * 2 / QS : -1; };
const deedOf = (aux: number): Deed | undefined => { const k = NAME.get(Math.floor(aux + 1e-3)); return k && k in DEED ? k as Deed : undefined; };
/** How far it has knelt by its pose code, exactly as the rules have it. */
const bent = (aux: number) => { const k = deedOf(aux), u = clamp(aux - Math.floor(aux + 1e-3), 0, 1), e = u * u * (3 - 2 * u); return k === 'kneel' ? e : k === 'rise' ? 1 - e : 0; };

/** One deed, `u` of the way through, showing as `w`. */
function act(rig: BeastRig, k: Deed, u: number, w: number, side: number) {
  const t = u * DEED[k] / HZ;
  if (k === 'ram') {
    // Back over the hind legs, head down, then through the forelegs. The blow runs back along the body and rocks the platform.
    add(p, rig, POSE.back, w * swell(u, .03, .3, .39, LANDS)); add(p, rig, POSE.drive, w * swell(u, .4, LANDS, .68, .92));
    const q = t - LANDS * DEED.ram / HZ;
    if (q > 0) {
      const ring = (late: number, fast: number, dies: number) => q < late ? 0 : Math.exp(-(q - late) * dies) * Math.sin((q - late) * fast);
      p.z -= w * .17 * ring(0, 13, 5); p.neck += w * .16 * ring(0, 17, 6); p.head -= w * .2 * ring(.02, 17, 6);
      p.flex += w * .15 * ring(.05, 16, 5); p.pitch -= w * .05 * ring(.07, 15, 4.5); p.y += w * .05 * ring(.05, 19, 5);
      // then it shakes the blow out of its skull, slower and slower
      const shake = w * swell(q, .38, .55, .62, 1.02) * Math.sin((q - .38) * 19); p.headRoll += .3 * shake; p.headYaw += .16 * shake; p.neckYaw += .09 * shake; p.jaw += .3 * shake;
      p.tail += w * .24 * ring(.16, 12, 3.5); p.curl -= w * .2 * ring(.24, 12, 3.5);
    }
  } else if (k === 'toss') {
    // Down to one side, up and across with the whole neck behind it.
    const load = swell(u, .04, .34, .4, LANDS), through = swell(u, .42, .62, .7, .96), a = side * (load - through);
    add(p, rig, POSE.low, w * load); add(p, rig, POSE.high, w * through);
    p.headYaw += w * .5 * a; p.neckYaw += w * .34 * a; p.headRoll -= w * .3 * a; p.bend += w * .13 * a; p.roll += w * .035 * a; p.x -= w * .08 * a; p.tailYaw -= w * .5 * a;
  } else if (k === 'bellow') {
    const breath = swell(u, 0, .16, .18, .3), cry = swell(u, .14, .3, .7, .97), shake = cry * Math.sin(t * 15);
    p.breath += w * .035 * breath; p.head += w * .16 * breath; p.neck += w * .12 * breath;
    add(p, rig, POSE.roar, w * cry); p.headYaw += w * .07 * shake; p.headRoll += w * .05 * shake; p.jaw += w * .25 * cry * Math.sin(t * 19); p.breath -= w * .02 * cry;
  } else if (k === 'settle') {
    // It shakes itself from the head back, blows out its breath and lets its head sink.
    const wave = (late: number) => swell(t, late, late + .15, .7 + late, 1.15 + late) * Math.sin((t - late) * 21);
    p.headRoll += w * .3 * wave(.1); p.headYaw += w * .1 * wave(.1); p.twist += w * .07 * wave(.24); p.roll += w * .035 * wave(.28); p.tailYaw += w * .7 * wave(.42);
    add(p, rig, POSE.graze, w * .75 * swell(u, .52, .74, .84, 1)); p.jaw += w * .5 * swell(u, .5, .7, .8, 1) * (1 + .4 * Math.sin(t * 30)); p.breath -= w * .03 * swell(u, .5, .62, .7, .95);
  } else { // kneel and rise: one foreleg and then the other folds under it, the hind legs sink after them
    const v = k === 'kneel' ? u : 1 - u, e = v * v * (3 - 2 * v);
    p.y -= w * KNEELS * e; p.pitch += w * .17 * swell(v, .06, .42, .52, .97); p.neck += w * .12 * e; p.head += w * .1 * e; p.jaw += w * 1.3 * e * e * e; p.z -= w * .1 * e; // the snout is tucked in, clear of what stands before it
    for (let i = 0; i < 2; i++) { const n = s(v, .12 + i * .22, .5 + i * .22); lift(p, rig, i, KNELT, w * n); p.paw[i][1] += w * .16 * Math.sin(Math.PI * n); }
  }
}
/** Its death, `t` seconds in. Its legs give way one after another, fore before hind and the low side first, it goes over on its `side`, and head and tail come down last. */
function fall(rig: BeastRig, t: number, side: number, seed: number) {
  const b = BUCKLES / HZ, f = FALLS / HZ, front = s(t, 0, b), hind = s(t, b * .8, f * .72), over = clamp((t - f * .46) / (f * .54), 0, 1) ** 2.7, flat = s(over, .55, 1), rest = s(t, f, f + 1.1);
  for (const k of ['x', 'z', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'tail', 'tailYaw', 'curl', 'breath'] as const) p[k] *= 1 - front;
  p.y *= 1 - front; p.pitch *= 1 - front;
  // A groan of effort half way: it tries to come up again and cannot.
  const try1 = swell(t, b * .9, b * 1.5, b * 1.6, f * .72);
  p.y -= .5 * front + .42 * hind - .1 * try1; p.pitch += .2 * front - .2 * hind - .05 * try1; p.neck += .1 * front - .18 * try1; p.head += .24 * front - .3 * try1 - .1 * flat;
  p.z += .16 * front; p.jaw += .7 * front - 1.1 * flat;
  for (let i = 0; i < 2; i++) { const late = rig.limbs[i].side === side ? 0 : .3; lift(p, rig, i, KNELT, s(t, .03 + late, b * .72 + late)); }
  // For a moment three legs hold it, then two: the weight lurches over each that has gone.
  const lurch = swell(t, .04, .3, .4, .75) + .7 * swell(t, b * 1.1, b * 1.7, b * 1.8, f * .66); p.roll -= side * .13 * lurch; p.x += side * .1 * lurch; p.twist -= side * .1 * swell(t, b * 1.1, b * 1.7, b * 1.8, f * .66);
  // Over: the back goes out to the low side and down until the shoulder and the platform meet the ground.
  const q = t - f, bounce = q > 0 ? Math.exp(-q * 5) * Math.sin(q * 15) : 0;
  p.roll -= side * (1.42 * over - .1 * bounce); p.x += side * 1.05 * over; p.y += .06 * over * (1 - flat) + .11 * Math.max(0, bounce); p.breath -= .05 * Math.max(0, bounce);
  // The neck hangs behind the falling body, then whips down after it and strikes the ground a moment later than the shoulder.
  const drag = s(over, .05, .8) * (1 - s(q, .03, .22)), slap = q > .22 ? Math.exp(-(q - .22) * 8) * Math.sin((q - .22) * 20) : 0, down = s(q, .06, .24);
  p.neckYaw += side * (.1 * down - .3 * drag - .1 * slap); p.headYaw += side * (.16 * down - .34 * drag - .16 * slap); p.neck += .13 * rest - .1 * drag; p.head += .17 * rest; p.twist -= side * .08 * swell(over, .1, .6, .7, 1);
  for (let i = 0; i < 4; i++) {
    const paw = p.paw[i], low = rig.limbs[i].side === side, w = s(over, low ? .25 : .05, low ? .95 : .85), fore = i < 2;
    const kick = Math.exp(-(((t - f - .55 - i * .11) / .16) ** 2)) * .12;
    const x = p.x - side * (low ? 1.16 : 1.3), y = low ? .1 : .52 - .26 * rest, z = rig.home[i].z + (fore ? -.05 : .16) + (low ? 0 : .16) + kick;
    paw[0] += (x - paw[0]) * w; paw[1] += (y - paw[1]) * w; paw[2] += (z - paw[2]) * w; paw[3] += (.45 - paw[3]) * w; paw[4] += (.35 - paw[4]) * w;
  }
  rig.tip = -side * 1.3 * s(over, .2, 1);
  // The tail stands off from the fall, then drops and slaps the ground.
  p.tail += .19 * rest - .42 * hind * (1 - flat); p.tailYaw += side * (.55 * swell(t, f * .5, f, f + .1, f + .6) - .42 * s(t, f + .1, f + .62) + .06 * Math.exp(-Math.max(0, t - f - .62) * 7) * Math.sin(Math.max(0, t - f - .62) * 20));
  const breath = (at: number, deep: number) => deep * Math.exp(-(((t - at) / .42) ** 2));
  p.breath += breath(f + 1.5, .04) + breath(f + 3.6, .025) * (hash(seed * 97, 2) > .3 ? 1 : 0);
}

/** The platform breaks into four: left and right, front and rear. Middle and half extents of each, at rest. */
const BOARD = ['board0', 'board1', 'board2', 'board3'], PARTS: { at: T.Vector3; half: T.Vector3; left: number; front: number }[] = [];
/** Gives every quarter of the platform a bone of its own. Alive they all go with the back, so it is one platform. */
function breakable({ geometry: g, userData: d }: Body) {
  if (d.joints.includes(BOARD[0]) || !d.deck) return;
  const pos = g.attributes.position, idx = Array.from(g.index!.array), n = pos.count, key = new Map<string, number>(), up: number[] = [], of = new Int32Array(n), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`; let j = key.get(k); if (j === undefined) { j = up.length; up.push(j); key.set(k, j); } of[i] = j; }
  for (let t = 0; t < idx.length; t += 3) { up[root(of[idx[t]])] = root(of[idx[t + 1]]); up[root(of[idx[t + 1]])] = root(of[idx[t + 2]]); }
  // what stands free of the body and wholly under or above the floor is platform. The straps stay on the beast
  const box = new Map<number, T.Box3>(); for (let i = 0; i < n; i++) { const r = root(of[i]); let b = box.get(r); if (!b) box.set(r, b = new T.Box3()); b.expandByPoint(point.fromBufferAttribute(pos, i)); }
  const first = d.joints.length, twin = new Map<string, number>(), from: number[] = [], bone: number[] = [], size = [0, 1, 2, 3].map(() => new T.Box3());
  for (let t = 0; t < idx.length; t += 3) {
    const b = box.get(root(of[idx[t]]))!; if (b.min.y < 2) continue;
    let x = 0, z = 0; if (b.max.x - b.min.x < .3) { x = b.min.x + b.max.x; z = (b.min.z + b.max.z) / 2; } else for (let k = 0; k < 3; k++) { x += pos.getX(idx[t + k]) / 3; z += pos.getZ(idx[t + k]) / 3; }
    const part = (x < 0 ? 2 : 0) + (z < d.deck[2] ? 1 : 0);
    for (let k = 0; k < 3; k++) { const i = idx[t + k], name = `${i},${part}`; let j = twin.get(name); if (j === undefined) { twin.set(name, j = n + from.length); from.push(i); bone.push(first + part); size[part].expandByPoint(point.fromBufferAttribute(pos, i)); } idx[t + k] = j; }
  }
  for (const [name, a] of Object.entries(g.attributes)) {
    const w = a.itemSize, old = a.array, all = new (old.constructor as Float32ArrayConstructor)((n + from.length) * w); all.set(old);
    from.forEach((i, j) => { for (let k = 0; k < w; k++) all[(n + j) * w + k] = name === 'skinIndex' ? k ? 0 : bone[j] : name === 'skinWeight' ? k ? 0 : a.normalized ? 255 : 1 : old[i * w + k]; });
    g.setAttribute(name, new T.BufferAttribute(all, w, a.normalized));
  }
  g.setIndex(idx);
  size.forEach((b, i) => { const at = b.getCenter(new T.Vector3()); PARTS[i] = { at, half: b.getSize(new T.Vector3()).multiplyScalar(.5), left: i < 2 ? 1 : -1, front: i % 2 ? -1 : 1 }; d.joints.push(BOARD[i]); d.parents.push(d.joints.indexOf('spine2')); d.rest.push(at.x, at.y, at.z); });
}
/** The platform `t` seconds after the death blow. The straps slip as it goes over, and when it meets the ground the platform bursts: its high side topples outward. */
function wreck(rig: BeastRig, t: number, side: number, seed: number, ground: number) {
  const f = FALLS / HZ, back = rig.id.spine2, slip = s(t, f * .55, f);
  for (let i = 0; i < PARTS.length; i++) {
    const o = PARTS[i], j = rig.id[BOARD[i]]; if (j === undefined) return;
    const at = rig.at[j], turn = rig.turn[j], h = hash(seed * 97 + i * 5, 6), high = o.left !== side;
    at.copy(o.at).sub(rig.rest[back]); at.x += side * .1 * slip; at.applyQuaternion(tiltQ.setFromAxisAngle(ahead, -side * .13 * slip)).applyQuaternion(rig.turn[back]).add(rig.at[back]); turn.copy(rig.turn[back]).multiply(tiltQ);
    const u = clamp((t - f + (high ? 0 : .05) - h * .05) / (high ? .62 : .34), 0, 1); if (!u) continue;
    // on the ground: the low side on its rail against the flank, the high side on its face further out
    turnQ.setFromEuler(euler.set((h - .5) * .24, o.front * (.1 + .3 * h) * side, -side * (high ? 2.95 : 1.95 - .2 * h), 'YXZ')); turn.slerp(turnQ, u * u * (3 - 2 * u));
    const rock = u < 1 ? 0 : .07 * Math.exp(-(t - f - .62) * 5) * Math.sin((t - f - .62) * 18); if (rock) turn.premultiply(tiltQ.setFromAxisAngle(ahead, side * rock));
    // it bursts fore and aft: beside its middle lie those it threw
    at.x += side * (high ? .8 + .3 * h : .15) * u; at.z += o.front * (.86 + .3 * h) * u; at.y -= 2.4 * u * u;
    M.makeRotationFromQuaternion(turn); const e = M.elements, low = Math.abs(e[1]) * o.half.x + Math.abs(e[5]) * o.half.y + Math.abs(e[9]) * o.half.z; at.y = Math.max(at.y, ground + low);
  }
}

/** The platform of one Dornak in this picture: how it lies, and how far down the rules have put it. */
interface Board extends Under { at: T.Matrix4; x: number; z: number; floor: number; yaw: number; sunk: number }
type Item = { mesh: AnimalModel; stamp: T.Vector4 };
export class Dornaks {
  private group: T.Group; private base?: Body; private asked = false; private pool: Item[] = []; private used = 0;
  private rig?: BeastRig; private tracks = new Map<number, PawTrack>(); private told?: Recording;
  private boards: Board[] = []; private n = 0; private rides = new Map<string, { inv: T.Matrix4; yaw: number }>();
  /** Corners it can come to rest on. Head and tail give way instead. */
  private props: number[] = [];
  readonly moved = new T.Vector3();
  noises: Noise[] = [];
  /** Feet that came down a moment ago: where, on what height, how long since, and a number of their own. */
  prints: [number, number, number, number, number][] = []; nPrints = 0;
  redraw?: () => void;
  constructor(group: T.Group) { this.group = group; }
  begin() { for (let i = 0; i < this.used; i++) this.pool[i].mesh.visible = false; this.used = this.n = this.nPrints = 0; }
  request() {
    if (this.asked) return; this.asked = true;
    loader.loadAsync('/actors/dornak.glb').then(({ scene }) => { this.install(scene.children[0] as Body); this.redraw?.(); }).catch(e => console.warn('Drawing a plain Dornak', e));
  }
  install(base: Body) {
    breakable(base); this.base = base; const { skinIndex, skinWeight } = base.geometry.attributes, { joints, support } = base.userData;
    this.props = support.filter(i => { let most = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k; return !/tail|jaw|head|neck|board/.test(joints[skinIndex.getComponent(i, most)]); });
  }

  /** Puts the skeleton where it is at this tick. Returns where the model stands and what way it looks. */
  pose(body: Pick<Body, 'userData' | 'geometry'>, b: BodyMeta, a: Float32Array, floor: number, tick: number, seed: number, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[] = []) {
    const rig = this.rig ??= new BeastRig(body, 'dornak'), live = b.slot >= 0 && !!r?.frames.length && !!idx;
    if (this.told !== r && r) { this.told = r; this.tracks.clear(); this.rides.clear(); }
    let track = this.tracks.get(b.slot);
    // The recorded body stands under its shoulders.
    if (!track) this.tracks.set(b.slot, track = new PawTrack('dornak', rig.home.map(h => ({ x: h.x, z: h.z - BEHIND })), rig.hip, seed));
    const yaw0 = Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4])), fi = live ? frameAt(r, tick) : 0;
    const steps = live ? track.at(r.frames, b.slot, fi, tick) : track.still(a[0], a[2], yaw0), yaw = steps.yaw, sin = Math.sin(yaw), cos = Math.cos(yaw), x = a[0] - sin * BEHIND, z = a[2] - cos * BEHIND;
    const onset = live ? idx.down.get(b.id) : undefined, dead = onset !== undefined && tick >= onset, age = dead ? (tick - onset) / HZ : 0, hp = clamp(a[9], 0, 1);
    const kind = dead ? undefined : deedOf(a[8]), u = clamp(a[8] - Math.floor(a[8] + 1e-3), 0, 1), side = seed < .5 ? 1 : -1;
    // Death or anger can cut a deed short. What was left of it fades from there.
    let cut: Deed | undefined, cutAt = 0, cutW = 0, stroll = 0, charge = 0;
    if (live) {
      for (let i = 0; i < 10; i++) { const k = NAME.get(Math.floor(codeAt(r, Math.max(0, fi - i), b.slot) + 1e-3)); if (k === 'stroll') stroll += .1; else if (k === 'charge') charge += .1; }
      const from = dead ? frameAt(r, onset - 1) : fi, limit = dead ? from - 1 : fi - 9;
      if (!dead || age < .4) for (let i = from; i >= Math.max(0, limit); i--) {
        const c = codeAt(r, i, b.slot), k = deedOf(c), q = c - Math.floor(c + 1e-3); if (!k) continue; if (!dead && k === kind && q <= u + .02) continue;
        if (q < .93 || (dead && k === 'kneel')) { cut = k; cutAt = q; cutW = 1 - (dead ? s(age, 0, .4) : s(tick - r.frames[i].tick, 2, 24)); } break;
      }
      if (kind === 'rise' || (kind && kind === cut)) cutW = 0;
    }
    const busy = Math.max(cutW, kind ? kind === 'kneel' || kind === 'rise' ? 1 : swell(u, 0, .15, .85, 1) : 0, dead ? 1 : 0), pace = steps.speed, on = s(pace, .06, .5), time = tick / HZ;
    // Going into a ram one forefoot stamps forward to take the weight, and is taken back after it.
    for (const v of shift) v.fill(0);
    if (kind === 'ram' && !dead) { const out = s(u, .36, .52), home = s(u, .78, .95), i = side > 0 ? 0 : 1, by = .34 * (out - home), v = shift[i]; v[0] = sin * by; v[2] = cos * by; v[1] = .2 * (Math.sin(Math.PI * out) + .7 * Math.sin(Math.PI * home)); }
    steps.gait = 0;
    carry(p, rig, steps, x, z, yaw, tick, seed, busy, shift);
    // Of the bear's walk it keeps the order of things. Its own is stiffer: less roll, feet barely lifted, and a weight that lands on every step.
    for (const k of ['roll', 'twist', 'x', 'headYaw', 'neckYaw', 'headRoll', 'bend', 'yaw'] as const) p[k] *= .6;
    p.slide = .1; p.neck -= .04; p.jaw = 0;
    for (let i = 0; i < 4; i++) {
      const w = steps.paw[i], paw = p.paw[i]; if (w.air >= 0) paw[1] *= .8;
      const sink = w.air < 0 ? Math.exp(-(((w.since - .1) / .09) ** 2)) * on : 0; p.y -= .036 * sink; p.pitch += (i < 2 ? .013 : -.013) * sink; p.roll -= rig.limbs[i].side * .015 * sink;
    }
    const wave = (n: number, at: number) => Math.cos(TAU * n * (steps.phase - at)), calm = (1 - on) * (1 - busy), wary = clamp(charge, 0, 1);
    p.head += on * .05 * wave(2, .74); p.tailYaw -= on * .34 * wave(1, .16); p.tail += on * .07 * wave(2, .3); p.curl += on * .09 * wave(2, .4);
    // The snout feels about as it goes. Left in peace it plucks a mouthful of grass now and then.
    p.jaw += (1 - wary) * (1 - busy) * (.18 * Math.sin(time * 1.3 + seed * 20) + .12 * Math.sin(time * 2.9 + seed * 7)) + on * .12 * wave(2, .9);
    const bite = time / 7.5 + seed * 5, m = Math.floor(bite), v = bite - m, eat = hash(m + Math.floor(seed * 997), 4) < .6 ? calm : 0, down = eat * swell(v, .12, .34, .66, .84);
    add(p, rig, POSE.graze, down); const pluck = down * Math.sin(clamp((v - .36) / .28, 0, 1) * TAU * 2); p.jaw += .9 * Math.max(0, pluck) - .35 * Math.max(0, -pluck); p.head -= .05 * Math.max(0, -pluck); p.jaw += eat * 1.5 * swell(v, .76, .84, .92, 1);
    p.neck += .05 * stroll * on; p.head += .05 * stroll * on; p.tailYaw += .25 * stroll * on * wave(1, .66);
    add(p, rig, POSE.low, wary * .8);
    // The more it has taken, the lower its head and the shorter its breath.
    const weak = dead ? 0 : 1 - s(hp, .15, .7); p.neck += .12 * weak; p.head += .08 * weak; p.y -= .04 * weak; p.breath += weak * .02 * Math.sin(time * TAU * .8);
    const lame = ws.findLast(w => w.tick <= tick && (w.part.startsWith('arm') || w.part.startsWith('leg')));
    if (lame && !dead) { const i = ['armL', 'armR', 'legL', 'legR'].indexOf(lame.part), w = steps.paw[i], load = w.air < 0 ? Math.sin(Math.PI * Math.min(1, w.stand * 1.3)) * on : 0; p.y -= .035 * load; p.x -= rig.limbs[i].side * .05 * (load + calm); if (i < 2) { p.neck -= .1 * load; p.head -= .05 * load; } }
    const hit = live && !dead ? idx.hurts.get(b.id)?.findLast(t => t <= tick) : undefined;
    if (hit !== undefined) add(p, rig, POSE.flinch, swell(tick - hit, 0, 7, 9, 34) * (1 - .7 * busy), hash(hit, 3) < .5 ? 1 : -1);
    rig.tip = 0;
    if (cut && cutW) act(rig, cut, cutAt, cutW, side);
    if (kind) act(rig, kind, u, 1, side);
    if (dead) fall(rig, age, u > .5 ? 1 : -1, seed);
    rig.solve(p); wreck(rig, dead ? age : 0, u > .5 ? 1 : -1, seed, 0);
    // The snout also turns from side to side, which no jaw does.
    const feel = (1 - busy) * (.3 * Math.sin(time * .83 + seed * 31) + .2 * down * Math.sin(time * 5)); if (feel) rig.turn[rig.id.jaw].multiply(turnQ.setFromEuler(euler.set(0, feel, 0)));
    if (live && !dead) {
      let bits = 0; steps.paw.forEach((q, i) => { if (q.air >= 0) return; bits |= 1 << i;
        if (q.since < 1.2 && pace > .25) { const f = this.prints[this.nPrints++] ??= [0, 0, 0, 0, 0]; f[0] = q.x; f[1] = floor; f[2] = q.z; f[3] = q.since; f[4] = b.slot * 13 + i * 7 + Math.round(q.x * 40) + Math.round(q.z * 90); }
        if (!(track.stood >> i & 1) && this.noises.length < 64) this.noises.push({ what: 'step', type: 'dornak', x: q.x, y: floor, z: q.z, speed: pace }); }); track.stood = bits;
    }
    return { rig, x, z, yaw, breath: p.breath, sunk: dead ? .9 * s(tick - onset, 0, BUCKLES) : KNEELS * bent(a[8]), dead: dead ? age : -1, yaw0, deed: kind, u, phase: steps.phase, going: on };
  }

  draw(b: BodyMeta, a: Float32Array, floor: number, tick: number, seed: number, ghost: number, heat: number, selected: boolean, r: Recording | null | undefined, idx: Index | null, ws: readonly Wound[], blood: BloodHistory, gore: boolean) {
    this.request(); if (!this.base) return false;
    let item = this.pool[this.used++];
    if (!item) {
      const mesh = animalModel(this.base); mesh.castShadow = mesh.receiveShadow = true; item = { mesh, stamp: new T.Vector4() };
      coat(mesh.material, 'dornak', item.stamp, 'float fore=smoothstep(.3,.7,q.z); float head=smoothstep(1.7,2.2,q.z); float leg=(1.-smoothstep(.8,1.2,q.y))*(1.-smoothstep(2.4,2.7,q.z));');
      this.pool.push(item); this.group.add(mesh);
    }
    const { mesh, stamp } = item, o = this.pose(mesh as unknown as Body, b, a, floor, tick, seed, r, idx, ws), { rig } = o; mesh.visible = true;
    rig.write(mesh, o.breath); mesh.position.set(o.x, floor, o.z); mesh.quaternion.setFromAxisAngle(up, o.yaw); mesh.scale.setScalar(1);
    if (o.dead > 0) { // it lies on whatever sticks out furthest
      let low = Infinity; for (const i of this.props) { mesh.getVertexPosition(i, point); low = Math.min(low, point.y); }
      mesh.position.y -= Math.min(low + .06, 0) + Math.max(0, low) * s(o.dead, FALLS / HZ * .8, FALLS / HZ);
      wreck(rig, o.dead, a[8] % 1 > .5 ? 1 : -1, seed, floor - mesh.position.y); rig.write(mesh, o.breath);
    }
    mesh.updateMatrix(); this.board(b, a, floor, o, mesh.matrix);
    if (gore && !ghost) { blood.select(b.id, seed); stamp.copy(blood.stamp); } else stamp.setScalar(0);
    const mat = mesh.material; mat.emissive.set(heat > 0 ? 0xa32210 : heat < 0 ? 0x16542a : selected ? 0x3a2208 : 0); mat.opacity = 1 - ghost;
    if (mat.transparent !== !!ghost) { mat.transparent = !!ghost; mat.needsUpdate = true; } mesh.castShadow = !ghost;
    return true;
  }
  private board(b: BodyMeta, a: Float32Array, floor: number, o: ReturnType<Dornaks['pose']>, model: T.Matrix4) {
    const B = this.boards[this.n++] ??= { id: '', u: 0, dead: -1, phase: 0, going: 0, at: new T.Matrix4(), x: 0, z: 0, floor: 0, yaw: 0, sunk: 0 }, i = o.rig.id.spine2, q = o.rig.rest[i];
    B.id = b.id; B.x = a[0]; B.z = a[2]; B.floor = floor; B.yaw = o.yaw0; B.sunk = o.sunk; B.deed = o.deed; B.u = o.u; B.dead = o.dead; B.phase = o.phase; B.going = o.going;
    // From a place on the platform at rest, measured from the recorded body, to where that place is drawn.
    B.at.compose(o.rig.at[i], o.rig.turn[i], one).premultiply(model).multiply(M.makeTranslation(-q.x, -q.y, BEHIND - q.z));
  }
  /** Where the feet of someone riding are drawn. The rules carry them on a level board. This one rocks, and takes along the spots their boots stand on.
   *  Returns how much they ride: 1 up there, less and less on the way down its side. `moved` is how far that takes them. */
  ride(id: string, fx: number, fy: number, fz: number, w?: Walk): number {
    for (let i = 0; i < this.n; i++) {
      const B = this.boards[i], dx = fx - B.x, dz = fz - B.z, sin = Math.sin(B.yaw), cos = Math.cos(B.yaw), x = dx * cos - dz * sin, z = dx * sin + dz * cos, h = fy - B.floor;
      const k = (1 - s(Math.abs(x), .95, 1.5)) * (1 - s(Math.abs(z + .41), 1.05, 1.5)) * s(h, .15, 1.3); if (k <= 0 || h > DECK + 1) continue;
      point.set(x, DECK, z).applyMatrix4(B.at); point.y += h - (DECK - B.sunk);
      const was = this.rides.get(id), yaw = Math.atan2(B.at.elements[8], B.at.elements[10]);
      if (was && w && k > .5) {
        M2.multiplyMatrices(B.at, was.inv); const by = yaw - was.yaw;
        for (const f of w.feet) { O.set(f.x, point.y, f.z).applyMatrix4(M2); f.x = O.x; f.z = O.z; O.set(f.fx, point.y, f.fz).applyMatrix4(M2); f.fx = O.x; f.fz = O.z; f.yaw += by; f.fyaw += by; }
        O.set(w.px, point.y, w.pz).applyMatrix4(M2); w.px = O.x; w.pz = O.z;
      }
      if (was) { was.inv.copy(B.at).invert(); was.yaw = yaw; } else this.rides.set(id, { inv: B.at.clone().invert(), yaw });
      this.under = B; this.sx = x; this.sz = z;
      this.moved.set(point.x - fx, point.y - fy, point.z - fz).multiplyScalar(k); return k;
    }
    this.rides.delete(id); return 0;
  }
  /** The board and the place on it of whoever `ride` was last asked about. */
  private under?: Board; private sx = 0; private sz = 0;
  /** How he holds on up there with his feet here. */
  brace(feet: T.Matrix4) { return brace(this.hold, this.under!, this.under!.at, feet, this.sx, this.sz); }
  /** How he gives with the walk: forward, sideways and down. */
  sway(out: Float32Array) { return sway(this.under!, this.sx, this.sz, out); }
  /** Someone climbing down from it with his feet here, `u` of the way: which hand holds the rail where, and what his legs do. */
  cling(feet: T.Matrix4, u: number): WorkPose | undefined {
    const e = feet.elements, c = this.hold;
    for (let i = 0; i < this.n; i++) {
      const B = this.boards[i], dx = e[12] - B.x, dz = e[14] - B.z, sin = Math.sin(B.yaw), cos = Math.cos(B.yaw), x = dx * cos - dz * sin, z = dx * sin + dz * cos; if (B.sunk < KNEELS * .9 || Math.abs(x) > 1.9 || Math.abs(z + .41) > 1.3) continue;
      // before he takes hold his hands are at his sides, and after he lets go they come down with him
      const side = Math.sign(x) || 1, grip = s(u, .03, .15) * (1 - s(u, .79, .87)), late = s(u, .8, .9); M2.copy(feet).invert();
      for (const left of [1, -1]) { const to = left > 0 ? c.left : c.right; to.set(side * RAIL[0], RAIL[1], z + side * left * .21).applyMatrix4(B.at).applyMatrix4(M2); O.set(left * (.3 + .1 * late), .92 + .4 * late, .12 + .2 * late); to.lerp(O, 1 - grip); }
      // bent low while the rail is at his knees, stretched out when it is over his head
      point.set(side * RAIL[0], RAIL[1], z).applyMatrix4(B.at).applyMatrix4(M2); const near = grip * (1 - s(point.y, .35, 1.35)), land = swell(u, .9, .94, .95, 1.005);
      c.lean = .1 + 1 * near + .35 * land; c.look = -.25 * grip + .3 * near; c.twist = 0; c.knee = .3 + .95 * near + 1.05 * land + .25 * swell(u, .5, .62, .74, .9);
      // the leg by the rail goes over first. Hanging, they feel for the ground in turn
      const one = swell(u, .15, .22, .26, .33), two = swell(u, .3, .38, .42, .5), feel = .16 * swell(u, .5, .58, .72, .8) * Math.sin(u * 45), l = side > 0 ? 1 : 0; c.step[l] = one + Math.max(0, feel); c.step[1 - l] = two + Math.max(0, -feel);
      return c;
    }
    return undefined;
  }
  private readonly hold = new WorkPose();
  dispose() {
    for (const { mesh } of this.pool) { this.group.remove(mesh); mesh.skeleton.dispose(); mesh.material.dispose(); }
    if (this.base) { this.base.geometry.dispose(); this.base.material.map?.dispose(); this.base.material.dispose(); }
    this.pool.length = 0; this.base = undefined; this.asked = false;
  }
}
const O = new T.Vector3();
