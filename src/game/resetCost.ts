// What it is likely to cost to set a trap up again after each use, from what broke in its tests.
// The bill is the one a siege sends after a wave: lost parts, snapped ropes, emptied casks and cut lines.
import { fasteningCost, pieceCost, pieceLabel, type Blueprint } from '../sim/model.ts';
import { add, materialPrice, priceText, tiePrice, times, type Price } from '../sim/village.ts';
import { animal, contents } from '../sim/fittings.ts';
import type { ResetBill } from '../sim/trapRestoration.ts';
import { changes, counts, finished, type TestRun } from './testRuns.ts';

interface Loss { key: string; name: string; credits: number; stock: Price }
/** Every single thing on the bill. Together they are its whole price. */
export function losses(bill: ResetBill, bp: Blueprint): Loss[] {
  const all: Loss[] = [], part = (id: string) => bp.pieces.find((p) => p.id === id), plain = (id: string) => pieceLabel(id, part(id)).replace(/ \d+$/, '');
  for (const id of bill.lost) { const p = part(id); if (p) all.push({ key: id, name: plain(id), credits: pieceCost(p), stock: materialPrice(p) }); }
  for (const id of bill.ties) {
    const f = bp.fastenings.find((q) => q.id === id); if (!f) continue;
    const name = f.cable ? (f.cable.material === 'chain' ? 'Chain' : 'Rope') : 'Joint';
    all.push({ key: id, name, credits: fasteningCost(f, bp.pieces), stock: tiePrice(f, bp.pieces) });
  }
  for (const id of bill.refill) {
    const kind = part(id)!.gear!.kind, fill = contents(kind);
    const name = (animal(kind) ? 'Feed ' : 'Refill: ') + plain(id).toLowerCase();
    all.push({ key: 'fill ' + id, name, credits: (fill.wood ?? 0) + (fill.food ?? 0), stock: fill });
  }
  if (bill.cuts) all.push({ key: 'cuts', name: 'Cut cords and broken rails', credits: bill.cuts, stock: { wood: bill.cuts } });
  return all;
}

export interface LikelyLine { name: string; n: number; /** in how many of the runs */ hits: number; credits: number; stock: Price }
export interface Likely { runs: number; credits: number; stock: Price; lines: LikelyLine[]; /** the only test to go by has not run to its end */ soFar: boolean }
/** What one use of this build is likely to cost, from every test of it against any enemy. A test the player worked by hand does not count.
 * One in which the trap harmed nobody and lost nothing was no use of it, so that counts only while there is nothing else to go by. */
export function likelyReset(all: readonly TestRun[], bp: Blueprint): Likely | undefined {
  const mine = all.filter((r) => r.reset && !r.helped && counts(r.score) && changes(r.bp, bp) === 'Same build');
  const used = mine.filter(({ score: s, reset }) => s.out + s.hurt + s.knocked + s.wounds + reset!.credits > 0), from = used.length ? used : mine.slice(-1);
  if (!from.length) return;
  const seen = new Map<string, Loss & { hits: number }>();
  let credits = 0, stock: Price = {};
  for (const r of from) {
    credits += r.reset!.credits / from.length; stock = add(stock, r.reset!.stock, 1 / from.length);
    for (const l of losses(r.reset!, r.bp)) { const was = seen.get(l.key); if (was) { was.hits++; was.credits = Math.max(was.credits, l.credits); } else seen.set(l.key, { ...l, hits: 1 }); }
  }
  const lines: LikelyLine[] = [];
  for (const l of seen.values()) {
    const same = lines.find((q) => q.name === l.name && q.hits === l.hits);
    if (same) { same.n++; same.credits += l.credits; same.stock = add(same.stock, l.stock); } else lines.push({ name: l.name, n: 1, hits: l.hits, credits: l.credits, stock: times(l.stock, 1) });
  }
  return { runs: from.length, credits: Math.round(credits), stock, lines: lines.sort((a, b) => b.hits - a.hits || b.credits - a.credits), soFar: from.length === 1 && !finished(from[0].score) };
}

const tidy = (n: number) => '' + +n.toFixed(1);
export const resetText = (r: { credits: number; stock: Price }, village: boolean) => village ? priceText(r.stock) : r.credits ? tidy(r.credits) : 'Free';
/** How the price of a reset compares with an earlier run's. Nothing to say when it is the same. */
export function resetChange(now?: ResetBill, was?: ResetBill): string | undefined {
  const d = now && was ? now.credits - was.credits : 0;
  return d ? `Costs ${tidy(Math.abs(d))} ${d > 0 ? 'more' : 'less'} to reset.` : undefined;
}
