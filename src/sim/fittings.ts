// The same serialized timber and its fitted hardware travel from the bench
// into the yard. Trigger cords have their own routing, never a rigid joint.
import { railCost, railProfile, trackIssue, type RailSection } from './rail.ts';
import type { Fastening, Piece, V3, Q4 } from './model.ts';
import { add, pieceQ, rot, yawQ } from './math.ts';
export const fittings = {
  slide: { label: 'Rail gate', kind: 'merlon', size: [2.6, 2.35, 0.28], extra: 9 },
  cart: { label: 'Wheel cart', kind: 'merlon', size: [1.5, 0.56, 1.6], extra: 7 },
  plate: { label: 'Plate', kind: 'plank', size: [2, 0.09, 1.3], extra: 3 },
  lever: { label: 'Lever', kind: 'plank', size: [0.52, 0.74, 0.42], extra: 3 },
  trip: { label: 'Trip line', kind: 'plank', size: [2.5, 0.07, 0.12], extra: 2 },
  contact: { label: 'Contact', kind: 'plank', size: [0.44, 0.32, 0.28], extra: 2 },
  alarm: { label: 'Alarm', kind: 'merlon', size: [0.68, 1.48, 0.48], extra: 4 },
  smokePot: { label: 'Smoke pot', kind: 'plank', size: [.46, .56, .46], extra: 5 },
  brazier: { label: 'Brazier', kind: 'plank', size: [.68, .86, .68], extra: 7 },
  powderKeg: { label: 'Powder barrel', kind: 'plank', size: [.344, .4, .344], extra: 14 },
  water: { label: 'Water cask', kind: 'plank', size: [0.82, 1, 0.82], extra: 3 },
  pitch: { label: 'Oil cask', kind: 'plank', size: [0.82, 1, 0.82], extra: 6 },
  dog: { label: 'War dog', kind: 'plank', size: [.52, 1, 1.35], extra: 13 },
  bear: { label: 'Bear', kind: 'plank', size: [.9, 1.5, 2.4], extra: 32 },
  ring: { label: 'Rope join', kind: 'plank', size: [0.16, 0.16, 0.16], extra: 0 },
  bow: { label: 'Crossbow', kind: 'merlon', size: [1.18, 1.06, 0.98], extra: 8 },
} as const;
export type Fitting = keyof typeof fittings;
export type Animal = 'dog' | 'bear';
export const animal = (k?: Fitting): k is Animal => k === 'dog' || k === 'bear';
/** Where ropes are tied to each other. It hangs from its lines and touches nothing. */
export const ring = (k?: Fitting): k is 'ring' => k === 'ring';
export type Cord = { to: string; line?: true; via?: V3 };
export interface Gear {
  kind: Fitting;
  cords?: Cord[];
  // Travel is measured along the chosen local rail. The end stop is
  // independent of the rail length, so the switch can be missed.
  rail?: 'up' | 'left' | 'right';
  // Horizontal run. Absent drop identifies the original upright moving cover.
  drop?: number;
  endHeight?: number;
  sections?: RailSection[];
  travel?: number;
  stop?: number;
  follow?: boolean;
  /** Bolt the upright guides to separate uprights and a load-bearing header. */
  framed?: boolean;
  winch?: boolean;
  latch?: boolean;
  armor?: boolean;
  fireBolt?: boolean;
  sealed?: boolean;
  lowAim?: boolean;
  threshold?: number;
}
export interface GearState {
  used?: boolean;
  tipped?: boolean;
  barrel?: { pos: V3; rotation: Q4; velocity: V3; spin: V3 };
  at?: number;
  want?: number;
  jam?: string;
  cuts?: string[];
  brokenRails?: number[];
}
export const boltAngle = (g: Gear) => (g.lowAim ? Math.PI / 18 : 0);
export const PLATE_LOAD = { min: 1, max: 5000 } as const;
export const triggers = (k?: Fitting) => k === 'plate' || k === 'lever' || k === 'trip' || k === 'contact';
export const movingGear = (k?: Fitting) => k === 'slide' || k === 'cart';
export const liquid = (k?: Fitting) => k === 'water' || k === 'pitch';
export const vessel = (k?: Fitting) => k === 'smokePot' || k === 'brazier' || k === 'powderKeg';
export const looseGear = (k?: Fitting) => liquid(k) || vessel(k);
// The hardware, not its underlying board, decides which yard may use it.
export const buildKind = (p: Piece) => p.gear?.kind === 'slide' && p.gear.follow ? 'gate' : p.kind;
export const canLift = (p?: Piece) => p?.kind === 'gate' || p?.kind === 'bridge' || p?.gear?.kind === 'slide';
export const gateOrder = (p: Piece) =>
  p.kind === 'gate' || p.kind === 'bridge' || (p.gear?.kind === 'slide' && !!p.gear.follow);
// A rope join only comes from tying one line to another, never from the rack.
export const fittingTools = (Object.keys(fittings) as Fitting[]).filter((k) => !ring(k));
export function fitGear(k: Fitting): Gear {
  if (k === 'slide') return { kind: k, rail: 'up', travel: 3, stop: 2.4, winch: true, latch: true, follow: false };
  if (k === 'cart') return { kind: k, drop: 0, travel: 5, stop: 5, armor: false };
  return { kind: k, ...(k === 'plate' && { threshold: 65 }) };
}
export function withGear(p: Piece, k: Fitting): Piece {
  const f = fittings[k];
  return { ...p, kind: f.kind, gear: fitGear(k), cut: [...f.size] };
}
export const cordId = (c: Cord) => (c.line ? 'line:' : 'part:') + c.to;
export const hardwareCost = (g?: Gear) => (g ? fittings[g.kind].extra + railCost(g) + (g.armor ? 5 : 0) + (g.cords?.length ?? 0) : 0);
export const FEED = { dog: 3, bear: 8 } as const;
export const contents = (k: Fitting) => (animal(k) ? { food: FEED[k] } : k === 'pitch' ? { wood: 2, food: 2 } : k === 'water' ? { wood: 1 } : {});
export const weightOfGear = (p: Piece) => {
  const g = p.gear!,
    d = p.cut!;
  if (animal(g.kind)) return g.kind === 'dog' ? 42 : 245;
  if (g.kind === 'smokePot') return 8;
  if (g.kind === 'brazier') return 46;
  if (g.kind === 'powderKeg') return 38;
  if (liquid(g.kind)) return 24 + (p.motion?.used ? 0 : g.kind === 'water' ? 155 : 124);
  if (movingGear(g.kind)) return Math.round(210 * d[0] * d[1] * d[2] + (g.armor ? 230 : 0));
  return { alarm: 44, bow: 53, plate: 18, lever: 11, contact: 4, trip: 2, ring: 3 }[g.kind as 'alarm'] ?? 24;
};
export const flatbed = (g?: Gear) => g?.kind === 'cart' && g.drop !== undefined;
// A release cord fits a catch. A load-bearing rope or chain only pulls.
export const cartBrake = (id: string, pieces: Piece[]) =>
  pieces.some(p => p.gear?.cords?.some(c => !c.line && c.to === id));
export const grade = (g: Gear) => g.sections ? 0 : (g.drop || 0) / (g.travel || 1);
// Outboard legs keep the deck clear. Each pair is a pair of ordinary
// posts in the design, so copying, turning and repairing use normal IDs.
export function trestles(p: Piece): V3[] {
  const g = p.gear!;
  if (!flatbed(g)) return [];
  const feet: V3[] = [], center: V3 = [p.x, p.y - p.cut![1]/2, p.z];
  for (const leg of railProfile(g).legs) for (const side of [-1,1]) {
    feet.push(add(center, rot(yawQ(p.yaw*Math.PI/180),
      [side*(p.cut![0]/2+.19), leg.y, leg.x])));
  }
  return feet;
}
export function journey(p: Piece): V3 {
  const g = p.gear!;
  return rot(
    yawQ((p.yaw * Math.PI) / 180),
    g.kind === 'cart' ? [0, -grade(g), 1] : g.rail === 'left' ? [-1, 0, 0] : g.rail === 'right' ? [1, 0, 0] : [0, 1, 0],
  );
}
export function cordStart(p: Piece): V3 {
  return [p.x, Math.max(0.06, p.y), p.z];
}
export function cordEnd(c: Cord, pieces: Piece[], ties: Fastening[]): V3 | undefined {
  const f = c.line ? ties.find((f) => f.id === c.to) : undefined;
  const p = pieces.find((p) => p.id === (c.line ? f?.a : c.to));
  if (!p) return;
  if (f?.cable) {
    return add([p.x, p.y, p.z], rot(pieceQ(p), f.cable.a));
  }
  if (liquid(p.gear?.kind)) return add([p.x, p.y, p.z], rot(yawQ((p.yaw * Math.PI) / 180), [0, -0.19, -0.49]));
  return [p.x, p.y, p.z];
}
export function gearIssue(p: Piece) {
  const g = p.gear;
  if (g === undefined) return p.motion === undefined ? undefined : 'Missing mechanism';
  if (
    !g ||
    typeof g.kind !== 'string' ||
    !Object.hasOwn(fittings, g.kind) ||
    p.kind !== fittings[g.kind].kind ||
    !p.cut ||
    p.sawn ||
    p.tree ||
    p.sling ||
    p.cargo ||
    (!liquid(g.kind) && (p.pitch || p.roll))
  )
    return 'Invalid workshop fitting';
  if (vessel(g.kind) && p.cut.some((v,i) => v !== fittings[g.kind].size[i])) return 'Use the original vessel dimensions';
  if (ring(g.kind) && (p.cut.some((v,i)=>v!==fittings.ring.size[i]) || p.motion || Object.keys(g).some(k=>k!=='kind')))
    return 'A rope join cannot be cut or fitted with hardware';
  if (animal(g.kind) && (p.cut.some((v,i)=>v!==fittings[g.kind].size[i]) || p.motion || Object.keys(g).some(k=>k!=='kind')))
    return 'Animals need their own space and cannot be fitted with hardware';
  if (g.lowAim !== undefined && (g.kind !== 'bow' || typeof g.lowAim !== 'boolean')) return 'Invalid crossbow aim';
  if (g.sealed !== undefined && (!liquid(g.kind) || typeof g.sealed !== 'boolean')) return 'Invalid cask lid';
  if (g.fireBolt !== undefined && (g.kind !== 'bow' || typeof g.fireBolt !== 'boolean')) return 'Invalid crossbow load';
  if (g.framed !== undefined && (typeof g.framed !== 'boolean' || g.kind !== 'slide' || (g.framed && g.rail !== 'up')))
    return 'Frame mounts need vertical rails';
  if ([g.follow, g.winch, g.latch, g.armor].some((v) => v !== undefined && typeof v !== 'boolean'))
    return 'Invalid mechanism setting';
  if (g.kind === 'slide' && !['up', 'left', 'right'].includes(g.rail ?? '')) return 'Choose a rail direction';
  if (
    movingGear(g.kind) &&
    (!Number.isFinite(g.travel) || !Number.isFinite(g.stop) || g.stop! < 0.1 || g.stop! > g.travel! || g.travel! > 30)
  )
    return 'Move the stop inside the guide rail';
  const railError = trackIssue(g);
  if (railError) return railError;
  if (g.endHeight !== undefined && (!flatbed(g) || !Number.isFinite(g.endHeight) || g.endHeight < 0 || (g.endHeight > 0 && g.endHeight < .05)))
    return 'Choose a valid height for the end of the track';
  if (g.drop !== undefined && (!flatbed(g) || !Number.isFinite(g.drop) || g.drop < 0 || grade(g) > .750001 || (!g.sections && g.drop > 0 && !g.endHeight && g.drop/Math.ceil(g.travel! / 3.5) < .049999)))
    return 'Allow 5 cm per support row and up to 0.75 m drop per metre of track';
  if (g.kind === 'plate' && (!Number.isFinite(g.threshold) || g.threshold! < PLATE_LOAD.min || g.threshold! > PLATE_LOAD.max))
    return 'Choose a plate load between 1 and 5000 kg';
  if (
    g.cords !== undefined &&
    (!triggers(g.kind) ||
      !Array.isArray(g.cords) ||
      g.cords.length > 32 ||
      g.cords.some(
        (c) =>
          !c ||
          typeof c.to !== 'string' ||
          c.to.length > 120 ||
          c.to === p.id ||
          (c.line !== undefined && c.line !== true) ||
          (c.via !== undefined && (!Array.isArray(c.via) || c.via.length !== 3 || !c.via.every(Number.isFinite))),
      ) ||
      new Set(g.cords.map(cordId)).size !== g.cords.length)
  )
    return 'Invalid trigger cord';
  if (p.motion !== undefined) {
    const a = p.motion;
    const valid = (point: number[], n: number) =>
      Array.isArray(point) && point.length === n && point.every((x) => Number.isFinite(x) && Math.abs(x) < 1e4);
    if (a?.barrel !== undefined) {
      const pose = a.barrel;
      if (
        !looseGear(g.kind) ||
        !pose ||
        !valid(pose.pos, 3) ||
        !valid(pose.rotation, 4) ||
        Math.abs(Math.hypot(...pose.rotation) - 1) > 0.001 ||
        !valid(pose.velocity, 3) ||
        !valid(pose.spin, 3)
      )
        return 'Invalid saved cask pose';
    }
    if (
      !a ||
      typeof a !== 'object' ||
      Array.isArray(a) ||
      (a.tipped !== undefined && (!liquid(g.kind) || typeof a.tipped !== 'boolean')) ||
      (a.used !== undefined && typeof a.used !== 'boolean') ||
      (a.jam !== undefined && (typeof a.jam !== 'string' || a.jam.length > 180)) ||
      [a.at, a.want].some((v) => v !== undefined && (!movingGear(g.kind) || !Number.isFinite(v) || v < 0 || v > g.stop!)) ||
      (a.brokenRails !== undefined && (!flatbed(g) || !Array.isArray(a.brokenRails) ||
        a.brokenRails.length > 70 || new Set(a.brokenRails).size !== a.brokenRails.length ||
        a.brokenRails.some(i=>!Number.isInteger(i) || i<0 || i>=railProfile(g).stations.length-1))) ||
      (a.cuts !== undefined &&
        (!Array.isArray(a.cuts) ||
          a.cuts.length > (g.cords?.length ?? 0) ||
          new Set(a.cuts).size !== a.cuts.length ||
          a.cuts.some((k) => !g.cords?.some((c) => cordId(c) === k))))
    )
      return 'Invalid saved mechanism state';
  }
  return;
}
function connected(c: Cord, pieces: Piece[], ties: Fastening[]) {
  if (c.line) return ties.some(f => f.id === c.to && f.cable);
  const other = pieces.find(q => q.id === c.to)?.gear;
  return other && !vessel(other.kind) && !animal(other.kind) && !triggers(other.kind);
}
export function cordIssue(pieces: Piece[], ties: Fastening[]) {
  for (const p of pieces) {
    const bad = gearIssue(p);
    if (bad) return bad;
    if (p.gear?.cords?.some(c => !connected(c, pieces, ties))) return 'Reconnect the loose trigger cord';
  }
}
export function remapGear(
  g: Gear,
  ids: Map<string, string>,
  joints: Map<string, string>,
  transform: (via: V3) => V3,
  mirror = false,
): Gear {
  const gear = { ...g };
  if (mirror && gear.rail && gear.rail !== 'up') gear.rail = gear.rail === 'left' ? 'right' : 'left';
  if (g.cords)
    gear.cords = g.cords.flatMap((c) => {
      const to = (c.line ? joints : ids).get(c.to);
      return to ? [{ ...c, to, ...(c.via && { via: transform(c.via) }) }] : [];
    });
  return gear;
}
export function pruneCords(pieces: Piece[], ties: Fastening[]) {
  return pieces.map((p) => {
    const g = p.gear;
    if (!g?.cords?.length) return p;
    const cords = g.cords.filter(c => connected(c, pieces, ties));
    return cords.length === g.cords.length ? p : { ...p, gear: { ...g, cords } };
  });
}
