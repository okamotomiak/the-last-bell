// Plays the clips of the Infernal Host. Each unit's GLB holds a skinned mesh and its named clips.
// Which clip plays when is in infernal/<kind>.ts, one file per unit. See art/infernal/CLIPS.md.
// Nothing is remembered between pictures: the same tick always gives the same pose, also after a rewind.
import * as T from 'three';
import { ANIM, HZ, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import type { InfernalKind } from '../../sim/roster.ts';
import { frameAt, noteAt, pose, POSE, type Recording } from '../recording.ts';

const { floor, hypot, max, min } = Math, clamp = T.MathUtils.clamp, Y = new T.Vector3(0, 1, 0);
const V = new T.Vector3(), S = new T.Vector3(), Q = new T.Quaternion(), R = new T.Quaternion(), M = new T.Matrix4(), W: number[] = [0, 0, 0, 1];

/** Where a joint is. p, q and s are relative to its parent, as in the GLB, and may be set freely before `solve`. */
export interface Joint {
  name: string; parent?: Joint; p: T.Vector3; q: T.Quaternion; s: T.Vector3;
  rest: { p: T.Vector3; q: T.Quaternion; s: T.Vector3 };
  /** in the model, after `solve` */ world: T.Matrix4;
  /** moves a point of the resting model to where it is now. Effects and the shader read this. */ matrix: T.Matrix4;
  /** where it rests in the model */ origin: T.Vector3; inverse: T.Matrix4; base?: T.Matrix4;
}
interface Track { joint: Joint; what: 'p' | 'q' | 's'; times: ArrayLike<number>; values: ArrayLike<number> }
export interface Clip { name: string; seconds: number; tracks: Track[] }
export type Mask = (joint: string) => boolean;

function sample(t: Track, at: number, out: number[]) {
  const n = t.times.length, w = t.what === 'q' ? 4 : 3; let a = 0, b = n - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (t.times[m] <= at) a = m; else b = m - 1; }
  const i = a, j = min(n - 1, i + 1), k = j > i ? clamp((at - t.times[i]) / (t.times[j] - t.times[i]), 0, 1) : 0;
  if (w === 4) T.Quaternion.slerpFlat(out, 0, t.values as number[], i * 4, t.values as number[], j * 4, k);
  else for (let c = 0; c < 3; c++) out[c] = t.values[i * 3 + c] * (1 - k) + t.values[j * 3 + c] * k;
}

export class ClipRig {
  readonly joints: Record<string, Joint> = {};
  readonly order: Joint[] = [];
  readonly clips: Record<string, Clip> = {};
  constructor(mesh: T.SkinnedMesh, animations: readonly T.AnimationClip[]) {
    const { bones, boneInverses } = mesh.skeleton, slot = new Map<T.Object3D, Joint>();
    // Skin indices follow the order of the skin, so the palette does too. A parent can come later in that list.
    bones.forEach((b, i) => {
      const rest = { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };
      const j: Joint = { name: b.name, p: rest.p.clone(), q: rest.q.clone(), s: rest.s.clone(), rest, world: new T.Matrix4(), matrix: new T.Matrix4(), origin: new T.Vector3(), inverse: boneInverses[i].clone() };
      this.joints[b.name] = j; this.order.push(j); slot.set(b, j);
    });
    for (const [b, j] of slot) { j.parent = b.parent ? slot.get(b.parent) : undefined; if (!j.parent && b.parent) { b.parent.updateWorldMatrix(true, false); j.base = b.parent.matrixWorld.clone(); } }
    const deep = (j: Joint): number => j.parent ? 1 + deep(j.parent) : 0;
    this.solving = [...this.order].sort((a, b) => deep(a) - deep(b));
    this.solve(); for (const j of this.order) j.origin.setFromMatrixPosition(j.world);
    for (const a of animations) this.clips[a.name] = { name: a.name, seconds: a.duration, tracks: a.tracks.flatMap(t => {
      const dot = t.name.lastIndexOf('.'), joint = this.joints[t.name.slice(0, dot)], what = ({ position: 'p', quaternion: 'q', scale: 's' } as const)[t.name.slice(dot + 1) as 'position'];
      return joint && what ? [{ joint, what, times: t.times, values: t.values }] : [];
    }) };
  }
  private solving: Joint[];
  has(clip: string) { return Object.hasOwn(this.clips, clip); }
  seconds(clip: string) { return this.clips[clip]?.seconds ?? 0; }
  reset() { for (const j of this.order) { j.p.copy(j.rest.p); j.q.copy(j.rest.q); j.s.copy(j.rest.s); } }
  /** Lays a clip over what is there. `at` in seconds, `weight` 1 replaces it. Joints the clip has no keys for are left alone. */
  play(clip: string, at: number, weight = 1, loop = false, only?: Mask) {
    const c = this.clips[clip]; if (!c || weight <= 0) return false;
    const t = loop && c.seconds ? T.MathUtils.euclideanModulo(at, c.seconds) : clamp(at, 0, c.seconds);
    for (const k of c.tracks) {
      if (only && !only(k.joint.name)) continue; sample(k, t, W);
      if (k.what === 'q') k.joint.q.slerp(Q.set(W[0], W[1], W[2], W[3]), weight); else k.joint[k.what].lerp(V.set(W[0], W[1], W[2]), weight);
    }
    return true;
  }
  /** The same by how far through it is, 0 to 1. */
  phase(clip: string, k: number, weight = 1, only?: Mask) { return this.play(clip, k * this.seconds(clip), weight, false, only); }
  /** Adds how far a clip has moved from its first picture, for a flinch on top of anything. */
  add(clip: string, at: number, weight = 1, only?: Mask) {
    const c = this.clips[clip]; if (!c || weight <= 0) return false;
    for (const k of c.tracks) {
      if (k.what === 's' || only && !only(k.joint.name)) continue;
      if (k.what === 'q') { sample(k, 0, W); Q.set(W[0], W[1], W[2], W[3]).invert(); sample(k, clamp(at, 0, c.seconds), W); Q.multiply(R.set(W[0], W[1], W[2], W[3])); k.joint.q.multiply(R.identity().slerp(Q, weight)); }
      else { sample(k, 0, W); V.set(W[0], W[1], W[2]); sample(k, clamp(at, 0, c.seconds), W); k.joint.p.addScaledVector(S.set(W[0], W[1], W[2]).sub(V), weight); }
    }
    return true;
  }
  /** Works out `world` and `matrix` from p, q and s. May be called again after more changes. */
  solve() {
    for (const j of this.solving) {
      j.world.compose(j.p, j.q, j.s); const up = j.parent?.world ?? j.base; if (up) j.world.premultiply(up);
      j.matrix.multiplyMatrices(j.world, j.inverse);
    }
  }
  /** Puts a joint at a place in the model, whatever its parent does. Its children follow after the next `solve`. */
  place(joint: string, at: T.Vector3) { const j = this.joints[joint], up = j.parent?.world ?? j.base; j.p.copy(at); if (up) j.p.applyMatrix4(M.copy(up).invert()); }
  keep() { return this.order.map(j => ({ p: j.p.clone(), q: j.q.clone(), s: j.s.clone() })); }
  /** Back towards a kept pose: 1 is all the way. */
  ease(was: ReturnType<ClipRig['keep']>, weight: number) { this.order.forEach((j, i) => { j.p.lerp(was[i].p, weight); j.q.slerp(was[i].q, weight); j.s.lerp(was[i].s, weight); }); }
  write(buffer: Float32Array, start: number) { for (const j of this.order) { j.matrix.toArray(buffer, start); start += 16; } }
}

/** What a unit can find out about itself at one moment. Everything comes from the recording. */
export class Look {
  /** the act and how far it is, 0 to 1. A blow lands at .55 */ code = 0; phase = 0;
  /** where its middle is, how it is turned */ at = new T.Vector3(); turned = new T.Quaternion();
  /** 'fallen', 'recovering', 'down', 'fight', 'seek' ... and the tick that began */ state = ''; since = -Infinity;
  /** Draws it upright on its own feet, facing the way it did when it fell, so that a clip can do the falling. Off, the whole body tips over with the capsule. */ standing = false;
  kind: InfernalKind; body: BodyMeta; rec: Recording | null; tick: number; time: number;
  /** m/s over the ground, over the last .4 s */ speed: number; /** metres walked so far */ walked: number;
  /** Imps still in the seats */ seats: number; souls: number; broken: boolean;
  private log: readonly SimEvent[];
  constructor(o: Pick<Look, 'kind' | 'body' | 'rec' | 'tick' | 'time' | 'speed' | 'walked' | 'seats' | 'souls' | 'broken'>, log: readonly SimEvent[], a: ArrayLike<number>) {
    this.kind = o.kind; this.body = o.body; this.rec = o.rec; this.tick = o.tick; this.time = o.time; this.speed = o.speed; this.walked = o.walked; this.seats = o.seats; this.souls = o.souls; this.broken = o.broken; this.log = log;
    this.at.set(a[0], a[1], a[2]); this.turned.set(a[3], a[4], a[5], a[6]).normalize(); this.code = floor(a[8] + .001); this.phase = clamp(a[8] - this.code, 0, 1);
    const n = this.rec && noteAt(this.rec, this.body.id, this.tick); if (n) { this.state = n.state; this.since = n.tick; }
    // over two fifths of a second, so a stumble does not drop it out of a gallop
    const t = max(this.body.born, this.tick - 24), p = this.tick - t > 3 ? this.then(t) : undefined; if (p) this.speed = hypot(this.at.x - p[0], this.at.z - p[2]) * HZ / (this.tick - t);
  }
  /** Half its height in metres. The model is drawn this many times its own size, so 1 in the GLB is this far. */
  get size() { return this.body.dims[0] + this.body.dims[1]; }
  get dead() { return this.tick >= this.body.died || this.code === ANIM.down || this.state === 'down'; }
  /** Its latest event of a type ('hurt', 'down', 'fall', 'repair', 'blast' ...) or Host cue ('throw', 'soul', 'hook' ...). */
  last(what: SimEvent['type'] | NonNullable<SimEvent['infernal']>) { for (let i = this.log.length - 1; i >= 0; i--) { const e = this.log[i]; if (e.tick <= this.tick && (e.type === what || e.infernal === what)) return e; } return undefined; }
  /** Seconds since then, or Infinity. */
  ago(what: Parameters<Look['last']>[0]) { const e = this.last(what); return e ? (this.tick - e.tick) / HZ : Infinity; }
  /** Its raw pose at another tick: x y z, quaternion, wear, act + phase. Nothing if it was not there. */
  then(tick: number): Float32Array | undefined { const { rec, body } = this, a = new Float32Array(POSE); return rec && body.slot >= 0 && tick >= body.born && pose(rec, body.slot, tick, frameAt(rec, tick), a) ? a : undefined; }
  /** What it did before this: the act, and the tick this one took over. Looks back `within` ticks. For a landing after a leap, or following through after a throw. */
  previous(within = 90): { code: number; at: number } | undefined {
    const act = (t: number) => { const a = this.then(t); return a ? floor(a[8] + .001) : undefined; };
    for (let t = this.tick - 3; t >= this.tick - within; t -= 3) { const c = act(t); if (c === undefined) return undefined; if (c === this.code) continue; let a = t, b = t + 3; while (b - a > .5) { const m = (a + b) / 2; if (act(m) === c) a = m; else b = m; } return { code: c, at: b }; }
    return undefined;
  }
  /** m/s upwards, and radians a second to the left, over the last `ticks`. */
  climbing(ticks = 6) { const a = this.then(this.tick - ticks); return a ? (this.at.y - a[1]) * HZ / ticks : 0; }
  turning(ticks = 12) { const a = this.then(this.tick - ticks); if (!a) return 0; const d = yaw(this.turned) - yaw(Q.set(a[3], a[4], a[5], a[6])); return Math.atan2(Math.sin(d), Math.cos(d)) * HZ / ticks; }
  /** The lowest point of its capsule, upright or lying. */
  get foot() { const up = V.set(0, 1, 0).applyQuaternion(this.turned).y; return this.at.y - this.body.dims[0] - this.body.dims[1] * Math.abs(up); }
  /** The same unit some ticks ago. */
  before(tick: number) {
    const a = this.then(tick); if (!a) return undefined;
    const gone = hypot(a[0] - this.at.x, a[2] - this.at.z);
    return new Look({ ...this, tick, time: this.time - (this.tick - tick) / HZ, walked: this.walked - gone }, this.log, a);
  }
}
const FRONT = new T.Vector3();
export const yaw = (q: T.Quaternion) => { FRONT.set(0, 0, 1).applyQuaternion(q); return Math.atan2(FRONT.x, FRONT.z); };

/** A way of going. `stride` is how many metres one loop of the clip covers, in the game's metres. */
export interface Gait { clip: string; stride: number; /** m/s up to which it is used. The last one has no limit. */ upTo?: number }
/** `by`: phase follows the act (a blow), time and distance loop. */
export interface Act { clip: string; by?: 'phase' | 'time' | 'distance'; /** metres a loop, for distance */ stride?: number; /** the rest of the body goes on walking */ only?: Mask }
export interface Unit {
  gaits?: Gait[];
  acts?: Partial<Record<number, string | Act>>;
  /** seconds from one act to the next. 0 switches at once */ blend?: number;
  /** false: do not carry a blow through to its end when it kills. For a unit that picks its blows in `move`. */ follow?: boolean;
  /** In place of the ordinary choice of clips. Call `usual(rig, look, unit)` for the cases it does not handle. */
  move?(rig: ClipRig, look: Look): void;
  /** After the clips, for seats, lights, chains, a hand on a thing: change joints freely. rig.solve() has just run and runs again afterwards. */
  finish?(rig: ClipRig, look: Look): void;
}
/** Clips with these names are found without a table. */
export const ACTS: Partial<Record<number, Act>> = {
  [ANIM.strike]: { clip: 'Strike' }, [ANIM.shoot]: { clip: 'Cast' }, [ANIM.pull]: { clip: 'Hook' }, [ANIM.throw]: { clip: 'Throw' }, [ANIM.repair]: { clip: 'Repair' }, [ANIM.sweep]: { clip: 'Sweep' },
  [ANIM.leap]: { clip: 'Leap' }, [ANIM.cower]: { clip: 'Crouch' }, [ANIM.vault]: { clip: 'Roll' }, [ANIM.wall]: { clip: 'Fuse' }, [ANIM.capture]: { clip: 'Ring', by: 'time' }, [ANIM.climb]: { clip: 'Climb', by: 'time' },
  [ANIM.crawl]: { clip: 'Crawl', by: 'time' }, [ANIM.push]: { clip: 'Push', by: 'time' }, [ANIM.carry]: { clip: 'Carry', by: 'time' }, [ANIM.work]: { clip: 'Work' },
};
/** What stands in while a unit lacks a clip. */
const INSTEAD: Record<string, string> = { Sweep: 'Strike', Repair: 'Strike', Work: 'Strike', Ring: 'Strike' };
/** Ticks the simulation takes to stand somebody up again. */
export const RISING = 42;

function going(rig: ClipRig, l: Look, u: Unit) {
  rig.play('Idle', l.time, 1, true);
  const g = u.gaits ?? [{ clip: 'Walk', stride: 1.4 }]; let i = g.findIndex(x => l.speed < (x.upTo ?? Infinity)); if (i < 0) i = g.length - 1;
  const walk = (x: Gait, w: number) => rig.play(x.clip, l.walked / x.stride * rig.seconds(x.clip), w, true);
  walk(g[i], T.MathUtils.smoothstep(l.speed, .05, .35));
  // the last fifth before the next gait already leans into it
  const to = g[i].upTo; if (to && g[i + 1]) walk(g[i + 1], T.MathUtils.smoothstep(l.speed, to * .8, to));
}
/** The ordinary choice: dead, fallen, getting up, an act, or going about, and a flinch on top. */
export function usual(rig: ClipRig, l: Look, u: Unit = {}) {
  const s = (l.tick - l.since) / HZ;
  if (l.dead) {
    const fell = l.last('down')?.tick ?? (Number.isFinite(l.body.died) ? l.body.died : l.since), t = Number.isFinite(fell) ? (l.tick - fell) / HZ : Infinity;
    // killed where it lay: no second fall
    const lay = l.then(fell - 1), flat = !!lay && V.set(0, 1, 0).applyQuaternion(Q.set(lay[3], lay[4], lay[5], lay[6])).y < .6;
    if (rig.play('Death', flat ? Infinity : t)) l.standing = true; else rig.play('Idle', 0); return;
  }
  if (l.state === 'fallen') { if (rig.play('Fall', s)) l.standing = true; else rig.play('Idle', 0); return; }
  if (l.state === 'recovering') { if (rig.phase('Rise', clamp((l.tick - l.since) / RISING, 0, 1))) l.standing = true; else rig.play('Idle', 0); return; }
  going(rig, l, u);
  const act = which(rig, l.code, u);
  if (act) { const { clip: c } = act, whole = rig.seconds(c);
    if (act.by === 'time') rig.play(c, l.time, 1, true, act.only); else if (act.by === 'distance') rig.play(c, l.walked / (act.stride ?? 1) * whole, 1, true, act.only); else rig.phase(c, l.phase, 1, act.only); }
  follow(rig, l, u); flinch(rig, l);
}
function which(rig: ClipRig, code: number, u: Unit): Act | undefined {
  const own = u.acts?.[code], act = typeof own === 'string' ? { ...ACTS[code], clip: own } : own ?? ACTS[code];
  return act && { ...act, clip: rig.has(act.clip) ? act.clip : INSTEAD[act.clip] ?? act.clip };
}
/** A blow that kills is over for the simulation as it lands. The weapon still has its way to go. */
function follow(rig: ClipRig, l: Look, u: Unit) {
  if (l.code !== ANIM.move || u.follow === false) return;
  const was = l.previous(60); if (!was || was.code !== ANIM.strike && was.code !== ANIM.sweep) return;
  const act = which(rig, was.code, u); if (!act || act.by && act.by !== 'phase') return;
  // `at` is found to half a tick and must be the same from every picture
  const from = Math.round(was.at), end = l.before(from - 1), a = l.then(from - 13), b = l.then(from - 5);
  if (!end || !a || !b || end.code !== was.code || end.phase < .5 || floored(end)) return;
  const at = end.phase + (l.tick - from + 1) * clamp((b[8] - a[8]) / 8, .01, .03);
  if (at < 1) rig.phase(act.clip, at, 1 - T.MathUtils.smoothstep(at, .75, 1), act.only);
}
/** Hurt twice within half a second, the first flinch goes on and the next comes on top, so nothing starts over. */
export function flinch(rig: ClipRig, l: Look) {
  const whole = rig.seconds('Hit'); if (!whole) return; let e = l.last('hurt');
  for (let n = 0; e && n < 4 && (l.tick - e.tick) / HZ < whole; n++) {
    const first = l.before(e.tick - 1)?.last('hurt'), gap = first ? (e.tick - first.tick) / HZ : whole;
    rig.add('Hit', (l.tick - e.tick) / HZ, .3 + .7 * T.MathUtils.smoothstep(gap, 0, whole)); e = first;
  }
}
function decide(rig: ClipRig, l: Look, u: Unit) { rig.reset(); if (u.move) u.move(rig, l); else usual(rig, l, u); }
/** On the ground or getting up from it, and which of these. */
const floored = (l: Look) => l.dead ? 'down' : l.state === 'fallen' || l.state === 'recovering' ? l.state : '';
const upright = (l: Look) => V.set(0, 1, 0).applyQuaternion(l.turned).y > .8;
/** The tick at which what it does last changed, if that was within `within` ticks. */
function changed(l: Look, within: number) {
  const now = floored(l), same = (t: number) => { const o = l.before(t); return !o || floored(o) === now && (now !== '' || o.code === l.code && o.phase < l.phase + .05); }; // the same blow again counts as a new one
  // step by step: it may have done something else in between for less than `within`
  const least = max(l.body.born, l.tick - within); let b = l.tick, a = b - 1;
  for (;;) { if (a < least) return undefined; if (!same(a)) break; b = a--; }
  while (b - a > .5) { const m = (a + b) / 2; if (same(m)) b = m; else a = m; }
  return { from: a, at: b };
}
/** What it does, eased in from what it did before. That may have been easing in itself, so nothing jumps when three acts come in a quarter of a second. */
function settle(rig: ClipRig, l: Look, u: Unit, deep = 2) {
  const fade = (u.blend ?? .12) * HZ, turn = deep && l.rec && fade > 0 ? changed(l, fade) : undefined, was = turn && l.before(turn.from);
  let old: ReturnType<ClipRig['keep']> | undefined;
  if (was) { settle(rig, was, u, deep - 1); old = rig.keep(); }
  decide(rig, l, u);
  // A body drawn tipped over with its capsule and one drawn on its feet are in different places, so they only blend while the capsule is upright.
  if (old && (was!.standing === l.standing || upright(was!.standing ? l : was!))) rig.ease(old, 1 - T.MathUtils.smoothstep((l.tick - turn!.at) / fade, 0, 1));
}
/** The whole pose of one unit, ready to write. */
export function animate(rig: ClipRig, l: Look, u: Unit, /** bends the finished pose before loose gear is laid on it */ more?: () => void) {
  settle(rig, l, u);
  rig.solve(); more?.(); if (u.finish) { u.finish(rig, l); rig.solve(); }
}
/** Where to draw it. */
export function stand(l: Look, out: T.Matrix4) {
  const size = l.size, up = V.set(0, 1, 0).applyQuaternion(l.turned);
  if (!l.standing) { S.copy(up).multiplyScalar(-size).add(l.at); return out.compose(S, l.turned, FRONT.setScalar(size)); }
  const hh = l.body.dims[1], y = l.foot, x = l.at.x - up.x * hh, z = l.at.z - up.z * hh;
  // It faces the way it did before it went over: the last moment it still stood.
  let face = yaw(l.turned); const down = l.last('down'), fall = l.last('fall'), rose = l.last('recover');
  const fell = l.dead && !(fall && (!rose || rose.tick < fall.tick)) ? down?.tick ?? l.since : fall?.tick ?? l.since, a = Number.isFinite(fell) ? l.then(fell - 1) ?? l.then(fell) : undefined;
  if (a) {
    // getting up it comes round to where its body faces by then, or it would snap there once up
    const lay = yaw(Q.set(a[3], a[4], a[5], a[6])), w = l.dead || l.state !== 'recovering' ? 0 : T.MathUtils.smoothstep((l.tick - l.since) / RISING, .4, .95), d = face - lay;
    face = lay + Math.atan2(Math.sin(d), Math.cos(d)) * w;
  }
  return out.compose(S.set(x, y, z), Q.setFromAxisAngle(Y, face), FRONT.setScalar(size));
}

/** The skinned mesh of a loaded GLB, or nothing for one still made of the old rigid joints. */
export function skinned(scene: T.Object3D, animations: readonly T.AnimationClip[]) {
  let mesh: T.SkinnedMesh | undefined; scene.updateMatrixWorld(true); scene.traverse(o => { if ((o as T.SkinnedMesh).isSkinnedMesh) mesh ??= o as T.SkinnedMesh; });
  if (!mesh) return undefined;
  const g = mesh.geometry, n = g.attributes.position.count, bones = new Float32Array(n * 4), blend = new Float32Array(n * 4), { skinIndex, skinWeight } = g.attributes;
  for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < 4; k++) { bones[i * 4 + k] = skinIndex.getComponent(i, k); sum += blend[i * 4 + k] = skinWeight.getComponent(i, k); } for (let k = 0; k < 4; k++) blend[i * 4 + k] /= sum || 1; }
  g.setAttribute('_bones', new T.BufferAttribute(bones, 4)); g.setAttribute('_blend', new T.BufferAttribute(blend, 4)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
  return { mesh, rig: new ClipRig(mesh, animations) };
}
