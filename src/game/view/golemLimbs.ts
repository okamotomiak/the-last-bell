// What a golem looks like once siege engines have broken pieces off it: the lean of a one armed walk,
// the crawl on its fists, the blows it has left, the stumps, and the limbs lying in the yard.
// Everything comes from the recording clock and where the golem was, so rewinding works.
import * as T from 'three';
import { ACT, CONTACT, CRAWL, GOLEM_POSE, HANGS, HAUL, PLANT, type Act } from '../../sim/golem.ts';
import { FLUNG, astray, grasp as line, hangs } from '../../sim/golemLine.ts';
import { LIMBS, type Limb, type Wound } from '../../sim/wounds.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import type { Recording } from '../recording.ts';
import { hash } from '../../sim/math.ts';
import type { Shakes } from './riding.ts';
import { HZ } from '../../sim/tune.ts';
import { ARM, ARM_SIZE, POSED, SETS, carry, type Moves } from './golemMoves.ts';

/** A limb that is gone, and for how many seconds. */
export interface Loss { part: Piece; age: number }
/** What comes off it: an arm, a leg, or its head. */
export type Piece = Limb | 'head';
const PIECES: readonly Piece[] = [...LIMBS, 'head'];
const ACTS = new Map((Object.keys(ACT) as Act[]).map(a => [GOLEM_POSE[a], a])), code = (aux: number) => Math.floor(aux + 1e-3);
/** The act a recorded pose stands for, and how far through it is. */
export const act = (aux: number) => ACTS.get(code(aux)), part = (aux: number) => Math.max(0, aux - code(aux));
export const isHaul = (aux: number) => code(aux) === CRAWL;
/** Writes how the golem was that many ticks ago: x, floor, z, yaw and pose. */
export type Past = (ago: number, out: Float32Array) => boolean;
/** Writes the middle of the trunk of the one it grabs at, that many ticks ago and so far through the act. */
export type Prey = (ago: number, u: number, out: T.Vector3) => boolean;
export interface Broken { off: readonly Loss[]; aux: number; walked: number; seconds: number; fell?: number; past?: Past; prey?: Prey; tick: number; /** somebody hangs on its back */ shakes?: Shakes }

const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp, S = 1.65;
const ROOT: Record<Piece, Name> = { head: 'Brow', armL: 'LUpper', armR: 'RUpper', legL: 'LHip', legR: 'RHip' };
const BONES = ['Pelvis', 'Ribcage', 'Brow', 'LUpper', 'LElbow', 'LFist', 'RUpper', 'RElbow', 'RFist', 'LHip', 'LKnee', 'LSole', 'RHip', 'RKnee', 'RSole'] as const;
type Name = typeof BONES[number];
const age = (o: Broken, leg: boolean) => o.off.reduce((a, l) => l.part.startsWith('leg') === leg ? Math.max(a, l.age) : a, -1);
/** Seconds since it lost its first leg, or 0. Killed by the blow that took the leg, it falls the way any golem does. */
export const legless = (off: readonly Loss[], fell = 0) => { const a = off.reduce((n, l) => l.part.startsWith('leg') ? Math.max(n, l.age) : n, 0); return a - fell > .01 ? a : 0; };
/** 0 upright, 1 flat on its front. It drops with the leg, whether or not something kills it on the way down, and has settled well before it starts to haul. */
export const lying = (off: readonly Loss[], fell?: number) => smooth(legless(off, fell) * HZ / ACT.crash, .16, .48);
/** Fist on the ground, in the model's own size: how far out, how high its middle, and how far ahead when resting and when freshly planted. */
/** Where its right sole is as it stands still, in the model's own metres. */
const STOOD = [1.08 / S, .32 / S, -.21 / S];
/** From the middle of its ribs: the hollow behind its neck, and the middle its fists are measured from. */
const NAPE = new T.Vector3(0, 1.15, -.45), MIDST = new T.Vector3(0, .28, 0);
const OUT = 1.12, FIST = .42, REST = 1.08, AHEAD = 1.32;

const V = new T.Vector3(), W = new T.Vector3(), U = new T.Vector3(), D = new T.Vector3(), P = new T.Vector3(), E = new T.Euler(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), past = new Float32Array(5), now = new Float32Array(5);
/** How far through reeling from a lost arm the foot that catches it is down behind it. The step is heard then too, see recording.ts. */
export const CATCH = .13;
export { FLUNG };
/** Where the fist that grabs is at one moment of the act. The line it takes is the one the battle carries him along, see golemLine.ts. */
export const grasp = (u: number, out: T.Vector3) => out.fromArray(line(u));
/** The open hand, in metres: from the wrist to the hollow of the palm, how much lower than the wrist that is with the thumb up, and from the middle of the palm's stone to the middle of a man's trunk held against it. */
const PALM = [.52, .12, .36] as const;
/** How far round behind him the palm is, from straight beside him. */
const round = (u: number) => .15 + .55 * smooth(u, CONTACT.grab - .06, CONTACT.grab + .06);
/** How far its fingers point down: level as it rakes along the ground, and down over him once it has him. */
const tipped = (u: number) => .05 + .25 * smooth(u, CONTACT.grab - .08, CONTACT.grab + .04);
/** How much of its turn is that of a hand about to hold, whether or not there is anyone. */
const ready = (u: number) => smooth(u, .08, .32) * (1 - smooth(u, FLUNG, FLUNG + .1));
/** Brings the open hand to whoever it goes for: the palm meets him from the side, fingers and thumb go round him, and he stays in them until they let him go. `at` is where the act alone would take the wrist, `was` and `to` are him at the touch and now, from between the golem's feet. He is let go as soon as he is not carried along. */
function clasp(u: number, at: T.Vector3, was: T.Vector3, to: T.Vector3) {
  const a = round(u), nx = Math.cos(a), nz = Math.sin(a), tip = tipped(u), along = PALM[0] * Math.cos(tip);
  const lost = u < CONTACT.grab ? 0 : H0.fromArray(hangs(CONTACT.grab)).sub(was).multiplyScalar(astray(u)).sub(H3.fromArray(hangs(u))).add(to).length(), w = smooth(u, .42, CONTACT.grab - .015) * (1 - smooth(lost, .6, 1.2)) * (1 - smooth(u, FLUNG, FLUNG + .06));
  at.lerp(H0.set(to.x + PALM[2] * nx + along * nz, to.y + PALM[1] + PALM[0] * Math.sin(tip), to.z + PALM[2] * nz - along * nx), w);
}
/** How the hand is turned as it holds him: thumb up, palm to him, fingers ahead and round. `s` is 1 for the left hand. */
function held(u: number, s: number, out: T.Quaternion) {
  const a = round(u), tip = tipped(u); V.set(Math.sin(a) * Math.cos(tip), -Math.sin(tip), Math.cos(a) * Math.cos(tip)); W.set(Math.cos(a), 0, -Math.sin(a)); U.crossVectors(V, W);
  out.setFromRotationMatrix(M.makeBasis(V, W, U).multiply(BUILT)); if (s > 0) { out.y *= -1; out.z *= -1; } return out;
}
/** Which way the right hand's fingers, palm and thumb point in the model, turned about. */
const BUILT = (() => { const f = new T.Vector3(-.03, -.86, .5).normalize(), p = new T.Vector3(1, 0, 0).addScaledVector(f, -f.x).normalize(); return new T.Matrix4().makeBasis(f, p, new T.Vector3().crossVectors(f, p)).transpose(); })();
/** Ticks in which whatever a new act changes at once is eased in. */
const EASE = 20;
/** Poses on the ground, see golemMoves.ts: the one to draw, the two a change is measured between, and how the arm that swings starts and ends its reach. */
const SET = new Float32Array(SETS), WAS = new Float32Array(SETS), IS = new Float32Array(SETS), FROM = new Float32Array(SETS), TO = new Float32Array(SETS);

/** The bones of one golem, bent after its clips have been applied. */
export class Bent {
  private b = {} as Record<Name, T.Bone>;
  /** Where each limb would be if it were still there. The piece that flew off starts from here. */
  readonly was = new Map<Piece, T.Matrix4>(); private home = new Map<Piece, T.Matrix4>(); private stumps = new Map<Piece, T.Mesh>(); private ribs = new T.Quaternion(); private glow?: T.MeshStandardMaterial;
  private root: T.Object3D; private moves: Moves;
  constructor(root: T.Object3D, moves: Moves) {
    this.root = root; this.moves = moves; root.updateMatrixWorld(true); const top = root.matrixWorld.clone().invert();
    for (const n of BONES) this.b[n] = root.getObjectByName(n) as T.Bone;
    top.decompose(V, Q, W); this.ribs.copy(Q).multiply(this.b.Ribcage.getWorldQuaternion(Q2)).invert();
    for (const l of PIECES) { this.was.set(l, new T.Matrix4()); this.home.set(l, top.clone().multiply(this.b[ROOT[l]].matrixWorld).invert()); }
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
  private level(n: Name, w: number, pitch = 0) { this.face(n, w, P2.setFromAxisAngle(X, pitch)); }
  /** Turns a bone as seen from the golem as a whole. */
  private face(n: Name, w: number, q: T.Quaternion) { const b = this.b[n]; b.parent!.getWorldQuaternion(Q2).invert(); Q.copy(this.root.quaternion).multiply(q).premultiply(Q2); b.quaternion.slerp(Q, w); }
  apply(o: Broken, stump: (l: Piece) => T.Mesh, power: number) {
    const gone = (l: Limb) => o.off.some(x => x.part === l), low = lying(o.off, o.fell);
    for (const l of PIECES) this.b[ROOT[l]].scale.setScalar(1); // what the last picture hid must not be measured in this one
    if (o.off.length) {
      this.keep();
      if (low < 1) { this.stand(o, gone, 1 - low); if (legless(o.off, o.fell)) this.drop(o, gone); }
      if (low > 0) this.crawl(o, gone, low);
      if (legless(o.off, o.fell) && low < 1) this.land(o, gone, low);
      this.root.updateMatrixWorld(true);
    }
    if (o.shakes && low < 1) { if (!o.off.length) this.keep(); this.shake(o.shakes, gone, 1 - low); this.root.updateMatrixWorld(true); }
    let flare = 0;
    for (const l of PIECES) {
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
  /** Its neck, and how its back is turned from how it was built. */
  legs() { return (['RHip', 'RKnee', 'RSole', 'LHip', 'LKnee', 'LSole'] as const).map(j => this.b[j].getWorldPosition(new T.Vector3())); }
  back(neck: T.Vector3, turn: T.Quaternion) { this.b.Ribcage.getWorldQuaternion(turn).multiply(this.ribs); neck.copy(NAPE).multiplyScalar(S).applyQuaternion(turn).add(V.setFromMatrixPosition(this.b.Ribcage.matrixWorld)); }
  /** With a dwarf on its back: it stoops and rears over feet that stay where they are, and its fists go back over its shoulders for him. */
  private shake(k: Shakes, gone: (l: Limb) => boolean, on: number) {
    const w = k.w * on, feet = this.feet(true); this.b.Pelvis.position.y += k.hips * w; this.root.updateMatrixWorld(true);
    P2.setFromEuler(k.ribs); this.b.Ribcage.quaternion.premultiply(Q.identity().slerp(P2, w)); P2.setFromEuler(k.head); this.b.Brow.quaternion.premultiply(Q.identity().slerp(P2, w)); this.root.updateMatrixWorld(true);
    for (const [i, s] of [1, -1].entries()) { const c = s > 0 ? 'L' : 'R'; if (gone(`arm${c}`)) continue; const high = smooth(k.fists[i].y, -.3, .5);
      P.copy(k.fists[i]).add(MIDST).applyQuaternion(this.back0(Q2)).multiplyScalar(S).add(W.setFromMatrixPosition(this.b.Ribcage.matrixWorld)); this.reach(`${c}Upper`, `${c}Elbow`, `${c}Fist`, P, W0.set(s, .2 + .5 * high, -.6 + .9 * high).applyQuaternion(this.root.quaternion), w); }
    this.plant(feet, w, ['L', 'R'], SOLES);
  }
  private back0(out: T.Quaternion) { return this.b.Ribcage.getWorldQuaternion(out).multiply(this.ribs); }
  /** On its feet with an arm or both gone. */
  private stand(o: Broken, gone: (l: Limb) => boolean, w: number) {
    const L = gone('armL'), R = gone('armR'), u = part(o.aux), kind = act(o.aux); if (!L && !R) return; if (kind === 'torn') this.feet(true);
    const to = L === R ? 0 : L ? 1 : -1, on = w * smooth(age(o, false), .1, 1.3), step = o.walked / (2.24 * S) * Math.PI * 2;
    // Without the weight on that side the body goes over it at every other step, and it is slow to come back.
    const lurch = Math.sin(step + (to > 0 ? 0 : Math.PI)), go = (o.fell !== undefined ? 0 : kind === 'torn' ? smooth(u, .6, .95) : kind ? 0 : 1) * Math.min(1, o.walked / S);
    // It limps: it drops onto one side, and the arm it has left swings wide to make up for the other.
    if (to) { this.b.Pelvis.position.y -= on * go * .12 * Math.max(0, lurch); this.add('Pelvis', 0, 0, on * go * -to * .1 * lurch); this.add(to > 0 ? 'RUpper' : 'LUpper', on * go * .3 * Math.sin(step), 0, on * -to * .16); }
    this.add('Ribcage', on * (to ? .07 : .15 + .03 * go * Math.sin(step * 2)), on * -to * .13, on * (to ? -to * (.27 + go * .17 * lurch) : go * .07 * Math.sin(step)));
    this.add('Brow', on * -.05, on * to * .1, on * to * .1);
    if (kind !== 'torn') return;
    // the hips lean over feet that stay where its clip has them, until the limp of the stride it walks on with takes them along
    for (const [i, v] of [FL, FR].entries()) { STILL[i].copy(v); TURNED[i].copy(SOLES[i]); }
    this.feet(true); const limp = smooth(u, .6, .95); for (const [i, v] of [FL, FR].entries()) { v.lerp(STILL[i], 1 - limp); SOLES[i].slerp(TURNED[i], 1 - limp); }
    // Its clip has the rest. Only the foot that stands goes by what it was doing before and will do next: hit in mid stride it is snatched in under the golem first, clear of the ground
    const last = o.off.reduce((a, b) => b.age < a.age && b.part.startsWith('arm') ? b : a), s = last.part.endsWith('L') ? 1 : -1, foot = [FL, FR][s > 0 ? 1 : 0];
    const far = Math.abs(W.copy(foot).applyMatrix4(M.copy(this.root.matrixWorld).invert()).z); foot.y += w * .34 * S * smooth(u, 0, .035) * (1 - smooth(u, .46, .6)) * smooth(far, .13, .3);
    // it stands until the other one is down again, and then takes one heavy step into the stride it walks on with. It is down before the last recorded moment of the act, which can lie up to three ticks short of its end
    const late = smooth(u, .46, .6) * (1 - smooth(u, .8, .95)); if (late || u > .8) { W.set(-s * STOOD[0], STOOD[1], STOOD[2]).applyMatrix4(this.root.matrixWorld); const far = Math.min(1, W.distanceTo(foot) / .5); foot.lerp(W, w * late); foot.y += w * .3 * S * far * Math.sin(Math.PI * T.MathUtils.clamp((u - .8) / .15, 0, 1)); }
    this.plant([FL, FR], w, ['L', 'R'], SOLES);
  }
  private feet(turned = false) { this.root.updateMatrixWorld(true); if (turned) { Q2.copy(this.root.quaternion).invert(); (['LSole', 'RSole'] as const).forEach((n, i) => this.b[n].getWorldQuaternion(SOLES[i]).premultiply(Q2)); } return (['LSole', 'RSole'] as const).map((n, i) => [FL, FR][i].setFromMatrixPosition(this.b[n].matrixWorld)); }
  /** Bends the legs until the feet stand there. */
  private plant(feet: T.Vector3[], w: number, legs: readonly ('L' | 'R')[] = ['L', 'R'], turned?: readonly T.Quaternion[]) {
    U0.set(0, .15, 1).applyQuaternion(this.root.quaternion);
    for (const k of legs) { this.reach(`${k}Hip`, `${k}Knee`, `${k}Sole`, feet[k === 'L' ? 0 : 1], W0.copy(U0), w); if (turned) this.face(`${k}Sole`, w, turned[k === 'L' ? 0 : 1]); else this.level(`${k}Sole`, w); }
  }
  /** The leg has just gone: the hips drop to that side at once, over the knee that is left, and both hands go out to meet the ground. */
  private drop(o: Broken, gone: (l: Limb) => boolean) {
    const t = legless(o.off, o.fell) * HZ, k = smooth(t, 0, 24), L = gone('legL'), R = gone('legR'), s = L === R ? 0 : L ? 1 : -1, feet = this.feet(), P0 = this.b.Pelvis;
    P0.position.x += s * .3 * k; P0.position.y -= .5 * k * (1 - lying(o.off, o.fell)); this.add('Pelvis', .16 * k, 0, -s * .5 * k); this.add('Ribcage', .08 * k, -s * .3 * k, s * .04 * k);
    const flung = smooth(t, 0, 9) * (1 - smooth(t, 22, 46)); if (s) { this.add(s > 0 ? 'LUpper' : 'RUpper', .9 * flung, 0, s * .2 * flung); this.add(s > 0 ? 'LElbow' : 'RElbow', -.3 * flung); } // the arm on that side is thrown back, out of the way of what struck
    this.root.updateMatrixWorld(true); this.plant(feet, k, (['L', 'R'] as const).filter(k => !gone(`leg${k}`)));
  }
  /** The hands go out ahead and come down exactly where the crawl will want its fists, first the one on the side it falls to. There they stay, and the elbows and shoulders take the rest of the fall. */
  private land(o: Broken, gone: (l: Limb) => boolean, low: number) {
    const t = legless(o.off, o.fell) * HZ, first = gone('legL') === gone('legR') ? '' : gone('legL') ? 'L' : 'R'; this.root.updateMatrixWorld(true);
    for (const [k, s] of [['L', 1], ['R', -1]] as const) if (!gone(`arm${k}`)) {
      const by = k === first ? 42 : 54, w = smooth(t, by - 24, by) ** 1.4, at = FL.setFromMatrixPosition(this.b[`${k}Fist`].matrixWorld), i = ARM + (k === 'L' ? ARM_SIZE : 0);
      if (low > 0) P.set(SET[i], SET[i + 1], SET[i + 2]); else P.set(s * OUT, FIST, REST).multiplyScalar(S).applyQuaternion(this.root.quaternion).add(this.root.position);
      const floor = P.y, near = Math.max(smooth(t, by - 24, by - 10), smooth(t, 0, 6) * (1 - smooth(at.y - floor, .1, .7))); /* it never goes into the ground on the way */ P.lerpVectors(at, P, w); P.y = Math.max(floor, P.y + .45 * Math.sin(Math.PI * w));
      this.reach(`${k}Upper`, `${k}Elbow`, `${k}Fist`, P, W0.set(s * .75, .8, -.6).applyQuaternion(this.root.quaternion), near); this.level(`${k}Fist`, near, .25);
    }
  }
  /** The crawl as the recording has it `ago` ticks back, with nothing eased. */
  private crawlAt(o: Broken, ago: number, out: Float32Array) {
    const then = (ago: number, to: Float32Array) => { if (o.past?.(ago, to)) return; const p = this.root.position; to[0] = p.x; to[1] = p.y; to[2] = p.z; to[3] = 2 * Math.atan2(this.root.quaternion.y, this.root.quaternion.w); to[4] = o.aux; };
    then(ago, now); const aux = now[4], kind = act(aux), hauling = isHaul(aux), u = part(aux), fell = o.fell === undefined ? -1 : o.fell - ago / HZ, dead = fell < 0 ? 0 : smooth(fell, 0, .7) ** 2;
    const arms = (['R', 'L'] as const).filter(k => !o.off.some(l => l.part === `arm${k}` && l.age * HZ >= ago - .01)), one = arms.length === 1;
    const grab = kind === 'grab', c = u * 2, n = Math.floor(c), p = c - n, lead = arms.length ? arms[one || grab ? 0 : n % 2] : 'R', side = lead === 'R' ? -1 : 1;
    // hauling and grabbing it lies as its clips have it. Everything else is worked out here: how it props itself up after the crash, groans, shakes and dies
    const clip = hauling ? one ? this.moves.one : this.moves.crawl : grab ? this.moves.grab : undefined;
    if (clip) clip.at(hauling && one ? p : u, side > 0 && (one || grab), out); else this.prop(o, ago, aux, one, dead, then, out);
    for (let i = 0; i < 2; i++) {
      const k = i ? 'L' : 'R', s = i ? 1 : -1, mine = k === lead, to = ARM + i * ARM_SIZE; let x = s * OUT, y = FIST, z = REST;
      const put = (from: Float32Array, x: number, y: number, z: number, m = 1) => { const sn = Math.sin(from[3]), cs = Math.cos(from[3]), X = from[0] + (x * cs + z * sn) * S, Y = from[1] + y * S, Z = from[2] + (z * cs - x * sn) * S; out[to] = lerp(out[to], X, m); out[to + 1] = lerp(out[to + 1], Y, m); out[to + 2] = lerp(out[to + 2], Z, m); };
      if (hauling) {
        // the fist it leans on stays where it was put down until its own turn comes round, or where it lay when it set off
        const plant = (cycles: number, m = 1) => { for (let j = 0; j < cycles; j++) { then(ago + (p + j) * HAUL + 3, past); if (!isHaul(past[4])) { then(ago + (p + j) * HAUL, past); return put(past, s * OUT, FIST, REST, m); } } then(ago + (p + cycles) * HAUL, past); put(past, s * OUT, FIST, AHEAD, m); };
        if (!mine) plant(1); else if (p >= PLANT) plant(0);
        else { // the way it swings is the clip's, from where the fist was to where it will be
          clip!.at(one ? 0 : n / 2, one && side > 0, FROM); clip!.at((n + PLANT) / (one ? 1 : 2) - (one ? n : 0), one && side > 0, TO); const [cx, cy, cz] = out.subarray(to, to + 3), k = T.MathUtils.clamp((cz - FROM[to + 2]) / (TO[to + 2] - FROM[to + 2]), 0, 1), wide = (cx - lerp(FROM[to], TO[to], k)) * S;
          plant(one ? 1 : 2); plant(0, k); out[to] += wide * Math.cos(now[3]); out[to + 1] += (cy - lerp(FROM[to + 1], TO[to + 1], k)) * S; out[to + 2] -= wide * Math.sin(now[3]);
        }
        continue;
      }
      if (grab && mine) { grasp(u, G0); G0.y += .26 * smooth(u, .08, .32) * (1 - smooth(u, CONTACT.grab, .66)); /* with its thumb up the open hand hangs lower than a fist */ if (u > .42 && u < .84) this.hold(o, ago, u, s); P2.fromArray(out, to + 3).slerp(held(u, s, HELD), ready(u)).toArray(out, to + 3); x = s * G0.x / S; y = G0.y / S; z = G0.z / S; }
      // down on its front it gropes for a hold before it hauls: one hand comes up and slaps back where it lay
      if (kind === 'crash' && fell < 0 && (mine || one)) y += .4 * Math.sin(Math.PI * T.MathUtils.clamp((u - .6) / .2, 0, 1));
      put(now, lerp(x, s * 1.78, dead), lerp(y, .2, dead), lerp(z, .95, dead));
    }
  }
  /** Down on the ground and neither hauling nor grabbing. */
  private prop(o: Broken, ago: number, aux: number, one: boolean, dead: number, then: (ago: number, to: Float32Array) => void, out: Float32Array) {
    const kind = act(aux), u = part(aux), groan = kind === 'crash' ? smooth(u, .48, .64) * (1 - smooth(u, .78, .94)) * (1 - dead) : 0, shake = kind === 'stagger' ? Math.sin(u * 26) * (1 - u) * .12 : 0;
    // propped on its fists, chest and face clear of the ground: it heaves itself up after the crash, and dying it sinks from wherever it had got to
    if (o.fell !== undefined && o.fell * HZ >= ago) then(o.fell * HZ + 1, past); const last = o.fell !== undefined && o.fell * HZ >= ago && act(past[4]) ? past[4] : aux, prop = .2 * (1 - dead) * (act(last) === 'crash' ? .5 + .5 * smooth(part(last), .5, .8) : 1);
    const tilt = (one ? 1.27 : 1.17) - prop - .22 * groan + .05 * dead, nod = -.5 * prop + .1 * groan * Math.sin(u * 34), loll = .42 * dead, drawn = .6 * groan, set = (i: number, x: number, y = 0, z = 0) => Q.setFromEuler(E.set(x, y, z, 'YXZ')).toArray(out, i);
    out[0] = shake * .3; out[1] = .27; out[2] = -.62 + .5 * prop - .16 * groan;
    set(3, tilt * .8, 0, shake * -.4); set(7, tilt * .22, 0, shake); set(11, -tilt * .78 + nod, loll, -shake * .6 + loll * .6);
    // what is left of the legs trails after it
    for (const [i, s] of [[15, 1], [27, -1]]) { set(i, 1.42 - tilt * .8 - 1.15 * drawn, s * (.1 + .3 * drawn), s * (.08 + .5 * drawn)); set(i + 4, .12 + .85 * drawn); set(i + 8, .85); }
    // slack, the elbows give way outward and the arms lie down beside it
    for (const [i, s] of [[ARM, -1], [ARM + ARM_SIZE, 1]]) { set(i + 3, .25); out[i + 7] = s * lerp(.75, 1, dead); out[i + 8] = lerp(.8, -.55, dead); out[i + 9] = lerp(-.6, -.5, dead); }
  }
  /** Moves the wrist in G0 to the one it has hold of, if there is one. */
  private hold(o: Broken, ago: number, u: number, s: number) {
    const near = (v: T.Vector3) => { const x = v.x - now[0], z = v.z - now[2], sn = Math.sin(now[3]), cs = Math.cos(now[3]); return v.set(s * (x * cs - z * sn), v.y - now[1], x * sn + z * cs); };
    if (!o.prey?.(ago, u, H2)) return; near(H2); H1.copy(H2); if (u > CONTACT.grab && !(o.prey(ago + (u - CONTACT.grab) * ACT.grab, CONTACT.grab, H1) && near(H1))) return;
    clasp(u, G0, H1, H2);
  }
  /** Flat out, hauled along by the fists. */
  private crawl(o: Broken, gone: (l: Limb) => boolean, w: number) {
    this.crawlAt(o, 0, SET); const sunk = this.root.position.y - now[1], dead = o.fell === undefined ? 0 : smooth(o.fell, 0, .7) ** 2;
    // A new act starts from its own first pose. What that changes at once is carried over and fades, found again from the recording each time, so a jump in the replay shows the same.
    const arms = (ago: number) => o.off.reduce((n, l) => n + +(l.part.startsWith('arm') && l.age * HZ >= ago - .01), 0);
    if (o.past?.(0, past)) for (let t = Math.ceil(o.tick) - 1, last = 0, aux = past[4]; o.tick - t < EASE + 1; t--) {
      const ago = o.tick - t; if (!o.past(ago, past)) break; const was = past[4];
      if (code(was) !== code(aux) || (!isHaul(aux) && was > aux + .02) || arms(ago) !== arms(last)) {
        const left = 1 - smooth(Math.max(0, ago - .5) / EASE, 0, 1); this.crawlAt(o, ago, WAS); this.crawlAt(o, last, IS); carry(SET, WAS, IS, left);
      }
      last = ago; aux = was;
    }
    this.b.Pelvis.position.lerp(V.fromArray(SET), w); POSED.forEach((n, i) => { if (i > 2 && gone(`leg${n[0] as 'L' | 'R'}`)) return; Q.fromArray(SET, 3 + i * 4); if (!i) Q.premultiply(Q2.setFromAxisAngle(X, Math.sin(o.seconds * 1.7) * .012 * (1 - dead))); this.b[n].quaternion.slerp(Q, w); }); // it breathes
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const k = i ? 'L' : 'R', at = ARM + i * ARM_SIZE; if (gone(`arm${k}`)) continue;
      this.reach(`${k}Upper`, `${k}Elbow`, `${k}Fist`, P.set(SET[at], SET[at + 1] + sunk, SET[at + 2]), W0.fromArray(SET, at + 7).applyQuaternion(this.root.quaternion), w); this.face(`${k}Fist`, w, P2.fromArray(SET, at + 3));
    }
  }
  dispose() { this.glow?.dispose(); }
}
const HELD = new T.Quaternion(), G0 = new T.Vector3(), H0 = new T.Vector3(), H1 = new T.Vector3(), H2 = new T.Vector3(), H3 = new T.Vector3(), FL = new T.Vector3(), FR = new T.Vector3(), U0 = new T.Vector3(), W0 = new T.Vector3(), P2 = new T.Quaternion(), SOLES = [new T.Quaternion(), new T.Quaternion()], TURNED = [new T.Quaternion(), new T.Quaternion()], STILL = [new T.Vector3(), new T.Vector3()], X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);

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
const stubs = new Map<Piece, T.Mesh>();
export function stump(l: Piece) {
  let g = stubs.get(l); if (!g) { const s = l.endsWith('L') ? 1 : -1, arm = l.startsWith('arm'); stubs.set(l, g = l === 'head' ? rubble(.24, V.set(0, 1, .3), 11) : rubble(arm ? .31 : .3, arm ? V.set(s, .1, 0) : V.set(s * .35, -1, 0), LIMBS.indexOf(l) + 3)); }
  return g.clone();
}

/** The very triangles of one limb, cut from the golem's own body and still in its place. */
function cut(body: T.BufferGeometry, bones: T.Bone[], bind: T.Matrix4, l: Piece) {
  const mine = new Set<number>(), root = bones.find(b => b.name === ROOT[l])!; root.traverse(o => { const i = bones.indexOf(o as T.Bone); if (i >= 0) mine.add(i); });
  const ix = body.attributes.skinIndex, w = body.attributes.skinWeight, names = ['position', 'normal', 'uv', 'color'], out = new T.BufferGeometry(), keep: number[] = [];
  const on = (i: number) => { let n = 0; for (let k = 0; k < 4; k++) if (mine.has(ix.getComponent(i, k))) n += w.getComponent(i, k); return n > .5; };
  for (const g of body.groups) { const from = keep.length; for (let i = g.start; i < g.start + g.count; i += 3) if (on(i) && on(i + 1) && on(i + 2)) keep.push(i, i + 1, i + 2); out.addGroup(from, keep.length - from, g.materialIndex); }
  for (const name of names) { const a = body.attributes[name], b = new Float32Array(keep.length * a.itemSize); keep.forEach((i, j) => { for (let k = 0; k < a.itemSize; k++) b[j * a.itemSize + k] = a.getComponent(i, k); }); out.setAttribute(name, new T.BufferAttribute(b, a.itemSize)); }
  return out.applyMatrix4(bind);
}
/** The bolt that broke an arm off stays in it: which body that is, and how it lies in the limb, or nothing. */
const found = new WeakMap<Wound, BodyMeta | null>(), KEEN = [.05, 1.3, .05] as const;
export function lodged(r: Recording, wounds: readonly Wound[] | undefined, l: Limb, tick: number): { bolt: BodyMeta; yaw: number } | undefined {
  const w = wounds?.find(w => w.off && w.part === l); if (!w || w.how !== 'bolt' || w.tick > tick) return;
  let b = found.get(w); if (b === undefined) found.set(w, b = r.bodies.findLast(b => b?.kind === 'bolt' && b.parent === w.by && b.born <= w.tick) ?? null); // the last one that engine had loosed
  return b ? { bolt: b, yaw: w.yaw } : undefined;
}
/** One limb lying in the yard. The middle of its body is the middle of the limb as it hung. */
export class Severed {
  readonly root = new T.Group(); private mats: T.MeshStandardMaterial[]; private glow: T.MeshStandardMaterial; private rest = new T.Matrix4(); private part?: Piece; private mesh = new T.Mesh(); private end?: T.Mesh; private end0?: T.MeshStandardMaterial;
  private kit: { levels: T.BufferGeometry[]; mats: T.MeshStandardMaterial[]; skeleton: T.Skeleton; bind: T.Matrix4; limbs: Map<Piece, T.BufferGeometry>; joints: Map<Piece, T.Vector3> };
  constructor(kit: Severed['kit'], dress: (m: T.MeshStandardMaterial[], power: { value: number }) => void) {
    this.kit = kit; this.mats = kit.mats.map(m => m.clone()); this.glow = this.mats[1]; dress(this.mats, this.power); this.root.matrixAutoUpdate = false; this.root.add(this.mesh); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.raycast = () => {}; this.mesh.material = this.mats;
  }
  private power = { value: 1 };
  draw(l: Piece, at: T.Vector3, q: T.Quaternion, seconds: number, from: T.Matrix4 | undefined, ghost: number, mark: number) {
    if (this.part !== l) {
      this.part = l; let g = this.kit.limbs.get(l); if (!g) this.kit.limbs.set(l, g = cut(this.kit.levels[0], this.kit.skeleton.bones, this.kit.bind, l)); this.mesh.geometry = g;
      if (this.end) this.root.remove(this.end); const s = l.endsWith('L') ? 1 : -1, arm = l.startsWith('arm'), h = HANGS[l === 'head' ? l : arm ? 'arm' : 'leg'];
      this.root.add(this.end = rubble(arm ? .27 : .25, l === 'head' ? V.set(0, -1, -.4) : V.set(-s, arm ? .5 : 2, 0), LIMBS.indexOf(l as Limb) + 9)); this.end.position.copy(this.kit.joints.get(l)!).lerp(V.set(s * h[0] / S, h[1] / S, h[2] / S), .22);
      this.end0?.dispose(); this.end.material = this.end0 = hotStone();
      this.rest.makeRotationZ(-s * h[3]).scale(V.set(S, S, S)).multiply(M.makeTranslation(-s * h[0] / S, -h[1] / S, -h[2] / S));
    }
    const w = from ? smooth(seconds, 0, .13) : 1; FL.copy(at); Q.copy(q);
    // it leaves the shoulder from exactly where the arm was
    if (w < 1) { M.copy(this.rest).invert().premultiply(from!).decompose(FL, Q, V); FL.lerp(at, w); Q.slerp(q, w); }
    this.root.matrix.compose(FL, Q, V.set(1, 1, 1)).multiply(this.rest);
    this.root.matrixWorldNeedsUpdate = true;
    const dim = (1 - smooth(seconds, .3, 3.4)) * (.55 + .45 * Math.sin(seconds * 37) * Math.sin(seconds * 15.7)); // the light goes out of it by fits and starts
    this.power.value = dim; this.glow.emissiveIntensity = 1.35 * Math.max(0, dim); this.end0!.emissiveIntensity = 1.6 * Math.max(0, dim);
    for (const [i, k] of this.mats.entries()) { if (i !== 1) k.emissive.setHex(mark); k.opacity = 1 - ghost; if (k.transparent !== ghost > 0) { k.transparent = ghost > 0; k.needsUpdate = true; } }
  }
  /** Where a bolt sticks in it that came flying at `yaw` from the way the golem faced: through the thick of the upper arm, its point out of the far side. */
  stuck(yaw: number, out: T.Matrix4) {
    const s = this.part!.endsWith('L') ? 1 : -1, way = D.set(Math.sin(yaw), -.12, Math.cos(yaw)).normalize(); V.copy(this.kit.joints.get(this.part!)!).add(W.set(s * .2, -.08, 0)).addScaledVector(way, -.12);
    return out.multiplyMatrices(this.root.matrix, M.compose(V, Q.setFromUnitVectors(UP, way), W.set(KEEN[0] / S, KEEN[1] / S, KEEN[2] / S)));
  }
  dispose() { for (const m of this.mats) m.dispose(); this.end0?.dispose(); }
}
/** Which limb a recorded body is, if it is one. */
export const limbOf = (id: string) => PIECES.find(l => id.startsWith(`limb-${l}-`));
export const jointOf = (skeleton: T.Skeleton, l: Piece) => new T.Vector3().setFromMatrixPosition(skeleton.bones.find(b => b.name === ROOT[l])!.matrixWorld);
