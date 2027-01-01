// A furnace on short legs. His clips are made by art/infernal/cinderborn.
import { ANIM, HZ } from '../../../sim/tune.ts';
import { usual, type Unit } from '../infernalPlay.ts';

const cinderborn: Unit = {
  // One loop of the run covers two of the walk: in between his feet leave the ground, which such legs need to get anywhere.
  gaits: [{ clip: 'Walk', stride: .638, upTo: 1.7 }, { clip: 'Run', stride: 1.276 }],
  acts: { [ANIM.climb]: { clip: 'Climb', by: 'time' }, [ANIM.crawl]: { clip: 'Crawl', by: 'distance', stride: .638 }, [ANIM.water]: { clip: 'Swim', by: 'time' }, [ANIM.leap]: 'Roll', [ANIM.capture]: 'Strike' },
  move(rig, look) {
    usual(rig, look, cinderborn);
    // Until he gets up he kicks and rocks on his furnace.
    const lain = (look.tick - look.since) / HZ - rig.seconds('Fall');
    if (!look.dead && look.state === 'fallen' && lain > 0) rig.play('Struggle', lain, 1, true);
  },
};
export default cinderborn;
