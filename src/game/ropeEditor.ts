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
import { add, dist, dot, mul, sub } from '../sim/math.ts';
import { ring, withGear } from '../sim/fittings.ts';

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

/** A spot along a line: `leg` counts its spans from knot A, `t` runs from 0 to 1 along that span. */
export type LineSpot = { id: string; leg: number; t: number };
/** Where an end is about to be tied: a knot on a part, or with `line` a world point on that line. */
export type Hold = Knot & { line?: LineSpot };
export const onLine = (bp: Blueprint, line: LineSpot): Hold => ({ id: '', line, point: spotAt(bp.pieces, bp.fastenings.find((f) => f.id === line.id)!, line) });
export const isJoin = (p?: Piece) => ring(p?.gear?.kind);
export function spotAt(pieces: Piece[], f: Fastening, { leg, t }: Omit<LineSpot, 'id'>): V3 {
  const path = knots(f).map((k) => knotWorld(pieces, k));
  return add(path[leg], mul(sub(path[leg + 1], path[leg]), t));
}
const freshLine = (bp: Blueprint) => {
  let n = bp.fastenings.length + 1;
  while (bp.fastenings.some((f) => f.id === 'line-' + n)) n++;
  return 'line-' + n;
};
/** Puts a join in a line, so another line can be tied there. Each side is then a
 * line of its own, with its own load and its share of the slack. The side of
 * knot A keeps the name, its tripwire and any trigger cord. */
export function splitLine(bp: Blueprint, spot: LineSpot): { bp: Blueprint; knot: Knot } | string {
  const f = bp.fastenings.find((q) => q.id === spot.id && q.cable);
  if (!f?.cable || spot.leg > wheels(f.cable).length) return 'Pick a rope or chain to tie to.';
  const path = knots(f), at = spotAt(bp.pieces, f, spot);
  const ends = [path[spot.leg], path[spot.leg + 1]].map((k) => dist(knotWorld(bp.pieces, k), at));
  if (Math.min(...ends) < 0.12) return 'Tie it farther from the end of the rope, or straight to the part.';
  let n = 1;
  while (bp.pieces.some((p) => p.id === 'plank-' + n)) n++;
  const [x, y, z] = at.map((v) => +v.toFixed(6));
  const join = withGear({ id: 'plank-' + n, kind: 'plank', x, y, z, yaw: 0 }, 'ring');
  const knot: Knot = { id: join.id, point: [0, 0, 0] };
  const { a, b, slack = 0, material } = f.cable, pulleys = wheels(f.cable);
  const half = (from: V3, to: V3, over: typeof pulleys) => withWheels({ ...(material && { material }), a: from, b: to }, over);
  const first: Fastening = { ...f, b: join.id, cable: half(a, knot.point, pulleys.slice(0, spot.leg)) };
  const second: Fastening = { id: freshLine(bp), kind: 'rope', a: join.id, b: f.b, cable: half(knot.point, b, pulleys.slice(spot.leg)) };
  const pieces = [...bp.pieces, join];
  if (slack) {
    const [p, q] = [first, second].map((l) => lengthOf(pieces, l)), share = +((slack * p) / (p + q)).toFixed(6);
    first.cable!.slack = share;
    second.cable!.slack = +(slack - share).toFixed(6);
  }
  for (const l of [first, second]) {
    const issue = cableError(l, pieces);
    if (issue) return issue;
  }
  return { bp: { ...bp, pieces, fastenings: [...bp.fastenings.map((q) => (q === f ? first : q)), second] }, knot };
}
const flip = (f: Fastening): Fastening => ({
  ...f, a: f.b, b: f.a, cable: withWheels({ ...f.cable!, a: f.cable!.b, b: f.cable!.a }, [...wheels(f.cable)].reverse()),
});
/** One line again where a join has only two left, unless both sides have to stay apart. */
function rejoin(bp: Blueprint, id: string, lines: Fastening[]): Fastening | undefined {
  const [p, q] = lines, corded = (f: Fastening) => bp.pieces.some((s) => s.gear?.cords?.some((c) => c.line && c.to === f.id));
  if (p.cable!.material !== q.cable!.material) return;
  const own = (f: Fastening) => !!f.rig || corded(f);
  if (own(p) && own(q)) return;
  const [keep, gone] = own(q) ? [q, p] : [p, q];
  // A tripwire is measured from knot A.
  if (keep.rig && keep.a === id) return;
  const from = keep.b === id ? keep : flip(keep), to = gone.a === id ? gone : flip(gone);
  const slack = +((from.cable!.slack ?? 0) + (to.cable!.slack ?? 0)).toFixed(6);
  const { slack: _, ...cable } = from.cable!;
  const line: Fastening = { ...from, b: to.b, cable: withWheels({ ...cable, b: to.cable!.b, ...(slack && { slack }) }, [...wheels(from.cable), ...wheels(to.cable)]) };
  return cableError(line, bp.pieces) ? undefined : line;
}
/** Takes out joins that no longer hold lines together. */
export function tidyJoins(bp: Blueprint): Blueprint {
  for (const { id } of bp.pieces.filter(isJoin)) {
    const lines = bp.fastenings.filter((f) => f.a === id || f.b === id);
    if (lines.length > 2) continue;
    const line = lines.length === 2 ? rejoin(bp, id, lines) : undefined;
    if (lines.length === 2 && !line) continue;
    bp = {
      ...bp,
      pieces: bp.pieces.filter((p) => p.id !== id),
      fastenings: bp.fastenings.flatMap((f) => (f.id === line?.id ? [line] : lines.includes(f) ? [] : [f])),
    };
  }
  return bp;
}
/** Unties a join. The two lines that run on most nearly straight become one, and the others come off. */
export function untieJoin(bp: Blueprint, id: string): Blueprint {
  const lines = bp.fastenings.filter((f) => f.a === id || f.b === id), hub = knotWorld(bp.pieces, { id, point: [0, 0, 0] });
  const ways = lines.map((f) => {
    const path = knots(f), way = sub(knotWorld(bp.pieces, f.a === id ? path[1] : path.at(-2)!), hub);
    return mul(way, 1 / Math.max(1e-6, dist(way, [0, 0, 0])));
  });
  let kept: Fastening[] = [], best = Infinity;
  for (let i = 0; i < lines.length; i++) for (let j = 0; j < i; j++) {
    const turn = dot(ways[i], ways[j]);
    if (turn < best) { best = turn; kept = [lines[i], lines[j]]; }
  }
  const next = tidyJoins({ ...bp, fastenings: bp.fastenings.filter((f) => !lines.includes(f) || kept.includes(f)) });
  if (!next.pieces.some((p) => p.id === id)) return next;
  // Two different materials cannot run on as one line, so all of them come off.
  return { ...bp, pieces: bp.pieces.filter((p) => p.id !== id), fastenings: bp.fastenings.filter((f) => !lines.includes(f)) };
}
