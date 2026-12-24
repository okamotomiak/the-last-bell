import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { indexOf } from '../src/game/recording.ts';
import { drawn, flown, together } from './wings.lab.ts';

/** A wyvern that bites and then strikes with its wings at a guard, with a ballista standing at its right shoulder between them. */
const crew = () => {
  const r = together(flown('wyvern', 300, t => ({ code: t < 60 ? 0 : t < 140 ? 1 + (t - 60) / 80 : t < 230 ? 17 + (t - 140) / 96 : 0 })), flown('wyvern', 300, () => ({ x: .1, z: 2.2 })), flown('wyvern', 300, () => ({ x: -.75, z: 1.1 })));
  Object.assign(r.bodies[1], { id: 'guard-1', type: 'guard', side: 'home', dims: [.25, .57, .25] }); Object.assign(r.bodies[2], { id: 'ballista-1', type: 'ballista', kind: 'engine', side: 'home', dims: [.9, .9, 1.3] }); for (const f of r.frames) { f.xf[11] = .82 * 500; f.xf[21] = .45 * 500; }
  for (const tick of [60, 140]) indexOf(r).exchanges.push({ tick, from: 0, to: 1, bash: false, result: 'windup', pos: [0, 1, 0] }); return r;
};
test('a wyvern that strikes over an engine keeps neck, head and wings out of its wood', async () => {
  const d = await drawn(crew(), 'wyvern-1'); for (let t = 60; t < 240; t += 3) { d.draw(t); let n = 0; d.skin((v, j) => { if (!/^(toe|foot|shin)/.test(j) && Math.abs(v.x + .75) < .45 && Math.abs(v.z - 1.1) < .65 && v.y < .9) n++; }); assert.ok(n < 12, `${n} points in the wood at ${t}`); }
});
test('its jaws open as it rears, snap shut on the tick of the bite at his throat, and are heard then', async () => {
  const d = await drawn(crew(), 'wyvern-1'), open = (t: number) => { const m = d.draw(t), b = m.skeleton.bones, h = b[d.joints.indexOf('head')].matrixWorld, j = b[b.length - 1], at = (x: typeof h) => new Vector3(.608, -.129, .783).transformDirection(x); assert.equal(j.name, 'jaw'); return at(h).angleTo(at(j.matrixWorld)); };
  assert.ok(open(94) > .5, `${open(94)}`); assert.ok(open(104) < .2, `${open(104)}`); assert.ok(open(126) > .3, 'does not let go'); let near = 9; d.draw(105); d.skin((v, j) => { if (j === 'jaw' || j === 'head') near = Math.min(near, v.distanceTo(new Vector3(.1, 1.27, 2.2))); }); assert.ok(near < .4, `${near} from his throat`);
  d.mounts.noises.length = 0; let heard = 0; for (let t = 90; t < 135; t++) { d.draw(t); if (!heard && d.mounts.noises.some(n => n.what === 'jaws')) heard = t; } assert.ok(Math.abs(heard - 104) <= 1, `heard at ${heard}`);
  let was = 0; for (let t = 96; t < 134; t += 3) { d.draw(t); const h = d.joint('head'); if (was) assert.ok(Math.abs(h.x + h.y * 3 + h.z * 7 - was) > .004, `hangs still at ${t}`); was = h.x + h.y * 3 + h.z * 7; }
});
