import { plan, type PutUnit, type Put } from '../src/sim/layout.ts';
import { timber } from '../src/sim/fortifications.ts';
import { surfaceAt, unitError, type Blueprint, type Scenario, type Unit } from '../src/sim/model.ts';

/** Defenders need posts: a braced timber wall with a deck walk across every open stretch of the field at depth z, the ends closed with posts. Archers and two guards stand along the decks. */
function rampart(s: Scenario, pieces: Put[], units: PutUnit[], z: number, archers: number, braced = true, shields = false, gate = false, ringed = 0) {
  // a gate before the bell with a guard each side catches whatever slips past the wall (wargs)
  if (gate) { pieces.push(['gate', s.bell[0], s.bell[2] + 2.05]); units.push(['guard', s.bell[0] - 1.6, s.bell[2] + 2.05], ['guard', s.bell[0] + 1.6, s.bell[2] + 2.05]); }
  const open = (x: number) => surfaceAt(x, z, [], s.terrain) < 0.05 && surfaceAt(x, z - 1.3, [], s.terrain) < 0.05, runs: [number, number][] = [];
  let from: number | null = null, last = 0;
  for (let x = s.build.x0 + 0.1; x < s.build.x1 - 0.05; x += 0.1) {
    if (open(x)) { from ??= x; last = x; } else if (from !== null) { runs.push([from + 0.15, last - 0.15]); from = null; }
  }
  if (from !== null) runs.push([from + 0.15, last - 0.15]);
  const decks: [number, number][] = [];
  for (const [a, b] of runs) {
    const groups = Math.floor((b - a) / 2.52), cx = (a + b) / 2, half = (groups * 2.52) / 2;
    if (groups) { for (const [k, x, dz, yaw, roll] of timber(groups * 4, braced, true).parts) pieces.push([k, cx + x, z + dz, yaw, roll]); decks.push([cx - half, cx + half]); }
    // ponytail: end posts every 0.55 m leave a gap of up to half a metre at a rock; tightening it flipped three tuned battles, so left as is
    for (const side of [-1, 1]) for (let x = cx + side * (half + 0.3); side < 0 ? x > a : x < b; x += side * 0.55) pieces.push(['post', x, z]);
  }
  // against raiders who shoot: archers at least 1.25 m apart with a timber shield on the front edge between each pair, to keep behind and shoot past
  const length = decks.reduce((t, [a, b]) => t + b - a, 0), n = (shields ? Math.min(archers, (s.crew ?? 99) - 2, Math.floor(length / 1.25) - 2) : archers) + 2, bows: number[] = [];
  for (let i = 0; i < n; i++) {
    let along = ((i + 0.5) / n) * length;
    for (const [a, b] of decks) {
      if (along <= b - a) { const x = a + Math.min(Math.max(along, 0.35), b - a - 0.35), bow = i > 0 && i < n - 1; units.push([bow ? 'archer' : 'guard', x, bow && shields ? z - .17 : z]); if (bow) bows.push(x); break; }
      along -= b - a;
    }
  }
  if (shields) for (let i = 1; i < bows.length; i++) if (bows[i] - bows[i - 1] < 2) pieces.push(['merlon', (bows[i] + bows[i - 1]) / 2, z + .27]);
  // and two or four at the bell itself
  if (ringed) units.push(['guard', s.bell[0] - 0.6, s.bell[2] + 1.3], ['guard', s.bell[0] + 0.6, s.bell[2] + 1.3]);
  if (ringed > 2) units.push(['guard', s.bell[0] - 1.2, s.bell[2] + 0.5], ['guard', s.bell[0] + 1.2, s.bell[2] + 0.5]);
  return seated(plan(s, pieces, 'rope', units), s);
}
/** Keep only the people who fit where they were put (a full deck turns the rest away). */
function seated(bp: Blueprint, s: Scenario): Blueprint {
  const units: Unit[] = [];
  for (const u of bp.units) if (!unitError(u, bp.pieces, units, s)) units.push(u);
  return { ...bp, units };
}
export const RAMPART: Record<string, [z: number, archers: number, braced?: boolean, shields?: boolean, gate?: boolean, ringed?: number]> = {
  'The Burning Fields': [-0.5, 13, true, true],
  'Greywater Ford': [-2.25, 7, false, true], // unbraced: braces would reach the starting stone pile
  'The Wolf Road': [-1.5, 16, true, true],
  'Stair Village': [-1.5, 16, true, true],
  'Sodden Moor': [-1.5, 10, true, true, true, 2],
  'The Troll Bridge': [-1.5, 5, true, true, true, 4], // archers behind shields, a gate before the bell, and four guards at it: they cut the wall down beside the gate
  'Ashen Village': [1, 12],
  'Varen’s Camp': [-2.1, 9],
  'The Two Gates': [-3, 10, false], // behind the rock; braces would reach the bells' rings
  'The Last Bell': [-0.5, 6],
};

export function defense(s: Scenario) {
  const units: PutUnit[] = s.starter.units.map(({ kind, x, z }) => [kind, x, z]);
  const pieces: Put[] = s.starter.pieces.map(({ kind, x, z, yaw }) => [kind, x, z, yaw]);
  if (RAMPART[s.name]) return rampart(s, pieces, units, ...RAMPART[s.name]);
  switch (s.name) {
    case 'The Postern Gate':
      for (const side of [-1, 1]) for (const x of [2.27, 3.04]) pieces.push(['post', side * x, -1.5]);
      units.push(['guard', 0, -3.2]);
      break;
    case 'Millford Bridge':
      // archers on the two stone towers, guards beside a gate at the foot of the bridge
      pieces.push(['gate', 0, 0]);
      for (const side of [-1, 1]) units.push(['archer', side * 2.48, -0.68], ['archer', side * 3.5, -0.68], ['guard', side * 0.78, -0.66]);
      units.push(['guard', 0, -1.2]); // and one behind it, since shield bearers lock shields
      break;
    case 'Hearth Abbey':
      // two archers on stone perches beside each path round the rock, and a second guard on a perch to match the one already there
      for (const [kind, x, z] of [['archer', 2.6, -2.2], ['archer', 3.7, -2.2], ['archer', -2.6, -2.2], ['archer', -3.7, -2.2], ['guard', -3.0, -0.6]] as const) {
        pieces.push(['stone', x, z], ['stone', x, z]);
        units.push([kind, x, z]);
      }
  }
  return seated(plan(s, pieces, 'rope', units), s);
}
