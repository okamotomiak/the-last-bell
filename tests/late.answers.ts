// Reference answers for challenges 7 to 12: the three star one, a different winner, and plausible plans that lose.
import { LATE } from '../src/sim/challenges/late.ts';
import { plan, row, type Put, type PutUnit } from '../src/sim/layout.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { tickOf, type Command } from '../src/sim/tune.ts';

export type Orders = { tick: number; cmd: Command }[];
export interface Answer { best: Blueprint; script?: Orders; other: Blueprint; otherScript?: Orders; wrong: { why: string; bp: Blueprint; script?: Orders }[] }
/** Orders given t seconds into the siege. */
const at = (t: number, ...cmds: Command[]): Orders => cmds.map(cmd => ({ tick: tickOf(t), cmd }));
const gate = (open: boolean): Command => ({ type: 'gate', id: null, open });
const { traps, sally, moat, fire, duel, last } = LATE;

const alley = (n: number, from = 2.6): Put[] => Array.from({ length: n }, (_, i) => row('caltrops', 2, -3.558, 1.616, from - i * 1.22)).flat();
const canyon = (n: number): Put[] => Array.from({ length: n }, (_, i) => ['caltrops', 4.25, 3.2 - i * 1.22]);
const bows: PutUnit[] = [[0.8, 1], [2.9, 1], [-0.6, 1], [1.8, 0], [0.2, 0], [3, 0], [-0.8, 0]].map(([x, z]) => ['archer', x, z]);
const ledge: PutUnit[] = [['archer', 0.8, 1], ['archer', 2.9, 1]];

/** Two courses of stone: anyone on foot gets over one. */
const courses = (n: number, x: number, z: number): Put[] => [...row('stone', n, x, 0.55, z, 90), ...row('stone', n, x, 0.55, z, 90)];
const doorway: Put[] = [['gate', 0, -2.6], ...courses(4, -3.1, -2.6), ...courses(4, 1.45, -2.6)];
const lookout: Put[] = [['post', -1.1, 3.1], ['post', 1.1, 3.1], ['post', -1.1, 3.9], ['post', 1.1, 3.9], ['plank', 0, 3.5]];
const watch: PutUnit[] = [['guard', -1, -3.6], ['guard', 0, -3.8], ['guard', 1, -3.6]];

const bridge: Put[] = [['bridge', 0, 1.3]];
const deck: Put[] = [['post', 2.2, -2.4], ['post', 4.2, -2.4], ['post', 2.2, -3], ['post', 4.2, -3], ['plank', 3.2, -2.7]];

const palisade = row('post', 11, -2.4, 0.48, -2.2);
const belt = (z: number) => row('oil', 3, -1.8, 1.8, z);
const perch: PutUnit[] = [-0.6, -1.4, -2.2].map(z => ['archer', -2.97, z]);
const menders: PutUnit[] = [['mason', -1.2, -2.75], ['mason', 1.2, -2.75], ['mason', 0, -2.75]];
const burn = at(8, { type: 'fire', on: true });

/** An engine on a four post deck, and the same engine on a single trestle. */
const four = (kind: Put[0], x: number, z: number): Put[] => [...[-1, 1].flatMap((s): Put[] => [['post', x - 1.05, z + s], ['post', x + 1.05, z + s]]), ['beam', x, z - 1], ['beam', x, z + 1], ...row('plank', 3, x - 0.92, 0.92, z, 90), [kind, x, z]];
const trestle = (kind: Put[0], x: number, z: number): Put[] => [['post', x - 1.05, z], ['post', x + 1.05, z], ['beam', x, z], ['plank', x, z], [kind, x, z]];
const plug = (z: number) => courses(4, 2.9, z);

/** The finale: something in each door, a fighting deck behind it, and archers on the middle rock. */
const left = -2.35, right = 2.35;
const low = (x: number) => courses(6, x - 1.375, -2.2);
const logs = (x: number) => row('post', 6, x - 1.3, 0.52, -2.2);
const gatehouse: Put[] = [['gate', right, -2.2], ['post', right - 1.43, -2.2], ['post', right + 1.43, -2.2]];
const gallery = (x: number): Put[] => [['post', x - 1.05, -3], ['post', x + 1.05, -3], ['post', x - 1.05, -3.6], ['post', x + 1.05, -3.6], ['plank', x, -3.3]];
const rockTop: PutUnit[] = [['archer', 0, -1.8], ['archer', 0, -2.6]];
const bowsOn = (x: number): PutUnit[] => [-0.75, 0, 0.75].map(d => ['archer', x + d, -3.25]);
const stand = (n: number): PutUnit[] => [-1.6, 1.6, -2.8, 2.8].slice(0, n).map(x => ['guard', x, -4.2]);
const garrison = [...rockTop, ...bowsOn(left), ...bowsOn(right)];
const thrower: Put = ['mangonel', 2.2, 1.4], loader: PutUnit = ['mason', 2.2, 0.1];

export const LATE_ANSWERS: Record<string, Answer> = {
  traps: {
    // one row of spikes to slow them, one trap behind it to thin them out, and archers for the rest
    best: plan(traps, [...alley(1), ...row('pit', 2, -3.4, 1.3, 1.3), ['caltrops', 4.25, 3], ['pit', 4.25, 1.7]], null, bows),
    other: plan(traps, [...alley(1), ['logroll', -2.75, 0], ['caltrops', 4.25, 3], ['pit', 4.25, 1.7]], null, bows),
    wrong: [
      { why: 'every trap in the wide way, so they all take the narrow one', bp: plan(traps, alley(3), null, ledge) },
      { why: 'every trap in the narrow way', bp: plan(traps, canyon(5), null, ledge) },
      { why: 'traps spread out in front of the bell', bp: plan(traps, row('pit', 5, -2.6, 1.3, -3.4), null, ledge) },
    ],
  },
  sally: {
    best: plan(sally, doorway, 'rope', watch),
    script: [...at(5, gate(true), { type: 'sally', on: true }), ...at(38, { type: 'sally', on: false }), ...at(48, gate(false))],
    other: plan(sally, [...doorway, ...lookout], 'rope', [['archer', -0.9, 3.5], ['archer', 0, 3.5], ['archer', 0.9, 3.5]]),
    otherScript: at(2, { type: 'target', id: 'trebuchet-1' }),
    wrong: [
      { why: 'a door that nobody goes out of', bp: plan(sally, doorway, 'rope', watch) },
      { why: 'one guard alone against two raiders', bp: plan(sally, doorway, 'rope', watch.slice(1, 2)), script: [...at(5, gate(true), { type: 'sally', on: true }), ...at(38, { type: 'sally', on: false }), ...at(48, gate(false))] },
      { why: 'archers behind the wall, where they cannot see the crew', bp: plan(sally, doorway, 'rope', [['archer', -1, -4], ['archer', 0, -4.3], ['archer', 1, -4]]), script: at(2, { type: 'target', id: 'trebuchet-1' }) },
    ],
  },
  moat: {
    best: plan(moat, [...bridge, ...deck], 'rope', [['archer', 2.5, -2.7], ['archer', 3.2, -2.7], ['archer', 3.9, -2.7], ['archer', 2.4, -4.6], ['guard', -1.6, -4.4], ['guard', -0.6, -3.4], ['guard', 0.6, -3.4]]),
    script: [...at(3, gate(true)), ...at(16, gate(false)), ...at(34, gate(true))], // holds whether the orders come early or late
    other: plan(moat, bridge, 'rope', [['archer', 2.4, -3], ['archer', 2.4, -4.6], ['archer', 3.4, -3], ['archer', 1.4, -3], ['guard', -0.6, -1.3], ['guard', -1.6, -4.4], ['guard', 0, -2.2], ['guard', 0, -3.4], ['guard', 1, -4.4], ['guard', 0.6, -1.3]]),
    otherScript: [...at(3, gate(true)), ...at(16, gate(false)), ...at(34, gate(true))],
    wrong: [
      { why: 'the same castle with the bridge up: they lay a ladder at the other end', bp: plan(moat, [...bridge, ...deck], 'rope', [['archer', 2.5, -2.7], ['archer', 3.2, -2.7], ['archer', 3.9, -2.7], ['guard', -0.6, -1.3], ['guard', 0.6, -1.3]]) },
      { why: 'bridge down with archers and nobody to hold the bell', bp: plan(moat, [...bridge, ...row('post', 7, 2.1, 0.5, -0.5)], 'rope', [['archer', 2.4, -1.6], ['archer', 3.4, -1.6], ['archer', 4.4, -1.6]]), script: at(3, gate(true)) },
    ],
  },
  fire: {
    best: plan(fire, [...palisade, ...belt(0.8)], 'rope', [...perch, ...menders]),
    script: burn,
    // Arrows cannot stop the captain. A second row buys time without oil.
    other: plan(fire, [...palisade, ['post', -1.1, -2.75], ['post', 1.1, -2.75], ['post', -1.1, -3.35], ['post', 1.1, -3.35], ['plank', 0, -3.05], ...row('post', 11, -2.4, 0.48, -1.6)], 'rope', [...perch, ['archer', -0.8, -3.1], ['archer', 0, -3.1], ['archer', 0.8, -3.1], ['mason', -2, -3.3]]),
    wrong: [
      { why: 'oil at the foot of the wall: the wind carries it into the posts', bp: plan(fire, [...palisade, ...belt(-1.1)], 'rope', perch), script: burn },
      { why: 'a bare wall and three archers', bp: plan(fire, palisade, 'rope', perch) },
      { why: 'a thicker wall and no fire', bp: plan(fire, [...palisade, ...row('post', 7, -2.4, 0.8, -2.65)], 'rope', perch) },
    ],
  },
  duel: {
    best: plan(duel, [...plug(0.95), ...four('ballista', 3.5, -0.7)], 'rope', [['guard', 4.5, -0.7], ['archer', 2.5, -0.7]]),
    other: plan(duel, [...plug(0.95), ...four('mangonel', 3.5, -0.7)], 'rope', [['guard', 4.5, -0.7], ['archer', 2.5, -0.7]]),
    wrong: [
      { why: 'an engine on the ground cannot see past the crag', bp: plan(duel, [['mangonel', 0, -1], ...plug(0.6)], 'rope', [['mason', 1.1, -1], ['archer', -1.2, -1]]) },
      { why: 'a ballista on a single trestle', bp: plan(duel, [...trestle('ballista', 3.5, 0), ...plug(0.95)], 'rope', [['guard', 4.4, 0]]) },
      { why: 'a good deck, but the gap left open', bp: plan(duel, four('mangonel', 3.5, -0.7), 'rope', [['mason', 4.5, -0.7], ['archer', 2.5, -0.7]]) },
    ],
  },
  last: {
    best: plan(last, [...low(left), ...low(right), ...gallery(left), ...gallery(right), thrower], 'rope', [...garrison, loader]),
    other: plan(last, [...logs(left), ...gatehouse, ...gallery(left), ...gallery(right)], 'rope', [...garrison, ...stand(4)]),
    otherScript: [...at(10, gate(true), { type: 'target', id: 'trebuchet-1' }, { type: 'sally', on: true }), ...at(55, { type: 'sally', on: false }), ...at(63, gate(false))], // recall the guards as the trebuchet falls, before the armoured captain arrives
    wrong: [
      { why: 'no castle at all: the guards go out and the shields walk in', bp: plan(last, [], 'rope', [...[-3, -1.8, -0.6, 0.6, 1.8, 3].map((x): PutUnit => ['archer', x, -3.9]), ...[-2.4, -0.8, 0.8, 2.4].map((x): PutUnit => ['guard', x, 0.9])]), script: [...at(10, { type: 'target', id: 'trebuchet-1' }, { type: 'sally', on: true }), ...at(54, { type: 'sally', on: false })] },
      { why: 'a fine castle with no answer to the trebuchet', bp: plan(last, [...low(left), ...low(right), ...gallery(left), ...gallery(right)], 'rope', [...garrison, ...stand(2)]) },
      { why: 'a mangonel and nobody to cover it', bp: plan(last, [thrower], 'rope', [...rockTop, ...stand(4), loader]) },
      { why: 'log walls and a mangonel, with the archers left on the ground', bp: plan(last, [...logs(left), ...logs(right), thrower], 'rope', [...[-3, 3, -2, 2].map((x): PutUnit => ['archer', x, -3.3]), ...stand(2), loader]) },
    ],
  },
};
// A close call: about four seeds in ten win, with or without the testudo. This is one of them.
LATE_ANSWERS.last.other.seed += 15;
// Another close call: the second plan against the wind holds for about one seed in five, now that arrows no longer lead a man exactly.
LATE_ANSWERS.fire.other.seed += 5;
// The same the other way round: this one loses three times in four.
LATE_ANSWERS.last.wrong[3].bp.seed += 1;
// About half the seeds win here. From this one on, most of the next do too.
LATE_ANSWERS.fire.best.seed += 8;
// And the archers against the trebuchet win about half the time.
LATE_ANSWERS.sally.other.seed += 2;
