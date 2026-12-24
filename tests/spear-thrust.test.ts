// A thrust of the spear comes off the rear boot, and the shaft keeps clear of the own shield.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { newRecording } from '../src/game/recording.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

test('a guard sits back and lunges with chest and boots, and never puts the shaft through his own shield', async () => {
  const { bp } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), sc = { ...SCENARIOS.sandbox, ...JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')).scenario };
  const sim = new Simulation(RAPIER, bp, sc, {}); for (let i = 0; i < 800; i++) sim.step();
  const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  const w = await watch(r, 'guard-01'), people = w.painter['people'], draw = people.draw, put = people['put'], at: Record<string, Matrix4> = {}; let mine = false;
  people.draw = function (...x) { mine = x[25] === 'guard-01'; draw.apply(this, x); mine = false; };
  people['put'] = function (...x) { if (mine && !this.rehearsing) at[x[0]] = x[1].clone(); return put.apply(this, x); };
  const lean = (t: number) => { const d = w.see(t)!, e = d.chest.elements, a = w.painter['duels'].get(r.bodies.findIndex(b => b.id === 'guard-01'))!.facing; return { d, a, by: Math.asin((e[4] * Math.sin(a) + e[6] * Math.cos(a)) / Math.hypot(e[4], e[5], e[6])) }; };
  // the thrust that lands at tick 336
  let back = 9; for (let t = 290; t < 332; t++) back = Math.min(back, lean(t).by);
  const { d, a, by } = lean(337), apart = (d.boots[1].x - d.boots[0].x) * Math.sin(a) + (d.boots[1].z - d.boots[0].z) * Math.cos(a);
  if (process.env.SHOW) console.log(back, by, apart);
  assert.ok(back > -.05, `he leans ${(-back).toFixed(2)} back as he draws the spear`);
  assert.ok(by > .3 && apart > .4, `as it lands he leans ${by.toFixed(2)} into it over boots ${apart.toFixed(2)} m apart`);
  // however hard he drives it in, he never shows the other his back
  let round = 0; for (let t = 332; t < 364; t++) { const l = lean(t), e = l.d.chest.elements; round = Math.max(round, Math.sin(Math.atan2(e[8], e[10]) - l.a)); }
  assert.ok(round < .7, `in the thrust his chest turns to ${(Math.asin(round) * 57.3).toFixed(0)} degrees past square`);
  // the shove with the shield that lands at tick 766
  let through = 0; const inv = new Matrix4(), p = new Vector3(), q = new Vector3();
  for (let t = 700; t < 792; t++) {
    w.see(t); inv.copy(at.heater).invert(); p.set(0, 0, -1).applyMatrix4(at.spear).applyMatrix4(inv); q.set(0, 0, 1.4).applyMatrix4(at.spear).applyMatrix4(inv);
    if (p.z * q.z < 0) { p.lerp(q, p.z / (p.z - q.z)); if (Math.abs(p.x) < .24 && Math.abs(p.y) < .36) through++; }
  }
  if (process.env.SHOW) console.log(through);
  assert.equal(through, 0, `the shaft is through his shield for ${through} ticks`);
  w.painter.dispose();
});
