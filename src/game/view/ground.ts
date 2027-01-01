// Which yard the ground is made from. Every run has a scenario of its own, because the water in it changes while it plays, but the ground, the trees and the sky
// under it are those the player has just built on. Made anew they take seconds and leave the picture empty at the very moment the siege begins.
import { naturalWater, type Scenario } from '../../sim/model.ts';

type Ground = { key: string; s: Scenario };
let last: Ground | null = null;
const seen = new WeakMap<Scenario, Ground>();
/** The scenario that was first shown with this very yard, or this one when it is another yard. Dug ditches do not count: the ground is told about those for each picture. */
export function groundOf(s: Scenario): Scenario {
  const had = seen.get(s); if (had) return (last = had).s;
  const key = JSON.stringify({ ...s, starter: 0, moats: naturalWater(s) }); if (last?.key !== key) last = { key, s: s.moats?.some(m => 'id' in m) ? { ...s, moats: naturalWater(s) } : s };
  seen.set(s, last); return last.s;
}
