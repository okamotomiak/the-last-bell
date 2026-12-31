// Fits stairs to a wall: finds the wall that was meant, how high somebody has to climb, and the place where the top step meets it.
import { RISE, SPEC, aabbHalf, boxObb, footing, isStairs, isTrap, obb, overlaps, placementError, rampart, sizeOf, surfaceAt, type Blueprint, type Box, type OBB, type Piece, type Scenario, type V3 } from '../sim/model.ts';
import type { Aim, Brush, Ghost, Spot } from './editing.ts';

/** People step up this far at most, so stairs may end this far below a wall. */
const STRIDE = 0.45;
/** How far from a wall the pointer may be on the ground and still mean that wall. */
const REACH = 2.2;
/** Stairs shift along a wall by up to this much to get clear of a brace or a battlement. */
const SHIFT = 0.8;
export const TOO_HIGH = 'Too high for stairs. They reach 4 m';

const r3 = (v: number) => +v.toFixed(3), grid = (v: number) => Math.round(v / 0.25) * 0.25, deg = (a: number) => ((Math.round((a * 180) / Math.PI) % 360) + 360) % 360;
const flat = (o: OBB): OBB => ({ ...o, c: [o.c[0], 0, o.c[2]], h: [o.h[0], 1, o.h[2]] });
const top = (o: OBB) => o.c[1] + aabbHalf(o)[1], foot = (o: OBB) => o.c[1] - aabbHalf(o)[1];
const dot = (x: number, z: number, o: OBB, i: 0 | 2) => (x - o.c[0]) * o.ax[i][0] + (z - o.c[2]) * o.ax[i][2];
/** A part of a wall. A screen is the cover on top of one, which nobody stands on. */
interface Part { o: OBB; screen: boolean; floor: boolean }

const partOf = (p: Piece): Part | null => {
  if (p.inactive || p.tree || p.sling || p.cargo || p.gear || isTrap(p.kind) || isStairs(p.kind) || SPEC[p.kind].mat === 'engine' || ['brace', 'roof', 'gate', 'bridge'].includes(p.kind)) return null;
  const o = obb(p), h = aabbHalf(o), thin = Math.min(...[0, 2].map(i => o.h[i]));
  return { o, screen: p.kind !== 'post' && thin < 0.19 && h[1] > 0.3, floor: h[1] < 0.13 && h[0] > 0.3 && h[2] > 0.3 };
};
const partOfBox = (t: Box): Part | null => (rampart(t) ? { o: boxObb(t), screen: t.as === 'parapet', floor: false } : null);
const partsOf = (pieces: Piece[], sc: Scenario) => [...pieces.map(partOf), ...sc.terrain.map(partOfBox)].filter(p => p !== null);
/** Whether a part is over or under this spot on the plan. */
const covers = (o: OBB, x: number, z: number, slack = 0.02) => ([0, 2] as const).every(i => Math.abs(dot(x, z, o, i)) < o.h[i] + slack);

/** The face of a part nearest to a place: a point on it, the way out of it, and how far away it is. */
function faceOf(o: OBB, x: number, z: number) {
  const k = [dot(x, z, o, 0), dot(x, z, o, 2)], h = [o.h[0], o.h[2]], over = k.map((v, i) => Math.abs(v) - h[i]), i = over[0] > over[1] ? 0 : 1, s = k[i] < 0 ? -1 : 1, ax = o.ax[i * 2], n: [number, number] = [ax[0] * s, ax[2] * s];
  return { n, d: Math.hypot(Math.max(0, over[0]), Math.max(0, over[1])), x: x - n[0] * over[i], z: z - n[1] * over[i] };
}

/** The nearest edge of the floor or wall top the pointer is on, over the seams between its boards and stones. */
function edgeOf(on: Part, a: Aim, parts: Part[]): Face {
  const level = parts.filter(p => !p.screen && Math.abs(top(p.o) - top(on.o)) < 0.06 && Math.hypot(p.o.c[0] - a.x, p.o.c[2] - a.z) < 6); let best: Face = { ...faceOf(on.o, a.x, a.z), on }, least = Infinity;
  for (const p of level) for (const i of [0, 2] as const) for (const s of [-1, 1]) {
    const j = i ? 0 : 2, ax = p.o.ax[i], n: [number, number] = [ax[0] * s, ax[2] * s], k = dot(a.x, a.z, p.o, i) * s, out = p.o.h[i] - k; if (out < -0.01 || out > least || Math.abs(dot(a.x, a.z, p.o, j)) > p.o.h[j] + 0.02) continue;
    const x = a.x + n[0] * out, z = a.z + n[1] * out; if (level.some(q => q !== p && covers(q.o, x + n[0] * 0.1, z + n[1] * 0.1))) continue;
    least = out; best = { x, z, n, on: p };
  }
  return best;
}
interface Face { x: number; z: number; n: [number, number]; on: Part }
/** The wall that is meant: what the pointer is on, or for a pointer on the ground the nearest wall. */
function wallAt(a: Aim, hit: Piece | undefined, parts: Part[], sc: Scenario, near: boolean): Face | null {
  let on: Part | null = null;
  if (hit) on = partOf(hit);
  else for (const t of sc.terrain) { const p = partOfBox(t); if (p && [a.x, a.y, a.z].every((v, i) => Math.abs(v - t.c[i]) <= t.h[i] + 0.01)) on = p; }
  if (on) {
    if (Math.abs(a.n[1]) > 0.5) return edgeOf(on, a, parts);
    const L = Math.hypot(a.n[0], a.n[2]) || 1; return { x: a.x, z: a.z, n: [a.n[0] / L, a.n[2] / L], on };
  }
  if (!near || hit || a.n[1] < 0.5) return null;
  let best: Face | null = null, least = REACH;
  for (const p of parts) {
    if (p.screen || top(p.o) < a.y + 0.45 || foot(p.o) > a.y + RISE.max * RISE.step) continue;
    const f = faceOf(p.o, a.x, a.z); if (f.d > 0.001 && f.d < least) { least = f.d; best = { ...f, on: p }; }
  }
  return best;
}

/** How high the wall is above this face. It follows what is stacked there, up to the first floor or whatever the pointer is on, and leaves battlements out. */
function heightAt(f: Face, a: Aim, parts: Part[]): number {
  const i = Math.abs(f.on.o.ax[0][0] * f.n[0] + f.on.o.ax[0][2] * f.n[1]) > 0.7 ? 0 : 2, inside = Math.min(0.2, f.on.o.h[i]), x = f.x - f.n[0] * inside, z = f.z - f.n[1] * inside, here = parts.filter(p => !p.screen && covers(p.o, x, z));
  let y = top(f.on.o), floor = f.on.floor;
  if (f.on.screen) { const under = here.filter(p => top(p.o) < foot(f.on.o) + 0.1).sort((p, q) => top(q.o) - top(p.o))[0]; if (under) return top(under.o); }
  for (let n = 0; n < 40; n++) {
    if (floor && a.y < y + 0.05) break;
    const next = here.find(p => top(p.o) > y + 0.02 && Math.abs(foot(p.o) - y) < 0.12); if (!next) break;
    y = top(next.o); floor = next.floor;
  }
  return y;
}

/** Steps to a top this high above the foot of the stairs. */
export const stepsTo = (high: number) => Math.min(RISE.max, Math.max(RISE.min, Math.round(high / RISE.step)));

/** Places found already in a castle as it stands. */
const places = new WeakMap<Blueprint, { sc: Scenario; at: Map<string, Spot> }>();
/** Slides stairs up to the wall that was aimed at. Null where there is none. */
export function climb(b: Brush, a: Aim, hit: Piece | undefined, bp: Blueprint, sc: Scenario): Spot | null {
  const kind = b.tool as 'stairs' | 'steps', set = kind === 'steps' ? 3 : b.wall?.steps || 0;
  // only what is close by matters, and this runs at every move of the pointer
  const all = bp.pieces.filter(p => { const [w, , l] = sizeOf(p); return Math.hypot(p.x - a.x, p.z - a.z) < 8 + (w + l) / 2; });
  const parts = partsOf(all, sc), f = wallAt(a, hit, parts, sc, !b.free && !set); if (!f) return null;
  const [nx, nz] = f.n, square = Math.abs(nx) > 0.99 || Math.abs(nz) > 0.99, yaw = (deg(Math.atan2(-nx, -nz)) + b.yaw) % 360, high = heightAt(f, a, parts);
  const x0 = square && Math.abs(nx) < 0.5 && !b.free ? grid(f.x) : f.x, z0 = square && Math.abs(nz) < 0.5 && !b.free ? grid(f.z) : f.z;
  const ground = surfaceAt(x0 + nx * 0.2, z0 + nz * 0.2, [], sc.terrain), deck = surfaceAt(x0 + nx * 1.2, z0 + nz * 1.2, all, sc.terrain, 0.12, high - RISE.min * RISE.step + 0.05);
  const turned = b.yaw % 360 !== 0;

  // the pointer moves a lot more often than the place it means
  let kept = places.get(bp); if (!kept || kept.sc !== sc) places.set(bp, kept = { sc, at: new Map() });
  const key = [kind, set, b.free, b.yaw, x0, z0, nx, nz, high, ground, deck].map(v => typeof v === 'number' ? v.toFixed(3) : v).join(), known = kept.at.get(key); if (known) return known;
  const keep = (spot: Spot) => { kept.at.set(key, spot); return spot; };

  const land = (base: number): { spot: Spot; piece: Piece } => {
    const rise = set || stepsTo(high - base), up = base + rise * RISE.step, tall = !set && high - up > STRIDE;
    const shape = { kind, yaw, ...(kind === 'stairs' && { rise }) }, half = sizeOf(shape)[2] / 2, across = aabbHalf(obb({ ...shape, x: 0, y: 0, z: 0 }));
    const seen = new Set<string>(), room = Math.hypot(half, 0.6), blocks = [...all.filter(p => !isTrap(p.kind) && p.kind !== 'brace' && !p.inactive).map(p => obb(p)), ...sc.terrain.filter(t => t.as !== 'tree').map(boxObb)]
      .filter(o => Math.hypot(o.c[0] - x0, o.c[2] - z0) < 5 + Math.max(o.h[0], o.h[2]) && top(o) > base + 0.02 && foot(o) < Math.max(up, tall ? up : high) - 0.02).map(flat)
      // stones on top of each other are one obstacle
      .filter(o => { const k = [o.c[0], o.c[2], o.h[0], o.h[2], o.ax[0][0]].map(v => v.toFixed(2)).join(); return !seen.has(k) && !!seen.add(k); });
    /** Flush with the face, or as far out as an overhanging floor asks for. */
    const slide = (s: number) => {
      const x = x0 - nz * s, z = z0 + nx * s, start = turned ? Math.abs(nx) * across[0] + Math.abs(nz) * across[2] : half; let t = start + 0.005, stuck = true;
      const hits = (out: number) => {
        const px = x + nx * out, pz = z + nz * out, own = flat(obb({ ...shape, x: px, y: 0, z: pz }));
        return blocks.some(o => Math.hypot(o.c[0] - px, o.c[2] - pz) < room + Math.hypot(o.h[0], o.h[2]) && overlaps(own, o));
      };
      // out in long steps, then back in short ones
      for (let k = 0; k < 15; k++) if (!hits(start + 0.005 + k * 0.1)) { stuck = false; t = start + 0.005 + k * 0.1; while (k && t > start + 0.02 && !hits(t - 0.02)) t -= 0.02; break; }
      const piece: Piece = { id: '', ...shape, x: r3(x + nx * t), y: r3(base + (rise * RISE.step) / 2), z: r3(z + nz * t) };
      // somewhere to step off at the top, for the left foot, the middle and the right foot
      const clear = [-0.35, 0, 0.35].filter(w => { const lx = x - nz * w + nx * (t - half - 0.25), lz = z + nx * w + nz * (t - half - 0.25); return Math.abs(surfaceAt(lx, lz, all, sc.terrain, 0.05, up + STRIDE) - up) <= STRIDE && !parts.some(p => p.screen && covers(p.o, lx, lz, 0.1) && top(p.o) > up + STRIDE && foot(p.o) < up + 1.5); }).length;
      return { piece, clear, gap: t - start, bad: stuck };
    };
    let best = slide(0), most = -Infinity;
    /** Checks the whole place only where it could be better than the one found so far. */
    const worth = (k: typeof best, s: number) => { const w = k.clear - Math.abs(s) - 3 * k.gap - (k.bad ? 10 : 0); return w > most + 0.01 && !k.bad && placementError(k.piece, all, sc, bp.rubble) ? w - 10 : w; };
    if (!b.free && !turned) {
      most = worth(best, 0);
      if (most < 2.7) for (let i = 1; i * 0.1 <= SHIFT + 0.001; i++) {
        if (3 - i * 0.1 <= most) break; // no place this far along can be better
        for (const s of [i * 0.1, -i * 0.1]) { const k = slide(s), w = worth(k, s); if (w > most + 0.01) { most = w; best = k; } }
      }
    }
    const { piece } = best; return { piece, spot: { x: piece.x, z: piece.z, yaw, roll: 0, ...(kind === 'stairs' && { rise }), ...(tall && { error: TOO_HIGH }), ...(base > ground + 0.03 && { on: base }) } };
  };
  // from the floor in front of it where that has room for all of the stairs, else from the ground
  if (kind === 'stairs' && deck > ground + 0.95) { const s = land(deck); if (footing(s.piece, all, sc.terrain)) return keep(s.spot); }
  return keep(land(ground).spot);
}

/** The same stairs with another number of steps. The top end stays where it is. */
export function restep(p: Piece, rise: number, bp: Blueprint, sc: Scenario): Ghost {
  const { rise: _, ...rest } = p, was = sizeOf(p), a = (p.yaw * Math.PI) / 180, back = (was[2] - rise * RISE.step) / 2, q: Piece = { ...rest, ...(rise !== 6 && { rise }), x: r3(p.x + Math.sin(a) * back), z: r3(p.z + Math.cos(a) * back), y: r3(p.y + (rise * RISE.step - was[1]) / 2) };
  return { piece: q, error: placementError(q, bp.pieces, sc, bp.rubble) };
}
/** Stairs that stand already, fitted to the wall they lead up to. Null where there is no wall. */
export function refit(p: Piece, bp: Blueprint, sc: Scenario): Ghost | null {
  const others = { ...bp, pieces: bp.pieces.filter(q => q.id !== p.id) }, [, h, l] = sizeOf(p), a = (p.yaw * Math.PI) / 180, base = p.y - h / 2, at = l / 2 - 0.1;
  const aim: Aim = { x: p.x + Math.sin(a) * at, y: base, z: p.z + Math.cos(a) * at, n: [0, 1, 0] as V3, id: null };
  const s = climb({ tool: 'stairs', yaw: 0, roll: null, lift: 0, fastenWith: 'rope' }, aim, undefined, others, sc); if (!s) return null;
  const { rise: _, ...rest } = p, q: Piece = { ...rest, ...(s.rise !== 6 && { rise: s.rise }), x: s.x, z: s.z, yaw: s.yaw, y: 0 };
  const floor = s.on ?? surfaceAt(s.x, s.z, [], sc.terrain); q.y = r3(floor + sizeOf(q)[1] / 2);
  return { piece: q, error: s.error ?? placementError(q, others.pieces, sc, bp.rubble) };
}
