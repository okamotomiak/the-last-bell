// A spiked log that lies still is an obstacle: raiders go round it, or break it where it shuts the only way in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, Simulation, yard } from './people.lab.ts';
import type { Blueprint, Piece } from '../src/sim/model.ts';

const TOP = 8, FRONT = 32, POINTS = 1 | 2 | TOP | 16 | FRONT;
const log = (n: number, x: number, z: number, more: Partial<Piece> = {}): Piece => ({ id: 'beam-' + n, kind: 'beam', x, y: 0.15, z, yaw: 0, spikes: POINTS, ...more });
/** The mouth of the timber yard is 6.8 m wide at z -2. Three logs shut it, one leaves it open on both sides. */
const row = (more: Partial<Piece> = {}) => [-2.25, 0, 2.25].map((x, i) => log(i + 1, x, -2.4, { cut: [2.2, 0.3, 0.3], ...more }));
function raid(pieces: Piece[], type: 'footman' | 'axeman' | 'warg' | 'bowman', secs: number, count = 3) {
  const s = yard([{ type, count, t: 0, every: 0.5 } as any], { duration: secs }), bp: Blueprint = { version: 2, scenario: s.id, scenarioVersion: s.version, seed: 1, pieces, fastenings: pieces.map((p) => ({ id: 'tie-' + p.id, a: p.id, b: 'ground', kind: 'iron' as const })), units: [], rubble: [] };
  const sim = new Simulation(RAPIER, bp, s), said: string[] = []; let hurt = 0, chopped = false, near = 99;
  while (!sim.ended && sim.tick < secs * 60) { sim.step(); for (const e of sim.drain().events) { if (/the spikes of/.test(e.inferred ?? '')) hurt++; if (e.type === 'chop') chopped = true; said.push(e.observed); } for (const u of sim.units.list) if (u.side === 'raid') near = Math.min(near, Math.hypot(u.x - s.bell[0], u.z - s.bell[2])); }
  const out = { hurt, chopped, near, said, t: sim.tick / 60 }; sim.free(); return out;
}

test('Raiders walk round a spiked log that lies in their way', () => {
  for (const type of ['footman', 'warg'] as const) { const r = raid([log(1, 0, -1)], type, 40); assert.equal(r.hurt, 0, type); assert.ok(r.near < 1.6, `${type} reached the bell: ${r.near}`); assert.equal(r.chopped, false, type); }
});
test('Where spiked logs shut the only way in, raiders on foot hack them apart', () => {
  const axes = raid(row(), 'axeman', 60), men = raid(row(), 'footman', 60);
  for (const r of [axes, men]) { assert.ok(r.chopped); assert.ok(r.near < 1.6, String(r.near)); }
  assert.ok(axes.t < men.t, 'axes are quicker');
});
test('The same logs without points are stepped over', () => { const r = raid(row({ spikes: undefined }), 'footman', 40); assert.equal(r.chopped, false); assert.ok(r.near < 1.6); });
test('Those who cannot break them pick their way over in the end', () => {
  const r = raid(row(), 'bowman', 60); assert.ok(r.said.some((t) => /pick their way over/.test(t))); assert.ok(r.near < 1.6, String(r.near));
});
test('Your own people know where the points are and still cross', () => {
  const s = yard([]), pieces = row(), sim = new Simulation(RAPIER, { version: 2, scenario: s.id, scenarioVersion: s.version, seed: 1, pieces, fastenings: pieces.map((p) => ({ id: 'tie-' + p.id, a: p.id, b: 'ground', kind: 'iron' as const })), units: [], rubble: [] }, s);
  for (let i = 0; i < 90; i++) sim.step();
  const go = (nimble: boolean) => sim.nav.path(0, -5, 0, 3, 0.5, 1, 1, { nimble }).ok;
  assert.equal(go(false), false); assert.equal(go(true), true); sim.free();
});
test('Points on the underside of something overhead shut nothing', () => {
  const s = yard([]), sim = new Simulation(RAPIER, { version: 2, scenario: s.id, scenarioVersion: s.version, seed: 1, pieces: [log(1, 0, -1, { y: 3, spikes: 4 }), log(2, 0, 1, { spikes: 4 })], fastenings: [], units: [], rubble: [] }, s);
  sim.step(); assert.equal(sim.nav.thorns.size, 0); sim.free();
});
