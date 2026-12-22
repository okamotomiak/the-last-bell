import { groundUnder, obb, pieceLabel, TOUCH, type Blueprint, type Scenario } from '../sim/model.ts';
import type { BuildingSupplies } from '../sim/village.ts';
import { previewTrap, trapFoot } from './trapPlans.ts';
import { round } from './designer.ts';

export type Centre = { x: number; z: number };
export interface Yard {
  bp: Blueprint;
  sc: Scenario;
  centre: Centre;
  floor: number;
  conflict?: number[];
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
  if (result.uneven) {
    // Name the parts in the editor, not the IDs reserved for the destination yard.
    const { first, other, rise } = result.uneven;
    const label = (i: number) => pieceLabel(draft.pieces[i].id, draft.pieces[i]);
    const [high, low] = rise > 0 ? [other, first] : [first, other];
    const error = `${label(high)} is ${+Math.abs(rise).toFixed(2)} m above ${label(low)}. Both need level ground.`;
    return { ...result, floor, error, conflict: [first, other] };
  }
  return { ...result, floor, conflict: undefined };
}

// Search nearby grid points only on request. Keep every joint and stake in
// its original local position, and let the full yard rules approve the move.
export function nearbyFit(draft: Blueprint, yard: Yard, supplies?: BuildingSupplies): Centre | undefined {
  const { sc, centre, bp } = yard;
  const feet = draft.pieces.filter(trapFoot).map(obb);
  if (feet.length < 2) return;
  const points = [];
  const radius = 16; // four metres in quarter-metre grid steps
  for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) {
    const d = i*i + j*j;
    if (!d || d > radius * radius) continue;
    const x = centre.x + i/4, z = centre.z + j/4;
    if (x >= sc.build.x0 && x <= sc.build.x1 && z >= sc.build.z0 && z <= sc.build.z1)
      points.push({x,z,d});
  }
  let checks = 0;
  for (const {x,z} of points.sort((a,b) => a.d-b.d)) {
    const height = (o: typeof feet[number]) =>
      groundUnder({...o,c:[round(o.c[0]+x),o.c[1],round(o.c[2]+z)]},sc.terrain);
    const floor = height(feet[0]);
    if (!feet.every(o => Math.abs(height(o)-floor) < TOUCH)) continue;
    // Bound costly collision checks on crowded yards.
    if (!yardFit(draft,bp,sc,{x,z},supplies).error) return {x,z};
    if (++checks >= 48) break;
  }
}
