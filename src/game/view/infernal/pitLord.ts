import { ANIM, HZ } from '../../../sim/tune.ts';
import { frameAt } from '../../recording.ts';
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
const unit: Unit = {
  // Two steps of his are 2.3 m.
  gaits: [{ clip: 'Walk', stride: 2.275 }], blend: .2,
  move(rig, l) {
    usual(rig, l, unit);
    if (l.standing || l.dead) return;
    // Walls get the edge, people the seal: over the right shoulder or the left.
    if (l.code === ANIM.strike) rig.phase(l.state === 'breach' ? 'Chop' : chance(began(l)) < .5 ? 'Strike' : 'Strike2', l.phase); else roars(rig, l);
    const hit = l.ago('hurt'); if (l.code === ANIM.strike && hit < rig.seconds('Hit')) rig.add('Hit', hit, .6, j => !/^(hip|knee|foot|toe)/.test(j));
  },
};
export default unit;
