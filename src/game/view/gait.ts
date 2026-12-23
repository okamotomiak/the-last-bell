// People walk, jog and limp with motion recorded from people. The fitted meshes get a finer skeleton at load,
// and one blended stride is played at the walker's own speed, in the manner of whoever it is.
import * as T from 'three';
import * as TAKES from './gait-data.ts';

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
/** Share the rigid trunk, forearm and boot weights out over the finer skeleton. The rest pose does not change.
    plate: a breastplate. It turns as one piece above the belt, where a tunic bends all the way up. */
export function refine(g: Skin, binds: T.Matrix4[], plate = false) {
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
      const a = ss(y, .04, .17), b = a * (plate ? ss(y, .08, .2) : ss(y, .17, .31)), c = b * (plate ? ss(y, .12, .24) : ss(y, .3, .43));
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
/** Column of each joint's turn within a row, after root and ankles. */
const Qs = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53,
  haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
type Joint = keyof typeof Qs | 'shR' | 'shL';

type Take = 'walk' | 'jog' | 'march' | 'heavy' | 'shamble' | 'limp' | 'hurt';
interface Clip { stride: number; speed: number; /** how far its steps may be drawn out */ most: number; data: Float32Array; /** how firmly each boot stands at each step, right then left */ down: Float32Array }
function clip(name: Take, most: number): Clip {
  const { stride, speed } = TAKES[name.toUpperCase() as Uppercase<Take>], data = read(TAKES[name.toUpperCase() as Uppercase<Take>]), down = new Float32Array(STEPS * 2), soft = name === 'jog' ? 1 : 2;
  for (let s = 0; s < 2; s++) {
    // The ball of the foot: it stays put from the moment the boot is flat until the toes leave.
    const ball = Array.from({ length: STEPS }, (_, i) => new T.Vector3(0, TOE_Y, TOE_Z).applyQuaternion(new T.Quaternion().fromArray(data, i * ROW + (s ? Qs.ftL : Qs.ftR))).add(new T.Vector3().fromArray(data, i * ROW + 3 + s * 3)));
    const y = (i: number) => ball[(i + STEPS) % STEPS].y, z = (i: number) => ball[(i + STEPS) % STEPS].z;
    const floor = Math.min(...Array.from({ length: STEPS }, (_, i) => y(i)));
    // What stands goes back under the body exactly as fast as the body goes on.
    const stands = Array.from({ length: STEPS }, (_, i) => +(Math.abs((z(i + 1) - z(i - 1)) * STEPS / 2 / stride + 1) < .3 && y(i) < floor + .03));
    // The weight goes over from one boot to the other little by little, or the head would jerk.
    for (let i = 0; i < STEPS; i++) for (let j = -soft; j <= soft; j++) down[i * 2 + s] += stands[(i + j + STEPS) % STEPS] / (2 * soft + 1);
  }
  return { stride, speed, most, data, down };
}
/** The same stride seen in a mirror, half a stride on so that the right boot still leads: the other leg is the bad one. */
function mirror(c: Clip): Clip {
  const data = new Float32Array(c.data.length), down = new Float32Array(c.down.length);
  for (let i = 0; i < STEPS; i++) {
    const o = i * ROW, h = (i + STEPS / 2) % STEPS, to = (k: number, from: number, n: number) => { for (let j = 0; j < n; j++) data[o + k + j] = c.data[h * ROW + from + j] * (n === 3 ? (j ? 1 : -1) : j === 1 || j === 2 ? -1 : 1); };
    to(0, 0, 3); to(3, 6, 3); to(6, 3, 3);
    for (const k in Qs) to(Qs[k as keyof typeof Qs], Qs[(k.endsWith('R') ? k.slice(0, -1) + 'L' : k.endsWith('L') ? k.slice(0, -1) + 'R' : k) as keyof typeof Qs], 4);
    down[i * 2] = c.down[h * 2 + 1]; down[i * 2 + 1] = c.down[h * 2];
  }
  return { ...c, data, down };
}
const shamble = clip('shamble', 1.5), limp = clip('limp', 1.6);
const CLIPS = [clip('walk', 1.1), clip('jog', 1.03), clip('march', 1.35), clip('heavy', 1.45), clip('hurt', 1.35), shamble, mirror(shamble), limp, mirror(limp)];
const HURT = 4, SHAMBLE = 5, LIMP = 7;
type Shares = Partial<Record<Take, number>>;
/** How a kind of person moves: at a walk, at a jog, where one turns into the other, and what the trunk and arms keep of another walk. */
interface Manner { walk: Float32Array; jog: Float32Array; run: number; upper?: Float32Array; keep: number }
const shares = (o: Shares) => Float32Array.from(CLIPS, (_, i) => o[(['walk', 'jog', 'march', 'heavy', 'hurt', 'shamble'] as Take[])[i]] ?? 0);
const manner = (walk: Shares, jog: Shares, run: number, upper?: Shares, keep = 0): Manner => ({ walk: shares(walk), jog: shares(jog), run, upper: upper && shares(upper), keep });
const plain = manner({ walk: 1 }, { jog: 1 }, 1.75);
const soldier = manner({ walk: .65, march: .35 }, { jog: 1 }, 1.66);
const brute = manner({ heavy: 1 }, { jog: 1 }, 1.61, { heavy: 1 }, .4);
const burdened = manner({ heavy: .5, walk: .5 }, { jog: 1 }, 1.81, { heavy: .5, walk: .5 }, .3);
const dead = manner({ shamble: 1 }, { jog: 1 }, 1.57, { shamble: 1 }, .8);
const manners: Record<string, Manner | undefined> = { guard: soldier, footman: soldier, captain: soldier, knight: soldier, crossbow: soldier, shield: burdened, axeman: burdened, orc: brute, orcbow: brute, troll: brute, zombie: dead };

/** People lengthen their stride and quicken it together as they speed up. */
const reachAt = (clip: Clip, speed: number) => T.MathUtils.clamp(Math.sqrt(speed / clip.speed), .45, clip.most);

/** How much of each recording a walker plays: first for the legs, then for everything above the hips. */
export const newShares = () => new Float32Array(CLIPS.length * 2);
const goal = newShares(), N = CLIPS.length, JOGS = 1;
/** Bring the shares toward what this walker should do now. Nobody stays half way between a walk and a jog, where no boot can stand still,
    and at the turning point they keep to what they are doing. ease: 1 at once, 0 not at all. sore: how badly the right (0) or left (1)
    leg drags. hurt: how much a blow to the body tells. */
export function choose(w: Float32Array, ease: number, type: string, speed: number, loaded = false, seed = 0, sore = 0, leg = 0, hurt = 0) {
  const m = manners[type] ?? (loaded ? burdened : plain), run = +(speed > m.run + (ease === 1 ? 0 : w[JOGS] > .5 ? -.07 : .07));
  for (let i = 0; i < N; i++) {
    const v = m.walk[i] * (1 - run) + m.jog[i] * run;
    goal[i] = v;
    goal[N + i] = m.upper ? v + (m.upper[i] - v) * m.keep : v;
  }
  for (let o = 0; o < 2 * N; o += N) {
    if (seed > .5) { goal[o + SHAMBLE + 1] = goal[o + SHAMBLE]; goal[o + SHAMBLE] = 0; }
    if (hurt) { for (let i = o; i < o + N; i++) goal[i] *= 1 - hurt; goal[o + HURT] += hurt; }
    if (sore) { for (let i = o; i < o + N; i++) goal[i] *= 1 - sore; goal[o + LIMP + leg] += sore; }
  }
  for (let i = 0; i < 2 * N; i++) w[i] = ease < 1 && Math.abs(goal[i] - w[i]) > .004 ? w[i] + (goal[i] - w[i]) * ease : goal[i];
}
export const jogShare = (w: Float32Array) => w[JOGS];
/** Metres one full stride covers, for a person of ordinary size. */
export function strideOf(w: Float32Array, speed: number) {
  let stride = 0;
  for (let i = 0; i < N; i++) if (w[i]) stride += w[i] * CLIPS[i].stride * reachAt(CLIPS[i], speed);
  return stride;
}

const row = new Float32Array(ROW);
const LEGS = 65; // columns from here on are legs and boots, and those before 13 the hips
/** The next stride at one moment of it: every recording that has a share, added up. */
function sample(phase: number, speed: number, shares: Float32Array, step: number, stand: Float32Array) {
  const x = (phase - Math.floor(phase)) * STEPS, i = Math.floor(x) % STEPS, f = x - Math.floor(x), n = (i + 1) % STEPS;
  row.fill(0); stand[0] = stand[1] = 0;
  for (let c = 0; c < N; c++) {
    const a = shares[c], b = shares[N + c];
    if (a < .001 && b < .001) continue;
    const { data, down } = CLIPS[c], o = i * ROW, p = n * ROW, k = reachAt(CLIPS[c], speed) * step;
    for (let j = 0; j < 9; j++) row[j] += a * (data[o + j] + (data[p + j] - data[o + j]) * f) * (j === 5 || j === 8 ? k : 1);
    for (let s = 0; s < 2; s++) stand[s] += a * (down[i * 2 + s] + (down[n * 2 + s] - down[i * 2 + s]) * f);
    for (let j = 9; j < ROW; j += 4) {
      const w = j < 13 || j >= LEGS ? a : b;
      if (!w) continue;
      let dot = 0, far = 0;
      for (let q = 0; q < 4; q++) { dot += data[o + j + q] * data[p + j + q]; far += data[o + j + q] * row[j + q]; }
      const u = far < 0 ? -w : w, v = dot < 0 ? -u : u;
      for (let q = 0; q < 4; q++) row[j + q] += data[o + j + q] * u * (1 - f) + data[p + j + q] * v * f;
    }
  }
  for (let j = 9; j < ROW; j += 4) {
    const len = 1 / Math.hypot(row[j], row[j + 1], row[j + 2], row[j + 3]);
    for (let q = 0; q < 4; q++) row[j + q] *= len;
  }
}

const Q = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion(), LEAN = new T.Quaternion(), O = new T.Vector3(), S = new T.Vector3(), O2 = new T.Vector3(), S2 = new T.Vector3();
const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), D = new T.Vector3(), M = new T.Matrix4(), M2 = new T.Matrix4(), ANKLE = new T.Matrix4(), INV = new T.Matrix4();
const XA = new T.Vector3(1, 0, 0), euler = new T.Euler(), Q4 = new T.Quaternion(), UP = new T.Vector3(0, 1, 0);
type Bones = { set(slot: number, pose: T.Matrix4, bind: number): void };

/** m times a move of x, y, z, without the sixty-four products. */
function shift(m: T.Matrix4, x: number, y: number, z: number) {
  const e = m.elements;
  e[12] += e[0] * x + e[4] * y + e[8] * z; e[13] += e[1] * x + e[5] * y + e[9] * z; e[14] += e[2] * x + e[6] * y + e[10] * z;
  return m;
}
/** The same joint a little further on in the world. */
export function nudge(m: T.Matrix4, by: T.Vector3) { const e = m.elements; e[12] += by.x; e[13] += by.y; e[14] += by.z; }
/** Bends a leg from the hip to the ankle, in the plane square to X. An ankle out of reach is brought to where the leg ends. */
function twoBone(thigh: T.Matrix4, shin: T.Matrix4, hip: T.Vector3, ankle: T.Vector3, k: number) {
  const a = THIGH * k, b = SHIN * k;
  Y.copy(ankle).sub(hip);
  // Near its full reach the knee would snap straight, so let the leg run out softly.
  let len = Math.max(Y.length(), a * .3);
  const soft = (a + b) * .02, from = (a + b) - soft;
  if (len > from) len = from + soft * .99 * (1 - Math.exp((from - len) / soft));
  const lift = Math.acos((a * a + len * len - b * b) / (2 * a * len));
  const knee = Math.PI - Math.acos((a * a + b * b - len * len) / (2 * a * b));
  Y.normalize(); ankle.copy(hip).addScaledVector(Y, len); Y.negate();
  X.addScaledVector(Y, -X.dot(Y)).normalize();
  Z.crossVectors(X, Y);
  Q.setFromRotationMatrix(M.makeBasis(X, Y, Z)).multiply(Q2.setFromAxisAngle(XA, -lift));
  thigh.compose(hip, Q, S.setScalar(k));
  shin.compose(O.set(0, -THIGH, 0).applyMatrix4(thigh), Q.multiply(Q2.setFromAxisAngle(XA, knee)), S);
}

/** One leg as it will be drawn. */
export interface Leg { thigh: T.Matrix4; shin: T.Matrix4; heel: T.Matrix4; toe: T.Matrix4 }
export const newLeg = (): Leg => ({ thigh: new T.Matrix4(), shin: new T.Matrix4(), heel: new T.Matrix4(), toe: new T.Matrix4() });
/** Where a boot stands in the world, and how far that is from where the pose alone would put it. step: 0 standing, up to 1 while it is
    carried to a new spot. */
export interface Foot { x: number; z: number; yaw: number; ox: number; oz: number; oyaw: number; step: number; fx: number; fz: number; fyaw: number }
export const newFoot = (): Foot => ({ x: NaN, z: 0, yaw: 0, ox: 0, oz: 0, oyaw: 0, step: 0, fx: 0, fz: 0, fyaw: 0 });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A standing boot keeps its spot on the ground while the body turns or shifts above it, and is picked up and put down again once it is
    left too far behind. under: how far it is below the ground. down: how firmly it stands. ticks: since the last picture. vx, vz: where the body is going, per tick. */
export function hold(leg: Leg, f: Foot, other: Foot, k: number, under: number, down: number, striding: number, ticks: number, vx: number, vz: number, anew: boolean) {
  O2.set(0, TOE_Y - SHIN, TOE_Z).applyMatrix4(leg.heel);
  const e = leg.heel.elements, yaw = Math.atan2(e[8], e[10]), x = O2.x, z = O2.z;
  if (anew || !(Math.hypot(f.x - x, f.z - z) < .8 * k)) { f.ox = f.oz = f.oyaw = f.step = 0; }
  else if (f.step) {
    f.step = Math.min(1, f.step + ticks / (15 - 6 * striding));
    const u = f.step * f.step * (3 - 2 * f.step);
    // From where it stood on the ground, not from the moving pose, so the boot sets off from rest. It lands a little ahead of a body on the move.
    const lead = 8 * (1 - striding) * u;
    f.ox = (f.fx - x) * (1 - u) + vx * lead; f.oz = (f.fz - z) * (1 - u) + vz * lead; f.oyaw = wrap(f.fyaw - yaw) * (1 - u);
    if (f.step === 1) f.step = 0;
  } else if (down > .5) {
    f.ox = f.x - x; f.oz = f.z - z; f.oyaw = wrap(f.yaw - yaw);
    const far = Math.hypot(f.ox, f.oz), most = (.12 + .16 * (1 - striding)) * k;
    if (far > most) { f.ox *= most / far; f.oz *= most / far; }
    f.oyaw = T.MathUtils.clamp(f.oyaw, -.9, .9);
    if (striding < .5 && (far > .13 * k || Math.abs(f.oyaw) > .4) && (!other.step || far > most)) { f.step = 1e-3; f.fx = x + f.ox; f.fz = z + f.oz; f.fyaw = yaw + f.oyaw; }
  } else { const q = Math.exp(-ticks * .16); f.ox *= q; f.oz *= q; f.oyaw *= q; }
  f.x = x + f.ox; f.z = z + f.oz; f.yaw = yaw + f.oyaw;
  const up = (under < 0 ? under * down : under) + (f.step ? .075 * k * Math.sin(Math.PI * f.step) : 0);
  if (Math.abs(f.ox) + Math.abs(f.oz) + Math.abs(f.oyaw) + Math.abs(up) < 1e-5) return;
  // Turn the boot about its ball and bring it to its spot, then bend the leg to wherever that puts the ankle.
  M2.makeRotationY(f.oyaw).setPosition(f.x, O2.y + up, f.z);
  shift(M2, -x, -O2.y, -z);
  O2.set(0, -SHIN, 0).applyMatrix4(leg.heel).applyMatrix4(M2);
  D.copy(O2);
  X.setFromMatrixColumn(leg.thigh, 0).applyAxisAngle(UP, f.oyaw * .6);
  twoBone(leg.thigh, leg.shin, S2.setFromMatrixPosition(leg.thigh), O2, k);
  M2.elements[12] += O2.x - D.x; M2.elements[13] += O2.y - D.y; M2.elements[14] += O2.z - D.z;
  leg.heel.premultiply(M2); leg.toe.premultiply(M2);
}

export const TOES = [TOE_R, TOE_L];
export class Gait {
  private w = Object.fromEntries([...Object.keys(Qs), 'shR', 'shL'].map(k => [k, new T.Matrix4()])) as Record<Joint, T.Matrix4>;
  /** How much of the recording shows, in the legs and above them. */
  private weight = 0;
  private high = 0;

  /** How firmly each boot stands, right then left. */
  readonly stand = new Float32Array(2);
  /** Radians the right arm is ahead of the left, for whatever is held to be carried along with. */
  swing = 0;
  /** Solve every joint in world space. feet: matrix at the soles, scaled to the person. step: how long this person's steps are.
      turned: where the hips and boots point, away from where the chest does, and slip: where they go, away from that. */
  pose(feet: T.Matrix4, phase: number, speed: number, shares: Float32Array, step: number, shoulder: number, pitch: number, roll: number, dip: number, weight: number, high = weight, turned = 0, slip = 0) {
    this.weight = weight; this.high = high;
    const run = shares[JOGS];
    const w = this.w;
    sample(phase, speed, shares, step, this.stand);
    if (slip) {
      const c = Math.cos(slip), s = Math.sin(slip);
      for (const a of [3, 6]) { const z = row[a + 2] - row[2]; row[a] += z * s; row[a + 2] = row[2] + z * c; }
    }
    row[1] -= dip;
    LEAN.setFromEuler(euler.set(pitch, 0, roll));
    // The hips point one way and the chest another. The spine shares the difference out.
    if (turned) for (const a of [0, 3, 6]) {
      const x = row[a], z = row[a + 2], c = Math.cos(turned), s = Math.sin(turned);
      row[a] = x * c + z * s; row[a + 2] = z * c - x * s;
    }
    const turn = (s: keyof typeof Qs) => {
      Q.fromArray(row, Qs[s]);
      const share = !turned ? 0 : s === 'pelvis' || Qs[s] >= LEGS ? 1 : s === 'spine1' ? .7 : s === 'spine2' ? .35 : 0;
      return share ? Q.premultiply(Q4.setFromAxisAngle(UP, turned * share)) : Q;
    };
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
      X.set(1, 0, 0).applyQuaternion(turn(th));
      twoBone(w[th], w[sh], O2, D.fromArray(row, a), 1);
      child(ft, sh, 0, -SHIN, 0, false);
      child(to, ft, 0, TOE_Y, TOE_Z, false);
    }
    const ahead = (s: Joint) => { D.set(0, -1, 0).transformDirection(w[s]).transformDirection(INV.copy(w.chest).invert()); return Math.atan2(D.z, -D.y); };
    this.swing = T.MathUtils.clamp((ahead('uaR') - ahead('uaL')) / 2, -.7, .7);
    for (const s in w) w[s as Joint].premultiply(feet);
  }
  /** Ease a joint the ordinary pose has just placed toward the stride. */
  ease(m: T.Matrix4, s: Joint, weight = this.weight) {
    if (weight > .999) { m.copy(this.w[s]); return; }
    m.decompose(O, Q, S);
    this.w[s].decompose(O2, Q2, S2);
    m.compose(O.lerp(O2, weight), Q.slerp(Q2, weight), S);
  }
  /** Ease a joint relative to the one it hangs from, which has eased already. From the world it would move twice,
      and two arms can face opposite ways. from: the parent as drawn. share: less for an arm that is busy with something else. */
  hang(m: T.Matrix4, s: Joint, from: T.Matrix4, parent: Joint, share = 1) {
    const weight = share * (Qs[s as 'thR'] >= LEGS || s === 'shR' || s === 'shL' ? this.weight : this.high);
    if (weight > .999) { m.copy(this.w[s]); return; }
    m.premultiply(INV.copy(from).invert()).decompose(O, Q, S);
    INV.copy(this.w[parent]);
    if (parent === 'chest') INV.multiply(M.makeTranslation(0, -.37, 0)); // the drawn trunk is measured from the hips
    INV.invert().multiply(this.w[s]).decompose(O2, Q2, S2);
    m.compose(O.lerp(O2, weight), Q.slerp(Q2, weight), S).premultiply(from);
  }
  private readonly torso = new T.Matrix4();
  /** The trunk of the ordinary pose is one piece measured from the hips, so every part eases from that same matrix. */
  trunk(actor: Bones, pv: T.Matrix4) {
    this.torso.copy(pv);
    const part = (slot: number, s: Joint, x: number, y: number, z: number, out: T.Matrix4) => {
      M2.copy(this.w[s]);
      shift(this.w[s], -x, -y, -z);
      this.ease(out.copy(this.torso), s, slot === PELVIS ? this.weight : this.high);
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
    shift(ANKLE.copy(foot), 0, -SHIN, 0);
    // The ordinary boot is one piece, so its toes start straight.
    this.hang(ANKLE, right ? 'ftR' : 'ftL', shin, right ? 'shR' : 'shL');
    shift(this.toe.copy(ANKLE), 0, TOE_Y, TOE_Z);
    this.hang(this.toe, right ? 'toR' : 'toL', ANKLE, right ? 'ftR' : 'ftL');
    shift(this.toe, 0, SHIN - TOE_Y, -TOE_Z);
    shift(this.heel.copy(ANKLE), 0, SHIN, 0);
  }
  /** Move the whole stride along the body's own upright. */
  lift(up: T.Vector3) {
    for (const s in this.w) nudge(this.w[s as Joint], up);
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
