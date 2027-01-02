// Freestanding, player-built masonry only. Map fortifications have their own
// bearing and collapse model in stonework.ts. A round shot is not a wall.
import type { Body, Link, Simulation } from './sim.ts';
import { SPEC, type V3 } from './model.ts';
import type { Tune } from './tune.ts';
import { knock } from './shards.ts';
import { v } from './math.ts';

export function wallStone(b: Body) {
  return (b.kind === 'stone' || b.kind === 'wedge') && !b.frame && !b.round &&
    !b.parent?.startsWith('masonry-') && (b.type === 'stone' || b.type === 'block' || b.type === 'wedge');
}

const STOCK = SPEC.stone.size[1] * SPEC.stone.size[2];
const GREAT = SPEC.block.size[1] * SPEC.block.size[2] / STOCK;
const TAPER = .8;

/** Smallest section a crack has to cross. A stock bed is 50 × 50 cm.
 * A wedge tapers towards the inside of the ring. Rotation does not change
 * the section. Do not turn already broken chips into zero-cost paths. */
export function stoneSection(b: Body) {
  const [x, y, z] = b.dims;
  return Math.max(.25, Math.min(x * y, y * z, x * z) / STOCK * (b.kind === 'wedge' ? TAPER : 1));
}

// Cut blocks of equal dimensions should survive the same landing, including
// counterweights. Interpolate between the two stock impact ratings. The
// arch has its own calibrated impact rating from wedge-on-wedge contact.
export function stoneImpact(b: Body, T: Tune) {
  const area = stoneSection(b);
  if (b.kind === 'wedge') return T.splitBlock * (area / TAPER);
  if (area <= 1) return T.splitStone * area;
  if (area >= GREAT) return T.splitBlock * (area / GREAT);
  return T.splitStone + (T.splitBlock - T.splitStone) * (area - 1) / (GREAT - 1);
}

/** A mason's prop makes a piece that still stands half again as strong, and as long as it stands. */
export const PROP = 1.5;
export const firm = (b: Body) => b.braced === true && !b.shifted ? PROP : 1;

/** A shock travels through the joints. A broad bed takes more to jar loose. */
export const bedScale = (b: Body) => wallStone(b) ? Math.sqrt(stoneSection(b)) * firm(b) : 1;
const lost = (l: Link) => l.bond?.damage ?? l.pried ?? 0;

/** A lone joint can be cheaper to knock out than cutting through the stone.
 * A whole course tied together spreads the load. The same estimate drives
 * route selection and the choice of where to strike. */
export function resistance(S: Simulation, b: Body, hit: number) {
  const section = stoneSection(b), stone = section * S.T.stoneStrength;
  let count = 0, anchored = false, weakest: Link | undefined, work = 0, blows = 0;
  const bed = .55 * Math.sqrt(section) * S.T.fastenStrength * firm(b);
  for (const l of S.links) {
    if (l.a !== b && l.b !== b) continue;
    if (l.kind !== 'mortar') { anchored = true; continue; }
    count++;
    const cost = (1 - Math.min(1, lost(l))) * bed;
    work += cost;
    blows += Math.max(1, Math.ceil(cost / hit - 1e-12));
    if (!weakest || lost(l) > lost(weakest)) weakest = l;
  }
  const solid = stone * (1 + .08 * Math.min(count, 4));
  const left = solid * firm(b) * (1 - b.wear);
  if (weakest && !anchored && blows < Math.ceil(left / hit - 1e-12))
    return { work, solid, joint: weakest, bed };
  return { work: left, solid, joint: undefined, bed };
}

/** Hit is the fraction of an ordinary loose stone removed by this blow.
 * A mortar strike leaves the block intact. Its next movement is physical. */
export function hitStone(S: Simulation, b: Body, hit: number, by: string, how: string, at: V3, shove?: V3) {
  const { joint, bed, solid } = resistance(S, b, hit);
  if (joint) {
    const damage = lost(joint) + hit / bed;
    if (joint.bond) joint.bond.damage = damage;
    else joint.pried = damage;
    if (damage >= 1 - 1e-12) S.release(joint, by, joint.limit, 'Hammered the mortar out of the joint');
    else S.emit('chip', b.id, 'The mortar is cracking', at, { other: by, power: hit * joint.limit });
  } else if (S.damage(b, hit / solid, by, how, at)) return true;
  else if (hit / solid >= .1) knock(S, b, at, by, hit / solid);

  // A ram already delivers its own impulse. Loose blocks can slide or tip
  // under a heavy hand, but never move a fixed body or teleport a stone.
  if (shove && b.rb.isDynamic() && !S.links.some(l => l.a === b || l.b === b))
    b.rb.applyImpulseAtPoint(v(shove), v(at), true);
  return false;
}
