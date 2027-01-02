// The battles of the animation room (?animations), fought out by the real rules in the worker: the one from the field guide, or any two kinds against each other on open ground.
import { DEMOS } from '../guide/demos.ts';
import { plan, row, type Put } from '../../sim/layout.ts';
import { CALM, type FieldKind, type Scenario, type V3 } from '../../sim/model.ts';
import { FIGHTERS } from '../../sim/roster.ts';
import { SCENARIOS } from '../../sim/scenarios.ts';
import { tickOf } from '../../sim/tune.ts';
import type { FromWorker, ToWorker } from '../../sim/worker.ts';
import { newRecording, type Recording } from '../recording.ts';
import type { Demo } from '../guide/demos.ts';
import { ROOM } from './moves.ts';

export type Battle = Pick<Demo, 'scenario' | 'blueprint' | 'options' | 'end' | 'eye' | 'at'>;
/** Pages of the guide that go by another name than the unit. */
const PAGE: Record<string, string> = { ladder: 'ladderman', ballistaEngine: 'ballista', mangonelEngine: 'mangonel', volleyEngine: 'volley', catapultEngine: 'catapult', trebuchetEngine: 'trebuchet', ramEngine: 'ram', towerEngine: 'tower', bastionEngine: 'bastion' };
/** The battle on its page in the field guide. */
export const example = (id: string): Battle | undefined => { const page = PAGE[id] ?? id; return Object.hasOwn(DEMOS, page) ? DEMOS[page] : undefined; };
/** Who can be put on either side of a fight. */
export const fights = (id: string) => (FIGHTERS as readonly string[]).includes(id);
export const LONGEST = 30;
/** `many` of the one hold their ground, and the others come at them from ten metres off. seed: another number, another course of the fight. */
export function versus(id: string, many: number, foe: string, foes: number, seed = 1): Battle {
  const scenario: Scenario = { ...ROOM, id: 'animation-fight', seed, bell: SCENARIOS.sandbox.bell, duration: LONGEST, repel: false, groups: [{ t: 0, type: foe as 'orc', count: foes }], entry: { x0: -2.2, x1: 2.2, z0: 8, z1: 10 } };
  const wide = Math.min(4, many), blueprint = { ...plan(scenario, [], null, Array.from({ length: many }, (_, i) => [id as FieldKind, (i % 4 - (wide - 1) / 2) * 1.4, -1 - Math.floor(i / 4) * 1.5])), seed };
  return { scenario, blueprint, options: {}, end: LONGEST, eye: [8, 4, 6] as V3, at: [0, 1, 1.5] as V3 };
}

export const WALLS = { 'breach-timber': 'Break through a wall of posts', 'breach-stone': 'Break through a stone wall' } as const;
const STONE = ['troll', 'golem', 'dornak', 'siegeGiant', 'pitLord', 'infernalGolem', 'hellsmith', 'cinderborn', 'sapper'], TIMBER = [...STONE, 'axeman', 'orc', 'mason', 'imp', 'chainFiend', 'torch'];
/** Who gets through by themselves. Anybody else only stands before it, or climbs over. */
export const breaks = (id: string, wall: string) => (wall === 'breach-stone' ? STONE : wall === 'breach-timber' ? TIMBER : []).includes(id);
/** One raider before a wall that closes the only way to the bell, with nobody behind it. */
export function breach(id: string, wall: keyof typeof WALLS): Battle {
  const scenario: Scenario = { ...SCENARIOS.timber, id: 'animation-breach', weather: CALM, impacts: [], engines: [], duration: LONGEST, groups: [{ t: 0, type: id as 'orc', count: 1 }] };
  const blueprint = plan(scenario, wall === 'breach-timber' ? row('post', 9, -2.62, .655, -2.4).map(([k, x, z]) => [k, x, z, 0, 0, [.6, 2.4, .6]] as Put) : Array.from({ length: 4 }, () => row('stone', 13, -3.12, .52, -2.4, 90)).flat(), 'rope', [], wall === 'breach-stone');
  return { scenario, blueprint, options: {}, end: LONGEST, eye: [-6.5, 3.4, 4.5], at: [0, 1.3, -1.4] };
}

let worker: Worker | null = null, runs = 0;
/** Fights it from start to end and then hands it over. A new one calls the last one off. */
export function fight(b: Battle): Promise<Recording> {
  worker?.terminate(); const w = worker = new Worker(new URL('../../sim/worker.ts', import.meta.url), { type: 'module' }), run = ++runs, r = newRecording(run, b.blueprint, b.scenario), end = tickOf(b.end), say = (m: ToWorker) => w.postMessage(m);
  return new Promise((done, fail) => {
    w.onerror = e => fail(new Error(e.message)); w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data; if (m.t === 'saved' || m.run !== run) return; if (m.t === 'error') return fail(new Error(m.message));
      for (const x of m.bodies) r.bodies[x.slot] = x;
      r.frames.push(...m.frames); r.events.push(...m.events); r.notes.push(...m.notes); r.aims.push(...m.aims); r.shots.push(...m.shots); r.wounds!.push(...m.wounds); r.moods!.push(...m.moods); r.winds?.push(...m.winds); r.commands.push(...m.commands); r.result = m.result;
      if (!m.ended && m.tick < end) return; r.ended = true; w.terminate(); if (worker === w) worker = null; done(r);
    };
    say({ t: 'start', run, blueprint: b.blueprint, scenario: b.scenario, options: b.options }); say({ t: 'advance', run, to: end });
  });
}
export const callOff = () => { worker?.terminate(); worker = null; };
