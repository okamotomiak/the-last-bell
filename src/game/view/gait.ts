// Villagers walk and jog with motion recorded from people. The fitted meshes get a
// finer skeleton at load, and one blended stride is played at the walker's own speed.
import * as T from 'three';
import { JOG, WALK } from './gait-data.ts';

const STEPS = 32, ROW = 89;
const THIGH = .41, SHIN = .333;
export const TOE_Z = .125;
const TOE_Y = -.085; // ball of the foot, from the ankle
export const GAIT_JOINTS = 28;
// Slots 0 to 17 keep their meaning in actors.ts. These follow the chest, wrists and boots unless a stride moves them.
const PELVIS = 18, SPINE1 = 19, SPINE2 = 20, CLAV_R = 21, CLAV_L = 22, NECK = 23, TWIST_R = 24, TWIST_L = 25, TOE_R = 26, TOE_L = 27;
/** Which finer joints ride on an ordinary one when no stride moves them. */
export const RIDERS: Record<number, number[]> = { 0: [PELVIS, SPINE1, SPINE2, CLAV_R, CLAV_L, NECK], 3: [TWIST_R], 7: [TWIST_L], 14: [TOE_R], 15: [TOE_L] };

const home = (slot: number) => slot < 18 ? slot : +Object.keys(RIDERS).find(k => RIDERS[+k].includes(slot))!;

type Skin = Pick<T.BufferGeometry, 'attributes'>;
const ss = T.MathUtils.smoothstep;
/** Share the rigid trunk, forearm and boot weights out over the finer skeleton. The rest pose does not change. */
export function refine(g: Skin, binds: T.Matrix4[]) {
  const { position, _bones: ids, _blend: weights } = g.attributes, p = new T.Vector3(), w = new Map<number, number>();
  const at = (i: number, bind: number) => p.fromBufferAttribute(position as T.BufferAttribute, i).applyMatrix4(binds[bind]);
  const split = (from: number, to: number, share: number) => {
    const v = w.get(from)!;
    if (share <= .01) return;
    w.set(from, v * (1 - share));
    w.set(to, v * share);
  };
  for (let i = 0; i < position.count; i++) {
    w.clear();
    for (let k = 0; k < 4; k++) {
      const v = weights.getComponent(i, k), id = ids.getComponent(i, k);
      if (v > 0) w.set(id, (w.get(id) ?? 0) + v);
    }
    const trunk = w.get(0);
    if (trunk) {
      const { x, y } = at(i, 0), out = Math.abs(x);
      const a = ss(y, .04, .17), b = a * ss(y, .17, .31), c = b * ss(y, .3, .43);
      const neck = c * ss(y, .485, .56) * (1 - ss(out, .09, .15));
      const clav = (c - neck) * ss(out, .055, .17) * ss(y, .33, .45);
      w.delete(0);
      for (const [id, v] of [[PELVIS, 1 - a], [SPINE1, a - b], [SPINE2, b - c], [NECK, neck], [0, c - neck - clav], [x < 0 ? CLAV_R : CLAV_L, clav]])
        if (v > .004) w.set(id, v * trunk);
    }
    if (w.has(3)) split(3, TWIST_R, ss(-at(i, 3).y, .07, .235));
    if (w.has(7)) split(7, TWIST_L, ss(-at(i, 7).y, .07, .235));
    if (w.has(14)) split(14, TOE_R, ss(at(i, 5).z, TOE_Z - .025, TOE_Z + .025));
    if (w.has(15)) split(15, TOE_L, ss(at(i, 9).z, TOE_Z - .025, TOE_Z + .025));
    // A corner holds four joints. Fold the smallest part back into its own family, so every original joint keeps its share.
    while (w.size > 4) {
      const parts = [...w].sort((m, n) => m[1] - n[1]);
      const [id, v] = parts.find(([a]) => parts.some(([b]) => b !== a && home(a) === home(b)))!;
      w.delete(id);
      const kin = parts.findLast(([b]) => b !== id && home(b) === home(id))![0];
      w.set(kin, w.get(kin)! + v);
    }
    const best = [...w].sort((m, n) => n[1] - m[1]), sum = best.reduce((n, m) => n + m[1], 0);
    // Four byte weights that still add up to exactly 255.
    let left = 255;
    for (let k = 3; k >= 0; k--) {
      const v = k ? Math.round(255 * (best[k]?.[1] ?? 0) / sum) : left;
      left -= v;
      ids.setComponent(i, k, best[k]?.[0] ?? 0);
      weights.setComponent(i, k, v / 255);
    }
  }
}

const read = (clip: { data: string }) => {
  const bytes = Uint8Array.from(atob(clip.data), c => c.charCodeAt(0));
  return Float32Array.from(new Int16Array(bytes.buffer), (v, i) => v / (i % ROW < 9 ? 8192 : 32767));
};
const walk = read(WALK), jog = read(JOG);
/** Column of each joint's turn within a row, after root and ankles. */
const Qs = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53,
  haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
type Joint = keyof typeof Qs | 'shR' | 'shL';

/** People lengthen their stride and quicken it together as they speed up. */
const reachAt = (clip: { speed: number }, speed: number, most: number) => T.MathUtils.clamp(Math.sqrt(speed / clip.speed), .45, most);
export const jogging = (speed: number) => ss(speed, 1.55, 1.9);
/** Metres one full stride covers at this speed, for a person of ordinary size. run: 0 walking, 1 jogging. */
export function strideAt(speed: number, run = jogging(speed)) {
  return T.MathUtils.lerp(WALK.stride * reachAt(WALK, speed, 1.1), JOG.stride * reachAt(JOG, speed, 1.03), run);
}

const row = new Float32Array(ROW), other = new Float32Array(ROW);
function sample(clip: Float32Array, phase: number, out: Float32Array) {
  const x = (phase - Math.floor(phase)) * STEPS, i = Math.floor(x) % STEPS, f = x - Math.floor(x);
  mixRows(clip, i * ROW, clip, (i + 1) % STEPS * ROW, f, out);
}
function mixRows(a: Float32Array, i: number, b: Float32Array, j: number, f: number, out: Float32Array) {
  for (let k = 0; k < 9; k++) out[k] = a[i + k] + (b[j + k] - a[i + k]) * f;
  for (let k = 9; k < ROW; k += 4) {
    let dot = 0, len = 0;
    for (let n = 0; n < 4; n++) dot += a[i + k + n] * b[j + k + n];
    const g = dot < 0 ? -f : f;
    for (let n = 0; n < 4; n++) len += (out[k + n] = a[i + k + n] * (1 - f) + b[j + k + n] * g) ** 2;
    len = 1 / Math.sqrt(len);
    for (let n = 0; n < 4; n++) out[k + n] *= len;
  }
}

const Q = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion(), LEAN = new T.Quaternion(), O = new T.Vector3(), S = new T.Vector3(), O2 = new T.Vector3(), S2 = new T.Vector3();
const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), D = new T.Vector3(), M = new T.Matrix4(), M2 = new T.Matrix4(), ANKLE = new T.Matrix4(), INV = new T.Matrix4();
const euler = new T.Euler();
type Bones = { set(slot: number, pose: T.Matrix4, bind: number): void };

export class Gait {
  private w = Object.fromEntries([...Object.keys(Qs), 'shR', 'shL'].map(k => [k, new T.Matrix4()])) as Record<Joint, T.Matrix4>;
  private weight = 0;

  /** Solve every joint in world space. feet: matrix at the soles, scaled to the person. */
  pose(feet: T.Matrix4, phase: number, speed: number, run: number, shoulder: number, pitch: number, roll: number, dip: number, weight: number) {
    this.weight = weight;
    const w = this.w;
    const kw = reachAt(WALK, speed, 1.1), kj = reachAt(JOG, speed, 1.03);
    const stretch = (r: Float32Array, k: number) => { r[5] *= k; r[8] *= k; };
    sample(run < 1 ? walk : jog, phase, row);
    stretch(row, run < 1 ? kw : kj);
    if (run > 0 && run < 1) {
      sample(jog, phase, other);
      stretch(other, kj);
      mixRows(row, 0, other, 0, run, row);
    }
    row[1] -= dip;
    LEAN.setFromEuler(euler.set(pitch, 0, roll));
    const turn = (s: keyof typeof Qs) => Q.fromArray(row, Qs[s]);
    const joint = (s: Joint, x: number, y: number, z: number) => w[s].compose(O.set(x, y, z), Q, S.setScalar(1));
    // Local to the feet first. Lower the hips when a long stride would overreach the leg.
    let drop = 0;
    turn('pelvis');
    for (const side of [-1, 1]) {
      const a = side < 0 ? 3 : 6;
      O.set(side * .105, .01, 0).applyQuaternion(Q);
      const flat = Math.hypot(row[a] - row[0] - O.x, row[a + 2] - row[2] - O.z);
      drop = Math.min(drop, row[a + 1] + Math.sqrt(Math.max(.01, ((THIGH + SHIN) * .999) ** 2 - flat * flat)) - row[1] - O.y);
    }
    joint('pelvis', row[0], row[1] + drop, row[2]);
    const child = (s: keyof typeof Qs, parent: Joint, x: number, y: number, z: number, lean = true, clear?: T.Quaternion) => {
      O.set(x, y, z).applyMatrix4(w[parent]);
      turn(s);
      if (clear) Q.premultiply(clear);
      if (lean) Q.premultiply(LEAN);
      w[s].compose(O, Q, S.setScalar(1));
    };
    child('spine1', 'pelvis', 0, .1, 0);
    child('spine2', 'spine1', 0, .14, 0);
    child('chest', 'spine2', 0, .13, 0);
    child('neck', 'chest', 0, .13, 0);
    child('head', 'neck', 0, .08, .01);
    for (const r of [true, false]) {
      const side = r ? -1 : 1, clav = r ? 'clavR' : 'clavL', ua = r ? 'uaR' : 'uaL', fa = r ? 'faR' : 'faL', ha = r ? 'haR' : 'haL';
      child(clav, 'chest', side * .035, .08, .01);
      // The performers wore no belt. Hold the elbows out and turn the fists off the pouch.
      const slim = shoulder < .2 ? .07 : 0;
      child(ua, clav, side * (shoulder - .035), .03, -.01, true, Q3.setFromEuler(euler.set(0, 0, side * (.05 + .05 * run + slim))));
      Q3.setFromEuler(euler.set(0, side * (.05 + .3 * run + slim), 0));
      child(fa, ua, 0, -.27, 0, true, Q3);
      child(ha, fa, 0, -.255, 0, true, Q3);
      const th = r ? 'thR' : 'thL', sh = r ? 'shR' : 'shL', ft = r ? 'ftR' : 'ftL', to = r ? 'toR' : 'toL', a = r ? 3 : 6;
      // Two-bone solve to the held ankle, in the bend plane of the recorded thigh.
      O2.set(side * .105, .01, 0).applyMatrix4(w.pelvis);
      D.fromArray(row, a).sub(O2);
      const len = Math.min(D.length(), (THIGH + SHIN) * .9999), hip = Math.acos((THIGH * THIGH + len * len - SHIN * SHIN) / (2 * THIGH * len));
      const knee = Math.PI - Math.acos((THIGH * THIGH + SHIN * SHIN - len * len) / (2 * THIGH * SHIN));
      Y.copy(D).normalize().negate();
      X.set(1, 0, 0).applyQuaternion(turn(th));
      X.addScaledVector(Y, -X.dot(Y)).normalize();
      Z.crossVectors(X, Y);
      Q.setFromRotationMatrix(M.makeBasis(X, Y, Z)).multiply(Q2.setFromAxisAngle(D.set(1, 0, 0), -hip));
      w[th].compose(O2, Q, S.setScalar(1));
      Q.multiply(Q2.setFromAxisAngle(D.set(1, 0, 0), knee));
      O.set(0, -THIGH, 0).applyMatrix4(w[th]);
      w[sh].compose(O, Q, S);
      child(ft, sh, 0, -SHIN, 0, false);
      child(to, ft, 0, TOE_Y, TOE_Z, false);
    }
    for (const s in w) w[s as Joint].premultiply(feet);
  }
  /** Ease a joint the ordinary pose has just placed toward the stride. */
  ease(m: T.Matrix4, s: Joint) {
    if (this.weight > .999) { m.copy(this.w[s]); return; }
    m.decompose(O, Q, S);
    this.w[s].decompose(O2, Q2, S2);
    m.compose(O.lerp(O2, this.weight), Q.slerp(Q2, this.weight), S);
  }
  /** Ease a joint relative to the one it hangs from, which has eased already. From the world it would move twice,
      and two arms can face opposite ways. from: the parent as drawn. */
  hang(m: T.Matrix4, s: Joint, from: T.Matrix4, parent: Joint) {
    if (this.weight > .999) { m.copy(this.w[s]); return; }
    m.premultiply(INV.copy(from).invert()).decompose(O, Q, S);
    INV.copy(this.w[parent]);
    if (parent === 'chest') INV.multiply(M.makeTranslation(0, -.37, 0)); // the drawn trunk is measured from the hips
    INV.invert().multiply(this.w[s]).decompose(O2, Q2, S2);
    m.compose(O.lerp(O2, this.weight), Q.slerp(Q2, this.weight), S).premultiply(from);
  }
  private readonly torso = new T.Matrix4();
  /** The trunk of the ordinary pose is one piece measured from the hips, so every part eases from that same matrix. */
  trunk(actor: Bones, pv: T.Matrix4) {
    this.torso.copy(pv);
    const part = (slot: number, s: Joint, x: number, y: number, z: number, out: T.Matrix4) => {
      M2.copy(this.w[s]);
      this.w[s].multiply(M.makeTranslation(-x, -y, -z));
      this.ease(out.copy(this.torso), s);
      this.w[s].copy(M2);
      actor.set(slot, out, 0);
    };
    part(PELVIS, 'pelvis', 0, 0, 0, pv);
    part(SPINE1, 'spine1', 0, .1, 0, pv);
    part(SPINE2, 'spine2', 0, .24, 0, pv);
    part(CLAV_R, 'clavR', -.035, .45, .01, pv);
    part(CLAV_L, 'clavL', .035, .45, .01, pv);
    part(NECK, 'neck', 0, .5, 0, pv);
    part(0, 'chest', 0, .37, 0, pv);
  }
  /** The eased boot, as the one-piece boot of actors.ts would hold it, in two parts that bend at the ball of the foot. */
  readonly heel = new T.Matrix4();
  readonly toe = new T.Matrix4();
  sole(right: boolean, foot: T.Matrix4, shin: T.Matrix4) {
    ANKLE.copy(foot).multiply(M.makeTranslation(0, -SHIN, 0));
    // The ordinary boot is one piece, so its toes start straight.
    this.hang(ANKLE, right ? 'ftR' : 'ftL', shin, right ? 'shR' : 'shL');
    this.toe.copy(ANKLE).multiply(M.makeTranslation(0, TOE_Y, TOE_Z));
    this.hang(this.toe, right ? 'toR' : 'toL', ANKLE, right ? 'ftR' : 'ftL');
    this.toe.multiply(M.makeTranslation(0, SHIN - TOE_Y, -TOE_Z));
    this.heel.copy(ANKLE).multiply(M.makeTranslation(0, SHIN, 0));
  }
  /** Move the whole stride along the body's own upright. */
  lift(feet: T.Matrix4, height: number) {
    O.setFromMatrixColumn(feet, 1).multiplyScalar(height);
    M.makeTranslation(O.x, O.y, O.z);
    for (const s in this.w) this.w[s as Joint].premultiply(M);
  }
  boot(actor: Bones, right: boolean, foot: T.Matrix4, shin: T.Matrix4) {
    this.sole(right, foot, shin);
    actor.set(right ? 14 : 15, this.heel, right ? 5 : 9);
    actor.set(right ? TOE_R : TOE_L, this.toe, right ? 5 : 9);
  }
  /** The lower half of the forearm turns with the wrist. */
  wrist(actor: Bones, right: boolean, fore: T.Matrix4, hand: T.Matrix4) {
    fore.decompose(O, Q, S);
    hand.decompose(O2, Q2, S2);
    Q2.premultiply(LEAN.copy(Q).invert());
    Q2.set(0, Q2.y, 0, Q2.w).normalize();
    actor.set(right ? TWIST_R : TWIST_L, M.compose(O, Q.multiply(Q2), S), right ? 3 : 7);
  }
}
