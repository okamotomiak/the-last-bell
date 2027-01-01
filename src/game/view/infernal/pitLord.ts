import { pullPost } from '../hostStrain.ts';
import * as T from 'three';
import { ANIM, HZ } from '../../../sim/tune.ts';
import { frameAt } from '../../recording.ts';
import { strikeTurn } from '../hostMotion.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

/** Seconds between two times he may roar while he waits, and how long he has to have stood by then. */
const QUIET = 13, STILL = 1.5;
const chance = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
/** The tick this blow began, from the wind-up the recording keeps for a blow at somebody. */
function began(l: Look) {
  const { rec, body } = l; if (!rec) return 0;
  for (let i = frameAt(rec, l.tick); i >= 0 && rec.frames[i].tick > l.tick - 150; i--)
    for (const e of rec.frames[i].exchanges ?? []) if (e.from === body.slot && e.result === 'windup' && e.tick <= l.tick) return e.tick;
  return 0;
}
/** Nothing in the simulation tells when he steadies the others, so he does it whenever he has stood idle for a while. */
function roars(rig: ClipRig, l: Look) {
  if (l.code !== ANIM.move || !l.rec || l.speed > .3) return;
  const own = l.time + chance(l.body.slot) * QUIET, t = own % QUIET; if (t > rig.seconds('Roar')) return;
  const start = l.tick - t * HZ, was = l.then(start - STILL * HZ), at = l.then(start);
  if (!was || !at || Math.floor(at[8] + .001) !== ANIM.move || Math.hypot(was[0] - at[0], was[2] - at[2]) > .15 || Math.hypot(l.at.x - at[0], l.at.z - at[2]) > .4) return;
  rig.play('Roar', t);
}
const { smoothstep } = T.MathUtils, UP = new T.Vector3(0, 1, 0), P = new T.Quaternion(), B = new T.Quaternion(), Y = new T.Quaternion();
/** Walls get the edge, people the seal: over the right shoulder or the left. Both end on the ground, so they reach someone lying there too. */
const blow = (l: Look) => l.state === 'breach' ? 'Chop' : chance(began(l)) < .5 ? 'Strike' : 'Strike2';
/** The shoulders follow a target that has moved to one side since he wound up. His feet stay where they stand. */
function follows(rig: ClipRig, l: Look, k: number, weight = 1) {
  if (!l.rec || l.state === 'breach') return;
  const turn = T.MathUtils.clamp(strikeTurn(l.rec.frames, l.body.slot, frameAt(l.rec, l.tick), l.tick), -.8, .8) * (smoothstep(k, .18, .485) - smoothstep(k, .56, .99)) * weight; if (!turn) return;
  P.copy(rig.joints.base.q);
  for (const [name, part] of [['spine', .45], ['chest', .55]] as const) { const { q } = rig.joints[name]; B.copy(P).invert(); q.premultiply(P).premultiply(Y.setFromAxisAngle(UP, turn * part)); P.copy(q); q.premultiply(B); }
}
/** A blow that kills is over for the simulation as it lands: the axe still goes to the ground and comes up again. */
function carry(rig: ClipRig, l: Look) {
  const was = l.previous(60); if (was?.code !== ANIM.strike) return false;
  const from = Math.round(was.at), end = l.before(from - 1), a = l.then(from - 13), b = l.then(from - 5);
  if (!end || !a || !b || end.code !== was.code || end.phase < .5 || end.state === 'fallen' || end.state === 'recovering') return false;
  const at = end.phase + (l.tick - from + 1) * T.MathUtils.clamp((b[8] - a[8]) / 8, .01, .03), weight = 1 - smoothstep(at, .8, 1); if (at >= 1) return false;
  rig.phase(blow(end), at, weight); follows(rig, end, at, weight); return true;
}
const unit: Unit = {
  finish: pullPost,
  // Two steps of his are 2.3 m.
  gaits: [{ clip: 'Walk', stride: 2.275 }], blend: .2, follow: false,
  // his arms are brought to the brushwood in hostStrain.ts, and a stone on the ground is put aside with the axe
  acts: { [ANIM.push]: { clip: 'Repair', by: 'time', only: () => false }, [ANIM.throw]: { clip: 'Repair', only: () => false } },
  move(rig, l) {
    usual(rig, l, unit);
    if (l.standing || l.dead) return;
    if (l.code === ANIM.strike) {
      rig.phase(blow(l), l.phase); follows(rig, l, l.phase);
      const hit = l.ago('hurt'); if (hit < rig.seconds('Hit')) rig.add('Hit', hit, .6, j => !/^(hip|knee|foot|toe)/.test(j));
    } else if (l.code === ANIM.move && !carry(rig, l)) roars(rig, l);
  },
};
export default unit;
