// What people are about besides their recorded act: read from real battles, the same however the replay got there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { D } from './designs.ts';
import { stones } from './people.lab.ts';
import { frameAt, indexOf, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { Vector3 } from 'three';
import { workOf } from '../src/game/view/crewWork.ts';
import { cues } from '../src/game/view/folkCues.ts';
import { act } from '../src/game/view/folkPoses.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';

const play = (bp: Recording['blueprint'], sc: Recording['scenario'], ticks: number, start?: (s: Simulation) => void) => { const s = new Simulation(RAPIER, bp, sc, {}); start?.(s); for (let i = 0; i < ticks; i++) s.step(); const r = Object.assign(newRecording(1, bp, sc), s.drain()); s.free(); return r; };
/** The cues of one person, tick by tick: name, first and last tick, and how far it got at the end. */
const told = (r: Recording, id: string) => {
  const idx = indexOf(r), b = r.bodies[idx.slot.get(id)!], out: { cue: string; from: number; to: number; u: number }[] = [];
  for (let t = 0; t < r.frames.at(-1)!.tick; t++) { cues(r, idx, b, t); const last = out.at(-1); if (!act.cue) continue; if (last?.cue === act.cue && last.to === t - 1) { assert.ok(act.u >= last.u - 1e-6 || act.cue === 'wave', `${id} ${act.cue} goes back at ${t}`); last.to = t; last.u = act.u; } else out.push({ cue: act.cue, from: t, to: t, u: act.u }); }
  return out;
};
test('looters lift a sack before they run off with it, and a villager his load before he walks', () => {
  const n = newVillage('normal', 5); n.village.next = n.village.grow = 9999; n.blueprint.units = []; n.village.sites['lumber-1'].want = 0;
  const r = play(n.blueprint, longScenario(n.village), 400, s => { for (let i = 0; i < 4; i++) s.units.recruit('axeman', -6 + i * 1.3, 2); });
  const names = ['axeman-1', 'axeman-2', 'axeman-3', 'axeman-4'].filter(id => told(r, id).length).map(id => { const l = told(r, id), lift = l.find(x => x.cue === 'lap' || x.cue === 'shoulder')!; assert.ok(lift && lift.u > .95 && lift.to - lift.from > 55, JSON.stringify(l)); const next = l[l.indexOf(lift) + 1]; assert.ok(next && next.from - lift.to < 8 && next.cue === (lift.cue === 'lap' ? 'lapped' : 'shouldered'), JSON.stringify(l)); return lift.cue; });
  assert.equal(new Set(names).size, 2, 'one lifts it to the shoulder, the other carries it before him');
  // Production speed changes lift times. Record enough extra frames to see
  // every lift begun in the first 1500 ticks through to its end.
  const m = newVillage('normal', 5); m.village.next = m.village.grow = 9999;
  const w = play(m.blueprint, longScenario(m.village), 1600);
  const sacks = m.blueprint.units.flatMap(u => u.kind === 'villager' ? told(w, u.id) : [])
    .filter(x => x.cue === 'sack' && x.from < 1500);
  assert.ok(sacks.length && sacks.every(x => x.u > .9), JSON.stringify(sacks));
});
test('the crew of the ram go forward with it as it strikes, and a mason digs a loose post in without starting over', () => {
  const at = new Float32Array(POSE), bp = D('sandbox', stones(4, 0)); bp.units = [0, 1].map(i => ({ id: `guard-${i + 1}`, kind: 'guard', x: i, y: 0, z: -4, yaw: 0 }));
  const r = play(bp, { ...SCENARIOS.sandbox, groups: [{ t: 30, count: 1, type: 'footman' }], engines: [{ id: 'ram-1', type: 'ram', x: 0, z: 14, t: 0 }], impacts: [], duration: 80 } as Recording['scenario'], 1400), idx = indexOf(r), blows = idx.ramBlows.get('ram-1')!; assert.ok(blows.length > 1);
  let crew = 0; for (const b of r.bodies) if (b.type === 'crew') {
    const lean = (t: number) => { assert.ok(pose(r, b.slot, t, frameAt(r, t), at)); const w = workOf(r, idx, b, at, new Vector3(at[0], at[1] - b.dims[0] - b.dims[1], at[2]), t, 1.74, .3); assert.equal(w?.type, 'ram'); return w!.lean; };
    assert.ok(lean(blows[1].tick) > .4 && lean(blows[1].tick - 34) < -.1, `${lean(blows[1].tick)} ${lean(blows[1].tick - 34)}`); crew++;
  }
  assert.ok(crew > 2);
  const yard = D('sandbox', [['post', 2, -2], ['post', 3, -2], ['beam', 2.5, -2]]); yard.units = [{ id: 'mason-1', kind: 'mason', x: 3, y: 0, z: -4, yaw: 0 }];
  const s = new Simulation(RAPIER, yard, { ...SCENARIOS.sandbox, groups: [], engines: [] }, {}); for (let i = 0; i < 700; i++) { if (i === 60) s.release(s.links.find(l => !l.a)!, null, 0, 'Cut'); s.step(); } const m = Object.assign(newRecording(1, yard, s.s), s.drain()); s.free();
  const l = told(m, 'mason-1'), dig = l.filter(x => x.cue === 'dig'); assert.equal(dig.length, 1, JSON.stringify(l)); assert.ok(dig[0].to - dig[0].from > 240); assert.ok(l.some(x => x.cue === 'reset'));
});
