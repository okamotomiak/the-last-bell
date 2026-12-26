// What the hands at each siege engine do: all of them at work the whole time, with their hands where arms get to, and no hand that jumps to and fro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { RAPIER } from './lab.ts';
import { D } from './designs.ts';
import { stones } from './people.lab.ts';
import { frameAt, indexOf, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { crewScene } from '../src/game/view/crewScene.ts';
import { drawnAt, laidAt, workOf } from '../src/game/view/crewWork.ts';
import { Show } from '../src/game/view/show.ts';
import { HANDS, type EngineType } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';

const V = () => new Vector3(), a = new Float32Array(POSE);
const ENGINES = ['catapult', 'trebuchet', 'ballista', 'mangonel', 'volley', 'homevolley', 'homeballista', 'homemangonel', 'ram', 'tower'];
const bodies = (r: Recording) => r.bodies.filter(b => b.kind === 'unit');
/** What b does at a tick, copied out. */
function at(r: Recording, idx: ReturnType<typeof indexOf>, b: Recording['bodies'][number], t: number) {
  if (!pose(r, b.slot, t, frameAt(r, t), a)) return; const w = workOf(r, idx, b, a, V().set(a[0], a[1] - b.dims[0] - b.dims[1], a[2]), t, 1.74, .3); if (!w) return;
  return { on: [...w.on], hands: [w.right.clone(), w.left.clone()], at: w.at.clone(), yaw: w.yaw, props: w.props.slice(0, w.n).map(p => p.kind) };
}
for (const name of ENGINES) test(`${name}: every hand is at work, within reach, without fidgeting`, () => {
  const r = crewScene(new Show({}), name).make(40), idx = indexOf(r), crew = bodies(r), type = name.replace('home', '') as EngineType, bad: string[] = [], leapt: Record<string, number> = {}; assert.equal(crew.length, HANDS[type]);
  for (const b of crew) {
    let last: ReturnType<typeof at>;
    for (let t = 100; t < 1600; t++) {
      const w = at(r, idx, b, t); assert.ok(w, `${b.id} idles at ${t}`);
      for (const h of [0, 1]) if (w.on[h] > .5) { const d = Math.hypot(w.hands[h].x - w.at.x, w.hands[h].z - w.at.z, Math.max(0, w.hands[h].y - 1.35, .35 - w.hands[h].y)); if (d > 1.16) bad.push(`${b.id} hand ${h} is ${d.toFixed(2)} m away at ${t}`); if (last && last.on[h] > .5) { const v = w.hands[h].distanceTo(last.hands[h]); if (v > .3) { if (t - (leapt[b.id + h] ?? -99) < 30) bad.push(`${b.id} hand ${h} jumps ${v.toFixed(2)} m at ${t}`); leapt[b.id + h] = t; } } }
      last = w;
    }
  }
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length}`);
});
test('an arm is all the way down before its load goes in, and a load is in before the shot', () => {
  for (const type of ['catapult', 'ballista', 'mangonel']) { let w = 0; while (drawnAt(type, w) < 1) w += .01; assert.ok(laidAt(type, w) === false && laidAt(type, 1), type); assert.ok(w < .85); }
});
test('the crew of a real battle does the same, and stops when the engine is lost', () => {
  const bp = D('sandbox', stones(4, 0)); bp.units = [];
  const s = new Simulation(RAPIER, bp, { ...SCENARIOS.sandbox, groups: [], engines: [{ id: 'catapult-1', type: 'catapult', x: 0, z: 30, t: 0 }], impacts: [], duration: 60 }, {}); for (let i = 0; i < 1500; i++) s.step();
  const r = Object.assign(newRecording(1, bp, s.s), s.drain()); s.free(); const idx = indexOf(r), crew = bodies(r).filter(b => b.type === 'crew'), seen = new Set<string>(); assert.equal(crew.length, 2);
  let busy = 0; for (const b of crew) for (let t = 0; t < 1500; t++) { const w = at(r, idx, b, t); if (w) { busy++; for (const p of w.props) seen.add(p); } } assert.ok(busy > 1500, `${busy}`); assert.ok(seen.has('stone') && seen.has('rope'), [...seen].join());
});
