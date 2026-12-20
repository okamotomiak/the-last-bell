// The latch and the two stays have different jobs. Cutting the latch leaves
// two tension-only constraints on the free rigid body. No scripted swing path.
import { tipJoint } from './deadfall.ts';
import { add, dist, qinv, qmul, rot, sub, ZUP } from './math.ts';
import { groundUnder, obb, type Box, pieceQ, sizeOf, type Piece, type V3 } from './model.ts';
import type { Simulation } from './sim.ts';

export type Load = 'beam' | 'stone' | 'plank';
export const slope = (l: Piece, r: Piece) => Math.atan2(l.z - r.z, r.x - l.x);
export const rotationOf = (p: Piece) => p.kind === 'beam' ? qmul(pieceQ(p), ZUP) : pieceQ(p);
export const positionOf = (p: Piece): V3 => [p.x,p.y,p.z];
const height = (p: Piece) => sizeOf(p)[1] / 2 - (p.tree ? .32 : .14);
const vector = ([x,y,z]: V3) => ({x,y,z});

export function linesFor(load: Piece, pieces: Piece[]) {
  if (!load.sling) return [];
  const a = pieces.find(p => p.id === load.sling!.left);
  const b = pieces.find(p => p.id === load.sling!.right);
  if (!a || !b || a.kind !== 'post' || b.kind !== 'post' || a === b) return [];
  const span = Math.hypot(b.x-a.x,b.z-a.z);
  if (span < .1) return [];
  const grip = sizeOf(load)[0] * .34;
  return [a,b].map((anchor,i) => {
    const sign = i ? 1 : -1;
    const inset = anchor.tree ? Math.min(1.48, span/2 - grip) : 0;
    const pivot: V3 = [anchor.x - sign * inset * (b.x-a.x)/span,
      anchor.y + height(anchor), anchor.z - sign * inset * (b.z-a.z)/span];
    const local = rot(qinv(pieceQ(anchor)), sub(pivot, positionOf(anchor)));
    const hand: V3 = load.kind === 'beam' ? [0, -sign*grip, 0] : [sign*grip,0,0];
    const end = add(positionOf(load),rot(rotationOf(load),hand));
    return { anchor, pivot, local, hand, end, length: dist(pivot,end) };
  });
}

/** Called only after both roots have entered the world. Rapier also removes
 * a line if its tree breaks, leaving the other end free to twist. */
export function suspend(sim: Simulation, p: Piece) {
  const load = sim.body(p.id);
  if (!load) return;
  if (p.sling?.deadfall) {
    tipJoint(sim,p,load);
    load.rb.enableCcd(true);
    return;
  }
  for (const line of linesFor(p,sim.bp.pieces)) {
    const tree = sim.body(line.anchor.id);
    if (!tree) continue;
    const rope = sim.R.JointData.rope(line.length,vector(line.local),vector(line.hand));
    sim.w.createImpulseJoint(rope,tree.rb,load.rb,true);
  }
  load.rb.enableCcd(true);
  load.rb.setLinearDamping(.16);
  load.rb.setAngularDamping(.85);
}

// Use terrain under the load, including raised banks. The bottom of an
// upper post in a stack says nothing about the ground below the swing.
export function swingGap(kind: Load, left: Piece, right: Piece, terrain: Box[]) {
  const x = (left.x + right.x) / 2,
    z = (left.z + right.z) / 2;
  const centre: Piece = {
    id: '',
    kind,
    x,
    y: 0,
    z,
    yaw: (slope(left, right) * 180) / Math.PI,
    sling: { left: left.id, right: right.id },
  };
  const top = (left.y + height(left) + right.y + height(right)) / 2;
  const floor = groundUnder(obb(centre), terrain);
  const radius = sizeOf(centre)[1] / 2;
  return { top, floor, radius, space: top - floor };
}

/** Set the desired low point first, then pull the load back along the arc.
 * The first selected anchor determines the direction of travel. */
export function hungPiece(
  id: string,
  kind: Load,
  left: Piece,
  right: Piece,
  angle = 62,
  clearance = 0.94,
  terrain: Box[] = [],
): Piece {
  const yaw = slope(left, right);
  const { top, space } = swingGap(kind, left, right, terrain);
  const drop = Math.max(0.4, space - clearance);
  const theta = (angle * Math.PI) / 180,
    back = drop * Math.sin(theta);
  return {
    id,
    kind,
    sling: { left: left.id, right: right.id },
    yaw: (yaw * 180) / Math.PI,
    x: (left.x + right.x) / 2 - Math.sin(yaw) * back,
    y: top - drop * Math.cos(theta),
    z: (left.z + right.z) / 2 - Math.cos(yaw) * back,
  };
}

// The stored ground fastening is the trigger, not a pin through the load.
// Hand-built traps use an ordinary post. Older plans and prefabricated tree
// rigs use a rooted winch so their saved piece counts and costs stay valid.
export function retainerFor(load: Piece, pieces: Piece[], terrain: Box[]) {
  const anchor = load.sling?.rear ? pieces.find(p => p.id === load.sling!.rear) : undefined;
  const angle = load.yaw * Math.PI / 180;
  const x = anchor?.x ?? load.x - 1.45 * Math.sin(angle);
  const z = anchor?.z ?? load.z - 1.45 * Math.cos(angle);
  const floor = anchor ? anchor.y - sizeOf(anchor)[1]/2 :
    groundUnder(obb({x,y:0,z,kind:'post',yaw:0}),terrain);
  const y = anchor ? anchor.y + height(anchor) - .08 : Math.max(floor+.55,load.y+1.35);
  const pivot: V3 = [x,y,z];
  const local = anchor ? rot(qinv(pieceQ(anchor)),sub(pivot,positionOf(anchor))) : pivot;
  const hand: V3 = [0,0,0];
  const end = positionOf(load);
  return {anchor,pivot,local,hand,end,length:dist(pivot,end)};
}
