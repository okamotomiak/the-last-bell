// A warg's killing bite in three beats: the jaws close and hold, a second of hard shakes from the neck, then it comes away.
// The beast is drawn first and the victim is drawn into its jaws, so everything here comes from the recording alone.
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { POSE, frameAt, indexOf, pose, since, type Recording } from '../recording.ts';
import { HOLD, KEEP, WRING, fateAt, type Fate } from './gore.ts';
import { DWARF } from './dwarfBlows.ts';

const smooth = THREE.MathUtils.smoothstep;
/** How far below the knee and the elbow the teeth close. */
export const SHIN = .25, WRIST = .17;
/** Side to side, -1 to 1: nothing while the jaws only hold, then to and fro, harder and harder until it tears. Then it shakes what it has three times as hard as it can, and once more before it lets it fall. */
export function wring(f: Fate, tick: number) {
  const a = tick - f.maul!.from, whole = f.off ? Math.min(f.tick - f.maul!.from, WRING) : WRING; if (a < whole) return shaken(a);
  // a bite that slips off early lets the head swing out
  const u = a - whole; return shaken(whole) * Math.exp(-u / 4) + .75 * Math.sin((u - 5) * .42) * smooth(u, 5, 10) * (1 - smooth(u, 36, 50)) + .6 * Math.sin(u * .55) * Math.exp(-(((u - 66) / 9) ** 2));
}
const shaken = (a: number) => a < HOLD ? 0 : Math.sin((a - HOLD) / (WRING - HOLD) * 8 * Math.PI) * smooth(a, HOLD, HOLD + 3) * (.72 + .28 * smooth(a, HOLD, HOLD + 30));
/** How hard it pulls, 0 to 1. */
export const haul = (f: Fate, tick: number) => smooth(tick - f.maul!.from, 1, HOLD);
/** How high over the ground the jaws close, and where they drag it to. */
export function gripHeight(f: Fate, tick: number) {
  const a = tick - f.maul!.from, p = f.maul!.part, [from, to] = p === 'head' ? [1.4, 1] : p === 'body' ? [1.02, .7] : p[0] === 'a' ? [.94, .3] : [.36, .4];
  return from + (to - from) * smooth(a, 4, p[0] === 'a' ? 32 : 44);
}
/** How far it has backed off with whoever it holds, a little with every jerk, and the lurch as the limb gives. Metres. */
export const backed = (f: Fate, tick: number) => { const a = tick - f.maul!.from; return .36 * smooth(a, HOLD, WRING) + .01 * Math.sin((a - HOLD) / (WRING - HOLD) * 16 * Math.PI) * smooth(a, HOLD, HOLD + 6) * (1 - smooth(a, WRING - 6, WRING)); };
const lurch = (u: number) => .32 * smooth(u, 0, 6) * (1 - smooth(u, 10, LET));
export interface Hunt { fate: Fate; /** where the victim stands */ x: number; z: number; /** how far the beast is drawn from where the battle has it: it cannot spring away from what it holds */ dx: number; dy: number; dz: number; /** 1 while nobody may jostle it */ firm: number; /** still has hold of the whole body */ holding: boolean; /** which way round it faced them when it let go, seen from where the battle has it facing: it turns back that way and never flips over */ way: number }
/** Ticks it takes to be back where the battle has it. */
const LET = 40;
const P = new Float32Array(POSE), HUNT = {} as Hunt;
/** Whom this warg has in its jaws at a tick, or what it tore off them. The same object every time. */
export function hunting(r: Recording, id: string, slot: number, tick: number): Hunt | undefined {
  const wounds = r.wounds; if (!wounds) return;
  for (let i = since(wounds, tick + 1) - 1; i >= 0 && wounds[i].tick >= tick - WRING - KEEP; i--) {
    const w = wounds[i]; if (!w.last || w.by !== id || w.how !== 'cut') continue;
    const f = fateAt(r, w.id, tick), v = indexOf(r).slot.get(w.id), m = f?.maul; if (!m || v === undefined) continue;
    const end = f.off ? f.tick : m.from + WRING; if (tick >= Math.min(m.drop, end + KEEP)) return;
    HUNT.fate = f; HUNT.holding = tick < end; HUNT.dx = HUNT.dy = HUNT.dz = 0; HUNT.firm = smooth(tick, m.from, m.from + 6) * (1 - smooth(tick, end, end + LET));
    if (!pose(r, slot, m.from, frameAt(r, m.from), P)) return; const x = P[0], y = P[1], z = P[2], t = Math.min(tick, end);
    if (pose(r, slot, t, frameAt(r, t), P)) { const k = 1 - smooth(tick, end, end + LET); HUNT.dx = (x - P[0]) * k; HUNT.dy = (y - P[1]) * k; HUNT.dz = (z - P[2]) * k; }
    if (f.at) { const ax = x - f.at[0], az = z - f.at[2], n = Math.hypot(ax, az) || 1, by = backed(f, t) * (1 - smooth(tick, end, end + LET)) + (f.off ? lurch(tick - end) : 0); HUNT.dx += ax / n * by; HUNT.dz += az / n * by; }
    HUNT.way = 0; if (tick > end && pose(r, v, end, frameAt(r, end), P)) { const vx = P[0], vz = P[2]; if (pose(r, slot, end, frameAt(r, end), P)) HUNT.way = wrap(Math.atan2(vx - x, vz - z) - headed()); }
    if (!pose(r, v, tick, frameAt(r, tick), P)) return; HUNT.x = P[0]; HUNT.z = P[2]; return HUNT;
  }
}
/** The heading of whoever was last read into P. */
const headed = () => Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4])), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** How far it is turned from where the battle has it facing, to whoever it has hold of. */
export const faces = (h: Hunt, by: number) => h.way + wrap(by - h.way);
/** How near the jaws hold what they bite, from where the beast stands. */
export const muzzle = (dist: number, f: Fate, tick: number) => clamp(dist - .14, .82, 1.04) - .1 * haul(f, tick);
/** How far a victim is drawn from where the battle has the body: dragged as far as the held limb does not reach, and swung with every jerk. */
export function dragged(r: Recording, f: Fate, slot: number, tick: number) {
  const m = f.maul!, end = f.off ? f.tick : m.from + WRING, b = indexOf(r).slot.get(m.by), t = Math.min(tick, end); push.x = push.z = 0;
  if (b === undefined || !pose(r, b, m.from, frameAt(r, m.from), P)) return push; let x = P[0], z = P[2]; if (f.at) { const ax = x - f.at[0], az = z - f.at[2], n = Math.hypot(ax, az) || 1, by = backed(f, t); x += ax / n * by; z += az / n * by; } if (!pose(r, slot, t, frameAt(r, t), P)) return push;
  // as they tip over, the hips go the other way from the head
  const h = m.part === 'body' || m.part === 'head' ? 0 : .6, dx = x - P[0] + h * (P[3] * P[4] - P[6] * P[5]), dz = z - P[2] + h * (P[4] * P[5] + P[6] * P[3]), d = Math.hypot(dx, dz) || 1, [least, most] = m.part[0] === 'l' ? [.33, .39] : m.part[0] === 'a' ? [.36, .42] : [.1, .1], gap = d - muzzle(d, f, t), by = (gap - clamp(gap, least, most)) * smooth(tick, m.from, m.from + 7) * (1 - smooth(tick, end, end + 110)), side = (m.part[0] === 'l' ? .15 : .12) * wring(f, tick) * (1 - smooth(tick, end, end + 7)), tug = f.off ? .14 * smooth(tick, end - 1, end + 8) * (1 - smooth(tick, end + 12, end + 70)) : 0;
  // and it comes along a little as the limb goes. Nothing may set out before that: a warg that is off early is not known to be until it is
  push.x = dx / d * (by + tug) + dz / d * side; push.z = dz / d * (by + tug) - dx / d * side; return push;
}
const spot = new Float32Array(POSE), push = { x: 0, z: 0 };
/** Wargs crowd round one victim, and run through each other after it, closer than their long bodies allow. Each is drawn a little aside of the others: a fixed
    function of where they all stand, chest and haunches apart. Whichever has hold of someone stays and the others make room. */
export function elbowRoom(r: Recording, slot: number, tick: number, fi: number, x: number, z: number, yaw: number, gore: boolean) {
  let px = 0, pz = 0; const ix = indexOf(r), s = Math.sin(yaw), c = Math.cos(yaw);
  for (const b of r.bodies) {
    if (b?.type !== 'warg' || b.animal || b.slot === slot || tick < b.born || tick >= b.died || !pose(r, b.slot, tick, fi, spot) || Math.abs(x - spot[0]) + Math.abs(z - spot[2]) > 4) continue;
    const down = ix.down.get(b.id) ?? Infinity, there = tick < down ? 1 : 1 - smooth(tick, down, down + 30); let S = 2 * (spot[3] * spot[5] + spot[6] * spot[4]), C = 1 - 2 * (spot[3] * spot[3] + spot[4] * spot[4]);
    if (!there) continue; const h = gore && tick < down ? hunting(r, b.id, b.slot, tick) : undefined, share = .5 + .5 * (h?.firm ?? 0), bx = spot[0] + (h?.dx ?? 0), bz = spot[2] + (h?.dz ?? 0), way = slot > b.slot ? 1 : -1;
    // whoever has hold of someone faces them, whatever the battle says
    if (h) { const to = Math.atan2(h.x - bx, h.z - bz); S += (Math.sin(to) - S) * h.firm; C += (Math.cos(to) - C) * h.firm; }
    for (const mine of ENDS) for (const theirs of ENDS) {
      const ROOM = mine > .8 || theirs > .8 ? .52 : SIDES, dx = x + s * mine - bx - S * theirs, dz = z + c * mine - bz - C * theirs, d = Math.hypot(dx, dz); if (d > ROOM) continue;
      // two on one spot still part, always the same way, and never swap sides in a moment
      const ox = dx + .2 * way, oz = dz + .06 * way, by = share * there * (ROOM - d) / (Math.hypot(ox, oz) || 1); px += ox * by; pz += oz * by;
    }
  }
  const far = Math.hypot(px, pz), k = far > .7 ? .7 / far : 1; push.x = px * k; push.z = pz * k; return push;
}
/** How far a warg is drawn back from whoever it is after, so that its snout does not go through them as it snaps: a battle lets it come nearer than its neck is long. One that is killed there sinks down from where it was drawn. */
export function standOff(r: Recording, slot: number, tick: number, gore: boolean) {
  push.x = push.z = 0; const ix = indexOf(r), id = r.bodies[slot].id, dead = (ix.down.get(id) ?? Infinity) - 1, t = Math.min(tick, dead), fi = frameAt(r, t), h = tick < dead + 30 && gore ? hunting(r, id, slot, t) : undefined, k = (1 - (h?.firm ?? 0)) * (1 - smooth(tick, dead, dead + 30));
  if (!k || !pose(r, slot, t, fi, P)) return push; const x = P[0], y = P[1], z = P[2];
  for (const b of r.bodies) {
    const short = DWARF.has(b?.type ?? ''); if (b?.kind !== 'unit' || (short ? b.side === r.bodies[slot].side : b.side !== 'home') || t < b.born || t >= b.died || !pose(r, b.slot, t, fi, spot) || Math.abs(spot[1] - y) > .8) continue;
    const dx = x + push.x - spot[0], dz = z + push.z - spot[2], d = Math.hypot(dx, dz), down = ix.down.get(b.id) ?? Infinity; const NECK = short ? DEEP : MAN; if (d >= NECK || d < .05 || t >= down + 30) continue;
    const by = (NECK - d) / d * smooth(d, .05, .4) * (1 - smooth(t, down, down + 30)); push.x += dx * by; push.z += dz * by;
  }
  push.x *= k; push.z *= k; return push;
}
const MAN = 1.04, /** a dwarf has his face where its teeth are */ DEEP = 1.2;
/** Head, chest and haunches, from the middle of a warg, and how far apart those of two keep: a head needs less. */
const ENDS = [.9, .4, -.45], SIDES = .66;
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
/** On their back or their side with one leg in the jaws, they dig the other heel into the ground and push, kick at the head that has them, and dig it in again, until the fight goes out of them. Returns the bend of the knee. */
export function digs(thigh: THREE.Matrix4, knee: number, f: Fate, tick: number, floor: number, body: THREE.Matrix4, K: number) {
  const m = f.maul!, end = f.off ? f.tick : m.from + WRING, a = tick - m.from, by = smooth(a, 8, 20) /* still on their feet: once they have rolled over it would have to come round through the ground */ * (1 - smooth(tick, end + 14, end + 40)); if (m.part[0] !== 'l' || by <= 0) return knee;
  const u = (a / 21) % 1, kick = smooth(u, .5, .68) * (1 - smooth(u, .74, .98)) * (1 - smooth(a, WRING - 26, WRING - 10)) * (1 - smooth(tick, end, end + 8)), spread = .95;
  // out to that side if they lie on the back, in front of them if they lie on the other side
  Y.setFromMatrixColumn(body, 0).multiplyScalar(m.part === 'legL' ? -1 : 1).add(X.setFromMatrixColumn(body, 2)).setY(0).divideScalar(Math.max(K, Y.length())).multiplyScalar(spread); FORE.setFromMatrixColumn(body, 2).normalize().setY(Math.max(0, FORE.y) + .8); Y.x += Math.sin(m.toward); Y.z += Math.cos(m.toward); Y.normalize();
  // the heel stays where it is while the body is pulled past it, then flies out past the jaws
  const far = (.34 + .2 * smooth(u, 0, .5) + .24 * kick) * K; at.setFromMatrixPosition(thigh); HEEL.set(at.x + Y.x * far, floor + (.09 + .3 * kick) * K, at.z + Y.z * far);
  // from where the fall has that heel they draw it up and set it down over there: turned straight across, the leg would swing through the ground or flip to the other side of them
  FROM.set(0, -.41 - .42 * Math.cos(knee), -.42 * Math.sin(knee)).applyMatrix4(thigh); FROM.y = Math.max(FROM.y, floor + .07 * K); const over = clamp(-(FROM.x - at.x) * (HEEL.x - at.x) - (FROM.z - at.z) * (HEEL.z - at.z), 0, .1 * K * K) / (.1 * K * K); HEEL.lerpVectors(FROM, HEEL, by); HEEL.addScaledVector(Y, .3 * over * K * Math.sin(Math.PI * by)); /* round the hip, not across it */
  FORE.lerpVectors(X.setFromMatrixColumn(thigh, 2).normalize(), FORE.normalize() /* however they are thrown about, that knee stays off the ground */, by); const on = smooth(by, 0, .6);
  return THREE.MathUtils.lerp(knee, limbInto(thigh, .41, .42, HEEL, FORE, 1, on, K), on);
}
const HEEL = new THREE.Vector3(), FORE = new THREE.Vector3(), FROM = new THREE.Vector3();
/** The neck of a warg reaches only so far, and an arm or a leg too. The rest of the way the whole body is hauled to the teeth, and when they let go it sinks back.
    `last` keeps how far, because the jaws run off with what they tore. After a jump the painter first draws the moment before: see torn there. */
export function haulIn(root: THREE.Matrix4, chest: THREE.Matrix4, pelvis: number, f: Fate, jaws: THREE.Matrix4 | undefined, last: { by: THREE.Vector3; tick: number }, tick: number, K: number) {
  const m = f.maul!, end = f.off ? f.tick : m.from + WRING, limb = m.part !== 'body' && m.part !== 'head', side = m.part[3] === 'R' ? -1 : 1;
  if (tick < end) {
    if (!jaws) return; R.setFromMatrixPosition(jaws);
    if (!limb) G.set(0, m.part === 'head' ? .62 : .42, 0).applyMatrix4(chest); else if (m.part[0] === 'l') G.set(side * .105, pelvis, 0).applyMatrix4(root); else G.set(side * .25, .48, 0).applyMatrix4(chest);
    // the leg is pulled from under them: they sit down hard, and stay down on whatever is lowest of them while they are shaken
    const sits = m.part[0] === 'l' && f.at ? sunk(root, chest, pelvis, f.at[1], K) * smooth(tick, m.from + 8, m.from + 22) : 0; G.y -= sits;
    R.sub(G); const up = clamp(R.y, limb ? 0 : -.14 * K, .1 * K), free = (!limb ? .07 : m.part[0] === 'l' ? .41 + SHIN - .03 : .27 + WRIST) * K;
    if (limb) { const far = Math.hypot(R.x, R.z), flat = Math.sqrt(Math.max(0, free * free - R.y * R.y)); R.y = Math.min(up, Math.max(0, R.y - free)); const by = Math.max(0, far - flat) / (far || 1); R.x *= by; R.z *= by; }
    else { R.y = up; const far = R.length(); R.multiplyScalar(Math.max(0, far - free) / (far || 1)); }
    R.multiplyScalar(smooth(tick, m.from, m.from + 6)); R.y -= sits;
    // the body is heavy: it comes after the head that shakes it, but never so late that the teeth lose the limb
    const since = Math.abs(tick - last.tick); last.by.lerp(R, limb && since < 9 ? Math.max(1 - .72 ** since, 1 - (m.part[0] === 'a' ? .15 : .08) / (last.by.distanceTo(R) || 1)) : 1); R.copy(last.by); last.tick = tick;
    if (m.part[0] === 'a') {
      // and an arm keeps the teeth out of the ribs
      X.setFromMatrixPosition(jaws).sub(R); G.setFromMatrixPosition(chest); Y.set(0, .45, 0).applyMatrix4(chest).sub(G); Z.subVectors(X, G);
      Z.addScaledVector(Y, -clamp(Z.dot(Y) / Y.lengthSq(), 0, 1)); const near = Z.length(), off = .18 * K; if (near < off) R.addScaledVector(Z.setY(0).normalize(), near - off);
      last.by.copy(R);
    }
  } else if (Math.abs(last.tick - end) < 2.5) R.copy(last.by).multiplyScalar(1 - smooth(tick, end, end + 30)); else return;
  root.premultiply(basis.makeTranslation(R.x, R.y, R.z)); chest.premultiply(basis);
}
/** How far the seat, the shoulders and the head all are over the ground. */
function sunk(root: THREE.Matrix4, chest: THREE.Matrix4, pelvis: number, ground: number, K: number) {
  const low = Math.min(X.set(0, pelvis, 0).applyMatrix4(root).y, Y.set(0, .42, 0).applyMatrix4(chest).y, Z.set(0, .72, 0).applyMatrix4(chest).y); return clamp(low - ground - .12 * K, 0, .8 * K);
}
const goal = new THREE.Quaternion(), was = new THREE.Quaternion(), basis = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3();
/** When a jerk of the head is at its furthest: every other one to the other side. */
export const jerked = (f: Fate, j: number) => Math.round(f.maul!.from + HOLD + (WRING - HOLD) * (j + .5) / 8);
/** About where the teeth are while they hold on. It is worked out from the recording alone, so that drops fly from there whatever is drawn. */
export function teeth(r: Recording, f: Fate, tick: number): [number, number, number] | undefined {
  const m = f.maul!, slot = indexOf(r).slot.get(m.by); if (slot === undefined || !pose(r, slot, m.from, frameAt(r, m.from), P)) return;
  // it leans back into its grip as it pulls
  const out = backed(f, tick) - .95 + .22 * smooth(tick - m.from, HOLD, HOLD + 18), side = .3 * wring(f, tick), s = Math.sin(m.toward), c = Math.cos(m.toward), [half, tall] = r.bodies[slot].dims;
  return [P[0] + s * out - c * side, P[1] - half - tall + gripHeight(f, tick), P[2] + c * out + s * side];
}
/** The same once it has torn something off and makes away with it, worked out the same way. A dog is drawn where the battle has it. */
export function maw(r: Recording, f: Fate, tick: number): [number, number, number] | undefined {
  const m = f.maul!, slot = indexOf(r).slot.get(m.by); if (slot === undefined || tick >= m.drop) return; const h = m.dog ? undefined : hunting(r, m.by, slot, tick), dx = h?.dx ?? 0, dz = h?.dz ?? 0, dy = h?.dy ?? 0; if (!pose(r, slot, tick, frameAt(r, tick), P)) return;
  let yaw = headed(); const x = P[0] + dx, z = P[2] + dz, on = tick - f.tick, reach = m.dog ? .68 : .95 - .3 * smooth(on, -2, 3) * (1 - smooth(on, 9, 18)) /* its head flies back as the limb gives */;
  // it still faces whoever it was for a moment: see bites in people.ts
  if (h) yaw += faces(h, Math.atan2(h.x - x, h.z - z) - yaw) * (1 - smooth(on, 0, 22));
  const side = m.dog ? 0 : .3 * wring(f, tick), s = Math.sin(yaw), c = Math.cos(yaw), y = P[1] + dy, low = y - r.bodies[slot].dims[0] - r.bodies[slot].dims[1] + gripHeight(f, f.tick);
  return [x + s * reach + c * side, m.dog ? y + .12 : low + (y + .2 - low) * smooth(on, 0, 14), z + c * reach - s * side];
}
