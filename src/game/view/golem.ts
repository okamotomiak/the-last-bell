// The forest golem: one skinned model shared by every golem in the yard, three levels of detail each.
// Pose, runes and cracks are worked out from the recording clock alone, so pausing and rewinding work.
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loader, Retry } from './gltf.ts';
import { uniforms } from './material.ts';
import { ACT, CONTACT, CRUMBLES, FALLS, GOLEM_POSE, type Act } from '../../sim/golem.ts';
import { HZ } from '../../sim/tune.ts';
import type { Limb } from '../../sim/wounds.ts';
import { readMoves, type Moves } from './golemMoves.ts';
import type { Backs, Shakes } from './riding.ts';
import type { Drawn } from './bigFoes.ts';
import { Hands, HAND, type Handed } from './golemHands.ts';
import { Bent, Severed, act, jointOf, legless, part, stump, type Loss, type Past, type Piece, type Prey } from './golemLimbs.ts';

/** The model is 2.85 m tall and the golem 4.7 m. */
export const SCALE = 1.65;
/** Metres walked in one turn of the walk clip, which covers 2.24 at the model's own size. */
export const STRIDE_M = 2.24 * SCALE;
const CLIPS = ['Idle', 'Awaken', 'Walk', 'Strike', 'StrikeL', 'Stagger', 'Quake', 'Fall', 'Stamp', 'Barge', 'Arm_Torn', 'Arm_TornR'] as const;
type Clip = typeof CLIPS[number];
const LENGTH: Record<Clip, number> = { Idle: 3.5, Awaken: 4, Walk: 3, Strike: 3, StrikeL: 3, Stagger: 1.5, Quake: 5, Fall: 2.5, Stamp: 2.2, Barge: 2.3, Arm_Torn: 2.2, Arm_TornR: 2.2 };
const OF: Record<Act, Clip> = { awaken: 'Awaken', strike: 'Strike', quake: 'Quake', stagger: 'Stagger', torn: 'Arm_Torn', crash: 'Fall', /* on the ground, see golemLimbs.ts */ grab: 'Idle', stamp: 'Stamp', barge: 'Barge' };
const smooth = T.MathUtils.smoothstep;

export interface Pose { clip: Clip; time: number; weight: number }
/** What the recording says about one golem at one moment. `before` is the pose code and progress just ahead of the current act. */
export interface Told { aux: number; speed: number; walked: number; seconds: number; fell?: number; before?: number; /** how fast it walked just ahead of it */ pace?: number; /** and how fast it walks on after it */ next?: number; /** limbs it has lost */ off?: readonly Loss[]; past?: Past; prey?: Prey; shakes?: Shakes }

/** Which clips to show, where in them, and how much of each. Weights add up to one. */
export function poses(o: Told): Pose[] {
  // killed after it lost a leg, it goes on falling just as it was, or is already flat
  const leg = legless(o.off ?? [], o.fell); if (o.fell !== undefined && leg) o = { ...o, fell: undefined, speed: 0, aux: leg * HZ < ACT.crash ? GOLEM_POSE.crash + leg * HZ / ACT.crash : 0 };
  const gait = (speed: number): Pose[] => { const stride = smooth(speed, .08, .55); return [
    { clip: 'Walk', time: (o.walked / STRIDE_M % 1) * LENGTH.Walk, weight: stride },
    { clip: 'Idle', time: o.seconds % LENGTH.Idle, weight: 1 - stride }]; }, rest = gait(o.speed);
  const kind = act(o.aux), down = o.fell !== undefined;
  // the clip swings the right arm, so without that one it is played in a mirror, and so is the one that loses the left
  const last = o.off?.reduce<Loss | undefined>((a, l) => l.part.startsWith('arm') && !(a && a.age <= l.age) ? l : a, undefined), of = (a: Act): Clip => a === 'strike' && o.off?.some(l => l.part === 'armR') ? 'StrikeL' : a === 'torn' && last?.part === 'armR' ? 'Arm_TornR' : OF[a], when = (a: Act, u: number) => a === 'crash' ? Math.min(1, u / CONTACT.crash * .7) * LENGTH.Fall : u * LENGTH[OF[a]];
  if (!kind && !down) return rest.filter(p => p.weight > 0);
  // an act cut short carries straight on into the next one from where it stood
  const cut = o.before === undefined ? undefined : act(o.before), under: Pose[] = cut ? [{ clip: of(cut), time: when(cut, part(o.before!)), weight: 1 }] : gait(o.pace ?? o.speed); // stopped in mid stride, its legs are still where that stride had them
  const age = down ? o.fell! : part(o.aux) * ACT[kind!] / HZ, left = down ? 9 : (1 - part(o.aux)) * ACT[kind!] / HZ;
  // one that has lost an arm is back in its stride early, so that its feet come down where that stride wants them
  const torn = kind === 'torn' && !down, w = smooth(age, 0, kind === 'awaken' ? .01 : torn ? .14 : .28) * (torn ? smooth(left, .44, .8) : smooth(left, 0, .3)), from = torn && left < .8 ? gait(o.next ?? o.speed) : left < .3 ? rest : under;
  return [{ clip: down ? 'Fall' : of(kind!), time: down ? Math.min(LENGTH.Fall, age * .8 * LENGTH.Fall * HZ / FALLS) : when(kind!, part(o.aux)), weight: w },
    ...from.map(p => ({ ...p, weight: p.weight * (1 - w) }))].filter(p => p.weight > 0);
}
/** What its hands go by: which arm does the work is settled the same way as for the rest of it. */
function handed(o: Told, aux: number): Handed {
  const off = o.off ?? [], gone = (l: Limb) => off.some(x => x.part === l), kind = act(aux), low = legless(off, o.fell) > 0;
  return { kind, u: part(aux), aux, low, lead: gone('armR') ? 'L' : 'R', one: gone('armL') || gone('armR'), seconds: o.seconds };
}
/** How bright the runes burn: 0 dark, 1 at rest, about 2 at the top of a slam. */
export function runes(o: Told, hp: number) {
  const pulse = 1 + .16 * Math.sin(o.seconds * 3.1);
  if (o.fell !== undefined) return pulse * (1 - smooth(o.fell, 0, 1.84));
  const kind = act(o.aux), u = part(o.aux), weak = .55 + .45 * smooth(hp, .1, .8);
  if (kind === 'awaken') return pulse * smooth(u, .16, .46);
  const c = CONTACT[kind as keyof typeof CONTACT] ?? .5;
  const rise = kind === 'quake' ? 1.1 : kind === 'strike' || kind === 'grab' || kind === 'stamp' || kind === 'barge' ? .6 : 0, ready = rise * smooth(u, .04, c - .1) * (1 - smooth(u, c, c + .29));
  const hurt = kind === 'stagger' || kind === 'torn' || kind === 'crash' ? .45 + .55 * Math.abs(Math.sin(u * 21)) : 1;
  return (weak * hurt + ready) * pulse;
}

// Cracks run through the stone where the noise crosses its middle, wider and further as it is hurt.
function runeLight(m: T.MeshStandardMaterial) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef OPAQUE\n  gl_FragColor.a += .1;\n#endif'); }; m.customProgramCacheKey = () => 'golem-runes'; }
function crack(m: T.MeshStandardMaterial, hurt: { value: number }, power: { value: number }) {
  m.onBeforeCompile = s => {
    s.uniforms.uHurt = hurt; s.uniforms.uPower = power; s.uniforms.uN = uniforms.uN;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uHurt, uPower; uniform mediump sampler3D uN; float gCrack, gCore;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n1 = texture(uN, vRest * .09).r, n2 = texture(uN, vRest * .21 + .37).r;
        float line = abs(n1 * .7 + n2 * .3 - .5), where = texture(uN, vRest * .045 + .61).r;
        float slope = max(length(vec2(dFdx(n1 * .7 + n2 * .3), dFdy(n1 * .7 + n2 * .3))), .0004) / max(length(dFdx(vRest)) + length(dFdy(vRest)), .0004);
        float far = line / slope, wide = .008 + .014 * uHurt, run = smoothstep(1. - uHurt * .8, 1.06 - uHurt * .8, where + .24) * step(.001, uHurt);
        gCrack = (1. - smoothstep(wide * .5, wide, far)) * run; gCore = (1. - smoothstep(0., wide * .4, far)) * run;
        diffuseColor.rgb *= 1. - .88 * gCrack;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.09, .85, .52) * gCore * smoothstep(.35, .9, uHurt) * uPower * .5;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef OPAQUE\n  gl_FragColor.a += .1 * gCore * uHurt * uPower;\n#endif'); // see airGlow.ts
  };
  m.customProgramCacheKey = () => 'golem-stone';
}
/** Leaves stir with the air and with how hard the golem moves. */
function sway(m: T.MeshStandardMaterial, stir: { value: number }) {
  m.onBeforeCompile = s => {
    s.uniforms.uStir = stir; s.uniforms.uTime = uniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uStir, uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += vec3(sin(uTime * 2.7 + position.y * 19. + position.x * 7.), .4 * sin(uTime * 3.4 + position.z * 23.), cos(uTime * 2.3 + position.x * 17. + position.y * 5.)) * uStir;');
  };
  m.customProgramCacheKey = () => 'golem-moss';
}

interface Kit { root: T.Object3D; levels: T.BufferGeometry[]; clips: T.AnimationClip[]; mats: T.MeshStandardMaterial[]; skeleton: T.Skeleton; bind: T.Matrix4; moves: Moves; limbs: Map<Piece, T.BufferGeometry>; joints: Map<Piece, T.Vector3> }
const NAMES = ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'];
/** Every part as a skinned piece in the same space, so a whole golem is four draws rather than twenty five. */
function pieces(root: T.Object3D) {
  root.updateMatrixWorld(true);
  const skins: T.SkinnedMesh[] = [], loose: T.Mesh[] = [];
  root.traverse(o => { if ((o as T.SkinnedMesh).isSkinnedMesh) skins.push(o as T.SkinnedMesh); else if ((o as T.Mesh).isMesh) loose.push(o as T.Mesh); });
  const { skeleton, bindMatrix } = skins[0], unbind = bindMatrix.clone().invert(), out: { m: T.MeshStandardMaterial; g: T.BufferGeometry }[] = [];
  const plain = (from: T.BufferGeometry, m: T.Material | T.Material[]) => {
    const all = from.index ? from.toNonIndexed() : from.clone(), g = new T.BufferGeometry(), n = all.attributes.position.count;
    const put = (name: string, size: number, fill: number) => {
      const a = all.attributes[name], b = name === 'skinIndex' ? new Uint16Array(n * size) : new Float32Array(n * size);
      for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) b[i * size + k] = a && k < a.itemSize ? a.getComponent(i, k) : fill;
      g.setAttribute(name, new T.BufferAttribute(b, size));
    };
    put('position', 3, 0); put('normal', 3, 0); put('uv', 2, 0); put('color', 3, 1); put('skinIndex', 4, 0); put('skinWeight', 4, 0);
    return { g, m: (Array.isArray(m) ? m[0] : m) as T.MeshStandardMaterial };
  };
  for (const s of skins) { const p = plain(s.geometry, s.material); untie(p.g, skeleton.bones); out.push(p); }
  for (const o of loose) {
    let b: T.Object3D | null = o.parent; while (b && !(b as T.Bone).isBone) b = b.parent;
    const i = skeleton.bones.indexOf(b as T.Bone); if (i < 0) continue;
    const p = plain(o.geometry, o.material), rest = new T.Matrix4().copy(b!.matrixWorld).invert().multiply(o.matrixWorld).premultiply(skeleton.boneInverses[i].clone().invert()).premultiply(unbind);
    p.g.applyMatrix4(rest); const ix = p.g.attributes.skinIndex, w = p.g.attributes.skinWeight;
    for (let k = 0; k < ix.count; k++) { ix.setX(k, i); w.setX(k, 1); }
    out.push(p);
  }
  return { out, skeleton, bind: bindMatrix };
}
/** The model's own weights tie the forearms to the hips and the sides of the chest to the forearms, only because they hang so close to each other: with an arm up, the stone between them was drawn out into a sheet. Each keeps to the bones it belongs to. The corner under each elbow hung from the hip alone. */
function untie(g: T.BufferGeometry, bones: T.Bone[]) {
  const at = g.attributes.position, ix = g.attributes.skinIndex, w = g.attributes.skinWeight, elbow = (left: boolean) => bones.findIndex(b => b.name === (left ? 'LElbow' : 'RElbow')), kind = bones.map(b => /Elbow|Fist/.test(b.name) || HAND.includes(b.name.slice(1)) ? 2 : /Upper/.test(b.name) ? 1 : /Rib|Brow/.test(b.name) ? 3 : 4), sum = [0, 0, 0, 0, 0];
  for (let i = 0; i < ix.count; i++) {
    sum.fill(0); for (let k = 0; k < 4; k++) sum[kind[ix.getComponent(i, k)]] += w.getComponent(i, k);
    if (Math.abs(at.getX(i)) > .8 && at.getY(i) > 1.2 && sum[1] + sum[2] < .5) { ix.setX(i, elbow(at.getX(i) > 0)); w.setXYZW(i, 1, 0, 0, 0); continue; }
    const arm = sum[1] + sum[2] > sum[3] + sum[4], fore = arm && sum[2] > sum[1], off = (k: number) => arm ? k === 4 || fore && k === 3 : k === 2;
    let left = 0; for (let k = 0; k < 4; k++) if (!off(kind[ix.getComponent(i, k)])) left += w.getComponent(i, k);
    if (left > .01) for (let k = 0; k < 4; k++) w.setComponent(i, k, off(kind[ix.getComponent(i, k)]) ? 0 : w.getComponent(i, k) / left);
  }
}
/** Keeps an even share of the leaves. They are loose triangles in pairs, so nothing is left half drawn. */
function thin(g: T.BufferGeometry, keep: number) {
  const n = g.attributes.position.count / 6, picked: number[] = []; for (let i = 0; i < n; i++) if (Math.floor((i + 1) * keep) > Math.floor(i * keep)) picked.push(i);
  const out = new T.BufferGeometry();
  for (const name of NAMES) {
    const a = g.attributes[name] as T.BufferAttribute, w = a.itemSize * 6, b = new (a.array.constructor as Float32ArrayConstructor)(picked.length * w);
    picked.forEach((i, k) => b.set(a.array.subarray(i * w, (i + 1) * w) as Float32Array, k * w)); out.setAttribute(name, new T.BufferAttribute(b, a.itemSize));
  }
  return out;
}
function build(scene: T.Object3D, clips: T.AnimationClip[]): Kit {
  const { out, skeleton, bind } = pieces(scene), mats = [...new Set(out.map(p => p.m))];
  // glow lights itself, leaves are the one two sided surface, the body carries the pictures, and what is left is the dark groove round each rune
  const glow = mats.find(m => m.emissiveIntensity > 1.01 || m.emissive.getHex())!, stone = mats.find(m => m.map)!, moss = mats.find(m => m.vertexColors && m.side === T.DoubleSide)!, groove = mats.find(m => m !== glow && m !== stone && m !== moss)!;
  const order = [stone, glow, moss, groove], by = order.map(m => mergeGeometries(out.filter(p => p.m === m).map(p => p.g)));
  const level = (list: (T.BufferGeometry | null)[]) => { const g = mergeGeometries(list.filter((x): x is T.BufferGeometry => !!x), true); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1.4, 0), 2.7); return g; };
  const levels = [level(by), level([by[0], by[1], thin(by[2], .42)]), level([by[0], by[1], thin(by[2], .14)])];
  for (const p of out) p.g.dispose(); for (const g of by) g.dispose();
  // only the bones are copied for each golem
  const gone: T.Object3D[] = []; scene.traverse(o => { if ((o as T.Mesh).isMesh) gone.push(o); }); for (const o of gone) o.removeFromParent();
  return { root: scene, levels, clips: [...clips, mirror(clips, 'Strike', 'StrikeL'), mirror(clips, 'Arm_Torn', 'Arm_TornR')], moves: readMoves(scene, clips), mats: order, skeleton, bind, limbs: new Map(), joints: new Map((['armL', 'armR', 'legL', 'legR', 'head'] as const).map(l => [l, jointOf(skeleton, l)])) };
}
/** The same move with left for right. */
function mirror(clips: T.AnimationClip[], from: string, to: string) {
  const c = clips.find(c => c.name === from)!, swap = (n: string) => n.replace(/^[LR](?=[A-Z])/, x => x === 'L' ? 'R' : 'L');
  return new T.AnimationClip(to, c.duration, c.tracks.map(t => {
    const k = t.clone(), size = k.getValueSize(), turn = size === 4; k.name = swap(k.name);
    for (let i = 0; i < k.values.length; i += size) if (turn) { k.values[i + 1] *= -1; k.values[i + 2] *= -1; } else if (!k.name.endsWith('scale')) k.values[i] *= -1;
    return k;
  }));
}

class Golem {
  root: T.Object3D; private mixer: T.AnimationMixer; private actions = new Map<Clip, T.AnimationAction>(); private mats: T.MeshStandardMaterial[];
  private hurt = { value: 0 }; private power = { value: 1 }; private stir = { value: .004 }; private skins: T.SkinnedMesh[] = []; lod = new T.LOD(); bent: Bent; hands: Hands;
  constructor(kit: Kit) {
    this.root = clone(kit.root); const bones = kit.skeleton.bones.map(b => this.root.getObjectByName(b.name) as T.Bone), skeleton = new T.Skeleton(bones, kit.skeleton.boneInverses);
    this.mats = kit.mats.map(m => m.clone()); crack(this.mats[0], this.hurt, this.power); sway(this.mats[2], this.stir); runeLight(this.mats[1]);
    kit.levels.forEach((g, i) => {
      const s = new T.SkinnedMesh(g, i ? this.mats.slice(0, 3) : this.mats); s.bind(skeleton, kit.bind); s.boundingSphere = g.boundingSphere!.clone();
      s.castShadow = s.receiveShadow = true; s.raycast = () => {}; this.skins.push(s); this.lod.addLevel(s, [0, 17, 36][i], .06);
    });
    this.bent = new Bent(this.root, kit.moves); this.hands = new Hands(this.root); this.root.add(this.lod); this.mixer = new T.AnimationMixer(this.root);
    for (const c of CLIPS) { const a = this.mixer.clipAction(kit.clips.find(x => x.name === c)!); a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; this.actions.set(c, a); }
  }
  show(list: Pose[], power: number, hp: number, stir: number, near: number) {
    for (const [c, a] of this.actions) { const w = list.reduce((n, p) => n + (p.clip === c ? p.weight : 0), 0); if (!w) { if (a.enabled) a.stop(); a.enabled = false; continue; } a.enabled = true; a.paused = false; a.play(); a.setEffectiveWeight(w); a.time = Math.min(LENGTH[c] - 1e-4, list.findLast(p => p.clip === c)!.time); }
    this.bent.before(); this.mixer.update(0); this.power.value = power; this.hurt.value = T.MathUtils.clamp((1 - hp) * 1.1, 0, 1); this.stir.value = stir;
    const glow = this.mats[1]; glow.emissiveIntensity = 1.35 * power; this.lod.levels[1].distance = 17 * near; this.lod.levels[2].distance = 36 * near;
  }
  tint(ghost: number, heat: number, sel: boolean) {
    const mark = heat > 0 ? 0xa32210 : heat < 0 ? 0x16542a : sel ? 0x4a2c0a : 0;
    for (const [i, m] of this.mats.entries()) { if (i !== 1) m.emissive.setHex(mark); m.opacity = 1 - ghost; if (m.transparent !== ghost > 0) { m.transparent = ghost > 0; m.needsUpdate = true; } }
    for (const s of this.skins) s.castShadow = !ghost;
  }
  dispose() { this.bent.dispose(); this.mixer.stopAllAction(); this.skins[0].skeleton.dispose(); for (const m of this.mats) m.dispose(); }
}

let shared: Promise<Kit> | undefined;
export const loadGolem = () => shared ??= loader.loadAsync('/actors/golem.glb').then(g => build(g.scene, g.animations)).catch(e => { shared = undefined; throw e; });
const UP = new T.Vector3(0, 1, 0);

export class Golems {
  private kit?: Kit; private asked = false; private retry = new Retry(); private pool: Golem[] = []; private used = 0; redraw?: () => void; private group: T.Group; private by = new Map<string, Golem>(); private limbs: Severed[] = []; private lying = 0;
  constructor(group: T.Group) { this.group = group; }
  /** A troll stands in until the model is here. A failed download is asked for again as long as there is a golem to draw. */
  request() {
    if (this.asked) return; this.asked = true;
    loadGolem().then(k => { this.kit = k; this.redraw?.(); }, e => {
      console.warn('Using a troll for the golem until its model loads', e);
      this.retry.later(() => { this.asked = false; this.redraw?.(); });
    });
  }
  /** Gets the first one ready while the castle is still being built, so nothing halts the moment it rises. */
  warm(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
    this.request(); loadGolem().then(k => {
      if (this.pool.length || !this.group.parent) return;
      const g = new Golem(k); g.root.visible = false; this.pool.push(g); this.group.add(g.root);
      for (const m of k.mats) for (const t of [m.map, m.normalMap, m.roughnessMap, m.aoMap]) if (t) gl.initTexture(t);
      // the yard is drawn into a picture first, and shaders made for the screen itself would not fit
      const was = gl.getRenderTarget(), aim = new T.WebGLRenderTarget(1, 1); gl.setRenderTarget(aim); void gl.compileAsync(g.root, camera, scene); gl.setRenderTarget(was); aim.dispose();
    }).catch(() => {});
  }
  begin() { for (let i = 0; i < this.used; i++) this.pool[i].root.visible = false; for (let i = 0; i < this.lying; i++) this.limbs[i].root.visible = false; this.used = this.lying = 0; this.by.clear(); }
  /** Draws one and says how bright its runes are, or undefined while the model is still on its way. */
  draw(x: number, floor: number, z: number, yaw: number, o: Told, hp: number, ghost: number, heat: number, sel: boolean, reduced: boolean, id = '', tick = 0): number | undefined {
    if (!this.kit) { this.request(); return; }
    let g = this.pool[this.used++]; if (!g) { this.pool.push(g = new Golem(this.kit)); this.group.add(g.root); }
    const power = runes(o, hp), early = legless(o.off ?? [], o.fell) ? 0 : .3, sink = o.fell === undefined ? 0 : early * smooth(o.fell, 1.2, 2.3) + (1 - early) * smooth(o.fell, (CRUMBLES - 40) / HZ, CRUMBLES / HZ); // its weight presses it into the earth, and then it falls apart
    g.root.visible = true; g.root.position.set(x, floor - .02 - sink * 1.4, z); g.root.quaternion.setFromAxisAngle(UP, yaw); g.root.scale.setScalar(SCALE);
    g.show(poses(o), power, hp, reduced ? 0 : .004 + .009 * smooth(o.speed, .1, 1) + (act(o.aux) ? .01 : 0), reduced ? .5 : 1); g.tint(ghost, heat, sel); this.by.set(id, g);
    g.hands.pose(handed(o, o.aux), o.before === undefined ? undefined : handed(o, o.before), o.fell);
    g.bent.apply({ off: o.off ?? [], aux: o.aux, walked: o.walked, seconds: o.seconds, fell: o.fell, past: o.past, prey: o.prey, tick, shakes: o.shakes }, stump, power); g.hands.settle(floor - sink * 1.4, SCALE);
    return power;
  }
  /** Where its neck is as it was drawn last. */
  back(id: string, backs: Backs) { const g = this.by.get(id); if (g) { const b = { neck: new T.Vector3(), turn: new T.Quaternion() }; g.bent.back(b.neck, b.turn); backs.set(id, b); } }
  /** Its legs as they were drawn last, for the dwarfs who strike at them. */
  legs(id: string, drawn: Drawn) { const g = this.by.get(id); if (g) drawn.set(id, g.bent.legs()); }
  /** A limb that came off. False while the model is on its way. */
  limb(l: Piece, from: string, at: T.Vector3, q: T.Quaternion, seconds: number, ghost: number, mark: number) {
    if (!this.kit) { this.request(); return false; }
    let m = this.limbs[this.lying++]; if (!m) { this.limbs.push(m = new Severed(this.kit, (mats, power) => { crack(mats[0], { value: .75 }, power); sway(mats[2], { value: 0 }); })); this.group.add(m.root); }
    m.root.visible = true; m.draw(l, at, q, seconds, this.by.get(from)?.bent.was.get(l), ghost, mark); return true;
  }
  /** Where a bolt sticks in the limb drawn last. */
  stuck(yaw: number, out: T.Matrix4) { return this.limbs[this.lying - 1].stuck(yaw, out); }
  dispose() { for (const m of this.limbs) { this.group.remove(m.root); m.dispose(); } this.limbs = []; for (const g of this.pool) { this.group.remove(g.root); g.dispose(); } this.pool = []; this.used = 0; }
}
export const isAct = (aux: number) => !!act(aux);
export const actAge = (aux: number) => { const k = act(aux); return k ? part(aux) * ACT[k] : 0; };
