import { deadfallParts } from '../sim/deadfall.ts';
import type { Blueprint, Deadfall, Piece, Scenario } from '../sim/model.ts';
import { attached, suspensionPreview, type Ghost } from './editing.ts';

/** The first post determines which way the chute faces. Resolve both ids against
 * the current yard before fitting so a stale selection cannot create loose cargo. */
export function deadfallRig(kind: Deadfall, left: Piece, right: Piece, bp: Blueprint, site: Scenario, count = 3): Ghost[] {
  const a = bp.pieces.find((p) => p.id === left.id);
  const b = bp.pieces.find((p) => p.id === right.id);
  if (!a || !b || a === b || [a, b].some((p) => p.kind !== 'post' || p.fixed || p.tree))
    return [{ error: 'Choose two different timber posts for the deadfall' }];
  if (attached(a.id, bp) || attached(b.id, bp)) return [{ error: 'One of these posts already supports a load' }];
  return suspensionPreview(deadfallParts(kind, a, b, bp.pieces, count), bp, site);
}

export const dropTitle = (kind: Deadfall) => (kind === 'grate' ? 'Drop grate' : 'Rock chute');
export const dropHint = (kind: Deadfall) =>
  kind === 'grate' ? 'Drops the loaded grate straight down.' : 'Tips the deck forward and spills the stones.';
