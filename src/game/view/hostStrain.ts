// What the clips of the Infernal Host leave to be worked out: a giant with a dwarf on his neck or one that sends a powder barrel back
// (the same table of moves as the forest golem's, see riding.ts and toss.ts), and the hands of whoever carries brushwood to a moat.
// It lies over the finished pose: the feet stay where the clips have them, and the arms bend to where the hands have to be.
import * as T from 'three';
import { TOSS } from '../../sim/fuse.ts';
import { ANIM } from '../../sim/tune.ts';
import type { Backs, Shakes } from './riding.ts';
import type { ClipRig, Joint, Look } from './infernalPlay.ts';
import { frameAt, pose, POSE } from '../recording.ts';

const { clamp, smoothstep: smooth } = T.MathUtils;
/** The moves are written in metres of the forest golem, which is 4.7 m tall. A model of the Host is 2 units tall. */
const UNIT = 2 / 4.7;
/** The middle the fists are measured from, above the chest joint, and the hollow at the back of the neck, from the neck joint. */
const MIDST = .06, NAPE = new T.Vector3(0, .06, -.1);
const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3(), N = new T.Vector3(), X = new T.Vector3(), Y = new T.Vector3(), E = new T.Vector3(), POLE = new T.Vector3();
const LEAN = new T.Euler(), P = new T.Quaternion(), Q = new T.Quaternion(), R = new T.Quaternion(), W = new T.Quaternion(), M = new T.Matrix4(), S = new T.Vector3(), IDLE = new T.Quaternion();
const at = (j: Joint, out: T.Vector3) => out.setFromMatrixPosition(j.world);
const facing = (j: Joint, out: T.Quaternion) => { j.world.decompose(S, out, X); return out; };
/** Turns a joint by `by`, given in the axes of the whole model. */
function turn(rig: ClipRig, j: Joint | undefined, by: T.Quaternion) {
  if (!j) return; const up = j.parent?.world ?? j.base; if (up) up.decompose(S, P, X); else P.identity();
  j.q.premultiply(P).premultiply(by).premultiply(P.invert()); rig.solve();
}
/** Two bones and the joint at their end go to `to`, as far as they reach, with the middle one out towards `pole`. */
function reach(rig: ClipRig, upper: Joint, lower: Joint, end: Joint, to: T.Vector3, pole: T.Vector3) {
  at(upper, A); at(lower, B); at(end, C); const a = A.distanceTo(B), b = B.distanceTo(C), L = clamp(A.distanceTo(to), Math.abs(a - b) + .02, (a + b) * .998);
  D.subVectors(to, A).normalize(); N.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); const x = (a * a + L * L - b * b) / (2 * L), y = Math.sqrt(Math.max(0, a * a - x * x));
  E.copy(D).multiplyScalar(x).addScaledVector(N, y); // where the elbow goes, from the shoulder
  turn(rig, upper, R.setFromUnitVectors(X.subVectors(B, A).normalize(), Y.copy(E).normalize())); at(lower, B); at(end, C);
  turn(rig, lower, R.setFromUnitVectors(X.subVectors(C, B).normalize(), Y.copy(D).multiplyScalar(L).add(A).sub(B).normalize()));
}
const arm = (rig: ClipRig, s: number) => { const j = rig.joints; return [j[`arm${s}`], j[`elbow${s}`], j[`hand${s}`] ?? j[`wrist${s}`]] as const; };
/** How near the arm is to a barrel on the ground, 0 to 1, `k` ticks after he saw it. */
const grazes = (k: number) => smooth(k, TOSS.swat.at - 16, TOSS.swat.at - 1) * (1 - smooth(k, TOSS.swat.at + 1, TOSS.swat.at + 13));
/** Where the head of the Pit Lord's axe is on the resting model. */
const AXE = new T.Vector3(-.62, 1.98, .24);
const feet = [1, -1].map(() => ({ p: new T.Vector3(), q: new T.Quaternion(), knee: new T.Vector3() })), from = new T.Vector3(), to = new T.Vector3();

/** Stoops, rears and reaches back over his shoulders, or sweeps an arm along the ground. */
export function strain(rig: ClipRig, k: Shakes, /** a barrel his right arm has to reach, in the model, and how many ticks ago he saw it */ barrel?: { at: T.Vector3; age: number }) {
  const { joints: j } = rig, w = k.w, root = j.base ?? j.pelvis, near = barrel ? grazes(barrel.age) : 0;
  [1, -1].forEach((s, i) => { at(j[`foot${s}`], feet[i].p); facing(j[`foot${s}`], feet[i].q); at(j[`knee${s}`], feet[i].knee); });
  at(root, A); A.y += (k.hips * UNIT - .1 * near) * w; rig.place(root.name, A); rig.solve();
  // the belly takes a part of every turn, so that the chest does not break off the hips
  W.setFromEuler(near ? LEAN.set(k.ribs.x + .3 * near, k.ribs.y, k.ribs.z, 'YXZ') : k.ribs); turn(rig, j.spine, Q.copy(IDLE).slerp(W, .4 * w)); turn(rig, j.chest, Q.copy(IDLE).slerp(W, .6 * w));
  W.setFromEuler(k.head); turn(rig, j.neck, Q.copy(IDLE).slerp(W, .4 * w)); turn(rig, j.head, Q.copy(IDLE).slerp(W, .6 * w));
  facing(j.chest, W); at(j.chest, from); from.y += MIDST; const chest = new T.Quaternion().copy(W).multiply(IN.copy(rest(j.chest)).invert());
  [1, -1].forEach((s, i) => {
    const [u, e, h] = arm(rig, s), high = smooth(k.fists[i].y, -.3, .5), on = w * k.reach[i]; if (!on) return;
    to.copy(k.fists[i]).multiplyScalar(UNIT).applyQuaternion(chest).add(from);
    const axe = s < 0 && near ? j.propAxe : undefined, long = axe ? at(h, C).distanceTo(AXE.clone().applyMatrix4(axe.matrix)) : .12;
    if (s < 0 && near) { at(u, A); to.lerp(X.subVectors(A, barrel!.at).normalize().multiplyScalar(long).add(barrel!.at), near); }
    at(h, C); to.lerpVectors(C, to, on); at(u, A); at(e, B);
    // the elbow comes round from where the clip has it
    N.addVectors(A, C).multiplyScalar(-.5).add(B).normalize(); POLE.set(s, .2 + .5 * high, -.6 + .9 * high).normalize().applyQuaternion(chest).lerp(N, 1 - on).normalize(); reach(rig, u, e, h, to, POLE);
    if (axe) { at(h, C); D.copy(AXE).applyMatrix4(axe.matrix).sub(C).normalize(); turn(rig, h, Q.copy(IDLE).slerp(R.setFromUnitVectors(D, X.subVectors(barrel!.at, C).normalize()), near * w)); }
  });
  [1, -1].forEach((s, i) => {
    const f = feet[i], foot = j[`foot${s}`]; at(j[`hip${s}`], A); POLE.copy(f.knee).sub(A).addScaledVector(D.subVectors(f.p, A).normalize(), -POLE.dot(D)).add(E.set(0, 0, .25));
    reach(rig, j[`hip${s}`], j[`knee${s}`], foot, f.p, POLE.clone()); facing(foot, P); turn(rig, foot, Q.copy(f.q).multiply(P.invert()));
  });
}
const IN = new T.Quaternion(), RESTS = new WeakMap<Joint, T.Quaternion>();
/** How a joint is turned on the resting model. */
function rest(j: Joint): T.Quaternion { let q = RESTS.get(j); if (!q) { q = new T.Quaternion(); M.copy(j.inverse).invert().decompose(S, q, X); RESTS.set(j, q); } return q; }

/** Where the neck of one is drawn and how his back is turned, for the dwarf who hangs there. `stood` is where the whole model stands. */
export function backOf(rig: ClipRig, stood: T.Matrix4, id: string, backs: Backs) {
  const { chest, neck } = rig.joints; M.multiplyMatrices(stood, chest.world); const turned = new T.Quaternion(); M.decompose(S, turned, X); turned.multiply(Q.copy(rest(chest)).invert());
  backs.set(id, { neck: at(neck, new T.Vector3()).add(Y.copy(NAPE).applyQuaternion(facing(chest, W).multiply(Q))).applyMatrix4(stood), turn: turned });
}

/** Down to the ground for the bundle and up with it, by how far he is through that. The clip of the Chain Fiend does it by itself. */
const bends = (k: number) => smooth(k, 0, .1) * (1 - smooth(k, .15, .3));
const stoop: Shakes = { w: 1, ribs: new T.Euler(0, 0, 0, 'YXZ'), hips: 0, head: new T.Euler(0, 0, 0, 'YXZ'), fists: [new T.Vector3(), new T.Vector3()], reach: [0, 0] };
/** The bundle of brushwood somebody has in his arms: both hands go to it from either side, a little under it, until he lets go. */
export function carries(rig: ClipRig, l: Look, stood: T.Matrix4) {
  const r = l.rec; if (!r) return; const a = new Float32Array(POSE), fi = frameAt(r, l.tick), mid = new T.Vector3(), lies = new T.Quaternion(); let near = l.size * 1.5, long = 0, thick = 0;
  for (const b of r.bodies) if (b?.type === 'fascine' && b.slot >= 0 && l.tick >= b.born && l.tick < b.died && pose(r, b.slot, l.tick, fi, a)) { const d = Math.hypot(a[0] - l.at.x, a[2] - l.at.z); if (d < near) { near = d; long = b.dims[1]; thick = b.dims[0]; mid.set(a[0], a[1], a[2]); lies.set(a[3], a[4], a[5], a[6]); } }
  if (!long) return; const throws = l.code === ANIM.throw, on = throws ? 1 - smooth(l.phase, .5, .62) : l.phase < .3 ? smooth(l.phase, .05, .12) : 1, down = throws || l.kind === 'chainFiend' ? 0 : bends(l.phase), lean = throws && l.kind !== 'chainFiend' ? .3 * smooth(l.phase, .35, .55) * (1 - smooth(l.phase, .7, 1)) - .16 * smooth(l.phase, 0, .25) * (1 - smooth(l.phase, .3, .5)) : 0;
  if (down || lean) { stoop.ribs.x = 1.05 * down + lean; stoop.hips = -.62 * down; stoop.head.x = -.35 * down; strain(rig, stoop); }
  if (!on) return; const back = new T.Matrix4().copy(stood).invert(), over = mid.y > l.at.y + l.size * .9, grip = Math.min(long * .32, l.size * .34), side = A.set(0, 1, 0).applyQuaternion(lies).clone(), left = E.set(1, 0, 0).transformDirection(stood).dot(side) >= 0 ? 1 : -1;
  for (const s of [1, -1]) {
    const [u, e, h] = arm(rig, s); if (!u || !e || !h) continue; to.copy(mid).addScaledVector(side, s * left * grip); to.y -= thick * .8; to.applyMatrix4(back); if (!over) to.z -= .05; at(h, C); to.lerpVectors(C, to, on); POLE.set(s * .8, over ? .1 : -.7, -.5); reach(rig, u, e, h, to, POLE);
  }
}
