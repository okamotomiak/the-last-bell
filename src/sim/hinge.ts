import { axisQ, qinv, qmul, rot, sub } from './math.ts';
import { deckFoot, knotAt, obb, pieceQ, sizeOf, touch, type Piece, type V3 } from './model.ts';

// The axle follows the leaf's width even when a saved assembly is turned.
// A deck hinges on its bottom edge so the closing edge clears the post.
// On the ground, a positive angle lifts the local +X end of the leaf.
export function hingeSeat(a: Piece, b: Piece | null, contact: V3) {
  const leaf = b && (b.kind === 'plank' || (a.kind === 'post' && b.kind !== 'post')) ? b : a;
  const rotLeaf = pieceQ(leaf);
  const frame = qmul(rotLeaf, axisQ([0, 1, 0], -Math.PI / 2));
  const point = b ? touch(obb(a), obb(b)) ?? contact : contact;
  const local = rot(qinv(rotLeaf), sub(point, [leaf.x, leaf.y, leaf.z]));
  if (leaf.kind === 'plank' && !leaf.gear) {
    const [length, thick, width] = sizeOf(leaf);
    if (!b) {
      return { leaf, at: knotAt(leaf, deckFoot(leaf)), frame };
    } else if (Math.abs(local[0]) < length / 2 - .32 && Math.abs(local[2]) > width / 2 - .2) {
      // Joined by a long side, the axle runs along that side so the deck swings down off it.
      return { leaf, at: knotAt(leaf, [local[0], -thick / 2, Math.sign(local[2]) * width / 2]), frame: rotLeaf };
    } else if (Math.abs(local[0]) > length / 2 - .32) {
      local[0] = Math.sign(local[0]) * length / 2;
    }
    local[1] = -thick / 2;
    local[2] = 0;
  }
  return { leaf, at: knotAt(leaf, local), frame };
}
