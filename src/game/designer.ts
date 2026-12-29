// The bench is a blank level. Every part, knot and joint is an ordinary game
// object. No assembly type or procedure is stored in the plan.
import { arch, place } from './editing.ts';
import { hingeSeat } from '../sim/hinge.ts';
import { plan } from '../sim/layout.ts';
import {
  aabbHalf,
  cableError,
  canFasten,
  contacts,
  fastenKinds,
  footError,
  isStone,
  obb,
  pairKey,
  parseBlueprint,
  placementError,
  unitError,
  pruneFastenings,
  restY,
  sizeOf,
  wireError,
  wirePoints,
  type ArchSize,
  type Blueprint,
  type ContactSpot,
  type Fastening,
  type Piece,
  type Scenario,
  type V3,
  fasteningMembers,
} from '../sim/model.ts';
import { SIEGE0, siegeScenario } from './siege.ts';
import { drawWire, setLine, wireShift, type Knot } from './ropeEditor.ts';
import type { TrapPlan } from './trapPlans.ts';

import { ring, trestles, fittingTools, fittings, withGear, type Fitting } from '../sim/fittings.ts';
export const timberParts = ['post', 'beam', 'sawn', 'brace', 'plank', 'merlon', 'stone', 'block', 'wedge', 'sand'] as const;
export const mechanismParts = ['gate', 'logroll', ...fittingTools] as const;
export const parts = [...timberParts, ...mechanismParts] as const;
export type Stock = (typeof parts)[number];
export const bench: Scenario = {
  ...siegeScenario({ ...SIEGE0, large: true, engines: [] }), calls: undefined,
  groups: [],
  impacts: [],
  engines: [],
  budget: null,
  stoneSupply: Infinity,
  duration: Infinity,
  // Keep the trial arena independent of the longer march in the Sandbox.
  yard: { x0: -14, x1: 14, z0: -11, z1: 18 },
  entry: { x0: -11, x1: 11, z0: 14.5, z1: 18 },
  build: { x0: -10, x1: 10, z0: -7, z1: 7 },
  bell: [0, 0, -10],
  objective: false,
  repel: false,
};
// Edits are checked against ground wide enough for any yard, seen from any
// spot in it. Where a part may really go depends on whether the yard is
// shown: outsideError in designYard.ts decides that.
export const room: Scenario = {
  ...bench,
  yard: { x0: -50, x1: 50, z0: -80, z1: 80 },
  build: { x0: -50, x1: 50, z0: -50, z1: 50 },
  entry: { x0: -1, x1: 1, z0: 78, z1: 80 },
  bell: [0, 0, -70],
};
export function scoutError(bp: Blueprint, p: V3) {
  const why = unitError({ id: 'scout', kind: 'guard', x: p[0], y: 0, z: p[2], yaw: 0 }, bp.pieces, [], bench);
  return why ? 'Raider start is blocked. Pick clear ground with Raider start.' : null;
}
export const blank = (): Blueprint => plan(bench, [], null);
// Show and place the same mortared arch as in the yard, in one undo step.
export function benchArch(bp: Blueprint, x: number, z: number, yaw: number, lift = 0, size?: ArchSize) {
  const draft = arch({ x, z, yaw, roll: 0 }, bp, room, lift, size);
  const stones = draft.map(g => g.piece!);
  const error = bp.pieces.length + stones.length > workLimit
    ? 'The bench holds ' + workLimit + ' pieces.' : draft[0].error;
  return { stones, bp: error ?? place(draft, room)(bp) };
}
export const round = (n: number) => +n.toFixed(6);
export const centre = (p: Piece): V3 => [p.x, p.y, p.z];
export const half = (p: Piece) => aabbHalf(obb(p));
export const workLimit = 120;
export const canOpen = (p: TrapPlan) =>
  p.pieces.length <= workLimit &&
  p.pieces.every((q) => !q.sling && !q.cargo && !q.mounted && parts.some((k) => k === q.kind)) &&
  p.fastenings.every((f) => !f.rig || (f.rig.wire && f.rig.payout && f.cable && !f.rig.lift && !f.rig.weight));

function freshId(root: string, taken: { id: string }[]) {
  let n = 1;
  const ids = new Set(taken.map((p) => p.id));
  while (ids.has(root + '-' + n)) n++;
  return root + '-' + n;
}

export function stock(bp: Blueprint, k: Stock, yaw = 0, postHeight = 3.6, roll = 45): Piece {
  if(Object.hasOwn(fittings,k)){
    const type=k as Fitting;
    const piece=withGear(stock(bp,fittings[type].kind,yaw),type);
    return piece;
  }
  const kind = k === 'sawn' ? 'beam' : k as Piece['kind'];
  return {
    id: freshId(kind, bp.pieces),
    kind,
    x: 0,
    y: 0,
    z: 0,
    yaw,
    ...(k === 'sawn' ? {sawn:true, cut:[2.5,.3,.3] as V3} : k === 'post' ? { postHeight } : k === 'brace' ? { roll } : {}),
  };
}

/** Uprights plant at their feet. Held parts can be set in space before
 * testing. Only nearby surfaces attract the cursor, never a remote roof. */
export function locate(bp: Blueprint, input: Piece, pos: V3, snap: boolean, seat = false): Piece {
  const p = { ...input };
  const grid = (n: number) => (snap ? Math.round(n * 4) / 4 : +n.toFixed(2));
  p.x = grid(pos[0]);
  p.z = grid(pos[2]);
  const h = half(p)[1];
  p.y = grid(pos[1]);
  if (p.tree || p.kind === 'logroll' || p.kind === 'gate' || p.kind === 'sand') p.y = h;
  else if (seat) p.y = restY(p, bp.pieces, []);
  else {
    let distance = snap ? 0.29 : 0.045;
    for (const q of bp.pieces) {
      if (q.id === p.id || q.tree) continue;
      const level = q.y + half(q)[1] + h;
      const gap = Math.abs(level - pos[1]);
      if (gap < distance && Math.abs(restY(p, [q], []) - level) < 0.001) {
        p.y = level;
        distance = gap;
      }
    }
    if (p.y < h || Math.abs(pos[1] - h) < (snap ? 0.22 : 0.04)) p.y = h;
  }
  if ((p.gear?.drop || p.gear?.endHeight || p.gear?.sections) && !bp.pieces.some(q => q.id === p.id)) {
    p.y = round(h + (p.gear.drop ?? 0) + (p.gear.endHeight ?? 0));
    return p;
  }
  if (p.gear && footError(p, bp.pieces, [])) {
    const under = bp.pieces.filter(q => !q.gear && !q.tree && !q.sling && q.y < p.y);
    p.y = restY(p, under, []);
  }
  p.y = round(p.y);
  return p;
}

// Track edits are a single undo step. Reuse matching supports, and never
// remove a brace, a rope anchor or a player's modified post to make room.
export function refitTrack(bp: Blueprint, old:Piece, next:Piece): Blueprint | string {
  const legs=trestles(next);
  const same=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.0001;
  const retired=new Set<string>();
  for(const site of trestles(old)){
    const keep=legs.findIndex(pt=>same(pt,site));
    if(keep>=0) {legs.splice(keep,1);continue}
    const leg=bp.pieces.find(p=>p.kind==='post' && p.cut?.[0]===.24 && !p.fixed &&
      Math.abs(p.cut[1]/2-p.y)<.0001 && same([p.x,2*p.y,p.z],site));
    if(!leg || bp.fastenings.some(f=>f.b!=='ground' && fasteningMembers(f).includes(leg.id)) ||
      !bp.fastenings.some(f=>f.a===leg.id && f.b==='ground' && f.kind==='iron'))
      return 'This rail rests on custom supports. Free the connections before changing it.';
    retired.add(leg.id);
  }
  if (retired.size && contacts(bp.pieces,[]).some(c=>c.b!=='ground' && (retired.has(c.a)||retired.has(c.b))))
    return 'Move the part touching a rail support before changing it.';
  const pieces=bp.pieces.filter(p=>!retired.has(p.id)).map(p=>p.id===old.id?next:p);
  const plan=addLegs({...bp,pieces,fastenings:bp.fastenings.filter(f=>!retired.has(f.a))},next,legs);
  if(typeof plan==='string') return plan;
  for (const p of plan.pieces) if (p.gear) {
    const why=footError(p,plan.pieces,[]);
    if(why) return why;
  }
  return plan;
}
function addLegs(bp:Blueprint,p:Piece,legs:V3[]): Blueprint | string {
  for (const [x,y,z] of legs) {
    const leg: Piece = {id: freshId('post', bp.pieces), kind:'post', x:round(x), y:round(y/2), z:round(z), yaw:p.yaw,
      cut:[.24,round(y),.24]};
    const next = setPart(bp,leg,true);
    if (typeof next === 'string') return 'Rail support · ' + next;
    bp = next;
  }
  return bp;
}

/** Posts are the only pieces footed by default. Contact with a deck does
 * not create a bond. A stone or second deck stays loose until joined. */
export function setPart(bp: Blueprint, p: Piece, foot = true, footKind: "iron" | "rope" = "iron"): Blueprint | string {
  const previous = bp.pieces.find((q) => q.id === p.id);
  if (!previous && bp.pieces.length >= workLimit) return 'The bench holds ' + workLimit + ' pieces.';
  if (!previous && (p.gear?.drop || p.gear?.endHeight || p.gear?.sections)) {
    const bad = placementError(p, bp.pieces, room);
    if (bad) return bad;
    const fitted=addLegs(bp,p,trestles(p));
    if (typeof fitted==='string') return fitted;
    bp=fitted;
    if (bp.pieces.length >= workLimit) return 'Make room for the rail supports.';
  }
  const issue = placementError(p, bp.pieces, room) || footError(p,bp.pieces,[]);
  if (issue) return issue;
  const pieces = previous ? bp.pieces.map((q) => (q === previous ? p : q)) : [...bp.pieces, p];
  const ties: Fastening[] = [];
  for (const f of bp.fastenings) {
    // The wire is staked in the floor. Moving a knot cannot move the stakes.
    let tie = f;
    if (f.a === p.id && previous && f.rig?.wire) {
      const rig = wireShift(f.rig, previous.x - p.x, previous.z - p.z);
      const error = wireError(p, room, rig);
      if (error) return error;
      tie = { ...f, rig };
    }
    const err = tie.cable && cableError(tie, pieces);
    if (err) return err;
    ties.push(tie);
  }
  const fastenings = pruneFastenings(pieces, ties, []);
  if (!previous && foot && !p.tree && (p.kind === 'post' || p.kind === 'brace') && Math.abs(p.y - half(p)[1]) < 0.02)
    fastenings.push({ id: freshId('foot', fastenings), a: p.id, b: 'ground', kind: footKind });
  return { ...bp, pieces, fastenings };
}

export function joints(bp: Blueprint) {
  const kinds = new Map(bp.pieces.map((p) => [p.id, p.kind]));
  return contacts(bp.pieces, [])
    .filter((c) => canFasten(c, (id) => kinds.get(id)))
    .map((c) => {
      const tie = bp.fastenings.find((f) => !f.cable && pairKey(f.a, f.b) === pairKey(c.a, c.b));
      const p = tie?.hinge ? hingeSeat(bp.pieces.find(q => q.id === tie.a)!,
        bp.pieces.find(q => q.id === tie.b) ?? null, c.p, tie.stops).at : c.p;
      return { ...c, p, tie, stone: isStone(kinds.get(c.a)) };
    });
}
export type JointChoice = 'hinge' | 'pin' | 'iron' | 'mortar' | 'free' | 'rope';
export function join(bp: Blueprint, spot: ContactSpot, choice: JointChoice): Blueprint | string {
  const at = joints(bp).find((q) => pairKey(q.a, q.b) === pairKey(spot.a, spot.b));
  if (!at) return 'Pick two touching parts.';
  const fastenings = bp.fastenings.filter((f) => f !== at.tie);
  if (choice !== 'free') {
    const kind = choice === 'pin' || choice === 'hinge' ? 'iron' : choice;
    const find = (id: string) => bp.pieces.find((q) => q.id === id)?.kind;
    if (!fastenKinds(find(at.a), find(at.b)).includes(kind)) return 'This joint needs a different fastening.';
    fastenings.push({
      id: at.tie?.id ?? freshId('joint', fastenings),
      a: at.a,
      b: at.b,
      kind,
      ...(choice === 'pin' && { pivot: true }),
      ...(choice === 'hinge' && { hinge: true }),
    });
  }
  return { ...bp, fastenings };
}

// Outer eyes give broad decks two independent edges, instead of a single
// centre line which would make it impossible to control roll.
export function eyes(p: Piece): Knot[] {
  if (p.kind === 'gate' || p.kind === 'logroll' || p.kind === 'sand') return [];
  if (ring(p.gear?.kind)) return [{ id: p.id, point: [0, 0, 0] }];
  const dims = sizeOf(p),
    axis = dims[1] > dims[0] ? 1 : 0;
  if (p.round) {
    const r = round(dims[0] * 0.46);
    return ([[0, r, 0], [r, 0, 0], [-r, 0, 0], [0, 0, r], [0, 0, -r], [0, -r, 0]] as V3[]).map((point) => ({ id: p.id, point }));
  }
  const width = dims[2] > 0.44 && !p.tree;
  const n = axis === 1 ? Math.min(48, Math.max(4, Math.round(dims[1] / 0.47))) : dims[0] > 2 ? 6 : 2;
  const dots: Knot[] = [];
  for (let i = 0; i <= n; i++)
    for (const z of width && i % 2 === 0 ? [-0.46, 0, 0.46] : [0]) {
      const point: V3 = [0, 0, z * dims[2]];
      point[axis] = round(dims[axis] * 0.92 * (i / n - 0.5));
      dots.push({ id: p.id, point });
    }
  return dots;
}
export function groupAt(bp: Blueprint, target: Fastening): Fastening[] {
  if (!target.rig?.wire) return [target];
  const ends = (f: Fastening) =>
    wirePoints(
      bp.pieces.find((q) => q.id === f.a)!,
      room,
      f.rig!,
    );
  const [a, b] = ends(target);
  const same = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.0001;
  return bp.fastenings.filter((f) => {
    if (!f.cable || !f.rig?.wire) return false;
    const [x, z] = ends(f);
    return (same(a, x) && same(b, z)) || (same(a, z) && same(b, x));
  });
}
export function linkWire(bp: Blueprint, lines: Fastening[], a: V3, b: V3): Blueprint | string {
  if (!lines.length) return 'Pick a rope to link.';
  let next = bp;
  for (const l of lines) {
    const host = bp.pieces.find((q) => q.id === l.a);
    if (!host || !l.cable) return 'Pick a rope to link.';
    const result = setLine(next, room, drawWire(host, l, a, b));
    if (typeof result === 'string') return result;
    next = result;
  }
  return next;
}

export function designPlan(bp: Blueprint, name: string): TrapPlan {
  // Centre horizontally for the yard cursor. Never rebase height — a loose
  // element deliberately placed in the air should fall from that height.
  const mid = (axis: 0 | 2) => {
    const points = bp.pieces.flatMap((p) => [centre(p)[axis] - half(p)[axis], centre(p)[axis] + half(p)[axis]]);
    for (const f of bp.fastenings)
      if (f.rig?.wire)
        points.push(
          ...wirePoints(
            bp.pieces.find((p) => p.id === f.a)!,
            room,
            f.rig,
          ).map((pt) => pt[axis]),
        );
    return points.length ? (Math.min(...points) + Math.max(...points)) / 2 : 0;
  };
  const x = mid(0),
    z = mid(2);
  return {
    name: name.trim(),
    workshop: true,
    pieces: bp.pieces.map((p) => ({ ...p, x: round(p.x - x), z: round(p.z - z) })),
    fastenings: structuredClone(bp.fastenings),
  };
}
export function openDesign(saved: TrapPlan): Blueprint | string {
  if (!canOpen(saved)) return 'Use this older plan from the yard’s Blueprints list.';
  try {
    return parseBlueprint({ ...blank(), pieces: saved.pieces, fastenings: saved.fastenings }, { [room.id]: room });
  } catch (e) {
    return e instanceof Error ? e.message : 'Unable to read the design.';
  }
}
