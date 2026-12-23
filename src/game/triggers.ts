// What sets a trap off, moved on its own while the rest of the trap stays put. Pure functions, like the rest of editing.
import { controlAt, inRect, surfaceAt, wireError, wirePoints, type Blueprint, type Piece, type Rig, type Scenario, type V3 } from '../sim/model.ts';
import { groupAt } from './designer.ts';
import { GRID, applyGhost } from './editing.ts';
import { members, shift } from './groups.ts';
import type { Ghost } from './editing.ts';

export type Line = [V3, V3];
/** One thing to take hold of: an end of a tripwire, a whole wire, a release, or a plate, lever or trip line. */
export interface Handle { key: string; /** the piece it belongs to */ p: string; f?: string; end?: 0 | 1; at: V3; /** height above the ground */ lift: number; line?: Line }
export interface Moved { at: V3; line?: Line; error: string | null; ghosts?: Ghost[]; next: (b: Blueprint) => Blueprint }

const r3 = (v: number) => +v.toFixed(3) + 0;
const LIFT = { wire: 0.24, plate: 0.045, cord: 1.05, lever: 1.05 } as const;
/** The short wire of a ready-made trap, across its own middle. */
const across = (p: Piece, [x, y, z]: V3): Line => { const a = p.sling ? (p.yaw * Math.PI) / 180 : 0, c = 1.22 * Math.cos(a), s = 1.22 * Math.sin(a); return [[x - c, y, z + s], [x + c, y, z - s]]; };

export function handles(bp: Blueprint, sc: Scenario): Handle[] {
  const out: Handle[] = [], seen = new Set<string>();
  for (const f of bp.fastenings) {
    const rig = f.rig; if (!rig || rig.mode === 'weak') continue;
    const p = bp.pieces.find(q => q.id === f.a); if (!p || p.fixed || p.inactive) continue;
    const lift = LIFT[rig.mode];
    if (!rig.wire) { const at = controlAt(p, sc, rig); out.push({ key: f.id, p: p.id, f: f.id, at, lift, ...(rig.mode === 'wire' && { line: across(p, at) }) }); continue; }
    const line = wirePoints(p, sc, rig), key = line.map(e => `${e[0].toFixed(3)},${e[2].toFixed(3)}`).sort().join('|');
    if (seen.has(key)) continue; seen.add(key); // ropes that share one wire
    for (const end of [0, 1] as const) out.push({ key: `${f.id}:${end}`, p: p.id, f: f.id, end, at: line[end], lift });
    out.push({ key: f.id, p: p.id, f: f.id, at: line[0].map((v, k) => (v + line[1][k]) / 2) as V3, lift, line });
  }
  for (const p of bp.pieces) if ((p.gear?.kind === 'plate' || p.gear?.kind === 'lever' || p.gear?.kind === 'trip') && !p.fixed && !p.inactive && members(p.id, bp).length > 1)
    out.push({ key: p.id, p: p.id, at: [p.x, p.y, p.z], lift: p.y - surfaceAt(p.x, p.z, [], sc.terrain) });
  return out;
}

/** The handle put at x, z. Nothing changes until `next` is applied. */
export function moveTrigger(h: Handle, x: number, z: number, bp: Blueprint, sc: Scenario, free = false): Moved {
  const step = free ? 0.01 : GRID, g = (v: number) => r3(Math.round(v / step) * step), same = (b: Blueprint) => b;
  if (!h.f) {
    const ghosts = shift([h.p], { dx: r3(g(x) - h.at[0]), dz: r3(g(z) - h.at[2]) }, bp, sc);
    return { at: [g(x), h.at[1], g(z)], error: ghosts[0].error, ghosts, next: ghosts[0].error ? same : applyGhost(ghosts[0], sc) };
  }
  const target = bp.fastenings.find(f => f.id === h.f)!, host = (id: string) => bp.pieces.find(p => p.id === id)!, rigs = new Map<string, Rig>(); let error: string | null = null;
  if (!target.rig!.wire) {
    const p = host(target.a), to: V3 = [g(x), 0, g(z)], rig = { ...target.rig!, dx: r3(to[0] - p.x), dz: r3(to[2] - p.z) }; to[1] = r3(surfaceAt(to[0], to[2], [], sc.terrain) + h.lift);
    if (!inRect(sc.build, to[0], to[2])) error = 'Keep the release inside the build area';
    else if (Math.max(Math.abs(rig.dx), Math.abs(rig.dz)) > 6) error = 'Too far from the trap. Its cord reaches 6 m';
    rigs.set(target.id, rig);
    return { at: to, error, ...(rig.mode === 'wire' && { line: across(p, to) }), next: error ? same : swap(rigs) };
  }
  // Both ends in the yard, so every rope on this wire gets the same ones.
  const old = wirePoints(host(target.a), sc, target.rig!), [dx, dz] = [g(x - h.at[0]), g(z - h.at[2])];
  const ends = old.map((e, i) => (h.end === undefined ? [r3(e[0] + dx), r3(e[2] + dz)] : i === h.end ? [g(x), g(z)] : [e[0], e[2]]));
  for (const f of new Set([target, ...groupAt(bp, target)])) {
    const p = host(f.a), was = wirePoints(p, sc, f.rig!), flip = Math.hypot(was[0][0] - old[0][0], was[0][2] - old[0][2]) > 0.001, [a, b] = flip ? [ends[1], ends[0]] : ends;
    const wire: Rig['wire'] = [r3(a[0] - p.x), r3(a[1] - p.z), r3(b[0] - p.x), r3(b[1] - p.z)], rig = { ...f.rig!, wire, dx: (wire[0] + wire[2]) / 2, dz: (wire[1] + wire[3]) / 2 };
    error ??= wireError(p, sc, rig); rigs.set(f.id, rig);
  }
  const line = wirePoints(host(target.a), sc, rigs.get(target.id)!);
  return { at: h.end === undefined ? (line[0].map((v, k) => (v + line[1][k]) / 2) as V3) : line[h.end], line, error, next: error ? same : swap(rigs) };
}
const swap = (rigs: Map<string, Rig>) => (b: Blueprint): Blueprint => ({ ...b, fastenings: b.fastenings.map(f => (rigs.has(f.id) ? { ...f, rig: rigs.get(f.id) } : f)) });
