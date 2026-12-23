// A warg's killing bite in three beats: the jaws close and hold, two hard shakes from the neck, then it comes away.
// The beast is drawn first and the victim is drawn into its jaws, so everything here comes from the recording alone.
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { POSE, frameAt, indexOf, pose, since, type Recording } from '../recording.ts';
import { HOLD, KEEP, WRING, fateAt, type Fate } from './gore.ts';

const smooth = THREE.MathUtils.smoothstep;
/** Side to side, -1 to 1: nothing while the jaws only hold, two jerks before it tears, one more long after. */
export function wring(f: Fate, tick: number) {
  const a = tick - f.maul!.from, end = f.tick - f.maul!.from, whole = f.off ? Math.min(end, WRING) : WRING;
  if (a < HOLD) return 0;
  if (a < whole) return Math.sin((a - HOLD) / (WRING - HOLD) * 4 * Math.PI) * smooth(a, HOLD, HOLD + 3);
  return .55 * Math.sin((a - whole) * .5) * Math.exp((whole - a) / 7) + .6 * Math.sin((a - whole) * .55) * Math.exp(-(((a - whole - 36) / 9) ** 2));
}
/** How hard it pulls, 0 to 1. */
export const haul = (f: Fate, tick: number) => smooth(tick - f.maul!.from, 1, HOLD);
/** How high over the ground the jaws close, and where they drag it to. */
export function gripHeight(f: Fate, tick: number) {
  const a = tick - f.maul!.from, p = f.maul!.part, [from, to] = p === 'head' ? [1.46, 1.24] : p === 'body' ? [1.1, .95] : p[0] === 'a' ? [.98, .72] : [.4, .5];
  return from + (to - from) * smooth(a, 4, WRING);
}
export interface Hunt { fate: Fate; /** where the victim stands */ x: number; z: number; /** how far the beast is drawn from where the battle has it: it cannot spring away from what it holds */ dx: number; dy: number; dz: number; /** 1 while nobody may jostle it */ firm: number; /** still has hold of the whole body */ holding: boolean }
const P = new Float32Array(POSE), HUNT = {} as Hunt;
/** Whom this warg has in its jaws at a tick, or what it tore off them. The same object every time. */
export function hunting(r: Recording, id: string, slot: number, tick: number): Hunt | undefined {
  const wounds = r.wounds; if (!wounds) return;
  for (let i = since(wounds, tick + 1) - 1; i >= 0 && wounds[i].tick >= tick - WRING - KEEP; i--) {
    const w = wounds[i]; if (!w.last || w.by !== id || w.how !== 'cut') continue;
    const f = fateAt(r, w.id, tick), v = indexOf(r).slot.get(w.id), m = f?.maul; if (!m || v === undefined) continue;
    const end = f.off ? f.tick : m.from + WRING; if (tick >= Math.min(m.drop, end + KEEP)) return;
    HUNT.fate = f; HUNT.holding = tick < end; HUNT.dx = HUNT.dy = HUNT.dz = 0; HUNT.firm = smooth(tick, m.from, m.from + 6) * (1 - smooth(tick, end, end + 22));
    if (!pose(r, slot, m.from, frameAt(r, m.from), P)) return; const x = P[0], y = P[1], z = P[2], t = Math.min(tick, end);
    if (pose(r, slot, t, frameAt(r, t), P)) { const k = 1 - smooth(tick, end, end + 22); HUNT.dx = (x - P[0]) * k; HUNT.dy = (y - P[1]) * k; HUNT.dz = (z - P[2]) * k; }
    if (!pose(r, v, tick, frameAt(r, tick), P)) return; HUNT.x = P[0]; HUNT.z = P[2]; return HUNT;
  }
}
/** How near the jaws hold what they bite, from where the beast stands. */
export const muzzle = (dist: number, f: Fate, tick: number) => clamp(dist - .14, .82, 1.04) - .1 * haul(f, tick);
/** How far a victim is drawn from where the battle has the body: dragged as far as the held limb does not reach, and swung with every jerk. */
export function dragged(r: Recording, f: Fate, slot: number, tick: number) {
  const m = f.maul!, end = f.off ? f.tick : m.from + WRING, b = indexOf(r).slot.get(m.by), t = Math.min(tick, end); push.x = push.z = 0;
  if (b === undefined || !pose(r, b, m.from, frameAt(r, m.from), P)) return push; const x = P[0], z = P[2]; if (!pose(r, slot, t, frameAt(r, t), P)) return push;
  const dx = x - P[0], dz = z - P[2], d = Math.hypot(dx, dz) || 1, slack = m.part[0] === 'l' ? .33 : m.part[0] === 'a' ? .2 : .06, gap = d - muzzle(d, f, t), by = (gap - clamp(gap, .1, slack)) * smooth(tick, m.from, m.from + 7) * (1 - smooth(tick, end, end + 45)), side = tick < end ? .1 * wring(f, tick) : 0;
  push.x = dx / d * by + dz / d * side; push.z = dz / d * by - dx / d * side; return push;
}
const spot = new Float32Array(POSE), push = { x: 0, z: 0 };
/** Wargs crowd round one victim closer than their long bodies allow. Each is drawn a little aside of the others: a fixed function of where they all stand. */
export function elbowRoom(r: Recording, slot: number, tick: number, fi: number, x: number, z: number) {
  push.x = push.z = 0; const ix = indexOf(r);
  for (const b of r.bodies) {
    if (b?.type !== 'warg' || b.animal || b.slot === slot || tick < b.born || tick >= b.died || !pose(r, b.slot, tick, fi, spot)) continue;
    const dx = x - spot[0], dz = z - spot[2], d = Math.hypot(dx, dz); if (d > 1.15) continue;
    const by = .5 * (1.15 - d) * (ix.down.has(b.id) && ix.down.get(b.id)! <= tick ? 1 - smooth(tick, ix.down.get(b.id)!, ix.down.get(b.id)! + 30) : 1);
    // two on one spot still part, always the same way
    const a = d > .02 ? Math.atan2(dx, dz) : slot > b.slot ? 1.3 : 1.3 - Math.PI; push.x += Math.sin(a) * by; push.z += Math.cos(a) * by;
  }
  const far = Math.hypot(push.x, push.z), k = far > .42 ? .42 / far : 1; push.x *= k; push.z *= k; return push;
}
const R = new THREE.Vector3(), G = new THREE.Vector3(), Y = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3();
/** Turns a limb about its root so that the point `b` along its lower part comes to the jaws, by the bend of the knee (1) or the elbow (-1). `fore` is the way the body faces. Returns the bend. */
export function limbInto(upper: THREE.Matrix4, a: number, b: number, target: THREE.Vector3, fore: THREE.Vector3, bend: 1 | -1, weight: number, K: number) {
  R.setFromMatrixPosition(upper); G.copy(target).sub(R); a *= K; b *= K;
  const L = clamp(G.length(), Math.abs(a - b) + .02, a + b - .002); G.normalize();
  const root = Math.acos(clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1)), knee = Math.PI - Math.acos(clamp((a * a + b * b - L * L) / (2 * a * b), -1, 1));
  X.crossVectors(G, fore); if (X.lengthSq() < 1e-4) X.setFromMatrixColumn(upper, 0).negate(); X.normalize();
  // the knee leads and the elbow trails
  G.applyAxisAngle(X, root * bend);
  Y.copy(G).negate(); X.negate(); Z.crossVectors(X, Y);
  goal.setFromRotationMatrix(basis.makeBasis(X, Y, Z)); upper.decompose(at, was, size); upper.compose(at, was.slerp(goal, weight), size);
  return knee * bend;
}
const goal = new THREE.Quaternion(), was = new THREE.Quaternion(), basis = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3();
