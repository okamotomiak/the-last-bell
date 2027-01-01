// Editor constraints work in blueprint space. Simulation forces are never used
// to move a running structure. A successful edit is one immutable undo step.
import {
  canTilt,
  cableError,
  contacts,
  cutError,
  deckFoot,
  stopError, groundDeckAngle,
  fasteningMembers, wheels, withWheels,
  footError,
  horizontalLog,
  isWood,
  knotAt,
  linePath,
  obb,
  pairKey,
  pieceQ,
  placementError,
  sizeOf,
  tilted,
  wireError, wirePoints,
  type Blueprint,
  type Fastening,
  type Piece,
  type V3,
  canRound,
  roundStone,
} from '../sim/model.ts';
import { add, anglesOf, axisQ, dot, len, mul, qinv, qmul, rot, sub } from '../sim/math.ts';
import { hingeSeat } from '../sim/hinge.ts';
import { startHeight, firstRun } from '../sim/rail.ts';
import { canSpike } from '../sim/spikes.ts';
import { bench, room, refitTrack, centre, half, round, stock, workLimit, type Stock } from './designer.ts';
import { buildArea, outsideError, yardFit, type Yard } from './designYard.ts';
import { knots, lengthOf, tidyJoins, wireShift, type Knot } from './ropeEditor.ts';

type Axis = 0 | 1 | 2;
const axes = [0, 1, 2] as const;
import { animal, vessel, liquid, triggers, movingGear, remapGear, cordId, cordIssue, type Fitting, type Gear, type Cord } from '../sim/fittings.ts';
export type Measure = [label: string, axis: Axis, step: number];
export function measures(p: Piece): Measure[] {
  if (p.kind === 'wedge' || p.tree || p.kind === 'gate' || p.kind === 'logroll' || p.kind === 'sand') return [];
  if (p.gear?.drop !== undefined) return (p.gear.drop || p.gear.endHeight || p.gear.sections) ? [] : [['Bed width', 0, .1], ['Bed length', 2, .1]];
  if (p.gear && !movingGear(p.gear.kind))
    return p.gear.kind === 'trip'
      ? [['Length', 0, 0.25]]
      : p.gear.kind === 'plate'
        ? [
            ['Length', 0, 0.25],
            ['Width', 2, 0.25],
          ]
        : [];
  if (p.round) return [['Diameter', 0, 0.05]];
  if (p.kind === 'post')
    return [
      ['Post height', 1, 0.2],
      ['Diameter', 0, 0.05],
    ];
  if (horizontalLog(p))
    return [
      ['Length', 0, 0.25],
      [p.kind === 'brace' ? 'Thickness' : 'Diameter', 1, 0.05],
    ];
  if (p.kind === 'merlon')
    return [
      ['Width', 0, 0.1],
      ['Panel height', 1, 0.2],
      ['Thickness', 2, 0.05],
    ];
  return [
    ['Length', 0, 0.25],
    ['Width', 2, 0.1],
    [p.kind === 'plank' ? 'Thickness' : p.sawn ? 'Beam depth' : 'Stone height', 1, 0.05],
  ];
}
export function sized(p: Piece, axis: Axis, value: number): Piece {
  const cut: V3 = [...sizeOf(p)];
  cut[axis] = round(value);
  if (p.kind === 'post') cut[2] = cut[0];
  if (horizontalLog(p)) cut[2] = cut[1];
  if (p.round) cut.fill(cut[axis]);
  const next = { ...p, cut };
  delete next.postHeight;
  return next;
}
export type Cuts = Partial<Record<Stock, V3>>;
export type StockBrush = {
  stock: Stock;
  yaw: number;
  postHeight: number;
  roll: number;
  tilt?: number;
  lean?: number;
  foot: boolean;
  cuts?: Cuts;
  rim?: Piece['rim'];
  settings?: Partial<Record<Fitting, Gear>>;
  manual?: boolean;
  lift?: number;
  /** stones only: dress them to a ball */
  round?: boolean;
  /** faces to set with spikes, for each kind of part */
  spikes?: Partial<Record<Stock, number>>;
};
export function brushPart(bp: Blueprint, b: StockBrush): Piece {
  const p = stock(bp, b.stock, b.yaw, b.postHeight, b.roll);
  if (p.kind === 'wedge') {
    if (b.cuts?.wedge) p.cut = [...b.cuts.wedge];
    return { ...p, roll: b.tilt ?? 0 };
  }
  if (b.stock === 'plank' && b.rim) p.rim = [...b.rim];
  if (p.tree || p.kind === 'gate' || p.kind === 'logroll' || p.kind === 'sand') return p;
  if (p.gear) p.gear = b.settings?.[p.gear.kind] ?? p.gear;
  p.cut = [...(b.cuts?.[b.stock] ?? sizeOf(p))];
  if (b.round && canRound(p)) return p.cut.every((n) => n === p.cut![0]) ? { ...p, round: true } : roundStone(p);
  if (canTilt(p) && p.kind !== 'brace' && b.tilt) p.roll = b.tilt;
  if (canTilt(p) && b.lean) p.pitch = b.lean;
  delete p.postHeight;
  const spikes = b.spikes?.[b.stock];
  if (spikes && canSpike(p)) p.spikes = spikes;
  return p;
}
export type Change = { bp: Blueprint; reason?: string; limit?: string };
const shifted = (p: Piece, d: V3): Piece => ({ ...p, x: round(p.x + d[0]), y: round(p.y + d[1]), z: round(p.z + d[2]) });
const problem = (bp: Blueprint, reason: string, limit?: string): Change => ({ bp, reason, limit });
const ground = 'ground';
export function socketAt(bp: Blueprint, k: Knot): V3 {
  return k.id === ground
    ? k.point
    : knotAt(
        bp.pieces.find((p) => p.id === k.id)!,
        k.point,
      );
}
function local(p: Piece, world: V3): V3 {
  return rot(qinv(pieceQ(p)), sub(world, centre(p)));
}
function rescale(p: Piece, q: Piece, k: V3): V3 {
  const a = sizeOf(p),
    b = sizeOf(q);
  return axes.map((i) => round((k[i] * b[i]) / a[i])) as V3;
}
export function braceSockets(bp: Blueprint, p: Piece): Knot[] {
  const ends: Knot[] = [];
  for (const f of bp.fastenings) {
    if (f.cable || (f.a !== p.id && f.b !== p.id)) continue;
    const id = f.a === p.id ? f.b : f.a;
    const support = bp.pieces.find((q) => q.id === id);
    const tips = [-1, 1].map((sign) => knotAt(p, [(sign * sizeOf(p)[0]) / 2, 0, 0]));
    const gap = (tip: V3) =>
      support
        ? Math.hypot(...local(support, tip).map((v, i) => Math.max(0, Math.abs(v) - sizeOf(support)[i] / 2)))
        : Math.abs(tip[1]);
    const pos = gap(tips[0]) < gap(tips[1]) ? tips[0] : tips[1];
    if (!support) {
      const d = obb(p).ax[0],
        foot = Math.abs(d[1]) > 0.001 ? sub(pos, mul(d, pos[1] / d[1])) : pos;
      ends.push({ id, point: [round(foot[0]), 0, round(foot[2])] });
    } else {
      // Intersect the brace axis with the host's central plane. Reusing
      // this socket rather than its end cap avoids creep over repeated edits.
      const here = local(support, pos),
        delta = rot(qinv(pieceQ(support)), obb(p).ax[0]);
      const width = sizeOf(support);
      const i = axes.reduce<Axis>((a, i) => (Math.abs(delta[i] / width[i]) > Math.abs(delta[a] / width[a]) ? i : a), 0);
      const k = sub(here, mul(delta, here[i] / delta[i]));
      ends.push({ id, point: axes.map((j) => Math.max(-width[j] / 2, Math.min(width[j] / 2, k[j]))) as V3 });
    }
  }
  return ends;
}

/** Trim the centreline by the projected half-width of the brace so the
 * timber meets each face without embedding its end in the other part. */
export function fitBrace(bp: Blueprint, a: Knot, b: Knot, thickness: number, previous?: Piece): Piece | string {
  if (a.id === b.id) return 'Choose two different supports.';
  const supports = [a, b].map((k) => bp.pieces.find((p) => p.id === k.id));
  if (
    [a, b].some(
      (k, i) => k.id !== ground && (!supports[i] || supports[i]?.tree || !isWood(supports[i]?.kind) || k.id === previous?.id),
    )
  )
    return 'Pick a timber or the ground for each end.';
  const A = socketAt(bp, a),
    B = socketAt(bp, b),
    axis = sub(B, A),
    span = len(axis);
  if (span < 0.15) return 'Choose points farther apart.';
  const dir = mul(axis, 1 / span);
  const base = previous ?? stock(bp, 'brace');
  const facing = {
    ...base,
    yaw: round((Math.atan2(-dir[2], dir[0]) * 180) / Math.PI),
    roll: round((Math.asin(dir[1]) * 180) / Math.PI),
  };
  delete facing.pitch;
  const [, v, w] = obb(facing).ax;
  const trim = (point: V3, support: Piece | undefined, sign: number) => {
    const box = support ? obb(support) : undefined;
    const offset = box ? sub(point, box.c) : point;
    const normals: V3[] = box ? box.ax : [[0, 1, 0]];
    let best = Infinity;
    for (let j = 0; j < normals.length; j++) {
      const n = normals[j],
        along = dot(n, dir) * sign;
      if (Math.abs(along) < 1e-6 || (!box && along < 0)) continue;
      const extra = ((Math.abs(dot(n, v)) + Math.abs(dot(n, w))) * thickness) / 2;
      const toFace = (box?.h[j] ?? 0) + extra - Math.sign(along) * dot(offset, n);
      best = Math.min(best, Math.max(0, toFace) / Math.abs(along));
    }
    return best;
  };
  const left = trim(A, supports[0], 1),
    right = trim(B, supports[1], -1);
  const length = span - left - right;
  if (length < 0.1) return 'Leave more space between the supports.';
  const [x, y, z] = add(A, mul(dir, left + length / 2)).map(round);
  const p: Piece = { ...facing, x, y, z, cut: [round(length), thickness, thickness] };
  const issue = placementError(p, bp.pieces, room);
  if (issue) return issue;
  const touching = contacts([p, ...supports.filter((p): p is Piece => !!p)], []);
  if (![a, b].every((k) => touching.some((c) => pairKey(c.a, c.b) === pairKey(k.id, p.id))))
    return 'Move the end closer to the face of the support.';
  return p;
}
export function attachBrace(bp: Blueprint, a: Knot, b: Knot, thickness: number, previous?: Piece): Change {
  if (!previous && bp.pieces.length >= workLimit) return problem(bp, 'The bench is full.');
  const p = fitBrace(bp, a, b, thickness, previous);
  if (typeof p === 'string') return problem(bp, p);
  const pieces = previous ? bp.pieces.map((q) => (q.id === p.id ? p : q)) : [...bp.pieces, p];
  const fastenings = bp.fastenings.filter((f) => f.cable || (f.a !== p.id && f.b !== p.id));
  for (const k of [a, b]) {
    let i = 1;
    while (fastenings.some((f) => f.id === 'shore-' + i)) i++;
    fastenings.push({ id: 'shore-' + i, kind: 'iron', a: p.id, b: k.id });
  }
  if (previous) return constrain(bp, pieces, fastenings, true, new Set([p.id]));
  return { bp: { ...bp, pieces, fastenings } };
}

/** Where a joint goes when its part changes size. It stays on its face and at the same
 * share of the length, but a wider part does not push it sideways along that face. */
function reface(p: Piece, q: Piece, k: V3): V3 {
  const a = sizeOf(p),
    b = sizeOf(q),
    long = p.kind === 'post' ? 1 : 0;
  const face = axes.reduce<Axis>((m, i) => (Math.abs(k[i]) / a[i] > Math.abs(k[m]) / a[m] ? i : m), 0);
  return axes.map((i) => (i === face || (i === long && a[i] !== a[face]) ? (k[i] * b[i]) / a[i] : k[i])) as V3;
}
/** Everything joined to a resized part goes with it. A part held at its far end is
 * stretched or trimmed instead, a post under a rising beam grows, and loose loads ride. */
function follow(bp: Blueprint, map: Map<string, Piece>, ties: Fastening[], moving: Set<string>) {
  const old = new Map(bp.pieces.map((p) => [p.id, p]));
  const solid = ties.filter((f) => !f.cable && f.b !== ground);
  const roots = new Set(ties.filter((f) => !f.cable && f.b === ground).map((f) => f.a));
  const standing = new Set(roots);
  for (const id of standing) for (const f of solid) if (f.a === id || f.b === id) standing.add(f.a === id ? f.b : f.a);
  const spots = contacts(bp.pieces, []).filter((s) => s.b !== ground);
  const joined = new Set(solid.map((f) => pairKey(f.a, f.b)));
  for (const id of moving)
    for (const s of spots) {
      if (s.a !== id && s.b !== id) continue;
      const other = s.a === id ? s.b : s.a,
        q = map.get(other)!,
        tied = joined.has(pairKey(id, other));
      if (moving.has(other) || q.kind === 'brace' || q.tree) continue;
      const rides = !standing.has(other) && q.y > s.p[1] && s.p[1] > old.get(id)!.y;
      if (!tied && !rides) continue;
      const delta = sub(knotAt(map.get(id)!, reface(old.get(id)!, map.get(id)!, local(old.get(id)!, s.p))), s.p);
      if (len(delta) < 1e-6) continue;
      if (roots.has(other)) {
        // Its foot slides along the ground. If it carries the part, its head rises or drops too.
        if (q.kind !== 'post' || tilted(q)) continue;
        const top = local(old.get(other)!, s.p)[1] > sizeOf(q)[1] / 2 - 0.02,
          rise = top && Math.abs(delta[1]) > 1e-6 && sizeOf(q)[1] + delta[1] > 0.2 ? delta[1] : 0;
        if (!rise && Math.hypot(delta[0], delta[2]) < 1e-6) continue;
        map.set(other, shifted(rise ? sized(q, 1, sizeOf(q)[1] + rise) : q, [delta[0], rise / 2, delta[2]]));
      } else {
        const held = solid.some((f) => (f.a === other && f.b !== id && standing.has(f.b) && !moving.has(f.b)) || (f.b === other && f.a !== id && standing.has(f.a) && !moving.has(f.a)));
        const axis: Axis = q.kind === 'post' ? 1 : 0,
          u = obb(q).ax[axis],
          along = dot(delta, u),
          end = Math.sign(dot(sub(s.p, centre(q)), u));
        map.set(other, held && Math.abs(along) > 1e-6
          ? shifted(sized(q, axis, sizeOf(q)[axis] + end * along), sub(delta, mul(u, along / 2)))
          : shifted(q, delta));
      }
      moving.add(other);
    }
}

function constrain(bp: Blueprint, pieces: Piece[], ties: Fastening[], resize: boolean, moving: Set<string>, refit = false, swing = false, autoDetach = false): Change {
  const old = new Map(bp.pieces.map((p) => [p.id, p]));
  const map = new Map(pieces.map((p) => [p.id, p]));
  const fit = (id: string, k: V3) => rescale(old.get(id)!, map.get(id)!, k);
  if (resize) {
    // Follow solid joints from the edited member, then refit diagonal
    // braces between their two endpoints. A grounded post never floats.
    if (refit) follow(bp, map, ties, moving);
    const roots = new Set(ties.filter((f) => !f.cable && f.b === ground).map((f) => f.a));
    const spots = contacts(bp.pieces, []);
    const edges = new Map(spots.map((s) => [pairKey(s.a, s.b), s.p]));
    if (!refit) for (const id of moving) {
      for (const f of ties) {
        if (f.cable || f.b === ground || (f.a !== id && f.b !== id)) continue;
        const other = f.a === id ? f.b : f.a,
          q = map.get(other)!;
        if (moving.has(other) || q.kind === 'brace' || roots.has(other) || q.tree) continue;
        const at = edges.get(pairKey(id, other));
        if (!at) continue;
        const next = knotAt(map.get(id)!, fit(id, local(old.get(id)!, at)));
        const delta = sub(next, at);
        if (len(delta) < 1e-6) continue;
        map.set(other, shifted(q, delta));
        moving.add(other);
      }
    }
    for (const p of bp.pieces) {
      if (p.kind !== 'brace') continue;
      const resizingWidth = moving.has(p.id) && sizeOf(p)[1] !== sizeOf(map.get(p.id)!)[1];
      if (moving.has(p.id) && !resizingWidth) continue;
      const ends = braceSockets(bp, p);
      if (ends.length !== 2 || (!resizingWidth && !ends.some((k) => moving.has(k.id)))) continue;
      const [a, b] = ends.map((k) => (k.id === ground ? k : { id: k.id, point: fit(k.id, k.point) }));
      const q = fitBrace({ ...bp, pieces: [...map.values()] }, a, b, sizeOf(map.get(p.id)!)[1], p);
      if (typeof q === 'string') return problem(bp, q, p.id);
      map.set(p.id, q);
      moving.add(p.id);
    }
  }
  const fastenings = ties.map((f) => {
    if (!f.cable) return f;
    const c = f.cable;
    const next = {
      ...f,
      cable: withWheels({ ...c, a: fit(f.a, c.a), b: fit(f.b, c.b) }, wheels(c).map(w=>({...w,point:fit(w.id,w.point)}))),
    };
    const p = old.get(f.a)!,
      q = map.get(f.a)!;
    if (f.rig && !(moving.has(f.a) && moving.has(f.b) && !resize)) next.rig = wireShift(f.rig, p.x - q.x, p.z - q.z);
    return next;
  });
  if (resize) {
    const locked = new Set([...moving, ...ties.filter((f) => !f.cable).flatMap(fasteningMembers)]);
    // What hangs on a tight line goes along with it, so the line keeps its
    // length. Project only a freely hanging end. This is an editor solve, not a
    // replacement for the physics solver. A pulley has one length budget.
    for (let pass = 0; pass < 12; pass++) {
      let changed = false;
      for (const f of fastenings) {
        const c = f.cable;
        if (!c || c.slack || !fasteningMembers(f).some((id) => moving.has(id))) continue;
        const path = knots(f);
        const id = [f.b, f.a, ...path.slice(1,-1).map(k=>k.id)].find(id=>!locked.has(id) && !map.get(id)?.tree);
        if (!id) continue;
        const delta = linePath(f, [...map.values()]) - lengthOf(bp.pieces, bp.fastenings.find((q) => q.id === f.id)!);
        if (Math.abs(delta) < 1e-6) continue;
        const tip = map.get(id)!;
        // Follow the length gradient of all spans on this part. A moving
        // block with two parallel legs travels half the paid-out distance.
        const points=path.map(k=>knotAt(map.get(k.id)!,k.point));
        let gradient: V3=[0,0,0];
        for(let i=1;i<points.length;i++) {
          const d=sub(points[i],points[i-1]);
          const factor=Number(path[i-1].id===id)-Number(path[i].id===id);
          if(factor && len(d)>.001)gradient=add(gradient,mul(d,factor/len(d)));
        }
        const mag=dot(gradient,gradient);
        if (mag < 1e-6) continue;
        map.set(id,shifted(tip,mul(gradient,delta/mag)));
        moving.add(id);
        changed = true;
      }
      if (!changed) break;
    }
  }
  pieces = [...map.values()];
  for (const f of fastenings) {
    const invalid = stopError(f, map.get(f.a));
    if (invalid) return problem(bp, invalid, f.a);
    if (!f.cable) continue;
    // A line is cut to its new run, and its slack stays as it was set. Only a deck
    // swung on its hinge works its lines, so there the length stays instead.
    if (swing) {
      const spare = lengthOf(bp.pieces, bp.fastenings.find((q) => q.id === f.id)!) - linePath(f, pieces);
      if (spare < -0.00001) return problem(bp, 'Line taut. Lengthen it or disconnect it to move farther.', f.id);
      f.cable.slack = round(Math.max(0, spare));
      if (!f.cable.slack) delete f.cable.slack;
    }
    const issue = cableError(f, pieces) || (f.rig && wireError(map.get(f.a)!, room, f.rig));
    if (issue) return problem(bp, issue, f.id);
  }
  for (const id of moving) {
    const p = map.get(id)!;
    const issue = placementError(p, pieces, room);
    if (issue) return problem(bp, issue, id);
  }
  for (const p of pieces)
    if (p.gear) {
      const issue = footError(p, pieces, []);
      if (issue) return problem(bp, issue, p.id);
    }
  const touching = new Set(contacts(pieces, []).map((s) => pairKey(s.a, s.b)));
  const detached = new Set<string>();
  for (const f of ties)
    if (
      !f.cable &&
      (!touching.has(pairKey(f.a, f.b)) || (f.b === ground && Math.abs(map.get(f.a)!.y - half(map.get(f.a)!)[1]) > 0.00001))
    ) {
      // Only release joints across the selection boundary when contact is lost.
      if (autoDetach && moving.has(f.a) !== moving.has(f.b)) {
        detached.add(f.id);
        continue;
      }
      return problem(
        bp,
        f.b === ground
          ? 'Foot is fixed. Free the ground joint to lift.'
          : 'A joint is holding. Include the attached part or free the joint.',
        f.id,
      );
    }
  return { bp: { ...bp, pieces, fastenings: detached.size ? fastenings.filter(f => !detached.has(f.id)) : fastenings } };
}

/** Try the plain edit first. If something holds it back or a rope has to grow, take the attached parts along. */
function yielding(bp: Blueprint, p: Piece, axis: Axis, run: (refit: boolean) => Change): Change {
  const plain = run(false);
  const longer = plain.bp.fastenings.some((f) => {
    const was = f.cable && bp.fastenings.find((q) => q.id === f.id);
    return was && linePath(f, plain.bp.pieces) > linePath(was, bp.pieces) + 0.00001;
  });
  if (!plain.reason && !longer) return plain;
  const far = (c: Change) => Math.abs(sizeOf(c.bp.pieces.find((q) => q.id === p.id)!)[axis] - sizeOf(p)[axis]);
  const fitted = run(true);
  return !fitted.reason || (plain.reason && far(fitted) > far(plain) + 0.001) ? fitted : plain;
}
function limited(bp: Blueprint, at: (t: number) => Change): Change {
  const full = at(1);
  if (!full.reason) return full;
  let low = 0,
    high = 1,
    best = bp,
    stop = full;
  for (let i = 0; i < 19; i++) {
    const t = (low + high) / 2,
      result = at(t);
    if (result.reason) {
      high = t;
      stop = result;
    } else {
      low = t;
      best = result.bp;
    }
  }
  return { ...stop, bp: low < 0.0001 ? bp : best };
}
export function shiftParts(bp: Blueprint, ids: string[], delta: V3, autoDetach = false): Change {
  if (!ids.length || len(delta) < 0.000001) return { bp };
  const moving = new Set(ids);
  // A hand never drags dead level. What is footed in the ground slides along it; only a straight lift is refused.
  if (!autoDetach && (delta[0] || delta[2]) && bp.fastenings.some((f) => !f.cable && f.b === ground && moving.has(f.a))) delta = [delta[0], 0, delta[2]];
  return limited(bp, (t) =>
    constrain(
      bp,
      bp.pieces.map((p) => (moving.has(p.id) ? shifted(p, mul(delta, t)) : p)),
      bp.fastenings,
      false,
      moving,
      false, false, autoDetach,
    ),
  );
}
export function resizeParts(bp: Blueprint, ids: string[], axis: Axis, target: number): Change {
  const primary = bp.pieces.find((p) => p.id === ids[0]);
  if (!primary || primary.tree || !Number.isFinite(target) || target < 0.05) return problem(bp, 'Choose a positive size.');
  const change = target - sizeOf(primary)[axis];
  if (Math.abs(change) < 0.000001) return { bp };
  return yielding(bp, primary, axis, (refit) => limited(bp, (t) => {
    const moving = new Set<string>(),
      pieces: Piece[] = [];
    for (const p of bp.pieces) {
      if (!ids.includes(p.id) || p.kind !== primary.kind || p.sawn !== primary.sawn || p.round !== primary.round || p.tree) {
        pieces.push(p);
        continue;
      }
      const q = sized(p, axis, sizeOf(p)[axis] + change * t);
      if (cutError(q)) return problem(bp, 'Part is too small.', p.id);
      q.y = round(q.y + half(q)[1] - half(p)[1]);
      pieces.push(q);
      moving.add(p.id);
    }
    return constrain(bp, pieces, bp.fastenings, true, moving, refit);
  }));
}
/** Dresses the chosen stones to balls, or squares them again. A ball has no face to mortar, so its joints come free. */
export function dressStones(bp: Blueprint, ids: string[], round: boolean): Change {
  const moving = new Set(bp.pieces.filter((p) => ids.includes(p.id) && canRound(p) && !!p.round !== round).map((p) => p.id));
  if (!moving.size) return { bp };
  const ties = bp.fastenings.filter((f) => f.cable || !(moving.has(f.a) || moving.has(f.b)));
  return constrain(bp, bp.pieces.map((p) => (moving.has(p.id) ? roundStone(p, round) : p)), ties, true, moving, true);
}
/** Raises or lowers the sides of the chosen decks. All zero takes them off. */
export function raiseSides(bp: Blueprint, ids: string[], rim: number[]): Change {
  const next = rim.some((h) => h) ? (rim as Piece['rim']) : undefined;
  const moving = new Set(bp.pieces.filter((p) => ids.includes(p.id) && p.kind === 'plank' && !p.gear).map((p) => p.id));
  if (!moving.size) return { bp };
  return constrain(bp, bp.pieces.map((p) => (moving.has(p.id) ? { ...p, rim: next && [...next] as Piece['rim'] } : p)), bp.fastenings, true, moving);
}
/** Sets spikes on one face of the chosen parts, or takes them off. Parts that can't hold spikes stay as they are. */
export function spikeFace(bp: Blueprint, ids: string[], face: number, on: boolean): Change {
  const pieces = bp.pieces.map((p) => {
    if (!ids.includes(p.id) || !canSpike(p)) return p;
    const { spikes: had = 0, ...bare } = p, spikes = on ? had | (1 << face) : had & ~(1 << face);
    return spikes ? { ...bare, spikes } : bare;
  });
  return { bp: { ...bp, pieces } };
}
// Rotate about the low edge, going through flat when swapping ends.
export function tiltDeck(bp: Blueprint, p: Piece, roll: number) {
  const raised = (angle: number) => {
    const edge = deckFoot({ ...p, roll: angle });
    return sub(knotAt({ ...p, roll: 0 }, edge), knotAt({ ...p, roll: angle }, edge));
  };
  return turnPart(bp, shifted({ ...p, roll }, sub(raised(roll), raised(p.roll ?? 0))));
}
export function tiltPart(bp: Blueprint, p: Piece, roll: number): Change {
  const deck = groundHinged(bp, p);
  if (!canTilt(p) || !Number.isFinite(roll) || Math.abs(roll) > (deck ? 90 : 180))
    return problem(bp, deck ? 'A deck hinged to the ground tilts between −90° and 90°.' : 'Choose a structural part and an angle between −180° and 180°.', p.id);
  return deck ? tiltDeck(bp, p, roll) : reseat(bp, p, { ...p, roll });
}
export const groundHinged = (bp: Blueprint, p: Piece) =>
  p.kind === 'plank' && bp.fastenings.some((f) => f.hinge && f.a === p.id && f.b === ground);
export function leanPart(bp: Blueprint, p: Piece, pitch: number): Change {
  if (!canTilt(p) || !Number.isFinite(pitch) || Math.abs(pitch) > 90)
    return problem(bp, 'Choose a structural part and an angle between −90° and 90°.', p.id);
  return groundHinged(bp, p) ? problem(bp, LEVEL, p.id) : reseat(bp, p, { ...p, pitch });
}
const LEVEL = 'This deck is hinged to the ground. Free the joint to lean it.';
/** Blender's rotate: `degrees` about a world axis. One part turns in place and
 * several turn about their middle. It stops at the first thing in the way. */
export function spinParts(bp: Blueprint, ids: string[], axis: V3, degrees: number): Change {
  const chosen = bp.pieces.filter((p) => ids.includes(p.id));
  if (!chosen.length || !Number.isFinite(degrees) || !(degrees % 360)) return { bp };
  const upright = Math.abs(axis[1]) > 0.999999;
  const stuck = chosen.find((p) => p.tree || (!upright && !canTilt(p)));
  if (stuck) return problem(bp, stuck.tree ? 'A tree is rooted and cannot turn.' : 'This part stays level. Turn it around Z.', stuck.id);
  const pose = (p: Piece, by: number): Piece => {
    if (upright) return { ...p, yaw: round((((p.yaw + by * Math.sign(axis[1])) % 360) + 360) % 360) };
    const { pitch, roll, yaw } = anglesOf(qmul(axisQ(axis, (by * Math.PI) / 180), pieceQ(p)));
    const next: Piece = { ...p, yaw, pitch, roll };
    if (!pitch) delete next.pitch;
    if (!roll) delete next.roll;
    return next;
  };
  if (chosen.length === 1) {
    const [p] = chosen;
    return limited(bp, (t) => {
      const next = pose(p, degrees * t);
      if (upright) return turnPart(bp, next);
      if (!groundHinged(bp, p)) return reseat(bp, p, next);
      return next.pitch || Math.abs(next.yaw - p.yaw) > 0.001 ? problem(bp, LEVEL, p.id) : tiltPart(bp, p, next.roll ?? 0);
    });
  }
  const moving = new Set(chosen.map((p) => p.id));
  const hub = mul(chosen.map(centre).reduce(add), 1 / chosen.length);
  const low = (list: Piece[]) => Math.min(...list.map((p) => p.y - half(p)[1]));
  const grounded = low(chosen) < 0.001;
  return limited(bp, (t) => {
    const by = degrees * t,
      q = axisQ(axis, (by * Math.PI) / 180);
    let next = chosen.map((p) => {
      const at = add(hub, rot(q, sub(centre(p), hub)));
      const turned = shifted(pose(p, by), sub(at, centre(p)));
      // Trigger cords bend at points measured from their own part.
      if (upright && turned.gear?.cords)
        turned.gear = { ...turned.gear, cords: turned.gear.cords.map((c) => (c.via ? { ...c, via: rot(q, c.via).map(round) as V3 } : c)) };
      return turned;
    });
    if (grounded) next = next.map((p) => shifted(p, [0, -low(next), 0]));
    const map = new Map(next.map((p) => [p.id, p]));
    // A wire staked between two turning parts goes round with them.
    const ties = !upright ? bp.fastenings : bp.fastenings.map((f) => {
      if (!f.rig || !moving.has(f.a) || !moving.has(f.b)) return f;
      const about = (x: number, z: number) => { const v = rot(q, [x, 0, z]); return [round(v[0]), round(v[2])]; };
      const [dx, dz] = about(f.rig.dx, f.rig.dz), w = f.rig.wire;
      return { ...f, rig: { ...f.rig, dx, dz, ...(w && { wire: [...about(w[0], w[1]), ...about(w[2], w[3])] as typeof w }) } };
    });
    return constrain(bp, bp.pieces.map((p) => map.get(p.id) ?? p), ties, false, new Set(moving));
  });
}
/** Which of the part's own sizes a world direction stretches, if any. */
export function sizeAlong(p: Piece, axis: V3): Measure | undefined {
  const own = obb(p).ax.map((a) => Math.abs(dot(a, axis)));
  let i = own.indexOf(Math.max(...own)) as Axis;
  if (i === 2 && p.kind === 'post') i = 0;
  if (i === 2 && horizontalLog(p)) i = 1;
  if (p.round) i = 0;
  return measures(p).find((m) => m[1] === i);
}
/** Blender's scale, in this part's own sizes. No axes means every size. */
export function scaleParts(bp: Blueprint, ids: string[], along: V3[] | undefined, factor: number, snap: boolean): Change {
  const p = bp.pieces.find((q) => q.id === ids[0]);
  if (!p || !Number.isFinite(factor)) return { bp };
  const sizes = along ? along.map((a) => sizeAlong(p, a)).filter((m, i, all) => m && all.findIndex((n) => n?.[1] === m[1]) === i) : measures(p);
  if (!sizes[0]) return problem(bp, along ? 'That side has a fixed size.' : 'This part has a fixed size.', p.id);
  let result: Change = { bp };
  for (const [, axis, step] of sizes as Measure[]) {
    const target = sizeOf(p)[axis] * Math.abs(factor);
    const next = resizeParts(result.bp, ids, axis, Math.max(0.05, snap ? round(Math.round(target / step) * step) : round(+target.toFixed(2))));
    result = { bp: next.bp, reason: next.reason ?? result.reason, limit: next.limit ?? result.limit };
  }
  return result;
}
export function orientCask(bp: Blueprint, p: Piece, sideways: boolean): Change {
  if (!liquid(p.gear?.kind) || !canTilt(p)) return problem(bp, 'Select a movable cask.', p.id);
  const next = { ...p, roll: sideways ? 90 : 0, pitch: 0 };
  // Keep the bottom at the same height on a raised shelf as well as on the ground.
  next.y = round(p.y - half(p)[1] + half(next)[1]);
  return turnPart(bp, next);
}
function reseat(bp: Blueprint, p: Piece, next: Piece): Change {
  const axle = bp.fastenings.find(f => f.hinge && (f.a === p.id || f.b === p.id));
  if (axle && axle.b !== ground) {
    const a = bp.pieces.find(q => q.id === axle.a)!;
    const b = bp.pieces.find(q => q.id === axle.b)!;
    const seat = hingeSeat(a, b, centre(p));
    if (seat.leaf === p)
      return turnPart(bp, shifted(next, sub(seat.at, knotAt(next, local(p, seat.at)))));
  }
  if (Math.abs(p.y - half(p)[1]) < .001) next.y = round(half(next)[1]);
  return turnPart(bp, next);
}
export function turnPart(bp: Blueprint, p: Piece) {
  const old = bp.pieces.find(q => q.id === p.id);
  if (old?.kind === 'post' && !old.tree && Math.abs(old.y - half(old)[1]) < .001) {
    const foot: V3 = [0, -sizeOf(old)[1]/2, 0];
    const [dx,,dz] = sub(knotAt(old, foot), knotAt(p, foot));
    p = shifted(p, [dx,0,dz]);
  }
  return constrain(
    bp,
    bp.pieces.map((q) => (q.id === p.id ? p : q)),
    bp.fastenings,
    false,
    new Set([p.id]),
    false,
    bp.fastenings.some((f) => f.hinge && (f.a === p.id || f.b === p.id)),
  );
}
export type Reflection = { copy: Piece[]; links: Fastening[]; outside: number; issue?: string };
// A mirrored deck's ends trade places; its sides don't.
const mirrorRim = (r: Piece['rim']) => r && { rim: [r[1], r[0], r[2], r[3]] as Piece['rim'] };
// The left and right faces trade places too.
const mirrorSpikes = (s?: number) => s && { spikes: (s & ~3) | ((s & 1) << 1) | ((s >> 1) & 1) };
// Both Mirror and Paste must give every copied endpoint a new identity. Keep
// anchors and complete connections only, including intermediate pulleys.
function cloneParts(source: Blueprint, ids: string[], destination: Blueprint, plane?: number) {
  const src = source.pieces.filter((p) => ids.includes(p.id)),
    map = new Map<string, string>(),
    used = new Set(destination.pieces.map((p) => p.id));
  const copy = src.map((p) => {
    let n = 1;
    const label = p.kind;
    while (used.has(label + '-' + n)) n++;
    const id = label + '-' + n;
    map.set(p.id, id);
    used.add(id);
    if (plane === undefined) return { ...structuredClone(p), id };
    return { ...p, id, x: round(2 * plane - p.x), yaw: -p.yaw, ...(p.roll && { roll: -p.roll }), ...mirrorRim(p.rim), ...mirrorSpikes(p.spikes) };
  });
  const links: Fastening[] = [];
  const joints = new Map<string, string>();
  let outside = 0;
  const taken = new Set(destination.fastenings.map((f) => f.id));
  const prefix = plane === undefined ? 'paste-' : 'mirror-';
  for (const f of source.fastenings) {
    const members = fasteningMembers(f);
    if (!members.some((id) => map.has(id))) continue;
    if (!members.every((id) => map.has(id))) {
      outside++;
      continue;
    }
    const t = structuredClone(f);
    let n = 1;
    while (taken.has(prefix + n)) n++;
    t.id = prefix + n;
    taken.add(t.id);
    joints.set(f.id, t.id);
    t.a = map.get(f.a)!;
    t.b = map.get(f.b) ?? ground;
    if (plane !== undefined && t.stops && 'min' in t.stops) {
      const a = src.find(q => q.id === f.a)!;
      const b = src.find(q => q.id === f.b) ?? null;
      const seat = hingeSeat(a, b, centre(a));
      // Reflection reverses the local Z axle. A long-side (X) axle keeps
      // its direction, and ground decks already reverse with their tilt.
      if (groundDeckAngle(f, a) === undefined && !('longSide' in seat)) {
        t.stops = { ...t.stops, min: -t.stops.max, max: -t.stops.min };
      }
    }
    if (t.cable) {
      if (plane !== undefined) {
        t.cable.a[0] *= -1;
        t.cable.b[0] *= -1;
      }
      for (const wheel of wheels(t.cable)) {
        wheel.id = map.get(wheel.id)!;
        if (plane !== undefined) wheel.point[0] *= -1;
      }
    }
    if (t.rig && plane !== undefined) {
      t.rig.dx *= -1;
      if (t.rig.wire) {
        t.rig.wire[0] *= -1;
        t.rig.wire[2] *= -1;
      }
    }
    links.push(t);
  }
  for (const p of copy)
    if (p.gear) {
      const old = p.gear;
      p.gear = plane === undefined
        ? remapGear(old, map, joints, (via) => via)
        : remapGear(old, map, joints, ([x, y, z]) => [-x, y, z], true);
      outside += (old.cords?.length ?? 0) - (p.gear.cords?.length ?? 0);
    }
  for (const p of source.pieces)
    if (!map.has(p.id)) for (const c of p.gear?.cords ?? []) if ((c.line ? joints : map).has(c.to)) outside++;
  return { copy, links, outside };
}

export function mirror(bp: Blueprint, ids: string[], plane: number): Reflection {
  const { copy, links, outside } = cloneParts(bp, ids, bp, plane);
  const all = [...bp.pieces, ...copy];
  const issue =
    all.length > workLimit
      ? 'The copy would fill the bench.'
      : copy.map((p) => placementError(p, all, room)).find(Boolean) ||
        links
          .map(
            (f) =>
              f.rig &&
              wireError(
                copy.find((p) => p.id === f.a)!,
                room,
                f.rig,
              ),
          )
          .find(Boolean);
  return { copy, links, outside, issue: issue ?? undefined };
}

// Like the undo stack, the clipboard holds a snapshot of an immutable draft.
// Resolve IDs at paste time so repeated pastes never share parts or triggers.
export type PartClipboard = { source: Blueprint; ids: string[] };
export function pasteParts(bp: Blueprint, clip: PartClipboard, side = false, yard?: Yard) {
  const { copy, links, outside } = cloneParts(clip.source, clip.ids, bp);
  const group = tidyJoins({ ...bp, pieces: copy, fastenings: links });
  if (!group.pieces.length) return 'Select the parts at both ends of the rope too.';
  if (group.pieces.length + bp.pieces.length > workLimit) return 'The bench holds ' + workLimit + ' pieces.';
  const ties = group.fastenings;
  const area = buildArea(yard);
  // Prefer a visible gap on the horizontal axis in the current view. Search
  // both ways, then try the other axis. Keep height and local offsets intact.
  function offsets(axis: 0 | 2) {
    const limits = group.pieces.flatMap((p) => {
      const c = centre(p)[axis], r = half(p)[axis];
      return [c - r, c + r];
    });
    for (const f of ties) {
      if (!f.rig?.wire) continue;
      const anchor = group.pieces.find((p) => p.id === f.a)!;
      limits.push(...wirePoints(anchor, room, f.rig).map((pt) => pt[axis]));
    }
    const lo = Math.min(...limits), hi = Math.max(...limits);
    const min = (axis ? area.z0 : area.x0) - lo, max = (axis ? area.z1 : area.x1) - hi;
    const step = Math.ceil((hi - lo + .25) * 4) / 4;
    const values = new Set<number>();
    for (let d = step; d <= Math.max(max, -min); d += step) {
      if (d <= max) values.add(d);
      if (-d >= min) values.add(-d);
    }
    // A different-sized obstruction or the yard boundary can leave room
    // between regular repeats. Try just beyond the edges of existing parts.
    for (const p of bp.pieces) {
      const c = centre(p)[axis], r = half(p)[axis];
      for (const d of [c + r - lo, c - r - hi])
        if (d >= min && d <= max && Math.abs(d) >= hi - lo - .001) values.add(round(d));
    }
    return [...values].map((d): V3 => axis ? [0, 0, d] : [d, 0, 0]);
  }
  const moves = [...offsets(side ? 2 : 0), ...offsets(side ? 0 : 2)];
  // The original spot may be vacant after deletion or opening another plan.
  moves.push([0, 0, 0]);
  // Use the same geometry checks as a yard test, independent of the player's
  // budget. An already blocked draft can still be edited to make it fit.
  const scene = yard && { ...yard.sc, allowed: bench.allowed, budget: null, stoneSupply: Infinity };
  const conflict = (draft: Blueprint) => yard && scene && yardFit(draft, yard.bp, scene, yard.centre).error;
  const checkYard = yard && (!bp.pieces.length || !conflict(bp));
  for (const delta of moves) {
    const pieces = group.pieces.map((p) => shifted(p, delta));
    if (outsideError(bp, { ...bp, pieces, fastenings: ties }, yard)) continue;
    const all = [...bp.pieces, ...pieces];
    if (pieces.some((p) => placementError(p, all, room))) continue;
    if (ties.some((f) => f.rig && wireError(pieces.find((p) => p.id === f.a)!, room, f.rig))) continue;
    const next = { ...bp, pieces: all, fastenings: [...bp.fastenings, ...ties] };
    if (checkYard && conflict(next)) continue;
    return { bp: next, ids: pieces.map((p) => p.id), outside, delta };
  }
  return 'No room to paste here. Move parts to clear space on the grid.';
}

export function configureGear(bp: Blueprint, p: Piece, gear?: Gear): Blueprint | string {
  if (gear && !liquid(gear.kind) && tilted(p)) return 'Set Tilt and Lean to 0° before fitting a track.';
  const { spikes, ...bare } = p;
  const next: Piece = { ...bare, gear, ...(!gear && spikes && { spikes }) },
    pieces = bp.pieces.map((q) => (q.id === p.id ? next : q));
  const why = cordIssue(pieces, bp.fastenings) ?? placementError(next, pieces, room);
  if (why) return why;
  if (gear?.drop !== undefined && p.gear?.drop !== undefined &&
      (gear.sections!==p.gear.sections || firstRun(gear)!==firstRun(p.gear) ||
       gear.drop!==p.gear.drop || gear.endHeight!==p.gear.endHeight)) {
    const lift = startHeight(gear)-startHeight(p.gear);
    if (Math.abs(lift)>.00001) {
      if (bp.fastenings.some(f=>fasteningMembers(f).includes(p.id)) ||
          contacts(bp.pieces,[]).some(c=>c.b!=='ground' && (c.a===p.id || c.b===p.id)))
        return 'Unload the cart and free its joints before raising or lowering the start.';
      next.y=round(p.y+lift);
      const bad=placementError(next,pieces,room);
      if(bad) return bad;
    }
    return refitTrack(bp,p,next);
  }
  return { ...bp, pieces };
}
export function signal(bp: Blueprint, source: Piece, target: Cord): Blueprint | string {
  const g = source.gear;
  if (!g || !triggers(g.kind)) return 'First pick a trip line, pressure plate, lever or contact switch.';
  if (g.cords?.some((c) => cordId(c) === cordId(target)))
    return 'Already linked. Select the trigger to reroute or remove the cord.';
  if (!target.line && !bp.pieces.some((p) => p.id === target.to && p.gear && !animal(p.gear.kind) && !vessel(p.gear.kind) && !triggers(p.gear.kind)))
    return 'Choose a mechanism or a rope to release.';
  return configureGear(bp, source, { ...g, cords: [...(g.cords ?? []), target] });
}
