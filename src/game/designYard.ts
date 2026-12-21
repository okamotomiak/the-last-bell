import type { Blueprint, Scenario } from '../sim/model.ts';
import type { BuildingSupplies } from '../sim/village.ts';
import { previewTrap } from './trapPlans.ts';
import { round } from './designer.ts';

export type Centre = { x: number; z: number };
export interface Yard {
  bp: Blueprint;
  sc: Scenario;
  centre: Centre;
  floor: number;
}

// The bench is a window on the yard. Never put the reference pieces in the
// editable blueprint. Their IDs can coincide with the draft's IDs.
export function workCentre({ build: b }: Scenario, point?: Centre): Centre {
  const centre = (lo: number, hi: number, x = (lo + hi) / 2) => Math.round(Math.max(lo, Math.min(hi, x)) * 4) / 4;
  return { x: centre(b.x0, b.x1, point?.x), z: centre(b.z0, b.z1, point?.z) };
}

export function yardFit(
  draft: Blueprint,
  base: Blueprint,
  sc: Scenario,
  centre: Centre,
  supplies?: BuildingSupplies,
  name = 'Workshop trap',
) {
  // Saved plans are re-centred on the cursor. For exact placement keep the
  // original coordinates, including off-centre tripwires and moving pulleys.
  const plan = {
    name,
    workshop: true as const,
    resetAfterRaid: true as const,
    pieces: draft.pieces,
    fastenings: draft.fastenings,
  };
  const result = previewTrap(plan, { ...centre, yaw: 0 }, base, sc, supplies);
  const first = result.ghosts[0]?.piece;
  const floor = first ? round(first.y - draft.pieces[0].y) : 0;
  return { ...result, floor };
}
