// The drawn assembly and the post-battle survey have different jobs.
// Never use the player's current library entry or a shared part name to
// reconstitute a placed machine. In particular, an intact loose stone is
// recoverable even when the normal wall survey puts it in the rubble pile.
import { fasteningCost, fasteningMembers, pieceCost, pieceLabel, type Piece, type Fastening } from './model.ts';
import { add, materialPrice, tiePrice, type Price } from './village.ts';
import { railCost, railProfile } from './rail.ts';
import { animal, contents, liquid } from './fittings.ts';
import type { Survey } from './sim.ts';

export type Pattern = { pieces: Piece[]; fastenings: Fastening[] };
export interface ResetBill {
  id: string;
  name: string;
  rigs: string[];
  lost: string[];
  ties: string[];
  refill: string[];
  cuts: number;
  credits: number;
  stock: Price;
}
export interface RaidPattern extends Pattern {
  // Across a mid-wave save, a released catch and a snapped line must
  // remain distinguishable even though neither is an active joint.
  released?: string[];
  /** Loose survivors already absent from the saved Long Siege blueprint. */
  releasedAlive?: string[];
}
export function captureTraps(bp: Pattern): RaidPattern {
  const pieces = bp.pieces.filter((p) => p.assembly && !p.inactive);
  const ids = new Set(pieces.map((p) => p.id));
  const fastenings = bp.fastenings.filter((f) => fasteningMembers(f).every((k) => ids.has(k)));
  return structuredClone({ pieces, fastenings });
}
export function selectRigs(plan: Pattern, rigs: string[]): Pattern {
  const pieces = plan.pieces.filter((p) => p.assembly && rigs.includes(p.assembly));
  const ids = new Set(pieces.map((p) => p.id));
  return { pieces, fastenings: plan.fastenings.filter((f) => fasteningMembers(f).every((id) => ids.has(id))) };
}
// A joint shared between two designs has just one physical life. Present
// the connected designs as a single restore choice, never bill it twice.
function groups(plan: Pattern) {
  const byPiece = new Map(plan.pieces.map((p) => [p.id, p.assembly!]));
  const links = new Map<string, Set<string>>();
  for (const key of byPiece.values()) if (!links.has(key)) links.set(key, new Set());
  for (const f of plan.fastenings) {
    const keys = fasteningMembers(f)
      .map((id) => byPiece.get(id))
      .filter((x): x is string => !!x);
    for (const a of keys) for (const b of keys) links.get(a)!.add(b);
  }
  const result: string[][] = [];
  for (const key of links.keys()) {
    const group = new Set([key]);
    for (const rig of group) {
      for (const neighbor of links.get(rig) ?? []) group.add(neighbor);
      links.delete(rig);
    }
    result.push([...group]);
  }
  return result;
}

type Charge = (name: string, credits: number) => void;
function price(group: Pattern, loss: Pick<ResetBill, 'lost' | 'ties' | 'refill' | 'cuts' | 'rigs'>, note?: Charge): ResetBill {
  const { pieces, fastenings } = group;
  if (loss.cuts) note?.('Cord and rail repairs', loss.cuts);
  let credits = loss.cuts,
    stock: Price = loss.cuts ? { wood: loss.cuts } : {};
  for (const p of pieces) {
    if (loss.lost.includes(p.id)) {
      const cost = pieceCost(p);
      credits += cost;
      note?.(pieceLabel(p.id, p).replace(/ \d+$/, ''), cost);
      stock = add(stock, materialPrice(p));
    } else if (p.gear && loss.refill.includes(p.id)) {
      const refill = contents(p.gear.kind);
      stock = add(stock, refill);
      const cost = (refill.wood ?? 0) + (refill.food ?? 0);
      credits += cost;
      note?.(animal(p.gear.kind) ? (p.gear.kind === 'dog' ? 'Feed war dog' : 'Feed bear') : p.gear.kind === 'pitch' ? 'Oil refill' : 'Water refill', cost);
    }
  }
  for (const f of fastenings)
    if (loss.ties.includes(f.id)) {
      const cost = fasteningCost(f, pieces);
      credits += cost;
      note?.('Ropes and joints', cost);
      stock = add(stock, tiePrice(f, pieces));
    }
  const name = [...new Set(pieces.map((p) => p.designName || 'Trap'))].join(' + ');
  return { ...loss, id: loss.rigs[0], name, credits, stock };
}
export function assessTraps(plan: RaidPattern, after: Survey, note?: Charge): ResetBill[] {
  if (!plan.pieces.length) return [];
  const survivors = new Map(after.pieces.map((p) => [p.id, p]));
  const releasedAlive = new Set([...(plan.releasedAlive ?? []), ...(after.releasedAlive ?? [])]);
  const recovered = new Set(after.rubble.map((r) => r.recovered));
  const held = new Set([...after.fastenings.map((f) => f.id), ...(after.held ?? []), ...(plan.released ?? [])]);
  return groups(plan).map((rigs) => {
    const group = selectRigs(plan, rigs);
    const lost: string[] = [],
      refill: string[] = [];
    let cuts = 0;
    for (const p of group.pieces) {
      const live = survivors.get(p.id);
      if (!live && !recovered.has(p.id)) {
        if (animal(p.gear?.kind) && releasedAlive.has(p.id)) refill.push(p.id);
        else lost.push(p.id);
      }
      if (!live) continue;
      if (liquid(p.gear?.kind) && live.motion?.used) refill.push(p.id);
      cuts += live.motion?.cuts?.length ?? 0;
      // Cuts are replacement wood credits. Charge only for missing spans.
      if (p.gear && live.motion?.brokenRails?.length) {
        const {stations}=railProfile(p.gear);
        const metres=live.motion.brokenRails.reduce((sum,i)=>sum+stations[i+1]-stations[i],0);
        cuts+=Math.ceil(railCost(p.gear)*metres/p.gear.travel!-1e-7);
      }
    }
    const ties = group.fastenings.filter((f) => !held.has(f.id)).map((f) => f.id);
    return price(group, { rigs, lost, ties, refill, cuts }, note);
  });
}
export const resetTotal = (bills: ResetBill[]) =>
  bills.reduce(
    (q, b) => ({
      credits: q.credits + b.credits,
      stock: add(q.stock, b.stock),
    }),
    { credits: 0, stock: {} as Price },
  );
export function resetPieces(parts: Piece[], pending: ResetBill[]) {
  const offline = new Set(pending.flatMap((q) => q.rigs));
  return parts.map((p) => {
    const copy = { ...p };
    delete copy.inactive;
    if (copy.assembly && offline.has(copy.assembly)) copy.inactive = true;
    return copy;
  });
}
export function freezeIssue(before: Pattern, after: Pattern) {
  const locked = before.pieces.filter((p) => p.inactive);
  if (!locked.length) return;
  const ids = new Set(locked.map((p) => p.id));
  const attached = (b: Pattern) => b.fastenings.filter((f) => fasteningMembers(f).some((id) => ids.has(id)));
  if (
    locked.some((p) => JSON.stringify(p) !== JSON.stringify(after.pieces.find((a) => a.id === p.id))) ||
    JSON.stringify(attached(before)) !== JSON.stringify(attached(after))
  )
    return 'Restore the inactive trap before changing it.';
}
// Reprice from the reserved pattern on load. A saved currency amount is
// never applied as a debit. Malformed invoices cannot credit the player.
export function readBills(raw: ResetBill[] | undefined, bp: Pattern): ResetBill[] | undefined {
  const locked = bp.pieces.filter((p) => p.inactive);
  if (!locked.length && raw === undefined) return;
  const ids = new Set(locked.map((p) => p.assembly));
  const fail = (): never => {
    throw Error('Invalid trap restoration record.');
  };
  if (!Array.isArray(raw) || raw.length > locked.length) return fail();
  const bills = raw.map((b) => {
    if (!b || !Array.isArray(b.rigs) || !b.rigs.length || b.rigs.some((k) => typeof k !== 'string' || !ids.delete(k)))
      return fail();
    const g = selectRigs(bp, b.rigs);
    const valid = (arr: string[], all: { id: string }[]) =>
      Array.isArray(arr) &&
      arr.length <= all.length &&
      new Set(arr).size === arr.length &&
      arr.every((id) => all.some((p) => p.id === id));
    if (
      !valid(b.lost, g.pieces) ||
      !valid(b.ties, g.fastenings) ||
      !valid(
        b.refill,
        g.pieces.filter((p) => !b.lost.includes(p.id) && (liquid(p.gear?.kind) || animal(p.gear?.kind))),
      ) ||
      !Number.isSafeInteger(b.cuts) ||
      b.cuts < 0 ||
      b.cuts > g.pieces.reduce((n, p) => n + (p.gear?.cords?.length ?? 0) + (p.gear ? railCost(p.gear) : 0), 0)
    )
      return fail();
    return price(g, { rigs: b.rigs, lost: b.lost, ties: b.ties, refill: b.refill, cuts: b.cuts });
  });
  if (ids.size) return fail();
  return bills;
}
