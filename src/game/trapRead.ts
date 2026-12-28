// Which breaks were meant. A trap that lets go, and what becomes of its load after that, is a trap at work and not a castle coming down. Pure.
import { aabbHalf, isTrap, isWreck, obb, pieceLabel, surfaceAt, type Blueprint, type Box, type Fastening, type Piece } from '../sim/model.ts';
import { HZ, type SimEvent } from '../sim/tune.ts';
import { isFailure, rootId, type Recording } from './recording.ts';

/** `meant`: a trigger, a lever or a cut let it go. `spent`: it broke after its trap had gone off. `early`: part of a trap that came down before anybody set it off. `broke`: nothing about it was planned. */
export type Cause = 'meant' | 'spent' | 'early' | 'broke';
/** The words beside such a line. Something that simply broke needs none. */
export const noteOn = (c: Cause | null) => c === 'meant' ? 'Let go on purpose' : c === 'spent' ? 'After its trap went off' : c === 'early' ? 'Before its trap went off' : null;
interface Load { /** the ropes that hold it up until somebody lets go */ lines: Set<string>; pieces: Set<string> }
interface Machine { key: string; name: string; pieces: Set<string>; loads: Load[]; /** plates, trip lines and levers */ triggers: string[] }
/** One trap of the castle and how it did. */
export interface TrapRun { key: string; name: string; state: 'off' | 'early' | 'idle'; /** when it went off, or what came down too soon */ at?: SimEvent; downed: number; hurt: number; /** engines it wrecked */ wrecked: number }

const broken = (e: SimEvent) => (isFailure(e) && e.type !== 'shift') || e.type === 'burnt';
/** A rope made to part under load is a trigger too. Recordings from before releases were marked say so in words only. */
const PLANNED = /^Breakaway rope reached|^The release cord burned|tripped the wire$|^Pressure plate reached/;
const letGo = (e: SimEvent) => e.rope === 'paid' || (e.type === 'release' && (!isFailure(e) || PLANNED.test(e.inferred ?? '')));
/** The spill of a cask is named after the cask. */
const partOf = (id: string) => rootId(id.replace(/^slick-/, ''));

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
  const out: Load[] = [];
  for (const f of lines) {
    const ends = [f.a, f.b].filter(id => by.has(id)), all = ends.map(id => reach(id, false)), hung = all.filter(x => x.free).map(x => x.seen);
    // A deck that also hangs from another rope, or a log on a hinge, is still the part that moves. The posts are not.
    const pieces = new Set((hung.length ? hung : ends.filter(id => !stands(by.get(id)!)).map(id => reach(id, true).seen)).flatMap(s => [...s])); if (!pieces.size) continue;
    const same = out.filter(l => [...l.pieces].some(id => pieces.has(id))), load: Load = { lines: new Set([f.id, ...same.flatMap(l => [...l.lines])]), pieces: new Set([...pieces, ...same.flatMap(l => [...l.pieces])]) };
    out.splice(0, out.length, ...out.filter(l => !same.includes(l)), load);
  }
  const loose = bp.pieces.filter(p => !ties.has(p.id) && !isTrap(p.kind) && !out.some(l => l.pieces.has(p.id)) && !stands(p)).map(p => ({ id: p.id, ...box(p) })).sort((a, b) => a.low - b.low);
  for (const l of out) { const under = [...l.pieces].map(id => box(by.get(id)!)); for (const s of loose) if (under.some(u => Math.abs(s.x - u.x) < u.hx && Math.abs(s.z - u.z) < u.hz && s.low > u.top - 0.2 && s.low < u.top + 0.4)) { l.pieces.add(s.id); under.push(s); } }
  return out;
}

const plans = new WeakMap<Blueprint, Map<string, Machine[]>>();
function machines(bp: Blueprint, terrain: Box[], extra: string[]): Machine[] {
  const known = plans.get(bp) ?? new Map<string, Machine[]>(), key = extra.join(); plans.set(bp, known); const was = known.get(key); if (was) return was;
  const cords = new Set([...extra, ...bp.pieces.flatMap(p => p.gear?.cords ?? []).filter(c => c.line).map(c => c.to)]), by = new Map(bp.pieces.map(p => [p.id, p])), out = new Map<string, Machine>();
  const of = (p: Piece, first: Piece) => { const k = p.assembly ?? first.id, m = out.get(k) ?? { key: k, name: p.designName ?? pieceLabel(first.id, first), pieces: new Set(p.assembly ? bp.pieces.filter(q => q.assembly === p.assembly).map(q => q.id) : []), loads: [], triggers: [] }; out.set(k, m); return m; };
  for (const l of loadsOf(bp, terrain, bp.fastenings.filter(f => f.rig || cords.has(f.id)))) { const first = by.get([...l.pieces][0])!, m = of(first, first); m.loads.push(l); for (const id of l.pieces) m.pieces.add(id); }
  // A plate set beside a trap by hand belongs to what its cord runs to.
  for (const p of bp.pieces) if (p.gear?.cords?.length) { const to = new Set(p.gear.cords.map(c => c.to)), m = (!p.assembly && [...out.values()].find(m => [...to].some(id => m.pieces.has(id)) || m.loads.some(l => [...l.lines].some(id => to.has(id))))) || of(p, p); m.triggers.push(p.id); m.pieces.add(p.id); }
  const list = [...out.values()]; known.set(key, list); return list;
}

export interface TrapRead { cause: (e: SimEvent) => Cause | null; /** the pieces a trap has used up, and since when */ spent: Map<string, number>; runs: TrapRun[] }
const reads = new WeakMap<Recording, { n: number; bp: Blueprint; read: TrapRead }>();
export function trapRead(r: Recording): TrapRead {
  const was = reads.get(r); if (was && was.n === r.events.length && was.bp === r.blueprint) return was.read;
  const end = (r.result?.tick ?? Infinity) + 2, freed = new Map<string, SimEvent>(), used = new Map<string, SimEvent>();
  for (const e of r.events) { if (letGo(e) && e.tie && !freed.has(e.tie)) freed.set(e.tie, e); if ((e.device || e.type === 'fired') && !used.has(e.id)) used.set(e.id, e); }
  // Only ropes that something let go of are added, not one a guard simply cut: that has no trap behind it unless a rig says so.
  const list = machines(r.blueprint, r.scenario.terrain, [...freed].filter(([, e]) => !e.manualRelease).map(([id]) => id).sort()), spent = new Map<string, number>();
  const first = (es: (SimEvent | undefined)[]) => es.filter(e => !!e).sort((a, b) => a.tick - b.tick)[0] as SimEvent | undefined, mark = (id: string, tick: number) => spent.set(id, Math.min(tick, spent.get(id) ?? Infinity));
  for (const p of r.blueprint.pieces) { const e = p.gear && used.get(p.id); if (e) mark(p.id, e.tick); }
  const off = list.map(m => {
    const loads = m.loads.map(l => first([...l.lines].map(id => freed.get(id)))), all = [...loads, ...m.triggers.map(id => used.get(id))];
    m.loads.forEach((l, i) => { for (const id of l.pieces) { const e = loads[i]; if (e) mark(id, e.tick); } });
    // The posts and beams of a workshop trap have done their part once everything in it has gone off.
    if (all.length && all.every(e => !!e)) for (const id of m.pieces) mark(id, Math.max(...all.map(e => e!.tick)));
    return first(all);
  });
  const foes = new Set(r.bodies.filter(b => b?.side === 'raid').map(b => b.id));
  const cause = (e: SimEvent): Cause | null => {
    if (letGo(e)) return 'meant'; if ((!broken(e) && e.type !== 'shift') || isWreck(e.id) || foes.has(e.id) || foes.has(rootId(e.id))) return null;
    const ids = [e.id, ...(e.type === 'release' && e.other ? [e.other] : [])].map(rootId);
    if (ids.some(id => e.tick >= (spent.get(id) ?? Infinity))) return 'spent';
    return e.type === 'shift' ? null : ids.some(id => hung.has(id)) ? 'early' : 'broke';
  }, hung = new Set(list.flatMap(m => m.loads.flatMap(l => [...l.pieces])));
  const shots = new Map(r.bodies.filter(b => b?.parent).map(b => [b.id, b.parent!])), owner = new Map(list.flatMap((m, i) => [...m.pieces].map(id => [id, i] as const)));
  const set = () => list.map(() => new Set<string>()), downed = set(), hurt = set(), wrecked = set(), early: (SimEvent | undefined)[] = list.map(() => undefined);
  for (const e of r.events) {
    if (e.tick > end) break;
    if ((e.type === 'down' || e.type === 'hurt' || e.type === 'wrecked') && foes.has(e.id) && e.other) { const i = owner.get(partOf(shots.get(e.other) ?? e.other)); if (i !== undefined) (e.type === 'down' ? downed : e.type === 'hurt' ? hurt : wrecked)[i].add(e.id); }
    if (broken(e) && cause(e) === 'early') { const i = owner.get(rootId(e.id)) ?? owner.get(rootId(e.other ?? '')); if (i !== undefined) early[i] ??= e; }
  }
  const runs = list.map((m, i): TrapRun => {
    // A rope that parts in the same second as its trigger went with the trap, not before it.
    const soon = early[i] && (!off[i] || early[i]!.tick < off[i]!.tick - HZ) ? early[i] : undefined, at = soon ?? off[i];
    return { key: m.key, name: m.name, state: soon ? 'early' : at ? 'off' : 'idle', at, downed: downed[i].size, hurt: [...hurt[i]].filter(id => !downed[i].has(id) && !wrecked[i].has(id)).length, wrecked: wrecked[i].size };
  });
  const read = { cause, spent, runs }; reads.set(r, { n: r.events.length, bp: r.blueprint, read }); return read;
}
/** Breaks nobody planned, a trap that came down too soon among them. The wreck of an enemy engine is not one. */
export const realBreak = (r: Recording) => { const { cause } = trapRead(r); return (e: SimEvent) => { const c = cause(e); return c === 'early' || c === 'broke'; }; };
