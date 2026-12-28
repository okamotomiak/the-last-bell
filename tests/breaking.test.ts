// A gate, a drawbridge and stairs come apart into their own timbers. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RAPIER } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, sizeOf, type Piece } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { BITS, bitOf, bitSize } from '../src/sim/wreckage.ts';
import { cutBit } from '../src/game/view/bits.ts';

const yard = { ...SCENARIOS.sandbox, impacts: [], groups: [], allowed: KINDS };
const smash = (p: Piece) => {
  const sim = new Simulation(RAPIER, { ...D('sandbox', []), pieces: [p] }, yard); for (let i = 0; i < 30; i++) sim.step();
  const by = sim.make('boulder-9', null, 'boulder', [.3, .3, .3], [p.x, .3, p.z + 4], [0, 0, 0, 1], false);
  sim.damage(sim.body(p.id)!, 9, by.id, 'Smashed'); const kids = sim.bodies.filter(b => b.parent === p.id && !b.gone);
  return { sim, kids };
};
test('cuts take a gate and a drawbridge apart with nothing left over and nothing twice', () => {
  for (const [kind, w, h, d, y] of [['gate', 2.26, 2.25, .2, .015], ['bridge', 2.4, .17, 3, .005]] as const) {
    const whole = new THREE.BoxGeometry(w, h, d, 5, 5, 5).translate(0, y, 0), [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3()); let sum = 0;
    for (const bit of BITS[kind]) { const at = cutBit(whole, bit).getAttribute('position'); let v = 0; for (let i = 0; i < at.count; i += 3) { a.fromBufferAttribute(at, i); b.fromBufferAttribute(at, i + 1); c.fromBufferAttribute(at, i + 2); v += a.dot(b.cross(c)) / 6; } const s = bitSize(bit); assert.ok(Math.abs(v - s[0] * s[1] * s[2]) < 1e-4, `${kind}: a closed bit`); sum += v; }
    assert.ok(Math.abs(sum - w * h * d) < 1e-3, `${kind}: ${sum}`);
  }
});
test('gate, drawbridge and tall stairs burst into named bits that fly away from the blow', () => {
  const tall = { id: 'stairs-1', kind: 'stairs', x: 0, y: 1.6, z: 0, yaw: 0, cut: [1.2, 3.2, 3.2] } as unknown as Piece;
  for (const p of [{ id: 'gate-1', kind: 'gate', x: 0, y: 1.1, z: 0, yaw: 0 }, { id: 'bridge-1', kind: 'bridge', x: 0, y: .1, z: 0, yaw: 0 }, { id: 'stairs-1', kind: 'stairs', x: 0, y: sizeOf({ kind: 'stairs' } as Piece)[1] / 2, z: 0, yaw: 0 }, tall] as Piece[]) {
    const { sim, kids } = smash(p); assert.ok(kids.length > 6, p.kind);
    assert.equal(new Set(kids.map(b => b.id)).size, kids.length); for (const b of kids) assert.match(b.id, new RegExp(`^${p.id}[a-z]$`));
    assert.ok(kids.reduce((n, b) => n + b.rb.linvel().z, 0) / kids.length < -.5, `${p.kind} goes away from the blow`);
    for (let i = 0; i < 240; i++) sim.step(); for (const b of kids) if (!b.gone) assert.ok(sim.pos(b).every(Number.isFinite) && sim.pos(b)[1] > -.5 && Math.hypot(sim.pos(b)[0], sim.pos(b)[2]) < 7, `${b.id} at ${sim.pos(b)}`);
    if (p.kind === 'stairs') continue;
    // the bits keep their shape in the next wave
    const left = sim.survey().rubble.filter(r => r.wreckPart); assert.ok(left.length > 6 && left.every(r => bitOf(r.wreckPart)));
    const next = new Simulation(RAPIER, { ...D('sandbox', []), rubble: left }, yard); assert.equal(next.bodies.filter(b => bitOf(b.wreckPart)).length, left.length);
  }
});
test('fire lets a gate fall where it stands, and only real bits come out of a save', () => {
  const sim = new Simulation(RAPIER, { ...D('sandbox', []), pieces: [{ id: 'gate-1', kind: 'gate', x: 0, y: 1.1, z: 0, yaw: 0 }] }, yard); for (let i = 0; i < 30; i++) sim.step();
  sim.damage(sim.body('gate-1')!, 9, 'fire', 'Burned through'); const kids = sim.bodies.filter(b => b.parent === 'gate-1'); assert.ok(Math.abs(kids.reduce((n, b) => n + b.rb.linvel().z, 0) / kids.length) < .4);
  for (const x of ['gate-99', 'gate--1', 'tower-1', 'gate-', 7, null, '__proto__-0']) assert.equal(bitOf(x), undefined);
});
