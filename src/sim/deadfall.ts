// The same parts flow through the ordinary editor, material ledger, physics
// and recording. Only the deck's release and the loose cargo differ.
import { nextId, sizeOf, type Deadfall, type Piece, type V3 } from './model.ts';
import { rot, add, qinv, sub, v, dist } from './math.ts';
import { positionOf, slope, rotationOf } from './suspension.ts';
import type { Body, Simulation } from './sim.ts';
import type RAPIER from '@dimforge/rapier3d-compat';

export function deadfallParts(kind: Deadfall, left: Piece, right: Piece, pieces: Piece[], count = 3): Piece[] {
  const yaw = slope(left, right);
  const z = kind === 'chute' ? 0.45 : 0;
  const deck: Piece = {
    id: nextId('plank', pieces),
    kind: 'plank',
    sling: { left: left.id, right: right.id, deadfall: kind },
    yaw: (yaw * 180) / Math.PI,
    x: (left.x + right.x) / 2 + Math.sin(yaw) * z,
    z: (left.z + right.z) / 2 + Math.cos(yaw) * z,
    y: Math.min(left.y + sizeOf(left)[1] / 2, right.y + sizeOf(right)[1] / 2) - (kind === 'grate' ? 1.05 : 0.55),
  };
  const parts = [deck];
  const n = Math.max(1, Math.min(4, Math.round(count) || 3));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.62;
    parts.push({
      id: nextId('stone', [...pieces, ...parts]),
      kind: 'stone',
      cargo: deck.id,
      yaw: deck.yaw,
      x: deck.x + x * Math.cos(yaw),
      z: deck.z - x * Math.sin(yaw),
      y: deck.y + 0.34,
    });
  }
  return parts;
}

export function deadfallTrigger(deck: Piece) {
  const a = (deck.yaw * Math.PI) / 180;
  const lead = deck.sling?.deadfall === 'grate' ? 0.7 : 3.2;
  return { dx: +(Math.sin(a) * lead).toFixed(3), dz: +(Math.cos(a) * lead).toFixed(3) };
}

// A chute keeps its pivots after release. These are separate from the
// releasable ropes so a damaged post also frees its end of the hinge.
export function tipJoint(sim: Simulation, p: Piece, deck: Body) {
  if (p.sling?.deadfall !== 'chute') return;
  deck.rb.setAngularDamping(9);
  for (const [i, id] of [p.sling.left, p.sling.right].entries()) {
    const post = sim.body(id);
    if (!post) continue;
    const edge: V3 = [i ? 1.24 : -1.24, 0, -0.45];
    const pivot = add(positionOf(p), rot(rotationOf(p), edge));
    const local = rot(qinv(sim.rotation(post)), sub(pivot, sim.pos(post)));
    sim.w.createImpulseJoint(sim.R.JointData.spherical(v(local), v(edge)), post.rb, deck.rb, true);
    // The front check lines take up slack as the chute tips. Limit travel
    // using the actual moving post rather than pinning a world-space angle.
    const top: V3 = [0, post.dims[1] / 2 - 0.14, 0];
    const grip: V3 = [i ? 1.02 : -1.02, 0, 0.34];
    const limit: V3 = [grip[0], -0.79 * Math.sin(0.63), 0.79 * Math.cos(0.63) - 0.45];
    const length = dist(add(sim.pos(post), rot(sim.rotation(post), top)), add(positionOf(p), rot(rotationOf(p), limit)));
    sim.w.createImpulseJoint(sim.R.JointData.rope(length, v(top), v(grip)), post.rb, deck.rb, true);
  }
}

export function catchDeck(sim: Simulation, p: Piece, deck: Body) {
  const joints: RAPIER.ImpulseJoint[] = [];
  const supports: { body: Body; local: V3; pivot: V3 }[] = [];
  const sling = p.sling!;
  const grate = sling.deadfall === 'grate';
  const cargo = sim.bp.pieces.filter((q) => q.cargo === p.id);
  for (const [i, id] of [sling.left, sling.right].entries()) {
    const post = sim.body(id);
    if (!post) continue;
    const local: V3 = [0, post.dims[1] / 2 - 0.14, 0];
    const pivot = add(sim.pos(post), rot(sim.rotation(post), local));
    supports.push({ body: post, local, pivot });
    for (const z of grate ? [-0.34, 0.34] : [0.34]) {
      const grip: V3 = [i ? 1.02 : -1.02, 0, z];
      const end = add(positionOf(p), rot(rotationOf(p), grip));
      const rope = sim.R.JointData.rope(dist(pivot, end), v(local), v(grip));
      joints.push(sim.w.createImpulseJoint(rope, post.rb, deck.rb, true));
    }
  }
  // A shallow retaining lip keeps round stones in their seats while the
  // timber flexes. The same release frees them, without imparting velocity.
  for (const rock of cargo) {
    const ball = sim.body(rock.id);
    if (!ball) continue;
    const seat = rot(qinv(rotationOf(p)), sub(positionOf(rock), positionOf(p)));
    const pocket = sim.R.JointData.rope(0.022, v(seat), v([0, 0, 0]));
    joints.push(sim.w.createImpulseJoint(pocket, deck.rb, ball.rb, true));
  }
  const mass = deck.rb.mass() + cargo.reduce((m, q) => m + (sim.body(q.id)?.rb.mass() ?? 0), 0);
  return { supports, joints, length: 0, tension: (mass * sim.T.gravity) / (grate ? 2 : 4) };
}
