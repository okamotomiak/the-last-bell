import * as T from 'three';
import { ANIM, HZ } from '../../../sim/tune.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

const { smoothstep } = T.MathUtils, REST = 14;
/** A steady number from 0 to 1 for a pair of whole numbers, so that every hound, and every bite, goes its own way. */
const chance = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Lays a clip over the ordinary choice, and a flinch over that again. */
function over(rig: ClipRig, l: Look, clip: string, at: number, weight: number, loop = false) {
  if (weight <= 0) return;
  rig.play(clip, at, weight, loop); const hit = l.ago('hurt'); if (hit < rig.seconds('Hit')) rig.add('Hit', hit, weight);
}

/** Nobody told it where to go: it stands and tastes the air, and now and then puts its nose to the ground. */
function waiting(rig: ClipRig, l: Look, calm: number) {
  const at = l.time + chance(l.body.slot, 1) * REST, turn = Math.floor(at / REST), t = at - turn * REST;
  if (chance(l.body.slot, turn) < .6) over(rig, l, 'Scent', t - 4, smoothstep(t, 4, 4.7) * (1 - smoothstep(t, 9.6, 10.3)) * calm * (1 - smoothstep(l.speed, .05, .35)), true);
}

/** The first tick of the blow it is in. Bites run at different paces, so this looks back to where the phase began instead of working it out. */
function began(l: Look) {
  let t = Math.ceil(l.tick), k = l.phase;
  for (const least = t - 200; t > least; t--) { const a = l.then(t - 1); if (!a || Math.floor(a[8] + .001) !== l.code || a[8] - l.code > k + .05) break; k = a[8] - l.code; }
  return t;
}

/** Two ways to bite, by the tick the bite began. One that killed is carried through as the same one. */
function biting(l: Look) {
  let blow: Look | undefined = l;
  if (l.code === ANIM.move) { const was = l.previous(60); blow = was?.code === ANIM.strike ? l.before(Math.round(was.at) - 1) : undefined; }
  return !!blow && blow.code === ANIM.strike && chance(l.body.slot, began(blow)) < .5;
}

const unit: Unit = {
  // metres to one loop: two, four, three and three strides
  gaits: [{ clip: 'Walk', stride: 2.2, upTo: 1.3 }, { clip: 'Trot', stride: 5.68, upTo: 2.6 }, { clip: 'Canter', stride: 5.4, upTo: 3.6 }, { clip: 'Gallop', stride: 7.05 }],
  move(rig, l) {
    usual(rig, l, biting(l) ? maul : unit);
    if (l.dead) return;
    if (l.state === 'fallen') {
      const t = (l.tick - l.since) / HZ - rig.seconds('Fall');
      if (t > 0) rig.play('Struggle', t, smoothstep(t, 0, .3), true);
      return;
    }
    if (l.state === 'recovering' || l.code !== ANIM.move) return;
    const was = l.previous(60), t = was ? (l.tick - was.at) / HZ : Infinity;
    if (l.speed < .35) waiting(rig, l, smoothstep(t, .4, .95));
    if (was?.code === ANIM.leap) { over(rig, l, 'Land', t, 1 - smoothstep(t, .22, .42)); }
  },
};
const maul: Unit = { ...unit, acts: { [ANIM.strike]: 'Maul' } };
export default unit;
