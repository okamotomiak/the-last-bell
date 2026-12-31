import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { loader } from '../src/game/view/gltf.ts';
import { animate, Look, skinned } from '../src/game/view/infernalPlay.ts';
import unit, { cut, cutBegan } from '../src/game/view/infernal/soulReaper.ts';
import { Show } from '../src/game/view/show.ts';
import { ANIM, HZ, tickOf } from '../src/sim/tune.ts';

const file = await readFile(new URL('../public/actors/soulReaper.glb', import.meta.url)), gltf = await loader.parseAsync(Uint8Array.from(file).buffer, '');
const { mesh, rig } = skinned(gltf.scene, gltf.animations)!, EVERY = 78 / HZ;
/** It cuts from 1 s on, takes a soul at 12 s and dies at 16 s. */
const rec = (() => {
  const g = new Show({}), id = g.body('unit', 'soulReaper', 'raid', [.34, .76, .34], [0, 1.1, 0], 0, (t, a) => { a[8] = t >= 16 ? ANIM.down : t >= 1 && t < 11 ? ANIM.strike + ((t - 1) / EVERY) % 1 * .999 : 0; });
  g.at(16, 'down', id, [0, 1.1, 0]); g.notes.push({ tick: tickOf(16), id, state: 'down', reason: '', route: null });
  g.events.push({ tick: tickOf(12), type: 'infernal', infernal: 'soul', id, pos: [1, 0, 1], power: 3, contacts: [], observed: 'A soul' }); return g.make(20);
})();
const body = rec.bodies.find(b => b?.type === 'soulReaper')!;
function look(t: number, souls = 3) {
  const tick = tickOf(t), seed = new Look({ kind: 'soulReaper', body, rec, tick, time: tick / HZ, speed: 0, walked: 0, seats: 0, souls, broken: false }, rec.events.filter(e => e.id === body.id), [0, 0, 0, 0, 0, 0, 1, 0, 0]); return seed.before(tick)!;
}
const pose = (t: number, souls?: number) => { animate(rig, look(t, souls), unit); return rig; };
const TIP: [number, number, number] = [-.7, 1.81, -.14];
const at = (joint: string, p: [number, number, number]) => new T.Vector3(...p).applyMatrix4(rig.joints[joint].matrix);

test('each soul lights one window and hangs one name, and a rewind takes both away', () => {
  for (const souls of [0, 1, 4, 6, 2, 0]) { pose(10.99, souls); for (let i = 0; i < 6; i++) for (const part of ['light', 'strip']) assert.equal(rig.joints[part + i].s.x === 1, i < souls, `${souls} ${part}${i}`); }
});
test('a soul lights its window only once it has come', () => {
  pose(12.3); assert.ok(rig.joints.light2.s.x < .1 && rig.joints.light1.s.x === 1); pose(13); assert.ok(rig.joints.light2.s.x > 1.1); const up = at('chapel', [-.8, .835, .27]).y; pose(15); assert.equal(rig.joints.light2.s.x, 1); const down = at('chapel', [-.8, .835, .27]).y; assert.ok(up > down + .3, `${up} ${down}`);
});
test('the souls leave the lantern of a dead one', () => { pose(17); assert.ok(rig.joints.light0.s.x > .9); pose(19.9); for (let i = 0; i < 3; i++) assert.ok(rig.joints['light' + i].s.x < .01); });
test('every cut keeps one kind from beginning to end, all three come, and the blade is out in front as it lands', () => {
  const kinds = new Set<string>();
  for (let n = 0; n < 7; n++) {
    const from = 1 + n * EVERY, starts = [.06, .3, .55, .8, .97].map(k => cutBegan(look(from + k * EVERY))); assert.equal(new Set(starts).size, 1, starts.join()); kinds.add(cut(starts[0]));
    pose(from + .55 * EVERY); const tip = at('propscythe', TIP); assert.ok(tip.z > 1.3, `cut ${n}: ${tip.toArray().map(v => v.toFixed(2))}`);
    pose(from + .33 * EVERY); assert.ok(at('propscythe', TIP).z < 1, 'drawn back');
  }
  assert.equal(kinds.size, 3);
});
test('a cut that kills swings on after the simulation is done with it', () => {
  const g = new Show({}), id = g.body('unit', 'soulReaper', 'raid', [.34, .76, .34], [0, 1.1, 0], 0, (t, a) => { a[8] = t >= 1 && t < 1 + .57 * EVERY ? ANIM.strike + (t - 1) / EVERY : 0; }), r = g.make(4), b = r.bodies.find(x => x?.id === id)!, tips: T.Vector3[] = [];
  for (let tick = tickOf(1.4); tick < tickOf(2.6); tick++) { const seed = new Look({ kind: 'soulReaper', body: b, rec: r, tick, time: tick / HZ, speed: 0, walked: 0, seats: 0, souls: 0, broken: false }, [], [0, 1.1, 0, 0, 0, 0, 1, 0, 0]); animate(rig, seed.before(tick)!, unit); tips.push(at('propscythe', TIP)); }
  if (process.env.SHOW) console.log(tips.map(p => p.toArray().map(v => v.toFixed(2)).join(' ')).join('\n'));
  const step = tips.map((p, i) => i ? p.distanceTo(tips[i - 1]) : 0), over = Math.round((1 + .57 * EVERY - 1.4) * HZ);
  // it bites, is dragged home over half a second, and comes to rest without a jerk
  assert.ok(step.slice(over + 5, over + 25).every(d => d > .005), 'it stops dead'); assert.ok(tips.at(-1)!.distanceTo(tips[over]) > .8, 'it comes home');
  step.forEach((d, i) => { if (i > over + 8) assert.ok(Math.abs(d - step[i - 1]) < .06, `it jerks at ${i}: ${d.toFixed(2)}`); });
});
test('in no clip does the robe, the scythe or the lantern go far into the ground', () => {
  const { position, _bones, _blend } = mesh.geometry.attributes, p = new T.Vector3(), v = new T.Vector3(), q = new T.Vector3();
  for (const c of Object.keys(rig.clips)) for (const k of [0, .25, .5, .55, .75, 1]) {
    rig.reset(); rig.phase(c, k); rig.solve(); let low = 9, what = '';
    for (let i = 0; i < position.count; i += 3) { v.fromBufferAttribute(position, i); p.set(0, 0, 0); for (let j = 0; j < 4; j++) if (_blend.getComponent(i, j)) p.addScaledVector(q.copy(v).applyMatrix4(rig.order[_bones.getComponent(i, j)].matrix), _blend.getComponent(i, j)); if (p.y < low) { low = p.y; what = rig.order[_bones.getX(i)].name; } }
    assert.ok(low > (c === 'Fell' ? -.3 : -.14), `${c} ${k}: ${what} at ${low.toFixed(2)}`);
  }
});
