// A Dornak and its riders as the painter draws them, on made-up recordings.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { beast } from './beasts.ts';
import { dornakStage } from './dornakStage.ts';
import { indexOf } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { DECK, DEED, DORNAK_POSE, LANDS } from '../src/sim/dornak.ts';
import { ANIM, QP, QQ, QS, SAMPLE, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

/** One more body in the recording: where its middle is, how far it is tipped over forward, what it does. */
const join = (r: Awaited<ReturnType<typeof dornakStage>>['r'], f: (tick: number) => [x: number, y: number, z: number, tip: number, code: number]) => {
  r.bodies.push({ slot: 1, id: 'rider', parent: null, kind: 'unit', type: 'bowman', side: 'raid', dims: [.25, .6, .25], born: 0, died: Infinity, frame: false, cut: [false, false] } as BodyMeta);
  r.frames = r.frames.map(({ tick, xf }) => { const two = new Int16Array(STRIDE * 2), [x, y, z, tip, code] = f(tick); two.set(xf); [x, y, z, Math.sin(tip / 2), 0, 0, Math.cos(tip / 2), 0, code, 1].forEach((v, i) => { two[STRIDE + i] = Math.round(v * (i < 3 ? QP : i < 7 ? QQ : i === 8 ? QS / 2 : QS)); }); return { tick, n: 2, xf: two }; });
};

test('a rider shot on its back sinks down over the rail, he does not spring up from it', async () => {
  // The battle's own capsule: it stands on its rim as it tips, so its middle rises before it drops.
  const s = await dornakStage(300, () => [0, 0, 0]), dies = 150, y = DECK + .85; join(s.r, t => { const q = Math.max(0, t - dies) / 60; return [.4, Math.max(.3, y + .5 * q - 2.2 * q * q), q * 2.2, Math.min(2.6, q * 4.2), q ? ANIM.down : ANIM.shoot + .3]; });
  const idx = indexOf(s.r); idx.down.set('rider', dies); const p = new Painter(); p['dornaks'].install(await beast('dornak') as never); p['dornaks'].request = () => {};
  const people = p['people'], put = people['put'], v = new T.Vector3(); let chest = 0; people['put'] = function (this: unknown, slot: string, m: T.Matrix4, ...x: unknown[]) { if (slot === 'torso' && !people['rehearsing']) chest = v.setFromMatrixPosition(m).y; return (put as (...a: unknown[]) => unknown).call(this, slot, m, ...x); } as never;
  const at = (tick: number) => { p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: s.r, still: [], ghosts: [], blueprint: s.r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return chest; };
  for (let t = dies - 40; t < dies; t += 2) at(t); const up = at(dies - 1); let most = -9; for (let t = dies; t < dies + 40; t++) most = Math.max(most, at(t) - up);
  if (process.env.SHOW) console.log('chest', up.toFixed(2), 'rises', most.toFixed(2)); assert.ok(up > DECK + .5); assert.ok(most < .1, `he goes up ${most.toFixed(2)} m`);
});

test('it is fastest as it strikes the wall, not already slowing down', async () => {
  const s = await dornakStage(300, t => [0, 1.5, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), hit = Math.round(120 + LANDS * DEED.ram), z = (t: number) => { s.draw(t); return s.joint('chest').z; };
  const last = z(hit) - z(hit - 3), before = z(hit - 9) - z(hit - 12); assert.ok(last > .15 && last > before, `${last.toFixed(2)} m in the last twentieth of a second, ${before.toFixed(2)} m before`);
});

test('thrown off and stunned, a rider lies with his head on the grass and one knee drawn up', async () => {
  for (const tip of [1.5, -1.5]) {
    const s = await dornakStage(240, () => [9, 0, 9]); join(s.r, t => [0, t < 60 ? .87 : .3, 0, t < 60 ? 0 : tip, ANIM.move]); indexOf(s.r); const p = new Painter(); p['dornaks'].install(await beast('dornak') as never); p['dornaks'].request = () => {};
    const people = p['people'], put = people['put'], v = new T.Vector3(), knees: number[] = []; let head = 0; people['put'] = function (this: unknown, slot: string, m: T.Matrix4, ...x: unknown[]) { if (!people['rehearsing']) { if (slot === 'head') head = v.setFromMatrixPosition(m).y; if (slot === 'thigh') knees.push(v.setFromMatrixPosition(m).z); if (slot === 'shin') knees.push(v.setFromMatrixPosition(m).z); } return (put as (...a: unknown[]) => unknown).call(this, slot, m, ...x); } as never;
    for (let t = 30; t < 200; t += 2) { knees.length = 0; p.paint({ tick: t, time: t / 60, dt: 1 / 30, rec: s.r, still: [], ghosts: [], blueprint: s.r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); }
    const bent = Math.abs(Math.abs(knees[1] - knees[0]) - Math.abs(knees[3] - knees[2])); if (process.env.SHOW) console.log('head', head.toFixed(2), 'knees', knees.map(k => k.toFixed(2)).join(), bent.toFixed(2));
    assert.ok(head < .24, `his head is held ${head.toFixed(2)} m up`); assert.ok(bent > .04, 'both legs are as straight as each other');
  }
});
test('thrown down on his face, neither knee nor boot of a rider stands up off the grass', async () => {
  for (const tip of [1.5, -1.5]) {
    const s = await dornakStage(240, () => [9, 0, 9]); join(s.r, t => [0, t < 60 ? .87 : .3, 0, t < 60 ? 0 : tip, ANIM.move]); indexOf(s.r); const p = new Painter(); p['dornaks'].install(await beast('dornak') as never); p['dornaks'].request = () => {};
    const people = p['people'], put = people['put'], v = new T.Vector3(), up: number[] = []; let back = 0; people['put'] = function (this: unknown, slot: string, m: T.Matrix4, ...x: unknown[]) { if (!people['rehearsing'] && slot === 'shin') { up.push(v.set(0, 0, 0).applyMatrix4(m).y, v.set(0, -.39, 0).applyMatrix4(m).y); back = m.elements[9]; } return (put as (...a: unknown[]) => unknown).call(this, slot, m, ...x); } as never;
    for (let t = 30; t < 200; t += 2) { up.length = 0; p.paint({ tick: t, time: t / 60, dt: 1 / 30, rec: s.r, still: [], ghosts: [], blueprint: s.r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); }
    if (process.env.SHOW) console.log('tip', tip, 'faces', back.toFixed(2), 'knee and boot', up.map(k => k.toFixed(2)).join()); if (back < 0) assert.ok(Math.max(...up) < .2, `a leg is ${Math.max(...up).toFixed(2)} m up`);
  }
});
