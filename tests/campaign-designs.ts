import { plan, type PutUnit, type Put } from '../src/sim/layout.ts';
import { tickOf, type Command } from '../src/sim/tune.ts';
import type { Simulation } from '../src/sim/sim.ts';
import { timber } from '../src/sim/fortifications.ts';
import { surfaceAt, unitError, type Blueprint, type Scenario, type Unit } from '../src/sim/model.ts';

/** Defenders need posts: a braced timber wall with a deck walk across every open stretch of the field at depth z, the ends closed with posts. Archers and two guards stand along the decks. */
function rampart(s: Scenario, pieces: Put[], units: PutUnit[], z: number, archers: number, braced = true, shields = false, gate = false, ringed = false) {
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
  if (s.name === 'The Wolf Road') for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) units.push(['pikeman', x, -3]); // whatever jumps the wall lands on pikes
  if (s.name === 'The Eyrie') { // two on the nest rock, two on the low one, and an engine for the wyvern to come down on, with its crew
    for (const [kind, x, y] of [['crossbow', 4.4, -2.4], ['archer', 5.2, -1.1], ['archer', -4, -1.6], ['archer', -5, -1.6]] as const) units.push([kind, x, y]);
  }
  const apart = s.name === 'The Eyrie' ? 1.5 : 0.6; // a wyvern goes through three who stand close together
  if (ringed) units.push(['guard', s.bell[0] - apart, s.bell[2] + 1.3], ['guard', s.bell[0] + apart, s.bell[2] + 1.3]); // and two at the bell itself
  return seated(plan(s, pieces, 'rope', units), s);
}
/** Keep only the people who fit where they were put (a full deck turns the rest away). */
function seated(bp: Blueprint, s: Scenario): Blueprint {
  const units: Unit[] = [];
  for (const u of bp.units) if (!unitError(u, bp.pieces, units, s)) units.push(u);
  return { ...bp, units };
}
export const RAMPART: Record<string, [z: number, archers: number, braced?: boolean, shields?: boolean, gate?: boolean, ringed?: boolean]> = {
  'The Burning Fields': [-0.5, 13, true, true],
  'Greywater Ford': [-2.25, 7, false, true], // unbraced: braces would reach the starting stone pile
  'Sodden Moor': [-1.5, 10, true, true, true, true],
  'The Wolf Road': [-1.5, 8, true, true, true],
  'The Eyrie': [-1.5, 6, true, true, true, true],
  'Ashen Village': [1, 12],
  'Varen’s Camp': [-2.1, 9],
  'The Two Gates': [-3, 10, false], // behind the rock; braces would reach the bells' rings
  'The Last Bell': [-0.5, 8, true, false, true, true],
};

/** What the known defense does while the battle runs: a call for help at the right second. */
export const ORDERS: Record<string, [second: number, command: Command][]> = {
  'The Eyrie': [[26, { type: 'summon', who: 'eagle' }]],
  'Harl’s Ford': [[20, { type: 'summon', who: 'horn' }]],
  'The Last Bell': [[33, { type: 'summon', who: 'eagle' }], [40, { type: 'summon', who: 'horn' }]],
};
/** Hands those orders to a simulation, for the lab's callback. */
export const orders = (s: Scenario) => (sim: Simulation) => {
  for (const [t, command] of ORDERS[s.name] ?? []) if (sim.tick === tickOf(t)) sim.command(command);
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
    case 'Rook Keep':
      // posts two deep in the fallen gap, rocks to tip on the ram, archers on the gate towers and the wall, and the bridge left where it is
      for (const z of [-2.4, -1.85]) for (let x = -7.6; x < -4; x += 0.5) if (z !== -2.4 || x > -6.2) pieces.push(['post', x, z]);
      pieces.push(['gate', 0, -2.6]);
      for (const x of [-3.3, -2.1, 2.1, 3.3]) units.push(['archer', x, -1.6]);
      for (const x of [-3.3, 2.1]) units.push(['archer', x, -2.6]);
      units.push(['archer', 5, -2], ['archer', 6.4, -2], ['guard', 0, -3.4], ['mason', -5.8, -4.3]);
      break;
    case 'Harl’s Ford':
      // a wall of pikes before the bell, a second rank behind it, archers on both knolls and knights at the ends
      for (let i = 0; i < 6; i++) units.push(['pikeman', -2.5 + i, -2.2]);
      for (const side of [-1, 1]) {
        units.push(['knight', side * 3.6, -2.4], ['guard', side * 1.7, -3.4]);
        for (const x of [5.4, 6.6, 7.8]) units.push([x === 5.4 ? 'crossbow' : 'archer', side * x, -3]);
        for (const x of [5.6, 6.6, 7.6]) pieces.push(['merlon', side * x, -2.6]);
      }
      units.push(['griffinKnight', 0, -4.3]);
      break;
    case 'The Troll Bridge':
      // ballistas and archers on the block walls for the big ones, rocks over the gate, and a second gate before the bell
      for (const side of [-1, 1]) {
        pieces.push(['ballista', side * 4.4, -0.2], ['merlon', side * 4.2, 2.2], ['merlon', side * 5.2, 2.2], ['stone', side * 2.7, -0.65]);
        units.push(['guard', side * 4.4, -1.9], ['archer', side * 3.7, 1.5], ['archer', side * 4.7, 1.5], ['archer', side * 5.7, 1.5]);
      }
      pieces.push(['gate', 0, -4.2]);
      // crews turn before they wind, so fewer bolts fly and more of the big ones reach the gate: two more knights meet them there
      units.push(['knight', 0, -2.2], ['knight', -1, -2.6], ['knight', 1, -2.6], ['guard', -1.6, -4.2], ['guard', 1.6, -4.2]);
      break;
    case 'Stair Village':
      // a post wall across the gap with a gate, everyone else on the terraces behind timber shields
      for (const side of [-1, 1]) {
        for (const x of [1.35, 2.27, 3.19]) pieces.push(['stone', side * x, -0.94], ['stone', side * x, -0.94]);
        for (const x of [3.85, 0.98, 1.5, 2, 2.5, 3, 3.5]) pieces.push(['post', side * x, x === 3.85 ? -0.94 : -1.5]);
        for (const x of [4.7, 5.7]) for (const z of [0.9, -0.6]) units.push(['archer', side * x, z]);
        for (const x of [5.2, 6.2]) pieces.push(['merlon', side * x, 1.4]);
        units.push(['guard', side * 1.2, -2.2]);
      }
      units.push(['crossbow', 5.7, -2.2], ['knight', 0, -2.4], ['mason', 2.6, -2.2]);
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
