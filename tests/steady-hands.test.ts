// Nothing about a man moves faster in one tick than an arm or a back can.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Vector3 } from 'three';
import { newRecording } from '../src/game/recording.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { build, DESIGNS } from './early.answers.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

function battle(bp: ConstructorParameters<typeof Simulation>[1], sc: ConstructorParameters<typeof Simulation>[2], ticks: number) {
  const sim = new Simulation(RAPIER, bp, sc, {}); for (let i = 0; i < ticks; i++) sim.step();
  const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free(); return r;
}
/** The longest way a point of him goes in one tick, seen from the chest or in the yard. */
async function longest(r: ReturnType<typeof battle>, id: string, from: number, to: number, of: 'left' | 'head') {
  const w = await watch(r, id); let was: Vector3 | undefined, most = 0, when = 0;
  for (let t = from; t < to; t++) {
    const d = w.see(t), at = d && (of === 'head' ? d.head : d.hands[1].clone().applyMatrix4(d.chest.clone().invert())), far = at && was ? at.distanceTo(was) : 0;
    was = at; if (far > most) { most = far; when = t; }
  }
  w.painter.dispose(); return { most, when };
}
const yard = (name: string, ticks: number, seed = 0) => { const { id, bp, scenario } = JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8')); return battle(seed ? { ...bp, seed } : bp, scenario ?? { ...SCENARIOS[id as 'ladders'], weather: { sky: 'day', rain: 0, wind: [2, 1] } }, ticks); };

test('a hit that runs on under a blow he blocks does not throw his head across in one tick', async () => {
  const r = yard('duel-yard', 720, 8);
  for (const [from, to] of [[625, 652], [681, 708]]) { // hit at 635 and 691, and the next blow is on his shield at 648 and 704
    const { most, when } = await longest(r, 'shield-1', from, to, 'head');
    if (process.env.SHOW) console.log(most, when);
    assert.ok(most < .16, `his head goes ${most.toFixed(2)} m in tick ${when}`);
  }
});
test('whoever runs up and strikes leans back over some ticks, not in the one the blow begins', async () => {
  const { most, when } = await longest(yard('horde-yard', 360), 'zombie-7', 334, 344, 'head');
  if (process.env.SHOW) console.log(most, when);
  assert.ok(most < .1, `his head goes ${most.toFixed(2)} m in tick ${when}`);
});
test('the hand goes round to the slung shield at the pace of an arm, and a bearer lets his free arm sink when the load goes', async () => {
  const r = battle(build('ladders', DESIGNS.ladders.best), SCENARIOS.ladders, 1060);
  for (const [id, from, to, top] of [['footman-1', 890, 925, .15], ['ladderman-8', 1010, 1030, .12]] as const) {
    const { most, when } = await longest(r, id, from, to, 'left');
    if (process.env.SHOW) console.log(id, most, when);
    assert.ok(most < top, `${id}: the left hand goes ${most.toFixed(2)} m in tick ${when}`);
  }
});
test('getting up from a blow that bent him down he brings the hands up with him, not in a jerk', async () => {
  const { most, when } = await longest(yard('bear-yard', 600), 'axeman-2', 568, 590, 'left');
  if (process.env.SHOW) console.log(most, when);
  assert.ok(most < .16, `his left hand goes ${most.toFixed(2)} m in tick ${when}`);
});
