// Which breaks were meant. A trap that lets go, and what becomes of its load after that, is a trap at work and not a castle coming down. Pure.
import { isTrap, isWreck, type Blueprint } from '../sim/model.ts';
import { letGo, usedUp } from '../sim/trapWork.ts';
import { HZ, type SimEvent } from '../sim/tune.ts';
import { isFailure, rootId, type Recording } from './recording.ts';

/** `meant`: a trigger, a lever or a cut let it go. `spent`: it broke after its trap had gone off. `early`: part of a trap that came down before anybody set it off. `broke`: nothing about it was planned. */
export type Cause = 'meant' | 'spent' | 'early' | 'broke';
/** The words beside such a line. Something that simply broke needs none. */
export const noteOn = (c: Cause | null) => c === 'meant' ? 'Let go on purpose' : c === 'spent' ? 'After its trap went off' : c === 'early' ? 'Before its trap went off' : null;
/** One trap of the castle and how it did. */
export interface TrapRun { key: string; name: string; state: 'off' | 'early' | 'idle'; /** when it went off, or what came down too soon */ at?: SimEvent; downed: number; hurt: number; /** engines it wrecked */ wrecked: number }

const broken = (e: SimEvent) => (isFailure(e) && e.type !== 'shift') || e.type === 'burnt';
/** The spill of a cask is named after the cask. */
const partOf = (id: string) => rootId(id.replace(/^slick-/, ''));

export interface TrapRead { cause: (e: SimEvent) => Cause | null; /** the pieces a trap has used up, and since when */ spent: Map<string, number>; runs: TrapRun[]; /** the trap behind a blow, if it was one */ whose: (by: string) => string | undefined }
const reads = new WeakMap<Recording, { n: number; bp: Blueprint; read: TrapRead }>();
export function trapRead(r: Recording): TrapRead {
  const was = reads.get(r); if (was && was.n === r.events.length && was.bp === r.blueprint) return was.read;
  const end = (r.result?.tick ?? Infinity) + 2;
  const { machines: list, off, spent } = usedUp(r.blueprint, r.scenario.terrain, r.events);
  const foes = new Set(r.bodies.filter(b => b?.side === 'raid').map(b => b.id));
  const cause = (e: SimEvent): Cause | null => {
    if (letGo(e)) return 'meant'; if ((!broken(e) && e.type !== 'shift') || isWreck(e.id) || foes.has(e.id) || foes.has(rootId(e.id))) return null;
    const ids = [e.id, ...(e.type === 'release' && e.other ? [e.other] : [])].map(rootId);
    if (ids.some(id => e.tick >= (spent.get(id) ?? Infinity))) return 'spent';
    return e.type === 'shift' ? null : ids.some(id => hung.has(id)) ? 'early' : 'broke';
  }, hung = new Set(list.flatMap(m => m.loads.flatMap(l => [...l.pieces])));
  const shots = new Map(r.bodies.filter(b => b?.parent).map(b => [b.id, b.parent!])), owner = new Map(list.flatMap((m, i) => [...m.pieces].map(id => [id, i] as const)));
  const single = new Set(r.blueprint.pieces.filter(p => isTrap(p.kind)).map(p => p.id)), whose = (by: string) => { const id = partOf(shots.get(by) ?? by), i = owner.get(id); return i !== undefined ? list[i].key : single.has(id) ? id : undefined; };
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
  const read = { cause, spent, runs, whose }; reads.set(r, { n: r.events.length, bp: r.blueprint, read }); return read;
}
/** Breaks nobody planned, a trap that came down too soon among them. The wreck of an enemy engine is not one. */
export const realBreak = (r: Recording) => { const { cause } = trapRead(r); return (e: SimEvent) => { const c = cause(e); return c === 'early' || c === 'broke'; }; };
