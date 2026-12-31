// A furnace on short legs. His clips are made by art/infernal/cinderborn.
import { ANIM, HZ } from '../../../sim/tune.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

/** Seconds from his feet into a fall, and from getting up into the next step. */
const INTO = .13;

const cinderborn: Unit = {
  // One loop of the run covers two of the walk, which is as far as such legs reach without leaving the ground.
  gaits: [{ clip: 'Walk', stride: .638, upTo: 1.7 }, { clip: 'Run', stride: 1.276 }],
  acts: { [ANIM.climb]: { clip: 'Climb', by: 'time' }, [ANIM.crawl]: { clip: 'Crawl', by: 'distance', stride: .638 }, [ANIM.water]: { clip: 'Swim', by: 'time' }, [ANIM.leap]: 'Roll', [ANIM.capture]: 'Strike' },
  move(rig, look) {
    const from = change(look), was = from !== undefined && look.before(from);
    choose(rig, look);
    // The shared player does not blend between standing and lying, and his run would snap into the fall.
    if (!was) return;
    const now = rig.keep(), k = (look.tick - from - 1) / HZ / INTO;
    rig.reset(); choose(rig, was);
    if (was.standing === look.standing) { rig.ease(now, 1); return; }
    rig.ease(now, k * k * (3 - 2 * k));
  },
};
export default cinderborn;

/** The last tick before he fell, died or stood up again, while that is still fresh. */
function change(look: Look) {
  const back = Math.ceil(INTO * HZ), lies = (l: Look) => l.dead || l.state === 'fallen' || l.state === 'recovering', now = lies(look);
  for (let t = look.tick - 1; t > look.tick - 1 - back && t >= look.body.born; t--) { const l = look.before(t); if (!l) return undefined; if (lies(l) !== now) return t; }
  return undefined;
}

function choose(rig: ClipRig, look: Look) {
  usual(rig, look, cinderborn);
  const s = (look.tick - look.since) / HZ;
  if (look.dead) {
    // Killed where he already lay, he does not fall again, but the fire still goes out one vent after another.
    const died = look.last('down')?.tick ?? look.body.died, lay = Number.isFinite(died) ? look.then(died - 1) : undefined;
    if (lay && 1 - 2 * (lay[3] ** 2 + lay[5] ** 2) < .6) rig.play('Death', .9 + (look.tick - died) / HZ);
  } else if (look.state === 'fallen' && s > rig.seconds('Fall')) rig.play('Struggle', s - rig.seconds('Fall'), 1, true); // Until he gets up he kicks and rocks on his kettle.
}
