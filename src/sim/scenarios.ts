import { CAMPAIGN } from './campaign.ts';
import { EARLY } from './challenges/early.ts';
import { LATE } from './challenges/late.ts';
import { CASTLES } from './challenges/castles.ts';
import { TRIALS } from './challenges/trials.ts';
import { plan, row } from './layout.ts';
import { FIGHTERS } from './roster.ts';
import { KINDS, backOf, type Rect, type Scenario } from './model.ts';
export { layout } from './layout.ts';

/** Yards won by a trap of the player's own design. */
export const TRIAL_YARDS = Object.keys(TRIALS);
/** The challenges in playing order: twelve yards to build in, the castles that are already built, then the trap trials. */
export const CHALLENGES = ['timber', 'steps', 'lean', 'high', 'ladders', 'arch', 'traps', 'sally', 'moat', 'fire', 'duel', 'last'].filter(id => EARLY[id] ?? LATE[id]).concat(Object.keys(CASTLES), TRIAL_YARDS);
/** How far Sandbox walls may run into the bank past each side of the ground people walk on, so the last piece of a row
 * closes the flank, or for a gate leaves less than anyone can pass. Only the bell and the raider entry need a building setback. */
export const BANK = 2;
export const banked = (y: Rect, z1: number): Rect => ({ x0: y.x0 - BANK, x1: y.x1 + BANK, z0: backOf(y), z1 });
// Every challenge can be built up to whatever is behind its bell.
for (const s of [EARLY, LATE, CASTLES, TRIALS].flatMap(l => Object.values(l))) s.build = { ...s.build, z0: backOf(s.yard, s.land) };
const sandboxYard = { x0: -10, x1: 10, z0: -10, z1: 11 };
export const SCENARIOS: Record<string, Scenario> = {
  ...CAMPAIGN,
  ...EARLY,
  ...LATE,
  ...CASTLES,
  ...TRIALS,
  sandbox: {
    id: 'sandbox',
    version: 2,
    name: 'Sandbox',
    lesson: 'No budget, no bell to lose',
    seed: 5,
    brief: 'Build anything. Set the crowd, the siege engines and the weather, then see what breaks first.',
    budget: null,
    thrift: Infinity,
    stoneSupply: Infinity,
    allowed: KINDS,
    units: FIGHTERS,
    duration: 45,
    objective: false,
    terrain: [],
    yard: sandboxYard,
    build: banked(sandboxYard, 6),
    entry: { x0: -7, x1: 7, z0: 8, z1: 11 },
    bell: [0, 0, -7.5],
    ring: 1.7,
    markY: 1.1,
    groups: [{ t: 0, count: 8 }],
    impacts: [{ t: 4, from: [0, 3.5, 17], target: [0, 1, 0], mass: 180, flight: 1.1 }],
    starter: null!,
  },};
SCENARIOS.sandbox.starter = plan(SCENARIOS.sandbox, [
  ...row('post', 7, -6, 0.75, 0),
  ...row('stone', 5, 1, 0.95, 0),
  ...row('stone', 4, 1.5, 0.95, 0),
  ...row('stone', 3, 2, 0.95, 0),
]);
