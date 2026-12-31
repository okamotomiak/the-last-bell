// Use the editor's exact placement, including automatically created joints.
// Do this on pointer changes only, never in the frame loop.
import { fasteningCost, FASTEN_COST, cost, isBuilding, stoneUnits, isStone, type Blueprint, type FastenKind, type Scenario } from '../sim/model.ts';
import { spend, type SurvivalState } from '../sim/survival.ts';
import { SITE, holds, priceOf, priceText, wayTo } from '../sim/village.ts';
import { applyGhost, place, type Ghost } from './editing.ts';

/** What a short walk is worth, while there is still time to pick another spot. */
const haul = (p: { kind: string; x: number; z: number }, bp: Blueprint) => !isBuilding(p.kind) || !SITE[p.kind].makes ? '' : `${Math.round(wayTo(bp.pieces, p.x, p.z))} m to ${bp.pieces.some(q => holds(q.kind)) ? 'your stockpile' : 'the bell'}`;

/** Credits still free to spend in this yard. Null where nothing limits them. */
export const purse = (bp: Blueprint, s: Scenario, sv?: SurvivalState | null) =>
  sv ? Math.floor(sv.credits) : s.budget === null ? null : Math.max(0, s.budget - cost(bp));

export function preview(list: Ghost[], bp: Blueprint, s: Scenario, kind: FastenKind, moving: boolean, sv?: SurvivalState | null) {
  if (!list.length) return null;
  const valid = list.filter(x => !x.error), n = valid.length, error = list.find(x => x.error)?.error ?? null;
  if (!n) return { n, error, price: '', detail: '' };
  const swing = valid.find(g=>g.piece?.sling);
  const copied = valid[0].assembly?.copied;
  const rack = moving || copied ? (n > 1 ? n + ' pieces together' : '') : valid[0].assembly ? 'Saved trap · ' + n + ' pieces' : swing?.piece?.sling?.deadfall ? (swing.piece.sling.deadfall === 'chute' ? 'Tips forward' : 'Drops straight down') + ' · Tripwire · Select the deck to change release' : swing ? 'Two anchors · Tripwire · Select the load to change its release' : valid[0].piece?.tree ? 'Select a tree to hang a load' : valid[0].piece?.kind === 'logroll' ? valid[0].piece.mounted ? 'Wall rack · Select and release in battle' : 'Ground rack · Trip line' : '';
  const after = (moving ? applyGhost(valid[0], s) : place(valid, s, kind))(bp);
  const prefix = n > 1 && !moving ? `${n} for ` : '';
  if (s.village) {
    const oldUnits = new Set(bp.units.map(u => u.id));
    const added = {
      pieces: after.pieces.slice(bp.pieces.length),
      units: after.units.filter(u => !oldUnits.has(u.id)),
      fastenings: after.fastenings.slice(bp.fastenings.length),
    };
    return { n, error, price: prefix + priceText(priceOf(added)), detail: rack || haul(added.pieces[0] ?? valid[0], bp) };
  }

  const spent = cost(after), delta = spent - cost(bp);
  // Count only the ties this placement adds. Stairs can have a variable
  // base price, and existing fixed castle ties are free.
  const tied = moving || bp.pieces.some(p => p.fixed) ? [] : after.fastenings.slice(bp.fastenings.length);
  const fees = tied.reduce((sum, tie) => sum + fasteningCost(tie,after.pieces), 0);
  const material = [...new Set(tied.map(f => f.cable?.material ?? f.kind))].join(' + ');
  const breakdown = fees ? `${n > 1 ? n + ' pieces · ' : ''}${delta - fees} + ${fees} for ties = ` : '';
  // Survival keeps fractional refunds. Match the purse in both placement readouts.
  const remaining = sv ? spend(sv, after) : s.budget === null ? null : s.budget - spent;
  const left = typeof remaining === 'number' ? Math.floor(remaining) : remaining;
  const change = delta < 0 ? `Refund ${-delta}` : delta === 0 && moving ? 'No charge' : `${delta} credits`;
  const balance = typeof left !== 'number' ? '' : left < 0 ? ` · ${-left} over` : ` · ${left} left`;
  const joints = fees ? `${tied.length} ${material} ${tied.length === 1 ? 'tie' : 'ties'} ${copied ? 'copied' : valid[0].assembly ? 'from plan' : 'added automatically'}` : '';
  const star = !sv && s.budget !== null && spent > s.thrift ? `★ ${spent - s.thrift} over target` : '';
  const detail = [rack, joints, star].filter(Boolean).join(' · ');
  const supply = !moving && valid.some(g => isStone(g.piece?.kind)) &&
    after.pieces.reduce((n,p)=>n+stoneUnits(p),0) > s.stoneSupply;
  const rope = tied.filter(t => t.kind === 'rope' || t.kind === 'iron');
  const diff = swing || valid[0].assembly ? 0 : rope.length * (FASTEN_COST.iron - FASTEN_COST.rope);
  const compare = diff ? kind === 'iron' ? `Rope −${diff}` : `Iron +${diff}` : '';
  return { n, error: typeof left === 'string' ? left : error || (supply ? 'Stone limit' : null),
    price: (fees ? '' : prefix) + change + balance, breakdown, detail, total: change,
    left: typeof left === 'number' ? left : null, compare, fees, base: delta - fees };
}
