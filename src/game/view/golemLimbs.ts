// What a golem looks like once siege engines have broken pieces off it: the lean of a one armed walk,
// the crawl on its fists, the blows it has left, the stumps, and the limbs lying in the yard.
// Everything comes from the recording clock and where the golem was, so rewinding works.
import * as T from 'three';
import { ACT, CONTACT, CRAWL, GOLEM_POSE, HANGS, HAUL, PLANT, type Act } from '../../sim/golem.ts';
import { LIMBS, type Limb, type Wound } from '../../sim/wounds.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import type { Recording } from '../recording.ts';
import { hash } from '../../sim/math.ts';
import { HZ } from '../../sim/tune.ts';

/** A limb that is gone, and for how many seconds. */
export interface Loss { part: Limb; age: number }
const ACTS = new Map((Object.keys(ACT) as Act[]).map(a => [GOLEM_POSE[a], a])), code = (aux: number) => Math.floor(aux + 1e-3);
/** The act a recorded pose stands for, and how far through it is. */
export const act = (aux: number) => ACTS.get(code(aux)), part = (aux: number) => Math.max(0, aux - code(aux));
export const isHaul = (aux: number) => code(aux) === CRAWL;
/** Writes how the golem was that many ticks ago: x, floor, z, yaw and pose. */
export type Past = (ago: number, out: Float32Array) => boolean;
/** Writes the middle of the trunk of the one it grabs at, that many ticks ago and so far through the act. */
export type Prey = (ago: number, u: number, out: T.Vector3) => boolean;
export interface Broken { off: readonly Loss[]; aux: number; walked: number; seconds: number; fell?: number; past?: Past; prey?: Prey; tick: number }

const smooth = T.MathUtils.smoothstep, lerp = T.MathUtils.lerp, S = 1.65;
const ROOT: Record<Limb, Name> = { armL: 'LUpper', armR: 'RUpper', legL: 'LHip', legR: 'RHip' };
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
const OUT = 1.12, FIST = .42, REST = 1.08, AHEAD = 1.32;

const V = new T.Vector3(), W = new T.Vector3(), U = new T.Vector3(), D = new T.Vector3(), P = new T.Vector3(), E = new T.Euler(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), past = new Float32Array(5), now = new Float32Array(5);
/** How far through reeling from a lost arm the foot that catches it is down behind it. The step is heard then too, see recording.ts. */
export const CATCH = .13;
/** The act has let go of him by here. */
export const FLUNG = .75;
/** One arm grabs and throws while the other stands planted. Where its fist is, in metres: how far along the act, how far out to its own side, how high, how far ahead. It is drawn back wide, comes round behind him, lifts him out and back to its own side of its face, whips him up, across and away, lets go at arm's length, reaches on after him the same way, and only then comes down where it started. */
const GRASP = [[0, 1.85, .5, 1.78], [.12, 2.1, 1.1, 1.7], [.34, 2.15, 2.6, 1.3], [.46, 1.75, 1.6, 2.15], [CONTACT.grab, .5, .95, 2.72], [.62, .82, 1.15, 2.6], [.66, .95, 1.28, 2.43], [.7, .66, 1.45, 2.45], [FLUNG, .1, 1.8, 2.8], [.8, -.72, 2.1, 3.15], [.86, -.4, 1.95, 2.85], [.96, 1.85, .5, 1.78], [1, 1.85, .5, 1.78]] as const;
/** Where that fist is at one moment of the act, in one curve through all of it. */
export function grasp(u: number, out: T.Vector3) {
  let i = 1; while (i < GRASP.length - 1 && u > GRASP[i][0]) i++; const a = GRASP[i - 1], b = GRASP[i], c = GRASP[Math.max(0, i - 2)], d = GRASP[Math.min(GRASP.length - 1, i + 1)], w = b[0] - a[0], s = T.MathUtils.clamp((u - a[0]) / w, 0, 1), s2 = s * s, s3 = s2 * s;
  const at = (k: 1 | 2 | 3) => { const m = b[0] === .96 ? k === 2 ? -30 : 0 : (d[k] - a[k]) / (d[0] - a[0]), n = a[0] === .96 || !a[0] ? 0 : (b[k] - c[k]) / (b[0] - c[0]); return (2 * s3 - 3 * s2 + 1) * a[k] + (s3 - 2 * s2 + s) * w * n + (3 * s2 - 2 * s3) * b[k] + (s3 - s2) * w * m; }; // it falls the last stretch and stops dead
  return out.set(at(1), at(2), at(3));
}
/** Half the width and half the depth of the fist, and how much of him lies inside that: together the stone just presses into his coat. */
const PALM = [.34, .3, .13] as const;
/** Lays the fist against whoever it has caught: it meets him from the side, closes round behind him, and has him before it again as it throws. `at` is where the act alone would take the fist, `was` and `to` are him at the touch and now, from between the golem's feet. He is let go as soon as he is not carried along. */
function clasp(u: number, at: T.Vector3, was: T.Vector3, to: T.Vector3, first: T.Vector3) {
  const behind = 1.15 * smooth(u, CONTACT.grab, CONTACT.grab + .07) * (1 - smooth(u, .62, .71)), nx = Math.cos(behind), nz = Math.sin(behind) + .12, d = Math.hypot(PALM[0] * nx, PALM[1] * nz) + PALM[2] - .1 * smooth(u, .66, .7);
  const lost = u < CONTACT.grab ? 0 : H0.copy(to).sub(at).sub(was).add(first).length(), w = smooth(u, .42, CONTACT.grab - .015) * (1 - smooth(lost, .6, 1.2)) * (1 - smooth(u, FLUNG, FLUNG + .06));
  return at.lerp(H0.set(to.x + d * nx, to.y + .26, to.z + d * nz), w);
}
/** Ticks in which whatever a new act changes at once is eased in. */
const EASE = 20;
/** What the crawl sets: pitch, swing and roll of the body, how far the hips are moved, the head's own pitch and roll, the drag on the legs, the tilt of each fist, where the right and the left fist are in the world, and how far the leg it has left is drawn up. */
const SETS = 18, SET = new Float32Array(SETS), WAS = new Float32Array(SETS), IS = new Float32Array(SETS);

/** The bones of one golem, bent after its clips have been applied. */
export class Bent {
  private b = {} as Record<Name, T.Bone>;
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
    for (const l of LIMBS) this.b[ROOT[l]].scale.setScalar(1); // what the last picture hid must not be measured in this one
    if (o.off.length) {
      this.keep();
      if (low < 1) { this.stand(o, gone, 1 - low); if (legless(o.off, o.fell)) this.drop(o, gone); }
      if (low > 0) this.crawl(o, gone, low);
      if (legless(o.off, o.fell) && low < 1) this.land(o, gone, low);
      this.root.updateMatrixWorld(true);
    }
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
    const L = gone('armL'), R = gone('armR'), u = part(o.aux), kind = act(o.aux); if (!L && !R) return;
    const to = L === R ? 0 : L ? 1 : -1, on = w * smooth(age(o, false), .1, 1.3), step = o.walked / (2.24 * S) * Math.PI * 2;
    // Without the weight on that side the body goes over it at every other step, and it is slow to come back.
    const lurch = Math.sin(step + (to > 0 ? 0 : Math.PI)), go = (o.fell !== undefined ? 0 : kind === 'torn' ? smooth(u, .6, .95) : kind ? 0 : 1) * Math.min(1, o.walked / S);
    // It limps: it drops onto one side, and the arm it has left swings wide to make up for the other.
    if (to) { this.b.Pelvis.position.y -= on * go * .12 * Math.max(0, lurch); this.add('Pelvis', 0, 0, on * go * -to * .1 * lurch); this.add(to > 0 ? 'RUpper' : 'LUpper', on * go * .3 * Math.sin(step), 0, on * -to * .16); }
    this.add('Ribcage', on * (to ? .07 : .15 + .03 * go * Math.sin(step * 2)), on * -to * .13, on * (to ? -to * (.27 + go * .17 * lurch) : go * .07 * Math.sin(step)));
    this.add('Brow', on * -.05, on * to * .1, on * to * .1);
    if (kind === 'torn') { // the blow spins it round after the arm, and it hangs there before it finds its feet
      const last = o.off.reduce((a, b) => b.age < a.age ? b : a), s = last.part.endsWith('L') ? 1 : -1, hit = Math.sin(Math.min(1, u / .145) * Math.PI / 2) * (1 - smooth(u, .42, .95)), sag = smooth(u, .1, .34) * (1 - smooth(u, .55, 1)), give = smooth(u, CATCH - .01, CATCH + .06) * (1 - smooth(u, CATCH + .1, .5)); // the knee takes all of it as the foot lands
      // and the blow drives it back on to that foot at once, and brings the foot up again as it rights itself
      const P1 = this.b.Pelvis, feet = this.feet(), i = s > 0 ? 0 : 1, back = Math.sin(T.MathUtils.clamp((u - .01) / (CATCH - .01), 0, 1) * Math.PI / 2) * (1 - smooth(u, .62, .8)), arc = (from: number, to: number) => Math.sin(Math.PI * T.MathUtils.clamp((u - from) / (to - from), 0, 1)), air = arc(.01, CATCH) + arc(.62, .8);
      P1.position.z -= w * (.2 * hit + .3 * back); P1.position.x -= w * s * .1 * hit; P1.position.y -= w * (.05 * hit + .13 * sag + .27 * give);
      // hit in mid stride it snatches the other foot in under itself first, clear of the ground
      const far = Math.abs(W.copy(feet[1 - i]).applyMatrix4(M.copy(this.root.matrixWorld).invert()).z); feet[1 - i].y += w * .34 * S * smooth(u, 0, .035) * (1 - smooth(u, .46, .6)) * smooth(far, .13, .3);
      // the other foot stands until that one is down, and then takes one heavy step into the stride it walks on with. It is down before the last recorded moment of the act, which can lie up to three ticks short of its end
      const late = smooth(u, .46, .6) * (1 - smooth(u, .8, .95)); if (late || u > .8) { W.set(-s * STOOD[0], STOOD[1], STOOD[2]).applyMatrix4(this.root.matrixWorld); const far = Math.min(1, W.distanceTo(feet[1 - i]) / .5); feet[1 - i].lerp(W, w * late); feet[1 - i].y += w * .24 * S * far * arc(.8, .95); }
      feet[i].add(V.set(s * .2 * back, .4 * air, -.86 * back).multiplyScalar(S * w).applyQuaternion(this.root.quaternion)); this.plant(feet, w);
      this.add('Ribcage', -.2 * hit + .34 * sag, -s * .85 * hit, -s * (.3 * hit + .16 * sag)); this.add('Brow', .1 * sag, s * .4 * hit, 0);
      const flung = w * smooth(u, .06, .32) * (1 - smooth(u, .5, .92)); if (to) { this.add(to > 0 ? 'RUpper' : 'LUpper', -.1 * flung, 0, -to * .15 * flung); this.add(to > 0 ? 'RElbow' : 'LElbow', -1.2 * flung, 0, -to * .2 * flung); } // the arm it has left flies out to the height of the shoulder against the fall, bent at the elbow
      if (to) { // and then drops of its own weight and swings out, whichever way the body still leans
        const k = to > 0 ? 'R' : 'L', t = u - .5, swing = t > 0 ? Math.exp(-t * 6) * Math.sin(t * 20) : 0, down = w * T.MathUtils.clamp((u - .26) / .24, 0, 1) ** 2 * (1 - smooth(u, .72, 1)); this.root.updateMatrixWorld(true);
        this.reach(`${k}Upper`, `${k}Elbow`, `${k}Fist`, P.set(-to * (.56 - .14 * swing), -.9, .1 + .22 * swing).multiplyScalar(S).applyQuaternion(this.root.quaternion).add(V.setFromMatrixPosition(this.b[`${k}Upper`].matrixWorld)), W0.set(-to * .7, 0, -.7).applyQuaternion(this.root.quaternion), down);
      }
    }
    if (kind !== 'stamp' && kind !== 'barge') return;
    const at = CONTACT[kind], up = smooth(u, .05, at - .16), down = T.MathUtils.clamp((u - at + .16) / .16, 0, 1) ** 2.4, back = 1 - smooth(u, at + .16, .98), P0 = this.b.Pelvis, feet = this.feet();
    if (kind === 'stamp') { // weight onto one leg, the knee comes up, and the whole of it drops on the other foot
      const lift = up * (1 - down), sink = down * back; P0.position.x += w * .2 * (up * .9 * (1 - down) + 0); P0.position.y -= w * (.05 * up * (1 - down) + .17 * sink); P0.position.z += w * .12 * sink;
      this.add('Ribcage', w * (-.12 * lift + .34 * sink), 0, w * -.16 * lift);
      feet[1].add(V.set(.1 * up * back, .62 * lift, .42 * up * back).multiplyScalar(S * w).applyQuaternion(this.root.quaternion));
    } else { // winds the shoulder back, then throws its whole body behind it
      const wind = up * (1 - down), drive = down * back; P0.position.z += w * (-.2 * wind + .42 * drive); P0.position.y -= w * (.07 * wind + .16 * drive);
      this.add('Ribcage', w * (-.14 * wind + .5 * drive), w * (-.6 * wind + .75 * drive), w * .12 * drive); this.add('Brow', w * -.3 * drive, w * (.45 * wind - .5 * drive), 0);
    }
    this.plant(feet, w);
  }
  private feet() { this.root.updateMatrixWorld(true); return (['LSole', 'RSole'] as const).map((n, i) => [FL, FR][i].setFromMatrixPosition(this.b[n].matrixWorld)); }
  /** Bends the legs until the feet stand there. */
  private plant(feet: T.Vector3[], w: number, legs: readonly ('L' | 'R')[] = ['L', 'R']) {
    U0.set(0, .15, 1).applyQuaternion(this.root.quaternion);
    for (const k of legs) { this.reach(`${k}Hip`, `${k}Knee`, `${k}Sole`, feet[k === 'L' ? 0 : 1], W0.copy(U0), w); this.level(`${k}Sole`, w); }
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
      const by = k === first ? 42 : 54, w = smooth(t, by - 24, by) ** 1.4, at = FL.setFromMatrixPosition(this.b[`${k}Fist`].matrixWorld), i = k === 'L' ? 14 : 11;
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
    // it rears up on the planted fist to throw the other, then drops its chest and drags
    const up = hauling ? Math.sin(Math.min(1, p / PLANT) * Math.PI) ** 1.4 : 0, pull = hauling && p > PLANT ? Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) : 0;
    // the shoulder of the arm that grabs goes back and up with it, comes round, and the whole back turns after the throw. All that while the chest hangs low over the other fist
    const bell = (a: number, b: number, c: number, d: number) => grab ? smooth(u, a, b) * (1 - smooth(u, c, d)) : 0, wind = bell(.02, .32, .36, .52), hit = bell(.4, .58, .66, .8), cast = bell(.68, .82, .84, .97), heave = bell(CONTACT.grab, .68, .71, .8), busy = bell(.02, .2, .82, .96), thud = grab ? smooth(u, .93, .98) * (1 - dead) : 0,
      groan = kind === 'crash' ? smooth(u, .48, .64) * (1 - smooth(u, .78, .94)) * (1 - dead) : 0, shake = kind === 'stagger' ? Math.sin(u * 26) * (1 - u) * .12 : 0;
    // propped on its fists, chest and face clear of the ground: it heaves itself up after the crash, and dying it sinks from wherever it had got to
    if (fell >= 0) then(o.fell! * HZ + 1, past); const last = fell >= 0 && act(past[4]) ? past[4] : aux, prop = .2 * (1 - dead) * (act(last) === 'crash' ? .5 + .5 * smooth(part(last), .5, .8) : 1);
    out[0] = (one ? 1.27 : 1.17) - prop - .17 * up * (one ? .3 : 1) + .07 * pull - .03 * busy + .05 * hit - .3 * heave + .2 * cast + .1 * thud - .22 * groan + .05 * dead; out[1] = side * (.2 * up - .13 * pull + .62 * wind - .16 * hit + .4 * heave - .32 * cast); out[2] = side * (.13 * up - .05 * pull - .42 * wind + .32 * hit - .34 * heave + .8 * cast) + shake;
    out[3] = side * (-.05 * up - .16 * busy - .18 * heave - .14 * cast) + shake * .3; out[4] = .27 + .035 * pull; out[5] = -.62 + .5 * prop - .05 * up + .06 * pull + .04 * wind + .3 * hit + .24 * cast - .16 * groan; out[6] = -.5 * prop - .2 * busy - .3 * heave + .1 * cast + .12 * thud + .1 * groan * Math.sin(u * 34); out[7] = .42 * dead - side * (.45 * cast + .2 * hit - .15 * wind); out[8] = pull;
    out[17] = hauling ? smooth(p, .04, PLANT) * (1 - smooth(p, PLANT + .04, .92)) : grab ? .55 * wind : .6 * groan; // the knee comes up while the fist reaches, and pushes while it pulls
    for (let i = 0; i < 2; i++) {
      const k = i ? 'L' : 'R', s = i ? 1 : -1, mine = k === lead, to = 11 + i * 3; let x = s * OUT, y = FIST, z = REST; out[9 + i] = mine ? -.5 * up : 0;
      const put = (from: Float32Array, x: number, y: number, z: number, m = 1) => { const sn = Math.sin(from[3]), cs = Math.cos(from[3]), X = from[0] + (x * cs + z * sn) * S, Y = from[1] + y * S, Z = from[2] + (z * cs - x * sn) * S; out[to] = lerp(out[to], X, m); out[to + 1] = lerp(out[to + 1], Y, m); out[to + 2] = lerp(out[to + 2], Z, m); };
      if (hauling) {
        // the fist it leans on stays where it was put down until its own turn comes round, or where it lay when it set off
        const plant = (cycles: number, m = 1) => { for (let j = 0; j < cycles; j++) { then(ago + (p + j) * HAUL + 3, past); if (!isHaul(past[4])) { then(ago + (p + j) * HAUL, past); return put(past, s * OUT, FIST, REST, m); } } then(ago + (p + cycles) * HAUL, past); put(past, s * OUT, FIST, AHEAD, m); };
        if (!mine) plant(1); else if (p >= PLANT) plant(0);
        else { const e = p / PLANT; plant(one ? 1 : 2); plant(0, smooth(e, .06, .96)); out[to + 1] += S * .5 * Math.sin(Math.PI * Math.min(1, e / .97) ** 1.25); }
        continue;
      }
      if (grab && mine) { grasp(u, G0); if (u > .42 && u < .84) this.hold(o, ago, u, s); x = s * G0.x / S; y = G0.y / S; z = G0.z / S; out[9 + i] = -.5 * busy; }
      // down on its front it gropes for a hold before it hauls: one hand comes up and slaps back where it lay
      if (groan && (mine || one)) y += .4 * Math.sin(Math.PI * T.MathUtils.clamp((u - .6) / .2, 0, 1)) * (1 - dead);
      put(now, lerp(x, s * 1.78, dead), lerp(y, .2, dead), lerp(z, .95, dead));
    }
  }
  /** Moves the fist in G0 to the one it has hold of, if there is one. */
  private hold(o: Broken, ago: number, u: number, s: number) {
    const near = (v: T.Vector3) => { const x = v.x - now[0], z = v.z - now[2], sn = Math.sin(now[3]), cs = Math.cos(now[3]); return v.set(s * (x * cs - z * sn), v.y - now[1], x * sn + z * cs); };
    if (!o.prey?.(ago, u, H2)) return; near(H2); H1.copy(H2); if (u > CONTACT.grab && !(o.prey(ago + (u - CONTACT.grab) * ACT.grab, CONTACT.grab, H1) && near(H1))) return;
    clasp(u, G0, H1, H2, grasp(CONTACT.grab, H3));
  }
  /** Flat out, hauled along by the fists. */
  private crawl(o: Broken, gone: (l: Limb) => boolean, w: number) {
    this.crawlAt(o, 0, SET); const sunk = this.root.position.y - now[1], dead = o.fell === undefined ? 0 : smooth(o.fell, 0, .7) ** 2;
    // A new act starts from its own first pose. What that changes at once is carried over and fades, found again from the recording each time, so a jump in the replay shows the same.
    const arms = (ago: number) => o.off.reduce((n, l) => n + +(l.part.startsWith('arm') && l.age * HZ >= ago - .01), 0);
    if (o.past?.(0, past)) for (let t = Math.ceil(o.tick) - 1, last = 0, aux = past[4]; o.tick - t < EASE + 1; t--) {
      const ago = o.tick - t; if (!o.past(ago, past)) break; const was = past[4];
      if (code(was) !== code(aux) || (!isHaul(aux) && was > aux + .02) || arms(ago) !== arms(last)) {
        const left = 1 - smooth(Math.max(0, ago - .5) / EASE, 0, 1); this.crawlAt(o, ago, WAS); this.crawlAt(o, last, IS); for (let i = 0; i < SETS; i++) SET[i] += (WAS[i] - IS[i]) * left;
      }
      last = ago; aux = was;
    }
    const [tilt0, swing, roll, px, py, pz, nod, loll, pull] = SET, drawn = SET[17], tilt = tilt0 + Math.sin(o.seconds * 1.7) * .015 * (1 - dead);
    this.b.Pelvis.position.lerp(V.set(px, py, pz), w);
    this.turn('Pelvis', w, tilt * .8, swing * -.35, roll * -.4); this.turn('Ribcage', w, tilt * .22, swing, roll); this.turn('Brow', w, -tilt * .78 + nod, swing * -.7 + loll, -roll * .6 + loll * .6);
    // what is left of the legs trails after it, scraping
    for (const [k, s] of [['L', 1], ['R', -1]] as const) if (!gone(`leg${k}`)) { this.turn(`${k}Hip`, w, 1.42 - tilt * .8 + .05 * pull - 1.15 * drawn, s * (.1 + .3 * drawn), s * (.08 + .5 * drawn)); this.turn(`${k}Knee`, w, .12 - .2 * pull + .85 * drawn); this.turn(`${k}Sole`, w, .85); }
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const k = i ? 'L' : 'R', s = i ? 1 : -1; if (gone(`arm${k}`)) continue;
      // slack, the elbows give way outward and the arms lie down beside it
      this.reach(`${k}Upper`, `${k}Elbow`, `${k}Fist`, P.set(SET[11 + i * 3], SET[12 + i * 3] + sunk, SET[13 + i * 3]), W0.set(s * lerp(.75, 1, dead), lerp(.8, -.55, dead), lerp(-.6, -.5, dead)).applyQuaternion(this.root.quaternion), w); this.level(`${k}Fist`, w, .25 + SET[9 + i]);
    }
  }
  dispose() { this.glow?.dispose(); }
}
const G0 = new T.Vector3(), H0 = new T.Vector3(), H1 = new T.Vector3(), H2 = new T.Vector3(), H3 = new T.Vector3(), FL = new T.Vector3(), FR = new T.Vector3(), U0 = new T.Vector3(), W0 = new T.Vector3(), P2 = new T.Quaternion(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);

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
/** The bolt that broke an arm off stays in it: which body that is, and how it lies in the limb, or nothing. */
const found = new WeakMap<Wound, BodyMeta | null>(), KEEN = [.05, 1.3, .05] as const;
export function lodged(r: Recording, wounds: readonly Wound[] | undefined, l: Limb, tick: number): { bolt: BodyMeta; yaw: number } | undefined {
  const w = wounds?.find(w => w.off && w.part === l); if (!w || w.how !== 'bolt' || w.tick > tick) return;
  let b = found.get(w); if (b === undefined) found.set(w, b = r.bodies.findLast(b => b?.kind === 'bolt' && b.parent === w.by && b.born <= w.tick) ?? null); // the last one that engine had loosed
  return b ? { bolt: b, yaw: w.yaw } : undefined;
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
export const limbOf = (id: string) => LIMBS.find(l => id.startsWith(`limb-${l}-`));
export const jointOf = (skeleton: T.Skeleton, l: Limb) => new T.Vector3().setFromMatrixPosition(skeleton.bones.find(b => b.name === ROOT[l])!.matrixWorld);
