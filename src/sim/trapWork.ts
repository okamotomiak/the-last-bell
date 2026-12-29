// What a trap has used up. A deck that was let go on purpose and broke on the road is a trap at work and not a castle coming down. Pure.
import { aabbHalf, isTrap, obb, pieceLabel, surfaceAt, type Blueprint, type Box, type Fastening, type Piece } from './model.ts';
import type { SimEvent } from './tune.ts';

export interface Load { /** the ropes that hold it up until somebody lets go */ lines: Set<string>; pieces: Set<string>; /** what it hung from */ frame: Set<string> }
export interface Machine { key: string; name: string; pieces: Set<string>; loads: Load[]; /** plates, trip lines and levers */ triggers: string[] }

/** A fastening that a trigger, a lever or a cut let go of. Older recordings only name the trigger cord in the explanation. */
export const onPurpose = (e: SimEvent) => !!e.manualRelease || !!e.triggeredRelease || (e.type === 'release' && e.inferred === 'Released by a trigger cord');
/** A rope made to part under load is a trigger too. Recordings from before releases were marked say so in words only. */
const PLANNED = /^Breakaway rope reached|^The release cord burned|tripped the wire$|^Pressure plate reached/;
export const letGo = (e: SimEvent) => e.rope === 'paid' || (e.type === 'release' && (onPurpose(e) || PLANNED.test(e.inferred ?? '')));
/** A device that did the one thing it was there for: a plate pressed, a cask tipped, a bolt loosed. A door that opens is still a door. */
const worked = (e: SimEvent) => !!e.device && (e.type === 'trap' ? e.device !== 'sand' : e.type === 'fired' || (e.type === 'splash' && e.device === 'water'));

/** What comes down when these ropes let go: whatever hangs on them and on nothing else, with all that lies on top of it. */
function loadsOf(bp: Blueprint, terrain: Box[], lines: Fastening[]): Load[] {
  const by = new Map(bp.pieces.map(p => [p.id, p])), held = new Set(lines.map(f => f.id)), ties = new Map<string, Fastening[]>();
  for (const f of bp.fastenings) if (!held.has(f.id)) for (const id of [f.a, f.b]) if (id !== 'ground') ties.set(id, [...(ties.get(id) ?? []), f]);
  const box = (p: Piece) => { const o = obb(p), h = aabbHalf(o); return { x: o.c[0], z: o.c[2], hx: h[0], hz: h[2], low: o.c[1] - h[1], top: o.c[1] + h[1] }; };
  const stands = (p: Piece) => p.kind === 'post' && !p.gear || !!ties.get(p.id)?.some(f => f.b === 'ground') || box(p).low < surfaceAt(p.x, p.z, [], terrain) + 0.25;
  const reach = (from: string, rigid: boolean) => {
    const seen = new Set([from]), list = [from]; let free = true;
    for (const id of list) { if (stands(by.get(id)!)) free = false; for (const f of ties.get(id) ?? []) { const to = f.a === id ? f.b : f.a, p = by.get(to); if (!p || seen.has(to) || (rigid && (f.kind === 'rope' || f.cable || stands(p)))) continue; seen.add(to); list.push(to); } }
    return { seen, free };
  };
  /** The posts and beams it hung from: whatever its ropes run to, and what carries a beam among those. */
  const holders = (l: { lines: Set<string>; pieces: Set<string> }) => {
    const next = (ids: Iterable<string>, of: (f: Fastening) => boolean) => new Set([...ids].flatMap(id => bp.fastenings.filter(f => (f.a === id || f.b === id) && of(f)).map(f => f.a === id ? f.b : f.a)).filter(id => by.has(id) && !l.pieces.has(id)));
    const near = next(l.pieces, f => f.kind === 'rope' || !!f.cable || l.lines.has(f.id)); return new Set([...near, ...next([...near].filter(id => by.get(id)!.kind !== 'post'), f => !l.lines.has(f.id))].filter(id => ['post', 'beam', 'brace'].includes(by.get(id)!.kind)));
  };
  const out: Load[] = [];
  for (const f of lines) {
    const ends = [f.a, f.b].filter(id => by.has(id)), all = ends.map(id => reach(id, false)), hung = all.filter(x => x.free).map(x => x.seen);
    // A deck that also hangs from another rope, or a log on a hinge, is still the part that moves. The posts are not.
    const pieces = new Set((hung.length ? hung : ends.filter(id => !stands(by.get(id)!)).map(id => reach(id, true).seen)).flatMap(s => [...s])); if (!pieces.size) continue;
    const same = out.filter(l => [...l.pieces].some(id => pieces.has(id))), load: Load = { frame: new Set(), lines: new Set([f.id, ...same.flatMap(l => [...l.lines])]), pieces: new Set([...pieces, ...same.flatMap(l => [...l.pieces])]) };
    out.splice(0, out.length, ...out.filter(l => !same.includes(l)), load);
  }
  const loose = bp.pieces.filter(p => !ties.has(p.id) && !isTrap(p.kind) && !out.some(l => l.pieces.has(p.id)) && !stands(p)).map(p => ({ id: p.id, ...box(p) })).sort((a, b) => a.low - b.low);
  for (const l of out) { const under = [...l.pieces].map(id => box(by.get(id)!)); for (const s of loose) if (under.some(u => Math.abs(s.x - u.x) < u.hx && Math.abs(s.z - u.z) < u.hz && s.low > u.top - 0.2 && s.low < u.top + 0.4)) { l.pieces.add(s.id); under.push(s); } }
  for (const l of out) l.frame = holders(l);
  return out;
}

const plans = new WeakMap<Blueprint, Map<string, Machine[]>>();
export function machines(bp: Blueprint, terrain: Box[], extra: string[]): Machine[] {
  const known = plans.get(bp) ?? new Map<string, Machine[]>(), key = extra.join(); plans.set(bp, known); const was = known.get(key); if (was) return was;
  const cords = new Set([...extra, ...bp.pieces.flatMap(p => p.gear?.cords ?? []).filter(c => c.line).map(c => c.to)]), by = new Map(bp.pieces.map(p => [p.id, p])), out = new Map<string, Machine>();
  const of = (p: Piece, first: Piece) => { const k = p.assembly ?? first.id, m = out.get(k) ?? { key: k, name: p.designName ?? pieceLabel(first.id, first), pieces: new Set(p.assembly ? bp.pieces.filter(q => q.assembly === p.assembly).map(q => q.id) : []), loads: [], triggers: [] }; out.set(k, m); return m; };
  for (const l of loadsOf(bp, terrain, bp.fastenings.filter(f => f.rig || cords.has(f.id)))) { const first = by.get([...l.pieces][0])!, m = of(first, first); m.loads.push(l); for (const id of l.pieces) m.pieces.add(id); }
  // A plate set beside a trap by hand belongs to what its cord runs to.
  for (const p of bp.pieces) if (p.gear?.cords?.length) { const to = new Set(p.gear.cords.map(c => c.to)), m = (!p.assembly && [...out.values()].find(m => [...to].some(id => m.pieces.has(id)) || m.loads.some(l => [...l.lines].some(id => to.has(id))))) || of(p, p); m.triggers.push(p.id); m.pieces.add(p.id); }
  const list = [...out.values()]; known.set(key, list); return list;
}

export interface Spent { machines: Machine[]; /** when each trap first went off, in the same order */ off: (SimEvent | undefined)[]; /** the pieces used up, and since when */ spent: Map<string, number> }
export function usedUp(bp: Blueprint, terrain: Box[], events: SimEvent[]): Spent {
  const freed = new Map<string, SimEvent>(), used = new Map<string, SimEvent>(), spent = new Map<string, number>(), mark = (id: string, tick: number) => spent.set(id, Math.min(tick, spent.get(id) ?? Infinity));
  for (const e of events) { if (letGo(e) && e.tie && !freed.has(e.tie)) freed.set(e.tie, e); if (worked(e) && !used.has(e.id)) used.set(e.id, e); }
  // Only ropes that something let go of are added, not one a guard simply cut: that has no trap behind it unless a rig says so.
  const list = machines(bp, terrain, [...freed].filter(([, e]) => !e.manualRelease).map(([id]) => id).sort()), first = (es: (SimEvent | undefined)[]) => es.filter(e => !!e).sort((a, b) => a.tick - b.tick)[0] as SimEvent | undefined;
  for (const p of bp.pieces) { const e = p.gear && used.get(p.id); if (e) mark(p.id, e.tick); }
  const off = list.map(m => {
    const went = m.loads.map(l => first([...l.lines].map(id => freed.get(id))));
    m.loads.forEach((l, i) => { const e = went[i]; if (e) for (const id of l.pieces) mark(id, e.tick); });
    // A workshop trap brings its own posts, and they have done their part once nothing hangs from them. Posts it was tied to by hand may well be the castle's.
    for (const id of new Set(m.loads.flatMap(l => [...l.frame]))) if (bp.pieces.find(p => p.id === id)?.assembly) { const on = went.filter((_, i) => m.loads[i].frame.has(id)); if (on.every(e => !!e)) mark(id, Math.max(...on.map(e => e!.tick))); }
    return first([...went, ...m.triggers.map(id => used.get(id))]);
  });
  return { machines: list, off, spent };
}
