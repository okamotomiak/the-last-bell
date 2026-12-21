// Geometry shared by the 3D and elevation editors. All edits go into the
// ordinary yard blueprint, so there is no second copy of the player’s build.
import {
  cableError,
  wheels,
  withWheels,
  MAX_SLACK,
  cleanRig,
  knotAt,
  sizeOf,
  wireError,
  type Blueprint,
  type Fastening,
  type Piece,
  type Rig,
  type Scenario,
  type V3,
} from '../sim/model.ts';
import { dist } from '../sim/math.ts';

export type Knot = { id: string; point: V3 };
export type End = 'a' | 'via' | 'b' | number;
export function knots(f: Fastening) {
  const c = f.cable!;
  return [
    { id: f.a, point: c.a, end: 'a' as const },
    ...wheels(c).map((w,i)=>({...w,end:i || ('via' as const)})),
    { id: f.b, point: c.b, end: 'b' as const },
  ];
}
export const knotWorld = (pieces: Piece[], k: Knot) =>
  knotAt(
    pieces.find((p) => p.id === k.id)!,
    k.point,
  );
export function lengthOf(pieces: Piece[], f: Fastening) {
  const pts = knots(f).map((k) => knotWorld(pieces, k));
  return pts.slice(1).reduce((n, v, i) => n + dist(pts[i], v), f.cable!.slack ?? 0);
}
export function connect(bp: Blueprint, a: Knot, b: Knot, via?: Knot, reserved: ReadonlySet<string> = new Set()): Fastening {
  let n = bp.fastenings.length + 1;
  while (reserved.has('line-' + n) || bp.fastenings.some((f) => f.id === 'line-' + n)) n++;
  return { id: 'line-' + n, kind: 'rope', a: a.id, b: b.id, cable: { a: a.point, b: b.point, ...(via && { via }) } };
}
export function wireShift(rig: Rig, x: number, z: number): Rig {
  const wire = rig.wire;
  return {
    ...rig,
    dx: rig.dx + x,
    dz: rig.dz + z,
    ...(wire && { wire: [wire[0] + x, wire[1] + z, wire[2] + x, wire[3] + z] as Rig['wire'] }),
  };
}
export function addPulley(f: Fastening, k: Knot): Fastening {
  return {...f, cable:withWheels(f.cable!, [...wheels(f.cable), k])};
}
export function removePulley(f: Fastening, index: number): Fastening {
  return {...f, cable:withWheels(f.cable!, wheels(f.cable).filter((_,i)=>i!==index))};
}
export function rehang(bp: Blueprint, f: Fastening, end: End, k: Knot): Fastening {
  const cable = { ...f.cable! };
  if (end === 'via' || typeof end === 'number') {
    const path = wheels(cable);
    path[end === 'via' ? 0 : end] = k;
    return {...f, cable:withWheels(cable,path)};
  }
  const a = bp.pieces.find((p) => p.id === f.a)!,
    to = bp.pieces.find((p) => p.id === k.id)!;
  const rig = end === 'a' && f.rig?.wire ? wireShift(f.rig, a.x - to.x, a.z - to.z) : f.rig;
  return { ...f, rig, [end]: k.id, cable: { ...cable, [end]: k.point } };
}
export function drawWire(p: Piece, f: Fastening, from: V3, to: V3): Fastening {
  const wire: Rig['wire'] = [from[0] - p.x, from[2] - p.z, to[0] - p.x, to[2] - p.z];
  // Moving a stake on a saved release must keep its original action.
  const release = f.rig?.lift || f.rig?.weight || (f.rig?.mode === 'wire' && f.rig.payout === undefined);
  const rig = f.cable && !release
    ? { payout: f.rig?.payout ?? Math.min(3, MAX_SLACK - (f.cable.slack ?? 0)) }
    : f.rig;
  return { ...f, rig: cleanRig({ ...rig, mode: 'wire', threshold: 150, dx: 0, dz: 0, wire }) };
}
export function setLine(bp: Blueprint, sc: Scenario, f: Fastening): Blueprint | string {
  if (f.cable) {
    const issue = cableError(f, bp.pieces);
    if (issue) return issue;
    const path = knots(f);
    if (
      bp.fastenings.some((q) => {
        if (!q.cable || q.id === f.id) return false;
        const points = knots(q);
        if (points.length !== path.length) return false;
        const same = (pt: Knot, i: number) => pt.id === path[i].id && dist(pt.point, path[i].point) < 0.015;
        return points.every(same) || points.reverse().every(same);
      })
    )
      return 'These points are already tied';
  }
  const a = bp.pieces.find((p) => p.id === f.a);
  if (!a) return 'Choose a piece in the yard';
  const error = f.rig && wireError(a, sc, f.rig);
  if (error) return error;
  const update = bp.fastenings.some((q) => q.id === f.id);
  return { ...bp, fastenings: update ? bp.fastenings.map((q) => (q.id === f.id ? f : q)) : [...bp.fastenings, f] };
}
export function spine(p: Piece) {
  const size = sizeOf(p),
    axis = size[1] > size[0] ? 1 : 0;
  const half = size[axis] / 2;
  return (t: number): Knot => {
    const point: V3 = [0, 0, 0];
    point[axis] = t * half;
    return { point, id: p.id };
  };
}
