// Blueprint data model and the geometry the editor, validator and simulation share.
export type Kind = 'post' | 'beam' | 'stone';
export type FastenKind = 'rope' | 'iron';
export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];

export interface Piece {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export interface Fastening {
  id: string;
  a: string;
  b: string;
  kind: FastenKind;
} // b may be 'ground'
export interface Blueprint {
  version: 1;
  scenario: string;
  scenarioVersion: number;
  seed: number;
  pieces: Piece[];
  fastenings: Fastening[];
}
export interface Impact {
  t: number;
  from: V3;
  target: V3;
  mass: number;
  flight: number;
}
export interface Box {
  c: V3;
  h: V3;
}
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export interface Scenario {
  id: string;
  version: number;
  name: string;
  lesson: string;
  brief: string;
  seed: number;
  budget: number | null;
  thrift: number;
  stoneSupply: number;
  allowed: Kind[];
  duration: number;
  objective: boolean;
  terrain: Box[];
  build: Rect;
  entry: Rect;
  yard: Rect;
  bell: V3;
  ring: number;
  markY: number; // bell = ground point under the bell
  groups: { t: number; count: number }[];
  impacts: Impact[];
  starter: Blueprint;
}

export const SPEC = {
  post: { size: [0.4, 2.4, 0.4] as V3, cost: 4, name: 'Post', pitch: 0.75 },
  beam: { size: [2.5, 0.3, 0.3] as V3, cost: 3, name: 'Beam', pitch: 2.5 },
  stone: { size: [0.9, 0.5, 0.5] as V3, cost: 6, name: 'Stone', pitch: 1 },
} as const;
export const FASTEN_COST: Record<FastenKind, number> = { rope: 1, iron: 2 };
export const KINDS = Object.keys(SPEC) as Kind[];

export const cost = (b: Pick<Blueprint, 'pieces' | 'fastenings'>) =>
  b.pieces.reduce((s, p) => s + SPEC[p.kind].cost, 0) + b.fastenings.reduce((s, f) => s + FASTEN_COST[f.kind], 0);

export function label(id: string) {
  if (id === 'ground') return 'Ground';
  if (id === 'bell') return 'Bell';
  const m = /^(frame-)?([a-z]+)-(\d+)([a-z]*)$/.exec(id);
  if (!m) return id;
  return `${m[1] ? 'Frame ' : ''}${m[1] ? m[2] : m[2][0].toUpperCase() + m[2].slice(1)} ${m[3].padStart(2, '0')}${m[4]}`;
}

// ---- oriented boxes (yaw only) ----
export interface OBB {
  c: V3;
  h: V3;
  cos: number;
  sin: number;
}
export function obb(p: Piece): OBB {
  const s = SPEC[p.kind].size,
    a = (p.yaw * Math.PI) / 180;
  return { c: [p.x, p.y, p.z], h: [s[0] / 2, s[1] / 2, s[2] / 2], cos: Math.cos(a), sin: Math.sin(a) };
}
export const boxObb = (b: Box): OBB => ({ c: b.c, h: b.h, cos: 1, sin: 0 });
export const aabbHalf = (o: OBB): V3 => [
  Math.abs(o.cos) * o.h[0] + Math.abs(o.sin) * o.h[2],
  o.h[1],
  Math.abs(o.sin) * o.h[0] + Math.abs(o.cos) * o.h[2],
];
const clamp = (v: number, h: number) => Math.max(-h, Math.min(h, v));
function project(o: OBB, p: V3, shrink: number): V3 {
  const dx = p[0] - o.c[0],
    dz = p[2] - o.c[2];
  const lx = clamp(dx * o.cos - dz * o.sin, o.h[0] - shrink),
    lz = clamp(dx * o.sin + dz * o.cos, o.h[2] - shrink);
  return [o.c[0] + lx * o.cos + lz * o.sin, o.c[1] + clamp(p[1] - o.c[1], o.h[1] - shrink), o.c[2] - lx * o.sin + lz * o.cos];
}
/** Closest points by alternating projection (converges for convex sets). */
function closest(a: OBB, b: OBB, shrink: number): { d: number; p: V3 } {
  const ha = aabbHalf(a),
    hb = aabbHalf(b);
  let p = [0, 1, 2].map((i) => (Math.max(a.c[i] - ha[i], b.c[i] - hb[i]) + Math.min(a.c[i] + ha[i], b.c[i] + hb[i])) / 2) as V3;
  let q = p,
    d = 0;
  for (let i = 0; i < 30; i++) {
    p = project(a, q, shrink);
    q = project(b, p, shrink);
    d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (d < 1e-4) break;
  }
  return { d, p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] };
}
export const TOUCH = 0.06;
export const overlaps = (a: OBB, b: OBB) => closest(a, b, 0.02).d < 1e-3;
export function touch(a: OBB, b: OBB): V3 | null {
  const r = closest(a, b, 0);
  return r.d <= TOUCH ? r.p : null;
}

/** Highest terrain top under a footprint. */
export function groundUnder(o: OBB, terrain: Box[]): number {
  const h = aabbHalf(o);
  let y = 0;
  for (const t of terrain)
    if (Math.abs(t.c[0] - o.c[0]) < t.h[0] + h[0] - 0.03 && Math.abs(t.c[2] - o.c[2]) < t.h[2] + h[2] - 0.03)
      y = Math.max(y, t.c[1] + t.h[1]);
  return y;
}
/** Resting height (centre y) for a piece dropped at x,z: on the ground or on whatever lies beneath. */
export function restY(p: Piece, pieces: Piece[], terrain: Box[]): number {
  const s = SPEC[p.kind].size,
    o = obb(p);
  let y = groundUnder(o, terrain);
  for (const q of pieces) {
    if (q.id === p.id) continue;
    const b = obb(q),
      flat = (v: OBB): OBB => ({ ...v, c: [v.c[0], 0, v.c[2]], h: [v.h[0], 1, v.h[2]] });
    if (overlaps(flat(o), flat(b))) y = Math.max(y, q.y + SPEC[q.kind].size[1] / 2);
  }
  return y + s[1] / 2;
}

export interface ContactSpot {
  a: string;
  b: string;
  p: V3;
}
export function contacts(pieces: Piece[], terrain: Box[]): ContactSpot[] {
  const out: ContactSpot[] = [],
    bs = pieces.map(obb);
  for (let i = 0; i < pieces.length; i++) {
    const g = groundUnder(bs[i], terrain),
      base = bs[i].c[1] - bs[i].h[1];
    if (Math.abs(base - g) < TOUCH) out.push({ a: pieces[i].id, b: 'ground', p: [bs[i].c[0], base, bs[i].c[2]] });
    for (let j = i + 1; j < pieces.length; j++) {
      const dx = bs[i].c[0] - bs[j].c[0],
        dz = bs[i].c[2] - bs[j].c[2];
      if (dx * dx + dz * dz > 7) continue;
      const p = touch(bs[i], bs[j]);
      if (p) out.push({ a: pieces[i].id, b: pieces[j].id, p });
    }
  }
  return out;
}
export const canFasten = (s: ContactSpot, kindOf: (id: string) => Kind | undefined) =>
  kindOf(s.a) !== 'stone' && kindOf(s.b) !== 'stone';
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Why a piece cannot go here, or null. */
export function placementError(p: Piece, pieces: Piece[], s: Scenario): string | null {
  const o = obb(p),
    h = aabbHalf(o),
    r = s.build;
  if (p.x - h[0] < r.x0 - 0.01 || p.x + h[0] > r.x1 + 0.01 || p.z - h[2] < r.z0 - 0.01 || p.z + h[2] > r.z1 + 0.01)
    return 'Outside the build area';
  if (p.y + o.h[1] > 7) return 'Too high';
  const ring: OBB = { c: [s.bell[0], p.y, s.bell[2]], h: [0, 0, 0], cos: 1, sin: 0 };
  if (closest(o, ring, 0).d < s.ring && p.y - o.h[1] < s.bell[1] + 2.4) return 'Keep the capture ring clear';
  const e = s.entry;
  if (p.x + h[0] > e.x0 && p.x - h[0] < e.x1 && p.z + h[2] > e.z0 && p.z - h[2] < e.z1) return 'Keep the raider entry clear';
  if (p.y - o.h[1] < -0.02) return 'Below the ground';
  for (const t of s.terrain) if (overlaps(o, boxObb(t))) return 'Embedded in rock';
  for (const q of pieces) if (q.id !== p.id && overlaps(o, obb(q))) return `Overlaps ${label(q.id)}`;
  return null;
}

/** Validates untrusted JSON. Throws with a readable reason. */
export function parseBlueprint(raw: unknown, scenarios: Record<string, Scenario>): Blueprint {
  const fail = (m: string): never => {
    throw new Error(m);
  };
  const b = raw as Blueprint;
  if (!b || typeof b !== 'object' || b.version !== 1) fail('Not a version 1 blueprint');
  if (typeof b.scenario !== 'string' || !Object.hasOwn(scenarios, b.scenario)) fail('Unknown challenge');
  const s = scenarios[b.scenario];
  if (b.scenarioVersion !== s.version)
    fail(`Made for version ${String(b.scenarioVersion)} of this challenge, this is version ${s.version}`);
  if (!Number.isInteger(b.seed)) fail('Bad seed');
  if (!Array.isArray(b.pieces) || !Array.isArray(b.fastenings) || b.pieces.length > 1200 || b.fastenings.length > 5000)
    fail('Bad piece list');
  const ids = new Map<string, Kind>(),
    pieces: Piece[] = [];
  for (const p of b.pieces) {
    if (!p || typeof p.id !== 'string' || typeof p.kind !== 'string' || !Object.hasOwn(SPEC, p.kind)) fail('Bad piece');
    if (!new RegExp(`^${p.kind}-\\d{1,5}$`).test(p.id) || ids.has(p.id)) fail(`Bad or repeated piece id`);
    if (!s.allowed.includes(p.kind)) fail(`${SPEC[p.kind].name}s are not available in this challenge`);
    if (![p.x, p.y, p.z, p.yaw].every(Number.isFinite)) fail(`Bad position for ${p.id}`);
    const q = { id: p.id, kind: p.kind, x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    const err = placementError(q, pieces, s);
    if (err) fail(`${label(p.id)}: ${err}`);
    ids.set(p.id, p.kind);
    pieces.push(q);
  }
  const touching = new Set(
    contacts(pieces, s.terrain)
      .filter((c) => canFasten(c, (i) => ids.get(i)))
      .map((c) => pairKey(c.a, c.b)),
  );
  const seen = new Set<string>(),
    fastenings: Fastening[] = [];
  for (const f of b.fastenings) {
    if (
      !f ||
      typeof f.id !== 'string' ||
      typeof f.a !== 'string' ||
      typeof f.b !== 'string' ||
      !Object.hasOwn(FASTEN_COST, f.kind)
    )
      fail('Bad fastening');
    const k = pairKey(f.a, f.b);
    if (!touching.has(k) || seen.has(k)) fail('A fastening joins pieces that do not touch');
    seen.add(k);
    fastenings.push({ id: f.id, a: f.a, b: f.b, kind: f.kind });
  }
  return { version: 1, scenario: b.scenario, scenarioVersion: b.scenarioVersion, seed: b.seed, pieces, fastenings };
}
/** Reasons a blueprint may be saved but not run. */
export function runError(b: Blueprint, s: Scenario): string | null {
  if (s.budget !== null && cost(b) > s.budget) return `Over budget by ${cost(b) - s.budget} credits`;
  const stones = b.pieces.filter((p) => p.kind === 'stone').length;
  if (stones > s.stoneSupply) return `Only ${s.stoneSupply} stones in supply`;
  return null;
}
/** Drops fastenings whose pieces no longer touch. */
export function pruneFastenings(pieces: Piece[], f: Fastening[], terrain: Box[]): Fastening[] {
  const t = new Set(contacts(pieces, terrain).map((c) => pairKey(c.a, c.b)));
  return f.filter((x) => t.has(pairKey(x.a, x.b)));
}
let uid = 0;
export function autoFasten(
  added: string[],
  pieces: Piece[],
  existing: Fastening[],
  terrain: Box[],
  kind: FastenKind = 'rope',
): Fastening[] {
  const set = new Set(added),
    kindOf = (id: string) => pieces.find((p) => p.id === id)?.kind,
    have = new Set(existing.map((f) => pairKey(f.a, f.b)));
  return contacts(pieces, terrain)
    .filter(
      (c) =>
        (set.has(c.a) || set.has(c.b)) &&
        canFasten(c, kindOf) &&
        !have.has(pairKey(c.a, c.b)) &&
        !(c.b === 'ground' && kindOf(c.a) !== 'post'),
    )
    .map((c) => ({ id: `f-${Date.now().toString(36)}-${uid++}`, a: c.a, b: c.b, kind }));
}
export function nextId(kind: Kind, pieces: Piece[]): string {
  let n = 0;
  for (const p of pieces) if (p.kind === kind) n = Math.max(n, +p.id.split('-')[1]);
  return `${kind}-${n + 1}`;
}
